import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { CALLINGS } from '../src/data/callings';
import { CLASS_IDS, SLIP, type ClassId } from '../src/data/classes';
import { SKILLS, TIER_LEVEL } from '../src/data/skills';
import { type Char, newChar, rankParts, skillRank } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { makeItem } from '../src/sim/loot';
import type { Item } from '../src/sim/loot';
import type { Slot } from '../src/data/items';
import { setRite } from '../src/sim/rules';
import type { Stat } from '../src/sim/stats';
import type { GameEvent, Unit } from '../src/sim/types';
import type { App } from '../src/app';
import { DEFAULTS, okChar } from '../src/save';
import { Hints } from '../src/ui/hints';
import { LAST, LESSONS } from '../src/ui/lessons';
import { tally } from '../src/ui/rule';

const load = (ch: Char) => {
  const g = new Game(ch, { stash: [], gold: 0 }, 11);
  g.start();
  return g;
};
const begin = (cls: ClassId) => load(outfit(newChar('T', cls), new Rng(11)));

/** On the moor, with these waiting where they are put (as steps right and down from the hero), and nobody else about. */
const meet = (g: Game, at: [number, number][], o: { def?: string; lvl?: number; tough?: boolean } = {}): Unit[] => {
  if (g.inTown) g.enter('moor', 'entry');
  const w = g.w,
    u = g.u;
  // somewhere with room around it
  const clear = (x: number, y: number) =>
    at.every(([dx, dy]) => w.level.open(Math.floor(x + dx), Math.floor(y + dy)) && w.sees(x, y, x + dx, y + dy));
  let spot: [number, number] | null = clear(u.x, u.y) ? [u.x, u.y] : null;
  for (let r = 1; r < 30 && !spot; r++)
    for (let a = 0; a < 6.28 && !spot; a += 0.3) {
      const x = Math.floor(u.x + Math.cos(a) * r) + 0.5,
        y = Math.floor(u.y + Math.sin(a) * r) + 0.5;
      if (w.level.open(Math.floor(x), Math.floor(y)) && clear(x, y)) spot = [x, y];
    }
  expect(spot, 'room to fight in').toBeTruthy();
  w.teleport(u, ...spot!);
  for (const t of w.units) if (t.team === 1) t.dead = t.noCorpse = true;
  const out = at.map(([dx, dy]) => {
    const t = g.spawnMonster(w, o.def ?? 'gravewoken', u.x + dx, u.y + dy, { aggro: true });
    t.x = t.px = u.x + dx;
    t.y = t.py = u.y + dy;
    if (o.lvl) t.lvl = o.lvl;
    if (o.tough) t.maxHp = t.hp = t.data.baseHp = 5000;
    return t;
  });
  g.step();
  return out;
};
/** Uses one skill on somebody until `till` says so or the time is up. Everything that happened comes back. */
const use = (g: Game, id: string, t: Unit, till: (l: GameEvent[]) => boolean, secs = 10, free = true): GameEvent[] => {
  const I = g.ctl.i,
    all: GameEvent[] = [];
  g.w.events.length = 0;
  for (let i = 0; i < secs * 60; i++) {
    I.unit = t.id;
    I.ax = t.x;
    I.ay = t.y;
    if (free) g.u.mp = g.u.maxMp;
    if (!g.u.act) I.press.push('skill:' + id);
    g.step();
    all.push(...g.w.events.splice(0));
    if (till(all)) break;
  }
  return all;
};
const rest = (g: Game, secs: number) => {
  for (let i = 0; i < secs * 60; i++) g.step();
};
const still = (l: Unit[]) => l.forEach(t => (t.stun = 1e6));
const mark = (t: Unit, id: string) => t.buffs.find(b => b.id === id);
const struck = (l: GameEvent[], id: string) => new Set(l.filter(e => e.t === 'hit' && e.sk === id).map(e => e.u));

