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
  rough,
  lathe,
  shell,
} from '../sdf.ts';
import * as R from '../rig.ts';
import { P } from '../palette.ts';
const add = v.add,
  lerp = v.lerp;
const shaft = (s: Sculpt, a: V3, b: V3, r: number, m: ReturnType<typeof mat>, bone: any) => {
  s.add(limb(a, b, r * 0.8, r * 0.75), { m, b: bone, k: 0.004 });
  for (const [p, q] of [
    [a, b],
    [b, a],
  ] as [V3, V3][]) {
    const d = v.norm(v.sub(p, q));
    const side = v.norm(v.cross(d, [0.3, 0.1, 1]));
    s.add(sphere(add(p, v.mul(side, r * 0.75)), r * 1.05), { m, b: bone, k: 0.008 });
    s.add(sphere(add(p, v.mul(side, -r * 0.75)), r * 1.05), { m, b: bone, k: 0.008 });
  }
};
const miniSkull = (s: Sculpt, c: V3, q: number, bone: any, m = P.bone, yaw = 0) => {
  const M = rot(0, yaw, 0);
  const g = (x: number, y: number, z: number): V3 => add(c, R.apply3(M, [x * q, y * q, z * q]));
  s.add(
    smooth(
      0.012 * q,
      ellipsoid(g(0, 0.03, 0), [0.075 * q, 0.075 * q, 0.085 * q], M),
      ellipsoid(g(0, -0.035, 0.035), [0.05 * q, 0.045 * q, 0.05 * q], M),
    ),
    { m, b: bone, k: 0.004 },
  );
  for (const d of [1, -1]) s.sub(sphere(g(d * 0.03, 0.018, 0.075), 0.022 * q), { m: R.INK, k: 0.004 });
  s.sub(sphere(g(0, -0.02, 0.085), 0.012 * q), { m: R.INK, k: 0.002 });
};

/** Mother Marrow: abbess of a house where nobody ever left. */
function marrow(): Sculpt {
  const s = new Sculpt('boss_marrow');
  s.cell = 0.0175;
  s.tris = 13500;
  const J = R.humanoid(s, { h: 1.96, shoulder: 0.23, hunch: 0.38, arm: 1.22, cape: true });
  const b = P.boneOld,
    veil = mat('1d1a22', { rough: 0.95, vary: 0.3, wear: 0.35 }),
    coif = mat('b4a88e', { rough: 0.95, vary: 0.3, wear: 0.35 });
  s.both((d, S) => {
    s.add(sphere(J['arm' + S], 0.05), { m: b, b: 'arm' + S, k: 0.012 });
    shaft(s, J['arm' + S], J['fore' + S], 0.034, b, 'arm' + S);
    shaft(s, add(J['fore' + S], [0, 0, 0.018]), add(J['hand' + S], [0, 0, 0.018]), 0.023, b, 'fore' + S);
    shaft(s, add(J['fore' + S], [0, 0, -0.018]), add(J['hand' + S], [0, 0, -0.018]), 0.02, b, 'fore' + S);
    R.claws(s, J, S, b, 0.24, 0.021, P.bone);
    s.add(
      tube(
        [J['clav' + S], add(lerp(J['clav' + S], J['arm' + S], 0.5), [0, 0.03, 0.05]), J['arm' + S]],
        [0.022, 0.022, 0.024],
      ),
      { m: b, b: 'clav' + S, k: 0.01 },
    );
    s.add(
      cutS(
        0.01,
        ellipsoid(add(J['arm' + S], [d * 0.01, 0.055, 0]), [0.115, 0.085, 0.12], rot(0, 0, -d * 18)),
        ellipsoid(add(J['arm' + S], [0, -0.01, 0]), [0.1, 0.07, 0.105], rot(0, 0, -d * 18)),
      ),
      { m: P.bone, b: 'clav' + S, k: 0.006 },
    );
    for (let i = 0; i < 4; i++) {
      const a = add(J['arm' + S], [d * (0.02 + i * 0.022), 0.13 - i * 0.012, 0.05 - i * 0.035]);
      s.add(limb(a, add(a, [d * (0.03 + i * 0.022), 0.17 - i * 0.02, -0.02 - i * 0.012]), 0.021, 0.0105), {
        m: P.bone,
        b: 'clav' + S,
        k: 0.008,
      });
    }
    // the second pair of hands never stops praying
    const e: V3 = add(J.chest, [d * 0.21, -0.1, 0.15]),
      h: V3 = add(J.chest, [d * 0.018, 0.02, 0.3]);
    shaft(s, add(J.chest, [d * 0.13, 0.05, 0.03]), e, 0.022, b, 'chest');
    shaft(s, e, h, 0.017, b, 'chest');
    s.add(ellipsoid(add(h, [0, 0.055, 0.006]), [0.013, 0.05, 0.03]), { m: P.bone, b: 'chest', k: 0.006 });
    for (let i = 0; i < 3; i++)
      s.add(
        limb(
          add(h, [0, 0.08, -0.014 + i * 0.018]),
          add(h, [-d * 0.006, 0.155 - Math.abs(i - 1) * 0.014, -0.014 + i * 0.018]),
          0.0105,
          0.009,
        ),
        { m: P.bone, b: 'chest', k: 0.003 },
      );
  });
  R.ribs(s, J, P.bone, { n: 7, w: 0.2, d: 0.15, r: 0.0195 });
  s.sub(ellipsoid(add(J.chest, [0, 0.07, 0.2]), [0.082, 0.17, 0.1]), { m: P.boneOld, k: 0.01 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1;
    const k = R.candle(
      add(J.chest, [Math.cos(a) * 0.06, -0.06 + (i % 3) * 0.02, 0.03 + Math.sin(a) * 0.05]),
      0.1 + (i % 3) * 0.045,
      0.026,
    );
    s.add(k.wax, { m: P.wax, b: 'chest', k: 0.01 });
    s.add(k.flame, { m: P.flame, b: 'chest', k: 0 });
  }
  s.add(ellipsoid(add(J.chest, [0, -0.085, 0.03]), [0.13, 0.034, 0.1]), { m: P.waxDark, b: 'chest', k: 0.02 });
  for (let i = 0; i < 6; i++) {
    const p = lerp(J.chest, J.hips, i / 5);
    s.add(ellipsoid(add(p, [0, 0, -0.04]), [0.05, 0.03, 0.045]), { m: b, b: 'spine', k: 0.008 });
    s.add(limb(add(p, [0, 0, -0.07]), add(p, [0, 0.01, -0.13]), 0.02, 0.012), { m: b, b: 'spine', k: 0.008 });
  }
  // a skirt of femurs over black cloth
  s.add(R.skirt(J, J.hips[1] + 0.09, 0.03, [0.15, 0.13], [0.4, 0.4], { folds: 9, amp: 0.03, rag: 0.1 }), {
    m: veil,
    b: R.skirtW(J, 0.5),
    k: 0.01,
  });
  const sw = R.skirtW(J, 0.5);
  [
    [J.hips[1] + 0.05, 15, 0.175, 0.31],
    [J.hips[1] - 0.22, 19, 0.255, 0.3],
    [J.hips[1] - 0.49, 23, 0.325, 0.27],
  ].forEach(([y, n, r, L], t) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + t * 0.4;
      const r2 = r + 0.085;
      const p: V3 = [Math.cos(a) * r, y, Math.sin(a) * r * 0.97],
        q: V3 = [Math.cos(a) * r2, y - L * (0.9 + 0.2 * R.apply3(rot(0, i * 77, 0), [1, 0, 0])[0]), Math.sin(a) * r2];
      shaft(s, p, q, 0.0205, i % 4 ? P.boneOld : P.bone, sw);
    }
  });
  for (let i = 0; i < 7; i++) {
    const a = 0.26 + (i / 7) * 6.283;
    miniSkull(
      s,
      [Math.cos(a) * 0.2, J.hips[1] + 0.075, Math.sin(a) * 0.18],
      0.92,
      'hips',
      P.bone,
      90 - (a * 180) / Math.PI,
    );
  }
  // head: coif, veil, crown of candles
  const H = J.head;
  R.skull(s, J, P.bone, { size: 1.22, eye: P.flame, jawOpen: 0.045 });
  s.add(
    cutS(
      0.012,
      ellipsoid(add(H, [0, 0.12, -0.012]), [0.142, 0.178, 0.152]),
      ellipsoid(add(H, [0, 0.1, 0.13]), [0.094, 0.14, 0.13]),
      ellipsoid(add(H, [0, 0.11, 0.0]), [0.122, 0.155, 0.13]),
    ),
    { m: coif, b: 'head', k: 0.004 },
  );
  s.add(
    R.folds(
      cutS(
        0.012,
        smooth(
          0.05,
          ellipsoid(add(H, [0, 0.17, -0.035]), [0.165, 0.168, 0.168]),
          box(add(H, [0, 0.31, -0.01]), [0.1, 0.05, 0.075], 0.05),
        ),
        ellipsoid(add(H, [0, 0.09, 0.14]), [0.125, 0.185, 0.17]),
      ),
      17,
      0.006,
    ),
    { m: veil, b: 'head', k: 0.004 },
  );
  s.add(
    R.skirt(J, H[1] + 0.03, J.chest[1] + 0.02, [0.13, 0.13], [0.3, 0.24], {
      folds: 13,
      amp: 0.022,
      rag: 0.16,
      z: J.neck[2] - 0.075,
      open: 0.13,
    }),
    { m: veil, b: 'chest', k: 0.01 },
  );
  s.add(
    R.skirt(J, H[1] - 0.0, J.chest[1] + 0.13, [0.1, 0.1], [0.2, 0.16], {
      folds: 9,
      amp: 0.012,
      rag: 0.05,
      z: J.neck[2] - 0.01,
      t: 0.013,
    }),
    { m: coif, b: 'chest', k: 0.01 },
  );
  for (let i = 0; i < 7; i++) {
    const a = -0.2 + (i / 6) * (Math.PI + 0.4);
    const p = add(H, [Math.cos(a) * 0.125, 0.28 - Math.abs(Math.cos(a)) * 0.045, -0.02 + Math.sin(a) * -0.02]);
    const k = R.candle(p, 0.13 + Math.sin(a) * 0.12, 0.022);
    s.add(k.wax, { m: P.wax, b: 'head', k: 0.008 });
    s.add(k.flame, { m: P.flame, b: 'head', k: 0 });
  }
  s.add(torus(add(H, [0, 0.27, -0.015]), 0.13, 0.019), { m: P.bronze, b: 'head', k: 0.006 });
  s.add(R.cape(J, { w0: 0.24, w1: 0.56, len: 1.5, rag: 0.26, folds: 17, amp: 0.035 }), {
    m: veil,
    b: R.capeW(J),
    k: 0.008,
  });
  s.meta.weapon = 'wpn_bonescythe';
  s.meta.boss = true;
  return s;
}

