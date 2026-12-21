import {countValue} from './quality.js'
export const workHours=[10, 12, 20]
export const workTimes=workHours.map(h=>String(h).padStart(2,'0')+':00').join('、')
const platforms=['抖音','X','B站']
const hour=3600000
export function series(w,now=Date.now()){
 const raw=w.hist.filter(h=>h.at<=now&&h.at>=now-72*hour&&(w.i===0?h.source==='详情':w.i===2?h.source==='B站详情':h.source.startsWith('X ')))
 const metrics=['views','likes','saves','comments','shares']
 const parts=metrics.map((key,i)=>{
  const arr=[]
  for(const h of raw.slice().reverse()){
   if(h[key]==null||h[key]===''||arr.length&&arr.at(-1)[0]-h.at<300000)continue
   if(!/^\d+$/.test(String(h[key])))break
   arr.push([h.at,Number(h[key])])
  }
  return {i,arr:arr.reverse()}
 })
 const s=parts[0].arr.length>=2?parts[0]:parts.find(p=>p.arr.length>=3)||parts.find(p=>p.arr.length>=2)||parts.find(p=>p.arr.length)||parts[0]
 const a=s.arr
 const rates=a.slice(1).map(([t,n],i)=>(n-a[i][1])*hour/(t-a[i][0]))
 let status='待复测'
 const last=rates.at(-1),prior=rates.at(-2)
 if(a.length===2)status='仅一段'
 if(a.length>=3){
  if(last<0||prior<0)status='有回落'
  else if(last===0&&prior===0)status='持平'
  else if(last>prior*1.2)status='加速'
  else if(last<prior*.8)status='放缓'
  else status='平稳'
 }
 return {a,metric:s.i,rates,status,stale:a.length>0&&now-a.at(-1)[0]>18*hour}
}
export function trendState({a,stale,status}){
 if(stale)return '样本过时'
 if(a.length<2)return '待复测'
 if(a.slice(-3).some((p,i,b)=>i&&p[0]-b[i-1][0]>18*hour))return '长间隔'
 return a.length===2?'两次采样':status
}
const audience=[
 ['宝妈 / 家长',/宝妈|带娃|家长|育儿|亲子|辅导作业|孩子|小孩|小朋友|父母|家庭教育|绘本|早教|parents?\b|kids?\b/i],
 ['都市白领',/职场|办公|会议|汇报|周报|打工人|上班|workbuddy|操作电脑|电脑操作|效率|Excel|PPT|自动化|文档|邮件|管理项目|工作助理|豆包工作|AI助理|表格|工作流|桌面助理|office|spreadsheet|presentation|workflows?|computer use/i],
 ['大学生 / 求职者',/大学|求职|简历|实习|找工作|应届|学生|校园|名校|毕业|就业|求职者|面试|秋招|考研|答辩|student|internship|resume/i],
 ['创作者 / 运营',/剪辑|剪映|短视频|自媒体|博主|视频|文案|创作|海报|素材|人像|剪片|拍摄|生图|摄影|口播|图文|小红书|创意|播放量|完播率|creator|film|video|storyboard/i],
 ['创业者 / 商家',/商业|变现|获客|创业|经营|赚钱|销售|定价|客户|成交|营收|接单|副业|生意|开店|商家|初创|私域|老板|MVP|startup|founder|business|revenue/i],
 ['技术从业者',/代码|编程|开发|软件|算法|架构|推理|搭建|程序员|开源|工程师|推理成本|github|python|coding|API\b|developer|programming|open.source|inference|benchmark/i],
 ['培训讲师',/课程|教学|授课|实训|培训|讲师|训练营|通识课|教研|教案|备课|网课|招生|课件|instructor|teacher|workshop/i],
 ['零基础学习者',/入门|初学|初级|小白|基础教程|从零|手把手|保姆级|零基础|新手|学不会|怎么用|怎么学|系统学|不会用|如何使用|基础条件|beginner|getting started|tutorial/i],
 ['中小学教师',/老师|教师|小学|初中|高中|课堂|学科|试卷|作业批改|班主任|备课|教学设计|教案|课件|classroom/i],
 ['研究生 / 科研人员',/硕士|博士|研究生|读博|论文|文献|科研|实验室|学术|研究员|数学系|arxiv|researchers?|our paper|phd\b|scientists?/i],
 ['企业管理者',/企业|老板|团队|组织管理|战略|降本|管理者|管理层|业务流程|商业模式|公司管理|效率提升|创始人|CEO|enterprise|leadership|founder/i],
 ['销售 / 客户经理',/获客|销售|客户|成交|招商|私域|转化率|线索跟进|客资|salesforce|\bcrm\b|outreach|sales team/i],
 ['电商卖家 / 主播',/电商|卖家|店铺|带货|直播间|主图|商品图|选品|挂车|橱窗|淘宝|独立站|网店|跨境|shopify|e-commerce/i],
 ['实体店主',/实体店|门店|本地生活|同城|美业|餐饮|到店|咖啡店|民宿|美甲|小店|线下获客/],
 ['自由职业者',/自由职业|一人公司|私单|接单|副业|项目交付|外包|兼职|独立开发|freelanc|solopreneur/i],
 ['设计师 / 摄影师',/设计师|修图|调色|摄影|视觉设计|人像|生图|海报|写真|美工|出图|image generat|photoshop|figma|graphic design/i],
 ['产品经理 / 独立开发者',/原型|产品经理|独立开发|产品设计|做.{0,3}(游戏|网站|应用)|开发者|上线产品|Vibe.?cod|MVP|prototype|product manager|build.{0,15}app/i],
 ['游戏玩家 / 游戏开发者',/游戏|模拟器|竞技场|宝可梦|跑刀|roblox|gameplay|gaming|video game|unity引擎/i],
 ['音乐人 / 音频创作者',/作曲|音乐|唱歌|乐队|音乐人|配乐|音频|音效|lyria|suno|music|soundtrack/i],
 ['财务 / 数据分析师',/财务|数据分析|报表|会计|造价|对账|透视表|excel|电子表格|spreadsheet|data analys/i],
 ['大模型应用开发者',/大模型|智能体|模型部署|多模态|模型评测|工作流|知识库|提示词|多智能体|推理模型|多模型|agents?\b|\bLLMs?\b|model context|model eval|GPT-?\d|Claude Code|Codex|OpenClaw/i],
 ['AI 产品体验者',/新功能|内测|上线|公测|首发|发布|更新|体验|实测|工具推荐|功能对比|新模型|豆包|Gemini|Anthropic|Claude|ChatGPT|OpenAI|DeepSeek|即梦|WorkBuddy|roll(?:ing)? out|introducing/i]]
