// Keeps the whole game on the device, so that it opens without a network. The build fills in FILES: every file and a digest of it.
// A running page only ever gets files of its own version. A newer version is fetched in the background (changed files only)
// and takes over when the player says so, or the next time the game is opened from nothing.
const FILES = {"app.webmanifest":"34257d3b24","assets/dist-CxbayDaX.js":"81d69fff17","assets/grenze-gotisch-latin-500-normal-BpogzKXK.woff2":"d417f9c8bd","assets/grenze-gotisch-latin-700-normal-CWOqrlF-.woff2":"09fb5ce19e","assets/im-fell-english-latin-400-italic-DD_ylKHZ.woff2":"8fc678575e","assets/im-fell-english-latin-400-normal-BhowGHCQ.woff2":"248300df16","assets/im-fell-english-sc-latin-400-normal-CW_nhHm4.woff2":"f0f85c4edd","assets/index-DYuy_ZVO.css":"42be616b3b","assets/index-n7W1L4bo.js":"9aa4595f98","assets/licences-CcEkfqaQ.js":"4e7a7b2bcd","assets/make-mgDJbxDd.js":"d65a9750e6","assets/worker-DjWxDrdK.js":"8c7c6e12f7","index.html":"81e42c898e","lib/falls.wasm":"27e5e2759f","online.json":"487bbdc786","pack/figures.json":"e91aa52c34","pack/people.json":"3f72d515d1","pack/s/figures.json":"fd093934a1","pack/s/people.json":"86d43ddb97","pack/s/world.json":"81653f3e65","pack/world.json":"5c1356c5cf","tex/basalt.webp":"3a59e5c071","tex/basalt_n.webp":"55240d70c5","tex/bones.webp":"b56e11ad37","tex/bones_n.webp":"728b5b7842","tex/cobble.webp":"e44cf0aad0","tex/cobble_n.webp":"6d43726318","tex/dirt.webp":"f93f04b914","tex/dirt_n.webp":"5832f7fcea","tex/env.webp":"77afaad4fb","tex/flags.webp":"afde9a0d89","tex/flags_n.webp":"ae9311f8fd","tex/heath.webp":"630ef0f38e","tex/heath_n.webp":"7626124aef","tex/leaves.webp":"c7f1276cc9","tex/leaves_n.webp":"d858a1575f","tex/moss.webp":"848df7238b","tex/moss_n.webp":"0abb676ab9","tex/mud.webp":"6dd0e609b4","tex/mud_n.webp":"6d7ec47c9c","tex/rock.webp":"2f18ac24ac","tex/rock_n.webp":"d80467c18c","tex/s/basalt.webp":"462ed3ab29","tex/s/basalt_n.webp":"ff6d16c627","tex/s/bones.webp":"258311fb1c","tex/s/bones_n.webp":"c61920905f","tex/s/cobble.webp":"40f5df683b","tex/s/cobble_n.webp":"fe6ca3987e","tex/s/dirt.webp":"3cfe6d4360","tex/s/dirt_n.webp":"2efbde0d10","tex/s/flags.webp":"7bdde20ea8","tex/s/flags_n.webp":"e0019708bd","tex/s/heath.webp":"c14f5497a1","tex/s/heath_n.webp":"84db8bc854","tex/s/leaves.webp":"6473e7a198","tex/s/leaves_n.webp":"be7192d95f","tex/s/moss.webp":"bf404eb910","tex/s/moss_n.webp":"c31498ccaf","tex/s/mud.webp":"e45e21ee82","tex/s/mud_n.webp":"53351c6168","tex/s/rock.webp":"d4f7b1e43a","tex/s/rock_n.webp":"371202b262","tex/s/slag.webp":"ae850e7ed6","tex/s/slag_n.webp":"b1ebff4f0a","tex/s/sprigs.webp":"0748d4da52","tex/s/stuff.webp":"d97b033b77","tex/s/stuff_n.webp":"a22123f698","tex/s/tiles.webp":"01d26f9457","tex/s/tiles_n.webp":"6355c69eb9","tex/s/vein.webp":"2e55e63649","tex/s/vein_n.webp":"121d7502c2","tex/s/who/boss_aurel.webp":"fd681be8a1","tex/s/who/boss_aurel_n.webp":"623a0c4efd","tex/s/who/boss_cantor.webp":"6c79fba767","tex/s/who/boss_cantor_n.webp":"f96aef75a8","tex/s/who/boss_marrow.webp":"fe31a38ab7","tex/s/who/boss_marrow_n.webp":"15d2b8263d","tex/s/who/boss_sexton.webp":"bbc4560c2a","tex/s/who/boss_sexton_n.webp":"333eec09e9","tex/s/who/hero_amazon.webp":"7da2011201","tex/s/who/hero_amazon_n.webp":"67bf246c35","tex/s/who/hero_assassin.webp":"4ea090db15","tex/s/who/hero_assassin_n.webp":"ec977c2b92","tex/s/who/hero_barbarian.webp":"1efa35e13e","tex/s/who/hero_barbarian_n.webp":"c95e863d5c","tex/s/who/hero_druid.webp":"fef410fd81","tex/s/who/hero_druid_n.webp":"110a63db85","tex/s/who/hero_paladin.webp":"60e6418264","tex/s/who/hero_paladin_n.webp":"09017f16b1","tex/s/who/hero_sorcerer.webp":"7087ad8c98","tex/s/who/hero_sorcerer_n.webp":"e5724abcc2","tex/s/who/mon_cantor.webp":"81e8adfaca","tex/s/who/mon_cantor_n.webp":"03ff42296c","tex/s/who/mon_chandler.webp":"af20649603","tex/s/who/mon_chandler_n.webp":"92d2540619","tex/s/who/mon_cinderdead.webp":"331a78e056","tex/s/who/mon_cinderdead_n.webp":"ddb9f00700","tex/s/who/mon_delver.webp":"ea6a111809","tex/s/who/mon_delver_n.webp":"af1a93b246","tex/s/who/mon_fenwretch.webp":"c29cf7c577","tex/s/who/mon_fenwretch_n.webp":"0ecd945283","tex/s/who/mon_flagellant.webp":"fe0d9c01e0","tex/s/who/mon_flagellant_n.webp":"aade60baf4","tex/s/who/mon_gilded.webp":"594086640e","tex/s/who/mon_gilded_n.webp":"17cbab62f3","tex/s/who/mon_gravewoken.webp":"22eb22682e","tex/s/who/mon_gravewoken_n.webp":"d81fdd21d1","tex/s/who/mon_kin.webp":"2512e95c0c","tex/s/who/mon_kin_n.webp":"45a4298f8a","tex/s/who/mon_mourner.webp":"f0c28870f4","tex/s/who/mon_mourner_n.webp":"582a2c109c","tex/s/who/mon_sineater.webp":"17cb47affb","tex/s/who/mon_sineater_n.webp":"4c1485edd8","tex/s/who/mon_sunblind.webp":"100b16b822","tex/s/who/mon_sunblind_n.webp":"02df01d617","tex/s/who/mon_tollman.webp":"ed98503838","tex/s/who/mon_tollman_n.webp":"484a0a6e07","tex/s/who/mon_turnip.webp":"39b1a917db","tex/s/who/mon_turnip_n.webp":"91df5517c5","tex/s/who/mon_watchbow.webp":"4c11c76012","tex/s/who/mon_watchbow_n.webp":"85646f29f1","tex/s/who/mon_watchcandle.webp":"295fd3ccdc","tex/s/who/mon_watchcandle_n.webp":"496d10f1c2","tex/s/who/mon_watchpike.webp":"9efc18c3aa","tex/s/who/mon_watchpike_n.webp":"cda92a5a3a","tex/s/who/npc_agnes.webp":"b2e90fd2d6","tex/s/who/npc_agnes_n.webp":"36596d7729","tex/s/who/npc_dunstan.webp":"33f8e23797","tex/s/who/npc_dunstan_n.webp":"ce47830a6c","tex/s/who/npc_maud.webp":"061e31734d","tex/s/who/npc_maud_n.webp":"3a9e739f11","tex/s/who/npc_pell.webp":"5558591f6c","tex/s/who/npc_pell_n.webp":"2224fca1de","tex/s/who/npc_thimblerig.webp":"7bda0a8df5","tex/s/who/npc_thimblerig_n.webp":"09f0e7f9a5","tex/s/who/npc_ysolde.webp":"f28df8e744","tex/s/who/npc_ysolde_n.webp":"dfd9e8be03","tex/slag.webp":"8449075e85","tex/slag_n.webp":"b5ba0cb10e","tex/sprigs.webp":"2857ff7915","tex/sprites.webp":"46fb924d68","tex/stuff.webp":"30f8302b0f","tex/stuff_n.webp":"2c790f10a4","tex/tiles.webp":"f9f7d99149","tex/tiles_n.webp":"861633e91a","tex/vein.webp":"87d9983df0","tex/vein_n.webp":"ba0e661cc4","tex/who/boss_aurel.webp":"16b86f7813","tex/who/boss_aurel_n.webp":"a1852b655f","tex/who/boss_cantor.webp":"59f43fdf23","tex/who/boss_cantor_n.webp":"e9e7238347","tex/who/boss_marrow.webp":"6c289a6589","tex/who/boss_marrow_n.webp":"64a2947112","tex/who/boss_sexton.webp":"9392d02f72","tex/who/boss_sexton_n.webp":"1aa7fcc435","tex/who/hero_amazon.webp":"9efacc6861","tex/who/hero_amazon_n.webp":"03e9c385f7","tex/who/hero_assassin.webp":"2693b8cb31","tex/who/hero_assassin_n.webp":"eb0c9e33ee","tex/who/hero_barbarian.webp":"7abeb154c9","tex/who/hero_barbarian_n.webp":"79a4a58770","tex/who/hero_druid.webp":"cf57ca49d9","tex/who/hero_druid_n.webp":"66745eb0cb","tex/who/hero_paladin.webp":"fc0a306eaa","tex/who/hero_paladin_n.webp":"2ff4a85942","tex/who/hero_sorcerer.webp":"0fe6e6ea55","tex/who/hero_sorcerer_n.webp":"d269fba0b6","tex/who/mon_cantor.webp":"9ee5c1f4ff","tex/who/mon_cantor_n.webp":"918d4025a5","tex/who/mon_chandler.webp":"fbf4c39ea8","tex/who/mon_chandler_n.webp":"27b6398f86","tex/who/mon_cinderdead.webp":"fc564c1b4c","tex/who/mon_cinderdead_n.webp":"99daa95007","tex/who/mon_delver.webp":"d033d26a65","tex/who/mon_delver_n.webp":"96a980bcde","tex/who/mon_fenwretch.webp":"54b23f01d2","tex/who/mon_fenwretch_n.webp":"d08c6032d6","tex/who/mon_flagellant.webp":"eff2e27e46","tex/who/mon_flagellant_n.webp":"b5ba6418e4","tex/who/mon_gilded.webp":"1a1685fd3c","tex/who/mon_gilded_n.webp":"9737a044b7","tex/who/mon_gravewoken.webp":"8e021917eb","tex/who/mon_gravewoken_n.webp":"656758af62","tex/who/mon_kin.webp":"d360fc2d04","tex/who/mon_kin_n.webp":"875d714fba","tex/who/mon_mourner.webp":"464afc8267","tex/who/mon_mourner_n.webp":"4f085b5a6d","tex/who/mon_sineater.webp":"7e7c27b9ec","tex/who/mon_sineater_n.webp":"26156d0e74","tex/who/mon_sunblind.webp":"293847a19b","tex/who/mon_sunblind_n.webp":"c24bbfa7b8","tex/who/mon_tollman.webp":"cae49403b8","tex/who/mon_tollman_n.webp":"b8f09b54bf","tex/who/mon_turnip.webp":"0107aec409","tex/who/mon_turnip_n.webp":"49bfceced0","tex/who/mon_watchbow.webp":"138950dab7","tex/who/mon_watchbow_n.webp":"87ff01208b","tex/who/mon_watchcandle.webp":"b559eeb941","tex/who/mon_watchcandle_n.webp":"d77f490f36","tex/who/mon_watchpike.webp":"7bead8b6c1","tex/who/mon_watchpike_n.webp":"ee5978f644","tex/who/npc_agnes.webp":"8caa0d5237","tex/who/npc_agnes_n.webp":"28c3cced55","tex/who/npc_dunstan.webp":"e50a797ca0","tex/who/npc_dunstan_n.webp":"122b3143ea","tex/who/npc_maud.webp":"7a7cd17d31","tex/who/npc_maud_n.webp":"a269c2fc70","tex/who/npc_pell.webp":"8b9cca3652","tex/who/npc_pell_n.webp":"889487d24a","tex/who/npc_thimblerig.webp":"976b4388a7","tex/who/npc_thimblerig_n.webp":"e64a5ef74e","tex/who/npc_ysolde.webp":"e33c7d9910","tex/who/npc_ysolde_n.webp":"c735dd5ded","ui/app-180.png":"f9e1f4a5ff","ui/app-192.png":"2c876177f8","ui/app-512.png":"f6cdd2eff3","ui/app-mask.png":"c65b0237a1","ui/bell_open.webp":"a31d06b4bc","ui/bell_shut.webp":"20fc1d67e7","ui/bezel.webp":"fdc4049ffd","ui/close.webp":"f17c26ebd2","ui/cluster.webp":"84b5addb2d","ui/coin.webp":"c434f2ca67","ui/cur_hand.png":"4f9cac1b1c","ui/cur_spade.png":"10fa23720e","ui/cur_sword.png":"4128c4de50","ui/cur_talk.png":"015cb0657a","ui/dais.webp":"7e11896e50","ui/faces.webp":"08bb673b3e","ui/frame.webp":"e27a60a0e6","ui/icon.png":"64962016cf","ui/items.webp":"780be59910","ui/key.webp":"8083bc066d","ui/orb_life.webp":"6af7f41872","ui/orb_mana.webp":"62fd5ceb63","ui/plaque.webp":"1929edaca5","ui/rule.webp":"64d743b7bb","ui/seal.webp":"4611eaf14e","ui/seat_life.webp":"e8cc1ee051","ui/seat_mana.webp":"5e94b4aca3","ui/shelf.webp":"7c78403c3d","ui/sill.webp":"696c125c3a","ui/slot.webp":"24cac4bce7","ui/stick.webp":"e410d5fcc4","ui/stick_knob.webp":"cac3aeeb05","ui/title.webp":"dcdc69f75f","ui/vellum.webp":"4d3ad31015"};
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
