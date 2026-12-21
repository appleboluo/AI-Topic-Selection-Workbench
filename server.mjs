import {authorFeed,channelPlan} from './watch.mjs'
import {biliSnapshot,enqueueBili,pumpBili} from './bili.mjs'
import {startTranslations} from './xlocalized.mjs'
import {xSnapshot} from './x.mjs'
import {featured,queries} from './featured.mjs'
import {all} from './store.mjs'
import {pushPool,channelRows} from './quality.js'
import {connectReplica} from './replica.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {historyRows,view,get,run,add} from './store.mjs'
import {schedule,tick,paused,roundStatus} from './timer.mjs'
import {collect,pending,indexURL} from './collect.mjs'
import {execFile} from 'node:child_process'
const host='127.0.0.1',port=process.env.DESK_TEST?17837:17836,origin='http://'+host+':'+port
const files={'/insights.js':['insights.js','text/javascript'],'/signals.js':['signals.js','text/javascript'],'/':['index.html','text/html'],'/charts.js':['charts.js','text/javascript'],'/theme.js':['theme.js','text/javascript'],'/app.js':['app.js','text/javascript'],'/quality.js':['quality.js','text/javascript'],'/style.css':['style.css','text/css'],'/review':['review.html','text/html']}
function action(p){
 if(process.env.DESK_TEST&&['verify','biliSearch'].includes(p.op))throw Error('演示模式不连接采集端')
 if(p.op==='biliSearch'){
  if(paused())throw Error('采集已暂停')
  return enqueueBili(p)
 }
 if(p.op==='topic'&&Number.isInteger(p.rank)&&Number.isInteger(p.at)&&typeof p.notes==='string'&&p.notes.length<=8000){
 const t=get('SELECT name FROM trends WHERE at=? AND rank=?',p.at,p.rank)
 if(!t)throw Error('未找到该热点')
 run("INSERT INTO works(id,kind,title,added,status,notes) VALUES(?,'热点改编',?,?,'待拍',?) ON CONFLICT(id) DO UPDATE SET notes=excluded.notes,status=CASE WHEN status='' THEN '待拍' ELSE status END",'topic:'+t.name,t.name,Date.now(),p.notes)
 return
 }
 if(p.op==='pause'&&typeof p.value==='boolean'){run("INSERT OR REPLACE INTO prefs VALUES('paused',?)",p.value?'1':'0');return}
 if(p.op==='refresh')throw Error('采集仅在每天的计划时段运行，具体时间见「更新记录」，刷新页面可查看最新快照')
 if(p.op==='verify'){
 if(pending.task)throw Error('上一轮尚未结束')
 execFile('/usr/bin/open',['-a','Google Chrome',p.key==='index'?indexURL:'https://www.douyin.com/search/AI?type=video'])
 return
 }
 if(p.op==='save'&&typeof p.id==='string'&&get('SELECT 1 FROM works WHERE id=?',p.id)){
 if(typeof p.watch==='boolean'){
 if(!/^\d{18,20}$/.test(p.id))throw Error('请先添加原作链接')
 if(p.watch&&get('SELECT COUNT(*) n FROM works WHERE watch=1').n>=8)throw Error('最多追踪 8 条，请先移出一条')
 run('UPDATE works SET watch=? WHERE id=?',+p.watch,p.id)
 }else if(['','待拍','拍摄中','已发布','暂缓'].includes(p.status)&&typeof p.notes==='string'&&p.notes.length<=8000){
 run('UPDATE works SET status=?,notes=? WHERE id=?',p.status,p.notes,p.id)
 }else throw Error('请检查保存内容')
 return
 }
 if(p.op==='add'&&typeof p.url==='string'){
 const id=p.url.match(/^https:\/\/www\.douyin\.com\/video\/(\d{18,20})(?:\?|$)/)?.[1]
 if(!id)throw Error('请粘贴 www.douyin.com/video/ 开头的完整链接')
 if(get('SELECT 1 FROM works WHERE id=?',id))throw Error('作品已在库中')
 if(get('SELECT COUNT(*) n FROM works WHERE watch=1').n>=8)throw Error('最多追踪 8 条')
 add({id,kind:'手动添加',title:'待复测 · '+id.slice(-6),watch:1})
 return
 }
 throw Error('无法处理此请求')
}
function snapshot(){
 const d={...view(),x:xSnapshot(),bili:biliSnapshot(),schedule:schedule(),paused:paused(),busy:pending.task}
 if(d.related){
  d.related.keywords=queries(d.related.keywords)
  for(const rows of Object.values(d.related.groups))for(const r of rows)if(!d.related.keywords.includes(r.query))r.query=''
 }
 const keys=JSON.parse(get("SELECT value FROM prefs WHERE name='monitoring'")?.value||'{}').keys||[]
 d.termTrends=all("SELECT value FROM prefs WHERE name LIKE 'termTrend:%'").map(r=>JSON.parse(r.value)).filter(x=>keys.includes(x.term))
 const products=new Map(all("SELECT name,value FROM prefs WHERE name LIKE 'product:%'").map(r=>[r.name.slice(8),JSON.parse(r.value)]))
 for(const w of d.works)if(products.has(w.id))w.product=products.get(w.id)
 const plan=channelPlan()
 d.channelVersion=plan.version
 d.channelResults=JSON.parse(get("SELECT value FROM prefs WHERE name='channelResults'")?.value||'{}')
 const history=(id,t)=>all('SELECT body FROM readings WHERE id=? AND at<? ORDER BY at DESC LIMIT 48',id,t).map(r=>JSON.parse(r.body))
 d.channelRanks={}
 for(const group of plan.groups){
  const ranked=featured(channelRows(d,group),history,Date.now(),group.id!=='ai')
  if(group.id==='ai')d.featured=ranked
  else d.channelRanks[group.id]=ranked
 }
 d.authorFeed=authorFeed()
 return d
}
const server=createServer(async(req,res)=>{
 const send=(code,value,type='application/json')=>{
 res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'"})
 res.end(type==='application/json'?JSON.stringify(value):value)
 }
 try{
 if(req.headers.host!==host+':'+port)return send(403,{})
 if(req.method==='GET'&&Object.hasOwn(files,req.url)){
 const [path,mime]=files[req.url];return send(200,readFileSync(path),mime)
 }
 const history=req.url.match(/^\/history\/(b:BV[A-Za-z0-9]{10}|(?:x:)?[0-9]{18,20}|own:[a-f0-9]{32})$/)
 if(req.method==='GET'&&history)return send(200,historyRows(history[1]))
 if(req.url!=='/api')return send(404,{})
 if(req.method==='POST'){
 if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{})
 let text='';req.setEncoding('utf8')
 for await(const chunk of req){text+=chunk;if(text.length>32000)return send(413,{})}
 try{action(JSON.parse(text))}catch(e){return send(400,{error:e.message})}
 }else if(req.method!=='GET')return send(405,{})
 const selections=JSON.parse(get("SELECT value FROM prefs WHERE name='selections'")?.value||'null')
 const d=snapshot(),windows={}
 for(const w of [...d.works,...d.x.rows,...d.bili.rows])windows[w.id]=all('SELECT body FROM readings WHERE id=? AND at>=? ORDER BY at DESC LIMIT 160',w.id,Date.now()-72*3600000).reverse().map(r=>JSON.parse(r.body))
 send(200,{...d,demo:!!process.env.DESK_TEST,channelPlan:channelPlan(),selections,windows})
 }catch(e){console.error(e.message);send(500,{error:'本地服务读取失败'})}
})
server.listen(port,host,()=>{
 console.log(new Date(),origin)
 if(!process.env.DESK_TEST){
 const refresh=connectReplica(()=>{
  const state=snapshot()
  state.pushPool=pushPool({...state,...channelRows(state,channelPlan().groups[0])},Date.now())
  state.round=roundStatus()
  return state
 },action)
 const runDue=()=>tick(Date.now(),(mode,tasks)=>collect(mode,tasks,refresh))
 runDue()
 setInterval(runDue,15000)
 setInterval(()=>{if(!paused()&&!pending.task)pumpBili().catch(()=>console.error("B站搜索任务失败"))},2500)
 startTranslations(paused)
 }
})
