/* مشغّل الفيديو الذكي (يُحمَّل مع المنصة عند الحاجة):
 *  • الصوت: إذا فعّلتَه في مقطع يستمر في التالية، ويتوقف فقط إذا كتمتَه أنت من أي مقطع.
 *  • تحميل مسبق ذكي: دفعة (20 مقطعاً افتراضياً) تبدأ بالأخف حجماً فيجهز الأول فوراً وتكتمل البقية أثناء المشاهدة.
 *  • ذاكرة مؤقتة على الجهاز (Cache Storage): تُحذف الأقدم تلقائياً فوق الحد (50–80 مقطعاً) ولا تنزل عن 50 مقطعاً،
 *    والمقاطع «المثبّتة» محفوظة دائماً ولا تُحسب. نسخة من آخر قائمة منشورات للتصفح دون اتصال.
 *  • واجهة تشغيل متجاوبة للجوال وملء الشاشة: شريط تحكم منخفض في الوضع العادي ومرفوع فوق شريط نظام أندرويد في ملء الشاشة مع زر خروج علوي واضح. */
(function () {
  'use strict';
  if (window.Vid) return;
  const MB = 1048576, CN = 'alaisai-vid', PK = 'alaisai_vprefs', IK = 'alaisai_vidx', FLOOR = 50, BYTE_CAP = 700 * MB, PIN_CAP = 300 * MB;
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) { /* لا شيء */ } return null; };
  const fmtT = (sec) => {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const s = Math.floor(sec), m = Math.floor(s / 60), r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  };
  const EXIT_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="11" height="16" rx="2"/><path d="M9 12h12"/><path d="m17 8 4 4-4 4"/></svg>';

  const CSS = `.vwrap{position:relative;display:block;width:100%;min-width:100%;margin:8px 0;border-radius:12px;overflow:hidden;background:#000;max-height:520px;user-select:none;-webkit-user-select:none}
.vwrap .comm-vid{display:block;width:100%;height:100%;max-height:520px;margin:0;border-radius:0;object-fit:contain;background:#000}
.comm-vsz.ready{background:rgba(16,185,129,.9);color:#fff}
.vhud{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none;z-index:2;transition:opacity .22s}
.vwrap.hud-hide .vhud-top,.vwrap.hud-hide .vhud-bot{opacity:0;pointer-events:none}
.vhud-top{display:none;align-items:center;justify-content:space-between;padding:max(12px,calc(var(--sat,env(safe-area-inset-top,0px)) + 8px)) 14px 8px;background:linear-gradient(rgba(0,0,0,.68),transparent);pointer-events:auto}
.vhud-exit{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.72);color:#fff;font:inherit;font-size:.86rem;font-weight:700;cursor:pointer;min-height:40px;backdrop-filter:blur(6px)}
.vhud-exit:active{transform:scale(.96)}
.vhud-bot{position:relative;margin-top:auto;padding:8px 8px 1px;background:linear-gradient(transparent,rgba(0,0,0,.82));display:flex;flex-direction:column;gap:2px;pointer-events:auto}
.vhud-row{display:flex;align-items:center;gap:6px}
.vhud-btn{background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.22);color:#fff;border-radius:8px;min-width:32px;height:28px;padding:0 7px;display:inline-flex;align-items:center;justify-content:center;font-size:.88rem;cursor:pointer;line-height:1}
.vhud-btn:active{transform:scale(.94)}
.vhud-time{font-size:.75rem;color:rgba(255,255,255,.9);font-family:monospace;direction:ltr;margin-inline-end:auto;padding-inline:4px}
.vhud-seek{-webkit-appearance:none;appearance:none;width:100%;height:14px;margin:0;padding:0;background:transparent;cursor:pointer;direction:ltr}
.vhud-seek::-webkit-slider-runnable-track{height:4px;border-radius:999px;background:linear-gradient(to right,var(--accent,#4cc9f0) var(--pct,0%),rgba(255,255,255,.32) var(--pct,0%))}
.vhud-seek::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:12px;height:12px;border-radius:50%;background:var(--accent,#4cc9f0);border:1.5px solid #fff;margin-top:-4px;box-shadow:0 1px 4px rgba(0,0,0,.45)}
.vhud-seek::-moz-range-track{height:4px;border-radius:999px;background:rgba(255,255,255,.32)}
.vhud-seek::-moz-range-progress{height:4px;border-radius:999px;background:var(--accent,#4cc9f0)}
.vhud-seek::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:var(--accent,#4cc9f0);border:1.5px solid #fff}
.vhud-menu{position:absolute;bottom:calc(100% + 6px);inset-inline-end:8px;min-width:190px;background:rgba(18,22,34,.96);color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:4px;box-shadow:0 10px 26px rgba(0,0,0,.55);z-index:5}
.vhud-menu[hidden]{display:none}
.vhud-mi{background:none;border:0;color:#fff;font:inherit;font-size:.86rem;text-align:start;padding:8px 10px;border-radius:8px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px}
.vhud-mi:hover,.vhud-mi:active{background:rgba(255,255,255,.12)}
.vwrap:fullscreen,.vwrap:-webkit-full-screen,.vwrap.vwrap-fs{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-height:none!important;margin:0;border-radius:0;z-index:9500;aspect-ratio:auto!important;background:#000}
.vwrap:fullscreen .comm-vid,.vwrap:-webkit-full-screen .comm-vid,.vwrap.vwrap-fs .comm-vid{max-height:none!important;width:100%;height:100%;object-fit:contain!important}
.vwrap:fullscreen .vhud-top,.vwrap:-webkit-full-screen .vhud-top,.vwrap.vwrap-fs .vhud-top{display:flex}
.vwrap:fullscreen .vhud-bot,.vwrap:-webkit-full-screen .vhud-bot,.vwrap.vwrap-fs .vhud-bot{padding:18px 14px max(76px,calc(var(--sab,env(safe-area-inset-bottom,0px)) + 60px));gap:10px;background:linear-gradient(transparent,rgba(0,0,0,.88))}
.vwrap:fullscreen .vhud-btn,.vwrap:-webkit-full-screen .vhud-btn,.vwrap.vwrap-fs .vhud-btn{min-width:38px;height:36px}
@media(min-width:900px) and (pointer:fine){.vwrap:fullscreen .vhud-bot,.vwrap:-webkit-full-screen .vhud-bot,.vwrap.vwrap-fs .vhud-bot{padding-bottom:20px}}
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
    canAuto(el) { const t = this.tier(); if (!t.auto) return false; if (this.has(el.dataset.id)) return true; return el.dataset.mode === 'r2' || +el.dataset.size <= t.auto; },

    // ---------- الذاكرة المؤقتة ----------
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
      } catch (_) { /* الذاكرة ممتلئة أو غير متاحة */ }
    },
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

    async blobUrl(id, meta, fetchIt) {
      if (this.urls.has(id)) return this.urls.get(id);
      let bl = await this.get(id);
      if (!bl && fetchIt && window.Community) { bl = await Community.fetchFile(id, { mode: meta.mode, chunks: Math.ceil((+meta.size || 0) / 262144), type: meta.type }); this.put(id, bl, meta); }
      if (!bl) return null; const u = URL.createObjectURL(bl); this.urls.set(id, u); return u;
    },

    // ---------- التحميل المسبق ----------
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
            try { await this.blobUrl(it.id, it, true).then((u) => { if (u) this.drop(it.id); }); this.mark(it.id, 'ok'); }
            catch (_) { it.fail = (it.fail || 0) + 1; if (it.fail < 2) this.queue.push(it); this.mark(it.id, 'size'); }
            this.busy.delete(it.id);
          }
        }));
      } finally { this._run = false; }
    },
    stop() { this.stopped = true; this.queue = []; },
    mark(id, s) {
      document.querySelectorAll('.comm-vp[data-id="' + id + '"] .comm-vsz').forEach((l) => {
        if (s === 'ok') { l.textContent = '⚡ جاهز'; l.classList.add('ready'); } else if (s === 'load') l.textContent = '⏬'; else { l.classList.remove('ready'); l.textContent = Community.fsize(+l.closest('.comm-vp').dataset.size || 0); }
      });
    },
    refresh() { const x = this.idx(); document.querySelectorAll('.comm-vp[data-id]').forEach((c) => { if (x[c.dataset.id]) this.mark(c.dataset.id, 'ok'); }); },

    // ---------- الصوت المستمر ----------
    setSound(on) {
      this.prefs.sound = !!on; this.save(); this._p = true;
      document.querySelectorAll('video.comm-vid').forEach((v) => { v._fb = false; v.muted = !on; }); this._p = false; this.icons();
    },
    icons() { document.querySelectorAll('.vb-snd, [data-r=snd]').forEach((b) => { b.textContent = this.prefs.sound ? '🔊' : '🔇'; b.setAttribute('aria-pressed', String(this.prefs.sound)); b.title = this.prefs.sound ? 'كتم الصوت' : 'تشغيل الصوت'; }); },
    async play(v) {
      v.muted = !this.prefs.sound;
      try { await v.play(); v._fb = false; }
      catch (_) { if (!v.muted) { v._fb = true; v.muted = true; try { await v.play(); this.hint(); } catch (__) { /* انتظر تفاعل المستخدم */ } } }
    },
    hint() { if (this._h) return; this._h = 1; UI.toast('🔇 المتصفح منع الصوت التلقائي — اضغط زر الصوت لتفعيله', 'info', 4500); },
    watchVol(v) { v.addEventListener('volumechange', () => { if (this._p || v._fb) return; const on = !v.muted && v.volume > 0; if (on !== this.prefs.sound) this.setSound(on); }); },

    isFsWrap(w) {
      const fe = document.fullscreenElement || document.webkitFullscreenElement;
      return fe === w || w.classList.contains('vwrap-fs');
    },
    async enterFs(w) {
      try {
        if (w.requestFullscreen) await w.requestFullscreen({ navigationUI: 'hide' });
        else if (w.webkitRequestFullscreen) w.webkitRequestFullscreen();
        else throw new Error('no-fs');
      } catch (_) {
        w.classList.add('vwrap-fs');
        this.fsChange();
      }
    },
    async exitFs(w) {
      const fe = document.fullscreenElement || document.webkitFullscreenElement;
      if (fe) {
        try {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } catch (_) {}
      }
      if (w && w.classList.contains('vwrap-fs')) {
        w.classList.remove('vwrap-fs');
        this.fsChange();
      }
    },

    /** يلفّ فيديو الخلاصة بواجهة تحكم متوافقة مع الجوال وملء الشاشة */
    /** نافذة عائمة (صورة داخل صورة) على أندرويد: يعلم التطبيق الأصلي أن فيديو يعمل (AlaisaiPip) فيدخل النمط عند الخروج من التطبيق، وعند دخوله نُظهر الفيديو وحده */
    pipInit() {
      if (this._pi || typeof document === 'undefined') return; this._pi = 1;
      const sync = () => {
        const b = window.AlaisaiPip, v = this._pv && !this._pv.paused && !this._pv.ended && !this._pv.muted && this._pv.isConnected ? this._pv : null; // الصامت (تشغيل تلقائي في القائمة) لا يستدعي النافذة العائمة
        if (b && b.set) { try { b.set(!!v, v && v.videoWidth ? v.videoWidth : 16, v && v.videoHeight ? v.videoHeight : 9); } catch (_) { /* لا شيء */ } }
      };
      ['play', 'playing'].forEach((n) => document.addEventListener(n, (e) => { if (e.target && e.target.tagName === 'VIDEO') { this._pv = e.target; sync(); } }, true));
      ['pause', 'ended', 'emptied', 'volumechange'].forEach((n) => document.addEventListener(n, (e) => { if (e.target === this._pv) sync(); }, true));
      // زرّا السابق/التالي في النافذة العائمة (يرسلهما التطبيق الأصلي)
      window.addEventListener('alaisai-pip-act', (e) => this.pipGo(e && e.detail === 'next' ? 1 : -1));
      // ✕ على النافذة العائمة = إيقاف نهائي: لا يستأنف الفيديو عند فتح التطبيق من جديد
      window.addEventListener('alaisai-pip-close', () => {
        document.querySelectorAll('video,audio').forEach((m) => { try { m.pause(); } catch (_) { /* لا شيء */ } });
        document.documentElement.classList.remove('in-pip'); this._pv = null; sync();
      });
      window.addEventListener('alaisai-pip', (e) => {
        const on = !!(e && e.detail), v = this._pv; document.documentElement.classList.toggle('in-pip', on);
        if (v) { v.classList.toggle('pip-on', on); if (on && v.paused && !v.ended) v.play().catch(() => {}); }
      });
    },
    pipGo(d) {
      const v = this._pv; if (!v || !v.isConnected) return;
      if (this.fsq && (this.fsq.items[this.fsq.i] || {}).id !== v.dataset.id) this.fsq = null; // قائمة قديمة لا تخصّ المقطع الحالي
      return this.fsGo(v, d);
    },
    wrap(v, el, auto) {
      this.pipInit(); this.css();
      const w = document.createElement('div'); w.className = 'vwrap'; w.style.aspectRatio = el.style.aspectRatio || (el === v ? '16/9' : '9/16');
      if (el === v && !el.style.aspectRatio) v.addEventListener('loadedmetadata', () => { if (v.videoWidth && v.videoHeight) w.style.aspectRatio = (v.videoWidth / v.videoHeight).toFixed(3); }, { once: true });
      v.controls = false; v.removeAttribute('controlslist');
      v._meta = { mode: el.dataset.mode, size: +el.dataset.size, type: el.dataset.type, name: el.dataset.name };
      v.muted = !(this.prefs.sound || !auto); if (!auto && !this.prefs.sound) { this.prefs.sound = true; this.save(); }
      v.playbackRate = this.prefs.speed || 1; this.watchVol(v);
      v.addEventListener('pause', () => { if (!document.hidden && !v.ended && !this._p && !v._auto) v.dataset.up = '1'; });
      v.addEventListener('play', () => { v.dataset.up = ''; });

      const hud = document.createElement('div'); hud.className = 'vhud';
      hud.innerHTML = `<div class="vhud-top"><button type="button" class="vhud-exit" aria-label="خروج من ملء الشاشة" title="خروج من ملء الشاشة">${EXIT_SVG}<span>خروج</span></button></div>`
        + `<div class="vhud-bot"><div class="vhud-menu" hidden><button type="button" class="vhud-mi" data-vm="spd"><span>⚡ سرعة التشغيل</span><b data-vms>${v.playbackRate || 1}×</b></button><button type="button" class="vhud-mi" data-vm="pin"><span>📌 حفظ دون اتصال</span><b data-vmp></b></button><button type="button" class="vhud-mi" data-vm="dl"><span>⬇️ تنزيل الفيديو</span></button><button type="button" class="vhud-mi" data-vm="set"><span>🎚 إعدادات الفيديو</span></button></div><div class="vhud-row"><button type="button" class="vhud-btn vh-play" aria-label="تشغيل أو إيقاف">▶</button><button type="button" class="vhud-btn vb-snd" aria-label="تبديل الصوت">${this.prefs.sound ? '🔊' : '🔇'}</button><span class="vhud-time">0:00 / 0:00</span><button type="button" class="vhud-btn vh-fs" aria-label="ملء الشاشة" title="ملء الشاشة">⛶</button><button type="button" class="vhud-btn vh-more" aria-label="خيارات الفيديو" title="خيارات الفيديو">⋮</button></div><input type="range" class="vhud-seek" min="0" max="1000" value="0" aria-label="شريط تقدم الفيديو"></div>`;
      w.append(v, hud);

      const btnPlay = hud.querySelector('.vh-play'), btnSnd = hud.querySelector('.vb-snd'), btnFs = hud.querySelector('.vh-fs'), btnMore = hud.querySelector('.vh-more'), menu = hud.querySelector('.vhud-menu'), btnExit = hud.querySelector('.vhud-exit'), tm = hud.querySelector('.vhud-time'), seek = hud.querySelector('.vhud-seek');
      let ht = 0, seeking = false;
      const showHud = () => {
        w.classList.remove('hud-hide');
        clearTimeout(ht);
        if (!v.paused && menu.hidden) ht = setTimeout(() => { if (!seeking && !v.paused && menu.hidden) w.classList.add('hud-hide'); }, 3500);
      };
      const syncMenu = () => {
        const sp = menu.querySelector('[data-vms]'), pn = menu.querySelector('[data-vmp]');
        if (sp) sp.textContent = (v.playbackRate || 1) + '×';
        if (pn) {
          const id = v.dataset.id, rec = id && this.idx()[id];
          pn.textContent = rec && rec.pin ? '✓ مثبّت' : '';
        }
      };
      const syncUi = () => {
        btnPlay.textContent = v.paused ? '▶' : '⏸';
        btnSnd.textContent = !v.muted && this.prefs.sound ? '🔊' : '🔇';
        const d = v.duration || 0, c = v.currentTime || 0;
        tm.textContent = fmtT(c) + ' / ' + fmtT(d);
        const pct = d > 0 ? Math.min(100, Math.max(0, (c / d) * 100)) : 0;
        if (!seeking && d > 0) seek.value = String(Math.round((c / d) * 1000));
        seek.style.setProperty('--pct', (seeking ? (+seek.value / 10) : pct).toFixed(1) + '%');
        const inFs = this.isFsWrap(w);
        if (inFs) btnFs.innerHTML = EXIT_SVG; else btnFs.textContent = '⛶';
        btnFs.title = inFs ? 'خروج من ملء الشاشة' : 'ملء الشاشة';
        syncMenu();
      };

      v.addEventListener('play', () => { syncUi(); showHud(); });
      v.addEventListener('pause', () => { syncUi(); w.classList.remove('hud-hide'); clearTimeout(ht); });
      v.addEventListener('timeupdate', syncUi);
      v.addEventListener('loadedmetadata', syncUi);
      v.addEventListener('volumechange', syncUi);

      w.addEventListener('click', (e) => {
        if (e.target.closest('.vhud-bot,.vhud-top')) return;
        if (!menu.hidden) { menu.hidden = true; showHud(); return; }
        if (w.classList.contains('hud-hide')) { showHud(); return; }
        if (v.paused) this.play(v); else v.pause();
        showHud();
      });
      btnPlay.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = true; if (v.paused) this.play(v); else v.pause(); showHud(); });
      btnSnd.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = true; this.setSound(!this.prefs.sound); syncUi(); showHud(); });
      btnFs.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = true; if (this.isFsWrap(w)) this.exitFs(w); else this.enterFs(w); showHud(); });
      btnExit.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = true; this.exitFs(w); });
      btnMore.addEventListener('click', (e) => { e.stopPropagation(); syncMenu(); menu.hidden = !menu.hidden; showHud(); });
      menu.addEventListener('click', async (e) => {
        e.stopPropagation();
        const mi = e.target.closest('[data-vm]'); if (!mi) return;
        const cmd = mi.dataset.vm;
        if (cmd === 'spd') {
          const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2], cur = v.playbackRate || 1;
          const next = speeds[(speeds.indexOf(cur) + 1) % speeds.length] || 1;
          v.playbackRate = next; this.prefs.speed = next; this.save(); syncMenu();
          UI.toast('⚡ السرعة: ' + next + '×', 'info', 1500);
          return;
        }
        menu.hidden = true;
        if (cmd === 'set') { if (this.isFsWrap(w)) await this.exitFs(w); return this.settings(); }
        if (cmd === 'pin') {
          const id = v.dataset.id; if (!id) return UI.toast('غير متاح لهذا الرابط الخارجي', 'warn');
          const rec = this.idx()[id];
          if (rec) { const ok = await this.pin(id, !rec.pin); if (ok) UI.toast(!rec.pin ? '📌 تم التثبيت دون اتصال' : 'تم إلغاء التثبيت', 'success'); }
          else if (v._meta && window.Community) { UI.toast('⏬ جارٍ الحفظ دون اتصال…', 'info', 2500); await this.blobUrl(id, v._meta, true); await this.pin(id, true); UI.toast('📌 تم الحفظ والتثبيت دون اتصال', 'success'); }
          syncMenu(); return;
        }
        if (cmd === 'dl') {
          const a = document.createElement('a'); a.href = v.currentSrc || v.src; a.download = (v._meta && v._meta.name) || 'video.mp4'; document.body.appendChild(a); a.click(); a.remove();
        }
      });

      seek.addEventListener('input', () => { seeking = true; const d = v.duration || 0; if (d > 0) { v.currentTime = (+seek.value / 1000) * d; syncUi(); } showHud(); });
      seek.addEventListener('change', () => { seeking = false; showHud(); });
      ['touchstart', 'pointerdown'].forEach((ev) => seek.addEventListener(ev, (e) => { e.stopPropagation(); seeking = true; }, { passive: true }));
      ['touchend', 'pointerup'].forEach((ev) => seek.addEventListener(ev, () => { seeking = false; showHud(); }, { passive: true }));

      this.fsBind(v, w); syncUi(); showHud();
      return w;
    },

    // ---------- تصفّح دون اتصال ----------
    async snap(key, posts) { try { await Store.set('vsnap:' + key, { ts: Date.now(), posts: (posts || []).slice(0, 40) }); } catch (_) { /* لا شيء */ } },
    async snapGet(key) { try { const s = await Store.get('vsnap:' + key); return s && Array.isArray(s.posts) ? s : null; } catch (_) { return null; } },

    // ---------- ملء الشاشة: العنصر نفسه + سحب للتالي/السابق ----------
    fsList() { const r = (window.Community && Community.sheet) || document; return [...r.querySelectorAll('.vwrap video.comm-vid, .comm-vp[data-id]')]; },
    fsMeta(x) { return x.tagName === 'VIDEO' ? x._meta : { mode: x.dataset.mode, size: +x.dataset.size, type: x.dataset.type, name: x.dataset.name }; },
    /** لقطة بترتيب المقاطع عند دخول ملء الشاشة: العنصر نفسه يتبدّل مصدره عند التمرير، فلا نعتمد عليه لمعرفة موضعنا (كان الرجوع للسابق يفشل) */
    fsSnap(v) {
      const L = this.fsList(), items = L.map((x) => x === v ? { id: v.dataset.id, meta: v._meta } : { id: x.dataset.id, meta: this.fsMeta(x) });
      this.fsq = { items, i: Math.max(0, L.indexOf(v)) };
    },
    async fsGo(v, d) {
      if (this._sw) return; if (!this.fsq) this.fsSnap(v); const q = this.fsq, n = q.items[q.i + d];
      if (!n) return UI.toast(d > 0 ? 'هذا آخر مقطع' : 'هذا أول مقطع', 'info', 1500);
      const id = n.id, meta = n.meta; if (!meta) return; this._sw = true;
      try {
        let u = this.urls.get(id) || (window.Community && Community.vcache.get(id)) || await this.blobUrl(id, meta, false);
        if (!u) u = meta.mode === 'r2' && Community.base() ? Community.base() + '/v1/files/' + id : await this.blobUrl(id, meta, true);
        if (!u) return UI.toast('تعذّر تحميل الفيديو (تحقق من الاتصال)', 'warn');
        v.src = u; v.dataset.id = id; v._meta = meta; v.setAttribute('aria-label', meta.name || 'فيديو'); q.i += d; await this.play(v);
      } catch (_) { UI.toast('تعذّر تحميل الفيديو', 'warn'); } finally { this._sw = false; }
    },
    fsBind(v, w) {
      const target = w || v;
      if (target._fsb) return; target._fsb = 1; let y0 = 0, x0 = 0, on = false;
      target.addEventListener('touchstart', (e) => {
        if (e.target.closest('.vhud-bot,.vhud-top')) { on = false; return; }
        const t = e.touches[0]; on = !!this.fs && e.touches.length === 1; y0 = t.clientY; x0 = t.clientX;
      }, { passive: true });
      target.addEventListener('touchend', (e) => {
        if (!on) return; on = false;
        const t = e.changedTouches[0], dy = t.clientY - y0, dx = t.clientX - x0;
        if (Math.abs(dy) > 70 && Math.abs(dx) < Math.abs(dy) * 0.6) this.fsGo(v, dy < 0 ? 1 : -1);
      }, { passive: true });
      if (!v._endb) { v._endb = 1; v.addEventListener('ended', () => { if (this.fs && this.prefs.next) this.fsGo(v, 1); }); }
    },
    fsChange() {
      const fe = document.fullscreenElement || document.webkitFullscreenElement || document.querySelector('.vwrap.vwrap-fs');
      const v = fe && (fe.tagName === 'VIDEO' ? fe : fe.querySelector && fe.querySelector('video.comm-vid'));
      if (v && v.classList.contains('comm-vid')) {
        if (!this.fs) this.fsSnap(v);
        this.fs = { v, w: fe, id: v.dataset.id, src: v.currentSrc || v.src, meta: v._meta, t: v.currentTime };
        v.loop = !this.prefs.next;
        const btn = fe.querySelector && fe.querySelector('.vh-fs');
        if (btn) { btn.innerHTML = EXIT_SVG; btn.title = 'خروج من ملء الشاشة'; }
        this.fsBind(v, fe);
        return;
      }
      const f = this.fs; this.fs = null; this.fsq = null; if (!f) return; const fv = f.v; fv.loop = true;
      const btn = f.w && f.w.querySelector && f.w.querySelector('.vh-fs');
      if (btn) { btn.textContent = '⛶'; btn.title = 'ملء الشاشة'; }
      if (fv.dataset.id !== f.id) { const was = !fv.paused; fv.src = f.src; fv.dataset.id = f.id; fv._meta = f.meta; fv.setAttribute('aria-label', (f.meta && f.meta.name) || 'فيديو'); fv.currentTime = 0; if (was) this.play(fv); }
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
  document.addEventListener('fullscreenchange', () => Vid.fsChange());
  document.addEventListener('webkitfullscreenchange', () => Vid.fsChange());
  document.addEventListener('keydown', (e) => {
    if (Vid.fs && e.key === 'Escape' && Vid.fs.w && Vid.fs.w.classList.contains('vwrap-fs')) { e.preventDefault(); Vid.exitFs(Vid.fs.w); }
    if (Vid.fs && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); Vid.fsGo(Vid.fs.v, e.key === 'ArrowDown' ? 1 : -1); }
  });
  window.addEventListener('online', () => Vid.plan());
  window.Vid = Vid;
})();
