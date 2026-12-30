// The same pictures of the game every time, so that two versions of it can be laid side by side.
//   node tools/qa/views.mjs <url> <outdir> [names...]
// <url> is a dev server (npx vite --host 127.0.0.1 --port 5301 --strictPort): the scenes are built with modules from /src.
// A name is a view (`journal`), or the start of one picture of it (`journal-390`). Without names it takes them all; `views.mjs list` prints them.
// Every picture has a browser context of its own, a fixed seed and a world that only moves when it is told to, so nothing hangs on how
// fast this machine draws. One that fails does not stop the others. Env: QUALITY=low|medium|high (medium), JOBS=1|2 (1).
// It draws in software and the phones are emulated: good for looking at the layout, no evidence about a real device.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from '../browser.mjs';

const [, , url = 'http://127.0.0.1:5173/', out = 'shots', ...names] = process.argv;
const QUALITY = process.env.QUALITY ?? 'medium';
const SEED = 21;
/** What a phone keeps for its camera and its home bar: top, right, bottom, left. */
const UPRIGHT = [47, 0, 34, 0],
  SIDEWAYS = [0, 47, 21, 47];
/** Hints that a player gets once. Most pictures are of somebody who has had them. */
const SEEN = [
  'walk',
  'gate',
  'phial',
  'moon',
  'strike',
  'dodge',
  'take',
  'wear',
  'grow',
  'dawn',
  'bell',
  'home',
  'relic', // and the lessons of the classes
  'amazon:marks',
  'amazon:hunt',
  'sorcerer:burn',
  'sorcerer:second',
  'sorcerer:react',
  'barbarian:fury',
  'barbarian:cool',
  'paladin:ground',
  'paladin:rite',
  'paladin:ring',
  'paladin:linger',
  'druid:hill',
  'druid:learn',
  'druid:fresh',
  'assassin:thread',
  'assassin:cut',
];

