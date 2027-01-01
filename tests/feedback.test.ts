import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import type { GameEvent, MobSkill, Unit } from '../src/sim/types';

/** The hero and one of the dead, who both hold still, and everything that is said about what they do to each other. */
function pair() {
  const g = new Game(outfit(newChar('T', 'barbarian'), new Rng(3)), { stash: [], gold: 0 }, 3);
  g.start();
  g.enter('moor', 'entry');
  const w = g.w,
    u = g.u;
  const foe = w.units.find(m => m.team === 1 && !m.boss && !m.data.buried)! as Unit;
  for (const m of w.units) if (m.team === 1 && m !== foe) m.dead = m.noCorpse = true;
  const p = w.level.nav.nearestFree(foe.x + 1.2, foe.y, 0.4, 3)!;
  w.teleport(u, p.x, p.y);
  w.events.length = 0;
  for (const q of [u, foe]) {
    q.hp = q.maxHp = 1e6;
    q.invuln = 0;
    q.st.evade = q.st.block = q.st.crit = 0;
  }
  foe.stun = 1e6;
  foe.aggro = true;
  const heard = (t: string): GameEvent[] => w.events.filter(e => e.t === t);
  const hush = () => (w.events.length = 0);
  const step = (n = 1) => {
    const out: GameEvent[] = [];
    for (let i = 0; i < n; i++) {
      g.step();
      out.push(...w.events.splice(0));
    }
    return out;
  };
  return { g, w, u, foe, heard, hush, step };
}
/** Something with a wind-up and a warning, that the enemy can be made to do. */
const SLAM = {
  id: 'slam',
  cd: 6,
  range: 9,
  time: 1.2,
  hit: 0.7,
  anim: 'attack',
  start: (w: any, u: Unit) => w.warn(u.x, u.y, 4, 0.84, { u: u.id }),
  fire: (w: any, u: Unit) => w.circle(u, u.x, u.y, 4, { phys: 5 }),
} as unknown as MobSkill;

describe('what became of a blow', () => {
  it('is told by one event, and never by two', () => {
    for (const back of [false, true]) {
      const p = pair();
      const [a, b] = back ? [p.foe, p.u] : [p.u, p.foe];
      const blow = () => (p.hush(), p.w.hit(a, b, { phys: 20 }, { noCrit: true }));
      expect(blow()).toBeGreaterThan(0);
      expect(p.w.events.map(e => e.t)).toEqual(['hit']);
      expect(p.w.events[0]).toMatchObject({ u: b.id, src: a.id, e: 'phys' });
      b.stun = 0;
      b.st.block = 1000;
      while (blow() !== 0);
      expect(p.w.events).toEqual([expect.objectContaining({ t: 'block', u: b.id, src: a.id })]);
      b.st.block = 0;
      b.st.evade = 1000;
      while (blow() !== 0);
      expect(p.w.events).toEqual([expect.objectContaining({ t: 'evade', u: b.id, src: a.id })]);
    }
  });
  it('says how much was resisted, of whatever did the most', () => {
    const p = pair();
    p.foe.res.fire = 60;
    p.w.hit(p.u, p.foe, { fire: 100, phys: 1 }, { spell: true, noCrit: true });
    expect(p.heard('hit')[0]).toMatchObject({ e: 'fire', res: 60 });
    p.hush();
    p.w.hit(p.u, p.foe, { cold: 100 }, { spell: true, noCrit: true });
    expect(p.heard('hit')[0].res).toBe(p.foe.res.cold ?? 0);
    p.hush();
    p.u.st.resF = 50;
    p.w.hit(p.foe, p.u, { fire: 100 }, { spell: true, noCrit: true });
    expect(p.heard('hit')[0]).toMatchObject({ u: p.u.id, res: 50 + (p.u.st.resAll ?? 0) });
  });
  it('says what somebody is immune to, or that nothing will do yet, and not at every blow', () => {
    const p = pair();
    p.foe.data.imm = ['fire'];
    for (let i = 0; i < 5; i++) p.w.hit(p.u, p.foe, { fire: 100 }, { spell: true });
    expect(p.heard('immune')).toEqual([expect.objectContaining({ u: p.foe.id, e: 'fire' })]);
    expect(p.heard('hit')).toHaveLength(0);
    p.w.time += 5;
    p.hush();
    p.foe.data.imm = undefined;
    p.foe.data.immune = true;
    for (let i = 0; i < 5; i++) p.w.hit(p.u, p.foe, { phys: 100 });
    expect(p.heard('immune')).toHaveLength(1);
    expect(p.heard('immune')[0].e).toBeUndefined();
  });
  it('a swing at somebody who has gone is a miss, once', () => {
    const p = pair(),
      I = p.g.ctl.i;
    I.unit = p.foe.id;
    I.ax = p.foe.x;
    I.ay = p.foe.y;
    I.press.push('skill:strike');
    let out: GameEvent[] = [];
    for (let i = 0; i < 60 && !p.u.act; i++) out.push(...p.step());
    expect(p.u.act?.id).toBe('strike');
    // out of reach of the arm, and near enough to have been meant
    const q = p.w.level.nav.nearestFree(p.foe.x + (p.foe.x - p.u.x) * 1.6, p.foe.y + (p.foe.y - p.u.y) * 1.6, 0.4, 2)!;
    p.w.teleport(p.foe, q.x, q.y);
    I.unit = null;
    out = [];
    while (p.u.act) out.push(...p.step());
    expect(out.filter(e => e.t === 'miss')).toEqual([expect.objectContaining({ u: p.foe.id, src: p.u.id })]);
    expect(out.filter(e => e.t === 'hit' && e.src === p.u.id)).toHaveLength(0);
  });
  it('a blow that lands during a sidestep says that it was sidestepped', () => {
    const p = pair();
    p.g.ctl.i.press.push('dodge');
    for (let i = 0; i < 10 && p.u.act?.id !== 'dodge'; i++) p.step();
    expect(p.u.act?.id).toBe('dodge');
    p.w.hit(p.foe, p.u, { phys: 50 }, { melee: true });
    expect(p.w.events.map(e => e.t)).toEqual(['slip']);
    expect(p.w.events[0]).toMatchObject({ u: p.u.id, src: p.foe.id });
  });
});

