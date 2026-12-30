import {
  Sculpt,
  V3,
  v,
  rot,
  limb,
  ellipsoid,
  box,
  sphere,
  cone,
  tube,
  smooth,
  cut,
  cutS,
  torus,
  mat,
  lathe,
} from '../sdf.ts';
import * as R from '../rig.ts';
import * as A from '../armour.ts';
import { P, Q } from '../palette.ts';
const add = v.add,
  lerp = v.lerp;
const flesh = (h: string) => mat(h, { rough: 0.52, vary: 0.1, wear: 0, tx: 'skin' }),
  hairOf = (h: string) => mat(h, { rough: 0.55, vary: 0.25, wear: 0.15, tx: 'hair' }),
  cloth = (h: string) => mat(h, { rough: 0.95, vary: 0.3, wear: 0.35, tx: 'cloth' });
/** A point on the outside of this skull: a direction from its middle, and how far off the bone. */
const skull =
  (J: R.Joints, q: number, lift = 0) =>
  (x: number, y: number, z: number): V3 => {
    const n = v.norm([x, y, z]);
    return add(J.head, [
      n[0] * (0.0855 + lift) * q,
      (0.166 + n[1] * (0.0935 + lift)) * q,
      (-0.014 + n[2] * (0.109 + lift)) * q,
    ]);
  };
/** Hair combed over the skull from one line of directions to another. */
const comb = (
  s: Sculpt,
  J: R.Joints,
  m: ReturnType<typeof mat>,
  q: number,
  n: number,
  from: (a: number) => V3,
  to: (a: number) => V3,
  r = 0.011,
  lift = 0.002,
) =>
  A.locks(
    s,
    m,
    Array.from({ length: n }, (_, i) => {
      const a = (i / (n - 1)) * 2 - 1,
        F = v.norm(from(a)),
        T = v.norm(to(a)),
        g = skull(J, q, lift + 0.003 * (i % 3));
      return [0, 0.35, 0.7, 1].map(t => g(...(v.norm(lerp(F, T, t)) as V3)));
    }),
    r,
    'head',
    0.0045,
  );
const glass = mat('8fae8a', { rough: 0.12, vary: 0.2, wear: 0.1 });
const PALE = flesh('94796a'),
  TAN = flesh('735240'),
  DARK = flesh('4c3227'),
  FAIR = flesh('876554');
