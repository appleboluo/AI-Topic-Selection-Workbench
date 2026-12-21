"""One Feishu group per desk. The sender runs outside the loopback-only web service."""
import datetime as dt
import http.client
import json
import os
import re
import sqlite3
import time
from pathlib import Path

HOUR=3600000
ZONE=dt.timezone(dt.timedelta(hours=8))
HOOK=re.compile(r'https://open\.feishu\.cn/open-apis/bot/v2/hook/([a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12})')
INTERVAL_RATES={'dyLikes':100,'dySaves':30,'dyViews':10000,'xLikes':300,'xSaves':80,'xViews':30000}
DEFAULTS={**INTERVAL_RATES,'hot':100000,'likeRate':2000,'saveRate':500,'quietFrom':0,'quietTo':0}
def local(ms):
    return dt.datetime.fromtimestamp(ms/1000,ZONE)

def init(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS push_config(id INTEGER PRIMARY KEY, secret TEXT DEFAULT '',
        active INTEGER DEFAULT 0, config TEXT DEFAULT '{}', test INTEGER DEFAULT 0,
        updated INTEGER DEFAULT 0, last TEXT DEFAULT '', attempted INTEGER DEFAULT 0,
        sent INTEGER DEFAULT 0, morning TEXT DEFAULT '', batch TEXT DEFAULT '');
    INSERT OR IGNORE INTO push_config(id) VALUES(1);
    CREATE TABLE IF NOT EXISTS x_launch(id INTEGER PRIMARY KEY, started INTEGER);
    CREATE TABLE IF NOT EXISTS x_copy(video TEXT PRIMARY KEY REFERENCES cover_jobs(video) ON DELETE CASCADE, source TEXT NOT NULL, zh TEXT);
    CREATE TABLE IF NOT EXISTS cover_jobs(video TEXT PRIMARY KEY, queued INTEGER NOT NULL, image TEXT);
    CREATE TABLE IF NOT EXISTS round_sent(slot INTEGER,video TEXT,stamp INTEGER,retry INTEGER DEFAULT 0,PRIMARY KEY(slot,video));
    CREATE TABLE IF NOT EXISTS featured_sent(video TEXT PRIMARY KEY,stamp INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS pushed(video TEXT PRIMARY KEY, level INTEGER, stamp INTEGER);
    """)

def settings(db):
    secret,active,config,test,last,attempted,sent=db.execute(
        'SELECT secret,active,config,test,last,attempted,sent FROM push_config WHERE id=1').fetchone()
    if not HOOK.fullmatch(secret):
        return dict(xRates=X_RATES,configured=False,active=False,options=DEFAULTS.copy(),testing=False,result='',attempted=0,sent=0)
    return dict(xRates=X_RATES,configured=True,active=bool(active),options={**DEFAULTS,**json.loads(config)},
                testing=bool(test),result=last,attempted=attempted,sent=sent)

def classify(row,age,now,c):
    likes=row.get('likes') or 0
    fresh=row.get('measured') and 0<=now-row['measured']<=2*HOUR
    lp=(row.get('likeSpeed') or 0) if fresh else 0
    sp=(row.get('saveSpeed') or 0) if fresh else 0
    if age<=24 and likes>=c['hot']:
        threshold=str(c['hot']//10000)+' 万' if c['hot']%10000==0 else str(c['hot'])
        return '24 小时内达到 '+threshold+' 赞'
    if lp>=c['likeRate']:return '每小时新增点赞 %.1f'%lp
    if sp>=c['saveRate']:return '每小时新增收藏 %.1f'%sp

def candidates(d,now,c):
    works={w['id']:w for w in d['works']}
    result=[]
    for row in d.get('pushPool',[]):
        wid=row['id']
        w=works.get(wid)
        if not w or not re.fullmatch(r'[0-9]{18,20}',wid) or not w.get('publishedAt'):continue
        age=(now-w['publishedAt'])/HOUR
        if not 0<=age<=72:continue
        why=classify(row,age,now,c)
        if why:result.append((wid,w,why,row.get('likes') or 0))
    return sorted(result,reverse=True,key=lambda item:(item[3],item[0]))

X_BOARDS=('大佬言论','深度访谈','科研突破','民间 AI 实验')

# Maximum publication age at measurement, hourly likes, views, saves.
X_RATES=((1,600,100000,150),(4,1000,180000,250),(24,1800,300000,450))
X_FIELDS=(('likes','点赞'),('views','浏览'),('saves','收藏'))
MINUTE=60000

def x_growth(w,now,since):
    head=w['head']
    end=head['at']
    age=end-w['publishedAt']
    if not 0<=age<=24*HOUR or not 0<=now-end<=15*MINUTE:return
    _,*limits=next(t for t in X_RATES if age<=t[0]*HOUR)
    hits=[]
    for (key,name),limit in zip(X_FIELDS,limits):
        sample=(w.get('speed') or {}).get(key)
        if not isinstance(sample,dict) or sample.get('to')!=end:continue
        if key=='views' and head.get('viewAt')!=end:continue
        start,delta,total=sample.get('from'),sample.get('delta'),head.get(key)
        if any(type(n)!=int for n in (start,delta,total)):continue
        if start<max(w['publishedAt'],since) or not 0<delta<=total:continue
        span=end-start
        if not 5*MINUTE<=span<=30*MINUTE:continue
        # Compare exact differences. A rounded rate on the client is for display only.
        if delta*HOUR>=limit*span:
            hits.append(f'{name}约 +{round(delta*HOUR/span):,}/小时')
    if hits:
        return ('新帖起量' if age<=HOUR else '高速增长',f'发布 {age//MINUTE} 分钟后测得，'+'、'.join(hits))

def x_candidates(d,now,since=0,growth_since=0):
    result=[]
    for w in d.get('x',{}).get('rows',[]):
        wid=w['id']
        if not re.fullmatch('x:[0-9]{18,20}',wid) or not re.fullmatch('[A-Za-z0-9_]{1,15}',w.get('handle','')):continue
        h=w['head']
        if w['board'] not in X_BOARDS:continue
        if not 0<=now-w['publishedAt']<=24*HOUR or not 0<=now-h['at']<=2*HOUR:continue
        likes=h.get('likes') or 0
        views=h.get('views') or 0
        saves=h.get('saves') or 0
        if likes>=10000:why='1 万赞'
        elif likes>=3000 and views>=1000000 and h.get('viewAt')==h['at']:why='100 万浏览、3,000 赞'
        elif likes>=1000 and saves>=3000:why='3,000 收藏、1,000 赞'
        else:why=None
        if why and w['publishedAt']>since:
            result.append((wid,w,'24 小时内达到 '+why,likes))
        else:
            growth=x_growth(w,now,growth_since)
            if growth:
                label,reason=growth
                result.append((wid,dict(w,alert=label),reason,likes))
    return sorted(result,key=lambda i:(i[1].get('alert')=='新帖起量',i[3]),reverse=True)

# Compare measurements only across completed Mac runs, not across sync heartbeats.
def exact(value):
    if type(value)==int and value>=0:return value
    if isinstance(value,str) and re.fullmatch(r'(?:[0-9]{1,16}|[0-9]{1,3}(?:,[0-9]{3}){1,5})',value):
        return int(value.replace(',',''))

def interval_item(w,period,c):
    wid=w['id']
    x=wid.startswith('x:')
    if not re.fullmatch(r'(?:x:)?[0-9]{18,20}',wid):return
    if x and (w.get('board') not in X_BOARDS or not re.fullmatch('[A-Za-z0-9_]{1,15}',w.get('handle',''))):return
    head=w.get('head',{})
    if not x and head.get('source')!='详情':return
    prev=period.get('previous',{}).get(wid,{})
    a,b=prev.get('at'),head.get('at')
    pub=w.get('publishedAt')
    if not all(type(t)==int for t in (pub,a,b)):return
    if not pub<=a<period['slot']<=b<=period['done']:return
    span=b-a
    if not 5*MINUTE<=span<=18*HOUR:return
    fields,hits,score=[],[],0
    for key,name in [('likes','点赞'),('saves','收藏'),('views','浏览' if x else '播放')]:
        if x and key=='views' and head.get('viewAt')!=b:continue
        old=exact(prev.get(key))
        total=exact(head.get('plays' if key=='views' and not x else key))
        if old is None or total is None:continue
        delta=total-old
        threshold=c[('x' if x else 'dy')+key.title()]
        fields.append(f'{name} {old:,} → {total:,}（{delta:+,}）')
        if delta*HOUR>=threshold*span:
            rate=delta*HOUR/span
            hits.append(f'{name} +{rate:,.1f}/小时')
            score=max(score,rate/threshold)
    if not hits:return
    stamp=lambda t:local(t).strftime('%m-%d %H:%M')
    window=f"**两轮实测**　{stamp(a)} → {stamp(b)}\n"+'\n'.join(fields)
    return (wid,dict(w,alert='两轮增长',interval=window),'、'.join(hits),score)

def interval_candidates(d,now,c,since):
    period=d.get('round') or {}
    slot,done=period.get('slot'),period.get('done')
    if not (type(slot)==type(done)==int and since<=slot<=done<=now and now-done<=2*HOUR):return []
    works=list(d['works'])
    if not (d.get('x') or {}).get('paused'):works.extend((d.get('x') or {}).get('rows',[]))
    items=[interval_item(w,period,c) for w in works]
    return sorted((i for i in items if i),key=lambda i:i[3],reverse=True)

def alerts(db,d,now,c,since,growth_since):
    period=d.get('round') or {}
    slot=period.get('slot')
    if slot and (not period.get('done') or d.get('busy') or d.get('paused')):return []
    normal=candidates(d,now,c)+x_candidates(d,now,since,growth_since)
    seen={r[0] for r in db.execute('SELECT video FROM pushed WHERE level>=3')}
    completed={r[0] for r in db.execute('SELECT video FROM round_sent WHERE slot=? AND (stamp>0 OR retry>?)',(slot,now))}
    growth={i[0]:i for i in interval_candidates(d,now,c,growth_since)}
    result=[]
    for vid,w,reason,n in normal:
        if vid in seen or vid in completed:continue
        if vid in growth:
            _,rapid,why,_=growth.pop(vid)
            w=dict(w,interval=rapid['interval'])
            reason+=' · '+why
        result.append((vid,w,reason,n))
    result.extend(item for vid,item in growth.items() if vid not in completed)
    return result

def growth_start(db,now):
    # id 1 is the existing cumulative threshold cutoff. id 2 is a measurement cutoff.
    row=db.execute('SELECT started FROM x_launch WHERE id=2').fetchone()
    if row:return row[0]
    with db:
        db.execute('INSERT OR IGNORE INTO x_launch VALUES(2,?)',(now,))
        return db.execute('SELECT started FROM x_launch WHERE id=2').fetchone()[0]

def x_baseline(db,d,now):
    row=db.execute('SELECT started FROM x_launch WHERE id=1').fetchone()
    if row:return row[0]
    if not d.get('x',{}).get('at'):return now
    with db:
        db.execute('INSERT INTO x_launch VALUES(1,?)',(now,))
        remember(db,x_candidates(d,now,growth_since=now),now)
    return now

def configure(db,p,d,now):
    action=p.get('action')
    old=settings(db)
    with db:
        if action=='test':
            if not old['configured']:raise ValueError('请先保存机器人地址')
            if old['testing'] or now-old['attempted']<15000:raise ValueError('请稍后再测试')
            db.execute("UPDATE push_config SET test=1,last='等待连接测试' WHERE id=1")
            return
        if action=='pause':
            db.execute("UPDATE push_config SET active=0,test=0,updated=? WHERE id=1",(now,))
            return
        if action!='save':raise ValueError('推送操作无效')
        url=p.get('hook','').strip()
        m=HOOK.fullmatch(url)
        if url and not m:raise ValueError('请使用飞书官方的群机器人 Webhook 地址')
        if not m and not old['configured']:raise ValueError('请填写群机器人地址')
        c=p['options']
        if isinstance(c,dict) and c.keys()==DEFAULTS.keys()-INTERVAL_RATES.keys():
            c={**old['options'],**c}
        if not isinstance(c,dict) or c.keys()!=DEFAULTS.keys() or any(type(n)!=int or not 0<=n<=100000000 for n in c.values()):
            raise ValueError('请输入有效整数')
        if min(c[k] for k in INTERVAL_RATES)<1 or max(c['quietFrom'],c['quietTo'])>23 or min(c['hot'],c['likeRate'],c['saveRate'])<1:
            raise ValueError('请检查时间及阈值')
        active=p.get('active') is True
        if active and 'pushPool' not in d:raise ValueError('等待 Mac 同步爆款候选')
        if m:
            db.execute("UPDATE push_config SET secret=?,last='',attempted=0,sent=0,test=0 WHERE id=1",(url,))
        if active and (not old['active'] or m):
            # Seed existing alerts without sending a backlog to the group.
            remember(db,candidates(d,now,c)+x_candidates(d,now,growth_since=now),now)
            db.execute('INSERT OR REPLACE INTO x_launch VALUES(2,?)',(now,))
        db.execute('UPDATE push_config SET active=?,config=?,updated=? WHERE id=1',(active,json.dumps(c),now))

def remember(db,items,now):
    db.executemany('''INSERT INTO pushed VALUES(?,?,?) ON CONFLICT(video) DO UPDATE
                      SET level=max(level,excluded.level),stamp=excluded.stamp''',
                   [(wid,3,now) for wid,_,_,_ in items])

def clean(s,n):
    # Never pass through mentions, markdown, or URLs from scraped text.
    text=re.sub(r'https?://\S+|www\.\S+|<@[^>]*>','',str(s),flags=re.I)
    return re.sub(r'[\x00-\x1f<>@#*\[\]()_\\`~|]',' ',text).strip()[:n]

def counter(head,key):
    raw=str(head.get(key,'')).strip()
    if re.fullmatch(r'(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?[万亿]?',raw):
        return raw
    return '未公开' if key=='plays' else '未展示'

IMAGE_KEY=re.compile(r'img_[A-Za-z0-9_-]{8,180}')
COVER_WAIT=150000

def cover_sync(db,result,now):
    """Authenticated Mac sync only. Accept a response solely for a requested video."""
    with db:
        if result:
            vid,key=result['video'],result['key']
            if not isinstance(key,str) or not re.fullmatch('(?:x:)?[0-9]{18,20}',vid) or (key and not IMAGE_KEY.fullmatch(key)):
                raise ValueError('无效封面')
            changed=db.execute("UPDATE cover_jobs SET image=? WHERE video=? AND image IS NULL AND queued>?",(key,vid,now-COVER_WAIT))
            zh=result.get('zh')
            if changed.rowcount and isinstance(zh,str) and len(zh)<=320 and re.search('[一-鿿]',zh):
                db.execute("UPDATE x_copy SET zh=? WHERE video=? AND zh IS NULL",(' '.join(zh.split()),vid))
        row=db.execute('''SELECT video FROM cover_jobs WHERE image IS NULL AND queued>?
                          AND EXISTS (SELECT 1 FROM push_config WHERE id=1 AND active=1)
                          ORDER BY queued LIMIT 1''',(now-COVER_WAIT,)).fetchone()
        if row:
            source=db.execute('SELECT source FROM x_copy WHERE video=?',row).fetchone()
            if source:return dict(video=row[0],source=source[0])
    return row[0] if row else None

def cover_for(db,vid,now,source=''):
    with db:
        db.execute('DELETE FROM x_copy WHERE video IN (SELECT video FROM cover_jobs WHERE queued<?)',(now-4*24*HOUR,))
        db.execute('DELETE FROM cover_jobs WHERE queued<?',(now-4*24*HOUR,))
        db.execute('INSERT OR IGNORE INTO cover_jobs(video,queued) VALUES(?,?)',(vid,now))
        if source:db.execute('INSERT OR IGNORE INTO x_copy(video,source) VALUES(?,?)',(vid,source))
        image,queued=db.execute('SELECT image,queued FROM cover_jobs WHERE video=?',(vid,)).fetchone()
    if image is None and now-queued>=COVER_WAIT:return ''
    return image

def english_excerpt(w):
    # Preserve original wording even if the workbench has a separate editorial headline.
    raw=w.get('text') or w.get('title') or ''
    text=re.sub(r'https?://\S+|www\.\S+|<@[^>]*>', '',raw,flags=re.I)
    text=re.sub(r'[\x00-\x09\x0b-\x1f<>\u202a-\u202e\u2066-\u2069]', ' ',text)
    text=re.sub(r'(?<!\w)@\w+','',text)
    lines=[' '.join(line.split()) for line in text.splitlines() if line.strip()]
    if not lines:return ''
    lead=lines[0]
    if len(lead)<26 and len(lines)>1 and not re.search('[一-鿿]',lines[1]):lead+=' '+lines[1]
    if re.search(r'[一-鿿ぁ-ヿ가-힣]',lead) or not re.search('[a-zA-Z]{2,}',lead):return ''
    if len(lead)<=180:return lead
    ends=[m.end() for m in re.finditer(r'[.!?](?=\s|$)',lead[:181]) if m.end()>=28]
    if ends:return lead[:ends[-1]]
    return lead[:176].rsplit(' ',1)[0].rstrip(',;:')+'…'

def line(text,muted=False):
    style=dict(text_size='notation',text_color='grey') if muted else dict(text_size='normal')
    return dict(tag='div',text=dict(tag='plain_text',content=text,**style))

def columns(*cells):
    return dict(tag='column_set',flex_mode='none',horizontal_spacing='8px',columns=[
        dict(tag='column',width='weighted',weight=weight,vertical_align='center',elements=elements)
        for weight,elements in cells])

def button(text,url,kind):
    return dict(tag='button',text=dict(tag='plain_text',content=text),type=kind,width='fill',
                behaviors=[dict(type='open_url',default_url=url)])

def md(text):
    return dict(tag='markdown',content=text)

def message(items,stamp,image='',preview=False):
    if not items:
        return 'AI 爆款预警 · 飞书连接测试\n这是一条测试消息。后续提醒首次进入顶级榜的抖音、X 和 B站作品。\n选题工作台 https://yuntu.example.org/'
    (wid,w,why,_),=items
    x=wid.startswith('x:')
    if x and (w['board'] not in X_BOARDS or not re.fullmatch('[A-Za-z0-9_]{1,15}',w['handle'])):raise ValueError('X 来源无效')
    bili=wid.startswith('b:')
    if not re.fullmatch('(?:x:)?[0-9]{18,20}|b:BV[A-Za-z0-9]{10}',wid) or w['id']!=wid:raise ValueError('作品编号不匹配')
    title=clean(w.get('title','').split('#')[0],54) or '查看作品'
    source=w.get('cardEnglish') if x else None
    zh=w.get('cardChinese') if source else None
    if source:title=source
    head=w.get('head',{})
    author=clean(w.get('author') or '',26) or '作者待核'
    published=local(w['publishedAt']).strftime('%m-%d %H:%M')
    observed=local(head.get('at') or stamp).strftime('%m-%d %H:%M')
    when='采集' if head.get('at') else '同步'
    byline=md(author+'\n'+published+' 发布\n'+observed+' '+when+'（北京时间）')
    pair=[]
    if source:
        pair.append(line(source))
        pair.append(line('（'+(zh or '中文翻译暂不可用').strip('（）')+'）',muted=True))
    details=[byline] if pair else [md('**'+title+'**'),byline]
    if image and IMAGE_KEY.fullmatch(image):
        pic=dict(tag='img',img_key=image,alt=dict(tag='plain_text',content=title+' · 原作封面'),
                 mode='fit_horizontal',preview=True,corner_radius='6px')
        details=[columns((1,[pic]),(2,details))]
    stats='播放 **'+counter(head,'plays')+'**　点赞 **'+counter(head,'likes')+'**\n分享 **'+counter(head,'shares')+'**　收藏 **'+counter(head,'saves')+'**　评论 **'+counter(head,'comments')+'**'
    actions=columns((1,[button('看抖音原作','https://www.douyin.com/video/'+wid,'primary_filled')]),
                    (1,[button('查看选题','https://yuntu.example.org/#video-'+wid,'default')]))
    if x:
        stats='浏览 **'+counter(head,'views')+'**　点赞 **'+counter(head,'likes')+'**\n转帖 **'+counter(head,'shares')+'**　收藏 **'+counter(head,'saves')+'**　回复 **'+counter(head,'comments')+'**'
        if head.get('views') is not None and head.get('viewAt')!=head.get('at'):stats+='\n浏览量为上次详情记录'
        speed=w.get('speed',{})
        changes=[]
        for k,label in [('views','浏览'),('likes','赞'),('saves','收藏')]:
            sample=speed.get(k)
            if not isinstance(sample,dict) or any(type(sample.get(field))!=int for field in ('from','to','delta')):continue
            if sample['to']!=head.get('at') or not 300000<=sample['to']-sample['from']<=2*HOUR:continue
            if k=='views' and head.get('viewAt')!=sample['to']:continue
            changes.append(label+' {:+,}'.format(sample['delta'])+'（%.1f 分钟）'%((sample['to']-sample['from'])/60000))
        if changes and not w.get('interval'):stats+='\n**实测变化**　'+'　'.join(changes)
        actions=columns((1,[button('看 X 原帖','https://x.com/'+w['handle']+'/status/'+wid[2:],'primary_filled')]),
                        (1,[button('查看选题','https://yuntu.example.org/#x-'+wid[2:],'default')]))
    if bili:
        actions=columns((1,[button('看 B 站原作','https://www.bilibili.com/video/'+wid[2:],'primary_filled')]),
                        (1,[button('查看选题','https://yuntu.example.org/#bili-'+wid[2:],'default')]))
    if w.get('interval'):stats+='\n\n'+w['interval']
    label='测试推送' if preview else w.get('alert','超级爆款')
    elements=pair+details+[dict(tag='hr'),md(stats),md(('**测试说明**　' if preview else '**入选原因**　')+why),actions]
    return {'schema':'2.0','config':{'update_multi':True,'summary':{'content':('推特（X） · '+label+' · ' if x else ('B站 · ' if bili else '抖音 · ')+label+' · ')+title}},
            'header':{'template':'blue','title':{'tag':'plain_text','content':('推特（X） · '+w['board']+' · '+label if x else ('B站 · ' if bili else '抖音 · ')+ 'AI 选题 · '+label)}},
            'body':{'direction':'vertical','elements':elements}}

def post(url,body):
    hook=HOOK.fullmatch(url)
    if not hook:return '飞书地址无效'
    conn=http.client.HTTPSConnection('open.feishu.cn',timeout=10)
    try:
        packet={'msg_type':'interactive','card':body} if isinstance(body,dict) else {'msg_type':'text','content':{'text':body}}
        payload=json.dumps(packet,ensure_ascii=False,separators=(',',':')).encode()
        conn.request('POST','/open-apis/bot/v2/hook/'+hook[1],payload,{'Content-Type':'application/json'})
        res=conn.getresponse()
        if res.status!=200:return 'HTTP '+str(res.status)
        code=json.loads(res.read(16384)).get('code')
        if type(code)==int and code==0:return ''
        return '飞书错误码 '+(str(code) if type(code)==int else '未知')
    finally:conn.close()

def featured_card(d,ranking,works,rows):
    from collections import Counter
    platforms=['抖音','推特（X）','B站']
    counts=Counter(x['i'] for x in rows)
    header='爆款精选 · 历史重算 · 顶级榜 '+str(len(rows))+' 条'
    elements=[md('**'+str(ranking['eligible'])+'** 条匹配账号方向 → **'+str(ranking['key'])+'** 条重点 → **'+str(len(rows))+'** 条顶级\n'+
                 '　'.join(name+' '+str(counts[i]) for i,name in enumerate(platforms)))]
    for n,x in enumerate(rows[:5],1):
        w=works[x['id']]
        title=clean(w.get('titleZh') or w['title'],62)
        elements.append(line(f"{n:02}　{platforms[x['i']]} · {x['score']:.2f} 分　{title}"))
    elements.extend([md('数据截至 '+local(ranking['at']).strftime('%Y-%m-%d %H:%M')+'（北京时间） · 以后只提醒首次进榜的作品。'),
                     button('查看完整顶级榜','https://yuntu.example.org/#featured','primary_filled')])
    return {'schema':'2.0','config':{'update_multi':True,'summary':{'content':header}},
            'header':{'template':'blue','title':{'tag':'plain_text','content':header}},
            'body':{'direction':'vertical','elements':elements}}

def featured_tick(db,d,now,updated,key,deliver):
    f=d['featured']
    period=d.get('round') or {}
    if not f or f.get('version')!=1 or d.get('busy') or d.get('paused') or (period.get('slot') and not period.get('done')):return
    rows=f['items'][:f['top']]
    if not rows:return
    works={w['id']:w for w in d['works']+d.get('bili',{}).get('rows',[])+d.get('x',{}).get('rows',[])}
    if any(x['id'] not in works for x in rows):return
    # A queued card can outlive its ranking snapshot while the Mac is offline.
    rows=[x for x in rows if isinstance(t:=works[x['id']].get('publishedAt'),(int,float)) and now-30*24*HOUR<=t<=now]
    if not rows:return
    states=dict(db.execute('SELECT video,stamp FROM featured_sent'))
    first='summary' not in states or states['summary']<0
    if states.get('summary')==0:return
    if first:
        if -states.get('summary',0)>now:return
        label='历史顶级榜汇总'
        body=featured_card(d,f,works,rows)
        vid='summary'
        sent=[vid]+[x['id'] for x in rows]
    else:
        for n,x in enumerate(rows,1):
            vid=x['id']
            if vid in states and (states[vid]>=0 or -states[vid]>now):continue
            w=works[vid]
            label=['抖音','推特（X）','B站'][x['i']]+' · 新晋顶级爆款'
            image=''
            if x['i']!=2:
                source=english_excerpt(w) if x['i']==1 else ''
                if source or x['i']==0 or w.get('media'):
                    image=cover_for(db,vid,now,source)
                    if image is None:return
                    if source:
                        en,zh=db.execute('SELECT source,zh FROM x_copy WHERE video=?',(vid,)).fetchone()
                        w=dict(w,cardEnglish=en,cardChinese=zh or w.get('titleZh'))
            reason=f"首次进入前 4% · 第 {n} 名 · {x['category']} · {x['score']:.2f} 分（增速 +{x['bonus']:.2f}）"
            if x.get('from'):
                span=(x['to']-x['from'])/HOUR
                changes=[k+' {:+,}（{:+,.1f}/h）'.format(v,v/span) for j,(k,v) in enumerate(zip(['赞','评','分享','藏','观看'],x['delta'])) if v is not None and j not in x.get('approx',[])]
                if changes:reason+='\n'+local(x['from']).strftime('%m-%d %H:%M')+' → '+local(x['to']).strftime('%m-%d %H:%M')+'\n'+'　'.join(changes)
            body=message([(vid,dict(w,alert='新晋顶级爆款'),reason,0)],now,image)
            sent=[vid]
            break
        else:return
    # Reserve before delivery so an ambiguous network response cannot duplicate a group card.
    with db:
        if not db.execute("UPDATE push_config SET attempted=?,last=? WHERE id=1 AND active=1 AND updated=? AND test=0",(now,label+'发送中',updated)).rowcount:return
        if not db.execute('INSERT INTO featured_sent VALUES(?,0) ON CONFLICT(video) DO UPDATE SET stamp=0 WHERE stamp<0 AND -stamp<=?',(vid,now)).rowcount:return
    try:error=deliver(key,body)
    except (OSError,http.client.HTTPException,ValueError,AttributeError):error='回执未知，请核对群消息'
    with db:
        if not error:
            db.executemany('INSERT OR REPLACE INTO featured_sent VALUES(?,?)',[(v,now) for v in sent])
            db.execute('UPDATE push_config SET last=?,sent=? WHERE id=1 AND updated=?',(label+'成功 · '+str(len(rows) if first else 1)+' 条',now,updated))
        else:
            if error.startswith('飞书错误码 '):
                db.execute('UPDATE featured_sent SET stamp=? WHERE video=?',(-(now+300000),vid))
            db.execute('UPDATE push_config SET last=? WHERE id=1 AND updated=?',(label+'失败 · '+error,updated))


def tick(db,now,deliver=post):
    key,active,test,updated,attempted=db.execute(
        'SELECT secret,active,test,updated,attempted FROM push_config WHERE id=1').fetchone()
    if not HOOK.fullmatch(key) or not (active or test):return
    cfg=settings(db)
    c=cfg['options']
    stamp=now
    label='连接测试' if test else '超级爆款'
    has_media=True
    items=[]
    image=''
    if not test:
        t=local(now)
        start,end=c['quietFrom'],c['quietTo']
        if (t.hour-start)%24<(end-start)%24:return
        row=db.execute('SELECT body,stamp FROM replica WHERE id=1').fetchone()
        if not row:return
        raw,stamp=row
        d=json.loads(raw)
        if 'featured' in d:
            return featured_tick(db,d,now,updated,key,deliver)
        if not 0<=now-stamp<=2*HOUR:return
        slot=(d.get('round') or {}).get('slot')
        if not slot and '失败' in cfg['result'] and now-attempted<300000:return
        since=x_baseline(db,d,now)
        growth_since=growth_start(db,now)
        items=alerts(db,d,now,c,since,growth_since)[:1]
        if not items:return
        vid,w,_,_=items[0]
        if vid.startswith('x:'):label='推特（X）'+w.get('alert','超级爆款')
        elif w.get('alert'):label='抖音'+w['alert']
        has_media=not vid.startswith('x:') or bool(w.get('media'))
        source=english_excerpt(w) if vid.startswith('x:') else ''
        if source or has_media:image=cover_for(db,vid,now,source)
        if image is None:return
        if source:
            en,zh=db.execute('SELECT source,zh FROM x_copy WHERE video=?',(vid,)).fetchone()
            w=dict(w,cardEnglish=en,cardChinese=zh)
            items=[(vid,w,items[0][2],items[0][3])]
            label+=' · 双语' if zh else ' · 翻译未完成'
    body=message(items,stamp,image)
    with db:
        changed=db.execute('UPDATE push_config SET test=0,attempted=? WHERE id=1 AND updated=? AND test=?',(now,updated,test))
        if not changed.rowcount:return
    try:
        error=deliver(key,body)
    except (OSError,http.client.HTTPException,ValueError,AttributeError):
        error='未取得有效回执'
    with db:
        if error:
            if items and slot:
                db.execute('INSERT OR REPLACE INTO round_sent VALUES(?,?,0,?)',(slot,vid,now+5*MINUTE))
            db.execute("UPDATE push_config SET last=? WHERE id=1 AND updated=?",(label+'失败 · '+error,updated))
            return
        if items:
            if w.get('alert')!='两轮增长':remember(db,items,now)
            if slot:
                db.execute('INSERT OR REPLACE INTO round_sent VALUES(?,?,?,0)',(slot,vid,now))
                db.execute('DELETE FROM round_sent WHERE slot<?',(slot-7*24*HOUR,))
        db.execute('UPDATE push_config SET last=?,sent=? WHERE id=1 AND updated=?',
            (label+'成功'+((' · 含封面' if image else ' · 封面不可用' if has_media else ' · 纯文字帖') if items else ''),now,updated))

if __name__=='__main__':
    db=sqlite3.connect(Path(os.environ['STATE_DIRECTORY'])/'cloud.sqlite',timeout=10)
    init(db)
    while True:
        tick(db,int(time.time()*1000))
        time.sleep(15)
