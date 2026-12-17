# سجل العملاء والجداول في إضافات القطاعات (الخدمات الزراعية نموذجاً)
import sys, json, os, subprocess
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
R = 'tools/sectors/'
if not os.path.exists(R + 'out/الخدمات الزراعية.alaisai-addon.json'): subprocess.run([sys.executable, R + 'build.py'], check=True)  # out/ مولَّد وغير مُلتزَم
pkg = json.load(open(R + 'out/الخدمات الزراعية.alaisai-addon.json'))
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); pg = b.new_context(viewport={'width': 400, 'height': 800}, service_workers='block').new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)) if 'Service worker' not in str(e) else None)
    pg.route('**/control/channel.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'format': 'alaisai-channel', 'version': 1, 'seq': 1, 'updated': 1, 'pub': None, 'revoked': [], 'addons': {}, 'items': [], 'plans': []})))  # قناة المالك الحيّة قد تجعل الإضافة بالاشتراك فتُقفل؛ الاختبار يعزل نفسه عنها
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_selector('.start-card'); pg.wait_for_timeout(500)
    pg.evaluate("""p=>{const a=Addons.validatePackage(p);Addons.put({name:p.id,files:a.files||p.files},'local');Addons.install(p.id)}""", pkg)
    pg.locator('.app-card', has_text='الخدمات').first.click(); pg.wait_for_timeout(1500)
    fr = pg.frame_locator('iframe').first
    def add_order(name, phone, ans=None):
        fr.locator('#tabs [data-t=book]').click()
        fr.locator('[data-act=seg]').count()
        fr.locator('[data-act=bseg][data-k=orders]').click()
        fr.locator('[data-act=newBook]').first.click(); fr.locator('#f_name').fill(name); fr.locator('#f_phone').fill(phone); fr.locator('#f_agreed').fill('1000')
        fr.locator('.sheet form button[type=submit]').click(); pg.wait_for_timeout(500)
        if ans == 'ask':
            ok(fr.locator('.menu .mi').count() == 3, 'سؤال: عميلان مطابقان + عميل جديد'); fr.locator('.menu .mi').first.click(); pg.wait_for_timeout(500)
    add_order('خالد', '777111222')
    add_order('خالد', '777111222')                      # نفس الهاتف: نفس العميل
    add_order('خالد', '733999888')                      # اسم مطابق لكن هاتف مختلف: عميل جديد بلا سؤال
    fr.locator('[data-act=bseg][data-k=cust]').click(); pg.wait_for_timeout(300)
    ok(fr.locator('.list .row').count() == 2, 'عميلان: هاتف مطابق يدمج، واسم مطابق بهاتف مختلف لا يدمج (%d)' % fr.locator('.list .row').count())
    fr.locator('[data-act=bseg][data-k=orders]').click(); pg.wait_for_timeout(200)
    add_order('خالد', '', 'ask')                         # اسم مطابق بلا هاتف: يُسأل صراحةً
    fr.locator('[data-act=bseg][data-k=cust]').click(); pg.wait_for_timeout(300)
    rows = fr.locator('.list .row').count()
    ok(rows == 2, 'عدد العملاء بعد الربط بالعميل المختار: %d' % rows)
    fr.locator('.list .row .rb').first.click(); pg.wait_for_timeout(500)
    ok(fr.locator('.sheet [data-bid]').count() >= 1 and fr.locator('.sheet .qa[href^="tel:"]').count() == 1, 'صفحة العميل: طلباته وزر الاتصال')
    fr.locator('.sheet').press('Escape'); pg.wait_for_timeout(300)
    # الجدول
    fr.locator('[data-act=bseg][data-k=orders]').click(); fr.locator('[data-act=view][data-k=table]').click(); pg.wait_for_timeout(300)
    ok(fr.locator('table.dt tbody tr').count() == 4 and fr.locator('table.dt tfoot').count() == 1, 'جدول الطلبات مع إجمالي')
    # الكتالوج: اسم المنتج الطويل يظهر كاملاً
    fr.locator('#tabs [data-t=cat]').click(); fr.locator('[data-act=newRec]').first.click(); fr.locator('#f_name').fill('سماد نيتروجيني عالي الجودة للمحاصيل'); fr.locator('#f_qty').fill('5'); fr.locator('.sheet form button[type=submit]').click(); pg.wait_for_timeout(500)
    w = fr.locator('.list .row .main strong').first.evaluate("e => e.getBoundingClientRect().width")
    ok(w > 120, 'اسم المنتج لا ينهار لحرف واحد (عرض %d)' % w)
    fr.locator('[data-act=view][data-k=table]').click(); pg.wait_for_timeout(300)
    ok(fr.locator('table.dt tbody tr').count() == 1, 'جدول الكتالوج')
    ok(not errs, 'لا أخطاء صفحة: ' + str(errs[:2]))
    b.close()
sys.exit(1 if bad else 0)
