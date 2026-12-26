import { describe, expect, it } from 'vitest';
import { ZONES } from '../src/data/zones';
import { doorstone, exitDoor, STONE } from '../src/sim/exits';
import { generate } from '../src/sim/levelgen';

/** The round stone at a passage tells players where it is. So it has to lie where they can see it and step on it. */
describe('the stone at every way out', () => {
  for (const z of Object.values(ZONES)) it(z.id, () => {
    for (const seed of [1, 7, 42, 1234, 99991]) for (const deep of z.side ? [false, true] : [false]) {
      const L = generate(z, seed, deep), from = L.backEntry ?? L.entry;
      for (const e of L.exits) {
        const { model, hidden, back } = exitDoor(L, e), s = doorstone(L, e), where = `${z.id} seed ${seed} to ${e.to} (${model})`;
        expect(L.nav.fits(s.x, s.y, 0.45), `${where}: nobody can stand on it`).toBe(true);
        expect(L.nav.path(from.x, from.y, s.x, s.y, 0.4)?.length ?? 0, `${where}: nobody can get to it`).toBeGreaterThan(0);
        // the way out itself is on the stone, or straight on from it
        expect(Math.hypot(s.x - e.x, s.y - e.y), where).toBeLessThan(2.2);
        if (hidden) continue;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2, x = s.x + Math.cos(a) * STONE * 0.85, y = s.y + Math.sin(a) * STONE * 0.85;
          expect(L.water[Math.floor(x) + Math.floor(y) * L.w], `${where}: in the water`).toBeFalsy();
          if (!back) expect(L.isSolid(Math.floor(x), Math.floor(y)), `${where}: in a wall`).toBe(false);
        }
        const h = [0, 1, 2, 3].map(i => L.heightAt(s.x + [STONE, -STONE, 0, 0][i], s.y + [0, 0, STONE, -STONE][i]));
        expect(Math.max(...h) - Math.min(...h), `${where}: too steep to lie on`).toBeLessThan(0.9);
      }
      for (const [i, e] of L.exits.entries()) for (const f of L.exits.slice(i + 1)) { const a = doorstone(L, e), b = doorstone(L, f); expect(Math.hypot(a.x - b.x, a.y - b.y), `${z.id} seed ${seed}: two stones on each other`).toBeGreaterThan(STONE * 2); }
    }
  }, 60000);
});
