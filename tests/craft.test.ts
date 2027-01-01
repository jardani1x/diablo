import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { AFFIXES, BASES, GEAR, KEEP_ROOM, KEEPS } from '../src/data/items';
import { MONSTERS } from '../src/data/monsters';
import { RESTLESS, restlessNow, ZONES } from '../src/data/zones';
import { INV_H, INV_W, keepsIn, MAX_LEVEL, newChar, place, sizeOf, xpNext } from '../src/sim/character';
import { BOX_H, BOX_W, RECIPES, recipeFor } from '../src/sim/craft';
import { Game, outfit } from '../src/sim/game';
import { hollow, Item, itemMods, makeItem, makeKeep, makeNail, makeRelic, rollDrops, sellPrice } from '../src/sim/loot';
import { framesFor, pace, quicken, STAT_TEXT } from '../src/sim/stats';

const game = (seed = 5) => {
  const g = new Game(outfit(newChar('T', 'barbarian'), new Rng(seed)), { stash: [], gold: 0 }, seed);
  g.start();
  return g;
};
const near = (g: Game) => {
  const m = g.w.units.find(u => u.team === 1 && !u.dead && !u.boss)!;
  g.u.x = m.x - 0.8;
  g.u.y = m.y;
  return m;
};

describe('speed in steps', () => {
  it('lasts a whole number of frames, and never longer for more speed', () => {
    let last = 99;
    for (let v = -40; v <= 200; v++) {
      const f = framesFor(0.8, quicken(v));
      expect(Number.isInteger(f)).toBe(true);
      expect(f).toBeLessThanOrEqual(last);
      last = f;
    }
    expect(framesFor(0.8, 1)).toBe(20);
  });
  it('says truly how much more is needed for the next step', () => {
    for (const v of [0, 7, 20, 45, 90]) {
      const p = pace(0.8, v);
      expect(framesFor(0.8, quicken(v + p.more!))).toBeLessThan(p.now);
      expect(framesFor(0.8, quicken(v + p.more! - 1))).toBe(p.now);
    }
  });
});

describe('special blows', () => {
  const blow = (k: 'crush' | 'deadly' | 'wound') => {
    const g = game();
    g.enter('moor', 'entry');
    const m = near(g);
    const w = g.w;
    m.maxHp = m.hp = 100000;
    m.st.evade = m.st.block = 0;
    g.u.st.crit = 0;
    g.u.st.critDmg = 0;
    const plain = m.hp;
    w.hit(g.u, m, { phys: 100 }, { melee: true, noReact: true });
    const base = plain - m.hp;
    m.hp = 100000;
    g.u.st[k] = 1000;
    let sum = 0;
    for (let i = 0; i < 200; i++) {
      m.hp = 100000;
      w.hit(g.u, m, { phys: 100 }, { melee: true, noReact: true });
      sum += 100000 - m.hp;
    }
    return { base, mean: sum / 200, m, w };
  };
  it('a crushing blow takes a share of the life left, capped at three in four', () => {
    const { base, mean } = blow('crush');
    expect(mean - base).toBeGreaterThan(100000 * 0.2 * 0.62);
    expect(mean - base).toBeLessThan(100000 * 0.2 * 0.88);
  });
  it('a deadly strike doubles the plain part, three times in four at most', () => {
    const { base, mean } = blow('deadly');
    expect(mean / base).toBeGreaterThan(1.6);
    expect(mean / base).toBeLessThan(1.9);
  });
  it('a wound keeps bleeding', () => {
    const { m, w } = blow('wound');
    m.hp = 100000;
    for (let i = 0; i < 60; i++) w.step(1 / 30);
    expect(m.hp).toBeLessThan(100000);
  });
});

describe('immunity', () => {
  it('stops the element, not the rest, and a nail gets a third of it through', () => {
    const g = game();
    g.enter('moor', 'entry');
    const m = near(g);
    m.maxHp = m.hp = 100000;
    m.st.evade = m.st.block = 0;
    g.u.st.crit = 0;
    m.data.imm = ['fire'];
    const lost = (d: object) => {
      m.hp = 100000;
      g.w.hit(g.u, m, d, { noReact: true, spell: true });
      return 100000 - m.hp;
    };
    expect(lost({ fire: 500 })).toBe(0);
    const cold = lost({ cold: 500 });
    expect(cold).toBeGreaterThan(0);
    g.u.st.brkF = 1;
    expect(lost({ fire: 500 })).toBeGreaterThan(0);
    expect(lost({ fire: 500 })).toBeLessThan(500 * 0.6);
  });
  it('comes only on the last night, and never to a boss', () => {
    const count = (night: number) => {
      const g = game(3);
      g.ch.nights = 2;
      g.ch.night = night;
      g.ch.lvl = 60;
      g.enter('fen', 'entry');
      return { n: g.w.units.filter(u => u.data.imm?.length).length, boss: g.w.units.some(u => u.boss && u.data.imm) };
    };
    expect(count(0).n).toBe(0);
    expect(count(1).n).toBe(0);
    expect(count(2).n).toBeGreaterThan(0);
    expect(count(2).boss).toBe(false);
  });
  it('always leaves every kind of creature something to be hurt by', () => {
    for (const d of Object.values(MONSTERS))
      expect(Object.values(d.res ?? {}).filter(v => v! >= 100).length, d.name).toBeLessThan(4);
  });
});

