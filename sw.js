// بيخزّن هيكل الواجهة بس. ردود الـAPI عمرها ما تتخزن:
// عرض بيانات قديمة لأمر شغل أخطر من عدم العرض.
const SHELL = 'esnad-shell-v4';
const FILES = ['./', './index.html', './src/app.js', './src/api.js', './src/config.js', './src/dashboard.js', './src/sections.js', './src/admin.js', './src/invoice.js', './assets/invoice.css', './assets/icon-192.png', './assets/logo-mark.png', './assets/logo-lockup.png', './assets/logo-lockup-mobile.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
