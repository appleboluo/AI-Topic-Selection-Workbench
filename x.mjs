import {aiEnabled,nextTopic,topicResult,plan,featuredIds,excerpts,recordAuthor} from './watch.mjs'
import {dramaReason} from './drama.mjs'
import {get,run,all,batch,db,DAY,reading} from './store.mjs'
import {readChrome} from './sources.mjs'
import {xImage} from './cover.mjs'
const provider='Chrome'

db.exec('CREATE TABLE IF NOT EXISTS xposts(id TEXT PRIMARY KEY,published INTEGER,body TEXT)')
function save(w){
 run('INSERT OR REPLACE INTO xposts VALUES(?,?,?)',w.id,w.publishedAt,JSON.stringify(w))
}
function relevant(w){
 if(w.edited||w.board!=='科研突破')return true
 return /our (work|paper|research|study|model)|we (propose|present|introduce|show|found|release)|arxiv|博士生导师|我们的研究|我们的论文|研究团队|论文地址/i.test(w.text)||/^(rasbt|ProfBuehlerMIT|astro_nolan|pratyushmaini|jiayi_pirate)$/i.test(w.handle)
}
// Team selections stay accessible even when the discovery pool rotates.
function xPicked(){
 const summary=get("SELECT value FROM prefs WHERE name='selections'")?.value
 const picks=summary?JSON.parse(summary)?.picks:null
 return new Set(Object.keys(picks||{}).filter(k=>k.startsWith('x:')&&picks[k].length))
}
// An X hold is independent of the global timer. Only the Mac owner may clear it.
export const xPaused=()=>get("SELECT value FROM prefs WHERE name='xPaused'")?.value==='1'
export function xSnapshot(){
 const picked=xPicked()
 return {...JSON.parse(get("SELECT value FROM prefs WHERE name='xStatus'")?.value||'{}'),
  provider,paused:xPaused(),
  lastSuccess:get("SELECT max(at) AS at FROM runs WHERE task IN ('X · AI 选题','X · 24 小时复测','X · 单组测试') AND result='成功'").at,
  rows:all('SELECT body FROM xposts ORDER BY published DESC').map(r=>JSON.parse(r.body)).filter((w,i)=>picked.has(w.id)||(i<1800&&relevant(w)))}
}
export function metrics(raw){
 const v=key=>{const m=raw.replace(/(\d),(?=\d{3})/g,'$1').match(new RegExp('(?:^|[,，、]\\s*)([0-9]+)\\s*(?:'+key+')','i'));return m?Number(m[1]):null}
 return {views:v('views?|次观看|观看|次查看|查看|次浏览|浏览'),likes:v('likes?|喜欢|个赞|赞'),saves:v('bookmarks?|书签|次加入书签|次收藏|收藏|个书签'),shares:v('reposts?|转帖|次转帖|次转发|转发'),comments:v('repl(?:y|ies)|回复|条回复')}
}
function merge(r,board,old,now,source,ms){
 // A collapsed card must not replace a previously verified full post.
 const preserve=!!(r.counters&&old?.text)
 const publishedAt=preserve?old.publishedAt:Date.parse(r.at)
 const text=preserve?old.text:r.text?.trim().toWellFormed()
 if(dramaReason({text}))return
 if(!/^\d{18,20}$/.test(r.id)||!/^\w{1,15}$/.test(r.user)||!text||!(now>=publishedAt&&now-publishedAt<=180*DAY))return
 const m=r.counters??metrics(r.metrics)
 if(m.likes===null)return
 if(!old){
  if(/political|mar-a-lago|dinner guest list|体香|threat to humanity|last days of humanity|Claude 小姐|ai generated mess|No community notes|editorial board on AI policy|PM @|meet PM|logo for Café|no AI\b|unembellished|new victim|gemmhouse|uncensored|weekly promo|lowest in the|hidden subscription|隐藏订阅|盯盘|交易策略|炒币|破解|战争|代充|porn|free right now|政党|炸弹|white house|israel|congress|republicans?|democrats?|war against|government|pentagon|gobierna/i.test(text))return
  if(text.length<60&&!xImage(r.media)&&!/^(OpenAI|sama|AnthropicAI|GoogleDeepMind)$/i.test(r.user))return
  if(/gemini/i.test(text)&&!/Google|model|agent|GPT|Claude|AI|GenAI|DeepMind|Nano|Pro|Flash|Neon|谷歌|智能|模型|编程|代码|视频|图像/i.test(text))return
  if(/^(sama|OpenAI|OpenAIDevs|AnthropicAI|GoogleDeepMind|GoogleAI|demishassabis|claudeai|howietl|karpathy|AndrewYNg|ylecun|perplexity_ai|NVIDIA|NVIDIANews|NVIDIAAI|GeminiApp|sundarpichai|gdb|sundarpichai)$/i.test(r.user))board='大佬言论'
  else if(/\b(interview|podcast)\b|访谈|采访/i.test(text))board='深度访谈'
  else if(/our (paper|research)|we (propose|present)|arxiv/i.test(text))board='科研突破'
  if(/^(Kalshi|Polymarket|WatcherGuru)$/i.test(r.user))return
  if(/\b(?:trump|senators?|crypto|bitcoin|nsfw|airdrop|giveaway|politics|elections?|onlyfans)\b|抽奖|白嫖|返佣|破解|破甲|色情|加群|限时免费|转发抽|特朗普/i.test(text))return
  if(!relevant({board,text,handle:r.user}))return
  const hours=(now-publishedAt)/3600000
  const highSaves=m.saves>=100&&m.likes>=120
  const floor=hours<=4?180:hours<=24?300:board==='深度访谈'?400:board==='科研突破'?500:1000
  if(board!=='行业关键词'&&!/\b(ai|agi|gpt\w*|LLMs?|claude|chatgpt|gemini|anthropic|openai|agents?|deepmind|reasoning|language models?|neural|artificial intelligence|robotics|deepseek|seedance|hyperagent|nano banana|openclaw|copilot|codex|jensen huang|sam altman|dario amodei)\b|人工智能|大模型|生成式|智能体/i.test(text))return
  if(/giveaway|airdrop|crypto|election|president trump|nsfw|follow .{0,15}retweet/i.test(text))return
  if(m.likes<floor&&!(hours<=24&&highSaves)){
   // A private first reading can establish growth before the post reaches the listing floor.
   if(hours<=1&&m.likes>=60){record('x:'+r.id,{...m,at:now,viewAt:now});reading('x:'+r.id,now,source,m,ms)}
   return
  }
 }
 const head={...m,at:now,viewAt:m.views!=null?now:old?.head.viewAt,views:m.views??old?.head.views??null}
 const item={...old,id:'x:'+r.id,author:r.author?.toWellFormed()||r.user,handle:r.user,board:old?.board||board,publishedAt,
  title:old?.edited||preserve?old.title:text.replace(/https?:\/\/\S+/g,'').trim().split('\n')[0].slice(0,124).toWellFormed()||r.user,
  text,media:xImage(r.media)?r.media:old?.media,head}
 if(r.counters){
  item.provider=r.provider||provider
  if(r.followers!=null)item.reportedFollowers=r.followers
 }
 if(source==='X 详情'&&r.replies?.length)item.excerpts=excerpts(r.replies,old?.excerpts)
 if(item.title!==old?.title)delete item.titleZh
 if(item.text!==old?.text)delete item.textZh
 return item
}

