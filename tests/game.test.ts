import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { SKILLS } from '../src/data/skills';
import { newChar, suits } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { rollItem } from '../src/sim/loot';
import type { Unit } from '../src/sim/types';

const start = (cls: 'amazon' | 'paladin' | 'sorcerer' = 'paladin') => {
  const g = new Game(outfit(newChar('T', cls), new Rng(11)), { stash: [], gold: 0 }, 11);
  g.start();
  return g;
};
const run = (g: Game, s: number) => {
  const seen: string[] = [];
  for (let i = 0; i < s * 60; i++) {
    g.step();
    for (const e of g.w.events) seen.push(e.t);
    g.w.events.length = 0;
  }
  return seen;
};
const boss = (g: Game, id: string) => g.w.units.find(u => u.def === id && !u.dead)!;
const wake = (g: Game, b: Unit) => {
  const a = g.w.level.arena!;
  g.w.teleport(g.u, a.x, a.y + 5);
  run(g, 1);
  g.u.invuln = 99;
  b.data.immune = false;
  b.invuln = 0;
};
const slay = (g: Game, id: string) => {
  const b = boss(g, id);
  wake(g, b);
  for (let i = 0; i < 200 && !b.dead; i++) {
    b.invuln = 0;
    b.data.immune = false;
    g.w.hit(g.u, b, { phys: 1e6 }, {});
    run(g, 0.05);
  }
  return b.dead;
};

describe('the game', () => {
  it('knows which weapons a skill can use', () => {
    expect(suits(SKILLS.splitshot, 'bow')).toBe(true);
    expect(suits(SKILLS.splitshot, 'staff')).toBe(false);
    expect(suits(SKILLS.cinderbolt, 'bow')).toBe(true);
    expect(suits({ weapon: 'melee' }, 'wand')).toBe(false);
    expect(suits({ weapon: 'melee' }, 'claw')).toBe(true);
  });
  it('lets a missile kill a boss while the boss has missiles and fires of its own in the air', () => {
    const g = start('amazon');
    g.enter('ossuary2', 'entry');
    const b = boss(g, 'mothermarrow');
    wake(g, b);
    for (let i = 0; i < 12; i++) g.w.shoot(b, { a: i, speed: 2, art: 'bone', dmg: { phys: 1 }, life: 9 });
    g.w.zone({ owner: b, x: g.u.x, y: g.u.y, r: 2, dur: 9, tick: 0.5, art: 'fire', dmg: { fire: 1 } });
    b.hp = 1;
    b.act = null;
    g.w.shoot(g.u, { x: b.x, y: b.y - 0.2, a: 0, speed: 3, art: 'arrow', dmg: { phys: 1e6 }, life: 2, pierce: 9 });
    for (let i = 0; i < 12; i++) g.w.shoot(b, { a: i, speed: 2, art: 'bone', dmg: { phys: 1 }, life: 9 });
    run(g, 1);
    expect(b.dead).toBe(true);
    expect(g.w.projs.filter(p => p.owner.team === 1)).toHaveLength(0);
    expect(g.w.zones.filter(z => z.owner.team === 1)).toHaveLength(0);
  });
  it('can be finished, and keeps what was won even if the page closes at once', () => {
    const g = start();
    g.gainXp(400000, true);
    g.enter('barrow2', 'entry');
    expect(slay(g, 'sexton')).toBe(true);
    run(g, 12);
    expect(slay(g, 'buriedsun')).toBe(true);
    expect(g.ch.nights).toBe(1);
    g.u.invuln = 8;
    g.goHome();
    expect(g.inTown).toBe(true);
    g.setNight(1);
    expect(g.ch.night).toBe(1);
  }, 20000);
  it('still raises the sun for somebody who died before it rose', () => {
    const g = start();
    g.gainXp(400000, true);
    g.enter('barrow2', 'entry');
    slay(g, 'sexton');
    g.u.invuln = 0;
    g.w.kill(g.u, null, 'phys', 1);
    run(g, 1);
    g.respawn();
    g.enter('barrow2', 'entry');
    g.u.invuln = 99; // whatever lives there would kill somebody standing still
    run(g, 14);
    expect(boss(g, 'buriedsun')).toBeTruthy();
  }, 20000);
  it('does not walk you out of a gate while you reach for something beside it', () => {
    const g = start();
    g.enter('moor', 'entry');
    const e = g.w.level.exits.find(q => q.back) ?? g.w.level.exits[0];
    const walk = (thing: boolean) => {
      g.u.invuln = 99;
      const p = g.w.level.nav.nearestFree(e.x + (g.w.level.w / 2 - e.x) * 0.12, e.y + (g.w.level.h / 2 - e.y) * 0.12, 0.5, 6)!;
      g.w.teleport(g.u, p.x, p.y);
      run(g, 0.3);
      if (thing) {
        // the loot lies on the threshold itself
        g.dropItem(e.x, e.y, rollItem(g.r, 3, 1, 0, 'paladin'));
        const it = g.w.items.find(q => q.item)!;
        it.x = e.x;
        it.y = e.y;
        g.ctl.i.thing = { k: 'item', id: it.id };
      } else g.ctl.i.goto = { x: e.x, y: e.y };
      for (let i = 0; i < 240 && g.zone.id === 'moor'; i++) g.step();
    };
    walk(true);
    expect(g.ch.inv.length).toBeGreaterThan(0);
    expect(g.zone.id).toBe('moor');
    // and walking into it on purpose still works
    walk(false);
    expect(g.zone.id).toBe('lanthorn');
  });
});
