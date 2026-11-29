# المساعد دون إنترنت + رجوع الهاتف: python3 tests/e2e21.py (الموقع على 8765)
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; fails=[]
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox'])); ctx=br.new_context(viewport={'width':390,'height':800},service_workers='block'); page=ctx.new_page()
    page.goto(BASE); page.wait_for_selector('#claude-btn'); page.wait_for_timeout(600)
    page.click('#claude-btn'); page.wait_for_selector('.cl-win'); check('المساعد يفتح', True)
    # الرجوع يغلق المساعد أولاً
    page.evaluate("history.back()"); page.wait_for_timeout(600)
    check('الرجوع يغلق نافذة المساعد', page.locator('.cl-win').count()==0)
    check('لا يظهر سؤال الخروج بعد إغلاق المساعد', page.locator('.dialog-overlay').count()==0)
    page.evaluate("history.back()"); page.wait_for_timeout(600)
    check('الرجوع الثاني من سطح المكتب يسأل عن الخروج', page.locator('.dialog-overlay').count()==1)
    page.keyboard.press('Escape'); page.wait_for_timeout(300)
    # دون إنترنت: النافذة تفتح مع تنبيه، والإرسال يخبر بالسبب
    ctx.set_offline(True); page.evaluate("window.dispatchEvent(new Event('offline'))")
    page.click('#claude-btn'); page.wait_for_selector('.cl-win')
    check('تنبيه عدم الاتصال ظاهر', page.locator('.cl-off').is_visible())
    page.fill('.cl-in','كيف أنشئ حساباً؟'); page.click('.cl-send'); page.wait_for_timeout(300)
    t=page.inner_text('.cl-body'); check('رسالة واضحة عند الإرسال دون اتصال', 'لا يوجد اتصال' in t, t[-120:])
    ctx.set_offline(False); page.evaluate("window.dispatchEvent(new Event('online'))"); page.wait_for_timeout(200)
    check('التنبيه يختفي عند عودة الاتصال', not page.locator('.cl-off').is_visible())
    br.close()
print('fails=%d'%len(fails)); sys.exit(1 if fails else 0)
