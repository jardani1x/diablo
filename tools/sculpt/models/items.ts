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
  cut,
  torus,
  mat,
  rough,
  extrude,
  lathe,
  Mat,
  smooth,
  warp,
} from '../sdf.ts';
import { planks, skullAt, longbone, rock, beam } from '../kit.ts';
import * as R from '../rig.ts';
import { P, Q } from '../palette.ts';
import { W, A, oldBone } from '../arsenal.ts';
const mk = (cell: number, tris: number) => {
  const s = new Sculpt('');
  s.cell = cell;
  s.tris = tris;
  s.fine = 0.45;
  return s;
};
const add = v.add;
const INK = R.INK;
const G = (h: string, g = 0.8) => mat(h, { rough: 0.6, glow: g, vary: 0.25, wear: 0 });
const sunG = G('ffc552', 0.95);
const grip = (s: Sculpt, y0: number, y1: number, r: number, m: Mat = P.leatherDark) => {
  s.add(
    warp(limb([0, y0, 0], [0, y1, 0], r, r * 0.92), (_x, y) => -0.0035 * Math.sin(y * 150), 0.005, 0.8),
    { m, k: 0.004 },
  );
};
const haft = (s: Sculpt, y0: number, y1: number, r: number, m: Mat = P.wood) =>
  s.add(rough(limb([0, y0, 0], [0, y1, 0], r, r * 0.92), 0.004, 14), { m, k: 0.004 });
const mirrorPoly = (h: V2[]): V2[] => [
  ...h,
  ...h
    .slice()
    .reverse()
    .filter(p => Math.abs(p[0]) > 1e-4)
    .map(p => [-p[0], p[1]] as V2),
];
const blade = (s: Sculpt, half: V2[], th: number, m: Mat, bevel = 0.03, c: V3 = [0, 0, 0]) =>
  s.add(extrude(mirrorPoly(half), c, th, undefined, 0.002, bevel), { m, k: 0 });
const flame = (s: Sculpt, p: V3, h: number, r: number) => {
  const k = R.candle(p, h, r);
  s.add(k.wax, { m: P.wax, k: 0.005 });
  s.add(k.flame, { m: P.flame, k: 0 });
};
const bellHead = (s: Sculpt, c: V3, q: number, M = rot(), m = P.bronze) => {
  s.add(
    cut(
      lathe(
        [
          [0, 0.9 * q],
          [0.24 * q, 0.86 * q],
          [0.36 * q, 0.6 * q],
          [0.45 * q, 0.25 * q],
          [0.62 * q, 0],
          [0.6 * q, -0.06 * q],
          [0, -0.06 * q],
        ],
        c,
        M,
      ),
      lathe(
        [
          [0, 0.65 * q],
          [0.26 * q, 0.5 * q],
          [0.36 * q, 0.2 * q],
          [0.5 * q, -0.1 * q],
          [0, -0.1 * q],
        ],
        c,
        M,
      ),
    ),
    { m, k: 0.004 },
  );
  for (const [y, r] of [
    [0.06, 0.59],
    [0.3, 0.45],
    [0.68, 0.35],
  ])
    s.add(torus(add(c, R.apply3(M, [0, y * q, 0])), r * q, 0.016 + q * 0.012, M), { m: P.gold, k: 0.004 });
  s.add(sphere(add(c, R.apply3(M, [0, -0.02 * q, 0])), 0.12 * q), { m: P.iron, k: 0.004 });
};

