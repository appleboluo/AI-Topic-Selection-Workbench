import test from 'node:test'
import assert from 'node:assert/strict'
process.env.DESK_TEST='1'
const {run,db}=await import('./store.mjs')
const {schedule,tick}=await import('./timer.mjs')
const {pending}=await import('./collect.mjs')
const at=(h,day=17)=>Date.UTC(2026,11,day,h-8)
test('UTC+8 claims exactly three work rounds per day, with no duplicate or catch-up',async()=>{
 const calls=[]
 let now=at(0)
 const start=(mode,tasks)=>calls.push({time:now,mode,tasks})
 const works=at=>schedule(at).filter(t=>t.key!=='heat')
 const times=[at(10),at(12),at(20)]
 for(const key of ['x','xr','fillAfter','track','hot','velocity','indexNext'])run('INSERT OR REPLACE INTO prefs VALUES(?,?)',key,'1')
 assert(works(now).every(s=>s.next===times[0]))
 for(;now<at(0,18);now+=15000){
  await tick(now,start)
  if(times.includes(now)){
   const restarted=await import('./timer.mjs?restart')
   await restarted.tick(now+5000,start)
   assert(restarted.schedule(now).filter(s=>s.key!=='heat').every(s=>s.next===(times.find(t=>t>now)||at(10,18))))
  }
 }
 assert.deepEqual(calls.filter(c=>c.mode==='定时').map(c=>c.time),times)
 assert.equal(calls.length,3)
 for(const {mode,tasks} of calls){
  if(mode==='热度轮询'){assert.deepEqual(tasks,['heat']);continue}
  assert.equal(mode,'定时')
  assert.deepEqual(tasks,['track','hot','discover','search','index','own','relations','expand','velocity','fill','x','bili'])
 }
 const oldCount=calls.length
 pending.task='忙'
 await tick(at(10,18),start)
 pending.task=''
 await tick(at(10,18)+60000,start)
 run("INSERT OR REPLACE INTO prefs VALUES('paused','1')")
 await tick(at(12,18),start)
 run("DELETE FROM prefs WHERE name='paused'")
 assert.equal(calls.length,oldCount)
 assert.equal(db.prepare("SELECT value FROM prefs WHERE name='dailySlot'").get().value,String(at(20)))
})
test('rates accept the 2h, 8h and 14h gaps, without allowing stale rapid alerts',async()=>{
 const {velocity}=await import('./store.mjs')
 const {xSpeed}=await import('./x.mjs')
 const {freshRate}=await import('./quality.js')
 const end=at(10,19),hour=3600000
 for(const n of [2,4,7,8,12,14,17,19]){
  const id='t'+n,start=end-n*hour
  const v=velocity([{source:'详情',at:end,likes:'285'},{source:'详情',at:start,likes:'115'}])
  run('INSERT INTO x_history VALUES(?,?,?,?,?)',id,start,115,2500,10)
  const speed=xSpeed({id,publishedAt:start,head:{at:end,likes:285}})
  if(n>18){assert(!v);assert(!speed.likes);continue}
  assert.equal(v.likes,170)
  assert.equal(speed.likes.delta,170)
  const item={publishedAt:start,velocity:v}
  assert(freshRate(item,end))
  assert(!freshRate(item,end+3*hour))
 }
})
test('only previous round readings for current candidates, excluding late and same-run samples',async()=>{
 const {roundStatus,finishRound}=await import('./timer.mjs')
 const {reading}=await import('./store.mjs')
 const first=at(10,20),second=at(12,20),minute=60000
 const id='x:2132557293476823050',dy='7719255287635040083'
 const add=(id,time,n,source='X 搜索')=>reading(id,time,source,{likes:n,views:n+1,saves:n+2,shares:7})
 for(const [t,n] of [[first-minute,1],[first,5],[first+minute,8],[first+4*minute,15],[second,25],[second+minute,30]])add(id,t,n)
 add(dy,first,44,'详情')
 add(dy,first+minute,49,'AI 搜索')
 add(dy,second,50,'详情')
 add('x:2222222222222222222',first,5)
 run("INSERT OR REPLACE INTO prefs VALUES('dailySlot',?)",String(first))
 run("DELETE FROM prefs WHERE name='finishedRound'")
 assert.deepEqual(roundStatus(),{slot:first})
 finishRound(first,first+2*minute)
 assert.equal(roundStatus().previous[id].likes,'1')
 run("INSERT OR REPLACE INTO prefs VALUES('dailySlot',?)",String(second))
 assert.deepEqual(roundStatus(),{slot:second})
 finishRound(second,second+2*minute)
 assert.deepEqual(roundStatus().previous[id],{at:first+minute,likes:'8',saves:'10',views:'9'})
 assert.equal(roundStatus().previous[dy].likes,'44')
 assert.equal(Object.keys(roundStatus().previous).length,2)
})
