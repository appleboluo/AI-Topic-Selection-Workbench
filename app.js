import {workTimes} from './signals.js'
import * as lens from './insights.js'
import {chartBox,fetchChart} from './charts.js'
import {channelRows,lowFanHit,rankHours,shortlist,tiers,countValue,freshRate as measured} from './quality.js'
let visible
const accepted=w=>visible.works.has(w.id)
const evidence=reasons=>reasons?'<span class="basis">入选依据 · '+esc(reasons.join(' / '))+'</span>':''
function rules(){
 show('<h2>爆款筛选规则</h2><p class="sub">按发布至今的时长匹配最低点赞数。每档包含上限，超过后进入下一档。采集保留半年，仅展示近 30 天、发布时间已核实的作品。</p>'+
 '<div class="thresholds">'+tiers.map(([,min,label])=>'<div>'+label+'<b>'+min.toLocaleString('en-US')+' 赞</b></div>').join('')+'</div>'+
 '<h3>点赞未达标时，满足任一条件也可入选</h3><ul class="exceptions"><li>近 3 天新作实测每小时新增超过 300 赞。两次详情采集相隔 5 分钟至 18 小时，最近一次在 2 小时内，且点赞数精确。</li><li>收藏超过 100，且收藏数除以点赞数超过 20%。</li><li>抖音指数明确标为「低粉爆款」。其他列表需匹配同一作品。平台标签与「AI 低粉爆款」分开判断。</li></ul>'+
 '<p class="sub">AI 低粉爆款仅看近 30 天标题命中 AI 应用、至少 1 万赞、记录粉丝低于 5,000 的抖音作品，低于 3,000 粉标为超级低粉。后台按最新数据和时间重新判断。页面按抖音展示精度计算，手动保存、追踪和勾选记录保留。</p>')
}
const remote=location.hostname==='yuntu.example.org'
const $=id=>document.getElementById(id)
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const time=n=>n?new Date(n+28800000).toISOString().slice(5,16).replace('T',' '):'等待启动'
const value=s=>countValue(s)??0
const pages=['爆款精选','抖音','热点雷达','抖音指数','增长追踪','原片拆解','我的选题','更新记录','大家怎么选','X · 选题库','B站搜索','大家在看什么']
const douyinTabs=[
 {id:1,label:'爆款作品',hash:'#works'},
 {id:2,label:pages[2],hash:'#trends'},
 {id:3,label:pages[3],hash:'#index'}
]
const douyinTab=id=>douyinTabs.find(tab=>tab.id===id)
let workFilters
const paths=['M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z','M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0','M12 12L20 4 M21 11a9 9 0 1 1-8-8 M17 12a5 5 0 1 1-5-5','M4 20V9m7 11V4m7 16v-7','M3 18l7-8 4 4 7-9m-6 0h6v6','M3 5h18v14H3z M10 9l5 3-5 3z','M5 4h14v17l-7-4-7 4z','M3 12a9 9 0 1 0 2-6L3 9m0-5v5h5m4-2v6l4 2','M20 10A8 8 0 1 0 19 17M20 4v6h-6']
paths.push('M4 4h4l12 16h-4z M4 20l6-7 M14 11l6-7')
paths.push('M9 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8M2 20a7 6 0 0 1 12-4M17 5a4 4 0 0 1 0 7m-2 6 2 2 5-6')
paths[1]='M12 22c-5 0-8-3.4-8-7.6C4 10 7 8 8 7c-.3 2.1.3 3.3 1.4 4C9 7 13 5 13 2c4 3 7 7 7 12.4C20 19 16.5 22 12 22ZM12 22c-2 0-3.5-1.6-3.5-3.5 0-2 2-3 3.7-5 0 2 3.3 3 3.3 5S14 22 12 22Z'
paths.push('M5 3h14v18H5zM9 8h6M9 12h6M9 16h3','M14 4H5v17l7-4 7 4V11m0-9v6m-3-3h6','M10 18a8 8 0 1 1 0-16 8 8 0 1 1 0 16m6-2 6 6')
const biliIcon=paths.push('M7 3l3 4m7-4-3 4M5 7h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2M8 12v3m8-3v3')-1
const douyinIcon=paths.push('M10 3h4c0 3.4 2.3 5.5 6 5.8v3.8a10 10 0 0 1-6-2v5.6a5.5 5.5 0 1 1-6.3-5.5v3.9a1.9 1.9 0 1 0 2.3 1.8z')-1
const watchIcon=paths.push('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0')-1
const studioIcon=paths.push('M3 4h18v16H3z M7 15l4-4 3 3 4-6 M14 8h4v4')-1
async function openStudio(){
 if(!data.studioRole||$('studioLoading'))return
 const layer=document.createElement('dialog')
 layer.id='studioLoading'
 layer.setAttribute('aria-label','正在切换到创作复盘')
 layer.innerHTML='<div role="status">'+icon(studioIcon)+'<strong>正在打开创作复盘</strong><span></span></div>'
 document.body.append(layer)
 const controller=new AbortController()
 const timeout=setTimeout(()=>controller.abort(),12000)
 layer.oncancel=()=>controller.abort()
 layer.showModal()
 try{
  const [res]=await Promise.all([fetch('/studio/access',{cache:'no-store',signal:controller.signal}),
   new Promise(resolve=>setTimeout(resolve,matchMedia('(prefers-reduced-motion: reduce)').matches?0:400))])
  if(res.status===401||res.status===403){location.reload();return}
  if(!res.ok)throw Error()
  const access=await res.json()
  if(access.account!==data.account||!access.role){location.reload();return}
  sessionStorage.setItem('studio.return',location.hash)
  if(!controller.signal.aborted)location.assign('/studio/')
 }catch{
  if(layer.open)message('创作复盘暂时不可用，请稍后重试')
  layer.remove()
 }finally{clearTimeout(timeout)}
}
const plusIcon=paths.push('M5 12h14M12 5v14')-1
const checkIcon=paths.push('M4 12l5 5L20 6')-1
const icon=i=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[i]+'"/></svg>'
let data,page=0,kind='',term='',order='最新入库',toastHandle
const modal=$('modal'),sheet=$('sheet'),content=$('content')
// Use native light dismissal, including its protection against drags across the edge.
modal.setAttribute('closedby','any')
if(!('closedBy' in modal)){
 let beganOutside=false
 const outside=e=>{
  const r=modal.getBoundingClientRect()
  return e.target===modal&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)
 }
 modal.addEventListener('pointerdown',e=>{beganOutside=e.isPrimary&&e.button===0&&outside(e)})
 modal.addEventListener('click',e=>{
  if(beganOutside&&outside(e))modal.close()
  beganOutside=false
 })
}
const button=(op,text,id='',cls='')=>'<button class="'+cls+'" data-op="'+op+'" data-id="'+esc(id)+'">'+text+'</button>'
const link=(url,text,cls='link')=>'<a href="'+esc(url)+'" class="'+cls+'" target="_blank" rel="noopener noreferrer">'+text+' ↗</a>'
const heading=(desc,action='')=>'<div class="heading"><div><h1>'+pages[page]+'</h1>'+(desc?'<div class="sub">'+desc+'</div>':'')+'</div>'+action+'</div>'
function douyinView(desc,action,body){
 const tabs=douyinTabs.map(({id,label})=>'<button type="button" role="tab" id="dy-tab-'+id+'" aria-controls="dy-panel" aria-selected="'+(id===page)+'" tabindex="'+(id===page?0:-1)+'" data-op="dy-tab" data-id="'+id+'">'+icon(id)+label+'</button>').join('')
 return '<div class="heading dy-heading"><h1>抖音</h1><div class="dy-tabs" role="tablist" aria-label="抖音选题库">'+tabs+'</div>'+action+(desc?'<div class="sub">'+desc+'</div>':'')+'</div>'+
 '<div id="dy-panel" role="tabpanel" aria-labelledby="dy-tab-'+page+'">'+body+'</div>'
}
const lowKind='AI 低粉爆款'
let fanLimit=5000,fanHits=new Map()
const fanMode=()=>page===1&&kind===lowKind
function fanBadge(w){
 const hit=fanHits.get(w.id)
 if(!hit)return ''
 const {fans,ratio,proof,topic}=hit
 return '<span class="fan-hit" title="标题线索 · '+esc(proof)+'"><b>'+(fans<3000?'超级低粉':'低粉爆款')+'</b> '+fans.toLocaleString('en-US')+' 粉'+(ratio?' · 赞粉比约 '+Number(ratio.toFixed(1))+' 倍':'')+' · '+topic+'</span>'
}
const worksHash=source=>source===lowKind?'#lowfans':source==='自有作品'?'#own':source==='本轮 AI 搜索'?'#search':'#works'
function switchDouyin(id){
 if(page!==id){
  const hash=id===1?worksHash(workFilters?.kind):douyinTab(id).hash
  history.pushState(null,'',hash)
  navigate()
 }
 $('dy-tab-'+id).focus({preventScroll:true})
 window.scrollTo(0,0)
}
content.addEventListener('keydown',e=>{
 if(!e.target.closest('.dy-tabs')||e.metaKey||e.ctrlKey||e.altKey)return
 const i=douyinTabs.findIndex(t=>t.id===page),n=douyinTabs.length
 const idx={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key]
 if(idx==null)return
 e.preventDefault()
 switchDouyin(douyinTabs[idx].id)
})
function message(text){
 if(modal.open){$('feedback').className='error';$('feedback').textContent=text;return}
 $('toast').hidden=false;$('toast').textContent=text;clearTimeout(toastHandle);toastHandle=setTimeout(()=>$('toast').hidden=true,3600)
}
function show(html){sheet.innerHTML=html+'<div class="error" role="status" id="feedback"></div>';if(!modal.open)modal.showModal();modal.scrollTop=0;fetchChart(sheet.querySelector('.trajectory'))}
const work=id=>(String(id).startsWith('b:')?biliRows():String(id).startsWith('x:')?xRows():data.works).find(w=>w.id===id)
const title=w=>isBili(w)?w.title:w.title.split('#')[0].trim().slice(0,60)||w.title.slice(0,58)
const tag=s=>'<span class="tag">'+esc(s)+'</span>'
const orig=(w,label='看原作')=>data.demo?'':isBili(w)?link('https://www.bilibili.com/video/'+w.id.slice(2)+'/','看 B 站原作'):w.id.startsWith('topic:')?link('https://www.douyin.com/search/'+encodeURIComponent(w.title),'查看话题'):link('https://www.douyin.com/video/'+w.id,label)
const breakdown=w=>w.chapter&&w.chapter!=='h'?link('/review#'+w.chapter,'原片拆解','button'):''
const edit=w=>button('edit',w.status?'编辑选题':'加入我的选题',w.id)
const track=w=>w.id.startsWith('topic:')?'':button('watch',w.watch?'取消追踪':'追踪增长',w.id)
const delta=n=>Number.isFinite(n)?'<span class="'+(n>0?'positive':'')+'">'+(n>0?'+':'')+n+'</span>':'—'
function count(w,k){
 const available=w.head[k]
 if(isBili(w))return xNum(available)
 if(available!=null&&available!=='')return esc(available)
 const checked=['详情','历史批次'].includes(w.head.source)
 const absent=checked?(k==='plays'?'未公开':'未展示'):w.attempt?'待重试':'补采中'
 return '<span class="missing">'+absent+'</span>'
}
const fieldsForVideo=[['plays','播放'],['likes','点赞'],['shares','分享'],['saves','收藏'],['comments','评论']]
function stats(w){
 if(w.id.startsWith('topic:'))return ''
 return '<div class="counts">'+['likes','saves','plays'].map((k,i)=>'<div><small>'+['点赞','收藏','播放'][i]+'</small><b>'+count(w,k)+'</b></div>').join('')+'</div>'
}
const metrics=w=>'<div class="metrics'+(isBili(w)?' bmetrics':'')+'">'+(isBili(w)?biliFields:fieldsForVideo).map(([key,label])=>'<div><small>'+label+'</small><b>'+count(w,key)+'</b></div>').join('')+'</div>'
const picked=w=>data.selections?.picks[w.id]||[]
const chosenAt=(w,id)=>data.selections?.chosen?.[w.id]?.[id]||0
function chosenStamp(w,id,short=false){
 const at=chosenAt(w,id)
 if(!at)return '<small class="chosen-at missing">'+(short?'时间未记录':'选中时间未记录')+'</small>'
 const full=dateTime(at)
 return '<time class="chosen-at" title="'+full+' 选中 · UTC+8" datetime="'+new Date(at).toISOString()+'">'+(short&&full.slice(0,4)===dateTime(now).slice(0,4)?time(at):full)+' 选中</time>'
}
function choices(w){
 if(!data.selections)return ''
 const list=picked(w)
 const names=Object.entries(data.selections.names).map(([id,name])=>{
 const on=list.includes(id)
 if(id!==data.me&&page===6&&!on)return ''
 const label='<span aria-hidden="true">'+(on?'✓':'')+'</span>'+esc(name)+(on?chosenStamp(w,id,true):'')
 const style='person'+(on?' chosen':'')
 if(id===data.me)return '<button type="button" class="'+style+'" data-op="select" data-id="'+esc(w.id)+'" aria-pressed="'+on+'" aria-label="'+esc(name+(on?'，'+(chosenAt(w,id)?dateTime(chosenAt(w,id))+' 选中':'选中时间未记录'):'')+'，'+title(w))+'">'+label+'<small>我</small></button>'
 return '<span class="'+style+'">'+label+'</span>'
 }).join('')
 return '<div class="choices" role="group" aria-label="大家怎么选"><strong>'+list.length+' 人选中</strong>'+names+'</div>'
}
const choiceNotes=w=>data.selections?.notes?.[w.id]||{}
const draftNotes=new Map()
function whoPicked(w){
 const members=picked(w),notes=choiceNotes(w)
 const rows=[...members].sort((a,b)=>chosenAt(w,b)-chosenAt(w,a)).map(id=>{
  const name=esc(data.selections.names[id]||'成员')
  return '<div class="membernote"><strong>'+name+'</strong>'+chosenStamp(w,id)+(notes[id]?'<span>'+esc(notes[id])+'</span>':'<small>未留言</small>')+'</div>'
 }).join('')
 return '<h3>大家怎么选 <small>'+members.length+' 人选中</small></h3>'+(rows||'<p class="muted">还没有人选中这条内容</p>')
}
function choiceDetail(w){
 if(!data.selections)return ''
 const mine=picked(w).includes(data.me),note=choiceNotes(w)[data.me]||''
 const draft=draftNotes.get(w.id)??note
 const control=mine?'<div class="pickstate"><strong>✓ 已加入我的选中库</strong>'+button('select','取消选中',w.id,'link')+'</div>':''
 const form=data.me?'<div class="pickform">'+control+
 '<label><span>我的留言 <small>选填 · 团队可见</small></span><textarea rows="2" maxlength="500" aria-label="我的留言" placeholder="写下你想拍的角度…">'+esc(draft)+'</textarea></label>'+
 '<button class="primary pickcta" data-op="pickSave" data-id="'+esc(w.id)+'" '+(mine&&draft.trim()===note?'disabled':'')+'>'+icon(12)+(mine?'保存留言':'加入我的选中库')+'</button></div>':link('https://yuntu.example.org/#'+(isBili(w)?'bili-'+w.id.slice(2):w.id.startsWith('x:')?'x-'+w.id.slice(2):'video-'+w.id),'登录后加入我的选中库')
 return '<section class="pickbox" data-work="'+esc(w.id)+'" aria-label="选中与留言">'+form+'<div class="pickteam">'+whoPicked(w)+'</div></section>'
}
function translation(t){
 return t?'<p class="xzh">（'+esc(t)+'）</p>':''
}

