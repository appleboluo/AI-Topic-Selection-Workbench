"""Authenticated studio. Only the named creator's statistical snapshot is cached."""
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from queue import Queue, Empty, Full
import hashlib, hmac, json, re, secrets, sqlite3, threading, time

ROLES={'editor':'owner','review_d':'reader','member_e':'reader'}
ASSETS={'access.js':'text/javascript','':'text/html','app.js':'text/javascript','metrics.js':'text/javascript',
        'icons.svg':'image/svg+xml','style.css':'text/css','review.js':'text/javascript'}
ORIGIN='https://yuntu.example.org'
BLOCK=2*1024*1024
# Only these operations may reach the Mac. No user-supplied hosts or filesystem paths.
READ=re.compile(r'accounts|api/(?:main|\d{18,20}|[a-f0-9]{32})|analysis/(?:main|\d{18,20})/\d{18,20}(?:/[1-9]\d{0,12})?')
WRITE=re.compile(r'accounts|notes|analysis/(?:main|\d{18,20})/\d{18,20}')
VIDEO=re.compile(r'published/(?:main|\d{18,20})/\d{18,20}/[0-9a-f]{64}\.mp4')
def encode(value):
    return json.dumps(value,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()

class StudioServer(ThreadingHTTPServer):
    daemon_threads=True
    def __init__(self,state,auth,digest,port=17837):
        self.state,self.auth,self.digest=state,auth,digest
        self.jobs=Queue(12)
        self.pending={}
        self.lock=threading.Lock()
        self.last_seen=0
        super().__init__(('127.0.0.1',port),Studio)

    def ask(self,task,body=b''):
        if time.monotonic()-self.last_seen>30: raise Empty
        key=secrets.token_hex(16)
        answer=Queue(1)
        with self.lock:self.pending[key]=answer
        try:
            self.jobs.put_nowait((key,task,body))
            return answer.get(timeout=20)
        finally:
            with self.lock:self.pending.pop(key,None)

class Studio(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,code,body,kind='application/json',extra=None):
        if not isinstance(body,bytes):body=encode(body)
        self.send_response(code)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','private, no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        for k,v in (extra or {}).items():self.send_header(k,v)
        self.end_headers()
        self.wfile.write(body)

    def account(self):
        digest=self.server.digest(self.headers.get('Cookie',''))
        if not digest:return None
        dbfile=(self.server.state/'cloud.sqlite').resolve().as_uri()+'?mode=ro'
        with closing(sqlite3.connect(dbfile,uri=True)) as db:
            row=db.execute('select account from sessions where digest=? and expires>?',(digest,time.time()*1000)).fetchone()
        return row[0] if row else None

    def device(self,path):
        sig=hashlib.sha256(self.headers.get('X-Desk-Device','').encode()).hexdigest()
        if not hmac.compare_digest(sig,self.server.auth):return self.send(403,{})
        size=int(self.headers.get('Content-Length','0'))
        if not 0<=size<=12*1024*1024:return self.send(413,{})
        self.server.last_seen=time.monotonic()
        if path=='device/next':
            try:
                while True:
                    key,task,body=self.server.jobs.get(timeout=15)
                    with self.server.lock:
                        if key in self.server.pending:break
            except Empty:return self.send(204,b'')
            return self.send(200,body,'application/octet-stream',{'X-Job':key,'X-Task':json.dumps(task)})
        data=self.rfile.read(size)
        if len(data)!=size:return self.send(400,{})
        if path=='device/snapshot':
            record=json.loads(data)
            if not record['works'] or set(record)-{'works','status','saved'} or set(record['saved'])-{'rules'}:
                return self.send(400,{})
            target=self.server.state/'studio-main.json'
            with self.server.lock:
                tmp=target.with_suffix('.tmp')
                tmp.write_bytes(data)
                tmp.replace(target)
            return self.send(200,{'count':len(record['works'])})
        if path=='device/result':
            code=int(self.headers['X-Code'])
            if code not in (200,202,206,400,404,409,416,503):return self.send(400,{})
            with self.server.lock:dest=self.server.pending.get(self.headers.get('X-Job'))
            if dest is None:return self.send(410,{})
            dest.put_nowait((code,data,self.headers.get('Content-Range','')))
            return self.send(200,{})
        return self.send(404,{})

    def dispatch(self):
        if not self.path.startswith('/studio/'):return self.send(404,{})
        path=self.path[8:]
        write=self.command=='POST'
        if write and path.startswith('device/'):return self.device(path)
        user=self.account()
        if not user:
            if not write and path=='':return self.send(303,b'',extra={'Location':'/'})
            return self.send(401,{})
        role=ROLES.get(user)
        if self.headers.get('X-Studio-Login',user)!=user:return self.send(403,{})
        if not role:return self.send(403,{'error':'未开通创作复盘'})
        if not write and path=='access':return self.send(200,dict(role=role,account=user))
        if not write and path in ASSETS:
            html=(Path('public/studio')/(path or 'index.html')).read_bytes()
            if not path:html=html.replace(b'<html ',b'<html data-access="'+role.encode()+b'" data-login="'+user.encode()+b'" ')
            return self.send(200,html,ASSETS[path]+'; charset=utf-8')
        if not write and path in ('accounts','api/main'):
            snapshot=self.server.state/'studio-main.json'
            if role=='reader' or time.monotonic()-self.server.last_seen>30:
                if not snapshot.is_file():return self.send(503,{'error':'等待 Mac 同步'})
                data=snapshot.read_bytes()
                if path=='accounts':
                    return self.send(200,dict(list=[dict(id='main',name='管理员同学',kind='creator',count=len(json.loads(data)['works']))],columns=[],offline=role=='owner'))
                return self.send(200,data)
        if role!='owner':return self.send(403,{'error':'仅可查看作品数据'})
        task={'path':path,'method':self.command}
        body=b''
        if write:
            if self.headers.get('Origin')!=ORIGIN or self.headers.get('X-Studio-Login')!=user or not WRITE.fullmatch(path):
                return self.send(403,{})
            mime=self.headers.get_content_type()
            size=int(self.headers.get('Content-Length','0'))
            if mime=='application/octet-stream' and path.startswith('analysis/'):
                if not 0<size<=2*1024**3:return self.send(413,{})
                task['upload']=secrets.token_hex(16)
                task['size']=size
                while size:
                    body=self.rfile.read(min(size,BLOCK))
                    if not body:return self.send(400,{})
                    size-=len(body)
                    task['remaining']=size
                    code,data,_=self.server.ask(dict(task),body)
                    if code!=200 or not size:return self.send(code,data)
            if mime!='application/json' or not 0<size<2000000:return self.send(400,{})
            body=self.rfile.read(size)
            if len(body)!=size:return self.send(400,{})
        elif VIDEO.fullmatch(path):
            match=re.fullmatch(r'bytes=(\d{1,12})-(\d{0,12})',self.headers.get('Range','bytes=0-'))
            if not match:return self.send(416,{})
            task['start']=int(match[1])
            task['end']=min(task['start']+BLOCK-1,int(match[2] or 2**40))
        elif not READ.fullmatch(path):return self.send(404,{})
        code,data,span=self.server.ask(task,body)
        if self.account()!=user:return self.send(403,{})
        if code==206 and 'start' in task and re.fullmatch(r'bytes \d+-\d+/\d+',span):
            return self.send(206,data,'video/mp4',{'Content-Range':span,'Accept-Ranges':'bytes'})
        self.send(code,data)

    def do_GET(self):
        try:self.dispatch()
        except (Full,Empty,sqlite3.Error,OSError):
            self.send(503,{'error':'采集端暂时离线，请稍后重试'})
        except (KeyError,TypeError,ValueError):self.send(400,{})
    do_POST=do_GET

def start(state,auth,digest):
    server=StudioServer(state,auth,digest)
    threading.Thread(target=server.serve_forever,daemon=True).start()
