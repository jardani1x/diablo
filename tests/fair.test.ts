import { describe, expect, it } from 'vitest';
import { applyStats, newChar } from '../src/sim/character';
import { MERCY, mercy } from '../src/sim/ease';
import { Game, outfit } from '../src/sim/game';
import { makeItem } from '../src/sim/loot';
import { Rng } from '../src/core/rng';
import type { Char } from '../src/sim/character';
import { heavy, MONSTERS } from '../src/data/monsters';
import { ZONES } from '../src/data/zones';
import { generate } from '../src/sim/levelgen';
import { CLASS_IDS, FEAST, HIDE, MEND, SHY, TOLL, type ClassId } from '../src/data/classes';
import { SKILLS } from '../src/data/skills';
import { addQuarry } from '../src/data/skills/amazon';
import { AMEN } from '../src/data/skills/paladin';
import { CLASS_FAMS, WEAPONS } from '../src/data/items';

const hero = (cls: ClassId = 'sorcerer', o: Partial<Char> = {}, mortal = false) => {
  const ch = Object.assign(newChar('Test', cls, mortal), o);
  const g = new Game(ch, { stash: [], gold: 0 }, 11);
  g.start();
  return g;
};
const fall = (g: Game) => {
  g.u.hp = 0;
  g.u.dead = true;
  (g as unknown as { onDeath(w: unknown, k: null): void }).onDeath(g.w, null);
  g.respawn();
};
const blessed = (g: Game) => g.w.hasBuff(g.u, 'mercy');

describe('mercy', () => {
  it('begins with the second fall, grows slowly and stops', () => {
    expect([0, 1, 2, 3, 4].map(mercy)).toEqual([0, 0, 10, 15, 20]);
    expect(mercy(50)).toBe(MERCY.most);
    expect(MERCY.most).toBeLessThanOrEqual(30);
  });
  it('is given where they fell, makes blows lighter there, and says so', () => {
    const g = hero();
    for (let i = 0; i < 2; i++) {
      g.enter('moor', 'entry');
      expect(blessed(g)).toBeUndefined();
      fall(g);
    }
    expect(blessed(g)).toBeUndefined(); // not in town
    g.enter('moor', 'entry');
    expect(blessed(g)!.name).toContain('10%');
    expect(g.u.st.dmgTaken).toBe(-10);
  });
  it('waits while they walk through shallower ground, and ends once they are deeper', () => {
    const g = hero('amazon', { falls: { zone: 'weald', n: 4 } });
    g.enter('moor', 'entry');
    expect(blessed(g)).toBeUndefined();
    g.enter('weald', 'entry');
    expect(g.u.st.dmgTaken).toBe(-20);
    g.enter('fen', 'entry');
    expect(blessed(g)).toBeUndefined();
    expect(g.ch.falls).toBeUndefined();
    g.enter('weald', 'back');
    expect(blessed(g)).toBeUndefined();
  });
  it('counts one place at a time', () => {
    const g = hero();
    for (const z of ['moor', 'barrowhole', 'moor']) (g.enter(z, 'entry'), fall(g));
    expect(g.ch.falls).toEqual({ zone: 'moor', n: 1 });
  });
  it('is unknown to the later Nights, and below the last grave', () => {
    const night = hero('druid', { night: 1, nights: 1, falls: { zone: 'moor', n: 5 } });
    night.enter('moor', 'entry');
    expect(blessed(night)).toBeUndefined();
    const deep = hero('druid', { falls: { zone: 'deep:3', n: 5 } });
    deep.enter('deep:3', 'entry');
    expect(blessed(deep)).toBeUndefined();
  });
});

