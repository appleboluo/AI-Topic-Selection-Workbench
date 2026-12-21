import {inspect,workTimes,trendState} from './signals.js'
let notify,raw,D,saved,rows,scope,current,byId,render,show,openWork,base=[],active=[],f={},page
let expanded=false
let word='',pending=false,group=''
const $=id=>document.getElementById(id),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const dt=t=>!Number.isFinite(t)?'待更新':new Date(t+28800000).toISOString().slice(5,16).replace('T',' '),num=n=>n==null?'—':n.toLocaleString('zh-CN',{maximumFractionDigits:2}),pct=n=>n==null?'—':n.toFixed(3)+'%'
const cities=['超一线','一线','二线','三线','四线','五线','六线'],cart=['已确认挂车','已确认未挂车','未核实']
const btn=(cmd,text,key='',cls='')=>'<button type="button" class="'+cls+'" data-c="'+cmd+'" data-k="'+esc(key)+'">'+esc(text)+'</button>'
const opts=(name,values,val)=>[name,...values].map((v,i)=>'<option value="'+esc(i?v:'')+'" '+((i?v:'')===val?'selected':'')+'>'+esc(v)+'</option>').join('')
const tag=w=>saved.tags[w.id]||w.product||{},people=w=>[...new Set([tag(w).person,...w.cases.map(p=>p[0])].filter(Boolean))]
const marker=w=>tag(w).cart||'未核实',trend=w=>w.trend,metric=w=>[w.platform==='X'?'浏览':'播放','点赞','收藏',w.platform==='X'?'回复':'评论','分享'][w.trend.metric]
const hasTrend=w=>trend(w).a.length>=2,views=w=>w.display.some(Number.isFinite)
const match=(w,k)=>[w.title,w.orig,w.who,...w.quotes].join(' ').toLowerCase().includes(k.trim().toLowerCase())
const counts=a=>[...new Set(a)].sort((a,b)=>a.localeCompare(b,'zh-CN'))
const url=u=>{try{const v=new URL(u);return v.protocol==='https:'&&!v.username&&!v.password&&/(^|\.)(douyin\.com|jinritemai\.com|bilibili\.com|jd\.com|taobao\.com|tmall\.com)$/.test(v.hostname)?v.href:''}catch{return ''}}
const link=(u,l)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(u)+'">'+esc(l)+' ↗</a>'
// Group by the decision a viewer is trying to make. A word alone isn't evidence.
const labels=[
 ['线下班在哪个城市开',/线下.{0,8}(去哪|地址|在哪|开班|城市|上课|学习)|哪里.{0,5}(开课|上课|有班)|在哪.{0,5}(开课|开班|办班)|有没有.{0,6}(线下|培训班)|来.{2,5}(开班|开课)/,'展示开课城市、到场要求和一天的练习安排，把线下才能解决的具体问题讲清楚。'],
 ['大龄转行的门槛',/\d{2}(岁|去行吗)|年纪大|大龄|年龄限制|多大年龄|年龄要求|中年.{0,5}(学|转行)|学历.{0,5}(门槛|限制|要求)/,'给出一份入学前的自测任务，展示跨行业新手的第一份作品以及还缺的能力。'],
 ['报名费用与交付',/学费|报名费|课.{0,6}(多少钱|怎么收费|贵不贵)|培训.{0,6}(价格|收费|费用)|交.{0,5}学费/,'把学费、软件费用、答疑期限和可带走的作品分开展示，说明适合与不适合报名的人。'],
 ['客户从哪里来',/获客|找客[源户]|客户.{0,5}(哪|来|找)|缺客户|渠道怎么来|客资|询盘|引流|私域.{0,6}(拉|加|客户)|精准客源/i,'拿同一家店做示例，把搜索词、内容入口、首句私信和有效咨询的判断标准串起来。'],
 ['接单渠道与报价',/接单|接私活|私单|单子.{0,4}(找|来)|怎么报价|报[多几]少钱|一单.{0,6}(钱|收费)|怎么找甲方|甲方.{0,5}(找|沟通|需求)/,'拆一份匿名需求单，逐项标出获客渠道、交付规格、改稿次数和报价依据。'],
 ['变现收入能否复现',/实收|回本|变现|赚.{0,5}(钱|万|多少)|收入|利润|割韭菜|副业|卖课|商业模式|moneti[sz]|revenue/i,'用一笔成交拆出客单价、获客费、工具费和返工时间，区分营业额与到手利润。'],
 ['账号限流与平台规则',/屏蔽|限流|封号|秒封|违规|搬运|查重|原创度|账号矩阵|多少.{0,4}抖音号|过审|平台.{0,4}(允许|禁止)/,'展示平台的原创标识和发布要求，再演示如何用自己的素材重做一个案例。'],
 ['知识库的搭建与检索',/资料库|知识库|向量库|检索增强|\bRAG\b|上传.{0,5}资料|投喂.{0,6}(文件|资料)/i,'拿三份资料从导入做到带出处的回答，再问一个库里没有的问题，测试它是否会乱答。'],
 ['表格核对与批量处理',/表格|对账|核价|造价|比价|批量.{0,6}(整理|导出|处理|生成)|excel|spreadsheet/i,'同时放入两张列名不同的表，用一条错价和一个重复行检查自动处理的结果。'],
 ['本地部署与配置',/本地(安装|部署|运行|跑)|显存|部署.{0,6}(要求|配置|电脑)|私有化部署|离线模型|ollama/i,'用同一份资料对照本地版和网页版，列出安装条件、速度和不能联网的限制。'],
 ['积分消耗与订阅成本',/积分|充会员|會員|月费|包月|订阅|额度|算力费|要钱|太贵|挺贵|token.{0,5}(费|钱|消耗)|会员.{0,6}(钱|费|贵|价格)/i,'实际生成一条可用成品，拍下重试前后的积分变化，折算成功一次要花多少钱。'],
 ['提示词与参考图',/提示词|指令.{0,6}(写|发)|垫图|参考图|图片参考|提示语|精准指令|指令不够|prompt\b/i,'用同一张参考图，只改提示词中的一个条件，保留失败样张，展示可直接改写的模板。'],
 ['真人照片生成视频',/照片.{0,8}(视频|动起来)|图生视频|人脸一致|人物一致|人物.{0,4}(保持|不变)|同一个人物/,'用本人授权照片对比两种运镜，检查五官、手部和背景的一致性。'],
 ['配音与声音复刻',/声音.{0,7}(怎么|如何|磁性|克隆)|配音|音色|语音克隆|声音复刻/,'用自己的录音读同一句话，对比停顿、情绪和读错专有名词时的修正方法。'],
 ['课堂课件与备课',/教案|课件|备课|出试卷|批改作业|教学设计/,'用一个知识点做课件、练习和答案，再示范老师如何核查题目与分层调整难度。'],
 ['功能入口找不到',/没有.{0,6}(功能|入口|选项)|入口.{0,6}(找|哪)|找不到|怎么没有|软件商城没有|在哪下载|怎么下载|打不开/,'同屏展示手机和网页的入口、版本、账号条件，说明看不到入口时如何确认开放范围。'],
 ['付费值不值',/收费|花钱|多少钱|成本|划算|价格|免费|付费|会员|充值|pricing|expensive|how much|free tier/i,'免费版和付费版各完成一次相同任务，列出额度、失败次数和每次交付的实际花费。'],
 ['学完能不能就业',/就业|找工作|简历|应聘|岗位|面试|失业|被.{0,5}取代|求职|replace my job/i,'选一条公开岗位要求，现场完成其中一项交付，标出需要人工把关的两步。'],
 ['课上到底能学到什么',/培训班|线下课|上课|报班|在哪.{0,3}学|怎么报名|课程.{0,5}(学|教)|交学费|教什么|怎么学|哪里学/i,'放出一次课堂练习和学员常见错误，展示修改前后两份作业与验收标准。'],
 ['普通电脑带得动吗',/电脑.{0,8}(卡|配置|要求|可以|带得动)|配置要求|内存要求|占.{0,2}内存|显卡|跑不动|卡顿|卡死|吃配置|硬件|\bgpu\b|vram/i,'同一份文件在普通笔记本上跑一遍，把内存占用、等待时间和卡住时的替代方案放在同一画面。'],
 ['零基础入门顺序',/好学吗|零基础|基础条件|基础知识|不会用|门槛|新手|小白|不知.{0,5}(怎么|如何|从哪)|怎么入门|初学|学不会|初级选手|beginner/i,'从空白账号开始，不跳过第一步。演示一个常见错误，再让观众复现最小成果。'],
 ['去哪里开通或下载',/怎么安装|下载|安装包|在哪里.{0,4}(用|找)|在哪.{0,5}(用|下|打开)|打不开|开通|登录|注册|国内能|用不了|入口|没有这个功能|waitlist|available in|access to/i,'录出真实入口、账号要求和地区限制，再给出没有权限时可以完成同一任务的办法。'],
 ['手机能不能做',/手机.{0,10}(可以|版本|怎么|能|行吗)|移动端|安卓|iOS版|平板能|手机端|on mobile/i,'用手机从导入做到导出，标出必须回到电脑才能完成的步骤。'],
 ['自动剪辑与混剪',/剪辑|粗剪|剪完|混剪|自动剪|粗排|剪出/,'用同一批素材各剪一版，标出自动剪辑漏掉的重点，再现场换一个镜头，比较两版耗时。'],
 ['成品还能不能改',/工程文件|手动修改|二次修改|重新编辑|手搓|改字幕|导出|源文件|改不了|editable/i,'在成片里故意留一个错误，现场改字幕或替换镜头，演示是否保留了可编辑工程。'],
 ['工作流复现步骤',/怎么.{0,6}(建立|制作|做的|搭建|操作|连接|实现|设置|接入)|如何.{0,6}(做|建立|用|实现|搭建)|提示词|怎么用|有人做出来|什么指令|知识库.{0,6}(搭|建)|workflow|prompt\b|how (do|can|to)/i,'给出输入样例、关键设置和最终输出，保留一次失败及修改，让观众能照着复现。'],
 ['人工与 AI 的工时差',/耗时|半天剪不出|省时间|花.{0,5}小时|分钟搞定|等.{0,4}久|多长时间|效率|浪费时间|time sav/i,'对同一份素材计时，分开记录生成、等待和人工纠错，最后对比总交付时间。'],
 ['结果准不准',/幻觉|胡说|错误率|不准确|准确率|不准|瞎编|算错|翻车|出错|不靠谱|真实性|hallucinat|accuracy/i,'选一条可核验的事实和一个反例，展示来源与模型答案，再给出核验步骤。'],
 ['播放与涨粉效果',/完播|跳出|播放量|限流|涨粉|违规|推流|流量|转化率|带货效果/i,'展示同题不同开头的留存曲线，说明发布时段和样本量，避免用单条数据下结论。'],
 ['资料模板怎么拿',/求.{0,4}(资源|资料|模板|链接|教程)|发.{0,4}(资料|模板|链接)|拿到资料|领取|分享.{0,4}(文档|链接|模板)|资料在哪|template/i,'展示一页能直接照抄的模板，现场填写一个例子，说明如何自行保存。'],
 ['能否商用或放心上传',/版权|侵权|商业授权|商用|隐私|泄密|数据安全|上传.{0,6}安全|privacy|security|copyright/i,'演示敏感信息如何替换成模拟数据，并指明公开授权条款的位置和需要另行核实的限制。'],
 ['孩子可以用来学习吗',/孩子.{0,7}(学|用)|小孩.{0,5}(学|用)|辅导作业|给娃/i,'选一道作业题，展示如何让 AI 分步提示，再由家长和孩子共同核对答案。'],
 ['适合我的行业吗',/美业|餐饮|实体店|教育行业|适不适合|适合.{0,5}吗|能用在/i,'挑评论里提到的使用场景做一次完整小样，明确能解决哪一步，哪一步仍需要人工完成。'],
 ['和现有工具差在哪',/区别|对比|哪个好|哪个强|比.{1,8}(好用|强|厉害)|不如|替代品|vs\.? |better than/i,'用同一输入对照两款工具，把出错、耗时和最终可用性并排展示。']
]
const needGroup=k=>/城市开|转行|报名|客户|接单|变现|就业|课上|行业|涨粉/.test(k)?'获客、变现与课程':/规则|成本|值不值|商用|电脑|门槛|工时|准不准|差在哪/.test(k)?'成本、效果与风险':'实操卡点'
const matchIssue=(q,re)=>re.test(q)&&!/^(@|https?:|[0-9]+$|互关|互赞|打卡|求回关)/i.test(q)
const intent=q=>/怎么|如何|哪里|在哪|能否|能不能|想要|请问|要钱|求|有没|吗|呢|[？?]|多少|为什么|怎么办|why|how/i.test(q)
const endings=Object.fromEntries(labels.map(([k,,v])=>[k,v]))
// Count each excerpt once per need. Rank direct requests and concrete use cases first.
const clouds=qs=>labels.flatMap(([k,re],i)=>{
 const hits=qs.filter(q=>matchIssue(q,re))
 if(!hits.length)return []
 const asks=hits.filter(intent).length
 return [[k,hits.length,asks,hits.length+2*asks+(i<16?2:0)]]
}).sort((a,b)=>b[3]-a[3]||b[2]-a[2]||b[1]-a[1])
const hasWord=(q,k)=>!k||matchIssue(q,labels.find(x=>x[0]===k)[1])
const shortNeed={
 '线下班在哪个城市开':'开课城市','大龄转行的门槛':'转行门槛','报名费用与交付':'学费与交付','客户从哪里来':'获客渠道','接单渠道与报价':'接单报价','变现收入能否复现':'变现可行性','账号限流与平台规则':'限流风险','知识库的搭建与检索':'知识库','表格核对与批量处理':'批量核对','本地部署与配置':'本地部署','积分消耗与订阅成本':'订阅成本','提示词与参考图':'提示词','真人照片生成视频':'图生视频','配音与声音复刻':'声音复刻','课堂课件与备课':'备课','功能入口找不到':'功能入口','付费值不值':'费用','学完能不能就业':'就业','课上到底能学到什么':'课程内容','普通电脑带得动吗':'设备配置','零基础入门顺序':'新手入门','去哪里开通或下载':'开通下载','手机能不能做':'手机操作','成品还能不能改':'手动修改','自动剪辑与混剪':'剪辑','工作流复现步骤':'复现','人工与 AI 的工时差':'耗时','结果准不准':'准确性','播放与涨粉效果':'涨粉效果','资料模板怎么拿':'资料模板','能否商用或放心上传':'商用安全','孩子可以用来学习吗':'孩子学习','适合我的行业吗':'行业适配','和现有工具差在哪':'工具对比'
}
function cloud(qs,current,cmd,limit=Infinity){
 const a=clouds(qs),max=Math.max(1,...a.map(x=>x[3]))
 const buttons=items=>'<div class="words">'+items.map(([k,n,asks,score])=>'<button type="button" title="'+k+' · '+asks+' 条明确询问" data-c="'+cmd+'" data-k="'+k+'" aria-pressed="'+(k===current)+'" class="'+(k===current?'active':'')+'" style="font-size:'+(12+Math.round(6*score/max))+'px">'+(cmd==='pword'?shortNeed[k]||k:k)+' <small>'+n+'</small></button>').join('')+'</div>'
 if(!a.length)return '<p class="sub">暂未识别出明确的使用问题，保留原话供判断。</p>'
 if(cmd==='pword')return buttons(a.slice(0,limit))
 if(a.length<6)return buttons(a)
 return ['获客、变现与课程','实操卡点','成本、效果与风险'].map(name=>{
  const items=a.filter(([k])=>needGroup(k)===name)
  return items.length?'<div class="need-group"><strong>'+name+'</strong>'+buttons(items)+'</div>':''
 }).join('')
}
// Two observations support a comparison, not an acceleration estimate.
const shortCount=n=>n>=1e8?num(n/1e8)+'亿':n>=1e5?num(n/1e4)+'万':num(n)
const signedRate=n=>(n>0?'+':n<0?'−':'')+(Math.abs(n)>0&&Math.abs(n)<.005?'<0.01':shortCount(Math.abs(n)))
function comparisonBars(a){
 const top=Math.max(1,...a.map(p=>p[1]))
 const sameDay=dt(a[0][0]).slice(0,5)===dt(a[1][0]).slice(0,5)
 return '<span class="sample-pair">'+a.map(([t,n])=>'<span>'+dt(t).slice(sameDay?6:0,sameDay?11:5)+'</span><span class="sample-track"><i style="width:'+100*n/top+'%"></i></span><b>'+shortCount(n)+'</b>').join('')+'</span>'
}
let plotId=0
function areaPlot(a,list){
 const id='series-fill-'+(++plotId),values=a.map(p=>p[1]),min=Math.min(...values),max=Math.max(...values)
 const start=a[0][0],end=a.at(-1)[0]
 const points=a.map(([t,n])=>[100*(t-start)/(end-start),max===min?50:83-66*(n-min)/(max-min)])
 const line=points.map(([x,y])=>x.toFixed(3)+','+y.toFixed(3)).join(' ')
 const svg='<svg class="plot-area" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+
  '<defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".34"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/></linearGradient></defs>'+
  '<path d="M0 17H100 M0 50H100 M0 83H100" stroke="currentColor" opacity=".22" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/>'+
  '<polygon points="0,100 '+line+' 100,100" fill="url(#'+id+')"/>'+
  '<polyline points="'+line+'" fill="none" vector-effect="non-scaling-stroke" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
 const dots=points.map(([x,y],i)=>'<i style="left:'+x+'%;top:'+y+'%" title="'+dt(a[i][0])+' · '+num(a[i][1])+'"></i>').join('')
 const sameDay=dt(start).slice(0,5)===dt(end).slice(0,5)
 const tick=t=>list?dt(t).slice(sameDay?6:0,sameDay?11:5):dt(t)
 return '<span class="plot-line">'+svg+dots+'</span><span class="plot-times"><span>'+tick(start)+'</span><span>'+tick(end)+'</span></span>'
}
function graph(w,mode='list'){
 const {a,rates,status,stale}=trend(w),k=metric(w),list=mode==='list',big=mode==='detail'
 const title=k+(list?'':'累计')+' · 近 72 小时'
 const state=trendState(w.trend)
 const tone=({'加速':'gain','放缓':'slow','有回落':'loss','样本过时':'old','长间隔':'old'})[state]||'steady'
 const badge='<span class="plot-state">'+state+'</span>'
 if(a.length<2)return '<span class="plot-pending '+tone+'"><span>'+title+'</span><span>'+(a.length?dt(a[0][0])+' · '+badge:'暂无可比数据')+'</span></span>'
 const rate=rates.at(-1),pair=a.length===2
 const label=title+'，'+state+'，最近两次平均每小时 '+num(rate)+'，共 '+a.length+' 次采样'
 const info=label+'\n'+a.map(([t,n])=>dt(t)+'　'+k+' '+num(n)).join('\n')
 const date=list&&stale&&dt(a[0][0]).slice(0,5)===dt(a.at(-1)[0]).slice(0,5)?'<span>'+dt(a[0][0]).slice(0,5).replace('-','/')+'</span>':''
 const summary='<span class="plot-summary"><span class="plot-head"><b>'+title+'</b>'+badge+'</span>'+
  '<span class="plot-rate"><span><b>'+signedRate(rate)+'</b> / 小时</span>'+date+'</span></span>'
 const marks=list&&pair?comparisonBars(a):areaPlot(a,list)
 if(list)return '<button type="button" data-c="plot" data-k="'+esc(w.id)+'" class="work-plot '+tone+'" title="'+esc(info)+'" aria-label="'+esc(label+'，'+num(a[0][1])+' 到 '+num(a.at(-1)[1])+'，查看数据依据')+'">'+summary+marks+'</button>'
 const totals='<span class="plot-total">'+num(a[0][1])+' → '+num(a.at(-1)[1])+'</span>'
 const note=big?'<div class="plot-note">最近两次平均增速'+(pair?' · 仅两次采样，无法比较增速变化':' · 上一段 '+signedRate(rates.at(-2))+' / 小时'+(state===status?'':' · '+state))+' · 北京时间</div>':''
 const history=big?'<details><summary>查看 '+a.length+' 次采样与每小时增量</summary>'+a.map(([t,n],i)=>'<div class="line sub"><span>'+dt(t)+'</span><span>'+num(n)+'</span><span>'+num(rates[i-1])+' / 时</span></div>').join('')+'</details>':''
 return '<div class="work-plot '+tone+'" title="'+esc(info)+'">'+summary+totals+note+marks+'</div>'+history
}
function idea(w,selected=""){
 const k=w.display.indexOf(Math.max(...w.display.map(v=>v??-1)))
 const focus=clouds(w.quotes).find(([label])=>!selected||label===selected)
 if(!selected&&/剪辑|剪映/.test(w.title)&&w.quotes.some(q=>/工程文件|手动修改|会员/.test(q))){
  const fee=w.quotes.some(q=>/会员|付费|收费/.test(q))
  const batch=w.quotes.map(q=>q.match(/(?:视频|素材)(?:有|共|一共)?(\d{2,4})[个条段]/)?.[1]).find(Boolean)
  return (batch?'有人想剪 '+batch+' 段素材。':'')+'用同一批素材对比自动粗剪和手剪。片尾列出等待、返工时间'+(fee?'和实际费用，说明是否需要会员。':'，展示工程文件能否继续修改。')
 }
 if(focus)return '有 '+focus[1]+' 条摘录提到「'+focus[0]+'」。'+endings[focus[0]]
 const context=[
  [/操作电脑|控制电脑|computer use|代理程序/i,'让 AI 从三个文件里找出一份报表并整理成表格，保留一次误操作。片尾列出必须由人确认的权限和步骤。'],
  [/工作流|WorkBuddy|豆包工作|自动化/i,'用一份脱敏资料做成周报。把自动生成和人工校对分开计时，展示修改前后差异，最后给出可复用的输入模板。'],
  [/获客|销售|私域|客户/,'用一条脱敏的真实咨询演示需求提取、跟进话术和下一步邀约，最后展示一处需要人工判断的细节。'],
  [/培训|线下课|教学/,'把一个知识点拆成三分钟课堂练习，展示一次真实错误，再用两份作业解释如何验收成果。'],
  [/音乐|作曲|配乐|Lyria|Suno/i,'同一段画面配两版音乐，先盲听再展示提示词，让观众判断节奏和情绪是否贴合。'],
  [/做.{0,3}游戏|模拟器|游戏开发|编程/i,'先运行成品，保留一次报错和修复，再列出从原型到能交付还差哪些测试。']
 ].find(([re])=>re.test(w.title))
 if(context)return context[1]
 return (!views(w)||!w.display[k]||w.display.filter(v=>v===w.display[k]).length>1?'围绕“'+w.title.slice(0,19)+'”录一次真实操作，片尾展示输入、失败的一步和修正结果。用评论里的具体问题决定下一期演示。':[
 '把一个容易产生分歧的结论放在片尾，补上反例和适用条件。让观众说出例外场景，核对评论是否真的围绕同一个问题。',
 '用一个可转述的工作场景收尾，点明适合发给哪位同事、能帮他解决哪一步。检查实际分享反馈。',
 '片尾停留一张可保存的操作清单，注明前提、步骤和失败条件。对比同类内容的收藏占比。'][k])
}
const ratioNames=['评论','转发','收藏']
const basisText=w=>'占'+w.basis+(w.approximate?'（约）':'')
export function shareLine(id){
 const w=byId.get(id)
 if(!w)return ''
 return '<div class="interest share-line" title="'+esc(w.why||'同次观看数据')+'"><small>'+basisText(w)+'</small>'+ratioText(w.display)+'</div>'
}
const ratioText=values=>values.map((v,i)=>ratioNames[i]+' '+pct(v)).join('　')
function evidence(w){
 const den=w.basis+(w.v[4]>0?'量':'（赞、评、转、藏的已知合计）')
 const best=w.display.indexOf(Math.max(...w.display.map(x=>x??-1)))
 const peers=rows.filter(r=>r.platform===w.platform&&r.basis===w.basis&&r.display.every(Number.isFinite))
 const med=[0,1,2].map(i=>{const a=peers.map(r=>r.display[i]).sort((a,b)=>a-b);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null})
 const tip=best<0||w.display[best]===0||w.display.filter(v=>v===w.display[best]).length>1?'':['评论占比最高，可核查分歧或疑问。','转发占比最高，可核查共鸣或提醒需求。','收藏占比最高，可核查复用需求。'][best]
 return '<h3>互动占比 · '+basisText(w)+'</h3><p class="sub">'+dt(w.at)+' · 互动次数 ÷ 同次'+den+' × 100%'+(w.why?' · '+esc(w.why):'')+'</p>'+
 '<div class="ratio-table">'+w.display.map((v,i)=>'<div><span>'+ratioNames[i]+'</span><b>'+pct(v)+'</b><small>'+num(w.v[i+1])+' ÷ '+num(w.denominator)+'</small></div>').join('')+'</div>'+
 (w.history?'<p>上次可按观看计算 · '+dt(w.history.at)+'<br>'+ratioText(w.history.values)+'</p>':'')+
 '<p class="sub">'+(tip?tip+'仅作选题假设。':'')+(w.why?'缺项不计入分母，横线代表未知。互动构成与观看口径不可混比。':'')+'</p>'+
 (peers.length?'<small>同平台同口径 '+peers.length+' 条完整样本中位数<br>'+ratioText(med)+'</small>':'')
}
function heatWords(heat){
 const found=new Map()
 for(const row of heat)for(const term of row.terms){
  if(term==='AI'&&row.terms.length>1)continue
  if(!found.has(term.toLowerCase()))found.set(term.toLowerCase(),[term,row])
 }
 return found.size?'<div class="term-row"><strong>上榜热词</strong>'+[...found.values()].map(([term,row])=>{
  const watching=saved.keys.some(k=>k.toLowerCase()===term.toLowerCase())
  return '<button type="button" data-c="key" data-k="'+esc(term)+'" '+(watching?'disabled':'')+' title="对应话题热度 '+esc(row.heat)+'">'+esc(term)+' · #'+esc(row.rank)+(watching?' 已监控':' ＋')+'</button>'
 }).join('')+'</div>':''
}
function manual(inline=false){
 return '<section class="manual-terms"><div class="line"><h3>手动监控 · '+saved.keys.length+'</h3>'+keyForm(inline)+'</div><small>按顺序核验独立搜索指数，每轮一个词。未上榜的词不进入自然榜。</small>'+termStats()+'</section>'
}
function termStats(){
 return saved.keys.map(k=>{
  const v=raw.termTrends?.find(t=>t.term===k)
  return '<div class="cardline"><b>'+esc(k)+'</b>　'+btn('del','移除',k,'link')+'　'+(v?esc(v.search.mean)+' · 环比 '+esc(v.search.change)+'<br><small>'+esc(v.from)+' 至 '+esc(v.to)+' · '+dt(v.at)+' 采样</small>':'待核验')+'</div>'
 }).join('')
}
export function natural(){
 const t=D.trend
 const task=raw.schedule?.find(s=>s.key==='hot')
 const next=raw.paused?'已暂停':raw.cloud&&!raw.cloud.online?'Mac 离线':task?'下次 '+dt(task.next):'等待同步'
 const failures=['抖音热榜','抖音指数'].map(name=>raw.runs?.find(r=>r.task===name)).filter(r=>r&&r.result!=='成功')
 const heat=[...D.heat].sort((a,b)=>a.rank-b.rank)
 const showIndex=(name,v)=>'<div><small>'+name+' · 区间均值</small><strong>'+esc(v?.mean||'待更新')+'</strong><span>环比 '+esc(v?.change||'—')+'</span></div>'
 const topics=heat.map(h=>'<div class="heat-row"><b>#'+esc(h.rank)+'</b><a href="https://www.douyin.com/search/'+encodeURIComponent(h.name)+'" target="_blank" rel="noopener noreferrer">'+esc(h.name)+' ↗</a><strong>'+esc(h.heat)+'</strong><small>'+(h.old?'上次 #'+esc(h.old):'首次观察')+'</small></div>').join('')
 return '<div class="natural"><div class="line"><h3>AI 自然热榜</h3><small>每天 '+workTimes+' · '+next+' · 最近上榜数据 '+dt(raw.trends?.[0]?.at)+' 采集</small></div>'+
 (topics||'<p class="sub">最近一轮普通热榜没有匹配的 AI 词条。</p>')+
 heatWords(heat)+(failures.length?'<p class="sub">'+failures.map(r=>esc(r.task+' '+r.result+' · '+dt(r.at))).join(' / ')+'，保留最近有效数据</p>':'')+
 '<small>按抖音全站榜原名次与话题热度展示。点热词加入监控。</small><div class="index-duo">'+showIndex('AI 搜索指数',t?.search)+showIndex('AI 综合指数',t?.total)+'</div><small>统计周期 '+esc(t?.from||'—')+' 至 '+esc(t?.to||'—')+' · 采样 '+dt(t?.at||raw.radar?.at)+' · 平台区间均值</small></div>'
}
function demand(){
 const useful=/人工智能|AI创作|AI工具|AI办公|AI应用|AI智能|豆包|大模型|智能体|即梦|剪映|AI教学|AI教程|文生图|DeepSeek|Claude|ChatGPT|Gemini|千问|AIGC|提示词|工作流|获客|变现|商业|AI编程/i
 return natural()+manual()+'<section><h3>自然关联词</h3><small>'+esc(D.period)+' · 按关联度排列，点词加入团队监控</small>'+
 Object.entries(D.groups).map(([k,v])=>{
  const words=v.filter(x=>useful.test(x.term)&&!/短剧|漫剧/.test(x.term)).sort((a,b)=>b.score-a.score)
  const term=x=>btn('key',x.term+' · '+x.score,x.term,saved.keys.includes(x.term)?'active':'')
  return '<h4>'+esc(k)+' · '+words.length+' 条相关</h4><div class="flex">'+(words.map(term).join('')||'<small>本期未识别出相关词</small>')+'</div><details><summary>查看原始 '+v.length+' 条</summary><div class="flex">'+v.map(term).join('')+'</div></details>'
 }).join('')+'</section>'
}
export function indexPanel(){
 return '<div class="lens-msg" role="status"></div>'+natural()+manual(true)
}
function keyForm(inline=false){return '<form class="flex" data-monitor id="'+(inline?'monitor-index':'keys')+'"><input name="k" placeholder="例如 豆包、AI 获客" aria-label="添加观察词" maxlength="48" required><button class="primary">加入观察</button></form>'}
function peopleCount(ws){return D.audience.map(p=>[p,ws.filter(w=>people(w).includes(p)).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).map(([k,n])=>k+' '+n).join(' · ')}

export function resetFilters(){f={};expanded=false}
export function update(d,p,now,refresh,display,open,message,changed){
 bookChanged=changed
 notify=message;book=readBook(d)
 if(p!==page)resetFilters()
 page=p;raw=d;D=inspect(d,now);rows=D.rows
 saved=raw.insights||{authors:[],keys:[],tags:{}}
 render=refresh;show=display;openWork=open
 scope=({1:'抖音',9:'X',10:'B站'})[page]
 byId=new Map(rows.map(w=>[w.id,w]))
}
const authorKey=k=>saved.authors.find(a=>a.toLowerCase()===k.toLowerCase())
const followed=k=>{
 const key=authorKey(k)
 return !!key&&(!saved.watchers||Object.hasOwn(saved.watchers[key]||{},raw.me))
}
// The same member has one colour across author watches and individual picks.
export function memberFace(id){
  const name=esc(raw.selections?.names?.[id]||'成员')
  const label=name+(id===raw.me?'（我）':'')
  const hue=[197,164,263,342,216,148,288,181][id.charCodeAt(id.length-1)%8]
  const face='class="face" style="--hue:'+hue+'"'
  const text='<strong>'+name+'</strong>'
  return {label,face,text}
}
export function watchFaces(who){
 const key=authorKey(who)
 const watchers=key&&saved.watchers?.[key]
 if(!watchers)return ''
 const ids=Object.keys(watchers).sort((a,b)=>watchers[b]-watchers[a])
 if(!ids.length)return ''
 const labels=[]
 const faces=ids.map(id=>{
  const {label,face,text}=memberFace(id)
  const at=watchers[id]
  const when=Number.isFinite(at)&&at>0?new Date(at+28800000).toISOString().slice(0,16).replace('T',' ')+' 开始观察':'观察时间未记录'
  labels.push(label)
  return '<span '+face+' title="'+label+' · '+when+'">'+text+'</span>'
 }).join('')
 return '<span class="watch-faces" role="img" aria-label="谁在观察 · '+labels.join('、')+'">'+faces+'</span>'
}
export function cardAuthor(id,label,who=byId.get(id)?.who){
 const name='<span class="by" title="'+esc(label)+'">'+esc(label||'作者待核')+'</span>'
 if(!label||!who||who.endsWith(' · 作者未核实')||who.endsWith(' · 作者待核')||raw.preview)return name
 const on=followed(who),hint=on?'取消我对 '+who+' 的观察':'观察作者 '+who+'，名单对团队可见'
 return '<span class="card-author">'+name+'<button type="button" class="author-toggle" data-c="star" data-k="'+esc(who)+'" data-work="'+esc(id)+'" aria-pressed="'+on+'" aria-label="'+esc(hint)+'" title="'+esc(hint)+'">'+(on?'✓ 已观察':'＋ 观察作者')+'</button>'+watchFaces(who)+'</span>'
}
export function filter(items){
 base=items.map(item=>byId.get(item.id)).filter(Boolean)
 active=base.filter(w=>{
  const t=tag(w)
  return (!f.person||(f.person==='待判断'?!people(w).length:people(w).includes(f.person)))&&
   (!f.city||f.city===(t.city||'未指定'))&&(!f.cart||marker(w)===f.cart)&&
   (!f.author||w.who===f.author)&&
   (!f.status||trendState(w.trend)===f.status)&&
   (!f.kind||({'有趋势':hasTrend(w),'有评论':w.quotes.length,'有占比':views(w),'按观看':w.v[4]>0,'按互动':!(w.v[4]>0),'观察作者':followed(w.who),'观察词':saved.keys.some(k=>match(w,k))})[f.kind])
 })
 const keep=new Set(active.map(w=>w.id))
 return items.filter(w=>keep.has(w.id))
}
export function tools(info=''){
 const select=(k,label,values)=>'<select data-lens="'+k+'" aria-label="'+label+'">'+opts(label,countsKeep(values,f[k]),f[k]||'')+'</select>'
 const tabs=[['全部作品',base.length,''],['可画趋势',base.filter(hasTrend).length,'有趋势'],['评论样本',base.filter(w=>w.quotes.length).length,'有评论'],['可算占比',base.filter(views).length,'有占比']]
 const summary='<div class="data-band" aria-label="当前列表数据覆盖">'+tabs.map(([label,n,k])=>'<button type="button" data-c="summary" data-k="'+k+'" aria-pressed="'+(k?(f.kind===k):!Object.values(f).some(Boolean))+'"><span>'+label+'</span><b>'+n+'</b></button>').join('')+'</div>'
 const controls='<div class="lens-controls">'+select('status','近三天走势',['加速','平稳','放缓','持平','有回落','两次采样','待复测','样本过时','长间隔'])+select('person','目标人群',[...D.audience,'待判断'])+select('city','目标城市',[...cities,'未指定'])+select('cart','商品挂车',cart)+select('author','作者',counts(base.map(w=>w.who)))+select('kind','全部样本',['有趋势','有占比','按观看','按互动','有评论','观察作者','观察词'])+
 (Object.values(f).some(Boolean)?btn('clear','清除洞察筛选'):'')+'</div>'
 const links=btn('comments','评论词云')+btn('watch','作者与关键词')+(!scope||scope==='抖音'?btn('demand','抖音搜索需求'):'')
 const count=Object.values(f).filter(Boolean).length
 return '<div class="lens-tools work-tools"><div class="lens-meta"><strong role="status">'+active.length+' 条作品</strong>'+
  '<button type="button" data-c="expand" aria-expanded="'+expanded+'" aria-controls="work-extra">更多筛选'+(count?' · '+count:'')+'</button>'+
  (count?btn('clear','清除'):'')+'<div class="work-links">'+links+'</div></div>'+
  '<div id="work-extra" '+(expanded?'':'hidden')+'>'+summary+controls+'<div class="work-info">'+info+btn('guide','计算说明','','link')+'</div></div></div>'
}
const countsKeep=(v,k)=>k&&!v.includes(k)?[k,...v]:v
function summary(w){
 const top=clouds(w.quotes)[0]
 return top?top[0]+' · '+top[1]+' 条':''
}
export function preview(id,metrics){
 const w=byId.get(id)
 return w?analysis(w,metrics):metrics
}
export function strip(id){
 const w=byId.get(id)
 if(!w)return ''
 const t=tag(w)
 const question=summary(w)
 const hints=[...people(w).map(k=>w.cases.some(c=>c[0]===k&&c[2]==='待验证')&&k!==t.person?k+' · 待验证':k),t.city,t.item||(marker(w)==='未核实'?'':marker(w))].filter(Boolean)
 return '<div class="signal-link"><div class="list-value"><div class="lens-hints">'+hints.map(label=>'<span>'+esc(label)+'</span>').join('')+
 '</div>'+(!question?'':'<div class="interest"><small>评论关注</small>'+esc(question)+'</div>')+
 shareLine(w.id)+'</div>'+
 '<div class="list-plot">'+graph(w)+'</div></div>'
}
function comments(){
 const q=active.flatMap(w=>w.quotes),a=clouds(q),top=word||a[0]?.[0]||''
 const items=active.filter(w=>w.quotes.some(t=>hasWord(t,top)))
 const topic=a.find(row=>row[0]===top)
 const roles=counts(items.flatMap(w=>w.cases.filter(c=>c[2]!=='待验证').map(c=>c[0]))).map(label=>[label,items.filter(w=>people(w).includes(label)).length]).sort((a,b)=>b[1]-a[1]).slice(0,3)

 return '<h2>评论需求词云 · '+esc(scope||'当前精选')+'</h2><p class="sub">当前筛选共 '+q.length+' 条摘录，逐作品去重。按具体场景与求助意图排序。数字为命中评论数，同一条可命中多个主题。</p>'+
 (q.length?cloud(q,top,'word')+(top?'<div class="answer"><strong>'+esc(top)+'</strong> · '+topic[1]+' 条相关，含 '+topic[2]+' 条疑问或请求'+(roles.length?'<p>相关作品可能面向 · '+esc(roles.map(r=>r[0]).join('、'))+'</p>':'')+'<p>建议实拍 · '+esc(endings[top])+'</p></div>':'')+
 '<h3>评论原话 · '+items.length+' 条作品</h3>'+items.map(w=>'<div class="cardline">'+btn('more',w.title.slice(0,65),w.id,'link')+w.quotes.filter(t=>hasWord(t,top)).sort((a,b)=>Number(intent(b))-Number(intent(a))).map(t=>'<p class="quote">'+esc(t)+'</p>').join('')+'</div>').join(''):'<p>当前作品暂无可核验的评论正文。仅有评论数时不生成词云。</p>')
}
// Only this page reads pre-filter observations. Ranked feeds still use the original pool.
export function observedAuthors(){
 const groups=new Map()
 for(const key of saved.authors){
  const works=new Map()
  for(const item of raw.authorFeed?.[key]||[]){
   const id=item.id
   const url=/^b:BV[a-zA-Z0-9]{10}$/.test(id)?'https://www.bilibili.com/video/'+id.slice(2):/^x:[0-9]{18,20}$/.test(id)?'https://x.com/i/status/'+id.slice(2):/^[0-9]{18,20}$/.test(id)?'https://www.douyin.com/video/'+id:''
   if(url)works.set(id,{...item,url})
  }
  const members=saved.watchers?.[key]||{}
  groups.set(key.toLowerCase(),{key,members,works,mine:followed(key)})
 }
 for(const w of rows){
  const group=groups.get(w.who.toLowerCase())
  if(!group)continue
  const prev=group.works.get(w.id)
  group.works.set(w.id,{...w,known:true,likes:prev?.at>w.at&&prev.likes!=null?prev.likes:w.v[0],pub:w.pub||prev?.pub,at:Math.max(w.at||0,prev?.at||0)})
 }
 return [...groups.values()]
}
export function suggestedAuthors(){
 const picked=raw.selections?.picks||{}
 return [...new Set(rows.filter(w=>picked[w.id]?.includes(raw.me)&&w.author!=='作者未核实'&&!followed(w.who)).map(w=>w.who))].slice(0,8)
}
function watch(){
 const authors=saved.authors.filter(k=>followed(k)&&(!scope||k.startsWith(scope+' · ')))
 return '<h2>'+esc(scope||'全平台')+' · 作者与关键词</h2><p class="sub">作者按个人观察，关键词团队共享。每天 '+workTimes+' 轮询。抖音和 B 站按显示名匹配，可能重名。X 按用户名观察。更多更新见「大家在看什么」。</p>'+
 '<div class="grid"><div><h3>观察作者 · '+authors.length+'</h3><form id="authors" class="flex"><select name="platform" aria-label="观察平台">'+(scope?[scope]:['抖音','B站','X']).map(k=>'<option>'+k+'</option>').join('')+'</select><input name="author" maxlength="48" required aria-label="作者名" placeholder="作者名或 X 用户名"><button>观察作者</button></form>'+
 authors.map(k=>{
 const a=rows.filter(w=>w.who.toLowerCase()===k.toLowerCase()&&w.pub<=D.now&&w.pub>=D.now-30*86400000).sort((a,b)=>b.pub-a.pub)
 return '<div class="cardline"><div class="line"><b>'+esc(k)+'</b>'+btn('star','取消观察',k)+watchFaces(k)+'</div><details><summary>近 30 天 '+a.length+' 条 · 近 7 天 '+a.filter(w=>D.now-w.pub<7*86400000).length+' 条</summary>'+a.map(w=>'<p>'+dt(w.pub)+' '+btn('more',w.title.slice(0,45),w.id,'link')+'</p>').join('')+'</details></div>'
 }).join('')+'<h3>当前列表的活跃作者</h3>'+counts(active.map(w=>w.who)).map(k=>[k,active.filter(w=>w.who===k)]).sort((a,b)=>b[1].length-a[1].length).slice(0,10).map(([k,a])=>'<div class="line cardline">'+esc(k)+' · '+a.length+' 条'+btn('star',followed(k)?'取消观察':'＋ 观察',k)+watchFaces(k)+'</div>').join('')+
 '</div><div><h3>观察词 · '+saved.keys.length+'</h3>'+keyForm()+'<p class="sub">观察词用于抖音和 B 站轮询搜索。X 仅匹配已采集内容。人群根据标题推测或团队标注。</p>'+
 saved.keys.map(k=>{
 const a=active.filter(w=>match(w,k))
 return '<div class="cardline"><div class="line"><b>'+esc(k)+' · '+a.length+' 条</b>'+btn('del','移除',k)+'</div><small>'+esc(peopleCount(a)||'当前暂无人群线索')+'</small>'+a.slice(0,4).map(w=>'<p>'+btn('more',w.title.slice(0,40),w.id,'link')+'</p>').join('')+'</div>'
 }).join('')+'</div></div>'
}
const guide=()=>'<h2>数据怎么读</h2><p>原有排名和平台入选条件保持不变。趋势和互动占比来自同一作品的采样记录。</p><p>'+'趋势不改变原排名。折线按真实时间画累计量，末两段净增量分别除以间隔小时数，相比前段增加超过 20% 记加速，减少超过 20% 记放缓，其余记平稳。出现负增量单列。只取近 72 小时内间隔至少 5 分钟的精确值，折线横轴仅覆盖实际观测区间，纵轴按单条作品缩放。观看缺少两点时改看点赞、收藏、评论或分享，不混接。小于三点不判方向。末次可比采样超过 18 小时标为「样本过时」，并不说明内容失去热度。末两段中有任一段超过 18 小时标为「长间隔」。区间时长差异较大时仅供参考，放缓并不代表过时。<br>优先用评论、转发、收藏分别除以同次播放或浏览量。无法取得有效观看数时，改用同次赞、评、转、藏总和，缺项按已知合计标记。两种口径分开比较，均不代表成交。X 用回复和转帖，B 站用评论和分享。人群综合标题、正文与评论线索推测，城市是手动目标，均非实际观众画像。挂车未查到时保持未核实。仅识别抖音详情中可核验的公开商品入口，可手动校正。'+'</p>'
export function openGroup(name){
 word='';group=name;drawGroup()
}
function drawGroup(){
 show('<div class="lens" data-group="'+group+'"><div role="status" class="lens-msg"></div>'+({watch,comments,demand,guide})[group]()+'</div>')
}
export function details(id){
 current=id
 return byId.has(id)?analysis(byId.get(id)):''
}
function analysis(w,metrics=''){
 const compact=!!metrics,id=compact?'lens-preview':'lens-detail'
 const author=btn('star',followed(w.who)?'取消观察':'＋ 观察作者',w.who,'bare')
 const creator=w.platform!=='X'
 const tabs=creator?['创作建议','脚本与评论','数据依据','人群与商品']:['脚本与评论','数据依据','人群与商品']
 const offset=Number(creator)
 const tab=(name,i)=>'<button type="button" role="tab" data-c="sub" data-k="'+i+'" id="'+id+'-tab'+i+'" aria-controls="'+id+'-panel'+i+'" aria-selected="'+(!i)+'" tabindex="'+(i?-1:0)+'">'+name+'</button>'
 const body=(_,i)=>'<div role="tabpanel" tabindex="0" id="'+id+'-panel'+i+'" aria-labelledby="'+id+'-tab'+i+'" '+(i?'hidden':'')+'> ' + (creator&&!i?createPanel(w,compact):detailBody(w,i-offset,metrics))+'</div>'
 return '<div class="lens story-analysis" id="'+id+'" data-entry="'+esc(w.id)+'"><div class="line byline"><span>'+esc(w.who)+'</span>'+author+watchFaces(w.who)+'</div><div role="status" class="lens-msg"></div><div class="pane-tabs" role="tablist" aria-label="选题分析">'+tabs.map(tab).join('')+'</div>'+tabs.map(body).join('')+'</div>'
}
function activate(root,index,focus=true){
 if(!root)return
 root.querySelectorAll('[role=tab]').forEach((tab,i)=>{
  tab.setAttribute('aria-selected',String(index===i))
  tab.tabIndex=index===i?0:-1
  $(tab.getAttribute('aria-controls')).hidden=index!==i
  if(focus&&index===i)tab.focus({preventScroll:true})
 })
}
document.addEventListener('keydown',e=>{
 const tab=e.target.closest('.pane-tabs [role=tab]')
 if(!tab)return
 const i=Number(tab.dataset.k),n=tab.parentElement.childElementCount,next={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key]
 if(Number.isInteger(next)){e.preventDefault();activate(tab.closest('.story-analysis'),next)}
})
function selectWord(root,w,key){
 root.dataset.word=key
 const panel=root.querySelectorAll('[role=tabpanel]')[w.platform==='X'?0:1]
 panel.innerHTML=detailBody(w,0,root.id==='lens-preview',key)
}
function detailBody(w,sub,metrics,panelWord=''){
 const t=tag(w),qs=w.quotes
 const more=text=>'<button type="button" class="bare" data-c="more" data-k="'+esc(w.id)+'" data-sub="'+sub+'">'+text+' ↗</button>'
 if(sub===1&&metrics)return metrics+graph(w,'preview')+shareLine(w.id)+more('完整数据')
 if(sub===1)return '<section>'+graph(w,'detail')+evidence(w)+'</section>'
 if(sub===0){
  const relevance=q=>Number(intent(q))+Number(/会员|工程文件/.test(q))+2*Number(/会员|工程文件|多少钱|手动修改|怎么用|怎么做|收费|\d+[个条段]素材|电脑配置/.test(q))+3*Number(/剪不动|做不出|带不动|卡死|找不到/.test(q))
  const subset=qs.filter(q=>hasWord(q,panelWord)).sort((a,b)=>relevance(b)-relevance(a))
  const quote=q=>'<div class="quote">'+esc(q)+(w.platform!=='X'&&writable()?' '+cn('excerpt','存观察',q):'')+'</div>'
  const rest='展开其余 '+(subset.length-2)+' 条'
  const expand=metrics?more(subset.length>2?rest:'完整摘录'):subset.length>2?'<details><summary>'+rest+'</summary>'+subset.slice(2).map(quote).join('')+'</details>':''
  return '<section><div class="line"><h3>评论在问什么</h3><small>'+qs.length+' 条去重摘录</small></div>'+
   (qs.length?cloud(qs,panelWord,'pword',metrics?8:Infinity)+subset.slice(0,2).map(quote).join('')+'<div class="line">'+expand+'<small>点词查看摘录，仅代表样本</small></div>':'<p class="sub">暂无评论原文，建议仅供试拍。</p>')+'</section>'+
   '<div class="idea"><h3>脚本后半段 · 建议实拍</h3><p>'+esc(idea(w,panelWord))+'</p>'+btn('copy','复制建议',w.id,'bare')+'<span role="status" class="sub"></span>'+(w.platform!=='X'&&writable()?cn('idea','收藏这条建议',idea(w,panelWord)):'')+'</div>'
 }
 if(metrics)return '<h3>可能人群</h3><p>'+esc(people(w).join('、')||'待判断')+'</p><small>根据内容推测，含待验证方向。</small><h3>城市与商品</h3><p>'+esc([t.city||'城市未标注',marker(w),t.item].filter(Boolean).join(' · '))+'</p>'+(url(t.url)?link(url(t.url),'查看商品参考'):'')+more('查看依据与编辑')
 return '<section><h3>人群、城市与商品</h3><p class="sub">'+(t.person?'团队目标 · '+esc(t.person)+'<br>':'')+(w.cases.length?'内容线索与场景推测，不代表实际观众。待验证为试投建议。<br>'+esc(w.cases.map(c=>c[0]).join('、'))+'<br><small>'+w.cases.map(([k,m,source])=>esc(k+' ← '+source+'「'+m+'」')).join('<br>')+'</small>':'人群待判断')+'</p><p>'+esc(t.city||'未指定城市层级')+'　·　'+esc(marker(w))+(t.at?' · 公开入口 '+dt(t.at):'')+'</p>'+(t.item?'<p>'+esc(t.item)+'</p>':'')+(url(t.url)?link(url(t.url),'查看商品参考'):'')+
 '<details><summary>编辑人群、城市和商品</summary><form id="edit"><label>目标人群<select name="person">'+opts('保留自动推测',D.audience,t.person)+'</select></label><label>目标城市层级<select name="city">'+opts('未指定',cities,t.city)+'</select></label><label>挂车核验<select name="cart">'+opts('未核实',cart.slice(0,2),t.cart)+'</select></label><label>商品名<input name="item" value="'+esc(t.item)+'" maxlength="90"></label><label>商品参考链接<input type="url" name="url" value="'+esc(t.url)+'" placeholder="https://…"></label><p class="sub">仅记录原作公开商品页。自己的佣金需另查推广资格、商品计划及归因。</p><button class="primary">保存团队标注</button><p role="alert" id="error"></p></form></details></section>'
}
function redrawDetail(){
 const target=$('lens-detail'),w=byId.get(current)
 if(target&&w){target.outerHTML=analysis(w);activate($('lens-detail'),byId.get(current)?.platform==='X'?2:3,false)}
}
async function persist(kind,key,value,quick){
 if(pending)return
 const inline=!document.querySelector('dialog[open] .lens')
 const msg=inline?document.querySelector('#content .index-board .lens-msg,#lens-preview .lens-msg,#watching .lens-msg'):document.querySelector('#sheet .lens-msg')
 if(!quick&&!msg)return
 const report=text=>{if(quick)notify(text);else msg.textContent=text}
 if(!raw.account){report('请登录 yuntu.example.org 保存共享设置');return}
 pending=true
 if(quick)quick.setAttribute('aria-busy','true')
 else report('正在保存…')
 try{
  const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Desk-Account':raw.account},body:JSON.stringify({op:'insight',kind,key,value,before:saved.tags[key]||{}})})
  const result=await r.json()
  if(!r.ok)throw Error(result.error||'保存失败，请刷新后重试')
  const refocus=quick&&document.activeElement===quick
  raw.insights=result
  render()
  if(quick){
   if(refocus)document.querySelector('.author-toggle[data-work="'+CSS.escape(quick.dataset.work)+'"]')?.focus({preventScroll:true})
   notify(value?'已加入我的观察，名单对团队可见':'已取消我的观察，其他成员不受影响')
   return
  }
  if(inline){
   const status=document.querySelector('#content .index-board .lens-msg,#lens-preview .lens-msg,#watching .lens-msg')
   if(status)status.textContent=kind==='authors'?(value?'已加入我的观察，名单对团队可见':'已取消我的观察，其他成员不受影响'):value?'已加入监控，等待轮询':'已移除监控'
   return
  }
  if(!msg.isConnected)return
  if($('lens-detail')){
   if(kind==='authors'){
    const button=msg.parentNode.querySelector('[data-c=star]')
    button.textContent=followed(key)?'取消观察':'＋ 观察作者'
    button.parentElement.querySelector('.watch-faces')?.remove()
    button.insertAdjacentHTML('afterend',watchFaces(key))
   }else redrawDetail()
  }else drawGroup()
  document.querySelector('#sheet .lens-msg').textContent=kind==='tags'?'团队标注已保存':'观察名单已更新，将在定时采集时轮询'
 }catch(e){report(e.message||'网络异常，请重试')}
 finally{quick?.removeAttribute('aria-busy');pending=false}
}
document.addEventListener('change',e=>{
 const k=e.target.dataset.lens
 if(!k)return
 f[k]=e.target.value;render()
 document.querySelector('[data-lens="'+k+'"]')?.focus({preventScroll:true})
})
document.addEventListener('submit',e=>{
 if(!e.target.closest('.lens,#watching'))return
 e.preventDefault()
 const x=Object.fromEntries(new FormData(e.target))
 if(e.target.matches('[data-monitor]')&&x.k.trim())return persist('keys',x.k.trim(),true)
 if(['authors','watch-form'].includes(e.target.id)&&x.author.trim()){
  const name=x.author.trim()
  return persist('authors',x.platform+' · '+(x.platform==='X'?'@'+name.replace(/^@/,''):name),true)
 }
 if(e.target.id==='edit'){
  if(x.url&&!url(x.url)){$('error').textContent='请填写抖音、精选联盟、B 站、京东、淘宝或天猫 HTTPS 商品页。';return}
  if((x.item||x.url)&&x.cart!==cart[0]){$('error').textContent='保存商品前请选择已确认挂车。';return}
  return persist('tags',current,x)
 }
})
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-c]')
 if(!b)return
 const {c,k}=b.dataset
 if(c==='expand'){
  expanded=!expanded
  b.setAttribute('aria-expanded',String(expanded))
  $('work-extra').hidden=!expanded
 }
 if(c==='summary'){f=k?{kind:k}:{};render();document.querySelector('[data-c=summary][data-k="'+CSS.escape(k)+'"]')?.focus({preventScroll:true})}
 if(c==='clear'){f={};render();document.querySelector('[data-c=expand]')?.focus({preventScroll:true})}
 if(['comments','demand','guide','watch'].includes(c))openGroup(c)
 const root=b.closest('.story-analysis'),row=byId.get(root?.dataset.entry)
 if(c==='sub')activate(root,Number(k))
 if(c==='plot'){openWork(k);activate($('lens-detail'),byId.get(k)?.platform==='X'?1:2)}
 if(c==='more'){
  openWork(k)
  const full=$('lens-detail')
  if(full&&row){
   activate(full,b.dataset.sub===undefined?0:Number(b.dataset.sub)+Number(row.platform!=='X'))
   if(b.dataset.sub==='0'){
    selectWord(full,row,root.dataset.word||'')
    const extra=full.querySelector('[role=tabpanel]:not([hidden]) details')
    if(extra)extra.open=true
   }
  }
 }

 if(c==='word'){word=k;drawGroup()}
 if(c==='pword'&&row){
  selectWord(root,row,root.dataset.word===k?'':k)
  root.querySelector('[data-c=pword][data-k="'+CSS.escape(k)+'"]')?.focus({preventScroll:true})
 }
 if(c==='key'&&saved.keys.some(t=>t.toLowerCase()===k.toLowerCase()))return
 if(c==='key'||c==='del')return persist('keys',k,c==='key')
 if(c==='star'){
  const name=authorKey(k)
  return persist('authors',name||k,!followed(k),b.closest('.author-toggle'))
 }
 if(c==='copy'){
  const msg=b.nextElementSibling
  try{await navigator.clipboard.writeText(b.previousElementSibling.textContent);msg.textContent=' 已复制'}
  catch{msg.textContent=' 请手动复制上方建议'}
 }
})

