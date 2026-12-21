import os,sys,tempfile,unittest
from pathlib import Path

class Cloud(unittest.TestCase):
    def test_offline_edits(self):
        with tempfile.TemporaryDirectory() as folder:
            os.environ['STATE_DIRECTORY']=folder
            Path(folder,'device.sha256').write_text('test')
            import importlib.util
            path=Path('cloud.py').absolute()
            cwd=Path.cwd()
            try:
                os.chdir(folder)
                spec=importlib.util.spec_from_file_location('desk',path)
                mod=importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
            finally:
                os.chdir(cwd)
            reading={'id':'x:2130000000000000000','at':1234,'ms':800,'source':'X 详情','likes':'0','views':None}
            self.assertEqual(mod.archive([reading,reading]),{'received':2})
            self.assertEqual(len(mod.history(reading['id'])),1)
            self.assertRaises(ValueError,mod.archive,[dict(reading,id='malformed')])
            self.assertRaises(ValueError,mod.archive,[dict(reading,ms=-1)])
            original={'id':'7718517993843836658','status':'','notes':'','watch':0}
            snapshot={'works':[original],'runs':[],'busy':'','paused':False}
            self.assertTrue(mod.sync({'ack':0,'snapshot':snapshot})['ok'])
            new=dict(op='channel',version=0,id='',name='运营',terms=['教学','教学','账号定位'],platforms=['抖音'],paused=False)
            self.assertRaises(PermissionError,mod.submit,'review_d',new)
            self.assertRaises(ValueError,mod.submit,'editor',dict(new,platforms=[]))
            self.assertRaises(ValueError,mod.submit,'editor',dict(new,platforms=['X'],terms=['"bad']))
            saved=mod.submit('editor',new)
            self.assertEqual(saved['channelPlan']['groups'][1]['terms'],['教学','账号定位'])
            self.assertRaises(ValueError,mod.submit,'editor',new)
            self.assertEqual(mod.channel_plan()['version'],1)
            edited=mod.submit('editor',dict(new,version=1,id=saved['editedChannel'],platforms=['B站']))
            self.assertEqual(edited['channelPlan']['groups'][1]['platforms'],['B站'])
            op=dict(op='insight',kind='authors',key='X · @OpenAI',value=True)
            self.assertEqual(mod.submit('review_a',op)['authors'],[op['key']])
            self.assertRaises(ValueError,mod.submit,'review_a',dict(op,key='X · @OpenAI OR bad'))
            key=op['key']
            self.assertEqual(mod.submit('review_b',dict(op,value=False))['authors'],[key])
            together=mod.submit('review_b',dict(op,key='X · @openai',reviewer='review_d'))
            self.assertEqual(set(together['watchers'][key]),{'review_a','review_b'})
            self.assertEqual(mod.monitoring(),{'authors':[key],'keys':[]})
            self.assertEqual(list(mod.submit('review_a',dict(op,value=False))['watchers'][key]),['review_b'])
            self.assertEqual(mod.submit('review_b',dict(op,value=False))['authors'],[])
            mod.db.execute('INSERT INTO insights VALUES(?,?,?,?,?)',('authors',key,'true','admin',123))
            self.assertEqual(mod.monitoring(True)['watchers'][key],{'review_c':123})
            self.assertEqual(mod.submit('editor',dict(op,value=False))['authors'],[])
            tag=dict(city='超一线',person='',cart='已确认挂车',item='示例',url='https://www.douyin.com/product/123456')
            edit=dict(op='insight',kind='tags',key=original['id'],value=tag,before={})
            self.assertEqual(mod.submit('review_a',edit)['tags'][edit['key']],tag)
            self.assertRaises(ValueError,mod.submit,'review_b',edit)
            self.assertRaises(ValueError,mod.submit,'review_b',dict(edit,before=tag,value=dict(tag,url='https://evil.com')))
            self.assertNotIn('tags',mod.monitoring())
            for task in ('x','xr'):
                snapshot['x']={'paused':True}
                self.assertTrue(mod.sync({'ack':0,'snapshot':snapshot})['ok'])
                self.assertRaisesRegex(ValueError,'采集仅在每天',mod.apply,dict(op='refresh',key=task))
            self.assertEqual(mod.data()['cloud']['pending'],0)
            edit=dict(op='save',id=original['id'],notes='手改稿',status='待拍')
            # No heartbeat for more than 90 seconds. The cloud must stand alone.
            synced=mod.clock()
            mod.clock=lambda: synced+91000
            self.assertFalse(mod.data()['cloud']['online'])
            self.assertEqual(mod.data()['works'][0]['id'],original['id'])
            self.assertRaises(ValueError,mod.submit,'review_a',dict(op='refresh'))
            vote=dict(op='select',id=original['id'],selected=True)
            self.assertEqual(mod.submit('review_a',vote)['selections']['picks'][original['id']],['review_a'])
            mod.submit('review_a',dict(vote,selected=False))
            mod.submit('review_b',edit)
            self.assertEqual(mod.data()['works'][0]['notes'],'手改稿')
            events=mod.sync({'ack':0,'snapshot':snapshot})['events']
            self.assertTrue(mod.data()['cloud']['online'])
            self.assertEqual(events[0]['command'],edit)
            self.assertEqual(mod.data()['works'][0]['notes'],'手改稿')
            original.update(notes='手改稿',status='待拍')
            self.assertTrue(mod.sync({'ack':1,'snapshot':snapshot})['ok'])
            self.assertEqual(mod.data()['cloud']['pending'],0)
            self.assertEqual(mod.history(reading['id'])[0]['likes'],'0')
            self.assertRaises(ValueError,mod.apply,dict(op='verify'))
            self.assertRaises(ValueError,mod.apply,dict(op='add',url='https://example.com/'))
            key=original['id']
            pick=dict(op='select',id=key,selected=True)
            for user in ['review_a','review_a','review_b','editor','review_d','member_e','member_f','member_g','member_h','admin']:
                doc=mod.submit(user,pick)
            self.assertEqual(doc['selections']['picks'][key],list(mod.REVIEWERS))
            self.assertEqual(doc['me'],'review_c')
            self.assertEqual(doc['selections']['notes'],{})
            chosen=doc['selections']['chosen'][key]
            mod.submit('review_a',dict(pick,note='  拍开场  '))
            mod.submit('review_b',dict(pick,note='讲结尾'))
            mod.submit('admin',dict(pick,note='我的留言'))
            mod.submit('editor',dict(pick,note='自己的新留言'))
            doc=mod.submit('review_a',pick)
            self.assertEqual(doc['selections']['notes'][key],{'review_a':'拍开场','review_b':'讲结尾','review_c':'自己的新留言'})
            self.assertEqual(doc['selections']['chosen'][key],chosen)
            self.assertRaises(ValueError,mod.submit,'review_a',dict(pick,note='x'*501))
            self.assertRaises(ValueError,mod.submit,'review_a',dict(pick,note=2))
            self.assertRaises(ValueError,mod.submit,'review_a',dict(pick,note='伪造',reviewer='review_b'))
            self.assertRaises(ValueError,mod.submit,'review_a',dict(pick,note='伪造',selected=False))
            mod.submit('editor',dict(pick,note=''))
            self.assertIn('review_c',mod.selections()['picks'][key])
            self.assertNotIn('review_c',mod.selections()['notes'][key])
            self.assertEqual(doc['works'][0]['status'],'待拍')
            self.assertTrue(mod.sync({'ack':1,'snapshot':snapshot})['ok'])
            doc=mod.submit('review_b',dict(pick,selected=False))
            self.assertIn('cloud',doc)
            self.assertEqual(doc['selections']['notes'][key],{'review_a':'拍开场'})
            xkey='x:2132557293476823050'
            snapshot['x']={'rows':[dict(id=xkey,titleZh='测试中文')]}
            mod.sync({'ack':1,'snapshot':snapshot})
            mod.submit('review_d',dict(pick,id=xkey,note='保留原文'))
            mod.sync({'ack':1,'snapshot':snapshot})
            self.assertEqual(mod.selections()['notes'][xkey],{'review_d':'保留原文'})
            mod.submit('review_d',dict(pick,id=xkey,selected=False))
            self.assertNotIn(xkey,mod.selections()['notes'])
            self.assertEqual(doc['selections']['picks'][key],['review_a','review_c','review_d','review_e','review_f','review_g','review_h'])
            self.assertEqual(mod.data()['cloud']['pending'],0)
            self.assertEqual(mod.history(reading['id'])[0]['likes'],'0')
            self.assertRaises(ValueError,mod.submit,'editor',dict(pick,id='missing'))
            self.assertRaises(ValueError,mod.submit,'review_a',dict(pick,me='review_b'))
            self.assertRaises(ValueError,mod.submit,'review_a',dict(pick,selected=1))
            self.assertRaises(PermissionError,mod.submit,'review_c',pick)
            for user in mod.LOGIN_REVIEWER:
                doc=mod.submit(user,dict(edit,notes=user))
                self.assertEqual(doc['works'][0]['notes'],user)
                self.assertEqual(doc['account'],user)
                self.assertEqual(doc['me'],{'admin':'review_c','editor':'review_c','member_e':'review_e',
                                            'member_f':'review_f','member_g':'review_g','member_h':'review_h'}.get(user,user))
                names={'member_e':'成员戊','member_f':'成员己','member_g':'成员庚','member_h':'成员辛'}
                if user in names:
                    self.assertEqual(doc['selections']['names'][doc['me']],names[user])
                for action in (dict(op='pause',value=True),dict(op='pause',value=False),
                               dict(op='save',id=key,watch=True),dict(op='save',id=key,watch=False)):
                    mod.submit(user,action)
                self.assertRaisesRegex(ValueError,'采集仅在每天',mod.submit,user,dict(op='refresh',key='index'))
                self.assertTrue(mod.sync({'ack':mod.db.execute('SELECT max(id) FROM events').fetchone()[0],'snapshot':snapshot})['ok'])
            self.assertRaises(PermissionError,mod.submit,'unknown',edit)
            self.assertRaises(PermissionError,mod.submit,None,pick)
            bv='b:BV1EVC7zzEFw'
            snapshot['bili']={'rows':[{'id':bv,'title':'AI 视频'}]}
            mod.sync({'ack':999,'snapshot':snapshot})
            d=mod.submit('editor',dict(pick,id=bv,note='做个实测'))
            self.assertEqual(d['selections']['notes'][bv],{'review_c':'做个实测'})
            mod.submit('editor',dict(pick,id=bv,selected=False))
            mod.archive([dict(reading,id=bv,source='B站详情',coins='0',danmaku='60')])
            self.assertEqual(mod.history(bv)[0]['coins'],'0')
            self.assertEqual(mod.history(bv)[0]['danmaku'],'60')
            self.assertRaises(ValueError,mod.archive,[dict(reading,id='b:../hi')])
            self.assertRaises(ValueError,mod.submit,'editor',dict(op='biliSearch',query=' ',hours=24))
            req=dict(op='biliSearch',query='AI 编程',hours=168)
            self.assertEqual(mod.submit('editor',req)['bili']['pending']['query'],'AI 编程')
            self.assertRaises(ValueError,mod.submit,'editor',req)
            self.assertEqual(mod.sync({'ack':0})['events'][0]['command'],req)
            mod.USERS={'admin':b'test','review_a':b'test'}
            cookie=mod.session_cookie('','admin',True)
            for field in ('Max-Age=2592000','HttpOnly','Secure','SameSite=Lax','Path=/'):
                self.assertIn(field,cookie)
            digest=mod.session_digest(cookie.split(';')[0])
            self.assertEqual(mod.identity(digest),'admin')
            other=mod.session_cookie(digest,'review_a')
            self.assertIsNone(mod.identity(digest))
            self.assertNotIn('Max-Age',other)
            short=mod.session_digest(other.split(';')[0])
            self.assertEqual(mod.identity(short),'review_a')
            self.assertIn('Max-Age=0',mod.session_cookie(short))
            self.assertIsNone(mod.identity(short))
            key=mod.session_digest(mod.session_cookie('','admin',True).split(';')[0])
            now=mod.clock()
            mod.clock=lambda: now+31*86400000
            self.assertIsNone(mod.identity(key))
            mod.db.close()

if __name__=='__main__': unittest.main()
