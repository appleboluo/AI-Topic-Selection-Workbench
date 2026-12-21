// Age is recalculated from publication, even for offline snapshots.
const hour=3600000
export const rankHours=30*24
export const tiers=[
 [3,100,'3 小时内'],[6,300,'3–6 小时'],[12,500,'6–12 小时'],[24,1000,'12–24 小时'],
 [72,3000,'1–3 天'],[168,5000,'3–7 天'],[rankHours,10000,'7–30 天']
]
export function countValue(raw){
 const m=String(raw??'').trim().match(/^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?([万亿]?)$/)
 if(!m||m[2]&&!m[3])return
 const n=Number(m[1].replaceAll(',','')+'.'+(m[2]||'0'))*({万:1e4,亿:1e8}[m[3]]||1)
 if(Number.isSafeInteger(Math.round(n)))return Math.round(n)
}
export function freshRate(w,now,maxAgeHours=2){
 const v=w.velocity
 return !!v&&Number.isFinite(v.from)&&Number.isFinite(v.to)&&v.from>=w.publishedAt&&
  now-w.publishedAt<=72*hour&&v.to<=now&&now-v.to<=maxAgeHours*hour&&
  v.to-v.from>=300000&&v.to-v.from<=18*hour
}
export function qualifyVideo(w,now,lowFan=false){
 const age=(now-w.publishedAt)/hour
 if(!Number.isFinite(w.publishedAt)||age<0||age>rankHours||w.id?.startsWith('topic:'))return
 const [,min,window]=tiers.find(([h])=>age<=h)
 const likes=countValue((w.head||w).likes), saves=countValue((w.head||w).saves)
 const reasons=[]
 if(likes>=min)reasons.push(window+' ≥ '+min.toLocaleString('en-US')+' 赞')
 const v=w.velocity
 if(freshRate(w,now)&&Number.isSafeInteger(v.likes)&&v.likes*hour>300*(v.to-v.from)){
  reasons.push('实测增速 > 300 赞/小时')
 }
 if(likes>0&&saves>100&&saves*5>likes)reasons.push('高收藏 · 收藏赞比 '+(saves*100/likes).toFixed(1)+'%')
 if(lowFan)reasons.push('抖音指数 · 低粉爆款')
 if(reasons.length)return reasons
}
const lowTag=r=>r.tag==='低粉爆款'||r.labels?.includes('低粉爆款')
function signature(w,title){
 if(!w.author||!title||/(?:…|\.\.\.)$/.test(title))return
 return JSON.stringify([w.author,title,w.publishedAt])
}
export function shortlist(data,now){
 const works=new Map(),own=new Map(),index=new Map()
 const byTitle=new Map(), lowFan=new Set(), matched=new Map()
 for(const w of data.works){
  const key=signature(w,w.title)
  if(key)byTitle.set(key,byTitle.has(key)?null:w.id)
 }
 for(const r of data.radar?.rows||[]){
  if(!Number.isFinite(r.publishedAt)||r.publishedAt>now||now-r.publishedAt>rankHours*hour)continue
  // Ambiguous titles must never transfer the exception between videos.
  const id=r.id||byTitle.get(signature(r,r.name))
  if(id&&lowTag(r))lowFan.add(id)
  matched.set(r,id)
 }
 for(const w of data.works){
  const reasons=qualifyVideo(w,now,lowFan.has(w.id))
  if(reasons)works.set(w.id,reasons)
 }
 for(const w of data.own?.rows||[]){
  const reasons=qualifyVideo(w,now)
  if(reasons)own.set(w,reasons)
 }
 for(const [r,id] of matched){
  const reasons=qualifyVideo(r,now,lowTag(r))||works.get(id)
  if(reasons)index.set(r,reasons)
 }
 return {works,own,index}
}

// Attach only qualified public video IDs to the cloud snapshot. No personal notes.
export function pushPool(data,now){
 const {works}=shortlist(data,now)
 const result=[]
 for(const w of data.works){
  if(!works.has(w.id)||!/^\d{18,20}$/.test(w.id)||now-w.publishedAt>72*hour)continue
  const v=w.velocity, measured=freshRate(w,now)
  const speed=k=>measured&&Number.isSafeInteger(v[k])?v[k]*hour/(v.to-v.from):null
  result.push({id:w.id,likes:countValue(w.head.likes),saves:countValue(w.head.saves),
   likeSpeed:speed('likes'),saveSpeed:speed('saves'),measured:measured?v.to:null})
 }
 return result
}

