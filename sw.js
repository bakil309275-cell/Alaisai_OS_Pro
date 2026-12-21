/* Alaisai OS - Service Worker
 * غيّر VERSION عند كل إصدار ليصل التحديث للمستخدمين. */
const VERSION = '2.33.1';
const BUILD = 'dev'; // يستبدله سير العمل برمز الإيداع عند النشر ليصل التحديث للجميع
const CACHE = `alaisai-${VERSION}-${BUILD}`;

// تثبيت APK أحدث فوق قديم: كاش OTA يبقى في بيانات التطبيق ويُخدَم قبل الملفات المضمَّنة الأحدث (فيبدو التطبيق راجعاً للخلف).
// ملف sw.js نفسه لا يُحدَّث عبر OTA، فإصداره هو إصدار الحزمة المضمَّنة: إن كان كاش OTA أقدم منه نحذفه.
const verPart = (v) => String(v || '0').split('.').map((n) => Number.parseInt(n, 10) || 0);
function verLess(a, b) { const x = verPart(a), y = verPart(b); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0; } return false; }
async function dropStaleOta() {
  try {
    if (!(await caches.has('alaisai-ota'))) return;
    const hit = await (await caches.open('alaisai-ota')).match('release-manifest.json');
    if (hit && verLess((await hit.json()).version, VERSION)) await caches.delete('alaisai-ota');
  } catch (_) { /* لا شيء: يبقى الكاش كما هو */ }
}
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './favicon.ico',
  './assets/css/app.css',
  './assets/fonts/tajawal-400.woff2',
  './assets/fonts/tajawal-500.woff2',
  './assets/fonts/tajawal-700.woff2',
  './src/theme-boot.js',
  './src/version.js',
  './src/ui.js',
  './src/tree.js',
  './src/security.js',
  './src/storage.js',
  './src/vault.js',
  './src/apps.js',
  './src/addons.js',
  './src/catalog.js',
  './src/repo-addons.js',
  './src/sync.js',
  './src/control.js',
  './src/community.js',
  './src/commerce.js',
  './src/i18n.js',
  './src/lang/en.js',
  './src/vplayer.js',
  './src/chat.js',
  './src/unzip.js',
  './src/ownersearch.js',
  './src/nav.js',
  './src/cloud.js',
  './src/devices.js',
  './src/mirror.js',
  './src/qr.js',
  './src/share.js',
  './src/uploader.js',
  './src/gitflash.js',
  './src/explorer.js',
  './src/admin.js',
  './src/native-update.js',
  './src/native-perms.js',
  './src/main.js',
  './claude/ui.js',
  './claude/ui.js?v=' + VERSION,
  './assets/images/icon-192.png',
  './assets/images/icon-512.png',
  './assets/images/apple-touch-icon.png',
  './privacy.html',
  './terms.html',
  './delete-account.html',
  './catalog/index.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await dropStaleOta();
    const cache = await caches.open(CACHE);
    // إضافة كل ملف على حدة: فشل ملف واحد لا يُفشل التثبيت كله
    await Promise.allSettled(CORE.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await dropStaleOta();
    const keys = await caches.keys();
    // نُبقي ذاكرات المستخدم (OTA، الإشعارات، مقاطع الفيديو المحفوظة) ولا نحذف غيرها
    await Promise.all(keys.filter((k) => k !== CACHE && !['alaisai-ota', 'alaisai-notify', 'alaisai-vid'].includes(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  // نقبل الرسالة من صفحات هذا الأصل فقط
  if (e.origin !== self.location.origin || e.source?.type !== 'window') return;
  if (e.data === 'SKIP_WAITING') e.waitUntil(self.skipWaiting());
});

async function staleWhileRevalidate(event, cacheName) {
  const req = event.request, cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const net = fetch(req).catch(() => null);
  event.waitUntil(net.then((res) => {
    if (res && (res.ok || res.type === 'opaque')) return cache.put(req, res.clone());
  }).catch(() => {}));
  return hit || (await net) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // تطبيق أندرويد المغلَّف (Capacitor على https://localhost): التحديثات المنزَّلة أولاً، وقناة المنصة من الموقع مباشرة
  const NATIVE = location.hostname === 'localhost' && location.protocol === 'https:';
  if (NATIVE && url.origin === location.origin) {
    const REMOTE = 'https://bakil309275-cell.github.io/Alaisai_OS_Pro/';
    event.respondWith((async () => {
      if (/\/(control\/channel\.json|catalog\/index\.json)$/.test(url.pathname)) {
        try { const r = await fetch(REMOTE + url.pathname.replace(/^\//, ''), { cache: 'no-store' }); if (r.ok) { await (await caches.open(CACHE)).put(req, r.clone()); return r; } } catch (_) { /* نسقط للمضمَّن */ }
        return (await caches.match(req)) || fetch(req);
      }
      const o = await caches.open('alaisai-ota'), p = req.mode === 'navigate' ? new Request(new URL('./', location.origin + '/')) : req;
      const hit = await o.match(p, { ignoreSearch: true }); if (hit) return hit;
      return req.mode === 'navigate' ? fetch(req) : staleWhileRevalidate(event, CACHE);
    })());
    return;
  }
  if (url.origin !== location.origin) return; // باقي الطلبات الخارجية (المتصفح المدمج...) لا نتدخل فيها

  // التنقل: الشبكة أولاً ثم الكاش (لتصل التحديثات)، ومنه صفحة index دون اتصال
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        // لا نحفظ تحت ./index.html إلا صفحة التطبيق نفسها وبحالة سليمة؛ وإلا صارت privacy.html أو صفحة خطأ هي «التطبيق» دون اتصال
        const shell = shell0(url);
        if (res.ok && res.type === 'basic' && shell) { const c = await caches.open(CACHE); event.waitUntil(c.put('./index.html', res.clone()).catch(() => {})); }
        if (!res.ok && shell) { const hit = await caches.match('./index.html'); if (hit) return hit; }
        return res;
      } catch (_) { return (await caches.match(shell0(url) ? './index.html' : req, { ignoreSearch: true })) || (await caches.match('./index.html')) || Response.error(); }
    })());
    return;
  }
  // فهرس المتجر: الشبكة أولاً كي يختفي المحذوف فوراً، وبالكاش عند انقطاع الاتصال
  if (url.pathname.endsWith('/catalog/index.json') || url.pathname.endsWith('/control/channel.json') || url.pathname.endsWith('/release-manifest.json')) {
    event.respondWith((async () => {
      try { const res = await fetch(req, { cache: 'no-store' }); if (res.ok) { await (await caches.open(CACHE)).put(req, res.clone()); return res; } return (await caches.match(req)) || res; }
      catch (_) { return (await caches.match(req)) || Response.error(); }
    })());
    return;
  }
  event.respondWith(staleWhileRevalidate(event, CACHE));
});

