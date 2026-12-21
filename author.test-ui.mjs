// GET a local snapshot only. All observation writes and web requests are intercepted.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const data=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):await (await fetch('http://127.0.0.1:17836/api')).json()
const {me}=Object.assign(data,{me:'review_a',account:'review_a'})
data.insights={authors:[],watchers:{},keys:[],tags:{}}
data.selections={names:{review_a:'甲',review_b:'乙'},picks:{},notes:{},chosen:{}}
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:1440,height:900},colorScheme:'dark'})
 const q=s=>p.locator(s)
 const errors=[],posts=[]
 let fail=false
 p.setDefaultTimeout(6800)
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname.slice(1)
  if(path==='api'){
   if(req.method()==='GET')return route.fulfill({json:data})
   const {op,kind,key,value}=req.postDataJSON()
   posts.push([op,kind,key,value])
   if(fail)return route.fulfill({status:400,json:{error:'模拟保存失败'}})
   const {watchers}=data.insights
   if(value){watchers[key]??={};watchers[key][me]=Date.now()}
   else{delete watchers[key][me];if(!Object.keys(watchers[key]).length)delete watchers[key]}
   data.insights.authors=Object.keys(watchers)
   return route.fulfill({json:data.insights})
  }
  if(!path||/^[a-z]+\.(js|css)$/.test(path))return route.fulfill({path:path||'index.html'})
  return route.abort()
 })
 const open=async hash=>{await p.goto('http://127.0.0.1:17836/#'+hash);await p.reload();if(hash!=='watching')await q('article .author-toggle').first().waitFor()}
 const active='article .author-toggle[aria-pressed=true]'
 for(const [hash,platform] of [['works','抖音'],['x','X'],['bili','B站']]){
  await open(hash)
  await q('#content h1').first().click()
  assert(!await q('#focus').isVisible())
  const buttons=q('article .by + .author-toggle')
  const keys=await buttons.evaluateAll(els=>els.map(el=>el.dataset.k))
  const i=Math.max(0,keys.findIndex((key,n)=>keys.lastIndexOf(key)>n))
  const key=keys[i],btn=buttons.nth(i),id=await btn.getAttribute('data-work')
  const row=[...data.works,...data.x.rows,...data.bili.rows].find(w=>w.id===id)
  assert.equal(key,platform+' · '+(platform==='X'?'@'+row.handle:row.author))
  data.selections.picks[id]=[me]
  data.insights.watchers[key]={review_b:1}
  await btn.focus()
  const y=await p.evaluate(()=>scrollY)
  await btn.press('Enter')
  await q(active).first().waitFor()
  assert.deepEqual(posts.at(-1),['insight','authors',key,true])
  assert.equal(await q(active).count(),keys.filter(k=>k===key).length)
  const watchers=btn.locator('..').locator('.watch-faces')
  assert.deepEqual(await watchers.locator('strong').allTextContents(),['甲','乙'])
  assert.match(await watchers.locator('.face').first().getAttribute('title'),/甲（我）.*开始观察/)
  assert(!await q('dialog[open],#focus:visible').count())
  assert.equal(await p.evaluate(()=>scrollY),y)
  assert.equal(await btn.evaluate(e=>e===document.activeElement),true)
  await watchers.click()
  assert(!await q('dialog[open],#focus:visible').count())
  await btn.click()
  await q(active).first().waitFor({state:'detached'})
  assert.deepEqual(data.insights.watchers[key],{review_b:1})
  assert.deepEqual(await watchers.locator('strong').allTextContents(),['乙'])
  await btn.locator('xpath=ancestor::article').locator('.headline').click()
  const detail=q('#lens-detail .byline')
  await detail.waitFor()
  assert.equal(await detail.locator('.watch-faces').innerText(),'乙')
  await detail.locator('[data-c=star]').click()
  await detail.locator('.watch-faces .face').nth(1).waitFor()
  assert.deepEqual(await watchers.locator('strong').allTextContents(),['甲','乙'])
  await detail.locator('[data-c=star]').click()
  await detail.locator('.watch-faces .face').nth(1).waitFor({state:'detached'})
  await p.keyboard.press('Escape')
  assert.deepEqual(posts.at(-1),['insight','authors',key,false])
  console.log(hash,'OK, cards for author',keys.filter(k=>k===key).length)
 }
 // Long names and team avatars must never push the two actions into the same tap area.
 for(const hash of ['works','x','bili']){
  await open(hash)
  for(const width of [320,360,390,430,768]){
   await p.setViewportSize({width,height:850})
   const heads=q('.story-head:has(.author-toggle):has(.quick)')
   assert(await heads.count()>0)
   assert(await heads.evaluateAll(rows=>rows.every(row=>{
    const a=row.querySelector('.author-toggle').getBoundingClientRect()
    const b=row.querySelector('.quick').getBoundingClientRect()
    return a.height>=44&&b.height>=44&&a.top===b.top&&b.left-a.right>=44&&b.right<=innerWidth
   })),hash+' '+width)
  }
  await q('article .card-author .by').first().click()
  assert.equal(await q('dialog[open]').count(),0)
 }
 await p.setViewportSize({width:390,height:850})
 for(const hash of ['choices','watching','today']){
  await open(hash)
  const btn=q('article .author-toggle').first()
  if(hash==='watching')await q('[data-op=watch-member][data-id=review_b]').click()
  await btn.click()
  await q(active).first().waitFor()
  assert.equal(await q('dialog[open]').count(),0)
  await q(active).first().click()
  await q(active).first().waitFor({state:'detached'})
  console.log(hash,'mobile OK')
 }
 fail=true
 await q('article .author-toggle').first().click()
 await p.getByText('模拟保存失败').waitFor()
 assert.equal(await q(active).count(),0)
 assert.equal(posts.length,19)
 assert.deepEqual(errors,[])
}finally{await b.close()}
