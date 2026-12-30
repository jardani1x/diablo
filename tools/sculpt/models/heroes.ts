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
  extrude,
  rough,
  halfspace,
  warp,
  inter,
} from '../sdf.ts';
import * as R from '../rig.ts';
import { P, Q } from '../palette.ts';
import * as A from '../armour.ts';
import { plate, barrel, frame, cuirass, faulds, girdle, collar } from '../armour.ts';

const add = v.add,
  L = v.lerp;
const { iron, steel, brass, oldGold, mail, black, brown, tan, under } = Q;
const flesh = (h: string) => mat(h, { rough: 0.52, vary: 0.09, wear: 0, tx: 'skin' }),
  hairOf = (h: string) => mat(h, { rough: 0.5, vary: 0.2, wear: 0.15, tx: 'hair' }),
  furOf = (h: string) => mat(h, { rough: 1, vary: 0.45, wear: 0.35, tx: 'fur' }),
  clothOf = (h: string, t = 0.4) => mat(h, { rough: 0.95, vary: 0.28, wear: 0.3, tint: t, tx: 'cloth' });
const lampAt = (s: Sculpt, p: V3) => R.lamp(s, p, 'hips', 0.9);

// ------------------------------------------------------------------ Amazon of the Drowned Fleet: black iron, salt-stained leather, a sea-green cloak, a long braid
function amazon(): Sculpt {
  const s = new Sculpt('hero_amazon');
  s.cell = 0.0165;
  s.tris = 13000;
  const J = R.humanoid(s, { h: 1.84, shoulder: 0.182, hip: 0.098, cape: true });
  J.head[1] -= 0.028;
  const skin = flesh('8a6149'),
    sea = clothOf('123433'),
    wreck = mat('24434a', { rough: 0.38, metal: 0.8, vary: 0.3, wear: 0.75, tint: 1 }),
    hair = hairOf('191210');
  A.legs(s, J, skin, 0.083, 0.06);
  A.boots(s, J, black, { r: 0.064, top: 0.98, cuff: brown, strap: tan, buckle: iron, n: 3, foot: 0.05 });
  s.both((d, S) => {
    const g = frame(J['shin' + S], J['foot' + S], d);
    plate(s, ellipsoid(g(0.02, 0, 0.026), [0.064, 0.084, 0.058]), [halfspace(g(0, 0, 0.018), [0, 0, -1])], {
      m: iron,
      trim: brass,
      b: 'shin' + S,
      t: 0.005,
      rim: 0.0065,
    });
    s.add(
      smooth(
        0.01,
        limb(g(0.24, 0, 0.026), g(0.8, 0, 0.018), 0.049, 0.038),
        limb(g(0.24, 0, 0.074), g(0.78, 0, 0.056), 0.007),
      ),
      { m: iron, b: 'shin' + S, k: 0.004 },
    );
    s.add(torus(frame(J['thigh' + S], J['shin' + S], d)(0.5, 0, 0.006), 0.0845, 0.0095, rot(0, 0, d * 5)), {
      m: black,
      b: 'thigh' + S,
      k: 0.004,
    });
  });
  R.torso(s, J, skin, { chest: [0.134, 0.15, 0.092], belly: [0.108, 0.13, 0.082], hips: [0.146, 0.1, 0.108] });
  cuirass(s, J, {
    chest: [0.146, 0.148, 0.106],
    waist: [0.115, 0.13, 0.09],
    bust: 0.066,
    keel: 0.5,
    neck: 0.088,
    arm: 0.066,
    end: J.spine[1] - 0.035,
    m: wreck,
    trim: brass,
  });
  s.add(R.scales(barrel([0, J.hips[1] + 0.06, 0.002], 0.139, 0.108, 0.07, 0.16), 0.034, 0.009), {
    m: mat('4a5f60', { rough: 0.4, metal: 0.85, vary: 0.35, wear: 0.7, tint: 1 }),
    b: 'hips',
    k: 0.006,
  });
  s.prims[s.prims.length - 1].s = inter(
    s.prims[s.prims.length - 1].s,
    box([0, J.hips[1] + 0.055, 0], [0.4, 0.09, 0.4], 0.01),
  );
  // two tiers of studded straps over a torn hem
  s.add(
    R.skirt(J, J.hips[1] + 0.03, 0.6, [0.146, 0.116], [0.196, 0.178], { folds: 7, amp: 0.018, rag: 0.09, t: 0.009 }),
    { m: sea, b: R.skirtW(J), k: 0.003 },
  );
  for (let row = 1; row >= 0; row--)
    for (let i = 0; i < 12; i++) {
      const a = ((i + row * 0.5) / 12) * 6.283,
        y0 = J.hips[1] + 0.03 - row * 0.075,
        r = 0.156 + row * 0.012,
        len = 0.1;
      const p: V3 = [Math.cos(a) * r, y0 - len, Math.sin(a) * (r - 0.026)],
        M = rot(Math.sin(a) * -11, 90 - (a * 180) / Math.PI, 0);
      s.add(
        extrude(
          [
            [-0.034, len],
            [0.034, len],
            [0.036, -len * 0.62],
            [0, -len],
            [-0.036, -len * 0.62],
          ],
          p,
          0.007,
          M,
          0.003,
        ),
        { m: row ? black : brown, b: R.skirtW(J, 0.5), k: 0.001 },
      );
      for (const yy of [0.02, -0.055])
        s.add(sphere(add(p, R.apply3(M, [0, yy, 0.009])), 0.0085), { m: iron, b: R.skirtW(J, 0.5), k: 0.001 });
    }
  girdle(s, J, [0.15, 0.119], 0.045, 0.024, black, brass, [
    [2.45, 0.95],
    [0.85, 0.8],
  ]);
  lampAt(s, [0.205, J.hips[1] - 0.075, 0.02]);
  A.bareArms(s, J, skin, 0.05);
  A.bracers(s, J, black, tan, 0.047, iron, 0.18);
  A.hand(s, J, 'L', black, 0.041);
  A.hand(s, J, 'R', black, 0.041);
  A.pauldron(s, J, 'L', wreck, brass, { r: 0.1, n: 3, tilt: 16, ridge: true, rivets: brass });
  s.add(R.fur(ellipsoid(add(J.armL, [-0.012, 0.0, -0.004]), [0.082, 0.058, 0.092]), 0.018, 30, 4), {
    m: furOf('6a6355'),
    b: 'clavL',
    k: 0.004,
  });
  A.pauldron(s, J, 'R', black, brown, { r: 0.074, n: 2, tilt: 12, rivets: iron });
  s.both((d, S) =>
    s.add(torus(frame(J['arm' + S], J['fore' + S], d)(0.6), 0.049, 0.0085, rot(0, 0, d * 38)), {
      m: S === 'L' ? black : brass,
      b: 'arm' + S,
      k: 0.003,
    }),
  );
  s.add(
    R.strap(
      [
        add(J.neck, [-0.098, -0.05, 0.05]),
        add(J.chest, [-0.03, 0.09, 0.128]),
        add(J.chest, [0.075, -0.03, 0.108]),
        add(J.chest, [0.125, -0.09, 0.02]),
      ],
      0.0125,
    ),
    { m: brown, b: 'chest', k: 0.003 },
  );
  s.add(R.cape(J, { w0: 0.165, w1: 0.3, len: 1.12, folds: 21, amp: 0.028, rag: 0.14, back: 0.12, t: 0.013 }), {
    m: sea,
    b: R.capeW(J),
    k: 0.006,
  });
  collar(s, J, furOf('5a5347'), [0.15, 0.052, 0.082], 0.024, 3);
  A.head(s, J, skin, { fem: true, q: 0.97, iris: '5f9484', brow: hair, stern: 0.4 });
  const H = J.head,
    q = 0.97,
    g = (x: number, y: number, z: number): V3 => add(H, [x * q, y * q, z * q]);
  s.paint(
    ellipsoid(g(0, 0.128, 0.09), [0.076, 0.0125, 0.05]),
    mat('23211f', { rough: 0.6, vary: 0.4, wear: 0, tx: 'skin' }),
    0.003,
  );
  s.add(A.cap(J, q), { m: hair, b: 'head', k: 0.004 });
  s.both(d =>
    A.locks(
      s,
      hair,
      [
        [
          g(d * 0.02, 0.232, 0.055),
          g(d * 0.062, 0.2, 0.05),
          g(d * 0.08, 0.13, 0.022),
          g(d * 0.082, 0.05, 0.01),
          g(d * 0.075, -0.03, 0.03),
        ],
        [g(d * 0.03, 0.235, 0.03), g(d * 0.076, 0.19, 0.02), g(d * 0.086, 0.12, -0.02), g(d * 0.07, 0.02, -0.05)],
        [g(d * 0.012, 0.24, 0.04), g(d * 0.055, 0.225, 0.0), g(d * 0.072, 0.17, -0.06), g(d * 0.03, 0.12, -0.11)],
      ],
      0.0115,
      'head',
      0.008,
    ),
  );
  const br: V3[] = [
    g(0, 0.15, -0.11),
    g(0.01, 0.06, -0.135),
    g(0.055, -0.05, -0.14),
    g(0.1, -0.16, -0.06),
    g(0.115, -0.3, 0.045),
    g(0.105, -0.44, 0.085),
  ];
  s.add(
    warp(
      tube(br, [0.034, 0.03, 0.028, 0.026, 0.022, 0.009], 6),
      (x, y, z) => -0.006 * Math.abs(Math.sin(y * 55 + x * 30 + z * 10)),
      0.01,
      0.8,
    ),
    { m: hair, b: (_x, y) => (y > H[1] - 0.02 ? [['head', 1]] : [['chest', 1]]), k: 0.01 },
  );
  for (const i of [2, 4])
    s.add(torus(L(br[i], br[Math.min(5, i + 1)], 0.5), 0.025, 0.0075, rot(28, 0, 14)), {
      m: brass,
      b: 'chest',
      k: 0.002,
    });
  s.add(
    warp(
      torus(g(0, 0.176, -0.006), 0.0905 * q, 0.0085, rot(-7, 0, 0)),
      (x, _y, z) => 0.6 * (Math.hypot(x / 0.9, (z - H[2]) / 1.12) - Math.hypot(x, z - H[2])),
      0.03,
      0.85,
    ),
    { m: brass, b: 'head', k: 0.002 },
  );
  s.add(
    extrude(
      [
        [0, -0.038],
        [0.02, -0.006],
        [0.015, 0.03],
        [0, 0.056],
        [-0.015, 0.03],
        [-0.02, -0.006],
      ],
      g(0, 0.178, 0.0935),
      0.0055,
      rot(-16, 0, 0),
      0.002,
      0.015,
    ),
    { m: iron, b: 'head', k: 0.002 },
  );
  return s;
}

