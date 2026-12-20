// الإشعارات الفورية لتطبيق أندرويد عبر Firebase Cloud Messaging (HTTP v1).
// السر الوحيد: FCM_SERVICE_ACCOUNT (محتوى ملف حساب الخدمة JSON) يُضاف في Cloudflare ← Settings ← Variables (Secret).
// دونه يعمل كل شيء كما كان ولا يُرسَل أي إشعار. لا يُرسل أي رمز كرت ولا مفتاح داخل الإشعار أبداً.
export const PUSH_TABLES = [
  'CREATE TABLE IF NOT EXISTS push_tok (tok TEXT PRIMARY KEY, did TEXT DEFAULT \'\', uid INTEGER DEFAULT 0, owner INTEGER DEFAULT 0, ts INTEGER)',
  'CREATE INDEX IF NOT EXISTS push_tok_uid ON push_tok (uid)',
  'CREATE INDEX IF NOT EXISTS push_tok_did ON push_tok (did)',
  'CREATE INDEX IF NOT EXISTS push_tok_own ON push_tok (owner)',
];
const TOK = /^[\w:.\-]{20,500}$/, enc = (s) => new TextEncoder().encode(s);
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const der = (pem) => Uint8Array.from(atob(String(pem).replace(/-----[^-]+-----|\s/g, '')), (ch) => ch.charCodeAt(0));
let AT = null;

function account(env) { try { const a = typeof env.FCM_SERVICE_ACCOUNT === 'string' ? JSON.parse(env.FCM_SERVICE_ACCOUNT) : env.FCM_SERVICE_ACCOUNT; return a && a.client_email && a.private_key && a.project_id ? a : null; } catch (_) { return null; } }

async function accessToken(sa) {
  if (AT && AT.k === sa.client_email && AT.exp > Date.now() + 60000) return AT.v;
  const iat = Math.floor(Date.now() / 1000), h = b64u(enc(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))), pl = b64u(enc(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 })));
  const key = await crypto.subtle.importKey('pkcs8', der(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const jwt = h + '.' + pl + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc(h + '.' + pl)));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + jwt });
  const j = await r.json().catch(() => null); if (!j || !j.access_token) throw new Error('fcm-auth');
  AT = { v: j.access_token, exp: Date.now() + (+j.expires_in || 3600) * 1000, k: sa.client_email }; return AT.v;
}

/** يرسل إشعاراً إلى هدف: {owner:true} | {uid} | {did}. أفضل جهد: لا يُلقي خطأ أبداً ويحذف الرموز المنتهية. */
export async function pushTo(env, c, target, msg) {
  try {
    const sa = account(env); if (!sa || !env.DB) return 0;
    const where = target.owner ? ['owner = 1', []] : target.uid > 0 ? ['uid = ?', [target.uid]] : target.did ? ['did = ?', [target.did]] : null; if (!where) return 0;
    const toks = await c.rows(env, 'SELECT tok FROM push_tok WHERE ' + where[0] + ' ORDER BY ts DESC LIMIT 12', ...where[1]); if (!toks.length) return 0;
    const at = await accessToken(sa); let sent = 0;
    for (const { tok } of toks) {
      const data = { url: String((msg.data && msg.data.url) || './') , tag: String((msg.data && msg.data.tag) || '') };
      const r = await fetch('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(sa.project_id) + '/messages:send', { method: 'POST', headers: { authorization: 'Bearer ' + at, 'content-type': 'application/json' },
        body: JSON.stringify({ message: { token: tok, notification: { title: String(msg.title).slice(0, 80), body: String(msg.body || '').slice(0, 160) }, data, android: { priority: 'HIGH', notification: { channel_id: 'alaisai_default', sound: 'default', tag: data.tag || undefined } } } }) });
      if (r.ok) sent++;
      else { const t = await r.text().catch(() => ''); if (r.status === 404 || /UNREGISTERED|NOT_FOUND/.test(t)) await c.q(env, 'DELETE FROM push_tok WHERE tok = ?', tok).run(); }
    }
    return sent;
  } catch (_) { return 0; }
}

export async function pushStatus(env, c) { return { configured: !!account(env), owner: (await c.one(env, 'SELECT COUNT(*) n FROM push_tok WHERE owner = 1')).n, users: (await c.one(env, 'SELECT COUNT(*) n FROM push_tok WHERE owner = 0')).n }; }

/** مسارات تسجيل الجهاز: /v1/push/register (مستخدم أو زائر) · /v1/push/owner (مفتاح المالك) · /v1/push/off */
export async function push(req, env, p, c, h) {
  if (!p.startsWith('/v1/push/')) return null;
  const { J, q, one, body, now } = c;
  if (p === '/v1/push/status' && req.method === 'GET') { // للمالك: هل Firebase مهيّأ وكم جهازاً مسجّلاً
    if (!c.owner(req)) return J({ error: 'unauthorized' }, 401);
    return J(await pushStatus(env, c));
  }
  if (req.method !== 'POST') return J({ error: 'bad' }, 405);
  const b = await body(req, 600); if (!b || !TOK.test(String(b.token))) return J({ error: 'bad' }, 400);
  const tok = String(b.token), did = /^[A-Za-z0-9_-]{16,64}$/.test(String(b.did)) ? String(b.did) : '';
  if (p === '/v1/push/off') { await q(env, 'DELETE FROM push_tok WHERE tok = ?', tok).run(); return J({ ok: true }); }
  if (p === '/v1/push/register') {
    const u = await h.who(req, env, c), old = await one(env, 'SELECT owner FROM push_tok WHERE tok = ?', tok);
    if (!old && (await one(env, 'SELECT COUNT(*) n FROM push_tok WHERE did = ? AND ? <> \'\'', did, did)).n >= 6) return J({ error: 'rate' }, 429);
    await q(env, 'INSERT INTO push_tok (tok, did, uid, owner, ts) VALUES (?,?,?,0,?) ON CONFLICT(tok) DO UPDATE SET did = excluded.did, uid = excluded.uid, ts = excluded.ts', tok, did, u ? u.id : 0, now).run();
    return J({ ok: true });
  }
  if (p === '/v1/push/owner') {
    if (!c.owner(req)) return J({ error: 'unauthorized' }, 401);
    await q(env, 'INSERT INTO push_tok (tok, did, uid, owner, ts) VALUES (?,?,0,1,?) ON CONFLICT(tok) DO UPDATE SET owner = 1, ts = excluded.ts', tok, did, now).run();
    return J({ ok: true });
  }
  return null;
}
