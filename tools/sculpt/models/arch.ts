import {
  Sculpt,
  Shape,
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
  union,
  inter,
  Mat,
} from '../sdf.ts';
import { beam, masonry, planks, rng, rock, skullAt, longbone, XY, sides, shingles } from '../kit.ts';
import * as R from '../rig.ts';
import { P } from '../palette.ts';
const mk = (cell: number, tris: number, ground = true) => {
  const s = new Sculpt('');
  s.cell = cell;
  s.tris = tris;
  s.ground = ground;
  return s;
};
const add = v.add;
const INK = R.INK;
const glassW = mat('ffb052', { rough: 0.6, glow: 0.8, vary: 0.3, wear: 0 }),
  slate = mat('454852', { rough: 0.85, vary: 0.45, wear: 0.5 }),
  thatch = mat('6a5a3c', { rough: 1, vary: 0.5, wear: 0.3 }),
  plaster = mat('8a7c66', { rough: 1, vary: 0.5, wear: 0.35 }),
  carved = mat('2c2a29', { rough: 0.95, vary: 0.3, wear: 0.3 }),
  goldglow = mat('ffc04a', { rough: 0.7, glow: 0.9, vary: 0.3, wear: 0 }),
  soil = mat('3a2c21', { rough: 1, vary: 0.5, wear: 0.25 }),
  brick = mat('6b5647', { rough: 0.95, vary: 0.5, wear: 0.45 }),
  cold = mat('5c6260', { rough: 0.9, vary: 0.45, wear: 0.5 }),
  basalt = mat('37353a', { rough: 0.9, vary: 0.45, wear: 0.5 }),
  rope = mat('8a7550', { rough: 1, vary: 0.35, wear: 0.4 }),
  tide = mat('34402f', { rough: 0.5, vary: 0.5, wear: 0.25 });
const cand = (s: Sculpt, p: V3, h: number, r: number, m = P.wax) => {
  const k = R.candle(p, h, r);
  s.add(k.wax, { m, k: 0.008 });
  s.add(k.flame, { m: P.flame, k: 0 });
};
const lampOn = (s: Sculpt, c: V3, q = 1) => {
  s.add(ellipsoid(c, [0.075 * q, 0.11 * q, 0.075 * q]), { m: glassW, k: 0 });
  s.add(cone(add(c, [0, 0.1 * q, 0]), add(c, [0, 0.2 * q, 0]), 0.13 * q, 0.04 * q, 0.008), { m: P.iron, k: 0.004 });
  s.add(cone(add(c, [0, -0.14 * q, 0]), add(c, [0, -0.1 * q, 0]), 0.1 * q, 0.1 * q, 0.008), { m: P.iron, k: 0.004 });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.785;
    s.add(
      limb(
        add(c, [Math.cos(a) * 0.085 * q, -0.12 * q, Math.sin(a) * 0.085 * q]),
        add(c, [Math.cos(a) * 0.085 * q, 0.12 * q, Math.sin(a) * 0.085 * q]),
        0.02,
      ),
      { m: P.iron, k: 0.003 },
    );
  }
  ((s.meta.fire ??= []) as number[][]).push([c[0], c[1] - 0.03, c[2], 0.15 * q]);
};
/** Pointed arch outline, base at y0, springing at y1, apex at y2. */
const ogive = (w: number, y0: number, y1: number, y2: number): V2[] => {
  const o: V2[] = [
    [-w, y0],
    [w, y0],
  ];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    o.push([w * Math.cos(t * 1.35) * (1 - t * 0.12), y1 + (y2 - y1) * Math.sin((t * Math.PI) / 2)]);
  }
  for (let i = 4; i >= 0; i--) {
    const t = i / 5;
    o.push([-w * Math.cos(t * 1.35) * (1 - t * 0.12), y1 + (y2 - y1) * Math.sin((t * Math.PI) / 2)]);
  }
  return o;
};
/** In Lanthorn a coffin lid is just a door nobody has used yet. */
const lid = (w: number, h: number): V2[] => [
  [-w * 0.62, 0],
  [w * 0.62, 0],
  [w, h * 0.66],
  [w * 0.6, h],
  [-w * 0.6, h],
  [-w, h * 0.66],
];
const door = (s: Sculpt, c: V3, w = 0.46, h = 1.75) => {
  s.sub(extrude(lid(w * 1.18, h * 1.06), c, 0.2), { m: INK, k: 0.01 });
  s.add(
    planks(extrude(lid(w, h), add(c, [0, 0.02, -0.06]), 0.045), x => x, 0.2, 0.014),
    { m: P.wood, k: 0.004 },
  );
  for (const y of [0.35, 1.15])
    s.add(box(add(c, [0, h * 0.62 * y + 0.1, -0.005]), [w * 0.7, 0.035, 0.02], 0.008), { m: P.iron, k: 0.003 });
  s.add(sphere(add(c, [w * 0.5, h * 0.5, 0.02]), 0.036), { m: P.bronze, k: 0.003 });
};
const windowAt = (s: Sculpt, c: V3, w: number, h: number, ry = 0, lit = true) => {
  const M = rot(0, ry, 0);
  const g = (x: number, y: number, z: number): V3 => add(c, R.apply3(M, [x, y, z]));
  s.sub(box(c, [w * 1.05, h * 1.05, 0.16], 0.01, M), { m: INK, k: 0.004 });
  s.add(box(g(0, 0, -0.07), [w, h, 0.03], 0.004, M), { m: lit ? glassW : INK, k: 0 });
  for (const d of [-1, 1]) {
    s.add(box(g(d * (w + 0.035), 0, 0.02), [0.045, h + 0.08, 0.06], 0.01, M), { m: P.woodDark, k: 0.004 });
    s.add(box(g(0, d * (h + 0.035), 0.02), [w + 0.09, 0.045, 0.07], 0.01, M), { m: P.woodDark, k: 0.004 });
  }
  s.add(box(g(0, 0, -0.01), [0.026, h, 0.03], 0.004, M), { m: P.woodDark, k: 0.003 });
  s.add(box(g(0, 0.02, -0.01), [w, 0.026, 0.03], 0.004, M), { m: P.woodDark, k: 0.003 });
};
const gable = (w: number, h: number, y: number, t = 0.13): V2[] => [
  [-w, y],
  [-w + 0.02, y - t],
  [0, y + h - t * 1.2],
  [w - 0.02, y - t],
  [w, y],
  [0, y + h],
];
const chimney = (s: Sculpt, x: number, z: number, y0: number, y1: number, tilt = 0, q = 0.3) => {
  s.add(
    masonry(
      box([x, (y0 + y1) / 2, z], [q, (y1 - y0) / 2, q], 0.02, rot(0, 0, tilt)),
      sides([x, 0, z], 1, 1),
      0.34,
      0.2,
      0.022,
    ),
    { m: brick, k: 0.01 },
  );
  const t = -Math.tan((tilt * Math.PI) / 180) * (y1 - y0) * 0.5;
  s.add(box([x + t, y1 + 0.03, z], [q * 1.2, 0.07, q * 1.2], 0.02), { m: P.stoneDark, k: 0.01 });
  s.add(cone([x + t, y1 + 0.05, z], [x + t, y1 + 0.36, z], q * 0.55, q * 0.42, 0.02), { m: brick, k: 0.01 });
  s.meta.smoke = [x + t, y1 + 0.4, z];
};

