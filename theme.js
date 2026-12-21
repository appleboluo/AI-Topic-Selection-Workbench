// Apply the saved preference before painting any page, including login.
;(() => {
 const key='topicdesk.appearance'
 const root=document.documentElement
 const system=matchMedia('(prefers-color-scheme: dark)')
 const read=()=>{
  try{return localStorage.getItem(key)}catch{return null}
 }
 let mode, timer
 function apply(value){
  mode=['dark','light','night'].includes(value)?value:'system'
  const date=new Date(),hour=date.getHours()
  const dark=mode==='system'?system.matches:mode==='night'?hour>=19||hour<7:mode==='dark'
  root.dataset.theme=dark?'dark':'light'
  const control=document.getElementById('appearance')
  if(control)control.value=mode
  clearTimeout(timer)
  if(mode==='night'){
   const next=new Date(date)
   next.setHours(hour<7?7:hour<19?19:31,0,0,0)
   timer=setTimeout(()=>apply(mode),next-date+50)
  }
 }
 apply(read())
 system.addEventListener('change',()=>apply(mode))
 addEventListener('storage',e=>{if(!e.key||e.key===key)apply(read())})
 addEventListener('pageshow',()=>apply(mode))
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)apply(mode)})
 document.addEventListener('DOMContentLoaded',()=>{
  const control=document.getElementById('appearance')
  if(!control)return
  control.value=mode
  control.addEventListener('change',()=>{
   apply(control.value)
   try{localStorage.setItem(key,mode)}catch{}
  })
 })
})()
