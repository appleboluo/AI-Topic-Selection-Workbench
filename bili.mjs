import {aiEnabled,nextTopic,topicResult,plan,featuredIds,excerpts,recordAuthor} from './watch.mjs'
import {dramaReason} from './drama.mjs'
// Chrome reads visible search cards. Only public details, counts and limited public excerpts are stored.
import {focusTerms,focus} from './featured.mjs'
import {readChrome} from './sources.mjs'
import {setTimeout as wait} from 'node:timers/promises'
import {DAY,get,run,all,batch,db,reading} from './store.mjs'
db.exec('CREATE TABLE IF NOT EXISTS bili(id TEXT PRIMARY KEY, published INTEGER, seen INTEGER, body TEXT)')
const pref=k=>JSON.parse(get('SELECT value FROM prefs WHERE name=?',k)?.value||'null')
const set=(k,v)=>run('INSERT OR REPLACE INTO prefs VALUES(?,?)',k,JSON.stringify(v))
const clean=t=>String(t||'').replace(/<[^>]*>/g,'').replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').trim().slice(0,200).toWellFormed()
const num=v=>Number.isSafeInteger(v)&&v>=0?v:null
const aiTopic=/(?:\bai(?:gc|gent)?\b|人工智能|智能体|大模型|机器学习|深度学习|神经网络|提示词|openai|chatgpt|gpt[- ]?\d|claude|gemini|deepseek|codex|豆包|即梦|可灵|seedance|ai视频|ai编程|ai应用|aigc)/i
const valid=id=>typeof id==='string'&&/^BV[A-Za-z0-9]{10}$/.test(id)
export const biliQuery=q=>typeof q==='string'&&q.trim()&&q.length<=48&&!/[\x00-\x1f\x7f]/.test(q)
export function candidate(row,query,route){
 const [id,text,author,,duration]=row,title=clean(text)
 if(dramaReason({title})||get("SELECT 1 FROM prefs WHERE name=?", "excludeDrama:b:"+id))return
 if(!valid(id)||!title||!author)return
 if(query.toLowerCase()==='ai'&&!aiTopic.test(title))return
 return {id:'b:'+id,title,author:clean(author),kind:'B站',duration:clean(duration),keywords:[query],routes:[route]}
}
export function fromDetail(w,d,at){
 if(d?.bvid!==w.id.slice(2)||!d.stat||!num(d.pubdate)||d.pubdate*1000>at||num(d.stat.view)==null)return false
 const s=d.stat
 delete w.velocity
 w.publishedAt=d.pubdate*1000
 w.kind='B站 · '+(clean(d.tname)||'视频')
 w.author=clean(d.owner?.name)||w.author
 w.title=clean(d.title)||w.title
 if(dramaReason(w))return false
 w.head={at,source:'B站详情',plays:s.view,likes:num(s.like),coins:num(s.coin),shares:num(s.share),saves:num(s.favorite),comments:num(s.reply),danmaku:num(s.danmaku)}
 return true
}
export function saveVideo(w,ms){
 const old=JSON.parse(get('SELECT body FROM bili WHERE id=?',w.id)?.body||'null')
 if(w.routes?.every(r=>r==='行业关键词')&&!old)w.industryOnly=true
 if(old){
  if(old.industryOnly&&w.routes?.every(r=>['行业关键词','精选复测'].includes(r)))w.industryOnly=true
  if(old.excerpts)w.excerpts=excerpts(w.excerpts,old.excerpts)
  w.keywords=[...new Set([...w.keywords,...old.keywords])].slice(0,12)
  const h=old.head,t=w.head,interval=t.at-h.at
  if(t.source===h.source&&interval>=300000&&interval<=18*3600000){
   w.velocity={from:h.at,to:t.at}
   for(const k of ['plays','likes','saves'])if(t[k]!=null&&h[k]!=null){
    w.velocity[k]=t[k]-h[k]
    w.velocity[k+'PerHour']=w.velocity[k]*3600000/interval
   }
  }
 }
 run('INSERT OR REPLACE INTO bili VALUES(?,?,?,?)',w.id,w.publishedAt,w.head.at,JSON.stringify(w))
 reading(w.id,w.head.at,w.head.source,w.head,ms)
}
export function biliSnapshot(){
 const selected=new Set(Object.keys(pref('selections')?.picks||{}))
 const rows=all('SELECT id,published,body FROM bili ORDER BY seen DESC').filter((r,i)=>selected.has(r.id)||i<900&&r.published>=Date.now()-180*DAY).map(r=>JSON.parse(r.body))
 return {rows,...pref('biliLast'),pending:pref('biliRequest')}
}
export function enqueueBili(p){
 if(!biliQuery(p.query)||![24,72,168,720,2160,4320].includes(p.hours))throw Error('请检查 B 站关键词和发布时间')
 if(pref('biliRequest')||Date.now()-(pref('biliLast')?.at||0)<60000)throw Error('B 站搜索间隔为 1 分钟，请稍后再试')
 set('biliRequest',{query:p.query.trim(),hours:p.hours,requested:Date.now()})
}
let collecting=false
export async function collectBili(request=null,search=(q,days,recent)=>readChrome('bili',q,String(days),recent?'recent':''),check){
 if(collecting)return '部分未更新，已有 B 站任务运行中'
 collecting=true
 const watch=request?null:plan('B站')
 const query=request?.query||watch?.term||focusTerms[(Math.floor((Date.now()+8*3600000)/DAY)*2+(new Date(Date.now()+8*3600000).getUTCHours()>=17?1:0))%focusTerms.length],hours=request?.hours||168
 const at=Date.now(),pool=new Map(),timings=new Map()
 let failed='',ok=0,details=0
 const extra=request?null:nextTopic('B站',check)
 const plans=request?[[hours/24,'关键词搜索']]:!aiEnabled('B站')?[]:[[watch?7:1,watch?'定向观察':'今日高收藏'],[7,'周高收藏']]
 if(extra)plans.push([7,'行业关键词'])
 let extraRead=false
 const queues=[]
 try{
  if(request&&at-request.requested>300000)throw Error('搜索已过期，请重新搜索')
  for(const [days,label] of plans){
   if(ok)await wait(3500)
   const keyword=label==='行业关键词'?extra:label==='周高收藏'?'AI':query
   const targeted=label==='定向观察'&&watch.author
   const {rows}=await search(keyword,days,targeted)
   if(!Array.isArray(rows))throw Error('哔哩哔哩搜索格式变化')
   const hits=targeted?rows.filter(r=>valid(r[0])&&clean(r[2]).toLowerCase()===keyword.toLowerCase()):rows
   if(targeted)recordAuthor('B站 · '+keyword,hits.map(r=>({id:'b:'+r[0],title:clean(r[1]),age:clean(r[3])})),at)
   const items=hits.map(r=>candidate(r,keyword,label)).filter(Boolean)
   if(label==='行业关键词')extraRead=true
   queues.push(items)
   ok++
  }
  const targets=new Map()
  for(let i=0;i<48;i++)for(const queue of queues){
   const item=queue[i]
   if(!item)continue
   if(targets.has(item.id)){
    const prev=targets.get(item.id)
    prev.routes.push(...item.routes)
    prev.keywords=[...new Set([...prev.keywords,...item.keywords])]
   }
   else targets.set(item.id,item)
  }
  const prior=new Set()
  if(!request){
   const ids=featuredIds()
   for(const w of biliSnapshot().rows.filter(w=>ids.has(w.id)&&w.publishedAt>=at-30*DAY&&at-w.head.at>=300000).sort((a,b)=>a.head.at-b.head.at).slice(0,4)){
    prior.add(w.id)
    if(!targets.has(w.id))targets.set(w.id,{...w,routes:['精选复测']})
   }
  }
  let attempts=0
  for(const w of [...targets.values()].sort((a,b)=>Number(prior.has(b.id))-Number(prior.has(a.id)))){
   if(attempts>=(request?10:24))break
   if(attempts++)await wait(4800)
   if(get("SELECT value FROM prefs WHERE name='paused'")?.value==='1')throw Error('定时任务已暂停')
   const start=Date.now()
   const res=await fetch('https://api.bilibili.com/x/web-interface/view?bvid='+w.id.slice(2),{headers:{Referer:'https://www.bilibili.com/'},signal:AbortSignal.timeout(9000),redirect:'error'})
   if(!res.ok)throw Error('B 站响应 HTTP '+res.status)
   const j=await res.json()
   if(j.code===-404||j.code===62002)continue
   if(j.code!==0)throw Error('B 站详情暂不可用')
   if(!fromDetail(w,j.data,Date.now())||w.publishedAt<at-(prior.has(w.id)?720:hours)*3600000)continue
   if(watch?.author&&w.routes.includes('定向观察')&&w.author.toLowerCase()===query.toLowerCase())
    recordAuthor('B站 · '+query,[{id:w.id,title:w.title,pub:w.publishedAt,likes:w.head.likes}],w.head.at)
   if(watch?.author&&w.routes.every(r=>r==='定向观察')&&(!focus(w)||w.author.toLowerCase()!==query.toLowerCase()))continue
   if(!request&&w.head.plays<1000&&w.head.saves<100&&w.head.likes<100)continue
   const midnight=Math.floor((at+28800000)/DAY)*DAY-28800000
   if(!request&&w.publishedAt<midnight)w.routes=w.routes.filter(r=>r!=='今日高收藏')
   if(!w.routes.length)continue
   pool.set(w.id,w);timings.set(w.id,Date.now()-start);details++
  }
  if(!request&&!process.env.DESK_TEST){
   const targets=[...pool.values()].filter(w=>w.head.comments>0).sort((a,b)=>b.head.comments-a.head.comments)
   for(const w of targets.slice(0,2)){
    if(get("SELECT value FROM prefs WHERE name='paused'")?.value==='1')break
    try{w.excerpts=excerpts(await readChrome('biliComments',w.id.slice(2)))}
    catch{failed='视频计数已保留，评论正文未核验';break}
   }
  }
 }catch(e){failed=/^(B 站|哔哩哔哩|后台控制|请先打开|未找到普通|定时任务|搜索已过期)/.test(e.message)?e.message:'B 站读取超时或不可用'}
 try{
  const last={at:Date.now(),manual:!!request,query:request?query:[...(aiEnabled('B站')?[query,'AI']:[]),extra].filter(Boolean).join(' · '),hours,ids:[...pool.keys()],details,failed}
  batch(()=>{
   for(const w of pool.values())saveVideo(w,timings.get(w.id))
   set('biliLast',last)
   if(request)set('biliRequest',null)
  })
  if(extra)topicResult('B站',extra,!extraRead?'关键词搜索未完成 · '+failed:
   '核实 '+[...pool.values()].filter(w=>w.keywords.includes(extra)).length+' 条'+(failed?' · 部分未更新 · '+failed:''),extraRead?'ok':'failed')
  if(!pool.size&&failed)throw Error(failed)
  return query+' · '+pool.size+' 条视频，补齐 '+details+' 条详情'+(failed?' · 部分未更新，'+failed:'')
 }finally{collecting=false}
}
export async function pumpBili(){
 const req=pref('biliRequest')
 if(collecting||!req)return
 let detail,result='成功'
 try{detail=await collectBili(req);if(detail.includes('部分未更新'))result='部分未更新'}
 catch(e){set('biliRequest',null);result='未更新';detail=e.message}
 run('INSERT INTO runs VALUES(?,?,?,?,?)',Date.now(),'手动','B站搜索',result,detail)
}
