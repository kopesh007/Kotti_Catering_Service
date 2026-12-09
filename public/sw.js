// Vite inserts the precache list and its content hash after writing the build.
const RELEASE = '__KOTTI_RELEASE__';
const PRECACHE = /* __KOTTI_PRECACHE__ */ [];
const CACHE_PREFIX = `kotti-catering:${self.registration.scope}:`;
const CACHE_NAME = CACHE_PREFIX + RELEASE;
const indexUrl = new URL('index.html', self.registration.scope).href;
const releaseUrls = new Set(PRECACHE.map((file) => new URL(file, self.registration.scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) =>
    cache.addAll([...releaseUrls].map((url) => new Request(url, { cache: 'reload' }))),
  ));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((oldKey) => caches.delete(oldKey)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  const url = new URL(request.url);
  url.search = '';
  const isNavigation = request.mode === 'navigate';
  if (!isNavigation && !releaseUrls.has(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const response = await cache.match(isNavigation ? indexUrl : url.href);
    return response ?? fetch(request);
  })());
});
