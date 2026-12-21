import {get,run} from './store.mjs'
import {xSnapshot} from './x.mjs'
import {translateX} from './xtranslate.mjs'

export function englishText(value){
 const s=(value||'').replace(/https?:\/\/\s*\S+|www\.\S+|@\w+/gi,' ').replace(/\s+/g,' ').replace(/(?:Take a look|Check it out here|About the model)\s*:\s*$/i,'').trim()
 return !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(s)&&/[a-z]{2}/i.test(s)?s:''
}
const fields=[['title','titleZh'],['text','textZh']]
export async function translateLibrary(translate=translateX,stop=()=>false){
 let done=0,failed=0
 const {rows}=xSnapshot()
 for(const [field,zh] of fields)for(const w of rows){
  if(w[zh])continue
  const source=englishText(w[field])
  if(!source)continue
  if(stop())return {done,failed}
  try{
   const result=field==='text'&&source===englishText(w.title)&&w.titleZh?w.titleZh:await translate(source)
   // A detail refresh may have replaced the text or counters during inference.
   const latest=JSON.parse(get('SELECT body FROM xposts WHERE id=?',w.id)?.body||'null')
   if(!latest||latest[field]!==w[field]||latest[zh])continue
   w[zh]=latest[zh]=result.replace(/^（(.*)）$/,'$1')
   run('UPDATE xposts SET body=? WHERE id=?',JSON.stringify(latest),w.id)
   done++
  }catch{failed++}
 }
 return {done,failed}
}
export function startTranslations(paused){
 async function next(){
  let delay=60000
  try{
   if(!paused()){
    const {failed}=await translateLibrary(translateX,paused)
    if(failed)delay=300000
   }
  }catch{delay=300000}
  setTimeout(next,delay)
 }
 next()
}