describe('the two parts of a rank', () => {
  it('keeps what was learned apart from what is worn', () => {
    const g = begin('sorcerer'),
      ch = g.ch;
    ch.skills.cinderbolt = 3;
    const tree = SKILLS.cinderbolt.tree;
    const ring = makeItem(new Rng(5), 10, { fam: 'ring', q: 1 })!;
    ring.mods = [
      ['skAll', 1],
      [`skT${tree}` as Stat, 2],
    ];
    ring.req = 1;
    expect(rankParts(ch, g.u.st, 'cinderbolt')).toEqual({ base: 3, gear: 0 });
    ch.gear.ring1 = ring;
    g.u.dirty = true;
    g.step();
    expect(rankParts(ch, g.u.st, 'cinderbolt')).toEqual({ base: 3, gear: 3 });
    // nothing learned, nothing lent; and the plain blow is always one
    expect(rankParts(ch, g.u.st, 'rimeshard')).toEqual({ base: 0, gear: 0 });
    expect(rankParts(ch, g.u.st, 'strike')).toEqual({ base: 1, gear: 0 });
    for (const id of ['cinderbolt', 'rimeshard', 'strike']) {
      const p = rankParts(ch, g.u.st, id);
      expect(p.base + p.gear).toBe(skillRank(ch, g.u.st, id));
    }
    delete ch.gear.ring1;
    g.u.dirty = true;
    g.step();
    expect(rankParts(ch, g.u.st, 'cinderbolt')).toEqual({ base: 3, gear: 0 });
  });
});

