/* المنظومة الاقتصادية والمالية في العيسائي برو:
 * المحفظة والنقاط، الشحن بكروت 9 أرقام ووسائل الدفع، الهدايا وعمولة المنصة القابلة للتعديل،
 * إعلانات المكافآت مع رفع فيديو من الجهاز (IndexedDB) أو رابط، الترويج والاستهداف، القنوات المدفوعة،
 * متجر الإضافات بعمولة، ولوحة تحكم المالك (6 أقسام + طباعة الكروت A4).
 * يعمل بالكامل محلياً عبر Store + IndexedDB مع احترام السمات (داكن/فاتح) وتهريب النصوص عبر UI.esc. */
(function () {
  'use strict';
  const E = UI.esc;
  const K = 'commerce';
  const MEDIA_DB = 'alaisai_eco_media';
  const MEDIA_STORE = 'videos';
  const BTN_SM = 'btn btn-sm';
  const MSG_NO_BAL = '⚠️ الرصيد غير كافٍ.';
  const MSG_SAVED = '✅ تم الحفظ';
  const LBL_PRICE = 'السعر ($)';

  const FREE_NAME = 'الباقة المجانية';
  const FREE_PLAN = { id: 'sub-free', name: FREE_NAME, price: 0, badge: 'مفعلة حالياً', tone: 'ok', features: ['تصفح المنصة والمجموعات والنشر الفوري', 'إمكانية ربح هدايا عبر مشاهدة الإعلانات'] };

  const DEFAULT_STATE = () => ({
    xferMax: 100,
    xferDaily: 200,
    ownerAudit: [],
    ownerBackups: [],
    ownerPush: null,
    ownerAlerts: 0,
    showAudit: false,
    walletId: 0,
    agentLevels: ['الدولة', 'المحافظة', 'المديرية', 'العزلة', 'الشارع'],
    bulkRules: [],
    ownerAgents: [],
    vault: [],
    autoCharge: false,
    userBalance: 0,
    userEarn: 0,
    minPayout: 5,
    signedIn: false,
    myPayouts: [],
    ownerSummary: null,
    ownerPayouts: [],
    ownerProfit: 0,
    creatorsEscrow: 0,
    platformCommissionPct: 25,
    addonCommissionPct: 20,
    selectedPayMethodId: '',
    ownerSub: 'cards-gen',
    sheetCols: 4,
    userGiftInventory: [],
    generatedVoucherCards: [],
    geoTargets: [
      { id: 'geo-1', name: 'منصة العيسائي برو العامة (كافة المستخدمين)', type: 'منصة عامة', note: '' },
      { id: 'geo-2', name: 'كل اليمن', type: 'دولة', note: '' },
      { id: 'geo-3', name: 'محافظة تعز', type: 'محافظة', note: '' },
      { id: 'geo-4', name: 'مديرية سامع - تعز', type: 'مديرية', note: '' },
      { id: 'geo-5', name: 'أمانة العاصمة صنعاء', type: 'محافظة', note: '' },
      { id: 'geo-6', name: 'محافظة عدن', type: 'محافظة', note: '' },
      { id: 'geo-7', name: 'إضافة: دفتر ديون التجار Pro', type: 'إضافة', note: '' },
      { id: 'geo-8', name: 'المغتربين ودول الخليج', type: 'نطاق إقليمي', note: '' }
    ],
    giftsCatalog: [
      { id: 'g-1', icon: '🌹', name: 'وردة تقدير', price: 0.50 },
      { id: 'g-2', icon: '❤️', name: 'قلب الدعم', price: 0.25 },
      { id: 'g-3', icon: '☕', name: 'قهوة المبرمج', price: 1.00 },
      { id: 'g-4', icon: '👏', name: 'تصفيق حار', price: 1.50 },
      { id: 'g-5', icon: '🔥', name: 'شعلة الحماس', price: 2.00 },
      { id: 'g-6', icon: '💎', name: 'ألماسة زرقاء', price: 3.00 },
      { id: 'g-7', icon: '🏆', name: 'درع الإبداع', price: 5.00 },
      { id: 'g-8', icon: '👑', name: 'تاج الملك', price: 10.00 },
      { id: 'g-9', icon: '🚀', name: 'صاروخ الانطلاق', price: 15.00 },
      { id: 'g-10', icon: '🦁', name: 'أسد المنصة', price: 25.00 },
      { id: 'g-11', icon: '🏎️', name: 'سيارة فارهة', price: 50.00 },
      { id: 'g-12', icon: '🌌', name: 'مجرة العيسائي', price: 100.00 }
    ],
    paymentMethods: [],
    cardPackages: [
      { id: 'cp-1', name: 'باقة البداية', price: 1.00, size: '100 نقطة', duration: '30 يوم' },
      { id: 'cp-2', name: 'باقة التوفير', price: 2.00, size: '220 نقطة', duration: '30 يوم' },
      { id: 'cp-3', name: 'الباقة الذهبية', price: 5.00, size: '550 نقطة', duration: '90 يوم' },
      { id: 'cp-4', name: 'باقة التجار', price: 10.00, size: '1,150 نقطة', duration: '180 يوم' },
      { id: 'cp-5', name: 'باقة VIP السنوية', price: 25.00, size: '3,000 نقطة', duration: '365 يوم' }
    ],
    rewardedAds: [],
    subscriptionPlans: [
      {
        id: 'sub-free', name: 'الباقة المجانية', price: 0, badge: 'مفعلة حالياً', tone: 'ok',
        features: ['تصفح المنصة والمجموعات والنشر الفوري', 'مساحة العيسائي كلاود: 500 ميجابايت', 'إمكانية ربح هدايا عبر مشاهدة الإعلانات']
      },
      {
        id: 'sub-vip', name: 'باقة العيسائي VIP (شهري)', price: 3.00, badge: 'الأكثر شعبية', tone: 'warn',
        features: ['شارة التوثيق الذهبية بجانب الاسم', 'مساحة العيسائي كلاود 20 غيغابايت', 'نشر متزامن لفيسبوك والإضافات بضغطة زر', 'تصفح خالٍ تماماً من الإعلانات']
      },
      {
        id: 'sub-biz', name: 'باقة الأعمال والقنوات (شهري)', price: 8.00, badge: 'للمشاريع', tone: 'info',
        features: ['إنشاء قنوات ومجموعات مدفوعة للمشتركين', 'مساحة كلاود 100 غيغابايت + نسخ احتياطي', 'رصيد إعلاني مجاني بقيمة 2$ شهرياً']
      }
    ],
    activePlans: [FREE_NAME],
    vipChannels: [
      {
        id: 'ch-vip-legal', icon: '⚖️', name: 'قناة الاستشارات والصياغة القانونية VIP',
        price: 2.00, unit: 'شهر', desc: 'نماذج الدعاوى، المذكرات القانونية، والاستشارات المتخصصة.', joined: false
      }
    ],
    adPackages: [
      { id: 'ap-1', name: 'باقة التاجر المحلي (أسبوع)', price: 5.00, desc: 'ظهور في الموجز العام' },
      { id: 'ap-2', name: 'باقة الانتشار السريع (أسبوع)', price: 12.00, desc: 'تثبيت أعلى الموجز + إشعار' },
      { id: 'ap-3', name: 'باقة العلامة التجارية (أسبوع)', price: 20.00, desc: 'واجهة التطبيق + كافة الإضافات' }
    ],
    activeAds: [],
    addonsCatalog: [],
    ledgerEntries: [],
  });

  const ARR_KEYS = [
    'userGiftInventory', 'generatedVoucherCards', 'geoTargets', 'giftsCatalog',
    'paymentMethods', 'cardPackages', 'rewardedAds', 'subscriptionPlans',
    'activePlans', 'vipChannels', 'adPackages', 'activeAds', 'addonsCatalog', 'ledgerEntries', 'myPayouts', 'ownerPayouts'
  ];

  const okVideoUrl = (u) => /^(https:\/\/[^\s"'<>]{4,500}|data:video\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+|blob:.+)$/i.test(String(u || '').trim());
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  // ---------- مخزن وسائط الفيديو المحلي (IndexedDB منفصل حتى لا يتضخم Store) ----------
  const MediaStore = {
    _db: null,
    _mem: new Map(),
    _urls: new Map(),
    open() {
      if (this._db) return Promise.resolve(this._db);
      if (typeof indexedDB === 'undefined') return Promise.resolve(null);
      return new Promise((res) => {
        try {
          const req = indexedDB.open(MEDIA_DB, 1);
          req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains(MEDIA_STORE)) req.result.createObjectStore(MEDIA_STORE);
          };
          req.onsuccess = () => { this._db = req.result; res(this._db); };
          req.onerror = () => res(null);
        } catch (_) { res(null); }
      });
    },
    async put(key, blob) {
      this.revoke(key);
      this._mem.set(key, blob);
      const db = await this.open();
      if (!db) return;
      return new Promise((res) => {
        try {
          const tx = db.transaction(MEDIA_STORE, 'readwrite');
          tx.objectStore(MEDIA_STORE).put(blob, key);
          tx.oncomplete = () => res();
          tx.onerror = tx.onabort = () => res();
        } catch (_) { res(); }
      });
    },
    async getBlob(key) {
      if (!key) return null;
      if (this._mem.has(key)) return this._mem.get(key);
      const db = await this.open();
      if (!db) return null;
      return new Promise((res) => {
        try {
          const req = db.transaction(MEDIA_STORE).objectStore(MEDIA_STORE).get(key);
          req.onsuccess = () => {
            const b = req.result || null;
            if (b) this._mem.set(key, b);
            res(b);
          };
          req.onerror = () => res(null);
        } catch (_) { res(null); }
      });
    },
    async urlFor(key) {
      if (!key) return '';
      if (this._urls.has(key)) return this._urls.get(key);
      const b = await this.getBlob(key);
      if (!b || typeof URL === 'undefined' || !URL.createObjectURL) return '';
      const u = URL.createObjectURL(b);
      this._urls.set(key, u);
      return u;
    },
    revoke(key) {
      const u = this._urls.get(key);
      if (u && typeof URL !== 'undefined' && URL.revokeObjectURL) {
        try { URL.revokeObjectURL(u); } catch (_) { /* تجاهل إلغاء الرابط */ }
      }
      this._urls.delete(key);
    },
    async del(key) {
      this.revoke(key);
      this._mem.delete(key);
      const db = await this.open();
      if (!db) return;
      return new Promise((res) => {
        try {
          const tx = db.transaction(MEDIA_STORE, 'readwrite');
          tx.objectStore(MEDIA_STORE).delete(key);
          tx.oncomplete = () => res();
          tx.onerror = tx.onabort = () => res();
        } catch (_) { res(); }
      });
    }
  };

  const _crudBtns = (prefix, id) => {
    const eid = E(id);
    return '<td class="eco-nowrap">'
      + `<button type="button" class="${BTN_SM}" data-eco="${prefix}-modal" data-id="${eid}" aria-label="تعديل">✏️</button> `
      + `<button type="button" class="${BTN_SM} btn-danger" data-eco="${prefix}-del" data-id="${eid}" aria-label="حذف">🗑️</button>`
      + '</td>';
  };

  const _createOverlay = (html) => {
    const root = document.getElementById('dialog-root');
    if (!root) return null;
    const ov = document.createElement('div');
    ov.className = 'dialog-overlay';
    ov.innerHTML = html;
    root.appendChild(ov);
    return ov;
  };

  const Commerce = {
    st: DEFAULT_STATE(),
    ready: null,
    _listeners: new Set(),

    init() {
      if (this.ready) return this.ready;
      this.ready = (async () => {
        try {
          const saved = await Store.get(K);
          if (saved && typeof saved === 'object') {
            const def = DEFAULT_STATE();
            this.st = Object.assign(def, saved);
            for (const arrK of ARR_KEYS) {
              if (!Array.isArray(this.st[arrK])) this.st[arrK] = def[arrK];
            }
            // أرقام المحفظة والكروت من الخادم فقط: تُصفَّر أي قيم محلية قديمة قبل المزامنة
            Object.assign(this.st, { userBalance: 0, userEarn: 0, ownerProfit: 0, creatorsEscrow: 0, signedIn: false, generatedVoucherCards: [], ledgerEntries: [], userGiftInventory: [], activeAds: [], myPayouts: [], ownerPayouts: [], ownerSummary: null });
          }
        } catch (_) { /* استخدام الحالة الافتراضية عند تعذّر القراءة */ }
        this.sync(true);
        return this.st;
      })();
      return this.ready;
    },
    async save() {
      try { await Store.set(K, this.st); } catch (_) { /* تجاهل تعذّر الكتابة المؤقت */ }
      this._emit();
    },
    onChange(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); },
    _emit() { this._listeners.forEach((fn) => { try { fn(this.st); } catch (_) { /* تجاهل خطأ المستمع */ } }); },
    refreshHosts() {
      this._emit();
      if (window.Community && Community.sheet) {
        if (typeof Community.refreshEco === 'function') Community.refreshEco();
        else {
          if (typeof Community.nav === 'function') Community.nav();
          if (typeof Community.render === 'function') Community.render();
        }
      }
      if (window.Admin && Admin.tab === 'commerce' && Admin.view && Admin.view.isConnected) {
        this.renderOwnerDashboard(Admin.view);
      }
      const catEco = document.getElementById('cat-eco-box');
      if (window.Catalog && catEco) this.renderCatalogSection(catEco);
    },

    // ---------- دوال الحساب والتنسيق والعمليات الأساسية ----------
    formatPkgPointsDisplay(sizeVal) {
      const s = String(sizeVal ?? '').trim();
      if (!s) return '';
      if (/نقطة|رصيد/.test(s)) return s;
      const num = Number(s.replaceAll(',', ''));
      if (!Number.isNaN(num) && Number.isFinite(num)) return num.toLocaleString('en-US') + ' نقطة';
      return s;
    },
    formatPkgDurationDisplay(durVal) {
      const s = String(durVal ?? '').trim();
      if (!s) return '';
      if (/يوم|أيام/.test(s)) return s;
      const num = Number(s);
      if (!Number.isNaN(num) && Number.isFinite(num)) return num + ' يوم';
      return s;
    },
    extractNumericField(val, fallback) {
      const m = /\d+(\.\d+)?/.exec(String(val ?? '').replaceAll(',', ''));
      return m ? m[0] : fallback;
    },
    calcSplit(price, pct) {
      const p = Number(price) || 0;
      const c = Math.max(0, Math.min(100, Number(pct) || 0));
      const platCut = round2(p * (c / 100));
      const creatorCut = round2(p - platCut);
      return { platCut, creatorCut };
    },
    getPoints() { return Math.round((Number(this.st.userBalance) || 0) * 100); },
    getMediaBadgeText(ad) {
      if (ad.mediaMode === 'upload' && (ad.videoKey || ad.videoUrl)) return '🎥 ' + (ad.videoName || 'فيديو');
      if (ad.mediaMode === 'url' && ad.videoUrl) return '🔗 رابط فيديو';
      return '🖼️ بطاقة';
    },

    // ---------- الاتصال بالخادم: كل ما يمسّ المال يُنفَّذ هناك فقط، والواجهة تعرض نتيجته ----------
    async _user(path, method, body) {
      if (!window.Community || !Community.st || !Community.st.token) return { ok: false, status: 401, error: 'سجّل الدخول في المجتمع أولاً (تبويب حسابي) لاستخدام المحفظة.' };
      const j = await Community.call('/v1/eco' + path, { method: method || 'GET', body });
      if (!j) return { ok: false, status: 0, error: 'تعذّر الاتصال بالخادم.' };
      return j._s >= 200 && j._s < 300 ? Object.assign({ ok: true }, j) : { ok: false, status: j._s, error: j.error || 'تعذّر تنفيذ العملية (' + j._s + ')' };
    },
    async _owner(path, method, body) {
      const key = await Control.ownerKeyApi();
      if (!key) return { ok: false, status: 401, error: 'مفتاح المالك غير مفعّل على هذا الجهاز.' };
      const headers = { Authorization: 'Bearer ' + key };
      if (body) headers['Content-Type'] = 'application/json';
      const x = await Control.fetchApi('/v1/eco/owner' + path, { method: method || 'GET', headers, body: body ? JSON.stringify(body) : undefined }, 15000);
      if (!x) return { ok: false, status: 0, error: 'تعذّر الاتصال بالخادم.' };
      const j = await x.r.json().catch(() => ({}));
      return x.r.ok ? Object.assign({ ok: true }, j) : { ok: false, status: x.r.status, error: j.error || 'تعذّر تنفيذ العملية (' + x.r.status + ')' };
    },
    async _public(path) {
      const x = await Control.fetchApi('/v1/eco' + path, {}, 10000);
      if (!x || !x.r.ok) return null;
      return x.r.json().catch(() => null);
    },
    applyCfg(cfg) {
      if (!cfg || typeof cfg !== 'object') return;
      const s = this.st, prevAds = new Map(s.rewardedAds.map((a) => [a.id, a]));
      s.platformCommissionPct = Number(cfg.commissionPct) || 0;
      s.addonCommissionPct = Number(cfg.addonCommissionPct) || 0;
      s.minPayout = Number(cfg.minPayout) || 5;
      s.xferMax = Number(cfg.xferMax) || s.xferMax; s.xferDaily = Number(cfg.xferDaily) || s.xferDaily;
      s.agentLevels = Array.isArray(cfg.agentLevels) && cfg.agentLevels.length ? cfg.agentLevels : s.agentLevels;
      s.bulkRules = (cfg.bulk || []).map((r) => ({ id: r.id, min: Number(r.min), free: Number(r.free) }));
      s.giftsCatalog = cfg.gifts || [];
      s.cardPackages = cfg.packages || [];
      s.paymentMethods = cfg.payments || [];
      s.geoTargets = cfg.geo || [];
      s.adPackages = cfg.adPackages || [];
      s.subscriptionPlans = [FREE_PLAN].concat(cfg.plans || []);
      s.vipChannels = (cfg.channels || []).map((c) => Object.assign({ joined: false }, c));
      s.addonsCatalog = (cfg.addons || []).map((a) => Object.assign({ purchased: false }, a));
      s.rewardedAds = (cfg.rewardedAds || []).map((a) => Object.assign({}, a, { videoKey: (prevAds.get(a.id) || {}).videoKey || '' }));
      this.applyOwned();
    },
    applyOwned() {
      const s = this.st, own = (this._me && this._me.owned) || [], has = (k, id) => own.some((o) => o.kind === k && o.id === id);
      s.vipChannels.forEach((c) => { c.joined = has('channel', c.id); });
      s.addonsCatalog.forEach((a) => { a.purchased = has('addon', a.id); });
      s.activePlans = [FREE_NAME].concat(s.subscriptionPlans.filter((p) => p.id !== 'sub-free' && has('plan', p.id)).map((p) => p.name));
      const inv = (this._me && this._me.inventory) || [];
      s.userGiftInventory = inv.map((i) => { const g = s.giftsCatalog.find((x) => x.id === i.gid); return { gid: i.gid, giftName: g ? g.name : i.gid, icon: g ? g.icon : '🎁', count: Number(i.n) || 0 }; });
    },
    applyMe(me) {
      const s = this.st;
      this._me = me;
      s.walletId = Number(me.uid) || s.walletId || 0;
      s.signedIn = true;
      s.userBalance = Number(me.bal) || 0;
      s.userEarn = Number(me.earn) || 0;
      s.myPayouts = me.payouts || [];
      s.ledgerEntries = (me.ledger || []).map((l) => ({ title: l.meta || l.kind, total: Math.abs(Number(l.bal) || 0) + Math.abs(Number(l.earn) || 0), net: Number(l.bal) || 0, share: Number(l.earn) || 0, ts: l.ts }));
      this.applyOwned();
    },
    /** مزامنة الإعداد والمحفظة والحملات (وبيانات المالك إن وُجد مفتاحه). تُعيد الرسم فقط عند تغيّر شيء. */
    sync(force) {
      const t = Date.now();
      if (!force && this._syncP && t - this._syncAt < 15000) return this._syncP;
      this._syncAt = t;
      this._syncP = (async () => {
        const before = JSON.stringify([this.st.userBalance, this.st.userEarn, this.st.giftsCatalog, this.st.addonsCatalog, this.st.activeAds, this.st.generatedVoucherCards, this.st.ownerSummary, this.st.ownerPayouts, this.st.myPayouts, this.st.vipChannels, this.st.rewardedAds, this.st.paymentMethods, this.st.userGiftInventory]);
        try {
          const cfg = await this._public('/config'); if (cfg) this.applyCfg(cfg);
          const ads = await this._public('/ads'); if (ads && Array.isArray(ads.items)) this.st.activeAds = ads.items.map((a) => ({ id: 'ad-' + a.id, business: a.business, text: a.text, region: a.region, views: a.views, pkgPrice: 0 }));
          const me = await this._user('/me');
          if (me.ok) this.applyMe(me); else if (me.status === 401) { this.st.signedIn = false; this.st.userBalance = 0; this.st.userEarn = 0; this._me = null; this.st.walletId = 0; this.applyOwned(); }
          if (await Control.ownerKeyApi()) await this._syncOwner();
        } catch (_) { /* تبقى آخر حالة معروفة */ }
        const after = JSON.stringify([this.st.userBalance, this.st.userEarn, this.st.giftsCatalog, this.st.addonsCatalog, this.st.activeAds, this.st.generatedVoucherCards, this.st.ownerSummary, this.st.ownerPayouts, this.st.myPayouts, this.st.vipChannels, this.st.rewardedAds, this.st.paymentMethods, this.st.userGiftInventory]);
        if (before !== after) { await this.save(); this.refreshHosts(); }
        return this.st;
      })();
      return this._syncP;
    },
    async _syncOwner() {
      const [sm, cd, po, ag, au, bk, ps, td] = await Promise.all([this._owner('/summary'), this._owner('/cards'), this._owner('/payouts?st=pending'), this._owner('/agents'), this._owner('/audit?limit=80'), this._owner('/backups'), this._owner('/push-status'), this._owner('/testdev')]);
      const s = this.st; s.ownerTd = td && td.ok ? td : null;
      if (sm.ok) { s.ownerSummary = sm; s.ownerProfit = Number(sm.platformProfit) || 0; s.creatorsEscrow = (Number(sm.creatorsEarn) || 0) + (Number(sm.devPool) || 0); }
      if (cd.ok) s.generatedVoucherCards = (cd.items || []).map((c) => ({ pin: '••••••' + (c.hint || ''), ref: c.ref, pkgName: c.pkgname, price: Number(c.price) || 0, size: '', duration: '', used: !!c.used_by, revoked: !!c.revoked }));
      if (po.ok) s.ownerPayouts = po.items || [];
      s.ownerPush = ps && ps.ok ? ps : null;
      if (bk && bk.ok) s.ownerBackups = bk.items || [];
      if (au.ok) { s.ownerAudit = au.items || []; s.ownerAlerts = au.alerts || 0; }
      if (ag.ok) s.ownerAgents = (ag.items || []).map((a) => Object.assign({}, a, { lv: (() => { try { return JSON.parse(a.lv); } catch (_) { return []; } })() }));
    },
    /** استدعاء ما قبل الرسم: يطلب مزامنة محدودة التكرار دون انتظار */
    touch() { this.sync(false); },
    _need(r) { if (!r.ok && r.status === 401) this.st.signedIn = false; return r; },
    async _done(r) { if (r.ok) { await this.sync(true); } return r; },

    // ---------- منطق الشحن، الهدايا، الباقات، الترويج، الإضافات (تُنفَّذ على الخادم) ----------
    async redeemRecharge(_pkgId, rawRef) {
      const ref = String(rawRef || '').replaceAll(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 15)).replaceAll(/\s+/g, '');
      if (!/^\d{9}$/.test(ref)) return { ok: false, error: 'أدخل رمز الكرت المكوّن من 9 أرقام. الشحن عبر الحوالات يتم بعد تأكيد المالك وإصدار كرت لك.' };
      const r = await this._need(await this._user('/redeem', 'POST', { pin: ref }));
      if (!r.ok) return r;
      await this.sync(true);
      return { ok: true, amount: Number(r.amount) || 0, label: r.label, matchedVoucher: true };
    },
    /** «مشترياتي»: كروت وصلت من المالك أو اشتريتها تُحفظ هنا بحريّة (شحن لمحفظتك، أو نسخ/طباعة/مشاركة لتهديها أو تبيعها) */
    addToVault(pins, label, amount) {
      const have = new Set((this.st.vault || []).map((v) => v.pin));
      (this.st.vault = this.st.vault || []);
      pins.filter((p) => /^\d{9}$/.test(p) && !have.has(p)).forEach((pin) => this.st.vault.unshift({ pin, label: label || 'كرت شحن', amount: Number(amount) || 0, ts: Date.now(), st: 'ok' }));
      this.st.vault = this.st.vault.slice(0, 300);
      return this.save().then(() => this.refreshHosts());
    },
    _vaultText(list) { return (list || []).map((v) => v.label + ' — ' + v.pin).join('\n'); },
    async checkVault() {
      const pins = (this.st.vault || []).filter((v) => v.st === 'ok').map((v) => v.pin).slice(0, 30);
      if (!pins.length) return { ok: true, n: 0 };
      const r = await this._need(await this._user('/cards/check', 'POST', { pins }));
      if (!r.ok) return r;
      let used = 0; (r.cards || []).forEach((x) => { const v = this.st.vault.find((y) => y.pin === x.pin); if (v && x.st !== 'ok' && v.st === 'ok') { v.st = x.st; used++; } });
      await this.save(); return { ok: true, n: pins.length, used };
    },
    openVault() {
      const root = document.getElementById('dialog-root'); if (!root) return;
      const ov = document.createElement('div'); ov.className = 'dialog-overlay';
      const draw = () => {
        const list = this.st.vault || [], ok = list.filter((v) => v.st === 'ok');
        const rows = list.map((v) => `<div class="eco-vrow${v.st === 'ok' ? '' : ' used'}"><div><strong>${E(v.label)}</strong> ${v.amount ? '<small class="muted">' + v.amount.toFixed(2) + '$</small>' : ''}<div dir="ltr" class="eco-pin">${E(v.pin)}</div></div><div class="eco-vact">${v.st === 'ok' ? `<button type="button" class="btn btn-sm btn-primary" data-v="use" data-pin="${E(v.pin)}">⚡ شحن محفظتي</button><button type="button" class="btn btn-sm" data-v="copy1" data-pin="${E(v.pin)}">📋</button><button type="button" class="btn btn-sm" data-v="share1" data-pin="${E(v.pin)}">📤</button>` : `<span class="badge">${v.st === 'used' ? 'مستخدم' : 'غير صالح'}</span><button type="button" class="btn btn-sm" data-v="rm" data-pin="${E(v.pin)}" aria-label="حذف من القائمة">🗑</button>`}</div></div>`).join('');
        ov.innerHTML = `<div class="dialog eco-vault" role="dialog" aria-modal="true" aria-label="مشترياتي"><h3>🎟 مشترياتي من الكروت</h3>
          <p class="muted sm">الكرت يصلح لأي حساب وأي جهاز ويُستخدم مرة واحدة: اشحن به محفظتك، أو انسخه/اطبعه/شاركه لتهديه لصديق أو تبيعه. من استخدمه أولاً يظهر لك «مستخدم».</p>
          <div class="comm-bar"><button type="button" class="btn btn-sm" data-v="copyall"${ok.length ? '' : ' disabled'}>📋 نسخ الكل</button><button type="button" class="btn btn-sm" data-v="print"${ok.length ? '' : ' disabled'}>🖨 طباعة</button><button type="button" class="btn btn-sm" data-v="shareall"${ok.length ? '' : ' disabled'}>📤 مشاركة الكل</button><button type="button" class="btn btn-sm" data-v="check">🔄 تحديث الحالة</button></div>
          <label class="eco-auto"><input type="checkbox" data-v="auto"${this.st.autoCharge ? ' checked' : ''}> اشحن محفظتي تلقائياً بأي كرت يصلني من المالك</label>
          ${rows || '<p class="muted">لا كروت بعد. تصلك هنا الكروت التي تشتريها من المالك أو وكلائه.</p>'}
          <div class="dialog-actions"><button type="button" class="btn" data-v="x">إغلاق</button></div></div>`;
      };
      draw(); root.appendChild(ov);
      const text = (arr) => this._vaultText(arr);
      const html = (arr) => '<!doctype html><meta charset="utf-8"><title>كروت</title><body dir="rtl" style="font-family:sans-serif"><h2>كروت شحن</h2>' + arr.map((v) => `<div style="border:1px dashed #555;padding:10px;margin:8px 0;display:inline-block;min-width:200px;text-align:center"><div>${E(v.label)}</div><div dir="ltr" style="font-size:22px;font-weight:700;letter-spacing:2px">${E(v.pin)}</div></div>`).join('') + '</body>';
      ov.addEventListener('change', async (e) => { if (e.target.dataset.v === 'auto') { this.st.autoCharge = e.target.checked; await this.save(); UI.toast(this.st.autoCharge ? 'سيُشحن رصيدك تلقائياً بما يصلك' : 'ستصلك الكروت لتقرر بنفسك', 'success'); } });
      ov.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-v]'); if (!b || b.tagName === 'INPUT') return; const a = b.dataset.v, ok = (this.st.vault || []).filter((v) => v.st === 'ok'), one = (this.st.vault || []).find((v) => v.pin === b.dataset.pin);
        if (a === 'x') return ov.remove();
        if (a === 'copy1') return navigator.clipboard.writeText(one.pin).then(() => UI.toast('تم نسخ الرقم', 'success'), () => UI.toast('تعذّر النسخ', 'error'));
        if (a === 'copyall') return navigator.clipboard.writeText(text(ok)).then(() => UI.toast('تم نسخ ' + ok.length + ' كرت', 'success'), () => UI.toast('تعذّر النسخ', 'error'));
        if (a === 'share1' || a === 'shareall') { const t = a === 'share1' ? text([one]) : text(ok); if (navigator.share) { try { await navigator.share({ text: t }); } catch (_) { /* أُلغي */ } } else navigator.clipboard.writeText(t).then(() => UI.toast('نُسخ للمشاركة', 'success'), () => {}); return; }
        if (a === 'print') { if (window.Viewer && Viewer.hostPrint) await Viewer.hostPrint(html(ok), 'كروت الشحن'); return; }
        if (a === 'rm') { this.st.vault = this.st.vault.filter((v) => v.pin !== one.pin); await this.save(); return draw(); }
        if (a === 'check') { const r = await UI.busy(b, 'جارٍ التحقق من الخادم…', () => this.checkVault()); if (!r.ok) UI.toast(r.error, 'warn'); else UI.toast(r.n ? (r.used ? 'تغيّرت حالة ' + r.used + ' كرت' : 'كل كروتك صالحة') : 'لا كروت صالحة للتحقق', 'success'); return draw(); }
        if (a === 'use') { const r = await UI.busy(b, 'جارٍ الشحن… بانتظار الخادم', () => this.redeemRecharge('', one.pin)); if (!r.ok) { if (/مستخدم/.test(r.error || '')) { one.st = 'used'; await this.save(); } UI.toast(r.error, 'warn', 4500); return draw(); } one.st = 'used'; await this.save(); UI.toast('✅ أُضيف ' + r.amount.toFixed(2) + '$ إلى محفظتك', 'success'); this.refreshHosts(); return draw(); }
      });
    },
    /** تحويل نقاط لصديق برقم محفظته (رقم الحساب العام) فيصله فوراً */
    openTransfer(prefill) {
      const my = this.st.walletId || (this._me && this._me.uid);
      if (!this.st.signedIn) return UI.toast('سجّل دخولك أولاً من تبويب «حسابي» لتحوّل نقاطاً', 'warn', 5000);
      const root = document.getElementById('dialog-root'); if (!root) return;
      const ov = document.createElement('div'); ov.className = 'dialog-overlay';
      ov.innerHTML = `<form class="dialog" role="dialog" aria-modal="true" aria-label="تحويل نقاط"><h3>💸 تحويل نقاط لصديق</h3>
        <p class="muted sm">رصيدك: <b dir="ltr">${this.st.userBalance.toFixed(2)}$</b> (${this.getPoints().toLocaleString('en-US')} نقطة).${my ? ' رقم محفظتك لتعطيه لأصدقائك: <b dir="ltr">#' + E(my) + '</b> <button type="button" class="btn btn-sm" data-t="cp">📋</button>' : ''}</p>
        <label class="lbl" for="xf-to">رقم محفظة الصديق</label><input class="field" id="xf-to" name="to" dir="ltr" inputmode="numeric" maxlength="12" placeholder="مثال: 1234" value="${prefill ? Number(prefill) : ''}">
        <label class="lbl" for="xf-amt">المبلغ بالدولار (كل 1$ = 100 نقطة؛ الحد ${E(this.st.xferMax)}$ للعملية و${E(this.st.xferDaily)}$ يومياً)</label><input class="field" id="xf-amt" name="amt" dir="ltr" inputmode="decimal" maxlength="8" placeholder="مثال: 2.50">
        <div class="dialog-actions"><button type="button" class="btn btn-primary" data-t="go">💸 تحويل</button><button type="button" class="btn" data-t="x">إغلاق</button></div></form>`;
      root.appendChild(ov); const f = ov.querySelector('form').elements;
      ov.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-t]'); if (!b) return; const a = b.dataset.t;
        if (a === 'x') return ov.remove();
        if (a === 'cp') return navigator.clipboard.writeText(String(my)).then(() => UI.toast('تم نسخ رقم محفظتك', 'success'), () => {});
        const to = Math.floor(+String(f.to.value).replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) & 15)), amt = +String(f.amt.value).replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) & 15);
        if (!(to > 0)) return UI.toast('اكتب رقم محفظة الصديق', 'warn');
        if (!(amt >= 0.1)) return UI.toast('المبلغ من 0.10$ فأكثر', 'warn');
        await UI.busy(b, 'جارٍ التحويل… بانتظار الخادم', async () => {
          const who = await this._need(await this._user('/lookup?id=' + to)); if (!who.ok) return UI.toast(who.error, 'warn');
          const okc = await UI.dialog({ title: 'تأكيد التحويل', message: 'تحويل ' + amt.toFixed(2) + '$ إلى «' + who.name + '» (#' + to + ')؟', okText: 'تأكيد التحويل' }); if (!okc) return;
          const r = await this._need(await this._user('/transfer', 'POST', { to, amount: amt })); if (!r.ok) return UI.toast(r.error, 'warn', 4500);
          await this.sync(true); UI.toast('✅ تم تحويل ' + r.amount.toFixed(2) + '$ إلى ' + r.to + '، وصلت فوراً لمحفظته', 'success', 5000); ov.remove();
        });
      });
    },
    async sendGift(giftId, targetLabel, targetId) {
      const g = this.st.giftsCatalog.find((x) => x.id === giftId);
      if (!g) return { ok: false, error: 'الهدية غير موجودة.' };
      if (!(Number(targetId) > 0)) return { ok: false, error: 'أرسل الهدية من أسفل منشور الصانع الذي تريد دعمه.' };
      const r = await this._need(await this._user('/gift', 'POST', { to: Number(targetId), gift: giftId }));
      if (!r.ok) return r.status === 402 ? { ok: false, error: MSG_NO_BAL } : r;
      await this.sync(true);
      return { ok: true, gift: g, platCut: r.platCut, creatorCut: r.creatorCut };
    },
    async useFreeGift(idx, targetLabel, targetId) {
      const item = this.st.userGiftInventory[idx];
      if (!item) return { ok: false, error: 'الهدية غير متوفرة.' };
      if (!(Number(targetId) > 0)) return { ok: false, error: 'أرسل الهدية من أسفل منشور الصانع الذي تريد دعمه.' };
      const r = await this._need(await this._user('/gift', 'POST', { to: Number(targetId), gift: item.gid, free: true }));
      if (!r.ok) return r;
      await this.sync(true);
      return { ok: true, giftName: item.giftName, icon: item.icon };
    },
    async buyItem(kind, id, extra) {
      const r = await this._need(await this._user('/spend', 'POST', Object.assign({ kind, id }, extra || {})));
      if (!r.ok) return r.status === 402 ? { ok: false, error: MSG_NO_BAL } : r;
      await this.sync(true);
      const cat = this.st.addonsCatalog.find((a) => a.id === id);
      return { ok: true, item: r.item, name: r.item && r.item.name, platCut: cat ? this.calcSplit(cat.price, this.st.addonCommissionPct).platCut : 0 };
    },
    buyPlan(id) { return this.buyItem('plan', id); },
    buyChannel(id) { return this.buyItem('channel', id); },
    buyAddon(id) { return this.buyItem('addon', id); },
    launchAd({ business, text, pkgId, region }) {
      const b = String(business || '').trim(), t = String(text || '').trim();
      if (!b || !t) return Promise.resolve({ ok: false, error: '⚠️ أكمل بيانات الإعلان.' });
      return this.buyItem('ad', pkgId, { business: b, text: t, region: String(region || '') });
    },
    async grantAdReward(adId) {
      const ad = this.st.rewardedAds.find((r) => r.id === adId);
      if (!ad) return { ok: false, error: 'الإعلان غير موجود.' };
      const r = await this._need(await this._user('/reward', 'POST', { ad: adId }));
      if (!r.ok) return r;
      await this.sync(true);
      return { ok: true, ad };
    },
    async requestPayout(amt, method, acct) {
      const r = await this._need(await this._user('/payout', 'POST', { amt: Number(amt), method: String(method || ''), acct: String(acct || '') }));
      if (!r.ok) return r.status === 402 ? { ok: false, error: 'مستحقاتك أقل من المبلغ المطلوب.' } : r;
      await this.sync(true);
      return r;
    },
    async generateVoucherBatch(pkgId, qtyRaw) {
      const qty = Number.parseInt(qtyRaw, 10) || 0;
      if (!this.st.cardPackages.some((c) => c.id === pkgId) || qty < 1 || qty > 100) return { ok: false, error: '⚠️ العدد يجب أن يكون بين 1 و 100' };
      const r = await this._owner('/cards', 'POST', { pkg: pkgId, qty });
      if (!r.ok) return r;
      this._fresh = (r.cards || []).concat(this._fresh || []);
      this._showCards = true;
      await this.sync(true);
      return { ok: true, created: r.cards || [] };
    },

    // ---------- CRUD للمالك ----------
    setCommission(val) {
      const n = Number.parseFloat(val);
      if (Number.isNaN(n) || n < 0 || n > 90) return false;
      this.st.platformCommissionPct = n;
      this.pushCfg();
      return true;
    },
    /** عمولة الهدايا والقنوات، عمولة متجر الإضافات، والحد الأدنى للسحب — تُحفظ معاً */
    setFees({ comm, addon, min }) {
      const c = Number.parseFloat(comm), a = Number.parseFloat(addon), m = Number.parseFloat(min);
      if ([c, a].some((x) => Number.isNaN(x) || x < 0 || x > 90) || Number.isNaN(m) || m < 1 || m > 1000) return false;
      Object.assign(this.st, { platformCommissionPct: c, addonCommissionPct: a, minPayout: m });
      this.pushCfg();
      return true;
    },
    // ---------- قوائم عامة: باقات الاشتراك، القنوات المدفوعة، باقات الترويج ----------
    _COLL: {
      plan: { arr: 'subscriptionPlans', title: 'باقة اشتراك', fields: [['name', 'الاسم', 'text'], ['price', LBL_PRICE, 'number'], ['badge', 'شارة قصيرة (اختياري)', 'text'], ['features', 'المزايا (ميزة في كل سطر)', 'textarea']], mk: (v, id) => ({ id, name: v.name, price: Number(v.price), badge: v.badge || '', tone: 'warn', features: String(v.features || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12) }), get: (it) => ({ name: it.name, price: it.price, badge: it.badge, features: (it.features || []).join('\n') }), skip: (it) => it.id === 'sub-free', prefix: 'sub-' },
      channel: { arr: 'vipChannels', title: 'قناة مدفوعة', fields: [['icon', 'الرمز (إيموجي)', 'text'], ['name', 'الاسم', 'text'], ['price', LBL_PRICE, 'number'], ['unit', 'الوحدة (شهر/سنة)', 'text'], ['desc', 'الوصف', 'text'], ['owner', 'رقم صاحب القناة (يأخذ حصته) أو 0', 'number']], mk: (v, id) => ({ id, icon: v.icon || '👑', name: v.name, price: Number(v.price), unit: v.unit || 'شهر', desc: v.desc || '', owner: Math.max(0, Math.floor(Number(v.owner) || 0)) }), get: (it) => ({ icon: it.icon, name: it.name, price: it.price, unit: it.unit, desc: it.desc, owner: it.owner || 0 }), prefix: 'ch-' },
      adpkg: { arr: 'adPackages', title: 'باقة ترويج', fields: [['name', 'الاسم', 'text'], ['price', LBL_PRICE, 'number'], ['desc', 'الوصف', 'text']], mk: (v, id) => ({ id, name: v.name, price: Number(v.price), desc: v.desc || '' }), get: (it) => ({ name: it.name, price: it.price, desc: it.desc }), prefix: 'ap-' }
    },
    async _openCollDialog(kind, id) {
      const c = this._COLL[kind], arr = this.st[c.arr], cur = id ? arr.find((x) => x.id === id) : null;
      const val = cur ? c.get(cur) : {};
      const v = await UI.dialog({ title: (id ? '✏️ تعديل ' : '➕ إضافة ') + c.title, okText: '💾 حفظ', fields: c.fields.map(([k, label, type]) => ({ id: k, label, type: type === 'text' ? undefined : type, rows: type === 'textarea' ? 4 : undefined, value: String(val[k] == null ? '' : val[k]), required: k === 'name' || k === 'price', maxlength: 120 })) });
      if (!v) return;
      const price = Number.parseFloat(v.price);
      if (!String(v.name || '').trim() || Number.isNaN(price) || price <= 0) return UI.toast('أدخل اسماً وسعراً أكبر من صفر', 'warn');
      const item = c.mk(Object.assign({}, v, { name: String(v.name).trim() }), id || c.prefix + Date.now().toString(36));
      this._upsert(arr, id, item);
      await this._afterCfg();
    },
    _collTable(kind, s) {
      const c = this._COLL[kind], list = s[c.arr].filter((x) => !(c.skip && c.skip(x)));
      const cells = { plan: (x) => `<td><strong>${E(x.name)}</strong></td><td dir="ltr">${Number(x.price).toFixed(2)}$</td><td class="muted">${E((x.features || []).join('، '))}</td>`, channel: (x) => `<td><strong>${E(x.icon)} ${E(x.name)}</strong></td><td dir="ltr">${Number(x.price).toFixed(2)}$ / ${E(x.unit)}</td><td class="muted">${x.owner > 0 ? 'صاحبها #' + Number(x.owner) : 'للمنصة'}</td>`, adpkg: (x) => `<td><strong>${E(x.name)}</strong></td><td dir="ltr">${Number(x.price).toFixed(2)}$</td><td class="muted">${E(x.desc || '')}</td>` }[kind];
      return `<div class="eco-row-between eco-mb"><strong>${c.title}:</strong><button type="button" class="${BTN_SM} btn-primary" data-eco="coll-modal" data-k="${kind}">➕ إضافة</button></div>`
        + `<div class="eco-table-wrap"><table class="eco-table"><thead><tr><th>الاسم</th><th>السعر</th><th>تفاصيل</th><th>إجراءات</th></tr></thead><tbody>${list.map((x) => '<tr>' + cells(x) + `<td class="eco-nowrap"><button type="button" class="${BTN_SM}" data-eco="coll-modal" data-k="${kind}" data-id="${E(x.id)}" aria-label="تعديل">✏️</button> <button type="button" class="${BTN_SM} btn-danger" data-eco="coll-del" data-k="${kind}" data-id="${E(x.id)}" aria-label="حذف">🗑️</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">لا عناصر بعد.</td></tr>'}</tbody></table></div>`;
    },
    /** يرفع إعداد المالك للخادم (هو المرجع)، ثم يعتمد النسخة المُنقّاة العائدة */
    pushCfg() {
      this._cfgQ = (this._cfgQ || Promise.resolve()).catch(() => false).then(async () => {
        const s = this.st;
        const r = await this._owner('/config', 'POST', {
          commissionPct: s.platformCommissionPct, addonCommissionPct: s.addonCommissionPct, minPayout: s.minPayout, xferMax: s.xferMax, xferDaily: s.xferDaily,
          gifts: s.giftsCatalog, packages: s.cardPackages, payments: s.paymentMethods, geo: s.geoTargets, adPackages: s.adPackages,
          plans: s.subscriptionPlans.filter((p) => p.id !== 'sub-free'), channels: s.vipChannels, addons: s.addonsCatalog, rewardedAds: s.rewardedAds, agentLevels: s.agentLevels, bulk: s.bulkRules
        });
        if (r.ok) { this.applyCfg(r); await this.save(); return true; }
        UI.toast('⚠️ لم يُحفظ على الخادم، أُعيدت القائمة كما هي: ' + r.error, 'warn', 6000);
        await this.sync(true);
        return false;
      });
      return this._cfgQ;
    },
    /** ينتظر نتيجة رفع الإعداد؛ لا يقول «تم» إلا إن ثبت الحفظ في الخادم فعلاً */
    async _afterCfg(msg) {
      const ok = await this._cfgQ;
      if (ok) UI.toast(msg || MSG_SAVED, 'success');
      this.refreshHosts();
      return ok;
    },
    saveCardPkg(editId, { name, price, size, duration }) {
      const nm = String(name || '').trim();
      const pr = Number.parseFloat(price);
      const sz = String(size || '').trim();
      const du = String(duration || '').trim();
      if (!nm || Number.isNaN(pr) || pr < 0 || !sz || !du) return false;
      const item = { id: editId || 'cp-' + Date.now(), name: nm, price: pr, size: this.formatPkgPointsDisplay(sz), duration: this.formatPkgDurationDisplay(du) };
      this._upsert(this.st.cardPackages, editId, item);
      return true;
    },
    delCardPkg(id) { this.st.cardPackages = this.st.cardPackages.filter((c) => c.id !== id); this.pushCfg(); },
    saveGeo(editId, { name, type, note }) {
      const nm = String(name || '').trim();
      if (!nm) return false;
      const item = { id: editId || 'geo-' + Date.now(), name: nm, type: String(type || '').trim() || 'نطاق', note: String(note || '').trim() };
      this._upsert(this.st.geoTargets, editId, item);
      return true;
    },
    saveAddon(editId, { name, price, desc, dev }) {
      const nm = String(name || '').trim(), pr = Number.parseFloat(price);
      if (!nm || Number.isNaN(pr) || pr <= 0) return false;
      const item = { id: editId || 'ad-' + Date.now().toString(36), name: nm, price: pr, desc: String(desc || '').trim(), dev: Math.max(0, Math.floor(Number(dev) || 0)) };
      this._upsert(this.st.addonsCatalog, editId, item);
      return true;
    },
    delAddon(id) { this.st.addonsCatalog = this.st.addonsCatalog.filter((a) => a.id !== id); this.pushCfg(); },
    delGeo(id) { this.st.geoTargets = this.st.geoTargets.filter((g) => g.id !== id); this.pushCfg(); },
    saveGift(editId, { icon, name, price }) {
      const nm = String(name || '').trim();
      const pr = Number.parseFloat(price);
      const ic = String(icon || '').trim() || '🎁';
      if (!nm || Number.isNaN(pr) || pr <= 0) return false;
      const item = { id: editId || 'g-' + Date.now(), icon: ic, name: nm, price: pr };
      this._upsert(this.st.giftsCatalog, editId, item);
      return true;
    },
    delGift(id) { this.st.giftsCatalog = this.st.giftsCatalog.filter((g) => g.id !== id); this.pushCfg(); },
    savePayment(editId, { icon, name, type, account }) {
      const nm = String(name || '').trim();
      const ac = String(account || '').trim();
      const ic = String(icon || '').trim() || '💳';
      const tp = String(type || '').trim() || 'وسيلة دفع';
      if (!nm || !ac) return false;
      const id = editId || 'pm-' + Date.now();
      const item = { id, icon: ic, name: nm, type: tp, account: ac };
      if (!editId) this.st.selectedPayMethodId = id;
      this._upsert(this.st.paymentMethods, editId, item);
      return true;
    },
    delPayment(id) {
      this.st.paymentMethods = this.st.paymentMethods.filter((p) => p.id !== id);
      if (this.st.selectedPayMethodId === id && this.st.paymentMethods.length) this.st.selectedPayMethodId = this.st.paymentMethods[0].id;
      this.pushCfg();
    },
    _upsert(arr, editId, item) {
      if (editId) {
        const i = arr.findIndex((x) => x.id === editId);
        if (i > -1) arr[i] = item;
      } else {
        arr.push(item);
      }
      this.pushCfg();
    },
    _resolveRewardMedia(editId, data) {
      if (data.mediaMode === 'url') {
        const u = String(data.videoUrl || '').trim();
        return Promise.resolve({ videoKey: '', videoUrl: (u && okVideoUrl(u)) ? u : '', videoName: '' });
      }
      if (data.mediaMode !== 'upload') return Promise.resolve({ videoKey: '', videoUrl: '', videoName: '' });
      if (data.videoFile) {
        const key = 'vid_' + (editId || data._id);
        return MediaStore.put(key, data.videoFile).then(() => ({ videoKey: key, videoUrl: '', videoName: data.videoFile.name || 'فيديو' }));
      }
      const prev = editId ? this.st.rewardedAds.find((r) => r.id === editId) : null;
      return Promise.resolve(prev
        ? { videoKey: prev.videoKey || '', videoUrl: prev.videoUrl || '', videoName: prev.videoName || '' }
        : { videoKey: '', videoUrl: '', videoName: '' });
    },
    async saveRewardAd(editId, data) {
      const title = String(data.title || '').trim();
      if (!title) return false;
      const id = editId || 'ra-' + Date.now();
      const sponsor = String(data.sponsor || '').trim() || 'المنصة';
      const mediaMode = ['upload', 'url', 'banner'].includes(data.mediaMode) ? data.mediaMode : 'banner';
      const duration = Math.max(3, Math.min(120, Number.parseInt(data.duration, 10) || 5));
      const rewardType = data.rewardType === 'balance' ? 'balance' : 'gift';
      const giftId = data.giftId || (this.st.giftsCatalog[0] && this.st.giftsCatalog[0].id) || 'g-1';
      const amount = Math.max(0.05, Number.parseFloat(data.amount) || 0.25);
      const media = await this._resolveRewardMedia(editId, Object.assign({ _id: id }, data));
      const g = this.st.giftsCatalog.find((x) => x.id === giftId) || this.st.giftsCatalog[0] || { icon: '🎁', name: 'هدية', price: 0.5 };
      const rewardLabel = rewardType === 'gift'
        ? `هدية ${g.icon} ${g.name} (${Number(g.price).toFixed(2)}$)`
        : `رصيد ${amount.toFixed(2)}$ (${Math.round(amount * 100)} نقطة)`;
      const item = Object.assign({ id, title, sponsor, mediaMode, duration, rewardType, giftId, amount, rewardLabel }, media);
      this._upsert(this.st.rewardedAds, editId, item);
      return true;
    },
    async delRewardAd(id) {
      const ad = this.st.rewardedAds.find((r) => r.id === id);
      if (ad && ad.videoKey) await MediaStore.del(ad.videoKey);
      this.st.rewardedAds = this.st.rewardedAds.filter((r) => r.id !== id);
      this.pushCfg();
    },

    // ---------- أدوات العرض والربط التفاعلي ----------
    walletBadgeHtml() {
      const pts = E(this.getPoints().toLocaleString('en-US'));
      return '<button type="button" class="eco-wallet-pill" data-c="go" data-v="mine" title="رصيد محفظتك ونقاطك — اضغط للشحن والاشتراكات">'
        + `💰 <span class="eco-wallet-lbl">المحفظة: </span><strong dir="ltr">${this.st.userBalance.toFixed(2)}$</strong><span class="eco-wallet-pts"> <small>(${pts} نقطة)</small></span></button>`;
    },

    _giftsGridHtml(attrName) {
      return '<div class="eco-gifts-grid">' + this.st.giftsCatalog.map((g) => '<button type="button" class="eco-gift-btn" ' + attrName + '="' + E(g.id) + '">'
        + `<span class="eco-gift-ico" aria-hidden="true">${E(g.icon)}</span>`
        + `<span class="eco-gift-nm">${E(g.name)}</span>`
        + `<span class="eco-gift-pr" dir="ltr">${Number(g.price).toFixed(2)}$</span>`
        + '</button>').join('') + '</div>';
    },

    _freeInventoryHtml(attrName) {
      const inv = this.st.userGiftInventory;
      if (!inv.length) return '<span class="muted sm">لا توجد هدايا مجانية حالياً. شاهد إعلاناً للحصول على هدية!</span>';
      return inv.map((item, idx) => `<button type="button" class="${BTN_SM} eco-btn-purple" ${attrName}="${idx}">${E(item.icon)} ${E(item.giftName)} (${Number(item.count)})</button>`).join('');
    },

    _promoBoxHtml(ads) {
      if (!ads.length) return '';
      const rows = ads.map((a) => '<div class="eco-promo-item">'
        + `<div class="eco-row-between"><strong>${E(a.business)}</strong><span class="badge">مروّج</span></div>`
        + `<p class="sm">${E(a.text)}</p>`
        + `<small class="muted">📍 ${E(a.region)} · 👁 ${Number(a.views || 0).toLocaleString('en-US')}</small>`
        + '</div>').join('');
      return '<div class="ctl-card eco-promo-box">'
        + `<div class="eco-card-hd"><strong>📣 عروض وحملات مروّجة</strong><button type="button" class="${BTN_SM}" data-eco="go-ads">📈 أعلن هنا</button></div>`
        + rows + '</div>';
    },

    _rewardAdsListHtml(ads) {
      if (!ads.length) return '<p class="muted sm">لا توجد إعلانات مكافآت حالياً.</p>';
      return ads.map((ad) => '<div class="eco-rad-card">'
        + '<div class="grow">'
        + `<div class="eco-rad-title"><strong>🎬 ${E(ad.title)}</strong> <span class="badge">${E(this.getMediaBadgeText(ad))}</span></div>`
        + `<div class="muted sm">${E(ad.sponsor)} · ${Number(ad.duration)} ثوانٍ</div>`
        + `<div class="eco-rad-rew"><span class="badge">🎁 ${E(ad.rewardLabel)}</span></div>`
        + '</div>'
        + `<button type="button" class="${BTN_SM} eco-btn-purple" data-eco="watch-ad" data-id="${E(ad.id)}">▶ مشاهدة</button>`
        + '</div>').join('');
    },

    /** قسيمة مدمجة للموجز: الحملات المروجة + دعم صناع المحتوى + حقيبة الهدايا + إعلانات المكافآت + الإضافات المدفوعة */
    renderFeedExtras(host, opts = {}) {
      if (!host) return;
      this.touch();
      const s = this.st;
      const pct = Number(s.platformCommissionPct) || 0;
      const ads = opts.hasLiveFeed ? s.activeAds.slice(0, 2) : s.activeAds;
      const promoHtml = this._promoBoxHtml(ads);
      const giftsHtml = this._giftsGridHtml('data-eco="gift-pick" data-id');
      const freeHtml = this._freeInventoryHtml('data-eco="free-gift" data-idx');
      const radHtml = this._rewardAdsListHtml(s.rewardedAds);
      const addonsHtml = this.renderAddonsRowsHtml();

      host.innerHTML = '<div class="eco-sec">'
        + promoHtml
        + '<div class="ctl-card">'
        + `<div class="eco-card-hd"><strong>🎁 دعم صناع المحتوى والهدايا</strong><span class="badge">عمولة المنصة: ${pct}%</span></div>`
        + '<p class="muted sm">اشحن محفظتك بكرت، ثم أرسل هدية من أسفل منشور أي صانع محتوى (زر 🎁 هدية)، أو استخدم هداياك المجانية. يحصل الصانع على حصته بعد خصم عمولة المنصة.</p>'
        + giftsHtml
        + `<div class="eco-inv-box"><strong>🎒 حقيبة الهدايا المجانية:</strong><div class="eco-inv-list">${freeHtml}</div></div>`
        + '</div>'
        + '<div class="ctl-card">'
        + '<div class="eco-card-hd"><strong>🎬 شاهد إعلاناً واحصل على هدية</strong><span class="badge">فيديو / بطاقة مكافأة</span></div>'
        + `<div class="eco-rad-list">${radHtml}</div>`
        + '</div>'
        + '<div class="ctl-card">'
        + `<div class="eco-card-hd"><strong>🧩 متجر الإضافات المميزة</strong><span class="badge">عمولة المتجر ${Number(s.addonCommissionPct)}%</span></div>`
        + addonsHtml
        + '</div></div>';
      this.bindEvents(host, opts.targetLabel || '', opts.targetId || 0);
    },

    renderAddonsRowsHtml() {
      return this.st.addonsCatalog.map((a) => {
        const action = a.purchased
          ? '<span class="badge eco-badge-ok">✔ تم الشراء</span>'
          : `<button type="button" class="${BTN_SM} btn-primary" data-eco="buy-addon" data-id="${E(a.id)}">شراء (${Number(a.price).toFixed(2)}$)</button>`;
        return '<div class="eco-addon-row">'
          + `<div class="grow"><strong>${E(a.name)}</strong><div class="muted sm">${E(a.desc)} · <b dir="ltr">${Number(a.price).toFixed(2)}$</b></div></div>`
          + action + '</div>';
      }).join('');
    },

    renderCatalogSection(host) {
      if (!host) return;
      this.touch();
      host.innerHTML = '<div class="ctl-card eco-catalog-card">'
        + '<div class="eco-card-hd"><strong>🧩 إضافات مميزة من الاقتصاد الرقمي</strong>'
        + `<span class="badge">رصيدك: ${this.st.userBalance.toFixed(2)}$ · عمولة المتجر ${Number(this.st.addonCommissionPct)}%</span></div>`
        + '<p class="muted sm">اشترِ الإضافات المدفوعة مباشرة من محفظتك، مع تقاسم شفاف لحصة المطور وعمولة المنصة.</p>'
        + this.renderAddonsRowsHtml() + '</div>';
      this.bindEvents(host);
    },

    /** القنوات المدفوعة VIP داخل تبويب القناة */
    renderChannelsSection(host) {
      if (!host) return;
      this.touch();
      const cards = this.st.vipChannels.map((ch) => {
        const btn = ch.joined
          ? '<span class="badge eco-badge-ok">✔ مشترك في القناة</span>'
          : `<button type="button" class="${BTN_SM} eco-btn-gold" data-eco="buy-vip-chan" data-id="${E(ch.id)}">اشتراك من المحفظة (${Number(ch.price).toFixed(2)}$)</button>`;
        return '<div class="ctl-card eco-vip-card">'
          + `<div class="eco-card-hd"><strong>${E(ch.icon)} ${E(ch.name)}</strong><span class="badge eco-badge-gold">${Number(ch.price).toFixed(2)}$ / ${E(ch.unit)}</span></div>`
          + `<p class="muted sm">${E(ch.desc)}</p>${btn}</div>`;
      }).join('');
      host.innerHTML = `<div class="eco-sec"><h4 class="eco-subttl">💎 القنوات المدفوعة (VIP)</h4>${cards}</div>`;
      this.bindEvents(host);
    },

    _pkgOptionsHtml(s) {
      return s.cardPackages.map((cp) => {
        const pts = E(this.formatPkgPointsDisplay(cp.size));
        const dur = E(this.formatPkgDurationDisplay(cp.duration));
        return `<option value="${E(cp.id)}">${E(cp.name)} — ${Number(cp.price).toFixed(2)}$ (${pts} | ${dur})</option>`;
      }).join('');
    },

    _subPlansHtml(s) {
      return s.subscriptionPlans.map((pl) => {
        const active = s.activePlans.includes(pl.name);
        let cls = 'eco-plan-card';
        if (pl.tone === 'warn') cls += ' gold';
        else if (pl.tone === 'info') cls += ' accent';
        const badgeTxt = pl.price === 0 ? E(pl.badge) : Number(pl.price).toFixed(2) + '$ / شهر';
        const feats = pl.features.map((f) => `<li>${E(f)}</li>`).join('');
        let actHtml = '';
        if (pl.price > 0) {
          actHtml = active
            ? '<span class="badge eco-badge-ok">✔ الباقة مفعلة حالياً</span>'
            : `<button type="button" class="${BTN_SM} eco-btn-gold" data-eco="buy-plan" data-id="${E(pl.id)}" data-name="${E(pl.name)}" data-price="${Number(pl.price)}">اشتراك (${Number(pl.price).toFixed(2)}$)</button>`;
        }
        return `<div class="${cls}"><div class="eco-card-hd"><strong>${E(pl.name)}</strong><span class="badge">${badgeTxt}</span></div><ul class="eco-feat-list">${feats}</ul>${actHtml}</div>`;
      }).join('');
    },

    _myLedgerHtml(s) {
      if (!s.ledgerEntries.length) return '';
      const rows = s.ledgerEntries.slice(0, 8).map((l) => { const v = l.net + l.share; return `<div class="eco-row-between sm"><span>${E(l.title)}</span><b dir="ltr" class="${v < 0 ? 'eco-neg' : 'eco-pos'}">${v > 0 ? '+' : ''}${v.toFixed(2)}$</b></div>`; }).join('');
      return `<div class="eco-mb"><strong class="sm">آخر الحركات</strong>${rows}</div>`;
    },
    _payoutStatus(st) { return st === 'paid' ? '✅ مدفوع' : st === 'rejected' ? '↩️ مرفوض' : '⏳ قيد المراجعة'; },
    /** مستحقات صانع المحتوى (من الهدايا والقنوات والإضافات) وطلب السحب */
    _earningsHtml(s) {
      if (!s.signedIn) return '';
      const pays = s.myPayouts.length ? s.myPayouts.map((x) => `<div class="eco-row-between sm"><span dir="ltr">${Number(x.amt).toFixed(2)}$ · ${E(x.method)}</span><span>${this._payoutStatus(x.st)}${x.note ? ' — ' + E(x.note) : ''}</span></div>`).join('') : '<p class="muted sm">لا طلبات سحب بعد.</p>';
      return '<div class="ctl-card">'
        + `<div class="eco-card-hd"><strong>🏦 مستحقاتي كصانع محتوى</strong><strong class="eco-money" dir="ltr">${s.userEarn.toFixed(2)}$</strong></div>`
        + `<p class="muted sm">تتجمع هنا حصتك من الهدايا والاشتراكات في قنواتك وإضافاتك بعد خصم عمولة المنصة. الحد الأدنى للسحب ${Number(s.minPayout).toFixed(2)}$ ويُحوَّل يدوياً بعد مراجعة المالك. الرصيد المشحون لا يُسحب.</p>`
        + '<div class="eco-grid-2"><div><label class="lbl" for="eco-po-amt">المبلغ ($)</label><input id="eco-po-amt" type="number" class="field" step="0.01" min="0" dir="ltr"></div>'
        + `<div><label class="lbl" for="eco-po-method">وسيلة الاستلام</label><input id="eco-po-method" class="field" maxlength="60" placeholder="${E((s.paymentMethods[0] && s.paymentMethods[0].name) || 'مثال: جيب')}"></div></div>`
        + '<label class="lbl" for="eco-po-acct">رقم الحساب / المحفظة</label><input id="eco-po-acct" class="field" dir="ltr" maxlength="80">'
        + '<div class="comm-bar"><button type="button" class="btn btn-primary" data-eco="payout-req">📤 طلب سحب</button></div>'
        + `<div class="eco-mb">${pays}</div></div>`;
    },

    /** قسم الشحن والباقات داخل تبويب اشتراكي */
    renderSubSection(host) {
      if (!host) return;
      this.touch();
      const s = this.st;
      if (!s.paymentMethods.find((p) => p.id === s.selectedPayMethodId) && s.paymentMethods.length) {
        s.selectedPayMethodId = s.paymentMethods[0].id;
      }
      const activePm = s.paymentMethods.find((p) => p.id === s.selectedPayMethodId);
      const pmBtns = s.paymentMethods.map((pm) => {
        const selCls = pm.id === s.selectedPayMethodId ? ' selected' : '';
        return `<button type="button" class="eco-pay-opt${selCls}" data-eco="sel-pm" data-id="${E(pm.id)}"><span class="eco-pay-ico" aria-hidden="true">${E(pm.icon)}</span><strong>${E(pm.name)}</strong><small class="muted">${E(pm.type)}</small></button>`;
      }).join('');
      const instrHtml = activePm ? `<div class="notice eco-pay-instr"><strong>${E(activePm.name)}:</strong> <span dir="auto">${E(activePm.account)}</span></div>` : '';
      host.innerHTML = '<div class="eco-sec">'
        + '<div class="ctl-card eco-wallet-card">'
        + `<div class="eco-card-hd"><strong>💰 محفظتي والنقاط</strong><strong class="eco-money" dir="ltr">${s.userBalance.toFixed(2)}$</strong></div>`
        + `<p class="muted sm">الرصيد المتاح: <b>${E(this.getPoints().toLocaleString('en-US'))} نقطة</b> (كل 1$ = 100 نقطة) · يُستخدم لشحن الباقات والهدايا والترويج والإضافات.</p>`
        + (s.walletId ? `<div class="eco-wid"><span>🆔 رقم محفظتك (أعطه لمن يريد تحويل نقاط لك):</span> <b dir="ltr">#${Number(s.walletId)}</b> <button type="button" class="btn btn-sm" data-eco="wid-copy">📋 نسخ</button><button type="button" class="btn btn-sm" data-eco="wid-share">📤 مشاركة</button></div>` : '')
        + `<div class="comm-bar"><button type="button" class="btn btn-sm btn-primary" data-eco="vault-open">🎟 مشترياتي (${(s.vault || []).filter((v) => v.st === 'ok').length})</button><button type="button" class="btn btn-sm" data-eco="xfer-open">💸 تحويل نقاط لصديق</button><button type="button" class="btn btn-sm" data-eco="agents-open">🏪 الوكلاء ونقاط البيع</button></div>`
        + this._myLedgerHtml(s)
        + '</div>'
        + '<div class="ctl-card">'
        + '<div class="eco-card-hd"><strong>💳 شحن رصيد المحفظة</strong></div>'
        + '<p class="muted sm">1. اختر وسيلة الدفع:</p>'
        + `<div class="eco-pay-grid">${pmBtns}</div>${instrHtml}`
        + '<p class="muted sm">2. حوّل المبلغ، وأرسل إيصال الحوالة للمالك ليصدر لك كرت شحن (9 أرقام).</p>'
        + '<label class="lbl" for="eco-pin-inp">3. رمز الكرت (9 أرقام):</label>'
        + '<input id="eco-pin-inp" type="text" class="field" dir="ltr" maxlength="12" inputmode="numeric" placeholder="مثال: 849201735">'
        + `<div class="comm-bar"><button type="button" class="btn btn-primary" data-eco="recharge">✅ شحن الرصيد</button></div>${s.signedIn ? '' : '<p class="eco-neg sm">سجّل الدخول من تبويب «حسابي» لتفعيل محفظتك.</p>'}`
        + '</div>'
        + this._earningsHtml(s)
        + `<div class="ctl-card"><div class="eco-card-hd"><strong>👑 باقات اشتراك العيسائي برو</strong></div><div class="eco-plans-list">${this._subPlansHtml(s)}</div></div>`
        + '</div>';
      this.bindEvents(host);
    },

    /** تبويب الترويج (ads) */
    renderAdsView(host) {
      if (!host) return;
      this.touch();
      const s = this.st;
      const pkgOpts = s.adPackages.map((p) => `<option value="${E(p.id)}">${E(p.name)} (${Number(p.price).toFixed(2)}$) - ${E(p.desc)}</option>`).join('');
      const regOpts = s.geoTargets.map((g) => `<option value="${E(g.name)}">${E(g.name)} (${E(g.type)})</option>`).join('');
      const activeList = s.activeAds.length ? s.activeAds.map((ad) => '<div class="eco-promo-item">'
        + `<div class="eco-row-between"><strong>${E(ad.business)}</strong><span class="badge">نشط</span></div>`
        + `<p class="sm">${E(ad.text)}</p>`
        + `<small class="muted">📍 ${E(ad.region)} · المشاهدات: ${Number(ad.views || 0).toLocaleString('en-US')}</small></div>`).join('')
        : '<p class="muted sm">لا توجد حملات نشطة.</p>';

      host.innerHTML = '<div class="eco-sec"><div class="ctl-card">'
        + `<div class="eco-card-hd"><strong>📣 إنشاء حملة ترويجية جديدة</strong>${this.walletBadgeHtml()}</div>`
        + '<label class="lbl" for="eco-ad-biz">اسم النشاط التجاري أو الإضافة:</label>'
        + '<input id="eco-ad-biz" type="text" class="field" maxlength="80" placeholder="مثال: متجر العيسائي">'
        + '<label class="lbl" for="eco-ad-txt">نص الإعلان الترويجي:</label>'
        + '<textarea id="eco-ad-txt" class="field" rows="2" maxlength="400" placeholder="اكتب تفاصيل عرضك التجاري هنا..."></textarea>'
        + '<label class="lbl" for="eco-ad-pkg">اختر باقة الترويج:</label>'
        + `<select id="eco-ad-pkg" class="field">${pkgOpts}</select>`
        + '<label class="lbl" for="eco-ad-reg">الاستهداف الجغرافي / المنصة:</label>'
        + `<select id="eco-ad-reg" class="field">${regOpts}</select>`
        + '<div class="comm-bar"><button type="button" class="btn btn-success" data-eco="launch-ad">🚀 إطلاق الحملة الإعلانية</button></div>'
        + '</div><div class="ctl-card">'
        + `<div class="eco-card-hd"><strong>📋 الحملات الإعلانية النشطة</strong><span class="badge">${s.activeAds.length} حملات نشطة</span></div>`
        + activeList + '</div></div>';
      this.bindEvents(host);
    },

    _voucherHtml(vc, masked) {
      const cls = vc.used ? ' used' : '';
      const pinLbl = vc.used ? 'مستخدم ✔' : (masked ? 'مخزّن مشفّراً' : 'رقم الكرت (9 أرقام)');
      const rev = !vc.used && vc.ref ? `<button type="button" class="${BTN_SM}" data-eco="card-revoke" data-ref="${E(vc.ref)}">🗑️ حذف</button>` : '';
      return `<div class="eco-vc-item${cls}">`
        + `<div class="eco-vc-hd"><span>🛡️ العيسائي برو</span><span class="eco-vc-pr">${Number(vc.price).toFixed(2)}$</span></div>`
        + `<div class="eco-vc-pkg">${E(vc.pkgName)}${vc.size ? ' • ' + E(vc.size) : ''}</div>`
        + `<div class="eco-vc-pin"><small>${pinLbl}</small><strong dir="ltr">${E(vc.pin)}</strong></div>`
        + `<div class="eco-vc-ft"><span>${vc.duration ? 'المدة: ' + E(vc.duration) : ''}${rev}</span><span dir="ltr">${E(vc.ref)}</span></div></div>`;
    },
    /** كروت أُنتجت الآن (أرقامها ظاهرة مرة واحدة في الذاكرة فقط) — هي التي تُطبع */
    renderFreshCardsHtml() { return (this._fresh || []).map((v) => this._voucherHtml(v, false)).join(''); },
    renderVoucherCardsHtml() {
      return this.renderFreshCardsHtml() + this.st.generatedVoucherCards.map((v) => this._voucherHtml(v, true)).join('');
    },

    _renderCardsTab(s) {
      const cols = Number(s.sheetCols) === 3 ? 3 : 4;
      const pkgRows = s.cardPackages.map((cp) => '<tr>'
        + `<td><strong>${E(cp.name)}</strong></td>`
        + `<td><span class="badge">${Number(cp.price).toFixed(2)}$</span></td>`
        + `<td>${E(this.formatPkgPointsDisplay(cp.size))}</td>`
        + `<td>${E(this.formatPkgDurationDisplay(cp.duration))}</td>`
        + _crudBtns('pkg', cp.id) + '</tr>').join('');

      return '<div class="ctl-card eco-batch-card">'
        + '<div class="eco-card-hd"><strong>🖨️ إنتاج وطباعة كروت الشحن والباقات</strong></div>'
        + '<div class="eco-grid-2">'
        + `<div><label class="lbl" for="eco-batch-pkg">اختر الباقة / فئة الكرت:</label><select id="eco-batch-pkg" class="field">${this._pkgOptionsHtml(s)}</select></div>`
        + '<div><label class="lbl" for="eco-batch-qty">عدد الكروت المراد إنتاجها:</label><input id="eco-batch-qty" type="number" class="field" min="1" max="100" value="8" dir="ltr"></div>'
        + '<div><label class="lbl" for="eco-sheet-cols">تخطيط الورقة (عدد الرصات):</label>'
        + `<select id="eco-sheet-cols" class="field" data-eco-cols><option value="3"${cols === 3 ? ' selected' : ''}>3 رصات في الورقة</option><option value="4"${cols === 4 ? ' selected' : ''}>4 رصات في الورقة</option></select></div>`
        + '<div class="eco-align-end"><button type="button" class="btn eco-btn-gold eco-btn-block" data-eco="gen-batch">⚡ إنتاج وعرض ورقة A4</button></div>'
        + '</div>'
        + '<p class="muted sm">🔐 أرقام الكروت تُحفظ في الخادم مشفّرة ولا يمكن استرجاعها: تظهر مرة واحدة عند الإنتاج، فانسخها أو اطبعها فوراً.</p>'
        + `<div class="eco-voucher-bar"><strong>✅ كروت الخادم: <span>${s.generatedVoucherCards.length}</span> · ظاهرة الآن: <span>${(this._fresh || []).length}</span></strong>`
        + `<div class="comm-bar"><button type="button" class="${BTN_SM}" data-eco="copy-vouchers">📋 نسخ</button><button type="button" class="${BTN_SM} btn-primary" data-eco="print-vouchers">🖨️ آخر دفعة (A4)</button></div></div>`
        + `<div class="comm-bar"><button type="button" class="btn" data-eco="cards-toggle" aria-expanded="${this._showCards ? 'true' : 'false'}">${this._showCards ? '🙈 إخفاء قائمة الكروت' : '📋 عرض قائمة الكروت (' + (s.generatedVoucherCards.length + (this._fresh || []).length) + ')'}</button></div>`
        + (this._showCards ? `<div class="eco-vouchers-grid${cols === 4 ? ' cols-4' : ''}" id="eco-vouchers-grid">${this.renderVoucherCardsHtml()}</div>` : '')
        + '</div>'
        + `<div class="eco-row-between eco-mb"><strong>فئات الباقات والكروت:</strong><button type="button" class="${BTN_SM} btn-primary" data-eco="pkg-modal">➕ إضافة باقة أو كرت</button></div>`
        + '<div class="eco-table-wrap"><table class="eco-table"><thead><tr><th>اسم الباقة / الكرت</th><th>السعر ($)</th><th>النقاط / الرصيد</th><th>مدة الصلاحية</th><th>إجراءات</th></tr></thead>'
        + `<tbody>${pkgRows}</tbody></table></div>`;
    },

    _renderGeoTab(s) {
      const rows = s.geoTargets.map((g) => '<tr>'
        + `<td><strong>${E(g.name)}</strong></td>`
        + `<td><span class="badge">${E(g.type)}</span></td>`
        + `<td class="muted">${E(g.note || '-')}</td>`
        + _crudBtns('geo', g.id) + '</tr>').join('');
      return `<div class="eco-row-between eco-mb"><strong>جهات الاستهداف الجغرافي والرقمي:</strong><button type="button" class="${BTN_SM} btn-primary" data-eco="geo-modal">➕ إضافة جهة استهداف</button></div>`
        + '<div class="eco-table-wrap"><table class="eco-table"><thead><tr><th>الجهة / النطاق</th><th>التصنيف</th><th>ملاحظات</th><th>إجراءات</th></tr></thead>'
        + `<tbody>${rows}</tbody></table></div>`;
    },

    _renderGiftsTab(s, pct) {
      const rows = s.giftsCatalog.map((g) => {
        const sp = this.calcSplit(g.price, pct);
        return `<tr><td class="eco-ico-cell">${E(g.icon)}</td><td><strong>${E(g.name)}</strong></td><td dir="ltr">${Number(g.price).toFixed(2)}$</td>`
          + `<td class="eco-pos" dir="ltr">${sp.platCut.toFixed(2)}$</td><td class="eco-escrow" dir="ltr">${sp.creatorCut.toFixed(2)}$</td>${_crudBtns('gift', g.id)}</tr>`;
      }).join('');
      return '<div class="ctl-card"><div class="eco-card-hd"><strong>💹 العمولات وحد السحب</strong></div><div class="eco-grid-2">'
        + `<div><label class="lbl" for="eco-comm-inp">عمولة الهدايا والقنوات (%)</label><input id="eco-comm-inp" type="number" class="field" min="0" max="90" step="1" value="${pct}" dir="ltr"></div>`
        + `<div><label class="lbl" for="eco-addc-inp">عمولة متجر الإضافات (%)</label><input id="eco-addc-inp" type="number" class="field" min="0" max="90" step="1" value="${Number(s.addonCommissionPct) || 0}" dir="ltr"></div>`
        + `<div><label class="lbl" for="eco-minpay-inp">أقل مبلغ للسحب ($)</label><input id="eco-minpay-inp" type="number" class="field" min="1" max="1000" step="1" value="${Number(s.minPayout) || 5}" dir="ltr"></div>`
        + `<div class="eco-align-end"><button type="button" class="btn btn-success eco-btn-block" data-eco="comm-save">💾 حفظ</button></div></div></div>`
        + `<div class="eco-row-between eco-mb"><strong>قائمة الهدايا:</strong><button type="button" class="${BTN_SM} eco-btn-gold" data-eco="gift-modal">➕ إضافة هدية</button></div>`
        + `<div class="eco-table-wrap"><table class="eco-table"><thead><tr><th>الرمز</th><th>الاسم</th><th>السعر</th><th>حصة المنصة (${pct}%)</th><th>حصة الصانع</th><th>إجراءات</th></tr></thead>`
        + `<tbody>${rows}</tbody></table></div>`;
    },

    _renderPaymentsTab(s) {
      const rows = s.paymentMethods.map((pm) => `<tr><td class="eco-ico-cell">${E(pm.icon)}</td><td><strong>${E(pm.name)}</strong></td><td>${E(pm.type)}</td><td dir="auto">${E(pm.account)}</td>${_crudBtns('pay', pm.id)}</tr>`).join('');
      return `<div class="eco-row-between eco-mb"><strong>وسائل الدفع وحسابات الاستلام:</strong><button type="button" class="${BTN_SM} btn-primary" data-eco="pay-modal">➕ إضافة وسيلة دفع</button></div>`
        + `<div class="eco-table-wrap"><table class="eco-table"><thead><tr><th>الأيقونة</th><th>الاسم</th><th>النوع</th><th>بيانات الحساب</th><th>إجراءات</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    },

    /** المجاني عند الكميات: أعلى قاعدة min ≤ الكمية */
    bulkFree(qty) { const r = (this.st.bulkRules || []).filter((x) => x.min <= qty).sort((a, b) => b.min - a.min)[0]; return r ? r.free : 0; },
    _renderSecTab(s) {
      const fmt = (t) => new Date(t).toLocaleString('ar', { dateStyle: 'short', timeStyle: 'short' });
      const list = (s.ownerAudit || []).map((r) => `<div class="eco-vrow${r.kind === 'alert' ? ' eco-alert' : ''}"><div><strong>${r.kind === 'alert' ? '⚠️ تنبيه' : '📝'} ${E(r.who)}</strong><div class="muted sm" dir="auto">${E(r.detail)}</div></div><small class="muted" dir="ltr">${E(fmt(r.ts))}</small></div>`).join('');
      return '<div class="ctl-card"><div class="eco-card-hd"><strong>🛡️ حدود التحويل بين المحافظ</strong></div>'
        + '<p class="muted sm">تحمي المحافظ من الاستغلال: حد للعملية الواحدة وحد يومي (24 ساعة) لكل حساب. التحويلات الكبيرة أو الكثيرة المتفرقة تمرّ لكنها تُسجَّل كتنبيه لك أدناه.</p>'
        + `<label class="lbl" for="eco-xmax">الحد الأقصى للعملية الواحدة ($)</label><input class="field" id="eco-xmax" inputmode="decimal" dir="ltr" value="${E(s.xferMax)}">`
        + `<label class="lbl" for="eco-xday">الحد اليومي لكل حساب ($)</label><input class="field" id="eco-xday" inputmode="decimal" dir="ltr" value="${E(s.xferDaily)}">`
        + '<div class="comm-bar"><button type="button" class="btn btn-success" data-eco="sec-save">💾 حفظ الحدود</button></div></div>'
        + '<div class="ctl-card"><div class="eco-card-hd"><strong>💾 نسخة احتياطية للحسابات</strong></div><p class="muted sm">ملف يضم المحافظ والحركات والكروت (دون أرقامها) وطلبات السحب والوكلاء وسجل التدقيق. احتفظ به في مكان آمن.</p>'
        + '<div class="comm-bar"><button type="button" class="btn btn-primary" data-eco="owner-backup">⬇️ تنزيل النسخة الاحتياطية</button></div></div>'
        + '<div class="ctl-card"><div class="eco-card-hd"><strong>🔔 إشعارات أندرويد (Firebase)</strong></div>' + (s.ownerPush ? (s.ownerPush.configured ? `<p class="sm">✅ مفعّلة على الخادم • أجهزة المالك: <b>${Number(s.ownerPush.owner)}</b> • أجهزة المستخدمين: <b>${Number(s.ownerPush.users)}</b></p>` : '<p class="sm">⚠️ غير مفعّلة: أضف السر <code>FCM_SERVICE_ACCOUNT</code> في Cloudflare لتصل الإشعارات والتطبيق مغلق.</p>') : '<p class="muted sm">تعذّر جلب الحالة.</p>') + '<p class="muted sm">تصلك على الهاتف: تنبيهات الأمان، طلبات الشراء والاشتراك الجديدة، طلبات السحب وطلبات الوكالة. ويصل المستخدم: التحويلات الواردة وقبول/رفض طلباته.</p></div>'
        + '<div class="ctl-card"><div class="eco-card-hd"><strong>🧪 أجهزة الاختبار</strong></div><p class="muted sm">أجهزة الاختبار لا تُحتسب في إحصاءات الجمهور. المتصفحات الآلية (مثل فحوص CI) تُوسَم تلقائياً. الموسومة الآن: <b>' + Number((s.ownerTd || {}).count || 0) + '</b>.</p>'
        + '<div class="comm-bar"><button type="button" class="btn btn-primary" data-eco="td-this">🧪 وسم هذا الجهاز كاختبار / إلغاء الوسم</button><button type="button" class="btn" data-eco="td-oneshot">🧹 وسم الزيارات العابرة القديمة</button><button type="button" class="btn" data-eco="td-clear">↩ تراجع عن الوسم التلقائي</button></div></div>'
        + '<div class="ctl-card"><div class="eco-card-hd"><strong>🗄️ نسخ الخادم اليومية</strong></div><p class="muted sm">يحفظ الخادم نسخة تلقائية كل يوم (آخر 7 نسخ) داخل قاعدة البيانات. نزّل منها ما شئت، أو احفظ نسخة جديدة الآن.</p>'
        + ((s.ownerBackups || []).map((b) => `<div class="eco-vrow"><div><strong>${b.kind === 'cron' ? '🕒 تلقائية' : '✋ يدوية'}</strong> <small class="muted">${Math.round(b.size / 1024)} KB</small><div class="muted sm" dir="ltr">${E(fmt(b.ts))}</div></div><button type="button" class="${BTN_SM}" data-eco="bak-get" data-id="${Number(b.id)}">⬇️</button></div>`).join('') || '<p class="muted sm">لا نسخ بعد. أول نسخة تلقائية تُحفظ عند أول تشغيل للجدولة.</p>')
        + '<div class="comm-bar"><button type="button" class="btn btn-primary" data-eco="bak-now">💾 احفظ نسخة الآن</button></div></div>'
        + `<div class="eco-row-between eco-mb"><strong>سجل التدقيق والتنبيهات (${(s.ownerAudit || []).length})</strong><button type="button" class="${BTN_SM}" data-eco="audit-toggle">${s.showAudit ? '🙈 إخفاء' : '👁 عرض'}</button></div>`
        + (s.showAudit ? (list || '<p class="muted sm">لا سجلات بعد.</p>') : `<p class="muted sm">${s.ownerAlerts ? '⚠️ لديك ' + s.ownerAlerts + ' تنبيه نشاط غير معتاد. اضغط «عرض».' : 'لا تنبيهات. كل عملية تجريها تُسجَّل هنا.'}</p>`);
    },
    _renderAgentsTab(s) {
      const stl = { active: ['معتمد', 'eco-pos'], pending: ['بانتظار الاعتماد', ''], off: ['موقوف', 'eco-neg'] };
      const rows = (s.ownerAgents || []).map((a) => `<div class="eco-addon-row"><div class="grow"><strong>${E(a.name)}</strong>${a.vf ? ' <span class="badge eco-pos">✅ موثوق</span>' : ''} <span class="badge ${stl[a.st] ? stl[a.st][1] : ''}">${E(stl[a.st] ? stl[a.st][0] : a.st)}</span><div class="muted sm" dir="auto">${E((a.lv || []).filter(Boolean).join(' › ') || 'بلا عنوان')} · <span dir="ltr">${E(a.phone)}</span>${a.uid ? ' · محفظة #' + Number(a.uid) : ''}${a.note ? ' · ' + E(a.note) : ''}</div></div>`
        + (a.st === 'active' ? `<button type="button" class="${BTN_SM}" data-eco="agent-st" data-id="${Number(a.id)}" data-st="off">⏸ إيقاف</button>` : `<button type="button" class="${BTN_SM} btn-primary" data-eco="agent-st" data-id="${Number(a.id)}" data-st="active">✅ اعتماد</button>`)
        + `<button type="button" class="${BTN_SM}" data-eco="agent-vf" data-id="${Number(a.id)}" data-vf="${a.vf ? 0 : 1}" title="شارة موثوق">${a.vf ? '🏅 إلغاء التوثيق' : '🏅 توثيق'}</button><button type="button" class="${BTN_SM}" data-eco="agent-edit" data-id="${Number(a.id)}">✏️</button><button type="button" class="${BTN_SM}" data-eco="agent-del" data-id="${Number(a.id)}" aria-label="حذف">🗑</button></div>`).join('');
      return '<div class="ctl-card"><div class="eco-card-hd"><strong>🎁 عروض الكميات (مجاني عند الشراء بالجملة)</strong></div>'
        + '<p class="muted sm">سطر لكل قاعدة بصيغة «عدد الكروت:المجاني». مثال «10:1» يعني: من يشتري 10 كروت يحصل على كرت إضافي مجاناً. تظهر للعميل في نافذة الشراء.</p>'
        + `<textarea id="eco-bulk-inp" class="field" rows="3" dir="ltr" placeholder="10:1&#10;50:8">${E((s.bulkRules || []).map((r) => r.min + ':' + r.free).join('\n'))}</textarea>`
        + '<label class="lbl" for="eco-lv-inp">مستويات عنوان الوكلاء (سطر لكل مستوى، حتى 6)</label>'
        + `<textarea id="eco-lv-inp" class="field" rows="5">${E((s.agentLevels || []).join('\n'))}</textarea>`
        + '<div class="comm-bar"><button type="button" class="btn btn-success" data-eco="agents-save">💾 حفظ العروض والمستويات</button></div></div>'
        + `<div class="eco-row-between eco-mb"><strong>الوكلاء ونقاط البيع (${(s.ownerAgents || []).length}):</strong><button type="button" class="${BTN_SM} btn-primary" data-eco="agent-edit" data-id="0">➕ إضافة وكيل</button></div>`
        + (rows || '<p class="muted sm">لا وكلاء بعد. تصلك هنا طلبات «كن وكيلاً» لتعتمدها.</p>');
    },
    async _agentDialog(id) {
      const s = this.st, cur = id ? (s.ownerAgents || []).find((a) => a.id === id) : null, lv = s.agentLevels || [];
      const v = await UI.dialog({ title: cur ? '✏️ تعديل وكيل' : '➕ إضافة وكيل', okText: '💾 حفظ', fields: [{ id: 'name', label: 'اسم الوكيل / المحل', value: cur ? cur.name : '', required: true }, { id: 'phone', label: 'الهاتف', value: cur ? cur.phone : '', required: true }, { id: 'uid', label: 'رقم محفظته (اختياري)', value: cur && cur.uid ? String(cur.uid) : '' }].concat(lv.map((l, i) => ({ id: 'l' + i, label: l, value: cur && cur.lv ? cur.lv[i] || '' : '' }))).concat([{ id: 'note', label: 'ملاحظة (اختياري)', value: cur ? cur.note : '' }]) });
      if (!v) return;
      const r = await this._owner('/agents', 'POST', { id: id || 0, uid: Number(v.uid) || 0, name: v.name, phone: v.phone, note: v.note, st: cur ? cur.st : 'active', lv: lv.map((_, i) => v['l' + i] || '') });
      if (!r.ok) return UI.toast(r.error, 'warn'); UI.toast('تم الحفظ', 'success'); await this._syncOwner(); this.refreshHosts();
    },
    /** دليل الوكلاء ونقاط البيع: تصفية متدرجة بالدولة ثم المحافظة… حسب المستويات التي حددها المالك */
    async openAgents() {
      const root = document.getElementById('dialog-root'); if (!root) return;
      const ov = document.createElement('div'); ov.className = 'dialog-overlay';
      ov.innerHTML = '<div class="dialog eco-agents" role="dialog" aria-modal="true" aria-label="الوكلاء"><h3>🏪 الوكلاء ونقاط البيع</h3><p class="muted">جارٍ التحميل…</p></div>'; root.appendChild(ov);
      const d = await this._public('/agents'), box = ov.firstChild;
      if (!d) { box.innerHTML = '<h3>🏪 الوكلاء ونقاط البيع</h3><p class="eco-neg">تعذّر الاتصال بالخادم.</p><div class="dialog-actions"><button type="button" class="btn" data-g="x">إغلاق</button></div>'; ov.onclick = (e) => { if (e.target.closest('[data-g=x]')) ov.remove(); }; return; }
      const levels = d.levels || [], items = d.items || []; let path = [], q = '';
      const draw = () => {
        const inPath = items.filter((a) => path.every((p, i) => (a.lv[i] || '') === p) && (!q || (a.name + ' ' + a.lv.join(' ') + ' ' + a.note + ' ' + a.phone).toLowerCase().includes(q)));
        const next = path.length < levels.length ? [...new Map(inPath.filter((a) => a.lv[path.length]).map((a) => [a.lv[path.length], 0])).keys()] : [];
        const crumbs = path.map((p, i) => `<button type="button" class="btn btn-sm" data-g="up" data-i="${i}">${E(levels[i])}: ${E(p)} ✕</button>`).join(' ');
        const chips = next.map((n) => `<button type="button" class="btn btn-sm btn-primary" data-g="pick" data-v="${E(n)}">${E(n)} (${inPath.filter((a) => a.lv[path.length] === n).length})</button>`).join(' ');
        const cards = inPath.slice(0, 60).map((a) => `<div class="eco-vrow"><div><strong>${E(a.name)}</strong>${a.vf ? ' <span class="badge eco-pos" title="وكيل موثّق من المالك">✅ موثوق</span>' : ''}<div class="muted sm" dir="auto">${E(a.lv.filter(Boolean).join(' › '))}${a.note ? ' · ' + E(a.note) : ''}${a.w ? ' · محفظة #' + Number(a.w) : ''}</div></div><div class="eco-vact"><a class="btn btn-sm btn-primary" href="tel:${E(a.phone.replace(/[^\d+]/g, ''))}">📞 اتصال</a>${a.w ? `<button type="button" class="btn btn-sm" data-g="xfer" data-w="${Number(a.w)}">💸 حوّل له</button>` : ''}<button type="button" class="btn btn-sm" data-g="cp" data-v="${E(a.phone)}">📋</button></div></div>`).join('');
        box.innerHTML = `<h3>🏪 الوكلاء ونقاط البيع</h3><p class="muted sm">اشترِ كروت الشحن من أقرب وكيل لك. اختر منطقتك خطوة خطوة أو ابحث.</p>
          <input type="search" class="field" id="eco-ag-q" placeholder="ابحث بالاسم أو المنطقة…" value="${E(q)}" aria-label="بحث في الوكلاء">
          ${crumbs ? '<div class="eco-vact eco-mb">' + crumbs + '</div>' : ''}${next.length ? `<p class="muted sm">${E(levels[path.length])}:</p><div class="eco-vact eco-mb">${chips}</div>` : ''}
          ${cards || '<p class="muted">' + (items.length ? 'لا وكلاء في هذا النطاق.' : 'لا وكلاء معتمدون بعد في منطقتك. يمكنك طلب الشراء مباشرة من المالك.') + '</p>'}
          <div class="dialog-actions"><button type="button" class="btn btn-primary" data-g="apply">🤝 كن وكيلاً</button><button type="button" class="btn" data-g="x">إغلاق</button></div>`;
        const qi = box.querySelector('#eco-ag-q'); qi.addEventListener('input', () => { q = qi.value.trim().toLowerCase(); const pos = qi.selectionStart; draw(); const n = box.querySelector('#eco-ag-q'); n.focus(); n.setSelectionRange(pos, pos); });
      };
      draw();
      ov.addEventListener('click', (e) => {
        const b = e.target.closest('[data-g]'); if (!b) return; const a = b.dataset.g;
        if (a === 'x') return ov.remove();
        if (a === 'pick') { path.push(b.dataset.v); return draw(); }
        if (a === 'up') { path = path.slice(0, +b.dataset.i); return draw(); }
        if (a === 'cp') return navigator.clipboard.writeText(b.dataset.v).then(() => UI.toast('تم نسخ الرقم', 'success'), () => {});
        if (a === 'xfer') { ov.remove(); return this.openTransfer(+b.dataset.w); }
        if (a === 'apply') { ov.remove(); this.openAgentApply(); }
      });
    },
    async openAgentApply() {
      const lv = this.st.agentLevels || [], mine = await this._user('/agent/mine');
      if (!mine.ok) return UI.toast(mine.error, 'warn', 5000);
      const cur = mine.agent, stTxt = { active: 'أنت وكيل معتمد ✅', pending: 'طلبك قيد المراجعة ⏳', off: 'حسابك كوكيل موقوف' };
      const v = await UI.dialog({ title: '🤝 اعتماد وكيل / نقطة بيع', message: (cur ? stTxt[cur.st] + '. ' : '') + 'يظهر اسمك وهاتفك وعنوانك للعملاء بعد موافقة المالك، فيشترون منك الكروت ويشحنون بها. (تعديل بياناتك يعيدها للمراجعة)', okText: cur ? 'تحديث الطلب' : 'إرسال الطلب', fields: [{ id: 'name', label: 'اسم المحل أو الوكيل', value: cur ? cur.name : '', required: true }, { id: 'phone', label: 'رقم الهاتف', value: cur ? cur.phone : '', required: true }].concat(lv.map((l, i) => ({ id: 'l' + i, label: l, value: cur && cur.lv ? cur.lv[i] || '' : '' }))).concat([{ id: 'note', label: 'ملاحظة (اختياري)', value: cur ? cur.note : '' }]) });
      if (!v) return;
      const r = await this._need(await this._user('/agent/apply', 'POST', { name: v.name, phone: v.phone, note: v.note, lv: lv.map((_, i) => v['l' + i] || '') }));
      UI.toast(r.ok ? '✅ وصل طلبك للمالك وسيراجعه' : r.error, r.ok ? 'success' : 'warn', 5000);
    },
    _renderRadTab(s) {
      const rows = s.rewardedAds.map((ad) => `<tr><td><strong>${E(ad.title)}</strong></td><td><span class="badge">${E(this.getMediaBadgeText(ad))}</span></td><td>${Number(ad.duration)} ث</td><td>${E(ad.rewardLabel)}</td>${_crudBtns('rad', ad.id)}</tr>`).join('');
      return `<div class="eco-row-between eco-mb"><strong>إعلانات المكافآت ورفع الفيديو:</strong><button type="button" class="${BTN_SM} eco-btn-purple" data-eco="rad-modal">➕ إضافة إعلان / فيديو</button></div>`
        + `<div class="eco-table-wrap"><table class="eco-table"><thead><tr><th>العنوان</th><th>الوسائط</th><th>المدة</th><th>المكافأة</th><th>إجراءات</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    },

    _ledgerTableHtml(items) {
      const rows = (items || []).length ? items.map((x) => `<tr><td dir="ltr">${E(new Date(x.ts).toLocaleString('en-GB'))}</td><td>${E(x.name || '#' + x.uid)}</td><td>${E(x.kind)}</td><td dir="ltr">${Number(x.bal).toFixed(2)}$</td><td dir="ltr">${Number(x.earn).toFixed(2)}$</td><td>${E(x.meta || '')}</td></tr>`).join('')
        : '<tr><td colspan="6" class="muted">لا حركات.</td></tr>';
      return `<div class="eco-table-wrap"><table class="eco-table"><thead><tr><th>الوقت</th><th>المستخدم</th><th>النوع</th><th>رصيد</th><th>مستحقات</th><th>التفاصيل</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    },
    _searchHtml(r) {
      const sec = (t, n, h) => (n ? `<h5 class="eco-subttl">${t} (${n})</h5>${h}` : '');
      const users = (r.users || []).map((u) => `<div class="eco-addon-row"><div class="grow"><strong>#${Number(u.id)} ${E(u.name)}</strong><div class="muted sm" dir="auto">${E(u.ident || '')} · رصيد <b dir="ltr">${Number(u.bal).toFixed(2)}$</b> · مستحقات <b dir="ltr">${Number(u.earn).toFixed(2)}$</b></div></div>`
        + `<button type="button" class="${BTN_SM}" data-eco="owner-ledger" data-uid="${Number(u.id)}">📒 السجل</button> <button type="button" class="${BTN_SM}" data-eco="owner-adjust" data-uid="${Number(u.id)}" data-to="bal">⚖️ رصيد</button> <button type="button" class="${BTN_SM}" data-eco="owner-adjust" data-uid="${Number(u.id)}" data-to="earn">⚖️ مستحقات</button></div>`).join('');
      const cards = (r.cards || []).map((c) => `<div class="eco-addon-row"><div class="grow"><strong dir="ltr">${E(c.ref)}</strong> · ${E(c.pkgname)} · ${Number(c.price).toFixed(2)}$<div class="muted sm">آخر 3 أرقام: <b dir="ltr">${E(c.hint)}</b> · ${c.revoked ? 'ملغى' : c.used_by ? 'مستخدم بواسطة #' + Number(c.used_by) : 'غير مستخدم'}</div></div></div>`).join('');
      const pays = (r.payouts || []).map((x) => `<div class="eco-addon-row"><div class="grow"><strong>#${Number(x.id)} ${E(x.name || '')}</strong> · <b dir="ltr">${Number(x.amt).toFixed(2)}$</b><div class="muted sm" dir="auto">${E(x.method)} · ${E(x.acct)} · ${this._payoutStatus(x.st)}</div></div></div>`).join('');
      const none = !(r.users || []).length && !(r.cards || []).length && !(r.payouts || []).length && !(r.ledger || []).length ? '<p class="muted sm">لا نتائج.</p>' : '';
      return none + sec('👤 المستخدمون', (r.users || []).length, users) + sec('🎟️ الكروت', (r.cards || []).length, cards) + sec('🏦 طلبات السحب', (r.payouts || []).length, pays) + sec('📒 الحركات', (r.ledger || []).length, this._ledgerTableHtml(r.ledger));
    },
    _renderMoneyTab(s) {
      const sm = s.ownerSummary;
      const kpi = sm ? '<div class="ctl-stats">'
        + `<div><b dir="ltr">${Number(sm.usersBal).toFixed(2)}$</b><span>أرصدة المستخدمين (التزام)</span></div>`
        + `<div><b class="eco-escrow" dir="ltr">${Number(sm.creatorsEarn).toFixed(2)}$</b><span>مستحقات الصناع</span></div>`
        + `<div><b class="eco-pos" dir="ltr">${Number(sm.platformProfit).toFixed(2)}$</b><span>أرباح المنصة</span></div>`
        + `<div><b dir="ltr">${Number(sm.devPool).toFixed(2)}$</b><span>حصة المطورين</span></div>`
        + `<div><b dir="ltr">${Number(sm.payouts.paidAmt).toFixed(2)}$</b><span>المدفوع للصناع</span></div></div>`
        : '<p class="muted sm">⏳ لم تصل الأرقام بعد…</p>';
      const pend = s.ownerPayouts.length ? s.ownerPayouts.map((x) => '<div class="eco-addon-row">'
        + `<div class="grow"><strong>#${Number(x.id)} ${E(x.name || '')}</strong> · <b dir="ltr">${Number(x.amt).toFixed(2)}$</b><div class="muted sm" dir="auto">${E(x.method)} · ${E(x.acct)}</div></div>`
        + `<button type="button" class="${BTN_SM} btn-success" data-eco="pay-paid" data-id="${Number(x.id)}">✅ تم التحويل</button> <button type="button" class="${BTN_SM} btn-danger" data-eco="pay-reject" data-id="${Number(x.id)}">↩️ رفض</button></div>`).join('')
        : '<p class="muted sm">لا طلبات سحب معلّقة.</p>';
      return kpi
        + '<div class="ctl-card"><div class="eco-card-hd"><strong>🔎 بحث المالك الشامل</strong></div>'
        + '<p class="muted sm">ابحث باسم المستخدم أو بريده أو رقمه، أو برقم مرجع الكرت أو آخر 3 أرقام منه، أو برقم حساب السحب، أو بنص الحركة.</p>'
        + '<div class="comm-bar"><input id="eco-search-inp" class="field" maxlength="60" placeholder="اسم / بريد / #رقم / مرجع كرت / حساب سحب">'
        + '<button type="button" class="btn btn-primary" data-eco="owner-search">🔎 بحث</button></div><div id="eco-search-res"></div></div>'
        + `<div class="ctl-card"><div class="eco-card-hd"><strong>🏦 طلبات سحب الصناع المعلّقة</strong><span class="badge">${s.ownerPayouts.length}</span></div>${pend}</div>`
        + this._renderPaymentsTab(s);
    },
    _renderStoreTab(s) {
      return this._renderAddonsTab(s) + '<hr class="eco-hr">' + this._collTable('plan', s) + '<hr class="eco-hr">' + this._collTable('channel', s) + '<hr class="eco-hr">' + this._collTable('adpkg', s);
    },
    _renderAdsTab(s) { return this._renderRadTab(s) + '<hr class="eco-hr">' + this._renderGeoTab(s); },
    _renderAddonsTab(s) {
      const rows = s.addonsCatalog.map((a) => `<tr><td><strong>${E(a.name)}</strong></td><td dir="ltr">${Number(a.price).toFixed(2)}$</td><td>${a.dev > 0 ? '#' + Number(a.dev) : 'حصة المطورين'}</td><td class="muted">${E(a.desc || '')}</td>${_crudBtns('addon', a.id)}</tr>`).join('');
      return `<div class="eco-row-between eco-mb"><strong>إضافات المتجر المدفوعة (عمولة المنصة ${Number(s.addonCommissionPct)}%):</strong><button type="button" class="${BTN_SM} btn-primary" data-eco="addon-modal">➕ إضافة</button></div>`
        + `<div class="eco-table-wrap"><table class="eco-table"><thead><tr><th>الإضافة</th><th>السعر</th><th>المطوّر</th><th>الوصف</th><th>إجراءات</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">لا إضافات بعد.</td></tr>'}</tbody></table></div>`;
    },
    async _openAddonDialog(id) {
      const item = id ? this.st.addonsCatalog.find((a) => a.id === id) : { name: '', price: 1, desc: '', dev: 0 };
      const v = await UI.dialog({ title: id ? '✏️ تعديل إضافة' : '➕ إضافة مدفوعة', okText: '💾 حفظ', fields: [
        { id: 'name', label: 'اسم الإضافة', value: item.name, required: true, maxlength: 60 },
        { id: 'price', label: LBL_PRICE, type: 'number', value: String(item.price), required: true },
        { id: 'dev', label: 'رقم المطوّر (من البحث) أو 0 لحصة المطورين العامة', type: 'number', value: String(item.dev || 0) },
        { id: 'desc', label: 'الوصف', value: item.desc, maxlength: 160 }] });
      if (v && this.saveAddon(id || null, v)) await this._afterCfg();
    },

    /** لوحة تحكم المالك المالية الكاملة (6 تبويبات فرعية + KPIs + طباعة A4) */
    async renderOwnerDashboard(host) {
      if (!host) return;
      if (!(await Control.isOwner())) { host.innerHTML = '<div class="ctl-card"><strong>🔐 للمالك فقط</strong><p class="muted sm">هذه اللوحة تظهر بعد إثبات الملكية بمفتاح المالك على هذا الجهاز.</p></div>'; return; }
      this.touch();
      const s = this.st;
      const sub = s.ownerSub || 'cards-gen';
      const pct = Number(s.platformCommissionPct) || 0;
      const SUBS = [
        ['cards-gen', '🎟️ الكروت والباقات'],
        ['gifts', '🎁 الهدايا والعمولات'],
        ['store', '🛒 المتجر والاشتراكات'],
        ['ads', '📣 الإعلانات والاستهداف'],
        ['agents', '🏪 الوكلاء والعروض'],
        ['sec', '🛡️ الحماية والتدقيق' + (s.ownerAlerts ? ' (' + s.ownerAlerts + ')' : '')],
        ['money', '🏦 الدفع والسحب والحسابات']
      ];
      const RENDERERS = {
        'cards-gen': () => this._renderCardsTab(s),
        gifts: () => this._renderGiftsTab(s, pct),
        store: () => this._renderStoreTab(s),
        ads: () => this._renderAdsTab(s),
        agents: () => this._renderAgentsTab(s),
        sec: () => this._renderSecTab(s),
        money: () => this._renderMoneyTab(s)
      };
      const bodyHtml = (RENDERERS[sub] || RENDERERS.money)();
      const subTabs = SUBS.map(([k, lbl]) => `<button type="button" class="${BTN_SM}" role="tab" aria-selected="${sub === k}" data-eco="owner-sub" data-sub="${k}">${lbl}</button>`).join('');

      host.innerHTML = '<div class="eco-owner-wrap">'
        + '<div class="ctl-stats">'
        + `<div><b class="eco-pos" dir="ltr">${s.ownerProfit.toFixed(2)}$</b><span>صافي أرباح الخزينة</span></div>`
        + `<div><b class="eco-escrow" dir="ltr">${s.creatorsEscrow.toFixed(2)}$</b><span>مستحقات الصناع والمطورين</span></div>`
        + `<div><b>${pct}%</b><span>عمولة الهدايا الحالية</span></div>`
        + `<div><b>${s.ownerSummary ? Number(s.ownerSummary.cards.total) : 0}</b><span>إجمالي الكروت المولدة</span></div>`
        + `</div><div class="tabs sub" role="tablist">${subTabs}</div>${bodyHtml}</div>`;
      this.bindEvents(host);
    },

    /** مستند A4 مستقل (صفحات ثابتة: رصات × 8 صفوف، فاصل صفحة) يُعرض للمعاينة نفسه ويُرسل للطابعة نفسه */
    _a4Doc(cards, cols) {
      const per = cols * 8, pages = [];
      for (let i = 0; i < cards.length; i += per) pages.push(cards.slice(i, i + per));
      const card = (v) => `<div class="c"><div class="h"><span>🛡️ العيسائي برو</span><span class="pr">${Number(v.price).toFixed(2)}$</span></div>`
        + `<div class="p">${E(v.pkgName)}${v.size ? ' • ' + E(v.size) : ''}</div><div class="pin"><small>رقم الكرت (9 أرقام)</small><b>${E(v.pin)}</b></div>`
        + `<div class="f"><span>${v.duration ? 'المدة: ' + E(v.duration) : ''}</span><span dir="ltr">${E(v.ref)}</span></div></div>`;
      const css = '@page{size:A4 portrait;margin:8mm}*{box-sizing:border-box}body{margin:0;font-family:Tajawal,Tahoma,Arial,sans-serif;background:#e5e7eb}'
        + `.pg{width:194mm;height:281mm;margin:0 auto 6px;background:#fff;display:grid;grid-template-columns:repeat(${cols},1fr);grid-auto-rows:1fr;gap:4mm;break-after:page;page-break-after:always}`
        + '.pg:last-child{break-after:auto;page-break-after:auto}.c{border:.3mm dashed #333;border-radius:2mm;padding:2.5mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;color:#111;font-size:8pt}'
        + '.h{display:flex;justify-content:space-between;font-weight:700}.pr{background:#fef3c7;border-radius:1mm;padding:0 1.5mm}.p{font-weight:700}'
        + `.pin{background:#f1f5f9;border:1px solid #cbd5e1;border-radius:1.5mm;padding:1.5mm;text-align:center}.pin small{display:block;font-size:6.5pt;color:#475569}.pin b{display:block;direction:ltr;font:700 ${cols === 3 ? 12 : 10}pt monospace;letter-spacing:1px}`
        + '.f{display:flex;justify-content:space-between;font-size:6.5pt;color:#475569}@media print{body{background:#fff}.pg{margin:0}}';
      return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كروت الشحن</title><style>${css}</style></head><body>${pages.map((pg) => `<section class="pg">${pg.map(card).join('')}</section>`).join('')}</body></html>`;
    },
    /** معاينة ورقة A4 كما ستُطبع، مع اختيار 3 أو 4 رصات وزر الطباعة (يستدعي الطابعة أو يحفظ PDF من نافذة الطباعة) */
    openA4Preview() {
      const fresh = this._fresh || [];
      if (!fresh.length) return UI.toast('لا أرقام ظاهرة: أنتج دفعة جديدة ثم تُعرض الورقة هنا.', 'warn', 5000);
      let cols = Number(this.st.sheetCols) === 3 ? 3 : 4;
      const ov = _createOverlay('<div class="dialog eco-a4-dlg" role="dialog" aria-modal="true" aria-label="معاينة ورقة A4">'
        + `<h3>🖨️ معاينة الطباعة (A4) · ${fresh.length} كرتاً</h3>`
        + '<div class="comm-bar"><label for="eco-a4-cols" class="sm">الرصات:</label><select id="eco-a4-cols" class="field eco-num-sm"><option value="3">3</option><option value="4">4</option></select>'
        + `<span class="muted sm" id="eco-a4-n"></span></div><iframe class="eco-a4-frame" title="معاينة الطباعة" sandbox="allow-same-origin"></iframe>`
        + '<p class="muted sm">«طباعة» تفتح نافذة الطابعة (ومنها «حفظ PDF»). على تطبيق الأندرويد يُشارَك ملف تفتحه في المتصفح أو تطبيق الطباعة.</p>'
        + '<div class="dialog-actions"><button type="button" class="btn btn-primary" data-a4="print">🖨️ طباعة</button><button type="button" class="btn" data-gx>إغلاق</button></div></div>');
      if (!ov) return;
      const sel = ov.querySelector('#eco-a4-cols'), fr = ov.querySelector('iframe');
      let doc = '';
      const draw = () => {
        cols = Number(sel.value) === 3 ? 3 : 4;
        this.st.sheetCols = cols; this.save();
        doc = this._a4Doc(fresh, cols);
        ov.querySelector('#eco-a4-n').textContent = `${Math.ceil(fresh.length / (cols * 8))} ورقة`;
        fr.onload = () => { try { fr.contentDocument.body.style.zoom = String(Math.min(1, (fr.clientWidth - 4) / 794)); } catch (_) { /* المعاينة تبقى كما هي */ } };
        fr.srcdoc = doc;
      };
      sel.value = String(cols); sel.onchange = draw; draw();
      const close = () => ov.remove();
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      ov.addEventListener('click', async (e) => {
        if (e.target === ov || e.target.closest('[data-gx]')) return close();
        if (!e.target.closest('[data-a4]')) return;
        try {
          if (window.Viewer && Viewer.hostPrint) await Viewer.hostPrint(doc, 'كروت الشحن');
          else { const w = window.open('', '_blank'); if (!w) throw new Error('منع المتصفح النافذة'); w.document.write(doc); w.document.close(); w.focus(); w.print(); }
        } catch (er) { UI.toast('تعذّرت الطباعة: ' + (er && er.message || ''), 'warn', 5000); }
      });
    },

    // ---------- النوافذ المنبثقة التفاعلية ----------
    openGiftModalForTarget(targetLabel, targetId) {
      const s = this.st;
      const pct = Number(s.platformCommissionPct) || 0;
      const who = targetLabel ? 'إلى ' + E(targetLabel) : 'لصانع المحتوى';
      const freeBox = s.userGiftInventory.length
        ? `<div class="eco-inv-box"><strong>🎒 هداياك المجانية:</strong><div class="eco-inv-list">${this._freeInventoryHtml('data-gfree')}</div></div>`
        : '';
      const ov = _createOverlay('<div class="dialog" role="dialog" aria-modal="true" aria-label="إرسال هدية">'
        + `<h3>🎁 إرسال هدية ${who}</h3>`
        + `<p class="muted sm">رصيدك: <b dir="ltr">${s.userBalance.toFixed(2)}$</b> · عمولة المنصة: ${pct}%</p>`
        + this._giftsGridHtml('data-gpick')
        + freeBox
        + '<div class="dialog-actions"><button type="button" class="btn" data-gx>إغلاق</button></div></div>');
      if (!ov) return;
      const close = () => ov.remove();
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      ov.addEventListener('click', async (e) => {
        if (e.target === ov || e.target.closest('[data-gx]')) return close();
        const pk = e.target.closest('[data-gpick]');
        if (pk) { close(); return this.openSendGiftConfirm(pk.dataset.gpick, targetLabel, targetId); }
        const fr = e.target.closest('[data-gfree]');
        if (fr) {
          const r = await this.useFreeGift(+fr.dataset.gfree, targetLabel, targetId);
          close();
          if (r.ok) { UI.toast(`🎉 تم إرسال ${r.giftName}`, 'success'); this.refreshHosts(); }
          else UI.toast(r.error, 'warn');
        }
      });
    },

    openSendGiftConfirm(giftId, targetLabel, targetId) {
      const g = this.st.giftsCatalog.find((x) => x.id === giftId);
      if (!g) return;
      const pct = Number(this.st.platformCommissionPct) || 0;
      const { platCut, creatorCut } = this.calcSplit(g.price, pct);
      const ov = _createOverlay('<div class="dialog" role="dialog" aria-modal="true" aria-label="تأكيد إرسال الهدية">'
        + `<h3>${E(g.icon)} إرسال هدية${targetLabel ? ' — ' + E(targetLabel) : ''}</h3>`
        + `<div class="eco-center-lg"><div class="eco-big-ico" aria-hidden="true">${E(g.icon)}</div><strong>${E(g.name)}</strong></div>`
        + '<div class="ctl-card">'
        + `<div class="eco-row-between"><span>القيمة:</span><strong dir="ltr">${Number(g.price).toFixed(2)}$</strong></div>`
        + `<div class="eco-row-between eco-escrow"><span>حصة الصانع (${100 - pct}%):</span><strong dir="ltr">${creatorCut.toFixed(2)}$</strong></div>`
        + `<div class="eco-row-between eco-pos"><span>عمولة المنصة (${pct}%):</span><strong dir="ltr">${platCut.toFixed(2)}$</strong></div>`
        + '</div><div class="dialog-actions"><button type="button" class="btn eco-btn-gold" data-gsend>🎁 إرسال</button><button type="button" class="btn" data-gx>إلغاء</button></div></div>');
      if (!ov) return;
      const close = () => ov.remove();
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      ov.addEventListener('click', async (e) => {
        if (e.target === ov || e.target.closest('[data-gx]')) return close();
        if (e.target.closest('[data-gsend]')) {
          const r = await this.sendGift(giftId, targetLabel, targetId);
          close();
          if (r.ok) { UI.toast(`🎁 تم إرسال ${r.gift.name}`, 'success'); this.refreshHosts(); }
          else UI.toast(r.error, 'warn');
        }
      });
    },

    async watchRewardedAd(adId) {
      const ad = this.st.rewardedAds.find((r) => r.id === adId);
      if (!ad) return;
      let src = '';
      if (ad.mediaMode === 'upload' && ad.videoKey) src = await MediaStore.urlFor(ad.videoKey);
      if (!src && (ad.mediaMode === 'upload' || ad.mediaMode === 'url') && okVideoUrl(ad.videoUrl)) src = ad.videoUrl;
      const total = Math.max(3, Number(ad.duration) || 5);
      const mediaEl = src
        ? `<video class="eco-ad-video" src="${E(src)}" controls autoplay playsinline></video>`
        : '<div class="eco-big-ico" aria-hidden="true">📺</div>';
      const ov = _createOverlay('<div class="dialog" role="dialog" aria-modal="true" aria-label="مشاهدة الإعلان">'
        + '<h3>🎬 مشاهدة الإعلان</h3>'
        + `<div class="eco-center-lg"><strong>${E(ad.title)}</strong><p class="muted sm">${E(ad.sponsor)}</p>${mediaEl}`
        + '<div class="eco-progress"><div id="eco-ad-bar" class="eco-progress-fill"></div></div>'
        + `<div id="eco-ad-timer" class="eco-ad-timer">${total} ثوانٍ...</div></div>`
        + '<div class="dialog-actions"><button type="button" class="btn" data-gx>إغلاق</button></div></div>');
      if (!ov) return;
      let elapsed = 0;
      let done = false;
      const timer = setInterval(() => {
        if (!ov.isConnected) { clearInterval(timer); return; }
        elapsed += 0.25;
        const bar = ov.querySelector('#eco-ad-bar');
        const txt = ov.querySelector('#eco-ad-timer');
        if (bar) bar.style.width = Math.min(100, (elapsed / total) * 100) + '%';
        if (txt) {
          const rem = Math.max(0, Math.ceil(total - elapsed));
          txt.textContent = rem > 0 ? `${rem} ثوانٍ...` : '🎉 اكتملت المشاهدة';
        }
        if (elapsed >= total && !done) {
          done = true;
          clearInterval(timer);
          this.grantAdReward(ad.id).then((res) => {
          this.refreshHosts();
          if (!res.ok) { UI.toast(res.error, 'warn', 4500); const act = ov.querySelector('.dialog-actions'); if (act) act.innerHTML = '<button type="button" class="btn" data-gx>إغلاق</button>'; return; }
          {
            UI.toast('🎁 مبروك! حصلت على: ' + ad.rewardLabel, 'success', 4500);
            const act = ov.querySelector('.dialog-actions');
            if (act) act.innerHTML = `<span class="badge eco-badge-ok">🎁 ${E(ad.rewardLabel)}</span> <button type="button" class="btn btn-primary" data-gx>تم</button>`;
          }
          });
        }
      }, 250);
      const close = () => { clearInterval(timer); ov.remove(); };
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-gx]')) close(); });
    },

    openRewardAdModal(editId) {
      const item = editId ? this.st.rewardedAds.find((r) => r.id === editId) : null;
      const cur = item || {
        title: '', sponsor: '', mediaMode: 'upload', videoKey: '', videoUrl: '', videoName: '',
        duration: 5, rewardType: 'gift', giftId: (this.st.giftsCatalog[0] && this.st.giftsCatalog[0].id) || 'g-1', amount: 0.25
      };
      const giftOpts = this.st.giftsCatalog.map((g) => `<option value="${E(g.id)}"${cur.giftId === g.id ? ' selected' : ''}>${E(g.icon)} ${E(g.name)} (${Number(g.price).toFixed(2)}$)</option>`).join('');
      const fStat = cur.videoName ? '✅ ' + E(cur.videoName) : '';
      const urlVal = cur.mediaMode === 'url' ? E(cur.videoUrl) : '';
      const ov = _createOverlay('<form class="dialog" role="dialog" aria-modal="true" aria-label="إعلان مكافأة">'
        + `<h3>${editId ? '✏️ تعديل إعلان / فيديو' : '➕ إضافة إعلان / فيديو'}</h3>`
        + `<label class="lbl" for="eco-rad-title">العنوان:</label><input id="eco-rad-title" name="title" class="field" required maxlength="100" value="${E(cur.title)}">`
        + `<label class="lbl" for="eco-rad-spons">المعلن:</label><input id="eco-rad-spons" name="sponsor" class="field" maxlength="80" value="${E(cur.sponsor)}">`
        + '<label class="lbl" for="eco-rad-mode">نوع المحتوى:</label>'
        + `<select id="eco-rad-mode" name="mediaMode" class="field"><option value="upload"${cur.mediaMode === 'upload' ? ' selected' : ''}>🎥 رفع فيديو من الجهاز</option><option value="url"${cur.mediaMode === 'url' ? ' selected' : ''}>🔗 رابط فيديو</option><option value="banner"${cur.mediaMode === 'banner' ? ' selected' : ''}>🖼️ بطاقة إعلان</option></select>`
        + `<div id="eco-rad-up-wrap"${cur.mediaMode === 'upload' ? '' : ' hidden'}><label class="lbl" for="eco-rad-file">ملف الفيديو (يُحفظ في IndexedDB):</label><input id="eco-rad-file" name="file" type="file" class="field" accept="video/mp4,video/webm,video/ogg,video/*"><p class="muted sm" id="eco-rad-fstat">${fStat}</p></div>`
        + `<div id="eco-rad-url-wrap"${cur.mediaMode === 'url' ? '' : ' hidden'}><label class="lbl" for="eco-rad-url">رابط الفيديو (https://):</label><input id="eco-rad-url" name="videoUrl" type="url" class="field" dir="ltr" value="${urlVal}"></div>`
        + `<label class="lbl" for="eco-rad-dur">المدة (بالثواني 3 - 120):</label><input id="eco-rad-dur" name="duration" type="number" class="field" min="3" max="120" dir="ltr" value="${Number(cur.duration) || 5}">`
        + `<label class="lbl" for="eco-rad-rtype">نوع المكافأة:</label><select id="eco-rad-rtype" name="rewardType" class="field"><option value="gift"${cur.rewardType === 'gift' ? ' selected' : ''}>هدية مجانية</option><option value="balance"${cur.rewardType === 'balance' ? ' selected' : ''}>رصيد للمحفظة</option></select>`
        + `<div id="eco-rad-gwrap"${cur.rewardType === 'gift' ? '' : ' hidden'}><label class="lbl" for="eco-rad-gid">الهدية:</label><select id="eco-rad-gid" name="giftId" class="field">${giftOpts}</select></div>`
        + `<div id="eco-rad-awrap"${cur.rewardType === 'balance' ? '' : ' hidden'}><label class="lbl" for="eco-rad-amt">قيمة الرصيد ($):</label><input id="eco-rad-amt" name="amount" type="number" class="field" step="0.05" min="0.05" dir="ltr" value="${Number(cur.amount) || 0.25}"></div>`
        + '<div class="dialog-actions"><button type="submit" class="btn btn-primary">💾 حفظ</button><button type="button" class="btn" data-gx>إلغاء</button></div></form>');
      if (!ov) return;
      const f = ov.querySelector('form');
      let pickedFile = null;
      f.elements.mediaMode.onchange = () => {
        const m = f.elements.mediaMode.value;
        ov.querySelector('#eco-rad-up-wrap').hidden = m !== 'upload';
        ov.querySelector('#eco-rad-url-wrap').hidden = m !== 'url';
      };
      f.elements.rewardType.onchange = () => {
        const t = f.elements.rewardType.value;
        ov.querySelector('#eco-rad-gwrap').hidden = t !== 'gift';
        ov.querySelector('#eco-rad-awrap').hidden = t !== 'balance';
      };
      f.elements.file.onchange = () => {
        const fl = f.elements.file.files && f.elements.file.files[0];
        if (!fl) return;
        pickedFile = fl;
        const st = ov.querySelector('#eco-rad-fstat');
        if (st) st.textContent = '✅ ' + fl.name;
      };
      const close = () => ov.remove();
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-gx]')) close(); });
      f.onsubmit = async (e) => {
        e.preventDefault();
        const ok = await this.saveRewardAd(editId || null, {
          title: f.elements.title.value, sponsor: f.elements.sponsor.value, mediaMode: f.elements.mediaMode.value,
          videoFile: pickedFile, videoUrl: f.elements.videoUrl.value, duration: f.elements.duration.value,
          rewardType: f.elements.rewardType.value, giftId: f.elements.giftId.value, amount: f.elements.amount.value
        });
        if (!ok) return UI.toast('أدخل عنوان الإعلان', 'warn');
        close();
        await this._afterCfg();
      };
    },

    // ---------- معالجات الأحداث المفوّضة (تعقيد معرفي منخفض) ----------
    _actionMap() {
      return {
        'go-ads': () => { if (window.Community) Community.go('ads'); },
        'gift-pick': (ds, tgt, host) => this.openSendGiftConfirm(ds.id, tgt, host._ecoTargetId),
        'free-gift': async (ds, tgt, host) => {
          const r = await this.useFreeGift(+ds.idx, tgt, host._ecoTargetId);
          if (r.ok) { UI.toast(`🎉 تم إرسال ${r.giftName}`, 'success'); this.refreshHosts(); }
          else UI.toast(r.error, 'warn');
        },
        'watch-ad': (ds) => this.watchRewardedAd(ds.id),
        'buy-addon': async (ds) => {
          const r = await this.buyAddon(ds.id);
          if (r.ok) { UI.toast(`🧩 تم شراء "${r.name}"`, 'success'); this.refreshHosts(); }
          else UI.toast(r.error, 'warn');
        },
        'buy-vip-chan': async (ds) => {
          const ch = this.st.vipChannels.find((c) => c.id === ds.id);
          if (!ch) return;
          if (!(await UI.confirm(`تفعيل "${ch.name}" مقابل ${Number(ch.price).toFixed(2)}$ من المحفظة؟`, { title: '👑 تأكيد الاشتراك', okText: '✅ تأكيد', danger: false }))) return;
          const r = await this.buyChannel(ch.id);
          if (r.ok) { UI.toast(`🎉 تم الاشتراك في ${ch.name}`, 'success'); this.refreshHosts(); }
          else UI.toast(r.error, 'warn');
        },
        'sel-pm': async (ds) => { this.st.selectedPayMethodId = ds.id; await this.save(); this.refreshHosts(); Control.buyRequest(ds.id); },
        'vault-open': () => this.openVault(),
        'agents-open': () => this.openAgents(),
        'wid-copy': () => navigator.clipboard.writeText(String(this.st.walletId)).then(() => UI.toast('تم نسخ رقم محفظتك', 'success'), () => UI.toast('تعذّر النسخ', 'error')),
        'wid-share': async () => { const t = 'رقم محفظتي في العيسائي برو: ' + this.st.walletId + ' — حوّل لي نقاطاً من «محفظتي ← تحويل نقاط لصديق».'; if (navigator.share) { try { await navigator.share({ text: t }); } catch (_) { /* أُلغي */ } } else navigator.clipboard.writeText(t).then(() => UI.toast('نُسخت رسالة المشاركة', 'success'), () => {}); },
        'agents-save': async (_ds, _tgt, host) => {
          const g = (id) => { const e = host.querySelector(id); return e ? e.value : ''; };
          const rules = g('#eco-bulk-inp').split(/\n/).map((l) => l.trim().split(':').map((x) => +x.replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) & 15))).filter((a) => a[0] >= 2 && a[1] >= 1);
          const lv = g('#eco-lv-inp').split(/\n/).map((x) => x.trim()).filter(Boolean).slice(0, 6);
          if (!lv.length) return UI.toast('اكتب مستوى عنوان واحداً على الأقل', 'warn');
          this.st.bulkRules = rules.map((a, i) => ({ id: 'bk' + (i + 1), min: Math.floor(a[0]), free: Math.floor(a[1]) })); this.st.agentLevels = lv;
          this.pushCfg(); await this._afterCfg('✅ حُفظت العروض والمستويات');
        },
        'agent-st': async (ds) => { const r = await this._owner('/agents/' + Number(ds.id), 'POST', { st: ds.st }); if (!r.ok) return UI.toast(r.error, 'warn'); await this._syncOwner(); this.refreshHosts(); UI.toast(ds.st === 'active' ? 'تم اعتماد الوكيل' : 'تم إيقاف الوكيل', 'success'); },
        'agent-vf': async (ds) => { const r = await this._owner('/agents/' + Number(ds.id), 'POST', { vf: Number(ds.vf) }); if (!r.ok) return UI.toast(r.error, 'warn'); await this._syncOwner(); this.refreshHosts(); UI.toast(Number(ds.vf) ? 'مُنحت شارة «موثوق»' : 'أُلغيت الشارة', 'success'); },
        'sec-save': async (_ds, _tgt, host) => {
          const n = (id) => +String((host.querySelector(id) || {}).value || '').replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) & 15);
          const mx = n('#eco-xmax'), dy = n('#eco-xday'); if (!(mx >= 1) || !(dy >= mx)) return UI.toast('الحد اليومي يجب ألا يقل عن حد العملية الواحدة', 'warn');
          this.st.xferMax = mx; this.st.xferDaily = dy; this.pushCfg(); await this._afterCfg('✅ حُفظت حدود التحويل');
        },
        'td-this': async () => { const did = window.Control && Control.st && Control.st.did; if (!did) return UI.toast('لا معرّف للجهاز بعد', 'warn'); const was = !!this.st.thisTest; const r = await this._owner('/testdev', 'POST', { did, test: !was }); if (!r.ok) return UI.toast(r.error || 'تعذّر', 'error'); this.st.thisTest = !was; await this._syncOwner(); this.refreshHosts(); UI.toast(was ? 'أُلغي وسم الاختبار عن هذا الجهاز' : '🧪 وُسم هذا الجهاز كجهاز اختبار', 'success'); },
        'td-oneshot': async () => { if (!(await UI.confirm('وسم الأجهزة التي زارت مرة واحدة فقط (أقل من دقيقة) بلا حساب ومنذ أكثر من يوم كأجهزة اختبار؟ يمكن التراجع.', { okText: 'وسم' }))) return; const r = await this._owner('/testdev', 'POST', { bulk: 'oneshot' }); if (!r.ok) return UI.toast(r.error || 'تعذّر', 'error'); await this._syncOwner(); this.refreshHosts(); UI.toast('وُسم ' + (r.added || 0) + ' جهازاً', 'success'); },
        'td-clear': async () => { const r = await this._owner('/testdev', 'POST', { bulk: 'clear' }); if (!r.ok) return UI.toast(r.error || 'تعذّر', 'error'); await this._syncOwner(); this.refreshHosts(); UI.toast('أُزيل الوسم التلقائي عن ' + (r.removed || 0) + ' جهازاً', 'success'); },
        'bak-now': async () => { const r = await this._owner('/backups', 'POST', {}); if (!r.ok) return UI.toast(r.error || 'تعذّر حفظ النسخة', 'error'); await this._syncOwner(); this.refreshHosts(); UI.toast('✅ حُفظت نسخة على الخادم', 'success'); },
        'bak-get': async (ds) => { const r = await this._owner('/backups/' + Number(ds.id)); if (!r.ok) return UI.toast(r.error || 'تعذّر التنزيل', 'error'); delete r.ok; if (window.Admin && Admin.download) Admin.download('alaisai_eco_server_backup_' + new Date(r.ts || Date.now()).toISOString().slice(0, 10) + '.json', JSON.stringify(r, null, 2)); UI.toast('⬇️ نُزّلت النسخة', 'success'); },
        'audit-toggle': () => { this.st.showAudit = !this.st.showAudit; this.refreshHosts(); },
        'owner-backup': async (ds, _t, host) => {
          const r = await this._owner('/export'); if (!r.ok) return UI.toast(r.error || 'تعذّر إنشاء النسخة', 'error');
          const day = new Date().toISOString().slice(0, 10); delete r.ok;
          if (window.Admin && Admin.download) Admin.download('alaisai_eco_backup_' + day + '.json', JSON.stringify(r, null, 2)); UI.toast('✅ نُزّلت النسخة الاحتياطية للحسابات', 'success');
        },
        'agent-edit': (ds) => this._agentDialog(Number(ds.id) || 0),
        'agent-del': async (ds) => { if (!(await UI.confirm('حذف هذا الوكيل نهائياً؟'))) return; const r = await this._owner('/agents/' + Number(ds.id), 'POST', { del: true }); if (!r.ok) return UI.toast(r.error, 'warn'); await this._syncOwner(); this.refreshHosts(); },
        'xfer-open': () => this.openTransfer(),
        recharge: async (_ds, _tgt, host) => {
          const refEl = host.querySelector('#eco-pin-inp');
          const r = await this.redeemRecharge('', refEl ? refEl.value : '');
          if (!r.ok) return UI.toast(r.error, 'warn', 4500);
          if (refEl) refEl.value = '';
          UI.toast(`✅ تمت إضافة ${r.amount.toFixed(2)}$ إلى المحفظة`, 'success', 4000);
          this.refreshHosts();
        },
        'buy-plan': async (ds) => {
          const nm = ds.name;
          const pr = Number(ds.price) || 0;
          if (!(await UI.confirm(`تفعيل "${nm}" مقابل ${pr.toFixed(2)}$؟`, { title: '👑 تأكيد الاشتراك', okText: '✅ تأكيد', danger: false }))) return;
          const r = await this.buyPlan(ds.id);
          if (r.ok) { UI.toast(`🎉 تم تفعيل ${nm}`, 'success'); this.refreshHosts(); }
          else UI.toast(r.error, 'warn');
        },
        'launch-ad': async (_ds, _tgt, host) => {
          const biz = host.querySelector('#eco-ad-biz');
          const txt = host.querySelector('#eco-ad-txt');
          const pkg = host.querySelector('#eco-ad-pkg');
          const reg = host.querySelector('#eco-ad-reg');
          const r = await this.launchAd({ business: biz ? biz.value : '', text: txt ? txt.value : '', pkgId: pkg ? pkg.value : '', region: reg ? reg.value : '' });
          if (!r.ok) return UI.toast(r.error, 'warn');
          if (biz) biz.value = '';
          if (txt) txt.value = '';
          UI.toast('🚀 تم إطلاق الحملة الإعلانية', 'success');
          this.refreshHosts();
        },
        'owner-sub': async (ds, _tgt, host) => { this.st.ownerSub = ds.sub; await this.save(); this.renderOwnerDashboard(host); },
        'gen-batch': async (_ds, _tgt, host) => {
          const pkgEl = host.querySelector('#eco-batch-pkg');
          const qtyEl = host.querySelector('#eco-batch-qty');
          const r = await this.generateVoucherBatch(pkgEl ? pkgEl.value : '', qtyEl ? qtyEl.value : 1);
          if (!r.ok) return UI.toast(r.error, 'warn');
          UI.toast(`🎟️ تم إنتاج ${r.created.length} كرت — أرقامها تظهر الآن فقط`, 'success', 5000);
          this.openA4Preview();
          this.refreshHosts();
        },
        'copy-vouchers': async () => {
          const txt = (this._fresh || []).map((v) => `${v.pkgName} (${Number(v.price).toFixed(2)}$) | ${v.pin} | ${v.ref}`).join('\n');
          if (!txt) return UI.toast('لا أرقام ظاهرة: تظهر أرقام الكروت مرة واحدة فقط عند إنتاجها.', 'warn', 5000);
          try { if (navigator.clipboard) await navigator.clipboard.writeText(txt); } catch (_) { /* عرض مربع النسخ كبديل */ }
          await UI.dialog({ title: '📋 نسخ الكروت', okText: 'تم', hideCancel: true, fields: [{ id: 'c', type: 'textarea', rows: 8, mono: true, value: txt }] });
        },
        'print-vouchers': () => this.openA4Preview(),
        'pkg-modal': (ds) => this._openPkgDialog(ds.id),
        'pkg-del': async (ds) => { this.delCardPkg(ds.id); await this._afterCfg('🗑️ تم الحذف'); },
        'geo-modal': (ds) => this._openGeoDialog(ds.id),
        'geo-del': async (ds) => { this.delGeo(ds.id); await this._afterCfg('🗑️ تم الحذف'); },
        'comm-save': async (_ds, _tgt, host) => {
          const g = (id) => { const e = host.querySelector(id); return e ? e.value : ''; };
          if (this.setFees({ comm: g('#eco-comm-inp'), addon: g('#eco-addc-inp'), min: g('#eco-minpay-inp') })) await this._afterCfg();
          else UI.toast('العمولتان بين 0 و 90 والحد الأدنى للسحب بين 1 و 1000', 'warn');
        },
        'comm-zero': async () => { this.setCommission(0); await this._afterCfg('✅ النسبة: 0%'); },
        'gift-modal': (ds) => this._openGiftDialog(ds.id),
        'gift-del': async (ds) => { this.delGift(ds.id); await this._afterCfg('🗑️ تم الحذف'); },
        'pay-modal': (ds) => this._openPayDialog(ds.id),
        'pay-del': async (ds) => { this.delPayment(ds.id); await this._afterCfg('🗑️ تم الحذف'); },
        'rad-modal': (ds) => this.openRewardAdModal(ds.id || null),
        'rad-del': async (ds) => { await this.delRewardAd(ds.id); await this._afterCfg('🗑️ تم الحذف'); },
        'coll-modal': (ds) => this._openCollDialog(ds.k, ds.id),
        'coll-del': async (ds) => { const c = this._COLL[ds.k]; this.st[c.arr] = this.st[c.arr].filter((x) => x.id !== ds.id); this.pushCfg(); await this._afterCfg('🗑️ تم الحذف'); },
        'addon-modal': (ds) => this._openAddonDialog(ds.id),
        'addon-del': async (ds) => { this.delAddon(ds.id); await this._afterCfg('🗑️ تم الحذف'); },
        'card-revoke': async (ds) => {
          if (!(await UI.confirm('حذف هذا الكرت نهائياً من الخادم؟ لن يعمل رقمه بعد الآن.', { title: '🗑️ حذف كرت', okText: 'حذف' }))) return;
          const r = await this._owner('/cards/' + encodeURIComponent(ds.ref) + '/revoke', 'POST', {});
          UI.toast(r.ok ? '🗑️ حُذف الكرت' : r.error, r.ok ? 'info' : 'warn');
          if (r.ok) this._fresh = (this._fresh || []).filter((c) => c.ref !== ds.ref);
          await this.sync(true);
        },
        'cards-toggle': () => { this._showCards = !this._showCards; this.refreshHosts(); },
        'owner-search': async (_ds, _tgt, host) => {
          const inp = host.querySelector('#eco-search-inp'), out = host.querySelector('#eco-search-res');
          const q = inp ? inp.value.trim() : '';
          if (q.length < 2) return UI.toast('اكتب حرفين على الأقل (اسم، بريد، رقم مستخدم، رقم كرت، رقم حساب سحب...)', 'warn');
          if (out) out.innerHTML = '<p class="muted sm">⏳ جارٍ البحث…</p>';
          const r = await this._owner('/search?q=' + encodeURIComponent(q));
          if (out) out.innerHTML = r.ok ? this._searchHtml(r) : '<p class="eco-neg sm">' + E(r.error) + '</p>';
        },
        'owner-ledger': async (ds, _tgt, host) => {
          const out = host.querySelector('#eco-search-res');
          const r = await this._owner('/ledger?uid=' + encodeURIComponent(ds.uid));
          if (out) out.innerHTML = r.ok ? '<strong>سجل المستخدم #' + E(ds.uid) + '</strong>' + this._ledgerTableHtml(r.items) : '<p class="eco-neg sm">' + E(r.error) + '</p>';
        },
        'owner-adjust': async (ds) => {
          const v = await UI.dialog({ title: ds.to === 'earn' ? '⚖️ تسوية مستحقات مستخدم #' + ds.uid : '⚖️ تسوية رصيد مستخدم #' + ds.uid, okText: 'تنفيذ التسوية', fields: [
            { id: 'amt', label: 'المبلغ بالدولار (موجب يضيف، سالب يخصم)', type: 'number', required: true },
            { id: 'note', label: 'سبب التسوية (يُسجَّل)', required: true, maxlength: 120 }] });
          if (!v) return;
          const r = await this._owner('/adjust', 'POST', { uid: Number(ds.uid), amt: Number(v.amt), to: ds.to, note: v.note });
          UI.toast(r.ok ? '✅ نُفّذت التسوية' : r.error, r.ok ? 'success' : 'warn', 4500);
          await this.sync(true);
        },
        'pay-paid': async (ds) => {
          if (!(await UI.confirm('أكّد أنك حوّلت المبلغ فعلاً للمستلم. لا يمكن التراجع.', { title: '✅ تأكيد الدفع', okText: 'تم التحويل', danger: false }))) return;
          const r = await this._owner('/payouts/' + encodeURIComponent(ds.id), 'POST', { action: 'paid' });
          UI.toast(r.ok ? '✅ سُجّل كمدفوع' : r.error, r.ok ? 'success' : 'warn');
          await this.sync(true);
        },
        'pay-reject': async (ds) => {
          const v = await UI.dialog({ title: '↩️ رفض طلب السحب (يُعاد المبلغ لمستحقاته)', okText: 'رفض وإعادة المبلغ', fields: [{ id: 'note', label: 'سبب الرفض (يراه صاحب الطلب)', required: true, maxlength: 120 }] });
          if (!v) return;
          const r = await this._owner('/payouts/' + encodeURIComponent(ds.id), 'POST', { action: 'reject', note: v.note });
          UI.toast(r.ok ? '↩️ أُعيد المبلغ لمستحقاته' : r.error, r.ok ? 'info' : 'warn');
          await this.sync(true);
        },
        'payout-req': async (_ds, _tgt, host) => {
          const a = host.querySelector('#eco-po-amt'), m = host.querySelector('#eco-po-method'), c = host.querySelector('#eco-po-acct');
          const r = await this.requestPayout(a ? a.value : 0, m ? m.value : '', c ? c.value : '');
          if (!r.ok) return UI.toast(r.error, 'warn', 5000);
          if (a) a.value = '';
          UI.toast('📤 أُرسل طلب السحب، سيراجعه المالك ويحوّل المبلغ', 'success', 5000);
          this.refreshHosts();
        }
      };
    },

    async _openPkgDialog(id) {
      const item = id ? this.st.cardPackages.find((c) => c.id === id) : { name: '', price: 1.00, size: '100', duration: '30' };
      const v = await UI.dialog({
        title: id ? '✏️ تعديل الباقة أو الكرت' : '➕ إنشاء باقة أو كرت',
        okText: '💾 حفظ',
        fields: [
          { id: 'name', label: 'اسم الباقة أو الكرت', value: item.name, required: true, maxlength: 60 },
          { id: 'price', label: LBL_PRICE, type: 'number', value: String(item.price), required: true },
          { id: 'size', label: 'النقاط / الرصيد', type: 'number', value: this.extractNumericField(item.size, '100'), required: true },
          { id: 'duration', label: 'مدة الصلاحية (بالأيام)', type: 'number', value: this.extractNumericField(item.duration, '30'), required: true }
        ]
      });
      if (v && this.saveCardPkg(id || null, v)) await this._afterCfg();
    },

    async _openGeoDialog(id) {
      const item = id ? this.st.geoTargets.find((g) => g.id === id) : { name: '', type: 'محافظة', note: '' };
      const v = await UI.dialog({
        title: id ? '✏️ تعديل جهة استهداف' : '➕ إضافة جهة استهداف',
        okText: '💾 حفظ',
        fields: [
          { id: 'name', label: 'الجهة / المنطقة / المنصة / الإضافة', value: item.name, required: true, maxlength: 100 },
          { id: 'type', label: 'التصنيف', value: item.type, maxlength: 40 },
          { id: 'note', label: 'ملاحظات', value: item.note, maxlength: 120 }
        ]
      });
      if (v && this.saveGeo(id || null, v)) await this._afterCfg();
    },

    async _openGiftDialog(id) {
      const item = id ? this.st.giftsCatalog.find((g) => g.id === id) : { icon: '🎁', name: '', price: 1.00 };
      const v = await UI.dialog({
        title: id ? '✏️ تعديل هدية' : '➕ إضافة هدية',
        okText: '💾 حفظ',
        fields: [
          { id: 'icon', label: 'الرمز (إيموجي)', value: item.icon, maxlength: 8 },
          { id: 'name', label: 'الاسم', value: item.name, required: true, maxlength: 50 },
          { id: 'price', label: LBL_PRICE, type: 'number', value: String(item.price), required: true }
        ]
      });
      if (v && this.saveGift(id || null, v)) await this._afterCfg();
    },

    async _openPayDialog(id) {
      const item = id ? this.st.paymentMethods.find((p) => p.id === id) : { icon: '💳', name: '', type: 'محفظة إلكترونية', account: '' };
      const v = await UI.dialog({
        title: id ? '✏️ تعديل وسيلة دفع' : '➕ إضافة وسيلة دفع',
        okText: '💾 حفظ',
        fields: [
          { id: 'icon', label: 'الأيقونة', value: item.icon, maxlength: 8 },
          { id: 'name', label: 'الاسم', value: item.name, required: true, maxlength: 60 },
          { id: 'type', label: 'النوع', value: item.type, maxlength: 40 },
          { id: 'account', label: 'بيانات الحساب / التعليمات', type: 'textarea', rows: 2, value: item.account, required: true, maxlength: 200 }
        ]
      });
      if (v && this.savePayment(id || null, v)) await this._afterCfg();
    },

    bindEvents(host, targetLabel = '', targetId = 0) {
      UI.autoFold(host);
      host._ecoTargetId = targetId;
      if (host._ecoBound) { host._ecoTarget = targetLabel; return; }
      host._ecoBound = 1;
      host._ecoTarget = targetLabel;
      const actions = this._actionMap();
      host.addEventListener('change', (e) => {
        const selCols = e.target.closest('[data-eco-cols]');
        if (!selCols) return;
        this.st.sheetCols = selCols.value === '3' ? 3 : 4;
        this.save();
        const g = host.querySelector('#eco-vouchers-grid');
        if (g) g.classList.toggle('cols-4', this.st.sheetCols === 4);
      });
      host.addEventListener('click', (e) => {
        const b = e.target.closest('[data-eco]');
        if (!b) return;
        const fn = actions[b.dataset.eco];
        if (!fn) return;
        if (b.dataset.busy) return;
        const r = fn(b.dataset, host._ecoTarget || '', host);
        if (r && typeof r.then === 'function' && /(-del|^comm-save|^comm-zero|^td-|^gen-batch|^owner-search|^owner-ledger|^sec-save|^owner-backup|^bak-now|^bak-get|^agent-vf|^agent-st)$/.test(b.dataset.eco)) UI.busy(b, 'جارٍ الحفظ… بانتظار الخادم', () => r);
      });
    }
  };

  window.Commerce = Commerce;
})();
