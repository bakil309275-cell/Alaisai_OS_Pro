// تشغيل خادم العيسائي برو على جهازك الشخصي (حاسوب/Raspberry Pi/NAS/خادم منزلي) بلا Cloudflare:
//   OWNER_KEY='مفتاح-طويل-سري' DATA_DIR=./data PORT=8787 node tools/worker/selfhost.mjs
// يتطلب Node 22.5+ . البيانات في DATA_DIR/alaisai.db والملفات الكبيرة في DATA_DIR/files .
// للوصول من الإنترنت دون فتح منافذ: Tailscale Funnel أو Cloudflare Tunnel أو أي وكيل عكسي بـ HTTPS (انظر docs/PERSONAL_SERVER.md).
// مسار الطلب فقط (يبدأ بـ / ولا يبدأ بـ //) كي لا يتغيّر المضيف عبر قيمة req.url
const safeUrl = (u) => { const x = String(u || '/'); return x.startsWith('/') && !x.startsWith('//') ? x : '/'; };
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite'; import W from './worker.js';
const dir = path.resolve(process.env.DATA_DIR || './data'), port = +(process.env.PORT || 8787), host = process.env.HOST || '127.0.0.1';
const ownerKey = process.env.OWNER_KEY || ''; if (ownerKey.length < 16) { console.error('✗ اضبط OWNER_KEY بطول 16 حرفاً على الأقل (متغير بيئة)'); process.exit(1); }
fs.mkdirSync(path.join(dir, 'files'), { recursive: true });
const sql = new DatabaseSync(path.join(dir, 'alaisai.db')); sql.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
const DB = { prepare: (s) => ({ bind: (...a) => ({ run: async () => { sql.prepare(s).run(...a); return {}; }, all: async () => ({ results: sql.prepare(s).all(...a).map((r) => ({ ...r })) }), first: async () => { const r = sql.prepare(s).get(...a); return r ? { ...r } : null; } }), run: async () => { sql.prepare(s).run(); return {}; } }) };
const fp = (k) => path.join(dir, 'files', String(k).replace(/[^\w.-]/g, '_'));
const FILES = {
  put: async (k, b) => { fs.writeFileSync(fp(k), Buffer.from(await new Response(b).arrayBuffer())); },
  head: async (k) => (fs.existsSync(fp(k)) ? { size: fs.statSync(fp(k)).size } : null),
  delete: async (k) => { try { fs.unlinkSync(fp(k)); } catch (_) { /* غير موجود */ } },
  get: async (k, o) => {
    if (!fs.existsSync(fp(k))) return null; const x = fs.readFileSync(fp(k)); let a = 0, e = x.length - 1;
    const rg = o && o.range && o.range.get ? o.range.get('range') : null;
    if (rg) { const t = /bytes=(\d+)-(\d*)/.exec(rg); if (t) { a = +t[1]; e = t[2] ? Math.min(+t[2], x.length - 1) : x.length - 1; } } else if (o && o.range && typeof o.range.offset === 'number') { a = o.range.offset; e = Math.min(x.length - 1, a + o.range.length - 1); } else if (o && o.range && o.range.suffix) a = Math.max(0, x.length - o.range.suffix);
    return { body: x.slice(a, e + 1), range: { offset: a, length: e - a + 1 } };
  },
};
const env = { DB, FILES, OWNER_KEY: ownerKey, KB_URL: process.env.KB_URL };
http.createServer(async (req, res) => {
  try {
    const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
    const r = await W.fetch(new Request('http://localhost' + safeUrl(req.url), { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : body }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { console.error(e); res.writeHead(500, { 'content-type': 'application/json' }); res.end('{"error":"server"}'); }
}).listen(port, host, () => console.log(`✓ خادم العيسائي برو يعمل على http://${host}:${port}  (البيانات: ${dir})`));
if (typeof W.scheduled === 'function') setInterval(() => W.scheduled({}, env, { waitUntil: (p) => p }).catch?.(() => {}), 3600000);
