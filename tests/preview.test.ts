import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { type ClassId, CLASS_IDS } from '../src/data/classes';
import { SETS } from '../src/data/items';
import { SKILLS } from '../src/data/skills';
import { type Char, INV_H, INV_W, newChar, place, sheet } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { type Item, makeItem, rollItem, slotsFor } from '../src/sim/loot';
import { homeOf } from '../src/sim/preview';

const hero = (cls: ClassId, lvl: number, seed: number) => {
  const ch = outfit(newChar('T', cls), new Rng(seed));
  ch.lvl = lvl;
  const mine = Object.keys(SKILLS)
    .filter(id => SKILLS[id].cls === cls && !SKILLS[id].passive && !SKILLS[id].aura)
    .slice(0, 4);
  mine.forEach((id, i) => {
    ch.skills[id] = 1 + i;
    ch.binds[i + 1] = id;
  });
  const g = new Game(ch, { stash: [], gold: 0 }, seed);
  g.start();
  return g;
};
const copy = (g: Game) => {
  const h = new Game(JSON.parse(JSON.stringify(g.ch)) as Char, { stash: [], gold: 0 }, g.seed);
  h.start();
  return h;
};
const pct = (a: number, b: number) => (b / Math.max(0.01, a) - 1) * 100;
const find = (g: Game, id: number) => g.ch.inv.find(p => p.it.id === id)!.it;

describe('what the card promises is what wearing it does', () => {
  it('for a great many things, on all six, against really putting them on', () => {
    const r = new Rng(77);
    let tried = 0;
    for (const cls of CLASS_IDS) {
      const g = hero(cls, 18, 5),
        h = copy(g);
      for (let i = 0; i < 40; i++) {
        const it = r.chance(0.3)
          ? makeItem(r, r.int(6, 16), {
              fam: r.pick(['ring', 'shield', 'great', 'bow', 'quiver', 'staff', 'dagger', 'sword'] as const),
              q: 2,
            })
          : rollItem(r, r.int(6, 18), 2, 200, cls);
        g.ch.inv = [];
        place(g.ch.inv, INV_W, INV_H, it);
        const slots = slotsFor(it);
        const s = slots.length > 1 && r.chance(0.5) ? slots[1] : undefined;
        const p = g.preview(it, s)!;
        Object.assign(h.ch, JSON.parse(JSON.stringify(g.ch)));
        h.w.refresh(h.u);
        const mine = find(h, it.id);
        const a = sheet(h.ch, h.u);
        const why = h.equip(mine, s);
        expect(p.why).toBe(why);
        if (why) continue;
        tried++;
        const b = sheet(h.ch, h.u);
        expect(p.later).toBe(false);
        expect(p.at).toBe(18);
        expect(h.ch.gear[p.slot]?.id).toBe(it.id);
        expect(p.out.map(o => o.it.id).sort()).toEqual(h.ch.inv.map(q => q.it.id).sort());
        expect(p.dps).toBeCloseTo(pct(a.dps, b.dps), 6);
        expect(p.tough).toBeCloseTo(pct(a.tough, b.tough), 6);
        // wear some of it, so that the next thing has something to be measured against
        if (r.chance(0.6)) g.equip(it, s);
      }
    }
    expect(tried).toBeGreaterThan(150);
  }, 20000);

  it('does not touch the hero, the bag, the live figures or the dice', () => {
    const g = hero('paladin', 12, 9),
      r = new Rng(3);
    const l: Item[] = [];
    for (let i = 0; i < 12; i++) {
      const it = rollItem(r, 20, 3, 300, 'paladin');
      if (place(g.ch.inv, INV_W, INV_H, it)) l.push(it);
    }
    const st = g.u.st,
      frozen = JSON.stringify([g.ch, g.store, st, g.u.data.attr, g.u.hp, g.u.maxHp, g.u.mp, g.u.wdmg]);
    const dice = JSON.stringify([g.r, g.w.rng]);
    for (const it of l) for (const s of slotsFor(it)) g.preview(it, s);
    expect(g.u.st).toBe(st);
    expect(JSON.stringify([g.ch, g.store, st, g.u.data.attr, g.u.hp, g.u.maxHp, g.u.mp, g.u.wdmg])).toBe(frozen);
    expect(JSON.stringify([g.r, g.w.rng])).toBe(dice);
    expect(g.events.filter(e => e.t === 'toast')).toHaveLength(0);
  });
});