export const MODELS: Record<string, () => Sculpt> = {
  // ------------------------------------------------------------------ Lanthorn
  house1: () => {
    // tall, timber-framed and leaning on its own reputation
    const s = mk(0.075, 9000);
    const w = P.woodDark;
    s.add(
      masonry(box([0, 1.05, 0], [1.75, 1.15, 1.5], 0.03), sides([0, 0, 0], 1.75, 1.5), 0.55, 0.31, 0.035, {
        gap: 0.06,
      }),
      { m: P.stoneWarm, k: 0.01 },
    );
    s.add(rough(box([0.05, 3.15, 0.12], [1.95, 1.05, 1.72], 0.03, rot(0, 0, 1.5)), 0.03, 3), { m: plaster, k: 0.01 });
    for (const z of [1.83, -1.6]) {
      for (const x of [-1.88, -0.75, 0.75, 1.92])
        s.add(beam([x, 2.1, z], [x + 0.03, 4.2, z], 0.085, 0.06), { m: w, k: 0.006 });
      for (const y of [2.14, 3.15, 4.16])
        s.add(beam([-1.95, y, z], [2.0, y + 0.06, z], 0.085, 0.06), { m: w, k: 0.006 });
      s.add(beam([-1.85, 2.2, z], [-0.8, 3.1, z], 0.06, 0.05), { m: w, k: 0.006 });
      s.add(beam([1.9, 2.2, z], [0.8, 3.1, z], 0.06, 0.05), { m: w, k: 0.006 });
    }
    for (const x of [-1.93, 2.02]) {
      for (const z of [-1.5, 0.1, 1.75]) s.add(beam([x, 2.1, z], [x, 4.2, z], 0.06, 0.085), { m: w, k: 0.006 });
      for (const y of [2.14, 3.15, 4.16]) s.add(beam([x, y, -1.6], [x, y, 1.85], 0.06, 0.085), { m: w, k: 0.006 });
    }
    for (let i = 0; i < 6; i++)
      s.add(beam([-1.6 + i * 0.65, 2.08, 1.3], [-1.6 + i * 0.65, 2.08, 1.95], 0.07), { m: w, k: 0.006 });
    s.add(
      extrude(
        [
          [-2.05, 4.05],
          [2.1, 4.05],
          [0.05, 6.2],
        ],
        [0, 0, 0.1],
        1.72,
      ),
      { m: plaster, k: 0.01 },
    );
    s.add(
      shingles(
        extrude(gable(2.45, 2.65, 3.95, 0.2), [0.04, 0, 0.1], 2.12, rot(0, 0, 1.5), 0.03),
        (x, _y, z) => [z, Math.abs(x) * 1.45],
        0.38,
        0.4,
        0.05,
      ),
      { m: slate, k: 0.01 },
    );
    s.add(beam([-0.0, 5.0, 2.12], [0.0, 6.5, 2.12], 0.07, 0.05), { m: w, k: 0.006 });
    s.add(cone([-0.02, 6.55, 2.1], [-0.02, 7.0, 2.1], 0.07, 0.02), { m: P.iron, k: 0.01 });
    door(s, [-0.65, 0.05, 1.5]);
    windowAt(s, [0.75, 1.25, 1.5], 0.32, 0.4);
    windowAt(s, [-0.0, 3.15, 1.84], 0.42, 0.42);
    windowAt(s, [1.35, 3.15, 1.84], 0.24, 0.36, 0, false);
    windowAt(s, [2.0, 3.15, 0.9], 0.36, 0.38, 90);
    windowAt(s, [0.02, 5.05, 1.83], 0.24, 0.3);
    chimney(s, -1.45, -0.8, 3.5, 6.9, 3);
    s.add(box([-0.65, 0.05, 1.8], [0.6, 0.1, 0.32], 0.02), { m: P.stone, k: 0.01 });
    s.add(limb([0.1, 1.95, 1.5], [0.1, 2.0, 2.0], 0.036), { m: P.iron, k: 0.006 });
    lampOn(s, [0.1, 1.7, 1.98], 1.1);
    s.paint(rough(ellipsoid([1.2, 0.1, 1.0], [1.3, 0.6, 1.2]), 0.3, 2), P.moss, 0.25);
    return s;
  },
  house2: () => {
    // stone and thatch, with next winter's coffins stacked by the wall
    const s = mk(0.075, 8200);
    s.add(
      masonry(box([0, 1.15, 0], [2.15, 1.25, 1.6], 0.05), sides([0, 0, 0], 2.15, 1.6), 0.6, 0.34, 0.045, {
        gap: 0.075,
        seed: 6,
      }),
      { m: P.stoneWarm, k: 0.01 },
    );
    s.add(
      extrude(
        [
          [-1.62, 2.3],
          [1.62, 2.3],
          [0, 4.1],
        ],
        [0, 0, 0],
        2.1,
        rot(0, 90, 0),
      ),
      { m: plaster, k: 0.01 },
    );
    const th = shingles(
      extrude(
        [
          [-2.2, 2.35],
          [-2.1, 2.0],
          [0, 3.95],
          [2.1, 2.0],
          [2.2, 2.35],
          [0.35, 4.5],
          [0, 4.62],
          [-0.35, 4.5],
        ],
        [0, 0, 0],
        2.55,
        rot(0, 90, 0),
        0.06,
      ),
      (x, _y, z) => [x, Math.abs(z) * 1.35],
      0.3,
      0.45,
      0.075,
    );
    s.add(rough(th, 0.03, 4), { m: thatch, k: 0.01 });
    for (let i = 0; i < 7; i++)
      s.add(limb([-2.4 + i * 0.8, 4.68, 0], [-2.1 + i * 0.8, 4.42, i % 2 ? 0.32 : -0.32], 0.045), {
        m: P.wood,
        k: 0.01,
      });
    s.add(limb([-2.6, 4.66, 0], [2.6, 4.66, 0], 0.06), { m: P.wood, k: 0.02 });
    door(s, [0.55, 0.05, 1.6], 0.48, 1.7);
    windowAt(s, [-0.75, 1.3, 1.6], 0.36, 0.36);
    windowAt(s, [1.6, 1.3, 1.6], 0.22, 0.32, 0, false);
    windowAt(s, [2.15, 1.35, 0.3], 0.34, 0.34, 90);
    chimney(s, -1.75, 0.0, 2.6, 5.6, -2, 0.42);
    for (let i = 0; i < 3; i++)
      s.add(
        planks(
          extrude(
            lid(0.36, 1.85),
            [-1.45 + i * 0.06, 0.05, 1.85 + i * 0.24],
            0.1,
            rot(-13 - i * 2, 0, 3 - i * 4),
            0.01,
          ),
          x => x,
          0.18,
          0.014,
        ),
        { m: i & 1 ? P.woodDark : P.wood, k: 0.004 },
      );
    s.add(limb([1.05, 1.95, 1.55], [1.05, 2.02, 2.05], 0.036), { m: P.iron, k: 0.006 });
    lampOn(s, [1.05, 1.72, 2.03], 1.1);
    s.add(box([0.55, 0.05, 1.88], [0.6, 0.1, 0.3], 0.02), { m: P.stone, k: 0.01 });
    s.paint(rough(ellipsoid([-1.0, 4.0, -0.4], [1.6, 0.9, 2.0]), 0.5, 1.6), P.moss, 0.3);
    s.add(rough(ellipsoid([1.95, 0.2, 1.9], [0.45, 0.35, 0.35]), 0.1, 5), { m: P.linenDirty, k: 0.02 });
    return s;
  },
  house3: () => {
    // the counting house: nobody counts anything there but candles
    const s = mk(0.075, 9000);
    const w = P.woodDark;
    s.add(
      masonry(box([0, 1.7, 0], [1.6, 1.8, 1.65], 0.04), sides([0, 0, 0], 1.6, 1.65), 0.6, 0.34, 0.04, {
        gap: 0.07,
        seed: 12,
      }),
      { m: P.stoneDark, k: 0.01 },
    );
    s.add(
      planks(box([0, 4.05, 0.1], [1.75, 0.72, 1.8], 0.03, rot(0, 0, -1.5)), (x, _y, z) => x + z, 0.26, 0.022),
      { m: P.wood, k: 0.01 },
    );
    for (const d of [-1, 1])
      for (const z of [-1.65, 1.85]) s.add(beam([d * 1.74, 3.3, z], [d * 1.74, 4.8, z], 0.09), { m: w, k: 0.006 });
    s.add(beam([-1.85, 3.38, 1.88], [1.85, 3.33, 1.88], 0.09), { m: w, k: 0.006 });
    s.add(
      extrude(
        [
          [-1.8, 4.6],
          [1.8, 4.6],
          [0, 6.75],
        ],
        [0, 0, 0.1],
        1.78,
      ),
      { m: P.wood, k: 0.01 },
    );
    s.add(
      shingles(
        extrude(gable(2.2, 2.7, 4.55, 0.2), [0, 0, 0.1], 2.15, rot(0, 0, -1.5), 0.03),
        (x, _y, z) => [z, Math.abs(x) * 1.6],
        0.36,
        0.4,
        0.05,
      ),
      { m: mat('54423a', { rough: 0.9, vary: 0.5, wear: 0.45 }), k: 0.01 },
    );
    s.add(
      masonry(box([1.55, 2.6, 1.35], [0.62, 2.75, 0.62], 0.04), sides([1.55, 0, 1.35], 1, 1), 0.44, 0.34, 0.035, {
        gap: 0.06,
      }),
      { m: P.stoneDark, k: 0.02 },
    );
    s.add(
      shingles(
        cone([1.55, 5.3, 1.35], [1.55, 7.35, 1.35], 0.98, 0.05, 0.02),
        (x, y, z) => [Math.atan2(x - 1.55, z - 1.35) * 0.7, -y],
        0.3,
        0.34,
        0.045,
      ),
      { m: slate, k: 0.02 },
    );
    s.add(limb([1.55, 7.2, 1.35], [1.55, 7.85, 1.35], 0.045), { m: P.iron, k: 0.01 });
    s.add(sphere([1.55, 7.6, 1.35], 0.11), { m: P.gold, k: 0.01 });
    door(s, [-0.45, 0.05, 1.65], 0.5, 1.85);
    windowAt(s, [-1.05, 2.6, 1.65], 0.24, 0.4);
    windowAt(s, [0.35, 2.6, 1.65], 0.24, 0.4);
    windowAt(s, [-0.35, 4.1, 1.9], 0.55, 0.34);
    windowAt(s, [1.55, 3.9, 1.98], 0.2, 0.5);
    windowAt(s, [2.18, 2.2, 1.35], 0.2, 0.45, 90);
    windowAt(s, [0, 5.4, 1.88], 0.26, 0.3, 0, false);
    windowAt(s, [1.6, 2.4, -0.4], 0.28, 0.42, 90);
    for (let i = 0; i < 3; i++)
      s.add(beam([-0.72 + i * 0.02, 5.2 + i * 0.19, 1.95], [0.72, 5.3 + i * 0.17, 1.95], 0.07, 0.026), {
        m: P.woodDark,
        k: 0.004,
      });
    s.add(box([-0.45, 0.05, 1.95], [0.72, 0.1, 0.36], 0.02), { m: P.stone, k: 0.01 });
    s.add(limb([0.25, 2.0, 1.6], [0.25, 2.06, 2.1], 0.036), { m: P.iron, k: 0.006 });
    lampOn(s, [0.25, 1.76, 2.08], 1.1);
    chimney(s, -1.2, -0.95, 4.4, 7.1, 2);
    s.paint(rough(ellipsoid([-1.4, 0.1, 1], [1.2, 0.7, 1.4]), 0.35, 2), P.moss, 0.25);
    return s;
  },
  forge1: () => {
    // where Dunstan casts bells, and lately blades
    const s = mk(0.065, 9000);
    const w = P.woodDark;
    for (const x of [-1.75, 1.75])
      for (const z of [-1.3, 1.35]) {
        s.add(
          planks(beam([x, -0.1, z], [x, 2.55, z], 0.12), (a, _b, c) => a + c, 0.2, 0.014),
          { m: w, k: 0.01 },
        );
        s.add(beam([x, 1.9, z], [x * 0.7, 2.5, z], 0.065), { m: w, k: 0.01 });
        s.add(rock([x, 0.05, z], [0.26, 0.2, 0.26], x + z), { m: P.stoneDark, k: 0.02 });
      }
    for (const z of [-1.3, 1.35]) s.add(beam([-2.0, 2.6, z], [2.0, 2.6, z], 0.12), { m: w, k: 0.01 });
    s.add(
      shingles(
        extrude(gable(2.0, 1.25, 2.6, 0.14), [0, 0, 0.0], 2.2, rot(0, 90, 0), 0.03),
        (x, _y, z) => [x, Math.abs(z) * 1.2],
        0.42,
        0.38,
        0.045,
      ),
      { m: slate, k: 0.01 },
    );
    s.add(
      masonry(
        box([-1.05, 0.75, -1.0], [0.85, 0.85, 0.62], 0.03),
        sides([-1.05, 0, -1.0], 0.85, 0.62),
        0.4,
        0.22,
        0.03,
        { gap: 0.05 },
      ),
      { m: brick, k: 0.01 },
    );
    s.add(
      masonry(box([-1.05, 2.9, -1.2], [0.5, 1.9, 0.4], 0.03), sides([-1.05, 0, -1.2], 0.5, 0.4), 0.4, 0.22, 0.03, {
        gap: 0.05,
      }),
      { m: brick, k: 0.02 },
    );
    s.add(box([-1.05, 4.8, -1.2], [0.62, 0.09, 0.52], 0.02), { m: P.stoneDark, k: 0.01 });
    s.meta.smoke = [-1.05, 4.95, -1.2];
    s.sub(union(box([-1.05, 0.75, -0.42], [0.42, 0.28, 0.4], 0.03), sphere([-1.05, 0.98, -0.42], 0.42)), {
      m: mat('ff7a24', { rough: 1, glow: 0.95, vary: 0.4, wear: 0 }),
      k: 0.02,
    });
    s.add(rough(ellipsoid([-1.05, 0.52, -0.5], [0.4, 0.12, 0.25]), 0.08, 9), { m: P.ember, k: 0.01 });
    s.meta.fire = [[-1.05, 0.58, -0.42, 0.42]];
    s.add(rough(cone([0.55, -0.05, 0.35], [0.55, 0.5, 0.35], 0.26, 0.24, 0.02), 0.03, 6), { m: P.bark, k: 0.01 });
    s.add(
      union(
        box([0.55, 0.62, 0.35], [0.24, 0.07, 0.13], 0.02),
        box([0.55, 0.8, 0.35], [0.36, 0.1, 0.13], 0.02),
        box([0.55, 0.7, 0.35], [0.15, 0.12, 0.09], 0.02),
      ),
      { m: P.iron, k: 0.02 },
    );
    s.add(cone([0.9, 0.82, 0.35], [1.2, 0.86, 0.35], 0.09, 0.02), { m: P.iron, k: 0.02 });
    s.add(limb([0.42, 0.93, 0.35], [0.72, 0.97, 0.52], 0.03), { m: P.wood, k: 0.004 });
    s.add(box([0.38, 0.95, 0.32], [0.06, 0.06, 0.09], 0.01, rot(0, 30, 0)), { m: P.steelDark, k: 0.004 });
    {
      const q = 0.78,
        c: V3 = [1.05, 1.0, -0.65];
      s.add(
        cut(
          lathe(
            [
              [0, 0.98 * q],
              [0.2 * q, 0.97 * q],
              [0.34 * q, 0.86 * q],
              [0.41 * q, 0.62 * q],
              [0.47 * q, 0.34 * q],
              [0.6 * q, 0.1 * q],
              [0.71 * q, 0],
              [0.7 * q, -0.05 * q],
              [0, -0.05 * q],
            ],
            c,
          ),
          lathe(
            [
              [0, 0.8 * q],
              [0.3 * q, 0.6 * q],
              [0.4 * q, 0.28 * q],
              [0.6 * q, -0.08 * q],
              [0, -0.08 * q],
            ],
            c,
          ),
        ),
        { m: P.bronze, k: 0.006 },
      );
      for (const [y, r] of [
        [0.09, 0.62],
        [0.7, 0.4],
      ])
        s.add(torus(add(c, [0, y * q, 0]), r * q, 0.034), { m: P.gold, k: 0.006 });
      for (let i = 0; i < 9; i++)
        s.add(torus(add(c, [0, q + 0.06 + i * 0.09, 0]), 0.045, 0.02, rot(90, i & 1 ? 90 : 0, 0)), {
          m: P.iron,
          k: 0.002,
        });
    }
    s.add(
      planks(
        cone([-0.2, 0, 1.0], [-0.2, 0.62, 1.0], 0.25, 0.28, 0.02),
        (x, _y, z) => Math.atan2(x + 0.2, z - 1) * 0.28,
        0.12,
        0.014,
      ),
      { m: P.wood, k: 0.006 },
    );
    for (const y of [0.15, 0.5]) s.add(torus([-0.2, y, 1.0], 0.28, 0.024), { m: P.iron, k: 0.004 });
    s.paint(cone([-0.2, 0.58, 1.0], [-0.2, 0.68, 1.0], 0.23, 0.23), INK, 0.01);
    s.add(box([1.55, 0.5, 0.9], [0.32, 0.05, 0.5], 0.01), { m: P.wood, k: 0.004 });
    for (const z of [0.5, 1.3]) s.add(beam([1.55, 0, z], [1.55, 0.5, z], 0.05), { m: w, k: 0.004 });
    for (let i = 0; i < 4; i++)
      s.add(limb([1.4 + i * 0.09, 0.58, 0.55], [1.42 + i * 0.09, 0.58, 1.2], 0.03), {
        m: i & 1 ? P.steel : P.rust,
        k: 0.003,
      });
    lampOn(s, [0.3, 2.1, 1.35], 1.1);
    return s;
  },
  chapel1: () => {
    // Sister Agnes took the pews out and put beds in
    const s = mk(0.08, 9800);
    s.add(
      masonry(box([0, 1.6, -0.2], [1.75, 1.7, 2.2], 0.04), sides([0, 0, -0.2], 1.75, 2.2), 0.66, 0.38, 0.045, {
        gap: 0.08,
        seed: 4,
      }),
      { m: P.stone, k: 0.01 },
    );
    s.add(
      masonry(
        extrude(
          [
            [-1.75, 3.2],
            [1.75, 3.2],
            [0, 5.5],
          ],
          [0, 0, -0.2],
          2.15,
          undefined,
          0.03,
        ),
        XY,
        0.66,
        0.38,
        0.03,
        { gap: 0.07 },
      ),
      { m: P.stone, k: 0.01 },
    );
    s.add(
      shingles(
        extrude(gable(2.15, 2.75, 3.15, 0.18), [0, 0, -0.35], 2.1, undefined, 0.03),
        (x, _y, z) => [z, Math.abs(x) * 1.6],
        0.4,
        0.42,
        0.05,
      ),
      { m: slate, k: 0.01 },
    );
    for (const d of [-1, 1])
      for (const z of [-1.8, -0.2, 1.75]) {
        s.add(
          masonry(box([d * 1.95, 1.05, z], [0.24, 1.2, 0.2], 0.03), sides([d * 1.95, 0, z], 1, 1), 0.4, 0.38, 0.03),
          { m: P.stoneDark, k: 0.02 },
        );
        s.add(
          extrude(
            [
              [-0.26, 2.2],
              [0.26, 2.2],
              [d * -0.26, 2.75],
            ],
            [d * 1.95, 0, z],
            0.2,
          ),
          { m: P.stoneDark, k: 0.02 },
        );
      }
    s.sub(extrude(ogive(0.62, 0, 1.4, 2.2), [0, 0.05, 2.0], 0.22), { m: carved, k: 0.02 });
    s.add(
      planks(extrude(ogive(0.5, 0, 1.35, 2.05), [0, 0.08, 1.88], 0.05), x => x, 0.2, 0.014),
      { m: P.wood, k: 0.004 },
    );
    s.add(box([0, 1.1, 1.95], [0.03, 1.0, 0.03], 0.006), { m: P.iron, k: 0.003 });
    s.add(torus([0, 3.55, 2.02], 0.62, 0.09, rot(90, 0, 0)), { m: P.stoneWarm, k: 0.02 });
    s.sub(cone([0, 3.55, 1.9], [0, 3.55, 2.2], 0.55, 0.55), { m: INK, k: 0.01 });
    s.add(cone([0, 3.55, 1.9], [0, 3.55, 1.96], 0.53, 0.53), { m: glassW, k: 0 });
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      s.add(limb([0, 3.55, 1.99], [Math.cos(a) * 0.56, 3.55 + Math.sin(a) * 0.56, 1.99], 0.036), {
        m: P.stoneWarm,
        k: 0.01,
      });
    }
    s.add(sphere([0, 3.55, 1.99], 0.12), { m: P.stoneWarm, k: 0.02 });
    for (const d of [-1, 1])
      for (const z of [-1.0, 0.78]) {
        s.sub(extrude(ogive(0.27, 0.9, 1.9, 2.5), [d * 1.75, 0, z], 0.16, rot(0, 90, 0)), { m: INK, k: 0.01 });
        s.add(extrude(ogive(0.24, 0.92, 1.88, 2.45), [d * 1.68, 0, z], 0.03, rot(0, 90, 0)), { m: glassW, k: 0 });
        s.add(limb([d * 1.74, 0.9, z], [d * 1.74, 2.5, z], 0.034), { m: P.stoneDark, k: 0.004 });
      }
    s.add(
      masonry(
        extrude(
          [
            [-0.52, 5.2],
            [0.52, 5.2],
            [0.45, 6.5],
            [-0.45, 6.5],
          ],
          [0, 0, 1.3],
          0.3,
          undefined,
          0.02,
        ),
        sides([0, 0, 1.3], 0.5, 0.3),
        0.36,
        0.26,
        0.025,
      ),
      { m: P.stone, k: 0.02 },
    );
    s.sub(extrude(ogive(0.24, 5.35, 5.8, 6.15), [0, 0, 1.3], 0.5), { m: INK, k: 0.01 });
    s.add(
      lathe(
        [
          [0, 5.95],
          [0.1, 5.92],
          [0.13, 5.7],
          [0.21, 5.5],
          [0, 5.5],
        ],
        [0, 0, 1.3],
      ),
      { m: P.bronze, k: 0.004 },
    );
    s.add(
      extrude(
        [
          [-0.62, 6.48],
          [0.62, 6.48],
          [0, 7.15],
        ],
        [0, 0, 1.3],
        0.4,
        undefined,
        0.02,
      ),
      { m: slate, k: 0.01 },
    );
    s.add(limb([0, 7.1, 1.3], [0, 7.7, 1.3], 0.04), { m: P.iron, k: 0.01 });
    s.add(limb([-0.2, 7.42, 1.3], [0.2, 7.42, 1.3], 0.036), { m: P.iron, k: 0.01 });
    s.add(box([0, 0.0, 2.3], [0.95, 0.12, 0.42], 0.03), { m: P.stoneDark, k: 0.01 });
    for (const [x, z, h] of [
      [-0.8, 2.35, 0.24],
      [-0.68, 2.5, 0.15],
      [0.8, 2.38, 0.28],
      [0.68, 2.55, 0.13],
    ])
      cand(s, [x, 0.1, z], h, 0.065);
    lampOn(s, [0.95, 1.9, 2.25], 1.2);
    s.add(limb([0.95, 2.1, 2.0], [0.95, 2.14, 2.3], 0.036), { m: P.iron, k: 0.006 });
    s.paint(rough(ellipsoid([-1.2, 4.3, -1], [1.2, 1.1, 1.6]), 0.5, 1.6), P.moss, 0.3);
    s.paint(rough(ellipsoid([1.6, 0.1, 1.2], [1.0, 0.8, 1.6]), 0.4, 2), P.moss, 0.25);
    return s;
  },
  stall1: () => {
    // leeches, linen, and a sign that says NOT TODAY
    const s = mk(0.045, 5600);
    const w = P.woodDark;
    s.add(
      planks(box([0, 0.82, 0.25], [1.15, 0.045, 0.42], 0.01), (_x, _y, z) => z, 0.2, 0.012),
      { m: P.wood, k: 0.004 },
    );
    s.add(
      planks(box([0, 0.42, 0.52], [1.1, 0.4, 0.04], 0.01), x => x, 0.24, 0.014),
      { m: w, k: 0.004 },
    );
    for (const x of [-1.1, 1.1])
      for (const z of [-0.5, 0.6]) s.add(beam([x, 0, z], [x, z > 0 ? 1.95 : 2.35, z], 0.055), { m: w, k: 0.006 });
    s.add(R.folds(box([0, 2.2, 0.08], [1.3, 0.062, 0.85], 0.02, rot(19, 0, 0)), 5, 0.02), { m: P.linenDirty, k: 0.01 });
    for (let i = 0; i < 4; i++) s.paint(box([-1.0 + i * 0.66, 2.2, 0.1], [0.14, 0.5, 1.2]), P.teal, 0.02);
    for (let i = 0; i < 9; i++)
      s.add(ellipsoid([-1.2 + i * 0.3, 1.86 - (i & 1) * 0.02, 0.92], [0.15, 0.12, 0.05]), {
        m: i & 1 ? P.teal : P.linenDirty,
        k: 0.01,
      });
    const jar = (x: number, z: number, q: number, m: Mat) => {
      s.add(cone([x, 0.87, z], [x, 0.87 + 0.26 * q, z], 0.09 * q, 0.085 * q, 0.02), { m, k: 0.004 });
      s.add(cone([x, 0.87 + 0.26 * q, z], [x, 0.87 + 0.32 * q, z], 0.075 * q, 0.075 * q, 0.01), {
        m: P.linen,
        k: 0.004,
      });
    };
    const g1 = mat('6f8a6a', { rough: 0.15, vary: 0.4, wear: 0.1, glow: 0.12 }),
      g2 = mat('7a2c24', { rough: 0.15, vary: 0.4, wear: 0.1, glow: 0.12 });
    [
      [-0.95, 0.15, 1, g1],
      [-0.72, 0.32, 0.8, g2],
      [-0.5, 0.12, 1.15, g1],
      [-0.28, 0.35, 0.75, g1],
      [0.75, 0.2, 1.1, g2],
      [0.97, 0.36, 0.8, g1],
    ].forEach(([x, z, q, m]) => jar(x as number, z as number, q as number, m as Mat));
    s.add(R.folds(box([0.25, 0.92, 0.25], [0.26, 0.06, 0.2], 0.03), 5, 0.014), { m: P.linen, k: 0.006 });
    s.add(box([-0.0, 1.55, -0.52], [1.05, 0.03, 0.16], 0.006), { m: P.wood, k: 0.004 });
    for (let i = 0; i < 7; i++)
      s.add(cone([-0.9 + i * 0.3, 1.58, -0.5], [-0.9 + i * 0.3, 1.74 + (i % 3) * 0.05, -0.5], 0.07, 0.055, 0.02), {
        m: [g1, g2, P.bronze, P.boneOld][i % 4],
        k: 0.004,
      });
    s.add(
      planks(box([0.62, 0.45, 0.6], [0.34, 0.16, 0.025], 0.006, rot(0, 0, -5)), (_x, y) => y, 0.2, 0.008),
      { m: P.linen, k: 0.004 },
    );
    for (let i = 0; i < 2; i++) s.paint(box([0.62, 0.5 - i * 0.12, 0.63], [0.24, 0.026, 0.03]), INK, 0.006);
    lampOn(s, [-1.1, 1.66, 0.78], 1.0);
    return s;
  },
  stall2: () => {
    // curiosities, all of them genuine, none of them his
    const s = mk(0.045, 5800);
    const w = P.woodDark;
    s.add(
      planks(box([0, 0.82, 0.25], [1.2, 0.045, 0.45], 0.01), (_x, _y, z) => z, 0.2, 0.012),
      { m: P.wood, k: 0.004 },
    );
    s.add(R.folds(box([0, 0.42, 0.62], [1.18, 0.42, 0.05], 0.02), 17, 0.02), {
      m: mat('4e2348', { rough: 0.95, vary: 0.35, wear: 0.35 }),
      k: 0.006,
    });
    for (const x of [-1.15, 1.15])
      for (const z of [-0.5, 0.62]) s.add(beam([x, 0, z], [x, 2.15, z], 0.055), { m: w, k: 0.006 });
    s.add(R.folds(cone([0, 2.05, 0.05], [0, 3.0, 0.05], 1.65, 0.12, 0.03), 14, 0.05), {
      m: mat('5c2550', { rough: 0.95, vary: 0.35, wear: 0.35 }),
      k: 0.01,
    });
    for (let i = 0; i < 7; i++) {
      const a = i * 0.898;
      s.paint(limb([0, 3.1, 0.05], [Math.cos(a) * 1.9, 1.9, 0.05 + Math.sin(a) * 1.9], 0.05, 0.42), P.ochre, 0.02);
    }
    s.add(sphere([0, 3.08, 0.05], 0.12), { m: P.gold, k: 0.01 });
    s.add(limb([0, 3.1, 0.05], [0, 3.45, 0.05], 0.034), { m: P.gold, k: 0.01 });
    s.add(sphere([0, 3.5, 0.05], 0.07), { m: P.gold, k: 0.01 });
    skullAt(s, [-0.85, 0.98, 0.25], 1.3, 0.2, P.bone);
    s.add(
      R.horn(
        [-0.85, 1.06, 0.2],
        [
          [-0.98, 1.24, 0.2],
          [-1.05, 1.4, 0.26],
        ],
        0.036,
        0.018,
      ),
      { m: P.boneOld, k: 0.006 },
    );
    s.add(sphere([-0.42, 1.0, 0.3], 0.13), { m: mat('8fd8ff', { rough: 0.08, glow: 0.5, vary: 0.3, wear: 0 }), k: 0 });
    s.add(cone([-0.42, 0.86, 0.3], [-0.42, 0.92, 0.3], 0.12, 0.08, 0.01), { m: P.bronze, k: 0.006 });
    s.add(box([0.05, 0.96, 0.28], [0.2, 0.1, 0.14], 0.02), { m: P.gold, k: 0.004 });
    s.add(cone([-0.1, 1.05, 0.28], [0.2, 1.05, 0.28], 0.1, 0.1, 0.01), { m: P.red, k: 0.004 });
    s.add(limb([0.5, 0.88, 0.35], [0.95, 0.9, 0.15], 0.03), { m: P.steel, k: 0.004 });
    s.add(limb([0.58, 0.9, 0.24], [0.66, 0.9, 0.42], 0.028), { m: P.gold, k: 0.004 });
    s.add(
      lathe(
        [
          [0, 0.87],
          [0.08, 0.87],
          [0.03, 0.95],
          [0.1, 1.08],
          [0, 1.08],
        ],
        [0.95, 0, 0.42],
      ),
      { m: P.gold, k: 0.004 },
    );
    s.add(box([0, 1.5, -0.52], [1.1, 0.03, 0.16], 0.006), { m: P.wood, k: 0.004 });
    for (let i = 0; i < 3; i++)
      skullAt(s, [-0.8 + i * 0.32, 1.63, -0.48], 1.15, 0.3 - i * 0.3, i === 1 ? P.gold : P.boneOld);
    s.add(sphere([0.4, 1.66, -0.48], 0.13), { m: P.bronze, k: 0.01 });
    s.add(torus([0.4, 1.66, -0.48], 0.17, 0.022, rot(30, 0, 20)), { m: P.gold, k: 0.004 });
    s.add(ellipsoid([0.85, 1.68, -0.48], [0.1, 0.15, 0.1]), { m: P.teal, k: 0.01 });
    for (let i = 0; i < 5; i++) {
      const x = -0.95 + i * 0.47;
      s.add(limb([x, 2.08, 0.72], [x, 1.82 - (i % 2) * 0.1, 0.74], 0.018), { m: rope, k: 0.003 });
      s.add(i % 2 ? sphere([x, 1.68, 0.74], 0.075) : ellipsoid([x, 1.75, 0.74], [0.05, 0.1, 0.05]), {
        m: i % 2 ? P.bone : P.gold,
        k: 0.004,
      });
    }
    lampOn(s, [1.15, 1.75, 0.86], 1.0);
    return s;
  },
};

