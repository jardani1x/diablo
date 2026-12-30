import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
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
  it('is as strong as they were', () => {
    const c = load(),
      g = new Game(c, old.store, 5);
    g.start();
    g.u.buffs.length = 0;
    g.w.refresh(g.u);
    const s = sheet(c, g.u);
    expect(Math.round(g.u.maxHp)).toBe(old.facts.maxHp);
    expect(Math.round(g.u.maxMp)).toBe(old.facts.maxMp);
    expect(s.dps).toBeCloseTo(old.facts.dps, 2);
    expect(s.tough).toBeCloseTo(old.facts.tough, 2);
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