/** What the page with the six coffins promises (data/callings.ts), played. */
describe('the first move of each class', () => {
  it('has a word for each of them', () => {
    for (const c of CLASS_IDS) expect(CALLINGS[c].promise && CALLINGS[c].opening).toBeTruthy();
  });

  it('Amazon: three arrows into a pack, and every hit on one of them counts for more', () => {
    const g = begin('amazon');
    const l = meet(
      g,
      [
        [7, 0],
        [7, 0.8],
        [7, -0.8],
      ],
      { tough: true },
    );
    still(l);
    const e = use(g, 'splitshot', l[0], q => struck(q, 'splitshot').size === 3, 4);
    expect(e.filter(q => q.t === 'shoot').length).toBeGreaterThan(0);
    expect(l.every(t => mark(t, 'quarry'))).toBe(true);
    use(g, 'strike', l[0], () => (mark(l[0], 'quarry')?.stacks ?? 0) >= 5);
    expect(tally(g)).toMatchObject({ name: 'Quarry', marks: [5, 5], hot: true });
    l[0].hp = 1;
    use(g, 'strike', l[0], () => l[0].dead);
    expect(mark(g.u, 'fedhunter')).toBeTruthy();
    // and marks close by themselves
    rest(g, 6.2);
    expect(tally(g).marks).toEqual([0, 5]);
  });

  it('Sorcerer: the coal bursts among them and leaves them burning; cold on top of it is steam', () => {
    const g = begin('sorcerer');
    const l = meet(
      g,
      [
        [5, 0],
        [5.6, 0.9],
        [5.6, -0.9],
      ],
      { tough: true },
    );
    still(l);
    use(g, 'cinderbolt', l[0], q => struck(q, 'cinderbolt').size > 1, 4);
    expect(l.filter(t => mark(t, 'burn')).length).toBeGreaterThan(1);
    expect(tally(g)).toMatchObject({ word: 'Burning', more: 'A second element would react' });
    g.ch.lvl = 2;
    g.ch.sp = 1;
    expect(g.learn('rimeshard')).toBe(true);
    expect(tally(g).more).toBe('Cold makes it Scald');
    const e = use(g, 'rimeshard', l[0], q => q.some(x => x.t === 'conj'), 4);
    const c = e.find(x => x.t === 'conj')!;
    expect(c.k).toBe('scald');
    expect(tally(g, { k: c.k, t: g.w.time })).toMatchObject({ word: 'Scald', hot: true });
    // it is told for a moment, and then it is over
    expect(tally(g, { k: c.k, t: g.w.time - 5 }).word).not.toBe('Scald');
  });

  it('Barbarian: one swing takes them all, adds Fury for each, and Fury is worth having until it cools', () => {
    const g = begin('barbarian');
    const l = meet(
      g,
      [
        [1.3, 0],
        [0.9, 1],
        [0.9, -1],
      ],
      { tough: true },
    );
    still(l);
    const e = use(g, 'cleave', l[0], q => struck(q, 'cleave').size === 3, 4);
    expect(struck(e, 'cleave').size).toBe(3);
    expect(g.u.data.fury).toBeGreaterThanOrEqual(15);
    const speed = g.w.haste(g.u);
    use(g, 'cleave', l[0], () => g.u.data.fury >= 60);
    rest(g, 0.1);
    expect(g.w.haste(g.u)).toBeGreaterThan(speed);
    expect(tally(g).word).toBe('Hot');
    for (const t of l) t.dead = true;
    const f = g.u.data.fury;
    rest(g, 3.5);
    expect(g.u.data.fury).toBe(f);
    rest(g, 2);
    expect(g.u.data.fury).toBeLessThan(f);
    expect(tally(g).word).toBe('Cooling');
  });

  it('Paladin: three strikes in one go; a Rite burns whoever is inside the ring, and the last one lingers', () => {
    const g = begin('paladin');
    let l = meet(g, [[1.2, 0]], { tough: true });
    still(l);
    const e = use(g, 'litany', l[0], q => q.filter(x => x.t === 'hit' && x.sk === 'litany').length >= 3, 2);
    expect(e.filter(x => x.t === 'act' && x.id === 'litany').length).toBe(1);
    expect(tally(g)).toMatchObject({ word: 'None lit', more: 'Learned from level 2' });
    g.ch.lvl = 4;
    g.ch.sp = 2;
    expect(g.learn('riteembers')).toBe(true);
    // one inside, one well outside, and not a blow struck
    l = meet(
      g,
      [
        [3, 0],
        [9, 0],
      ],
      { tough: true },
    );
    still(l);
    rest(g, 2);
    expect(l[0].hp).toBeLessThan(l[0].maxHp);
    expect(l[1].hp).toBe(l[1].maxHp);
    expect(tally(g)).toMatchObject({ name: 'Embers', word: '1 inside' });
    g.learn('ritevigil');
    setRite(g.w, g.u, 'ritevigil');
    g.step();
    expect(tally(g).name).toBe('Vigil');
    expect(tally(g).more).toBe('Embers lingers, 6s, at half');
    rest(g, 6.2);
    expect(tally(g)).toMatchObject({ word: 'On you', more: 'And on friends inside the ring' });
  });

  it('Druid: the boulder goes through all of them; the wolf comes with 20% for five seconds', () => {
    const g = begin('druid');
    let l = meet(
      g,
      [
        [3, 0],
        [4.5, 0],
        [6, 0],
      ],
      { tough: true },
    );
    still(l);
    const x = l.map(t => t.x);
    const e = use(g, 'landslip', l[0], q => struck(q, 'landslip').size === 3, 4);
    expect(struck(e, 'landslip').size).toBe(3);
    rest(g, 0.3);
    expect(l.some((t, i) => Math.abs(t.x - x[i]) > 0.05)).toBe(true);
    g.ch.lvl = 2;
    g.ch.sp = 1;
    expect(g.learn('rend')).toBe(true);
    l = meet(g, [[1.2, 0]], { tough: true });
    still(l);
    expect(tally(g).name).toBe('Own skin');
    use(g, 'rend', l[0], q => struck(q, 'rend').size > 0, 3);
    expect(g.u.form).toBe('wolf');
    expect(mark(g.u, 'freshskin')).toMatchObject({
      dur: 5,
      mods: [
        ['allPct', 20],
        ['ms', 8],
      ],
    });
    expect(tally(g)).toMatchObject({ name: 'Wolf', hot: true });
    rest(g, 5.2);
    expect(tally(g).hot).toBeFalsy();
    // the hillside asks for hands again
    use(g, 'landslip', l[0], q => struck(q, 'landslip').size > 0, 3);
    expect(g.u.form).toBe('human');
    expect(mark(g.u, 'freshskin')).toBeTruthy();
  });

  it('Assassin: a Thread with every second cut, and Fan of Knives spends them', () => {
    const g = begin('assassin');
    const l = meet(g, [[1.1, 0]], { tough: true });
    still(l);
    let e = use(g, 'twinfangs', l[0], () => (g.u.data.threads ?? 0) >= 3, 6);
    const cuts = e.filter(x => x.t === 'hit' && x.sk === 'twinfangs').length;
    expect(cuts).toBeGreaterThanOrEqual(6);
    expect(tally(g)).toMatchObject({ marks: [3, 5], more: `+${3 * SLIP}% to slip a blow` });
    // they hold for nine seconds, and then come off one at a time
    rest(g, 9.1);
    expect(g.u.data.threads).toBe(2);
    g.ch.lvl = 4;
    g.ch.sp = 1;
    expect(g.learn('fanofknives')).toBe(true);
    expect(tally(g).more).toBe('Fan of Knives: 16 knives, +28% damage');
    const before = g.w.projs.length;
    e = use(g, 'fanofknives', l[0], q => q.some(x => x.t === 'cut'), 3);
    expect(e.find(x => x.t === 'cut')!.n).toBe(2);
    expect(g.w.projs.length - before).toBe(16);
    expect(g.u.data.threads).toBe(0);
    // Last Rites at nobody spends nothing, and says nothing of having spent it
    g.ch.lvl = 22;
    g.ch.sp = 1;
    expect(g.learn('lastrites')).toBe(true);
    g.bind(2, 'lastrites');
    g.u.data.threads = 4;
    g.u.data.threadT = 9;
    expect(tally(g).more).toBe('Last Rites: +152% damage');
    l[0].dead = true;
    e = use(g, 'lastrites', l[0], q => q.some(x => x.t === 'swing'), 3);
    expect(e.some(x => x.t === 'swing')).toBe(true);
    expect(e.some(x => x.t === 'cut')).toBe(false);
    expect(g.u.data.threads).toBe(4);
    const [t] = meet(g, [[1.1, 0]], { tough: true });
    still([t]);
    e = use(g, 'lastrites', t, q => q.some(x => x.t === 'cut'), 4);
    expect(e.find(x => x.t === 'cut')!.n).toBe(4);
  });
});

