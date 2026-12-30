// Rigs and anatomy helpers shared by every figure.
// Convention: figure faces +Z, up +Y, its left is +X. Bind pose is an A-pose; an identity animation pose = arms hanging down.
import {
  Sculpt,
  V3,
  v,
  rot,
  ID3,
  apply3,
  limb,
  ellipsoid,
  box,
  sphere,
  cone,
  tube,
  union,
  smooth,
  cut,
  cutS,
  inter,
  shell,
  halfspace,
  warp,
  fbm,
  lathe,
  torus,
  move,
  Mat,
  mat,
  Shape,
  M3,
  DF,
  BoneW,
  extrude,
  V2,
} from './sdf.ts';

export interface HOpts {
  h?: number;
  shoulder?: number;
  hip?: number;
  arm?: number;
  leg?: number;
  hunch?: number;
  armA?: number;
  head?: number;
  cape?: boolean;
  tail?: V3[];
  chestZ?: number;
}
export type Joints = Record<string, V3>;

export function humanoid(s: Sculpt, o: HOpts = {}): Joints {
  const h = (o.h ?? 1.8) / 1.8,
    sh = (o.shoulder ?? 0.21) * h,
    hp = (o.hip ?? 0.1) * h,
    al = (o.arm ?? 1) * h,
    ll = (o.leg ?? 1) * h,
    hu = o.hunch ?? 0,
    A = o.armA ?? 38;
  const hipY = 0.9 * ll;
  const J: Joints = {};
  J.root = [0, 0, 0];
  J.hips = [0, hipY, 0];
  J.spine = [0, hipY + 0.12 * h, -0.01 * h + hu * 0.05];
  J.chest = [0, hipY + 0.3 * h - hu * 0.03, 0.0 + hu * 0.16];
  J.neck = [0, hipY + 0.55 * h - hu * 0.1, 0.0 + hu * 0.34];
  J.head = [0, hipY + 0.63 * h - hu * 0.12, 0.015 * h + hu * 0.42];
  J.headTop = v.add(J.head, [0, 0.27 * h * (o.head ?? 1), 0.02 * h]);
  s.bone('root', null, J.root)
    .bone('hips', 'root', J.hips)
    .bone('spine', 'hips', J.spine)
    .bone('chest', 'spine', J.chest)
    .bone('neck', 'chest', J.neck)
    .bone('head', 'neck', J.head);
  const sy = J.neck[1] - 0.07 * h,
    sz = J.chest[2] + (J.neck[2] - J.chest[2]) * 0.6;
  s.both((d, S) => {
    const R = rot(0, 0, d * A);
    const sho: V3 = [d * sh, sy, sz];
    const dir = apply3(R, [0, -1, 0]);
    const el = v.add(sho, v.mul(dir, 0.28 * al)),
      wr = v.add(el, v.mul(dir, 0.25 * al)),
      hd = v.add(wr, v.mul(dir, 0.09 * al));
    J['clav' + S] = [d * sh * 0.35, sy + 0.01, sz];
    J['arm' + S] = sho;
    J['fore' + S] = el;
    J['hand' + S] = wr;
    J['fist' + S] = hd;
    s.bone('clav' + S, 'chest', J['clav' + S])
      .bone('arm' + S, 'clav' + S, sho, R)
      .bone('fore' + S, 'arm' + S, el, R)
      .bone('hand' + S, 'fore' + S, wr, R);
    const hj: V3 = [d * hp, hipY - 0.03 * h, 0],
      kn: V3 = [d * hp * 1.12, hipY * 0.52, 0.015],
      an: V3 = [d * hp * 1.15, 0.085 * h, -0.01],
      to: V3 = [d * hp * 1.35, 0.035 * h, 0.15 * h];
    J['thigh' + S] = hj;
    J['shin' + S] = kn;
    J['foot' + S] = an;
    J['toe' + S] = to;
    s.bone('thigh' + S, 'hips', hj)
      .bone('shin' + S, 'thigh' + S, kn)
      .bone('foot' + S, 'shin' + S, an);
    s.sockets['hand' + S] = { bone: 'hand' + S, pos: hd, rot: R };
  });
  s.sockets.head = { bone: 'head', pos: J.head, rot: ID3 };
  s.sockets.back = { bone: 'chest', pos: [0, J.chest[1] + 0.1 * h, J.chest[2] - 0.16 * h], rot: ID3 };
  if (o.cape) {
    const c0: V3 = [0, sy + 0.02, sz - 0.12 * h];
    J.cape1 = c0;
    J.cape2 = v.add(c0, [0, -0.42 * h, -0.06]);
    J.cape3 = v.add(c0, [0, -0.84 * h, -0.12]);
    J.cape4 = v.add(c0, [0, -1.2 * h, -0.16]);
    s.bone('cape1', 'chest', J.cape1).bone('cape2', 'cape1', J.cape2).bone('cape3', 'cape2', J.cape3);
  }
  s.meta.rig = 'humanoid';
  s.meta.height = J.headTop[1];
  s.meta.hipY = hipY;
  return J;
}