/** Cantor Hollin: drowned mid-verse, and still holding the note. */
function cantor(): Sculpt {
  const s = new Sculpt('boss_cantor');
  s.cell = 0.0195;
  s.tris = 13500;
  const J = R.humanoid(s, { h: 1.92, shoulder: 0.33, hunch: 0.28, arm: 1.18, cape: true });
  const f = mat('7f948c', { rough: 0.3, vary: 0.4, wear: 0.15 }),
    fd = mat('51696a', { rough: 0.3, vary: 0.45, wear: 0.15 }),
    cope = mat('5c1f33', { rough: 0.85, vary: 0.4, wear: 0.4 }),
    alb = mat('9b9a84', { rough: 0.85, vary: 0.45, wear: 0.3 }),
    weed = mat('33431f', { rough: 0.5, vary: 0.5, wear: 0.3 });
  const B = add(J.spine, [0, 0.03, 0.1]);
  s.add(ellipsoid(B, [0.36, 0.33, 0.32]), { m: f, b: 'spine', k: 0.08 });
  s.add(ellipsoid(add(J.chest, [0, 0.13, 0.01]), [0.32, 0.22, 0.22]), { m: f, b: 'chest', k: 0.1 });
  s.add(ellipsoid(add(J.neck, [0, 0.02, 0.03]), [0.17, 0.12, 0.16]), { m: f, b: 'neck', k: 0.06 });
  R.arms(s, J, alb, f, { upper: 0.11, fore: 0.085, wrist: 0.066, fist: 0.075 }, 0.35);
  s.both((d, S) => {
    R.claws(s, J, S, f, 0.19, 0.024, fd);
    s.add(
      cut(
        cone(
          add(lerp(J['arm' + S], J['fore' + S], 0.7), [0, 0, 0]),
          lerp(J['fore' + S], J['hand' + S], 0.85),
          0.1,
          0.17,
          0.02,
        ),
        cone(lerp(J['fore' + S], J['hand' + S], 0.25), lerp(J['fore' + S], J['hand' + S], 1.2), 0.05, 0.19),
      ),
      { m: cope, b: 'fore' + S, k: 0.012 },
    );
    for (let i = 0; i < 3; i++) {
      const a = add(lerp(J['fore' + S], J['hand' + S], 0.45 + i * 0.15), [0, -0.08, 0.02 * i]);
      s.add(
        tube([a, add(a, [d * 0.02, -0.14, 0.01]), add(a, [d * 0.0, -0.27 - i * 0.05, -0.02])], [0.024, 0.02, 0.0125]),
        { m: weed, b: 'fore' + S, k: 0.01 },
      );
    }
  });
  // vestments hanging into nothing
  s.add(R.skirt(J, J.hips[1] + 0.24, 0.05, [0.34, 0.31], [0.2, 0.19], { folds: 9, amp: 0.045, rag: 0.55, t: 0.02 }), {
    m: alb,
    b: R.skirtW(J, 0.4),
    k: 0.02,
  });
  s.add(
    R.skirt(J, J.chest[1] + 0.05, J.hips[1] - 0.33, [0.36, 0.33], [0.4, 0.37], {
      folds: 7,
      amp: 0.035,
      rag: 0.24,
      t: 0.02,
      z: 0.03,
      open: 0.3,
    }),
    {
      m: cope,
      b: (_x, y) =>
        y > J.spine[1]
          ? [
              ['spine', 0.7],
              ['chest', 0.3],
            ]
          : [['hips', 1]],
      k: 0.012,
    },
  );
  s.both(d => {
    s.add(
      tube(
        [
          add(J.neck, [d * 0.13, 0.03, 0.09]),
          add(J.chest, [d * 0.13, 0.08, 0.25]),
          add(B, [d * 0.13, -0.08, 0.32]),
          add(J.hips, [d * 0.14, -0.3, 0.32]),
        ],
        [0.032, 0.036, 0.036, 0.04],
      ),
      { m: P.gold, b: (_x, y) => (y > J.chest[1] ? [['chest', 1]] : [['spine', 1]]), k: 0.006 },
    );
  });
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.2;
    const p: V3 = [Math.cos(a) * 0.2, 0.42 + (i % 3) * 0.06, Math.sin(a) * 0.19];
    s.add(
      tube(
        [
          p,
          add(p, [Math.cos(a) * 0.05, -0.2, Math.sin(a) * 0.05]),
          add(p, [Math.cos(a + 0.6) * 0.06, -0.45 - (i % 4) * 0.05, Math.sin(a + 0.6) * 0.06]),
        ],
        [0.032, 0.026, 0.0125],
      ),
      { m: i % 2 ? weed : fd, b: R.skirtW(J, 0.4), k: 0.01 },
    );
  }
  // mouths, all of them in tune
  const mouth = (c: V3, q: number, yaw: number, b: any) => {
    const M = rot(0, yaw, 0);
    const g = (x: number, y: number, z: number): V3 => add(c, R.apply3(M, [x * q, y * q, z * q]));
    s.add(torus(g(0, 0, 0), 0.066 * q, 0.026 * q, rot(90, yaw, 0)), { m: P.gore, b, k: 0.018 });
    s.sub(ellipsoid(g(0, 0, 0.0), [0.05 * q, 0.062 * q, 0.09 * q], M), { m: R.INK, k: 0.01 });
    for (let i = -1; i <= 1; i++) {
      s.add(limb(g(i * 0.024, 0.056, 0.004), g(i * 0.022, 0.03, 0.006), 0.0135 * q), { m: P.boneOld, b, k: 0.004 });
      s.add(limb(g(i * 0.024, -0.056, 0.004), g(i * 0.022, -0.034, 0.006), 0.0125 * q), { m: P.boneOld, b, k: 0.004 });
    }
  };
  mouth(add(B, [0.0, 0.05, 0.315]), 1.35, 0, 'spine');
  mouth(add(B, [0.185, 0.17, 0.24]), 0.85, 34, 'spine');
  mouth(add(B, [-0.2, 0.13, 0.235]), 1.0, -38, 'spine');
  mouth(add(B, [0.21, -0.07, 0.235]), 0.9, 40, 'spine');
  mouth(add(B, [-0.17, -0.1, 0.265]), 0.8, -30, 'spine');
  mouth(add(J.neck, [0.07, -0.01, 0.17]), 0.62, 18, 'neck');
  // organ pipes out of the back
  for (let i = 0; i < 11; i++) {
    const t = (i - 5) / 5;
    const L = 0.92 - Math.abs(t) * 0.42 + (i % 2) * 0.06,
      r = 0.052 - Math.abs(t) * 0.017;
    const a = add(J.chest, [t * 0.3, 0.1 - Math.abs(t) * 0.05, -0.19 + Math.abs(t) * 0.05]),
      q = add(a, [t * 0.24, L, -0.2]);
    s.add(limb(a, q, r * 0.8, r * 1.08), { m: i % 3 ? P.bronze : P.verdigris, b: 'chest', k: 0.008 });
    s.sub(limb(lerp(a, q, 0.985), add(q, v.mul(v.sub(q, a), 0.2)), r * 0.62, r * 0.7), { m: R.INK, k: 0.003 });
    const m0 = lerp(a, q, 0.42);
    s.sub(box(add(m0, [0, 0, r]), [r * 0.62, r * 0.45, r * 0.6], 0.006), { m: R.INK, k: 0.003 });
    s.add(torus(q, r, 0.0135, rot(12, 0, -t * 14)), { m: P.gold, b: 'chest', k: 0.004 });
  }
  s.add(limb(add(J.chest, [-0.33, 0.27, -0.24]), add(J.chest, [0.33, 0.27, -0.24]), 0.035), {
    m: P.woodDark,
    b: 'chest',
    k: 0.008,
  });
  const H = add(J.head, [0, 0.02, 0.03]);
  s.add(ellipsoid(add(H, [0, 0.1, 0.0]), [0.118, 0.135, 0.125]), { m: f, b: 'head', k: 0.03 });
  s.add(ellipsoid(add(H, [0, 0.02, 0.05]), [0.115, 0.07, 0.09]), { m: f, b: 'head', k: 0.03 });
  s.sub(ellipsoid(add(H, [0, 0.03, 0.135]), [0.05, 0.062, 0.09]), { m: R.INK, k: 0.012 });
  for (let i = -2; i <= 2; i++)
    s.add(limb(add(H, [i * 0.02, 0.085, 0.13]), add(H, [i * 0.019, 0.065, 0.13]), 0.0115), {
      m: P.boneOld,
      b: 'head',
      k: 0.003,
    });
  s.both(d => {
    s.sub(sphere(add(H, [d * 0.045, 0.135, 0.12]), 0.026), { m: R.INK, k: 0.01 });
    s.add(sphere(add(H, [d * 0.045, 0.133, 0.106]), 0.018), { m: P.eyeCold, b: 'head', k: 0 });
  });
  for (let i = 0; i < 7; i++) {
    const t = (i - 3) / 3;
    const L = 0.34 - Math.abs(t) * 0.16;
    const a = add(H, [t * 0.115, 0.19 - Math.abs(t) * 0.02, -0.01]);
    s.add(limb(a, add(a, [t * 0.035, L, -0.03]), 0.026, 0.033), { m: P.gold, b: 'head', k: 0.006 });
    s.sub(limb(add(a, [t * 0.034, L, -0.03]), add(a, [t * 0.04, L * 1.3, -0.035]), 0.019, 0.02), {
      m: R.INK,
      k: 0.003,
    });
  }
  s.add(torus(add(H, [0, 0.195, -0.005]), 0.128, 0.022), { m: P.gold, b: 'head', k: 0.006 });
  [
    [0.1, 0.12],
    [-0.11, 0.1],
    [0.03, 0.15],
  ].forEach(([x, z], i) => {
    const a = add(H, [x, 0.18, z * 0.6]);
    s.add(tube([a, add(a, [x * 0.3, -0.12, 0.05]), add(a, [x * 0.3, -0.28 - i * 0.05, 0.06])], [0.02, 0.018, 0.0125]), {
      m: weed,
      b: 'head',
      k: 0.006,
    });
  });
  s.add(R.cape(J, { w0: 0.3, w1: 0.42, len: 1.3, rag: 0.4, folds: 13, amp: 0.04, back: 0.1 }), {
    m: cope,
    b: R.capeW(J),
    k: 0.01,
  });
  s.meta.boss = true;
  s.meta.float = true;
  s.meta.weapon = 'wpn_crozier';
  return s;
}

