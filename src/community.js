/* منصة العيسائي: شبكة تواصل لمستخدمي العيسائي برو داخل التطبيق (تُحمَّل عند الضغط على 💬 فقط).
 * نافذة سفلية تُسحب لتكبر، وفي أسفلها تبويبات: الموجز، القناة، اشتراكي، حسابي، والمالك (للمالك فقط).
 * البيانات على «الخادم السحابي الخاص» (Cloudflare Worker). وبدونه تعرض إعلانات القناة للقراءة فقط.
 * لا يُحقن أي نص قادم من الشبكة كـ HTML: كل شيء يمرّ عبر UI.esc، والروابط https فقط. */
(function () {
  const E = UI.esc, K = 'comm', MAXW = 960;
  const ago = (t) => { const s = Math.max(1, Math.round((Date.now() - t) / 1000)); return s < 60 ? 'الآن' : s < 3600 ? Math.round(s / 60) + ' د' : s < 86400 ? Math.round(s / 3600) + ' س' : Math.round(s / 86400) + ' يوم'; };
  const okUrl = (u) => /^https:\/\/[^\s"'<>]{4,300}$/.test(u || '');
  const absT = (t) => new Date(t).toLocaleString('ar', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const day = (t) => new Date(t).toLocaleDateString('ar', { year: 'numeric', month: 'short', day: 'numeric' });
  const KIND_L = { business: '🏪 تاجر', company: '🏢 شركة', pro: '👨‍⚕️ مختص' };
  const PAGE_T = [['facebook', 'فيسبوك'], ['whatsapp', 'واتساب'], ['telegram', 'تلغرام'], ['instagram', 'انستغرام'], ['x', 'إكس'], ['youtube', 'يوتيوب'], ['tiktok', 'تيك توك'], ['site', 'موقع أو صفحة أخرى']];
  const TABS = [['feed', '🏠', 'الموجز'], ['chan', '📣', 'القناة'], ['mine', '🔑', 'اشتراكي'], ['ads', '📈', 'الترويج'], ['me', '👤', 'حسابي']];
  const Community = {
    st: { token: '', user: null, pages: [], vch: null }, sheet: null, feed: [], pfeed: [], scope: 'platform', ctx: null, groups: [], invites: [], q: '', searching: false, draft: { text: '', link: '', media: [], dest: [] }, view: 'feed', post: null, conn: 'load', filter: 'all', owner: null, ready: null, _prov: null, fp: null, _guardAsked: new Set(),
    init() { return this.ready || (this.ready = Store.get(K).then((s) => { if (s && typeof s === 'object') this.st = Object.assign(this.st, s); if (!Array.isArray(this.st.pages)) this.st.pages = []; if (this.st.vch) this.vch = this.st.vch; }).catch(() => {})); },
    save() { return Store.set(K, this.st).catch(() => {}); },
    async fetchProviders(force) {
      if (this._prov && !force) return this._prov;
      const r = await this.call('/v1/auth/providers');
      if (r && typeof r.email === 'boolean') this._prov = r;
      return this._prov || { email: false, sms: false, google: false, googleClientId: '' };
    },
    api() { return Control.api(); },
    channels() { return ((Control.ch && Control.ch.channels) || []).filter((x) => x && x.name && okUrl(x.url)).slice(0, 6); },
    async call(path, o = {}) {
      if (!this.api()) return null;
      const x = await Control.fetchApi(path, { method: o.method || 'GET', headers: Object.assign(o.body ? { 'Content-Type': 'application/json' } : {}, this.st.token ? { Authorization: 'Bearer ' + this.st.token } : {}), body: o.body ? JSON.stringify(o.body) : undefined }, 12000);
      if (!x) return null; const r = x.r, j = await r.json().catch(() => ({}));
      if (r.status === 401 && this.st.token && j.error !== 'بيانات الدخول غير صحيحة') { this.st.token = ''; this.st.user = null; this.save(); }
      return Object.assign({ _s: r.status }, j);
    },
    // ---------- النافذة السفلية القابلة للسحب ----------
    /** open() يفتح المنصة العامة؛ open({scope:'addon:<معرّف>', name}) يفتحها بنافذة تفاعل الإضافة (من شريط نافذة الإضافة) */
    async open(o) {
      if (this.sheet) { this.close(); if (!o) return; }
      UI.loadScript('src/vplayer.js').catch(() => {});
      const ecoP = UI.loadScript('src/commerce.js').then(() => Commerce.init()).catch(() => {});
      await this.init(); this.owner = await Control.ownerKeyApi(); setTimeout(() => this.guardPoll(), 1500);
      this.ctx = o && o.scope ? { id: String(o.scope).slice(6), name: o.name || String(o.scope).slice(6) } : null; this.scope = this.ctx ? o.scope : 'platform';
      this._ar = 0; this.feed = []; this.filter = 'all'; this.q = ''; this.searching = false; this.loadGroups();
      const s = document.createElement('section'); s.className = 'comm-sheet'; if (!document.getElementById('stage-overlay').classList.contains('hidden')) s.classList.add('over'); s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', 'منصة العيسائي');
      s.innerHTML = '<div class="comm-grab" tabindex="0" role="slider" aria-label="حجم النافذة: اسحب أو استخدم الأسهم" aria-valuemin="20" aria-valuemax="95"><i></i></div>'
        + '<header class="comm-head"><div class="comm-ttl"><strong>💬 منصة العيسائي</strong><span class="comm-chip" id="comm-chip"></span><span id="comm-wallet"></span></div><div class="comm-acts"><button class="btn btn-sm" data-c="claude" aria-label="كلود المساعد" title="كلود: مساعد الاستخدام">🤖</button><button class="btn btn-sm" data-c="reload" aria-label="تحديث">🔄</button><button class="btn btn-sm" data-c="close" aria-label="إغلاق">✕</button></div></header>'
        + '<div class="comm-body" id="comm-body" tabindex="-1"></div><nav class="comm-nav" id="comm-nav" aria-label="أقسام المنصة"></nav>';
      document.body.appendChild(s); this.sheet = s; this.setH(70);
      const g = s.querySelector('.comm-grab'); let y0 = 0, h0 = 0, drag = false;
      g.addEventListener('pointerdown', (e) => { drag = true; y0 = e.clientY; h0 = this.h; g.setPointerCapture(e.pointerId); s.classList.add('dragging'); });
      g.addEventListener('pointermove', (e) => { if (drag) this.setH(h0 + (y0 - e.clientY) / innerHeight * 100); });
      g.addEventListener('pointerup', () => { drag = false; s.classList.remove('dragging'); if (this.h < 30) this.close(); else this.setH(this.h < 52 ? 40 : this.h < 82 ? 70 : 95); });
      g.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp') this.setH(this.h + 10); if (e.key === 'ArrowDown') this.setH(this.h - 10); });
      s.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });
      s.addEventListener('click', (e) => { if (!e.target.closest('.comm-dd')) s.querySelectorAll('.comm-ddp:not([hidden])').forEach((x) => { x.hidden = true; }); const r = e.target.closest('[data-a="react"]'); if (r) return this.act('react', { id: String(r.dataset.id).replace(/^p/, ''), k: r.dataset.k, raw: r.dataset.id }); const b = e.target.closest('[data-c]'); if (b) this.act(b.dataset.c, b.dataset); });
      // سحب للتحديث عند أول القائمة: يدور المؤشر ثم تُعاد تحميل القسم الحالي
      UI.pullRefresh(s.querySelector('#comm-body'), async () => {
        if (this.view === 'feed') await this.load(); else if (this.view === 'chat' && window.Chat) { await Chat.beat(); await Chat.loadFriends(); } else { await this.loadGroups(); this.render(); }
        if (navigator.onLine !== false) this.syncGroups(false);
      });
      this.view = 'feed'; this.nav(); this.render(); this.load();
      ecoP.then(() => { if (this.sheet) this.refreshEco(); });
    },
    setH(v) { this.h = Math.max(20, Math.min(95, v)); if (this.sheet) { this.sheet.style.setProperty('--h', this.h + 'vh'); this.sheet.querySelector('.comm-grab').setAttribute('aria-valuenow', Math.round(this.h)); } },
    close() { clearTimeout(this._art); if (window.Vid) Vid.stop(); if (window.Chat) Chat.stop(); clearInterval(this._vp); clearTimeout(this._gp); if (this.sheet) this.sheet.remove(); this.sheet = null; if (window.Nav) Nav.sync('comm-view', false); },
    go(v) { this.view = v; if (window.Nav) Nav.sync('comm-view', v !== 'feed', () => this.go('feed')); this.nav(); this.render(); const b = document.getElementById('comm-body'); if (b) b.scrollTop = 0; },
    nav() {
      const n = document.getElementById('comm-nav'); if (!n) return; const main = { compose: 'feed', comments: 'feed', sent: 'feed', grp: 'feed', prof: this.pback === 'me' ? 'me' : 'feed', edit: 'me', verify: 'me', forgot: 'me', guard: 'owner' }[this.view] || this.view;
      const baseTabs = this.st.user ? [TABS[0], TABS[1], ['chat', '💬', 'الأصدقاء'], TABS[2], TABS[3], TABS[4]] : TABS;
      const tabs = baseTabs.concat(this.owner ? [['owner', '🛡', 'المالك'], ['osearch', '🔎', 'بحث']] : []), un = window.Chat ? Chat.total() : 0;
      n.innerHTML = tabs.map(([k, i, l]) => `<button type="button" class="comm-tab" data-c="${k === 'osearch' ? 'osearch' : 'go'}" data-v="${k}" aria-current="${k === main}">${i}<span>${l}</span>${k === 'chat' && un ? `<b class="chat-un" aria-label="${un} رسائل غير مقروءة">${un}</b>` : ''}</button>`).join('');
      const hd = this.sheet && this.sheet.querySelector('.comm-head strong'); if (hd) hd.textContent = this.ctx ? '💬 مجتمع ' + this.ctx.name : '💬 منصة العيسائي';
      const w = document.getElementById('comm-wallet'); if (w) w.innerHTML = window.Commerce ? Commerce.walletBadgeHtml() : '';
      const c = document.getElementById('comm-chip'); if (c) { const m = (this.conn === 'ok' && (!Control.net.ok || this.snapTs)) ? ['🌸 غير متصل', 'pink'] : { ok: ['🟢 متصل', 'ok'], err: ['🔴 تعذّر الاتصال', 'err'], off: ['⚪ غير مفعّلة', 'off'], load: ['⏳ جارٍ الاتصال', 'off'] }[this.conn]; c.textContent = m[0]; c.dataset.s = m[1]; }
    },
    refreshEco() {
      if (!this.sheet || !window.Commerce) return;
      this.nav();
      const f = document.getElementById('comm-eco-feed');
      if (f && this.view === 'feed') Commerce.renderFeedExtras(f, { hasLiveFeed: this.feed.length > 0 });
      const ch = document.getElementById('comm-eco-chan');
      if (ch && this.view === 'chan') Commerce.renderChannelsSection(ch);
      const sb = document.getElementById('comm-eco-sub');
      if (sb && this.view === 'mine') Commerce.renderSubSection(sb);
      const ow = document.getElementById('comm-eco-owner');
      if (ow && this.view === 'owner') Commerce.renderOwnerDashboard(ow);
      const adHost = this.view === 'ads' && document.getElementById('comm-body');
      if (adHost) Commerce.renderAdsView(adHost);
    },
    // ---------- البيانات ----------
    snapKey() { return this.scope + '|' + this.filter; },
    async load(more) {
      if (!this.api() && Control.chp) { this.conn = 'load'; this.render(); await Promise.race([Control.chp, new Promise((r) => setTimeout(r, 6000))]); } // جهاز جديد: انتظر وصول القناة بدل «غير مفعّلة»
      if (!this.api()) { this.conn = Control.ch ? 'off' : 'err'; this.feed = []; this.nav(); return this.render(); }
      if (!more) { this.conn = 'load'; this.nav(); }
      const qs = []; if (!more) qs.push('limit=8'); // أول شاشة سريعة على الشبكات الضعيفة؛ «تحميل المزيد» يجلب الصفحة الكاملة
      if (more && this.feed.length) qs.push('before=' + this.feed[this.feed.length - 1].id); if (this.scope !== 'platform') qs.push('scope=' + encodeURIComponent(this.scope));
      if (this.filter === 'following' && this.st.user) qs.push('feed=following'); if (this.q.trim()) qs.push('q=' + encodeURIComponent(this.q.trim()));
      const skey = this.snapKey(), reqP = this.call('/v1/posts' + (qs.length ? '?' + qs.join('&') : '')); let fresh = false;
      // عرض فوري من آخر نسخة محفوظة بينما يُجلب الجديد (تُستبدل عند وصوله): على الشبكات الضعيفة لا يرى المستخدم هيكلاً فارغاً ثوانيَ
      if (!more && !this.q.trim() && !this.feed.length) (async () => {
        if (!window.Vid) await UI.loadScript('src/vplayer.js').catch(() => {});
        const sn = window.Vid ? await Vid.snapGet(skey) : null;
        if (sn && !fresh && this.sheet && this.snapKey() === skey && this.view === 'feed' && !this.feed.length) { this.feed = sn.posts; this.nav(); this.render(); }
      })().catch(() => {});
      const r = await reqP; fresh = true;
      if (!r || !r.posts) {
        // دون اتصال: نعرض آخر نسخة محفوظة من هذه القائمة (إن وُجدت) بدل شاشة الخطأ
        if (!window.Vid) await UI.loadScript('src/vplayer.js').catch(() => {});
        const sn = !more && !this.q.trim() && window.Vid ? await Vid.snapGet(this.snapKey()) : null;
        if (sn) { this.conn = 'ok'; this.feed = sn.posts; this.more = false; this.snapTs = sn.ts; this.nav(); return this.render(); }
        // تذبذب الشبكة: نعيد المحاولة تلقائياً مرتين بتدرّج قبل إظهار الخطأ (والمستخدم يرى «جارٍ الاتصال»)
        this.errNote = r && r._s ? 'ردّ الخادم ' + r._s + (r.error ? ': ' + r.error : '') + (r.k ? ' / ' + ({ quota: 'حدّ الاستخدام اليومي للقاعدة', table: 'جدول ناقص', column: 'عمود ناقص', busy: 'القاعدة مشغولة', bind: 'خطأ ربط', other: 'خطأ في القاعدة' }[r.k] || r.k) : '') : 'لا استجابة من الخادم';
        if (!more && this.sheet && (this._ar || 0) < 2) {
          this._ar = (this._ar || 0) + 1; this.conn = 'load'; this.nav(); this.render(); clearTimeout(this._art);
          this._art = setTimeout(() => { if (this.sheet && this.view === 'feed') this.load(); }, 2000 * this._ar);
          return;
        }
        this.conn = 'err'; this.nav(); return this.render();
      }
      this._ar = 0; this.snapTs = 0; if (window.Vid && !more && !this.q.trim()) Vid.snap(this.snapKey(), r.posts);
      if (!more && /^group:\d+$/.test(this.scope)) await this.groupOpened(+this.scope.slice(6)); else if (!more) this.gseen = 0;
      this.conn = 'ok'; this.feed = more ? this.feed.concat(r.posts) : r.posts; this.more = r.posts.length >= (more ? 20 : 8); this.nav(); this.render();
      Control.loadCounts(this.feed.map((p) => 'p' + p.id)).then((ok) => { if (ok && this.sheet && this.view === 'feed') this.list(); });
    },
    // ---------- مكوّنات العرض ----------
    media(m) {
      if (m.t === 'img') return `<img class="comm-img" loading="lazy" decoding="async" alt="صورة المنشور" src="${E(m.d)}">`;
      if (m.t === 'file') return this.fileCard(m);
      if (!okUrl(m.u)) return '';
      return /\.(mp4|webm|ogg)(\?|$)/i.test(m.u) ? `<video class="comm-vid" controls preload="none" playsinline src="${E(m.u)}"></video>` : `<a class="btn btn-sm" href="${E(m.u)}" target="_blank" rel="noopener noreferrer">▶ فتح الفيديو</a>`;
    },
    base() { return Control.api() || ''; },
    // ---------- الملفات المرفوعة (أي نوع: صور أصلية، فيديو، صوت، PDF، مستندات، أرشيفات…) ----------
    fsize(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' م.ب' : Math.max(1, Math.round(n / 1024)) + ' ك.ب'; },
    fkind(m) { const t = m.type || ''; return /^image\/(jpeg|png|webp|gif)$/.test(t) ? 'img' : /^video\/(mp4|webm|ogg)$/.test(t) ? 'vid' : /^audio\/(mpeg|ogg|wav|webm|mp4|aac)$/.test(t) ? 'aud' : t === 'application/pdf' ? 'pdf' : 'file'; },
    fileCard(m) {
      if (!/^[0-9a-f]{32}$/.test(m.id || '')) return '';
      const k = this.fkind(m), ic = { img: '🖼', vid: '🎬', aud: '🎵', pdf: '📄', file: '📎' }[k], u = this.base() + '/v1/files/' + m.id;
      const dir = m.mode === 'r2' && this.base();
      if (k === 'vid') return `<div class="comm-vp" role="button" tabindex="0" aria-label="تشغيل الفيديو ${E(m.name)}" data-c="fplay" data-id="${E(m.id)}" data-mode="${E(m.mode)}" data-size="${+m.size || 0}" data-type="${E(m.type)}" data-name="${E(m.name)}" style="${m.ar ? 'aspect-ratio:' + (+m.ar) + ';' : 'aspect-ratio:9/16;'}">${/^data:image\/jpeg;base64,/.test(m.poster || '') ? `<img alt="" src="${E(m.poster)}">` : '<span class="comm-vph" aria-hidden="true">🎬</span>'}<span class="comm-play" aria-hidden="true">▶</span><small class="comm-vsz">${this.fsize(m.size)}</small></div>`;
      if (dir && k === 'img') return `<img class="comm-img" loading="lazy" decoding="async" alt="${E(m.name)}" src="${E(u)}">`;
      if (dir && k === 'aud') return `<audio controls preload="none" src="${E(u)}" style="width:100%"></audio>`;
      return `<div class="comm-file" data-fid="${E(m.id)}"><span aria-hidden="true">${ic}</span><span class="grow"><b dir="auto">${E(m.name)}</b><small class="muted"> ${this.fsize(m.size)}</small></span>${k === 'file' || k === 'pdf' ? '' : `<button class="btn btn-sm" data-c="fview" data-id="${E(m.id)}">▶ عرض</button>`}<button class="btn btn-sm btn-primary" data-c="fdl" data-id="${E(m.id)}">⬇ تنزيل</button></div>`;
    },
    /** صورة غلاف مصغّرة للفيديو (JPEG صغير) وأبعاده، من الملف المحلي قبل الرفع */
    posterOf(file) {
      return new Promise((res) => {
        const v = document.createElement('video'), url = URL.createObjectURL(file); let done = false;
        const fin = (o) => { if (done) return; done = true; URL.revokeObjectURL(url); res(o); };
        v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url; setTimeout(() => fin(null), 8000);
        v.onerror = () => fin(null);
        v.onloadeddata = () => { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 4); } catch (_) { fin(null); } };
        v.onseeked = () => { try { const w = Math.min(360, v.videoWidth), h = Math.round(w * v.videoHeight / v.videoWidth), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h); let q = 0.7, d = c.toDataURL('image/jpeg', q); while (d.length > 40000 && q > 0.2) { q -= 0.15; d = c.toDataURL('image/jpeg', q); } fin(d.length <= 44000 ? { poster: d, ar: Math.round(v.videoWidth / v.videoHeight * 1000) / 1000 } : { ar: Math.round(v.videoWidth / v.videoHeight * 1000) / 1000 }); } catch (_) { fin(null); } };
      });
    },
    vcache: new Map(),
    /** يشغّل فيديو بطاقة: مباشرة (R2) أو بتجميع القطع (D1)؛ muted للتشغيل التلقائي */
    async vstart(el, auto) {
      if (!el || el.dataset.busy || el.dataset.on) return; el.dataset.busy = '1'; const id = el.dataset.id, size = +el.dataset.size;
      const lab = el.querySelector('.comm-vsz'); if (lab) lab.textContent = '⏳';
      try {
        if (!window.Vid) await UI.loadScript('src/vplayer.js').catch(() => {});
        const V = window.Vid, meta = { mode: el.dataset.mode, size, type: el.dataset.type, name: el.dataset.name };
        let src = this.vcache.get(id), cached = false;
        if (!src && V) { const cu = await V.blobUrl(id, meta, false); if (cu) { src = cu; cached = true; } }   // محفوظ على الجهاز: يبدأ فوراً ويعمل دون إنترنت
        if (!src) { if (el.dataset.mode === 'r2' && this.base()) src = this.base() + '/v1/files/' + id; else { const bl = await this.fetchFile(id, { mode: 'd1', chunks: Math.ceil(size / 262144), type: el.dataset.type, onProgress: (a, b) => { if (lab) lab.textContent = '⏳ ' + Math.min(100, Math.round(a * 100 / b)) + '%'; } }); src = URL.createObjectURL(bl); if (V) V.put(id, bl, meta); } this.vcache.set(id, src); }
        if (!el.isConnected) return;
        const v = document.createElement('video'); v.className = 'comm-vid'; v.playsInline = true; v.loop = true; v.controls = !auto; v.preload = 'auto'; v.src = src; v.dataset.id = id; v.setAttribute('aria-label', el.dataset.name || 'فيديو'); v.style.aspectRatio = el.style.aspectRatio;
        const w = V ? V.wrap(v, el, auto) : v;
        document.querySelectorAll('video.comm-vid').forEach((x) => { if (!x.paused) x.pause(); }); el.replaceWith(w); if (this._vio) this._vio.observe(v);
        if (V) { V.play(v); if (!cached && el.dataset.mode === 'r2' && V.tier().pre && +size <= V.tier().each) v.addEventListener('canplaythrough', () => { V.blobUrl(id, meta, true).then(() => V.drop(id)).catch(() => {}); }, { once: true }); V.plan(); }
        else { v.muted = !!auto; const pl = v.play(); if (pl) pl.catch(() => { v.controls = true; }); }
      } catch (_) { UI.toast('تعذّر تحميل الفيديو', 'error'); if (lab) lab.textContent = this.fsize(size); }
      delete el.dataset.busy;
    },
    /** تشغيل تلقائي صامت أثناء التمرير (يتوقف الباقي)، مثل الحالات وتيك توك */
    vwatch() {
      if (!('IntersectionObserver' in window)) return; if (this._vio) this._vio.disconnect();
      const auto = (el) => (window.Vid ? Vid.canAuto(el) : (el.dataset.mode === 'r2' || +el.dataset.size <= 3 * 1048576));
      this._vio = new IntersectionObserver((es) => { for (const en of es) { const t = en.target;
        if (t.tagName === 'VIDEO') { if (en.intersectionRatio < 0.4) { if (!t.paused) t.pause(); } else if (t.paused && !t.dataset.up) { if (window.Vid) Vid.play(t); else t.play().catch(() => {}); } continue; }
        if (en.intersectionRatio >= 0.5 && auto(t) && !(navigator.connection && navigator.connection.saveData)) { document.querySelectorAll('video.comm-vid').forEach((x) => { if (x !== t && !x.paused) x.pause(); }); this.vstart(t, true).then(() => { const v = document.querySelector('video.comm-vid[data-id="' + t.dataset.id + '"]'); if (v) this._vio.observe(v); }); } } }, { threshold: [0, 0.4, 0.5] });
      const wrapLoose = () => {
        if (!window.Vid) return;
        document.querySelectorAll('video.comm-vid').forEach((v) => {
          if (v.closest('.vwrap')) return;
          const p = v.parentNode, nxt = v.nextSibling;
          const w = Vid.wrap(v, v, false);
          if (p) p.insertBefore(w, nxt);
        });
      };
      document.querySelectorAll('.comm-vp, video.comm-vid[data-id]').forEach((x) => this._vio.observe(x));
      if (window.Vid) { wrapLoose(); Vid.refresh(); Vid.plan(); }
      else if (document.querySelector('.comm-vp, video.comm-vid')) UI.loadScript('src/vplayer.js').then(() => { wrapLoose(); Vid.refresh(); Vid.plan(); }).catch(() => {});
    },
    /** يجلب ملفاً مرفوعاً كاملاً كـ Blob (قطعاً في وضع D1 أو دفعة واحدة في R2) */
    async fetchFile(id, meta) {
      const parts = [];
      if (meta.mode === 'r2') { const x = await Control.fetchApi('/v1/files/' + id, {}, 120000); if (!x || !x.r.ok) throw new Error('تعذّر التحميل'); return x.r.blob(); }
      // تنزيل واحد فقط لكل ملف: إن طُلب الملف نفسه مرتين معاً (إعادة رسم/تمرير) ننتظر التنزيل الجاري بدل أن يكتبا في الأجزاء نفسها
      this._fpp = this._fpp || new Map(); if (this._fpp.has(id)) return this._fpp.get(id);
      // الأجزاء المنزَّلة تبقى في الذاكرة بين المحاولات الفاشلة فلا يضيع ما اكتمل على الشبكات الضعيفة، والمهلة تتّسع مع البطء
      this._fp = this._fp || new Map(); const got = this._fp.get(id) || []; this._fp.set(id, got);
      const run = (async () => {
        for (let n = got.length; n < meta.chunks; n++) {
          let ok = null;
          for (let t = 0; t < 3 && !ok; t++) { const x = await Control.fetchApi('/v1/files/' + id + '/' + n, { big: true }, 60000, null); if (x && x.r.ok) ok = await x.r.arrayBuffer(); }
          if (!ok) throw new Error('تعذّر التحميل');
          got.push(ok); if (meta.onProgress) meta.onProgress(Math.min(got.length, meta.chunks), meta.chunks);
        }
        this._fp.delete(id);
        return new Blob(got.slice(0, meta.chunks), { type: meta.type });
      })();
      this._fpp.set(id, run);
      try { return await run; } finally { this._fpp.delete(id); }
    },
    async fileMeta(id) { const x = await Control.fetchApi('/v1/files/' + id + '?meta=1', {}, 15000); if (!x || !x.r.ok) return null; return x.r.json().catch(() => null); },
    // ---------- منع فيديوهات المنصات الأخرى (تيك توك وغيرها): إقرار + فحص محلي + فحص بصري عند توفّره ----------
    BRAND_MSG: 'يبدو أن هذا الفيديو منزَّل من منصة أخرى (شعار/علامة مائية/بيانات). لا يُسمح بنشر محتوى منصات أخرى حفاظاً على حقوق أصحابه وسياسات تلك المنصات؛ انشر فيديو من تصويرك أو تملّك حقوقه.',
    async brandLocal(f) {
      if (/(tiktok|douyin|snaptik|ssstik|tikmate|musicaldown|savefrom|ssinstagram|snapinsta|igram|y2mate|snapchat|likee|kuaishou|yt1s|9xbuddy|savetik|tikwm)/i.test(f.name || '')) return true;
      try { const N = 262144, dec = new TextDecoder('latin1'), re = /(tiktok|douyin|bytedance|musical\.ly|zhiliaoapp|snssdk|kuaishou|likee|snapchat|instagram|youtube|youtu\.be|yt-dlp|youtube-dl|facebook|fb_video)/i; const h = dec.decode(new Uint8Array(await f.slice(0, N).arrayBuffer())), t = f.size > N ? dec.decode(new Uint8Array(await f.slice(-N).arrayBuffer())) : ''; return re.test(h) || re.test(t); } catch (_) { return false; }
    },
    /** ≤3 إطارات مصغّرة (15% و50% و85%) لفحص الشعارات والعلامات المائية على الخادم */
    framesOf(file) {
      return new Promise((res) => {
        const v = document.createElement('video'), url = URL.createObjectURL(file), out = []; let done = false, k = 0; const P = [0.15, 0.5, 0.85];
        const fin = () => { if (done) return; done = true; URL.revokeObjectURL(url); res(out); };
        v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url; setTimeout(fin, 15000); v.onerror = fin;
        const seek = () => { if (k >= P.length) return fin(); try { v.currentTime = Math.max(0, (v.duration || 1) * P[k]); } catch (_) { fin(); } };
        v.onloadeddata = seek;
        v.onseeked = () => { try { const w = Math.min(320, v.videoWidth), h = Math.round(w * v.videoHeight / v.videoWidth), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h); let q = 0.7, d = c.toDataURL('image/jpeg', q); while (d.length > 90000 && q > 0.2) { q -= 0.15; d = c.toDataURL('image/jpeg', q); } if (d.length <= 110000) out.push(d); } catch (_) { /* إطار تالف */ } k++; seek(); };
      });
    },
    /** يعيد true إن حجب الخادم الفيديو بصرياً (ويكون قد حذفه) */
    async scanVideo(file, att) {
      const fr = await this.framesOf(file); if (!fr.length) return false;
      const x = await Control.fetchApi('/v1/files/' + att.id + '/scan', { method: 'POST', headers: { Authorization: 'Bearer ' + this.st.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ frames: fr }) }, 60000);
      return !!(x && x.r.status === 422);
    },
    /** يرفع ملفاً: init ثم قطع (D1) أو رفع مباشر (R2). يعيد وصف المرفق أو يرمي خطأً مقروءاً */
    async upload(file, onp) {
      const init = await this.call('/v1/files', { method: 'POST', body: { name: file.name || 'file', type: file.type || 'application/octet-stream', size: file.size, own: /^video\//.test(file.type || '') ? true : undefined } });
      if (!init) throw new Error('لا اتصال بالخادم'); if (!init.ok) throw new Error(init.error || 'تعذّر الرفع');
      const hd = { Authorization: 'Bearer ' + this.st.token };
      if (init.mode === 'r2') {
        const x = await Control.fetchApi('/v1/files/' + init.id + '/up', { method: 'POST', headers: hd, body: file }, 600000); const j = x ? await x.r.json().catch(() => ({})) : null;
        if (!j || !j.ok) throw new Error((j && j.error) || 'انقطع الرفع'); onp && onp(1); return Object.assign({ t: 'file' }, j.file);
      }
      for (let n = 0; n < init.chunks; n++) {
        const part = file.slice(n * init.chunk, (n + 1) * init.chunk); let ok = false;
        for (let t = 0; t < 3 && !ok; t++) { const x = await Control.fetchApi('/v1/files/' + init.id + '/' + n, { method: 'POST', headers: hd, body: part }, 60000); ok = !!(x && x.r.ok); }
        if (!ok) { this.call('/v1/files/' + init.id, { method: 'DELETE' }); throw new Error('انقطع الرفع، أعد المحاولة'); } onp && onp((n + 1) / init.chunks);
      }
      const d = await this.call('/v1/files/' + init.id + '/done', { method: 'POST' }); if (!d || !d.ok) throw new Error((d && d.error) || 'تعذّر إنهاء الرفع'); return Object.assign({ t: 'file' }, d.file);
    },
    // ---------- مزامنة منشورات المجموعات الخاصة بعد غياب ----------
    gnew: {}, gseen: 0,
    async gstore() { return (await Store.get('gsync').catch(() => null)) || {}; },
    /** يجلب منشورات كل مجموعة منذ آخر مزامنة (حتى 5 صفحات لكل مجموعة) ويحفظها محلياً، ويعدّ الجديد منذ آخر زيارة */
    syncGroups(auto) {
      if (this._gs) return this._gs;
      this._gs = (async () => {
        if (!this.st.user || navigator.onLine === false) return null;
        if (!this.api() && Control.chp) await Promise.race([Control.chp, new Promise((r) => setTimeout(r, 6000))]);
        if (!this.api()) return null;
        await this.loadGroups(); if (!this.groups.length) return { total: 0, since: 0 };
        const st = await this.gstore(); let total = 0, since = 0;
        for (const g of this.groups) {
          const key = 'g' + g.id, rec = st[key] || { last: 0, seen: 0, posts: [] }, first = !rec.last; let before = 0, got = [], pages = 0;
          for (;;) {
            const r = await this.call('/v1/posts?scope=' + encodeURIComponent('group:' + g.id) + (before ? '&before=' + before : '')); if (!r || !r.posts) { got = null; break; }
            got = got.concat(r.posts); pages++; before = r.posts.length ? r.posts[r.posts.length - 1].id : 0;
            const oldest = r.posts.length ? Math.min(...r.posts.map((p) => p.ts)) : 0;
            if (r.posts.length < 20 || oldest <= rec.last || pages >= (first ? 1 : 5)) break;
          }
          if (got === null) continue;   // تعذّرت هذه المجموعة؛ نكمل بغيرها ونعيد لاحقاً
          const fresh = got.filter((p) => p.ts > rec.last), byId = new Map(rec.posts.map((p) => [p.id, p]));
          for (const p of got) byId.set(p.id, p);
          rec.posts = [...byId.values()].sort((a, b) => b.id - a.id).slice(0, 100);
          if (!first && fresh.length) { total += fresh.length; since = since ? Math.min(since, rec.last) : rec.last; }
          this.gnew[g.id] = first ? 0 : fresh.filter((p) => p.ts > (rec.seen || 0) && !p.mine).length;
          rec.last = Math.max(rec.last, ...got.map((p) => p.ts), 0); rec.sync = Date.now(); st[key] = rec;
        }
        await Store.set('gsync', st).catch(() => {});
        if (auto && total > 0) UI.toast('🔄 مزامنة المجموعات: ' + total + ' منشور جديد منذ ' + absT(since), 'info', 6000);
        if (this.sheet && this.view === 'me') this.grpList();
        return { total, since };
      })().finally(() => { this._gs = null; });
      return this._gs;
    },
    /** عند فتح مجموعة: نحفظ وقت الزيارة ونتذكّر الوقت السابق لنفصل «الجديد» عن القديم */
    async groupOpened(gid) {
      const st = await this.gstore(), rec = st['g' + gid] || { last: 0, seen: 0, posts: [] }; this.gseen = rec.seen || 0; rec.seen = Date.now(); st['g' + gid] = rec; this.gnew[gid] = 0;
      await Store.set('gsync', st).catch(() => {});
    },
    async loadGroups() {
      if (!this.st.user) { this.groups = []; this.invites = []; return; }
      const r = await this.call('/v1/groups'); if (r && r.groups) { this.groups = r.groups; this.invites = r.invites || []; if (this.sheet && this.view === 'me') this.grpList(); }
    },
    grpList() {
      const h = document.getElementById('comm-grp'); if (!h) return;
      h.innerHTML = `<div class="ctl-card"><strong>🔒 المجموعات الخاصة (${this.groups.length})</strong>${this.invites.length ? '<h4>دعوات</h4>' + this.invites.map((g) => `<div class="admin-row"><span class="grow">🔒 ${E(g.name)}</span><button class="btn btn-sm btn-primary" data-c="gop" data-op="accept" data-id="${g.id}">قبول</button><button class="btn btn-sm" data-c="gop" data-op="decline" data-id="${g.id}">رفض</button></div>`).join('') : ''}`
        + (this.groups.length ? this.groups.map((g) => `<div class="admin-row"><span class="grow comm-lnk" data-c="scope" data-k="group:${g.id}">🔒 ${E(g.name)}${this.gnew[g.id] ? ` <span class="badge">🆕 ${this.gnew[g.id]}</span>` : ''} <small class="muted">${g.members} عضو${g.role === 'o' ? ' • مالك' : ''}</small></span><button class="btn btn-sm" aria-label="إعدادات المجموعة" title="إعدادات المجموعة" data-c="grp" data-id="${g.id}">⚙️</button></div>`).join('') : '<p class="muted sm">أنشئ مجموعة مغلقة لأصدقائك أو فريقك أو عملائك، لا يراها غيرهم.</p>')
        + '<div class="comm-bar"><button class="btn btn-primary btn-sm" data-c="gnew">➕ مجموعة جديدة</button></div></div>';
    },
    av(a, big) {
      const cls = 'comm-av' + (big ? ' big' : ''), ini = ((a && a.name) || '؟').trim().slice(0, 1);
      return a && a.av && this.base() ? `<img class="${cls}" alt="" loading="lazy" src="${E(this.base() + '/v1/u/' + a.id + '/av?v=' + a.av)}">` : `<span class="${cls}" aria-hidden="true">${E(ini)}</span>`;
    },
    findPost(id) { return this.feed.concat(this.pfeed || []).find((x) => x.id === id); },
    destName(k) { if (k === 'platform') return 'المنصة'; if (k.startsWith('group:')) { const g = this.groups.find((x) => 'group:' + x.id === k); return g ? g.name : 'مجموعة خاصة'; } const a = (Store.db.registry || []).find((x) => x.type === 'addon' && 'addon:' + x.content === k); return a ? a.name : (this.ctx && 'addon:' + this.ctx.id === k ? this.ctx.name : String(k).slice(6)); },
    card(p, full) {
      const me = this.st.user, au = p.author, link = au.id ? ` data-c="prof" data-id="${au.id}"` : '';
      const tags = (p.scopes || []).filter((k) => k !== 'platform').map((k) => `<button type="button" class="comm-tag" data-c="scope" data-k="${E(k)}" title="فتح هذه الجهة">${k.startsWith('group:') ? '🔒' : '📍'} ${E(this.destName(k))}</button>`).join('');
      return `<article class="ctl-card comm-post${p.official ? ' official' : ''}"><header class="comm-ph"><button type="button" class="comm-avb"${link} aria-label="صفحة ${E(au.name)}">${p.official ? '<span class="comm-av" aria-hidden="true">⭐</span>' : this.av(au)}</button><span class="grow"><strong${link} class="${au.id ? 'comm-lnk' : ''}">${E(au.name)}</strong>${KIND_L[au.kind] ? ` <span class="badge">${KIND_L[au.kind]}</span>` : ''}${p.official ? ' <span class="badge">رسمي</span>' : ''}${p.pin ? ' <span class="badge">📌 مثبّت</span>' : ''}<small>${ago(p.ts)}${this.scope.startsWith('group:') ? ' · ' + E(absT(p.ts)) : ''}</small></span></header>`
        + (p.text ? `<p class="comm-tx">${E(p.text)}</p>` : '') + (p.media || []).map((m) => this.media(m)).join('') + (okUrl(p.link) ? `<p><a href="${E(p.link)}" target="_blank" rel="noopener noreferrer">${E(p.link)}</a></p>` : '')
        + (tags ? `<div class="comm-tags">${tags}</div>` : '')
        + Control.rxBar({ id: 'p' + p.id }) + `<footer>${full ? '' : `<button class="btn btn-sm" data-c="comments" data-id="${p.id}">💬 ${p.comments || 0}</button>`}<button class="btn btn-sm" data-c="gift" data-id="${p.id}">🎁 هدية</button><button class="btn btn-sm" data-c="share" data-id="${p.id}">📤 مشاركة</button>${p.text && !this.hasVid(p) ? `<button class="btn btn-sm" data-c="copy" data-id="${p.id}">📋 نسخ</button>` : ''}`
        + (me && p.mine ? `<button class="btn btn-sm" data-c="del" data-id="${p.id}">🗑 حذف</button>` : '') + (!p.mine ? `<button class="btn btn-sm" data-c="report" data-id="${p.id}">🚩 بلاغ</button>` : '')
        + (this.owner ? `<button class="btn btn-sm" data-c="mod" data-op="pin" data-id="${p.id}">${p.pin ? '📍 إلغاء التثبيت' : '📌 تثبيت'}</button><button class="btn btn-sm" data-c="mod" data-op="hide" data-id="${p.id}">🙈 إخفاء</button><button class="btn btn-sm btn-danger" data-c="mod" data-op="delpost" data-id="${p.id}">🗑 حذف</button>${au.id ? `<button class="btn btn-sm btn-danger" data-c="mod" data-op="ban" data-id="${au.id}">🚫 حظر</button>` : ''}` : '') + '</footer></article>';
    },
    /** الأصدقاء المباشر: يُحمَّل ملفه عند أول فتح */
    chatView(b) {
      if (window.Chat) return Chat.view(b); b.innerHTML = this.skel();
      UI.loadScript('src/chat.js').then(() => { if (this.view === 'chat') this.render(); }).catch(() => { b.innerHTML = this.empty('📡', 'تعذّر تحميل الأصدقاء', 'تحقق من الاتصال ثم أعد المحاولة.'); });
    },
    adsView(b) {
      if (window.Commerce) return Commerce.init().then(() => { if (b.isConnected && this.view === 'ads') Commerce.renderAdsView(b); });
      b.innerHTML = this.skel();
      UI.loadScript('src/commerce.js').then(() => Commerce.init()).then(() => { if (this.view === 'ads') this.render(); }).catch(() => {});
    },
    skel() { return '<div class="comm-sk" aria-hidden="true"></div><div class="comm-sk"></div><div class="comm-sk"></div>'; },
    empty(ico, t, d, btn) { return `<div class="comm-empty"><div class="ico" aria-hidden="true">${ico}</div><strong>${E(t)}</strong><p class="muted">${E(d)}</p>${btn || ''}</div>`; },
    render() {
      const b = document.getElementById('comm-body'); if (!b) return;
      const f = { feed: this.feedView, compose: this.composeView, sent: this.sentView, comments: this.commentsView, grp: this.grpView, chan: this.chanView, mine: this.mineView, ads: this.adsView, me: this.meView, edit: this.editView, prof: this.profView, owner: this.ownerView, verify: this.verifyView, forgot: this.forgotView, guard: this.guardView, chat: this.chatView }[this.view];
      (f || this.feedView).call(this, b); this.vwatch();
    },
    /** الشريط العلوي: ثابت لا يختفي مع تمرير المنشورات، ويُمرَّر أفقياً (دائرة الحساب، حقل التفكير، بحث، ثم المرشِّحات) */
    bar() {
      const me = this.st.user, ch = [['all', 'الكل'], ['official', '⭐ الرسمي'], ['vid', '🎬 الفيديو'], ['img', '🖼 الصور']].concat(me ? [['following', '👥 المتابَعون']] : []);
      const chip = (k, l) => `<button type="button" class="chip${this.filter === k ? ' on' : ''}" data-c="filter" data-k="${k}" aria-pressed="${this.filter === k}">${l}</button>`;
      let h = '<div class="comm-fbar" role="toolbar" aria-label="شريط المنشورات"><div class="comm-fscroll">';
      h += me ? `<button type="button" class="comm-avb" data-c="go" data-v="me" aria-label="حسابي">${this.av(me)}</button>` : '<button type="button" class="comm-avb" data-c="go" data-v="me" aria-label="تسجيل الدخول"><span class="comm-av" aria-hidden="true">👤</span></button>';
      h += `<button class="comm-say" type="button" data-c="compose">${me ? 'بماذا تفكر يا ' + E(me.name) + '؟' : 'سجّل دخولك لتنشر وتعلّق'}</button>`;
      h += this.searching ? `<input class="comm-search" id="comm-q" type="search" maxlength="60" placeholder="ابحث في المنشورات…" aria-label="بحث في المنشورات" value="${E(this.q)}"><button type="button" class="chip" data-c="search" aria-label="إغلاق البحث">✕</button>` : `<button type="button" class="chip comm-sbtn" data-c="search" aria-label="بحث">🔍 بحث</button>`;
      h += ch.map(([k, l]) => chip(k, l)).join('');
      h += '<button type="button" class="chip" data-c="vset" aria-label="إعدادات الفيديو">🎚 الفيديو</button>';
      const ak = this.ctx ? 'addon:' + this.ctx.id : this.scope !== 'platform' ? this.scope : '';
      if (ak) h += `<button type="button" class="chip${this.scope !== 'platform' ? ' on' : ''}" data-c="scope" data-k="${E(ak)}">${ak.startsWith('group:') ? '🔒' : '📍'} ${E(this.destName(ak))}</button>${ak.startsWith('group:') ? `<button type="button" class="chip" data-c="grp" data-id="${E(ak.slice(6))}">⚙️ المجموعة</button>` : ''}<button type="button" class="chip${this.scope === 'platform' ? ' on' : ''}" data-c="scope" data-k="platform">🌐 المنصة</button>`;
      return h + '</div></div>';
    },
    feedView(b) {
      b.innerHTML = this.bar() + '<div id="comm-list"></div>'; this.list();
      const q = b.querySelector('#comm-q');
      if (q) { q.oninput = () => { this.q = q.value; this.list(); }; q.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); this.feed = []; this.load(); } }; if (this.focusQ) { q.focus(); this.focusQ = false; } }
    },
    list() {
      const el = document.getElementById('comm-list'); if (!el) return; let h = '';
      if (this.conn === 'off') {
        h += this.empty('🌐', 'المنصة التفاعلية غير مفعّلة بعد', 'لم يربط المالك الخادم السحابي. تجد إعلانات المالك في تبويب «القناة».', '<button class="btn btn-primary" data-c="go" data-v="chan">📣 فتح القناة</button>');
      } else if (this.conn === 'err') {
        h += this.empty('📡', 'تعذّر الاتصال بالخادم', 'قد يكون النطاق المباشر محجوباً أو الشبكة ضعيفة. اضغط «الاتصال بدون VPN» لاختيار أسرع مسار تلقائياً أو إضافة رابط بديل.' + (this.errNote ? ' (' + this.errNote + ')' : ''), '<button class="btn btn-primary" data-c="reload">🔄 إعادة المحاولة</button> <button class="btn" data-c="diag">🚀 الاتصال بدون VPN</button> <button class="btn" data-c="go" data-v="chan">📣 القناة</button>');
      } else if (this.conn === 'load' && !this.feed.length) h += this.skel();
      else {
        if (this.snapTs) h += `<div class="ctl-card" role="status"><strong>📴 تصفّح دون اتصال</strong><p class="muted sm">هذه نسخة محفوظة بتاريخ ${E(new Date(this.snapTs).toLocaleString('ar'))}. الفيديوهات المحفوظة على جهازك تعمل، وبقية المحتوى يظهر عند عودة الاتصال.</p><button class="btn btn-sm" data-c="reload">🔄 تحديث</button></div>`;
        const k = this.q.trim().toLowerCase();
        const list = this.feed.filter((p) => (this.filter === 'official' ? p.official : this.filter === 'img' ? (p.media || []).some((m) => m.t === 'img' || (m.t === 'file' && /^image\//.test(m.type || ''))) : this.filter === 'vid' ? (p.media || []).some((m) => m.t === 'vid' || (m.t === 'file' && /^video\//.test(m.type || ''))) : true) && (!k || (p.text + ' ' + p.author.name).toLowerCase().includes(k)));
        const gs = /^group:\d+$/.test(this.scope) && this.gseen ? this.gseen : 0, di = gs ? list.findIndex((p) => p.ts <= gs) : -1;
        h += list.length ? list.map((p, i) => (gs && i === (di < 0 ? list.length : di) && i > 0 ? `<p class="comm-newdiv" role="separator">⬆ منشورات جديدة منذ زيارتك الأخيرة (${E(absT(gs))})</p>` : '') + this.card(p)).join('') + (this.more ? '<div class="comm-bar"><button class="btn" data-c="more">عرض المزيد</button></div>' : '') : this.empty(k ? '🔍' : '📝', k ? 'لا نتائج مطابقة' : 'لا منشورات هنا بعد', k ? 'جرّب كلمة أخرى، أو اضغط Enter للبحث في الخادم.' : (this.scope === 'platform' ? 'كن أول من ينشر في منصة العيسائي.' : 'كن أول من ينشر في مجتمع هذه الإضافة.'), '<button class="btn btn-primary" data-c="compose">✏️ منشور جديد</button>');
      }
      el.innerHTML = h + '<div id="comm-eco-feed"></div>';
      const ecoFeed = document.getElementById('comm-eco-feed');
      if (ecoFeed && window.Commerce) Commerce.renderFeedExtras(ecoFeed, { hasLiveFeed: this.feed.length > 0 });
    },
    /** كل الوجهات الممكنة: المنصة، إضافاتك المثبّتة، وصفحاتك الخارجية */
    dests() {
      const l = [{ k: 'platform', n: '🌐 منصة العيسائي برو' }];
      (Store.db.registry || []).filter((a) => a.type === 'addon').forEach((a) => l.push({ k: 'addon:' + a.content, n: (a.icon || '🧩') + ' ' + a.name }));
      if (this.ctx && !l.some((x) => x.k === 'addon:' + this.ctx.id)) l.push({ k: 'addon:' + this.ctx.id, n: '🧩 ' + this.ctx.name });
      this.groups.forEach((g) => l.push({ k: 'group:' + g.id, n: '🔒 ' + g.name }));
      (this.st.pages || []).forEach((g) => l.push({ k: 'page:' + g.id, n: '🔗 ' + g.name, u: g.u }));
      return l;
    },
    composeView(b) {
      if (!this.st.user) return this.go('me');
      const d = this.draft, all = this.dests(), pages = this.st.pages;
      d.dest = (d.dest || []).filter((k) => all.some((x) => x.k === k)); if (!d.dest.length) d.dest = [this.scope === 'platform' || all.some((x) => x.k === this.scope) ? this.scope : 'platform'];
      b.innerHTML = `<form class="comm-form" data-f="post"><h3>✏️ منشور جديد</h3><textarea class="field" name="text" rows="5" maxlength="3000" placeholder="اكتب منشورك…" aria-label="نص المنشور">${E(d.text)}</textarea>
        <label class="lbl" for="cm-link">رابط (اختياري)</label><input id="cm-link" class="field" name="link" dir="ltr" maxlength="300" value="${E(d.link)}" placeholder="https://">
        <div class="comm-bar"><label class="btn btn-sm">🖼 إضافة صورة<input type="file" accept="image/*" name="img" hidden></label><label class="btn btn-sm">📎 ملف أو فيديو<input type="file" name="file" hidden></label><button type="button" class="btn btn-sm" data-c="addvid">🎬 رابط فيديو</button></div><p class="muted sm" id="cm-up" role="status" hidden></p>
        <div class="comm-thumbs">${d.media.map((m, i) => `<span class="comm-th">${m.t === 'img' ? `<img alt="" src="${E(m.d)}">` : m.t === 'file' ? (m.poster ? `<img alt="" src="${E(m.poster)}">` : '') + '📎 ' + E(m.name.slice(0, 24)) + ' (' + this.fsize(m.size) + ')' : '🎬 ' + E(m.u.slice(8, 40))}<button type="button" class="btn btn-sm" data-c="rmmedia" data-i="${i}" aria-label="حذف المرفق">✕</button></span>`).join('')}</div>
        <div class="comm-dd"><button type="button" class="btn comm-ddb" data-ddt="dest" aria-haspopup="listbox" aria-expanded="false">📍 أين يُنشر؟ اختر الجهات ▾</button>
          <div class="comm-ddp" role="listbox" aria-label="جهات النشر" hidden>${all.map((x) => `<label class="comm-ddi"><input type="checkbox" data-dk="${E(x.k)}"${d.dest.includes(x.k) ? ' checked' : ''}> ${E(x.n)}</label>`).join('')}</div></div>
        <div class="comm-dchips" id="cm-chips" aria-live="polite"></div>
        <div class="comm-dd"><button type="button" class="btn comm-ddb" data-ddt="pages" aria-haspopup="true" aria-expanded="false">🔗 صفحاتي الخارجية (فيسبوك، واتساب…) ▾</button>
          <div class="comm-ddp" hidden>${pages.length ? pages.map((g) => `<div class="comm-ddi"><span class="grow">🔗 ${E(g.name)} <small dir="ltr">${E(g.u.slice(8, 38))}</small></span><button type="button" class="btn btn-sm" data-pdel="${E(g.id)}" aria-label="حذف ${E(g.name)}">🗑</button></div>`).join('') : '<p class="muted sm">لم تضف صفحات بعد.</p>'}
            <div class="comm-padd"><select class="field" name="ptype" aria-label="نوع الصفحة">${PAGE_T.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><input class="field" name="pname" maxlength="30" placeholder="اسم الصفحة (اختياري)" aria-label="اسم الصفحة"><input class="field" name="purl" dir="ltr" maxlength="300" placeholder="https://facebook.com/صفحتك" aria-label="رابط الصفحة"><button type="button" class="btn btn-primary btn-sm" data-padd>＋ إضافة إلى الوجهات</button></div></div></div>
        <p class="muted sm">المنصة والإضافات تصلها نسخة واحدة فوراً. الصفحات الخارجية تفتح بعد النشر بزر لكل صفحة مع نسخ النص (المتصفح لا يسمح بالنشر المباشر لمواقع الغير؛ التطبيق المغلَّف يتصل مباشرة بعد ربط حساباتك).</p>
        <div class="comm-bar"><button class="btn btn-primary" type="submit">🚀 نشر</button><button type="button" class="btn" data-c="go" data-v="feed">إلغاء</button></div></form>`;
      const f = b.querySelector('form'), keep = () => { d.text = f.elements.text.value; d.link = f.elements.link.value; };
      const closeAll = () => f.querySelectorAll('.comm-ddp').forEach((x) => { x.hidden = true; }), chips = () => {
        const c = f.querySelector('#cm-chips'), cur = this.dests();
        c.innerHTML = d.dest.length ? d.dest.map((k) => { const x = cur.find((y) => y.k === k); return x ? `<button type="button" class="comm-dchip" data-rm="${E(k)}" title="إزالة">✓ ${E(x.n)}</button>` : ''; }).join('') : '<span class="muted sm">اختر جهة نشر واحدة على الأقل</span>';
        f.querySelectorAll('input[data-dk]').forEach((i) => { i.checked = d.dest.includes(i.dataset.dk); });
      }; chips();
      f.addEventListener('click', (e) => {
        const t = e.target.closest('[data-ddt]'), rm = e.target.closest('[data-rm]'), del = e.target.closest('[data-pdel]');
        if (t) { const p = t.nextElementSibling, was = !p.hidden; closeAll(); p.hidden = was; t.setAttribute('aria-expanded', String(!was)); return; }
        if (rm) { d.dest = d.dest.filter((k) => k !== rm.dataset.rm); chips(); return; }
        if (del) { this.st.pages = this.st.pages.filter((g) => g.id !== del.dataset.pdel); d.dest = d.dest.filter((k) => k !== 'page:' + del.dataset.pdel); this.save(); this.pushLinks(); keep(); this.render(); const bt = document.querySelector('[data-ddt=pages]'); if (bt) bt.click(); return; }
        if (e.target.closest('[data-padd]')) {
          const x = f.elements, u = x.purl.value.trim(); if (!okUrl(u)) return UI.toast('رابط الصفحة يبدأ بـ https://', 'warn');
          if (this.st.pages.length >= 8) return UI.toast('الحد 8 صفحات', 'warn');
          const tl = (PAGE_T.find((y) => y[0] === x.ptype.value) || [0, 'صفحة'])[1], g = { id: 'g' + Date.now().toString(36), name: x.pname.value.trim().slice(0, 30) || tl, u };
          this.st.pages.push(g); d.dest.push('page:' + g.id); this.save(); this.pushLinks(); keep(); this.render(); UI.toast('أُضيفت الصفحة إلى جهات النشر', 'success');
        }
      });
      f.addEventListener('change', (e) => { const i = e.target.closest('input[data-dk]'); if (!i) return; d.dest = d.dest.filter((k) => k !== i.dataset.dk); if (i.checked) d.dest.push(i.dataset.dk);
        if (i.checked) { const gk = i.dataset.dk.startsWith('group:'); d.dest = d.dest.filter((k) => k === i.dataset.dk || (gk ? false : !k.startsWith('group:'))); if (gk) UI.toast('منشور المجموعة الخاصة لا يُنشر في غيرها', 'info'); }
        chips(); closeAll(); f.querySelector('[data-ddt=dest]').setAttribute('aria-expanded', 'false'); });
      f.elements.img.onchange = async () => { keep(); const fl = f.elements.img.files[0]; if (!fl) return; if (d.media.length >= 4) return UI.toast('الحد 4 مرفقات', 'warn'); try { d.media.push({ t: 'img', d: await this.compress(fl) }); } catch (_) { UI.toast('تعذّرت معالجة الصورة', 'error'); } this.render(); };
      f.elements.file.onchange = async () => {
        keep(); const fl = f.elements.file.files[0]; f.elements.file.value = ''; if (!fl) return;
        if (d.media.length >= 4) return UI.toast('الحد 4 مرفقات', 'warn'); if (!this.st.user) return UI.toast('سجّل الدخول لرفع الملفات', 'warn');
        const isV = /^video\//.test(fl.type);
        if (isV) {
          if (!(await UI.confirm('أقرّ بأن هذا الفيديو من تصويري أو أملك حقوق نشره، وأنه ليس منزَّلاً من تيك توك أو إنستغرام أو يوتيوب أو أي منصة أخرى ولا يحمل شعاراً أو علامة مائية لها. سيُفحص الفيديو وقد يُرفض تلقائياً.', { title: '🎬 إقرار ملكية الفيديو', okText: 'أقرّ وأتابع', danger: false }))) return;
          if (await this.brandLocal(fl)) return UI.toast('🚫 ' + this.BRAND_MSG, 'error', 9000);
        }
        const st = document.getElementById('cm-up'); st.hidden = false; st.textContent = '⏳ جارٍ رفع «' + fl.name + '» 0%'; this.uploading = true;
        try { const pst = isV ? await this.posterOf(fl) : null; const att = await this.upload(fl, (x) => { st.textContent = '⏳ جارٍ رفع «' + fl.name + '» ' + Math.round(x * 100) + '%'; });
          if (isV) { st.textContent = '🔎 جارٍ فحص الفيديو…'; if (await this.scanVideo(fl, att)) { this.uploading = false; st.hidden = true; return UI.toast('🚫 ' + this.BRAND_MSG, 'error', 9000); } }
          if (pst) Object.assign(att, pst); d.media.push(att); UI.toast('✅ تم رفع الملف', 'success'); }
        catch (er) { UI.toast(er.message || 'تعذّر الرفع', 'error', 6000); } this.uploading = false; if (this.sheet && this.view === 'compose') this.render();
      };
      f.onsubmit = async (e) => {
        e.preventDefault(); if (this.uploading) return UI.toast('انتظر اكتمال رفع الملف', 'warn'); keep(); const t = d.text.trim(), l = d.link.trim(); if (!t && !d.media.length) return UI.toast('اكتب نصاً أو أضف صورة', 'warn'); if (l && !okUrl(l)) return UI.toast('الرابط يبدأ بـ https://', 'warn');
        if (!d.dest.length) return UI.toast('اختر جهة نشر واحدة على الأقل', 'warn');
        const sc = d.dest.filter((k) => k === 'platform' || k.startsWith('addon:') || k.startsWith('group:')), ext = d.dest.filter((k) => k.startsWith('page:')).map((k) => this.st.pages.find((g) => 'page:' + g.id === k)).filter(Boolean);
        if (sc.length) { const r = await this.call('/v1/posts', { method: 'POST', body: { text: t, link: l, media: d.media, scopes: sc } }); if (!r || !r.ok) return UI.toast(r && r.error ? (r.error === 'rate' ? 'تجاوزت حد النشر، حاول لاحقاً' : r.error) : 'تعذّر النشر: لا اتصال بالخادم', 'error'); }
        const txt = t + (l ? '\n' + l : '') + d.media.filter((m) => m.t === 'vid').map((m) => '\n' + m.u).join('');
        this.sent = { names: sc.map((k) => this.destName(k)), ext, txt }; this.draft = { text: '', link: '', media: [], dest: [] }; this.go('sent'); this.load();
      };
    },
    /** نتيجة النشر: ما وصل فعلاً، وأزرار الصفحات الخارجية (نسخ النص ثم فتح الصفحة) */
    sentView(b) {
      const r = this.sent; if (!r) return this.go('feed');
      b.innerHTML = `<div class="ctl-card comm-me"><div class="ico" aria-hidden="true" style="font-size:2.2rem">✅</div><strong>تم النشر</strong>${r.names.length ? `<p>وصل إلى: ${r.names.map((n) => `<span class="comm-dchip">✓ ${E(n)}</span>`).join(' ')}</p>` : ''}</div>`
        + (r.ext.length ? `<div class="ctl-card"><strong>صفحاتك الخارجية</strong><p class="muted sm">يُنسخ النص ثم تُفتح الصفحة، فألصقه وانشر.</p>${r.ext.map((g, i) => `<div class="admin-row"><span class="grow">🔗 ${E(g.name)}</span><button class="btn btn-sm btn-primary" data-c="ext" data-i="${i}">📋 انسخ وافتح</button></div>`).join('')}</div>` : '')
        + '<div class="comm-bar"><button class="btn" data-c="sharesent">📤 مشاركة عبر تطبيقات الجهاز</button><button class="btn btn-primary" data-c="go" data-v="feed">عودة للموجز</button></div>';
    },
    async commentsView(b) {
      const p = this.findPost(this.post); if (!p) return this.go('feed');
      b.innerHTML = '<button class="btn btn-sm" data-c="go" data-v="feed">→ رجوع</button>' + this.card(p, true) + '<div id="comm-cm"><p class="muted">جارٍ التحميل…</p></div>' + (this.st.user ? '<form class="comm-form" data-f="cm"><textarea class="field" name="text" rows="2" maxlength="800" placeholder="اكتب تعليقاً" aria-label="تعليق"></textarea><div class="comm-bar"><button class="btn btn-primary" type="submit">إرسال</button></div></form>' : '<div class="comm-bar"><button class="btn" data-c="go" data-v="me">سجّل الدخول للتعليق</button></div>');
      const show = async () => { const r = await this.call('/v1/posts/' + p.id + '/comments'), h = document.getElementById('comm-cm'); if (h) h.innerHTML = r && r.comments ? (r.comments.length ? r.comments.map((c) => `<div class="comm-cm"><strong>${E(c.author.name)}</strong> <small>${ago(c.ts)}</small><p>${E(c.text)}</p></div>`).join('') : '<p class="muted">لا تعليقات بعد.</p>') : '<p class="muted">تعذّر التحميل.</p>'; };
      show(); const f = b.querySelector('form');
      if (f) f.onsubmit = async (e) => { e.preventDefault(); const v = f.elements.text.value.trim(); if (!v) return; const r = await this.call('/v1/posts/' + p.id + '/comments', { method: 'POST', body: { text: v } }); if (!r || !r.ok) return UI.toast('تعذّر الإرسال', 'error'); f.elements.text.value = ''; p.comments = (p.comments || 0) + 1; show(); };
    },
    chanView(b) {
      const items = Control.visible().slice(0, 30), ch = this.channels(), c = (Control.ch && Control.ch.contact) || {};
      let h = '<div class="comm-bar"><button class="btn" data-c="contact">📩 تواصل مع المالك</button><button class="btn" data-c="shareapp">📤 شارك العيسائي برو</button></div>';
      if (ch.length) h += '<div class="ctl-card"><strong>صفحات المالك وقنواته</strong><div class="comm-bar">' + ch.map((x) => `<a class="btn btn-sm" href="${E(x.url)}" target="_blank" rel="noopener noreferrer">${E(x.name)}</a>`).join('') + '</div></div>';
      h += items.length ? items.map((i) => `<article class="ctl-card"><header><strong>${E(i.title)}</strong>${i.pin ? ' <span class="badge">📌</span>' : ''}</header>${i.body ? `<p class="comm-tx">${E(i.body)}</p>` : ''}${Control.rxBar(i)}<footer>${i.link ? `<a class="btn btn-sm" href="${E(i.link)}" target="_blank" rel="noopener noreferrer">فتح الرابط</a>` : ''}<button class="btn btn-sm" data-c="shareitem" data-id="${E(i.id)}">📤 مشاركة</button><button class="btn btn-sm" data-c="reportitem" data-id="${E(i.id)}">🚩 بلاغ</button></footer></article>`).join('') : this.empty('📣', 'لا إعلانات الآن', 'ستظهر هنا إعلانات المالك وتحديثاته.');
      if (c.note) h += `<p class="muted">${E(c.note)}</p>`; b.innerHTML = h + '<div id="comm-eco-chan"></div>';
      const ecoCh = document.getElementById('comm-eco-chan');
      if (ecoCh && window.Commerce) Commerce.renderChannelsSection(ecoCh);
      Control.loadCounts(items.map((i) => i.id)).then((ok) => { if (ok && this.view === 'chan' && this.sheet) { const y = b.scrollTop; this.chanView(b); b.scrollTop = y; } });
    },
    plan(code) { try { const p = JSON.parse(decodeURIComponent(escape(atob(code.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))))); return p && typeof p === 'object' ? p : null; } catch (_) { return null; } },
    mineView(b) {
      const aid = Control.st.aid, subs = Object.entries(Control.st.subs || {}), pay = (Control.ch && Control.ch.pay) || [], rq = Control.st.rq || [];
      b.innerHTML = '<div id="comm-eco-sub"></div>'
        + `<div class="ctl-card ctl-acct"><header><strong>🔑 حسابي واشتراكاتي</strong></header>${window.Commerce && Commerce.st.walletId ? `<p class="ctl-aid"><span class="muted sm">رقم محفظتي</span> <code dir="ltr">#${Number(Commerce.st.walletId)}</code> <button class="btn btn-sm" data-c="widcopy">📋</button></p>` : ''}<p class="ctl-aid"><span class="muted sm">المعرّف</span> <code dir="ltr">${E(aid)}</code> <button class="btn btn-sm" data-c="copyaid">📋 نسخ</button></p>`
        + '<div class="comm-bar"><button class="btn btn-primary" data-c="subreq">📨 طلب اشتراك</button><button class="btn" data-c="entercode">🔑 إدخال رمز</button>' + (rq.length ? `<button class="btn" data-c="syncq">🔄 تحقق من الطلبات (${rq.length})</button>` : '') + '</div>'
        + `<p class="muted sm">رمز الاشتراك الذي يرسله لك المالك مربوط بهذا المعرّف فلا يعمل عند غيرك.${rq.length ? ' طلباتك المعلّقة تُفعَّل تلقائياً عند قبول المالك.' : ''}</p></div>`
        + Control.priceCard(null, true)
        + '<h4>اشتراكاتي</h4>' + (subs.length ? subs.map(([a, code]) => { const p = this.plan(code) || {}, exp = p.e ? p.e < Date.now() : false; return `<div class="ctl-card"><header><strong>${E(a === '*' ? 'كل الإضافات' : a)}</strong> <span class="badge">${exp ? '⛔ منتهٍ' : '✅ فعّال'}</span></header><p class="muted sm">${p.e ? (exp ? 'انتهى في ' : 'ينتهي في ') + day(p.e) : 'مدة مفتوحة'}</p>${exp ? `<button class="btn btn-sm btn-primary" data-c="subreq" data-a="${E(a)}">جدّد</button>` : ''}</div>`; }).join('') : this.empty('🔑', 'لا اشتراكات فعّالة', 'الإضافات المجانية تعمل دون اشتراك. اطلب اشتراكاً للإضافات المدفوعة.'))
        + (pay.length ? '<h4>طرق الدفع</h4><div class="ctl-card">' + pay.map((x) => `<p><b>${E(x.name)}:</b> <span dir="ltr">${E(x.details)}</span></p>`).join('') + '</div>' : '');
      const ecoSub = document.getElementById('comm-eco-sub');
      if (ecoSub && window.Commerce) Commerce.renderSubSection(ecoSub);
    },
    async meView(b) {
      const me = this.st.user;
      if (me) {
        b.innerHTML = `<div class="ctl-card comm-me">${this.av(me, true)}<strong>${E(me.name)}</strong>${KIND_L[me.kind] ? ` <span class="badge">${KIND_L[me.kind]}</span>` : ''}${me.bio ? `<p class="comm-tx muted">${E(me.bio)}</p>` : '<p class="muted sm">أضف نبذة عنك من «تعديل الملف الشخصي».</p>'}<p class="muted sm">${me.email ? '📧 ' + E(me.email) : '⚠️ بلا بريد'} · ${me.phone ? '📱 ' + E(me.phone) : '⚠️ بلا هاتف'}</p><div class="comm-bar"><button class="btn btn-primary" data-c="compose">✏️ منشور جديد</button><button class="btn" data-c="edit">⚙️ تعديل الملف والأمان</button></div><div class="comm-bar"><button class="btn" data-c="prof" data-id="${me.id}" data-from="me">👁 صفحتي العامة</button><button class="btn" data-c="logout">خروج</button></div></div>`
          + '<div class="ctl-card" id="my-dev"><strong>📱 أجهزتي الموثوقة</strong><p class="muted sm">جارٍ التحميل…</p></div>'
          + '<div id="comm-ver"></div><div id="comm-act"></div><div class="ctl-card"><strong>🔎 ابحث عن شخص بالاسم</strong><input id="comm-us" type="search" class="field" placeholder="اكتب حرفين على الأقل من الاسم…" autocomplete="off" maxlength="40" aria-label="بحث عن شخص بالاسم"><div id="comm-ur" aria-live="polite"></div></div><div id="comm-fr"></div><div id="comm-grp"></div>';
        this.devicesCard(b); this.grpList(); this.loadGroups(); this.verBox(); this.activity(); this.usBind();
        this.call('/v1/friends').then((r) => {
          const h = document.getElementById('comm-fr'); if (!h || !r || !r.friends) return;
          const row = (u, ex) => `<div class="admin-row"><button type="button" class="comm-avb" data-c="prof" data-id="${u.id}" data-from="me">${this.av(u)}</button><span class="grow comm-lnk" data-c="prof" data-id="${u.id}" data-from="me">${E(u.name)}</span>${ex || ''}</div>`;
          h.innerHTML = `<div class="ctl-card"><strong>🤝 الأصدقاء (${r.friends.length})</strong>${r.incoming.length ? `<h4>طلبات صداقة (${r.incoming.length})</h4>` + r.incoming.map((u) => row(u, `<button class="btn btn-sm btn-primary" data-c="fr" data-op="accept" data-id="${u.id}">قبول</button><button class="btn btn-sm" data-c="fr" data-op="remove" data-id="${u.id}">رفض</button>`)).join('') : ''}${r.friends.length ? r.friends.map((u) => row(u, `<button class="btn btn-sm" data-c="chat" data-id="${u.id}" data-name="${E(u.name)}">💬 مراسلة</button>`)).join('') : '<p class="muted sm">لا أصدقاء بعد. افتح صفحة أي حساب من المنشورات وأرسل له طلباً.</p>'}</div>`;
        });
        return;
      }
      const pend = this.vch || this.st.vch;
      if (pend && pend.expires && Date.now() > pend.expires) { this.vch = this.st.vch = null; this.save(); }
      const pv = this._prov || await this.fetchProviders();
      if (!b.isConnected || this.view !== 'me' || this.st.user) return;
      const pendHtml = this.vch ? (this.vch.st === 'ok'
        ? `<div class="ctl-card v-ok"><strong>✅ تم اعتماد جهازك من المالك، يمكنك الدخول الآن</strong><p class="muted sm">تم اعتماد «${E(this.vch.label || 'هذا الجهاز')}» للحساب ${E(this.vch.name || '')}.</p><div class="comm-bar"><button type="button" class="btn btn-primary" data-c="venter">🚀 الدخول الآن</button><button type="button" class="btn btn-sm" data-c="vcancel">إلغاء</button></div></div>`
        : `<div class="ctl-card v-live"><strong>${this.vch.ownerReq ? '⏳ طلبك تحت المراجعة من المالك' : '🔒 لديك تحقق من جهاز جديد قيد الانتظار'}</strong><p class="muted sm">${this.vch.ownerReq ? 'طلب اعتماد الجهاز محفوظ ويمكنك متابعته الآن أو اختيار وسيلة تحقق أخرى.' : 'أكمل التحقق لإدخال هذا الجهاز إلى حسابك.'}</p><div class="comm-bar"><button type="button" class="btn btn-primary btn-sm" data-c="go" data-v="verify">👁 متابعة الطلب والتحقق</button><button type="button" class="btn btn-sm" data-c="vcancel">إلغاء الطلب</button></div></div>`) : '';
      b.innerHTML = pendHtml + `<form class="comm-form" data-f="auth"><h3>${this.reg ? '📝 إنشاء حساب' : '👤 تسجيل الدخول'}</h3>${this.api() ? '' : '<p class="muted">المنصة غير مفعّلة بعد، لذا لا يمكن إنشاء حساب الآن.</p>'}
        ${this.reg ? '<label class="lbl" for="au-n">الاسم الظاهر</label><input id="au-n" class="field" name="name" maxlength="40" autocomplete="name" required>' : ''}
        <label class="lbl" for="au-i">بريد أو هاتف أو اسم مستخدم</label><input id="au-i" class="field" name="ident" maxlength="60" dir="ltr" autocomplete="username" required>
        ${this.reg ? '<label class="lbl" for="au-em">البريد الإلكتروني (اختياري لاستعادة الحساب والتحقق)</label><input id="au-em" class="field" name="email" type="email" maxlength="80" dir="ltr" autocomplete="email"><label class="lbl" for="au-ph">رقم الهاتف (اختياري للتحقق عبر SMS)</label><input id="au-ph" class="field" name="phone" type="tel" maxlength="25" dir="ltr" autocomplete="tel">' : ''}
        <label class="lbl" for="au-p">كلمة المرور (8 أحرف فأكثر)</label><input id="au-p" class="field" name="password" type="password" maxlength="100" dir="ltr" autocomplete="${this.reg ? 'new-password' : 'current-password'}" required>
        <div class="comm-bar"><button class="btn btn-primary" type="submit">${this.reg ? 'إنشاء الحساب' : 'دخول'}</button><button type="button" class="btn" data-c="regtoggle">${this.reg ? 'لدي حساب' : 'حساب جديد'}</button>${!this.reg ? '<button type="button" class="btn" data-c="forgot">🔑 نسيت كلمة المرور؟</button>' : ''}</div>
        <button type="button" class="btn-google" data-c="gsign"><span aria-hidden="true">G</span><span>${this.reg ? 'التسجيل السريع بحساب Google' : 'تسجيل الدخول بحساب Google'}</span></button>
        ${pv && pv.google ? '' : '<p class="muted sm">ملاحظة: خيار Google يتطلب تفعيله من المالك في إعدادات مزودي التحقق.</p>'}</form>`;
      b.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target.elements;
        const body = { name: f.name ? f.name.value : '', ident: f.ident.value, password: f.password.value, did: Control.st.did };
        if (f.email) body.email = f.email.value;
        if (f.phone) body.phone = f.phone.value;
        const r = await this.call(this.reg ? '/v1/auth/register' : '/v1/auth/login', { method: 'POST', body });
        if (r && r.challenge) {
          this.vch = this.st.vch = Object.assign({ ident: f.ident.value, st: 'pending', ownerReq: false, method: r.challenge.mail ? 'email' : '' }, r.challenge);
          await this.save();
          return this.go('verify');
        }
        if (!r || !r.token) return UI.toast(r && r.error ? r.error : 'تعذّر الاتصال بالخادم', 'error');
        await this.signedIn(r);
      };
    },
    async signedIn(r) {
      this.st.token = r.token; this.st.user = r.user; if (Array.isArray(r.user.links) && r.user.links.length && !this.st.pages.length) this.st.pages = r.user.links.slice(0, 8).map((g, i) => ({ id: 'g' + i + Date.now().toString(36), name: g.n, u: g.u }));
      this.vch = this.st.vch = null; this.fp = null; await this.save(); UI.toast('أهلاً ' + r.user.name, 'success'); this.loadGroups(); this.go('feed'); this.feed = []; this.load(); this.guardPoll();
      if (r.verify && r.verify.needed) setTimeout(() => UI.toast(r.verify.mailed ? '✉️ أرسلنا رمز التأكيد إلى ' + r.verify.to + ' — أدخله من «حسابي». تفقّد البريد المزعج أيضاً' : 'تعذّر إرسال رمز التأكيد الآن؛ اطلب إعادة الإرسال من «حسابي»', r.verify.mailed ? 'info' : 'warn', 9000), 1500); this.loadGroups(); this.go('feed'); this.feed = []; this.load(); this.guardPoll();
    },
    /** تسجيل الدخول أو التحقق عبر حساب Google (Google Identity Services) */
    async googleAuth(forChallenge) {
      const pv = await this.fetchProviders(true);
      const cid = pv && pv.googleClientId;
      if (!pv || !pv.google || !cid) {
        return UI.dialog({ title: '🌐 حساب Google غير مفعل', message: 'خدمة الدخول والتحقق عبر حساب Google غير مفعلة حالياً في إعدادات النظام.\nيمكن للمالك تفعيلها وإدخال Client ID من لوحة المالك ← إعدادات مزودي التحقق، أو يمكنك استخدام وسيلة تحقق أخرى.', okText: 'حسناً', hideCancel: true });
      }
      const root = document.getElementById('dialog-root'), ov = document.createElement('div'); ov.className = 'dialog-overlay';
      ov.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="المصادقة عبر Google" style="max-width:400px"><h3>🌐 ${forChallenge ? 'التحقق بحساب Google' : 'الدخول عبر حساب Google'}</h3><p class="muted sm">اختر حسابك في Google للمتابعة بأمان.</p><div id="g-btn-slot" style="display:flex;justify-content:center;margin:14px 0;min-height:44px">⏳ جارٍ تحميل Google…</div><div class="dialog-actions"><button type="button" class="btn" data-gx="x">إلغاء</button></div></div>`;
      root.appendChild(ov);
      const close = () => ov.remove();
      ov.querySelector('[data-gx=x]').onclick = close;
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      try {
        await UI.loadScript('https://accounts.google.com/gsi/client');
        if (!window.google || !google.accounts || !google.accounts.id) throw new Error('gsi');
        const c = forChallenge ? (this.vch || this.st.vch) : null;
        google.accounts.id.initialize({
          client_id: cid,
          callback: async (resp) => {
            close();
            if (!resp || !resp.credential) return UI.toast('لم يكتمل التحقق من Google', 'warn');
            const r = await this.call('/v1/auth/google', {
              method: 'POST',
              body: { idToken: resp.credential, did: Control.st.did, challengeId: c ? c.id : undefined, challengeCs: c ? c.cs : undefined },
            });
            if (r && r.token) return this.signedIn(r);
            UI.toast((r && r.error) || 'تعذّر التحقق عبر Google', 'error', 5000);
          },
        });
        const slot = ov.querySelector('#g-btn-slot'); slot.textContent = '';
        google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', text: forChallenge ? 'continue_with' : 'signin_with', shape: 'rectangular', width: 280 });
      } catch (_) {
        const slot = ov.querySelector('#g-btn-slot');
        if (slot) slot.innerHTML = '<p class="muted sm">تعذّر تحميل بوابة Google (تحقق من الاتصال أو من السماح للنطاق في إعدادات Google Cloud OAuth).</p>';
      }
    },
    /** شاشة التحقق من جهاز جديد: 4 وسائل متكاملة + Google + متابعة حية 24 ساعة للاعتماد */
    async verifyView(b) {
      const c = this.vch || this.st.vch;
      if (!c) return this.go('me');
      this.vch = c;
      if (!c.providers) c.providers = await this.fetchProviders();
      const pv = c.providers || {};
      const expTxt = c.expires ? absT(c.expires) : '';
      const liveHtml = c.st === 'ok'
        ? `<div class="ctl-card v-ok" id="vf-live"><strong>🔔 تم اعتماد جهازك من المالك، يمكنك الدخول الآن</strong><p class="muted sm">تم التحقق والموافقة على هذا الجهاز (${E(c.label || 'جهاز جديد')}). اضغط للدخول مباشرة دون إعادة التحقق.</p><div class="comm-bar"><button type="button" class="btn btn-primary" data-c="venter">🚀 الدخول الآن</button></div></div>`
        : c.st === 'no'
          ? `<div class="ctl-card danger" id="vf-live"><strong>⛔ تم رفض محاولة الدخول</strong><p class="muted sm">رُفض هذا الجهاز من صاحب الحساب أو المالك.</p></div>`
          : c.ownerReq
            ? `<div class="ctl-card v-live" id="vf-live"><strong>⏳ طلبك تحت المراجعة من المالك</strong><p class="muted sm">تظل حالة الطلب محفوظة حتى لو أغلقت النافذة وعدت إليها (صالح حتى ${E(expTxt || '24 ساعة')}). سيصلك إشعار مباشر مع صوت تنبيه فور اعتماد المالك. ويمكنك أيضاً اختيار وسيلة أخرى أدناه.</p></div>`
            : `<div id="vf-live" hidden></div>`;

      b.innerHTML = `<form class="comm-form" data-f="verify">
        <h3>🔒 التحقق من دخول جهاز جديد</h3>
        <p>مرحباً <b>${E(c.name || '')}</b> 👋 تحاول الدخول من <b>${E(c.label || 'جهاز جديد')}</b>. اختر إحدى وسائل التحقق الأربع التالية:</p>
        ${liveHtml}
        <div id="vf-alert" class="${c._warn ? 'ctl-card v-warn' : c._info ? 'ctl-card v-ok' : ''}" ${c._warn || c._info ? '' : 'hidden'}>${c._warn ? `<strong>⚠️ تنبيه</strong><p class="sm">${E(c._warn)}</p>` : c._info ? `<strong>✅ تم الإرسال</strong><p class="sm">${E(c._info)}</p>` : ''}</div>
        <div class="v-grid">
          <button type="button" class="v-card${c.method === 'sms' ? ' on' : ''}" data-c="vmethod" data-m="sms">
            <strong>📱 أ) رسالة نصية (SMS)</strong>
            <small>${c.hasPhone ? E(c.phoneMask) + ' · ' : 'لا هاتف مسجل · '}${pv.sms ? 'متاحة (رمز 6 أرقام)' : 'غير مفعلة حالياً'}</small>
          </button>
          <button type="button" class="v-card${c.method === 'email' ? ' on' : ''}" data-c="vmethod" data-m="email">
            <strong>📧 ب) البريد الإلكتروني</strong>
            <small>${c.hasEmail ? E(c.emailMask) + ' · ' : 'لا بريد مسجل · '}${pv.email ? 'متاحة (رمز 6 أرقام)' : 'غير مفعلة حالياً'}</small>
          </button>
          <button type="button" class="v-card${c.method === 'trusted' ? ' on' : ''}" data-c="vmethod" data-m="trusted">
            <strong>🛡 ج) الجهاز المعتمد (العيسائي برو)</strong>
            <small>إشعار فوري «هل أنت من يحاول الدخول؟» + رمز</small>
          </button>
          <button type="button" class="v-card${c.method === 'owner' ? ' on' : ''}" data-c="vmethod" data-m="owner">
            <strong>👤 د) الاستعانة بالمالك (طلب اعتماد)</strong>
            <small>${c.ownerReq ? 'قيد المراجعة (صالح 24 ساعة)' : 'متابعة حية حتى اعتماد المالك'}</small>
          </button>
        </div>
        <button type="button" class="btn-google" data-c="gverify"><span aria-hidden="true">G</span><span>التحقق عبر حساب Google</span></button>
        <label class="lbl" for="vf-c">أدخل رمز التحقق (6 أرقام)</label>
        <input id="vf-c" class="field" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr" placeholder="000000">
        <p class="muted sm" id="vf-st" role="status">${c.st === 'ok' ? '✅ جهازك معتمد الآن — اضغط «الدخول الآن».' : '⏳ بانتظار إدخال الرمز أو موافقة الجهاز المعتمد / المالك…'}</p>
        <div class="comm-bar">
          <button class="btn btn-primary" type="submit">✅ تحقق ودخول بالرمز</button>
          ${c.st === 'ok' ? '<button type="button" class="btn btn-success" data-c="venter">🚀 الدخول الآن</button>' : ''}
          <button type="button" class="btn" data-c="vcancel">إلغاء</button>
        </div>
      </form>`;

      b.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); const code = e.target.elements.code.value.trim(); if (!/^\d{6}$/.test(code)) return UI.toast('اكتب الرمز المكوّن من 6 أرقام', 'warn');
        const r = await this.call('/v1/auth/verify', { method: 'POST', body: { id: c.id, cs: c.cs, code } });
        if (r && r.token) return this.signedIn(r);
        UI.toast(r && r.error ? r.error : 'تعذّر الاتصال بالخادم', 'error');
        if (r && (r._s === 410 || r._s === 429 || r._s === 403)) { this.vch = this.st.vch = null; await this.save(); this.go('me'); }
      };
      clearInterval(this._vp);
      this._vp = setInterval(async () => {
        if (!this.sheet || this.view !== 'verify' || this.vch !== c) return clearInterval(this._vp);
        if (c.st === 'ok' || c.st === 'no') return clearInterval(this._vp);
        const r = await this.call('/v1/auth/verify', { method: 'POST', body: { id: c.id, cs: c.cs, peek: true } });
        if (!r) return;
        if (r.st === 'ok') {
          c.st = 'ok'; this.st.vch = c; await this.save(); clearInterval(this._vp);
          UI.notify('🔔 إشعار الإدارة', c.ownerReq ? 'تم اعتماد جهازك من المالك، يمكنك الدخول الآن' : 'تمت الموافقة من جهازك المعتمد، يمكنك الدخول الآن', 'owner-approved');
          if (this.sheet && this.view === 'verify') this.verifyView(b);
        } else if (r.st === 'no' || r._s === 403) {
          c.st = 'no'; this.st.vch = c; await this.save(); clearInterval(this._vp);
          UI.beep('warn');
          if (this.sheet && this.view === 'verify') this.verifyView(b);
        } else if (r._s === 410) {
          clearInterval(this._vp); this.vch = this.st.vch = null; await this.save();
          UI.toast('انتهت مهلة التحقق، أعد تسجيل الدخول', 'warn'); this.go('me');
        }
      }, 3500);
    },
    async sendVerifyMethod(method) {
      const c = this.vch || this.st.vch; if (!c) return;
      const r = await this.call('/v1/auth/challenge/send', { method: 'POST', body: { id: c.id, cs: c.cs, method } });
      if (!r) return UI.toast('تعذّر الاتصال بالخادم', 'error');
      c.method = method;
      if (r.unavailable) {
        c._info = ''; c._warn = r.error + ' جرّب وسيلة تحقق أخرى من الخيارات المتاحة.';
        this.st.vch = c; await this.save();
        UI.beep('warn'); UI.toast(r.error, 'warn', 6000);
        return this.render();
      }
      if (!r.ok) return UI.toast(r.error || 'تعذّر الإرسال', 'error');
      c._warn = ''; c._info = r.msg || '';
      if (r.ownerReq) { c.ownerReq = true; if (r.expires) c.expires = r.expires; }
      this.st.vch = c; await this.save();
      UI.toast(r.msg || 'تم إرسال الطلب', 'success', 5000);
      this.render();
      if (method === 'sms' || method === 'email' || method === 'trusted') {
        const inp = document.getElementById('vf-c'); if (inp) inp.focus();
      }
    },
    async enterVerified() {
      const c = this.vch || this.st.vch; if (!c) return this.go('me');
      const r = await this.call('/v1/auth/verify', { method: 'POST', body: { id: c.id, cs: c.cs } });
      if (r && r.token) return this.signedIn(r);
      UI.toast((r && r.error) || 'تعذّر إتمام الدخول، أعد المحاولة', 'error');
      if (r && (r._s === 410 || r._s === 403)) { this.vch = this.st.vch = null; await this.save(); this.go('me'); }
    },
    /** استعادة كلمة المرور (نسيت كلمة المرور؟): 4 خطوات متكاملة */
    async forgotView(b) {
      const back = '<button type="button" class="btn btn-sm" data-c="fpcancel">→ رجوع لتسجيل الدخول</button>';
      if (!this.fp) {
        b.innerHTML = back + `<form class="comm-form" data-f="fpinit"><h3>🔑 استعادة كلمة المرور</h3>
          <p class="muted sm">أدخل البريد الإلكتروني أو رقم الهاتف أو اسم المستخدم لحسابك للتحقق من ملكيتك وتعيين كلمة مرور جديدة.</p>
          <label class="lbl" for="fp-i">المعرّف / البريد / الهاتف</label>
          <input id="fp-i" class="field" name="ident" maxlength="80" dir="ltr" required>
          <div class="comm-bar"><button class="btn btn-primary" type="submit">متابعة</button></div></form>`;
        b.querySelector('form').onsubmit = async (e) => {
          e.preventDefault(); const ident = e.target.elements.ident.value.trim(); if (!ident) return;
          const r = await this.call('/v1/auth/forgot/init', { method: 'POST', body: { ident, did: Control.st.did } });
          if (!r || !r.reset) return UI.toast((r && r.error) || 'تعذّر العثور على الحساب', 'error');
          this.fp = Object.assign({ ident, st: 'pending', method: '', ownerReq: false, _warn: '', _info: '' }, r.reset);
          this.render();
        };
        return;
      }
      const fp = this.fp, pv = fp.providers || {};
      const live = fp.st === 'ok'
        ? `<div class="ctl-card v-ok"><strong>✅ تم اعتماد استعادة كلمة المرور</strong><p class="muted sm">أدخل كلمة المرور الجديدة في الأسفل لإتمام الاستعادة والدخول مباشرة.</p></div>`
        : fp.ownerReq
          ? `<div class="ctl-card v-live"><strong>⏳ طلب الاستعادة تحت المراجعة من المالك</strong><p class="muted sm">سيتحدث هذا الطلب تلقائياً عند موافقة المالك (صالح 24 ساعة).</p></div>`
          : '';
      b.innerHTML = back + `<form class="comm-form" data-f="fpreset">
        <h3>🔑 استعادة كلمة مرور: ${E(fp.name || '')}</h3>
        ${live}
        <div class="${fp._warn ? 'ctl-card v-warn' : fp._info ? 'ctl-card v-ok' : ''}" ${fp._warn || fp._info ? '' : 'hidden'}>${fp._warn ? `<strong>⚠️ تنبيه</strong><p class="sm">${E(fp._warn)}</p>` : `<strong>✅ تم الإرسال</strong><p class="sm">${E(fp._info)}</p>`}</div>
        <p class="sm">اختر وسيلة التحقق لاستعادة الحساب:</p>
        <div class="v-grid">
          <button type="button" class="v-card${fp.method === 'sms' ? ' on' : ''}" data-c="fpmethod" data-m="sms"><strong>📱 SMS</strong><small>${fp.hasPhone ? E(fp.phoneMask) + ' · ' : 'لا هاتف · '}${pv.sms ? 'متاح' : 'غير مفعل حالياً'}</small></button>
          <button type="button" class="v-card${fp.method === 'email' ? ' on' : ''}" data-c="fpmethod" data-m="email"><strong>📧 البريد</strong><small>${fp.hasEmail ? E(fp.emailMask) + ' · ' : 'لا بريد · '}${pv.email ? 'متاح' : 'غير مفعل حالياً'}</small></button>
          <button type="button" class="v-card${fp.method === 'trusted' ? ' on' : ''}" data-c="fpmethod" data-m="trusted"><strong>🛡 الجهاز المعتمد</strong><small>${fp.hasTrusted ? 'إرسال تأكيد للجهاز' : 'لا يوجد جهاز معتمد'}</small></button>
          <button type="button" class="v-card${fp.method === 'owner' ? ' on' : ''}" data-c="fpmethod" data-m="owner"><strong>👤 طلب اعتماد المالك</strong><small>مراجعة المالك (24 ساعة)</small></button>
        </div>
        ${fp.st === 'ok' ? '' : '<label class="lbl" for="fp-c">رمز التحقق (6 أرقام)</label><input id="fp-c" class="field" name="code" inputmode="numeric" maxlength="6" dir="ltr" placeholder="000000">'}
        <label class="lbl" for="fp-p1">كلمة المرور الجديدة (8 أحرف فأكثر)</label><input id="fp-p1" class="field" name="pw1" type="password" maxlength="100" dir="ltr" autocomplete="new-password" required>
        <label class="lbl" for="fp-p2">تأكيد كلمة المرور الجديدة</label><input id="fp-p2" class="field" name="pw2" type="password" maxlength="100" dir="ltr" autocomplete="new-password" required>
        <div class="comm-bar"><button class="btn btn-primary" type="submit">💾 حفظ كلمة المرور والدخول</button></div></form>`;
      b.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target.elements;
        if (f.pw1.value.length < 8) return UI.toast('كلمة المرور 8 أحرف فأكثر', 'warn');
        if (f.pw1.value !== f.pw2.value) return UI.toast('كلمتا المرور غير متطابقتين', 'warn');
        const code = f.code ? f.code.value.trim() : '';
        if (fp.st !== 'ok' && !/^\d{6}$/.test(code)) return UI.toast('أدخل رمز التحقق المكوّن من 6 أرقام أو اعتمد الطلب من المالك/الجهاز الموثوق', 'warn');
        const r = await this.call('/v1/auth/forgot/reset', { method: 'POST', body: { id: fp.id, cs: fp.cs, code, newPassword: f.pw1.value } });
        if (r && r.token) { UI.toast('✅ تم تحديث كلمة المرور بنجاح', 'success'); return this.signedIn(r); }
        UI.toast((r && r.error) || 'تعذّر تحديث كلمة المرور', 'error');
      };
      clearInterval(this._vp);
      if (fp.st !== 'ok') {
        this._vp = setInterval(async () => {
          if (!this.sheet || this.view !== 'forgot' || this.fp !== fp) return clearInterval(this._vp);
          const r = await this.call('/v1/auth/forgot/reset', { method: 'POST', body: { id: fp.id, cs: fp.cs, checkOnly: true } });
          if (!r) return;
          if (r.st === 'ok') { fp.st = 'ok'; clearInterval(this._vp); UI.notify('🔑 استعادة الحساب', 'تم اعتماد استعادة كلمة المرور، أدخل كلمة المرور الجديدة الآن', 'fp-ok'); if (this.sheet && this.view === 'forgot') this.forgotView(b); }
          else if (r.st === 'no' || r._s === 403) { clearInterval(this._vp); this.fp = null; UI.toast('رُفض طلب الاستعادة', 'error'); this.go('me'); }
        }, 4000);
      }
    },
    async sendForgotMethod(method) {
      const fp = this.fp; if (!fp) return;
      const r = await this.call('/v1/auth/forgot/send', { method: 'POST', body: { id: fp.id, cs: fp.cs, method } });
      if (!r) return UI.toast('تعذّر الاتصال بالخادم', 'error');
      fp.method = method;
      if (r.unavailable) { fp._info = ''; fp._warn = r.error; UI.beep('warn'); UI.toast(r.error, 'warn', 6000); return this.render(); }
      if (!r.ok) return UI.toast(r.error || 'تعذّر الإرسال', 'error');
      fp._warn = ''; fp._info = r.msg || ''; if (r.ownerReq) fp.ownerReq = true;
      UI.toast(r.msg || 'تم الإرسال', 'success', 5000);
      this.render();
    },
    /** جهاز موثوق: هل هناك من يحاول الدخول إلى حسابي من جهاز آخر؟ */
    async guardPoll() {
      if (!this.st.user || !this.st.token) return;
      clearTimeout(this._gp);
      if (this.sheet) this._gp = setTimeout(() => this.guardPoll(), 15000);
      if (this._gbusy) return;
      const r = await this.call('/v1/guard/pending'); if (!r || !r.items || !r.items.length) return;
      const it = r.items.find((x) => !this._guardAsked.has(x.id));
      if (!it) return;
      this._gbusy = true;
      this._guardAsked.add(it.id);
      try {
        UI.beep('warn');
        const isReset = it.kind === 'pwreset';
        const v = await UI.dialog({
          title: isReset ? '🔑 تأكيد استعادة كلمة المرور' : '🔐 محاولة دخول إلى حسابك من جهاز آخر',
          message: `مرحباً ${this.st.user.name}،\n${isReset ? 'هل أنت من طلب استعادة كلمة المرور' : 'هل أنت من يحاول الدخول'} من جهاز آخر (${it.label || 'جهاز جديد'})؟\n\nاضغط «نعم» لعرض رمز التحقق وإدخاله في الجهاز الجديد، أو «لا» لمنع الجهاز فوراً.`,
          okText: '✅ نعم، هذا أنا', cancelText: '⛔ لا، ليس أنا',
        });
        if (v) {
          const ans = await this.call('/v1/guard/answer', { method: 'POST', body: { id: it.id, yes: true } });
          const code = ans && ans.code ? String(ans.code) : '';
          if (code) {
            const cp = await UI.dialog({
              title: '✅ تم التأكيد — رمز التحقق',
              message: 'انسخ هذا الرمز وأدخله في الجهاز الجديد لإكمال الدخول:',
              okText: '📋 نسخ الرمز', cancelText: 'إغلاق',
              fields: [{ id: 'c', label: 'رمز التحقق (6 أرقام)', value: code, mono: true }],
            });
            if (cp) { try { await navigator.clipboard.writeText(code); UI.toast('تم نسخ الرمز: ' + code, 'success'); } catch (_) {} }
          } else {
            UI.toast('تم السماح للجهاز الجديد ✅', 'success');
          }
        } else if (await UI.confirm('تأكيد: هذه المحاولة ليست منك؟ سنمنع ذلك الجهاز فوراً ونبلغ الإدارة.', { title: 'منع الجهاز الجديد', okText: '⛔ نعم، امنعه', danger: true })) {
          await this.call('/v1/guard/answer', { method: 'POST', body: { id: it.id, yes: false } });
          UI.toast('تم منع الجهاز الجديد وإبلاغ الإدارة 🛡', 'success', 5000);
        }
      } finally { this._gbusy = false; }
    },
    async devicesCard(b) {
      const box = b.querySelector('#my-dev'); if (!box) return; const r = await this.call('/v1/me/devices?did=' + encodeURIComponent(Control.st.did)); if (!box.isConnected || !r || !r.items) return;
      box.innerHTML = '<strong>📱 أجهزتي المعتمدة والموثوقة</strong><p class="muted sm">الأجهزة المرتبطة بحسابك لتسجيل الدخول المباشر واستلام إشعارات التحقق الفوري. يمكنك إضافة/تسمية أو إزالة أي جهاز من هنا دون تعديل الكود.</p>'
        + r.items.map((d) => `<div class="admin-row"><span class="grow">${E(d.label || 'جهاز')} ${d.did === r.cur ? '<span class="badge">هذا الجهاز</span>' : ''}<br><small class="muted">آخر استخدام ${day(d.last)}</small></span>${d.did === r.cur || r.items.length < 2 ? '' : `<button type="button" class="btn btn-sm btn-danger" data-c="deldev" data-id="${E(d.did)}">إزالة</button>`}</div>`).join('')
        + '<div class="comm-bar"><button type="button" class="btn btn-sm btn-primary" data-c="adddev">➕ ربط / تسمية هذا الجهاز</button><button type="button" class="btn btn-sm" data-c="edit">📧 الهاتف والبريد للتحقق</button></div>';
    },
    /** لوحة الحارس: ما رصده كلود ومساعده للمالك، مع الإجراءات */
    async guardView(b) {
      if (!this.owner) return this.go('feed'); const key = this.owner, base = this.api(), back = '<button class="btn btn-sm" data-c="go" data-v="owner">→ رجوع</button>';
      b.innerHTML = back + '<p class="muted">جارٍ التحميل…</p>';
      const view = this.gview === 'archived' ? 'archived' : 'new', CATS = { help: ['🆘', 'طلبات المساعدة', 'مستخدمون طلبوا مساعدتك مباشرة (من نافذة كلود أو شاشة التحقق).'], claude: ['🤖', 'رصد المساعد', 'رسائل رفضها كلود لأنها حساسة أو مخالفة، مع تقييمه وإجراء مقترح.'], dev: ['🔐', 'الأجهزة والدخول', 'دخول من جهاز جديد، طلبات اعتماد، استعادة كلمة مرور، وأجهزة مرفوضة.'], atk: ['🛡', 'هجمات واختراق', 'تخمين كلمات المرور وفحص مسارات الخادم من غير المستخدمين.'] };
      let cat = CATS[this.gcat] ? this.gcat : '';
      if (!cat) { const ib = await Control.call('/v1/admin/inbox', { base, key }); cat = ['help', 'claude', 'dev', 'atk'].find((c) => ib && ib[c] > 0) || 'help'; this.gcat = cat; }
      const [g, cs] = await Promise.all([Control.call('/v1/admin/guard?cat=' + cat + '&view=' + view, { base, key }), cat === 'claude' || cat === 'atk' ? Control.call('/v1/admin/claude', { base, key }) : null]);
      if (!this.sheet || this.view !== 'guard') return;
      if (!g) { b.innerHTML = back + '<p class="muted">حدّث الخادم (worker.js 2.16) لتظهر لوحة الحارس.</p>'; return; }
      const sev = { 0: ['💬', 'طلب مساعدة'], 1: ['🟡', 'تنبيه'], 2: ['🟠', 'مشبوه'], 3: ['🔴', 'خطير'] }, KIND = { secrets: 'طلب أسرار', injection: 'حقن أوامر', attack: 'اختراق', privacy: 'خصوصية', bypass: 'تحايل', impersonation: 'انتحال صفة', newdevice: 'جهاز جديد', pwreset: 'استعادة كلمة مرور', bruteforce: 'تخمين دخول', 'code-guess': 'تخمين رمز', 'owner-denied': 'رفض صاحب الحساب', 'denied-device': 'جهاز مرفوض', probe: 'فحص استكشافي', support: 'طلب مساعدة' };
      const btn = (act, l, id, cls) => `<button class="btn btn-sm ${cls || ''}" data-c="gact" data-act="${act}" data-id="${id}">${l}</button>`;
      const row = (f) => {
        const s = sev[f.sev] || sev[1], user = f.uid ? `${E(f.uname || '#' + f.uid)}${f.ubanned ? ' <span class="badge">محظور</span>' : ''}${f.ufrozen > g.now ? ' <span class="badge">مجمَّد</span>' : ''}` : 'زائر/مجهول';
        const done = f.st === 'done' || f.st === 'dismissed'; let ac = '';
        if (!done) {
          if ((f.kind === 'newdevice' || f.kind === 'pwreset') && f.chal === 'pending') ac += btn('approve', f.kind === 'pwreset' ? '✅ اعتماد الاستعادة' : '✅ اعتماد الجهاز', f.id, 'btn-primary') + btn('deny', '⛔ رفض', f.id);
          if (f.uid && f.kind !== 'support') ac += btn('freeze', '❄️ تجميد 7 أيام', f.id, f.sugg === 'freeze' ? 'btn-primary' : '') + (f.ubanned ? btn('unban', 'رفع الحظر', f.id) : btn('ban', '🚫 حظر', f.id, f.sugg === 'ban' ? 'btn-primary' : '')) + btn('hide', '🙈 إخفاء منشوراته', f.id) + btn('deluser', '🗑 حذف الحساب', f.id, 'btn-danger');
          if (f.ip && f.kind !== 'support') ac += btn('blockip', '🌐 حظر العنوان', f.id);
          if (f.hasshot) ac += `<button class="btn btn-sm" data-c="gshot" data-id="${f.id}">🖼 اللقطة</button>`;
          ac += btn('archive', '📦 أرشفة', f.id) + btn('delete', '🗑 حذف الرسالة', f.id);
        } else { ac = btn('restore', '↩ استرجاع', f.id) + btn('delete', '🗑 حذف نهائي', f.id) + (f.hasshot ? `<button class="btn btn-sm" data-c="gshot" data-id="${f.id}">🖼 اللقطة</button>` : ''); }
        return `<div class="ctl-card${f.sev >= 3 && !done ? ' danger' : ''}"><p><b>${s[0]} ${s[1]}</b> · ${E(KIND[f.kind] || f.kind)} · <small class="muted">${day(f.ts)} ${new Date(f.ts).toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' })}</small>${done ? ' · 📦 مؤرشف' : ''}</p><p class="sm">👤 ${user}</p><blockquote class="sm" dir="auto">${E(f.text)}</blockquote>${f.note ? `<p class="sm">📝 <b>رسالة كلود للمالك:</b> ${E(f.note)}</p>` : ''}${!done && f.sugg && f.sugg !== 'dismiss' ? `<p class="sm muted">الإجراء المقترح: ${{ ban: 'حظر الحساب', freeze: 'تجميد مؤقت', watch: 'مراقبة' }[f.sugg] || E(f.sugg)}</p>` : ''}<div class="comm-bar">${ac}</div></div>`;
      };
      const gaps = cat === 'claude' && cs && cs.gaps && cs.gaps.length ? '<details class="ctl-card"><summary><b>❓ أسئلة بلا جواب (' + cs.gaps.length + ')</b> — أضِف لها ملفاً في claude/knowledge</summary>' + cs.gaps.map((x) => `<p class="sm">• ${E(x.q)} <small class="muted">×${x.n}</small></p>`).join('') + '</details>' : '';
      const blocked = cat === 'atk' && cs && cs.blocked && cs.blocked.length ? '<details class="ctl-card"><summary><b>🌐 عناوين محظورة مؤقتاً (' + cs.blocked.length + ')</b></summary>' + cs.blocked.map((x) => `<p class="sm">• ${E(x.why)} — حتى ${new Date(x.until).toLocaleString('ar')}</p>`).join('') + '</details>' : '';
      const ai = cat === 'claude' && cs ? `<div class="ctl-card" id="own-ai"><strong>🤖 ذكاء كلود</strong><p class="sm">الإجابة: <b>${cs.ai.on ? 'ذكاء اصطناعي مقيّد بالمعرفة (Workers AI)' : 'مقتطفات مباشرة من المعرفة (دون تكلفة)'}</b> · ${cs.topics} موضوعاً · ${cs.asked} سؤالاً خلال 24 ساعة</p><p class="muted sm">${cs.ai.bound ? '✅ Workers AI مربوط.' : 'لتفعيل الصياغة الذكية اربط Workers AI باسم AI من Cloudflare ← Worker ← Bindings.'} ${cs.mail ? '✅ البريد مفعّل.' : '⚠️ البريد غير مفعّل.'} ${cs.sms ? '✅ SMS مفعّل.' : '⚠️ SMS غير مفعّل.'} ${cs.google ? '✅ Google مفعّل.' : ''}</p><div class="comm-bar"><button class="btn ${cs.ai.on ? '' : 'btn-primary'}" ${cs.ai.bound ? '' : 'disabled'} data-c="gai" data-on="${cs.ai.on ? 0 : 1}">${cs.ai.on ? 'إيقاف الذكاء الاصطناعي' : 'تفعيل الذكاء الاصطناعي'}</button><button class="btn" data-c="providers">🧩 مزودو التحقق</button></div></div>` : '';
      const tabs = '<div class="tabs sub" role="tablist">' + Object.keys(CATS).map((c) => `<button class="btn" role="tab" aria-selected="${c === cat}" data-c="gcat" data-v="${c}">${CATS[c][0]} ${CATS[c][1]}${g.counts && g.counts[c] ? ` <span class="badge">${g.counts[c]}</span>` : ''}</button>`).join('') + '</div>';
      const sub = `<div class="comm-bar"><button class="btn btn-sm ${view === 'new' ? 'btn-primary' : ''}" data-c="gview" data-v="new">الجديد</button><button class="btn btn-sm ${view === 'archived' ? 'btn-primary' : ''}" data-c="gview" data-v="archived">📦 المؤرشف</button>${view === 'archived' && g.items.length ? '<button class="btn btn-sm btn-danger" data-c="gclear">🧹 تفريغ المؤرشف</button>' : ''}</div>`;
      b.innerHTML = back + '<h3>🛡 صندوق الحارس</h3>' + tabs + `<p class="muted sm">${CATS[cat][2]} بعد أي إجراء يُسأل المالك: حذف الرسالة أم تبقى في الأرشيف.</p>` + ai + sub + (g.items.length ? g.items.map(row).join('') : `<p class="muted">${view === 'archived' ? 'الأرشيف فارغ.' : 'لا شيء جديد في هذا القسم ✅'}</p>`) + gaps + blocked;
    },
    /** إدارة مجموعة: الأعضاء، دعوة الأصدقاء (للمالك)، المغادرة أو الحذف */
    async grpView(b) {
      const id = this.gid, back = '<button class="btn btn-sm" data-c="back">→ رجوع</button>'; b.innerHTML = back + '<p class="muted">جارٍ التحميل…</p>';
      const [r, fr] = await Promise.all([this.call('/v1/groups/' + id), this.call('/v1/friends')]);
      if (!this.sheet || this.view !== 'grp' || this.gid !== id) return;
      if (!r || !r.group || r.invited) { b.innerHTML = back + '<p class="muted">لا تملك صلاحية عرض هذه المجموعة.</p>'; return; }
      const g = r.group, ids = new Set(r.members.map((m) => m.id).concat(r.pending.map((m) => m.id))), cand = ((fr && fr.friends) || []).filter((u) => !ids.has(u.id));
      b.innerHTML = back + `<div class="ctl-card"><strong>🔒 ${E(g.name)}</strong>${g.descr ? `<p class="muted">${E(g.descr)}</p>` : ''}<p class="muted sm">مجموعة خاصة: منشوراتها وتعليقاتها للأعضاء فقط.</p><div class="comm-bar"><button class="btn btn-primary" data-c="scope" data-k="group:${g.id}">💬 فتح موجز المجموعة</button>${r.mine ? `<button class="btn btn-danger" data-c="gop" data-op="delete" data-id="${g.id}">🗑 حذف المجموعة</button>` : `<button class="btn" data-c="gop" data-op="leave" data-id="${g.id}">مغادرة</button>`}</div></div>`
        + `<div class="ctl-card"><strong>👥 الأعضاء (${r.members.length})</strong>${r.members.map((u) => `<div class="admin-row"><button type="button" class="comm-avb" data-c="prof" data-id="${u.id}" data-from="grp">${this.av(u)}</button><span class="grow">${E(u.name)}${u.role === 'o' ? ' <span class="badge">مالك</span>' : ''}</span>${r.mine && u.role !== 'o' ? `<button class="btn btn-sm" data-c="gop" data-op="kick" data-id="${g.id}" data-uid="${u.id}">إزالة</button>` : ''}</div>`).join('')}</div>`
        + (r.mine ? `<div class="ctl-card"><strong>➕ دعوة أصدقائك</strong>${r.pending.length ? `<p class="muted sm">بانتظار القبول: ${r.pending.map((u) => E(u.name)).join('، ')}</p>` : ''}${cand.length ? cand.map((u) => `<div class="admin-row"><span class="grow">${E(u.name)}</span><button class="btn btn-sm btn-primary" data-c="gop" data-op="invite" data-id="${g.id}" data-uid="${u.id}">دعوة</button></div>`).join('') : '<p class="muted sm">تُدعى من بين أصدقائك فقط. أرسل طلبات صداقة من صفحات الحسابات أولاً.</p>'}</div>` : '');
    },
    /** تعديل الملف الشخصي: صورة، اسم، بريد، هاتف، نبذة، ونوع الحساب (شخصي/تاجر/شركة/مختص) */
    editView(b) {
      const me = this.st.user; if (!me) return this.go('me'); this.edit = { av: undefined };
      b.innerHTML = `<form class="comm-form" data-f="edit"><h3>⚙️ تعديل الملف الشخصي</h3>
        <div class="comm-avedit"><span id="ed-prev">${this.av(me, true)}</span><div><label class="btn btn-sm">🖼 اختيار صورة<input type="file" accept="image/*" name="img" hidden></label> <button type="button" class="btn btn-sm" data-rmav>إزالة الصورة</button><p class="muted sm">دائرة الحساب تعرض صورتك، وبدونها أول حرف من اسمك.</p></div></div>
        <label class="lbl" for="ed-n">الاسم الظاهر</label><input id="ed-n" class="field" name="name" maxlength="40" value="${E(me.name)}" required>
        <label class="lbl" for="ed-k">نوع الحساب</label><select id="ed-k" class="field" name="kind"><option value="person">👤 شخصي</option><option value="business">🏪 تاجر / نشاط تجاري</option><option value="company">🏢 شركة أو مؤسسة</option><option value="pro">👨‍⚕️ مختص (طبيب، محامٍ، مهندس…)</option></select>
        <label class="lbl" for="ed-e">البريد الإلكتروني</label><input id="ed-e" class="field" name="email" type="email" dir="ltr" maxlength="80" value="${E(me.email || '')}" autocomplete="email">
        <label class="lbl" for="ed-p">رقم الهاتف</label><input id="ed-p" class="field" name="phone" type="tel" dir="ltr" maxlength="25" value="${E(me.phone || '')}" autocomplete="tel">
        <label class="comm-ddi"><input type="checkbox" name="showc"${me.showc ? ' checked' : ''}> إظهار البريد والهاتف في صفحتي العامة (للعملاء)</label>
        <label class="lbl" for="ed-b">نبذة / سيرة / قصة</label><textarea id="ed-b" class="field" name="bio" rows="5" maxlength="600" placeholder="عرّف الناس بك أو بنشاطك ومنتجاتك وخدماتك">${E(me.bio || '')}</textarea>
        <div class="comm-bar"><button class="btn btn-primary" type="submit">💾 حفظ</button><button type="button" class="btn" data-c="go" data-v="me">إلغاء</button></div>
        <div class="ctl-card" id="my-dev"><strong>📱 أجهزتي الموثوقة</strong><p class="muted sm">جارٍ التحميل…</p></div>
        <div class="ctl-card" style="border-color:var(--danger)"><strong>🗑 حذف الحساب</strong><p class="muted sm">يحذف حسابك نهائياً مع منشوراتك وتعليقاتك وملفاتك ومجموعاتك وصداقاتك ومحفظتك ورصيدك ومشترياتك وإشعاراتك من الخادم. لا يمكن التراجع ولا يُسترد الرصيد.</p><button type="button" class="btn btn-danger" data-c="delacc">🗑 حذف حسابي نهائياً</button></div></form>`;
      const f = b.querySelector('form'); f.elements.kind.value = me.kind || 'person';
      f.elements.img.onchange = async () => { const fl = f.elements.img.files[0]; if (!fl) return; try { this.edit.av = await this.compress(fl, 192, 60000, true); document.getElementById('ed-prev').innerHTML = `<img class="comm-av big" alt="" src="${E(this.edit.av)}">`; } catch (_) { UI.toast('تعذّرت معالجة الصورة', 'error'); } };
      f.querySelector('[data-rmav]').onclick = () => { this.edit.av = ''; document.getElementById('ed-prev').innerHTML = `<span class="comm-av big">${E(f.elements.name.value.trim().slice(0, 1) || '؟')}</span>`; };
      this.devicesCard(b);
      f.onsubmit = async (e) => {
        e.preventDefault(); const x = f.elements, body = { name: x.name.value, email: x.email.value, phone: x.phone.value, bio: x.bio.value, kind: x.kind.value, showc: x.showc.checked }; if (this.edit.av !== undefined) body.av = this.edit.av;
        const r = await this.call('/v1/me', { method: 'POST', body }); if (!r || !r.ok) return UI.toast(r && r.error ? r.error : 'تعذّر الحفظ: لا اتصال بالخادم', 'error');
        this.st.user = r.user; await this.save(); this.edit = null; UI.toast('تم حفظ الملف الشخصي', 'success'); this.go('me');
      };
    },
    /** صفحة حساب عامة (تاجر/شركة/مختص/شخص): نبذة، تواصل، روابط، متابعة وصداقة، ومنشوراته */
    async profView(b) {
      const id = this.profId, back = '<button class="btn btn-sm" data-c="back">→ رجوع</button>'; b.innerHTML = back + '<p class="muted">جارٍ التحميل…</p>';
      const [ur, pr] = await Promise.all([this.call('/v1/u/' + id), this.call('/v1/posts?author=' + id)]);
      if (!this.sheet || this.view !== 'prof' || this.profId !== id) return;
      if (!ur || !ur.user) { b.innerHTML = back + '<p class="muted">تعذّر تحميل الصفحة.</p>'; return; }
      this.profU = ur.user; this.pfeed = (pr && pr.posts) || []; this.profPaint(b);
      Control.loadCounts(this.pfeed.map((p) => 'p' + p.id)).then((ok) => { if (ok && this.view === 'prof' && this.sheet && this.profId === id) { const y = b.scrollTop; this.profPaint(b); b.scrollTop = y; } });
    },
    profPaint(b) {
      const u = this.profU, me = this.st.user, self = me && me.id === u.id, back = '<button class="btn btn-sm" data-c="back">→ رجوع</button>';
      const dig = (u.phone || '').replace(/\D/g, ''), fs = { none: ['🤝 طلب صداقة', 'send'], incoming: ['✅ قبول الصداقة', 'accept'], sent: ['⏳ أُرسل الطلب (إلغاء)', 'remove'], friends: ['✓ أصدقاء (إزالة)', 'remove'] }[u.friend || 'none'];
      b.innerHTML = back + `<div class="ctl-card comm-me">${this.av(u, true)}<strong>${E(u.name)}</strong>${KIND_L[u.kind] ? ` <span class="badge">${KIND_L[u.kind]}</span>` : ''}${u.bio ? `<p class="comm-tx">${E(u.bio)}</p>` : ''}<p class="muted sm">👥 ${u.followers} متابع • 📝 ${u.posts} منشور</p>`
        + (u.phone || u.email ? '<div class="comm-bar">' + (dig ? `<a class="btn btn-sm" href="tel:+${dig}">📞 اتصال</a><a class="btn btn-sm" href="https://wa.me/${dig}" target="_blank" rel="noopener noreferrer">واتساب</a>` : '') + (/^[^\s@<>"']+@[^\s@<>"']+$/.test(u.email || '') ? `<a class="btn btn-sm" href="mailto:${E(u.email)}">✉️ بريد</a>` : '') + '</div>' : '')
        + (u.links.length ? '<div class="comm-bar">' + u.links.map((g) => `<a class="btn btn-sm" href="${E(g.u)}" target="_blank" rel="noopener noreferrer">🔗 ${E(g.n)}</a>`).join('') + '</div>' : '')
        + (self ? '<div class="comm-bar"><button class="btn" data-c="edit">⚙️ تعديل الملف الشخصي</button></div>' : `<div class="comm-bar"><button class="btn ${u.following ? '' : 'btn-primary'}" data-c="follow" data-id="${u.id}" data-off="${u.following ? 1 : ''}">${u.following ? '✓ تتابعه' : '➕ متابعة'}</button><button class="btn" data-c="fr" data-op="${fs[1]}" data-id="${u.id}">${fs[0]}</button>${u.friend === 'friends' ? `<button class="btn btn-primary" data-c="chat" data-id="${u.id}" data-name="${E(u.name)}">💬 مراسلة</button>` : ''}<button class="btn" data-c="shareprof" data-id="${u.id}">📤 مشاركة</button></div>`) + '</div>'
        + '<h4>منشوراته وعروضه</h4>' + (this.pfeed.length ? this.pfeed.map((p) => this.card(p)).join('') : this.empty('📝', 'لا منشورات بعد', 'ستظهر هنا منشورات هذا الحساب وعروضه.'));
    },
    async ownerView(b) {
      if (!this.owner) return this.go('feed');
      b.innerHTML = '<p class="muted">جارٍ التحميل…</p>'; const key = this.owner, base = this.api();
      const [st, us] = await Promise.all([Control.call('/v1/admin/stats', { base, key }), Control.call('/v1/admin/users', { base, key })]);
      if (!this.sheet || this.view !== 'owner') return;
      b.innerHTML = `<div class="ctl-card"><strong>🛡 أدوات المالك</strong><p class="muted sm">ظاهرة لك فقط لأن مفتاح المالك محفوظ مشفّراً على هذا الجهاز.</p><div class="comm-bar"><button class="btn btn-primary" data-c="osearch">🔎 بحث شامل</button><button class="btn btn-primary" data-c="go" data-v="guard" id="own-guard">🛡 صندوق الحارس <span id="own-gn"></span></button><button class="btn btn-primary" data-c="providers">🧩 مزودو التحقق (SMS / البريد / Google)</button></div>${st ? `<p>👥 <b>${st.users || 0}</b> حساب مسجّل • 🟢 <b>${st.online || 0}</b> متصل الآن (${st.onlineAcct || 0} بحساب، ${st.onlineAnon || 0} بلا حساب)</p><p class="muted sm">📱 ${st.devices || 0} جهاز فتح التطبيق منذ البداية • نشط آخر 7 أيام: ${st.active7 || 0} جهازاً (${st.active7Acct || 0} بحساب، ${st.active7Anon || 0} بلا حساب) • ${st.accountsActive7 || 0} حساباً دخل خلال أسبوع.<br>الجهاز يزداد عند كل تثبيت جديد أو مسح للبيانات، فعدده أكبر من عدد الأشخاص؛ الحسابات هي الرقم الأدق للجمهور.</p>` : '<p class="muted">تعذّر جلب الإحصاءات.</p>'}</div>`
        + '<div class="ctl-card" id="own-inbox"><strong>📥 صندوق الوارد</strong><p class="muted sm">كل نوع في قسم مستقل، والرقم عدد الجديد.</p><div class="comm-bar"><button class="btn" data-c="subs">🔑 طلبات الاشتراك <span class="badge" data-n="subreq"></span></button><button class="btn" data-c="gopen" data-v="help">🆘 المساعدة <span class="badge" data-n="help"></span></button><button class="btn" data-c="gopen" data-v="claude">🤖 المساعد <span class="badge" data-n="claude"></span></button><button class="btn" data-c="gopen" data-v="dev">🔐 الأجهزة <span class="badge" data-n="dev"></span></button><button class="btn" data-c="gopen" data-v="atk">🛡 الهجمات <span class="badge" data-n="atk"></span></button><button class="btn" data-c="appbugs">🚩 بلاغات التطبيق <span class="badge" data-n="bugs"></span></button><button class="btn" data-c="rep">🚩 بلاغات المنشورات <span class="badge" data-n="reports"></span></button></div></div>'
        + '<div class="ctl-card" id="own-stor"><strong>💾 تخزين الملفات والفيديو</strong><p class="muted sm">جارٍ الفحص…</p></div>'
        + `<form class="comm-form" data-f="official"><h3>⭐ منشور رسمي</h3><textarea class="field" name="text" rows="3" maxlength="3000" placeholder="يظهر باسم العيسائي برو" aria-label="نص المنشور الرسمي"></textarea><label><input type="checkbox" name="pin"> تثبيت في الأعلى</label><div class="comm-bar"><button class="btn btn-primary" type="submit">نشر رسمي</button><button type="button" class="btn" data-c="subs">📨 طلبات الاشتراك</button></div></form>`
        + '<h4>الحسابات</h4>' + (us && us.users.length ? `<div class="comm-bar"><button type="button" class="btn" data-c="toggleusers" aria-expanded="${this._showUsers ? 'true' : 'false'}">${this._showUsers ? '🙈 إخفاء قائمة الحسابات' : '👥 عرض قائمة الحسابات (' + us.users.length + ')'}</button></div>`
          + (this._showUsers ? '<input type="search" class="field" id="own-uq" placeholder="ابحث في الحسابات بالاسم أو البريد…" aria-label="بحث في الحسابات" autocomplete="off"><div id="own-ulist">' + us.users.map((u) => `<div class="admin-row"><span class="grow">${E(u.name)} <small dir="ltr">${E(u.ident)}</small> ${u.banned ? '<span class="badge">محظور</span>' : ''}</span><button class="btn btn-sm" data-c="mod" data-op="${u.banned ? 'unban' : 'ban'}" data-id="${u.id}">${u.banned ? 'رفع الحظر' : '🚫 حظر'}</button><button class="btn btn-sm btn-danger" data-c="mod" data-op="deluser" data-id="${u.id}">🗑 حذف</button></div>`).join('') + '</div>' : '') : '<p class="muted">لا حسابات.</p>')
        + (us && us.reports.length ? '<h4 id="own-reports">🚩 منشورات عليها بلاغات</h4>' + us.reports.map((r) => `<div class="admin-row"><span class="grow">منشور #${r.post} — ${r.n} بلاغ</span><button class="btn btn-sm" data-c="mod" data-op="clearrep" data-id="${r.post}">✔ تجاهل البلاغات</button><button class="btn btn-sm" data-c="mod" data-op="hide" data-id="${r.post}">🙈 إخفاء</button><button class="btn btn-sm btn-danger" data-c="mod" data-op="delpost" data-id="${r.post}">🗑 حذف</button></div>`).join('') : '')
        + '<h4>💼 لوحة المالية والكروت والهدايا</h4><div id="comm-eco-owner"></div>';
      const ecoOwn = b.querySelector('#comm-eco-owner');
      if (ecoOwn && window.Commerce) Commerce.renderOwnerDashboard(ecoOwn);
      const uq = b.querySelector('#own-uq');
      if (uq) uq.addEventListener('input', () => { const q = uq.value.trim().toLowerCase(); b.querySelectorAll('#own-ulist .admin-row').forEach((r) => { r.hidden = !!q && !r.textContent.toLowerCase().includes(q); }); });
      Control.call('/v1/admin/inbox', { base, key }).then((c) => { if (!c || !b.isConnected) return; b.querySelectorAll('[data-n]').forEach((el) => { const n = c[el.dataset.n]; el.textContent = n || ''; el.hidden = !n; }); const t = (c.help || 0) + (c.claude || 0) + (c.dev || 0) + (c.atk || 0), g = b.querySelector('#own-gn'); if (g && t) g.textContent = '(' + t + ' جديد)'; });
      const paintStor = async (set) => {
        const box = b.querySelector('#own-stor'); if (!box) return; const s = await Control.call('/v1/admin/storage', Object.assign({ base, key }, set === undefined ? {} : { method: 'POST', body: { on: set } }));
        if (!s || s.error) { if (set !== undefined) UI.toast(s && s.error ? s.error : 'تعذّر الحفظ', 'error', 6000); if (set === undefined) box.innerHTML = '<strong>💾 تخزين الملفات والفيديو</strong><p class="muted sm">حدّث الخادم (worker.js 2.13) لتظهر الإعدادات.</p>'; return; }
        box.innerHTML = `<strong>💾 تخزين الملفات والفيديو</strong><p class="sm">الوضع الحالي: <b>${s.on ? 'R2 (حتى ' + s.limitMB.r2 + ' ميغابايت للملف، بث مباشر)' : 'قاعدة البيانات D1 (حتى ' + s.limitMB.d1 + ' ميغابايت للملف)'}</b></p><p class="muted sm">${s.bound ? '✅ حاوية R2 مربوطة بالخادم.' : 'حاوية R2 غير مربوطة بعد (Cloudflare ← Worker ← Bindings ← R2 باسم FILES).'} الملفات المرفوعة سابقاً تبقى تعمل في الوضعين.</p><button class="btn ${s.on ? '' : 'btn-primary'}" ${s.bound ? '' : 'disabled'} data-stor="${s.on ? 0 : 1}">${s.on ? 'العودة إلى D1' : '⚡ تفعيل R2'}</button>`;
        box.removeAttribute('data-folded'); UI.autoFold(box.parentNode); const bt = box.querySelector('[data-stor]'); if (bt) bt.onclick = () => paintStor(bt.dataset.stor === '1');
      }; paintStor();
      const f = b.querySelector('form[data-f="official"]'); f.onsubmit = async (e) => { e.preventDefault(); const t = f.elements.text.value.trim(); if (!t) return; const r = await Control.call('/v1/admin/post', { method: 'POST', base, key, body: { text: t, pin: f.elements.pin.checked } }); if (!r || !r.ok) return UI.toast('تعذّر النشر', 'error'); UI.toast('تم النشر الرسمي', 'success'); this.go('feed'); this.load(); };
    },
    async compress(file, max = MAXW, lim = 240000, square = false) {
      const bm = await createImageBitmap(file), c = document.createElement('canvas'), g = c.getContext('2d');
      if (square) { const m = Math.min(bm.width, bm.height); c.width = c.height = Math.min(max, m); g.drawImage(bm, (bm.width - m) / 2, (bm.height - m) / 2, m, m, 0, 0, c.width, c.height); }
      else { const k = Math.min(1, max / Math.max(bm.width, bm.height)); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); g.drawImage(bm, 0, 0, c.width, c.height); }
      for (const q of [0.82, 0.7, 0.55, 0.4, 0.3]) { const d = c.toDataURL('image/jpeg', q); if (d.length < lim) return d; } throw new Error('big');
    },
    /** يدفع روابط صفحاتك الخارجية لملفك العام ليراها عملاؤك (محاولة بلا إزعاج) */
    pushLinks() { if (this.st.user && this.api()) this.call('/v1/me', { method: 'POST', body: { links: this.st.pages.map((g) => ({ n: g.name, u: g.u })) } }).then((r) => { if (r && r.ok) { this.st.user = r.user; this.save(); } }); },
    keepDraft() { const f = this.sheet && this.sheet.querySelector('form[data-f=post]'); if (f) { this.draft.text = f.elements.text.value; this.draft.link = f.elements.link.value; } },
    /** نص المنشور فقط (بلا اسم الناشر) — يُستعمل للنسخ والمشاركة النصية */
    // ---------- تأكيد البريد الإلكتروني ----------
    verBox() {
      const h = document.getElementById('comm-ver'); if (!h) return; const u = this.st.user;
      if (!u || u.ver !== 0) { h.innerHTML = ''; return; }
      h.innerHTML = `<div class="ctl-card"><strong>✉️ أكّد بريدك الإلكتروني</strong><p class="muted sm">أرسلنا رمزاً من 6 أرقام إلى بريدك (${E(String(u.email || u.ident || ''))}). أدخله لتأكيد حسابك. إن لم يصل فتفقّد البريد المزعج أو اطلب إعادة الإرسال.</p><div class="admin-row"><input class="field grow" id="ver-code" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="one-time-code" placeholder="••••••" dir="ltr" aria-label="رمز التأكيد"><button class="btn btn-primary" id="ver-ok">تأكيد</button><button class="btn" id="ver-re">🔁 إعادة الإرسال</button></div></div>`;
      const done = async () => { this.st.user.ver = 1; await this.save(); UI.toast('✅ تم تأكيد بريدك', 'success'); this.verBox(); };
      document.getElementById('ver-ok').onclick = async () => { const c = document.getElementById('ver-code').value.trim(); if (!/^\d{6}$/.test(c)) return UI.toast('أدخل الرمز المكوّن من 6 أرقام', 'warn'); const r = await this.call('/v1/auth/verify-email', { method: 'POST', body: { code: c } }); if (r && r.ok) return done(); UI.toast(r && r.error ? r.error : 'تعذّر الاتصال بالخادم', 'error'); };
      document.getElementById('ver-re').onclick = async () => { const r = await this.call('/v1/auth/resend-email', { method: 'POST', body: {} }); if (r && r.already) return done(); if (r && r.ok) return UI.toast(r.mailed ? '✉️ أُرسل رمز جديد إلى ' + r.to : 'تعذّر إرسال البريد الآن، حاول لاحقاً', r.mailed ? 'success' : 'warn', 6000); UI.toast(r && r.error ? r.error : 'تعذّر الاتصال بالخادم', 'error'); };
    },
    // ---------- بحث الأشخاص بالاسم ----------
    usBind() {
      const i = document.getElementById('comm-us'); if (!i) return; let t = 0, seq = 0;
      i.addEventListener('input', () => {
        clearTimeout(t); const v = i.value.trim(), h = document.getElementById('comm-ur'); if (!h) return;
        if (v.length < 2) { h.innerHTML = ''; return; }
        h.innerHTML = '<p class="muted sm">⏳ جارٍ البحث…</p>';
        t = setTimeout(async () => {
          const my = ++seq, r = await this.call('/v1/users?q=' + encodeURIComponent(v)), hh = document.getElementById('comm-ur'); if (!hh || my !== seq) return;
          if (!r || !r.users) { hh.innerHTML = '<p class="muted sm">تعذّر البحث (تحقق من الاتصال)</p>'; return; }
          const FS = { friends: '🤝 صديق', sent: '⏳ طلب مُرسَل', incoming: '📩 أرسل لك طلباً', none: '' };
          hh.innerHTML = r.users.length ? r.users.map((u) => `<div class="admin-row"><button type="button" class="comm-avb" data-c="prof" data-id="${u.id}" data-from="me" aria-label="صفحة ${E(u.name)}">${this.av(u)}</button><span class="grow comm-lnk" data-c="prof" data-id="${u.id}" data-from="me"><strong>${E(u.name)}</strong>${u.bio ? `<small class="muted"> — ${E(u.bio)}</small>` : ''}</span>${FS[u.friend] ? `<span class="badge">${FS[u.friend]}</span>` : ''}${u.following ? '<span class="badge">✔ تتابعه</span>' : ''}</div>`).join('') : '<p class="muted sm">لا نتائج بهذا الاسم</p>';
        }, 350);
      });
    },
    // ---------- نشاطي: المتابعون والتفاعل مع منشوراتي ----------
    async activity() {
      const h = document.getElementById('comm-act'); if (!h) return; const r = await this.call('/v1/me/activity'), hh = document.getElementById('comm-act'); if (!hh || !r || r.followers === undefined) return;
      const ago = (t) => { const d = Math.max(0, Date.now() - t), m = Math.round(d / 60000); return m < 1 ? 'الآن' : m < 60 ? m + ' د' : m < 1440 ? Math.round(m / 60) + ' س' : Math.round(m / 1440) + ' يوم'; };
      const stat = (n, l) => `<div class="ctl-stat"><b>${n}</b><span>${l}</span></div>`;
      hh.innerHTML = `<div class="ctl-card"><strong>📊 نشاطي</strong><div class="comm-stats">${stat(r.followers, 'متابِع')}${stat(r.following, 'أتابعهم')}${stat(r.friends, 'أصدقاء')}${stat(r.posts, 'منشور')}${stat(r.reacts, 'تفاعل')}${stat(r.comments, 'تعليق')}</div>`
        + (r.newFollowers.length ? `<h4>أحدث المتابعين</h4>` + r.newFollowers.map((u) => `<div class="admin-row"><button type="button" class="comm-avb" data-c="prof" data-id="${u.id}" data-from="me">${this.av(u)}</button><span class="grow comm-lnk" data-c="prof" data-id="${u.id}" data-from="me">${E(u.name)}</span><small class="muted">${ago(u.ts)}</small></div>`).join('') : '')
        + (r.recent.length ? `<h4>أحدث التعليقات على منشوراتي</h4>` + r.recent.map((c) => `<div class="admin-row"><span class="grow"><strong class="comm-lnk" data-c="prof" data-id="${c.by.id}" data-from="me">${E(c.by.name)}</strong>: ${E(c.text)}</span><small class="muted">${ago(c.ts)}</small></div>`).join('') : '')
        + (r.top.length ? `<h4>الأكثر تفاعلاً</h4>` + r.top.map((x) => `<div class="admin-row"><span class="grow">${E(x.text)}</span><small class="muted">❤ ${x.rx} • 💬 ${x.cm}</small></div>`).join('') : '') + '</div>';
    },
    postText(p) { return [p.text, p.link].filter(Boolean).join('\n'); },
    mediaFiles(p) { return (p.media || []).filter((m) => m.t === 'file' && /^[0-9a-f]{32}$/.test(m.id || '') && /^(video|audio|image)\//.test(m.type || '')); },
    hasVid(p) { return this.mediaFiles(p).some((m) => /^video\//.test(m.type)); },
    /** اسم ملف سليم بامتداده الصحيح ليُحفظ فيديو حقيقياً لا «ملفاً فارغاً» */
    fname(m) { const ext = ({ 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/ogg': 'ogv', 'video/quicktime': 'mov', 'audio/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' })[m.type] || 'bin'; let n = String(m.name || 'alaisai').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'alaisai'; return /\.[A-Za-z0-9]{2,4}$/.test(n) ? n : n + '.' + ext; },
    /** مشاركة منشور: الفيديو/الصوت/الصور تُرسل ملفات حقيقية، والمنشور النصي يُرسل نصاً */
    async sharePost(p) {
      const ms = this.mediaFiles(p).slice(0, 4), txt = this.postText(p);
      if (!ms.length) return Control.share(txt);
      UI.toast('⏳ تجهيز الملف للمشاركة…', 'info', 2500);
      const files = [];
      try {
        for (const m of ms) {
          let bl = window.Vid ? await Vid.get(m.id) : null;
          if (!bl) bl = await this.fetchFile(m.id, { mode: m.mode, chunks: Math.ceil((+m.size || 0) / 262144), type: m.type });
          if (bl) files.push(new File([bl], this.fname(m), { type: m.type || bl.type || 'application/octet-stream' }));
        }
      } catch (_) { /* نكمل بما توفّر */ }
      if (!files.length) return UI.toast('تعذّر تجهيز الملف (تحقق من الاتصال)', 'warn');
      const data = { files }; if (p.text) data.text = txt;
      // داخل تطبيق أندرويد: لوحة المشاركة الأصلية عبر الإضافة (WebView لا يدعم مشاركة الملفات من الويب)
      if (window.Perms && Perms.native && Perms.shareFiles) { try { await Perms.shareFiles(files, p.text ? txt : '', 'العيسائي برو'); return; } catch (e) { if (/cancel/i.test(String(e && e.message))) return; } }
      if (navigator.canShare && navigator.canShare(data) && navigator.share) {
        try { await navigator.share(data); return; } catch (e) {
          if (e && e.name === 'AbortError') return;
          // انتهت صلاحية لمسة المستخدم أثناء تجهيز الملف الكبير: نطلب لمسة جديدة لتظهر لوحة المشاركة
          if (e && e.name === 'NotAllowedError') { if (!(await UI.confirm('الملف جاهز. اضغط لاختيار جهة المشاركة (مدير الملفات، واتساب…).', { title: '📤 جاهز للمشاركة', okText: 'اختيار جهة المشاركة', cancelText: 'إلغاء' }))) return; try { await navigator.share(data); return; } catch (e2) { if (e2 && e2.name === 'AbortError') return; } }
        }
      }
      // الجهاز/المتصفح لا يدعم مشاركة الملفات: نحفظ الملف الحقيقي بدل نسخ نص
      for (const f of files) { const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }
      UI.toast('📥 لا يدعم جهازك مشاركة الملفات مباشرة، فحُفظ الفيديو لتشاركه من المعرض', 'info', 6000);
    },
    async act(a, ds) {
      if (a === 'addvid' || a === 'rmmedia') this.keepDraft();
      if (a === 'close') return this.close();
      if (a === 'reload') { this._ar = 0; this.go('feed'); return this.load(); }
      if (a === 'go') return this.go(ds.v);
      if (a === 'more') return this.load(true);
      if (a === 'filter') { const rl = (ds.k === 'following') !== (this.filter === 'following'); this.filter = ds.k; if (rl) { this.feed = []; this.conn = 'load'; this.render(); return this.load(); } return this.render(); }
      if (a === 'search') { this.searching = !this.searching; if (!this.searching && this.q) { this.q = ''; this.feed = []; this.focusQ = false; this.render(); return this.load(); } this.focusQ = this.searching; return this.render(); }
      if (a === 'scope') { if (this.scope === ds.k && this.view === 'feed') return; this.scope = ds.k; this.feed = []; this.conn = 'load'; if (this.view !== 'feed') this.go('feed'); else this.render(); return this.load(); }
      if (a === 'diag') {
        this._ar = 0;
        UI.toast('جارٍ فحص المسارات والبحث عن اتصال بدون VPN…', 'info');
        const r = await Control.diagnose();
        const labelOf = (u) => (u.endsWith('/relay') ? 'البوابة المدمجة (/relay)' : u.replace(/^https?:\/\//, ''));
        const okOne = r.find((x) => x.ok);
        let dbn = ''; if (okOne) { const dx = await Control.fetchApi('/v1/health?deep=1', this.owner ? { headers: { Authorization: 'Bearer ' + this.owner } } : {}, 8000, okOne.base); const dj = dx && dx.r.ok ? await dx.r.json().catch(() => null) : null; if (dj && dj.db === true) dbn = '\n\n🗄 قاعدة البيانات: تعمل'; else if (dj && dj.db === false) dbn = '\n\n🗄 قاعدة البيانات: عطل (' + (dj.k || '؟') + ')' + (dj.msg ? '\n' + dj.msg : ''); }
        const cs = Control.chSrc || {}, ch = dbn + (Control.ch
          ? '\n\nالقناة: رقم ' + (Control.ch.seq || 0) + ' • روابط بديلة منشورة: ' + ((Control.ch.apis || []).length) + (cs.via ? ' • آخر جلب عبر ' + (cs.via === 'site' ? 'الموقع' : 'مرآة ' + cs.via) : ' • لم تُجلب بعد (النسخة المحفوظة)') + (cs.fail && (!cs.at || cs.fail > cs.at) ? ' • آخر محاولة جلب فشلت' : '')
          : '\n\nالقناة: غير محمّلة');
        const msg0 = r.length
          ? r.map((x) => (x.ok ? '🟢 ' : '🔴 ') + labelOf(x.base) + (x.ok ? ' (' + x.ms + ' م.ث)' : ' — محجوب أو لا يستجيب')).join('\n')
            + (okOne ? '\n\n✅ تم التبديل تلقائياً إلى أسرع مسار متاح دون حاجة لـ VPN.' : '\n\nلا استجابة من المسارات الحالية. إن كنت تستخدم النسخة الساكنة في شبكة تحجب workers.dev يمكنك إضافة رابط بديل (نطاق خاص أو خادم ترحيل) بالضغط على «إضافة رابط بديل».')
          : (Control.ch ? 'لم يضبط المالك رابط الخادم في القناة.' : 'تعذّر تحميل إعدادات القناة (control/channel.json).');
        const msg = msg0 + ch;
        const addMirror = await UI.dialog({
          title: '🚀 تشخيص الاتصال والعمل بدون VPN',
          message: msg,
          okText: okOne ? 'تحديث المنصة الآن' : '➕ إضافة رابط بديل',
          cancelText: okOne ? '➕ إضافة رابط بديل' : 'إغلاق',
        });
        if (addMirror === true && okOne) return this.load();
        if (addMirror === !okOne) {
          const cur = Control.localRelays();
          const v = await UI.dialog({
            title: '🌐 روابط بديلة على هذا الجهاز (بدون VPN)',
            message: 'أدخل رابط مرآة أو نطاق مخصص للخادم (مثل https://api.yourdomain.com/ أو رابط تطبيق مستضاف) لتجربته تلقائياً، أو اتركه فارغاً لمسح المرايا المضافة.',
            okText: 'حفظ وفحص',
            fields: [{ id: 'u', label: 'روابط HTTPS (افصل بفاصلة)', value: cur.join(', '), maxlength: 400, dir: 'ltr' }],
          });
          if (v) {
            const list = v.u.split(/[,\s]+/).map((s) => s.trim().replace(/\/+$/, '')).filter((s) => /^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(s)).slice(0, 5);
            Control.saveLocalRelays(list);
            Control.rememberGood('');
            await Control.diagnose();
            return this.load();
          }
        }
        return;
      }
      if (a === 'grp') { this.gid = +ds.id; this.pback = this.view === 'grp' ? this.pback : this.view; return this.go('grp'); }
      if (a === 'gnew') {
        const v = await UI.dialog({ title: 'مجموعة خاصة جديدة', message: 'لا يراها إلا من تدعوهم من أصدقائك.', okText: 'إنشاء', fields: [{ id: 'n', label: 'اسم المجموعة', maxlength: 40 }, { id: 'd', label: 'وصف (اختياري)', maxlength: 200 }], validate: (x) => (x.n.trim().length >= 2 ? '' : 'الاسم حرفان فأكثر') });
        if (!v) return; const r = await this.call('/v1/groups', { method: 'POST', body: { name: v.n, descr: v.d } }); if (!r || !r.ok) return UI.toast(r && r.error ? r.error : 'تعذّر الإنشاء', 'error');
        UI.toast('أُنشئت المجموعة', 'success'); await this.loadGroups(); this.grpList(); return;
      }
      if (a === 'gop') {
        if (ds.op === 'delete' || ds.op === 'leave') { const ok = await UI.dialog({ title: ds.op === 'delete' ? 'حذف المجموعة' : 'مغادرة المجموعة', message: ds.op === 'delete' ? 'تُحذف المجموعة بمنشوراتها نهائياً.' : 'لن ترى منشورات المجموعة بعد المغادرة.', okText: ds.op === 'delete' ? 'حذف' : 'مغادرة', danger: true }); if (!ok) return; }
        const r = await this.call('/v1/groups/' + ds.id, { method: 'POST', body: { op: ds.op, uid: +ds.uid || 0 } }); if (!r || !r.ok) return UI.toast(r && r.error ? r.error : 'تعذّر التنفيذ', 'error');
        await this.loadGroups(); if (ds.op === 'delete' || ds.op === 'leave') { if (this.scope === 'group:' + ds.id) { this.scope = 'platform'; this.feed = []; } this.pback = 'me'; return this.go('me'); }
        if (ds.op === 'invite') UI.toast('أُرسلت الدعوة', 'success'); return this.render();
      }
      if (a === 'edit') return this.go('edit');
      if (a === 'back') return this.go(this.pback || 'feed');
      if (a === 'prof') { if (!(+ds.id > 0)) return; this.profId = +ds.id; this.pback = ds.from || (this.view === 'prof' ? this.pback : this.view); return this.go('prof'); }
      if (a === 'follow') { const r = await this.call('/v1/follow/' + ds.id, { method: 'POST', body: { off: !!ds.off } }); if (!r || !r.ok) return UI.toast(r && r.error === 'سجّل الدخول أولاً' ? 'سجّل دخولك أولاً' : 'تعذّر التنفيذ', 'error'); return this.render(); }
      if (a === 'fr') { const r = await this.call('/v1/friend/' + ds.id, { method: 'POST', body: { op: ds.op } }); if (!r || !r.ok) return UI.toast(r && r.error === 'rate' ? 'تجاوزت الحد اليومي' : 'تعذّر التنفيذ', 'error'); if (ds.op === 'send') UI.toast('أُرسل طلب الصداقة', 'success'); return this.render(); }
      if (a === 'shareprof') { const u = this.profU; if (u) Control.share(u.name + (u.bio ? '\n' + u.bio : '') + '\n' + u.links.map((g) => g.u).join('\n') + '\nعلى منصة العيسائي برو'); return; }
      if (a === 'ext') { const g = this.sent && this.sent.ext[+ds.i]; if (!g) return; let cp; try { cp = navigator.clipboard.writeText(this.sent.txt).then(() => true, () => false); } catch (_) { cp = Promise.resolve(false); } window.open(g.u, '_blank', 'noopener'); cp.then((ok) => UI.toast(ok ? 'نُسخ النص، ألصقه في الصفحة' : 'انسخ النص يدوياً ثم الصقه في الصفحة', ok ? 'success' : 'warn')); return; }
      if (a === 'sharesent') { if (this.sent) Control.share(this.sent.txt); return; }
      if (a === 'regtoggle') { this.reg = !this.reg; return this.render(); }
      if (a === 'logout') { this.vch = null; this.st = { token: '', user: null, pages: this.st.pages || [], vch: null }; this.filter = 'all'; this.groups = []; this.invites = []; if (/^group:/.test(this.scope)) { this.scope = 'platform'; this.feed = []; } await this.save(); return this.render(); }
      if (a === 'contact') return Control.contact({ kind: 'inq' });
      if (a === 'shareapp') return Control.share('العيسائي برو — نظام تشغيل مصغّر بالعربية\n' + location.origin + location.pathname);
      if (a === 'shareitem') { const i = Control.visible().find((x) => x.id === ds.id); if (i) Control.share(i.title + (i.body ? '\n\n' + i.body : '') + (i.link ? '\n' + i.link : '')); return; }
      if (a === 'compose') return this.st.user ? this.go('compose') : (UI.toast('سجّل دخولك أولاً', 'warn'), this.go('me'));
      if (a === 'addvid') { const v = await UI.prompt('رابط الفيديو', { label: 'رابط https لفيديو (يوتيوب أو ملف mp4)', placeholder: 'https://' }); if (v && okUrl(v.trim())) this.draft.media.push({ t: 'vid', u: v.trim() }); else if (v) UI.toast('الرابط يبدأ بـ https://', 'warn'); return this.render(); }
      if (a === 'rmmedia') { const x = this.draft.media.splice(+ds.i, 1)[0]; if (x && x.t === 'file') this.call('/v1/files/' + x.id, { method: 'DELETE' }); return this.render(); }
      if (a === 'vcancel') { clearInterval(this._vp); this.vch = this.st.vch = null; await this.save(); return this.go('me'); }
      if (a === 'vmethod') return this.sendVerifyMethod(ds.m);
      if (a === 'venter') return this.enterVerified();
      if (a === 'gsign') return this.googleAuth(false);
      if (a === 'gverify') return this.googleAuth(true);
      if (a === 'forgot') { this.fp = null; return this.go('forgot'); }
      if (a === 'fpcancel') { clearInterval(this._vp); this.fp = null; return this.go('me'); }
      if (a === 'fpmethod') return this.sendForgotMethod(ds.m);
      if (a === 'vhelp') return this.sendVerifyMethod('owner');
      if (a === 'providers') return Control.provDialog();
      if (a === 'appbugs') {
        if (!window.Admin) return UI.toast('البلاغات في الإدارة ← المنصة ← الرسائل والإحصاءات', 'info', 5000);
        Control.sub = 'inbox'; Admin.tab = 'control'; await Admin.open(); for (let i = 0; i < 20 && !Admin.owner; i++) await new Promise((r) => setTimeout(r, 150)); if (Admin.owner) Admin.setTab('control'); return;
      }
      if (a === 'adddev') {
        const v = await UI.prompt('ربط أو تسمية هذا الجهاز', { label: 'اسم الجهاز (مثل: هاتفي الشخصي)', value: 'جهازي الحالي', okText: 'ربط وحفظ' });
        if (!v) return;
        const r = await this.call('/v1/me/devices', { method: 'POST', body: { did: Control.st.did, label: v.trim() } });
        UI.toast(r && r.ok ? '✅ تم ربط هذا الجهاز وتسميته' : (r && r.error) || 'تعذّر الربط', r && r.ok ? 'success' : 'error');
        return this.devicesCard(this.sheet.querySelector('#comm-body'));
      }
      if (a === 'deldev') { if (!(await UI.confirm('إزالة هذا الجهاز؟ سيحتاج إلى تحقق عند الدخول مجدداً.', { okText: 'إزالة' }))) return; const r = await this.call('/v1/me/devices/' + encodeURIComponent(ds.id), { method: 'DELETE' }); UI.toast(r && r.ok ? 'تمت الإزالة' : (r && r.error) || 'تعذّر', r && r.ok ? 'success' : 'error'); return this.devicesCard(this.sheet.querySelector('#comm-body')); }
      if (a === 'gcat') { this.gcat = ds.v; this.gview = 'new'; return this.render(); }
      if (a === 'gview') { this.gview = ds.v; return this.render(); }
      if (a === 'gclear') { if (!(await UI.confirm('حذف كل المؤرشف في هذا القسم نهائياً؟', { okText: 'تفريغ', danger: true }))) return; await Control.call('/v1/admin/guard/clear', { base: this.api(), key: this.owner, method: 'POST', body: { cat: this.gcat } }); return this.render(); }
      if (a === 'gai') { const r = await Control.call('/v1/admin/claude', { base: this.api(), key: this.owner, method: 'POST', body: { ai: ds.on === '1' } }); if (!r) UI.toast('تعذّر التفعيل (اربط AI أولاً)', 'error'); return this.render(); }
      if (a === 'gshot') { const r = await Control.call('/v1/admin/guard/' + ds.id + '/shot', { base: this.api(), key: this.owner }); if (r && r.shot) { const d = document.createElement('div'); d.className = 'dialog-overlay'; d.innerHTML = '<div class="dialog" style="max-width:96vw"><img alt="لقطة الشاشة المرفقة" style="max-width:100%;max-height:70vh"><div class="dialog-actions"><button class="btn" type="button">إغلاق</button></div></div>'; d.querySelector('img').src = r.shot; d.querySelector('button').onclick = () => d.remove(); document.body.appendChild(d); } return; }
      if (a === 'gact') {
        const ask = { deluser: 'حذف هذا الحساب نهائياً مع كل بياناته؟ لا يمكن التراجع.', ban: 'حظر هذا الحساب؟', hide: 'إخفاء آخر 30 منشوراً لصاحب الحساب؟', blockip: 'حظر هذا العنوان 30 يوماً؟', delete: 'حذف هذه الرسالة نهائياً؟' }[ds.act];
        if (ask && !(await UI.confirm(ask, { okText: 'تنفيذ', danger: true }))) return;
        const r = await Control.call('/v1/admin/guard/' + ds.id, { base: this.api(), key: this.owner, method: 'POST', body: { act: ds.act, days: 7 } }); const ok = !!(r && r.ok); UI.toast(ok ? '✅ تم' : (r && r.error) || 'تعذّر التنفيذ', ok ? 'success' : 'error');
        // بعد إجراء فعلي تُؤرشف الرسالة تلقائياً؛ نسأل المالك إن كان يريد حذفها نهائياً لتخفيف القائمة
        if (ok && ['approve', 'deny', 'freeze', 'ban', 'unban', 'hide', 'blockip', 'deluser'].includes(ds.act)) {
          const del = await UI.dialog({ title: 'تم الإجراء ✅', message: 'هل تريد حذف هذه الرسالة نهائياً؟\nإن اخترت «لا» تنتقل إلى 📦 المؤرشف ولا تبقى في القائمة.', okText: '🗑 نعم، احذفها', cancelText: '📦 لا، أرشفها' });
          if (del) await Control.call('/v1/admin/guard/' + ds.id, { base: this.api(), key: this.owner, method: 'POST', body: { act: 'delete' } });
        }
        return this.render();
      }
      if (a === 'claude') { document.getElementById('claude-btn').click(); return; }
      if (a === 'fplay') { const el = this.sheet.querySelector('.comm-vp[data-id="' + ds.id + '"]'); if (el) await this.vstart(el, false); return; }
      if (a === 'fdl' || a === 'fview') {
        const card = this.sheet && this.sheet.querySelector('[data-fid="' + ds.id + '"]'); let m = this.feed.concat(this.pfeed).flatMap((p) => p.media || []).find((x) => x.id === ds.id); if (m) m = Object.assign({ chunks: Math.ceil(m.size / 262144) }, m); else m = await this.fileMeta(ds.id);
        if (!m) return UI.toast('تعذّر تحميل الملف', 'error'); UI.toast('⏳ جارٍ التحميل…', 'info');
        try {
          const bl = await this.fetchFile(ds.id, Object.assign({ mode: 'd1' }, m)), url = URL.createObjectURL(bl), k = this.fkind(m);
          if (a === 'fview' && card && k !== 'file') { const el = document.createElement(k === 'vid' ? 'video' : k === 'aud' ? 'audio' : 'img'); el.src = url; if (k === 'img') { el.className = 'comm-img'; el.alt = m.name; } else { el.controls = true; el.className = k === 'vid' ? 'comm-vid' : ''; el.style.width = '100%'; } card.replaceWith(el); return; }
          const x = document.createElement('a'); x.href = url; x.download = m.name || 'file'; document.body.appendChild(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        } catch (er) { UI.toast(er.message || 'تعذّر التحميل', 'error'); }
        return;
      }
      if (a === 'chat') { if (!window.Chat) await UI.loadScript('src/chat.js').catch(() => {}); if (!window.Chat) return UI.toast('تعذّر تحميل المحادثة', 'error'); Chat.friends = Chat.friends.some((x) => x.id === +ds.id) ? Chat.friends : Chat.friends.concat({ id: +ds.id, name: ds.name || 'صديق' }); return Chat.open(+ds.id); }
      if (a === 'osearch') { if (!window.OwnerSearch) await UI.loadScript('src/ownersearch.js'); return OwnerSearch.open(); }
      if (a === 'vset') { if (!window.Vid) await UI.loadScript('src/vplayer.js').catch(() => {}); return window.Vid && Vid.settings(); }
      if (a === 'comments') { this.post = +ds.id; return this.go('comments'); }
      if (a === 'gift') { const p = this.findPost(+ds.id); if (!window.Commerce) await UI.loadScript('src/commerce.js').then(() => Commerce.init()); return Commerce.openGiftModalForTarget(p && p.author ? p.author.name : '', p && p.author ? p.author.id : 0); }
      if (a === 'share' || a === 'copy') { const p = this.findPost(+ds.id); if (!p) return; if (a === 'share') return this.sharePost(p); if (!p.text) return; try { await navigator.clipboard.writeText(p.text); UI.toast('تم النسخ', 'success'); } catch (_) { UI.toast('تعذّر النسخ', 'error'); } return; }
      if (a === 'react') { Control.react(ds.raw, ds.k).then(() => { const el = this.sheet && this.sheet.querySelector(`[data-a="react"][data-id="${ds.raw}"]`); if (el) el.closest('.ctl-rx').outerHTML = Control.rxBar({ id: ds.raw }); }); return; }
      if (a === 'del') { if (!(await UI.confirm('حذف منشورك؟', { okText: 'حذف' }))) return; const dr = await this.call('/v1/posts/' + ds.id, { method: 'DELETE' }); if (this.view === 'feed' && dr && dr.ok !== false && !dr.error) { this.feed = this.feed.filter((x) => x.id !== +ds.id); return this.render(); } this.go('feed'); return this.load(); }
      if (a === 'report') { const p = this.findPost(+ds.id); return Control.reportDialog({ postId: +ds.id, cat: 'بلاغ محتوى', postTitle: p && p.text ? p.text.slice(0, 60) : '' }); }
      if (a === 'reportitem') { const i = Control.visible().find((x) => x.id === ds.id); return Control.reportDialog({ cat: 'بلاغ محتوى', postTitle: i ? i.title : '' }); }
      if (a === 'copyaid') { try { await navigator.clipboard.writeText(Control.st.aid); UI.toast('تم النسخ', 'success'); } catch (_) { UI.toast('تعذّر النسخ', 'error'); } return; }
      if (a === 'subreq') return Control.subRequest({ addon: ds.a || '' });
      if (a === 'syncq') { const bt = this.sheet && this.sheet.querySelector('[data-c="syncq"]'); await UI.busy(bt, 'جارٍ التحقق من الخادم…', () => Control.syncCodes(true)); return this.render(); }
      if (a === 'entercode') {
        const v = await UI.dialog({ title: '🔑 تفعيل رمز اشتراك', okText: 'تفعيل', fields: [{ id: 'code', label: 'الرمز الذي أرسله المالك', type: 'textarea', rows: 3, mono: true, required: true }] }); if (!v) return;
        const p = this.plan(v.code.trim()), id = p && p.a; if (!id) return UI.toast('رمز غير صالح', 'error'); const r = await Control.verifyCode(v.code, id);
        if (!r.ok) return UI.toast(r.why, 'error'); Control.st.subs[id] = v.code.trim(); await Control.saveSt(); Control.badge(); UI.toast('✅ تم التفعيل', 'success'); return this.render();
      }
      if (a === 'gopen') { this.gcat = ds.v; this.gview = 'new'; return this.go('guard'); }
      if (a === 'widcopy') return navigator.clipboard.writeText(String(Commerce.st.walletId)).then(() => UI.toast('تم نسخ رقم محفظتك', 'success'), () => UI.toast('تعذّر النسخ', 'error'));
      if (a === 'toggleusers') { this._showUsers = !this._showUsers; return this.render(); }
      if (a === 'rep') { const h = this.sheet && this.sheet.querySelector('#own-reports'); if (h) h.scrollIntoView({ block: 'start' }); else UI.toast('لا بلاغات حالياً ✅', 'info'); return; }
      if (a === 'subs') {
        // طلبات الاشتراك تُدار من لوحة المنصة (لأن إصدار الرمز يحتاج مفتاح التوقيع على هذا الجهاز): نفتحها على تبويب الاشتراكات
        if (!window.Admin) return UI.toast('طلبات الاشتراك في الإدارة ← المنصة ← الاشتراكات', 'info', 5000);
        Control.sub = 'subs'; Admin.tab = 'control'; await Admin.open(); for (let i = 0; i < 20 && !Admin.owner; i++) await new Promise((r) => setTimeout(r, 150)); if (Admin.owner) Admin.setTab('control'); return;
      }
      if (a === 'delacc') {
        if (!(await UI.confirm('حذف حسابك نهائياً مع كل منشوراتك وملفاتك ومحفظتك ورصيدك وبياناتك على الخادم؟ لا يمكن التراجع ولا يُسترد الرصيد.', { okText: 'متابعة', danger: true }))) return;
        const v = await UI.dialog({ title: '🗑 تأكيد حذف الحساب', okText: 'احذف حسابي نهائياً', danger: true, fields: [{ id: 'p', label: 'أدخل كلمة المرور للتأكيد', type: 'password', required: true, autocomplete: 'current-password' }] }); if (!v) return;
        const r = await this.call('/v1/me/delete', { method: 'POST', body: { password: v.p } }); if (!r || !r.ok) return UI.toast(r && r.error ? r.error : 'تعذّر الحذف: لا اتصال بالخادم', 'error');
        this.edit = null; await this.act('logout', {}); UI.toast('تم حذف حسابك وبياناتك نهائياً', 'success', 5000); return this.go('me');
      }
      if (a === 'mod') {
        const base = this.api(), key = this.owner, op = ds.op, id = ds.id; if (!base || !key) return;
        const ask = { ban: ['حظر هذا الحساب؟', 'حظر'], hide: ['إخفاء هذا المنشور؟', 'إخفاء'], delpost: ['حذف هذا المنشور نهائياً مع ملفاته وتعليقاته؟', 'حذف'], deluser: ['حذف هذا الحساب نهائياً مع كل منشوراته وملفاته؟ لا يمكن التراجع.', 'حذف الحساب'] }[op];
        if (ask && !(await UI.confirm(ask[0], { okText: ask[1], danger: true }))) return;
        const path = { pin: '/v1/admin/pin/', hide: '/v1/admin/hide/', delpost: '/v1/admin/delpost/', deluser: '/v1/admin/deluser/' }[op] || '/v1/admin/ban/', off = op === 'unban' || (op === 'pin' && (this.findPost(+id) || {}).pin);
        const r = await Control.call(op === 'clearrep' ? '/v1/admin/reports/' + id + '/clear' : path + id, { method: 'POST', base, key, body: { off: !!off } }); UI.toast(r && r.ok ? 'تم' : 'تعذّر التنفيذ', r && r.ok ? 'success' : 'error');
        if (r && r.ok && op === 'hide' && this.view === 'owner') { const clr = await UI.dialog({ title: 'تم الإخفاء ✅', message: 'هل تريد حذف بلاغات هذا المنشور من القائمة؟', okText: '🗑 نعم، احذفها', cancelText: 'لا، أبقِها' }); if (clr) await Control.call('/v1/admin/reports/' + id + '/clear', { method: 'POST', base, key, body: {} }); }
        if (this.view === 'owner') { if (r && r.ok && this.ownerPatch(op, id)) return; return this.render(); } return this.load();
      }
    },
    /** تحديث لوحة المالك في مكانها بعد إجراء ناجح (دون إعادة تحميل اللوحة): حذف الصف أو تبديل زر الحظر */
    ownerPatch(op, id) {
      const btns = Array.from(document.querySelectorAll('[data-c="mod"][data-id="' + id + '"]')).filter((x) => x.closest('.admin-row'));
      if (!btns.length) return false;
      const row = btns[0].closest('.admin-row');
      if (['delpost', 'deluser', 'hide', 'clearrep'].includes(op)) { row.remove(); return true; }
      if (op === 'ban' || op === 'unban') {
        const b = btns.find((x) => x.dataset.op === op) || btns[0], on = op === 'ban';
        b.dataset.op = on ? 'unban' : 'ban'; b.textContent = on ? 'رفع الحظر' : '🚫 حظر';
        const nm = row.querySelector('.grow'); if (nm) { const old = nm.querySelector('.badge'); if (old) old.remove(); if (on) { const sp = document.createElement('span'); sp.className = 'badge'; sp.textContent = 'محظور'; nm.append(' ', sp); } }
        return true;
      }
      return false;
    },
  };
  window.Community = Community;
})();
