// بيخزّن هيكل الواجهة بس. ردود الـAPI عمرها ما تتخزن:
// عرض بيانات قديمة لأمر شغل أخطر من عدم العرض.
const SHELL = 'esnad-shell-v1';
const FILES = ['./', './index.html', './assets/styles.css', './src/app.js', './src/api.js', './src/config.js', './src/ui.js', './src/screens.js', './assets/fonts.css', './assets/fonts/cairo-400.woff2', './assets/icon-192.png', './assets/logo-full.jpg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
