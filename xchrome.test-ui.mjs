// Run only against in-memory HTML. No login or requests to X.
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const script=readFileSync('chrome.jxa','utf8')
const parser=script.slice(script.indexOf('function xPosts('),script.indexOf('function run(argv)'))
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage()
 await page.route('**/*',r=>r.abort())
 const id='2133802779818988002', path='/demo/status/'+id
 const read=async(html,job={})=>{
  await page.setContent('<base href="https://x.com/">'+html)
  return page.evaluate('('+parser+')('+JSON.stringify(job)+')')
 }
 const profile='<a href="/demo">Demo</a>'
 const counts='<div role="group" aria-label="104条回复，522次转发，4226个赞，6971次收藏"></div>'
 const card='<article>'+profile+'<a id="item-time" href="'+path+'">3小时</a><span id="item-text">AI demo</span><article><a href="/other/status/2133802779818988003">quote</a></article>'+counts+'</article>'
 const rows=await read('<article>'+profile+'广告'+counts+'</article>'+card)
 assert.equal(rows.length,1)
 assert.equal(rows[0].text,'AI demo')
 assert.equal(rows[0].id,id)
 assert.match(rows[0].metrics,/6971次收藏/)
 const legacy=await read('<article><div data-testid="User-Name">'+profile+'<a href="'+path+'"><time datetime="2026-12-18T00:00:00Z">3h</time></a></div><div data-testid="tweetText">Old</div>'+counts+'</article>')
 assert.equal(legacy[0].text,'Old')
 assert.equal(legacy[0].at,'2026-12-18T00:00:00Z')
 assert.equal(await read(card,{id:'2133802779818988003'}),false)
 assert.match((await read('Rate limit exceeded'+card)).error,/限流/)
 console.log('Current and legacy post layouts, ad, quoted ID, and limit checks passed')
}finally{await browser.close()}
