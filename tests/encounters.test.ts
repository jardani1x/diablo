import { describe, expect, it } from 'vitest';
import { dirX, dirY } from '../src/core/math';
import { Rng } from '../src/core/rng';
import { MONSTERS } from '../src/data/monsters';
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
const run = (g: Game, s: number) => {
  for (let i = 0; i < s * 60; i++) g.step(1 / 60);
};
/** A map with the scene in it, with nobody else about. */
const staged = (zone: string) => {
  for (const seed of SEEDS) {
    const g = at(zone, seed),
      sc = g.level.scenes[0];
    if (!sc) continue;
    for (const u of g.w.units) if (u.team === 1 && !u.data.scene) u.dead = true;
    return { g, sc, cast: g.w.units.filter(u => u.data.scene) };
  }
  throw new Error('no scene on any map');
};

describe('the scenes', () => {
  for (const [zone, share] of [
    ['moor', 0.85],
    ['barrowhole', 0.95],
    ['abbey1', 0.8],
    ['shaft1', 0.95],
  ] as const)
    it(`${zone}: is there on nearly every map, and the same map twice is the same map`, () => {
      let have = 0;
      for (const seed of SEEDS) {
        const L = generate(ZONES[zone], seed),
          M = generate(ZONES[zone], seed);
        expect(M.scenes).toEqual(L.scenes);
        expect(M.spawns).toEqual(L.spawns);
        expect(M.props).toEqual(L.props);
        if (L.scenes.length) have++;
      }
      expect(have / SEEDS.length).toBeGreaterThanOrEqual(share);
    }, 60000);

  for (const [zone, what] of [
    ['moor', 'the stile'],
    ['abbey1', 'the Tollman'],
  ] as const)
    it(`${what} can always be walked round, with the gate shut`, () => {
      for (const seed of SEEDS) {
        const L = generate(ZONES[zone], seed);
        for (const sc of L.scenes) {
          expect(roundabout(L.nav, L.entry, sc), `seed ${seed}`).toBe(true);
          for (const p of sc.way)
            expect(L.nav.nearestFree(p.x, p.y, 0.5, 1), `seed ${seed}: the way round is blocked`).toBeTruthy();
        }
      }
    }, 60000);

  for (const [zone, what] of [
    ['barrowhole', 'the neck'],
    ['shaft1', 'the lamp'],
    ['abbey1', 'the choir'],
  ] as const)
    it(`${what} can be left the way it was entered, from the middle of it`, () => {
      for (const seed of SEEDS) {
        const L = generate(ZONES[zone], seed);
        for (const sc of L.scenes) {
          const from = L.nav.nearestFree(sc.court.x, sc.court.y, 0.5, 2)!;
          const end = L.nav.path(from.x, from.y, sc.before.x, sc.before.y, 0.5, 2e6)?.at(-1);
          expect(end, `seed ${seed}`).toBeTruthy();
          expect(Math.hypot(end!.x - sc.before.x, end!.y - sc.before.y), `seed ${seed}`).toBeLessThan(1.5);
        }
      }
    }, 60000);

  it('nobody in a scene is standing on the hero when he arrives', () => {
    for (const zone of ['moor', 'barrowhole', 'abbey1', 'shaft1'])
      for (const seed of SEEDS) {
        const L = generate(ZONES[zone], seed);
        for (const s of L.spawns.filter(q => q.scene))
          expect(Math.hypot(s.x - L.entry.x, s.y - L.entry.y), `${zone}, seed ${seed}`).toBeGreaterThan(14);
      }
  }, 60000);
});

