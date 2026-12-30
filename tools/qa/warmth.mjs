// How often the game draws, on a phone and on a desk, in every situation that lasts: the pictures a second are what makes a phone warm.
//   node tools/qa/warmth.mjs <address of npm run dev> [phone | smoothest | desk]
// The drawing itself is left out, so that a slow test machine keeps the pace of a real one. Leaves with 1 if something is drawn more often than it should be.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = createRequire('/usr/lib/node_modules/')('playwright');
}
const url = process.argv[2] ?? 'http://127.0.0.1:5173/?dev';
let bad = 0;
const b = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
  desk = { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 };
async function run(name, view, battery, want) {
  const c = await b.newContext({ ...view, serviceWorkers: 'block' });
  await c.addInitScript(b => (localStorage['sungrave:settings'] ??= JSON.stringify({ battery: b })), battery);
  const p = await c.newPage(),
    err = [];
  p.on('pageerror', e => err.push(e.message));
  await p.goto(url);
  await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 60000 });
  await p.evaluate(() => {
    const e = velnias.stage.e;
    window.__n = 0;
    e.render = dt => {
      __n++;
      e.time += dt;
      e.updateCamera();
    };
    velnias.stage.ink.render = () => {};
    velnias.stage.fx.alarm.end = () => {};
  });
  const lit = () =>
    p.waitForFunction(
      () => velnias.g && velnias.state === 'play' && !velnias.leaving && !document.querySelector('#veil.on'),
      null,
      { timeout: 40000 },
    );
  const count = async (what, max, min = 0) => {
    await p.waitForTimeout(700);
    const [n0, t0] = await p.evaluate(() => [__n, performance.now()]);
    await p.waitForTimeout(2500);
    const [n1, t1] = await p.evaluate(() => [__n, performance.now()]);
    const r = ((n1 - n0) / (t1 - t0)) * 1000,
      ok = r <= max && r >= min;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'BAD '} ${name}, ${what}: ${r.toFixed(1)} a second`);
  };
  await count('title', want.title);
  await p.evaluate(async () => {
    const { newChar } = await import('/src/sim/character.ts');
    const ch = newChar('Corvin', 'barbarian');
    ch.seenTips.push('intro');
    velnias.title.hide();
    velnias.play(ch, true);
  });
  await lit();
  await count('town', want.play, want.play * 0.8);
  await p.evaluate(() => velnias.ui.open('inv'));
  await count('town, bag open', want.covered);
  // the curtain is not to open before the new place has been drawn, with a page still open over the old one either
  const seen = await p.evaluate(
    () =>
      new Promise(r => {
        const v = velnias,
          veil = document.getElementById('veil');
        let n = -1;
        const real = v.stage.e.render;
        v.stage.e.render = dt => {
          real(dt);
          if (v.stage.w?.zone?.id === 'moor' || (v.stage.w === v.g.w && v.g.zone.id === 'moor')) n++;
        };
        v.travel(() => {
          n = 0;
          v.g.enter('moor', 'entry');
          v.g.u.invuln = 1e6;
        });
        const f = () => {
          if (n >= 0 && !veil.classList.contains('on')) {
            v.stage.e.render = real;
            r(n);
          } else setTimeout(f, 2);
        };
        f();
      }),
  );
  if (seen < 1) bad++;
  console.log(`${seen < 1 ? 'BAD ' : 'ok  '} ${name}, the curtain opens after ${seen} pictures of the new place`);
  await p.evaluate(() => velnias.ui.closeAll());
  await lit();
  await count('moor', want.play, want.play * 0.8);
  await p.evaluate(() => velnias.ui.open('inv'));
  await count('moor, bag open', want.still);
  // what is put on is seen at once, and the page answers as quickly as ever
  const lag = await p.evaluate(
    () =>
      new Promise(r => {
        const n = __n,
          t = performance.now();
        velnias.g.events.push({ t: 'equip' });
        const f = () => (__n > n ? r(performance.now() - t) : requestAnimationFrame(f));
        requestAnimationFrame(f);
      }),
  );
  const quick = lag < 70;
  if (!quick) bad++;
  console.log(
    `${quick ? 'ok  ' : 'BAD '} ${name}, something happens behind the page: drawn after ${lag.toFixed(0)} ms`,
  );
  await p.evaluate(() => velnias.ui.closeAll());
  await count('moor again', want.play, want.play * 0.8);
  const dots = await p.evaluate(() => [velnias.stage.e.gl.domElement.width, velnias.stage.e.post.w]);
  console.log(`     ${name}: ${dots[0]} dots across, ${dots[1]} of them drawn`);
  if (err.length) {
    bad++;
    console.log('BAD ', err.slice(0, 3).join(' | '));
  }
  await c.close();
}
// one after the other: they would slow each other down
const all = {
  phone: () => run('phone', phone, 'auto', { title: 31, play: 31, covered: 17, still: 5 }),
  smoothest: () => run('phone, smoothest', phone, 'smooth', { title: 31, play: 62, covered: 62, still: 11 }),
  desk: () => run('desk', desk, 'auto', { title: 62, play: 62, covered: 62, still: 11 }),
};
for (const [k, go] of Object.entries(all)) if (!process.argv[3] || process.argv[3] === k) await go();
console.log(bad ? `${bad} drawn too often, or too seldom` : 'nothing is drawn for nothing');
await b.close();
process.exit(bad ? 1 : 0);
