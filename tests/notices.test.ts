import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { QUESTS } from '../src/data/quests';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { Fray, goals, haul, nextPin, Notices, oneLine, pressed } from '../src/ui/notices';

const names = { place: (z: string) => '@' + z, who: (n: string) => n };
const game = () => {
  const g = new Game(outfit(newChar('T', 'paladin'), new Rng(5)), { stash: [], gold: 0 }, 5);
  g.start();
  return g;
};
const tick = (n: Notices, s: number, fight: boolean) => {
  for (let i = 0; i < s * 20; i++) n.update(0.05, fight);
};

describe('whether there is a fight on', () => {
  it('is read off the simulation and leaves its dice alone', () => {
    const g = game();
    expect(pressed(g)).toBe(false);
    g.enter('moor', 'entry');
    g.w.units = g.w.units.filter(u => u.team !== 1);
    g.step();
    expect(pressed(g)).toBe(false);
    const m = g.spawnMonster(g.w, 'gravewoken', g.u.x + 4, g.u.y);
    g.step();
    m.aggro = false;
    expect(pressed(g)).toBe(false); // it has not seen you yet
    m.aggro = true;
    const dice = JSON.stringify([g.w.rng, g.r]);
    expect(pressed(g)).toBe(true);
    expect(JSON.stringify([g.w.rng, g.r])).toBe(dice);
    m.x = g.u.x + 30;
    expect(pressed(g)).toBe(false);
    m.x = g.u.x + 4;
    m.data.dormant = true;
    expect(pressed(g)).toBe(false);
    m.data.dormant = false;
    m.dead = true;
    expect(pressed(g)).toBe(false);
  });
  it('starts at once and ends a moment later', () => {
    const f = new Fray(2);
    expect(f.update(0.1, true)).toBe(true);
    expect(f.update(1, false)).toBe(true);
    expect(f.update(1.5, false)).toBe(false);
  });
});

describe('what is asked of you', () => {
  const open = QUESTS.slice(0, 3);
  const st = (id: string) => ({ s: id === 'silentbell' ? 2 : 1, n: id === 'warmground' ? 14 : 0 }) as const;
  it('puts the pinned errand first, and the first one if the pin means nothing', () => {
    expect(goals(open, st, 'mothermarrow', 'moor', names).map(g => g.id)).toEqual([
      'mothermarrow',
      'warmground',
      'silentbell',
    ]);
    expect(goals(open, st, 'cantorhollin', 'moor', names)[0].id).toBe('warmground');
    expect(goals(open, st, undefined, 'moor', names)[0].id).toBe('warmground');
  });
  it('says where to go, how many are left once there, and when to go back', () => {
    expect(goals(open, st, undefined, 'moor', names)[0].short).toBe('@barrowhole');
    expect(goals(open, st, undefined, 'barrowhole', names)[0].short).toBe('14 still awake');
    const b = goals(open, st, 'silentbell', 'moor', names)[0];
    expect(b.ready).toBe(true);
    expect(b.short).toBe('Go back to ysolde');
    const moths = QUESTS.filter(q => q.id === 'lampmoths');
    expect(goals(moths, () => ({ s: 1, n: 1 }), undefined, 'fen', names)[0].short).toBe('1 of 3');
  });
  it('comes down to one line, and a ringing bell takes it', () => {
    const l = goals(open, st, undefined, 'moor', names);
    expect(oneLine(l, 0)).toEqual({ name: 'Warm Ground', short: '@barrowhole', ready: false });
    expect(oneLine(l, 22.4)?.short).toBe('Hold for 23 seconds');
    expect(oneLine([], 0)).toBeNull();
    for (const q of QUESTS)
      for (const s of [1, 2] as const) {
        const o = oneLine(
          goals([q], () => ({ s, n: 1 }), undefined, q.zone, names),
          0,
        )!;
        expect(o.short.length, q.id).toBeLessThanOrEqual(34);
      }
  });
  it('goes round them', () => {
    expect(nextPin(open, undefined)).toBe('silentbell');
    expect(nextPin(open, 'mothermarrow')).toBe('warmground');
    expect(nextPin(open, 'warmground', -1)).toBe('mothermarrow');
    expect(nextPin([], 'x')).toBeUndefined();
  });
});