// ------------------------------------------------------------------ inside the page
/** Puts `window.qa` there: a hand on the clock, and the furniture for the scenes. */
async function kit(SEED) {
  const v = window.velnias;
  const from = p => import(new URL('src/' + p, document.baseURI).href);
  const [character, loot, rng, core, omens, skills] = await Promise.all(
    ['sim/character.ts', 'sim/loot.ts', 'core/rng.ts', 'sim/game.ts', 'data/omens.ts', 'data/skills/index.ts'].map(
      from,
    ),
  );
  const raf = () => new Promise(r => requestAnimationFrame(r));
  const qa = (window.qa = {
    ...character,
    ...loot,
    ...core,
    OMENS: omens.OMENS,
    r: new rng.Rng(SEED),
    /** Something of this kind, always the same one. */
    item: (il, o) => loot.makeItem(qa.r, il, o),
    /** The next so many numbers out of Math.random are the same every time. */
    reseed(n = SEED) {
      window.__seed = n;
    },

    /** Take the clock, and set back whatever runs by it. The start screen has been moving by itself until now, and how far it got is
     *  up to the machine. */
    hold() {
      v.stopped = true;
      v.t = v.stage.time = v.stage.e.time = v.stage.fx.time = 0;
      v.stage.fx.clear();
      if (v.vigil) v.vigil.t = 0;
      qa.reseed();
    },
    /** Into the game with this hero, in a parish that is the same every time. Then the clock stops. */
    async play(ch, zone, how = 'entry') {
      ch.seenTips.push('intro');
      qa.reseed();
      v.title.hide();
      v.play(ch, true);
      for (let i = 0; i < 600 && !(v.g && !document.querySelector('#veil.on')); i++)
        await new Promise(r => setTimeout(r, 50));
      const g = v.g;
      if (!g) throw new Error('the game did not start');
      g.paused = true;
      g.seed = SEED;
      g.r = new rng.Rng(SEED ^ 0x5bd1e995);
      g.worlds.clear();
      g.enter('lanthorn', 'entry');
      if (zone && zone !== 'lanthorn') g.enter(zone, how);
      g.u.invuln = 0;
      // a new place comes up out of the black, and that takes its time
      await qa.draw(12, 0.1, null, 0);
      await v.stage.settled?.();
      qa.elapse(6);
      return g;
    },
    /** Move the rules on by so many steps with nobody looking. `each` may end it by returning true. */
    sim(n, each) {
      const g = v.g,
        was = g.paused;
      g.paused = false;
      let i = 0;
      for (; i < n; i++) {
        g.events.length = 0;
        g.w.events.length = 0;
        g.step();
        if (each?.(i)) break;
      }
      g.paused = was;
      return i < n;
    },
    /** Draw n pictures, `dt` apart. With `think` the rules move as well, and it says what the hero does about it.
     *  Only the last `paint` of them are really painted: in software each costs a second or two. */
    async draw(n = 1, dt = 1 / 30, think = null, paint = 2) {
      const g = v.g;
      const own = typeof v.step === 'function',
        eye = v.stage.e;
      if (own) v.stopped = true;
      for (let k = 0; k < n; k++) {
        await raf();
        if (own && typeof eye?.render === 'function') {
          if (k < n - paint) eye.render = () => {};
          else {
            delete eye.render;
            // behind an open page the world stands still, and the game would rather not paint it again
            v.stale = true;
          }
        }
        if (g && think) {
          g.paused = false;
          for (let i = Math.round(dt * 60); i > 0; i--) {
            think(g);
            g.step();
          }
        }
        // without our own hand on the clock the game draws when it likes, and there is only the waiting
        if (!own) continue;
        // the picture moves, but the rules have had their steps already
        if (g) g.step = () => {};
        v.last = 0;
        try {
          v.step(dt * 1000);
        } finally {
          if (g) delete g.step;
        }
      }
      if (g) g.paused = true;
      await raf();
      await raf();
    },
    /** Let the furniture on the screen grow older without drawing the world. */
    elapse(sec) {
      for (let t = 0; t < sec; t += 0.1) v.ui.update(0.1, (v.t += 0.1));
      document.querySelectorAll('#toasts > *').forEach(e => e.remove());
    },
    /** Hand the clock back. */
    run() {
      if (v.g) v.g.paused = false;
      v.last = performance.now();
      if (v.stopped) {
        v.stopped = false;
        requestAnimationFrame(v.frame);
      }
    },

    put(x, y) {
      const g = v.g,
        u = g.u,
        f = g.level.nav.nearestFree(x, y, u.r, 6) ?? { x, y };
      u.x = u.px = f.x;
      u.y = u.py = f.y;
      u.act = null;
      u.data.path = null;
      g.ctl.reset();
      return u;
    },
    foes(r) {
      const g = v.g,
        u = g.u,
        d = t => Math.hypot(t.x - u.x, t.y - u.y);
      return g.w.units
        .filter(t => t.team === 1 && !t.dead && !t.data.dormant && !t.data.buried && d(t) < r)
        .sort((a, b) => d(a) - d(b));
    },
    /** Take away everybody within so many paces. */
    hush(r) {
      const g = v.g;
      for (const t of qa
        .foes(r)
        .concat(g.w.units.filter(t => t.team === 1 && t.data.dormant && Math.hypot(t.x - g.u.x, t.y - g.u.y) < r))) {
        t.dead = t.noCorpse = true;
      }
      g.w.units = g.w.units.filter(t => !(t.team === 1 && t.dead));
    },
    /** Stand so many paces from the first good company of the dead on the way in, with all of them awake. */
    meet(paces, least = 5) {
      const g = v.g,
        e = g.level.entry,
        by = {};
      for (const t of g.w.units)
        if (t.team === 1 && !t.dead && !t.data.dormant && t.group !== undefined) (by[t.group] ??= []).push(t);
      const mid = l => ({ x: l.reduce((s, t) => s + t.x, 0) / l.length, y: l.reduce((s, t) => s + t.y, 0) / l.length });
      const packs = Object.values(by)
        .map(l => ({ l, ...mid(l) }))
        .sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y));
      const p = packs.find(q => q.l.length >= least) ?? packs.sort((a, b) => b.l.length - a.l.length)[0];
      if (!p) throw new Error('nobody here to fight');
      const a0 = Math.atan2(e.y - p.y, e.x - p.x);
      let at = null;
      for (let k = 0; k < 16 && !at; k++) {
        const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.4,
          x = p.x + Math.cos(a) * paces,
          y = p.y + Math.sin(a) * paces;
        if (g.level.nav.fits(x, y, 0.6) && g.level.nav.clearLine(x, y, p.x, p.y, 0.3)) at = { x, y };
      }
      qa.put(at?.x ?? p.x + paces, at?.y ?? p.y);
      for (const t of p.l) t.aggro = true;
      return p.l;
    },
    /** What the hero does in a fight: goes for the nearest with whatever `skills` allow, and is kept from dying. */
    fight(skills) {
      let mark = null;
      return g => {
        const I = g.ctl.i,
          u = g.u,
          w = g.w;
        u.hp = Math.max(u.hp, u.maxHp * 0.46);
        u.mp = Math.max(u.mp, u.maxMp * 0.35);
        I.assist = I.stand = false;
        I.mx = I.my = 0;
        I.goto = I.thing = null;
        if (!mark || mark.dead) mark = qa.foes(14)[0];
        I.hold = null;
        if (!mark) return;
        I.unit = mark.id;
        I.ax = mark.x;
        I.ay = mark.y;
        I.hold = skills.find(s => (u.cds[s] ?? 0) <= w.time) ?? 'strike';
      };
    },
    /** Fight until it is worth looking at: `n` of them within `r` paces, a few blows dealt, and one being struck now. Then a third of a second of it drawn. */
    async battle({ skills, n = 3, r = 6, blows = 3, max = 12 }) {
      const g = v.g,
        think = qa.fight(skills),
        me = g.u.id;
      let hits = 0;
      const ok = qa.sim(max * 60, () => {
        think(g);
        for (const e of g.w.events) if (e.t === 'hit' && e.src === me && !e.dot) hits++;
        return hits >= blows && qa.foes(r).length >= n && !!g.u.act && !g.u.act.fired;
      });
      await qa.draw(12, 1 / 30, think);
      return ok ? '' : `not quite the fight that was asked for (${hits} blows, ${qa.foes(r).length} near)`;
    },
    /** Where somebody is on the screen. */
    where: t => v.stage.toScreen(t.x, t.y, 1),

    /** Quests as they stand: { id: [state, count] }. 1 is under way, 2 is owed a reward, 3 is done with. */
    quests(q) {
      for (const id in q) v.g.ch.quests[id] = { s: q[id][0], n: q[id][1] ?? 0 };
    },
    /** A level, and the points that come with it spent on `learn`; the rest stays unspent. */
    grow(ch, lvl, learn = {}, spare = 0) {
      let n = lvl - 1 - spare;
      ch.lvl = lvl;
      ch.ap = 0;
      ch.attr = { str: lvl, dex: lvl, vit: lvl, spi: lvl };
      ch.sp = spare;
      for (const id in learn) {
        const k = Math.min(n, learn[id]);
        if (k > 0) {
          ch.skills[id] = (ch.skills[id] ?? 0) + k;
          n -= k;
        }
      }
      ch.sp += n;
      const act = Object.keys(ch.skills).filter(id => !skills.SKILLS[id]?.passive);
      ch.binds = ['strike', ...act, null, null, null, null, null].slice(0, 6);
      return ch;
    },
    wear(ch, il, l) {
      for (const s in l) ch.gear[s] = qa.item(il, l[s]);
      return ch;
    },
    /** The biggest crowd the furniture has to carry at once: three errands, an ill-omened leader, blessings, notices, a full Ember. */
    async busy() {
      const g = v.g,
        u = g.u,
        w = g.w;
      qa.quests({ warmground: [1, 7], silentbell: [1, 0], mothermarrow: [1, 0] });
      const l = qa.meet(4.2);
      const lead = g.spawnMonster(w, l[0].def, l[0].x, l[0].y, {
        rank: 2,
        omens: qa.OMENS.filter(o => ['cinder', 'leech', 'stone'].includes(o.id)).map(o => o.id),
        name: 'Gutterjaw the Unhurried',
        aggro: true,
      });
      lead.data.imm = ['fire', 'cold'];
      w.buff(u, { id: 'shrine', name: 'Shrine of Might', icon: 'shrine_might', dur: 75, mods: [['allPct', 35]] });
      w.buff(u, {
        id: 'rimecoat',
        name: 'Coat of Rime',
        icon: 'coatofrime',
        dur: 60,
        mods: [['armorPct', 20]],
        data: { l: 2 },
      });
      g.ch.ember = 100;
      g.ch.red = 1;
      g.ch.blue = 0;
      const said = await qa.battle({ skills: ['cinderbolt', 'rimeshard'], n: 3, r: 7, blows: 2 });
      lead.hp = Math.max(lead.hp, lead.maxHp * 0.62);
      lead.dead = false;
      w.poison?.(lead, u, 1, 3);
      return { said, lead: lead.id };
    },
    /** Three notices at once, which stay until the picture is taken however long that takes. */
    async notices() {
      const g = v.g,
        real = window.setTimeout;
      window.setTimeout = (f, ms, ...a) => (ms > 2000 ? 0 : real(f, ms, ...a));
      try {
        g.toast('Shrine of Might. You hit harder.', 'gold');
        g.toast('The bell at Saint Orison\u2019s Churchyard will answer you now', 'gold');
        g.toast('Your bag is full', 'bad');
        await qa.draw(1);
      } finally {
        window.setTimeout = real;
      }
    },
  });
  // from here on it moves when it is told to
  if (typeof v.step === 'function') v.stopped = true;
}

