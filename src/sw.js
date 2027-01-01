// Keeps the whole game on the device, so that it opens without a network. The build fills in FILES: every file and a digest of it.
// A running page only ever gets files of its own version. A newer version is fetched in the background (changed files only)
// and takes over when the player says so, or the next time the game is opened from nothing.
const FILES = /*FILES*/ {};
const SHELF = 'velnias',
  at = u => new URL(u, self.registration.scope).href,
  key = f => at(f) + '?v=' + FILES[f];
// Pictures and models come in two sizes, and a device only ever needs the one. The small ones lie in a folder s.
const small = f => /^(tex|pack)\/s\//.test(f),
  large = f => /^(tex|pack)\//.test(f) && !small(f) && !BOTH.test(f),
  BOTH = /^tex\/(sprites|env)\./;
// what the game cannot start without, whatever the device
const CORE = Object.keys(FILES).filter(f => !small(f) && !large(f));
/** The size that an older version has kept here already. Before the first visit is over there is none: the page then says it. */
async function size() {
  const old = (await (await caches.open(SHELF)).keys()).map(r =>
    new URL(r.url).href.slice(self.registration.scope.length),
  );
  return old.some(small) ? small : old.some(large) ? large : null;
}
/** The models of one size: without them it does not start. */
const models = is => Object.keys(FILES).filter(f => f.startsWith('pack/') && is?.(f));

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
self.addEventListener('install', e => e.waitUntil(size().then(is => stock([...CORE, ...models(is)]))));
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
  const is = { small, large }[e.data?.stock ?? e.data?.models];
  if (e.data?.models && is) e.waitUntil(stock(models(is)).catch(() => {}));
  if (e.data?.stock && is)
    e.waitUntil(
      stock(Object.keys(FILES).filter(is)).then(
        () => e.source?.postMessage({ stocked: true }),
        () => {},
      ),
    );
});
