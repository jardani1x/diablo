import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { CLASSES, type ClassId } from '../src/data/classes';
import { CLASS_SKILLS } from '../src/data/skills';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { byLevel } from '../src/sim/world';

/** How hard whoever comes when called hits, for the same rank and the same gear. */
const hits = (cls: ClassId, id: string, lvl: number) => {
  const g = new Game(outfit(newChar('T', cls), new Rng(5)), { stash: [], gold: 0 }, 5);
  g.ch.lvl = lvl;
  g.ch.skills = { [id]: 8 };
  g.start();
  g.enter('moor', 'entry');
  g.u.dirty = true;
  g.w.refresh(g.u);
  const s = CLASS_SKILLS[cls].find(q => q.id === id)!;
  let sum = 0;
  for (let i = 0; i < 40; i++) {
    g.w.units = [g.u];
    s.fire!.call(s, g.w, g.u, { x: g.u.x + 1, y: g.u.y, a: 0, target: null }, 8, null as never);
    const m = g.w.units.find(u => u.owner === g.u);
    sum += m ? (m.wdmg[0] + m.wdmg[1]) / 2 : 0;
  }
  return { sum, k: byLevel(g.u) };
};

describe('those who come when called', () => {
  for (const cls of Object.keys(CLASSES) as ClassId[])
    for (const s of CLASS_SKILLS[cls])
      if (s.minion && s.dmg && s.dmg(8, null as never).phys)
        it(`${cls}: ${s.id} grows with the hero's level once, not twice`, () => {
          const a = hits(cls, s.id, 10),
            b = hits(cls, s.id, 60);
          if (!a.sum) return;
          expect(b.sum / a.sum / (b.k / a.k)).toBeGreaterThan(0.85);
          expect(b.sum / a.sum / (b.k / a.k)).toBeLessThan(1.15);
        }, 30000);
});