// Scenario matches suggest possible customers. They are never viewer demographics.
const scenarios=[
 [/获客|私域|引流|客户|营销|转化|成交|线索|销售|品牌|营销|marketing|sales\b/i,'销售 / 客户经理','实体店主','创业者 / 商家','创作者 / 运营'],
 [/直播|商品|试衣|换装|穿搭|带货|电商|网店|主图|服装|服饰/,'电商卖家 / 主播','设计师 / 摄影师','实体店主','创作者 / 运营'],
 [/家长|宝妈|家庭|孩子|儿童|小学|作业|育儿|中考|高考/,'宝妈 / 家长','中小学教师','培训讲师'],
 [/考研|科研|论文|研究|博士|硕士|数学|research|paper\b/i,'研究生 / 科研人员','大学生 / 求职者','培训讲师','技术从业者'],
 [/面试|就业|简历|实习|招聘|找工作|裁员|转行|替代|岗位|学历|应届|jobs?\b/i,'大学生 / 求职者','都市白领','企业管理者','培训讲师'],
 [/课程|课堂|线下课|培训|讲师|授课|教学|招生|学习|入门|新手|小白|自学|教程|保姆级|零基础/,'零基础学习者','培训讲师','大学生 / 求职者','都市白领'],
 [/报价|对账|表格|Excel|财务|报表|数据分析|金融|会计|造价|计算器|股票|投资|资本|泡沫|财富|finance|invest/i,'财务 / 数据分析师','企业管理者','都市白领','创业者 / 商家'],
 [/变现|副业|接单|兼职|收入|赚|红利|一人公司|独立创业|商业思维|赚钱|创业|商业模式|startup|business|monetiz/i,'创业者 / 商家','自由职业者','创作者 / 运营','企业管理者'],
 [/语音|声音|唱歌|配音|音乐|歌曲|歌词|乐队|音色|音效|作曲|lyria|suno|music|audio|voice/i,'音乐人 / 音频创作者','创作者 / 运营','自由职业者','设计师 / 摄影师'],
 [/游戏|模拟器|玩家|宝可梦|三角洲|互动玩法|黑神话|排位|竞技场|跑刀|game\b|gaming/i,'游戏玩家 / 游戏开发者','产品经理 / 独立开发者','技术从业者','创作者 / 运营'],
 [/视频|剪辑|画面|拍照|拍摄|照片|动画|变装|素材|绘画|特效|剪映|美工|摄影|转场|即梦|生图|图片|画质|写真|摄影|视觉|海报|图像|视频模型|pixverse|kling|seedance|veo\b|image|video/i,'创作者 / 运营','设计师 / 摄影师','自由职业者','电商卖家 / 主播'],
 [/智能体|工作流|插件|模型部署|API\b|开发|代码|开源|编程|算法|安全|隐私|网络防御|deepseek|jepa|codex|github|agent|coding|security|open.source/i,'大模型应用开发者','技术从业者','产品经理 / 独立开发者','研究生 / 科研人员'],
 [/办公|工作|自动|电脑|PPT|文档|助理|周报|工作台|会议|汇报|workbuddy|computer|office|workflow/i,'都市白领','企业管理者','产品经理 / 独立开发者','培训讲师'],
 [/公司|管理|趋势|企业|组织|战略|行业|产业|创始人|老板|访谈|CEO|founder/i,'企业管理者','创业者 / 商家','产品经理 / 独立开发者'],
 [/模型|智能|GPT|Claude|Gemini|豆包|千问|OpenAI|Anthropic|发布|上线|实测|体验|model\b/i,'AI 产品体验者','产品经理 / 独立开发者','大模型应用开发者','技术从业者']
]
const heatPattern=/大语言模型|人工智能|豆包|智能体|大模型推理|大模型|深度求索|即梦|通义千问|千问|机器学习|英伟达|具身智能|元宝AI|可灵AI|文心一言|提示词|AI编程|(?<![a-z])(?:AI(?:GC)?|ChatGPT|OpenAI|Gemini|Claude|DeepSeek|JEPA|OpenClaw|Codex|GPT(?:-?\d+(?:\.\d+)?)?|Anthropic|Kimi|Sora|Astra|Seedance|Midjourney)(?![a-z])/gi
export function hotTerms(name){
 return [...new Set((String(name).match(heatPattern)||[]).map(t=>/^ai$/i.test(t)?'AI':t))]
}
export function infer(w,quotes){
 const contexts=[['标题',[w.titleZh,w.title]],['正文',[w.textZh,w.text,w.desc]],['评论',quotes]]
 const found=new Map()
 for(const [source,parts] of contexts){
  for(const [label,re] of audience){
   if(found.has(label))continue
   const hits=parts.filter(s=>s&&re.test(s))
   if(!hits.length)continue
   if(source==='评论'&&hits.length===1&&!/怎么|我|能不能|想|孩子|请问|需要|有没|吗|？|\?/.test(hits[0]))continue
   found.set(label,[label,hits[0].match(re)[0],source])
  }
 }
 const text=[w.titleZh,w.title,w.textZh,w.text,w.desc,w.category,w.board].filter(Boolean).join(' ')
 const suggest=(role,why,level)=>{if(!found.has(role)&&found.size<3)found.set(role,[role,why,level])}
 for(const [re,...roles] of scenarios){
  const clue=text.match(re)?.[0]
  if(clue)for(const role of roles)suggest(role,clue,'场景推测')
 }
 // For vague titles use explicitly marked test audiences, not asserted matches.
 if(text.trim()&&text!=='未命名'){
  const trials=w.board==='科研突破'?['研究生 / 科研人员','技术从业者','大模型应用开发者']:w.board==='大佬言论'||w.board==='深度访谈'?['企业管理者','创业者 / 商家','产品经理 / 独立开发者']:['AI 产品体验者','创作者 / 运营','零基础学习者']
  for(const role of trials)suggest(role,'按选题方向试投，原文证据不足','待验证')
 }
 return [...found.values()]
}
export function ratioStats(w,h){
 const names=['评论','转发','收藏']
 const calc=v=>[1,2,3].map(i=>v[4]>0&&Number.isFinite(v[i])?100*v[i]/v[4]:null)
 const v=w.v,ratios=calc(v),den=w.i===1?'浏览':'播放'
 const reason=v[4]===0?den+'为 0':!(v[4]>0)?w.i===1&&h.views!=null&&h.at!==h.viewAt?'浏览与互动采样不同步':den+'量未获取':names.filter((_,i)=>ratios[i]==null).join('、')
 const why=reason&&v[4]>0?reason+'数缺失':reason
 const prior=why?w.hist.slice().reverse().find(x=>x.at<w.to&&+x.views>0&&['comments','shares','saves'].every(k=>countValue(x[k])!=null)):null
 const history=prior?{at:prior.at,values:calc([null,prior.comments,prior.shares,prior.saves,prior.views].map(countValue))}:null
 const known=v.slice(0,4).filter(Number.isFinite)
 const total=known.reduce((n,x)=>n+x,0)
 const mix=calc([...v.slice(0,4),total])
 const basis=v[4]>0?(w.i===1?'浏览':'播放'):known.length===4?'总互动':'已知互动'
 const display=v[4]>0?ratios:mix
 const denominator=v[4]>0?v[4]:total
 return {ratios,why,history,basis,display,denominator}
}
const normalize=q=>q.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase()
export function inspect(d,now=Date.now()){
 const f=d.featured||{items:[],eligible:0,top:0}
 const ranking=new Map(f.items.map((x,n)=>[x.id,{...x,rank:n+1}]))
 const pool=[...d.works,...(d.x?.rows||[]),...(d.bili?.rows||[])]
 const rows=pool.filter(w=>!w.id.startsWith('topic:')).map(original=>{
 const h=original.head||{},x=ranking.get(original.id)
 const i=original.id.startsWith('x:')?1:original.id.startsWith('b:')?2:0
 const v=[h.likes,h.comments,h.shares,h.saves,i===1?h.viewAt===h.at?h.views:null:h.plays].map(countValue)
 const w={...original,i,rank:x?.rank,score:x?.score,category:x?.category,v:x?.v||v,to:x?.to||h.at,time:original.publishedAt,
 hist:d.windows?.[original.id]||[],quotes:[...(original.excerpts||[]),...(original.samples||[]).flatMap(s=>(s.quotes||[]).map(q=>q[0]))]}
 const title=w.titleZh||w.title||"未命名"
 const seen=new Set()
 const quotes=w.quotes.map(q=>q.replace(/@[\w\u3400-\u9fff-]+[:：]?/g,'').replace(/1[3-9]\d{9}/g,'[已隐去]').trim()).filter(q=>{
 const k=normalize(q)
 if(!k||seen.has(k)||q.startsWith('群聊 ·'))return false
 seen.add(k);return true
 })
 const author=w.author||'作者未核实'
 const url=w.i===0?'https://www.douyin.com/video/'+w.id:w.i===1?'https://x.com/i/status/'+w.id.slice(2):'https://www.bilibili.com/video/'+w.id.slice(2)
 const cases=infer(w,quotes)
 const stats=ratioStats(w,h)
 return {id:w.id,platform:platforms[w.i],title,orig:w.titleZh?w.title:'',author,who:platforms[w.i]+' · '+(w.handle?'@'+w.handle:author),url,at:w.to,pub:w.time,rank:w.rank,score:w.score?.toFixed(1),cat:w.category,v:w.v,...stats,approximate:[h.likes,h.comments,h.shares,h.saves,h.plays,h.views].some(v=>/[万亿]/.test(v)),cases,quotes,trend:series(w,now),product:w.product}
})

 const related=d.related||{}
 const heat=(d.trends||[]).map(r=>({...r,terms:hotTerms(r.name)})).filter(r=>r.terms.length&&!/漫剧|短剧/.test(r.name))
 const trend=d.radar?.trend
 return {now,rows,top:f.top,eligible:f.eligible,trend,groups:related.groups||{},period:related.period||'待更新',heat,audience:audience.map(a=>a[0])}
}