// The index label is a discovery source. The independent AI shortlist needs
// positive evidence in the work itself, a fan count and observed engagement.
const creatorTopics=[
 ['获客与变现',/获客|引流|变现|接单|商单|成交|副业|赚钱|私域|客户开发|一人公司|创业|带货|营销|电商|商业模式|商业思维|商业逻辑|降本增效/],
 ['教学与培训',/企业内训|线下课|训练营|培训|招生|课程设计|备课|课件/],
 ['自动剪辑',/自动剪辑|自动剪片|粗剪|连接剪映|剪辑工作流/],
 ['提示词与编程',/提示词|编程|写代码|做游戏|代码生成|开发应用|自动建模|搭建网站|vibe.?coding/i],
 ['工具与工作流',/工作流|办公|智能体|自动化|手把手|教程|教学|实操|用法|怎么用|生产力|指令|插件|提效|搭建|安装|部署|工作模式|电脑端体验|操作电脑|做表格|做PPT|技能包|skills?\b/i],
 ['模型与实测',/实测|测评|评测|测试|对比|基准|模型发布|新模型|模型更新|推理能力|上下文|模型能力|模型训练|模型原理|生成效果|准确率|幻觉|模拟盘|技术解读/]
]
export function lowFanHit(w,now){
 const fans=countValue(w.fans),likes=countValue(w.head?.likes)
 if(!(fans>=0&&fans<5000&&likes>=10000)||!w.author||!/^\d{18,20}$/.test(w.id))return
 if(!Number.isFinite(w.publishedAt)||w.publishedAt>now||now-w.publishedAt>rankHours*hour)return
 const raw=(w.title||'').normalize('NFKC')
 // Remove hashtag tokens, but keep text following them.
 const text=raw.replace(/#[^\s#]+/gu,' ').replace(/\s+/g,' ').trim()
 if(!text||/漫剧|短剧|小剧场|大结局|连续剧|剧情|全[篇片].{0,10}(?:制作|创作|生成)|人机恋|换脸|名场面|仿妆|鬼畜|卡点舞|搞笑段子|特效同款/.test(raw))return
 const tool=text.match(/(?<![a-z])ai(?:gc)?(?![a-z])|人工智能|大模型|智能体|豆包|即梦|可灵|千问|通义|元宝|灵光|智谱|文心一言|海螺AI|扣子|OpenAI|(?:Chat)?GPT|DeepSeek|Claude|Anthropic|Gemini|Codex|WorkBuddy|OpenClaw|Kimi|Seedance|Cursor|NotebookLM|Coze|DeepMind|Midjourney|ComfyUI|Stable Diffusion|Grok|通义万相|Qwen|Manus/i)
 if(!tool)return
 for(const [topic,pattern] of creatorTopics){
  const use=text.match(pattern)
  if(use&&use[0]!==tool[0])return {topic,fans,likes,ratio:fans?likes/fans:null,proof:tool[0]+' · '+use[0]}
 }
}

// A search hit can belong to several channels. Keep the canonical work and history shared.
export function channelRows(d,g){
 const ai=g.id==='ai'
 const terms=g.terms.map(t=>[t,t.toLowerCase()])
 function select(site,rows=[]){
  if(!g.platforms.includes(site))return []
  return rows.flatMap(w=>{
   const keys=new Set((w.keywords||[]).map(t=>t.toLowerCase()))
   const text=[w.title,w.text,w.titleZh,w.textZh].filter(Boolean).join(' ').toLowerCase()
   const hits=terms.filter(([,k])=>keys.has(k)||text.includes(k)).map(([t])=>t)
   if(ai)return w.kind!=='关键词搜索'&&!w.industryOnly||hits.length?[w]:[]
   return hits.length?[{...w,keywords:hits,kind:site==='抖音'?'关键词搜索':w.kind}]:[]
  })
 }
 return {works:select('抖音',d.works),x:{...d.x,rows:select('X',d.x?.rows)},bili:{...d.bili,rows:select('B站',d.bili?.rows)}}
}
