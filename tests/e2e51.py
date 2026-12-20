# إشعارات أندرويد: تسجيل رمز Firebase للمستخدم والمالك، وتنبيه المالك الصوتي
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); pg = b.new_context(viewport={'width': 400, 'height': 800}, service_workers='block').new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e) + str(getattr(e, 'stack', ''))[:400]))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_selector('.start-card'); pg.wait_for_timeout(800)
    pg.evaluate("""() => {
      window.__c = []; window.__alerts = []; window.__beeps = 0;
      Control.api = () => 'https://x.test'; Control.st.did = 'dtest' + 'x'.repeat(20);
      window.AlaisaiPush = { token: () => 'fcm_token_' + 'a'.repeat(40) };
      Control.call = async (path, o = {}) => { window.__c.push([path, o.method || 'GET', o.key || '', o.body || null]);
        if (path.startsWith('/v1/eco/owner/audit')) return { items: window.__items || [] }; return { ok: true }; };
      Control.ownerKeyApi = async () => window.__own || null;
      Control.alert = async (t, b) => { window.__alerts.push([t, b]); }; Control.beep = () => { window.__beeps++; };
      Control.saveSt = async () => {}; window.__hadC = !!window.Community; if (!window.__hadC) window.Community = { st: { token: '1.2.abcdefghijklmn' } }; else Community.st.token = '1.2.abcdefghijklmn'; 0; }""")
    pg.evaluate("Control._pushSig = ''; Control.pushSync(); 0"); pg.wait_for_timeout(300)
    c = pg.evaluate('window.__c')
    ok(any(x[0] == '/v1/push/register' and x[2] == '1.2.abcdefghijklmn' and x[3]['did'].startswith('dtest') for x in c), 'يسجَّل الرمز مع توكن المستخدم ومعرّف الجهاز')
    ok(not any(x[0] == '/v1/push/owner' for x in c), 'بلا مفتاح مالك لا يُسجَّل كمالك')
    pg.evaluate("window.__own = 'owner-key-0123456789abcdef'; Control._pushSig = ''; window.__c = []; Control.pushSync(); 0"); pg.wait_for_timeout(300)
    c = pg.evaluate('window.__c'); ok(any(x[0] == '/v1/push/owner' and x[2].startswith('owner-key') for x in c), 'المالك يسجَّل بمفتاحه')
    pg.evaluate("window.__c = []; Control.pushSync(); 0"); pg.wait_for_timeout(200)
    ok(pg.evaluate('window.__c.length') == 0, 'لا إعادة تسجيل ما لم يتغير شيء')
    pg.evaluate('if (!window.__hadC) delete window.Community; 0')
    # تنبيه المالك: أول تشغيل صامت، ثم الجديد فقط
    pg.evaluate("Control.st.alertSeen = undefined; window.__items = [{ id: 5, who: 'أ ← ب', detail: 'قديم' }]; Control._ow = false; Control.ownerWatch(); 0"); pg.wait_for_timeout(4800)
    ok(pg.evaluate('window.__alerts.length') == 0 and pg.evaluate('Control.st.alertSeen') == 5, 'أول تشغيل لا يُغرق المالك بالقديم')
    pg.evaluate("window.__items = [{ id: 6, who: 'س ← ص', detail: 'محاولة تجاوز الحد' }, { id: 5, who: 'x', detail: 'y' }]; document.dispatchEvent(new Event('visibilitychange')); 0"); pg.wait_for_timeout(800)
    ok(pg.evaluate('window.__alerts.length') == 1 and pg.evaluate('window.__beeps') == 1 and 'محاولة تجاوز' in pg.evaluate('window.__alerts[0][1]'), 'تنبيه جديد: صوت ونافذة')
    errs = [e for e in errs if 'main.js:326' not in e]  # مستمع الخدمة في main.js يتوقع تسجيل SW (محجوب في الاختبار)
    ok(not errs, 'لا أخطاء صفحة ' + str(errs))
    b.close()
print('النتيجة:', 'نجح' if not bad else 'فشل'); raise SystemExit(bad)
