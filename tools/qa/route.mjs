// The first evening, played from the title to the first return, through the page itself.
//   node tools/qa/route.mjs <url> <outdir> [class] [seed]
// Every act is a real mouse move, click, wheel or key press in the browser; nothing calls into the game to make something happen.
// What it knows, it reads off the game: where the hero stands, what is in reach, where the road goes. So it finds its way better than
// a person and judges nothing. It is a script and no playtest. The clock is wound by hand, so that a slow machine plays the same evening,
// and only the frames that are kept are painted. Exits 1 if a step cannot be finished.
import path from 'node:path';
import fs from 'node:fs';
import { start } from '../browser.mjs';
const [, , url = 'http://127.0.0.1:5173/', out = '.', cls = 'barbarian', seed = '21'] = process.argv;
const ranged = { amazon: 1, sorcerer: 1 }[cls];
fs.mkdirSync(out, { recursive: true });
const b = await start();
const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
const p = await ctx.newPage();
p.setDefaultTimeout(8000);
const log = [],
  notes = [],
  t0 = Date.now();
p.on('pageerror', e => log.push('PAGEERROR ' + (e.stack ?? e.message).slice(0, 500)));
p.on('console', m => m.type() === 'error' && log.push(m.text().slice(0, 300)));
await p.addInitScript(s => {
  let a = s >>> 0;
  Math.random = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__qa = 1;
}, +seed);
await p.goto(url, { waitUntil: 'commit' });
await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 60000 });

const js = (f, a) => p.evaluate(f, a);
const say = (...a) => {
  const s = `${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s  ${a.join(' ')}`;
  notes.push(s);
  console.log(s);
};
let clock = 0;
/** So many frames, a thirtieth of a second apart. Only the last is painted, and only if asked. */
const tick = (n = 1, paint = false) => (
  (clock += n / 30),
  js(
    async ([n, paint]) => {
      const v = window.velnias,
        e = v.stage.e;
      v.stopped = true;
      for (let i = 0; i < n; i++) {
        if (e && !(paint && i > n - 3)) e.render = () => {};
        else if (e) delete e.render;
        v.last = 0;
        v.step(1000 / 30);
      }
      if (e) delete e.render;
      if (paint) await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    },
    [n, paint],
  )
);
let pic = 0;
const shot = async n => {
  await tick(2, true);
  await p.screenshot({ path: path.join(out, `${cls}-${String(++pic).padStart(2, '0')}-${n}.png`) });
};
const look = () =>
  js(() => {
    const v = window.velnias,
      g = v.g;
    if (!g || v.state !== 'play') return { off: true };
    const u = g.u,
      S = v.stage,
      on = q => {
        const s = S.toScreen(q.x, q.y, 0.6);
        return { sx: s.x, sy: s.y };
      };
    const free = q =>
      q.sx > 20 &&
      q.sx < innerWidth - 20 &&
      q.sy > 60 &&
      q.sy < innerHeight - 130 &&
      document.elementFromPoint(q.sx, q.sy)?.closest('#view, canvas') != null;
    const foes = g.w.active
      .filter(t => t.team === 1 && !t.dead && !t.data.buried && !t.data.dormant)
      .map(t => ({
        id: t.id,
        name: t.name,
        rank: t.rank,
        x: t.x,
        y: t.y,
        d: Math.hypot(t.x - u.x, t.y - u.y),
        sees: g.w.sees(u.x, u.y, t.x, t.y),
        ...on(t),
      }))
      .map(t => ({ ...t, free: free(t) }))
      .sort((a, b) => a.d - b.d);
    return {
      zone: g.zone.id,
      x: u.x,
      y: u.y,
      hp: u.hp / u.maxHp,
      mp: u.mp,
      maxMp: u.maxMp,
      dead: g.dead,
      lvl: g.ch.lvl,
      sp: g.ch.sp,
      ap: g.ch.ap,
      red: g.ch.red,
      blue: g.ch.blue,
      ember: g.ch.ember,
      gold: g.ch.gold,
      act: !!u.act,
      time: g.w.time,
      inv: g.ch.inv.length,
      kills: g.ch.kills,
      foes,
      left: g.w.units.filter(t => t.team === 1 && !t.dead).length,
      items: g.w.items
        .filter(i => i.item)
        .map(i => ({
          id: i.id,
          name: i.item.name,
          q: i.item.q,
          x: i.x,
          y: i.y,
          d: Math.hypot(i.x - u.x, i.y - u.y),
          ...on(i),
        }))
        .sort((a, b) => a.d - b.d),
      npcs: g.w.units
        .filter(t => t.team === 2)
        .map(t => ({ def: t.def, x: t.x, y: t.y, d: Math.hypot(t.x - u.x, t.y - u.y), ...on(t) })),
      quests: JSON.parse(JSON.stringify(g.ch.quests)),
      modal: v.ui.modal,
      any: v.ui.anyOpen,
      talking: v.ui.talk.active,
    };
  });
