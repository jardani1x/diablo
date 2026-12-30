// Every weapon and every piece of armour, five grades of each: from what hangs in a barn to what hangs over a tomb.
// Weapons: the hand is at the origin, the business end is up. Armour is cut on an invisible wearer.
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
  cutS,
  torus,
  mat,
  rough,
  extrude,
  lathe,
  Mat,
  smooth,
  warp,
  inter,
  halfspace,
  M3,
  apply3,
} from './sdf.ts';
import { skullAt, longbone, rock, planks } from './kit.ts';
import * as R from './rig.ts';
import * as A_ from './armour.ts';
import { plate, inv, barrel } from './armour.ts';
import { P, Q } from './palette.ts';
export const mk = (cell: number, tris: number) => {
  const s = new Sculpt('');
  s.cell = cell;
  s.tris = tris;
  s.fine = 0.45;
  return s;
};
const add = v.add,
  INK = R.INK;
const { iron, steel, brass, oldGold, black, brown, tan } = Q;
export const glow = (h: string, g = 0.8) => mat(h, { rough: 0.6, glow: g, vary: 0.25, wear: 0 });
export const night = mat('17161c', { rough: 0.3, metal: 0.92, vary: 0.2, wear: 0.6, tint: 0.6 }),
  bright = mat('8b9098', { rough: 0.27, metal: 0.95, vary: 0.22, wear: 0.6 }),
  rust = mat('553322', { rough: 0.75, metal: 0.6, vary: 0.5, wear: 0.5 }),
  oak = mat('4a3322', { rough: 0.7, vary: 0.35, wear: 0.4, tx: 'wood' }),
  bog = mat('241a14', { rough: 0.62, vary: 0.35, wear: 0.5, tx: 'wood' }),
  ash = mat('6b5238', { rough: 0.72, vary: 0.35, wear: 0.35, tx: 'wood' }),
  bone = mat('9c8d6c', { rough: 0.6, vary: 0.45, wear: 0.25, tx: 'bone' }),
  salt = mat('8e9a98', { rough: 0.32, metal: 0.8, vary: 0.35, wear: 0.4 }),
  blood = mat('43100f', { rough: 0.8, vary: 0.35, wear: 0.3, tx: 'leather' }),
  rope = mat('6b5636', { rough: 1, vary: 0.35, wear: 0.35, tx: 'cloth' }),
  wax = mat('8f8468', { rough: 0.55, vary: 0.25, wear: 0.1, tx: '' });
export { bone as oldBone, INK };
const sun = glow('ffb545', 0.9),
  ember = glow('ff6a22', 0.95),
  frost = glow('8fd8ff', 0.85),
  grave = glow('9be86a', 0.8),
  ruby = mat('8a0f18', { rough: 0.1, glow: 0.3, vary: 0.2, wear: 0 });
/** Five kinds of a thing: barn, garrison, veteran, relic, legend. */
const pick = <T>(t: number, a: T[]) => a[t];
/** Leather wound round a grip, with a turn of wire at the ends. */
const grip = (s: Sculpt, y0: number, y1: number, r: number, m: Mat = black, wire?: Mat) => {
  s.add(
    warp(
      limb([0, y0, 0], [0, y1, 0], r, r * 0.94),
      (x, y, z) => -0.0028 * Math.abs(Math.sin(y * 95 + Math.atan2(z, x) * 0.5)),
      0.005,
      0.8,
    ),
    { m, k: 0.003 },
  );
  if (wire) for (const y of [y0, y1]) s.add(torus([0, y, 0], r * 0.98, r * 0.26), { m: wire, k: 0.001 });
};
const pole = (s: Sculpt, y0: number, y1: number, r: number, m: Mat = oak) =>
  s.add(rough(limb([0, y0, 0], [0, y1, 0], r, r * 0.92), 0.004, 14), { m, k: 0.003 });
const mirror = (h: V2[]): V2[] => [
  ...h,
  ...h
    .slice()
    .reverse()
    .filter(p => Math.abs(p[0]) > 1e-4)
    .map(p => [-p[0], p[1]] as V2),
];
/** A two-edged blade from half its outline; `groove` is a hollow down the middle of both faces. */
const blade = (
  s: Sculpt,
  half: V2[],
  th: number,
  m: Mat,
  bevel = 0.03,
  groove?: [number, number, number],
  c: V3 = [0, 0, 0],
  gm?: Mat,
) => {
  s.add(extrude(mirror(half), c, th, undefined, 0.0015, bevel), { m, k: 0 });
  if (groove)
    for (const z of [1, -1])
      s.sub(
        limb(
          add(c, [0, groove[0], z * (th + groove[2] * 0.45)]),
          add(c, [0, groove[1], z * (th + groove[2] * 0.7)]),
          groove[2],
          groove[2] * 0.7,
        ),
        { k: 0.003, m: gm },
      );
};
const nicks = (s: Sculpt, pts: V2[], r = 0.006) => {
  for (const [x, y] of pts) s.sub(limb([x, y, -0.03], [x, y, 0.03], r), { k: 0.002 });
};
const curve = (a: V2, c: V2, b: V2, n: number): V2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]] as V2;
  });
/** An axe blade: narrow at the haft, two horns, and a bellied edge. */
const bit = (h: number, X: number, up: number, dn: number, horn = 0.8, waist = 0.55): V2[] => [
  [-0.01, h],
  ...curve([X * 0.2, h * 0.8], [X * waist, h * 0.6], [X * horn, up], 5),
  ...curve([X * horn, up], [X * (2 - horn), (up - dn) / 2], [X * horn, -dn], 8).slice(1),
  ...curve([X * horn, -dn], [X * waist, -h * 0.6], [X * 0.2, -h * 0.8], 5).slice(1),
  [-0.01, -h],
];
const flip = (p: V2[]): V2[] => p.map(([x, y]) => [-x, y] as V2).reverse();
const socket = (s: Sculpt, y: number, h: number, r: number, m: Mat, trim: Mat | null = null) => {
  s.add(cone([0, y - h, 0], [0, y + h, 0], r * 1.02, r, 0.006), { m, k: 0.006 });
  for (const e of [-1, 1]) s.add(torus([0, y + e * h * 0.92, 0], r * 1.02, r * 0.2), { m: trim ?? m, k: 0.003 });
};
/** Iron straps up the haft below a heavy head, with rivets. */
const langets = (s: Sculpt, y0: number, y1: number, r: number, m: Mat) => {
  for (const z of [1, -1]) {
    s.add(box([0, (y0 + y1) / 2, z * r], [r * 0.5, (y1 - y0) / 2, r * 0.28], 0.003), { m, k: 0.002 });
    for (let i = 0; i < 3; i++)
      s.add(sphere([0, y0 + ((y1 - y0) * (i + 0.5)) / 3, z * r * 1.3], r * 0.22), { m, k: 0.001 });
  }
};
const gem = (s: Sculpt, c: V3, r: number, m: Mat, set: Mat, M?: M3) => {
  s.add(torus(c, r, r * 0.32, M ?? rot(90, 0, 0)), { m: set, k: 0.002 });
  s.add(ellipsoid(c, [r * 0.9, r * 0.9, r * 0.7]), { m, k: 0 });
};
const chain = (s: Sculpt, a: V3, b: V3, n: number, r: number, m: Mat, sag = 0) => {
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      p = add(v.lerp(a, b, t), [0, -sag * 4 * t * (1 - t), 0]),
      d = v.norm(v.sub(b, a));
    const M: M3 =
      i & 1
        ? rot(90, 0, (Math.atan2(d[1], d[0]) * 180) / Math.PI)
        : rot(0, 0, (Math.atan2(d[1], d[0]) * 180) / Math.PI);
    s.add(torus(p, r, r * 0.3, M), { m, k: 0 });
  }
};

