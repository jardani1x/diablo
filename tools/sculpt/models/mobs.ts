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
  inter,
  torus,
  mat,
  extrude,
  rough,
  halfspace,
  lathe,
  union,
} from '../sdf.ts';
import * as R from '../rig.ts';
import * as A from '../armour.ts';
import { P } from '../palette.ts';
import { wolfHead } from './heroes.ts';
const add = v.add,
  lerp = v.lerp;
void union;
void inter;
void halfspace;
void lathe;
const soil = mat('3d2c1f', { rough: 1, vary: 0.55, wear: 0.3 }),
  shroud = mat('8b8068', { rough: 0.98, vary: 0.4, wear: 0.3 }),
  rag = mat('4b4437', { rough: 0.98, vary: 0.4, wear: 0.35 });
const boneLimb = (s: Sculpt, J: R.Joints, a: string, b: string, r: number, m = P.boneOld) => {
  s.add(limb(J[a], J[b], r, r * 0.85), { m, b: a, k: 0.01 });
  s.add(sphere(J[b], r * 1.35), { m, b, k: 0.014 });
};

// ------------------------------------------------------------------ Act I
function gravewoken(): Sculpt {
  // got up with half the grave still on him
  const s = new Sculpt('mon_gravewoken');
  s.cell = 0.0225;
  s.tris = 4800;
  const J = R.humanoid(s, { h: 1.78, shoulder: 0.215, hunch: 0.55, arm: 1.12 });
  R.legs(s, J, shroud, P.dead, { thigh: 0.08, calf: 0.05, ankle: 0.038, foot: 0.045 }, 0.3);
  R.torso(s, J, P.dead, { chest: [0.175, 0.17, 0.12], belly: [0.125, 0.13, 0.095], hips: [0.14, 0.1, 0.1] });
  s.sub(ellipsoid(add(J.chest, [0.07, -0.03, 0.115]), [0.055, 0.075, 0.06]), { m: P.gore, k: 0.012 });
  for (let i = 0; i < 3; i++)
    s.add(
      tube(
        [
          add(J.chest, [0.01, 0.01 - i * 0.042, 0.115]),
          add(J.chest, [0.075, 0.0 - i * 0.042, 0.112]),
          add(J.chest, [0.135, 0.01 - i * 0.04, 0.05]),
        ],
        [0.0135, 0.0145, 0.012],
      ),
      { m: P.boneOld, b: 'chest', k: 0.004 },
    );
  s.add(
    R.skirt(J, J.hips[1] + 0.1, 0.38, [0.148, 0.115], [0.2, 0.18], { folds: 5, amp: 0.026, rag: 0.28, open: 0.05 }),
    { m: shroud, b: R.skirtW(J), k: 0.008 },
  );
  s.add(
    R.strap(
      [
        add(J.neck, [0.12, -0.04, 0.03]),
        add(J.chest, [0.0, 0.06, 0.14]),
        add(J.chest, [-0.15, -0.08, 0.07]),
        add(J.chest, [-0.1, -0.1, -0.09]),
      ],
      0.024,
    ),
    { m: shroud, b: 'chest', k: 0.006 },
  );
  R.arms(s, J, P.dead, P.dead, { upper: 0.05, fore: 0.042, wrist: 0.034 }, 0);
  s.both((_d, S) => R.claws(s, J, S, P.deadDark, 0.15, 0.0165, P.boneOld));
  // soil and roots across the back
  s.add(rough(ellipsoid(add(J.chest, [0.03, 0.12, -0.09]), [0.2, 0.15, 0.1], rot(-20, 0, 0)), 0.05, 14), {
    m: soil,
    b: 'chest',
    k: 0.03,
  });
  [
    [0.1, 0.24, -0.1],
    [-0.06, 0.27, -0.12],
    [0.02, 0.2, -0.17],
  ].forEach((p, i) => {
    const a = add(J.chest, p as V3);
    s.add(tube([a, add(a, [0.03, 0.09, -0.06]), add(a, [0.08 - i * 0.05, 0.13, -0.15])], [0.017, 0.014, 0.0135]), {
      m: P.root,
      b: 'chest',
      k: 0.01,
    });
  });
  s.add(
    extrude(
      [
        [-0.05, 0],
        [0.05, 0],
        [0.05, 0.3],
        [0, 0.34],
        [-0.05, 0.3],
      ],
      add(J.chest, [-0.09, 0.08, -0.17]),
      0.018,
      rot(20, 10, 14),
      0.004,
    ),
    { m: P.woodDark, b: 'chest', k: 0.004 },
  );
  const H = J.head;
  R.face(s, J, P.dead, { size: 1.02, jaw: 0.066, eye: P.eyeCold });
  s.add(limb(add(H, [-0.03, 0.03, 0.08]), add(H, [0.03, 0.03, 0.08]), 0.02), { m: R.INK, b: 'head', k: 0.004 });
  s.add(rough(ellipsoid(add(H, [0.02, 0.23, -0.03]), [0.09, 0.05, 0.1]), 0.03, 24), { m: soil, b: 'head', k: 0.012 });
  s.both(d => s.add(sphere(add(H, [d * 0.037, 0.133, 0.1]), 0.0125), { m: P.eyeCold, b: 'head', k: 0 }));
  return s;
}
function skeletonBase(
  name: string,
  o: { h?: number; hunch?: number; eye?: typeof P.flame; b?: typeof P.bone; helm?: number; sk?: number } = {},
) {
  const s = new Sculpt(name);
  s.cell = 0.0205;
  s.tris = 4600;
  const J = R.humanoid(s, { h: o.h ?? 1.78, shoulder: 0.2, hunch: o.hunch ?? 0.22 });
  const b = o.b ?? P.boneOld;
  s.both((d, S) => {
    boneLimb(s, J, 'thigh' + S, 'shin' + S, 0.0275, b);
    s.add(limb(J['shin' + S], J['foot' + S], 0.026, 0.021), { m: b, b: 'shin' + S, k: 0.01 });
    s.add(limb(add(J['shin' + S], [d * 0.024, -0.05, -0.012]), add(J['foot' + S], [d * 0.022, 0.02, -0.01]), 0.0135), {
      m: b,
      b: 'shin' + S,
      k: 0.008,
    });
    for (let i = -1; i <= 1; i++)
      s.add(limb(add(J['foot' + S], [i * 0.012, -0.03, 0]), add(J['toe' + S], [i * 0.03, -0.01, 0]), 0.018, 0.013), {
        m: b,
        b: 'foot' + S,
        k: 0.01,
      });
    s.add(sphere(J['arm' + S], 0.036), { m: b, b: 'arm' + S, k: 0.01 });
    boneLimb(s, J, 'arm' + S, 'fore' + S, 0.024, b);
    s.add(limb(add(J['fore' + S], [0, 0, 0.012]), add(J['hand' + S], [0, 0, 0.014]), 0.0165), {
      m: b,
      b: 'fore' + S,
      k: 0.008,
    });
    s.add(limb(add(J['fore' + S], [0, 0, -0.012]), add(J['hand' + S], [0, 0, -0.014]), 0.0145), {
      m: b,
      b: 'fore' + S,
      k: 0.006,
    });
    R.fist(s, J, S, b, 0.042);
    s.add(
      tube(
        [J['clav' + S], add(lerp(J['clav' + S], J['arm' + S], 0.5), [0, 0.018, 0.035]), J['arm' + S]],
        [0.015, 0.0155, 0.017],
      ),
      { m: b, b: 'clav' + S, k: 0.01 },
    );
  });
  s.add(
    cut(
      ellipsoid(add(J.hips, [0, 0.01, 0]), [0.128, 0.088, 0.088]),
      ellipsoid(add(J.hips, [0, 0.05, 0.03]), [0.085, 0.075, 0.08]),
      sphere(add(J.hips, [0.055, -0.05, 0.03]), 0.04),
      sphere(add(J.hips, [-0.055, -0.05, 0.03]), 0.04),
    ),
    { m: b, b: 'hips', k: 0.01 },
  );
  R.ribs(s, J, b, { n: 6, w: 0.148, d: 0.103, r: 0.0145 });
  s.add(limb(J.neck, add(J.head, [0, 0.03, -0.02]), 0.023), { m: b, b: 'neck', k: 0.01 });
  R.skull(s, J, P.bone, { size: 1.06, eye: o.eye ?? P.eyeCold, jawOpen: 0.018 });
  return { s, J, b };
}
function marrowman(): Sculpt {
  const { s, J } = skeletonBase('mon_marrowman');
  s.add(
    R.skirt(J, J.hips[1] + 0.06, 0.45, [0.13, 0.105], [0.18, 0.16], {
      folds: 6,
      amp: 0.022,
      rag: 0.22,
      t: 0.0135,
      open: 0.06,
    }),
    { m: mat('5d2f26', { rough: 0.98, vary: 0.45, wear: 0.35 }), b: R.skirtW(J, 0.8), k: 0.006 },
  );
  const a = J.armR;
  s.add(
    cutS(
      0.008,
      ellipsoid(add(a, [-0.015, 0.04, 0]), [0.092, 0.074, 0.096], rot(0, 0, 18)),
      ellipsoid(add(a, [-0.015, -0.012, 0]), [0.082, 0.062, 0.086], rot(0, 0, 18)),
    ),
    { m: P.rust, b: 'clavR', k: 0.006 },
  );
  s.add(limb(add(a, [-0.03, 0.09, 0]), add(a, [-0.055, 0.18, 0]), 0.02, 0.0125), { m: P.rust, b: 'clavR', k: 0.006 });
  s.add(
    R.strap(
      [add(J.neck, [0.1, 0.01, 0.05]), add(J.chest, [0, 0.12, 0.135]), add(J.chest, [-0.13, -0.05, 0.09])],
      0.0165,
    ),
    { m: P.leatherDark, b: 'chest', k: 0.004 },
  );
  R.belt(s, J, P.leatherDark, P.rust, [0.132, 0.1], 0.05, []);
  s.sockets.weapon = { bone: 'handR', pos: J.fistR, rot: rot() };
  s.meta.weapon = 'wpn_rustsword';
  return s;
}
function marrowarcher(): Sculpt {
  const { s, J } = skeletonBase('mon_marrowarcher', { h: 1.74, hunch: 0.16, eye: P.eyeRed });
  s.tris = 4800;
  const c = mat('3c4a35', { rough: 1, vary: 0.45, wear: 0.35 });
  s.add(R.hood(J, 1.12, { peak: 0.05, open: 0.09, depth: 0.02 }), { m: c, b: 'head', k: 0.004 });
  s.add(
    R.skirt(J, J.neck[1] + 0.0, J.chest[1] - 0.08, [0.13, 0.12], [0.235, 0.19], {
      folds: 9,
      amp: 0.018,
      rag: 0.12,
      t: 0.0135,
      z: J.neck[2] - 0.05,
    }),
    { m: c, b: 'chest', k: 0.012 },
  );
  s.add(
    R.skirt(J, J.hips[1] + 0.06, 0.52, [0.13, 0.105], [0.17, 0.15], {
      folds: 6,
      amp: 0.02,
      rag: 0.16,
      t: 0.0135,
      open: 0.05,
    }),
    { m: c, b: R.skirtW(J, 0.8), k: 0.006 },
  );
  const q0 = add(J.chest, [-0.1, -0.1, -0.13]),
    q1 = add(J.chest, [0.09, 0.2, -0.15]);
  s.add(cone(q0, q1, 0.05, 0.062, 0.008), { m: P.leatherDark, b: 'chest', k: 0.004 });
  for (let i = 0; i < 5; i++) {
    const o: V3 = [Math.cos(i * 1.26) * 0.03, 0, Math.sin(i * 1.26) * 0.03];
    const t = add(q1, o);
    s.add(limb(t, add(t, [0.045, 0.085, -0.004]), 0.0125), { m: i % 2 ? P.linen : P.boneOld, b: 'chest', k: 0.002 });
  }
  s.meta.weapon = 'wpn_bonebow';
  return s;
}
function wickling(): Sculpt {
  // a candle that ran away
  const s = new Sculpt('mon_wickling');
  s.cell = 0.0165;
  s.tris = 3200;
  const J = R.humanoid(s, { h: 0.98, shoulder: 0.16, hip: 0.11, arm: 1.25, leg: 0.8, head: 1.3 });
  const w = P.wax,
    wd = P.waxDark;
  s.add(
    smooth(
      0.05,
      ellipsoid(add(J.spine, [0, 0.02, 0]), [0.12, 0.14, 0.11]),
      cone(add(J.chest, [0, -0.03, 0]), add(J.neck, [0, 0.06, 0]), 0.115, 0.085, 0.02),
    ),
    {
      m: w,
      b: (_x, y) =>
        y > J.spine[1] + 0.04
          ? [['chest', 1]]
          : [
              ['hips', 0.5],
              ['spine', 0.5],
            ],
      k: 0.03,
    },
  );
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.2;
    const p: V3 = [Math.cos(a) * 0.112, J.chest[1] + 0.09 - (i % 3) * 0.03, Math.sin(a) * 0.102];
    s.add(limb(p, add(p, [Math.cos(a) * 0.012, -0.09 - (i % 4) * 0.028, Math.sin(a) * 0.012]), 0.016, 0.025), {
      m: i % 2 ? w : wd,
      b: 'spine',
      k: 0.014,
    });
  }
  s.both((d, S) => {
    s.add(limb(J['thigh' + S], J['shin' + S], 0.042, 0.03), { m: wd, b: 'thigh' + S, k: 0.03 });
    s.add(limb(J['shin' + S], J['foot' + S], 0.03, 0.028), { m: wd, b: 'shin' + S, k: 0.02 });
    s.add(ellipsoid(add(J['foot' + S], [d * 0.01, -0.02, 0.035]), [0.045, 0.027, 0.07]), {
      m: w,
      b: 'foot' + S,
      k: 0.015,
    });
    s.add(limb(J['arm' + S], J['fore' + S], 0.032, 0.024), { m: w, b: 'arm' + S, k: 0.03 });
    s.add(limb(J['fore' + S], J['hand' + S], 0.024, 0.02), { m: w, b: 'fore' + S, k: 0.02 });
    R.claws(s, J, S, wd, 0.1, 0.0125, wd);
  });
  const H = J.head;
  s.add(
    smooth(
      0.03,
      cone(add(H, [0, -0.02, 0]), add(H, [0, 0.19, 0]), 0.085, 0.075, 0.02),
      limb(add(H, [0.06, 0.15, 0.02]), add(H, [0.078, 0.02, 0.025]), 0.02, 0.028),
      limb(add(H, [-0.055, 0.16, -0.03]), add(H, [-0.076, 0.05, -0.03]), 0.018, 0.027),
    ),
    { m: w, b: 'head', k: 0.012 },
  );
  s.both(d => {
    s.sub(ellipsoid(add(H, [d * 0.032, 0.1, 0.08]), [0.021, 0.027, 0.03]), { m: R.INK, k: 0.006 });
    s.add(sphere(add(H, [d * 0.031, 0.097, 0.062]), 0.0105), { m: P.ember, b: 'head', k: 0 });
  });
  s.sub(ellipsoid(add(H, [0, 0.03, 0.085]), [0.04, 0.018, 0.03]), { m: R.INK, k: 0.006 });
  s.add(limb(add(H, [0, 0.18, 0]), add(H, [0, 0.235, 0.004]), 0.0115), { m: P.burnt, b: 'head', k: 0.003 });
  s.add(
    smooth(
      0.01,
      sphere(add(H, [0, 0.27, 0]), 0.034),
      limb(add(H, [0, 0.27, 0]), add(H, [0.005, 0.39, -0.01]), 0.031, 0.008),
    ),
    { m: P.flame, b: 'head', k: 0 },
  );
  s.meta.flame = [0, H[1] + 0.3, 0];
  return s;
}
function chandler(): Sculpt {
  // walks bent under a rack of dipped tapers
  const s = new Sculpt('mon_chandler');
  s.cell = 0.0225;
  s.tris = 5600;
  const J = R.humanoid(s, { h: 1.92, shoulder: 0.2, hunch: 0.42, arm: 1.15 });
  const robe = mat('3b2b2a', { rough: 0.96, vary: 0.35, wear: 0.35 });
  R.legs(s, J, robe, P.leatherDark, {}, 0.3);
  R.torso(s, J, robe, { chest: [0.165, 0.16, 0.12] });
  s.add(R.skirt(J, J.hips[1] + 0.12, 0.06, [0.15, 0.125], [0.27, 0.26], { folds: 8, amp: 0.028, rag: 0.08 }), {
    m: robe,
    b: R.skirtW(J, 0.7),
    k: 0.02,
  });
  s.add(box([0, 0.66, 0.19], [0.11, 0.24, 0.016], 0.01, rot(-8, 0, 0)), {
    m: P.leather,
    b: R.skirtW(J, 0.7),
    k: 0.008,
  });
  for (let i = 0; i < 5; i++)
    s.add(
      limb(
        [-0.08 + i * 0.04, 0.72 - (i % 3) * 0.05, 0.205],
        [-0.08 + i * 0.04, 0.56 - (i % 2) * 0.09, 0.225],
        0.018,
        0.026,
      ),
      { m: P.wax, b: R.skirtW(J, 0.7), k: 0.01 },
    );
  R.arms(s, J, robe, P.wax, { upper: 0.055, fore: 0.048, wrist: 0.036 }, 0.35);
  s.both((d, S) => R.claws(s, J, S, P.wax, 0.14, 0.0165, P.waxDark));
  const y = J.neck[1] + 0.06;
  s.add(limb([-0.5, y, J.neck[2] - 0.12], [0.5, y, J.neck[2] - 0.12], 0.026), { m: P.wood, b: 'chest', k: 0.004 });
  for (let i = 0; i < 9; i++) {
    const x = -0.46 + i * 0.115;
    if (Math.abs(x) < 0.12) continue;
    const h = 0.2 + ((i * 5) % 4) * 0.045,
      z = J.neck[2] - 0.12;
    s.add(limb([x, y, z], [x, y - 0.05, z], 0.0115), { m: P.linen, b: 'chest', k: 0.001 });
    s.add(cone([x, y - 0.05, z], [x, y - 0.05 - h, z], 0.016, 0.026, 0.008), { m: P.wax, b: 'chest', k: 0.003 });
  }
  s.both(d => {
    const k = R.candle([d * 0.5, y + 0.015, J.neck[2] - 0.12], 0.075, 0.03);
    s.add(k.wax, { m: P.wax, b: 'chest', k: 0.005 });
    s.add(k.flame, { m: P.flame, b: 'chest', k: 0 });
  });
  s.add(R.hood(J, 1.12, { peak: 0.09, open: 0.08, depth: 0.03 }), { m: robe, b: 'head', k: 0.004 });
  const H = J.head;
  s.add(ellipsoid(add(H, [0, 0.12, 0.0]), [0.082, 0.11, 0.09]), { m: P.waxDark, b: 'head', k: 0.004 });
  [
    [-0.03, 0.02, 0.05],
    [0.0, 0.0, 0.08],
    [0.035, 0.02, 0.045],
  ].forEach(([x, yy, h]) =>
    s.add(limb(add(H, [x, 0.12, 0.08]), add(H, [x, yy - h * 0.6, 0.09]), 0.02, 0.016), {
      m: P.waxDark,
      b: 'head',
      k: 0.012,
    }),
  );
  s.both(d => s.add(sphere(add(H, [d * 0.034, 0.135, 0.088]), 0.0155), { m: P.flame, b: 'head', k: 0 }));
  s.meta.weapon = 'wpn_candlestaff';
  return s;
}
function gravehound(): Sculpt {
  const s = new Sculpt('mon_gravehound');
  s.cell = 0.0195;
  s.tris = 4400;
  const J = R.quadruped(s, {
    len: 0.68,
    hipH: 0.6,
    shH: 0.66,
    wid: 0.095,
    neckL: 0.24,
    neckA: 24,
    tail: 0.45,
    tailA: -10,
  });
  const m = mat('6d6252', { rough: 0.85, vary: 0.5, wear: 0.4 }),
    g = P.boneOld;
  R.quadBody(
    s,
    J,
    m,
    {
      chest: [0.105, 0.145, 0.17],
      belly: [0.055, 0.065, 0.2],
      hips: [0.09, 0.11, 0.12],
      thigh: 0.062,
      shin: 0.028,
      paw: 0.034,
      arm: 0.046,
      neck: [0.065, 0.05],
    },
    0.04,
  );
  for (let i = 0; i < 6; i++) {
    const z = J.chest[2] + 0.08 - i * 0.062,
      w = 0.112 - i * 0.01,
      y = J.chest[1] - 0.02;
    s.both(d =>
      s.add(
        tube(
          [
            [0.0, y + 0.13 - i * 0.008, z],
            [d * w * 0.85, y + 0.06, z + 0.005],
            [d * w, y - 0.04, z + 0.01],
            [d * w * 0.55, y - 0.125 + i * 0.012, z + 0.02],
          ],
          [0.0135, 0.0145, 0.0145, 0.0125],
          4,
        ),
        { m: g, b: i < 3 ? 'chest' : 'spine', k: 0.006 },
      ),
    );
  }
  for (let i = 0; i < 9; i++) {
    const z = J.chest[2] + 0.06 - i * 0.092,
      y = lerp(J.chest, J.hips, i / 8)[1] + (i < 3 ? 0.115 : 0.085);
    s.add(limb([0, y, z], [0, y + 0.055, z - 0.03], 0.0175, 0.0115), {
      m: g,
      b: i < 3 ? 'chest' : i < 6 ? 'spine' : 'hips',
      k: 0.01,
    });
  }
  wolfHead(s, J, P.bone, 0.92, P.eyeCold, true);
  s.add(tube([J.tail1, J.tail2, J.tail3], [0.022, 0.0165, 0.0125]), {
    m: g,
    b: (_x, _y, z) => (z > J.tail2[2] ? [['tail1', 1]] : [['tail2', 1]]),
    k: 0.012,
  });
  s.add(torus(lerp(J.neck, J.head, 0.35), 0.068, 0.0165, rot(60, 0, 0)), { m: P.rust, b: 'neck', k: 0.004 });
  s.add(
    tube(
      [lerp(J.neck, J.head, 0.35), add(J.neck, [0.05, -0.12, 0.08]), add(J.neck, [0.08, -0.22, 0.06])],
      [0.0135, 0.0135, 0.0135],
    ),
    { m: P.iron, b: 'neck', k: 0.002 },
  );
  return s;
}
function mourner(): Sculpt {
  // no feet, no face, one candle
  const s = new Sculpt('mon_mourner');
  s.cell = 0.0225;
  s.tris = 4600;
  const J = R.humanoid(s, { h: 1.9, shoulder: 0.175, hunch: 0.25, arm: 1.2, cape: true });
  const veil = mat('b9c4c9', { rough: 0.9, vary: 0.3, wear: 0.3 }),
    dress = mat('4c5661', { rough: 0.95, vary: 0.3, wear: 0.35 });
  R.torso(s, J, dress, { chest: [0.13, 0.15, 0.1], belly: [0.105, 0.13, 0.085], hips: [0.13, 0.1, 0.105] });
  s.add(R.skirt(J, J.hips[1] + 0.12, 0.12, [0.13, 0.11], [0.31, 0.31], { folds: 9, amp: 0.035, rag: 0.4, t: 0.014 }), {
    m: dress,
    b: R.skirtW(J, 0.35),
    k: 0.02,
  });
  s.both((d, S) => {
    s.add(limb(J['arm' + S], J['fore' + S], 0.044, 0.04), { m: dress, b: 'arm' + S, k: 0.03 });
    s.add(
      cut(
        cone(J['fore' + S], add(J['hand' + S], [d * 0.01, -0.02, 0]), 0.04, 0.085, 0.01),
        cone(lerp(J['fore' + S], J['hand' + S], 0.45), lerp(J['fore' + S], J['hand' + S], 1.3), 0.02, 0.1),
      ),
      { m: dress, b: 'fore' + S, k: 0.01 },
    );
    R.claws(s, J, S, P.bone, 0.16, 0.0145, P.bone);
  });
  const H = J.head;
  s.add(ellipsoid(add(H, [0, 0.12, 0]), [0.072, 0.1, 0.082]), { m: R.INK, b: 'head', k: 0.01 });
  s.add(R.folds(R.hood(J, 1.1, { peak: 0.02, open: 0.076, depth: 0.0 }), 13, 0.008), { m: veil, b: 'head', k: 0.004 });
  s.add(
    R.skirt(J, J.head[1] + 0.03, J.chest[1] - 0.14, [0.1, 0.1], [0.23, 0.18], {
      folds: 11,
      amp: 0.02,
      rag: 0.18,
      t: 0.0135,
      z: J.neck[2] - 0.04,
      open: 0.05,
    }),
    { m: veil, b: 'chest', k: 0.012 },
  );
  s.add(R.cape(J, { w0: 0.17, w1: 0.33, len: 1.2, folds: 18, amp: 0.032, rag: 0.4 }), {
    m: veil,
    b: R.capeW(J),
    k: 0.01,
  });
  s.both(d => s.add(sphere(add(H, [d * 0.03, 0.125, 0.074]), 0.0145), { m: P.eyeCold, b: 'head', k: 0 }));
  [
    [0.03, -1],
    [-0.03, 1],
  ].forEach(([x]) => s.paint(limb(add(H, [x, 0.115, 0.08]), add(H, [x, 0.03, 0.08]), 0.008), P.eyeCold, 0.004));
  s.meta.ghost = 0.35;
  s.meta.float = true;
  return s;
}
function bird(
  name: string,
  c: ReturnType<typeof mat>,
  tip: ReturnType<typeof mat>,
  o: {
    span: number;
    len: number;
    q: number;
    beak: ReturnType<typeof mat>;
    eye: ReturnType<typeof mat>;
    head?: ReturnType<typeof mat>;
  },
): Sculpt {
  const s = new Sculpt(name);
  s.cell = 0.0135 * o.q;
  s.tris = 2400;
  const J = R.flyer(s, { span: o.span, len: o.len });
  const L = o.len;
  s.add(
    R.fur(
      smooth(
        0.05,
        ellipsoid([0, 0, 0], [0.075 * o.q, 0.075 * o.q, L * 0.5]),
        limb([0, 0.02, L * 0.3], J.head, 0.055 * o.q, 0.045 * o.q),
      ),
      0.012,
      30,
    ),
    { m: c, b: 'hips', k: 0.02 },
  );
  s.add(sphere(J.head, 0.052 * o.q), { m: o.head ?? c, b: 'head', k: 0.02 });
  s.add(
    limb(add(J.head, [0, -0.004, 0.035 * o.q]), add(J.head, [0, -0.026 * o.q, 0.125 * o.q]), 0.024 * o.q, 0.0085 * o.q),
    { m: o.beak, b: 'head', k: 0.006 },
  );
  s.both((d, S) => {
    s.add(sphere(add(J.head, [d * 0.034 * o.q, 0.016 * o.q, 0.028 * o.q]), 0.0115 * o.q), {
      m: o.eye,
      b: 'head',
      k: 0,
    });
    const a = J['arm' + S],
      f = J['fore' + S],
      h = J['hand' + S];
    s.add(limb(a, f, 0.028 * o.q, 0.02 * o.q), { m: c, b: 'arm' + S, k: 0.02 });
    s.add(limb(f, h, 0.02 * o.q, 0.0115 * o.q), { m: c, b: 'fore' + S, k: 0.012 });
    const n = 9;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.4) / n;
      const p = t < 0.45 ? lerp(a, f, t / 0.45) : lerp(f, h, (t - 0.45) / 0.55);
      const L2 = (0.17 + 0.1 * Math.sin(t * 2.6)) * o.q * (o.span / 0.6);
      const q = add(p, [d * L2 * Math.max(0, t - 0.45) * 1.5, -0.008, -L2]);
      s.add(
        ellipsoid(
          lerp(p, q, 0.5),
          [0.028 * o.q * (o.span / 0.6), 0.0095 * o.q, L2 * 0.56],
          rot(0, d * -Math.max(0, t - 0.45) * 56, 0),
        ),
        { m: t > 0.6 ? tip : c, b: t < 0.45 ? 'arm' + S : 'fore' + S, k: 0.005 },
      );
    }
    s.add(limb([d * 0.03, -0.06 * o.q, -0.02], [d * 0.035, -0.115 * o.q, -0.07], 0.0105 * o.q), {
      m: o.beak,
      b: 'hips',
      k: 0.004,
    });
  });
  for (let i = -2; i <= 2; i++)
    s.add(
      ellipsoid(
        [i * 0.022 * o.q, 0, -L * 0.5 - 0.085 * o.q],
        [0.0185 * o.q, 0.009 * o.q, 0.105 * o.q],
        rot(0, i * 9, 0),
      ),
      { m: tip, b: 'tail1', k: 0.005 },
    );
  return s;
}
const crow = () =>
  bird(
    'mon_crow',
    mat('1d1b22', { rough: 0.55, vary: 0.35, wear: 0.5 }),
    mat('121016', { rough: 0.5, vary: 0.3, wear: 0.5 }),
    { span: 0.52, len: 0.32, q: 1.15, beak: P.leatherBlack, eye: P.eyeRed },
  );
