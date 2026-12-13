// اختبارات الوحدات: node tests/run.mjs
import vm from 'node:vm'; import fs from 'node:fs'; import nodeCrypto from 'node:crypto'; import assert from 'node:assert/strict';
const ctx = { console, TextEncoder, TextDecoder, crypto: nodeCrypto.webcrypto, btoa, atob, Blob, setTimeout, clearTimeout, navigator: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { addEventListener() {}, readyState: 'loading', visibilityState: 'visible' }, matchMedia: () => ({ matches: false }) };
ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
ctx.Viewer = { head: (x) => '<head>' + x + '</head>' }; ctx.OS = { renderDesktop() {} }; ctx.DOMParser = class { parseFromString() { return { head: { querySelectorAll: () => [] }, body: { innerHTML: '' } }; } };
for (const f of ['src/version.js', 'src/ui.js', 'src/tree.js', 'src/security.js', 'src/storage.js', 'src/addons.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f }); // NOSONAR اختبار يشغّل ملفات المشروع نفسها داخل سياق معزول
const { Sec, Store, UI, Addons, Tree } = ctx;
let n = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('✓', name); } catch (e) { console.log('✗', name, '\n ', e.message); process.exitCode = 1; } };

await t('عامل الخدمة يقبل طلب التحديث من نافذة من الأصل نفسه فقط', async () => {
  const handlers = new Map(), pending = [], origin = 'https://app.example';
  let skips = 0;
  const self = { location: { origin }, addEventListener: (type, fn) => handlers.set(type, fn), skipWaiting: async () => { skips++; } };
  vm.runInNewContext(fs.readFileSync('sw.js', 'utf8'), { self }); // NOSONAR اختبار: ملف sw.js من المشروع
  const message = handlers.get('message'), source = { type: 'window' }, waitUntil = (p) => pending.push(p);
  message({ origin: 'https://other.example', source, data: 'SKIP_WAITING', waitUntil });
  message({ origin, source: null, data: 'SKIP_WAITING', waitUntil });
  message({ origin, source, data: 'OTHER', waitUntil });
  assert.equal(skips, 0);
  message({ origin, source, data: 'SKIP_WAITING', waitUntil });
  assert.equal(pending.length, 1);
  await pending[0];
  assert.equal(skips, 1);
});

await t('عامل الخدمة يحذف كاش OTA الأقدم من الحزمة المضمَّنة ويُبقي الأحدث', async () => {
  const mk = async (otaVersion) => {
    const handlers = new Map(), origin = 'https://app.example', store = new Map();
    if (otaVersion) store.set('alaisai-ota', new Map([['release-manifest.json', JSON.stringify({ version: otaVersion })]]));
    const mkCache = (m) => ({ match: async (k) => (m.has(k) ? new Response(m.get(k)) : undefined), add: async () => {}, put: async () => {} });
    const caches = { has: async (n) => store.has(n), open: async (n) => { if (!store.has(n)) store.set(n, new Map()); return mkCache(store.get(n)); }, delete: async (n) => store.delete(n), keys: async () => [...store.keys()] };
    const self = { location: { origin }, addEventListener: (type, fn) => handlers.set(type, fn), skipWaiting: async () => {}, clients: { claim: async () => {} } };
    vm.runInNewContext(fs.readFileSync('sw.js', 'utf8'), { self, caches, Request, URL, location: { origin, hostname: 'app.example' } }); // NOSONAR اختبار: ملف sw.js من المشروع
    let p; handlers.get('activate')({ waitUntil: (x) => { p = x; } }); await p;
    return store.has('alaisai-ota');
  };
  const cur = /const VERSION = '([^']+)'/.exec(fs.readFileSync('sw.js', 'utf8'))[1];
  assert.equal(await mk('0.0.1'), false);
  assert.equal(await mk('2.0.0'), false);
  assert.equal(await mk(cur), true);
  assert.equal(await mk('99.0.0'), true);
  assert.equal(await mk(null), false);
});

