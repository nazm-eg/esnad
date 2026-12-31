// بيخزّن هيكل الواجهة للعمل بدون نت بس. ردود الـAPI عمرها ما تتخزن:
// عرض بيانات قديمة لأمر شغل أخطر من عدم العرض.
// HTML والـJS والـCSS بيتجابوا شبكة-أولاً، فأي نشر جديد بيوصل فورًا.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const SHELL = `esnad-shell-${VERSION}`;
const FILES = ['./', './index.html', './src/app.js', './src/api.js', './src/config.js', './src/dashboard.js',
  './src/sections.js', './src/admin.js', './src/invoice.js', './src/companies.js',
  './src/workorder.js', './src/notifications.js', './src/visit-report.js',
  './nz-print-kit.js', './nz-print-font.js', './assets/invoice.css',
  './assets/icon-192.png', './assets/logo-mark.png', './assets/logo-lockup.png', './assets/logo-lockup-mobile.png',
  './assets/logo-invoice.png', './assets/logo-eha.png'];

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

/* ------------------------- إشعارات البوش ------------------------- */
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch { data = { title: 'إسناد', body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'إسناد';
  const options = {
    body: data.body || '',
    icon: './assets/icon-192.png',
    badge: './assets/icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    data: { link: data.link || './' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || './';
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) { await c.focus(); if (c.navigate) { try { await c.navigate(link); } catch {} } return; }
    }
    if (clients.openWindow) await clients.openWindow(link);
  })());
});