// ------------------------------------------------------------------ Third Assistant Astronomer: midnight wool, tarnished gold, and what is left of a face
function sorcerer(): Sculpt {
  const s = new Sculpt('hero_sorcerer');
  s.cell = 0.0175;
  s.tris = 13000;
  const J = R.humanoid(s, { h: 1.88, shoulder: 0.19, hip: 0.09, hunch: 0.12, cape: true });
  J.head[1] -= 0.028;
  const robe = clothOf('1c203f', 0.6),
    inner = clothOf('3a1c34', 0.2),
    pale = clothOf('6d6a78', 0.1),
    hair = hairOf('858079'),
    skin = flesh('92776a'),
    rune = mat('8fc4ff', { rough: 1, glow: 0.85, vary: 0, wear: 0 });
  R.legs(s, J, under, black, { thigh: 0.07, calf: 0.052, foot: 0.047 }, 0.5);
  R.torso(s, J, robe, { chest: [0.15, 0.16, 0.108], belly: [0.128, 0.13, 0.1], hips: [0.138, 0.1, 0.112] });
  const W = R.skirtW(J, 0.7);
  s.add(
    R.skirt(J, J.hips[1] + 0.14, 0.035, [0.132, 0.106], [0.27, 0.25], {
      folds: 11,
      amp: 0.026,
      rag: 0.05,
      t: 0.012,
      open: 0.05,
    }),
    { m: robe, b: W, k: 0.012 },
  );
  s.add(
    R.skirt(J, J.hips[1] + 0.13, 0.06, [0.118, 0.094], [0.235, 0.215], { folds: 9, amp: 0.02, rag: 0.02, t: 0.01 }),
    { m: inner, b: W, k: 0.002 },
  );
  s.paint(box([0, 0.105, 0], [0.5, 0.017, 0.5]), oldGold, 0.004);
  s.paint(box([0, 0.15, 0], [0.5, 0.005, 0.5]), oldGold, 0.003);
  s.add(A.bend(box([0, 0.66, 0.172], [0.056, 0.4, 0.008], 0.006, rot(-6.5, 0, 0)), 1.4), { m: pale, b: W, k: 0.003 });
  s.both(d =>
    s.add(A.bend(box([d * 0.055, 0.66, 0.176], [0.0055, 0.4, 0.009], 0.003, rot(-6.5, 0, 0)), 1.4, [0, 0.66, 0.176]), {
      m: oldGold,
      b: W,
      k: 0.002,
    }),
  );
  for (let i = 0; i < 5; i++) {
    const y = 0.93 - i * 0.135,
      z = 0.183 + (0.66 - y) * 0.114;
    const c: V3 = [0, y, z];
    s.paint(torus(c, 0.024, 0.0042, rot(90, 0, 0)), rune, 0.002);
    for (let k = 0; k < 3; k++) {
      const a = i * 1.3 + k * 2.1;
      s.paint(limb(c, add(c, [Math.cos(a) * 0.04, Math.sin(a) * 0.05, 0]), 0.004), rune, 0.002);
    }
  }
  girdle(s, J, [0.145, 0.12], 0.1, 0.02, black, oldGold, [[2.5, 0.9]]);
  s.add(box([0.17, J.hips[1] - 0.06, 0.05], [0.024, 0.066, 0.05], 0.006, rot(6, 20, -8)), {
    m: tan,
    b: 'hips',
    k: 0.002,
  });
  s.add(box([0.172, J.hips[1] - 0.06, 0.055], [0.019, 0.06, 0.05], 0.003, rot(6, 20, -8)), {
    m: P.linen,
    b: 'hips',
    k: 0.001,
  });
  s.add(
    tube(
      [
        [-0.13, J.hips[1] + 0.09, 0.08],
        [-0.09, J.hips[1] - 0.06, 0.165],
        [0, J.hips[1] - 0.09, 0.185],
        [0.1, J.hips[1] - 0.05, 0.16],
        [0.14, J.hips[1] + 0.09, 0.07],
      ],
      [0.007, 0.007, 0.007, 0.007, 0.007],
      5,
    ),
    { m: oldGold, b: 'hips', k: 0.001 },
  );
  lampAt(s, [-0.205, J.hips[1] - 0.07, 0.03]);
  s.both((d, S) => {
    const f = frame(J['arm' + S], J['fore' + S], d),
      a = frame(J['fore' + S], J['hand' + S], d);
    s.add(limb(f(-0.05), f(1), 0.066, 0.058), { m: robe, b: 'arm' + S, k: 0.04 });
    s.add(
      cut(
        warp(
          cone(a(-0.14), a(0.98), 0.052, 0.112, 0.008),
          (x, y, z) => 0.006 * Math.sin(Math.atan2(z, x - J['hand' + S][0]) * 7 + y * 20),
          0.01,
        ),
        cone(a(0.2), a(1.3), 0.03, 0.122),
      ),
      { m: robe, b: 'fore' + S, k: 0.012 },
    );
    s.add(torus(a(0.97), 0.108, 0.0075, rot(0, 0, d * 38)), { m: oldGold, b: 'fore' + S, k: 0.002 });
    s.add(limb(a(0.1), a(1), 0.036, 0.03), { m: black, b: 'fore' + S, k: 0.002 });
    A.hand(s, J, S, skin, 0.042);
  });
  // a yoke of dark plates with a tall collar growing out of it
  s.both((_d, S) => A.pauldron(s, J, S, iron, oldGold, { r: 0.112, n: 3, tilt: 10, ridge: true, up: 0.026 }));
  s.add(
    cutS(
      0.014,
      smooth(
        0.04,
        ellipsoid(add(J.neck, [0, -0.05, 0]), [0.172, 0.07, 0.132]),
        ellipsoid(add(J.chest, [0, 0.12, 0.02]), [0.13, 0.08, 0.112]),
      ),
      ellipsoid(add(J.neck, [0, 0.03, 0.03]), [0.07, 0.06, 0.075]),
    ),
    { m: inner, b: 'chest', k: 0.008 },
  );
  s.add(sphere(add(J.neck, [0, -0.07, 0.128]), 0.022), {
    m: mat('7fb4ff', { rough: 0.1, glow: 0.55, vary: 0.2, wear: 0 }),
    b: 'chest',
    k: 0,
  });
  s.add(torus(add(J.neck, [0, -0.07, 0.126]), 0.025, 0.007, rot(80, 0, 0)), { m: oldGold, b: 'chest', k: 0.002 });
  const H = J.head,
    q = 0.99,
    g = (x: number, y: number, z: number): V3 => add(H, [x * q, y * q, z * q]);
  A.head(s, J, skin, { q, old: 1, brow: hair, iris: '8fb6cf', stern: 0.8 });
  s.add(A.cap(J, q, { low: 0.03 }), { m: hair, b: 'head', k: 0.004 });
  const beard: V3[][] = [];
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.0125,
      a = Math.abs(i) / 4;
    beard.push([
      g(x * 1.15, 0.036 + a * 0.02, 0.083 - a * 0.026),
      g(x * 1.25, -0.02, 0.105 - a * 0.02),
      g(x * 1.15 + (i % 2) * 0.006, -0.1, 0.118 - a * 0.02),
      g(x * 0.75, -0.175 + a * 0.035, 0.12),
      g(x * 0.4 + (i % 2) * 0.008, -0.25 + a * 0.08, 0.112),
    ]);
  }
  A.locks(s, hair, beard, 0.0135, 'head', 0.008);
  s.both(d =>
    A.locks(
      s,
      hair,
      [
        [g(d * 0.004, 0.0705, 0.1), g(d * 0.022, 0.062, 0.098), g(d * 0.036, 0.028, 0.088), g(d * 0.04, -0.045, 0.1)],
        [g(d * 0.054, 0.115, 0.062), g(d * 0.054, 0.07, 0.062), g(d * 0.046, 0.0, 0.082), g(d * 0.036, -0.08, 0.1)],
      ],
      0.0092,
      'head',
      0.005,
    ),
  );
  A.hood(s, J, robe, { q: 1, peak: 0.055, hem: oldGold });
  s.add(R.cape(J, { w0: 0.185, w1: 0.34, len: 1.36, folds: 17, amp: 0.032, rag: 0.09, t: 0.014 }), {
    m: clothOf('14162e', 0.6),
    b: R.capeW(J),
    k: 0.006,
  });
  return s;
}

