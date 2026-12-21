import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
process.env.DESK_TEST='1'
const {chromePages,collectX,xSnapshot}=await import('./x.mjs')
const {get}=await import('./store.mjs')
const now=Date.now(),iso=t=>new Date(t).toISOString()
const idAt=t=>String(BigInt(t-1288834974657)<<22n)
const t=now-3600000, id=idAt(t)
const row={id,user:'Demo',author:'Demo',at:iso(t),text:'I built a small AI agent to write meeting notes and compare two drafts of a proposal.',metrics:'21 replies, 2 reposts, 390 likes, 101 bookmarks, 12,345 views'}
const req={start:now,queries:{'大佬言论':'a','科研突破':'b','民间 AI 实验':'c'},recheck:[{id,handle:'demo'}]}
const active=()=>false
test('Chrome reads each query once, rejects stale or inconsistent cards, prefers one matching detail',async()=>{
 const calls=[]
 const result=await chromePages(req,active,async(op,arg)=>{
  calls.push(arg)
  if(op==='xpost')return [{...row,user:'other'},{...row,metrics:'410 likes, 20,001 views',replies:['How do you use this?']}]
  return [row,{...row,id:idAt(now-2*86400000),at:iso(now-2*86400000)},{...row,id:idAt(t-90000)},{...row,id:idAt(t+1),metrics:'10 views'}]
 })
 assert.deepEqual(calls,['a','b','c','demo'])
 assert.equal(result.pages.length,1)
 assert.equal(result.pages[0].source,'X 详情')
 assert.equal(result.pages[0].rows[0].counters.saves,null)
 assert.equal(result.pages[0].rows[0].counters.views,20001)
})
test('Missing article skips a page. Rate limit stops subsequent requests and keeps verified work.',async()=>{
 const calls=[]
 const report=await collectX(async (plan,stop)=>chromePages(plan,stop,async(_,query)=>{
  calls.push(query)
  if(calls.length===1)throw Error('X 单条内容或计数缺失')
  if(calls.length===2)return [row]
  throw Error('X 限流或页面不可用，已停本轮')
 }))
 assert.equal(calls.length,3)
 assert.match(report,/Chrome · 1 条有效样本，新增 1 条.*未更新.*限流/)
 assert.equal(xSnapshot().provider,'Chrome')
 assert.equal(get("SELECT count(*) n FROM readings WHERE id=?",'x:'+id).n,1)
 const before=xSnapshot().rows
 let blocked=0
 await assert.rejects(chromePages(req,active,async()=>{blocked++;throw Error('X 需要登录或验证')}),/验证/)
 assert.equal(blocked,1)
 await assert.rejects(chromePages(req,()=>true,async()=>assert.fail()),/已暂停/)
 assert.deepEqual(xSnapshot().rows,before)
})
test('No bot dependency in scheduled or manual X requests',()=>{
 for(const f of ['x.mjs','collect.mjs','start.sh'])assert.doesNotMatch(readFileSync(f,'utf8'),/grok\.mjs|TopicDeskGrok|officer-request/)
 assert.match(readFileSync('chrome.jxa','utf8'),/x\.com\/search/)
})
test('Current X layout has relative time only and Chinese translation of counts',async()=>{
 const {pages}=await chromePages({...req,queries:{'民间 AI 实验':'a'},recheck:[]},active,async()=>[{...row,at:null,metrics:'104条回复，522次转发，4226个赞，6971次收藏，34306446 次浏览'}])
 assert.equal(pages[0].rows[0].at,iso(t))
 assert.deepEqual(pages[0].rows[0].counters,{likes:4226,shares:522,comments:104,saves:6971,views:34306446})
})
