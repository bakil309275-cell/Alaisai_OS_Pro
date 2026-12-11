/**
 * محرّك اللغات (i18n). المفتاح هو النص العربي الأصلي نفسه (أسلوب gettext)، لذلك لا نُعيد كتابة آلاف
 * مواضع النصوص: يترجم المحرّك الواجهة الحيّة بمراقبة الـDOM، وما ليس له ترجمة يبقى عربياً (لا يُكسَر شيء).
 *  - اللغات: كل لغة ملف `src/lang/<code>.js` يستدعي `I18n.register('<code>', {...})`، والإضافة لا تتطلب تعديل المحرّك.
 *  - القوالب: مفتاح فيه {0} {1} يطابق أجزاء متغيّرة («قبل {0} يوم») فتُنقل إلى الترجمة.
 *  - الاتجاه: يُضبط html[lang][dir] من بيانات اللغة (RTL/LTR) ويُحفظ الاختيار محلياً.
 */
(() => {
  const KEY = 'alaisai_lang', SRC = 'ar';
  const META = {
    ar: { name: 'العربية', dir: 'rtl' }, en: { name: 'English', dir: 'ltr' },
    fr: { name: 'Français', dir: 'ltr' }, es: { name: 'Español', dir: 'ltr' }, tr: { name: 'Türkçe', dir: 'ltr' },
    ur: { name: 'اردو', dir: 'rtl' }, id: { name: 'Bahasa Indonesia', dir: 'ltr' },
  };
  const AVAILABLE = ['ar', 'en']; // اللغات الجاهزة فعلاً (تُضاف هنا عند اكتمال ملف لغتها)
  const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
  const store = { get: () => { try { return localStorage.getItem(KEY); } catch (_) { return null; } }, set: (v) => { try { localStorage.setItem(KEY, v); } catch (_) { /* التخزين غير متاح */ } } };
  const I18n = window.I18n = {
    lang: SRC, META, AVAILABLE, dict: {}, pats: {}, _obs: null, _orig: new WeakMap(),
    /** تسجيل ملف لغة: كائن {نص عربي: ترجمة}؛ المفاتيح ذات {n} تتحوّل إلى قوالب */
    register(code, entries) {
      const d = this.dict[code] = this.dict[code] || {}, p = this.pats[code] = this.pats[code] || [];
      for (const [k, v] of Object.entries(entries)) {
        if (/\{\d\}/.test(k)) {
          const re = new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\d)\}/g, '(.+?)') + '$');
          p.push([re, v]);
        } else d[k] = v;
      }
    },
    /** ترجمة نص مفرد (للاستخدام البرمجي): t('نص عربي') أو t('قبل {0} يوم', 3) */
    t(src, ...args) {
      let out = this._lookup(src);
      if (out == null) out = src;
      return out.replace(/\{(\d)\}/g, (m, i) => (args[+i] != null ? args[+i] : m));
    },
    _lookup(s) {
      if (this.lang === SRC) return null;
      const d = this.dict[this.lang]; if (!d) return null;
      if (Object.prototype.hasOwnProperty.call(d, s)) return d[s];
      for (const [re, tpl] of this.pats[this.lang] || []) {
        const m = re.exec(s); if (m) return tpl.replace(/\{(\d)\}/g, (x, i) => this._lookup(m[+i + 1]) ?? m[+i + 1]);
      }
      return null;
    },
    _tx(txt) { // يحفظ المسافات الطرفية ويترجم الجوهر
      const core = txt.trim(); // بلا تعابير نمطية (\s*$ بطيئة الأداء خطّياً-فائقاً)
      if (!core) return null; const r = this._lookup(core); if (r == null) return null;
      const at = txt.indexOf(core); return txt.slice(0, at) + r + txt.slice(at + core.length);
    },
    /** ترجمة شجرة عنصر (النصوص + السمات)، مع حفظ الأصل لاستعادته عند العودة للعربية */
    apply(root) {
      if (!root) return;
      if (root.nodeType === 3) return this._text(root);
      if (root.nodeType !== 1 && root.nodeType !== 9) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let n = root.nodeType === 1 ? root : w.nextNode();
      while (n) {
        if (n.nodeType === 3) { if (!/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName) && !n.parentNode.closest('[data-no-i18n]')) this._text(n); }
        else if (n.nodeType === 1 && !/^(SCRIPT|STYLE)$/.test(n.nodeName)) this._attrs(n);
        n = w.nextNode();
      }
    },
    _text(node) {
      const cur = node.nodeValue, rec = this._orig.get(node);
      const base = rec && rec.out === cur ? rec.src : cur; // إن غيّر الكود النص بنفسه نعتبره أصلاً جديداً
      const out = this.lang === SRC ? base : this._tx(base);
      if (out == null || out === cur) { if (rec && this.lang === SRC) this._orig.delete(node); if (out == null && rec && rec.out === cur) { node.nodeValue = base; this._orig.delete(node); } return; }
      this._orig.set(node, { src: base, out }); node.nodeValue = out;
    },
    _attrs(el) {
      for (const a of ATTRS) {
        if (!el.hasAttribute(a)) continue;
        const key = '_i18n_' + a, cur = el.getAttribute(a), rec = el[key], base = rec && rec.out === cur ? rec.src : cur;
        const out = this.lang === SRC ? base : this._tx(base);
        if (out == null) { if (rec && rec.out === cur) { el.setAttribute(a, base); delete el[key]; } continue; }
        if (out === cur) continue; el[key] = { src: base, out }; el.setAttribute(a, out);
      }
    },
    _watch() {
      if (this._obs || typeof MutationObserver === 'undefined') return;
      let q = new Set(), t = 0;
      const flush = () => { t = 0; const l = q; q = new Set(); l.forEach((n) => { if (n.isConnected) this.apply(n); }); };
      this._obs = new MutationObserver((ms) => {
        if (this.lang === SRC) return;
        for (const m of ms) { if (m.type === 'childList') m.addedNodes.forEach((n) => q.add(n)); else q.add(m.target); }
        if (!t) t = setTimeout(flush, 30);
      });
      this._obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    },
    _load(code) {
      if (code === SRC || this.dict[code]) return Promise.resolve();
      return new Promise((res) => {
        const s = document.createElement('script'); s.src = 'src/lang/' + code + '.js'; s.onload = () => res(); s.onerror = () => res(); document.head.appendChild(s);
      });
    },
    /** تغيير اللغة: يحمّل ملفها ثم يضبط lang/dir ويعيد ترجمة الصفحة كلها */
    async set(code, persist = true) {
      if (!AVAILABLE.includes(code)) code = SRC;
      await this._load(code);
      this.lang = this.dict[code] || code === SRC ? code : SRC;
      const de = document.documentElement; de.lang = this.lang; de.dir = (META[this.lang] || META[SRC]).dir;
      if (persist) store.set(this.lang);
      this._watch(); this.apply(document.body); if (this._title0) document.title = (this.lang === SRC ? null : this._lookup(this._title0)) || this._title0;
      document.dispatchEvent(new CustomEvent('alaisai-lang', { detail: this.lang }));
      return this.lang;
    },
    /** التشغيل: لغة محفوظة، وإلا نبقى على العربية (الأصل) */
    async init() { this._title0 = document.title; const s = store.get(); if (s && s !== SRC) await this.set(s, false); else this._watch(); },
    /** نافذة اختيار اللغة */
    async pick() {
      const v = await UI.dialog({ title: this.t('🌐 اللغة'), okText: this.t('حفظ'), cancelText: this.t('إلغاء'), fields: [{ id: 'l', label: this.t('اختر لغة الواجهة'), type: 'select', value: this.lang, options: AVAILABLE.map((c) => [c, META[c].name]) }] });
      if (v && v.l && v.l !== this.lang) { await this.set(v.l); UI.toast(this.t('✅ تم تغيير اللغة'), 'success'); }
    },
  };
})();
