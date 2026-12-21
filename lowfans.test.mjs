import test from 'node:test'
import assert from 'node:assert/strict'
import {lowFanHit} from './quality.js'
import {series,trendState} from './signals.js'
const now=Date.now(),hour=3600000
const hit=extra=>lowFanHit({id:'1234567890123456789',publishedAt:now-hour,author:'作者',fans:'2,999',head:{likes:'1.0万'},title:'豆包连接剪映自动剪辑',...extra},now)
test('low fan bounds, no substitution of index score or missing data',()=>{
 assert.equal(hit({}).fans,2999)
 assert.equal(hit({fans:3000}).fans,3000)
 assert.ok(hit({fans:4999}))
 for(const fans of [5000,'0.5万',null,undefined,'','—'])assert.equal(hit({fans}),undefined)
 for(const publishedAt of [now+1,now-721*hour,null])assert.equal(hit({publishedAt}),undefined)
 assert.equal(hit({head:{likes:'9999'},score:'1000000',tag:'低粉爆款'}),undefined)
 assert.equal(hit({fans:0}).ratio,null)
})
test('specific AI context needed in copy beyond hashtags or source',()=>{
 for(const title of ['麻辣小龙虾 #AI工具教程','修图教程 #AI','如何用chatgpt制作漫剧','猫咪主厨 #抖音AI创作','普通人获客教程','跳舞 #豆包 #AI'])assert.equal(hit({title,keywords:['AI']}),undefined)
 for(const title of ['大模型实测','AI商业逻辑','豆包 提示词','AI企业内训','DeepSeek商单获客复盘'])assert.ok(hit({title}),title)
})
test('trend state distinguishes freshness, confidence and relative growth',()=>{
 const read=points=>trendState(series({i:0,hist:points.map(([h,likes])=>({at:now-h*hour,likes,source:'详情'}))},now))
 for(const [v,state] of [[230,'加速'],[180,'平稳'],[150,'放缓'],[90,'有回落']])assert.equal(read([[2,0],[1,100],[0,v]]),state)
 assert.equal(read([[24,2],[20,3],[19,40]]),'样本过时')
 assert.equal(read([[24,2],[3,3],[2,4]]),'长间隔')
 assert.equal(read([[4,2],[3,4]]),'两次采样')
 assert.equal(read([[1,3]]),'待复测')
})
