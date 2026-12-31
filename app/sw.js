// Network first, so new flyers and fixes always win. The saved copy is for dead spots inside the store.
const C = 'flyer-run-33';
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'style.css', 'app.js', 'engine.js', 'staples.js', 'meats.js', 'config.js', 'sync.js', 'manifest.json', 'icon-180.png', 'logo.png', 'data/flyers.json'].map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C && x !== 'flyer-pics').map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  // Flyer pictures: keep a copy so they still open at the cash with no signal.
  if (['f.wishabi.net', 'images.wishabi.net'].includes(new URL(e.request.url).host)) return e.respondWith(caches.open('flyer-pics').then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') e.waitUntil(c.put(e.request, r.clone())); return r; })));
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: always ask the site, or GitHub's 10-minute browser copy hides a new version.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