// ---------------------------------------------------------------- how a hero grows
type Build = { lvl: number; skills: Record<string, number>; gear?: string[]; main: string };
/** Early: what a first evening leads to. Late: another tree altogether, with other things in the hands if it asks for them. */
const BUILDS: Record<ClassId, { early: Build; late: Build }> = {
  amazon: {
    early: { lvl: 9, skills: { splitshot: 6, coalshaft: 2 }, main: 'splitshot' },
    late: { lvl: 24, skills: { gore: 12, stormcast: 6, keeneye: 5 }, gear: ['spear'], main: 'gore' },
  },
  sorcerer: {
    early: { lvl: 9, skills: { cinderbolt: 5, rimeshard: 3 }, main: 'cinderbolt' },
    late: { lvl: 24, skills: { static: 10, forkedtongue: 8, winterring: 5 }, main: 'forkedtongue' },
  },
  barbarian: {
    early: { lvl: 9, skills: { cleave: 6, ironhide: 2 }, main: 'cleave' },
    late: { lvl: 24, skills: { howl: 5, thunderthroat: 12, weaponcraft: 6 }, main: 'thunderthroat' },
  },
  paladin: {
    early: { lvl: 9, skills: { litany: 4, riteembers: 4 }, main: 'litany' },
    late: { lvl: 24, skills: { sunlance: 12, hallowedground: 6, ritenoon: 5 }, main: 'sunlance' },
  },
  druid: {
    early: { lvl: 9, skills: { landslip: 5, rend: 3 }, main: 'landslip' },
    late: { lvl: 24, skills: { rend: 8, maul: 10, thickblood: 5 }, main: 'maul' },
  },
  assassin: {
    early: { lvl: 9, skills: { twinfangs: 5, fanofknives: 3 }, main: 'twinfangs' },
    late: { lvl: 24, skills: { firepot: 8, arclantern: 6, reaperswheel: 9 }, main: 'reaperswheel' },
  },
};
/** Learns it a point at a time, the way the skill page does, so that nothing is learned before its level. */
const grow = (g: Game, b: Build) => {
  const ch = g.ch;
  ch.lvl = b.lvl;
  ch.sp = b.lvl - 1;
  ch.ap = 0;
  for (const id in b.skills) {
    expect(TIER_LEVEL[SKILLS[id].tier], id).toBeLessThanOrEqual(b.lvl);
    while ((ch.skills[id] ?? 0) < b.skills[id]) expect(g.learn(id), id).toBe(true);
  }
  g.u.dirty = true;
  g.w.refresh(g.u);
};
/** Still somebody who can go out there: standing, with life, mana and a blow that lands, and able to kill one of their own level. */
const viable = (g: Game, id: string) => {
  const u = g.u,
    st = u.st;
  for (const v of [u.maxHp, u.maxMp, u.hp, u.speed, ...u.wdmg, g.w.haste(u)])
    expect(v > 0 && Number.isFinite(v)).toBe(true);
  for (const k in st) if (typeof st[k as Stat] === 'number') expect(Number.isFinite(st[k as Stat]), k).toBe(true);
  u.hp = u.maxHp;
  const [t] = meet(g, [[1.6, 0]], { lvl: g.ch.lvl });
  u.mp = u.maxMp;
  use(g, id, t, () => t.dead || u.dead, 25, false);
  expect(u.dead, `${g.ch.cls} lives, with ${id}`).toBe(false);
  expect(t.dead, `${g.ch.cls} kills one of level ${g.ch.lvl} with ${id}`).toBe(true);
};
const arm = (g: Game, fam: string, slot: Slot = 'weapon', mods: Item['mods'] = []) => {
  const it = makeItem(new Rng(7), g.ch.lvl, { fam: fam as never, q: 0, sockets: 0 });
  it.req = 1;
  it.mods = mods;
  g.ch.gear[slot] = it;
  g.u.dirty = true;
  g.w.refresh(g.u);
  return it;
};

