import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { CLASSES, type ClassId } from '../src/data/classes';
import { MONSTERS } from '../src/data/monsters';
import { SKILLS } from '../src/data/skills';
import { ZONES } from '../src/data/zones';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { answers, elemsOf, MOST } from '../src/sim/immune';
import type { Elem } from '../src/sim/stats';

const FOUR: Elem[] = ['fire', 'cold', 'light', 'pois'];
const sets: Elem[][] = [[], ...FOUR.map(e => [e]), ...FOUR.flatMap((a, i) => FOUR.slice(i + 1).map(b => [a, b]))];
const game = (cls: ClassId, night: number, seed = 5) => {
  const ch = outfit(newChar('T', cls), new Rng(seed));
  ch.night = night;
  const g = new Game(ch, { stash: [], gold: 0 }, seed);
  g.start();
  return g;
};

describe('what does not bite', () => {
  it('nobody in the game minds nothing: two of the four at the most, and never force or radiance', () => {
    let some = 0;
    for (const seed of [1, 2]) {
      const g = game('barbarian', 2, seed);
      for (const def of Object.keys(MONSTERS))
        for (const rank of [0, 1, 2, 3] as const) {
          const l = g.immune(g.spawnMonster(g.w, def, 10, 10, { rank }));
          expect(l.length).toBeLessThanOrEqual(MOST);
          expect(new Set(l).size).toBe(l.length);
          for (const e of l) expect(FOUR).toContain(e);
          if (rank === 3) expect(l).toEqual([]);
          some += +!!l.length;
        }
    }
    expect(some).toBeGreaterThan(50);
    // nor before the Last Night
    const g = game('barbarian', 1);
    for (const def of Object.keys(MONSTERS))
      expect(g.immune(g.spawnMonster(g.w, def, 10, 10, { rank: 2 }))).toEqual([]);
  });
  it('leaves every class something of its own, whatever the two are, and something to be had early', () => {
    for (const cls of Object.keys(CLASSES) as ClassId[])
      for (const imm of sets) {
        const l = answers(cls, imm);
        expect(l.length, `${cls} against ${imm.join(' and ') || 'nothing'}`).toBeGreaterThan(0);
        expect(SKILLS[l[0]].tier, `${cls} against ${imm.join(' and ')}: ${l[0]}`).toBeLessThanOrEqual(2);
        for (const id of l) expect(elemsOf(SKILLS[id]).some(e => !imm.includes(e))).toBe(true);
      }
  });
  it('is said once for each, when it comes into view and not before', () => {
    const g = game('sorcerer', 2);
    g.enter('moor', 'entry');
    g.w.units = [g.u];
    const at = { x: g.u.x, y: g.u.y },
      near = g.spawnMonster(g.w, 'flagellant', at.x + 3, at.y, {}),
      far = g.spawnMonster(g.w, 'flagellant', at.x + 3, at.y, {}),
      plain = g.spawnMonster(g.w, 'flagellant', at.x, at.y + 3, {});
    near.data.imm = ['fire'];
    far.data.imm = ['cold', 'light'];
    far.x += 40;
    delete plain.data.imm;
    const seen: { u: number; e: Elem[]; fresh: boolean }[] = [];
    const run = (n: number) => {
      for (let i = 0; i < n; i++) {
        g.events.length = 0;
        g.step(1 / 60);
        for (const e of g.events) if (e.t === 'sight') seen.push(e as never);
      }
    };
    g.u.invuln = 1e9;
    run(40);
    expect(seen.map(s => [s.u, s.e, s.fresh])).toEqual([[near.id, ['fire'], true]]);
    far.x = at.x + 4;
    far.y = at.y;
    run(40);
    expect(seen.map(s => s.u)).toEqual([near.id, far.id]);
    expect(seen[1].e).toEqual(['cold', 'light']);
    // another of the same kind that minds the same things is not news
    const twin = g.spawnMonster(g.w, 'flagellant', at.x + 3, at.y, {});
    twin.data.imm = ['fire'];
    run(40);
    expect(seen[2]).toMatchObject({ u: twin.id, fresh: false });
  });
  it('is nothing any boss has', () => {
    const g = game('sorcerer', 2);
    for (const z of Object.values(ZONES))
      if (z.boss) {
        g.enter(z.id, 'entry');
        for (const u of g.w.units) if (u.boss) expect(g.immune(u), u.def).toEqual([]);
      }
  });
});