const M = (a: V3, b: V3, t: number) => v.lerp(a, b, t);

export interface BodyR {
  thigh?: number;
  calf?: number;
  ankle?: number;
  foot?: number;
  upper?: number;
  fore?: number;
  wrist?: number;
  fist?: number;
  chest?: V3;
  belly?: V3;
  hips?: V3;
}
/** Legs with boots. */
export function legs(s: Sculpt, J: Joints, pants: Mat, boots: Mat, r: BodyR = {}, bootTop = 0.45) {
  s.both((d, S) => {
    const t = r.thigh ?? 0.085,
      c = r.calf ?? 0.062,
      a = r.ankle ?? 0.045,
      f = r.foot ?? 0.05;
    s.add(limb(J['thigh' + S], J['shin' + S], t, c * 1.02), { m: pants, b: 'thigh' + S, k: 0.03 });
    s.add(limb(J['shin' + S], J['foot' + S], c, a), { m: pants, b: 'shin' + S, k: 0.03 });
    const top = M(J['shin' + S], J['foot' + S], 1 - bootTop * 1.6 > 0 ? 1 - bootTop * 1.6 : 0.05);
    s.add(limb(top, J['foot' + S], c * 1.12, a * 1.28), { m: boots, b: 'shin' + S, k: 0.008 });
    s.add(limb(v.add(J['foot' + S], [0, -0.03, -0.02]), J['toe' + S], f * 1.05, f * 0.82), {
      m: boots,
      b: 'foot' + S,
      k: 0.03,
    });
  });
}
export function torso(s: Sculpt, J: Joints, m: Mat, r: BodyR = {}, k = 0.06) {
  const c = r.chest ?? [0.165, 0.17, 0.115],
    b = r.belly ?? [0.135, 0.13, 0.1],
    h = r.hips ?? [0.145, 0.1, 0.105];
  s.add(ellipsoid(v.add(J.hips, [0, 0.0, 0]), h), { m, b: 'hips', k });
  s.add(ellipsoid(v.add(J.spine, [0, 0.03, 0.005]), b), { m, b: 'spine', k });
  s.add(ellipsoid(v.add(J.chest, [0, 0.09, 0.0]), c), { m, b: 'chest', k });
}
export function arms(s: Sculpt, J: Joints, sleeve: Mat, glove: Mat, r: BodyR = {}, gloveTop = 0.45) {
  s.both((d, S) => {
    const u = r.upper ?? 0.058,
      f = r.fore ?? 0.048,
      w = r.wrist ?? 0.036,
      h = r.fist ?? 0.05;
    s.add(
      limb(v.add(J.neck, [d * u * 0.55, -u * 0.75, -0.012]), v.add(J['arm' + S], [0, u * 0.12, 0]), u * 0.82, u * 1.08),
      {
        m: sleeve,
        b: [
          ['clav' + S, 0.8],
          ['chest', 0.2],
        ],
        k: 0.05,
      },
    );
    s.add(
      limb(
        v.add(J.chest, [d * u * 0.8, 0.06, 0]),
        v.add(J['arm' + S], [-d * u * 0.35, -u * 0.55, 0]),
        u * 1.05,
        u * 0.85,
      ),
      {
        m: sleeve,
        b: [
          ['chest', 0.75],
          ['clav' + S, 0.25],
        ],
        k: 0.05,
      },
    );
    s.add(limb(J['arm' + S], J['fore' + S], u, f * 1.02), { m: sleeve, b: 'arm' + S, k: 0.035 });
    s.add(limb(J['fore' + S], J['hand' + S], f, w), { m: sleeve, b: 'fore' + S, k: 0.025 });
    if (gloveTop > 0)
      s.add(limb(M(J['fore' + S], J['hand' + S], 1 - gloveTop), J['hand' + S], f * 1.14, w * 1.22), {
        m: glove,
        b: 'fore' + S,
        k: 0.006,
      });
    fist(s, J, S, glove, h);
  });
}
export function fist(s: Sculpt, J: Joints, S: 'L' | 'R', m: Mat, h = 0.05) {
  const d = S === 'L' ? 1 : -1,
    R = rot(0, 0, d * 38);
  const f = J['fist' + S];
  s.add(ellipsoid(M(J['hand' + S], f, 0.72), [h * 0.72, h * 1.05, h * 0.95], R), { m, b: 'hand' + S, k: 0.02 });
  s.add(limb(M(J['hand' + S], f, 0.35), v.add(f, [-d * h * 0.2, 0.0, h * 0.95]), h * 0.36, h * 0.3), {
    m,
    b: 'hand' + S,
    k: 0.012,
  });
}
export function claws(s: Sculpt, J: Joints, S: 'L' | 'R', m: Mat, len = 0.12, r = 0.014, nail?: Mat) {
  const d = S === 'L' ? 1 : -1,
    R = rot(0, 0, d * 38),
    w = J['hand' + S];
  s.add(ellipsoid(M(w, J['fist' + S], 0.5), [r * 2.2, r * 3.2, r * 3], R), { m, b: 'hand' + S, k: 0.02 });
  for (let i = -1; i <= 1; i++) {
    const a = v.add(w, apply3(R, [0, -r * 3.5, i * r * 2.4])),
      b = v.add(a, apply3(R, [0, -len * 0.55, i * r * 2])),
      c = v.add(b, apply3(R, [-d * len * 0.18, -len * 0.5, 0.01]));
    s.add(limb(a, b, r, r * 0.8), { m, b: 'hand' + S, k: 0.01 });
    s.add(limb(b, c, r * 0.8, r * 0.15), { m: nail ?? m, b: 'hand' + S, k: 0.004 });
  }
  const t = v.add(w, apply3(R, [0, -r * 1.5, r * 3]));
  s.add(limb(t, v.add(t, apply3(R, [-d * 0.01, -len * 0.45, r * 2.5])), r * 0.95, r * 0.35), {
    m,
    b: 'hand' + S,
    k: 0.01,
  });
}

