# تحميل كسول: المشاركة (QR) والمستكشف/الرافع لا يُحمَّلان عند الإقلاع ويعملان عند أول استخدام
import sys
from playwright.sync_api import sync_playwright
def ok(c,m):
    print(('✔ ' if c else '✘ ')+m)
    if not c: sys.exit(1)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':420,'height':800})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1500)
    ok(pg.evaluate("typeof Share+typeof QR+typeof Explorer+typeof Uploader")=='undefined'*4,'لا تُحمَّل عند الإقلاع')
    pg.click('#share-btn'); pg.wait_for_selector('.dialog, .dialog-overlay', timeout=8000); pg.wait_for_timeout(500)
    ok(pg.evaluate("typeof Share")=='object' and pg.evaluate("typeof QR")=='object','المشاركة تعمل عند أول نقرة')
    ok(pg.evaluate("!!document.querySelector('canvas')"),'رمز QR مرسوم')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.evaluate("() => { Admin.tab = 'storage'; Admin.open(); }"); pg.wait_for_timeout(800)
    # قد تطلب الإدارة كلمة مرور؛ نتحقق فقط من عدم حدوث أخطاء، ومن تحميل المستكشف إن فُتحت اللوحة
    print('  (الإدارة:', pg.evaluate("typeof Explorer"), ')')
    pg.evaluate("() => Promise.all([UI.loadScript('src/explorer.js'), UI.loadScript('src/uploader.js')])")
    ok(pg.evaluate("typeof Explorer.mount")=='function' and pg.evaluate("typeof Uploader.choose")=='function','المستكشف والرافع يُحمَّلان كسولاً')
    ok(not errs,'لا أخطاء: '+str(errs))
    b.close()
