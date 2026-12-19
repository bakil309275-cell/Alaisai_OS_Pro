# جهة الدفع: نقر البطاقة يفتح نافذة (حساب المالك + اختيار الكرت/الباقة + ملاحظة + صورة التحويل) ثم الطلب يُتابَع ويصل الكرت تلقائياً
import json, base64
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
CFG = {'commissionPct': 25, 'addonCommissionPct': 20, 'minPayout': 5, 'gifts': [], 'packages': [{'id': 'cp-2', 'name': 'باقة التوفير', 'price': 2, 'size': '220 نقطة', 'duration': '30 يوم'}],
       'payments': [{'id': 'p1', 'icon': '🏦', 'name': 'الكريمي', 'type': 'بنك', 'account': '3001234567'}], 'geo': [], 'adPackages': [], 'plans': [], 'channels': [], 'addons': [], 'rewardedAds': []}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); ctx = b.new_context(viewport={'width': 400, 'height': 800}, service_workers='block'); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    open('/tmp/e2e46.png', 'wb').write(PNG)
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_selector('.start-card'); pg.wait_for_timeout(500)
    pg.evaluate("""async (cfg) => {
      await UI.loadScript('src/commerce.js'); window.__sent = []; window.__mine = { status: 'new' };
      const R = (j) => ({ r: { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(j)) } });
      Control.api = () => 'https://x.test'; Control.st.did = 'dev-1234567890'; Control.st.aid = 'acct-123456';
      Control.fetchApi = async (path) => path === '/v1/eco/config' ? R(cfg) : path === '/v1/eco/ads' ? R({ items: [] }) : { r: { ok: false, status: 404, json: async () => ({}) } };
      Control.call = async (path, o) => {
        if (path === '/v1/sub/request') { window.__sent.push(o.body); return { ok: true, id: 7, rk: 'rk-abcdefghij' }; }
        if (path === '/v1/sub/ack') { window.__acks = (window.__acks || 0) + 1; return { ok: true }; }
        if (path.startsWith('/v1/sub/mine')) return window.__mine;
        return null;
      };
      window.Community = Object.assign(window.Community || {}, { st: { token: 'T' }, compress: async () => 'data:image/png;base64,iVBORw0KGgo=' + 'A'.repeat(30), call: async () => ({ _s: 404 }) });
      Commerce.redeemRecharge = async (_a, pin) => { window.__redeemed = (window.__redeemed || []).concat(pin); return { ok: true, amount: 2 }; };
      await Commerce.init(); await Commerce.sync(true);
      const h = document.createElement('div'); h.id = 'sub-host'; document.body.appendChild(h); Commerce.renderSubSection(h);
    }""", CFG)
    pg.locator('[data-eco=sel-pm]').first.click(); pg.wait_for_selector('.ctl-contact')
    dlg = pg.locator('.ctl-contact')
    ok('3001234567' in dlg.inner_text() and 'الكريمي' in dlg.inner_text(), 'النافذة تعرض اسم الجهة ورقم حساب المالك')
    ok('باقة التوفير' in dlg.inner_text(), 'قائمة الكرت/الباقة تتضمن باقات الشحن')
    dlg.locator('[data-s=send]').click(); pg.wait_for_timeout(200)
    ok(pg.evaluate('window.__sent.length') == 0, 'لا يُرسل بلا اسم وهاتف وصورة')
    dlg.locator('[name=qty]').fill('3'); dlg.locator('[name=name]').fill('سالم'); dlg.locator('[name=phone]').fill('777123'); dlg.locator('[name=proof]').fill('حوالة 55')
    dlg.locator('[data-s=send]').click(); pg.wait_for_timeout(200)
    ok(pg.evaluate('window.__sent.length') == 0, 'الصورة مطلوبة')
    dlg.locator('[name=img]').set_input_files('/tmp/e2e46.png'); dlg.locator('[data-s=send]').click(); pg.wait_for_timeout(500)
    s = pg.evaluate('window.__sent[0]')
    ok(s and s['kind'] == 'buy' and s['pm'] == 'الكريمي' and s['item'] == 'pkg:cp-2' and s['proof'] == 'حوالة 55' and s['proofimg'].startswith('data:image/') and s['qty'] == 3, 'الطلب يحمل الجهة والخدمة والكمية والملاحظة وصورة التحويل')
    ok(pg.locator('.ctl-contact').count() == 0, 'تُغلق النافذة بعد الإرسال')
    ok(pg.evaluate('(Control.st.rq || []).length') == 1, 'الطلب يُتابَع كطلبات الاشتراك')
    pg.evaluate("window.__mine = { status: 'approved', code: '123456789,223456789,323456789', kind: 'buy', item: 'pkg:cp-2', addon: '' }; window.__sync = Control.syncCodes(); 0"); pg.wait_for_selector('.dialog-overlay'); pg.wait_for_timeout(300)
    ok(pg.evaluate('Commerce.st.vault.length') == 3 and not pg.evaluate('window.__redeemed'), 'الكروت تُحفظ في «مشترياتي» ولا تُشحن تلقائياً (خيار العميل)')
    ok(pg.evaluate('(Control.st.rq || []).length') == 0 and pg.evaluate('window.__acks') == 1, 'يُرسَل إقرار الاستلام ثم يُزال الطلب من المتابعة')
    pg.locator('.dialog-overlay .btn-primary, .dialog-overlay [data-act=ok]').first.click(); pg.wait_for_selector('.eco-vault')
    ok('223456789' in pg.locator('.eco-vault').inner_text(), 'نافذة مشترياتي تعرض أرقام الكروت')
    pg.locator('.eco-vault [data-v=use]').first.click(); pg.wait_for_timeout(300)
    ok(pg.evaluate('window.__redeemed.length') == 1 and pg.evaluate("Commerce.st.vault.filter(v => v.st === 'used').length") == 1, 'زر شحن محفظتي يشحن كرتاً واحداً فقط')
    pg.evaluate('Commerce.st.autoCharge = true; Control.deliverCards("423456789", "pkg:cp-2"); 0'); pg.wait_for_timeout(300)
    ok(pg.evaluate('window.__redeemed.length') == 2, 'مع تفعيل الشحن التلقائي يُشحن مباشرة')
    ok(not errs, 'لا أخطاء صفحة ' + str(errs))
    b.close()
print('النتيجة:', 'نجح' if not bad else 'فشل'); raise SystemExit(bad)
