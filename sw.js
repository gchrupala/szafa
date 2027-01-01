// Keeps a copy of the whole app so it opens without a connection.
// Online, every file is checked with the server first, so updates arrive on the next launch.
const CACHE = 'szafa', here = new URL('./', self.location).href;
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE), list = await (await fetch('precache.json', { cache: 'no-cache' })).json();
  await c.addAll(list.map(u => new Request(u, { cache: 'no-cache' }))); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(here)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const res = await fetch(r.mode === 'navigate' ? r.url : r, { cache: 'no-cache' }); if (res.ok && !res.redirected) e.waitUntil(c.put(r, res.clone())); return res; }
    catch (err) { const hit = await c.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' && await c.match('./')); if (hit) return hit; throw err; }
  })());
});
