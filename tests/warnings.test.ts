import { describe, expect, it } from 'vitest';
import { facing } from '../src/core/math';
import { Rng } from '../src/core/rng';
import { MONSTERS } from '../src/data/monsters';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { fan, passed } from '../src/sim/mobkit';
import { lineOfSight } from '../src/sim/nav';
import type { Unit } from '../src/sim/types';

/** The most open spot on the moor, with nobody on it but a hero who carries no shield to stop things with. */
const field = () => {
  const g = new Game(outfit(newChar('T', 'barbarian'), new Rng(5)), { stash: [], gold: 0 }, 5);
  g.start();
  g.enter('moor', 'entry');
  const w = g.w,
    L = w.level;
  w.units = [g.u];
  let at = { x: 0, y: 0 },
    best = -1;
  for (let x = 12; x < L.w - 12; x += 2)
    for (let y = 12; y < L.h - 12; y += 2) {
      let n = 0;
      for (let i = -8; i <= 8; i++)
        for (let j = -8; j <= 8; j++) if (L.nav.fits(x + i, y + j, 0.5) && w.sees(x, y, x + i, y + j)) n++;
      if (n > best) {
        best = n;
        at = { x, y };
      }
    }
  w.teleport(g.u, at.x, at.y);
  g.u.invuln = 0;
  g.u.hp = g.u.maxHp = 1e6;
  return { g, w, at };
};
const foe = (f: ReturnType<typeof field>, def: string, d: number) => {
  const u = f.g.spawnMonster(f.w, def, f.at.x - d, f.at.y, {});
  f.w.step(1 / 60);
  u.aggro = true;
  return u;
};
const hurt = (f: ReturnType<typeof field>, steps: number, each: (i: number) => void = () => {}) => {
  let n = 0;
  for (let i = 0; i < steps; i++) {
    each(i);
    f.w.events.length = 0;
    f.w.step(1 / 60);
    n += f.w.events.filter(e => e.t === 'hit' && e.u === f.g.u.id).length;
  }
  return n;
};

describe('a warning on the ground', () => {
  // every skill that draws its mark when it starts and aims it at somebody
  const aimed = Object.entries(MONSTERS).flatMap(([def, d]) =>
    d.skills.filter(s => s.start && s.lock).map(s => [def, s] as const),
  );
  it('covers the skills it ought to', () =>
    expect(aimed.map(([, s]) => s.id).sort()).toEqual(['charge', 'gaze', 'leapfall', 'pounce', 'spill', 'vomit']));
  for (const [def, s] of aimed)
    it(`${def}: ${s.id} lands where it was drawn, wherever the hero has gone since`, () => {
      const f = field(),
        m = foe(f, def, Math.max(3.5, s.min ?? 0));
      f.w.events.length = 0;
      f.w.mobAction(m, s, f.g.u);
      const a = m.act!,
        drawn = f.w.events.find(e => e.t === 'warn' || e.t === 'warnLine')!;
      expect(drawn, 'nothing was drawn').toBeTruthy();
      for (let i = 0; i < 180 && !a.fired; i++) {
        f.g.u.y += 5 / 60;
        f.w.step(1 / 60);
        m.stagger = 0;
      }
      expect(a.fired).toBe(true);
      if (drawn.t === 'warn') expect(Math.hypot(a.aim.x - drawn.x, a.aim.y - drawn.y)).toBeLessThan(0.05);
      else expect(Math.abs(a.aim.a - drawn.a)).toBeLessThan(0.02);
    }, 30000);
  it('comes before the metal, and the metal gives a moment before it burns', () => {
    const f = field(),
      m = foe(f, 'gilded', 2.5),
      s = MONSTERS.gilded.skills.find(q => q.id === 'spill')!;
    f.w.mobAction(m, s, f.g.u);
    const a = m.act!;
    while (!a.fired) f.w.step(1 / 60);
    MONSTERS.gilded.skills.forEach(q => (m.cds[q.id] = 1e9));
    expect(hurt(f, 20)).toBe(0);
    const hp = f.g.u.hp;
    for (let i = 0; i < 60; i++) f.w.step(1 / 60);
    expect(f.g.u.hp).toBeLessThan(hp);
  });
});

