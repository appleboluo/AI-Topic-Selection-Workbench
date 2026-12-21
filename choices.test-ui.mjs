import {shortlist} from './quality.js'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const br=await chromium.launch({channel:'chrome'})
try{
 const origin='http://127.0.0.1:17836'
 const state=await (await fetch(origin+'/api')).json()
 const names={review_a:'成员甲',review_b:'成员乙',review_c:'管理员',review_d:'成员丁'}
 const passed=shortlist(state,Date.now())
 const works=state.works.filter(w=>passed.works.has(w.id)).slice(0,4)
 const id=works[0].id
 const x=state.x.rows.find(w=>w.titleZh&&w.textZh)
 const picks={},notes={},chosen={},errors=[]
 let first
 for(const [me,name] of Object.entries(names)){
  const width=me==='review_b'?390:1300
  const p=await br.newPage({viewport:{width,height:900}})
  first??=p
  p.setDefaultTimeout(4500)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/api',route=>{
   if(route.request().method()==='POST'){
    const body=route.request().postDataJSON()
    const {op,id,selected,note}=body
    assert.equal(op,'select')
    assert(!body.reviewer)
    const set=new Set(picks[id]||[])
    notes[id]??={}
    chosen[id]??={}
    if(selected){
     set.add(me)
     if(note!=null)notes[id][me]=note
     chosen[id][me]??=Date.now()
    }else{set.delete(me);delete notes[id][me]}
    picks[id]=[...set]
   }
   return route.fulfill({json:{...state,works,x:{...state.x,rows:[x]},account:me,me,scripts:{},selections:{names,picks,notes,chosen}}})
  })
  await p.goto(origin+'/#choices')
  await p.locator('.members').waitFor()
  assert.equal(await p.locator('.members button').count(),5)
  assert.equal(await p.locator('#results article').count(),me==='review_a'?0:1)
  await p.goto(origin+'/#video-'+id)
  const dialog=p.locator('dialog[open]')
  await dialog.locator('.pickcta').waitFor()
  assert.equal(await dialog.locator('.pickcta').innerText(),'加入我的选中库')
  if(me==='review_b')await p.screenshot({path:'data/picknotes/pick-mobile.png'})
  await dialog.locator('textarea').fill('想拍'+name+'的版本 <em>测试</em>')
  await dialog.locator('.pickcta').click()
  await dialog.locator('.pickstate').waitFor()
  assert.equal(await dialog.locator('.pickteam em').count(),0)
  assert((await dialog.locator('.pickteam').innerText()).includes('想拍'+name))
  await dialog.locator('textarea').fill(name+'认为开头适合做对比')
  await dialog.locator('.pickcta').click()
  await dialog.locator('.pickteam').getByText(name+'认为开头适合做对比').waitFor()
  assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1))
  if(me==='review_d')await p.screenshot({path:'data/picknotes/pick-desktop.png'})
  await p.keyboard.press('Escape')
  await p.goto(origin+'/#choices')
  await p.locator('.members [data-id="'+me+'"]').click()
  const row=p.locator('.record')
  assert.equal(await row.count(),1)
  assert((await row.locator('.face').allTextContents()).includes(name))
  assert.equal(await row.locator('.quick').getAttribute('aria-pressed'),'true')
  await row.locator('.face').filter({hasText:name}).hover()
  assert((await row.locator('.face-tip:visible').innerText()).includes(name+'认为开头适合做对比'))
  await p.keyboard.press('Escape')
  assert.equal(await row.locator('.face-tip:visible').count(),0)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 }
 const p=first
 await p.goto(origin+'/#x-'+x.id.slice(2))
 await p.locator('dialog .pickcta').waitFor()
 assert.equal(await p.locator('dialog .xzh').count(),2)
 await p.locator('dialog .pickcta').click()
 await p.locator('dialog .pickstate').waitFor()
 await p.keyboard.press('Escape')
 await p.goto(origin+'/#choices')
 await p.locator('.xrow').waitFor()
 assert.equal(await p.locator('#results article').count(),2)
 assert.equal(await p.locator('.record .face').count(),4)
 assert.equal(await p.locator('.xrow .xzh').textContent(),'（'+x.titleZh+'）')
 await p.screenshot({path:'data/picknotes/choices.png'})
 await p.locator('.members [data-id=review_b]').click()
 assert.equal(await p.locator('#results article').count(),1)
 await p.locator('.members button').first().click()
 await p.locator('#term').fill('开头适合')
 assert.equal(await p.locator('#results article').count(),1)
 await p.locator('#term').fill('')
 await p.locator('.xrow .quick.chosen').click()
 await p.locator('.xrow').waitFor({state:'detached'})
 assert.equal(await p.locator('#results article').count(),1)
 p.once('dialog',d=>d.accept())
 await p.locator('.record button.quick').click()
 await p.locator('.record .team-count').filter({hasText:'3 人选中'}).waitFor()
 assert.deepEqual(picks[id],['review_b','review_c','review_d'])
 assert.deepEqual(errors,[])
 console.log('Four filters, selected-only, Douyin/X, notes, edit, search, clearing and responsive dialogs passed')
}finally{await br.close()}
