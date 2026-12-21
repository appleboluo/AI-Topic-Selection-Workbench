"""Loopback-only replica behind Caddy. Chrome and collection stay on the Mac."""
from http.cookies import SimpleCookie, CookieError
from urllib.parse import parse_qs, urlsplit
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import hashlib, hmac, json, re, secrets, sqlite3, time, os

import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import push
import studio_site

ORIGIN = 'https://yuntu.example.org'
STATE = Path(os.environ.get('STATE_DIRECTORY', '.'))
AUTH = Path('device.sha256').read_text().strip()
REVIEWERS = {'review_a':'成员甲','review_b':'成员乙','review_c':'管理员','review_d':'成员丁','review_e':'成员戊',
             'review_f':'成员己','review_g':'成员庚','review_h':'成员辛'}
# Login names may change independently of stored picks and notes.
LOGIN_REVIEWER = {'review_a':'review_a','review_b':'review_b','editor':'review_c','review_d':'review_d','member_e':'review_e',
                  'member_f':'review_f','member_g':'review_g','member_h':'review_h','admin':'review_c'}
clock = lambda: int(time.time()*1000)
db = sqlite3.connect(STATE / 'cloud.sqlite')
db.executescript("""
CREATE TABLE IF NOT EXISTS readings (id TEXT NOT NULL,at INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(id,at));
CREATE TABLE IF NOT EXISTS replica (id INTEGER PRIMARY KEY, body TEXT, seen INTEGER, stamp INTEGER);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, command TEXT);
CREATE TABLE IF NOT EXISTS picks (work TEXT NOT NULL, reviewer TEXT NOT NULL,
    PRIMARY KEY(work,reviewer));
CREATE TABLE IF NOT EXISTS pick_info(work TEXT NOT NULL, reviewer TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '', chosen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(work,reviewer));
CREATE TABLE IF NOT EXISTS insights(kind TEXT,key TEXT,value TEXT,owner TEXT,updated INTEGER,PRIMARY KEY(kind,key));
CREATE TABLE IF NOT EXISTS channel_plan (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS creative(owner TEXT,key TEXT,kind TEXT,work TEXT,body TEXT,changed INTEGER,PRIMARY KEY(owner,key));
CREATE UNIQUE INDEX IF NOT EXISTS creative_draft ON creative(owner,work) WHERE kind='draft';
CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);
""")

push.init(db)
COOKIE='__Host-topicdesk'
MONTH=30*86400
USERS={}
failed={}

def session_digest(header):
    cookies=SimpleCookie()
    try: cookies.load(header)
    except CookieError: return ''
    if COOKIE not in cookies: return ''
    return hashlib.sha256(cookies[COOKIE].value.encode()).hexdigest()

def identity(digest):
    row=db.execute('SELECT account FROM sessions WHERE digest=? AND expires>?',(digest,clock())).fetchone()
    return row[0] if row and row[0] in USERS else None

def session_cookie(previous,user=None,remember=False):
    token=secrets.token_urlsafe(32) if user else ''
    seconds=MONTH if remember else 12*3600
    with db:
        db.execute('DELETE FROM sessions WHERE digest=? OR expires<=?',(previous,clock()))
        if user:
            digest=hashlib.sha256(token.encode()).hexdigest()
            db.execute('INSERT INTO sessions VALUES(?,?,?)',(digest,user,clock()+seconds*1000))
    cookie=f'{COOKIE}={token}; Path=/; Secure; HttpOnly; SameSite=Lax'
    if not user: return cookie+'; Max-Age=0'
    return cookie+(f'; Max-Age={MONTH}' if remember else '')

def require(ok, message='参数不正确'):
    if not ok:
        raise ValueError(message)

def data():
    row = db.execute('SELECT body,seen,stamp FROM replica WHERE id=1').fetchone()
    require(row, '尚未收到首轮同步')
    result = json.loads(row[0])
    result['cloud'] = {'seen': row[1]//30000*30000, 'stamp':row[2],
        'online': clock()-row[1] < 90000, 'pending':db.execute('SELECT count(*) FROM events').fetchone()[0]}
    return result