describe('a volley', () => {
  it('lands once on somebody at arm\u2019s length, and once on each of two', () => {
    const f = field(),
      m = foe(f, 'marrowman', 0.9);
    m.data.dormant = true;
    m.data.wakeR = 0;
    const shots = (u: Unit) =>
      fan(f.w, u, 12, i => ({
        x: u.x,
        y: u.y,
        a: (i * Math.PI) / 6,
        speed: 5,
        art: 'ray',
        dmg: { light: 1 },
        life: 1,
      }));
    shots(m);
    expect(hurt(f, 60)).toBe(1);
    shots(m);
    shots(m);
    expect(hurt(f, 60)).toBe(2);
  });
});

describe('the rays of the Buried Sun', () => {
  it('burn once as they go by, near or far', () => {
    for (const d of [2.4, 7]) {
      const f = field(),
        b = f.g.spawnMonster(f.w, 'buriedsun', f.at.x - d, f.at.y, { rank: 3 }),
        s = MONSTERS.buriedsun.skills.find(q => q.id === 'rays')!;
      f.w.step(1 / 60);
      f.w.mobAction(b, s, f.g.u);
      // straight at him, with him standing still
      b.data.rayA = facing(f.g.u.x - b.x, f.g.u.y - b.y) - 0.7;
      for (const q of MONSTERS.buriedsun.skills) b.cds[q.id] = 1e9;
      const n = hurt(f, 240);
      expect(n, `at ${d}`).toBeGreaterThan(0);
      expect(n, `at ${d}`).toBeLessThanOrEqual(2);
    }
  }, 30000);
  it('leave a side to step to right up against her', () => {
    const f = field(),
      b = f.g.spawnMonster(f.w, 'buriedsun', f.at.x, f.at.y, { rank: 3 }),
      s = MONSTERS.buriedsun.skills.find(q => q.id === 'rays')!;
    f.w.step(1 / 60);
    for (const d of [0.7, 1.4, 2.2])
      for (let a = 0; a < 16; a++) {
        const k = (a * Math.PI) / 8;
        f.g.u.x = b.x + Math.sin(k) * d;
        f.g.u.y = b.y + Math.cos(k) * d;
        f.g.u.hp = f.g.u.maxHp;
        b.data.passed = {};
        b.data.rayA = 0;
        s.fire(f.w, b, { x: 0, y: 0, a: 0 } as never, { n: 0 } as never);
        // across the rays nobody is touched, along them everybody is, unless he stands under her
        if (a % 8 === 4) expect(f.g.u.hp, `${d} across`).toBe(f.g.u.maxHp);
        if (a % 8 === 0) expect(f.g.u.hp, `${d} along`).toBeLessThan(f.g.u.maxHp);
      }
  });
});

describe('the refrain of Cantor Hollin', () => {
  it('counts an arm of notes once, however near he stands', () => {
    for (const d of [1.8, 6]) {
      const f = field(),
        b = f.g.spawnMonster(f.w, 'cantorhollin', f.at.x - d, f.at.y, { rank: 3 }),
        s = MONSTERS.cantorhollin.skills.find(q => q.id === 'refrain')!;
      f.w.step(1 / 60);
      f.w.mobAction(b, s, f.g.u);
      for (const q of MONSTERS.cantorhollin.skills) b.cds[q.id] = 1e9;
      const n = hurt(f, 300);
      expect(n, `at ${d}`).toBeGreaterThan(0);
      // three arms, four and a half turns of a third each
      expect(n, `at ${d}`).toBeLessThanOrEqual(5);
    }
  }, 30000);
  it('keeps the count with her, because the clock of the next place starts at nothing', () => {
    const f = field(),
      b = f.g.spawnMonster(f.w, 'cantorhollin', f.at.x - 2, f.at.y, { rank: 3 });
    expect(passed(f.w, b, f.g.u, 1)).toBe(false);
    expect(passed(f.w, b, f.g.u, 1)).toBe(true);
    expect(Object.keys(f.g.u.data)).not.toContain('passed');
  });
});

describe('sight along a row', () => {
  it('is open in an open field, from exactly on the edge of a cell too', () => {
    const open = new Uint8Array(400);
    for (const [ax, ay, bx, by] of [
      [4, 5, 12, 5],
      [12, 5, 4, 5],
      [5, 4, 5, 12],
      [5, 12, 5, 4],
      [4.6, 5, 12, 5],
      [5, 5, 5, 5],
      [3, 3, 9, 9],
      [9, 9, 3, 3],
    ])
      expect(lineOfSight(open, 20, 20, ax, ay, bx, by), `${ax},${ay} to ${bx},${by}`).toBe(true);
    const wall = new Uint8Array(400);
    wall[8 + 5 * 20] = 1;
    expect(lineOfSight(wall, 20, 20, 4, 5, 12, 5)).toBe(false);
  });
});
