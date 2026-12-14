/* التخزين الأساسي: يجعل «مساحات التخزين» مرجعاً لبياناتك بدل الاعتماد على ذاكرة المتصفح وحدها.
 *  • وضع «مرآة»: كل تغيير يُنسخ تلقائياً (مؤجَّلاً 4 ثوانٍ) إلى المصدر المختار، فإن مُسحت بيانات المتصفح تستعيدها منه.
 *  • وضع «أساسي»: مثل المرآة، وعند فتح التطبيق إن وُجدت نسخة أحدث على المصدر (عُدّلت من جهاز آخر) تُعرض عليك استعادتها.
 *  • الحماية: اختيارياً تُشفَّر النسخة بكلمة مرور (AES-GCM/PBKDF2)، واسم الملف مخفي (يبدأ بنقطة). كلمة المرور تُحفظ مشفّرة بمفتاح الجهاز.
 *  • المصادر المناسبة لتنجو من مسح المتصفح: مجلد على جهازك، WebDAV، Google Drive. «هذا الجهاز» يقع داخل المتصفح نفسه فلا يُعدّ حماية.
 *  • لا تُنسخ الأسرار (رموز الوصول) ولا بيانات الجلسة: الحمولة هي نفس «النسخة الاحتياطية» المعتمدة. */
