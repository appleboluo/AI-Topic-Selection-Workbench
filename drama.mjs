// Only strong format or genre signals exclude a work. A generic “合集”,
// numbered unit in a course, or a model called Step 5 is not an episode.
const normalize=t=>String(t||'').normalize('NFKC').replace(/[\s\u200b-\u200d·_]/gu,'').toLowerCase()
const genre=/漫[画畫化]?剧|漫劇|短剧|短劇|动态漫|動態漫|沙雕漫|解说漫|有声漫|动画剧|条漫剧|漫改剧|动漫剧|剧漫|微短[剧劇]|泡面番|ai番剧|ai剧集|ai连续剧|ai小剧场|aianimeseries|motioncomic|comicdrama|shortdrama|verticaldrama/
const serial=/第[一二三四五六七八九十百零两0-9]{1,5}[话話集]|[0-9]+[-~至到][0-9]+集|全[0-9]+集|大结局|一口气看完|连载|纯享版|全集|续集|正片|番外|爽文|霸总|重生|穿越|逆袭|修仙|玄幻|校花|逆天改命|热血番|虐剪|战斗番|打斗|剧情|小剧场|漫改|恋爱番/
const fiction=/动漫|动画|二次元|漫画|动画片|短片|小说改编|全片由|本片由|全片使用|全片用|ai电影|ai美剧|自制美剧|ai剧场|ai故事|剧集|放映厅|电影级|电视剧|ai全民制作人|ai月月抢位赛|ai创作浪潮|未来导演|ai原创|aigc创作|《[^》]+》/
const lessons=/新模型|模型测试|模型实测|模型评测|模型对比|模型测评|preview|可灵[0-9.]*测试|课程|教学|实操|教程|训练营|公开课|培训|办公|提示词|工作流|零基础|入门|编程|编写|代码|课件|知识动画|数据可视化|科普|函数|讲解|实战|经验分享|讲透|指南/
// Match a whole-work credit, not a tool name or an author campaign tag.
const jimengCredit=/(?:全[片篇]|本[片篇]|(?:本|整[条部支段个])视频|整[片篇]|整[部支]短片)(?:均|全部|完全|皆)?(?:由|在|用|使用|采用|基于|通过)[:@#「【]*即[梦夢](?:ai)?(?:web[版端]?|网页[版端]|电脑[版端]|画布|app|[0-9]+(?:\.[0-9]+)*)?(?:完成|一键|进行|全程)?(?:创作(?!者)|制作|生成|创制|直出)/
export function dramaReason(w){
 const raw=[w.title||w.name,w.titleZh,w.text,w.textZh].filter(Boolean).join(' ')
 const s=normalize(raw)
 if(genre.test(s))return '明确漫剧或短剧'
 if(jimengCredit.test(s))return '即梦整片创作署名'
 if((w.keywords||[]).some(k=>genre.test(normalize(k)))&&!lessons.test(s))return '剧类专词来源'
 if(/剧情小剧场|动画片段|国风动画|ai动漫|ai动画|动画短片|动漫短片|动漫解说|原创动画|ai漫画|二次元动画/.test(s)&&!lessons.test(s))return '动画叙事'
 if(fiction.test(s)&&(serial.test(s)||/(?:^|[^a-z])ep[0-9]{1,3}\b/i.test(raw)||/》[0-9]{1,3}|《[^》]+》.*(?:合集|全片|番剧|未来导演|ai创作浪潮)/.test(s))&&!lessons.test(s))return '连载或剧情作品'
 return ''
}
