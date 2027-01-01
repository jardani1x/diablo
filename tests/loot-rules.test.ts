import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BASES, loose, type Slot } from '../src/data/items';
import { fits, INV_H, INV_W, newChar, place, sizeOf, STASH_H, STASH_W, type Placed } from '../src/sim/character';
import { BOX_H, BOX_W } from '../src/sim/craft';
import { Game, outfit } from '../src/sim/game';
import { hollow, makeItem, makeKeep, makeRelic, sellPrice, type Item } from '../src/sim/loot';

const r = new Rng(77);
const thing = (fam: string, q: 0 | 1 | 2 = 1, il = 3): Item => {
  let i = makeItem(r, il, { fam: fam as Item['fam'], q });
  while (i.hol) i = makeItem(r, il, { fam: fam as Item['fam'], q });
  i.req = 1;
  return i;
};
const game = (cls: Parameters<typeof newChar>[1] = 'barbarian') => {
  const g = new Game(outfit(newChar('T', cls)), { stash: [], gold: 0 });
  g.enter('lanthorn', 'entry');
  g.ch.inv = [];
  return g;
};
const all = (g: Game): Item[] => {
  const c = g.ch;
  return [...c.inv, ...g.store.stash, ...g.box()]
    .map(p => p.it)
    .concat(
      Object.values(c.gear) as Item[],
      Object.values(c.swap) as Item[],
      Object.values(c.kit ?? {}) as Item[],
      g.sold.map(s => s.it),
      g.w.items.flatMap(q => (q.item ? [q.item] : [])),
    )
    .filter(Boolean);
};
const sound = (l: Placed[], W: number, H: number) =>
  l.every(p =>
    fits(
      l.filter(q => q !== p),
      W,
      H,
      p.it,
      p.x,
      p.y,
    ),
  );
const fill = (g: Game) => {
  while (place(g.ch.inv, INV_W, INV_H, thing('ring')));
};

describe('a full bag', () => {
  it('leaves things on the ground, and takes nothing off anybody', () => {
    const g = game();
    fill(g);
    const n = all(g).length,
      sword = thing('sword');
    g.w.items.push({ id: 1e6, x: g.u.x, y: g.u.y, t: 1, item: sword });
    g.pick(g.w.items.at(-1)!);
    expect(g.w.items.some(q => q.item === sword)).toBe(true);
    expect(g.unequip('weapon')).toBe(false);
    expect(all(g)).toHaveLength(n + 1);
  });
  it('a two-handed weapon that would leave a shield with nowhere to go stays in the bag', () => {
    const g = game(),
      shield = thing('shield'),
      sword = thing('sword'),
      maul = thing('maul');
    g.ch.gear.weapon = sword;
    g.ch.gear.off = shield;
    place(g.ch.inv, INV_W, INV_H, maul);
    fill(g);
    const was = all(g).length;
    const why = g.equip(maul);
    if (why) {
      expect(g.ch.gear.weapon).toBe(sword);
      expect(g.ch.gear.off).toBe(shield);
      expect(g.has(maul)).toBe(true);
    } else {
      expect(g.ch.gear.weapon).toBe(maul);
      expect(g.ch.gear.off).toBeUndefined();
      expect(g.has(shield) && g.has(sword)).toBe(true);
    }
    expect(all(g)).toHaveLength(was);
    expect(sound(g.ch.inv, INV_W, INV_H)).toBe(true);
  });
  it('and with room, both hands are emptied into the bag', () => {
    const g = game(),
      shield = thing('shield'),
      sword = thing('sword'),
      maul = thing('maul');
    g.ch.gear.weapon = sword;
    g.ch.gear.off = shield;
    place(g.ch.inv, INV_W, INV_H, maul);
    expect(g.equip(maul)).toBeNull();
    expect(g.ch.gear.weapon).toBe(maul);
    expect(g.ch.gear.off).toBeUndefined();
    expect(g.has(sword) && g.has(shield)).toBe(true);
    // and a shield afterwards takes the maul out of them again
    expect(g.equip(shield)).toBeNull();
    expect(g.ch.gear.off).toBe(shield);
    expect(g.ch.gear.weapon).toBeUndefined();
    expect(g.has(maul)).toBe(true);
  });
  it('a thing out of the coffin is worn only if there is room for what comes off, and otherwise stays there', () => {
    const g = game(),
      worn = thing('ring'),
      next = thing('ring');
    g.ch.gear.ring1 = worn;
    place(g.store.stash, STASH_W, STASH_H, next);
    expect(g.wearFrom(next, 'ring1')).toBeNull();
    expect(g.ch.gear.ring1).toBe(next);
    expect(g.has(worn)).toBe(true);
    place(g.store.stash, STASH_W, STASH_H, thing('mail'));
    fill(g);
    const mail = g.store.stash[0].it;
    expect(g.wearFrom(mail)).toBeTruthy();
    expect(g.store.stash.map(p => p.it)).toEqual([mail]);
  });
});

