/* مشغّل الفيديو الذكي (يُحمَّل مع المنصة عند الحاجة):
 *  • الصوت: إذا فعّلتَه في مقطع يستمر في التالية، ويتوقف فقط إذا كتمتَه أنت من أي مقطع.
 *  • تحميل مسبق ذكي: دفعة (20 مقطعاً افتراضياً) تبدأ بالأخف حجماً فيجهز الأول فوراً وتكتمل البقية أثناء المشاهدة.
 *  • ذاكرة مؤقتة على الجهاز (Cache Storage): تُحذف الأقدم تلقائياً فوق الحد (50–80 مقطعاً) ولا تنزل عن 50 مقطعاً،
 *    والمقاطع «المثبّتة» محفوظة دائماً ولا تُحسب. نسخة من آخر قائمة منشورات للتصفح دون اتصال.
 *  • ملء الشاشة مع التمرير للمقطع التالي (مثل الريلز) وأدوات تفاعل: إعجاب، تعليق، مشاركة، تنزيل، سرعة، تثبيت للمشاهدة دون إنترنت.
 *  • الجودة: الملف المرفوع واحد، فخيار «الجودة» هنا يضبط سلوك التشغيل والتحميل (توفير بيانات / تلقائي / أعلى جودة). */
(function () {
  'use strict';
  if (window.Vid) return;
  const MB = 1048576, CN = 'alaisai-vid', PK = 'alaisai_vprefs', IK = 'alaisai_vidx', FLOOR = 50, BYTE_CAP = 700 * MB, PIN_CAP = 300 * MB;
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) { /* لا شيء */ } return null; };
  const E = (s) => (window.UI && UI.esc ? UI.esc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const CSS = `.vwrap{position:relative;margin:8px 0;border-radius:12px;overflow:hidden;background:#000}.vwrap .comm-vid{display:block;width:100%;max-height:520px;margin:0;border-radius:0;object-fit:contain}
.vb{position:absolute;z-index:2;width:38px;height:38px;border-radius:50%;border:0;background:rgba(0,0,0,.55);color:#fff;font-size:1.05rem;cursor:pointer;display:grid;place-items:center}.vb-snd{inset-block-end:10px;inset-inline-start:10px}.vb-exp{inset-block-end:10px;inset-inline-end:10px}
.comm-vsz.ready{background:rgba(16,185,129,.9);color:#fff}
.vr-ov{position:fixed;inset:0;z-index:1400;background:#000;color:#fff;display:flex;flex-direction:column;direction:rtl}
.vr-top{position:absolute;z-index:5;inset-inline:0;top:0;display:flex;gap:8px;align-items:center;padding:calc(env(safe-area-inset-top,0px) + 8px) 10px 8px;background:linear-gradient(#000a,#0000)}.vr-top .sp{flex:1}
.vr-btn{min-width:42px;height:42px;padding:0 10px;border-radius:21px;border:0;background:rgba(255,255,255,.16);color:#fff;font:inherit;font-size:1rem;cursor:pointer;backdrop-filter:blur(6px)}.vr-btn.on{background:rgba(124,58,237,.85)}
.vr-list{flex:1;overflow-y:scroll;scroll-snap-type:y mandatory;overscroll-behavior:contain;scrollbar-width:none}.vr-list::-webkit-scrollbar{display:none}
.vr-it{position:relative;height:100%;min-height:100dvh;scroll-snap-align:start;scroll-snap-stop:always;display:grid;place-items:center;background:#000}
.vr-it video,.vr-it .vr-poster{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000}.vr-it .vr-poster{filter:blur(0)}
.vr-side{position:absolute;z-index:4;inset-inline-start:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 90px);display:flex;flex-direction:column;gap:12px;align-items:center}
.vr-side button{width:48px;min-height:48px;border-radius:24px;border:0;background:rgba(0,0,0,.5);color:#fff;font-size:1.2rem;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px 0}.vr-side small{font-size:.7rem;line-height:1}.vr-side .on{background:rgba(236,72,153,.85)}
.vr-info{position:absolute;z-index:4;inset-inline:12px 76px;bottom:calc(env(safe-area-inset-bottom,0px) + 54px);text-shadow:0 1px 4px #000;pointer-events:none}.vr-info p{margin:4px 0 0;font-size:.9rem;max-height:3.6em;overflow:hidden}
.vr-seek{position:absolute;z-index:5;inset-inline:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);width:calc(100% - 20px);accent-color:#a78bfa}
.vr-load{position:absolute;z-index:3;font-size:2rem;opacity:.9;pointer-events:none}.vr-load[hidden]{display:none}
.vr-hint{position:absolute;z-index:5;inset-inline:0;bottom:calc(env(safe-area-inset-bottom,0px) + 120px);text-align:center;font-size:.85rem;opacity:.8;pointer-events:none}
.vs-row{display:flex;gap:8px;align-items:center;justify-content:space-between;margin:10px 0}.vs-row label{flex:1}`;
  const Vid = {
    prefs: Object.assign({ sound: false, q: 'auto', max: 60, batch: 20, next: true, speed: 1 }, (() => { try { return JSON.parse(ls(PK) || '{}'); } catch (_) { return {}; } })()),
    queue: [], busy: new Set(), stopped: false, _p: false, urls: new Map(),
    save() { ls(PK, JSON.stringify(this.prefs)); },
    css() { if (document.getElementById('vid-css')) return; const s = document.createElement('style'); s.id = 'vid-css'; s.textContent = CSS; document.head.appendChild(s); },

    // ---------- سياسة الجودة ----------
    tier() {
      const c = navigator.connection || {}, slow = /(^|-)2g$|^3g$/.test(c.effectiveType || ''), q = this.prefs.q, b = Math.max(1, Math.min(30, +this.prefs.batch || 20));
      if (q === 'save' || c.saveData) return { auto: 0, pre: false, batch: 0, conc: 1, cap: 0, each: 0 };
      if (q === 'high') return { auto: 25 * MB, pre: true, batch: b, conc: 3, cap: 150 * MB, each: 60 * MB };
      return { auto: slow ? MB : 3 * MB, pre: true, batch: slow ? Math.min(8, b) : b, conc: slow ? 1 : 2, cap: slow ? 20 * MB : 60 * MB, each: slow ? 3 * MB : 25 * MB };
    },
    /** هل يبدأ المقطع تلقائياً أثناء التمرير؟ (المحفوظ على الجهاز يبدأ دائماً ما لم يكن «توفير بيانات») */
    canAuto(el) { const t = this.tier(); if (!t.auto) return false; if (this.has(el.dataset.id)) return true; return el.dataset.mode === 'r2' || +el.dataset.size <= t.auto; },

    // ---------- الذاكرة المؤقتة (Cache Storage + فهرس صغير) ----------
    idx() { try { return JSON.parse(ls(IK) || '{}'); } catch (_) { return {}; } },
    setIdx(o) { ls(IK, JSON.stringify(o)); },
    has(id) { return !!this.idx()[id]; },
    async get(id) {
      if (!('caches' in window)) return null;
      try { const c = await caches.open(CN), r = await c.match('vid/' + id); if (!r) { const x = this.idx(); if (x[id]) { delete x[id]; this.setIdx(x); } return null; } const x = this.idx(); if (x[id]) { x[id].t = Date.now(); this.setIdx(x); } return await r.blob(); } catch (_) { return null; }
    },
    async put(id, blob, meta) {
      if (!('caches' in window) || !blob || !blob.size) return;
      try {
        const c = await caches.open(CN); await c.put('vid/' + id, new Response(blob, { headers: { 'content-type': blob.type || 'video/mp4' } }));
        const x = this.idx(); x[id] = { t: Date.now(), s: blob.size, pin: (x[id] && x[id].pin) || 0, n: (meta && meta.name) || '' }; this.setIdx(x); await this.trim(); this.mark(id, 'ok');
      } catch (_) { /* الذاكرة ممتلئة أو غير متاحة: نكمل بلا حفظ */ }
    },
    /** يحذف الأقدم (غير المثبّت) عند تجاوز الحد، ولا ينزل عن 50 مقطعاً إلا لتجاوز سقف الحجم الأقصى */
    async trim() {
      const x = this.idx(), un = Object.keys(x).filter((k) => !x[k].pin).sort((a, b) => x[a].t - x[b].t); let n = un.length, bytes = un.reduce((s, k) => s + x[k].s, 0); const dead = [];
      while (un.length && (n > Math.max(FLOOR, +this.prefs.max || 60) || (bytes > BYTE_CAP && n > FLOOR))) { const k = un.shift(); dead.push(k); n--; bytes -= x[k].s; }
      if (!dead.length) return; const c = await caches.open(CN); for (const k of dead) { await c.delete('vid/' + k); delete x[k]; this.drop(k); } this.setIdx(x);
    },
    stats() { const x = this.idx(), k = Object.keys(x); return { n: k.length, bytes: k.reduce((s, i) => s + x[i].s, 0), pinned: k.filter((i) => x[i].pin).length }; },
    async pin(id, on) {
      const x = this.idx(); if (!x[id]) return false;
      if (on && Object.keys(x).filter((k) => x[k].pin && k !== id).reduce((s, k) => s + x[k].s, 0) + x[id].s > PIN_CAP) { UI.toast('المثبّت يتجاوز 300 م.ب؛ ألغِ تثبيت مقطع أولاً', 'warn'); return false; }
      x[id].pin = on ? 1 : 0; this.setIdx(x); if (!on) this.trim(); return true;
    },
    async clear() { try { await caches.delete(CN); } catch (_) { /* لا شيء */ } const x = this.idx(); for (const k of Object.keys(x)) if (x[k].pin) delete x[k]; this.setIdx({}); this.urls.forEach((u) => URL.revokeObjectURL(u)); this.urls.clear(); },
    drop(id) { const u = this.urls.get(id); if (u) { URL.revokeObjectURL(u); this.urls.delete(id); } },

    /** رابط تشغيل للمقطع: من الذاكرة المؤقتة أو (اختيارياً) بجلبه وتخزينه. null إن تعذّر */
    async blobUrl(id, meta, fetchIt) {
      if (this.urls.has(id)) return this.urls.get(id);
      let bl = await this.get(id);
      if (!bl && fetchIt && window.Community) { bl = await Community.fetchFile(id, { mode: meta.mode, chunks: Math.ceil((+meta.size || 0) / 262144), type: meta.type }); this.put(id, bl, meta); }
      if (!bl) return null; const u = URL.createObjectURL(bl); this.urls.set(id, u); return u;
    },

    // ---------- التحميل المسبق بالدفعات (الأخف أولاً) ----------
    plan() {
      if (!window.Community || !Community.sheet) return; const t = this.tier(); this.stopped = false; if (!t.pre || navigator.onLine === false) return;
      const cards = [...document.querySelectorAll('.comm-vp[data-id]')]; let i = cards.findIndex((c) => c.getBoundingClientRect().bottom > 0); if (i < 0) i = 0;
      let total = 0; const win = cards.slice(i, i + t.batch).map((c) => ({ id: c.dataset.id, size: +c.dataset.size || 0, mode: c.dataset.mode, type: c.dataset.type, name: c.dataset.name || '' }))
        .filter((x) => x.size > 0 && x.size <= t.each && !this.has(x.id) && !this.busy.has(x.id)).sort((a, b) => a.size - b.size).filter((x) => (total += x.size) <= t.cap);
      for (const x of win) if (!this.queue.some((q) => q.id === x.id)) this.queue.push(x);
      this.queue.sort((a, b) => a.size - b.size); this.run();
    },
    async run() {
      if (this._run) return; this._run = true; const t = this.tier();
      try {
        await Promise.all(Array.from({ length: t.conc }, async () => {
          for (;;) {
            if (this.stopped || navigator.onLine === false || document.hidden) return; const it = this.queue.shift(); if (!it) return;
            this.busy.add(it.id); this.mark(it.id, 'load');
            try { await this.blobUrl(it.id, it, true).then((u) => { if (u) { /* محفوظ في الكاش؛ نحرر الرابط المؤقت */ this.drop(it.id); } }); this.mark(it.id, 'ok'); }
            catch (_) { it.fail = (it.fail || 0) + 1; if (it.fail < 2) this.queue.push(it); this.mark(it.id, 'size'); }
            this.busy.delete(it.id);
          }
        }));
      } finally { this._run = false; }
    },
    stop() { this.stopped = true; this.queue = []; },
    /** يحدّث شارة الحجم على بطاقة الفيديو: جاهز ⚡ / جارٍ ⏬ / الحجم */
    mark(id, s) {
      document.querySelectorAll('.comm-vp[data-id="' + id + '"] .comm-vsz').forEach((l) => {
        if (s === 'ok') { l.textContent = '⚡ جاهز'; l.classList.add('ready'); } else if (s === 'load') l.textContent = '⏬'; else { l.classList.remove('ready'); l.textContent = Community.fsize(+l.closest('.comm-vp').dataset.size || 0); }
      });
    },
    refresh() { const x = this.idx(); document.querySelectorAll('.comm-vp[data-id]').forEach((c) => { if (x[c.dataset.id]) this.mark(c.dataset.id, 'ok'); }); },

    // ---------- الصوت المستمر ----------
    setSound(on) {
      this.prefs.sound = !!on; this.save(); this._p = true;
      document.querySelectorAll('video.comm-vid, video.vr-v').forEach((v) => { v._fb = false; v.muted = !on; }); this._p = false; this.icons();
    },
    icons() { document.querySelectorAll('.vb-snd, [data-r=snd]').forEach((b) => { b.textContent = this.prefs.sound ? '🔊' : '🔇'; b.setAttribute('aria-pressed', String(this.prefs.sound)); b.title = this.prefs.sound ? 'كتم الصوت' : 'تشغيل الصوت'; }); },
    /** تشغيل مع احترام تفضيل الصوت؛ إن منع المتصفح الصوت نشغّل صامتاً ونُبقي التفضيل كما هو */
    async play(v) {
      v.muted = !this.prefs.sound;
      try { await v.play(); v._fb = false; }
      catch (_) { if (!v.muted) { v._fb = true; v.muted = true; try { await v.play(); this.hint(); } catch (__) { v.controls = true; } } else v.controls = true; }
    },
    hint() { if (this._h) return; this._h = 1; UI.toast('🔇 المتصفح منع الصوت التلقائي — اضغط زر الصوت لتفعيله', 'info', 4500); },
    watchVol(v) { v.addEventListener('volumechange', () => { if (this._p || v._fb) return; const on = !v.muted && v.volume > 0; if (on !== this.prefs.sound) this.setSound(on); }); },

    /** يلفّ فيديو الخلاصة بزرّي الصوت وملء الشاشة (التمرير) ويربطه بالتفضيلات */
    wrap(v, el, auto) {
      this.css(); const w = document.createElement('div'); w.className = 'vwrap'; w.style.aspectRatio = el.style.aspectRatio || '9/16';
      v.setAttribute('controlslist', 'nofullscreen'); v.muted = !(this.prefs.sound || !auto); if (!auto && !this.prefs.sound) { this.prefs.sound = true; this.save(); } v.playbackRate = this.prefs.speed || 1; this.watchVol(v);
      v.addEventListener('click', () => { if (v.controls) return; if (v.muted) { this.setSound(true); if (v.paused) this.play(v); return; } if (v.paused) { v.dataset.up = ''; this.play(v); } else { v.dataset.up = '1'; v.pause(); } });
      w.append(v); w.insertAdjacentHTML('beforeend', '<button type="button" class="vb vb-snd" data-vb="snd" aria-label="الصوت"></button><button type="button" class="vb vb-exp" data-vb="exp" aria-label="ملء الشاشة مع التمرير للتالي" title="ملء الشاشة والتمرير">⛶</button>');
      queueMicrotask(() => this.icons()); return w;
    },

    // ---------- تصفّح دون اتصال: نسخة من آخر قائمة ----------
    async snap(key, posts) { try { await Store.set('vsnap:' + key, { ts: Date.now(), posts: (posts || []).slice(0, 40) }); } catch (_) { /* لا شيء */ } },
    async snapGet(key) { try { const s = await Store.get('vsnap:' + key); return s && Array.isArray(s.posts) ? s : null; } catch (_) { return null; } },

    // ---------- ملء الشاشة مع التمرير ----------
    reels(startId) {
      if (this.ov || !window.Community) return; this.css();
      const items = []; for (const p of Community.feed.concat(Community.pfeed || [])) for (const m of p.media || []) if (m.t === 'file' && /^video\//.test(m.type || '') && /^[0-9a-f]{32}$/.test(m.id || '') && !items.some((x) => x.m.id === m.id)) items.push({ p, m });
      if (!items.length) return UI.toast('لا فيديوهات في هذه القائمة', 'warn');
      const ov = document.createElement('div'); ov.className = 'vr-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'عرض الفيديو بملء الشاشة'); this.ov = ov;
      const rx = (pid) => { const c = (Control.st.counts['p' + pid] || {}), mine = (Control.st.rx['p' + pid] || []); return { n: c.like || 0, on: mine.includes('like') }; };
      ov.innerHTML = '<div class="vr-top"><button class="vr-btn" data-r="x" aria-label="إغلاق">✕</button><span class="sp"></span><button class="vr-btn" data-r="spd" aria-label="السرعة"></button><button class="vr-btn" data-r="snd"></button><button class="vr-btn" data-r="set" aria-label="إعدادات الفيديو">⚙</button></div><div class="vr-list">'
        + items.map((x, i) => { const r = rx(x.p.id), au = x.p.author || {}; return `<section class="vr-it" data-i="${i}"><img class="vr-poster" alt="" ${/^data:image\/jpeg;base64,/.test(x.m.poster || '') ? 'src="' + E(x.m.poster) + '"' : ''}><video class="vr-v" playsinline preload="none" data-id="${E(x.m.id)}"></video><div class="vr-load" hidden>⏳</div>
<div class="vr-side"><button data-r="like" class="${r.on ? 'on' : ''}" aria-label="إعجاب">❤<small>${r.n || ''}</small></button><button data-r="cm" aria-label="التعليقات">💬<small>${x.p.comments || ''}</small></button><button data-r="sh" aria-label="مشاركة">📤</button><button data-r="dl" aria-label="تنزيل إلى الجهاز">📥</button><button data-r="pin" aria-label="حفظ للمشاهدة دون إنترنت">📌</button></div>
<div class="vr-info"><b>${E(au.name || '')}</b>${x.p.text ? '<p>' + E(x.p.text) + '</p>' : ''}</div><input class="vr-seek" type="range" min="0" max="1000" value="0" aria-label="شريط التقدم"></section>`; }).join('') + '</div>';
      document.body.appendChild(ov); this.icons(); const list = ov.querySelector('.vr-list'), spd = ov.querySelector('[data-r=spd]'); spd.textContent = (this.prefs.speed || 1) + '×';
      const secs = [...ov.querySelectorAll('.vr-it')]; let cur = -1;
      const load = async (i) => {
        const s = secs[i]; if (!s) return; const v = s.querySelector('video'), it = items[i]; if (v.src) return; const ld = s.querySelector('.vr-load'); ld.hidden = false;
        try { const direct = it.m.mode === 'r2' && Community.base() && !this.has(it.m.id); const u = direct ? Community.base() + '/v1/files/' + it.m.id : await this.blobUrl(it.m.id, it.m, true); if (u) v.src = u; else UI.toast('تعذّر تحميل الفيديو (تحقق من الاتصال)', 'warn'); } catch (_) { UI.toast('تعذّر تحميل الفيديو', 'warn'); }
        ld.hidden = true;
      };
      const activate = (i) => {
        if (i === cur) return; cur = i;
        secs.forEach((s, k) => { const v = s.querySelector('video'); if (k !== i) { if (!v.paused) v.pause(); if (Math.abs(k - i) > 2 && v.src && v.src.startsWith('blob:')) { /* نحرر ذاكرة المقاطع البعيدة */ v.removeAttribute('src'); v.load(); s.querySelector('.vr-poster').style.display = ''; } } });
        load(i).then(() => { load(i + 1); if (i > 0) load(i - 1); }); const v = secs[i].querySelector('video');
        const go = () => { if (cur !== i) return; v.loop = !this.prefs.next; v.playbackRate = this.prefs.speed || 1; secs[i].querySelector('.vr-poster').style.display = 'none'; this.play(v); };
        if (v.src) go(); else { const t = setInterval(() => { if (cur !== i) return clearInterval(t); if (v.src) { clearInterval(t); go(); } }, 120); setTimeout(() => clearInterval(t), 20000); }
      };
      const io = new IntersectionObserver((es) => { for (const en of es) if (en.isIntersecting && en.intersectionRatio >= 0.6) activate(+en.target.dataset.i); }, { root: list, threshold: [0.6] });
      secs.forEach((s) => { io.observe(s); const v = s.querySelector('video'), sk = s.querySelector('.vr-seek'); this.watchVol(v);
        v.addEventListener('timeupdate', () => { if (v.duration && !sk._d) sk.value = Math.round(v.currentTime / v.duration * 1000); });
        v.addEventListener('ended', () => { if (this.prefs.next) { const n = secs[+s.dataset.i + 1]; if (n) n.scrollIntoView({ behavior: 'smooth' }); else UI.toast('هذا آخر مقطع', 'info'); } });
        v.addEventListener('click', () => { if (v.paused) { v.dataset.up = ''; this.play(v); } else v.pause(); });
        sk.addEventListener('pointerdown', () => { sk._d = true; }); sk.addEventListener('pointerup', () => { sk._d = false; }); sk.addEventListener('input', () => { if (v.duration) v.currentTime = v.duration * sk.value / 1000; }); });
      const close = () => { io.disconnect(); this.ov = null; secs.forEach((s) => { const v = s.querySelector('video'); v.pause(); v.removeAttribute('src'); v.load(); }); ov.remove(); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (_) { /* لا شيء */ } document.removeEventListener('keydown', key); };
      this.closeReels = close;
      const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const n = secs[cur + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) { e.preventDefault(); n.scrollIntoView({ behavior: 'smooth' }); } } else if (e.key === 'm' || e.key === 'M') this.setSound(!this.prefs.sound); };
      document.addEventListener('keydown', key);
      ov.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-r]'); if (!b) return; const r = b.dataset.r, s = b.closest('.vr-it'), i = s ? +s.dataset.i : cur, it = items[i];
        if (r === 'x') return close(); if (r === 'snd') return this.setSound(!this.prefs.sound); if (r === 'set') return this.settings();
        if (r === 'spd') { const L = [0.75, 1, 1.25, 1.5, 2], n = L[(L.indexOf(this.prefs.speed || 1) + 1) % L.length]; this.prefs.speed = n; this.save(); spd.textContent = n + '×'; secs.forEach((x) => { x.querySelector('video').playbackRate = n; }); return; }
        if (!it) return;
        if (r === 'like') { await Control.react('p' + it.p.id, 'like'); const q = rx(it.p.id); b.classList.toggle('on', q.on); b.querySelector('small').textContent = q.n || ''; return; }
        if (r === 'cm') { close(); Community.post = it.p.id; return Community.go('comments'); }
        if (r === 'sh') return Control.share(Community.postText(it.p));
        if (r === 'dl') { try { const u = await this.blobUrl(it.m.id, it.m, true), a = document.createElement('a'); a.href = u; a.download = it.m.name || 'video'; document.body.appendChild(a); a.click(); a.remove(); UI.toast('بدأ التنزيل إلى جهازك', 'success'); } catch (_) { UI.toast('تعذّر التنزيل', 'error'); } return; }
        if (r === 'pin') { await this.blobUrl(it.m.id, it.m, true).catch(() => null); const on = !(this.idx()[it.m.id] || {}).pin; if (await this.pin(it.m.id, on)) { b.classList.toggle('on', on); UI.toast(on ? '📌 حُفظ للمشاهدة دون إنترنت' : 'أُلغي التثبيت', 'success'); } }
      });
      const hint = document.createElement('div'); hint.className = 'vr-hint'; hint.textContent = '⬆ اسحب للأعلى للتالي'; ov.appendChild(hint); setTimeout(() => hint.remove(), 3500);
      const at = Math.max(0, items.findIndex((x) => x.m.id === startId)); setTimeout(() => { secs[at].scrollIntoView(); activate(at); }, 30);
      try { if (ov.requestFullscreen && !(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform())) ov.requestFullscreen().catch(() => {}); } catch (_) { /* لا شيء */ }
    },

    // ---------- إعدادات الفيديو ----------
    settings() {
      const root = document.getElementById('dialog-root'); if (!root) return; const old = root.querySelector('.vs-ov'); if (old) old.remove();
      const p = this.prefs, ov = document.createElement('div'); ov.className = 'dialog-overlay vs-ov'; ov.style.zIndex = 1500; const st = this.stats();
      ov.innerHTML = `<form class="dialog" role="dialog" aria-modal="true" aria-label="إعدادات الفيديو" style="max-width:480px;max-height:90vh;overflow:auto"><h3>🎬 إعدادات الفيديو</h3>
<div class="vs-row"><label for="vs-snd">🔊 الصوت التلقائي (يستمر حتى تكتمه)</label><input id="vs-snd" type="checkbox" ${p.sound ? 'checked' : ''}></div>
<div class="vs-row"><label for="vs-q">🎚 الجودة والبيانات</label><select id="vs-q" class="field" style="max-width:55%"><option value="auto">تلقائي (حسب الشبكة)</option><option value="save">توفير البيانات (بلا تشغيل/تحميل تلقائي)</option><option value="high">أعلى جودة (تحميل أكبر)</option></select></div>
<div class="vs-row"><label for="vs-b">⏬ حجم دفعة التحميل المسبق (مقطع)</label><input id="vs-b" class="field" type="number" min="1" max="30" style="width:80px" value="${+p.batch || 20}"></div>
<div class="vs-row"><label for="vs-m">🗄 أقصى عدد مقاطع في الذاكرة المؤقتة</label><select id="vs-m" class="field" style="width:90px"><option>50</option><option>60</option><option>70</option><option>80</option></select></div>
<div class="vs-row"><label for="vs-n">⏭ في ملء الشاشة: انتقل للتالي عند الانتهاء</label><input id="vs-n" type="checkbox" ${p.next ? 'checked' : ''}></div>
<p class="muted sm">المحفوظ الآن: ${st.n} مقطع (${(st.bytes / MB).toFixed(0)} م.ب)، منها ${st.pinned} مثبّت. تُحذف الأقدم تلقائياً فوق الحد ولا ينزل المخزّن عن 50 مقطعاً؛ المثبّت لا يُحذف. الملف المرفوع واحد، فالجودة تضبط سلوك التحميل والتشغيل.</p>
<div class="dialog-actions"><button type="button" class="btn btn-danger" data-vs="clr">🧹 مسح الذاكرة</button><button type="button" class="btn" data-vs="x">إلغاء</button><button type="submit" class="btn btn-primary">حفظ</button></div></form>`;
      root.appendChild(ov); const f = ov.querySelector('form'); f.querySelector('#vs-q').value = p.q; f.querySelector('#vs-m').value = String(p.max);
      f.addEventListener('click', async (e) => { const b = e.target.closest('[data-vs]'); if (!b) return; if (b.dataset.vs === 'x') return ov.remove(); if (b.dataset.vs === 'clr') { await this.clear(); UI.toast('🧹 مُسحت الذاكرة المؤقتة (المثبّت أيضاً)', 'success'); ov.remove(); this.refresh(); } });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ov.remove(); } });
      f.addEventListener('submit', (e) => { e.preventDefault(); p.q = f.querySelector('#vs-q').value; p.max = +f.querySelector('#vs-m').value; p.batch = Math.max(1, Math.min(30, +f.querySelector('#vs-b').value || 20)); p.next = f.querySelector('#vs-n').checked; this.save(); this.setSound(f.querySelector('#vs-snd').checked); ov.remove(); this.trim(); UI.toast('✅ حُفظت إعدادات الفيديو', 'success'); this.plan(); });
    },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-vb]'); if (!b) return; e.preventDefault(); e.stopPropagation();
    const v = b.closest('.vwrap') && b.closest('.vwrap').querySelector('video'); if (b.dataset.vb === 'snd') { Vid.setSound(!Vid.prefs.sound); if (Vid.prefs.sound && v && v.paused) Vid.play(v); } else if (b.dataset.vb === 'exp') Vid.reels(v && v.dataset.id);
  }, true);
  window.addEventListener('online', () => Vid.plan());
  window.Vid = Vid;
})();
