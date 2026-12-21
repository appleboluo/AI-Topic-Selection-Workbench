import {dramaReason} from './drama.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {featured,focus,queries} from './featured.mjs'
test('profile rejects episodes but retains tutorials and commercial teaching',()=>{
 for(const title of ['AI漫剧第1集 全集','剧情连载 #AI工具','AI换装挑战'])assert(!focus({title}))
 for(const title of ['豆包使用教程','大模型实测','AI商业模式拆解','AI线下课招生','AI变现方法'])assert(focus({title}),title)
 assert(!queries(['AI漫剧','AI短剧','AI写真']).includes('AI漫剧'))
})
test('percentiles, missing metrics and actual growth rerank',()=>{
 const now=1760000000000
 const make=(n)=>({id:String(7000000000000000000n+BigInt(n)),title:'豆包使用教程',publishedAt:now-8*3600000,head:{at:now,likes:n,comments:n,saves:n,shares:n,source:'详情'}})
 const works=Array.from({length:100},(_,i)=>make(i+1))
 works[99].head.comments=null
 works[98].head.likes='1.1万'
 const f=featured({works},(id,t)=>[{at:t-7200000,source:'详情',likes:'1万',shares:0,saves:0,comments:0}],now)
 assert.deepEqual([f.valid,f.key,f.top],[99,20,4])
 const first=f.items.find(x=>x.first===1)
 assert.equal(first.delta[0],1000)
 assert.deepEqual(first.approx,[0])
 assert.equal(first.delta[1],99)
 assert(first.bonus>0&&first.bonus<=4)
 const x=featured({works:[],x:{rows:works.map((w,i)=>({...w,id:'x:'+w.id,head:{...w.head,views:10+i,viewAt:i===98?now-1000:now}}))}},()=>[],now)
 assert.equal(x.items.find(r=>r.id==='x:'+works[98].id).v[4],undefined)
 assert(x.items.some(r=>r.p[4]>0))
})

test('drama veto includes tutorial titles, tags, series and episode signals, not software or courses',()=>{
 for(const title of ['AI漫剧变现教程','工作流 #AI短剧','《星光》EP03','A I 漫 剧制作成本拆解','连载《星光》第二集','AI剧情小剧场演绎','AI动画短片']) {
  assert(dramaReason({title}),title)
  assert(!focus({title}),title)
 }
 for(const title of ['Step 5 代码工具','AI公开课第一集','AI课程合集','AI技术剧变','新模型实测 #AI动画','AI动画工作流教程','30秒教会你制作Vibe知识动画','AI商业思维与获客'])assert(!dramaReason({title}),title)
 assert.equal(focus({title:'线下AI外贸课值不值'}),'课程转化')
 assert.equal(focus({title:'用AI接到第一笔商单'}),'商业变现')
})

test('即梦整片署名优先于剧情词，不屏蔽一般工具教学和活动标签',()=>{
 for(const title of ['恋爱和战斗，都要勇往直前~ 全片由即梦AI创作','全篇由即梦制作','全篇由@即梦AI 画布制作，#即梦AI创作者成长计划','本视频由即梦网页版制作','本视频在即梦ai制作','全片使用 即梦 ＡＩ 生成 #提示词','本片全部由即梦Web端制作']){
  assert.equal(dramaReason({title}),'即梦整片创作署名',title)
  assert(!focus({title}))
 }
 assert(dramaReason({name:'全片由即梦AI制作'}))
 for(const title of ['即梦AI制作教程','用即梦做产品海报 #即梦AI创作者成长计划','本视频由DeepSeek生成','即梦网页版工作流实测','全片由即梦AI创作者分享的教程'])assert(!dramaReason({title}),title)
 assert.equal(focus({title:'即梦AI制作教程'}),'工具实操')
})

test('all platforms rank by original publication within 30 days, even after a fresh reread',()=>{
 const now=Date.parse('2026-12-17T01:00:00+08:00'),start=now-30*86400000
 const make=(prefix,at,i)=>({id:prefix+String(7000000000000000000n+BigInt(i)),title:'AI工具实测',publishedAt:at,head:{at:now,likes:i+1,saves:i+1,comments:i+1,shares:i+1}})
 const rows=prefix=>[start,now,start-1,now+1,null,undefined,String(now)].map((at,i)=>make(prefix,at,i))
 const input={works:rows(''),bili:{rows:rows('b:')},x:{rows:rows('x:')}}
 const checked=[]
 const result=featured(input,id=>{checked.push(id);return []},now)
 assert.deepEqual([result.total,result.expired,result.eligible,result.key],[21,15,6,1])
 assert.deepEqual(checked,['','x:','b:'].flatMap(prefix=>rows(prefix).slice(0,2).map(w=>w.id)))
 assert.equal(result.items[0].base,75)
})