describe('the counter', () => {
  it('what you wear cannot be sold, nor what lies in the coffin or the box', () => {
    const g = game(),
      a = thing('ring'),
      b = thing('ring'),
      c = thing('ring');
    g.ch.gear.ring1 = a;
    place(g.store.stash, STASH_W, STASH_H, b);
    place(g.box(), BOX_W, BOX_H, c);
    const gold = g.ch.gold;
    for (const i of [a, b, c]) g.sell(i);
    expect(g.ch.gold).toBe(gold);
    expect([g.ch.gear.ring1, g.store.stash[0].it, g.box()[0].it]).toEqual([a, b, c]);
  });
  it('what was sold comes back for what was paid, once, and only until you leave', () => {
    const g = game(),
      it = thing('ring'),
      gold = g.ch.gold;
    place(g.ch.inv, INV_W, INV_H, it);
    g.sell(it);
    expect(g.ch.gold).toBe(gold + sellPrice(it));
    g.sell(it); // it is not ours any more
    expect(g.ch.gold).toBe(gold + sellPrice(it));
    expect(g.unsell(it)).toBe(true);
    expect(g.ch.gold).toBe(gold);
    expect(g.unsell(it)).toBe(false);
    expect(g.ch.inv.map(p => p.it)).toEqual([it]);
    g.sell(it);
    g.ch.gold = 0;
    expect(g.unsell(it)).toBe(false);
    g.ch.gold = 999;
    g.enter('moor', 'entry');
    g.enter('lanthorn', 'entry');
    expect(g.unsell(it)).toBe(false);
  });
  it('selling the plain things leaves everything better alone, and it can be had back', () => {
    const g = game(),
      plain = [thing('ring', 0), thing('belt', 1)],
      good = [
        thing('ring', 2),
        Object.assign(thing('sword', 0), { so: 2 }),
        makeRelic(r, 1, 'tooth', 0),
        makeKeep(r, 3, 'keep1'),
      ];
    for (const i of [...plain, ...good]) place(g.ch.inv, INV_W, INV_H, i);
    g.sellJunk();
    expect(g.ch.inv.map(p => p.it).sort((a, b) => a.id - b.id)).toEqual(good.sort((a, b) => a.id - b.id));
    for (const i of plain) expect(g.unsell(i)).toBe(true);
  });
});