export const INK = mat('0b0908', { rough: 1, vary: 0, wear: 0 });
const EYE = mat('24160f', { rough: 0.3, vary: 0, wear: 0 }),
  BROW = mat('4a3022', { vary: 0, wear: 0 });
export function face(
  s: Sculpt,
  J: Joints,
  skin: Mat,
  o: { size?: number; jaw?: number; eye?: Mat; nose?: number; fem?: boolean } = {},
) {
  const q = o.size ?? 1,
    H = J.head,
    g = (x: number, y: number, z: number): V3 => [H[0] + x * q, H[1] + y * q, H[2] + z * q];
  s.use(skin, 'head', 0.03);
  s.add(limb(J.neck, g(0, 0.05, 0), 0.055 * q, 0.05 * q), { b: 'neck' });
  s.add(ellipsoid(g(0, 0.145, 0.0), [0.092 * q, 0.115 * q, 0.108 * q]));
  s.add(ellipsoid(g(0, 0.075, 0.035), [(o.jaw ?? 0.07) * q, 0.07 * q, 0.07 * q]));
  s.add(limb(g(0, 0.142, 0.1), g(0, 0.1, 0.122 + (o.nose ?? 0)), 0.013 * q, 0.02 * q), { k: 0.015 });
  s.add(limb(g(-0.05, 0.158, 0.085), g(0.05, 0.158, 0.085), 0.018 * q), { k: 0.02 });
  s.both(d => {
    s.sub(sphere(g(d * 0.036, 0.133, 0.114), 0.018 * q), { k: 0.016 });
    s.paint(ellipsoid(g(d * 0.036, 0.131, 0.095), [0.0155 * q, 0.0085 * q, 0.03 * q]), o.eye ?? EYE, 0.007);
    s.paint(limb(g(d * 0.018, 0.155, 0.1), g(d * 0.058, 0.16, 0.09), 0.0075 * q), BROW, 0.006);
    s.add(ellipsoid(g(d * 0.093, 0.125, 0.0), [0.012 * q, 0.03 * q, 0.02 * q]), { k: 0.01 });
  });
  s.paint(ellipsoid(g(0, 0.058, 0.1), [0.028 * q, 0.005 * q, 0.03 * q]), mat('6b3a30', { vary: 0 }), 0.007);
}
export function skull(s: Sculpt, J: Joints, bone: Mat, o: { size?: number; eye?: Mat; jawOpen?: number } = {}) {
  const q = o.size ?? 1,
    H = J.head,
    jo = o.jawOpen ?? 0.012,
    g = (x: number, y: number, z: number): V3 => [H[0] + x * q, H[1] + y * q, H[2] + z * q];
  s.use(bone, 'head', 0.025);
  s.add(ellipsoid(g(0, 0.155, -0.005), [0.095 * q, 0.1 * q, 0.115 * q]));
  s.add(ellipsoid(g(0, 0.095, 0.055), [0.062 * q, 0.055 * q, 0.055 * q]));
  s.both(d => s.add(limb(g(d * 0.07, 0.11, 0.055), g(d * 0.085, 0.115, -0.02), 0.014 * q), { k: 0.012 }));
  s.add(
    smooth(
      0.02,
      limb(g(-0.058, 0.085 - jo, -0.01), g(-0.026, 0.03 - jo, 0.085), 0.016 * q),
      limb(g(0.058, 0.085 - jo, -0.01), g(0.026, 0.03 - jo, 0.085), 0.016 * q),
      limb(g(-0.026, 0.03 - jo, 0.085), g(0.026, 0.03 - jo, 0.085), 0.02 * q),
    ),
    { k: 0.006 },
  );
  s.both(d => s.sub(ellipsoid(g(d * 0.038, 0.128, 0.1), [0.026 * q, 0.024 * q, 0.04 * q]), { m: INK, k: 0.008 }));
  s.sub(ellipsoid(g(0, 0.09, 0.112), [0.012 * q, 0.018 * q, 0.03 * q]), { m: INK, k: 0.004 });
  for (let i = -2; i <= 2; i++)
    s.paint(box(g(i * 0.017 + 0.008, 0.058, 0.1), [0.0022 * q, 0.02 * q, 0.03 * q], 0.001), INK, 0.003);
  if (o.eye) s.both(d => s.add(sphere(g(d * 0.036, 0.127, 0.072), 0.012 * q), { m: o.eye, k: 0 }));
}

