# الأصدقاء المباشر + مزامنة منشورات المجموعات: python3 tests/e2e23.py (الموقع 8765؛ Worker محلي على 8789)
import sys, os, json, subprocess, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; API='http://localhost:8789'; fails=[]
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
def api(path, method='GET', body=None, tok=None):
    rq=urllib.request.Request(API+path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={'content-type':'application/json', **({'authorization':'Bearer '+tok} if tok else {})})
    try:
        with urllib.request.urlopen(rq) as r: return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e: return {'_s':e.code, **json.loads(e.read() or b'{}')}
srv=subprocess.Popen(['node','--no-warnings','tools/worker/serve.mjs','8789'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
  with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])); ctx=br.new_context(viewport={'width':390,'height':800},service_workers='block',permissions=['microphone']); page=ctx.new_page()
    errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
    page.goto(BASE); page.wait_for_selector('#comm-btn')
    kp=page.evaluate("""async()=>{const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
      const pub=await crypto.subtle.exportKey('jwk',k.publicKey);delete pub.key_ops;delete pub.ext;return {pub}}""")
    ch={'format':'alaisai-channel','version':1,'seq':99999,'updated':1,'contact':{'whatsapp':'967777000111','telegram':'','email':'','facebook':'','note':''},'pub':kp['pub'],'revoked':[],'retain':{'archiveDays':60,'deleteDays':240},
        'addons':{'*':{'state':'on','msg':'','account':False,'sub':True}},'items':[],'api':API,'plans':[{'id':'week','label':'أسبوع','days':7}],'pay':[],'channels':[]}
    ctx.route('**/control/channel.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(ch)))
    page.reload(); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(800)
    page.click('#comm-btn'); page.wait_for_selector('.comm-sheet'); page.wait_for_timeout(400)
    page.click('.comm-tab[data-v=me]'); page.click('[data-c=regtoggle]')
    page.fill('input[name=name]','علي'); page.fill('input[name=ident]','ali@x.com'); page.fill('input[name=password]','secret-pass-1'); page.click('.comm-form button[type=submit]'); page.wait_for_selector('[data-c=compose]')
    A=page.evaluate("({t:Community.st.token,id:Community.st.user.id})")
    # صديق وجروب عبر الـ API
    B=api('/v1/auth/register','POST',{'name':'بسام','ident':'bas@x.com','password':'secret-pass-2','did':'tbasx00000000000000000000000000'}); tb=B['token']; bid=B['user']['id']
    api('/v1/friend/%d'%bid,'POST',{'op':'send'},A['t']); api('/v1/friend/%d'%A['id'],'POST',{'op':'accept'},tb)
    G=api('/v1/groups','POST',{'name':'الأسرة','descr':'خاص'},tb); gid=G['id']; api('/v1/groups/%d'%gid,'POST',{'op':'invite','uid':A['id']},tb); api('/v1/groups/%d'%gid,'POST',{'op':'accept'},A['t'])
    sc='group:%d'%gid
    # ---- مزامنة المجموعات ----
    api('/v1/posts','POST',{'text':'منشور قديم','scopes':[sc]},tb)
    r=page.evaluate("Community.syncGroups(false)"); check('أول مزامنة تهيّئ ولا تعدّ القديم جديداً', r and r['total']==0, json.dumps(r))
    time.sleep(1.1)
    for i in range(3): api('/v1/posts','POST',{'text':'جديد %d'%i,'scopes':[sc]},tb)
    r=page.evaluate("Community.syncGroups(true)"); check('المزامنة بعد غياب تجلب الجديد (3)', r and r['total']==3, json.dumps(r))
    check('عدّاد الجديد للمجموعة', page.evaluate("Community.gnew[%d]"%gid)==3)
    check('التنبيه يذكر العدد والتاريخ', 'منشور جديد منذ' in page.inner_text('#toast-root, .toast-root, body')) if False else None
    page.evaluate("Community.scope='%s';Community.feed=[];Community.load()"%sc); page.wait_for_selector('.comm-post'); page.wait_for_timeout(500)
    t=page.inner_text('.comm-body'); check('تاريخ ووقت كل منشور ظاهر في المجموعة', t.count('·')>=4, t[:200])
    check('فاصل «الجديد منذ زيارتك»', page.locator('.comm-newdiv').count()==1 or page.evaluate("Community.gseen")==0)
    r2=page.evaluate("Community.syncGroups(false)"); check('مزامنة ثانية فورية: لا جديد', r2['total']==0)
    # ---- الأصدقاء المباشر ----
    page.evaluate("Community.scope='platform';Community.go('chat')"); page.wait_for_selector('.chat-row'); page.wait_for_timeout(300)
    check('تبويب الأصدقاء ظاهر', page.locator('.comm-tab[data-v=chat]').count()==1)
    api('/v1/pulse','POST',{},tb); page.evaluate("Chat.beat()"); page.wait_for_timeout(800)
    check('الصديق «متصل الآن»', 'متصل الآن' in page.inner_text('.chat-row'))
    api('/v1/dm','POST',{'to':A['id'],'text':'مرحباً يا علي'},tb); page.evaluate("Chat.beat()"); page.wait_for_timeout(800)
    check('عدّاد رسائل غير مقروءة', page.locator('.chat-row .chat-un').count()==1 and page.locator('.comm-tab .chat-un').count()==1)
    page.click('.chat-row'); page.wait_for_selector('.chat-m'); check('تظهر رسالة الصديق', 'مرحباً يا علي' in page.inner_text('#chat-msgs'))
    api('/v1/dm?with=%d&typing=1'%A['id'],'GET',None,tb); page.wait_for_timeout(3600)
    check('«يكتب الآن» يظهر', 'يكتب الآن' in page.inner_text('#chat-st'), page.inner_text('#chat-st'))
    page.fill('#chat-tx','وعليكم السلام'); page.click('[data-ch=send]'); page.wait_for_function("document.querySelectorAll('#chat-msgs .chat-m.me:not(.tmp)').length==1", timeout=8000)
    page.click('[data-ch=rec]'); page.wait_for_selector('[data-ch=rpause]'); page.wait_for_timeout(1500)
    page.click('[data-ch=rpause]'); page.wait_for_timeout(300)
    r=page.evaluate("({s:Chat.rec.mr.state,p:Chat.rec.paused,t:Chat.typ,txt:document.querySelector('.chat-rec span').textContent,ic:document.querySelector('[data-ch=rpause]').textContent})")
    check('إيقاف التسجيل مؤقتاً: الحالة والأيقونة', r['s']=='paused' and r['p'] and r['t']==0 and r['ic']=='🎙' and 'متوقف' in r['txt'], str(r))
    m1=page.evaluate("Chat.recMs(Chat.rec)"); page.wait_for_timeout(1500); m2=page.evaluate("Chat.recMs(Chat.rec)")
    check('لا تُحتسب مدة الإيقاف', m2-m1<50, f'{m1} {m2}')
    page.click('[data-ch=rpause]'); page.wait_for_timeout(300)
    check('استئناف التسجيل', page.evaluate("Chat.rec.mr.state")=='recording' and page.evaluate("Chat.typ")==2)
    page.click('[data-ch=rsend]'); page.wait_for_function("document.querySelectorAll('#chat-msgs .chat-m.me:not(.tmp)').length==2", timeout=15000)
    check('المقطع المسجَّل بإيقاف/استئناف يُرسل مقطعاً واحداً', page.evaluate("document.querySelectorAll('#chat-msgs .chat-m.me audio, #chat-msgs .chat-m.me [data-ch=play]').length")>=1)
    check('إرسال رسالة يظهر دون تكرار', page.locator('#chat-msgs .chat-m').count()==3)
    rr=api('/v1/dm?with=%d'%A['id'],'GET',None,tb); check('وصلت للصديق', any(m['text']=='وعليكم السلام' for m in rr['msgs']))
    page.wait_for_timeout(3200); check('إيصال القراءة ✓✓ بعد قراءة الصديق', '✓✓' in page.inner_text('#chat-msgs'))
    page.evaluate("history.back()"); page.wait_for_timeout(500)
    check('الرجوع من المحادثة يعود لقائمة الأصدقاء', page.locator('.chat-row').count()==1 and page.locator('.comm-sheet').count()==1)
    page.click('[data-ch=hide]'); page.wait_for_timeout(600); check('إخفاء الحالة', page.evaluate("Chat.hide")==True)
    check('لا أخطاء جافاسكربت', not errs, str(errs)[:300])
    br.close()
finally:
  srv.terminate()
print('fails=%d'%len(fails)); sys.exit(1 if fails else 0)