const HOUR=3600000
const MINUTE=60000
export function xQueries(at){
 const since=Math.floor((at-DAY)/1000)
 const recent=[
  ['大佬言论','(from:sama OR from:OpenAI OR from:AnthropicAI OR from:GoogleDeepMind OR from:demishassabis OR from:claudeai OR from:karpathy OR from:GoogleAI OR from:perplexity_ai OR from:OpenAIDevs OR from:howietl) min_faves:150'],
  ['深度访谈','(AI OR OpenAI OR Anthropic OR ChatGPT OR Claude OR "Jensen Huang") (interview OR podcast OR "Dario Amodei" OR "Sam Altman") filter:videos min_faves:120'],
  ['科研突破','("our paper" OR "we introduce" OR "we present" OR "we propose" OR "our work" OR "PhD") (AI OR agents OR LLM OR reasoning OR models) min_faves:100'],
  ['民间 AI 实验','("AI tools" OR "AI workflow" OR "AI agent" OR "AI model" OR "AI coding" OR 人工智能 OR "AI business" OR "AI tutorial" OR Gemini OR Claude OR ChatGPT) min_faves:120']
 ]
 return recent.map(([board,q])=>[board,q+' -filter:replies since_time:'+since,'top'])
}
db.exec('CREATE TABLE IF NOT EXISTS x_history(id TEXT,at INTEGER,likes INTEGER,views INTEGER,saves INTEGER,PRIMARY KEY(id,at))')
function archiveX(id,h,source='X 历史',ms=null){
 // A cached view count may be older than the like reading.
 reading(id,h.at,source,{...h,views:h.viewAt===h.at?h.views:null},ms)
}
if(!get("SELECT 1 FROM prefs WHERE name='xReadingsSeed'"))batch(()=>{
 const heads=all('SELECT body FROM xposts').map(row=>JSON.parse(row.body))
 for(const w of heads)archiveX(w.id,w.head)
 for(const row of all('SELECT * FROM x_history ORDER BY at'))reading(row.id,row.at,'X 历史',row)
 for(const {id,head:h} of heads)if(h.viewAt&&h.viewAt!==h.at&&h.views!=null)reading(id,h.viewAt,'X 历史',{views:h.views})
 run("INSERT INTO prefs VALUES('xReadingsSeed','1')")
})
function record(id,h){
 run('INSERT OR IGNORE INTO x_history VALUES(?,?,?,?,?)',id,h.at,h.likes,h.viewAt===h.at?h.views:null,h.saves)
}
export function xSpeed(w){
 const h=w.head, result={}
 if(h.at-w.publishedAt>DAY)return result
 const history=all('SELECT * FROM x_history WHERE id=? AND at BETWEEN ? AND ? ORDER BY at DESC',w.id,h.at-18*HOUR,h.at-5*MINUTE)
 for(const k of ['likes','views','saves']){
  const to=k==='views'?h.viewAt:h.at
  if(!to||h[k]==null)continue
  const prev=history.find(s=>s[k]!=null&&to-s.at>=5*MINUTE&&to-s.at<=18*HOUR)
  if(prev){
   const delta=h[k]-prev[k]
   result[k]={from:prev.at,to,delta,rate:Math.round(delta*HOUR/(to-prev.at))}
  }
 }
 return result
}
function observe(r,board,at,source,ms){
 const id='x:'+r.id
 const old=JSON.parse(get('SELECT body FROM xposts WHERE id=?',id)?.body||'null')
 if(old?.head.at>at||(old&&r.counters&&old.handle.toLowerCase()!==r.user.toLowerCase()))return
 const w=merge(r,board,old,at,source,ms)
 if(w&&r.channelTerm){
  w.keywords=[...new Set([r.channelTerm,...(old?.keywords||[])])].slice(0,48)
  if(!old&&board==='行业关键词')w.industryOnly=true
 }else if(w&&source==='X 搜索')delete w.industryOnly
 if(!w)return
 if(old)record(id,old.head)
 record(id,w.head)
 archiveX(id,w.head,source,ms)
 w.speed=xSpeed(w)
 save(w)
 return w
}
export function importX(pages){
 const ids=new Set()
 batch(()=>{
  for(const {rows,board,at,source='X 搜索',ms=null} of pages.sort((a,b)=>a.at-b.at)){
   for(const row of rows){
    const pub=Date.parse(row.at)
    if(/^\d{18,20}$/.test(row.id)&&/^\w{1,15}$/.test(row.user)&&row.text&&pub<=at&&at-pub<=180*DAY&&Math.abs(Number((BigInt(row.id)>>22n)+1288834974657n)-pub)<MINUTE){
     recordAuthor('X · @'+row.user,[{id:'x:'+row.id,title:row.text,pub,likes:(row.counters??metrics(row.metrics||'')).likes}],at)
    }
    const w=observe(row,board,at,source,ms)
    if(w)ids.add(w.id)
   }
  }
 })
 return ids
}
function priority(w,now){
 const h=w.head,age=Math.max(0.5,(now-w.publishedAt)/HOUR)
 const recent=k=>now-w.speed?.[k]?.to<HOUR?Math.max(0,w.speed[k].rate):0
 // Rates drive follow-up scheduling. Totals only select posts needing a first measurement.
 const heat=Math.max(recent('views')/10000,recent('likes')/100,recent('saves')/40)
 const initial=Math.max((h.likes||0)/300,(h.saves||0)/100,(h.views||0)/80000)/age
 const wait=(now-(h.viewAt||h.at))/MINUTE
 return Math.min(18,Math.log2(1+heat+initial)*3)+(h.viewAt?0:9)+Math.min(90,wait)*0.65
}
// Keep one measured set of counters per post, preferring the actual detail page.
export async function chromePages(req,stopped,read=readChrome){
 const seen=new Map(),issues=[],scanned={}
 const jobs=Object.entries(req.queries).map(([board,q])=>({board,args:['xsearch',q]}))
 for(const {handle,id} of req.recheck)jobs.push({board:'民间 AI 实验',id,handle,args:['xpost',handle,id]})
 for(const {board,id,handle,args} of jobs){
  if(stopped())throw Error('已暂停 X 采集')
  const start=Date.now()
  let rows
  try{rows=await read(...args)}
  catch(e){
   if(/^X (单条内容或计数缺失|页面暂无内容|页面未能稳定加载)$/.test(e.message)){
    issues.push((id?'复测':board)+'缺少可核对内容')
    continue
   }
   issues.push(/^(X |请先打开|未找到普通|后台控制|Chrome )/.test(e.message)?e.message:'Chrome 读取失败')
   break
  }
  const at=Date.now()
  let valid=0
  for(const r of rows){
   if(!/^\d{18,20}$/.test(r.id)||!/^\w{1,15}$/.test(r.user)||(!id&&!r.text?.trim()))continue
   if(id&&(id!==r.id||handle.toLowerCase()!==r.user.toLowerCase()))continue
   const pub=Number((BigInt(r.id)>>22n)+1288834974657n)
   // Current X cards show relative time only. Public post IDs encode creation time.
   if(pub>at||at-pub>180*DAY||(!id&&pub<req.start-DAY))continue
   if(r.at!=null&&!(Math.abs(Date.parse(r.at)-pub)<MINUTE))continue
   const published=r.at??new Date(pub).toISOString()
   const counters=metrics(r.metrics||'')
   if(counters.likes==null||Object.values(counters).some(v=>v!=null&&(!Number.isSafeInteger(v)||v>=1e12)))continue
   valid++
   const prior=seen.get(r.id)
   if(prior&&!id){
    if(board==='行业关键词')prior.rows[0].channelTerm=req.term
    continue
   }
   const channelTerm=board==='行业关键词'?req.term:prior?.rows[0].channelTerm
   seen.set(r.id,{board:prior?.board||board,at,source:id?'X 详情':'X 搜索',ms:at-start,rows:[{...r,at:published,counters,provider,channelTerm}]})
  }
  if(!id)scanned[board]=valid
  if(rows.length&&!valid)issues.push((id?'复测':board)+'未通过校验')
 }
 if(!seen.size&&issues.length)throw Error([...new Set(issues)].join('，'))
 return {pages:[...seen.values()],issues,scanned}
}