export const W: Record<string, (t: number) => Sculpt> = {
  sword: t => {
    const s = mk(0.0105, 1300);
    const g = pick(t, [rust, iron, steel, brass, night]);
    if (t === 0) {
      blade(
        s,
        [
          [0.024, 0.08],
          [0.022, 0.6],
          [0, 0.73],
        ],
        0.0085,
        iron,
        0.02,
        [0.1, 0.42, 0.008],
      );
      nicks(s, [
        [0.0235, 0.33],
        [-0.0225, 0.5],
        [0.022, 0.52],
        [-0.024, 0.21],
      ]);
      s.add(box([0, 0.078, 0], [0.088, 0.0115, 0.015], 0.004), { m: g });
      s.add(cone([0, -0.108, -0.013], [0, -0.108, 0.013], 0.026, 0.026, 0.005), { m: g, k: 0.003 });
    }
    if (t === 1) {
      blade(
        s,
        [
          [0.034, 0.08],
          [0.031, 0.5],
          [0.026, 0.7],
          [0, 0.83],
        ],
        0.0095,
        steel,
        0.026,
        [0.1, 0.6, 0.0125],
      );
      s.add(
        tube(
          [
            [-0.118, 0.115, 0],
            [-0.09, 0.085, 0],
            [0, 0.076, 0],
            [0.09, 0.085, 0],
            [0.118, 0.115, 0],
          ],
          [0.0095, 0.0125, 0.0155, 0.0125, 0.0095],
          5,
        ),
        { m: g, k: 0.003 },
      );
      s.add(cone([0, -0.112, -0.014], [0, -0.112, 0.014], 0.03, 0.03, 0.008), { m: g, k: 0.003 });
      for (const z of [1, -1])
        s.add(cone([0, -0.112, z * 0.012], [0, -0.112, z * 0.02], 0.016, 0.012, 0.003), { m: g });
    }
    if (t === 2) {
      blade(
        s,
        [
          [0.017, 0.08],
          [0.017, 0.17],
          [0.036, 0.19],
          [0.026, 0.24],
          [0.023, 0.8],
          [0, 0.98],
        ],
        0.0095,
        bright,
        0.022,
        [0.1, 0.7, 0.0075],
      );
      s.add(
        tube(
          [
            [-0.135, 0.07, 0],
            [-0.07, 0.085, 0],
            [0, 0.074, 0],
            [0.07, 0.085, 0],
            [0.135, 0.07, 0],
          ],
          [0.014, 0.0115, 0.0165, 0.0115, 0.014],
          6,
        ),
        { m: g, k: 0.003 },
      );
      for (const z of [1, -1]) s.add(torus([0, 0.092, z * 0.024], 0.026, 0.0055, rot(0, 0, 90)), { m: g, k: 0.003 });
      s.add(
        lathe([
          [0, -0.165],
          [0.018, -0.158],
          [0.027, -0.14],
          [0.012, -0.115],
          [0, -0.11],
        ]),
        { m: g, k: 0.003 },
      );
    }
    if (t === 3) {
      blade(
        s,
        [
          [0.03, 0.09],
          [0.024, 0.2],
          [0.036, 0.52],
          [0.034, 0.68],
          [0, 0.9],
        ],
        0.0115,
        bright,
        0.034,
        [0.12, 0.56, 0.0105],
        undefined,
        night,
      );
      for (let i = 0; i < 5; i++)
        for (const z of [1, -1]) s.paint(box([0, 0.2 + i * 0.075, z * 0.008], [0.0045, 0.016, 0.006]), oldGold, 0.001);
      s.both(d => {
        s.add(
          tube(
            [
              [0, 0.08, 0],
              [d * 0.07, 0.085, 0],
              [d * 0.125, 0.125, 0],
              [d * 0.118, 0.172, 0],
            ],
            [0.0175, 0.0135, 0.012, 0.003],
            6,
          ),
          { m: g, k: 0.005 },
        );
        s.add(limb([d * 0.075, 0.09, 0], [d * 0.092, 0.05, 0], 0.0105, 0.003), { m: g, k: 0.005 });
      });
      gem(s, [0, 0.082, 0.018], 0.011, ruby, g);
      s.add(cone([0, -0.1, 0], [0, -0.135, 0], 0.016, 0.028, 0.004), { m: g, k: 0.003 });
      s.add(cone([0, -0.135, 0], [0, -0.152, 0], 0.028, 0.01, 0.003), { m: g, k: 0.002 });
    }
    if (t === 4) {
      const h: V2[] = [[0.03, 0.09]];
      for (let i = 0; i <= 16; i++) h.push([0.036 - i * 0.0007 + Math.sin(i * 1.571) * 0.0055, 0.12 + (i / 16) * 0.72]);
      h.push([0.03, 0.88], [0, 1.03]);
      blade(s, h, 0.0115, night, 0.028, [0.12, 0.84, 0.007], undefined, sun);
      s.both(d => {
        s.add(
          tube(
            [
              [0, 0.082, 0],
              [d * 0.075, 0.07, 0],
              [d * 0.142, 0.105, 0],
              [d * 0.15, 0.185, 0],
              [d * 0.115, 0.235, 0],
            ],
            [0.018, 0.0165, 0.014, 0.0095, 0.002],
            7,
          ),
          { m: oldGold, k: 0.004 },
        );
        s.add(limb([d * 0.12, 0.085, 0], [d * 0.165, 0.045, 0], 0.011, 0.002), { m: oldGold, k: 0.006 });
      });
      gem(s, [0, 0.086, 0.017], 0.0165, INK, oldGold);
      s.add(torus([0, -0.15, 0], 0.024, 0.0075, rot(90, 0, 0)), { m: oldGold, k: 0.003 });
      s.add(sphere([0, -0.15, 0], 0.014), { m: sun, k: 0 });
    }
    grip(s, 0.066, [-0.09, -0.092, -0.115, -0.098, -0.122][t], 0.0145, pick(t, [brown, black, brown, black, blood]), g);
    return s;
  },
  axe: t => {
    const s = mk(0.0115, 1400);
    pole(s, -0.14, 0.6, 0.0175, pick(t, [ash, oak, oak, bog, bog]));
    const c: V3 = [0, 0.5, 0],
      m = pick(t, [iron, iron, steel, steel, night]);
    if (t === 0) {
      s.add(
        extrude(
          [
            [-0.045, 0.028],
            [0.03, 0.03],
            [0.12, 0.062],
            [0.135, 0],
            [0.12, -0.07],
            [0.03, -0.03],
            [-0.045, -0.028],
          ],
          c,
          0.02,
          undefined,
          0.002,
          0.07,
        ),
        { m, k: 0 },
      );
      nicks(s, [[0.133, 0.52]], 0.007);
      s.add(limb([0, 0.585, 0], [0.004, 0.615, 0], 0.019, 0.021), { m: ash, k: 0 });
    }
    if (t === 1) {
      s.add(
        extrude(
          [
            [-0.03, 0.03],
            [0.05, 0.03],
            [0.15, 0.066],
            [0.165, 0],
            [0.155, -0.09],
            [0.128, -0.165],
            [0.098, -0.15],
            [0.085, -0.075],
            [0.04, -0.035],
            [-0.03, -0.03],
          ],
          c,
          0.017,
          undefined,
          0.002,
          0.06,
        ),
        { m, k: 0 },
      );
      s.add(box([-0.045, 0.5, 0], [0.02, 0.024, 0.02], 0.004), { m, k: 0.003 });
    }
    if (t === 2) {
      s.add(extrude(bit(0.045, 0.215, 0.15, 0.17), c, 0.016, undefined, 0.002, 0.06), { m, k: 0 });
      s.add(
        tube(
          [
            [-0.02, 0.5, 0],
            [-0.08, 0.505, 0],
            [-0.145, 0.475, 0],
          ],
          [0.024, 0.017, 0.002],
          4,
        ),
        { m, k: 0.006 },
      );
      s.add(cone([0, 0.56, 0], [0, 0.69, 0], 0.014, 0.0015), { m, k: 0.004 });
    }
    if (t === 3) {
      s.add(extrude(bit(0.055, 0.235, 0.195, 0.14, 0.78, 0.45), c, 0.0165, undefined, 0.002, 0.055), { m, k: 0 });
      s.add(extrude(flip(bit(0.045, 0.135, 0.075, 0.13, 0.8, 0.5)), c, 0.0165, undefined, 0.002, 0.05), { m, k: 0 });
      s.sub(limb([0.118, 0.5, -0.05], [0.118, 0.5, 0.05], 0.016), { k: 0.002 });
      s.add(
        extrude(
          [
            [-0.017, 0],
            [0.017, 0],
            [0.022, 0.05],
            [0, 0.15],
            [-0.022, 0.05],
          ],
          [0, 0.57, 0],
          0.011,
          undefined,
          0.001,
          0.02,
        ),
        { m, k: 0.002 },
      );
    }
    if (t === 4) {
      const moon = [
        ...curve([0.03, 0.045], [0.12, 0.06], [0.105, 0.215], 6),
        ...curve([0.105, 0.215], [0.335, 0.0], [0.105, -0.235], 12).slice(1),
        ...curve([0.105, -0.235], [0.12, -0.065], [0.03, -0.045], 6).slice(1),
        [-0.02, -0.04],
        [-0.02, 0.04],
      ] as V2[];
      s.add(extrude(moon, c, 0.0155, undefined, 0.002, 0.05), { m, k: 0 });
      for (const [x, y, r] of [
        [0.118, 0.5, 0.021],
        [0.125, 0.57, 0.013],
        [0.125, 0.43, 0.013],
      ]) {
        s.sub(limb([x, y, -0.05], [x, y, 0.05], r), { k: 0.002 });
        for (const z of [1, -1])
          s.add(torus([x, y, z * 0.0125], r * 1.12, 0.0042, rot(90, 0, 0)), { m: oldGold, k: 0.001 });
      }
      s.add(
        tube(
          [
            [-0.02, 0.5, 0],
            [-0.085, 0.53, 0],
            [-0.14, 0.5, 0],
            [-0.165, 0.44, 0],
          ],
          [0.025, 0.017, 0.011, 0.001],
          5,
        ),
        { m, k: 0.005 },
      );
      gem(s, [0, 0.5, 0.03], 0.0155, sun, oldGold);
      s.add(cone([0, 0.56, 0], [0, 0.68, 0], 0.017, 0.0015), { m: oldGold, k: 0.004 });
    }
    if (t) {
      socket(s, 0.5, 0.055, 0.0265, m, t > 3 ? oldGold : null);
      langets(s, 0.33, 0.45, 0.018, t > 3 ? oldGold : iron);
    }
    grip(s, 0.09, -0.1, 0.02, pick(t, [brown, brown, black, blood, black]), t > 2 ? brass : iron);
    s.add(
      lathe([
        [0, -0.175],
        [0.018, -0.17],
        [0.024, -0.15],
        [0.018, -0.132],
        [0, -0.13],
      ]),
      { m: t > 3 ? oldGold : iron, k: 0.003 },
    );
    return s;
  },
  mace: t => {
    const s = mk(0.0115, 1500);
    const m = pick(t, [iron, iron, steel, brass, night]);
    pole(s, -0.14, 0.5, 0.017, pick(t, [oak, iron, oak, iron, night]));
    const c: V3 = [0, 0.5, 0];
    if (t === 0) {
      s.add(rough(box(c, [0.09, 0.052, 0.052], 0.008), 0.004, 20), { m: bog, k: 0.002 });
      for (const d of [1, -1]) {
        s.add(box(add(c, [d * 0.078, 0, 0]), [0.012, 0.057, 0.057], 0.003), { m, k: 0.001 });
        for (let i = 0; i < 9; i++)
          s.add(
            limb(
              add(c, [d * 0.09, ((i % 3) - 1) * 0.034, (Math.floor(i / 3) - 1) * 0.034]),
              add(c, [d * 0.112, ((i % 3) - 1) * 0.034, (Math.floor(i / 3) - 1) * 0.034]),
              0.0085,
              0.002,
            ),
            { m, k: 0.001 },
          );
      }
      s.add(box(c, [0.02, 0.057, 0.057], 0.003), { m, k: 0.001 });
    }
    if (t === 1) {
      s.add(cone([0, 0.42, 0], [0, 0.6, 0], 0.026, 0.022, 0.006), { m, k: 0.004 });
      for (let i = 0; i < 7; i++)
        s.add(
          extrude(
            [
              [0.01, -0.082],
              [0.045, -0.06],
              [0.076, 0],
              [0.052, 0.055],
              [0.01, 0.082],
            ],
            c,
            0.0075,
            rot(0, i * 51.4, 0),
            0.001,
            0.015,
          ),
          { m, k: 0.002 },
        );
      s.add(cone([0, 0.59, 0], [0, 0.66, 0], 0.02, 0.002, 0.002), { m, k: 0.004 });
    }
    if (t === 2) {
      s.add(box(add(c, [0.045, 0, 0]), [0.042, 0.026, 0.026], 0.006), { m, k: 0.004 });
      s.add(cone(add(c, [0.082, 0, 0]), add(c, [0.118, 0, 0]), 0.036, 0.043, 0.006), { m, k: 0.003 });
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.785;
        s.add(
          cone(
            add(c, [0.115, Math.cos(a) * 0.021, Math.sin(a) * 0.021]),
            add(c, [0.132, Math.cos(a) * 0.021, Math.sin(a) * 0.021]),
            0.0135,
            0.002,
          ),
          { m, k: 0.002 },
        );
      }
      s.add(
        tube(
          [add(c, [-0.02, 0.004, 0]), add(c, [-0.085, 0.004, 0]), add(c, [-0.15, -0.035, 0])],
          [0.029, 0.02, 0.002],
          5,
        ),
        { m, k: 0.004 },
      );
      s.add(cone([0, 0.54, 0], [0, 0.68, 0], 0.016, 0.0015), { m, k: 0.004 });
    }
    if (t === 3) {
      s.add(longbone([0, 0.43, 0], [0.004, 0.57, 0], 0.017), { m: bone, k: 0 });
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047;
        s.add(
          tube(
            [
              [Math.cos(a) * 0.02, 0.4, Math.sin(a) * 0.02],
              [Math.cos(a) * 0.062, 0.45, Math.sin(a) * 0.062],
              [Math.cos(a) * 0.062, 0.54, Math.sin(a) * 0.062],
              [Math.cos(a) * 0.018, 0.605, Math.sin(a) * 0.018],
            ],
            [0.0105, 0.0125, 0.0125, 0.009],
            5,
          ),
          { m, k: 0.002 },
        );
        s.add(
          cone(
            [Math.cos(a) * 0.066, 0.495, Math.sin(a) * 0.066],
            [Math.cos(a) * 0.1, 0.495, Math.sin(a) * 0.1],
            0.0145,
            0.002,
          ),
          { m, k: 0.003 },
        );
      }
      s.add(torus([0, 0.495, 0], 0.063, 0.0065), { m, k: 0.002 });
      s.add(cone([0, 0.6, 0], [0, 0.69, 0], 0.022, 0.002, 0.002), { m, k: 0.003 });
      s.add(
        lathe([
          [0, 0.4],
          [0.034, 0.4],
          [0.03, 0.375],
          [0.018, 0.36],
          [0, 0.36],
        ]),
        { m, k: 0.002 },
      );
    }
    if (t === 4) {
      s.add(sphere(c, 0.066), { m, k: 0 });
      s.add(torus(c, 0.067, 0.0085), { m: oldGold, k: 0.002 });
      s.sub(
        tube(
          [add(c, [-0.02, 0.066, 0.03]), add(c, [0.012, 0.03, 0.064]), add(c, [-0.012, -0.02, 0.07])],
          [0.004, 0.006, 0.003],
          4,
        ),
        { m: ember, k: 0.002 },
      );
      s.sub(
        tube(
          [add(c, [-0.066, 0.03, 0.01]), add(c, [-0.052, 0.03, 0.042]), add(c, [-0.03, 0.045, 0.045])],
          [0.003, 0.005, 0.003],
          4,
        ),
        { m: ember, k: 0.002 },
      );
      for (let i = 0; i < 14; i++) {
        const y = 1 - (i + 0.5) / 7,
          r = Math.sqrt(1 - y * y),
          a = i * 2.4 + 0.4,
          n: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
        if (y > -0.85) s.add(cone(add(c, v.mul(n, 0.058)), add(c, v.mul(n, 0.115)), 0.0175, 0.0012), { m, k: 0.003 });
      }
      s.add(
        lathe([
          [0, 0.43],
          [0.036, 0.43],
          [0.026, 0.4],
          [0.03, 0.375],
          [0, 0.37],
        ]),
        { m: oldGold, k: 0.002 },
      );
    }
    if (t === 0 || t === 2) langets(s, 0.3, 0.45, 0.0175, iron);
    grip(
      s,
      0.09,
      -0.1,
      0.0195,
      pick(t, [brown, black, black, blood, black]),
      pick(t, [iron, iron, iron, brass, oldGold]),
    );
    if (t === 1 || t > 2)
      for (const y of [0.16, 0.27]) s.add(torus([0, y, 0], 0.018, 0.0065), { m: t > 3 ? oldGold : m, k: 0.003 });
    s.add(
      lathe([
        [0, -0.178],
        [0.014, -0.17],
        [0.026, -0.15],
        [0.016, -0.13],
        [0, -0.13],
      ]),
      { m: t > 3 ? oldGold : m, k: 0.003 },
    );
    return s;
  },
  dagger: t => {
    const s = mk(0.0085, 1000);
    const g = pick(t, [iron, iron, brass, brass, oldGold]);
    if (t === 0) {
      s.add(
        extrude(
          [
            [-0.012, 0.045],
            [0.018, 0.045],
            [0.021, 0.18],
            [0.012, 0.255],
            [-0.012, 0.3],
            [-0.013, 0.2],
          ],
          [0, 0, 0],
          0.0055,
          undefined,
          0.001,
          0.02,
        ),
        { m: iron, k: 0 },
      );
      nicks(
        s,
        [
          [0.021, 0.12],
          [0.0205, 0.16],
        ],
        0.004,
      );
      grip(s, 0.05, -0.075, 0.014, oak);
      for (const y of [0.02, -0.04]) s.add(limb([0, y, -0.0155], [0, y, 0.0155], 0.0042), { m: iron, k: 0 });
    }
    if (t === 1) {
      s.add(cone([0, 0.05, 0], [0, 0.36, 0], 0.013, 0.0012), { m: bright, k: 0 });
      for (let i = 0; i < 4; i++)
        s.sub(limb([Math.cos(i * 1.571) * 0.0145, 0.07, Math.sin(i * 1.571) * 0.0145], [0, 0.36, 0], 0.0055, 0.0008), {
          k: 0.001,
        });
      s.add(limb([-0.05, 0.052, 0], [0.05, 0.052, 0], 0.0072), { m: g, k: 0.002 });
      s.both(d => s.add(sphere([d * 0.052, 0.052, 0], 0.0105), { m: g, k: 0.002 }));
    }
    if (t === 2) {
      s.add(
        extrude(
          [
            [-0.014, 0.045],
            [0.014, 0.045],
            [0.026, 0.12],
            [0.03, 0.2],
            [0.012, 0.29],
            [-0.05, 0.345],
            [-0.012, 0.265],
            [-0.004, 0.19],
            [-0.013, 0.12],
          ],
          [0, 0, 0],
          0.006,
          undefined,
          0.001,
          0.02,
        ),
        { m: steel, k: 0 },
      );
      s.add(limb([-0.028, 0.048, 0], [0.036, 0.048, 0], 0.0085), { m: g, k: 0.002 });
      s.add(longbone([0, 0.045, 0], [0, -0.08, 0], 0.0155), { m: bone, k: 0 });
    }
    if (t === 3) {
      blade(
        s,
        [
          [0.0145, 0.05],
          [0.0135, 0.2],
          [0, 0.4],
        ],
        0.0085,
        bright,
        0.014,
        [0.06, 0.24, 0.005],
        undefined,
        night,
      );
      s.both(d =>
        s.add(
          tube(
            [
              [0, 0.05, 0],
              [d * 0.035, 0.05, 0],
              [d * 0.062, 0.075, 0],
            ],
            [0.011, 0.0085, 0.003],
            5,
          ),
          { m: g, k: 0.003 },
        ),
      );
      s.add(torus([0, 0.056, 0.018], 0.0165, 0.004, rot(0, 0, 90)), { m: g, k: 0.002 });
      skullAt(s, [0, -0.1, 0], 0.25, 0, brass);
    }
    if (t === 4) {
      const L: V2[] = [],
        Rr: V2[] = [];
      for (let i = 0; i <= 14; i++) {
        const y = 0.06 + i * 0.0215,
          w = 0.0175 * (1 - i / 17),
          o = Math.sin(i * 0.95) * 0.0105 * (1 - i / 20);
        L.push([o - w, y]);
        Rr.push([o + w, y]);
      }
      s.add(extrude([...Rr, [0, 0.4], ...L.reverse()], [0, 0, 0], 0.0075, undefined, 0.001, 0.015), { m: night, k: 0 });
      s.both(d =>
        s.add(
          tube(
            [
              [0, 0.05, 0],
              [d * 0.04, 0.042, 0],
              [d * 0.068, 0.07, 0],
              [d * 0.055, 0.105, 0],
            ],
            [0.012, 0.01, 0.0075, 0.0015],
            6,
          ),
          { m: g, k: 0.003 },
        ),
      );
      gem(s, [0, 0.053, 0.0125], 0.0115, ruby, g);
      s.add(torus([0, -0.108, 0], 0.017, 0.0055, rot(90, 0, 0)), { m: g, k: 0.002 });
    }
    if (t !== 0 && t !== 2) grip(s, 0.044, -0.075, 0.0125, pick(t, [oak, black, bone, blood, black]), g);
    if (t === 1) s.add(sphere([0, -0.088, 0], 0.0145), { m: g, k: 0.002 });
    return s;
  },
  wand: t => {
    const s = mk(0.0085, 1100);
    const f = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    if (t === 0) {
      s.add(rough(limb([0, -0.1, 0], [0.004, 0.3, 0], 0.0135, 0.0085), 0.005, 30), { m: bog, k: 0 });
      for (const y of [0.05, 0.16, 0.255]) s.add(torus([0.001, y, 0], 0.0125, 0.0042), { m: iron, k: 0.001 });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094 + 0.5;
        s.add(tube([f(a, 0.009, 0.27), f(a, 0.027, 0.305), f(a, 0.019, 0.35)], [0.0062, 0.0055, 0.0015], 4), {
          m: iron,
          k: 0.002,
        });
      }
      s.add(rough(limb([0.004, 0.3, 0], [0.004, 0.335, 0], 0.0145, 0.006), 0.004, 60), { m: ember, k: 0 });
      grip(s, 0.04, -0.075, 0.0155, brown);
    }
    if (t === 1) {
      s.add(longbone([0, -0.1, 0], [0, 0.22, 0], 0.017), { m: bone, k: 0 });
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.4;
        const p = f(a, 0.034, 0.27),
          q = f(a, 0.03, 0.31),
          e = f(a, 0.012, 0.345);
        s.add(limb([0, 0.225, 0], p, 0.0085, 0.0072), { m: bone, k: 0.004 });
        s.add(limb(p, q, 0.0076, 0.0062), { m: bone, k: 0.002 });
        s.add(limb(q, e, 0.0066, 0.001), { m: bog, k: 0.002 });
      }
      s.add(sphere([0, 0.278, 0], 0.021), { m: ruby, k: 0 });
      for (let i = 0; i < 6; i++)
        s.add(torus([0, 0.175 + i * 0.0075, 0], 0.0145, 0.0044, rot((i % 2) * 8 - 4, 0, 0)), { m: black, k: 0.001 });
      grip(s, 0.04, -0.06, 0.0185, black);
    }
    if (t === 2) {
      for (let k = 0; k < 2; k++) {
        const pts: V3[] = [];
        for (let i = 0; i <= 12; i++) pts.push(f(i * 0.75 + k * 3.1416, 0.0085, -0.09 + i * 0.03));
        s.add(tube(pts, [0.0088], 3), { m: iron, k: 0.001 });
      }
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094;
        s.add(
          tube(
            [f(a, 0.01, 0.26), f(a, 0.036, 0.3), f(a, 0.03, 0.36), f(a, 0.006, 0.405)],
            [0.0085, 0.008, 0.0066, 0.0012],
            5,
          ),
          { m: brass, k: 0.002 },
        );
      }
      s.add(rough(ellipsoid([0, 0.33, 0], [0.02, 0.036, 0.02]), 0.004, 40), { m: ember, k: 0 });
      s.add(
        lathe([
          [0, 0.25],
          [0.024, 0.262],
          [0.018, 0.28],
          [0, 0.285],
        ]),
        { m: brass, k: 0.002 },
      );
      grip(s, 0.045, -0.07, 0.0175, black, brass);
    }
    if (t === 3) {
      s.add(
        tube(
          [
            [0.004, -0.11, 0],
            [0.008, 0.04, 0.006],
            [-0.012, 0.17, 0],
            [0.012, 0.265, 0.004],
            [0.048, 0.325, 0],
            [0.03, 0.4, 0],
          ],
          [0.0105, 0.0135, 0.0125, 0.0105, 0.0072, 0.0012],
          5,
        ),
        { m: bog, k: 0.003 },
      );
      s.add(
        tube(
          [
            [-0.004, 0.2, 0],
            [-0.045, 0.275, 0.006],
            [-0.04, 0.345, 0],
            [-0.008, 0.385, 0],
          ],
          [0.0105, 0.0088, 0.0066, 0.0012],
          5,
        ),
        { m: bog, k: 0.004 },
      );
      s.add(
        tube(
          [
            [0.004, 0.23, 0],
            [0.006, 0.27, 0.036],
            [0.0, 0.325, 0.032],
          ],
          [0.0088, 0.0072, 0.001],
          4,
        ),
        { m: bog, k: 0.004 },
      );
      s.add(
        extrude(
          [
            [-0.017, -0.02],
            [0.012, -0.03],
            [0.021, 0.005],
            [0.006, 0.048],
            [-0.014, 0.026],
          ],
          [0.002, 0.315, 0],
          0.014,
          rot(0, 30, 8),
          0.001,
          0.02,
        ),
        { m: grave, k: 0 },
      );
      skullAt(s, [0.004, 0.155, 0.015], 0.26, 10, bone);
      grip(s, 0.045, -0.055, 0.0175, brown);
    }
    if (t === 4) {
      grip(s, 0.03, -0.1, 0.0145, black, oldGold);
      s.add(
        lathe([
          [0, 0.03],
          [0.018, 0.035],
          [0.014, 0.07],
          [0.026, 0.11],
          [0.02, 0.14],
          [0, 0.14],
        ]),
        { m: oldGold, k: 0.002 },
      );
      s.add(
        extrude(
          [
            [-0.017, 0.12],
            [0.017, 0.12],
            [0.026, 0.22],
            [0.01, 0.44],
            [-0.012, 0.33],
            [-0.023, 0.2],
          ],
          [0, 0, 0],
          0.0125,
          rot(0, 20, 0),
          0.001,
          0.025,
        ),
        { m: sun, k: 0 },
      );
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.4;
        s.add(
          tube(
            [f(a, 0.02, 0.115), f(a, 0.046, 0.17), f(a, 0.042, 0.235), f(a, 0.024, 0.285)],
            [0.0092, 0.008, 0.0062, 0.001],
            5,
          ),
          { m: oldGold, k: 0.002 },
        );
      }
      gem(s, [0, 0.105, 0.025], 0.009, ruby, oldGold);
    }
    s.add(
      lathe([
        [0, -0.142],
        [0.006, -0.135],
        [0.017, -0.115],
        [0.012, -0.098],
        [0, -0.095],
      ]),
      { m: pick(t, [iron, bone, brass, bone, oldGold]), k: 0.002 },
    );
    return s;
  },
  spear: t => {
    const s = mk(0.0145, 1500);
    pole(s, -0.88, 0.85, 0.0165, pick(t, [ash, oak, bog, bog, night]));
    const m = pick(t, [iron, steel, steel, salt, salt]);
    if (t === 0)
      for (let i = -1; i <= 1; i++) {
        s.add(
          tube(
            [
              [0, 0.86, 0],
              [i * 0.055, 0.92, 0],
              [i * 0.058, 1.12 + (i ? 0 : 0.06), 0],
            ],
            [0.0125, 0.0115, 0.0015],
          ),
          { m, k: 0.003 },
        );
        s.add(
          limb(
            [i * 0.057, 1.07 + (i ? 0 : 0.06), 0],
            [i * 0.057 + (i || 1) * -0.022, 1.03 + (i ? 0 : 0.06), 0],
            0.007,
            0.001,
          ),
          { m, k: 0.002 },
        );
      }
    if (t === 1) {
      blade(
        s,
        [
          [0.014, 0.88],
          [0.046, 0.98],
          [0.034, 1.12],
          [0, 1.27],
        ],
        0.0125,
        m,
        0.036,
        [0.92, 1.12, 0.006],
      );
      s.both(d =>
        s.add(
          tube(
            [
              [0, 0.88, 0],
              [d * 0.06, 0.885, 0],
              [d * 0.092, 0.92, 0],
            ],
            [0.0125, 0.0105, 0.002],
            4,
          ),
          { m, k: 0.003 },
        ),
      );
    }
    if (t === 2) {
      blade(
        s,
        [
          [0.018, 0.87],
          [0.035, 0.9],
          [0.1, 0.96],
          [0.052, 0.985],
          [0.04, 1.02],
          [0.03, 1.18],
          [0, 1.36],
        ],
        0.0125,
        m,
        0.032,
        [0.92, 1.18, 0.008],
        undefined,
        night,
      );
      s.add(R.folds(box([0.06, 0.68, 0], [0.058, 0.11, 0.005], 0.004), 3, 0.01), { m: blood, k: 0.002 });
    }
    if (t === 3) {
      s.add(
        extrude(
          [
            [-0.02, 0.86],
            [0.022, 0.86],
            [0.06, 0.96],
            [0.068, 1.1],
            [0.035, 1.27],
            [-0.045, 1.4],
            [-0.006, 1.24],
            [-0.012, 1.1],
            [-0.05, 1.05],
            [-0.016, 1.0],
          ],
          [0, 0, 0],
          0.0125,
          undefined,
          0.002,
          0.04,
        ),
        { m, k: 0 },
      );
      s.sub(limb([0.024, 1.05, -0.05], [0.024, 1.05, 0.05], 0.0125), { k: 0.002 });
    }
    if (t === 4) {
      for (let i = -1; i <= 1; i++) {
        s.add(
          extrude(
            [
              [-0.012, 0],
              [0.012, 0],
              [0.024, 0.13],
              [0, 0.32],
              [-0.024, 0.13],
            ],
            [i * 0.098, 0.95 + (i ? 0 : 0.07), 0],
            0.0115,
            undefined,
            0.001,
            0.022,
          ),
          { m: i ? m : frost, k: 0 },
        );
        if (i) s.add(limb([i * 0.11, 1.05, 0], [i * 0.15, 1.0, 0], 0.0105, 0.001), { m, k: 0.003 });
      }
      s.add(
        tube(
          [
            [-0.098, 0.98, 0],
            [-0.085, 0.9, 0],
            [0, 0.86, 0],
            [0.085, 0.9, 0],
            [0.098, 0.98, 0],
          ],
          [0.013, 0.016, 0.0215, 0.016, 0.013],
          6,
        ),
        { m: oldGold, k: 0.004 },
      );
      gem(s, [0, 0.885, 0.018], 0.0145, frost, oldGold);
    }
    socket(s, 0.82, 0.06, 0.022, t > 2 ? pick(t, [iron, iron, iron, brass, oldGold]) : m);
    if (t > 1) langets(s, 0.58, 0.74, 0.0165, t > 2 ? brass : iron);
    s.add(cone([0, -0.86, 0], [0, -0.98, 0], 0.02, 0.003), { m: iron, k: 0.003 });
    grip(s, 0.12, -0.12, 0.0195, pick(t, [brown, brown, black, black, black]), t > 2 ? brass : iron);
    s.meta.grip2 = -0.45;
    return s;
  },
  great: t => {
    const s = mk(0.0145, 1700);
    pole(s, -0.52, 0.78, 0.021, pick(t, [ash, bog, oak, bog, night]));
    const c: V3 = [0, 0.64, 0],
      m = pick(t, [iron, iron, steel, iron, night]);
    if (t === 0) {
      s.add(
        extrude(
          [
            [-0.06, 0.04],
            [0.03, 0.042],
            [0.17, 0.085],
            [0.19, 0],
            [0.17, -0.09],
            [0.03, -0.042],
            [-0.06, -0.04],
          ],
          c,
          0.027,
          undefined,
          0.002,
          0.1,
        ),
        { m, k: 0 },
      );
      nicks(
        s,
        [
          [0.187, 0.66],
          [0.186, 0.6],
        ],
        0.009,
      );
      s.add(box([-0.065, 0.64, 0], [0.026, 0.042, 0.03], 0.006), { m, k: 0.003 });
    }
    if (t === 1) {
      s.add(
        extrude(
          [
            [-0.02, 0.055],
            [0.07, 0.06],
            [0.215, 0.125],
            [0.24, 0.03],
            [0.232, -0.09],
            [0.19, -0.235],
            [0.145, -0.215],
            [0.125, -0.11],
            [0.06, -0.06],
            [-0.02, -0.055],
          ],
          c,
          0.021,
          undefined,
          0.002,
          0.075,
        ),
        { m, k: 0 },
      );
      s.add(
        tube(
          [
            [-0.02, 0.64, 0],
            [-0.1, 0.655, 0],
            [-0.185, 0.6, 0],
          ],
          [0.032, 0.021, 0.002],
          5,
        ),
        { m, k: 0.006 },
      );
      chain(s, [0.0, 0.55, 0.03], [0.0, 0.3, 0.03], 7, 0.0165, rust, 0);
      for (let i = 0; i < 4; i++) s.add(torus([0, 0.31 - i * 0.017, 0], 0.024, 0.0095), { m: rope, k: 0.001 });
    }
    if (t === 2) {
      const b = bit(0.06, 0.31, 0.235, 0.265, 0.8, 0.5);
      s.add(extrude(b, c, 0.02, undefined, 0.002, 0.07), { m, k: 0 });
      s.add(extrude(flip(b), c, 0.02, undefined, 0.002, 0.07), { m, k: 0 });
      s.both(d => {
        for (const z of [1, -1])
          s.paint(
            tube(
              [
                [d * 0.06, 0.66, z * 0.02],
                [d * 0.13, 0.7, z * 0.02],
                [d * 0.18, 0.78, z * 0.012],
              ],
              [0.005],
              4,
            ),
            night,
            0.001,
          );
        s.sub(limb([d * 0.115, 0.625, -0.06], [d * 0.115, 0.625, 0.06], 0.0165), { k: 0.002 });
      });
      s.add(cone([0, 0.72, 0], [0, 0.9, 0], 0.021, 0.002), { m, k: 0.006 });
    }
    if (t === 3) {
      s.add(
        extrude(
          [
            [-0.03, 0.085],
            [0.07, 0.09],
            [0.12, 0.17],
            [0.3, 0.215],
            [0.322, 0.0],
            [0.292, -0.235],
            [0.13, -0.17],
            [0.07, -0.09],
            [-0.03, -0.085],
          ],
          c,
          0.023,
          undefined,
          0.002,
          0.085,
        ),
        { m, k: 0 },
      );
      nicks(
        s,
        [
          [0.32, 0.72],
          [0.318, 0.58],
          [0.312, 0.5],
        ],
        0.008,
      );
      for (const z of [1, -1]) {
        s.sub(box(add(c, [0.15, -0.015, z * 0.026]), [0.0095, 0.085, 0.009], 0.001), { m: INK, k: 0.001 });
        s.sub(box(add(c, [0.15, 0.02, z * 0.026]), [0.042, 0.0095, 0.009], 0.001), { m: INK, k: 0.001 });
      }
      s.add(
        extrude(
          [
            [0, 0.05],
            [-0.11, 0.075],
            [-0.085, 0],
            [-0.11, -0.075],
            [0, -0.05],
          ],
          c,
          0.021,
          undefined,
          0.002,
          0.05,
        ),
        { m, k: 0 },
      );
      s.add(cone([0, 0.72, 0], [0, 0.83, 0], 0.022, 0.003), { m, k: 0.005 });
    }
    if (t === 4) {
      const hook = [
        ...curve([0.0, 0.06], [0.1, 0.07], [0.16, 0.22], 6),
        ...curve([0.16, 0.22], [0.42, 0.13], [0.3, -0.36], 12).slice(1),
        ...curve([0.3, -0.36], [0.28, -0.07], [0.12, -0.055], 8).slice(1),
        [0, -0.06],
      ] as V2[];
      s.add(extrude(hook, c, 0.0205, undefined, 0.002, 0.07), { m, k: 0 });
      for (const z of [1, -1])
        s.paint(
          tube(
            [
              [0.05, 0.655, z * 0.02],
              [0.15, 0.72, z * 0.02],
              [0.24, 0.64, z * 0.02],
              [0.268, 0.5, z * 0.016],
            ],
            [0.0045, 0.0052, 0.0052, 0.002],
            6,
          ),
          oldGold,
          0.001,
        );
      s.add(
        tube(
          [
            [0, 0.64, 0],
            [-0.1, 0.7, 0],
            [-0.18, 0.67, 0],
            [-0.215, 0.57, 0],
          ],
          [0.034, 0.024, 0.016, 0.001],
          6,
        ),
        { m, k: 0.005 },
      );
      gem(s, [0, 0.64, 0.036], 0.021, sun, oldGold);
      s.add(cone([0, 0.72, 0], [0, 0.91, 0], 0.022, 0.002), { m: oldGold, k: 0.004 });
    }
    socket(s, 0.64, 0.085, 0.033, m, t > 3 ? oldGold : null);
    langets(s, 0.36, 0.55, 0.021, t > 3 ? oldGold : iron);
    if (t > 1)
      for (const y of [0.2, 0.26]) s.add(torus([0, y, 0], 0.0215, 0.0068), { m: t > 3 ? oldGold : iron, k: 0.002 });
    grip(s, 0.12, -0.12, 0.0245, pick(t, [brown, black, brown, black, blood]));
    grip(s, -0.32, -0.48, 0.0245, pick(t, [brown, black, brown, black, blood]));
    s.add(cone([0, -0.51, 0], [0, -0.6, 0], 0.026, 0.006, 0.004), { m: t > 3 ? oldGold : iron, k: 0.003 });
    s.meta.grip2 = -0.4;
    return s;
  },
  maul: t => {
    const s = mk(0.0155, 1700);
    pole(s, -0.52, 0.72, 0.0225, pick(t, [ash, oak, bog, bog, night]));
    const c: V3 = [0, 0.74, 0];
    if (t === 0) {
      s.add(rough(cone([-0.17, 0.74, 0], [0.17, 0.74, 0], 0.094, 0.1, 0.012), 0.008, 11), { m: bog, k: 0.002 });
      s.both(d => {
        s.add(cone([d * 0.1, 0.74, 0], [d * 0.135, 0.74, 0], 0.104, 0.106, 0.004), { m: iron, k: 0.002 });
        for (let i = 0; i < 7; i++) {
          const a = i * 0.898;
          s.add(
            cone(
              [d * 0.165, 0.74 + Math.cos(a) * 0.055, Math.sin(a) * 0.055],
              [d * 0.21, 0.74 + Math.cos(a) * 0.06, Math.sin(a) * 0.06],
              0.014,
              0.002,
            ),
            { m: iron, k: 0.001 },
          );
        }
      });
    }
    if (t === 1) {
      s.add(
        cutS(
          0.008,
          box(c, [0.155, 0.066, 0.066], 0.01),
          box(add(c, [0, 0.086, 0]), [0.06, 0.03, 0.2], 0.01),
          box(add(c, [0, -0.086, 0]), [0.06, 0.03, 0.2], 0.01),
        ),
        { m: iron, k: 0.003 },
      );
      s.both(d => s.add(box(add(c, [d * 0.142, 0, 0]), [0.022, 0.074, 0.074], 0.01), { m: iron, k: 0.003 }));
    }
    if (t === 2) {
      s.add(rock(c, [0.21, 0.12, 0.12], 51, { strata: 0.02, flat: 1 }), { m: P.stone, k: 0.002 });
      for (const d of [-0.075, 0.075]) {
        s.add(box(add(c, [d, 0, 0]), [0.018, 0.122, 0.118], 0.012), { m: iron, k: 0.002 });
        for (const z of [-0.07, 0, 0.07]) s.add(sphere(add(c, [d, 0.122, z]), 0.0105), { m: iron, k: 0.001 });
        for (const y of [-0.07, 0.07]) s.add(sphere(add(c, [d, y, 0.12]), 0.0105), { m: iron, k: 0.001 });
      }
    }
    if (t === 3) {
      s.add(
        cut(
          lathe(
            [
              [0, -0.02],
              [0.052, -0.012],
              [0.07, 0.03],
              [0.074, 0.12],
              [0.102, 0.175],
              [0.112, 0.2],
              [0, 0.2],
            ],
            add(c, [0.02, 0, 0]),
            rot(0, 0, -90),
          ),
          cone(add(c, [0.1, 0, 0]), add(c, [0.24, 0, 0]), 0.05, 0.094),
        ),
        { m: brass, k: 0.002 },
      );
      for (const x of [0.055, 0.14])
        s.add(torus(add(c, [x, 0, 0]), x < 0.1 ? 0.0695 : 0.079, 0.0058, rot(0, 0, 90)), { m: brass, k: 0.002 });
      s.add(limb(add(c, [0.1, 0, 0]), add(c, [0.235, 0, 0]), 0.018, 0.032), { m: iron, k: 0.002 });
      s.add(cone(add(c, [-0.03, 0, 0]), add(c, [-0.18, 0, 0]), 0.055, 0.07, 0.01), { m: iron, k: 0.004 });
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.785;
        s.add(
          cone(
            add(c, [-0.175, Math.cos(a) * 0.035, Math.sin(a) * 0.035]),
            add(c, [-0.21, Math.cos(a) * 0.035, Math.sin(a) * 0.035]),
            0.022,
            0.002,
          ),
          { m: iron, k: 0.002 },
        );
      }
    }
    if (t === 4) {
      s.add(box(c, [0.16, 0.08, 0.08], 0.006), { m: night, k: 0.003 });
      s.both(d => {
        s.add(cone(add(c, [d * 0.15, 0, 0]), add(c, [d * 0.215, 0, 0]), 0.098, 0.105, 0.01), { m: night, k: 0.002 });
        s.add(torus(add(c, [d * 0.158, 0, 0]), 0.099, 0.0085, rot(0, 0, 90)), { m: oldGold, k: 0.002 });
        s.add(torus(add(c, [d * 0.21, 0, 0]), 0.1, 0.0075, rot(0, 0, 90)), { m: oldGold, k: 0.002 });
      });
      for (const z of [1, -1])
        for (let i = -1; i <= 1; i++) {
          const q = add(c, [i * 0.078, -0.012, z * 0.08]);
          const arch: V2[] = [
            [-0.022, -0.045],
            [0.022, -0.045],
            [0.022, 0.018],
            [0.013, 0.04],
            [0, 0.056],
            [-0.013, 0.04],
            [-0.022, 0.018],
          ];
          s.sub(extrude(arch, q, 0.012), { m: ember, k: 0.001 });
          s.add(
            cut(
              extrude(
                arch.map(([x, y]) => [x * 1.3, y * 1.16] as V2),
                q,
                0.006,
              ),
              extrude(arch, q, 0.05),
            ),
            { m: oldGold, k: 0.001 },
          );
        }
      for (let i = -1; i <= 1; i++) {
        s.add(cone(add(c, [i * 0.09, 0.078, 0]), add(c, [i * 0.09, i ? 0.17 : 0.23, 0]), 0.0185, 0.0015), {
          m: oldGold,
          k: 0.004,
        });
      }
    }
    langets(s, 0.42, 0.64, 0.0225, t > 3 ? oldGold : iron);
    s.add(cone([0, 0.62, 0], [0, 0.7, 0], 0.028, 0.034, 0.004), { m: t > 3 ? oldGold : iron, k: 0.004 });
    grip(s, 0.12, -0.12, 0.026, pick(t, [brown, brown, black, black, blood]));
    grip(s, -0.32, -0.48, 0.026, pick(t, [brown, brown, black, black, blood]));
    s.add(cone([0, -0.51, 0], [0, -0.59, 0], 0.028, 0.008, 0.004), { m: t > 3 ? oldGold : iron, k: 0.003 });
    s.meta.grip2 = -0.4;
    return s;
  },
  bow: t => {
    const s = mk(0.0125, 1500);
    const H = [0.54, 0.6, 0.74, 0.7, 0.72][t],
      m = pick(t, [ash, oak, bog, bone, night]),
      tr = pick(t, [brown, black, iron, brass, oldGold]),
      rec = t === 1 || t > 2;
    for (const d of [1, -1]) {
      const pts: V3[] = rec
        ? [
            [0, 0, 0.012],
            [0, d * H * 0.3, 0.04],
            [0, d * H * 0.68, -0.055],
            [0, d * H * 0.92, -0.135],
            [0, d * H * 1.06, -0.085],
          ]
        : [
            [0, 0, 0],
            [0, d * H * 0.4, -0.01],
            [0, d * H * 0.78, -0.08],
            [0, d * H, -0.17],
          ];
      s.add(
        warp(
          tube(pts, t === 3 ? [0.02, 0.019, 0.016, 0.0125, 0.004] : [0.0185, 0.0175, 0.0145, 0.0105, 0.005], 6),
          () => 0,
          0,
        ),
        { m, k: 0.002 },
      );
      const tip: V3 = rec ? [0, d * H * 0.985, -0.112] : [0, d * H * 0.965, -0.153];
      s.add(limb(tip, [0, 0, rec ? -0.13 : -0.17], 0.0036), { m: P.linen, k: 0 });
      s.add(
        limb(
          add(tip, [0, -d * 0.03, 0.01]),
          add(tip, [0, d * (rec ? 0.05 : 0.03), rec ? 0.03 : -0.016]),
          0.0115,
          0.004,
        ),
        { m: tr, k: 0.002 },
      );
      for (const q of [0.24, 0.27, 0.62, 0.65]) {
        const a = v.lerp(pts[0], pts[1], 0),
          p: V3 = rec
            ? q < 0.5
              ? [0, d * H * q, 0.036]
              : [0, d * H * q, -0.038]
            : q < 0.5
              ? [0, d * H * q, -0.004]
              : [0, d * H * q, -0.05];
        void a;
        if (t) s.add(torus(p, q < 0.5 ? 0.0185 : 0.0165, 0.0046, rot(q < 0.5 ? 0 : d * 22, 0, 0)), { m: tr, k: 0.001 });
      }
      if (t === 3)
        for (let i = 0; i < 6; i++)
          s.add(
            limb(
              [0, d * H * (0.3 + i * 0.08), 0.045 - i * 0.017],
              [0, d * H * (0.33 + i * 0.09), 0.082 - i * 0.02],
              0.0092,
              0.002,
            ),
            { m: bone, k: 0.004 },
          );
      if (t === 4) {
        s.add(
          extrude(
            [
              [0, 0],
              [0.055, 0.05],
              [0.05, 0.2],
              [0.018, 0.33],
              [0.008, 0.16],
            ].map(([z, y]) => [z, d * y] as V2),
            [0, d * 0.13, 0.03],
            0.0055,
            rot(0, -90, 0),
            0.001,
            0.02,
          ),
          { m: oldGold, k: 0.002 },
        );
      }
    }
    grip(s, 0.075, -0.075, 0.022, pick(t, [brown, black, blood, black, black]), tr);
    if (t === 3) skullAt(s, [0, 0.11, 0.045], 0.3, 0, bone);
    if (t === 4) gem(s, [0, 0.0, 0.036], 0.017, sun, oldGold, rot(90, 0, 0));
    s.meta.hand = 'L';
    return s;
  },
  staff: t => {
    const s = mk(0.0145, 1700);
    const m = pick(t, [ash, oak, iron, bog, night]);
    if (t !== 3 && t !== 0) pole(s, -0.78, 0.75, 0.0175, pick(t, [ash, oak, bog, bog, night]));
    if (t === 0) {
      s.add(
        rough(
          tube(
            [
              [0.01, -0.78, 0],
              [-0.012, -0.3, 0.008],
              [0.012, 0.2, -0.008],
              [-0.008, 0.6, 0],
              [0.012, 0.82, 0.01],
            ],
            [0.0155, 0.018, 0.0195, 0.022, 0.03],
            5,
          ),
          0.007,
          22,
        ),
        { m, k: 0 },
      );
      s.add(rough(ellipsoid([0.014, 0.87, 0.01], [0.044, 0.05, 0.042]), 0.022, 26, 4), { m, k: 0.02 });
      s.add(limb([0, 0.42, 0], [0.045, 0.5, 0.02], 0.0145, 0.01), { m, k: 0.01 });
      for (let i = 0; i < 4; i++) s.add(torus([-0.002, 0.68 + i * 0.013, 0], 0.024, 0.0068), { m: rope, k: 0.001 });
    }
    if (t === 1) {
      s.add(
        tube(
          [
            [0, 0.7, 0],
            [0.004, 0.9, 0],
            [0.06, 1.02, 0],
            [0.155, 0.99, 0],
            [0.165, 0.9, 0],
            [0.11, 0.87, 0],
          ],
          [0.018, 0.0195, 0.019, 0.017, 0.0145, 0.011],
          7,
        ),
        { m, k: 0.004 },
      );
      socket(s, 0.72, 0.045, 0.0225, iron);
      for (const [x, y, a] of [
        [0.028, 0.985, -45],
        [0.115, 1.018, -90],
        [0.166, 0.935, 0],
      ])
        s.add(torus([x, y, 0], 0.0195, 0.0055, rot(0, 0, a)), { m: iron, k: 0.001 });
      s.add(
        tube(
          [
            [0.165, 0.9, 0],
            [0.165, 0.86, 0.004],
            [0.16, 0.8, 0],
          ],
          [0.0035],
          3,
        ),
        { m: black, k: 0 },
      );
      skullAt(s, [0.16, 0.76, 0.0], 0.42, 0, bone);
    }
    if (t === 2) {
      s.add(
        tube(
          [
            [0, 0.72, 0],
            [0.004, 0.94, 0],
            [0.09, 1.02, 0],
            [0.155, 0.95, 0],
          ],
          [0.018, 0.0155, 0.0135, 0.0095],
          6,
        ),
        { m, k: 0.004 },
      );
      s.add(
        tube(
          [
            [0, 0.86, 0],
            [0.04, 0.9, 0],
            [0.085, 1.0, 0],
          ],
          [0.0085],
          4,
        ),
        { m, k: 0.003 },
      );
      s.add(cone([0, 0.92, 0], [-0.012, 1.1, 0], 0.0135, 0.0015), { m, k: 0.004 });
      const c: V3 = [0.155, 0.81, 0];
      s.add(rough(ellipsoid(c, [0.022, 0.042, 0.022]), 0.004, 40), { m: sun, k: 0 });
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047;
        s.add(
          limb(
            add(c, [Math.cos(a) * 0.042, -0.062, Math.sin(a) * 0.042]),
            add(c, [Math.cos(a) * 0.052, 0.06, Math.sin(a) * 0.052]),
            0.0055,
          ),
          { m, k: 0.002 },
        );
      }
      s.add(cone(add(c, [0, 0.055, 0]), add(c, [0, 0.112, 0]), 0.066, 0.012, 0.004), { m, k: 0.003 });
      s.add(cone(add(c, [0, -0.076, 0]), add(c, [0, -0.058, 0]), 0.044, 0.05, 0.004), { m, k: 0.003 });
      s.add(torus(add(c, [0, 0.127, 0]), 0.0135, 0.0045, rot(90, 0, 0)), { m, k: 0 });
    }
    if (t === 3) {
      s.add(
        tube(
          [
            [0.01, -0.78, 0],
            [-0.015, -0.3, 0.01],
            [0.012, 0.2, -0.01],
            [-0.008, 0.62, 0],
            [0.055, 0.8, 0.012],
            [0.05, 0.95, 0.01],
            [-0.004, 1.06, 0],
          ],
          [0.0145, 0.018, 0.0205, 0.0225, 0.0185, 0.0145, 0.003],
          6,
        ),
        { m, k: 0.004 },
      );
      s.add(
        tube(
          [
            [-0.006, 0.58, 0],
            [-0.072, 0.76, 0],
            [-0.082, 0.9, 0],
            [-0.03, 1.0, 0.01],
          ],
          [0.0205, 0.0175, 0.014, 0.003],
          6,
        ),
        { m, k: 0.008 },
      );
      s.add(
        tube(
          [
            [0, 0.62, 0],
            [0.004, 0.72, 0.055],
            [-0.01, 0.84, 0.052],
          ],
          [0.0165, 0.0135, 0.002],
          5,
        ),
        { m, k: 0.008 },
      );
      s.add(
        tube(
          [
            [0.055, 0.8, 0.01],
            [0.12, 0.9, 0],
            [0.125, 1.03, 0.01],
          ],
          [0.0145, 0.0105, 0.002],
          5,
        ),
        { m, k: 0.006 },
      );
      s.add(
        tube(
          [
            [-0.08, 0.84, 0],
            [-0.14, 0.95, 0],
            [-0.13, 1.06, 0],
          ],
          [0.0125, 0.0092, 0.002],
          5,
        ),
        { m, k: 0.006 },
      );
      s.add(
        extrude(
          [
            [-0.03, -0.045],
            [0.02, -0.055],
            [0.036, 0.01],
            [0.01, 0.08],
            [-0.024, 0.045],
          ],
          [-0.014, 0.82, 0.005],
          0.0225,
          rot(0, 30, 6),
          0.001,
          0.035,
        ),
        { m: frost, k: 0 },
      );
      for (let i = 0; i < 9; i++)
        s.add(torus([-0.004, 0.5 + i * 0.012, 0], 0.0235, 0.0056, rot((i % 2) * 6 - 3, 0, 0)), { m: rope, k: 0.001 });
    }
    if (t === 4) {
      const c: V3 = [0, 0.96, 0];
      s.add(
        lathe([
          [0, 0.72],
          [0.024, 0.73],
          [0.02, 0.77],
          [0.036, 0.8],
          [0.018, 0.835],
          [0, 0.84],
        ]),
        { m: oldGold, k: 0.002 },
      );
      s.add(torus(c, 0.125, 0.0125, rot(90, 0, 0)), { m: oldGold, k: 0.003 });
      s.add(torus(c, 0.098, 0.0045, rot(90, 0, 0)), { m: night, k: 0.001 });
      for (let i = 0; i < 12; i++) {
        const a = i * 0.5236,
          L = i % 3 ? 0.17 : 0.225,
          u: V3 = [Math.cos(a), Math.sin(a), 0];
        if (i !== 9)
          s.add(limb(add(c, v.mul(u, 0.125)), add(c, v.mul(u, L)), 0.0125, 0.0012), { m: oldGold, k: 0.002 });
      }
      s.add(
        extrude(
          [
            [-0.085, -0.1],
            [0.075, -0.1],
            [-0.02, 0.085],
          ],
          c,
          0.0075,
          undefined,
          0.001,
          0.02,
        ),
        { m: night, k: 0.002 },
      );
      s.add(sphere(c, 0.03), { m: sun, k: 0 });
      s.add(torus(c, 0.031, 0.0072, rot(90, 0, 0)), { m: oldGold, k: 0.001 });
    }
    if (t === 4 || t === 2)
      for (const y of [0.3, 0.5, -0.45])
        s.add(torus([0, y, 0], 0.0185, 0.006), { m: t > 3 ? oldGold : iron, k: 0.002 });
    s.add(cone([0, -0.76, 0], [0, -0.88, 0], 0.0215, 0.004, 0.003), { m: t > 3 ? oldGold : iron, k: 0.003 });
    grip(
      s,
      0.12,
      -0.12,
      0.0215,
      pick(t, [brown, brown, black, brown, black]),
      t > 1 ? (t > 3 ? oldGold : iron) : undefined,
    );
    s.meta.grip2 = -0.42;
    return s;
  },
  shield: t => {
    const s = mk(0.0145, 2200);
    const bow = (a: Shape, k = 0.35): Shape => ({
      d: (x, y, z) => a.d(x, y, z + k * x * x + k * 0.35 * y * y) * 0.85,
      c: a.c,
      r: a.r + 0.06,
    });
    const Z = 0.022;
    const rivet = (pts: V2[], m: Mat, r = 0.0115, k = 0.35) => {
      for (const [x, y] of pts) s.add(sphere([x, y, Z - k * x * x - k * 0.35 * y * y], r), { m, k: 0.001 });
    };
    if (t === 0) {
      const lid: V2[] = [
        [-0.115, -0.42],
        [0.115, -0.42],
        [0.21, 0.17],
        [0.125, 0.4],
        [-0.125, 0.4],
        [-0.21, 0.17],
      ];
      s.add(
        planks(extrude(lid, [0, 0, 0], 0.02), x => x, 0.084, 0.007),
        { m: bog, k: 0.002 },
      );
      for (const [y, w] of [
        [-0.3, 0.14],
        [0.17, 0.205],
      ]) {
        s.add(box([0, y, 0.022], [w, 0.021, 0.005], 0.002), { m: iron, k: 0.001 });
        for (const x of [-0.85, -0.3, 0.3, 0.85]) s.add(sphere([x * w, y, 0.028], 0.0105), { m: iron, k: 0.001 });
      }
      s.add(box([0, 0.02, 0.026], [0.017, 0.3, 0.005], 0.002), { m: iron, k: 0.001 });
      s.add(torus([0, 0.3, 0.03], 0.034, 0.0062, rot(90, 0, 0)), { m: iron, k: 0.001 });
      nicks(
        s,
        [
          [0.2, 0.05],
          [-0.16, -0.16],
        ],
        0.016,
      );
    }
    if (t === 1) {
      s.add(
        planks(bow(cone([0, 0, -0.018], [0, 0, 0.018], 0.31, 0.31, 0.004)), x => x, 0.094, 0.007),
        { m: oak, k: 0.002 },
      );
      s.paint(
        inter(box([0, 0, 0], [0.4, 0.4, 0.4]), {
          d: (x, y) => Math.max(Math.abs(Math.hypot(x, y) - 0.2) - 0.035, -1),
          c: [0, 0, 0],
          r: 0.6,
        }),
        mat('5a1a18', { rough: 0.75, vary: 0.5, wear: 0.5, tx: 'wood' }),
        0.004,
      );
      s.add(bow(torus([0, 0, 0], 0.306, 0.0185, rot(90, 0, 0))), { m: iron, k: 0.002 });
      for (let i = 0; i < 4; i++) {
        const a = i * 0.785 + 0.39;
        s.add(bow(box([0, 0, 0.02], [0.3, 0.0125, 0.005], 0.002, rot(0, 0, (a * 180) / Math.PI))), {
          m: iron,
          k: 0.001,
        });
      }
      s.add(ellipsoid([0, 0, 0.018], [0.078, 0.078, 0.058]), { m: iron, k: 0.004 });
      s.add(cone([0, 0, 0.07], [0, 0, 0.125], 0.017, 0.0015), { m: iron, k: 0.004 });
      rivet(
        Array.from({ length: 16 }, (_, i) => [Math.cos(i * 0.3927) * 0.305, Math.sin(i * 0.3927) * 0.305] as V2),
        iron,
        0.0125,
      );
    }
    const heater: V2[] = [
      ...curve([-0.27, 0.34], [0, 0.385], [0.27, 0.34], 6),
      ...curve([0.27, 0.34], [0.29, -0.16], [0, -0.45], 10).slice(1),
      ...curve([0, -0.45], [-0.29, -0.16], [-0.27, 0.34], 10).slice(1, -1),
    ];
    const rim = (p: V2[], m: Mat, q = 0.9) =>
      s.add(
        bow(
          cut(
            extrude(p, [0, 0, 0.004], 0.0245),
            extrude(
              p.map(([x, y]) => [x * q, y * q] as V2),
              [0, 0, 0],
              0.2,
            ),
          ),
        ),
        { m, k: 0.001 },
      );
    if (t === 2) {
      s.add(bow(extrude(heater, [0, 0, 0], 0.018)), {
        m: mat('23262f', { rough: 0.6, vary: 0.35, wear: 0.6, tx: 'wood' }),
        k: 0,
      });
      rim(heater, steel);
      s.add(bow(sphere([0, 0.05, 0.004], 0.052)), { m: steel, k: 0.002 });
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        s.add(
          bow(
            extrude(
              [
                [-0.012, 0.062],
                [0.012, 0.062],
                [0, i % 2 ? 0.115 : 0.165],
              ],
              [0, 0.05, 0.02],
              0.005,
              rot(0, 0, (a * 180) / Math.PI),
              0.001,
            ),
          ),
          { m: steel, k: 0.001 },
        );
      }
      rivet(
        heater.map(([x, y]) => [x * 0.95, y * 0.95] as V2).filter((_, i) => i % 2 === 0),
        iron,
        0.0105,
      );
      s.sub(limb([-0.18, 0.24, 0.02], [-0.04, 0.1, 0.028], 0.0035), { k: 0.002 });
      s.sub(limb([0.08, -0.08, 0.02], [0.17, -0.02, 0.016], 0.0035), { k: 0.002 });
    }
    if (t === 3) {
      const door: V2[] = [
        [-0.225, -0.43],
        [0.225, -0.43],
        [0.225, 0.12],
        ...curve([0.225, 0.12], [0.2, 0.36], [0, 0.46], 6).slice(1),
        ...curve([0, 0.46], [-0.2, 0.36], [-0.225, 0.12], 6).slice(1),
      ];
      s.add(
        planks(extrude(door, [0, 0, 0], 0.024), x => x, 0.09, 0.008),
        { m: bog, k: 0.002 },
      );
      s.add(
        cut(
          extrude(door, [0, 0, 0.004], 0.027),
          extrude(
            door.map(([x, y]) => [x * 0.9, y * 0.93] as V2),
            [0, 0, 0],
            0.2,
          ),
        ),
        { m: iron, k: 0.001 },
      );
      for (const y of [-0.24, 0.12]) {
        s.add(box([-0.03, y, 0.028], [0.185, 0.0165, 0.005], 0.002), { m: iron, k: 0.001 });
        for (const e of [1, -1])
          s.add(
            tube(
              [
                [0.1, y, 0.03],
                [0.15, y + e * 0.02, 0.03],
                [0.165, y + e * 0.065, 0.03],
                [0.13, y + e * 0.075, 0.03],
              ],
              [0.0125, 0.0105, 0.0088, 0.004],
              5,
            ),
            { m: iron, k: 0.002 },
          );
        for (const x of [-0.17, -0.08, 0.02]) s.add(sphere([x, y, 0.034], 0.011), { m: iron, k: 0.001 });
      }
      skullAt(s, [0, -0.045, 0.02], 0.55, 0, iron);
      s.add(torus([0, -0.1, 0.055], 0.042, 0.0088, rot(76, 0, 0)), { m: brass, k: 0.001 });
    }
    if (t === 4) {
      s.add(bow(extrude(heater, [0, 0, 0], 0.0185)), { m: night, k: 0 });
      rim(heater, oldGold, 0.915);
      s.add(bow(torus([0, 0.03, 0.018], 0.13, 0.0085, rot(90, 0, 0))), { m: oldGold, k: 0.002 });
      s.add(bow(sphere([0, 0.03, 0.0], 0.058)), { m: sun, k: 0 });
      s.add(bow(torus([0, 0.03, 0.02], 0.056, 0.0085, rot(90, 0, 0))), { m: oldGold, k: 0.001 });
      for (let i = 0; i < 12; i++) {
        const a = i * 30,
          L = i % 3 ? 0.125 : i === 6 ? 0.36 : 0.215;
        s.add(
          bow(
            extrude(
              [
                [-0.0145, 0.066],
                [0.0145, 0.066],
                [0, L],
              ],
              [0, 0.03, 0.02],
              0.0068,
              rot(0, 0, a),
              0.001,
            ),
          ),
          { m: oldGold, k: 0.001 },
        );
      }
    }
    s.add(limb([0, 0.09, -0.05], [0, -0.09, -0.05], 0.0165), { m: black, k: 0.003 });
    s.meta.hand = 'L';
    return s;
  },
  quiver: t => {
    const s = mk(0.0125, 1400);
    const m = pick(t, [
        brown,
        mat('5a4a3a', { rough: 1, vary: 0.45, wear: 0.35, tx: 'fur' }),
        black,
        mat('2f4244', { rough: 0.6, vary: 0.3, wear: 0.5, tx: 'leather' }),
        night,
      ]),
      tr = pick(t, [tan, tan, iron, brass, oldGold]);
    s.add(cut(cone([0, -0.29, 0], [0, 0.24, 0], 0.052, 0.07, 0.01), cone([0, 0.12, 0], [0, 0.3, 0], 0.055, 0.062)), {
      m,
      k: 0,
    });
    for (const [y, r] of [
      [0.232, 0.0705],
      [0.1, 0.0675],
      [-0.1, 0.06],
      [-0.265, 0.0535],
    ])
      s.add(torus([0, y, 0], r, 0.0082), { m: tr, k: 0.002 });
    s.add(cone([0, -0.28, 0], [0, -0.335, 0], 0.05, 0.02, 0.006), { m: tr, k: 0.002 });
    s.add(
      R.strap(
        [
          [0.068, 0.17, 0.02],
          [0.11, 0, 0.03],
          [0.058, -0.17, 0.02],
        ],
        0.0115,
      ),
      { m: brown, k: 0.002 },
    );
    if (t === 2 || t === 3)
      for (let i = 0; i < 5; i++)
        s.add(torus([0, 0.06 - i * 0.026, 0.0], 0.0655 - i * 0.001, 0.0036, rot(0, 0, i % 2 ? 16 : -16)), {
          m: tr,
          k: 0.001,
        });
    if (t === 4) {
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047;
        s.add(
          limb(
            [Math.cos(a) * 0.066, 0.09, Math.sin(a) * 0.066],
            [Math.cos(a) * 0.058, -0.09, Math.sin(a) * 0.058],
            0.0055,
          ),
          { m: oldGold, k: 0.001 },
        );
      }
      gem(s, [0, 0.0, 0.064], 0.018, sun, oldGold);
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.898,
        r = i ? 0.036 : 0,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        h = 0.36 + ((i * 5) % 4) * 0.022;
      s.add(limb([x, 0.1, z], [x * 1.25, h, z * 1.25], 0.0052), { m: ash, k: 0 });
      for (const q of [0, 120, 240]) {
        const u = rot(0, q + i * 20, 0);
        s.add(box(add([x * 1.25, h - 0.045, z * 1.25], apply3(u, [0.0125, 0, 0])), [0.0115, 0.034, 0.0022], 0.001, u), {
          m: pick(t, [P.linenDirty, blood, P.linenDirty, salt, oldGold]),
          k: 0,
        });
      }
    }
    s.meta.back = true;
    return s;
  },
  orb: t => {
    const s = mk(0.0115, 1500);
    const f = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    if (t === 0) {
      s.add(
        lathe([
          [0, 0],
          [0.1, 0],
          [0.108, 0.014],
          [0.08, 0.02],
          [0.03, 0.026],
          [0.024, 0.045],
          [0.05, 0.062],
          [0, 0.065],
        ]),
        { m: iron, k: 0 },
      );
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.5;
        s.add(tube([f(a, 0.04, 0.055), f(a, 0.064, 0.085), f(a, 0.055, 0.13)], [0.0085, 0.0075, 0.0015], 4), {
          m: iron,
          k: 0.002,
        });
      }
      s.add(
        rough(
          cutS(
            0.012,
            cone([0, 0.06, 0], [0, 0.175, 0], 0.046, 0.041, 0.008),
            ellipsoid([0, 0.185, 0], [0.032, 0.022, 0.032]),
          ),
          0.006,
          24,
        ),
        { m: wax, k: 0.002 },
      );
      for (const [a, y] of [
        [1.2, 0.09],
        [2, 0.11],
        [0.3, 0.075],
        [3.6, 0.09],
      ])
        s.add(limb(f(a, 0.043, 0.165), f(a, 0.049, y), 0.0085, 0.0125), { m: wax, k: 0.005 });
      s.add(
        smooth(
          0.01,
          ellipsoid([0, 0.205, 0], [0.0135, 0.026, 0.0135]),
          limb([0, 0.21, 0], [0.004, 0.262, 0], 0.009, 0.001),
        ),
        { m: sun, k: 0 },
      );
    }
    if (t === 1) {
      skullAt(s, [0, 0.12, 0], 1.25, 0, bone);
      s.both(d => s.add(sphere([d * 0.042, 0.13, 0.068], 0.024), { m: ember, k: 0 }));
      s.add(torus([0, 0.175, -0.008], 0.097, 0.0072, rot(8, 0, 0)), { m: iron, k: 0.001 });
      s.add(
        tube(
          [
            [0, 0.175, 0.094],
            [0, 0.235, 0.05],
            [0, 0.245, -0.03],
            [0, 0.18, -0.1],
          ],
          [0.0075],
          5,
        ),
        { m: iron, k: 0.001 },
      );
      s.add(torus([0, 0.27, 0.01], 0.022, 0.0062, rot(90, 0, 0)), { m: iron, k: 0 });
      s.add(
        lathe([
          [0, 0.012],
          [0.07, 0.016],
          [0.076, 0.0],
          [0.03, -0.018],
          [0, -0.05],
        ]),
        { m: iron, k: 0.003 },
      );
    }
    if (t === 2) {
      s.add(
        lathe([
          [0, 0],
          [0.036, 0.004],
          [0.022, 0.024],
          [0.08, 0.06],
          [0.096, 0.112],
          [0.09, 0.128],
          [0, 0.128],
        ]),
        { m: brass, k: 0 },
      );
      s.add(
        cut(
          lathe([
            [0, 0.13],
            [0.092, 0.13],
            [0.086, 0.165],
            [0.05, 0.215],
            [0.018, 0.24],
            [0.012, 0.262],
            [0, 0.265],
          ]),
          ...[0, 1, 2, 3, 4, 5].map(i =>
            extrude(
              [
                [-0.015, -0.022],
                [0.015, -0.022],
                [0.012, 0.008],
                [0, 0.028],
                [-0.012, 0.008],
              ],
              f(i * 1.047, 0.072, 0.172),
              0.04,
              rot(0, 90 - i * 60, 0),
            ),
          ),
          sphere([0, 0.14, 0], 0.066),
        ),
        { m: brass, k: 0 },
      );
      s.add(rough(sphere([0, 0.135, 0], 0.062), 0.012, 22), { m: ember, k: 0 });
      s.add(torus([0, 0.129, 0], 0.095, 0.0062), { m: brass, k: 0.001 });
      for (let i = 0; i < 3; i++) chain(s, f(i * 2.094 + 0.5, 0.096, 0.135), [0, 0.42, 0], 9, 0.0125, brass);
      s.add(torus([0, 0.435, 0], 0.024, 0.0058, rot(90, 0, 0)), { m: brass, k: 0 });
    }
    if (t === 3) {
      s.add(
        lathe([
          [0, -0.02],
          [0.088, -0.016],
          [0.09, 0.004],
          [0.066, 0.016],
          [0.07, 0.036],
          [0, 0.036],
        ]),
        { m: brass, k: 0.002 },
      );
      s.add(
        lathe([
          [0, 0.236],
          [0.07, 0.236],
          [0.076, 0.25],
          [0.04, 0.28],
          [0.014, 0.32],
          [0, 0.36],
        ]),
        { m: brass, k: 0.002 },
      );
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047;
        s.add(limb(f(a, 0.063, 0.03), f(a, 0.063, 0.24), 0.0068), { m: brass, k: 0.002 });
        s.add(cone(f(a, 0.068, 0.245), f(a, 0.078, 0.29), 0.0085, 0.001), { m: brass, k: 0.002 });
      }
      s.add(longbone([-0.008, 0.045, 0], [0.012, 0.23, 0], 0.019), { m: glow('c8ecff', 0.5), k: 0 });
      for (const y of [0.09, 0.18]) s.add(torus([0, y, 0], 0.064, 0.0046), { m: brass, k: 0.001 });
    }
    if (t === 4) {
      s.add(
        cut(
          lathe([
            [0, 0],
            [0.056, 0],
            [0.095, 0.05],
            [0.1, 0.1],
            [0.075, 0.165],
            [0.046, 0.185],
            [0.058, 0.21],
            [0, 0.21],
          ]),
          ...[0, 1, 2, 3, 4].map(i =>
            tube(
              [
                f(i * 1.257, 0.1, 0.03),
                f(i * 1.257 + 0.25, 0.106, 0.075),
                f(i * 1.257 - 0.05, 0.1, 0.115),
                f(i * 1.257 + 0.15, 0.078, 0.165),
              ],
              [0.0035, 0.0075, 0.0055, 0.003],
              4,
            ),
          ),
        ),
        { m: night, k: 0 },
      );
      s.add(sphere([0, 0.085, 0], 0.09), { m: ember, k: 0 });
      s.add(rough(ellipsoid([0, 0.212, 0], [0.046, 0.042, 0.046]), 0.024, 24), { m: ember, k: 0 });
      s.add(torus([0, 0.188, 0], 0.052, 0.0088), { m: oldGold, k: 0.002 });
      s.add(torus([0, 0.008, 0], 0.062, 0.0095), { m: oldGold, k: 0.002 });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094 + 0.7;
        s.add(
          tube(
            [f(a, 0.05, 0.19), f(a, 0.095, 0.185), f(a, 0.11, 0.13), f(a, 0.098, 0.09)],
            [0.0078, 0.0085, 0.0075, 0.002],
            6,
          ),
          { m: oldGold, k: 0.002 },
        );
      }
    }
    s.meta.hand = 'L';
    return s;
  },
};