// ------------------------------------------------------------------ outside it
/** Open the page the way somebody would, and wait until the game is there. */
async function open(b, o) {
  const [w, h] = o.size,
    touch = !!o.touch;
  const c = await b.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: o.dpr ?? 1,
    hasTouch: touch,
    isMobile: touch,
    serviceWorkers: 'block',
  });
  c.setDefaultTimeout(60000);
  // nothing leaves this machine
  const home = new URL(url).host;
  await c.route(
    u => /^https?:$/.test(u.protocol) && u.host !== home,
    r => r.abort(),
  );
  await c.addInitScript(
    ([set, seed]) => {
      localStorage['sungrave:settings'] ??= JSON.stringify(set);
      // chance, but the same chance every time
      window.__seed = seed;
      Math.random = () => {
        let t = (window.__seed = (window.__seed + 0x6d2b79f5) | 0);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    [{ quality: o.quality ?? QUALITY, seen: o.hints ? ['walk', 'gate'] : SEEN, music: 0, sound: 0, ...o.set }, SEED],
  );
  if (o.nogl)
    await c.addInitScript(() => {
      const was = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (k, ...a) {
        return /webgl/.test(k) ? null : was.call(this, k, ...a);
      };
    });
  const p = await c.newPage();
  const err = [];
  p.on('pageerror', e => err.push(e.message));
  p.on(
    'console',
    m =>
      m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text()) && err.push(m.text().slice(0, 200)),
  );
  if (o.safe) {
    const [top, right, bottom, left] = o.safe;
    const cdp = await c.newCDPSession(p);
    await cdp
      .send('Emulation.setSafeAreaInsetsOverride', {
        insets: { top, right, bottom, left, topMax: top, bottomMax: bottom, leftMax: left, rightMax: right },
      })
      // an older browser: at least the game's own copies of them
      .catch(() =>
        p.addInitScript(
          ([t, r, b, l]) =>
            addEventListener('DOMContentLoaded', () =>
              document.head.append(
                Object.assign(document.createElement('style'), {
                  textContent: `body.compact{--st:${t}px!important;--sr:${r}px!important;--sb:${b}px!important;--sl:${l}px!important}`,
                }),
              ),
            ),
          o.safe,
        ),
      );
  }
  await p.goto(url, { waitUntil: 'commit' });
  const t = { p, c, err, w, h, touch };
  t.ready = async () => {
    await p.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 120000 });
    await p.evaluate(kit, SEED);
    await p.evaluate(() => window.qa.hold());
  };
  /** Run a function in the page. */
  t.js = (f, a) => p.evaluate(f, a);
  /** Press whatever says one of these things. False if nothing does. */
  t.press = async (...say) => {
    for (const s of say) {
      const e = p.getByRole('button', { name: s }).first();
      const q = (await e.count()) ? await e.boundingBox({ timeout: 10000 }).catch(() => null) : null;
      if (!q) continue;
      await p.waitForTimeout(80);
      const x = q.x + q.width / 2,
        y = q.y + q.height / 2;
      if (touch) await p.touchscreen.tap(x, y);
      else await p.mouse.click(x, y);
      await p.waitForTimeout(80);
      return true;
    }
    return false;
  };
  /** The page of a book, by its own door and then by its key. */
  t.page = async (id, key) => {
    const on = await t.js(id => {
      try {
        window.velnias.ui.open(id);
      } catch {
        /* the key, then */
      }
      return !!window.velnias.ui.isOpen?.(id);
    }, id);
    if (!on && key) await p.keyboard.press(key);
    await t.js(() => window.qa.draw(1));
  };
  /** Point at something, and wait for what it has to say. */
  t.point = async (name, wait = true) => {
    const e = p.getByRole('button', { name, exact: true }).first();
    const q = await e.boundingBox();
    if (!q) throw new Error(`"${name}" is not on the screen`);
    if (touch) await p.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2);
    else {
      await p.mouse.move(q.x + q.width / 2 - 6, q.y + q.height / 2 - 6);
      await p.mouse.move(q.x + q.width / 2, q.y + q.height / 2, { steps: 3 });
    }
    if (wait)
      await p
        .locator(touch ? '#tray:not([hidden]), .sheet' : '#tip:not([hidden]), [role=tooltip]:not([hidden])')
        .first()
        .waitFor({ state: 'visible', timeout: 5000 });
  };
  /** Point at somebody in the world. */
  t.aim = async id => {
    const q = await t.js(id => {
      const g = window.velnias.g,
        u = g.w.get(id);
      return u && window.qa.where(u);
    }, id);
    if (!q) return;
    if (!touch) await p.mouse.move(q.x, q.y, { steps: 2 });
    await t.js(
      id =>
        window.qa.draw(1).then(() => {
          if (window.velnias.input.touch) window.velnias.stage.hover = { k: 'unit', id };
          window.velnias.ui.hud.update(0.02, window.velnias.t);
        }),
      id,
    );
  };
  return t;
}

