// خادم وهمي لواجهة العيسائي كلاود /api/sync: node tests/acloud_mock.mjs [port] — المفتاح الصحيح alc_testkey123456
import http from 'node:http';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,PUT,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type,if-match,if-none-match', 'access-control-max-age': '0' };
const items = new Map();
const send = (res, code, obj, h = {}) => { res.writeHead(code, { ...CORS, 'content-type': 'application/json', ...h }); res.end(obj == null ? '' : JSON.stringify(obj)); };
http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  if (req.headers.authorization !== 'Bearer alc_testkey123456') return send(res, 401, { error: 'unauthorized' });
  const path = decodeURIComponent(req.url.split('?')[0]), ch = []; for await (const c of req) ch.push(c); const body = Buffer.concat(ch);
  if (path === '/api/auth/me') return send(res, 200, { id: 'u1', email: 'a@b.c' });
  if (path === '/api/sync' && req.method === 'GET') { const used = [...items.values()].reduce((a, f) => a + f.body.length, 0); return send(res, 200, { items: [...items].map(([key, f]) => ({ key, size: f.body.length, version: f.v, updatedAt: f.t.toISOString() })), usage: { usedBytes: used, quotaBytes: 104857600, maxItemBytes: 10485760, maxItems: 500 } }); }
  const m = /^\/api\/sync\/([A-Za-z0-9._-]{1,120})$/.exec(path); if (!m) return send(res, 404, { error: 'not_found' });
  const k = m[1];
  if (req.method === 'PUT') { if (body.length > 10485760) return send(res, 413, { error: 'too_large' }); const v = (items.get(k) || { v: 0 }).v + 1; items.set(k, { body, v, t: new Date() }); return send(res, 200, { key: k, version: v, size: body.length }); }
  if (req.method === 'GET') { const f = items.get(k); if (!f) return send(res, 404, { error: 'not_found' }); res.writeHead(200, { ...CORS, 'content-type': 'application/octet-stream', 'x-sync-version': String(f.v), 'x-content-type-options': 'nosniff' }); return res.end(f.body); }
  if (req.method === 'DELETE') { items.delete(k); return send(res, 200, { success: true }); }
  send(res, 405, { error: 'method' });
}).listen(+process.argv[2] || 8791, () => console.log('acloud ready'));
