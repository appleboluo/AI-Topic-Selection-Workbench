import hashlib,http.client,json,sqlite3,tempfile,threading,time,unittest
from pathlib import Path
from studio_site import StudioServer,ORIGIN,ROLES

class Access(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        state=Path(tmp.name)
        db=sqlite3.connect(state/'cloud.sqlite')
        db.execute('create table sessions(digest text,account text,expires integer)')
        for user in ['review_d','member_e','editor','review_a','admin']:
            db.execute('insert into sessions values(?,?,?)',(user,user,time.time()*1000+300000))
        db.commit();db.close()
        self.server=StudioServer(state,hashlib.sha256(b'fixture').hexdigest(),lambda c:c,0)
        threading.Thread(target=self.server.serve_forever,daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
    def request(self,path,user='',body=None,headers=None):
        conn=http.client.HTTPConnection(*self.server.server_address,timeout=5)
        conn.request('POST' if body is not None else 'GET','/studio/'+path,body,{'Cookie':user,**(headers or {})})
        res=conn.getresponse()
        payload=res.read()
        conn.close()
        return res.status,json.loads(payload or b'{}')
    def test_rights(self):
        self.assertEqual(ROLES,dict(editor='owner',review_d='reader',member_e='reader'))
        self.assertEqual(self.request('api/main')[0],401)
        snap=b'{"works":[{"hours":[[1,2,3]]}],"saved":{},"status":{}}'
        self.assertEqual(self.request('device/snapshot','editor',snap)[0],403)
        self.assertEqual(self.request('device/snapshot','',snap,{'X-Desk-Device':'fixture'})[0],200)
        for user in ('admin','review_a'):
            for route in ('','access','api/main','app.js','accounts'):
                self.assertEqual(self.request(route,user)[0],403)
        for user in ('review_d','member_e'):
            self.assertEqual(self.request('api/main',user),(200,json.loads(snap)))
            self.assertEqual(len(self.request('accounts',user)[1]['list']),1)
            for route in ('notes','accounts','analysis/main/1111111111111111111'):
                self.assertEqual(self.request(route,user,b'{}',{'Origin':ORIGIN,'X-Studio-Login':user})[0],403)
            for route in ('api/1111111111111111111','analysis/main/1111111111111111111','published/anything'):
                self.assertEqual(self.request(route,user)[0],403)
        self.assertEqual(self.request('access','editor')[1]['role'],'owner')
        self.assertEqual(self.request('notes','editor',b'{}')[0],403)
        self.assertEqual(self.request('notes','editor',b'{}',{'Origin':ORIGIN,'X-Studio-Login':'member_e'})[0],403)
        self.assertEqual(self.request('api/../../notes','editor')[0],404)
        self.server.ask=lambda task,body:(200,b'{"version":2}','')
        self.assertEqual(self.request('notes','editor',b'{}',{'Origin':ORIGIN,'X-Studio-Login':'editor','Content-Type':'application/json'}),(200,{'version':2}))
if __name__=='__main__':unittest.main()