export async function collectX(read=chromePages,check){
 if(xPaused())throw Error('已暂停 X 采集')
 const before=xSnapshot(),started=Date.now()
 const jobs=aiEnabled('X')?xQueries(started):[]
 const term=nextTopic('X',check)
 if(term)jobs.push(['行业关键词','"'+term+'" min_faves:120 -filter:replies since_time:'+Math.floor((started-DAY)/1000),'top'])
 if(!jobs.length)return '该平台未启用'
 const target=plan('X')?.term
 if(aiEnabled('X')&&/^@[A-Za-z0-9_]{1,15}$/.test(target))jobs[0][1]='('+jobs[0][1].split(' -filter:')[0]+') OR (from:'+target.slice(1)+') -filter:replies since_time:'+Math.floor((started-DAY)/1000)
 const targets=before.rows.filter(w=>started-w.publishedAt<DAY&&started-w.head.at>=5*MINUTE)
 targets.sort((a,b)=>priority(b,started)-priority(a,started))
 const featured=featuredIds()
 const previous=before.rows.filter(w=>featured.has(w.id)&&started-w.publishedAt<=30*DAY&&started-w.head.at>=5*MINUTE).sort((a,b)=>a.head.at-b.head.at)
 const chosen=[...new Set([...previous.slice(0,1),...targets,...previous])].slice(0,2)
 const req={start:started,term,queries:Object.fromEntries(jobs.map(([k,q])=>[k,q])),recheck:chosen.map(w=>({handle:w.handle,id:w.id.slice(2)}))}
 const stopped=()=>xPaused()||get("SELECT value FROM prefs WHERE name='paused'")?.value==='1'
 if(stopped())throw Error('已暂停 X 采集')
 if(term)topicResult('X',term,'正在通过 Chrome 搜索','waiting')
 try{
  const {pages,issues=[],scanned}=await read(req,stopped)
  if(stopped())throw Error('已暂停 X 采集')
  if(term){
   const results=pages.filter(p=>p.board==='行业关键词')
   for(const p of results)for(const row of p.rows)row.channelTerm=term
   const n=scanned?scanned['行业关键词']:results.length
   const ok=n!=null&&!issues.some(i=>i.startsWith('行业关键词'))
   topicResult('X',term,ok?'Chrome 核实 '+n+' 条':'Chrome 搜索未完成',ok?'ok':'failed')
  }
  return finishX(pages,jobs,chosen,issues,scanned)
 }catch(e){
  if(term)topicResult('X',term,'Chrome 搜索未更新','failed')
  throw e
 }
}
function finishX(pages,jobs,chosen,issues,scanned){
 const known=new Set(all('SELECT id FROM xposts').map(w=>w.id))
 const seen=new Set(),counts={}
 let details=0
 const ids=importX(pages)
 for(const [board] of jobs)counts[board]=0
 for(const page of pages){
  const id='x:'+page.rows[0].id
  if(!ids.has(id)||seen.has(id))continue
  seen.add(id)
  if(page.source==='X 详情')details++
  else counts[page.board]++
 }
 const miss=chosen.length-details
 const added=[...seen].filter(id=>!known.has(id)).length
 const at=Date.now()
 batch(()=>{
  run('DELETE FROM x_history WHERE at<?',at-DAY)
  run('DELETE FROM xposts WHERE (published<? OR id NOT IN (SELECT id FROM xposts ORDER BY published DESC LIMIT 1800)) AND id NOT IN (SELECT value FROM json_each(?))',at-180*DAY,JSON.stringify([...xPicked()]))
  const data={at,counts,scanned,samples:pages.length,details,miss,added,updated:seen.size,checked:at,rechecks:details}
  run("INSERT OR REPLACE INTO prefs VALUES('xStatus',?)",JSON.stringify(data))
 })
 if(miss)issues.push('复测缺失 '+miss+' 条')
 return provider+' · '+pages.length+' 条有效样本，新增 '+added+' 条，更新 '+(seen.size-added)+' 条，复测 '+details+' 条'+
  (issues.length?' · 未更新 '+issues.join('，'):'')
}