/** Sir Aurel: asked for a sip of the sun. */
function aurel(): Sculpt {
  const s = new Sculpt('boss_aurel');
  s.cell = 0.0175;
  s.tris = 13500;
  const J = R.humanoid(s, { h: 1.95, shoulder: 0.255, hip: 0.11, hunch: 0.05, cape: true });
  const g = mat('c79a3e', { rough: 0.26, metal: 0.96, vary: 0.2, wear: 0.6 }),
    gd = mat('7e5a24', { rough: 0.38, metal: 0.92, vary: 0.35, wear: 0.65 }),
    hot = mat('ffc23a', { rough: 0.6, glow: 1, vary: 0.2, wear: 0 }),
    crust = mat('5a3512', { rough: 0.6, metal: 0.5, vary: 0.5, wear: 0.5 });
  R.legs(s, J, gd, g, { thigh: 0.098, calf: 0.075, ankle: 0.056, foot: 0.06 }, 0.6);
  s.both((d, S) => {
    s.add(ellipsoid(add(J['shin' + S], [0, 0.02, 0.052]), [0.066, 0.078, 0.046]), { m: g, b: 'shin' + S, k: 0.005 });
    s.add(limb(add(J['shin' + S], [0, 0.05, 0.08]), add(J['shin' + S], [0, 0.15, 0.1]), 0.02, 0.009), {
      m: g,
      b: 'shin' + S,
      k: 0.004,
    });
    s.add(cone(lerp(J['shin' + S], J['foot' + S], 0.2), lerp(J['shin' + S], J['foot' + S], 0.95), 0.084, 0.062, 0.01), {
      m: g,
      b: 'shin' + S,
      k: 0.006,
    });
    s.add(limb(J['foot' + S], add(J['toe' + S], [0, 0.0, 0.075]), 0.056, 0.026), { m: g, b: 'foot' + S, k: 0.01 });
    for (let i = 0; i < 3; i++) {
      const c = add(J.hips, [d * (0.13 + i * 0.004), 0.02 - i * 0.075, 0.03]);
      s.add(
        cutS(
          0.006,
          ellipsoid(c, [0.085, 0.07, 0.12], rot(0, 0, d * 18)),
          ellipsoid(add(c, [-d * 0.03, -0.035, 0]), [0.085, 0.06, 0.125], rot(0, 0, d * 18)),
        ),
        { m: i & 1 ? gd : g, b: ['hips', 'hips', 'thigh' + S][i], k: 0.004 },
      );
    }
  });
  R.torso(s, J, gd, { chest: [0.17, 0.17, 0.12], belly: [0.128, 0.13, 0.1], hips: [0.15, 0.1, 0.115] });
  s.add(
    smooth(
      0.02,
      ellipsoid(add(J.chest, [0, 0.1, 0.02]), [0.198, 0.172, 0.145]),
      ellipsoid(add(J.chest, [0, -0.03, 0.015]), [0.155, 0.1, 0.13]),
    ),
    { m: g, b: 'chest', k: 0.01 },
  );
  s.both(d => {
    for (let i = 0; i < 3; i++)
      s.add(
        tube(
          [
            add(J.chest, [d * 0.02, -0.02 + i * 0.05, 0.158]),
            add(J.chest, [d * 0.09, 0.05 + i * 0.05, 0.138]),
            add(J.chest, [d * 0.155, 0.09 + i * 0.04, 0.075]),
          ],
          [0.0115, 0.0115, 0.0105],
        ),
        { m: gd, b: 'chest', k: 0.004 },
      );
  });
  s.sub(ellipsoid(add(J.chest, [0, 0.045, 0.165]), [0.034, 0.062, 0.05]), { m: hot, k: 0.008 });
  s.add(sphere(add(J.chest, [0, 0.045, 0.12]), 0.045), { m: hot, b: 'chest', k: 0 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 1.57;
    s.sub(
      tube(
        [
          add(J.chest, [Math.cos(a) * 0.04, 0.045 + Math.sin(a) * 0.06, 0.163]),
          add(J.chest, [Math.cos(a + 0.3) * 0.085, 0.045 + Math.sin(a + 0.3) * 0.105, 0.147]),
          add(J.chest, [Math.cos(a) * 0.13, 0.045 + Math.sin(a) * 0.14, 0.12]),
        ],
        [0.0115, 0.0105, 0.0085],
      ),
      { m: hot, k: 0.004 },
    );
  }
  R.arms(s, J, gd, g, { upper: 0.07, fore: 0.06, wrist: 0.046, fist: 0.06 }, 0.85);
  s.both((d, S) => {
    const a = J['arm' + S];
    for (let i = 0; i < 4; i++)
      s.add(
        cutS(
          0.006,
          ellipsoid(
            add(a, [d * (0.016 + i * 0.016), 0.07 - i * 0.036, 0]),
            [0.128 - i * 0.012, 0.085, 0.135 - i * 0.012],
            rot(0, 0, -d * (14 + i * 7)),
          ),
          ellipsoid(
            add(a, [d * (0.0 + i * 0.016), 0.02 - i * 0.036, 0]),
            [0.122 - i * 0.012, 0.078, 0.128 - i * 0.012],
            rot(0, 0, -d * (14 + i * 7)),
          ),
        ),
        { m: i & 1 ? gd : g, b: i < 2 ? 'clav' + S : 'arm' + S, k: 0.004 },
      );
    s.add(limb(add(a, [d * 0.03, 0.14, 0]), add(a, [d * 0.02, 0.23, -0.03]), 0.024, 0.0095), {
      m: g,
      b: 'clav' + S,
      k: 0.01,
    });
    s.add(ellipsoid(J['fore' + S], [0.07, 0.066, 0.075]), { m: g, b: 'fore' + S, k: 0.005 });
    s.add(limb(J['fore' + S], add(J['fore' + S], [d * 0.05, 0.02, -0.11]), 0.03, 0.009), {
      m: g,
      b: 'fore' + S,
      k: 0.008,
    });
    for (let i = 0; i < 4; i++) {
      const p = add(lerp(J['fore' + S], J['hand' + S], 0.2 + i * 0.2), [0, -0.045, 0.01]);
      s.add(limb(p, add(p, [0, -0.07 - (i % 2) * 0.05, 0]), 0.0165, 0.021), {
        m: i % 2 ? hot : g,
        b: 'fore' + S,
        k: 0.01,
      });
    }
  });
  for (let i = 0; i < 13; i++) {
    const a = i * 0.483;
    const p: V3 = [Math.cos(a) * 0.165, J.hips[1] + 0.03, Math.sin(a) * 0.135];
    s.add(limb(p, add(p, [Math.cos(a) * 0.03, -0.14 - ((i * 3) % 5) * 0.045, Math.sin(a) * 0.03]), 0.022, 0.03), {
      m: i % 3 === 1 ? hot : i % 3 ? gd : g,
      b: R.skirtW(J, 0.6),
      k: 0.012,
    });
  }
  // helm: narrow, tear-tracked, crowned with what is left of a halo
  const H = J.head;
  s.add(limb(J.neck, add(H, [0, 0.03, 0]), 0.066, 0.06), { m: gd, b: 'neck', k: 0.02 });
  s.add(torus(add(J.neck, [0, -0.005, 0]), 0.085, 0.03, rot(10, 0, 0)), { m: g, b: 'chest', k: 0.01 });
  s.add(
    smooth(
      0.03,
      ellipsoid(add(H, [0, 0.155, -0.005]), [0.1, 0.12, 0.118]),
      cone(add(H, [0, 0.12, 0.02]), add(H, [0, -0.015, 0.055]), 0.086, 0.036, 0.015),
    ),
    { m: g, b: 'head', k: 0.012 },
  );
  s.add(limb(add(H, [0, 0.265, 0.02]), add(H, [0, 0.01, 0.115]), 0.0145, 0.0125), { m: g, b: 'head', k: 0.012 });
  s.both(d => {
    s.sub(box(add(H, [d * 0.045, 0.13, 0.108]), [0.034, 0.0095, 0.05], 0.004, rot(0, 0, d * 14)), { m: hot, k: 0.004 });
    s.add(sphere(add(H, [d * 0.04, 0.128, 0.085]), 0.02), { m: hot, b: 'head', k: 0 });
    s.add(
      tube(
        [
          add(H, [d * 0.045, 0.118, 0.112]),
          add(H, [d * 0.047, 0.055, 0.104]),
          add(H, [d * 0.038, -0.02, 0.1]),
          add(H, [d * 0.036, -0.085 - (d > 0 ? 0.045 : 0), 0.112]),
        ],
        [0.0105, 0.0115, 0.0125, 0.0185],
      ),
      { m: hot, b: 'head', k: 0.004 },
    );
  });
  const C = add(H, [0, 0.31, -0.03]);
  s.add(torus(C, 0.165, 0.017, rot(14, 0, 4)), { m: hot, b: 'head', k: 0 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283 + 0.17;
    const p = add(C, R.apply3(rot(14, 0, 4), [Math.cos(a) * 0.165, 0, Math.sin(a) * 0.165]));
    s.add(limb(p, add(p, [Math.cos(a) * 0.05, 0.1 + (i % 2) * 0.075, Math.sin(a) * 0.05]), 0.02, 0.009), {
      m: i % 3 ? g : hot,
      b: 'head',
      k: 0.008,
    });
    if (i % 2) s.add(limb(p, add(p, [0, -0.09 - (i % 4) * 0.02, 0]), 0.013, 0.018), { m: hot, b: 'head', k: 0.006 });
  }
  s.add(R.cape(J, { w0: 0.23, w1: 0.46, len: 1.32, rag: 0.16, folds: 15, amp: 0.036, back: 0.24 }), {
    m: gd,
    b: R.capeW(J),
    k: 0.006,
  });
  for (let i = 0; i < 7; i++) {
    const x = -0.36 + i * 0.12;
    s.paint(
      limb(add(J.cape2, [x * 0.7, 0.1 - (i % 3) * 0.12, -0.06]), add(J.cape3, [x, -0.3, -0.12]), 0.026),
      i % 2 ? g : crust,
      0.03,
    );
  }
  s.add(R.fur(ellipsoid(add(J.neck, [0, -0.045, -0.06]), [0.2, 0.05, 0.1]), 0.02, 20), {
    m: crust,
    b: 'chest',
    k: 0.012,
  });
  s.meta.weapon = 'wpn_sunblade';
  s.meta.boss = true;
  return s;
}

/** The Sexton: he only ever did what gravediggers do. */
function sexton(): Sculpt {
  const s = new Sculpt('boss_sexton');
  s.cell = 0.0185;
  s.tris = 13500;
  const J = R.humanoid(s, { h: 1.96, shoulder: 0.31, hip: 0.125, hunch: 0.42, arm: 1.16, cape: true });
  const coat = mat('2f2a26', { rough: 0.85, vary: 0.35, wear: 0.45 }),
    coat2 = mat('42382e', { rough: 0.9, vary: 0.4, wear: 0.4 }),
    sk = mat('8d7462', { rough: 0.7, vary: 0.35, wear: 0.2 }),
    clay = mat('5b4028', { rough: 1, vary: 0.5, wear: 0.2 }),
    beard = mat('77706a', { rough: 1, vary: 0.4, wear: 0.4 });
  R.legs(s, J, P.cloth, P.leatherDark, { thigh: 0.115, calf: 0.09, ankle: 0.075, foot: 0.078 }, 0.62);
  s.both((_d, S) => s.paint(ellipsoid(add(J['foot' + S], [0, -0.02, 0.05]), [0.14, 0.13, 0.2]), clay, 0.05));
  R.torso(s, J, coat, { chest: [0.255, 0.21, 0.17], belly: [0.21, 0.18, 0.165], hips: [0.2, 0.13, 0.15] }, 0.09);
  s.add(
    R.skirt(J, J.hips[1] + 0.16, 0.16, [0.22, 0.185], [0.37, 0.35], {
      folds: 7,
      amp: 0.03,
      rag: 0.14,
      t: 0.02,
      open: 0.17,
    }),
    { m: coat, b: R.skirtW(J, 0.75), k: 0.015 },
  );
  s.paint(ellipsoid([0, 0.14, 0], [0.6, 0.16, 0.6]), clay, 0.09);
  s.add(box([0, J.hips[1] - 0.16, 0.2], [0.15, 0.25, 0.016], 0.02, rot(-7, 0, 0)), {
    m: P.leather,
    b: R.skirtW(J, 0.75),
    k: 0.01,
  });
  R.belt(s, J, P.leatherDark, P.iron, [0.225, 0.19], 0.12, [
    [0.8, 1.4],
    [2.5, 1.3],
  ]);
  R.arms(s, J, coat, sk, { upper: 0.096, fore: 0.088, wrist: 0.066, fist: 0.088 }, 0.3);
  s.both((d, S) => {
    s.add(torus(lerp(J['fore' + S], J['hand' + S], 0.72), 0.082, 0.02, rot(0, 0, d * 38)), {
      m: coat2,
      b: 'fore' + S,
      k: 0.006,
    });
    s.add(
      R.folds(
        cutS(
          0.012,
          ellipsoid(add(J['arm' + S], [d * 0.0, 0.02, 0]), [0.17, 0.15, 0.17]),
          ellipsoid(add(J['arm' + S], [d * 0.03, -0.12, 0]), [0.2, 0.12, 0.2]),
        ),
        9,
        0.008,
      ),
      { m: coat2, b: 'clav' + S, k: 0.012 },
    );
    s.paint(ellipsoid(J['fist' + S], [0.1, 0.1, 0.1]), clay, 0.05);
  });
  s.add(
    R.skirt(J, J.neck[1] + 0.04, J.chest[1] + 0.0, [0.14, 0.13], [0.33, 0.25], {
      folds: 9,
      amp: 0.018,
      rag: 0.05,
      z: J.neck[2] - 0.05,
      t: 0.02,
    }),
    { m: coat2, b: 'chest', k: 0.015 },
  );
  const H = J.head;
  s.add(ellipsoid(add(H, [0, 0.1, 0.0]), [0.1, 0.12, 0.112]), { m: sk, b: 'head', k: 0.03 });
  s.add(limb(add(H, [0, 0.115, 0.1]), add(H, [0, 0.07, 0.14]), 0.021, 0.03), { m: sk, b: 'head', k: 0.015 });
  s.both(d => {
    s.sub(sphere(add(H, [d * 0.042, 0.115, 0.108]), 0.022), { m: R.INK, k: 0.012 });
    s.add(sphere(add(H, [d * 0.041, 0.113, 0.094]), 0.0145), { m: P.ember, b: 'head', k: 0 });
  });
  R.tufts(
    s,
    beard,
    [-3, -2, -1, 0, 1, 2, 3].flatMap((i): [V3, V3, number, number, string][] => [
      [
        add(H, [i * 0.028, 0.03, 0.09 - Math.abs(i) * 0.014]),
        [i * 0.09, -1, 0.35],
        0.2 - Math.abs(i) * 0.022,
        0.032,
        'head',
      ],
      [
        add(H, [i * 0.024, 0.0, 0.07 - Math.abs(i) * 0.01]),
        [i * 0.06, -1, 0.15],
        0.24 - Math.abs(i) * 0.03,
        0.03,
        'head',
      ],
    ]),
  );
  s.add(ellipsoid(add(H, [0, 0.05, 0.085]), [0.075, 0.026, 0.05]), { m: beard, b: 'head', k: 0.012 });
  // the hat
  const hat = rot(-7, 0, 5);
  s.add(
    smooth(
      0.03,
      ellipsoid(add(H, [0, 0.17, 0.0]), [0.33, 0.021, 0.33], hat),
      cone(add(H, [0, 0.17, 0]), add(H, [0.018, 0.36, -0.035]), 0.135, 0.1, 0.04),
    ),
    { m: P.leatherBlack, b: 'head', k: 0.008 },
  );
  s.sub(ellipsoid(add(H, [0.02, 0.41, -0.03]), [0.06, 0.05, 0.09]), { m: P.leatherBlack, k: 0.03 });
  s.add(torus(add(H, [0.004, 0.2, -0.004]), 0.134, 0.017, hat), { m: P.rust, b: 'head', k: 0.004 });
  [
    [0.24, 0.1],
    [-0.2, 0.18],
    [-0.26, -0.02],
    [0.1, 0.27],
  ].forEach(([x, z], i) => {
    const k = R.candle(add(H, [x, 0.178 - x * 0.05, z]), 0.06 + (i % 2) * 0.035, 0.026);
    s.add(k.wax, { m: P.wax, b: 'head', k: 0.012 });
    s.add(k.flame, { m: P.flame, b: 'head', k: 0 });
  });
  // the bell he took down so that nobody could ring for help
  const B = add(J.chest, [0, -0.03, -0.32]);
  const M = rot(-20, 0, 9);
  s.add(
    cut(
      lathe(
        [
          [0, 0.36],
          [0.07, 0.35],
          [0.12, 0.29],
          [0.145, 0.16],
          [0.18, 0.04],
          [0.235, -0.05],
          [0.24, -0.08],
          [0, -0.08],
        ],
        B,
        M,
      ),
      lathe(
        [
          [0, 0.28],
          [0.08, 0.26],
          [0.115, 0.14],
          [0.15, 0.02],
          [0.205, -0.1],
          [0, -0.1],
        ],
        B,
        M,
      ),
    ),
    { m: P.bronze, b: 'chest', k: 0.006 },
  );
  [0.0, 0.05, 0.25].forEach((y, i) =>
    s.add(torus(add(B, R.apply3(M, [0, y, 0])), [0.2, 0.178, 0.132][i], 0.0145, M), {
      m: P.gold,
      b: 'chest',
      k: 0.005,
    }),
  );
  s.paint(rough(ellipsoid(add(B, [-0.08, 0.1, -0.1]), [0.12, 0.17, 0.1]), 0.1, 9), P.verdigris, 0.02);
  s.both(d =>
    s.add(
      R.strap(
        [
          add(B, [d * 0.13, 0.3, 0.05]),
          add(J.neck, [d * 0.16, 0.0, 0.02]),
          add(J.chest, [d * 0.15, 0.06, 0.2]),
          add(J.spine, [d * 0.2, 0.05, 0.12]),
          add(B, [d * 0.17, -0.02, 0.06]),
        ],
        0.023,
      ),
      { m: P.linen, b: 'chest', k: 0.004 },
    ),
  );
  s.add(limb(add(B, R.apply3(M, [0, 0.05, 0])), add(B, R.apply3(M, [0.03, -0.13, 0])), 0.018, 0.045), {
    m: P.iron,
    b: 'chest',
    k: 0.002,
  });
  R.lamp(s, [0.29, J.hips[1] + 0.0, 0.08], 'hips', 1.3);
  s.meta.weapon = 'wpn_greatspade';
  s.meta.boss = true;
  return s;
}

/** The Buried Sun: a medieval sun with its eyes shut, wound in its own shroud, whose rays are arms. */
function sun(): Sculpt {
  const s = new Sculpt('boss_sun');
  s.cell = 0.0315;
  s.tris = 19000;
  const C: V3 = [0, 1.75, 0];
  const g = mat('c08c34', { rough: 0.34, metal: 0.85, vary: 0.4, wear: 0.6 }),
    rot1 = mat('5a3114', { rough: 0.75, metal: 0.2, vary: 0.5, wear: 0.4 }),
    core = mat('ffae2e', { rough: 1, glow: 1, vary: 0.3, wear: 0 }),
    arm = mat('a7793a', { rough: 0.5, metal: 0.45, vary: 0.4, wear: 0.4 }),
    burnt = mat('3b2015', { rough: 0.85, vary: 0.4, wear: 0.4 }),
    sheet = mat('a59676', { rough: 0.97, vary: 0.4, wear: 0.35 });
  s.bone('root', null, [0, 0, 0])
    .bone('hips', 'root', C)
    .bone('head', 'hips', C)
    .bone('lidL', 'head', add(C, [0.33, 0.14, 0.62]))
    .bone('lidR', 'head', add(C, [-0.33, 0.14, 0.62]))
    .bone('jaw', 'head', add(C, [0, -0.3, 0.5]));
  s.add(sphere(C, 0.78), { m: core, b: 'head', k: 0 });
  const skin = rough(shell(sphere(C, 0.86), 0.07), 0.03, 4, 3);
  const holes = [
    [0.7, 0.55, 0.15, 0.24],
    [-0.75, -0.35, 0.3, 0.22],
    [0.55, -0.62, 0.35, 0.17],
    [-0.35, 0.78, 0.2, 0.2],
    [0.2, 0.2, -0.85, 0.36],
    [-0.6, 0.35, -0.6, 0.26],
    [0.75, -0.2, -0.45, 0.25],
    [-0.82, 0.12, 0.42, 0.11],
  ].map(([x, y, z, r]) => rough(sphere(add(C, v.mul(v.norm([x, y, z]), 0.88)), r), 0.12, 5, x * 9));
  s.add(cut(skin, ...holes), { m: g, b: 'head', k: 0.01 });
  for (const h of [
    [0.7, 0.55, 0.15, 0.3],
    [-0.75, -0.35, 0.3, 0.28],
    [0.55, -0.62, 0.35, 0.23],
    [-0.35, 0.78, 0.2, 0.26],
  ])
    s.paint(sphere(add(C, v.mul(v.norm([h[0], h[1], h[2]]), 0.88)), h[3]), rot1, 0.09);
  s.paint(sphere(C, 0.795), core, 0.004);
  // the face
  const F = (x: number, y: number, z: number): V3 => add(C, [x, y, z]);
  s.add(
    tube(
      [F(-0.52, 0.36, 0.66), F(-0.3, 0.45, 0.78), F(-0.09, 0.32, 0.88), F(0, 0.1, 0.97), F(0, -0.06, 1.03)],
      [0.045, 0.06, 0.065, 0.08, 0.095],
      5,
    ),
    { m: g, b: 'head', k: 0.05 },
  );
  s.add(tube([F(0.52, 0.36, 0.66), F(0.3, 0.45, 0.78), F(0.09, 0.32, 0.88)], [0.045, 0.06, 0.065], 5), {
    m: g,
    b: 'head',
    k: 0.05,
  });
  s.both(d => {
    s.add(sphere(F(d * 0.07, -0.07, 0.97), 0.055), { m: g, b: 'head', k: 0.03 });
    s.add(ellipsoid(F(d * 0.42, -0.14, 0.72), [0.19, 0.14, 0.12]), { m: g, b: 'head', k: 0.09 });
    s.sub(ellipsoid(F(d * 0.32, 0.15, 0.84), [0.2, 0.12, 0.12]), { m: rot1, k: 0.04 });
    s.add(ellipsoid(F(d * 0.32, 0.145, 0.735), [0.17, 0.1, 0.1]), {
      m: mat('fff0b8', { rough: 1, glow: 1, vary: 0, wear: 0 }),
      b: 'head',
      k: 0,
    });
    s.paint(sphere(F(d * 0.32, 0.14, 0.835), 0.052), R.INK, 0.008);
    s.add(
      cutS(
        0.006,
        ellipsoid(F(d * 0.32, 0.145, 0.735), [0.198, 0.128, 0.128]),
        ellipsoid(F(d * 0.32, 0.145, 0.735), [0.176, 0.106, 0.106]),
        box(F(d * 0.32, -0.165, 0.735), [0.3, 0.2, 0.3]),
      ),
      { m: g, b: d > 0 ? 'lidL' : 'lidR', k: 0.002 },
    );
    s.add(tube([F(d * 0.15, 0.09, 0.85), F(d * 0.32, 0.055, 0.875), F(d * 0.49, 0.1, 0.8)], [0.016, 0.022, 0.016]), {
      m: rot1,
      b: d > 0 ? 'lidL' : 'lidR',
      k: 0.004,
    });
  });
  s.sub(ellipsoid(F(0, -0.4, 0.8), [0.2, 0.05, 0.14]), { m: core, k: 0.03 });
  s.add(
    tube(
      [F(-0.24, -0.36, 0.76), F(-0.08, -0.32, 0.88), F(0, -0.34, 0.9), F(0.08, -0.32, 0.88), F(0.24, -0.36, 0.76)],
      [0.03, 0.05, 0.044, 0.05, 0.03],
    ),
    { m: g, b: 'head', k: 0.025 },
  );
  s.add(tube([F(-0.22, -0.4, 0.75), F(0, -0.49, 0.84), F(0.22, -0.4, 0.75)], [0.03, 0.06, 0.03]), {
    m: g,
    b: 'jaw',
    k: 0.02,
  });
  s.add(ellipsoid(F(0, -0.62, 0.68), [0.15, 0.11, 0.11]), { m: g, b: 'jaw', k: 0.08 });
  // rays: arms, reaching
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.283 + 0.22;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    const long = i % 2 === 0;
    const u = long ? 0.52 : 0.4,
      w = long ? 0.46 : 0.36;
    const p0 = add(C, v.mul(d, 0.84)),
      side: V3 = [-Math.sin(a), Math.cos(a), 0];
    const bend = (i % 4 < 2 ? 1 : -1) * 0.14;
    const p1 = add(add(p0, v.mul(d, u)), v.mul(side, bend)),
      p2 = add(add(p1, v.mul(d, w)), v.mul(side, -bend * 0.6));
    s.bone('ray' + i, 'head', p0).bone('rayb' + i, 'ray' + i, p1);
    const m = i % 5 === 3 ? burnt : arm;
    s.add(limb(add(p0, v.mul(d, -0.08)), p1, 0.115, 0.075), { m, b: 'ray' + i, k: 0.05 });
    s.add(ellipsoid(add(lerp(p0, p1, 0.4), [0, 0, 0.02]), [0.1, 0.1, 0.095]), { m, b: 'ray' + i, k: 0.05 });
    s.add(limb(p1, p2, 0.072, 0.048), { m, b: 'rayb' + i, k: 0.03 });
    s.add(ellipsoid(add(p2, v.mul(d, 0.06)), [0.065, 0.065, 0.045]), { m, b: 'rayb' + i, k: 0.03 });
    for (let f = -2; f <= 1; f++) {
      const o = v.mul(side, f * 0.034 + 0.017);
      const q = add(add(p2, v.mul(d, 0.1)), o);
      const q2 = add(q, add(v.mul(d, 0.12 - Math.abs(f + 0.5) * 0.018), v.mul(side, f * 0.022)));
      s.add(limb(q, q2, 0.027, 0.021), { m, b: 'rayb' + i, k: 0.012 });
      s.add(limb(q2, add(q2, add(v.mul(d, 0.07), [0, 0, 0.055])), 0.021, 0.0165), { m, b: 'rayb' + i, k: 0.008 });
    }
    const t = add(p2, add(v.mul(d, 0.03), v.mul(side, 0.06)));
    s.add(limb(t, add(t, add(v.mul(d, 0.07), v.mul(side, 0.06))), 0.026, 0.019), { m, b: 'rayb' + i, k: 0.012 });
    if (!long) {
      const e = add(C, v.mul([Math.cos(a), Math.sin(a), 0], 0.9));
      s.add(limb(e, add(e, v.mul(d, 0.05)), 0.12, 0.1), { m: g, b: 'head', k: 0.03 });
    }
  }
  // winding sheet and chains
  const band = (M: number[], r: number, wd: number, m = sheet) =>
    s.add(
      cut(
        {
          d: (x, y, z) => {
            const p = v.sub([x, y, z], C);
            const q: V3 = [
              M[0] * p[0] + M[1] * p[1] + M[2] * p[2],
              M[3] * p[0] + M[4] * p[1] + M[5] * p[2],
              M[6] * p[0] + M[7] * p[1] + M[8] * p[2],
            ];
            const R0 = Math.hypot(q[0], q[1], q[2]);
            return (
              Math.max(
                Math.abs(R0 - r - 0.012 * Math.sin(Math.atan2(q[2], q[0]) * 9)) - 0.026,
                Math.abs(q[1]) - wd - 0.02 * Math.sin(Math.atan2(q[2], q[0]) * 5),
              ) * 0.8
            );
          },
          c: C,
          r: r + 0.1,
        },
        ellipsoid(F(0, -0.02, 1.0), [0.62, 0.56, 0.5]),
      ),
      { m, b: 'head', k: 0.01 },
    );
  band(rot(24, 0, 36) as unknown as number[], 0.915, 0.085);
  band(rot(-20, 0, -52) as unknown as number[], 0.93, 0.075, mat('8b7c5e', { rough: 0.98, vary: 0.45, wear: 0.3 }));
  band(rot(70, 20, 10) as unknown as number[], 0.92, 0.08);
  for (let i = 0; i < 7; i++) {
    const x = -0.6 + i * 0.2,
      z = 0.25 - (i % 3) * 0.28;
    const p = add(C, [x, -Math.sqrt(Math.max(0.05, 0.8 - x * x - z * z)), z]);
    s.add(
      tube(
        [p, add(p, [0.03, -0.3, 0.02]), add(p, [-0.02 + (i % 2) * 0.05, -0.62 - (i % 3) * 0.12, 0.0])],
        [0.06, 0.05, 0.02],
      ),
      { m: sheet, b: 'hips', k: 0.012 },
    );
  }
  for (const [x, z, n] of [
    [0.46, 0.36, 8],
    [-0.5, 0.28, 9],
    [0.05, -0.55, 8],
  ])
    for (let i = 0; i < n; i++)
      s.add(torus(add(C, [x, -0.62 - i * 0.105, z]), 0.05, 0.0225, rot(90, i & 1 ? 90 : 0, 0)), {
        m: P.iron,
        b: 'hips',
        k: 0.002,
      });
  s.meta.rig = 'sun';
  s.meta.height = 3.2;
  s.meta.hipY = 1.75;
  s.meta.boss = true;
  s.meta.float = true;
  s.meta.rays = N;
  return s;
}
export const MODELS: Record<string, () => Sculpt> = {
  boss_marrow: marrow,
  boss_cantor: cantor,
  boss_aurel: aurel,
  boss_sexton: sexton,
  boss_sun: sun,
};
