# بحث المالك الشامل: python3 tests/e2e24.py (الموقع 8765؛ Worker محلي على 8790)
import sys, os, json, subprocess, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; API='http://localhost:8790'; OK='dev-owner-key-0123456789'; fails=[]
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
def api(path, method='GET', body=None, tok=None):
    rq=urllib.request.Request(API+path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={'content-type':'application/json', **({'authorization':'Bearer '+tok} if tok else {})})
    try:
        with urllib.request.urlopen(rq) as r: return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e: return {'_s':e.code, **json.loads(e.read() or b'{}')}
srv=subprocess.Popen(['node','--no-warnings','tools/worker/serve.mjs','8790'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
  with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox'])); ctx=br.new_context(viewport={'width':390,'height':800},service_workers='block'); page=ctx.new_page()
    errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
    page.goto(BASE); page.wait_for_selector('#comm-btn')
    kp=page.evaluate("""async()=>{const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);const pub=await crypto.subtle.exportKey('jwk',k.publicKey);delete pub.key_ops;delete pub.ext;return {pub}}""")
    ch={'format':'alaisai-channel','version':1,'seq':5,'updated':1,'contact':{'whatsapp':'','telegram':'','email':'','facebook':'','note':''},'pub':kp['pub'],'revoked':[],'retain':{'archiveDays':60,'deleteDays':240},'addons':{'*':{'state':'on','msg':'','account':False,'sub':True}},'items':[],'api':API,'plans':[],'pay':[],'channels':[]}
    ctx.route('**/control/channel.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(ch)))
    page.reload(); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(800)
    for i,(n,e) in enumerate([('سالم الباحث','sal@x.com'),('ماجد','maj@x.com')]):
        r=api('/v1/auth/register','POST',{'name':n,'ident':e,'password':'secret-pass-%d'%i,'did':'tsrch%dxx00000000000000000000000'%i})
        if i==0: tA=r['token']; idA=r['user']['id']
        else: idB=r['user']['id']
    api('/v1/posts','POST',{'text':'منشور للبحث كلمةفريدة99','scopes':['platform']},tA)
    page.evaluate("async(k)=>{const d=await Sync.deviceKey(true);await Store.set('ctrlapi',await Sec.seal(d,k))}", OK)
    page.click('#comm-btn'); page.wait_for_selector('.comm-sheet'); page.wait_for_function("Community.owner", timeout=8000)
    check('تبويب البحث ظاهر للمالك', page.locator('.comm-tab[data-c=osearch]').count()==1)
    page.click('.comm-tab[data-c=osearch]'); page.wait_for_selector('.os-ov input')
    check('البحث يعرض الأزرار والأقسام فوراً', page.locator('.os-r').count()>=10)
    page.fill('.os-ov input','الحارس'); page.wait_for_timeout(300); check('تصفية الأزرار بالاسم', page.locator('.os-r').first.inner_text().find('الحارس')>=0)
    page.fill('.os-ov input','سالم'); page.wait_for_function("document.querySelectorAll('.os-r').length && document.querySelector('.os-res').innerText.includes('sal@x.com')", timeout=6000)
    check('حساب بالاسم يظهر مع الإجراءات', page.locator('.os-r [data-op=ban]').count()==1)
    page.click('.os-r [data-op=ban]'); page.wait_for_selector('form.dialog button[type=submit]'); page.click('form.dialog button[type=submit]'); page.wait_for_timeout(900)
    users=api('/v1/admin/users','GET',None,OK)['users']; check('الحظر من نتيجة البحث نُفّذ فعلاً', [u for u in users if u['id']==idA][0]['banned']==1)
    check('تتحدث النتيجة: صار زر فك الحظر', page.locator('.os-r [data-op=unban]').count()==1)
    page.fill('.os-ov input','كلمةفريدة99'); page.wait_for_function("document.querySelector('.os-res').innerText.includes('منشور')", timeout=6000)
    check('منشور بكلمة منه مع إخفاء/حذف', page.locator('.os-r [data-op=hide]').count()==1 and page.locator('.os-r [data-op=delpost]').count()==1)
    page.fill('.os-ov input','صندوق الحارس'); page.wait_for_timeout(300); page.keyboard.press('Enter'); page.wait_for_timeout(900)
    check('Enter يفتح أول نتيجة (صندوق الحارس) ويغلق البحث', page.locator('.os-ov').count()==0 and page.evaluate("Community.view")=='guard')
    page.evaluate("history.back()"); page.wait_for_timeout(300)
    page.click('.comm-tab[data-v=owner]'); page.wait_for_selector('[data-c=osearch].btn'); check('زر البحث داخل واجهة المالك', True)
    page.evaluate("OwnerSearch.open()"); page.wait_for_selector('.os-ov'); page.evaluate("history.back()"); page.wait_for_timeout(500)
    check('زر الرجوع يغلق البحث أولاً', page.locator('.os-ov').count()==0 and page.locator('.comm-sheet').count()==1)
    check('لا أخطاء جافاسكربت', not errs, str(errs)[:300])
    br.close()
finally:
  srv.terminate()
print('fails=%d'%len(fails)); sys.exit(1 if fails else 0)
