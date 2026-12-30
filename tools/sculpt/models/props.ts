import {
  Sculpt,
  V3,
  V2,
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
  rough,
  extrude,
  lathe,
  union,
  inter,
  shell,
  halfspace,
  move,
  warp,
  fbm,
} from '../sdf.ts';
import { beam, masonry, planks, rng, rock, skullAt, longbone, leaves, XY, around, sides, shingles } from '../kit.ts';
import * as R from '../rig.ts';
import { P } from '../palette.ts';
void inter;
void shell;
void halfspace;
void leaves;
void shingles;
const mk = (cell: number, tris: number, ground = true) => {
  const s = new Sculpt('');
  s.cell = cell;
  s.tris = tris;
  s.ground = ground;
  return s;
};
const add = v.add;
const INK = R.INK;
const soil = mat('3a2c21', { rough: 1, vary: 0.5, wear: 0.25 }),
  clay = mat('4d3a2a', { rough: 1, vary: 0.5, wear: 0.3 }),
  canvas = mat('7b6d55', { rough: 1, vary: 0.4, wear: 0.35 }),
  canvasR = mat('5e3630', { rough: 1, vary: 0.4, wear: 0.35 }),
  carved = mat('3a3836', { rough: 0.95, vary: 0.3, wear: 0.3 }),
  glassW = mat('ffb95e', { rough: 0.6, glow: 0.85, vary: 0.25, wear: 0 }),
  slate = mat('4a4d55', { rough: 0.85, vary: 0.4, wear: 0.5 }),
  rope = mat('8a7550', { rough: 1, vary: 0.35, wear: 0.4 }),
  goldglow = mat('ffc04a', { rough: 0.7, glow: 0.9, vary: 0.3, wear: 0 });
const cand = (s: Sculpt, p: V3, h: number, r: number, m = P.wax) => {
  const k = R.candle(p, h, r);
  s.add(k.wax, { m, k: 0.008 });
  s.add(k.flame, { m: P.flame, k: 0 });
};
const chain = (s: Sculpt, a: V3, n: number, r = 0.035, step = 0.075, m = P.iron) => {
  for (let i = 0; i < n; i++)
    s.add(torus(add(a, [0, -i * step, 0]), r, r * 0.42, rot(90, i & 1 ? 90 : 0, 0)), { m, k: 0.002 });
};
const slab = (w: number, h: number, top: 'round' | 'gable' | 'ogee' | 'flat'): V2[] =>
  top === 'flat'
    ? [
        [-w, -0.3],
        [w, -0.3],
        [w, h],
        [-w, h],
      ]
    : top === 'gable'
      ? [
          [-w, -0.3],
          [w, -0.3],
          [w, h * 0.78],
          [0, h],
          [-w, h * 0.78],
        ]
      : top === 'ogee'
        ? [
            [-w, -0.3],
            [w, -0.3],
            [w, h * 0.72],
            [w * 0.62, h * 0.8],
            [w * 0.4, h * 0.93],
            [0, h],
            [-w * 0.4, h * 0.93],
            [-w * 0.62, h * 0.8],
            [-w, h * 0.72],
          ]
        : [
            [-w, -0.3],
            [w, -0.3],
            [w, h * 0.7],
            [w * 0.86, h * 0.86],
            [w * 0.5, h * 0.97],
            [0, h],
            [-w * 0.5, h * 0.97],
            [-w * 0.86, h * 0.86],
            [-w, h * 0.7],
          ];
const mossy = (s: Sculpt, c: V3, r: V3, soft = 0.08) => s.paint(ellipsoid(c, r), P.moss, soft);

const bellShape = (c: V3, q: number, M = rot()) =>
  cut(
    lathe(
      [
        [0, 0.98 * q],
        [0.2 * q, 0.97 * q],
        [0.34 * q, 0.86 * q],
        [0.41 * q, 0.62 * q],
        [0.47 * q, 0.34 * q],
        [0.6 * q, 0.1 * q],
        [0.71 * q, 0.0],
        [0.7 * q, -0.05 * q],
        [0, -0.05 * q],
      ],
      c,
      M,
    ),
    lathe(
      [
        [0, 0.8 * q],
        [0.24 * q, 0.76 * q],
        [0.33 * q, 0.55 * q],
        [0.4 * q, 0.28 * q],
        [0.6 * q, -0.08 * q],
        [0, -0.08 * q],
      ],
      c,
      M,
    ),
  );
const bell = (s: Sculpt, c: V3, q: number, m = P.bronze, M = rot(), verd = true) => {
  s.add(bellShape(c, q, M), { m, k: 0.006 });
  for (const [y, r] of [
    [0.09, 0.62],
    [0.2, 0.55],
    [0.7, 0.4],
  ])
    s.add(torus(add(c, R.apply3(M, [0, y * q, 0])), r * q, 0.026 * q + 0.006, M), { m: P.gold, k: 0.006 });
  s.add(torus(add(c, R.apply3(M, [0, 1.05 * q, 0])), 0.1 * q, 0.04 * q, rot(90, 0, 0)), { m, k: 0.01 });
  if (verd)
    s.paint(
      rough(ellipsoid(add(c, R.apply3(M, [0.3 * q, 0.4 * q, 0.3 * q])), [0.4 * q, 0.5 * q, 0.4 * q]), 0.25 * q, 3 / q),
      P.verdigris,
      0.04 * q,
    );
  s.add(
    limb(add(c, R.apply3(M, [0, 0.5 * q, 0])), add(c, R.apply3(M, [0.05 * q, -0.1 * q, 0])), 0.035 * q, 0.095 * q),
    { m: P.iron, k: 0.004 },
  );
};

