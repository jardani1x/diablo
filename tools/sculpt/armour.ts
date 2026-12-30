// Faces with bones in them, hands with fingers, and armour in jointed plates with rolled edges.
import {
  Sculpt,
  V3,
  V2,
  v,
  rot,
  apply3,
  limb,
  ellipsoid,
  box,
  sphere,
  tube,
  smooth,
  cutS,
  extrude,
  halfspace,
  torus,
  Mat,
  mat,
  Shape,
  M3,
  Bind,
  ID3,
  inter,
  warp,
} from './sdf.ts';
import * as R from './rig.ts';
import { Q } from './palette.ts';
import type { Joints } from './rig.ts';
const add = v.add,
  L3 = v.lerp;
export const inv = (a: Shape): Shape => ({ d: (x, y, z) => -a.d(x, y, z), c: a.c, r: 1e6 });
/** Bend a flat thing round the body: the middle stays, the sides fall back. */
export const bend = (a: Shape, k: number, c: V3 = a.c): Shape => ({
  d: (x, y, z) => a.d(x, y, z + k * (x - c[0]) ** 2) * 0.8,
  c: a.c,
  r: a.r * 1.25,
});
/** An oval barrel, wider or narrower toward the bottom. */
export const barrel = (c: V3, rx: number, rz: number, h: number, flare = 0): Shape => ({
  d: (x, y, z) => {
    const t = Math.max(-h, Math.min(h, c[1] - y)) * flare,
      a = rx + t,
      b = rz + t;
    return (Math.hypot((x - c[0]) / a, (z - c[2]) / b) - 1) * Math.min(a, b);
  },
  c,
  r: Math.hypot(rx + Math.abs(flare) * h, h) + 0.02,
});
/** The frame of an arm or shin: along it, outward from the body, and forward. */
export function frame(a: V3, b: V3, d: number) {
  const y = v.norm(v.sub(b, a)),
    z: V3 = v.norm(v.sub([0, 0, 1], v.mul(y, y[2]))),
    x = v.mul(v.cross(y, z), -d as number);
  const X = x[0] * d < 0 ? v.mul(x, -1) : x;
  return (t: number, out = 0, fwd = 0): V3 => add(L3(a, b, t), add(v.mul(X, out), v.mul(z, fwd)));
}

/** A sheet of metal in the shape of `a`, kept where every cutter is negative, with a rolled edge where it is cut. */
export function plate(
  s: Sculpt,
  a: Shape,
  cutters: Shape[],
  o: { m: Mat; b: Bind; trim?: Mat | null; t?: number; rim?: number; k?: number },
) {
  const t = o.t ?? 0.008,
    rim = o.rim ?? 0.0085;
  s.add(
    {
      d: (x, y, z) => {
        let d = Math.abs(a.d(x, y, z)) - t;
        for (const c of cutters) d = Math.max(d, c.d(x, y, z));
        return d * 0.9;
      },
      c: a.c,
      r: a.r + t,
    },
    { m: o.m, b: o.b, k: o.k ?? 0.002 },
  );
  if (o.trim !== null && rim > 0)
    s.add(
      {
        d: (x, y, z) => {
          const q = a.d(x, y, z);
          let e = 1e9;
          for (let i = 0; i < cutters.length; i++) {
            let d = Math.hypot(q, cutters[i].d(x, y, z)) - rim;
            for (let j = 0; j < cutters.length; j++) if (j !== i) d = Math.max(d, cutters[j].d(x, y, z) - rim);
            if (d < e) e = d;
          }
          return e * 0.9;
        },
        c: a.c,
        r: a.r + rim * 2,
      },
      { m: o.trim ?? o.m, b: o.b, k: 0.003 },
    );
}
export const studs = (s: Sculpt, pts: V3[], r: number, m: Mat, b: Bind) => {
  for (const p of pts) s.add(sphere(p, r), { m, b, k: 0.002 });
};

export interface FaceO {
  q?: number;
  fem?: boolean;
  old?: number;
  brow?: Mat;
  iris?: string;
  lips?: string;
  stern?: number;
  dark?: number;
  neck?: number;
}
const EYE = mat('8f867a', { rough: 0.16, vary: 0.05, wear: 0, tx: '' }),
  PUPIL = mat('060505', { rough: 0.12, vary: 0, wear: 0, tx: '' });
