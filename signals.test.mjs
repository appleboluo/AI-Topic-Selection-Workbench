import test from 'node:test'
import assert from 'node:assert/strict'
import {series} from './signals.js'
process.env.DESK_TEST='1'
const {product,plan,remember}=await import('./watch.mjs')
const {parseTrend}=await import('./sources.mjs')
test('72h trend uses comparable exact observations, actual intervals and stale guard',()=>{
 const now=Date.now(),h=3600000
 const hist=[[73,0],[24,100],[17,107],[0,141]].map(([n,v])=>({source:'详情',at:now-h*n,likes:String(v)}))
 const read=()=>series({i:0,hist},now)
 assert.deepEqual(read().rates,[1,2]);assert.equal(read().status,'加速')
 hist[3].likes='1万';assert.equal(read().status,'待复测')
 hist.pop();hist[2].at-=2*h
 assert.equal(read().stale,true)
})
test('watch terms rotate and stay within platform',()=>{
 remember('monitoring',{authors:['X · @OpenAI','抖音 · 小林'],keys:['获客']})
 assert.deepEqual(plan('抖音'),{author:true,term:'小林'})
 assert.equal(plan('抖音').term,'获客');assert.equal(plan('B站').term,'获客')
 assert.equal(plan('X').term,'@OpenAI')
})
test('public product references require platform and ID, no tracking credentials',()=>{
 const item='测试商品'
 const url='https://haohuo.jinritemai.com/views/product/item2?id=1234567'
 assert.equal(product({item,href:url+'&token=not-kept'},1)?.url,url)
 for(const href of ['https://douyin.com.example.org/product/12345','javascript:alert(1)','https://www.douyin.com/product/unknown'])assert.equal(product({item,href},1),undefined)
})
test('keyword data requires an exact period and both metrics',()=>{
 assert.throws(()=>parseTrend('平均值 20'))
 assert.equal(parseTrend('本周期：2026-12-01 ~ 2026-12-07 关键词综合指数 平均值 300 环比 +2% 关键词搜索指数 平均值 100 环比 -10%').search.mean,'100')
})
test('all platform rows can be analysed independently of the featured list',async()=>{
 const {inspect}=await import('./signals.js'),{excerpts}=await import('./watch.mjs')
 const now=Date.now()
 const head={at:now,likes:10,comments:2,shares:3,saves:4,views:100,plays:200,viewAt:now-1}
 const post={head,excerpts:excerpts(['会员多少钱','会员多少钱','@user 13812345678','https://example.com'])}
 const {rows}=inspect({works:[{id:'123',...post}],bili:{rows:[{id:'b:BV1234567890',...post}]},x:{rows:[{id:'x:123',...post}]},featured:{items:[]}})
 assert.equal(rows.length,3)
 assert.deepEqual(rows[0].quotes,['会员多少钱'])
 assert.deepEqual(rows[1].ratios,[null,null,null])
 assert.deepEqual(rows[2].ratios,[1,1.5,2])
})
test('view ratios keep independent numerators, previous snapshots and zero distinct',async()=>{
 const {ratioStats,infer}=await import('./signals.js')
 const before={at:1,views:'200',comments:'1',shares:'2',saves:'0'}
 const w={i:1,to:2,hist:[before],v:[10,0,null,9,100]}
 assert.deepEqual(ratioStats(w,{}).ratios,[0,null,9])
 w.v[4]=null
 assert.equal(ratioStats(w,{views:200,at:2,viewAt:1}).why,'浏览与互动采样不同步')
 assert.deepEqual(ratioStats(w,{}).history.values,[.5,1,0])
 w.v[4]=0
 assert.equal(ratioStats(w,{}).why,'浏览为 0')
 const audience=infer({title:'职场小白用 Excel 做销售报表',text:'求职面试'},['孩子能学吗'])
 assert(audience.length>3)
 assert.deepEqual(new Set(audience.map(x=>x[2])),new Set(['标题','正文','评论']))
})
test('missing exposure uses a distinct known-interaction mix with independent missing fields',async()=>{
 const {ratioStats}=await import('./signals.js')
 const calc=v=>ratioStats({i:0,to:1,hist:[],v},{})
 const mix=calc([70,10,5,15,null])
 assert.deepEqual(mix.ratios,[null,null,null])
 assert.deepEqual(mix.display,[10,5,15])
 assert.equal(mix.basis,'总互动')
 assert.deepEqual(calc([75,null,0,25,0]).display,[null,0,25])
 assert.equal(calc([75,null,0,25,0]).basis,'已知互动')
 assert.deepEqual(calc([0,0,0,0,0]).display,[null,null,null])
 assert.deepEqual(calc([70,10,5,15,1000]).display,[1,.5,1.5])
})
test('distinguishes source matches, scenario hypotheses and trial audiences',async()=>{
 const {infer,hotTerms}=await import('./signals.js')
 const found=infer({title:'本地模型部署'},[])
 assert(found.length>=3)
 assert(found.some(c=>c[2]==='场景推测'))
 assert(infer({title:'未命名'},[]).length===0)
 assert(infer({title:'今日新事'},[]).every(c=>c[2]==='待验证'))
 assert.deepEqual(hotTerms('谷歌发布新版Gemini智能体'),['Gemini','智能体'])
 assert.deepEqual(hotTerms('AIR 今日优惠'),[])
})
test('observations preserve ordinary posts privately from the ranking pool',async()=>{
 const {recordAuthor,authorFeed}=await import('./watch.mjs')
 const {parseResults}=await import('./sources.mjs')
 const {importX}=await import('./x.mjs')
 const now=Date.now(),id=String((BigInt(now)-1288834974657n)<<22n)
 remember('monitoring',{authors:['X · @OpenAI','抖音 · 小林','B站 · 小林']})
 const ids=importX([{at:now,board:'大佬言论',rows:[{user:'openai',id,at:new Date(now).toISOString(),text:'AI 一条普通更新',metrics:'0 likes'}]}])
 assert(!ids.has('x:'+id))
 assert.equal(authorFeed()['X · @OpenAI'][0].likes,0)
 const items=parseResults([['https://www.douyin.com/video/'+id,'01:03\n点赞\n生活记录\n@小林\n刚刚']],'一周内',true)
 assert.equal(items[0].likes,null)
 recordAuthor('抖音 · 小林',items,now)
 recordAuthor('抖音 · 小林',[{...items[0],likes:3}],now+60000)
 recordAuthor('B站 · 小林',[{id:'b:BV1234567890',title:'日常',likes:0}],now)
 assert.equal(authorFeed()['抖音 · 小林'].length,1)
 assert.equal(authorFeed()['抖音 · 小林'][0].likes,3)
 assert.equal(authorFeed()['B站 · 小林'][0].likes,0)
 remember('monitoring',{authors:[]})
 assert.deepEqual(authorFeed(),{})
})