// The library belongs to the signed-in account. No notebook data enters team picks.
const localBook='topicdesk.creative.v1'
let book=[],shelf='draft',savingBook=false,bookChanged
const writable=()=>Array.isArray(raw.creative)||!raw.account&&!raw.cloud
const privacy=()=>raw.account?'仅自己可见':'仅保存在本机当前浏览器'
function readBook(d){
 if(d.account||d.cloud)return d.creative||[]
 try{return JSON.parse(localStorage.getItem(localBook)||'[]')}catch{return []}
}
const cn=(act,text,key='',cls='bare')=>'<button type="button" class="'+cls+'" data-create="'+act+'" data-ref="'+esc(key)+'">'+esc(text)+'</button>'
const cut=(s,n)=>s.length>n?s.slice(0,n).replace(/[\uD800-\uDBFF]$/,'')+'…':s
const personal=id=>book.filter(n=>n.work===id)
const scriptFor=id=>personal(id).find(n=>n.kind==='draft')
const notes=()=>book.filter(n=>n.kind==='note')
const sourceName=n=>(n.work.startsWith('b:')?'B站':'抖音')+' · '+n.author
const sourceLink=n=>link(n.work.startsWith('b:')?'https://www.bilibili.com/video/'+n.work.slice(2):'https://www.douyin.com/video/'+n.work,'原作')
const groupsFor=[
 ['核对结果',/表格|报价|核对|查漏|误删|准确|漏项|对账|Excel|检查|校验|测评/i],
 ['验证耗时',/批量|提效|效率|省时|耗时|计时|等待|自动剪辑|返工|报价|工作流|剪不动/],
 ['前后对比',/对比|对照|盲选|两版|猜一猜|评测|测评|实测|差别/],
 ['剪辑演示',/剪辑|剪映|口播|剪片|Vlog/i],
 ['获客转化',/获客|线索|销售|成交|私域|询盘/],
 ['课程实操',/培训|上课|课程|教学|课堂|备课/],
 ['图片演示',/生图|图片|出图|修图|海报|设计图/],
 ['费用比较',/付费|会员|订阅|免费|收费|价格|成本/],
 ['开发部署',/编程|部署|代码|开发|Codex/i]
]
function matchesFor(w){
 const context=w.title+' '+w.quotes.slice(0,10).join(' ')
 const tags=groupsFor.filter(([,re])=>re.test(context))
 const candidates=[]
 const draft=scriptFor(w.id)
 for(const n of notes()){
  if(n.work===w.id||n.hidden?.includes(w.id)||draft?.refs.includes(n.key))continue
  const shared=tags.filter(([,re])=>re.test(n.text))
  if(!shared.length)continue
  const last=book.find(r=>r.kind==='draft'&&r.refs.includes(n.key)&&r.feedback)
  candidates.push({n,reason:shared[0][0],score:shared.length,last})
 }
 const seen=new Set()
 return candidates.sort((a,b)=>b.score-a.score).filter(({n})=>{
  const key=n.text.replace(/[\p{P}\s]/gu,'')
  if(seen.has(key))return false
  seen.add(key);return true
 }).slice(0,2)
}
function brief(w){
 const theme=clouds(w.quotes)[0]
 const hit=theme?w.quotes.filter(q=>hasWord(q,theme[0])):[]
 const batch=w.quotes.find(q=>/(?:视频|素材).{0,4}\d{2,4}[个条段].{0,14}剪不动/.test(q))
 const quote=batch||hit.find(intent)||hit[0]||''
 const proof=quote?(batch?'一条自述':hit.length+' 条提到「'+(shortNeed[theme[0]]||theme[0])+'」')+' · “'+cut(quote,56)+'”':
  w.quotes.length?'仅据标题推测，摘录里还没找到明确需求。':'仅据标题推测，暂无评论原文。'
 const clean=w.title.split('#')[0].trim()||w.title
 let angle=theme?'把「'+theme[0]+'」拍成一次实测。':'用一次实际操作检验「'+cut(clean,24)+'」的效果。'
 let shot=theme?endings[theme[0]]:idea(w)
 if(batch){
  angle='素材太多剪不动，自动粗剪算上返工还省时吗？'
  shot='同批素材剪两版，分别计时操作、等待和返工，再对比成片。'
 }else if(/报价表|比价|对账|核对表格/.test(clean+' '+quote)){
  angle='把几张报价表交给 AI，算出的低价经得起核对吗？'
  shot='用模拟表先算好答案，设置同名不同规格和含税差异，逐项核价并计时。'
 }else if(!theme){
  const scene=[
   [/选题库|选题工具|选题台/,'换一个行业，这套选题工具还能找出值得拍的内容吗？','用两个行业词各跑一次，标出重复和跑题的候选，再展示你会留下哪一条。'],
   [/工作流|自动化|[Aa]gent|智能体/,'这套流程交给新手，哪一步仍需要人判断？','拿一份模拟任务从头跑到交付，标记人工接手的位置，分开记录等待和修改时间。'],
   [/剪辑|剪映|口播/,'AI 剪完，哪些地方还得人来改？','同一段口播先盲听两版，标出漏删和误删，计入手动修正时间。'],
   [/生图|出图|海报|绘画|图片/,'同一张参考图，改一个条件能否保持主体一致？','固定参考图只换背景，放大对照边缘、文字和人物细节。'],
   [/获客|私域|成交|销售/,'从一条真实咨询到下一次跟进，哪一步值得交给 AI？','模拟一段客户咨询，对照两版回复，圈出需要销售再确认的条件。'],
   [/编程|代码|开发|Codex/i,'只看演示能不能复现？从零走一遍。','录下环境准备、第一次运行和一个边界输入，保留报错或通过的结果。'],
   [/视频|动画|运镜/,'同一个动作生成两次，哪个细节最难保持？','固定素材与描述，把两版停在同一动作，逐帧检查主体和背景。'],
   [/发布|更新|模型|升级/,'这次变化对日常工作有用吗？','选一个日常任务，用相同输入对照旧办法和新办法，圈出实际差异。']
  ].find(([re])=>re.test(clean))
  if(scene)[,angle,shot]=scene
 }
 return {angle,proof,shot,quote}
}
function createPanel(w,compact){
 const {angle,proof,shot}=brief(w),own=personal(w.id),draft=scriptFor(w.id)
 const list=own.filter(r=>r.kind==='note'),existing=list.find(n=>n.text===shot)
 const related=matchesFor(w)
 const line=(label,text)=>'<div class="take-line"><b>'+label+'</b><span>'+esc(text)+'</span></div>'
 const actions=writable()?'<div class="take-actions">'+cn('draft',draft?'编辑拍摄稿':'写拍摄稿','','primary')+cn(existing?'edit':'quick',existing?'已存拍法':'收藏拍法',existing?.key)+cn('note','写观察')+'</div>':'<small>请刷新工作台以启用个人保存</small>'
 const reuse=related.map(({n,reason,last})=>'<div class="take-reuse"><small>可复用 · '+reason+'　'+esc(sourceName(n))+'</small><p>'+esc(cut(n.text,compact?36:150))+'</p>'+
 (last&&!compact?'<small>上次反馈 · '+esc(cut(last.feedback,90))+'</small>':'')+
 '<div>'+cn('adopt','采用并改写',n.key)+'　'+cn('view','出处',n.key)+'　'+cn('skip','不适用',n.key)+'</div></div>')
 return '<div class="take" data-work="'+esc(w.id)+'">'+line('拍什么',angle)+line('依据',proof)+line('怎么拍',shot)+actions+
 (list.length?cn('own','我的观察 · '+list.length+' 条'):'')+
 (compact?reuse.slice(0,1).join('')+(reuse.length>1?btn('more','再看 1 条可复用观察 ↗',w.id,'bare'):''):reuse.join(''))+
 '</div>'
}
function sourceStamp(n){
 return '<small>'+esc(sourceName(n))+'　'+(n.created?dt(n.created)+' 保存':'尚未保存')+'　'+sourceLink(n)+'</small><p>'+esc(cut(n.title,95))+'</p>'+
 (n.quote?'<blockquote>'+esc(n.quote)+'</blockquote>':'')
}
const key32=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
function entry(w,kind,text,quote=''){
 return {kind,work:w.id,key:key32(),revision:0,title:cut(w.title,230),author:cut(w.author,95),text,quote:cut(quote,390),refs:[],hidden:[],status:'待拍'}
}
function notebookRows(items){
 return items.map(n=>{
  const used=book.filter(r=>r.refs?.includes(n.key))
  return '<article class="take-row"><div><small>'+esc(sourceName(n))+' · '+dt(n.changed)+'　'+(n.kind==='draft'?esc(n.status):'已引用 '+used.length+' 次')+'</small>'+
   '<h3>'+esc(cut(n.kind==='draft'?n.title:n.text,100))+'</h3><p>'+esc(cut(n.kind==='draft'?n.feedback||n.text:n.title,90))+'</p></div>'+
   cn('edit',n.kind==='draft'?'拍摄与复盘':'查看观察',n.key,'')+'</article>'
 }).join('')
}
export function deskTabs(){
 const count=k=>book.filter(r=>r.kind===k).length
 return '<div class="take-tabs">'+[['draft','拍摄稿 · '+count('draft')],['note','我的观察 · '+count('note')],['team','原有制作记录']].map(([k,t])=>cn('switch',t,k,shelf===k?'primary':'')).join('')+'</div>'
}
export function personalShelf(){
 if(shelf==='team')return ''
 const items=book.filter(r=>r.kind===shelf)
 return '<div class="take-shelf"><div class="take-search"><input type="search" aria-label="搜索个人创作" placeholder="搜索标题、作者、观察或复盘"><small>'+privacy()+' · 跨频道</small></div><div class="take-list">'+
 (notebookRows(items)||'<div class="blank">'+(shelf==='draft'?'从抖音或 B 站作品的「创作建议」点「写拍摄稿」，保存后在这里继续。':'点「收藏拍法」或在评论旁点「存观察」，下次遇到相似题材时会提示你。')+'</div>')+'</div></div>'
}
document.addEventListener('input',e=>{
 if(!e.target.matches('.take-search input'))return
 const q=e.target.value.toLowerCase().trim()
 const items=book.filter(r=>r.kind===shelf&&[r.title,r.author,r.text,r.quote,r.feedback,r.status].join(' ').toLowerCase().includes(q))
 document.querySelector('.take-list').innerHTML=notebookRows(items)||'<p class="blank">没有匹配记录</p>'
})
const notebookDialog=document.createElement('dialog')
notebookDialog.id='take-editor'
notebookDialog.setAttribute('aria-label','个人创作')
notebookDialog.setAttribute('closedby','any')
document.body.append(notebookDialog)
let dirty=false
function closeEditor(){
 if(!savingBook&&(!dirty||confirm('还没有保存，放弃这次修改吗？')))notebookDialog.close()
}
notebookDialog.oncancel=e=>{e.preventDefault();closeEditor()}
function dialogBody(body){
 dirty=false
 notebookDialog.innerHTML='<div class="take-head"><small>'+privacy()+'</small>'+cn('close','关闭')+'</div>'+body+'<p role="alert"></p>'
 if(!notebookDialog.open)notebookDialog.showModal()
 notebookDialog.scrollTop=0
}
function editEntry(n,add){
 const draft=n.kind==='draft'
 const statuses=['待拍','拍摄中','已发布','暂缓']
 const sources=notes().filter(r=>n.refs?.includes(r.key)||r.work===n.work||add?.key===r.key)
 const savedRefs=n.refs||[]
 const review= draft?'<div class="take-fields"><label>制作状态<select name="status">'+statuses.map(s=>'<option '+(s===n.status?'selected':'')+'>'+s+'</option>').join('')+'</select></label>'+
 '<label>发布作品<input name="published" maxlength="500" placeholder="作品链接或标题，手动关联" value="'+esc(n.published)+'"></label></div>'+
 '<label>发布反馈与下一步<textarea name="feedback" rows="3" maxlength="1200" placeholder="谁试过了？哪一步没用？下次准备改什么？">'+esc(n.feedback)+'</textarea></label><small>这里只记录状态，不会发布作品。</small>':
 '<label>片段位置（选填）<input name="mark" maxlength="20" placeholder="例如 00:48" value="'+esc(n.mark)+'"></label>'
 const used=book.filter(r=>r.kind==='draft'&&r.refs.includes(n.key))
 const recaps=used.map(d=>'<p class="take-context">已用于「'+esc(cut(d.title,45))+'」 · '+esc(d.status)+'<br>'+esc(d.feedback||'待复盘')+'</p>').join('')
 const option=r=>'<option value="'+esc(r.key)+'">'+esc(sourceName(r)+' · '+cut(r.text,45))+'</option>'
 const picker=draft&&notes().length?'<div class="take-fields"><label>引用我的观察<select name="choose"><option value="">选择已保存的观察</option>'+[...new Set([...sources,...notes()])].map(option).join('')+'</select></label>'+cn('insert','引用到稿件','','')+'</div><div class="take-refs"></div>':''
 dialogBody('<h2>'+(draft?'拍摄稿与复盘':'我的观察')+'</h2>'+sourceStamp(n)+
 '<form><label>'+(draft?'拍摄稿':'我想记住什么')+'<textarea name="text" required rows="'+(draft?7:4)+'" maxlength="'+(draft?7000:600)+'" placeholder="写下值得借鉴的做法或不同意见">'+esc(n.text)+'</textarea></label>'+picker+review+recaps+
 (!draft&&n.hidden?.length?'<label><input type="checkbox" name="restore"> 恢复在 '+n.hidden.length+' 条作品中隐藏的推荐</label>':'')+
 '<div class="take-actions"><button type="submit" class="primary">'+(draft?'保存拍摄稿':'保存观察')+'</button>'+(n.revision?cn('delete','删除'):'')+'</div></form>')
 const form=notebookDialog.querySelector('form')
 const refs=new Set(savedRefs)
 const area=form.elements.text
 function paintRefs(){
  const list=form.querySelector('.take-refs')
  if(list)list.innerHTML=[...refs].map(k=>{
   const r=book.find(v=>v.key===k)
   return '<p>'+(r?esc(cut(r.text,65))+' · '+sourceLink(r):'原观察已移除')+' '+cn('detach','解除关联',k)+'</p>'
  }).join('')
 }
 function insert(r){
  if(!r)return warn('请先选择一条观察')
  if(refs.has(r.key))return warn('这条观察已经引用')
  notebookDialog.querySelector('[role=alert]').textContent=''
  const next=area.value+'\n\n参考拍法 · '+r.text
  if(next.length>7000)return warn('稿件太长，请缩短后再引用')
  area.value=next;refs.add(r.key);paintRefs();dirty=true
 }
 paintRefs()
 if(add)insert(add)
 form.oninput=()=>{dirty=true}
 form.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.create==='insert')insert(notes().find(r=>r.key===form.elements.choose.value))
  if(b.dataset.create==='detach'){refs.delete(b.dataset.ref);paintRefs();dirty=true}
  if(b.dataset.create==='delete'&&confirm('删除这条个人记录？已引用到稿件里的文字会保留。'))saveEntry(n,true,b)
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const v=Object.fromEntries(new FormData(form))
  if(!v.text.trim())return warn('请填写内容')
  const next={...n,text:v.text.trim()}
  if(draft)Object.assign(next,{refs:[...refs],status:v.status,published:v.published.trim(),feedback:v.feedback.trim()})
  else Object.assign(next,{mark:v.mark.trim(),hidden:v.restore?[]:n.hidden})
  saveEntry(next,false,e.submitter)
 }
 area.focus({preventScroll:true})
}
function warn(text){
 if(notebookDialog.open)notebookDialog.querySelector('[role=alert]').textContent=text
 else if($('modal')?.open&&$('feedback'))$('feedback').textContent=text
 else notify(text)
}
function paintBook(){
 for(const root of document.querySelectorAll('.story-analysis')){
  const w=byId.get(root.dataset.entry),take=root.querySelector('.take')
  if(w&&take)take.outerHTML=createPanel(w,root.id==='lens-preview')
 }
 if(page===6)render()
}
async function saveEntry(n,remove,b){
 if(savingBook)return
 if(!remove&&n.kind==='note'&&notes().some(v=>v.key!==n.key&&v.work===n.work&&v.text===n.text&&v.quote===n.quote))return warn('已经存过这条观察')
 savingBook=true
 if(b)b.disabled=true
 const owner=raw.account
 try{
  if(owner){
   const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Desk-Account':owner},body:JSON.stringify({op:'creative',record:n,remove})})
   const v=await res.json()
   if(raw.account!==owner||!res.ok||!v.creative)throw Error(v.error||'账号状态已变化，请刷新')
   book=raw.creative=v.creative;bookChanged?.(book)
  }else{
   if(!writable())throw Error('请登录后再保存')
   const prev=readBook(raw)
   if((prev.find(r=>r.key===n.key)?.revision||0)!==n.revision)throw Error('内容已变化，请刷新后重试')
   const next=prev.filter(r=>r.key!==n.key)
   if(!remove)next.unshift({...n,created:n.created||Date.now(),changed:Date.now(),revision:n.revision+1})
   localStorage.setItem(localBook,JSON.stringify(next));book=next
  }
  if(notebookDialog.open)notebookDialog.close()
  paintBook()
  warn(remove?'已删除':b?.dataset.create==='skip'?'已隐藏，可在我的观察恢复':n.kind==='draft'?'已保存到「我的选题 · 拍摄稿」':'已保存到「我的选题 · 我的观察」')
 }catch(e){warn(e.message||'保存失败，请重试')}
 finally{savingBook=false;if(b)b.disabled=false}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-create]')
 if(!b||savingBook)return
 const {create:act,ref}=b.dataset
 const n=book.find(r=>r.key===ref)
 if(act==='close')return closeEditor()
 if(act==='switch'){shelf=ref;render();return}
 if(act==='edit'||act==='view'){if(n)editEntry(n);return}
 const w=byId.get(b.closest('.story-analysis')?.dataset.entry)
 if(!w||w.platform==='X'||!writable())return
 const {angle,shot,quote}=brief(w)
 if(act==='own')return dialogBody('<h2>我的观察</h2>'+notebookRows(personal(w.id).filter(r=>r.kind==='note')))
 if(act==='quick')return saveEntry(entry(w,'note',shot,quote),false,b)
 if(act==='skip'&&n)return saveEntry({...n,hidden:[...n.hidden,w.id]},false,b)
 if(act==='note')return editEntry(entry(w,'note','',quote))
 if(act==='excerpt')return editEntry(entry(w,'note','',ref))
 if(act==='idea')return saveEntry(entry(w,'note',ref),false,b)
 if(act==='draft'||act==='adopt'){
  const plan=scriptFor(w.id)||entry(w,'draft','开头 · '+angle+'\n\n演示 · '+shot+'\n\n收尾 · 展示实际结果，说明适用条件和仍需核实的一步。',quote)
  editEntry(plan,act==='adopt'?n:null)
 }
})
export const draftCount=()=>book.filter(n=>n.kind==='draft').length
