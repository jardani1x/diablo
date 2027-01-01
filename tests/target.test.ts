import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { dirX, facing } from '../src/core/math';
import type { ClassId } from '../src/data/classes';
import { CLASS_SKILLS, SKILLS } from '../src/data/skills';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { AWAY, CARRIES, PLACED } from '../src/sim/target';
import type { Unit } from '../src/sim/types';

/** Open ground on the moor with nobody on it, so that every monster in a test is one the test put there. */
let g: Game,
  at = { x: 0, y: 0 };
const start = (cls: ClassId, skill?: string) => {
  g = new Game(outfit(newChar('T', cls), new Rng(5)), { stash: [], gold: 0 }, 5);
  g.ch.lvl = 30;
  g.start();
  g.enter('moor', 'entry');
  const w = g.w,
    L = w.level;
  if (!at.x) {
    let best = -Infinity;
    for (let x = 14; x < L.w - 14; x += 3)
      for (let y = 14; y < L.h - 14; y += 3) {
        let n = 0;
        for (let i = -12; i <= 12; i += 2)
          for (let j = -12; j <= 12; j += 2) if (L.nav.fits(x + i, y + j, 0.5) && w.sees(x, y, x + i, y + j)) n++;
        // and room to run: nothing in the way for five metres to either side
        for (let i = -5; i <= 5; i += 0.5) for (const j of [-0.5, 0, 0.5]) if (!L.nav.fits(x + i, y + j, 0.5)) n -= 100;
        if (n > best) {
          best = n;
          at = { x, y };
        }
      }
  }
  w.units = [g.u];
  w.teleport(g.u, at.x, at.y);
  if (skill) {
    g.ch.skills = { [skill]: 8 };
    g.u.dirty = true;
  }
  Object.assign(g.ctl.i, { assist: true, seek: true });
  tick();
  g.u.a = facing(1, 0);
};
/** Somebody who stands where they are put, x metres in front of the hero (who looks along x) and y to the side. */
const put = (x: number, y: number, dormant = false): Unit => {
  const m = g.spawnMonster(g.w, 'gravewoken', at.x + x, at.y + y, { dormant });
  m.data.baseHp = 1e7;
  g.w.refresh(m);
  m.hp = m.maxHp;
  return m;
};
const tick = (n = 1) => {
  for (let i = 0; i < n; i++) {
    for (const m of g.w.units) if (m.team === 1) m.root = m.stun = 1e9;
    g.u.invuln = 1e9;
    g.u.mp = g.u.maxMp;
    g.step(1 / 60);
  }
};
const who = (id: string) => g.ctl.meant(id)?.id ?? null;
/** Hold a skill for a while. Whom did it hit first? */
const strike = (id: string, s = 2) => {
  g.ctl.i.hold = id;
  for (let i = 0; i < s * 60; i++) {
    g.w.events.length = 0;
    tick();
    const e = g.w.events.find(e => e.t === 'hit' && e.src === g.u.id);
    if (e) return e.u as number;
  }
  return null;
};
/** Run one way for a while with nobody pointed at, then let go. */
const run = (x: number, y: number, s = 0.6) => {
  g.ctl.i.mx = x;
  g.ctl.i.my = y;
  tick(s * 60);
  g.ctl.i.mx = g.ctl.i.my = 0;
};

