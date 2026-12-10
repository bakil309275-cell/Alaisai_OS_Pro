# اختيار اللغة: عربي ↔ إنجليزي، الاتجاه، الحفظ، استرجاع العربية
import sys
from playwright.sync_api import sync_playwright
U='http://localhost:8765/index.html'
def ok(c,m):
    print(('✔ ' if c else '✘ ')+m)
    if not c: sys.exit(1)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':420,'height':800})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U); pg.wait_for_timeout(1200)
    ok(pg.evaluate("document.documentElement.dir")=='rtl','البداية rtl')
    pg.evaluate("document.getElementById('lang-btn').hidden=false"); pg.click('#lang-btn'); pg.wait_for_timeout(300)
    pg.select_option('select','en'); pg.click('.dialog-overlay button:has-text("حفظ")'); pg.wait_for_timeout(800)
    ok(pg.evaluate("document.documentElement.lang")=='en' and pg.evaluate("document.documentElement.dir")=='ltr','en + ltr')
    ok(pg.get_attribute('#store-btn','title')=='Add-on store','عنوان الزر مترجم')
    ok('Welcome' in pg.inner_text('body'),'نص ثابت مترجم')
    pg.screenshot(path='/tmp/i18n_en.png')
    pg.reload(); pg.wait_for_timeout(1200)
    ok(pg.evaluate("document.documentElement.lang")=='en','اللغة محفوظة بعد التحديث')
    ok(pg.get_attribute('#store-btn','title')=='Add-on store','ترجمة بعد التحديث')
    pg.evaluate("I18n.set('ar')"); pg.wait_for_timeout(500)
    ok(pg.get_attribute('#store-btn','title')=='متجر الإضافات','استرجاع العربية')
    ok(pg.evaluate("document.documentElement.dir")=='rtl','rtl بعد الرجوع')
    ok(not errs,'لا أخطاء: '+str(errs))
    b.close()