describe('a thing that asks for more than you are', () => {
  it('says so, and judges both outfits at that level', () => {
    const g = hero('barbarian', 5, 2);
    const it = makeItem(new Rng(4), 30, { fam: 'mail', q: 2 });
    place(g.ch.inv, INV_W, INV_H, it);
    const p = g.preview(it)!;
    expect(it.req).toBeGreaterThan(5);
    expect(p.why).toBe(`Needs level ${it.req}.`);
    expect(p.later).toBe(true);
    expect(p.at).toBe(it.req);
    // the same change as for a hero who is that level already: nobody is credited with the levels
    const h = copy(g);
    h.ch.lvl = it.req;
    h.w.refresh(h.u);
    const a = sheet(h.ch, h.u);
    expect(h.equip(find(h, it.id))).toBeNull();
    const b = sheet(h.ch, h.u);
    expect(p.dps).toBeCloseTo(pct(a.dps, b.dps), 6);
    expect(p.tough).toBeCloseTo(pct(a.tough, b.tough), 6);
  });
  it('a worse thing for later is not called a gain', () => {
    const g = hero('barbarian', 5, 2);
    const it = makeItem(new Rng(4), 6, { fam: 'feet', q: 0 });
    Object.assign(it, { req: 40, armor: 1, mods: [], imp: [] });
    place(g.ch.inv, INV_W, INV_H, it);
    expect(g.preview(it)!.tough).toBeLessThanOrEqual(0.0001);
  });
});

describe('what else changes', () => {
  it('two hands: both the sword and the shield come off, and it says when there is no room for them', () => {
    const g = hero('paladin', 12, 3),
      r = new Rng(6);
    const it = makeItem(r, 8, { fam: 'great', q: 1 });
    place(g.ch.inv, INV_W, INV_H, it);
    const p = g.preview(it)!;
    expect(p.out.map(o => o.slot)).toEqual(['weapon', 'off']);
    while (place(g.ch.inv, INV_W, INV_H, makeItem(r, 3, { fam: 'ring', q: 0 })));
    expect(g.preview(it)!.why).toMatch(/No room/);
    expect(g.equip(it)).toMatch(/No room/);
    expect(g.ch.gear.off).toBeTruthy();
  });
  it('rings: the empty finger first, then either, as asked', () => {
    const g = hero('paladin', 12, 3),
      r = new Rng(6);
    const [a, b, c] = [1, 2, 3].map(() => makeItem(r, 8, { fam: 'ring', q: 1 }));
    for (const it of [a, b, c]) place(g.ch.inv, INV_W, INV_H, it);
    g.equip(a);
    expect(homeOf(g.ch, b)).toBe('ring2');
    expect(g.preview(b)!.out).toEqual([]);
    g.equip(b);
    expect(g.preview(c, 'ring1')!.out[0].it).toBe(a);
    expect(g.preview(c, 'ring2')!.out[0].it).toBe(b);
    expect(g.preview(a)).toBeNull(); // it is on already
  });
  it('a vestment bonus that goes out', () => {
    const g = hero('paladin', 40, 3),
      r = new Rng(6);
    const set = SETS.find(
      s => s.pieces.length >= 2 && s.bonus.some(b => b.n === 2) && s.pieces.every(p => p.fam !== 'ring'),
    )!;
    const two = set.pieces.slice(0, 2).map(p => makeItem(r, 38, { piece: p.id }));
    for (const it of two) {
      it.req = 1;
      place(g.ch.inv, INV_W, INV_H, it);
      expect(g.equip(it)).toBeNull();
    }
    const other = makeItem(r, 10, { fam: two[1].fam, q: 1 });
    place(g.ch.inv, INV_W, INV_H, other);
    const p = g.preview(other)!;
    expect(p.sets).toMatchObject([{ id: set.id, n: 2, on: false }]);
  });
  it('a bow in place of a mace shuts off what needs a hand weapon', () => {
    const g = hero('paladin', 12, 3);
    const need = Object.keys(SKILLS).find(id => SKILLS[id].cls === 'paladin' && SKILLS[id].weapon === 'melee')!;
    g.ch.skills[need] = 2;
    g.ch.binds[1] = need;
    const bow = makeItem(new Rng(2), 8, { fam: 'bow', q: 1 });
    place(g.ch.inv, INV_W, INV_H, bow);
    expect(g.preview(bow)!.lost).toContain(need);
  });
  it('speed is told in whole frames, and only when one is won or lost', () => {
    const g = hero('barbarian', 20, 3);
    const it = makeItem(new Rng(2), 8, { fam: 'hands', q: 0 });
    it.mods = [['ias', 40]];
    place(g.ch.inv, INV_W, INV_H, it);
    const p = g.preview(it)!.pace;
    expect(p.length).toBeGreaterThan(0);
    for (const q of p) expect(q.now).toBeLessThan(q.was);
    it.mods = [['ias', 1]];
    for (const q of g.preview(it)!.pace) expect(q.now).not.toBe(q.was);
  });
});