/** Bone weights that hang cloth off the hips and let the legs push it around. */
export const skirtW =
  (J: Joints, amt = 0.75): ((x: number, y: number, z: number) => BoneW) =>
  (x, y) => {
    const t = Math.min(1, Math.max(0, (J.hips[1] - y) / (J.hips[1] * 0.75))) * amt;
    const l = Math.min(1, Math.max(0, x / 0.16 + 0.5));
    return [
      ['hips', 1 - t],
      ['thighL', t * l * 0.7],
      ['thighR', t * (1 - l) * 0.7],
      ['shinL', t * t * l * 0.3],
      ['shinR', t * t * (1 - l) * 0.3],
    ];
  };
/** Hollow, folded skirt/robe from y0 (top) to y1 (hem). */
export function skirt(
  J: Joints,
  y0: number,
  y1: number,
  r0: V2,
  r1: V2,
  o: { folds?: number; amp?: number; t?: number; rag?: number; z?: number; seed?: number; open?: number } = {},
): Shape {
  const n = o.folds ?? 9,
    amp = o.amp ?? 0.02,
    t = o.t ?? 0.018,
    rag = o.rag ?? 0.05,
    z0 = o.z ?? 0,
    sd = o.seed ?? 0,
    op = o.open ?? 0;
  const H = y0 - y1;
  return {
    d: (x, y, z) => {
      z -= z0;
      const u = Math.min(1.1, Math.max(-0.1, (y0 - y) / H));
      const rx = r0[0] + (r1[0] - r0[0]) * u,
        rz = r0[1] + (r1[1] - r0[1]) * u;
      const a = Math.atan2(z / rz, x / rx);
      const f = amp * u * (Math.sin(a * n + sd) + 0.5 * Math.sin(a * (n * 2 + 1) + 1.3 + sd));
      const q = Math.hypot(x / rx, z / rz);
      const d = (q - 1) * Math.min(rx, rz) - f;
      let e = Math.abs(d) - t;
      e = Math.max(
        e,
        y - y0,
        y1 +
          rag * (0.5 + 0.5 * Math.sin(a * 5 + sd * 2) * Math.sin(a * 11 + 1)) +
          rag * 0.8 * fbm(x * 14, 0, z * 14 + sd, 2) -
          y,
      );
      if (op > 0) e = Math.max(e, op * u - Math.abs(x) * (z > 0 ? 1 : 1e3));
      return e * 0.72;
    },
    c: [0, (y0 + y1) / 2, z0],
    r: Math.hypot(Math.max(r1[0], r1[1], r0[0], r0[1]) + amp * 1.5 + t, H / 2 + 0.05),
  };
}
/** Cape: a curved sheet hanging from the shoulders behind the body. */
export function cape(
  J: Joints,
  o: {
    w0?: number;
    w1?: number;
    len?: number;
    rag?: number;
    amp?: number;
    folds?: number;
    t?: number;
    back?: number;
    wrap?: number;
    seed?: number;
  } = {},
): Shape {
  const c = J.cape1,
    w0 = o.w0 ?? 0.2,
    w1 = o.w1 ?? 0.36,
    L = o.len ?? 1.15,
    rag = o.rag ?? 0.08,
    amp = o.amp ?? 0.025,
    n = o.folds ?? 22,
    t = o.t ?? 0.016,
    bk = o.back ?? 0.16,
    wr = o.wrap ?? 1.4,
    sd = o.seed ?? 0;
  return {
    d: (x, y, z) => {
      const u = Math.min(1.05, Math.max(-0.05, (c[1] + 0.04 - y) / L));
      const w = w0 + (w1 - w0) * Math.pow(Math.max(0, u), 0.7);
      const zc = c[2] - bk * u + wr * x * x * (1 - 0.35 * u) + amp * (0.3 + u) * Math.sin(x * n + sd) - 0.01;
      let e = Math.abs(z - zc) * 0.85 - t;
      e = Math.max(
        e,
        Math.abs(x) - w,
        y - c[1] - 0.045 - 0.3 * Math.abs(x) * 0.2,
        c[1] + 0.04 - L + rag * (Math.sin(x * 19 + sd) * 0.5 + fbm(x * 12, sd, 0, 2) * 1.4) - y,
      );
      return e * 0.75;
    },
    c: [0, c[1] - L / 2, c[2] - bk * 0.4],
    r: Math.hypot(w1, L / 2 + 0.08, bk + 0.12),
  };
}
export const capeW =
  (J: Joints): ((x: number, y: number, z: number) => BoneW) =>
  (_x, y) => {
    const y1 = J.cape1[1],
      y2 = J.cape2[1],
      y3 = J.cape3[1];
    if (y > y2) {
      const t = Math.min(1, Math.max(0, (y1 - y) / (y1 - y2)));
      return [
        ['chest', (1 - t) * 0.6],
        ['cape1', 0.4 + 0.1 * t],
        ['cape2', t * 0.5],
      ];
    }
    const t = Math.min(1, (y2 - y) / (y2 - y3));
    return [
      ['cape1', 0.5 * (1 - t)],
      ['cape2', 0.5],
      ['cape3', 0.5 * t + 0.0],
    ];
  };

