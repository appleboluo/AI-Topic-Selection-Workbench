import {test} from 'node:test'
import assert from 'node:assert/strict'
process.env.DESK_TEST='1'
const {candidate,fromDetail,saveVideo,biliSnapshot,enqueueBili}=await import('./bili.mjs')
const {historyRows}=await import('./store.mjs')
const {historySeries}=await import('./charts.js')
const id='BV1EVC7zzEFw',at=Date.now()-700000
const make=()=>candidate([id,'AI 视频','UP主','今天','09:36'],'AI','周高收藏')
test('B站 rejects non-video links, wrong details, future dates and unrelated titles',()=>{
 assert(!candidate(['av123','AI','up'],'AI','搜索'))
 assert(!candidate([id,'无关结果','up'],'AI','搜索'))
 assert(!fromDetail(make(),{bvid:id,pubdate:at/1000+1,stat:{view:20}},at))
 assert(!fromDetail(make(),{bvid:'BV1EVC7zzEFB',pubdate:1,stat:{view:20}},at))
})
test('BV dedupe, real growth, zero versus missing',()=>{
 for(let i=0;i<2;i++){
  const w=make()
  assert(fromDetail(w,{bvid:id,pubdate:Math.floor(at/1000)-900,stat:{like:25+i,view:1000+100*i,coin:i,favorite:10+i,danmaku:30+i,share:0}},at+i*600000))
  saveVideo(w,800)
 }
 const s=biliSnapshot()
 assert.equal(s.rows.length,1)
 assert.equal(s.rows[0].velocity.playsPerHour,600)
 const series=historySeries(historyRows('b:'+id))
 assert.equal(series.length,2)
 assert.equal(series[1].fields.coins.change.n,1)
 assert.equal(series[1].fields.danmaku.change.n,1)
 assert.equal(series[1].fields.shares.current.n,0)
 assert.equal(series[1].fields.comments.current,null)
})
test('manual requests require a query and cannot overlap',()=>{
 assert.throws(()=>enqueueBili({query:' ',hours:24}))
 assert.throws(()=>enqueueBili({query:'AI',hours:1}))
 enqueueBili({query:' AI 编程 ',hours:168})
 assert.equal(biliSnapshot().pending.query,'AI 编程')
 assert.throws(()=>enqueueBili({query:'新词',hours:24}))
})
