/* الأصدقاء المباشر (يُحمَّل مع المنصة عند الحاجة): «متصل الآن» و«يكتب الآن» ومحادثة نصية ومقاطع صوتية بين الأصدقاء فقط.
 * الحالة تُرسل نبضة خفيفة كل 25 ثانية والمنصة مفتوحة؛ ويمكن إخفاء حالتك (بالمقابل لا ترى حالة الآخرين). المحادثات تُحذف بعد 90 يوماً.
 * المكالمات المباشرة غير مضمَّنة (تحتاج خادم وسيط TURN)، والمقاطع الصوتية بديلها العملي. */
(function () {
  'use strict';
  if (window.Chat) return;
  const E = (s) => UI.esc(String(s == null ? '' : s));
  const CSS = `.chat-row{display:flex;gap:10px;align-items:center;padding:10px;border-radius:12px;cursor:pointer;border:1px solid transparent}.chat-row:hover,.chat-row:focus-visible{background:rgba(124,58,237,.1);border-color:rgba(124,58,237,.25)}
.chat-dot{width:10px;height:10px;border-radius:50%;background:#9ca3af;display:inline-block;margin-inline-end:4px}.chat-dot.on{background:#10b981;box-shadow:0 0 0 3px rgba(16,185,129,.25)}
.chat-un{background:#ef4444;color:#fff;border-radius:999px;min-width:20px;height:20px;display:inline-grid;place-items:center;font-size:.75rem;padding:0 5px}
.comm-tab{position:relative}.comm-tab .chat-un{position:absolute;top:2px;inset-inline-end:14px;min-width:16px;height:16px;font-size:.65rem}
.chat-head{display:flex;gap:8px;align-items:center;position:sticky;top:0;z-index:3;background:var(--panel,#fff);padding:6px 0;border-bottom:1px solid var(--border,#ddd)}
.chat-msgs{display:flex;flex-direction:column;gap:6px;padding:10px 2px;min-height:40vh}
.chat-m{max-width:82%;padding:7px 11px;border-radius:14px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;position:relative}.chat-m.me{align-self:flex-start;background:var(--accent,#2563eb);color:#fff;border-end-start-radius:4px}.chat-m.th{align-self:flex-end;background:rgba(124,58,237,.14);border:1px solid rgba(124,58,237,.25);border-end-end-radius:4px}
.chat-m small{display:block;opacity:.75;font-size:.7rem;margin-top:2px}.chat-m.tmp{opacity:.6}.chat-x{position:absolute;inset-block-start:-8px;inset-inline-end:-6px;border:0;border-radius:50%;width:20px;height:20px;font-size:.7rem;background:rgba(0,0,0,.55);color:#fff;cursor:pointer;display:none}.chat-m:hover .chat-x,.chat-m:focus-within .chat-x{display:block}
.chat-in{display:flex;gap:6px;align-items:flex-end;position:sticky;bottom:0;background:var(--panel,#fff);padding:8px 0;border-top:1px solid var(--border,#ddd)}.chat-in textarea{flex:1;min-height:42px;max-height:110px;resize:none;border:1px solid var(--border,#ccc);border-radius:12px;padding:9px 12px;background:transparent;color:inherit;font:inherit}
.chat-ic{width:44px;height:44px;border-radius:12px;border:1px solid var(--border,#ccc);background:transparent;color:inherit;cursor:pointer;font-size:1.15rem}.chat-ic.go{background:var(--accent,#2563eb);color:#fff;border-color:transparent}.chat-ic:disabled{opacity:.5}
.chat-rec{flex:1;display:flex;align-items:center;gap:10px;padding:0 6px}.chat-rec i{width:12px;height:12px;border-radius:50%;background:#ef4444;animation:chat-p 1s infinite}.chat-rec.paused i{animation:none;background:#f59e0b}@keyframes chat-p{50%{opacity:.25}}@media (prefers-reduced-motion:reduce){.chat-rec i{animation:none}}
.chat-vp{border:0;border-radius:999px;padding:6px 12px;cursor:pointer;font:inherit;background:rgba(255,255,255,.2);color:inherit}.chat-m.th .chat-vp{background:rgba(124,58,237,.2)}
.chat-note{font-size:.8rem;opacity:.75;min-height:1.2em}`;
  const C = () => window.Community;
  const fmtT = (t) => new Date(t).toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' });
  const fmtD = (t) => new Date(t).toLocaleDateString('ar', { month: 'short', day: 'numeric' });
  const ago = (t) => { if (!t) return ''; const d = Date.now() - t; return d < 36e5 * 20 && new Date(t).toDateString() === new Date().toDateString() ? 'آخر ظهور اليوم ' + fmtT(t) : 'آخر ظهور ' + fmtD(t) + ' ' + fmtT(t); };
  const Chat = {
    cur: null, friends: [], online: new Set(), seen: {}, unread: {}, hide: false, last: 0, readUpTo: 0, timer: 0, pt: 0, typ: 0, tTimer: 0, _toasted: 0,
    css() { if (!document.getElementById('chat-css')) { const s = document.createElement('style'); s.id = 'chat-css'; s.textContent = CSS; document.head.appendChild(s); } },
    ok() { return !!(C() && C().sheet && C().st.user && C().api()); },
    total() { return Object.values(this.unread).reduce((s, n) => s + n, 0); },

    // ---------- النبضة العامة (الحضور وغير المقروء) ----------
    start() { if (this.pt || !this.ok()) return; this.css(); this.beat(); this.pt = setInterval(() => { if (!document.hidden) this.beat(); }, 25000); },
    /** تُستدعى عند إغلاق المنصة: توقف النبض والمحادثة */
    stop() { clearInterval(this.pt); this.pt = 0; this.cur = null; this.leave(); },
    async beat(body) {
      if (!this.ok() || navigator.onLine === false) return null; const r = await C().call('/v1/pulse', { method: 'POST', body: body || {} }); if (!r || r.error) return null;
      const prev = this.total(); this.online = new Set(r.online || []); this.seen = r.seen || {}; this.unread = r.unread || {}; this.hide = !!r.hide;
      C().nav(); if (this.total() > prev && !(C().view === 'chat' && this.cur)) UI.toast('💬 لديك رسالة جديدة من صديق', 'info', 3500);
      if (C().view === 'chat' && !this.cur) this.paintList(); return r;
    },

    // ---------- الواجهة ----------
    open(id) { const f = this.friends.find((x) => x.id === +id) || { id: +id, name: 'صديق' }; this.cur = f; this.last = 0; this.readUpTo = 0; C().go('chat'); },
    view(b) { this.css(); this.start(); b.onclick = (e) => this.click(e); b.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.chat-row')) { e.preventDefault(); this.click(e); } }; if (this.cur) return this.conv(b); this.leave(); b.innerHTML = '<div id="chat-list"></div>'; this.loadFriends(); this.paintList(); },
    async loadFriends() { const r = await C().call('/v1/friends'); if (r && r.friends) { this.friends = r.friends; if (C().view === 'chat' && !this.cur) this.paintList(); } },
    paintList() {
      const h = document.getElementById('chat-list'); if (!h) return; const on = this.friends.filter((f) => this.online.has(f.id));
      const rows = this.friends.slice().sort((a, b) => (this.online.has(b.id) - this.online.has(a.id)) || ((this.unread[b.id] || 0) - (this.unread[a.id] || 0))).map((f) => {
        const o = this.online.has(f.id), u = this.unread[f.id] || 0;
        return `<div class="chat-row" role="button" tabindex="0" data-ch="open" data-id="${f.id}" aria-label="محادثة ${E(f.name)}">${C().av(f)}<span class="grow"><strong>${E(f.name)}</strong><br><small class="muted"><span class="chat-dot${o ? ' on' : ''}" aria-hidden="true"></span>${o ? 'متصل الآن' : (this.seen[f.id] ? E(ago(this.seen[f.id])) : 'غير متصل')}</small></span>${u ? `<span class="chat-un" aria-label="${u} غير مقروءة">${u}</span>` : ''}</div>`;
      }).join('');
      h.innerHTML = `<div class="ctl-card"><strong>💬 الأصدقاء</strong> <span class="muted sm">🟢 ${on.length} متصل الآن</span><p class="muted sm">محادثة نصية ومقاطع صوتية مع أصدقائك فقط. تُحذف المحادثات تلقائياً بعد 90 يوماً. أضف أصدقاء من صفحة أي مستخدم (🤝 طلب صداقة).</p>
<label class="sm"><input type="checkbox" data-ch="hide" ${this.hide ? 'checked' : ''}> إخفاء حالة اتصالي (فلا تظهر لهم حالتي ولا أرى حالتهم)</label></div>${rows || '<div class="comm-empty"><div class="ico" aria-hidden="true">🤝</div><strong>لا أصدقاء بعد</strong><p class="muted">افتح صفحة مستخدم من المنشورات واضغط «طلب صداقة»، وبعد القبول تبدأون المحادثة هنا.</p></div>'}`;
    },
    leave() { clearTimeout(this.timer); this.timer = 0; this.stopRec(true); if (window.Nav) Nav.sync('chat-conv', false); },
    close() { this.cur = null; this.leave(); if (C() && C().sheet && C().view === 'chat') C().render(); },

    conv(b) {
      const f = this.cur; this.last = 0; this.readUpTo = 0;
      if (window.Nav) Nav.sync('chat-conv', true, () => { this.cur = null; this.leave(); if (C().sheet) C().render(); return true; });
      b.innerHTML = `<div class="chat-head"><button class="btn btn-sm" data-ch="back" aria-label="رجوع للأصدقاء">→</button>${C().av(f)}<span class="grow"><strong>${E(f.name)}</strong><br><small class="chat-note" id="chat-st" role="status" aria-live="polite"></small></span></div><div class="chat-msgs" id="chat-msgs" aria-live="polite"></div>
<div class="chat-in" id="chat-in"><button class="chat-ic" data-ch="rec" aria-label="تسجيل مقطع صوتي" title="تسجيل مقطع صوتي">🎙</button><textarea id="chat-tx" rows="1" maxlength="1000" placeholder="اكتب رسالة…" aria-label="رسالتك"></textarea><button class="chat-ic go" data-ch="send" aria-label="إرسال">➤</button></div>`;
      const ta = b.querySelector('#chat-tx'); ta.addEventListener('input', () => { this.typ = 1; clearTimeout(this.tTimer); this.tTimer = setTimeout(() => { if (this.typ === 1) this.typ = 0; }, 4000); });
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.send(); } });
      this.tick(); ta.focus();
    },
    async tick() {
      clearTimeout(this.timer); this.timer = 0; const f = this.cur; if (!f || !this.ok() || C().view !== 'chat') return;
      if (!document.hidden && navigator.onLine !== false) {
        const r = await C().call('/v1/dm?with=' + f.id + '&after=' + this.last + '&typing=' + this.typ);
        if (this.cur !== f) return;
        if (r && r.msgs) { this.paintMsgs(r.msgs, r.readUpTo); const st = document.getElementById('chat-st'); if (st) st.textContent = r.typing === 2 ? '🎙 يسجّل مقطعاً صوتياً…' : r.typing === 1 ? '✍️ يكتب الآن…' : r.online ? '🟢 متصل الآن' : (r.seen ? ago(r.seen) : ''); }
        else if (r && r.error) { const st = document.getElementById('chat-st'); if (st) st.textContent = r.error; }
      }
      this.timer = setTimeout(() => this.tick(), this.typ ? 1500 : 2800);
    },
    paintMsgs(msgs, readUpTo) {
      const box = document.getElementById('chat-msgs'); if (!box) return; const me = C().st.user.id, near = box.parentElement && (box.parentElement.scrollHeight - box.parentElement.scrollTop - box.parentElement.clientHeight < 160);
      if (readUpTo != null) this.readUpTo = readUpTo;
      let day = box.dataset.day || '';
      for (const m of msgs) {
        if (box.querySelector('[data-mid="' + m.id + '"]')) continue; box.querySelectorAll('.tmp').forEach((x) => x.remove());
        const d = new Date(m.ts).toDateString(); if (d !== day) { day = d; box.dataset.day = d; box.insertAdjacentHTML('beforeend', `<p class="muted sm" style="text-align:center">${E(fmtD(m.ts))}</p>`); }
        const mine = m.from === me;
        box.insertAdjacentHTML('beforeend', `<div class="chat-m ${mine ? 'me' : 'th'}" data-mid="${m.id}">${m.f ? this.voice(m.f) : ''}${m.text ? E(m.text) : ''}<small>${fmtT(m.ts)}${mine ? ' <span data-rd>✓</span>' : ''}</small>${mine ? `<button class="chat-x" data-ch="del" data-id="${m.id}" aria-label="حذف الرسالة">✕</button>` : ''}</div>`);
        this.last = Math.max(this.last, m.id);
      }
      box.querySelectorAll('.chat-m.me').forEach((el) => { const r = el.querySelector('[data-rd]'); if (r) r.textContent = +el.dataset.mid <= this.readUpTo ? '✓✓' : '✓'; });
      if (msgs.length && (near || !this._sc)) { this._sc = 1; const p = box.parentElement; p.scrollTop = p.scrollHeight; }
    },
    voice(f) { const s = f.dur ? ' ' + Math.floor(f.dur / 60) + ':' + String(f.dur % 60).padStart(2, '0') : ''; return `<button type="button" class="chat-vp" data-ch="play" data-f="${E(f.id)}" data-mode="${E(f.mode)}" data-size="${+f.size || 0}" data-type="${E(f.type)}" aria-label="تشغيل المقطع الصوتي">▶ 🎙${s}</button>`; },
    async play(btn) {
      if (this.au && this.au.dataset.f === btn.dataset.f) { if (this.au.paused) this.au.play(); else this.au.pause(); return; }
      if (this.au) { this.au.pause(); const pb = document.querySelector('.chat-vp[data-f="' + this.au.dataset.f + '"]'); if (pb) pb.textContent = pb.dataset.l || pb.textContent; }
      try {
        btn.dataset.l = btn.textContent; btn.textContent = '⏳'; let u = this.urls && this.urls[btn.dataset.f];
        if (!u) { this.urls = this.urls || {}; if (btn.dataset.mode === 'r2' && C().base()) u = C().base() + '/v1/files/' + btn.dataset.f; else u = URL.createObjectURL(await C().fetchFile(btn.dataset.f, { mode: 'd1', chunks: Math.ceil((+btn.dataset.size || 1) / 262144), type: btn.dataset.type })); this.urls[btn.dataset.f] = u; }
        const a = new Audio(u); a.dataset.f = btn.dataset.f; this.au = a; a.onended = a.onpause = () => { btn.textContent = btn.dataset.l; }; a.onplay = () => { btn.textContent = '⏸ 🎙'; }; await a.play();
      } catch (_) { btn.textContent = btn.dataset.l || '▶'; UI.toast('تعذّر تشغيل المقطع', 'error'); }
    },
    async send(extra) {
      const f = this.cur, ta = document.getElementById('chat-tx'); if (!f) return; const text = extra ? '' : (ta ? ta.value.trim() : ''); if (!text && !extra) return;
      if (navigator.onLine === false) return UI.toast('📡 لا اتصال بالإنترنت؛ أعد المحاولة عند عودته', 'warn');
      if (ta && !extra) { ta.value = ''; this.typ = 0; }
      const box = document.getElementById('chat-msgs'); if (box && text) { box.insertAdjacentHTML('beforeend', `<div class="chat-m me tmp">${E(text)}<small>⏳</small></div>`); box.parentElement.scrollTop = box.parentElement.scrollHeight; }
      const r = await C().call('/v1/dm', { method: 'POST', body: Object.assign({ to: f.id, text }, extra || {}) });
      if (!r || !r.ok) { document.querySelectorAll('#chat-msgs .tmp').forEach((x) => x.remove()); if (ta && text) ta.value = text; return UI.toast(r && r.error === 'rate' ? 'أرسلت رسائل كثيرة، انتظر قليلاً' : (r && r.error) || 'تعذّر الإرسال', 'error'); }
      this._sc = 0; this.tick();
    },

    // ---------- تسجيل المقاطع الصوتية ----------
    async startRec() {
      if (this.rec) return; if (!navigator.mediaDevices || !window.MediaRecorder) return UI.toast('متصفحك لا يدعم تسجيل الصوت', 'warn');
      let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (_) { return UI.toast('اسمح للتطبيق باستخدام الميكروفون لتسجيل مقطع', 'warn', 4500); }
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined), parts = []; this.typ = 2; let cancel = false;
      mr.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
      const r0 = { acc: 0, seg: Date.now(), paused: false };
      mr.onstop = async () => {
        stream.getTracks().forEach((x) => x.stop()); clearInterval(this.rt); this.typ = 0; this.rec = null; this.paintIn(false); if (cancel || !parts.length) return;
        const base = (mr.mimeType || mime || 'audio/webm').split(';')[0], dur = Math.round(this.recMs(r0) / 1000); if (dur < 1) return UI.toast('المقطع قصير جداً', 'warn');
        const file = new File(parts, 'voice-' + Date.now() + (base.includes('mp4') ? '.m4a' : base.includes('ogg') ? '.ogg' : '.webm'), { type: base });
        if (file.size > 4 * 1048576) return UI.toast('المقطع كبير (الحد 4 م.ب)', 'warn');
        UI.toast('⏳ جارٍ إرسال المقطع…', 'info', 2500);
        try { const att = await C().upload(file); await this.send({ fid: att.id, dur }); } catch (e) { UI.toast((e && e.message) || 'تعذّر إرسال المقطع', 'error'); }
      };
      this.rec = Object.assign(r0, { mr, cancel: () => { cancel = true; } }); mr.start(); this.paintIn(true);
      this.rt = setInterval(() => { const s = Math.floor(this.recMs(r0) / 1000), el = document.getElementById('chat-rt'); if (el) el.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (s >= 120) this.stopRec(false); }, 500);
    },
    /** مدة التسجيل الفعلية (دون فترات الإيقاف المؤقت) */
    recMs(r) { return r.acc + (r.paused ? 0 : Date.now() - r.seg); },
    /** إيقاف مؤقت/استئناف التسجيل الصوتي: المقطع يبقى واحداً ولا تُحتسب فترة الإيقاف */
    pauseRec() {
      const r = this.rec; if (!r || typeof r.mr.pause !== 'function' || !['recording', 'paused'].includes(r.mr.state)) return;
      try {
        if (!r.paused) { r.mr.pause(); r.acc += Date.now() - r.seg; r.paused = true; this.typ = 0; } else { r.mr.resume(); r.seg = Date.now(); r.paused = false; this.typ = 2; }
      } catch (_) { return UI.toast('تعذّر إيقاف التسجيل مؤقتاً', 'warn'); }
      const b = document.querySelector('[data-ch=rpause]'), w = document.querySelector('.chat-rec');
      if (b) { b.textContent = r.paused ? '🎙' : '⏸'; b.setAttribute('aria-label', r.paused ? 'استئناف التسجيل' : 'إيقاف التسجيل مؤقتاً'); b.title = b.getAttribute('aria-label'); }
      if (w) { w.classList.toggle('paused', r.paused); const sp = w.querySelector('span'); if (sp) sp.textContent = r.paused ? 'متوقف مؤقتاً' : 'يسجّل…'; }
    },
    stopRec(cancel) { const r = this.rec; if (!r) return; if (cancel) r.cancel(); try { r.mr.stop(); } catch (_) { /* لا شيء */ } },
    paintIn(rec) {
      const w = document.getElementById('chat-in'); if (!w) return;
      w.innerHTML = rec ? '<button class="chat-ic" data-ch="rx" aria-label="إلغاء التسجيل">🗑</button><div class="chat-rec" role="status"><i aria-hidden="true"></i><span>يسجّل…</span><b id="chat-rt">0:00</b></div>' + (this.rec && typeof this.rec.mr.pause === 'function' ? '<button class="chat-ic" data-ch="rpause" aria-label="إيقاف التسجيل مؤقتاً" title="إيقاف التسجيل مؤقتاً">⏸</button>' : '') + '<button class="chat-ic go" data-ch="rsend" aria-label="إرسال المقطع">➤</button>'
        : '<button class="chat-ic" data-ch="rec" aria-label="تسجيل مقطع صوتي" title="تسجيل مقطع صوتي">🎙</button><textarea id="chat-tx" rows="1" maxlength="1000" placeholder="اكتب رسالة…" aria-label="رسالتك"></textarea><button class="chat-ic go" data-ch="send" aria-label="إرسال">➤</button>';
      const ta = document.getElementById('chat-tx'); if (ta) { ta.addEventListener('input', () => { this.typ = 1; clearTimeout(this.tTimer); this.tTimer = setTimeout(() => { if (this.typ === 1) this.typ = 0; }, 4000); }); ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.send(); } }); }
    },

    async click(e) {
      const b = e.target.closest('[data-ch]'); if (!b) return; const a = b.dataset.ch;
      if (a === 'open') return this.open(+b.dataset.id);
      if (a === 'back') { this.cur = null; this.leave(); return C().render(); }
      if (a === 'hide') { const r = await this.beat({ hide: b.checked }); if (!r) { b.checked = !b.checked; UI.toast('تعذّر تحديث الخصوصية', 'error'); } else UI.toast(this.hide ? '🙈 حالتك مخفية الآن' : '👁 حالتك ظاهرة لأصدقائك', 'success'); return; }
      if (a === 'send') return this.send(); if (a === 'rec') return this.startRec(); if (a === 'rpause') return this.pauseRec(); if (a === 'rx') return this.stopRec(true); if (a === 'rsend') return this.stopRec(false);
      if (a === 'play') return this.play(b);
      if (a === 'del') { if (!(await UI.confirm('حذف هذه الرسالة عند الطرفين؟', { okText: 'حذف' }))) return; const r = await C().call('/v1/dm/' + b.dataset.id, { method: 'DELETE' }); if (r && r.ok) { const el = document.querySelector('[data-mid="' + b.dataset.id + '"]'); if (el) el.remove(); } else UI.toast('تعذّر الحذف', 'error'); }
    },
  };
  window.Chat = Chat;
})();