const DESK = [1366, 768],
  TALL = [390, 844],
  WIDE = [844, 390];
const phone = (size, more = {}) => ({
  size,
  touch: true,
  safe: size[0] < size[1] ? UPRIGHT : SIDEWAYS,
  dpr: 2,
  ...more,
});
const desk = (size = DESK, more = {}) => ({ size, ...more });
const sized = (list, run) => list.map(o => ({ ...o, run }));

/** Two saved heroes, one of whom can only die once. */
const heroes = () => {
  const { qa, velnias } = window;
  const a = qa.grow(qa.outfit(qa.newChar('Maren', 'amazon'), qa.r), 9, { splitshot: 4, coalshaft: 3, keeneye: 1 });
  a.zone = 'weald';
  a.time = 8100;
  const b = qa.grow(qa.outfit(qa.newChar('Godric', 'paladin', true), qa.r), 4, { litany: 2, charge: 1 });
  b.zone = 'churchyard';
  b.time = 2460;
  a.id = 'qa-maren';
  b.id = 'qa-godric';
  localStorage['sungrave:char:' + a.id] = JSON.stringify(a);
  localStorage['sungrave:char:' + b.id] = JSON.stringify(b);
  localStorage['sungrave:chars'] = JSON.stringify([a.id, b.id]);
  localStorage['sungrave:last'] = a.id;
  void velnias;
};
const settle = t => t.js(() => window.qa.draw(26, 0.1, null, 1));

/** A fight for one class on the first ground that has teeth. */
const firstFight = (cls, name, skills, learn, paces) => async (t, shot) => {
  await t.ready();
  const [said, id] = await t.js(
    async ([cls, name, skills, learn, paces]) => {
      const { qa, velnias } = window;
      const ch = qa.grow(qa.newChar(name, cls), 4, learn);
      await qa.play(ch, 'churchyard');
      qa.quests({ mothermarrow: [1, 0], silentbell: [1, 0] });
      qa.meet(paces);
      await qa.draw(2, 1 / 30, null, 0);
      qa.sim(4); // the world has to look round once to know who is about
      // long enough for whatever a new player is told in their first fight
      velnias.ui.hints?.reset?.();
      for (let i = 0; i < 32; i++) velnias.ui.update(0.1, (velnias.t += 0.1));
      const said = await qa.battle({ skills, n: 3, r: paces > 5 ? 8 : 4.5, blows: 3 });
      return [said, qa.foes(9)[0]?.id];
    },
    [cls, name, skills, learn, paces],
  );
  await t.aim(id);
  await shot();
  return said;
};

/** Everything a paladin of ten could be wearing, and what he is wondering about. */
const dressed = async t => {
  await t.ready();
  return t.js(async () => {
    const { qa } = window;
    const ch = qa.grow(qa.newChar('Godric', 'paladin'), 10, { litany: 5, charge: 2, bulwark: 1 }, 1);
    qa.r = new qa.r.constructor(77);
    const g = await qa.play(ch, 'moor');
    qa.wear(ch, 10, {
      weapon: { fam: 'sword', q: 2 },
      off: { fam: 'shield', q: 1 },
      head: { fam: 'head', q: 1 },
      chest: { fam: 'mail', q: 2 },
      hands: { fam: 'hands', q: 1 },
      belt: { fam: 'belt', q: 0 },
      feet: { fam: 'feet', q: 1 },
      neck: { fam: 'neck', q: 1 },
      ring1: { fam: 'ring', q: 1 },
      ring2: { fam: 'ring', q: 2 },
    });
    const two = qa.item(11, { fam: 'great', q: 2 }),
      ring = qa.item(11, { fam: 'ring', q: 2 }),
      late = qa.item(19, { fam: 'mace', q: 2 });
    ch.inv = [];
    for (const it of [
      two,
      ring,
      late,
      qa.item(9, { fam: 'plate', q: 0, sockets: 2 }),
      qa.makeRelic(qa.r, 9, undefined, 0),
      qa.makeKeep(qa.r, 9),
      qa.item(8, { fam: 'bow', q: 1 }),
      qa.item(10, { fam: 'neck', q: 1 }),
    ])
      qa.place(ch.inv, qa.INV_W, qa.INV_H, it);
    ch.gold = 1240;
    qa.hush(30);
    g.u.dirty = true;
    g.w.refresh(g.u);
    await qa.draw(4, 1 / 30, null, 1);
    return { two: two.name, ring: ring.name, late: late.name };
  });
};