const erne = () =>
  bird(
    'mon_erne',
    mat('5b4a36', { rough: 0.85, vary: 0.4, wear: 0.4 }),
    mat('2f261e', { rough: 0.8, vary: 0.3, wear: 0.4 }),
    { span: 0.95, len: 0.5, q: 1.7, beak: P.ochre, eye: P.sun, head: P.linen },
  );
function sineater(): Sculpt {
  // has eaten at too many funerals
  const s = new Sculpt('mon_sineater');
  s.cell = 0.029;
  s.tris = 5800;
  const J = R.humanoid(s, { h: 2.15, shoulder: 0.34, hip: 0.19, hunch: 0.35, arm: 1.12, leg: 0.88 });
  const f = mat('8a8370', { rough: 0.55, vary: 0.4, wear: 0.2 }),
    f2 = mat('6c5a50', { rough: 0.5, vary: 0.45, wear: 0.2 });
  R.legs(s, J, f, f2, { thigh: 0.15, calf: 0.105, ankle: 0.085, foot: 0.085 }, 0.25);
  s.add(ellipsoid(add(J.hips, [0, 0.0, 0]), [0.27, 0.17, 0.22]), { m: f, b: 'hips', k: 0.1 });
  s.add(ellipsoid(add(J.spine, [0, 0.02, 0.13]), [0.35, 0.31, 0.33]), { m: f, b: 'spine', k: 0.12 });
  s.add(ellipsoid(add(J.chest, [0, 0.12, 0.02]), [0.31, 0.23, 0.22]), { m: f, b: 'chest', k: 0.12 });
  // the mouth in the belly
  const M = add(J.spine, [0, 0.02, 0.44]);
  s.sub(ellipsoid(M, [0.21, 0.1, 0.17]), { m: P.gore, k: 0.03 });
  for (let i = 0; i < 9; i++) {
    const x = -0.17 + i * 0.0425,
      z = M[2] - 0.03 - x * x * 1.6;
    s.add(limb([x, M[1] + 0.09 - x * x * 1.3, z], [x * 0.95, M[1] + 0.025, z + 0.01], 0.021, 0.0125), {
      m: P.boneOld,
      b: 'spine',
      k: 0.006,
    });
    s.add(limb([x + 0.018, M[1] - 0.09 + x * x * 1.3, z], [x + 0.016, M[1] - 0.03, z + 0.01], 0.021, 0.0125), {
      m: P.boneOld,
      b: 'spine',
      k: 0.006,
    });
  }
  for (let i = 0; i < 5; i++)
    s.paint(
      limb(add(M, [-0.26 + i * 0.13, 0.13 + (i % 2) * 0.02, -0.1]), add(M, [-0.24 + i * 0.12, 0.2, -0.13]), 0.012),
      P.black,
      0.01,
    );
  R.arms(s, J, f, f2, { upper: 0.115, fore: 0.1, wrist: 0.075, fist: 0.1 }, 0.35);
  s.both((_d, S) => R.claws(s, J, S, f2, 0.16, 0.028, P.boneOld));
  s.add(R.skirt(J, J.hips[1] + 0.02, 0.4, [0.28, 0.23], [0.32, 0.3], { folds: 6, amp: 0.03, rag: 0.24, t: 0.018 }), {
    m: shroud,
    b: R.skirtW(J),
    k: 0.012,
  });
  // napkin and small head
  const H = J.head;
  s.add(
    R.skirt(J, J.neck[1] + 0.06, J.chest[1] + 0.02, [0.11, 0.11], [0.24, 0.2], {
      folds: 8,
      amp: 0.02,
      rag: 0.1,
      t: 0.016,
      z: J.neck[2],
    }),
    { m: P.linenDirty, b: 'chest', k: 0.012 },
  );
  s.add(ellipsoid(add(H, [0, 0.1, 0]), [0.105, 0.125, 0.115]), { m: f, b: 'head', k: 0.03 });
  s.add(ellipsoid(add(H, [0, 0.03, 0.05]), [0.1, 0.06, 0.08]), { m: f, b: 'head', k: 0.03 });
  s.both(d => {
    s.sub(sphere(add(H, [d * 0.042, 0.12, 0.11]), 0.024), { m: R.INK, k: 0.01 });
    s.add(sphere(add(H, [d * 0.042, 0.118, 0.096]), 0.0165), { m: P.eyeGreen, b: 'head', k: 0 });
  });
  for (let i = 0; i < 5; i++)
    s.add(limb(add(H, [-0.05 + i * 0.025, 0.055, 0.115]), add(H, [-0.05 + i * 0.025, 0.02, 0.125]), 0.0175), {
      m: P.black,
      b: 'head',
      k: 0.002,
    });
  return s;
}

