import {dramaReason} from './drama.mjs'
import {countValue,rankHours} from './quality.js'

const H=3600000
export const focusTerms=['豆包使用教程','大模型实测对比','AI获客转化','AI工具实战','AI商业思维','AI商业逻辑','AI智能体工作流','AI线下课','AI获客','AI培训复盘','AI线下课招生','豆包办公提效','AI变现案例','DeepSeek提示词','AI企业培训','AI一人公司','AI私域成交','AI实战训练营','AI销售自动化','AI编程零基础']
export function queries(raw=[]){
 const usable=raw.filter(t=>/智能体|模型|教程|办公|工具|编程|工作流|变现|商业|获客|提示词|培训|DeepSeek|Codex|ChatGPT|Gemini|Claude/i.test(t)&&!dramaReason({title:t})&&!/剧|写真|换装|特效|动漫/.test(t))
 return [...new Set(['AI',...focusTerms,...usable])]
}
const topics=[
 ['课程转化',/线下.{0,10}(?:课|营|培训|实训|实战)|AI培训|实训营|实战营|训练营|招生|卖课|教学设计|知识付费|公开课|内训|企业培训|课程转化|线下培训|课程设计|课程营销|course sales/i],
 ['商业变现',/商业|商单|变现|创业|一人公司|赚钱|盈利|获客|开发客户|没客户|找客户|客户开发|生意|赚到|赔钱|独立站|SEO优化|赚了|赚美|财富|红利|一人企业|超级组织|出海|资本为何|副业|卖铲子|带货|销售|私域|成交|引流|电商|接单|经营|定价|收入|营收|降本|成本|提效|企业落地|\bbusiness\b|monetiz|\bsales\b|marketing|revenue|pricing|startup|enterprise/i],
 ['工具实操',/教程|手把手|保姆级|实操|实战|教学|怎么用|用法|技巧|提示词|工作流|自动化|工具|办公|编程|智能体|剪辑|课件|一键|零基础|教你|搭建|实测|指南|操作电脑|使用方法|PPT|excel|workflow|how to|tutorial|prompt|use case|coding|agent|step.by.step|build (an?|your)|automate|spreadsheet/i],
 ['大模型',/大模型|模型|发布|推理|算力|智能体|黄仁勋|奥特曼|达里奥|Anthropic|OpenAI|DeepMind|LLMs?|models?|reasoning|inference|token|chatgpt|claude|GPT[- .]?\d|Gemini|DeepSeek|Codex|千问|kimi|豆包更新/i]
]
export function focus(w){
 if(dramaReason(w))return
 const title=(w.title||'').split('#')[0]
 const text=[title,w.titleZh,w.text].filter(Boolean).join(' ')
 const ai=/\bAI\b|AI[工具写做大电课智商办教变编产绘短创视自]|人工智能|大模型|智能体|提示词|豆包|即梦|可灵|千问|元宝|OpenAI|GPT|DeepSeek|Claude|Anthropic|Gemini|Codex|WorkBuddy|OpenClaw|LLMs?|Kimi|Seedance|Cursor|NotebookLM|Coze|扣子|DeepMind|AIGC|黄仁勋|达里奥|奥特曼/i
 if(/欢迎咨询|招生中|开班在即|开课啦|实战开营了|开放.{0,6}名额/.test(title)&&!/复盘|反馈|测评|避坑|拆解/.test(title))return
 if(/我他妈|暴力破解|漏洞挖掘|搞笑段子|赌博|搞笑配音|电影级还原|全片使用|全集纯享/.test(text))return
 if(!ai.test([text,w.title].join(' ')))return
 if(/漫剧|短剧|动漫|动画|剧情|正片|第.{1,4}集|纯享|合集|全集|连载|大结局|番外|微电影|全片由|短片|(?:^|[^a-z])EP\s*\d|整活|鬼畜|搜打撤|虐剪|春晚|换装|写真|特效|兔兔舞|恶搞|梗图|搞笑|二创/i.test(w.title+' '+text)&&
    !/制作教程|制作流程|教学|制作成本|商业模式|变现|接单|拆解|工作流|手把手|教你|实操教程/.test(title))return
 if(/AI全民制作人|AI月月抢位赛|AI创造公开赛|AI创作浪潮/.test(w.title)&&!/教程|工作流|教学|实操|实测|营销数据库|获客|用AI.+做|我用AI/.test(title))return
 const primary=[title,w.titleZh].filter(Boolean).join(' ')
 if(/获客|AI培训|线下课|课程营销|商业思维|变现|客户开发|企业培训/i.test(w.title)&&!topics.slice(0,2).some(([,re])=>re.test(primary)))return /AI培训|线下课|课程营销|企业培训/i.test(w.title)?'课程转化':'商业变现'
 return (topics.find(([,re])=>re.test(primary))||topics.find(([,re])=>re.test(text)))?.[0]
}
const keys=['likes','comments','shares','saves','views']
const weights=[.1,.4,.25,.25]
const cmp=(a,b)=>b.score-a.score||b.v[1]-a.v[1]||a.id.localeCompare(b.id)
function percentiles(group,get,set){
 const a=group.filter(x=>Number.isFinite(get(x))).sort((a,b)=>get(a)-get(b))
 for(let i=0,j;i<a.length;i=j){
  for(j=i+1;j<a.length&&get(a[j])===get(a[i]);j++);
  for(let k=i;k<j;k++)set(a[k],(i+j)/2/a.length)
 }
}
export function featured(d,history,now=Date.now(),industry=false){
 const all=[d.works.filter(w=>/^\d{18,20}$/.test(w.id)),d.x?.rows||[],d.bili?.rows||[]]
 const valid=[],pool=[]
 let at=0,expired=0
 for(const [i,rows] of all.entries())for(const w of rows){
  const h=w.head||{}
  if(!Number.isFinite(w.publishedAt)||w.publishedAt>now||now-w.publishedAt>rankHours*H){expired++;continue}
  const v=keys.map(k=>countValue(k==='views'?(i===1?h.viewAt===h.at?h.views:null:h.plays):h[k]))
  if(!v.slice(0,4).every(Number.isFinite)||!h.at)continue
  at=Math.max(at,h.at)
  const category=industry?w.keywords[0]:focus(w)
  const x={id:w.id,i,category,v,to:h.at,p:[],speed:[],bonus:0}
  valid.push(x)
  if(!category)continue
  pool.push(x)
  const prev=history(w.id,h.at).find(r=>r.at<=h.at-300000&&(i===1?r.source.startsWith('X '):r.source===h.source)&&keys.slice(0,4).some(k=>countValue(r[k])!=null))
  if(!prev)continue
  x.from=prev.at
  x.before=keys.map(k=>prev[k])
  x.delta=keys.map((k,j)=>{
   const a=countValue(prev[k]),b=v[j]
   if(a==null||b==null)return null
   if(/[万亿]/.test(String(prev[k])+String(h[k]))){
    if(a===b)return null
    ;(x.approx??=[]).push(j)
   }else x.speed[j]=(b-a)*H/(h.at-prev.at)
   return b-a
  })
 }
 for(let i=0;i<3;i++){
  const group=pool.filter(x=>x.i===i)
  for(let j=0;j<5;j++){
   percentiles(group,x=>x.v[j],(x,p)=>x.p[j]=p)
   const recent=group.filter(x=>at-x.to<=24*H&&x.to-x.from<=24*H&&Number.isFinite(x.speed[j]))
   if(recent.length>=3)percentiles(recent,x=>x.speed[j],(x,p)=>{
    if(x.speed[j]>0)x.bonus+=4*(j===4?.2:weights[j]*(x.v[4]!=null ? .8 : 1))*Math.max(0,2*p-1)
   })
  }
 }
 for(const x of pool){
  x.interaction=100*weights.reduce((n,w,j)=>n*x.p[j]**w,1)
  x.score=x.base=x.p[4]==null?x.interaction:100*(x.interaction/100)**.8*x.p[4]**.2
 }
 pool.sort(cmp)
 const min=industry&&pool.length?1:0
 const key=Math.max(min,Math.round(pool.length/5)),top=Math.max(min,Math.round(key/5))
 const items=pool.slice(0,key)
 for(const [n,x] of items.entries()){
  x.first=n+1
  x.score+=x.bonus
  delete x.speed
 }
 items.sort(cmp)
 return {version:1,at,total:all.flat().length,expired,valid:valid.length,eligible:pool.length,key,top,items}
}