def selections():
    picks,notes,chosen={},{},{}
    for work,reviewer,note,at in db.execute('''SELECT work,reviewer,note,chosen FROM picks
            LEFT JOIN pick_info USING(work,reviewer) ORDER BY reviewer'''):
        picks.setdefault(work,[]).append(reviewer)
        if note:notes.setdefault(work,{})[reviewer]=note
        if at:chosen.setdefault(work,{})[reviewer]=at
    return dict(names=REVIEWERS,picks=picks,notes=notes,chosen=chosen)

def monitoring(tags=False):
    result={'keys':[],'authors':[]}
    if tags:result['watchers']={}
    for kind,key,val,owner,at in db.execute("SELECT kind,key,value,owner,updated FROM insights WHERE kind!='tags' ORDER BY updated,key"):
        result[kind].append(key)
        if tags and kind=='authors':
            members=json.loads(val)
            # Older lists stored a boolean and the account that added the author.
            if members is True:
                reviewer=LOGIN_REVIEWER.get(owner)
                members={reviewer:at} if reviewer else {}
            result['watchers'][key]=members
    if tags:
        result['tags']={k:json.loads(v) for k,v in db.execute("SELECT key,value FROM insights WHERE kind='tags'")}
    return result

def channel_plan():
    row=db.execute('SELECT body FROM channel_plan WHERE id=1').fetchone()
    if row:return json.loads(row[0])
    return dict(version=0,groups=[dict(id='ai',name='AI',terms=['AI'],platforms=['抖音','X','B站'],paused=False)])

def edit_channel(user,p):
    if LOGIN_REVIEWER.get(user)!='review_c':raise PermissionError
    def clean(s,n):
        require(isinstance(s,str) and 0<len(s.strip())<=n and s.isprintable(),'请检查名称或关键词的长度和字符')
        return s.strip()
    name=clean(p['name'],20)
    require(isinstance(p['terms'],list) and 1<=len(p['terms'])<=30,'每组请填写 1 到 30 个关键词')
    terms=list({s.casefold():s for s in (clean(v,40) for v in p['terms'])}.values())
    sites=p['platforms']
    require(isinstance(sites,list) and 1<=len(sites)<=3 and all(x in ('抖音','B站','X') for x in sites),'请至少勾选一个平台')
    require(type(p['paused']) is bool and type(p['version']) is int and isinstance(p['id'],str))
    if 'X' in sites:require(not any('"' in term or chr(92) in term for term in terms),'X 关键词不能包含英文双引号或反斜线')
    with db:
        plan=channel_plan()
        require(plan['version']==p['version'],'团队配置已更新，请刷新页面后重试')
        groups=plan['groups']
        require(not any(g['name'].casefold()==name.casefold() and g['id']!=p['id'] for g in groups),'该行业名称已存在')
        group=next((g for g in groups if g['id']==p['id']),None)
        if not group:
            require(not p['id'] and len(groups)<40,'未找到该行业或已达 40 个行业')
            group=dict(id=secrets.token_hex(8))
            groups.append(group)
        if group['id']=='ai':
            require(name=='AI' and terms[0]=='AI','AI 基础频道需要保留首词 AI')
        group.update(name=name,terms=terms,platforms=list(dict.fromkeys(sites)),paused=p['paused'])
        plan['version']+=1
        db.execute('INSERT OR REPLACE INTO channel_plan VALUES(1,?)',(json.dumps(plan,ensure_ascii=False),))
    return group['id']

def present(user,d):
    insight=monitoring(True)
    windows={}
    since=clock()-72*3600000
    for x in d['works']+d.get('x',{}).get('rows',[])+d.get('bili',{}).get('rows',[]):
        key=x['id']
        rows=db.execute("SELECT body FROM readings WHERE id=? AND at>=? ORDER BY at DESC LIMIT 160",(key,since))
        samples=[]
        for record, in rows:
            r=json.loads(record)
            if r['source'] in ('详情','B站详情') or r['source'].startswith('X '):
                samples.append({k:v for k,v in r.items() if v is not None and k in ('source','at','views','likes','saves','comments','shares')})
        if samples:windows[key]=samples[::-1]
    return dict(d,creative=notebook(user),channelPlan=channel_plan(),canEditChannels=LOGIN_REVIEWER[user]=='review_c',studioRole=studio_site.ROLES.get(user),insights=insight,windows=windows,push=push.settings(db),account=user,me=LOGIN_REVIEWER[user],selections=selections())