// ------------------------------------------------------------------ Act II
function bramblekin(): Sculpt {
  const s = new Sculpt('mon_bramblekin');
  s.cell = 0.0275;
  s.tris = 5200;
  const J = R.humanoid(s, { h: 2.05, shoulder: 0.29, hip: 0.14, hunch: 0.35, arm: 1.3, leg: 0.92 });
  const w = mat('46382a', { rough: 1, vary: 0.6, wear: 0.6 }),
    sap = mat('c9541e', { rough: 0.5, glow: 0.85, vary: 0.2, wear: 0 });
  let sd = 11;
  const rn = () => {
    sd = (sd * 16807) % 2147483647;
    return sd / 2147483647;
  };
  const twist = (a: V3, b: V3, r: number, bone: string, n = 3) => {
    for (let i = 0; i < n; i++) {
      const o = (i / n) * 6.283;
      const e = (t: number): V3 =>
        add(lerp(a, b, t), [Math.cos(o + t * 4) * r * 0.75, 0, Math.sin(o + t * 4) * r * 0.75]);
      s.add(tube([e(0), e(0.35), e(0.7), e(1)], [r * 0.62, r * 0.55, r * 0.5, r * 0.42], 3), {
        m: i ? w : P.root,
        b: bone,
        k: 0.016,
      });
    }
  };
  s.both((d, S) => {
    twist(J['thigh' + S], J['shin' + S], 0.075, 'thigh' + S);
    twist(J['shin' + S], J['foot' + S], 0.062, 'shin' + S);
    for (let i = -1; i <= 1; i++)
      s.add(
        tube(
          [
            add(J['foot' + S], [0, 0.0, 0]),
            add(J['foot' + S], [i * 0.07 + d * 0.02, -0.05, 0.1]),
            add(J['foot' + S], [i * 0.13 + d * 0.03, -0.08, 0.2]),
          ],
          [0.036, 0.028, 0.017],
        ),
        { m: w, b: 'foot' + S, k: 0.01 },
      );
    twist(J['arm' + S], J['fore' + S], 0.07, 'arm' + S);
    twist(J['fore' + S], J['hand' + S], 0.062, 'fore' + S);
    const h = J['hand' + S];
    for (let i = -1; i <= 2; i++)
      s.add(
        tube(
          [
            h,
            add(h, [d * (0.06 + i * 0.012), -0.12, i * 0.05]),
            add(h, [d * (0.03 + i * 0.02), -0.25 - (i & 1) * 0.04, i * 0.07 + 0.03]),
          ],
          [0.033, 0.024, 0.0165],
        ),
        { m: i === 0 ? P.root : w, b: 'hand' + S, k: 0.01 },
      );
  });
  s.add(
    rough(
      smooth(
        0.1,
        ellipsoid(add(J.chest, [0, 0.1, 0]), [0.25, 0.21, 0.18]),
        ellipsoid(add(J.spine, [0, 0, 0]), [0.15, 0.2, 0.13]),
        ellipsoid(J.hips, [0.17, 0.12, 0.13]),
      ),
      0.07,
      9,
    ),
    {
      m: w,
      b: (_x, y) => (y > J.chest[1] - 0.04 ? [['chest', 1]] : y > J.spine[1] - 0.05 ? [['spine', 1]] : [['hips', 1]]),
      k: 0.03,
    },
  );
  s.sub(ellipsoid(add(J.chest, [0, 0.03, 0.19]), [0.075, 0.13, 0.09]), { m: sap, k: 0.02 });
  for (let i = 0; i < 4; i++)
    s.add(
      tube(
        [
          add(J.chest, [-0.1, 0.11 - i * 0.06, 0.12]),
          add(J.chest, [0.0, 0.09 - i * 0.055, 0.2]),
          add(J.chest, [0.1, 0.12 - i * 0.06, 0.12]),
        ],
        [0.02, 0.018, 0.02],
      ),
      { m: P.root, b: 'chest', k: 0.006 },
    );
  for (let i = 0; i < 16; i++) {
    const a = rn() * 6.283,
      e = rn();
    const p = add(J.chest, [Math.cos(a) * 0.23, 0.12 + e * 0.12, Math.sin(a) * 0.15 - 0.03]);
    const q = add(p, [Math.cos(a) * 0.15, 0.12 + rn() * 0.16, Math.sin(a) * 0.12 - 0.05]);
    s.add(limb(p, q, 0.022, 0.0165), { m: i % 3 ? w : P.root, b: 'chest', k: 0.01 });
    if (i % 2)
      s.add(ellipsoid(q, [0.05, 0.022, 0.04], rot(rn() * 60, rn() * 180, 0)), { m: P.moss, b: 'chest', k: 0.006 });
  }
  const H = J.head;
  s.add(rough(ellipsoid(add(H, [0, 0.1, 0.02]), [0.1, 0.15, 0.105]), 0.04, 14), { m: w, b: 'head', k: 0.03 });
  s.both(d => {
    s.sub(ellipsoid(add(H, [d * 0.043, 0.12, 0.115]), [0.026, 0.032, 0.04], rot(0, 0, d * 20)), { m: R.INK, k: 0.01 });
    s.add(sphere(add(H, [d * 0.042, 0.117, 0.09]), 0.0175), { m: P.ember, b: 'head', k: 0 });
    for (let i = 0; i < 2; i++) {
      const b = add(H, [d * 0.06, 0.2, -0.01 - i * 0.04]);
      s.add(
        tube(
          [b, add(b, [d * (0.09 + i * 0.05), 0.13, 0.02]), add(b, [d * (0.12 + i * 0.12), 0.27 - i * 0.05, 0.05])],
          [0.026, 0.02, 0.0165],
        ),
        { m: P.root, b: 'head', k: 0.012 },
      );
    }
  });
  return s;
}
function lampmoth(): Sculpt {
  const s = new Sculpt('mon_lampmoth');
  s.cell = 0.0165;
  s.tris = 3600;
  const J = R.flyer(s, { span: 0.72, len: 0.5 });
  const m = P.moth,
    d1 = mat('5d4a34', { rough: 1, vary: 0.4, wear: 0.3 }),
    pale = mat('c9b98a', { rough: 1, vary: 0.3, wear: 0.3 });
  s.add(R.fur(ellipsoid([0, 0, 0.05], [0.085, 0.085, 0.12]), 0.03, 26), { m: pale, b: 'hips', k: 0.02 });
  for (let i = 0; i < 5; i++)
    s.add(
      R.fur(
        ellipsoid([0, -0.02 - i * 0.012, -0.07 - i * 0.068], [0.075 - i * 0.009, 0.072 - i * 0.009, 0.048]),
        0.014,
        30,
      ),
      { m: i % 2 ? d1 : m, b: i > 2 ? 'tail1' : 'hips', k: 0.012 },
    );
  s.add(ellipsoid([0, -0.075, -0.11], [0.05, 0.034, 0.14]), {
    m: mat('d9ff8a', { glow: 0.9, vary: 0.2, wear: 0 }),
    b: 'hips',
    k: 0.004,
  });
  s.add(sphere(J.head, 0.062), { m: d1, b: 'head', k: 0.02 });
  s.both((d, S) => {
    s.add(sphere(add(J.head, [d * 0.045, 0.014, 0.024]), 0.034), { m: P.eyeGreen, b: 'head', k: 0 });
    const a0 = add(J.head, [d * 0.02, 0.05, 0.03]);
    const a = [a0, add(a0, [d * 0.07, 0.1, 0.09]), add(a0, [d * 0.15, 0.1, 0.17])] as V3[];
    s.add(tube(a, [0.0115, 0.0115, 0.0105]), { m: pale, b: 'head', k: 0.004 });
    for (let i = 0; i < 6; i++) {
      const p = lerp(a[1], a[2], i / 5);
      s.add(limb(p, add(p, [d * 0.012, -0.045, 0.02]), 0.0105), { m: pale, b: 'head', k: 0.002 });
    }
    const w = J['fore' + S],
      h = J['hand' + S];
    const up = (x: number, z: number): [number, number] => [x, z];
    const wing = (pts: [number, number][], y: number, tilt: number, mt: typeof m, b: any) =>
      s.add(
        extrude(
          pts.map(([x, z]) => [d * x, -z] as [number, number]),
          [0, y, 0],
          0.0105,
          rot(90, 0, d * tilt),
          0.003,
        ),
        { m: mt, b, k: 0.004 },
      );
    void w;
    void h;
    const wb = (x: number): [string, number][] => {
      const t = Math.min(1, Math.max(0, (Math.abs(x) - 0.24) / 0.16));
      return [
        ['arm' + S, 1 - t],
        ['fore' + S, t],
      ];
    };
    wing(
      [
        up(0.04, 0.1),
        up(0.3, 0.27),
        up(0.62, 0.32),
        up(0.76, 0.2),
        up(0.7, 0.02),
        up(0.5, -0.08),
        up(0.26, -0.07),
        up(0.05, -0.02),
      ],
      0.045,
      4,
      m,
      (x: number) => wb(x),
    );
    wing(
      [up(0.05, 0.0), up(0.3, -0.03), up(0.5, -0.12), up(0.52, -0.3), up(0.38, -0.42), up(0.2, -0.33), up(0.06, -0.14)],
      0.02,
      2,
      d1,
      (x: number) => wb(x),
    );
    s.paint(sphere([d * 0.52, 0.09, 0.14], 0.085), pale, 0.012);
    s.paint(sphere([d * 0.52, 0.09, 0.14], 0.055), P.black, 0.01);
    s.paint(sphere([d * 0.52, 0.09, 0.14], 0.026), P.eyeRed, 0.008);
    s.paint(sphere([d * 0.35, 0.04, -0.23], 0.06), pale, 0.012);
    s.paint(sphere([d * 0.35, 0.04, -0.23], 0.034), P.black, 0.01);
    for (let i = 0; i < 4; i++)
      s.paint(
        limb([d * (0.2 + i * 0.13), 0.06, -0.05 + i * 0.01], [d * (0.24 + i * 0.13), 0.08, 0.27], 0.0085),
        d1,
        0.008,
      );
    for (let i = 0; i < 3; i++)
      s.add(
        tube(
          [
            [d * 0.05, -0.05, 0.1 - i * 0.05],
            [d * 0.13, -0.09, 0.12 - i * 0.06],
            [d * 0.15, -0.19, 0.11 - i * 0.07],
          ],
          [0.0115, 0.0105, 0.01],
        ),
        { m: d1, b: 'hips', k: 0.004 },
      );
  });
  return s;
}
function stag(name: string, dead: boolean): Sculpt {
  const s = new Sculpt(name);
  s.cell = 0.0265;
  s.tris = 6000;
  const J = R.quadruped(s, {
    len: 0.95,
    hipH: 1.02,
    shH: 1.1,
    wid: 0.15,
    neckL: 0.52,
    neckA: 54,
    tail: 0.16,
    tailA: -50,
  });
  const m = dead
      ? mat('5b4a3b', { rough: 0.95, vary: 0.5, wear: 0.45 })
      : mat('6a5a40', { rough: 0.95, vary: 0.4, wear: 0.45 }),
    bn = dead ? P.boneOld : P.bone;
  const eye = dead ? P.eyeCold : P.sun;
  R.quadBody(
    s,
    J,
    m,
    {
      chest: [0.19, 0.24, 0.28],
      belly: dead ? [0.12, 0.13, 0.32] : [0.165, 0.18, 0.34],
      hips: [0.17, 0.2, 0.22],
      thigh: 0.115,
      shin: 0.044,
      paw: 0.05,
      arm: 0.075,
      neck: [0.13, 0.08],
    },
    0.08,
  );
  s.add(R.fur(limb(add(J.neck, [0, -0.04, 0.05]), add(J.head, [0, -0.09, -0.02]), 0.13, 0.075), 0.05, 15), {
    m: dead ? P.boneOld : P.linen,
    b: 'neck',
    k: 0.03,
  });
  if (dead) {
    for (let i = 0; i < 6; i++) {
      const z = J.chest[2] + 0.06 - i * 0.088,
        w = 0.19 - i * 0.01,
        y = J.chest[1] - 0.03;
      s.both(d =>
        s.add(
          tube(
            [
              [d * 0.03, y + 0.17, z],
              [d * w, y + 0.05, z],
              [d * w * 0.98, y - 0.1, z + 0.02],
              [d * w * 0.45, y - 0.21, z + 0.04],
            ],
            [0.017, 0.0195, 0.0195, 0.0165],
            4,
          ),
          { m: bn, b: i < 3 ? 'chest' : 'spine', k: 0.008 },
        ),
      );
    }
  } else
    for (let i = 0; i < 8; i++) {
      const p = add(J.spine, [(i % 2 ? 1 : -1) * 0.07, 0.15, 0.35 - i * 0.1]);
      s.add(rough(ellipsoid(p, [0.1, 0.045, 0.09]), 0.04, 18, i), { m: P.moss, b: i < 3 ? 'chest' : 'spine', k: 0.02 });
    }
  const H = J.head;
  const g = (x: number, y: number, z: number): V3 => add(H, [x, y, z]);
  const hm = dead ? P.bone : m;
  s.add(ellipsoid(g(0, 0.03, 0.03), [0.088, 0.09, 0.12]), { m: hm, b: 'head', k: 0.04 });
  s.add(limb(g(0, 0.0, 0.1), g(0, -0.1, 0.33), 0.066, 0.043), { m: hm, b: 'head', k: 0.03 });
  s.add(limb(g(0, -0.07, 0.06), g(0, -0.145, 0.27), 0.036, 0.025), { m: hm, b: 'jaw', k: 0.012 });
  s.both((d, S) => {
    s.sub(ellipsoid(g(d * 0.07, 0.035, 0.1), [0.026, 0.026, 0.034]), { m: R.INK, k: 0.008 });
    s.add(sphere(g(d * 0.062, 0.035, 0.1), 0.0205), { m: eye, b: 'head', k: 0 });
    if (!dead)
      s.add(ellipsoid(g(d * 0.14, 0.06, -0.03), [0.07, 0.024, 0.036], rot(0, 0, d * 20)), { m, b: 'head', k: 0.012 });
    s.sub(sphere(g(d * 0.022, -0.09, 0.365), 0.0145), { m: R.INK, k: 0.004 });
    // antlers
    const b0 = g(d * 0.045, 0.1, 0.0),
      a1 = add(b0, [d * 0.16, 0.18, -0.12]),
      a2 = add(a1, [d * 0.13, 0.26, 0.0]),
      a3 = add(a2, [-d * 0.05, 0.24, 0.13]);
    s.add(tube([b0, a1, a2, a3], [0.037, 0.032, 0.027, 0.017], 5), { m: bn, b: 'head', k: 0.012 });
    [
      [a1, [d * 0.02, 0.16, 0.17]],
      [lerp(a1, a2, 0.45), [d * 0.17, 0.12, 0.05]],
      [a2, [d * 0.16, 0.14, -0.02]],
      [lerp(a2, a3, 0.5), [d * 0.1, 0.16, -0.05]],
      [b0, [d * 0.05, 0.08, 0.17]],
    ].forEach(([p, q]) => s.add(limb(p as V3, add(p as V3, q as V3), 0.025, 0.0165), { m: bn, b: 'head', k: 0.012 }));
    if (!dead)
      [a3, add(a2, [d * 0.16, 0.14, -0.02])].forEach(p => s.add(sphere(p, 0.034), { m: P.sun, b: 'head', k: 0 }));
    if (dead)
      s.add(tube([a2, add(a2, [d * 0.02, -0.16, 0.03]), add(a2, [d * 0.0, -0.33, 0.05])], [0.018, 0.022, 0.0165]), {
        m: P.moss,
        b: 'head',
        k: 0.006,
      });
    s.add(limb(J['hand' + S], J['fist' + S], 0.045, 0.042), { m: P.black, b: 'hand' + S, k: 0.006 });
    s.add(limb(add(J['toe' + S], [0, 0.04, -0.02]), J['toe' + S], 0.045, 0.042), {
      m: P.black,
      b: 'foot' + S,
      k: 0.006,
    });
  });
  s.add(R.fur(tube([J.tail1, J.tail2, J.tail3], [0.045, 0.05, 0.022]), 0.02, 24), {
    m: dead ? rag : P.linen,
    b: 'tail1',
    k: 0.02,
  });
  if (!dead) s.add(torus(g(0, 0.62, -0.1), 0.2, 0.0185, rot(20, 0, 0)), { m: P.sun, b: 'head', k: 0 });
  return s;
}
function fenwretch(): Sculpt {
  const s = new Sculpt('mon_fenwretch');
  s.cell = 0.0225;
  s.tris = 4800;
  const J = R.humanoid(s, { h: 1.7, shoulder: 0.2, hunch: 0.8, arm: 1.35, leg: 0.9 });
  const f = P.drowned,
    fd = mat('3e5450', { rough: 0.3, vary: 0.4, wear: 0.15 }),
    weed = mat('3e4a22', { rough: 0.5, vary: 0.5, wear: 0.3 });
  R.legs(s, J, f, fd, { thigh: 0.075, calf: 0.05, ankle: 0.038, foot: 0.045 }, 0.3);
  s.both((d, S) => {
    for (let i = -1; i <= 1; i++)
      s.add(limb(add(J['toe' + S], [0, 0, -0.03]), add(J['toe' + S], [i * 0.055, -0.015, 0.075]), 0.02, 0.0135), {
        m: fd,
        b: 'foot' + S,
        k: 0.016,
      });
  });
  R.torso(s, J, f, { chest: [0.165, 0.16, 0.125], belly: [0.14, 0.14, 0.13], hips: [0.13, 0.1, 0.1] });
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const p = add(lerp(J.neck, J.hips, t), [0, 0.02, -0.11 - Math.sin(t * 3) * 0.02]);
    s.add(limb(p, add(p, [0, 0.055, -0.055]), 0.02, 0.0125), { m: fd, b: t < 0.5 ? 'chest' : 'spine', k: 0.014 });
  }
  R.arms(s, J, f, fd, { upper: 0.045, fore: 0.042, wrist: 0.034 }, 0);
  s.both((d, S) => {
    R.claws(s, J, S, fd, 0.2, 0.0165, P.boneOld);
    s.add(
      extrude(
        [
          [0, 0.02],
          [d * 0.03, -0.13],
          [d * 0.015, -0.3],
          [0, -0.34],
        ],
        add(J['fore' + S], [0, 0, -0.02]),
        0.011,
        rot(0, 90, 0),
        0.003,
      ),
      { m: fd, b: 'fore' + S, k: 0.01 },
    );
  });
  [
    [0.12, 0.1, -0.06],
    [-0.1, 0.13, -0.08],
    [0.02, 0.16, -0.1],
    [0.16, 0.02, 0.02],
    [-0.15, 0.0, 0.03],
  ].forEach((p, i) => {
    const a = add(J.chest, p as V3);
    s.add(
      tube(
        [a, add(a, [p[0] * 0.3, -0.13, p[2] * 0.2]), add(a, [p[0] * 0.35, -0.28 - i * 0.03, p[2] * 0.3 + 0.01])],
        [0.022, 0.018, 0.0135],
      ),
      { m: weed, b: 'chest', k: 0.008 },
    );
  });
  s.add(
    R.skirt(J, J.hips[1] + 0.05, 0.42, [0.135, 0.11], [0.18, 0.17], { folds: 7, amp: 0.025, rag: 0.3, t: 0.0135 }),
    { m: weed, b: R.skirtW(J), k: 0.008 },
  );
  // lamprey head
  const H = J.head;
  s.add(
    smooth(
      0.05,
      ellipsoid(add(H, [0, 0.08, 0.0]), [0.095, 0.1, 0.13]),
      limb(J.neck, add(H, [0, 0.06, -0.02]), 0.07, 0.08),
    ),
    { m: f, b: 'head', k: 0.03 },
  );
  s.sub(ellipsoid(add(H, [0, 0.055, 0.14]), [0.062, 0.062, 0.075]), { m: P.gore, k: 0.012 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283;
    s.add(
      limb(
        add(H, [Math.cos(a) * 0.066, 0.055 + Math.sin(a) * 0.066, 0.118]),
        add(H, [Math.cos(a) * 0.034, 0.055 + Math.sin(a) * 0.034, 0.112]),
        0.0135,
        0.0065,
      ),
      { m: P.bone, b: 'head', k: 0.003 },
    );
  }
  s.both(d => {
    s.add(sphere(add(H, [d * 0.075, 0.13, 0.05]), 0.02), { m: P.eyeGreen, b: 'head', k: 0 });
    [0, 1, 2].forEach(i =>
      s.sub(ellipsoid(add(H, [d * 0.095, 0.05, -0.02 - i * 0.03]), [0.012, 0.024, 0.0085]), { m: P.gore, k: 0.004 }),
    );
  });
  [-0.05, 0.0, 0.05].forEach((x, i) => {
    const a = add(H, [x, 0.16, -0.04]);
    s.add(
      tube([a, add(a, [x * 0.8, -0.06, -0.08]), add(a, [x * 1.2, -0.24 - i * 0.03, -0.09])], [0.026, 0.022, 0.0135]),
      { m: weed, b: 'head', k: 0.01 },
    );
  });
  return s;
}
const penitent = mat('8d7f68', { rough: 0.97, vary: 0.3, wear: 0.3 });
function flagellant(): Sculpt {
  const s = new Sculpt('mon_flagellant');
  s.cell = 0.0215;
  s.tris = 4700;
  const J = R.humanoid(s, { h: 1.8, shoulder: 0.205, hunch: 0.18 });
  const sk = P.skinPale;
  R.legs(s, J, sk, P.linenDirty, { thigh: 0.075, calf: 0.052 }, 0.22);
  R.torso(s, J, sk, { chest: [0.155, 0.16, 0.11], belly: [0.115, 0.13, 0.085], hips: [0.13, 0.1, 0.1] });
  s.add(R.skirt(J, J.hips[1] + 0.09, 0.3, [0.14, 0.11], [0.215, 0.2], { folds: 7, amp: 0.024, rag: 0.14 }), {
    m: penitent,
    b: R.skirtW(J),
    k: 0.01,
  });
  s.add(
    R.strap(
      [
        [0.14, J.hips[1] + 0.08, 0.02],
        [0, J.hips[1] + 0.075, 0.122],
        [-0.14, J.hips[1] + 0.08, 0.02],
        [0, J.hips[1] + 0.085, -0.115],
        [0.14, J.hips[1] + 0.08, 0.02],
      ],
      0.018,
    ),
    { m: P.linen, b: 'hips', k: 0.004 },
  );
  s.add(
    tube(
      [
        [0.05, J.hips[1] + 0.07, 0.13],
        [0.065, J.hips[1] - 0.09, 0.165],
        [0.06, J.hips[1] - 0.27, 0.18],
      ],
      [0.0145, 0.0145, 0.02],
    ),
    { m: P.linen, b: R.skirtW(J), k: 0.003 },
  );
  for (let i = 0; i < 6; i++)
    s.paint(
      limb(
        add(J.chest, [-0.12 + i * 0.045, 0.17 - (i % 2) * 0.05, -0.1]),
        add(J.chest, [-0.05 + i * 0.03, -0.05 - (i % 3) * 0.04, -0.12]),
        0.0095,
      ),
      P.gore,
      0.007,
    );
  for (let i = 0; i < 3; i++)
    s.paint(
      limb(add(J.chest, [-0.09 + i * 0.07, 0.12, 0.12]), add(J.chest, [-0.03 + i * 0.06, -0.05, 0.12]), 0.008),
      P.gore,
      0.007,
    );
  R.arms(s, J, sk, P.linenDirty, { upper: 0.05, fore: 0.043 }, 0.55);
  const H = J.head;
  s.add(
    smooth(
      0.03,
      ellipsoid(add(H, [0, 0.11, 0]), [0.095, 0.115, 0.108]),
      cone(add(H, [0, 0.16, -0.01]), add(H, [0, 0.5, -0.07]), 0.09, 0.022, 0.01),
    ),
    { m: penitent, b: 'head', k: 0.01 },
  );
  s.add(
    R.skirt(J, H[1] + 0.06, J.chest[1] + 0.06, [0.09, 0.095], [0.18, 0.16], {
      folds: 9,
      amp: 0.014,
      rag: 0.08,
      t: 0.0135,
      z: J.neck[2] - 0.02,
    }),
    { m: penitent, b: 'chest', k: 0.014 },
  );
  s.both(d => s.sub(ellipsoid(add(H, [d * 0.036, 0.125, 0.11]), [0.019, 0.0145, 0.04]), { m: R.INK, k: 0.005 }));
  s.paint(limb(add(H, [0.036, 0.11, 0.11]), add(H, [0.04, 0.02, 0.1]), 0.01), P.gore, 0.006);
  s.meta.weapon = 'wpn_scourge';
  return s;
}
function cantor(): Sculpt {
  const s = new Sculpt('mon_cantor');
  s.cell = 0.0205;
  s.tris = 5000;
  const J = R.humanoid(s, { h: 1.62, shoulder: 0.165, hunch: 0.06, cape: false });
  const red = mat('6a1f2b', { rough: 0.92, vary: 0.25, wear: 0.3 }),
    white = mat('b8b2a2', { rough: 0.95, vary: 0.25, wear: 0.25 });
  R.legs(s, J, red, P.leatherBlack, { thigh: 0.065 }, 0.3);
  R.torso(s, J, white, { chest: [0.13, 0.15, 0.1] });
  s.add(R.skirt(J, J.hips[1] + 0.1, 0.05, [0.125, 0.1], [0.24, 0.23], { folds: 9, amp: 0.024, rag: 0.05 }), {
    m: red,
    b: R.skirtW(J, 0.7),
    k: 0.015,
  });
  s.add(R.skirt(J, J.neck[1] - 0.03, 0.62, [0.1, 0.085], [0.235, 0.21], { folds: 11, amp: 0.02, rag: 0.05 }), {
    m: white,
    b: (_x, y) => (y > J.spine[1] ? [['chest', 1]] : [['hips', 1]]),
    k: 0.012,
  });
  s.both((d, S) => {
    s.add(limb(J['arm' + S], J['fore' + S], 0.048, 0.048), { m: white, b: 'arm' + S, k: 0.03 });
    s.add(
      cut(
        cone(J['fore' + S], lerp(J['fore' + S], J['hand' + S], 0.9), 0.045, 0.085, 0.01),
        cone(lerp(J['fore' + S], J['hand' + S], 0.35), lerp(J['fore' + S], J['hand' + S], 1.3), 0.02, 0.1),
      ),
      { m: white, b: 'fore' + S, k: 0.012 },
    );
    s.add(limb(lerp(J['fore' + S], J['hand' + S], 0.4), J['hand' + S], 0.03, 0.026), {
      m: red,
      b: 'fore' + S,
      k: 0.004,
    });
    R.fist(s, J, S, P.skinPale, 0.04);
  });
  s.add(torus(add(J.neck, [0, 0.0, 0]), 0.07, 0.024, rot(8, 0, 0)), { m: red, b: 'chest', k: 0.006 });
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7;
    s.add(sphere(add(J.neck, [Math.cos(a) * 0.082, 0.0, Math.sin(a) * 0.082]), 0.022), {
      m: white,
      b: 'chest',
      k: 0.006,
    });
  }
  const H = J.head;
  R.face(s, J, P.skinPale, { size: 1.0, jaw: 0.066, eye: P.eyeCold });
  s.sub(ellipsoid(add(H, [0, 0.045, 0.115]), [0.03, 0.042, 0.05]), { m: R.INK, k: 0.008 });
  s.add(R.hair(J, 1.0, { vol: 1.03 }), { m: P.hairBlack, b: 'head', k: 0.006 });
  s.both(d => {
    s.add(sphere(add(H, [d * 0.036, 0.133, 0.096]), 0.015), { m: P.eyeCold, b: 'head', k: 0 });
    s.paint(limb(add(H, [d * 0.036, 0.12, 0.11]), add(H, [d * 0.04, 0.03, 0.1]), 0.0075), R.INK, 0.004);
  });
  s.meta.weapon = 'wpn_hymnal';
  return s;
}
function tollman(): Sculpt {
  // wears the bell he rings
  const s = new Sculpt('mon_tollman');
  s.cell = 0.031;
  s.tris = 6200;
  const J = R.humanoid(s, { h: 2.4, shoulder: 0.37, hip: 0.16, hunch: 0.4, arm: 1.15 });
  const sk = mat('9b7763', { rough: 0.7, vary: 0.25, wear: 0.2 });
  R.legs(s, J, P.cloth, P.leatherDark, { thigh: 0.15, calf: 0.11, ankle: 0.08, foot: 0.085 }, 0.45);
  R.torso(s, J, sk, { chest: [0.3, 0.24, 0.2], belly: [0.27, 0.22, 0.22], hips: [0.24, 0.14, 0.18] }, 0.1);
  s.add(R.skirt(J, J.hips[1] + 0.12, 0.5, [0.25, 0.2], [0.33, 0.3], { folds: 7, amp: 0.03, rag: 0.16, t: 0.02 }), {
    m: penitent,
    b: R.skirtW(J),
    k: 0.012,
  });
  R.arms(s, J, sk, P.leatherDark, { upper: 0.115, fore: 0.095, wrist: 0.07, fist: 0.09 }, 0.6);
  s.both((d, S) => {
    [0, 1, 2].forEach(i =>
      s.add(torus(lerp(J['fore' + S], J['hand' + S], 0.3 + i * 0.22), 0.1 - i * 0.008, 0.0185, rot(0, 0, d * 38)), {
        m: P.iron,
        b: 'fore' + S,
        k: 0.004,
      }),
    );
  });
  s.both(d =>
    s.add(
      R.strap(
        [
          add(J.neck, [d * 0.16, 0.05, -0.05]),
          add(J.chest, [d * 0.06, 0.08, 0.215]),
          add(J.spine, [-d * 0.16, 0.05, 0.17]),
          add(J.hips, [-d * 0.22, 0.12, 0.02]),
        ],
        0.028,
      ),
      { m: P.leatherDark, b: (_x, y) => (y > J.chest[1] - 0.05 ? [['chest', 1]] : [['spine', 1]]), k: 0.006 },
    ),
  );
  // bell over the head
  const H = add(J.head, [0, -0.09, 0.0]);
  const bell = cut(
    lathe(
      [
        [0, 0.5],
        [0.09, 0.49],
        [0.15, 0.42],
        [0.18, 0.25],
        [0.215, 0.1],
        [0.275, 0.0],
        [0.28, -0.03],
        [0, -0.03],
      ],
      H,
      rot(8, 0, 0),
    ),
    lathe(
      [
        [0, 0.44],
        [0.1, 0.38],
        [0.14, 0.22],
        [0.18, 0.08],
        [0.235, -0.06],
        [0, -0.06],
      ],
      H,
      rot(8, 0, 0),
    ),
  );
  s.add(bell, { m: P.bronze, b: 'head', k: 0.006 });
  [0.05, 0.12, 0.33].forEach((y, i) =>
    s.add(torus(add(H, R.apply3(rot(8, 0, 0), [0, y, 0])), [0.244, 0.212, 0.171][i], 0.0165, rot(8, 0, 0)), {
      m: P.gold,
      b: 'head',
      k: 0.006,
    }),
  );
  s.add(torus(add(H, [0, 0.54, 0.07]), 0.06, 0.026, rot(98, 0, 0)), { m: P.bronze, b: 'head', k: 0.012 });
  s.paint(rough(ellipsoid(add(H, [0.1, 0.12, 0.15]), [0.12, 0.17, 0.12]), 0.12, 9), P.verdigris, 0.02);
  s.add(limb(add(H, [0.0, -0.02, 0.1]), add(H, [0.0, -0.02, 0.3]), 0.02), { m: P.iron, b: 'head', k: 0.01 });
  s.sub(
    tube([add(H, [-0.07, 0.24, 0.24]), add(H, [-0.05, 0.12, 0.27]), add(H, [-0.09, 0.0, 0.3])], [0.0135, 0.017, 0.022]),
    { m: R.INK, k: 0.006 },
  );
  s.meta.weapon = 'wpn_tollhammer';
  return s;
}
function gargoyle(): Sculpt {
  const s = new Sculpt('mon_gargoyle');
  s.cell = 0.0265;
  s.tris = 5600;
  const J = R.humanoid(s, { h: 1.85, shoulder: 0.25, hip: 0.13, hunch: 0.62, arm: 1.2, leg: 0.88, cape: true });
  const g = mat('5f5e60', { rough: 0.9, vary: 0.4, wear: 0.65 });
  const R2 = (a: any) => rough(a, 0.014, 18);
  s.both((d, S) => {
    s.add(R2(limb(J['thigh' + S], J['shin' + S], 0.105, 0.065)), { m: g, b: 'thigh' + S, k: 0.03 });
    s.add(limb(J['shin' + S], J['foot' + S], 0.06, 0.045), { m: g, b: 'shin' + S, k: 0.02 });
    for (let i = -1; i <= 1; i++)
      s.add(limb(J['foot' + S], add(J['toe' + S], [i * 0.05, -0.015, 0.03]), 0.04, 0.0185), {
        m: g,
        b: 'foot' + S,
        k: 0.012,
      });
  });
  R.torso(s, J, g, { chest: [0.215, 0.18, 0.15], belly: [0.13, 0.14, 0.11], hips: [0.15, 0.11, 0.12] });
  R.arms(s, J, g, g, { upper: 0.078, fore: 0.064, wrist: 0.05, fist: 0.06 }, 0);
  s.both((d, S) => {
    R.claws(s, J, S, g, 0.16, 0.024, P.stoneDark); // folded wings
    const a = add(J.chest, [d * 0.1, 0.17, -0.14]),
      b = add(a, [d * 0.24, 0.32, -0.12]),
      c = add(b, [d * 0.16, -0.62, -0.12]);
    s.add(tube([a, lerp(a, b, 0.6), b], [0.045, 0.036, 0.032]), { m: g, b: 'chest', k: 0.02 });
    s.add(limb(b, c, 0.03, 0.0175), { m: g, b: 'chest', k: 0.01 });
    s.add(limb(b, add(b, [d * 0.03, 0.09, 0.03]), 0.022, 0.0165), { m: g, b: 'chest', k: 0.006 });
    for (let i = 0; i < 3; i++) {
      const e = add(c, [-d * (0.1 + i * 0.09), 0.08 + i * 0.07, 0.02]);
      s.add(limb(b, e, 0.0225, 0.0165), { m: g, b: 'chest', k: 0.008 });
    }
    const poly: V3[] = [a, b, c];
    const n = v.norm(v.cross(v.sub(b, a), v.sub(c, a)));
    const o = v.dot(n, a);
    s.add(
      {
        d: (x, y, z) => {
          const p: V3 = [x, y, z];
          let e = Math.abs(v.dot(n, p) - o) - 0.0155;
          for (let i = 0; i < 3; i++) {
            const u = poly[i],
              w = poly[(i + 1) % 3];
            const ed = v.sub(w, u);
            const no = v.norm(v.cross(ed, n));
            const sg = v.dot(no, v.sub(poly[(i + 2) % 3], u)) > 0 ? -1 : 1;
            e = Math.max(e, sg * v.dot(no, v.sub(p, u)));
          }
          return e;
        },
        c: v.mul(add(add(a, b), c), 1 / 3),
        r: 0.5,
      },
      { m: P.stoneDark, b: 'chest', k: 0.008 },
    );
  });
  const H = J.head;
  s.add(
    R2(
      smooth(
        0.04,
        ellipsoid(add(H, [0, 0.09, 0.0]), [0.105, 0.11, 0.12]),
        limb(add(H, [0, 0.05, 0.07]), add(H, [0, 0.03, 0.17]), 0.07, 0.05),
      ),
    ),
    { m: g, b: 'head', k: 0.03 },
  );
  s.sub(ellipsoid(add(H, [0, 0.0, 0.18]), [0.05, 0.024, 0.07]), { m: R.INK, k: 0.01 });
  s.both(d => {
    s.sub(sphere(add(H, [d * 0.045, 0.105, 0.13]), 0.026), { m: R.INK, k: 0.01 });
    s.add(sphere(add(H, [d * 0.044, 0.102, 0.115]), 0.0165), { m: P.violet, b: 'head', k: 0 });
    s.add(
      R.horn(
        add(H, [d * 0.07, 0.17, 0.0]),
        [add(H, [d * 0.15, 0.27, -0.04]), add(H, [d * 0.12, 0.38, -0.02])],
        0.034,
        0.0165,
      ),
      { m: P.stoneDark, b: 'head', k: 0.01 },
    );
    s.add(cone(add(H, [d * 0.1, 0.1, -0.02]), add(H, [d * 0.2, 0.15, -0.08]), 0.034, 0.0135, 0.004), {
      m: g,
      b: 'head',
      k: 0.01,
    });
    s.add(limb(add(H, [d * 0.026, 0.015, 0.2]), add(H, [d * 0.026, 0.06, 0.205]), 0.0145, 0.008), {
      m: P.stone,
      b: 'head',
      k: 0.004,
    });
  });
  s.add(
    tube(
      [
        add(J.hips, [0, 0, -0.1]),
        add(J.hips, [0.06, -0.3, -0.25]),
        add(J.hips, [0.2, -0.5, -0.3]),
        add(J.hips, [0.32, -0.42, -0.28]),
      ],
      [0.045, 0.032, 0.026, 0.0165],
    ),
    { m: g, b: 'hips', k: 0.02 },
  );
  [
    [0, 0.18, 0.02],
    [0.13, 0.14, -0.02],
  ].forEach(p =>
    s.add(rough(ellipsoid(add(J.chest, p as V3), [0.09, 0.026, 0.07]), 0.02, 20), { m: P.moss, b: 'chest', k: 0.01 }),
  );
  return s;
}

