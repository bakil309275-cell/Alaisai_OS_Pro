# عطل D1 العابر (ردّ 500) في طلب قراءة: يُعاد تلقائياً ويُجرَّب الرابط التالي؛ والكتابة لا تتكرر
import sys, json
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context().new_page()
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("typeof Control!=='undefined'", timeout=60000)
    r = pg.evaluate(r"""async () => {
      const orig = window.fetch, out = {};
      const mk = (plan, tag) => { const calls = []; window.fetch = (u, o) => { if (!/^https:\/\/[ab]\.test/.test(String(u)) || String(u).indexOf(tag) < 0) return orig(u, o); calls.push((o && o.method || 'GET') + ' ' + u); const s = plan.shift(); return Promise.resolve(new Response(JSON.stringify({ ok: s === 200 }), { status: s })); }; return calls; };
      // رابط واحد: 500 ثم 200 → نجاح بمحاولتين
      Control.bases = () => ['https://a.test'];
      let calls = mk([500, 200], 't1'); let x = await Control.fetchApi('/v1/posts?t1', {}, 3000); out.single = { status: x && x.r.status, n: calls.length };
      // رابطان: الأول 500 فيُجرَّب الثاني فوراً
      Control.bases = () => ['https://a.test', 'https://b.test'];
      calls = mk([500, 200], 't2'); x = await Control.fetchApi('/v1/posts?t2', {}, 3000); out.two = { status: x && x.r.status, base: x && x.base, n: calls.length };
      // كتابة: 500 لا تتكرر
      Control.bases = () => ['https://a.test'];
      calls = mk([500, 200], 't3'); x = await Control.fetchApi('/v1/posts?t3', { method: 'POST', body: '{}' }, 3000); out.post = { status: x && x.r.status, n: calls.length };
      // 500 مستمر على قراءة: محاولتان فقط ثم يُعاد الردّ
      calls = mk([500, 500, 500], 't4'); x = await Control.fetchApi('/v1/posts?t4', {}, 3000); out.always = { status: x && x.r.status, n: calls.length };
      window.fetch = orig; return out;
    }""")
    ok(r['single']['status'] == 200 and r['single']['n'] == 2, 'قراءة برابط واحد: 500 ثم نجاح ' + json.dumps(r['single']))
    ok(r['two']['status'] == 200 and r['two']['base'] == 'https://b.test', 'رابطان: يُجرَّب الثاني بعد 500 ' + json.dumps(r['two']))
    ok(r['post']['status'] == 500 and r['post']['n'] == 1, 'الكتابة لا تتكرر بعد 500 ' + json.dumps(r['post']))
    ok(r['always']['status'] == 500 and r['always']['n'] == 2, '500 مستمر: محاولتان فقط ' + json.dumps(r['always']))
    b.close()
sys.exit(1 if bad else 0)