describe.each(CLASS_IDS)('%s, from the first evening on', cls => {
  const { early, late } = BUILDS[cls];
  const start = Object.keys(newChar('T', cls).skills)[0];

  it('is worth playing fresh, specialised early, and changed late', () => {
    const g = begin(cls);
    viable(g, start);
    const e = begin(cls);
    grow(e, early);
    viable(e, early.main);
    const l = begin(cls);
    l.ch.lvl = late.lvl;
    if (late.gear) {
      delete l.ch.gear.off;
      for (const f of late.gear) arm(l, f);
    }
    grow(l, late);
    viable(l, late.main);
  });

  it('shows what was learned apart from what is worn, and gives back what is taken off', () => {
    const g = begin(cls),
      ch = g.ch;
    grow(g, early);
    const ids = Object.keys(early.skills);
    const bare = Object.fromEntries(ids.map(id => [id, rankParts(ch, g.u.st, id)]));
    for (const id of ids) expect(bare[id]).toEqual({ base: early.skills[id], gear: 0 });
    const hp = g.u.maxHp;
    arm(g, 'ring', 'ring1', [
      ['skAll', 2],
      ['life', 30],
    ]);
    for (const id of ids) expect(rankParts(ch, g.u.st, id)).toEqual({ base: early.skills[id], gear: 2 });
    expect(g.u.maxHp).toBeGreaterThan(hp);
    delete ch.gear.ring1;
    g.u.dirty = true;
    g.w.refresh(g.u);
    for (const id of ids) expect(rankParts(ch, g.u.st, id)).toEqual(bare[id]);
    expect(g.u.maxHp).toBe(hp);
    expect(g.u.hp).toBeLessThanOrEqual(hp);
    // even with nothing on at all
    ch.gear = {};
    g.u.dirty = true;
    g.w.refresh(g.u);
    expect(g.u.wdmg[0]).toBeGreaterThan(0);
    expect(ch.skills).toEqual({ ...early.skills, [start]: Math.max(1, early.skills[start] ?? 0) });
  });

  it('changes weapons in the middle of it and comes back to the same', () => {
    const g = begin(cls);
    grow(g, early);
    const dmg = [...g.u.wdmg],
      w = g.ch.gear.weapon,
      off = g.ch.gear.off;
    g.ch.swap = { weapon: makeItem(new Rng(9), 1, { fam: cls === 'barbarian' ? 'mace' : 'great', q: 0, sockets: 0 }) };
    g.swapWeapons();
    g.w.refresh(g.u);
    expect(g.ch.gear.weapon).not.toBe(w);
    expect(g.ch.gear.off).toBeUndefined();
    viable(g, 'strike');
    g.swapWeapons();
    g.w.refresh(g.u);
    expect([g.ch.gear.weapon, g.ch.gear.off]).toEqual([w, off]);
    if (g.u.form !== 'wolf') expect(g.u.wdmg.map(v => +v.toFixed(6))).toEqual(dmg.map(v => +v.toFixed(6)));
  });

  it('can think better of it: every point comes back, and the first skill stays', () => {
    const g = begin(cls);
    grow(g, early);
    g.ch.gold = 1e6;
    const n = Object.values(g.ch.skills).reduce((a, b) => a + b, 0) + g.ch.sp;
    expect(g.respec()).toBe(true);
    expect(g.ch.skills).toEqual({ [start]: 1 });
    expect(g.ch.sp).toBe(n - 1);
    expect(g.ch.binds.slice(0, 2)).toEqual(['strike', start]);
    viable(g, start);
    // and spends them on something else entirely
    g.ch.lvl = late.lvl;
    if (late.gear) for (const f of late.gear) (delete g.ch.gear.off, arm(g, f));
    grow(g, late);
    viable(g, late.main);
  });

  it('is let in from an older save that knows nothing of what came later', () => {
    const g = begin(cls);
    grow(g, early);
    const old = JSON.parse(JSON.stringify(g.ch)) as Partial<Char> & Record<string, unknown>;
    for (const k of ['pin', 'clues', 'box', 'boxed', 'kit', 'rite', 'fallen']) delete old[k];
    expect(okChar(old)).toBe(true);
    const h = load(old as Char);
    expect(h.ch.skills).toEqual(g.ch.skills);
    for (const id in early.skills) expect(rankParts(h.ch, h.u.st, id)).toEqual({ base: early.skills[id], gear: 0 });
    expect(() => tally(h)).not.toThrow();
    viable(h, early.main);
  });
});

