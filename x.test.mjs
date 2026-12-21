import test from 'node:test'
import assert from 'node:assert/strict'
process.env.DESK_TEST='1'
const {collectX,metrics,xSnapshot}=await import('./x.mjs')
const {coverQueue,xImage}=await import('./cover.mjs')
test('X labels are exact, unknown is not zero',()=>{
 assert.deepEqual(metrics('3 replies, 0 reposts, 12,345 likes, 1,123 bookmarks'),{views:null,likes:12345,saves:1123,comments:3,shares:0})
 assert.equal(metrics('3 回复，4321 喜欢，56789 次查看').views,56789)
})
test('collect and refresh preserve prior posts through failed or empty searches',async()=>{
 const initial=xSnapshot().rows.length
 const r={id:'2199999999999999999',author:'Test',user:'demo',at:new Date(Date.now()-5000).toISOString(),text:'I made this AI model',metrics:'10 replies, 1000 likes, 3000 bookmarks, 500000 views',media:'https://pbs.twimg.com/media/example.jpg'}
 const read=async()=>({pages:[{board:'民间 AI 实验',rows:[r],at:Date.now()}],status:'ok'})
 await collectX(read)
 await collectX(read)
 assert.equal(xSnapshot().rows.length,initial+1)
 assert.equal(xSnapshot().rows.find(w=>w.id==='x:'+r.id).head.views,500000)
 let attempts=0
 await assert.rejects(collectX(async()=>{attempts++;throw Error('X 检索限流')}),/限流/)
 assert.equal(attempts,1)
 assert.equal(xSnapshot().paused,false)
 const {run}=await import('./store.mjs')
 run("DELETE FROM prefs WHERE name='xPaused'")
 assert.equal(xSnapshot().rows.length,initial+1)
 const q=coverQueue(()=>{},async(id,title,media)=>{assert.equal(media,r.media);return id},async(id,res)=>res)
 await q.observe('x:'+r.id,{x:xSnapshot()})
 assert.deepEqual(q.result(),{video:'x:'+r.id,key:r.id})
 assert(!xImage('https://pbs.twimg.com.evil.invalid/media/example.jpg'))
})
test('X time windows span one day and rate samples do not reuse stale views',async()=>{
 const {importX,xQueries}=await import('./x.mjs')
 const at=Date.now()
 const queries=xQueries(at)
 assert.equal(queries.length,4)
 assert.equal(new Set(queries.map(q=>q[0])).size,4)
 for(const [,q] of queries)assert(q.includes('since_time:'+Math.floor((at-86400000)/1000)))
 const row={id:'2188888888888888888',author:'Test',user:'demo',at:new Date(at-3600000).toISOString(),text:'I made a new AI model and benchmarked it across more than 100 different math problems'}
 const record=(t,m)=>importX([{at:t,board:'民间 AI 实验',rows:[{...row,metrics:m}]}])
 const item=()=>xSnapshot().rows.find(w=>w.id==='x:'+row.id)
 record(at-600000,'500 likes, 150 bookmarks, 10000 views')
 record(at-540000,'510 likes, 152 bookmarks')
 assert.deepEqual(item().speed,{})
 record(at,'600 likes, 180 bookmarks, 13000 views')
 assert.equal(item().speed.views.rate,18000)
 assert.equal(item().speed.likes.delta,90)
 assert.equal(item().speed.saves.delta,28)
 record(at+360000,'660 likes, 199 bookmarks')
 assert.equal(item().head.viewAt,at)
 assert.equal(item().speed.views.to,at)
 assert.equal(item().speed.views.delta,3000)
})
test('Chinese X counts use enumeration marks and 次观看',()=>{
 assert.deepEqual(metrics('42 回复、276 次转帖、1425 喜欢、980 书签、378282 次观看'),{views:378282,likes:1425,saves:980,shares:276,comments:42})
})
test('one page per board with no duplicate post visits or separate fast runs',async()=>{
 const {importX}=await import('./x.mjs')
 const now=Date.now()
 const id='2155555555555555555'
 const row={id,at:new Date(now-25*60000).toISOString(),user:'demo',author:'Demo',text:'I built an AI agent with Claude and launched the first live demo of it today.'}
 importX([{at:now-10*60000,board:'民间 AI 实验',rows:[{...row,metrics:'80 likes, 30 bookmarks'}]}])
 const item=()=>xSnapshot().rows.find(w=>w.id==='x:'+id)
 assert(!item())
 let calls=0
 await collectX(async req=>{
  calls++
  assert.equal(Object.keys(req.queries).length,4)
  assert(!req.recheck.some(w=>w.id===id))
  return {pages:[{board:'民间 AI 实验',at:Date.now(),rows:[{...row,metrics:'210 likes, 65 bookmarks'}]}],status:'ok'}
 })
 assert.equal(calls,1)
 assert.equal(item().speed.likes.delta,130)
 assert.equal(item().speed.saves.delta,35)
 assert(!item().speed.views)
})
test('Mac X hold skips timers, manual runs and cover downloads while retaining history',async()=>{
 const {run}=await import('./store.mjs')
 const {schedule,paused,tick}=await import('./timer.mjs')
 const {pending}=await import('./collect.mjs')
 const before=xSnapshot()
 run("INSERT OR REPLACE INTO prefs VALUES('xPaused','1')")
 run("INSERT OR REPLACE INTO prefs VALUES('fillAfter','4102444800000')")
 try{
  assert.equal(paused(),false)
  assert.equal(xSnapshot().paused,true)
  assert.deepEqual(xSnapshot().rows,before.rows)
  assert.deepEqual(schedule().filter(s=>s.paused&&s.next===null).map(s=>s.key),['x'])
  assert(schedule().find(s=>s.key==='expand').next>0)
  tick(Date.parse('2026-12-16T10:00:10+08:00'),(_,tasks)=>assert(!tasks.includes('x')))
  assert(!pending.task)
  let calls=0
  const reader=async()=>{calls++;return []}
  await assert.rejects(collectX(reader),/已暂停 X/)
  const q=coverQueue(()=>{},reader,reader,reader)
  const w={id:'x:2132557293476823050',title:'demo',media:'https://pbs.twimg.com/media/sample.jpg'}
  await q.observe(w.id,{x:{paused:true,rows:[w]}})
  assert.equal(calls,0)
 }finally{run("DELETE FROM prefs WHERE name='xPaused'")}
})