/** A point on the way to somewhere, on the screen, that a click on the ground would find. */
const step = (x, y) =>
  js(
    ([x, y]) => {
      const v = window.velnias,
        g = v.g,
        u = g.u,
        N = g.w.level.nav;
      const to = N.nearestFree(x, y, 0.4, 4) ?? { x, y },
        l = N.path(u.x, u.y, to.x, to.y, 0.4, 400000);
      if (!l || !l.length) return null;
      let best = null,
        len = 0,
        a = { x: u.x, y: u.y };
      for (const q of l) {
        const d = Math.hypot(q.x - a.x, q.y - a.y),
          n = Math.max(1, Math.ceil(d / 0.5));
        for (let i = 1; i <= n && len < 7; i++) {
          const X = a.x + ((q.x - a.x) * i) / n,
            Y = a.y + ((q.y - a.y) * i) / n,
            s = v.stage.toScreen(X, Y, 0);
          len += d / n;
          if (best && !g.w.sees(u.x, u.y, X, Y)) return best;
          if (
            s.x > 60 &&
            s.x < innerWidth - 60 &&
            s.y > 70 &&
            s.y < innerHeight - 140 &&
            document.elementFromPoint(s.x, s.y)?.tagName === 'CANVAS'
          )
            best = { sx: s.x, sy: s.y };
        }
        if (len >= 7) break;
        a = q;
      }
      return best;
    },
    [x, y],
  );
let held = '';
const release = async () => {
  if (held) await p.mouse.up({ button: held });
  held = '';
};
const hold = async (sx, sy, button = 'left') => {
  if (held && held !== button) await release();
  await p.mouse.move(sx, sy);
  if (!held) {
    await p.mouse.down({ button });
    held = button;
  }
};
const die = async why => {
  await release();
  await shot('stuck');
  throw new Error(why);
};
let backed = 0,
  opening = 0,
  foughtFirst = false,
  drank = 0,
  hits = 0,
  asked = false;
