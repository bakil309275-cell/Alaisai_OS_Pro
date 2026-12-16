# واجهة المنظومة المالية: كل الأقسام ترسم بلا أخطاء وتعرض بيانات الخادم لا أرقاماً وهمية
import json
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
CFG = {'commissionPct': 25, 'addonCommissionPct': 20, 'minPayout': 5,
       'gifts': [{'id': 'g-1', 'icon': '🌹', 'name': 'وردة', 'price': 0.5}], 'packages': [{'id': 'cp-1', 'name': 'بداية', 'price': 1, 'size': '100 نقطة', 'duration': '30 يوم'}],
       'payments': [], 'geo': [{'id': 'geo-1', 'name': 'الكل', 'type': 'عام', 'note': ''}], 'adPackages': [{'id': 'ap-1', 'name': 'أسبوع', 'price': 5, 'desc': ''}],
       'plans': [{'id': 'sub-vip', 'name': 'VIP', 'price': 3, 'badge': '', 'tone': 'warn', 'features': ['ميزة']}], 'channels': [], 'addons': [{'id': 'a1', 'name': 'دفتر', 'price': 4, 'desc': 'د', 'dev': 0}], 'rewardedAds': []}
ME = {'uid': 5, 'bal': 7.5, 'earn': 12.25, 'ledger': [{'id': 1, 'ts': 1, 'kind': 'gift_in', 'bal': 0, 'earn': 3.75, 'meta': 'هدية <b>x</b>'}], 'payouts': [{'id': 1, 'amt': 6, 'method': 'جيب', 'acct': '1', 'st': 'pending', 'note': '', 'ts': 1}], 'inventory': [], 'owned': []}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); pg = b.new_context(viewport={'width': 400, 'height': 800}, service_workers='block').new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)) if 'Service worker' not in str(e) else None)
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_selector('.start-card'); pg.wait_for_timeout(500)
    pg.evaluate("""async ([cfg, me]) => {
      await UI.loadScript('src/commerce.js');
      const R = (j) => ({ r: { ok: true, status: 200, json: async () => j } });
      Control.ownerKeyApi = async () => 'k';
      Control.fetchApi = async (path) => {
        if (path === '/v1/eco/config') return R(cfg);
        if (path === '/v1/eco/ads') return R({ items: [{ id: 1, business: 'متجر', text: 'عرض', region: 'تعز', views: 3 }] });
        if (path === '/v1/eco/owner/summary') return R({ usersBal: 7.5, creatorsEarn: 12.25, platformProfit: 1.25, devPool: 0, cards: { total: 4, used: 1, unusedValue: 3 }, payouts: { pending: 1, pendingAmt: 6, paidAmt: 0 } });
        if (path === '/v1/eco/owner/cards') return R({ items: [{ ref: 'C-1', pkgname: 'بداية', price: 1, hint: '789', used_by: 0, revoked: 0 }] });
        if (path.startsWith('/v1/eco/owner/payouts')) return R({ items: [{ id: 1, uid: 5, name: 'علي', amt: 6, method: 'جيب', acct: '777', st: 'pending' }] });
        if (path.startsWith('/v1/eco/owner/search')) return R({ users: [{ id: 5, name: 'علي', ident: 'a@x', bal: 7.5, earn: 12.25 }], cards: [], payouts: [], ledger: [] });
        return { r: { ok: false, status: 404, json: async () => ({}) } };
      };
      window.Community = Object.assign(window.Community || {}, { st: { token: 'T' }, call: async (path) => (path === '/v1/eco/me' ? Object.assign({ _s: 200 }, me) : { _s: 404 }) });
      await Commerce.init(); await Commerce.sync(true);
    }""", [CFG, ME])
    out = pg.evaluate("""async () => {
      const r = {}; const h = (id) => { let d = document.getElementById(id); if (!d) { d = document.createElement('div'); d.id = id; document.body.appendChild(d); } return d; };
      Commerce.renderSubSection(h('t1')); r.sub = h('t1').innerText;
      Commerce.renderAdsView(h('t2')); r.ads = h('t2').innerText;
      Commerce.renderFeedExtras(h('t3')); r.feed = h('t3').innerText;
      r.tabs = {};
      for (const k of ['cards-gen', 'geo', 'gifts', 'payments', 'addons', 'reward-ads', 'money']) { Commerce.st.ownerSub = k; Commerce.renderOwnerDashboard(h('t4')); r.tabs[k] = h('t4').innerText; }
      Commerce.st.ownerSub = 'money'; Commerce.renderOwnerDashboard(h('t4'));
      h('t4').querySelector('#eco-search-inp').value = 'علي'; h('t4').querySelector('[data-eco=owner-search]').click(); await new Promise((x) => setTimeout(x, 300));
      r.search = h('t4').querySelector('#eco-search-res').innerText;
      return r;
    }""")
    ok('7.50$' in out['sub'] and '12.25$' in out['sub'], 'المحفظة والمستحقات من الخادم')
    ok('15.00$' not in out['sub'] and '142.50' not in json.dumps(out['tabs']), 'لا أرقام تجريبية قديمة')
    ok('طلب سحب' in out['sub'] and 'قيد المراجعة' in out['sub'], 'قسم سحب المستحقات وحالة الطلبات')
    ok('هدية <b>x</b>' in out['sub'], 'نص الحركة يظهر كنص لا كوسم')
    ok('متجر' in out['ads'] and 'أسبوع' in out['ads'], 'الحملات الفعلية وباقات الترويج')
    ok('دفتر' in out['feed'], 'متجر الإضافات في الموجز')
    ok('بحث المالك' in out['tabs']['money'] and 'علي' in out['tabs']['money'] and '1.25$' in out['tabs']['money'], 'تبويب المالك المالي: ملخص وطلبات سحب وبحث')
    ok('علي' in out['search'] and '#5' in out['search'], 'نتيجة بحث المالك')
    ok('••••••789' in out['tabs']['cards-gen'], 'الكروت المخزنة تظهر مقنّعة')
    ok('دفتر' in out['tabs']['addons'], 'إدارة إضافات المتجر')
    ok(not errs, 'لا أخطاء صفحة: ' + '; '.join(errs))
    b.close()
raise SystemExit(1 if bad else 0)
