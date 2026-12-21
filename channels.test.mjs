import test from 'node:test'
import assert from 'node:assert/strict'
import {channelRows} from './quality.js'
import {featured,focusTerms} from './featured.mjs'
process.env.DESK_TEST='1'
const {remember,checkKeywords,topicResult,nextTopic,hasSite,aiEnabled}=await import('./watch.mjs')
const {industrySearch}=await import('./sources.mjs')
const {backlog,collect,pending}=await import('./collect.mjs')
const {get}=await import('./store.mjs')
const {collectBili}=await import('./bili.mjs')
const {collectX,xSnapshot}=await import('./x.mjs')
const base={id:'ai',name:'AI',terms:['AI'],platforms:['抖音','X','B站']}
const g={id:'test',name:'运营',terms:['短视频运营','账号定位'],platforms:['抖音']}
test('disabled platforms, deduplication, rotation, staged Douyin keyword hits',async()=>{
 remember('channelPlan',{version:1,groups:[base,g,{...g,id:'other'}]})
 assert.equal(nextTopic('B站'),undefined)
 assert.equal(nextTopic('X'),undefined)
 assert.equal(aiEnabled('B站'),true)
 await industrySearch(async(mode,t,p)=>{
  assert.deepEqual([mode,t,p],['search','短视频运营','一周内'])
  return [['https://www.douyin.com/video/7777777777777777777','00:31\n1200\n短视频运营第一课\n@博主\n今天']]
 })
 assert.equal(get("SELECT keyword FROM hits WHERE id='7777777777777777777'").keyword,'短视频运营')
 assert.equal(get("SELECT kind FROM candidates WHERE id='7777777777777777777'").kind,'关键词搜索')
 assert(backlog().some(w=>w.id==='7777777777777777777'))
 const stats=JSON.parse(get("SELECT value FROM prefs WHERE name='channelResults'").value)
 assert.equal(stats['抖音'][0].term,'短视频运营')
 assert.equal(nextTopic('抖音'),'账号定位')
 assert.equal(nextTopic('抖音'),'账号定位') // A preview is not a completed search.
 topicResult('抖音','账号定位','核实 0 条')
 assert.equal(nextTopic('抖音'),'短视频运营')
 remember('channelPlan',{version:2,groups:[{...base,paused:true},g]})
 assert(!hasSite('X')&&!hasSite('B站')&&hasSite('抖音'))
})
test('keyword-only B and X plans work without any default AI query',async()=>{
 remember('channelPlan',{version:3,groups:[{...base,paused:true},{...g,platforms:['B站','X']}]})
 const calls=[]
 await collectBili(null,async q=>{calls.push(q);return {rows:[]}})
 assert.deepEqual(calls,['短视频运营'])
 await collectX(async req=>{
  assert.deepEqual(Object.keys(req.queries),['行业关键词'])
  assert.match(req.queries['行业关键词'],/短视频运营/)
  const row={id:'2199999999999999998',author:'Test',user:'demo',at:new Date(Date.now()-5000).toISOString(),text:'短视频运营'.repeat(20),metrics:'500 replies, 80 reposts, 12,345 likes, 1,123 bookmarks'}
  return {pages:[{board:'行业关键词',rows:[row],at:Date.now()}],status:'ok'}
 })
 assert(xSnapshot().rows.some(w=>w.industryOnly&&w.keywords.includes('短视频运营')))
})
test('scope before ranking, historical title matches and independent baselines',()=>{
 const at=Date.now(),a={id:'7777777777777777777',publishedAt:at-1000,kind:'关键词搜索',keywords:['短视频运营'],head:{at,likes:12345,saves:22,comments:33,shares:44}}
 const b={...a,id:'7777777777777777778',kind:'历史',keywords:[],title:'账号定位'}
 const d={works:[a,b,{id:'3',title:'AI 工具'}],x:{rows:[a]},bili:{rows:[b]}}
 const pool=channelRows(d,g)
 assert.equal(pool.works.length,2)
 assert.equal(pool.x.rows.length+pool.bili.rows.length,0)
 assert.equal(channelRows(d,base).works.length,2)
 assert.equal(featured(pool,()=>[],at,true).eligible,2)
 assert.equal(featured(pool,()=>[],at,true).top,1)
})
test('existing AI searches leave the extra rotation available for teaching terms',()=>{
 const ai={...base,terms:['AI',...focusTerms]}
 remember('channelPlan',{version:4,groups:[ai,g]})
 assert.deepEqual(new Set(g.terms.map(()=>{const term=nextTopic('抖音');topicResult('抖音',term,'已核实');return term})),new Set(g.terms))
 assert.equal(nextTopic('B站'),undefined)
 assert(focusTerms.includes(nextTopic('X')))
 const custom='AI新词测试'
 remember('channelPlan',{version:5,groups:[{...ai,terms:[...ai.terms,custom]}]})
 for(const site of ['抖音','B站'])assert.equal(nextTopic(site),custom)
})
test('scheduled preflight awaits sync, records the current slot, and respects a remote pause',async()=>{
 remember('dailySlot',12345)
 remember('channelResults',{})
 remember('channelPlan',{version:6,groups:[{...base,paused:true},g]})
 await collect('定时',['search'],async()=>{
  assert.equal(pending.task,'检查关键词')
  remember('channelPlan',{version:7,groups:[{...base,paused:true},{...g,paused:true}]})
  return true
 })
 const snapshot=JSON.parse(get("SELECT value FROM prefs WHERE name='keywordCheck'").value)
 assert.deepEqual([snapshot.slot,snapshot.version,snapshot.sync,snapshot.sites],[12345,7,'current',{}])
 await collect('定时',[],async()=>false)
 assert.equal(JSON.parse(get("SELECT value FROM prefs WHERE name='keywordCheck'").value).sync,'cached')
 assert.equal(pending.task,'')
})
test('new terms precede backlog, retries are bounded and removed terms never run',async()=>{
 const tasks=['search','bili','index']
 remember('channelResults',{})
 remember('keywordCheck',{groups:[base,g],keys:[],sites:{}})
 remember('channelPlan',{version:8,groups:[base,g]})
 checkKeywords(tasks,'current')
 const term='怎么分析完播率',fresh={...g,terms:[...g.terms,term]}
 remember('channelPlan',{version:9,groups:[base,fresh,{...fresh,id:'dup'}]})
 const current=checkKeywords(tasks,'current')
 assert.deepEqual(current.sites['抖音'].added,[term])
 assert.equal(current.sites['抖音'].pending.length,3)
 assert.equal(current.sites['B站'].selected,undefined)
 assert(!current.sites.X)
 assert.equal(nextTopic('抖音',current),term)
 for(let i=0;i<2;i++){
  const check=checkKeywords(tasks,'current')
  assert.equal(nextTopic('抖音',check),term)
  await assert.rejects(industrySearch(async(_,word)=>{assert.equal(word,term);throw Error('登录失效')},check),/登录失效/)
 }
 const after=checkKeywords(tasks,'current')
 assert.deepEqual(after.sites['抖音'].retry,[term])
 assert.equal(nextTopic('抖音',after),g.terms[0])
 remember('channelPlan',{version:10,groups:[base]})
 assert.equal(nextTopic('抖音',after),undefined)
})
test('manual index terms are separate from the work searches and use previous samples',()=>{
 remember('channelPlan',{version:10,groups:[base]})
 remember('channelResults',{})
 remember('termTrend:测试一',{at:1})
 const tasks=['search','index']
 remember('keywordCheck',{groups:[base],keys:['测试一','测试二'],sites:{}})
 remember('monitoring',{keys:['测试一','测试二','测试三']})
 const check=checkKeywords(tasks,'current')
 assert.equal(nextTopic('抖音指数',check),'测试三')
 assert.equal(nextTopic('抖音',check),undefined)
 assert.deepEqual(check.sites['抖音指数'].pending,['测试二','测试三'])
 topicResult('抖音指数','测试三','核实')
 assert.equal(nextTopic('抖音指数',checkKeywords(tasks,'current')),'测试二')
})
test('new batch stays in order ahead of the old backlog until each term is attempted',()=>{
 const tasks=['search']
 remember('channelResults',{})
 remember('keywordCheck',{groups:[base,g],keys:[],sites:{}})
 const newTerms=['教学案例一','教学案例二']
 remember('channelPlan',{version:11,groups:[base,{...g,terms:[...g.terms,...newTerms]}]})
 for(const term of newTerms){
  const check=checkKeywords(tasks,'current')
  assert.equal(nextTopic('抖音',check),term)
  topicResult('抖音',term,'完成')
 }
 assert.equal(nextTopic('抖音',checkKeywords(tasks,'current')),g.terms[0])
})