/** One moment of a fight, if there is one. */
const fight = async s => {
  const t = s.foes.find(f => f.sees && f.free && f.d < (ranged ? 11 : 9));
  if (!t) return false;
  hits++;
  if (s.hp < 0.45 && s.red > 0 && s.time - drank > 3) {
    drank = s.time;
    await p.keyboard.press('q');
  }
  if (s.ember >= 100 && s.foes.filter(f => f.d < 8).length > 2) {
    await p.keyboard.press('r');
    say('let the Dawn out');
    await tick(4);
  }
  if (s.mp < 6 && s.blue > 0 && s.time - drank > 2) {
    drank = s.time;
    await p.keyboard.press('e');
  }
  if (s.hp < 0.3 && t.d < 3 && hits % 12 === 0) {
    await release();
    await p.mouse.move(Math.max(80, Math.min(1280, 1366 - t.sx)), Math.max(80, Math.min(600, 768 - t.sy)));
    await p.keyboard.press('Space');
    await tick(8);
    return true;
  }
  // somebody with a bow does not stand about: away from the nearest, to the most open ground there is
  if (ranged && s.foes[0].d < 5 && s.time - backed > 1) {
    const q = await js(() => {
      const v = window.velnias,
        g = v.g,
        u = g.u,
        N = g.w.level.nav,
        l = g.w.active.filter(t => t.team === 1 && !t.dead && !t.data.buried);
      let best = null,
        b = -1e9;
      for (let i = 0; i < 24; i++) {
        const X = u.x + Math.cos(i * 0.262) * 5.5,
          Y = u.y + Math.sin(i * 0.262) * 5.5,
          s = v.stage.toScreen(X, Y, 0);
        if (
          !N.fits(X, Y, 0.5) ||
          // not out of the door either: whoever waits there is still there when one comes back
          g.w.level.exits.some(e => Math.hypot(e.x - X, e.y - Y) < 4) ||
          !g.w.sees(u.x, u.y, X, Y) ||
          s.x < 60 ||
          s.x > innerWidth - 60 ||
          s.y < 70 ||
          s.y > innerHeight - 140 ||
          document.elementFromPoint(s.x, s.y)?.tagName !== 'CANVAS'
        )
          continue;
        const k = Math.min(9, ...l.map(t => Math.hypot(t.x - X, t.y - Y)));
        if (k > b) ((b = k), (best = { sx: s.x, sy: s.y }));
      }
      return b > 2.5 ? best : null;
    });
    if (q) {
      backed = s.time;
      await release();
      fight.at = 0;
      await hold(q.sx, q.sy);
      await tick(18);
      await release();
      return true;
    }
  }
  // the right button has the class skill on it
  const button = s.mp > 7 && t.d < (ranged ? 10 : 2.6) && hits % 5 ? 'right' : 'left';
  if (held !== button || t.id !== fight.at) await release();
  fight.at = t.id;
  await hold(t.sx, t.sy, button);
  await tick(5);
  if (!foughtFirst && hits > 6) {
    foughtFirst = true;
    await shot('first-fight');
  }
  return true;
};
/** The one question about gear on the ground. It lies over some of the ground, so it is answered when it comes. */
const answer = async () => {
  if (asked || !(await p.locator('#gather:visible').count())) return;
  asked = true;
  await release();
  await shot('asked-what-to-pick-up');
  await press(/^Leave gear where it falls/);
  say('asked once what to do about gear: "Leave gear where it falls"');
};
/** Go there, and deal with whatever is in the way. */
const go = async (x, y, near = 1.4, o = {}) => {
  let stuck = 0,
    last = null;
  const here = (await look()).zone;
  for (let i = 0; i < 1500; i++) {
    // the shutter between two places goes by the real clock
    for (let k = 0; k < 200 && (await js(() => window.velnias.leaving)); k++) {
      await p.waitForTimeout(40);
      await tick(1);
    }
    const s = await look();
    if (s.off) await die('the game went away');
    if (s.dead) return 'dead';
    if (o.until?.(s)) {
      await release();
      return 'done';
    }
    // backing away from somebody can lead out of the door, and then there is nothing to go to here
    if (s.zone !== here) {
      await release();
      return 'elsewhere';
    }
    if (!o.calm && (await fight(s))) continue;
    await answer();
    if (Math.hypot(s.x - x, s.y - y) < near) {
      await release();
      return 'there';
    }
    if (last && !s.act && Math.hypot(s.x - last.x, s.y - last.y) < 0.05) stuck++;
    else stuck = 0;
    last = s;
    if (stuck > 25)
      await die(`stuck at ${s.x.toFixed(1)},${s.y.toFixed(1)} on the way to ${x.toFixed(1)},${y.toFixed(1)}`);
    const q = await step(x, y);
    if (!q && Math.hypot(s.x - x, s.y - y) < 3) {
      await release();
      await p.keyboard.press('f');
      await tick(20);
      stuck++;
      if ((await look()).zone !== s.zone) return 'done';
      continue;
    }
    if (!q) await die(`no way from ${s.x.toFixed(1)},${s.y.toFixed(1)} to ${x.toFixed(1)},${y.toFixed(1)}`);
    if (fight.at) {
      await release();
      fight.at = 0;
    }
    if (stuck > 6) {
      // perhaps the click meets a thing that no longer fits into the bag: a little beside it, as anybody would
      await release();
      q.sx += 45 * Math.cos(stuck * 2.4);
      q.sy += 45 * Math.sin(stuck * 2.4);
    }
    await hold(q.sx, q.sy);
    await tick(5);
  }
  await die('it took too long');
};
/** Press the button that says so, once it is up. */
const wake = async () => {
  await tick(120);
  await shot('death');
  await press(/^Wake up/);
  for (let i = 0; i < 100 && ((await js(() => window.velnias.leaving)) || (await look()).dead); i++) {
    await p.waitForTimeout(50);
    await tick(1);
  }
  await tick(60);
};
const press = async (re, o = {}) => {
  for (let i = 0; i < 40; i++) {
    const l = p.locator('button:visible, [role=button]:visible').filter({ hasText: re });
    if (await l.count()) {
      await l.first().click();
      await tick(2);
      return true;
    }
    await tick(3);
  }
  if (o.maybe) return false;
  await die('no button ' + re);
};
/** Talk until there is nothing left to press but goodbye; take what is offered. */
const converse = async (who, want = []) => {
  let s = await look();
  const n = s.npcs.find(q => q.def === who);
  if (!n) await die('nobody called ' + who);
  await go(n.x, n.y, 3, { calm: true });
  for (let i = 0; i < 30; i++) {
    s = await look();
    if (s.talking) break;
    const q = s.npcs.find(q => q.def === who);
    await p.mouse.move(q.sx, q.sy - 10);
    await tick(1);
    await p.mouse.click(q.sx, q.sy - 10);
    await tick(12);
  }
  if (!s.talking && !(await look()).talking) await die('cannot get a word with ' + who);
  const heard = [];
  for (let i = 0; i < 40; i++) {
    if (!(await look()).talking) break;
    await tick(90);
    const said = await p
      .locator('.said:visible')
      .first()
      .textContent()
      .catch(() => '');
    if (said && heard.at(-1) !== said) heard.push(said);
    const l = await p
      .locator('.choices button:visible')
      .evaluateAll(l =>
        l.map(b => (b.classList.contains('offer') || b.classList.contains('done') ? '+' : '') + b.textContent),
      );
    const pick = ['Go on', '+', ...want].map(w => l.findIndex(t => t.startsWith(w))).find(k => k >= 0) ?? -1;
    if (i === 1) await shot('talk-' + who);
    await p
      .locator('.choices button:visible')
      .nth(pick >= 0 ? pick : l.length - 1)
      .click();
    if (pick >= 0) want = want.filter(w => !l[pick].startsWith(w));
    await tick(2);
  }
  return heard;
};
const page = async key => {
  await release();
  await p.mouse.move(683, 330);
  await p.keyboard.press(key);
  await tick(4);
};
let bad = 0;
try {
  // ---------------------------------------------------------------- the title, and somebody new
  await tick(6);
  await shot('title');
  await press(/^New hero/);
  await tick(8);
  const name = 'Bertrade of the Long Barrow'.slice(0, 16);
  await p.locator('input:visible').first().fill(name);
  const NAMES = {
    amazon: 'Amazon',
    sorcerer: 'Sorcerer',
    barbarian: 'Barbarian',
    paladin: 'Paladin',
    druid: 'Druid',
    assassin: 'Assassin',
  };
  // somebody else first, to see whether the name stays
  for (const c of [cls === 'druid' ? 'paladin' : 'druid', cls]) {
    const l = p.locator('button.hero').filter({ hasText: NAMES[c] }).first();
    // the camera is still coming over; a person waits until the coffin is there
    for (let i = 0; i < 40; i++) {
      const q = await l.boundingBox();
      if (q && q.x > 0 && q.x + q.width < 1366) break;
      await tick(6);
    }
    await l.click();
    await tick(8);
  }
  const kept = await p.locator('input:visible').first().inputValue();
  if (kept !== name) await die(`the name became "${kept}"`);
  say('the name stayed while the class was changed twice');
  await shot('chosen');
  await press(/^Climb out/);
  // the opening, a line at a time
  for (let i = 0; i < 80; i++) {
    await tick(12);
    await p.waitForTimeout(60); // the veil goes by the real clock
    if (
      await js(
        () =>
          !!window.velnias.g &&
          window.velnias.state === 'play' &&
          !window.velnias.scene &&
          !document.querySelector('#veil.on') &&
          !window.velnias.ui.talk.active,
      )
    )
      break;
    const l = p.locator('.acts button.gold:visible');
    if (await l.count()) {
      if (!opening++) await shot('opening');
      await l
        .first()
        .click()
        .catch(() => {});
    }
  }
  await tick(60);
  let s = await look();
  say(`in ${s.zone} as a ${cls}, level ${s.lvl}`);
  await shot('lanthorn');

  // ---------------------------------------------------------------- an errand
  for (const who of ['ysolde', 'pell']) say(`${who}: ${(await converse(who)).length} things said`);
  s = await look();
  say(
    'errands taken:',
    Object.entries(s.quests)
      .filter(([, q]) => q.s)
      .map(([k]) => k)
      .join(', ') || 'none',
  );
  const way = to =>
    js(to => {
      const g = window.velnias.g,
        e = g.w.level.exits.find(q => q.to === to);
      return e && { x: e.x, y: e.y };
    }, to);

  // ---------------------------------------------------------------- the moor, and the barrow
  let deaths = 0;
  const reach = async to => {
    for (let t = 0; t < 12; t++) {
      s = await look();
      if (s.zone === to) return;
      let next = await way(to);
      if (!next) {
        next = await way('moor');
        if (!next) await die(`no way on from ${s.zone} to ${to}`);
      }
      const r = await go(next.x, next.y, 0.25, { until: q => q.zone !== s.zone });
      if (r === 'dead') {
        deaths++;
        say(`died in ${s.zone}`);
        await wake();
        continue;
      }
      if (r === 'there') await tick(10);
      for (let i = 0; i < 60 && (await look()).zone === s.zone; i++) await tick(3);
      for (let i = 0; i < 100 && (await js(() => !!document.querySelector('#veil.on'))); i++)
        await p.waitForTimeout(50);
      await tick(45);
    }
    await die('never got to ' + to);
  };
  await reach('moor');
  s = await look();
  say(`Gallowmoor, ${s.left} of them about`);
  await shot('moor');
  const from = clock;
  await reach('barrowhole');
  s = await look();
  say(
    `Wormsill after ${((clock - from) / 60).toFixed(1)} min of game time; level ${s.lvl}, life ${(s.hp * 100).toFixed(0)}%, ${s.kills} dead, ${s.red} red phials, ${deaths} deaths`,
  );
  await shot('wormsill');

  // ---------------------------------------------------------------- the first thing on the ground worth a look
  const chosen = { looked: false, worn: null };
  const loot = async () => {
    s = await look();
    if (s.foes.some(f => f.sees && f.d < 12)) return false;
    const it = s.items.find(i => i.d < 9 && !loot.not.has(i.id));
    if (!it) return false;
    await go(it.x, it.y, 5);
    s = await look();
    const t = s.items.find(i => i.id === it.id);
    if (!t) return true;
    // its name on the ground: look first, with the hero standing still
    for (let i = 0, q = s; i < 20; i++) {
      await tick(4);
      s = await look();
      if (Math.hypot(s.x - q.x, s.y - q.y) < 0.01) break;
      q = s;
    }
    const at = [s.x, s.y];
    const tag = await js(id => {
      const f = window.velnias.ui.float;
      for (let y = 60; y < innerHeight - 130; y += 7)
        for (let x = 40; x < innerWidth - 40; x += 11) {
          const q = f.at(x, y);
          if ((q?.id ?? q) === id) return { x, y };
        }
      return null;
    }, it.id);
    const [mx, my] = tag ? [tag.x + 4, tag.y + 2] : [t.sx, t.sy];
    await p.mouse.move(mx, my);
    await tick(20);
    const s2 = await look();
    if (Math.hypot(s2.x - at[0], s2.y - at[1]) > 0.3) say('the hero moved while something was only looked at');
    if (!chosen.looked) {
      chosen.looked = true;
      await shot('looking-at-a-drop');
    }
    const n = s2.inv;
    await p.mouse.click(mx, my);
    for (let i = 0; i < 20 && (await look()).items.some(q => q.id === it.id); i++) await tick(5);
    const s3 = await look();
    if (s3.items.some(q => q.id === it.id)) loot.not.add(it.id);
    else say(`picked up ${it.name}; bag ${n} → ${s3.inv}`);
    return true;
  };
  loot.not = new Set();
  /** What in the bag would be better on. Judged by the card and nothing else. */
  const dress = async () => {
    await page('i');
    const l = await p.locator('#bag .item:visible, .p-inv .chip:visible, .p-inv [data-item]:visible').count();
    dress.count = l;
    await page('i');
  };
  /** Points spent, on the pages. */
  const learn = async () => {
    s = await look();
    if (s.ap > 0) {
      await page('c');
      // life first, and then what the weapon asks for
      for (let i = 0; i < 30 && (await look()).ap > 0; i++) {
        const l = p.locator('.p-char .plus:visible');
        if (!(await l.count())) break;
        await l.nth(i % 3 ? 2 : ranged ? 1 : 0).click();
        await tick(1);
      }
      if (!learn.c) {
        learn.c = 1;
        await shot('character');
      }
      await page('c');
    }
    if (s.sp > 0) {
      await page('k');
      const n = p.locator('.sk.lit.can:visible, .sk.can:visible');
      for (let i = 0; i < s.sp && (await n.count()); i++) {
        await n.first().click();
        await tick(3);
      }
      if (!learn.k) {
        learn.k = 1;
        await shot('skills');
      }
      await page('k');
    }
  };
  const clear = async () => {
    for (let i = 0; i < 400; i++) {
      s = await look();
      if (s.dead) return 'dead';
      // stepping back from a blow can lead out of the door
      if (s.zone !== 'barrowhole') {
        await reach('barrowhole');
        continue;
      }
      if (s.quests.warmground?.s >= 2 || Object.values(s.quests).some(q => q.s === 2)) return 'done';
      if (await loot()) continue;
      if (!s.foes.some(f => f.sees && f.d < 12)) await learn();
      const t = await js(() => {
        const g = window.velnias.g,
          u = g.u,
          N = g.w.level.nav;
        let best = null,
          bd = 1e9;
        for (const q of g.w.units)
          if (q.team === 1 && !q.dead) {
            const l = N.path(u.x, u.y, q.x, q.y, 0.4, 400000);
            if (!l) continue;
            let d = 0,
              a = u;
            for (const c of l) ((d += Math.hypot(c.x - a.x, c.y - a.y)), (a = c));
            if (d < bd) ((bd = d), (best = { x: q.x, y: q.y, id: q.id }));
          }
        return best;
      });
      if (!t) return 'empty';
      const r = await go(t.x, t.y, 1.2, { until: q => q.quests && Object.values(q.quests).some(z => z.s === 2) });
      if (r === 'dead') return r;
    }
    return 'long';
  };
  await learn();
  for (let t = 0; t < 4; t++) {
    const r = await clear();
    if (r !== 'dead') {
      say(`Wormsill: ${r}`);
      if (r !== 'done') bad = 1;
      break;
    }
    deaths++;
    say(
      `died in Wormsill, ${deaths} so far, by ${s.foes
        .slice(0, 3)
        .map(f => f.name)
        .join(', ')}`,
    );
    await wake();
    await reach('barrowhole');
  }
  s = await look();
  say(
    `level ${s.lvl}, ${s.kills} dead, ${s.gold} gold, ${s.red} red and ${s.blue} blue phials, ${s.inv} things in the bag, ${deaths} deaths`,
  );
  await shot('quiet');
  for (let i = 0; i < 12 && (await loot()); i++);
  if (deaths > 6) bad = 1;

  // ---------------------------------------------------------------- the choice
  const chip = name =>
    p
      .locator('.p-inv button.chip:visible, .p-coffin button.chip:visible')
      .filter({ has: p.locator(':scope') })
      .and(p.locator(`[aria-label="${name}"]`))
      .first();
  const worn = () =>
    js(() =>
      Object.fromEntries(
        Object.entries(window.velnias.g.ch.gear)
          .filter(([, i]) => i)
          .map(([k, i]) => [k, i.name]),
      ),
    );
  const bag = () => js(() => window.velnias.g.ch.inv.map(q => q.it.name));
  await page('i');
  await shot('bag');
  const names = await p
    .locator('.p-inv button.chip:visible')
    .evaluateAll(l => l.map(b => b.getAttribute('aria-label')));
  const had = await worn(),
    carried = await bag();
  let best = null;
  for (const n of names.filter(n => carried.includes(n))) {
    await chip(n).hover();
    await tick(8);
    const card = (
      await p
        .locator('#tip:visible')
        .innerText()
        .catch(() => '')
    ).replace(/\s+/g, ' ');
    // what it does to the hero stands after "instead of"; before that are the words on the thing itself
    const sum = card.split(/instead of|Worth/)[/instead of/.test(card) ? 1 : 0],
      m = /([+\u2212-]\d+)% damage(?! to)/.exec(sum),
      t = /([+\u2212-]\d+)% toughness/.exec(sum),
      v = q => (q ? +q[1].replace('\u2212', '-') : 0);
    if (/Right-click to (wear|wield)/i.test(card) && !/Needs level|No room/i.test(card)) {
      const k = v(m) + v(t);
      if (!best || k > best.k) best = { n, k, card };
    }
  }
  if (best && best.k > 0) {
    await chip(best.n).hover();
    await tick(8);
    await shot('comparison');
    say(`the card for ${best.n}: ${best.card.slice(-190)}`);
    const before = await js(() => {
      const s = window.velnias.g;
      return { life: s.u.maxHp, dmg: s.u.wdmg.map(Math.round) };
    });
    await chip(best.n).click({ button: 'right' });
    await tick(6);
    const now = await worn();
    if (!Object.values(now).includes(best.n)) await die(`${best.n} is not on`);
    const off = Object.values(had).filter(n => !Object.values(now).includes(n)),
      inv = await bag();
    for (const n of off) if (!inv.includes(n)) await die(`${n} is gone`);
    say(
      `put it on; came off: ${off.join(', ') || 'nothing'}; damage ${before.dmg.join('\u2013')} \u2192 ${(await js(() => window.velnias.g.u.wdmg.map(Math.round))).join('\u2013')}`,
    );
  } else say('nothing in the bag was better than what was worn');
  await page('i');

  // ---------------------------------------------------------------- home by the bell, and back to the same spot
  let left;
  for (let t = 0; t < 5; t++) {
    s = await look();
    for (let i = 0; i < 300 && !s.dead && s.foes.some(f => f.sees && f.d < 11); i++) {
      if (!(await fight(s))) await tick(5);
      s = await look();
    }
    await release();
    if (!s.dead) {
      left = { zone: s.zone, x: s.x, y: s.y, kills: s.kills };
      await p.keyboard.press('t');
      await tick(12);
      await shot('bell');
      await tick(120);
      s = await look();
    }
    if (!s.dead) break;
    // one who died has not been let down by the door
    if (t === 4) await die('died five times on the way to ringing the bell');
    deaths++;
    say(
      `died before the door was reached, ${deaths} so far, by ${s.foes
        .slice(0, 3)
        .map(f => f.name)
        .join(', ')}`,
    );
    await wake();
    await reach('barrowhole');
  }
  const portal = async () => {
    for (let i = 0; i < 12; i++) {
      const q = await js(() => {
        const v = window.velnias,
          g = v.g,
          o = g.w.objs.find(o => o.kind === 'portal');
        if (!o) return null;
        const s = v.stage.toScreen(o.x, o.y, 0.9);
        return { x: o.x, y: o.y, sx: s.x, sy: s.y, d: Math.hypot(o.x - g.u.x, o.y - g.u.y) };
      });
      if (!q) {
        await tick(20);
        continue;
      }
      const z = (await look()).zone;
      if (q.d > 2.6) await go(q.x, q.y, 2.4, { calm: true, until: k => k.zone !== z });
      else {
        await p.mouse.move(q.sx, q.sy);
        await tick(1);
        await p.mouse.click(q.sx, q.sy);
        await tick(40);
      }
      for (let k = 0; k < 100 && (await js(() => window.velnias.leaving)); k++) {
        await p.waitForTimeout(50);
        await tick(1);
      }
      if ((await look()).zone !== z) {
        await tick(45);
        return;
      }
    }
    await die('the door home does not open');
  };
  if ((await look()).zone !== 'lanthorn') await portal();
  s = await look();
  if (s.zone !== 'lanthorn') await die('not home but in ' + s.zone);
  say(`home by the bell with ${s.red} red and ${s.blue} blue phials, ${s.gold} gold`);
  await shot('home');
  const paid = s.gold;
  say(
    `pell: ${(await converse('pell')).length} things said; warmground is ${['not taken', 'taken', 'done', 'paid'][(await look()).quests.warmground?.s ?? 0]}, gold ${paid} \u2192 ${(await look()).gold}`,
  );
  const agnes = await converse('agnes', ['Fill the phials']);
  s = await look();
  say(`agnes: ${agnes.length} things said; ${s.red} red and ${s.blue} blue phials, ${s.gold} gold`);
  // one thing into the coffin
  const box = await js(() => {
    const o = window.velnias.g.w.objs.find(o => o.kind === 'stash');
    return { x: o.x, y: o.y };
  });
  await go(box.x, box.y, 3.2, { calm: true });
  for (let i = 0; i < 10 && !(await p.locator('.p-coffin:visible').count()); i++) {
    const q = await js(() => {
      const v = window.velnias,
        o = v.g.w.objs.find(o => o.kind === 'stash'),
        s = v.stage.toScreen(o.x, o.y, 0.4);
      return s;
    });
    await p.mouse.move(q.x, q.y);
    await tick(1);
    await p.mouse.click(q.x, q.y);
    await tick(30);
  }
  const spare = (await bag())[0];
  if (spare) {
    const n = (await bag()).length;
    await chip(spare).click({ button: 'right' });
    await tick(6);
    const kept = await js(
      () => window.velnias.store?.stash?.map(q => q.it.name) ?? window.velnias.g.store.stash.map(q => q.it.name),
    );
    if (!kept.includes(spare) || (await bag()).length !== n - 1) await die(`${spare} did not get into the coffin`);
    say(`${spare} is in the coffin; bag ${n} \u2192 ${n - 1}`);
    await shot('coffin');
  }
  await p.keyboard.press('Escape');
  await tick(5);
  for (let i = 0; i < 3 && (await look()).any; i++) {
    await p.keyboard.press('Escape');
    await tick(5);
  }
  await portal();
  s = await look();
  const far = Math.hypot(s.x - left.x, s.y - left.y);
  if (s.zone !== left.zone || far > 6)
    await die(`came back to ${s.zone}, ${far.toFixed(1)} m from where the bell was rung`);
  say(`back in ${s.zone}, ${far.toFixed(1)} m from where the bell was rung, with the dead still dead (${s.kills})`);
  await shot('back');

  // ---------------------------------------------------------------- and it is all there after a reload
  const was = await js(() => {
    const c = window.velnias.g.ch;
    return JSON.stringify([
      c.lvl,
      c.gold,
      c.red,
      c.inv.map(q => q.it.name),
      Object.values(c.gear).map(i => i?.name),
      c.quests.warmground,
    ]);
  });
  await js(() => window.velnias.g.save());
  await p.reload({ waitUntil: 'commit' });
  await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 60000 });
  await tick(6);
  await press(/^Continue as/);
  for (
    let i = 0;
    i < 200 && ((await look()).off || (await js(() => window.velnias.leaving || !!document.querySelector('#veil.on'))));
    i++
  ) {
    await p.waitForTimeout(60);
    await tick(1);
  }
  const is = await js(() => {
    const c = window.velnias.g.ch;
    return JSON.stringify([
      c.lvl,
      c.gold,
      c.red,
      c.inv.map(q => q.it.name),
      Object.values(c.gear).map(i => i?.name),
      c.quests.warmground,
    ]);
  });
  if (was !== is) await die(`the save is not the same: ${was} / ${is}`);
  say('after a reload the same hero, with the same things');
  say(`${(clock / 60).toFixed(0)} minutes of game time, ${deaths} deaths. PASSED`);
} catch (e) {
  bad = 1;
  say('STOPPED:', e.message.split('\n').slice(0, 14).join(' | ').slice(0, 900));
  await shot('stopped').catch(() => {});
}
if (log.length) {
  bad = 1;
  console.log([...new Set(log)].slice(0, 10).join('\n'));
}
fs.writeFileSync(path.join(out, `${cls}.txt`), notes.join('\n') + '\n');
await b.close();
process.exitCode = bad;
