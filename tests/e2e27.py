# نافذة مزودي التحقق للمالك + نافذة البلاغات: python3 tests/e2e27.py
import sys, os, json, pathlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; fails=[]; OUT=pathlib.Path('/tmp/claude-0/shots'); OUT.mkdir(exist_ok=True,parents=True)
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox'])); ctx=br.new_context(viewport={'width':390,'height':800},service_workers='block'); page=ctx.new_page()
    errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
    posts=[]
    def api(route):
        r=route.request; u=r.url
        if '/v1/admin/providers' in u and r.method=='POST': posts.append(json.loads(r.post_data or '{}')); return route.fulfill(status=200,content_type='application/json',body=json.dumps({'ok':True,'email':{'ready':True},'sms':{'ready':False},'google':{'ready':False}}))
        if '/v1/admin/providers' in u: return route.fulfill(status=200,content_type='application/json',body=json.dumps({'email':{'on':False},'sms':{'on':False},'google':{'on':False}}))
        if '/v1/inbox' in u: posts.append({'inbox':json.loads(r.post_data or '{}')}); return route.fulfill(status=200,content_type='application/json',body='{"ok":true}')
        if '/v1/health' in u: return route.fulfill(status=200,content_type='application/json',body='{"ok":true}')
        return route.fulfill(status=200,content_type='application/json',body='{}')
    ctx.route('https://api.test/**', api)
    page.goto(BASE); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(600)
    page.evaluate("Control.api=()=>'https://api.test'; Control.bases=()=>['https://api.test']; Control.ownerKeyApi=async()=>'k'.repeat(24)")
    # البلاغات
    page.evaluate("Control.reportDialog({cat:'بلاغ محتوى',postId:5,postTitle:'منشور'})"); page.wait_for_selector('.dialog-overlay form')
    check('نافذة البلاغ تعرض سياق المنشور', 'المنشور #5' in page.inner_text('.dialog-overlay'))
    page.fill('textarea[name=text]','محتوى مخالف'); page.screenshot(path=str(OUT/'report.png')); page.click('button[type=submit]'); page.wait_for_timeout(800)
    check('البلاغ يُرسل للخادم ويُحفظ محلياً', any('inbox' in x and x['inbox'].get('kind')=='bug' for x in posts) and page.evaluate("Store.db.reports.some(r=>r.text.includes('محتوى مخالف'))"), json.dumps(posts,ensure_ascii=False)[:300])
    page.wait_for_timeout(300)
    # نافذة المزودين
    page.evaluate("Control.provDialog()"); page.wait_for_selector('form[aria-label="إعدادات مزودي التحقق"]', timeout=8000)
    for n in ['e_on','e_key','e_from','s_on','g_on']:
        check('حقل '+n+' موجود', page.locator(f'[name={n}]').count()==1)
    page.screenshot(path=str(OUT/'prov.png'))
    check('لا أخطاء صفحة', not errs, str(errs))
    br.close()
print('e2e27: fails=%d'%len(fails)); sys.exit(1 if fails else 0)
