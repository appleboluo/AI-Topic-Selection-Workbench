import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const dir='data/themes'
await mkdir(dir,{recursive:true})
const origin='http://127.0.0.1:17836'
const state=await (await fetch(origin+'/api')).json()
const names={review_a:'成员甲',review_b:'成员乙',review_c:'管理员',review_d:'成员丁'}
const [w,old]=state.works.filter(w=>/^\d+$/.test(w.id)).slice(0,2)
const x=state.x.rows.find(w=>w.titleZh&&w.textZh)
const now=Date.now(),hour=3600000
w.publishedAt=now-96*hour
old.publishedAt=now-hour
x.publishedAt=now-5*hour
const selections={names,picks:{[w.id]:['review_a','review_b'],[old.id]:['review_c'],[x.id]:['review_b']},
 notes:{[w.id]:{review_a:'试试从这里开场，前两秒给出画面对比。'}},
 chosen:{[w.id]:{review_a:now-hour,review_b:now-48*hour},[x.id]:{review_b:now-2*hour}}}
const br=await chromium.launch({channel:'chrome'})
try{
 for(const width of [1366,390]){
 const p=await br.newPage({viewport:{width,height:920},colorScheme:'light',timezoneId:'Asia/Shanghai'})
 p.setDefaultTimeout(4500)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route(origin+'/**',route=>{
  const path=new URL(route.request().url()).pathname
  if(path.startsWith('/history/'))return route.fulfill({json:[]})
  if(path==='/api'){
   assert.equal(route.request().method(),'GET')
   return route.fulfill({json:{...state,me:'review_c',account:'review_c',cloud:{online:true},selections}})
  }
  const file={'/':'index.html','/review':'review.html'}[path]||path.slice(1)
  return route.fulfill({path:file})
 })
 const theme=async mode=>await p.locator('html[data-theme='+mode+']').waitFor()
 const shot=name=>p.screenshot({path:dir+'/'+name+width+'.png'})
 const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.url()+' '+width)
 await p.goto(origin+'/#choices')
 await p.locator('.team-view .face').first().waitFor()
 const rows=p.locator('#results article')
 assert.equal(await rows.count(),3)
 assert.equal(await rows.first().locator('.chosen-at').first().getAttribute('datetime'),new Date(now-hour).toISOString())
 assert.equal(await rows.last().locator('.chosen-at').innerText(),'选中时间未记录')
 await theme('light');await fit();await shot('light')
 await p.emulateMedia({colorScheme:'dark'});await theme('dark');await shot('dark')
 await p.locator('#results .record button[data-op=detail]').first().click()
 await p.locator('dialog[open] .pickteam').waitFor()
 assert.equal(await p.locator('dialog .chosen-at').count(),2)
 await shot('dialog')
 await p.keyboard.press('Escape')
 await p.locator('[data-op=period][data-id="24"]').click()
 assert.equal(await rows.count(),2)
 await p.locator('.members [data-id=review_b]').click()
 assert.equal(await rows.count(),1)
 assert.equal(await rows.locator('.xtitle').count(),1)
 await p.selectOption('#choiceClock','发布时间')
 await p.locator('.members button').first().click()
 assert.equal(await rows.count(),2)
 assert.equal(await rows.locator('.chosen-at.missing').count(),1)
 await p.selectOption('#appearance','light');await theme('light')
 await p.reload();await theme('light')
 await p.clock.install({time:new Date('2026-12-16T18:59:40+08:00')})
 await p.selectOption('#appearance','night')
 await theme('light')
 await p.clock.fastForward(21000)
 await theme('dark')
 await p.clock.fastForward(12*hour)
 await theme('light')
 await fit()
 await p.selectOption('#appearance','dark')
 await p.emulateMedia({colorScheme:'light'})
 for(const hash of ['#today','#x','#works','#trends','#growth','#index','#updates']){
  await p.goto(origin+'/'+hash)
  await p.waitForTimeout(150)
  await theme('dark');await fit()
  if(['#today','#x'].includes(hash))await shot(hash.slice(1))
 }
 for(const page of ['/login.html','/review']){
  await p.goto(origin+page)
  await theme('dark');await fit()
  if(width===390)await shot(page.slice(1))
 }
 assert.deepEqual(errors,[])
 console.log(width,'passed')
 await p.close()
 }
}finally{await br.close()}