export function spark(w){
 const {a,rates,status,stale,metric}=w.trend
 const k=[w.platform==='X'?'浏览':'播放','点赞','收藏',w.platform==='X'?'回复':'评论','分享'][metric]
 let html='<span>近 72 小时 · 待复测</span>'
 if(a.length>=2){
  const values=a.map(p=>p[1]),min=Math.min(...values),max=Math.max(...values)
  const points=a.map(([t,n])=>[3+118*(t-a[0][0])/(a.at(-1)[0]-a[0][0]),max===min?16:28-24*(n-min)/(max-min)])
  const change=rates.slice(-2).map(n=>n.toLocaleString('zh-CN',{maximumFractionDigits:2})).join(' → ')
  const long=a.slice(-3).some((p,i,b)=>i&&p[0]-b[i-1][0]>18*hour)
  html='<span>近 72 小时 · '+k+'累计</span><svg viewBox="0 0 124 32" aria-hidden="true"><polyline points="'+points.join(' ')+'" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>'+(stale?'旧样本 · ':long?'长间隔 · ':'')+status+'　'+change+'/时</span>'
 }
 const ratios=w.ratios.some(Number.isFinite)?w.ratios.map((n,i)=>['评','转','藏'][i]+' '+(n==null?'—':n.toFixed(3)+'%')).join('　'):'占比待补 · '+w.why
 return '<div class="signal-strip">'+html+'<span>'+ratios+'</span></div>'
}
