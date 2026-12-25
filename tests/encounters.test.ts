import { describe, expect, it } from 'vitest';
import { dirX, dirY } from '../src/core/math';
import { Rng } from '../src/core/rng';
import { ZONES } from '../src/data/zones';
import { newChar } from '../src/sim/character';
import { roundabout } from '../src/sim/encounters';
import { Game, outfit } from '../src/sim/game';
import { generate } from '../src/sim/levelgen';

const SEEDS = Array.from({ length: 24 }, (_, i) => (i + 1) * 7919);
const at = (zone: string, seed: number) => {
  const g = new Game(outfit(newChar('T', 'paladin'), new Rng(seed)), { stash: [], gold: 0 }, seed);
  g.start();
  g.enter(zone, 'entry');
  g.u.invuln = 1e9;
  return g;
};
const run = (g: Game, s: number) => { for (let i = 0; i < s * 60; i++) g.step(1 / 60); };
/** A map with the scene in it, with nobody else about. */
const staged = (zone: string) => {
  for (const seed of SEEDS) {
    const g = at(zone, seed), sc = g.level.scenes[0];
    if (!sc) continue;
    for (const u of g.w.units) if (u.team === 1 && !u.data.scene) u.dead = true;
    return { g, sc, cast: g.w.units.filter(u => u.data.scene) };
  }
  throw new Error('no scene on any map');
};

describe('the first scenes', () => {
  for (const [zone, share] of [['moor', 0.85], ['barrowhole', 0.95]] as const)
    it(`${zone}: is there on nearly every map, and the same map twice is the same map`, () => {
      let have = 0;
      for (const seed of SEEDS) {
        const L = generate(ZONES[zone], seed), M = generate(ZONES[zone], seed);
        expect(M.scenes).toEqual(L.scenes);
        expect(M.spawns).toEqual(L.spawns);
        expect(M.props).toEqual(L.props);
        if (L.scenes.length) have++;
      }
      expect(have / SEEDS.length).toBeGreaterThanOrEqual(share);
    }, 60000);

  it('the stile can always be walked round, with the gate shut', () => {
    for (const seed of SEEDS) {
      const L = generate(ZONES.moor, seed);
      for (const sc of L.scenes) {
        expect(roundabout(L.nav, L.entry, sc), `seed ${seed}`).toBe(true);
        for (const p of sc.way) expect(L.nav.nearestFree(p.x, p.y, 0.5, 1), `seed ${seed}: the way round is blocked`).toBeTruthy();
      }
    }
  }, 60000);

  it('the neck can be left the way it was entered, from the middle of the sleepers', () => {
    for (const seed of SEEDS) {
      const L = generate(ZONES.barrowhole, seed);
      for (const sc of L.scenes) {
        const from = L.nav.nearestFree(sc.court.x, sc.court.y, 0.5, 2)!;
        const end = L.nav.path(from.x, from.y, sc.before.x, sc.before.y, 0.5, 2e6)?.at(-1);
        expect(end, `seed ${seed}`).toBeTruthy();
        expect(Math.hypot(end!.x - sc.before.x, end!.y - sc.before.y), `seed ${seed}`).toBeLessThan(1.5);
      }
    }
  }, 60000);

  it('nobody in a scene is standing on the hero when he arrives', () => {
    for (const zone of ['moor', 'barrowhole']) for (const seed of SEEDS) {
      const L = generate(ZONES[zone], seed);
      for (const s of L.spawns.filter(q => q.scene)) expect(Math.hypot(s.x - L.entry.x, s.y - L.entry.y), `${zone}, seed ${seed}`).toBeGreaterThan(14);
    }
  }, 60000);
});

describe('somebody with a shield', () => {
  const keeper = () => { const s = staged('moor'); return { ...s, k: s.cast.find(u => u.data.guard)! }; };
  /** Stands the hero in front of him or behind him and lands one blow. */
  const blow = (g: Game, k: ReturnType<typeof keeper>['k'], side: 1 | -1) => {
    g.u.x = k.x + dirX(k.a) * 1.2 * side;
    g.u.y = k.y + dirY(k.a) * 1.2 * side;
    return g.w.hit(g.u, k, { phys: 3 }, { noCrit: true });
  };
  it('stops one blow from the front and not the next', () => {
    const { g, k } = keeper();
    k.act = null; k.stagger = 0;
    expect(g.w.guarding(k)).toBe(true);
    expect(blow(g, k, 1)).toBe(0);
    expect(g.w.guarding(k)).toBe(false);
    expect(blow(g, k, 1)).toBeGreaterThan(0);
  });
  it('has it up again after a while', () => {
    const { g, k } = keeper();
    blow(g, k, 1);
    g.w.time += k.data.guard.rest + 0.01;
    k.act = null; k.stagger = 0;
    expect(blow(g, k, 1)).toBe(0);
  });
  it('stops nothing from behind, and nothing while he swings', () => {
    const { g, k } = keeper();
    expect(blow(g, k, -1)).toBeGreaterThan(0);
    k.stagger = 0;
    k.act = { t: 0, dur: 1 } as any;
    expect(blow(g, k, 1)).toBeGreaterThan(0);
  });
});

describe('somebody told to stay', () => {
  it('does not follow far, and comes once he has been shot at often enough', () => {
    const { g, sc, cast } = staged('moor');
    const k = cast.find(u => u.data.post)!, home = { ...k.data.post };
    for (const u of cast) if (u !== k) u.dead = true;
    const p = g.level.nav.nearestFree(sc.x - dirX(sc.a) * 9, sc.y - dirY(sc.a) * 9, 0.5, 4)!;
    g.w.teleport(g.u, p.x, p.y);
    g.w.alert(k, g.u);
    run(g, 5);
    expect(Math.hypot(k.x - home.x, k.y - home.y)).toBeLessThan(home.r + 1);
    expect(k.data.post).toBeTruthy();
    for (let i = 0; i < 4; i++) { g.w.hit(g.u, k, { phys: 1 }, { noCrit: true, noBlock: true }); run(g, 1); }
    expect(k.data.post).toBeUndefined();
  });
});

describe('sleepers in a scene', () => {
  it('get up together, and not on the same instant', () => {
    const { g, cast } = staged('barrowhole');
    expect(cast.length).toBe(8);
    expect(cast.every(u => u.data.dormant)).toBe(true);
    const p = g.level.nav.nearestFree(cast[0].x, cast[0].y, 0.5, 4)!;
    g.w.teleport(g.u, p.x, p.y);
    run(g, 0.1);
    expect(cast.every(u => !u.data.dormant)).toBe(true);
    expect(new Set(cast.map(u => u.spawnT.toFixed(2))).size).toBeGreaterThan(2);
    expect(Math.min(...cast.map(u => u.spawnT))).toBeGreaterThan(0.7);
  });
});
