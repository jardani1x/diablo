import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import type { Unit } from '../src/sim/types';
import { Grip, type P, type Sight } from '../src/ui/aim';

/** A field with some people in it, and a pointer. */
function field(commit: boolean, foes: Record<number, P & { dead?: boolean; walled?: boolean }>, reach = 2) {
  const f = {
    foes,
    me: { x: 0, y: 0 },
    at: { x: 0, y: 0 },
    over: false,
    still: false,
    steer: false,
    walkT: 99,
    /** A name on the ground lies over whoever stands behind it. */
    label: false,
    under: () => {
      if (f.label || f.over) return null;
      const id = Object.keys(foes)
        .map(Number)
        .find(i => !foes[i].dead && Math.hypot(foes[i].x - f.at.x, foes[i].y - f.at.y) < 0.6);
      return id ?? null;
    },
    sight: (): Sight => ({
      commit,
      at: f.at,
      me: f.me,
      foe: f.under(),
      over: f.over,
      still: f.still,
      steer: f.steer,
      walkT: f.walkT,
      find: i => (foes[i] && !foes[i].dead ? foes[i] : null),
      near: i => Math.hypot(foes[i].x - f.me.x, foes[i].y - f.me.y) <= reach,
      way: i => !foes[i].walled,
    }),
  };
  const g = new Grip();
  const press = (x: number, y: number) => {
    f.at = { x, y };
    const u = f.under();
    g.down(u === null ? 'move' : 'attack', u);
  };
  const point = (x: number, y: number) => ((f.at = { x, y }), g.frame(f.sight()));
  return { f, g, press, point, now: () => g.frame(f.sight()) };
}

describe('staying with the one that was clicked', () => {
  const two = () => ({ 1: { x: 1, y: 0 }, 2: { x: 1, y: 3 } });

  it('two enemies cross: the first is kept, whoever the pointer is over', () => {
    const q = field(true, two());
    q.press(1, 0);
    expect(q.now()).toMatchObject({ unit: 1, hold: true });
    // they change places
    q.f.foes[1] = { x: 1, y: 1.8 };
    q.f.foes[2] = { x: 1, y: 0 };
    expect(q.now()).toMatchObject({ unit: 1, hold: true, at: { x: 1, y: 1.8 } });
  });
  it('and set to free, the one under the pointer is struck, as ever', () => {
    const q = field(false, two());
    q.press(1, 0);
    q.f.foes[1] = { x: 1, y: 1.8 };
    q.f.foes[2] = { x: 1, y: 0 };
    expect(q.now()).toMatchObject({ unit: 2, hold: true, at: null });
  });
  it('a new press is a new choice', () => {
    const q = field(true, two());
    q.press(1, 0);
    q.g.up();
    expect(q.now()).toMatchObject({ hold: false });
    q.press(1, 3);
    expect(q.now()).toMatchObject({ unit: 2, hold: true });
  });
  it('a walk stays a walk when somebody gets under the pointer', () => {
    const q = field(true, two());
    q.press(3, 3);
    expect(q.point(1, 0)).toMatchObject({ unit: null, hold: false, goto: { x: 1, y: 0 } });
    const free = field(false, two());
    free.press(3, 3);
    free.point(1, 0);
    expect(free.now()).toMatchObject({ unit: 1, hold: true });
  });
  it('a name on the ground over the enemy, or a button, does not lose it', () => {
    const q = field(true, two());
    q.press(1, 0);
    q.f.label = true;
    expect(q.now()).toMatchObject({ unit: 1, hold: true });
    q.f.label = false;
    q.f.over = true;
    expect(q.now()).toMatchObject({ unit: 1, hold: true });
  });
  it('it falls: not one more step, until the button comes up', () => {
    const q = field(true, two());
    q.press(1, 0);
    q.now();
    q.f.foes[1].dead = true;
    expect(q.now()).toMatchObject({ unit: null, hold: false, goto: null });
    // somebody further off, or bare ground, is not walked to
    expect(q.point(1, 3)).toMatchObject({ unit: null, hold: false, goto: null });
    expect(q.point(8, 8)).toMatchObject({ unit: null, hold: false, goto: null });
    // one who comes within arm's length, and is pointed at, is struck from where we stand
    q.f.foes[2] = { x: 0, y: 1.5 };
    expect(q.point(0, 1.5)).toMatchObject({ unit: 2, hold: true, stay: true });
    // and not followed when it leaves
    q.f.foes[2] = { x: 0, y: 5 };
    expect(q.now()).toMatchObject({ hold: false, goto: null });
  });
  it('there stops being a way to it: we stop, and do not set off again by ourselves', () => {
    const q = field(true, { 1: { x: 6, y: 0 } });
    q.press(6, 0);
    expect(q.now()).toMatchObject({ unit: 1, hold: true });
    (q.f.foes[1] as { walled?: boolean }).walled = true;
    expect(q.now()).toMatchObject({ unit: null, hold: false, goto: null });
    (q.f.foes[1] as { walled?: boolean }).walled = false;
    expect(q.now()).toMatchObject({ hold: false });
    q.g.up();
    q.press(6, 0);
    expect(q.now()).toMatchObject({ unit: 1, hold: true });
  });
  it('the walking keys go before it while it is out of reach', () => {
    const q = field(true, { 1: { x: 6, y: 0 } });
    q.press(6, 0);
    q.f.steer = true;
    expect(q.now().hold).toBe(false);
    q.f.foes[1].x = 1;
    expect(q.now()).toMatchObject({ unit: 1, hold: true });
  });
  it('standing still, it strikes and does not step', () => {
    const q = field(true, { 1: { x: 6, y: 0 } });
    q.f.still = true;
    q.f.at = { x: 6, y: 0 };
    q.g.down('attack', 1);
    expect(q.now()).toMatchObject({ unit: 1, hold: true, stay: true });
  });
});

