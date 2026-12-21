import test from 'node:test'
import assert from 'node:assert/strict'
process.env.DESK_TEST='1'
const {englishText,translateLibrary}=await import('./xlocalized.mjs')
const {importX,xSnapshot,collectX}=await import('./x.mjs')
const {run}=await import('./store.mjs')
test('Translate new English titles and excerpts once, invalidate on edit, keep saved posts',async()=>{
 assert.equal(englishText('在中国用 AI 开发什么？'),'')
 assert.equal(englishText('Here is the demo https://\nexample.com/foo'),'Here is the demo')
 const id='2177777777777777777',wid='x:'+id,now=Date.now()
 const post={id,user:'demo',author:'Test',at:new Date(now-600000).toISOString(),text:'I built this AI demo with Claude.\nIt works in the browser and runs locally.',metrics:'1600 likes, 200 bookmarks'}
 const add=(r,at)=>importX([{board:'民间 AI 实验',rows:[r],at}])
 const get=()=>xSnapshot().rows.find(w=>w.id===wid)
 const translator=async s=>'中文'+s
 add(post,now)
 await translateLibrary(translator)
 assert.equal(get().titleZh,'中文I built this AI demo with Claude.')
 assert(get().textZh.includes('runs locally'))
 add({...post,metrics:'2000 likes, 210 bookmarks'},now+1)
 assert.equal(get().titleZh,'中文I built this AI demo with Claude.')
 add({...post,text:'Updated English text.'},now+2)
 assert.equal(get().titleZh,undefined)
 assert.equal(get().textZh,undefined)
 await translateLibrary(translator)
 assert.equal(get().titleZh,'中文Updated English text.')
 run("INSERT OR REPLACE INTO prefs VALUES('selections',?)",JSON.stringify({picks:{[wid]:['review_a']}}))
 run('UPDATE xposts SET published=0 WHERE id=?',wid)
 await collectX(async()=>({pages:[],status:'ok'}))
 assert(get())
 run("DELETE FROM prefs WHERE name='selections'")
 await collectX(async()=>({pages:[],status:'ok'}))
 assert(!get())
})
