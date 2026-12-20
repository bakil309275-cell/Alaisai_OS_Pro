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
      const R = (j) => ({ r: { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(j)) } });
      Control.ownerKeyApi = async () => 'k'; window.__owner = true; Control.isOwner = async () => window.__owner; window.__put = [];
      Control.fetchApi = async (path, init) => {
        if (path === '/v1/eco/config') return R(cfg);
        if (path === '/v1/eco/ads') return R({ items: [{ id: 1, business: 'متجر', text: 'عرض', region: 'تعز', views: 3 }] });
        if (path === '/v1/eco/owner/summary') return R({ usersBal: 7.5, creatorsEarn: 12.25, platformProfit: 1.25, devPool: 0, cards: { total: 4, used: 1, unusedValue: 3 }, payouts: { pending: 1, pendingAmt: 6, paidAmt: 0 } });
        if (path === '/v1/eco/owner/cards') return R({ items: [{ ref: 'C-1', pkgname: 'بداية', price: 1, hint: '789', used_by: 0, revoked: 0 }] });
        if (path.startsWith('/v1/eco/owner/payouts')) return R({ items: [{ id: 1, uid: 5, name: 'علي', amt: 6, method: 'جيب', acct: '777', st: 'pending' }] });
        if (path === '/v1/eco/owner/config') { window.__put.push(init); return window.__failCfg ? { r: { ok: false, status: 500, json: async () => ({ error: 'boom' }) } } : R(Object.assign({}, cfg, JSON.parse(init.body))); }
        if (path.startsWith('/v1/eco/owner/search')) return R({ users: [{ id: 5, name: 'علي', ident: 'a@x', bal: 7.5, earn: 12.25 }], cards: [], payouts: [], ledger: [] });
        return { r: { ok: false, status: 404, json: async () => ({}) } };
      };
      window.Community = Object.assign(window.Community || {}, { st: { token: 'T' }, call: async (path) => (path === '/v1/eco/me' ? Object.assign({ _s: 200 }, me) : { _s: 404 }) });
      await Commerce.init(); await Commerce.sync(true);
    }""", [CFG, ME])
    out = pg.evaluate("""async () => {
      const r = {}; const h = (id) => { let d = document.getElementById(id); if (!d) { d = document.createElement('div'); d.id = id; document.body.appendChild(d); } return d; };
      Commerce.renderSubSection(h('t1')); r.sub = h('t1').textContent;
      Commerce.renderAdsView(h('t2')); r.ads = h('t2').innerText;
      Commerce.renderFeedExtras(h('t3')); r.feed = h('t3').innerText;
      r.tabs = {}; Commerce.st.ownerSub = 'cards-gen'; Commerce._showCards = false; await Commerce.renderOwnerDashboard(h('t5')); r.cardsHidden = h('t5').innerText;
      Commerce._showCards = true; Commerce._fresh = [{ pin: '123456789', ref: 'C-9', pkgName: 'بداية', price: 1, size: '', duration: '' }]; Commerce.st.sheetCols = 3;
      for (const k of ['cards-gen', 'gifts', 'store', 'ads', 'money']) { Commerce.st.ownerSub = k; await Commerce.renderOwnerDashboard(h('t4')); r.tabs[k] = h('t4').innerText; }
      Commerce.st.ownerSub = 'money'; await Commerce.renderOwnerDashboard(h('t4'));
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
    ok('••••••789' in out['tabs']['cards-gen'], 'الكروت المخزنة تظهر مقنّعة عند فتح القائمة')
    ok('عرض قائمة الكروت' in out['cardsHidden'] and '••••••789' not in out['cardsHidden'], 'قائمة الكروت مخفية خلف زر')
    ok('دفتر' in out['tabs']['store'] and 'باقة اشتراك' in out['tabs']['store'] and 'قناة مدفوعة' in out['tabs']['store'] and 'باقة ترويج' in out['tabs']['store'] and 'VIP' in out['tabs']['store'], 'تبويب المتجر والاشتراكات: إضافات + باقات + قنوات + ترويج في مكان واحد')
    ok('الكل' in out['tabs']['ads'] and 'إعلانات المكافآت' in out['tabs']['ads'], 'الإعلانات والاستهداف الجغرافي في تبويب واحد')
    ok('جيب' in out['tabs']['money'] or 'وسائل الدفع' in out['tabs']['money'], 'وسائل الدفع ضمن تبويب الدفع والسحب')
    sub = pg.evaluate("""async () => { Control.ch = { addons: { 'الخدمات الزراعية': { sub: true }, 'العقارات': { sub: true, plans: [{ id: 'm', label: 'شهر', days: 30, price: '400' }] } }, plans: [{ id: 'week', label: 'أسبوع', days: 7, price: '100' }] }; const d = document.createElement('div'); d.innerHTML = Control.priceCard(null, true); return { strips: d.querySelectorAll('.ctl-strip').length, txt: d.innerText, btn: d.querySelectorAll('[data-c=subreq]').length, one: Control.plansFor('العقارات').length, glob: Control.plansFor('الخدمات الزراعية')[0].price }; }""")
    ok(sub['strips'] == 2 and sub['btn'] == 2 and '400' in sub['txt'] and '100' in sub['txt'] and sub['glob'] == '100', 'أسعار الاشتراك أشرطة لكل إضافة بأسعارها (الخاصة أو العامة)')
    pr = pg.evaluate("""async () => { Commerce._fresh = Array.from({length: 30}, (_, i) => ({ pin: String(100000000 + i), ref: 'C-' + i, pkgName: 'ب', price: 1, size: '', duration: '' })); Commerce.st.sheetCols = 3; window.__printed = null; Viewer.hostPrint = async (html) => { window.__printed = html; return true; };
      Commerce.openA4Preview(); const ov = document.querySelector('.eco-a4-dlg'); await new Promise((r) => setTimeout(r, 400));
      const d3 = ov.querySelector('iframe').srcdoc; const pages3 = (d3.match(/<section class="pg">/g) || []).length, cards3 = (d3.match(/class="c"/g) || []).length;
      const sel = ov.querySelector('#eco-a4-cols'); sel.value = '4'; sel.dispatchEvent(new Event('change')); const d4 = ov.querySelector('iframe').srcdoc;
      ov.querySelector('[data-a4=print]').click(); await new Promise((r) => setTimeout(r, 200));
      return { pages3, cards3, c3: d3.includes('repeat(3,1fr)'), c4: d4.includes('repeat(4,1fr)'), pages4: (d4.match(/<section class="pg">/g) || []).length, printed: !!window.__printed && window.__printed.includes('@page{size:A4'), note: ov.querySelector('#eco-a4-n').textContent }; }""")
    ok(pr['pages3'] == 2 and pr['cards3'] == 30 and pr['c3'], 'معاينة A4: 3 رصات → ورقتان (24 + 6) لـ30 كرتاً')
    ok(pr['c4'] and pr['pages4'] == 1 and pr['printed'] and '1' in pr['note'], 'تبديل إلى 4 رصات = ورقة واحدة، وزر الطباعة يرسل مستند A4 للطابعة')
    fail = pg.evaluate("""async () => { window.__failCfg = true; const before = Commerce.st.giftsCatalog.length; Commerce.saveGift(null, { icon: '🚀', name: 'جديدة', price: 2 }); const okv = await Commerce._afterCfg(); return { ok: okv, before, after: Commerce.st.giftsCatalog.length, method: window.__put.at(-1).method }; }""")
    ok(fail['ok'] is False and fail['after'] == fail['before'] and fail['method'] == 'POST', 'فشل الحفظ على الخادم: لا يُقال تم، وتعود القائمة لحالتها، والطلب POST')
    pg.evaluate("() => { window.__failCfg = false; window.__owner = false; }")
    gate = pg.evaluate("async () => { const d = document.createElement('div'); await Commerce.renderOwnerDashboard(d); return d.innerText; }")
    ok('للمالك فقط' in gate and 'العمولة' not in gate, 'لوحة المالك لا تُعرض لغير المالك')
    ok(not errs, 'لا أخطاء صفحة: ' + '; '.join(errs))
    b.close()
raise SystemExit(1 if bad else 0)
