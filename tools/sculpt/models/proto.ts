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
  union,
  smooth,
  cut,
  cutS,
  inter,
  shell,
  halfspace,
  rough,
  warp,
  fbm,
  lathe,
  torus,
  move,
  mat,
  extrude,
} from '../sdf.ts';
import * as R from '../rig.ts';
import { P } from '../palette.ts';

export function paladin(): Sculpt {
  const s = new Sculpt('hero_paladin');
  s.cell = 0.024;
  s.tris = 5200;
  const J = R.humanoid(s, { h: 1.86, shoulder: 0.235, cape: true });
  R.legs(s, J, P.steelDark, P.steel, { thigh: 0.095, calf: 0.07, ankle: 0.056, foot: 0.058 }, 0.5);
  s.both((d, S) =>
    s.add(ellipsoid(v.add(J['shin' + S], [0, 0.02, 0.045]), [0.062, 0.072, 0.05]), {
      m: P.steel,
      b: 'shin' + S,
      k: 0.01,
    }),
  );
  R.torso(s, J, P.steel, { chest: [0.19, 0.185, 0.135], belly: [0.145, 0.12, 0.11], hips: [0.155, 0.1, 0.115] });
  // tabard
  const tab = mat('b7a988', { rough: 0.95, vary: 0.22, wear: 0.3 });
  s.add(
    R.skirt(J, J.hips[1] + 0.1, 0.42, [0.165, 0.13], [0.24, 0.21], { folds: 7, amp: 0.018, open: 0.12, rag: 0.07 }),
    { m: tab, b: R.skirtW(J), k: 0.01 },
  );
  s.add(box(v.add(J.chest, [0, 0.0, 0.115]), [0.085, 0.2, 0.03], 0.02), { m: tab, b: 'chest', k: 0.02 });
  s.paint(sphere(v.add(J.chest, [0, 0.09, 0.15]), 0.052), P.black, 0.006);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const c = v.add(J.chest, [Math.cos(a) * 0.066, 0.09 + Math.sin(a) * 0.066, 0.15]);
    s.paint(
      limb(
        v.add(c, [-Math.cos(a) * 0.01, -Math.sin(a) * 0.01, 0]),
        v.add(c, [Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0]),
        0.01,
        0.003,
      ),
      P.black,
      0.005,
    );
  }
  s.add(torus(v.add(J.hips, [0, 0.085, 0.005]), 0.145, 0.022, rot(0, 0, 0)), { m: P.leatherDark, b: 'hips', k: 0.006 });
  s.add(box(v.add(J.hips, [0, 0.085, 0.15]), [0.035, 0.03, 0.014], 0.008), { m: P.gold, b: 'hips', k: 0.002 });
  R.arms(s, J, P.steelDark, P.steel, { upper: 0.066, fore: 0.057, wrist: 0.045, fist: 0.058 }, 0.75);
  // pauldrons with candles
  s.both((d, S) => {
    const a = J['arm' + S];
    const c = v.add(a, [d * 0.02, 0.045, 0]);
    s.add(
      cutS(
        0.01,
        ellipsoid(c, [0.112, 0.092, 0.118], rot(0, 0, -d * 18)),
        ellipsoid(v.add(c, [-d * 0.0, -0.055, 0]), [0.1, 0.07, 0.105], rot(0, 0, -d * 18)),
      ),
      { m: P.steel, b: 'clav' + S, k: 0.006 },
    );
    s.add(torus(v.add(c, [d * 0.015, -0.035, 0]), 0.098, 0.012, rot(0, 0, -d * 18)), {
      m: P.gold,
      b: 'clav' + S,
      k: 0.004,
    });
    s.add(ellipsoid(v.add(J['fore' + S], [0, 0, -0.012]), [0.064, 0.055, 0.062]), {
      m: P.steel,
      b: 'fore' + S,
      k: 0.006,
    });
    [
      [0.0, 0.085, -0.045, 0.075, 0.02],
      [0.042, 0.066, 0.012, 0.05, 0.018],
      [-0.038, 0.085, 0.022, 0.055, 0.017],
    ].forEach(([x, y, z, h, r]) => {
      const k = R.candle(v.add(c, [d * x, y - 0.012, z]), h, r);
      s.add(k.wax, { m: P.wax, b: 'clav' + S, k: 0.006 });
      s.add(k.flame, { m: P.flame, b: 'clav' + S, k: 0 });
    });
  });
  // great helm
  const H = J.head;
  s.add(limb(J.neck, v.add(H, [0, 0.04, 0]), 0.08, 0.075), { m: P.steelDark, b: 'neck', k: 0.02 });
  s.add(
    smooth(
      0.03,
      cone(v.add(H, [0, 0.0, 0.01]), v.add(H, [0, 0.2, 0.005]), 0.108, 0.115, 0.02),
      ellipsoid(v.add(H, [0, 0.205, 0]), [0.11, 0.075, 0.115]),
    ),
    { m: P.steel, b: 'head', k: 0.01 },
  );
  s.add(box(v.add(H, [0, 0.115, 0.118]), [0.012, 0.105, 0.012], 0.005), { m: P.gold, b: 'head', k: 0.005 });
  s.add(box(v.add(H, [0, 0.165, 0.1]), [0.09, 0.012, 0.03], 0.005), { m: P.gold, b: 'head', k: 0.005 });
  s.both(d => s.sub(box(v.add(H, [d * 0.05, 0.14, 0.13]), [0.032, 0.0085, 0.05], 0.003), { m: R.INK, k: 0.003 }));
  for (let i = 0; i < 3; i++)
    s.both(d => s.paint(sphere(v.add(H, [d * (0.03 + i * 0.022), 0.06, 0.11 - i * 0.012]), 0.006), R.INK, 0.004));
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * (0.02 + (i / 6) * 0.96);
    const k = R.candle(
      v.add(H, [Math.cos(a) * 0.098, 0.2 + (i % 2) * 0.012, Math.sin(a) * 0.1 + 0.005]),
      0.05 + (i % 3) * 0.018,
      0.0155,
    );
    s.add(k.wax, { m: P.wax, b: 'head', k: 0.006 });
    s.add(k.flame, { m: P.flame, b: 'head', k: 0 });
  }
  s.add(R.cape(J, { w0: 0.21, w1: 0.38, len: 1.2 }), {
    m: mat('5e1a1a', { rough: 0.95, vary: 0.25, wear: 0.35 }),
    b: R.capeW(J),
    k: 0.01,
  });
  return s;
}
export function marrowman(): Sculpt {
  const s = new Sculpt('mon_marrowman');
  s.cell = 0.02;
  s.tris = 3600;
  const J = R.humanoid(s, { h: 1.78, shoulder: 0.2, hunch: 0.25 });
  const b = P.boneOld;
  s.both((d, S) => {
    s.add(limb(J['thigh' + S], J['shin' + S], 0.026, 0.024), { m: b, b: 'thigh' + S, k: 0.01 });
    s.add(sphere(J['shin' + S], 0.036), { m: b, b: 'shin' + S, k: 0.015 });
    s.add(limb(J['shin' + S], J['foot' + S], 0.026, 0.02), { m: b, b: 'shin' + S, k: 0.01 });
    s.add(
      limb(v.add(J['shin' + S], [d * 0.02, -0.05, -0.01]), v.add(J['foot' + S], [d * 0.02, 0.02, -0.01]), 0.01, 0.01),
      { m: b, b: 'shin' + S, k: 0.01 },
    );
    for (let i = -1; i <= 1; i++)
      s.add(
        limb(v.add(J['foot' + S], [i * 0.012, -0.03, 0]), v.add(J['toe' + S], [i * 0.028, -0.01, 0]), 0.018, 0.012),
        { m: b, b: 'foot' + S, k: 0.01 },
      );
    s.add(limb(J['arm' + S], J['fore' + S], 0.024, 0.02), { m: b, b: 'arm' + S, k: 0.01 });
    s.add(sphere(J['arm' + S], 0.034), { m: b, b: 'arm' + S, k: 0.01 });
    s.add(sphere(J['fore' + S], 0.027), { m: b, b: 'fore' + S, k: 0.01 });
    s.add(limb(J['fore' + S], J['hand' + S], 0.018, 0.016), { m: b, b: 'fore' + S, k: 0.01 });
    s.add(limb(v.add(J['fore' + S], [0, 0, 0.02]), v.add(J['hand' + S], [0, 0, 0.02]), 0.011, 0.011), {
      m: b,
      b: 'fore' + S,
      k: 0.006,
    });
    R.fist(s, J, S, b, 0.042);
    s.add(
      tube(
        [J['clav' + S], v.add(v.lerp(J['clav' + S], J['arm' + S], 0.5), [0, 0.015, 0.03]), J['arm' + S]],
        [0.014, 0.014, 0.016],
      ),
      { m: b, b: 'clav' + S, k: 0.01 },
    );
  });
  s.add(
    cut(
      ellipsoid(v.add(J.hips, [0, 0.01, 0]), [0.125, 0.085, 0.085]),
      ellipsoid(v.add(J.hips, [0, 0.05, 0.03]), [0.085, 0.075, 0.08]),
      sphere(v.add(J.hips, [0.055, -0.05, 0.03]), 0.04),
      sphere(v.add(J.hips, [-0.055, -0.05, 0.03]), 0.04),
    ),
    { m: b, b: 'hips', k: 0.01 },
  );
  R.ribs(s, J, b, { n: 6, w: 0.145, d: 0.1, r: 0.0135 });
  s.add(limb(J.neck, v.add(J.head, [0, 0.03, -0.02]), 0.022, 0.022), { m: b, b: 'neck', k: 0.01 });
  R.skull(s, J, P.bone, { eye: P.eyeCold, jawOpen: 0.02 });
  s.add(
    R.skirt(J, J.hips[1] + 0.06, 0.45, [0.12, 0.1], [0.17, 0.15], {
      folds: 6,
      amp: 0.02,
      rag: 0.2,
      t: 0.013,
      open: 0.07,
    }),
    { m: P.rust, b: R.skirtW(J, 0.8), k: 0.006 },
  );
  const a = J.armR;
  s.add(
    cutS(
      0.01,
      ellipsoid(v.add(a, [-0.015, 0.035, 0]), [0.085, 0.07, 0.09], rot(0, 0, 18)),
      ellipsoid(v.add(a, [-0.015, -0.01, 0]), [0.075, 0.06, 0.08], rot(0, 0, 18)),
    ),
    { m: P.rust, b: 'clavR', k: 0.006 },
  );
  s.add(
    tube(
      [v.add(J.neck, [0.1, 0.02, 0.05]), v.add(J.chest, [0, 0.12, 0.14]), v.add(J.chest, [-0.12, -0.04, 0.1])],
      [0.016, 0.016, 0.016],
    ),
    { m: P.leatherDark, b: 'chest', k: 0.004 },
  );
  return s;
}
export function sword(): Sculpt {
  const s = new Sculpt('wpn_sword');
  s.cell = 0.012;
  s.tris = 700;
  s.add(
    extrude(
      [
        [-0.032, 0.1],
        [0.032, 0.1],
        [0.028, 0.82],
        [0, 0.95],
        [-0.028, 0.82],
      ],
      [0, 0, 0],
      0.014,
      undefined,
      0.002,
      0.03,
    ),
    { m: P.steel, k: 0 },
  );
  s.add(limb([-0.11, 0.095, 0], [0.11, 0.095, 0], 0.016, 0.016), { m: P.bronze, k: 0.01 });
  s.add(limb([0, 0.09, 0], [0, -0.1, 0], 0.016, 0.014), { m: P.leatherDark, k: 0.006 });
  s.add(sphere([0, -0.12, 0], 0.028), { m: P.bronze, k: 0.006 });
  return s;
}
export function gravestone(): Sculpt {
  const s = new Sculpt('prop_grave1');
  s.cell = 0.03;
  s.tris = 900;
  s.ground = true;
  const b = extrude(
    [
      [-0.32, -0.2],
      [0.32, -0.2],
      [0.32, 0.62],
      [0.24, 0.86],
      [0, 0.98],
      [-0.24, 0.86],
      [-0.32, 0.62],
    ],
    [0, 0, 0],
    0.075,
    rot(-5, 3, 4),
    0.02,
  );
  s.add(rough(b, 0.035, 5, 3), { m: P.stone, k: 0 });
  s.sub(limb([0, 0.45, 0.13], [0, 0.78, 0.09], 0.03), { m: P.stoneDark, k: 0.01 });
  s.sub(limb([-0.11, 0.66, 0.1], [0.11, 0.66, 0.1], 0.03), { m: P.stoneDark, k: 0.01 });
  s.add(rough(ellipsoid([0, 0, 0.0], [0.5, 0.12, 0.3]), 0.05, 6), { m: P.root, k: 0.04 });
  return s;
}
export function deadtree(): Sculpt {
  const s = new Sculpt('prop_tree1');
  s.cell = 0.06;
  s.tris = 3200;
  s.ground = true;
  s.use(P.bark, 'root', 0.12);
  let sd = 5;
  const rnd = () => {
    sd = (sd * 16807) % 2147483647;
    return sd / 2147483647;
  };
  const br = (p: V3, d: V3, r: number, L: number, dep: number) => {
    const pts: V3[] = [p];
    const rs = [r];
    let q = p,
      dd = d;
    const n = 4;
    for (let i = 1; i <= n; i++) {
      dd = v.norm(v.add(dd, [(rnd() - 0.5) * 0.75, (rnd() - 0.42) * 0.5, (rnd() - 0.5) * 0.75]));
      q = v.add(q, v.mul(dd, L / n));
      pts.push(q);
      rs.push(r * (1 - (0.62 * i) / n));
      if (dep > 0 && i > 1)
        br(
          q,
          v.norm(v.add(dd, [(rnd() - 0.5) * 2.2, 0.25 + rnd() * 0.3, (rnd() - 0.5) * 2.2])),
          rs[i] * 0.72,
          L * (0.55 + rnd() * 0.2),
          dep - 1,
        );
    }
    s.add(tube(pts, rs, 3));
  };
  br([0, -0.1, 0], [0.08, 1, 0.02], 0.2, 2.2, 3);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3;
    s.add(
      tube(
        [
          [Math.cos(a) * 0.1, 0.35, Math.sin(a) * 0.1],
          [Math.cos(a) * 0.3, 0.08, Math.sin(a) * 0.3],
          [Math.cos(a) * 0.65, -0.05, Math.sin(a) * 0.65],
        ],
        [0.1, 0.08, 0.03],
      ),
    );
  }
  return s;
}
