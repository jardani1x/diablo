// Builders' yard: masonry, carpentry, trees and grass. Used by everything that is not alive.
import {
  Sculpt,
  Shape,
  V3,
  M3,
  v,
  box,
  limb,
  ellipsoid,
  rough,
  warp,
  tube,
  sphere,
  hash1,
  fbm,
  Mat,
  smooth,
} from './sdf.ts';
import type { BakedMesh } from './mesh.ts';
import { P } from './palette.ts';
import { INK } from './rig.ts';

export const rng = (seed: number) => {
  let s = (seed * 7919 + 13) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
/** Squared timber from a to b. */
export function beam(a: V3, b: V3, w: number, h = w, round = 0.012): Shape {
  const d = v.sub(b, a),
    L = v.len(d),
    y = v.norm(d);
  let x = v.cross(Math.abs(y[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], y);
  x = v.norm(x);
  const z = v.cross(x, y);
  const M: M3 = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  return box(v.mul(v.add(a, b), 0.5), [w, L / 2, h], round, M);
}
type UV = (x: number, y: number, z: number) => [number, number];
export const XY: UV = (x, y) => [x, y];
export const ZY: UV = (_x, y, z) => [z, y];
export const XZ: UV = (x, _y, z) => [x, z];
export const around =
  (c: V3, R: number): UV =>
  (x, y, z) => [Math.atan2(x - c[0], z - c[2]) * R, y];
export const sides =
  (c: V3, hx: number, hz: number): UV =>
  (x, y, z) =>
    Math.abs(x - c[0]) / hx > Math.abs(z - c[2]) / hz ? [z + 7.3, y] : [x, y];
const sm = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Coursed stone: mortar grooves plus blocks that settled unevenly. */
export function masonry(
  a: Shape,
  uv: UV,
  bw: number,
  bh: number,
  depth: number,
  o: { gap?: number; seed?: number; jit?: number; bond?: number } = {},
): Shape {
  const gap = o.gap ?? 0.05,
    sd = o.seed ?? 0,
    jit = o.jit ?? 0.7,
    bond = o.bond ?? 0.5;
  return {
    d: (x, y, z) => {
      const d = a.d(x, y, z);
      if (d > depth * 5 || d < -depth * 6) return d * 0.85;
      const [u, w] = uv(x, y, z);
      const r = Math.floor(w / bh);
      const q = u / bw + (r & 1) * bond + (hash1(r + sd) - 0.5) * 0.35;
      const c = Math.floor(q);
      const fu = (q - c) * bw,
        fv = w - r * bh;
      const e = Math.min(fu, bw - fu, fv, bh - fv);
      return (d + depth * (1 - sm(e / gap)) + depth * jit * hash1(c * 17.3 + r * 91.7 + sd * 3.1)) * 0.8;
    },
    c: a.c,
    r: a.r,
  };
}
/** Grooved boards with a little grain. `u` picks the across-board coordinate. */
export function planks(
  a: Shape,
  u: (x: number, y: number, z: number) => number,
  w: number,
  depth: number,
  seed = 0,
): Shape {
  return {
    d: (x, y, z) => {
      const d = a.d(x, y, z);
      if (d > depth * 5) return d * 0.85;
      const q = u(x, y, z) / w,
        c = Math.floor(q),
        e = Math.min(q - c, 1 - q + c) * w;
      return (
        (d +
          depth * (1 - sm(e / (w * 0.13))) +
          depth * 0.9 * hash1(c * 7.7 + seed) +
          depth * 0.35 * fbm(x * 9 + c * 5, y * 3, z * 9, 2)) *
        0.8
      );
    },
    c: a.c,
    r: a.r,
  };
}
/** Overlapping roof shingles; uv = [across, down-slope]. */
export function shingles(a: Shape, uv: UV, w: number, h: number, depth: number, seed = 0): Shape {
  return {
    d: (x, y, z) => {
      const d = a.d(x, y, z);
      if (d > depth * 5) return d * 0.8;
      const [u, t] = uv(x, y, z);
      const r = Math.floor(t / h),
        f = t / h - r;
      const q = u / w + (r & 1) * 0.5 + hash1(r + seed) * 0.4,
        c = Math.floor(q),
        e = Math.min(q - c, 1 - q + c) * w;
      return (
        (d -
          depth * (f * 0.9 - 0.2 + (hash1(c * 3.3 + r * 17 + seed) - 0.5) * 0.7) +
          depth * 0.8 * (1 - sm(e / (w * 0.12)))) *
        0.72
      );
    },
    c: a.c,
    r: a.r + depth,
  };
}
/** Weathered rock: broad facets, then layered strata. */
export function rock(
  c: V3,
  rad: V3,
  seed: number,
  o: { amp?: number; freq?: number; strata?: number; flat?: number } = {},
): Shape {
  const amp = o.amp ?? 0.28,
    f = o.freq ?? 1.6,
    st = o.strata ?? 0.05;
  const R = Math.max(...rad);
  const q = R > 0 ? 1 / R : 1;
  const a = ellipsoid(c, rad);
  const pl: [V3, number][] = Array.from({ length: 9 }, (_, i) => {
    const n = v.norm([hash1(seed + i * 3.1) - 0.5, (hash1(seed + i * 5.7) - 0.4) * 0.8, hash1(seed + i * 9.3) - 0.5]);
    return [n, 0.68 + hash1(seed + i * 11.9) * 0.24];
  });
  return {
    d: (x, y, z) => {
      let d = a.d(x, y, z);
      if (d > R * 0.8) return d * 0.7;
      const px = (x - c[0]) / rad[0],
        py = (y - c[1]) / rad[1],
        pz = (z - c[2]) / rad[2];
      const mr = Math.min(...rad);
      for (const [n, o2] of pl) d = Math.max(d, (px * n[0] + py * n[1] + pz * n[2] - o2) * mr);
      return (
        (d +
          amp * R * 0.55 * fbm(x * f * q + seed, y * f * q, z * f * q - seed, 3) +
          st * R * Math.sin((y + 0.18 * x) * 17 * q + 3 * fbm(x * q, y * q, z * q, 2)) * 0.35) *
        0.62
      );
    },
    c,
    r: R * 1.12,
  };
}
/** A branching dead tree. */
export function tree(
  s: Sculpt,
  m: Mat,
  o: {
    seed: number;
    p?: V3;
    d?: V3;
    r?: number;
    h?: number;
    depth?: number;
    bend?: number;
    up?: number;
    spread?: number;
    min?: number;
    roots?: number;
    onTip?: (p: V3, d: V3, r: number) => void;
  },
) {
  const rnd = rng(o.seed);
  const min = o.min ?? 0.03,
    bend = o.bend ?? 0.75,
    up = o.up ?? 0.42,
    sp = o.spread ?? 2.2;
  const br = (p: V3, d: V3, r: number, L: number, dep: number) => {
    const pts: V3[] = [p],
      rs = [r];
    let q = p,
      dd = d;
    const n = 4;
    for (let i = 1; i <= n; i++) {
      dd = v.norm(v.add(dd, [(rnd() - 0.5) * bend, (rnd() - up) * bend * 0.7, (rnd() - 0.5) * bend]));
      q = v.add(q, v.mul(dd, L / n));
      pts.push(q);
      rs.push(Math.max(min, r * (1 - (0.62 * i) / n)));
      if (dep > 0 && i > 1)
        br(
          q,
          v.norm(v.add(dd, [(rnd() - 0.5) * sp, 0.2 + rnd() * 0.35, (rnd() - 0.5) * sp])),
          Math.max(min, rs[i] * 0.72),
          L * (0.52 + rnd() * 0.2),
          dep - 1,
        );
    }
    s.add(tube(pts, rs, 3), { m, k: r * 0.5 });
    if (dep === 0) o.onTip?.(q, dd, rs[n]);
  };
  const r = o.r ?? 0.2;
  br(o.p ?? [0, -0.1, 0], o.d ?? [0.08, 1, 0.02], r, o.h ?? 2.2, o.depth ?? 3);
  const nr = o.roots ?? 6;
  const p = o.p ?? [0, 0, 0];
  for (let i = 0; i < nr; i++) {
    const a = (i / nr) * 6.283 + rnd() * 0.5,
      L = r * (2.6 + rnd() * 1.4);
    s.add(
      tube(
        [
          [p[0] + Math.cos(a) * r * 0.5, r * 1.7, p[2] + Math.sin(a) * r * 0.5],
          [p[0] + Math.cos(a) * L * 0.45, r * 0.45, p[2] + Math.sin(a) * L * 0.45],
          [p[0] + Math.cos(a) * L, -0.05, p[2] + Math.sin(a) * L],
        ],
        [r * 0.52, r * 0.4, r * 0.16],
      ),
      { m, k: r * 0.5 },
    );
  }
}
export const leaves = (c: V3, r: V3, seed: number, amp = 0.35, f = 5): Shape =>
  warp(
    ellipsoid(c, r),
    (x, y, z) => Math.max(...r) * amp * (fbm(x * f + seed, y * f, z * f - seed, 3) * 2 - 0.1),
    Math.max(...r) * amp,
    0.6,
  );
export function skullAt(s: Sculpt, c: V3, q: number, yaw = 0, m: Mat = P.bone, pitch = 0, k = 0.004) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const g = (x: number, y: number, z: number): V3 => {
    const y2 = y * cp - z * sp,
      z2 = y * sp + z * cp;
    return [c[0] + (x * cy + z2 * sy) * q, c[1] + y2 * q, c[2] + (-x * sy + z2 * cy) * q];
  };
  s.add(
    smooth(
      0.014 * q,
      sphere(g(0, 0.02, -0.01), 0.088 * q),
      limb(g(0, -0.03, 0.03), g(0, -0.055, 0.05), 0.052 * q, 0.042 * q),
    ),
    { m, k },
  );
  for (const d of [1, -1]) s.sub(sphere(g(d * 0.034, 0.008, 0.076), 0.026 * q), { m: INK, k: 0.004 });
  s.sub(sphere(g(0, -0.03, 0.085), 0.014 * q), { m: INK, k: 0.002 });
}
/** Long bone with knuckled ends. */
export const longbone = (a: V3, b: V3, r: number): Shape => {
  const d = v.norm(v.sub(b, a));
  const n = v.norm(v.cross(d, [0.31, 0.77, 0.55]));
  const k: Shape[] = [limb(a, b, r * 0.72, r * 0.68)];
  for (const p of [a, b]) k.push(sphere(v.add(p, v.mul(n, r * 0.7)), r), sphere(v.add(p, v.mul(n, -r * 0.7)), r));
  return smooth(r * 0.6, ...k);
};

/** Hand-built triangle meshes for things too thin to sculpt: grass, ferns, reeds. */
export class Raw {
  name = '';
  pos: number[] = [];
  nrm: number[] = [];
  col: number[] = [];
  par: number[] = [];
  idx: number[] = [];
  meta: Record<string, unknown> = {};
  strip(
    pts: V3[],
    w: number[],
    side: V3,
    c0: V3,
    c1: V3,
    o: { ao?: number; rough?: number; glow?: number; fold?: number } = {},
  ) {
    const b = this.pos.length / 3,
      n = pts.length;
    pts.forEach((p, i) => {
      const t = i / (n - 1);
      for (const e of [-1, 1]) {
        this.pos.push(p[0] + side[0] * w[i] * e, p[1] + side[1] * w[i] * e, p[2] + side[2] * w[i] * e);
        const N = v.norm([side[0] * e * 0.45, 0.85, side[2] * e * 0.45]);
        this.nrm.push(...N);
        for (let k = 0; k < 3; k++) this.col.push((c0[k] + (c1[k] - c0[k]) * t) * (0.94 + 0.12 * hash1(b + i * 3 + e)));
        this.col.push((o.ao ?? 0.35) + (1 - (o.ao ?? 0.35)) * Math.min(1, t * 1.5));
        this.par.push(o.rough ?? 0.9, 0, (o.glow ?? 0) * t, 0);
      }
      if (i) {
        const q = b + i * 2;
        this.idx.push(q - 2, q - 1, q, q, q - 1, q + 1);
      }
    });
  }
  blade(p: V3, a: number, h: number, w: number, bend: number, c0: V3, c1: V3, n = 4, o = {}) {
    const dx = Math.sin(a),
      dz = Math.cos(a);
    const pts: V3[] = [],
      ws: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      pts.push([
        p[0] + dx * bend * t * t,
        p[1] + h * (t - ((0.22 * bend) / Math.max(0.05, h)) * t * t),
        p[2] + dz * bend * t * t,
      ]);
      ws.push(w * (1 - t * 0.92));
    }
    this.strip(pts, ws, [dz, 0, -dx], c0, c1, o);
  }
  build(): BakedMesh {
    const n = this.pos.length / 3;
    const min: V3 = [1e9, 1e9, 1e9],
      max: V3 = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], this.pos[i * 3 + k]);
        max[k] = Math.max(max[k], this.pos[i * 3 + k]);
      }
    const u8 = (a: number[]) => Uint8Array.from(a, x => Math.max(0, Math.min(255, Math.round(x * 255))));
    return {
      name: this.name,
      vcount: n,
      pos: Float32Array.from(this.pos),
      nrm: Float32Array.from(this.nrm),
      col: u8(this.col),
      par: u8(this.par),
      skinI: null,
      skinW: null,
      index: Uint32Array.from(this.idx),
      min,
      max,
      bones: [],
      sockets: {},
      meta: { ...this.meta, blades: true },
    };
  }
}
export { rough };