(function () {
  const E = UI.esc, LS = 'alaisai_prim', K_PW = 'primsec', NAME = '.alaisai-primary.json';
  const rd = () => { try { return JSON.parse(localStorage.getItem(LS)) || null; } catch (_) { return null; } };
  const wr = (c) => { try { if (c) localStorage.setItem(LS, JSON.stringify(c)); else localStorage.removeItem(LS); } catch (_) { /* لا شيء */ } };
  const Mirror = {
    cfg: rd(), st: 'off', err: '', _t: 0, _busy: false, _pw: null, _hooked: false,
    fname(c) { return NAME + ((c || this.cfg).enc ? '.enc' : ''); },
    async init() {
      this.cfg = rd(); if (!this.cfg) return;
      if (!window.Cloud) await UI.loadScript('src/cloud.js').catch(() => {}); if (window.Cloud && !Cloud.sources.length) await Cloud.init().catch(() => {});
      await this.pwLoad(); this.hook(); this.st = 'ok';
      setTimeout(() => this.startup(), 3500);
    },
    hook() { if (this._hooked) return; this._hooked = true; Store.listeners.push(() => this.mark()); window.addEventListener('online', () => { if (this.cfg && this.cfg.dirty) this.schedule(2000); }); },
    mark() { if (!this.cfg) return; if (!this.cfg.dirty) { this.cfg.dirty = 1; wr(this.cfg); } this.schedule(4000); },
    schedule(ms) { clearTimeout(this._t); this._t = setTimeout(() => this.push(), ms || 4000); },
    async pwLoad() { this._pw = null; if (!this.cfg || !this.cfg.enc) return; try { const k = await Sync.deviceKey(false), s = await Store.get(K_PW); if (k && s) this._pw = await Sec.open(k, s); } catch (_) { /* تُطلب عند الحاجة */ } },
    async pwSave(pw) { const k = await Sync.deviceKey(true); if (!k) throw new Error('التخزين المشفّر غير متاح في هذا المتصفح'); await Store.set(K_PW, await Sec.seal(k, pw)); this._pw = pw; },
    src() { return this.cfg && window.Cloud ? Cloud.get(this.cfg.src) : null; },
    async payload() {
      const body = JSON.stringify({ v: 1, t: Date.now(), p: Store.exportPayload() });
      if (!this.cfg.enc) return new Blob([body], { type: 'application/json' });
      if (!this._pw) throw new Error('كلمة المرور غير متاحة');
      return new Blob([JSON.stringify(await Sec.encrypt(body, this._pw))], { type: 'application/json' });
    },
    async push(force) {
      if (!this.cfg || this._busy) return false; if (!force && !this.cfg.dirty) return true;
      if (navigator.onLine === false && this.src() && !['fsa', 'capfs'].includes(this.src().type)) { this.st = 'wait'; return false; }
      this._busy = true; this.st = 'busy'; this.err = '';
      try {
        const s = this.src(); if (!s) throw new Error('المصدر غير مربوط، اختره من جديد');
        const blob = await this.payload(), r = await Cloud.put(this.fname(), blob, { src: s.id, ref: this.cfg.ref }), old = this.cfg.ref;
        if (old && r.ref && old !== r.ref) { try { await Cloud.del(s.id, old); } catch (_) { /* لا شيء */ } }
        this.cfg.ref = r.ref; this.cfg.t = Date.now(); this.cfg.dirty = 0; wr(this.cfg); this.st = 'ok'; return true;
      } catch (e) { this.st = 'err'; this.err = String(e.message || 'تعذّر النسخ'); this.schedule(60000); return false; } finally { this._busy = false; this.paint(); }
    },
    /** يقرأ النسخة البعيدة (أحدث ملف بالاسم) دون تطبيقها */
    async fetchRemote(srcId, enc, pw) {
      const L = (await Cloud.list(srcId)).filter((f) => f.name === NAME + (enc ? '.enc' : '') || (f.name.startsWith('.alaisai-primary') && (enc ? f.name.endsWith('.enc') : f.name.endsWith('.json')))).sort((a, b) => (b.t || 0) - (a.t || 0)); if (!L.length) return null;
      let j = null, hit = null;   // الأحدث أولاً؛ ملف تالف/قديم لا يمنع قراءة الذي يليه
      for (const f of L) { try { j = JSON.parse(await (await Cloud.getBlob(srcId, f.ref)).text()); hit = f; break; } catch (_) { /* التالي */ } }
      if (!hit) throw new Error('ملف غير صالح');
      if (j && j.encrypted) { if (!pw) throw new Error('نسخة مشفّرة: كلمة المرور مطلوبة'); try { j = JSON.parse(await Sec.decrypt(j, pw)); } catch (_) { throw new Error('كلمة المرور خاطئة'); } }
      if (!j || !j.p || !j.p.data) throw new Error('ملف غير صالح'); return { ref: hit.ref, t: j.t || 0, p: j.p };
    },
    async startup() {
      if (!this.cfg) return;
      if (this.cfg.dirty) return this.push();
      if (this.cfg.mode !== 'primary' || navigator.onLine === false) return;
      try {
        const r = await this.fetchRemote(this.cfg.src, this.cfg.enc, this._pw); if (!r) return this.push(true);
        if (r.t > (this.cfg.t || 0) + 2000 && await UI.confirm('وُجدت على مصدر التخزين نسخة أحدث من بياناتك (' + new Date(r.t).toLocaleString('ar') + ')، ربما عُدّلت من جهاز آخر. استعادتها الآن؟ (تُحفظ نسخة من بياناتك الحالية قبل الاستبدال)', { okText: 'استعادة', cancelText: 'لاحقاً' })) await this.apply(r);
      } catch (_) { /* بلا اتصال أو مصدر غير متاح: نكمل بالمحلي */ }
    },
    async apply(r) { await Store.replaceAll(r.p, {}, 'pre-primary-restore'); this.cfg.t = r.t; this.cfg.dirty = 0; this.cfg.ref = r.ref; wr(this.cfg); UI.toast('✅ تمت الاستعادة، سيُعاد تحميل التطبيق', 'success'); setTimeout(() => location.reload(), 1200); },
    paint() { const el = document.getElementById('prim-st'); if (el) el.innerHTML = this.statusHtml(); },
    statusHtml() {
      const c = this.cfg; if (!c) return '⚪ غير مفعّل — بياناتك في ذاكرة المتصفح فقط.';
      const s = this.src(), n = s ? E(s.name) : '⚠️ مصدر غير مربوط', m = { ok: '🟢 مُحدَّث', busy: '⏳ جارٍ النسخ…', err: '🔴 ' + E(this.err), wait: '🟡 بانتظار الاتصال', off: '⚪' }[this.st] || '';
      return `${m} • المصدر: ${n} • الوضع: ${c.mode === 'primary' ? 'أساسي' : 'مرآة'} • ${c.enc ? '🔒 مشفّر بكلمة مرور' : '🔓 غير مشفّر'}${c.t ? ' • آخر نسخة: ' + new Date(c.t).toLocaleString('ar') : ''}${c.dirty ? ' • تغييرات بانتظار النسخ' : ''}`;
    },
    /** نافذة الإعداد والاستعادة */
    async dialog() {
      if (!window.Cloud) await UI.loadScript('src/cloud.js').catch(() => {}); if (!Cloud.sources.length) await Cloud.init().catch(() => {});
      const srcs = Cloud.sources.filter((s) => ['fsa', 'capfs', 'acloud', 'webdav', 'gdrive'].includes(s.type));
      const c = this.cfg, i = srcs.findIndex((s) => c && s.id === c.src);
      const root = document.createElement('div'); root.className = 'sys-pad';
      root.innerHTML = `<p class="muted">اجعل مساحة التخزين مرجعاً لبياناتك فلا تضيع منشوراتك وملاحظاتك إن مُسحت بيانات المتصفح. اربط أولاً «العيسائي كلاود» أو مجلداً على جهازك أو WebDAV أو Google Drive من «ربط مصدر».</p><p id="prim-st" class="ctl-card"></p>`
        + (srcs.length ? '' : '<p class="muted">لا مصدر مناسب مربوط بعد. اضغط «ربط مصدر» ثم اختر «العيسائي كلاود» أو «مجلد على جهازك» أو WebDAV أو Google Drive.</p>')
        + `<label class="muted sm">المصدر</label><select class="field" id="pm-src">${srcs.map((s, k) => `<option value="${E(s.id)}"${k === i ? ' selected' : ''}>${E(s.name)}</option>`).join('')}</select>`
        + `<label class="muted sm">الوضع</label><select class="field" id="pm-mode"><option value="mirror"${!c || c.mode !== 'primary' ? ' selected' : ''}>🪞 مرآة: نسخ تلقائي فقط (الأكثر أماناً)</option><option value="primary"${c && c.mode === 'primary' ? ' selected' : ''}>🛡 أساسي: ينسخ ويعرض عليك الاستعادة إن وُجدت نسخة أحدث</option></select>`
        + `<label class="muted sm">كلمة مرور لحماية النسخة (اتركها فارغة لعدم التشفير)</label><input class="field" id="pm-pw" type="password" autocomplete="new-password" minlength="6" maxlength="100" placeholder="${c && c.enc ? '•••••• (اتركها لإبقاء الحالية)' : '6 أحرف فأكثر'}">`
        + '<div class="ctl-bar"><button class="btn btn-primary" data-pm="on">✅ حفظ وبدء النسخ</button><button class="btn" data-pm="now">⬆️ انسخ الآن</button><button class="btn" data-pm="restore">⬇️ استعادة من المصدر</button><button class="btn btn-danger" data-pm="off">⏹ إيقاف</button></div><p class="muted sm">⚠️ إن نسيت كلمة المرور فلا يمكن فك النسخة المشفّرة. مجلد «هذا الجهاز» داخل المتصفح نفسه فلا يحميك من مسح بياناته.</p>';
      OS.openSystem('🛡 التخزين الأساسي', (vp) => { vp.append(root); this.paint(); });
      root.onclick = async (e) => {
        const b = e.target.closest('[data-pm]'); if (!b) return; const a = b.dataset.pm, sid = root.querySelector('#pm-src').value, mode = root.querySelector('#pm-mode').value, pw = root.querySelector('#pm-pw').value;
        try {
          if (a === 'off') { if (!(await UI.confirm('إيقاف النسخ التلقائي؟ لا يُحذف شيء من المصدر.', { okText: 'إيقاف' }))) return; this.cfg = null; wr(null); try { await Store.del(K_PW); } catch (_) { /* لا شيء */ } this._pw = null; this.st = 'off'; return this.paint(); }
          if (!sid) return UI.toast('اربط مصدراً أولاً', 'warn');
          if (a === 'restore') {
            const enc = !!(c && c.enc) || !!pw; let r; try { r = await this.fetchRemote(sid, enc, pw || this._pw); if (!r && !enc) r = await this.fetchRemote(sid, true, pw); } catch (er) { return UI.toast(er.message, 'error'); }
            if (!r) return UI.toast('لا نسخة أساسية على هذا المصدر', 'warn');
            if (!(await UI.confirm('استعادة بيانات محفوظة بتاريخ ' + new Date(r.t).toLocaleString('ar') + '؟ تُحفظ نسخة من بياناتك الحالية أولاً.', { okText: 'استعادة' }))) return;
            if (!this.cfg) { this.cfg = { src: sid, mode, enc: !!pw, dirty: 0 }; wr(this.cfg); if (pw) await this.pwSave(pw); } return this.apply(r);
          }
          const enc = !!pw || !!(c && c.enc && !pw && this.cfg); const sr = Cloud.get(sid); if (sr && sr.type === 'acloud' && !enc) return UI.toast('نسخ العيسائي كلاود تُشفَّر بكلمة مرور: اكتب كلمة مرور (6 أحرف فأكثر)', 'warn'); if (pw && pw.length < 6) return UI.toast('كلمة المرور 6 أحرف فأكثر', 'warn');
          const old = this.cfg; this.cfg = { src: sid, mode, enc, dirty: 1, t: old && old.src === sid ? old.t : 0, ref: old && old.src === sid && old.enc === enc ? old.ref : undefined };
          if (pw) await this.pwSave(pw); else if (!enc) { try { await Store.del(K_PW); } catch (_) { /* لا شيء */ } this._pw = null; }
          wr(this.cfg); this.hook(); this.st = 'busy'; this.paint();
          const ok = await this.push(true); if (ok) UI.toast('✅ نُسخت بياناتك إلى المصدر', 'success'); else UI.toast('تعذّر النسخ: ' + this.err, 'error');
        } catch (er) { UI.toast(String(er.message || 'تعذّر التنفيذ'), 'error'); }
      };
    },
  };
  window.Mirror = Mirror;
  if (rd()) Mirror.init().catch(() => {});
})();