// ------------------------------------------------------------------ Barbarian of Nine Grandmothers: a wolf for a hat, scars, and a great deal of iron at the waist
function barbarian(): Sculpt {
  const s = new Sculpt('hero_barbarian');
  s.cell = 0.018;
  s.tris = 14000;
  const J = R.humanoid(s, { h: 1.98, shoulder: 0.25, hip: 0.112, arm: 1.04, hunch: 0.07, cape: true });
  J.head[1] -= 0.028;
  const skin = flesh('94664c'),
    pelt = furOf('3b342f'),
    hide = mat('2b231d', { rough: 0.9, vary: 0.4, wear: 0.4, tx: 'leather' }),
    hair = hairOf('6a2a14'),
    woad = mat('20374c', { rough: 0.75, vary: 0.5, wear: 0, tx: 'skin' });
  A.legs(s, J, hide, 0.108, 0.078);
  A.boots(s, J, brown, { r: 0.083, top: 0.62, strap: tan, buckle: iron, n: 3, foot: 0.066 });
  s.both((d, S) => {
    const g = frame(J['shin' + S], J['foot' + S], d);
    s.add(R.fur(ellipsoid(g(0.28, 0, 0), [0.107, 0.075, 0.105]), 0.026, 26, 3 + d), {
      m: pelt,
      b: 'shin' + S,
      k: 0.006,
    });
    plate(s, ellipsoid(g(-0.02, 0, 0.034), [0.082, 0.098, 0.07]), [halfspace(g(0, 0, 0.03), [0, 0, -1])], {
      m: iron,
      trim: iron,
      b: 'shin' + S,
      t: 0.006,
      rim: 0.009,
    });
    s.add(limb(g(-0.02, 0, 0.1), g(-0.02, 0, 0.15), 0.017, 0.003), { m: iron, b: 'shin' + S, k: 0.008 });
  });
  // a trunk with ribs, slabs and a six-pack that nobody has ever mentioned to him
  R.torso(s, J, skin, { chest: [0.196, 0.18, 0.128], belly: [0.15, 0.15, 0.112], hips: [0.158, 0.11, 0.122] }, 0.07);
  s.both(d => {
    s.add(ellipsoid(add(J.chest, [d * 0.084, 0.105, 0.088]), [0.092, 0.064, 0.05], rot(0, d * 16, d * -8)), {
      m: skin,
      b: 'chest',
      k: 0.022,
    });
    s.add(
      limb(
        add(J.neck, [d * 0.045, 0.015, -0.03]),
        add(J['arm' + (d > 0 ? 'L' : 'R')], [-d * 0.02, 0.035, -0.02]),
        0.062,
        0.052,
      ),
      { m: skin, b: 'chest', k: 0.04 },
    );
    s.add(ellipsoid(add(J.chest, [d * 0.15, -0.01, -0.02]), [0.055, 0.13, 0.08], rot(0, 0, d * 10)), {
      m: skin,
      b: 'chest',
      k: 0.04,
    });
    for (let i = 0; i < 3; i++) {
      s.add(ellipsoid(add(J.spine, [d * 0.034, 0.125 - i * 0.058, 0.102 - i * 0.001]), [0.031, 0.027, 0.02]), {
        m: skin,
        b: i ? 'spine' : 'chest',
        k: 0.011,
      });
      s.sub(
        limb(
          add(J.chest, [d * 0.1, -0.005 - i * 0.034, 0.098 - i * 0.004]),
          add(J.chest, [d * 0.15, 0.014 - i * 0.034, 0.05]),
          0.004,
        ),
        { k: 0.018 },
      );
    }
  });
  s.sub(limb(add(J.chest, [0, 0.14, 0.142]), add(J.spine, [0, -0.02, 0.124]), 0.0045), { k: 0.02 });
  for (const [x0, y0, x1, y1] of [
    [-0.14, 0.13, -0.05, 0.04],
    [-0.12, 0.15, -0.03, 0.06],
  ])
    s.sub(limb(add(J.chest, [x0, y0, 0.135]), add(J.chest, [x1, y1, 0.135]), 0.003), { m: flesh('7e4536'), k: 0.006 });
  s.paint(box(add(J.chest, [0.105, 0.1, 0.12]), [0.02, 0.17, 0.1], 0.01, rot(0, 0, 26)), woad, 0.007);
  s.paint(box(add(J.chest, [0.15, 0.085, 0.12]), [0.01, 0.16, 0.1], 0.006, rot(0, 0, 26)), woad, 0.006);
  // harness
  const ring = add(J.chest, [0, 0.035, 0.134]);
  s.add(torus(ring, 0.034, 0.0095, rot(84, 0, 0)), { m: iron, b: 'chest', k: 0.002 });
  s.both(d => {
    s.add(
      tube(
        [
          add(ring, [d * 0.026, 0.02, 0]),
          add(J.chest, [d * 0.1, 0.14, 0.122]),
          add(J.neck, [d * 0.135, 0.0, 0.045]),
          add(J.neck, [d * 0.13, 0.0, -0.05]),
        ],
        [0.0165, 0.0175, 0.0175, 0.017],
        5,
      ),
      { m: brown, b: 'chest', k: 0.002 },
    );
    s.add(
      tube(
        [
          add(ring, [d * 0.03, -0.016, 0]),
          add(J.chest, [d * 0.12, -0.045, 0.108]),
          add(J.chest, [d * 0.185, -0.07, 0.0]),
        ],
        [0.0165, 0.017, 0.0165],
        5,
      ),
      { m: brown, b: 'chest', k: 0.002 },
    );
  });
  // kilt of hides under a belt like a cart-wheel
  s.add(
    R.skirt(J, J.hips[1] + 0.05, 0.6, [0.168, 0.136], [0.25, 0.22], { folds: 6, amp: 0.022, rag: 0.15, t: 0.014 }),
    { m: hide, b: R.skirtW(J), k: 0.006 },
  );
  s.add(
    R.fur(
      inter(
        barrel([0, J.hips[1] - 0.02, 0], 0.188, 0.154, 0.09, 0.32),
        box([0, J.hips[1] - 0.02, 0], [0.4, 0.085, 0.4], 0.02),
      ),
      0.03,
      22,
      6,
    ),
    { m: pelt, b: R.skirtW(J, 0.4), k: 0.006 },
  );
  s.add(
    A.bend(
      extrude(
        [
          [-0.075, 0.2],
          [0.075, 0.2],
          [0.085, -0.14],
          [0.03, -0.23],
          [0, -0.18],
          [-0.035, -0.25],
          [-0.085, -0.13],
        ],
        [0, J.hips[1] - 0.14, 0.212],
        0.009,
        rot(-10, 0, 0),
      ),
      2,
    ),
    { m: brown, b: R.skirtW(J, 0.6), k: 0.002 },
  );
  for (const y of [-0.05, -0.13, -0.21])
    s.both(d =>
      s.add(sphere([d * 0.055, J.hips[1] + y, 0.206 - y * 0.12], 0.0105), { m: iron, b: R.skirtW(J, 0.6), k: 0.001 }),
    );
  girdle(s, J, [0.18, 0.146], 0.055, 0.042, brown, iron, [[2.75, 1.05]]);
  for (let i = 0; i < 4; i++) {
    const a = [0.62, 1.05, 2.09, 2.5][i],
      p: V3 = [Math.cos(a) * 0.19, J.hips[1] + 0.055, Math.sin(a) * 0.156];
    plate(s, ellipsoid(p, [0.04, 0.044, 0.03], rot(0, 90 - (a * 180) / Math.PI, 0)), [], {
      m: iron,
      trim: null,
      b: 'hips',
    });
  }
  lampAt(s, [-0.245, J.hips[1] - 0.09, 0.03]);
  A.bareArms(s, J, skin, 0.081, 0.7);
  A.bracers(s, J, brown, black, 0.074, iron, 0.2);
  A.hand(s, J, 'L', brown, 0.058);
  A.hand(s, J, 'R', brown, 0.058);
  s.paint(torus(L(J.armR, J.foreR, 0.52), 0.07, 0.02, rot(0, 0, -38)), woad, 0.005);
  s.paint(torus(L(J.armR, J.foreR, 0.68), 0.066, 0.009, rot(0, 0, -38)), woad, 0.005);
  s.add(torus(L(J.armL, J.foreL, 0.6), 0.08, 0.0105, rot(0, 0, 38)), { m: oldGold, b: 'armL', k: 0.002 });
  A.pauldron(s, J, 'R', iron, iron, { r: 0.128, n: 3, tilt: 12, spike: 0.085, rivets: brass, up: 0.03 });
  s.add(
    R.fur(
      smooth(
        0.05,
        ellipsoid(add(J.neck, [0, -0.035, -0.075]), [0.2, 0.08, 0.1]),
        ellipsoid(add(J.armL, [0.0, 0.035, -0.012]), [0.118, 0.09, 0.126]),
      ),
      0.036,
      21,
      9,
    ),
    {
      m: pelt,
      b: x =>
        x > 0.12
          ? [
              ['clavL', 0.8],
              ['chest', 0.2],
            ]
          : [['chest', 1]],
      k: 0.01,
    },
  );
  s.add(R.fur(R.cape(J, { w0: 0.2, w1: 0.27, len: 0.98, folds: 13, amp: 0.024, rag: 0.2, t: 0.022 }), 0.022, 18, 4), {
    m: pelt,
    b: R.capeW(J),
    k: 0.01,
  });
  const H = J.head,
    q = 1.05,
    g = (x: number, y: number, z: number): V3 => add(H, [x * q, y * q, z * q]);
  A.head(s, J, skin, { q, old: 0.55, brow: hair, iris: '6d8a96', stern: 1, neck: 0.076 });
  s.paint(box(g(0.031, 0.12, 0.09), [0.0105, 0.075, 0.06], 0.005, rot(0, 0, -6)), woad, 0.004);
  s.sub(limb(g(-0.04, 0.17, 0.084), g(-0.034, 0.075, 0.086), 0.0014), { m: flesh('84483a'), k: 0.005 });
  const be: V3[][] = [];
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.0118,
      a = Math.abs(i) / 5;
    be.push([
      g(x * 1.1, 0.032 + a * 0.032, 0.085 - a * 0.05),
      g(x * 1.35, -0.018 + a * 0.02, 0.108 - a * 0.045),
      g(x * 1.35 + (i % 2) * 0.007, -0.075 + a * 0.03, 0.122 - a * 0.035),
      g(x * 0.95 + (i % 2) * 0.008, -0.135 + a * 0.06, 0.125 - a * 0.02),
    ]);
  }
  A.locks(s, hair, be, 0.0165, 'head', 0.008);
  s.both(d => {
    A.locks(
      s,
      hair,
      [
        [
          g(d * 0.003, 0.0715, 0.101),
          g(d * 0.024, 0.063, 0.1),
          g(d * 0.043, 0.03, 0.092),
          g(d * 0.052, -0.055, 0.116),
          g(d * 0.047, -0.15, 0.135),
        ],
      ],
      0.0128,
      'head',
      0.006,
    );
    s.add(torus(g(d * 0.05, -0.08, 0.122), 0.0135, 0.0065, rot(12, 0, 0)), { m: oldGold, b: 'head', k: 0.001 });
    A.locks(
      s,
      hair,
      [0, 1, 2, 3].map(
        i =>
          [
            g(d * 0.066, 0.17 - i * 0.012, 0.045 - i * 0.03),
            g(d * (0.088 + i * 0.003), 0.09, 0.03 - i * 0.03),
            g(d * (0.1 + i * 0.006), -0.02, 0.03 - i * 0.03),
            g(d * (0.104 + i * 0.01), -0.12 - i * 0.015, 0.058 - i * 0.035),
          ] as V3[],
      ),
      0.0155,
      'head',
      0.008,
    );
  });
  // the wolf: its upper jaw rests on his brow
  const m = furOf('423930');
  s.add(
    R.fur(
      cutS(
        0.012,
        smooth(
          0.05,
          ellipsoid(g(0, 0.19, -0.02), [0.115, 0.098, 0.128]),
          ellipsoid(g(0, 0.075, -0.085), [0.108, 0.12, 0.066]),
        ),
        ellipsoid(g(0, 0.09, 0.085), [0.078, 0.112, 0.1]),
      ),
      0.018,
      27,
      2,
    ),
    { m, b: 'head', k: 0.006 },
  );
  s.add(
    R.fur(
      smooth(
        0.03,
        limb(g(0, 0.243, 0.05), g(0, 0.222, 0.148), 0.05, 0.031),
        ellipsoid(g(0, 0.262, 0.03), [0.062, 0.04, 0.06]),
      ),
      0.006,
      40,
      5,
    ),
    { m, b: 'head', k: 0.014 },
  );
  s.add(ellipsoid(g(0, 0.231, 0.177), [0.018, 0.0135, 0.0125]), { m: black, b: 'head', k: 0.003 });
  s.both(d => {
    s.add(
      cutS(
        0.006,
        limb(g(d * 0.066, 0.262, -0.015), g(d * 0.094, 0.356, -0.03), 0.036, 0.007),
        ellipsoid(g(d * 0.079, 0.3, 0.012), [0.017, 0.042, 0.02], rot(0, 0, -d * 15)),
      ),
      { m, b: 'head', k: 0.01 },
    );
    s.sub(ellipsoid(g(d * 0.04, 0.262, 0.082), [0.014, 0.0055, 0.012], rot(0, d * 24, d * 16)), { m: R.INK, k: 0.004 });
    for (let i = 0; i < 4; i++)
      s.add(
        limb(
          g(d * (0.03 + 0.006 * i), 0.206, 0.15 - i * 0.022),
          g(d * (0.029 + 0.006 * i), 0.206 - (i ? 0.014 : 0.03), 0.151 - i * 0.022),
          i ? 0.0048 : 0.0066,
          0.001,
        ),
        { m: P.bone, b: 'head', k: 0.001 },
      );
    A.locks(
      s,
      m,
      [[g(d * 0.09, 0.14, -0.02), g(d * 0.128, 0.03, -0.02), g(d * 0.148, -0.07, 0.03), g(d * 0.142, -0.17, 0.072)]],
      0.034,
      (_x: number, y: number) => (y > H[1] ? [['head', 1]] : [['chest', 1]]),
      0.012,
    );
  });
  return s;
}