// ---------------------------------------------------------------- the lessons
/** The advice that is not about a class. */
const SAID = [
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
  'relic',
  'mend',
];
/** As much of the game around a lesson as a lesson can see. Every line put up is kept. */
const pupil = (g: Game, set: Partial<typeof DEFAULTS> = {}, o: { pad?: boolean; compact?: boolean } = {}) => {
  const lines: { head: string; text: string }[] = [];
  let up = '';
  const app = {
    g,
    compact: !!o.compact,
    input: { pad: !!o.pad },
    // everything that is not a lesson has been said long ago
    set: { ...DEFAULTS, keys: {}, seen: [...SAID], ...set },
    keepSettings() {},
    audio: { ui() {} },
    ui: {
      modal: false,
      anyOpen: false,
      hud: {
        titled: false,
        covered: false,
        hint: { classList: { toggle() {} } },
        tip(text: string, head = '') {
          up = text;
          if (text) lines.push({ head, text });
        },
      },
    },
  };
  const hints = new Hints(app as unknown as App);
  return {
    app,
    lines,
    hints,
    get up() {
      return up;
    },
    /** So much time, with something to do in every step of it. */
    run(secs: number, act: (() => void) | null = null, till: () => boolean = () => false) {
      for (let i = 0; i < secs * 60 && !till(); i++) {
        act?.();
        g.u.mp = g.u.maxMp;
        g.step();
        for (const e of g.w.events.splice(0)) hints.event(e);
        hints.update(1 / 60);
      }
    },
    use(id: string, t: Unit) {
      return () => {
        const I = g.ctl.i;
        I.unit = t.id;
        I.ax = t.x;
        I.ay = t.y;
        if (!g.u.act) I.press.push('skill:' + id);
      };
    },
    seen: (id: string) => app.set.seen.includes(id),
  };
};

describe('the advice about wounds that close by themselves', () => {
  it('waits until the fighting is over, and is given once', () => {
    const g = begin('barbarian');
    g.ch.lvl = 30;
    meet(g, [[4, 0]])[0].dead = true;
    const p = pupil(g, { seen: SAID.filter(q => q !== 'mend') });
    g.u.hp = g.u.maxHp * 0.5;
    g.u.data.fought = g.w.time;
    p.run(4);
    expect(p.lines).toEqual([]);
    p.run(4);
    expect(p.up).toMatch(/closing by themselves/);
    p.run(30);
    expect(p.seen('mend')).toBe(true);
    expect(p.lines.length).toBe(1);
  });
});

