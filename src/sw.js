// Keeps the whole game on the device, so that it opens without a network. The build fills in FILES: every file and a digest of it.
// A running page only ever gets files of its own version. A newer version is fetched in the background (changed files only)
// and takes over when the player says so, or the next time the game is opened from nothing.
const FILES = /*FILES*/ {};
const SHELF = 'velnias',
  at = u => new URL(u, self.registration.scope).href,
  key = f => at(f) + '?v=' + FILES[f];
// what the game cannot start without. The rest comes when it is first needed, or when the page asks for all of it
const CORE = Object.keys(FILES).filter(f => !f.startsWith('tex/') || /^tex\/(sprites|env)\./.test(f));

async function stock(files) {
  const c = await caches.open(SHELF),
    have = new Set((await c.keys()).map(r => r.url)),
    want = files.filter(f => f in FILES && !have.has(key(f)));
  for (let i = 0; i < want.length; i += 4) await Promise.all(want.slice(i, i + 4).map(f => fetchTo(c, f)));
}
async function fetchTo(c, f) {
  let r = await fetch(f === 'index.html' ? self.registration.scope : at(f), { cache: 'no-cache' });
  if (!r.ok) throw new Error(f + ' ' + r.status);
  if (r.redirected)
    r = new Response(await r.blob(), { headers: { 'content-type': r.headers.get('content-type') ?? '' } }); // a page may not be answered with one of these
  await c.put(key(f), r.clone());
  return r;
}
self.addEventListener('install', e => e.waitUntil(stock(CORE)));
self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(SHELF),
        keep = new Set(Object.keys(FILES).map(key));
      for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url),
    base = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return;
  const f = decodeURIComponent(u.pathname.slice(base.pathname.length)) || 'index.html';
  if (!(f in FILES)) return; // not ours
  e.respondWith(
    (async () => {
      const c = await caches.open(SHELF);
      if (f === 'online.json') return fetchTo(c, f).catch(async () => (await c.match(key(f))) ?? Response.error()); // may be changed without a new build
      return (await c.match(key(f))) ?? fetchTo(c, f);
    })(),
  );
});
self.addEventListener('message', e => {
  if (e.data?.go) self.skipWaiting();
  if (e.data?.stock)
    e.waitUntil(
      stock(
        e.data.stock === 'small'
          ? Object.keys(FILES).filter(f => f.startsWith('tex/s/'))
          : Object.keys(FILES).filter(f => f.startsWith('tex/') && !f.startsWith('tex/s/')),
      ).then(
        () => e.source?.postMessage({ stocked: true }),
        () => {},
      ),
    );
});