/** The people of Lanthorn. There are not many left, so each one is made with care. */
function ysolde(): Sculpt {
  const s = new Sculpt('npc_ysolde');
  s.cell = 0.0185;
  s.tris = 11500;
  const J = R.humanoid(s, { h: 1.76, shoulder: 0.185, cape: true });
  J.head[1] -= 0.04;
  const coat = mat('222b42', { rough: 0.92, vary: 0.3, wear: 0.35, tx: 'cloth' }),
    dress = mat('57493c', { rough: 0.95, vary: 0.3, wear: 0.3, tx: 'cloth' }),
    hair = hairOf('87827a');
  R.legs(s, J, dress, Q.brown, { thigh: 0.075, calf: 0.055 }, 0.6);
  R.torso(s, J, coat, { chest: [0.15, 0.16, 0.11], belly: [0.115, 0.13, 0.092] });
  s.add(R.skirt(J, J.hips[1] + 0.1, 0.1, [0.132, 0.108], [0.25, 0.24], { folds: 8, amp: 0.022, rag: 0.05 }), {
    m: dress,
    b: R.skirtW(J),
    k: 0.012,
  });
  s.add(
    R.skirt(J, J.hips[1] + 0.13, 0.26, [0.145, 0.118], [0.275, 0.25], { folds: 6, amp: 0.02, rag: 0.05, open: 0.16 }),
    { m: coat, b: R.skirtW(J), k: 0.01 },
  );
  R.arms(s, J, coat, Q.tan, { upper: 0.054, fore: 0.048 }, 0.4);
  s.both((d, S) =>
    s.add(torus(lerp(J['fore' + S], J['hand' + S], 0.6), 0.058, 0.014, rot(0, 0, d * 38)), {
      m: Q.brass,
      b: 'fore' + S,
      k: 0.004,
    }),
  );
  s.add(torus(add(J.neck, [0, -0.02, 0.0]), 0.085, 0.032, rot(12, 0, 0)), { m: cloth('5e2016'), b: 'chest', k: 0.01 });
  s.add(
    tube(
      [add(J.neck, [0.05, -0.04, 0.09]), add(J.chest, [0.06, 0.05, 0.13]), add(J.chest, [0.05, -0.1, 0.14])],
      [0.03, 0.028, 0.034],
    ),
    { m: cloth('5e2016'), b: 'chest', k: 0.006 },
  );
  R.belt(s, J, Q.brown, Q.brass, [0.15, 0.125], 0.085, [[2.2, 1]]);
  R.lamp(s, [0.19, J.hips[1] - 0.04, 0.05], 'hips', 1.05);
  R.lamp(s, [-0.17, J.hips[1] - 0.07, 0.08], 'hips', 0.85);
  R.lamp(s, [0.07, J.hips[1] - 0.09, 0.18], 'hips', 0.8);
  A.head(s, J, PALE, { q: 0.98, fem: true, old: 0.42, brow: hair, iris: '6c7f8c', stern: 0.7 });
  s.add(A.cap(J, 0.98, { low: 0.0 }), { m: hair, b: 'head', k: 0.003 });
  comb(
    s,
    J,
    hair,
    0.98,
    27,
    a => [Math.sin(a * 1.75), Math.cos(a * 1.75) * 0.62 + 0.06, 0.74 - Math.abs(a) * 0.42],
    a => [a * 0.3, 0.72, -0.62],
  );
  const H = J.head;
  for (let i = 0; i < 4; i++)
    s.add(
      torus(
        add(H, [0, 0.235 + i * 0.011, -0.082 - i * 0.003]),
        0.036 - i * 0.0075,
        0.0135,
        rot(-38 + i * 6, i * 40, 8),
      ),
      { m: hair, b: 'head', k: 0.004 },
    );
  s.both(d =>
    A.locks(
      s,
      hair,
      [
        [
          add(H, [d * 0.06, 0.185, 0.055]),
          add(H, [d * 0.083, 0.13, 0.045]),
          add(H, [d * 0.08, 0.06, 0.05]),
          add(H, [d * 0.072, 0.0, 0.058]),
        ],
      ],
      0.0062,
      'head',
    ),
  );
  s.add(limb(add(H, [-0.085, 0.235, -0.09]), add(H, [0.09, 0.27, -0.07]), 0.0062), { m: Q.brass, b: 'head', k: 0.002 });
  s.add(R.cape(J, { w0: 0.16, w1: 0.25, len: 0.9, rag: 0.06 }), { m: coat, b: R.capeW(J), k: 0.008 });
  s.meta.weapon = 'wpn_lamppole';
  return s;
}
function dunstan(): Sculpt {
  const s = new Sculpt('npc_dunstan');
  s.cell = 0.02;
  s.tris = 11500;
  const J = R.humanoid(s, { h: 1.86, shoulder: 0.27, hip: 0.115, hunch: 0.12 });
  J.head[1] -= 0.03;
  const sk = TAN,
    sh = mat('7b6a52', { rough: 0.97, vary: 0.3, wear: 0.3, tx: 'cloth' }),
    ap = mat('4a3020', { rough: 0.7, vary: 0.3, wear: 0.45 }),
    gr = hairOf('8a857c');
  R.legs(s, J, P.cloth, Q.brown, { thigh: 0.1, calf: 0.074, foot: 0.058 }, 0.55);
  R.torso(s, J, sh, { chest: [0.215, 0.185, 0.145], belly: [0.19, 0.165, 0.16], hips: [0.17, 0.11, 0.13] }, 0.07);
  R.arms(s, J, sk, sk, { upper: 0.082, fore: 0.072, wrist: 0.053, fist: 0.066 }, 0.4);
  s.both((d, S) => {
    s.add(ellipsoid(add(J['arm' + S], [0, 0.0, 0]), [0.1, 0.09, 0.1]), { m: sh, b: 'arm' + S, k: 0.02 });
    s.add(
      cone(lerp(J['fore' + S], J['hand' + S], 0.25), lerp(J['fore' + S], J['hand' + S], 0.8), 0.077, 0.066, 0.008),
      { m: Q.brown, b: 'fore' + S, k: 0.004 },
    );
    s.add(
      R.strap(
        [
          add(J.neck, [d * 0.08, 0.0, -0.05]),
          add(J.neck, [d * 0.1, -0.05, 0.09]),
          add(J.chest, [d * 0.105, 0.02, 0.15]),
        ],
        0.017,
      ),
      { m: Q.tan, b: 'chest', k: 0.004 },
    );
  });
  s.add(
    cutS(
      0.01,
      R.skirt(J, J.chest[1] + 0.06, 0.4, [0.2, 0.168], [0.235, 0.215], {
        folds: 4,
        amp: 0.012,
        rag: 0.03,
        t: 0.016,
        z: 0.012,
      }),
      box([0, 0.8, -0.3], [1, 1, 0.3]),
    ),
    {
      m: ap,
      b: (x, y, z) =>
        y > J.spine[1]
          ? [
              ['spine', 0.6],
              ['chest', 0.4],
            ]
          : R.skirtW(J)(x, y, z),
      k: 0.006,
    },
  );
  R.belt(s, J, Q.brown, Q.iron, [0.2, 0.178], 0.1, [
    [0.5, 1.1],
    [2.5, 1.2],
  ]);
  [
    [-0.09, 0.0],
    [0.0, -0.03],
    [0.09, 0.005],
  ].forEach(([x, y], i) => {
    const c: V3 = [x, J.hips[1] - 0.02 + y, 0.225];
    s.add(
      cut(
        lathe(
          [
            [0, 0.055],
            [0.018, 0.053],
            [0.024, 0.02],
            [0.042, -0.02],
            [0, -0.02],
          ],
          c,
        ),
        lathe(
          [
            [0, 0.03],
            [0.014, 0.02],
            [0.032, -0.03],
            [0, -0.03],
          ],
          c,
        ),
      ),
      { m: i === 1 ? Q.oldGold : Q.brass, b: 'hips', k: 0.003 },
    );
  });
  const H = J.head;
  A.head(s, J, sk, { q: 1.08, old: 1, brow: gr, iris: '5c6a58', stern: 0.8, neck: 0.075 });
  for (const d of [1, -1]) {
    s.add(limb(add(H, [d * 0.016, 0.16, 0.107]), add(H, [d * 0.054, 0.164, 0.088]), 0.0082, 0.005), {
      m: gr,
      b: 'head',
      k: 0.004,
    });
    A.locks(
      s,
      gr,
      [0, 1, 2, 3, 4].map(
        i =>
          [
            add(H, [d * (0.004 + i * 0.0065), 0.081 - i * 0.001, 0.117 - i * 0.003]),
            add(H, [d * (0.022 + i * 0.0105), 0.066, 0.118 - i * 0.006]),
            add(H, [d * (0.03 + i * 0.013), 0.035 - i * 0.006, 0.113 - i * 0.007]),
            add(H, [d * (0.032 + i * 0.0145), -0.002 - i * 0.014, 0.11 - i * 0.008]),
          ] as V3[],
      ),
      0.0125,
      'head',
      0.0045,
    );
    A.locks(
      s,
      gr,
      [0, 1, 2, 3, 4, 5].map(
        i =>
          [
            add(H, [d * 0.083, 0.165 - i * 0.004, 0.024 - i * 0.022]),
            add(H, [d * (0.096 - i * 0.004), 0.12, 0.018 - i * 0.026]),
            add(H, [d * (0.094 - i * 0.006), 0.06 - i * 0.004, 0.012 - i * 0.024]),
          ] as V3[],
      ),
      0.0135,
      'head',
      0.0045,
    );
  }
  s.sub(limb(add(H, [-0.03, 0.225, 0.075]), add(H, [-0.055, 0.185, 0.078]), 0.0016), { m: flesh('6a3a2c'), k: 0.005 });
  s.add(cone(add(H, [0.086, 0.128, 0.0]), add(H, [0.166, 0.165, 0.045]), 0.009, 0.036, 0.004), {
    m: Q.brass,
    b: 'head',
    k: 0.003,
  });
  s.sub(sphere(add(H, [0.178, 0.171, 0.052]), 0.03), { m: Q.brass, k: 0.003 });
  s.meta.weapon = 'wpn_bellhammer';
  return s;
}
function agnes(): Sculpt {
  const s = new Sculpt('npc_agnes');
  s.cell = 0.0185;
  s.tris = 11500;
  const J = R.humanoid(s, { h: 1.62, shoulder: 0.18, hunch: 0.1 });
  J.head[1] -= 0.02;
  const hab = mat('25282c', { rough: 0.95, vary: 0.3, wear: 0.35, tx: 'cloth' }),
    wh = mat('978d78', { rough: 0.95, vary: 0.25, wear: 0.3, tx: 'cloth' }),
    ap = mat('7f755e', { rough: 0.95, vary: 0.4, wear: 0.3, tx: 'cloth' });
  R.legs(s, J, hab, Q.brown, { thigh: 0.07 }, 0.4);
  R.torso(s, J, hab, { chest: [0.15, 0.16, 0.115], belly: [0.135, 0.13, 0.11], hips: [0.15, 0.1, 0.115] });
  s.add(R.skirt(J, J.hips[1] + 0.1, 0.045, [0.145, 0.12], [0.265, 0.26], { folds: 9, amp: 0.024, rag: 0.03 }), {
    m: hab,
    b: R.skirtW(J),
    k: 0.015,
  });
  s.add(
    cutS(
      0.01,
      R.skirt(J, J.chest[1] + 0.08, 0.22, [0.142, 0.122], [0.268, 0.265], {
        folds: 5,
        amp: 0.018,
        rag: 0.05,
        t: 0.015,
        z: 0.012,
      }),
      box([0, 0.8, -0.3], [1, 1, 0.36]),
    ),
    {
      m: ap,
      b: (x, y, z) =>
        y > J.spine[1]
          ? [
              ['chest', 0.6],
              ['spine', 0.4],
            ]
          : R.skirtW(J)(x, y, z),
      k: 0.006,
    },
  );
  for (let i = 0; i < 5; i++)
    s.paint(sphere([-0.08 + i * 0.045, 0.62 - (i % 3) * 0.08, 0.24], 0.028 + (i % 2) * 0.014), P.gore, 0.02);
  s.both((d, S) => {
    s.add(limb(add(J.neck, [d * 0.03, -0.045, -0.01]), J['arm' + S], 0.045, 0.055), { m: hab, b: 'clav' + S, k: 0.04 });
    s.add(limb(J['arm' + S], J['fore' + S], 0.054, 0.05), { m: hab, b: 'arm' + S, k: 0.03 });
    s.add(torus(lerp(J['arm' + S], J['fore' + S], 0.92), 0.05, 0.022, rot(0, 0, d * 38)), {
      m: wh,
      b: 'arm' + S,
      k: 0.01,
    });
    s.add(limb(J['fore' + S], J['hand' + S], 0.038, 0.03), { m: DARK, b: 'fore' + S, k: 0.01 });
    R.fist(s, J, S, DARK, 0.044);
  });
  R.belt(s, J, Q.brown, Q.brass, [0.158, 0.135], 0.085, []);
  [
    ['Gerald', 0.55],
    ['Hildegard', 1.25],
    ['Small Thomas', 1.95],
    ['the Bishop', 2.65],
  ].forEach(([, a], i) => {
    const q = i === 2 ? 0.72 : i === 3 ? 1.15 : 1;
    const c: V3 = [Math.cos(a as number) * 0.205, J.hips[1] + 0.03, Math.sin(a as number) * 0.19];
    s.add(cone(add(c, [0, -0.045 * q, 0]), add(c, [0, 0.035 * q, 0]), 0.034 * q, 0.032 * q, 0.008), {
      m: glass,
      b: 'hips',
      k: 0.003,
    });
    s.add(cone(add(c, [0, 0.036 * q, 0]), add(c, [0, 0.056 * q, 0]), 0.029 * q, 0.027 * q, 0.004), {
      m: Q.tan,
      b: 'hips',
      k: 0.003,
    });
    s.paint(
      ellipsoid(add(c, [Math.cos(a as number) * 0.03, -0.018 * q, Math.sin(a as number) * 0.03]), [
        0.014 * q,
        0.024 * q,
        0.016,
      ]),
      P.black,
      0.004,
    );
  });
  const H = J.head;
  A.head(s, J, DARK, { q: 0.98, fem: true, old: 0.6, stern: 0.6, lips: '5a3028', neck: 0.05 });
  s.add(
    cutS(
      0.006,
      ellipsoid(add(H, [0, 0.118, -0.006]), [0.098, 0.13, 0.12]),
      ellipsoid(add(H, [0, 0.096, 0.112]), [0.0635, 0.083, 0.1]),
    ),
    { m: wh, b: 'head', k: 0.003 },
  );
  s.add(
    R.skirt(J, H[1] + 0.03, J.chest[1] + 0.1, [0.088, 0.09], [0.168, 0.14], {
      folds: 13,
      amp: 0.009,
      rag: 0.02,
      t: 0.011,
      z: J.neck[2],
    }),
    { m: wh, b: 'chest', k: 0.014 },
  );
  s.add(
    cutS(
      0.012,
      ellipsoid(add(H, [0, 0.142, -0.016]), [0.116, 0.127, 0.134]),
      ellipsoid(add(H, [0, 0.085, 0.13]), [0.097, 0.137, 0.135]),
    ),
    { m: hab, b: 'head', k: 0.004 },
  );
  s.add(
    R.skirt(J, H[1] + 0.08, J.chest[1] - 0.02, [0.106, 0.104], [0.195, 0.165], {
      folds: 13,
      amp: 0.013,
      rag: 0.05,
      t: 0.011,
      z: J.neck[2] - 0.045,
      open: 0.2,
    }),
    { m: hab, b: 'chest', k: 0.012 },
  );
  s.both(d => {
    const c = add(H, [d * 0.0305, 0.123, 0.0975]),
      M = rot(90, d * 12, 0);
    s.add(torus(c, 0.0205, 0.0028, M), { m: Q.brass, b: 'head', k: 0.001 });
    s.add(ellipsoid(c, [0.0195, 0.0195, 0.0035], rot(0, d * 12, 0)), {
      m: mat('5d6b52', { rough: 0.05, metal: 0.4, vary: 0.05, wear: 0 }),
      b: 'head',
      k: 0,
    });
    s.add(limb(add(c, [d * 0.02, 0.003, -0.003]), add(H, [d * 0.076, 0.13, 0.02]), 0.0024), {
      m: Q.brass,
      b: 'head',
      k: 0.001,
    });
  });
  s.add(
    tube(
      [add(H, [-0.011, 0.126, 0.1015]), add(H, [0, 0.13, 0.107]), add(H, [0.011, 0.126, 0.1015])],
      [0.0026, 0.0026, 0.0026],
      4,
    ),
    { m: Q.brass, b: 'head', k: 0.001 },
  );
  return s;
}
function thimblerig(): Sculpt {
  const s = new Sculpt('npc_thimblerig');
  s.cell = 0.0185;
  s.tris = 11500;
  const J = R.humanoid(s, { h: 1.92, shoulder: 0.18, hunch: 0.22, arm: 1.1 });
  J.head[1] -= 0.036;
  const c1 = mat('3a1b30', { rough: 0.92, vary: 0.35, wear: 0.4, tx: 'cloth' }),
    c2 = mat('6f511d', { rough: 0.92, vary: 0.3, wear: 0.35, tx: 'cloth' }),
    c3 = mat('1f3d33', { rough: 0.92, vary: 0.3, wear: 0.35, tx: 'cloth' }),
    tr = mat('3a3430', { rough: 0.95, vary: 0.25, wear: 0.3, tx: 'cloth' });
  R.legs(s, J, tr, Q.black, { thigh: 0.066, calf: 0.046, ankle: 0.036, foot: 0.046 }, 0.35);
  s.both((d, S) => {
    s.add(limb(J['toe' + S], add(J['toe' + S], [0, 0.04, 0.09]), 0.034, 0.014), {
      m: Q.black,
      b: 'foot' + S,
      k: 0.012,
    });
    void d;
  });
  R.torso(s, J, c1, { chest: [0.142, 0.17, 0.105], belly: [0.11, 0.13, 0.09], hips: [0.125, 0.1, 0.1] });
  s.add(
    R.skirt(J, J.hips[1] + 0.14, 0.33, [0.135, 0.112], [0.225, 0.2], { folds: 6, amp: 0.02, rag: 0.09, open: 0.24 }),
    { m: c1, b: R.skirtW(J), k: 0.01 },
  );
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      y = J.hips[1] + 0.05 - (i % 5) * 0.12;
    const u = (J.hips[1] + 0.14 - y) / (J.hips[1] + 0.14 - 0.33);
    const r = 0.135 + 0.085 * u;
    s.paint(
      box([Math.cos(a) * r, y, Math.sin(a) * r * 0.88], [0.06, 0.05, 0.06], 0.01, rot(0, a * 30, 12 * (i % 3))),
      i % 2 ? c2 : c3,
      0.004,
    );
  }
  s.paint(box(add(J.chest, [0.08, 0.09, 0.09]), [0.045, 0.055, 0.06], 0.006, rot(0, 0, 9)), c3, 0.004);
  s.add(limb(add(J.chest, [0, 0.13, 0.095]), add(J.hips, [0, 0.12, 0.1]), 0.055, 0.045), {
    m: c2,
    b: 'chest',
    k: 0.012,
  });
  for (let i = 0; i < 4; i++)
    s.add(sphere(add(J.chest, [0.0, 0.09 - i * 0.065, 0.15 - i * 0.006]), 0.0125), {
      m: Q.oldGold,
      b: i < 2 ? 'chest' : 'spine',
      k: 0.002,
    });
  R.arms(s, J, c1, PALE, { upper: 0.046, fore: 0.04, wrist: 0.031, fist: 0.042 }, 0.12);
  s.both((d, S) => {
    s.add(torus(lerp(J['fore' + S], J['hand' + S], 0.8), 0.046, 0.017, rot(0, 0, d * 38)), {
      m: cloth('847a65'),
      b: 'fore' + S,
      k: 0.004,
    });
    for (let i = -1; i <= 1; i++)
      s.add(torus(add(J['fist' + S], [d * 0.005, 0.0, i * 0.027]), 0.017, 0.0075, rot(0, 0, d * 38)), {
        m: i ? Q.oldGold : P.verdigris,
        b: 'hand' + S,
        k: 0.002,
      });
  });
  s.add(torus(add(J.neck, [0, 0, 0]), 0.07, 0.025, rot(10, 0, 0)), { m: cloth('847a65'), b: 'chest', k: 0.006 });
  s.both(d =>
    s.add(ellipsoid(add(J.neck, [d * 0.04, -0.03, 0.085]), [0.036, 0.022, 0.016], rot(0, 0, d * 20)), {
      m: cloth('5a1414'),
      b: 'chest',
      k: 0.004,
    }),
  );
  const H = J.head;
  const bl = hairOf('15100e');
  A.head(s, J, flesh('8b7466'), { q: 1, old: 0.5, brow: bl, iris: '7a6a30', stern: 0.9, neck: 0.05 });
  s.both(d => {
    s.add(
      tube(
        [
          add(H, [d * 0.004, 0.073, 0.106]),
          add(H, [d * 0.026, 0.067, 0.103]),
          add(H, [d * 0.05, 0.073, 0.092]),
          add(H, [d * 0.066, 0.092, 0.084]),
          add(H, [d * 0.06, 0.104, 0.086]),
        ],
        [0.0056, 0.0062, 0.0046, 0.0032, 0.0018],
        6,
      ),
      { m: bl, b: 'head', k: 0.003 },
    );
    A.locks(
      s,
      bl,
      [0, 1, 2, 3, 4].map(
        i =>
          [
            add(H, [d * 0.068, 0.2, 0.045 - i * 0.026]),
            add(H, [d * 0.086, 0.13, 0.036 - i * 0.028]),
            add(H, [d * (0.088 - i * 0.004), 0.05, 0.026 - i * 0.026]),
            add(H, [d * (0.096 - i * 0.007), -0.02, 0.03 - i * 0.025]),
          ] as V3[],
      ),
      0.0125,
      'head',
      0.0045,
    );
  });
  A.locks(
    s,
    bl,
    [-1, 0, 1].map(
      i =>
        [
          add(H, [i * 0.006, 0.034, 0.092]),
          add(H, [i * 0.007, 0.012, 0.104]),
          add(H, [i * 0.004, -0.018, 0.108]),
          add(H, [i * 0.002, -0.046, 0.112]),
        ] as V3[],
    ),
    0.0078,
    'head',
  );
  s.add(A.cap(J, 1, { low: 0.02 }), { m: bl, b: 'head', k: 0.004 });
  const h0 = add(H, [0, 0.205, -0.01]);
  s.add(
    smooth(
      0.012,
      ellipsoid(h0, [0.158, 0.0105, 0.165], rot(-6, 0, 6)),
      cone(h0, add(h0, [0.014, 0.12, -0.02]), 0.096, 0.09, 0.012),
      cone(add(h0, [0.014, 0.115, -0.02]), add(h0, [-0.02, 0.23, -0.05]), 0.09, 0.103, 0.012),
    ),
    { m: Q.black, b: 'head', k: 0.005 },
  );
  s.add(torus(add(h0, [0.004, 0.026, -0.006]), 0.096, 0.0135, rot(-6, 0, 0)), { m: c2, b: 'head', k: 0.004 });
  s.add(limb(add(h0, [0.1, 0.03, 0.02]), add(h0, [0.17, 0.25, -0.03]), 0.017, 0.007), {
    m: cloth('5a1414'),
    b: 'head',
    k: 0.004,
  });
  [
    [0.05, 0.105],
    [-0.02, 0.115],
    [-0.075, 0.09],
  ].forEach(([x, z]) =>
    s.add(torus(add(h0, [x, 0.062, z * 0.86]), 0.0155, 0.006, rot(90, 0, 0)), { m: Q.oldGold, b: 'head', k: 0.002 }),
  );
  const p = add(J.chest, [0, 0.03, -0.22]);
  s.add(box(p, [0.15, 0.19, 0.09], 0.03), { m: Q.tan, b: 'chest', k: 0.012 });
  s.add(limb(add(p, [-0.2, 0.22, 0]), add(p, [0.2, 0.22, 0]), 0.055), { m: c3, b: 'chest', k: 0.01 });
  s.add(sphere(add(p, [0.17, 0.07, -0.02]), 0.055), { m: P.verdigris, b: 'chest', k: 0.004 });
  s.add(cone(add(p, [-0.18, 0.08, 0]), add(p, [-0.18, -0.06, 0]), 0.05, 0.035, 0.01), {
    m: Q.brass,
    b: 'chest',
    k: 0.004,
  });
  s.add(limb(add(p, [0.07, 0.2, -0.03]), add(p, [0.13, 0.47, -0.05]), 0.014, 0.017), {
    m: P.bone,
    b: 'chest',
    k: 0.003,
  });
  R.lamp(s, add(p, [-0.2, 0.17, -0.02]), 'chest', 0.95);
  return s;
}
function maud(): Sculpt {
  const s = new Sculpt('npc_maud');
  s.cell = 0.0185;
  s.tris = 11500;
  const J = R.humanoid(s, { h: 1.8, shoulder: 0.215, cape: true });
  J.head[1] -= 0.042;
  const mail = Q.mail,
    tab = mat('31371f', { rough: 0.94, vary: 0.3, wear: 0.35, tx: 'cloth' });
  R.legs(s, J, P.cloth, Q.brown, { thigh: 0.088 }, 0.6);
  R.torso(s, J, mail, { chest: [0.172, 0.168, 0.122] });
  s.add(R.skirt(J, J.hips[1] + 0.1, 0.5, [0.155, 0.125], [0.215, 0.19], { folds: 7, amp: 0.016, rag: 0.03 }), {
    m: mail,
    b: R.skirtW(J),
    k: 0.01,
  });
  s.add(
    R.skirt(J, J.neck[1] - 0.02, 0.42, [0.115, 0.105], [0.208, 0.19], {
      folds: 6,
      amp: 0.012,
      rag: 0.04,
      open: 0.07,
      t: 0.014,
    }),
    { m: tab, b: (x, y, z) => (y > J.spine[1] ? [['chest', 1]] : R.skirtW(J)(x, y, z)), k: 0.008 },
  );
  s.paint(sphere(add(J.chest, [0, 0.06, 0.155]), 0.066), Q.oldGold, 0.005);
  s.paint(sphere(add(J.chest, [0, 0.06, 0.155]), 0.045), P.black, 0.005);
  s.paint(sphere(add(J.chest, [0, 0.06, 0.155]), 0.022), Q.oldGold, 0.005);
  R.belt(s, J, Q.brown, Q.steel, [0.17, 0.138], 0.09, [[2.3, 1]]);
  R.arms(s, J, mail, Q.iron, { upper: 0.06, fore: 0.052, fist: 0.053 }, 0.75);
  s.both((d, S) =>
    s.add(
      cutS(
        0.006,
        ellipsoid(add(J['arm' + S], [d * 0.012, 0.04, 0]), [0.098, 0.08, 0.102], rot(0, 0, -d * 18)),
        ellipsoid(add(J['arm' + S], [0, -0.012, 0]), [0.086, 0.066, 0.09], rot(0, 0, -d * 18)),
      ),
      { m: Q.steel, b: 'clav' + S, k: 0.005 },
    ),
  );
  R.lamp(s, [0.215, J.hips[1] - 0.05, 0.03], 'hips');
  const H = J.head,
    ig = hairOf('5d5a57');
  A.head(s, J, FAIR, { q: 1.02, fem: true, old: 0.45, brow: ig, iris: '5d7480', stern: 1, neck: 0.054 });
  s.add(A.cap(J, 1.02), { m: ig, b: 'head', k: 0.003 });
  comb(
    s,
    J,
    ig,
    1.02,
    21,
    a => [0.12 + a * 0.12, 0.9, -0.25],
    a => [Math.sin(a * 1.5) * 0.95, 0.5 - Math.abs(a) * 0.42, 0.72 - Math.abs(a) * 0.5],
    0.0125,
    0.004,
  );
  comb(
    s,
    J,
    ig,
    1.02,
    17,
    a => [a * 0.3, 0.85, -0.4],
    a => [a * 0.95, -0.45, -0.75 + Math.abs(a) * 0.45],
    0.0145,
    0.004,
  );
  s.sub(limb(add(H, [0.036, 0.185, 0.086]), add(H, [0.047, 0.055, 0.079]), 0.0018), { m: flesh('5e352b'), k: 0.006 });
  s.add(ellipsoid(add(H, [0.0325, 0.13, 0.089]), [0.03, 0.025, 0.0175], rot(0, 18, -8)), {
    m: Q.black,
    b: 'head',
    k: 0,
  });
  s.paint(ellipsoid(add(H, [0.0325, 0.13, 0.091]), [0.031, 0.026, 0.0185], rot(0, 18, -8)), Q.black, 0.001);
  for (const y of [0, 1]) {
    const g = skull(J, 1.02, 0.009);
    s.add(
      tube(
        [
          add(H, [y ? 0.012 : 0.05, y ? 0.144 : 0.137, y ? 0.099 : 0.079]),
          ...(y
            ? [g(-0.35, 0.3, 0.95), g(-0.9, 0.35, 0.3), g(-0.8, 0.2, -0.6)]
            : [g(0.95, 0.0, 0.35), g(0.98, -0.1, -0.25)]),
        ],
        y ? [0.0052, 0.0052, 0.0052, 0.0052] : [0.0052, 0.0052, 0.0052],
        5,
      ),
      { m: Q.black, b: 'head', k: 0.001 },
    );
  }
  s.add(R.cape(J, { w0: 0.2, w1: 0.32, len: 1.1, rag: 0.07 }), { m: tab, b: R.capeW(J), k: 0.008 });
  s.add(R.fur(ellipsoid(add(J.neck, [0, -0.05, -0.05]), [0.2, 0.055, 0.11]), 0.022, 22), {
    m: P.furGrey,
    b: 'chest',
    k: 0.01,
  });
  const a = add(J.hips, [-0.17, 0.08, 0.0]);
  s.add(limb(a, add(a, [-0.08, -0.62, -0.18]), 0.024, 0.017), { m: Q.black, b: 'hips', k: 0.004 });
  s.add(limb(add(a, [-0.045, 0.02, 0.07]), add(a, [0.03, 0.03, -0.06]), 0.014), { m: Q.steel, b: 'hips', k: 0.004 });
  s.add(limb(a, add(a, [0.018, 0.14, 0.04]), 0.016, 0.0135), { m: Q.tan, b: 'hips', k: 0.004 });
  s.add(sphere(add(a, [0.02, 0.155, 0.045]), 0.021), { m: Q.steel, b: 'hips', k: 0.004 });
  s.meta.weapon = 'wpn_pike';
  return s;
}
function pell(): Sculpt {
  const s = new Sculpt('npc_pell');
  s.cell = 0.017;
  s.tris = 11500;
  const J = R.humanoid(s, { h: 1.48, shoulder: 0.19, head: 1.15, arm: 1.02 });
  J.head[1] -= 0.034;
  const coat = mat('4b4538', { rough: 0.95, vary: 0.35, wear: 0.35, tx: 'cloth' }),
    clay = mat('5b4028', { rough: 1, vary: 0.5, wear: 0.2, tx: 'cloth' });
  R.legs(s, J, cloth('6a604d'), Q.brown, { thigh: 0.07, calf: 0.053, foot: 0.052 }, 0.6);
  s.both((_d, S) => s.paint(ellipsoid(add(J['foot' + S], [0, 0.0, 0.04]), [0.12, 0.12, 0.17]), clay, 0.04));
  R.torso(s, J, coat, { chest: [0.142, 0.14, 0.1], belly: [0.12, 0.12, 0.092], hips: [0.13, 0.09, 0.095] });
  s.add(
    R.skirt(J, J.hips[1] + 0.1, 0.26, [0.138, 0.112], [0.215, 0.195], { folds: 6, amp: 0.018, rag: 0.08, open: 0.14 }),
    { m: coat, b: R.skirtW(J), k: 0.01 },
  );
  R.arms(s, J, coat, FAIR, { upper: 0.054, fore: 0.052, wrist: 0.042, fist: 0.044 }, 0.12);
  s.both((d, S) =>
    s.add(torus(lerp(J['fore' + S], J['hand' + S], 0.78), 0.05, 0.021, rot(0, 0, d * 38)), {
      m: cloth('847a65'),
      b: 'fore' + S,
      k: 0.006,
    }),
  );
  s.add(torus(add(J.neck, [0, -0.012, 0.005]), 0.076, 0.03, rot(10, 0, 0)), {
    m: cloth('6f511f'),
    b: 'chest',
    k: 0.008,
  });
  R.belt(s, J, cloth('847a65'), Q.iron, [0.145, 0.118], 0.07, [[0.8, 1.1]]);
  const H = J.head;
  const red = hairOf('6e2c12');
  A.head(s, J, FAIR, { q: 1.08, fem: true, brow: red, iris: '5b7050', stern: 0.35, lips: '86503f' });
  s.add(A.cap(J, 1.08, { low: 0.01 }), { m: red, b: 'head', k: 0.003 });
  comb(
    s,
    J,
    red,
    1.08,
    15,
    a => [a * 0.5, 0.85, 0.3],
    a => [Math.sin(a * 1.2 + 0.15), 0.3 + 0.12 * Math.abs(a), 0.86 - Math.abs(a) * 0.4],
    0.0125,
    0.003,
  );
  s.both(d =>
    A.locks(
      s,
      red,
      [0, 1, 2, 3, 4].map(
        i =>
          [
            add(H, [d * 0.075, 0.2, 0.045 - i * 0.028]),
            add(H, [d * 0.095, 0.13, 0.05 - i * 0.03]),
            add(H, [d * 0.1, 0.06, 0.046 - i * 0.03]),
            add(H, [d * (0.105 + (i % 2) * 0.012), 0.004 - (i % 2) * 0.02, 0.05 - i * 0.03]),
          ] as V3[],
      ),
      0.0145,
      'head',
      0.0045,
    ),
  );
  s.add(
    smooth(
      0.02,
      ellipsoid(add(H, [0, 0.223, -0.012]), [0.185, 0.012, 0.185], rot(-9, 0, -5)),
      cone(add(H, [0, 0.222, -0.012]), add(H, [-0.012, 0.315, -0.045]), 0.103, 0.078, 0.03),
    ),
    { m: Q.black, b: 'head', k: 0.006 },
  );
  R.lamp(s, [0.185, J.hips[1] - 0.05, 0.03], 'hips', 0.95);
  s.meta.weapon = 'wpn_spade';
  return s;
}
export const MODELS: Record<string, () => Sculpt> = {
  npc_ysolde: ysolde,
  npc_dunstan: dunstan,
  npc_agnes: agnes,
  npc_thimblerig: thimblerig,
  npc_maud: maud,
  npc_pell: pell,
};
