/* GitFlash: نافذة إدارة مستودع GitHub من داخل التطبيق: اتصال، شجرة بالطيّ، رفع ملفات ومجلدات، إنشاء، نقل وتسمية، تعديل نص، حذف.
 * كل تعديل = commit واحد ذرّي (Git Data API) دون force-push. الرمز يُحفظ مشفّراً على الجهاز ولا يدخل النسخ الاحتياطية. */
(function () {
  const E = UI.esc, K = 'gfcfg', KC = 'gfcloud', DEF_CL = 'https://alaisai-cloud.bakil309275.workers.dev', API = 'https://api.github.com';
  const MAX_VIEW = 1024 * 1024, IMG = /\.(png|jpe?g|gif|webp|bmp|ico|svg)$/i;
  const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
  const okPath = (p) => !!p && p.length < 250 && !/^\/|\/$|\/\/|\\|[\u0000-\u001f]/.test(p) && !p.split('/').some((x) => x === '.' || x === '..' || x === '.git');
  const size = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
  const b64 = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(f); });
  const txt64 = (t) => { const u = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };

  const GitFlash = {
    st: { dest: 'gh', cl: null, stop: false, ctl: new Set(), cfg: null, tree: [], open: new Set(), q: '', busy: false, sel: new Set(), selMode: false },
    async loadCfg(key = K) { try { const k = await Sync.deviceKey(false), s = await Store.get(key); if (k && s) return JSON.parse(await Sec.open(k, s)); } catch (_) { /* لا شيء */ } return null; },
    async saveCfg(c, key = K) { const k = await Sync.deviceKey(true); if (!k) throw new Error('التخزين المشفّر غير متاح في هذا المتصفح'); await Store.set(key, await Sec.seal(k, JSON.stringify(c))); },

    /** لوحة تبويب الإدارة: وصف وزر فتح النافذة */
    panel(v) {
      v.innerHTML = `<div class="panel-card"><h3>⚡ GitFlash: رفع وإدارة المستودع</h3><p class="muted">نافذة واحدة لربط مستودع GitHub، واستعراض ملفاته بالطيّ، ورفع ملفات أو مجلد كامل بـ commit واحد، وإنشاء ونقل وتعديل وحذف، دون أي تطبيق إضافي.</p>
        <button class="btn btn-primary" data-gf="open" style="width:100%">⚡ فتح GitFlash</button></div>`;
      v.querySelector('[data-gf=open]').onclick = () => this.open();
    },


    // ---------- العيسائي كلاود (وجهة بديلة لـ GitHub) ----------
    cloud() { return this.st.dest === 'cloud'; },
    clBase() { return ((this.st.cl && this.st.cl.url) || '').replace(/\/+$/, ''); },
    /** طلب إلى API العيسائي كلاود: gzip للحمولة الكبيرة، مهلة، وإعادة محاولة عند 429/5xx/انقطاع، وإيقاف فوري */
    async clApi(path, o = {}) {
      const c = this.st.cl, url = this.clBase() + '/api' + path;
      const headers = { Authorization: 'Bearer ' + c.key }, plain = o.body ? JSON.stringify(o.body) : undefined;
      if (plain) headers['Content-Type'] = 'application/json';
      let payload = plain, gz = false;
      if (plain && plain.length > 16384 && this.st.gz !== false && typeof CompressionStream !== 'undefined') {
        try { payload = await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); headers['Content-Encoding'] = 'gzip'; gz = true; } catch (_) { payload = plain; }
      }
      let tries = 0; const max = o.resilient ? 6 : 1;
      for (;;) {
        if (this.st.stop) throw new Error('تم الإيقاف');
        const ctl = new AbortController(); this.st.ctl.add(ctl); let timed = false;
        const timer = setTimeout(() => { timed = true; try { ctl.abort(); } catch (_) { /* لا شيء */ } }, o.timeout || 60000);
        try {
          const send = (b, h) => fetch(url, { method: o.method || 'GET', headers: h, body: b, signal: ctl.signal });
          let res = await send(payload, headers);
          if (gz && !res.ok && [400, 411, 413, 415, 500].includes(res.status)) { const h2 = Object.assign({}, headers); delete h2['Content-Encoding']; const r2 = await send(plain, h2); if (r2.ok) this.st.gz = false; res = r2; }
          let d = null; try { d = await res.json(); } catch (_) { /* لا JSON */ }
          if (!res.ok) {
            if (o.resilient && [429, 500, 502, 503, 504].includes(res.status) && ++tries < max) { this.log('warn', '↻ الخادم مشغول (' + res.status + ') إعادة المحاولة ' + tries + '/' + (max - 1)); await new Promise((r) => setTimeout(r, res.status === 429 ? 4000 : 1500 * tries)); continue; }
            const e = new Error((d && (d.message || d.error)) || 'HTTP ' + res.status); e.status = res.status; throw e;
          }
          return d;
        } catch (e) {
          if (this.st.stop) throw new Error('تم الإيقاف');
          if (e && e.status) throw e;
          if (gz && e.name === 'TypeError' && !timed) { this.st.gz = false; gz = false; payload = plain; delete headers['Content-Encoding']; continue; }
          if (o.resilient && ++tries < max) { this.log('warn', timed ? '⏳ انتهت المهلة، إعادة المحاولة…' : '📡 انقطع الاتصال، إعادة المحاولة…'); await new Promise((r) => setTimeout(r, 2500)); continue; }
          throw new Error(timed ? 'انتهت مهلة الاتصال' : e.message || 'تعذّر الاتصال بالعيسائي كلاود');
        } finally { clearTimeout(timer); this.st.ctl.delete(ctl); }
      }
    },
    async connectCloud(c) {
      if (!/^https:\/\/[\w.-]+(:\d+)?$/.test(c.url.replace(/\/+$/, '')) || !/^alc_[\w-]{16,}$/.test(c.key)) throw new Error('تحقق من رابط العيسائي كلاود والمفتاح (alc_…)');
      c.url = c.url.replace(/\/+$/, ''); this.st.cl = c; this.st.stop = false;
      const me = await this.clApi('/auth/me');
      const pl = await this.clApi('/projects?limit=100'), list = (pl && pl.projects) || [];
      this.st.projects = list; this.drawProjects();
      await this.saveCfg(c, KC);
      this.set('✅ متصل بالعيسائي كلاود' + (me && me.user && me.user.email ? ': ' + me.user.email : '')); this.log('ok', 'تم الاتصال بالعيسائي كلاود (' + list.length + ' مشروع)');
      await this.loadTree();
    },
    /** يعيد مشروع الوجهة (بالاسم أو المعرّف النصي)، وينشئه عند الحاجة */
    async clProject(create) {
      const c = this.st.cl, name = (this.el.querySelector('[name=proj]').value || c.name || '').trim(); if (!name) throw new Error('اكتب اسم المشروع');
      c.name = name; const low = name.toLowerCase();
      let p = (this.st.projects || []).find((x) => x.name.toLowerCase() === low || x.slug === low);
      if (!p && create) { const r = await this.clApi('/projects', { method: 'POST', body: { name, deployType: 'static' } }); p = r && r.project; if (!p) throw new Error('تعذّر إنشاء المشروع'); (this.st.projects = this.st.projects || []).push(p); this.log('ok', '🆕 أُنشئ المشروع «' + name + '»'); this.drawProjects(); }
      return p || null;
    },
    /** قائمة المشاريع المرئية مع بحث؛ النقر على مشروع يختاره ويحمّل ملفاته */
    drawProjects() {
      const sec = this.el.querySelector('.gf-pj'); if (!sec) return; sec.hidden = !this.cloud() || !this.st.cl;
      const box = sec.querySelector('.gf-pl'), qv = sec.querySelector('.gf-pq').value.trim().toLowerCase(), cur = (this.el.querySelector('[name=proj]').value || '').trim().toLowerCase();
      const list = (this.st.projects || []).filter((x) => !qv || (x.name + ' ' + (x.slug || '')).toLowerCase().includes(qv));
      box.innerHTML = list.length ? list.map((x) => `<button type="button" class="gf-pi${x.name.toLowerCase() === cur ? ' on' : ''}" data-pid="${E(String(x.id))}" role="option"><b>${E(x.name)}</b><span class="muted sm" dir="ltr">${E(x.slug || '')}${x.status ? ' • ' + E(x.status) : ''}</span></button>`).join('')
        : '<p class="muted sm">' + ((this.st.projects || []).length ? 'لا مشاريع مطابقة للبحث.' : 'لا مشاريع بعد. اكتب اسماً واضغط «➕ إنشاء» أو ارفع ملفات لإنشاء مشروع.') + '</p>';
    },
    async pickProject(id) {
      const p = (this.st.projects || []).find((x) => String(x.id) === String(id)); if (!p) return;
      this.el.querySelector('[name=proj]').value = p.name; this.st.cl.name = p.name; this.drawProjects();
      try { await this.saveCfg(this.st.cl, KC); } catch (_) { /* لا شيء */ }
      this.set('📂 المشروع: ' + p.name); await this.loadTree();
    },
    async createProject() {
      if (!this.st.cl) return UI.toast('اتصل بالعيسائي كلاود أولاً', 'warn');
      const cur = (this.el.querySelector('[name=proj]').value || '').trim();
      const n = (await UI.prompt('إنشاء مشروع جديد', { label: 'اسم المشروع', value: cur, okText: 'إنشاء' }) || '').trim(); if (!n) return;
      if (n.length > 80) return UI.toast('الاسم طويل جداً', 'warn');
      this.el.querySelector('[name=proj]').value = n; this.el.querySelector('.gf-pq').value = '';
      try {
        const had = (this.st.projects || []).length, p = await this.clProject(true); this.drawProjects();
        if (p && (this.st.projects || []).length === had) this.log('info', 'المشروع «' + p.name + '» موجود مسبقاً، تم اختياره.');
        await this.pickProject(p.id);
      } catch (e) { this.log('err', '❌ ' + e.message); UI.toast(e.message, 'error'); }
    },
    async cloudTree() {
      if (!(this.el.querySelector('[name=proj]').value || '').trim()) { this.st.tree = []; return null; }
      const p = await this.clProject(false); if (!p) { this.st.tree = []; return null; }
      const m = await this.clApi('/projects/' + p.id + '/manifest');
      this.st.tree = ((m && m.files) || []).map((x) => ({ path: x.path, sha: x.sha, type: 'blob' })); this.st.truncated = false; return p;
    },
    /** رفع ملف بملف بالتوازي + حذف + نشر اختياري + فحص وإصلاح. entries: {path, file|content} للرفع، {path, sha:null} للحذف */
    async cloudCommit(entries, message, prog) {
      this.st.cl.publish = !!this.el.querySelector('[name=pub]').checked;
      const p = await this.clProject(true), ups = entries.filter((e) => e.file || e.content != null), dels = entries.filter((e) => e.sha === null);
      const conc = Math.max(1, Math.min(30, +this.el.querySelector('[name=conc]').value || 8)), q = ups.slice(), skipped = []; let done = 0, saved = 0;
      this.st.stop = false;
      const send = async (e) => {
        const content = e.file ? (e.file.size ? await b64(e.file) : '') : e.content, size = e.file ? e.file.size : content.length * 0.75;
        try { const r = await this.clApi('/projects/' + p.id + '/upload-folder', { method: 'POST', body: { files: [{ path: e.path, content }] }, resilient: true, timeout: Math.max(60000, Math.min(180000, Math.round(size / 15000) * 1000)) }); saved += (r && r.count) || 0; (r && r.skipped || []).forEach((x) => skipped.push(x)); }
        catch (err) { if (this.st.stop) throw err; skipped.push({ path: e.path, reason: err.message }); }
        if (prog) prog(++done, ups.length);
      };
      await Promise.all(Array.from({ length: Math.min(conc, q.length) }, async () => { for (let e; !this.st.stop && (e = q.shift());) await send(e); }));
      if (this.st.stop) throw new Error('تم الإيقاف');
      if (skipped.length) { this.log('warn', '⚠ تعذّر رفع ' + skipped.length + ' ملف:'); skipped.slice(0, 15).forEach((x) => this.log('warn', '  ' + x.path + ' — ' + x.reason)); }
      let deleted = 0;
      for (let i = 0; i < dels.length; i += 200) { const paths = dels.slice(i, i + 200).map((d) => d.path); await this.clApi('/projects/' + p.id + '/delete-many', { method: 'POST', body: { paths }, resilient: true }); deleted += paths.length; }
      if (dels.length) this.log('ok', '🗑 حُذف ' + deleted + ' ملف');
      if ((saved || deleted) && this.st.cl.publish) {
        this.log('info', '🚀 نشر الموقع…');
        try {
          const pub = await this.clApi('/projects/' + p.id + '/publish', { method: 'POST', body: {}, resilient: true });
          let so = this.clBase(); try { const o = await (await fetch(so + '/api/site-origin')).json(); if (o && o.origin) so = o.origin; } catch (_) { /* الأصل الافتراضي */ }
          this.log('ok', '🌐 ' + so + (pub.url || '/sites/' + p.slug + '/'));
          await this.cloudCheck(p, ups);
        } catch (e) { this.log('err', '❌ فشل النشر: ' + e.message); }
      }
      return saved > 0 || deleted > 0 || !skipped.length;
    },
    /** فحص الموقع المنشور: ملفات مرجعية ناقصة تُصلَح تلقائياً من الملفات المرفوعة الآن إن وُجدت */
    async cloudCheck(p, ups) {
      let ck = await this.clApi('/projects/' + p.id + '/check'); const miss = (ck && ck.missing) || [];
      if (!miss.length) return this.log('ok', '✅ الفحص: كل الملفات المرجعية موجودة');
      this.log('warn', '⚠ ملفات ناقصة (' + miss.length + '): ' + miss.slice(0, 8).map((m) => m.path + (m.from ? ' ← ' + m.from : '')).join(' • '));
      const by = new Map(ups.map((u) => [u.path, u])), fix = miss.filter((m) => by.has(m.path));
      if (!fix.length) return;
      for (const m of fix) { const e = by.get(m.path); await this.clApi('/projects/' + p.id + '/upload-folder', { method: 'POST', body: { files: [{ path: m.path, content: e.file ? (e.file.size ? await b64(e.file) : '') : e.content }] }, resilient: true }); }
      await this.clApi('/projects/' + p.id + '/publish', { method: 'POST', body: {}, resilient: true }); this.log('ok', '🔧 أُصلح ' + fix.length + ' ملف وأُعيد النشر');
    },
    async cloudZip() {
      try {
        const p = await this.clProject(false); if (!p) return UI.toast('المشروع غير موجود', 'warn');
        const r = await this.clApi('/projects/' + p.id + '/download-link', { method: 'POST', body: {} }); if (!r || !r.files) return UI.toast('المشروع فارغ', 'warn');
        const a = document.createElement('a'); a.href = this.clBase() + '/api/download/' + r.token; a.download = r.name || 'project.zip'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); this.log('info', '⬇ تنزيل ' + (r.name || '') + ' (' + r.files + ' ملف)');
      } catch (e) { this.log('err', '❌ ' + e.message); }
    },
    setDest(d) {
      this.st.dest = d; this.st.tree = []; this.st.sel.clear(); this.st.selMode = false; this.el.classList.toggle('gf-cloud', d === 'cloud');
      const f = this.el.querySelector('form.gf-conn'); f.querySelector('.gf-gh').hidden = d === 'cloud'; f.querySelector('.gf-cl').hidden = d !== 'cloud';
      this.el.querySelector('.gf-ttl').textContent = d === 'cloud' ? '📂 ملفات المشروع في العيسائي كلاود' : '📂 ملفات المستودع';
      this.set('غير متصل. المفتاح يُحفظ مشفّراً على جهازك فقط.'); this.el.querySelector('.gf-tree').textContent = ''; this.drawTree();
      this.st.cfg = null; if (d !== 'cloud') this.st.cl = null;
      this.el.querySelector('[data-g=mk]').textContent = d === 'cloud' ? '➕ إنشاء مشروع' : '➕ إنشاء مستودع'; this.drawProjects();
    },

    // ---------- الاتصال بـ GitHub ----------
    async api(path, o = {}) {
      const c = this.st.cfg, url = API + path; let tries = 0;
      for (;;) {
        let res;
        try { res = await fetch(url, { method: o.method || 'GET', headers: Object.assign({ Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json' }, o.body ? { 'Content-Type': 'application/json' } : {}), body: o.body ? JSON.stringify(o.body) : undefined }); }
        catch (_) { if (++tries > 5) throw new Error('تعذّر الاتصال بالإنترنت'); this.log('warn', 'انقطع الاتصال، إعادة المحاولة ' + tries + '/5…'); await new Promise((r) => setTimeout(r, 2500)); continue; }
        if (res.status >= 500 && ++tries <= 3) { await new Promise((r) => setTimeout(r, 2000)); continue; }
        if (!res.ok) { const e = new Error(res.status + ': ' + ((await res.text()).slice(0, 160))); e.status = res.status; throw e; }
        return res.status === 204 ? null : res.json();
      }
    },
    log(type, msg) { const l = this.el && this.el.querySelector('.gf-log'); if (!l) return; const d = document.createElement('div'); d.className = type; d.textContent = new Date().toLocaleTimeString('en-GB') + '  ' + msg; l.appendChild(d); l.scrollTop = l.scrollHeight; },
    repo() { const c = this.st.cfg; return `/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`; },
    set(txt, bad) { const s = this.el.querySelector('.gf-status'); s.textContent = txt; s.className = 'gf-status' + (bad ? ' bad' : ''); },
    stopBtn(on) { const b = this.el && this.el.querySelector('[data-g=stop]'); if (b) b.hidden = !on || !this.cloud(); },
    bar(p) { const b = this.el.querySelector('.gf-bar i'); b.style.width = p + '%'; },

    async connect(c) {
      if (!/^[\w.-]{1,100}$/.test(c.owner) || !/^[\w.-]{1,100}$/.test(c.repo) || !/^[\w./-]{1,100}$/.test(c.branch) || !/^[\w-]{20,255}$/.test(c.token)) throw new Error('تحقق من اسم المالك والمستودع والفرع والرمز');
      this.st.cfg = c; await this.api(this.repo());
      await this.saveCfg(c); this.set('✅ متصل: ' + c.owner + '/' + c.repo + ' (' + c.branch + ')'); this.log('ok', 'تم الاتصال');
      await this.loadTree();
    },
    async head() {
      try { const r = await this.api(`${this.repo()}/git/ref/heads/${enc(this.st.cfg.branch)}`), c = await this.api(`${this.repo()}/git/commits/${r.object.sha}`); return { sha: r.object.sha, tree: c.tree.sha }; }
      catch (e) { if (e.status === 404 || e.status === 409) return null; throw e; }
    },
    async loadTree() {
      const box = this.el.querySelector('.gf-tree'); box.textContent = 'جاري التحميل…';
      try {
        if (this.cloud()) { const p = await this.cloudTree(); if (!p) { this.st.tree = []; this.drawTree(); box.innerHTML = '<p class="muted">' + ((this.el.querySelector('[name=proj]').value || '').trim() ? 'المشروع غير موجود بعد، سيُنشأ عند أول رفع أو بزر «➕ إنشاء».' : 'اختر مشروعاً من القائمة أعلاه أو أنشئ مشروعاً جديداً.') + '</p>'; return; } this.drawTree(); this.drawProjects(); return; }
        const h = await this.head(); if (!h) { this.st.tree = []; box.textContent = 'المستودع أو الفرع فارغ. ارفع أول ملفاتك.'; return; }
        const t = await this.api(`${this.repo()}/git/trees/${h.tree}?recursive=1`);
        this.st.tree = (t.tree || []).filter((x) => x.type === 'blob'); this.st.truncated = !!t.truncated; if (t.truncated) this.log('warn', 'المستودع كبير: عُرض جزء من الشجرة');
        this.drawTree();
      } catch (e) { box.textContent = '❌ ' + e.message; }
    },

    /** يقارن ملفات المستودع بقائمة الإصدار المنشورة (release-manifest.json: مسار ← SHA لكل ملف) ويُبلّغ بالناقص والمختلف والزائد */
    async verify() {
      if (!this.st.tree.length) return UI.toast('اتصل بالمستودع وحمّل الشجرة أولاً', 'warn');
      let m; try { const r = await fetch('release-manifest.json?' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; m = await r.json(); } catch (_) { return UI.toast('تعذّر قراءة release-manifest.json من الموقع', 'error'); }
      const have = new Map(this.st.tree.map((x) => [x.path, x.sha])), miss = [], diff = [], extra = [];
      for (const [pth, sha] of Object.entries(m.files)) { if (!have.has(pth)) miss.push(pth); else if (have.get(pth) !== sha) diff.push(pth); }
      for (const pth of have.keys()) if (!(pth in m.files) && pth !== 'release-manifest.json') extra.push(pth);
      const L = (t, a) => (a.length ? '\n' + t + ' (' + a.length + '):\n' + a.slice(0, 25).join('\n') + (a.length > 25 ? '\n…' : '') : '');
      const ok = !miss.length && !diff.length;
      this.log(ok ? 'ok' : 'warn', 'مطابقة الإصدار ' + m.version + ': ناقص ' + miss.length + ' • مختلف ' + diff.length + ' • زائد ' + extra.length);
      await UI.dialog({ title: ok ? '✅ المستودع مطابق للإصدار ' + m.version : '⚠️ فروق عن الإصدار ' + m.version, message: (ok ? 'كل ملفات الإصدار موجودة بمحتواها نفسه.' : 'ملفات ناقصة أو مختلفة عن الإصدار المنشور. ارفعها من الحزمة.') + L('ناقص', miss) + L('مختلف', diff) + L('زائد (ليس من الإصدار، قد يكون ملفاتك الخاصة)', extra), okText: 'حسناً', hideCancel: true });
    },

    /** commit واحد لعدة تغييرات. entries: [{path, sha|null, content?(base64)}]. يعيد false إن لم يتغير شيء */
    async commit(entries, message, prog) {
      if (this.cloud()) return this.cloudCommit(entries, message, prog);
      const base = this.repo(), br = this.st.cfg.branch;
      const blobs = entries.filter((e) => e.content != null); let done = 0;
      const q = blobs.slice(); const conc = Math.max(1, Math.min(30, +this.el.querySelector('[name=conc]').value || 10));
      await Promise.all(Array.from({ length: Math.min(conc, q.length) }, async () => {
        for (let e; (e = q.shift());) { const r = await this.api(base + '/git/blobs', { method: 'POST', body: { content: e.content, encoding: 'base64' } }); e.sha = r.sha; delete e.content; if (prog) prog(++done, blobs.length); }
      }));
      for (let attempt = 0; attempt < 3; attempt++) {
        const h = await this.head();
        const list = entries.map((e) => ({ path: e.path, mode: '100644', type: 'blob', sha: e.sha }));
        const body = { tree: list }; if (h) body.base_tree = h.tree;
        let tree;
        try { tree = await this.api(base + '/git/trees', { method: 'POST', body }); }
        catch (e) {
          if (e.status === 404 && list.some((x) => x.path.startsWith('.github/'))) { this.log('warn', 'رُفض مجلد .github (الرمز بلا صلاحية workflow)، يُكمَل بدونه'); body.tree = list.filter((x) => !x.path.startsWith('.github/')); if (!body.tree.length) throw new Error('كل الملفات داخل .github ولا تُرفع بهذا الرمز'); tree = await this.api(base + '/git/trees', { method: 'POST', body }); }
          else throw e;
        }
        if (h && tree.sha === h.tree) return false;
        const cm = await this.api(base + '/git/commits', { method: 'POST', body: { message, tree: tree.sha, parents: h ? [h.sha] : [] } });
        try { await this.api(`${base}/git/refs${h ? '/heads/' + enc(br) : ''}`, h ? { method: 'PATCH', body: { sha: cm.sha, force: false } } : { method: 'POST', body: { ref: 'refs/heads/' + br, sha: cm.sha } }); return true; }
        catch (e) { if (e.status !== 422 || attempt === 2) throw e; this.log('warn', 'تغيّر الفرع أثناء العمل، إعادة المحاولة…'); }
      }
    },
    async run(label, fn) {
      if (this.st.busy) return UI.toast('انتظر انتهاء العملية الجارية', 'warn');
      this.st.busy = true; this.el.classList.add('busy'); this.stopBtn(1);
      try { this.log('info', label + '…'); const r = await fn(); this.log('ok', r === false ? 'لا تغيير: الملفات مطابقة لما في المستودع' : '✅ تم'); this.bar(100); await this.loadTree(); }
      catch (e) { this.log('err', '❌ ' + e.message); }
      finally { this.st.busy = false; this.el.classList.remove('busy'); this.stopBtn(0); setTimeout(() => this.bar(0), 2500); }
    },

    // ---------- العمليات ----------
    /** بصمة git الحقيقية للملف: SHA-1 لـ «blob <الحجم>\0<المحتوى>» لمطابقتها حرفياً مع شجرة المستودع */
    async gitSha(file) {
      const head = new TextEncoder().encode('blob ' + file.size + '\0'), body = new Uint8Array(await file.arrayBuffer()), all = new Uint8Array(head.length + body.length);
      all.set(head); all.set(body, head.length); return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map((b) => b.toString(16).padStart(2, '0')).join('');
    },
    /** يقارن ملفات المجلد المحدد بالمستودع: جديد / مختلف (بالحجم ثم البصمة) / مطابق / زائد في المستودع (تحت مسار الجذر) */
    async compare(files, root) {
      if (!this.st.tree.length) await this.loadTree();
      const have = new Map(this.st.tree.map((x) => [x.path, x])), pre = root ? root + '/' : '', nw = [], ch = [], same = [], seen = new Set(); let i = 0;
      for (const f of files) {
        const path = pre + f.path, r = have.get(path); seen.add(path); const it = { path, file: f.file };
        if (!r) nw.push(it); else if (r.size !== undefined && r.size !== f.file.size) ch.push(it);
        else if (f.file.size > 80 * 1048576) ch.push(it);                             // أكبر من أن نحسب بصمته في الذاكرة: نعدّه مختلفاً
        else ((await this.gitSha(f.file)) === r.sha ? same : ch).push(it);
        if (++i % 5 === 0 || i === files.length) { this.set('🔍 مطابقة البصمات ' + i + '/' + files.length + '…'); this.bar(Math.round(i / files.length * 40)); }
      }
      const extra = this.st.tree.filter((x) => (!pre || x.path.startsWith(pre)) && !seen.has(x.path));
      return { nw, ch, same, extra, partial: !!this.st.truncated };
    },
    /** نافذة الاختيار: الجديد والمختلف فقط (موصى به) أو الكل، مع خيار حذف الزائد ليتطابق المستودع مع المجلد تماماً */
    pickSync(c) {
      return new Promise((resolve) => {
        const ov = document.createElement('div'); ov.className = 'dialog-overlay'; ov.style.zIndex = 1400; const L = (t, a) => (a.length ? `<details><summary>${t} (${a.length})</summary><ul class="gf-cl" dir="ltr">${a.slice(0, 30).map((x) => '<li>' + E(x.path) + '</li>').join('')}${a.length > 30 ? '<li>…</li>' : ''}</ul></details>` : '');
        const diff = c.nw.length + c.ch.length, all = diff + c.same.length;
        ov.innerHTML = `<form class="dialog gf-sync" role="dialog" aria-modal="true" aria-label="مطابقة المجلد مع المستودع" style="max-height:90vh;overflow:auto"><h3>🔍 مطابقة المجلد مع المستودع</h3>
<p>🆕 جديد <b>${c.nw.length}</b> • ✏️ مختلف <b>${c.ch.length}</b> • ✅ مطابق <b>${c.same.length}</b> • ➖ زائد في المستودع <b>${c.extra.length}</b></p>${c.partial ? '<p class="muted sm">⚠️ المستودع كبير وشجرته مبتورة؛ قد تكون المقارنة ناقصة.</p>' : ''}
<label class="gf-opt"><input type="radio" name="m" value="diff" ${diff ? 'checked' : 'disabled'}> ⬆ رفع <b>الجديد والمختلف فقط</b> (${diff} ملف) — أسرع ويوفّر البيانات${diff ? ' (موصى به)' : ' — لا فروق'}</label>
<label class="gf-opt"><input type="radio" name="m" value="all" ${diff ? '' : 'checked'}> ⬆ رفع <b>الكل</b> (${all} ملف)</label>
${c.extra.length ? `<label class="gf-opt"><input type="checkbox" name="del"> 🗑 احذف <b>الزائد</b> (${c.extra.length} ملف في المستودع ليس في المجلد) ليطابق المستودع المجلد تماماً</label>` : ''}
${L('🆕 الجديد', c.nw)}${L('✏️ المختلف', c.ch)}${L('➖ الزائد في المستودع', c.extra)}
<div class="dialog-actions"><button type="submit" class="btn btn-success">متابعة</button><span class="grow"></span><button type="button" class="btn" data-x>إلغاء</button></div></form>`;
        document.getElementById('dialog-root').appendChild(ov); const f = ov.querySelector('form');
        const done = (v) => { ov.remove(); resolve(v); };
        f.addEventListener('submit', (e) => { e.preventDefault(); done({ mode: f.m.value, del: !!(f.del && f.del.checked) }); });
        ov.addEventListener('click', (e) => { if (e.target === ov || e.target.hasAttribute('data-x')) done(null); });
        ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } });
        f.querySelector('button[type=submit]').focus();
      });
    },
    async upload(files) {
      const root = this.el.querySelector('[name=root]').value.trim().replace(/^\/+|\/+$/g, ''), msg = this.el.querySelector('[name=msg]').value.trim() || 'رفع عبر العيسائي برو';
      const bad = files.find((f) => !okPath(f.path)); if (bad) return UI.toast('مسار غير صالح: ' + bad.path, 'error');
      if (root && !okPath(root)) return UI.toast('مسار الجذر غير صالح', 'error');
      if (this.st.busy) return UI.toast('انتظر انتهاء العملية الجارية', 'warn');
      let c, pick; this.st.busy = true; this.el.classList.add('busy'); this.stopBtn(1);
      try { this.log('info', 'مقارنة ' + files.length + ' ملف بالمستودع…'); c = await this.compare(files, root); this.log('ok', 'جديد ' + c.nw.length + ' • مختلف ' + c.ch.length + ' • مطابق ' + c.same.length + ' • زائد ' + c.extra.length); }
      catch (e) { this.log('err', '❌ ' + e.message); this.st.busy = false; this.el.classList.remove('busy'); this.stopBtn(0); return; }
      this.st.busy = false; this.el.classList.remove('busy'); this.stopBtn(0); this.bar(0);
      pick = await this.pickSync(c); if (!pick) return this.set('أُلغي الرفع');
      const up = pick.mode === 'all' ? c.nw.concat(c.ch, c.same) : c.nw.concat(c.ch), del = pick.del ? c.extra : [];
      if (!up.length && !del.length) return UI.toast('لا شيء ليُرفع: المستودع مطابق للمجلد', 'success');
      const total = up.reduce((t, f) => t + f.file.size, 0), m2 = msg + (pick.mode === 'diff' ? ' (' + c.nw.length + ' جديد، ' + c.ch.length + ' معدّل' + (del.length ? '، ' + del.length + ' محذوف' : '') + ')' : '');
      await this.run('رفع ' + up.length + ' ملف (' + size(total) + ')' + (del.length ? ' وحذف ' + del.length + ' زائد' : ''), async () => {
        const entries = []; for (const f of up) entries.push(this.cloud() ? { path: f.path, file: f.file } : { path: f.path, content: await b64(f.file) }); for (const d of del) entries.push({ path: d.path, sha: null });
        return this.commit(entries, m2, (d, n) => { this.bar(Math.round(d / n * 80)); if (d % 5 === 0 || d === n) this.log('info', d + '/' + n); });
      });
    },
    async create(base, isDir) {
      const name = await UI.prompt(isDir ? 'اسم المجلد الجديد' : 'اسم الملف الجديد', { label: 'داخل «' + (base || 'الجذر') + '»', okText: 'إنشاء' }); if (!name) return;
      const p = (base ? base + '/' : '') + name.trim().replace(/^\/+|\/+$/g, '') + (isDir ? '/.gitkeep' : '');
      if (!okPath(p)) return UI.toast('اسم غير صالح', 'error'); if (this.st.tree.some((x) => x.path === p)) return UI.toast('موجود مسبقاً', 'warn');
      await this.run('إنشاء ' + p, () => this.commit([{ path: p, content: '' }], 'إنشاء ' + p));
    },
    async rename(path, isDir) {
      const np = (await UI.prompt('المسار الجديد', { value: path, label: 'من: ' + path, okText: 'نقل' }) || '').trim(); if (!np || np === path) return;
      if (!okPath(np)) return UI.toast('مسار غير صالح', 'error');
      const mv = this.st.tree.filter((x) => (isDir ? x.path.startsWith(path + '/') : x.path === path)); if (!mv.length) return;
      const out = mv.map((x) => ({ path: isDir ? np + x.path.slice(path.length) : np, sha: x.sha }));
      if (out.some((o) => this.st.tree.some((x) => x.path === o.path && !mv.includes(x)))) return UI.toast('الوجهة موجودة فعلاً', 'error');
      await this.run('نقل ' + path + ' ← ' + np, () => this.commit(out.concat(mv.map((x) => ({ path: x.path, sha: null }))), 'نقل ' + path + ' إلى ' + np));
    },
    async remove(path, isDir) {
      const del = this.st.tree.filter((x) => (isDir ? x.path.startsWith(path + '/') : x.path === path)); if (!del.length) return;
      if (!(await UI.confirm('حذف «' + path + '»' + (isDir ? ' (' + del.length + ' ملف)' : '') + ' من المستودع؟', { okText: 'حذف' }))) return;
      await this.run('حذف ' + path, () => this.commit(del.map((x) => ({ path: x.path, sha: null })), 'حذف ' + path));
    },
    async view(path) {
      const f = this.st.tree.find((x) => x.path === path); if (!f) return;
      try {
        const r = await this.api(`${this.repo()}/git/blobs/${f.sha}`), bin = Uint8Array.from(atob(r.content.replace(/\s/g, '')), (c) => c.charCodeAt(0));
        const ov = document.createElement('div'); ov.className = 'dialog-overlay'; ov.style.zIndex = 1300;
        let body;
        if (IMG.test(path)) { const u = URL.createObjectURL(new Blob([bin], { type: path.endsWith('.svg') ? 'image/svg+xml' : 'image/' + path.split('.').pop().toLowerCase().replace('jpg', 'jpeg') })); body = `<img class="gf-img" src="${u}" alt="">`; setTimeout(() => URL.revokeObjectURL(u), 60000); }
        else {
          let text = null; if (bin.length <= MAX_VIEW) { try { text = new TextDecoder('utf-8', { fatal: true }).decode(bin); } catch (_) { /* ثنائي */ } }
          body = text == null ? `<p class="muted">الملف ثنائي أو كبير (${size(bin.length)}) ولا يُعرض هنا.</p>` : `<textarea class="gf-edit" spellcheck="false" dir="ltr"></textarea>`;
          ov.dataset.text = text == null ? '' : '1'; ov._text = text;
        }
        ov.innerHTML = `<div class="dialog gf-view" role="dialog" aria-modal="true" aria-label="${E(path)}"><h3 dir="ltr">${E(path)}</h3>${body}<div class="dialog-actions">${ov.dataset.text ? '<button class="btn btn-success" data-v="save">💾 حفظ التعديل</button>' : ''}<span class="grow"></span><button class="btn" data-v="x">إغلاق</button></div></div>`;
        document.getElementById('dialog-root').appendChild(ov);
        const ta = ov.querySelector('textarea'); if (ta) ta.value = ov._text;
        ov.addEventListener('click', async (e) => {
          if (e.target === ov || e.target.dataset.v === 'x') return ov.remove();
          if (e.target.dataset.v === 'save') { const t = ta.value; ov.remove(); await this.run('حفظ ' + path, () => this.commit([{ path, content: txt64(t) }], 'تعديل ' + path)); }
        });
      } catch (e) { this.log('err', '❌ ' + e.message); }
    },
    async createRepo() {
      const n = await UI.prompt('إنشاء مستودع جديد', { label: 'اسم المستودع', okText: 'إنشاء' }); if (!n || !n.trim()) return;
      const f = this.el.querySelector('form.gf-conn'), c = { owner: f.owner.value.trim(), repo: n.trim(), branch: f.branch.value.trim() || 'main', token: f.token.value.trim() };
      try {
        this.st.cfg = c; const r = await this.api('/user/repos', { method: 'POST', body: { name: c.repo, private: true, auto_init: true } });
        c.owner = r.owner.login; f.owner.value = c.owner; f.repo.value = c.repo; await this.connect(c);
      } catch (e) { this.log('err', '❌ ' + e.message); }
    },

    // ---------- الواجهة ----------
    drawTree() {
      const box = this.el.querySelector('.gf-tree'), q = this.st.q.trim().toLowerCase();
      const root = {}; this.st.tree.forEach((f) => { if (q && !f.path.toLowerCase().includes(q)) return; let n = root; const ps = f.path.split('/'); ps.forEach((p, i) => { n.c = n.c || {}; n = n.c[p] = n.c[p] || { name: p, path: ps.slice(0, i + 1).join('/'), file: i === ps.length - 1 ? f : null }; }); });
      const rows = [], walk = (nodes, d) => Object.values(nodes || {}).sort((a, b) => (!!a.file - !!b.file) || a.name.localeCompare(b.name)).forEach((n) => {
        const dir = !n.file, op = q || this.st.open.has(n.path);
        rows.push(`<div class="gf-row${this.st.sel.has(n.path) ? ' sel' : ''}" style="--lv:${d}" data-p="${E(n.path)}" data-d="${dir ? 1 : 0}" role="treeitem" aria-selected="${this.st.sel.has(n.path)}">${this.st.selMode ? `<span class="gf-ck" aria-hidden="true">${this.st.sel.has(n.path) ? '☑' : '☐'}</span>` : ''}${dir ? `<button type="button" class="gf-tg${op ? ' o' : ''}" data-g="tg" aria-label="${op ? 'طيّ' : 'فتح'} ${E(n.name)}">◂</button><span class="gf-i">📁</span>` : '<span class="gf-tg0"></span><span class="gf-i">📄</span>'}<span class="gf-n" dir="ltr">${E(n.name)}</span>
          <span class="gf-a">${dir ? `<button type="button" data-g="new" aria-label="إنشاء داخل ${E(n.name)}">＋</button>` : '<button type="button" data-g="view" aria-label="عرض">👁</button>'}<button type="button" data-g="ren" aria-label="نقل أو تسمية">✏️</button><button type="button" data-g="del" aria-label="حذف">🗑</button></span></div>`);
        if (dir && op) walk(n.c, d + 1);
      });
      walk(root.c, 0); box.innerHTML = rows.join('') || '<p class="muted">لا ملفات' + (q ? ' مطابقة' : '') + '.</p>'; this.drawSel();
    },
    /** شريط التحديد المتعدد: يظهر بعد ضغطة مطوّلة على أي ملف أو مجلد */
    drawSel() {
      const b = this.el.querySelector('.gf-selbar'); if (!b) return; const n = this.st.sel.size; b.hidden = !this.st.selMode;
      b.querySelector('[data-g=selinfo]').textContent = 'محدد: ' + n; b.querySelector('[data-g=seldel]').disabled = !n;
    },
    selOff() { this.st.selMode = false; this.st.sel.clear(); this.drawTree(); },
    selToggle(p) { this.st.sel.has(p) ? this.st.sel.delete(p) : this.st.sel.add(p); if (!this.st.sel.size) this.st.selMode = false; this.drawTree(); },
    /** حذف كل المحدد (ملفات ومجلدات) في commit واحد */
    async removeMany() {
      const paths = [...this.st.sel], seen = new Set(), del = [];
      this.st.tree.forEach((x) => { if (!seen.has(x.path) && paths.some((p) => x.path === p || x.path.startsWith(p + '/'))) { seen.add(x.path); del.push({ path: x.path, sha: null }); } });
      if (!del.length) return this.selOff();
      if (!(await UI.confirm('حذف ' + paths.length + ' عنصر محدد (' + del.length + ' ملف) من المستودع في commit واحد؟', { okText: 'حذف المحدد' }))) return;
      this.st.selMode = false; this.st.sel.clear();
      await this.run('حذف ' + paths.length + ' عنصر', () => this.commit(del, 'حذف ' + paths.length + ' عنصر عبر العيسائي برو'));
    },
    async pushProject(zipUrl) {
      if (this.st.busy) return UI.toast('انتظر انتهاء العملية الجارية', 'warn');
      this.log('info', 'جاري جلب حزمة المشروع المحدّثة من الخادم…');
      try {
        if (!window.Unzip) await UI.loadScript('src/unzip.js');
        const res = await fetch(zipUrl, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const blob = await res.blob();
        const files = await Unzip.read(blob, (k, n) => { if (k % 25 === 0 || k === n) this.set('📂 فك الحزمة ' + k + '/' + n + '…'); });
        await this.upload(files);
      } catch (e) {
        this.log('err', '❌ ' + (e && e.message ? e.message : 'تعذّر جلب حزمة المشروع'));
      }
    },
    async open() {
      const cfg = (await this.loadCfg()) || {}, ccf = (await this.loadCfg(KC)) || {}, sc = (window.Sync && Sync.cfg) || {};
      const zipMeta = document.querySelector('meta[name="alaisai-project-zip"]');
      const zipUrl = zipMeta ? zipMeta.content : '';
      const ov = document.createElement('div'); ov.className = 'dialog-overlay'; this.el = ov; this.st.cfg = null; this.st.cl = null; this.st.dest = 'gh'; this.st.stop = false; this.st.projects = []; this.st.tree = []; this.st.q = '';
      ov.innerHTML = `<div class="dialog gf-dlg" role="dialog" aria-modal="true" aria-label="GitFlash"><h3>⚡ GitFlash</h3>
        <form class="gf-conn" autocomplete="off"><label>الوجهة<select name="dest" class="gf-dest"><option value="gh">GitHub</option><option value="cloud">☁ العيسائي كلاود</option></select></label>
        <div class="gf-gh"><div class="gf-g"><label>المالك<input name="owner" dir="ltr" value="${E(cfg.owner || sc.owner || 'bakil309275-cell')}" placeholder="username"></label><label>المستودع<input name="repo" dir="ltr" value="${E(cfg.repo || sc.repo || 'Alaisai_OS_Pro')}" placeholder="repo-name"></label>
          <label>الفرع<input name="branch" dir="ltr" value="${E(cfg.branch || sc.branch || 'main')}"></label><label>الرمز (Token)<input name="token" type="password" dir="ltr" value="${E(cfg.token || '')}" placeholder="github_pat_…"></label></div></div>
        <div class="gf-cl" hidden><div class="gf-g"><label>رابط العيسائي كلاود<input name="curl" dir="ltr" value="${E(ccf.url || DEF_CL)}"></label><label>مفتاح الدفع (alc_…)<input name="ckey" type="password" dir="ltr" value="${E(ccf.key || '')}" placeholder="alc_…"></label><label>اسم المشروع<input name="proj" dir="ltr" value="${E(ccf.name || '')}" placeholder="my-site"></label><label class="gf-chk"><input type="checkbox" name="pub" ${ccf.publish === false ? '' : 'checked'}> 🚀 انشر الموقع بعد الرفع</label></div></div>
          <div class="gf-btns"><button class="btn btn-primary" type="submit">🔗 اتصال</button><button class="btn" type="button" data-g="mk">➕ إنشاء مستودع</button>${zipUrl ? `<a class="btn" href="${E(zipUrl)}" download="Alaisai_OS_Pro-v${E(window.ALAISAI_VERSION || '2.20.0')}.zip">📦 تنزيل المشروع (.zip)</a>` : ''}</div><p class="gf-status muted">غير متصل. الرمز يُحفظ مشفّراً على جهازك فقط.</p></form>
        <section class="gf-pj" hidden><h4>☁ مشاريعك في العيسائي كلاود</h4><input class="gf-pq" type="search" placeholder="ابحث باسم المشروع…" aria-label="بحث في المشاريع"><div class="gf-pl" role="listbox"></div></section>
        <section class="gf-up"><h4>⬆ رفع إلى المستودع</h4><div class="gf-g"><label>مسار الجذر (اختياري)<input name="root" dir="ltr" placeholder="مثال: addons"></label><label>ملفات بالتوازي<input name="conc" type="number" min="1" max="30" value="10"></label></div>
          <label>رسالة الـ commit<input name="msg" value="رفع عبر العيسائي برو"></label><div class="gf-btns" style="margin-top:8px">${zipUrl ? '<button class="btn btn-primary" type="button" data-g="pushproj">🚀 دفع المشروع الحالي لـ GitHub</button>' : ''}<button class="btn btn-success" type="button" data-g="add">➕ إضافة ملفات أو مجلد</button></div><div class="gf-btns"><button class="btn btn-danger btn-sm" type="button" data-g="stop" hidden>⏹ إيقاف</button></div><div class="gf-bar"><i></i></div><div class="gf-log" dir="ltr" aria-live="polite"></div></section>
        <section><h4 class="gf-ttl">📂 ملفات المستودع</h4><div class="gf-btns"><button class="btn btn-sm" data-g="rf">🔄 تحديث</button><button class="btn btn-sm gf-ghonly" data-g="vf">🔍 مطابقة الإصدار</button><button class="btn btn-sm" data-g="xa">فتح الكل</button><button class="btn btn-sm" data-g="ca">طيّ الكل</button><button class="btn btn-sm gf-ghonly" data-g="nf">＋ ملف</button><button class="btn btn-sm gf-ghonly" data-g="nd">＋ مجلد</button><button class="btn btn-sm" data-g="zip">⬇ ZIP</button></div>
          <div class="gf-selbar" hidden><span data-g="selinfo"></span><button class="btn btn-sm" data-g="selall">تحديد الكل</button><button class="btn btn-sm btn-danger" data-g="seldel">🗑 حذف المحدد</button><button class="btn btn-sm" data-g="seloff">✕ إلغاء</button></div><p class="muted sm">اضغط مطوّلاً على ملف أو مجلد لتحديد عدة عناصر وحذفها معاً.</p><input class="gf-q" type="search" placeholder="ابحث في المسارات…" aria-label="بحث"><div class="gf-tree" role="tree" aria-label="ملفات المستودع" aria-multiselectable="true"><p class="muted">اتصل بالمستودع أولاً.</p></div></section>
        <div class="dialog-actions"><span class="grow"></span><button class="btn" data-g="x">إغلاق</button></div></div>`;
      document.getElementById('dialog-root').appendChild(ov);
      const ready = () => (this.cloud() ? this.st.cl : this.st.cfg) || (UI.toast(this.cloud() ? 'اتصل بالعيسائي كلاود أولاً' : 'اتصل بالمستودع أولاً', 'warn'), false);
      ov.querySelector('.gf-pl').addEventListener('click', (e) => { const b = e.target.closest('[data-pid]'); if (b) this.pickProject(b.dataset.pid); });
      ov.querySelector('.gf-pq').addEventListener('input', () => this.drawProjects());
      ov.querySelector('[name=proj]').addEventListener('input', () => this.drawProjects());
      ov.querySelector('.gf-dest').addEventListener('change', (e) => this.setDest(e.target.value));
      ov.querySelector('form.gf-conn').addEventListener('submit', async (e) => {
        e.preventDefault(); const f = e.target;
        if (this.cloud()) { try { await this.connectCloud({ url: f.curl.value.trim(), key: f.ckey.value.trim(), name: f.proj.value.trim(), publish: f.pub.checked }); } catch (err) { this.st.cl = null; this.set('❌ ' + err.message, true); this.log('err', err.message); } return; }
        try { await this.connect({ owner: f.owner.value.trim(), repo: f.repo.value.trim(), branch: f.branch.value.trim() || 'main', token: f.token.value.trim() }); }
        catch (err) { this.st.cfg = null; this.set('❌ ' + err.message, true); this.log('err', err.message); }
      });
      UI.pullRefresh(ov.querySelector('.gf-dlg'), async () => { if (this.cloud() ? this.st.cl : this.st.cfg) await this.loadTree(); });
      ov.querySelector('.gf-q').addEventListener('input', (e) => { this.st.q = e.target.value; this.drawTree(); });
      // ضغطة مطوّلة (0.5 ث) على صف = بدء التحديد المتعدد؛ وفي وضع التحديد النقر يبدّل التحديد
      let lp = null, lpx = 0, lpy = 0, lpDone = false; const tree = ov.querySelector('.gf-tree');
      tree.addEventListener('pointerdown', (e) => { const r = e.target.closest('.gf-row'); if (!r || !ready()) return; lpDone = false; lpx = e.clientX; lpy = e.clientY; lp = setTimeout(() => { lpDone = true; this.st.selMode = true; this.st.sel.add(r.dataset.p); try { navigator.vibrate && navigator.vibrate(25); } catch (_) { /* لا شيء */ } this.drawTree(); }, 500); });
      const cancel = () => { clearTimeout(lp); lp = null; };
      tree.addEventListener('pointermove', (e) => { if (lp && Math.hypot(e.clientX - lpx, e.clientY - lpy) > 10) cancel(); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => tree.addEventListener(t, cancel));
      tree.addEventListener('contextmenu', (e) => { if (e.target.closest('.gf-row')) e.preventDefault(); });
      tree.addEventListener('click', (e) => {
        const r = e.target.closest('.gf-row'); if (!r) return; if (lpDone) { lpDone = false; e.stopPropagation(); e.preventDefault(); return; }
        if (this.st.selMode) { e.stopPropagation(); e.preventDefault(); this.selToggle(r.dataset.p); }
      }, true);
      ov.addEventListener('click', async (e) => {
        if (e.target === ov) return ov.remove();
        const b = e.target.closest('[data-g]'); if (!b) return; const g = b.dataset.g, row = b.closest('.gf-row'), p = row && row.dataset.p, dir = row && row.dataset.d === '1';
        if (g === 'x') ov.remove();
        else if (g === 'mk') (this.cloud() ? this.createProject() : this.createRepo());
        else if (g === 'seloff') this.selOff();
        else if (g === 'stop') { this.st.stop = true; this.st.ctl.forEach((c) => { try { c.abort(); } catch (_) { /* لا شيء */ } }); this.log('warn', '⏹ جاري الإيقاف…'); }
        else if (g === 'selall') { this.st.tree.forEach((f) => this.st.sel.add(f.path)); this.drawTree(); }
        else if (g === 'seldel') this.removeMany();
        else if (g === 'tg') { this.st.open.has(p) ? this.st.open.delete(p) : this.st.open.add(p); this.drawTree(); }
        else if (!ready()) return;
        else if (g === 'add') { if (!window.Uploader) await UI.loadScript('src/uploader.js'); const ch = await Uploader.choose({ title: '➕ إضافة إلى المستودع' }); if (!ch) return; if (ch.create) return this.create('', ch.create === 'dir'); this.upload(ch.files); }
        else if (g === 'pushproj') { if (zipUrl) this.pushProject(zipUrl); }
        else if (g === 'rf') this.loadTree();
        else if (g === 'vf') this.verify();
        else if (g === 'xa') { this.st.tree.forEach((f) => f.path.split('/').slice(0, -1).reduce((a, s) => { a = a ? a + '/' + s : s; this.st.open.add(a); return a; }, '')); this.drawTree(); }
        else if (g === 'ca') { this.st.open.clear(); this.drawTree(); }
        else if (g === 'nf' || g === 'nd') this.create('', g === 'nd');
        else if (g === 'zip' && this.cloud()) this.cloudZip();
        else if (g === 'zip') { const c = this.st.cfg; window.open(`https://github.com/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/archive/refs/heads/${enc(c.branch)}.zip`, '_blank', 'noopener'); }
        else if (g === 'new') this.create(p, false);
        else if (g === 'view') this.view(p);
        else if (g === 'ren') this.rename(p, dir);
        else if (g === 'del') this.remove(p, dir);
      });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('.dialog-overlay ~ .dialog-overlay')) ov.remove(); });
      if (ccf.key && !cfg.token) { const d = ov.querySelector('.gf-dest'); d.value = 'cloud'; this.setDest('cloud'); ov.querySelector('form.gf-conn').requestSubmit(); }
      else if (cfg.token) ov.querySelector('form.gf-conn').requestSubmit();
    },
  };
  window.GitFlash = GitFlash;
})();
