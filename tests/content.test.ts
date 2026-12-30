import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BASES } from '../src/data/items';
import type { Fam } from '../src/data/items';
import { CLASS_IDS } from '../src/data/classes';
import { QUEST_NEEDS, QUESTS } from '../src/data/quests';
import { CLASS_SKILLS, SKILLS } from '../src/data/skills';
import { ZONES } from '../src/data/zones';
import { newChar } from '../src/sim/character';
import { deepId, Game, outfit } from '../src/sim/game';
import { makeItem, price, rollItem, sellPrice, slotsFor } from '../src/sim/loot';

const game = (cls: (typeof CLASS_IDS)[number], seed: number) => {
  const g = new Game(outfit(newChar('T', cls), new Rng(seed)), { stash: [], gold: 0 }, seed);
  g.start();
  return g;
};

describe('the world', () => {
  // nobody may ever be asked for something they cannot walk to
  for (const id of [...Object.keys(ZONES), deepId(1), deepId(5), deepId(12)])
    it(`${id}: every way out, bell, arena and creature can be reached`, () => {
      for (const seed of [1, 2, 3, 4]) {
        const g = game('druid', seed);
        if (id !== 'lanthorn') g.enter(id, 'entry');
        const L = g.w.level;
        const from = L.nav.nearestFree(g.u.x, g.u.y, 0.35, 4)!;
        const reach = (n: string, x: number, y: number, slack: number) => {
          const to = L.nav.nearestFree(x, y, 0.35, slack);
          expect(to, `${n}, seed ${seed}: no floor near it`).toBeTruthy();
          // the planner heads for the closest spot when there is no way through, so look at where it ends
          const end = L.nav.path(from.x, from.y, to!.x, to!.y, 0.35, 2e6)?.at(-1) ?? from;
          expect(Math.hypot(end.x - to!.x, end.y - to!.y), `${n}, seed ${seed}: no way there`).toBeLessThan(0.75);
        };
        L.exits.forEach(e => reach('exit to ' + e.to, e.x, e.y, 3));
        if (L.waypoint) reach('bell', L.waypoint.x, L.waypoint.y, 3);
        if (L.arena) reach('arena', L.arena.x, L.arena.y, 3);
        for (const s of L.spawns.filter((_, i) => i % 6 === 0)) reach(s.def, s.x, s.y, 2);
        L.nav.buildFlow(from.x, from.y, 60000);
        for (const o of g.w.objs)
          expect(L.nav.reached(o.x, o.y, o.r + 1), `${o.kind}, seed ${seed}: out of reach`).toBe(true);
        for (const u of g.w.units)
          expect(L.nav.reached(u.x, u.y, 1.2), `${u.def}, seed ${seed}: out of reach`).toBe(true);
      }
    }, 30000);
  it('has quests that can all be opened, each in a real place', () => {
    const ids = QUESTS.map(q => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const q of QUESTS) {
      expect(ZONES[q.zone], q.id).toBeTruthy();
      const seen = new Set<string>();
      for (let n: string | undefined = q.id; n; n = QUEST_NEEDS[n]) {
        expect(ids).toContain(n);
        expect(seen.has(n), `${q.id} waits for itself`).toBe(false);
        seen.add(n);
      }
    }
  });
});

describe('the skills', () => {
  for (const cls of CLASS_IDS)
    it(`${cls}: every one can be used, and leaves the world in one piece`, () => {
      const L = CLASS_SKILLS[cls];
      expect(L.filter(s => !s.passive).length).toBeGreaterThan(8);
      for (const s of L) {
        for (const [q] of s.syn ?? []) expect(SKILLS[q], `${s.id} grows with ${q}`).toBeTruthy();
        if (s.passive || s.aura) continue;
        const g = game(cls, 9);
        g.ch.lvl = 30;
        for (const q of L) g.ch.skills[q.id] = 5;
        const fam: Fam =
          s.weapon === 'bow'
            ? 'bow'
            : s.weapon === 'melee'
              ? 'sword'
              : cls === 'amazon'
                ? 'spear'
                : (g.ch.gear.weapon!.fam as Fam);
        g.ch.gear.weapon = makeItem(g.r, 20, { fam, q: 1 });
        g.enter('moor', 'entry');
        g.w.refresh(g.u);
        const near = g.w.units
          .filter(u => u.team === 1 && !u.dead && !u.boss)
          .sort((a, b) => Math.hypot(a.x - g.u.x, a.y - g.u.y) - Math.hypot(b.x - g.u.x, b.y - g.u.y));
        const [t, corpse] = near;
        const p = g.level.nav.nearestFree(t.x + 1.4, t.y, 0.5, 6)!;
        g.w.teleport(g.u, p.x, p.y);
        g.w.teleport(corpse, p.x, p.y + 1);
        g.w.kill(corpse, g.u, 'phys', 1);
        g.u.invuln = 99;
        t.maxHp = t.hp = 1e7;
        let used = false;
        for (let i = 0; i < 240; i++) {
          g.u.mp = g.u.maxMp;
          Object.assign(g.ctl.i, { ax: t.x, ay: t.y, unit: t.id, hold: used && i > 100 ? null : s.id });
          g.step();
          used ||= g.u.act?.id === s.id || g.u.cds[s.id] > 0;
        }
        expect(used, s.id).toBe(true);
        for (const v of [g.u.x, g.u.y, g.u.hp, g.u.mp, t.hp, t.x])
          expect(Number.isFinite(v), `${s.id} left a number that is not one`).toBe(true);
      }
    }, 30000);
});

describe('the loot', () => {
  it('is always something that can be worn, described and sold for less than it costs', () => {
    const r = new Rng(77);
    for (let i = 0; i < 6000; i++) {
      const il = 1 + (i % 70);
      const it = rollItem(r, il, i % 4, (i % 5) * 40, CLASS_IDS[i % 6]);
      expect(it.name.length).toBeGreaterThan(2);
      expect(it.name).not.toMatch(/undefined|null|NaN/);
      for (const [k, v] of [...it.mods, ...it.imp]) expect(Number.isFinite(v) && !!k, `${it.name}: ${k}`).toBe(true);
      expect(sellPrice(it)).toBeGreaterThan(0);
      expect(sellPrice(it)).toBeLessThanOrEqual(Math.max(1, price(it)));
      if (it.relic) continue;
      expect(slotsFor(it).length).toBeGreaterThan(0);
      expect(it.gems.length).toBeLessThanOrEqual(it.so);
      if (BASES[it.fam].kind === 'weapon') expect(it.dmg![1]).toBeGreaterThanOrEqual(it.dmg![0]);
    }
  });
});
