// Does everybody keep what they have? An older build with full bags, the update to this one, the network cut, a copy into another browser,
// and somebody's account next to a guest. Nothing in here ever reaches a real account: whatever is not this machine is refused, and counted.
//   npm run build:pages && node tools/qa/saves.mjs <folder with an older build> [folder with this one: dist]
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = createRequire('/usr/lib/node_modules/')('playwright');
}
const [, , OLD, NEW = 'dist'] = process.argv;
if (!OLD || !existsSync(join(OLD, 'index.html')) || !existsSync(join(NEW, 'index.html'))) {
  console.error('node tools/qa/saves.mjs <folder with an older build> [folder with this one]');
  process.exit(2);
}
let dir = OLD,
  plugged = true;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
};
const srv = createServer((q, r) => {
  if (!plugged) return q.socket.destroy();
  const at = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/play\//, ''),
    f = join(dir, at || 'index.html');
  if (at.startsWith('/') || at.includes('..') || !existsSync(f) || !statSync(f).isFile()) {
    r.writeHead(404);
    return r.end();
  }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  r.end(readFileSync(f));
});
await new Promise(k => srv.listen(0, '127.0.0.1', k));
const url = `http://127.0.0.1:${srv.address().port}/play/`;
const ok = (yes, what, more = '') => {
  console.log(`${yes ? 'ok    ' : 'WRONG '}${what}${!yes && more ? ': ' + more : ''}`);
  if (!yes) process.exitCode = 1;
};
const olds = ['barbarian', 'sorcerer'].map(n =>
  JSON.parse(readFileSync(new URL(`../../tests/old/${n}.json`, import.meta.url))),
);
const heroes = olds.map(o => JSON.parse(Buffer.from(o.pack.slice(9), 'base64').toString('utf8')));

const b = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
let strangers = 0;
const context = async () => {
  const c = await b.newContext({ viewport: { width: 1000, height: 640 } });
  await c.route(
    u => u.hostname !== '127.0.0.1',
    r => {
      strangers++;
      return r.abort();
    },
  );
  return c;
};
const open = async c => {
  const p = await c.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  await p.goto(url);
  await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 60000 });
  await p.evaluate(() => {
    window.velnias.stage.e.render = () => {};
  }); // nobody looks at it, and a slow machine has better things to do
  return p;
};
/** In at the title, by the button a player would press. */
const go = async (p, name, whose) => {
  await (whose ? p.getByRole('article', { name: whose }) : p).getByRole('button', { name }).first().click();
  await p.waitForFunction(
    () => window.velnias.g && !window.velnias.leaving && !document.querySelector('#veil.on'),
    null,
    { timeout: 60000 },
  );
};
/** What somebody has, without what looking at it changes. */
const has = p =>
  p.evaluate(() => {
    const g = window.velnias.g,
      c = g.ch,
      item = i => {
        if (!i) return null;
        const { fresh, ...o } = i;
        return o;
      };
    const sort = l => [...l].sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
    return {
      who: [c.id, c.name, c.cls, c.lvl, c.xp, c.gold, c.red, c.blue, c.ap, c.sp],
      attr: c.attr,
      skills: c.skills,
      binds: c.binds,
      gear: Object.fromEntries(
        Object.entries(c.gear)
          .filter(([, i]) => i)
          .map(([k, i]) => [k, item(i)])
          .sort(),
      ),
      inv: sort(c.inv.map(q => [q.x, q.y, item(q.it)])),
      stash: sort(g.store.stash.map(q => [q.x, q.y, item(q.it)])),
      kept: g.store.gold,
      quests: Object.fromEntries(
        Object.entries(c.quests)
          .map(([k, q]) => [k, q.s])
          .sort(),
      ),
      wps: c.wps,
      litanies: c.litanies,
      found: c.found,
    };
  });
const same = (a, z) =>
  Object.keys(a)
    .filter(k => JSON.stringify(a[k]) !== JSON.stringify(z[k]))
    .map(k => `${k} ${JSON.stringify(a[k]).slice(0, 160)} / ${JSON.stringify(z[k]).slice(0, 160)}`)
    .join('; ');
