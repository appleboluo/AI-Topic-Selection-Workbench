import test from 'node:test'
import assert from 'node:assert/strict'
process.env.DESK_TEST='1'
const {parseHot,parseWork}=await import('./collect.mjs')
const {add,view,sample,run,get,batch,radar}=await import('./store.mjs')
test('verify visible counters and reject incomplete responses',()=>{
 const raw='原作标题\n2.0万\n2043\n2577\n3.3万\n举报\n发布时间：2026-12-13 23:28\n全部评论\n...\n很有意思\n1天前·广东\n12\n分享'
 assert.deepEqual(parseWork(raw).metrics,['2.0万','2043','2577','3.3万'])
 assert.deepEqual(parseWork(raw).quotes,[['很有意思','12']])
 assert.equal(parseWork(raw.replace('2577','')),undefined)
 assert.equal(parseWork('验证码中间页'),undefined)
 assert.equal(parseWork(raw.replace('原作标题','1万次播放')).plays,'')
 assert.equal(parseWork(raw.replace('举报','播放量：20.3万\n举报')).plays,'20.3万')
 assert.equal(parseWork(raw.replace('举报','播放次数：0\n举报')).plays,'0')
 assert.equal(parseWork(raw.replace('原作标题','播放指数：2000')).plays,'')
 assert.deepEqual(parseWork(raw.replace('2577','收藏').replace('3.3万','分享')).metrics,['2.0万','2043','',''])
 assert.deepEqual(parseHot('热榜\n4\n新年穿搭\n1023.7万热度\n4\n新年穿搭\n1023.7万热度'),[{rank:4,name:'新年穿搭',heat:'1023.7万'}])
})
test('archive, precision, deduplication, manual state, rollback',()=>{
 assert.equal(view().works.length,0)
 assert.deepEqual(radar().rows,[])
 const rows=[{name:'AI 工具实测'},{name:'AI 短剧第一集'}]
 run("INSERT INTO prefs VALUES('index',?)",JSON.stringify({rows}))
 assert.deepEqual(view().radar.rows.map(r=>r.name),['AI 工具实测'])
 run("DELETE FROM prefs WHERE name='index'")
 const id='7000000000000000001'
 add({id,kind:'AI 搜索',title:'AI 工具实测'})
 for(const likes of [100,120,177])sample(id,likes*60000,'详情',[String(likes),'10','10','2'])
 const d=view()
 assert.equal(batch(()=>false),false)
 assert.equal(batch(()=>'复测成功'),'复测成功')
 const w=d.works.find(w=>w.id===id)
 assert.equal(w.likesDelta,57)
 run("UPDATE works SET status='待拍',notes='用户改稿' WHERE id=?",w.id)
 for(const at of [1,1,2])sample(w.id,w.head.at+60000*at,'详情',['2.0万',String(2000+at),'12','100'])
 const next=view().works.find(x=>x.id===w.id)
 assert.equal(next.samples.length,5)
 assert.equal(next.likesDelta,undefined)
 assert.equal(next.commentsDelta,1)
 assert.equal(next.notes,'用户改稿')
 assert.throws(()=>batch(()=>{run("UPDATE works SET notes=''");throw Error('rollback')}))
 assert.equal(get('SELECT notes FROM works WHERE id=?',w.id).notes,'用户改稿')
})
const {parseResults,parseIndex,validateOwn}=await import('./sources.mjs')
test('own counters require all fields and preserve displayed precision',()=>{
 const row={title:'AI',published:'2026年12月12日 20:00',likes:'0',saves:'19',plays:'1.2万'}
 assert.deepEqual(validateOwn([row]),[row])
 for(const field of ['likes','saves','plays'])assert.throws(()=>validateOwn([{...row,[field]:''}]))
})
test('keyword card, duplicate links, bad response',()=>{
 const row=['https://www.douyin.com/video/7718517993843836658','合集\n02:23\n13.9万\nAI 教育\n@演示作者\n2天前']
 const results=parseResults([row,row])
 assert.equal(results.length,1)
 assert.equal(results[0].likes,'13.9万')
 assert.throws(()=>parseResults([]))
})
test('only complete paired index groups and real trend periods are accepted',()=>{
 const text='00:04\nAI 作品\n低粉爆款\n高完播率\n作者\n发布于2026-12-08 09:00\n视频指数\n85,372\n粉丝\n1.1万'
 const group=Array(10).fill(text)
 const data={rows:{低粉爆款:group,高完播率:group},stats:'关键词搜索指数\n同比 +119.60%｜环比 -6.37%\n平均值 2144.5万\n关键词综合指数\n同比 +140.75%｜环比 -2.93%\n平均值 969.1万\n本周期：2026-11-13 ~ 2026-12-13'}
 const result=parseIndex(data)
 assert.equal(result.rows.length,20)
 assert.equal(result.trend.search.mean,'2144.5万')
 assert.equal(result.trend.total.change,'-2.93%')
 assert.equal(result.rows[0].pub,'2026-12-08 09:00')
 assert.equal(result.rows[0].labels.length,2)
 assert.throws(()=>parseIndex({...data,rows:{低粉爆款:group}}))
 assert.throws(()=>parseIndex({...data,stats:''}))
})
test('index clock independent from latest batch',async()=>{
 const {schedule}=await import('./timer.mjs')
 run('INSERT INTO prefs VALUES(?,?)','index',JSON.stringify({rows:[],at:123}))
 run('INSERT INTO prefs VALUES(?,?)','indexNext','456')
 assert.notEqual(schedule().find(t=>t.key==='index').next,456)
 assert.equal(view().radar.at,123)
})
test('UTC+8 rolling windows reject unknown, invalid, future and expired times',async()=>{
 const {publishedAt,recent}=await import('./store.mjs')
 const now=Date.parse('2026-12-15T14:00Z')
 assert.equal(publishedAt('2026年12月15日 22:00'),now)
 assert.equal(publishedAt('2026-02-30 21:00'),null)
 assert.equal(publishedAt('昨天'),null)
 assert(recent('2026-11-15 22:00',now))
 assert(recent('2026-11-15 21:59',now))
 assert(recent('2026-06-18 22:00',now))
 assert(!recent('2026-06-18 21:59',now))
 assert(!recent('2026-12-15 22:01',now))
 assert(!recent('2026-12-08 21:59',now,7))
 assert(recent('2026-12-08 22:00',now,7))
})
test('new links require publication verification, expired suggestions are not requeued',async()=>{
 const {cards,backlog}=await import('./collect.mjs')
 const {qualify}=await import('./store.mjs')
 const now=Date.parse('2026-12-15T14:00Z')
 const ids=['7911000000000000001','7911000000000000002','7911000000000000003']
 const links=ids.map((id,i)=>['https://www.douyin.com/video/'+id,'AI 新工具每日实测\n@作者'+(i===2?'\n2年前':'')])
 assert.equal(cards(links,'AI 关联',now),2)
 assert(!view().works.some(w=>ids.includes(w.id)))
 const queue=backlog().filter(w=>ids.includes(w.id))
 assert.equal(queue.length,2)
 assert.throws(()=>qualify(queue[0],'昨天',now))
 assert(!qualify(queue[0],'2024-01-01 00:00',now))
 assert(qualify(queue[1],'2026-12-14 21:59',now))
 assert.equal(cards(links,'AI 关联',now),0)
 assert.equal(view().works.filter(w=>ids.includes(w.id)).length,1)
 assert(!backlog().some(w=>w.id===queue[0].id))
 assert.throws(()=>parseResults([[links[0][0],'02:23\n1万\nAI 教育\n@作者\n2个月前']]))
})
test('hotspot first observation remains distinct from latest refresh',()=>{
 for(const at of [100,200])run('INSERT INTO trends VALUES(?,1,?,?)',at,'AI 创作','9万')
 const t=view().trends[0]
 assert.equal(t.firstSeen,100)
 assert.equal(t.at,200)
})
test('association ranks, scores and selected expansions are distinct',async()=>{
 const {parseRelations}=await import('./sources.mjs')
 const raw={period:'2026-12-07 ~ 2026-12-13',groups:{搜索关联词:[['.com','100'],['ai创作','49']],内容关联词:[['AI创作','98'],['即梦AI','26'],['漫剧','22']]}}
 const result=parseRelations(raw)
 assert.ok(result.keywords.includes('豆包使用教程')&&!result.keywords.includes('AI漫剧'))
 assert.equal(result.groups.搜索关联词[1].rank,2)
 assert.equal(result.groups.内容关联词[0].score,98)
 assert.throws(()=>parseRelations({...raw,groups:{}}))
})
test('growth uses actual elapsed time and two precise detail observations',async()=>{
 const {velocity}=await import('./store.mjs')
 const head={source:'详情',at:3600000,likes:'112',saves:'63'}
 const old={source:'详情',at:1800000,likes:'100',saves:'61'}
 const pair=velocity([head,old])
 assert.equal(pair.likesPerHour,24)
 assert.equal(pair.savesPerHour,4)
 assert.equal(velocity([head]),undefined)
 assert.equal(velocity([head,{...old,at:3590000}]),undefined)
 assert.equal(velocity([head,{...old,source:'AI 搜索'}]),undefined)
 assert.equal(velocity([{...head,saves:'1万'},old]).savesPerHour,undefined)
 assert.equal(velocity([head,{...old,likes:'115'}]).likesPerHour,-6)
})
test('native half year search allows older results only for subsequent verification',()=>{
 const row=['https://www.douyin.com/video/7718517993843836658','02:23\n1万\nAI 教育\n@作者\n4个月前']
 assert.equal(parseResults([row],'半年内').length,1)
 assert.throws(()=>parseResults([row],'一天内'))
 assert.throws(()=>parseResults([[row[0],row[1].replace('4个月前','1年前')]],'半年内'))
})

test('即梦整片署名在入库前拦截，不进待采集队列',async()=>{
 const {stage}=await import('./store.mjs')
 const id='7719529526555954472'
 assert.equal(stage({id,kind:'AI 搜索',title:'恋爱和战斗，都要勇往直前~ 全片由即梦AI创作',at:Date.now()}),false)
 assert(!get('SELECT 1 FROM candidates WHERE id=?',id))
})
