import {checkKeywords,aiEnabled,hasSite,featuredIds,remember,product} from './watch.mjs'
import {dramaReason} from './drama.mjs'
import {focus} from './featured.mjs'
import {collectBili} from './bili.mjs'
import {industrySearch,search,index,own,readChrome,relations,expand} from './sources.mjs'
import {chromium} from 'playwright-core'
import {all,run,get,stage,qualify,recent,velocity,batch,sample} from './store.mjs'
const domain='https://www.douyin.com/'
export const indexURL='https://creator.douyin.com/creator-micro/creator-count/arithmetic-index'
const clean=s=>s.split('\n').map(t=>t.trim()).filter(Boolean)
const metric=/^\d+(?:\.\d+)?[万亿]?$/
const ai=/(?:\bai\b|aigc|chatgpt|人工智能|大模型|deepseek|豆包|gemini|claude|智能体|提示词|通义千问|即梦|可灵|codex)/i
export function parseWork(body){
 const lines=clean(body)
 const at=lines.findIndex(l=>/^发布时间[：:]/.test(l))
 if(at<0)return
 const published=lines[at].match(/20\d\d-\d\d-\d\d \d\d:\d\d/)?.[0]
 const end=lines[at-1]==='举报'?at-1:at
 const playPattern=/^(?:播放量|播放次数)[：:]?\s*(\d+(?:\.\d+)?[万亿]?)$|^(\d+(?:\.\d+)?[万亿]?)\s*次播放$/
 const group=lines.slice(Math.max(0,end-5),end)
 const played=group.findIndex((x,i)=>i>0&&playPattern.test(x))
 const match=played>=0?group[played].match(playPattern):null
 const labels=['点赞','评论','收藏','分享']
 const metrics=group.filter((_,i)=>i!==played).slice(-4).map((v,i)=>v===labels[i]||(i===1&&v==='抢首评')?'':v)
 if(!published||metrics.length!==4||!metric.test(metrics[0])||!metrics.every(v=>v===''||metric.test(v)))return
 const quotes=[]
 for(let i=at+1;i<lines.length-3&&quotes.length<20;i++){
 if(lines[i]==='...'&&/^(?:刚刚|\d+(?:分钟|小时|天|周|月)前|昨天|\d+-\d+)/.test(lines[i+2])&&metric.test(lines[i+3])&&lines[i+4]==='分享')quotes.push([lines[i+1].slice(0,120),lines[i+3]])
 }
 return {published,metrics,quotes,title:lines[end-(match?6:5)],plays:match?.[1]||match?.[2]||''}
}
export function parseHot(body){
 const lines=clean(body),trends=[]
 for(let i=2;i<lines.length;i++){
 if(!/^\d+(?:\.\d+)?[万亿]?热度$/.test(lines[i]))continue
 const rank=Number(lines[i-2])
 if(rank>=1&&rank<=50&&!trends.some(t=>t.rank===rank))trends.push({rank,name:lines[i-1],heat:lines[i].replace('热度','')})
 }
 return trends
}
export async function browser(visible=false){
 return chromium.launchPersistentContext('data/browser',{channel:'chrome',locale:'zh-CN',headless:!visible,args:['--mute-audio'],viewport:{width:1500,height:940},timeout:20000})
}
async function open(context,part,pattern,read){
 const p=await context.newPage()
 try{
 p.setDefaultTimeout(7000)
 await p.goto(domain+part,{waitUntil:'commit',timeout:18000})
 for(let step=0;step<22;step++){
 await p.waitForTimeout(800)
 const body=await p.locator('body').innerText({timeout:2200}).catch(()=>'')
 if(/验证码中间页|安全验证/.test(await p.title())||/拖动滑块|请完成下列验证/.test(body))throw Error('需要在抖音页面完成验证')
 if(pattern.test(body)){await p.waitForTimeout(1350);return await read(p,await p.locator('body').innerText())}
 }
 throw Error('未读到有效内容，请检查登录或页面加载')
 }finally{await p.close().catch(()=>{})}
}
async function links(p){
 return await p.locator('a[href*="/video/"]').evaluateAll(anchors=>anchors.filter(a=>a.getClientRects().length).map(a=>[a.href,a.innerText]).filter(x=>x[1].length>9))
}
export function cards(items,kind,at){
 let count=0
 for(const [href,text] of items){
 const id=href.match(/^https:\/\/www\.douyin\.com\/video\/(\d{18,20})/)?.[1]
 const lines=clean(text),author=lines.find(l=>l.startsWith('@'))?.slice(1)
 const title=lines.filter(l=>!l.startsWith('@')&&!l.startsWith('·')&&!metric.test(l)&&!/^\d+:\d+|人在看$|^热点：/.test(l)).join(' ').slice(0,160)
 if(!id||title.length<5||!ai.test(title))continue
 if(lines.some(l=>/^(?:·\s*)?(?:(?:[7-9]|\d\d+)个?月前|\d+年前|(?:18[1-9]|19\d|[2-9]\d\d|\d{4,})天前)$/.test(l)))continue
 if(!stage({id,kind,title,author,at}))continue
 count++
 if(count>=10)break
 }
 return count
}
async function detail(c,w,discover=false){
 const start=Date.now()
 return open(c,'video/'+w.id,/发布时间[：:]/,async(p,body)=>{
 const data=parseWork(body)
 if(!data||new URL(p.url()).pathname!='/video/'+w.id||w.published&&w.published!==data.published)throw Error('作品时间或计数未能核对')
 const hint=await p.evaluate(function(){
 const anchors=Array.from(document.querySelectorAll('a[href]')).filter(a=>{
  if(!a.getClientRects().length||!a.closest('[data-e2e*="product"],[class*="product-anchor"],[class*="goods-anchor"]'))return false
  let p=a
  for(let i=0;i<6&&p;i++,p=p.parentElement){
   if(p===document.body||p.querySelector('[data-e2e*="comment-list"]'))break
   const text=p.innerText||''
   if(text.length<1800&&/^发布时间[：:]/m.test(text))return true
  }
  return false
 })
 if(anchors.length===1)return {href:anchors[0].href,item:anchors[0].innerText}
}).catch(()=>null)
 const related=discover?await links(p):[]
 const author=await p.locator('a[href*="/user/"]').evaluateAll(anchors=>{
 for(const a of anchors){
 const name=a.innerText.trim(),box=a.parentElement?.parentElement?.innerText.trim()||''
 const m=box.match(/粉丝\s*([\d.]+[万亿]?)\s*获赞/)
 if(name&&name.length<60&&m&&box.startsWith(name)&&box.length<135)return {name,fans:m[1]}
 }
 })
 const at=Date.now()
 let count
 batch(()=>{
 if(!qualify(w,data.published,at))return
 const listing=product(hint,at)
 if(listing)remember('product:'+w.id,listing)
 sample(w.id,at,'详情',data.metrics,data.quotes,data.plays,at-start)
 run('DELETE FROM attempts WHERE id=?',w.id)
 if(author&&(!w.author||w.author===author.name))run('UPDATE works SET author=?,fans=? WHERE id=?',author.name,author.fans,w.id)
 if(w.kind==='手动添加'&&data.title)run('UPDATE works SET title=? WHERE id=?',data.title.slice(0,160),w.id)
 run('UPDATE works SET published=? WHERE id=?',data.published,w.id)
 count=cards(related.filter(([,text])=>!/^\d+:\d+播放中$/.test(text)),'AI 关联',at)
 })
 if(count===undefined)return false
 return data.metrics[0]+' 赞 · '+(data.metrics[2]?data.metrics[2]+' 藏':'未显示收藏数')+' · '+(data.plays?data.plays+' 播放':'未显示播放量')+(count?' · 新线索 '+count:'')
 })
}
async function hot(c){
 return open(c,'hot',/万热度/,async(p,body)=>{
 const rows=parseHot(body)
 if(rows.length<5)throw Error('榜单未完整加载')
 const at=Date.now(),items=await links(p)
 batch(()=>{
 for(const t of rows)run('INSERT INTO trends VALUES(?,?,?,?)',at,t.rank,t.name,t.heat)
 cards(items,'AI 关联',at)
 })
 return rows.length+' 个带名次的热点'
 })
}
export function log(mode,task,result,detail){run('INSERT INTO runs VALUES(?,?,?,?,?)',Date.now(),mode,task,result,detail)}
export const pending={task:''}
async function signedDetail(w){
 const start=Date.now()
 const page=await readChrome('detail',w.id)
 const data=parseWork(page.body)
 if(!data||w.published&&w.published!==data.published)throw Error('作品时间或计数未能核对')
 return batch(()=>{
 if(!qualify(w,data.published))return false
 const at=Date.now()
 const listing=product(page.product,at)
 if(listing)remember('product:'+w.id,listing)
 sample(w.id,at,'详情',data.metrics,data.quotes,data.plays,at-start)
 run("UPDATE works SET published=?,author=CASE WHEN author='' THEN ? ELSE author END WHERE id=?",data.published,page.author,w.id)
 run('DELETE FROM attempts WHERE id=?',w.id)
 return data.metrics[0]+' 赞 · '+(data.metrics[2]?data.metrics[2]+' 藏':'未显示收藏数')
 })
}
export function backlog(){
 return all(`WITH queue AS (
 SELECT id,kind,title,author,added,watch,published,0 candidate FROM works
 WHERE watch=1 OR published='' OR published>=datetime('now','+8 hours','-180 days')
 UNION ALL
 SELECT id,kind,title,author,added,0,'',1 FROM candidates c
 WHERE c.added>0 AND NOT EXISTS(SELECT 1 FROM works WHERE id=c.id)
 ) SELECT w.* FROM queue w LEFT JOIN attempts a ON a.id=w.id
 WHERE w.id NOT LIKE 'topic:%' AND (a.at IS NULL OR a.at<?)
 AND NOT EXISTS(SELECT 1 FROM samples s WHERE s.id=w.id AND s.likes!='' AND (s.saves!='' OR (s.source='详情' AND s.at>?)))
 ORDER BY w.watch DESC, (w.kind='关键词搜索' AND w.added>strftime('%s','now','-3 hours')*1000) DESC, EXISTS(SELECT 1 FROM hits WHERE hits.id=w.id AND period='一天内') DESC, EXISTS(SELECT 1 FROM prefs p,json_each(p.value,'$.rows') j WHERE p.name='latestSearch' AND json_extract(j.value,'$.id')=w.id) DESC,
 w.kind IN ('AI 搜索','关键词搜索') DESC, a.at IS NULL DESC, w.added DESC LIMIT 120`,Date.now()-6*3600000,Date.now()-24*3600000).filter(w=>w.watch||!w.candidate||!dramaReason(w)).sort((a,b)=>b.watch-a.watch||Number(b.kind==='关键词搜索'||!!focus(b))-Number(a.kind==='关键词搜索'||!!focus(a)))
 .filter((w,i,rows)=>w.kind!=='关键词搜索'||rows.slice(0,i).filter(t=>t.kind==='关键词搜索').length<4||rows.filter(t=>t.kind!=='关键词搜索').length<8).slice(0,12)
}
export function speedQueue(now=Date.now()){
 const rows=all("SELECT * FROM works WHERE watch=0 AND published!='' AND id NOT LIKE 'topic:%'").filter(w=>recent(w.published,now,3))
 const recentSamples=[]
 for(const w of rows){
 const samples=all("SELECT at,source,likes,saves FROM samples WHERE id=? AND source='详情' ORDER BY at DESC LIMIT 6",w.id)
 const h=samples[0]
 if(!h||now-h.at<5*60000||!/^\d+$/.test(h.likes)&&!/^\d+$/.test(h.saves))continue
 if(get('SELECT 1 FROM attempts WHERE id=? AND at>?',w.id,now-3600000))continue
 const v=velocity(samples)
 const priority=(v?.likesPerHour||0)+(v?.savesPerHour||0)
 recentSamples.push({w,at:h.at,priority,day:recent(w.published,now,1),baseline:!v})
 }
 const leaders=recentSamples.filter(x=>x.priority>0).sort((a,b)=>b.priority-a.priority).slice(0,5)
 recentSamples.sort((a,b)=>b.day-a.day||b.baseline-a.baseline||a.at-b.at)
 const featured=featuredIds()
 const recheck=all(`SELECT w.*,max(s.at) lastAt FROM works w JOIN samples s ON s.id=w.id AND s.source='详情'
 WHERE w.watch=0 AND NOT EXISTS(SELECT 1 FROM attempts a WHERE a.id=w.id AND a.at>?) GROUP BY w.id ORDER BY lastAt`,now-3600000)
 .filter(w=>featured.has(w.id)&&recent(w.published,now,30)&&now-w.lastAt>=300000)
 const candidates=[...recheck.slice(0,8),...leaders.map(x=>x.w),...recentSamples.map(x=>x.w),...recheck]
 return [...new Map(candidates.map(w=>[w.id,w])).values()].slice(0,16)
}
export async function fill(resample=false){
 if(pending.task||get("SELECT value FROM prefs WHERE name='paused'")?.value==='1')return
 const queue=resample?speedQueue():backlog()
 if(!queue.length){if(resample)log('定时','新作增速','成功','暂时没有适合复测的新作');return}
 pending.task='补齐作品数据'
 let c,ok=0,bad=0,expired=0,stop=false,cursor=0
 const signed=Number(get("SELECT value FROM prefs WHERE name='signedUntil'")?.value||0)>Date.now()
 async function worker(){
 while(!stop&&cursor<queue.length){
 const w=queue[cursor++]
 pending.task=(resample?'新作增速 ':'补齐详情 ')+cursor+'/'+queue.length
 try{const result=signed?await signedDetail(w):await detail(c,w);if(result===false)expired++;else ok++}
 catch(e){
 const reason=/^[\u4e00-\u9fff]/.test(e.message)?e.message:'页面加载失败'
 run('INSERT OR REPLACE INTO attempts VALUES(?,?,?)',w.id,Date.now(),reason)
 bad++
 if(reason.includes('验证')||reason.includes('Chrome')||bad>=3)stop=true
 if(!signed&&reason.includes('未读到有效内容')&&bad>=2){
 run("INSERT OR REPLACE INTO prefs VALUES('signedUntil',?)",String(Date.now()+3600000))
 stop=true
 }
 }
 if(get("SELECT value FROM prefs WHERE name='paused'")?.value==='1')stop=true
 }
 }
 try{
 if(signed)await worker()
 else {c=await browser();await Promise.all([worker(),worker()])}
 log('定时',resample?'新作增速':'补齐详情',bad?'部分未更新':'成功',ok+' 条成功，'+expired+' 条早于 180 天已过滤，'+bad+' 条待重试')
 }catch{stop=true;log('定时',resample?'新作增速':'补齐详情','未更新','浏览器或数据库未就绪')}
 finally{await c?.close().catch(()=>{});pending.task=''}
 return !stop
}
import {collectX} from './x.mjs'
export async function collect(mode,tasks,refresh){
 if(pending.task)return
 let context
 pending.task='准备采集'
 try{
 pending.task='检查关键词'
 const sync=!refresh?'local':await refresh()?'current':'cached'
 if(get("SELECT value FROM prefs WHERE name='paused'")?.value==='1')return
 const check=checkKeywords(tasks,sync)
 const summary=Object.entries(check.sites).map(([site,s])=>site+' '+(s.selected||'无额外词')+'（新增 '+s.added.length+'，未跑 '+s.pending.length+'，待重试 '+s.retry.length+'）')
 log(mode,'关键词检查',sync==='cached'?'部分未更新':'成功',(sync==='cached'?'云端同步失败，沿用本机配置 · ':'')+summary.join(' · '))
 if(tasks.includes('x')&&hasSite('X')){
  pending.task='X · AI 选题'
  // Serialize use of the same Chrome window across platforms.
  await collectX(undefined,check).then(
   detail=>log(mode,'X · AI 选题',detail.includes('未更新')?'部分未更新':'成功',detail),
   e=>log(mode,'X · AI 选题','未更新',/^(X |已暂停|请先打开|未找到普通|后台控制|Chrome )/.test(e.message)?e.message:'Chrome 采集 X 失败'))
 }
 const dy=hasSite('抖音'),ai=aiEnabled('抖音')
 if(!ai)tasks=tasks.filter(k=>!['hot','discover','index','relations','own','expand'].includes(k))
 if(!dy)tasks=tasks.filter(k=>['x','bili'].includes(k))
 const work=all("SELECT * FROM works WHERE watch=1 ORDER BY chapter='d' DESC,added DESC")
 const steps=[]
 const signed=Number(get("SELECT value FROM prefs WHERE name='signedUntil'")?.value||0)>Date.now()
 const discover=tasks.includes('discover')?work.filter(w=>recent(w.published)).slice(0,2):[]
 if(tasks.includes('track'))for(const w of work.filter(w=>!discover.includes(w)||signed))steps.push(['复测 · '+(w.author||w.title.slice(0,15)),()=>signed?signedDetail(w):detail(context,w)])
 if(tasks.includes('hot'))steps.splice(1,0,['抖音热榜',()=>hot(context)])
 for(const w of discover)steps.push(['发现 · '+(w.author||w.title.slice(0,13)),()=>detail(context,w,true)])
 if(steps.length&&(!signed||tasks.includes('hot')||tasks.includes('discover'))){
 try{context=await browser()}catch{steps.length=0;log(mode,'浏览器','未更新','无法启动独立浏览器')}
 }
 if(tasks.includes('search')){
  if(ai)steps.push(['AI 搜索',search])
  steps.push(['行业关键词',()=>industrySearch(undefined,check)])
 }
 if(tasks.includes('own'))steps.push(['自有作品',own])
 if(tasks.includes('index'))steps.push(['抖音指数',()=>index(check)])
 if(tasks.includes('relations'))steps.push(['AI 关联词',relations])
 if(tasks.includes('expand'))steps.push(['关联词扩采',expand])
 if(tasks.includes('bili')&&hasSite('B站'))steps.unshift(['B站搜索',()=>collectBili(null,undefined,check)])
 let blocked=false
 for(const [task,action] of steps){
 if(blocked||get("SELECT value FROM prefs WHERE name='paused'")?.value==='1')break
 pending.task=task
 try{
 const detail=await action()
 if(!detail)continue
 const partial=task==='B站搜索'&&detail.includes('部分未更新')||task==='关联词扩采'&&/失败|未加载|未找到|不可用|验证|未取|登录|失效|无法|Chrome/.test(detail)||task==='抖音指数'&&/未更新|未核验/.test(detail)
 log(mode,task,partial?'部分未更新':'成功',detail)
 if(detail.includes('需要抖音验证'))blocked=true
 }
 catch(e){
 log(mode,task,'未更新',/^[\u4e00-\u9fff]/.test(e.message)?e.message:'页面超时或结构变化')
 if(e.message.includes('验证'))blocked=true
 }
 }
 if(!blocked){
  await context?.close().catch(()=>{});context=null
  pending.task=''
  if(tasks.includes('velocity')&&await fill(true)===false)return
  if(tasks.includes('fill'))await fill()
 }
 }catch{log(mode,'浏览器','未更新','无法启动独立浏览器，请检查 Chrome')}
 finally{
  await context?.close().catch(()=>{})
  pending.task=''
 }
}
