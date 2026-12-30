import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { ZONES } from '../src/data/zones';
import { newChar } from '../src/sim/character';
import { doorstone, exitDoor, STONE } from '../src/sim/exits';
import { Game, outfit } from '../src/sim/game';
import { generate } from '../src/sim/levelgen';

/** The round stone at a passage tells players where it is. So it has to lie where they can see it and step on it. */
describe('the stone at every way out', () => {
  for (const z of Object.values(ZONES))
    it(
      z.id,
      () => {
        for (const seed of [1, 7, 42, 1234, 99991])
          for (const deep of z.side ? [false, true] : [false]) {
            const L = generate(z, seed, deep),
              from = L.backEntry ?? L.entry;
            for (const e of L.exits) {
              const { model, hidden, back } = exitDoor(L, e),
                s = doorstone(L, e),
                where = `${z.id} seed ${seed} to ${e.to} (${model})`;
              expect(L.nav.fits(s.x, s.y, 0.45), `${where}: nobody can stand on it`).toBe(true);
              expect(
                L.nav.path(from.x, from.y, s.x, s.y, 0.4)?.length ?? 0,
                `${where}: nobody can get to it`,
              ).toBeGreaterThan(0);
              // the way out itself is on the stone, or straight on from it
              expect(Math.hypot(s.x - e.x, s.y - e.y), where).toBeLessThan(2.2);
              if (hidden) continue;
              for (let i = 0; i < 16; i++) {
                const a = (i / 16) * Math.PI * 2,
                  x = s.x + Math.cos(a) * STONE * 0.85,
                  y = s.y + Math.sin(a) * STONE * 0.85;
                expect(L.water[Math.floor(x) + Math.floor(y) * L.w], `${where}: in the water`).toBeFalsy();
                if (!back) expect(L.isSolid(Math.floor(x), Math.floor(y)), `${where}: in a wall`).toBe(false);
              }
              const h = [0, 1, 2, 3].map(i =>
                L.heightAt(s.x + [STONE, -STONE, 0, 0][i], s.y + [0, 0, STONE, -STONE][i]),
              );
              expect(Math.max(...h) - Math.min(...h), `${where}: too steep to lie on`).toBeLessThan(0.9);
            }
            for (const [i, e] of L.exits.entries())
              for (const f of L.exits.slice(i + 1)) {
                const a = doorstone(L, e),
                  b = doorstone(L, f);
                expect(
                  Math.hypot(a.x - b.x, a.y - b.y),
                  `${z.id} seed ${seed}: two stones on each other`,
                ).toBeGreaterThan(STONE * 2);
              }
          }
      },
      60000,
    );
});

describe('a way just taken', () => {
  /** Somebody who has come out of the barrow onto the moor, and stands before its door. */
  const out = (seed: number) => {
    const g = new Game(outfit(newChar('T', 'barbarian'), new Rng(seed)), { stash: [], gold: 0 }, seed);
    g.start();
    g.enter('moor', 'entry');
    g.enter('barrowhole', 'entry');
    g.takeExit(g.w.level.exits.findIndex(e => e.to === 'moor'));
    expect(g.zone.id).toBe('moor');
    g.w.units = [g.u];
    const e = g.w.level.exits.find(e => e.to === 'barrowhole')!;
    expect(Math.hypot(e.x - g.u.x, e.y - g.u.y)).toBeLessThan(2.6);
    return { g, e };
  };
  const walk = (g: Game, e: { x: number; y: number }, seconds: number) => {
    for (let i = 0; i < seconds * 60 && g.zone.id === 'moor'; i++) {
      const d = Math.hypot(e.x - g.u.x, e.y - g.u.y) || 1;
      if (d > 0.2) {
        g.ctl.i.mx = (e.x - g.u.x) / d;
        g.ctl.i.my = (e.y - g.u.y) / d;
      }
      g.step(1 / 60);
    }
  };
  it('can be taken back at once by somebody who stops, turns round and means it', () => {
    for (const seed of [1, 7, 42]) {
      const { g, e } = out(seed);
      for (let i = 0; i < 30; i++) g.step(1 / 60);
      expect(g.zone.id, 'nobody is taken who only stands there').toBe('moor');
      walk(g, e, 3);
      expect(g.zone.id, `seed ${seed}`).toBe('barrowhole');
    }
  });
  it('does not take back somebody who stops and then sets off to one side of the door', () => {
    for (const seed of [1, 7, 42])
      for (const turn of [-1, 1]) {
        const { g, e } = out(seed);
        for (let i = 0; i < 30; i++) g.step(1 / 60);
        const a = Math.atan2(e.y - g.u.y, e.x - g.u.x) + turn * 0.7; // forty degrees off
        for (let i = 0; i < 60; i++) {
          g.ctl.i.mx = Math.cos(a);
          g.ctl.i.my = Math.sin(a);
          g.step(1 / 60);
        }
        expect(g.zone.id, `seed ${seed}`).toBe('moor');
      }
  });
  it('does not take back somebody whose thumb never left the stick', () => {
    for (const seed of [1, 7, 42]) {
      const { g, e } = out(seed);
      walk(g, e, 3);
      expect(g.zone.id, `seed ${seed}`).toBe('moor');
    }
  });
});
