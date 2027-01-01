// Signed-distance sculpting kit. Everything in the game's art is authored with these primitives,
// then polygonised, simplified, painted and packed at build time (see mesh.ts / pack.ts).

export type V3 = [number, number, number];
export type V2 = [number, number];

export const v = {
  add: (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a: V3) => Math.hypot(a[0], a[1], a[2]),
  norm: (a: V3): V3 => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  cross: (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  lerp: (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  mirror: (a: V3): V3 => [-a[0], a[1], a[2]],
};

export type M3 = [number, number, number, number, number, number, number, number, number]; // row major
export const ID3: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export function mul3(a: M3, b: M3): M3 {
  const o = new Array(9) as M3;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
}
export function rot(xDeg = 0, yDeg = 0, zDeg = 0): M3 {
  const d = Math.PI / 180;
  const cx = Math.cos(xDeg * d),
    sx = Math.sin(xDeg * d),
    cy = Math.cos(yDeg * d),
    sy = Math.sin(yDeg * d),
    cz = Math.cos(zDeg * d),
    sz = Math.sin(zDeg * d);
  const X: M3 = [1, 0, 0, 0, cx, -sx, 0, sx, cx],
    Y: M3 = [cy, 0, sy, 0, 1, 0, -sy, 0, cy],
    Z: M3 = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  return mul3(Y, mul3(X, Z));
}
export const apply3 = (m: M3, p: V3): V3 => [
  m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
  m[3] * p[0] + m[4] * p[1] + m[5] * p[2],
  m[6] * p[0] + m[7] * p[1] + m[8] * p[2],
];

// ---------- noise ----------
const PERM = new Uint8Array(512);
{
  let s = 1337;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h: number, x: number, y: number, z: number) => {
  h &= 15;
  const u = h < 8 ? x : y,
    w = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return (h & 1 ? -u : u) + (h & 2 ? -w : w);
};
export function noise3(x: number, y: number, z: number) {
  const X = Math.floor(x) & 255,
    Y = Math.floor(y) & 255,
    Z = Math.floor(z) & 255;
  x -= Math.floor(x);
  y -= Math.floor(y);
  z -= Math.floor(z);
  const u = fade(x),
    w = fade(y),
    t = fade(z),
    A = PERM[X] + Y,
    AA = PERM[A] + Z,
    AB = PERM[A + 1] + Z,
    B = PERM[X + 1] + Y,
    BA = PERM[B] + Z,
    BB = PERM[B + 1] + Z;
  const l = (a: number, b: number, k: number) => a + (b - a) * k;
  return l(
    l(
      l(grad(PERM[AA], x, y, z), grad(PERM[BA], x - 1, y, z), u),
      l(grad(PERM[AB], x, y - 1, z), grad(PERM[BB], x - 1, y - 1, z), u),
      w,
    ),
    l(
      l(grad(PERM[AA + 1], x, y, z - 1), grad(PERM[BA + 1], x - 1, y, z - 1), u),
      l(grad(PERM[AB + 1], x, y - 1, z - 1), grad(PERM[BB + 1], x - 1, y - 1, z - 1), u),
      w,
    ),
    t,
  );
}
export function fbm(x: number, y: number, z: number, o = 4) {
  let a = 0.5,
    s = 0;
  for (let i = 0; i < o; i++) {
    s += a * noise3(x, y, z);
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 3.7;
    z = z * 2.03 + 9.2;
    a *= 0.5;
  }
  return s;
}
export function hash1(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ---------- shapes ----------
export type DF = (x: number, y: number, z: number) => number;
export interface Shape {
  d: DF;
  c: V3;
  r: number;
}

const sph = (c: V3, r: number): { c: V3; r: number } => ({ c, r });
function boundOf(pts: V3[], pad: number) {
  const mn: V3 = [1e9, 1e9, 1e9],
    mx: V3 = [-1e9, -1e9, -1e9];
  for (const p of pts)
    for (let i = 0; i < 3; i++) {
      mn[i] = Math.min(mn[i], p[i]);
      mx[i] = Math.max(mx[i], p[i]);
    }
  const c = v.mul(v.add(mn, mx), 0.5);
  let r = 0;
  for (const p of pts) r = Math.max(r, v.len(v.sub(p, c)));
  return sph(c, r + pad);
}

export function sphere(c: V3, r: number): Shape {
  const [a, b, e] = c;
  return { d: (x, y, z) => Math.hypot(x - a, y - b, z - e) - r, ...sph(c, r) };
}

export function ellipsoid(c: V3, rad: V3, m: M3 = ID3): Shape {
  const [rx, ry, rz] = rad,
    [a, b, e] = c;
  return {
    d: (x, y, z) => {
      x -= a;
      y -= b;
      z -= e;
      const lx = m[0] * x + m[3] * y + m[6] * z,
        ly = m[1] * x + m[4] * y + m[7] * z,
        lz = m[2] * x + m[5] * y + m[8] * z;
      const k0 = Math.hypot(lx / rx, ly / ry, lz / rz);
      if (k0 < 1e-6) return -Math.min(rx, ry, rz);
      const k1 = Math.hypot(lx / (rx * rx), ly / (ry * ry), lz / (rz * rz));
      return (k0 * (k0 - 1)) / k1;
    },
    ...sph(c, Math.max(rx, ry, rz)),
  };
}

/** Tapered capsule between a and b. */
export function limb(a: V3, b: V3, r1: number, r2 = r1): Shape {
  const ba = v.sub(b, a),
    l2 = v.dot(ba, ba),
    rr = r1 - r2,
    a2 = l2 - rr * rr,
    il2 = 1 / l2;
  const bound = boundOf([a, b], Math.max(r1, r2));
  if (a2 <= 0) return r1 > r2 ? sphere(a, r1) : sphere(b, r2);
  return {
    d: (x, y, z) => {
      const px = x - a[0],
        py = y - a[1],
        pz = z - a[2];
      const yy = px * ba[0] + py * ba[1] + pz * ba[2],
        zz = yy - l2;
      const qx = px * l2 - ba[0] * yy,
        qy = py * l2 - ba[1] * yy,
        qz = pz * l2 - ba[2] * yy;
      const x2 = qx * qx + qy * qy + qz * qz,
        y2 = yy * yy * l2,
        z2 = zz * zz * l2;
      const k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
      if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
      return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
    },
    ...bound,
  };
}

/** Rounded box; half extents. */
export function box(c: V3, h: V3, round = 0.01, m: M3 = ID3): Shape {
  const [a, b, e] = c,
    hx = h[0] - round,
    hy = h[1] - round,
    hz = h[2] - round;
  return {
    d: (x, y, z) => {
      x -= a;
      y -= b;
      z -= e;
      const qx = Math.abs(m[0] * x + m[3] * y + m[6] * z) - hx,
        qy = Math.abs(m[1] * x + m[4] * y + m[7] * z) - hy,
        qz = Math.abs(m[2] * x + m[5] * y + m[8] * z) - hz;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
    },
    ...sph(c, Math.hypot(h[0], h[1], h[2])),
  };
}

/** Flat-capped cone/cylinder between a and b. */
export function cone(a: V3, b: V3, ra: number, rb = ra, round = 0): Shape {
  const ba = v.sub(b, a),
    baba = v.dot(ba, ba);
  ra -= round;
  rb -= round;
  return {
    d: (x, y, z) => {
      const px = x - a[0],
        py = y - a[1],
        pz = z - a[2];
      const papa = px * px + py * py + pz * pz,
        paba = (px * ba[0] + py * ba[1] + pz * ba[2]) / baba;
      const q = Math.sqrt(Math.max(papa - paba * paba * baba, 0));
      const cax = Math.max(0, q - (paba < 0.5 ? ra : rb)),
        cay = Math.abs(paba - 0.5) - 0.5;
      const rba = rb - ra,
        k = rba * rba + baba;
      const f = Math.min(1, Math.max(0, (rba * (q - ra) + paba * baba) / k));
      const cbx = q - ra - f * rba,
        cby = paba - f;
      const s = cbx < 0 && cay < 0 ? -1 : 1;
      return s * Math.sqrt(Math.min(cax * cax + cay * cay * baba, cbx * cbx + cby * cby * baba)) - round;
    },
    ...boundOf([a, b], Math.max(ra, rb) + round),
  };
}

export function torus(c: V3, R: number, r: number, m: M3 = ID3): Shape {
  const [a, b, e] = c;
  return {
    d: (x, y, z) => {
      x -= a;
      y -= b;
      z -= e;
      const lx = m[0] * x + m[3] * y + m[6] * z,
        ly = m[1] * x + m[4] * y + m[7] * z,
        lz = m[2] * x + m[5] * y + m[8] * z;
      return Math.hypot(Math.hypot(lx, lz) - R, ly) - r;
    },
    ...sph(c, R + r),
  };
}

/** Smooth tube through points (Catmull-Rom), radius interpolated. */
export function tube(pts: V3[], radii: number[], seg = 6): Shape {
  const P: V3[] = [],
    R: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < seg; j++) {
      const t = j / seg,
        t2 = t * t,
        t3 = t2 * t;
      P.push(
        [0, 1, 2].map(
          k =>
            0.5 *
            (2 * p1[k] +
              (-p0[k] + p2[k]) * t +
              (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
              (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3),
        ) as V3,
      );
      const ra = radii[Math.min(i, radii.length - 1)],
        rb = radii[Math.min(i + 1, radii.length - 1)];
      R.push(ra + (rb - ra) * t);
    }
  }
  P.push(pts[pts.length - 1]);
  R.push(radii[radii.length - 1]);
  const parts: Shape[] = [];
  for (let i = 0; i < P.length - 1; i++) parts.push(limb(P[i], P[i + 1], R[i], R[i + 1]));
  return union(...parts);
}

function polySD(poly: V2[], x: number, y: number) {
  let d = (x - poly[0][0]) ** 2 + (y - poly[0][1]) ** 2,
    s = 1;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i++) {
    const ex = poly[j][0] - poly[i][0],
      ey = poly[j][1] - poly[i][1],
      wx = x - poly[i][0],
      wy = y - poly[i][1];
    const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9)));
    const bx = wx - ex * t,
      by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const c1 = y >= poly[i][1],
      c2 = y < poly[j][1],
      c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

/** Extruded polygon: polygon in local XY, thickness along Z. `bevel` thins it toward the outline like a blade. */
export function extrude(poly: V2[], c: V3, half: number, m: M3 = ID3, round = 0.003, bevel = 0): Shape {
  let r = 0;
  for (const p of poly) r = Math.max(r, Math.hypot(p[0], p[1]));
  const [a, b, e] = c;
  return {
    d: (x, y, z) => {
      x -= a;
      y -= b;
      z -= e;
      const lx = m[0] * x + m[3] * y + m[6] * z,
        ly = m[1] * x + m[4] * y + m[7] * z,
        lz = m[2] * x + m[5] * y + m[8] * z;
      const d2 = polySD(poly, lx, ly);
      let h = half;
      if (bevel > 0) h = half * Math.min(1, Math.max(0.12, -d2 / bevel));
      const wx = d2 + round,
        wy = Math.abs(lz) - h + round;
      return (
        (Math.min(Math.max(wx, wy), 0) + Math.hypot(Math.max(wx, 0), Math.max(wy, 0)) - round) * (bevel > 0 ? 0.8 : 1)
      );
    },
    ...sph(c, Math.hypot(r, half)),
  };
}

/** Surface of revolution around local Y. Profile: closed polygon of [radius, y]. */
export function lathe(profile: V2[], c: V3 = [0, 0, 0], m: M3 = ID3): Shape {
  let r = 0;
  for (const p of profile) r = Math.max(r, Math.hypot(p[0], p[1]));
  const [a, b, e] = c;
  const mir = profile;
  return {
    d: (x, y, z) => {
      x -= a;
      y -= b;
      z -= e;
      const lx = m[0] * x + m[3] * y + m[6] * z,
        ly = m[1] * x + m[4] * y + m[7] * z,
        lz = m[2] * x + m[5] * y + m[8] * z;
      return polySD(mir, Math.hypot(lx, lz), ly);
    },
    ...sph(c, r),
  };
}

export function union(...s: Shape[]): Shape {
  const b = boundOfShapes(s);
  const n = s.length;
  return {
    d: (x, y, z) => {
      let d = 1e9;
      for (let i = 0; i < n; i++) {
        const q = s[i];
        const lb = Math.hypot(x - q.c[0], y - q.c[1], z - q.c[2]) - q.r;
        if (lb < d) {
          const t = q.d(x, y, z);
          if (t < d) d = t;
        }
      }
      return d;
    },
    ...b,
  };
}
export function smooth(k: number, ...s: Shape[]): Shape {
  const b = boundOfShapes(s);
  return {
    d: (x, y, z) => {
      let d = s[0].d(x, y, z);
      for (let i = 1; i < s.length; i++) d = smin(d, s[i].d(x, y, z), k);
      return d;
    },
    c: b.c,
    r: b.r + k,
  };
}
export function cut(a: Shape, ...bs: Shape[]): Shape {
  return {
    d: (x, y, z) => {
      let d = a.d(x, y, z);
      for (const b of bs) d = Math.max(d, -b.d(x, y, z));
      return d;
    },
    c: a.c,
    r: a.r,
  };
}
export function cutS(k: number, a: Shape, ...bs: Shape[]): Shape {
  return {
    d: (x, y, z) => {
      let d = a.d(x, y, z);
      for (const b of bs) d = -smin(-d, b.d(x, y, z), k);
      return d;
    },
    c: a.c,
    r: a.r,
  };
}
export function inter(a: Shape, ...bs: Shape[]): Shape {
  return {
    d: (x, y, z) => {
      let d = a.d(x, y, z);
      for (const b of bs) d = Math.max(d, b.d(x, y, z));
      return d;
    },
    c: a.c,
    r: a.r,
  };
}
/** Hollow shell of thickness t centred on the surface. */
export function shell(a: Shape, t: number): Shape {
  return { d: (x, y, z) => Math.abs(a.d(x, y, z)) - t, c: a.c, r: a.r + t };
}
/** Everything on the side the normal points to is kept out. */
export function halfspace(p: V3, n: V3): Shape {
  const q = v.norm(n),
    o = v.dot(q, p);
  return { d: (x, y, z) => q[0] * x + q[1] * y + q[2] * z - o, c: [0, 0, 0], r: 1e6 };
}
export function warp(a: Shape, f: DF, pad = 0.05, lip = 0.8): Shape {
  return { d: (x, y, z) => (a.d(x, y, z) + f(x, y, z)) * lip, c: a.c, r: a.r + pad };
}
export function rough(a: Shape, amp: number, freq: number, seed = 0, oct = 3): Shape {
  return warp(a, (x, y, z) => amp * fbm(x * freq + seed, y * freq + seed * 1.7, z * freq - seed, oct), amp, 0.85);
}
export function move(a: Shape, t: V3, m: M3 = ID3, s = 1): Shape {
  const cc = v.add(apply3(m, v.mul(a.c, s)), t);
  return {
    d: (x, y, z) => {
      x -= t[0];
      y -= t[1];
      z -= t[2];
      return (
        a.d(
          (m[0] * x + m[3] * y + m[6] * z) / s,
          (m[1] * x + m[4] * y + m[7] * z) / s,
          (m[2] * x + m[5] * y + m[8] * z) / s,
        ) * s
      );
    },
    c: cc,
    r: a.r * s,
  };
}
export function mirrorX(a: Shape): Shape {
  return { d: (x, y, z) => Math.min(a.d(x, y, z), a.d(-x, y, z)), c: [0, a.c[1], a.c[2]], r: a.r + Math.abs(a.c[0]) };
}
export function boundOfShapes(s: Shape[]) {
  let c = s[0].c,
    r = s[0].r;
  for (let i = 1; i < s.length; i++) {
    const d = v.sub(s[i].c, c),
      l = v.len(d);
    if (l + s[i].r <= r) continue;
    if (l + r <= s[i].r) {
      c = s[i].c;
      r = s[i].r;
      continue;
    }
    const nr = (l + r + s[i].r) / 2;
    c = v.add(c, v.mul(d, (nr - r) / (l || 1)));
    r = nr;
  }
  return { c, r };
}
export function smin(a: number, b: number, k: number) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// ---------- materials ----------
/** `tx` names the surface for the slow renderer: plate, mail, leather, cloth, hair, fur, skin, wood, bone. */
export interface Mat {
  c: V3;
  rough: number;
  metal: number;
  glow: number;
  tint: number;
  vary: number;
  wear: number;
  tx?: string;
}
export function mat(hex: string, o: Partial<Omit<Mat, 'c'>> = {}): Mat {
  const n = parseInt(hex.replace('#', ''), 16);
  return {
    c: [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255],
    rough: 0.85,
    metal: 0,
    glow: 0,
    tint: 0,
    vary: 0.18,
    wear: 0.35,
    ...o,
  };
}

// ---------- sculpt ----------
export type BoneW = [string, number][];
export type Bind = string | BoneW | ((x: number, y: number, z: number) => BoneW);
export interface PrimOpts {
  m?: Mat;
  b?: Bind;
  k?: number;
}
/** `far`: paint that stands in for detail too fine for the small models; close-up pictures leave it out. */
export interface Prim {
  s: Shape;
  op: 'add' | 'sub' | 'paint';
  m: Mat;
  b: Bind;
  k: number;
  soft: number;
  own?: boolean;
  far?: boolean;
}

export interface BoneDef {
  name: string;
  parent: string | null;
  pos: V3;
  rot: M3;
}

export class Sculpt {
  prims: Prim[] = [];
  bones: BoneDef[] = [];
  sockets: Record<string, { bone: string; pos: V3; rot: M3 }> = {};
  private m: Mat = mat('888888');
  private b: Prim['b'] = 'root';
  private k = 0.02;
  cell = 0.03;
  tris = 3000;
  ground = false;
  name: string;
  /** Largest surface error the simplifier may make, in cells (thin parts survive); 0 = purely by triangle budget. */
  fine = 0;
  /** Only polygonise inside this box (portraits). */
  clip: [V3, V3] | null = null;
  meta: Record<string, unknown> = {};
  /** Leave out the soft dark in the folds, for a camera that finds it by itself. */
  bare = false;
  constructor(name: string) {
    this.name = name;
  }
  bone(name: string, parent: string | null, pos: V3, r: M3 = ID3) {
    this.bones.push({ name, parent, pos, rot: r });
    return this;
  }
  /** Set defaults for the following primitives. */
  use(m?: Mat, b?: Prim['b'], k?: number) {
    if (m) this.m = m;
    if (b !== undefined) this.b = b;
    if (k !== undefined) this.k = k;
    return this;
  }
  add(s: Shape, o: PrimOpts = {}) {
    this.prims.push({ s, op: 'add', m: o.m ?? this.m, b: o.b ?? this.b, k: o.k ?? this.k, soft: 0 });
    return this;
  }
  sub(s: Shape, o: PrimOpts = {}) {
    this.prims.push({ s, op: 'sub', m: o.m ?? this.m, b: this.b, k: o.k ?? 0.01, soft: 0, own: !!o.m });
    return this;
  }
  paint(s: Shape, m: Mat, soft = 0.01, far = false) {
    this.prims.push({ s, op: 'paint', m, b: this.b, k: 0, soft, far });
    return this;
  }
  /** Run for left (+1) and right (-1). */
  both(f: (side: 1 | -1, S: 'L' | 'R') => void) {
    f(1, 'L');
    f(-1, 'R');
    return this;
  }

  /** Signed distance of the whole sculpt; pass a culled primitive list (order kept) to go faster. */
  dist(x: number, y: number, z: number, P: Prim[] = this.prims) {
    let d = 1e9;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.op === 'paint') continue;
      const s = p.s;
      const lb = Math.sqrt((x - s.c[0]) ** 2 + (y - s.c[1]) ** 2 + (z - s.c[2]) ** 2) - s.r;
      if (p.op === 'add') {
        if (lb > d + p.k) continue;
        d = smin(d, s.d(x, y, z), p.k);
      } else {
        if (lb > p.k && -lb < d - p.k) continue;
        d = -smin(-d, s.d(x, y, z), p.k);
      }
    }
    return d;
  }
}
