/* مشغّل الفيديو الذكي (يُحمَّل مع المنصة عند الحاجة):
 *  • الصوت: إذا فعّلتَه في مقطع يستمر في التالية، ويتوقف فقط إذا كتمتَه أنت من أي مقطع.
 *  • تحميل مسبق ذكي: دفعة (20 مقطعاً افتراضياً) تبدأ بالأخف حجماً فيجهز الأول فوراً وتكتمل البقية أثناء المشاهدة.
 *  • ذاكرة مؤقتة على الجهاز (Cache Storage): تُحذف الأقدم تلقائياً فوق الحد (50–80 مقطعاً) ولا تنزل عن 50 مقطعاً،
 *    والمقاطع «المثبّتة» محفوظة دائماً ولا تُحسب. نسخة من آخر قائمة منشورات للتصفح دون اتصال.
 *  • ملء الشاشة: أدوات المتصفح الأصلية فقط، ويستمر نفس عنصر التشغيل (لا تشغيل ثانٍ ولا صوت مزدوج)؛ اسحب للأعلى/الأسفل للمقطع التالي/السابق.
 *  • الجودة: الملف المرفوع واحد، فخيار «الجودة» هنا يضبط سلوك التشغيل والتحميل (توفير بيانات / تلقائي / أعلى جودة). */
