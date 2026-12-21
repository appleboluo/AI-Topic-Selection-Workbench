import test from 'node:test'
import assert from 'node:assert/strict'
import {shortlist,qualifyVideo,countValue} from './quality.js'
const hour=3600000,now=Date.parse('2026-12-15T23:00:00+08:00')
const video=(h,likes,saves)=>({id:'123',publishedAt:now-h*hour,head:{likes,saves},author:'A',title:'完整标题'})
test('all seven inclusive upper time limits and automatic expiry',()=>{
 for(const [h,min] of [[3,100],[6,300],[12,500],[24,1000],[72,3000],[168,5000],[720,10000]]){
  const w=video(h,min)
  assert.ok(qualifyVideo(w,now))
  assert.equal(qualifyVideo(video(h,min-1),now),undefined)
  assert.equal(qualifyVideo(w,now+1),undefined)
 }
 for(const at of [undefined,null,NaN,now+1,now-720*hour-1,now-4320*hour]){
  assert.equal(qualifyVideo({...video(1,'10万',50000),publishedAt:at},now,true),undefined)
 }
 assert.equal(qualifyVideo({...video(1,500),id:'topic:abc'},now,true),undefined)
})
test('strict ratio and save floor and formatted counters',()=>{
 for(const [l,s] of [[3,2],[0,500],['',200],[350,100],[505,101],['—','1万']])assert.equal(qualifyVideo(video(14,l,s),now),undefined)
 assert.ok(qualifyVideo(video(14,504,101),now))
 assert.equal(qualifyVideo(video(800,'2.8万','2.9万'),now,true),undefined)
 assert.equal(countValue('3,000'),3000)
 assert.equal(countValue('1.2亿'),120000000)
 assert.equal(countValue('2万次'),undefined)
})
test('precise, recent observations only, strict rate without rounding',()=>{
 const v={from:now-hour,to:now,likes:300}
 const check=(patch,h=14,stamp=now)=>qualifyVideo({...video(h,430),velocity:{...v,...patch}},stamp)
 for(const patch of [{},{likes:undefined,likesPerHour:900},{likes:301,to:now+1},{likes:40,from:now-299999},{likes:301,from:now-6*hour-1}])assert.equal(check(patch),undefined)
 assert.ok(check({from:now-hour+1}))
 assert.ok(check({likes:26,from:now-300000}))
 assert.ok(check({likes:301},14,now+2*hour))
 assert.equal(check({likes:301},14,now+2*hour+1),undefined)
 assert.equal(check({likes:301},73),undefined)
})
test('only verified low-fan evidence, no writeback or bypass by manual flags',()=>{
 const w={...video(14,3,2),watch:1,status:'待拍',chapter:'d'}
 const r={name:w.title,author:w.author,publishedAt:w.publishedAt,tag:'低粉爆款'}
 const get=(patch)=>shortlist({works:[w],radar:{rows:[{...r,...patch}]},own:{rows:[video(1,99),video(1,100)]}},now)
 for(const patch of [{id:'456'},{author:'B'},{name:'完整…'},{publishedAt:now},{tag:'高完播率'}])assert.equal(get(patch).works.size,0)
 assert.equal(get({tag:'高完播率'}).index.size,0)
 assert.equal(get({}).works.size,1)
 assert.equal(get({id:'123',name:'省略…'}).works.size,1)
 assert.equal(get({tag:'高完播率',labels:['低粉爆款']}).index.size,1)
 assert.equal(get({}).own.size,1)
 assert.equal(w.status,'待拍')
 assert.equal(w.watch,1)
})
import {pushPool} from './quality.js'
test('alert pool uses actual observations and excludes old, unqualified and private records',()=>{
 const item={...video(12,6000,2500),id:'1234567890123456789',notes:'私密',velocity:{from:now-hour,to:now,saves:501}}
 const rows=pushPool({works:[item,{...video(14,3,2),id:'2234567890123456789'},{...video(80,'50万'),id:'3234567890123456789'}]},now)
 assert.deepEqual(rows,[{id:item.id,likes:6000,saves:2500,likeSpeed:null,saveSpeed:501,measured:now}])
})
