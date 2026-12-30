// Works every control on the screen with a finger, in the running game, sideways and upright, and measures them.
//   node tools/qa/thumbs.mjs <url>          (npm run dev, or a finished build with ?dev)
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
const SIZES = [
  [844, 390, '--sl:47px!important;--sr:47px!important;--sb:21px!important'],
  [390, 844, '--st:47px!important;--sb:34px!important'],
  [667, 375, ''],
  [360, 640, ''],
];
async function run([W, H, safe]) {
  const say = [];
  const ok = (what, yes, more = '') => {
    say.push(`${yes ? 'ok  ' : 'FAIL'} ${W}x${H} ${what} ${more}`);
    if (!yes) bad++;
  };
  const b = await pw.chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  const c = await b.newContext({
    viewport: { width: W, height: H },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  await c.addInitScript(() => (localStorage['sungrave:settings'] ??= JSON.stringify({ quality: 'low' })));
  const p = await c.newPage();
  const err = [];
  p.on('pageerror', e => err.push(e.message));
  await p.goto(url);
  await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 60000 });
  await p.addStyleTag({ content: `body.compact{${safe}}` });
  await p.evaluate(async () => {
    const { newChar } = await import('/src/sim/character.ts');
    const ch = newChar('Corvin', 'sorcerer');
    ch.seenTips.push('intro');
    velnias.title.hide();
    velnias.play(ch, true);
  });
  await p.waitForFunction(() => velnias.g && !document.querySelector('#veil.on'), null, { timeout: 40000 });
  await p.evaluate(() => {
    velnias.ui.resize(innerWidth, innerHeight, devicePixelRatio);
    velnias.g.u.invuln = 1e6;
  });
  await p.waitForTimeout(600);
  const at = s =>
    p.evaluate(s => {
      const e = document.querySelector(s);
      if (!e) return null;
      const r = e.getBoundingClientRect(),
        x = r.x + r.width / 2,
        y = r.y + r.height / 2,
        t = document.elementFromPoint(x, y);
      return { x, y, w: r.width, h: r.height, hit: !!t && (e === t || e.contains(t)) };
    }, s);
  // (trying the stick may have walked the hero through a gate: nothing can be touched while it is dark between two places)
  const tap = async s => {
    await p.waitForFunction(() => !velnias.leaving && !document.querySelector('#veil.on'), null, { timeout: 40000 });
    const r = await at(s);
    if (!r?.hit) return ok('reach ' + s, false, JSON.stringify(r));
    await p.touchscreen.tap(r.x, r.y);
    await p.waitForTimeout(350);
  };
  const E = f => p.evaluate(f);
  // sizes
  for (const s of ['#menu button', '#belt .place', '#cluster .padbtn', '.orb .globe']) {
    const m = await p.evaluate(
      s =>
        [...document.querySelectorAll(s)]
          .map(e => e.getBoundingClientRect())
          .filter(r => r.width)
          .map(r => [Math.round(r.width), Math.round(r.height)])
          .sort((a, b) => a[0] * a[1] - b[0] * b[1])[0],
      s,
    );
    ok('size of ' + s, Math.min(...m) >= (Math.min(W, H) < 376 ? 40 : 44), m.join(' by '));
  }
  // the small buttons
  for (const [i, id] of ['char', 'inv', 'skill', 'journal', 'map', 'options'].entries()) {
    await tap(`#menu button:nth-of-type(${i + 1})`);
    ok('opens ' + id, await p.evaluate(id => velnias.ui.isOpen(id), id));
    await E(() => velnias.ui.closeAll());
    await p.waitForTimeout(120);
  }
  await tap('#minibox');
  ok('the round map opens the map', await E(() => velnias.ui.isOpen('map')));
  await E(() => velnias.ui.closeAll());
  // the belt
  await E(() => {
    const u = velnias.g.u;
    u.hp = u.maxHp * 0.3;
    u.mp = u.maxMp * 0.2;
    velnias.g.ch.red = 4;
    velnias.g.ch.blue = 3;
  });
  await tap('#belt [data-press=red]');
  ok('red phial on the belt', await E(() => velnias.g.ch.red === 3));
  ok('its count follows', await E(() => document.querySelector('#belt [data-press=red] .stock').textContent === '3'));
  await tap('#belt [data-press=blue]');
  ok('blue phial on the belt', await E(() => velnias.g.ch.blue === 2));
  await p.waitForTimeout(900);
  await E(() => {
    const u = velnias.g.u;
    u.hp = u.maxHp * 0.3;
    u.mp = u.maxMp * 0.2;
    u.buffs = [];
  });
  await tap('.orb.life .globe');
  ok('the life orb drinks too', await E(() => velnias.g.ch.red === 2));
  await tap('.orb.mana .globe');
  ok('the mana orb drinks too', await E(() => velnias.g.ch.blue === 1));
  // an empty place, and somebody to talk to
  await tap('#cluster [data-slot="3"]');
  ok(
    'an empty place asks for a skill',
    await E(() => velnias.ui.isOpen('skill') || velnias.ui.anyOpen || !!document.querySelector('.chooser')),
  );
  await E(() => velnias.ui.closeAll());
  await p.waitForTimeout(150);
  await E(() => {
    const g = velnias.g,
      y = g.w.units.find(u => /Ysolde/.test(u.name || ''));
    g.u.x = y.x + 1.1;
    g.u.y = y.y + 1.1;
    g.u.data.path = null;
  });
  await p.waitForTimeout(500);
  const use = await at('.usebtn');
  ok('the plaque is there', !!use?.w && use.hit, use ? `${Math.round(use.w)} by ${Math.round(use.h)}` : '');
  await tap('.usebtn');
  await p.waitForTimeout(500);
  ok('it starts the talk', await E(() => !!document.querySelector('#ui.telling, .talkbox')));
  await E(() => {
    velnias.ui.closeAll();
    velnias.ui.talk?.close?.();
  });
  await p.waitForTimeout(300);
  // out on the moor: stick, dodge, skills, dawn, door. The gate is shut behind the hero: pushed upwards for long enough, they walk out of it, and a change of place lets go of the stick, as it should
  await E(() => {
    const g = velnias.g;
    g.enter('churchyard', 'entry');
    g.gate = () => {};
    g.u.invuln = 1e6;
    for (const q of g.w.units) if (q.team === 1) q.stun = 1e6;
    g.ch.ember = 100;
  });
  await p.waitForFunction(() => !document.querySelector('#veil.on'), null, { timeout: 20000 });
  await p.waitForTimeout(700);
  const cdp = await c.newCDPSession(p),
    touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const st = await at('#stick'),
    a = await E(() => [velnias.g.u.x, velnias.g.u.y]);
  let far = 0;
  for (const [dx, dy] of [
    [0, -40],
    [40, 0],
    [-40, 0],
    [0, 40],
  ]) {
    await touch('touchStart', [{ x: st.x, y: st.y, id: 1 }]);
    await touch('touchMove', [{ x: st.x + dx, y: st.y + dy, id: 1 }]);
    await p.waitForTimeout(700);
    if (dy < 0) {
      const r = await E(() => {
        const s = document.querySelector('#stick'),
          k = s.firstElementChild,
          A = s.getBoundingClientRect(),
          B = k.getBoundingClientRect();
        return {
          on: s.classList.contains('on'),
          in: B.top >= A.top - 2 && B.bottom <= A.bottom + 2,
          up: B.top + B.height / 2 < A.top + A.height / 2 - 6,
        };
      });
      ok('the boss follows the thumb and stays in the rim', r.on && r.in && r.up, JSON.stringify(r));
    }
    await touch('touchEnd', []);
    far = Math.max(far, await p.evaluate(a => Math.hypot(velnias.g.u.x - a[0], velnias.g.u.y - a[1]), a));
  }
  ok('the stick walks', far > 0.8, far.toFixed(1));
  ok('and goes back to its place', await E(() => !document.querySelector('#stick').classList.contains('on')));
  const seen = await E(() => {
    window.__p = [];
    const o = velnias.press.bind(velnias);
    velnias.press = k => (window.__p.push(k), o(k));
    return true;
  });
  await tap('#cluster .pd');
  ok('the boot steps aside', seen && (await E(() => window.__p.includes('dodge'))), await E(() => window.__p.join()));
  await tap('#belt [data-press=dawn]');
  ok('the sun is let out', await E(() => velnias.g.w.dawn > 0 || velnias.g.ch.ember < 100));
  const mp = await E(() => {
    velnias.g.u.mp = velnias.g.u.maxMp;
    return velnias.g.u.mp;
  });
  await tap('#cluster [data-slot="1"]');
  await p.waitForTimeout(300);
  ok(
    'a small arch casts',
    await p.evaluate(m => velnias.g.u.mp < m || !!velnias.g.u.act || Object.keys(velnias.g.u.cds).length > 0, mp),
  );
  await tap('#belt [data-press=portal]');
  await p.waitForTimeout(1500);
  ok('the door home opens', await E(() => !!velnias.g.portal || window.__p.includes('portal')));
  ok('no errors', !err.length, err.slice(0, 3).join(' | '));
  await b.close();
  console.log(say.join('\n'));
}
const r = await Promise.allSettled(SIZES.slice(+(process.argv[3] ?? 0), +(process.argv[4] ?? 4)).map(run));
for (const x of r)
  if (x.status === 'rejected') {
    bad++;
    console.log('FAIL', x.reason.message.slice(0, 500));
  }
console.log(bad ? bad + ' failed' : 'all good');
process.exit(bad ? 1 : 0);
