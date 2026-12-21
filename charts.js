import {countValue} from './quality.js'

const hour=3600000
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=(n,digits=2)=>n.toLocaleString('en-US',{maximumFractionDigits:digits})
const stamp=at=>new Date(at+8*hour).toISOString().slice(0,19).replace('T',' ')
const span=ms=>ms==null?'—':ms<1000?ms+' 毫秒':ms<60000?fmt(ms/1000,1)+' 秒':ms<3600000?Math.floor(ms/60000)+' 分 '+Math.floor(ms/1000%60)+' 秒':Math.floor(ms/hour)+' 小时 '+Math.floor(ms/60000%60)+' 分'
const rounded=v=>/[万亿]/.test(v)
const def=(n,unit='',approx=false)=>Number.isFinite(n)?{n,unit,approx}:null
const label=(v,signed=false)=>!v?'—':(v.approx?'≈':'')+(signed&&v.n>0?'+':'')+(v.raw??fmt(v.n,v.unit?3:2))+v.unit
function difference(a,b){
 if(!a||!b)return null
 const approx=a.approx||b.approx
 if(approx&&a.n===b.n)return null
 return def(a.n-b.n,a.unit?' 个百分点':'',approx)
}
function cell(value){
 const v=def(countValue(value),'',rounded(value))
 if(v?.approx)v.raw=value
 return v
}
const group=r=>r.id.startsWith('x:')?'X':r.source.includes('搜索')?'搜索':r.source
// Values are measured independently. A missing read never resets a counter.
export function historySeries(rows){
 const last=new Map(),pairs=new Map()
 return [...rows].sort((a,b)=>a.at-b.at).map(r=>{
  const g=group(r),values={},fields={}
  for(const key of ['likes','views','saves','comments','shares','follows','coins','danmaku'])values[key]=cell(r[key])
  const {likes,views}=values
  values.ratio=likes&&views?.n>0?def(100*likes.n/views.n,'%',likes.approx||views.approx):null
  const pair=pairs.get(g)
  if(values.ratio){
   if(pair){
    const dl=difference(likes,pair.likes),dv=difference(views,pair.views)
    if(dl&&dv?.n>0)values.interval=def(100*dl.n/dv.n,'%',dl.approx||dv.approx)
   }
   pairs.set(g,{likes,views,at:r.at})
  }
  for(const [key,current] of Object.entries(values)){
   const tag=g+':'+key,prior=last.get(tag)
   const change=difference(current,prior?.value)
   const elapsed=prior?r.at-prior.at:null
   const speed=change&&elapsed>0?def(change.n*hour/elapsed,change.unit,change.approx):null
   const growth=change&&!change.unit&&prior.value.n>0?def(100*change.n/prior.value.n,'%',change.approx):null
   fields[key]={current,previous:prior?.value,base:prior?.at,change,elapsed,speed,growth}
   if(current)last.set(tag,{at:r.at,value:current})
  }
  return {...r,fields,pairAt:pair?.at}
 })
}
const colors=v=>v?.n>0?'positive':v?.n<0?'drop':''
const changeText=v=>'<span class="'+colors(v)+'">'+esc(label(v,true))+'</span>'
const tick=n=>Math.abs(n)>=1e8?fmt(n/1e8,3)+'亿':Math.abs(n)>=1e5?fmt(n/10000,3)+'万':fmt(n,3)
function graph(points,mode,active,name){
 const usable=points.filter(p=>p.value)
 if(!usable.length)return '<p class="no-plot">'+(points.some(p=>p.current)?'暂无可比较的两次读数，或显示精度不足。':'这段时间没有可用的'+name+'数据。')+'</p>'
 const values=usable.map(p=>p.value.n)
 let min=Math.min(...values),max=Math.max(...values)
 if(mode!=='current'){min=Math.min(0,min);max=Math.max(0,max)}
 if(min===max){max+=1;min=Math.max(0,min-1)}
 const start=points[0].at,end=points.at(-1).at
 const x=t=>start===end?500:(t-start)*1000/(end-start)
 const y=n=>100-(n-min)*100/(max-min)
 const ticks=[max,min<0&&max>0?0:(max+min)/2,min]
 const axes=ticks.map(n=>'<div class="axis'+(n===0?' zero':'')+'" style="top:'+y(n)+'%"><span>'+tick(n)+'</span></div>').join('')
 let path='',prev,markers='',areas='',segment='',firstX
 function finish(){
  if(segment)areas+=segment+'L'+x(prev.at)+' 100L'+firstX+' 100Z'
  segment=''
 }
 for(const p of points){
  if(!p.value)continue
  const u=x(p.at),v=y(p.value.n)
  if(mode==='current'){
   if(!prev||group(prev)!==group(p)){finish();firstX=u}
   const piece=(segment?'L':'M')+u+' '+v
   path+=piece
   segment+=piece
  }else path+='M'+u+' '+y(0)+'V'+v
  if(usable.length<=100||p.at===active)markers+='<i class="dotpoint'+(p.at===active?' active':'')+'" style="left:'+u/10+'%;top:'+v+'%"></i>'
  prev=p
 }
 finish()
 const date=t=>stamp(t).slice(end-start>=24*hour?5:11,end-start<60000?19:16)
 return '<div class="plot"><div class="graph" role="img" aria-label="'+name+'，'+usable.length+' 个数据点，具体数值见下方明细">'+axes+
 '<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="growthShade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".19"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs><path style="fill:url(#growthShade);stroke:none" d="'+areas+'"/><path d="'+path+'" vector-effect="non-scaling-stroke" stroke-width="'+(mode==='current'?2:Math.max(2,Math.min(9,210/usable.length)))+'"/></svg>'+
 '<i class="cursor" style="left:'+x(active)/10+'%"></i>'+markers+
 '<div class="axis-time"><span>'+date(start)+'</span>'+(end-start>300000?[1,2,3].map(i=>'<span class="middle" style="left:'+i*25+'%">'+date(start+(end-start)*i/4)+'</span>').join(''):'')+(start!==end?'<span>'+date(end)+'</span>':'')+'</div></div></div>'
}
export const chartBox=id=>'<section class="trajectory" aria-label="增长趋势" data-history="'+esc(id)+'"><p class="muted">正在读取历史数据…</p></section>'
const controls=(values,selected,op)=>values.map(([k,l])=>'<button type="button" data-chart="'+op+'" data-value="'+k+'" aria-pressed="'+(k===selected)+'">'+l+'</button>').join('')
const detailCell=(text,cls='')=>'<td class="'+cls+'">'+text+'</td>'
function render(box){
 const s=box.state
 const {rows,key,mode,period,source}=s
 if(!rows.length){
  box.innerHTML='<h3>增长趋势</h3><p class="no-plot">等待首次有效采集。</p>'
  return
 }
 const isX=rows[0].id.startsWith('x:'),views=isX?'浏览':'播放'
 const metrics=[['likes','点赞'],['views',views],['saves','收藏'],['shares',isX?'转帖':'分享'],['comments',isX?'回复':'评论'],['ratio','点赞率'],['follows','涨粉']]
 if(rows[0].id.startsWith('b:'))metrics.splice(-1,1,['coins','投币'],['danmaku','弹幕'])
 const name=metrics.find(([k])=>k===key)[1]
 const modes=[['current','累计'],['change','增量'],['speed','每小时']]
 if(key==='ratio')modes[0][1]='比率'
 const candidates=rows.filter(r=>!source||group(r)===source)
 const points=candidates.filter(r=>!+period||r.at>=Date.now()-period*hour).map(r=>({...r,...r.fields[key],value:r.fields[key][mode]}))
 const point=points.find(p=>p.at===s.active)||points.findLast(p=>p.value)||points.findLast(p=>p.current)||points.at(-1)
 s.points=points
 s.currentAt=point?.at
 const groups=[...new Set(rows.map(group))]
 let html='<div class="chart-head"><h3>增长趋势</h3><small>'+points.length+' 次采样 · 北京时间</small>'+
 (groups.length>1?'<select data-opt="source" aria-label="采样来源"><option value="">全部来源</option>'+groups.map(g=>'<option '+(g===source?'selected':'')+'>'+esc(g)+'</option>').join('')+'</select>':'')+
 '<select data-opt="period" aria-label="图表时间范围">'+[['0','全部时间'],['24','近 24 小时'],['168','近 7 天']].map(([k,v])=>'<option value="'+k+'" '+(k===period?'selected':'')+'>'+v+'</option>').join('')+'</select><div class="chart-modes">'+controls(modes,mode,'mode')+'</div></div>'+
 '<div class="chart-metrics">'+controls(metrics,key,'metric')+'</div>'
 if(!point){box.innerHTML=html+'<p class="no-plot">该时间范围没有采样，试试全部时间。</p>';return}
 const current=point.fields[key],index=points.indexOf(point)
 const approx=points.some(p=>p.current?.approx)
 const prevPoint=points[index-1]
 const missing=key==='follows'?'平台未提供这条作品带来的新增关注，无法计算涨粉增量。':key==='ratio'?'需要同次取得点赞和非零'+views+'量。':'平台在所选时段内未提供此项读数。'
 const valid=points.some(p=>p.current)
 const score=point.value?label(point.value,mode!=='current'):'—'
 html+='<div class="chart-canvas"><div class="chart-summary"><div><small>'+name+' · '+modes.find(m=>m[0]===mode)[1]+'</small><b>'+esc(score)+'</b></div>'+
 (current.change?'<span>较上次 '+changeText(current.change)+(current.growth?' （'+changeText(current.growth)+'）':'')+'</span>':'')+'</div>'+
 (valid?graph(points,mode,point.at,name):'<div class="no-plot">'+missing+'</div>')+
 '</div><div class="chart-moment"><button data-chart="prev" aria-label="上次采样" '+(!index?'disabled':'')+'>‹</button><div><strong>'+stamp(point.at)+'</strong> · '+esc(point.source)+
 '<div class="muted">间隔 '+span(prevPoint?point.at-prevPoint.at:null)+'　'+(/搜索|自有/.test(point.source)?'批次':'采集')+'耗时 '+span(point.ms)+'</div></div>'+
 '<button data-chart="next" aria-label="下次采样" '+(index===points.length-1?'disabled':'')+'>›</button></div>'
 if(valid)html+='<div class="readout">'+[['上次',esc(label(current.previous))],['本次',esc(label(current.current))],['净增',changeText(current.change)],[key==='ratio'?'区间点赞率':'增长率',key==='ratio'?esc(label(point.fields.interval?.current)):changeText(current.growth)]].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'
 if(!s.active&&point!==points.at(-1))html+='<p class="muted baseline">最近一次采样缺少此项数据，已定位至上次有效读数。</p>'
 if(current.base&&current.current)html+='<p class="muted baseline">对比 '+stamp(current.base)+' · 相隔 '+span(current.elapsed)+'</p>'
 const tip=key==='ratio'?'点赞率 = 同次点赞 ÷ '+views+'。区间点赞率 = 净增点赞 ÷ 净增'+views+'，仅在'+views+'增加时计算。变化按百分点显示。':'增长率 = 净增 ÷ 上次读数。每小时按两次有效读数的实际间隔折算。'
 html+='<p class="muted guide">'+(valid?tip:'')+(approx?' 万、亿为平台约数，推算值用 ≈ 标记，相同约数不计为零增长。':'')+'</p>'
 html+='<details class="read-log snapshot-log" '+(s.snapshotOpen?'open':'')+'><summary>本次各项变化 · '+stamp(point.at).slice(5)+'</summary>'+
 '<div class="scroll"><table><thead><tr><th>指标</th><th>上次</th><th>本次</th><th>净增</th><th>对比时长</th><th>每小时</th></tr></thead><tbody>'+
 metrics.map(([k,l])=>{
  const f=point.fields[k]
  return '<tr>'+detailCell(l)+detailCell(esc(label(f.previous)))+detailCell(esc(label(f.current)))+detailCell(changeText(f.change))+detailCell(f.current?span(f.elapsed):'—')+detailCell(changeText(f.speed))+'</tr>'
 }).join('')+'</tbody></table></div></details>'
 const list=points.map((p,i)=>({p,i})).reverse()
 html+='<details class="read-log" '+(s.open?'open':'')+'><summary>逐次采样明细 · '+name+'</summary><p class="muted">点击时间查看该次数据。按同来源上一条有效数据比较，间隔为相邻采样的时间差。搜索与自有作品记录整批耗时，— 表示无数据或不可计算。</p>'+
 '<div class="scroll"><table><thead><tr>'+['采样时间','来源','间隔','耗时','上次','本次','净增',key==='ratio'?'区间点赞率':'增长率','每小时','对比时长','点赞率'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+
 list.map(({p,i})=>'<tr '+(p.at===point.at?'class="highlight"':'')+'>'+detailCell('<button class="link" data-chart="point" data-value="'+p.at+'">'+stamp(p.at)+'</button>')+detailCell(esc(p.source))+detailCell(span(i?p.at-points[i-1].at:null))+detailCell(span(p.ms))+detailCell(esc(label(p.previous)))+detailCell(esc(label(p.current)))+detailCell(changeText(p.change))+detailCell(key==='ratio'?esc(label(p.fields.interval?.current)):changeText(p.growth))+detailCell(changeText(p.speed))+detailCell(span(p.elapsed))+detailCell(esc(label(p.fields.ratio.current)))+'</tr>').join('')+'</tbody></table></div></details>'
 box.innerHTML=html
}
function draw(box,focus){
 const previous=box.querySelector('.read-log:not(.snapshot-log) .scroll')
 const scroll=[previous?.scrollLeft||0,previous?.scrollTop||0]
 box.state.open=box.querySelector('details:not(.snapshot-log)')?.open??box.state.open
 box.state.snapshotOpen=box.querySelector('.snapshot-log')?.open??box.state.snapshotOpen
 render(box)
 const area=box.querySelector('.read-log:not(.snapshot-log) .scroll')
 if(area){area.scrollLeft=scroll[0];area.scrollTop=scroll[1]}
 if(focus)box.querySelector(focus)?.focus({preventScroll:true})
}
function wire(box){
 box.onchange=e=>{
  const opt=e.target.dataset.opt
  if(!opt)return
  box.state[opt]=e.target.value
  box.state.active=null
  draw(box,'[data-opt="'+opt+'"]')
 }
 box.onclick=e=>{
  const s=box.state,b=e.target.closest('[data-chart]'),plot=e.target.closest('.graph')
  if(plot){
   const rect=plot.getBoundingClientRect(),first=s.points[0].at
   const target=first+(s.points.at(-1).at-first)*(e.clientX-rect.left)/rect.width
   const nearest=s.points.filter(p=>p.value).reduce((best,p)=>Math.abs(p.at-target)<Math.abs(best.at-target)?p:best)
   s.active=nearest.at
   draw(box)
   return
  }
  if(!b)return
  const {chart,value}=b.dataset
  if(chart==='retry')return fetchChart(box)
  if(chart==='metric'){s.key=value;s.active=null}
  if(chart==='mode'){s.mode=value;s.active=null}
  if(chart==='point')s.active=+value
  if(chart==='prev'||chart==='next'){
   const i=s.points.findIndex(p=>p.at===s.currentAt)
   const row=s.points[(i<0?s.points.length-1:i)+(chart==='prev'?-1:1)]
   if(!row)return
   s.active=row.at
  }
  const focus='[data-chart="'+chart+'"]'+(value?'[data-value="'+value+'"]':'')
  draw(box,focus)
 }
}
export async function fetchChart(box){
 if(!box||box.loading)return
 if(!box.state){
  box.state={key:'likes',mode:'current',period:'0',source:'',rows:[]}
  wire(box)
 }
 box.loading=true
 try{
  const res=await fetch('/history/'+box.dataset.history,{signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw Error()
  const rows=await res.json()
  if(!box.isConnected||!Array.isArray(rows))throw Error()
  const s=box.state
  if(rows.length!==s.rows.length||!box.querySelector('.chart-head')){
   s.rows=historySeries(rows)
   draw(box)
  }
  box.querySelector('.stale')?.remove()
 }catch{
  const error='<div class="stale error">历史读取失败'+(box.state.rows.length?'，已保留之前的数据':'')+'。<button class="link" data-chart="retry">重新加载</button></div>'
  if(!box.state.rows.length)box.innerHTML=error
  else if(!box.querySelector('.stale'))box.insertAdjacentHTML('beforeend',error)
 }finally{box.loading=false}
}