// ------------------------------------------------------------------ Paladin of the Order of Hours: full plate, a crowned helm, and a black sun on old linen
function paladin(): Sculpt {
  const s = new Sculpt('hero_paladin');
  s.cell = 0.018;
  s.tris = 14500;
  const J = R.humanoid(s, { h: 1.92, shoulder: 0.222, hip: 0.102, cape: true });
  J.head[1] -= 0.024;
  const linen = clothOf('9c8f74', 0.1),
    red = clothOf('4a1012', 0.3);
  A.legs(s, J, under, 0.09, 0.066);
  A.plateLegs(s, J, steel, brass, 0.082);
  R.torso(s, J, under, { chest: [0.17, 0.17, 0.118], belly: [0.14, 0.13, 0.108], hips: [0.15, 0.1, 0.115] });
  A.bareArms(s, J, under, 0.057);
  A.plateArms(s, J, steel, brass, 0.066);
  A.hand(s, J, 'L', iron, 0.053, steel);
  A.hand(s, J, 'R', iron, 0.053, steel);
  s.add(
    R.skirt(J, J.hips[1] + 0.05, 0.6, [0.158, 0.126], [0.212, 0.186], { folds: 8, amp: 0.012, rag: 0.02, t: 0.009 }),
    { m: mail, b: R.skirtW(J), k: 0.003 },
  );
  cuirass(s, J, {
    chest: [0.184, 0.176, 0.142],
    waist: [0.148, 0.125, 0.112],
    keel: 1,
    neck: 0.1,
    arm: 0.082,
    end: J.spine[1] - 0.04,
    m: steel,
    trim: brass,
    t: 0.011,
    rim: 0.0105,
  });
  faulds(s, J, 3, [0.156, 0.126], J.hips[1] + 0.075, 0.042, 0.011, steel, brass);
  // tassets
  s.both((d, S) => {
    const c: V3 = [d * 0.115, J.hips[1] - 0.13, 0.115];
    const T = A.bend(
      extrude(
        [
          [-0.068, 0.09],
          [0.068, 0.09],
          [0.076, -0.03],
          [0.05, -0.1],
          [0, -0.13],
          [-0.05, -0.1],
          [-0.076, -0.03],
        ],
        c,
        0.0085,
        rot(-8, d * 24, 0),
        0.003,
      ),
      2.6,
      c,
    );
    s.add(T, { m: steel, b: 'thigh' + S, k: 0.002 });
    for (const y of [0.045, -0.015])
      s.add(A.bend(box(add(c, [0, y, 0.006]), [0.066, 0.0045, 0.009], 0.003, rot(-8, d * 24, 0)), 2.6, c), {
        m: brass,
        b: 'thigh' + S,
        k: 0.002,
      });
  });
  // the tabard, front and back
  for (const f of [1, -1]) {
    const c: V3 = [0, 0.7, f * 0.186];
    s.add(
      warp(
        A.bend(
          extrude(
            [
              [-0.092, 0.33],
              [0.092, 0.33],
              [0.118, -0.3],
              [0.05, -0.36],
              [0.0, -0.31],
              [-0.06, -0.38],
              [-0.118, -0.29],
            ],
            c,
            0.0095,
            rot(-f * 5.5, 0, 0),
          ),
          f * 1.6,
          c,
        ),
        (x, y) => 0.006 * Math.sin(x * 46 + y * 3) * Math.max(0, (1 - y) * 1.4),
        0.02,
      ),
      { m: linen, b: R.skirtW(J, 0.6), k: 0.002 },
    );
    if (f > 0) {
      const D: V3 = [0, 0.77, 0.19];
      s.paint(sphere(D, 0.034), P.black, 0.003);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6,
          r2 = i % 2 ? 0.062 : 0.082;
        s.paint(
          limb(
            add(D, [Math.cos(a) * 0.044, Math.sin(a) * 0.044, 0]),
            add(D, [Math.cos(a) * r2, Math.sin(a) * r2, 0]),
            0.0072,
            0.002,
          ),
          P.black,
          0.002,
        );
      }
    }
  }
  s.paint(box([0, 0.415, 0.2], [0.2, 0.006, 0.1]), red, 0.003);
  s.paint(box([0, 0.44, 0.2], [0.2, 0.003, 0.1]), red, 0.002);
  girdle(s, J, [0.166, 0.137], 0.115, 0.023, brown, brass, [[2.55, 0.9]]);
  lampAt(s, [0.235, J.hips[1] - 0.07, 0.02]);
  s.both((_d, S) =>
    A.pauldron(s, J, S, steel, brass, { r: 0.13, n: 4, tilt: 12, ridge: true, rivets: brass, up: 0.022, out: 0.018 }),
  );
  const N = J.neck;
  for (let i = 2; i >= 0; i--)
    plate(
      s,
      barrel(add(N, [0, -0.028 + i * 0.03, 0.004 + i * 0.004]), 0.112 - i * 0.012, 0.106 - i * 0.012, 0.03, 0.25),
      [
        halfspace(add(N, [0, -0.006 + i * 0.03, 0]), [0, 1, -0.12]),
        halfspace(add(N, [0, -0.05 + i * 0.03, 0]), [0, -1, 0.12]),
      ],
      { m: steel, trim: brass, b: i > 1 ? 'neck' : 'chest', t: 0.0065, rim: 0.0068 },
    );
  // the helm: a keeled face, one long slit, breaths punched like a clock, and a crown of nails
  const H = J.head,
    g = (x: number, y: number, z: number): V3 => add(H, [x, y, z]);
  s.add(ellipsoid(g(0, 0.13, 0), [0.075, 0.11, 0.09]), { m: P.black, b: 'head', k: 0.002 });
  const skull = smooth(
      0.03,
      cone(g(0, -0.012, 0.016), g(0, 0.175, 0.002), 0.094, 0.104, 0.02),
      ellipsoid(g(0, 0.186, -0.002), [0.102, 0.086, 0.108]),
    ),
    face = smooth(0.026, skull, limb(g(0, 0.2, 0.094), g(0, -0.005, 0.118), 0.011, 0.02));
  plate(s, face, [halfspace(g(0, -0.026, 0), [0, -1, 0.22])], {
    m: steel,
    trim: brass,
    b: 'head',
    t: 0.009,
    rim: 0.0085,
    k: 0.002,
  });
  s.both(d => {
    s.sub(box(g(d * 0.045, 0.135, 0.105), [0.034, 0.0068, 0.05], 0.003, rot(0, 0, d * 5)), { m: R.INK, k: 0.002 });
    s.add(
      tube(
        [g(d * 0.012, 0.15, 0.125), g(d * 0.05, 0.155, 0.103), g(d * 0.09, 0.158, 0.05)],
        [0.006, 0.0058, 0.0045],
        4,
      ),
      { m: brass, b: 'head', k: 0.002 },
    );
    s.add(
      tube([g(d * 0.013, 0.119, 0.128), g(d * 0.05, 0.12, 0.104), g(d * 0.088, 0.126, 0.05)], [0.005, 0.005, 0.004], 4),
      { m: brass, b: 'head', k: 0.002 },
    );
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 4 - i; j++)
        s.sub(sphere(g(d * (0.03 + i * 0.0165), 0.085 - j * 0.021 - i * 0.009, 0.111 - i * 0.009), 0.0046), {
          m: R.INK,
          k: 0.001,
        });
  });
  s.add(
    tube([g(0, 0.262, 0.05), g(0, 0.2, 0.108), g(0, 0.1, 0.133), g(0, -0.01, 0.138)], [0.006, 0.0085, 0.008, 0.007], 5),
    { m: brass, b: 'head', k: 0.003 },
  );
  const band = (a: number, y: number, r = 1): V3 =>
    g(Math.cos(a) * 0.107 * r, y + 0.004 * Math.sin(a), Math.sin(a) * 0.112 * r);
  {
    const pts: V3[] = [];
    for (let i = 0; i <= 20; i++) pts.push(band((i / 20) * 6.2832, 0.196));
    s.add(tube(pts, [0.0098], 1), { m: brass, b: 'head', k: 0.002 });
  }
  for (let i = 0; i < 9; i++) {
    const a = 1.5708 + (i - 4) * 0.6;
    const t = i === 4 ? 0.105 : i % 2 ? 0.05 : 0.076;
    s.add(limb(band(a, 0.196), band(a, 0.196 + t, 1.06), 0.0115, 0.0022), { m: brass, b: 'head', k: 0.005 });
  }
  s.add(R.cape(J, { w0: 0.2, w1: 0.37, len: 1.33, folds: 18, amp: 0.034, rag: 0.09, t: 0.015 }), {
    m: red,
    b: R.capeW(J),
    k: 0.006,
  });
  collar(s, J, furOf('2c2521'), [0.17, 0.05, 0.085], 0.024, 5);
  s.prims[s.prims.length - 1].s = inter(
    s.prims[s.prims.length - 1].s,
    halfspace(add(J.neck, [0, 0, -0.005]), [0, 0, 1]),
  );
  return s;
}

