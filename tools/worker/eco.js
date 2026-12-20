// المنظومة المالية في الخادم: محفظة المستخدم، كروت الشحن، الهدايا وعمولة المنصة، مستحقات صنّاع المحتوى وطلبات السحب، والسجل المالي.
// كل المبالغ أعداد صحيحة بالسنت (USD). كل عملية متعددة الأطراف تُنفَّذ في دفعة واحدة (معاملة) بحارس رصيد داخل SQL فلا تنشأ أموال من عدم ولا يُسحب رصيد ناقص.
import { pushStatus } from './push.js';
export const ECO_TABLES = [
  'CREATE TABLE IF NOT EXISTS eco_w (uid INTEGER PRIMARY KEY, bal INTEGER NOT NULL DEFAULT 0, earn INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS eco_led (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, uid INTEGER, kind TEXT, bal INTEGER DEFAULT 0, earn INTEGER DEFAULT 0, ref TEXT, seq INTEGER DEFAULT 0, meta TEXT DEFAULT \'\')',
  'CREATE UNIQUE INDEX IF NOT EXISTS eco_led_ref ON eco_led (ref, seq)',
  'CREATE INDEX IF NOT EXISTS eco_led_uid ON eco_led (uid, id)',
  'CREATE TABLE IF NOT EXISTS eco_card (pin_h TEXT PRIMARY KEY, ref TEXT, batch TEXT, pkg TEXT, pkgname TEXT, price INTEGER, hint TEXT, ts INTEGER, used_by INTEGER DEFAULT 0, used_at INTEGER DEFAULT 0, used_ref TEXT DEFAULT \'\', revoked INTEGER DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS eco_card_ref ON eco_card (ref)',
  'CREATE TABLE IF NOT EXISTS eco_pay (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, amt INTEGER, method TEXT, acct TEXT, st TEXT DEFAULT \'pending\', note TEXT DEFAULT \'\', ts INTEGER, ts2 INTEGER DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS eco_pay_st ON eco_pay (st, id)',
  'CREATE TABLE IF NOT EXISTS eco_inv (uid INTEGER, gid TEXT, n INTEGER DEFAULT 0, PRIMARY KEY (uid, gid))',
  'CREATE TABLE IF NOT EXISTS eco_own (uid INTEGER, kind TEXT, id TEXT, ts INTEGER, PRIMARY KEY (uid, kind, id))',
  'CREATE TABLE IF NOT EXISTS eco_rw (uid INTEGER, ad TEXT, day TEXT, PRIMARY KEY (uid, ad, day))',
  'CREATE TABLE IF NOT EXISTS eco_agent (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER DEFAULT 0, name TEXT, phone TEXT, lv TEXT DEFAULT \'[]\', note TEXT DEFAULT \'\', st TEXT DEFAULT \'pending\', ts INTEGER, vf INTEGER DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS eco_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, kind TEXT, who TEXT, detail TEXT)',
  'CREATE INDEX IF NOT EXISTS eco_audit_k ON eco_audit (kind, id)',
  'CREATE TABLE IF NOT EXISTS eco_bak (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, kind TEXT, size INTEGER, data TEXT)',
  'CREATE INDEX IF NOT EXISTS eco_agent_st ON eco_agent (st, id)',
  'CREATE TABLE IF NOT EXISTS eco_ads (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, business TEXT, text TEXT, region TEXT, price INTEGER, ts INTEGER, views INTEGER DEFAULT 0)',
];

