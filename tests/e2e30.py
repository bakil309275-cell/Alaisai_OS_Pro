# القناة عبر المرايا عند حجب الموقع + التحويل لرابط بديل عند حجب workers.dev: python3 tests/e2e30.py
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; fails=[]
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
RELAY='https://relay-test.vercel.app'; PRIMARY='https://alaisai-pro-api.bakil309275.workers.dev'
CH={'format':'alaisai-channel','version':1,'seq':99999,'updated':1,'api':PRIMARY,'apis':[RELAY],'items':[],'revoked':[]}
with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox'])); ctx=br.new_context(viewport={'width':390,'height':800},service_workers='block'); page=ctx.new_page()
    hits={'primary':0,'relay':0}
    page.route('**/control/channel.json*', lambda r: r.abort() if r.request.url.startswith('http://localhost') else r.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(CH)))
    def prim(r): hits['primary']+=1; r.abort()
    def rel(r):
        hits['relay']+=1; u=r.request.url
        body={'ok':True} if '/v1/health' in u else {'posts':[]}
        r.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(body))
    page.route(PRIMARY+'/**',prim); page.route(RELAY+'/**',rel)
    page.goto(BASE); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(2500)
    check('القناة تُجلب من المرآة حين يُحجب الموقع', page.evaluate("Control.chSrc && /^mirror/.test(Control.chSrc.via)"), str(page.evaluate("Control.chSrc")))
    check('الروابط البديلة المنشورة تدخل قائمة المسارات', page.evaluate("Control.bases().includes('%s')"%RELAY), str(page.evaluate("Control.bases()")))
    page.evaluate("UI.loadScript('src/community.js')"); page.wait_for_function("window.Community")
    r=page.evaluate("Control.fetchApi('/v1/health',{},5000).then(x=>x&&x.base)")
    check('الطلب يتحوّل إلى الرابط البديل عند حجب الأساسي', r==RELAY, str(r))
    check('الحالة متصل بعد التحويل', page.evaluate("Control.net.ok===true"))
    br.close()
print('\nفشل:',fails) if fails else print('\nكل الفحوص نجحت'); sys.exit(1 if fails else 0)
