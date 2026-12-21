import {get,run,DAY} from './store.mjs'
import {focusTerms} from './featured.mjs'
const builtInTerms=new Set(focusTerms.map(term=>term.toLowerCase()))
const read=name=>JSON.parse(get('SELECT value FROM prefs WHERE name=?',name)?.value||'null')
export function remember(name,value){
 const next=JSON.stringify(value)
 if(get('SELECT value FROM prefs WHERE name=?',name)?.value!==next)run('INSERT OR REPLACE INTO prefs VALUES(?,?)',name,next)
}
export const channelPlan=()=>read('channelPlan')||{version:0,groups:[{id:'ai',name:'AI',terms:['AI'],platforms:['抖音','X','B站']}]}
export const enabled=(g,site)=>!g.paused&&g.platforms.includes(site)
export const aiEnabled=site=>enabled(channelPlan().groups[0],site)
export const hasSite=site=>channelPlan().groups.some(g=>enabled(g,site))
// One additional query per platform and slot, independent of the built-in AI searches.
function topicTerms(site,groups){
 const terms=new Map()
 for(const g of groups){
  if(!enabled(g,site))continue
  for(const term of g.terms.slice(g.id==='ai'?1:0)){
   const key=term.toLowerCase()
   if(g.id==='ai'&&(site==='抖音'||site==='B站')&&builtInTerms.has(key))continue
   terms.set(key,term)
  }
 }
 return terms
}
const monitorKeys=()=>read('monitoring')?.keys||[]
const asTerms=keys=>new Map(keys.map(t=>[t.toLowerCase(),t]))
const bootPlan=channelPlan(),bootKeys=monitorKeys()
function inspectTopics(site,terms,prior,previous){
 const history=new Map((read('channelResults')?.[site]||[]).map((r,i)=>[r.term.toLowerCase(),{...r,i}]))
 if(site==='抖音指数')for(const [key,term] of terms){
  const trend=read('termTrend:'+term)
  if(trend&&!history.has(key))history.set(key,{at:trend.at,status:'ok'})
 }
 const added=[],pending=[],retry=[],rotation=[]
 for(const [key,term] of terms){
  const row=history.get(key)
  if(!prior.has(key))added.push(term)
  if(!row)pending.push(term)
  else if(row.status?row.status!=='ok':/未更新|等待|未收到/.test(row.detail))retry.push(term)
  if(row)rotation.push({term,at:row.at,i:row.i||0})
 }
 // Give a failed term one prompt retry, then rotate it normally so it cannot block others.
 const queued=(previous?.sites[site]?.queued||[]).filter(t=>terms.has(t.toLowerCase())&&
  (history.get(t.toLowerCase())?.at||0)<previous.at)
 queued.push(...added)
 const selected=queued[0]||retry.find(t=>(history.get(t.toLowerCase()).failures||0)<2)
  ||pending[0]||rotation.sort((a,b)=>a.at-b.at||b.i-a.i)[0]?.term
 return {added,pending,retry,queued,selected}
}
export function checkKeywords(tasks,sync){
 const {version,groups}=channelPlan()
 const previous=read('keywordCheck')
 const keys=monitorKeys()
 const sites={}
 for(const [site,task] of [['抖音','search'],['B站','bili'],['X','x']]){
  if(tasks.includes(task)&&groups.some(g=>enabled(g,site)))sites[site]=inspectTopics(site,topicTerms(site,groups),topicTerms(site,previous?.groups||bootPlan.groups),previous)
 }
 if(keys.length&&tasks.includes('index')&&aiEnabled('抖音')){
  sites['抖音指数']=inspectTopics('抖音指数',asTerms(keys),asTerms(previous?.keys||bootKeys),previous)
 }
 const check={slot:read('dailySlot'),at:Date.now(),sync,version,groups,keys,sites}
 remember('keywordCheck',check)
 return check
}
export function nextTopic(site,check){
 const terms=site==='抖音指数'?asTerms(monitorKeys()):topicTerms(site,channelPlan().groups)
 if(!check)return inspectTopics(site,terms,terms).selected
 const term=check.sites[site]?.selected
 // Do not run a deleted or paused keyword if settings changed during this round.
 return term&&terms.get(term.toLowerCase())
}
export function topicResult(site,term,detail,status='ok'){
 const stats=read('channelResults')||{}
 const active=site==='抖音指数'?asTerms(monitorKeys()):new Set(channelPlan().groups.filter(g=>g.platforms.includes(site)).flatMap(g=>g.terms.map(t=>t.toLowerCase())))
 const prior=stats[site]||[],key=term.toLowerCase()
 const old=prior.find(r=>r.term.toLowerCase()===key)
 const failures=status==='ok'?0:(old?.failures||0)+(status==='failed'?1:0)
 stats[site]=[{term,detail,status,failures,at:Date.now()},...prior.filter(v=>v.term.toLowerCase()!==key&&active.has(v.term.toLowerCase()))]
 remember('channelResults',stats)
}
export const featuredIds=()=>new Set(read('featureQueue')||[])
export function plan(platform,advance=true){
 const {keys=[],authors=[]}=read('monitoring')||{}
 const jobs=authors.filter(k=>k.startsWith(platform+' · ')).map(k=>({term:k.slice(platform.length+3),author:true}))
 if(platform!=='X')jobs.push(...keys.map(term=>({term,author:false})))
 if(!jobs.length)return
 const name='watchCursor:'+platform,n=read(name)||0
 if(advance)remember(name,n+1)
 return jobs[n%jobs.length]
}
// Observations stay outside the ranked pools and push queue. Repeated sightings update one work.
const authors=()=>read('monitoring')?.authors||[]
const matching=(a,b)=>a.trim().toLowerCase()===b.trim().toLowerCase()
export function recordAuthor(key,items,at=Date.now()){
 const who=authors().find(k=>matching(k,key))
 if(!who)return
 const pref='authorFeed:'+who,old=read(pref)||[]
 const byId=new Map(old.map(w=>[w.id,w]))
 for(const {id,title,pub,likes,age} of items){
  if(!title||!(/^(?:b:BV[A-Za-z0-9]{10}|(?:x:)?[0-9]{18,20})$/).test(id))continue
  const prev=byId.get(id)
  if(prev?.at>at)continue
  byId.set(id,{id,title:title.trim().slice(0,200).toWellFormed(),at,
   pub:pub||prev?.pub,age:age?.slice(0,24),likes:likes??prev?.likes})
 }
 const latest=[...byId.values()].filter(w=>at-(w.pub||w.at)<=180*DAY)
 latest.sort((a,b)=>(b.pub||b.at)-(a.pub||a.at))
 remember(pref,latest.slice(0,100))
}
export function authorFeed(){
 return Object.fromEntries(authors().map(k=>[k,read('authorFeed:'+k)||[]]))
}
// Retain only an identifiable public product page, never a tracking URL.
export function product(hint,at){
 try{
  const u=new URL(hint.href),item=String(hint.item||'').trim().replace(/\s+/g,' ').slice(0,90).toWellFormed()
  if(!item||u.protocol!=='https:'||u.username||u.password||u.port||!/(^|\.)(douyin\.com|jinritemai\.com)$/.test(u.hostname))return
  const byPath=/^\/(?:product|goods|view\/product)\/(?:detail\/)?\d{5,24}\/?$/.test(u.pathname)
  const key=['product_id','goods_id','id'].find(k=>/^\d{5,24}$/.test(u.searchParams.get(k)))
  if(!byPath&&(!key||!/^\/(?:product|goods|view\/product|views\/product\/item2)(?:\/detail)?\/?$/.test(u.pathname)))return
  const url=u.origin+u.pathname+(byPath?'':'?'+key+'='+u.searchParams.get(key))
  return {item,url,cart:'已确认挂车',at}
 }catch{return undefined}
}

// Store a bounded set of public excerpts only. Never store commenter profiles.
export function excerpts(messages,prior=[]){
 const texts=Array.isArray(messages)?messages.filter(t=>typeof t==='string').map(t=>t
  .replace(/https?:\/\/\S+/gi,'').replace(/\S+@\S+\.\S+|@[\w\u3400-\u9fff-]+|1[3-9]\d{9}/g,'')
  .replace(/\s+/g,' ').trim().slice(0,160).toWellFormed()).filter(t=>t.length>1):[]
 return [...new Set([...texts,...prior])].slice(0,20)
}