def annotate(user,p):
    d=data()
    kind,key=p.get('kind'),p.get('key')
    require(kind in ('tags','authors','keys'))
    def valid(v,n):
        return isinstance(v,str) and len(v)<=n and not re.search(r'[\x00-\x1f\x7f]',v)
    require(valid(key,140) and key==key.strip() and key)
    content=p.get('value')
    if kind=='tags':
        require(any(w['id']==key for w in d['works']+d.get('x',{}).get('rows',[])+d.get('bili',{}).get('rows',[])))
        require(isinstance(content,dict) and set(content)=={'city','person','cart','url','item'})
        require(all(valid(v,1000 if k=='url' else 90) for k,v in content.items()))
        require(content['city'] in ('','超一线','一线','二线','三线','四线','五线','六线'))
        require(content['person'] in ('', '宝妈 / 家长', '都市白领', '大学生 / 求职者', '创作者 / 运营', '创业者 / 商家', '技术从业者', '培训讲师', '零基础学习者', '中小学教师', '研究生 / 科研人员', '企业管理者', '销售 / 客户经理', '电商卖家 / 主播', '实体店主', '自由职业者', '设计师 / 摄影师', '产品经理 / 独立开发者', '游戏玩家 / 游戏开发者', '音乐人 / 音频创作者', '财务 / 数据分析师', '大模型应用开发者', 'AI 产品体验者'))
        require(content['cart'] in ('','已确认挂车','已确认未挂车'))
        if content['url'] or content['item']:
            require(content['cart']=='已确认挂车')
        if content['url']:
            u=urlsplit(content['url'])
            require('\\' not in content['url'] and u.scheme=='https' and not u.username and not u.password and re.fullmatch(r'(?:[a-z0-9-]+\.)*(?:douyin\.com|jinritemai\.com|bilibili\.com|jd\.com|taobao\.com|tmall\.com)',u.hostname or ''),'商品链接域名不支持')
        old=db.execute("SELECT value FROM insights WHERE kind=? AND key=?",(kind,key)).fetchone()
        require((json.loads(old[0]) if old else {})==p.get('before',{}),'标注已被其他人更新，请刷新后再编辑')
    else:
        require(type(content) is bool)
        if kind=='authors':
            require(len(key.split(' · ',1)[-1].encode('utf-16-le'))<=96,'作者名最多 48 字')
            require(re.fullmatch(r'(?:抖音|B站) · .{1,130}|X · @[a-zA-Z0-9_]{1,15}',key),'请核对平台和作者')
            watches=monitoring(True)['watchers']
            canonical=next((k for k in watches if k.casefold()==key.casefold()),None)
            key=canonical or key
            members=watches.get(key,{})
            reviewer=LOGIN_REVIEWER[user]
            if content:
                require(canonical or len(watches)<60,'团队已观察 60 位博主，请先整理名单')
                members.setdefault(reviewer,clock())
            else:
                if reviewer not in members:return monitoring(True)
                members.pop(reviewer)
            content=members or False
        else:
            require(len(key.encode('utf-16-le'))<=96,'关键词最多 48 字')
        if kind=='keys' and content:
            items=monitoring()[kind]
            require(len(items)<60,'已达到 60 项上限，请先整理观察名单')
            require(key.casefold() not in {k.casefold() for k in items},'已在名单中，请刷新查看')
    with db:
        if content is False or kind=='tags' and not any(content.values()):
            db.execute('DELETE FROM insights WHERE kind=? AND key=?',(kind,key))
        else:
            db.execute('''INSERT INTO insights VALUES(?,?,?,?,?) ON CONFLICT(kind,key) DO UPDATE SET
                value=excluded.value,owner=excluded.owner,updated=CASE WHEN excluded.kind='authors' THEN insights.updated ELSE excluded.updated END''',
                (kind,key,json.dumps(content,ensure_ascii=False),user,clock()))
    return monitoring(True)