/** A hood: shell over the head, open in front. */
export function hood(J: Joints, q = 1, o: { depth?: number; peak?: number; open?: number } = {}): Shape {
  const H = J.head,
    c: V3 = [H[0], H[1] + 0.13 * q, H[2] - 0.005];
  const dp = o.depth ?? 0.03,
    pk = o.peak ?? 0.05,
    op = o.open ?? 0.075;
  const outer = smooth(
    0.06,
    ellipsoid(c, [0.125 * q, 0.155 * q, 0.145 * q]),
    limb(
      [c[0], c[1] + 0.08 * q, c[2] - 0.06 * q],
      [c[0], c[1] + 0.05 * q + pk, c[2] - 0.15 * q - pk * 0.6],
      0.07 * q,
      0.02 * q,
    ),
    ellipsoid([H[0], H[1] - 0.02, H[2] - 0.01], [0.13 * q, 0.09 * q, 0.13 * q]),
  );
  return cutS(
    0.02,
    outer,
    ellipsoid([c[0], c[1] - 0.02, c[2] + 0.13 * q + dp], [op * q, 0.105 * q, 0.13 * q]),
    ellipsoid([c[0], c[1] - 0.01, c[2] + 0.02], [0.095 * q, 0.12 * q, 0.105 * q]),
  );
}
export function horn(base: V3, pts: V3[], r: number, tip = 0.004): Shape {
  const P = [base, ...pts];
  return tube(
    P,
    P.map((_, i) => r + (tip - r) * (i / (P.length - 1))),
    5,
  );
}
export function candle(p: V3, h: number, r: number): { wax: Shape; flame: Shape } {
  return {
    wax: smooth(
      0.01,
      cone(p, [p[0], p[1] + h, p[2]], r * 1.1, r * 0.92, r * 0.25),
      limb([p[0] + r * 0.8, p[1] + h * 0.75, p[2]], [p[0] + r * 0.95, p[1] + h * 0.35, p[2]], r * 0.28, r * 0.4),
      limb(
        [p[0] - r * 0.3, p[1] + h * 0.8, p[2] + r * 0.75],
        [p[0] - r * 0.3, p[1] + h * 0.1, p[2] + r * 0.95],
        r * 0.25,
        r * 0.42,
      ),
    ),
    flame: smooth(
      0.004,
      sphere([p[0], p[1] + h + r * 0.75, p[2]], r * 0.62),
      limb([p[0], p[1] + h + r * 0.75, p[2]], [p[0], p[1] + h + r * 2.9, p[2]], r * 0.56, r * 0.08),
    ),
  };
}
/** Clothes-line of ribs for skeletal figures. */
export function ribs(
  s: Sculpt,
  J: Joints,
  m: Mat,
  o: { n?: number; w?: number; d?: number; r?: number; q?: number } = {},
) {
  const n = o.n ?? 5,
    q = o.q ?? 1,
    w = (o.w ?? 0.15) * q,
    dd = (o.d ?? 0.1) * q,
    r = (o.r ?? 0.014) * q;
  s.use(m, 'chest', 0.012);
  const top = J.neck[1] - 0.06 * q,
    bot = J.chest[1] - 0.02 * q;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      y = top + (bot - top) * t,
      z0 = J.neck[2] + (J.chest[2] - J.neck[2]) * t,
      ww = w * (0.72 + 0.4 * Math.sin((t * 0.75 + 0.18) * Math.PI));
    s.both(d =>
      s.add(
        tube(
          [
            [0, y + 0.02, z0 - dd * 0.75],
            [d * ww * 0.8, y + 0.012, z0 - dd * 0.55],
            [d * ww, y - 0.015, z0 + 0.01],
            [d * ww * 0.72, y - 0.04, z0 + dd * 0.8],
            [d * 0.016, y - 0.035, z0 + dd],
          ],
          [r, r, r, r, r * 0.9],
          4,
        ),
        { k: 0.008 },
      ),
    );
  }
  s.add(limb([0, top, J.neck[2] + dd * 0.95], [0, bot + 0.03, J.chest[2] + dd], r * 1.25, r * 0.9), { k: 0.01 });
  s.add(limb(J.neck, [J.chest[0], J.chest[1], J.chest[2] - dd * 0.75], r * 2, r * 2.2), { k: 0.01 });
  s.add(limb([0, J.chest[1], J.chest[2] - dd * 0.75], [0, J.hips[1], J.hips[2] - 0.02], r * 2.2, r * 2.2), {
    b: 'spine',
    k: 0.01,
  });
}
export { apply3 };
export type { DF, V2, M3 };

