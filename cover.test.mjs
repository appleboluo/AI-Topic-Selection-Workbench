import test from 'node:test'
import assert from 'node:assert/strict'
process.env.DESK_TEST='1'
const {coverURL,videoId,coverQueue}=await import('./cover.mjs')
const id='7719388350327172324'
const state={works:[{id,title:'标题 #AI',notes:'私密'}],pushPool:[{id}]}
test('match only public video ID and Douyin image hosts',()=>{
 assert(videoId(id))
 assert(!videoId('topic:AI'))
 assert(coverURL('https://p3-pc-sign.douyinpic.com/cover.jpg'))
 for(const url of ['http://p1.douyinpic.com/foo','https://p1.douyinpic.com.bad.test','https://localhost/a','https://p3.douyinpic.com/avatar','https://id@p3.douyinpic.com/foo'])assert(!coverURL(url))
})
test('one request and one acknowledgement per matched video',async()=>{
 let calls=0
 const q=coverQueue(ok=>assert(ok),async (v,t)=>{assert.equal(v,id);assert.equal(t,'标题');calls++;return 'bytes'},async (v,b)=>{assert.equal(b,'bytes');return 'img_v3_example'})
 await q.observe(id,{...state,paused:true})
 await q.observe(id,{...state,pushPool:[]})
 await q.observe('8'.repeat(19),state)
 assert.equal(calls,0)
 await Promise.all([q.observe(id,state),q.observe(id,state)])
 await q.observe(id,state)
 assert.equal(calls,1)
 assert.deepEqual(q.result(),{video:id,key:'img_v3_example'})
 await q.observe(null,state,q.result())
 assert.equal(q.result(),undefined)
})
test('no unrelated image when upload fails',async()=>{
 const q=coverQueue(ok=>assert(!ok),async()=>{throw Error('登录过期')})
 await q.observe(id,state)
 assert.deepEqual(q.result(),{video:id,key:''})
})
test('X translation survives cover failure and runs without an image',async()=>{
 const video='x:'+id
 for(const media of ['', 'https://pbs.twimg.com/media/example.jpg']){
  const source='Here is a demo.'
  const q=coverQueue(()=>{},async()=>{throw Error('no image')},async()=>'',async s=>s===source?'这是一个演示。':'')
  await q.observe({video,source},{x:{rows:[{id:video,media,title:source}]}})
  assert.deepEqual(q.result(),{video,key:'',zh:'这是一个演示。'})
 }
})