# Private material is never written to the collector snapshot or the team picks.
def notebook(user):
    return [json.loads(r[0]) for r in db.execute(
        'SELECT body FROM creative WHERE owner=? ORDER BY changed DESC',(user,))]

def save_creative(user,p):
    d=p['record']
    require(isinstance(d,dict))
    key=d['key']
    require(isinstance(key,str) and re.fullmatch('[0-9a-f]{32}',key))
    old=db.execute('SELECT body FROM creative WHERE owner=? AND key=?',(user,key)).fetchone()
    old=json.loads(old[0]) if old else {}
    require(d.get('revision')==old.get('revision',0),'记录已变化，请先复制草稿，刷新后再修改')
    def source(s):
        require(isinstance(s,str) and re.fullmatch(r'(?:b:BV[A-Za-z0-9]{10}|[0-9]{18,20})',s))
        return s
    with db:
        if p.get('remove') is True:
            require(old)
            db.execute('DELETE FROM creative WHERE owner=? AND key=?',(user,key))
        else:
            kind=d['kind']
            require(kind in ('note','draft'))
            work=source(d['work'])
            now=clock()
            if old:
                require(old['kind']==kind and old['work']==work)
            else:
                snap=data()
                pool=snap.get('bili',{}).get('rows',[]) if work.startswith('b:') else snap['works']
                require(any(r['id']==work for r in pool),'原作已更新，请刷新后再试')
            limits=dict(title=240,author=100,quote=400,text=600 if kind=='note' else 7000,mark=20)
            if kind=='draft':limits.update(status=8,published=500,feedback=1200)
            record={}
            for field,limit in limits.items():
                v=d.get(field,'')
                require(isinstance(v,str) and len(v)<=limit and '\x00' not in v)
                v.encode()
                record[field]=v.strip()
            require(record['text'] and record['title'],'请填写内容')
            if kind=='draft':
                require(record['status'] in ('待拍','拍摄中','暂缓','已发布'))
                refs=d.get('refs',[])
                require(isinstance(refs,list) and len(refs)<=30)
                record['refs']=[]
                for ref in dict.fromkeys(refs):
                    require(isinstance(ref,str) and re.fullmatch('[0-9a-f]{32}',ref))
                    note=db.execute("SELECT body FROM creative WHERE owner=? AND key=? AND kind='note'",(user,ref)).fetchone()
                    require(note or ref in old.get('refs',[]),'观察已移除，请重新选择')
                    record['refs'].append(ref)
            else:
                hidden=d.get('hidden',[])
                require(isinstance(hidden,list) and len(hidden)<=300)
                record['hidden']=list(dict.fromkeys(source(x) for x in hidden))
            record.update(work=work,kind=kind,key=key,created=old.get('created',now),changed=now,revision=old.get('revision',0)+1)
            try:
                db.execute('INSERT INTO creative(owner,key,kind,work,body,changed) VALUES(?,?,?,?,?,?) ON CONFLICT(owner,key) DO UPDATE SET body=excluded.body,changed=excluded.changed',
                    (user,key,kind,work,json.dumps(record,ensure_ascii=False),now))
            except sqlite3.IntegrityError:
                raise ValueError('已有拍摄稿，请刷新后打开编辑')
    return {'creative':notebook(user)}

