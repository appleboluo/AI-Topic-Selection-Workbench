import sqlite3, json, unittest, datetime
import push
from unittest.mock import patch
H=push.HOUR
NOW=int(datetime.datetime(2026,12,15,7,tzinfo=push.ZONE).timestamp()*1000)
VID='7719255287635040083'
URL='https://open.feishu.cn/open-apis/bot/v2/hook/'+'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
class TestPush(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(':memory:')
        push.init(self.db)
        self.db.execute('create table replica(id integer, body text, stamp integer)')
        self.row={'id':VID,'likes':2000,'saves':120}
        self.w=dict(id=VID,publishedAt=NOW-H,title='标题 <@all> [链接](https://example.com)',notes='私人信息',head={'likes':'2000','saves':'120'})
        self.d={'works':[self.w],'pushPool':[self.row]}
        self.p={'action':'save','hook':URL,'options':push.DEFAULTS,'active':True}
        self.sent=[]
        self.cfg()
        self.image='img_v3_test_image_key'
        self.db.execute('insert into cover_jobs values(?,?,?)',(VID,NOW,self.image))
        self.db.commit()
    def cfg(self):
        push.configure(self.db,self.p,self.d,NOW)
    def tick(self,t=NOW,fail=''):
        with self.db:
            self.db.execute('delete from replica')
            self.db.execute('insert into replica values(1,?,?)',(json.dumps(self.d),t))
        push.tick(self.db,t,lambda key,body:self.sent.append(body) or fail)
    def test_upgrade(self):
        self.row.update(likes=5000)
        self.tick(NOW)
        self.assertFalse(self.sent)
        self.tick(NOW+H)
        self.assertFalse(self.sent)
        self.tick(NOW+H+2000)
        self.row.update(likes=100000)
        self.tick(NOW+H+3000)
        self.tick(NOW+H+4000)
        self.assertEqual(len(self.sent),1)
        self.assertIn('超级爆款',str(self.sent[0]))
        for private in ['私人信息','@all','example.com',URL]:
            self.assertNotIn(private,str(self.sent))
        self.assertNotIn(URL.split('/')[-1],json.dumps(push.settings(self.db)))
    def test_public_counts(self):
        self.w['author']='账号 <@all>'
        self.w['head'].update(at=NOW,likes='10万',plays='12.3万',comments='0',shares='1,234',quotes=['评论原文'])
        self.row.update(likes=100000)
        self.tick()
        card=self.sent[0]
        elements=card['body']['elements']
        self.assertEqual(elements[0]['columns'][0]['elements'][0]['img_key'],self.image)
        actions=[c['elements'][0] for c in elements[-1]['columns']]
        self.assertEqual([b['text']['content'] for b in actions],['看抖音原作','查看选题'])
        self.assertEqual([b['behaviors'][0]['default_url'] for b in actions],
            ['https://www.douyin.com/video/'+VID,'https://yuntu.example.org/#video-'+VID])
        body=json.dumps(card,ensure_ascii=False).replace('**','')
        for part in ['账号','12-15 06:00 发布','12-15 07:00 采集','播放 12.3万','点赞 10万','分享 1,234','收藏 120','评论 0']:
            self.assertIn(part,body)
        self.assertNotIn('评论原文',body)
        self.assertNotIn('@all',body)
        for value in ['',None,'播放指数 1234','—']:
            self.assertEqual(push.counter({'plays':value},'plays'),'未公开')
        self.assertEqual(push.counter({'plays':0},'plays'),'0')
        self.assertEqual(push.counter({},'comments'),'未展示')
    def test_cover_request(self):
        self.db.execute('delete from cover_jobs')
        self.row.update(likes=100000)
        self.tick()
        self.assertFalse(self.sent)
        self.assertEqual(push.cover_sync(self.db,None,NOW+5000),VID)
        with self.assertRaises(ValueError):
            push.cover_sync(self.db,dict(video=VID,key='https://example.com/a'),NOW+6000)
        self.assertEqual(push.cover_sync(self.db,dict(video='8'*19,key=self.image),NOW+8000),VID)
        self.assertIsNone(push.cover_sync(self.db,dict(video=VID,key=self.image),NOW+9000))
        self.tick(NOW+15000)
        self.tick(NOW+30000)
        self.assertEqual(len(self.sent),1)
        self.assertIn(self.image,str(self.sent))
    def test_cover_expiration(self):
        self.db.execute('delete from cover_jobs')
        self.row.update(likes=100000)
        self.tick()
        self.tick(NOW+push.COVER_WAIT)
        self.assertEqual(len(self.sent),1)
        self.assertNotIn('img_key',str(self.sent))
        self.assertEqual(str(self.sent).count('open_url'),2)
    def test_baseline(self):
        self.row.update(likes=200000)
        self.cfg()
        self.tick()
        self.assertFalse(self.sent)
        push.configure(self.db,{'action':'test'},self.d,NOW)
        self.tick()
        self.tick()
        self.assertEqual(len(self.sent),1)
        self.assertIn('连接测试',self.sent[0])
    def test_rate_and_retry(self):
        self.row.update(measured=NOW-3*H,saveSpeed=501)
        self.tick()
        self.assertFalse(self.sent)
        self.row.update(measured=NOW)
        self.tick(NOW,'模拟错误')
        self.assertIn('失败',push.settings(self.db)['result'])
        self.tick(NOW+20000)
        self.assertEqual(len(self.sent),1)
        self.tick(NOW+300000)
        self.assertEqual(len(self.sent),2)
        self.assertIn('每小时新增收藏',str(self.sent[-1]))
    def test_no_digest(self):
        self.tick(NOW+2*H)
        self.tick(NOW+2*H+30000)
        self.assertFalse(self.sent)
    def test_stale(self):
        self.row.update(likes=100000)
        self.db.execute('insert into replica values(1,?,?)',(json.dumps(self.d),NOW-3*H))
        push.tick(self.db,NOW,lambda k,b:self.fail('stale'))
        self.w.update(publishedAt=NOW-25*H)
        self.tick()
        self.assertFalse(self.sent)
        self.row.update(measured=NOW,likeSpeed=2000)
        self.tick()
        self.assertEqual(len(self.sent),1)
    def test_old_hook_disabled(self):
        self.db.execute('update push_config set secret=?, test=1',('a'*36,))
        self.tick()
        self.assertFalse(self.sent)
        self.assertFalse(push.settings(self.db)['configured'])
    @patch('push.http.client.HTTPSConnection')
    def test_feishu(self,client):
        conn=client.return_value
        res=conn.getresponse.return_value
        res.status=200
        res.read.return_value=b'{"code":0}'
        self.assertEqual(push.post(URL,'测试'),'')
        client.assert_called_once_with('open.feishu.cn',timeout=10)
        method,path,raw,_=conn.request.call_args.args
        self.assertEqual(method,'POST')
        self.assertEqual('https://open.feishu.cn'+path,URL)
        self.assertEqual(json.loads(raw),{'msg_type':'text','content':{'text':'测试'}})
        self.row.update(likes=100000)
        self.tick()
        self.assertEqual(push.post(URL,self.sent[0]),'')
        self.assertEqual(json.loads(conn.request.call_args.args[2]),{'msg_type':'interactive','card':self.sent[0]})
        res.read.return_value=b'{"code":19024,"StatusCode":0}'
        self.assertIn('19024',push.post(URL,'test'))
    def test_hook_and_quiet(self):
        for url in [URL+'&a=b',URL.replace('open.feishu.cn','localhost'),URL.replace('https','http')]:
            self.p['hook']=url
            with self.assertRaises(ValueError):self.cfg()
        self.p.update(hook='',options=dict(push.DEFAULTS,quietFrom=22,quietTo=8))
        self.cfg()
        self.row.update(likes=100000)
        self.tick()
        self.assertFalse(self.sent)
        self.tick(NOW+H)
        self.assertEqual(len(self.sent),1)
        push.configure(self.db,dict(action='pause'),self.d,NOW+H)
        self.assertFalse(push.settings(self.db)['active'])
    def tearDown(self):
        self.db.close()
    def test_x_launch_and_card(self):
        name='x:'+VID
        h=dict(at=NOW,likes=10000,saves=1,shares=0,comments=4,views=5012345,viewAt=NOW)
        w=dict(id=name,board='深度访谈',handle='speaker',head=h,publishedAt=NOW-H,media='image',title='AI talk')
        self.d['x']=dict(at=NOW,rows=[w])
        self.tick()
        self.assertFalse(self.sent)
        self.assertEqual(self.db.execute("select count(*) from pushed where video=?",(name,)).fetchone()[0],1)
        w['id']='x:2132557293476823050'
        self.tick(NOW+100)
        self.assertIsNone(push.cover_sync(self.db,None,NOW+100))
        w['publishedAt']=NOW+200
        h.update(at=NOW+300,viewAt=NOW+300)
        self.tick(NOW+300)
        self.assertEqual(push.cover_sync(self.db,None,NOW+300),dict(video=w['id'],source='AI talk'))
        push.cover_sync(self.db,dict(video=w['id'],key=self.image,zh='人工智能访谈'),NOW+400)
        self.tick(NOW+500)
        self.tick(NOW+600)
        self.assertEqual(len(self.sent),1)
        card=json.dumps(self.sent[0],ensure_ascii=False)
        for value in ['https://x.com/speaker/status/2132557293476823050','https://yuntu.example.org/#x-2132557293476823050',self.image,'浏览','转帖','深度访谈']:
            self.assertIn(value,card)
    def test_x_thresholds(self):
        h=dict(at=NOW,viewAt=NOW)
        d={'x':{'rows':[dict(id='x:'+VID,board='科研突破',handle='abc',head=h,publishedAt=NOW-24*H)]}}
        for likes,views,saves,expected in [(9999,0,0,0),(10000,0,0,1),(2999,1000000,0,0),(3000,1000000,0,1),(999,0,3000,0),(1000,0,3000,1)]:
            h.update(likes=likes,views=views,saves=saves)
            self.assertEqual(len(push.x_candidates(d,NOW)),expected)
        self.assertFalse(push.x_candidates(d,NOW+1))
        h.update(viewAt=NOW-1,likes=3000,saves=0,views=1000000)
        self.assertFalse(push.x_candidates(d,NOW))
    def test_x_card_is_unambiguous_and_shows_measured_growth(self):
        w=dict(id='x:'+VID,board='大佬言论',handle='demo',head=dict(at=NOW,views=200,likes=10,saves=0),
               publishedAt=NOW-H,speed={'likes':dict(to=NOW,delta=8,**{'from':NOW-600000})})
        items=[(w['id'],w,'说明',10)]
        for preview in (True,False):
            c=push.message(items,NOW,self.image,preview=preview)
            for t in (c['header']['title']['content'],c['config']['summary']['content']):
                self.assertIn('推特（X）',t)
                self.assertIn('测试推送' if preview else '超级爆款',t)
            self.assertIn('赞 +8',json.dumps(c,ensure_ascii=False))
    def test_growth_thresholds_and_bad_measurements(self):
        h=dict(at=NOW,viewAt=NOW,likes=2400,views=600000,saves=800)
        w=dict(id='x:'+VID,board='深度访谈',handle='demo',head=h)
        d={'x':{'rows':[w]}}
        for hours,likes,views,saves in push.X_RATES:
            w['publishedAt']=NOW-hours*H
            for (key,name),limit in zip(push.X_FIELDS,(likes,views,saves)):
                sample={'from':NOW-H//4,'to':NOW,'delta':(limit+3)//4,'rate':0}
                w['speed']={key:sample}
                result=push.x_candidates(d,NOW)
                self.assertEqual(len(result),1,(key,hours))
                self.assertIn(name,result[0][2])
                label='新帖起量' if hours==1 else '高速增长'
                self.assertIn(label,json.dumps(push.message(result,NOW),ensure_ascii=False))
                self.assertFalse(push.x_candidates(d,NOW,growth_since=sample['from']+1))
                sample.update(delta=(limit+3)//4-1,rate=9999999)
                self.assertFalse(push.x_candidates(d,NOW))
        w['publishedAt']=NOW-H
        s={'from':NOW-H//6,'to':NOW,'delta':200000}
        w['speed']={'views':s}
        self.assertTrue(push.x_candidates(d,NOW))
        self.assertFalse(push.x_candidates(d,NOW+15*60000+1))
        h['viewAt']=NOW-1
        self.assertFalse(push.x_candidates(d,NOW))
        h['viewAt']=NOW
        for patch in [{'from':NOW-299999},{'from':NOW-1800001},{'to':NOW-1},{'delta':None},{'delta':-1},{'delta':600001}]:
            w['speed']={'views':{**s,**patch}}
            self.assertFalse(push.x_candidates(d,NOW))
        w['speed']={'views':s}
        w['publishedAt']=NOW-24*H-1
        self.assertFalse(push.x_candidates(d,NOW))
    def test_growth_incremental_delivery_and_dedupe(self):
        h=dict(at=NOW,likes=500,views=80000,saves=100,viewAt=NOW)
        w=dict(id='x:'+VID,board='科研突破',handle='author',publishedAt=NOW-H//2,head=h,media='image')
        self.d['x']=dict(at=NOW,rows=[w])
        w['speed']={'likes':{'from':NOW-H//6,'to':NOW,'delta':200}}
        self.tick()
        self.assertFalse(self.sent)
        self.assertIsNone(push.cover_sync(self.db,None,NOW))
        t=NOW+H//6
        h.update(at=t,likes=700,views=120000,saves=150,viewAt=t)
        w['speed']={k:{'from':NOW,'to':t,'delta':v} for k,v in [('likes',200),('views',40000),('saves',50)]}
        self.tick(t)
        self.assertEqual(push.cover_sync(self.db,None,t),w['id'])
        push.cover_sync(self.db,dict(video=w['id'],key=self.image),t+1000)
        self.tick(t+2000)
        self.tick(t+3000)
        self.assertEqual(len(self.sent),1)
        text=json.dumps(self.sent[0],ensure_ascii=False)
        for part in ('新帖起量','推特（X）','点赞约 +1,200/小时','浏览约 +240,000/小时','收藏约 +300/小时',self.image,'实测变化','查看选题','看 X 原帖'):
            self.assertIn(part,text)
        h['likes']=12000
        self.tick(t+4000)
        self.assertEqual(len(self.sent),1)
    def test_super_wins_both_and_growth_requires_fresh_readings_after_resume(self):
        h=dict(at=NOW,likes=11000,saves=300)
        w=dict(id='x:'+VID,board='民间 AI 实验',handle='author',publishedAt=NOW-H//2,head=h,
               speed={'saves':{'from':NOW-H//6,'to':NOW,'delta':40}})
        self.d['x']=dict(at=NOW,rows=[w])
        items=push.x_candidates(self.d,NOW)
        self.assertEqual(len(items),1)
        self.assertIn('超级爆款',str(push.message(items,NOW)))
        h['likes']=2000
        push.configure(self.db,{'action':'pause'},self.d,NOW)
        push.configure(self.db,dict(self.p,hook=''),self.d,NOW+1)
        self.tick(NOW+1000)
        self.assertFalse(self.sent)
    def test_x_bilingual_text_only_and_retry(self):
        self.tick()
        self.d['x']=dict(at=NOW,rows=[])
        self.tick()
        src='AI models keep getting better. How do you use them?'
        vid='x:'+VID
        w=dict(id=vid,board='科研突破',handle='author',publishedAt=NOW+1,head=dict(at=NOW+1000,likes=20000),title='编辑标题',text=src+'\nhttps://example.com')
        self.d['x']['rows']=[w]
        self.tick(NOW+1000)
        self.assertFalse(self.sent)
        self.assertEqual(push.cover_sync(self.db,None,NOW+1000),dict(video=vid,source=src))
        push.cover_sync(self.db,dict(video=vid,key='',zh='模型不断进步，你怎么用？'),NOW+2000)
        self.tick(NOW+3000)
        self.tick(NOW+4000)
        self.assertEqual(len(self.sent),1)
        en,cn,*rest=self.sent[0]['body']['elements']
        self.assertEqual(en['text']['content'],src)
        self.assertEqual(cn['text'],dict(tag='plain_text',text_size='notation',text_color='grey',content='（模型不断进步，你怎么用？）'))
        self.assertNotIn('编辑标题',str(self.sent))
        self.assertEqual(len(rest[-1]['columns']),2)
        self.assertFalse(push.english_excerpt(dict(text='OpenAI 新功能来了。')))
        self.assertNotIn('https:',push.english_excerpt(dict(text='Here is the demo https://example.com')))

    def test_completed_round_all_cards_and_repeat_only_next_round(self):
        t=NOW+7*H
        period={'slot':t,'previous':{}}
        self.d['round']=period
        self.d.update(works=[],pushPool=[],x={'rows':[],'at':NOW})
        for i in range(8):
            x=i>=4
            wid=('x:' if x else '')+str(int(VID)+i)
            old=dict(at=NOW,likes='100',saves='10',views='1,000')
            period['previous'][wid]=old
            head=dict(at=t,likes=100,saves=10,source='详情',viewAt=t)
            w=dict(id=wid,head=head,publishedAt=NOW-H,title='中文作品',board='深度访谈',handle='demo')
            if x:
                self.d['x']['rows'].append(w)
            else:
                self.d['works'].append(w)
                self.d['pushPool'].append(dict(id=wid,likes=100))
                self.db.execute('insert or ignore into cover_jobs values(?,?,?)',(wid,NOW,self.image))
            key=['likes','saves','views','likes'][i%4]
            head[key if x or key!='views' else 'plays']=int(old[key].replace(',',''))+7*push.DEFAULTS[('x' if x else 'dy')+key.title()]
            if i==3:
                head.update(likes=120000,saves=700)
                self.d['pushPool'][-1].update(likes=120000)
        self.tick(t)
        self.assertEqual(self.sent,[])
        period['done']=t
        self.d['busy']='补齐详情'
        self.tick(t)
        self.assertEqual(self.sent,[])
        self.d['busy']=''
        for i in range(12):self.tick(t+i*15000)
        self.assertEqual(len(self.sent),8)
        self.assertEqual(len({str(c['body']['elements'][-1]) for c in self.sent}),8)
        for card in self.sent:self.assertIn('两轮实测',str(card))
        text=str(self.sent)
        for value in ('超级爆款','两轮增长','100 → 120,000（+119,900）','收藏 +30.0/小时','播放 +10,000.0/小时','浏览 +30,000.0/小时'):
            self.assertIn(value,text)
        push.init(self.db)
        self.tick(t+200000)
        self.assertEqual(len(self.sent),8)
        t2=t+17*H
        w=self.d['works'][0]
        old=w['head']
        self.d['round']={'slot':t2,'done':t2,'previous':{VID:old}}
        w['head']=dict(old,at=t2,likes=old['likes']+1700)
        self.tick(t2)
        self.tick(t2+16000)
        self.assertEqual(len(self.sent),9)

    def test_interval_excludes_stale_rounded_missing_and_failed_messages(self):
        t=NOW+7*H
        self.w['publishedAt']=NOW-H
        self.w['head']=dict(source='详情',at=t,likes='1.2万',plays='未公开',saves='0')
        self.d['round']=dict(previous={VID:dict(at=NOW,likes='1',views='1',saves=1)},slot=t,done=t)
        self.tick(t)
        self.assertFalse(self.sent)
        self.w['head']['likes']='700'
        self.tick(t)
        self.assertFalse(self.sent)
        self.w['head']['likes']='701'
        self.tick(t,'飞书拒绝')
        self.assertEqual(self.db.execute('SELECT count(*) FROM round_sent WHERE stamp>0').fetchone()[0],0)
        self.tick(t+5*60000)
        self.assertEqual(len(self.sent),2)
        self.assertNotIn('播放 +',str(self.sent[-1]))
        self.assertIn('未公开',str(self.sent[-1]))
        x=dict(self.w,id='x:'+VID,handle='demo',board='大佬言论',head=dict(at=t,views=500000,viewAt=NOW))
        period=self.d['round']
        prev=period['previous'][x['id']]=period['previous'][VID]
        self.assertIsNone(push.interval_item(x,period,push.DEFAULTS))
        x['head']['viewAt']=t
        self.assertIsNotNone(push.interval_item(x,period,push.DEFAULTS))
        for bad in [t,t+1,t-19*H]:
            prev['at']=bad
            self.assertIsNone(push.interval_item(x,period,push.DEFAULTS))