// ------------------------------------------------------------------ Druid of the Weeping Weald: the stag's skull, bark for armour, moss for a cloak
const barkM = mat('433d34', { rough: 0.95, vary: 0.5, wear: 0.5, tint: 0.5, tx: 'wood' }),
  leafM = mat('4a5a2c', { rough: 0.95, vary: 0.5, wear: 0.4 }),
  leafD = mat('5c4a22', { rough: 0.95, vary: 0.5, wear: 0.4 });
function druid(): Sculpt {
  const s = new Sculpt('hero_druid');
  s.cell = 0.018;
  s.tris = 14000;
  const J = R.humanoid(s, { h: 1.9, shoulder: 0.228, hip: 0.105, hunch: 0.12, cape: true });
  J.head[1] -= 0.028;
  const skin = flesh('86604a'),
    hide = mat('32291c', { rough: 0.88, vary: 0.35, wear: 0.4, tx: 'leather' }),
    moss = furOf('2e3a1c'),
    hair = hairOf('35220f'),
    old = mat('8d7e5e', { rough: 0.72, vary: 0.5, wear: 0.25, tx: 'bone' }),
    rope = mat('6b5636', { rough: 1, vary: 0.35, wear: 0.35, tx: 'cloth' });
  A.legs(s, J, under, 0.092, 0.068);
  A.boots(s, J, hide, { r: 0.073, top: 0.8, strap: rope, n: 4, foot: 0.06 });
  s.both((d, S) => {
    const g = frame(J['shin' + S], J['foot' + S], d);
    s.add(R.fur(ellipsoid(g(0.2, 0, 0), [0.092, 0.05, 0.09]), 0.022, 26, 3 + d), { m: moss, b: 'shin' + S, k: 0.006 });
    s.add(rough(A.bend(ellipsoid(g(0.05, 0, 0.07), [0.062, 0.09, 0.018], rot(-6, 0, 0)), 4), 0.01, 30, d), {
      m: barkM,
      b: 'shin' + S,
      k: 0.004,
    });
  });
  R.torso(s, J, hide, { chest: [0.182, 0.172, 0.126], belly: [0.146, 0.14, 0.112], hips: [0.154, 0.1, 0.12] });
  s.add(
    cutS(
      0.012,
      ellipsoid(add(J.chest, [0, 0.07, 0.004]), [0.19, 0.182, 0.134]),
      box(add(J.chest, [0, 0.12, 0.17]), [0.026, 0.3, 0.12], 0.012, rot(0, 0, 0)),
    ),
    { m: hide, b: 'chest', k: 0.006 },
  );
  for (let i = 0; i < 5; i++) {
    const y = J.chest[1] + 0.13 - i * 0.052,
      z = 0.135 - Math.abs(i - 1.6) * 0.004 + J.chest[2] * (1 - i * 0.12);
    s.add(limb([-0.034, y, z], [0.034, y - 0.018, z], 0.0062), { m: rope, b: 'chest', k: 0.001 });
    s.add(limb([0.034, y, z], [-0.034, y - 0.018, z], 0.0062), { m: rope, b: 'chest', k: 0.001 });
  }
  s.add(
    R.skirt(J, J.hips[1] + 0.06, 0.3, [0.16, 0.128], [0.248, 0.224], {
      folds: 7,
      amp: 0.026,
      rag: 0.18,
      t: 0.013,
      open: 0.06,
    }),
    { m: hide, b: R.skirtW(J), k: 0.006 },
  );
  s.add(R.skirt(J, J.hips[1] + 0.05, 0.42, [0.15, 0.118], [0.225, 0.2], { folds: 6, amp: 0.02, rag: 0.1, t: 0.01 }), {
    m: clothOf('26331a'),
    b: R.skirtW(J),
    k: 0.002,
  });
  for (let row = 1; row >= 0; row--)
    for (let i = 0; i < 9; i++) {
      const a = ((i + row * 0.5) / 9) * 6.283 + 0.35,
        y = J.hips[1] - 0.01 - row * 0.09,
        r = 0.178 + row * 0.018;
      s.add(
        rough(
          extrude(
            [
              [-0.044, 0.075],
              [0.044, 0.075],
              [0.048, -0.045],
              [0.012, -0.09],
              [-0.03, -0.07],
            ],
            [Math.cos(a) * r, y, Math.sin(a) * (r - 0.03)],
            0.0095,
            rot(Math.sin(a) * -10, 90 - (a * 180) / Math.PI, (i % 3) * 5 - 5),
          ),
          0.006,
          34,
          i,
        ),
        { m: barkM, b: R.skirtW(J, 0.5), k: 0.002 },
      );
    }
  girdle(s, J, [0.168, 0.137], 0.072, 0.03, brown, old, [
    [2.6, 1],
    [0.7, 0.9],
  ]);
  lampAt(s, [0.24, J.hips[1] - 0.08, 0.02]);
  s.add(
    tube(
      [
        [-0.16, J.hips[1] + 0.07, 0.05],
        [-0.1, J.hips[1] - 0.03, 0.15],
        [0.02, J.hips[1] - 0.02, 0.172],
        [0.15, J.hips[1] + 0.06, 0.08],
      ],
      [0.012, 0.0135, 0.0135, 0.012],
      5,
    ),
    { m: rope, b: 'hips', k: 0.002 },
  );
  A.bareArms(s, J, skin, 0.066, 0.85);
  A.bracers(s, J, hide, rope, 0.062, barkM, 0.16);
  A.hand(s, J, 'L', skin, 0.052);
  A.hand(s, J, 'R', skin, 0.052);
  s.both((d, S) => {
    for (let i = 2; i >= 0; i--) {
      const M = rot(0, 0, -d * (12 + i * 24)),
        c = add(J['arm' + S], [d * (0.014 + i * 0.026), 0.03 - i * 0.038, 0]),
        q = 0.125 - i * 0.012;
      const at = (x: number, y: number) => add(c, R.apply3(M, [d * x * q, y * q, 0]));
      s.add(
        rough(
          cut(
            ellipsoid(c, [q * 1.02, q * 0.84, q * 1.05], M),
            ellipsoid(at(-0.06, -0.12), [q * 0.94, q * 0.76, q * 0.96], M),
            box(at(0, -0.92), [q * 1.5, q * 0.86, q * 1.5], 0.01, M),
          ),
          0.014,
          24,
          i + (d > 0 ? 0 : 5),
        ),
        { m: barkM, b: i > 1 ? 'arm' + S : 'clav' + S, k: 0.003 },
      );
    }
    s.add(R.fur(ellipsoid(add(J['arm' + S], [-d * 0.03, 0.095, -0.012]), [0.082, 0.032, 0.085]), 0.018, 30, d), {
      m: moss,
      b: 'clav' + S,
      k: 0.008,
    });
  });
  s.add(R.fur(R.cape(J, { w0: 0.2, w1: 0.34, len: 1.2, folds: 15, amp: 0.03, rag: 0.22, t: 0.018 }), 0.02, 20, 2), {
    m: moss,
    b: R.capeW(J),
    k: 0.008,
  });
  collar(s, J, moss, [0.17, 0.06, 0.09], 0.03, 7);
  {
    const n: V3[] = [
      add(J.neck, [0.1, -0.03, 0.05]),
      add(J.neck, [0.055, -0.1, 0.108]),
      add(J.neck, [0, -0.13, 0.12]),
      add(J.neck, [-0.055, -0.1, 0.108]),
      add(J.neck, [-0.1, -0.03, 0.05]),
    ];
    s.add(tube(n, [0.0055], 5), { m: rope, b: 'chest', k: 0.001 });
    n.slice(1, 4).forEach((p, i) =>
      s.add(limb(add(p, [0, 0, 0.006]), add(p, [(i - 1) * -0.012, -0.05, 0.02]), 0.0105, 0.002), {
        m: old,
        b: 'chest',
        k: 0.002,
      }),
    );
    s.both(d =>
      s.add(
        limb(
          add(L(n[2], n[d > 0 ? 1 : 3], 0.5), [0, 0, 0.006]),
          add(L(n[2], n[d > 0 ? 1 : 3], 0.5), [0, -0.036, 0.016]),
          0.0085,
          0.002,
        ),
        { m: old, b: 'chest', k: 0.002 },
      ),
    );
  }
  const H = J.head,
    q = 1.01,
    g = (x: number, y: number, z: number): V3 => add(H, [x * q, y * q, z * q]);
  A.head(s, J, skin, { q, old: 0.6, brow: hair, iris: '6c7d3c', stern: 0.9, neck: 0.066 });
  s.add(A.cap(J, q, { low: 0.05 }), { m: hair, b: 'head', k: 0.005 });
  const be: V3[][] = [];
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.0122,
      a = Math.abs(i) / 5;
    be.push([
      g(x * 1.1, 0.032 + a * 0.034, 0.084 - a * 0.05),
      g(x * 1.3, -0.03 + a * 0.02, 0.108 - a * 0.04),
      g(x * 1.25 + (i % 2) * 0.007, -0.11 + a * 0.03, 0.122 - a * 0.03),
      g(x * 0.8 + (i % 2) * 0.01, -0.2 + a * 0.085, 0.122 - a * 0.02),
    ]);
  }
  A.locks(s, hair, be, 0.0165, 'head', 0.008);
  s.both(d => {
    A.locks(
      s,
      hair,
      [
        [g(d * 0.004, 0.071, 0.1), g(d * 0.024, 0.062, 0.099), g(d * 0.042, 0.024, 0.09), g(d * 0.046, -0.055, 0.108)],
        ...[0, 1, 2].map(
          i =>
            [
              g(d * 0.066, 0.15, 0.035 - i * 0.03),
              g(d * 0.086, 0.06, 0.025 - i * 0.03),
              g(d * (0.098 + i * 0.006), -0.05, 0.04 - i * 0.035),
              g(d * (0.1 + i * 0.01), -0.16, 0.075 - i * 0.04),
            ] as V3[],
        ),
      ],
      0.0135,
      'head',
      0.007,
    );
  });
  A.hood(s, J, moss, { q: 1.04, peak: 0.02, open: 1.08, fur: 0.012 });
  // the stag looks out over his eyes
  s.add(
    cutS(
      0.006,
      smooth(
        0.024,
        ellipsoid(g(0, 0.244, 0.008), [0.071, 0.05, 0.08]),
        limb(g(0, 0.236, 0.075), g(0, 0.166, 0.208), 0.042, 0.021),
        ellipsoid(g(0, 0.214, 0.09), [0.062, 0.026, 0.052]),
      ),
      ellipsoid(g(0, 0.138, 0.06), [0.08, 0.062, 0.12]),
      limb(g(0, 0.16, 0.12), g(0, 0.13, 0.22), 0.03, 0.014),
    ),
    { m: old, b: 'head', k: 0.004 },
  );
  s.both(d => {
    s.sub(ellipsoid(g(d * 0.06, 0.231, 0.076), [0.023, 0.0185, 0.021]), { m: R.INK, k: 0.004 });
    s.add(torus(g(d * 0.058, 0.231, 0.076), 0.0215, 0.0056, rot(0, 0, 90 - d * 20)), { m: old, b: 'head', k: 0.005 });
    s.sub(limb(g(d * 0.0145, 0.257, 0.084), g(d * 0.0125, 0.2, 0.186), 0.0016), { m: R.INK, k: 0.003 });
    for (let i = 0; i < 4; i++)
      s.add(
        limb(
          g(d * (0.034 - i * 0.003), 0.192 - i * 0.009, 0.118 + i * 0.016),
          g(d * (0.033 - i * 0.003), 0.18 - i * 0.009, 0.119 + i * 0.016),
          0.0056,
          0.0036,
        ),
        { m: P.bone, b: 'head', k: 0.001 },
      );
    s.sub(ellipsoid(g(d * 0.0085, 0.177, 0.205), [0.0055, 0.0085, 0.022], rot(28, 0, 0)), { m: R.INK, k: 0.002 });
    const b0 = g(d * 0.052, 0.268, -0.012),
      a1 = add(b0, [d * 0.085, 0.085, -0.055]),
      a2 = add(a1, [d * 0.075, 0.13, 0.01]),
      a3 = add(a2, [-d * 0.012, 0.13, 0.055]);
    s.add(tube([b0, a1, a2, a3], [0.021, 0.0175, 0.014, 0.0045], 6), { m: old, b: 'head', k: 0.008 });
    s.add(torus(add(b0, [d * 0.006, 0.006, 0]), 0.021, 0.0085, rot(0, 0, -d * 40)), { m: old, b: 'head', k: 0.004 });
    const tine = (p: V3, e: V3, r = 0.0125) =>
      s.add(tube([p, add(p, v.add(v.mul(e, 0.5), [d * 0.012, -0.006, 0.01])), add(p, e)], [r, r * 0.8, 0.003], 4), {
        m: old,
        b: 'head',
        k: 0.007,
      });
    tine(L(b0, a1, 0.3), [d * 0.02, 0.055, 0.12]);
    tine(a1, [d * 0.055, 0.1, 0.085]);
    tine(L(a1, a2, 0.62), [d * 0.095, 0.075, -0.03]);
    tine(a2, [d * 0.055, 0.115, -0.02], 0.011);
  });
  return s;
}

