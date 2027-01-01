/** Where the names on the ground go. Only sums, so that it can be tried without a screen. */
export interface Tag {
  id: number;
  /** Where the thing itself is, in pixels. */
  ax: number;
  ay: number;
  w: number;
  h: number;
  /** The higher, the sooner it is placed. */
  rare: number;
}
/** How far the name is from where it would like to be: its middle over the thing, a little above it. */
export interface Off {
  dx: number;
  dy: number;
}
type Shut = (x: number, y: number, w: number, h: number) => boolean;

const GAP = 3;
/** The name's top left corner. */
export const corner = (t: Tag, o: Off) => ({ x: t.ax + o.dx - t.w / 2, y: t.ay + o.dy - t.h - 4 });

/** Places to try, nearest first: straight up, a little down, then off to the side. In rows, and in widths of the name. */
/** A pile reads best as a list: going to the side is worth this many rows for the name's own width. */
const SIDE = 5;
const TRY: [number, number, number][] = [];
for (let r = -7; r <= 4; r++)
  for (const c of [0, -0.6, 0.6, -1.1, 1.1]) TRY.push([c, r, Math.abs(r) * (r > 0 ? 1.45 : 1) + Math.abs(c) * SIDE]);
TRY.sort((a, b) => a[2] - b[2]);

/** One place for each name, none over another, none where `shut` says no. A name nobody has room for is left out.
    `was` is where they stood a moment ago: a name stays there for as long as it can, so that nothing hops about while things fall. */
export function lay(tags: Tag[], was: Map<number, Off>, shut: Shut, first = -1): Map<number, Off> {
  const out = new Map<number, Off>(),
    taken: [number, number, number, number][] = [];
  const free = (t: Tag, o: Off, gap = GAP) => {
    const { x, y } = corner(t, o);
    return (
      !taken.some(([a, b, w, h]) => x < a + w + gap && x + t.w + gap > a && y < b + h + gap && y + t.h + gap > b) &&
      !shut(x, y, t.w, t.h)
    );
  };
  // whatever is pointed at does not move out from under the pointer; after that the rarer go first, and the older of two alike
  const L = tags
    .slice()
    .sort((a, b) => Number(b.id === first) - Number(a.id === first) || b.rare - a.rare || a.id - b.id);
  for (const t of L) {
    const row = t.h + GAP,
      old = was.get(t.id);
    const stay = old && free(t, old, 0) ? old : null; // (things may slide a little closer before a name gives way)
    // (standing far off is only worth it while there is nothing nearer)
    const far = stay ? Math.abs(stay.dy) / row + (Math.abs(stay.dx) / t.w) * SIDE : 99;
    let at = stay;
    if (far > 2.2 || !stay) {
      const q = TRY.find(([c, r, d]) => d < far - 1.6 && free(t, { dx: c * t.w, dy: r * row }));
      if (q) at = { dx: q[0] * t.w, dy: q[1] * row };
    }
    if (!at) continue;
    out.set(t.id, at);
    const { x, y } = corner(t, at);
    taken.push([x, y, t.w, t.h]);
  }
  return out;
}

/** A round patch of ground as it looks on the screen. */
export interface Patch {
  x: number;
  y: number;
  rx: number;
  ry: number;
}
export const covers = (p: Patch, x: number, y: number, w: number, h: number) => {
  const a = (Math.max(x, Math.min(p.x, x + w)) - p.x) / p.rx,
    b = (Math.max(y, Math.min(p.y, y + h)) - p.y) / p.ry;
  return a * a + b * b < 1;
};

/** Which names are written when there are too many to read: the rarest, then those already up, then the nearest. */
export function choose<T extends { id: number; rare: number; d: number }>(
  l: T[],
  most: number,
  up: { has(id: number): boolean },
): Set<number> {
  if (l.length <= most) return new Set(l.map(q => q.id));
  return new Set(
    l
      .slice()
      .sort((a, b) => b.rare - a.rare || Number(up.has(b.id)) - Number(up.has(a.id)) || a.d - b.d || a.id - b.id)
      .slice(0, most)
      .map(q => q.id),
  );
}
