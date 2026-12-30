export const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
export const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
/** Signed shortest difference b - a. */
export const angDiff = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export const turnTo = (a: number, b: number, max: number) => {
  const d = angDiff(a, b);
  return Math.abs(d) <= max ? b : a + Math.sign(d) * max;
};
/** Facing convention: angle 0 looks along +y (world +Z), growing toward +x. */
export const facing = (dx: number, dy: number) => Math.atan2(dx, dy);
export const dirX = (a: number) => Math.sin(a);
export const dirY = (a: number) => Math.cos(a);
/** Distance from point to segment. */
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax,
    dy = by - ay,
    l = dx * dx + dy * dy;
  const t = l > 0 ? clamp01(((px - ax) * dx + (py - ay) * dy) / l) : 0;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
/** 2D value noise and fbm for terrain, deterministic per seed. */
export function valueNoise(seed: number) {
  const h = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const f = (x: number, y: number) => {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    let u = x - xi,
      v = y - yi;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = h(xi, yi),
      b = h(xi + 1, yi),
      c = h(xi, yi + 1),
      d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return {
    n: f,
    fbm: (x: number, y: number, o = 4) => {
      let a = 0.5,
        s = 0,
        t = 0;
      for (let i = 0; i < o; i++) {
        s += a * f(x, y);
        t += a;
        x = x * 2.03 + 11.3;
        y = y * 2.03 + 7.1;
        a *= 0.5;
      }
      return s / t;
    },
  };
}
