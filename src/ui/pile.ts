/**
 * Figures over a fight, so that none lies on another. Nothing here draws: float.ts asks where, and so do the tests.
 * The newest stands where the blow fell and the older ones make room above it.
 */
export interface Fig {
  /** Middle, before anybody made room, and the size of what can be read. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Seconds since it came up. */
  t: number;
  /** How far it has moved out of the way. */
  up: number;
}
const GAP = 2,
  FAST = 900;
const meets = (a: Fig, ay: number, b: Fig, by: number) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + GAP && Math.abs(ay - by) < (a.h + b.h) / 2 + GAP;

/** `still`: nothing that is being read moves; the new one looks for a free place instead. */
export function pile(l: Fig[], dt: number, still = false) {
  const o = [...l.keys()].sort((a, b) => (still ? l[b].t - l[a].t || a - b : l[a].t - l[b].t || b - a));
  const put: { f: Fig; y: number }[] = [];
  for (const i of o) {
    const f = l[i];
    let y = f.y - f.up;
    for (let n = 0; n <= put.length; n++) {
      const p = put.find(p => meets(f, y, p.f, p.y));
      if (!p) break;
      y = p.y - (p.f.h + f.h) / 2 - GAP - 0.01;
    }
    put.push({ f, y });
    const want = f.y - y;
    f.up = still ? want : Math.min(want, f.up + FAST * dt);
  }
}
/** Which way a new one leans: to where there is the most room beside the others. `r` breaks a tie. */
export function lean(x: number, w: number, near: { x: number; w: number }[], r: number): number {
  const side = r < 0.5 ? -1 : 1,
    step = Math.max(26, w * 0.9);
  let best = 0,
    cost = Infinity;
  for (const d of [0, side * step, -side * step]) {
    const c = near.reduce((s, n) => s + Math.max(0, (w + n.w) / 2 - Math.abs(x + d - n.x)), 0) + Math.abs(d) * 0.1;
    if (c < cost) [best, cost] = [d, c];
  }
  return best;
}