// ------------------------------------------------------------------ Act III
function delver(): Sculpt {
  const s = new Sculpt('mon_delver');
  s.cell = 0.0225;
  s.tris = 5000;
  const J = R.humanoid(s, { h: 1.72, shoulder: 0.225, hunch: 0.35, arm: 1.1, leg: 0.92 });
  const sk = mat('8d6f58', { rough: 0.75, vary: 0.35, wear: 0.2 }),
    shirt = mat('5a4a36', { rough: 0.97, vary: 0.4, wear: 0.35 });
  R.legs(s, J, P.cloth, P.leatherDark, { thigh: 0.088, calf: 0.064, foot: 0.055 }, 0.5);
  R.torso(s, J, shirt, { chest: [0.185, 0.17, 0.125], belly: [0.15, 0.14, 0.12] });
  R.arms(s, J, sk, P.linenDirty, { upper: 0.063, fore: 0.053, wrist: 0.042, fist: 0.056 }, 0.4);
  s.both((d, S) => {
    s.add(ellipsoid(J['arm' + S], [0.078, 0.07, 0.078]), { m: shirt, b: 'arm' + S, k: 0.02 });
    s.add(
      R.strap(
        [
          add(J.neck, [d * 0.09, 0.0, -0.05]),
          add(J.neck, [d * 0.1, -0.05, 0.07]),
          add(J.chest, [d * 0.085, -0.02, 0.13]),
          add(J.hips, [d * 0.09, 0.1, 0.125]),
        ],
        0.0165,
      ),
      { m: P.leather, b: (_x, y) => (y > J.chest[1] - 0.06 ? [['chest', 1]] : [['spine', 1]]), k: 0.004 },
    );
  });
  R.belt(s, J, P.leatherDark, P.iron, [0.168, 0.135], 0.08, [
    [0.7, 1.1],
    [2.6, 1.2],
  ]);
  s.add(
    tube(
      [
        add(J.hips, [-0.18, 0.08, 0.05]),
        add(J.hips, [-0.25, -0.1, 0.0]),
        add(J.hips, [-0.17, -0.2, -0.06]),
        add(J.hips, [-0.13, 0.05, -0.14]),
      ],
      [0.02, 0.02, 0.02, 0.02],
    ),
    { m: P.linen, b: 'hips', k: 0.004 },
  );
  s.add(R.skirt(J, J.hips[1] + 0.05, 0.56, [0.16, 0.13], [0.2, 0.18], { folds: 6, amp: 0.018, rag: 0.08 }), {
    m: P.leather,
    b: R.skirtW(J),
    k: 0.01,
  });
  const H = J.head;
  s.add(limb(J.neck, add(H, [0, 0.05, 0]), 0.065, 0.06), { m: sk, b: 'neck', k: 0.02 });
  s.add(ellipsoid(add(H, [0, 0.11, 0]), [0.094, 0.115, 0.108]), { m: sk, b: 'head', k: 0.02 });
  s.add(
    smooth(
      0.02,
      ellipsoid(add(H, [0, 0.065, 0.06]), [0.084, 0.06, 0.068]),
      cone(add(H, [0, 0.055, 0.1]), add(H, [0, 0.035, 0.185]), 0.046, 0.038, 0.01),
    ),
    { m: P.leather, b: 'head', k: 0.006 },
  );
  s.both(d => {
    s.add(cone(add(H, [d * 0.05, 0.035, 0.09]), add(H, [d * 0.09, 0.01, 0.15]), 0.032, 0.03, 0.006), {
      m: P.iron,
      b: 'head',
      k: 0.004,
    });
    s.add(torus(add(H, [d * 0.04, 0.135, 0.1]), 0.03, 0.0125, rot(90, d * 18, 0)), {
      m: P.bronze,
      b: 'head',
      k: 0.003,
    });
    s.add(sphere(add(H, [d * 0.04, 0.135, 0.092]), 0.0225), { m: P.ember, b: 'head', k: 0 });
  });
  s.add(
    cutS(0.006, ellipsoid(add(H, [0, 0.17, -0.01]), [0.12, 0.09, 0.13]), box(add(H, [0, 0.08, 0]), [0.2, 0.08, 0.2])),
    { m: P.iron, b: 'head', k: 0.004 },
  );
  s.add(
    cutS(
      0.004,
      ellipsoid(add(H, [0, 0.165, 0.0]), [0.16, 0.022, 0.175]),
      ellipsoid(add(H, [0, 0.14, 0]), [0.11, 0.03, 0.12]),
    ),
    { m: P.iron, b: 'head', k: 0.006 },
  );
  const k = R.candle(add(H, [0, 0.225, 0.075]), 0.055, 0.024);
  s.add(k.wax, { m: P.wax, b: 'head', k: 0.006 });
  s.add(k.flame, { m: P.flame, b: 'head', k: 0 });
  s.meta.weapon = 'wpn_pick';
  return s;
}
function cinderdead(): Sculpt {
  const coal = mat('231c19', { rough: 0.85, vary: 0.35, wear: 0.35 }),
    hot = mat('ff7a1e', { rough: 1, glow: 1, vary: 0.35, wear: 0 });
  const { s, J } = skeletonBase('mon_cinderdead', { h: 1.72, hunch: 0.42, eye: P.flame, b: coal });
  s.add(ellipsoid(add(J.chest, [0, 0.07, 0.0]), [0.085, 0.13, 0.062]), { m: hot, b: 'chest', k: 0 });
  s.add(ellipsoid(add(J.hips, [0, 0.055, 0.02]), [0.06, 0.05, 0.05]), { m: hot, b: 'hips', k: 0 });
  s.paint(ellipsoid(add(J.head, [0, 0.12, 0]), [0.2, 0.2, 0.2]), coal, 0.02);
  s.both(d => {
    s.paint(sphere(add(J.head, [d * 0.036, 0.13, 0.095]), 0.024), P.flame, 0.006);
  });
  s.paint(ellipsoid(add(J.head, [0, 0.045, 0.08]), [0.05, 0.014, 0.05]), P.ember, 0.006);
  s.both((_d, S) => {
    s.paint(sphere(J['fore' + S], 0.03), hot, 0.012);
    s.paint(sphere(J['shin' + S], 0.032), hot, 0.012);
    s.paint(sphere(J['hand' + S], 0.03), hot, 0.02);
    R.claws(s, J, S, coal, 0.13, 0.0145, hot);
  });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    const p = add(J.head, [Math.cos(a) * 0.05, 0.24, Math.sin(a) * 0.05 - 0.01]);
    s.add(limb(p, add(p, [Math.cos(a) * 0.02, 0.08 + (i % 3) * 0.035, -0.02]), 0.024, 0.009), {
      m: hot,
      b: 'head',
      k: 0.006,
    });
  }
  s.tris = 5000;
  s.meta.burning = true;
  return s;
}
function sunblind(): Sculpt {
  // looked at it. Still looking.
  const s = new Sculpt('mon_sunblind');
  s.cell = 0.0215;
  s.tris = 5000;
  const J = R.humanoid(s, { h: 1.82, shoulder: 0.185, hunch: 0.2, arm: 1.1 });
  const robe = mat('9b8456', { rough: 0.96, vary: 0.35, wear: 0.35 });
  R.legs(s, J, robe, P.linenDirty, {}, 0.3);
  R.torso(s, J, robe, { chest: [0.145, 0.16, 0.108] });
  s.add(R.skirt(J, J.hips[1] + 0.12, 0.08, [0.135, 0.11], [0.26, 0.25], { folds: 8, amp: 0.028, rag: 0.16 }), {
    m: robe,
    b: R.skirtW(J, 0.7),
    k: 0.018,
  });
  s.both((d, S) => {
    s.add(limb(J['arm' + S], J['fore' + S], 0.05, 0.048), { m: robe, b: 'arm' + S, k: 0.03 });
    s.add(
      cut(
        cone(J['fore' + S], lerp(J['fore' + S], J['hand' + S], 0.8), 0.046, 0.076, 0.01),
        cone(lerp(J['fore' + S], J['hand' + S], 0.3), lerp(J['fore' + S], J['hand' + S], 1.2), 0.02, 0.09),
      ),
      { m: robe, b: 'fore' + S, k: 0.012 },
    );
    s.add(limb(lerp(J['fore' + S], J['hand' + S], 0.35), J['hand' + S], 0.032, 0.026), {
      m: P.burnt,
      b: 'fore' + S,
      k: 0.006,
    });
    R.claws(s, J, S, P.burnt, 0.12, 0.0145, P.burnt);
  });
  s.add(
    R.strap(
      [add(J.neck, [0.1, -0.01, 0.04]), add(J.chest, [0, 0.06, 0.125]), add(J.chest, [-0.12, -0.08, 0.07])],
      0.0165,
    ),
    { m: P.leather, b: 'chest', k: 0.004 },
  );
  s.add(R.hood(J, 1.08, { peak: 0.03, open: 0.085 }), { m: robe, b: 'head', k: 0.004 });
  const H = J.head;
  s.add(ellipsoid(add(H, [0, 0.12, 0.0]), [0.078, 0.108, 0.092]), { m: P.burnt, b: 'head', k: 0.006 });
  s.both(d => {
    s.add(ellipsoid(add(H, [d * 0.034, 0.133, 0.084]), [0.026, 0.0185, 0.02]), { m: P.sun, b: 'head', k: 0 });
    s.add(
      tube(
        [add(H, [d * 0.036, 0.125, 0.094]), add(H, [d * 0.042, 0.06, 0.092]), add(H, [d * 0.045, -0.01, 0.1])],
        [0.0125, 0.0125, 0.015],
      ),
      { m: mat('ffb52e', { glow: 0.9, vary: 0.2, wear: 0 }), b: 'head', k: 0.004 },
    );
  });
  // a paper sun on a pole across the back
  const c = add(J.neck, [0, 0.42, -0.16]);
  s.add(limb(add(J.hips, [0, 0.1, -0.14]), c, 0.0185), { m: P.wood, b: 'chest', k: 0.004 });
  s.add(cone(add(c, [0, 0, -0.014]), add(c, [0, 0, 0.014]), 0.12, 0.12, 0.005), { m: P.gold, b: 'chest', k: 0.004 });
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    s.add(
      limb(
        add(c, [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0]),
        add(c, [Math.cos(a) * (i % 2 ? 0.19 : 0.23), Math.sin(a) * (i % 2 ? 0.19 : 0.23), 0]),
        0.022,
        0.0125,
      ),
      { m: P.gold, b: 'chest', k: 0.004 },
    );
  }
  s.sub(cone(add(c, [0, 0, 0.004]), add(c, [0, 0, 0.05]), 0.078, 0.078), { m: P.black, k: 0.003 });
  return s;
}
function gilded(): Sculpt {
  const s = new Sculpt('mon_gilded');
  s.cell = 0.025;
  s.tris = 5800;
  const J = R.humanoid(s, { h: 2.08, shoulder: 0.27, hip: 0.12, hunch: 0.15 });
  const g = mat('b98a35', { rough: 0.3, metal: 0.95, vary: 0.25, wear: 0.6 }),
    gd = mat('7a5722', { rough: 0.4, metal: 0.9, vary: 0.35, wear: 0.6 }),
    hot = mat('ffc23a', { rough: 0.6, glow: 0.95, vary: 0.2, wear: 0 });
  R.legs(s, J, gd, g, { thigh: 0.108, calf: 0.082, ankle: 0.064, foot: 0.066 }, 0.55);
  R.torso(s, J, g, { chest: [0.21, 0.19, 0.15], belly: [0.155, 0.13, 0.12], hips: [0.17, 0.11, 0.13] });
  R.arms(s, J, gd, g, { upper: 0.075, fore: 0.066, wrist: 0.052, fist: 0.066 }, 0.8);
  s.both((d, S) => {
    const a = J['arm' + S];
    s.add(
      cutS(
        0.008,
        ellipsoid(add(a, [d * 0.02, 0.05, 0]), [0.13, 0.1, 0.135], rot(0, 0, -d * 20)),
        ellipsoid(add(a, [d * 0.01, -0.01, 0]), [0.115, 0.08, 0.12], rot(0, 0, -d * 20)),
      ),
      { m: g, b: 'clav' + S, k: 0.006 },
    );
    s.add(ellipsoid(add(J['shin' + S], [0, 0.02, 0.05]), [0.07, 0.08, 0.052]), { m: g, b: 'shin' + S, k: 0.006 });
    for (let i = 0; i < 4; i++) {
      const p = add(a, [d * (0.03 + i * 0.03), 0.02 - i * 0.02, -0.08 + i * 0.05]);
      s.add(limb(p, add(p, [d * 0.008, -0.12 - (i % 2) * 0.05, 0]), 0.021, 0.028), { m: g, b: 'arm' + S, k: 0.014 });
    }
  });
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7;
    const p: V3 = [Math.cos(a) * 0.18, J.hips[1] + 0.04, Math.sin(a) * 0.14];
    s.add(limb(p, add(p, [Math.cos(a) * 0.03, -0.17 - (i % 3) * 0.06, Math.sin(a) * 0.03]), 0.03, 0.038), {
      m: i % 2 ? g : gd,
      b: R.skirtW(J, 0.7),
      k: 0.018,
    });
  }
  s.sub(
    tube(
      [
        add(J.chest, [0.03, 0.16, 0.15]),
        add(J.chest, [-0.03, 0.05, 0.165]),
        add(J.chest, [0.04, -0.05, 0.15]),
        add(J.spine, [0.0, 0.02, 0.13]),
      ],
      [0.0165, 0.021, 0.0165, 0.0165],
    ),
    { m: hot, k: 0.006 },
  );
  const H = J.head;
  s.add(
    smooth(
      0.03,
      cone(add(H, [0, -0.02, 0]), add(H, [0, 0.18, 0]), 0.1, 0.112, 0.02),
      ellipsoid(add(H, [0, 0.19, 0]), [0.108, 0.08, 0.113]),
    ),
    { m: g, b: 'head', k: 0.012 },
  );
  s.sub(box(add(H, [0, 0.13, 0.12]), [0.075, 0.0165, 0.05], 0.006), { m: hot, k: 0.004 });
  s.sub(box(add(H, [0, 0.06, 0.12]), [0.0135, 0.075, 0.05], 0.004), { m: hot, k: 0.004 });
  [
    [0.05, 0.12],
    [-0.045, 0.09],
    [0.01, 0.0],
  ].forEach(([x, y], i) =>
    s.add(limb(add(H, [x, y, 0.105]), add(H, [x, y - 0.1 - i * 0.03, 0.12]), 0.0175, 0.024), {
      m: i === 1 ? g : hot,
      b: 'head',
      k: 0.008,
    }),
  );
  s.add(limb(add(H, [0, 0.25, -0.02]), add(H, [0, 0.36, -0.08]), 0.028, 0.018), { m: gd, b: 'head', k: 0.012 });
  s.meta.weapon = 'wpn_giltglaive';
  return s;
}
function sunmaggot(): Sculpt {
  const s = new Sculpt('mon_sunmaggot');
  s.cell = 0.027;
  s.tris = 4600;
  const n = 6,
    S = R.worm(s, n, 0.24, 0.24);
  const f = mat('8f6e48', { rough: 0.35, vary: 0.4, wear: 0.15 }),
    glowB = mat('ff9a2c', { rough: 0.5, glow: 0.7, vary: 0.35, wear: 0 });
  S.forEach((p, i) => {
    const r = [0.17, 0.25, 0.285, 0.27, 0.21, 0.13][i];
    const c = add(p, [0, r - 0.24, 0]);
    s.add(ellipsoid(c, [r * 1.05, r, 0.16]), { m: f, b: 'seg' + i, k: 0.045 });
    s.add(torus(add(c, [0, 0, -0.1]), r * 0.9, 0.022, rot(90, 0, 0)), { m: glowB, b: 'seg' + i, k: 0.02 });
    s.both(d => {
      if (i && i < 5)
        s.add(limb(add(c, [d * r * 0.8, -r * 0.55, 0.02]), add(c, [d * r * 1.15, -r * 0.98, 0.05]), 0.036, 0.0185), {
          m: P.burnt,
          b: 'seg' + i,
          k: 0.01,
        });
      if (i && i < 5)
        s.add(limb(add(c, [d * r * 0.4, r * 0.85, 0]), add(c, [d * r * 0.55, r * 1.25, -0.05]), 0.027, 0.0165), {
          m: P.gold,
          b: 'seg' + i,
          k: 0.01,
        });
    });
  });
  const H = add(S[0], [0, -0.06, 0.12]);
  s.add(ellipsoid(H, [0.15, 0.145, 0.13]), { m: P.burnt, b: 'seg0', k: 0.03 });
  s.sub(ellipsoid(add(H, [0, -0.01, 0.13]), [0.085, 0.08, 0.1]), { m: glowB, k: 0.012 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283 + 0.4;
    s.add(
      limb(
        add(H, [Math.cos(a) * 0.1, -0.01 + Math.sin(a) * 0.095, 0.09]),
        add(H, [Math.cos(a) * 0.05, -0.01 + Math.sin(a) * 0.048, 0.15]),
        0.024,
        0.0125,
      ),
      { m: P.bone, b: 'seg0', k: 0.006 },
    );
  }
  s.both(d => {
    for (let i = 0; i < 3; i++)
      s.add(sphere(add(H, [d * (0.075 + i * 0.025), 0.095 - i * 0.035, 0.06 - i * 0.02]), 0.021), {
        m: P.eyeRed,
        b: 'seg0',
        k: 0,
      });
  });
  return s;
}
function halo(): Sculpt {
  // a wheel with eyes, and nothing standing in it
  const s = new Sculpt('mon_halo');
  s.cell = 0.0225;
  s.tris = 5400;
  const C: V3 = [0, 1.25, 0];
  s.bone('root', null, [0, 0, 0])
    .bone('hips', 'root', C)
    .bone('ringA', 'hips', C)
    .bone('ringB', 'hips', C)
    .bone('head', 'hips', C);
  const g = P.gold,
    pl = mat('d8cfb8', { rough: 0.6, vary: 0.2, wear: 0.3 });
  s.add(torus(C, 0.52, 0.036, rot(90, 0, 0)), { m: g, b: 'ringA', k: 0.006 });
  s.add(torus(C, 0.4, 0.028, rot(90, 0, 0)), { m: P.bronze, b: 'ringB', k: 0.006 });
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      c = Math.cos(a),
      q = Math.sin(a);
    const p: V3 = add(C, [c * 0.52, q * 0.52, 0]);
    s.add(ellipsoid(p, [0.05, 0.036, 0.052], rot(0, 0, (a * 180) / Math.PI + 90)), { m: pl, b: 'ringA', k: 0.004 });
    s.paint(sphere(add(p, [0, 0, 0.05]), 0.026), P.teal, 0.005);
    s.paint(sphere(add(p, [0, 0, 0.052]), 0.014), R.INK, 0.004);
    s.paint(sphere(add(p, [0, 0, -0.05]), 0.026), P.teal, 0.005);
    const L = i % 2 ? 0.2 : 0.28;
    s.add(
      ellipsoid(
        add(C, [c * (0.57 + L / 2), q * (0.57 + L / 2), 0]),
        [L / 2, 0.034, 0.0165],
        rot(0, 0, (a * 180) / Math.PI),
      ),
      { m: i % 2 ? pl : g, b: 'ringA', k: 0.008 },
    );
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2;
    s.add(
      limb(
        add(C, [Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0]),
        add(C, [Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0]),
        0.024,
        0.0165,
      ),
      { m: g, b: 'ringB', k: 0.006 },
    );
  }
  s.add(sphere(C, 0.14), { m: P.sun, b: 'head', k: 0 });
  s.add(
    cut(
      sphere(C, 0.165),
      box(add(C, [0, 0, 0.14]), [0.2, 0.046, 0.12], 0.02),
      box(add(C, [0, 0, -0.14]), [0.2, 0.03, 0.1], 0.02),
    ),
    { m: pl, b: 'head', k: 0.004 },
  );
  s.add(sphere(add(C, [0, 0, 0.115]), 0.05), { m: R.INK, b: 'head', k: 0.004 });
  for (let i = 0; i < 5; i++) {
    const x = -0.16 + i * 0.08;
    s.add(
      tube(
        [add(C, [x * 0.5, -0.14, 0]), add(C, [x, -0.4, 0.02]), add(C, [x * 1.15, -0.72 - (i % 2) * 0.12, -0.02])],
        [0.0225, 0.022, 0.0155],
      ),
      { m: pl, b: 'hips', k: 0.004 },
    );
  }
  s.meta.rig = 'halo';
  s.meta.height = 2.0;
  s.meta.hipY = 1.25;
  s.meta.float = true;
  return s;
}

