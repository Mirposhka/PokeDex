// Offline-capable Pokedex Service Worker:
// - Pre-caches app shell, core views, and client scripts on install
// - Cache-first for static assets and cross-origin PokeAPI sprites/artwork/cries
// - Network-first with query-agnostic cache fallback for HTML views and /api/* JSON
// ponytail: FIFO Cache keys cap at 240 media / 160 data entries; move to IndexedDB if full 1025 offline dump is needed
const STATIC_CACHE = 'pokedex-static-v2';
const DATA_CACHE = 'pokedex-data-v2';
const MEDIA_CACHE = 'pokedex-media-v2';
const KEEP_CACHES = new Set([STATIC_CACHE, DATA_CACHE, MEDIA_CACHE]);

const SHELL_ASSETS = [
  '/',
  '/team',
  '/battle',
  '/types',
  '/trainer',
  '/css/style.css',
  '/js/gameMath.js',
  '/js/app.js',
  '/js/team.js',
  '/js/battleFx.js',
  '/js/battle.js',
  '/js/type-chart.js',
  '/js/trainer.js',
  '/favicon.svg',
  '/pokeball-logo.svg',
  '/manifest.webmanifest'
];

const MEDIA_HOSTS = new Set(['raw.githubusercontent.com']);

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await Promise.all(keys.slice(0, keys.length - maxEntries).map((k) => cache.delete(k)));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => Promise.allSettled(SHELL_ASSETS.map((u) => cache.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !KEEP_CACHES.has(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }
  const url = new URL(request.url);

  // Cross-origin PokeAPI sprites, official artwork, and cry audio (cache-first)
  if (MEDIA_HOSTS.has(url.hostname)) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) {
          return cached;
        }
        try {
          const res = await fetch(request);
          if (res.ok || res.type === 'opaque') {
            await cache.put(request, res.clone());
            void trimCache(MEDIA_CACHE, 240);
          }
          return res;
        } catch {
          return Response.error();
        }
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) {
    return;
  }

  const isStatic =
    url.pathname.startsWith('/css/') ||
    url.pathname.startsWith('/js/') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.webmanifest');

  if (isStatic) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const fresh = fetch(request)
          .then((res) => {
            if (res.ok) {
              void cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || fresh;
      })
    );
    return;
  }

  // /api/* JSON: network-first, cached in DATA_CACHE, clean 503 JSON fallback offline
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        try {
          const res = await fetch(request);
          if (res.ok) {
            await cache.put(request, res.clone());
            void trimCache(DATA_CACHE, 160);
          }
          return res;
        } catch {
          const cached = await cache.match(request);
          return (
            cached ||
            new Response(
              JSON.stringify({ success: false, error: 'Offline and entry is not cached yet.' }),
              { status: 503, headers: { 'Content-Type': 'application/json' } }
            )
          );
        }
      })
    );
    return;
  }

  // HTML views: network-first; offline ignores ?back= query mismatches on /pokemon/:slug
  event.respondWith(
    caches.open(DATA_CACHE).then(async (cache) => {
      try {
        const res = await fetch(request);
        if (res.ok) {
          await cache.put(request, res.clone());
          void trimCache(DATA_CACHE, 160);
        }
        return res;
      } catch {
        return (
          (await cache.match(request)) ||
          (await cache.match(url.pathname, { ignoreSearch: true })) ||
          (await caches.match(url.pathname, { ignoreSearch: true })) ||
          (await caches.match('/'))
        );
      }
    })
  );
});
