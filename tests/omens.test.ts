import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { barbed, lot, OMENS, RIVALS, THORNS, thornTurn, together } from '../src/data/omens';
import { ZONES } from '../src/data/zones';
import { TELLS } from '../src/render/tells';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';

const ids = OMENS.map(o => o.id);
const sets = (n: number, from = ids): string[][] =>
  n ? from.flatMap((id, i) => sets(n - 1, from.slice(i + 1)).map(r => [id, ...r])) : [[]];
const all = [1, 2, 3, 4, 5].flatMap(n => sets(n));

describe('omens', () => {
  it('each take away one kind of answer, and each has something of its own to be told by', () => {
    for (const id of ids) {
      expect(
        RIVALS.filter(r => r.ids.includes(id)),
        id,
      ).toHaveLength(1);
      expect(TELLS[id], id).toBeTypeOf('function');
    }
  });
  it('always leave a way out, a way to win and a place to stand, in every set that is allowed', () => {
    const ok = all.filter(together);
    expect(ok).toHaveLength(527);
    for (const s of ok)
      for (const r of RIVALS)
        expect(r.ids.some(i => !s.includes(i)) && s.filter(i => r.ids.includes(i)).length <= r.most, s.join()).toBe(
          true,
        );
  });
  it('come out of a shuffled lot in the number asked for, and never against the rule', () => {
    const r = new Rng(11),
      seen = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      const n = 1 + (i % 5),
        got = lot(r.shuffle([...OMENS]), n).map(o => o.id);
      expect(got).toHaveLength(n);
      expect(together(got), got.join()).toBe(true);
      seen.add([...got].sort().join());
    }
    expect(seen.size).toBeGreaterThan(400);
  });
  it('on every elite the game sets down, at every Night', () => {
    let elites = 0;
    for (const night of [0, 1, 2])
      for (const seed of [3, 4]) {
        const ch = outfit(newChar('T', 'paladin'), new Rng(seed));
        ch.lvl = 60;
        ch.night = night;
        const g = new Game(ch, { stash: [], gold: 0 }, seed);
        g.start();
        for (const z of ['moor', 'abbey1', 'spoil', 'shaft1', 'barrow1'].filter(q => ZONES[q])) {
          g.enter(z, 'entry');
          for (const u of g.w.units)
            if (u.team === 1 && u.omens?.length) {
              elites++;
              expect(together(u.omens), u.omens.join()).toBe(true);
            }
        }
      }
    expect(elites).toBeGreaterThan(30);
  }, 60000);
});

describe('thorns', () => {
  const ring = () => {
    const g = new Game(outfit(newChar('T', 'barbarian'), new Rng(2)), { stash: [], gold: 0 }, 2);
    g.start();
    g.enter('moor', 'entry');
    const u = g.spawnMonster(g.w, 'flagellant', g.u.x + 1.2, g.u.y, { rank: 2, omens: ['mirror'] });
    g.u.invuln = 0;
    u.data.baseHp = 1e6;
    g.w.refresh(u);
    u.hp = u.maxHp;
    /** One blow by hand, struck when they are this far into their turn. What did it cost? */
    const cost = (into: number, dmg: number, melee = true) => {
      while (Math.abs(thornTurn(u, g.w.time) - into) > 0.02) g.w.time += 0.01;
      g.u.hp = g.u.maxHp;
      g.w.hit(g.u, u, { phys: dmg }, { melee, noCrit: true });
      return 1 - g.u.hp / g.u.maxHp;
    };
    return { g, u, cost };
  };
  it('prick while they stand out and not while they lie flat, and never by more than their share', () => {
    const { u, cost, g } = ring();
    expect(cost(THORNS.out / 2, 30)).toBeGreaterThan(0);
    expect(barbed(u, g.w.time)).toBe(true);
    expect(cost((THORNS.out + THORNS.turn) / 2, 30)).toBe(0);
    expect(cost(THORNS.out / 2, 1e5)).toBeLessThanOrEqual(THORNS.most + 1e-6);
    expect(cost(THORNS.out / 2, 1e5, false)).toBe(0);
    // and there is always time for more than one blow
    expect(THORNS.turn - THORNS.out).toBeGreaterThan(2);
  });
});
