import {dramaReason} from './drama.mjs'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
process.umask(0o077)
mkdirSync('data',{recursive:true})
export const db=new DatabaseSync(process.env.DESK_TEST?':memory:':'data/desk.sqlite')
db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS works(id TEXT PRIMARY KEY,kind TEXT,title TEXT,author TEXT,published TEXT,fans TEXT,idea TEXT,insight TEXT,chapter TEXT,watch INTEGER DEFAULT 0,status TEXT DEFAULT '',notes TEXT DEFAULT '',added INTEGER);
CREATE TABLE IF NOT EXISTS readings(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT NOT NULL,at INTEGER NOT NULL,body TEXT NOT NULL,UNIQUE(id,at));
CREATE TABLE IF NOT EXISTS samples(id TEXT,at INTEGER,source TEXT,likes TEXT,comments TEXT,saves TEXT,shares TEXT,quotes TEXT,plays TEXT DEFAULT '',PRIMARY KEY(id,at,source));
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,at INTEGER,reason TEXT);
CREATE TABLE IF NOT EXISTS hits(id TEXT,keyword TEXT,period TEXT,at INTEGER,PRIMARY KEY(id,keyword,period));
CREATE TABLE IF NOT EXISTS candidates(id TEXT PRIMARY KEY,kind TEXT,title TEXT,author TEXT,added INTEGER);
CREATE TABLE IF NOT EXISTS trends(at INTEGER,rank INTEGER,name TEXT,heat TEXT,PRIMARY KEY(at,rank));
CREATE INDEX IF NOT EXISTS seen_topic ON trends(name,at);
CREATE TABLE IF NOT EXISTS runs(at INTEGER,mode TEXT,task TEXT,result TEXT,detail TEXT);
CREATE TABLE IF NOT EXISTS prefs(name TEXT PRIMARY KEY,value TEXT);`)
if(!db.prepare("PRAGMA table_info(samples)").all().some(c=>c.name==='plays'))db.exec("ALTER TABLE samples ADD COLUMN plays TEXT DEFAULT ''")
export const all=(sql,...p)=>db.prepare(sql).all(...p)
export const get=(sql,...p)=>db.prepare(sql).get(...p)
export const run=(sql,...p)=>db.prepare(sql).run(...p)
export function batch(fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result}catch(err){db.exec('ROLLBACK');throw err}}
export const DAY=86400000
export function publishedAt(text){
 const parts=String(text).match(/^(20\d\d)[年-](\d{1,2})[月-](\d{1,2})日? (\d\d):(\d\d)$/)
 if(!parts)return null
 const [,y,m,d,h,i]=parts.map(Number)
 const stamp=new Date(Date.UTC(y,m-1,d,h,i))
 if(stamp.getUTCMonth()!==m-1||stamp.getUTCDate()!==d||h>23||i>59)return null
 return stamp.getTime()-8*3600000
}
export function recent(text,now=Date.now(),days=180){
 const at=publishedAt(text)
 return at!==null&&at<=now&&now-at<=days*DAY
}
// Recommendations without a verified publication time never enter the shared work list.
export function stage({id,kind,title,author='',at}){
 if(dramaReason({title})||get("SELECT 1 FROM prefs WHERE name=?", 'excludeDrama:'+id))return false
 if(get('SELECT 1 FROM works WHERE id=?',id))return false
 return !!run('INSERT OR IGNORE INTO candidates VALUES(?,?,?,?,?)',id,kind,title,author,at).changes
}
export function qualify(w,published,now=Date.now()){
 if(!w.candidate)return true
 if(dramaReason(w))return false
 const at=publishedAt(published)
 if(!at||at>now)throw Error('发布时间无法核实')
 if(!recent(published,now)){
 // Keep just the ID so repeated recommendations do not trigger more requests.
 run('DELETE FROM hits WHERE id=?',w.id)
 run("UPDATE candidates SET kind='',title='',author='',added=0 WHERE id=?",w.id)
 run('DELETE FROM attempts WHERE id=?',w.id)
 return false
 }
 add({...w,published,at:w.added})
 run('DELETE FROM candidates WHERE id=?',w.id)
 return true
}
export function add({id,kind,title,author='',published='',fans='',idea='',insight='',chapter='',watch=0,at=Date.now()}){
 if(!/^\d{18,20}$/.test(id)||!title.trim())throw Error('作品信息不全')
 run('INSERT OR IGNORE INTO works(id,kind,title,author,published,fans,idea,insight,chapter,watch,added) VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,kind,title,author,published,fans,idea,insight,chapter,watch,at)
}
// Permanent time series, independent of the size of the dashboard snapshot.
const insertReading=db.prepare('INSERT OR IGNORE INTO readings(id,at,body) VALUES(?,?,?)')
export function reading(id,at,source,r,ms=null){
 const metric=v=>v==null||v===''?null:String(v)
 const entry={id,at,source,ms,likes:metric(r.likes),views:metric(r.plays??r.views),saves:metric(r.saves),
  comments:metric(r.comments),shares:metric(r.shares),follows:metric(r.follows)}
 if(id.startsWith('b:'))Object.assign(entry,{coins:metric(r.coins),danmaku:metric(r.danmaku)})
 insertReading.run(id,at,JSON.stringify(entry))
}
export const historyRows=id=>all('SELECT body FROM readings WHERE id=? ORDER BY at',id).map(r=>JSON.parse(r.body))
// Creator cards expose no stable video ID. Keep them apart from public counters.
const ownKey=r=>'own:'+createHash('sha256').update(JSON.stringify([r.published,r.title])).digest('hex').slice(0,32)
export function recordOwn({at,rows},ms=null){
 for(const r of rows)reading(ownKey(r),at,'自有作品',r,ms)
}
export function sample(id,at,source,values,quotes=[],plays='',ms=null){
 run('INSERT OR IGNORE INTO samples(id,at,source,likes,comments,saves,shares,quotes,plays) VALUES(?,?,?,?,?,?,?,?,?)',id,at,source,...Array.from({length:4},(_,i)=>values[i]??''),JSON.stringify(quotes),plays)
 const [likes,comments,saves,shares]=values
 reading(id,at,source,{likes,comments,saves,shares,plays},ms)
}
export const num=s=>parseFloat(s)*(s?.endsWith('万')?10000:s?.endsWith('亿')?1e8:1)||0
export function radar(){
 const data=get("SELECT value FROM prefs WHERE name='index'")
 const parsed=data&&JSON.parse(data.value)
 return Array.isArray(parsed?.rows)?parsed:{date:'',rows:[]}
}
if(!get("SELECT 1 FROM prefs WHERE name='readingsSeed'"))batch(()=>{
 for(const r of all('SELECT * FROM samples ORDER BY at'))reading(r.id,r.at,r.source,r)
 const own=get("SELECT value FROM prefs WHERE name='ownMetrics'")
 if(own)recordOwn(JSON.parse(own.value))
 run("INSERT INTO prefs VALUES('readingsSeed','1')")
})
// Compare two actual detail samples, keeping rounded counters out of hourly rates.
export function velocity(samples){
 const head=samples[0]
 if(!head||head.source!=='详情')return
 const old=samples.find(s=>s.source===head.source&&head.at-s.at>=300000&&head.at-s.at<=18*3600000)
 if(!old)return
 const result={from:old.at,to:head.at}
 for(const k of ['likes','saves']){
 if(![head[k],old[k]].every(x=>/^\d+$/.test(x)))continue
 result[k]=Number(head[k])-Number(old[k])
 result[k+'PerHour']=Math.round(result[k]*36000000/(head.at-old.at))/10
 }
 return result
}
export function view(){
 const works=all(`SELECT * FROM works ORDER BY added DESC`)
 const samples=db.prepare('SELECT * FROM samples WHERE id=? ORDER BY at DESC LIMIT 48')
 const terms=db.prepare('SELECT DISTINCT keyword FROM hits WHERE id=? ORDER BY keyword')
 for(const w of works){
 w.keywords=terms.all(w.id).map(t=>t.keyword)
 w.publishedAt=publishedAt(w.published)
 w.attempt=get('SELECT at,reason FROM attempts WHERE id=?',w.id)
 w.draft=get('SELECT value FROM prefs WHERE name=?','draft:'+w.id)?.value
 w.samples=samples.all(w.id).map(r=>({...r,quotes:JSON.parse(r.quotes)}))
 const details=w.samples.filter(x=>x.source==='详情'||x.source==='历史批次')
 const [head,prev]=details.length?details:w.samples
 w.head=head||{}
 w.velocity=velocity(details)
 if(prev&&prev.source===head.source){
 w.minutes=Math.max(1,Math.round((head.at-prev.at)/60000))
 for(const key of ['likes','comments','saves','shares','plays']){
 if([prev[key],head[key]].every(v=>/^\d+$/.test(v)))w[key+'Delta']=Number(head[key])-Number(prev[key])
 }
 }
 }
 const times=all('SELECT DISTINCT at FROM trends ORDER BY at DESC LIMIT 2')
 const trends=all('SELECT t.*,(SELECT min(x.at) FROM trends x WHERE x.name=t.name) firstSeen FROM trends t WHERE t.at=? ORDER BY t.rank',times[0]?.at||0)
 const pastTrends=all(`SELECT name,min(at) firstSeen,max(at) lastSeen,min(rank) best
 FROM trends GROUP BY name HAVING max(at)<? AND min(at)>=? ORDER BY lastSeen DESC`,times[0]?.at||0,Date.now()-180*DAY)
 const old=all('SELECT * FROM trends WHERE at=?',times[1]?.at||0)
 for(const t of trends)t.old=old.find(r=>r.name===t.name)?.rank
 const search=JSON.parse(get("SELECT value FROM prefs WHERE name='latestSearch'")?.value||'null')
 if(search?.rows)search.rows=search.rows.filter(w=>!dramaReason(w)&&!get("SELECT 1 FROM prefs WHERE name=?",'excludeDrama:'+w.id))
 const own=JSON.parse(get("SELECT value FROM prefs WHERE name='ownMetrics'")?.value||'null')
 const related=JSON.parse(get("SELECT value FROM prefs WHERE name='related'")?.value||'null')
 if(related)related.queries=all('SELECT keyword,period,max(at) at,count(*) total FROM hits JOIN works USING(id) GROUP BY keyword,period')
 const index=radar()
 const seen=new Map()
 const archived=all("SELECT value FROM prefs WHERE name LIKE 'index:20%' ORDER BY name DESC LIMIT 180")
 const batches=[index,...archived.map(x=>JSON.parse(x.value)).filter(x=>x.date!==index.date)]
 index.rows=batches.flatMap(b=>b.rows.map(r=>({...r,observed:b.at||b.date}))).filter(r=>{
 if(dramaReason(r)||r.id&&get("SELECT 1 FROM prefs WHERE name=?", "excludeDrama:"+r.id))return false
 const key=JSON.stringify([r.tag,r.author,r.pub,r.name,r.id])
 if(seen.has(key)&&seen.get(key)!==r.observed)return false
 seen.set(key,r.observed)
 return true
 })
 for(const r of index.rows)r.publishedAt=publishedAt(r.pub)
 for(const r of own?.rows||[]){r.publishedAt=publishedAt(r.published);r.historyId=ownKey(r)}
 return {works,trends:trends.filter(w=>!dramaReason(w)),pastTrends:pastTrends.filter(w=>!dramaReason(w)),search,own,related,radar:index,scripts:{},runs:all('SELECT * FROM runs ORDER BY rowid DESC LIMIT 40')}
}
