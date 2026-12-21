import json,sqlite3,unittest,push
from test_push import URL, NOW
class Featured(unittest.TestCase):
 def test_send(self):
    db=sqlite3.connect(':memory:')
    push.init(db)
    db.execute('create table replica(id integer primary key, body text, stamp integer)')
    db.execute('update push_config set active=1,secret=?',(URL,))
    videos=[dict(id='b:BV111111111'+str(i),title='AI工具教程',publishedAt=NOW-100000,head={'at':NOW}) for i in range(3)]
    d=dict(works=[],bili=dict(rows=videos),featured=dict(version=1,top=2,eligible=50,key=10,at=NOW,items=[dict(i=2,id=w['id'],score=95,category='工具实操',bonus=1) for w in videos]))
    out=[]
    def tick():
        db.execute('insert or replace into replica values(1,?,?)',(json.dumps(d),NOW))
        push.tick(db,NOW,lambda k,b:out.append(json.dumps(b,ensure_ascii=False)))
    tick();tick()
    self.assertEqual(len(out),1)
    self.assertIn('#featured',out[0])
    d['featured']['items'].reverse()
    d['busy']='采集中'
    tick()
    self.assertEqual(len(out),1)
    d['busy']=''
    tick();tick()
    self.assertEqual(len(out),2)
    self.assertIn('#bili-BV',out[1])
    self.assertIn('新晋顶级',out[1])
 def test_expired_snapshot_cannot_push(self):
    db=sqlite3.connect(':memory:')
    push.init(db)
    db.execute('create table replica(id integer primary key, body text, stamp integer)')
    db.execute('update push_config set active=1,secret=?',(URL,))
    start=NOW-30*24*push.HOUR
    w=dict(id='b:BV1111111111',title='AI工具教程',head={'at':NOW})
    d=dict(works=[],bili=dict(rows=[w]),featured=dict(version=1,top=1,eligible=25,key=5,at=NOW,items=[dict(i=2,id=w['id'],score=99,category='工具实操',bonus=1)]))
    out=[]
    for stamp in [start-1,None,NOW+1,str(NOW),start]:
        w['publishedAt']=stamp
        db.execute('insert or replace into replica values(1,?,?)',(json.dumps(d),NOW))
        push.tick(db,NOW,lambda k,b:out.append(b))
        self.assertEqual(len(out),int(stamp==start))
