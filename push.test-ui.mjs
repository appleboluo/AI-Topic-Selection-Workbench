import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const origin='http://127.0.0.1:17836'
const browser=await chromium.launch({channel:'chrome'})
try{
 const state=await (await fetch(origin+'/api')).json()
 const options=JSON.parse(execFileSync('python3',['-B','-c','import push,json;print(json.dumps(push.DEFAULTS))']))
 state.push={configured:false,active:false,options}
 const p=await browser.newPage({viewport:{width:390,height:844}})
 p.setDefaultTimeout(4000)
 const w=state.works.find(w=>w.id.length===19)
 w.head={...w.head,source:'详情',plays:'',shares:'0',comments:'141'}
 const ops=[]
 await p.route('**/app.js',route=>route.fulfill({path:'app.js',contentType:'text/javascript'}))
 await p.route('**/api',route=>{
   if(route.request().method()==='POST'){
    const payload=route.request().postDataJSON()
    ops.push(payload)
    if(payload.action==='save')state.push={configured:true,active:payload.active,options:payload.options}
   }
   return route.fulfill({json:state})
 })
 await p.goto(origin+'/#today')
 await p.locator('.pick.selected').waitFor()
 for(const width of [390,1280]){
   await p.setViewportSize({width,height:844})
   const labels=await p.locator('#focus .metrics small').allTextContents()
   assert.deepEqual(labels,['播放','点赞','收藏'])
   const summary=await p.locator('.pick.selected').innerText()
   for(const label of labels)assert(summary.includes(label))
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
 }
 await p.setViewportSize({width:390,height:844})
 await p.goto(origin+'/#push')
 await p.locator('#push-form').waitFor()
 assert.match(await p.locator('dialog').innerText(),/新帖起量与高速增长/)
 const rates=JSON.parse(execFileSync('python3',['-B','-c','import push,json;print(json.dumps(push.X_RATES))']))
 const displayed=await p.locator('dialog tbody tr').evaluateAll(rows=>rows.map(r=>[...r.cells].slice(1).map(c=>Number(c.textContent.replaceAll(',','')))))
 assert.deepEqual(displayed,rates.map(r=>r.slice(1)))
 assert(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth+1))
 await p.locator('[name=hook]').fill('mock-url')
 await p.getByText('保存并暂停',{exact:true}).click()
 await p.getByText('发送测试消息',{exact:true}).click()
 assert.deepEqual(ops,[{op:'push',action:'save',hook:'mock-url',active:false,options}])
 await p.getByText('确认发送',{exact:true}).click()
 await p.locator('dialog').waitFor({state:'hidden'})
 assert.deepEqual(ops[1],{op:'push',action:'test'})
 await p.goto(origin+'/#video-'+w.id)
 await p.locator('dialog .metrics').waitFor()
 const counts=await p.locator('dialog .metrics b').allTextContents()
 assert.equal(counts[0],'未公开')
 assert.equal(counts[2],'0')
 assert.equal(counts[4],'141')
 assert.equal(await p.locator('dialog .link').first().getAttribute('href'),'https://www.douyin.com/video/'+w.id)
 console.log('mock only: mobile, save, test confirmation, deep link passed')
}finally{await browser.close()}