const crowded = async (t, shot) => {
  await t.ready();
  const n = await t.js(async () => {
    const { qa, velnias } = window;
    const ch = qa.grow(qa.outfit(qa.newChar('Rowan', 'druid'), qa.r), 8, { landslip: 4, rend: 2 });
    const g = await qa.play(ch, 'churchyard');
    velnias.g.gather = 'off'; // they are to lie there and be looked at
    qa.meet(4);
    qa.hush(40);
    const u = g.u,
      a = { x: u.x + 2.3, y: u.y - 2.3 };
    const f = g.level.nav.nearestFree(a.x, a.y, 0.5, 4) ?? a;
    const drop = o => g.dropItem(f.x, f.y, o);
    for (const [fam, q] of [
      ['axe', 0],
      ['mail', 1],
      ['head', 0],
      ['bow', 1],
      ['shield', 0],
      ['ring', 2],
      ['robe', 1],
      ['great', 3],
      ['staff', 0],
      ['feet', 1],
      ['hands', 2],
    ])
      drop(qa.item(9, { fam, q }));
    drop(qa.item(14, { fam: 'belt', q: 4 }));
    drop(qa.makeRelic(qa.r, 9, undefined, 0));
    drop(qa.makeKeep(qa.r, 9));
    g.dropGold(f.x, f.y, 60);
    g.dropPhial(f.x, f.y);
    qa.sim(75);
    await qa.draw(26, 1 / 20);
    await velnias.stage.settled?.();
    await qa.draw(1);
    return g.w.items.filter(q => q.item).length;
  });
  if (n < 12) throw new Error(`only ${n} things on the ground`);
  await shot();
};

const crowdHud = async (t, shot) => {
  await t.ready();
  const o = await t.js(async () => {
    const { qa } = window;
    const ch = qa.grow(
      qa.outfit(qa.newChar('Septimus', 'sorcerer'), qa.r),
      8,
      { cinderbolt: 3, rimeshard: 2, winterring: 1, static: 1 },
      1,
    );
    await qa.play(ch, 'churchyard');
    return qa.busy();
  });
  await t.aim(o.lead);
  await t.js(() => window.qa.notices());
  await t.aim(o.lead);
  await shot();
  return o.said;
};

/** Somewhere in the second act, with several things promised to several people. */
const midway = async (t, zone) => {
  await t.ready();
  await t.js(async zone => {
    const { qa } = window;
    const ch = qa.grow(qa.outfit(qa.newChar('Ambrose', 'sorcerer'), qa.r), 12, {
      cinderbolt: 5,
      rimeshard: 3,
      coatofrime: 2,
    });
    ch.wps = ['lanthorn', 'churchyard', 'ossuary2', 'weald', 'fen'];
    ch.quests = { warmground: { s: 3, n: 0 }, silentbell: { s: 3, n: 1 }, mothermarrow: { s: 3, n: 1 } };
    ch.tomes = [0, 2];
    const g = await qa.play(ch, zone);
    qa.quests({ lampmoths: [2, 3], tenebrae: [1, 2], cantorhollin: [1, 0] });
    qa.hush(25);
    await qa.draw(3, 1 / 30, null, 0);
    void g;
  }, zone);
};
/** Two thirds of the road to the next place, seen as far as a lantern reaches, with a door home, a grave and a bell on it. */
const walked = t =>
  t.js(async () => {
    const { qa, velnias } = window;
    const g = velnias.g,
      L = g.level,
      e = L.entry,
      to = L.exits.find(x => !x.back) ?? L.exits[0];
    const road = L.nav.path(e.x, e.y, to.x, to.y, 0.35, 60000) ?? [e, to];
    const pts = [];
    road.forEach((q, i) => {
      const p = road[i - 1] ?? e,
        n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 2));
      for (let k = 1; k <= n; k++) pts.push({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n });
    });
    const far = pts.slice(0, Math.max(2, Math.floor(pts.length * 0.66)));
    if (L.waypoint) far.unshift(L.waypoint);
    for (const p of far) L.explore(p.x, p.y, 13, () => true);
    const at = k => far[Math.min(far.length - 1, Math.floor(far.length * k))];
    try {
      const a = at(0.55),
        b = at(0.8);
      g.portal = { zone: g.zone.id, x: a.x, y: a.y };
      g.ch.grave = { zone: g.zone.id, x: b.x, y: b.y, gold: 120, xp: 40, seed: g.seed };
      g.placePortal(g.w);
      g.placeGrave(g.w);
    } catch {
      /* a map without them is still a map */
    }
    const m = at(0.68);
    qa.put(m.x, m.y);
    qa.hush(25);
    await qa.draw(3, 1 / 30, null, 0);
    await velnias.stage.settled?.();
    await qa.draw(2);
  });

