import { describe, expect, it } from 'vitest';
import { ZONES } from '../src/data/zones';
import type { Level } from '../src/sim/level';
import { generate } from '../src/sim/levelgen';

/** Maps on which an urn, a chest or a pillar used to stand across the only way on, and one whose bell-shrine did. */
const WERE_SHUT: Record<string, number[]> = {
  ossuary1: [44, 59, 71],
  ossuary2: [40, 67],
  abbey1: [25, 57, 65, 68],
  barrow1: [14, 18, 38],
  barrow2: [21, 32, 98],
  fen: [49],
};
const goals = (L: Level) => [
  ...L.exits.filter(e => !e.back).map(e => ({ n: 'the way to ' + e.to, x: e.x, y: e.y })),
  ...(L.arena ? [{ n: 'the arena', ...L.arena }] : []),
  ...(L.waypoint ? [{ n: 'the bell-shrine', ...L.waypoint }] : []),
];
const walkable = (L: Level) => {
  L.nav.buildFlow(L.entry.x, L.entry.y, 60000);
  return goals(L)
    .filter(g => {
      if (L.nav.reached(g.x, g.y, 3)) return false;
      const p = L.nav.path(L.entry.x, L.entry.y, g.x, g.y, 0.35, 4e6)?.at(-1);
      return !p || Math.hypot(p.x - g.x, p.y - g.y) > 3;
    })
    .map(g => g.n);
};

describe('the way on', () => {
  for (const [zone, seeds] of Object.entries(WERE_SHUT))
    it(`${zone}: is open, on the maps where it was not and on others`, () => {
      for (const s of [...seeds, 101, 102, 103, 104, 105, 106]) {
        const L = generate(ZONES[zone], s * 7919);
        expect(walkable(L), `map ${s}`).toEqual([]);
        // and what was in the way has been put aside, not lost
        if (zone === 'abbey1')
          expect(
            L.objs.filter(o => o.kind === 'tenebrae'),
            `map ${s}`,
          ).toHaveLength(5);
        if (ZONES[zone].wp)
          expect(
            L.objs.filter(o => o.kind === 'waypoint').map(o => [o.x, o.y]),
            `map ${s}`,
          ).toEqual([[L.waypoint!.x, L.waypoint!.y]]);
      }
    }, 90000);
});
