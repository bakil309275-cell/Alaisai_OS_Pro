# إدارة الأعمال: التقرير المالي (مقبوض/متبقٍ/مصروفات/صافي) مع المشاركة والطباعة
import json, os
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); pg = b.new_context(viewport={'width': 420, 'height': 900}, service_workers='block').new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    R = os.path.dirname(os.path.abspath(__file__)) + '/../tools/sectors/'; pkg = json.load(open(R + 'out/إدارة الأعمال.alaisai-addon.json'))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_selector('.start-card'); pg.wait_for_timeout(500)
    pg.evaluate("""p=>{const a=Addons.validatePackage(p);Addons.put({name:p.id,files:a.files||p.files},'local');Addons.install(p.id)}""", pkg)
    pg.locator('.app-card', has_text='إدارة').first.click(); pg.wait_for_timeout(1800)
    fr = [f for f in pg.frames if f != pg.main_frame][0]
    r = fr.evaluate("""() => {
      DB.profile.cur = 'ر.ي';
      DB.bookings.push({ id: 'a1', name: 'عميل', agreed: 1000, status: 'جديد', payments: [{ amount: 400 }] }, { id: 'a2', name: 'ملغي', agreed: 500, status: 'ملغي', payments: [{ amount: 100 }] });
      (DB.lists.purchases = DB.lists.purchases || []).push({ id: 'p1', what: 'خامات', amount: 300, paid: 100 }, { id: 'p2', what: 'إيجار', amount: 200 });
      const d = finData(); return { d, html: finHtml(), text: finText() };
    }""")
    d = r['d']
    ok(d['n'] == 1 and d['agreed'] == 1000 and d['paid'] == 400 and d['rest'] == 600, 'الأعمال الملغاة لا تدخل في الإيراد والمتبقي')
    ok(d['spent'] == 500 and d['spentPaid'] == 300 and d['owedOut'] == 200, 'المصروفات: المبلغ والمدفوع والمتبقي للموردين (غير المحدد يُعدّ مدفوعاً)')
    ok(d['net'] == 100 and d['expected'] == 500, 'صافي النقد والربح المتوقع')
    ok('finShare' in r['html'] and 'finPrint' in r['html'] and 'ر.ي' in r['text'], 'التقرير فيه مشاركة وطباعة والعملة')
    errs = [e for e in errs if 'serviceWorker' not in e]
    ok(not errs, 'لا أخطاء صفحة ' + str(errs))
    b.close()
print('النتيجة:', 'نجح' if not bad else 'فشل'); raise SystemExit(bad)