/** Frame times of the game as it runs, not as it is posed. */
const pace = quality => async (t, _shot, note) => {
  await t.ready();
  const m = await t.js(async quality => {
    const { qa, velnias } = window;
    const ch = qa.grow(qa.outfit(qa.newChar('Septimus', 'sorcerer'), qa.r), 8, { cinderbolt: 4, rimeshard: 3 });
    const g = await qa.play(ch, 'churchyard');
    qa.meet(4.5);
    // nobody dies of it: the same crowd from the first frame to the last
    const crowd = qa.foes(12);
    for (const q of crowd) q.maxHp = q.hp = 1e7;
    const think = qa.fight(['cinderbolt', 'rimeshard']),
      was = g.step;
    g.step = function (...a) {
      think(g);
      return was.apply(g, a);
    };
    qa.run();
    const span = async s => {
      const l = [],
        t0 = performance.now();
      let last = t0;
      while (last - t0 < s * 1000) {
        const now = await new Promise(r => requestAnimationFrame(r));
        if (l.length || now > last) l.push(now - last);
        last = now;
      }
      return l.slice(1);
    };
    await span(3); // shaders, first shadows, and `auto` finding its feet
    const l = (await span(6)).sort((a, b) => a - b);
    velnias.stopped = true;
    const gl = velnias.stage.e?.gl?.getContext?.() ?? document.createElement('canvas').getContext('webgl2');
    const x = gl.getExtension('WEBGL_debug_renderer_info');
    const of = (l, k) => +l[Math.min(l.length - 1, Math.floor(l.length * k))].toFixed(1),
      at = k => of(l, k);
    // The browser asks for the next picture whether or not the last one is finished, so the time between two of them says little where
    // drawing goes on elsewhere. This is the other half: one whole frame, waited for until a pixel of it can be read back.
    const cost = { whole: [], rules: [], screen: [] },
      px = new Uint8Array(4),
      step = g.step,
      upd = velnias.ui.update;
    let rules = 0,
      screen = 0;
    g.step = function (...a) {
      const t = performance.now(),
        v = step.apply(g, a);
      rules += performance.now() - t;
      return v;
    };
    velnias.ui.update = function (...a) {
      const t = performance.now(),
        v = upd.apply(velnias.ui, a);
      screen += performance.now() - t;
      return v;
    };
    for (let i = 0; i < 150; i++) {
      rules = screen = 0;
      const t = performance.now();
      velnias.step(velnias.last + 1000 / 60);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (i >= 30) {
        cost.whole.push(performance.now() - t);
        cost.rules.push(rules);
        cost.screen.push(screen);
      }
      if (i % 10 === 9) await new Promise(r => setTimeout(r));
    }
    for (const k in cost) cost[k].sort((a, b) => a - b);
    const half = {
      whole_ms: of(cost.whole, 0.5),
      whole_p95_ms: of(cost.whole, 0.95),
      rules_ms: of(cost.rules, 0.5),
      interface_ms: of(cost.screen, 0.5),
      interface_p95_ms: of(cost.screen, 0.95),
    };
    return {
      quality,
      tier: velnias.stage.tier,
      scale: velnias.stage.e?.dynScale,
      frames: l.length,
      median_ms: at(0.5),
      p95_ms: at(0.95),
      worst_ms: at(1),
      ...half,
      foes: crowd.length,
      renderer: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    };
  }, quality);
  note({ size: `${t.w}x${t.h}`, touch: t.touch, ...m, load: +os.loadavg()[0].toFixed(2) });
};

