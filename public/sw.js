// Cookmark's offline helper (a "service worker"). The browser runs it between
// the app and the internet. It keeps the app itself and the photos on the
// device, so Cookmark opens at once, even with no signal. Recipes and the week
// plan are kept by src/lib/store.ts instead.

const APP = 'cookmark-app';
const PHOTOS = 'cookmark-photos';
const MAX_PHOTOS = 300;

/** Gets the newest page and the files it needs. True when it replaced an older one. */
async function refreshApp() {
  const res = await fetch('/', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`page answered ${res.status}`);
  const html = await res.clone().text();
  const cache = await caches.open(APP);
  const old = await cache.match('/');
  if (old && (await old.text()) === html) return false;
  const files = [...html.matchAll(/(?:src|href)="(\/[^"/][^"]*\.\w+)"/g)].map((m) => m[1]);
  await cache.addAll(files);
  await cache.put('/', res);
  // Files only the older version used.
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (path.startsWith('/assets/') && !files.includes(path)) await cache.delete(req);
  }
  return !!old;
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(refreshApp());
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function page(event) {
  const saved = await caches.match('/', { cacheName: APP });
  if (!saved) return fetch(event.request);
  // Show the saved page now, and fetch a newer one for next time.
  event.waitUntil(
    refreshApp()
      .then(async (updated) => {
        if (!updated) return;
        for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage('updated');
      })
      .catch(() => {})
  );
  return saved;
}

async function savedFirst(request, cacheName, max) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(request);
  if (saved) return saved;
  const res = await fetch(request);
  if (res.ok) {
    await cache.put(request, res.clone());
    if (max) {
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
    }
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/photos/')) event.respondWith(savedFirst(request, PHOTOS, MAX_PHOTOS));
  else if (url.pathname.startsWith('/api/')) return;
  else if (request.mode === 'navigate') event.respondWith(page(event));
  else event.respondWith(savedFirst(request, APP));
});