// ---------------------------------------------------------------- surface treatments
/** Overlapping rows of scales pressed into a shape. */
export function scales(a: Shape, size: number, depth: number): Shape {
  const [cx, , cz] = a.c;
  return {
    d: (x, y, z) => {
      const d = a.d(x, y, z);
      if (d > depth * 4) return d;
      const r = Math.hypot(x - cx, z - cz) + 0.02,
        q = y / size,
        i = Math.floor(q),
        t = q - i;
      let u = (Math.atan2(x - cx, z - cz) * r) / size + (i & 1) * 0.5;
      u -= Math.floor(u);
      const w = Math.sin(u * Math.PI);
      return (d - depth * (1 - t) * (0.35 + 0.65 * w)) * 0.7;
    },
    c: a.c,
    r: a.r + depth,
  };
}
/** Hanging fur or feathers: noise stretched along gravity. */
export function fur(a: Shape, amp: number, freq: number, seed = 0): Shape {
  return warp(a, (x, y, z) => amp * (fbm(x * freq + seed, y * freq * 0.32 + seed, z * freq, 2) * 2 - 0.25), amp, 0.72);
}
/** Locks of hair laid over a hide: each entry is root, direction, length, width. */
export function tufts(s: Sculpt, m: Mat, list: [V3, V3, number, number, string][], k = 0.012) {
  for (const [p, d, l, w, b] of list) {
    const n = v.norm(d);
    const q = v.add(p, v.mul(n, l));
    s.add(
      smooth(
        0.01,
        limb(p, v.add(p, v.mul(n, l * 0.5)), w, w * 0.72),
        limb(v.add(p, v.mul(n, l * 0.45)), v.add(q, [0, -l * 0.18, 0]), w * 0.7, 0.008),
      ),
      { m, b, k },
    );
  }
}
/** Vertical folds around the shape's own axis. */
export function folds(a: Shape, n: number, amp: number, seed = 0): Shape {
  const [cx, , cz] = a.c;
  return warp(
    a,
    (x, y, z) =>
      amp *
      (Math.sin(Math.atan2(z - cz, x - cx) * n + seed) +
        0.4 * Math.sin(Math.atan2(z - cz, x - cx) * (n * 2 + 1) + y * 3)),
    amp * 1.4,
    0.75,
  );
}
/** The lantern everyone in this parish carries. */
export function lamp(s: Sculpt, p: V3, b: string, q = 1, frame: Mat = LAMP_FRAME) {
  s.add(ellipsoid(p, [0.026 * q, 0.036 * q, 0.026 * q]), { m: LAMP_GLOW, b, k: 0 });
  for (const [x, z] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ])
    s.add(
      limb(
        v.add(p, [x * 0.026 * q, -0.045 * q, z * 0.026 * q]),
        v.add(p, [x * 0.026 * q, 0.045 * q, z * 0.026 * q]),
        0.0085 * q,
      ),
      { m: frame, b, k: 0.003 },
    );
  s.add(box(v.add(p, [0, -0.05 * q, 0]), [0.04 * q, 0.01 * q, 0.04 * q], 0.004), { m: frame, b, k: 0.003 });
  s.add(cone(v.add(p, [0, 0.045 * q, 0]), v.add(p, [0, 0.085 * q, 0]), 0.044 * q, 0.012 * q, 0.003), {
    m: frame,
    b,
    k: 0.003,
  });
  s.add(torus(v.add(p, [0, 0.1 * q, 0]), 0.018 * q, 0.007 * q, rot(90, 0, 0)), { m: frame, b, k: 0.002 });
}
const LAMP_GLOW = mat('ffc46a', { rough: 1, glow: 1, vary: 0, wear: 0 }),
  LAMP_FRAME = mat('6e522e', { rough: 0.45, metal: 0.8, vary: 0.2, wear: 0.6 });