const cl = (h: string, r = 0.95) => mat(h, { rough: r, vary: 0.35, wear: 0.4 });
// ---------------------------------------------------------------- relics of the saints, phials, coin
const relics: Record<string, () => Sculpt> = {
  tooth: () => {
    const s = mk(0.0105, 700);
    s.add(
      smooth(
        0.02,
        ellipsoid([0, 0.07, 0], [0.07, 0.065, 0.055]),
        limb([0.035, 0.03, 0], [0.045, -0.12, 0], 0.034, 0.012),
        limb([-0.035, 0.03, 0], [-0.03, -0.13, 0], 0.034, 0.012),
      ),
      { m: oldBone, k: 0 },
    );
    s.sub(sphere([0, 0.14, 0.02], 0.026), { m: oldBone, k: 0.015 });
    s.add(torus([0, 0.025, 0], 0.072, 0.0125), { m: Q.oldGold, k: 0.003 });
    return s;
  },
  eye: () => {
    const s = mk(0.0105, 700);
    s.add(sphere([0, 0, 0], 0.1), { m: mat('a59c88', { rough: 0.15, vary: 0.25, wear: 0 }), k: 0 });
    s.paint(sphere([0, 0, 0.1], 0.052), G('3f8f86', 0.25), 0.004);
    s.paint(sphere([0, 0, 0.1], 0.024), INK, 0.003);
    s.add(torus([0, 0, 0], 0.108, 0.0125, rot(12, 0, 24)), { m: Q.oldGold, k: 0.002 });
    s.add(limb([0, 0, -0.09], [0.02, -0.05, -0.16], 0.02, 0.012), {
      m: mat('4a1114', { rough: 0.35, vary: 0.4, wear: 0.2 }),
      k: 0.012,
    });
    return s;
  },
  finger: () => {
    const s = mk(0.0105, 700);
    s.add(longbone([-0.09, -0.06, 0], [0.09, 0.06, 0], 0.045), { m: oldBone, k: 0 });
    s.add(torus([0, 0, 0], 0.045, 0.0165, rot(0, 0, -56)), { m: Q.oldGold, k: 0.003 });
    s.paint(torus([0.02, 0.014, 0], 0.05, 0.008, rot(0, 0, -56)), P.red, 0.003);
    return s;
  },
  tongue: () => {
    const s = mk(0.0105, 700);
    s.add(
      smooth(
        0.02,
        tube(
          [
            [0, -0.12, 0.02],
            [0, -0.02, 0.05],
            [0, 0.08, 0.02],
          ],
          [0.045, 0.055, 0.045],
        ),
        ellipsoid([0, -0.11, 0.03], [0.055, 0.045, 0.024]),
      ),
      { m: mat('4a1114', { rough: 0.35, vary: 0.4, wear: 0.2 }), k: 0 },
    );
    s.sub(limb([0, -0.13, 0.08], [0, 0.03, 0.11], 0.009), { m: P.black, k: 0.004 });
    s.add(cone([0, 0.08, 0.02], [0, 0.13, 0.0], 0.055, 0.06, 0.008), { m: Q.oldGold, k: 0.004 });
    s.add(torus([0, 0.155, 0], 0.024, 0.0095, rot(90, 0, 0)), { m: Q.oldGold, k: 0.003 });
    return s;
  },
  heart: () => {
    const s = mk(0.0105, 800);
    s.add(
      smooth(
        0.03,
        ellipsoid([0.035, 0.03, 0], [0.07, 0.075, 0.055]),
        ellipsoid([-0.035, 0.03, 0], [0.065, 0.07, 0.055]),
        limb([0, 0, 0], [0.01, -0.11, 0.01], 0.065, 0.02),
      ),
      { m: mat('4d0d10', { rough: 0.25, vary: 0.4, wear: 0.2, glow: 0.08 }), k: 0 },
    );
    s.add(
      tube(
        [
          [0.02, 0.08, 0],
          [0.03, 0.14, 0],
          [0.07, 0.16, 0],
        ],
        [0.02, 0.0175, 0.0145],
      ),
      { m: mat('4a1114', { rough: 0.35, vary: 0.4, wear: 0.2 }), k: 0.01 },
    );
    s.add(
      tube(
        [
          [-0.02, 0.08, 0],
          [-0.035, 0.15, 0],
        ],
        [0.018, 0.0145],
      ),
      { m: mat('4a1114', { rough: 0.35, vary: 0.4, wear: 0.2 }), k: 0.01 },
    );
    for (let i = 0; i < 3; i++)
      s.add(limb([-0.1 + i * 0.05, 0.1 - i * 0.02, 0.09], [-0.01 + i * 0.015, 0.0 - i * 0.02, 0.03], 0.0095), {
        m: P.steel,
        k: 0.002,
      });
    return s;
  },
  rib: () => {
    const s = mk(0.0105, 700);
    s.add(
      tube(
        [
          [-0.1, -0.08, 0],
          [-0.11, 0.03, 0.02],
          [-0.03, 0.12, 0.03],
          [0.08, 0.09, 0.01],
          [0.12, -0.03, 0],
        ],
        [0.026, 0.024, 0.022, 0.02, 0.014],
        6,
      ),
      { m: oldBone, k: 0 },
    );
    s.add(sphere([-0.1, -0.085, 0], 0.032), { m: oldBone, k: 0.01 });
    for (let i = 0; i < 3; i++)
      s.add(torus([-0.055 + i * 0.022, 0.105 + i * 0.008, 0.03], 0.027, 0.0105, rot(0, 0, 60 - i * 16)), {
        m: Q.oldGold,
        k: 0.002,
      });
    s.add(sphere([0.12, -0.05, 0], 0.017), { m: mat('4a1114', { rough: 0.35, vary: 0.4, wear: 0.2 }), k: 0.004 });
    return s;
  },
  skull: () => {
    const s = mk(0.0105, 900);
    skullAt(s, [0, 0, 0], 1.2, 0, oldBone);
    s.add(torus([0, 0.055, -0.01], 0.1, 0.0115, rot(8, 0, 0)), { m: Q.oldGold, k: 0.003 });
    return s;
  },
};
/** A stoppered phial: something dark that moves, in a cage of metal. */
const flask = (h: string, shape: V2[], m: Mat) => {
  const s = mk(0.0105, 1100);
  const w = Math.max(...shape.map(p => p[0]));
  s.add(lathe(shape), { m: mat(h, { rough: 0.08, glow: 0.38, vary: 0.35, wear: 0 }), k: 0 });
  s.add(cone([0, 0.07, 0], [0, 0.098, 0], 0.036, 0.038, 0.004), { m, k: 0.002 });
  s.add(cone([0, 0.095, 0], [0, 0.14, 0], 0.028, 0.023, 0.005), { m: P.leather, k: 0.002 });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.5;
    s.add(
      tube(
        [
          [Math.cos(a) * 0.034, 0.075, Math.sin(a) * 0.034],
          [Math.cos(a) * (w * 0.72), 0.02, Math.sin(a) * (w * 0.72)],
          [Math.cos(a) * w, -0.065, Math.sin(a) * w],
          [Math.cos(a) * w * 0.7, -0.14, Math.sin(a) * w * 0.7],
        ],
        [0.0068, 0.0068, 0.0068, 0.0085],
        6,
      ),
      { m, k: 0.002 },
    );
  }
  s.add(torus([0, -0.143, 0], w * 0.66, 0.0095), { m, k: 0.002 });
  return s;
};
const misc: Record<string, () => Sculpt> = {
  item_red: () =>
    flask(
      'a3100f',
      [
        [0, -0.15],
        [0.05, -0.148],
        [0.098, -0.09],
        [0.1, -0.045],
        [0.07, 0.012],
        [0.032, 0.045],
        [0.03, 0.09],
        [0, 0.09],
      ],
      Q.brass,
    ),
  item_blue: () =>
    flask(
      '1e47b8',
      [
        [0, -0.15],
        [0.058, -0.15],
        [0.072, -0.12],
        [0.07, 0.0],
        [0.05, 0.035],
        [0.028, 0.055],
        [0.027, 0.09],
        [0, 0.09],
      ],
      Q.steel,
    ),
  item_gold: () => {
    const s = mk(0.0125, 900);
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4,
        r = Math.sqrt(i) * 0.036;
      const h = Math.max(0, 0.07 - r * 0.45);
      s.add(
        cone(
          [Math.cos(a) * r, h, Math.sin(a) * r],
          [Math.cos(a) * r + 0.004, h + 0.017, Math.sin(a) * r],
          0.045,
          0.045,
          0.004,
        ),
        { m: Q.oldGold, k: 0.001 },
      );
    }
    s.ground = true;
    return s;
  },
  item_life: () => {
    const s = mk(0.014, 500);
    s.add(smooth(0.02, sphere([0, 0.1, 0], 0.075), limb([0, 0.1, 0], [0.01, 0.26, 0], 0.055, 0.01)), {
      m: G('e8322a', 0.9),
      k: 0,
    });
    return s;
  },
  item_mana: () => {
    const s = mk(0.014, 500);
    s.add(smooth(0.02, sphere([0, 0.1, 0], 0.07), limb([0, 0.1, 0], [0.01, 0.25, 0], 0.05, 0.01)), {
      m: G('3a74ff', 0.9),
      k: 0,
    });
    return s;
  },
  // keepsakes: small things that were somebody's
  item_keep1: () => {
    const s = mk(0.0105, 700);
    const M = rot(14, 0, 8);
    s.add(
      lathe(
        [
          [0, -0.018],
          [0.075, -0.018],
          [0.098, 0.0],
          [0.092, 0.018],
          [0.07, 0.01],
          [0, 0.008],
        ],
        [0, 0, 0],
        rot(76, 0, 8),
      ),
      { m: mat('8f7a52', { rough: 0.35, vary: 0.35, wear: 0.5 }), k: 0 },
    );
    for (const [x, y] of [
      [-0.024, 0.022],
      [0.024, 0.022],
      [-0.024, -0.022],
      [0.024, -0.022],
    ])
      s.sub(sphere([x, y, 0.012], 0.0125), { m: INK, k: 0.002 });
    s.add(
      tube(
        [
          [-0.024, 0.022, 0.012],
          [0, 0, 0.024],
          [0.03, -0.03, 0.02],
          [0.05, -0.1, 0.03],
          [0.02, -0.15, 0.02],
        ],
        [0.007, 0.007, 0.006, 0.006, 0.004],
      ),
      { m: P.red, k: 0.001 },
    );
    void M;
    return s;
  },
  item_keep2: () => {
    const s = mk(0.0135, 1000);
    const c = mat('7d6a48', { rough: 0.98, vary: 0.4, wear: 0.4 }),
      d = mat('5a2320', { rough: 0.98, vary: 0.4, wear: 0.4 });
    s.add(rough(ellipsoid([0, 0.2, 0], [0.085, 0.095, 0.075]), 0.006, 20), { m: c, k: 0 });
    s.add(rough(cone([0, -0.12, 0], [0, 0.12, 0], 0.13, 0.05, 0.02), 0.008, 14), { m: d, k: 0.006 });
    s.both(q => {
      s.add(limb([q * 0.05, 0.09, 0], [q * 0.17, -0.02, 0.02], 0.034, 0.03), { m: d, k: 0.012 });
      s.add(sphere([q * 0.18, -0.03, 0.02], 0.032), { m: c, k: 0.006 });
      s.add(limb([q * 0.05, -0.1, 0], [q * 0.06, -0.27, 0.01], 0.034, 0.038), { m: c, k: 0.01 });
    });
    s.add(sphere([0.032, 0.215, 0.07], 0.016), { m: P.black, k: 0 });
    s.both(q => {
      s.add(limb([-0.032 - 0.014, 0.215 - q * 0.014, 0.073], [-0.032 + 0.014, 0.215 + q * 0.014, 0.073], 0.005), {
        m: P.black,
        k: 0,
      });
    });
    for (let i = 0; i < 9; i++) {
      const a = -1.5 + i * 0.375;
      s.add(
        limb(
          [Math.sin(a) * 0.07, 0.24 + Math.cos(a) * 0.05, 0],
          [Math.sin(a) * 0.13, 0.2 + Math.cos(a) * 0.06, 0.01],
          0.012,
          0.006,
        ),
        { m: mat('6a3f1c', { rough: 0.95, vary: 0.4, wear: 0.2 }), k: 0.004 },
      );
    }
    s.add(torus([0, 0.115, 0], 0.052, 0.011), { m: P.linen, k: 0.004 });
    return s;
  },
  item_keep3: () => {
    const s = mk(0.0135, 1000);
    s.add(limb([0, -0.4, 0], [0, 0.4, 0], 0.036, 0.042), {
      m: mat('8a6a36', { rough: 0.6, vary: 0.4, wear: 0.5 }),
      k: 0,
    });
    s.sub(limb([0, 0.33, 0], [0, 0.46, 0], 0.026), { m: INK, k: 0.004 });
    s.sub(box([0, 0.27, 0.045], [0.014, 0.022, 0.02], 0.003), { m: INK, k: 0.004 });
    for (let i = 0; i < 6; i++) s.sub(sphere([0, 0.1 - i * 0.075, 0.04], 0.0125), { m: INK, k: 0.004 });
    for (const y of [0.2, 0.155, -0.36]) s.add(torus([0, y, 0], 0.042, 0.0095), { m: P.red, k: 0.003 });
    s.add(
      tube(
        [
          [0.03, 0.2, 0.02],
          [0.08, 0.1, 0.03],
          [0.05, -0.02, 0.04],
          [0.09, -0.12, 0.03],
        ],
        [0.013, 0.015, 0.014, 0.006],
      ),
      { m: P.red, k: 0.002 },
    );
    return s;
  },
  item_nail: () => {
    const s = mk(0.0135, 900);
    s.add(
      rough(
        extrude(
          mirrorPoly([
            [0.03, 0.34],
            [0.026, -0.1],
            [0.018, -0.3],
            [0, -0.44],
          ]),
          [0, 0, 0],
          0.028,
          undefined,
          0.003,
          0.012,
        ),
        0.004,
        20,
      ),
      { m: P.iron, k: 0 },
    );
    s.add(rough(cone([0, 0.33, 0], [0, 0.375, 0], 0.075, 0.09, 0.008), 0.006, 18), { m: P.iron, k: 0.006 });
    s.add(sphere([0, 0.38, 0], 0.035), { m: P.rust, k: 0.02 });
    s.paint(box([0, -0.36, 0], [0.08, 0.14, 0.08]), G('ff6a24', 0.9), 0.05);
    return s;
  },
  // monsters bring their own
  wpn_fork: () => {
    const s = mk(0.0165, 850);
    haft(s, -0.85, 0.72, 0.021);
    s.add(cone([0, 0.68, 0], [0, 0.8, 0], 0.03, 0.022, 0.004), { m: P.iron, k: 0.004 });
    s.add(
      tube(
        [
          [-0.13, 0.94, 0],
          [-0.11, 0.85, 0],
          [0, 0.8, 0],
          [0.11, 0.85, 0],
          [0.13, 0.94, 0],
        ],
        [0.013, 0.016, 0.02, 0.016, 0.013],
      ),
      { m: P.rust, k: 0.004 },
    );
    for (const x of [-0.13, 0, 0.13])
      s.add(
        tube(
          [
            [x, x ? 0.93 : 0.8, 0],
            [x * 1.02, 1.08, 0.012],
            [x, 1.26, 0],
          ],
          [0.014, 0.012, 0.002],
        ),
        { m: P.rust, k: 0.003 },
      );
    return s;
  },
  wpn_rustsword: () => {
    const s = mk(0.0125, 650);
    s.add(
      rough(
        extrude(
          mirrorPoly([
            [0.03, 0.09],
            [0.028, 0.66],
            [0, 0.78],
          ]),
          [0, 0, 0],
          0.014,
          undefined,
          0.002,
          0.03,
        ),
        0.008,
        24,
      ),
      { m: P.rust, k: 0 },
    );
    s.add(limb([-0.09, 0.09, 0], [0.09, 0.085, 0], 0.017), { m: P.rust, k: 0.005 });
    grip(s, 0.075, -0.09, 0.0175);
    s.add(sphere([0, -0.11, 0], 0.026), { m: P.rust, k: 0.004 });
    return s;
  },
  wpn_bonebow: () => {
    const s = mk(0.0145, 800);
    for (const d of [1, -1]) {
      s.add(longbone([0, d * 0.05, 0], [0, d * 0.34, -0.03], 0.024), { m: P.boneOld, k: 0.004 });
      s.add(longbone([0, d * 0.33, -0.03], [0, d * 0.58, -0.15], 0.0195), { m: P.boneOld, k: 0.004 });
      s.add(torus([0, d * 0.335, -0.03], 0.024, 0.0125), { m: P.leatherDark, k: 0.003 });
      s.add(limb([0, d * 0.57, -0.15], [0, 0, -0.155], 0.0108), { m: P.linen, k: 0.001 });
    }
    grip(s, 0.07, -0.07, 0.024);
    s.meta.hand = 'L';
    return s;
  },
  wpn_candlestaff: () => {
    const s = mk(0.0165, 850);
    haft(s, -0.75, 0.72, 0.021, P.woodDark);
    s.add(cone([0, 0.72, 0], [0, 0.76, 0], 0.045, 0.09, 0.008), { m: P.iron, k: 0.006 });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      flame(
        s,
        [Math.cos(a) * 0.05 * (i ? 1 : 0), 0.75, Math.sin(a) * 0.05 * (i ? 1 : 0)],
        0.09 + (i % 3) * 0.045,
        0.024,
      );
    }
    s.add(
      tube(
        [
          [0.05, 0.75, 0.04],
          [0.06, 0.66, 0.045],
          [0.05, 0.6, 0.04],
        ],
        [0.018, 0.0145, 0.0125],
      ),
      { m: P.wax, k: 0.004 },
    );
    return s;
  },
  wpn_scourge: () => {
    const s = mk(0.0125, 700);
    grip(s, 0.18, -0.12, 0.019);
    s.add(torus([0, 0.18, 0], 0.022, 0.0125), { m: P.iron, k: 0.003 });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      const e: V3 = [Math.cos(a) * 0.09, 0.68 + (i % 2) * 0.05, Math.sin(a) * 0.09];
      s.add(
        tube(
          [
            [0, 0.18, 0],
            [Math.cos(a) * 0.045, 0.34, Math.sin(a) * 0.045],
            [Math.cos(a + 0.5) * 0.07, 0.52, Math.sin(a + 0.5) * 0.07],
            e,
          ],
          [0.0115, 0.0105, 0.0105, 0.0105],
        ),
        { m: P.leatherDark, k: 0.002 },
      );
      s.add(sphere(e, 0.021), { m: P.iron, k: 0.002 });
      s.add(limb(e, add(e, [0.0, 0.05, 0]), 0.012, 0.006), { m: P.boneOld, k: 0.002 });
    }
    return s;
  },
  wpn_hymnal: () => {
    const s = mk(0.0125, 800);
    s.both(d => {
      s.add(box([d * 0.105, 0.05, 0.03], [0.105, 0.145, 0.022], 0.006, rot(0, d * -14, 0)), { m: P.linen, k: 0.002 });
      s.add(box([d * 0.108, 0.05, 0.008], [0.115, 0.155, 0.011], 0.004, rot(0, d * -14, 0)), {
        m: P.leatherBlack,
        k: 0.002,
      });
      for (let i = 0; i < 5; i++)
        s.paint(box([d * 0.1, 0.14 - i * 0.045, 0.06], [0.075, 0.0065, 0.05], 0.002), i % 2 ? P.red : P.black, 0.003);
    });
    s.meta.hand = 'L';
    return s;
  },
  wpn_tollhammer: () => {
    const s = mk(0.0195, 950);
    haft(s, -0.55, 0.78, 0.03, P.woodDark);
    s.add(
      planks(box([0, 0.8, 0], [0.24, 0.13, 0.13], 0.014), (_x, y, z) => y + z, 0.12, 0.008),
      { m: P.wood, k: 0.004 },
    );
    s.both(d => s.add(box([d * 0.2, 0.8, 0], [0.034, 0.142, 0.142], 0.008), { m: P.iron, k: 0.003 }));
    for (let i = 0; i < 6; i++)
      s.add(torus([0.02, 0.62 - i * 0.05, 0.03], 0.03, 0.0125, rot(90, i & 1 ? 90 : 0, 0)), { m: P.iron, k: 0.002 });
    grip(s, 0.12, -0.14, 0.034);
    s.meta.grip2 = -0.4;
    return s;
  },
  wpn_pick: () => {
    const s = mk(0.0155, 700);
    haft(s, -0.4, 0.55, 0.022);
    s.add(
      tube(
        [
          [-0.28, 0.44, 0],
          [-0.12, 0.55, 0],
          [0, 0.57, 0],
          [0.12, 0.55, 0],
          [0.28, 0.44, 0],
        ],
        [0.012, 0.026, 0.034, 0.026, 0.012],
      ),
      { m: P.iron, k: 0.004 },
    );
    s.add(box([0, 0.55, 0], [0.036, 0.05, 0.034], 0.008), { m: P.iron, k: 0.008 });
    s.meta.grip2 = -0.28;
    return s;
  },
  wpn_giltglaive: () => {
    const s = mk(0.0165, 850);
    haft(s, -0.8, 0.8, 0.021, P.leatherBlack);
    s.add(
      extrude(
        [
          [-0.024, 0.8],
          [0.028, 0.8],
          [0.1, 0.98],
          [0.09, 1.16],
          [0.0, 1.36],
          [0.02, 1.14],
          [-0.04, 0.98],
        ],
        [0, 0, 0],
        0.02,
        undefined,
        0.002,
        0.05,
      ),
      { m: P.gold, k: 0 },
    );
    s.add(
      extrude(
        [
          [-0.02, 0.82],
          [-0.11, 0.93],
          [-0.03, 0.9],
        ],
        [0, 0, 0],
        0.0165,
      ),
      { m: P.gold, k: 0.004 },
    );
    s.add(sphere([0, 0.8, 0], 0.036), { m: sunG, k: 0.004 });
    s.meta.grip2 = -0.45;
    return s;
  },
  wpn_pike: () => {
    const s = mk(0.0165, 750);
    haft(s, -0.95, 1.0, 0.019, P.woodDark);
    blade(
      s,
      [
        [0.018, 1.0],
        [0.036, 1.08],
        [0, 1.27],
      ],
      0.016,
      P.steel,
      0.028,
    );
    s.add(limb([-0.07, 0.99, 0], [0.09, 0.97, 0], 0.0165, 0.012), { m: P.steelDark, k: 0.004 });
    s.add(R.folds(box([0.08, 0.78, 0], [0.075, 0.13, 0.0135], 0.006), 3, 0.01), { m: cl('4a5034'), k: 0.004 });
    s.meta.grip2 = -0.45;
    return s;
  },
  wpn_bonescythe: () => {
    const s = mk(0.0195, 1100);
    s.add(longbone([0, -0.75, 0], [0.02, 0.05, 0], 0.036), { m: P.boneOld, k: 0.004 });
    s.add(longbone([0.02, 0.0, 0], [-0.03, 0.78, 0], 0.034), { m: P.boneOld, k: 0.004 });
    s.add(
      extrude(
        [
          [-0.02, 0.0],
          [0.05, 0.05],
          [0.3, 0.12],
          [0.6, 0.02],
          [0.8, -0.22],
          [0.55, -0.1],
          [0.28, -0.01],
          [0.02, -0.07],
        ],
        [-0.02, 0.82, 0],
        0.024,
        undefined,
        0.003,
        0.05,
      ),
      { m: P.steelDark, k: 0 },
    );
    skullAt(s, [-0.03, 0.83, 0.02], 0.85, 0, P.bone);
    for (let i = 0; i < 4; i++) s.add(torus([0, -0.02 + i * 0.03, 0], 0.036, 0.0165), { m: P.leatherDark, k: 0.003 });
    s.meta.grip2 = -0.45;
    return s;
  },
  wpn_crozier: () => {
    const s = mk(0.0185, 1000);
    haft(s, -0.85, 0.85, 0.024, P.verdigris);
    s.add(
      tube(
        [
          [0, 0.85, 0],
          [0.0, 1.02, 0],
          [0.09, 1.16, 0],
          [0.22, 1.12, 0],
          [0.22, 0.97, 0],
          [0.11, 0.95, 0],
          [0.1, 1.04, 0],
        ],
        [0.028, 0.028, 0.027, 0.026, 0.024, 0.022, 0.0185],
        6,
      ),
      { m: P.gold, k: 0.006 },
    );
    for (let i = 0; i < 6; i++) {
      const a = 2.4 - i * 0.62;
      s.add(sphere([0.13 + Math.cos(a) * 0.15, 1.05 + Math.sin(a) * 0.14, 0], 0.024), { m: P.gold, k: 0.008 });
    }
    s.add(sphere([0.145, 1.045, 0], 0.036), { m: G('7fd8ff', 0.8), k: 0 });
    for (const y of [0.82, 0.6, 0.0]) s.add(torus([0, y, 0], 0.032, 0.0165), { m: P.gold, k: 0.004 });
    for (let i = 0; i < 3; i++)
      s.add(
        tube(
          [
            [0.02, 0.82 - i * 0.2, 0.02],
            [0.07, 0.72 - i * 0.2, 0.03],
            [0.04, 0.6 - i * 0.2, 0.03],
          ],
          [0.02, 0.0165, 0.0105],
        ),
        { m: P.moss, k: 0.004 },
      );
    s.meta.grip2 = -0.45;
    return s;
  },
  wpn_sunblade: () => {
    const s = mk(0.0165, 1000);
    blade(
      s,
      [
        [0.05, 0.14],
        [0.042, 0.6],
        [0.058, 0.95],
        [0, 1.25],
      ],
      0.02,
      P.gold,
      0.045,
    );
    s.paint(box([0, 0.6, 0], [0.013, 0.42, 0.06]), sunG, 0.004);
    for (let i = 0; i < 7; i++) {
      const a = -0.3 + (i * 3.74) / 6;
      s.add(limb([0, 0.12, 0], [Math.cos(a) * 0.19, 0.12 + Math.sin(a) * 0.13, 0], 0.02, 0.0125), {
        m: P.gold,
        k: 0.006,
      });
    }
    s.add(sphere([0, 0.12, 0], 0.05), { m: sunG, k: 0.002 });
    grip(s, 0.09, -0.24, 0.0245, P.red);
    s.add(sphere([0, -0.27, 0], 0.036), { m: P.gold, k: 0.004 });
    s.meta.grip2 = -0.17;
    return s;
  },
  wpn_greatspade: () => {
    const s = mk(0.0205, 1100);
    haft(s, -0.65, 0.75, 0.03, P.woodDark);
    s.add(limb([-0.12, -0.68, 0], [0.12, -0.68, 0], 0.032), { m: P.wood, k: 0.006 });
    s.add(
      extrude(
        [
          [-0.19, 0.72],
          [0.19, 0.72],
          [0.2, 1.05],
          [0.13, 1.25],
          [0, 1.36],
          [-0.13, 1.25],
          [-0.2, 1.05],
        ],
        [0, 0, 0],
        0.026,
        undefined,
        0.004,
        0.06,
      ),
      { m: P.iron, k: 0 },
    );
    s.paint(
      rough(ellipsoid([0, 1.18, 0], [0.24, 0.22, 0.1]), 0.05, 9),
      mat('4a3626', { rough: 1, vary: 0.5, wear: 0.2 }),
      0.02,
    );
    s.add(limb([0, 0.7, 0], [0, 1.02, 0.02], 0.036, 0.02), { m: P.iron, k: 0.01 });
    for (let i = 0; i < 5; i++)
      s.paint(limb([-0.09 + i * 0.045, 0.82, 0.03], [-0.09 + i * 0.045, 0.94, 0.03], 0.0085), P.steel, 0.003);
    s.meta.grip2 = -0.45;
    return s;
  },
  wpn_lamppole: () => {
    const s = mk(0.0165, 850);
    haft(s, -0.8, 0.85, 0.021, P.woodDark);
    s.add(
      tube(
        [
          [0, 0.85, 0],
          [0.02, 1.02, 0],
          [0.13, 1.06, 0],
          [0.17, 0.97, 0],
        ],
        [0.021, 0.0195, 0.018, 0.0155],
      ),
      { m: P.iron, k: 0.006 },
    );
    s.add(cone([0, 0.98, 0], [-0.01, 1.14, 0], 0.017, 0.007), { m: P.iron, k: 0.006 });
    s.add(ellipsoid([0.17, 0.86, 0], [0.042, 0.06, 0.042]), { m: G('ffc060', 0.95), k: 0 });
    s.add(cone([0.17, 0.92, 0], [0.17, 0.98, 0], 0.07, 0.02, 0.005), { m: P.iron, k: 0.004 });
    s.add(cone([0.17, 0.78, 0], [0.17, 0.8, 0], 0.055, 0.055, 0.005), { m: P.iron, k: 0.004 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.785;
      s.add(
        limb(
          [0.17 + Math.cos(a) * 0.048, 0.79, Math.sin(a) * 0.048],
          [0.17 + Math.cos(a) * 0.048, 0.93, Math.sin(a) * 0.048],
          0.0115,
        ),
        { m: P.iron, k: 0.003 },
      );
    }
    return s;
  },
  wpn_bellhammer: () => {
    const s = mk(0.0155, 800);
    haft(s, -0.12, 0.5, 0.024);
    s.add(cone([-0.1, 0.52, 0], [0.1, 0.52, 0], 0.075, 0.075, 0.012), { m: P.iron, k: 0.004 });
    s.add(cone([-0.13, 0.52, 0], [-0.08, 0.52, 0], 0.09, 0.08, 0.008), { m: P.steelDark, k: 0.004 });
    grip(s, 0.08, -0.1, 0.028);
    return s;
  },
  wpn_spade: () => {
    const s = mk(0.0165, 750);
    haft(s, -0.45, 0.55, 0.021);
    s.add(limb([-0.075, -0.47, 0], [0.075, -0.47, 0], 0.022), { m: P.wood, k: 0.005 });
    s.add(
      extrude(
        [
          [-0.1, 0.53],
          [0.1, 0.53],
          [0.105, 0.76],
          [0, 0.87],
          [-0.105, 0.76],
        ],
        [0, 0, 0],
        0.0175,
        undefined,
        0.003,
        0.035,
      ),
      { m: P.iron, k: 0 },
    );
    s.meta.grip2 = -0.36;
    return s;
  },
  proj_arrow: () => {
    const s = mk(0.0135, 260);
    s.add(limb([0, 0, -0.36], [0, 0, 0.36], 0.0135), { m: P.wood, k: 0 });
    s.add(cone([0, 0, 0.34], [0, 0, 0.45], 0.028, 0.004), { m: P.steel, k: 0.002 });
    for (const q of [0, 90])
      s.add(box([0, 0, -0.29], [0.042, 0.008, 0.07], 0.003, rot(0, 0, q + 45)), { m: P.linen, k: 0.002 });
    return s;
  },
  proj_javelin: () => {
    const s = mk(0.016, 300);
    s.add(limb([0, 0, -0.6], [0, 0, 0.45], 0.019), { m: P.wood, k: 0 });
    s.add(
      extrude(
        [
          [-0.018, 0],
          [0.018, 0],
          [0.036, 0.1],
          [0, 0.28],
          [-0.036, 0.1],
        ],
        [0, 0, 0.42],
        0.016,
        rot(90, 0, 0),
        0.002,
        0.02,
      ),
      { m: P.steel, k: 0.002 },
    );
    return s;
  },
  proj_knife: () => {
    const s = mk(0.0105, 260);
    s.add(
      extrude(
        [
          [-0.018, 0.03],
          [0.018, 0.03],
          [0.014, 0.2],
          [0, 0.26],
          [-0.014, 0.2],
        ],
        [0, 0, 0],
        0.0105,
        rot(90, 0, 0),
        0.002,
        0.016,
      ),
      { m: P.steel, k: 0 },
    );
    s.add(limb([0, 0, 0.03], [0, 0, -0.1], 0.0145), { m: P.leatherBlack, k: 0.002 });
    return s;
  },
  proj_wheel: () => {
    const s = mk(0.0165, 600);
    s.add(torus([0, 0, 0], 0.2, 0.026), { m: P.steelDark, k: 0 });
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      s.add(
        extrude(
          [
            [0.18, -0.045],
            [0.33, 0.03],
            [0.2, 0.05],
          ],
          [0, 0, 0],
          0.016,
          rot(90, 0, (a * 180) / Math.PI),
        ),
        { m: P.steel, k: 0.003 },
      );
    }
    s.add(limb([-0.19, 0, 0], [0.19, 0, 0], 0.018), { m: P.iron, k: 0.004 });
    s.add(limb([0, 0, -0.19], [0, 0, 0.19], 0.018), { m: P.iron, k: 0.004 });
    return s;
  },
  proj_pot: () => {
    const s = mk(0.0135, 380);
    s.add(
      lathe([
        [0, -0.1],
        [0.07, -0.1],
        [0.11, 0],
        [0.06, 0.08],
        [0.07, 0.1],
        [0, 0.1],
      ]),
      { m: P.leather, k: 0 },
    );
    s.add(rough(ellipsoid([0, 0.11, 0], [0.055, 0.045, 0.055]), 0.015, 20), { m: P.ember, k: 0.002 });
    return s;
  },
  proj_boulder: () => {
    const s = mk(0.05, 700);
    s.add(rock([0, 0, 0], [0.62, 0.6, 0.6], 88), { m: P.stone, k: 0 });
    s.paint(rough(ellipsoid([0.2, 0.4, 0], [0.5, 0.35, 0.5]), 0.2, 3), P.moss, 0.08);
    return s;
  },
  proj_bell: () => {
    const s = mk(0.034, 900);
    bellHead(s, [0, 0, 0], 0.95);
    return s;
  },
  proj_bone: () => {
    const s = mk(0.0135, 260);
    s.add(longbone([0, 0, -0.16], [0, 0, 0.16], 0.03), { m: P.bone, k: 0 });
    return s;
  },
  gib_meat: () => {
    const s = mk(0.0165, 220);
    s.add(rough(ellipsoid([0, 0, 0], [0.09, 0.06, 0.07]), 0.04, 11), { m: P.gore, k: 0 });
    s.add(limb([-0.06, 0, 0], [0.11, 0.02, 0], 0.017), { m: P.boneOld, k: 0.004 });
    return s;
  },
  gib_stone: () => {
    const s = mk(0.0225, 180);
    s.add(rock([0, 0, 0], [0.12, 0.09, 0.1], 5), { m: P.stone, k: 0 });
    return s;
  },
};
export const MODELS: Record<string, () => Sculpt> = {};
for (const [f, fn] of Object.entries(W))
  for (let t = 0; t < 5; t++) {
    const g = () => fn(t);
    (g as any).deps = fn.toString() + t;
    MODELS[`wpn_${f}${t}`] = g;
  }
for (const [f, fn] of Object.entries(A))
  for (let t = 0; t < 5; t++) {
    const g = () => fn(t);
    (g as any).deps = fn.toString() + t;
    MODELS[`gear_${f}${t}`] = g;
  }
for (const [k, fn] of Object.entries(relics)) MODELS['relic_' + k] = fn;
for (const [k, fn] of Object.entries(misc)) MODELS[k] = fn;
for (const f of [...Object.values(relics), ...Object.values(misc)]) (f as any).deps = mk.toString();
void beam;