describe('keepsakes', () => {
  it('work from the bag, up to the room there is for them, and not above your level', () => {
    const g = game(),
      r = new Rng(9),
      ch = g.ch;
    ch.inv = [];
    ch.lvl = 40;
    for (let i = 0; i < 12; i++) place(ch.inv, INV_W, INV_H, makeKeep(r, 30, 'keep2'));
    expect(keepsIn(ch).reduce((a, k) => a + BASES[k.fam].h, 0)).toBe(KEEP_ROOM);
    const k = makeKeep(r, 50, 'keep1');
    k.mods = [['life', 50]];
    ch.inv = [];
    g.w.refresh(g.u);
    const was = g.u.maxHp;
    place(ch.inv, INV_W, INV_H, k);
    k.req = 41;
    g.w.refresh(g.u);
    expect(g.u.maxHp).toBe(was);
    k.req = 40;
    g.w.refresh(g.u);
    expect(g.u.maxHp).toBeGreaterThan(was);
  });
  it('always remember something, and every nail costs something', () => {
    const r = new Rng(4);
    for (let i = 0; i < 400; i++) expect(makeKeep(r, 1 + (i % 90)).mods.length).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) expect(makeNail(r, 60, i).mods.some(m => m[1] < -30)).toBe(true);
  });
  it('cannot be worn, drilled, or rolled as gear', () => {
    expect(GEAR.some(f => KEEPS.includes(f))).toBe(false);
    const g = game(),
      k = makeKeep(new Rng(2), 10);
    expect(g.addSocket(k)).toBeTruthy();
    expect(g.recast(k)).toBeTruthy();
  });
});

describe('the box', () => {
  const r = new Rng(12);
  const tooth = () => makeRelic(r, 1, 'tooth', 0);
  const gear = (q: 0 | 1 | 2, il = 20) => {
    let i = makeItem(r, il, { fam: 'sword', q, sockets: 0 });
    while (i.hol) i = makeItem(r, il, { fam: 'sword', q, sockets: 0 });
    return i;
  };
  const sets: Record<string, () => Item[]> = {
    three: () => [tooth(), tooth(), tooth()],
    again: () => [gear(2), tooth(), tooth(), tooth()],
    wrought: () => [gear(1), tooth(), makeKeep(r, 10)],
    raise: () => [gear(2, 5), tooth(), tooth()],
    open: () => [gear(0), tooth(), tooth()],
    rings: () => [0, 1, 2].map(() => makeItem(r, 10, { fam: 'ring', q: 1 })),
    necks: () => [0, 1, 2].map(() => makeItem(r, 10, { fam: 'neck', q: 1 })),
    keeps: () => [0, 1, 2].map(() => makeKeep(r, 10, 'keep1')),
    field: () => [Object.assign(makeItem(r, 1, { fam: 'staff', q: 0 }), { tier: 0 }), makeRelic(r, 1, 'skull', 0)],
  };
  it('has one answer for each thing written in the lid, and no two fit the same things', () => {
    for (const q of RECIPES)
      for (let i = 0; i < 20; i++) {
        const l = sets[q.id]();
        expect(
          RECIPES.filter(x => x.fits(l, 40)).map(x => x.id),
          q.id,
        ).toEqual([q.id]);
      }
  });
  it('gives something whole that fits back in, and swallows what went in', () => {
    for (const q of RECIPES.filter(x => x.id !== 'field'))
      for (let i = 0; i < 30; i++) {
        const g = game(i),
          l = sets[q.id]();
        g.ch.lvl = 40;
        for (const it of l) expect(place(g.box(), BOX_W, BOX_H, it), q.id).toBe(true);
        expect(g.shut(), q.id).toBe(null);
        expect(g.box().length).toBe(1);
        const out = g.box()[0].it;
        for (const [s, v] of itemMods(out)) {
          expect(Number.isFinite(v), q.id + s).toBe(true);
          expect((STAT_TEXT as Record<string, string>)[s], s).toBeTruthy();
        }
        expect(sellPrice(out)).toBeGreaterThan(0);
        if (q.id === 'three') expect(out.relic!.g).toBe(1);
        if (q.id === 'raise') expect(out.dmg![1]).toBeGreaterThan(l[0].dmg![1]);
        if (q.id === 'wrought') expect(out.q).toBe(5);
      }
  }, 30_000); // (it builds a few hundred whole games: seconds on a busy machine)
  it('does nothing to things that mean nothing', () => {
    const g = game(),
      it = gear(1);
    place(g.box(), BOX_W, BOX_H, it);
    expect(recipeFor([it], 40)).toBe(null);
    expect(g.shut()).toBeTruthy();
    expect(g.box()[0].it).toBe(it);
  });
  it('opens the lower field, in town, once there has been a morning', () => {
    const g = game();
    const put = () => {
      g.ch.box = [];
      for (const i of sets.field()) place(g.box(), BOX_W, BOX_H, i);
    };
    put();
    expect(g.shut()).toBeTruthy();
    g.ch.nights = 1;
    expect(g.shut()).toBe(null);
    const o = g.w.objs.find(o => o.data.to === 'lowerfield')!;
    g.u.x = o.x;
    g.u.y = o.y + 1;
    g.interact({ k: 'obj', id: o.id } as never);
    for (let i = 0; i < 90 && g.zone.id !== 'lowerfield'; i++) g.step(1 / 30);
    expect(g.zone.id).toBe('lowerfield');
    expect(g.w.units.filter(u => u.def === 'turnip').length).toBeGreaterThan(60);
  });
});