/** Hair that hugs the skull and leaves the face clear. */
export function hair(J: Joints, q = 1, o: { low?: number; vol?: number; back?: number } = {}): Shape {
  const H = J.head,
    vo = o.vol ?? 1,
    lo = o.low ?? 0;
  const g = (x: number, y: number, z: number): V3 => [H[0] + x * q, H[1] + y * q, H[2] + z * q];
  return cutS(
    0.014,
    smooth(
      0.04,
      ellipsoid(g(0, 0.165, -0.014), [0.104 * q * vo, 0.112 * q * vo, 0.12 * q * vo]),
      ellipsoid(g(0, 0.07 - lo, -0.055 - (o.back ?? 0)), [0.085 * q * vo, (0.08 + lo) * q, 0.05 * q * vo]),
    ),
    ellipsoid(g(0, 0.105, 0.1), [0.07 * q, 0.095 * q, 0.08 * q]),
  );
}
/** Belt with buckle, pouches and the odd key. */
export function belt(
  s: Sculpt,
  J: Joints,
  m: Mat,
  buckle: Mat,
  r: V2 = [0.15, 0.112],
  y = 0.075,
  pouches: [number, number][] = [
    [0.9, 1],
    [2.5, 0.8],
  ],
) {
  const c = v.add(J.hips, [0, y, 0.004]);
  s.add(
    {
      d: (x, yy, z) => {
        const q = Math.hypot((x - c[0]) / r[0], (z - c[2]) / r[1]);
        return (
          Math.hypot(
            Math.max(0, Math.abs((q - 1) * Math.min(r[0], r[1])) - 0.004),
            Math.max(0, Math.abs(yy - c[1]) - 0.018),
          ) - 0.011
        );
      },
      c,
      r: r[0] + 0.04,
    },
    { m, b: 'hips', k: 0.004 },
  );
  s.add(box(v.add(c, [0, 0, r[1] + 0.008]), [0.032, 0.028, 0.012], 0.006), { m: buckle, b: 'hips', k: 0.002 });
  for (const [a, q] of pouches) {
    const p: V3 = v.add(c, [Math.cos(a) * (r[0] + 0.02), -0.035 * q, Math.sin(a) * (r[1] + 0.02)]);
    s.add(box(p, [0.034 * q, 0.036 * q, 0.026 * q], 0.014 * q, rot(0, 90 - (a * 180) / Math.PI, 0)), {
      m,
      b: 'hips',
      k: 0.006,
    });
    s.add(sphere(v.add(p, [Math.cos(a) * 0.026 * q, 0.006, Math.sin(a) * 0.026 * q]), 0.009), {
      m: buckle,
      b: 'hips',
      k: 0.002,
    });
  }
}
export const strap = (pts: V3[], r = 0.013): Shape =>
  tube(
    pts,
    pts.map(() => r),
    5,
  );

