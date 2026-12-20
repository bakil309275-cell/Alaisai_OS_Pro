/* واجهة المستخدم: تهريب النصوص، التنبيهات، مربعات الحوار، السمات */
(function () {
  const UI = {};

  UI.esc = (s) => String(s ?? '').replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  UI.toast = (msg, type = 'info', ms = 3000) => {
    const wrap = document.getElementById('toast-wrap');
    if (!wrap) return;
    while (wrap.children.length >= 4) wrap.firstElementChild.remove();
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.setAttribute('role', type === 'error' ? 'alert' : 'status');
    t.textContent = msg;
    wrap.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
    return t;
  };

  /**
   * مربع حوار. يعيد كائن القيم {id: value} أو null عند الإلغاء.
   * fields: {id,label,type(text|password|textarea|select),value,options,required,maxlength,mono,placeholder,autocomplete}
   * validate(values) => نص الخطأ أو falsy
   */
  UI.dialog = ({ title, message = '', fields = [], okText = 'موافق', cancelText = 'إلغاء',
                 danger = false, hideCancel = false, validate = null }) =>
    new Promise((resolve) => {
      const prev = document.activeElement;
      const root = document.getElementById('dialog-root');
      if (!root) return resolve(null);
      const uid = 'dlg' + Math.random().toString(36).slice(2, 7);
      const overlay = document.createElement('div');
      overlay.className = 'dialog-overlay';
      const form = document.createElement('form');
      form.className = 'dialog';
      form.noValidate = false;
      form.setAttribute('role', 'dialog');
      form.setAttribute('aria-modal', 'true');
      form.setAttribute('aria-labelledby', uid + 't');

      const ctl = (f) => {
        const id = `${uid}_${f.id}`;
        if (f.type === 'checkbox') {
          return `<label class="comm-ddi" for="${id}"><input id="${id}" name="${UI.esc(f.id)}" type="checkbox"> <span>${UI.esc(f.label || '')}</span></label>`;
        }
        const common = `id="${id}" name="${UI.esc(f.id)}" class="field${f.mono ? ' code-editor' : ''}"` +
          `${f.required ? ' required' : ''}${f.maxlength ? ` maxlength="${+f.maxlength}"` : ''}` +
          `${f.placeholder ? ` placeholder="${UI.esc(f.placeholder)}"` : ''}` +
          `${f.autocomplete ? ` autocomplete="${UI.esc(f.autocomplete)}"` : ''}`;
        let html;
        if (f.type === 'textarea') html = `<textarea ${common} rows="${f.rows || 6}"></textarea>`;
        else if (f.type === 'select') {
          html = `<select ${common}>${(f.options || []).map(([v, l]) =>
            `<option value="${UI.esc(v)}">${UI.esc(l)}</option>`).join('')}</select>`;
        } else html = `<input ${common} type="${f.type || 'text'}">`;
        return f.label ? `<label class="lbl" for="${id}">${UI.esc(f.label)}</label>${html}` : html;
      };

      form.innerHTML =
        `<h3 id="${uid}t">${UI.esc(title)}</h3>` +
        (message ? `<p class="dialog-msg">${UI.esc(message)}</p>` : '') +
        fields.map(ctl).join('') +
        `<div class="dialog-err" role="alert"></div>` +
        `<div class="dialog-actions">` +
        `<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${UI.esc(okText)}</button>` +
        (hideCancel ? '' : `<button type="button" class="btn" data-cancel>${UI.esc(cancelText)}</button>`) +
        `</div>`;
      overlay.appendChild(form);
      root.appendChild(overlay);

      // القيم الابتدائية تُضبط عبر الخصائص لا عبر HTML (آمن ضد الحقن)
      fields.forEach((f) => {
        const el = form.elements[f.id];
        if (!el) return;
        if (f.type === 'checkbox') el.checked = !!f.value;
        else if (f.value != null) el.value = f.value;
      });

      const done = (val) => {
        overlay.remove();
        if (prev && prev.focus) try { prev.focus(); } catch (_) {}
        resolve(val);
      };
      const readValues = () => {
        const out = {};
        fields.forEach((f) => {
          const el = form.elements[f.id];
          out[f.id] = f.type === 'checkbox' ? !!el.checked : el.value;
        });
        return out;
      };
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const vals = readValues();
        const err = validate ? validate(vals) : '';
        if (err) { form.querySelector('.dialog-err').textContent = err; return; }
        done(fields.length ? vals : {});
      });
      form.querySelector('[data-cancel]')?.addEventListener('click', () => done(null));
      overlay.addEventListener('mousedown', (e) => { if (e.target === overlay && !hideCancel) done(null); });
      overlay.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !hideCancel) { e.stopPropagation(); done(null); }
        if (e.key === 'Tab') { // حصر التركيز داخل الحوار
          const f = [...form.querySelectorAll('input,select,textarea,button')].filter((x) => !x.disabled);
          if (!f.length) return;
          const first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      });
      (form.querySelector('input,textarea,select') || form.querySelector('button')).focus();
    });

  /** صوت تنبيه لطيف عبر Web Audio API (يعمل في المتصفح وWebView دون ملفات خارجية) */
  UI.beep = (kind = 'ok') => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const notes = kind === 'warn' ? [660, 520, 660] : [587.33, 880, 1046.5];
      let t = ctx.currentTime + 0.02;
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = kind === 'warn' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + (idx === notes.length - 1 ? 0.24 : 0.13));
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.26);
        t += 0.12;
      });
      setTimeout(() => { try { ctx.close(); } catch (_) {} }, 1200);
    } catch (_) { /* قد يمنع المتصفح الصوت قبل أول تفاعل */ }
  };

  /** إشعار مباشر داخل التطبيق + إشعار النظام عند السماح + صوت تنبيه */
  UI.notify = (title, body = '', tag = 'alaisai-alert') => {
    UI.beep(tag === 'guard' ? 'warn' : 'ok');
    UI.toast((title ? title + ': ' : '') + body, tag === 'guard' ? 'warn' : 'success', 7000);
    try {
      if (window.Perms && Perms.ln()) {
        Perms.ln().schedule({ notifications: [{ id: Math.floor(Date.now() % 1e8), title: String(title).slice(0, 80), body: String(body).slice(0, 160), schedule: { at: new Date(Date.now() + 200) } }] }).catch(() => {});
        return;
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, { body, tag, lang: 'ar', dir: 'rtl', icon: './assets/images/icon-192.png' })).catch(() => {});
        } else {
          new Notification(title, { body, tag, lang: 'ar', dir: 'rtl', icon: './assets/images/icon-192.png' });
        }
      }
    } catch (_) { /* لا شيء */ }
  };

  UI.confirm = (message, { title = 'تأكيد', okText = 'تأكيد', danger = true } = {}) =>
    UI.dialog({ title, message, okText, danger }).then((v) => !!v);

  UI.prompt = (title, { label = '', value = '', type = 'text', placeholder = '', okText = 'موافق' } = {}) =>
    UI.dialog({ title, okText, fields: [{ id: 'v', label, value, type, placeholder, required: true }] })
      .then((v) => (v ? v.v : null));

  // ---------- السمات ----------
  UI.themePref = 'auto';
  UI.applyTheme = (pref) => {
    UI.themePref = ['auto', 'dark', 'light'].includes(pref) ? pref : 'auto';
    const light = matchMedia('(prefers-color-scheme: light)').matches;
    const t = UI.themePref === 'auto' ? (light ? 'light' : 'dark') : UI.themePref;
    document.documentElement.dataset.theme = t;
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = t === 'light' ? '#e6f0ff' : '#1a1a2e';
    try { localStorage.setItem('alaisai_theme', UI.themePref); } catch (_) {}
  };
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => {
    if (UI.themePref === 'auto') UI.applyTheme('auto');
  });

  /** تحميل سكربت عند الحاجة فقط (يخفّف بدء التشغيل): GitFlash والمنصة لا تُحمَّلان إلا عند فتحهما */
  const loaded = {};
  UI.loadScript = (src) => loaded[src] || (loaded[src] = new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = () => { delete loaded[src]; rej(new Error('تعذّر تحميل ' + src)); }; document.head.appendChild(el); }));
  // ---------- زر العين: إظهار/إخفاء كل حقول كلمة المرور والرموز ----------
  const eyeOne = (inp) => {
    if (inp.dataset.eye) return; inp.dataset.eye = '1';
    const w = document.createElement('span'), rtl = getComputedStyle(inp).direction === 'rtl';
    w.className = 'eye-wrap ' + (rtl ? 'eye-l' : 'eye-r'); inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'eye-btn'; b.textContent = '👁'; b.title = 'إظهار'; b.setAttribute('aria-label', 'إظهار النص'); b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', (e) => { e.preventDefault(); const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.textContent = show ? '🙈' : '👁'; b.title = show ? 'إخفاء' : 'إظهار'; b.setAttribute('aria-label', show ? 'إخفاء النص' : 'إظهار النص'); b.setAttribute('aria-pressed', String(show)); inp.focus(); });
    w.appendChild(b);
  };
  /** سحب للتحديث باللمس: عند بداية القائمة اسحب للأسفل فيدور المؤشر ثم تُنفَّذ fn (مثلاً إعادة تحميل المحتوى) */
  UI.pullRefresh = (el, fn) => {
    if (!el || el._pr || typeof fn !== 'function') return; el._pr = 1; el.style.overscrollBehaviorY = 'contain';
    let y0 = 0, dy = 0, on = false, busy = false, ind = null; const TH = 80;
    const mk = () => { if (!ind) { ind = document.createElement('div'); ind.className = 'pr-ind'; ind.setAttribute('aria-hidden', 'true'); ind.textContent = '⟳'; document.body.appendChild(ind); } return ind; };
    const hide = () => { if (ind) { ind.classList.remove('on', 'spin'); ind.style.transform = ''; } };
    el.addEventListener('touchstart', (e) => { if (busy || e.touches.length !== 1 || el.scrollTop > 0) { on = false; return; } y0 = e.touches[0].clientY; dy = 0; on = true; }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (!on) return; dy = e.touches[0].clientY - y0;
      if (dy <= 0 || el.scrollTop > 0) { on = false; hide(); return; }
      if (dy > 12 && e.cancelable) e.preventDefault();
      const i = mk(), r = el.getBoundingClientRect(), y = Math.min(dy * 0.5, 64); i.style.top = Math.max(8, r.top + 6) + 'px'; i.style.transform = 'translateY(' + y + 'px) rotate(' + dy * 3 + 'deg)'; i.style.setProperty('--pr-y', y + 'px'); i.classList.add('on');
    }, { passive: false });
    const end = async () => {
      if (!on) return; on = false; if (dy < TH || busy) return hide();
      busy = true; const i = mk(); i.style.transform = 'translateY(48px)'; i.style.setProperty('--pr-y', '48px'); i.classList.add('on', 'spin');
      try { await fn(); } catch (_) { /* تُعالج الأخطاء داخل fn */ } finally { busy = false; hide(); }
    };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', () => { on = false; hide(); });
  };
  UI.eyes = (root) => (root || document).querySelectorAll('input[type=password]').forEach(eyeOne);
  // إتاحة الوصول: يربط كل <label> بالحقل الذي يليه مباشرة (for/id) ويسمّي الحقول التي بلا تسمية من placeholder،
  // حتى تقرأها قارئات الشاشة دون تعديل عشرات القوالب. لا يمسّ ما رُبط يدوياً.
  let lbSeq = 0;
  UI.labels = (root) => {
    const r = root || document;
    r.querySelectorAll('label:not([for])').forEach((l) => {
      if (l.querySelector('input,select,textarea')) return;
      const c = l.nextElementSibling;
      if (!c || !/^(INPUT|SELECT|TEXTAREA)$/.test(c.tagName) || c.type === 'hidden') return;
      if (!c.id) c.id = 'lb' + (++lbSeq);
      if (!document.querySelector('label[for="' + c.id + '"]')) l.htmlFor = c.id;
    });
    r.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([aria-label]),textarea:not([aria-label]),select:not([aria-label])').forEach((c) => {
      if (c.labels && c.labels.length) return;
      const t = c.getAttribute('placeholder') || c.getAttribute('title') || c.getAttribute('name');
      if (t) c.setAttribute('aria-label', t);
    });
  };
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.documentElement) {
    // eyes متزامنة كما كانت (تنقل الحقل داخل غلاف، فتأخيرها قد يُضيّع ما كتبه المستخدم)؛ labels لا تنقل عقداً فتُؤجَّل لإطار واحد
    let q = 0; const tick = () => { q = 0; UI.labels(); };
    new MutationObserver(() => { UI.eyes(); if (!q) q = requestAnimationFrame(tick); }).observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => { UI.eyes(); tick(); });
  }
  /** أقسام ثقيلة تُطوى افتراضياً وتُفتح بالضغط على عنوانها («عرض/إخفاء»)؛ حالة كل قسم تبقى طوال الجلسة رغم إعادة الرسم */
  UI._fold = {};
  const FOLD = ['مستحقاتي كصانع محتوى', 'باقات اشتراك العيسائي برو', 'حدود التحويل بين المحافظ', 'نسخة احتياطية للحسابات', 'إشعارات أندرويد', 'نسخ الخادم اليومية', 'أجهزة الاختبار', 'تخزين الملفات والفيديو'];
  UI.autoFold = (root) => {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('.ctl-card:not([data-folded])').forEach((card) => {
      const hd = card.firstElementChild; if (!hd || !/^(STRONG|DIV)$/.test(hd.tagName)) return;
      const t = (hd.textContent || '').trim(), k = FOLD.find((x) => t.includes(x)); if (!k) return;
      const nodes = [...card.childNodes], d = document.createElement('details'), s = document.createElement('summary');
      d.className = 'ui-fold'; d.dataset.fold = k; d.open = !!UI._fold[k]; s.appendChild(hd); d.appendChild(s); nodes.slice(1).forEach((n) => d.appendChild(n)); card.appendChild(d); card.dataset.folded = '1';
    });
  };
  document.addEventListener('toggle', (e) => { const d = e.target; if (d && d.matches && d.matches('details[data-fold]')) UI._fold[d.dataset.fold] = d.open; }, true);
  /** يعطّل الزر ويُظهر «جارٍ…» حتى ينتهي الطلب فلا يظن المستخدم أنه معطّل ولا ينقر مرتين */
  UI.busy = async (btn, text, fn) => {
    if (!btn || btn.dataset.busy) return;
    const old = btn.innerHTML; btn.dataset.busy = '1'; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = '⏳ ' + text;
    try { return await fn(); } finally { delete btn.dataset.busy; if (btn.isConnected) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = old; } }
  };
  window.UI = UI;
})();