describe('what is said in passing', () => {
  it('waits for the end of a fight unless it cannot', () => {
    const n = new Notices();
    n.update(0.1, true);
    n.add('Level 4', 'level');
    n.add('Not enough mana', 'bad');
    n.add('Mother Marrow wakes', 'warn');
    expect(n.shown.map(q => q.s)).toEqual(['Not enough mana', 'Mother Marrow wakes']);
    tick(n, 8, true);
    expect(n.shown).toEqual([]);
    expect(n.log.some(q => q.s === 'Level 4')).toBe(false);
    n.update(0.1, false);
    expect(n.shown.map(q => q.s)).toEqual(['Level 4']);
    expect(n.log[0].s).toBe('Level 4');
  });
  it('gives the best of a long list and keeps all of it', () => {
    const n = new Notices();
    n.update(0.1, true);
    for (let i = 0; i < 7; i++) n.add('Thing ' + i, i === 5 ? 'q3' : i === 3 ? 'level' : 'gold');
    const seen: string[] = [];
    for (let i = 0; i < 400; i++) {
      n.update(0.05, false);
      for (const q of n.shown) if (!seen.includes(q.s)) seen.push(q.s);
    }
    expect(seen).toEqual(['Thing 0', 'Thing 3', 'Thing 5', '4 more in the journal']);
    expect(new Set(n.log.map(q => q.s)).size).toBe(7);
  });
  it('puts what was picked up on one line', () => {
    const n = new Notices();
    n.update(0.1, false);
    n.take({ gold: 12 });
    n.take({ gold: 23 });
    expect(n.shown.map(q => q.s)).toEqual(['Gold +35']);
    n.take({ s: 'Old Cap', k: 'q0' });
    n.take({ s: 'Tempered Cleaver', k: 'q1' });
    n.take({ s: 'Ring', k: 'q1' });
    n.take({ phial: 'life' });
    expect(n.shown.map(q => q.s)).toEqual(['Gold +35, a red phial, 3 things']);
    tick(n, 4, false);
    expect(n.shown).toEqual([]);
    expect(n.log.map(q => q.s)).toEqual(['Gold +35, a red phial, 3 things']);
    n.take({ gold: 5 });
    expect(n.shown[0].s).toBe('Gold +5');
  });
  it('adds up a whole fight and says it once', () => {
    const n = new Notices();
    n.update(0.1, true);
    for (let i = 0; i < 9; i++) {
      n.take({ gold: 10 });
      tick(n, 3, true);
    }
    n.take({ s: 'Widowmaker', k: 'q3' });
    expect(n.shown).toEqual([]);
    n.update(0.05, false);
    expect(n.shown.map(q => q.s).sort()).toEqual(['Gold +90', 'Widowmaker']);
  });
  it('begun before a fight, it is not lost in it', () => {
    const n = new Notices();
    n.take({ gold: 5 });
    expect(n.shown.map(q => q.s)).toEqual(['Gold +5']);
    n.update(0.05, true);
    n.take({ s: 'Tempered Cleaver', k: 'q1' });
    n.take({ gold: 20 });
    tick(n, 6, true);
    expect(n.shown).toEqual([]);
    tick(n, 0.5, false);
    expect(n.shown.map(q => q.s)).toEqual(['Gold +20, Tempered Cleaver']);
    tick(n, 5, false);
    expect(n.log.map(q => q.s)).toEqual(['Gold +20, Tempered Cleaver', 'Gold +5']);
  });
  it('names a single thing, in its own colour', () => {
    expect(haul({ gold: 0, red: 0, blue: 0, things: [{ s: 'Cap', k: 'q1' }] })).toEqual({ s: 'Cap', k: 'q1' });
    expect(haul({ gold: 0, red: 0, blue: 2, things: [] })?.s).toBe('2 blue phials');
    expect(haul({ gold: 0, red: 0, blue: 0, things: [] })).toBeNull();
  });
  it('says once that the bag is full, and does not stack the same words', () => {
    const n = new Notices();
    for (let i = 0; i < 5; i++) {
      n.add('Your bag is full', 'bad');
      tick(n, 12, true);
    }
    expect(n.log.length).toBe(1);
    n.add('No room', 'bad');
    n.add('No room', 'bad');
    expect(n.shown.length).toBe(1);
    expect(n.log[0].n).toBe(2);
  });
  it('never drops a warning to make room for small talk', () => {
    const n = new Notices();
    n.max = 2;
    n.add('Life is low', 'warn');
    for (let i = 0; i < 4; i++) n.add('Talk ' + i);
    expect(n.shown.map(q => q.s)).toEqual(['Life is low', 'Talk 3']);
  });
});