def submit(user,p):
    if user not in LOGIN_REVIEWER:
        raise PermissionError
    if p.get('op')=='creative':return save_creative(user,p)
    if p.get('op')=='channel':
        d=data()
        edited=edit_channel(user,p)
        return dict(present(user,d),editedChannel=edited)
    if p.get('op')=='insight':return annotate(user,p)
    if p.get('op')=='push':
        require(isinstance(p.get('hook',''),str))
        d=data()
        push.configure(db,p,d,clock())
        return present(user,d)
    if p.get('op')!='select':
        return present(user,apply(p))
    require(set(p)-{'note'}=={'op','id','selected'} and type(p['selected'])==bool)
    if 'note' in p:
        require(p['selected'] and isinstance(p['note'],str) and len(p['note'].encode('utf-16-le'))<=1000,
                '留言最多 500 个字符')
    d=data()
    require(any(w['id']==p['id'] for w in d['works']+d.get('x',{}).get('rows',[])+d.get('bili',{}).get('rows',[])),'选题已不存在，请刷新')
    reviewer=LOGIN_REVIEWER[user]
    with db:
        if p['selected']:
            new=db.execute('INSERT OR IGNORE INTO picks VALUES(?,?)',(p['id'],reviewer)).rowcount
            if new:
                db.execute('INSERT OR REPLACE INTO pick_info(work,reviewer,chosen) VALUES(?,?,?)',(p['id'],reviewer,clock()))
            if 'note' in p:
                db.execute('''INSERT INTO pick_info(work,reviewer,note) VALUES(?,?,?)
                              ON CONFLICT(work,reviewer) DO UPDATE SET note=excluded.note''',
                           (p['id'],reviewer,p['note'].strip()))
        else:
            db.execute('DELETE FROM picks WHERE work=? AND reviewer=?',(p['id'],reviewer))
            db.execute('DELETE FROM pick_info WHERE work=? AND reviewer=?',(p['id'],reviewer))
    return present(user,d)

HISTORY_ID=r'(?:b:BV[A-Za-z0-9]{10}|(?:x:)?[0-9]{18,20}|own:[a-f0-9]{32})'
def archive(rows):
    require(type(rows) is list and 0<len(rows)<=500)
    values=[]
    for r in rows:
        require(isinstance(r,dict) and isinstance(r.get('id'),str) and re.fullmatch(HISTORY_ID,r['id']))
        require(type(r.get('at'))==int and 0<r['at']<10**14)
        require(r.get('ms') is None or type(r['ms'])==int and 0<=r['ms']<10**10)
        require(isinstance(r.get('source'),str) and len(r['source'])<=32)
        fields=('likes','views','saves','shares','comments','follows')
        if r['id'].startswith('b:'):fields+=('coins','danmaku')
        entry={k:r.get(k) for k in ('id','at','ms','source',*fields)}
        for key in fields:
            v=entry[key]
            require(v is None or type(v) is str and len(v)<=32)
        values.append((r['id'],r['at'],json.dumps(entry,ensure_ascii=False,separators=(',',':'))))
    with db:
        db.executemany('INSERT OR IGNORE INTO readings VALUES(?,?,?)',values)
    return {'received':len(values)}

def history(key):
    return [json.loads(r[0]) for r in db.execute('SELECT body FROM readings WHERE id=? ORDER BY at',(key,))]

def sync(p):
    ack = p['ack']
    require(type(ack)==int and ack >= 0)
    with db:
        db.execute('DELETE FROM events WHERE id<=?', (ack,))
        changes = [dict(seq=i,command=json.loads(cmd)) for i,cmd in db.execute('SELECT * FROM events ORDER BY id LIMIT 50')]
        if changes:
            db.execute('UPDATE replica SET seen=? WHERE id=1',(clock(),))
            return {'events':changes}
        if 'snapshot' not in p:
            db.execute('UPDATE replica SET seen=? WHERE id=1',(clock(),))
            return {'need':not db.execute('SELECT 1 FROM replica').fetchone()}
        d=p['snapshot']
        require(isinstance(d['works'],list) and isinstance(d['runs'],list))
        db.execute('INSERT OR REPLACE INTO replica VALUES(1,?,?,?)',(json.dumps(d,ensure_ascii=False),clock(),clock()))
        return {'ok':True}

