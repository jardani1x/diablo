// Do the dead fall in the game itself, do they stay as they fell, and does everything still work where nothing can fall?
//   node tools/qa/falls.mjs <url of a dev server> [without]
// `without`: the file with the physics never comes. It moves the clock by hand and draws only what it must.
import { start } from '../browser.mjs';
const [, , url = 'http://127.0.0.1:5173/', without] = process.argv;
const ok = (c, s) => {
  console.log((c ? 'ok    ' : 'WRONG ') + s);
  if (!c) process.exitCode = 1;
};
const b = await start(),
  p = await (await b.newContext({ viewport: { width: 480, height: 300 }, serviceWorkers: 'block' })).newPage(),
  bad = [];
p.on('pageerror', e => bad.push(e.message));
if (without) await p.route('**/lib/falls.wasm', r => r.abort());
try {
  await p.goto(url);
  await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 50000 });
  await p.evaluate(async () => {
    const v = window.velnias,
      { newChar } = await import(new URL('src/sim/character.ts', document.baseURI).href),
      ch = newChar('Corvin', 'barbarian');
    ch.seenTips.push('intro');
    v.stage.adapt = () => {};
    v.stage.setTier('medium');
    v.title.hide();
    v.play(ch, true);
    while (!v.g) await new Promise(r => setTimeout(r, 50));
    v.stopped = true;
    // so many pictures, a thirtieth of a second apart. The rules stand still; none of it is painted
    window.run = n => {
      v.g.step = () => {};
      v.stage.e.render = () => {};
      for (let i = 0; i < n; i++) {
        v.g.paused = false;
        v.stale = true;
        v.last = 0;
        v.step(1000 / 30);
      }
    };
    v.g.enter('moor', 'entry');
    v.stage.setTier('medium');
    v.stage.time = 10;
    run(3);
  });
  if (!without) await p.waitForFunction(() => window.velnias.stage.falls, null, { timeout: 15000 });
  else await p.waitForTimeout(500);
  ok(await p.evaluate(() => window.velnias.stage.woken), 'the game has asked for the physics');
  const r = await p.evaluate(async () => {
    const v = window.velnias,
      g = v.g,
      w = g.w,
      s = v.stage,
      view = u => s.views.get(u.id),
      bones = u => view(u).mesh.skeleton.bones.flatMap(b => [...b.position.toArray(), ...b.quaternion.toArray()]),
      far = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
    for (const u of w.units) if (u.team === 1) u.x = u.px = -60;
    const made = ['gravewoken', 'wolf', 'mourner', 'flagellant', 'gravewoken', 'wolf', 'kin'].map((d, i) =>
      g.spawnMonster(w, d, g.u.x + Math.cos(i) * 2, g.u.y + Math.sin(i) * 2, { rank: 0 }),
    );
    run(10);
    for (const m of made) {
      w.emit('hit', { u: m.id, x: m.x, y: m.y, d: 5, src: g.u.id, e: 'phys' });
      w.kill(m, g.u, 'phys', m.maxHp * 0.2);
    }
    run(1);
    const begun = made.map(m => !!view(m).fall);
    run(110);
    const o = { falls: !!s.falls, begun, lie: made.map(m => view(m).lies), die: made.map(m => view(m).die) };
    // forgotten and drawn anew
    const was = bones(made[0]);
    for (const x of s.views.values()) x.dispose();
    s.views.clear();
    run(3);
    o.same = far(was, bones(made[0]));
    // the hero goes down and gets up again
    run(5);
    const up = bones(g.u);
    w.kill(g.u, made[0], 'phys', 5);
    run(100);
    o.hero = { lies: view(g.u).lies, moved: far(up, bones(g.u)) };
    g.u.dead = false;
    g.u.hp = g.u.maxHp;
    run(60);
    o.hero.back = far(up, bones(g.u));
    // and things that break
    const pot = w.objs.find(q => q.kind === 'urn');
    if (pot) {
      pot.state = 1;
      w.fx('smash', pot.x, pot.y, { m: pot.model });
      run(2);
      o.heap = s.sherds.heaps.length;
      run(30 * 9);
      o.left = s.sherds.heaps.length;
    }
    return o;
  });
  const limbs = [0, 1, 3, 4, 5]; // the mourner floats and only sinks together; the last is one too many for this picture or not
  if (without) {
    ok(!r.falls && r.begun.every(x => !x), 'nothing falls');
    ok(
      r.die.every(d => d > 1),
      'everybody has lain down the old way',
    );
    ok(!r.hero.lies && r.hero.moved > 0.2, 'so has the hero');
    ok(r.heap === 0, 'an urn is gone in a puff of dust');
  } else {
    ok(r.begun.filter(Boolean).length === 4, 'four begin to fall in the first picture');
    ok(
      limbs.every(i => r.lie[i]),
      'everybody with limbs has come to rest',
    );
    ok(!r.lie[2] && r.die[2] > 1, 'who floats sinks together as before');
    ok(r.same < 1e-4, 'and lies the same when drawn anew');
    ok(r.hero.lies && r.hero.moved > 0.2, 'the hero falls too');
    ok(r.heap === 1 && r.left === 0, 'an urn breaks, and its pieces go into the ground');
  }
  ok(r.hero.back < 0.25, `and the hero stands again as before (${r.hero.back.toFixed(3)})`);
} catch (e) {
  ok(false, e.message.slice(0, 500));
}
ok(!bad.length, 'without an error' + (bad.length ? ': ' + bad.join(' | ') : ''));
await b.close();