/** name: what to take, in which window. `tag` tells two pictures of one size apart. */
const VIEWS = {
  'boot-nogl': sized([desk(DESK, { nogl: true }), phone(TALL, { nogl: true })], async (t, shot) => {
    const said = await t.p
      .waitForFunction(() => /webgl/i.test(document.body.innerText) || document.querySelector('#boot.bad'), null, {
        timeout: 30000,
      })
      .then(
        () => true,
        () => false,
      );
    await t.js(() => document.fonts.ready.then(() => new Promise(r => setTimeout(r, 400))));
    await shot();
    if (!said) throw new Error('no word about WebGL on the screen');
  }),
  title: [
    ...sized([desk(DESK, { tag: 'empty' }), phone(TALL, { tag: 'empty' })], async (t, shot) => {
      await t.ready();
      await settle(t);
      await shot();
    }),
    ...sized([desk(DESK, { tag: 'heroes' }), phone(TALL, { tag: 'heroes' })], async (t, shot) => {
      await t.ready();
      await t.js(heroes);
      await t.p.reload({ waitUntil: 'commit' });
      await t.ready();
      await settle(t);
      await shot();
      if (!(await t.press(/everyone you have been/i, /grave plot/i, /heroes/i)))
        await t.js(() => window.velnias.title.show('list'));
      await settle(t);
      await shot('list');
      if (await t.press(/^forget/i, /^delete/i, /^remove/i)) {
        await t.js(() => window.qa.draw(1));
        await shot('forget');
      }
    }),
  ],
  'hero-select': sized([desk(), desk([1920, 1080]), phone(TALL), phone(WIDE)], async (t, shot) => {
    await t.ready();
    if (!(await t.press(/^begin$/i, /someone new/i, /new hero/i))) await t.js(() => window.velnias.title.show('pick'));
    await t.p
      .locator('input[type=text]')
      .first()
      .fill('Corisande')
      .catch(() => {});
    // out of the field again, or a phone would have its keyboard up
    await t.js(() => {
      document.activeElement?.blur?.();
      return window.qa.draw(30, 0.1, null, 1);
    });
    await shot();
  }),
  'first-fight': [
    {
      ...desk(DESK, { hints: true, tag: 'amazon' }),
      run: firstFight('amazon', 'Maren', ['splitshot'], { splitshot: 2, keeneye: 1 }, 6.5),
    },
    {
      ...desk(DESK, { hints: true, tag: 'barbarian' }),
      run: firstFight('barbarian', 'Hrolf', ['cleave'], { cleave: 2, ironhide: 1 }, 3),
    },
  ],
  'crowded-loot': sized([desk(), phone(WIDE)], crowded),
  compare: [
    ...sized([desk()], async (t, shot) => {
      const n = await dressed(t);
      await t.page('inv', 'i');
      for (const [tag, name] of [
        ['two-handed', n.two],
        ['ring', n.ring],
        ['too-high', n.late],
      ]) {
        await t.point(name);
        await shot(tag);
      }
    }),
    ...sized([phone(TALL)], async (t, shot) => {
      const n = await dressed(t);
      await t.page('inv', 'i');
      await shot('bag');
      await t.point(n.two);
      await shot('two-handed');
      const gone = () =>
        t.p
          .locator('#tray:not([hidden]), .sheet')
          .first()
          .waitFor({ state: 'hidden', timeout: 4000 })
          .then(
            () => true,
            () => false,
          );
      if (!(await t.press(/^leave it$/i, /^back$/i, /^cancel$/i)) || !(await gone())) {
        await t.p.keyboard.press('Escape');
        await gone();
      }
      await t.point(n.ring);
      const told = await t.p
        .locator('#tray:not([hidden]), .sheet')
        .first()
        .innerText()
        .catch(() => '');
      if (!told.toLowerCase().includes(n.ring.toLowerCase())) throw new Error(`the sheet is not about "${n.ring}"`);
      await shot('ring');
    }),
  ],
  'skill-panel': sized([desk(), phone(TALL)], async (t, shot) => {
    await t.ready();
    const n = await t.js(async () => {
      const { qa } = window;
      const ch = qa.grow(
        qa.outfit(qa.newChar('Maren', 'amazon'), qa.r),
        12,
        { splitshot: 3, coalshaft: 2, gore: 1, keeneye: 1 },
        4,
      );
      await qa.play(ch, 'moor');
      qa.hush(30);
      await qa.draw(2, 1 / 30, null, 1);
      return ch.sp;
    });
    await t.page('skill', 'k');
    await shot();
    const e = t.p.getByRole('button', { name: /^Coalshaft/ }).first(),
      q = await e.boundingBox();
    if (q) {
      if (t.touch) await e.tap();
      else await t.p.mouse.move(q.x + q.width / 2, q.y + q.height / 2, { steps: 3 });
      await t.p.waitForTimeout(150);
      await shot('one');
    }
    return n === 4 ? '' : `${n} points left, not 4`;
  }),
  'boss-warning': sized([desk()], async (t, shot) => {
    await t.ready();
    const said = await t.js(async () => {
      const { qa, velnias } = window;
      const ch = qa.grow(qa.outfit(qa.newChar('Hrolf', 'barbarian'), qa.r), 8, { cleave: 4, ironhide: 2, howl: 1 });
      const g = await qa.play(ch, 'ossuary2');
      qa.quests({ mothermarrow: [1, 0] });
      const b = g.w.units.find(u => u.boss),
        a = g.level.arena,
        e = g.level.entry;
      if (!b) throw new Error('no boss in the Undercroft');
      const d = Math.hypot(e.x - a.x, e.y - a.y);
      const away = n => qa.put(a.x + ((e.x - a.x) / d) * n, a.y + ((e.y - a.y) / d) * n);
      away(4);
      // she and the hero, and nobody else with warnings of their own
      g.w.units = g.w.units.filter(u => u === b || u.team !== 1);
      await qa.draw(3, 1 / 30, null, 0);
      await velnias.stage.settled?.();
      const calm = g => {
        g.u.hp = Math.max(g.u.hp, g.u.maxHp * 0.6);
        const I = g.ctl.i;
        I.hold = null;
        I.goto = I.thing = null;
        I.mx = I.my = 0;
      };
      // she stands up, says her line, and then something lights up on the floor
      const off = () => Math.hypot(b.x - g.u.x, b.y - g.u.y);
      const cast = () => b.act && g.w.events.some(e => e.t === 'warn' || e.t === 'warnLine');
      let t = 0;
      const ok = qa.sim(3000, () => {
        calm(g);
        if (++t < 150) return false;
        if (cast() && off() > 3.6) return true;
        // too close to see what is on the floor between the two: a few steps back
        if (off() < 3 && !b.act) {
          const w = Math.atan2(g.u.y - b.y, g.u.x - b.x) + 0.7;
          qa.put(b.x + Math.cos(w) * 7, b.y + Math.sin(w) * 7);
        }
        return false;
      });
      await qa.draw(11, 1 / 30, calm);
      return ok ? '' : 'no warning came';
    });
    if (said) throw new Error(said);
    await shot();
  }),
  journal: sized([desk(), phone(TALL)], async (t, shot) => {
    await midway(t, 'fen');
    await t.page('journal', 'j');
    await shot();
    if (
      await t.p
        .getByRole('tab', { name: /litanies/i })
        .first()
        .click({ timeout: 2000 })
        .then(
          () => true,
          () => false,
        )
    )
      await shot('litanies');
  }),
  map: sized([desk(), phone(TALL)], async (t, shot) => {
    await midway(t, 'weald');
    await walked(t);
    await t.js(async () => {
      window.velnias.ui.toggle('map');
      await window.qa.draw(2, 0.3);
    });
    await shot('full');
    await t.js(async () => {
      window.velnias.ui.toggle('map');
      window.velnias.ui.toggle('overlay');
      await window.qa.draw(2, 0.3);
    });
    await shot('overlay');
  }),
  'mobile-hud': sized([phone(TALL), phone([430, 932]), phone(WIDE)], crowdHud),
  ultrawide: sized([desk([2560, 1080]), desk([1920, 1080]), desk()], crowdHud),
  town: sized([desk()], async (t, shot) => {
    await t.ready();
    await t.js(async () => {
      const { qa, velnias } = window;
      const ch = qa.grow(qa.outfit(qa.newChar('Hrolf', 'barbarian'), qa.r), 9, { cleave: 4, felldrop: 2, ironhide: 2 });
      const g = await qa.play(ch, 'lanthorn');
      ch.gold = 860;
      for (const o of [
        { fam: 'axe', q: 1 },
        { fam: 'head', q: 0 },
        { fam: 'mail', q: 1 },
        { fam: 'ring', q: 2 },
        { fam: 'sword', q: 0 },
      ])
        qa.place(ch.inv, qa.INV_W, qa.INV_H, qa.item(8, o));
      const d = g.w.units.find(u => u.def === 'dunstan');
      if (d) qa.put(d.x + 1.3, d.y + 1.3);
      await qa.draw(3, 1 / 30, null, 0);
      await velnias.stage.settled?.();
      await qa.draw(14, 0.1);
    });
    await shot('street');
    await t.js(() => window.velnias.ui.pages.shop?.at?.('dunstan')).catch(() => {});
    if (!(await t.js(() => window.velnias.ui.isOpen?.('shop')))) {
      // by way of a word with him, then
      await t.js(async () => {
        const g = window.velnias.g,
          d = g.w.units.find(u => u.def === 'dunstan');
        g.ch.seenTips.push('met:dunstan');
        g.emit('talk', { npc: 'dunstan', u: d.id });
        await window.qa.draw(40, 0.1);
      });
      await t.press(/see his work/i, /trade/i);
    }
    await t.js(async () => {
      if (!window.velnias.ui.isOpen('inv')) window.velnias.ui.open('inv');
      await window.qa.draw(2);
    });
    await shot('trade');
    if (!(await t.js(() => window.velnias.ui.isOpen('shop')))) throw new Error('the counter would not open');
  }),
  frame: ['low', 'auto'].flatMap(q =>
    [desk(DESK, { quality: q, tag: q }), phone(WIDE, { quality: q, tag: q })].map(o => ({ ...o, run: pace(q) })),
  ),
};