// ------------------------------------------------------------------ Assassin, late of the Tailors' Guild: black leather cut like a coat, a steel jaw, one red scarf
function assassin(): Sculpt {
  const s = new Sculpt('hero_assassin');
  s.cell = 0.0165;
  s.tris = 13000;
  const J = R.humanoid(s, { h: 1.78, shoulder: 0.176, hip: 0.093, cape: true });
  J.head[1] -= 0.028;
  const skin = flesh('9c7762'),
    coat = mat('1b181c', { rough: 0.6, vary: 0.22, wear: 0.5, tint: 0.7, tx: 'leather' }),
    wine = clothOf('3d1524', 0.3),
    red = clothOf('4e0c14', 0.1),
    hair = hairOf('14100f');
  A.legs(s, J, coat, 0.077, 0.056);
  A.boots(s, J, black, { r: 0.059, top: 1.0, cuff: black, strap: tan, buckle: steel, n: 4, foot: 0.046 });
  s.both((d, S) => {
    const f = frame(J['thigh' + S], J['shin' + S], d),
      g = frame(J['shin' + S], J['foot' + S], d);
    plate(s, ellipsoid(g(0.0, 0, 0.026), [0.056, 0.078, 0.05]), [halfspace(g(0, 0, 0.02), [0, 0, -1])], {
      m: iron,
      trim: steel,
      b: 'shin' + S,
      t: 0.005,
      rim: 0.0055,
    });
    s.add(limb(g(0.0, 0, 0.074), g(0.0, 0, 0.1), 0.012, 0.002), { m: iron, b: 'shin' + S, k: 0.01 });
    for (const t of [0.4, 0.62])
      s.add(torus(f(t, 0, 0.006), 0.079 - t * 0.014, 0.0075, rot(4, 0, d * 6)), { m: tan, b: 'thigh' + S, k: 0.002 });
    for (let i = 0; i < 2; i++) {
      const p = f(0.5, 0.078, 0.022 - i * 0.034);
      s.add(limb(add(p, [0, 0.055, 0]), add(p, [0, -0.045, 0]), 0.0085, 0.003), { m: steel, b: 'thigh' + S, k: 0.001 });
      s.add(limb(add(p, [0, 0.055, 0]), add(p, [0, 0.095, 0]), 0.0072), { m: black, b: 'thigh' + S, k: 0.001 });
    }
  });
  R.torso(s, J, coat, { chest: [0.134, 0.15, 0.094], belly: [0.103, 0.13, 0.08], hips: [0.134, 0.096, 0.104] });
  cuirass(s, J, {
    chest: [0.138, 0.146, 0.1],
    waist: [0.108, 0.13, 0.085],
    bust: 0.06,
    neck: 0.076,
    arm: 0.066,
    end: J.spine[1] + 0.045,
    m: coat,
    trim: iron,
    t: 0.007,
    rim: 0.0055,
  });
  for (let i = 0; i < 4; i++) {
    const y = J.spine[1] + 0.085 - i * 0.043;
    plate(
      s,
      barrel([0, y, 0.002], 0.111 + i * 0.0045, 0.0875 + i * 0.0045, 0.04, 0.12),
      [
        halfspace([0, y + 0.028, 0.09], [0, 1, 0.55]),
        halfspace([0, y - 0.024, 0.09], [0, -1, -0.55]),
        halfspace([0, 0, -0.01], [0, 0, -1]),
      ],
      { m: iron, trim: steel, b: 'spine', t: 0.0055, rim: 0.0052 },
    );
  }
  s.add(
    R.skirt(J, J.hips[1] + 0.07, 0.3, [0.136, 0.106], [0.228, 0.226], {
      folds: 7,
      amp: 0.022,
      rag: 0.09,
      open: 0.2,
      t: 0.0095,
    }),
    { m: coat, b: R.skirtW(J), k: 0.004 },
  );
  s.add(
    R.skirt(J, J.hips[1] + 0.05, 0.33, [0.124, 0.094], [0.212, 0.21], {
      folds: 7,
      amp: 0.022,
      rag: 0.08,
      open: 0.21,
      t: 0.0075,
    }),
    { m: wine, b: R.skirtW(J), k: 0.001 },
  );
  girdle(s, J, [0.137, 0.108], 0.075, 0.019, black, steel, [
    [0.75, 0.75],
    [2.4, 0.75],
  ]);
  s.add(
    tube(
      [
        [-0.13, J.hips[1] + 0.05, 0.04],
        [-0.06, J.hips[1] - 0.005, 0.115],
        [0.05, J.hips[1] - 0.015, 0.12],
        [0.135, J.hips[1] + 0.03, 0.035],
      ],
      [0.0095],
      5,
    ),
    { m: tan, b: 'hips', k: 0.002 },
  );
  lampAt(s, [-0.188, J.hips[1] - 0.06, 0.015]);
  {
    const B = [
      add(J.neck, [-0.088, -0.04, 0.045]),
      add(J.chest, [-0.02, 0.08, 0.128]),
      add(J.chest, [0.082, -0.045, 0.098]),
      add(J.hips, [0.128, 0.11, 0.02]),
    ] as V3[];
    s.add(R.strap(B, 0.0125), { m: tan, b: 'chest', k: 0.002 });
    for (let i = 0; i < 5; i++) {
      const t = 0.2 + i * 0.16,
        p = add(t < 0.5 ? L(B[0], B[1], t * 2) : L(B[1], B[2], t * 2 - 1), [0.003, 0.004, 0.017]);
      s.add(limb(add(p, [-0.016, -0.034, 0]), add(p, [0.008, 0.018, 0]), 0.0022, 0.0068), {
        m: steel,
        b: 'chest',
        k: 0.001,
      });
      s.add(limb(add(p, [0.008, 0.018, 0]), add(p, [0.02, 0.044, 0]), 0.0055), { m: black, b: 'chest', k: 0.001 });
    }
  }
  A.bareArms(s, J, coat, 0.048, 1.2);
  A.bracers(s, J, black, tan, 0.047, steel, 0.14);
  A.hand(s, J, 'L', black, 0.04, iron);
  A.hand(s, J, 'R', black, 0.04, iron);
  s.both((_d, S) => A.pauldron(s, J, S, iron, steel, { r: 0.084, n: 3, tilt: 14, spike: 0.03, up: 0.016 }));
  const H = J.head,
    q = 0.95,
    g = (x: number, y: number, z: number): V3 => add(H, [x * q, y * q, z * q]);
  A.head(s, J, skin, { q, fem: true, brow: hair, iris: 'b0683c', stern: 0.7 });
  s.paint(
    ellipsoid(g(0, 0.1285, 0.085), [0.07, 0.0175, 0.05]),
    mat('171213', { rough: 0.55, vary: 0.3, wear: 0, tx: 'skin' }),
    0.003,
  );
  s.add(A.cap(J, q), { m: hair, b: 'head', k: 0.003 });
  s.both(d =>
    A.locks(
      s,
      hair,
      [
        [
          g(d * 0.012, 0.215, 0.075),
          g(d * 0.045, 0.19, 0.082),
          g(d * 0.062, 0.14, 0.066),
          g(d * 0.064, 0.06, 0.062),
          g(d * 0.056, -0.01, 0.072),
        ],
      ],
      0.0085,
      'head',
      0.004,
    ),
  );
  {
    const jaw = smooth(
      0.012,
      ellipsoid(g(0, 0.066, 0.034), [0.0665, 0.073, 0.081]),
      limb(g(0, 0.108, 0.1105), g(0, 0.028, 0.113), 0.0135, 0.0095),
    );
    plate(s, jaw, [halfspace(g(0, 0.1, 0.1), [0, 1, -0.28]), halfspace(g(0, 0, 0.004), [0, 0, -1])], {
      m: iron,
      trim: steel,
      b: 'head',
      t: 0.0052,
      rim: 0.0052,
    });
    s.both(d => {
      for (let i = 0; i < 4; i++)
        s.sub(
          limb(
            g(d * (0.017 + i * 0.0005), 0.071 - i * 0.0115, 0.121 - i * 0.001),
            g(d * 0.042, 0.075 - i * 0.0115, 0.101),
            0.002,
          ),
          { m: R.INK, k: 0.001 },
        );
      s.add(sphere(g(d * 0.0665, 0.083, 0.022), 0.0065), { m: steel, b: 'head', k: 0.001 });
    });
  }
  A.hood(s, J, coat, { q: 0.96, peak: 0.06, hem: black });
  {
    const r = (a: number, y: number, k = 1): V3 =>
      add(J.neck, [Math.sin(a) * 0.128 * k, y, Math.cos(a) * 0.118 * k + 0.004]);
    const wrap = (y: number, dip: number, w: number, k: number) => {
      const pts: V3[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * 6.283;
        pts.push(r(a, y - dip * Math.max(0, Math.cos(a)) ** 2, k));
      }
      s.add(
        warp(tube(pts, [w], 2), (x, yy, z) => 0.006 * Math.sin(yy * 150 + Math.atan2(x, z) * 5), 0.01, 0.75),
        { m: red, b: 'chest', k: 0.002 },
      );
    };
    wrap(0.018, 0.02, 0.027, 1.0);
    wrap(-0.02, 0.05, 0.024, 1.04);
    s.add(
      warp(ellipsoid(add(J.neck, [0.05, -0.055, 0.132]), [0.03, 0.026, 0.022]), () => 0, 0),
      { m: red, b: 'chest', k: 0.004 },
    );
  }
  for (const [x, l, w] of [
    [0.045, -0.14, 0.036],
    [-0.05, 0.06, 0.03],
  ])
    s.add(
      warp(
        tube(
          [
            add(J.neck, [x * 0.6, 0.01, -0.125]),
            add(J.cape1, [x, -0.14, -0.1]),
            add(J.cape2, [x * 1.25, 0.05, -0.1]),
            add(J.cape3, [x * 1.45, 0.1, -0.13]),
            add(J.cape3, [x * 1.2, l, -0.16]),
          ],
          [w * 0.8, w, w, w * 0.95, w * 0.35],
          5,
        ),
        (_x, y, z) => 0.008 * Math.sin(y * 38 + z * 20),
        0.01,
      ),
      { m: red, b: R.capeW(J), k: 0.006 },
    );
  return s;
}