(function () {
  'use strict';
  if (window.Vid) return;
  const MB = 1048576, CN = 'alaisai-vid', PK = 'alaisai_vprefs', IK = 'alaisai_vidx', FLOOR = 50, BYTE_CAP = 700 * MB, PIN_CAP = 300 * MB;
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) { /* لا شيء */ } return null; };
  const E = (s) => (window.UI && UI.esc ? UI.esc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const CSS = `.vwrap{position:relative;margin:8px 0;border-radius:12px;overflow:hidden;background:#000}.vwrap .comm-vid{display:block;width:100%;max-height:520px;margin:0;border-radius:0;object-fit:contain}
.comm-vsz.ready{background:rgba(16,185,129,.9);color:#fff}
@media (pointer:coarse){.vwrap video.comm-vid:not(:fullscreen)::-webkit-media-controls-panel{transform:translateY(22px)}}
.comm-vid:fullscreen{object-fit:contain!important;max-height:none!important;width:100%;height:100%;background:#000}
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
      document.querySelectorAll('video.comm-vid').forEach((v) => { v._fb = false; v.muted = !on; }); this._p = false; this.icons();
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

    /** يلفّ فيديو الخلاصة: أدوات المتصفح الأصلية فقط (صوت، ملء الشاشة، ثلاث نقاط، شريط التقدم) دون أزرار مكرّرة */
    wrap(v, el, auto) {
      this.css(); const w = document.createElement('div'); w.className = 'vwrap'; w.style.aspectRatio = el.style.aspectRatio || '9/16';
      v.controls = true; v.removeAttribute('controlslist'); v._meta = { mode: el.dataset.mode, size: +el.dataset.size, type: el.dataset.type, name: el.dataset.name };
      v.muted = !(this.prefs.sound || !auto); if (!auto && !this.prefs.sound) { this.prefs.sound = true; this.save(); } v.playbackRate = this.prefs.speed || 1; this.watchVol(v);
      v.addEventListener('pause', () => { if (!document.hidden && !v.ended && !this._p && !v._auto) v.dataset.up = '1'; }); v.addEventListener('play', () => { v.dataset.up = ''; });
      w.append(v); this.fsBind(v); return w;
    },

    // ---------- تصفّح دون اتصال: نسخة من آخر قائمة ----------
    async snap(key, posts) { try { await Store.set('vsnap:' + key, { ts: Date.now(), posts: (posts || []).slice(0, 40) }); } catch (_) { /* لا شيء */ } },
    async snapGet(key) { try { const s = await Store.get('vsnap:' + key); return s && Array.isArray(s.posts) ? s : null; } catch (_) { return null; } },

    // ---------- ملء الشاشة: العنصر نفسه (لا تشغيل ثانٍ) + سحب للتالي/السابق ----------
    /** المقاطع المتاحة بترتيب الظهور في القائمة: فيديو يعمل أو بطاقة لم تبدأ بعد */
    fsList() { const r = (window.Community && Community.sheet) || document; return [...r.querySelectorAll('.vwrap video.comm-vid, .comm-vp[data-id]')]; },
    fsMeta(x) { return x.tagName === 'VIDEO' ? x._meta : { mode: x.dataset.mode, size: +x.dataset.size, type: x.dataset.type, name: x.dataset.name }; },
    async fsGo(v, d) {
      if (this._sw) return; const L = this.fsList(), i = L.findIndex((x) => x === v || (x.dataset.id === v.dataset.id && x.tagName !== 'VIDEO')), n = L[i + d];
      if (i < 0 || !n) return UI.toast(d > 0 ? 'هذا آخر مقطع' : 'هذا أول مقطع', 'info', 1500);
      const id = n.dataset.id, meta = this.fsMeta(n); if (!meta) return; this._sw = true;
      try {
        let u = this.urls.get(id) || (window.Community && Community.vcache.get(id)) || await this.blobUrl(id, meta, false);
        if (!u) u = meta.mode === 'r2' && Community.base() ? Community.base() + '/v1/files/' + id : await this.blobUrl(id, meta, true);
        if (!u) return UI.toast('تعذّر تحميل الفيديو (تحقق من الاتصال)', 'warn');
        v.src = u; v.dataset.id = id; v._meta = meta; v.setAttribute('aria-label', meta.name || 'فيديو'); await this.play(v);
      } catch (_) { UI.toast('تعذّر تحميل الفيديو', 'warn'); } finally { this._sw = false; }
    },
    fsBind(v) {
      if (v._fsb) return; v._fsb = 1; let y0 = 0, x0 = 0, h0 = 0, on = false;
      v.addEventListener('touchstart', (e) => { const t = e.touches[0]; on = !!this.fs && e.touches.length === 1; y0 = t.clientY; x0 = t.clientX; h0 = window.innerHeight; if (y0 > h0 * 0.82) on = false; /* شريط التحكم الأصلي */ }, { passive: true });
      v.addEventListener('touchend', (e) => { if (!on) return; on = false; const t = e.changedTouches[0], dy = t.clientY - y0, dx = t.clientX - x0; if (Math.abs(dy) > 70 && Math.abs(dx) < Math.abs(dy) * 0.6) this.fsGo(v, dy < 0 ? 1 : -1); }, { passive: true });
      v.addEventListener('ended', () => { if (this.fs && this.prefs.next) this.fsGo(v, 1); });
    },
    fsChange() {
      const fe = document.fullscreenElement || document.webkitFullscreenElement;
      if (fe && fe.tagName === 'VIDEO' && fe.classList.contains('comm-vid')) { this.fs = { v: fe, id: fe.dataset.id, src: fe.currentSrc || fe.src, meta: fe._meta, t: fe.currentTime }; fe.loop = !this.prefs.next; this.fsBind(fe); return; }
      const f = this.fs; this.fs = null; if (!f) return; const v = f.v; v.loop = true;
      if (v.dataset.id !== f.id) { const was = !v.paused; v.src = f.src; v.dataset.id = f.id; v._meta = f.meta; v.setAttribute('aria-label', (f.meta && f.meta.name) || 'فيديو'); v.currentTime = 0; if (was) this.play(v); }   // نعيد المقطع الأصلي مكانه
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
  document.addEventListener('fullscreenchange', () => Vid.fsChange()); document.addEventListener('webkitfullscreenchange', () => Vid.fsChange());
  document.addEventListener('keydown', (e) => { if (Vid.fs && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); Vid.fsGo(Vid.fs.v, e.key === 'ArrowDown' ? 1 : -1); } });
  window.addEventListener('online', () => Vid.plan());
  window.Vid = Vid;
})();