describe('a lesson of the class', () => {
  it('has names of its own, and something to say to a mouse, a finger and a pad', () => {
    expect(new Set(LESSONS.map(q => q.id)).size).toBe(LESSONS.length);
    for (const cls of CLASS_IDS) {
      const g = begin(cls),
        mine = LESSONS.filter(q => q.cls === cls);
      grow(g, BUILDS[cls].early);
      expect(mine.length).toBeGreaterThan(1);
      for (const q of mine)
        for (const by of [0, 1, 2] as const) {
          const s = q.say(g, { ...DEFAULTS, keys: { skill: 'KeyZ' } }, by);
          expect(s.length, q.id).toBeGreaterThan(20);
          expect(s.length, q.id).toBeLessThan(190);
          expect(s, q.id).not.toMatch(/undefined|NaN|!/);
          if (by !== 0) expect(s, q.id).not.toMatch(/ button\)|press [A-Z]\b/);
        }
    }
  });

  const firsts: [ClassId, string, [number, number][], number][] = [
    ['amazon', 'strike', [[5, 0]], 3],
    ['sorcerer', 'cinderbolt', [[5, 0]], 1],
    ['barbarian', 'cleave', [[1.2, 0]], 0],
    ['paladin', 'litany', [[1.2, 0]], 0],
    ['druid', 'landslip', [[4, 0]], 0],
    ['assassin', 'twinfangs', [[1.1, 0]], 0],
  ];
  it.each(firsts)('%s: is given in the first fight, learned by doing it, and never given again', (cls, skill, at) => {
    const g = begin(cls),
      first = LESSONS.find(q => q.cls === cls)!;
    const [t] = meet(g, at, { tough: true });
    still([t]);
    const p = pupil(g);
    p.run(3.2);
    expect(p.lines.length).toBe(1);
    expect(p.up).toBe(first.say(g, p.app.set, 0));
    expect(p.seen(first.id)).toBe(false);
    // the fight goes on under it
    const at0 = g.w.time;
    p.run(12, p.use(skill, t), () => p.seen(first.id));
    expect(p.seen(first.id), 'learned').toBe(true);
    expect(g.w.time).toBeGreaterThan(at0);
    expect(p.up).toBe(first.well(g, null));
    // the last word goes away by itself
    p.run(9);
    expect(p.lines.filter(l => l.text === first.say(g, p.app.set, 0)).length).toBe(1);
    // nothing that comes later was ticked off on the way without a word
    expect(
      LESSONS.filter(
        q =>
          q.cls === cls &&
          q !== first &&
          p.seen(q.id) &&
          !p.lines.some(l => l.text === q.say(g, p.app.set, 0) || l.text === q.well(g, null)),
      ),
    ).toEqual([]);
    // and a second hero of the class is not told
    const again = pupil(g, { seen: p.app.set.seen });
    again.run(6);
    expect(again.lines.some(l => l.text === first.say(g, p.app.set, 0))).toBe(false);
  });

  it('waits until somebody has been told how to strike, and then the advice names the keys as they are', () => {
    const g = begin('assassin');
    still(meet(g, [[1.1, 0]], { tough: true }));
    const p = pupil(g, { seen: SAID.filter(q => q !== 'strike') });
    p.run(3);
    expect(p.lines).toEqual([
      { head: '', text: 'Click on an enemy to strike, and hold to keep at it. The right button is Twin Fangs.' },
    ]);
    p.run(16);
    expect(p.lines[1]).toMatchObject({ head: 'Threads' });
    g.u.hp = g.u.maxHp * 0.4;
    const q = pupil(g, { seen: SAID.filter(q => q !== 'phial'), keys: { red: 'KeyG' } });
    q.run(3);
    expect(q.up).toBe(
      'The sun is your life, and it is going down. G drinks a red phial. Agnes fills them again, in town.',
    );
  });

  it('is not given to somebody who switched advice off, or who has been at it for a while', () => {
    const g = begin('barbarian');
    still(meet(g, [[1.2, 0]], { tough: true }));
    const off = pupil(g, { hints: false });
    off.run(5);
    expect(off.lines).toEqual([]);
    expect(off.seen('barbarian:fury')).toBe(false);
    g.ch.lvl = LAST + 1;
    const old = pupil(g);
    old.run(5);
    expect(old.lines).toEqual([]);
  });

  it('is taken down by a page or a death without being used up, and is used up by having stood there', () => {
    const g = begin('barbarian');
    still(meet(g, [[1.2, 0]], { tough: true }));
    const p = pupil(g);
    p.run(3);
    expect(p.up).not.toBe('');
    p.app.ui.modal = true;
    p.run(0.1);
    expect(p.up).toBe('');
    expect(p.seen('barbarian:fury')).toBe(false);
    p.app.ui.modal = false;
    p.run(2);
    expect(p.up).not.toBe('');
    // in a low window the name of an enemy may lie over it: nobody has read it yet
    p.app.ui.hud.covered = true;
    p.run(30);
    expect(p.seen('barbarian:fury')).toBe(false);
    expect(p.up).not.toBe('');
    p.app.ui.hud.covered = false;
    p.run(21);
    expect(p.seen('barbarian:fury')).toBe(true);
    expect(p.up).toBe('');
  });

  it('teaches the rest of the rule once there is a skill for it', () => {
    // Sorcerer: a second element, and what the two do
    let g = begin('sorcerer');
    let [t] = meet(g, [[5, 0]], { tough: true });
    still([t]);
    let p = pupil(g, { seen: [...SAID, 'sorcerer:burn'] });
    g.ch.lvl = 2;
    g.ch.sp = 1;
    p.run(4);
    expect(p.lines).toEqual([]); // not in the middle of a fight
    t.dead = true;
    p.run(1);
    expect(p.up).toContain('Rimeshard');
    g.learn('rimeshard');
    p.run(0.1);
    expect(p.seen('sorcerer:second')).toBe(true);
    [t] = meet(g, [[5, 0]], { tough: true });
    still([t]);
    p.run(11);
    expect(p.up).toContain('One element first');
    p.run(6, p.use('cinderbolt', t), () => !!mark(t, 'burn'));
    p.run(6, p.use('rimeshard', t), () => p.seen('sorcerer:react'));
    expect(p.up).toMatch(/^Scald/);

    // Assassin: what a finisher costs
    g = begin('assassin');
    [t] = meet(g, [[1.1, 0]], { tough: true });
    still([t]);
    g.ch.lvl = 4;
    g.ch.sp = 1;
    g.learn('fanofknives');
    p = pupil(g);
    p.run(12, p.use('twinfangs', t), () => (g.u.data.threads ?? 0) >= 3);
    p.run(12, null, () => p.up.includes('spends every Thread'));
    expect(p.up).toContain('Fan of Knives (1)');
    g.u.data.threads = 3;
    p.run(3, p.use('fanofknives', t), () => p.seen('assassin:cut'));
    expect(p.up).toMatch(/^3 spent/);

    // Paladin: the ring, and what lingers
    g = begin('paladin');
    [t] = meet(g, [[8, 0]], { tough: true });
    still([t]);
    g.ch.lvl = 4;
    g.ch.sp = 2;
    g.learn('riteembers');
    p = pupil(g, { seen: [...SAID, 'paladin:ground', 'paladin:rite'] });
    p.run(3);
    expect(p.up).toContain('The ring on the ground');
    g.w.teleport(t, g.u.x + 2, g.u.y);
    p.run(0.2);
    expect(p.seen('paladin:ring')).toBe(true);
    p.run(12, null, () => p.up === '');
    g.learn('ritevigil');
    setRite(g.w, g.u, 'ritevigil');
    p.run(3, null, () => p.up !== '');
    expect(p.up).toContain('lingers');

    // Druid: a blow struck in a fresh skin
    g = begin('druid');
    [t] = meet(g, [[1.2, 0]], { tough: true });
    still([t]);
    g.ch.lvl = 2;
    g.ch.sp = 1;
    g.learn('rend');
    p = pupil(g, { seen: [...SAID, 'druid:hill', 'druid:learn'] });
    p.run(3);
    expect(p.up).toContain('Rend (1)');
    p.run(3, p.use('rend', t), () => p.seen('druid:fresh'));
    expect(p.up).toContain('Fresh Skin');
  });
});