// ------------------------------------------------------------------ the druid's other skins
function druidWolf(): Sculpt {
  const s = new Sculpt('hero_wolf');
  s.cell = 0.021;
  s.tris = 6500;
  const J = R.quadruped(s, {
    len: 0.82,
    hipH: 0.78,
    shH: 0.86,
    wid: 0.13,
    neckL: 0.27,
    neckA: 30,
    tail: 0.6,
    tailA: -28,
  });
  const m = mat('4a4438', { rough: 1, vary: 0.6, wear: 0.6, tint: 0.4 });
  R.quadBody(
    s,
    J,
    m,
    {
      chest: [0.165, 0.21, 0.24],
      belly: [0.115, 0.13, 0.28],
      hips: [0.135, 0.16, 0.2],
      thigh: 0.1,
      shin: 0.042,
      paw: 0.052,
      arm: 0.075,
      neck: [0.125, 0.09],
    },
    0.08,
  );
  wolfHead(s, J, m, 1.08, P.eyeGreen);
  {
    const lp = (a: V3, b: V3, t: number) => v.lerp(a, b, t);
    const T: [V3, V3, number, number, string][] = [];
    for (let i = 0; i < 12; i++) {
      const t = i / 11,
        z = lp(J.neck, J.hips, t);
      T.push([
        add(z, [0, t < 0.35 ? 0.13 : 0.11, 0]),
        [0, 0.35 - t * 0.2, -1],
        0.24 - t * 0.09,
        0.062 - t * 0.014,
        t < 0.4 ? 'chest' : t < 0.75 ? 'spine' : 'hips',
      ]);
    }
    s.both(d => {
      for (let i = 0; i < 6; i++) {
        const t = i / 5,
          q = lp(J.head, J.chest, t);
        T.push([
          add(q, [d * (0.075 + t * 0.045), 0.03 - t * 0.02, -0.02]),
          [d * 0.12, -0.35, -1],
          0.17,
          0.055,
          t < 0.5 ? 'neck' : 'chest',
        ]);
        T.push([
          add(q, [d * 0.06, -0.09 - t * 0.08, 0.02]),
          [d * 0.15, -0.8, -0.6],
          0.18,
          0.052,
          t < 0.5 ? 'neck' : 'chest',
        ]);
      }
      for (let i = 0; i < 3; i++)
        T.push([add(J.hips, [d * 0.11, 0.03 - i * 0.08, -0.05 - i * 0.02]), [d * 0.25, -0.5, -1], 0.17, 0.052, 'hips']);
    });
    R.tufts(s, m, T);
    R.tufts(
      s,
      m,
      [0.2, 0.45, 0.7, 0.95].flatMap((t): [V3, V3, number, number, string][] => {
        const p = t < 0.5 ? lp(J.tail1, J.tail2, t * 2) : lp(J.tail2, J.tail3, t * 2 - 1),
          bn = t < 0.5 ? 'tail1' : 'tail2';
        return [
          [p, [0.3, 0.1, -1], 0.21, 0.055, bn],
          [p, [-0.3, -0.3, -1], 0.21, 0.055, bn],
        ];
      }),
    );
  }
  s.add(tube([J.tail1, J.tail2, J.tail3], [0.05, 0.075, 0.025]), {
    m,
    b: (_x, _y, z) => (z > J.tail2[2] ? [['tail1', 1]] : [['tail2', 1]]),
    k: 0.03,
  });
  s.add(rough(ellipsoid(add(J.chest, [0, 0.13, -0.06]), [0.12, 0.06, 0.2]), 0.035, 22), {
    m: P.moss,
    b: 'chest',
    k: 0.02,
  });
  for (let i = 0; i < 5; i++) {
    const p = add(J.chest, [(i % 2 ? 1 : -1) * 0.05, 0.15 + (i % 3) * 0.01, 0.06 - i * 0.075]);
    s.add(limb(p, add(p, [(i % 2 ? 1 : -1) * 0.05, 0.13, -0.05]), 0.017, 0.012), { m: P.root, b: 'chest', k: 0.008 });
    s.add(ellipsoid(add(p, [(i % 2 ? 1 : -1) * 0.055, 0.14, -0.05]), [0.03, 0.013, 0.022], rot(20, i * 40, 20)), {
      m: i % 2 ? leafD : leafM,
      b: 'chest',
      k: 0.003,
    });
  }
  return s;
}
export function wolfHead(s: Sculpt, J: R.Joints, m: ReturnType<typeof mat>, q = 1, eye = P.eyeCold, bald = false) {
  const H = J.head,
    g = (x: number, y: number, z: number) => add(H, [x * q, y * q, z * q]);
  s.add(
    (bald ? (a: any) => a : (a: any) => R.fur(a, 0.016, 26, 1))(
      ellipsoid(g(0, 0.03, 0.05), [0.088 * q, 0.082 * q, 0.105 * q]),
    ),
    { m, b: 'head', k: 0.04 },
  );
  s.add(limb(g(0, 0.01, 0.11), g(0, -0.018, 0.265), 0.054 * q, 0.032 * q), { m, b: 'head', k: 0.03 });
  s.add(ellipsoid(g(0, -0.002, 0.285), [0.021 * q, 0.017 * q, 0.017 * q]), { m: P.black, b: 'head', k: 0.004 });
  s.add(limb(g(0, -0.045, 0.06), g(0, -0.068, 0.23), 0.036 * q, 0.02 * q), { m, b: 'jaw', k: 0.012 });
  s.both(d => {
    s.add(cone(g(d * 0.052, 0.085, 0.02), g(d * 0.08, 0.185, -0.012), 0.034 * q, 0.012 * q, 0.004), {
      m,
      b: 'head',
      k: 0.012,
    });
    s.add(sphere(g(d * 0.046, 0.045, 0.126), 0.0145 * q), { m: eye, b: 'head', k: 0 });
    for (let i = 0; i < 3; i++) {
      s.add(
        limb(
          g(d * (0.032 - i * 0.004), -0.018, 0.16 + i * 0.04),
          g(d * (0.032 - i * 0.004), -0.05, 0.165 + i * 0.04),
          0.0095 * q,
          0.004,
        ),
        { m: P.bone, b: 'head', k: 0.002 },
      );
    }
  });
}
function druidBear(): Sculpt {
  const s = new Sculpt('hero_bear');
  s.cell = 0.026;
  s.tris = 7000;
  const J = R.quadruped(s, {
    len: 0.98,
    hipH: 0.94,
    shH: 1.02,
    wid: 0.22,
    neckL: 0.27,
    neckA: 14,
    tail: 0.14,
    tailA: -20,
  });
  const m = mat('3c2c20', { rough: 1, vary: 0.65, wear: 0.65, tint: 0.4 });
  R.quadBody(
    s,
    J,
    m,
    {
      chest: [0.31, 0.34, 0.36],
      belly: [0.29, 0.31, 0.42],
      hips: [0.29, 0.31, 0.33],
      thigh: 0.18,
      shin: 0.095,
      paw: 0.105,
      arm: 0.15,
      neck: [0.23, 0.17],
    },
    0.14,
    a => R.fur(a, 0.045, 13, 7),
  );
  s.add(R.fur(ellipsoid(add(J.chest, [0, 0.22, -0.02]), [0.2, 0.16, 0.24]), 0.05, 13, 3), { m, b: 'chest', k: 0.12 });
  const H = J.head,
    g = (x: number, y: number, z: number) => add(H, [x, y, z]);
  s.add(R.fur(ellipsoid(g(0, 0.03, 0.03), [0.17, 0.155, 0.17]), 0.022, 18), { m, b: 'head', k: 0.06 });
  s.add(limb(g(0, -0.01, 0.12), g(0, -0.035, 0.27), 0.092, 0.066), {
    m: mat('6a5138', { rough: 0.95, vary: 0.4, wear: 0.4 }),
    b: 'head',
    k: 0.04,
  });
  s.add(ellipsoid(g(0, 0.0, 0.325), [0.04, 0.03, 0.025]), { m: P.black, b: 'head', k: 0.006 });
  s.add(limb(g(0, -0.09, 0.08), g(0, -0.115, 0.23), 0.066, 0.045), { m, b: 'jaw', k: 0.02 });
  s.both((d, S) => {
    s.add(sphere(g(d * 0.12, 0.155, -0.02), 0.052), { m, b: 'head', k: 0.02 });
    s.add(sphere(g(d * 0.072, 0.055, 0.17), 0.019), { m: P.eyeGreen, b: 'head', k: 0 });
    s.add(limb(g(d * 0.045, -0.055, 0.25), g(d * 0.045, -0.115, 0.255), 0.0165, 0.006), {
      m: P.bone,
      b: 'head',
      k: 0.003,
    });
    for (let i = -1; i <= 1; i++) {
      s.add(
        limb(add(J['fist' + S], [i * 0.055, -0.01, 0.06]), add(J['fist' + S], [i * 0.06, -0.035, 0.145]), 0.02, 0.008),
        { m: P.bone, b: 'hand' + S, k: 0.004 },
      );
      s.add(
        limb(add(J['toe' + S], [i * 0.055, -0.005, 0.06]), add(J['toe' + S], [i * 0.06, -0.025, 0.12]), 0.018, 0.008),
        { m: P.bone, b: 'foot' + S, k: 0.004 },
      );
    }
  });
  s.add(rough(ellipsoid(add(J.spine, [0, 0.27, 0.05]), [0.2, 0.075, 0.42]), 0.05, 16), {
    m: P.moss,
    b: 'spine',
    k: 0.03,
  });
  for (let i = 0; i < 7; i++) {
    const e = i % 2 ? 1 : -1;
    const p = add(J.chest, [e * (0.08 + (i % 3) * 0.03), 0.33 - Math.max(0, i - 3) * 0.02, 0.1 - i * 0.13]);
    s.add(limb(p, add(p, [e * 0.07, 0.17, -0.07]), 0.027, 0.0165), {
      m: P.root,
      b: i < 4 ? 'chest' : 'spine',
      k: 0.012,
    });
    s.add(limb(add(p, [e * 0.045, 0.1, -0.045]), add(p, [e * 0.12, 0.13, 0.02]), 0.018, 0.0155), {
      m: P.root,
      b: i < 4 ? 'chest' : 'spine',
      k: 0.006,
    });
  }
  return s;
}
export const MODELS: Record<string, () => Sculpt> = {
  hero_amazon: amazon,
  hero_sorcerer: sorcerer,
  hero_barbarian: barbarian,
  hero_paladin: paladin,
  hero_druid: druid,
  hero_assassin: assassin,
  hero_wolf: druidWolf,
  hero_bear: druidBear,
};