describe('a drag', () => {
  it('that ends nowhere changes nothing', () => {
    const g = game(),
      a = thing('ring'),
      b = thing('mail');
    place(g.ch.inv, INV_W, INV_H, a);
    place(g.ch.inv, INV_W, INV_H, b);
    const was = JSON.stringify(g.ch.inv);
    expect(g.shift(b, 'inv', INV_W - 1, 0).ok).toBe(false);
    expect(g.shift(b, 'box', -1, 0).ok).toBe(false);
    expect(g.shift(thing('ring'), 'inv', 0, 0).ok).toBe(false);
    expect(JSON.stringify(g.ch.inv)).toBe(was);
  });
  it('done and done back again leaves everything where it was', () => {
    const g = game(),
      it = thing('mail');
    place(g.ch.inv, INV_W, INV_H, it);
    const { x, y } = g.ch.inv[0];
    expect(g.shift(it, 'stash', 4, 4).ok).toBe(true);
    expect(g.ch.inv).toHaveLength(0);
    expect(g.shift(it, 'inv', x, y).ok).toBe(true);
    expect(g.ch.inv).toEqual([{ it, x, y }]);
    expect(g.store.stash).toHaveLength(0);
  });
  it('onto one other thing trades places, onto two does not', () => {
    const g = game(),
      a = thing('ring'),
      b = thing('ring'),
      c = thing('mail');
    g.ch.inv = [
      { it: a, x: 0, y: 0 },
      { it: b, x: 5, y: 0 },
    ];
    expect(g.shift(a, 'inv', 5, 0)).toEqual({ ok: true, other: b });
    expect(g.ch.inv.find(p => p.it === b)).toEqual({ it: b, x: 0, y: 0 });
    g.ch.inv = [
      { it: a, x: 0, y: 0 },
      { it: b, x: 1, y: 0 },
      { it: c, x: 5, y: 0 },
    ];
    expect(g.shift(c, 'inv', 0, 0).ok).toBe(false);
  });
  it('from one finger to the other swaps the rings, and a sword does not go on a finger', () => {
    const g = game(),
      a = thing('ring'),
      b = thing('ring');
    g.ch.gear.ring1 = a;
    g.ch.gear.ring2 = b;
    expect(g.otherHand('ring1', 'ring2')).toBeNull();
    expect([g.ch.gear.ring1, g.ch.gear.ring2]).toEqual([b, a]);
    expect(g.otherHand('weapon', 'ring1')).toBeTruthy();
  });
});

describe('nothing is lost and nothing is doubled', () => {
  it('whatever is done, in whatever order', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const q = new Rng(seed),
        g = game(q.pick(['barbarian', 'sorcerer', 'assassin'] as const));
      const fams = [
        'ring',
        'neck',
        'sword',
        'maul',
        'shield',
        'mail',
        'head',
        'belt',
        'bow',
        'staff',
        'orb',
        'knife',
        'feet',
      ].filter(f => f in BASES);
      g.ch.gold = 1e6;
      g.ch.lvl = 5;
      for (let i = 0; i < 16; i++)
        place(
          g.ch.inv,
          INV_W,
          INV_H,
          q.chance(0.2)
            ? makeRelic(q, 1, 'tooth', 0)
            : q.chance(0.15)
              ? makeKeep(q, 3, 'keep1')
              : q.chance(0.1)
                ? hollow(thing(q.pick(fams), 1))
                : thing(q.pick(fams), q.int(0, 2) as 0 | 1 | 2),
        );
      let had = new Set(all(g));
      const slots: Slot[] = ['weapon', 'off', 'head', 'chest', 'hands', 'belt', 'feet', 'neck', 'ring1', 'ring2'];
      const any = () => q.pick(all(g));
      for (let step = 0; step < 260; step++) {
        const it = any(),
          op = q.int(0, 17),
          before = all(g),
          gold = g.ch.gold + g.store.gold;
        let gone: Item[] = [];
        if (op === 0) g.equip(it, q.chance(0.5) ? q.pick(slots) : undefined);
        else if (op === 1) g.unequip(q.pick(slots), q.int(-1, 9), q.int(-1, 4));
        else if (op === 2) g.toStash(it);
        else if (op === 3) g.fromStash(it);
        else if (op === 4) g.toBox(it);
        else if (op === 5) g.fromBox(it);
        else if (op <= 8) g.shift(it, q.pick(['inv', 'stash', 'box'] as const), q.int(-1, 10), q.int(-1, 11));
        else if (op === 9) g.wearFrom(it, q.chance(0.5) ? q.pick(slots) : undefined);
        else if (op === 10) g.otherHand(q.pick(slots), q.pick(slots));
        else if (op === 11) g.swapWeapons();
        else if (op === 12) g.discard(it);
        else if (op === 13) {
          const l = g.w.items.find(k => k.item === it);
          if (l) g.pick(l);
        } else if (op === 14 && g.sold.length < 40) g.sell(it);
        else if (op === 15) g.unsell(it);
        else if (op === 16) g.coffinGold(q.chance(0.5));
        else if (op === 17 && it.relic) {
          const host = any();
          if (g.has(it) && !g.setRelic(host, it)) gone = [it]; // it is in the host now
        }
        const now = all(g);
        // everything is in exactly one place
        expect(new Set(now).size, `seed ${seed} step ${step} op ${op}: twice`).toBe(now.length);
        for (const i of gone) had.delete(i);
        expect(new Set(now), `seed ${seed} step ${step} op ${op}: ${before.length} to ${now.length}`).toEqual(had);
        if (op !== 14 && op !== 15) expect(g.ch.gold + g.store.gold).toBe(gold);
        expect(
          sound(g.ch.inv, INV_W, INV_H) && sound(g.store.stash, STASH_W, STASH_H) && sound(g.box(), BOX_W, BOX_H),
          `seed ${seed} step ${step} op ${op}: lying across each other`,
        ).toBe(true);
        for (const s of slots) {
          const w = g.ch.gear[s];
          if (w) expect(loose(w.fam)).toBe(false);
        }
        had = new Set(now);
      }
    }
  });
  it('and a drop is worth its size: nothing in the bag hangs over the edge', () => {
    const g = game();
    for (let i = 0; i < 60; i++) place(g.ch.inv, INV_W, INV_H, thing(['mail', 'maul', 'ring', 'head'][i % 4]));
    for (const p of g.ch.inv) expect(p.x + sizeOf(p.it)[0] <= INV_W && p.y + sizeOf(p.it)[1] <= INV_H).toBe(true);
  });
});