const xBoards=['大佬言论','深度访谈','科研突破','民间 AI 实验']
function xPolicy(){return '<h3>飞书 · 爆款精选</h3><p class="sub">抖音、X、B站仅对近 30 天发布的作品合并排名，历史榜单仅发一次汇总，之后只推送首次进入顶级榜的作品。增速参与第二轮排名，同一作品不会重复提醒。</p>'}
const xRows=()=>data.x?.rows||[]
const xLink=w=>data.demo?'':link('https://x.com/'+encodeURIComponent(w.handle)+'/status/'+w.id.slice(2),'看 X 原帖')
const xFields=[['views','浏览'],['likes','点赞'],['saves','收藏'],['shares','转帖'],['comments','回复']]
const xNum=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'未展示'
const xMet=w=>'<div class="metrics xcounts">'+xFields.map(([k,l])=>'<div><small>'+l+'</small><b>'+xNum(w.head[k])+'</b></div>').join('')+'</div>'
const xKeys={'点赞增速':'likes','浏览增速':'views','收藏增速':'saves'}
const xSample=(w,k)=>{const v=w.speed?.[k];return within(w.publishedAt,24)&&v&&within(v.to,18)?v:null}
const xFast=w=>['likes','views','saves'].some(k=>xSample(w,k)?.rate>0)
function xGrowth(w,detail=false){
 if(!within(w.publishedAt,24))return ''
 const vals=xFields.slice(0,3).map(([key,label])=>{
  const m=xSample(w,key)
  if(!m)return '<span>'+label+' —</span>'
  const span=((m.to-m.from)/60000).toFixed(1)
  const change=n=>(n>0?'+':'')+xNum(n)
  return '<span>'+label+' <b class="'+(m.rate>0?'positive':'')+'">'+change(m.rate)+'</b>'+(detail?' · '+time(m.from)+' 至 '+time(m.to)+'，'+span+' 分钟实增 '+change(m.delta):'')+'</span>'
 })
 if(!xFields.slice(0,3).some(([k])=>xSample(w,k)))return '<div class="muted xwait">等待复测 · 两次有效采样后显示增速</div>'
 return '<div class="xrate'+(detail?' expanded':'')+'"><strong>每小时</strong>'+vals.join('')+'</div>'
}
const xTime=w=>'<div class="muted">采集于 '+time(w.head.at)+(w.head.viewAt&&w.head.viewAt!==w.head.at?' · 浏览量记录于 '+time(w.head.viewAt):'')+'</div>'
const xAuthor=w=>tag(w.board)+' <span class="muted">'+esc(w.author)+' · @'+esc(w.handle)+'</span>'
// Shared reading layout for the daily picks, Douyin and X feeds.
const isPost=w=>w.id.startsWith('x:')
const shortNumber=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:1}):'—'
const increase=n=>(n>0?'+':'')+shortNumber(n)
const teamCount=()=>Object.values(data.selections?.picks||{}).filter(ids=>ids.length).length
function overview(){
 const x=page===9
 const all=x?xRows().filter(w=>within(w.publishedAt,half)):data.works.filter(accepted)
 const fresh=all.filter(w=>within(w.publishedAt,24))
 const growing=fresh.filter(x?xFast:isRising)
 const selected=(x?xRows():data.works).filter(w=>picked(w).length)
 const mine=selected.filter(w=>picked(w).includes(data.me))
 const metrics=[
  [x?'X 选题':'抖音爆款',all.length,x?'近半年':'近 30 天'],
  ['近 24 小时发布',fresh.length,all.length?Math.round(100*fresh.length/all.length)+'%':''],
  [x?'新帖增长中':'新作赞藏同涨',growing.length,'近 24 小时'],
  ['团队已选',selected.length,data.me?'我选了 '+mine.length+' 条':x?'X':'抖音']
 ]
 return '<section class="overview" aria-label="当前平台概览">'+metrics.map(([label,n,note],i)=>
  '<div><span>'+label+'</span><small class="'+(i===2&&n?'positive':'')+'">'+note+'</small><b>'+shortNumber(n)+'</b></div>').join('')+'</section>'
}
function quickPick(w){
 if(!data.me)return ''
 const has=picked(w).includes(data.me)
 return '<button type="button" data-op="select" data-id="'+esc(w.id)+'" class="person quick'+(has?' chosen':'')+'" aria-pressed="'+has+'">'+icon(has?checkIcon:plusIcon)+(has?'已选中':'选中')+'</button>'
}
function topicSignal(w){
 if(isPost(w)){
  for(const [k,label] of xFields.slice(0,3)){
   const m=xSample(w,k)
   if(m?.rate>0)return '<span class="signal">'+label+' '+increase(m.rate)+'/h</span>'
  }
 }else{
  const v=rate(w,'likesPerHour')
  if(v>0)return '<span class="signal">赞 '+increase(v)+'/h'+(rate(w,'savesPerHour')>0?' · 藏 '+increase(rate(w,'savesPerHour'))+'/h':'')+'</span>'
  const saves=value(w.head.saves),likes=value(w.head.likes)
  if(likes&&saves>100&&saves/likes>.2)return '<span class="signal">藏赞比 '+(100*saves/likes).toFixed(1)+'%</span>'
 }
 return ''
}
function metricValue(w,key){
 const raw=w.head[key]
 return isPost(w)?xNum(raw):/^\d+$/.test(raw)?shortNumber(Number(raw)):count(w,key)
}
function cardNumbers(w){
 const x=isPost(w)
 const list=page===0&&!x?fieldsForVideo:isBili(w)?biliFields.slice(0,5):x?xFields:[['likes','点赞'],['saves','收藏'],['plays','播放'],['comments','评论'],['shares','分享']]
 return '<div class="numbers">'+list.map(([key,label])=>{
  return '<span>'+label+' <b>'+metricValue(w,key)+(key==='views'&&w.head.viewAt&&w.head.viewAt!==w.head.at?'（'+time(w.head.viewAt)+'）':'')+'</b></span>'
 }).join('')+'</div>'
}
function pickedBy(w,mode="inspector"){
 const compact=mode==='card'
 if(!data.selections)return ''
 const members=[...picked(w)].sort((a,b)=>chosenAt(w,b)-chosenAt(w,a))
 if(compact&&!members.length)return ''
 const open='data-op="'+(isPost(w)?'xdetail':'detail')+'" data-id="'+esc(w.id)+'"'
 const names=members.map((id,i)=>{
  const at=chosenAt(w,id)
  const {label,face,text}=lens.memberFace(id)
  const when=at?dateTime(at)+' 选中':'选中时间未记录'
  if(compact)return '<span '+face+' title="'+label+' · '+when+'">'+text+'</span>'
  const note=choiceNotes(w)[id]
  const tip='pick-tip-'+esc(w.id)+'-'+i
  return '<span class="face-entry"><button type="button" '+face+' '+open+' aria-label="'+label+'" aria-describedby="'+tip+'">'+text+'</button>'+
   '<span class="face-tip" role="tooltip" id="'+tip+'"><span class="tip-head"><b>'+label+'</b><span>'+when+'</span></span>'+
   (note?'<span class="tip-note">'+esc(note)+'</span>':'<span class="muted">未留言</span>')+'</span></span>'
 }).join('')
 if(compact)return '<button type="button" class="faces" '+open+' aria-label="谁选了 · '+members.map(id=>esc(data.selections.names[id]||'成员')).join('、')+'，查看详情">'+names+'</button>'
 const group=names?'<span class="faces">'+names+'</span>':'<span class="unpicked">暂无人选中</span>'
 if(mode==='team')return group
 return '<div class="voters">'+icon(10)+'<span>谁选了</span>'+group+'</div>'
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||modal.open)return
 const entry=content.querySelector('.face-entry:hover')||content.querySelector('.face-entry:focus-within')
 if(!entry||entry.classList.contains('quiet'))return
 entry.classList.add('quiet')
 const reset=()=>entry.classList.remove('quiet')
 entry.addEventListener('pointerleave',reset,{once:true})
 entry.addEventListener('focusout',reset,{once:true})
})
// Keep the member note on screen when a team card is near the top.
function placeMemberNote(e){
 const face=e.target.closest('.team-view .face-entry')
 if(face&&!face.contains(e.relatedTarget))face.classList.toggle('below',face.getBoundingClientRect().top<Math.min(innerHeight*.34,240)+12)
}
content.addEventListener('pointerover',placeMemberNote)
content.addEventListener('focusin',placeMemberNote)
function sourceAction(w){
 if(data.demo)return ''
 const anchor=isPost(w)?(w.handle?xLink(w):link('https://x.com/i/status/'+w.id.slice(2),'看 X 原帖')):orig(w,'看抖音原作')
 return '<span class="source-action">'+anchor+'</span>'
}
function storyHead(w,source,author,extra,mode='card'){
 if(industry()&&page!==0&&w.keywords?.length){
  const hit=keyword&&w.keywords.includes(keyword)?keyword:w.keywords[0]
  source='匹配 · '+hit+(w.keywords.length>1?' 等 '+w.keywords.length+' 词':'')
 }
 return '<div class="story-head"><div class="meta">'+tag(source)+'<div class="story-info">'+lens.cardAuthor(w.id,author)+'<div class="story-stamp">'+stamp(w.publishedAt)+extra+'</div></div></div><div class="story-actions">'+pickedBy(w,mode)+quickPick(w)+'</div></div>'
}
function card(w,i,active){
 const x=isPost(w),daily=page===0
 const f=daily?featuredRow(w):null
 const basis=f?featureEvidence(f):isBili(w)?biliEvidence(w):x?xTime(w):evidence(visible.works.get(w.id))
 const label=x?w.title:title(w)
 return '<article class="story '+(x?'xrow':'record')+(daily?' pick':'')+(active?' selected':'')+'" data-story="'+esc(w.id)+'">'+
 storyHead(w,f?'#'+(data.featured.items.indexOf(f)+1)+' · '+platforms[f.i]+' · '+f.category:x?w.board:w.kind,x?'@'+w.handle:w.author,f?'':topicSignal(w))+
 button(x?'xdetail':'detail',esc(label),w.id,x?'xtitle headline':'headline')+(x?translation(w.titleZh):'')+
 '<div class="evidence">'+(fanMode()?'':basis)+fanBadge(w)+'</div>'+
 lens.strip(w.id)+
 '<div class="foot">'+cardNumbers(w)+'<div class="story-links"><button class="link analysis-link" data-c="more" data-k="'+esc(w.id)+'">分析与脚本 →</button>'+button('preview','预览',w.id,'link peek')+sourceAction(w)+'</div></div></article>'
}
function previewMetrics(w){
 const x=isPost(w)
 const fields=x?xFields.slice(0,3):[['plays','播放'],['likes','点赞'],['saves','收藏']]
 const rows=fields.map(([key,label])=>{
  const f=featuredRow(w),j={views:4,plays:4,likes:0,saves:3}[key]
  const speed=f?(f.delta?.[j]!=null?f.delta[j]*hour/(f.to-f.from):null):x?xSample(w,key)?.rate:rate(w,key+'PerHour')
  const total=f&&j===4&&f.v[4]==null?'—':metricValue(w,key)
  const perHour=Number.isFinite(speed)?(f?.approx?.includes(j)?'≈':'')+increase(speed)+'/h':'—'
  return '<div><small>'+label+'</small><b>'+total+'</b><span class="'+(speed>0?'positive':'')+'">'+perHour+'</span></div>'
 })
 return '<section class="preview-stats"><div class="stat-head"><strong>互动增速</strong><small>累计 / 每小时</small>'+
 button(x?'xdetail':'detail','增长趋势 ↗',w.id,'link')+'</div><div class="metrics">'+rows.join('')+'</div></section>'
}
function inspector(w){
 const x=isPost(w),op=x?'xdetail':'detail',mine=picked(w).includes(data.me)
 const label=x?w.title:title(w)
 const pick=data.me?button('select',mine?'✓ 已选中 · 取消':icon(12)+'加入我的选中库',w.id,mine?'':'primary'):''
 const noteCount=picked(w).filter(id=>choiceNotes(w)[id]).length
 const ranked=featuredRow(w)
 return '<div class="inspector-title"><h2>选题详情</h2>'+(ranked?'<b class="pane-rank" title="爆款精选排名">#'+(data.featured.items.indexOf(ranked)+1)+'</b>':'')+(x?xLink(w):orig(w))+'</div>'+
 '<h3>'+button(op,esc(label),w.id,'preview-title')+'</h3>'+(x?translation(w.titleZh):'')+lens.preview(w.id,previewMetrics(w))+
 (data.selections?'<footer class="preview-choice" data-work="'+esc(w.id)+'"><div class="pickteam">'+pickedBy(w)+'</div>'+
 '<div class="preview-actions">'+button(op,noteCount?noteCount+' 条留言':'留言',w.id,'link')+pick+'</div></footer>':'')
}
// Empty selects the first result. Null keeps the reader collapsed across refreshes.
let previewId=''
function dismissPreview(){
 const focus=$('focus')
 if(!focus?.getClientRects().length)return
 previewId=null
 focus.hidden=true
 content.querySelector('[data-story].selected')?.classList.remove('selected')
}
function openWork(id){
 const w=work(id)
 if(!w)return message('作品已不在库中')
 if(isPost(w))xDetail(w)
 else show(panel(w,true))
}
function feed(rows){
 const w=rows.find(r=>r.id===previewId)||rows[0]
 if(!w)return ''
 return '<div class="reading"><div class="stories">'+rows.map((r,i)=>card(r,i,previewId!==null&&r===w)).join('')+'</div><section id="focus" class="inspector"'+(previewId===null?' hidden':'')+'>'+inspector(w)+'</section></div>'
}
function preview(id){
 const item=work(id),focus=$('focus')
 if(!item||!focus)return
 focus.hidden=false
 if(getComputedStyle(focus).display==='none'){
  if(isPost(item))xDetail(item)
  else show(panel(item,true))
  return
 }
 previewId=id
 for(const card of content.querySelectorAll('[data-story]'))card.classList.toggle('selected',card.dataset.story===id)
 focus.innerHTML=inspector(item)
}
function detailHead(w){
 const x=isPost(w)
 return '<section class="detail-head"><div class="flex spread"><div class="meta">'+(x?xAuthor(w):tag(w.kind)+'<span>'+esc(w.author||'作者待核')+(w.fans?' · 历史粉丝 '+esc(w.fans):'')+'</span>')+stamp(w.publishedAt)+'</div>'+(x?xLink(w):orig(w))+'</div>'+
 '<h2>'+esc(x?w.title:title(w))+'</h2>'+fanBadge(w)+(x?translation(w.titleZh):isBili(w)?'<p class="muted">'+biliEvidence(w)+'</p>':evidence(visible.works.get(w.id)))+'</section>'
}
function interaction(w){
 if(featuredRow(w))return comparison(w)+'<div class="interaction"><section>'+(isPost(w)?xMet(w):metrics(w))+'</section></div>'
 const x=isPost(w)
 const changes=[]
 for(const [k,label] of (x?xFields.slice(0,3):[['likes','点赞'],['saves','收藏']])){
  const m=x?xSample(w,k):freshRate(w)&&w.velocity[k]!=null?{...w.velocity,delta:w.velocity[k],rate:w.velocity[k+'PerHour']}:null
  if(m)changes.push({label,...m})
 }
 const same=changes.length&&changes.every(v=>v.from===changes[0].from&&v.to===changes[0].to)
 const minutes=v=>((v.to-v.from)/60000).toFixed(1)+' 分钟'
 const rates=changes.map(v=>'<div class="speed-line"><span>'+v.label+(!same?' · '+minutes(v):'')+'</span><b class="'+(v.rate>0?'positive':'')+'">'+increase(v.rate)+'/h</b><small>（'+increase(v.delta)+'）</small></div>').join('')
 return '<div class="interaction"><section><div class="stat-head"><strong>当前累计互动</strong>'+(x?xTime(w):'<small>'+esc(w.head.source||'')+' · '+(w.head.at?'采集于 '+time(w.head.at):'等待采集')+'</small>')+'</div>'+
 (x?xMet(w):metrics(w))+'</section><section><div class="stat-head"><strong>每小时速率</strong><small>'+(same?minutes(changes[0])+' 实测':'')+'</small></div>'+
 (rates||'<p class="muted">近期暂无可比的两次精确读数</p>')+'</section></div>'
}