// ------------------------------------------------------------------ friends
function wolf(): Sculpt {
  const s = new Sculpt('mon_wolf');
  s.cell = 0.0195;
  s.tris = 4800;
  const J = R.quadruped(s, { len: 0.7, hipH: 0.64, shH: 0.7, wid: 0.1, neckL: 0.24, neckA: 30, tail: 0.5, tailA: -25 });
  const m = mat('45413c', { rough: 1, vary: 0.5, wear: 0.4 }),
    dk = mat('2a2725', { rough: 1, vary: 0.4, wear: 0.35 }),
    pl = mat('8d8371', { rough: 1, vary: 0.4, wear: 0.3 });
  R.quadBody(
    s,
    J,
    m,
    {
      chest: [0.12, 0.16, 0.19],
      belly: [0.088, 0.1, 0.22],
      hips: [0.1, 0.12, 0.15],
      thigh: 0.078,
      shin: 0.032,
      paw: 0.041,
      arm: 0.057,
      neck: [0.095, 0.07],
    },
    0.06,
  );
  s.paint(ellipsoid(add(J.spine, [0, -0.13, 0.03]), [0.12, 0.07, 0.5]), pl, 0.04);
  s.paint(ellipsoid(add(J.spine, [0, 0.12, 0]), [0.06, 0.05, 0.6]), dk, 0.04);
  wolfHead(s, J, m, 0.92, P.eyeGreen);
  const T: [V3, V3, number, number, string][] = [];
  for (let i = 0; i < 11; i++) {
    const t = i / 10,
      z = lerp(J.neck, J.hips, t);
    T.push([
      add(z, [0, t < 0.35 ? 0.1 : 0.085, 0]),
      [0, 0.32 - t * 0.2, -1],
      0.13 - t * 0.05,
      0.034 - t * 0.008,
      t < 0.4 ? 'chest' : t < 0.75 ? 'spine' : 'hips',
    ]);
  }
  s.both(d => {
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      T.push([
        add(lerp(J.head, J.chest, t), [d * (0.06 + t * 0.03), 0.02 - t * 0.02, -0.02]),
        [d * 0.1, -0.35, -1],
        0.1,
        0.032,
        t < 0.5 ? 'neck' : 'chest',
      ]);
      T.push([
        add(lerp(J.head, J.chest, t), [d * 0.045, -0.07 - t * 0.06, 0.02]),
        [d * 0.15, -0.8, -0.6],
        0.11,
        0.03,
        t < 0.5 ? 'neck' : 'chest',
      ]);
    }
    for (let i = 0; i < 3; i++)
      T.push([add(J.hips, [d * 0.085, 0.02 - i * 0.06, -0.04 - i * 0.02]), [d * 0.25, -0.5, -1], 0.1, 0.03, 'hips']);
    T.push([
      add(J['fore' + (d > 0 ? 'L' : 'R')], [0, 0.03, -0.03]),
      [0, -0.3, -1],
      0.08,
      0.022,
      'fore' + (d > 0 ? 'L' : 'R'),
    ]);
  });
  R.tufts(
    s,
    m,
    T.map(([p, d, l, w, b]) => [p, d, l * 1.45, w * 1.5, b] as [V3, V3, number, number, string]),
  );
  s.add(tube([J.tail1, J.tail2, J.tail3], [0.04, 0.056, 0.02]), {
    m,
    b: (_x, _y, z) => (z > J.tail2[2] ? [['tail1', 1]] : [['tail2', 1]]),
    k: 0.02,
  });
  R.tufts(
    s,
    m,
    [0.25, 0.5, 0.75, 0.95].flatMap((t): [V3, V3, number, number, string][] => {
      const p = t < 0.5 ? lerp(J.tail1, J.tail2, t * 2) : lerp(J.tail2, J.tail3, t * 2 - 1);
      const bn = t < 0.5 ? 'tail1' : 'tail2';
      return [
        [p, [0.3, 0.1, -1], 0.17, 0.042, bn],
        [p, [-0.3, -0.3, -1], 0.18, 0.042, bn],
      ];
    }),
  );
  return s;
}
function briar(): Sculpt {
  const s = new Sculpt('mon_briar');
  s.cell = 0.025;
  s.tris = 4200;
  s.bone('root', null, [0, 0, 0])
    .bone('hips', 'root', [0, 0.1, 0])
    .bone('spine', 'hips', [0, 0.45, 0])
    .bone('chest', 'spine', [0.05, 0.85, 0.05])
    .bone('head', 'chest', [0, 1.2, 0.14]);
  const w = P.root;
  const pts: V3[] = [
    [0, 0, 0],
    [0.05, 0.45, -0.04],
    [-0.02, 0.88, 0.03],
    [0.0, 1.2, 0.16],
    [0, 1.24, 0.38],
  ];
  const bw = (_x: number, y: number, z: number): [string, number][] =>
    z > 0.18
      ? [['head', 1]]
      : y > 0.85
        ? [
            ['chest', 0.7],
            ['head', 0.3],
          ]
        : y > 0.45
          ? [
              ['spine', 0.6],
              ['chest', 0.4],
            ]
          : [
              ['hips', 0.6],
              ['spine', 0.4],
            ];
  s.add(tube(pts, [0.12, 0.085, 0.07, 0.06, 0.04], 6), { m: w, b: bw, k: 0.03 });
  s.add(
    tube(
      [
        [0.1, 0, 0.05],
        [-0.09, 0.4, 0.04],
        [0.08, 0.8, 0.06],
        [-0.04, 1.14, 0.12],
      ],
      [0.06, 0.05, 0.04, 0.026],
      5,
    ),
    { m: P.bark, b: bw, k: 0.012 },
  );
  for (let i = 0; i < 18; i++) {
    const t = i / 18,
      y = 0.12 + t * 1.05,
      a = i * 2.4;
    const p: V3 = [Math.cos(a) * 0.07 + 0.02, y, Math.sin(a) * 0.07 + t * t * 0.1];
    s.add(limb(p, add(p, [Math.cos(a) * 0.12, 0.04, Math.sin(a) * 0.12]), 0.022, 0.0115), {
      m: P.boneOld,
      b: bw,
      k: 0.01,
    });
  }
  s.add(ellipsoid([0, 1.24, 0.34], [0.1, 0.075, 0.13]), { m: P.gore, b: 'head', k: 0.02 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283;
    s.add(
      ellipsoid(
        [Math.cos(a) * 0.12, 1.24 + Math.sin(a) * 0.1, 0.41],
        [0.065, 0.02, 0.05],
        rot(0, 0, (a * 180) / Math.PI),
      ),
      { m: P.red, b: 'head', k: 0.006 },
    );
    s.add(
      limb(
        [Math.cos(a) * 0.07, 1.24 + Math.sin(a) * 0.06, 0.4],
        [Math.cos(a) * 0.035, 1.24 + Math.sin(a) * 0.03, 0.48],
        0.0165,
        0.0085,
      ),
      { m: P.bone, b: 'head', k: 0.003 },
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    s.add(
      tube(
        [
          [Math.cos(a) * 0.08, 0.1, Math.sin(a) * 0.08],
          [Math.cos(a) * 0.24, 0.05, Math.sin(a) * 0.24],
          [Math.cos(a) * 0.42, 0.0, Math.sin(a) * 0.42],
        ],
        [0.05, 0.036, 0.0165],
      ),
      { m: w, b: 'root', k: 0.02 },
    );
  }
  s.meta.rig = 'plant';
  s.meta.height = 1.4;
  s.meta.hipY = 0.4;
  return s;
}
function kin(): Sculpt {
  const s = new Sculpt('mon_kin');
  s.cell = 0.0245;
  s.tris = 4400;
  const J = R.humanoid(s, { h: 2.0, shoulder: 0.26, hip: 0.115, arm: 1.05 });
  const g = mat('8fa6ad', { rough: 0.8, vary: 0.3, wear: 0.4 }),
    f = mat('5f7780', { rough: 1, vary: 0.6, wear: 0.5 });
  R.legs(s, J, g, f, { thigh: 0.1, calf: 0.07 }, 0.5);
  R.torso(s, J, g, { chest: [0.2, 0.18, 0.135], belly: [0.15, 0.14, 0.115], hips: [0.16, 0.1, 0.12] });
  R.arms(s, J, g, f, { upper: 0.078, fore: 0.062, wrist: 0.047, fist: 0.06 }, 0.6);
  s.add(
    R.fur(
      smooth(
        0.06,
        ellipsoid(add(J.neck, [0, -0.06, -0.05]), [0.27, 0.1, 0.16]),
        ellipsoid(add(J.armL, [0, 0.04, 0]), [0.12, 0.09, 0.13]),
        ellipsoid(add(J.armR, [0, 0.04, 0]), [0.12, 0.09, 0.13]),
      ),
      0.045,
      17,
    ),
    { m: f, b: 'chest', k: 0.02 },
  );
  s.add(R.skirt(J, J.hips[1] + 0.09, 0.45, [0.17, 0.135], [0.25, 0.22], { folds: 7, amp: 0.025, rag: 0.25 }), {
    m: f,
    b: R.skirtW(J),
    k: 0.01,
  });
  R.face(s, J, g, { size: 1.04, jaw: 0.08, eye: P.eyeCold });
  const H = J.head;
  s.add(limb(add(H, [0, 0.01, 0.08]), add(H, [0, -0.17, 0.11]), 0.066, 0.02), { m: f, b: 'head', k: 0.02 });
  s.add(
    smooth(
      0.03,
      ellipsoid(add(H, [0, 0.18, -0.01]), [0.115, 0.1, 0.13]),
      limb(add(H, [0, 0.12, -0.08]), add(H, [0, -0.12, -0.13]), 0.08, 0.05),
    ),
    { m: f, b: 'head', k: 0.012 },
  );
  s.both(d => {
    s.add(sphere(add(H, [d * 0.037, 0.138, 0.102]), 0.0165), { m: P.eyeCold, b: 'head', k: 0 });
    s.add(
      R.horn(
        add(H, [d * 0.09, 0.2, 0]),
        [add(H, [d * 0.2, 0.25, 0.03]), add(H, [d * 0.23, 0.38, 0.06])],
        0.034,
        0.0155,
      ),
      { m: P.bone, b: 'head', k: 0.01 },
    );
  });
  s.meta.weapon = 'wpn_axe2';
  s.meta.ghost = 0.5;
  return s;
}
function strawsister(): Sculpt {
  const s = new Sculpt('mon_strawsister');
  s.cell = 0.024;
  s.tris = 3600;
  const J = R.humanoid(s, { h: 1.74, shoulder: 0.2, armA: 82, hip: 0.08 });
  const st = mat('b0914a', { rough: 1, vary: 0.5, wear: 0.35 }),
    dr = mat('5a3e52', { rough: 0.97, vary: 0.35, wear: 0.35 });
  s.add(limb([0, 0, 0], [0, J.neck[1], -0.03], 0.032), { m: P.wood, b: 'root', k: 0.004 });
  s.add(limb([-0.62, J.armL[1] + 0.02, -0.02], [0.62, J.armL[1] + 0.02, -0.02], 0.024), {
    m: P.wood,
    b: 'chest',
    k: 0.004,
  });
  s.add(R.fur(ellipsoid(add(J.chest, [0, 0.0, 0]), [0.16, 0.22, 0.12]), 0.03, 22), { m: st, b: 'chest', k: 0.02 });
  s.add(
    R.skirt(J, J.chest[1] + 0.14, 0.4, [0.13, 0.11], [0.25, 0.24], { folds: 7, amp: 0.028, rag: 0.15, open: 0.03 }),
    { m: dr, b: 'hips', k: 0.012 },
  );
  s.both((d, S) => {
    s.add(R.folds(cone(J['arm' + S], add(J['hand' + S], [0, -0.01, 0]), 0.055, 0.06, 0.01), 7, 0.006), {
      m: dr,
      b: 'arm' + S,
      k: 0.02,
    });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      s.add(
        limb(
          J['hand' + S],
          add(J['hand' + S], [d * 0.15, -0.04 + Math.cos(a) * 0.05, Math.sin(a) * 0.05]),
          0.0155,
          0.011,
        ),
        { m: st, b: 'arm' + S, k: 0.004 },
      );
    }
  });
  const H = J.head;
  s.add(ellipsoid(add(H, [0, 0.12, 0]), [0.1, 0.12, 0.1]), { m: P.linen, b: 'head', k: 0.01 });
  s.both(d => {
    s.paint(limb(add(H, [d * 0.055, 0.155, 0.09]), add(H, [d * 0.022, 0.12, 0.1]), 0.0085), R.INK, 0.004);
    s.paint(limb(add(H, [d * 0.022, 0.155, 0.095]), add(H, [d * 0.055, 0.12, 0.09]), 0.0085), R.INK, 0.004);
  });
  for (let i = 0; i < 5; i++)
    s.paint(
      limb(add(H, [-0.045 + i * 0.022, 0.075, 0.09]), add(H, [-0.045 + i * 0.022, 0.045, 0.09]), 0.007),
      P.red,
      0.004,
    );
  s.add(torus(add(H, [0, 0.0, 0]), 0.075, 0.02), { m: P.red, b: 'head', k: 0.004 });
  s.add(R.hood(J, 1.12, { peak: 0.02, open: 0.09 }), { m: dr, b: 'head', k: 0.004 });
  s.meta.rig = 'post';
  return s;
}
function arclantern(): Sculpt {
  const s = new Sculpt('mon_arclantern');
  s.cell = 0.0185;
  s.tris = 2600;
  s.bone('root', null, [0, 0, 0]).bone('hips', 'root', [0, 0.62, 0]);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    s.add(limb([0, 0.55, 0], [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], 0.024, 0.018), {
      m: P.iron,
      b: 'root',
      k: 0.01,
    });
  }
  const c: V3 = [0, 0.72, 0];
  s.add(ellipsoid(c, [0.085, 0.12, 0.085]), { m: mat('b8d8ff', { glow: 1, vary: 0, wear: 0 }), b: 'hips', k: 0 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047;
    s.add(
      tube(
        [
          [Math.cos(a) * 0.06, 0.57, Math.sin(a) * 0.06],
          [Math.cos(a) * 0.12, 0.72, Math.sin(a) * 0.12],
          [Math.cos(a) * 0.05, 0.89, Math.sin(a) * 0.05],
        ],
        [0.0125, 0.0125, 0.0125],
      ),
      { m: P.bronze, b: 'hips', k: 0.004 },
    );
  }
  s.add(cone([0, 0.54, 0], [0, 0.6, 0], 0.09, 0.08, 0.01), { m: P.bronze, b: 'hips', k: 0.006 });
  s.add(cone([0, 0.88, 0], [0, 0.97, 0], 0.085, 0.03, 0.008), { m: P.bronze, b: 'hips', k: 0.006 });
  s.add(limb([0, 0.95, 0], [0, 1.18, 0], 0.0145), { m: P.iron, b: 'hips', k: 0.004 });
  s.add(sphere([0, 1.2, 0], 0.036), { m: P.bronze, b: 'hips', k: 0.004 });
  s.meta.rig = 'post';
  s.meta.height = 1.2;
  s.meta.hipY = 0.6;
  return s;
}
function funeral(): Sculpt {
  const s = new Sculpt('mon_funeral');
  s.cell = 0.0185;
  s.tris = 2200;
  s.bone('root', null, [0, 0, 0]).bone('hips', 'root', [0, 0.2, 0]);
  s.add(
    extrude(
      [
        [-0.12, -0.3],
        [0.12, -0.3],
        [0.19, 0.12],
        [0.1, 0.34],
        [-0.1, 0.34],
        [-0.19, 0.12],
      ],
      [0, 0.16, 0],
      0.09,
      rot(90, 0, 0),
      0.01,
    ),
    { m: P.wood, b: 'hips', k: 0.004 },
  );
  s.add(
    extrude(
      [
        [-0.13, -0.31],
        [0.13, -0.31],
        [0.2, 0.12],
        [0.11, 0.35],
        [-0.11, 0.35],
        [-0.2, 0.12],
      ],
      [0, 0.265, 0],
      0.02,
      rot(90, 0, 0),
      0.006,
    ),
    { m: P.woodDark, b: 'hips', k: 0.004 },
  );
  [-0.18, 0.12].forEach(z => {
    s.add(box([0, 0.17, z], [0.19, 0.12, 0.02], 0.006), { m: P.iron, b: 'hips', k: 0.004 });
  });
  s.add(
    tube(
      [
        [0, 0.28, -0.05],
        [0.03, 0.38, -0.05],
        [0.0, 0.46, -0.03],
      ],
      [0.0135, 0.0125, 0.0115],
    ),
    { m: P.linen, b: 'hips', k: 0.004 },
  );
  s.add(sphere([0, 0.48, -0.03], 0.032), { m: P.ember, b: 'hips', k: 0 });
  s.meta.rig = 'post';
  s.meta.height = 0.5;
  s.meta.hipY = 0.2;
  return s;
}
function watch(kind: 'bow' | 'pike' | 'candle') {
  return (): Sculpt => {
    const s = new Sculpt('mon_watch' + kind);
    s.cell = 0.0195;
    s.tris = 7500;
    const J = R.humanoid(s, { h: 1.78, shoulder: 0.21, cape: true });
    J.head[1] -= 0.042;
    const c = mat('4b4f3c', { rough: 0.95, vary: 0.3, wear: 0.35 }),
      mail = mat('55575b', { rough: 0.5, metal: 0.8, vary: 0.3, wear: 0.5, tx: 'mail' });
    R.legs(s, J, P.cloth, P.leatherDark, {}, 0.5);
    R.torso(s, J, mail, { chest: [0.17, 0.165, 0.118] });
    s.add(R.skirt(J, J.hips[1] + 0.09, 0.52, [0.152, 0.12], [0.205, 0.18], { folds: 7, amp: 0.016, rag: 0.03 }), {
      m: mail,
      b: R.skirtW(J),
      k: 0.01,
    });
    s.add(
      R.skirt(J, J.neck[1] - 0.02, 0.46, [0.11, 0.1], [0.2, 0.185], {
        folds: 6,
        amp: 0.012,
        rag: 0.05,
        open: 0.08,
        t: 0.013,
      }),
      { m: c, b: (x, y, z) => (y > J.spine[1] ? [['chest', 1]] : R.skirtW(J)(x, y, z)), k: 0.008 },
    );
    s.paint(sphere(add(J.chest, [0, 0.06, 0.15]), 0.06), P.ochre, 0.006);
    s.paint(sphere(add(J.chest, [0, 0.06, 0.15]), 0.035), P.black, 0.006);
    R.belt(s, J, P.leatherDark, P.iron, [0.165, 0.135], 0.08, [[2.4, 1]]);
    R.lamp(s, [0.21, J.hips[1] - 0.05, 0.03], 'hips');
    R.arms(s, J, mail, P.leatherDark, { upper: 0.058, fore: 0.05 }, 0.7);
    const H = J.head,
      hair = mat({ bow: '6b4a2c', pike: '6d6459', candle: '1c1512' }[kind], {
        rough: 0.85,
        vary: 0.35,
        wear: 0.2,
        tx: 'hair',
      });
    A.head(
      s,
      J,
      mat({ bow: '8f664f', pike: '946a52', candle: '4f3324' }[kind], { rough: 0.52, vary: 0.1, wear: 0, tx: 'skin' }),
      {
        bow: { fem: true, brow: hair, iris: '5f7a4e', stern: 0.55 },
        pike: { old: 0.75, brow: hair, iris: '5a6d7c', stern: 0.9 },
        candle: { fem: true, brow: hair, iris: '4a2f1c', stern: 0.3 },
      }[kind],
    );
    const g = (x: number, y: number, z: number): V3 => add(H, [x, y, z]);
    if (kind === 'pike') {
      A.locks(
        s,
        hair,
        [-1, 1].flatMap(d =>
          [0, 1, 2].map(
            i =>
              [
                g(d * 0.004, 0.071 - i * 0.002, 0.1),
                g(d * 0.024, 0.066 - i * 0.004, 0.0985),
                g(d * (0.045 + i * 0.004), 0.036 - i * 0.012, 0.081),
              ] as V3[],
          ),
        ),
        0.0062,
        'head',
      );
      A.locks(
        s,
        hair,
        Array.from({ length: 9 }, (_, i) => {
          const a = (i - 4) * 0.36;
          return [
            g(Math.sin(a) * 0.052, 0.03 + Math.abs(a) * 0.022, 0.03 + Math.cos(a) * 0.052),
            g(Math.sin(a) * 0.05, -0.002 + Math.abs(a) * 0.02, 0.036 + Math.cos(a) * 0.052),
            g(Math.sin(a) * 0.036, -0.03 + Math.abs(a) * 0.016, 0.04 + Math.cos(a) * 0.046),
          ] as V3[];
        }),
        0.0125,
        'head',
      );
    }
    if (kind === 'bow')
      A.locks(
        s,
        hair,
        [-1, 1].flatMap(d =>
          [0, 1, 2, 3].map(
            i =>
              [
                g(d * (0.05 + i * 0.006), 0.185, 0.055 - i * 0.034),
                g(d * 0.082, 0.11, 0.045 - i * 0.036),
                g(d * (0.078 - i * 0.004), 0.03 - i * 0.006, 0.036 - i * 0.034),
              ] as V3[],
          ),
        ),
        0.0145,
        'head',
      );
    if (kind === 'candle') {
      s.add(R.hood(J, 1.05, { peak: 0.03, open: 0.09 }), { m: c, b: 'head', k: 0.004 });
    } else {
      s.add(
        cutS(
          0.006,
          ellipsoid(add(H, [0, 0.17, -0.005]), [0.112, 0.105, 0.125]),
          box(add(H, [0, 0.08, 0]), [0.2, 0.09, 0.2]),
        ),
        { m: P.iron, b: 'head', k: 0.004 },
      );
      s.add(
        cutS(
          0.004,
          ellipsoid(add(H, [0, 0.175, 0.0]), [0.175, 0.02, 0.19]),
          ellipsoid(add(H, [0, 0.15, 0]), [0.105, 0.03, 0.12]),
        ),
        { m: P.iron, b: 'head', k: 0.008 },
      );
    }
    s.add(R.cape(J, { w0: 0.18, w1: 0.3, len: 0.98, rag: 0.08 }), { m: c, b: R.capeW(J), k: 0.008 });
    s.meta.weapon = { bow: 'wpn_bow1', pike: 'wpn_pike', candle: 'wpn_candlestaff' }[kind];
    return s;
  };
}
export const MODELS: Record<string, () => Sculpt> = {
  mon_gravewoken: gravewoken,
  mon_marrowman: marrowman,
  mon_marrowarcher: marrowarcher,
  mon_wickling: wickling,
  mon_chandler: chandler,
  mon_gravehound: gravehound,
  mon_mourner: mourner,
  mon_crow: crow,
  mon_sineater: sineater,
  mon_bramblekin: bramblekin,
  mon_lampmoth: lampmoth,
  mon_hartwight: () => stag('mon_hartwight', true),
  mon_fenwretch: fenwretch,
  mon_flagellant: flagellant,
  mon_cantor: cantor,
  mon_tollman: tollman,
  mon_gargoyle: gargoyle,
  mon_delver: delver,
  mon_cinderdead: cinderdead,
  mon_sunblind: sunblind,
  mon_gilded: gilded,
  mon_sunmaggot: sunmaggot,
  mon_halo: halo,
  mon_wolf: wolf,
  mon_briar: briar,
  mon_hartking: () => stag('mon_hartking', false),
  mon_erne: erne,
  mon_kin: kin,
  mon_strawsister: strawsister,
  mon_arclantern: arclantern,
  mon_funeral: funeral,
  mon_watchbow: watch('bow'),
  mon_watchpike: watch('pike'),
  mon_watchcandle: watch('candle'),
};
(MODELS.mon_hartwight as any).deps = stag.toString();
(MODELS.mon_hartking as any).deps = stag.toString();
for (const k of ['bow', 'pike', 'candle']) (MODELS['mon_watch' + k] as any).deps = k + watch.toString();
(MODELS.mon_crow as any).deps = (MODELS.mon_erne as any).deps = bird.toString();
(MODELS.mon_marrowman as any).deps =
  (MODELS.mon_marrowarcher as any).deps =
  (MODELS.mon_cinderdead as any).deps =
    skeletonBase.toString();
