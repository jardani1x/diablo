import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import type { Unit } from '../src/sim/types';

/** A hero on the moor beside one enemy who will neither die nor hit back, in the middle of a swing. */
function duel(cls: 'barbarian' | 'sorcerer' = 'barbarian') {
  const g = new Game(outfit(newChar('T', cls), new Rng(3)), { stash: [], gold: 0 }, 3);
  g.start();
  g.enter('moor', 'entry');
  const w = g.w,
    u = g.u;
  for (const m of w.units) if (m.team === 1) m.stun = 1e6;
  const foe = w.units.find(m => m.team === 1 && !m.boss)! as Unit;
  const p = w.level.nav.nearestFree(foe.x + 1.1, foe.y, 0.4, 3)!;
  w.teleport(u, p.x, p.y);
  foe.maxHp = foe.hp = 1e9;
  u.invuln = 1e6;
  u.mp = u.maxMp = 1e4;
  const hits: number[] = [],
    casts: string[] = [],
    went: string[] = [];
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      g.step();
      for (const e of w.events.splice(0)) {
        if (e.t === 'hit' && e.u === foe.id && !e.dot) hits.push(e.d);
        if (e.t === 'dodge') went.push(e.t);
      }
      if (u.act && u.act !== seen) casts.push((seen = u.act).id);
    }
  };
  let seen: unknown = null;
  const I = g.ctl.i;
  I.unit = foe.id;
  I.ax = foe.x;
  I.ay = foe.y;
  const start = (id: string) => {
    I.press.push('skill:' + id);
    for (let i = 0; i < 90 && u.act?.id !== id; i++) step();
    expect(u.act?.id).toBe(id);
    return u.act!;
  };
  const dodge = () => I.press.push('dodge');
  const finish = () => {
    for (let i = 0; i < 240 && u.act; i++) step();
  };
  return { g, w, u, foe, hits, casts, went, step, start, dodge, finish, I };
}

describe('a sidestep that cannot start changes nothing', () => {
  /** The same swing, left alone. What a refused sidestep has to match to the frame. */
  const alone = (id: string) => {
    const d = duel();
    const mp = d.u.mp;
    const a = d.start(id);
    let n = 0;
    while (d.u.act === a && n < 500) {
      d.step();
      n++;
    }
    d.step(20);
    return { hits: d.hits, n, spent: mp - d.u.mp, cds: { ...d.u.cds } };
  };
  const refused = (id: string, bar: (d: ReturnType<typeof duel>) => void) => {
    const d = duel();
    const mp = d.u.mp;
    const a = d.start(id);
    bar(d);
    d.dodge();
    let n = 0;
    while (d.u.act === a && n < 500) {
      d.step();
      n++;
    }
    d.step(20);
    return { hits: d.hits, n, spent: mp - d.u.mp, cds: { ...d.u.cds }, went: d.went, casts: d.casts };
  };

  for (const [what, bar] of [
    ['a rooted hero', (d: ReturnType<typeof duel>) => (d.u.root = 9)],
    ['a cooldown longer than the buffer', (d: ReturnType<typeof duel>) => (d.u.cds.dodge = d.w.time + 2)],
  ] as const)
    it(what, () => {
      const was = alone('cleave');
      const now = refused('cleave', bar);
      expect(was.hits.length).toBe(1);
      expect(now.went).toEqual([]);
      expect(now.hits.length).toBe(1);
      expect(now.n).toBe(was.n); // the same recovery, to the frame
      expect(now.spent).toBeCloseTo(was.spent, 0); // paid once, and not given back
      expect(now.casts).toEqual(['cleave']);
    });

  it('leaves the cooldown of the skill and of the sidestep as they were', () => {
    const d = duel();
    d.start('cleave');
    const before = { ...d.u.cds, dodge: (d.u.cds.dodge = d.w.time + 2) };
    d.dodge();
    d.finish();
    expect(d.u.cds).toEqual(before);
  });

  it('does not lift a stagger', () => {
    const d = duel();
    d.start('strike');
    d.finish(); // within reach by now
    d.hits.length = d.casts.length = 0;
    d.u.cds.dodge = d.w.time + 2;
    d.u.stagger = 0.6;
    d.dodge();
    d.I.hold = 'strike';
    d.step(12);
    expect(d.casts).toEqual([]); // not even one that is started and dropped again every other step
    expect(d.hits).toHaveLength(0);
  });

  it('does not break off something that cannot be broken off', () => {
    const d = duel();
    const a = d.start('cleave');
    a.uninterruptible = true;
    d.dodge();
    d.step(1);
    expect(d.u.act).toBe(a);
    d.finish();
    expect(d.hits).toHaveLength(1);
    expect(d.went).toHaveLength(0);
  });

  it('does not put out a channel', () => {
    const d = duel('sorcerer');
    d.g.ch.skills.furnacebreath = 1;
    d.g.ch.lvl = 20;
    d.g.w.refresh(d.u);
    d.I.hold = 'furnacebreath';
    const a = d.start('furnacebreath');
    d.u.cds.dodge = d.w.time + 2;
    d.dodge();
    d.step(20);
    expect(d.u.act).toBe(a);
    expect(d.casts).toEqual(['furnacebreath']);
    d.u.cds.dodge = 0;
    d.dodge();
    d.step(1);
    expect(d.went).toHaveLength(1);
  });
});

describe('a sidestep that can start still breaks off a swing', () => {
  it('waits out a cooldown that ends while the press is remembered', () => {
    const d = duel();
    const a = d.start('cleave');
    d.u.cds.dodge = d.w.time + 0.1;
    d.dodge();
    d.step(3);
    expect(d.u.act).toBe(a);
    d.step(6);
    expect(d.went).toHaveLength(1);
    d.finish();
    expect(d.hits).toHaveLength(0); // it was broken off before it landed
  });
  it('before it lands: no hit, and it was still paid for', () => {
    const d = duel();
    const mp = d.u.mp;
    d.start('cleave');
    const paid = mp - d.u.mp;
    expect(paid).toBeGreaterThan(0);
    d.dodge();
    d.finish();
    d.step(20);
    expect(d.went).toHaveLength(1);
    expect(d.hits).toHaveLength(0);
    expect(d.casts).toEqual(['cleave', 'dodge']);
    expect(d.u.cds.dodge).toBeGreaterThan(d.w.time);
  });
  it('after it lands: the one hit counts once', () => {
    const d = duel();
    const a = d.start('cleave');
    for (let i = 0; i < 120 && !a.fired; i++) d.step();
    d.step(1);
    expect(d.hits).toHaveLength(1);
    d.dodge();
    d.finish();
    d.step(20);
    expect(d.went).toHaveLength(1);
    expect(d.hits).toHaveLength(1);
  });
});