/** A head with a skull inside it. Origin at the top of the neck; the chin is level with it. */
export function head(s: Sculpt, J: Joints, skin: Mat, o: FaceO = {}) {
  const q = o.q ?? 1,
    H = J.head,
    F = o.fem ? 1 : 0,
    old = o.old ?? 0,
    st = o.stern ?? 0.5;
  const g = (x: number, y: number, z: number): V3 => [H[0] + x * q, H[1] + y * q, H[2] + z * q],
    e = (x: number, y: number, z: number): V3 => [x * q, y * q, z * q];
  const b = 'head';
  const A = (a: Shape, k = 0.02) => s.add(a, { m: skin, b, k: k * q });
  const nk = o.neck ?? (F ? 0.043 : 0.056);
  s.add(limb(add(J.neck, [0, -0.03, -0.012]), g(0, 0.06, -0.02), nk * 1.08, nk), { m: skin, b: 'neck', k: 0.03 });
  s.both(d =>
    s.add(limb(add(J.neck, [d * 0.018, -0.035, nk * 0.82]), g(d * 0.054, 0.075, -0.02), 0.0125, 0.014), {
      m: skin,
      b: 'neck',
      k: 0.02,
    }),
  );
  if (!F) s.add(sphere(L3(J.neck, g(0, 0.02, 0.03), 0.62), 0.0125), { m: skin, b: 'neck', k: 0.02 });
  A(ellipsoid(g(0, 0.16, -0.01), e(0.0755, 0.087, 0.099)));
  A(ellipsoid(g(0, 0.108 + 0.004 * F, 0.028), e(0.0595 - 0.002 * F, 0.092 - 0.006 * F, 0.064)), 0.03);
  if (F) s.both(d => A(ellipsoid(g(d * 0.034, 0.081, 0.056), e(0.0235, 0.0275, 0.0265)), 0.022));
  s.both(d => {
    A(
      limb(
        g(d * (0.054 - 0.0065 * F), 0.07 + 0.006 * F, -0.004),
        g(d * (0.021 - 0.009 * F), 0.021 + 0.008 * F, 0.068 - 0.002 * F),
        (0.0165 - 0.004 * F) * q,
        (0.0155 - 0.003 * F) * q,
      ),
      0.024,
    );
    A(ellipsoid(g(d * 0.043, 0.104, 0.062), e(0.02, 0.0125, 0.024)), 0.018);
    A(
      limb(g(d * 0.012, 0.15, 0.0885), g(d * 0.049, 0.151 + 0.004 * F, 0.066), (0.0098 - 0.0026 * F) * q, 0.008 * q),
      0.014,
    );
    A(limb(g(d * 0.068, 0.106, 0.03), g(d * 0.072, 0.11, -0.01), 0.0065 * q), 0.02);
  });
  A(
    ellipsoid(
      g(0, 0.0205 + 0.0075 * F, 0.0795 - 0.002 * F),
      e(0.0205 - 0.0075 * F, 0.0155 - 0.002 * F, 0.0145 - 0.001 * F),
    ),
    0.016,
  );
  // sockets, eyes and lids
  s.both(d => {
    s.sub(ellipsoid(g(d * 0.0315, 0.1295, 0.1), e(0.0205, 0.0125, 0.0225)), { m: skin, k: 0.012 * q });
    s.add(sphere(g(d * 0.0305, 0.1275, 0.0715), 0.0128 * q), { m: EYE, b, k: 0 });
    s.paint(
      sphere(g(d * 0.0295, 0.1268, 0.0843), 0.0052 * q),
      mat(o.iris ?? '4a5a5c', { rough: 0.12, vary: 0, wear: 0, tx: '' }),
      0.0006,
    );
    s.paint(sphere(g(d * 0.0295, 0.1268, 0.0846), 0.0025 * q), PUPIL, 0.0005);
    s.add(
      cutS(
        0.002,
        sphere(g(d * 0.0305, 0.1275, 0.0713), 0.0147 * q),
        ellipsoid(
          g(d * 0.0305, 0.1268, 0.089),
          e(0.0128, 0.0042 + 0.0016 * F - 0.0009 * st, 0.02),
          rot(0, 0, d * (4 + 5 * st)),
        ),
      ),
      { m: skin, b, k: 0.003 * q },
    );
    if (F) s.paint(limb(g(d * 0.019, 0.1295, 0.087), g(d * 0.0435, 0.1315, 0.079), 0.0014 * q), PUPIL, 0.0007);
    s.paint(ellipsoid(g(d * 0.032, 0.131, 0.083), e(0.022, 0.0125, 0.026)), SMUDGE, 0.006, true);
    s.add(
      limb(
        g(d * (0.014 - 0.003 * st), 0.1475 - 0.006 * st, 0.0985),
        g(d * 0.034, 0.1545, 0.0935),
        (0.0038 - 0.0012 * F) * q,
        0.0036 * q,
      ),
      { m: o.brow ?? BROW, b, k: 0.003 * q },
    );
    s.add(limb(g(d * 0.034, 0.1545, 0.0935), g(d * 0.0525, 0.149, 0.0745), (0.0036 - 0.001 * F) * q, 0.0016 * q), {
      m: o.brow ?? BROW,
      b,
      k: 0.003 * q,
    });
  });
  // nose
  A(
    limb(g(0, 0.143, 0.0895), g(0, 0.1, 0.1085 - 0.002 * F), (0.0074 - 0.0014 * F) * q, (0.0084 - 0.0016 * F) * q),
    0.01,
  );
  if (!F) A(sphere(g(0, 0.121, 0.1035), 0.0068 * q), 0.008);
  A(sphere(g(0, 0.0925 + 0.001 * F, 0.1105 - 0.0045 * F), (0.0098 - 0.0022 * F) * q), 0.007);
  s.both(d => {
    A(ellipsoid(g(d * (0.0125 - 0.0018 * F), 0.0895, 0.099), e(0.0066, 0.0068, 0.0095)), 0.006);
    s.sub(ellipsoid(g(d * 0.0062, 0.0835, 0.1045), e(0.0031, 0.0026, 0.0048)), {
      m: mat('2a120d', { rough: 0.9, vary: 0, wear: 0, tx: 'skin' }),
      k: 0.002,
    });
  });
  // mouth
  const lip = mat(o.lips ?? (F ? '8c4640' : '8a5648'), { rough: 0.46, vary: 0.08, wear: 0, tx: 'skin' });
  A(ellipsoid(g(0, 0.058, 0.0755), e(0.0285, 0.0225, 0.0185)), 0.012);
  s.add(
    tube(
      [
        g(-0.0215, 0.0555, 0.0855),
        g(-0.0085, 0.0592, 0.0945),
        g(0, 0.0578, 0.096),
        g(0.0085, 0.0592, 0.0945),
        g(0.0215, 0.0555, 0.0855),
      ],
      [0.0016, 0.0036, 0.0034, 0.0036, 0.0016].map(x => x * q * (F ? 1.12 : 0.92)),
      4,
    ),
    { m: lip, b, k: 0.004 * q },
  );
  s.add(
    tube(
      [g(-0.0185, 0.0532, 0.0862), g(0, 0.0498, 0.0945), g(0.0185, 0.0532, 0.0862)],
      [0.002, 0.005, 0.002].map(x => x * q * (F ? 1.1 : 0.9)),
      5,
    ),
    { m: lip, b, k: 0.004 * q },
  );
  s.sub(
    tube(
      [
        g(-0.0235, 0.0535 - 0.002 * st, 0.0875),
        g(-0.008, 0.0553, 0.0985),
        g(0.008, 0.0553, 0.0985),
        g(0.0235, 0.0535 - 0.002 * st, 0.0875),
      ],
      [0.0012, 0.0017, 0.0017, 0.0012].map(x => x * q),
      4,
    ),
    { m: mat('341410', { rough: 0.8, vary: 0, wear: 0, tx: 'skin' }), k: 0.0015 },
  );
  s.both(d => {
    if (!F || old)
      s.sub(limb(g(d * 0.0185, 0.0895, 0.0965), g(d * 0.031, 0.056, 0.0825), 0.0016 * q, 0.001 * q), {
        k: (0.006 + 0.005 * old) * q,
      });
    if (old) {
      s.sub(ellipsoid(g(d * (0.063 - 0.012 * old), 0.076, 0.079 - 0.009 * old), e(0.0145, 0.023, 0.012)), {
        k: 0.022 * q,
      });
      for (let i = 0; i < 3; i++)
        s.sub(
          limb(
            g(d * 0.004, 0.172 + i * 0.0105, 0.0935 - i * 0.006),
            g(d * 0.042, 0.176 + i * 0.0105, 0.079 - i * 0.006),
            0.0008 * q,
          ),
          { k: 0.005 * q * old },
        );
      s.sub(limb(g(d * 0.02, 0.1135, 0.0925), g(d * 0.043, 0.1125, 0.08), 0.0009 * q), { k: 0.005 * q * old });
    }
    s.sub(limb(g(d * 0.0045, 0.146, 0.1015), g(d * 0.006, 0.158, 0.0995), 0.0007 * q), { k: 0.0045 * q * st });
  });
  s.both(d => {
    s.add(
      cutS(
        0.004,
        ellipsoid(g(d * 0.0765, 0.118, -0.012), e(0.0095, 0.0315, 0.0185), rot(-8, d * 24, 0)),
        ellipsoid(g(d * 0.0845, 0.121, -0.006), e(0.0072, 0.02, 0.0105), rot(-8, d * 24, 0)),
      ),
      { m: skin, b, k: 0.006 * q },
    );
  });
}
const SMUDGE = mat('1a0f0b', { rough: 0.7, vary: 0, wear: 0 }),
  BROW = mat('1f1511', { rough: 0.8, vary: 0.3, wear: 0, tx: 'hair' });