function xDetail(w){
 if(!w)return message('该帖已不在当前选题库中')
 const section=(label,t)=>t?'<h3>'+label+'</h3><p>'+esc(t)+'</p>':''
 show('<div class="xdetail">'+detailHead(w)+lens.details(w.id)+choiceDetail(w)+interaction(w)+chartBox(w.id)+section('选题看点',w.desc)+section('拍摄建议',w.how)+section('核实提示',w.note)+section('原帖摘录',w.text)+translation(w.textZh)+'</div>')
}
function teamCard(w){
 const x=isPost(w),op=x?'xdetail':'detail',members=picked(w)
 const latest=kind||members.reduce((a,b)=>chosenAt(w,b)>chosenAt(w,a)?b:a)
 const notes=members.filter(id=>choiceNotes(w)[id]).length
 const info='<span class="team-count">'+members.length+' 人选中</span>'+chosenStamp(w,latest)+(notes?button(op,notes+' 条留言',w.id,'link note-link'):'')
 const header=storyHead(w,x?w.board:w.kind,x?w.author+' · @'+w.handle:w.author,info,'team')
 const text=button(op,esc(x?w.title:w.idea||title(w)),w.id,x?'xtitle':'link')+(x?translation(w.titleZh):evidence(visible.works.get(w.id)))+lens.shareLine(w.id)
 const stats=x?xMet(w)+xGrowth(w):w.id.startsWith('topic:')?'':metrics(w)+pace(w)
 const sampled=x?xTime(w):'<small>'+(w.head.at?'采集于 '+time(w.head.at):'')+'</small>'
 return '<article class="'+(x?'xrow':'row record')+'">'+header+'<div class="grow">'+text+'</div><div class="team-stats">'+stats+'<div class="flex spread">'+sampled+sourceAction(w)+'</div></div></article>'
}
// Rebuild only the group options so typing keeps the search field focused.
function groupOptions(groups,selected){
 $('work-group').innerHTML=groups.map(([id,label,n])=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(label)+' · '+n+'</option>').join('')
}
let xBoard=''
function xStatus(){
 const s=data.schedule.find(s=>s.key==='x'),x=data.x
 const status=x?.paused?'X 采集已暂停':data.paused?'定时已暂停':data.busy===taskNames.x?'正在采集':s?.next?'下次 '+time(s.next):'等待同步'
 return '每天 '+workTimes+'（北京时间） · '+status+(x?.lastSuccess?' · 最近成功 '+time(x.lastSuccess):'')
}
function xPage(){
 const r=data.runs.find(r=>r.task===taskNames.x||r.task==='X · 单组测试')
 return heading('','<div class="work-actions">'+button('overview','数据概览','','link')+button('xrules','采集与推送规则')+'</div>')+(r&&r.result!=='成功'?'<details class="x-notice"><summary>'+esc(r.result)+' · 查看采集记录</summary>'+esc(r.detail)+'</details>':'')+'<div class="filter-box">'+timeFilter()+
 '<div class="filters"><label class="find">'+icon(13)+'<input type="search" id="term" aria-label="搜索 X 选题" placeholder="搜索标题、原文或账号" value="'+esc(term)+'"></label><select id="work-group" aria-label="X 选题板块"></select>'+dropdown('order',['最新发布','点赞增速','浏览增速','收藏增速','点赞最多','浏览最多','收藏最多','转帖最多','选中人数'],order)+(data.selections?dropdown('kind',['全部','有人选的',...Object.values(data.selections.names).map(n=>n+'选的')],kind):'')+'</div></div><div id="xresults"></div>'
}
function xResults(){
 const q=term.trim().toLowerCase()
 const person=Object.keys(data.selections?.names||{}).find(id=>kind===data.selections.names[id]+'选的')
 const all=xRows().filter(w=>within(w.publishedAt)&&(!person||picked(w).includes(person))&&(kind!=='有人选的'||picked(w).length)&&[w.title,w.titleZh,w.desc,w.text,w.textZh,w.author,'@'+w.handle].join(' ').toLowerCase().includes(q))
 const velocity=xKeys[order]
 const rows=lens.filter(all.filter(w=>(!xBoard||w.board===xBoard)&&(!velocity||xSample(w,velocity)?.rate>0)))
 const k={'点赞最多':'likes','收藏最多':'saves','浏览最多':'views','转帖最多':'shares'}[order]
 const score=w=>velocity?xSample(w,velocity).rate:order==='选中人数'?picked(w).length:k?w.head[k]??-1:w.publishedAt
 rows.sort((a,b)=>score(b)-score(a)||latestFirst(a,b))
 groupOptions(['',...new Set(industry()?all.map(w=>w.board):[...xBoards,...all.map(w=>w.board)])].map(b=>[b,b||'全部板块',b?all.filter(w=>w.board===b).length:all.length]),xBoard)
 const young=all.filter(w=>within(w.publishedAt,24)&&(!xBoard||w.board===xBoard))
 const bar='<div class="xbar"><strong>近 24 小时</strong><span>'+young.length+' 条 · '+young.filter(xFast).length+' 条增长中</span>'+Object.keys(xKeys).map(k=>'<button data-op="xfast" data-id="'+k+'" aria-pressed="'+(k===order)+'">'+k+'</button>').join('')+'</div>'
 const info=velocity?'<p class="muted coverage">按每小时增长排序 · '+rows.length+' 条有正增长 · 点标题查看实测区间</p>':coverage(rows)
 $('xresults').innerHTML=lens.tools(bar+info)+(feed(rows)||'<div class="blank">'+(velocity?'暂无该项正增长的近期复测记录，请稍后查看或切换排序。':data.x?'当前筛选条件下没有帖子，试试扩大时间范围或切换板块。':'等待 Mac 同步第一批 X 选题。')+'</div>')
}

let choiceClock='选中时间'
const isBili=w=>w.id.startsWith('b:')
const biliRows=()=>data.bili?.rows||[]
let searchOpen=false,biliQuery='AI',biliRoute='',requestedQuery=''
const biliSort={'收藏最多':'saves','播放最多':'plays','点赞最多':'likes','投币最多':'coins','弹幕最多':'danmaku','分享最多':'shares','评论最多':'comments'}
const biliFields=[['plays','播放'],['likes','点赞'],['saves','收藏'],['coins','投币'],['danmaku','弹幕'],['comments','评论'],['shares','分享']]
const biliEvidence=w=>esc([w.duration,...w.routes,'关键词 '+w.keywords.join(' / ')].filter(Boolean).join(' · '))
function biliURL(){
 const end=Math.floor((Date.now()+28800000)/86400000)*86400-28800+86399
 const params=new URLSearchParams({keyword:biliQuery.trim()||'AI',order:'stow',pubtime_begin_s:end-ranges[10]*3600+1,pubtime_end_s:end})
 return 'https://search.bilibili.com/video?'+params
}
function biliPage(){
 const b=data.bili||{},next=data.schedule.find(t=>t.key==='bili')?.next
 const running=b.pending||data.busy===taskNames.bili
 const off=data.preview||data.paused||data.cloud&&!data.cloud.online
 const status=data.preview?'只读快照':data.paused?'定时已暂停':off?'Mac 离线':next?'下次 '+time(next):'等待同步'
 const last=b.at?'「'+esc(b.query)+'」 · '+time(b.at)+' · '+b.ids.length+' 条':'尚无搜索记录'
 const msg=running?'正在搜索「'+esc(b.pending?.query||'AI')+'」，完成后自动更新':b.failed?last+' · '+esc(b.failed)+'，已保留历史记录':'最近搜索 '+last
 const reveal=searchOpen
 return heading('','<button type="button" data-op="bili-search" aria-controls="bili-entry" aria-expanded="'+reveal+'">'+(reveal?'收起搜索':'＋ 搜索 B 站')+'</button>')+
 '<div class="filter-box bili-box">'+timeFilter()+
 '<div id="bili-entry" '+(reveal?'':'hidden')+'>'+
 '<form class="filters" id="bili-form"><label class="find">'+icon(13)+'<input type="search" id="bili-query" aria-label="B站搜索关键词" placeholder="输入关键词搜索 B 站" required maxlength="48" value="'+esc(biliQuery)+'"></label>'+
 (!data.preview?'<button class="primary" type="submit" '+(running||off?'disabled':'')+'>'+(running?'搜索中…':'搜索并入库')+'</button>':'')+
 '<a id="bili-web" class="link" target="_blank" rel="noopener noreferrer" href="'+esc(biliURL())+'">去 B 站搜索 ↗</a></form>'+
 '<div class="bili-links">'+link('https://www.bilibili.com/v/popular/rank/tech','科技数码榜')+link('https://www.bilibili.com/v/popular/rank/knowledge','知识榜')+'<span>每天 '+workTimes+' · '+status+' · 北京时间</span></div></div>'+
 '<div class="bili-state" role="status" '+(running||b.failed||reveal?'':'hidden')+'>'+msg+'</div>'+
 '<div class="filters bili-local"><label class="find">'+icon(13)+'<input type="search" id="term" aria-label="筛选已入库的 B 站视频" placeholder="库内筛选标题、UP 主、BV 号" value="'+esc(term)+'"></label>'+
 '<select id="work-group" aria-label="B站视频分组"></select>'+dropdown('order',[...Object.keys(biliSort),'最新发布','选中人数'],order)+'</div></div><div id="results"></div>'
}
function biliResults(){
 const q=term.trim().toLowerCase(),last=new Set(data.bili?.ids||[])
 const all=biliRows().filter(w=>within(w.publishedAt)&&[w.author,w.title,w.id,...w.keywords].some(s=>s.toLowerCase().includes(q)))
 const tabs=[['','全部',()=>true],['last','最近搜索',w=>last.has(w.id)],['today','近 24 小时',w=>within(w.publishedAt,24)],['team','团队已选',w=>picked(w).length]]
 const rows=lens.filter(all.filter(tabs.find(t=>t[0]===biliRoute)[2]))
 const score=w=>order==='选中人数'?picked(w).length:order==='最新发布'?w.publishedAt:w.head[biliSort[order]||'saves']??-1
 rows.sort((a,b)=>score(b)-score(a)||latestFirst(a,b))
 groupOptions(tabs.map(([id,label,fn])=>[id,id?label:'全部视频',all.filter(fn).length]),biliRoute)
 const b=data.bili
 const lastSearch=!industry()&&b?.at?'<span>最近搜索「'+esc(b.query)+'」 · '+time(b.at)+' · '+b.ids.length+' 条</span>':''
 $('results').innerHTML=lens.tools(lastSearch+coverage(rows))+(feed(rows)||'<div class="blank">'+(data.bili?.pending?'Mac 正在获取视频详情…':biliRoute==='last'?'本次没有匹配的视频，请查看搜索状态或切换到全部。':'没有匹配的视频，试试扩大发布时间或更换关键词。')+'</div>')
}
document.addEventListener('input',e=>{
 if(e.target.id==='bili-query'){biliQuery=e.target.value;$('bili-web').href=biliURL()}
})
document.addEventListener('submit',e=>{
 if(e.target.id!=='bili-form')return
 e.preventDefault()
 if(data.preview||data.bili?.pending)return message('请使用去 B 站搜索')
 if(!biliQuery.trim())return message('请输入 B 站搜索关键词')
 requestedQuery=biliQuery.trim();searchOpen=false
 term='';previewId=''
 e.target.querySelector('button').disabled=true
 e.target.querySelector('button').textContent='提交中…'
 load({op:'biliSearch',query:requestedQuery,hours:ranges[10]}).finally(()=>{
  if($('bili-form')&&!data.bili?.pending){requestedQuery='';render()}
 })
})