def apply(p):
    d=data()
    op=p['op']
    require(d['cloud']['pending']<300, '等待 Mac 同步后再试')
    items={w['id']:w for w in d['works']}
    def track():
        require(sum(bool(w['watch']) for w in items.values())<8,'最多追踪 8 条')
    if op=='biliSearch':
        q=p.get('query')
        require(isinstance(q,str) and q.strip() and len(q.encode('utf-16-le'))<=96 and not re.search(r'[\x00-\x1f\x7f]',q),'请输入 1 到 48 字的搜索词')
        require(type(p.get('hours')) is int and p['hours'] in (24,72,168,720,2160,4320))
        require(d['cloud']['online'] and not d.get('paused') and not d.get('busy'),'Mac 离线、暂停或正在采集，请稍后再搜')
        b=d.setdefault('bili',{'rows':[]})
        require(not b.get('pending') and clock()-b.get('at',0)>=60000,'B 站搜索间隔为 1 分钟，请稍后再试')
        p={'op':op,'query':q.strip(),'hours':p['hours']}
        b['pending']=dict(query=p['query'],hours=p['hours'],requested=clock())
    elif op=='save':
        w=items.get(p['id'])
        require(w,'作品不在库中')
        if type(p.get('watch'))==bool:
            require(p['id'].isdigit())
            if p['watch'] and not w['watch']: track()
            w['watch']=int(p['watch'])
        else:
            require(p['status'] in ['','待拍','拍摄中','已发布','暂缓'] and isinstance(p['notes'],str) and len(p['notes'].encode('utf-16-le'))<=16000)
            w.update(status=p['status'],notes=p['notes'])
    elif op in ('add','topic'):
        if op=='add':
            m=re.fullmatch(r'https://www\.douyin\.com/video/(\d{18,20})(?:\?.*)?',p['url'])
            require(m,'请粘贴完整的抖音原作链接')
            key=m[1]
            require(key not in items,'作品已在库中')
            track()
            name='待复测 · '+key[-6:]
            p={'op':'add','url':'https://www.douyin.com/video/'+key}
        else:
            t=next((x for x in d['trends'] if x['at']==p['at'] and x['rank']==p['rank']),None)
            require(t and isinstance(p['notes'],str) and len(p['notes'].encode('utf-16-le'))<=16000,'热点已更新或内容过长')
            name=t['name']
            key='topic:'+name
        w=items.get(key)
        if not w:
            w=dict(id=key,kind='手动添加' if op=='add' else '热点改编',title=name,author='',published='',fans='',idea='',insight='',chapter='',watch=int(op=='add'),status='',notes='',samples=[],head={},added=clock())
            d['works'].insert(0,w)
        if op=='topic': w.update(notes=p['notes'],status=w['status'] or '待拍')
    elif op=='pause':
        require(type(p['value'])==bool)
        d['paused']=p['value']
    elif op=='refresh':
        raise ValueError('采集仅在每天的计划时段运行，具体时间见「更新记录」，刷新页面可查看最新快照')
    else:
        raise ValueError('不支持该操作')
    d.pop('cloud')
    with db:
        db.execute('INSERT INTO events(command) VALUES(?)',(json.dumps(p,ensure_ascii=False),))
        db.execute('UPDATE replica SET body=? WHERE id=1',(json.dumps(d,ensure_ascii=False),))
    return data()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def session(self):
        return session_digest(self.headers.get('Cookie',''))
    def page(self,name,error='',code=200):
        body=(Path('public')/name).read_bytes()
        if name=='login.html':
            body=body.replace(b'<!--error-->',error.encode())
        self.send_response(code)
        mime={'.html':'text/html','.css':'text/css','.js':'text/javascript'}[Path(name).suffix]
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','private, no-store')
        self.end_headers()
        self.wfile.write(body)
    def redirect(self,path,cookie):
        self.send_response(303)
        self.send_header('Location',path)
        self.send_header('Set-Cookie',cookie)
        self.send_header('Cache-Control','no-store')
        self.end_headers()
    def login(self,path):
        import bcrypt
        size=int(self.headers.get('Content-Length','0'))
        require(0<size<=2048 and self.headers.get_content_type()=='application/x-www-form-urlencoded')
        fields=parse_qs(self.rfile.read(size).decode(),max_num_fields=5)
        name=fields.get('username',[''])[0].strip()
        password=fields.get('password',[''])[0].encode()
        ip=self.headers.get('X-Desk-IP','local')
        now=clock()
        for key,(_,until) in list(failed.items()):
            if until<=now: del failed[key]
        tries,until=failed.get(ip,(0,now+60000))
        if tries>=8:
            return self.page('login.html','尝试次数较多，请一分钟后再试。',429)
        valid=0<len(password)<=72 and bcrypt.checkpw(password,USERS.get(name,USERS['admin']))
        if not valid or name not in USERS:
            failed[ip]=(tries+1,until)
            return self.page('login.html','账号或密码有误，请重新输入。',401)
        failed.pop(ip,None)
        self.redirect(path,session_cookie(self.session(),name,fields.get('remember')==['on']))
    def send_json(self,code,value):
        body=json.dumps(value,ensure_ascii=False,separators=(',',':')).encode()
        self.send_response(code)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        path=urlsplit(self.path).path
        user=identity(self.session())
        if path=='/theme.js': return self.page('theme.js')
        if path=='/insights':
            params=parse_qs(urlsplit(self.path).query)
            key=params.get('id',[''])[0]
            view={'1':'comments','2':'demand','3':'watch'}.get(params.get('tab',[''])[0],'today')
            if re.fullmatch(HISTORY_ID,key) and not key.startswith('own:'):
                view='x-'+key[2:] if key.startswith('x:') else 'bili-'+key[2:] if key.startswith('b:') else 'video-'+key
            self.send_response(302)
            self.send_header('Location','/#'+view)
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            return
        if path in ('/','/review'):
            if not user: return self.page('login.html')
            return self.page({'/':'index.html','/review':'review.html'}[path])
        if not user: return self.send_json(401,{'error':'请重新登录'})
        match=re.fullmatch('/history/('+HISTORY_ID+')',path)
        if match: return self.send_json(200,history(match[1]))
        if path in ('/insights.js','/signals.js','/charts.js','/app.js','/quality.js','/style.css'): return self.page(path[1:])
        if path!='/api': return self.send_json(404,{})
        try: self.send_json(200,present(user,data()))
        except ValueError as e: self.send_json(503,{'error':str(e)})
    def do_POST(self):
        try:
            if self.path=='/_sync':
                token=hashlib.sha256(self.headers.get('X-Desk-Device','').encode()).hexdigest()
                if not hmac.compare_digest(token,AUTH): return self.send_json(403,{})
                limit=12*1024*1024
            elif self.headers.get('Origin')!=ORIGIN:
                return self.send_json(403,{})
            elif urlsplit(self.path).path in ('/','/review','/insights'):
                return self.login(urlsplit(self.path).path)
            elif self.path=='/logout':
                return self.redirect('/',session_cookie(self.session()))
            elif self.path=='/api':
                user=identity(self.session())
                if not user: return self.send_json(401,{'error':'请重新登录'})
                if self.headers.get('X-Desk-Account')!=user:
                    return self.send_json(409,{'error':'登录账号已更换，请刷新页面'})
                limit=64000
            else: return self.send_json(403,{})
            size=int(self.headers.get('Content-Length','0'))
            require(0<size<=limit and self.headers.get_content_type()=='application/json')
            p=json.loads(self.rfile.read(size))
            require(isinstance(p,dict))
            if self.path=='/_sync':
                if 'readings' in p: return self.send_json(200,archive(p['readings']))
                return self.send_json(200,dict(sync(p),channelPlan=channel_plan(),monitoring=monitoring(),selections=selections(),coverRequest=push.cover_sync(db,p.get('coverResult'),clock())))
            self.send_json(200,submit(user,p))
        except PermissionError:
            self.send_json(403,{'error':'该账号没有此操作权限'})
        except (KeyError,TypeError,ValueError) as e:
            self.send_json(400,{'error':str(e) if type(e) is ValueError else '请求格式不正确'})

if __name__=='__main__':
    import bcrypt
    credentials=Path(os.environ['CREDENTIALS_DIRECTORY'])/'users'
    USERS.update(line.split() for line in credentials.read_bytes().splitlines() if line.strip())
    USERS={k.decode():v for k,v in USERS.items()}
    if set(USERS)!=set(LOGIN_REVIEWER): raise RuntimeError('Missing accounts')
    studio_site.start(STATE,AUTH,session_digest)
    with HTTPServer(('127.0.0.1',17836),Handler) as server: server.serve_forever()
