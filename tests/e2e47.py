# التحقق من الطلبات: ردّ واضح، زر «جارٍ…» أثناء انتظار الخادم، وإشعار الجرس عند القبول
from playwright.sync_api import sync_playwright
bad = 0
def ok(c, m):
    global bad
    print(('✔ ' if c else '✘ ') + m)
    if not c: bad += 1
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); pg = b.new_context(viewport={'width': 400, 'height': 800}, service_workers='block').new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_selector('.start-card'); pg.wait_for_timeout(500)
    r = pg.evaluate("""async () => {
      const o = {}; Control.api = () => 'https://x.test'; Control.st.subs = {}; Control.st.rq = [{ id: 1, rk: 'rk1', addon: 'ز' }];
      window.__toasts = []; const t0 = UI.toast; UI.toast = (m) => { window.__toasts.push(m); };
      window.__ln = []; window.Perms = { ln: () => ({ schedule: async (x) => window.__ln.push(x) }) };
      let st = 'new'; Control.call = async () => { await new Promise((r) => setTimeout(r, 300)); return st === 'fail' ? null : { status: st, code: 'c.d', addon: 'ز', kind: 'sub' }; };
      Control.verifyCode = async () => ({ ok: true });
      // 1) بانتظار المالك
      let r1 = await Control.syncCodes(true); o.pending = r1.pending; o.t1 = window.__toasts.pop();
      // 2) فشل اتصال
      st = 'fail'; let r2 = await Control.syncCodes(true); o.failed = r2.failed; o.t2 = window.__toasts.pop();
      // 3) قبول: تنبيه + جرس
      st = 'approved'; let r3 = await Control.syncCodes(true); o.done = r3.done; o.bell = window.__ln.length; o.left = Control.st.rq.length; o.sub = Control.st.subs['ز'];
      // 3b) الطلب حُذف عند المالك (404): لا يبقى يفشل للأبد
      Control.st.rq = [{ id: 9, rk: 'rk9', addon: 'ز' }]; Control.call = async () => ({ gone: true }); let r4 = await Control.syncCodes(true); o.gone = r4.gone; o.left2 = Control.st.rq.length; o.t3 = window.__toasts.pop();
      // 4) زر busy
      const bt = document.createElement('button'); bt.textContent = 'تحقق'; document.body.appendChild(bt);
      const pr = UI.busy(bt, 'جارٍ…', () => new Promise((r) => setTimeout(r, 200))); o.during = bt.textContent + '|' + bt.disabled; await pr; o.after = bt.textContent + '|' + bt.disabled;
      return o;
    }""")
    ok(r['pending'] == 1 and 'بانتظار رد المالك' in r['t1'], 'طلب لم يُردّ عليه: رسالة «بانتظار رد المالك»')
    ok(r['failed'] == 1 and 'تعذّر' in r['t2'], 'فشل الاتصال يُبلَّغ به صراحة')
    ok(r['done'] == 1 and r['left'] == 0 and r['sub'] == 'c.d', 'القبول يفعّل الاشتراك ويُزال الطلب')
    ok(r['gone'] == 1 and r['left2'] == 0 and 'أُنجز' in r['t3'], 'طلب محذوف عند المالك يُنهى بدل أن يفشل التحقق دائماً')
    ok(r['bell'] == 1, 'يصل إشعار الجرس مع القبول')
    ok(r['during'].startswith('⏳') and r['during'].endswith('true') and r['after'] == 'تحقق|false', 'الزر يعرض «جارٍ…» ثم يعود')
    ok(not errs, 'لا أخطاء صفحة ' + str(errs))
    b.close()
print('النتيجة:', 'نجح' if not bad else 'فشل'); raise SystemExit(bad)