/** A hero on the moor, one enemy who does nothing, and the grip wired to the game as input.ts wires it. */
function moor(cls: 'barbarian' | 'sorcerer' = 'barbarian', away = 5) {
  const g = new Game(outfit(newChar('T', cls), new Rng(3)), { stash: [], gold: 0 }, 3);
  g.start();
  g.enter('moor', 'entry');
  const w = g.w,
    u = g.u,
    nav = w.level.nav;
  const foe = w.units.find(m => m.team === 1 && !m.boss)! as Unit;
  for (const m of w.units) if (m.team === 1 && m !== foe) m.dead = m.noCorpse = true;
  foe.data.dormant = foe.data.immune = false;
  foe.spawnT = 0;
  foe.maxHp = foe.hp = 1e9;
  // somewhere with an open line between the two
  let at: P | null = null;
  for (let a = 0; a < 6.28 && !at; a += 0.2) {
    const p = { x: foe.x + Math.cos(a) * away, y: foe.y + Math.sin(a) * away };
    if (nav.fits(p.x, p.y, 0.4) && nav.clearLine(p.x, p.y, foe.x, foe.y, 0.4)) at = p;
  }
  w.teleport(u, at!.x, at!.y);
  u.invuln = 1e6;
  const grip = new Grip(),
    I = g.ctl.i,
    id = 'strike';
  let pointer: P = { x: foe.x, y: foe.y };
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      foe.stun = 1e6;
      const q = grip.frame({
        commit: true,
        at: pointer,
        me: u,
        foe: null,
        over: false,
        still: false,
        steer: false,
        walkT: 99,
        find: k => (w.get(k) && !w.get(k)!.dead ? w.get(k)! : null),
        near: k => g.ctl.reaches(id, w.get(k)!),
        way: k => g.ctl.canGet(id, w.get(k)!),
      });
      I.unit = q.unit;
      I.hold = q.hold ? id : null;
      I.keep = q.unit !== null;
      I.ax = q.at?.x ?? pointer.x;
      I.ay = q.at?.y ?? pointer.y;
      if (q.goto) I.goto = q.goto;
      g.step();
    }
  };
  return { g, w, u, foe, grip, I, step, point: (x: number, y: number) => void (pointer = { x, y }) };
}
const gap = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

describe('kept to, on real ground', () => {
  it('walks up to the one that was clicked and strikes it, wherever the pointer has gone', () => {
    const d = moor();
    d.grip.down('attack', d.foe.id);
    d.point(d.u.x - 9, d.u.y - 9);
    d.step(150);
    expect(d.foe.hp).toBeLessThan(1e9);
  });
  it('stops where it is when the target falls', () => {
    const d = moor('barbarian', 7);
    d.grip.down('attack', d.foe.id);
    d.step(20);
    expect(gap(d.u, d.foe)).toBeGreaterThan(2);
    d.w.kill(d.foe, null);
    d.step(2);
    const x = d.u.x,
      y = d.u.y;
    d.step(60);
    expect(gap(d.u, { x, y })).toBeLessThan(1e-6);
  });
  it('waits at the edge of marked ground, and goes on when it has been struck', () => {
    const d = moor('barbarian', 7);
    d.grip.down('attack', d.foe.id);
    d.w.warn(d.foe.x, d.foe.y, 3, 2);
    d.step(100);
    expect(gap(d.u, d.foe)).toBeGreaterThan(3);
    expect(gap(d.u, d.foe)).toBeLessThan(3 + d.u.r + 0.3);
    d.step(120);
    expect(gap(d.u, d.foe)).toBeLessThan(2.5);
  });
  it('one that was not chosen this way is followed as before', () => {
    const d = moor('barbarian', 7);
    d.w.warn(d.foe.x, d.foe.y, 3, 2);
    d.I.unit = d.foe.id;
    d.I.hold = 'strike';
    for (let i = 0; i < 110; i++) {
      d.foe.stun = 1e6;
      d.g.step();
    }
    expect(gap(d.u, d.foe)).toBeLessThan(3);
  });
  it('through a doorway: the way round is found, and walling it up ends the chase', () => {
    const d = moor('barbarian', 7);
    const { u, foe, w } = d,
      nav = w.level.nav;
    // a wall of posts across the line between them, with one gap to the side
    const dx = (foe.x - u.x) / 7,
      dy = (foe.y - u.y) / 7,
      mx = (foe.x + u.x) / 2,
      my = (foe.y + u.y) / 2;
    const post = (k: number, on: 0 | 1) => nav.setCircle(mx - dy * k, my + dx * k, 0.55, on);
    for (let k = -30; k <= 30; k++) if (Math.abs(k * 0.6 - 2.4) > 0.9) post(k * 0.6, 1);
    nav.buildClearance();
    d.grip.down('attack', foe.id);
    d.step(1);
    expect(d.grip.spent).toBe(false);
    d.step(400);
    expect(foe.hp).toBeLessThan(1e9);
  });
  it('a target shut in is not run at', () => {
    const d = moor('barbarian', 7);
    const { foe, w, u } = d,
      nav = w.level.nav;
    for (let a = 0; a < 6.28; a += 0.12) nav.setCircle(foe.x + Math.cos(a) * 3.2, foe.y + Math.sin(a) * 3.2, 0.5, 1);
    nav.buildClearance();
    const x = u.x,
      y = u.y;
    d.grip.down('attack', foe.id);
    d.step(60);
    expect(d.grip.spent).toBe(true);
    expect(gap(u, { x, y })).toBeLessThan(0.1);
  });
});