// ---------------------------------------------------------------- armour, on nobody
/** Where the joints of an average wearer are. */
const wearer = () => R.humanoid(new Sculpt(''), { h: 1.84, shoulder: 0.195, hip: 0.1 });
const linenM = mat('575040', { rough: 0.95, vary: 0.35, wear: 0.35, tx: 'cloth' });
const clothM = (h: string, t = 0.3) => mat(h, { rough: 0.95, vary: 0.3, wear: 0.3, tint: t, tx: 'cloth' });
const RIM = 0.007;
/** A garment with nobody in it: chest, waist and skirt, short sleeves, a dark neck. */
function coat(
  s: Sculpt,
  J: R.Joints,
  m: Mat,
  o: {
    trim: Mat;
    len: number;
    flare: number;
    sleeve: number;
    open?: boolean;
    folds?: number;
    w?: number;
    wide?: number;
  },
) {
  const w = o.w ?? 1,
    C = add(J.chest, [0, 0.07, 0]),
    H = J.hips;
  const body = smooth(
    0.06,
    ellipsoid(C, [0.165 * w, 0.155, 0.112 * w]),
    ellipsoid(add(J.spine, [0, 0.03, 0]), [0.128 * w, 0.14, 0.095 * w]),
    limb(add(J.neck, [-0.12, -0.045, 0]), add(J.neck, [0.12, -0.045, 0]), 0.055),
  );
  const bottom = H[1] - o.len;
  const sk = barrel(
    [0, (H[1] + 0.08 + bottom) / 2, 0],
    0.15 * w + o.flare * 0.5,
    0.115 * w + o.flare * 0.45,
    (H[1] + 0.08 - bottom) / 2,
    o.flare / (o.len + 0.08),
  );
  const n = o.folds ?? 9;
  const skirt: Shape = {
    d: (x, y, z) => {
      const a = Math.atan2(z, x),
        t = Math.max(0, Math.min(1, (H[1] + 0.06 - y) / o.len));
      return sk.d(x, y, z) + 0.013 * t * (Math.sin(a * n) + 0.4 * Math.sin(a * n * 1.7 + 1));
    },
    c: sk.c,
    r: sk.r + 0.03,
  };
  const sleeves: Shape[] = [];
  s.both((d, S) => {
    const f = A_.frame(J['arm' + S], J['fore' + S], d);
    sleeves.push(limb(f(-0.1), f(o.sleeve), 0.068 * w, 0.06 * w + (o.wide ?? 0)));
  });
  const whole: Shape = {
    d: (x, y, z) => {
      let q = body.d(x, y, z);
      const k = y > H[1] + 0.06 ? 1e3 : skirt.d(x, y, z);
      const h = Math.max(0.05 - Math.abs(q - skirt.d(x, y, z)), 0) / 0.05;
      q =
        y > H[1] + 0.12 ? q : Math.min(q, y > H[1] + 0.06 ? skirt.d(x, y, z) + (y - H[1] - 0.06) : k) - h * h * 0.0125;
      for (const a of sleeves) {
        const e = a.d(x, y, z),
          g = Math.max(0.04 - Math.abs(q - e), 0) / 0.04;
        q = Math.min(q, e) - g * g * 0.01;
      }
      return (q + 0.0035 * Math.sin(y * 34 + x * 9) * Math.max(0, 1 - Math.abs(y - H[1] - 0.12) * 7)) * 0.8;
    },
    c: add(J.spine, [0, -o.len * 0.3, 0]),
    r: 0.75,
  };
  const cutters: Shape[] = [
    inv(ellipsoid(add(J.neck, [0, 0.0, 0.028]), [0.076, 0.062, 0.09])),
    halfspace([0, bottom, 0], [0, -1, 0]),
  ];
  s.both((d, S) => {
    const f = A_.frame(J['arm' + S], J['fore' + S], d);
    const hs = halfspace(f(o.sleeve - 0.04), v.norm(v.sub(J['fore' + S], J['arm' + S]))),
      arm = limb(f(-0.2), f(2), 0.1);
    cutters.push({ d: (x, y, z) => Math.min(hs.d(x, y, z), -arm.d(x, y, z)), c: hs.c, r: 1e6 });
  });
  if (o.open)
    cutters.push(
      inv(
        extrude(
          [
            [-0.012, H[1] + 0.02],
            [0.012, H[1] + 0.02],
            [0.075, bottom - 0.2],
            [-0.075, bottom - 0.2],
          ],
          [0, 0, 0.3],
          0.3,
        ),
      ),
    );
  plate(s, whole, cutters, { m, trim: o.trim, b: 'x', t: 0.008, rim: RIM });
  return whole;
}
/** Paint only a band of a coat's own skin. */
const band = (whole: Shape, f: (x: number, y: number, z: number) => number, t = 0.012): Shape => ({
  d: (x, y, z) => Math.max(Math.abs(whole.d(x, y, z)) - t, f(x, y, z)),
  c: whole.c,
  r: whole.r,
});
const buckleAt = (s: Sculpt, c: V3, r: number, m: Mat) => {
  s.add(torus(c, r, r * 0.26, rot(90, 0, 0)), { m, k: 0.001 });
  s.add(limb(add(c, [0, r, 0.002]), add(c, [0, -r, 0.002]), r * 0.17), { m, k: 0.001 });
};
/** A pair of hands or boots, stood up side by side. */
const handJ = (): R.Joints => {
  const J: any = {};
  for (const [S, d] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    const M = rot(0, 0, d * 38),
      u = apply3(M, [0, -1, 0]);
    J['hand' + S] = [d * 0.15, 0, 0];
    J['fore' + S] = add(J['hand' + S], v.mul(u, -0.24));
    J['arm' + S] = add(J['fore' + S], v.mul(u, -0.28));
  }
  return J;
};
export const A: Record<string, (t: number) => Sculpt> = {
  head: t => {
    const s = mk(0.0115, 1600);
    const J = wearer();
    const H = J.head,
      g = (x: number, y: number, z: number): V3 => add(H, [x, y, z]);
    const dark = () => s.add(ellipsoid(g(0, 0.12, -0.005), [0.076, 0.105, 0.088]), { m: INK, k: 0 });
    if (t === 0) {
      A_.hood(s, J, clothM('3b3026'), { q: 1.05, peak: 0.05, hem: brown });
      s.add(ellipsoid(g(0, 0.115, 0.01), [0.082, 0.105, 0.095]), { m: INK, k: 0 });
      return s;
    }
    if (t === 1) {
      dark();
      plate(s, ellipsoid(g(0, 0.155, 0), [0.103, 0.118, 0.118]), [halfspace(g(0, 0.152, 0), [0, -1, 0])], {
        m: iron,
        trim: iron,
        b: 'x',
      });
      s.add(
        cut(
          lathe(
            [
              [0.09, 0.158],
              [0.165, 0.118],
              [0.178, 0.108],
              [0.17, 0.104],
              [0.09, 0.146],
            ],
            [H[0], H[1], H[2]],
          ),
          ellipsoid(g(0, 0.14, 0), [0.092, 0.1, 0.105]),
        ),
        { m: iron, k: 0.004 },
      );
      s.add(torus(g(0, 0.106, 0), 0.173, 0.0068), { m: iron, k: 0.002 });
      s.add(
        tube(
          [g(0, 0.16, 0.121), g(0, 0.24, 0.092), g(0, 0.277, 0), g(0, 0.24, -0.092), g(0, 0.16, -0.121)],
          [0.0085],
          6,
        ),
        { m: iron, k: 0.004 },
      );
      for (let i = 0; i < 10; i++)
        s.add(sphere(g(Math.cos(i * 0.628) * 0.109, 0.17, Math.sin(i * 0.628) * 0.123), 0.0072), { m: iron, k: 0.001 });
      s.add(
        cutS(
          0.004,
          R.scales(cone(g(0, 0.13, -0.01), g(0, -0.03, -0.01), 0.095, 0.115), 0.02, 0.004),
          ellipsoid(g(0, 0.08, 0.1), [0.062, 0.12, 0.09]),
          cone(g(0, 0.14, -0.01), g(0, -0.06, -0.01), 0.082, 0.104),
        ),
        { m: Q.mail, k: 0.002 },
      );
      return s;
    }
    dark();
    if (t === 2) {
      plate(
        s,
        smooth(
          0.03,
          ellipsoid(g(0, 0.16, -0.004), [0.098, 0.108, 0.115]),
          cone(g(0, 0.0, -0.004), g(0, 0.12, -0.004), 0.09, 0.096),
        ),
        [halfspace(g(0, -0.02, 0), [0, -1, 0.25])],
        { m: steel, trim: brass, b: 'x' },
      );
      s.add(tube([g(0, 0.23, 0.085), g(0, 0.278, 0), g(0, 0.22, -0.1), g(0, 0.1, -0.122)], [0.0105], 6), {
        m: steel,
        k: 0.006,
      });
      const V: Shape = {
        d: (x, y, z) => {
          const X = Math.abs(x - H[0]),
            Y = y - H[1] - 0.105,
            Zz = z - H[2];
          const keel = 0.128 - X * 0.82 - Math.abs(Y) * (Y > 0 ? 0.32 : 0.42);
          return Math.max((Zz - keel) * 0.7, (X - 0.101) * 0.9);
        },
        c: g(0, 0.105, 0.06),
        r: 0.16,
      };
      plate(
        s,
        V,
        [
          halfspace(g(0, 0, 0.018), [0, 0, -1]),
          halfspace(g(0, 0.188, 0.05), [0, 1, 0.2]),
          halfspace(g(0, 0.012, 0.05), [0, -1, 0.3]),
        ],
        { m: steel, trim: brass, b: 'x', t: 0.006, rim: 0.0062 },
      );
      s.both(d => {
        s.sub(box(g(d * 0.045, 0.15, 0.08), [0.036, 0.0056, 0.06], 0.002, rot(0, 0, d * -4)), { m: INK, k: 0.001 });
        for (let i = 0; i < 3; i++)
          for (let k = 0; k < 3; k++)
            s.sub(
              limb(
                g(d * (0.026 + i * 0.017), 0.092 - k * 0.018, 0.05),
                g(d * (0.026 + i * 0.017), 0.092 - k * 0.018, 0.16),
                0.0042,
              ),
              { m: INK, k: 0.001 },
            );
        s.add(cone(g(d * 0.095, 0.14, 0.006), g(d * 0.114, 0.14, 0.006), 0.022, 0.017, 0.004), { m: brass, k: 0.002 });
      });
    }
    if (t === 3) {
      const hex: V2[] = [
        [-0.075, -0.05],
        [0.075, -0.05],
        [0.112, 0.15],
        [0.07, 0.27],
        [-0.07, 0.27],
        [-0.112, 0.15],
      ];
      plate(s, extrude(hex, g(0, 0, 0.0), 0.105, undefined, 0.02), [halfspace(g(0, -0.036, 0), [0, -1, 0])], {
        m: iron,
        trim: iron,
        b: 'x',
      });
      s.add(
        cut(
          extrude(
            hex.map(([x, y]) => [x * 1.02, y] as V2),
            g(0, 0, 0.104),
            0.008,
          ),
          extrude(
            hex.map(([x, y]) => [x * 0.8, 0.11 + (y - 0.11) * 0.84] as V2),
            g(0, 0, 0.104),
            0.1,
          ),
        ),
        { m: iron, k: 0.002 },
      );
      s.both(d => {
        s.sub(box(g(d * 0.043, 0.148, 0.11), [0.029, 0.0062, 0.04], 0.001, rot(0, 0, d * 7)), { m: INK, k: 0.001 });
        for (const y of [0.235, 0.15, 0.02])
          s.add(sphere(g(d * (y > 0.2 ? 0.075 : y > 0.1 ? 0.097 : 0.082), y, 0.113), 0.0085), { m: brass, k: 0.001 });
        for (let i = 0; i < 4; i++)
          s.sub(box(g(d * (0.017 + i * 0.0135), 0.065, 0.112), [0.0032, 0.028, 0.03], 0.001), { m: INK, k: 0.001 });
      });
      s.add(box(g(0, 0.125, 0.115), [0.0082, 0.115, 0.007], 0.002), { m: brass, k: 0.001 });
      s.add(box(g(0, 0.178, 0.115), [0.05, 0.0075, 0.007], 0.002), { m: brass, k: 0.001 });
    }
    if (t === 4) {
      plate(
        s,
        smooth(
          0.026,
          cone(g(0, -0.012, 0.006), g(0, 0.175, 0), 0.093, 0.102, 0.02),
          ellipsoid(g(0, 0.186, -0.002), [0.1, 0.086, 0.106]),
          limb(g(0, 0.2, 0.09), g(0, -0.005, 0.112), 0.011, 0.02),
        ),
        [halfspace(g(0, -0.026, 0), [0, -1, 0.22])],
        { m: night, trim: oldGold, b: 'x' },
      );
      s.both(d => {
        s.sub(box(g(d * 0.045, 0.132, 0.1), [0.034, 0.0062, 0.05], 0.003, rot(0, 0, d * 5)), { m: INK, k: 0.002 });
        s.add(
          tube(
            [g(d * 0.008, 0.112, 0.128), g(d * 0.03, 0.115, 0.118), g(d * 0.075, 0.15, 0.08), g(d * 0.1, 0.18, 0.02)],
            [0.0055, 0.0062, 0.0062, 0.004],
            5,
          ),
          { m: oldGold, k: 0.002 },
        );
        for (let i = 0; i < 5; i++)
          s.sub(box(g(d * (0.018 + i * 0.012), 0.05, 0.118 - i * 0.004), [0.0028, 0.03 - i * 0.003, 0.03], 0.001), {
            m: INK,
            k: 0.001,
          });
      });
      const B = (a: number, y: number, r = 1): V3 => g(Math.cos(a) * 0.106 * r, y, Math.sin(a) * 0.111 * r);
      s.add(
        tube(
          Array.from({ length: 21 }, (_, i) => B((i / 20) * 6.2832, 0.2)),
          [0.0112],
          1,
        ),
        { m: oldGold, k: 0.002 },
      );
      for (let i = 0; i < 11; i++) {
        const a = 1.5708 + (i - 5) * 0.52,
          q = i === 5 ? 0.13 : i % 2 ? 0.062 : 0.092;
        s.add(limb(B(a, 0.2), B(a, 0.2 + q, 1.12), 0.0125, 0.0014), { m: oldGold, k: 0.004 });
      }
      gem(s, g(0, 0.202, 0.115), 0.0135, ruby, oldGold);
    }
    return s;
  },
  robe: t => {
    const s = mk(0.0145, 2000);
    const J = wearer();
    const m = pick(t, [
        clothM('544c3d', 0.1),
        clothM('19171b'),
        clothM('6e654f', 0.1),
        clothM('360b10'),
        clothM('121633', 0.6),
      ]),
      tr = pick(t, [linenM, iron, blood, oldGold, oldGold]);
    const w = coat(s, J, m, {
      trim: tr,
      len: [0.62, 0.62, 0.62, 0.66, 0.68][t],
      flare: [0.05, 0.075, 0.075, 0.11, 0.11][t],
      sleeve: [0.86, 1.1, 1.0, 1.15, 1.2][t],
      wide: [0, 0.012, 0.012, 0.032, 0.036][t],
      folds: 9,
      w: 0.96,
      open: t === 1,
    });
    const y0 = J.hips[1] + 0.13;
    if (t < 3) A_.girdle(s, J, [0.137, 0.105], 0.13, 0.014, t ? black : rope, t ? iron : rope, []);
    if (t === 0) {
      s.sub(rough(ellipsoid([0.09, J.hips[1] - 0.45, 0.17], [0.06, 0.12, 0.1]), 0.05, 14), { k: 0.004 });
    }
    if (t > 1) {
      s.paint(
        band(w, x => Math.abs(x) - (t === 2 ? 0.017 : 0.03)),
        tr,
        0.002,
      );
      if (t === 2)
        s.paint(
          band(w, (_x, y) => Math.abs(y - J.chest[1] - 0.075) - 0.014),
          tr,
          0.002,
        );
    }
    if (t > 2) {
      s.paint(
        band(w, (_x, y) => Math.abs(y - J.hips[1] + (t === 3 ? 0.6 : 0.6)) - 0.022),
        tr,
        0.002,
      );
      A_.girdle(s, J, [0.137, 0.106], 0.13, 0.021, black, oldGold, []);
      s.both((_d, S) =>
        A_.pauldron(s, J, S, t === 3 ? m : night, oldGold, { r: 0.092, n: t === 3 ? 1 : 2, tilt: 12, ridge: t === 4 }),
      );
      gem(s, add(J.chest, [0, 0.13, 0.118]), 0.02, t === 3 ? ruby : frost, oldGold, rot(80, 0, 0));
    }
    if (t === 4)
      for (let i = 0; i < 5; i++) {
        const y = y0 - 0.1 - i * 0.1;
        s.paint(
          band(w, (x, yy) => Math.abs(Math.hypot(x, yy - y) - 0.021) - 0.0042),
          glow('9ac8ff', 0.8),
          0.001,
        );
      }
    if (t === 1)
      for (let i = 0; i < 6; i++)
        s.add(sphere([0, y0 + 0.05 + i * 0.045, 0.106 + (i > 1 ? 0.012 : 0) - (i > 4 ? 0.012 : 0)], 0.0078), {
          m: iron,
          k: 0.001,
        });
    return s;
  },
  mail: t => {
    const s = mk(0.0145, 2000);
    const J = wearer();
    const m = pick(t, [
        brown,
        black,
        Q.mail,
        Q.mail,
        mat('25242b', { rough: 0.4, metal: 0.88, vary: 0.2, wear: 0.4, tx: 'mail' }),
      ]),
      tr = pick(t, [tan, iron, iron, brass, oldGold]);
    const w = coat(s, J, m, {
      trim: tr,
      len: [0.16, 0.24, 0.26, 0.34, 0.34][t],
      flare: [0.025, 0.04, 0.035, 0.05, 0.05][t],
      sleeve: [0.3, 0.42, 0.62, 0.62, 0.7][t],
      folds: 7,
      w: 1.0,
      open: t === 3 || t === 1,
    });
    if (t === 0) {
      s.sub(
        band(w, (x, y, z) => Math.max(Math.abs(x) - 0.004, z < 0 ? 1 : -1, J.spine[1] + 0.05 - y), 0.02),
        { m: INK, k: 0.002 },
      );
      for (let i = 0; i < 6; i++) {
        const y = J.chest[1] + 0.12 - i * 0.045,
          z = 0.118 - Math.max(0, i - 3) * 0.009;
        for (const d of [1, -1])
          s.add(limb([-0.024 * d, y, z], [0.024 * d, y - 0.028, z - 0.002], 0.0046), { m: tan, k: 0.001 });
      }
    }
    if (t === 1)
      for (let r = 0; r < 6; r++)
        for (let i = -3; i <= 3; i++) {
          const x = (i + (r % 2) * 0.5) * 0.044,
            y = J.chest[1] + 0.13 - r * 0.055;
          for (let z = 0.16; z > 0.03; z -= 0.004)
            if (w.d(x, y, z) < 0.006) {
              s.add(sphere([x, y, z], 0.0072), { m: iron, k: 0.001 });
              break;
            }
        }
    if (t === 3) {
      s.paint(
        band(w, (x, _y, z) => Math.max(Math.abs(x) - 0.085, z < 0 ? 1 : -1), 0.012),
        clothM('18220f'),
        0.002,
      );
      const D = add(J.chest, [0, 0.055, 0]);
      s.paint(
        band(w, (x, y, z) => Math.max(Math.hypot(x, y - D[1]) - 0.022, z < 0 ? 1 : -1)),
        brass,
        0.002,
      );
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785,
          u = [Math.cos(a), Math.sin(a)];
        s.paint(
          band(w, (x, y, z) => {
            const p = x * u[0] + (y - D[1]) * u[1],
              q = Math.abs(-x * u[1] + (y - D[1]) * u[0]);
            return Math.max(q - 0.005 * (1 - (p - 0.03) / 0.032), 0.03 - p, p - 0.058, z < 0 ? 1 : -1);
          }),
          brass,
          0.001,
        );
      }
    }
    if (t > 1) {
      s.both((_d, S) =>
        A_.pauldron(s, J, S, pick(t, [iron, iron, iron, iron, night]), tr, {
          r: t === 2 ? 0.078 : 0.092,
          n: t === 2 ? 1 : 2,
          tilt: 14,
          rivets: t === 2 ? iron : undefined,
          ridge: t === 4,
          spike: t === 4 ? 0.05 : 0,
        }),
      );
    }
    if (t === 4) {
      for (let i = 0; i < 4; i++) {
        const y = J.chest[1] + 0.12 - i * 0.045;
        s.both(d =>
          s.add(
            tube(
              [
                [d * 0.006, y - 0.012, 0.124 - i * 0.004],
                [d * 0.06, y, 0.112 - i * 0.004],
                [d * 0.12, y + 0.016, 0.062],
              ],
              [0.0085, 0.0085, 0.004],
              5,
            ),
            { m: night, k: 0.002 },
          ),
        );
      }
      s.add(limb(add(J.chest, [0, 0.14, 0.122]), add(J.chest, [0, -0.06, 0.112]), 0.0095), { m: oldGold, k: 0.002 });
    }
    A_.girdle(s, J, [0.142, 0.111], 0.115, 0.018, t > 3 ? black : brown, tr, t < 3 ? [[0.85, 0.7]] : []);
    return s;
  },
  plate: t => {
    const s = mk(0.0145, 2200);
    const J = wearer();
    const m = pick(t, [
        iron,
        steel,
        iron,
        mat('6d675a', { rough: 0.55, metal: 0.35, vary: 0.4, wear: 0.4, tx: 'bone' }),
        night,
      ]),
      tr = pick(t, [brown, brass, steel, iron, oldGold]);
    A_.cuirass(s, J, {
      chest: [0.168, 0.166, 0.128],
      waist: [0.136, 0.12, 0.104],
      keel: t ? 1 : 0.2,
      neck: 0.092,
      arm: 0.076,
      end: J.spine[1] - 0.035,
      m,
      trim: tr,
      t: 0.009,
      rim: 0.0095,
    });
    if (t === 0) {
      coat(s, J, linenM, { trim: brown, len: 0.2, flare: 0.04, sleeve: 0.5, folds: 11, w: 0.86 });
      s.both(d =>
        s.add(
          R.strap(
            [
              add(J.neck, [d * 0.09, -0.03, -0.04]),
              add(J.neck, [d * 0.1, -0.012, 0.03]),
              add(J.chest, [d * 0.082, 0.12, 0.112]),
            ],
            0.0125,
          ),
          { m: brown, k: 0.002 },
        ),
      );
      A_.girdle(s, J, [0.142, 0.11], 0.1, 0.017, brown, iron, []);
      return s;
    }
    A_.faulds(s, J, t > 2 ? 4 : 3, [0.148, 0.116], J.hips[1] + 0.085, 0.042, 0.012, m, tr);
    s.both((_d, S) =>
      A_.pauldron(s, J, S, m, tr, {
        r: [0, 0.102, 0.112, 0.118, 0.124][t],
        n: t > 1 ? 4 : 3,
        tilt: 12,
        ridge: t !== 2,
        rivets: t === 2 ? steel : undefined,
        spike: t === 2 ? 0.06 : t === 4 ? 0.09 : 0,
      }),
    );
    s.both((d, S) => {
      const c: V3 = [d * 0.098, J.hips[1] - 0.12, 0.1];
      s.add(
        A_.bend(
          extrude(
            [
              [-0.06, 0.08],
              [0.06, 0.08],
              [0.066, -0.03],
              [0, -0.115],
              [-0.066, -0.03],
            ],
            c,
            0.0075,
            rot(-8, d * 24, 0),
            0.003,
          ),
          2.6,
          c,
        ),
        { m, k: 0.002 },
      );
      s.add(
        A_.bend(
          cut(
            extrude(
              [
                [-0.062, 0.082],
                [0.062, 0.082],
                [0.068, -0.031],
                [0, -0.119],
                [-0.068, -0.031],
              ],
              add(c, [0, 0, 0.002]),
              0.009,
              rot(-8, d * 24, 0),
              0.002,
            ),
            extrude(
              [
                [-0.052, 0.07],
                [0.052, 0.07],
                [0.056, -0.026],
                [0, -0.1],
                [-0.056, -0.026],
              ],
              c,
              0.1,
              rot(-8, d * 24, 0),
              0.002,
            ),
          ),
          2.6,
          c,
        ),
        { m: tr, k: 0.001 },
      );
      void S;
    });
    if (t === 2) {
      skullAt(s, add(J.chest, [0, 0.08, 0.108]), 0.62, 0, steel);
      s.both(d => {
        for (let i = 0; i < 3; i++)
          s.add(
            tube(
              [
                add(J.chest, [d * 0.018, 0.012 - i * 0.034, 0.126 - i * 0.004]),
                add(J.chest, [d * 0.075, 0.03 - i * 0.034, 0.108 - i * 0.005]),
                add(J.chest, [d * 0.13, 0.055 - i * 0.034, 0.055]),
              ],
              [0.0085, 0.0085, 0.003],
              5,
            ),
            { m: steel, k: 0.002 },
          );
      });
    }
    if (t === 3) {
      s.both(d => {
        const H = (x: number, y: number, z: number): V3 => add(J.chest, [d * x, y, z]);
        s.add(limb(H(0.085, 0.0, 0.118), H(0.008, 0.075, 0.148), 0.019, 0.013), { m, k: 0.006 });
        s.add(ellipsoid(H(0.007, 0.11, 0.142), [0.0085, 0.042, 0.018]), { m, k: 0.003 });
      });
      s.sub(
        tube(
          [add(J.chest, [-0.12, 0.13, 0.085]), add(J.chest, [-0.06, 0.06, 0.13]), add(J.chest, [-0.075, -0.02, 0.115])],
          [0.0015, 0.003, 0.001],
          5,
        ),
        { m: INK, k: 0.002 },
      );
    }
    if (t === 4) {
      const c = add(J.chest, [0, 0.07, 0.136]);
      gem(s, c, 0.026, sun, oldGold, rot(88, 0, 0));
      for (let i = 0; i < 12; i++) {
        const a = i * 0.5236;
        const L = i % 3 ? 0.062 : 0.09;
        s.paint(
          limb(
            add(c, [Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0]),
            add(c, [Math.cos(a) * L, Math.sin(a) * L, -0.02]),
            0.0058,
            0.0015,
          ),
          oldGold,
          0.001,
        );
      }
      for (let i = 0; i < 2; i++)
        plate(
          s,
          barrel(add(J.neck, [0, -0.01 + i * 0.028, 0.004]), 0.094 - i * 0.006, 0.09 - i * 0.006, 0.026, 0.2),
          [
            halfspace(add(J.neck, [0, 0.01 + i * 0.028, 0]), [0, 1, -0.12]),
            halfspace(add(J.neck, [0, -0.03 + i * 0.028, 0]), [0, -1, 0.12]),
          ],
          { m, trim: tr, b: 'x', t: 0.005, rim: 0.0062 },
        );
    }
    A_.girdle(s, J, [0.151, 0.121], 0.118, 0.019, black, t > 3 ? oldGold : brass, []);
    return s;
  },
  hands: t => {
    const s = mk(0.0105, 1800);
    const J = handJ();
    const m = pick(t, [clothM('4c463b', 0.1), brown, Q.mail, steel, night]),
      tr = pick(t, [linenM, tan, iron, brass, oldGold]);
    s.both((_d, S) =>
      A_.hand(s, J, S, t < 3 ? (t === 2 ? black : m) : black, 0.058, pick(t, [undefined, undefined, iron, m, oldGold])),
    );
    if (t < 2)
      s.both((d, S) => {
        const g = A_.frame(J['fore' + S], J['hand' + S], d),
          M = rot(0, 0, d * 38);
        s.add(limb(g(0.55), g(1.02), 0.052, 0.042), { m, k: 0.01 });
        s.add(torus(g(0.55), 0.051, t ? 0.0115 : 0.0165, M), { m: tr, k: 0.004 });
        if (t)
          for (const q of [0.72, 0.9]) s.add(torus(g(q), 0.048 - (q - 0.72) * 0.02, 0.0072, M), { m: tr, k: 0.001 });
      });
    if (t === 2) A_.bracers(s, J, m, tr, 0.055, iron, 0.4);
    if (t > 2) {
      A_.plateArms(s, J, m, tr, 0.054, { upper: false, cop: false });
      s.both((d, S) => {
        const M = rot(0, 0, d * 38),
          w = J['hand' + S];
        for (let i = 0; i < 3; i++)
          s.add(
            ellipsoid(add(w, apply3(M, [d * 0.018, -0.022 - i * 0.026, 0])), [0.032, 0.018, 0.049 - i * 0.002], M),
            { m, k: 0.0015 },
          );
        if (t === 4)
          for (let i = 0; i < 4; i++) {
            const z = (0.66 - i * 0.44) * 0.058;
            s.add(
              cone(add(w, apply3(M, [d * 0.036, -0.092, z])), add(w, apply3(M, [d * 0.062, -0.104, z])), 0.0085, 0.001),
              { m: oldGold, k: 0.002 },
            );
          }
      });
    }
    return s;
  },
  belt: t => {
    const s = mk(0.0105, 1200);
    const m = pick(t, [rope, brown, black, iron, black]),
      tr = pick(t, [rope, iron, brass, iron, oldGold]);
    const rx = 0.17,
      rz = 0.12,
      M = rot(14, 0, 0);
    const p = (a: number, y = 0, k = 0): V3 => apply3(M, [Math.cos(a) * (rx + k), y, Math.sin(a) * (rz + k)]);
    const ring = (y: number, r: number, k = 0) =>
      s.add(
        tube(
          Array.from({ length: 33 }, (_, i) => p((i / 32) * 6.2832, y, k)),
          [r],
          1,
        ),
        { m: tr, k: 0.001 },
      );
    if (t === 0) {
      for (let k = 0; k < 3; k++)
        s.add(
          tube(
            Array.from({ length: 49 }, (_, i) => {
              const a = (i / 48) * 6.2832,
                q = i * 0.9 + k * 2.094;
              return p(a, Math.cos(q) * 0.0085, Math.sin(q) * 0.0085);
            }),
            [0.0085],
            1,
          ),
          { m, k: 0.001 },
        );
      s.add(sphere(p(1.571, 0, 0.004), 0.022), { m, k: 0.006 });
      for (const d of [1, -1])
        s.add(
          tube(
            [
              p(1.571, 0, 0.012),
              add(p(1.571, 0, 0.022), [d * 0.02, -0.05, 0]),
              add(p(1.571, 0, 0.012), [d * 0.028, -0.1, 0]),
            ],
            [0.0095, 0.009, 0.0125],
            4,
          ),
          { m, k: 0.002 },
        );
      return s;
    }
    if (t === 3) {
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * 6.2832,
            q = p(a, (k - 0.5) * 0.026);
          s.add(
            torus(
              q,
              0.0195,
              0.0055,
              i % 2 ? rot(0, 90 - (a * 180) / Math.PI, 0) : rot(90, 90 - (a * 180) / Math.PI, 0),
            ),
            { m, k: 0 },
          );
        }
      skullAt(s, p(1.571, 0.006, 0.008), 0.48, 0, steel);
      return s;
    }
    const h = [0, 0.019, 0.026, 0, 0.03][t];
    s.add(
      {
        d: (x, y, z) => {
          const q = apply3([M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]], [x, y, z]);
          return Math.max(Math.abs((Math.hypot(q[0] / rx, q[2] / rz) - 1) * rz) - 0.0065, Math.abs(q[1]) - h) * 0.8;
        },
        c: [0, 0, 0],
        r: 0.22,
      },
      { m, k: 0 },
    );
    if (t > 1) {
      ring(h, 0.0052);
      ring(-h, 0.0052);
    }
    if (t === 1) buckleAt(s, p(1.571, 0, 0.012), 0.027, tr);
    if (t === 2) {
      for (let i = 0; i < 18; i++) {
        const a = i * 0.349;
        if (Math.abs(a - 1.571) > 0.3) s.add(sphere(p(a, 0, 0.007), 0.0078), { m: tr, k: 0.001 });
      }
      for (const d of [-0.12, 0.12]) buckleAt(s, p(1.571 + d, 0, 0.012), 0.026, tr);
    }
    if (t === 4) {
      for (let i = 0; i < 11; i++) {
        const a = 1.571 + (i - 5) * 0.42;
        const c = p(a, 0, 0.007);
        if (i !== 5) {
          s.add(box(c, [0.019, 0.024, 0.006], 0.003, rot(14, 90 - (a * 180) / Math.PI, 0)), { m: tr, k: 0.001 });
          s.add(sphere(p(a, 0, 0.012), 0.0085), { m: i % 2 ? ruby : bone, k: 0 });
        }
      }
      const c = p(1.571, 0, 0.014);
      s.add(cone(add(c, [0, 0, -0.008]), add(c, [0, 0, 0.004]), 0.043, 0.04, 0.004), { m: tr, k: 0.001 });
      gem(s, add(c, [0, 0, 0.007]), 0.022, sun, tr);
    }
    return s;
  },
  feet: t => {
    const s = mk(0.0115, 1800);
    const J = wearer();
    const m = pick(t, [oak, brown, black, steel, night]),
      tr = pick(t, [tan, tan, iron, brass, oldGold]);
    J.shinL[1] = J.shinR[1] = 0.44;
    J.thighL = [0.112, 0.86, 0];
    J.thighR = [-0.112, 0.86, 0];
    if (t === 0) {
      s.both((_d, S) => {
        const a = J['foot' + S],
          q = J['toe' + S];
        s.add(
          cutS(
            0.01,
            smooth(
              0.05,
              ellipsoid(add(a, [0, -0.02, 0.0]), [0.058, 0.06, 0.075]),
              ellipsoid(add(q, [0, 0.004, -0.01]), [0.056, 0.04, 0.085]),
              limb(add(q, [0, 0.016, 0.05]), add(q, [0, 0.04, 0.085]), 0.028, 0.008),
            ),
            ellipsoid(add(a, [0, 0.03, 0.0]), [0.043, 0.075, 0.058]),
            box(add(a, [0, -0.13, 0.05]), [0.2, 0.05, 0.4]),
          ),
          { m, k: 0 },
        );
        s.add(ellipsoid(add(a, [0, 0.004, 0]), [0.042, 0.02, 0.055]), { m: INK, k: 0 });
        s.add(
          A_.bend(
            tube([add(q, [-0.055, 0.0, -0.05]), add(q, [0, 0.05, -0.05]), add(q, [0.055, 0.0, -0.05])], [0.0085], 6),
            0,
          ),
          { m: tr, k: 0.002 },
        );
      });
      return s;
    }
    if (t < 3) {
      A_.boots(s, J, m, {
        r: 0.066,
        top: t === 1 ? 0.62 : 0.94,
        cuff: t === 1 ? tr : undefined,
        strap: t === 1 ? tan : brown,
        buckle: iron,
        n: t + 2,
        foot: 0.055,
      });
      s.both((d, S) => {
        const g = A_.frame(J['shin' + S], J['foot' + S], d),
          y = t === 1 ? 0.38 : 0.06;
        s.sub(box(add(g(y, 0, 0), [0, 0.2, 0]), [0.2, 0.2, 0.2], 0.001), { k: 0.004 });
        s.sub(limb(add(g(y, 0, 0), [0, 0.1, 0]), add(g(y, 0, 0), [0, -0.04, 0]), 0.056), { m: INK, k: 0.004 });
        if (t === 2) {
          s.add(R.fur(torus(g(0.05, 0, 0), 0.063, 0.02), 0.014, 30, d), {
            m: mat('4f463b', { rough: 1, vary: 0.45, wear: 0.35, tx: 'fur' }),
            k: 0.004,
          });
          s.add(limb(g(0.24, 0, 0.066), g(0.84, 0, 0.05), 0.0175, 0.0135), { m: iron, k: 0.004 });
        }
      });
      return s;
    }
    A_.plateLegs(s, J, m, tr, 0.07, { cuisse: false });
    s.both((d, S) => {
      const g = A_.frame(J['shin' + S], J['foot' + S], d);
      s.add(ellipsoid(g(-0.13, 0, 0.0), [0.055, 0.03, 0.055]), { m: INK, k: 0 });
      if (t === 4) {
        s.add(cone(g(0, 0, 0.09), g(-0.04, 0, 0.15), 0.017, 0.0015), { m: tr, k: 0.006 });
        s.add(cone(add(J['foot' + S], [0, 0.0, -0.05]), add(J['foot' + S], [0, 0.02, -0.12]), 0.0135, 0.0015), {
          m: tr,
          k: 0.004,
        });
        for (const y of [0.32, 0.5, 0.68]) s.add(torus(g(y, 0, 0.002), 0.071 - y * 0.018, 0.0052), { m: tr, k: 0.001 });
      }
    });
    return s;
  },
  neck: t => {
    const s = mk(0.0095, 1200);
    const cm = pick(t, [brown, iron, brass, brass, oldGold]);
    const pts: V3[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = -0.5 + (i / 14) * 4.14;
      pts.push([
        Math.cos(a) * 0.085,
        0.13 - Math.sin(a) * -0.085 * (Math.sin(a) > 0 ? 1.15 : 1) * 1,
        Math.sin(a) * 0.02,
      ]);
    }
    const loop: V3[] = Array.from({ length: 29 }, (_, i) => {
      const a = -1.571 + ((i + 0.5) / 29) * 6.283;
      return [
        Math.cos(a) * 0.082 * (1 - 0.18 * Math.max(0, -Math.sin(a))),
        0.12 + Math.sin(a) * 0.115,
        -0.012 * Math.sin(a),
      ] as V3;
    });
    if (t === 0) s.add(tube([...loop, loop[0]], [0.0055], 1), { m: cm, k: 0.001 });
    else
      loop.forEach((p, i) => {
        const q = loop[(i + 1) % loop.length],
          a = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
        s.add(torus(p, 0.0128, 0.0038, i % 2 ? rot(90, 0, a) : rot(0, 0, a)), { m: cm, k: 0 });
      });
    const c: V3 = [0, -0.045, 0.012];
    if (t === 0) {
      s.add(torus([0, -0.004, 0.012], 0.0105, 0.0042, rot(0, 0, 0)), { m: brown, k: 0 });
      s.add(
        tube(
          [
            [0, -0.01, 0.012],
            [0.012, -0.045, 0.02],
            [0.004, -0.1, 0.014],
          ],
          [0.0175, 0.0145, 0.001],
          5,
        ),
        { m: bone, k: 0 },
      );
    }
    if (t === 1) {
      s.add(
        extrude(
          [
            [0, 0.05],
            [0.026, 0.01],
            [0.018, -0.03],
            [0, -0.055],
            [-0.018, -0.03],
            [-0.026, 0.01],
          ],
          c,
          0.0125,
          undefined,
          0.001,
          0.02,
        ),
        { m: iron, k: 0 },
      );
      gem(s, add(c, [0, 0, 0.01]), 0.0125, ruby, steel);
    }
    if (t === 2) {
      s.add(ellipsoid(c, [0.04, 0.05, 0.0165]), { m: brass, k: 0 });
      s.add(
        tube(
          Array.from({ length: 17 }, (_, i) => add(c, [Math.cos(i * 0.3927) * 0.04, Math.sin(i * 0.3927) * 0.05, 0])),
          [0.0052],
          1,
        ),
        { m: brass, k: 0.001 },
      );
      s.add(limb(add(c, [0.042, 0, 0]), add(c, [0.05, 0, 0]), 0.007), { m: brass, k: 0.002 });
      skullAt(s, add(c, [0, 0.0, 0.01]), 0.24, 0, steel);
    }
    if (t === 3) {
      s.add(cone(add(c, [0, 0, -0.007]), add(c, [0, 0, 0.006]), 0.047, 0.044, 0.004), { m: brass, k: 0 });
      gem(s, add(c, [0, 0, 0.009]), 0.024, mat('1f6a48', { rough: 0.1, glow: 0.3, vary: 0.2, wear: 0 }), brass);
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785;
        s.add(
          cone(
            add(c, [Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0]),
            add(c, [Math.cos(a) * 0.063, Math.sin(a) * 0.063, 0]),
            0.0092,
            0.001,
          ),
          { m: brass, k: 0.002 },
        );
      }
    }
    if (t === 4) {
      s.add(cone(add(c, [0, 0, -0.007]), add(c, [0, 0, 0.006]), 0.04, 0.038, 0.004), { m: night, k: 0 });
      gem(s, add(c, [0, 0, 0.008]), 0.021, sun, oldGold);
      for (let i = 0; i < 12; i++) {
        const a = i * 0.5236,
          L = i % 3 ? 0.06 : 0.086;
        s.add(
          limb(
            add(c, [Math.cos(a) * 0.038, Math.sin(a) * 0.038, 0]),
            add(c, [Math.cos(a) * L, Math.sin(a) * L, 0]),
            0.0085,
            0.001,
          ),
          { m: oldGold, k: 0.002 },
        );
      }
      s.add(torus(c, 0.041, 0.0052, rot(90, 0, 0)), { m: oldGold, k: 0.002 });
    }
    return s;
  },
  ring: t => {
    const s = mk(0.0095, 1200);
    const m = pick(t, [
      mat('6e3f24', { rough: 0.4, metal: 0.88, vary: 0.35, wear: 0.6 }),
      night,
      steel,
      oldGold,
      oldGold,
    ]);
    const M = rot(66, 0, 0),
      c: V3 = apply3(M, [0, 0.0, -0.112]);
    s.add(
      warp(torus([0, 0, 0], 0.102, t === 0 ? 0.0145 : 0.017, M), () => 0, 0),
      { m, k: 0 },
    );
    const top = add(c, [0, 0.006, 0.0]);
    if (t === 0) {
      s.add(torus([0, 0, 0], 0.104, 0.0085, rot(72, 0, 8)), { m, k: 0.001 });
      s.add(torus([0, 0, 0], 0.104, 0.0085, rot(60, 0, -8)), { m, k: 0.001 });
    }
    if (t === 1) {
      skullAt(s, add(top, [0, 0.022, 0.008]), 0.52, 0, bone);
      s.both(d =>
        s.add(
          tube(
            [add(top, [d * 0.03, 0, 0]), add(top, [d * 0.062, -0.012, 0.012]), add(top, [d * 0.088, -0.042, 0.02])],
            [0.0125, 0.0115, 0.004],
            4,
          ),
          { m, k: 0.004 },
        ),
      );
    }
    if (t === 2) {
      s.add(
        lathe(
          [
            [0, 0],
            [0.026, 0.002],
            [0.036, 0.022],
            [0, 0.024],
          ],
          top,
        ),
        { m, k: 0.004 },
      );
      s.add(
        extrude(
          [
            [-0.03, 0],
            [-0.034, 0.014],
            [-0.02, 0.034],
            [0.02, 0.034],
            [0.034, 0.014],
            [0.03, 0],
          ],
          add(top, [0, 0.018, 0]),
          0.028,
          undefined,
          0.002,
          0.012,
        ),
        { m: glow('4f9ae0', 0.4), k: 0 },
      );
      for (const [x, z] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ])
        s.add(limb(add(top, [x * 0.026, 0.006, z * 0.02]), add(top, [x * 0.027, 0.042, z * 0.02]), 0.0062, 0.0035), {
          m,
          k: 0.002,
        });
    }
    if (t === 3) {
      s.add(cone(add(top, [0, -0.012, 0]), add(top, [0, 0.026, 0.01]), 0.038, 0.056, 0.006), { m, k: 0.006 });
      s.add(cone(add(top, [0, 0.022, 0.009]), add(top, [0, 0.03, 0.011]), 0.044, 0.042, 0.003), { m: ruby, k: 0 });
      s.add(
        cut(
          extrude(
            [
              [-0.02, -0.02],
              [0.02, -0.02],
              [0.02, 0.02],
              [-0.02, 0.02],
            ],
            add(top, [0, 0.034, 0.012]),
            0.004,
            rot(70, 0, 45),
            0.001,
          ),
          extrude(
            [
              [-0.012, -0.012],
              [0.012, -0.012],
              [0.012, 0.012],
              [-0.012, 0.012],
            ],
            add(top, [0, 0.034, 0.012]),
            0.05,
            rot(70, 0, 45),
            0.001,
          ),
        ),
        { m, k: 0.001 },
      );
    }
    if (t === 4) {
      s.add(sphere(add(top, [0, 0.026, 0.004]), 0.0275), { m: sun, k: 0 });
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785,
          u: V3 = [Math.cos(a), 0, Math.sin(a)];
        s.add(
          tube(
            [
              add(top, v.mul(u, 0.022)),
              add(top, add(v.mul(u, 0.05), [0, 0.016, 0])),
              add(top, add(v.mul(u, 0.056), [0, 0.05, 0])),
            ],
            [0.0105, 0.0085, 0.001],
            4,
          ),
          { m, k: 0.003 },
        );
      }
    }
    return s;
  },
};
