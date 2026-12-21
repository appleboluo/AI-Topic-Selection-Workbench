import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
const dir='data/chronicle'
await mkdir(dir,{recursive:true})
const origin='http://127.0.0.1:17836'
const state=await (await fetch(origin+'/api')).json()
const fake=process.env.PREVIEW
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [1366,390]){
 const p=await browser.newPage({viewport:{width,height:880},colorScheme:width>500?'light':'dark'})
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 p.setDefaultTimeout(4000)
 const x=state.x.rows.find(w=>w.head.views!=null)
 const video=state.works.find(w=>w.samples.length>2)
 const now=Date.now()
 const list=[0,1,2,3,4].map((i)=>({id:x.id,at:now-(4-i)*600000,ms:i>0?1831:null,source:'X 详情',likes:[105,230,298,293,451][i],views:[1000,1800,null,6450,8000][i],saves:12*i,shares:4*i,comments:3*i}))
 const fit=async()=>assert(await p.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 if(fake)for(const f of ['charts.js','app.js','style.css'])await p.route(origin+'/'+f,r=>r.fulfill({path:f}))
 await p.route('**/api',r=>r.fulfill({json:state}))
 await p.route('**/history/**',r=>r.fulfill({json:r.request().url().endsWith(x.id)?list:video.samples.map(s=>({...s,views:s.plays}))}))
 await p.goto(origin+'/#x-'+x.id.slice(2))
 const c=p.locator('dialog .trajectory')
 await c.locator('.graph').waitFor()
 await c.evaluate(d=>d.scrollIntoView({block:'start'}))
 assert.equal(await c.locator('.dotpoint').count(),5)
 assert.match(await c.locator('.readout').innerText(),/\+158/)
 await fit()
 const shot=async name=>c.screenshot({path:dir+'/'+name+width+'.png'})
 await shot('likes')
 await c.getByRole('button',{name:'上次采样'}).click()
 assert.match(await c.locator('.readout').innerText(),/-5/)
 await c.locator('[data-value=ratio]').click()
 await c.locator('[data-value=change]').click()
 await c.locator('summary').last().click()
 await fit()
 await shot('ratio')
 await c.locator('[data-chart=point]').last().click()
 assert.equal(await c.locator('[data-chart=prev]').isDisabled(),true)
 await c.locator('[data-value=follows]').click()
 assert.match(await c.locator('.no-plot').innerText(),/新增关注/)
 await p.keyboard.press('Escape')
 await p.goto(origin+'/#video-'+video.id)
 await c.locator('.chart-head').waitFor()
 await fit()
 await c.locator('[data-value=saves]').click()
 await c.locator('[data-value=speed]').click()
 await c.locator('summary').last().click()
 await fit()
 await c.locator('[data-opt=period]').selectOption('24')
 assert.deepEqual(errors,[])
 console.log('history, chart navigation, time series, metrics, details and mobile fit',width)
 await p.close()
 }
}finally{await browser.close()}