describe('an action that is stopped', () => {
  it('of an enemy: says so, and takes its warning back', () => {
    for (const how of ['stun', 'stagger', 'death'] as const) {
      const p = pair();
      p.foe.stun = 0;
      p.w.mobAction(p.foe, SLAM, p.u);
      expect(p.foe.act?.id).toBe('slam');
      expect(p.heard('warn')).toEqual([expect.objectContaining({ r: 4, by: p.foe.id })]);
      expect(p.w.danger(p.foe.x + 1, p.foe.y)).toBe(true);
      expect(p.w.danger(p.foe.x + 6, p.foe.y)).toBe(false);
      if (how === 'stun') p.w.stun(p.foe, 2);
      else if (how === 'stagger') p.w.hit(p.u, p.foe, { phys: p.foe.maxHp }, { melee: true, noCrit: true });
      else p.w.kill(p.foe, p.u);
      expect(p.foe.act).toBeNull();
      expect(p.w.danger(p.foe.x + 1, p.foe.y)).toBe(false);
      expect(p.heard(how === 'death' ? 'die' : 'broken')).toEqual([
        expect.objectContaining(how === 'death' ? { u: p.foe.id } : { u: p.foe.id, id: 'slam', big: true }),
      ]);
      // and the blow itself never comes
      p.foe.stun = 1e6;
      expect(p.step(120).filter(e => e.t === 'hit' && e.u === p.u.id && !e.dot)).toHaveLength(0);
    }
  });
  it('of the hero: says so when he is stunned', () => {
    const p = pair();
    p.g.ctl.i.unit = p.foe.id;
    p.g.ctl.i.press.push('skill:strike');
    for (let i = 0; i < 60 && !p.u.act; i++) p.step();
    expect(p.u.act?.fired).toBe(false);
    p.w.stun(p.u, 1);
    expect(p.heard('broken')).toEqual([expect.objectContaining({ u: p.u.id, big: true })]);
    expect(p.heard('broken')[0].self).toBeUndefined();
  });
  it('a warning is forgotten when its time is up', () => {
    const p = pair();
    p.w.warn(p.u.x, p.u.y, 5, 0.5, { inner: 2 });
    expect(p.w.danger(p.u.x + 3, p.u.y)).toBe(true);
    expect(p.w.danger(p.u.x + 0.5, p.u.y)).toBe(false);
    p.step(40);
    expect(p.w.danger(p.u.x + 3, p.u.y)).toBe(false);
    expect(p.w.dangers).toHaveLength(0);
  });
});