let observer='',watchPlatform=''
function watchPage(){
 const authors=lens.observedAuthors()
 const mine=data.me
 const entries=[[mine,'我的观察'],...Object.entries(data.selections.names).filter(([id])=>id!==mine),['all','全团队']]
 const tabs=entries.map(([id,name])=>{
  const n=authors.filter(a=>id==='all'||Object.hasOwn(a.members,id)).length
  return '<button data-op="watch-member" data-id="'+esc(id)+'" aria-pressed="'+((kind||mine)===id)+'">'+esc(name)+' <b>'+n+'</b></button>'
 }).join('')
 return heading('默认看我的观察，切换成员可查看对方的观察名单和已采作品。','')+
  '<section id="watching"><div class="members" role="group" aria-label="按观察人筛选">'+tabs+'</div>'+
  '<div class="watch-tools"><label class="find">'+icon(13)+'<input type="search" id="term" aria-label="搜索观察的博主或作品" placeholder="搜索博主或作品" value="'+esc(term)+'"></label>'+
  '<select id="watch-platform" aria-label="筛选观察平台">'+['',...sites()].map(k=>'<option value="'+k+'" '+(k===watchPlatform?'selected':'')+'>'+(k||'全部平台')+'</option>').join('')+'</select>'+
  '<form id="watch-form"><select name="platform" aria-label="新增观察平台">'+sites().map(k=>'<option>'+k+'</option>').join('')+'</select><input name="author" required maxlength="48" placeholder="博主昵称或 X 用户名" aria-label="博主昵称或 X 用户名"><button class="primary">＋ 加入我的观察</button></form></div>'+
  '<div role="status" class="lens-msg"></div><div id="results"></div>'+
  '<p class="watch-help">每天 '+workTimes+' 按名单轮询，展示实际采到的公开作品。抖音和 B 站按昵称匹配，可能重名。X 按用户名匹配。观察名单对团队可见，取消只影响自己。</p></section>'
}
function watchResults(){
 const member=kind||data.me,names=data.selections.names
 const all=lens.observedAuthors().filter(a=>member==='all'||Object.hasOwn(a.members,member))
 const q=term.trim().toLowerCase()
 const groups=all.filter(a=>!watchPlatform||a.key.startsWith(watchPlatform+' · ')).map(a=>{
  const items=[...a.works.values()].filter(w=>!q||[a.key,w.title,w.orig].join(' ').toLowerCase().includes(q))
  return {...a,items}
 }).filter(a=>!q||a.items.length||a.key.toLowerCase().includes(q))
 if(!groups.some(a=>a.key===observer))observer=''
 const items=groups.filter(a=>!observer||a.key===observer).flatMap(a=>a.items.map(w=>({...w,who:a.key})))
 items.sort((a,b)=>(b.pub||b.at||0)-(a.pub||a.at||0))
 const star=(key,on)=>'<button type="button" class="link" data-c="star" data-k="'+esc(key)+'">'+(on?'取消我的观察':'＋ 我也观察')+'</button>'
 if(!groups.length){
  const mine=member===data.me,suggest=mine&&!all.length?lens.suggestedAuthors():[]
  const label=all.length?'没有匹配的博主或作品':mine?'还没有观察博主':(member==='all'?'团队':esc(names[member]))+'还没有观察博主'
  $('results').innerHTML='<div class="blank"><strong>'+label+'</strong>'+(suggest.length?'<p>从我选中的作品里添加博主</p><div class="watch-suggest">'+suggest.map(k=>'<button data-c="star" data-k="'+esc(k)+'">＋ '+esc(k)+'</button>').join('')+'</div>':mine&&!all.length?'<p>在上方添加，或在作品详情点「＋ 观察作者」。</p>':'')+'</div>'
  return
 }
 const choose=(key,label)=>'<button data-op="watch-author" data-id="'+esc(key)+'" aria-pressed="'+(key===observer)+'">'+esc(label)+'</button>'
 const list=groups.map(a=>{
  const followers=lens.watchFaces(a.key)
  return '<div class="watch-person">'+choose(a.key,a.key)+'<div class="watch-people">'+followers+'<span>在观察</span></div><div>'+a.works.size+' 条已采 '+star(a.key,a.mine)+'</div></div>'
 }).join('')
 const updates=items.map(w=>{
  const date=w.pub?stamp(w.pub):'<span>采集于 '+time(w.at)+(w.age?' · 当时显示 '+esc(w.age):'')+'</span>'
  const url=sourceAction(w)
  return '<article><div class="watch-meta">'+lens.cardAuthor(w.id,w.who,w.who)+date+(w.rank?'<span class="positive">爆款精选 #'+w.rank+'</span>':'')+'</div>'+
   (w.known?button(isPost(w)?'xdetail':'detail',esc(w.title),w.id,'watch-title'):'<a class="watch-title" href="'+esc(w.url)+'" target="_blank" rel="noopener noreferrer">'+esc(w.title)+'</a>')+
   '<div class="watch-meta"><span>点赞 '+esc(w.likes??'未获取')+'</span>'+url+'</div></article>'
 }).join('')
 $('results').innerHTML='<div class="watch-board"><section aria-label="博主名单">'+choose('','全部博主 · '+groups.length)+list+'</section><section aria-label="已采作品"><h2>最新作品 <small>'+items.length+' 条 · 爆款精选 '+items.filter(w=>w.rank).length+' 条</small></h2>'+(updates||'<p class="muted">还没有采到匹配的作品，等待后续轮询。</p>')+'</section></div>'
}
function choiceList(){
 const tip=data.me?'':'这里展示最近同步的选择与留言。'
 return heading(tip,data.me?'':link('https://yuntu.example.org/#choices','登录后勾选'))+'<div class="filter-box">'+timeFilter()+
 '<div class="filters"><label class="find">'+icon(13)+'<input type="search" id="term" aria-label="搜索选题或留言" placeholder="搜索标题、作者、译文或留言" value="'+esc(term)+'"></label>'+dropdown('order',['最近选中','选中人数','点赞最多','收藏最多','最新发布'],order)+'</div></div><div id="results"></div>'
}
const hour=3600000
const half=4320
const ranges=Array(11).fill(half)
const rankedPages=[0,1,3]
for(const i of rankedPages)ranges[i]=rankHours
ranges[10]=168
ranges[8]=0
let now=Date.now(),keyword='',speedKey='likesPerHour'
const within=(at,hours=ranges[page])=>Number.isFinite(at)&&at<=now&&at>=now-hours*hour
const latestFirst=(a,b)=>b.publishedAt-a.publishedAt
const dateTime=at=>new Date(at+8*hour).toISOString().slice(0,16).replace('T',' ')
function stamp(at,label='发布'){
 if(!at||at>now)return '<span class="muted">'+label+'时间待核实</span>'
 const elapsed=(now-at)/hour
 const age=elapsed<1/60?'刚刚':elapsed<1?Math.floor(elapsed*60)+' 分钟前':elapsed<24?Math.floor(elapsed)+' 小时前':Math.floor(elapsed/24)+' 天前'
 const recency=elapsed<24?'day':elapsed<72?'three':elapsed<168?'week':'older'
 const highlight=label==='发布'?' data-age="'+recency+'"':''
 return '<time class="pub'+(elapsed<24?' fresh':'')+'"'+highlight+' datetime="'+new Date(at).toISOString()+'"><b>'+age+label+'</b> <span>'+dateTime(at)+'</span></time>'
}
function coverage(rows){
 const times=rows.map(w=>w.publishedAt).filter(at=>within(at))
 if(!times.length)return ''
 return '<p class="muted coverage">实际样本发布于 '+dateTime(Math.min(...times))+' 至 '+dateTime(Math.max(...times))+'</p>'
}
function timeFilter(){
 const options=rankedPages.includes(page)?[24,72,168,rankHours]:page===2?[1,6,24,72,168,720,2160,half]:[24,72,168,720,2160,half]
 if(page===8)options.unshift(0)
 const label=page===8?choiceClock:page===2?'首次监测':'发布时间'
 const clock=page===8?dropdown('choiceClock',['选中时间','发布时间'],choiceClock):'<strong>'+label+'</strong>'
 const h=ranges[page]
 return '<div class="period" role="group" aria-label="'+label+'">'+clock+options.map(n=>'<button data-op="period" data-id="'+n+'" aria-pressed="'+(h===n)+'">'+(n===0?'全部时间':n===half?'近半年':'近 '+(n<=24?n+' 小时':n/24+' 天'))+'</button>').join('')+
 (h?'<div class="window" title="'+dateTime(now-h*hour)+' 至 '+dateTime(now)+' · UTC+8">'+time(now-h*hour)+' 至 '+time(now)+'</div>':'')+(page===0||page===2||page===8||page===9||page===10?'':button('rules','爆款筛选规则','','link'))+'</div>'
}
const freshRate=w=>measured(w,now,18)
const rate=(w,key)=>freshRate(w)?w.velocity[key]:undefined
const isRising=w=>rate(w,'likesPerHour')>0&&rate(w,'savesPerHour')>0
const speedSort=key=>(a,b)=>(rate(b,key)??-Infinity)-(rate(a,key)??-Infinity)||latestFirst(a,b)
const rateText=n=>n==null?'无精确值':(n>0?'+':'')+n
function pace(w){
 const v=w.velocity
 if(!freshRate(w)||v.likes==null&&v.saves==null)return ''
 return '<span class="rate">'+(isRising(w)?'<strong>赞藏同涨</strong>':'')+'赞 '+rateText(v.likesPerHour)+' ／ 藏 '+rateText(v.savesPerHour)+' 每小时 · 间隔 '+Math.round((v.to-v.from)/60000)+' 分钟</span>'
}
function relatedWords(){
 const rel=data.related
 if(!rel)return '<div class="notice">关联词尚未采集</div>'
 return '<section class="related"><h2>AI 关联词</h2><p class="muted">抖音指数 · '+esc(rel.period)+' · '+dateTime(rel.at)+' 采集</p><div class="keywords">'+rel.keywords.map(k=>button('keyword',esc(k),k)).join('')+'</div><p class="muted">点击查询词看入选作品。扩采优先工具教学、商业应用和课程转化。下方保留抖音原始排名，未采用的词不参与扩采。</p>'+
 Object.entries(rel.groups).map(([group,rows])=>'<details><summary>'+esc(group)+' · '+rows.length+' 条</summary>'+
 table(['排名','原词','关联度','实际查询'],rows.map(r=>'<tr><td>'+r.rank+'</td><td>'+esc(r.term)+'</td><td>'+r.score+'</td><td>'+(r.query?button('keyword',esc(r.query),r.query,'link'):'—')+'</td></tr>').join(''))+'</details>').join('')+'</section>'
}
function panel(w,pop=false){
 if(isBili(w))return detailHead(w)+lens.details(w.id)+choiceDetail(w)+interaction(w)+chartBox(w.id)
 if(w.id.startsWith('topic:'))return '<h2>'+esc(w.title)+'</h2>'+choiceDetail(w)+'<pre>'+esc(w.notes)+'</pre><div class="actions">'+edit(w)+orig(w)+'</div>'
 const h=w.head
 const quote=h.quotes?.slice(0,2).map(([s,n])=>'<p class="quote">'+esc(s)+'　<small>'+esc(n)+' 赞</small></p>').join('')
 return detailHead(w)+lens.details(w.id)+choiceDetail(w)+interaction(w)+chartBox(w.id)+
 (w.insight?'<div class="block"><h3>为什么值得拍</h3><p>'+esc(w.insight)+'</p></div>':'')+

 (w.idea?'<div class="block"><h3>开场建议</h3><p>“'+esc(w.idea)+'”</p></div>':'')+
 '<div class="actions">'+edit(w)+track(w)+breakdown(w)+(data.scripts[w.chapter]||w.draft?button('draft','看脚本',w.id):'')+'</div>'+(pop?'<small class="sub">数据取自抖音页面，万位显示保留原精度。</small>':'')
}
let level='top',platform='全部平台',direction='全部方向'
const platforms=['抖音','X','B站']
const featuredRow=w=>within(w.publishedAt,rankHours)&&data.featured?.items.find(x=>x.id===w.id)
const labels=x=>['点赞',x.i===1?'回复':'评论',x.i===1?'转帖':'分享','收藏',x.i===1?'浏览':'播放']
const elapsed=x=>x.from?shortNumber((x.to-x.from)/60000)+' 分钟':'等待复测'
function sampleDelta(x,j,rate=false){
 const n=x.delta?.[j]
 if(n==null)return '—'
 return (x.approx?.includes(j)?'≈':'')+increase(rate?n*hour/(x.to-x.from):n)
}
function featureEvidence(x){
 const indices=[1,2,3,0,4].filter(j=>x.delta?.[j]!=null)
 const changes=indices.map(j=>labels(x)[j]+' '+sampleDelta(x,j)).join('　')
 return '<div class="fscore"><strong>'+x.score.toFixed(2)+' 分</strong><span>基础 '+x.base.toFixed(2)+' · 增速 +'+x.bonus.toFixed(2)+'</span>'+button('compare','前后对比 ↗',x.id,'link')+'</div>'+
 '<div class="fdelta">'+(x.from?time(x.from)+' → '+time(x.to)+' · '+elapsed(x)+'<br>'+(changes||'无可比精确读数'):time(x.to)+' 采集 · 等待复测')+'</div>'
}
function comparison(w){
 const x=featuredRow(w)
 if(!x)return ''
 const cells=[1,2,3,0,4].map(j=>'<tr><td>'+labels(x)[j]+'</td><td>'+esc(x.before?.[j]??'—')+'</td><td>'+shortNumber(x.v[j])+'</td><td>'+sampleDelta(x,j)+'</td><td>'+sampleDelta(x,j,true)+'</td></tr>').join('')
 return '<section class="comparison"><h3>'+esc(x.category)+' · 综合 '+x.score.toFixed(2)+' 分</h3><p class="muted">互动 '+x.interaction.toFixed(2)+(x.p[4]!=null?' · '+labels(x)[4]+'分位 '+(100*x.p[4]).toFixed(1)+'%':' · 未计观看')+'　基础 '+x.base.toFixed(2)+' + 增速 '+x.bonus.toFixed(2)+'</p><p class="muted">'+(x.from?dateTime(x.from)+' → ':'')+dateTime(x.to)+' · '+elapsed(x)+' · 北京时间</p>'+
 table(['指标','对比值','本次','增量','折算 / 小时'],cells)+'<small>评分比较间隔至少 5 分钟的两次同源读数，时速按实际间隔折算。下方趋势图保留每次采样，紧邻两次的变化可能不同。≈ 表示万位取整后的近似变化，缺数或精度不足显示 —。'+(x.i===1&&w.head.viewAt&&w.head.viewAt!==x.to?'上次浏览记录 '+time(w.head.viewAt)+'，未参与本次计算。':'')+'</small></section>'
}
function featureRules(){
 if(industry())return show('<h2>行业精选</h2><p>只比较所选平台近 30 天符合关键词且互动数据完整的作品。按平台分别计算各项排名，评论占 40%，收藏和分享各占 25%，点赞占 10%。前 20% 为重点，再从中选前 20% 为顶级。有合格作品时每档至少展示一条。</p>')
 const f=data.featured
 show('<h2>精选排名怎么计算</h2><p>仅限近 30 天发布的作品，按原始发布时间判断。三平台原库共 '+f.total+' 条，超期或日期无效 '+f.expired+' 条，缺项 '+(f.total-f.expired-f.valid)+' 条。四项齐全的 '+f.valid+' 条中，按标题和帖子正文匹配工具实操、大模型、商业变现、课程转化后，'+f.eligible+' 条参与排名。原库保留全部记录。</p><h3>第一轮 · 重点 20%</h3><p>同平台按百分位加权几何平均，评论 40%、分享和收藏各 25%、点赞 10%。有同次曝光或播放读数时，互动占 80%，观看占 20%。三平台合并取前 20%。</p><h3>第二轮 · 顶级 4%</h3><p>重点库按基础分加增速分重新排名，再取前 20%。增速最高加 4 分，综合最高 104 分。以最新采样为准，近 24 小时同平台至少 3 份可比数据，间隔 5 分钟到 24 小时。正增长且时速高于同平台中位水平的指标按分位加分，权重与基础分一致。缺项、取整、旧读数不加分。筛选只改变展示范围。</p>')
}
function home(){
 if(industry()&&!data.featured?.key)return heading('当前行业 · '+esc(channel.name))+'<div class="blank">'+(data.featured?'暂无符合精选条件的作品':'等待 Mac 同步本行业的精选排名')+' · '+button('go','查看已匹配作品 →',sites().includes('抖音')?1:sites().includes('X')?9:10,'link')+'</div>'
 const f=data.featured
 if(!f)return heading('等待 Mac 同步精选排名')+'<p class="blank">尚未收到排名，请稍后刷新。</p>'
 const subset=f.items.slice(0,level==='top'?f.top:f.key)
 const initial=subset.filter(x=>(platform==='全部平台'||platforms[x.i]===platform)&&(direction==='全部方向'||x.category===direction)).map(x=>work(x.id)).filter(w=>w&&within(w.publishedAt))
 const rows=lens.filter(initial)
 const tabs=[['top','顶级爆款 · '+f.top],['all','全部重点 · '+f.key]].map(([id,name])=>'<button data-op="level" data-id="'+id+'" aria-pressed="'+(level===id)+'">'+name+'</button>').join('')
 return heading('近 30 天发布 · '+f.eligible+' 条参评，前 20% 中再选 20% · 数据截至 '+time(f.at),button('rankRules','评分规则','','link'))+
 '<div class="filter-box fbar">'+timeFilter()+'<div class="fcontrols">'+tabs+dropdown('platform',['全部平台',...sites()],platform)+dropdown('direction',industry()?['全部方向',...channel.terms]:['全部方向','工具实操','大模型','商业变现','课程转化'],direction)+'</div></div>'+
 lens.tools()+ (rows.length?feed(rows):'<div class="blank">本范围暂无精选，可查看全部重点或切换平台和时间。</div>')
}
const dropdown=(id,opts,v)=>'<select id="'+id+'" aria-label="'+({platform:'平台',direction:'选题方向',kind:page===8||page===9?'按选择筛选':'来源或状态',order:'排序',choiceClock:'时间筛选依据',status:'制作状态',keyword:'来源关键词'}[id])+'">'+opts.map(x=>'<option '+(x===v?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select>'
const table=(heads,body)=>body?'<div class="scroll"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>':'<div class="blank">暂无匹配记录</div>'
const states=['待拍','拍摄中','已发布','暂缓']
function library(){
 if(page===6){
  const shelf=lens.personalShelf()
  if(shelf)return heading('')+lens.deskTabs()+shelf
 }
 const groups=page===6?states:industry()?['全部匹配作品']:[lowKind,...(data.search?['本轮 AI 搜索']:[]),'自有作品',...new Set(data.works.filter(accepted).map(w=>w.kind))]
 const source=page===1?'<select id="kind" aria-label="作品来源">'+['全部',...groups].map(k=>{
  const label=k==='全部'?(industry()?'爆款作品':'外部作品'):k==='本轮 AI 搜索'?'AI 主词周榜':k
  return '<option value="'+esc(k)+'" '+(kind===k?'selected':'')+'>'+esc(label)+'</option>'
 }).join('')+'</select>':dropdown('kind',['全部',...groups],kind)
 const filters='<div class="filters"><label class="find">'+icon(13)+'<input type="search" id="term" aria-label="搜索库内作品" placeholder="搜索标题、作者或选题" value="'+esc(term)+'"></label>'+source+(fanMode()?'<select id="fan-limit" aria-label="作者粉丝上限"><option value="5000">低于 5,000 粉</option><option value="3000" '+(fanLimit===3000?'selected':'')+'>低于 3,000 粉</option></select>':page===1&&(industry()||data.related)?dropdown('keyword',['全部关键词',...(industry()?channel.terms:data.related.keywords)],keyword):'')+dropdown('order',[...(fanMode()?['赞粉比最高']:[]),'最新发布','点赞增速','收藏增速','赞藏同涨','最新入库','点赞最多','收藏最多','播放最多'],order)+'</div>'
 const body='<div class="filter-box">'+(page===1?timeFilter():'')+filters+'</div>'+'<div id="results"></div>'
 const add=industry()?'':button('add','＋ 添加原作')
 return page===1?douyinView('','<div class="work-actions">'+(industry()?'':fanMode()?'<a class="fan-entry" href="#works">返回全部作品</a>':'<a class="fan-entry" href="#lowfans">AI 低粉爆款 · '+fanHits.size+'</a>')+button('overview','数据概览','','link')+add+'</div>',body):heading('',add)+lens.deskTabs()+body
}
function results(){
 if(page===11)return watchResults()
 if(page===10)return biliResults()
 if(page===9)return xResults()
 const query=term.toLowerCase()
 const speed={'点赞增速':'likesPerHour','收藏增速':'savesPerHour'}[order]
 if($('keyword'))$('keyword').hidden=kind==='自有作品'
 if(page===1)for(const el of $('order').options)el.disabled=kind==='自有作品'&&['点赞增速','收藏增速','赞藏同涨'].includes(el.value)
 const field={'点赞最多':'likes','收藏最多':'saves','播放最多':'plays'}[order]
 if(page===1&&kind==='自有作品'){
 $('order').hidden=false
 if(!data.own){$('results').innerHTML='<div class="blank">还没有从创作者中心采集到 AI 作品。</div>';return}
 const rows=data.own.rows.filter(x=>visible.own.has(x)&&within(x.publishedAt)&&x.title.toLowerCase().includes(query))
 if(field)rows.sort((a,b)=>value(b[field])-value(a[field]))
 if(order==='最新发布')rows.sort(latestFirst)
 $('results').innerHTML='<p class="muted">抖音创作者中心 · '+time(data.own.at)+' 采集 · '+rows.length+' 条自有作品</p>'+coverage(rows)+rows.map(r=>'<div class="row record"><div class="grow">'+(r.historyId?button('ownChart',esc(r.title),r.historyId,'link'):'<h3>'+esc(r.title)+'</h3>')+stamp(r.publishedAt)+evidence(visible.own.get(r))+'</div>'+stats({id:'self',head:r})+'</div>').join('')+(rows.length?'':'<div class="blank">当前没有符合爆款条件的自有作品，后台仍在采集。</div>')
 return
 }
 if(page===8){
 const byChoice=choiceClock==='选中时间'
 const candidates=[...data.works,...xRows(),...biliRows()].filter(w=>picked(w).length&&[w.author,w.handle,w.title,w.titleZh,w.idea,w.text,w.textZh,...Object.values(choiceNotes(w))].join(' ').toLowerCase().includes(query))
 const matches=(w,id)=>!ranges[8]||within(byChoice?chosenAt(w,id):w.publishedAt)
 const includes=(w,id)=>picked(w).some(person=>(!id||person===id)&&matches(w,person))
 const all=candidates.filter(w=>includes(w,''))
 const members=[['','全部已选'],...Object.entries(data.selections.names)]
 const tabs=members.map(([id,name])=>{
  const count=id?all.filter(w=>includes(w,id)).length:all.length
  return '<button data-op="member" data-id="'+esc(id)+'" aria-pressed="'+(kind===id)+'">'+esc(name)+(id&&id===data.me?' <small>我</small>':'')+' <b>'+count+'</b></button>'
 }).join('')
 const rows=all.filter(w=>includes(w,kind))
 const when=w=>Math.max(0,...picked(w).filter(id=>(!kind||id===kind)&&matches(w,id)).map(id=>chosenAt(w,id)))
 const legacy=byChoice&&ranges[8]&&candidates.some(w=>picked(w).some(id=>(!kind||kind===id)&&!chosenAt(w,id)))
 if(order==='最近选中')rows.sort((a,b)=>when(b)-when(a)||latestFirst(a,b))
 if(order==='选中人数')rows.sort((a,b)=>picked(b).length-picked(a).length)
 if(order==='最新发布')rows.sort(latestFirst)
 if(field)rows.sort((a,b)=>value(b.head?.[field])-value(a.head?.[field]))
 $('results').innerHTML='<div class="members" role="group" aria-label="按选中人筛选">'+tabs+'</div>'+(legacy?'<p class="muted coverage">部分历史选择没有记录时间，可在「全部时间」中查看。</p>':'')+rows.map(teamCard).join('')+(rows.length?'':'<div class="blank">'+(term||ranges[8]?'当前筛选条件下没有已选内容。':kind?esc(data.selections.names[kind])+'还没有选中内容。':'团队还没有选中内容，打开选题详情即可加入。')+'</div>')
 return
 }
 const latest=page===1&&kind==='本轮 AI 搜索'&&data.search
 $('order').hidden=false
 const items=latest?data.search.rows.map(r=>{const w=work(r.id);return w&&{...w,title:r.title,age:r.age,duration:r.duration}}).filter(Boolean):data.works
 const matches=items.filter(w=>(page!==1||!keyword||keyword==='全部关键词'||w.keywords?.includes(keyword))&&(order!=='赞藏同涨'||isRising(w))&&(!speed||rate(w,speed)!=null)&&(page===6?w.status:within(w.publishedAt,latest?Math.min(168,ranges[1]):ranges[1]))&&(fanMode()?fanHits.get(w.id)?.fans<fanLimit:latest||!kind||kind==='全部'||industry()&&kind==='全部匹配作品'||kind===(page===6?w.status:w.kind))&&[w.author,w.title,w.idea,w.notes].join(' ').toLowerCase().includes(query))
 const passed=industry()&&kind==='全部匹配作品'?matches:matches.filter(accepted)
 const rows=page===6?matches:lens.filter(passed)
 const total=industry()&&kind==='全部匹配作品'?rows.length+' 条匹配':page===6?rows.length+' 条记录':rows.length+' 条入选 · '+(matches.length-passed.length)+' 条未达标'
 if(order==='最新发布')rows.sort(latestFirst)
 if(field)rows.sort((a,b)=>value(b.head?.[field])-value(a.head?.[field]))
 if(speed||order==='赞藏同涨')rows.sort(speedSort(speed||'savesPerHour'))
 if(fanMode()&&order==='赞粉比最高')rows.sort((a,b)=>(fanHits.get(b.id).ratio??-1)-(fanHits.get(a.id).ratio??-1)||latestFirst(a,b))
 const videos=rows.filter(w=>!w.id.startsWith('topic:'))
 const complete=videos.filter(w=>w.head.saves&&w.head.likes).length
 if(page===1){
  const info='<div class="result-meta"><span>'+total+'</span>'+coverage(videos)+'</div>'
  const intro=fanMode()?'<div class="fan-note"><b>'+new Set(rows.map(w=>w.author)).size+' 位作者（按昵称）</b> · 至少 1 万赞 · 标题匹配 AI 工具或概念和应用场景。<details><summary>查看依据</summary>粉丝为已记录的历史值，无法确认发布当时的人数。赞粉比 = 作品点赞数 ÷ 记录粉丝数。仅按作品标题初筛，未核查视频画面。只有话题标签、粉丝数缺失或仅有平台标签时不纳入。</details></div>':''
  $('results').innerHTML=intro+lens.tools(info+(latest?'<small>周榜采集于 '+time(data.search.at)+'</small>':'')+(industry()?'':button('go','查看关联词 ↗',3,'link')))+(feed(rows)||'<div class="blank">当前条件下没有入选作品，试试其他关键词或发布时间。</div>')
  return
 }
 const progress=videos.length?' · '+videos.filter(w=>w.head.likes).length+' 条有点赞 · '+complete+' 条有收藏 · '+videos.filter(w=>w.head.plays).length+' 条有播放量':''
 $('results').innerHTML='<details class="sample-info"><summary>'+total+' · 数据概览</summary>'+videos.filter(w=>within(w.publishedAt,24)).length+' 条近 24 小时 · '+videos.filter(isRising).length+' 条赞藏同涨'+progress+'</details>'+rows.map(w=>{
 const sampled=w.head.at?time(w.head.at)+' 采集':w.attempt?'稍后重试':'等待 Mac 采集'
 const fields=[w.kind,w.keywords?.join(' / '),w.duration,sampled]
 if(!w.id.startsWith('topic:'))fields.push('分享 '+(w.head.shares||'—'),'评论 '+(w.head.comments||'—'))
 return '<div class="row record"><div class="grow">'+button('detail',esc(page===6?w.idea||title(w):title(w)),w.id,'link')+(w.id.startsWith('topic:')?'':stamp(w.publishedAt))+'<div class="muted">'+(w.author?lens.cardAuthor(w.id,w.author)+' · ':'')+esc(fields.filter(Boolean).join(' · '))+'</div>'+evidence(visible.works.get(w.id))+pace(w)+lens.shareLine(w.id)+choices(w)+'</div>'+stats(w)+'<div class="flex">' +sourceAction(w)+(page===6?tag(w.status):track(w))+edit(w)+'</div></div>'
 }).join('')+(rows.length?'':'<div class="blank">没有符合当前条件的作品。'+button('go','去找选题 →',0,'link')+'</div>')
}
function trends(){
 const relevant=t=>within(t.firstSeen)&&/AI|大模型|智能体|豆包|剪辑|穿搭|穿什么|拍照|手势|跳舞|翻拍|仿妆|发型|特效|变装|挑战|转场|舞蹈|滤镜|改造|表情包|运镜|修图|配音|盘点|vlog|拍出|同款|翻唱|搞笑|婚纱|手绘|壁纸/i.test(t.name)
 const past=(data.pastTrends||[]).filter(relevant)
 const hot=data.trends.filter(relevant).sort((a,b)=>b.firstSeen-a.firstSeen||a.rank-b.rank)
 return douyinView('普通热榜 · '+(data.trends.length?time(data.trends[0].at)+' 采集 '+data.trends.length+' 项，展示 '+hot.length+' 项创作相关热点。':'等待更新。')+'首次监测指工作台第一次看到该话题，实际可能更早上榜。',link('https://www.douyin.com/hot','打开热榜'),timeFilter()+
 table(['话题','首次监测','榜位','上次榜位','热度','操作'],hot.map(t=>'<tr><td>'+link('https://www.douyin.com/search/'+encodeURIComponent(t.name),esc(t.name))+'</td><td>'+stamp(t.firstSeen,'发现')+'</td><td class="blue">'+t.rank+'</td><td>'+(t.old||'—')+'</td><td>'+esc(t.heat)+'</td><td>'+button('remix','改编为 AI 选题',t.rank)+'</td></tr>').join(''))+
 (past.length?'<details class="related"><summary>已离榜 · '+past.length+' 个历史话题</summary>'+table(['话题','首次监测','最后监测','最高榜位'],past.map(t=>'<tr><td>'+esc(t.name)+'</td><td>'+dateTime(t.firstSeen)+'</td><td>'+dateTime(t.lastSeen)+'</td><td>'+t.best+'</td></tr>').join(''))+'</details>':''))
}
function radar(){
 const r=data.radar,t=r.trend
 const rows=r.rows.filter(w=>visible.index.has(w)&&within(w.publishedAt)).sort(latestFirst)
 const info=t?esc(t.from+' 至 '+t.to+'　搜索指数均值 '+t.search.mean+'，环比 '+t.search.change+'　综合指数均值 '+t.total.mean+'，环比 '+t.total.change):'历史样本 · 具体统计区间见原始记录'
 const name=t=>{
 const short=t.name.split('#')[0].trim()||t.name
 return (t.id?link('https://www.douyin.com/video/'+t.id,esc(short.slice(0,45))):esc(short.slice(0,45)))+
 (t.labels?.includes('低粉爆款')&&t.labels?.includes('高完播率')?' '+tag('双标签'):'')
 }
 return douyinView('AI · '+(r.at?time(r.at):esc(r.date))+' 采集 · 按发布时间筛选，只有高完播率标签的作品还需满足爆款条件。',link('https://creator.douyin.com/creator-micro/creator-count/arithmetic-index','打开抖音指数'),timeFilter()+
 '<section class="lens index-board">'+lens.indexPanel()+button('demand','查看全部关联词与监控','','link')+'</section>'+coverage(rows)+
 '<div class="fan-index"><a href="#lowfans" class="fan-entry">AI 低粉爆款 · 近 30 天 '+fanHits.size+' 条 ↗</a> 低于 5,000 粉 · 至少 1 万赞 · 标题匹配 AI 应用</div>'+
 ['低粉爆款','高完播率'].map(k=>{
  const items=rows.filter(t=>t.tag===k)
  const tableHtml=table(['作品线索','发布时间','作者','时长','视频指数','粉丝','采集时间'],items.map(t=>'<tr><td>'+name(t)+evidence(visible.index.get(t))+'</td><td>'+stamp(t.publishedAt)+'</td>'+[t.author,t.len,t.score,t.fans,typeof t.observed==='number'?dateTime(t.observed):t.observed].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join(''))
  return k==='低粉爆款'?'<details class="related"><summary>抖音指数原始低粉标签 · '+items.length+' 条，其中低于 5,000 粉 '+items.filter(t=>countValue(t.fans)<5000).length+' 条</summary><p class="sub">按 AI 关键词返回，可能只带相关话题。视频指数不能当作赞数，原始标签仅供参考。</p>'+tableHtml+'</details>':'<h2 class="block">高完播率 · '+items.length+' 条</h2><p class="sub">需按题材和时长比较，短循环和连续剧情不直接用于 AI 教程。</p>'+tableHtml
 }).join('')+relatedWords())
}
const taskNames={bili:'B站搜索',fill:'补齐详情',x:'X · AI 选题',track:'重点作品复测',hot:'抖音热榜',discover:'核实 AI 关联作品',search:'关键词 AI 搜索',index:'抖音指数',own:'自有 AI 作品',expand:'关联词扩采',relations:'AI 关联词',velocity:'新作增速'}
function pushStatus(){
 const p=data.push
 if(!p)return ''
 const state=p.active?'已开启':p.configured?'已暂停':'未连接'
 const receipt=p.testing?'正在发送测试消息':p.result?esc(p.result)+' · '+time(p.attempted):'暂无推送记录'
 return '<section class="push-status"><div class="grow"><h2>飞书群预警 · '+state+'</h2><p class="sub">'+receipt+'</p></div>'+
 (p.configured&&!p.testing?button('test-push','发送测试消息'):'')+button('push','推送设置','','primary')+'</section>'
}
function pushSettings(){
 const p=data.push,c=p.options
 const hours=Array.from({length:24},(_,i)=>i)
 const opt=(key,label)=>'<label>'+label+'<select name="'+key+'">'+hours.map(i=>'<option value="'+i+'" '+(i===c[key]?'selected':'')+'>'+i+' 时'+'</option>').join('')+'</select></label>'
 show('<h2>飞书群预警</h2><p class="sub">由工作台服务器发送作品标题、作者、发布时间、采集时间、播放、点赞、分享、收藏、评论和链接。播放量未公开时不作估算。每天 '+workTimes+' 的采集结束后，比较同一作品上轮和本轮的读数。启用时跳过历史积压。</p>'+
 xPolicy()+'<form id="push-form" autocomplete="off"><label>群机器人 Webhook 地址<input name="hook" type="password" autocomplete="new-password" maxlength="240" '+(p.configured?'placeholder="已配置，留空保持原地址"':'required placeholder="粘贴飞书自定义机器人 Webhook 地址"')+'></label>'+
 '<h3>免打扰 · 北京时间</h3><div>'+opt('quietFrom','静音开始')+opt('quietTo','静音结束')+'</div>'+
 '<p class="sub">静音起止相同表示全天可发。静音期间跳过推送，结束后按最新数据判断。</p>'+
 '<div class="actions"><button type="submit" class="primary" value="on">保存并开启</button><button type="submit" value="off">保存并暂停</button></div></form>')
}
document.addEventListener('submit',e=>{
 if(e.target.id!=='push-form')return
 e.preventDefault()
 const {hook,...fields}=Object.fromEntries(new FormData(e.target))
 const options={...data.push.options,...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,Number(v)]))}
 load({op:'push',action:'save',active:e.submitter?.value==='on',hook,options})
})
let openLink=true
function showLink(){
 if(!openLink)return
 openLink=false
 if(!available(page))return
 if(['#watch','#comments','#demand'].includes(location.hash))lens.openGroup(location.hash.slice(1))
 if(location.hash==='#push'&&data.push)pushSettings()
 const bv=location.hash.match(/^#bili-(BV[A-Za-z0-9]{10})$/)
 if(bv){const item=work('b:'+bv[1]);return item?show(panel(item)):message('此视频不在库中')}
 const xid=location.hash.match(/^#x-(\d{18,20})$/)
 if(xid)return xDetail(work('x:'+xid[1]))
 const match=location.hash.match(/^#video-(\d{18,20})$/)
 if(!match)return
 const item=work(match[1])
 if(item)show(panel(item,true))
 else message('这条作品已不在工作台中')
}
function logs(){
 if(industry())return heading('本行业轮换采集 · 每天 '+workTimes,button('channel-edit','关键词与平台'))+table(['平台','关键词','最近查询','结果'],sites().flatMap(site=>channel.terms.map(t=>{
  const r=data.channelResults?.[site]?.find(row=>row.term.toLowerCase()===t.toLowerCase()),hit=!!r
  return '<tr><td>'+site+'</td><td>'+esc(t)+'</td><td>'+(hit?time(r.at):'—')+'</td><td>'+(hit?esc(r.detail):channel.paused?'已暂停':'暂无采集记录')+'</td></tr>'
 })))
 return heading((remote?'团队 · Mac 采集':'本机运行')+' · 每天 '+workTimes+' 采集作品与热度。北京时间，错过不补跑。',button('pause',data.paused?'恢复 Mac 定时':'暂停 Mac 定时'))+
 pushStatus()+table(['任务','采集时间 · UTC+8','下次运行'],data.schedule.map(s=>'<tr><td>'+taskNames[s.key]+'</td><td>'+workTimes+'</td><td>'+(data.paused||s.paused?'已暂停':time(s.next))+'</td></tr>').join(''))+
 '<div class="notice">采集只在 Mac 上执行。请保持 Mac 唤醒、Chrome 普通窗口打开并登录。晨报只读本地数据，刷新页面不会触发采集。<div class="flex">'+(remote?'验证请在采集端 Mac 上操作。':button('verify','打开 AI 搜索','search','link')+button('verify','打开创作者中心','index','link'))+'</div></div><h2 class="block">最近执行</h2>'+
 table(['来源','采集时间','触发','结果','明细'],data.runs.map(r=>'<tr><td>'+esc(r.task)+'</td><td>'+time(r.at)+'</td><td>'+esc(r.mode)+'</td><td class="'+(r.result==='成功'?'positive':'error')+'">'+esc(r.result)+'</td><td>'+esc(r.detail)+'</td></tr>').join(''))
}
function growthRows(){
 return data.works.filter(w=>accepted(w)&&within(w.publishedAt,ranges[4])&&freshRate(w)&&(w.velocity.likes!=null||w.velocity.saves!=null))
}
function growthTable(label,heads,rows,empty){
 if(!rows)return '<div class="blank">'+empty+'</div>'
 return '<div class="growth-table"><table aria-label="'+label+'"><thead><tr>'+heads.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'
}
function growthRow(w){
 const v=w.velocity,from=time(v.from),to=time(v.to)
 const interval=from+' → '+(from.slice(0,5)===to.slice(0,5)?to.slice(6):to)
 const speed=(key,label)=>'<td class="growth-value"><span class="cell-label">'+label+' / 小时</span><b>'+delta(v[key+'PerHour'])+'</b><small>变化 '+(v[key]==null?'—':increase(v[key]))+'</small></td>'
 const watching=w.watch?'已追踪':'追踪增长'
 const action='<button data-op="watch" data-id="'+esc(w.id)+'" aria-pressed="'+!!w.watch+'" title="'+(w.watch?'取消追踪':watching)+'">'+watching+'</button>'
 return '<tr><td><div class="work-title">'+button('detail',esc(title(w)),w.id,'link')+(isRising(w)?'<span class="signal">赞藏同涨</span>':'')+'</div>'+
 stamp(w.publishedAt)+evidence(visible.works.get(w.id))+'</td>'+speed('likes','赞')+speed('saves','藏')+
 '<td class="sample-window"><span class="cell-label">复测区间 · UTC+8</span><span>'+interval+'</span>'+button('history','查看快照',w.id,'link')+'</td><td>'+action+sourceAction(w)+'</td></tr>'
}
function growth(){
 const ranked=growthRows().sort(speedSort(speedKey))
 const tracked=data.works.filter(w=>w.watch)
 const updated=ranked.reduce((last,w)=>Math.max(last,w.velocity.to),0)
 const tabs=['likesPerHour','savesPerHour'].map((key,i)=>'<button data-op="speed" data-id="'+key+'" aria-pressed="'+(key===speedKey)+'">'+(i?'收藏增速':'点赞增速')+'</button>').join('')
 const manual=['作品','点赞','收藏','播放','赞变化','评变化','藏变化','间隔','操作']
 const manualRows=tracked.map(w=>{
  const values=[count(w,'likes'),count(w,'saves'),count(w,'plays'),delta(w.likesDelta),delta(w.commentsDelta),delta(w.savesDelta),w.minutes?w.minutes+' 分钟':'—']
  return '<tr><td>'+button('history',esc(w.author||title(w)),w.id,'link')+stamp(w.publishedAt)+'<small>采集 '+time(w.head.at)+'</small></td>'+
   values.map((value,i)=>'<td><span class="cell-label">'+manual[i+1]+'</span>'+value+'</td>').join('')+'<td>'+track(w)+sourceAction(w)+'</td></tr>'
 }).join('')
 return heading('每天 '+workTimes+' 复测近 3 天新作。显示最近 18 小时内测得的区间平均增速。',button('add','＋ 添加原作'))+timeFilter()+
 '<div class="growth-tools"><h2>新作增速 <small>'+ranked.length+' 条</small></h2><div class="chart-modes" role="group" aria-label="增速排序">'+tabs+'</div>'+
 '<p>赞藏同涨 '+ranked.filter(isRising).length+' 条'+(updated?' · 最近复测 '+time(updated):'')+' · 按实际间隔折算，缺少精确值时显示 —</p></div>'+
 growthTable('新作增速',['作品与发布时间','赞 / 小时','藏 / 小时','复测区间 · UTC+8','操作'],ranked.map(growthRow).join(''),'当前时段还没有可比较的复测记录。可切换发布时间或等待下一轮复测。')+
 '<section class="manual-growth"><div class="growth-tools"><h2>手动追踪 <small>'+tracked.length+' / 8</small></h2><p>随每日三轮采集复测。点击作品查看历史，取消追踪后仍保留快照。</p></div>'+
 growthTable('手动追踪',manual,manualRows,'暂未追踪作品。可点击「添加原作」或在增速榜中选择「追踪增长」。')+'</section>'
}
function review(){
 return heading('按时间码记录画面、原声与评论区观察。',link('/review','查看拆解示例'))+data.works.filter(w=>w.chapter&&w.chapter!=='h').map(w=>'<div class="row"><div class="grow"><h3>'+lens.cardAuthor(w.id,w.author)+' · '+esc(w.title)+'</h3>'+stamp(w.publishedAt)+'<p class="sub">'+esc(w.insight)+'</p></div>'+breakdown(w)+edit(w)+'</div>').join('')
}
const editChannelIcon=paths.push('M14 5l5 5M5 14L16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L10 19l-6 1z')-1
let snapshot,channel
const industry=()=>channel&&channel.id!=='ai'
const channelKey=d=>'topicdesk.channel.'+(d.account||'local')
const sites=()=>channel?.platforms||platforms
function chooseData(d,id){
 snapshot=d
 const plan=d.channelPlan
 if(!plan){data=d;channel=null;return}
 if(!id)try{id=localStorage.getItem(channelKey(d))}catch{}
 channel=plan.groups.find(g=>g.id===id)||plan.groups[0]
 const rows=channelRows(d,channel)
 data={...d,...rows}
 const all=[...data.works,...xRows(),...biliRows()]
 const ids=new Set(all.map(w=>w.id))
 if(d.selections)data.selections={...d.selections,picks:Object.fromEntries(Object.entries(d.selections.picks).filter(([k])=>ids.has(k)))}
 if(d.channelVersion!==plan.version)data.featured=null
 if(industry()){
  data.featured=d.channelVersion===plan.version?d.channelRanks?.[channel.id]:null
  data.own=data.search=data.related=data.radar=null
  data.termTrends=[];data.trends=[];data.pastTrends=[]
  const authors=new Set(all.map(w=>(isPost(w)?'X · @'+w.handle:(isBili(w)?'B站':'抖音')+' · '+w.author).toLowerCase()))
  if(d.insights)data.insights={...d.insights,authors:d.insights.authors.filter(k=>authors.has(k.toLowerCase()))}
  data.authorFeed={}
  data.bili={...data.bili,query:channel.terms.join(' / '),ids:(data.bili.ids||[]).filter(k=>ids.has(k))}
 }else if(data.related)data.related={...data.related,keywords:[...new Set([...channel.terms,...data.related.keywords])]}
}
function available(i){
 if(i===6)return sites().some(k=>k==='抖音'||k==='B站')
 if([1,2,3,4,5].includes(i)&&!sites().includes('抖音'))return false
 if(industry()&&[2,3,5].includes(i))return false
 return i===9?sites().includes('X'):i===10?sites().includes('B站'):true
}
function switchChannel(id){
 chooseData(snapshot,id)
 try{localStorage.setItem(channelKey(data),channel.id)}catch{}
 term=kind=keyword=previewId=xBoard=biliRoute=observer=watchPlatform=requestedQuery=''
 platform='全部平台';direction='全部方向';level='top';workFilters=null;searchOpen=false
 lens.resetFilters()
 biliQuery=channel.terms[0]
 history.replaceState(null,'',pageHashes[page])
 navigate();window.scrollTo(0,0)
}
const layersIcon=paths.push('M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5')-1
const switchIcon=paths.push('m8 9 4-4 4 4m-8 6 4 4 4-4')-1
function channelMenu(){
 let el=$('channels')
 if(!data.channelPlan){el?.remove();return}
 if(!el){
  el=document.createElement('div')
  el.id='channels'
  $('nav').before(el)
  el.innerHTML='<button type="button" id="channel-id" popovertarget="channel-list">'+icon(layersIcon)+'<span></span>'+icon(switchIcon)+'</button>'+
   '<div id="channel-list" popover aria-label="行业关键词"></div>'
  const list=$('channel-list')
  list.addEventListener('beforetoggle',e=>{
   if(e.newState!=='open')return
   const r=el.getBoundingClientRect()
   list.style.left=r.left+'px'
   list.style.top=r.bottom+6+'px'
  })
 }
 const trigger=$('channel-id'),list=$('channel-list')
 trigger.title=channel.name+' · 切换行业与管理关键词'
 trigger.setAttribute('aria-label','行业关键词 · '+channel.name)
 trigger.querySelector('span').textContent=channel.name+' 频道'
 const options=data.channelPlan.groups.map(g=>{
  const on=g.id===channel.id
  return '<button type="button" data-op="channel-pick" data-id="'+esc(g.id)+'" aria-pressed="'+on+'"><span>'+esc(g.name)+
   '<small>'+(g.paused?'已暂停 · ':'')+g.terms.length+' 个关键词 · '+g.platforms.join(' / ')+'</small></span>'+(on?icon(checkIcon):'')+'</button>'
 }).join('')
 const html='<div class="channel-label">行业关键词</div><div class="channel-options">'+options+'</div><div class="channel-commands">'+
  button('channel-edit',icon(editChannelIcon)+(data.canEditChannels?'编辑当前行业':'查看关键词'))+
  (data.canEditChannels?button('channel-new',icon(plusIcon)+'添加行业'):'')+'</div>'
 if(list.innerHTML!==html)list.innerHTML=html
}
function editChannel(create){
 const g=create?{name:'',id:'',terms:[],platforms:['抖音']}:channel
 const editable=data.canEditChannels
 const base=g.id==='ai'
 const info=create?'保存后按计划轮换关键词':data.channelVersion===data.channelPlan.version?'Mac 已同步':'等待 Mac 同步'
 const results=platforms.map(site=>{
  const r=data.channelResults?.[site]?.find(row=>g.terms.includes(row.term))
  if(!r||!g.platforms.includes(site)||!g.terms.includes(r.term))return ''
  return '<p>'+site+' · '+time(r.at)+' · '+esc(r.term)+'<br>'+esc(r.detail)+'</p>'
 }).join('')
 const label=create?'添加行业':editable?'编辑行业':'行业关键词'
 show('<h2 id="channel-title">'+label+'</h2><div class="channel-info">团队共用 · '+info+'</div>'+
 '<form id="channel-form"><fieldset '+(editable?'':'disabled')+'>'+
 '<label>行业名称<input name="group" required maxlength="20" value="'+esc(g.name)+'" placeholder="例如，短视频运营" '+(base?'readonly':'')+'></label>'+
 '<label><span>'+(base?'扩展关键词':'关键词')+'<small id="term-count" aria-hidden="true"></small></span>'+
 '<textarea name="terms" rows="3" placeholder="多个关键词用逗号或换行分隔" '+(base?'':'required')+'>'+esc(g.terms.slice(base?1:0).join('，'))+'</textarea></label>'+
 (base?'<small>始终保留主词 AI 和原有定向搜索。</small>':'')+
 '<fieldset class="platform-field"><legend>采集平台</legend><div class="site-checks">'+platforms.map(s=>'<label><input type="checkbox" name="site" value="'+s+'" '+(g.platforms.includes(s)?'checked':'')+'>'+s+'</label>').join('')+'</div></fieldset>'+
 '<label class="channel-auto"><span>定时采集<small>每天 '+workTimes+' 轮换关键词</small></span><input type="checkbox" name="active" role="switch" '+(g.paused?'':'checked')+'></label></fieldset>'+
 (results?'<details><summary>最近采集结果</summary>'+results+'</details>':'')+
 (editable?'<div class="actions"><button type="button" data-op="channel-close">取消</button><button class="primary" type="submit">保存并切换</button></div>':'<p>仅管理员可修改团队采集配置。</p>')+'</form>')
 const form=$('channel-form')
 const scheduleText=form.querySelector('.channel-auto small')
 const scheduleLabel=scheduleText.textContent
 form.elements.active.onchange=()=>{scheduleText.textContent=form.elements.active.checked?scheduleLabel:'已关闭，保留历史数据'}
 form.elements.active.onchange()
 const readTerms=()=>[...new Set([...(base?['AI']:[]),...form.elements.terms.value.split(/[,，、;；\n]/).map(t=>t.trim()).filter(Boolean)])]
 const count=()=>{
  const n=readTerms().length
  $('term-count').textContent=(base?n-1:n)+' / '+(base?29:30)
  form.elements.terms.setCustomValidity(n>30?'每组最多 30 个关键词':'')
 }
 form.elements.terms.oninput=count
 count()
 const version=data.channelPlan.version
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!editable||form.dataset.busy)return
  const input=new FormData(form),terms=readTerms()
  const payload={op:'channel',id:g.id,version,name:input.get('group').trim(),terms,platforms:input.getAll('site'),paused:!input.has('active')}
  const feedback=$('feedback')
  if(!terms.length||!payload.platforms.length){feedback.textContent='请填写关键词并勾选采集平台';return}
  form.dataset.busy='1'
  const submit=form.querySelector('[type=submit]')
  submit.disabled=true;submit.textContent='保存中…';feedback.textContent=''
  try{
   const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Desk-Account':data.account},body:JSON.stringify(payload)})
   const next=await response.json()
   if(!response.ok)throw Error(next.error||'保存失败，请刷新再试')
   ++requestNumber
   if(!form.isConnected||!modal.open){load();return}
   snapshot=next;modal.close();switchChannel(next.editedChannel)
   message('已保存 · 等待 Mac 同步')
  }catch(err){feedback.textContent=err.message||'网络异常，请重试'}
  finally{delete form.dataset.busy;submit.disabled=false;submit.textContent='保存并切换'}
 }
 if(create)form.elements.group.focus()
}
function channelSummary(){
 if(!channel)return ''
 const waiting=data.channelVersion!==data.channelPlan.version
 const state=data.demo?'演示数据':channel.paused?'已暂停':waiting?'等待 Mac 同步':data.paused?'定时已暂停':data.cloud&&!data.cloud.online?'Mac 离线':'Mac 已同步'
 const total=data.works.length+xRows().length+biliRows().length
 return '<section class="channel-summary">'+button('channel-edit',icon(editChannelIcon)+channel.terms.length+' 个关键词','','link')+
 '<span>'+total+(industry()?' 条库内匹配':' 条库内作品')+'</span><span>'+state+'</span></section>'
}

// The navigation hierarchy is stable even when a channel collects only one platform.
function navigation(active){
 const groups=[['发现',[0,1,9,10,4]],['创作与协作',[5,...(data.selections?[8,11]:[]),6,7]]]
 const counts={0:data.featured?.top??'—',1:visible.works.size,4:growthRows().length,6:data.works.filter(w=>w.status).length+lens.draftCount(),8:teamCount(),9:xRows().length,10:biliRows().length}
 const icons={1:douyinIcon,8:10,10:biliIcon,11:watchIcon}
 return groups.map(([label,ids])=>'<small>'+label+'</small>'+ids.map(i=>{
  const off=!available(i)&&i!==5
  const badge=off?'<span class="site-off">未开</span>':counts[i]!=null?'<span>'+counts[i]+'</span>':''
  return button('go',icon(icons[i]??i)+pages[i]+badge,i,i===active?'on':'')
 }).join('')).join('')
}
function channelEmpty(){
 const site=page===9?'X':page===10?'B站':'抖音'
 const enabled=sites().includes(site)
 const title=enabled?'本频道暂无'+pages[page]:'本频道未开启'+site+'采集'
 const desc=enabled?'切换到 AI 频道可查看已有的'+pages[page]+'。':data.canEditChannels?'在「编辑行业」里勾选'+site+'，即可加入定时采集。':'可联系管理员开启该平台。'
 const action=enabled?button('channel-pick','切换到 AI 频道','ai'):button('channel-edit',data.canEditChannels?'配置采集平台':'查看采集配置')
 const empty='<div class="channel-empty"><h2>'+title+'</h2><p>'+desc+'</p>'+action+'</div>'
 return douyinTab(page)?douyinView('','',empty):heading('')+empty
}

function render(){
 if(industry()&&[lowKind,'自有作品','本轮 AI 搜索'].includes(kind))kind=''
 channelMenu()
 now=Date.now()
 visible=shortlist(data,now)
 fanHits=new Map()
 for(const w of data.works){
  const hit=lowFanHit(w,now)
  if(hit)fanHits.set(w.id,hit)
 }
 lens.update(data,page,now,render,show,openWork,message,records=>{snapshot.creative=records;requestNumber++})
 if($('signout'))$('signout').hidden=!data.account
 $('refresh').hidden=false
 if(page===10&&!Object.hasOwn(biliSort,order)&&!['最新发布','选中人数'].includes(order))order='收藏最多'
 if((page===8||page===11)&&!data.selections)page=1
 if(page!==10)searchOpen=false
 if(page!==11){observer='';watchPlatform=''}
 content.classList.toggle('team-view',page===8)
 const dy=douyinTab(page),navPage=dy?1:page
 const focusedTab=document.activeElement?.closest('.dy-tabs')
 const changedTab=$('nav').querySelector('.on')?.dataset.id!==String(navPage)
 $('nav').innerHTML=navigation(navPage)
 const studioEntry=data.studioRole?button('studio',icon(studioIcon)+'创作复盘<small>'+(data.studioRole==='reader'?'只读':'→')+'</small>','','studio-entry'):''
 if(studioEntry)$('nav').insertAdjacentHTML('beforeend',studioEntry)
 const active=$('nav').querySelector('.on')
 if(active){
  active.setAttribute('aria-current','page')
  if(changedTab&&innerWidth<=940)$('nav').scrollLeft=active.offsetLeft-($('nav').clientWidth-active.offsetWidth)/2
 }
 const ok=industry()?null:data.runs.find(r=>r.result==='成功'&&r.task!=='选题分析'&&r.task!==taskNames.bili&&!r.task.startsWith('X ·')&&!['飞书封面','推特双语卡片'].includes(r.task))
 document.title='云途 · '+(channel?.name||'AI')+' 选题工作台 · '+(dy?'抖音 · '+dy.label:pages[page])
 const c=data.cloud,offline=c&&!c.online
 const hold=page===9&&data.x?.paused
 const status=data.demo?'演示数据':offline?'采集端离线':data.paused?'定时已暂停':data.x?.paused?'抖音定时运行中':'Mac 定时运行中'
 const updated=industry()?null:page===10?data.bili?.at:page===9?data.x?.lastSuccess:ok?.at
 $('summary').innerHTML='<strong>'+(page===10?'B站':page===9?'X':page===8||page===11?'团队':page===0?'全平台':'抖音')+' / '+esc(channel?.name||'AI')+' 频道</strong><span>'+dateTime(now)+' UTC+8</span>'+
  (data.busy?'<span class="live-task positive">正在执行 '+esc(data.busy)+'</span>':'')+
  (data.me?'<span>当前身份 · <b>'+esc(data.selections.names[data.me])+'</b></span>':'')
 $('refresh').innerHTML=icon(8)+'刷新数据'
 $('refresh').title='重新读取工作台数据，不触发采集'
 const failed=industry()?'':['AI 搜索','抖音指数',...(data.x?.paused?[]:[taskNames.x])].filter(k=>data.runs.find(r=>r.task===k||k===taskNames.x&&r.task==='X · 单组测试')?.result==='未更新').join('、')
 const info=data.demo?'未开启采集':offline?'团队 · '+time(c.stamp)+' 快照':c?.pending?'待同步 '+c.pending+' 项':failed?failed+' 未更新':data.x?.paused?'X 采集已暂停':c?'团队 · 采集端在线':'查看更新记录'
 $('health').innerHTML=studioEntry+button('go','<div><i class="dot '+(offline||data.paused?'off':'')+'"></i>'+status+'<small>'+info+'</small></div>',7)
 content.dataset.page=page
 // The detail pane starts in row two. Keep channel information outside the feed grid.
 document.querySelector('main>.channel-summary')?.remove()
 content.insertAdjacentHTML('beforebegin',channelSummary())
 content.innerHTML=available(page)?[home,library,trends,radar,growth,review,library,logs,choiceList,xPage,biliPage,watchPage][page]():channelEmpty()
 if($('results')||$('xresults'))results()
 if(dy&&focusedTab)$('dy-tab-'+page)?.focus({preventScroll:true})
 if(!hold&&updated&&!data.busy)$('summary').insertAdjacentHTML('beforeend','<span class="last-read">'+(page===9?'最近读取 ':'最近采集 ')+time(updated)+'</span>')
 showLink()
}
let loadingChoice=false,requestNumber=0
async function load(payload,background=false){
 if(loadingChoice)return
 const sequence=++requestNumber
 const selecting=payload?.op==='select'
 const refocus=selecting&&document.activeElement?.matches('.story-head .quick:focus-visible')
 const detail=selecting&&modal.open&&sheet.querySelector('.pickbox')?.dataset.work===payload.id
 const wasMine=selecting&&picked(work(payload.id)).includes(data.me)
 if(selecting){
 loadingChoice=true
 document.querySelectorAll('[data-op=select],.pickcta:not(:disabled),.pickbox textarea').forEach(b=>{b.dataset.busy='1';b.disabled=true})
 }
 try{
 const res=await fetch('/api',payload?{method:'POST',headers:{'Content-Type':'application/json',...(data?.account?{'X-Desk-Account':data.account}:{})},body:JSON.stringify(payload)}:{})
 if(remote&&(res.status===401||res.status===409)){location.reload();return}
 const next=await res.json()
 if(remote&&data&&next.account&&next.account!==data.account){location.reload();return}
 if(sequence!==requestNumber)return
 if(!res.ok)throw Error(next.error||'请求失败')
 if(background&&($('take-editor')?.open||document.activeElement?.closest('.take-shelf')))return
 if(background&&modal.open){
  fetchChart(sheet.querySelector('.trajectory'))
  const box=sheet.querySelector('.pickbox')
  if(box&&next.selections){
   const item=work(box.dataset.work)
   if(item){
    data.selections=next.selections
    const team=box.querySelector('.pickteam'),html=whoPicked(item)
    if(team.innerHTML!==html)team.innerHTML=html
   }
  }
  return
 }
 if(background&&(document.activeElement?.closest('.lens-tools,[data-monitor],#watch-form')||document.activeElement?.closest('.pickbox')||document.activeElement===$('term')||document.activeElement===$('bili-query')&&!requestedQuery||content.querySelector('details[open]')))return
 if(background&&Date.now()-now<60000&&JSON.stringify(next)===JSON.stringify(data))return
 if(selecting)draftNotes.delete(payload.id)
 if(requestedQuery&&!next.bili?.pending&&next.bili?.query===requestedQuery){
  if(page===10)biliRoute=next.bili.failed&&!next.bili.ids.length?'':'last'
  requestedQuery=''
 }
 chooseData(next);render()
 if(selecting){
  if(refocus&&document.activeElement===document.body)content.querySelector('.quick[data-id="'+CSS.escape(payload.id)+'"]')?.focus({preventScroll:true})
  const msg=payload.selected?(wasMine?'留言已保存':'已加入我的选中库'):'已取消选中'
  if(detail&&modal.open&&sheet.querySelector('.pickbox')?.dataset.work===payload.id){
   sheet.querySelector('.pickbox').outerHTML=choiceDetail(work(payload.id))
   const feedback=$('feedback')
   feedback.className='positive'
   feedback.textContent=msg
   sheet.querySelector('.pickbox').after(feedback)
   sheet.querySelector('.pickbox .pickstate .link,.pickbox .pickcta')?.focus({preventScroll:true})
  }else message(msg)
  return
 }
 if(payload){modal.close();message(payload.op==='biliSearch'?'搜索已提交给 Mac，结果会自动显示':payload.op==='push'&&payload.action==='test'?'已提交测试，等待飞书回执':payload.op==='verify'?'已在 Chrome 打开':'已保存')}
 }catch(e){if(!data)content.innerHTML='<div class="blank">服务暂时不可用，正在重连…</div>';else message(e.message)}
 finally{
 if(selecting){
 loadingChoice=false
 document.querySelectorAll('[data-busy]').forEach(b=>{delete b.dataset.busy;b.disabled=false})
 }
 }
}
const hotId=t=>'topic:'+t.name
function editor(w){
 show('<h2>选题与脚本</h2><p class="sub">'+esc(title(w))+'</p><div class="block"><label>制作状态　'+dropdown('status',states,w.status||'待拍')+'</label></div><label class="block" style="display:block">拍摄脚本 / 发布复盘<textarea id="notes" rows="12" maxlength="8000">'+esc(w.notes||[w.idea,w.draft||data.scripts[w.chapter]||w.insight].filter(Boolean).join('\n\n'))+'</textarea></label><div class="actions">'+button('save','保存到我的选题',w.id,'primary')+(w.status?button('remove','移出选题，保留笔记',w.id):'')+'</div>')
}
document.addEventListener('click',e=>{
 if(!modal.open&&!e.target.closest('dialog,#focus,.watch-faces,a,button,input,textarea,select,label,summary,[contenteditable]')&&!getSelection()?.toString()){
  const story=e.target.closest('[data-story]')
  // On phones only explicit controls should navigate. Leave the card surface for scrolling.
  if(story&&(e.pointerType==='touch'||matchMedia('(max-width:1040px), (pointer:coarse)').matches))return
  if(story&&(!story.classList.contains('selected')||!$('focus')?.getClientRects().length))preview(story.dataset.story)
  else dismissPreview()
  if(story)return
 }
 const b=e.target.closest('[data-op]');if(!b)return
 const {op,id}=b.dataset,w=work(id)
 if(op==='channel-close')return modal.close()
 if(op==='channel-new'||op==='channel-edit'||op==='channel-pick'){
  $('channel-list')?.hidePopover()
  $('channel-id')?.focus({preventScroll:true})
  if(op==='channel-pick'){if(id!==channel.id)switchChannel(id);return}
  return editChannel(op==='channel-new')
 }
 if(op==='studio')return openStudio()
 if(op==='push')pushSettings()
 if(op==='test-push')show('<h2>向已配置的飞书群发送一条连接测试？</h2><p class="sub">群成员将收到测试提示和工作台链接。</p>'+button('send-test','确认发送','','primary'))
 if(op==='send-test'){b.disabled=true;load({op:'push',action:'test'}).finally(()=>b.disabled=false)}
 if(op==='xrules'&&industry())return show('<h2>X 关键词采集</h2><p>轮换搜索近 24 小时的帖子。沿用点赞与收藏门槛，以 Chrome 读到的公开数据为准。</p>')
 if(op==='xrules')show('<h2>'+(data.x?.paused?'X 采集已暂停':'X 选题与飞书提醒')+'</h2><p>每天北京时间 '+workTimes+' 各一轮。通过已登录 X 的 Chrome 普通窗口，四个板块各搜索一次，不翻页，每轮最多另查两条详情。遇到登录、验证或限流提示会停止本轮 X 采集。</p><h3>入库条件</h3><p>4 小时内至少 180 赞，4 至 24 小时至少 300 赞。近一天达到 120 赞且 100 收藏也可入库。</p><h3>实测增速</h3><p>两次采集相隔 5 分钟至 18 小时，按实际差值计算每小时平均增量。仅展示近 24 小时发布、最近 18 小时内复测的增速。未读到浏览量时不估算。</p><h3>数据范围</h3><p>保留近半年最多 1,800 条。点击标题查看采样区间。</p>'+xPolicy())
 if(op==='bili-search'){
  searchOpen=$('bili-entry').hidden
  $('bili-entry').hidden=!searchOpen
  if(!data.bili?.pending&&!data.bili?.failed&&data.busy!==taskNames.bili)document.querySelector('.bili-state').hidden=!searchOpen
  b.setAttribute('aria-expanded',String(searchOpen))
  b.textContent=searchOpen?'收起搜索':'＋ 搜索 B 站'
  if(searchOpen)$('bili-query').focus()
 }
 if(op==='xfast'){ranges[9]=24;order=order===id?'最新发布':id;render();document.querySelector('.xbar [data-id="'+id+'"]')?.focus({preventScroll:true})}
 if(op==='xdetail')xDetail(w)
 if(op==='demand')lens.openGroup('demand')
 if(op==='rankRules')featureRules()
 if(op==='level'){level=id;previewId='';render();content.querySelector('[data-op="level"][aria-pressed="true"]').focus({preventScroll:true})}
 if(op==='compare'&&w)show(detailHead(w)+comparison(w)+chartBox(w.id))
 if(op==='overview')show(page===9?'<h2>X 数据概览</h2>'+overview()+'<p>'+xStatus()+'</p>':'<h2>抖音数据概览</h2>'+overview()+'<p>当前时间范围内有 '+(data.own?.rows.filter(w=>visible.own.has(w)&&within(w.publishedAt)).length||0)+' 条自有作品</p>'+(data.search?'<p>AI 主词周榜采集于 '+time(data.search.at)+'</p>':''))
 if(op==='rules')rules()
 if(op==='speed'){speedKey=id;render();content.querySelector('[data-op="speed"][aria-pressed="true"]').focus({preventScroll:true})}
 if(op==='dy-tab'||op==='go'&&id==='3'){switchDouyin(Number(id));return}
 if(op==='keyword'){history.pushState(null,'','#works');page=1;previewId='';keyword=id;term='';kind='';order='最新发布';ranges[1]=rankHours;render();window.scrollTo(0,0)}
 if(op==='period'){
 if(page===9&&Number(id)!==24&&xKeys[order])order='最新发布'
 ranges[page]=Number(id);previewId='';render()
 content.querySelector('[data-op="period"][aria-pressed="true"]')?.focus({preventScroll:true})
 }
 if(op==='go'||op==='leads'){previewId=''
 if(id==='1'&&b.closest('#nav')&&douyinTab(page)){switchDouyin(1);return}
 const nextPage=op==='go'?Number(id):1
 history.replaceState(null,'',pageHashes[nextPage])
 if(!douyinTab(nextPage))workFilters=null
 keyword='';if(page===0&&b.closest('.heading')&&id==='1')ranges[1]=ranges[0];page=nextPage;kind=op==='leads'?'AI 关联':'';term='';order=page===8?'最近选中':page===1||page===9?'最新发布':'最新入库';render();window.scrollTo(0,0)}

 if(op==='preview')preview(id)
 if(op==='watch-member'||op==='watch-author'){
  if(op==='watch-member'){kind=id;observer='';watchPlatform='';term='';render()}
  else{observer=id;watchResults()}
  content.querySelector('[data-op="'+op+'"][data-id="'+CSS.escape(id)+'"]')?.focus({preventScroll:true})
 }
 if(op==='member'){kind=id;results();document.querySelector('.members [aria-pressed=true]')?.focus({preventScroll:true})}
 if(op==='pickSave'&&data.me){
  const note=b.closest('.pickbox').querySelector('textarea').value.trim()
  load({op:'select',id,selected:true,note})
 }
 if(op==='select'&&data.me){
  const selected=!picked(w).includes(data.me)
  if(!selected&&(choiceNotes(w)[data.me]||draftNotes.get(id))&&!confirm('取消选中会同时移除你的留言，确定取消吗？'))return
  load({op,id,selected})
 }
 if(op==='detail')show(panel(w,true))
 if(op==='watch')load({op:'save',id,watch:!w.watch})
 if(op==='draft')show('<h2>拍摄脚本</h2><pre>'+esc(w.draft||data.scripts[w.chapter])+'</pre>'+edit(w))
 if(op==='history')show('<h2>'+esc(title(w))+'</h2>'+stamp(w.publishedAt)+chartBox(w.id)+'<div class="actions">'+orig(w)+edit(w)+'</div>')
 if(op==='ownChart'){
  const own=data.own.rows.find(r=>r.historyId===id)
  if(own)show('<h2>'+esc(own.title)+'</h2>'+stamp(own.publishedAt)+chartBox(id))
 }
 if(op==='edit')editor(w)
 if(op==='save'||op==='remove')load({op:'save',id,status:op==='remove'?'':$('status').value,notes:$('notes').value})
 if(op==='add')show('<h2>添加到增长追踪</h2><label>抖音原作链接<input id="url" type="url" placeholder="https://www.douyin.com/video/…"></label><div class="actions">'+button('insert','加入追踪','','primary')+'</div>')
 if(op==='insert')load({op:'add',url:$('url').value.trim()})
 if(op==='pause')load({op,value:!data.paused})
 if(op==='verify'&&!remote)load({op,key:id})

 if(op==='remix'){
 const t=data.trends.find(t=>t.rank===+id)
 const pitch=/穿搭|发型|仿妆|改造/.test(t.name)?'把同一份素材分别交给 AI 和朋友做造型。先展示两套方案，让观众盲选，再揭晓设计者。':'让 AI 和我各写一版 10 秒分镜，用同一部手机拍两遍。先放 A、B 两版，再揭晓方案来源，观众投票。'
 const notes=work(hotId(t))?.notes||'挑战一下「'+t.name+'」，你能猜出哪版是 AI 想的吗？\n\n'+pitch+'\n\n拍摄前复核热度与参与规则。'
 show('<h2>'+esc(t.name)+'</h2><small>普通热榜 · 第 '+id+' 名 · '+time(t.at)+'</small><textarea aria-label="改编脚本" id="notes" maxlength="8000" rows="8">'+esc(notes)+'</textarea>'+button('topic','保存改编',id,'primary'))
 }
 if(op==='topic')load({op,rank:+id,at:data.trends[0].at,notes:$('notes').value})
})
document.addEventListener('input',e=>{
 const box=e.target.closest('.pickbox')
 if(!box||e.target.tagName!=='TEXTAREA')return
 const w=work(box.dataset.work)
 const note=choiceNotes(w)[data.me]||''
 draftNotes.set(w.id,e.target.value)
 box.querySelector('.pickcta').disabled=picked(w).includes(data.me)&&e.target.value.trim()===note
})
document.addEventListener('input',e=>{if(e.target.id==='term'){term=e.target.value;results()}})
document.addEventListener('change',e=>{
 if(e.target.id==='watch-platform'){watchPlatform=e.target.value;observer='';watchResults();return}
 if(e.target.id==='fan-limit'){fanLimit=Number(e.target.value);previewId='';results();return}
 if(e.target.id==='work-group'){
  if(page===9)xBoard=e.target.value
  if(page===10)biliRoute=e.target.value
  previewId='';results()
 }
 if(e.target.id==='choiceClock'){choiceClock=e.target.value;render();$('choiceClock').focus({preventScroll:true})}if(e.target.id==='keyword'){keyword=e.target.value;results()}if(e.target.id==='kind'){kind=e.target.value;if(kind==='自有作品'){order='最新发布';keyword=''}if(page===1){
 if(fanMode()){keyword='';order='赞粉比最高';fanLimit=5000;previewId='';lens.resetFilters()}
 else if(order==='赞粉比最高')order='最新发布'
 history.replaceState(null,'',worksHash(kind))
 if(kind==='本轮 AI 搜索'){keyword='';ranges[1]=168;order='点赞最多'}
 render();$('kind').focus({preventScroll:true})
}else results()}if(e.target.id==='order'){order=e.target.value;if(page===9&&xKeys[order]){ranges[9]=24;render()}else results()}})
$('refresh').onclick=()=>load()
document.addEventListener('change',e=>{
 const id=e.target.id
 if(id==='direction'||id==='platform'){
  if(id==='direction')direction=e.target.value
  else platform=e.target.value
  previewId='';render();$(id).focus({preventScroll:true})
 }
})
const pageHashes=['#today',...douyinTabs.map(tab=>tab.hash),'#growth','#review','#mine','#updates','#choices','#x','#bili','#watching']
const route={'#lowfans':1,...Object.fromEntries(pageHashes.map((hash,id)=>[hash,id])),'#push':7,'#own':1,'#search':1}
function navigate(){
 const from=page
 if(location.hash==='#featured'){level='top';platform='全部平台';direction='全部方向';ranges[0]=rankHours}
 if(!douyinTab(from))workFilters=null
 if(from===1)workFilters={term,kind,keyword,order,previewId,fanLimit,hash:worksHash(kind)}
 openLink=true
 previewId=''
 keyword=''
 page=location.hash.startsWith('#bili-')?10:location.hash.startsWith('#x-')?9:location.hash.startsWith('#video-')?1:route[location.hash]||0
 const restoring=[2,3].includes(from)&&location.hash===workFilters?.hash
 if(!restoring&&location.hash==='#search')ranges[1]=168
 kind=location.hash==='#search'?'本轮 AI 搜索':location.hash==='#own'?'自有作品':''
 term=''
 order=page===8?'最近选中':page===9?'最新发布':page===1?(kind==='本轮 AI 搜索'?'点赞最多':'最新发布'):'最新入库'
 if(!restoring&&location.hash==='#lowfans'){
  kind=lowKind;order='赞粉比最高';ranges[1]=rankHours;fanLimit=5000
 }
 if(restoring){
  ;({term,kind,keyword,order,previewId,fanLimit}=workFilters)
 }
 if(from===1&&page===1&&!restoring)lens.resetFilters()
 if(location.hash==='#x-growth'){ranges[9]=24;order='浏览增速'}
 if(data)render()
}
navigate()
window.addEventListener('hashchange',navigate)
load();setInterval(()=>{if(!document.hidden&&(!modal.open||sheet.querySelector('.pickbox,.trajectory')))load(null,true)},8000)

if(remote)window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
