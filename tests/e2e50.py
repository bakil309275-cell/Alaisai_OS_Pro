# الحماية والثقة: تبويب المالك، حدود التحويل، التوثيق، النسخة الاحتياطية
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); pg = b.new_context(viewport={'width': 400, 'height': 900}, service_workers='block').new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_selector('.start-card'); pg.wait_for_timeout(500)
    pg.evaluate("""async () => {
      await UI.loadScript('src/commerce.js'); window.__calls = []; window.__dl = [];
      Admin.download = (n, t) => window.__dl.push([n, t]);
      Commerce._owner = async (path, m, body) => { window.__calls.push([path, m || 'GET', body || null]);
        if (path.startsWith('/audit')) return { ok: true, alerts: 1, items: [{ id: 1, ts: Date.now(), kind: 'alert', who: 'تحويل كبير', detail: 'من 5 إلى 6 · 100$' }, { id: 2, ts: Date.now(), kind: 'owner', who: 'حفظ الإعدادات', detail: 'PUT /config' }] };
        if (path === '/backups') return { ok: true, items: [{ id: 3, ts: Date.now(), kind: 'cron', size: 20480 }] };
        if (path === '/backups/3') return { ok: true, ts: Date.now(), wallets: [] };
        if (path === '/export') return { ok: true, wallets: [{ uid: 1 }], ledger: [] };
        if (path === '/agents') return { ok: true, items: [{ id: 9, name: 'بقالة', phone: '7', st: 'active', vf: 0, lv: ['اليمن'] }], levels: ['الدولة'] };
        return { ok: true, items: [] }; };
      Commerce.st.isOwner = true; Commerce.st.xferMax = 100; Commerce.st.xferDaily = 200;
      Commerce.pushCfg = () => { window.__cfg = { xferMax: Commerce.st.xferMax, xferDaily: Commerce.st.xferDaily }; }; Commerce._afterCfg = async () => {};
      await Commerce._syncOwner(); 0;
    }""")
    ok(pg.evaluate('Commerce.st.ownerAlerts') == 1 and pg.evaluate('Commerce.st.ownerAudit.length') == 2, 'جلب سجل التدقيق والتنبيهات للمالك')
    h = pg.evaluate("() => { const d = document.createElement('div'); d.id = 'sh'; document.body.appendChild(d); d.innerHTML = Commerce._renderSecTab(Commerce.st); return d.innerText; }")
    ok('حدود التحويل' in h and 'تنبيه نشاط' in h, 'تبويب الحماية يعرض الحدود وعدّاد التنبيهات')
    pg.evaluate("Commerce.st.showAudit = true; document.getElementById('sh').innerHTML = Commerce._renderSecTab(Commerce.st); 0")
    ok('تحويل كبير' in pg.locator('#sh').inner_text() and pg.locator('#sh .eco-alert').count() == 1, 'السجل يعرض التنبيه ممیّزاً')
    h2 = pg.evaluate("Commerce._renderAgentsTab(Commerce.st)")
    ok('data-eco="agent-vf"' in h2 and 'توثيق' in h2, 'زر توثيق الوكيل في تبويب الوكلاء')
    ok('نسخ الخادم اليومية' in pg.locator('#sh').inner_text() and pg.locator('#sh [data-eco=bak-get]').count() == 1 and pg.locator('#sh [data-eco=bak-now]').count() == 1, 'قائمة نسخ الخادم مع تنزيل وحفظ الآن')
    ok(pg.evaluate("window.__calls.some(c => c[0].startsWith('/audit'))"), 'طُلب /audit')
    b.close()
print('النتيجة:', 'نجح' if not bad else 'فشل'); raise SystemExit(bad)
