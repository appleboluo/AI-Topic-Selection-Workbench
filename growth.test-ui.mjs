import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const origin='http://127.0.0.1:17836',state=await(await fetch(origin+'/api')).json()
const dir='data/growth'
await mkdir(dir,{recursive:true})
const br=await chromium.launch({channel:'chrome'})
try{
 const p=await br.newPage({colorScheme:'dark',viewport:{width:1518,height:1070}})
 p.setDefaultTimeout(4000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 for(const f of ['app.js','style.css'])await p.route(origin+'/'+f,r=>r.fulfill({path:f}))
 const writes=[]
 await p.route('**/api',r=>{
  if(r.request().method()==='POST'){
   const change=r.request().postDataJSON()
   writes.push(change)
   state.works.find(w=>w.id===change.id).watch=change.watch
  }
  return r.fulfill({json:{...state,account:'review_c',me:'review_c'}})
 })
 await p.goto(origin+'/#growth')
 const rows=p.locator('table[aria-label=新作增速] tbody tr')
 await rows.first().waitFor()
 const n=await rows.count()
 assert.equal(await p.locator('#nav [aria-current] span').innerText(),String(n))
 for(const width of [1518,1366,1280,1121,1024,820,390,360]){
  await p.setViewportSize({width,height:width>1100?1070:900})
  await p.emulateMedia({colorScheme:[1280,820].includes(width)?'light':'dark'})
  const dims=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.growth-table')].map(d=>d.scrollWidth-d.clientWidth)])
  console.log(width,dims)
  if([1518,1280,1121,390].includes(width))await p.screenshot({path:dir+'/'+width+'.png'})
  assert(dims.every(d=>d<=1))
 }
 for(const key of ['savesPerHour','likesPerHour']){
  await p.locator('[data-op=speed][data-id='+key+']').click()
  const ids=await rows.locator('[data-op=detail]').evaluateAll(elements=>elements.map(e=>e.dataset.id))
  const rates=ids.map(id=>state.works.find(w=>w.id===id).velocity[key]??-Infinity)
  assert(rates.every((v,i)=>!i||v<=rates[i-1]))
 }
 for(const op of ['history','detail','add']){
  await p.locator('[data-op='+op+']').first().click()
  await p.locator(op==='add'?'dialog #url':'dialog .trajectory').waitFor()
  await p.keyboard.press('Escape')
 }
 await p.locator('[data-op=period][data-id="24"]').click()
 assert(await rows.count()<=n)
 if(!await rows.count())await p.locator('[data-op=period][data-id="4320"]').click()
 const action=rows.first().locator('[data-op=watch]')
 const before=await action.getAttribute('aria-pressed')
 await action.click()
 await rows.first().locator('[aria-pressed="'+(before!=='true')+'"]').waitFor()
 assert.equal(writes.length,1)
 assert.equal(writes[0].op,'save')
 assert.deepEqual(errors,[])
 console.log(n,'ranked; sorting, period filter, snapshots, details and simulated watch passed')
} finally{await br.close()}
