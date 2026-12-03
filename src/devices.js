/* الأجهزة الشخصية للمالك: اربط أجهزتك (NAS، حاسوب منزلي، Raspberry Pi، VPS، خدمة WebDAV…) لتتحرّر المنصة من الخوادم الحالية متى شئت.
 * القائمة محفوظة على جهازك فقط. «تطبيق على القناة» ينقل الأجهزة المفعّلة بدور «واجهة المنصة» إلى رابط الواجهة والروابط البديلة،
 * فيجرّبها التطبيق بالترتيب تلقائياً عند حجب أحدها. لتشغيل الواجهة على جهازك: docs/PERSONAL_SERVER.md */
(function () {
  const E = UI.esc, K = 'ownerdevs';
  const KINDS = [['nas', 'قرص / تخزين شخصي (NAS)'], ['home', 'خادم منزلي / حاسوب'], ['rpi', 'Raspberry Pi'], ['vps', 'خادم سحابي (VPS)'], ['worker', 'Cloudflare Worker آخر'], ['webdav', 'WebDAV (نكست كلاود…)'], ['other', 'آخر']];
  const ROLES = [['api', '🌐 واجهة المنصة (حسابات ومنشورات وملفات)'], ['files', '🗄 مخزن ملفات'], ['backup', '💾 نسخ احتياطي']];
  const rid = () => 'd' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6);
  const okUrl = (u) => /^(https:\/\/[\w.-]+|http:\/\/(localhost|127\.0\.0\.1))(:\d+)?(\/[\w./-]*)?$/.test(String(u || '').trim());
  const Devices = {
    list: [], res: {}, root: null, ctl: null,
    async load() { try { const l = await Store.get(K); this.list = Array.isArray(l) ? l : []; } catch (_) { this.list = []; } },
    async save() { await Store.set(K, this.list); },
    opt(a, v) { return a.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${E(l)}</option>`).join(''); },
    async render(root, ctl) {
      this.root = root; this.ctl = ctl; await this.load();
      root.innerHTML = '<p class="muted">اربط أجهزتك الشخصية لتصير مصدر المنصة بدل الخوادم الحالية. للواجهة استعمل رابط <b>https</b> (مثل Tailscale Funnel أو Cloudflare Tunnel أمام جهازك)؛ خطوات التشغيل في <code dir="ltr">docs/PERSONAL_SERVER.md</code>.</p><div id="dv-list"></div>'
        + '<div class="ctl-bar"><button class="btn" data-dv="add">➕ إضافة جهاز</button><button class="btn" data-dv="testall">🩺 اختبار الكل</button><button class="btn btn-primary" data-dv="save">💾 حفظ</button><button class="btn" data-dv="apply">🔄 تطبيق على القناة</button></div><p class="muted sm" id="dv-msg"></p>';
      root.onclick = (e) => { const b = e.target.closest('[data-dv]'); if (b) this.act(b.dataset.dv, b.dataset); };
      root.oninput = (e) => { const r = e.target.closest('[data-id]'); if (!r) return; const d = this.list.find((x) => x.id === r.dataset.id), f = e.target.dataset.f; if (d && f) d[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; };
      this.draw();
    },
    draw() {
      const h = this.root && this.root.querySelector('#dv-list'); if (!h) return;
      h.innerHTML = this.list.length ? this.list.map((d) => `<div class="ctl-card" data-id="${E(d.id)}"><div class="admin-row"><input class="field grow" data-f="name" placeholder="اسم الجهاز (مثل: قرص المنزل)" maxlength="60" value="${E(d.name)}" aria-label="اسم الجهاز"></div>
        <div class="admin-row"><select class="field grow" data-f="kind" aria-label="نوع الجهاز">${this.opt(KINDS, d.kind)}</select></div>
        <div class="admin-row"><select class="field grow" data-f="role" aria-label="دور الجهاز">${this.opt(ROLES, d.role)}</select></div>
        <div class="admin-row"><input class="field grow" dir="ltr" data-f="url" placeholder="https://nas.example.com" maxlength="200" value="${E(d.url)}" aria-label="رابط الجهاز"></div>
        <div class="admin-row"><select class="field grow" data-f="pri" aria-label="الأولوية"><option value="main"${d.pri === 'main' ? ' selected' : ''}>⭐ الأساسي (يُجرَّب أولاً)</option><option value="alt"${d.pri !== 'main' ? ' selected' : ''}>🛟 بديل (عند تعذّر الأساسي)</option></select></div>
        <div class="admin-row"><input class="field grow" data-f="note" placeholder="ملاحظة (اختياري)" maxlength="160" value="${E(d.note || '')}" aria-label="ملاحظة"></div>
        <div class="admin-row"><label class="grow"><input type="checkbox" data-f="on"${d.on ? ' checked' : ''}> مفعّل</label><span class="badge" data-r="${E(d.id)}">${this.chip(d.id)}</span><button class="btn btn-sm" data-dv="test" data-k="${E(d.id)}">🔌 اختبار</button><button class="btn btn-sm btn-danger" data-dv="del" data-k="${E(d.id)}">🗑️ حذف الجهاز</button></div></div>`).join('') : '<p class="muted">لا أجهزة بعد. اضغط «إضافة جهاز».</p>';
    },
    chip(id) { const r = this.res[id]; return !r ? '—' : r.ok ? '🟢 يعمل ' + r.ms + 'ms' : '🔴 ' + r.err; },
    async test(d) {
      if (!okUrl(d.url)) return (this.res[d.id] = { ok: false, err: 'رابط غير صالح' });
      const base = d.url.trim().replace(/\/+$/, ''), t0 = Date.now(), ac = new AbortController(), to = setTimeout(() => ac.abort(), 7000);
      try {
        if (d.role === 'api') { const r = await fetch(base + '/v1/health', { signal: ac.signal, cache: 'no-store' }), j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error('ليس خادم العيسائي برو'); }
        else await fetch(base, { signal: ac.signal, cache: 'no-store', mode: 'no-cors' });
        return (this.res[d.id] = { ok: true, ms: Date.now() - t0 });
      } catch (e) { return (this.res[d.id] = { ok: false, err: e.name === 'AbortError' ? 'انتهت المهلة' : /ليس خادم/.test(e.message) ? e.message : 'لا يمكن الوصول' }); } finally { clearTimeout(to); }
    },
    async act(a, ds) {
      const msg = (t) => { const m = this.root.querySelector('#dv-msg'); if (m) m.textContent = t; };
      if (a === 'add') { this.list.push({ id: rid(), name: '', kind: 'nas', role: 'api', url: '', pri: this.list.some((x) => x.pri === 'main' && x.role === 'api') ? 'alt' : 'main', note: '', on: true }); this.draw(); return; }
      if (a === 'del') { const d = this.list.find((x) => x.id === ds.k); if (!d || !(await UI.confirm('حذف «' + (d.name || 'الجهاز') + '» من القائمة؟ لا يمسّ الجهاز نفسه.', { okText: 'حذف' }))) return; this.list = this.list.filter((x) => x.id !== ds.k); delete this.res[ds.k]; await this.save(); this.draw(); return; }
      if (a === 'save') { for (const d of this.list) { if (!d.name.trim()) return UI.toast('اكتب اسماً لكل جهاز', 'warn'); if (d.url && !okUrl(d.url)) return UI.toast('رابط «' + d.name + '» غير صالح (https://…)', 'warn'); } await this.save(); UI.toast('حُفظت الأجهزة', 'success'); return; }
      if (a === 'test' || a === 'testall') {
        const L = a === 'test' ? this.list.filter((x) => x.id === ds.k) : this.list; msg('⏳ جارٍ الاختبار…');
        await Promise.all(L.map(async (d) => { await this.test(d); const c = this.root.querySelector(`[data-r="${d.id}"]`); if (c) c.textContent = this.chip(d.id); })); msg(''); return;
      }
      if (a === 'apply') {
        const d = this.ctl.draft, L = this.list.filter((x) => x.on && x.role === 'api' && okUrl(x.url)).map((x) => Object.assign({}, x, { url: x.url.trim().replace(/\/+$/, '') })).sort((p, q) => (q.pri === 'main') - (p.pri === 'main'));
        if (!L.length) return UI.toast('لا جهاز مفعّل بدور «واجهة المنصة» وبرابط صالح', 'warn');
        const oldApi = d.api, urls = L.map((x) => x.url);
        if (!(await UI.confirm('سيصبح «' + L[0].name + '» هو رابط الواجهة' + (L.length > 1 ? ' و' + (L.length - 1) + ' بديل/بدائل' : '') + (oldApi && !urls.includes(oldApi) ? '، ويبقى الرابط الحالي بديلاً احتياطياً إن اتسع العدد' : '') + '. تحتاج بعدها «نشر للجميع». متابعة؟', { okText: 'تطبيق' }))) return;
        const rest = urls.slice(1); if (oldApi && !urls.includes(oldApi)) rest.push(oldApi);
        d.api = urls[0]; if (rest.length) d.apis = rest.slice(0, 5); else delete d.apis; await this.ctl.saveDraft(); UI.toast('طُبّقت على المسودة — اضغط «نشر للجميع»', 'success', 6000); return this.ctl.body();
      }
    },
  };
  window.Devices = Devices;
})();
