# الموجز المجتمعي: عرض فوري من آخر نسخة محفوظة بينما يُجلب الجديد (الشبكة البطيئة لا تُظهر هيكلاً فارغاً)
import sys, os, json, subprocess, time, re, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
API = 'http://localhost:8788'; BASE = 'http://localhost:8765/index.html'; bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
srv = subprocess.Popen(['node', '--no-warnings', 'tools/worker/serve.mjs', '8788'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
def call(path, body=None, tok=None):
    h = {'content-type': 'application/json'}; tok and h.update(authorization='Bearer ' + tok)
    rq = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method='POST' if body is not None else 'GET')
    return json.loads(urllib.request.urlopen(rq).read())
chan = json.dumps({'format': 'alaisai-channel', 'version': 1, 'seq': 5, 'updated': 1, 'contact': {}, 'pub': None, 'revoked': [], 'retain': {'archiveDays': 60, 'deleteDays': 240}, 'addons': {}, 'items': [], 'api': API})
try:
    tok = call('/v1/auth/register', {'ident': 'swr@x.com', 'name': 'سريع', 'password': 'secret-pass-1', 'did': 'swrdevice00000001'})['token']
    for i in range(3): call('/v1/posts', {'text': 'منشور محفوظ %d' % i, 'scopes': ['platform']}, tok)
    with sync_playwright() as p:
        br = seeded(p.chromium.launch(args=['--no-sandbox']))
        ctx = br.new_context(viewport={'width': 390, 'height': 800}, service_workers='block'); page = ctx.new_page()
        ctx.route(re.compile(r'^https?://(?!localhost|127\.0\.0\.1)'), lambda r: r.abort())
        ctx.route('**/control/channel.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=chan))
        page.goto(BASE); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(800)
        page.click('#comm-btn'); page.wait_for_selector('.comm-post'); n1 = page.locator('.comm-post').count()
        ok(n1 == 3, 'أول زيارة: ثلاثة منشورات من الخادم')
        page.wait_for_timeout(500); page.reload(); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(800)
        # الخادم بطيء جداً (4ث): النسخة المحفوظة تظهر فوراً
        held = []  # الطلب يُحجَز ولا يُكمَل إلا عند الأمر (دون تجميد خيط الاختبار)
        ctx.route('**/v1/posts?limit=8*', lambda route: held.append(route))
        t0 = time.time(); page.click('#comm-btn'); page.wait_for_selector('.comm-post', timeout=3000); dt = time.time() - t0
        ok(page.locator('.comm-post').count() == 3 and dt < 3, 'المنشورات تظهر من النسخة المحفوظة قبل ردّ الخادم (%.1fs)' % dt)
        ok(len(held) >= 1, 'طلب الخادم ما زال معلّقاً أثناء العرض')
        for r in held: r.continue_()
        page.wait_for_timeout(1500)
        ok(page.locator('.comm-post').count() == 3, 'بعد وصول الردّ تبقى القائمة سليمة')
        br.close()
finally:
    srv.terminate()
sys.exit(1 if bad else 0)