describe('who leads a pack', () => {
  it('is one, where each of them already counts for three', () => {
    for (const def of ['sineater', 'tollman', 'gilded']) expect(heavy(MONSTERS[def]), def).toBe(true);
    for (const def of ['gravewoken', 'flagellant', 'gargoyle']) expect(heavy(MONSTERS[def]), def).toBe(false);
    let alone = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = new Game(newChar('Test', 'paladin'), { stash: [], gold: 0 }, seed);
      g.start();
      for (const z of ['abbey2', 'shaft2', 'ossuary2']) {
        g.enter(z, 'entry');
        const led = new Map<number, string[]>();
        for (const u of g.w.units)
          if (u.team === 1 && u.rank === 1 && u.group != null) led.set(u.group, [...(led.get(u.group) ?? []), u.def]);
        for (const l of led.values()) {
          const big = l.filter(d => heavy(MONSTERS[d])).length;
          expect(big).toBeLessThanOrEqual(1);
          alone += big;
        }
      }
    }
    expect(alone).toBeGreaterThan(3);
  });
});

describe('who is left out of a place', () => {
  it('moves nothing else in it, for those who know it already', () => {
    const look = (seed: number, id: string) => {
      const L = generate(ZONES[id], seed);
      return { n: L.spawns.length, rest: JSON.stringify([L.props, L.objs, L.lights, L.exits, L.entry]) };
    };
    const z = ZONES.shaft1,
      d = MONSTERS.cinderdead,
      [spare, less] = [z.spare, d.less];
    for (const seed of [4, 55, 606])
      for (const id of ['spoil', 'shaft1']) {
        const now = look(seed, id);
        delete z.spare;
        delete d.less;
        const all = look(seed, id);
        Object.assign(z, { spare });
        Object.assign(d, { less });
        expect(all.n, `${id} ${seed}`).toBeGreaterThan(now.n);
        expect(all.rest).toBe(now.rest);
      }
  });
});

