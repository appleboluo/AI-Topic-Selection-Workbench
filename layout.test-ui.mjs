import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const origin='http://127.0.0.1:17836'
const state=await(await fetch(origin+'/api')).json()
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage({viewport:{width:1440,height:940},colorScheme:'dark'})
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 p.setDefaultTimeout(4500)
 for(const f of ['style.css','app.js'])await p.route(origin+'/'+f,r=>r.fulfill({path:f}))
 await p.route('**/api',route=>{
  assert.equal(route.request().method(),'GET')
  const demo={id:'only-dy',name:'单平台测试',terms:['AI'],platforms:['抖音'],paused:false}
  const channelPlan={...state.channelPlan,groups:[state.channelPlan.groups.find(g=>g.id==='ai'),demo]}
  return route.fulfill({json:{...state,channelPlan,me:'review_c',account:'review_c'}})
 })
 await p.goto(origin)
 for(const hash of ['today','works','x']){
  await p.goto(origin+'/#'+hash)
  const rows=p.locator('.story')
  await p.locator('#focus .preview-choice').waitFor()
  for(const [width,height] of [[1280,720],[1366,768],[1440,940]]){
   await p.setViewportSize({width,height})
   await p.evaluate(()=>scrollTo(0,0))
   assert(await p.locator('#content').evaluate(el=>{
    const title=el.querySelector('.heading').getBoundingClientRect()
    const detail=el.querySelector('#focus').getBoundingClientRect()
    return !el.querySelector('.channel-summary') && title.top<200 && title.bottom<=detail.top+1
   }),hash+' '+width+'px: 频道摘要不应把标题挤到详情下方')
   assert(await p.locator('#focus').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight&&el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight))
  }
  const second=rows.nth(1)
  await second.locator('.peek').click()
  const id=await second.getAttribute('data-story')
  const inspector=p.locator('#focus')
  assert.equal(await p.locator('.story .voting').count(),0)
  const picks=state.selections.picks[id]||[]
  const faces=second.locator('.story-head .faces')
  assert.equal(await faces.count(),picks.length?1:0)
  assert.deepEqual((await faces.locator('.face').allTextContents()).sort(),picks.map(member=>state.selections.names[member]).sort())
  if(picks.length)assert.equal(await second.locator('.faces + .quick').count(),1)
  assert((await inspector.locator('.pickteam').innerText()).includes('谁选了'))
  const team=inspector.locator('.pickteam .face')
  assert.deepEqual(await team.allTextContents(),await faces.locator('.face').allTextContents())
  if(picks.length){
   await team.first().hover()
   const tip=inspector.locator('[role=tooltip]:visible')
   assert.equal(await tip.count(),1)
   assert((await tip.innerText()).includes(await team.first().innerText()))
   await p.keyboard.press('Escape')
   assert.equal(await tip.count(),0)
  }
  assert(await second.evaluate(el=>el.clientWidth>document.querySelector('#focus').clientWidth*1.8))
  assert.equal(await inspector.locator('.preview-choice').getAttribute('data-work'),id)
  assert.equal(await p.locator('.story.selected').getAttribute('data-story'),id)
  assert.equal(await inspector.locator('h2 + .tag').count(),1)
  assert.equal(await inspector.locator('.excerpt,textarea').count(),0)
  assert.deepEqual(await inspector.locator('.metrics small').allTextContents(),[id.startsWith('x:')?'浏览':'播放','点赞','收藏'])
  assert(await inspector.evaluate(el=>el.lastElementChild.classList.contains('preview-choice')))
  await inspector.locator('.preview-actions .link').click()
  await p.locator('dialog textarea').fill('草稿 '+hash)
  await p.keyboard.press('Escape')
  await rows.first().locator('.foot .peek').click()
  await second.locator('.peek').click()
  await inspector.locator('.preview-stats .link').click()
  await p.locator('dialog[open] .chart-head').waitFor()
  assert.equal(await p.locator('dialog textarea').inputValue(),'草稿 '+hash)
  assert.equal(await p.locator('dialog .interaction .metrics b').count(),id.startsWith('b:')?7:5)
  await p.keyboard.press('Escape')
  await p.setViewportSize({width:375,height:840})
  assert(!await inspector.isVisible())
  await second.locator('.headline').click()
  assert.equal(await p.locator('dialog .trajectory').getAttribute('data-history'),id)
  await p.keyboard.press('Escape')
  await p.setViewportSize({width:1440,height:940})
 }
 await p.goto(origin+'/#choices')
 const menu=()=>p.locator('#nav>small,#nav>button').evaluateAll(rows=>rows.map(row=>{
  const {top,height}=row.getBoundingClientRect()
  return [row.dataset.id??row.innerText,top,height]
 }))
 const original=await menu()
 await p.locator('#channel-id').click()
 await p.locator('#channel-list [data-id="only-dy"]').click()
 assert.equal(new URL(p.url()).hash,'#choices')
 assert.deepEqual(await menu(),original)
 assert.equal(await p.locator('#nav .site-off').count(),2)
 await p.locator('#nav [data-id="9"]').click()
 await p.locator('.channel-empty').waitFor()
 assert.equal(await p.locator('.story').count(),0)
 assert.deepEqual(errors,[])
 console.log('Preview switching, draft retention, mobile detail and keyboard dismissal passed')
}finally{await browser.close()}
