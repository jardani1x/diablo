import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLASSES, TOLL } from '../src/data/classes';
import { Saves } from '../src/save';
import { type Char, sheet, wearable } from '../src/sim/character';
import { Game, type Store } from '../src/sim/game';
import { slotsFor } from '../src/sim/loot';

/** Heroes that bots played on the version before the revision (5fb776d), written down by that version's own code. */
interface Old {
  pack: string;
  store: Store;
  facts: {
    lvl: number;
    gold: number;
    inv: number;
    worn: number;
    skills: Record<string, number>;
    quests: Record<string, unknown>;
    maxHp: number;
    maxMp: number;
    dps: number;
    tough: number;
  };
}
const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  Saves.enter('');
  (globalThis as unknown as { localStorage: object }).localStorage = {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => box.set(k, v),
    removeItem: (k: string) => box.delete(k),
  };
});
/** What their classes had to live on when they were written down. */
const WAS: Record<string, { vit: number; lifeL: number }> = {
  barbarian: { vit: 26, lifeL: 7 },
  sorcerer: { vit: 17, lifeL: 4.6 },
};
const ids = (c: Char) =>
  [
    ...c.inv.map(p => p.it.id),
    ...Object.values(c.gear).map(i => i!.id),
    ...Object.values(c.swap ?? {}).map(i => (i as { id: number }).id),
  ].sort((a, b) => a - b);

describe.each(['barbarian', 'sorcerer'])('a %s from before', name => {
  const old = JSON.parse(readFileSync(`tests/old/${name}.json`, 'utf8')) as Old;
  const load = () => Saves.unpack(old.pack)!;

  it('comes in with everything they had', () => {
    const c = load();
    expect(c).toBeTruthy();
    expect({
      lvl: c.lvl,
      gold: c.gold,
      inv: c.inv.length,
      worn: Object.keys(c.gear).length,
      skills: c.skills,
      quests: c.quests,
    }).toEqual({
      lvl: old.facts.lvl,
      gold: old.facts.gold,
      inv: old.facts.inv,
      worn: old.facts.worn,
      skills: old.facts.skills,
      quests: old.facts.quests,
    });
  });
  it('is as strong as they were, and a little harder to kill since their class is', () => {
    const c = load(),
      g = new Game(c, old.store, 5),
      cls = CLASSES[c.cls],
      now = { vit: cls.vit, lifeL: cls.lifeL };
    g.start();
    const look = () => {
      g.u.buffs.length = 0;
      g.w.refresh(g.u);
      return { hp: Math.round(g.u.maxHp), mp: Math.round(g.u.maxMp), ...sheet(c, g.u) };
    };
    const s = look();
    Object.assign(cls, WAS[name]);
    const then = look(); // (the same hero, with what the class had to live on in those days)
    Object.assign(cls, now);
    expect(then.hp).toBe(old.facts.maxHp);
    expect(then.mp).toBe(old.facts.maxMp);
    // (the sorcerer's spells hit harder than they did; nothing of the barbarian's was touched)
    expect(then.dps / old.facts.dps).toBeGreaterThan(0.9999);
    expect(then.dps / old.facts.dps).toBeLessThan(name === 'sorcerer' ? 1.2 : 1.0001);
    expect(then.tough * (c.cls === 'sorcerer' ? 1 - TOLL / 100 : 1)).toBeCloseTo(old.facts.tough, 2);
    expect(s.hp).toBeGreaterThan(then.hp);
    expect(s.hp).toBeLessThan(then.hp * 1.15);
    expect([s.mp, s.dps]).toEqual([then.mp, then.dps]);
  });
  it('plays on, saves, and comes back with the same things', () => {
    const c = load(),
      g = new Game(c, old.store, 5);
    const had = ids(c);
    g.start();
    for (const z of ['moor', 'barrowhole', 'lanthorn']) {
      g.enter(z, 'entry');
      for (let i = 0; i < 120; i++) g.step();
    }
    expect(ids(g.ch)).toEqual(expect.arrayContaining(had));
    Saves.put(g.ch);
    const back = Saves.list()[0];
    expect(back).toEqual(JSON.parse(JSON.stringify(g.ch)));
    expect(Saves.unpack(Saves.pack(back))).toEqual(back);
  });
  it('can put on and take off what is in the bag', () => {
    const c = load(),
      g = new Game(c, old.store, 5),
      n = ids(c);
    g.start();
    for (const { it } of [...c.inv])
      for (const s of slotsFor(it)) if (c.inv.some(p => p.it === it) && !wearable(c, it, s)) g.equip(it, s);
    expect(ids(c)).toEqual(n);
  });
});
