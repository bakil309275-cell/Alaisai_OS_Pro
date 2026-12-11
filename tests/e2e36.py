# عامل الخدمة: زيارة privacy.html ثم انقطاع الاتصال لا يجعل privacy.html هي «التطبيق» عند فتح الجذر
import sys
from playwright.sync_api import sync_playwright
def ok(c,m):
    print(('✔ ' if c else '✘ ')+m)
    if not c: sys.exit(1)
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(); pg=c.new_page()
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("navigator.serviceWorker.ready.then(()=>true)",timeout=60000); pg.wait_for_timeout(1500)
    pg.reload(); pg.wait_for_timeout(1200)
    pg.goto('http://localhost:8765/privacy.html'); pg.wait_for_timeout(800)
    c.set_offline(True)
    pg.goto('http://localhost:8765/index.html?off=1'); pg.wait_for_timeout(1500)
    ok(pg.evaluate("!!document.getElementById('theme-toggle')"),'بعد زيارة privacy.html: الجذر دون اتصال يعرض التطبيق')
    c.set_offline(False)
    pg.goto('http://localhost:8765/nonexistent-page-xyz.html'); pg.wait_for_timeout(500)  # 404 لا يلوّث الكاش
    c.set_offline(True)
    pg.goto('http://localhost:8765/index.html?off=1'); pg.wait_for_timeout(1500)
    ok(pg.evaluate("!!document.getElementById('theme-toggle')"),'بعد صفحة 404: الجذر دون اتصال يعرض التطبيق')
    pg.goto('http://localhost:8765/privacy.html?off=1'); pg.wait_for_timeout(800)
    ok(not pg.evaluate("!!document.getElementById('theme-toggle')"),'privacy.html تبقى صفحتها دون اتصال')
    b.close()
