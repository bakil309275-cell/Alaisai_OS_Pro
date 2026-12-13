# WebDAV: http مرفوض لعناوين الإنترنت العامة (كلمة المرور تُرسل مع كل طلب)، ومقبول للشبكة المحلية؛ https مقبول دائماً
import sys, json
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context().new_page()
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("typeof Cloud!=='undefined' && !!Cloud.davOk", timeout=60000)
    r = pg.evaluate("""() => { const u = ['https://nas.example.com/dav', 'http://nas.example.com/dav', 'http://192.168.1.20:5005/dav', 'http://10.0.0.7/dav', 'http://172.20.1.1/dav', 'http://172.32.1.1/dav', 'http://localhost:8080', 'http://nas.local/dav', 'http://10.0.0.2.evil.com/dav', 'ftp://x.com', 'نص']; return u.map((x) => Cloud.davOk(x)); }""")
    ok(r == [True, False, True, True, True, False, True, True, False, False, False], json.dumps(r))
    b.close()
sys.exit(1 if bad else 0)
