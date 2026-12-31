// بيخزّن هيكل الواجهة للعمل بدون نت بس. ردود الـAPI عمرها ما تتخزن:
// عرض بيانات قديمة لأمر شغل أخطر من عدم العرض.
// HTML والـJS والـCSS بيتجابوا شبكة-أولاً، فأي نشر جديد بيوصل فورًا.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const SHELL = `esnad-shell-${VERSION}`;
const FILES = ['./', './index.html', './src/app.js', './src/api.js', './src/config.js', './src/dashboard.js',
  './src/sections.js', './src/admin.js', './src/invoice.js', './src/companies.js',
  './src/workorder.js', './src/notifications.js', './assets/invoice.css',
  './assets/icon-192.png', './assets/logo-mark.png', './assets/logo-lockup.png', './assets/logo-lockup-mobile.png',
  './assets/logo-invoice.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));

const isFresh = (req, url) =>
  req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname) || /\.(js|css|html|webmanifest)$/.test(url.pathname);

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (isFresh(e.request, url)) {
    e.respondWith(
      fetch(e.request, { cache: 'no-store' })
        .then((res) => { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); return res; })
        .catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
    );
  } else {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
  }
});
