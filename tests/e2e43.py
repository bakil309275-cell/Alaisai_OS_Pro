# الطباعة والمشاركة من داخل الإضافات المعزولة تمرّان عبر جسر النظام
import sys, json
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
DOC = "<!doctype html><body><button id=p onclick=\"Alaisai.print('<p id=zz>مرحبا</p>','عنوان').then(()=>document.title='printed',e=>document.title='perr:'+e)\">p</button><button id=s onclick=\"Alaisai.share({text:'نص تجريبي',title:'ع'}).then(()=>document.title='shared',e=>document.title='serr:'+e)\">s</button></body>"
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(service_workers='block').new_page()
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("typeof Store!=='undefined' && typeof UI!=='undefined'", timeout=60000)
    pg.evaluate("UI.loadScript('src/apps.js')"); pg.wait_for_function("!!window.Viewer", timeout=20000)
    r = pg.evaluate("""async (doc) => {
      window.__shared = null; window.__printed = null;
      Object.defineProperty(navigator, 'share', { value: async (d) => { window.__shared = d; }, configurable: true });
      const host = document.createElement('div'); document.body.appendChild(host);
      const V = window.Viewer || (await import('./src/apps.js'), window.Viewer);
      const orig = HTMLIFrameElement.prototype.appendChild;
      const f = V.runDoc(host, { title: 't', doc: doc.replace('<body>', '<body><script>' + V.preamble({}) + '<' + '/script>'), ns: 'tst' });
      await new Promise((r) => f.addEventListener('load', r, { once: true }));
      return !!f;
    }""", DOC)
    pg.wait_for_timeout(300)
    fr = [f for f in pg.frames if f != pg.main_frame][0]
    # راقب إنشاء إطار الطباعة (لا نستدعي الطباعة الحقيقية)
    pg.evaluate("""() => { const o = Element.prototype.appendChild; document.body.appendChild = function (n) { if (n && n.tagName === 'IFRAME' && n.getAttribute('sandbox') === 'allow-same-origin allow-modals') { window.__printed = n; window.__printHtml = n.srcdoc; } return o.call(this, n); }; }""")
    fr.click('#s'); pg.wait_for_timeout(500)
    ok(pg.evaluate("window.__shared && window.__shared.text") == 'نص تجريبي', 'المشاركة وصلت لنظام الإشعار/المشاركة')
    pg.wait_for_timeout(1000)
    fr.click('#p'); pg.wait_for_timeout(1500)
    ok(pg.evaluate("!!window.__printed"), 'أُنشئ إطار الطباعة المعزول')
    ok('id=zz' in (pg.evaluate("window.__printHtml || ''") or ''), 'محتوى الطباعة وصل: ' + str(pg.evaluate("window.__printHtml || ''"))[:60])
    ok(fr.evaluate('document.title') == 'printed', 'الإضافة تلقّت نجاح الطباعة')
    b.close()
sys.exit(1 if bad else 0)
