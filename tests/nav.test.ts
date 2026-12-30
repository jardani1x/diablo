import { describe, expect, it } from 'vitest';
import { Nav, WALK_R } from '../src/sim/nav';
import { Rng } from '../src/core/rng';

/** Scatter walls and round props, then walk every path the planner returns with the same slide code the game uses. */
function field(seed: number) {
  const r = new Rng(seed),
    n = new Nav(40, 40);
  for (let i = 0; i < 26; i++) {
    const x = r.int(2, 34),
      y = r.int(2, 34);
    n.setRect(x, y, x + r.int(1, 7), y + r.int(1, 2), 1);
  }
  for (let i = 0; i < 60; i++) n.setCircle(r.range(2, 38), r.range(2, 38), r.range(0.25, 0.7), 1);
  n.buildClearance();
  return { r, n };
}
const walk = (n: Nav, x: number, y: number, path: { x: number; y: number }[], rad: number) => {
  const o = { x, y };
  for (const p of path) {
    for (let i = 0; i < 2000 && Math.hypot(p.x - o.x, p.y - o.y) > 0.12; i++) {
      const d = Math.hypot(p.x - o.x, p.y - o.y),
        s = Math.min(d, 5.4 / 60);
      n.slide(o.x, o.y, ((p.x - o.x) / d) * s, ((p.y - o.y) / d) * s, rad, o);
    }
    if (Math.hypot(p.x - o.x, p.y - o.y) > 0.13) return null;
  }
  return o;
};

describe('navigation', () => {
  it('never plans a path that a walker cannot follow', () => {
    let walked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { r, n } = field(seed);
      for (let k = 0; k < 60; k++) {
        const rad = r.pick([0.3, 0.36, 0.42, WALK_R]);
        const ax = r.range(1, 39),
          ay = r.range(1, 39),
          bx = r.range(1, 39),
          by = r.range(1, 39);
        if (!n.fits(ax, ay, rad) || !n.fits(bx, by, rad)) continue;
        const p = n.path(ax, ay, bx, by, rad, 40000);
        if (!p) continue;
        const e = walk(n, ax, ay, p, rad);
        expect(e, `seed ${seed} from ${ax},${ay} to ${bx},${by} r ${rad}`).not.toBeNull();
        walked++;
      }
    }
    expect(walked).toBeGreaterThan(300);
  });
  it('the flow field leads every connected walker to the target', () => {
    for (let seed = 20; seed < 26; seed++) {
      const { r, n } = field(seed);
      const f = n.nearestFree(20, 20, 0.36)!;
      n.buildFlow(f.x, f.y, 400);
      for (let k = 0; k < 40; k++) {
        const x = r.range(1, 39),
          y = r.range(1, 39),
          rad = r.pick([0.36, WALK_R]);
        if (!n.fits(x, y, rad) || !n.path(x, y, f.x, f.y, rad, 40000)) continue;
        const reach = n.path(x, y, f.x, f.y, rad, 40000)!,
          last = reach[reach.length - 1];
        if (Math.hypot(last.x - f.x, last.y - f.y) > 0.6) continue;
        const o = { x, y },
          d = { x: 0, y: 0 },
          mem = {};
        let i = 0;
        for (; i < 6000 && Math.hypot(o.x - f.x, o.y - f.y) > 1.2; i++) {
          if (!n.flowDir(o.x, o.y, d, rad, mem)) break;
          n.slide(o.x, o.y, d.x * 0.06, d.y * 0.06, rad, o);
        }
        expect(Math.hypot(o.x - f.x, o.y - f.y), `seed ${seed} from ${x},${y} r ${rad}`).toBeLessThanOrEqual(1.2);
      }
    }
  });
});
