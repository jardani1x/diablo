import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { MEND } from '../src/sim/stats';

const play = () => {
  const g = new Game(outfit(newChar('T', 'barbarian'), new Rng(3)), { stash: [], gold: 0 }, 3);
  g.start();
  g.enter('moor', 'entry');
  g.w.units = [g.u];
  g.step();
  g.u.invuln = 0;
  return g;
};
/** Hundredths of the whole Life that came back in a second, with nobody about. */
const rate = (g: Game, s = 1) => {
  const was = g.u.hp;
  for (let i = 0; i < s * 60; i++) {
    g.w.units = [g.u];
    g.step();
  }
  return (100 * (g.u.hp - was)) / g.u.maxHp / s;
};
const hurt = (g: Game) => {
  g.u.invuln = 0;
  g.w.hit(null, g.u, { phys: g.u.maxHp * 0.2 }, { noBlock: true, dot: true });
};

describe('wounds close by themselves', () => {
  it('quickly when it is quiet, without a phial, and not past the brim', () => {
    const g = play(),
      red = g.ch.red;
    g.u.hp = g.u.maxHp * 0.3;
    expect(rate(g)).toBeCloseTo(MEND.quick, 1);
    rate(g, 40);
    expect(g.u.hp).toBe(g.u.maxHp);
    expect(g.ch.red).toBe(red);
  });
  it('slowly after being hurt, until the time is up', () => {
    const g = play();
    hurt(g);
    expect(rate(g, 4)).toBeCloseTo(MEND.slow, 1);
    rate(g, MEND.after - 4 + 0.1);
    expect(rate(g)).toBeCloseTo(MEND.quick, 1);
  });
  it('shooting somebody from afar is fighting too, and so is having it done', () => {
    const g = play();
    for (const by of ['self', 'servant']) {
      const m = g.spawnMonster(g.w, 'gravewoken', g.u.x + 3, g.u.y, {});
      m.data.baseHp = 1e7;
      g.w.refresh(m);
      m.hp = m.maxHp;
      const s = by === 'self' ? g.u : g.w.summon(g.u, 'hartking', g.u.x, g.u.y + 1, { hp: 100, dmg: 5, max: 1 })!;
      g.u.data.fought = undefined;
      expect(g.w.hit(s, m, { phys: 5 }, {}), by).toBeGreaterThan(0);
      expect(g.u.data.fought, by).toBe(g.w.time);
    }
  });
  it('the quiet is kept on the way to another place, where the clock is a different one', () => {
    const g = play();
    rate(g, 30);
    hurt(g);
    const left = () => g.w.time - g.u.data.fought;
    const was = left();
    g.enter('weald', 'entry');
    expect(left()).toBeCloseTo(was, 5);
    g.u.hp = g.u.maxHp * 0.3;
    rate(g, MEND.after + 0.1);
    expect(rate(g)).toBeCloseTo(MEND.quick, 1);
  });
  it('the dead stay dead', () => {
    const g = play();
    g.u.hp = 0;
    g.u.dead = true;
    rate(g, 1);
    expect(g.u.hp).toBe(0);
  });
  it('a red phial is still worth six times what the quiet gives in the same time', () => {
    const g = play();
    g.u.hp = g.u.maxHp * 0.2;
    g.ctl.i.press.push('red');
    expect(rate(g, 3) * 3).toBeGreaterThan(MEND.quick * 3 * 6);
  });
});
