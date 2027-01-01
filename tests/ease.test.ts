import { beforeEach, describe, expect, it } from 'vitest';
import { newChar } from '../src/sim/character';
import { EASE, ease, thin } from '../src/sim/ease';
import { Game } from '../src/sim/game';
import type { SpawnInst } from '../src/sim/level';
import type { Unit } from '../src/sim/types';
import { mobDmg, MONSTERS } from '../src/data/monsters';

const was = { ...EASE };
beforeEach(() => void Object.assign(EASE, was));

const game = (seed = 7, night = 0) => {
  const ch = newChar('Test', 'amazon');
  ch.night = ch.nights = night;
  const g = new Game(ch, { stash: [], gold: 0 }, seed);
  g.start();
  return g;
};
const foes = (g: Game) => g.w.units.filter(u => u.team === 1 && !u.boss);
const place = (zone: string, on: boolean, seed = 7, night = 0) => {
  Object.assign(EASE, on ? was : { few: 0, soft: 0 });
  const g = game(seed, night);
  g.enter(zone, 'entry');
  return g;
};
const near = (g: Game, r: number) => {
  const e = g.w.level.entry;
  return foes(g).filter(u => Math.hypot(u.x - e.x, u.y - e.y) < r).length;
};
const sum = (l: Unit[]) => l.reduce((a, u) => a + u.xpv, 0);

describe('how gently it begins', () => {
  it('is all there in the first act, wears off in the second, and is unknown to the later Nights', () => {
    for (const l of [1, 3, 7]) expect(ease(l, 0)).toBe(1);
    const second = [9, 11, 13].map(l => ease(l, 0));
    expect(second[0]).toBeGreaterThan(second[1]);
    expect(second[1]).toBeGreaterThan(second[2]);
    for (const l of [14, 16, 23, 60]) expect(ease(l, 0)).toBe(0);
    for (const n of [1, 2]) expect(ease(1, n)).toBe(0);
  });

  it('has a fifth fewer of them in the first field, and half as many by the gate', () => {
    for (const seed of [3, 7, 21, 42]) {
      const a = place('moor', false, seed),
        all = foes(a).length,
        gate = near(a, 40),
        b = place('moor', true, seed);
      expect(foes(b).length / all).toBeCloseTo(0.8, 1);
      expect(near(b, 40)).toBeLessThan(gate * 0.7);
      // the same field, only emptier
      expect(b.w.level.props.length).toBe(a.w.level.props.length);
      expect(b.w.level.entry).toEqual(a.w.level.entry);
    }
  });

  it('teaches as much as before', () => {
    for (const zone of ['moor', 'barrowhole', 'churchyard', 'ossuary1', 'weald']) {
      const a = sum(foes(place(zone, false))),
        b = sum(foes(place(zone, true)));
      expect(b / a, zone).toBeGreaterThan(0.93);
      expect(b / a, zone).toBeLessThan(1.07);
    }
  });

  it('makes each blow a fifth lighter, whoever strikes it', () => {
    const g = place('moor', true);
    for (const rank of [0, 3] as const) {
      const m = g.spawnMonster(g.w, 'gravewoken', 10, 10, { rank });
      expect((m.wdmg[0] + m.wdmg[1]) / 2).toBeCloseTo(mobDmg(1) * MONSTERS.gravewoken.dmg * 0.8, 5);
    }
  });

  it('leaves the end of the second act, the third and the later Nights as they were', () => {
    for (const [zone, night] of [
      ['abbey2', 0],
      ['spoil', 0],
      ['moor', 1],
    ] as const) {
      const a = place(zone, false, 7, night),
        b = place(zone, true, 7, night);
      expect(foes(b).length, zone).toBe(foes(a).length);
      expect(foes(b)[0].wdmg, zone).toEqual(foes(a)[0].wdmg);
      expect(
        foes(b).some(u => u.data.worth),
        zone,
      ).toBe(false);
    }
  });

  it('sends nobody home who leads, nor anyone out of a set piece, and leaves nobody alone who had company', () => {
    const at = (group: number, n: number, x: number, o: Partial<SpawnInst> = {}): SpawnInst[] =>
      Array.from({ length: n }, (_, i) => ({ def: 'wickling', x: x + i, y: 0, rank: 0, group, ...o }));
    const l = [
      ...at(1, 8, 200),
      ...at(2, 3, 10),
      ...at(3, 1, 12),
      ...at(4, 1, 300, { rank: 2 }),
      ...at(4, 4, 301),
      ...at(5, 6, 20, { scene: 'stile' }),
      ...at(6, 1, 5, { def: 'npc:pell' }),
    ];
    for (const k of [0.2, 0.9]) {
      const r = thin(l, k, { x: 0, y: 0 }),
        n = (g: number) => r.spawns.filter(s => s.group === g).length;
      expect(n(3)).toBe(1);
      expect(n(5)).toBe(6);
      expect(n(6)).toBe(1);
      expect(r.spawns.some(s => s.rank === 2)).toBe(true);
      for (const g of [1, 2]) expect(n(g)).toBeGreaterThanOrEqual(2);
      expect(n(4)).toBeGreaterThanOrEqual(2);
      // what is left is worth what was there, by head
      const plain = (q: SpawnInst[]) => q.filter(s => s.rank === 0 && !s.def.startsWith('npc:')).length;
      expect(plain(r.spawns) * r.worth).toBeCloseTo(plain(l), 5);
      expect(thin(l, k, { x: 0, y: 0 })).toEqual(r);
    }
    expect(thin(l, 0, { x: 0, y: 0 })).toEqual({ spawns: l, worth: 1 });
  });

  it('still lets the barrow be put back to sleep', () => {
    const g = place('barrowhole', true);
    g.accept('warmground');
    for (const u of foes(g)) g.w.kill(u, g.u, 'phys');
    for (let i = 0; i < 30; i++) g.step();
    expect(g.ch.quests.warmground.s).toBeGreaterThanOrEqual(2);
  });
});
