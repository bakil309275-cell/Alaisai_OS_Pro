# العيسائي كلاود: ربط المصدر بمفتاح، رفض المفتاح الخاطئ، نسخة «مرآة» مشفّرة ثم استعادتها
import sys, subprocess, time
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
srv = subprocess.Popen(['node', 'tests/acloud_mock.mjs', '8791']); time.sleep(1)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(service_workers='block').new_page()
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("typeof Cloud!=='undefined' && typeof Store!=='undefined'", timeout=60000)
    pg.evaluate("Cloud.init()")
    base = 'http://localhost:8791/api'
    # davOk يقبل localhost؛ نضيف المصدر مباشرة كما يفعل الحوار ثم نتحقق من المزوّد
    r = pg.evaluate("""async (base) => {
      const s = await Cloud.addSource({ type: 'acloud', name: 'ك', url: base }, { key: 'alc_testkey123456' });
      const out = {}; out.empty = (await Cloud.list(s.id)).length;
      const blob = new Blob(['hello'], { type: 'application/json' });
      const pr = await Cloud.put('.alaisai-primary.json.enc', blob, { src: s.id }); out.ref = pr.ref;
      out.list = (await Cloud.list(s.id)).map((f) => f.name);
      out.txt = await (await Cloud.getBlob(s.id, pr.ref)).text();
      out.q = await Cloud.quotaOf(s.id);
      await Cloud.del(s.id, pr.ref); out.after = (await Cloud.list(s.id)).length;
      Cloud.sec[s.id] = { key: 'alc_wrong0000000' }; try { await Cloud.list(s.id); out.err = ''; } catch (e) { out.err = e.message; }
      Cloud.sec[s.id] = { key: 'alc_testkey123456' }; out.id = s.id; return out;
    }""", base)
    ok(r['empty'] == 0 and r['ref'] == '.alaisai-primary.json.enc' and r['list'] == [r['ref']] and r['txt'] == 'hello', 'رفع/سرد/تنزيل: ' + str(r))
    ok(r['q'] and r['q']['total'] == 104857600, 'الحصة')
    ok(r['after'] == 0, 'حذف')
    ok('غير صالح' in r['err'], 'رفض المفتاح الخاطئ: ' + r['err'])
    # مرآة مشفّرة ثم استعادة
    m = pg.evaluate("""async (id) => {
      await Store.set('probe', { v: 42 });
      Mirror = window.Mirror || (await UI.loadScript('src/mirror.js'), window.Mirror);
      localStorage.setItem('alaisai_prim', JSON.stringify({ src: id, mode: 'primary', enc: true, dirty: 1 }));
      Mirror.cfg = JSON.parse(localStorage.getItem('alaisai_prim')); Mirror._pw = 'secret123';
      const okp = await Mirror.push(true);
      const files = await Cloud.list(id); const raw = await (await Cloud.getBlob(id, files[0].ref)).text();
      const back = await Mirror.fetchRemote(id, true, 'secret123'); let wrong = ''; try { await Mirror.fetchRemote(id, true, 'bad'); } catch (e) { wrong = e.message; }
      return { okp, names: files.map((f) => f.name), plain: raw.includes('probe'), hasData: !!(back && back.p && back.p.data), wrong };
    }""", r['id'])
    ok(m['okp'] and m['names'] == ['.alaisai-primary.json.enc'] and not m['plain'] and m['hasData'] and 'خاطئة' in m['wrong'], 'مرآة مشفّرة واستعادة: ' + str(m))
    b.close()
srv.terminate()
sys.exit(1 if bad else 0)
