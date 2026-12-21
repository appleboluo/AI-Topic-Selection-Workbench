import {workHours} from './signals.js'
import {get,run,all,DAY} from './store.mjs'
import {xPaused} from './x.mjs'
import {collect,pending} from './collect.mjs'

const hour=3600000
const tasks=['track','hot','discover','search','index','own','relations','expand','velocity','fill','x','bili']
export function paused(){return get("SELECT value FROM prefs WHERE name='paused'")?.value==='1'}

// Clock slots are in UTC+8 regardless of the Mac's current timezone. Allow one
// minute for the 15s timer to wake up, never replay missed slots on login.
function nextSlot(now){
 const last=Number(get("SELECT value FROM prefs WHERE name='dailySlot'")?.value||0)
 const earliest=Math.max(now-59999,last+1)
 const midnight=Math.floor((earliest+8*hour)/DAY)*DAY-8*hour
 return [...workHours,24+workHours[0]].map(h=>midnight+h*hour).find(slot=>slot>=earliest)
}
export function schedule(now=Date.now()){
 const next=nextSlot(now),hold=xPaused()
 return tasks.map(key=>key==='x'&&hold?{key,paused:true,next:null}:{key,next})
}
export function tick(now=Date.now(),start=collect){
 if(paused()||pending.task)return
 const plan=schedule(now),slot=plan[0].next
 if(slot>now)return
 // Claim the whole batch before network access, including on restart or failure.
 const claim=run(`INSERT INTO prefs(name,value) VALUES('dailySlot',?)
  ON CONFLICT(name) DO UPDATE SET value=excluded.value
  WHERE CAST(prefs.value AS INTEGER)<CAST(excluded.value AS INTEGER)`,String(slot))
 if(!claim.changes)return
 const batch=start('定时',plan.filter(t=>!t.paused).map(t=>t.key))
 return Promise.resolve(batch).then(()=>{
  if(!paused()&&Number(get("SELECT value FROM prefs WHERE name='dailySlot'")?.value)===slot)finishRound(slot,Date.now())
 }).catch(e=>console.error('本轮采集未正常结束，跳过增长提醒',e.message))
}

// Use the latest observation from the preceding run, never a search result
// taken earlier within this run. Expose only the three public counters.
export function finishRound(slot,done){
 const last=JSON.parse(get("SELECT value FROM prefs WHERE name='finishedRound'")?.value||'null')
 const previous={}
 const start=last?.slot??(slot-18*hour)
 const end=Math.min(last?.done??(slot-1),slot-1)
 const rows=all(`SELECT id,at,body FROM readings WHERE at BETWEEN ? AND ?
    AND id IN (SELECT id FROM readings WHERE at BETWEEN ? AND ?)
    ORDER BY at`,start,end,slot,done)
 for(const {id,at,body} of rows){
  const {source,likes,saves,views}=JSON.parse(body)
  if(id.startsWith('x:')?!['X 搜索','X 详情'].includes(source):source!=='详情')continue
  previous[id]={at,likes,saves,views}
 }
 run("INSERT OR REPLACE INTO prefs VALUES('finishedRound',?)",JSON.stringify({slot,done,previous}))
}
export function roundStatus(){
 const slot=Number(get("SELECT value FROM prefs WHERE name='dailySlot'")?.value)
 if(!slot)return
 const result=JSON.parse(get("SELECT value FROM prefs WHERE name='finishedRound'")?.value||'null')
 return result?.slot===slot?result:{slot}
}
