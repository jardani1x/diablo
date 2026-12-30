import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';

/** Seconds go by with nobody able to lay a hand on anybody. */
const wait = (g: Game, s: number) => {
  for (let i = 0; i < s * 60; i++) {
    for (const m of g.w.units) if (m.team === 1) m.stun = 9;
    g.u.invuln = 1e9;
    g.step();
    g.w.events.length = 0;
  }
};
const play = () => {
  const g = new Game(outfit(newChar('T', 'barbarian'), new Rng(3)), { stash: [], gold: 0 }, 3);
  g.start();
  g.enter('moor', 'entry');
  return g;
};
const left = (g: Game, id: string) => (g.u.cds[id] ?? 0) - g.w.time;
/** A sidestep and a red phial, now. */
const both = (g: Game) => {
  const I = g.ctl.i;
  g.u.hp = 1;
  I.ax = g.u.x + 3;
  I.ay = g.u.y;
  I.press.push('red', 'dodge');
  wait(g, 1 / 60);
};
/** Both were taken. */
const worked = (g: Game) => {
  const red = g.ch.red;
  both(g);
  expect(g.u.act?.id).toBe('dodge');
  expect(g.ch.red).toBe(red - 1);
};
/** What was left to wait just before going is what is left on arriving: no longer, and not forgotten. */
const carried = (g: Game, go: () => void) => {
  g.u.cds.lastbreath = g.w.time + 120;
  const ids = ['dodge', 'phial_red', 'lastbreath'],
    before = ids.map(id => left(g, id));
  for (const t of before) expect(t).toBeGreaterThan(0);
  go();
  ids.forEach((id, i) => expect(left(g, id), id).toBeCloseTo(before[i], 6));
};

describe('every place has its own clock', () => {
  it('what was used just before leaving is ready after its own few seconds, going and coming back', () => {
    const g = play();
    wait(g, 60);
    worked(g);
    carried(g, () => g.enter('churchyard', 'entry'));
    wait(g, 3);
    worked(g);
    // back to where the clock is far ahead
    carried(g, () => g.enter('moor', 'back'));
    wait(g, 3);
    worked(g);
    // and the same place again changes nothing
    carried(g, () => g.enter('moor', 'entry'));
  });

  it('nor does the Homeward Bell lose or keep anything', () => {
    const g = play();
    wait(g, 60);
    g.castPortal();
    wait(g, 2);
    const through = () => {
      const o = g.w.objs.find(q => q.kind === 'portal')!;
      g.interact({ k: 'obj', id: o.id });
    };
    worked(g);
    wait(g, 0.5);
    carried(g, through);
    expect(g.zone.id).toBe('lanthorn');
    wait(g, 3);
    worked(g);
    carried(g, through);
    expect(g.zone.id).toBe('moor');
    wait(g, 3);
    worked(g);
  });

  it('a stun long past does not count against the next one', () => {
    const g = play();
    wait(g, 30);
    g.w.stun(g.u, 1);
    wait(g, 30);
    g.enter('churchyard', 'entry');
    g.w.stun(g.u, 1);
    expect(g.u.stun).toBe(1);
  });

  it('whoever follows fights in the new place', () => {
    const g = play();
    for (const m of g.w.units) if (m.team === 1) m.dead = true;
    const pet = g.w.summon(g.u, 'marrowman', g.u.x + 1, g.u.y, { hp: 1e6, dmg: 5 })!;
    /** Something that will neither die nor hit back, beside them both. How often the follower lands on it. */
    const fight = (s: number) => {
      const foe = g.spawnMonster(g.w, 'gravewoken', g.u.x + 2, g.u.y, {});
      foe.maxHp = foe.hp = foe.data.baseHp = 1e9;
      foe.aggro = true;
      let n = 0;
      for (let i = 0; i < s * 60; i++) {
        foe.stun = 9;
        g.u.invuln = 1e9;
        g.step();
        for (const e of g.w.events.splice(0)) if (e.t === 'hit' && e.src === pet.id) n++;
      }
      return n;
    };
    for (let i = 0; i < 60 * 60; i++) {
      g.u.invuln = 1e9;
      g.step();
      g.w.events.length = 0;
    }
    expect(fight(10)).toBeGreaterThan(0);
    // when the follower was last found unhurtable, and when they are next to look for a clear way
    pet.data.immT = g.w.time - 1;
    pet.data.clrT = g.w.time + 0.1;
    g.enter('churchyard', 'entry');
    for (const m of g.w.units) if (m.team === 1) m.dead = true;
    expect(g.w.units).toContain(pet);
    expect(g.w.time - pet.data.immT).toBeCloseTo(1, 6);
    expect((pet.data.clrT ?? 0) - g.w.time).toBeLessThan(0.5);
    expect(fight(10)).toBeGreaterThan(0);
  });
});
