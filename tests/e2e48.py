# الوكلاء: دليل متدرج، طلب اعتماد، وعروض الكميات في نافذة الشراء
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); pg = b.new_context(viewport={'width': 400, 'height': 800}, service_workers='block').new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_selector('.start-card'); pg.wait_for_timeout(500)
    pg.evaluate("""async () => {
      await UI.loadScript('src/commerce.js'); window.__applied = [];
      Commerce.st.agentLevels = ['الدولة', 'المحافظة']; Commerce.st.bulkRules = [{ id: 'b', min: 10, free: 2 }]; Commerce.st.paymentMethods = [{ id: 'p1', icon: '🏦', name: 'الكريمي', type: 'بنك', account: '300' }]; Commerce.st.cardPackages = [{ id: 'cp-2', name: 'باقة', price: 2 }];
      Commerce._public = async (path) => path === '/agents' ? { levels: ['الدولة', 'المحافظة'], items: [
        { id: 1, name: 'بقالة النور', phone: '777111', note: 'شارع جمال', lv: ['اليمن', 'تعز'], w: 4321 },
        { id: 2, name: 'مكتب السلام', phone: '777222', note: '', lv: ['اليمن', 'عدن'] },
        { id: 3, name: 'متجر الأمل', phone: '555333', note: '', lv: ['السعودية', 'جدة'] }] } : null;
      Commerce._user = async (path, m, body) => { if (path === '/agent/mine') return { ok: true, agent: null }; if (path === '/agent/apply') { window.__applied.push(body); return { ok: true }; } return { ok: false, status: 404, error: 'x' }; };
      Commerce.openAgents(); 0;
    }""")
    pg.wait_for_selector('.eco-agents .eco-vrow')
    t = pg.locator('.eco-agents')
    ok(t.locator('.eco-vrow').count() == 3 and 'اليمن (2)' in t.inner_text() and 'السعودية (1)' in t.inner_text(), 'الدليل يعرض كل الوكلاء ومستوى الدولة بأعداده')
    t.locator('[data-g=pick][data-v="اليمن"]').click()
    ok(t.locator('.eco-vrow').count() == 2 and 'تعز (1)' in t.inner_text(), 'اختيار الدولة يضيّق إلى محافظاتها')
    t.locator('[data-g=pick][data-v="تعز"]').click()
    ok(t.locator('.eco-vrow').count() == 1 and 'بقالة النور' in t.inner_text() and t.locator('a[href^="tel:"]').count() == 1, 'اختيار المحافظة يعرض الوكيل مع زر اتصال')
    t.locator('[data-g=up][data-i="0"]').click(); t.locator('#eco-ag-q').fill('جدة')
    ok(t.locator('.eco-vrow').count() == 1 and 'متجر الأمل' in t.inner_text(), 'البحث النصي يعمل مع التصفية')
    t.locator('[data-g=apply]').click(); pg.wait_for_selector('.dialog [name=name]')
    d = pg.locator('.dialog')
    d.locator('[name=name]').fill('بقالة س'); d.locator('[name=phone]').fill('777000111'); d.locator('[name=l0]').fill('اليمن'); d.locator('[name=l1]').fill('إب')
    d.locator('button[type=submit]').click(); pg.wait_for_timeout(400)
    a = pg.evaluate('window.__applied[0]')
    ok(a and a['name'] == 'بقالة س' and a['lv'] == ['اليمن', 'إب'], 'طلب «كن وكيلاً» يرسل الاسم والهاتف والعنوان بمستويات المالك')
    ok(pg.evaluate('Commerce.bulkFree(9)') == 0 and pg.evaluate('Commerce.bulkFree(10)') == 2 and pg.evaluate('Commerce.bulkFree(50)') == 2, 'قاعدة المجاني بالكمية')
    pg.evaluate('Commerce.st.signedIn = true; Commerce.st.walletId = 77; Commerce.openAgents(); 0'); pg.wait_for_selector('.eco-agents .eco-vrow')
    t = pg.locator('.eco-agents')
    ok('محفظة #4321' in t.inner_text() and t.locator('[data-g=xfer]').count() == 1, 'الوكيل يعرض رقم محفظته وزر «حوّل له»')
    t.locator('[data-g=xfer]').click(); pg.wait_for_selector('#xf-to')
    ok(pg.locator('#xf-to').input_value() == '4321' and '#77' in pg.locator('.dialog').inner_text(), 'نافذة التحويل تُملأ برقم محفظة الوكيل وتعرض رقم محفظتي')
    pg.locator('[data-t=x]').click()
    pg.evaluate("Commerce.st.signedIn = true; Commerce.st.walletId = 55; const h = document.createElement('div'); h.id = 'wh'; document.body.appendChild(h); Commerce.renderSubSection(h); 0")
    ok('#55' in pg.locator('#wh').inner_text() and pg.locator('#wh [data-eco=wid-copy]').count() == 1, 'بطاقة المحفظة تعرض رقم المحفظة مع نسخ ومشاركة')
    ok(not errs, 'لا أخطاء صفحة ' + str(errs))
    b.close()
print('النتيجة:', 'نجح' if not bad else 'فشل'); raise SystemExit(bad)