await t('عامل الخدمة يعيد الملف المخزّن ويُبقي تحديث الكاش جارياً', async () => {
  const handlers = new Map(), origin = 'https://app.example', writes = [];
  const self = { location: { origin }, addEventListener: (type, fn) => handlers.set(type, fn) };
  const cache = { match: async () => new Response('old'), put: async (_req, res) => writes.push(await res.text()) };
  let finishFetch, response, background;
  const fetch = () => new Promise((resolve) => { finishFetch = resolve; });
  vm.runInNewContext(fs.readFileSync('sw.js', 'utf8'), { self, location: { origin, hostname: 'app.example' }, URL, caches: { open: async () => cache }, fetch }); // NOSONAR اختبار: ملف sw.js من المشروع
  handlers.get('fetch')({
    request: new Request(origin + '/file.js'),
    respondWith: (p) => { response = p; },
    waitUntil: (p) => { background = p; },
  });
  assert.equal(await (await response).text(), 'old');
  finishFetch(new Response('new'));
  await background;
  assert.deepEqual(writes, ['new']);
});

await t('sha256 يطابق Node على عدة مدخلات', () => {
  for (const len of [0, 1, 55, 56, 63, 64, 65, 119, 1000]) {
    const b = nodeCrypto.randomBytes(len);
    assert.equal(Buffer.from(Sec.sha256(b)).toString('hex'), nodeCrypto.createHash('sha256').update(b).digest('hex'), 'len ' + len);
  }
});
await t('تجزئة كلمة المرور والتحقق', async () => {
  const r = await Sec.hash('كلمة-قوية-9'); assert.ok(Sec.isHashRecord(r)); assert.equal(r.algo, 'pbkdf2-sha256');
  assert.ok(await Sec.verify('كلمة-قوية-9', r)); assert.ok(!await Sec.verify('خطأ', r));
  assert.equal(r.iter, 600000, 'عدد الجولات الحالي 600 ألف (OWASP)');
  const legacy = { algo: 'pbkdf2-sha256', iter: 210000, salt: 'ab'.repeat(16), hash: '' }; // سجل قديم بـ210 ألف يبقى قابلاً للتحقق بعدد جولاته المخزَّن
  const { subtle } = globalThis.crypto, km = await subtle.importKey('raw', new TextEncoder().encode('قديمة-77'), 'PBKDF2', false, ['deriveBits']);
  legacy.hash = [...new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(legacy.salt.match(/../g).map((h) => parseInt(h, 16))), iterations: 210000 }, km, 256))].map((b) => b.toString(16).padStart(2, '0')).join('');
  assert.ok(Sec.isHashRecord(legacy) && await Sec.verify('قديمة-77', legacy), 'سجل قديم ما زال يُقبل');
  const r2 = await Sec.hash('كلمة-قوية-9'); assert.notEqual(r.salt, r2.salt); assert.notEqual(r.hash, r2.hash);
});
await t('سياسة كلمة المرور', () => {
  assert.ok(Sec.passwordIssue('1234')); assert.ok(Sec.passwordIssue('aaaaaaaa')); assert.ok(Sec.passwordIssue('password'));
  assert.equal(Sec.passwordIssue('Tr0ub4dor&3'), null);
});
await t('تشفير/فك تشفير النسخة', async () => {
  const env = await Sec.encrypt('{"a":"عربي"}', 'pass-123'); assert.ok(env.encrypted && !env.data.includes('عربي'));
  assert.equal(await Sec.decrypt(env, 'pass-123'), '{"a":"عربي"}');
  await assert.rejects(() => Sec.decrypt(env, 'wrong'));
});
await t('ترحيب بملف نسخة المستخدم القديم (v1)', async () => {
  const raw = JSON.parse(fs.readFileSync('tests/fixtures/legacy-backup-v1.json', 'utf8'));
  const db = await Store.migrate(raw);
  assert.equal(db.version, 2); assert.equal(db.config.pass, undefined);
  assert.ok(Sec.isHashRecord(db.config.passHash)); assert.ok(await Sec.verify('1234', db.config.passHash));
  assert.equal(db.config.mustChange, true, 'كلمة 1234 ضعيفة');
  assert.equal(db.config.visits, 1050);
  assert.equal(JSON.stringify(db.registry.map((a) => [a.id, a.type])), JSON.stringify([['app_1', 'html'], ['app_2', 'url'], ['app_3', 'notes']]));
  assert.equal(db.registry[1].content, 'https://www.bing.com');
  assert.ok(!JSON.stringify(db).includes('"pass"'));
});
await t('رفض ملفات غير صالحة', async () => {
  for (const bad of [null, [], 'x', {}, { registry: [] }, { config: {}, registry: 'x' }, { config: {}, registry: [], version: 99 }])
    await assert.rejects(() => Store.migrate(bad));
});
await t('تعقيم السجلات: معرفات مكررة، أنواع، أحجام', async () => {
  const db = await Store.migrate({ config: {}, registry: [
    { id: 'a', name: 'x'.repeat(500), icon: '😀'.repeat(20), type: 'evil', content: '<b>1</b>', order: 5 },
    { id: 'a', name: 'dup', content: 'z' }, { id: '__proto__', name: 'p' }, 'junk', null, { id: 'bad id!', name: 'q' }] });
  assert.equal(new Set(db.registry.map((a) => a.id)).size, db.registry.length);
  assert.ok(db.registry.every((a) => ['html', 'url', 'notes'].includes(a.type) && a.name.length <= 60 && a.icon.length <= 8));
  assert.equal(db.registry.length, 4);
});
await t('ملاحظة قديمة تُرحَّل', async () => {
  const db = await Store.migrate({ config: {}, registry: [] }, { legacyNote: 'ملاحظتي القديمة' });
  assert.equal(db.notes.length, 1); assert.equal(db.notes[0].body, 'ملاحظتي القديمة');
});
await t('ذهاب وإياب التصدير (v2) بلا فقدان', async () => {
  const d = Store.defaults(); d.config.passHash = await Sec.hash('Str0ng!pass'); d.notes.push({ id: 'n1', title: 't', body: 'b', updated: 5 });
  Store.db = d; const payload = JSON.parse(JSON.stringify(Store.exportPayload()));
  const back = await Store.migrate(payload);
  assert.equal(JSON.stringify(back.notes), JSON.stringify(d.notes)); assert.equal(JSON.stringify(back.registry), JSON.stringify(d.registry)); assert.ok(await Sec.verify('Str0ng!pass', back.config.passHash));
});
await t('UI.esc يهرّب الرموز الخطرة', () => assert.equal(UI.esc(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;'));
await t('حزمة إضافة صالحة وأخرى خبيثة', async () => {
  const good = { format: 'alaisai-addon', version: 1, id: 'demo', files: [{ name: 'manifest.json', content: '{"name":"تجربة","icon":"🧪","version":"1.2.3"}' }, { name: 'main.js', content: '1' }] };
  const r = Addons.validatePackage(good); assert.equal(r.manifest.version, '1.2.3'); assert.equal(r.manifest.name, 'تجربة');
  for (const bad of [null, {}, { ...good, id: '../etc' }, { ...good, version: 2 }, { ...good, files: [] }, { ...good, files: [{ name: '../x.js', content: '' }] },
    { ...good, files: [good.files[0], good.files[0]] }, { ...good, files: [{ name: 'manifest.json', content: 'not json' }] },
    { ...good, files: [{ name: 'a.js', content: 'x' }] }, { ...good, files: [good.files[0], { name: 'big.js', content: 'x'.repeat(600000) }] }])
    assert.throws(() => Addons.validatePackage(bad));
});
await t('أسماء الإضافات بأي لغة ومسارات متداخلة', () => {
  for (const ok of ['إضافتي', 'my addon', 'لعبة-الألغاز v2', 'a'.repeat(60), 'مرحبا_world']) assert.ok(Addons.NAME_RE.test(ok), ok);
  for (const bad of ['', ' x', 'x ', '.hid', 'x.', 'a/b', 'a\\b', 'a:b', 'a?b', '..', '__proto__', 'a'.repeat(61), 'x\u0000y']) assert.ok(!Addons.NAME_RE.test(bad), JSON.stringify(bad));
  for (const ok of ['main.js', 'src/bridge/AisaiAdapter.js', 'بيانات/إعدادات.json', 'a/b/c/d/e/f/g/h.txt', 'src/.gitkeep']) assert.ok(Addons.FILE_RE.test(ok), ok);
  for (const bad of ['', '/x', 'x/', 'a//b', '../x', 'a/../b', 'a/./b', 'a/b/c/d/e/f/g/h/i.txt', 'a\\b', 'a/ b']) assert.ok(!Addons.FILE_RE.test(bad), bad);
  const pkg = { format: 'alaisai-addon', version: 1, id: 'لعبتي', files: [{ name: 'manifest.json', content: '{"name":"لعبتي"}' }, { name: 'src/bridge/AisaiAdapter.js', content: 'x' }] };
  const r = Addons.validatePackage(pkg); assert.equal(r.addon.name, 'لعبتي'); assert.equal(r.addon.files[1].name, 'src/bridge/AisaiAdapter.js');
});
await t('هيكل المجلدات وقائمة المجلد', () => {
  const files = ['manifest.json', 'src/a.js', 'src/bridge/AisaiAdapter.js', 'src/bridge/.gitkeep', 'data/فارغ/.gitkeep'].map((name) => ({ name, content: '' }));
  const root = Addons.listDir(files, ''); assert.deepEqual(JSON.parse(JSON.stringify(root.dirs)), ['data', 'src']); assert.equal(root.files.length, 1);
  const src = Addons.listDir(files, 'src'); assert.deepEqual(JSON.parse(JSON.stringify(src.dirs)), ['bridge']); assert.equal(src.files[0].name, 'src/a.js');
  const br = Addons.listDir(files, 'src/bridge'); assert.equal(br.files.length, 1, '.gitkeep مخفي');
});
await t('بناء مستند الإضافة: دمج script/link بالمسار وAlaisai.file', () => {
  const addon = { name: 'ت', files: [{ name: 'manifest.json', content: '{"name":"ت"}' },
    { name: 'index.html', content: '<link rel="stylesheet" href="css/app.css"><main id="a"></main><script src="./src/bridge/A.js"></script>' },
    { name: 'css/app.css', content: 'body{color:red}' }, { name: 'src/bridge/A.js', content: 'window.__A=1' }, { name: 'main.js', content: 'window.__M=1' }, { name: 'data/x.json', content: '{"k":1}' }] };
  const doc = Addons.buildDoc(addon);
  assert.ok(doc.includes('window.__A=1') && doc.includes('body{color:red}') && doc.includes('window.__M=1'));
  assert.ok(!doc.includes('src="./src/bridge/A.js"') && !doc.includes('href="css/app.css"'));
  assert.equal(doc.split('window.__A=1').length, 2, 'يُدمج مرة واحدة');
  assert.ok(doc.includes('Alaisai.file=') && doc.includes('data/x.json') && !doc.includes('"manifest.json"'));
});
await t('مقارنة الإصدارات', () => { assert.equal(Addons.cmpVer('1.10.0', '1.9.9'), 1); assert.equal(Addons.cmpVer('1.0.0', '1.0.0'), 0); assert.equal(Addons.cmpVer('0.9.0', '1.0.0'), -1); });
await t('اتساق رقم الإصدار (version.js / sw.js / package.json)', () => {
  const sw = fs.readFileSync('sw.js', 'utf8').match(/const VERSION = '([\d.]+)'/)[1], pk = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
  assert.equal(ctx.APP_VERSION, sw); assert.equal(ctx.APP_VERSION, pk); assert.equal(ctx.APP_CHANGELOG[0].v, ctx.APP_VERSION);
});
await t('كل ملفات SW CORE موجودة', () => {
  const core = [...fs.readFileSync('sw.js', 'utf8').match(/const CORE = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']*)'/g)].map((m) => m[1].split('?')[0]).filter(Boolean);
  const missing = core.filter((f) => !fs.existsSync(f)); assert.equal(missing.length, 0, missing.join(','));
});
await t('كل سكربتات index.html موجودة ومسجّلة في SW', () => {
  const html = fs.readFileSync('index.html', 'utf8'), sw = fs.readFileSync('sw.js', 'utf8');
  for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) { assert.ok(fs.existsSync(m[1]), m[1]); assert.ok(sw.includes(`'./${m[1]}'`), 'غير مخزّن في SW: ' + m[1]); }
});
await t('ملف ثنائي: ذهاب وإياب بلا فقد، والنص بـ BOM يبقى حرفياً', () => {
  const png = nodeCrypto.randomBytes(5000), rec = Addons.fromBytes('img/a.png', new Uint8Array(png));
  assert.equal(rec.bin, true); assert.ok(Addons.B64_RE.test(rec.content) && rec.content.length % 4 === 0);
  assert.deepEqual(Buffer.from(Addons.toBytes(rec)), png); assert.equal(Addons.rawSize(rec), 5000);
  const bom = Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from('مرحبا\r\nx')]), t1 = Addons.fromBytes('a.txt', new Uint8Array(bom));
  assert.ok(!t1.bin); assert.deepEqual(Buffer.from(Addons.toBytes(t1)), bom);
  const bad = Addons.fromBytes('data.json', new Uint8Array([0xff, 0xfe, 0x00, 0x41])); assert.equal(bad.bin, true);
  assert.equal(Addons.fromBytes('x.svg', new Uint8Array(Buffer.from('<svg/>'))).bin, undefined);
  assert.equal(Addons.fromBytes('big.txt', new Uint8Array(Buffer.alloc(600000, 97))).bin, true); // نص أكبر من الحد يُحفظ ثنائياً بدل أن يُرفض
  assert.ok(Addons.dataUrl(rec).startsWith('data:image/png;base64,'));
});
await t('حزمة إضافة بملف ثنائي: تُقبل وتُرفض التالفة', () => {
  const png = Buffer.from('iVBORw0KGgo=', 'base64').toString('base64');
  const pkg = { format: 'alaisai-addon', version: 1, id: 'صور', files: [{ name: 'manifest.json', content: '{"name":"s","version":"1.0.0"}' }, { name: 'img/a.png', content: png, bin: true }] };
  const r = Addons.validatePackage(pkg); assert.equal(r.addon.files[1].bin, true);
  assert.equal(Addons.toPackage(r.addon).files[1].bin, true);
  const bad = JSON.parse(JSON.stringify(pkg)); bad.files[1].content = 'ليس base64!'; assert.throws(() => Addons.validatePackage(bad));
});
await t('التخزين يحفظ الثنائي ويُسقط التالف', async () => {
  const d = await Store.migrate({ config: {}, registry: [], explorer: { addons: [{ name: 'p', files: [{ name: 'manifest.json', content: '{}' }, { name: 'a.png', content: 'iVBORw0KGgo=', bin: true }, { name: 'b.png', content: 'bad!!', bin: true }] }] } });
  assert.deepEqual(d.explorer.addons[0].files.map((f) => f.name), ['manifest.json', 'a.png']); assert.equal(d.explorer.addons[0].files[1].bin, true);
});
await t('الشجرة الهرمية: تنظيف حتى 5 مستويات وتسمية المسار', () => {
  const deep = (k) => (k ? [{ id: 'n' + k, name: 'م' + k, c: deep(k - 1) }] : []);
  const tr = Tree.clean(deep(7));
  assert.equal(Tree.flat(tr).length, 5); assert.equal(Tree.label(tr, 'n3'), 'م7 › م6 › م5 › م4 › م3');
});
await t('مولّد QR: أبعاد صحيحة ونمط الزوايا لكل إصدار', () => {
  const c2 = { window: {}, TextEncoder }; vm.createContext(c2); vm.runInContext(fs.readFileSync('src/qr.js', 'utf8'), c2); const QR = c2.window.QR; // NOSONAR اختبار: ملف qr.js من المشروع
  for (const [txt, ver] of [['a', 1], ['x'.repeat(30), 3], ['x'.repeat(60), 4], ['x'.repeat(120), 7], ['x'.repeat(200), 10]]) {
    const m = QR.matrix(txt); assert.equal(m.length, 17 + 4 * ver, txt.length + ''); assert.ok(m[0][0] && m[0][6] && m[6][0] && m[6][6] && !m[1][1] && m[2][2] && m[m.length - 1][0] && !m[m.length - 8][0], 'finder');
  }
  assert.throws(() => QR.matrix('x'.repeat(300)));
});
await t('التراجع الآمن: علم الإقلاع المتبقّي يحذف كاش OTA ويعيد التحميل، وغيابه لا يمسّ شيئاً', async () => {
  const run = async (store, ui = false) => {
    const deleted = []; let reloads = 0, timers = []; const loads = [], pend = [];
    const c = { console, setTimeout: (f, ms) => { timers.push(ms); pend.push([ms, f]); return 0; }, Promise, Date, String, Request, Response, URL,
      navigator: { onLine: false }, window: { NATIVE_FORCE: true, addEventListener: (ev, f) => { if (ev === 'load') loads.push(f); } }, document: { addEventListener() {}, readyState: 'loading', visibilityState: 'visible', getElementById: (id) => (ui && id === 'theme-toggle' ? {} : null) },
      location: { hostname: 'localhost', protocol: 'https:', origin: 'https://localhost', reload: () => { reloads++; } },
      localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
      caches: { delete: async (n) => { deleted.push(n); return true; }, open: async () => ({ match: async () => null, put: async () => {} }) } };
    vm.createContext(c); vm.runInContext(fs.readFileSync('src/native-update.js', 'utf8'), c, { filename: 'src/native-update.js' }); // NOSONAR اختبار: ملف المشروع نفسه
    await new Promise((r) => setImmediate(r)); return { deleted, reloads, timers, loads, pend };
  };
  // بعد تحديث: ota_ver موجود والعلم غير مرفوع → يُرفع العلم ويُسقَط بعد 10 ثوانٍ
  let st = { ota_ver: '9.9.9' }, r = await run(st);
  assert.equal(st.ota_boot, '1'); assert.deepEqual(r.timers.filter((m) => m === 10000), [10000]); assert.equal(r.reloads, 0); assert.equal(r.deleted.length, 0);
  // دليل سلامة مبكر: بعد load بـ2.5ث والواجهة مرسومة يُسقَط العلم فلا يمحو إغلاقٌ سريع التحديثَ؛ وبلا واجهة يبقى العلم
  const early = async (ui) => { const s2 = { ota_ver: '9.9.9' }, q2 = await run(s2, ui); q2.loads.forEach((f) => { try { f(); } catch (_) { /* معالجات أخرى لا تعنينا */ } }); const t25 = q2.pend.filter(([ms]) => ms === 2500); assert.equal(t25.length, 1); t25[0][1](); return s2; };
  assert.ok(!('ota_boot' in (await early(true))), 'واجهة مرسومة: العلم سقط مبكراً'); assert.equal((await early(false)).ota_boot, '1', 'بلا واجهة: يبقى العلم للتراجع');
  // أُغلق التطبيق قبل مرور 10 ثوانٍ: العلم باقٍ → حذف الكاش وتصفير الحالة وإعادة التحميل
  st = { ota_ver: '9.9.9', ota_boot: '1' }; r = await run(st);
  assert.deepEqual(r.deleted, ['alaisai-ota']); assert.equal(r.reloads, 1); assert.ok(!('ota_ver' in st) && !('ota_boot' in st) && st.ota_fail);
  // لا تحديث ولا علم: لا أثر
  st = {}; r = await run(st); assert.equal(r.deleted.length, 0); assert.equal(r.reloads, 0); assert.ok(!('ota_boot' in st));
});

await t('ملفات اللغة: لا مفاتيح مكررة ولا قيم فارغة (تكرار المفتاح عيب اعتمادية عند Sonar)', async () => {
  for (const f of fs.readdirSync('src/lang').filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync('src/lang/' + f, 'utf8'), seen = new Set(), dup = [];
    for (const m of src.matchAll(/'((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'/g)) { if (seen.has(m[1])) dup.push(m[1]); seen.add(m[1]); assert.ok(m[2].trim(), f + ': ترجمة فارغة لـ ' + m[1]); }
    assert.deepEqual(dup, [], f + ': مفاتيح مكررة');
  }
  const reg = {}; const c2 = { I18n: { register: (code, d) => { reg[code] = d; } } };
  for (const f of fs.readdirSync('src/lang').filter((x) => x.endsWith('.js'))) vm.runInNewContext(fs.readFileSync('src/lang/' + f, 'utf8'), c2); // NOSONAR اختبار: ملفات لغة من المشروع
  assert.ok(Object.keys(reg.en).length > 100);
});

console.log(`\n${n} اختبار ناجح`);