describe('the first errand home', () => {
  it('one thing compared and worn, one put by, the phials filled, and back to the very spot', () => {
    const g = game();
    g.enter('moor', 'entry');
    g.u.invuln = 1e6;
    const wear = thing('head'),
      keep = thing('neck'),
      w = g.w,
      spot = { x: g.u.x, y: g.u.y };
    g.ch.gold = 500;
    g.ch.red = 0;
    // with something there already, nothing goes on by itself
    g.ch.gear.head = thing('head');
    g.ch.gear.neck = thing('neck');
    for (const it of [wear, keep]) {
      w.items.push({ id: it.id, x: g.u.x, y: g.u.y, t: 1, item: it });
      g.interact({ k: 'item', id: it.id });
    }
    expect(g.has(wear) && g.has(keep)).toBe(true);
    const lying = thing('mail');
    w.items.push({ id: lying.id, x: g.u.x + 3, y: g.u.y, t: 1, item: lying, left: true });
    // the comparison touches nothing
    const was = JSON.stringify([g.ch.gear, g.ch.inv]);
    expect(g.preview(wear)!.slot).toBe('head');
    expect(JSON.stringify([g.ch.gear, g.ch.inv])).toBe(was);
    expect(g.equip(wear)).toBeNull();
    g.castPortal();
    for (let i = 0; i < 120 && !g.portal; i++) g.step(1 / 60);
    const near = () => g.w.objs.find(o => o.kind === 'portal')!;
    g.interact({ k: 'obj', id: near().id });
    expect(g.inTown).toBe(true);
    expect(g.toStash(keep)).toBe(true);
    expect(g.refill()).toBe(true);
    expect(g.ch.red).toBeGreaterThan(0);
    g.interact({ k: 'obj', id: near().id });
    // the same moor, as it was left, and not the way in
    expect(g.w).toBe(w);
    expect(Math.hypot(g.u.x - spot.x, g.u.y - spot.y)).toBeLessThan(4);
    expect(w.items.some(q => q.item === lying)).toBe(true);
    expect(g.ch.gear.head).toBe(wear);
    expect(g.store.stash.map(p => p.it)).toEqual([keep]);
    expect(all(g).filter(i => i === keep || i === wear || i === lying)).toHaveLength(3);
  });
});
