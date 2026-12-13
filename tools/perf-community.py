# قياس تحميل الموجز المجتمعي على اتصال بطيء: python3 tools/perf-community.py [kbps] [rtt_ms]
# يشغّل Worker محلياً (8788) ويملؤه بمنشورات وتعليقات، ثم يفتح الموجز بشبكة مخنوقة ويطبع الطلبات وأزمنتها.
import sys, os, json, subprocess, time, re, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests'))
from playwright.sync_api import sync_playwright
from seed import seeded
KB = float(sys.argv[1]) if len(sys.argv) > 1 else 100; RTT = int(sys.argv[2]) if len(sys.argv) > 2 else 300
API = 'http://localhost:8788'; BASE = 'http://localhost:8765/index.html'
srv = subprocess.Popen(['node', '--no-warnings', 'tools/worker/serve.mjs', '8788'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
def call(path, body=None, tok=None):
    h = {'content-type': 'application/json'}; tok and h.update(authorization='Bearer ' + tok)
    rq = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method='POST' if body is not None else 'GET')
    return json.loads(urllib.request.urlopen(rq).read())
chan = json.dumps({'format': 'alaisai-channel', 'version': 1, 'seq': 5, 'updated': 1, 'contact': {}, 'pub': None, 'revoked': [], 'retain': {'archiveDays': 60, 'deleteDays': 240}, 'addons': {}, 'items': [], 'api': API})
try:
    toks = []
    for i in range(4):
        r = call('/v1/auth/register', {'ident': 'perf%d@x.com' % i, 'name': 'مستخدم %d' % i, 'password': 'secret-pass-1', 'did': 'perfdevice%08d' % i}); toks.append(r['token'])
    ids = []
    for i in range(30):
        r = call('/v1/posts', {'text': 'منشور رقم %d — نص تجريبي بطول معقول ليشبه منشوراً حقيقياً في المجتمع.' % i, 'scopes': ['platform']}, toks[i % 4]); ids.append(r.get('id') or (r.get('post') or {}).get('id'))
    for pid in ids[:8]:
        for k in range(3): call('/v1/posts/%s/comments' % pid, {'text': 'تعليق %d' % k}, toks[(ids.index(pid) + k) % 4])
    with sync_playwright() as p:
        br = seeded(p.chromium.launch(args=['--no-sandbox']))
        ctx = br.new_context(viewport={'width': 390, 'height': 800}, service_workers='allow' if os.environ.get('SW') else 'block'); page = ctx.new_page()
        ctx.route(re.compile(r'^https?://(?!localhost|127\.0\.0\.1)'), lambda r: r.abort())
        ctx.route('**/control/channel.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=chan))
        page.goto(BASE); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(1500)
        if os.environ.get('SW'): page.wait_for_timeout(15000); page.reload(); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(2000)  # تدفئة كاش الـService Worker ثم زيارة ثانية كما يراها المستخدم
        cdp = ctx.new_cdp_session(page); cdp.send('Network.enable')
        cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': RTT, 'downloadThroughput': int(KB * 1024), 'uploadThroughput': int(KB * 1024 / 2)})
        reqs = []; t0 = [0]
        page.on('requestfinished', lambda rq: reqs.append((rq.url, round((time.time() - t0[0]) * 1000), rq.method)))
        t0[0] = time.time(); page.click('#comm-btn'); page.wait_for_selector('.comm-sheet')
        page.wait_for_selector('.comm-post', timeout=60000); first = round((time.time() - t0[0]) * 1000)
        page.wait_for_timeout(3000)
        print('الشبكة: %g KB/s، RTT %d ms' % (KB, RTT)); print('أول منشور ظاهر بعد: %d ms' % first)
        print('كل الطلبات بعد فتح الموجز: %d' % len(reqs))
        for u, t, m in reqs: print('  %6d ms  %s %s' % (t, m, u.replace(API, '[api]').replace('http://localhost:8765/', '')[:90]))
        print('منشورات معروضة:', page.locator('.comm-post').count())
        br.close()
finally:
    srv.terminate()