describe('stopping after a run and striking, with a thumb or a pad', () => {
  it('a bow turns to the one behind', () => {
    start('amazon');
    const m = put(-4, 0);
    run(1, 0);
    expect(strike('strike')).toBe(m.id);
  });
  it('so does a hand weapon, and it takes the steps that are missing', () => {
    start('barbarian');
    const m = put(-0.5, 0.6);
    run(1, 0, 0.5);
    const d = () => Math.hypot(m.x - g.u.x, m.y - g.u.y),
      was = d();
    expect(was).toBeGreaterThan(2);
    expect(strike('strike')).toBe(m.id);
    expect(d()).toBeLessThan(was);
  });
  it('round a gravestone too', () => {
    start('barbarian');
    const m = put(-3, 0),
      nav = g.w.level.nav;
    nav.setRect(at.x - 1.8, at.y - 0.6, at.x - 1.2, at.y + 0.6, 1);
    nav.buildClearance();
    tick();
    expect(nav.clearLine(g.u.x, g.u.y, m.x, m.y)).toBe(false);
    expect(strike('strike')).toBe(m.id);
  });
  it('but not round a whole fence', () => {
    start('barbarian');
    const m = put(-3, 0);
    tick();
    expect(who('strike')).toBe(m.id);
    const nav = g.w.level.nav;
    nav.setRect(at.x - 1.6, at.y - 6, at.x - 1.2, at.y + 6, 1);
    nav.buildClearance();
    expect(g.w.sees(g.u.x, g.u.y, m.x, m.y)).toBe(true);
    expect(who('strike')).toBeNull();
  });
  it('it did not before, and does not with that switched off', () => {
    start('amazon');
    put(-4, 0);
    g.ctl.i.seek = false;
    run(1, 0);
    expect(strike('strike')).toBeNull();
  });
  it('the nearest is the one, wherever the hero was looking', () => {
    start('amazon');
    const near = put(-2.5, 0);
    put(7, 0);
    tick();
    expect(who('strike')).toBe(near.id);
  });
  it('between two about as near, it stays with the one that is being fought', () => {
    start('amazon');
    const a = put(4, 0),
      b = put(-3.6, 0);
    tick();
    expect(who('strike')).toBe(a.id);
    g.u.a = facing(-1, 0);
    expect(who('strike')).toBe(b.id);
  });
  it('nobody is dragged in from beyond the edge of the picture, or woken, or dug up, or shot at through a wall', () => {
    start('amazon');
    put(-10.5, 0);
    put(-3, 0, true);
    put(0, 3).data.buried = true;
    put(0, -3).dead = true;
    tick();
    expect(who('strike')).toBeNull();
    const m = put(-5, 0);
    tick();
    expect(who('strike')).toBe(m.id);
    const sees = g.w.sees;
    g.w.sees = () => false;
    expect(who('strike')).toBeNull();
    g.w.sees = sees;
  });
  it('one far off is still struck when the hero looks that way', () => {
    start('amazon');
    const m = put(10.5, 0);
    tick();
    expect(who('strike')).toBe(m.id);
  });
  it('one who was tapped comes before the nearest', () => {
    start('amazon');
    put(-2, 0);
    const m = put(5, 3);
    tick();
    g.ctl.i.unit = m.id;
    expect(strike('strike')).toBe(m.id);
  });
});

describe('still running', () => {
  it('who is in the way comes first, even if somebody behind is nearer', () => {
    start('amazon');
    put(-2, 0);
    const m = put(6, 0);
    tick();
    g.ctl.i.mx = 1;
    expect(who('strike')).toBe(m.id);
  });
  it('shoots back at whoever is behind when nobody is in the way', () => {
    start('amazon');
    const m = put(-4, 0);
    tick();
    g.ctl.i.mx = 1;
    expect(strike('strike')).toBe(m.id);
  });
  it('somebody running away with a hand weapon is not turned round', () => {
    start('barbarian');
    put(-3.2, 0);
    tick();
    const x = g.u.x;
    g.ctl.i.mx = 1;
    expect(who('strike')).toBeNull();
    strike('strike', 0.5);
    expect(g.u.x).toBeGreaterThanOrEqual(x);
  });
});

