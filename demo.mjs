// Keep the demo isolated from scheduled collection, cloud sync and the local database.
process.env.DESK_TEST='1'
const {add,sample}=await import('./store.mjs')
const {candidate,fromDetail,saveVideo}=await import('./bili.mjs')
const {importX}=await import('./x.mjs')
const now=Date.now()-120000, hour=3600000
const topics=[
 ['AI 办公实测：两小时会议，能找全每个人的待办吗？','周一实验室',26840,8630,492000],
 ['同一份销售表，三款 AI 工具谁先找出异常订单？','小满做表格',18720,5820,301500],
 ['我用 AI 剪辑一场 40 分钟的访谈，最后手改了几处？','阿禾剪片',12470,4010,214800],
 ['一张手绘草图，能让 AI 编程工具做出能用的网页吗？','像素小站',8520,2380,120600],
 ['用 AI 给老照片上色，怎么保留家人的样子？','光影手记',5680,1280,87400],
 ['AI 办公实测：把散乱的报销单整理成一张表','简明办公',5210,1720,80320],
 ['用 AI 做 PPT，先写大纲能省几次返工？','演示札记',5140,1320,70900],
 ['让大模型检查简历，能挑出哪些细节？','实习手册',4970,1680,63980],
 ['我的第一条 AI 剪辑工作流，卡在哪一步？','小川影像',4520,1190,59280],
 ['AI 工具实测：给家里的旧书做检索目录','纸页之间',4360,1350,55900],
 ['零基础做一个 AI 编程项目需要几天？','橘子工坊',3840,1080,42600],
 ['AI 备课教程：从课本到随堂测验','青禾课堂',3260,790,38200]
]
for(const [i,[title,author,likes,saves,plays]] of topics.entries()){
 const id='700000000000000000'+i
 const published=new Date(now-(15+i*2)*hour+8*hour).toISOString().slice(0,16).replace('T',' ')
 add({id,title,author,published,kind:'AI 搜索',fans:String(3860+i*2710),watch:+!i})
 const quotes=i?[]:[['提示词怎么写，才能把每条任务的录音时间标出来？','326'],['两个人同时说话，怎么设置才能分清是谁接的任务？','197'],['没说截止日期会不会自己编一个？','98']]
 for(const [j,factor] of [0.03,0.09,0.18,0.36,0.49,0.74,1].entries()){
  const count=n=>String(Math.round(n*factor))
  sample(id,now-(6-j)*2*hour,'详情',[likes,likes/13,saves,likes/9].map(count),quotes,count(plays),860)
 }
}
const bvid='BV1DEMO00001'
const video=candidate([bvid,'零基础 AI 工作流实战：把课堂笔记做成复习卡片','知识放映室','','08:16'],'AI','周高收藏')
if(fromDetail(video,{bvid,pubdate:Math.floor((now-5*hour)/1000),stat:{view:93620,like:6730,favorite:3520,coin:860,reply:218,danmaku:122,share:342}},now))saveVideo(video,740)
importX([{at:now,board:'民间 AI 实验',rows:[{id:'2100000000000000000',author:'Demo Lab',user:'demo_lab',at:new Date(now-3*hour).toISOString(),text:'I built an AI agent to organize research notes.\nIt links every summary back to the exact paragraph in the source document.',metrics:'120 replies, 390 reposts, 2100 likes, 821 bookmarks, 52000 views'}]}])
await import('./server.mjs')
