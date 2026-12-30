// A phone, a finger on the stick and another on the great arch: run past somebody, let go, strike. Is it them that is struck? And do wounds close?
//   node tools/qa/aim.mjs <url>          (npm run dev)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = createRequire('/usr/lib/node_modules/')('playwright');
}
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
let bad = 0;
const b = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
async function run(cls) {
  const say = [],
    ok = (what, yes, more = '') => {
      say.push(`${yes ? 'ok  ' : 'FAIL'} ${cls}: ${what} ${more}`);
      if (!yes) bad++;
    };
  const c = await b.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  await c.addInitScript(
    () => (localStorage['sungrave:settings'] ??= JSON.stringify({ quality: 'low', hints: false, seen: ['gather'] })),
  );
  const p = await c.newPage(),
    err = [];
  p.on('pageerror', e => err.push(e.message));
  await p.goto(url);
  await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 60000 });
  // time goes by only when it is told to, and nothing is painted: the same steps every time
  await p.evaluate(async cls => {
    const v = velnias;
    v.stage.e.render = () => {};
    v.stopped = true;
    window.go = s => {
      for (let i = 0; i < s * 60; i++) {
        v.last = 0;
        v.step(1000 / 60);
      }
    };
    const { newChar } = await import('/src/sim/character.ts');
    const ch = newChar('Corvin', cls);
    ch.seenTips.push('intro');
    v.title.hide();
    v.play(ch, true);
  }, cls);
  for (
    let i = 0;
    i < 40 &&
    !(await p.evaluate(() => {
      go(0.5);
      return !!velnias.g && velnias.state === 'play' && !document.querySelector('#veil.on');
    }));
    i++
  )
    await p.waitForTimeout(100);
  const cdp = await c.newCDPSession(p),
    touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const mid = s =>
    p.evaluate(s => {
      const r = document.querySelector(s).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, s);
  // open ground, and somebody who stands still beside it
  const scene = (off, side = 0) =>
    p.evaluate(
      ([off, side]) => {
        const g = velnias.g,
          u = g.u;
        if (g.zone.id !== 'churchyard') {
          g.enter('churchyard', 'entry');
          go(1);
        }
        const w = g.w,
          L = w.level;
        w.units = [u];
        w.zones = [];
        w.projs = [];
        window.G =
          window.G ??
          (() => {
            let best = -1e9,
              at;
            for (let x = 14; x < L.w - 14; x += 2)
              for (let y = 14; y < L.h - 14; y += 2) {
                let n = 0;
                for (let i = -7; i <= 7; i += 0.5)
                  for (let j = -7; j <= 7; j += 0.5) if (L.nav.fits(x + i, y + j, 0.5)) n++;
                if (n > best) {
                  best = n;
                  at = { x, y };
                }
              }
            return at;
          })();
        w.teleport(u, G.x, G.y);
        u.act = null;
        u.hp = u.maxHp;
        u.mp = u.maxMp;
        const m = g.spawnMonster(w, 'gravewoken', G.x + off, G.y + side, {});
        m.data.baseHp = 1e7;
        w.refresh(m);
        m.hp = m.maxHp;
        window.M = m;
        window.H = [];
        if (!window.E) {
          window.E = w.emit.bind(w);
          w.emit = (t, o) => {
            if (t === 'hit' && o?.src === velnias.g.u.id) H.push(o.u);
            return E(t, o);
          };
        }
        const s = w.stepUnit;
        if (!w.held) {
          w.held = true;
          w.stepUnit = function (q, dt) {
            if (q.team === 1) q.stun = q.root = 9;
            return s.call(this, q, dt);
          };
        }
      },
      [off, side],
    );
  const stick = await mid('#stick'),
    arch = await mid('#cluster [data-slot="0"]');
  // down and to the right on the screen is along x on the ground
  const push = async (dx, dy, s) => {
    await touch('touchStart', [{ ...stick, id: 1 }]);
    await touch('touchMove', [{ x: stick.x + dx, y: stick.y + dy, id: 1 }]);
    await p.evaluate(s => go(s), s);
  };
  const strike = async (also = []) => {
    await touch('touchStart', [...also, { ...arch, id: 2 }]);
    const r = await p.evaluate(() => {
      for (let i = 0; i < 30 && !H.length; i++) go(0.1);
      return {
        hit: H.includes(M.id),
        x: +(velnias.g.u.x - G.x).toFixed(1),
        d: +Math.hypot(M.x - velnias.g.u.x, M.y - velnias.g.u.y).toFixed(1),
        plate: velnias.stage.hover?.id === M.id,
      };
    });
    await touch('touchEnd', []);
    await p.evaluate(() => go(0.6));
    return r;
  };
  const far = await p.evaluate(
    () => velnias.g.u.weaponKind === 'bow' || ['staff', 'wand'].includes(velnias.g.u.weaponKind),
  );
  await scene(far ? -3 : -0.6, far ? 0 : 0.8);
  await push(30, 30, 0.45);
  await touch('touchEnd', []);
  const ran = await p.evaluate(() => +(velnias.g.u.x - G.x).toFixed(1));
  let r = await strike();
  ok('ran past, let go, struck whoever was behind', r.hit, `ran ${ran} m, then ${r.d} m off`);
  ok('and the name plate said so', r.plate);
  // still running: a bow shoots back, a blade does not turn round
  await scene(-3.4);
  await push(30, 30, 0.2);
  r = await strike([{ x: stick.x + 30, y: stick.y + 30, id: 1 }]);
  if (far) ok('running away, shoots back', r.hit);
  else ok('running away, is not turned round', !r.hit && r.x > 0, `${r.x} m on`);
  // nobody else about: Life comes back
  const life = await p.evaluate(() => {
    const g = velnias.g,
      u = g.u;
    g.w.units = [u];
    go(6);
    u.hp = u.maxHp * 0.3;
    const red = g.ch.red;
    go(10);
    return {
      got: (100 * u.hp) / u.maxHp - 30,
      red: red - g.ch.red,
      text: document.querySelector('.orb.life').textContent,
    };
  });
  ok(
    'ten quiet seconds close a quarter of the wounds, and cost no phial',
    life.got > 20 && life.got < 32 && life.red === 0,
    `${life.got.toFixed(1)}%`,
  );
  ok('no errors', !err.length, err.slice(0, 2).join(' | '));
  await c.close();
  console.log(say.join('\n'));
}
const r = await Promise.allSettled(['amazon', 'barbarian', 'sorcerer'].map(run));
for (const x of r)
  if (x.status === 'rejected') {
    bad++;
    console.log('FAIL', x.reason.message.slice(0, 500));
  }
await b.close();
console.log(bad ? `${bad} wrong` : 'all well');
process.exit(bad ? 1 : 0);