// ------------------------------------------------------------------ one after another
const idOf = (v, o) => [v, o.tag, o.size.join('x')].filter(Boolean).join('-');
const all = Object.entries(VIEWS).flatMap(([v, l]) => l.map(o => ({ v, id: idOf(v, o), o })));
if (url === 'list') {
  console.log(all.map(q => q.id).join('\n'));
  process.exit(0);
}
const strange = names.filter(n => !all.some(q => q.v === n || q.id.startsWith(n)));
if (strange.length) console.log('no such view: ' + strange.join(', '));
const todo = all.filter(q => !names.length || names.some(n => q.v === n || q.id.startsWith(n)));
fs.mkdirSync(out, { recursive: true });
// told to stop: let the browser go first, and do not start the next one
process.once('SIGTERM', () => setTimeout(() => process.exit(143), 1500));
const frames = [];
let bad = strange.length;

async function take({ v, id, o }) {
  const t0 = Date.now(),
    made = [],
    secs = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
  let b,
    t,
    said = '';
  try {
    b = await start();
    t = await open(b, o);
    const shot = async (more = '') => {
      const f = [v, o.tag, more, o.size.join('x')].filter(Boolean).join('-') + '.png';
      await t.p.screenshot({ path: path.join(out, f), timeout: 60000 });
      made.push(f);
    };
    let clock;
    said = await Promise.race([
      o.run(t, shot, m => frames.push(m)),
      new Promise((_, no) => {
        clock = setTimeout(() => no(new Error('it took more than four minutes')), 240000);
      }),
    ]).finally(() => clearTimeout(clock));
    if (t.err.length)
      said = [said, 'the page complained: ' + [...new Set(t.err)].slice(0, 3).join(' | ')].filter(Boolean).join('; ');
    console.log(`ok    ${id}  ${made.join(', ')}  ${secs()}${said ? '  (' + said + ')' : ''}`);
  } catch (e) {
    bad++;
    console.log(
      `FAIL  ${id}  ${e.message
        .split('\n')
        .slice(0, 4)
        .map(l => l.trim())
        .join(' | ')
        .slice(0, 500)}${t?.err.length ? '; the page complained: ' + t.err[0] : ''}  ${made.join(', ')}  ${secs()}`,
    );
    await t?.p.screenshot({ path: path.join(out, `failed-${id}.png`), timeout: 20000 }).catch(() => {});
  } finally {
    await b?.close().catch(() => {});
  }
}
const line = todo.slice(),
  jobs = names.includes('frame') || !names.length ? 1 : Math.min(2, +(process.env.JOBS ?? 1) || 1);
await Promise.all(
  Array.from({ length: jobs }, async () => {
    while (line.length) await take(line.shift());
  }),
);
if (frames.length) {
  const o = {
    what: 'milliseconds between frames, six seconds of a fight, and what one whole frame costs (rules, interface, drawing) until it can be read back. SOFTWARE RENDERING on an emulated device: only good against another run of this on the same machine',
    machine: `${os.cpus()[0]?.model.trim()} x${os.cpus().length}`,
    frames,
  };
  fs.writeFileSync(path.join(out, 'frame.json'), JSON.stringify(o, null, 2) + '\n');
  console.log(JSON.stringify(o, null, 2));
}
console.log(bad ? `${bad} failed` : 'all taken');
process.exit(bad ? 1 : 0);