export const MODELS: Record<string, () => Sculpt> = {
  // ---------------------------------------------------------------- the title scene
  /** An upright coffin with the lid off and nobody in it, tall enough to stand in. */
  coffinup: () => {
    const s = mk(0.034, 3000);
    const poly: V2[] = [
      [-0.36, 0],
      [0.36, 0],
      [0.6, 1.42],
      [0.4, 2.3],
      [-0.4, 2.3],
      [-0.6, 1.42],
    ];
    const inn = poly.map(([x, y]) => [x * 0.86, y * 0.94 + 0.06] as V2);
    const M = rot(-9, 0, 0);
    s.add(
      planks(
        cut(extrude(poly, [0, 0, 0], 0.27, M, 0.012), extrude(inn, [0, 0.02, 0.13], 0.27, M, 0.01)),
        x => x,
        0.21,
        0.013,
      ),
      { m: P.wood, k: 0.004 },
    );
    s.paint(extrude(inn, [0, 0.02, 0.13], 0.29, M, 0.01), mat('4a1a20', { rough: 0.95, vary: 0.35, wear: 0.3 }), 0.012);
    const g = (x: number, y: number, z: number): V3 => R.apply3(M, [x, y, z]);
    s.add(R.folds(ellipsoid(g(0, 1.98, -0.12), [0.27, 0.15, 0.09]), 9, 0.012), {
      m: mat('8d7f68', { rough: 1, vary: 0.35, wear: 0.3 }),
      k: 0.02,
    });
    for (const y of [0.42, 1.5])
      s.both(d =>
        s.add(box(g(d * (y < 1 ? 0.4 : 0.585), y, 0.02), [0.035, 0.05, 0.29], 0.01, M), { m: P.iron, k: 0.004 }),
      );
    s.add(rough(box(g(0, 2.34, 0.2), [0.2, 0.06, 0.045], 0.012, M), 0.006, 9), { m: P.bronze, k: 0.004 });
    s.add(rough(ellipsoid([0, -0.03, 0.06], [0.66, 0.13, 0.5]), 0.07, 5), { m: soil, k: 0.05 });
    return s;
  },
  /** Candles before anyone has lit them. Same layout as candles1. */
  candlesout: () => {
    const s = mk(0.018, 1400);
    s.add(rough(ellipsoid([0, 0, 0], [0.24, 0.045, 0.22]), 0.03, 10), { m: P.waxDark, k: 0.02 });
    [
      [0, 0, 0.3, 0.05],
      [0.12, 0.05, 0.19, 0.042],
      [-0.1, 0.07, 0.22, 0.045],
      [0.04, -0.13, 0.15, 0.04],
      [-0.09, -0.08, 0.11, 0.038],
      [0.17, -0.07, 0.08, 0.036],
      [-0.18, -0.01, 0.07, 0.034],
    ].forEach(([x, z, h, r], i) => {
      s.add(R.candle([x, 0, z], h, r).wax, { m: i % 3 ? P.wax : P.waxDark, k: 0.008 });
      s.add(limb([x, h, z], [x + 0.004, h + 0.035, z], 0.006), { m: INK, k: 0.002 });
    });
    return s;
  },
  /** A grave with its lid off and something still alight at the bottom. */
  gravelit: () => {
    const s = mk(0.042, 3600);
    s.add(
      cut(
        rough(
          smooth(
            0.22,
            ellipsoid([1.02, 0, 0.05], [0.72, 0.62, 1.2]),
            ellipsoid([-0.84, 0, 0], [0.4, 0.27, 1.25]),
            ellipsoid([0, 0, -1.34], [0.95, 0.28, 0.42]),
            ellipsoid([0, 0, 1.36], [0.9, 0.17, 0.34]),
          ),
          0.14,
          3.2,
        ),
        box([0, 0, 0], [0.54, 1.2, 1.12], 0.06),
      ),
      { m: soil, k: 0.05 },
    );
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      s.add(rock([Math.cos(a) * 1.1 + 0.15, 0.05, Math.sin(a) * 1.5], [0.12 + (i % 3) * 0.04, 0.09, 0.12], i + 4), {
        m: P.stoneDark,
        k: 0.02,
      });
    }
    s.add(box([0, 0.016, 0], [0.56, 0.02, 1.14], 0.01), { m: goldglow, k: 0 });
    s.add(
      planks(box([-0.42, 0.24, 0.35], [0.045, 0.4, 0.62], 0.01, rot(6, 10, 32)), (_x, _y, z) => z, 0.28, 0.012),
      { m: P.woodDark, k: 0.01 },
    );
    s.add(limb([-0.24, 0.0, -0.95], [-0.36, 1.28, -1.42], 0.036), { m: P.wood, k: 0.004 });
    s.add(limb([0.2, 0.0, -0.95], [0.1, 1.34, -1.42], 0.036), { m: P.wood, k: 0.004 });
    for (let i = 1; i < 4; i++) {
      const q = i * 0.29;
      s.add(limb([-0.24 - q * 0.12, q * 1.28, -0.95 - q * 0.47], [0.2 - q * 0.1, q * 1.3, -0.95 - q * 0.47], 0.026), {
        m: P.woodDark,
        k: 0.004,
      });
    }
    return s;
  },
  /** The stone at the head of it: a sleeping sun, cut by somebody who was sorry. */
  gravesun: () => {
    const s = mk(0.03, 4200);
    const M = rot(-5, 0, 2);
    const g = (x: number, y: number, z: number): V3 => R.apply3(M, [x, y, z]);
    s.add(rough(extrude(slab(0.66, 1.95, 'round'), [0, 0, 0], 0.13, M, 0.03), 0.03, 4, 5), { m: P.stone, k: 0 });
    s.sub(extrude(slab(0.55, 1.83, 'round'), [0, 0, 0.13], 0.03, M, 0.01), { m: P.stone, k: 0.01 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2,
        c = Math.cos(a),
        q = Math.sin(a),
        L = i & 1 ? 0.41 : 0.5;
      s.add(limb(g(c * 0.27, 1.26 + q * 0.27, 0.11), g(c * L, 1.26 + q * L, 0.1), 0.045, 0.014), {
        m: P.stoneWarm,
        k: 0.01,
      });
    }
    s.add(ellipsoid(g(0, 1.26, 0.1), [0.27, 0.27, 0.085], M), { m: P.stoneWarm, k: 0.012 });
    s.both(d => {
      s.sub(
        tube([g(d * 0.18, 1.32, 0.17), g(d * 0.11, 1.285, 0.195), g(d * 0.045, 1.315, 0.195)], [0.014, 0.019, 0.013]),
        { m: carved, k: 0.006 },
      );
      s.add(tube([g(d * 0.2, 1.39, 0.15), g(d * 0.11, 1.41, 0.185), g(d * 0.03, 1.375, 0.19)], [0.013, 0.02, 0.014]), {
        m: P.stoneWarm,
        k: 0.012,
      });
    });
    s.add(tube([g(0, 1.35, 0.18), g(0, 1.25, 0.215), g(0, 1.215, 0.2)], [0.018, 0.026, 0.03]), {
      m: P.stoneWarm,
      k: 0.014,
    });
    s.sub(tube([g(-0.075, 1.12, 0.175), g(0, 1.105, 0.19), g(0.075, 1.12, 0.175)], [0.008, 0.015, 0.008]), {
      m: carved,
      k: 0.006,
    });
    for (let i = 0; i < 3; i++)
      s.sub(limb(g(-0.36 + i * 0.05, 0.58 - i * 0.13, 0.115), g(0.36 - i * 0.07, 0.58 - i * 0.13, 0.115), 0.019), {
        m: carved,
        k: 0.005,
      });
    s.add(masonry(box([0, 0.05, 0.02], [0.92, 0.13, 0.36], 0.02), sides([0, 0, 0], 1, 1), 0.46, 0.2, 0.014), {
      m: P.stoneDark,
      k: 0.005,
    });
    s.add(rough(ellipsoid([0, -0.04, 0.1], [1.25, 0.12, 0.75]), 0.08, 5), { m: soil, k: 0.05 });
    mossy(s, [-0.45, 0.35, 0.1], [0.4, 0.5, 0.3], 0.12);
    mossy(s, [0.2, 1.95, 0], [0.5, 0.12, 0.3], 0.1);
    return s;
  },
  // ---------------------------------------------------------------- the dead and their furniture
  grave1: () => {
    const s = mk(0.026, 1500);
    const M = rot(-5, 3, 3);
    s.add(rough(extrude(slab(0.34, 1.02, 'round'), [0, 0, 0], 0.085, M, 0.02), 0.03, 5, 3), { m: P.stone, k: 0 });
    const g = (x: number, y: number, z: number): V3 => R.apply3(M, [x, y, z]);
    s.add(ellipsoid(g(0, 0.77, 0.075), [0.085, 0.095, 0.045]), { m: P.stone, k: 0.02 });
    s.both(d => {
      s.add(tube([g(d * 0.08, 0.76, 0.08), g(d * 0.19, 0.83, 0.08), g(d * 0.27, 0.72, 0.08)], [0.03, 0.035, 0.017]), {
        m: P.stone,
        k: 0.015,
      });
      s.sub(sphere(g(d * 0.03, 0.785, 0.125), 0.022), { m: carved, k: 0.006 });
    });
    for (let i = 0; i < 4; i++)
      s.sub(
        limb(
          g(-0.21 + (i % 2) * 0.03, 0.55 - i * 0.095, 0.092),
          g(0.2 - (i % 3) * 0.05, 0.55 - i * 0.095, 0.092),
          0.0165,
        ),
        { m: carved, k: 0.004 },
      );
    s.add(rough(ellipsoid([0, -0.02, 0.05], [0.5, 0.12, 0.3]), 0.05, 6), { m: soil, k: 0.05 });
    mossy(s, [0.2, 0.15, 0.05], [0.3, 0.25, 0.2]);
    return s;
  },
  grave2: () => {
    const s = mk(0.026, 1500);
    const M = rot(3, -4, -4);
    const g = (x: number, y: number, z: number): V3 => R.apply3(M, [x, y, z]);
    s.add(
      rough(
        union(
          extrude(
            [
              [-0.13, -0.2],
              [0.13, -0.2],
              [0.095, 1.28],
              [-0.095, 1.28],
            ],
            [0, 0, 0],
            0.075,
            M,
            0.015,
          ),
          box(g(0, 0.94, 0), [0.37, 0.09, 0.07], 0.015, M),
        ),
        0.02,
        6,
      ),
      { m: P.stone, k: 0 },
    );
    s.add(torus(g(0, 0.94, 0), 0.235, 0.05, rot(93, -4, -4)), { m: P.stone, k: 0.02 });
    s.add(sphere(g(0, 0.94, 0.07), 0.052), { m: P.stone, k: 0.012 });
    for (let i = 0; i < 3; i++)
      s.sub(torus(g(0, 0.2 + i * 0.2, 0.085), 0.062, 0.0165, rot(90, 0, 0)), { m: carved, k: 0.004 });
    s.add(rough(box([0, 0.06, 0], [0.3, 0.13, 0.2], 0.03, M), 0.03, 6), { m: P.stoneDark, k: 0.02 });
    mossy(s, [-0.2, 0.2, 0.05], [0.28, 0.2, 0.2]);
    return s;
  },
  grave3: () => {
    const s = mk(0.026, 1200);
    const M = rot(-17, 5, 9);
    s.add(
      cut(
        rough(extrude(slab(0.32, 0.9, 'ogee'), [0, 0, 0], 0.08, M, 0.02), 0.035, 5, 8),
        rough(box([0.32, 0.86, -0.1], [0.24, 0.24, 0.4], 0.01, rot(0, 0, 32)), 0.05, 5),
      ),
      { m: P.stoneDark, k: 0 },
    );
    s.add(rough(box([0.44, 0.05, 0.36], [0.17, 0.065, 0.14], 0.02, rot(8, 30, 5)), 0.03, 6), {
      m: P.stoneDark,
      k: 0.01,
    });
    const g = (x: number, y: number, z: number): V3 => R.apply3(M, [x, y, z]);
    s.sub(limb(g(-0.05, 0.3, 0.09), g(-0.05, 0.62, 0.09), 0.025), { m: carved, k: 0.005 });
    s.sub(limb(g(-0.15, 0.52, 0.09), g(0.05, 0.52, 0.09), 0.025), { m: carved, k: 0.005 });
    s.add(rough(ellipsoid([0, -0.02, 0], [0.48, 0.12, 0.34]), 0.05, 6), { m: soil, k: 0.05 });
    mossy(s, [-0.1, 0.75, -0.2], [0.35, 0.2, 0.25]);
    return s;
  },
  grave4: () => {
    const s = mk(0.03, 1700);
    s.add(masonry(box([0, 0.16, 0], [0.34, 0.2, 0.34], 0.02), sides([0, 0, 0], 1, 1), 0.36, 0.2, 0.012), {
      m: P.stoneDark,
      k: 0.005,
    });
    s.add(
      rough(
        extrude(
          [
            [-0.19, 0.3],
            [0.19, 0.3],
            [0.13, 1.25],
            [-0.13, 1.25],
          ],
          [0, 0, 0],
          0.17,
          rot(0, 0, 1),
          0.02,
        ),
        0.02,
        5,
      ),
      { m: P.stone, k: 0.01 },
    );
    s.add(box([0, 1.28, 0], [0.18, 0.045, 0.18], 0.015), { m: P.stone, k: 0.008 });
    s.add(
      lathe([
        [0, 1.32],
        [0.07, 1.32],
        [0.05, 1.38],
        [0.135, 1.5],
        [0.15, 1.6],
        [0.09, 1.7],
        [0, 1.72],
      ]),
      { m: P.stoneWarm, k: 0.008 },
    );
    s.add(R.folds(ellipsoid([0.05, 1.64, 0.02], [0.16, 0.12, 0.15]), 7, 0.016), { m: P.stoneWarm, k: 0.015 });
    s.add(
      tube(
        [
          [0.13, 1.6, 0.08],
          [0.18, 1.35, 0.14],
          [0.16, 1.1, 0.17],
        ],
        [0.05, 0.045, 0.025],
      ),
      { m: P.stoneWarm, k: 0.02 },
    );
    for (let i = 0; i < 4; i++)
      s.sub(limb([-0.09, 1.0 - i * 0.12, 0.175], [0.09, 1.0 - i * 0.12, 0.175], 0.0165), { m: carved, k: 0.004 });
    mossy(s, [0.2, 0.25, 0.2], [0.35, 0.2, 0.3]);
    return s;
  },
  cross1: () => {
    const s = mk(0.026, 900);
    s.add(
      planks(beam([0.02, -0.2, 0], [0.09, 1.18, -0.05], 0.05, 0.035), x => x, 0.4, 0.008),
      { m: P.wood, k: 0.004 },
    );
    s.add(
      planks(beam([-0.26, 0.77, -0.02], [0.38, 0.88, -0.02], 0.045, 0.034), (_x, y) => y, 0.4, 0.008),
      { m: P.woodDark, k: 0.004 },
    );
    for (let i = -1; i <= 1; i++)
      s.add(torus([0.065, 0.83, -0.03], 0.072 + i * 0.006, 0.016, rot(70 + i * 16, 0, 40 + i * 20)), {
        m: rope,
        k: 0.003,
      });
    s.add(rough(ellipsoid([0, -0.02, 0.1], [0.34, 0.14, 0.45]), 0.05, 6), { m: soil, k: 0.04 });
    s.add(torus([0.3, 0.83, 0.03], 0.075, 0.0165, rot(100, 0, 0)), { m: P.linenDirty, k: 0.004 });
    return s;
  },
  digmound: () => {
    const s = mk(0.045, 1300);
    s.add(rough(ellipsoid([0, -0.05, 0], [0.62, 0.42, 1.12]), 0.12, 3.4), { m: soil, k: 0.05 });
    for (let i = 0; i < 6; i++)
      s.add(rock([Math.cos(i * 1.9) * 0.55, 0.06, Math.sin(i * 1.9) * 0.95], [0.12, 0.09, 0.11], i), {
        m: P.stoneDark,
        k: 0.02,
      });
    s.add(
      tube(
        [
          [-0.1, 0.32, 0.5],
          [0.05, 0.42, 0.55],
          [0.18, 0.34, 0.6],
        ],
        [0.036, 0.034, 0.03],
      ),
      { m: P.linenDirty, k: 0.02 },
    );
    return s;
  },
  digmoundo: () => {
    const s = mk(0.045, 1900);
    s.add(
      cut(
        rough(
          smooth(
            0.2,
            ellipsoid([0.78, 0, 0.1], [0.55, 0.45, 1.0]),
            ellipsoid([-0.62, 0, 0], [0.32, 0.22, 1.05]),
            ellipsoid([0, 0, -1.05], [0.7, 0.2, 0.35]),
            ellipsoid([0, 0, 1.1], [0.7, 0.18, 0.3]),
          ),
          0.13,
          3.4,
        ),
        box([0, 0, 0], [0.42, 1, 0.92], 0.05),
      ),
      { m: soil, k: 0.05 },
    );
    s.add(box([0, 0.012, 0], [0.45, 0.02, 0.95], 0.01), { m: INK, k: 0 });
    s.add(
      planks(box([-0.3, 0.2, 0.2], [0.05, 0.3, 0.8], 0.01, rot(0, 8, 24)), (_x, _y, z) => z, 0.3, 0.012),
      { m: P.woodDark, k: 0.01 },
    );
    return s;
  },
  coffin1: () => {
    const s = mk(0.032, 1900);
    const poly: V2[] = [
      [-0.24, -0.95],
      [0.24, -0.95],
      [0.4, 0.4],
      [0.25, 0.98],
      [-0.25, 0.98],
      [-0.4, 0.4],
    ];
    const inn: V2[] = poly.map(([x, y]) => [x * 0.84, y * 0.93]);
    s.add(
      planks(
        cut(
          extrude(poly, [0, 0.2, 0], 0.22, rot(90, 0, 0), 0.01),
          extrude(inn, [0, 0.3, 0], 0.24, rot(90, 0, 0), 0.01),
        ),
        x => x,
        0.22,
        0.01,
      ),
      { m: P.wood, k: 0.003 },
    );
    s.paint(extrude(inn, [0, 0.12, 0], 0.09, rot(90, 0, 0)), INK, 0.03);
    s.add(
      planks(
        extrude(
          poly.map(([x, y]) => [x * 1.05, y * 1.03] as V2),
          [0.36, 0.42, 0.1],
          0.035,
          rot(78, 9, 16),
          0.01,
        ),
        x => x,
        0.22,
        0.01,
      ),
      { m: P.woodDark, k: 0.003 },
    );
    skullAt(s, [0.02, 0.24, -0.62], 1.2, 0.3, P.boneOld, -1.1);
    s.add(longbone([-0.1, 0.17, -0.1], [-0.13, 0.17, 0.5], 0.035), { m: P.boneOld, k: 0.01 });
    s.add(longbone([0.1, 0.17, 0.0], [0.05, 0.17, 0.6], 0.035), { m: P.boneOld, k: 0.01 });
    for (let i = 0; i < 4; i++)
      s.add(
        tube(
          [
            [-0.15, 0.16, -0.42 + i * 0.1],
            [0, 0.3, -0.42 + i * 0.1],
            [0.15, 0.16, -0.42 + i * 0.1],
          ],
          [0.02, 0.022, 0.02],
        ),
        { m: P.boneOld, k: 0.008 },
      );
    return s;
  },
  fence1: () => {
    const s = mk(0.03, 1500);
    s.add(limb([-1.05, 0.3, 0], [1.05, 0.3, 0], 0.024), { m: P.iron, k: 0.004 });
    s.add(limb([-1.05, 1.0, 0], [1.05, 0.98, 0.02], 0.024), { m: P.iron, k: 0.004 });
    for (let i = 0; i < 9; i++) {
      const x = -0.96 + i * 0.24,
        b = i === 5 ? 0.12 : 0;
      s.add(limb([x, -0.1, 0], [x + b, 1.18, b * 1.2], 0.02), { m: P.iron, k: 0.004 });
      s.add(cone([x + b, 1.16, b * 1.2], [x + b * 1.1, 1.35, b * 1.3], 0.042, 0.01, 0.004), { m: P.iron, k: 0.004 });
    }
    s.both(d => {
      s.add(limb([d * 1.08, -0.1, 0], [d * 1.08, 1.32, 0], 0.045), { m: P.iron, k: 0.006 });
      s.add(sphere([d * 1.08, 1.38, 0], 0.075), { m: P.iron, k: 0.006 });
    });
    return s;
  },
  posts1: () => {
    const s = mk(0.03, 800);
    [
      [0, 0, 1.25, 0.05],
      [0.3, 0.12, 0.85, -0.08],
      [-0.18, 0.28, 0.6, 0.1],
    ].forEach(([x, z, h, l]) =>
      s.add(rough(cone([x, -0.1, z], [x + l, h, z + l * 0.5], 0.085, 0.072, 0.012), 0.025, 7), {
        m: P.woodDark,
        k: 0.01,
      }),
    );
    for (let i = 0; i < 3; i++)
      s.add(torus([0.02, 0.8 + i * 0.045, 0], 0.098, 0.024, rot(6, 0, 8 * (i - 1))), { m: rope, k: 0.004 });
    s.add(
      tube(
        [
          [0.05, 0.84, 0.09],
          [0.18, 0.5, 0.2],
          [0.3, 0.62, 0.12],
        ],
        [0.022, 0.022, 0.022],
      ),
      { m: rope, k: 0.004 },
    );
    mossy(s, [0.05, 0.1, 0.1], [0.4, 0.25, 0.4]);
    return s;
  },
  mausoleum1: () => {
    const s = mk(0.062, 6200);
    const st = P.stoneDark;
    s.add(
      masonry(box([0, 1.2, -0.1], [1.75, 1.3, 1.6], 0.03), sides([0, 0, -0.1], 1.75, 1.6), 0.72, 0.4, 0.035, {
        gap: 0.07,
      }),
      { m: st, k: 0.01 },
    );
    s.add(box([0, 0.08, 0], [2.05, 0.14, 1.95], 0.03), { m: P.stone, k: 0.01 });
    s.add(box([0, 0.2, 1.75], [0.95, 0.12, 0.4], 0.03), { m: P.stone, k: 0.01 });
    s.add(box([0, 2.55, -0.05], [1.95, 0.11, 1.85], 0.03), { m: P.stone, k: 0.01 });
    s.add(
      shingles(
        extrude(
          [
            [-2.0, 2.62],
            [2.0, 2.62],
            [0, 3.65],
          ],
          [0, 0, -0.05],
          1.8,
          undefined,
          0.03,
        ),
        (x, y, z) => [z, Math.abs(x) * 1.1 + (3.6 - y) * 0],
        0.42,
        0.36,
        0.035,
      ),
      { m: slate, k: 0.01 },
    );
    s.sub(union(box([0, 1.05, 1.6], [0.55, 0.95, 0.42], 0.03), sphere([0, 1.95, 1.6], 0.55)), { m: INK, k: 0.02 });
    for (let i = 0; i < 6; i++)
      s.add(limb([-0.42 + i * 0.168, 0.2, 1.35], [-0.42 + i * 0.168, 2.2, 1.35], 0.032), { m: P.iron, k: 0.003 });
    s.add(limb([-0.5, 1.2, 1.35], [0.5, 1.2, 1.35], 0.035), { m: P.iron, k: 0.003 });
    s.both(d => {
      s.add(cone([d * 0.82, 0.28, 1.72], [d * 0.82, 2.4, 1.72], 0.17, 0.14, 0.02), { m: P.stone, k: 0.02 });
      s.add(box([d * 0.82, 2.4, 1.72], [0.22, 0.08, 0.22], 0.02), { m: P.stone, k: 0.02 });
      s.add(box([d * 0.82, 0.32, 1.72], [0.22, 0.08, 0.22], 0.02), { m: P.stone, k: 0.02 });
    });
    s.add(
      extrude(
        [
          [-1.1, 2.45],
          [1.1, 2.45],
          [0, 3.05],
        ],
        [0, 0, 1.78],
        0.14,
        undefined,
        0.03,
      ),
      { m: P.stone, k: 0.02 },
    );
    skullAt(s, [0, 2.68, 1.98], 2.0, 0, P.stoneWarm);
    s.both(d => {
      s.add(
        tube(
          [
            [d * 0.16, 2.62, 1.92],
            [d * 0.45, 2.78, 1.92],
            [d * 0.75, 2.58, 1.92],
          ],
          [0.06, 0.08, 0.036],
        ),
        { m: P.stoneWarm, k: 0.03 },
      );
      s.add(rough(cone([d * 1.6, 2.6, 1.55], [d * 1.6, 3.2, 1.55], 0.13, 0.05, 0.02), 0.02, 6), {
        m: P.stone,
        k: 0.02,
      });
    });
    s.paint(rough(ellipsoid([-1.2, 2.9, 0.8], [1.2, 0.8, 1.6]), 0.5, 1.6), P.moss, 0.18);
    mossy(s, [1.4, 0.2, 1.3], [1.0, 0.5, 1.0], 0.25);
    return s;
  },
  angel1: () => {
    const s = mk(0.03, 4200);
    const m = P.stone;
    s.add(masonry(box([0, 0.22, 0], [0.42, 0.28, 0.42], 0.02), sides([0, 0, 0], 1, 1), 0.42, 0.28, 0.014), {
      m: P.stoneDark,
      k: 0.005,
    });
    s.add(box([0, 0.52, 0], [0.36, 0.05, 0.36], 0.015), { m: P.stoneDark, k: 0.005 });
    s.add(R.folds(cone([0, 0.55, 0], [0, 1.45, 0], 0.3, 0.15, 0.03), 11, 0.026), { m, k: 0.03 });
    s.add(ellipsoid([0, 1.52, 0.02], [0.18, 0.21, 0.14]), { m, k: 0.06 });
    s.add(ellipsoid([0, 1.83, 0.11], [0.095, 0.115, 0.105]), { m, k: 0.03 });
    s.add(limb([0, 1.65, 0.03], [0, 1.78, 0.08], 0.06), { m, k: 0.03 });
    s.add(R.folds(ellipsoid([0, 1.88, 0.06], [0.125, 0.12, 0.125]), 9, 0.012), { m, k: 0.02 });
    s.both(d => {
      s.add(limb([d * 0.17, 1.62, 0.02], [d * 0.22, 1.42, 0.17], 0.062, 0.052), { m, k: 0.04 });
      s.add(limb([d * 0.22, 1.42, 0.17], [d * 0.04, 1.77, 0.22], 0.05, 0.036), { m, k: 0.02 });
      s.add(ellipsoid([d * 0.036, 1.82, 0.215], [0.04, 0.07, 0.026]), { m, k: 0.012 });
      const a: V3 = [d * 0.08, 1.62, -0.1],
        b: V3 = [d * 0.42, 1.98, -0.22];
      s.add(tube([a, [d * 0.26, 1.92, -0.2], b, [d * 0.55, 1.62, -0.24]], [0.06, 0.058, 0.05, 0.036]), { m, k: 0.03 });
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const p: V3 = [d * (0.14 + t * 0.42), 1.86 + Math.sin(t * 2.6) * 0.12 - t * 0.16, -0.18 - t * 0.06];
        s.add(
          ellipsoid(
            add(p, [d * 0.03, -0.27 - (1 - Math.abs(t - 0.5)) * 0.14, -0.02]),
            [0.055, 0.31 + (1 - Math.abs(t - 0.4)) * 0.12, 0.028],
            rot(0, 0, d * (6 + t * 12)),
          ),
          { m, k: 0.012 },
        );
      }
    });
    mossy(s, [0.1, 0.55, 0.1], [0.5, 0.16, 0.5]);
    s.paint(rough(ellipsoid([0.35, 1.7, -0.2], [0.4, 0.4, 0.3]), 0.2, 4), P.moss, 0.06);
    return s;
  },
  gallows1: () => {
    const s = mk(0.045, 3000);
    const w = P.woodDark;
    s.add(
      planks(beam([0, -0.2, 0], [0.04, 3.7, 0], 0.11), x => x, 0.12, 0.012),
      { m: w, k: 0.01 },
    );
    s.add(
      planks(beam([-0.35, 3.45, 0], [1.75, 3.6, 0], 0.09), (_x, y) => y, 0.12, 0.012),
      { m: w, k: 0.01 },
    );
    s.add(beam([0.05, 2.7, 0], [0.85, 3.5, 0], 0.062), { m: w, k: 0.01 });
    s.add(beam([-0.85, -0.05, 0], [0, 0.9, 0], 0.062), { m: w, k: 0.01 });
    s.add(beam([0, -0.05, -0.8], [0, 0.9, 0], 0.062), { m: w, k: 0.01 });
    s.add(limb([1.55, 3.55, 0], [1.55, 2.86, 0], 0.036), { m: P.iron, k: 0.004 });
    const c: V3 = [1.55, 2.05, 0];
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      const x = Math.cos(a),
        z = Math.sin(a);
      s.add(
        tube(
          [
            add(c, [0, 0.8, 0]),
            add(c, [x * 0.27, 0.55, z * 0.27]),
            add(c, [x * 0.33, 0, z * 0.33]),
            add(c, [x * 0.2, -0.68, z * 0.2]),
            add(c, [0, -0.78, 0]),
          ],
          [0.032, 0.032, 0.032, 0.032, 0.03],
          4,
        ),
        { m: P.iron, k: 0.004 },
      );
    }
    for (const [y, r] of [
      [0.42, 0.3],
      [-0.05, 0.33],
      [-0.5, 0.26],
    ])
      s.add(torus(add(c, [0, y, 0]), r, 0.03), { m: P.iron, k: 0.004 });
    skullAt(s, add(c, [0.05, 0.38, 0.06]), 1.6, 0.8, P.bone, 0.5);
    s.add(limb(add(c, [0, 0.24, 0]), add(c, [0.02, -0.16, 0]), 0.036), { m: P.boneOld, k: 0.02 });
    for (let i = 0; i < 3; i++)
      s.add(torus(add(c, [0, 0.14 - i * 0.09, 0.02]), 0.11 - i * 0.012, 0.024), { m: P.boneOld, k: 0.01 });
    s.both(d => {
      s.add(limb(add(c, [d * 0.05, -0.2, 0]), add(c, [d * 0.09, -0.62, 0.12]), 0.033), { m: P.boneOld, k: 0.01 });
      s.add(limb(add(c, [d * 0.12, 0.17, 0]), add(c, [d * 0.24, -0.2, 0.18]), 0.03), { m: P.boneOld, k: 0.01 });
    });
    s.add(rough(ellipsoid([0, -0.05, 0], [0.7, 0.18, 0.7]), 0.08, 4), { m: soil, k: 0.05 });
    return s;
  },
  standing1: () => {
    const s = mk(0.045, 1900);
    s.add(rock([0, 0.85, 0], [0.42, 1.35, 0.3], 44, { strata: 0.02, freq: 1.3 }), { m: P.stoneDark, k: 0 });
    s.sub(
      tube(
        Array.from({ length: 11 }, (_, i) => {
          const a = i * 0.85,
            r = 0.03 + i * 0.019;
          return [Math.cos(a) * r, 1.32 + Math.sin(a) * r, 0.3] as V3;
        }),
        [0.03],
        3,
      ),
      { m: mat('57c8c0', { rough: 0.6, glow: 0.55, vary: 0.2, wear: 0 }), k: 0.012 },
    );
    mossy(s, [0, 0.1, 0], [0.7, 0.35, 0.7], 0.15);
    return s;
  },
  standing2: () => {
    const s = mk(0.045, 1900);
    s.add(rock([0.04, 0.7, 0], [0.5, 1.15, 0.27], 61, { strata: 0.02, freq: 1.3 }), { m: P.stoneDark, k: 0 });
    for (let i = 0; i < 4; i++)
      s.sub(limb([-0.2 + i * 0.13, 0.75 + (i % 2) * 0.12, 0.3], [-0.12 + i * 0.12, 1.3 - (i % 3) * 0.1, 0.27], 0.028), {
        m: mat('57c8c0', { rough: 0.6, glow: 0.45, vary: 0.2, wear: 0 }),
        k: 0.01,
      });
    mossy(s, [0.2, 1.6, -0.1], [0.45, 0.25, 0.4], 0.12);
    return s;
  },
  wallruin1: () => {
    const s = mk(0.05, 2100);
    s.add(
      cut(
        masonry(box([0, 0.95, 0], [1.32, 1.2, 0.24], 0.03), XY, 0.62, 0.34, 0.032, { gap: 0.06, seed: 2 }),
        rough(ellipsoid([1.0, 2.35, 0], [1.15, 0.95, 1]), 0.35, 2.3),
      ),
      { m: P.stoneWarm, k: 0.01 },
    );
    s.add(rock([0.9, 0.1, 0.45], [0.25, 0.2, 0.2], 3), { m: P.stoneWarm, k: 0.02 });
    mossy(s, [-0.4, 2.1, 0], [1, 0.25, 0.5], 0.12);
    mossy(s, [0.4, 0.1, 0.2], [1, 0.3, 0.4], 0.15);
    return s;
  },
  wallruin2: () => {
    const s = mk(0.05, 2300);
    s.add(
      cut(
        masonry(box([0, 1.2, 0], [1.32, 1.5, 0.24], 0.03), XY, 0.62, 0.34, 0.032, { gap: 0.06, seed: 5 }),
        rough(ellipsoid([-1.1, 3.0, 0], [1.2, 1.2, 1]), 0.3, 2.3),
        union(
          box([0.25, 1.15, 0], [0.36, 0.55, 1], 0.02),
          extrude(
            [
              [-0.36, 0],
              [0.36, 0],
              [0.24, 0.36],
              [0, 0.56],
            ].concat([[-0.24, 0.36]]) as V2[],
            [0.25, 1.68, 0],
            1,
            undefined,
            0.01,
          ),
        ),
      ),
      { m: P.stoneWarm, k: 0.01 },
    );
    s.add(limb([0.25, 0.6, 0], [0.25, 2.1, 0], 0.045), { m: P.stone, k: 0.02 });
    s.add(rock([-0.7, 0.1, 0.4], [0.28, 0.2, 0.24], 7), { m: P.stoneWarm, k: 0.02 });
    mossy(s, [0.4, 0.1, 0.2], [1.2, 0.3, 0.4], 0.15);
    return s;
  },
  wallruin3: () => {
    const s = mk(0.05, 1700);
    s.add(
      cut(
        masonry(box([0, 0.45, 0], [1.32, 0.75, 0.24], 0.03), XY, 0.62, 0.34, 0.032, { gap: 0.06, seed: 9 }),
        rough(ellipsoid([-0.1, 1.25, 0], [1.2, 0.6, 1]), 0.4, 2.6),
      ),
      { m: P.stoneWarm, k: 0.01 },
    );
    for (let i = 0; i < 4; i++)
      s.add(
        rough(
          box([-0.7 + i * 0.45, 0.1, 0.42 + (i % 2) * 0.15], [0.2, 0.12, 0.14], 0.03, rot(i * 9, i * 40, 8)),
          0.03,
          5,
        ),
        { m: P.stoneWarm, k: 0.01 },
      );
    mossy(s, [0, 0.1, 0.2], [1.2, 0.3, 0.5], 0.15);
    return s;
  },
  // ---------------------------------------------------------------- light, of which there is not enough
  torch1: () => {
    const s = mk(0.026, 1100);
    s.add(rough(limb([0, -0.1, 0], [0.03, 1.5, 0.02], 0.052, 0.042), 0.02, 8), { m: P.woodDark, k: 0.004 });
    for (const y of [0.5, 1.28]) s.add(torus([0.02, y, 0.01], 0.056, 0.02), { m: P.iron, k: 0.004 });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047;
      s.add(
        tube(
          [
            [0.03 + Math.cos(a) * 0.05, 1.38, 0.02 + Math.sin(a) * 0.05],
            [0.03 + Math.cos(a) * 0.15, 1.52, 0.02 + Math.sin(a) * 0.15],
            [0.03 + Math.cos(a) * 0.17, 1.72, 0.02 + Math.sin(a) * 0.17],
          ],
          [0.02, 0.02, 0.018],
        ),
        { m: P.iron, k: 0.004 },
      );
    }
    s.add(torus([0.03, 1.6, 0.02], 0.16, 0.019), { m: P.iron, k: 0.004 });
    s.add(rough(ellipsoid([0.03, 1.56, 0.02], [0.12, 0.1, 0.12]), 0.05, 12), { m: P.ember, k: 0.01 });
    s.meta.fire = [[0.03, 1.6, 0.02, 0.36]];
    s.add(rock([0.12, 0.05, 0.05], [0.14, 0.1, 0.12], 4), { m: P.stoneDark, k: 0.02 });
    s.add(rock([-0.12, 0.04, -0.03], [0.13, 0.09, 0.12], 6), { m: P.stoneDark, k: 0.02 });
    return s;
  },
  lantern1: () => {
    const s = mk(0.024, 1300);
    s.add(
      tube(
        [
          [-0.02, -0.1, 0],
          [0.0, 1.0, 0],
          [0.02, 1.8, 0],
          [0.16, 2.0, 0],
          [0.32, 1.9, 0],
        ],
        [0.038, 0.034, 0.03, 0.026, 0.022],
        6,
      ),
      { m: P.iron, k: 0.006 },
    );
    chain(s, [0.33, 1.86, 0], 3, 0.028, 0.055);
    const c: V3 = [0.33, 1.52, 0];
    s.add(ellipsoid(c, [0.07, 0.1, 0.07]), { m: glassW, k: 0 });
    for (const [x, z] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ])
      s.add(limb(add(c, [x * 0.075, -0.13, z * 0.075]), add(c, [x * 0.075, 0.12, z * 0.075]), 0.0145), {
        m: P.iron,
        k: 0.003,
      });
    s.add(box(add(c, [0, -0.14, 0]), [0.11, 0.018, 0.11], 0.006), { m: P.iron, k: 0.003 });
    s.add(cone(add(c, [0, 0.12, 0]), add(c, [0, 0.21, 0]), 0.125, 0.03, 0.006), { m: P.iron, k: 0.003 });
    s.add(rock([0, 0.04, 0], [0.17, 0.1, 0.15], 2), { m: P.stoneDark, k: 0.02 });
    s.meta.fire = [[0.33, 1.5, 0, 0.12]];
    return s;
  },
  brazier1: () => {
    const s = mk(0.03, 1500);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.5;
      s.add(
        tube(
          [
            [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3],
            [Math.cos(a) * 0.12, 0.42, Math.sin(a) * 0.12],
            [Math.cos(a) * 0.24, 0.85, Math.sin(a) * 0.24],
          ],
          [0.036, 0.034, 0.038],
        ),
        { m: P.gold, k: 0.01 },
      );
      s.add(sphere([Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3], 0.055), { m: P.gold, k: 0.01 });
    }
    s.add(torus([0, 0.45, 0], 0.13, 0.026), { m: P.bronze, k: 0.006 });
    s.add(
      cut(
        ellipsoid([0, 0.98, 0], [0.4, 0.26, 0.4]),
        box([0, 1.25, 0], [1, 0.25, 1]),
        ellipsoid([0, 1.02, 0], [0.34, 0.2, 0.34]),
      ),
      { m: P.gold, k: 0.006 },
    );
    s.add(torus([0, 1.0, 0], 0.4, 0.028), { m: P.bronze, k: 0.006 });
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      s.add(sphere([Math.cos(a) * 0.38, 0.9, Math.sin(a) * 0.38], 0.04), { m: P.gold, k: 0.006 });
    }
    s.add(rough(ellipsoid([0, 0.94, 0], [0.3, 0.09, 0.3]), 0.09, 9), { m: P.ember, k: 0.01 });
    s.meta.fire = [[0, 0.98, 0, 0.44]];
    return s;
  },
  lamppost1: () => {
    const s = mk(0.034, 1700);
    s.add(masonry(box([0, 0.1, 0], [0.24, 0.2, 0.24], 0.03), sides([0, 0, 0], 1, 1), 0.24, 0.2, 0.012), {
      m: P.stoneDark,
      k: 0.01,
    });
    s.add(cone([0, 0.25, 0], [0, 2.35, 0], 0.07, 0.045, 0.01), { m: P.iron, k: 0.02 });
    for (const y of [0.35, 0.95, 2.2]) s.add(torus([0, y, 0], 0.075, 0.026), { m: P.iron, k: 0.012 });
    s.both(d =>
      s.add(
        tube(
          [
            [0, 2.05, 0],
            [d * 0.2, 2.12, 0],
            [d * 0.24, 2.32, 0],
          ],
          [0.028, 0.026, 0.024],
        ),
        { m: P.iron, k: 0.01 },
      ),
    );
    const c: V3 = [0, 2.64, 0];
    s.add(ellipsoid(c, [0.13, 0.18, 0.13]), { m: glassW, k: 0 });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047;
      s.add(
        tube(
          [
            add(c, [Math.cos(a) * 0.11, -0.25, Math.sin(a) * 0.11]),
            add(c, [Math.cos(a) * 0.19, 0.02, Math.sin(a) * 0.19]),
            add(c, [Math.cos(a) * 0.14, 0.24, Math.sin(a) * 0.14]),
          ],
          [0.0205, 0.0205, 0.0205],
        ),
        { m: P.iron, k: 0.003 },
      );
    }
    s.add(cone(add(c, [0, -0.3, 0]), add(c, [0, -0.22, 0]), 0.09, 0.15, 0.01), { m: P.iron, k: 0.004 });
    s.add(cone(add(c, [0, 0.23, 0]), add(c, [0, 0.42, 0]), 0.23, 0.05, 0.01), { m: P.iron, k: 0.004 });
    s.add(sphere(add(c, [0, 0.47, 0]), 0.045), { m: P.bronze, k: 0.004 });
    s.meta.fire = [[0, 2.58, 0, 0.2]];
    return s;
  },
  candles1: () => {
    const s = mk(0.018, 1700);
    s.add(rough(ellipsoid([0, 0, 0], [0.24, 0.045, 0.22]), 0.03, 10), { m: P.waxDark, k: 0.02 });
    [
      [0, 0, 0.3, 0.05],
      [0.12, 0.05, 0.19, 0.042],
      [-0.1, 0.07, 0.22, 0.045],
      [0.04, -0.13, 0.15, 0.04],
      [-0.09, -0.08, 0.11, 0.038],
      [0.17, -0.07, 0.08, 0.036],
      [-0.18, -0.01, 0.07, 0.034],
    ].forEach(([x, z, h, r], i) => cand(s, [x, 0, z], h, r, i % 3 ? P.wax : P.waxDark));
    return s;
  },
  candelabrum1: () => {
    const s = mk(0.028, 2400);
    s.add(cone([0, 0, 0], [0, 0.1, 0], 0.27, 0.2, 0.02), { m: P.iron, k: 0.02 });
    s.add(limb([0, 0.05, 0], [0, 1.6, 0], 0.036), { m: P.iron, k: 0.03 });
    s.add(sphere([0, 0.8, 0], 0.065), { m: P.bronze, k: 0.01 });
    s.both(d => {
      s.add(beam([0, 1.95, 0], [d * 0.66, 1.05, 0], 0.036, 0.03), { m: P.iron, k: 0.01 });
    });
    s.add(beam([-0.66, 1.06, 0], [0.66, 1.06, 0], 0.03, 0.026), { m: P.iron, k: 0.01 });
    for (let i = -3; i <= 3; i++) {
      const y = 1.97 - Math.abs(i) * 0.27;
      s.add(cone([i * 0.2, y, 0], [i * 0.2, y + 0.03, 0], 0.045, 0.06, 0.006), { m: P.bronze, k: 0.006 });
      cand(s, [i * 0.2, y + 0.03, 0], 0.17, 0.034);
    }
    return s;
  },
  bonfire1: () => {
    const s = mk(0.036, 1800);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      s.add(rock([Math.cos(a) * 0.6, 0.08, Math.sin(a) * 0.6], [0.18, 0.14, 0.16], i), { m: P.stoneDark, k: 0.01 });
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      s.add(
        rough(
          limb(
            [Math.cos(a) * 0.5, 0.08, Math.sin(a) * 0.5],
            [Math.cos(a + 0.4) * -0.08, 0.6 + (i % 2) * 0.16, Math.sin(a + 0.4) * -0.08],
            0.06,
            0.045,
          ),
          0.03,
          6,
        ),
        { m: P.burnt, k: 0.01 },
      );
    }
    s.add(rough(ellipsoid([0, 0.1, 0], [0.42, 0.14, 0.42]), 0.1, 8), { m: P.ember, k: 0.03 });
    s.meta.fire = [
      [0, 0.16, 0, 0.75],
      [0.2, 0.12, 0.14, 0.5],
      [-0.2, 0.12, -0.1, 0.5],
    ];
    return s;
  },
  greatlamp: () => {
    const s = mk(0.075, 8200);
    s.add(
      masonry(cone([0, -0.2, 0], [0, 0.55, 0], 2.05, 1.9, 0.05), around([0, 0, 0], 2), 0.72, 0.36, 0.035, {
        gap: 0.07,
      }),
      { m: P.stoneDark, k: 0.01 },
    );
    s.add(
      masonry(cone([0, 0.5, 0], [0, 1.0, 0], 1.4, 1.3, 0.05), around([0, 0, 0], 1.4), 0.6, 0.27, 0.03, {
        gap: 0.06,
        seed: 3,
      }),
      { m: P.stone, k: 0.01 },
    );
    s.add(cone([0, 0.95, 0], [0, 3.7, 0], 0.5, 0.3, 0.05), { m: P.iron, k: 0.08 });
    for (const y of [1.1, 2.0, 3.0]) s.add(torus([0, y, 0], 0.5 - (y - 1) * 0.075, 0.07), { m: P.bronze, k: 0.03 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.785;
      s.add(
        tube(
          [
            [Math.cos(a) * 1.2, 0.95, Math.sin(a) * 1.2],
            [Math.cos(a) * 0.75, 1.6, Math.sin(a) * 0.75],
            [Math.cos(a) * 0.4, 3.0, Math.sin(a) * 0.4],
          ],
          [0.13, 0.1, 0.08],
        ),
        { m: P.iron, k: 0.05 },
      );
      s.add(
        tube(
          [
            [Math.cos(a) * 0.32, 3.4, Math.sin(a) * 0.32],
            [Math.cos(a) * 0.85, 3.7, Math.sin(a) * 0.85],
            [Math.cos(a) * 1.0, 4.25, Math.sin(a) * 1.0],
          ],
          [0.08, 0.075, 0.065],
        ),
        { m: P.iron, k: 0.03 },
      );
      chain(s, [Math.cos(a) * 1.0, 3.95, Math.sin(a) * 1.0], 5, 0.07, 0.14);
      s.add(ellipsoid([Math.cos(a), 3.12, Math.sin(a)], [0.12, 0.16, 0.12]), { m: glassW, k: 0 });
      s.add(cone([Math.cos(a), 3.26, Math.sin(a)], [Math.cos(a), 3.4, Math.sin(a)], 0.2, 0.06, 0.01), {
        m: P.iron,
        k: 0.006,
      });
    }
    const c: V3 = [0, 4.75, 0];
    s.add(cone([0, 3.75, 0], [0, 4.05, 0], 0.5, 0.95, 0.04), { m: P.bronze, k: 0.03 });
    s.add(ellipsoid(c, [0.55, 0.75, 0.55]), { m: goldglow, k: 0 });
    for (let i = 0; i < 10; i++) {
      const a = i * 0.6283;
      s.add(
        tube(
          [
            add(c, [Math.cos(a) * 0.85, -0.7, Math.sin(a) * 0.85]),
            add(c, [Math.cos(a) * 1.02, 0, Math.sin(a) * 1.02]),
            add(c, [Math.cos(a) * 0.78, 0.85, Math.sin(a) * 0.78]),
          ],
          [0.05, 0.048, 0.05],
        ),
        { m: P.iron, k: 0.01 },
      );
    }
    s.add(torus(c, 1.02, 0.05), { m: P.iron, k: 0.01 });
    s.add(cone([0, 5.55, 0], [0, 6.3, 0], 1.05, 0.2, 0.04), { m: P.bronze, k: 0.02 });
    s.add(cone([0, 6.3, 0], [0, 6.55, 0], 0.14, 0.2, 0.02), { m: P.bronze, k: 0.02 });
    s.add(cone([0, 6.55, 0], [0, 7.1, 0], 0.1, 0.03, 0.01), { m: P.gold, k: 0.02 });
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        r = 1.55 + (i % 3) * 0.16;
      cand(s, [Math.cos(a) * r, 0.52, Math.sin(a) * r], 0.16 + (i % 4) * 0.07, 0.07);
    }
    s.meta.fire = [[0, 4.2, 0, 1.5]];
    return s;
  },
  // ---------------------------------------------------------------- places people were
  tent1: () => {
    const s = mk(0.05, 2600);
    s.add(
      cut(
        R.folds(
          extrude(
            [
              [-1.05, -0.05],
              [1.05, -0.05],
              [0, 1.55],
            ],
            [0, 0, 0],
            1.2,
            undefined,
            0.03,
          ),
          9,
          0.03,
        ),
        extrude(
          [
            [-0.92, -0.2],
            [0.92, -0.2],
            [0, 1.38],
          ],
          [0, 0, 0.12],
          1.25,
          undefined,
          0.02,
        ),
        extrude(
          [
            [-0.45, -0.2],
            [0.45, -0.2],
            [0, 1.2],
          ],
          [0, 0, 1.3],
          0.5,
        ),
      ),
      { m: canvas, k: 0.01 },
    );
    s.paint(box([0, 0.5, -0.1], [2, 0.14, 2]), canvasR, 0.05);
    s.both(d => s.add(limb([d * 0.03, -0.05, d * 1.16], [d * 0.0, 1.78, d * 1.18], 0.042), { m: P.wood, k: 0.01 }));
    s.add(limb([0, 1.58, -1.25], [0, 1.56, 1.25], 0.04), { m: P.wood, k: 0.01 });
    s.add(rough(box([0.35, 0.08, 0.2], [0.3, 0.08, 0.75], 0.05), 0.05, 5), { m: P.fur, k: 0.02 });
    s.both(d => {
      s.add(limb([d * 0.95, 0.35, 0.9], [d * 1.45, 0.0, 1.2], 0.03), { m: rope, k: 0.004 });
      s.add(limb([d * 1.4, -0.05, 1.18], [d * 1.52, 0.22, 1.25], 0.035), { m: P.wood, k: 0.004 });
    });
    return s;
  },
  cart1: () => {
    const s = mk(0.042, 3400);
    const w = P.wood,
      wd = P.woodDark;
    const M = rot(9, 0, 5);
    s.add(
      planks(box([0, 0.72, -0.05], [0.62, 0.05, 1.12], 0.01, M), x => x, 0.21, 0.014),
      { m: w, k: 0.004 },
    );
    s.both(d =>
      s.add(
        planks(box([d * 0.64, 0.95, -0.05], [0.036, 0.22, 1.12], 0.01, M), (_x, y) => y, 0.15, 0.014),
        { m: w, k: 0.004 },
      ),
    );
    s.add(
      planks(box([0, 1.05, -1.12], [0.62, 0.22, 0.036], 0.01, M), (_x, y) => y, 0.15, 0.014),
      { m: w, k: 0.004 },
    );
    const wheel = (c: V3, r: number, Mw: ReturnType<typeof rot>) => {
      s.add(torus(c, r, 0.05, Mw), { m: wd, k: 0.006 });
      s.add(torus(c, r + 0.045, 0.024, Mw), { m: P.iron, k: 0.004 });
      s.add(sphere(c, 0.1), { m: wd, k: 0.02 });
      for (let i = 0; i < 4; i++) {
        const a = i * 0.785;
        const o = R.apply3(Mw, [Math.cos(a) * r, 0, Math.sin(a) * r]);
        s.add(limb(add(c, o), v.sub(c, o), 0.034), { m: wd, k: 0.008 });
      }
    };
    wheel([0.8, 0.52, -0.2], 0.48, rot(0, 0, 92));
    wheel([-0.95, 0.09, 0.55], 0.48, rot(6, 0, 6));
    s.both(d => s.add(limb([d * 0.42, 0.62, 0.95], [d * 0.36, 0.12, 2.1], 0.045), { m: wd, k: 0.01 }));
    s.add(limb([-0.7, 0.55, -0.25], [0.85, 0.55, -0.2], 0.05), { m: wd, k: 0.01 });
    s.add(
      planks(
        extrude(
          [
            [-0.2, -0.75],
            [0.2, -0.75],
            [0.33, 0.3],
            [0.2, 0.78],
            [-0.2, 0.78],
            [-0.33, 0.3],
          ],
          [0.05, 0.98, -0.1],
          0.17,
          rot(98, 14, 0),
          0.01,
        ),
        x => x,
        0.2,
        0.012,
      ),
      { m: P.woodDark, k: 0.004 },
    );
    s.add(R.folds(ellipsoid([-0.25, 0.95, 0.55], [0.35, 0.18, 0.4]), 7, 0.03), { m: canvas, k: 0.02 });
    return s;
  },
  belltower: () => {
    const s = mk(0.062, 6200);
    const w = P.woodDark;
    s.add(masonry(box([0, 0.12, 0], [1.55, 0.3, 1.55], 0.04), sides([0, 0, 0], 1, 1), 0.7, 0.3, 0.035, { gap: 0.07 }), {
      m: P.stoneDark,
      k: 0.01,
    });
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        s.add(
          planks(beam([x * 1.25, 0.3, z * 1.25], [x * 0.85, 4.2, z * 0.85], 0.12), (a, _b, c) => a + c, 0.2, 0.014),
          { m: w, k: 0.01 },
        );
        s.add(beam([x * 1.2, 0.6, z * 1.2], [x * -0.95, 3.3, z * 0.95], 0.062, 0.05), { m: w, k: 0.01 });
      }
    for (const y of [1.9, 4.15]) {
      const q = y > 4 ? 0.9 : 1.1;
      for (const d of [-1, 1]) {
        s.add(beam([-q * 1.15, y, d * q], [q * 1.15, y, d * q], 0.1), { m: w, k: 0.01 });
        s.add(beam([d * q, y, -q * 1.15], [d * q, y, q * 1.15], 0.1), { m: w, k: 0.01 });
      }
    }
    s.add(beam([-1.05, 3.95, 0], [1.05, 3.95, 0], 0.13), { m: w, k: 0.01 });
    bell(s, [0, 2.35, 0], 1.36);
    s.add(
      shingles(
        smooth(
          0.03,
          extrude(
            [
              [-1.45, 4.25],
              [1.45, 4.25],
              [0, 5.75],
            ],
            [0, 0, 0],
            1.45,
            undefined,
            0.03,
          ),
        ),
        (x, _y, z) => [z, Math.abs(x) * 1.4],
        0.4,
        0.38,
        0.04,
      ),
      { m: slate, k: 0.01 },
    );
    s.add(limb([0, 5.6, 0], [0, 6.35, 0], 0.045), { m: P.iron, k: 0.01 });
    s.add(sphere([0, 6.2, 0], 0.12), { m: P.gold, k: 0.01 });
    s.add(limb([-0.25, 6.0, 0], [0.25, 6.0, 0], 0.035), { m: P.iron, k: 0.01 });
    s.add(
      tube(
        [
          [0.2, 2.2, 0.3],
          [0.35, 1.4, 0.5],
          [0.3, 0.55, 0.75],
        ],
        [0.045, 0.045, 0.05],
      ),
      { m: rope, k: 0.006 },
    );
    mossy(s, [-1, 0.3, 1], [1, 0.3, 1], 0.2);
    return s;
  },
  cocoon1: () => {
    const s = mk(0.045, 2800);
    const silk = mat('b7b293', { rough: 0.7, vary: 0.3, wear: 0.3 });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      s.add(
        tube(
          [
            [Math.cos(a) * 1.25, -0.05, Math.sin(a) * 1.25],
            [Math.cos(a) * 0.75, 0.75, Math.sin(a) * 0.75],
            [Math.cos(a) * 0.3, 1.7, Math.sin(a) * 0.3],
          ],
          [0.055, 0.05, 0.06],
        ),
        { m: silk, k: 0.05 },
      );
    }
    s.add(R.folds(ellipsoid([0, 1.12, 0], [0.56, 0.86, 0.56]), 13, 0.036), { m: silk, k: 0.05 });
    for (let i = 0; i < 6; i++)
      s.add(
        torus([0, 0.55 + i * 0.22, 0], 0.4 + Math.sin(i * 0.55 + 0.4) * 0.17, 0.045, rot(8 * (i % 2 ? 1 : -1), 0, 9)),
        { m: silk, k: 0.03 },
      );
    s.paint(
      rough(ellipsoid([0.05, 1.1, 0.42], [0.25, 0.5, 0.25]), 0.12, 5),
      mat('c7ff70', { rough: 0.5, glow: 0.75, vary: 0.35, wear: 0 }),
      0.14,
    );
    s.add(limb([0.1, 1.75, 0.18], [0.3, 1.95, 0.4], 0.05, 0.03), { m: P.moth, k: 0.03 });
    return s;
  },
  cocoon1o: () => {
    const s = mk(0.045, 1900);
    const silk = mat('8e8a72', { rough: 0.8, vary: 0.4, wear: 0.3 });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      s.add(
        tube(
          [
            [Math.cos(a) * 1.25, -0.05, Math.sin(a) * 1.25],
            [Math.cos(a) * 0.8, 0.4, Math.sin(a) * 0.8],
            [Math.cos(a) * 0.4, 0.5, Math.sin(a) * 0.4],
          ],
          [0.05, 0.045, 0.05],
        ),
        { m: silk, k: 0.05 },
      );
    }
    s.add(
      cut(
        R.folds(shell(ellipsoid([0, 0.6, 0], [0.62, 0.7, 0.62]), 0.05), 9, 0.05),
        rough(box([0, 1.3, 0.2], [1.2, 0.62, 1.2]), 0.4, 3.5),
      ),
      { m: silk, k: 0.03 },
    );
    return s;
  },
  boat1: () => {
    const s = mk(0.055, 3000);
    const M = rot(0, 0, 24);
    const hull = (q: number, y: number) => ({
      d: (x: number, yy: number, z: number) => {
        const [lx, ly, lz] = [M[0] * x + M[3] * (yy - 0.35) + M[6] * z, M[1] * x + M[4] * (yy - 0.35) + M[7] * z, z];
        const t = lz / (2.05 * q);
        const w = 0.72 * q * Math.sqrt(Math.max(0.0001, 1 - t * t));
        const kd = -0.42 * q + 0.35 * t * t;
        return (
          Math.max(
            Math.hypot(lx / Math.max(0.06, w), Math.min(0, ly - y) / Math.max(0.05, y - kd + 0.05)) - 1,
            (Math.abs(t) - 1) * 3,
          ) * 0.3
        );
      },
      c: [0, 0.35, 0] as V3,
      r: 2.3,
    });
    s.add(
      planks(
        cut(
          inter(hull(1, 0.35), { d: (x, y) => M[1] * x + M[4] * (y - 0.35) - 0.35, c: [0, 0, 0], r: 5 }),
          hull(0.8, 0.42),
        ),
        (_x, y) => y,
        0.2,
        0.016,
      ),
      { m: P.woodDark, k: 0.01 },
    );
    for (const z of [-0.8, 0.1, 0.9])
      s.add(beam([-0.55, 0.38, z], [0.52, 0.82, z], 0.09, 0.03), { m: P.wood, k: 0.01 });
    s.add(limb([0.05, 0.5, -0.3], [-0.9, 2.3, -0.9], 0.055, 0.04), { m: P.wood, k: 0.01 });
    s.add(
      R.folds(
        extrude(
          [
            [0, 0],
            [0.75, -0.2],
            [0.1, -1.2],
          ],
          [-0.75, 2.05, -0.8],
          0.02,
          rot(0, 30, 20),
          0.01,
        ),
        5,
        0.02,
      ),
      { m: canvas, k: 0.01 },
    );
    mossy(s, [-0.5, 0.2, 0], [0.7, 0.3, 1.8], 0.15);
    return s;
  },
  hut1: () => {
    const s = mk(0.065, 5600);
    const w = P.woodDark;
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        s.add(rough(limb([x * 1.45, -0.2, z * 1.25], [x * 1.3, 1.4, z * 1.12], 0.1), 0.03, 6), { m: w, k: 0.01 });
    s.add(
      planks(box([0, 1.12, 0.15], [1.65, 0.07, 1.7], 0.01), x => x, 0.26, 0.018),
      { m: P.wood, k: 0.006 },
    );
    s.add(
      planks(
        cut(
          box([0, 1.95, -0.15], [1.3, 0.85, 1.1], 0.02),
          box([0, 1.95, -0.15], [1.15, 0.8, 0.95]),
          box([-0.35, 1.8, 1.0], [0.38, 0.68, 0.4]),
          box([0.7, 2.05, 1.0], [0.24, 0.26, 0.4]),
        ),
        (x, _y, z) => x + z,
        0.22,
        0.02,
      ),
      { m: P.wood, k: 0.01 },
    );
    s.paint(box([0, 1.9, -0.15], [1.17, 0.82, 0.97]), INK, 0.03);
    s.add(box([0.7, 2.05, 0.86], [0.24, 0.26, 0.02]), { m: glassW, k: 0 });
    s.add(
      shingles(
        extrude(
          [
            [-1.75, 2.6],
            [-1.65, 2.5],
            [0, 3.55],
            [1.65, 2.5],
            [1.75, 2.6],
            [0, 3.8],
          ],
          [0, 0, -0.1],
          1.5,
          rot(2, 0, -3),
          0.02,
        ),
        (x, _y, z) => [z, Math.abs(x) * 1.2],
        0.34,
        0.3,
        0.05,
      ),
      { m: mat('6a5a3c', { rough: 1, vary: 0.5, wear: 0.3 }), k: 0.01 },
    );
    s.add(beam([-0.9, 1.1, 1.8], [-0.95, 0.0, 2.35], 0.05), { m: w, k: 0.01 });
    s.add(beam([-0.3, 1.1, 1.8], [-0.32, 0.0, 2.35], 0.05), { m: w, k: 0.01 });
    for (let i = 0; i < 4; i++)
      s.add(beam([-0.95, 0.22 + i * 0.26, 2.25 - i * 0.13], [-0.28, 0.22 + i * 0.26, 2.25 - i * 0.13], 0.03, 0.05), {
        m: P.wood,
        k: 0.006,
      });
    for (let i = 0; i < 3; i++)
      s.add(
        tube(
          [
            [1.3 - i * 0.3, 1.05, 1.75],
            [1.25 - i * 0.3, 0.7, 1.82],
            [1.3 - i * 0.3, 0.45 - (i % 2) * 0.15, 1.78],
          ],
          [0.05, 0.045, 0.028],
        ),
        { m: P.moss, k: 0.01 },
      );
    return s;
  },
  crane1: () => {
    const s = mk(0.06, 4600);
    const w = P.woodDark;
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        s.add(
          planks(beam([x * 0.95, -0.15, z * 0.95], [x * 0.28, 3.3, z * 0.28], 0.095), (a, _b, c) => a + c, 0.2, 0.014),
          { m: w, k: 0.01 },
        );
    for (const y of [1.0, 2.2]) {
      const q = 0.95 - (y / 3.3) * 0.67;
      for (const d of [-1, 1]) {
        s.add(beam([-q * 1.15, y, d * q], [q * 1.15, y, d * q], 0.062), { m: w, k: 0.01 });
        s.add(beam([d * q, y, -q * 1.15], [d * q, y, q * 1.15], 0.062), { m: w, k: 0.01 });
      }
    }
    s.add(
      planks(beam([-1.5, 2.75, 0], [2.7, 4.85, 0], 0.11), (_x, y) => y, 0.2, 0.014),
      { m: P.wood, k: 0.01 },
    );
    s.add(beam([0, 3.1, 0], [0, 4.4, 0], 0.09), { m: w, k: 0.01 });
    s.add(limb([0, 4.38, 0], [2.6, 4.9, 0], 0.045), { m: rope, k: 0.004 });
    s.add(rock([-1.55, 2.45, 0], [0.42, 0.36, 0.36], 8), { m: P.stoneDark, k: 0.02 });
    s.add(torus([2.62, 4.78, 0], 0.15, 0.05, rot(90, 0, 0)), { m: P.iron, k: 0.01 });
    s.add(limb([2.68, 4.7, 0], [2.68, 2.2, 0], 0.043), { m: rope, k: 0.006 });
    s.add(
      planks(
        cone([2.68, 1.45, 0], [2.68, 2.0, 0], 0.32, 0.4, 0.03),
        (x, _y, z) => Math.atan2(x - 2.68, z) * 0.4,
        0.15,
        0.016,
      ),
      { m: P.wood, k: 0.01 },
    );
    for (const y of [1.58, 1.88]) s.add(torus([2.68, y, 0], 0.36 + (y - 1.5) * 0.14, 0.028), { m: P.iron, k: 0.006 });
    s.add(rough(ellipsoid([2.68, 2.02, 0], [0.34, 0.14, 0.34]), 0.1, 6), { m: clay, k: 0.02 });
    s.add(torus([0.62, 1.0, 0], 0.4, 0.05, rot(0, 0, 90)), { m: P.wood, k: 0.01 });
    for (let i = 0; i < 4; i++) {
      const a = i * 0.785;
      s.add(
        limb(
          [0.62, 1 + Math.cos(a) * 0.55, Math.sin(a) * 0.55],
          [0.62, 1 - Math.cos(a) * 0.55, -Math.sin(a) * 0.55],
          0.032,
        ),
        { m: P.wood, k: 0.01 },
      );
    }
    return s;
  },
  cage1: () => cage(false),
  cage1o: () => cage(true),
  timber1: () => {
    const s = mk(0.055, 2200);
    const w = P.woodDark;
    s.both(d => {
      s.add(
        planks(beam([d * 2.25, -0.2, 0], [d * 2.05, 2.75, 0], 0.13), (_x, _y, z) => z, 0.13, 0.014),
        { m: w, k: 0.01 },
      );
      s.add(beam([d * 2.1, 2.0, 0], [d * 1.4, 2.7, 0], 0.07), { m: w, k: 0.01 });
      s.add(rock([d * 2.3, 0.08, 0.15], [0.32, 0.22, 0.3], d + 5), { m: P.stoneDark, k: 0.02 });
    });
    s.add(
      planks(beam([-2.5, 2.75, 0], [2.5, 2.82, 0], 0.14), (_x, y) => y, 0.14, 0.014),
      { m: P.wood, k: 0.01 },
    );
    chain(s, [0, 2.66, 0], 4, 0.04, 0.08);
    s.add(ellipsoid([0, 2.22, 0], [0.08, 0.11, 0.08]), { m: glassW, k: 0 });
    s.add(cone([0, 2.32, 0], [0, 2.42, 0], 0.14, 0.04, 0.008), { m: P.iron, k: 0.004 });
    s.add(cone([0, 2.08, 0], [0, 2.12, 0], 0.11, 0.11, 0.008), { m: P.iron, k: 0.004 });
    s.meta.fire = [[0, 2.18, 0, 0.14]];
    return s;
  },
  rail1: () => {
    const s = mk(0.036, 1000);
    s.both(d => s.add(box([d * 0.38, 0.085, 0], [0.034, 0.04, 1.06], 0.008), { m: P.rust, k: 0.004 }));
    for (let i = 0; i < 3; i++)
      s.add(
        planks(
          box([0.02, 0.03, -0.7 + i * 0.7], [0.58, 0.04, 0.095], 0.01, rot(0, (i - 1) * 4, 0)),
          (_x, _y, z) => z,
          0.2,
          0.012,
        ),
        { m: P.woodDark, k: 0.006 },
      );
    return s;
  },
  minecart1: () => {
    const s = mk(0.036, 2200);
    s.add(
      cut(
        extrude(
          [
            [-0.38, 0.32],
            [0.38, 0.32],
            [0.52, 0.95],
            [-0.52, 0.95],
          ],
          [0, 0, 0],
          0.68,
          undefined,
          0.02,
        ),
        extrude(
          [
            [-0.32, 0.4],
            [0.32, 0.4],
            [0.46, 1.1],
            [-0.46, 1.1],
          ],
          [0, 0, 0],
          0.6,
          undefined,
          0.01,
        ),
      ),
      { m: P.iron, k: 0.006 },
    );
    for (const z of [-0.45, 0, 0.45])
      s.add(
        extrude(
          [
            [-0.41, 0.3],
            [0.41, 0.3],
            [0.56, 0.97],
            [-0.56, 0.97],
          ],
          [0, 0, z],
          0.034,
          undefined,
          0.01,
        ),
        { m: P.rust, k: 0.004 },
      );
    s.sub(
      extrude(
        [
          [-0.32, 0.4],
          [0.32, 0.4],
          [0.46, 1.1],
          [-0.46, 1.1],
        ],
        [0, 0, 0],
        0.6,
        undefined,
        0.01,
      ),
      { m: P.rust, k: 0.004 },
    );
    s.both(d => {
      for (const z of [-0.36, 0.36])
        s.add(torus([d * 0.38, 0.18, z], 0.13, 0.045, rot(0, 0, 90)), { m: P.iron, k: 0.01 });
    });
    for (const z of [-0.36, 0.36]) s.add(limb([-0.4, 0.18, z], [0.4, 0.18, z], 0.036), { m: P.iron, k: 0.01 });
    for (let i = 0; i < 7; i++)
      s.add(rock([Math.cos(i * 2.4) * 0.22, 0.88 + (i % 3) * 0.05, Math.sin(i * 2.4) * 0.38], [0.2, 0.15, 0.18], i), {
        m: i % 3 ? P.stoneDark : P.gold,
        k: 0.02,
      });
    return s;
  },
  crate1: () => {
    const s = mk(0.03, 900);
    s.add(
      planks(box([0, 0.32, 0], [0.34, 0.32, 0.34], 0.012), (x, _y, z) => x + z, 0.17, 0.014),
      { m: P.wood, k: 0.004 },
    );
    for (const y of [0.05, 0.59])
      for (const d of [1, -1]) {
        s.add(box([0, y, d * 0.35], [0.37, 0.05, 0.025], 0.006), { m: P.woodDark, k: 0.003 });
        s.add(box([d * 0.35, y, 0], [0.025, 0.05, 0.37], 0.006), { m: P.woodDark, k: 0.003 });
      }
    s.add(beam([-0.28, 0.12, 0.355], [0.28, 0.52, 0.355], 0.04, 0.02), { m: P.woodDark, k: 0.003 });
    return s;
  },
  urn1: () => {
    const s = mk(0.022, 1100);
    s.add(
      cut(
        warp(
          lathe([
            [0, 0],
            [0.13, 0],
            [0.12, 0.05],
            [0.25, 0.26],
            [0.27, 0.4],
            [0.19, 0.56],
            [0.12, 0.63],
            [0.17, 0.7],
            [0, 0.7],
          ]),
          (_x, y) => -0.008 * Math.max(0, Math.sin(y * 48)),
          0.01,
          0.8,
        ),
        cone([0, 0.62, 0], [0, 0.8, 0], 0.085, 0.13),
      ),
      { m: mat('7a4a30', { rough: 0.7, vary: 0.35, wear: 0.4 }), k: 0 },
    );
    s.paint(torus([0, 0.4, 0], 0.27, 0.034), P.boneOld, 0.006);
    for (let i = 0; i < 7; i++)
      s.paint(sphere([Math.cos(i * 0.9) * 0.27, 0.32, Math.sin(i * 0.9) * 0.27], 0.03), P.burnt, 0.006);
    s.paint(cone([0, 0.6, 0], [0, 0.69, 0], 0.09, 0.12), INK, 0.008);
    return s;
  },
  chest1: () => chest(false),
  chest1o: () => chest(true),
  shrine1: () => {
    const s = mk(0.034, 3200);
    s.add(masonry(cone([0, -0.1, 0], [0, 0.24, 0], 0.62, 0.55, 0.03), around([0, 0, 0], 0.6), 0.4, 0.2, 0.018), {
      m: P.stoneDark,
      k: 0.008,
    });
    s.add(
      rough(
        extrude(
          [
            [-0.32, 0.2],
            [0.32, 0.2],
            [0.27, 1.5],
            [0.3, 1.62],
            [0, 1.95],
            [-0.3, 1.62],
            [-0.27, 1.5],
          ],
          [0, 0, -0.08],
          0.24,
          undefined,
          0.03,
        ),
        0.02,
        5,
      ),
      { m: P.stone, k: 0.01 },
    );
    s.sub(union(box([0, 1.15, 0.2], [0.17, 0.28, 0.24], 0.02), sphere([0, 1.43, 0.2], 0.17)), { m: carved, k: 0.02 });
    s.both(d => {
      s.add(
        tube(
          [
            [d * 0.15, 0.62, 0.2],
            [d * 0.17, 0.86, 0.36],
            [d * 0.055, 1.0, 0.4],
          ],
          [0.05, 0.045, 0.036],
        ),
        { m: P.stoneWarm, k: 0.02 },
      );
      s.add(ellipsoid([d * 0.052, 1.06, 0.38], [0.036, 0.075, 0.05], rot(-20, 0, d * -18)), {
        m: P.stoneWarm,
        k: 0.012,
      });
    });
    s.add(smooth(0.02, sphere([0, 1.16, 0.33], 0.075), limb([0, 1.16, 0.33], [0, 1.36, 0.31], 0.06, 0.012)), {
      m: mat('8ff2ff', { rough: 1, glow: 1, vary: 0.1, wear: 0 }),
      k: 0,
    });
    s.add(torus([0, 1.62, 0.17], 0.1, 0.024, rot(90, 0, 0)), { m: P.gold, k: 0.004 });
    for (const [x, z, h] of [
      [0.4, 0.3, 0.12],
      [-0.42, 0.25, 0.17],
      [0.34, 0.42, 0.07],
      [-0.3, 0.42, 0.09],
    ])
      cand(s, [x, 0.22, z], h, 0.04);
    mossy(s, [0.2, 0.2, -0.2], [0.6, 0.3, 0.5], 0.12);
    return s;
  },
  bellshrine: () => {
    const s = mk(0.036, 3600);
    s.add(masonry(cone([0, -0.1, 0], [0, 0.2, 0], 0.95, 0.88, 0.03), around([0, 0, 0], 0.9), 0.45, 0.2, 0.02), {
      m: P.stoneDark,
      k: 0.008,
    });
    s.add(
      masonry(cone([0, 0.18, 0], [0, 0.4, 0], 0.66, 0.6, 0.03), around([0, 0, 0], 0.62), 0.4, 0.2, 0.02, { seed: 4 }),
      { m: P.stone, k: 0.008 },
    );
    s.both(d => {
      s.add(
        rough(
          extrude(
            [
              [-0.09, 0.35],
              [0.09, 0.35],
              [0.075, 1.7],
              [-0.075, 1.7],
            ],
            [d * 0.44, 0, 0],
            0.12,
            rot(0, 0, d * 3),
            0.02,
          ),
          0.015,
          6,
        ),
        { m: P.stone, k: 0.01 },
      );
      s.add(
        tube(
          [
            [d * 0.46, 1.6, 0],
            [d * 0.36, 2.0, 0],
            [0, 2.18, 0],
          ],
          [0.1, 0.095, 0.1],
        ),
        { m: P.stone, k: 0.02 },
      );
    });
    s.add(
      extrude(
        [
          [-0.16, 2.15],
          [0.16, 2.15],
          [0, 2.55],
        ],
        [0, 0, 0],
        0.07,
        undefined,
        0.01,
      ),
      { m: P.stoneWarm, k: 0.02 },
    );
    bell(s, [0, 1.32, 0], 0.44, P.bronze, rot(), false);
    s.add(limb([0, 1.78, 0], [0, 2.15, 0], 0.03), { m: P.iron, k: 0.006 });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + 0.3;
      cand(s, [Math.cos(a) * 0.76, 0.18, Math.sin(a) * 0.76], 0.1 + (i % 3) * 0.05, 0.042);
    }
    s.paint(torus([0, 0.41, 0], 0.4, 0.03), P.gold, 0.008);
    return s;
  },
  waygate: () => {
    const s = mk(0.055, 4400);
    s.both(d => {
      s.add(
        masonry(
          extrude(
            [
              [-0.36, -0.2],
              [0.36, -0.2],
              [0.3, 2.5],
              [-0.3, 2.5],
            ],
            [d * 1.85, 0, 0],
            0.36,
            undefined,
            0.03,
          ),
          sides([d * 1.85, 0, 0], 1, 1),
          0.4,
          0.33,
          0.03,
          { gap: 0.06, seed: d + 3 },
        ),
        { m: P.stoneDark, k: 0.01 },
      );
      s.add(box([d * 1.85, 2.55, 0], [0.42, 0.09, 0.44], 0.02), { m: P.stone, k: 0.01 });
      for (let i = 0; i < (d > 0 ? 5 : 3); i++) {
        const a = 0.14 + i * 0.27;
        s.add(
          rough(
            box(
              [d * Math.cos(a) * 1.85, 2.6 + Math.sin(a) * 1.5, 0],
              [0.3 - i * 0.012, 0.225, 0.33 - (i & 1) * 0.03],
              0.03,
              rot(0, 0, d * ((a * 180) / Math.PI - 2 + (i & 1) * 4)),
            ),
            0.02,
            4,
          ),
          { m: i & 1 ? P.stone : P.stoneDark, k: 0.008 },
        );
      }
      s.add(limb([d * 2.35, 1.6, 0.1], [d * 2.1, 1.75, 0.2], 0.036), { m: P.iron, k: 0.006 });
      s.add(ellipsoid([d * 1.85, 1.62, 0.52], [0.09, 0.13, 0.09]), { m: glassW, k: 0 });
      s.add(cone([d * 1.85, 1.74, 0.52], [d * 1.85, 1.86, 0.52], 0.15, 0.05, 0.01), { m: P.iron, k: 0.004 });
      s.add(limb([d * 1.85, 1.84, 0.52], [d * 1.85, 1.95, 0.34], 0.03), { m: P.iron, k: 0.004 });
    });
    s.add(rock([0.75, 0.12, 0.5], [0.3, 0.2, 0.24], 3), { m: P.stoneDark, k: 0.01 });
    s.add(rock([-0.95, 0.1, -0.5], [0.22, 0.16, 0.22], 8), { m: P.stoneDark, k: 0.01 });
    s.paint(rough(ellipsoid([1.4, 3.6, 0], [0.9, 0.5, 0.7]), 0.4, 2), P.moss, 0.15);
    mossy(s, [1.85, 0.1, 0.2], [0.7, 0.5, 0.7], 0.2);
    s.meta.fire = [
      [1.85, 1.58, 0.52, 0.16],
      [-1.85, 1.58, 0.52, 0.16],
    ];
    return s;
  },
  /** Where one place ends and the next begins: a round stone let into the ground. The sun going under, and three knocks. */
  waystone: () => {
    const s = mk(0.022, 6400),
      lay = rot(90, 0, 0),
      arc = (a: number, r: number): V2 => [Math.cos(a) * r, Math.sin(a) * r];
    for (let i = 0; i < 13; i++) {
      const w = (Math.PI * 2) / 13,
        a = i * w + 0.1,
        b = a + w - 0.035;
      const l: V2[] = [
        arc(a, 0.79),
        arc((a + b) / 2, 0.8),
        arc(b, 0.79),
        arc(b, 1.17 - (i % 3) * 0.02),
        arc((a + b) / 2, 1.2 - (i % 4) * 0.015),
        arc(a, 1.17 - ((i * 5) % 3) * 0.02),
      ];
      s.add(rough(extrude(l, [0, -0.1 - (i % 4) * 0.008, 0], 0.16, lay, 0.022), 0.012, 9), {
        m: i % 3 ? P.stone : P.stoneDark,
        k: 0.004,
      });
    }
    s.add(rough(cone([0, -0.3, 0], [0, 0.07, 0], 0.76, 0.745, 0.02), 0.01, 7), { m: P.stoneWarm, k: 0.004 });
    const y = 0.085,
      cut1 = (q: Parameters<Sculpt['sub']>[0]) =>
        s.sub(q, { m: mat('b86a1e', { rough: 0.8, glow: 0.42, vary: 0.45, wear: 0 }), k: 0.006 });
    cut1(torus([0, y, 0], 0.65, 0.03));
    cut1(limb([-0.5, y, 0.1], [0.5, y, 0.1], 0.03));
    cut1(
      tube(
        Array.from({ length: 9 }, (_, i) => {
          const a = Math.PI + (i * Math.PI) / 8;
          return [Math.cos(a) * 0.21, y, 0.1 + Math.sin(a) * 0.21] as V3;
        }),
        [0.03],
        3,
      ),
    );
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + ((i + 0.5) * Math.PI) / 7,
        r = i & 1 ? 0.44 : 0.5;
      cut1(
        limb([Math.cos(a) * 0.3, y, 0.1 + Math.sin(a) * 0.3], [Math.cos(a) * r, y, 0.1 + Math.sin(a) * r], 0.03, 0.02),
      );
    }
    for (const x of [-0.19, 0, 0.19]) cut1(sphere([x, y, 0.32 - Math.abs(x) * 0.3], 0.045));
    s.paint(rough(ellipsoid([0.85, 0.05, 0.6], [0.45, 0.12, 0.4]), 0.3, 4), P.moss, 0.08);
    s.paint(rough(ellipsoid([-0.95, 0.05, -0.4], [0.35, 0.12, 0.4]), 0.3, 5), P.moss, 0.08);
    return s;
  },
  stairs1: () => {
    const s = mk(0.055, 4200);
    for (let i = 0; i < 6; i++)
      s.add(masonry(box([0, -0.05 - i * 0.17, 0.75 - i * 0.3], [1.05, 0.13, 0.17], 0.02), XY, 0.7, 1, 0.016), {
        m: P.stone,
        k: 0.006,
      });
    s.both(d => {
      s.add(
        masonry(
          box([d * 1.3, 1.1, -0.35], [0.28, 1.4, 1.1], 0.03),
          sides([d * 1.3, 0, -0.35], 0.28, 1.1),
          0.5,
          0.34,
          0.03,
          { gap: 0.06, seed: 2 + d },
        ),
        { m: P.stoneDark, k: 0.01 },
      );
      s.add(cone([d * 1.05, 0, 0.72], [d * 1.05, 2.3, 0.72], 0.12, 0.1, 0.02), { m: P.stone, k: 0.02 });
      cand(s, [d * 1.35, 0.0, 0.95], 0.22, 0.06);
    });
    s.add(
      tube(
        [
          [-1.05, 2.3, 0.72],
          [-0.75, 2.75, 0.72],
          [0, 3.0, 0.72],
          [0.75, 2.75, 0.72],
          [1.05, 2.3, 0.72],
        ],
        [0.13, 0.13, 0.15, 0.13, 0.13],
      ),
      { m: P.stone, k: 0.02 },
    );
    s.add(
      masonry(
        cut(box([0, 2.7, -0.35], [1.58, 0.42, 1.05], 0.03), cone([0, 1.95, 2], [0, 1.95, -2], 1.02, 1.02)),
        sides([0, 0, -0.35], 1.58, 1.05),
        0.6,
        0.34,
        0.03,
        { gap: 0.06 },
      ),
      { m: P.stoneDark, k: 0.01 },
    );
    s.add(box([0, 0.8, -1.35], [1.1, 2.0, 0.05]), { m: INK, k: 0 });
    skullAt(s, [0, 3.0, 0.88], 1.7, 0, P.bone);
    s.paint(box([0, 3.5, -0.6], [1.62, 0.5, 0.98], 0.05), INK, 0.1);
    s.ground = false;
    return s;
  },
  descent1: () => {
    const s = mk(0.065, 4200);
    s.add(
      cut(rough(ellipsoid([0, -0.1, -1.1], [2.5, 2.2, 1.9]), 0.4, 1.2), box([0, 0.8, 0.6], [0.95, 1.2, 1.5], 0.05)),
      { m: clay, k: 0.05 },
    );
    s.both(d =>
      s.add(rock([d * 1.15, 0.85, 0.35], [0.36, 1.3, 0.42], d + 14, { strata: 0.03 }), { m: P.stoneDark, k: 0.04 }),
    );
    s.add(rock([0, 2.05, 0.35], [1.65, 0.38, 0.5], 24, { strata: 0.03 }), { m: P.stoneDark, k: 0.04 });
    s.add(box([0, 0.6, -0.55], [1.0, 1.0, 0.05]), { m: INK, k: 0 });
    for (let i = 0; i < 3; i++)
      s.add(rough(box([0, 0.02 - i * 0.05, 0.75 - i * 0.4], [0.85, 0.07, 0.2], 0.02), 0.03, 5), {
        m: P.stone,
        k: 0.01,
      });
    s.sub(
      tube(
        Array.from({ length: 9 }, (_, i) => {
          const a = i * 0.9,
            r = 0.03 + i * 0.018;
          return [Math.cos(a) * r, 2.05 + Math.sin(a) * r, 0.85] as V3;
        }),
        [0.045],
        3,
      ),
      { m: goldglow, k: 0.02 },
    );
    s.paint(rough(ellipsoid([0, 1.9, -1.2], [2.6, 0.8, 2]), 0.4, 1.5), P.moss, 0.3);
    s.both(d => cand(s, [d * 1.35, 0.0, 1.05], 0.2, 0.065));
    return s;
  },
  portal: () => {
    const s = mk(0.034, 2200, false);
    const poly: V2[] = [
      [-0.42, 0.02],
      [0.42, 0.02],
      [0.68, 1.45],
      [0.42, 2.25],
      [-0.42, 2.25],
      [-0.68, 1.45],
    ];
    s.add(
      planks(
        cut(
          extrude(poly, [0, 0, 0], 0.13, undefined, 0.01),
          extrude(
            poly.map(([x, y]) => [x * 0.84, y * 0.93 + 0.07] as V2),
            [0, 0, 0.05],
            0.13,
            undefined,
            0.01,
          ),
        ),
        (_x, y) => y,
        0.3,
        0.012,
      ),
      { m: P.woodDark, k: 0.004 },
    );
    s.add(
      extrude(
        poly.map(([x, y]) => [x * 0.84, y * 0.93 + 0.07] as V2),
        [0, 0, 0.0],
        0.03,
      ),
      { m: mat('b8642a', { rough: 1, glow: 0.3, vary: 0.35, wear: 0 }), k: 0 },
    );
    for (const [x, y] of [
      [-0.5, 0.35],
      [0.5, 0.35],
      [-0.66, 1.4],
      [0.66, 1.4],
      [-0.45, 2.15],
      [0.45, 2.15],
    ])
      s.add(sphere([x, y, 0.13], 0.045), { m: P.iron, k: 0.003 });
    s.both(d => cand(s, [d * 0.62, 0, 0.3], 0.2, 0.05));
    return s;
  },
  // ---------------------------------------------------------------- interiors
  pillar1: () => {
    const s = mk(0.045, 2600);
    s.add(box([0, 0.12, 0], [0.56, 0.18, 0.56], 0.03), { m: P.stoneDark, k: 0.01 });
    s.add(
      masonry(cone([0, 0.25, 0], [0, 2.55, 0], 0.4, 0.37, 0.02), around([0, 0, 0], 0.4), 0.42, 0.38, 0.022, {
        gap: 0.05,
      }),
      { m: P.stoneWarm, k: 0.01 },
    );
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      skullAt(s, [Math.sin(a) * 0.4, 2.52, Math.cos(a) * 0.4], 1.75, a, i % 3 ? P.boneOld : P.bone);
    }
    s.add(torus([0, 2.32, 0], 0.4, 0.05), { m: P.stoneDark, k: 0.01 });
    s.add(box([0, 2.84, 0], [0.58, 0.14, 0.58], 0.03), { m: P.stoneDark, k: 0.01 });
    return s;
  },
  pillar2: () => {
    const s = mk(0.048, 2600);
    s.add(cone([0, -0.05, 0], [0, 0.3, 0], 0.62, 0.5, 0.03), { m: P.stone, k: 0.02 });
    s.add(cone([0, 0.2, 0], [0, 3.3, 0], 0.3, 0.29, 0.01), { m: P.stone, k: 0.01 });
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785 + 0.39;
      s.add(limb([Math.cos(a) * 0.31, 0.2, Math.sin(a) * 0.31], [Math.cos(a) * 0.31, 3.1, Math.sin(a) * 0.31], 0.085), {
        m: P.stone,
        k: 0.02,
      });
      s.add(leaves([Math.cos(a) * 0.38, 3.12, Math.sin(a) * 0.38], [0.14, 0.2, 0.14], i, 0.3, 8), {
        m: P.stone,
        k: 0.03,
      });
    }
    for (const y of [0.42, 1.7, 2.9]) s.add(torus([0, y, 0], 0.37, 0.05), { m: P.stone, k: 0.015 });
    s.add(box([0, 3.36, 0], [0.52, 0.1, 0.52], 0.03, rot(0, 45, 0)), { m: P.stone, k: 0.02 });
    s.paint(
      rough(ellipsoid([0, 0.2, 0], [0.9, 0.8, 0.9]), 0.4, 3),
      mat('37462f', { rough: 0.6, vary: 0.5, wear: 0.3 }),
      0.25,
    );
    return s;
  },
  pillar3: () => {
    const s = mk(0.048, 2400);
    s.add(rock([0, 1.4, 0], [0.55, 2.2, 0.5], 73, { strata: 0.02, freq: 1.2 }), { m: P.stoneDark, k: 0 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571;
      const g = (x: number, y: number): V3 => [
        Math.sin(a) * 0.47 + Math.cos(a) * x,
        y,
        Math.cos(a) * 0.44 - Math.sin(a) * x,
      ];
      s.sub(tube([g(-0.12, 0.6), g(0.1, 1.0), g(-0.1, 1.4), g(0.12, 1.8), g(0, 2.2)], [0.036], 4), {
        m: goldglow,
        k: 0.015,
      });
    }
    s.add(torus([0, 0.35, 0], 0.56, 0.05), { m: P.gold, k: 0.02 });
    return s;
  },
  sarco1: () => sarco(false),
  sarco1o: () => sarco(true),
  altar1: () => {
    const s = mk(0.04, 3000);
    s.add(box([0, 0.08, 0.1], [1.35, 0.12, 0.8], 0.03), { m: P.stoneDark, k: 0.01 });
    s.add(masonry(box([0, 0.55, 0], [1.0, 0.45, 0.42], 0.03), sides([0, 0, 0], 1.0, 0.42), 0.5, 0.45, 0.02), {
      m: P.stone,
      k: 0.01,
    });
    s.add(box([0, 1.03, 0], [1.12, 0.065, 0.5], 0.02), { m: P.stone, k: 0.008 });
    s.add(R.folds(box([0, 0.86, 0.02], [0.5, 0.26, 0.53], 0.02), 11, 0.014), {
      m: mat('5b1f22', { rough: 0.95, vary: 0.35, wear: 0.35 }),
      k: 0.004,
    });
    s.add(limb([0, 1.08, -0.2], [0, 1.95, -0.2], 0.036), { m: P.gold, k: 0.008 });
    s.add(torus([0, 1.78, -0.2], 0.19, 0.03, rot(90, 0, 0)), { m: P.gold, k: 0.008 });
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      s.add(
        limb(
          [Math.cos(a) * 0.2, 1.78 + Math.sin(a) * 0.2, -0.2],
          [Math.cos(a) * 0.32, 1.78 + Math.sin(a) * 0.32, -0.2],
          0.026,
          0.017,
        ),
        { m: P.gold, k: 0.006 },
      );
    }
    for (const [x, z, h] of [
      [-0.85, -0.05, 0.3],
      [-0.68, 0.12, 0.2],
      [0.85, -0.05, 0.27],
      [0.66, 0.1, 0.36],
      [-0.5, -0.2, 0.42],
      [0.5, -0.22, 0.4],
    ])
      cand(s, [x, 1.08, z], h, 0.05);
    skullAt(s, [0.24, 1.2, 0.2], 1.4, 0.3, P.bone);
    s.add(
      lathe(
        [
          [0, 1.09],
          [0.08, 1.09],
          [0.03, 1.15],
          [0.03, 1.24],
          [0.1, 1.31],
          [0.12, 1.42],
          [0, 1.42],
        ],
        [-0.2, 0, 0.15],
      ),
      { m: P.gold, k: 0.004 },
    );
    return s;
  },
  pew1: () => {
    const s = mk(0.036, 1300);
    // the altar stands at -z: sit facing it
    s.add(
      planks(box([0, 0.42, -0.02], [1.02, 0.035, 0.22], 0.01), (_x, _y, z) => z, 0.15, 0.01),
      { m: P.wood, k: 0.004 },
    );
    s.add(
      planks(box([0, 0.72, 0.21], [1.02, 0.28, 0.032], 0.01, rot(9, 0, 0)), (_x, y) => y, 0.19, 0.01),
      { m: P.wood, k: 0.004 },
    );
    s.both(d => {
      s.add(
        extrude(
          [
            [-0.27, 0],
            [0.25, 0],
            [0.25, 0.5],
            [0.12, 0.58],
            [-0.12, 0.62],
            [-0.2, 1.12],
            [-0.32, 1.12],
          ],
          [d * 1.04, 0, 0],
          0.045,
          rot(0, 90, 0),
          0.012,
        ),
        { m: P.woodDark, k: 0.006 },
      );
      s.add(sphere([d * 1.04, 1.16, 0.26], 0.06), { m: P.woodDark, k: 0.01 });
    });
    return s;
  },
  shelf1: () => {
    const s = mk(0.038, 3200);
    const r = rng(5);
    s.add(
      planks(
        cut(box([0, 1.15, 0], [1.02, 1.2, 0.27], 0.02), box([0, 1.15, 0.12], [0.93, 1.08, 0.27], 0.01)),
        x => x,
        0.4,
        0.01,
      ),
      { m: P.woodDark, k: 0.004 },
    );
    s.sub(box([0, 1.15, 0.12], [0.93, 1.08, 0.27], 0.01), { m: INK, k: 0.004 });
    for (let L = 0; L < 4; L++) {
      const y = 0.12 + L * 0.53;
      s.add(box([0, y, 0.03], [0.95, 0.028, 0.24], 0.006), { m: P.wood, k: 0.004 });
      let x = -0.88;
      while (x < 0.85) {
        const w = 0.036 + r() * 0.035,
          h = 0.15 + r() * 0.08;
        if (r() < 0.14) {
          x += 0.12;
          continue;
        }
        s.add(
          box([x + w, y + 0.03 + h, 0.02 + r() * 0.05], [w * 0.9, h, 0.15], 0.012, rot(0, 0, r() < 0.15 ? 14 : 0)),
          {
            m: [P.red, P.leather, P.teal, P.ochre, P.indigo, P.leatherDark, P.linenDirty][Math.floor(r() * 7)],
            k: 0.002,
          },
        );
        x += w * 2 + 0.012;
      }
    }
    s.add(box([0, 2.38, 0], [1.1, 0.055, 0.32], 0.02), { m: P.woodDark, k: 0.006 });
    cand(s, [0.6, 2.43, 0.05], 0.16, 0.045);
    cand(s, [0.45, 2.43, 0.0], 0.09, 0.04);
    return s;
  },
  lectern1: () => {
    const s = mk(0.026, 1700);
    s.add(cone([0, 0, 0], [0, 0.1, 0], 0.3, 0.22, 0.02), { m: P.woodDark, k: 0.02 });
    s.add(
      warp(
        cone([0, 0.08, 0], [0, 0.95, 0], 0.075, 0.06, 0.01),
        (x, y, z) => 0.012 * Math.sin(Math.atan2(z, x) * 3 + y * 14),
        0.02,
        0.8,
      ),
      { m: P.wood, k: 0.02 },
    );
    const M = rot(28, 0, 0);
    s.add(box([0, 1.05, 0.02], [0.34, 0.03, 0.26], 0.01, M), { m: P.woodDark, k: 0.02 });
    s.both(d => {
      s.add(
        smooth(
          0.02,
          box([d * 0.13, 1.1, 0.02], [0.135, 0.022, 0.19], 0.01, rot(28, 0, d * 8)),
          ellipsoid([d * 0.09, 1.115, 0.02], [0.09, 0.022, 0.18], M),
        ),
        { m: P.linen, k: 0.004 },
      );
      for (let i = 0; i < 5; i++)
        s.paint(
          limb([d * 0.05, 1.18 - i * 0.026, -0.08 + i * 0.05], [d * 0.21, 1.16 - i * 0.026, -0.08 + i * 0.05], 0.0085),
          P.black,
          0.006,
        );
    });
    s.add(box([0, 1.08, 0.025], [0.29, 0.012, 0.21], 0.006, M), { m: P.red, k: 0.003 });
    cand(s, [0.36, 1.08, -0.08], 0.13, 0.036);
    return s;
  },
  coffinstash: () => {
    const s = mk(0.036, 2800);
    const poly: V2[] = [
      [-0.32, 0],
      [0.32, 0],
      [0.52, 1.15],
      [0.34, 1.9],
      [-0.34, 1.9],
      [-0.52, 1.15],
    ];
    const M = rot(-14, 0, 0);
    s.add(
      planks(
        cut(
          extrude(poly, [0, 0, 0], 0.24, M, 0.01),
          extrude(
            poly.map(([x, y]) => [x * 0.86, y * 0.92 + 0.07] as V2),
            [0, 0.02, 0.12],
            0.24,
            M,
            0.01,
          ),
        ),
        x => x,
        0.2,
        0.012,
      ),
      { m: P.wood, k: 0.004 },
    );
    s.sub(
      extrude(
        poly.map(([x, y]) => [x * 0.86, y * 0.92 + 0.07] as V2),
        [0, 0.02, 0.12],
        0.24,
        M,
        0.01,
      ),
      { m: mat('4a1f24', { rough: 0.95, vary: 0.3, wear: 0.3 }), k: 0.004 },
    );
    s.add(
      planks(extrude(poly, [0.85, 0.05, 0.05], 0.036, rot(-12, 24, -9), 0.01), x => x, 0.2, 0.012),
      { m: P.woodDark, k: 0.004 },
    );
    s.add(rough(box([-0.05, 0.2, 0.08], [0.24, 0.12, 0.12], 0.03), 0.03, 6), { m: P.leather, k: 0.01 });
    s.add(limb([0.2, 0.15, 0.06], [0.1, 1.25, -0.2], 0.026), { m: P.steel, k: 0.004 });
    s.add(sphere([-0.12, 0.45, 0.02], 0.1), { m: P.bronze, k: 0.006 });
    s.add(limb([-0.27, 0.2, 0.05], [-0.2, 0.95, -0.12], 0.03), { m: P.wood, k: 0.004 });
    for (const [x, z, h] of [
      [-0.55, 0.2, 0.2],
      [-0.42, 0.36, 0.11],
      [0.5, 0.4, 0.16],
    ])
      cand(s, [x, 0, z], h, 0.048);
    return s;
  },
  well1: () => {
    const s = mk(0.045, 2700);
    s.add(
      masonry(
        cut(cone([0, -0.1, 0], [0, 0.75, 0], 0.72, 0.68, 0.04), cone([0, -0.2, 0], [0, 1, 0], 0.48, 0.48)),
        around([0, 0, 0], 0.7),
        0.36,
        0.24,
        0.026,
        { gap: 0.05 },
      ),
      { m: P.stone, k: 0.01 },
    );
    s.add(cone([0, 0.1, 0], [0, 0.3, 0], 0.5, 0.5), { m: INK, k: 0 });
    s.both(d => s.add(beam([d * 0.62, 0.55, 0], [d * 0.55, 2.0, 0], 0.062), { m: P.woodDark, k: 0.01 }));
    s.add(limb([-0.7, 1.55, 0], [0.78, 1.55, 0], 0.062), { m: P.wood, k: 0.01 });
    s.add(limb([0.78, 1.55, 0], [0.78, 1.32, 0.14], 0.03), { m: P.iron, k: 0.006 });
    s.add(limb([0, 1.5, 0.06], [0, 1.0, 0.06], 0.024), { m: rope, k: 0.004 });
    s.add(cone([0, 0.75, 0.06], [0, 1.0, 0.06], 0.13, 0.16, 0.012), { m: P.wood, k: 0.004 });
    s.add(
      shingles(
        extrude(
          [
            [-0.85, 1.95],
            [0.85, 1.95],
            [0, 2.6],
          ],
          [0, 0, 0],
          0.62,
          rot(0, 90, 0),
          0.02,
        ),
        (x, _y, z) => [x, Math.abs(z) * 1.2],
        0.26,
        0.22,
        0.03,
      ),
      { m: slate, k: 0.01 },
    );
    mossy(s, [0.4, 0.15, 0.4], [0.6, 0.4, 0.6], 0.15);
    return s;
  },
  bellheap: () => {
    const s = mk(0.045, 3000);
    bell(s, [0, 0.02, 0], 0.72, P.bronze, rot(0, 0, 7));
    bell(s, [0.75, 0.28, 0.35], 0.5, P.bronze, rot(88, 30, 0));
    bell(s, [-0.65, 0.2, 0.4], 0.42, P.verdigris, rot(-70, -40, 0), false);
    s.sub(
      tube(
        [
          [0.2, 0.1, 0.42],
          [0.12, 0.35, 0.36],
          [0.2, 0.6, 0.27],
        ],
        [0.032, 0.026, 0.02],
      ),
      { m: INK, k: 0.01 },
    );
    s.add(limb([-0.3, 0.05, 0.75], [0.35, 0.15, 0.85], 0.045), { m: P.iron, k: 0.01 });
    s.add(sphere([0.4, 0.15, 0.86], 0.12), { m: P.iron, k: 0.02 });
    return s;
  },
  palisade1: () => {
    const s = mk(0.055, 1900);
    const r = rng(8);
    for (let i = 0; i < 8; i++) {
      const z = -1.02 + i * 0.29,
        h = 2.35 + r() * 0.45,
        l = (r() - 0.5) * 0.12;
      s.add(rough(cone([0, -0.3, z], [l, h - 0.28, z + l * 0.5], 0.155, 0.145, 0.01), 0.03, 5, i), {
        m: i % 3 ? P.woodDark : P.wood,
        k: 0.01,
      });
      s.add(cone([l, h - 0.3, z + l * 0.5], [l, h, z + l * 0.5], 0.145, 0.03, 0.01), { m: P.wood, k: 0.01 });
    }
    s.add(limb([-0.16, 0.8, -1.12], [-0.16, 0.85, 1.12], 0.065), { m: P.woodDark, k: 0.01 });
    s.add(limb([-0.16, 1.75, -1.12], [-0.16, 1.7, 1.12], 0.065), { m: P.woodDark, k: 0.01 });
    return s;
  },
};
function cage(open: boolean): Sculpt {
  const s = mk(0.034, 2600);
  const M = rot(0, 0, 0);
  void M;
  s.add(
    planks(box([0, 0.12, 0], [0.7, 0.06, 0.7], 0.01), x => x, 0.23, 0.014),
    { m: P.woodDark, k: 0.004 },
  );
  s.add(
    planks(box([0, 1.72, 0], [0.72, 0.055, 0.72], 0.01), x => x, 0.23, 0.014),
    { m: P.woodDark, k: 0.004 },
  );
  for (let i = 0; i < 6; i++) {
    const t = -0.62 + i * 0.248;
    for (const d of [-1, 1]) {
      if (!(open && d === 1)) s.add(limb([t, 0.12, d * 0.64], [t, 1.72, d * 0.64], 0.026), { m: P.iron, k: 0.003 });
      s.add(limb([d * 0.64, 0.12, t], [d * 0.64, 1.72, t], 0.026), { m: P.iron, k: 0.003 });
      if (open && d === 1)
        s.add(
          limb(
            [0.68 + (t + 0.62) * 0.55, 0.12, 0.7 + (t + 0.62) * 0.95],
            [0.68 + (t + 0.62) * 0.55, 1.72, 0.7 + (t + 0.62) * 0.95],
            0.026,
          ),
          { m: P.iron, k: 0.003 },
        );
    }
  }
  for (const d of [-1, 1]) {
    if (!(open && d === 1)) s.add(limb([-0.65, 0.92, d * 0.64], [0.65, 0.92, d * 0.64], 0.03), { m: P.iron, k: 0.004 });
    s.add(limb([d * 0.64, 0.92, -0.65], [d * 0.64, 0.92, 0.65], 0.03), { m: P.iron, k: 0.004 });
  }
  if (!open) {
    const c = mat('6a5a44', { rough: 0.95, vary: 0.3, wear: 0.3 });
    s.add(
      smooth(
        0.08,
        ellipsoid([0, 0.45, -0.1], [0.24, 0.28, 0.24]),
        ellipsoid([0, 0.72, 0.0], [0.2, 0.18, 0.17]),
        limb([0.15, 0.3, 0.05], [0.18, 0.58, 0.3], 0.085, 0.07),
        limb([-0.15, 0.3, 0.05], [-0.18, 0.58, 0.3], 0.085, 0.07),
        limb([0.18, 0.58, 0.3], [0.14, 0.2, 0.38], 0.07, 0.055),
        limb([-0.18, 0.58, 0.3], [-0.14, 0.2, 0.38], 0.07, 0.055),
      ),
      { m: c, k: 0.02 },
    );
    s.add(sphere([0, 0.98, 0.1], 0.115), { m: P.skinPale, k: 0.03 });
    s.add(ellipsoid([0, 1.03, 0.07], [0.122, 0.1, 0.122]), { m: P.hairBrown, k: 0.01 });
    s.add(limb([0.19, 0.75, 0.05], [0.12, 0.62, 0.36], 0.05), { m: c, k: 0.02 });
    s.add(limb([-0.19, 0.75, 0.05], [-0.12, 0.62, 0.36], 0.05), { m: c, k: 0.02 });
  }
  s.add(torus([0, 1.86, 0], 0.1, 0.034, rot(90, 0, 0)), { m: P.iron, k: 0.006 });
  return s;
}
function chest(open: boolean): Sculpt {
  const s = mk(0.028, 1900);
  const w = P.wood,
    ir = P.iron;
  const body = box([0, 0.24, 0], [0.5, 0.24, 0.32], 0.015);
  s.add(
    planks(open ? cut(body, box([0, 0.36, 0], [0.44, 0.24, 0.26], 0.01)) : body, (_x, y) => y, 0.15, 0.012),
    { m: w, k: 0.004 },
  );
  const M = open ? rot(-105, 0, 0) : rot(0, 0, 0);
  const h: V3 = [0, 0.48, -0.32];
  const g = (x: number, y: number, z: number): V3 => add(h, R.apply3(M, [x, y, z + 0.32]));
  const lid = inter(cone([-0.5, 0.45, 0], [0.5, 0.45, 0], 0.33, 0.33, 0.015), box([0, 0.75, 0], [0.6, 0.27, 0.5]));
  const lidS = open ? cut(lid, cone([-0.44, 0.45, 0], [0.44, 0.45, 0], 0.27, 0.27)) : lid;
  const place = (a: ReturnType<typeof box>) => (open ? move(move(a, [0, -0.48, 0.32]), h, M) : a);
  s.add(
    planks(place(lidS), (_x, y, z) => y + z, 0.15, 0.01),
    { m: w, k: 0.004 },
  );
  for (const x of [-0.4, 0, 0.4]) {
    s.add(box([x, 0.24, 0], [0.045, 0.25, 0.335], 0.008), { m: ir, k: 0.003 });
    s.add(
      place(
        cut(
          inter(
            cone([x - 0.045, 0.45, 0], [x + 0.045, 0.45, 0], 0.345, 0.345, 0.005),
            box([0, 0.76, 0], [0.6, 0.28, 0.5]),
          ),
          cone([-0.6, 0.45, 0], [0.6, 0.45, 0], 0.3, 0.3),
        ),
      ),
      { m: ir, k: 0.003 },
    );
  }
  if (open) {
    s.sub(box([0, 0.36, 0], [0.44, 0.2, 0.26], 0.01), { m: INK, k: 0.003 });
    s.add(rough(ellipsoid([0, 0.2, 0], [0.4, 0.13, 0.22]), 0.05, 14), { m: P.gold, k: 0.01 });
  } else {
    s.add(box([0, 0.45, 0.35], [0.075, 0.085, 0.03], 0.012), { m: P.bronze, k: 0.004 });
    s.sub(sphere([0, 0.45, 0.39], 0.02), { m: INK, k: 0.003 });
  }
  s.add(box([0, 0.03, 0], [0.54, 0.04, 0.36], 0.01), { m: ir, k: 0.004 });
  void g;
  return s;
}
function sarco(open: boolean): Sculpt {
  const s = mk(0.038, 2900);
  s.add(box([0, 0.07, 0], [0.62, 0.1, 1.2], 0.02), { m: P.stoneDark, k: 0.01 });
  const b = box([0, 0.42, 0], [0.5, 0.33, 1.08], 0.02);
  s.add(open ? cut(b, box([0, 0.6, 0], [0.38, 0.4, 0.95], 0.02)) : b, { m: P.stone, k: 0.01 });
  if (open) s.sub(box([0, 0.6, 0], [0.38, 0.4, 0.95], 0.02), { m: INK, k: 0.004 });
  s.both(d => {
    for (let i = 0; i < 4; i++)
      s.sub(
        union(
          box([d * 0.52, 0.38, -0.75 + i * 0.5], [0.06, 0.15, 0.16], 0.02),
          sphere([d * 0.53, 0.53, -0.75 + i * 0.5], 0.14),
        ),
        { m: carved, k: 0.01 },
      );
  });
  s.sub(union(box([0, 0.38, 1.1], [0.24, 0.15, 0.06], 0.02)), { m: carved, k: 0.01 });
  const M = open ? rot(4, 21, 0) : rot();
  const o: V3 = open ? [0.52, -0.02, 0.1] : [0, 0, 0];
  const g = (x: number, y: number, z: number): V3 => add(o, R.apply3(M, [x, y, z]));
  s.add(box(g(0, 0.81, 0), [0.56, 0.065, 1.15], 0.02, M), { m: P.stone, k: 0.01 });
  const f = P.stoneWarm;
  s.add(R.folds(ellipsoid(g(0, 0.88, 0.32), [0.23, 0.13, 0.66], M), 9, 0.014), { m: f, k: 0.03 });
  s.add(ellipsoid(g(0, 0.93, -0.32), [0.21, 0.13, 0.25], M), { m: f, k: 0.05 });
  s.add(ellipsoid(g(0, 0.97, -0.72), [0.11, 0.11, 0.13], M), { m: f, k: 0.03 });
  s.add(box(g(0, 0.88, -0.76), [0.24, 0.05, 0.17], 0.03, M), { m: f, k: 0.02 });
  s.both(d => {
    s.add(limb(g(d * 0.21, 0.94, -0.45), g(d * 0.17, 1.0, -0.12), 0.062, 0.052), { m: f, k: 0.03 });
    s.add(limb(g(d * 0.17, 1.0, -0.12), g(d * 0.015, 1.06, -0.32), 0.05, 0.04), { m: f, k: 0.02 });
  });
  s.add(limb(g(0, 1.05, -0.36), g(0, 0.98, 0.5), 0.036, 0.026), { m: P.stoneDark, k: 0.01 });
  s.add(limb(g(-0.1, 1.05, -0.16), g(0.1, 1.05, -0.16), 0.028), { m: P.stoneDark, k: 0.01 });
  s.ground = true;
  mossy(s, [0.4, 0.1, 0.8], [0.5, 0.2, 0.5], 0.12);
  return s;
}
for (const [k, f] of [
  ['cage1', cage],
  ['cage1o', cage],
  ['chest1', chest],
  ['chest1o', chest],
  ['sarco1', sarco],
  ['sarco1o', sarco],
] as const)
  (MODELS[k] as any).deps = f.toString();
for (const k of ['belltower', 'bellshrine', 'bellheap'])
  (MODELS[k] as any).deps = bell.toString() + bellShape.toString();
void fbm;
void lathe;