describe('skills that are not for the nearest', () => {
  it('a leap away goes where the hero looks, not onto whoever is behind', () => {
    start('sorcerer', 'skip');
    put(-3, 0);
    tick();
    g.u.a = facing(1, 0);
    const x = g.u.x;
    strike('skip', 0.7);
    expect(g.u.x).toBeGreaterThan(x + 3);
  });
  it('a charge follows the thumb of somebody running away, and goes for whoever is behind once they stop', () => {
    start('paladin', 'charge');
    const m = put(-4, 0);
    tick();
    g.ctl.i.mx = 1;
    expect(who('charge')).toBeNull();
    const x = g.u.x;
    strike('charge', 0.4);
    expect(g.u.x).toBeGreaterThan(x + 2);
    g.ctl.i.mx = 0;
    expect(Math.hypot(m.x - g.u.x, m.y - g.u.y)).toBeGreaterThan(6);
    g.w.teleport(g.u, at.x, at.y);
    g.u.cds = {};
    expect(who('charge')).toBe(m.id);
  });
  it('each one that takes the hero along is on the list', () => {
    const all = Object.values(CLASS_SKILLS)
      .flat()
      .filter(s => /\.(dash|teleport)\(u\b/.test(String(s.fire)));
    expect(all.map(s => s.id).sort()).toEqual([...CARRIES].sort());
  });
  it('each one that is put down on the ground is on the list, so that a mouse can say where', () => {
    // done by looking at what it does: one that asks for a spot and gets a target instead would be moved
    const all = Object.values(CLASS_SKILLS)
      .flat()
      .filter(s => /spotAt|\bspot\b/.test(String(s.fire)) && !s.self);
    expect(all.length).toBeGreaterThan(10);
    for (const s of all) if (s.id !== 'shadowstep') expect(PLACED.has(s.id), s.id).toBe(true);
    for (const id of [...PLACED, ...AWAY]) expect(SKILLS[id], id).toBeTruthy();
  });
});

describe('with a mouse on empty ground', () => {
  const point = (x: number, y: number) => Object.assign(g.ctl.i, { assist: false, ax: at.x + x, ay: at.y + y });
  it('goes to whoever is nearly under the pointer, then to the nearest', () => {
    start('amazon');
    const a = put(6, 0.8);
    tick();
    point(6, 0);
    expect(who('strike')).toBe(a.id);
    const b = put(-3, 0);
    tick();
    expect(who('strike')).toBe(a.id);
    point(0, 5);
    expect(who('strike')).toBe(b.id);
  });
  it('with Shift, or a skill for a piece of ground, exactly where it is pointed', () => {
    start('amazon', 'blackrain');
    put(-3, 0);
    tick();
    point(0, 5);
    expect(who('blackrain')).toBeNull();
    expect(who('strike')).not.toBeNull();
    g.ctl.i.stand = true;
    expect(who('strike')).toBeNull();
  });
  it('a skill that goes on for as long as it is held stays on them too, and does not swing back to the pointer', () => {
    start('sorcerer', 'furnacebreath');
    const m = put(-3, 0);
    tick();
    point(4, 0);
    expect(strike('furnacebreath', 1.5)).toBe(m.id);
    tick(20);
    expect(dirX(g.u.a)).toBeLessThan(-0.9);
  });
});

describe('the door home', () => {
  const opens = (s: number) => {
    for (let i = 0; i < s * 60 && !g.portal; i++) tick();
    return !!g.portal;
  };
  it('asked for in the middle of a swing, comes after it, even with the button still down', () => {
    start('barbarian');
    put(1.2, 0);
    tick();
    g.ctl.i.hold = 'strike';
    tick(4);
    expect(g.u.act?.id).toBe('strike');
    g.ctl.i.press.push('portal');
    expect(opens(3)).toBe(true);
  });
  it('is not remembered for ever: somebody who goes on with something long has thought better of it', () => {
    start('sorcerer', 'furnacebreath');
    put(3, 0);
    tick();
    g.ctl.i.hold = 'furnacebreath';
    tick(10);
    g.ctl.i.press.push('portal');
    tick(120);
    g.ctl.i.hold = null;
    expect(opens(2)).toBe(false);
  });
});