// -------------------------------------------------------------------- dungeon walls
// Every module's face sits on z = 0 looking +z; its bulk runs back into the rock. Two units wide, one for fillers.
const H = 3.2,
  LOW = 0.85;
type Kit = { m: Mat; m2: Mat; bw: number; bh: number; trim: Mat };
const KITS: Record<string, Kit> = {
  crypt: { m: brick, m2: P.stoneDark, bw: 0.5, bh: 0.27, trim: P.stoneWarm },
  abbey: { m: cold, m2: P.stoneDark, bw: 0.72, bh: 0.4, trim: P.stone },
};
function base(s: Sculpt, k: Kit, w: number, seed: number, top = H) {
  s.add(
    masonry(box([0, top / 2 - 0.1, -0.35], [w, top / 2 + 0.1, 0.35], 0.012), XY, k.bw, k.bh, 0.03, {
      gap: 0.055,
      seed,
      jit: 0.9,
    }),
    { m: k.m, k: 0.006 },
  );
  s.add(rough(box([0, 0.12, 0.02], [w, 0.2, 0.12], 0.03), 0.012, 5, seed), { m: k.m2, k: 0.015 });
}
function wallTall(st: 'crypt' | 'abbey', kind: string): Sculpt {
  const k = KITS[st];
  const w = kind === 's' ? 0.505 : 1.005;
  const s = mk(0.058, kind === 's' ? 1200 : 2600);
  base(s, k, w, kind.charCodeAt(0));
  s.add(rough(box([0, H - 0.08, -0.28], [w, 0.12, 0.45], 0.03), 0.015, 4, kind.charCodeAt(0)), { m: k.m2, k: 0.01 });
  if (st === 'crypt') {
    if (kind === 'a' || kind === 's') {
      s.sub(box([0, 2.5, 0.02], [w * 1.2, 0.17, 0.12], 0.02), { m: carved, k: 0.02 });
      const n = kind === 's' ? 3 : 6;
      for (let i = 0; i < n; i++)
        skullAt(
          s,
          [-w + (i + 0.5) * ((w * 2) / n), 2.45, -0.03],
          1.55,
          ((i % 3) - 1) * 0.25,
          i % 3 ? P.boneOld : P.bone,
          0.05,
        );
      s.add(box([0, 2.27, 0.05], [w, 0.05, 0.09], 0.015), { m: k.m2, k: 0.006 });
    }
    if (kind === 'b')
      for (const y of [0.78, 1.72]) {
        s.sub(box([0, y, -0.05], [0.8, 0.31, 0.32], 0.06), { m: INK, k: 0.03 });
        s.add(box([0, y - 0.33, 0.02], [0.88, 0.055, 0.12], 0.015), { m: k.trim, k: 0.008 });
        if (y < 1) {
          skullAt(s, [-0.58, y - 0.17, -0.04], 1.35, 0.7, P.boneOld, -0.3);
          s.add(longbone([-0.35, y - 0.24, -0.02], [0.15, y - 0.24, -0.08], 0.036), { m: P.boneOld, k: 0.006 });
          s.add(longbone([0.05, y - 0.23, 0.0], [0.6, y - 0.24, -0.06], 0.036), { m: P.boneOld, k: 0.006 });
        } else {
          s.add(R.folds(ellipsoid([0.02, y - 0.14, -0.1], [0.68, 0.14, 0.18]), 5, 0.02), { m: P.linenDirty, k: 0.01 });
          s.add(limb([0.3, y - 0.1, 0.05], [0.42, y - 0.42, 0.12], 0.045, 0.03), { m: P.dead, k: 0.01 });
        }
      }
    if (kind === 'c') {
      s.add(masonry(box([0, H / 2, 0.06], [0.26, H / 2, 0.16], 0.03), XY, 0.52, 0.4, 0.02, { seed: 3 }), {
        m: k.trim,
        k: 0.01,
      });
      s.add(box([0, 2.62, 0.1], [0.36, 0.1, 0.22], 0.03), { m: k.m2, k: 0.01 });
      skullAt(s, [0, 2.15, 0.2], 2.4, 0, P.stoneWarm);
      s.both(d => {
        s.add(
          tube(
            [
              [d * 0.12, 2.05, 0.2],
              [d * 0.36, 2.25, 0.12],
              [d * 0.62, 2.0, 0.06],
            ],
            [0.05, 0.07, 0.036],
          ),
          { m: P.stoneWarm, k: 0.02 },
        );
      });
      s.both(d => cand(s, [d * 0.42, 0.3, 0.05], 0.16, 0.05));
    }
  } else {
    if (kind === 'a') {
      s.sub(extrude(ogive(0.62, 0.42, 1.75, 2.62), [0, 0, 0.02], 0.15), { m: carved, k: 0.03 });
      s.add(
        cut(
          extrude(ogive(0.76, 0.36, 1.78, 2.78), [0, 0, 0.02], 0.1),
          extrude(ogive(0.62, 0.0, 1.75, 2.62), [0, 0, 0], 0.4),
        ),
        { m: k.trim, k: 0.01 },
      );
      s.add(limb([0, 0.45, -0.08], [0, 2.0, -0.08], 0.052), { m: k.trim, k: 0.01 });
      s.both(d =>
        s.add(
          tube(
            [
              [0, 1.85, -0.08],
              [d * 0.24, 2.2, -0.08],
              [d * 0.52, 1.8, -0.08],
            ],
            [0.045, 0.045, 0.045],
          ),
          { m: k.trim, k: 0.01 },
        ),
      );
    }
    if (kind === 'b') {
      s.sub(extrude(ogive(0.55, 0.85, 1.9, 2.7), [0, 0, 0], 0.32), { m: INK, k: 0.03 });
      s.add(extrude(ogive(0.58, 0.82, 1.9, 2.74), [0, 0, -0.21], 0.07), {
        m: mat('8fbcff', { rough: 0.5, glow: 0.8, vary: 0.5, wear: 0 }),
        k: 0,
      });
      s.add(
        cut(
          extrude(ogive(0.7, 0.74, 1.93, 2.88), [0, 0, 0.03], 0.1),
          extrude(ogive(0.55, 0.85, 1.9, 2.7), [0, 0, 0], 0.4),
        ),
        { m: k.trim, k: 0.01 },
      );
      s.add(limb([0, 0.85, -0.12], [0, 2.2, -0.12], 0.045), { m: k.trim, k: 0.01 });
      s.add(torus([0, 2.32, -0.12], 0.17, 0.042, rot(90, 0, 0)), { m: k.trim, k: 0.01 });
      s.both(d =>
        s.add(
          tube(
            [
              [0, 1.9, -0.12],
              [d * 0.22, 2.12, -0.12],
              [d * 0.46, 1.8, -0.12],
            ],
            [0.036, 0.036, 0.036],
          ),
          { m: k.trim, k: 0.01 },
        ),
      );
      s.add(box([0, 0.76, 0.08], [0.78, 0.055, 0.12], 0.02), { m: k.trim, k: 0.008 });
      s.meta.window = true;
    }
    if (kind === 'c') {
      s.add(cone([0, 0.2, 0.08], [0, 2.7, 0.08], 0.14, 0.13, 0.01), { m: k.trim, k: 0.02 });
      s.both(d => s.add(limb([d * 0.17, 0.25, 0.04], [d * 0.17, 2.7, 0.04], 0.065), { m: k.trim, k: 0.01 }));
      for (const y of [0.4, 1.6, 2.65]) s.add(box([0, y, 0.08], [0.27, 0.055, 0.19], 0.02), { m: k.trim, k: 0.01 });
      s.add(ellipsoid([0, 2.88, 0.12], [0.3, 0.17, 0.2]), { m: k.trim, k: 0.03 });
      skullAt(s, [0, 2.86, 0.27], 1.4, 0, P.stoneWarm);
    }
    s.paint(rough(box([0, 0.2, 0], [2, 0.62, 1]), 0.3, 2.5, kind.charCodeAt(0)), tide, 0.22);
    for (let i = 0; i < (kind === 's' ? 2 : 4); i++) {
      const x = -w + 0.2 + i * 0.5;
      s.paint(rough(limb([x, 3.1, 0.05], [x + 0.05, 1.7 - (i % 3) * 0.5, 0.05], 0.09, 0.05), 0.08, 5), tide, 0.07);
    }
  }
  s.meta.wall = true;
  return s;
}
function wallLow(st: 'crypt' | 'abbey', w: number): Sculpt {
  const k = KITS[st];
  const s = mk(0.055, w > 0.6 ? 1300 : 700);
  const h = LOW;
  s.add(
    cut(
      masonry(
        box([0, h / 2 - 0.1, -0.5], [w + 0.005, h / 2 + 0.12, 0.5], 0.02),
        sides([0, 0, -0.5], 99, 0.5),
        k.bw,
        k.bh,
        0.03,
        { gap: 0.055, seed: w * 10 },
      ),
      rough(box([0, h + 0.5, -0.5], [2, 0.5, 2]), 0.16, 2.6, w * 7),
    ),
    { m: k.m, k: 0.006 },
  );
  for (let i = 0; i < (w > 0.6 ? 5 : 2); i++)
    s.add(
      rough(
        box(
          [-w * 0.8 + i * w * 0.42, h - 0.02 + (i % 2) * 0.05, -0.5 + ((i * 0.37) % 0.5) - 0.2],
          [0.17, 0.1, 0.13],
          0.03,
          rot(i * 7, i * 37, 5),
        ),
        0.03,
        5,
        i,
      ),
      { m: i % 2 ? k.m2 : k.m, k: 0.01 },
    );
  s.paint(rough(box([0, 0, -0.5], [2, 0.25, 2]), 0.2, 3), st === 'abbey' ? tide : soil, 0.12);
  s.meta.wall = true;
  return s;
}
function post(st: 'crypt' | 'abbey', low: boolean): Sculpt {
  const k = KITS[st];
  const s = mk(0.05, low ? 600 : 1300);
  const h = low ? LOW + 0.05 : H + 0.06;
  s.add(
    low
      ? cut(
          masonry(box([0, h / 2 - 0.1, 0], [0.27, h / 2 + 0.1, 0.27], 0.03), sides([0, 0, 0], 1, 1), 0.54, 0.4, 0.02, {
            seed: 5,
          }),
          rough(box([0, h + 0.4, 0], [1, 0.4, 1]), 0.14, 3),
        )
      : masonry(box([0, h / 2 - 0.1, 0], [0.27, h / 2 + 0.1, 0.27], 0.03), sides([0, 0, 0], 1, 1), 0.54, 0.4, 0.02, {
          seed: 5,
        }),
    { m: k.trim, k: 0.01 },
  );
  s.add(box([0, 0.12, 0], [0.34, 0.2, 0.34], 0.03), { m: k.m2, k: 0.01 });
  if (!low) {
    s.add(box([0, H - 0.06, 0], [0.36, 0.13, 0.36], 0.03), { m: k.m2, k: 0.01 });
    if (st === 'crypt')
      for (let i = 0; i < 4; i++)
        skullAt(s, [Math.sin(i * 1.571) * 0.27, 2.75, Math.cos(i * 1.571) * 0.27], 1.5, i * 1.571, P.boneOld);
  }
  if (st === 'abbey') s.paint(rough(box([0, 0.2, 0], [1, 0.55, 1]), 0.3, 2.5), tide, 0.2);
  s.meta.wall = true;
  return s;
}
function barrowWall(kind: string): Sculpt {
  const n = kind === 's' ? 1 : 2;
  const w = n === 1 ? 0.505 : 1.005;
  const s = mk(0.062, n === 1 ? 1100 : 2300);
  const r = rng(kind.charCodeAt(0) * 3);
  s.add(
    masonry(box([0, H / 2 - 0.1, -0.45], [w, H / 2 + 0.1, 0.3], 0.02), XY, 0.42, 0.13, 0.035, {
      gap: 0.035,
      seed: kind.charCodeAt(0),
      jit: 1.3,
    }),
    { m: P.stoneDark, k: 0.01 },
  );
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : -0.5 + i * 1.0 + (r() - 0.5) * 0.1;
    const h = 2.15 + r() * 0.35;
    s.add(
      rock([x, h * 0.42, -0.06], [0.52, h * 0.64, 0.3], 100 + i * 7 + kind.charCodeAt(0), { strata: 0.015, freq: 1.3 }),
      { m: basalt, k: 0.02 },
    );
  }
  for (let i = 0; i < 3; i++)
    s.add(rough(box([0, 2.68 + i * 0.19, -0.15 + i * 0.04], [w, 0.085, 0.3 - i * 0.04], 0.02), 0.03, 4, i), {
      m: i & 1 ? basalt : P.stoneDark,
      k: 0.01,
    });
  if (kind === 'b')
    s.sub(
      tube(
        Array.from({ length: 14 }, (_, i) => {
          const a = i * 0.98,
            q = 0.05 + i * 0.034;
          return [-0.48 + Math.cos(a) * q, 1.35 + Math.sin(a) * q, 0.25] as V3;
        }),
        [0.045],
        4,
      ),
      { m: goldglow, k: 0.015 },
    );
  if (kind === 'c') {
    for (let i = 0; i < 4; i++)
      s.add(
        tube(
          [
            [-0.8 + i * 0.5, 3.1, 0.05],
            [-0.7 + i * 0.45, 2.2, 0.26],
            [-0.85 + i * 0.55, 1.2 - (i % 2) * 0.5, 0.22],
            [-0.7 + i * 0.5, 0.5 - (i % 2) * 0.3, 0.28],
          ],
          [0.07, 0.055, 0.045, 0.03],
        ),
        { m: P.root, k: 0.02 },
      );
    s.sub(limb([0.5, 0.7, 0.26], [0.5, 1.8, 0.24], 0.045), { m: goldglow, k: 0.01 });
    for (let i = 0; i < 4; i++)
      s.sub(limb([0.5, 0.85 + i * 0.27, 0.26], [0.5 + (i & 1 ? 0.2 : -0.2), 0.95 + i * 0.27, 0.24], 0.04), {
        m: goldglow,
        k: 0.01,
      });
  }
  s.meta.wall = true;
  return s;
}
function barrowLow(w: number): Sculpt {
  const s = mk(0.055, w > 0.6 ? 1200 : 700);
  s.add(
    cut(
      masonry(
        box([0, LOW / 2 - 0.1, -0.5], [w + 0.005, LOW / 2 + 0.12, 0.5], 0.02),
        sides([0, 0, -0.5], 99, 0.5),
        0.42,
        0.13,
        0.035,
        { gap: 0.035, jit: 1.3 },
      ),
      rough(box([0, LOW + 0.5, -0.5], [2, 0.5, 2]), 0.2, 2.4, w * 9),
    ),
    { m: P.stoneDark, k: 0.01 },
  );
  for (let i = 0; i < (w > 0.6 ? 3 : 1); i++)
    s.add(rock([-w * 0.6 + i * 0.6, LOW - 0.02, -0.5], [0.3, 0.13, 0.28], 40 + i), { m: basalt, k: 0.01 });
  s.meta.wall = true;
  return s;
}
function barrowPost(low: boolean): Sculpt {
  const s = mk(0.055, low ? 600 : 1200);
  s.add(
    rock([0, (low ? LOW : H) * 0.44, 0], [0.38, (low ? LOW : H) * 0.72, 0.38], low ? 91 : 92, {
      strata: 0.015,
      freq: 1.2,
    }),
    { m: basalt, k: 0.01 },
  );
  if (!low)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571;
      s.sub(limb([Math.sin(a) * 0.33, 1.0, Math.cos(a) * 0.33], [Math.sin(a) * 0.3, 2.1, Math.cos(a) * 0.3], 0.045), {
        m: goldglow,
        k: 0.01,
      });
    }
  s.meta.wall = true;
  return s;
}
for (const st of ['crypt', 'abbey'] as const) {
  for (const k of ['a', 'b', 'c', 's']) MODELS[`wall_${st}_${k}`] = () => wallTall(st, k);
  MODELS[`wall_${st}_low`] = () => wallLow(st, 1);
  MODELS[`wall_${st}_lows`] = () => wallLow(st, 0.5);
  MODELS[`wall_${st}_post`] = () => post(st, false);
  MODELS[`wall_${st}_postl`] = () => post(st, true);
}
for (const k of ['a', 'b', 'c', 's']) MODELS[`wall_barrow_${k}`] = () => barrowWall(k);
MODELS.wall_barrow_low = () => barrowLow(1);
MODELS.wall_barrow_lows = () => barrowLow(0.5);
MODELS.wall_barrow_post = () => barrowPost(false);
MODELS.wall_barrow_postl = () => barrowPost(true);
const deps = [
  wallTall,
  wallLow,
  post,
  base,
  barrowWall,
  barrowLow,
  barrowPost,
  door,
  windowAt,
  chimney,
  lampOn,
  gable,
  lid,
  ogive,
]
  .map(String)
  .join('');
for (const [n, f] of Object.entries(MODELS)) (f as any).deps = n.startsWith('wall_') ? deps + n : deps.slice(-6000);
void inter;
void torus;
void ({} as Shape);
