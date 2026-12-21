import unittest, tempfile, os, importlib.util
from pathlib import Path
from unittest.mock import patch

class Notebook(unittest.TestCase):
    def test_private_notes(self):
        path=Path('cloud.py').resolve()
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ,STATE_DIRECTORY=tmp):
            cwd=Path.cwd()
            try:
                os.chdir(tmp)
                Path('device.sha256').write_text('demo')
                spec=importlib.util.spec_from_file_location('desk',path)
                c=importlib.util.module_from_spec(spec)
                spec.loader.exec_module(c)
            finally:
                os.chdir(cwd)
            a='7716991703949568064'
            b='b:BV1ENHX6KEHX'
            snap={'works':[{'id':a,'notes':'existing'}],'bili':{'rows':[{'id':b}]},'runs':[]}
            c.sync({'ack':0,'snapshot':snap})
            def save(record,user='review_d',remove=False):
                return c.submit(user,dict(op='creative',record=record,remove=remove))['creative']
            n=dict(kind='note',work=a,title='案例',text='分开计时',key='a'*32,revision=0)
            note=save(n)[0]
            self.assertEqual(c.present('review_a',c.data())['creative'],[])
            self.assertRaises(ValueError,save,n)
            self.assertRaises(ValueError,save,note,'review_a',True)
            self.assertRaises(ValueError,save,dict(n,key='c'*32,work='x:'+a))
            draft=dict(kind='draft',work=b,title='B站',text='手稿',refs=[note['key']],status='已发布',feedback='实测',revision=0,key='b'*32)
            self.assertRaises(ValueError,save,draft,'review_a')
            save(draft)
            self.assertRaises(ValueError,save,dict(draft,key='d'*32))
            self.assertEqual(c.data()['works'][0]['notes'],'existing')
            self.assertNotIn('creative',c.data())
            c.sync({'ack':0,'snapshot':dict(snap,works=[])})
            self.assertEqual(len(c.notebook('review_d')),2)
            updated=next(x for x in save(dict(note,text='调整测试')) if x['kind']=='note')
            kept=save(updated,remove=True)
            self.assertEqual(kept[0]['feedback'],'实测')
            self.assertEqual(kept[0]['text'],'手稿')
            self.assertEqual(c.db.execute('select count(*) from events').fetchone()[0],0)
            c.db.close()