/** Locks laid from root to tip, each a little different. */
export function locks(s: Sculpt, m: Mat, list: V3[][], r: number, b: Bind, k = 0.004) {
  k = Math.min(k, 0.0045);
  list.forEach((p, i) => {
    const w = r * (0.85 + 0.3 * (((i * 7) % 5) / 4));
    s.add(
      tube(
        p,
        p.map((_, j) => w * (j === 0 ? 0.75 : j === p.length - 1 ? 0.16 : 1)),
        4,
      ),
      { m, b, k },
    );
  });
}

/** A fist with four fingers and a thumb round a haft that runs front to back. */
export function hand(s: Sculpt, J: Joints, S: 'L' | 'R', m: Mat, r = 0.05, knuckle?: Mat) {
  const d = S === 'L' ? 1 : -1,
    M = rot(0, 0, d * 38),
    w = J['hand' + S],
    at = (x: number, y: number, z: number): V3 => add(w, apply3(M, [d * x * r, -y * r, z * r]));
  const b = 'hand' + S;
  s.add(limb(at(0, 0, 0), at(0.02, 0.75, 0), r * 0.62, r * 0.74), { m, b, k: 0.018 });
  s.add(box(at(0.12, 1.12, 0), [r * 0.42, r * 0.62, r * 0.82], r * 0.3, M), { m, b, k: 0.014 });
  for (let i = 0; i < 4; i++) {
    const z = 0.66 - i * 0.44,
      L = i === 3 ? 0.86 : 1;
    const a = at(0.42, 1.55 * L, z),
      c = at(0.02, 2.05 * L, z),
      e = at(-0.52, 1.72 * L, z),
      f = at(-0.5, 1.24, z);
    s.add(
      tube(
        [a, c, e, f],
        [0.25, 0.235, 0.22, 0.19].map(q => q * r),
        3,
      ),
      { m, b, k: 0.003 },
    );
    if (knuckle) s.add(ellipsoid(at(0.5, 1.6 * L, z), [r * 0.24, r * 0.2, r * 0.2], M), { m: knuckle, b, k: 0.002 });
  }
  s.add(
    tube(
      [at(-0.12, 0.55, 0.7), at(-0.5, 1.05, 0.98), at(-0.62, 1.45, 0.62)],
      [0.28, 0.25, 0.19].map(q => q * r),
      3,
    ),
    { m, b, k: 0.01 },
  );
}
/** Bare arms: shoulder, biceps, triceps, forearm. `u` is the girth of the upper arm. */
export function bareArms(s: Sculpt, J: Joints, m: Mat, u: number, cut = 1) {
  s.both((d, S) => {
    const f = frame(J['arm' + S], J['fore' + S], d),
      g = frame(J['fore' + S], J['hand' + S], d),
      A = 'arm' + S,
      B = 'fore' + S;
    s.add(limb(add(J.neck, [d * u * 0.75, -u * 0.62, -0.018]), f(-0.02, 0, -0.004), u * 0.72, u * 0.86), {
      m,
      b: [
        ['clav' + S, 0.75],
        ['chest', 0.25],
      ],
      k: 0.045,
    });
    s.add(limb(f(0, 0, 0), f(1, 0, 0), u * 0.76, u * 0.6), { m, b: A, k: 0.03 });
    s.add(ellipsoid(f(0.13, u * 0.2, 0.003), [u * 0.84, u * 1.22, u * 0.92], rot(0, 0, d * 38)), {
      m,
      b: [
        [A, 0.7],
        ['clav' + S, 0.3],
      ],
      k: 0.03 * cut,
    });
    s.add(ellipsoid(f(0.58, 0, u * 0.36), [u * 0.62, u * 1.22, u * 0.58], rot(0, 0, d * 38)), {
      m,
      b: A,
      k: 0.024 * cut,
    });
    s.add(ellipsoid(f(0.52, u * 0.06, -u * 0.36), [u * 0.6, u * 1.4, u * 0.54], rot(0, 0, d * 38)), {
      m,
      b: A,
      k: 0.024 * cut,
    });
    s.add(limb(g(0, 0, 0), g(1, 0, 0), u * 0.56, u * 0.4), { m, b: B, k: 0.024 });
    s.add(ellipsoid(g(0.24, u * 0.16, u * 0.14), [u * 0.5, u * 1.25, u * 0.52], rot(0, 0, d * 38)), {
      m,
      b: B,
      k: 0.024 * cut,
    });
    s.add(ellipsoid(g(0.28, -u * 0.12, -u * 0.12), [u * 0.46, u * 1.2, u * 0.48], rot(0, 0, d * 38)), {
      m,
      b: B,
      k: 0.024 * cut,
    });
  });
}
/** Bare or trousered legs with thigh, calf and knee. */
export function legs(s: Sculpt, J: Joints, m: Mat, t: number, c = t * 0.72) {
  s.both((d, S) => {
    const f = frame(J['thigh' + S], J['shin' + S], d),
      g = frame(J['shin' + S], J['foot' + S], d);
    const T = 'thigh' + S,
      B = 'shin' + S;
    s.add(limb(f(-0.04), f(1), t * 0.98, c * 0.8), { m, b: T, k: 0.035 });
    s.add(ellipsoid(f(0.42, t * 0.12, t * 0.26), [t * 0.72, t * 1.75, t * 0.68]), { m, b: T, k: 0.03 });
    s.add(ellipsoid(f(1, 0, c * 0.32), [c * 0.6, c * 0.74, c * 0.56]), { m, b: B, k: 0.022 });
    s.add(limb(g(0), g(1), c * 0.76, c * 0.56), { m, b: B, k: 0.025 });
    s.add(ellipsoid(g(0.27, 0, -c * 0.42), [c * 0.7, c * 1.7, c * 0.66]), { m, b: B, k: 0.03 });
  });
}
/** Boots that have been walked in: shaft, cuff, straps, heel and sole. `top` is how far up the shin they come (0..1). */
export function boots(
  s: Sculpt,
  J: Joints,
  m: Mat,
  o: { r: number; top?: number; cuff?: Mat; strap?: Mat; buckle?: Mat; n?: number; foot?: number },
) {
  const top = o.top ?? 0.7,
    sole = mat('17110e', { rough: 0.95, vary: 0.2, wear: 0.3 });
  s.both((d, S) => {
    const g = frame(J['shin' + S], J['foot' + S], d),
      a = J['foot' + S],
      t = J['toe' + S],
      B = 'shin' + S,
      F = 'foot' + S,
      r = o.r,
      f = o.foot ?? r * 0.86;
    s.add(limb(g(1 - top, 0, -0.004), g(1), r * 1.06, r * 0.84), { m, b: B, k: 0.008 });
    s.add(ellipsoid(g(1 - top * 0.72, 0, -r * 0.28), [r * 1.02, r * 1.7, r * 0.94]), { m, b: B, k: 0.02 });
    s.add(limb(add(a, [0, -0.02, -0.016]), add(t, [0, 0.002, -0.05]), f * 0.92, f * 0.86), { m, b: F, k: 0.03 });
    s.add(ellipsoid(add(t, [0, -0.002, -0.012]), [f * 0.92, f * 0.66, f * 1.25]), { m, b: F, k: 0.02 });
    s.add(limb(add(a, [0, -0.066, -0.03]), add(t, [0, -0.022, 0.02]), f * 0.62, f * 0.7), { m: sole, b: F, k: 0.004 });
    if (o.cuff)
      s.add(torus(g(1 - top, 0, -0.004), r * 1.02, r * 0.27, rot(-4, 0, d * 3)), { m: o.cuff, b: B, k: 0.006 });
    if (o.strap)
      for (let i = 0; i < (o.n ?? 3); i++) {
        const q = 1 - top * (0.78 - (i / (o.n ?? 3)) * 0.8);
        s.add(torus(g(q, 0, -r * 0.1), r * (1.04 - 0.05 * i), 0.0085, rot(i % 2 ? 7 : -6, 0, 0)), {
          m: o.strap,
          b: B,
          k: 0.002,
        });
        if (o.buckle)
          s.add(box(g(q, r * 0.72, r * 0.72), [0.012, 0.0135, 0.007], 0.003, rot(0, d * 45, 0)), {
            m: o.buckle,
            b: B,
            k: 0.001,
          });
      }
  });
}
/** Overlapping shoulder plates. The lowest go on first and lie underneath. */
export function pauldron(
  s: Sculpt,
  J: Joints,
  S: 'L' | 'R',
  m: Mat,
  trim: Mat,
  o: { r: number; n?: number; tilt?: number; ridge?: boolean; spike?: number; rivets?: Mat; up?: number; out?: number },
) {
  const d = S === 'L' ? 1 : -1,
    n = o.n ?? 3,
    r = o.r,
    c = add(J['arm' + S], [d * (o.out ?? 0.012), o.up ?? 0.018, 0]);
  for (let i = n - 1; i >= 0; i--) {
    const t = i / Math.max(1, n - 1),
      M = rot(0, 0, -d * ((o.tilt ?? 14) + i * 24)),
      q = r * (1 - 0.1 * i),
      cc = add(c, [d * i * r * 0.2, -i * r * 0.3, 0]);
    const at = (x: number, y: number, z: number) => add(cc, apply3(M, [d * x * q, y * q, z * q]));
    const nrm = (x: number, y: number, z: number) => apply3(M, [d * x, y, z] as V3);
    plate(
      s,
      ellipsoid(cc, [q * 1.02, q * 0.86, q * 1.06], M),
      [
        halfspace(at(0, i ? 0.06 : 0.02, 0), nrm(0.12, -1, 0)),
        ...(i ? [halfspace(at(-0.1, 0, 0), nrm(-1, 0.3, 0))] : [halfspace(at(-0.72, 0, 0), nrm(-1, 0.05, 0))]),
      ],
      {
        m,
        trim,
        b:
          i >= 2
            ? 'arm' + S
            : [
                ['clav' + S, 1 - t * 0.6],
                ['arm' + S, t * 0.6],
              ],
        t: r * 0.05,
        rim: r * 0.062,
      },
    );
    if (o.rivets)
      for (const z of [-0.62, 0, 0.62])
        s.add(sphere(at(0.6 - Math.abs(z) * 0.24, 0.42 - Math.abs(z) * 0.18, z * 0.92), r * 0.066), {
          m: o.rivets,
          b: 'clav' + S,
          k: 0.001,
        });
  }
  if (o.ridge) {
    const M = rot(0, 0, -d * (o.tilt ?? 14));
    const p = (x: number, y: number): V3 => add(c, apply3(M, [d * x * r, y * r, 0]));
    s.add(
      tube(
        [p(-0.66, 0.66), p(-0.1, 0.9), p(0.52, 0.76), p(0.98, 0.2)],
        [0.03, 0.075, 0.08, 0.03].map(q => q * r),
        5,
      ),
      { m: trim, b: 'clav' + S, k: r * 0.05 },
    );
  }
  if (o.spike) {
    const M = rot(0, 0, -d * (o.tilt ?? 14));
    for (const [x, y, z, l] of [
      [0.35, 0.74, 0, 1],
      [0.7, 0.45, 0.42, 0.7],
      [0.7, 0.45, -0.42, 0.7],
    ]) {
      const p = add(c, apply3(M, [d * x * r, y * r, z * r]));
      s.add(
        limb(p, add(p, apply3(M, [d * 0.5 * o.spike * l, 0.9 * o.spike * l, z * 0.4 * o.spike])), r * 0.13, 0.004),
        { m: trim, b: 'clav' + S, k: 0.008 },
      );
    }
  }
}
/** Steel up the leg: cuisse, knee with its wing, greave with a keel, and a jointed shoe. */
export function plateLegs(
  s: Sculpt,
  J: Joints,
  m: Mat,
  trim: Mat,
  r: number,
  o: { cuisse?: boolean; shoe?: boolean } = {},
) {
  s.both((d, S) => {
    const f = frame(J['thigh' + S], J['shin' + S], d),
      g = frame(J['shin' + S], J['foot' + S], d),
      T = 'thigh' + S,
      B = 'shin' + S,
      F = 'foot' + S;
    if (o.cuisse !== false) {
      s.add(limb(f(0.12, 0, 0.004), f(0.84, 0, 0.006), r * 1.24, r * 1.02), { m, b: T, k: 0.006 });
      s.add(torus(f(0.82, 0, 0.006), r * 1.02, 0.0075), { m: trim, b: T, k: 0.002 });
      s.add(torus(f(0.46, 0, 0.004), r * 1.13, 0.0055), { m, b: T, k: 0.003 });
    }
    s.add(
      smooth(
        0.012,
        limb(g(0.12, 0, 0.004), g(0.86, 0, 0.002), r * 0.98, r * 0.74),
        limb(g(0.12, 0, r * 0.82), g(0.84, 0, r * 0.56), 0.009, 0.007),
      ),
      { m, b: B, k: 0.004 },
    );
    s.add(torus(g(0.87, 0, 0.002), r * 0.76, 0.0075), { m: trim, b: B, k: 0.002 });
    s.add(
      smooth(
        0.01,
        ellipsoid(g(0.0, 0, r * 0.42), [r * 0.88, r * 1.0, r * 0.78]),
        limb(g(-0.11, 0, r * 0.98), g(0.12, 0, r * 0.98), 0.009),
      ),
      { m, b: B, k: 0.004 },
    );
    s.add(
      extrude(
        [
          [0, -0.9],
          [0.62, -0.5],
          [0.8, 0],
          [0.62, 0.5],
          [0, 0.9],
          [-0.2, 0],
        ].map(([x, y]) => [x * r, y * r] as V2),
        g(0, r * 0.86, -r * 0.05),
        0.007,
        rot(0, d > 0 ? -72 : 252, 0),
        0.003,
        0.02,
      ),
      { m: trim, b: B, k: 0.004 },
    );
    for (const y of [-0.09, 0.1])
      s.add(torus(g(y, 0, r * 0.12), r * 0.93, 0.0068, rot(y > 0 ? 9 : -9, 0, 0)), {
        m: trim,
        b: y > 0 ? B : T,
        k: 0.002,
      });
    if (o.shoe !== false) {
      const a = J[F],
        t = J['toe' + S];
      for (let i = 0; i < 5; i++) {
        const q = 1 - i / 4.6,
          p = L3(add(a, [0, 0.0, -0.01]), add(t, [0, -0.004, 0.012]), 1 - q);
        s.add(
          ellipsoid(p, [r * (0.72 - 0.05 * i * (i > 3 ? 1.6 : 1)), r * (0.86 - i * 0.12), r * 0.62], rot(24, 0, 0)),
          { m, b: F, k: 0.0015 },
        );
      }
      s.add(limb(add(a, [0, -0.062, -0.03]), add(t, [0, -0.024, 0.02]), r * 0.55, r * 0.55), {
        m: BLACKSOLE,
        b: F,
        k: 0.004,
      });
    }
  });
}
const BLACKSOLE = mat('15110f', { rough: 0.95, vary: 0.2, wear: 0.3 });
/** Steel down the arm: elbow cop, forearm and a flared cuff; the hand goes in separately. */
export function plateArms(
  s: Sculpt,
  J: Joints,
  m: Mat,
  trim: Mat,
  r: number,
  o: { upper?: boolean; cop?: boolean } = {},
) {
  s.both((d, S) => {
    const f = frame(J['arm' + S], J['fore' + S], d),
      g = frame(J['fore' + S], J['hand' + S], d),
      M = rot(0, 0, d * 38),
      A = 'arm' + S,
      B = 'fore' + S;
    if (o.upper !== false) {
      s.add(limb(f(0.2), f(0.86), r * 1.12, r * 1.0), { m, b: A, k: 0.004 });
      s.add(torus(f(0.84), r * 1.02, 0.0065, M), { m: trim, b: A, k: 0.002 });
    }
    s.add(
      smooth(
        0.012,
        limb(g(0.16), g(0.82), r * 1.0, r * 0.74),
        limb(g(0.16, r * 0.86, 0), g(0.8, r * 0.66, 0), 0.0075, 0.006),
      ),
      { m, b: B, k: 0.004 },
    );
    s.add({ d: (x, y, z) => cuffD(x, y, z), c: g(0.92), r: r * 1.7 }, { m, b: B, k: 0.003 });
    const c0 = g(0.7),
      c1 = g(1.06);
    function cuffD(x: number, y: number, z: number) {
      const ax = v.sub(c1, c0),
        l = v.len(ax),
        n = v.mul(ax, 1 / l),
        p = v.sub([x, y, z], c0),
        h = v.dot(p, n),
        q = v.len(v.sub(p, v.mul(n, h))),
        w = r * (0.78 + 0.5 * Math.max(0, h / l) ** 1.4);
      return Math.max(Math.abs(q - w) - 0.005, -h, h - l) * 0.85;
    }
    s.add(torus(c1, r * 1.28, 0.0075, M), { m: trim, b: B, k: 0.002 });
    if (o.cop !== false) {
      s.add(
        smooth(
          0.01,
          ellipsoid(g(0, r * 0.1, -r * 0.1), [r * 1.12, r * 1.05, r * 1.12], M),
          limb(g(-0.05, r * 0.2, -r * 0.9), g(0.06, r * 0.1, -r * 1.35), r * 0.3, 0.006),
        ),
        { m, b: B, k: 0.004 },
      );
      s.add(torus(g(-0.09), r * 1.04, 0.0065, M), { m: trim, b: A, k: 0.002 });
      s.add(torus(g(0.12), r * 1.02, 0.0065, M), { m: trim, b: B, k: 0.002 });
    }
  });
}
/** Wrapped forearms: leather with straps, or iron splints on it. */
export function bracers(s: Sculpt, J: Joints, m: Mat, strap: Mat, r: number, splint?: Mat, from = 0.22) {
  s.both((d, S) => {
    const g = frame(J['fore' + S], J['hand' + S], d),
      M = rot(0, 0, d * 38),
      B = 'fore' + S;
    s.add(limb(g(from), g(0.95), r * 1.02, r * 0.8), { m, b: B, k: 0.003 });
    for (const t of [from + 0.06, 0.58, 0.9])
      s.add(torus(g(t), r * (1.1 - t * 0.26), 0.0075, M), { m: strap, b: B, k: 0.002 });
    if (splint)
      for (let i = -1; i <= 1; i++) {
        const a = i * 0.75;
        s.add(
          limb(
            g(from + 0.03, Math.cos(a) * r * 1.0, Math.sin(a) * r * 1.0),
            g(0.94, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82),
            0.0105,
            0.0095,
          ),
          { m: splint, b: B, k: 0.002 },
        );
      }
  });
}
export { R, add, L3, ID3 };
export type { M3 };
/** Hair close to this skull, leaving the face clear. */
export function cap(J: Joints, q = 1, o: { low?: number; vol?: number } = {}): Shape {
  const H = J.head,
    vo = o.vol ?? 1,
    lo = o.low ?? 0;
  const g = (x: number, y: number, z: number): V3 => [H[0] + x * q, H[1] + y * q, H[2] + z * q];
  return cutS(
    0.01,
    smooth(
      0.035,
      ellipsoid(g(0, 0.166, -0.014), [0.0825 * q * vo, 0.0905 * q * vo, 0.106 * q * vo]),
      ellipsoid(g(0, 0.092 - lo, -0.06), [0.07 * q * vo, (0.075 + lo) * q, 0.046 * q * vo]),
    ),
    ellipsoid(g(0, 0.112, 0.105), [0.064 * q, 0.088 * q, 0.076 * q]),
  );
}
/** A deep hood in folds that falls to a cowl on the shoulders; `hem` runs round the opening. */
export function hood(
  s: Sculpt,
  J: Joints,
  m: Mat,
  o: { q?: number; peak?: number; open?: number; hem?: Mat; fur?: number } = {},
) {
  const q = o.q ?? 1,
    H = J.head,
    pk = o.peak ?? 0.05,
    op = o.open ?? 1;
  const g = (x: number, y: number, z: number): V3 => [H[0] + x * q, H[1] + y * q, H[2] + z * q],
    e = (x: number, y: number, z: number): V3 => [x * q, y * q, z * q];
  const body = smooth(
    0.05,
    ellipsoid(g(0, 0.142, 0.012), e(0.1, 0.13, 0.122)),
    limb(g(0, 0.215, -0.045), g(0, 0.19 + pk, -0.145 - pk * 0.7), 0.062 * q, 0.012 * q),
    ellipsoid(g(0, 0.0, -0.022), e(0.108, 0.07, 0.108)),
    ellipsoid(add(J.neck, [0, -0.035, 0]), e(0.142, 0.05, 0.118)),
  );
  const mouth = smooth(
    0.03,
    ellipsoid(g(0, 0.122, 0.135), e(0.0685 * op, 0.104, 0.088), rot(-9, 0, 0)),
    ellipsoid(g(0, 0.045, 0.14), e(0.04 * op, 0.07, 0.07)),
  );
  let outer: Shape = {
    d: (x, y, z) => {
      const a = Math.atan2(x - H[0], z - H[2]),
        t = Math.max(0, 1 - (y - H[1] + 0.05) / 0.3);
      return (
        (body.d(x, y, z) + 0.0045 * Math.sin(a * 9 + y * 26) * t + 0.003 * Math.sin(y * 78 + Math.abs(a) * 3)) * 0.85
      );
    },
    c: body.c,
    r: body.r + 0.01,
  };
  if (o.fur) outer = R.fur(outer, o.fur, 30, 3);
  const room = ellipsoid(g(0, 0.125, 0.018), e(0.082, 0.108, 0.105));
  s.add(cutS(0.008, outer, mouth, room), {
    m,
    b: (_x, y) => {
      const t = Math.min(1, Math.max(0, (J.neck[1] + 0.045 - y) / 0.09));
      return [
        ['head', 1 - t],
        ['chest', t],
      ];
    },
    k: 0.003,
  });
  if (o.hem)
    s.add(
      {
        d: (x, y, z) => Math.max(Math.hypot(outer.d(x, y, z), mouth.d(x, y, z)) - 0.0062 * q, H[1] - 0.03 - y),
        c: g(0, 0.12, 0.08),
        r: 0.2,
      },
      { m: o.hem, b: 'head', k: 0.002 },
    );
}
/** Everything of a breastplate but its colour: chest and waist in one skin, holes for neck and arms, and a line to end at. */
export function cuirass(
  s: Sculpt,
  J: Joints,
  o: {
    chest: V3;
    waist: V3;
    keel?: number;
    neck: number;
    arm: number;
    end: number;
    m: Mat;
    trim: Mat;
    bust?: number;
    t?: number;
    rim?: number;
  },
) {
  const c = add(J.chest, [0, 0.075, 0]),
    w = add(J.spine, [0, 0.035, 0]);
  const parts: Shape[] = [ellipsoid(c, o.chest), ellipsoid(w, o.waist)];
  if (o.bust)
    s.both(d =>
      parts.push(
        ellipsoid(add(J.chest, [d * o.chest[0] * 0.4, 0.075, o.chest[2] * 0.52]), [
          o.bust!,
          o.bust! * 0.96,
          o.bust! * 0.95,
        ]),
      ),
    );
  if (o.keel)
    parts.push(
      limb(add(c, [0, 0.07, o.chest[2] * 0.86]), add(w, [0, -0.03, o.waist[2] * 0.95]), 0.018 * o.keel, 0.012 * o.keel),
    );
  const body = smooth(0.055, ...parts);
  plate(
    s,
    body,
    [
      inv(ellipsoid(add(J.neck, [0, 0.005, 0.03]), [o.neck, o.neck * 0.92, o.neck * 1.15])),
      inv(ellipsoid(add(J.armL, [0.012, -0.012, 0]), [o.arm, o.arm * 1.25, o.arm * 1.15])),
      inv(ellipsoid(add(J.armR, [-0.012, -0.012, 0]), [o.arm, o.arm * 1.25, o.arm * 1.15])),
      halfspace([0, o.end, 0], [0, -1, 0]),
    ],
    {
      m: o.m,
      trim: o.trim,
      t: o.t ?? 0.009,
      rim: o.rim ?? 0.0085,
      b: (_x, y) => {
        const t = Math.min(1, Math.max(0, (y - J.spine[1]) / 0.2));
        return [
          ['spine', 1 - t],
          ['chest', t],
        ];
      },
    },
  );
  s.add(
    { ...body, d: (x, y, z) => body.d(x, y, z) + 0.004 },
    {
      m: Q.under,
      b: (_x, y) => {
        const t = Math.min(1, Math.max(0, (y - J.spine[1]) / 0.2));
        return [
          ['spine', 1 - t],
          ['chest', t],
        ];
      },
      k: 0.001,
    },
  );
}
/** Rings of plate hung below a breastplate, each under the one above. */
export function faulds(
  s: Sculpt,
  J: Joints,
  n: number,
  r: V2,
  y: number,
  step: number,
  flare: number,
  m: Mat,
  trim: Mat,
) {
  for (let i = n - 1; i >= 0; i--) {
    const c: V3 = [0, y - i * step, 0.002];
    plate(
      s,
      barrel(c, r[0] + i * flare, r[1] + i * flare, step, 0.35),
      [halfspace([0, c[1] + step * 0.72, 0], [0, 1, 0]), halfspace([0, c[1] - step * 0.72, 0], [0, -1, 0])],
      { m, trim, b: R.skirtW(J, 0.3), t: 0.006, rim: 0.0068 },
    );
  }
}
/** A broad belt with a plate at the front, studs, and pouches where the hand falls. */
export function girdle(
  s: Sculpt,
  J: Joints,
  r: V2,
  y: number,
  h: number,
  m: Mat,
  metal: Mat,
  pouches: [number, number][] = [],
) {
  const c: V3 = [0, J.hips[1] + y, 0.003];
  s.add(inter(barrel(c, r[0], r[1], h, 0.1), box(c, [0.5, h, 0.5], 0.004)), { m, b: 'hips', k: 0.004 });
  for (const e of [-1, 1])
    s.add(
      warp(
        {
          d: (x, yy, z) =>
            Math.hypot(
              (Math.hypot((x - c[0]) / r[0], (z - c[2]) / r[1]) - 1) * Math.min(r[0], r[1]),
              yy - c[1] - e * h * 0.92,
            ) - 0.0065,
          c,
          r: r[0] + 0.03,
        },
        () => 0,
        0.01,
        0.9,
      ),
      { m: metal, b: 'hips', k: 0.002 },
    );
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283 + 0.22;
    if (Math.abs(a - 1.571) > 0.45)
      s.add(sphere(add(c, [Math.cos(a) * r[0], 0, Math.sin(a) * r[1]]), 0.0088), { m: metal, b: 'hips', k: 0.001 });
  }
  s.add(torus(add(c, [0, 0, r[1] + 0.008]), h * 1.05, 0.0085, rot(90, 0, 0)), { m: metal, b: 'hips', k: 0.002 });
  s.add(limb(add(c, [0, h * 0.95, r[1] + 0.013]), add(c, [0, -h * 0.95, r[1] + 0.013]), 0.0058), {
    m: metal,
    b: 'hips',
    k: 0.002,
  });
  for (const [a, q] of pouches) {
    const p = add(c, [Math.cos(a) * (r[0] + 0.022), -0.042 * q, Math.sin(a) * (r[1] + 0.022)]),
      M = rot(0, 90 - (a * 180) / Math.PI, 0);
    s.add(box(p, [0.036 * q, 0.044 * q, 0.024 * q], 0.014 * q, M), { m, b: 'hips', k: 0.004 });
    s.add(box(add(p, apply3(M, [0, 0.022 * q, 0.004])), [0.039 * q, 0.026 * q, 0.026 * q], 0.01 * q, M), {
      m,
      b: 'hips',
      k: 0.001,
    });
    s.add(sphere(add(p, apply3(M, [0, 0.002, 0.031 * q])), 0.007), { m: metal, b: 'hips', k: 0.001 });
  }
}
export const collar = (s: Sculpt, J: Joints, m: Mat, r: V3, amp = 0.03, seed = 1) =>
  s.add(
    R.fur(
      smooth(
        0.05,
        ellipsoid(add(J.neck, [0, -0.045, -0.055]), r),
        ellipsoid(add(J.neck, [r[0] * 0.55, -0.045, 0.0]), [r[0] * 0.5, r[1] * 0.85, r[2] * 0.75]),
        ellipsoid(add(J.neck, [-r[0] * 0.55, -0.045, 0.0]), [r[0] * 0.5, r[1] * 0.85, r[2] * 0.75]),
      ),
      amp,
      24,
      seed,
    ),
    {
      m,
      b: x =>
        x > 0.13
          ? [
              ['clavL', 0.6],
              ['chest', 0.4],
            ]
          : x < -0.13
            ? [
                ['clavR', 0.6],
                ['chest', 0.4],
              ]
            : [['chest', 1]],
      k: 0.01,
    },
  );