describe('somebody with a shield', () => {
  const keeper = () => {
    const s = staged('moor');
    return { ...s, k: s.cast.find(u => u.data.guard)! };
  };
  /** Stands the hero in front of him or behind him and lands one blow. */
  const blow = (g: Game, k: ReturnType<typeof keeper>['k'], side: 1 | -1) => {
    g.u.x = k.x + dirX(k.a) * 1.2 * side;
    g.u.y = k.y + dirY(k.a) * 1.2 * side;
    return g.w.hit(g.u, k, { phys: 3 }, { noCrit: true });
  };
  it('stops one blow from the front and not the next', () => {
    const { g, k } = keeper();
    k.act = null;
    k.stagger = 0;
    expect(g.w.guarding(k)).toBe(true);
    expect(blow(g, k, 1)).toBe(0);
    expect(g.w.guarding(k)).toBe(false);
    expect(blow(g, k, 1)).toBeGreaterThan(0);
  });
  it('has it up again after a while', () => {
    const { g, k } = keeper();
    blow(g, k, 1);
    g.w.time += k.data.guard.rest + 0.01;
    k.act = null;
    k.stagger = 0;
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
    const k = cast.find(u => u.data.post)!,
      home = { ...k.data.post };
    for (const u of cast) if (u !== k) u.dead = true;
    const p = g.level.nav.nearestFree(sc.x - dirX(sc.a) * 9, sc.y - dirY(sc.a) * 9, 0.5, 4)!;
    g.w.teleport(g.u, p.x, p.y);
    g.w.alert(k, g.u);
    run(g, 5);
    expect(Math.hypot(k.x - home.x, k.y - home.y)).toBeLessThan(home.r + 1);
    expect(k.data.post).toBeTruthy();
    for (let i = 0; i < 4; i++) {
      g.w.hit(g.u, k, { phys: 1 }, { noCrit: true, noBlock: true });
      run(g, 1);
    }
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

describe('the choir', () => {
  const choir = () => {
    const s = staged('abbey1');
    return { ...s, toll: s.cast.find(u => u.def === 'tollman')!, boys: s.cast.filter(u => u.def === 'cantorsboy') };
  };
  /** Hurts the Tollman, lets the boys sing, and says how much of it came back. */
  const sung = (away: number) => {
    const { g, toll, boys } = choir(),
      at = { x: (boys[0].x + boys[1].x) / 2, y: (boys[0].y + boys[1].y) / 2 };
    g.w.teleport(toll, at.x - dirX(g.level.scenes[0].a) * away, at.y - dirY(g.level.scenes[0].a) * away);
    g.step(1 / 60);
    toll.hp = toll.maxHp * 0.4;
    for (const b of boys) {
      const hymn = MONSTERS.cantorsboy.skills.find(q => q.id === 'hymn')!;
      g.w.refresh(b);
      hymn.fire(g.w, b, { x: b.x, y: b.y, a: 0 } as never, { t: 0 } as never);
    }
    return toll.hp / toll.maxHp;
  };
  it('sings the Tollman whole where he stands, and cannot reach him six steps back', () => {
    expect(sung(5.6)).toBeGreaterThan(0.55);
    expect(sung(8.5)).toBeCloseTo(0.4, 5);
  });
  it('and he can be led that far', () => {
    const { g, sc, toll, boys } = choir();
    for (const b of boys) b.dead = true;
    const p = g.level.nav.nearestFree(sc.before.x, sc.before.y, 0.5, 3)!;
    g.w.teleport(g.u, p.x, p.y);
    g.w.alert(toll, g.u);
    run(g, 6);
    expect(Math.min(...boys.map(b => Math.hypot(b.x - toll.x, b.y - toll.y)))).toBeGreaterThan(6.8);
  });
});

describe('the lamp', () => {
  it('cannot see a hero who stands beside the neck, and can see one in the middle of it', () => {
    let some = 0;
    for (const seed of SEEDS) {
      const g = at('shaft1', seed),
        sc = g.level.scenes[0];
      if (!sc) continue;
      const lamps = g.w.units.filter(u => u.data.scene && u.def === 'sunblind');
      expect(lamps).toHaveLength(2);
      const S = (f: number, q: number) => ({
        x: sc.x + dirX(sc.a) * f + dirY(sc.a) * q,
        y: sc.y + dirY(sc.a) * f - dirX(sc.a) * q,
      });
      // the warning line is this wide: how much of the floor before the neck does it leave alone?
      const under = (p: { x: number; y: number }) =>
        lamps.some(l => {
          const n = 24;
          for (let i = 1; i < n; i++)
            if (!g.level.nav.fits(l.x + ((p.x - l.x) * i) / n, l.y + ((p.y - l.y) * i) / n, 0.05)) return false;
          return true;
        });
      expect([S(-2, 0), S(-3, 0)].some(under), `seed ${seed}`).toBe(true);
      const beside = [S(-1.7, 2.5), S(-1.7, -2.5), S(-2.2, 2.6), S(-2.2, -2.6)].filter(p =>
        g.level.nav.fits(p.x, p.y, 0.45),
      );
      expect(beside.length, `seed ${seed}: nowhere to stand`).toBeGreaterThan(0);
      if (beside.some(p => !under(p))) some++;
    }
    expect(some / SEEDS.length).toBeGreaterThan(0.9);
  }, 60000);
});

describe('somebody told to stay, shot before he has seen anybody', () => {
  it('comes after three, from the first', () => {
    const { g, sc, cast } = staged('moor');
    const k = cast.find(u => u.data.post)!;
    for (const u of cast) if (u !== k) u.dead = true;
    const sight = MONSTERS[k.def].sight ?? 10;
    const p = g.level.nav.nearestFree(sc.x - dirX(sc.a) * (sight + 6), sc.y - dirY(sc.a) * (sight + 6), 0.5, 6)!;
    g.w.teleport(g.u, p.x, p.y);
    expect(Math.hypot(k.x - g.u.x, k.y - g.u.y)).toBeGreaterThan(sight);
    run(g, 1);
    expect(k.aggro).toBe(false);
    const shot = () => {
      g.w.hit(g.u, k, { phys: 1 }, { noCrit: true, noBlock: true });
      run(g, 1);
    };
    shot();
    shot();
    expect(k.data.post).toBeTruthy();
    shot();
    expect(k.data.post).toBeUndefined();
  });
});