const PLATFORM = 0, DEVPOOL = -1;
const DEFAULT_CFG = () => ({
  commissionPct: 25, addonCommissionPct: 20, minPayout: 5,
  gifts: [
    { id: 'g-1', icon: '🌹', name: 'وردة تقدير', price: 0.5 }, { id: 'g-2', icon: '❤️', name: 'قلب الدعم', price: 0.25 }, { id: 'g-3', icon: '☕', name: 'قهوة المبرمج', price: 1 },
    { id: 'g-4', icon: '👏', name: 'تصفيق حار', price: 1.5 }, { id: 'g-5', icon: '🔥', name: 'شعلة الحماس', price: 2 }, { id: 'g-6', icon: '💎', name: 'ألماسة زرقاء', price: 3 },
    { id: 'g-7', icon: '🏆', name: 'درع الإبداع', price: 5 }, { id: 'g-8', icon: '👑', name: 'تاج الملك', price: 10 }, { id: 'g-9', icon: '🚀', name: 'صاروخ الانطلاق', price: 15 },
    { id: 'g-10', icon: '🦁', name: 'أسد المنصة', price: 25 }, { id: 'g-11', icon: '🏎️', name: 'سيارة فارهة', price: 50 }, { id: 'g-12', icon: '🌌', name: 'مجرة العيسائي', price: 100 },
  ],
  packages: [
    { id: 'cp-1', name: 'باقة البداية', price: 1, size: '100 نقطة', duration: '30 يوم' }, { id: 'cp-2', name: 'باقة التوفير', price: 2, size: '220 نقطة', duration: '30 يوم' },
    { id: 'cp-3', name: 'الباقة الذهبية', price: 5, size: '550 نقطة', duration: '90 يوم' }, { id: 'cp-4', name: 'باقة التجار', price: 10, size: '1,150 نقطة', duration: '180 يوم' },
    { id: 'cp-5', name: 'باقة VIP السنوية', price: 25, size: '3,000 نقطة', duration: '365 يوم' },
  ],
  payments: [], channels: [], addons: [], rewardedAds: [],
  plans: [
    { id: 'sub-vip', name: 'باقة العيسائي VIP (شهري)', price: 3, badge: 'الأكثر شعبية', tone: 'warn', features: ['شارة التوثيق الذهبية بجانب الاسم', 'مساحة العيسائي كلاود أكبر', 'تصفح بلا إعلانات'] },
    { id: 'sub-biz', name: 'باقة الأعمال والقنوات (شهري)', price: 8, badge: 'للمشاريع', tone: 'info', features: ['إنشاء قنوات ومجموعات مدفوعة للمشتركين', 'نسخ احتياطي موسّع'] },
  ],
  adPackages: [
    { id: 'ap-1', name: 'باقة التاجر المحلي (أسبوع)', price: 5, desc: 'ظهور في الموجز العام' }, { id: 'ap-2', name: 'باقة الانتشار السريع (أسبوع)', price: 12, desc: 'تثبيت أعلى الموجز' },
    { id: 'ap-3', name: 'باقة العلامة التجارية (أسبوع)', price: 20, desc: 'واجهة التطبيق وكل الإضافات' },
  ],
  geo: [{ id: 'geo-1', name: 'كل المستخدمين', type: 'منصة عامة', note: '' }, { id: 'geo-2', name: 'كل اليمن', type: 'دولة', note: '' }],
  agentLevels: ['الدولة', 'المحافظة', 'المديرية', 'العزلة', 'الشارع'],
  bulk: [],
  xferMax: 100,
  xferDaily: 200,
});
// الحقول المسموحة لكل قائمة في إعداد المالك: s نص، n رقم، a مصفوفة نصوص
const SPEC = {
  gifts: { id: 's', icon: 's', name: 's', price: 'n' }, packages: { id: 's', name: 's', price: 'n', size: 's', duration: 's' },
  payments: { id: 's', icon: 's', name: 's', type: 's', account: 's' }, plans: { id: 's', name: 's', price: 'n', badge: 's', tone: 's', features: 'a' },
  channels: { id: 's', icon: 's', name: 's', price: 'n', unit: 's', desc: 's', owner: 'n' }, adPackages: { id: 's', name: 's', price: 'n', desc: 's' },
  addons: { id: 's', name: 's', price: 'n', desc: 's', dev: 'n' }, geo: { id: 's', name: 's', type: 's', note: 's' },
  bulk: { id: 's', min: 'n', free: 'n' },
  rewardedAds: { id: 's', title: 's', sponsor: 's', mediaMode: 's', videoUrl: 's', videoName: 's', duration: 'n', rewardType: 's', giftId: 's', amount: 'n', rewardLabel: 's' },
};
const ID = /^[\w-]{1,40}$/, HTTPS_OR_EMPTY = /^(https:\/\/[^\s"'<>]{4,500})?$/;
const cents = (x) => Math.round((Number(x) || 0) * 100);
const clean = (list, spec) => (Array.isArray(list) ? list : []).slice(0, 60).map((it) => {
  if (!it || typeof it !== 'object' || !ID.test(String(it.id || ''))) return null;
  const o = {};
  for (const [k, t] of Object.entries(spec)) {
    const v = it[k];
    if (t === 'n') o[k] = Math.max(0, Math.min(100000, Math.round((Number(v) || 0) * 100) / 100));
    else if (t === 'a') o[k] = (Array.isArray(v) ? v : []).slice(0, 12).map((x) => String(x).slice(0, 120));
    else o[k] = String(v == null ? '' : v).slice(0, 300);
  }
  if (o.videoUrl && !HTTPS_OR_EMPTY.test(o.videoUrl)) o.videoUrl = '';
  return o;
}).filter(Boolean);

export function ecoSanitize(raw, base) {
  const out = { ...base }, b = raw && typeof raw === 'object' ? raw : {};
  for (const k of ['commissionPct', 'addonCommissionPct']) if (b[k] !== undefined) out[k] = Math.max(0, Math.min(90, Math.round(Number(b[k]) || 0)));
  for (const k of ['xferMax', 'xferDaily']) if (b[k] !== undefined) out[k] = Math.max(1, Math.min(100000, Math.round(Number(b[k]) || 0)));
  if (b.minPayout !== undefined) out.minPayout = Math.max(1, Math.min(1000, Math.round(Number(b.minPayout) || 0)));
  for (const [k, spec] of Object.entries(SPEC)) if (Array.isArray(b[k])) out[k] = clean(b[k], spec);
  if (Array.isArray(b.agentLevels)) out.agentLevels = b.agentLevels.map((x) => String(x || '').trim().slice(0, 24)).filter(Boolean).slice(0, 6);
  out.bulk = (out.bulk || []).filter((r) => r.min >= 2 && r.free >= 1).map((r) => ({ ...r, min: Math.floor(r.min), free: Math.floor(r.free) })).slice(0, 8);
  return out;
}

export async function ecoCfg(env, one) {
  const r = await one(env, "SELECT v FROM cfg WHERE k = 'eco'"); let saved = null; try { saved = r && JSON.parse(r.v); } catch (_) { /* افتراضي */ }
  return ecoSanitize(saved, DEFAULT_CFG());
}

const rndPin = () => String(100000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000000));
const rndRef = () => [...crypto.getRandomValues(new Uint8Array(9))].map((x) => x.toString(16).padStart(2, '0')).join('');
const dollars = (c) => Math.round(c) / 100;
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);

async function pinHash(secret, pin) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('eco-pin:' + pin)))].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const AUDIT_LABELS = [
  [/^\/v1\/eco\/owner\/config$/, 'تعديل إعدادات المتجر والمالية والحماية'], [/^\/v1\/eco\/owner\/cards$/, 'إصدار كروت'], [/^\/v1\/eco\/owner\/cards\/[\w-]+\/revoke$/, 'حذف كرت غير مستخدم'],
  [/^\/v1\/eco\/owner\/payouts\/\d+$/, 'قرار على طلب سحب'], [/^\/v1\/eco\/owner\/adjust$/, 'تعديل رصيد يدوي'], [/^\/v1\/eco\/owner\/agents/, 'إدارة الوكلاء'],
];
/** كل عملية كتابة من المالك تُسجَّل (من فعل ماذا ومتى) دون أي أسرار، ويعرضها تبويب «الحماية والتدقيق» */
// لقطة السجلات المالية (دون أرقام الكروت ولا أي مفتاح)
/** عند حذف الحساب: تُمحى بياناته المالية الشخصية (المحفظة، المخزون، الملكيات، الوكالة، الإعلانات، رموز الإشعارات)،
 * ويبقى السجل المحاسبي مجرّداً من أي بيانات تعريفية (الحركات بمعرّف رقمي يتيم، وحساب الاستلام في طلبات السحب يُفرَّغ). */
