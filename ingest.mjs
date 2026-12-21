import {shortlist} from './quality.js'
import {readFileSync} from 'node:fs'
import {get,run,add,batch,sample,view,recent} from './store.mjs'
import {log} from './collect.mjs'
if(process.argv[2]==='list'){
 const v=view(), selected=shortlist(v,Date.now())
 console.log(JSON.stringify({paused:get("SELECT value FROM prefs WHERE name='paused'")?.value==='1',works:v.works.filter(w=>selected.works.has(w.id)).sort((a,b)=>b.publishedAt-a.publishedAt).slice(0,70).map(({id,title,published,head,watch,idea,commentsDelta,minutes})=>({id,title,published,head,watch,idea,commentsDelta,minutes})),search:v.search&&{...v.search,rows:v.search.rows.filter(w=>selected.works.has(w.id))},radar:{...v.radar,rows:[...selected.index.keys()]},trends:v.trends}))
 process.exit()
}
const input=JSON.parse(readFileSync(0,'utf8'))
const now=Date.now()
const valid=(s,max=250)=>typeof s==='string'&&s.trim().length&&s.length<=max
const check=b=>{if(!b)throw Error('数据校验失败，整批未导入')}
const today=new Date(now+28800000).toISOString().slice(0,10)
batch(()=>{
 if(input.index){
 const {date,rows}=input.index
 check(date===today&&Array.isArray(rows)&&rows.length<=40&&['低粉爆款','高完播率'].every(k=>rows.some(t=>t.tag===k)))
 for(const t of rows){
 check(['低粉爆款','高完播率'].includes(t.tag)&&['name','author','pub','len','score','fans'].every(k=>valid(t[k]))&&(!t.id||/^\d{18,20}$/.test(t.id)))
 }
 input.index.rows=rows.filter(t=>recent(t.pub,now))
 run('INSERT OR REPLACE INTO prefs VALUES(?,?)','index:'+date,JSON.stringify(input.index))
 run("INSERT OR REPLACE INTO prefs VALUES('index',?)",JSON.stringify(input.index))
 log('整理','抖音指数','成功',input.index.rows.length+' 条指数样本')
 }
 let accepted=0
 for(const t of input.works||[]){
 check(typeof t.id==='string'&&/^\d{18,20}$/.test(t.id)&&valid(t.title)&&valid(t.author)&&['AI 搜索','泛娱乐','热点关联'].includes(t.kind)&&/^20\d\d-\d\d-\d\d \d\d:\d\d$/.test(t.published))
 check(Array.isArray(t.metrics)&&t.metrics.length===4&&t.metrics.every(v=>/^\d+(?:\.\d+)?[万亿]?$/.test(v)))
 if(!recent(t.published,now))continue
 accepted++
 add({id:t.id,title:t.title,author:t.author,kind:t.kind,published:t.published,at:now,fans:t.fans||''})
 run('UPDATE works SET author=?,published=?,kind=? WHERE id=?',t.author,t.published,t.kind,t.id)
 sample(t.id,now,'详情',t.metrics)
 }
 if(input.works?.length)log('整理','原作核对','成功',accepted+' 条，过滤 '+(input.works.length-accepted)+' 条非近期作品')
 let updated=0
 for(const x of input.ideas||[]){
 if(!recent(get('SELECT published FROM works WHERE id=?',x.id)?.published,now))continue
 updated++
 check(valid(x.idea,90)&&valid(x.insight,350)&&valid(x.draft,4000)&&get('SELECT 1 FROM works WHERE id=?',x.id))
 run('UPDATE works SET idea=?,insight=? WHERE id=?',x.idea,x.insight,x.id)
 run('INSERT OR REPLACE INTO prefs VALUES(?,?)','draft:'+x.id,x.draft)
 }
 if(input.ideas?.length)log('整理','选题分析','成功',updated+' 条原创脚本')
 if(input.issue){check(valid(input.issue));log('整理','人工核验','未更新',input.issue)}
})