describe('what each class has to live on', () => {
  it('starts nobody with much less Life than anybody else, and keeps it so', () => {
    for (const lvl of [1, 10, 20]) {
      const life = CLASS_IDS.map(c => hero(c, { lvl }).u.maxHp);
      expect(Math.min(...life) / Math.max(...life), `level ${lvl}`).toBeGreaterThan(0.78);
    }
  });
  it('makes whoever the amazon has marked strike her more softly', () => {
    const g = hero('amazon');
    g.enter('moor', 'entry');
    const foe = g.w.units.find(u => u.team === 1)!;
    g.u.st.evade = g.u.st.block = 0;
    const blow = () => g.w.hit(foe, g.u, { light: 10 }, { noCrit: true, noBlock: true });
    g.u.invuln = 0;
    const plain = blow();
    addQuarry(g.w, g.u, foe, 5);
    expect(blow() / plain).toBeCloseTo(1 - (5 * SHY) / 100, 5);
  });
  it('lets a sorcerer pay for part of a blow in mana, and no longer than it lasts', () => {
    const g = hero('sorcerer');
    g.enter('moor', 'entry');
    const u = g.u,
      foe = g.w.units.find(q => q.team === 1)!;
    u.invuln = 0;
    const [hp, mp] = [u.hp, u.mp];
    g.w.hit(foe, u, { light: 8 }, { noCrit: true, noBlock: true });
    const [a, b] = [hp - u.hp, mp - u.mp];
    expect(b / (a + b)).toBeCloseTo(TOLL / 100, 5);
    u.mp = 0;
    const was = u.hp;
    g.w.hit(foe, u, { light: 8 }, { noCrit: true, noBlock: true });
    expect(was - u.hp).toBeCloseTo(a + b, 5);
    expect(u.mp).toBe(0);
  });
  it('gives an amazon some Life for a kill with all five marks on it, and nothing for one with four', () => {
    for (const marks of [4, 5]) {
      const g = hero('amazon');
      g.enter('moor', 'entry');
      const u = g.u,
        foe = g.w.units.find(q => q.team === 1 && q.rank === 0)!;
      u.hp = u.maxHp / 2;
      addQuarry(g.w, u, foe, marks);
      foe.hp = 1;
      const was = u.hp;
      g.w.hit(u, foe, { phys: 5000 }, { noCrit: true, proc: true });
      expect(foe.dead).toBe(true);
      expect(u.hp - was, `${marks} marks`).toBeCloseTo(marks === 5 ? (u.maxHp * FEAST) / 100 : 0, 3);
    }
  });
  it('closes a wound a little for every Thread that is cut, and keeps the Threads when nobody is there', () => {
    const g = hero('assassin', { lvl: 20, skills: { lastrites: 1, fanofknives: 1 } });
    g.enter('moor', 'entry');
    const u = g.u,
      cast = (id: string) =>
        SKILLS[id].fire!(g.w, u, { x: u.x + 1, y: u.y, a: 0, target: null } as never, 1, {} as never);
    for (const q of g.w.units) if (q.team === 1) q.dead = true;
    g.w.step(0.05);
    u.hp = u.maxHp / 2;
    u.mp = 1;
    u.data.threads = 4;
    const was = [u.hp, u.mp];
    cast('lastrites');
    expect([u.hp, u.mp, u.data.threads]).toEqual([...was, 4]);
    cast('fanofknives');
    expect(u.data.threads).toBe(0);
    expect(u.hp - was[0]).toBeCloseTo((u.maxHp * 4 * MEND) / 100, 3);
    expect(u.mp).toBeGreaterThan(was[1]);
  });
  it('heals a paladin for the third blow of a Litany, if there is somebody to hit', () => {
    const g = hero('paladin');
    g.enter('moor', 'entry');
    const u = g.u,
      foe = g.w.units.find(q => q.team === 1)!,
      blow = (n: number) => {
        u.hp = u.maxHp / 2;
        SKILLS.litany.fire!(g.w, u, { x: u.x + 1, y: u.y, a: Math.PI / 2, target: null } as never, 1, { n } as never);
        return ((u.hp - u.maxHp / 2) / u.maxHp) * 100;
      };
    for (const q of g.w.units) if (q.team === 1 && q !== foe) q.dead = true;
    foe.hp = foe.maxHp = 1e6;
    foe.x = u.x + 30;
    g.w.step(0.05);
    expect(blow(3)).toBe(0);
    foe.x = u.x + 0.9;
    foe.y = u.y;
    g.w.step(0.05);
    foe.x = u.x + 0.9;
    foe.y = u.y;
    expect(blow(2)).toBe(0);
    expect(blow(3)).toBeCloseTo(AMEN, 5);
  });
  it('hardens a barbarian with Fury, as much as the page says', () => {
    const g = hero('barbarian');
    const dr = [0, 50, 100].map(f => {
      g.u.data.fury = f;
      applyStats(g.ch, g.u);
      return g.u.st.drPct;
    });
    expect(dr[1] - dr[0]).toBeCloseTo(HIDE / 2, 5);
    expect(dr[2] - dr[0]).toBeCloseTo(HIDE, 5);
  });
  it('lets a spear turn a blow aside, one made before this as well', () => {
    const g = hero('amazon'),
      it = makeItem(new Rng(3), 5, { fam: 'spear', q: 0 });
    expect(it.block).toBeGreaterThan(0);
    it.req = 1;
    delete it.block;
    g.ch.gear.weapon = it;
    applyStats(g.ch, g.u);
    expect(g.u.st.block).toBeGreaterThan(0);
  });
  it('finds a weapon of their own kind at the smith\u2019s, whoever they are', () => {
    for (const cls of CLASS_IDS)
      for (let seed = 1; seed <= 6; seed++) {
        const ch = newChar('Test', cls);
        outfit(ch, new Rng(seed));
        const g = new Game(ch, { stash: [], gold: 0 }, seed);
        g.start();
        const mine = g.shop('dunstan').filter(i => WEAPONS.includes(i.fam) && CLASS_FAMS[cls].includes(i.fam));
        expect(new Set(mine.map(i => i.fam)).size, `${cls} ${seed}`).toBeGreaterThanOrEqual(2);
        expect(g.shop('dunstan').some(i => i.fam === g.ch.gear.weapon!.fam)).toBe(true);
      }
  });
});
