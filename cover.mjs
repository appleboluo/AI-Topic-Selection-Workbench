import {translateX} from './xtranslate.mjs'
import {readChrome} from './sources.mjs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const exec=promisify(execFile)
export const videoId=id=>typeof id==='string'&&/^\d{18,20}$/.test(id)
export function coverURL(s){
 try{
  const url=new URL(s)
  return url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&/^[a-z0-9-]+\.(douyinpic\.com|byteimg\.com)$/.test(url.hostname)&&!url.pathname.includes('avatar')
 }catch{return false}
}
export function xImage(s){
 return typeof s==='string'&&/^https:\/\/pbs\.twimg\.com\/(?:media|amplify_video_thumb|ext_tw_video_thumb|tweet_video_thumb|card_img)\/[\w./-]+(?:\?[\w&=.-]+)?$/.test(s)&&!s.includes('..')
}
export async function originalCover(id,title,media){
 if(!videoId(id))throw Error('作品 ID 无效')
 const url=media||(await readChrome('cover',id,title||'')).url
 if(media?!xImage(url):!coverURL(url))throw Error('未读取到对应原作封面')
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{Referer:media?'https://x.com/':'https://www.douyin.com/'}})
 if(!res.ok||!/^image\/(jpeg|png|webp|avif)/i.test(res.headers.get('content-type')))throw Error('封面响应异常')
 const chunks=[]
 let size=0
 for await(const part of res.body){
  size+=part.length
  if(size>8*1024*1024)throw Error('封面大小异常')
  chunks.push(part)
 }
 if(!size)throw Error('空封面')
 return Buffer.concat(chunks)
}

export async function jpegCover(id,title,media){
 const src=await originalCover(id,title,media)
 const tmp=await mkdtemp(join(tmpdir(),'desk-cover-'))
 try{
  await writeFile(join(tmp,'cover'),src,{mode:0o600})
  await exec('/usr/bin/sips',['-s','format','jpeg','--resampleHeightWidthMax','960',join(tmp,'cover'),'--out',join(tmp,'cover.jpg')],{timeout:9000})
  const jpg=await readFile(join(tmp,'cover.jpg'))
  if(jpg.length>1024*1024||jpg[0]!==255||jpg[1]!==216)throw Error('封面格式异常')
  return jpg
 }finally{await rm(tmp,{recursive:true,force:true})}
}

export async function uploadCover(id,jpg){
 if(!videoId(id)||jpg.length>1048576||jpg[0]!==255||jpg[1]!==216)throw Error('无效的原作封面')
 const {stdout}=await new Promise((resolve,reject)=>{
  const child=execFile('/usr/bin/osascript',['-l','JavaScript','chrome.jxa','cardCover',id],{timeout:48000},(error,stdout)=>error?reject(Error('上传程序未完成')):resolve({stdout}))
  child.stdin.on('error',()=>{})
  child.stdin.end(jpg)
 })
 const {key,error}=JSON.parse(stdout)
 if(!/^img_[\w-]{8,180}$/.test(key||''))throw Error(error||'未取得图片标识')
 return key
}


// Retain the result until the authenticated sync acknowledges it.
export function coverQueue(onResult,collect=jpegCover,upload=uploadCover,translate=translateX){
 let running=false,ready
 return {
  result:()=>ready,
  async observe(job,state,acknowledged){
   const id=job?.video??job
   const source=job?.source
   if(acknowledged&&acknowledged===ready)ready=undefined
   const x=typeof id==='string'&&id.startsWith('x:')
   const num=x?id.slice(2):id
   if(!videoId(num)||running||ready||state.paused||(x&&state.x?.paused))return
   const work=(x?state.x?.rows||[]:state.works).find(w=>w.id===id)
   if(!work)return
   const measured=state.round?.previous?.[id]&&work.head?.source==='详情'&&work.head.at>=state.round.slot&&work.head.at<=state.round.done
   if(!x&&!measured&&!state.pushPool?.some(row=>row.id===id))return
   const needsText=x&&typeof source==='string'&&source.length>0
   const needsCover=!x||xImage(work.media)
   if(!needsText&&!needsCover)return
   running=true
   async function image(){
    if(!needsCover)return ''
    const title=work.title.split('#')[0].trim().slice(0,38)
    return upload(num,await collect(num,title,x?work.media:undefined))
   }
   async function chinese(){
    if(!needsText)return ''
    for(let n=0;n<2;n++){
     try{return await translate(source)}catch{}
    }
    return ''
   }
   try{
    const [key,zh]=await Promise.all([image().catch(()=>''),chinese()])
    ready={video:id,key,...(needsText?{zh}:{})}
   }finally{running=false}
   onResult((!needsCover||!!ready.key)&&(!needsText||!!ready.zh),needsText?{image:needsCover?!!ready.key:null,translated:!!ready.zh}:null)
  }
 }
}
