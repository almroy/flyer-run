// Network first, so new flyers and fixes always win. The saved copy is for dead spots inside the store.
const C = 'flyer-run-5';
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'style.css', 'app.js', 'engine.js', 'staples.js', 'config.js', 'sync.js', 'manifest.json', 'icon-180.png', 'data/flyers.json'])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
