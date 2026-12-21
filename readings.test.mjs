import test from 'node:test'
import assert from 'node:assert/strict'
import {historySeries} from './charts.js'
process.env.DESK_TEST='1'
const {reading,historyRows,run,sample,recordOwn,view}=await import('./store.mjs')
const {importX}=await import('./x.mjs')
const base={id:'x:2130000000000000000',at:Date.now()-3600000,source:'X 搜索',likes:20,views:100}
test('Pair rates and negative growth use same-time values and preserve missing reads',()=>{
 const [a,b,c]=historySeries([base,{...base,at:base.at+1800000,likes:33,views:null},{...base,at:base.at+3600000,likes:30,views:200}])
 assert.equal(a.fields.ratio.current.n,20)
 assert.equal(b.fields.ratio.current,null)
 assert.equal(b.fields.likes.speed.n,26)
 assert.equal(c.fields.likes.change.n,-3)
 assert.equal(c.fields.views.elapsed,3600000)
 assert.equal(c.fields.views.change.n,100)
 assert.equal(c.fields.ratio.change.n,-5)
 assert.equal(c.fields.interval.current.n,10)
 assert.equal(historySeries([{...base,views:0}])[0].fields.ratio.current,null)
})
test('No false zeros from coarse counters or mixing Douyin sources',()=>{
 const r={...base,id:'123',source:'详情',likes:'1.2万'}
 const [a,b,c,d]=historySeries([r,{...r,at:r.at+1,source:'AI 搜索',likes:5},{...r,at:r.at+2},{...r,at:r.at+3,likes:'1.3万'}])
 assert.equal(b.fields.likes.change,null)
 assert.equal(c.fields.likes.change,null)
 assert.equal(c.fields.likes.base,a.at)
 assert.equal(d.fields.likes.change.n,1000)
 assert.equal(d.fields.likes.change.approx,true)
})
test('Permanent archive survives X pruning without carrying over an earlier view count',()=>{
 const row={id:base.id.slice(2),text:'Claude AI interview with Sam Altman about new AI tools and OpenAI applications',user:'OpenAI',at:new Date(base.at-1e6).toISOString()}
 importX(['300 likes, 100 bookmarks, 3300 views, 5 replies, 12 reposts','310 likes, 7 replies, 14 reposts'].map((metrics,i)=>({at:base.at+i*600000,board:'大佬言论',ms:2200,rows:[{...row,metrics}]})))
 run('DELETE FROM x_history')
 const rows=historyRows(base.id)
 assert.equal(rows.length,2)
 assert.equal(rows[1].views,null)
 assert.equal(rows[0].ms,2200)
 assert.equal(historySeries(rows)[1].fields.shares.change.n,2)
})
test('Douyin and creator history keep all samples and their durations, including zero',()=>{
 for(let i=0;i<55;i++)sample('12345',base.at+i,'详情',['0',4,5,6],[],'10',200)
 reading('12345',base.at,'详情',{likes:2})
 assert.equal(historyRows('12345').length,55)
 assert.equal(historyRows('12345')[0].likes,'0')
 const own={at:base.at,rows:[{published:'2026年12月14日 01:09',title:'AI',plays:'10',follows:'5'}]}
 recordOwn(own,430)
 run("INSERT OR REPLACE INTO prefs VALUES('ownMetrics',?)",JSON.stringify(own))
 assert.equal(historyRows(view().own.rows[0].historyId)[0].follows,'5')
})
