import {nextTopic,topicResult,plan,recordAuthor} from './watch.mjs'
import {dramaReason} from './drama.mjs'
import {queries,focus} from './featured.mjs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {get,run,batch,stage,recent,sample,recordOwn,reading} from './store.mjs'
const execute=promisify(execFile)
const lines=s=>s.split('\n').map(l=>l.trim()).filter(Boolean)
const save=(name,value)=>run('INSERT OR REPLACE INTO prefs VALUES(?,?)',name,JSON.stringify(value))
const dates=at=>new Date(at+28800000).toISOString().slice(0,10)
export async function readChrome(source,...args){
 const {stdout}=await execute('/usr/bin/osascript',['-l','JavaScript','chrome.jxa',source,...args],{timeout:115000})
 const result=JSON.parse(stdout)
 if(result.error){
 if(/Apple events|苹果事件|不允许|未获授权|not authorized|not permitted|privilege|permission|权限/i.test(result.error))throw Error('后台控制 Chrome 未获授权')
 throw Error(/^(?:X |[\u4e00-\u9fff])/.test(result.error)?result.error:'Chrome 自动化不可用，请检查授权')
 }
 return result
}
export function validateOwn(items){
 if(!Array.isArray(items)||!items.length||items.some(x=>!x.title||!x.published||![x.likes,x.saves,x.plays].every(v=>typeof v==='string'&&/^\d[\d,]*(?:\.\d+)?[万亿]?$/.test(v))))throw Error('作品后台缺少点赞、收藏或播放，保留上一批')
 return items
}
export async function own(){
 const start=Date.now()
 const rows=validateOwn(await readChrome('own')).filter(r=>recent(r.published))
 const at=Date.now()
 batch(()=>{recordOwn({at,rows},at-start);save('ownMetrics',{at,rows})})
 return rows.length+' 条 AI 自有作品 · 点赞、收藏、播放'
}
export function parseResults(items,period='一周内',monitor=false){
 const found=new Map()
 for(const [url,body] of items){
 const id=url.match(/^https:\/\/www\.douyin\.com\/video\/(\d{18,20})$/)?.[1]
 const l=lines(body)
 const start=l.findIndex(s=>/^(\d+:)?\d{1,3}:\d{2}$/.test(s)),authorAt=l.findLastIndex(s=>s.startsWith('@'))
 const likes=monitor&&['赞','点赞'].includes(l[start+1])?null:l[start+1],age=l[authorAt+1]
 if(!id||start<0||authorAt<=start+2||likes!==null&&!/^\d+(\.\d+)?[万亿]?$/.test(likes)||found.has(id)||!age)continue
 if(period==='半年内'&&/^(?:[1-9]\d*年前|(?:[7-9]|\d{2,})个?月前)/.test(age))continue
 if(period!=='半年内'&&!/^(?:刚刚|今天|昨天|前天|\d+(?:秒|分钟|小时)前|[1-7]天前)/.test(age))continue
 if(period==='一天内'&&/^(?:前天|[1-7]天前)/.test(age))continue
 found.set(id,{id,title:l.slice(start+2,authorAt).join(' ').slice(0,180),author:l[authorAt].slice(1),likes,age:age.slice(0,22),duration:l[start]})
 }
 if(!found.size)throw Error('搜索卡片无法核对，保留上批数据')
 return [...found.values()]
}
export function parseRelations(raw,at=Date.now()){
 if(!/^20\d\d-\d\d-\d\d ~ 20\d\d-\d\d-\d\d$/.test(raw.period))throw Error('关联词周期不明')
 const groups={},keywords=['AI']
 for(const type of ['搜索关联词','内容关联词']){
  const pairs=raw.groups?.[type]
  if(!Array.isArray(pairs)||!pairs.length)throw Error('未读到'+type)
  groups[type]=pairs.map(([term,score],i)=>{
   if(typeof term!=='string'||!term.trim()||term.length>80||!/^\d+(\.\d+)?$/.test(score))throw Error('关联词格式异常')
   const name=term.replace(/ai/ig,'AI')
   const query=/^(?:AI[\u4e00-\u9fff]{1,12}|[\u4e00-\u9fff]{1,12}AI|AIGC|ChatGPT|DeepSeek|Claude|Gemini|Codex)$/i.test(name)?name:
    /^(?:漫剧|剪映|特效|短剧|写真|动画|人像写真|换装|豆包|智能体|大模型|提示词|视频生成|绘画|配音)$/.test(name)?'AI'+name:''
   if(query&&!keywords.some(k=>k.toLowerCase()===query.toLowerCase()))keywords.push(query)
   return {term,rank:i+1,score:Number(score),query}
  })
 }
 return {period:raw.period,at,groups,keywords:queries(keywords)}
}
export function saveRelations(raw,at=Date.now()){
 const data=parseRelations(raw,at)
 save('related',data)
 return data
}
export async function relations(){
 const data=saveRelations(await readChrome('relations'))
 return data.period+' · '+Object.entries(data.groups).map(([k,v])=>v.length+' 个'+k).join('，')+' · '+data.keywords.length+' 个查询词'
}
export function recordSearch(key,period,rows,at=Date.now(),main=false,ms=null,kind='AI 搜索'){
 rows=rows.filter(w=>!dramaReason({...w,keywords:[key]})&&!get("SELECT 1 FROM prefs WHERE name=?", "excludeDrama:"+w.id))
 let added=0
 batch(()=>{
 for(const row of rows){
 const work=get('SELECT published FROM works WHERE id=?',row.id)
 if(work?.published&&!recent(work.published,at))continue
 run('INSERT OR REPLACE INTO hits(id,keyword,period,at) VALUES(?,?,?,?)',row.id,key,period,at)
 if(!work){
 reading(row.id,at,kind,row,ms)
 if(stage({...row,at,kind}))added++
 else if(kind==='AI 搜索')run("UPDATE candidates SET kind='AI 搜索' WHERE id=? AND added>0",row.id)
 continue
 }
 if(kind==='AI 搜索')run("UPDATE works SET kind='AI 搜索',author=CASE WHEN author='' THEN ? ELSE author END WHERE id=? AND kind='AI 关联'",row.author,row.id)
 if(!get('SELECT 1 FROM samples WHERE id=? AND at=?',row.id,at))sample(row.id,at,kind,[row.likes],[],'',ms)
 }
 if(main)save('latestSearch',{at,rows})
 })
 return key+' · '+(period==='半年内'?'半年候选':period)+' · '+rows.length+' 条，新增待核 '+added+' 条'
}
export async function industrySearch(read=readChrome,check){
 const site='抖音',key=nextTopic(site,check)
 if(!key)return
 try{
  const start=Date.now(),period='一周内'
  const rows=parseResults(await read('search',key,period,'3',''),period)
  const detail=recordSearch(key,period,rows,Date.now(),false,Date.now()-start,'关键词搜索')
  topicResult(site,key,detail)
  return detail
 }catch(e){topicResult(site,key,'未更新，请检查登录或搜索结果','failed');throw e}
}
async function query(key,period,main=false,author=false){
 const start=Date.now()
 const rows=parseResults(await readChrome('search',key,period,'3',author?'recent':''),period,author)
 const at=Date.now()
 const hits=author?rows.filter(w=>w.author.trim().toLowerCase()===key.toLowerCase()):rows
 if(author)recordAuthor('抖音 · '+key,hits,at)
 return recordSearch(key,period,author?hits.filter(w=>w.likes!=null&&focus(w)):hits,at,main,at-start)
}
export const search=()=>query('AI','一周内',true)
export async function expand(){
 const keywords=JSON.parse(get("SELECT value FROM prefs WHERE name='related'")?.value||'{}').keywords||['AI']
 const others=queries(keywords).slice(1)
 const cursor=Number(get("SELECT value FROM prefs WHERE name='focusCursor'")?.value||0)
 const tasks=[]
 if(cursor%3===0||!others.length)tasks.push(['AI','一天内'])
 if(others.length)tasks.push([others[cursor%others.length],'一天内'])
 if(get('SELECT count(*) n FROM candidates WHERE added>0').n<125)tasks.push([others[(cursor+5)%others.length],'半年内'])
 const watch=plan('抖音')
 if(watch)tasks.push([watch.term,'一周内',watch.author])
 const log=[]
 let success=0
 save('focusCursor',cursor+1)
 for(const [key,period,author] of tasks){
 if(get("SELECT value FROM prefs WHERE name='paused'")?.value==='1')break
 try{
 const detail=await query(key,period,false,author)
 log.push(detail)
 success++
 }catch(e){
 const reason=/^[\u4e00-\u9fff]/.test(e.message)?e.message:'页面读取失败'
 log.push(key+' · '+period+' · '+reason)
 if(/验证|登录|Chrome/.test(reason))break
 }
 }
 if(!success)throw Error(log.join('；')||'已暂停')
 return log.join('；')
}
const tags=['低粉爆款','高完播率']
export function parseIndex(data,at=Date.now()){
 const rows=[]
 for(const tag of tags){
 const group=data.rows[tag]
 if(!group||group.length!==10)throw Error('两组指数样本未取全')
 for(const text of group){
 const l=lines(text),pub=l.findIndex(x=>/^发布于20\d\d-\d\d-\d\d \d\d:\d\d$/.test(x))
 const len=l[0],score=l[pub+2],fans=l[pub+4]
 const labels=l.slice(1,pub-1).filter(x=>/^(低粉爆款|高完播率|高点赞率|高涨粉率)$/.test(x))
 const name=l.slice(1,pub-1).filter(x=>!labels.includes(x)).join(' ').slice(0,160)
 if(!name||!labels.includes(tag)||pub<4||!/^\d+:\d\d(:\d\d)?$/.test(len)||l[pub+1]!=='视频指数'||l[pub+3]!=='粉丝'||!/^\d[\d,.]*[万亿]?$/.test(score)||!/^\d[\d,.]*[万亿]?$/.test(fans))throw Error('指数样本字段异常，保留上批数据')
 rows.push({tag,name,labels,author:l[pub-1],pub:l[pub].slice(3),len,score,fans})
 }
 }
 return {date:dates(at),at,rows,trend:parseTrend(data.stats)}
}
export function parseTrend(stats){
 const period=stats.match(/本周期[：:]\s*(\d{4}-\d\d-\d\d)\s*~\s*(\d{4}-\d\d-\d\d)/)
 const metric=key=>{
 const section=stats.split('关键词'+key+'指数')[1]?.split('关键词')[0]||''
 const mean=section.match(/平均值\s+([\d,.]+[万亿]?)/)?.[1],change=section.match(/环比\s*([+-]?[\d.]+%)/)?.[1]
 if(!mean||!change)throw Error('缺少关键词'+key+'指数，保留上批数据')
 return {mean,change}
 }
 if(!period)throw Error('未确认指数统计周期')
 return {from:period[1],to:period[2],search:metric('搜索'),total:metric('综合')}
}
export function mergeIndex(raw,at=Date.now()){
 const result=parseIndex(raw,at)
 const seen=new Set(),rows=[]
 const ranges=raw.ranges||{'近7天':raw.rows}
 const periods=[]
 for(const [period,group] of Object.entries(ranges)){
 const part=parseIndex({rows:group,stats:raw.stats},at)
 periods.push(period)
 for(const item of part.rows){
 const id=JSON.stringify([item.author,item.name,item.pub,item.tag])
 if(!recent(item.pub,at)||seen.has(id))continue
 seen.add(id)
 rows.push({...item,period})
 }
 }
 if(!rows.length)throw Error('指数没有半年内可核实的样本')
 return {...result,rows,periods}
}
export function saveIndex(raw,at=Date.now()){
 const result=mergeIndex(raw,at)
 batch(()=>{save('index:'+result.date,result);save('index',result)})
 return result.periods.join('、')+' · '+tags.map(tag=>tag+' '+result.rows.filter(r=>r.tag===tag).length+' 条').join('，')+' · 指数截至 '+result.trend.to+(raw.issue?' · '+raw.issue:'')
}
export async function index(check){
 const result=saveIndex(await readChrome('index'))
 const term=nextTopic('抖音指数',check)
 if(!term||get("SELECT value FROM prefs WHERE name='paused'")?.value==='1')return result
 try{
  const trend=parseTrend(await readChrome('termTrend',term))
  save('termTrend:'+term,{term,at:Date.now(),...trend})
  topicResult('抖音指数',term,'搜索指数 '+trend.search.mean)
  return result+' · '+term+' 搜索指数 '+trend.search.mean
 }catch{
  topicResult('抖音指数',term,'指数未核验，保留历史','failed')
  return result+' · '+term+' 指数未核验，保留历史'
 }
}