const things = s =>
  `${s.inv.length} in the bag, ${Object.keys(s.gear).length} worn, ${s.stash.length} in the coffin, ${s.who[5]} gold`;
const leave = p =>
  p.evaluate(() => {
    window.velnias.g.save();
  });

try {
  // ------------------------------------------------ the older build, with a full life in it
  const c = await context();
  let p = await open(c);
  await p.evaluate(
    ([l, store]) => {
      for (const h of l) localStorage.setItem('sungrave:char:' + h.id, JSON.stringify(h));
      localStorage.setItem('sungrave:chars', JSON.stringify(l.map(h => h.id)));
      localStorage.setItem('sungrave:last', l[1].id);
      localStorage.setItem('sungrave:store', JSON.stringify(store));
      localStorage.setItem(
        'sungrave:settings',
        JSON.stringify({ quality: 'low', gather: 'good', labels: 'key', music: 0.25, seen: ['walk'] }),
      );
    },
    [heroes, olds[1].store],
  );
  await p.close();
  p = await open(c);
  await p.evaluate(() =>
    navigator.serviceWorker.ready.then(
      () =>
        new Promise(k => {
          const t = setInterval(() => navigator.serviceWorker.controller && (clearInterval(t), k()), 50);
        }),
    ),
  );
  await go(p, /^Continue|Old sorcerer/);
  // three things into the coffin, by the older game's own hand
  await p.evaluate(() => {
    const g = window.velnias.g;
    for (const q of g.ch.inv.slice(0, 3)) g.toStash(q.it);
    g.store.gold = 120;
  });
  const before = await has(p);
  await leave(p);
  ok(before.inv.length > 4 && before.stash.length > 1, `the older build plays ${before.who[1]}: ${things(before)}`);
  await p.close();

  // ------------------------------------------------ the update, by its own button
  dir = NEW;
  p = await open(c);
  await p.waitForFunction(() => navigator.serviceWorker.getRegistration().then(r => !!r?.waiting), null, {
    timeout: 45000,
  });
  await p.evaluate(() => window.velnias.title.show());
  const newer = p.getByRole('button', { name: 'Newer version ready' });
  await newer.waitFor({ timeout: 8000 });
  await Promise.all([p.waitForEvent('load'), newer.evaluate(e => e.click())]);
  await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 60000 });
  await go(p, /^Continue/);
  const after = await has(p);
  ok(!same(before, after), `after the update everything is where it was: ${things(after)}`, same(before, after));
  const set = await p.evaluate(() => {
    const s = window.velnias.set;
    return [s.gather, s.labels, s.music, s.aim, s.cast, s.quality];
  });
  ok(
    JSON.stringify(set) === JSON.stringify(['good', 'key', 0.25, 'free', 'direct', 'low']),
    'and what had been chosen in Options is still chosen',
    JSON.stringify(set),
  );
  ok(!(await p.locator('#gather:visible').count()), 'nobody who has chosen what to pick up is asked again');
  // move something, put something away, and write it down
  await p.evaluate(() => {
    const g = window.velnias.g;
    g.toStash(g.ch.inv[0].it);
    g.save();
  });
  const moved = await has(p);
  ok(
    moved.inv.length === after.inv.length - 1 && moved.stash.length === after.stash.length + 1,
    'something from the old bag goes into the old coffin',
  );
  await p.close();

  // ------------------------------------------------ the network is gone
  p = await open(c);
  await p.evaluate(
    () =>
      new Promise(k => {
        navigator.serviceWorker.addEventListener('message', e => e.data?.stocked && k());
        navigator.serviceWorker.controller.postMessage({ stock: 'large' });
      }),
  );
  await p.close();
  plugged = false;
  p = await open(c);
  await go(p, /^Continue/);
  const cut = await has(p);
  ok(!same(moved, cut), 'with the network cut it opens, and the hero is the same', same(moved, cut));
  await p.evaluate(() => {
    const g = window.velnias.g;
    g.ch.gold += 11;
    g.enter('moor', 'entry');
    g.save();
  });
  ok(
    (await p.evaluate(() => window.velnias.g.zone?.id ?? window.velnias.g.w.zone?.id ?? window.velnias.g.ch.zone)) ===
      'moor',
    'another place can be entered without it',
  );
  await p.close();
  p = await open(c);
  await go(p, /^Continue/);
  ok((await has(p)).who[5] === cut.who[5] + 11, 'and what was done without it is kept');
  await p.close();
  plugged = true;

  // ------------------------------------------------ copied out, and into another browser
  p = await open(c);
  await p.evaluate(() => {
    let t = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: s => ((t = s), Promise.resolve()) },
    });
    window.copied = () => t;
  });
  await p.getByRole('button', { name: /^Your heroes/ }).click();
  await p
    .getByRole('article', { name: 'Old sorcerer' })
    .getByRole('button', { name: /^Copy out/ })
    .click();
  const out = await p.evaluate(() => window.copied());
  ok(out.startsWith('VELNIAS1:'), `Copy out writes ${heroes[1].name} down (${out.length} letters)`);
  await go(p, /^Get up/, 'Old sorcerer');
  const here = await has(p);
  await p.close();
  const d = await context();
  p = await open(d);
  await p.getByRole('button', { name: /^Bring someone in/ }).click();
  await p.getByRole('textbox', { name: 'A character as text' }).fill('VELNIAS1:nonsense');
  await p.getByRole('button', { name: 'Bring them in' }).click();
  ok(await p.evaluate(() => !JSON.parse(localStorage.getItem('sungrave:chars') ?? '[]').length), 'nonsense is refused');
  if (!(await p.getByRole('textbox', { name: 'A character as text' }).count()))
    await p.getByRole('button', { name: /^Bring someone in/ }).click();
  await p.getByRole('textbox', { name: 'A character as text' }).fill(out);
  await p.getByRole('button', { name: 'Bring them in' }).click();
  await go(p, /^Get up/);
  const there = await has(p);
  const { stash: _1, kept: _2, ...hero } = here,
    { stash, kept, ...copy } = there;
  ok(
    !same(hero, copy) && !stash.length,
    `in another browser the same hero climbs out, without the coffin, which is not part of the copy`,
    same(hero, copy),
  );
  await leave(p);
  await p.close();

  // ------------------------------------------------ somebody with an account, next to a guest
  p = await open(d);
  await p.evaluate(h => {
    // as it lies on a device where somebody is signed in: heroes of their own, under a name of their own
    localStorage.setItem('sungrave:u:nobody-real:char:' + h.id, JSON.stringify({ ...h, name: 'Account hero' }));
    localStorage.setItem('sungrave:u:nobody-real:chars', JSON.stringify([h.id]));
    localStorage.setItem('sungrave:u:nobody-real:store', JSON.stringify({ stash: [], gold: 777 }));
  }, heroes[0]);
  await p.close();
  p = await open(d);
  await p.getByRole('button', { name: /^Your heroes/ }).click();
  const names = await p.locator('article.stone').evaluateAll(l => l.map(e => e.getAttribute('aria-label')));
  ok(names.join() === heroes[1].name, 'a guest sees the guest’s heroes and nobody else’s', names.join());
  await go(p, /^Get up/);
  ok((await p.evaluate(() => window.velnias.g.store.gold)) !== 777, 'and has a coffin of their own');
  await p.evaluate(() => {
    window.velnias.g.ch.gold = 3;
    window.velnias.g.save();
  });
  ok(
    await p.evaluate(() => {
      const l = localStorage,
        k = 'sungrave:u:nobody-real:';
      return (
        JSON.parse(l.getItem(k + 'store')).gold === 777 &&
        JSON.parse(l.getItem(k + 'char:' + JSON.parse(l.getItem(k + 'chars'))[0])).name === 'Account hero'
      );
    }),
    'and playing changes nothing of the account’s',
  );
  ok(!p.errors.length, 'nothing broke on the way', p.errors.join(' | '));
  ok(!strangers, 'a guest’s game asked nothing of any other machine', `${strangers} requests`);
} catch (e) {
  ok(false, 'stopped', e.message.slice(0, 700));
} finally {
  await b.close();
  srv.close();
}