describe('hollow things', () => {
  it('are stronger, and no smith will touch them', () => {
    const it = hollow(Object.assign(makeItem(new Rng(1), 20, { fam: 'sword', q: 1, sockets: 0 }), { dmg: [10, 20] }));
    expect(it.dmg).toEqual([14, 28]);
    const g = game();
    g.ch.gold = 1e6;
    expect(g.addSocket(it)).toBeTruthy();
    expect(g.recast(it)).toBeTruthy();
  });
});

describe('getting tired', () => {
  it('running spends it, standing gives it back, and an empty chest walks', () => {
    const g = game();
    g.enter('moor', 'entry');
    for (const m of g.w.units) if (m.team === 1) m.dead = true;
    const D = g.u.data,
      full = D.stamMax;
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) (g as unknown as { breathe(d: number): void }).breathe(1 / 30);
    };
    g.u.moving = true;
    tick(300);
    expect(D.stam).toBeLessThan(full);
    for (let i = 0; i < 3000 && !D.winded; i++) tick(1);
    expect(D.winded).toBe(true);
    expect(D.walk).toBe(true);
    g.u.moving = false;
    tick(300);
    expect(D.stam).toBe(full);
    expect(D.walk).toBe(false);
    g.tireless = true;
    g.u.moving = true;
    tick(3000);
    expect(D.stam).toBe(full);
  });
});

describe('the watchman', () => {
  it('fights better with what they are given, and gives it all back', () => {
    const g = game();
    g.ch.gold = 1e6;
    g.ch.lvl = 20;
    g.hire('watch_pike');
    const m = g.w.units.find(u => u.data.hire)!;
    const was = [m.wdmg[1], m.armorBase];
    const spear = Object.assign(makeItem(new Rng(3), 20, { fam: 'spear', q: 1, sockets: 0 }), {
      req: 1,
      dmg: [200, 300] as [number, number],
    });
    const mail = Object.assign(makeItem(new Rng(3), 20, { fam: 'head', q: 1, sockets: 0 }), { req: 1 });
    for (const it of [spear, mail]) {
      expect(place(g.ch.inv, INV_W, INV_H, it)).toBe(true);
      expect(g.arm(it)).toBe(null);
    }
    expect(m.wdmg[1]).toBeGreaterThan(was[0] * 1.5);
    expect(m.armorBase).toBeGreaterThan(was[1]);
    expect(g.ch.inv.some(p => p.it === spear)).toBe(false);
    expect(g.arm(Object.assign(makeItem(new Rng(3), 5, { fam: 'bow', q: 0 }), { req: 1 }))).toBeTruthy();
    g.release();
    expect(g.ch.inv.some(p => p.it === spear) || g.w.items?.some((i: { item?: Item }) => i.item === spear)).toBe(true);
    expect(g.ch.hire).toBe(null);
  });
});

describe('restless ground', () => {
  it('moves every hour, goes everywhere in time, and rises to meet you', () => {
    const seen = new Set<string>();
    for (let h = 0; h < 200; h++) {
      const z = restlessNow(h * 3600000);
      seen.add(z);
      expect(ZONES[z]).toBeTruthy();
      expect(z).not.toBe(restlessNow((h + 1) * 3600000));
    }
    expect(seen.size).toBe(RESTLESS.length);
    const g = game();
    expect(g.restless()).toBe(null);
    g.ch.nights = 1;
    g.ch.lvl = 70;
    expect(g.areaLevel(ZONES[g.restless()!])).toBe(72);
  });
});

