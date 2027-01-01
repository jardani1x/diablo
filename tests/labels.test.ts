import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { choose, corner, covers, lay, type Off, type Tag } from '../src/ui/labels';

const pile = (n: number, r = new Rng(4)): Tag[] =>
  Array.from({ length: n }, (_, id) => ({
    id,
    ax: 600 + r.range(-50, 50),
    ay: 400 + r.range(-30, 30),
    w: r.int(60, 240),
    h: 24,
    rare: r.int(-1, 5),
  }));
const open = () => false;
const over = (tags: Tag[], at: Map<number, Off>) => {
  const L = tags.filter(t => at.has(t.id)).map(t => ({ ...corner(t, at.get(t.id)!), w: t.w, h: t.h }));
  return L.some((a, i) =>
    L.some((b, j) => j < i && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y),
  );
};

describe('names on the ground', () => {
  it('never lie over one another, however many there are', () => {
    for (let s = 1; s < 20; s++) {
      const tags = pile(5 + s, new Rng(s)),
        at = lay(tags, new Map(), open);
      expect(over(tags, at)).toBe(false);
    }
  });
  it('the rarest stands nearest to where it lies', () => {
    const tags = pile(14).map(t => ({ ...t, ax: 600, ay: 400, w: 120 })),
      at = lay(tags, new Map(), open);
    const best = tags.slice().sort((a, b) => b.rare - a.rare || a.id - b.id)[0];
    expect(at.get(best.id)).toEqual({ dx: 0, dy: 0 });
  });
  it('stay where they were while nothing changes, and while the pile slides about a little', () => {
    const r = new Rng(9);
    let tags = pile(12, r),
      at = lay(tags, new Map(), open),
      moved = 0;
    for (let i = 0; i < 120; i++) {
      tags = tags.map(t => ({ ...t, ax: t.ax + r.range(-0.4, 0.4), ay: t.ay + r.range(-0.4, 0.4) }));
      const now = lay(tags, at, open);
      for (const [id, o] of now) if (at.has(id) && (at.get(id)!.dx !== o.dx || at.get(id)!.dy !== o.dy)) moved++;
      at = now;
    }
    expect(moved).toBeLessThan(8);
  });
  it('one that is pointed at does not move for a better one', () => {
    const plain: Tag = { id: 1, ax: 600, ay: 400, w: 100, h: 24, rare: 0 },
      good: Tag = { id: 2, ax: 602, ay: 401, w: 140, h: 24, rare: 4 };
    const at = lay([plain], new Map(), open);
    expect(lay([plain, good], at, open, 1).get(1)).toEqual({ dx: 0, dy: 0 });
    expect(lay([plain, good], at, open).get(2)).toEqual({ dx: 0, dy: 0 });
  });
  it('are not written over ground that is about to hurt', () => {
    const p = { x: 600, y: 380, rx: 150, ry: 90 },
      tags = pile(10),
      shut = (x: number, y: number, w: number, h: number) => covers(p, x, y, w, h);
    const at = lay(tags, new Map(), shut);
    for (const t of tags) {
      const o = at.get(t.id);
      if (o) expect(covers(p, corner(t, o).x, corner(t, o).y, t.w, t.h)).toBe(false);
    }
    // and a name with nowhere to go is left out rather than put there
    expect(lay(tags, new Map(), () => true).size).toBe(0);
  });
  it('when there are too many, the best are written, and those that were up stay up', () => {
    const l = Array.from({ length: 30 }, (_, id) => ({ id, rare: id < 3 ? 4 : 0, d: 30 - id }));
    const a = choose(l, 8, new Set());
    expect(a.size).toBe(8);
    for (const id of [0, 1, 2]) expect(a.has(id)).toBe(true);
    const b = choose(
      l.map(q => ({ ...q, d: 60 - q.d })),
      8,
      a,
    );
    expect(b).toEqual(a);
  });
});
