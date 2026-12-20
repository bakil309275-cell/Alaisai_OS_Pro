# المرحلة د: صفحتا الخصوصية وحذف الحساب، وبطاقة أجهزة الاختبار، والروابط
import os
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); ctx = b.new_context(viewport={'width': 400, 'height': 800}, service_workers='block'); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/privacy.html'); t = pg.inner_text('main')
    for k, m in [('لا يجمع أي بيانات تلقائياً', 'عبارة عدم الجمع التلقائي'), ('Firebase Cloud Messaging', 'FCM مذكور'), ('Cloudflare', 'Cloudflare مذكور'), ('المحفظة والنقاط', 'قسم المحفظة'), ('حذف الحساب والاحتفاظ بالبيانات', 'قسم الحذف والاحتفاظ'), ('تواصل', 'قسم التواصل')]:
        ok(k in t, m)
    ok('PBKDF2' not in t and 'مجزّأة (hashed)' in t, 'لا ذكر لتفاصيل PBKDF2 في السياسة')
    ok(pg.locator('a[href="delete-account.html"]').count() >= 1, 'رابط حذف الحساب في السياسة')
    pg.goto('http://localhost:8765/delete-account.html'); t = pg.inner_text('main')
    ok('حذف الحساب' in t and 'ماذا يُحذف' in t and 'ماذا قد يبقى' in t and 'Issues' in t, 'صفحة حذف الحساب كاملة')
    ok('canonical' in pg.content() and 'delete-account.html' in pg.content(), 'canonical صحيح')
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_selector('.start-card'); pg.wait_for_timeout(400)
    h = pg.evaluate("""async () => { await UI.loadScript("src/commerce.js"); const s = {}; const html = Commerce._renderSecTab({ xferMax: '100', xferDaily: '200', ownerTd: { count: 3 } }); return { td: html.includes('أجهزة الاختبار') && html.includes('data-eco="td-this"') && html.includes('td-oneshot') && html.includes('td-clear') && html.includes('<b>3</b>') }; }""")
    ok(h['td'], 'بطاقة أجهزة الاختبار وأزرارها في تبويب الحماية')
    ok('أجهزة الاختبار' in pg.evaluate("fetch('src/ui.js').then(r=>r.text())"), 'البطاقة ضمن الأقسام المطويّة')
    ok(pg.evaluate("navigator.webdriver") is True, 'المتصفح الآلي يُعرَّف (يُوسَم تلقائياً كاختبار)')
    sw = open(os.path.dirname(os.path.abspath(__file__)) + '/../sw.js', encoding='utf8').read(); ok('delete-account.html' in sw, 'صفحة الحذف في تخزين العمل دون اتصال')
    ok(not [e for e in errs if 'main.js:326' not in e], 'لا أخطاء صفحة ' + str(errs[:2]))
    b.close()
print('FAIL' if bad else 'OK'); raise SystemExit(1 if bad else 0)
