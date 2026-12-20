# إدارة الأعمال المتقدمة: حقول مخصّصة، قوالب النشاط، كشوف الموردين والتسديد، التقرير الشهري، الفاتورة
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
    # حقول مخصّصة تظهر في النماذج والعرض والنسخة الاحتياطية
    r = fr.evaluate("""() => {
      DB.opts[cfKey(lcfg('items'))] = [{ n: 'xplate', l: 'رقم اللوحة', t: 'text' }, { n: 'xw', l: 'الضمان', t: 'number' }]; applyCF();
      const l = lcfg('items'); const names = l.fields.map((f) => f.l);
      (DB.lists.items = DB.lists.items || []).push({ id: 'i1', name: 'فحص', xplate: 'ب-123', xw: 12 });
      return { names, v: fval(l.fields.find((f) => f.n === 'xplate'), DB.lists.items[0]), txt: recText(l, DB.lists.items[0]), bk: JSON.stringify({ opts: DB.opts }) };
    }""")
    ok('رقم اللوحة' in r['names'] and 'الضمان' in r['names'], 'الحقول المخصّصة تُضاف إلى حقول السجل')
    ok(r['v'] == 'ب-123' and 'رقم اللوحة: ب-123' in r['txt'], 'قيمتها تظهر في العرض ونص المشاركة')
    ok('xplate' in r['bk'], 'تُحفظ ضمن opts (النسخ الاحتياطية)')
    # قالب النشاط
    t = fr.evaluate("""() => { const T = CFG.templates['ورشة']; Object.entries(T).forEach(([k, a]) => { DB.opts[k] = a.slice(); }); const f = lcfg('items').fields.find((x) => x.n === 'cat'); return optValues(Object.assign({ key: 'items.cat' }, f)); }""")
    ok('قطعة غيار' in t and 'أخرى' in t and 'منتج' not in t, 'قالب الورشة يستبدل التصنيفات')
    ok(fr.evaluate("Object.keys(CFG.templates).length") >= 6, 'ستة قوالب للأنشطة على الأقل')
    # كشوف الموردين
    s = fr.evaluate("""() => {
      DB.profile.cur = 'ر.ي'; DB.lists.purchases = [{ id: 'p1', what: 'خامات', supplier: 'مورد أ', amount: 300, paid: 100, day: '2026-12-01' }, { id: 'p2', what: 'قطع', supplier: 'مورد أ', amount: 200, paid: 0, day: '2026-12-05' }, { id: 'p3', what: 'إيجار', supplier: 'مورد ب', amount: 100, day: '2026-12-02' }, { id: 'p4', what: 'بلا مورد', amount: 50 }];
      const L = supList(); return { n: L.length, a: L[0], names: L.map((x) => x.name), txt: supText(L[0]) };
    }""")
    ok(s['n'] == 2 and s['a']['name'] == 'مورد أ' and s['a']['amount'] == 500 and s['a']['rest'] == 400, 'مجموع كل مورّد والمتبقي له (بنود بلا مورد لا تدخل)')
    ok('المتبقي له' in s['txt'] and 'خامات' in s['txt'], 'نص كشف المورّد للمشاركة')
    fr.evaluate("supPay('مورد أ'); 0"); fr.wait_for_timeout(300)
    fr.fill('.sheet form [name=amount]', '250'); fr.locator('.sheet form button[type=submit], .sheet form .pri').first.click(); fr.wait_for_timeout(500)
    q = fr.evaluate("supList().find((x) => x.name === 'مورد أ')")
    ok(q['paid'] == 350 and q['rest'] == 150, 'التسديد يُوزَّع على الأقدم أولاً (' + str(q['paid']) + '/' + str(q['rest']) + ')')
    ok(fr.evaluate("DB.lists.purchases.find((x) => x.id === 'p1').paid") == '300', 'البند الأقدم سُدِّد كاملاً أولاً')
    fr.evaluate("closeSheet(true); suppliers(); 0"); fr.wait_for_timeout(200); fr.locator('.sheet [data-i]').first.click(); fr.wait_for_timeout(300)
    ok('كشف: مورد أ' in fr.locator('.sheet').inner_text() and 'الإجمالي' in fr.locator('.sheet').inner_text(), 'نافذة كشف المورّد تعرض الجدول والإجمالي')
    fr.evaluate("closeSheet(true); 0")
    # التقرير الشهري والرسم
    m = fr.evaluate("""() => { const mo = today().slice(0, 7); DB.bookings.push({ id: 'b9', name: 'ع', agreed: 900, status: 'جديد', payments: [{ amount: 700, date: mo + '-01' }] }); DB.lists.purchases.push({ id: 'p9', what: 'x', amount: 200, paid: 200, day: mo + '-02' }); const M = finMonths(6); const cur = M[M.length - 1]; return { n: M.length, inc: cur.inc, exp: cur.exp, svg: chartHtml().includes('<svg') && chartHtml().includes('<rect'), mm: monthMatrix().length }; }""")
    ok(m['n'] == 6 and m['inc'] == 700 and m['exp'] >= 200, 'أرقام الشهر الحالي: مقبوض ومصروف')
    ok(m['svg'] and m['mm'] == 13, 'رسم الأشهر وجدول 12 شهراً')
    # الفاتورة
    iv = fr.evaluate("""() => { const b = DB.bookings.find((x) => x.id === 'b9'); DB.bookings.push({ id: 'b8', name: 'آخر', agreed: 10, status: 'جديد', payments: [] }); const a = invNo(b), c = invNo(b); return { a, c, other: invNo(DB.bookings.find((x) => x.id === 'b8')) }; }""")
    ok(iv['a'] == iv['c'] and iv['a'].startswith('INV-') and iv['other'] != iv['a'], 'رقم الفاتورة ثابت لكل سجل ومتسلسل')
    fr.evaluate("window.__p = null; printHTML = (h) => { window.__p = h; }; printInvoice(DB.bookings.find((x) => x.id === 'b9')); 0")
    h = fr.evaluate("window.__p")
    ok(h and 'فاتورة INV-' in h and 'المتبقي' in h and 'class="lh"' in h, 'الفاتورة تحوي الترويسة (الشعار) والإجمالي والمتبقي')
    # الواجهة: أزرار التخصيص والتقرير
    fr.evaluate("S.tab = 'me'; render(); 0")
    htm = fr.evaluate("document.querySelector('#view').innerHTML")
    ok('data-act="cfManage"' in htm and 'data-act="listsManage"' in htm and 'data-act="tplApply"' in htm and 'data-act="suppliers"' in htm and 'class="mchart"' in htm, 'ملفي: التخصيص والقوالب وكشوف الموردين والرسم الشهري')
    errs = [e for e in errs if 'serviceWorker' not in e]
    ok(not errs, 'لا أخطاء صفحة ' + str(errs))
    b.close()
print('النتيجة:', 'نجح' if not bad else 'فشل'); raise SystemExit(bad)