const shell0 = (u) => /\/(index\.html)?$/.test(u.pathname); // هل هذا المسار صفحة التطبيق نفسها؟

// ---------- تنبيهات الإعلانات (بلا خادم): مزامنة دورية في الخلفية على أندرويد للتطبيق المثبّت ----------
async function checkChannel() {
  try {
    const r = await fetch('./control/channel.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
    const ch = await r.json(); if (!ch || ch.format !== 'alaisai-channel' || !Array.isArray(ch.items)) return;
    const store = await caches.open('alaisai-notify'), hit = await store.match('last'), now = Date.now();
    const last = hit ? Number(await hit.text()) || 0 : 0;
    const fresh = ch.items.filter((i) => i.aud === 'all' && i.title && !i.arch && (!i.expires || i.expires > now) && (i.created || 0) > last).sort((a, b) => b.created - a.created);
    if (hit) for (const i of fresh.slice(0, 3)) await self.registration.showNotification(String(i.title).slice(0, 80), { body: String(i.body || '').slice(0, 140), tag: 'ch-' + i.id, lang: 'ar', dir: 'rtl', icon: './assets/images/icon-192.png', data: { url: './?news=1' } });
    await store.put('last', new Response(String(Math.max(last, now))));
  } catch (_) { /* لا شيء */ }
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'alaisai-channel') e.waitUntil(checkChannel()); });
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { await c.focus(); try { c.postMessage({ alaisai: 'news' }); } catch (_) { /* لا شيء */ } return; } }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
