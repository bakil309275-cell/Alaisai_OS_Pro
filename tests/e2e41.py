# رسالة «أخبار» من الـService Worker تفتح مركز التحكم فقط إن كان أصلها أصل التطبيق
import sys
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context().new_page()
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("typeof Control!=='undefined' && !!navigator.serviceWorker", timeout=60000); pg.wait_for_timeout(1500)
    r = pg.evaluate("""() => { let n = 0; Control.open = () => { n++; };
      const fire = (origin) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { alaisai: 'news' }, origin }));
      fire('https://evil.example'); const foreign = n; fire(location.origin); return { foreign, same: n }; }""")
    ok(r['foreign'] == 0, 'أصل غريب: لا يُفتح مركز التحكم')
    ok(r['same'] == 1, 'أصل التطبيق: يُفتح')
    b.close()
sys.exit(1 if bad else 0)