describe('the long climb', () => {
  it('goes to ninety-nine without a hole in it', () => {
    expect(MAX_LEVEL).toBe(99);
    for (let l = 1; l < MAX_LEVEL; l++) {
      expect(Number.isFinite(xpNext(l))).toBe(true);
      expect(xpNext(l + 1)).toBeGreaterThan(xpNext(l));
    }
  });
  it('every affix there is has words', () => {
    for (const a of AFFIXES) for (const s of a.s) expect(STAT_TEXT[s], a.id).toBeTruthy();
    const r = new Rng(8);
    let keeps = 0;
    for (let i = 0; i < 4000; i++)
      for (const it of rollDrops(r, 50, 1, 0, 'druid' as never) as Item[]) if (KEEPS.includes(it.fam)) keeps++;
    expect(keeps).toBeGreaterThan(100);
  });
});

describe('nothing is lost and nothing is doubled', () => {
  it('through six thousand careless hands, in the bag, the box, the coffin, on the watchman and on yourself', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = game(seed),
        r = new Rng(seed * 77),
        ch = g.ch;
      ch.lvl = 40;
      ch.gold = 1e9;
      g.enter('lanthorn', 'entry');
      const all = (): Item[] =>
        [
          ...ch.inv.map(p => p.it),
          ...g.box().map(p => p.it),
          ...g.store.stash.map(p => p.it),
          ...(Object.values(ch.gear) as Item[]),
          ...(Object.values(ch.swap) as Item[]),
          ...(Object.values(ch.kit ?? {}) as Item[]),
          ...g.w.items.flatMap(q => (q.item ? [q.item] : [])),
        ].filter(Boolean);
      for (let i = 0; i < 26; i++)
        place(
          ch.inv,
          INV_W,
          INV_H,
          r.chance(0.35)
            ? makeRelic(r, 0, 'tooth', 1)
            : r.chance(0.3)
              ? makeKeep(r, 20)
              : makeItem(r, 20, { fam: r.pick(['bow', 'spear', 'staff', 'head', 'mail', 'ring', 'neck', 'sword']) }),
        );
      const kinds = ['watch_pike', 'watch_bow', 'watch_candle'];
      let had = new Set(all());
      for (let n = 0; n < 500; n++) {
        const any = r.pick([...had]),
          what = r.int(0, 10);
        let made = 0;
        const bag = ch.inv.map(p => p.it),
          suits = bag.filter(i => g.kitSlot(i));
        if (what === 0) {
          if (r.chance(0.3)) g.hire(r.pick(kinds));
        } else if (what === 1) {
          if (r.chance(0.15)) g.release();
        } else if (what === 2) g.arm(suits.length && r.chance(0.8) ? r.pick(suits) : any);
        else if (what === 3) g.disarm(r.pick(['weapon', 'head', 'chest'] as const));
        else if (what <= 5) g.toBox(any);
        else if (what === 6) g.fromBox(any);
        else if (what === 7) g.toStash(any);
        else if (what === 8) g.fromStash(any);
        else if (what === 9 && g.has(any)) g.equip(any);
        else if (what === 10) {
          for (const p of g.box().slice()) g.fromBox(p.it);
          const same = (f: (i: Item) => boolean) =>
              ch.inv
                .map(p => p.it)
                .filter(f)
                .slice(0, 3),
            a = same(i => i.fam === 'ring'),
            b = same(i => i.fam === 'neck'),
            c = same(i => !!i.relic);
          for (const i of r.pick([a, b, c])) g.toBox(i);
          const l = g.box().map(p => p.it),
            q = g.recipe();
          if (q && q.id !== 'field' && g.shut() === null) {
            made = 1;
            for (const i of l) had.delete(i);
            for (const p of g.box()) had.add(p.it);
          }
        }
        const now = all();
        expect(new Set(now).size, `doubled by ${what}, seed ${seed}, step ${n}`).toBe(now.length);
        expect(now.length, `lost by ${what}, seed ${seed}, step ${n}, made ${made}`).toBe(had.size);
        had = new Set(now);
      }
      for (const [l, W, H] of [
        [ch.inv, INV_W, INV_H],
        [g.box(), BOX_W, BOX_H],
      ] as const) {
        const used = new Set<string>();
        for (const p of l) {
          const [w, h] = sizeOf(p.it);
          for (let x = p.x; x < p.x + w; x++)
            for (let y = p.y; y < p.y + h; y++) {
              expect(x < W && y < H && !used.has(x + ',' + y)).toBe(true);
              used.add(x + ',' + y);
            }
        }
      }
    }
  });
});