// ---------------------------------------------------------------- other bodies
export interface QOpts {
  len?: number;
  hipH?: number;
  shH?: number;
  wid?: number;
  neckL?: number;
  neckA?: number;
  tail?: number;
  tailA?: number;
}
/** Four legs. Reuses humanoid bone names (arm = foreleg) so one animator can drive both. */
export function quadruped(s: Sculpt, o: QOpts = {}): Joints {
  const L = o.len ?? 0.72,
    hh = o.hipH ?? 0.62,
    sh = o.shH ?? 0.66,
    w = o.wid ?? 0.12,
    nl = o.neckL ?? 0.26,
    na = ((o.neckA ?? 38) * Math.PI) / 180,
    J: Joints = {};
  J.root = [0, 0, 0];
  J.hips = [0, hh, -L / 2];
  J.spine = [0, (hh + sh) / 2, 0];
  J.chest = [0, sh, L / 2];
  J.neck = v.add(J.chest, [0, 0.05, 0.09]);
  J.head = v.add(J.neck, [0, Math.sin(na) * nl, Math.cos(na) * nl]);
  J.jaw = v.add(J.head, [0, -0.02, 0.04]);
  s.bone('root', null, J.root)
    .bone('hips', 'root', J.hips)
    .bone('spine', 'hips', J.spine)
    .bone('chest', 'spine', J.chest)
    .bone('neck', 'chest', J.neck)
    .bone('head', 'neck', J.head)
    .bone('jaw', 'head', J.jaw);
  const tl = o.tail ?? 0.4,
    ta = ((o.tailA ?? -35) * Math.PI) / 180;
  J.tail1 = v.add(J.hips, [0, 0.03, -0.12]);
  J.tail2 = v.add(J.tail1, [0, Math.sin(ta) * tl * 0.5, -Math.cos(ta) * tl * 0.5]);
  J.tail3 = v.add(J.tail2, [0, Math.sin(ta * 1.2) * tl * 0.5, -Math.cos(ta * 1.2) * tl * 0.5]);
  s.bone('tail1', 'hips', J.tail1).bone('tail2', 'tail1', J.tail2);
  s.both((d, S) => {
    J['arm' + S] = [d * w, sh - 0.07, L / 2 + 0.02];
    J['fore' + S] = [d * w * 1.05, sh * 0.5, L / 2 - 0.05];
    J['hand' + S] = [d * w * 1.05, 0.09, L / 2 + 0.0];
    J['fist' + S] = [d * w * 1.08, 0.03, L / 2 + 0.07];
    J['thigh' + S] = [d * w, hh - 0.05, -L / 2 - 0.01];
    J['shin' + S] = [d * w * 1.08, hh * 0.52, -L / 2 + 0.07];
    J['foot' + S] = [d * w * 1.08, hh * 0.27, -L / 2 - 0.12];
    J['toe' + S] = [d * w * 1.1, 0.03, -L / 2 - 0.02];
    s.bone('arm' + S, 'chest', J['arm' + S])
      .bone('fore' + S, 'arm' + S, J['fore' + S])
      .bone('hand' + S, 'fore' + S, J['hand' + S])
      .bone('thigh' + S, 'hips', J['thigh' + S])
      .bone('shin' + S, 'thigh' + S, J['shin' + S])
      .bone('foot' + S, 'shin' + S, J['foot' + S]);
  });
  s.meta.rig = 'quad';
  s.meta.height = J.head[1] + 0.15;
  s.meta.hipY = hh;
  s.sockets.head = { bone: 'head', pos: J.head, rot: ID3 };
  return J;
}
export interface QR {
  chest?: V3;
  belly?: V3;
  hips?: V3;
  thigh?: number;
  shin?: number;
  paw?: number;
  arm?: number;
  neck?: [number, number];
}
export function quadBody(s: Sculpt, J: Joints, m: Mat, r: QR = {}, k = 0.07, treat: (a: Shape) => Shape = a => a) {
  const c = r.chest ?? [0.15, 0.18, 0.2],
    b = r.belly ?? [0.115, 0.13, 0.24],
    h = r.hips ?? [0.13, 0.15, 0.18],
    t = r.thigh ?? 0.085,
    n = r.shin ?? 0.04,
    p = r.paw ?? 0.045,
    a = r.arm ?? 0.065,
    nk = r.neck ?? [0.1, 0.075];
  s.add(treat(ellipsoid(v.add(J.chest, [0, -0.04, -0.02]), c)), { m, b: 'chest', k });
  s.add(treat(ellipsoid(v.add(J.spine, [0, -0.03, 0]), b)), { m, b: 'spine', k });
  s.add(treat(ellipsoid(v.add(J.hips, [0, -0.02, 0]), h)), { m, b: 'hips', k });
  s.add(treat(limb(J.neck, J.head, nk[0], nk[1])), { m, b: 'neck', k });
  s.both((_d, S) => {
    s.add(limb(J['arm' + S], J['fore' + S], a, a * 0.62), { m, b: 'arm' + S, k: 0.03 });
    s.add(limb(J['fore' + S], J['hand' + S], a * 0.6, n * 0.85), { m, b: 'fore' + S, k: 0.02 });
    s.add(limb(J['hand' + S], J['fist' + S], p * 0.95, p * 0.8), { m, b: 'hand' + S, k: 0.02 });
    s.add(limb(J['thigh' + S], J['shin' + S], t, t * 0.55), { m, b: 'thigh' + S, k: 0.035 });
    s.add(limb(J['shin' + S], J['foot' + S], t * 0.52, n * 0.85), { m, b: 'shin' + S, k: 0.02 });
    s.add(limb(J['foot' + S], J['toe' + S], n * 0.85, p * 0.85), { m, b: 'foot' + S, k: 0.02 });
  });
}
/** Wings, body, head, tail: crows, eagles, moths. Wings are bound flat out to the sides. */
export function flyer(s: Sculpt, o: { span?: number; len?: number } = {}): Joints {
  const w = o.span ?? 0.6,
    l = o.len ?? 0.3,
    J: Joints = { root: [0, 0, 0], hips: [0, 0, 0], head: [0, 0.05, l * 0.62], tail1: [0, 0, -l * 0.5] };
  s.bone('root', null, J.root).bone('hips', 'root', J.hips).bone('head', 'hips', J.head).bone('tail1', 'hips', J.tail1);
  s.both((d, S) => {
    J['arm' + S] = [d * 0.05, 0.04, 0.04];
    J['fore' + S] = [d * w * 0.45, 0.05, 0.05];
    J['hand' + S] = [d * w, 0.04, -0.02];
    s.bone('arm' + S, 'hips', J['arm' + S]).bone('fore' + S, 'arm' + S, J['fore' + S]);
  });
  s.meta.rig = 'fly';
  s.meta.height = 0.5;
  s.meta.hipY = 0;
  return J;
}
/** A chain of segments along Z, head at the front. */
export function worm(s: Sculpt, n: number, step: number, y: number): V3[] {
  const P: V3[] = [];
  s.bone('root', null, [0, 0, 0]);
  for (let i = 0; i < n; i++) {
    P.push([0, y, (n / 2 - i - 0.5) * step]);
    s.bone('seg' + i, i ? 'seg' + (i - 1) : 'root', P[i]);
  }
  s.meta.rig = 'worm';
  s.meta.height = y * 2;
  s.meta.hipY = y;
  s.meta.n = n;
  return P;
}
