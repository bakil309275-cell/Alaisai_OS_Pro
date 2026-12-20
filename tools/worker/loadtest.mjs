// اختبار حمل داخلي للواجهة الخلفية (قاعدة SQLite محلية تحاكي D1، دون شبكة): node --no-warnings tools/worker/loadtest.mjs [طلبات=2000] [تزامن=50]
// يقيس إنتاجية المسارات الأكثر استعمالاً (hello, react, stats) وزمن الاستجابة p50/p95/p99 وأي أخطاء. هو قياس للمنطق لا للشبكة؛ للحمل الحقيقي استعمل أداة خارجية على نطاق الخادم.
let DatabaseSync; try { ({ DatabaseSync } = await import('node:sqlite')); } catch (_) { console.log('تخطّي: node:sqlite غير متاح'); process.exit(0); }
const W = (await import('./worker.js')).default;
const sql = new DatabaseSync(':memory:');
const DB = { prepare: (s) => ({ bind: (...a) => ({ _s: s, _a: a, run: async () => { const r = sql.prepare(s).run(...a); return { meta: { changes: Number(r.changes) } }; }, all: async () => ({ results: sql.prepare(s).all(...a).map((r) => ({ ...r })) }), first: async () => { const r = sql.prepare(s).get(...a); return r ? { ...r } : null; } }), run: async () => { sql.prepare(s).run(); return {}; } }), batch: async (list) => { sql.exec('BEGIN'); try { const out = []; for (const x of list) { const r = sql.prepare(x._s).run(...x._a); out.push({ meta: { changes: Number(r.changes) } }); } sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } } };
const env = { DB, OWNER_KEY: 'k'.repeat(24) };
const N = +process.argv[2] || 2000, C = +process.argv[3] || 50;
const did = (i) => ('load' + String(i).padStart(8, '0') + 'aaaaaaaaaaaaaaaa').slice(0, 24);
const call = (path, method, body) => W.fetch(new Request('https://w.test' + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil() {} });
const kinds = [(i) => call('/v1/hello', 'POST', { did: did(i % 400), ver: '9' }), (i) => call('/v1/react', 'POST', { did: did(i % 400), item: 'a' + (i % 20), kind: 'like', on: i % 3 !== 0 }), () => call('/v1/stats?ids=a1,a2,a3', 'GET')];
await call('/v1/hello', 'POST', { did: did(0), ver: '9' });
const lat = []; let errs = 0, next = 0; const t0 = performance.now();
await Promise.all(Array.from({ length: C }, async () => { for (let i; (i = next++) < N;) { const s = performance.now(); try { const r = await kinds[i % 3](i); if (r.status >= 500) errs++; await r.arrayBuffer(); } catch (_) { errs++; } lat.push(performance.now() - s); } }));
const sec = (performance.now() - t0) / 1000; lat.sort((a, b) => a - b); const p = (q) => lat[Math.min(lat.length - 1, Math.floor(lat.length * q))].toFixed(1);
console.log(`طلبات: ${N} • تزامن: ${C} • ${(N / sec).toFixed(0)} طلب/ث • p50 ${p(0.5)}ms • p95 ${p(0.95)}ms • p99 ${p(0.99)}ms • أخطاء 5xx: ${errs}`);
process.exit(errs ? 1 : 0);
