import {remember} from './watch.mjs'
import {coverQueue} from './cover.mjs'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {get,run,batch,all} from './store.mjs'
export function connectReplica(snapshot,apply){
 if(!existsSync('data/cloud-device'))return
 const key=readFileSync('data/cloud-device','utf8').trim()
 const covers=coverQueue((ok,copy)=>run('INSERT INTO runs VALUES(?,?,?,?,?)',Date.now(),'云端',copy?'推特双语卡片':'飞书封面',ok?'成功':'未更新',copy?[(copy.translated?'英文已翻译':'中文翻译未完成'),copy.image===null?'纯文字帖':copy.image?'封面已上传':'封面不可用'].join(' · '):ok?'已上传原作封面':'请检查抖音与飞书卡片搭建工具登录，保留双按钮提醒'))
 const headers={'Content-Type':'application/json','X-Desk-Device':key}
 let stamp='',failures=0,ack=Number(get("SELECT value FROM prefs WHERE name='cloudAck'")?.value||0)
 // Upload a bounded, restartable batch separately from the dashboard and push queue.
 let sent=Number(get("SELECT value FROM prefs WHERE name='readingAck'")?.value||0),historyError=false
 async function uploadReadings(){
  const rows=all('SELECT seq,body FROM readings WHERE seq>? ORDER BY seq LIMIT 500',sent)
  if(!rows.length)return
  const body=JSON.stringify({readings:rows.map(r=>JSON.parse(r.body))})
  const response=await fetch('https://yuntu.example.org/_sync',{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(10000)})
  if(!response.ok||(await response.json()).received!==rows.length)throw Error('历史同步未确认')
  const last=rows.at(-1).seq
  run("INSERT OR REPLACE INTO prefs VALUES('readingAck',?)",String(last))
  sent=last
  return rows.length===500
 }
 async function step(){
 let next=15000,confirmed=false
 try{
 const state=snapshot()
 const hash=createHash('sha256').update(JSON.stringify(state)).digest('hex')
 const payload=hash===stamp?{ack}:{ack,snapshot:state}
 payload.coverResult=covers.result()
 const res=await fetch('https://yuntu.example.org/_sync',{method:'POST',headers,body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(18000)})
 if(!res.ok)throw Error('HTTP '+res.status)
 const v=await res.json()
 covers.observe(v.coverRequest,state,payload.coverResult).catch(()=>console.error('封面记录未完成'))
 if(v.channelPlan)remember('channelPlan',v.channelPlan)
 if(v.monitoring)remember('monitoring',v.monitoring)
 if(state.featured)remember('featureQueue',state.featured.items.map(w=>w.id))
 if(v.selections){
 const summary=JSON.stringify(v.selections)
 if(get("SELECT value FROM prefs WHERE name='selections'")?.value!==summary)
 run("INSERT OR REPLACE INTO prefs VALUES('selections',?)",summary)
 }
 if(v.ok)stamp=hash
 if(v.need){stamp='';next=1000}
 if(v.events?.length){
 for(const {seq,command} of v.events){
 if(!Number.isSafeInteger(seq)||seq<=ack)throw Error('sync sequence')
 if(!['topic','add','pause','refresh','save','biliSearch'].includes(command.op))throw Error('invalid operation')
 if(command.op==='refresh'&&state.busy)break
 batch(()=>{
 try{apply(command)}catch(e){
 if(command.op==='save'||command.op==='topic')run('INSERT OR REPLACE INTO prefs VALUES(?,?)','cloudConflict:'+seq,JSON.stringify(command))
 run('INSERT INTO runs VALUES(?,?,?,?,?)',Date.now(),'云端','同步','未更新','请核对云端操作 '+seq)
 }
 run("INSERT OR REPLACE INTO prefs VALUES('cloudAck',?)",String(seq))
 })
 ack=seq
 }
 stamp='';next=1500
 }
 failures=0
 confirmed=!!v.channelPlan&&!!v.monitoring
 try{
  if(await uploadReadings())next=1000
  historyError=false
 }catch{
  if(!historyError)run('INSERT INTO runs VALUES(?,?,?,?,?)',Date.now(),'云端','历史同步','未更新','已保留本地记录，将自动重试')
  historyError=true
 }
 }catch(e){if(!failures)console.error('云端同步未完成',e.message.slice(0,80));failures++;next=Math.min(180000,15000*failures)}
 timer=setTimeout(refresh,next)
 return confirmed
 }
 let timer,running
 function refresh(){
  clearTimeout(timer)
  running=step().finally(()=>{running=null})
  return running
 }
 refresh()
 // A heartbeat sent before the slot may have missed a last-second edit.
 return async()=>{
  if(running)await running
  return refresh()
 }
}
