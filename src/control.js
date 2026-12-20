/* مركز التحكم: قناة المالك ← جميع المستخدمين (بلا خادم).
 * المالك ينشر ملفاً ثابتاً control/channel.json (إعلانات، منشورات، سياسة كل إضافة، رمز اشتراك موقَّع)،
 * والتطبيق عند كل مستخدم يجلبه ويطبّقه. التخزين المحلي عند المستخدمين لا يُمسّ أبداً.
 * الأسرار (رمز GitHub، مفتاح توقيع الاشتراكات) تُحفظ مشفّرة بمفتاح الجهاز وخارج النسخ الاحتياطية. */
(function () {
  const E = UI.esc, Sec = window.Sec;
  const CH_URL = 'control/channel.json', CH_MIRRORS = ['https://cdn.jsdelivr.net/gh/bakil309275-cell/Alaisai_OS_Pro@main/control/channel.json', 'https://raw.githubusercontent.com/bakil309275-cell/Alaisai_OS_Pro/main/control/channel.json'], K_CH = 'channel', K_CTRL = 'ctrl', K_DRAFT = 'chdraft', K_OWN = 'ownerkey', K_TOK = 'ctrlsec', K_APIK = 'ctrlapi', K_PROV = 'provcfg';
  const RX = [['like', '👍', 'أعجبني'], ['love', '❤️', 'أحببته'], ['clap', '👏', 'تصفيق'], ['wow', '😮', 'مدهش'], ['pray', '🙏', 'شكراً']];
  const DAY = 864e5, b64u = (u8) => Sec.b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = (s) => Sec.unb64(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4));
  const b64uText = (s) => new TextDecoder().decode(unb64u(s)), enc = new TextEncoder(), ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };
  const LV = { info: ['ℹ️', 'إعلان'], warn: ['⚠️', 'تنبيه'], urgent: ['🚨', 'عاجل'] };
  const PLANS = [{ id: 'week', label: 'أسبوع', days: 7 }, { id: 'month', label: 'شهر', days: 30 }, { id: 'quarter', label: '3 أشهر', days: 90 }, { id: 'year', label: 'سنة', days: 365 }, { id: 'life', label: 'مدى الحياة', days: 0 }];
  const KIND = { ann: 'إعلان', post: 'منشور' };
  const emptyCh = () => ({ format: 'alaisai-channel', version: 1, seq: 0, updated: 0, contact: { whatsapp: '', telegram: '', email: '', facebook: '', note: '' }, pub: null, revoked: [], retain: { archiveDays: 60, deleteDays: 240 }, addons: {}, items: [], plans: PLANS.map((x) => Object.assign({}, x)), pay: [], channels: [] });
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fmt = (t) => (t ? new Date(t).toLocaleDateString('ar', { dateStyle: 'medium' }) : '—');
  const rid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

  /* منطق التنظيف: يطابق tools/prune-channel.mjs الذي يعمل أسبوعياً في GitHub Actions */
  function prune(ch, now = Date.now()) {
    const r = ch.retain || {}, ad = +r.archiveDays || 60, dd = +r.deleteDays || 240; let del = 0, arch = 0;
    ch.items = (ch.items || []).filter((i) => { const gone = (i.expires && i.expires < now) || now - (i.created || 0) > dd * DAY; if (gone) del++; return !gone; });
    ch.items.forEach((i) => { if (!i.arch && now - (i.created || 0) > ad * DAY) { i.arch = true; delete i.body; arch++; } });
    return { del, arch };
  }

  const Control = {
    ch: null, st: { seen: {}, acct: null, subs: {}, rx: {}, counts: {}, q: [] }, _busy: false,

    // ---------- العميل ----------
    async init() {
      try { this.ch = await Store.get(K_CH); } catch (_) { this.ch = null; }
      try { this.st = Object.assign({ seen: {}, acct: null, subs: {}, rx: {}, counts: {}, q: [] }, await Store.get(K_CTRL)); } catch (_) { /* لا شيء */ }
      if (!this._rqWatch) {
        this._rqWatch = true;
        const poll = () => { if (!document.hidden && (this.st.rq || []).length) this.syncCodes().then(() => { if (window.Community && Community.view === 'mine' && Community.sheet && Community.sheet.isConnected) Community.render(); }); };
        document.addEventListener('visibilitychange', poll); setInterval(poll, 45000);
      }
      if (!this.st.did) { this.st.did = 'd' + Array.from(crypto.getRandomValues(new Uint8Array(16))).map((x) => x.toString(16).padStart(2, '0')).join(''); await this.saveSt(); }
      if (!this.st.aid) { this.st.aid = 'a' + Array.from(crypto.getRandomValues(new Uint8Array(9))).map((x) => x.toString(16).padStart(2, '0')).join(''); await this.saveSt(); }
      this.badge();
      this.ownerWatch(); this.pushWatch();
      this.chp = this.fetch(true);
      setInterval(() => { if (!document.hidden) { this.fetch(); this.hello(); } }, 300000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) this.fetch(); });
    },
    async saveSt() { try { await Store.set(K_CTRL, this.st); } catch (_) { /* لا شيء */ } },
    async fetch(first) {
      try {
        // القناة هي طريق وصول الروابط البديلة؛ إن حُجب الموقع نجرّب مرايا ثابتة (jsDelivr ثم raw) ونسجّل مصدر آخر نجاح للتشخيص
        const t = Date.now(); let j = null;
        for (const [k, u] of [['site', CH_URL + '?t=' + t]].concat(CH_MIRRORS.map((m, i) => ['mirror' + (i + 1), m + '?t=' + t]))) {
          try {
            const ac = new AbortController(), tm = setTimeout(() => ac.abort(), Math.round(7000 * this.slow()));
            let r; try { r = await fetch(u, { cache: 'no-store', signal: ac.signal }); } finally { clearTimeout(tm); }
            if (!r.ok) continue; const x = await r.json();
            if (x && x.format === 'alaisai-channel' && Array.isArray(x.items)) { j = x; this.chSrc = { via: k, at: Date.now() }; break; }
          } catch (_) { /* نجرّب التالي */ }
        }
        if (!j) { this.chSrc = Object.assign({}, this.chSrc, { fail: Date.now() }); return; }
        if (this.ch && (this.ch.seq || 0) > (j.seq || 0)) return; // لا نرجع لنسخة أقدم
        const before = new Set(((this.ch && this.ch.items) || []).map((i) => i.id));
        this.ch = j; await Store.set(K_CH, j); this.badge();
        if (window.Community && Community.sheet && (Community.conn === 'off' || Community.conn === 'err') && this.api()) { Community._ar = 0; Community.load(); }
        if (!first) this.notifyNew(this.visible().filter((i) => !before.has(i.id) && !this.st.seen[i.id]));
        if (first) { this.alertUrgent(); this.probeFastest(); }
        this.hello();
      } catch (_) { /* دون اتصال: نبقى على آخر نسخة محفوظة */ }
    },
    installedAddons() { return (Store.db.registry || []).filter((a) => a.type === 'addon').map((a) => ({ id: a.content, name: a.name })); },
    visible() {
      const now = Date.now(), have = new Set(this.installedAddons().map((a) => a.id)), mine = new Set(Object.values(this.st.subs || {}).map((c) => { try { return JSON.parse(b64uText(String(c).split('.')[0])).i; } catch (_) { return null; } }));
      return ((this.ch && this.ch.items) || []).filter((i) => {
        if (i.expires && i.expires < now) return false;
        const a = String(i.aud || 'all');
        if (a === 'all') return true;
        if (a.indexOf('addon:') === 0) return have.has(a.slice(6));
        if (a.indexOf('sub:') === 0) return mine.has(a.slice(4));
        return false;
      }).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.created || 0) - (a.created || 0));
    },
    unread() { return this.visible().filter((i) => !this.st.seen[i.id]).length; },
    badge() {
      const b = document.getElementById('news-btn'); if (!b) return;
      const n = this.unread(), any = this.visible().length;
      b.hidden = !any; b.querySelector('[data-n]').textContent = n ? String(n) : ''; b.querySelector('[data-n]').hidden = !n;
      b.setAttribute('aria-label', 'الإعلانات والمنشورات' + (n ? ' (' + n + ' جديد)' : ''));
    },
    async alertUrgent() {
      const u = this.visible().find((i) => i.level === 'urgent' && !this.st.seen[i.id]); if (!u) return;
      this.st.seen[u.id] = 1; await this.saveSt(); this.badge();
      UI.dialog({ title: '🚨 ' + u.title, message: u.body || '', okText: 'حسناً', hideCancel: true });
    },
    open() { OS.openSystem('الإعلانات والمنشورات', (vp) => this.news(vp)); },
    news(vp, again) {
      const items = this.visible(), c = (this.ch && this.ch.contact) || {};
      vp.innerHTML = '<div class="sys-pad ctl"><div class="ctl-bar"><button class="btn" data-a="contact">💬 تواصل مع المالك</button><button class="btn" data-a="notify">' + (this.st.notify ? '🔔 التنبيهات مفعّلة' : '🔕 فعّل تنبيهات الإعلانات') + '</button></div>' +
        (items.length ? items.map((i) => `<article class="ctl-card lv-${E(i.level || 'info')}${this.st.seen[i.id] ? '' : ' new'}"><header><span>${(LV[i.level] || LV.info)[0]}</span><strong>${E(i.title)}</strong>${i.pin ? '<span class="badge">مثبّت</span>' : ''}<small>${fmt(i.created)}</small></header>` +
          (i.body ? `<p>${E(i.body)}</p>` : (i.arch ? '<p class="muted">منشور مؤرشف: بقي عنوانه فقط.</p>' : '')) +
          `${this.rxBar(i)}<footer>${i.link ? `<a class="btn btn-sm" href="${E(i.link)}" target="_blank" rel="noopener noreferrer">فتح الرابط</a>` : ''}<button class="btn btn-sm" data-a="share" data-id="${E(i.id)}">مشاركة</button><button class="btn btn-sm" data-a="report" data-id="${E(i.id)}">🚩 بلاغ</button></footer></article>`).join('') : '<p class="muted">لا توجد إعلانات حالياً.</p>') +
        (c.note ? `<p class="muted">${E(c.note)}</p>` : '') + (this.st.users || this.st.online ? `<p class="muted sm ctl-users">👥 ${this.st.users || 0} مستخدم مسجّل${this.st.online ? ' • 🟢 ' + this.st.online + ' متصل الآن' : ''}</p>` : '') + '</div>';
      vp.onclick = (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'contact') return this.contact({ kind: 'inq' });
        if (b.dataset.a === 'notify') return this.toggleNotify().then(() => this.news(vp, true));
        if (b.dataset.a === 'react') { this.react(b.dataset.id, b.dataset.k).then(() => { const it = items.find((x) => x.id === b.dataset.id); if (it) b.closest('.ctl-rx').outerHTML = this.rxBar(it); }); return; }
        if (b.dataset.a === 'share') { const i = items.find((x) => x.id === b.dataset.id); if (i) this.share(i.title + (i.body ? '\n\n' + i.body : '') + (i.link ? '\n' + i.link : '')); }
        if (b.dataset.a === 'report') { const i = items.find((x) => x.id === b.dataset.id); this.reportDialog({ cat: 'بلاغ محتوى', postTitle: i ? i.title : '' }); }
      };
      items.forEach((i) => { this.st.seen[i.id] = 1; }); this.saveSt(); this.badge();
      if (!again) this.loadCounts(items.map((i) => i.id)).then((ok) => { if (ok && vp.isConnected) this.news(vp, true); });
    },
    /** تنبيهات الإعلانات: إذن الإشعارات + مزامنة دورية في الخلفية (أندرويد للتطبيق المثبّت) أو عند فتح التطبيق */
    async toggleNotify() {
      if (this.st.notify) { this.st.notify = false; await this.saveSt(); try { const reg = await navigator.serviceWorker.ready; if (reg.periodicSync) await reg.periodicSync.unregister('alaisai-channel'); } catch (_) { /* لا شيء */ } return UI.toast('أُوقفت التنبيهات'); }
      if (window.Perms && Perms.ln()) { if (!(await Perms.notif())) return UI.toast('لم يُسمح بالإشعارات: فعّلها من إعدادات التطبيق في أندرويد', 'warn'); this.st.notify = true; await this.saveSt(); return UI.toast('🔔 فُعّلت. ستصلك التنبيهات الجديدة عند فتح التطبيق', 'success'); }
      if (!('Notification' in window)) return UI.toast('هذا المتصفح لا يدعم التنبيهات', 'warn');
      const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (p !== 'granted') return UI.toast('لم يُسمح بالإشعارات من إعدادات المتصفح', 'warn');
      this.st.notify = true; await this.saveSt(); let bg = false;
      try { const reg = await navigator.serviceWorker.ready; if (reg.periodicSync) { await reg.periodicSync.register('alaisai-channel', { minInterval: 12 * 3600 * 1000 }); bg = true; } } catch (_) { /* لا شيء */ }
      UI.toast(bg ? '🔔 فُعّلت. ستصلك الإعلانات الجديدة حتى والتطبيق مغلق (يتأخر الوصول أحياناً بحسب نظام الجوال)' : '🔔 فُعّلت. ستصلك التنبيهات عند فتح التطبيق، وتثبيته على الشاشة الرئيسية يتيح الوصول في الخلفية', 'success');
    },
    async notifyNew(items) {
      if (this.st.notify && document.hidden && window.Perms && Perms.ln()) { try { await Perms.ln().schedule({ notifications: items.slice(0, 3).map((i, k) => ({ id: (Date.now() % 1e8) + k, title: String(i.title).slice(0, 80), body: String(i.body || '').slice(0, 140), schedule: { at: new Date(Date.now() + 800) } })) }); } catch (_) { /* لا شيء */ } return; }
      if (!this.st.notify || !document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
      try { const reg = await navigator.serviceWorker.ready; for (const i of items.slice(0, 3)) await reg.showNotification(String(i.title).slice(0, 80), { body: String(i.body || '').slice(0, 140), tag: 'ch-' + i.id, lang: 'ar', dir: 'rtl', icon: './assets/images/icon-192.png', data: { url: './?news=1' } }); } catch (_) { /* لا شيء */ }
    },
    async share(text) {
      if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text); UI.toast('تم نسخ النص', 'success'); } catch (_) { UI.toast('تعذّر النسخ', 'error'); }
    },

    // ---------- الواجهة الخلفية الاختيارية (إعجابات، عدّاد المستخدمين، صندوق الرسائل) ----------
    /** الروابط الصالحة بالترتيب: آخر رابط نجح، المرايا المحلية، api، الروابط البديلة، ثم البوابة المدمجة (/relay) */
    relayBase() {
      try {
        const m = typeof document !== 'undefined' && document.querySelector && document.querySelector('meta[name="alaisai-relay"]');
        const p = m && m.getAttribute('content');
        if (p && p.startsWith('/') && typeof location !== 'undefined' && /^(https:\/\/[\w.-]+|http:\/\/(localhost|127\.0\.0\.1))(:\d+)?$/.test(location.origin || '')) {
          return (location.origin + p).replace(/\/+$/, '');
        }
      } catch (_) { /* لا شيء */ }
      return '';
    },
    localRelays() {
      try { const a = JSON.parse(localStorage.getItem('alaisai_relays') || '[]'); return Array.isArray(a) ? a.slice(0, 5) : []; } catch (_) { return []; }
    },
    saveLocalRelays(list) {
      try { localStorage.setItem('alaisai_relays', JSON.stringify((list || []).slice(0, 5))); } catch (_) { /* لا شيء */ }
    },
    rememberGood(u) {
      this._good = u || '';
      try { if (u) sessionStorage.setItem('alaisai_good_base', u); else sessionStorage.removeItem('alaisai_good_base'); } catch (_) { /* لا شيء */ }
    },
    bases() {
      const ok = (u) => typeof u === 'string' && /^(https:\/\/[\w.-]+|http:\/\/(localhost|127\.0\.0\.1))(:\d+)?(\/[\w./-]*)?$/.test(u) ? u.replace(/\/+$/, '') : '', c = this.ch || {}, l = [];
      let sg = ''; try { sg = sessionStorage.getItem('alaisai_good_base') || ''; } catch (_) { /* لا شيء */ }
      const rb = this.relayBase();
      [this._good, sg, c.api].concat(Array.isArray(c.apis) ? c.apis.slice(0, 5) : []).concat(rb ? [rb] : []).concat(this.localRelays()).forEach((u) => { u = ok(u); if (u && !l.includes(u)) l.push(u); });
      return l;
    },
    api() { return this.bases()[0] || ''; },
    async probeFastest() {
      const list = this.bases().slice(0, 4);
      if (list.length <= 1 || this._probing) return;
      this._probing = true;
      try {
        const win = await new Promise((resolve) => {
          let done = false, left = list.length;
          const acs = list.map(() => new AbortController());
          const fin = (base, idx) => {
            if (done) return;
            done = true;
            acs.forEach((a, k) => { if (k !== idx) a.abort(); });
            resolve(base);
          };
          list.forEach((base, idx) => {
            const tm = setTimeout(() => acs[idx].abort(), Math.round(4500 * this.slow()));
            fetch(base + '/v1/health', { cache: 'no-store', signal: acs[idx].signal })
              .then((r) => {
                clearTimeout(tm);
                const ct = (r.headers && r.headers.get('content-type')) || '';
                if (r.ok && ct.includes('application/json')) fin(base, idx);
                else if (--left === 0 && !done) resolve('');
              })
              .catch(() => {
                clearTimeout(tm);
                if (--left === 0 && !done) resolve('');
              });
          });
        });
        if (win) {
          this.rememberGood(win);
          this.netSet(true);
        }
      } finally { this._probing = false; }
    },
    /** معامل بطء الشبكة: يمدّد المهل على الشبكات الضعيفة (2G/3G أو وضع توفير البيانات) فلا تُقطع الطلبات قبل أوانها */
    slow() { const c = typeof navigator !== 'undefined' && navigator.connection; if (!c) return 1; const t = c.effectiveType; return t === 'slow-2g' || t === '2g' ? 2.5 : t === '3g' ? 1.6 : 1; },
    /** طلب مع تجاوز تلقائي للرابط التالي عند فشل الشبكة (حجب النطاق أو انقطاعه). يعيد {r, base} أو null.
     *  طلبات القراءة (GET) تُسابَق: إن تأخر الرابط الأول 2.5 ثانية يبدأ التالي بالتوازي ويفوز الأسرع؛ وتُعاد عند فشل عابر.
     *  طلبات الكتابة تُجرَّب بالتتابع فقط كي لا تتكرر. */
    async fetchApi(path, init, ms, only) {
      const list = only ? [only] : this.bases(); init = init || {}; const big = !!init.big; if (big) { init = Object.assign({}, init); delete init.big; } // big: تنزيل كبير، لا مسابقة بين الروابط كي لا يتنافسا على عرض النطاق الضعيف
      const idem = ['GET', 'HEAD'].includes(String(init.method || 'GET').toUpperCase()), tmo = Math.round((ms || 8000) * this.slow());
      const one = async (base, ac) => { const t = setTimeout(() => ac.abort(), tmo); try { return { r: await fetch(base + path, Object.assign({}, init, { signal: ac.signal, cache: 'no-store' })), base }; } finally { clearTimeout(t); } };
      const round = async () => {
      let res = null;
      if (idem && list.length > 1 && !big) {
        res = await new Promise((resolve) => {
          let done = false, fails = 0, fallback = null; const acs = list.map(() => new AbortController()), began = new Set(), timers = [];
          const fin = (v, w) => { if (done) return; done = true; timers.forEach(clearTimeout); acs.forEach((a, k) => { if (k !== w) a.abort(); }); resolve(v); };
          const go = (i) => {
            if (done || i >= list.length || began.has(i)) return;
            began.add(i);
            one(list[i], acs[i]).then((v) => {
              if (v && v.r && v.r.status >= 500 && v.r.status <= 504) { // 500 أيضاً: عطل D1 عابر يستحق المحاولة على الرابط التالي
                fallback = fallback || v; fails++;
                if (fails === list.length) fin(fallback, i); else go(i + 1);
                return;
              }
              fin(v, i);
            }, () => {
              fails++;
              if (fails === list.length) fin(fallback, -1); else go(i + 1);
            });
            timers.push(setTimeout(() => go(i + 1), Math.round(2500 * this.slow())));
          };
          go(0);
        });
      } else {
        for (let k = 0; k < list.length && !res; k++) {
          for (let tr = 0; tr < (idem ? 2 : 1) && !res; tr++) {
            try {
              const cand = await one(list[k], new AbortController());
              if (cand && cand.r && cand.r.status >= 500 && cand.r.status <= 504 && k < list.length - 1) continue;
              if (cand && cand.r && cand.r.status === 500 && idem && tr === 0) { await new Promise((r) => setTimeout(r, 500)); continue; } // قراءة أصابها عطل عابر: محاولة ثانية على الرابط نفسه
              res = cand;
            } catch (e) { if (tr === 0 && idem && !(e && e.name === 'AbortError')) await new Promise((r) => setTimeout(r, 700)); else tr = 9; }
          }
        }
      }
      return res;
      };
      // الشبكات الضعيفة تقطع الاتصال لحظياً: نعيد قراءة (GET) حتى ثلاث جولات بتدرّج، ولا نعيد إن أخذت الجولة وقتاً طويلاً (حجب لا تذبذب)
      const t0 = Date.now(); let res = null;
      for (let att = 0; att < (idem ? 3 : 1) && !res; att++) {
        if (att) { if (Date.now() - t0 > 9000 * this.slow()) break; await new Promise((r) => setTimeout(r, 900 * att)); }
        res = await round();
      }
      if (res) { if (!only && res.r && res.r.status < 500) this.rememberGood(res.base); this.netSet(true); return res; }
      if (!only && list.length) this.netSet(false);
      return null;
    },
    // ---------- الحالة الحقيقية للاتصال (navigator.onLine وحده مضلِّل في وضع الطيران/WebView) ----------
    net: { ok: typeof navigator === 'undefined' ? true : navigator.onLine !== false, fn: [] },
    netOn(fn) { this.net.fn.push(fn); },
    netSet(v) { v = !!v; if (this.net.ok === v) return; this.net.ok = v; this.net.fn.forEach((f) => { try { f(v); } catch (_) { /* لا شيء */ } }); },
    /** فحص فعلي: لا اتصال إن أعلن المتصفح ذلك، وإلا نختبر /v1/health بمهلة قصيرة */
    async netCheck() {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { this.netSet(false); return false; }
      if (!this.api()) { this.netSet(true); return true; }
      const x = await this.fetchApi('/v1/health', {}, 5000);
      const ok = !!(x && x.r.ok); this.netSet(ok); return ok;
    },
    /** تشخيص الاتصال: يختبر كل رابط ويعيد [{base, ok, ms}] ويختار أسرع رابط ناجح */
    async diagnose() {
      const out = [];
      for (const base of this.bases()) { const t0 = Date.now(), x = await this.fetchApi('/v1/health', {}, 5500, base); const ok = !!(x && x.r.ok); out.push({ base, ok, ms: Date.now() - t0 }); }
      const best = out.filter((x) => x.ok).sort((a, b) => a.ms - b.ms)[0];
      if (best) { this.rememberGood(best.base); this.netSet(true); }
      return out;
    },
    async call(path, o = {}) {
      if (!o.base && !this.api()) return null;
      const x = await this.fetchApi(path, { method: o.method || 'GET', headers: Object.assign(o.body ? { 'Content-Type': 'application/json' } : {}, o.key ? { Authorization: 'Bearer ' + o.key } : {}), body: o.body ? JSON.stringify(o.body) : undefined }, 8000, o.base);
      if (x && x.r.status === 404 && o.gone) return { gone: true };
      if (!x || !x.r.ok) return null; try { return await x.r.json(); } catch (_) { return null; }
    },
    async hello() {
      if (!this.api() || this._hl && Date.now() - this._hl < 240000) return; this._hl = Date.now();
      const r = await this.call('/v1/hello', { method: 'POST', body: { did: this.st.did, ver: window.APP_VERSION || '', test: navigator.webdriver ? 1 : 0 } });
      if (r) { this.st.users = r.users; this.st.online = r.online; this.st.devices = r.devices; this.st.active7 = r.active7; this.saveSt(); this.flushQ(); this.syncCodes(); this.syncPendingProviders(); }
    },
    async loadCounts(ids) {
      const r = ids.length ? await this.call('/v1/stats?ids=' + ids.slice(0, 50).map(encodeURIComponent).join(',')) : null;
      if (r && r.counts) { Object.assign(this.st.counts, r.counts); this.st.users = r.users; this.st.online = r.online; this.st.devices = r.devices; this.st.active7 = r.active7; this.saveSt(); }
      return !!r;
    },
    async flushQ() {
      while (this.st.q.length && this.api()) {
        const x = this.st.q[0], r = await this.call('/v1/react', { method: 'POST', body: Object.assign({ did: this.st.did }, x) });
        if (!r) return; this.st.q.shift(); if (r.counts) Object.assign(this.st.counts, r.counts);
      }
      this.saveSt();
    },
    /** تبديل تفاعل على عنصر: فوري محلياً، ثم يُرسل للخلفية إن وُجدت (ويُؤجَّل دون اتصال) */
    async react(id, kind) {
      const mine = this.st.rx[id] || (this.st.rx[id] = []), on = !mine.includes(kind);
      this.st.rx[id] = on ? mine.concat(kind) : mine.filter((k) => k !== kind);
      const c = this.st.counts[id] || (this.st.counts[id] = {}); c[kind] = Math.max(0, (c[kind] || 0) + (on ? 1 : -1));
      if (this.api()) { this.st.q = this.st.q.filter((x) => !(x.item === id && x.kind === kind)).concat({ item: id, kind, on }); await this.saveSt(); this.flushQ(); } else await this.saveSt();
      return on;
    },
    rxBar(i) {
      const c = this.st.counts[i.id] || {}, mine = this.st.rx[i.id] || [];
      return '<div class="ctl-rx" role="group" aria-label="التفاعل">' + RX.map(([k, em, tx]) => `<button class="rx${mine.includes(k) ? ' on' : ''}" data-a="react" data-id="${E(i.id)}" data-k="${k}" aria-pressed="${mine.includes(k)}" title="${tx}">${em}<span>${c[k] || ''}</span></button>`).join('') + '</div>';
    },

    // ---------- سياسة الإضافات ----------
    policy(id) { const a = (this.ch && this.ch.addons) || {}; return a[id] || a['*'] || null; },
    async verifyCode(code, addon) {
      try {
        const pub = this.ch && this.ch.pub; if (!pub) return { ok: false, why: 'الاشتراك غير مفعّل لدى المالك بعد' };
        const [p, s] = String(code || '').trim().split('.'); if (!p || !s) return { ok: false, why: 'الرمز غير صحيح' };
        const key = await crypto.subtle.importKey('jwk', pub, ECDSA, false, ['verify']);
        if (!(await crypto.subtle.verify(SIGN, key, unb64u(s), enc.encode(p)))) return { ok: false, why: 'الرمز غير صحيح' };
        const d = JSON.parse(b64uText(p));
        if (d.a !== '*' && d.a !== addon) return { ok: false, why: 'هذا الرمز لإضافة أخرى' };
        if (d.n && d.n !== this.st.aid) return { ok: false, why: 'هذا الرمز مربوط بحساب آخر ولا يعمل على هذا الجهاز' };
        if (d.e && d.e < Date.now()) return { ok: false, why: 'انتهى اشتراكك. جدّد بطلب اشتراك جديد', expired: true };
        if ((this.ch.revoked || []).includes(d.i)) return { ok: false, why: 'أوقفه المالك' };
        return { ok: true, d };
      } catch (_) { return { ok: false, why: 'الرمز غير صحيح' }; }
    },
    /** يُستدعى قبل فتح أي إضافة؛ يعيد true للسماح */
    async gate(id) {
      const pol = this.policy(id); if (!pol) return true;
      const msg = pol.msg || '';
      if (pol.state === 'off') { await UI.dialog({ title: '⛔ الإضافة موقوفة', message: msg || 'أوقف المالك هذه الإضافة مؤقتاً.', okText: 'حسناً', cancelText: 'تواصل', hideCancel: false }).then((v) => { if (!v) this.contact({ kind: 'inq', addon: id, subject: 'استفسار عن إيقاف إضافة' }); }); return false; }
      if (pol.state === 'warn' && msg) await UI.dialog({ title: '⚠️ تنبيه', message: msg, okText: 'متابعة', hideCancel: true });
      if (pol.account && !this.st.acct) {
        const v = await UI.dialog({ title: 'تسجيل حساب', message: 'هذه الإضافة تتطلب تسجيل اسمك ورقمك للمتابعة. يبقيان على جهازك ويُرسلان للمالك بطلبك فقط.', okText: 'حفظ ومتابعة', fields: [{ id: 'name', label: 'الاسم', required: true, maxlength: 60 }, { id: 'phone', label: 'رقم الهاتف (واتساب)', required: true, maxlength: 25, autocomplete: 'tel' }] });
        if (!v) return false; this.st.acct = { name: v.name.trim(), phone: v.phone.trim(), t: Date.now() }; await this.saveSt();
      }
      if (pol.sub) {
        await this.syncCodes();
        const cur = this.st.subs[id] || this.st.subs['*'];
        if (cur) { const r0 = await this.verifyCode(cur, id); if (r0.ok) return true; if (r0.expired) UI.toast(r0.why, 'warn', 5000); }
        for (;;) {
          const v = await UI.dialog({ title: '🔑 اشتراك مطلوب', message: 'هذه الإضافة تحتاج اشتراكاً. إن كان لديك رمز من المالك فأدخله، وإلا فاضغط «طلب اشتراك». رمزك مربوط بحسابك فلا يعمل عند غيرك.', okText: 'تفعيل', cancelText: 'طلب اشتراك', fields: [{ id: 'code', label: 'رمز الاشتراك', type: 'textarea', rows: 3, mono: true, required: true }] });
          if (!v) { this.subRequest({ addon: id }); return false; }
          const r = await this.verifyCode(v.code, id);
          if (r.ok) { this.st.subs[r.d.a === '*' ? '*' : id] = v.code.trim(); await this.saveSt(); UI.toast('✅ تم التفعيل', 'success'); this.badge(); return true; }
          UI.toast(r.why, 'error');
        }
      }
      return true;
    },

    plans() { const p = (this.ch && this.ch.plans) || []; return p.length ? p : PLANS; },
    /** مدد وأسعار إضافة بعينها إن حدّد لها المالك أسعاراً خاصة، وإلا الأسعار العامة */
    plansFor(addon) { const pol = this.ch && this.ch.addons && this.ch.addons[addon], p = pol && pol.plans; return Array.isArray(p) && p.length ? p : this.plans(); },
    dplansFor(addon) { const pol = this.draft && this.draft.addons && this.draft.addons[addon], p = pol && pol.plans; return Array.isArray(p) && p.length ? p : this.dplans(); },
    /** خطط المالك: المسودة إن وُجدت (قبل النشر) وإلا المنشور */
    dplans() { const p = (this.draft && this.draft.plans) || []; return p.length ? p : this.plans(); },
    /** سطر وصف المدة مع سعرها كما حدّده المالك */
    planText(p) { return p.label + (p.days ? ' (' + p.days + ' يوم)' : ' (دائم)') + (p.price ? ' — ' + p.price : ''); },
    /** أسعار الاشتراك أشرطة: شريط لكل إضافة بالاشتراك (اسمها + مدد وأسعارها)، وشريط «كل الإضافات» للأسعار العامة.
     *  only: إضافة واحدة (داخل نافذة الطلب)؛ withBtn: زر «طلب اشتراك» داخل كل شريط */
    priceCard(only, withBtn) {
      const ads = (this.ch && this.ch.addons) || {}, ids = only ? [only] : Object.keys(ads).filter((k) => k !== '*' && ads[k] && ads[k].sub);
      if (!only && !ids.length) ids.push('*');
      const chip = (p) => `<span class="ctl-chip"><b>${E(p.label)}</b><small>${p.days ? p.days + ' يوم' : 'دائم'}</small><em>${E(p.price)}</em></span>`;
      const strips = ids.map((id) => {
        const pl = this.plansFor(id).filter((p) => p.price); if (!pl.length) return '';
        return `<div class="ctl-card ctl-strip"><header><strong>${E(id === '*' ? 'كل الإضافات' : id)}</strong>${withBtn ? `<button class="btn btn-sm btn-primary" data-c="subreq" data-a="${E(id === '*' ? '' : id)}">📨 اشتراك</button>` : ''}</header><div class="ctl-chips">${pl.map(chip).join('')}</div></div>`;
      }).join('');
      return strips ? '<div class="ctl-prices"><strong>💰 أسعار الاشتراك</strong>' + strips + '<p class="muted sm">الأسعار من مالك المنصة وقد تختلف من إضافة لأخرى.</p></div>' : '';
    },
    /** يجلب رموز الطلبات المقبولة من الخادم ويفعّلها تلقائياً (الرمز مربوط بحساب الجهاز أصلاً) */
    async syncCodes(manual) {
      if (!this.api() || !(this.st.rq || []).length) { if (manual) UI.toast('لا طلبات معلّقة', 'info'); return { pending: 0, done: 0, failed: 0 }; }
      const res = { pending: 0, done: 0, failed: 0 };
      for (const q of this.st.rq.slice()) {
        const r = await this.call('/v1/sub/mine?id=' + q.id + '&rk=' + encodeURIComponent(q.rk), { gone: true });
        if (!r) { res.failed++; continue; }
        if (r.gone) { res.gone = (res.gone || 0) + 1; this.st.rq = this.st.rq.filter((x) => x.id !== q.id); continue; }
        if (!r.status || r.status === 'new') { res.pending++; continue; }
        res.done++;
        if (r.kind === 'buy' && /^pkg:/.test(r.item || '')) {
          if (r.status === 'approved' && r.code) { this.alert('🎟 وصلتك كروت الشحن', 'قبل المالك طلبك'); await this.deliverCards(r.code, r.item); const ack = await this.call('/v1/sub/ack', { method: 'POST', body: { id: q.id, rk: q.rk } }); if (!(ack && ack.ok)) { res.failed++; res.done--; continue; } }
          else if (r.status === 'rejected') this.alert('رُفض طلبك', r.note || 'لم يقبل المالك الطلب', 'warn');
        } else if (r.status === 'approved' && r.code && (await this.verifyCode(r.code, q.addon)).ok) { this.st.subs[q.addon] = r.code; this.alert('✅ فُعّل اشتراكك', q.addon === '*' ? 'كل الإضافات' : q.addon); }
        else if (r.status === 'rejected') this.alert('رُفض طلب اشتراك ' + q.addon, r.note || '', 'warn');
        this.st.rq = this.st.rq.filter((x) => x.id !== q.id);
      }
      await this.saveSt(); this.badge();
      if (manual) UI.toast(res.failed && !res.done && !res.pending && !res.gone ? 'تعذّر الاتصال بالخادم، حاول لاحقاً' : (res.gone ? res.gone + ' طلب أُنجز وحُذف من لدى المالك. ' : '') + (res.done ? 'تم تحديث ' + res.done + ' طلب. ' : '') + (res.pending ? res.pending + ' بانتظار رد المالك.' : '') + (res.failed ? ' تعذّر التحقق من ' + res.failed + '.' : ''), res.failed ? 'warn' : 'success', 5000);
      return res;
    },
    /** المالك: تنبيه صوتي ومنبثق عند ورود تنبيه أمني جديد (تحويل غير معتاد أو محاولة تجاوز الحد) أثناء فتح التطبيق */
    ownerWatch() {
      if (this._ow) return; this._ow = true;
      const tick = async () => {
        if (document.hidden) return;
        try {
          const key = await this.ownerKeyApi(), base = this.api(); if (!key || !base) return;
          const r = await this.call('/v1/eco/owner/audit?kind=alert&limit=5', { base, key }); if (!r || !Array.isArray(r.items)) return;
          const mx = r.items.reduce((m, x) => Math.max(m, x.id), 0), last = this.st.alertSeen;
          if (last === undefined) { this.st.alertSeen = mx; return this.saveSt(); } // أول تشغيل: لا نُغرق المالك بالقديم
          const fresh = r.items.filter((x) => x.id > last); if (!fresh.length) return;
          this.st.alertSeen = mx; await this.saveSt(); this.beep();
          await this.alert('⚠️ تنبيه أمني', fresh[0].who + ' — ' + fresh[0].detail + (fresh.length > 1 ? ' (+' + (fresh.length - 1) + ' أخرى)' : ''), 'warn');
        } catch (_) { /* لا شيء */ }
      };
      setInterval(tick, 60000); document.addEventListener('visibilitychange', tick); setTimeout(tick, 4000);
    },
    /** أندرويد: تسجيل رمز Firebase في الخادم (للمستخدم، وللمالك إن كان مفتاحه محفوظاً) ليصلهم الإشعار والتطبيق مغلق */
    pushWatch() {
      if (this._pw) return; this._pw = true;
      const run = () => { if (!document.hidden) this.pushSync(); };
      window.addEventListener('alaisai-push-token', () => this.pushSync()); document.addEventListener('visibilitychange', run);
      setInterval(run, 120000); setTimeout(() => this.pushSync(), 3500);
    },
    async pushSync() {
      try {
        const P = window.AlaisaiPush, token = P && P.token && P.token(); if (!token || !this.api()) return;
        const ut = (window.Community && Community.st && Community.st.token) || '', own = await this.ownerKeyApi(), sig = [token, ut.slice(-10), own ? 1 : 0].join('|');
        if (this._pushSig === sig) return;
        const body = { token, did: this.st.did };
        if (!(await this.call('/v1/push/register', { method: 'POST', key: ut || undefined, body }))) return;
        if (own && !(await this.call('/v1/push/owner', { method: 'POST', key: own, body }))) return;
        this._pushSig = sig;
      } catch (_) { /* لا شيء */ }
    },
    beep() {
      try { const A = window.AudioContext || window.webkitAudioContext, c = new A(); [660, 880, 660].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.2; o.frequency.value = f; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.17); o.start(t); o.stop(t + 0.18); }); } catch (_) { /* لا شيء */ }
    },
    /** تنبيه داخل التطبيق + إشعار الجرس (إشعار النظام) حتى والتطبيق مفتوح أو في الخلفية */
    async alert(title, body, tone) {
      UI.toast(title + (body ? ': ' + body : ''), tone || 'success', 6000);
      const tag = 'req-' + Date.now();
      if (window.Perms && Perms.ln()) { try { await Perms.ln().schedule({ notifications: [{ id: Date.now() % 1e8, title: String(title).slice(0, 80), body: String(body || '').slice(0, 140), schedule: { at: new Date(Date.now() + 500) } }] }); } catch (_) { /* لا شيء */ } return; }
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(String(title).slice(0, 80), { body: String(body || '').slice(0, 140), tag, lang: 'ar', dir: 'rtl', icon: './assets/images/icon-192.png', data: { url: './' } }); } catch (_) { /* لا شيء */ }
    },
    /** تصل كروت الشحن من المالك: تُحفظ في «مشترياتي» ويخيَّر العميل بين الشحن الآن أو الاحتفاظ بها لنفسه أو لغيره */
    async deliverCards(code, item) {
      const pins = String(code).split(',').map((x) => x.trim()).filter((x) => /^\d{9}$/.test(x)); if (!pins.length || !window.Commerce) return;
      const pk = ((Commerce.st.cardPackages || []).find((p) => 'pkg:' + p.id === item)) || {};
      await Commerce.addToVault(pins, pk.name || 'كرت شحن', pk.price);
      if (Commerce.st.autoCharge) {
        let n = 0; for (const pin of pins) { const rd = await Commerce.redeemRecharge('', pin); if (!rd.ok) break; n++; const v = Commerce.st.vault.find((y) => y.pin === pin); if (v) v.st = 'used'; }
        await Commerce.save(); if (n === pins.length) return UI.toast('✅ شُحنت محفظتك بـ ' + n + ' كرت (حسب إعدادك)', 'success', 6000);
      }
      UI.dialog({ title: '🎟 وصلتك ' + pins.length + ' كرت', message: 'حُفظت في «مشترياتي». يمكنك شحن محفظتك بها الآن، أو الاحتفاظ بها لتهديها لصديق أو تبيعها، فالكرت يعمل في أي جهاز وأي حساب.', okText: 'فتح مشترياتي', cancelText: 'لاحقاً' }).then((go) => { if (go) Commerce.openVault(); });
    },
    /** نافذة جهة الدفع: حساب المالك + اختيار الكرت أو الباقة + ملاحظة + صورة التحويل، ثم الطلب يُتابَع كطلبات الاشتراك */
    buyRequest(pmId) {
      const st = window.Commerce ? Commerce.st : null, pm = st && st.paymentMethods.find((x) => x.id === pmId); if (!pm) return;
      const a = this.st.acct || {}, aid = this.st.aid, pk = (st.cardPackages || []).filter((p) => p.id);
      const plans = this.plansFor('*');
      const root = document.getElementById('dialog-root'), ov = document.createElement('div'); ov.className = 'dialog-overlay';
      const opt = (v, t) => `<option value="${E(v)}">${E(t)}</option>`;
      const pkOpts = pk.length ? '<optgroup label="كروت شحن المحفظة">' + pk.map((p) => opt('pkg:' + p.id, p.name + ' — ' + Number(p.price).toFixed(2) + '$')).join('') + '</optgroup>' : '';
      const subOpts = plans.length ? '<optgroup label="اشتراكات الإضافات">' + plans.map((p) => opt('sub:' + p.id, p.label + (p.price ? ' — ' + p.price : ''))).join('') + '</optgroup>' : '';
      ov.innerHTML = `<form class="dialog ctl-contact" role="dialog" aria-modal="true" aria-label="الدفع عبر ${E(pm.name)}"><h3>${E(pm.icon)} ${E(pm.name)}</h3>
        <div class="notice eco-pay-instr"><strong>حوّل إلى حساب المالك:</strong> <span dir="auto" data-acct>${E(pm.account)}</span> <button type="button" class="btn btn-sm" data-s="copy">📋 نسخ</button></div>
        <label class="lbl" for="buy-item">الكرت أو الباقة أو الخدمة</label>
        <select class="field" id="buy-item" name="what">${pkOpts}${subOpts}</select>
        <div data-qty><label class="lbl" for="buy-qty">الكمية (عدد الكروت)</label><input class="field" id="buy-qty" name="qty" type="number" min="1" max="50" value="1" dir="ltr"><p class="muted sm">تصلك أرقام الكروت في «مشترياتي»: اشحن بها محفظتك أو أهدِها لصديق أو بِعها.</p><p class="eco-pos sm" data-bulk hidden></p><button type="button" class="btn btn-sm" data-s="agents">🏪 أقرب وكيل لي</button></div>
        <label class="lbl">الاسم</label><input class="field" name="name" maxlength="60" value="${E(a.name || '')}">
        <label class="lbl">رقم الهاتف</label><input class="field" name="phone" maxlength="25" dir="ltr" value="${E(a.phone || '')}">
        <label class="lbl">ملاحظة (اختياري)</label><textarea class="field" name="proof" rows="2" maxlength="1000" placeholder="رقم الحوالة أو اسم المرسل…"></textarea>
        <label class="lbl">صورة إشعار التحويل</label><input class="field" type="file" name="img" accept="image/*">
        <p class="muted sm">بعد موافقة المالك يصلك الكرت أو الاشتراك هنا تلقائياً دون أي خطوة منك.</p>
        <div class="dialog-actions"><button type="button" class="btn btn-primary" data-s="send">📨 إرسال للمالك</button><button type="button" class="btn" data-s="x">إغلاق</button></div></form>`;
      root.appendChild(ov); const f = ov.querySelector('form').elements;
      ov.addEventListener('click', (e) => { const bt = e.target.closest('[data-s]'); const job = async () => {
        const b = e.target.closest('[data-s]'); if (!b) return; const s = b.dataset.s; if (s === 'x') return ov.remove();
        if (s === 'agents') return Commerce.openAgents();
        if (s === 'copy') return navigator.clipboard.writeText(pm.account).then(() => UI.toast('تم نسخ الحساب', 'success'), () => UI.toast('تعذّر النسخ', 'error'));
        if (!f.name.value.trim() || !f.phone.value.trim()) return UI.toast('اكتب اسمك ورقم هاتفك', 'warn');
        if (!f.img.files[0]) return UI.toast('أرفق صورة إشعار التحويل', 'warn');
        if (!this.api()) return UI.toast('لا اتصال بخادم المالك', 'error');
        let img = ''; try { img = await (await UI.loadScript('src/community.js'), window.Community).compress(f.img.files[0]); } catch (_) { return UI.toast('تعذّرت معالجة الصورة', 'error'); }
        const item = f.what.value, label = f.what.selectedOptions[0].textContent, isSub = item.startsWith('sub:');
        this.st.acct = Object.assign({}, this.st.acct, { name: f.name.value.trim(), phone: f.phone.value.trim(), t: Date.now() }); await this.saveSt();
        const r = await this.call('/v1/sub/request', { method: 'POST', body: { did: this.st.did, aid, kind: 'buy', pm: pm.name, item, itemname: label, qty: isSub ? 1 : Math.min(50, Math.max(1, Math.floor(+f.qty.value) || 1)), addon: isSub ? '*' : '', plan: isSub ? item.slice(4) : '', name: f.name.value, phone: f.phone.value, proof: f.proof.value, proofimg: img } });
        if (!r || !r.ok) return UI.toast('تعذّر الإرسال (لا اتصال أو تجاوزت الحد)', 'error');
        this.st.rq = (this.st.rq || []).concat({ id: r.id, rk: r.rk, addon: isSub ? '*' : '' }).slice(-10); await this.saveSt();
        UI.toast('✅ وصل طلبك للمالك. سيصلك الكرت أو الاشتراك تلقائياً', 'success', 6000); ov.remove();
      }; return bt && /^(send|direct)$/.test(bt.dataset.s) ? UI.busy(bt, 'جارٍ الإرسال… بانتظار الخادم', job) : job(); });
      const qtyBox = ov.querySelector('[data-qty]'), syncQty = () => { qtyBox.hidden = !f.what.value.startsWith('pkg:'); };
      const bulkEl = ov.querySelector('[data-bulk]'), showBulk = () => {
        const n = Math.min(50, Math.max(1, Math.floor(+f.qty.value) || 1)), fr = window.Commerce ? Commerce.bulkFree(n) : 0, rules = (window.Commerce && Commerce.st.bulkRules) || [];
        bulkEl.hidden = !(fr || rules.length); bulkEl.textContent = fr ? '🎁 تحصل على ' + fr + ' كرت مجاناً مع هذه الكمية (الإجمالي ' + (n + fr) + ')' : 'عروض: ' + rules.map((r) => 'اشترِ ' + r.min + ' واحصل على ' + r.free + ' مجاناً').join('، ');
      };
      f.qty.addEventListener('input', showBulk); showBulk();
      f.what.addEventListener('change', () => { syncQty(); }); syncQty();
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ov.remove(); } });
    },
    /** نافذة طلب الاشتراك: الاسم والهاتف والبريد والخطة وإثبات الدفع (نص/صورة) مع طرق الدفع التي حدّدها المالك */
    subRequest(o = {}) {
      const c = (this.ch && this.ch.contact) || {}, a = this.st.acct || {}, pay = (this.ch && this.ch.pay) || [], aid = this.st.aid;
      const root = document.getElementById('dialog-root'), ov = document.createElement('div'); ov.className = 'dialog-overlay';
      ov.innerHTML = `<form class="dialog ctl-contact" role="dialog" aria-modal="true" aria-label="طلب اشتراك"><h3>🔑 طلب اشتراك${o.addon ? ' — ' + E(o.addon) : ''}</h3>
        ${this.priceCard(o.addon || '*')}${pay.length ? '<div class="ctl-card"><strong>طرق الدفع</strong>' + pay.map((x) => `<p><b>${E(x.name)}:</b> <span dir="ltr">${E(x.details)}</span></p>`).join('') + '</div>' : '<p class="muted sm">لم يحدّد المالك طرق الدفع بعد؛ راسله للاستفسار.</p>'}
        <label class="lbl">الاسم</label><input class="field" name="name" maxlength="60" value="${E(a.name || '')}">
        <label class="lbl">رقم الهاتف</label><input class="field" name="phone" maxlength="25" dir="ltr" value="${E(a.phone || '')}">
        <label class="lbl">البريد (اختياري)</label><input class="field" name="email" maxlength="80" dir="ltr">
        <label class="lbl">الخطة</label><select class="field" name="plan">${this.plansFor(o.addon || '*').map((p) => `<option value="${E(p.id)}">${E(p.label + (p.price ? ' — ' + p.price : ''))}</option>`).join('')}</select>
        <label class="lbl">إثبات الدفع (رقم الحوالة أو ملاحظة)</label><textarea class="field" name="proof" rows="3" maxlength="1000"></textarea>
        <label class="lbl">صورة الإيصال (اختياري)</label><input class="field" type="file" name="img" accept="image/*">
        <p class="muted sm">معرّف حسابك: <code dir="ltr">${E(aid)}</code> (يُرسل مع الطلب ويُربط به الرمز)</p>
        <div class="ctl-send">${this.api() ? '<button type="button" class="btn btn-primary" data-s="direct">📨 إرسال الطلب للمالك</button>' : ''}${c.whatsapp ? '<button type="button" class="btn" data-s="wa">واتساب</button><button type="button" class="btn" data-s="sms">رسالة SMS</button>' : ''}${c.email ? '<button type="button" class="btn" data-s="mail">بريد</button>' : ''}<button type="button" class="btn" data-s="copy">نسخ</button></div>
        <div class="dialog-actions"><button type="button" class="btn" data-s="x">إغلاق</button></div></form>`;
      root.appendChild(ov); const form = ov.querySelector('form'), f = form.elements, digits = (x) => String(x).replace(/[^\d]/g, '');
      const text = () => `🔑 طلب اشتراك — ${o.addon || 'كل الإضافات'}\nالاسم: ${f.name.value}\nالهاتف: ${f.phone.value}\nالبريد: ${f.email.value}\nالخطة: ${(() => { const q = this.plansFor(o.addon || '*').find((p) => p.id === f.plan.value) || {}; return (q.label || '') + (q.price ? ' — ' + q.price : ''); })()}\nمعرّف الحساب: ${aid}\nالإثبات: ${f.proof.value}`;
      form.addEventListener('click', (e) => { const bt = e.target.closest('[data-s]'); const job = async () => {
        const b = e.target.closest('[data-s]'); if (!b) return; const s = b.dataset.s; if (s === 'x') return ov.remove();
        if (!f.name.value.trim() || !f.phone.value.trim()) return UI.toast('اكتب اسمك ورقم هاتفك', 'warn');
        this.st.acct = Object.assign({}, this.st.acct, { name: f.name.value.trim(), phone: f.phone.value.trim(), t: Date.now() }); await this.saveSt();
        if (s === 'direct') {
          let img = ''; if (f.img.files[0]) { try { img = await (await UI.loadScript('src/community.js'), window.Community).compress(f.img.files[0]); } catch (_) { return UI.toast('تعذّرت معالجة الصورة', 'error'); } }
          const r = await this.call('/v1/sub/request', { method: 'POST', body: { did: this.st.did, aid, addon: o.addon || '*', plan: f.plan.value, name: f.name.value, phone: f.phone.value, email: f.email.value, proof: f.proof.value, proofimg: img } });
          if (!r || !r.ok) return UI.toast('تعذّر الإرسال (لا اتصال أو تجاوزت الحد). جرّب واتساب أو بريد', 'error');
          this.st.rq = (this.st.rq || []).concat({ id: r.id, rk: r.rk, addon: o.addon || '*' }).slice(-10); await this.saveSt();
          UI.toast('✅ وصل طلبك. سيُفعَّل تلقائياً عند موافقة المالك', 'success', 5000); return ov.remove();
        }
        if (s === 'wa') return window.open('https://wa.me/' + digits(c.whatsapp) + '?text=' + encodeURIComponent(text()), '_blank', 'noopener');
        if (s === 'sms') return window.open('sms:+' + digits(c.whatsapp) + '?body=' + encodeURIComponent(text()), '_self');
        if (s === 'mail') return window.open('mailto:' + encodeURIComponent(c.email) + '?subject=' + encodeURIComponent('طلب اشتراك') + '&body=' + encodeURIComponent(text()), '_self');
        try { await navigator.clipboard.writeText(text()); UI.toast('تم النسخ', 'success'); } catch (_) { UI.toast('تعذّر النسخ', 'error'); }
      }; return bt && /^(send|direct)$/.test(bt.dataset.s) ? UI.busy(bt, 'جارٍ الإرسال… بانتظار الخادم', job) : job(); });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ov.remove(); } });
    },
    // ---------- نافذة التواصل (طلب/استفسار/إرسال ملفات إلى المالك) ----------
    contact(o = {}) {
      if (o.kind === 'sub') return this.subRequest(o);
      const c = (this.ch && this.ch.contact) || {}, a = this.st.acct || {}, KINDS = [['inq', 'استفسار'], ['req', 'طلب'], ['sub', 'طلب اشتراك'], ['post', 'طلب نشر منشور'], ['bug', 'مشكلة'], ['oth', 'أخرى']];
      const root = document.getElementById('dialog-root'), ov = document.createElement('div'); ov.className = 'dialog-overlay';
      ov.innerHTML = `<form class="dialog ctl-contact" role="dialog" aria-modal="true" aria-label="التواصل"><h3>💬 تواصل مع المالك</h3>
        <label class="lbl">الاسم</label><input class="field" name="name" maxlength="60" value="${E(a.name || '')}">
        <label class="lbl">رقم الهاتف</label><input class="field" name="phone" maxlength="25" dir="ltr" value="${E(a.phone || '')}">
        <label class="lbl">النوع</label><select class="field" name="kind">${KINDS.map(([v, l]) => `<option value="${v}"${v === (o.kind || 'inq') ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <label class="lbl">الموضوع</label><input class="field" name="subject" maxlength="100" value="${E(o.subject || '')}">
        <label class="lbl">الرسالة</label><textarea class="field" name="text" rows="5" maxlength="4000">${E(o.text || '')}</textarea>
        <label class="lbl">إرفاق ملفات أو صور (من مدير الملفات)</label><input class="field" type="file" name="files" multiple>
        <p class="muted sm" data-fi></p>
        <div class="ctl-send">
          ${this.api() ? '<button type="button" class="btn btn-primary" data-s="direct">📨 إرسال مباشر للمالك</button>' : ''}
          <button type="button" class="btn" data-s="share">📤 مشاركة مع الملفات</button>
          ${c.whatsapp ? '<button type="button" class="btn" data-s="wa">واتساب</button>' : ''}
          ${c.telegram ? '<button type="button" class="btn" data-s="tg">تيليجرام</button>' : ''}
          ${c.email ? '<button type="button" class="btn" data-s="mail">بريد</button>' : ''}
          ${c.facebook ? '<button type="button" class="btn" data-s="fb">فيسبوك</button>' : ''}
          <button type="button" class="btn" data-s="copy">نسخ</button></div>
        ${c.whatsapp || c.telegram || c.email || c.facebook ? '' : '<p class="muted sm">لم يحدّد المالك وسائل التواصل بعد؛ استخدم «مشاركة» أو «نسخ».</p>'}
        <div class="dialog-actions"><button type="button" class="btn" data-s="x">إغلاق</button></div></form>`;
      root.appendChild(ov); const form = ov.querySelector('form'), fi = form.querySelector('[data-fi]');
      const body = () => { const f = form.elements; return `📩 ${KINDS.find((k) => k[0] === f.kind.value)[1]}${f.subject.value ? ' — ' + f.subject.value : ''}\nالاسم: ${f.name.value}\nالهاتف: ${f.phone.value}${o.addon ? '\nالإضافة: ' + o.addon : ''}\n\n${f.text.value}\n\n— العيسائي برو v${window.APP_VERSION || ''}`; };
      const files = () => Array.from(form.elements.files.files || []);
      form.elements.files.addEventListener('change', () => { fi.textContent = files().length ? files().map((f) => f.name + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' ك.ب)').join('، ') : ''; });
      const remember = async () => { const f = form.elements; if (f.name.value.trim() && f.phone.value.trim()) { this.st.acct = { name: f.name.value.trim(), phone: f.phone.value.trim(), t: Date.now() }; await this.saveSt(); } };
      const digits = (s) => String(s).replace(/[^\d]/g, '');
      form.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-s]'); if (!b) return; const s = b.dataset.s, t = body();
        if (s === 'x') return ov.remove();
        if (!form.elements.text.value.trim() && !files().length) return UI.toast('اكتب رسالتك أو أرفق ملفاً', 'warn');
        await remember();
        if (s === 'direct') {
          const f = form.elements, r = await this.call('/v1/inbox', { method: 'POST', body: { did: this.st.did, kind: f.kind.value, name: f.name.value, phone: f.phone.value, subject: f.subject.value, text: f.text.value, addon: o.addon || '' } });
          if (f.kind.value === 'bug') {
            try { Store.db.reports.unshift({ id: Store.rid(), email: f.phone.value.trim() || f.name.value.trim(), text: (f.subject.value.trim() ? f.subject.value.trim() + ': ' : '') + f.text.value.trim(), ts: Date.now() }); Store.save(); } catch (_) {}
          }
          if (r && r.ok) { UI.toast('✅ وصلت رسالتك للمالك', 'success'); return ov.remove(); }
          return UI.toast(f.kind.value === 'bug' ? 'حُفظ البلاغ محلياً في السجلات؛ تعذّر الإرسال المباشر الآن — جرّب المشاركة أو واتساب' : 'تعذّر الإرسال المباشر (ربما تجاوزت الحد أو لا اتصال). جرّب المشاركة', 'error');
        }
        if (f.kind.value === 'bug') {
          try { Store.db.reports.unshift({ id: Store.rid(), email: form.elements.phone.value.trim() || form.elements.name.value.trim(), text: (form.elements.subject.value.trim() ? form.elements.subject.value.trim() + ': ' : '') + form.elements.text.value.trim(), ts: Date.now() }); Store.save(); } catch (_) {}
        }
        if (s === 'wa') return window.open('https://wa.me/' + digits(c.whatsapp) + '?text=' + encodeURIComponent(t), '_blank', 'noopener');
        if (s === 'mail') return window.open('mailto:' + encodeURIComponent(c.email) + '?subject=' + encodeURIComponent(form.elements.subject.value || 'العيسائي برو') + '&body=' + encodeURIComponent(t), '_self');
        if (s === 'tg' || s === 'fb') { try { await navigator.clipboard.writeText(t); UI.toast('نُسخت الرسالة، الصقها في المحادثة', 'success'); } catch (_) { /* لا شيء */ } return window.open(s === 'tg' ? 'https://t.me/' + String(c.telegram).replace(/^@/, '') : 'https://m.me/' + String(c.facebook).replace(/^.*\//, ''), '_blank', 'noopener'); }
        if (s === 'copy') { try { await navigator.clipboard.writeText(t); UI.toast('تم النسخ', 'success'); } catch (_) { UI.toast('تعذّر النسخ', 'error'); } return; }
        if (s === 'share') {
          const fl = files(); try { if (fl.length && navigator.canShare && navigator.canShare({ files: fl })) return await navigator.share({ text: t, files: fl }); if (navigator.share) { if (fl.length) UI.toast('هذا الجهاز لا يشارك الملفات من هنا؛ أُرسلت الرسالة دون ملفات', 'warn'); return await navigator.share({ text: t }); } } catch (er) { if (er && er.name === 'AbortError') return; }
          try { await navigator.clipboard.writeText(t); UI.toast('المشاركة غير متاحة هنا؛ نُسخت الرسالة', 'warn'); } catch (_) { UI.toast('تعذّرت المشاركة', 'error'); }
        }
      });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ov.remove(); } });
      form.querySelector('[name=text]').focus();
    },
    /** نافذة البلاغات السريعة (زر 🚩): ترسل البلاغ إلى لوحة المالك/الإدارة وتحفظه في السجل */
    reportDialog(o = {}) {
      const c = (this.ch && this.ch.contact) || {}, a = this.st.acct || {};
      const ctxLine = o.postId ? `بلاغ على المنشور #${o.postId}${o.postTitle ? ' (' + o.postTitle + ')' : ''}` : (o.postTitle ? `بلاغ حول: ${o.postTitle}` : '');
      const root = document.getElementById('dialog-root'), ov = document.createElement('div'); ov.className = 'dialog-overlay';
      ov.innerHTML = `<form class="dialog ctl-contact" role="dialog" aria-modal="true" aria-label="إرسال بلاغ"><h3>🚩 إرسال بلاغ للمالك / الإدارة</h3>
        <p class="muted sm">${ctxLine ? E(ctxLine) + ' — ' : ''}أبلغ عن مشكلة تقنية، عطل، محتوى مخالف، أو اقتراح تحسين. تصل بيانات البلاغ مباشرة إلى لوحة المالك.</p>
        <label class="lbl">الاسم (اختياري)</label><input class="field" name="name" maxlength="60" value="${E(a.name || '')}">
        <label class="lbl">الهاتف أو البريد للمتابعة (اختياري)</label><input class="field" name="phone" maxlength="60" dir="ltr" value="${E(a.phone || '')}">
        <label class="lbl">تصنيف البلاغ</label><select class="field" name="cat"><option value="عطل تقني">🛠 عطل أو خطأ في التطبيق</option><option value="بلاغ محتوى">🚩 بلاغ عن محتوى أو حساب</option><option value="مشكلة دخول">🔐 مشكلة في الدخول أو التحقق</option><option value="اقتراح">💡 اقتراح أو ميزة مطلوبة</option></select>
        <label class="lbl">تفاصيل البلاغ</label><textarea class="field" name="text" rows="5" maxlength="4000" required placeholder="اشرح المشكلة أو البلاغ بوضوح…">${E(o.text || '')}</textarea>
        <div class="ctl-send">
          <button type="submit" class="btn btn-primary">🚩 إرسال البلاغ للمالك</button>
          <button type="button" class="btn" data-s="share">📤 مشاركة</button>
          ${c.whatsapp ? '<button type="button" class="btn" data-s="wa">واتساب</button>' : ''}
        </div>
        <div class="dialog-actions"><button type="button" class="btn" data-s="x">إلغاء</button></div></form>`;
      root.appendChild(ov); const form = ov.querySelector('form'), f = form.elements;
      if (o.cat && Array.from(f.cat.options).some((op) => op.value === o.cat)) f.cat.value = o.cat;
      const mkText = () => `🚩 بلاغ [${f.cat.value}]${ctxLine ? '\n' + ctxLine : ''}\nالاسم: ${f.name.value || 'مستخدم'}\nالتواصل: ${f.phone.value || '—'}\n\n${f.text.value.trim()}\n\n— العيسائي برو v${window.APP_VERSION || ''}`;
      const saveLocal = () => {
        try {
          Store.db.reports.unshift({ id: Store.rid(), email: f.phone.value.trim() || f.name.value.trim(), text: `[${f.cat.value}]${ctxLine ? ' ' + ctxLine + ' —' : ''} ${f.text.value.trim()}`, ts: Date.now() });
          Store.save();
        } catch (_) {}
      };
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!f.text.value.trim()) return UI.toast('اكتب تفاصيل البلاغ أولاً', 'warn');
        if (f.name.value.trim() || f.phone.value.trim()) {
          this.st.acct = Object.assign({}, this.st.acct, { name: f.name.value.trim() || (this.st.acct && this.st.acct.name) || '', phone: f.phone.value.trim() || (this.st.acct && this.st.acct.phone) || '', t: Date.now() });
          await this.saveSt();
        }
        saveLocal();
        if (this.api()) {
          let postReported = false;
          if (o.postId && window.Community && Community.st && Community.st.token) {
            try { const rp = await Community.call('/v1/report', { method: 'POST', body: { post: +o.postId } }); postReported = !!(rp && rp.ok); } catch (_) {}
          }
          const fullText = (ctxLine ? ctxLine + '\n' : '') + f.text.value.trim();
          const r = await this.call('/v1/inbox', { method: 'POST', body: { did: this.st.did, kind: 'bug', name: f.name.value.trim() || 'مستخدم', phone: f.phone.value.trim(), subject: '🚩 ' + f.cat.value, text: fullText, addon: o.addon || '' } });
          if ((r && r.ok) || postReported) { UI.toast('✅ تم إرسال بلاغك بنجاح إلى لوحة المالك', 'success', 4500); return ov.remove(); }
          UI.toast('حُفظ البلاغ في السجل المحلي، وتعذّر إرساله للخادم الآن (تحقق من الاتصال)', 'warn', 5000);
          return ov.remove();
        }
        UI.toast('✅ تم حفظ البلاغ في سجلات النظام، ويمكنك أيضاً مشاركته مع المالك', 'success', 4500);
        ov.remove();
      });
      form.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-s]'); if (!b) return;
        const s = b.dataset.s;
        if (s === 'x') return ov.remove();
        if (!f.text.value.trim()) return UI.toast('اكتب تفاصيل البلاغ أولاً', 'warn');
        saveLocal();
        const t = mkText();
        if (s === 'wa') return window.open('https://wa.me/' + String(c.whatsapp).replace(/[^\d]/g, '') + '?text=' + encodeURIComponent(t), '_blank', 'noopener');
        if (s === 'share') {
          if (navigator.share) { try { await navigator.share({ text: t }); return ov.remove(); } catch (er) { if (er && er.name === 'AbortError') return; } }
          try { await navigator.clipboard.writeText(t); UI.toast('نُسخ البلاغ', 'success'); } catch (_) {}
        }
      });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ov.remove(); } });
      f.text.focus();
    },

    // ---------- لوحة المالك (داخل ترس الإدارة) ----------
    sub: 'items', draft: null, fopen: new Set(),
    async panel(v) {
      this.pv = v;
      if (!this.draft) { try { this.draft = await Store.get(K_DRAFT); } catch (_) { /* لا شيء */ } if (!this.draft) this.draft = this.ch ? clone(this.ch) : emptyCh(); this.draft.pubset = this.draft.pubset || { owner: 'bakil309275-cell', repo: 'Alaisai_OS_Pro', branch: 'main', path: 'control/channel.json' }; }
      const tabs = [['items', '📣 الإعلانات والمنشورات'], ['addons', '🧩 الإضافات'], ['subs', '🔑 الاشتراكات'], ['contact', '💬 التواصل'], ['inbox', '📥 الرسائل والإحصاءات'], ['dev', '🖥️ أجهزتي الشخصية'], ['pub', '🚀 النشر والتنظيف']];
      v.innerHTML = `<div class="ctl-owner"><p class="muted">كل تعديل هنا مسودة على جهازك حتى تضغط «نشر»؛ عندها يصل لجميع المستخدمين خلال دقائق.</p>
        <div class="tabs sub" role="tablist">${tabs.map(([k, l]) => `<button class="btn" role="tab" aria-selected="${k === this.sub}" data-c="sub" data-k="${k}">${l}</button>`).join('')}</div><div id="ctl-body"></div>
        <div class="ctl-bar"><button class="btn btn-primary" data-c="publish">🚀 نشر للجميع</button><span class="muted sm">${this.draft.seq ? 'آخر نشر: ' + fmt(this.draft.updated) + ' (رقم ' + this.draft.seq + ')' : 'لم يُنشر شيء بعد'}</span></div></div>`;
      v.onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; if (/^(approve|reject|loadreq|loadinbox|delmsg)$/.test(b.dataset.c)) return UI.busy(b, 'جارٍ التنفيذ… بانتظار الخادم', () => this.act(b.dataset.c, b.dataset)); this.act(b.dataset.c, b.dataset); };
      this.body();
    },
    async saveDraft() { try { await Store.set(K_DRAFT, this.draft); } catch (_) { /* لا شيء */ } },
    body() {
      const h = document.getElementById('ctl-body'); if (!h) return; const d = this.draft;
      if (this.sub === 'items') {
        d.folders = Tree.clean(d.folders);
        const row = (i) => `<div class="admin-row"><span class="ico">${(LV[i.level] || LV.info)[0]}</span><span class="grow">${E(i.title)} <span class="badge">${KIND[i.kind] || 'إعلان'}</span> <span class="badge">${E(i.aud === 'all' ? 'للجميع' : i.aud)}</span>${i.arch ? ' <span class="badge">مؤرشف</span>' : ''}</span><button class="btn btn-sm" aria-label="تعديل" title="تعديل" data-c="edititem" data-id="${E(i.id)}">✏️</button><button class="btn btn-sm btn-danger" data-c="delitem" data-id="${E(i.id)}" aria-label="حذف">🗑</button></div>`;
        const mine = (fid) => d.items.filter((i) => (i.folder || '') === fid).sort((a, b) => b.created - a.created);
        const grp = (arr, depth) => arr.map((n) => { const ids = Tree.ids(n), tot = d.items.filter((i) => ids.includes(i.folder)).length, op = this.fopen.has(n.id);
          return `<div class="ctl-fold" style="--lv:${depth}"><button class="ctl-fh" data-c="ftg" data-id="${E(n.id)}" aria-expanded="${op}"><span class="tg${op ? ' o' : ''}">◂</span> 📁 ${E(n.name)} <span class="badge">${tot}</span></button>${op ? mine(n.id).map(row).join('') + grp(n.c, depth + 1) : ''}</div>`; }).join('');
        const loose = mine('');
        h.innerHTML = '<div class="ctl-bar"><button class="btn" data-c="newitem">＋ إعلان أو منشور</button><button class="btn" data-c="folders">📂 المجلدات</button></div>' + (d.items.length ? grp(d.folders, 0) + (loose.length ? (d.folders.length ? '<h4>بلا مجلد</h4>' : '') + loose.map(row).join('') : '') : '<p class="muted">لا توجد عناصر بعد.</p>');
      } else if (this.sub === 'addons') {
        const ids = new Map([['*', 'كل الإضافات (افتراضي)']]); this.installedAddons().forEach((a) => ids.set(a.id, a.name)); Object.keys(d.addons).forEach((k) => { if (!ids.has(k)) ids.set(k, k); });
        h.innerHTML = '<p class="muted">اضبط حالة كل إضافة: متاحة، تنبيه، أو موقوفة، مع فرض تسجيل حساب أو اشتراك. سياسة إضافة بعينها تغلب سياسة «الكل».</p>' + [...ids].map(([id, nm]) => { const p = d.addons[id]; return `<div class="admin-row"><span class="grow">${E(nm)} ${p ? `<span class="badge">${{ on: 'متاحة', off: 'موقوفة', warn: 'تنبيه' }[p.state]}</span>${p.account ? ' <span class="badge">حساب</span>' : ''}${p.sub ? ' <span class="badge">اشتراك</span>' : ''}` : '<span class="badge">بلا سياسة</span>'}</span><button class="btn btn-sm" data-c="editpol" data-id="${E(id)}">✏️ ضبط</button>${p && p.sub ? `<button class="btn btn-sm" data-c="addonplans" data-id="${E(id)}">💰 ${p.plans && p.plans.length ? 'أسعارها الخاصة' : 'الأسعار'}</button>` : ''}${p ? `<button class="btn btn-sm btn-danger" data-c="delpol" data-id="${E(id)}" aria-label="إزالة">🗑</button>` : ''}</div>`; }).join('') +
          '<div class="ctl-bar"><button class="btn" data-c="addpol">＋ سياسة لإضافة أخرى بمعرّفها</button></div>';
      } else if (this.sub === 'subs') {
        const have = !!d.pub;
        h.innerHTML = `<p class="muted">الاشتراك برمز موقَّع يتحقق منه التطبيق دون خادم. أصدر رمزاً لكل مشترك، وإن أوقفته يصل الإيقاف للجميع عند النشر التالي.</p>` +
          (have ? '<div class="ctl-bar"><button class="btn btn-primary" data-c="issue">＋ إصدار رمز اشتراك</button><button class="btn" data-c="keyexp">⬇️ نسخة احتياطية من المفتاح</button><button class="btn" data-c="keyimp">⬆️ استيراد مفتاح</button></div>' : '<div class="ctl-bar"><button class="btn btn-primary" data-c="keygen">🔑 إنشاء مفتاح الاشتراكات</button><button class="btn" data-c="keyimp">⬆️ استيراد مفتاح</button></div>') +
          '<h4>خطط الاشتراك</h4><p class="muted sm">' + this.dplans().map((p) => E(this.planText(p))).join('<br>') + '</p><p class="muted sm">يرى العميل هذه الأسعار أمام كل مدة. بعد أي تعديل اضغط «🚀 نشر للجميع» لتصل إليهم.</p><div class="ctl-bar"><button class="btn btn-primary" data-c="editplans">✏️ المدد والأسعار</button><button class="btn" data-c="editpay">🏦 طرق الدفع</button><button class="btn" data-c="editchan">🔗 قنوات النشر الأخرى</button></div><p class="muted sm">طرق الدفع: ' + ((d.pay || []).length ? (d.pay || []).map((x) => E(x.name)).join('، ') : 'لا شيء') + '</p><h4>طلبات الاشتراك الواردة</h4><div class="ctl-bar"><button class="btn btn-sm ' + (this.reqview === 'done' ? '' : 'btn-primary') + '" data-c="reqview" data-v="new">🆕 الجديدة</button><button class="btn btn-sm ' + (this.reqview === 'done' ? 'btn-primary' : '') + '" data-c="reqview" data-v="done">📦 المعالَجة</button><button class="btn btn-sm" data-c="loadreq">🔄 تحديث</button></div><div id="ctl-req"></div><h4>الرموز الصادرة</h4><div id="ctl-issued"></div>';
        this.issued(); this.loadReq();
      } else if (this.sub === 'contact') {
        const c = d.contact; h.innerHTML = `<p class="muted">وسائل التواصل التي تظهر للمستخدمين في «تواصل مع المالك».</p><div class="admin-row"><span class="grow">واتساب: ${E(c.whatsapp || '—')}</span></div><div class="admin-row"><span class="grow">تيليجرام: ${E(c.telegram || '—')}</span></div><div class="admin-row"><span class="grow">البريد: ${E(c.email || '—')}</span></div><div class="admin-row"><span class="grow">فيسبوك: ${E(c.facebook || '—')}</span></div><div class="admin-row"><span class="grow">ملاحظة: ${E(c.note || '—')}</span></div><div class="ctl-bar"><button class="btn" data-c="editcontact">✏️ تعديل</button><button class="btn" data-c="testcontact">معاينة نافذة التواصل</button></div>`;
      } else if (this.sub === 'dev') {
        h.innerHTML = '<p class="muted">⏳ جارٍ التحميل…</p>';
        (async () => { if (!window.Devices) await UI.loadScript('src/devices.js').catch(() => {}); if (!window.Devices) return (h.innerHTML = '<p class="muted">تعذّر تحميل الوحدة</p>'); Devices.render(h, this); })();
      } else if (this.sub === 'inbox') {
        h.innerHTML = `<p class="muted">طبقة اختيارية: تفاعلات الإعجاب، وعدّاد المستخدمين، وصندوق رسائل وبلاغات مباشر. تحتاج واجهة خلفية مجانية على Cloudflare (خطواتها في <code dir="ltr">tools/worker/README.md</code>). التطبيق يعمل كاملاً بدونها.</p>
          <div class="admin-row"><span class="grow">رابط الواجهة: <code dir="ltr">${E(d.api || 'غير مضبوط')}</code>${(d.apis || []).length ? ' + ' + d.apis.length + ' بديل' : ''}</span></div>
          <div class="ctl-bar"><button class="btn" data-c="setapi">🌐 رابط الواجهة</button><button class="btn" data-c="setapis">🛟 روابط بديلة</button><button class="btn" data-c="setapikey">🔐 مفتاح المالك</button><button class="btn btn-primary" data-c="providers">🧩 مزودو التحقق (SMS / البريد / Google)</button><button class="btn btn-primary" data-c="loadinbox">🔄 تحديث</button></div><div id="ctl-inbox"><p class="muted">اضغط «تحديث» لجلب الإحصاءات والبلاغات والرسائل.</p></div>`;
      } else {
        const p = d.pubset, r = d.retain; h.innerHTML = `<h4>النشر</h4><p class="muted">النشر المباشر يكتب الملف في مستودع الموقع (${E(p.owner)}/${E(p.repo)} فرع ${E(p.branch)}) برمز GitHub محفوظ مشفّراً على جهازك. أو نزّل الملف وارفعه يدوياً إلى <code dir="ltr">${E(p.path)}</code>.</p><div class="ctl-bar"><button class="btn" data-c="pubset">⚙️ إعدادات النشر</button><button class="btn" data-c="settoken">🔐 رمز GitHub</button><button class="btn" data-c="download">⬇️ تنزيل channel.json</button></div>
          <h4>التنظيف التلقائي</h4><p class="muted">الإعلانات والمنشورات تُؤرشف بعد ${+r.archiveDays} يوماً (يبقى العنوان فقط)، وتُحذف من الموقع بعد ${+r.deleteDays} يوماً أو عند انتهاء مدتها. هذا لا يمسّ ما نُزّل على أجهزة المستخدمين. يعمل التنظيف عند كل نشر، وأسبوعياً تلقائياً عبر GitHub Actions.</p><div class="ctl-bar"><button class="btn" data-c="retain">⚙️ مدد الأرشفة والحذف</button><button class="btn" data-c="pruneNow">🧹 نظّف الآن</button></div>`;
      }
    },
    issued() {
      const h = document.getElementById('ctl-issued'); if (!h) return; const L = (this.draft.issued || []).slice().reverse(), rv = this.draft.revoked || [];
      h.innerHTML = L.length ? L.map((x) => `<div class="admin-row"><span class="grow">${E(x.u)} — ${E(x.a === '*' ? 'كل الإضافات' : x.a)} <span class="badge">${x.e ? 'حتى ' + fmt(x.e) : 'مفتوح'}</span>${rv.includes(x.i) ? ' <span class="badge">موقوف</span>' : ''}</span><button class="btn btn-sm" data-c="showcode" data-id="${E(x.i)}">رمز</button><button class="btn btn-sm" data-c="${rv.includes(x.i) ? 'unrevoke' : 'revoke'}" data-id="${E(x.i)}">${rv.includes(x.i) ? 'إعادة' : 'إيقاف'}</button></div>`).join('') : '<p class="muted">لم تُصدر رموزاً بعد.</p>';
    },
    async act(a, ds) {
      const d = this.draft;
      if (a === 'sub') { this.sub = ds.k; return this.panel(this.pv); }
      if (a === 'providers') return this.provDialog();
      if (a === 'setapi') {
        const v = await UI.dialog({ title: 'رابط الواجهة الخلفية', message: 'يُنشر مع القناة فيعرفه كل المستخدمين. اتركه فارغاً لإيقافها.', okText: 'حفظ', fields: [{ id: 'u', label: 'الرابط (https://...)', value: d.api || '', maxlength: 200 }], validate: (x) => (!x.u.trim() || /^(https:\/\/[\w.-]+|http:\/\/(localhost|127\.0\.0\.1))(:\d+)?(\/[\w./-]*)?$/.test(x.u.trim()) ? '' : 'رابط https غير صالح') });
        if (!v) return; d.api = v.u.trim().replace(/\/+$/, ''); if (!d.api) delete d.api; await this.saveDraft(); return this.body();
      }
      if (a === 'setapis') {
        const v = await UI.dialog({ title: 'روابط الواجهة البديلة', message: 'تُجرَّب تلقائياً إن حُجب الرابط الأساسي في شبكة المستخدم (مثلاً نطاق خاص بك). افصل بينها بفاصلة، حتى 5 روابط.', okText: 'حفظ', fields: [{ id: 'u', label: 'https://…, https://…', value: (d.apis || []).join(', '), maxlength: 600 }] });
        if (!v) return; const l = v.u.split(/[,\s]+/).map((x) => x.trim().replace(/\/+$/, '')).filter((x) => /^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(x)).slice(0, 5); if (l.length) d.apis = l; else delete d.apis;
        await this.saveDraft(); UI.toast(l.length ? 'حُفظت ' + l.length + ' رابط(روابط) بديلة، انشر القناة لتصل للجميع' : 'حُذفت الروابط البديلة', 'success'); return this.body();
      }
      if (a === 'setapikey') {
        const v = await UI.dialog({ title: 'مفتاح المالك للواجهة', message: 'هو OWNER_KEY الذي ضبطته في Cloudflare. يُحفظ مشفّراً على جهازك فقط. اتركه فارغاً لحذفه.', okText: 'حفظ', fields: [{ id: 'k', label: 'المفتاح', type: 'password', autocomplete: 'off' }] });
        if (!v) return; if (!v.k.trim()) { await Store.del(K_APIK); return UI.toast('حُذف المفتاح', 'success'); }
        try { const k = await Sync.deviceKey(true); if (!k) return UI.toast('التخزين المشفّر غير متاح في هذا المتصفح', 'error'); await Store.set(K_APIK, await Sec.seal(k, v.k.trim())); UI.toast('تم الحفظ مشفّراً', 'success'); } catch (_) { UI.toast('تعذّر الحفظ', 'error'); } return;
      }
      if (a === 'loadinbox' || a === 'delmsg') {
        const box = document.getElementById('ctl-inbox'); if (!box) return;
        let key = null; try { const k = await Sync.deviceKey(false), sv = await Store.get(K_APIK); if (k && sv) key = await Sec.open(k, sv); } catch (_) { /* لا شيء */ }
        const base = d.api || this.api(); if (!base || !key) return UI.toast('اضبط رابط الواجهة ومفتاح المالك أولاً', 'warn');
        if (a === 'delmsg') { await this.call('/v1/inbox/' + encodeURIComponent(ds.id), { method: 'DELETE', base, key }); }
        const [st, ib] = await Promise.all([this.call('/v1/admin/stats', { base, key }), this.call('/v1/inbox', { base, key })]);
        if (!st || !ib) { box.innerHTML = '<p class="muted">تعذّر الاتصال أو المفتاح غير صحيح.</p>'; return; }
        const days = Object.entries(st.newByDay || {}).sort().slice(-7);
        const kindLabel = (k) => k === 'bug' ? '🚩 بلاغ' : k === 'inq' ? '💬 استفسار' : k === 'req' ? '📋 طلب' : k === 'post' ? '📝 نشر' : k === 'sub' ? '🔑 اشتراك' : k;
        box.innerHTML = `<div class="ctl-stats"><div><b>${st.users}</b><span>حساب مسجّل</span></div><div><b>${st.online}</b><span>متصل الآن</span></div><div><b>${st.active7 || 0}</b><span>جهاز نشط (7 أيام)</span></div><div><b>${st.devices || 0}</b><span>جهاز إجمالاً</span></div><div><b>${st.reactions}</b><span>تفاعل</span></div><div><b>${st.inbox}</b><span>رسالة وبلاغ</span></div></div>` +
          (days.length ? `<p class="muted sm">جدد آخر أيام: ${days.map(([dd, n]) => dd.slice(5) + '=' + n).join('، ')}</p>` : '') +
          '<h4>البلاغات والرسائل الواردة</h4>' + (ib.items.length ? ib.items.map((m) => `<div class="ctl-card${m.kind === 'bug' ? ' lv-warn' : ''}"><header><strong>${E(m.name || 'بلا اسم')}</strong> <span class="badge">${E(kindLabel(m.kind))}</span>${m.addon ? ` <span class="badge">${E(m.addon)}</span>` : ''}<small>${fmt(m.ts)}</small></header><p><b>${E(m.subject || '')}</b>\n${E(m.text)}</p><footer>${m.phone ? `<a class="btn btn-sm" href="https://wa.me/${E(String(m.phone).replace(/[^\d]/g, ''))}" target="_blank" rel="noopener noreferrer">رد واتساب ${E(m.phone)}</a>` : ''}<button class="btn btn-sm btn-danger" data-c="delmsg" data-id="${m.id}" aria-label="حذف الرسالة" title="حذف الرسالة">🗑</button></footer></div>`).join('') : '<p class="muted">لا توجد رسائل أو بلاغات.</p>');
        return;
      }
      if (a === 'publish') return this.publish();
      if (a === 'ftg') { this.fopen.has(ds.id) ? this.fopen.delete(ds.id) : this.fopen.add(ds.id); return this.body(); }
      if (a === 'folders') { d.folders = Tree.clean(d.folders); Tree.manage({ title: '📂 مجلدات الإعلانات (للتنظيم عندك فقط)', nodes: d.folders, count: (n) => d.items.filter((i) => i.folder === n.id).length, onDelete: (n, ids) => d.items.forEach((i) => { if (ids.includes(i.folder)) i.folder = ''; }), onChange: () => { this.saveDraft(); this.body(); } }); return; }
      if (a === 'newitem' || a === 'edititem') {
        const o = a === 'edititem' ? d.items.find((x) => x.id === ds.id) : null;
        const addons = this.installedAddons(), audOpts = [['all', 'للجميع (عام)']].concat(addons.map((x) => ['addon:' + x.id, 'مستخدمو: ' + x.name])).concat([['sub:', 'خاص بمشترك (أدخل معرّف الرمز أدناه)']]);
        const v = await UI.dialog({ title: o ? 'تعديل' : 'إعلان أو منشور جديد', okText: 'حفظ', fields: [
          { id: 'kind', label: 'النوع', type: 'select', options: [['ann', 'إعلان'], ['post', 'منشور']], value: o ? o.kind : 'ann' },
          { id: 'title', label: 'العنوان', required: true, maxlength: 120, value: o ? o.title : '' },
          { id: 'body', label: 'النص', type: 'textarea', rows: 5, value: o && o.body || '' },
          { id: 'link', label: 'رابط (اختياري)', maxlength: 300, value: o && o.link || '' },
          { id: 'aud', label: 'الجمهور', type: 'select', options: audOpts, value: o ? (String(o.aud).indexOf('sub:') === 0 ? 'sub:' : o.aud) : 'all' },
          { id: 'subid', label: 'معرّف رمز المشترك (للخاص فقط)', maxlength: 20, value: o && String(o.aud).indexOf('sub:') === 0 ? o.aud.slice(4) : '' },
          { id: 'level', label: 'الأهمية', type: 'select', options: [['info', 'عادي'], ['warn', 'تنبيه'], ['urgent', 'عاجل (يظهر كنافذة عند الفتح)']], value: o ? o.level : 'info' },
          { id: 'days', label: 'مدة الظهور بالأيام (0 = بلا انتهاء)', value: o ? String(o.expires ? Math.max(1, Math.round((o.expires - o.created) / DAY)) : 0) : '30', maxlength: 4 },
          { id: 'pin', label: 'تثبيت في الأعلى', type: 'select', options: [['0', 'لا'], ['1', 'نعم']], value: o && o.pin ? '1' : '0' }].concat((d.folders || []).length ? [{ id: 'folder', label: 'المجلد (للتنظيم فقط)', type: 'select', options: [['', 'بلا مجلد']].concat(Tree.options(d.folders)), value: o && o.folder || '' }] : []),
          validate: (x) => (x.link && !/^https?:\/\//i.test(x.link.trim()) ? 'الرابط يبدأ بـ https://' : (x.aud === 'sub:' && !x.subid.trim() ? 'أدخل معرّف الرمز' : '')) });
        if (!v) return;
        const days = Math.max(0, parseInt(v.days, 10) || 0), created = o ? o.created : Date.now();
        const it = { id: o ? o.id : rid(), kind: v.kind, title: v.title.trim(), body: v.body.trim(), link: v.link.trim(), aud: v.aud === 'sub:' ? 'sub:' + v.subid.trim() : v.aud, level: v.level, created, expires: days ? created + days * DAY : 0, pin: v.pin === '1', folder: v.folder || '' };
        if (o) Object.assign(o, it, { arch: false }); else d.items.push(it);
        await this.saveDraft(); return this.body();
      }
      if (a === 'delitem') { if (!(await UI.confirm('حذف هذا العنصر؟ يختفي من الموقع عند النشر التالي.', { okText: 'حذف' }))) return; d.items = d.items.filter((x) => x.id !== ds.id); await this.saveDraft(); return this.body(); }
      if (a === 'editpol' || a === 'addpol') {
        let id = ds.id; if (a === 'addpol') {
          let names = []; try { names = (window.Catalog ? (Catalog.index || await Catalog.fetchIndex()) : []).map((x) => x.id); } catch (_) { /* لا شيء */ }
          const pick = await UI.dialog({ title: 'إضافة سياسة لإضافة', message: 'اختر من متجر الإضافات، أو اكتب اسماً يدوياً (لإضافات مستقبلية). الاسم يطابق معرّف الإضافة تماماً.', okText: 'التالي', fields: [{ id: 'sel', label: 'من المتجر', type: 'select', options: [['', '— اكتب يدوياً —']].concat(names.map((n) => [n, n])) }, { id: 'man', label: 'أو اسم يدوي', maxlength: 80 }] }); if (!pick) return;
          id = (pick.man.trim() || pick.sel); if (!id) return UI.toast('اختر أو اكتب اسماً', 'warn');
        }
        const p = d.addons[id] || { state: 'on', msg: '', account: false, sub: false };
        const v = await UI.dialog({ title: 'سياسة: ' + (id === '*' ? 'كل الإضافات' : id), okText: 'حفظ', fields: [
          { id: 'state', label: 'الحالة', type: 'select', options: [['on', 'متاحة'], ['warn', 'متاحة مع تنبيه'], ['off', 'موقوفة']], value: p.state },
          { id: 'msg', label: 'الرسالة للمستخدم', type: 'textarea', rows: 3, value: p.msg || '' },
          { id: 'account', label: 'فرض تسجيل حساب (اسم ورقم)', type: 'select', options: [['0', 'لا'], ['1', 'نعم']], value: p.account ? '1' : '0' },
          { id: 'sub', label: 'فرض اشتراك (رمز موقَّع)', type: 'select', options: [['0', 'لا'], ['1', 'نعم']], value: p.sub ? '1' : '0' }] });
        if (!v) return; if (v.sub === '1' && !d.pub) UI.toast('أنشئ مفتاح الاشتراكات أولاً من تبويب الاشتراكات', 'warn');
        d.addons[id] = Object.assign({ state: v.state, msg: v.msg.trim(), account: v.account === '1', sub: v.sub === '1' }, p.plans && p.plans.length ? { plans: p.plans } : {}); await this.saveDraft(); return this.body();
      }
      if (a === 'delpol') { delete d.addons[ds.id]; await this.saveDraft(); return this.body(); }
      if (a === 'editcontact') {
        const c = d.contact, v = await UI.dialog({ title: 'وسائل التواصل', okText: 'حفظ', fields: [
          { id: 'whatsapp', label: 'واتساب (رقم دولي بلا +)', value: c.whatsapp, maxlength: 20 }, { id: 'telegram', label: 'تيليجرام (اسم المستخدم)', value: c.telegram, maxlength: 40 },
          { id: 'email', label: 'البريد', value: c.email, maxlength: 80 }, { id: 'facebook', label: 'فيسبوك (اسم الصفحة)', value: c.facebook, maxlength: 80 }, { id: 'note', label: 'ملاحظة تظهر للمستخدمين', value: c.note, maxlength: 200 }] });
        if (!v) return; d.contact = { whatsapp: v.whatsapp.trim(), telegram: v.telegram.trim(), email: v.email.trim(), facebook: v.facebook.trim(), note: v.note.trim() }; await this.saveDraft(); return this.body();
      }
      if (a === 'testcontact') { const old = this.ch; this.ch = Object.assign({}, this.ch || emptyCh(), { contact: d.contact }); this.contact({}); this.ch = old; return; }
      if (a === 'retain') {
        const r = d.retain, v = await UI.dialog({ title: 'مدد التنظيف', okText: 'حفظ', fields: [{ id: 'a', label: 'الأرشفة بعد (أيام)', value: String(r.archiveDays), required: true, maxlength: 4 }, { id: 'd', label: 'الحذف من الموقع بعد (أيام)', value: String(r.deleteDays), required: true, maxlength: 4 }], validate: (x) => ((parseInt(x.a, 10) || 0) < 1 || (parseInt(x.d, 10) || 0) <= (parseInt(x.a, 10) || 0) ? 'مدة الحذف يجب أن تكون أكبر من مدة الأرشفة' : '') });
        if (!v) return; d.retain = { archiveDays: parseInt(v.a, 10), deleteDays: parseInt(v.d, 10) }; await this.saveDraft(); return this.body();
      }
      if (a === 'pruneNow') { const r = prune(d); await this.saveDraft(); UI.toast(`أُرشف ${r.arch} وحُذف ${r.del} (انشر ليصل الموقع)`, 'success'); return this.body(); }
      if (a === 'pubset') {
        const p = d.pubset, v = await UI.dialog({ title: 'إعدادات النشر', okText: 'حفظ', fields: [{ id: 'owner', label: 'مالك المستودع', value: p.owner, required: true }, { id: 'repo', label: 'المستودع', value: p.repo, required: true }, { id: 'branch', label: 'الفرع', value: p.branch, required: true }, { id: 'path', label: 'مسار الملف', value: p.path, required: true }], validate: (x) => (/^[\w.-]+$/.test(x.owner) && /^[\w.-]+$/.test(x.repo) && /^[\w./-]+$/.test(x.branch) && /^[\w][\w./-]*\.json$/.test(x.path) ? '' : 'قيمة غير صالحة') });
        if (!v) return; d.pubset = { owner: v.owner.trim(), repo: v.repo.trim(), branch: v.branch.trim(), path: v.path.trim() }; await this.saveDraft(); return this.body();
      }
      if (a === 'settoken') return this.setToken();
      if (a === 'download') return this.download();
      if (a === 'keygen') return this.keygen();
      if (a === 'keyexp') return this.keyExport();
      if (a === 'keyimp') return this.keyImport();
      if (a === 'issue') return this.issue();
      if (a === 'loadreq') return this.loadReq();
      if (a === 'approve') return this.decide(ds.id, true);
      if (a === 'reject') return this.decide(ds.id, false);
      if (a === 'editplans') return this.editPlans();
      if (a === 'addonplans') return this.editPlans(ds.id);
      if (a === 'reqview') { this.reqview = ds.v === 'done' ? 'done' : 'new'; return this.body(); }
      if (a === 'reqdel') {
        if (!(await UI.confirm('حذف هذا الطلب نهائياً؟' + (ds.st === 'approved' ? ' (إن لم يفتح المشترك التطبيق بعد فلن يصله الرمز تلقائياً)' : ''), { okText: 'حذف', danger: true }))) return;
        const key = await this.ownerKeyApi(); await this.call('/v1/admin/subreq/' + ds.id, { method: 'POST', base: this.draft.api, key, body: { del: true } }); return this.loadReq();
      }
      if (a === 'reqclear') {
        if (!(await UI.confirm('حذف كل الطلبات المعالَجة (المقبولة والمرفوضة) نهائياً؟', { okText: 'حذف الكل', danger: true }))) return;
        const key = await this.ownerKeyApi(); await this.call('/v1/admin/subreq/clear', { method: 'POST', base: this.draft.api, key, body: {} }); return this.loadReq();
      }
      if (a === 'editpay') {
        const v = await UI.dialog({ title: 'طرق الدفع', message: 'سطر لكل طريقة بالشكل: الاسم|رقم الحساب أو التفاصيل (مثال: بنك الكريمي|رقم الحساب 123456 باسم فلان)', okText: 'حفظ', fields: [{ id: 't', type: 'textarea', rows: 8, value: (d.pay || []).map((p) => p.name + '|' + p.details).join('\n') }] }); if (!v) return;
        d.pay = v.t.split('\n').map((l) => { const i = l.indexOf('|'); return i > 0 ? { name: l.slice(0, i).trim().slice(0, 40), details: l.slice(i + 1).trim().slice(0, 200) } : null; }).filter((x) => x && x.name && x.details).slice(0, 10); await this.saveDraft(); return this.body();
      }
      if (a === 'editchan') {
        const v = await UI.dialog({ title: 'قنوات النشر الأخرى', message: 'صفحاتك في واتساب وفيسبوك وغيرها يراها المستخدم خياراً عند النشر. سطر لكل قناة: الاسم|رابط https', okText: 'حفظ', fields: [{ id: 't', type: 'textarea', rows: 6, mono: true, value: (d.channels || []).map((p) => p.name + '|' + p.url).join('\n') }] }); if (!v) return;
        d.channels = v.t.split('\n').map((l) => { const i = l.indexOf('|'); return i > 0 ? { name: l.slice(0, i).trim().slice(0, 40), url: l.slice(i + 1).trim() } : null; }).filter((x) => x && x.name && /^https:\/\/[^\s"'<>]{4,300}$/.test(x.url)).slice(0, 6); await this.saveDraft(); return this.body();
      }
      if (a === 'showcode') { const x = (d.issued || []).find((q) => q.i === ds.id); return x && this.showCode(x); }
      if (a === 'revoke') { d.revoked = (d.revoked || []).concat(ds.id); await this.saveDraft(); return this.issued(); }
      if (a === 'unrevoke') { d.revoked = (d.revoked || []).filter((i) => i !== ds.id); await this.saveDraft(); return this.issued(); }
    },

    // ---------- المفاتيح والرموز ----------
    async ownerKey() { try { const k = await Sync.deviceKey(false), s = await Store.get(K_OWN); if (k && s) return JSON.parse(await Sec.open(k, s)); } catch (_) { /* لا شيء */ } return null; },
    async storeOwnerKey(jwk) { const k = await Sync.deviceKey(true); if (!k) throw new Error('التخزين المشفّر غير متاح في هذا المتصفح'); await Store.set(K_OWN, await Sec.seal(k, JSON.stringify(jwk))); },
    async keygen() {
      if (!(await UI.confirm('إنشاء مفتاح اشتراكات جديد؟ إن كان لديك مفتاح سابق فستبطل كل الرموز الصادرة به.', { okText: 'إنشاء', danger: false }))) return;
      try {
        const kp = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
        await this.storeOwnerKey(await crypto.subtle.exportKey('jwk', kp.privateKey));
        const pub = await crypto.subtle.exportKey('jwk', kp.publicKey); delete pub.key_ops; delete pub.ext; this.draft.pub = pub; this.draft.issued = []; this.draft.revoked = [];
        await this.saveDraft(); UI.toast('تم إنشاء المفتاح. انشر ثم احتفظ بنسخة احتياطية منه', 'success'); this.body();
      } catch (e) { UI.toast(String(e.message || 'تعذّر الإنشاء'), 'error'); }
    },
    async keyExport() {
      const j = await this.ownerKey(); if (!j) return UI.toast('لا يوجد مفتاح على هذا الجهاز', 'warn');
      if (!(await UI.confirm('هذا الملف سري: من يملكه يستطيع إصدار رموز اشتراك. احفظه في مكان آمن ولا تشاركه. متابعة؟', { okText: 'تنزيل', danger: false }))) return;
      this.save('alaisai-subscription-key.json', JSON.stringify({ format: 'alaisai-subkey', private: j, pub: this.draft.pub }));
    },
    async keyImport() {
      const f = await this.pick('.json,application/json'); if (!f) return;
      try { const j = JSON.parse(await f.text()); if (j.format !== 'alaisai-subkey' || !j.private || !j.pub) throw 0; await this.storeOwnerKey(j.private); this.draft.pub = j.pub; await this.saveDraft(); UI.toast('تم استيراد المفتاح', 'success'); this.body(); } catch (_) { UI.toast('ملف مفتاح غير صالح', 'error'); }
    },
    /** إصدار رمز موقَّع؛ o = {u, a, days, n} يعبّئ الحقول (من طلب اشتراك). n = معرّف حساب المشترك الذي يُربط به الرمز */
    async issue(o = {}) {
      const k = await this.ownerKey(); if (!k) return UI.toast('مفتاح الاشتراكات غير موجود على هذا الجهاز', 'warn');
      const addons = [['*', 'كل الإضافات']].concat(this.installedAddons().map((a) => [a.id, a.name])); if (o.a && !addons.some((x) => x[0] === o.a)) addons.push([o.a, o.a]);
      const v = await UI.dialog({ title: 'إصدار رمز اشتراك', okText: 'إصدار', fields: [{ id: 'u', label: 'اسم المشترك', required: true, maxlength: 60, value: o.u || '' }, { id: 'n', label: 'معرّف حساب المشترك (يظهر في طلبه؛ يربط الرمز به)', maxlength: 40, mono: true, value: o.n || '' }, { id: 'a', label: 'الإضافة', type: 'select', options: addons, value: o.a || '*' }, { id: 'days', label: 'المدة بالأيام (0 = مفتوح). أسبوع 7، شهر 30، سنة 365', value: String(o.days == null ? 30 : o.days), required: true, maxlength: 5 }], validate: (x) => (x.n && !/^[\w-]{6,40}$/.test(x.n.trim()) ? 'معرّف الحساب غير صحيح' : '') });
      if (!v) return null;
      const days = Math.max(0, parseInt(v.days, 10) || 0), pl = { i: rid(), a: v.a, u: v.u.trim(), e: days ? Date.now() + days * DAY : 0, t: Date.now() }; if (v.n.trim()) pl.n = v.n.trim();
      const p = b64u(enc.encode(JSON.stringify(pl))), key = await crypto.subtle.importKey('jwk', k, ECDSA, false, ['sign']), s = b64u(new Uint8Array(await crypto.subtle.sign(SIGN, key, enc.encode(p))));
      pl.code = p + '.' + s; (this.draft.issued = this.draft.issued || []).push(pl); await this.saveDraft(); this.body(); if (!o.quiet) this.showCode(pl); return pl;
    },
    /** المالك: رموز وطلبات الاشتراك الواردة من الخادم، مع قبول (يصدر رمزاً مربوطاً بالحساب ويُرسل للطالب) أو رفض */
    /** وضع المالك: يتفعّل فقط إن وُجد على هذا الجهاز مفتاح توقيع الاشتراكات أو مفتاح خادم المالك (مخزّنان مشفّرين). المستخدم العادي لا يملكهما فلا يرى أدوات المالك،
     *  والصلاحية الفعلية مفروضة تشفيرياً وعلى الخادم (التوقيع، OWNER_KEY، رمز GitHub)، لا بإخفاء الأزرار وحده. */
    async isOwner() { return !!((await this.ownerKey()) || (await this.ownerKeyApi())); },
    async ownerUnlock() {
      const v = await UI.dialog({ title: '🔐 دخول المالك', message: 'أدخل «مفتاح المالك» الذي ضبطته في Cloudflare (OWNER_KEY). يُتحقق منه من الخادم ثم يُحفظ مشفّراً على هذا الجهاز فقط. أو استورد مفتاح التوقيع من تبويب الاشتراكات إن كان لديك نسخة.', okText: 'تحقق ودخول', fields: [{ id: 'k', label: 'مفتاح المالك', type: 'password', required: true, mono: true }] });
      if (!v) return false; const base = this.api(); if (!base) { UI.toast('ضبط رابط الواجهة (api) في القناة مطلوب أولاً', 'warn'); return false; }
      const r = await this.call('/v1/admin/stats', { base, key: v.k.trim() });
      if (!r) { UI.toast('المفتاح غير صحيح أو تعذّر الاتصال بالخادم', 'error'); return false; }
      const k = await Sync.deviceKey(true); if (!k) { UI.toast('التخزين المشفّر غير متاح في هذا المتصفح', 'error'); return false; }
      await Store.set(K_APIK, await Sec.seal(k, v.k.trim())); UI.toast('✅ تم تفعيل وضع المالك', 'success'); return true;
    },
    /** محرّر المدد والأسعار: إضافة أي مدة بأي عدد أيام وسعر، وتعديلها أو حذفها. الأسعار تصل للعملاء عند «نشر» */
    editPlans(addon) {
      const d = this.draft, rows = (addon ? this.dplansFor(addon) : this.dplans()).map((x) => ({ id: x.id, label: x.label, days: x.days, price: x.price || '' }));
      const root = document.getElementById('dialog-root'), ov = document.createElement('div'); ov.className = 'dialog-overlay';
      const PRE = [['أسبوع', 7], ['شهر', 30], ['3 أشهر', 90], ['6 أشهر', 180], ['سنة', 365], ['مدى الحياة', 0]];
      ov.innerHTML = '<form class="dialog" role="dialog" aria-modal="true" aria-label="المدد والأسعار" style="max-width:560px;max-height:90vh;overflow:auto"><h3>⏱ المدد والأسعار' + (addon ? ' — ' + E(addon) : '') + '</h3>' + (addon ? '<p class="muted sm">أسعار خاصة بهذه الإضافة فقط. احذف كل الصفوف لتعود إلى الأسعار العامة.</p>' : '') + '<p class="muted sm">كل صف مدة اشتراك: الاسم، عدد الأيام (0 = دائم)، والسعر كما تريد أن يراه العميل (مثل: 5 دولار، أو 3000 ريال يمني). اترك السعر فارغاً لإخفائه.</p><div id="pl-rows"></div><div class="ctl-bar"><button type="button" class="btn" data-p="add">＋ مدة جديدة</button><select class="field" data-p="pre" aria-label="إضافة مدة جاهزة" style="max-width:190px"><option value="">＋ مدة جاهزة…</option>' + PRE.map((x, k) => `<option value="${k}">${E(x[0])}</option>`).join('') + '</select></div><div class="dialog-actions"><button type="button" class="btn" data-p="x">إلغاء</button><button type="submit" class="btn btn-primary">حفظ</button></div></form>';
      root.appendChild(ov); const form = ov.querySelector('form'), box = ov.querySelector('#pl-rows');
      const draw = () => { box.innerHTML = rows.map((r, i) => `<div class="ctl-card" data-i="${i}" style="display:grid;gap:6px;grid-template-columns:1fr 90px;"><input class="field" data-k="label" maxlength="30" placeholder="اسم المدة (مثل: شهر)" aria-label="اسم المدة" value="${E(r.label)}"><input class="field" data-k="days" type="number" min="0" max="36500" inputmode="numeric" placeholder="الأيام" aria-label="الأيام" dir="ltr" value="${E(r.days)}"><input class="field" data-k="price" maxlength="40" placeholder="السعر (اختياري)" aria-label="السعر" value="${E(r.price)}"><button type="button" class="btn btn-sm btn-danger" data-p="del" data-i="${i}">🗑 حذف المدة</button></div>`).join('') || '<p class="muted">لا مدد. أضف مدة.</p>'; };
      const sync = () => box.querySelectorAll('[data-i]').forEach((el) => { const r = rows[+el.dataset.i]; if (!r) return; el.querySelectorAll('[data-k]').forEach((inp) => { r[inp.dataset.k] = inp.value; }); });
      const nid = (days) => { let id; do { id = ('d' + days + '-' + rid()).slice(0, 30); } while (rows.some((r) => r.id === id)); return id; };
      draw();
      form.addEventListener('click', (e) => {
        const b = e.target.closest('[data-p]'); if (!b) return; sync();
        if (b.dataset.p === 'x') return ov.remove();
        if (b.dataset.p === 'add') { if (rows.length >= 20) return UI.toast('الحد الأقصى 20 مدة', 'warn'); rows.push({ id: nid(30), label: '', days: 30, price: '' }); draw(); const l = box.querySelectorAll('[data-k=label]'); l[l.length - 1].focus(); }
        if (b.dataset.p === 'del') { const r = rows[+b.dataset.i]; if (r) UI.confirm('حذف مدة «' + (r.label || 'بدون اسم') + '»؟', { okText: 'حذف', danger: true }).then((yes) => { if (yes) { sync(); rows.splice(rows.indexOf(r), 1); draw(); } }); }
      });
      form.querySelector('[data-p=pre]').addEventListener('change', (e) => { const k = e.target.value; e.target.value = ''; if (k === '') return; sync(); if (rows.length >= 20) return UI.toast('الحد الأقصى 20 مدة', 'warn'); const x = PRE[+k]; rows.push({ id: nid(x[1]), label: x[0], days: x[1], price: '' }); draw(); });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ov.remove(); } });
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); sync();
        const out = []; for (const r of rows) {
          const label = String(r.label).trim().slice(0, 30), days = String(r.days).trim();
          if (!label) return UI.toast('اكتب اسماً لكل مدة أو احذف الصف الفارغ', 'warn');
          if (!/^\d{1,5}$/.test(days) || +days > 36500) return UI.toast('عدد الأيام يجب أن يكون رقماً (0 = دائم): ' + label, 'warn');
          out.push({ id: /^[\w-]{1,30}$/.test(r.id) ? r.id : nid(days), label, days: +days, price: String(r.price).trim().slice(0, 40) });
        }
        if (!out.length && !addon) return UI.toast('أبقِ مدة واحدة على الأقل', 'warn');
        if (addon) { const cur = d.addons[addon] || { state: 'on', msg: '', account: false, sub: true }; if (out.length) cur.plans = out; else delete cur.plans; d.addons[addon] = cur; } else d.plans = out; await this.saveDraft(); ov.remove(); UI.toast('حُفظت المدد والأسعار كمسودة. اضغط «🚀 نشر للجميع» ليراها العملاء', 'success', 5000); this.body();
      });
    },
    async ownerKeyApi() { try { const k = await Sync.deviceKey(false), sv = await Store.get(K_APIK); if (k && sv) return await Sec.open(k, sv); } catch (_) { /* لا شيء */ } return null; },
    reqview: 'new',
    async loadReq() {
      const box = document.getElementById('ctl-req'); if (!box) return; const key = await this.ownerKeyApi(), base = this.draft.api, done = this.reqview === 'done';
      if (!base || !key) { box.innerHTML = '<p class="muted">اضبط رابط الواجهة ومفتاح المالك من تبويب «الرسائل والإحصاءات» لاستقبال الطلبات مباشرة.</p>'; return; }
      const r = await this.call('/v1/admin/subreq?view=' + (done ? 'done' : 'new'), { base, key }); if (!r) { box.innerHTML = '<p class="muted">تعذّر الاتصال.</p>'; return; }
      this._req = r.items;
      const clear = done && r.items.length ? '<div class="ctl-bar"><button class="btn btn-sm btn-danger" data-c="reqclear">🧹 حذف كل المعالَج</button></div>' : '';
      box.innerHTML = clear + (r.items.length ? r.items.map((x) => { const pl = this.plansFor(x.addon).find((p) => p.id === x.plan) || {}; return `<div class="ctl-card"><header><strong>${E(x.name)}</strong> ${x.kind === 'buy' ? `<span class="badge">💳 ${E(x.pm)}</span> <span class="badge">${E(x.itemname || x.item)}${x.qty > 1 ? ' × ' + E(x.qty) : ''}</span>` : `<span class="badge">${E(x.addon === '*' ? 'كل الإضافات' : x.addon)}</span> <span class="badge">${E((pl.label || x.plan || '') + (pl.price ? ' — ' + pl.price : ''))}</span>`} <span class="badge">${x.status === 'new' ? 'جديد' : x.status === 'approved' ? 'مقبول' : 'مرفوض'}</span><small>${fmt(x.ts)}</small></header><p dir="auto">📞 ${E(x.phone)} ${x.email ? '✉️ ' + E(x.email) : ''}\nمعرّف الحساب: ${E(x.aid)}\n${E(x.proof || '')}</p>${/^data:image\/(jpeg|png|webp);base64,/.test(x.proofimg || '') ? `<img class="comm-img" alt="إيصال" src="${E(x.proofimg)}">` : ''}${x.status === 'new' ? `<footer><button class="btn btn-sm btn-primary" data-c="approve" data-id="${x.id}">${x.kind === 'buy' ? "✅ قبول وإرسال" : "✅ قبول وإصدار رمز"}</button><button class="btn btn-sm" data-c="reject" data-id="${x.id}">رفض</button></footer>` : `<footer><button class="btn btn-sm btn-danger" data-c="reqdel" data-id="${x.id}" data-st="${x.status}">🗑 حذف الطلب</button></footer>`}</div>`; }).join('') : `<p class="muted">${done ? 'لا طلبات معالَجة.' : 'لا طلبات جديدة ✅'}</p>`);
    },
    async decide(id, ok) {
      const x = (this._req || []).find((q) => String(q.id) === String(id)); if (!x) return; const key = await this.ownerKeyApi(), base = this.draft.api; if (!base || !key) return;
      let code = '', note = '';
      if (ok && x.kind === 'buy' && /^pkg:/.test(x.item)) {
        const g = await Commerce._owner('/cards', 'POST', { pkg: x.item.slice(4), qty: Math.min(100, Math.max(1, x.qty || 1) + Commerce.bulkFree(Math.max(1, x.qty || 1))) });
        if (!g.ok || !g.cards || !g.cards.length) return UI.toast(g.error || 'تعذّر إصدار الكروت', 'error'); code = g.cards.map((k) => k.pin).join(',');
      } else if (ok) {
        const pl = this.plansFor(x.addon).find((p) => p.id === x.plan), a = await this.issue({ u: x.name, n: x.aid, a: x.addon, days: pl ? pl.days : 30, quiet: true }); if (!a) return; code = a.code;
      } else { const v = await UI.prompt('سبب الرفض (يصل للمشترك)', { label: 'السبب' }); if (v === null) return; note = v; }
      const r = await this.call('/v1/admin/subreq/' + x.id, { method: 'POST', base, key, body: { status: ok ? 'approved' : 'rejected', code, note } });
      if (!r || !r.ok) return UI.toast('تعذّر الحفظ على الخادم', 'error');
      UI.toast(ok ? '✅ قُبل؛ سيُفعَّل عند المشترك تلقائياً. وانشر القناة ليصل الإيقاف/التجديد' : 'رُفض', 'success');
      if (ok) UI.dialog({ title: 'أرسله أيضاً بطريقتك', message: 'وصل الرمز للمشترك عبر التطبيق تلقائياً. يمكنك إرساله بوسيلة أخرى:', okText: 'مشاركة', cancelText: 'إغلاق', fields: [{ id: 'c', type: 'textarea', rows: 4, mono: true, value: code }] }).then((v) => { if (v) { const t = 'رمز اشتراكك في العيسائي برو:\n' + code, ph = String(x.phone).replace(/[^\d]/g, ''); window.open('https://wa.me/' + ph + '?text=' + encodeURIComponent(t), '_blank', 'noopener'); } });
      // بعد القرار ينتقل الطلب تلقائياً إلى «المعالَجة»؛ نسأل إن كان يريد حذفه نهائياً حتى لا تزدحم القائمة
      const del = await UI.dialog({ title: ok ? 'تم القبول ✅' : 'تم الرفض', message: 'هل تريد حذف هذا الطلب نهائياً؟' + (ok ? '\nتنبيه: المشترك يستلم الرمز تلقائياً عند فتح التطبيق؛ فاحذفه بعد التأكد من وصوله أو بعد إرسال الرمز له بنفسك.' : '') + '\nإن اخترت «لا» يبقى في 📦 المعالَجة.', okText: '🗑 نعم، احذفه', cancelText: '📦 لا، أرشفه' });
      if (del) await this.call('/v1/admin/subreq/' + x.id, { method: 'POST', base, key, body: { del: true } });
      this.loadReq();
    },
    showCode(x) {
      UI.dialog({ title: 'رمز ' + x.u, message: 'معرّف الرمز: ' + x.i + '\nأرسل الرمز للمشترك ليلصقه عند فتح الإضافة.', okText: 'نسخ ومشاركة', cancelText: 'إغلاق', fields: [{ id: 'c', type: 'textarea', rows: 5, mono: true, value: x.code }] }).then((r) => { if (r) this.share('رمز اشتراكك في العيسائي برو:\n' + x.code); });
    },

    // ---------- النشر ----------
    async publish() {
      if (this._busy) return; this._busy = true;
      try {
        const d = this.draft; const r = prune(d); d.seq = (d.seq || 0) + 1; d.updated = Date.now();
        const out = this.out();
        const tok = await this.getToken();
        if (!tok) { this.save('channel.json', JSON.stringify(out, null, 1)); await this.saveDraft(); this.panel(this.pv); return UI.toast('نُزّل الملف. ارفعه إلى ' + d.pubset.path + ' في المستودع (أو أدخل رمز GitHub للنشر المباشر)', 'info'); }
        const p = d.pubset, base = 'https://api.github.com/repos/' + p.owner + '/' + p.repo + '/contents/' + p.path.split('/').map(encodeURIComponent).join('/');
        const H = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + tok, 'X-GitHub-Api-Version': '2022-11-28' };
        let sha; const g = await fetch(base + '?ref=' + encodeURIComponent(p.branch), { headers: H, cache: 'no-store' });
        if (g.ok) sha = (await g.json()).sha; else if (g.status !== 404) throw new Error(g.status === 401 ? 'رمز GitHub غير صالح' : 'تعذّر الوصول للمستودع (' + g.status + ')');
        const put = await fetch(base, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ message: 'channel: seq ' + d.seq, branch: p.branch, sha, content: Sec.textToB64(JSON.stringify(out, null, 1)) }) });
        if (!put.ok) throw new Error(put.status === 403 || put.status === 404 ? 'الرمز لا يملك صلاحية الكتابة على المستودع' : 'فشل النشر (' + put.status + ')');
        this.ch = clone(out); await Store.set(K_CH, this.ch); await this.saveDraft(); this.badge(); this.panel(this.pv);
        UI.toast(`🚀 نُشر (أُرشف ${r.arch}، حُذف ${r.del}). يصل المستخدمين خلال دقائق`, 'success');
      } catch (e) { this.draft.seq = Math.max(0, (this.draft.seq || 1) - 1); UI.toast(String(e.message || 'فشل النشر'), 'error'); } finally { this._busy = false; }
    },
    out() { const d = this.draft, o = clone(d); delete o.pubset; delete o.issued; delete o.folders; o.items.forEach((i) => { delete i.folder; }); return o; },
    download() { this.save('channel.json', JSON.stringify(this.out(), null, 1)); },
    async getToken() { try { const k = await Sync.deviceKey(false), s = await Store.get(K_TOK); if (k && s) return await Sec.open(k, s); } catch (_) { /* لا شيء */ } return null; },
    async setToken() {
      const v = await UI.dialog({ title: 'رمز GitHub للنشر', message: 'رمز بصلاحية الكتابة على مستودع الموقع فقط. يُحفظ مشفّراً على هذا الجهاز ولا يظهر ولا يدخل النسخ الاحتياطية. اتركه فارغاً لحذفه.', okText: 'حفظ', fields: [{ id: 't', label: 'الرمز', type: 'password', autocomplete: 'off' }] });
      if (!v) return;
      if (!v.t.trim()) { await Store.del(K_TOK); return UI.toast('حُذف الرمز', 'success'); }
      if (!/^[\w-]{20,255}$/.test(v.t.trim())) return UI.toast('صيغة الرمز غير صحيحة', 'error');
      try { const k = await Sync.deviceKey(true); if (!k) return UI.toast('التخزين المشفّر غير متاح في هذا المتصفح', 'error'); await Store.set(K_TOK, await Sec.seal(k, v.t.trim())); UI.toast('تم حفظ الرمز مشفّراً', 'success'); } catch (_) { UI.toast('تعذّر الحفظ', 'error'); }
    },
    async loadLocalProv() {
      try { const k = await Sync.deviceKey(false), sv = await Store.get(K_PROV); if (k && sv) return JSON.parse(await Sec.open(k, sv)); } catch (_) { /* لا شيء */ }
      return null;
    },
    async saveLocalProv(cfg) {
      const k = await Sync.deviceKey(true);
      if (!k) return false;
      await Store.set(K_PROV, await Sec.seal(k, JSON.stringify(cfg)));
      return true;
    },
    async syncPendingProviders() {
      try {
        const base = (this.draft && this.draft.api) || this.api();
        if (!base) return false;
        const lp = await this.loadLocalProv();
        if (!lp || !lp.pendSync) return false;
        const key = await this.ownerKeyApi();
        if (!key) return false;
        const x = await this.fetchApi('/v1/admin/providers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify({ email: lp.email, sms: lp.sms, google: lp.google }),
        }, 8000, base);
        const res = x && x.r.ok ? await x.r.json().catch(() => null) : null;
        if (!res || !res.ok) return false;
        lp.pendSync = false;
        lp.syncedAt = Date.now();
        await this.saveLocalProv(lp);
        if (window.Community) Community._prov = { email: !!(res.email && res.email.ready), sms: !!(res.sms && res.sms.ready), google: !!(res.google && res.google.ready), googleClientId: (res.google && res.google.ready && res.google.clientId) || '' };
        return true;
      } catch (_) { return false; }
    },
    /** إعدادات مزودي التحقق الديناميكية للمالك (SMS / البريد الإلكتروني / Google) دون تعديل الكود */
    async provDialog() {
      const base = (this.draft && this.draft.api) || this.api() || '';
      let key = await this.ownerKeyApi();
      const local = (await this.loadLocalProv()) || {};
      const em0 = local.email || {}, sm0 = local.sms || {}, gg0 = local.google || { clientId: (this.ch && this.ch.gdriveClient) || '' };
      const srvHas = { eKey: false, eAuth: false, sTok: false, sAuth: false, envMail: false };
      const dirty = new Set(), manualToggle = new Set();
      const orig = typeof location !== 'undefined' && /^https?:\/\//.test(location.origin || '') ? location.origin : '';

      const root = document.getElementById('dialog-root'), ov = document.createElement('div'); ov.className = 'dialog-overlay';
      ov.innerHTML = `<form class="dialog" role="dialog" aria-modal="true" aria-label="إعدادات مزودي التحقق" style="max-width:560px;max-height:92dvh;overflow:auto">
        <h3>🧩 إعدادات مزودي التحقق للمالك</h3>
        <p class="muted sm">أدخل مفاتيح الخدمات أدناه ثم اضغط «حفظ وتفعيل» فتعمل فوراً للجميع. عند لصق أي مفتاح يتفعّل خياره تلقائياً.</p>
        <div class="ctl-card" id="prov-net" role="status" style="margin:8px 0"></div>

        <div class="prov-sec">
          <h4><span>📧 البريد الإلكتروني (رمز 6 أرقام)</span><span class="badge" data-pb="e">⚪ غير مفعل</span></h4>
          <p class="muted sm">من <b>resend.com ← API Keys</b> أنشئ مفتاحاً (يبدأ بـ <code dir="ltr">re_</code>) وبريد المرسل (مثل <code dir="ltr">onboarding@resend.dev</code> للتجربة أو بريد نطاقك)، أو اربط Webhook HTTPS.</p>
          <label class="comm-ddi"><input type="checkbox" name="e_on"${em0.on ? ' checked' : ''}> <span>تفعيل التحقق عبر البريد الإلكتروني</span></label>
          <label class="lbl">طريقة الإرسال</label>
          <select class="field" name="e_mode"><option value="resend"${em0.mode === 'webhook' ? '' : ' selected'}>Resend API (مباشر)</option><option value="webhook"${em0.mode === 'webhook' ? ' selected' : ''}>Webhook / بوابة HTTPS مخصصة</option></select>
          <label class="lbl">بريد المرسل (From)</label>
          <input class="field" name="e_from" dir="ltr" maxlength="120" placeholder="Alaisai Pro <noreply@yourdomain.com>" value="${E(em0.from || '')}">
          <div data-eb="resend"${em0.mode === 'webhook' ? ' hidden' : ''}>
            <label class="lbl">مفتاح Resend API Key <span data-sh="eKey"></span></label>
            <input class="field" name="e_key" type="password" dir="ltr" maxlength="300" autocomplete="off" placeholder="${em0.apiKey ? '•••••••• (محفوظ — اتركه فارغاً للإبقاء)' : 're_xxxxxxxxx'}">
          </div>
          <div data-eb="webhook"${em0.mode === 'webhook' ? '' : ' hidden'}>
            <label class="lbl">رابط Webhook البريد (HTTPS)</label>
            <input class="field" name="e_url" dir="ltr" maxlength="300" placeholder="https://example.com/send-email" value="${E(em0.url || '')}">
            <label class="lbl">ترويسة التفويض Authorization <span data-sh="eAuth"></span></label>
            <input class="field" name="e_auth" type="password" dir="ltr" maxlength="300" autocomplete="off" placeholder="${em0.authHeader ? '•••••••• (محفوظ — اتركه فارغاً للإبقاء)' : 'Bearer xxx (اختياري)'}">
          </div>
        </div>

        <div class="prov-sec">
          <h4><span>📱 الرسائل النصية SMS (رمز 6 أرقام)</span><span class="badge" data-pb="s">⚪ غير مفعل</span></h4>
          <p class="muted sm">من لوحة <b>Twilio</b> (<code dir="ltr">console.twilio.com</code>) انسخ Account SID (يبدأ بـ <code dir="ltr">AC</code>) وAuth Token ورقم المرسل، أو استخدم بوابة SMS عبر Webhook HTTPS.</p>
          <label class="comm-ddi"><input type="checkbox" name="s_on"${sm0.on ? ' checked' : ''}> <span>تفعيل التحقق عبر الرسائل النصية (SMS)</span></label>
          <label class="lbl">مزود SMS</label>
          <select class="field" name="s_mode"><option value="twilio"${sm0.mode === 'webhook' ? '' : ' selected'}>Twilio SMS API</option><option value="webhook"${sm0.mode === 'webhook' ? ' selected' : ''}>بوابة SMS / Webhook HTTPS</option></select>
          <label class="lbl">رقم أو اسم المرسل (From)</label>
          <input class="field" name="s_from" dir="ltr" maxlength="40" placeholder="+1234567890 أو AlaisaiPro" value="${E(sm0.from || '')}">
          <div data-sb="twilio"${sm0.mode === 'webhook' ? ' hidden' : ''}>
            <label class="lbl">Twilio Account SID</label>
            <input class="field" name="s_sid" dir="ltr" maxlength="120" placeholder="ACxxxxxxxxxxxxxxxx" value="${E(sm0.accountSid || '')}">
            <label class="lbl">Twilio Auth Token <span data-sh="sTok"></span></label>
            <input class="field" name="s_tok" type="password" dir="ltr" maxlength="300" autocomplete="off" placeholder="${sm0.authToken ? '•••••••• (محفوظ — اتركه فارغاً للإبقاء)' : 'أدخل Auth Token'}">
          </div>
          <div data-sb="webhook"${sm0.mode === 'webhook' ? '' : ' hidden'}>
            <label class="lbl">رابط Webhook SMS (HTTPS)</label>
            <input class="field" name="s_url" dir="ltr" maxlength="300" placeholder="https://example.com/send-sms" value="${E(sm0.url || '')}">
            <label class="lbl">ترويسة التفويض Authorization <span data-sh="sAuth"></span></label>
            <input class="field" name="s_auth" type="password" dir="ltr" maxlength="300" autocomplete="off" placeholder="${sm0.authHeader ? '•••••••• (محفوظ — اتركه فارغاً للإبقاء)' : 'Bearer xxx (اختياري)'}">
          </div>
        </div>

        <div class="prov-sec">
          <h4><span>🌐 حساب Google (دخول وتحقق)</span><span class="badge" data-pb="g">⚪ غير مفعل</span></h4>
          <p class="muted sm">من <b>Google Cloud Console ← Credentials</b> أنشئ <b>OAuth 2.0 Client ID (Web application)</b>${orig ? ` وأضف النطاق التالي في <b dir="ltr">Authorized JavaScript origins</b>: <code dir="ltr">${E(orig)}</code> <button type="button" class="btn btn-sm" data-copy-orig>📋 نسخ النطاق</button>` : ''}.</p>
          <label class="comm-ddi"><input type="checkbox" name="g_on"${gg0.on ? ' checked' : ''}> <span>تفعيل تسجيل الدخول والتحقق بحساب Google</span></label>
          <label class="lbl">Google OAuth Client ID</label>
          <input class="field" name="g_cid" dir="ltr" maxlength="200" placeholder="1234567890-abc.apps.googleusercontent.com" value="${E(gg0.clientId || '')}">
        </div>

        <div class="dialog-err" role="alert"></div>
        <div class="dialog-actions">
          <button type="submit" class="btn btn-primary">💾 حفظ وتفعيل تلقائي</button>
          <button type="button" class="btn" data-px="x">إغلاق</button>
        </div>
      </form>`;
      root.appendChild(ov);
      const form = ov.querySelector('form'), f = form.elements, netBox = ov.querySelector('#prov-net');
      const setSavedTag = (k, yes) => {
        const s = ov.querySelector(`[data-sh="${k}"]`);
        if (s) s.innerHTML = yes ? '<span class="badge">محفوظ</span>' : '';
      };
      const hasEKey = () => !!(f.e_key.value.trim() || srvHas.eKey || em0.apiKey);
      const hasEAuth = () => !!(f.e_auth.value.trim() || srvHas.eAuth || em0.authHeader);
      const hasSTok = () => !!(f.s_tok.value.trim() || srvHas.sTok || sm0.authToken);
      const hasSAuth = () => !!(f.s_auth.value.trim() || srvHas.sAuth || sm0.authHeader);

      const syncMode = () => {
        ov.querySelectorAll('[data-eb]').forEach((el) => { el.hidden = el.dataset.eb !== f.e_mode.value; });
        ov.querySelectorAll('[data-sb]').forEach((el) => { el.hidden = el.dataset.sb !== f.s_mode.value; });
      };
      const refreshBadges = () => {
        setSavedTag('eKey', hasEKey());
        setSavedTag('eAuth', hasEAuth());
        setSavedTag('sTok', hasSTok());
        setSavedTag('sAuth', hasSAuth());
        const eOk = f.e_on.checked && (f.e_mode.value === 'webhook' ? /^https:\/\/[^\s"'<>]{4,300}$/.test(f.e_url.value.trim()) : (hasEKey() && !!f.e_from.value.trim()));
        const sOk = f.s_on.checked && (f.s_mode.value === 'webhook' ? /^https:\/\/[^\s"'<>]{4,300}$/.test(f.s_url.value.trim()) : (!!f.s_sid.value.trim() && hasSTok() && !!f.s_from.value.trim()));
        const gOk = f.g_on.checked && !!f.g_cid.value.trim();
        const pb = (k, on, ok) => {
          const b = ov.querySelector(`[data-pb="${k}"]`);
          if (b) b.textContent = ok ? '✅ جاهز ومفعل' : on ? '⚠️ أكمل الحقول' : '⚪ غير مفعل';
        };
        pb('e', f.e_on.checked, eOk);
        pb('s', f.s_on.checked, sOk);
        pb('g', f.g_on.checked, gOk);
      };
      const autoCheck = (name) => {
        if (name === 'e_key' || name === 'e_url') {
          if (!manualToggle.has('e') && f[name].value.trim()) f.e_on.checked = true;
        } else if (name === 's_sid' || name === 's_tok' || name === 's_url') {
          if (!manualToggle.has('s') && f[name].value.trim()) f.s_on.checked = true;
        } else if (name === 'g_cid') {
          if (!manualToggle.has('g') && f.g_cid.value.trim()) f.g_on.checked = true;
        }
      };

      const renderBanner = (cls, html) => {
        netBox.className = 'ctl-card ' + (cls || '');
        netBox.innerHTML = html;
        const kb = netBox.querySelector('[data-prov-key]');
        if (kb) kb.onclick = async () => {
          if (await this.ownerUnlock()) {
            key = await this.ownerKeyApi();
            probeServer();
          }
        };
      };

      const probeServer = async () => {
        if (!base) {
          renderBanner('v-warn', '<strong>💾 وضع الحفظ المحلي</strong><p class="sm">رابط الواجهة الخلفية غير مضبوط بعد. احفظ مفاتيحك مشفّرة هنا وسيتفعّل الإرسال تلقائياً فور ضبط رابط الخادم.</p>');
          return;
        }
        if (!key) {
          renderBanner('v-warn', '<strong>🔐 مفتاح المالك غير مفعّل</strong><p class="sm">يمكنك تعبئة الحقول وحفظها محلياً الآن، أو إدخال مفتاح المالك للمزامنة الفورية مع الخادم.</p><button type="button" class="btn btn-sm btn-primary" data-prov-key>🔑 إدخال مفتاح المالك</button>');
          return;
        }
        renderBanner('', '<p class="muted sm">⏳ جارٍ التحقق من الاتصال بالخادم ومزامنة الحقول…</p>');
        const x = await this.fetchApi('/v1/admin/providers', { headers: { Authorization: 'Bearer ' + key } }, 8000, base);
        if (!ov.isConnected) return;
        if (!x) {
          renderBanner('v-warn', '<strong>🌐 تعذّر الوصول للخادم حالياً</strong><p class="sm">تحقق من الإنترنت أو أعد المحاولة. ستُحفظ مفاتيحك مشفّرة على الجهاز وتُزامَن تلقائياً عند توفر الاتصال.</p>');
          return;
        }
        if (x.r.status === 401 || x.r.status === 403) {
          renderBanner('danger', '<strong>🔐 مفتاح المالك غير مطابق للخادم</strong><p class="sm">تأكد من أن المفتاح المحفوظ يطابق <code dir="ltr">OWNER_KEY</code> في Cloudflare Worker.</p><button type="button" class="btn btn-sm btn-primary" data-prov-key>🔑 تحديث مفتاح المالك</button>');
          return;
        }
        if (x.r.status === 404) {
          renderBanner('v-warn', '<strong>ℹ️ الخادم النشط يحتاج تحديث <code dir="ltr">worker.js</code></strong><p class="sm">مسار مزودي التحقق الديناميكي غير منشور على الخادم بعد. يمكنك إدخال مفاتيحك وحفظها مشفّرة الآن، وبمجرد نشر أحدث ملف <code dir="ltr">tools/worker/worker.js</code> على Cloudflare ستصلها وتعمل تلقائياً.</p>');
          return;
        }
        const pv = await x.r.json().catch(() => null);
        if (!x.r.ok || !pv) {
          renderBanner('v-warn', `<strong>⚠️ استجابة غير متوقعة من الخادم (${x.r.status})</strong><p class="sm">يمكنك تعديل الحقول وحفظها محلياً ثم إعادة المحاولة.</p>`);
          return;
        }
        const em = pv.email || {}, sm = pv.sms || {}, gg = pv.google || {};
        srvHas.eKey = !!em.hasKey; srvHas.eAuth = !!em.hasAuth;
        srvHas.sTok = !!sm.hasToken; srvHas.sAuth = !!sm.hasAuth;
        srvHas.envMail = !!pv.envMail;
        const setIfClean = (name, val, isBool) => {
          if (dirty.has(name)) return;
          if (isBool) f[name].checked = !!val;
          else if (val !== undefined && val !== null && val !== '') f[name].value = val;
        };
        if (!manualToggle.has('e')) setIfClean('e_on', em.on, true);
        setIfClean('e_mode', em.mode || 'resend');
        setIfClean('e_from', em.from);
        setIfClean('e_url', em.url);
        if (!manualToggle.has('s')) setIfClean('s_on', sm.on, true);
        setIfClean('s_mode', sm.mode || 'twilio');
        setIfClean('s_from', sm.from);
        setIfClean('s_sid', sm.accountSid);
        setIfClean('s_url', sm.url);
        if (!manualToggle.has('g')) setIfClean('g_on', gg.on, true);
        setIfClean('g_cid', gg.clientId);
        syncMode();
        refreshBadges();
        renderBanner('v-ok', `<strong>✅ متصل بالخادم</strong><p class="sm">أدخل أو حدّث أي مفتاح ثم اضغط «حفظ وتفعيل تلقائي» ليصبح جاهزاً لجميع المستخدمين فوراً.${local.pendSync ? ' (لديك إعدادات محلية جاهزة للمزامنة)' : ''}</p>`);
      };

      form.addEventListener('input', (e) => {
        const t = e.target; if (!t || !t.name) return;
        dirty.add(t.name);
        autoCheck(t.name);
        refreshBadges();
      });
      form.addEventListener('change', (e) => {
        const t = e.target; if (!t || !t.name) return;
        dirty.add(t.name);
        if (t.name === 'e_on') manualToggle.add('e');
        if (t.name === 's_on') manualToggle.add('s');
        if (t.name === 'g_on') manualToggle.add('g');
        syncMode();
        refreshBadges();
      });
      const copyBtn = ov.querySelector('[data-copy-orig]');
      if (copyBtn) copyBtn.onclick = async () => { try { await navigator.clipboard.writeText(orig); UI.toast('تم نسخ النطاق', 'success'); } catch (_) { this.share(orig); } };
      form.querySelector('[data-px=x]').onclick = () => ov.remove();
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ov.remove(); } });

      syncMode();
      refreshBadges();
      probeServer();

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = form.querySelector('.dialog-err'); errEl.textContent = '';
        const fail = (msg, el) => { errEl.textContent = msg; if (el && el.focus) el.focus(); };
        if (f.e_on.checked) {
          if (f.e_mode.value === 'webhook') {
            if (!/^https:\/\/[^\s"'<>]{4,300}$/.test(f.e_url.value.trim())) return fail('أدخل رابط Webhook صحيح يبدأ بـ https:// لتفعيل البريد الإلكتروني', f.e_url);
          } else {
            if (!hasEKey()) return fail('أدخل مفتاح Resend API Key (يبدأ بـ re_) لتفعيل البريد الإلكتروني', f.e_key);
            if (!f.e_from.value.trim()) return fail('أدخل بريد المرسل (From)، مثل: onboarding@resend.dev', f.e_from);
          }
        }
        if (f.s_on.checked) {
          if (f.s_mode.value === 'webhook') {
            if (!/^https:\/\/[^\s"'<>]{4,300}$/.test(f.s_url.value.trim())) return fail('أدخل رابط Webhook صحيح يبدأ بـ https:// لتفعيل SMS', f.s_url);
          } else {
            if (!f.s_sid.value.trim()) return fail('أدخل Twilio Account SID لتفعيل الرسائل النصية', f.s_sid);
            if (!hasSTok()) return fail('أدخل Twilio Auth Token لتفعيل الرسائل النصية', f.s_tok);
            if (!f.s_from.value.trim()) return fail('أدخل رقم أو اسم المرسل (From) لتفعيل الرسائل النصية', f.s_from);
          }
        }
        if (f.g_on.checked && !f.g_cid.value.trim()) return fail('أدخل Google OAuth Client ID لتفعيل الدخول بحساب Google', f.g_cid);

        const nextKey = f.e_key.value.trim() || em0.apiKey || '';
        const nextEAuth = f.e_auth.value.trim() || em0.authHeader || '';
        const nextTok = f.s_tok.value.trim() || sm0.authToken || '';
        const nextSAuth = f.s_auth.value.trim() || sm0.authHeader || '';
        const payload = {
          email: {
            on: !!f.e_on.checked,
            mode: f.e_mode.value,
            from: f.e_from.value.trim(),
            url: f.e_url.value.trim(),
            ...(f.e_key.value.trim() ? { apiKey: f.e_key.value.trim() } : (!srvHas.eKey && em0.apiKey ? { apiKey: em0.apiKey } : {})),
            ...(f.e_auth.value.trim() ? { authHeader: f.e_auth.value.trim() } : (!srvHas.eAuth && em0.authHeader ? { authHeader: em0.authHeader } : {})),
          },
          sms: {
            on: !!f.s_on.checked,
            mode: f.s_mode.value,
            accountSid: f.s_sid.value.trim(),
            from: f.s_from.value.trim(),
            url: f.s_url.value.trim(),
            ...(f.s_tok.value.trim() ? { authToken: f.s_tok.value.trim() } : (!srvHas.sTok && sm0.authToken ? { authToken: sm0.authToken } : {})),
            ...(f.s_auth.value.trim() ? { authHeader: f.s_auth.value.trim() } : (!srvHas.sAuth && sm0.authHeader ? { authHeader: sm0.authHeader } : {})),
          },
          google: {
            on: !!f.g_on.checked,
            clientId: f.g_cid.value.trim(),
          },
        };
        const localCfg = {
          email: Object.assign({}, payload.email, nextKey ? { apiKey: nextKey } : {}, nextEAuth ? { authHeader: nextEAuth } : {}),
          sms: Object.assign({}, payload.sms, nextTok ? { authToken: nextTok } : {}, nextSAuth ? { authHeader: nextSAuth } : {}),
          google: payload.google,
          pendSync: true,
          savedAt: Date.now(),
        };
        try { await this.saveLocalProv(localCfg); } catch (_) { /* لا شيء */ }

        if (base && key) {
          const x = await this.fetchApi('/v1/admin/providers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
            body: JSON.stringify(payload),
          }, 10000, base);
          const res = x ? await x.r.json().catch(() => null) : null;
          if (x && x.r.ok && res && res.ok) {
            localCfg.pendSync = false;
            try { await this.saveLocalProv(localCfg); } catch (_) { /* لا شيء */ }
            if (window.Community) Community._prov = { email: !!(res.email && res.email.ready), sms: !!(res.sms && res.sms.ready), google: !!(res.google && res.google.ready), googleClientId: (res.google && res.google.ready && res.google.clientId) || '' };
            UI.toast('✅ تم حفظ إعدادات مزودي التحقق وتفعيلها تلقائياً', 'success', 5000);
            ov.remove();
            return;
          }
          if (x && (x.r.status === 401 || x.r.status === 403)) {
            errEl.textContent = 'حُفظت الحقول مشفّرة على جهازك، لكن مفتاح المالك لا يطابق الخادم (OWNER_KEY). حدّث المفتاح بالأعلى ثم أعد الحفظ.';
            return;
          }
          if (x && x.r.status === 400 && res && res.error) {
            errEl.textContent = res.error;
            return;
          }
        }
        UI.toast('💾 حُفظت الإعدادات مشفّرة على جهازك وستُفعَّل على الخادم تلقائياً بمجرد توفره/تحديثه', 'success', 6000);
        ov.remove();
      });
    },
    save(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); },
    pick(accept) { return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => res(i.files[0] || null); i.click(); }); },
    prune,
  };
  window.Control = Control;
})();