export async function ecoErase(env, c, uid) {
  const run = async (sql) => { try { await c.q(env, sql, uid).run(); } catch (_) { /* الجدول غير موجود بعد */ } };
  for (const t of ['eco_w', 'eco_inv', 'eco_own', 'eco_rw', 'eco_ads', 'eco_agent', 'push_tok']) await run('DELETE FROM ' + t + ' WHERE uid = ?');
  await run("UPDATE eco_pay SET acct = '', note = '' WHERE uid = ?");
  // السجل المحاسبي يبقى بلا أسماء: تُفرَّغ ملاحظات حركاته، ويُستبدل اسمه في حركات الآخرين (تحويل/هدية)
  await run("UPDATE eco_led SET meta = '' WHERE uid = ?");
  try {
    const u = await c.one(env, 'SELECT name FROM users WHERE id = ?', uid), nm = u && u.name ? String(u.name) : '';
    if (nm.length >= 2) await c.q(env, "UPDATE eco_led SET meta = REPLACE(REPLACE(meta, ?, 'حساب محذوف'), ' #' || ?, '') WHERE meta LIKE '%' || ? || '%'", nm, String(uid), nm).run();
  } catch (_) { /* لا شيء */ }
}
export async function ecoSnapshot(env, c, ledgerMax) {
  const T = (s) => c.rows(env, s);
  return { ts: Date.now(), app: 'alaisai-eco', cfg: await ecoCfg(env, c.one), wallets: await T('SELECT uid, bal, earn FROM eco_w'), ledger: await T('SELECT ts, uid, kind, bal, earn, ref, seq, meta FROM eco_led ORDER BY id DESC LIMIT ' + ledgerMax),
    cards: await T('SELECT ref, batch, pkgname, price, hint, ts, used_by, used_at, revoked FROM eco_card ORDER BY ts DESC LIMIT 5000'), payouts: await T('SELECT * FROM eco_pay ORDER BY id DESC LIMIT 5000'), agents: await T('SELECT * FROM eco_agent'), audit: await T('SELECT ts, kind, who, detail FROM eco_audit ORDER BY id DESC LIMIT 2000') };
}
// نسخة داخل D1 (سطر واحد ≤ ~1.5MB: نقلّص السجل عند الحاجة) مع الاحتفاظ بآخر 7 نسخ فقط
export async function ecoBackup(env, c, kind) {
  try {
    let n = 5000, data = '';
    for (; n >= 100; n = Math.floor(n / 2)) { data = JSON.stringify(await ecoSnapshot(env, c, n)); if (data.length < 1500000) break; }
    if (data.length >= 1500000) return { ok: false };
    const r = await c.q(env, 'INSERT INTO eco_bak (ts, kind, size, data) VALUES (?,?,?,?)', Date.now(), kind, data.length, data).run();
    await c.q(env, 'DELETE FROM eco_bak WHERE id NOT IN (SELECT id FROM eco_bak ORDER BY id DESC LIMIT 7)').run();
    await c.q(env, 'INSERT INTO eco_audit (ts, kind, who, detail) VALUES (?,?,?,?)', Date.now(), 'owner', kind === 'cron' ? 'النظام' : 'المالك', 'نسخة احتياطية ' + (kind === 'cron' ? 'مجدولة' : 'يدوية') + ' · ' + Math.round(data.length / 1024) + ' KB').run();
    return { ok: true, size: data.length, id: r && r.meta ? r.meta.last_row_id : 0 };
  } catch (_) { return { ok: false }; }
}
export async function eco(req, env, p, c, helpers) {
  const res = await ecoRoute(req, env, p, c, helpers);
  if (res && req.method !== 'GET' && p.startsWith('/v1/eco/owner/') && res.status < 300) {
    const hit = AUDIT_LABELS.find(([re]) => re.test(p));
    try { await c.q(env, 'INSERT INTO eco_audit (ts, kind, who, detail) VALUES (?,?,?,?)', Date.now(), 'owner', 'المالك', (hit ? hit[1] : 'عملية مالية') + ' — ' + req.method + ' ' + p.replace('/v1/eco/owner', '')).run(); } catch (_) { /* التدقيق لا يعطّل العملية */ }
  }
  return res;
}
async function ecoRoute(req, env, p, c, helpers) {
  if (p.indexOf('/v1/eco') !== 0) return null;
  const { J, q, rows, one, body, str, owner, now } = c, m = req.method, { who, secret } = helpers;
  const batch = (st) => env.DB.batch(st);
  const wal = async (uid) => (await one(env, 'SELECT bal, earn FROM eco_w WHERE uid = ?', uid)) || { bal: 0, earn: 0 };
  /** تنفيذ ذرّي: pre عبارات تمهيدية (مثل حجز كرت)، guard شرط SQL للقيد الأول، ops القيود. يعيد true إن نُفِّذت. */
  async function post({ ref, pre = [], guard, ops, after = [] }) {
    const ts = Date.now(), st = [];
    [...new Set(ops.map((o) => o.uid))].forEach((u) => st.push(q(env, 'INSERT OR IGNORE INTO eco_w (uid, bal, earn) VALUES (?,0,0)', u)));
    st.push(...pre);
    ops.forEach((o, i) => {
      const dep = i === 0 ? { sql: guard ? guard.sql : '1 = 1', args: guard ? guard.args : [] } : { sql: 'EXISTS (SELECT 1 FROM eco_led WHERE ref = ? AND seq = 0)', args: [ref] };
      let g = dep.sql, ga = dep.args;
      if (i === 0 && o.bal < 0) { g += ' AND COALESCE((SELECT bal FROM eco_w WHERE uid = ?), 0) >= ?'; ga = ga.concat([o.uid, -o.bal]); }
      if (i === 0 && o.earn < 0) { g += ' AND COALESCE((SELECT earn FROM eco_w WHERE uid = ?), 0) >= ?'; ga = ga.concat([o.uid, -o.earn]); }
      st.push(q(env, 'INSERT INTO eco_led (ts, uid, kind, bal, earn, ref, seq, meta) SELECT ?,?,?,?,?,?,?,? WHERE ' + g, ts, o.uid, o.kind, o.bal || 0, o.earn || 0, ref, i, str(o.meta || '', 300), ...ga));
      st.push(q(env, 'UPDATE eco_w SET bal = bal + ?, earn = earn + ? WHERE uid = ? AND EXISTS (SELECT 1 FROM eco_led WHERE ref = ? AND seq = ? AND uid = ?)', o.bal || 0, o.earn || 0, o.uid, ref, i, o.uid));
    });
    after.forEach((a) => st.push(q(env, a.sql + ' WHERE EXISTS (SELECT 1 FROM eco_led WHERE ref = ? AND seq = 0)', ...a.args, ref)));
    try { await batch(st); } catch (e) { if (/unique|constraint/i.test(String(e && e.message))) return false; throw e; }
    return !!(await one(env, 'SELECT 1 x FROM eco_led WHERE ref = ? AND seq = 0', ref));
  }
  const me = async () => who(req, env, c);
  const needUser = async () => { const u = await me(); return u || null; };
  const failKey = (uid) => 'ecop:' + uid;

  // ---------- عام ----------
  if (p === '/v1/eco/config' && m === 'GET') return J(await ecoCfg(env, one));
  const lvClean = (v, n) => (Array.isArray(v) ? v : []).slice(0, n).map((x) => String(x == null ? '' : x).trim().slice(0, 60));
  if (p === '/v1/eco/agents' && m === 'GET') {
    const cfg = await ecoCfg(env, one), list = await rows(env, "SELECT id, uid, name, phone, lv, note, vf FROM eco_agent WHERE st = 'active' ORDER BY id DESC LIMIT 500");
    return J({ levels: cfg.agentLevels, items: list.map((a) => { let lv = []; try { lv = JSON.parse(a.lv); } catch (_) { /* فارغ */ } return { id: a.id, name: a.name, phone: a.phone, note: a.note, lv, w: a.uid > 0 ? a.uid : 0, vf: a.vf ? 1 : 0 }; }) });
  }
  if (p === '/v1/eco/ads' && m === 'GET') return J({ items: await rows(env, 'SELECT id, business, text, region, views FROM eco_ads WHERE ts > ? ORDER BY id DESC LIMIT 20', Date.now() - 7 * 86400000) });

  // ---------- المالك ----------
  if (p.indexOf('/v1/eco/owner') === 0) {
    if (!owner(req)) return J({ error: 'unauthorized' }, 401);
    if (p === '/v1/eco/owner/config' && (m === 'PUT' || m === 'POST')) {
      const b = await body(req, 60000); if (!b) return J({ error: 'bad' }, 400);
      const cfg = ecoSanitize(b, await ecoCfg(env, one));
      await q(env, "INSERT INTO cfg (k, v) VALUES ('eco', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", JSON.stringify(cfg)).run(); return J(cfg);
    }
    if (p === '/v1/eco/owner/summary' && m === 'GET') {
      const s = await one(env, 'SELECT COALESCE(SUM(CASE WHEN uid > 0 THEN bal END),0) users, COALESCE(SUM(CASE WHEN uid > 0 THEN earn END),0) creators, COALESCE(SUM(CASE WHEN uid = 0 THEN earn END),0) platform, COALESCE(SUM(CASE WHEN uid < 0 THEN earn END),0) devpool FROM eco_w');
      const cd = await one(env, "SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN used_by > 0 THEN 1 END),0) used, COALESCE(SUM(CASE WHEN used_by = 0 AND revoked = 0 THEN price END),0) unsold FROM eco_card");
      const pay = await one(env, "SELECT COUNT(*) n, COALESCE(SUM(amt),0) s FROM eco_pay WHERE st = 'pending'"), paid = await one(env, "SELECT COALESCE(SUM(amt),0) s FROM eco_pay WHERE st = 'paid'");
      return J({ usersBal: dollars(s.users), creatorsEarn: dollars(s.creators), platformProfit: dollars(s.platform), devPool: dollars(s.devpool), cards: { total: cd.n, used: cd.used, unusedValue: dollars(cd.unsold) }, payouts: { pending: pay.n, pendingAmt: dollars(pay.s), paidAmt: dollars(paid.s) } });
    }
    if (p === '/v1/eco/owner/cards' && m === 'POST') {
      const b = await body(req, 2000); if (!b) return J({ error: 'bad' }, 400);
      const cfg = await ecoCfg(env, one), pkg = cfg.packages.find((x) => x.id === b.pkg), qty = Math.floor(+b.qty);
      if (!pkg || !(qty >= 1 && qty <= 100)) return J({ error: 'العدد من 1 إلى 100 وباقة صالحة' }, 400);
      const batchId = 'B' + Date.now().toString(36), made = [], sec = secret(env), ts = Date.now();
      for (let i = 0; i < qty; i++) {
        for (let t = 0; t < 6; t++) {
          const pin = rndPin(), h = await pinHash(sec, pin), ref = 'C-' + rndRef().slice(0, 10).toUpperCase();
          await q(env, 'INSERT OR IGNORE INTO eco_card (pin_h, ref, batch, pkg, pkgname, price, hint, ts) VALUES (?,?,?,?,?,?,?,?)', h, ref, batchId, pkg.id, pkg.name, cents(pkg.price), pin.slice(-3), ts).run();
          if ((await one(env, 'SELECT 1 x FROM eco_card WHERE pin_h = ? AND ref = ?', h, ref))) { made.push({ pin, ref, pkgName: pkg.name, price: pkg.price, size: pkg.size, duration: pkg.duration }); break; }
        }
      }
      return J({ batch: batchId, cards: made });
    }
    if (p === '/v1/eco/owner/cards' && m === 'GET') {
      const used = new URL(req.url).searchParams.get('used');
      return J({ items: (await rows(env, 'SELECT ref, batch, pkgname, price, hint, ts, used_by, used_at, revoked FROM eco_card' + (used === '1' ? ' WHERE used_by > 0' : used === '0' ? ' WHERE used_by = 0' : '') + ' ORDER BY ts DESC, ref LIMIT 300')).map((x) => ({ ...x, price: dollars(x.price) })) });
    }
    let mm = /^\/v1\/eco\/owner\/cards\/([\w-]{3,40})\/revoke$/.exec(p);
    if (mm && m === 'POST') { const hit = await one(env, 'SELECT 1 x FROM eco_card WHERE ref = ? AND used_by = 0', mm[1]); if (!hit) return J({ error: 'كرت غير موجود أو مستخدم (المستخدم يبقى في السجل المحاسبي)' }, 404); await q(env, 'DELETE FROM eco_card WHERE ref = ? AND used_by = 0', mm[1]).run(); return J({ ok: true }); }
    if (p === '/v1/eco/owner/testdev') {
      if (m === 'GET') return J({ count: (await one(env, 'SELECT COUNT(*) n FROM tdev')).n, auto: (await one(env, "SELECT COUNT(*) n FROM tdev WHERE note IN ('auto','oneshot')")).n });
      if (m === 'POST') {
        const b = await body(req, 4000); if (!b) return J({ error: 'bad' }, 400);
        if (b.bulk === 'oneshot') { const r = await c.q(env, "INSERT OR IGNORE INTO tdev (did, note, ts) SELECT did, 'oneshot', ? FROM devices WHERE last - first < 60000 AND last < ? AND did NOT IN (SELECT did FROM udev) AND did NOT IN (SELECT did FROM users WHERE did IS NOT NULL)", now, now - 864e5).run(); return J({ ok: true, added: (r && r.meta && r.meta.changes) || 0 }); }
        if (b.bulk === 'clear') { const r = await c.q(env, "DELETE FROM tdev WHERE note IN ('auto','oneshot')").run(); return J({ ok: true, removed: (r && r.meta && r.meta.changes) || 0 }); }
        if (!/^[A-Za-z0-9_-]{16,64}$/.test(String(b.did))) return J({ error: 'معرّف الجهاز غير صالح' }, 400);
        if (b.test) await c.q(env, "INSERT OR REPLACE INTO tdev (did, note, ts) VALUES (?,?,?)", b.did, 'manual', now).run(); else await c.q(env, 'DELETE FROM tdev WHERE did = ?', b.did).run();
        return J({ ok: true, test: !!b.test });
      }
    }
    if (p === '/v1/eco/owner/push-status' && m === 'GET') return J(await pushStatus(env, c));
    if (p === '/v1/eco/owner/audit' && m === 'GET') {
      const k = new URL(req.url).searchParams.get('kind'), n = Math.min(300, Math.max(1, Math.floor(+new URL(req.url).searchParams.get('limit')) || 60));
      return J({ items: await rows(env, 'SELECT id, ts, kind, who, detail FROM eco_audit' + (k === 'alert' || k === 'owner' ? ' WHERE kind = ?' : '') + ' ORDER BY id DESC LIMIT ' + n, ...(k === 'alert' || k === 'owner' ? [k] : [])), alerts: (await one(env, "SELECT COUNT(*) n FROM eco_audit WHERE kind = 'alert'")).n });
    }
    // نسخة احتياطية للسجلات المالية (دون أرقام الكروت ولا أي مفتاح) يحمّلها المالك ويحفظها
    if (p === '/v1/eco/owner/export' && m === 'GET') return J(await ecoSnapshot(env, c, 20000));
    // نسخ مجدولة (cron يومي) محفوظة في D1 نفسها: آخر 7 نسخ، ويمكن طلب نسخة الآن
    if (p === '/v1/eco/owner/backups' && m === 'GET') return J({ items: await rows(env, 'SELECT id, ts, kind, size FROM eco_bak ORDER BY id DESC LIMIT 30') });
    if (p === '/v1/eco/owner/backups' && m === 'POST') { const r = await ecoBackup(env, c, 'manual'); return J(r.ok ? { ok: true, id: r.id, size: r.size } : { error: 'تعذّر حفظ النسخة' }, r.ok ? 200 : 500); }
    mm = /^\/v1\/eco\/owner\/backups\/(\d{1,12})$/.exec(p);
    if (mm && m === 'GET') { const r = await one(env, 'SELECT data FROM eco_bak WHERE id = ?', +mm[1]); if (!r) return J({ error: 'غير موجودة' }, 404); try { return J(JSON.parse(r.data)); } catch (_) { return J({ error: 'نسخة تالفة' }, 500); } }
    if (p === '/v1/eco/owner/agents' && m === 'GET') return J({ items: await rows(env, 'SELECT a.id, a.uid, a.name, a.phone, a.lv, a.note, a.st, a.ts, a.vf FROM eco_agent a ORDER BY (a.st = \'pending\') DESC, a.id DESC LIMIT 300') });
    if (p === '/v1/eco/owner/agents' && m === 'POST') {
      const b = await body(req, 3000), cfg = await ecoCfg(env, one); const name = str(b && b.name, 80), phone = str(b && b.phone, 25);
      if (!name || !phone) return J({ error: 'الاسم والهاتف مطلوبان' }, 400);
      const lv = JSON.stringify(lvClean(b.lv, cfg.agentLevels.length || 1)), st = ['active', 'pending', 'off'].includes(b.st) ? b.st : 'active', id = Math.floor(+b.id);
      if (id > 0) await q(env, 'UPDATE eco_agent SET name = ?, phone = ?, lv = ?, note = ?, st = ? WHERE id = ?', name, phone, lv, str(b.note, 200), st, id).run();
      else await q(env, 'INSERT INTO eco_agent (uid, name, phone, lv, note, st, ts) VALUES (?,?,?,?,?,?,?)', Math.max(0, Math.floor(+b.uid) || 0), name, phone, lv, str(b.note, 200), st, now).run();
      return J({ ok: true });
    }
    mm = /^\/v1\/eco\/owner\/agents\/(\d{1,12})$/.exec(p);
    if (mm && m === 'POST') {
      const b = await body(req, 300); if (!b) return J({ error: 'bad' }, 400);
      if (b.del) { await q(env, 'DELETE FROM eco_agent WHERE id = ?', +mm[1]).run(); return J({ ok: true }); }
      if (b.vf !== undefined) { await q(env, 'UPDATE eco_agent SET vf = ? WHERE id = ?', b.vf ? 1 : 0, +mm[1]).run(); return J({ ok: true }); }
      if (!['active', 'pending', 'off'].includes(b.st)) return J({ error: 'bad' }, 400);
      await q(env, 'UPDATE eco_agent SET st = ? WHERE id = ?', b.st, +mm[1]).run(); return J({ ok: true });
    }
    if (p === '/v1/eco/owner/payouts' && m === 'GET') {
      const st = new URL(req.url).searchParams.get('st') || 'pending';
      return J({ items: (await rows(env, 'SELECT p.id, p.uid, p.amt, p.method, p.acct, p.st, p.note, p.ts, p.ts2, u.name FROM eco_pay p LEFT JOIN users u ON u.id = p.uid WHERE p.st = ? ORDER BY p.id DESC LIMIT 200', st)).map((x) => ({ ...x, amt: dollars(x.amt) })) });
    }
    mm = /^\/v1\/eco\/owner\/payouts\/(\d{1,12})$/.exec(p);
    if (mm && m === 'POST') {
      const b = await body(req, 1000); if (!b || !['paid', 'reject'].includes(b.action)) return J({ error: 'bad' }, 400);
      const id = +mm[1], row = await one(env, "SELECT id, uid, amt FROM eco_pay WHERE id = ? AND st = 'pending'", id); if (!row) return J({ error: 'الطلب غير موجود أو معالَج' }, 404);
      const note = str(b.note, 200), ref = 'pay-' + id + '-' + b.action;
      if (b.action === 'paid') { await batch([q(env, "UPDATE eco_pay SET st = 'paid', note = ?, ts2 = ? WHERE id = ? AND st = 'pending'", note, Date.now(), id)]); return J({ ok: true }); }
      const ok = await post({ ref, pre: [q(env, "UPDATE eco_pay SET st = 'rejected', note = ?, ts2 = ? WHERE id = ? AND st = 'pending'", note, Date.now(), id)], guard: { sql: "EXISTS (SELECT 1 FROM eco_pay WHERE id = ? AND st = 'rejected' AND ts2 > 0)", args: [id] }, ops: [{ uid: row.uid, kind: 'payout_refund', earn: row.amt, meta: 'pay#' + id }] });
      return J({ ok });
    }
    if (p === '/v1/eco/owner/adjust' && m === 'POST') {
      const b = await body(req, 1000); if (!b) return J({ error: 'bad' }, 400);
      const uid = Math.floor(+b.uid), amt = cents(b.amt), to = b.to === 'earn' ? 'earn' : 'bal';
      if (!(uid > 0) || !amt || Math.abs(amt) > 100000000 || !(await one(env, 'SELECT id FROM users WHERE id = ?', uid))) return J({ error: 'بيانات غير صالحة' }, 400);
      const ok = await post({ ref: 'adj-' + rndRef(), ops: [{ uid, kind: 'adjust', [to]: amt, meta: str(b.note, 200) || 'تسوية من المالك' }] }); return J({ ok, ...(await wal(uid)) });
    }
    if (p === '/v1/eco/owner/ledger' && m === 'GET') {
      const sp = new URL(req.url).searchParams, uid = sp.get('uid'), args = [], w = [];
      if (uid !== null && /^-?\d{1,12}$/.test(uid)) { w.push('l.uid = ?'); args.push(+uid); }
      return J({ items: (await rows(env, 'SELECT l.id, l.ts, l.uid, l.kind, l.bal, l.earn, l.ref, l.meta, u.name FROM eco_led l LEFT JOIN users u ON u.id = l.uid' + (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY l.id DESC LIMIT 200', ...args)).map((x) => ({ ...x, bal: dollars(x.bal), earn: dollars(x.earn) })) });
    }
    if (p === '/v1/eco/owner/search' && m === 'GET') {
      const raw = str(new URL(req.url).searchParams.get('q') || '', 60); if (raw.length < 2) return J({ users: [], cards: [], payouts: [], ledger: [] });
      const lk = '%' + raw.replace(/[%_\\]/g, '\\$&') + '%', E = " ESCAPE '\\'", num = /^#?\d{1,12}$/.test(raw) ? +raw.replace('#', '') : -1;
      const users = await rows(env, 'SELECT u.id, u.name, u.ident, COALESCE(w.bal,0) bal, COALESCE(w.earn,0) earn FROM users u LEFT JOIN eco_w w ON w.uid = u.id WHERE u.id = ? OR u.name LIKE ?' + E + ' OR u.ident LIKE ?' + E + ' ORDER BY u.id DESC LIMIT 20', num, lk, lk);
      const cards = await rows(env, 'SELECT ref, batch, pkgname, price, hint, used_by, used_at, revoked FROM eco_card WHERE ref LIKE ?' + E + ' OR batch LIKE ?' + E + ' OR hint = ? ORDER BY ts DESC LIMIT 20', lk, lk, raw);
      const pay = await rows(env, 'SELECT p.id, p.uid, p.amt, p.method, p.acct, p.st, p.ts, u.name FROM eco_pay p LEFT JOIN users u ON u.id = p.uid WHERE p.id = ? OR p.acct LIKE ?' + E + ' OR p.method LIKE ?' + E + ' ORDER BY p.id DESC LIMIT 20', num, lk, lk);
      const led = await rows(env, 'SELECT id, ts, uid, kind, bal, earn, ref, meta FROM eco_led WHERE ref LIKE ?' + E + ' OR meta LIKE ?' + E + ' ORDER BY id DESC LIMIT 20', lk, lk);
      return J({ users: users.map((x) => ({ ...x, bal: dollars(x.bal), earn: dollars(x.earn) })), cards: cards.map((x) => ({ ...x, price: dollars(x.price) })), payouts: pay.map((x) => ({ ...x, amt: dollars(x.amt) })), ledger: led.map((x) => ({ ...x, bal: dollars(x.bal), earn: dollars(x.earn) })) });
    }
    return J({ error: 'not found' }, 404);
  }

  // ---------- المستخدم ----------
  const u = await needUser(); if (!u) return J({ error: 'سجّل الدخول أولاً' }, 401);
  const cfg = await ecoCfg(env, one);
  if (p === '/v1/eco/me' && m === 'GET') {
    const w = await wal(u.id), led = await rows(env, 'SELECT id, ts, kind, bal, earn, meta FROM eco_led WHERE uid = ? ORDER BY id DESC LIMIT 60', u.id);
    const pay = await rows(env, 'SELECT id, amt, method, acct, st, note, ts, ts2 FROM eco_pay WHERE uid = ? ORDER BY id DESC LIMIT 20', u.id);
    const inv = await rows(env, 'SELECT gid, n FROM eco_inv WHERE uid = ? AND n > 0', u.id), own = await rows(env, 'SELECT kind, id FROM eco_own WHERE uid = ?', u.id);
    return J({ uid: u.id, bal: dollars(w.bal), earn: dollars(w.earn), ledger: led.map((x) => ({ ...x, bal: dollars(x.bal), earn: dollars(x.earn) })), payouts: pay.map((x) => ({ ...x, amt: dollars(x.amt) })), inventory: inv, owned: own });
  }
  if (p === '/v1/eco/redeem' && m === 'POST') {
    const b = await body(req, 500), pin = b && typeof b.pin === 'string' ? b.pin.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 15)).replace(/\s+/g, '') : ''; if (!/^\d{9}$/.test(pin)) return J({ error: 'رقم الكرت 9 أرقام' }, 400);
    if ((await one(env, 'SELECT COUNT(*) n FROM fail WHERE k = ? AND ts > ?', failKey(u.id), now - 3600000)).n >= 8) return J({ error: 'محاولات كثيرة، حاول بعد ساعة' }, 429);
    const h = await pinHash(secret(env), pin), card = await one(env, 'SELECT ref, pkgname, price, used_by, revoked FROM eco_card WHERE pin_h = ?', h);
    if (!card || card.revoked) { await q(env, 'INSERT INTO fail (k, ts) VALUES (?,?)', failKey(u.id), now).run(); return J({ error: 'كرت غير صحيح' }, 400); }
    if (card.used_by) return J({ error: 'هذا الكرت مستخدم مسبقاً' }, 409);
    const ref = 'rc-' + card.ref;
    const ok = await post({ ref, pre: [q(env, 'UPDATE eco_card SET used_by = ?, used_at = ?, used_ref = ? WHERE pin_h = ? AND used_by = 0 AND revoked = 0', u.id, now, ref, h)], guard: { sql: 'EXISTS (SELECT 1 FROM eco_card WHERE pin_h = ? AND used_ref = ?)', args: [h, ref] }, ops: [{ uid: u.id, kind: 'redeem', bal: card.price, meta: card.pkgname + ' ' + card.ref }] });
    if (!ok) return J({ error: 'هذا الكرت مستخدم مسبقاً' }, 409);
    return J({ ok: true, amount: dollars(card.price), label: card.pkgname, bal: dollars((await wal(u.id)).bal) });
  }
  if (p === '/v1/eco/agent/mine' && m === 'GET') { const a = await one(env, 'SELECT id, name, phone, lv, note, st FROM eco_agent WHERE uid = ?', u.id); return J({ agent: a ? { ...a, lv: (() => { try { return JSON.parse(a.lv); } catch (_) { return []; } })() } : null }); }
  if (p === '/v1/eco/agent/apply' && m === 'POST') {
    const b = await body(req, 3000), cfg = await ecoCfg(env, one), name = str(b && b.name, 80), phone = str(b && b.phone, 25);
    if (name.length < 2 || phone.length < 5) return J({ error: 'اكتب اسمك ورقم هاتفك' }, 400);
    const lv = JSON.stringify(lvClean(b.lv, cfg.agentLevels.length || 1)), old = await one(env, 'SELECT id, st FROM eco_agent WHERE uid = ?', u.id);
    if (old) await q(env, "UPDATE eco_agent SET name = ?, phone = ?, lv = ?, note = ?, st = CASE WHEN st = 'active' THEN 'pending' ELSE st END WHERE id = ?", name, phone, lv, str(b.note, 200), old.id).run();
    else await q(env, 'INSERT INTO eco_agent (uid, name, phone, lv, note, st, ts) VALUES (?,?,?,?,?,?,?)', u.id, name, phone, lv, str(b.note, 200), 'pending', now).run();
    c.push({ owner: true }, { title: '🏪 طلب وكالة جديد', body: name, data: { tag: 'agent' } });
    return J({ ok: true, st: old && old.st === 'off' ? 'off' : 'pending' });
  }
  // فحص حالة كروتي (مستخدم/صالح) دون كشف شيء غير ما يعرفه حامل الرقم؛ الخاطئ يُحتسب محاولة كالشحن
  if (p === '/v1/eco/cards/check' && m === 'POST') {
    const b = await body(req, 1000), pins = (b && Array.isArray(b.pins) ? b.pins : []).slice(0, 30).map((x) => String(x).replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 15)).replace(/\s+/g, ''));
    if (!pins.length || pins.some((x) => !/^\d{9}$/.test(x))) return J({ error: 'أرقام كروت غير صالحة' }, 400);
    if ((await one(env, 'SELECT COUNT(*) n FROM fail WHERE k = ? AND ts > ?', failKey(u.id), now - 3600000)).n >= 40) return J({ error: 'محاولات كثيرة، حاول بعد ساعة' }, 429);
    const out = [], sec = secret(env);
    for (const pin of pins) {
      const card = await one(env, 'SELECT used_by, revoked FROM eco_card WHERE pin_h = ?', await pinHash(sec, pin));
      if (!card || card.revoked) { await q(env, 'INSERT INTO fail (k, ts) VALUES (?,?)', failKey(u.id), now).run(); out.push({ pin, st: 'bad' }); } else out.push({ pin, st: card.used_by ? 'used' : 'ok' });
    }
    return J({ cards: out });
  }
  // تحويل نقاط من رصيد المحفظة إلى محفظة صديق برقمها (رقم الحساب العام، لا معرّف الجهاز السرّي)
  if (p === '/v1/eco/lookup' && m === 'GET') {
    const id = Math.floor(+new URL(req.url).searchParams.get('id'));
    if ((await one(env, 'SELECT COUNT(*) n FROM fail WHERE k = ? AND ts > ?', 'ecol:' + u.id, now - 3600000)).n >= 30) return J({ error: 'محاولات كثيرة' }, 429);
    await q(env, 'INSERT INTO fail (k, ts) VALUES (?,?)', 'ecol:' + u.id, now).run();
    const t = id > 0 && id !== u.id ? await one(env, 'SELECT id, name, banned FROM users WHERE id = ?', id) : null;
    return t && !t.banned ? J({ id: t.id, name: t.name }) : J({ error: 'لا توجد محفظة بهذا الرقم' }, 404);
  }
  if (p === '/v1/eco/transfer' && m === 'POST') {
    const b = await body(req, 400), to = Math.floor(+(b && b.to)), amt = Math.round(+(b && b.amount) * 100);
    if (!(to > 0) || to === u.id || !(amt >= 10 && amt <= 100000)) return J({ error: 'رقم محفظة أو مبلغ غير صالح (من 0.10$)' }, 400);
    const target = await one(env, 'SELECT id, name, banned FROM users WHERE id = ?', to); if (!target || target.banned) return J({ error: 'لا توجد محفظة بهذا الرقم' }, 404);
    if ((await one(env, "SELECT COUNT(*) n FROM eco_led WHERE uid = ? AND kind = 'xfer_out' AND ts > ?", u.id, now - 60000)).n >= 10) return J({ error: 'rate' }, 429);
    const lim = await ecoCfg(env, one), day = await one(env, "SELECT COALESCE(-SUM(bal), 0) s, COUNT(DISTINCT meta) n FROM eco_led WHERE uid = ? AND kind = 'xfer_out' AND ts > ?", u.id, now - 86400000);
    // محاولة تجاوز الحد تُرفض وتُسجَّل تنبيهاً (مرة واحدة كل 10 دقائق لكل حساب لئلا يُغرق المحاولاتُ السجلَّ)
    const over = async (msg, st, why) => {
      const who = u.name + ' #' + u.id + ' ← #' + to;
      if (!(await one(env, "SELECT 1 x FROM eco_audit WHERE kind = 'alert' AND who LIKE ? AND ts > ?", u.name + ' #' + u.id + ' ←%', now - 600000))) { await q(env, 'INSERT INTO eco_audit (ts, kind, who, detail) VALUES (?,?,?,?)', now, 'alert', who, 'محاولة تجاوز ' + why + ' (رُفضت) — ' + dollars(amt) + '$').run(); c.push({ owner: true }, { title: '⚠️ تنبيه أمني', body: u.name + ' حاول تجاوز ' + why + ' — ' + dollars(amt) + '$', data: { tag: 'alert' } }); }
      return J({ error: msg }, st);
    };
    if (amt > Math.round(lim.xferMax * 100)) return over('الحد الأقصى للتحويل الواحد ' + lim.xferMax + '$', 400, 'حد العملية الواحدة');
    if (day.s + amt > Math.round(lim.xferDaily * 100)) return over('تجاوزت الحد اليومي للتحويل (' + lim.xferDaily + '$). المتبقي لك اليوم ' + Math.max(0, dollars(Math.round(lim.xferDaily * 100) - day.s)) + '$', 429, 'الحد اليومي');
    const ref = 'x-' + rndRef(), ok = await post({ ref, ops: [{ uid: u.id, kind: 'xfer_out', bal: -amt, meta: 'تحويل إلى ' + target.name + ' #' + to }, { uid: to, kind: 'xfer_in', bal: amt, meta: 'تحويل من ' + u.name + ' #' + u.id }] });
    if (!ok) return J({ error: 'الرصيد غير كافٍ' }, 402);
    // كشف النشاط غير المعتاد: يُسجَّل تنبيه للمالك دون منع العملية المشروعة
    const rcv = await one(env, "SELECT COUNT(DISTINCT meta) n FROM eco_led WHERE uid = ? AND kind = 'xfer_in' AND ts > ?", to, now - 86400000), flags = [];
    if (day.n + 1 >= 8) flags.push('المرسل حوّل إلى ' + (day.n + 1) + ' محافظ مختلفة خلال 24 ساعة');
    if (rcv.n >= 5) flags.push('المستلم وصله تحويل من ' + rcv.n + ' محافظ مختلفة خلال 24 ساعة');
    if (amt >= Math.round(lim.xferDaily * 50)) flags.push('تحويل كبير (' + dollars(amt) + '$ ≥ نصف الحد اليومي)');
    if (flags.length) { await q(env, 'INSERT INTO eco_audit (ts, kind, who, detail) VALUES (?,?,?,?)', now, 'alert', u.name + ' #' + u.id + ' ← ' + target.name + ' #' + to, flags.join('؛ ') + ' — ' + dollars(amt) + '$').run(); c.push({ owner: true }, { title: '⚠️ نشاط غير معتاد', body: flags[0] + ' — ' + dollars(amt) + '$', data: { tag: 'alert' } }); }
    c.push({ uid: to }, { title: '💸 وصلتك نقاط', body: dollars(amt) + '$ من ' + u.name, data: { tag: 'xfer' } });
    return J({ ok: true, to: target.name, amount: dollars(amt), bal: dollars((await wal(u.id)).bal) });
  }
  if (p === '/v1/eco/gift' && m === 'POST') {
    const b = await body(req, 500); const to = Math.floor(+(b && b.to)), g = b && cfg.gifts.find((x) => x.id === b.gift);
    if (!g || !(to > 0) || to === u.id) return J({ error: 'هدية أو مستلم غير صالح' }, 400);
    const target = await one(env, 'SELECT id, name, banned FROM users WHERE id = ?', to); if (!target || target.banned) return J({ error: 'المستلم غير موجود' }, 404);
    if ((await one(env, 'SELECT COUNT(*) n FROM eco_led WHERE uid = ? AND kind IN (\'gift_out\',\'gift_free\') AND ts > ?', u.id, now - 60000)).n >= 20) return J({ error: 'rate' }, 429);
    const ref = 'g-' + rndRef(), price = cents(g.price), plat = Math.round(price * cfg.commissionPct / 100), cr = price - plat, name = g.icon + ' ' + g.name;
    if (b.free) {
      const ok = await post({ ref, pre: [q(env, 'UPDATE eco_inv SET n = n - 1 WHERE uid = ? AND gid = ? AND n > 0', u.id, g.id)], guard: { sql: '(SELECT changes()) = 1', args: [] }, ops: [{ uid: u.id, kind: 'gift_free', meta: name + ' → ' + target.name }, { uid: to, kind: 'gift_in_free', earn: cr, meta: name + ' من ' + u.name }, { uid: PLATFORM, kind: 'gift_fee_free', earn: -cr, meta: 'تمويل هدية مجانية ' + g.id }] });
      return ok ? J({ ok: true, gift: g, creatorCut: dollars(cr) }) : J({ error: 'لا تملك هذه الهدية' }, 400);
    }
    const ok = await post({ ref, ops: [{ uid: u.id, kind: 'gift_out', bal: -price, meta: name + ' → ' + target.name }, { uid: to, kind: 'gift_in', earn: cr, meta: name + ' من ' + u.name }, { uid: PLATFORM, kind: 'gift_fee', earn: plat, meta: 'عمولة ' + cfg.commissionPct + '% ' + g.id }] });
    return ok ? J({ ok: true, gift: g, platCut: dollars(plat), creatorCut: dollars(cr), bal: dollars((await wal(u.id)).bal) }) : J({ error: 'الرصيد غير كافٍ' }, 402);
  }
  if (p === '/v1/eco/spend' && m === 'POST') {
    const b = await body(req, 800); if (!b) return J({ error: 'bad' }, 400);
    const kind = b.kind, id = String(b.id || '');
    const cat = kind === 'plan' ? cfg.plans : kind === 'channel' ? cfg.channels : kind === 'addon' ? cfg.addons : kind === 'ad' ? cfg.adPackages : null;
    const item = cat && cat.find((x) => x.id === id); if (!item) return J({ error: 'عنصر غير موجود' }, 400);
    const price = cents(item.price), ref = 's-' + rndRef();
    if (kind !== 'ad' && (await one(env, 'SELECT 1 x FROM eco_own WHERE uid = ? AND kind = ? AND id = ?', u.id, kind, id))) return J({ error: 'مملوك بالفعل' }, 409);
    let ops;
    if (kind === 'addon') { const pct = cfg.addonCommissionPct, plat = Math.round(price * pct / 100), dev = item.dev > 0 ? Math.floor(item.dev) : DEVPOOL; ops = [{ uid: u.id, kind: 'buy_addon', bal: -price, meta: item.name }, { uid: PLATFORM, kind: 'addon_fee', earn: plat, meta: item.name }, { uid: dev, kind: 'addon_dev', earn: price - plat, meta: item.name }]; }
    else if (kind === 'channel' && item.owner > 0) { const plat = Math.round(price * cfg.commissionPct / 100); ops = [{ uid: u.id, kind: 'buy_channel', bal: -price, meta: item.name }, { uid: PLATFORM, kind: 'channel_fee', earn: plat, meta: item.name }, { uid: Math.floor(item.owner), kind: 'channel_in', earn: price - plat, meta: item.name }]; }
    else ops = [{ uid: u.id, kind: 'buy_' + kind, bal: -price, meta: (b.note ? str(b.note, 80) + ' · ' : '') + item.name }, { uid: PLATFORM, kind: 'sale_' + kind, earn: price, meta: item.name }];
    if (kind === 'ad' && (!str(b.business, 80) || !str(b.text, 280))) return J({ error: 'أكمل بيانات الإعلان' }, 400);
    const after = kind === 'ad' ? [{ sql: 'INSERT INTO eco_ads (uid, business, text, region, price, ts) SELECT ?,?,?,?,?,?', args: [u.id, str(b.business, 80), str(b.text, 280), str(b.region, 80) || 'عام', price, now] }] : [{ sql: 'INSERT OR IGNORE INTO eco_own (uid, kind, id, ts) SELECT ?,?,?,?', args: [u.id, kind, id, now] }];
    const ok = await post({ ref, ops, after });
    if (!ok) return J({ error: 'الرصيد غير كافٍ' }, 402);
    return J({ ok: true, item, bal: dollars((await wal(u.id)).bal) });
  }
  if (p === '/v1/eco/reward' && m === 'POST') {
    const b = await body(req, 300), ad = b && cfg.rewardedAds.find((x) => x.id === b.ad); if (!ad) return J({ error: 'إعلان غير موجود' }, 404);
    const day = dayOf(now); if (await one(env, 'SELECT 1 x FROM eco_rw WHERE uid = ? AND ad = ? AND day = ?', u.id, ad.id, day)) return J({ error: 'نلتَ مكافأة هذا الإعلان اليوم' }, 429);
    if ((await one(env, 'SELECT COUNT(*) n FROM eco_rw WHERE uid = ? AND day = ?', u.id, day)).n >= 10) return J({ error: 'بلغتَ حدّ مكافآت اليوم' }, 429);
    if (ad.rewardType === 'gift') {
      try { await batch([q(env, 'INSERT INTO eco_rw (uid, ad, day) VALUES (?,?,?)', u.id, ad.id, day), q(env, 'INSERT OR IGNORE INTO eco_inv (uid, gid, n) VALUES (?,?,0)', u.id, ad.giftId), q(env, 'UPDATE eco_inv SET n = n + 1 WHERE uid = ? AND gid = ?', u.id, ad.giftId)]); } catch (_) { return J({ error: 'نلتَ مكافأة هذا الإعلان اليوم' }, 429); }
      return J({ ok: true, reward: 'gift', gift: ad.giftId });
    }
    const amt = cents(ad.amount); if (amt <= 0) return J({ ok: true, reward: 'none' });
    const ok = await post({ ref: 'rw-' + rndRef(), ops: [{ uid: PLATFORM, kind: 'reward_fund', earn: -amt, meta: ad.title }, { uid: u.id, kind: 'reward', bal: amt, meta: ad.title }], after: [{ sql: 'INSERT INTO eco_rw (uid, ad, day) SELECT ?,?,?', args: [u.id, ad.id, day] }] });
    return ok ? J({ ok: true, reward: 'cash', amount: dollars(amt), bal: dollars((await wal(u.id)).bal) }) : J({ error: 'رصيد المنصة التسويقي لا يكفي لهذه المكافأة حالياً' }, 503);
  }
  if (p === '/v1/eco/payout' && m === 'POST') {
    const b = await body(req, 600); const amt = cents(b && b.amt), method = str(b && b.method, 60), acct = str(b && b.acct, 80);
    if (!(amt >= cents(cfg.minPayout)) || !method || acct.length < 4) return J({ error: 'أقل مبلغ للسحب ' + cfg.minPayout + '$ وأدخل وسيلة وحساب الاستلام' }, 400);
    if ((await one(env, "SELECT COUNT(*) n FROM eco_pay WHERE uid = ? AND st = 'pending'", u.id)).n >= 3) return J({ error: 'لديك 3 طلبات قيد المعالجة' }, 429);
    const ref = 'po-' + rndRef(), ok = await post({ ref, ops: [{ uid: u.id, kind: 'payout_req', earn: -amt, meta: method }], after: [{ sql: 'INSERT INTO eco_pay (uid, amt, method, acct, ts) SELECT ?,?,?,?,?', args: [u.id, amt, method, acct, now] }] });
    if (!ok) return J({ error: 'مستحقاتك أقل من المبلغ المطلوب' }, 402);
    c.push({ owner: true }, { title: '💵 طلب سحب جديد', body: u.name + ' — ' + dollars(amt) + '$ عبر ' + method, data: { tag: 'payout' } });
    return J({ ok: true, earn: dollars((await wal(u.id)).earn) });
  }
  return J({ error: 'not found' }, 404);
}
