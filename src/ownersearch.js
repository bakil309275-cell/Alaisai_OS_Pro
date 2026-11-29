/* بحث شامل للمالك: مربع واحد يصل بسرعة إلى أي شيء إداري دون تمرير طويل.
 *  • أزرار وأقسام (الحارس، الاشتراكات، المدد والأسعار، التخزين، التبويبات…) تُصفّى محلياً.
 *  • حسابات، طلبات اشتراك، رسائل الحارس، منشورات عامة، مجموعات (بالاسم فقط) — من الخادم عبر /v1/admin/search.
 *  • من النتيجة مباشرة: فتح/حظر/فك حظر/إخفاء/حذف، أو القفز إلى مكانها. يعمل من المنصة ومن لوحة الإدارة. */
(function () {
  'use strict';
  if (window.OwnerSearch) return;
  const E = (s) => UI.esc(String(s == null ? '' : s));
  const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  const CSS = `.os-ov{position:fixed;inset:0;z-index:1600;background:rgba(0,0,0,.6);display:flex;justify-content:center;align-items:flex-start;padding:calc(env(safe-area-inset-top,0px) + 12px) 10px 10px}
.os-box{width:100%;max-width:640px;max-height:calc(100dvh - 30px);display:flex;flex-direction:column;background:var(--panel,#fff);color:var(--text,#111);border:1px solid var(--border,#ddd);border-radius:16px;box-shadow:0 10px 40px rgba(0,0,0,.5);overflow:hidden}
.os-in{display:flex;gap:8px;padding:10px;border-bottom:1px solid var(--border,#ddd)}.os-in input{flex:1;min-height:44px;font:inherit;border:1px solid var(--border,#ccc);border-radius:12px;padding:0 12px;background:transparent;color:inherit}
.os-res{overflow:auto;padding:6px 10px 12px;flex:1}.os-res h4{margin:12px 0 4px;font-size:.82rem;opacity:.75}
.os-r{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 10px;border-radius:10px;border:1px solid transparent;cursor:pointer}.os-r:hover,.os-r:focus-visible,.os-r.cur{background:rgba(124,58,237,.12);border-color:rgba(124,58,237,.35);outline:none}
.os-r .grow{flex:1;min-width:140px;overflow-wrap:anywhere}.os-r small{opacity:.75}.os-hint{opacity:.7;font-size:.82rem;padding:6px 2px}`;

  const com = async (fn) => {
    if (!window.Community) await UI.loadScript('src/community.js');
    if (!Community.sheet) { await Community.open(); }
    for (let i = 0; i < 25 && !Community.owner; i++) await new Promise((r) => setTimeout(r, 120));
    if (!Community.owner) return UI.toast('مفتاح المالك غير محفوظ على هذا الجهاز', 'warn');
    return fn(Community);
  };
  const scrollTo = (sel) => setTimeout(() => { const el = document.querySelector(sel); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); } }, 600);
  const adm = async (tab, after) => {
    if (!window.Admin) return UI.toast('لوحة الإدارة غير متاحة هنا', 'warn');
    Admin.tab = tab; await Admin.open(); for (let i = 0; i < 25 && !Admin.owner; i++) await new Promise((r) => setTimeout(r, 120));
    Admin.setTab(tab); if (after) setTimeout(after, 500);
  };
  const ACTIONS = [
    ['🛡', 'صندوق الحارس', 'الحارس رسائل كلود الرصد البلاغات الامان', () => com((c) => c.go('guard'))],
    ['🆘', 'طلبات المساعدة', 'مساعدة دعم طلب مستخدم', () => com((c) => { c.gcat = 'help'; c.gview = 'new'; c.go('guard'); })],
    ['🤖', 'رصد المساعد (كلود)', 'كلود المساعد رسائل مرفوضة رصد', () => com((c) => { c.gcat = 'claude'; c.gview = 'new'; c.go('guard'); })],
    ['📱', 'أجهزة جديدة وتحقق', 'جهاز اجهزه تحقق دخول موافقة', () => com((c) => { c.gcat = 'dev'; c.gview = 'new'; c.go('guard'); })],
    ['🚨', 'هجمات وتخمين', 'هجوم تخمين فحص حظر عنوان ip', () => com((c) => { c.gcat = 'atk'; c.gview = 'new'; c.go('guard'); })],
    ['📦', 'الأرشيف (الحارس)', 'ارشيف مؤرشف محذوف استرجاع', () => com((c) => { c.gcat = 'help'; c.gview = 'archived'; c.go('guard'); })],
    ['🔑', 'طلبات الاشتراك', 'اشتراك طلب موافقة رمز تفعيل اثبات دفع', () => com((c) => c.act('subs', {}))],
    ['✏️', 'المدد والأسعار', 'مدد اسعار سعر خطط اشتراك مدة اضافة تعديل حذف', async () => { await adm('control'); if (window.Control) { Control.sub = 'subs'; if (window.Admin && Admin.tab === 'control') Admin.render(); } }],
    ['🚀', 'نشر القناة للجميع', 'نشر القناة تحديث اسعار توقيع', () => adm('control')],
    ['🚩', 'منشورات عليها بلاغات', 'بلاغ بلاغات منشور مبلغ', () => com((c) => { c.go('owner'); scrollTo('#own-reports'); })],
    ['💾', 'تخزين الملفات والفيديو (R2/D1)', 'تخزين ملفات فيديو r2 d1 مساحة', () => com((c) => { c.go('owner'); scrollTo('#own-stor'); })],
    ['⭐', 'منشور رسمي', 'منشور رسمي اعلان تثبيت', () => com((c) => { c.go('owner'); scrollTo('form[data-f=official]'); })],
    ['👥', 'الحسابات', 'حسابات مستخدمين اعضاء حظر', () => com((c) => c.go('owner'))],
    ['📡', 'مركز التحكم (المنصة)', 'منصه مركز تحكم قناة اضافات', () => adm('control')],
    ['⚡', 'GitFlash (رفع المستودع)', 'فلاش جت رفع مستودع جيت هب', () => adm('gitflash')],
    ['📱', 'التطبيقات', 'تطبيقات', () => adm('apps')], ['📩', 'السجلات', 'سجلات اخطاء', () => adm('logs')],
    ['⚙️', 'النظام', 'نظام اعدادات تحديث', () => adm('system')], ['💾', 'النسخ الاحتياطية', 'نسخ احتياطي استعادة', () => adm('backup')],
    ['☁️', 'المزامنة السحابية', 'مزامنة سحابة', () => adm('sync')], ['📁', 'الملفات والإضافات', 'ملفات اضافات متجر', () => adm('storage')],
  ];
  const CATI = { help: '🆘', claude: '🤖', dev: '📱', atk: '🚨' };
  const OwnerSearch = {
    css() { if (!document.getElementById('os-css')) { const s = document.createElement('style'); s.id = 'os-css'; s.textContent = CSS; document.head.appendChild(s); } },
    async open() {
      this.css(); if (this.el) { this.el.querySelector('input').focus(); return; }
      if (!window.Control) return; const key = await Control.ownerKeyApi(); if (!key) return UI.toast('مفتاح المالك غير محفوظ على هذا الجهاز', 'warn');
      const base = Control.api(); this.key_ = key;
      const ov = document.createElement('div'); ov.className = 'os-ov'; this.el = ov; let seq = 0, timer = 0, data = null, cur = -1;
      ov.innerHTML = `<div class="os-box" role="dialog" aria-modal="true" aria-label="بحث شامل للمالك"><div class="os-in"><input type="search" placeholder="🔎 ابحث: حساب، طلب، بلاغ، منشور، أو اسم زر…" aria-label="بحث شامل" autocomplete="off" enterkeyhint="search"><button class="btn" data-os="x" aria-label="إغلاق">✕</button></div><div class="os-res" id="os-res" role="listbox" aria-live="polite"></div></div>`;
      document.body.appendChild(ov); const inp = ov.querySelector('input'), res = ov.querySelector('#os-res'); inp.focus();
      const close = () => { clearTimeout(timer); ov.remove(); this.el = null; if (window.Nav) Nav.sync('os-ov', false); };
      if (window.Nav) Nav.sync('os-ov', true, () => { close(); return true; });
      const items = []; // [{el, run}] للتنقل بلوحة المفاتيح
      const row = (ic, title, sub, run, acts) => { const i = items.length; items.push({ run }); return `<div class="os-r" role="option" tabindex="0" data-i="${i}"><span aria-hidden="true">${ic}</span><span class="grow"><b>${title}</b>${sub ? '<br><small>' + sub + '</small>' : ''}</span>${acts || ''}</div>`; };
      const ab = (op, id, label, cls) => `<button class="btn btn-sm ${cls || ''}" data-os="op" data-op="${op}" data-id="${id}">${label}</button>`;
      const paint = () => {
        items.length = 0; const q = norm(inp.value.trim()), tk = q.split(/\s+/).filter(Boolean); let h = '';
        const acts = ACTIONS.filter((a) => tk.every((t) => norm(a[1] + ' ' + a[2]).includes(t))).slice(0, q ? 8 : 30);
        if (acts.length) h += '<h4>⚡ أزرار وأقسام</h4>' + acts.map((a) => row(a[0], E(a[1]), '', a[3])).join('');
        if (data) {
          const d = data;
          if (d.users.length) h += '<h4>👤 حسابات</h4>' + d.users.map((u) => row('👤', E(u.name) + (u.banned ? ' <span class="badge">محظور</span>' : ''), `<span dir="ltr">${E(u.ident)}</span> · #${u.id}`, () => com((c) => c.act('prof', { id: u.id, from: 'owner' })), ab('open', u.id, '👁 الملف') + ab(u.banned ? 'unban' : 'ban', u.id, u.banned ? '✅ فك الحظر' : '🚫 حظر') + ab('deluser', u.id, '🗑', 'btn-danger'))).join('');
          if (d.subs.length) h += '<h4>🔑 طلبات الاشتراك</h4>' + d.subs.map((s) => row('🔑', '#' + s.id + ' ' + E(s.name || '') + ' <span class="badge">' + E({ new: 'جديد', approved: 'مقبول', rejected: 'مرفوض' }[s.status] || s.status) + '</span>', E((s.addon || '') + ' • ' + (s.plan || '') + (s.phone ? ' • ' + s.phone : '') + (s.code ? ' • رمز' : '')), () => com((c) => c.act('subs', {})))).join('');
          if (d.guard.length) h += '<h4>🛡 رسائل الحارس</h4>' + d.guard.map((g) => row(CATI[g.cat] || '🛡', '#' + g.id + ' ' + E(g.text || g.kind), E(g.kind + ' • ' + new Date(g.ts).toLocaleString('ar') + (g.uid ? ' • مستخدم #' + g.uid : '') + (g.st === 'archived' ? ' • مؤرشفة' : '')), () => com((c) => { c.gcat = g.cat; c.gview = g.st === 'archived' ? 'archived' : 'new'; c.go('guard'); }))).join('');
          if (d.posts.length) h += '<h4>📝 منشورات عامة</h4>' + d.posts.map((p) => row('📝', '#' + p.id + ' ' + E(p.text) + (p.hidden ? ' <span class="badge">مخفي</span>' : '') + (p.rep ? ' <span class="badge">🚩 ' + p.rep + '</span>' : ''), '', () => com((c) => c.act('prof', { id: p.uid, from: 'owner' })), ab('hide', p.id, '🙈 إخفاء') + ab('delpost', p.id, '🗑', 'btn-danger'))).join('');
          if (d.groups.length) h += '<h4>👥 مجموعات (الأسماء فقط، محتواها خاص)</h4>' + d.groups.map((g) => row('👥', E(g.name), '#' + g.id + ' • مالكها #' + g.owner, () => {})).join('');
          if (q && !d.users.length && !d.subs.length && !d.guard.length && !d.posts.length && !d.groups.length) h += '<p class="os-hint">لا نتائج من الخادم لـ «' + E(inp.value.trim()) + '».</p>';
        } else if (q) h += '<p class="os-hint">⏳ جارٍ البحث…</p>';
        if (!q) h += '<p class="os-hint">اكتب اسماً أو بريداً أو رقماً أو كلمة من رسالة/منشور. ↑↓ للتنقل وEnter للفتح.</p>';
        res.innerHTML = h; cur = -1;
      };
      const go = async () => {
        const v = inp.value.trim(), my = ++seq; if (!v) { data = null; return paint(); }
        const r = await Control.call('/v1/admin/search?q=' + encodeURIComponent(v), { base, key: this.key_ }); if (my !== seq || !this.el) return;
        data = r && !r.error ? r : { users: [], subs: [], guard: [], posts: [], groups: [] }; if (!r || r.error) UI.toast('البحث على الخادم غير متاح (حدّث worker.js أو تحقق من الاتصال)', 'warn', 4000); paint();
      };
      inp.addEventListener('input', () => { data = null; clearTimeout(timer); paint(); timer = setTimeout(go, 250); });
      const focusRow = (i) => { const rs = res.querySelectorAll('.os-r'); if (!rs.length) return; cur = (i + rs.length) % rs.length; rs.forEach((r, k) => r.classList.toggle('cur', k === cur)); rs[cur].scrollIntoView({ block: 'nearest' }); };
      ov.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowDown') { e.preventDefault(); focusRow(cur + 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); focusRow(cur - 1); }
        else if (e.key === 'Enter' && e.target === inp) { const t = items[cur >= 0 ? cur : 0]; if (t) { close(); t.run(); } }
        else if (e.key === 'Enter' && e.target.classList.contains('os-r')) { const t = items[+e.target.dataset.i]; if (t) { close(); t.run(); } }
      });
      ov.addEventListener('click', async (e) => {
        if (e.target === ov) return close(); const b = e.target.closest('[data-os]');
        if (b && b.dataset.os === 'x') return close();
        if (b && b.dataset.os === 'op') {
          e.stopPropagation(); const op = b.dataset.op, id = +b.dataset.id;
          if (op === 'open') { close(); return com((c) => c.act('prof', { id, from: 'owner' })); }
          // الحظر/الحذف/الإخفاء بالتأكيد نفسه المستخدم في قوائم المالك
          const ask = { ban: ['حظر هذا الحساب؟', 'حظر'], hide: ['إخفاء هذا المنشور؟', 'إخفاء'], delpost: ['حذف هذا المنشور نهائياً مع ملفاته وتعليقاته؟', 'حذف'], deluser: ['حذف هذا الحساب نهائياً مع كل بياناته؟', 'حذف'] }[op];
          if (ask && !(await UI.confirm(ask[0], { okText: ask[1], danger: true }))) return;
          const path = { hide: '/v1/admin/hide/', delpost: '/v1/admin/delpost/', deluser: '/v1/admin/deluser/' }[op] || '/v1/admin/ban/';
          const r = await Control.call(path + id, { method: 'POST', base, key: this.key_, body: { off: op === 'unban' } }); UI.toast(r && r.ok ? 'تم' : 'تعذّر التنفيذ', r && r.ok ? 'success' : 'error'); if (r && r.ok) go(); return;
        }
        const r = e.target.closest('.os-r'); if (r) { const t = items[+r.dataset.i]; if (t) { close(); t.run(); } }
      });
      paint();
    },
  };
  window.OwnerSearch = OwnerSearch;
})();
