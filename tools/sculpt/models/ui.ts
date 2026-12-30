// The metalwork of the interface: an altar shelf, two vials held by gilded hands, picture frames, pointers.
// Seen from the front, 1 unit = 100 px. Openings are cut right through; the page draws glass and light behind them.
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
  smooth,
} from '../sdf.ts';
import { skullAt, longbone } from '../kit.ts';
import { P } from '../palette.ts';
const mk = (cell: number, tris: number) => {
  const s = new Sculpt('');
  s.cell = cell;
  s.tris = tris;
  s.fine = 0.45;
  return s;
};
const gilt = mat('b08437', { rough: 0.3, metal: 0.96, vary: 0.3, wear: 0.7 }),
  giltOld = mat('70532a', { rough: 0.42, metal: 0.92, vary: 0.4, wear: 0.7 }),
  ebony = mat('1e191b', { rough: 0.34, vary: 0.3, wear: 0.5 }),
  black = mat('0d0b0d', { rough: 0.6, vary: 0.2, wear: 0.3 });
/** A pointed arch, from the sill up. */
export const lancet = (cx: number, y0: number, hw: number, sy: number, c = 0.5, n = 9): V2[] => {
  const o: V2[] = [
    [cx - hw, y0],
    [cx - hw, sy],
  ];
  const e = hw * c,
    R = hw + e,
    top = Math.acos(e / R);
  for (let i = 1; i <= n; i++) {
    const a = Math.PI - (i / n) * top;
    o.push([cx + e + R * Math.cos(a), sy + R * Math.sin(a)]);
  }
  const l = o
    .slice(0, -1)
    .reverse()
    .map(([x, y]) => [2 * cx - x, y] as V2);
  return [...o, ...l];
};
/** A row of beads as one shape. */
const beads = (x0: number, x1: number, y: number, z: number, r: number, step: number): Shape => {
  const n = Math.round((x1 - x0) / step);
  return {
    d: (x, Y, Z) => {
      const q = x0 + Math.max(0, Math.min(n, Math.round((x - x0) / step))) * step;
      return Math.hypot(x - q, Y - y, Z - z) - r;
    },
    c: [(x0 + x1) / 2, y, z],
    r: (x1 - x0) / 2 + r,
  };
};
/** Two-strand cord along x or y. */
const cord = (axis: 0 | 1, a: number, b: number, o: number, z: number, r: number, period: number): Shape => ({
  d: (x, y, Z) => {
    const t = axis ? y : x,
      q = (axis ? x : y) - o,
      w = Z - z;
    const cap = Math.max(a - t, t - b, 0);
    const ph = Math.atan2(w, q) + (t / period) * Math.PI * 2;
    const rr = r * (0.82 + 0.3 * Math.abs(Math.sin(ph)));
    return (
      Math.hypot(Math.hypot(q, w) - rr > 0 ? Math.hypot(q, w) - rr : 0, cap) * 0.7 +
      Math.min(0, Math.hypot(q, w) - rr) * 0.7
    );
  },
  c: axis ? [o, (a + b) / 2, z] : [(a + b) / 2, o, z],
  r: (b - a) / 2 + r * 1.3,
});
const rosette = (s: Sculpt, c: V3, r: number, n = 8, m = gilt) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832;
    s.add(
      ellipsoid(
        [c[0] + Math.cos(a) * r * 0.62, c[1] + Math.sin(a) * r * 0.62, c[2]],
        [r * 0.42, r * 0.2, r * 0.22],
        rot(0, 0, (a * 180) / Math.PI),
      ),
      { m, k: r * 0.06 },
    );
  }
  s.add(sphere([c[0], c[1], c[2] + r * 0.1], r * 0.32), { m, k: r * 0.05 });
};
const leaf = (s: Sculpt, a: V3, b: V3, w: number, m = gilt) => {
  const d = v.sub(b, a),
    L = v.len(d),
    an = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
  s.add(ellipsoid(v.mul(v.add(a, b), 0.5), [L / 2, w, w * 0.7], rot(0, 0, an)), { m, k: 0.01 });
};

export const LANCETS = [-2.3, -1.58, -0.86, 0.86, 1.58, 2.3];
export const MODELS: Record<string, () => Sculpt> = {
  ui_shelf: () => {
    const s = mk(0.0125, 60000);
    const W = 3.28;
    s.add(box([0, 0.09, 0], [W, 0.09, 0.2], 0.02), { m: ebony, k: 0.004 });
    s.add(box([0, 0.6, -0.04], [W - 0.06, 0.43, 0.1], 0.015), { m: ebony, k: 0.004 });
    s.add(box([0, 1.035, 0], [W, 0.026, 0.16], 0.012), { m: gilt, k: 0.003 });
    s.add(box([0, 1.0, 0], [W - 0.03, 0.02, 0.13], 0.008), { m: giltOld, k: 0.003 });
    s.add(box([0, 0.165, 0.03], [W + 0.015, 0.014, 0.21], 0.008), { m: gilt, k: 0.003 });
    s.add(box([0, 0.012, 0.03], [W + 0.02, 0.014, 0.21], 0.008), { m: gilt, k: 0.003 });
    s.add(beads(-3.2, 3.2, 0.198, 0.13, 0.017, 0.08), { m: gilt, k: 0.003 });
    // the seat of the sun
    s.add(
      extrude(
        Array.from(
          { length: 40 },
          (_, i) => [Math.cos((i / 40) * 6.2832) * 0.56, 0.7 + Math.sin((i / 40) * 6.2832) * 0.56] as V2,
        ),
        [0, 0, 0],
        0.12,
        undefined,
        0.012,
      ),
      { m: ebony, k: 0.004 },
    );
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * 6.2832 + 0.098,
        l = i % 2 ? 0.8 : 0.69;
      const c = Math.cos(a),
        q = Math.sin(a);
      if (q < -0.72) continue;
      if (i % 2)
        s.add(cone([c * 0.44, 0.7 + q * 0.44, 0.13], [c * l, 0.7 + q * l, 0.1], 0.034, 0.004), { m: gilt, k: 0.004 });
      else {
        const n: V3 = [-q, c, 0];
        s.add(
          tube(
            [
              [c * 0.44, 0.7 + q * 0.44, 0.13],
              [c * 0.52 + n[0] * 0.022, 0.7 + q * 0.52 + n[1] * 0.022, 0.13],
              [c * 0.6 - n[0] * 0.022, 0.7 + q * 0.6 - n[1] * 0.022, 0.12],
              [c * l, 0.7 + q * l, 0.1],
            ],
            [0.03, 0.026, 0.018, 0.004],
          ),
          { m: giltOld, k: 0.004 },
        );
      }
    }
    s.add(torus([0, 0.7, 0.13], 0.43, 0.036, rot(90, 0, 0)), { m: gilt, k: 0.004 });
    s.add(torus([0, 0.7, 0.16], 0.4, 0.014, rot(90, 0, 0)), { m: gilt, k: 0.002 });
    for (const x of LANCETS) {
      const p = lancet(x, 0.225, 0.302, 0.58)
        .slice(1, -1)
        .map(([a, b]) => [a, b, 0.085] as V3);
      s.add(tube(p, Array(p.length).fill(0.021), 2), { m: gilt, k: 0.003 });
      for (const d of [-0.302, 0.302])
        s.add(limb([x + d, 0.225, 0.085], [x + d, 0.59, 0.085], 0.021), { m: gilt, k: 0.003 });
      s.add(limb([x - 0.302, 0.225, 0.085], [x + 0.302, 0.225, 0.085], 0.021), { m: gilt, k: 0.003 });
    }
    for (const x of [-2.66, -1.94, -1.22, 1.22, 1.94, 2.66]) {
      s.add(limb([x, 0.26, 0.1], [x, 0.76, 0.1], 0.027), { m: giltOld, k: 0.003 });
      s.add(cone([x, 0.21, 0.1], [x, 0.27, 0.1], 0.05, 0.032, 0.006), { m: gilt, k: 0.004 });
      s.add(cone([x, 0.75, 0.1], [x, 0.81, 0.1], 0.03, 0.055, 0.006), { m: gilt, k: 0.004 });
      skullAt(s, [x, 0.89, 0.09], 0.78, 0, P.boneOld, 0.1);
    }
    // small crest along the cornice
    for (let i = -10; i <= 10; i++) {
      const x = i * 0.3;
      if (Math.abs(x) < 0.7) continue;
      s.add(cone([x, 1.05, 0.02], [x, 1.13, 0.02], 0.026, 0.006), { m: gilt, k: 0.01 });
      s.both(d =>
        s.add(ellipsoid([x + d * 0.03, 1.075, 0.02], [0.026, 0.012, 0.012], rot(0, 0, d * 35)), { m: gilt, k: 0.006 }),
      );
    }
    s.both(d => {
      const x = d * 2.95;
      s.add(torus([x, 0.6, 0.085], 0.225, 0.026, rot(90, 0, 0)), { m: gilt, k: 0.003 });
      for (let i = 0; i < 4; i++) {
        const a = i * 1.5708 + 0.785;
        s.add(sphere([x + Math.cos(a) * 0.29, 0.6 + Math.sin(a) * 0.29, 0.07], 0.024), { m: gilt, k: 0.004 });
      }
    });
    for (const x of LANCETS)
      s.sub(extrude(lancet(x, 0.24, 0.285, 0.58), [0, 0, 0], 0.6, undefined, 0.002), { k: 0.003 });
    s.sub(cone([0, 0.7, -0.6], [0, 0.7, 0.6], 0.385, 0.385), { k: 0.003 });
    s.both(d => s.sub(cone([d * 2.95, 0.6, -0.6], [d * 2.95, 0.6, 0.6], 0.2, 0.2), { k: 0.003 }));
    s.sub(box([0, 0.088, 0], [3.1, 0.032, 0.6], 0.01), { k: 0.003 });
    // the cartouche with the level on it
    s.add(
      extrude(
        [
          [-0.27, 0.0],
          [0.27, 0.0],
          [0.33, 0.1],
          [0.27, 0.22],
          [-0.27, 0.22],
          [-0.33, 0.1],
        ],
        [0, 0, 0.2],
        0.04,
        undefined,
        0.01,
        0.02,
      ),
      { m: black, k: 0.004 },
    );
    s.add(
      tube(
        [
          [-0.27, 0, 0.24],
          [0.27, 0, 0.24],
          [0.33, 0.1, 0.24],
          [0.27, 0.22, 0.24],
          [-0.27, 0.22, 0.24],
          [-0.33, 0.1, 0.24],
          [-0.27, 0, 0.24],
        ],
        Array(7).fill(0.018),
        1,
      ),
      { m: gilt, k: 0.003 },
    );
    s.clip = [
      [-3.34, -0.06, -0.22],
      [3.34, 1.62, 0.34],
    ];
    return s;
  },
  ui_vial: () => {
    const s = mk(0.0105, 42000);
    const c: V3 = [0, 1.02, 0];
    s.add(
      lathe([
        [0, 0],
        [0.5, 0],
        [0.5, 0.05],
        [0.42, 0.09],
        [0.36, 0.1],
        [0.2, 0.18],
        [0.12, 0.26],
        [0.17, 0.33],
        [0.15, 0.38],
        [0, 0.38],
      ]),
      { m: giltOld, k: 0.006 },
    );
    s.add(torus([0, 0.05, 0], 0.485, 0.026), { m: gilt, k: 0.004 });
    s.add(torus([0, 0.27, 0], 0.135, 0.03), { m: gilt, k: 0.006 });
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698;
      s.add(sphere([Math.sin(a) * 0.42, 0.105, Math.cos(a) * 0.42], 0.022), { m: gilt, k: 0.004 });
    }
    s.both(d => {
      // cuffs, palms and fingers
      s.add(limb([d * 0.13, 0.34, 0.0], [d * 0.36, 0.5, 0.05], 0.075, 0.08), { m: gilt, k: 0.02 });
      s.add(limb([d * 0.36, 0.5, 0.05], [d * 0.5, 0.7, 0.1], 0.085, 0.07), { m: gilt, k: 0.03 });
      s.add(torus([d * 0.25, 0.42, 0.02], 0.09, 0.022, rot(0, 0, d * -55)), { m: giltOld, k: 0.006 });
      const F: [V3, V3, V3, V3][] = [
        [
          [0.47, 0.62, 0.14],
          [0.49, 0.71, 0.28],
          [0.36, 0.76, 0.43],
          [0.22, 0.76, 0.49],
        ],
        [
          [0.51, 0.72, 0.14],
          [0.54, 0.84, 0.27],
          [0.43, 0.9, 0.42],
          [0.31, 0.92, 0.47],
        ],
        [
          [0.53, 0.8, 0.1],
          [0.565, 0.97, 0.2],
          [0.49, 1.05, 0.34],
          [0.38, 1.07, 0.42],
        ],
        [
          [0.52, 0.85, 0.06],
          [0.565, 1.08, 0.12],
          [0.52, 1.19, 0.24],
          [0.43, 1.22, 0.33],
        ],
      ];
      F.forEach((q, i) => {
        s.add(
          tube(
            q.map(p => [p[0] * d, p[1], p[2]] as V3),
            [0.05, 0.043, 0.037, 0.029],
            4,
          ),
          { m: gilt, k: 0.018 },
        );
        for (const j of [1, 2])
          s.add(sphere([q[j][0] * d, q[j][1], q[j][2]], 0.043 - i * 0.002), { m: gilt, k: 0.012 });
      });
      s.add(
        tube(
          [
            [d * 0.4, 0.5, 0.12],
            [d * 0.36, 0.6, 0.3],
            [d * 0.2, 0.62, 0.42],
          ],
          [0.05, 0.043, 0.032],
          4,
        ),
        { m: gilt, k: 0.02 },
      );
    });
    for (const a of [38, -38, 142, -142]) {
      const q = (a * Math.PI) / 180;
      const pts: V3[] = [];
      for (let i = 0; i <= 8; i++) {
        const t = -0.95 + (i / 8) * 1.9;
        const r = Math.sqrt(1 - t * t) * 0.535 + 0.01;
        pts.push([Math.sin(q) * r, c[1] + t * 0.64, Math.cos(q) * r]);
      }
      s.add(tube(pts, Array(9).fill(0.0125), 3), { m: giltOld, k: 0.004 });
    }
    s.add(
      lathe([
        [0, 1.6],
        [0.2, 1.58],
        [0.27, 1.6],
        [0.28, 1.65],
        [0.22, 1.69],
        [0.14, 1.74],
        [0.09, 1.82],
        [0, 1.82],
      ]),
      { m: gilt, k: 0.004 },
    );
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628;
      s.add(
        cone(
          [Math.sin(a) * 0.245, 1.65, Math.cos(a) * 0.245],
          [Math.sin(a) * 0.3, 1.76, Math.cos(a) * 0.3],
          0.022,
          0.006,
        ),
        { m: gilt, k: 0.006 },
      );
    }
    s.add(sphere([0, 1.86, 0], 0.06), { m: gilt, k: 0.01 });
    s.add(torus([0, 1.96, 0], 0.055, 0.016, rot(90, 0, 0)), { m: gilt, k: 0.006 });
    s.sub(ellipsoid(c, [0.49, 0.6, 0.49]), { k: 0.002 });
    return s;
  },
  ui_frame: () => {
    const s = mk(0.0125, 60000);
    const E = 1.6;
    for (const d of [1, -1]) {
      s.add(box([0, d * (E - 0.15), 0], [E - 0.08, 0.075, 0.05], 0.012), { m: ebony, k: 0.003 });
      s.add(box([d * (E - 0.15), 0, 0], [0.075, E - 0.08, 0.05], 0.012), { m: ebony, k: 0.003 });
      s.add(cord(0, -E + 0.07, E - 0.07, d * (E - 0.055), 0.03, 0.034, 0.1), { m: gilt, k: 0.003 });
      s.add(cord(1, -E + 0.07, E - 0.07, d * (E - 0.055), 0.03, 0.034, 0.1), { m: gilt, k: 0.003 });
      s.add(limb([-E + 0.24, d * (E - 0.24), 0.03], [E - 0.24, d * (E - 0.24), 0.03], 0.016), { m: gilt, k: 0.003 });
      s.add(limb([d * (E - 0.24), -E + 0.24, 0.03], [d * (E - 0.24), E - 0.24, 0.03], 0.016), { m: gilt, k: 0.003 });
      for (let i = -3; i <= 3; i += 2) {
        s.add(sphere([i * 0.2, d * (E - 0.15), 0.045], 0.024), { m: giltOld, k: 0.004 });
        s.add(sphere([d * (E - 0.15), i * 0.2, 0.045], 0.024), { m: giltOld, k: 0.004 });
      }
    }
    for (const a of [1, -1])
      for (const b of [1, -1]) {
        const c: V3 = [a * (E - 0.21), b * (E - 0.21), 0.05];
        s.add(
          extrude(
            Array.from({ length: 24 }, (_, i) => {
              const t = (i / 24) * 6.2832,
                r = 0.19 + 0.022 * Math.cos(4 * t);
              return [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r] as V2;
            }),
            [0, 0, 0.04],
            0.035,
            undefined,
            0.012,
          ),
          { m: ebony, k: 0.003 },
        );
        s.add(torus([c[0], c[1], 0.075], 0.165, 0.02, rot(90, 0, 0)), { m: gilt, k: 0.003 });
        for (let i = 0; i < 12; i++) {
          const t = (i / 12) * 6.2832;
          s.add(
            cone(
              [c[0] + Math.cos(t) * 0.07, c[1] + Math.sin(t) * 0.07, 0.085],
              [c[0] + Math.cos(t) * (i % 2 ? 0.145 : 0.12), c[1] + Math.sin(t) * (i % 2 ? 0.145 : 0.12), 0.08],
              0.02,
              0.005,
            ),
            { m: gilt, k: 0.004 },
          );
        }
        s.add(sphere([c[0], c[1], 0.085], 0.06), { m: gilt, k: 0.004 });
        for (const h of [0, 1]) {
          const at = (t: number, o: number): V3 =>
            h ? [c[0] - a * o, c[1] - b * t, 0.06] : [c[0] - a * t, c[1] - b * o, 0.06];
          s.add(
            tube([at(0.17, -0.02), at(0.28, 0.03), at(0.38, -0.02), at(0.5, 0.0)], [0.022, 0.018, 0.014, 0.006], 4),
            { m: gilt, k: 0.006 },
          );
          leaf(s, at(0.24, 0.02), at(0.33, 0.085), 0.02);
          leaf(s, at(0.31, 0.02), at(0.4, -0.05), 0.018);
          leaf(s, at(0.4, -0.01), at(0.47, 0.04), 0.014);
        }
      }
    s.clip = [
      [-1.62, -1.62, -0.1],
      [1.62, 1.62, 0.3],
    ];
    return s;
  },
  ui_rule: () => {
    const s = mk(0.009, 16000);
    rosette(s, [0, 0, 0], 0.085, 10);
    s.add(torus([0, 0, 0], 0.1, 0.012, rot(90, 0, 0)), { m: gilt, k: 0.003 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.2832;
      s.add(
        cone(
          [Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0],
          [Math.cos(a) * (i % 2 ? 0.17 : 0.145), Math.sin(a) * (i % 2 ? 0.17 : 0.145), 0],
          0.012,
          0.003,
        ),
        { m: gilt, k: 0.003 },
      );
    }
    s.both(d => {
      s.add(
        tube(
          [
            [d * 0.17, 0, 0],
            [d * 0.6, 0.02, 0],
            [d * 1.2, -0.012, 0],
            [d * 2.1, 0, 0],
          ],
          [0.018, 0.014, 0.01, 0.004],
          8,
        ),
        { m: gilt, k: 0.004 },
      );
      for (const [x, y, l] of [
        [0.28, 0.06, 0.1],
        [0.36, -0.055, 0.1],
        [0.52, 0.055, 0.08],
        [0.62, -0.045, 0.07],
        [0.8, 0.04, 0.06],
      ] as const)
        leaf(s, [d * x, 0.0, 0], [d * (x + l), y, 0], 0.014);
      s.add(sphere([d * 1.05, 0, 0], 0.02), { m: gilt, k: 0.004 });
      s.add(sphere([d * 1.4, 0, 0], 0.014), { m: gilt, k: 0.004 });
    });
    return s;
  },
  ui_close: () => {
    const s = mk(0.007, 9000);
    s.add(torus([0, 0, -0.02], 0.24, 0.026, rot(90, 0, 0)), { m: gilt, k: 0.003 });
    s.add(cone([0, 0, -0.07], [0, 0, -0.03], 0.235, 0.235), { m: black, k: 0.002 });
    s.both(d =>
      s.add(longbone([-0.12 * d, -0.12, 0.02 + d * 0.02], [0.12 * d, 0.12, 0.02 + d * 0.02], 0.026), {
        m: P.bone,
        k: 0.002,
      }),
    );
    return s;
  },
  ui_key: () => {
    const s = mk(0.007, 6000);
    s.add(
      extrude(
        [
          [-0.2, -0.16],
          [0.2, -0.16],
          [0.2, 0.16],
          [-0.2, 0.16],
        ],
        [0, 0, 0],
        0.03,
        undefined,
        0.02,
        0.03,
      ),
      { m: ebony, k: 0.002 },
    );
    s.add(
      tube(
        [
          [-0.18, -0.14, 0.02],
          [0.18, -0.14, 0.02],
          [0.18, 0.14, 0.02],
          [-0.18, 0.14, 0.02],
          [-0.18, -0.14, 0.02],
        ],
        Array(5).fill(0.014),
        1,
      ),
      { m: giltOld, k: 0.002 },
    );
    return s;
  },
  // pointers, all with the hot spot at the top left
  cur_hand: () => {
    const s = mk(0.012, 7000);
    const b = P.bone;
    s.add(
      tube(
        [
          [0, 0, 0],
          [0.16, -0.2, 0.02],
          [0.33, -0.4, 0],
          [0.5, -0.62, 0],
        ],
        [0.035, 0.05, 0.055, 0.06],
        4,
      ),
      { m: b, k: 0.01 },
    );
    for (const p of [
      [0.16, -0.2, 0.02],
      [0.33, -0.4, 0],
    ] as V3[])
      s.add(sphere(p, 0.066), { m: b, k: 0.012 });
    for (let i = 0; i < 3; i++) {
      const x = 0.4 + i * 0.135,
        y = -0.36 + i * -0.02;
      s.add(
        tube(
          [
            [x + 0.12, y - 0.26, 0],
            [x + 0.06, y - 0.02, 0.05],
            [x + 0.0, y - 0.04, 0.16],
            [x + 0.03, y - 0.17, 0.17],
          ],
          [0.055, 0.052, 0.045, 0.036],
          4,
        ),
        { m: b, k: 0.01 },
      );
      s.add(sphere([x + 0.06, y - 0.02, 0.05], 0.062), { m: b, k: 0.012 });
    }
    s.add(
      tube(
        [
          [0.42, -0.74, 0],
          [0.26, -0.66, 0.05],
          [0.17, -0.54, 0.08],
        ],
        [0.055, 0.048, 0.034],
        4,
      ),
      { m: b, k: 0.012 },
    );
    s.add(smooth(0.05, sphere([0.6, -0.72, 0], 0.13), sphere([0.76, -0.68, 0], 0.12), sphere([0.62, -0.84, 0], 0.11)), {
      m: b,
      k: 0.02,
    });
    s.add(torus([0.74, -0.98, 0], 0.17, 0.05, rot(0, 0, 32)), { m: gilt, k: 0.006 });
    s.add(limb([0.72, -0.94, 0], [0.86, -1.16, 0], 0.13, 0.17), { m: P.black, k: 0.006 });
    return s;
  },
  cur_sword: () => {
    const s = mk(0.011, 5000);
    const M = rot(0, 0, 40);
    const q = (x: number, y: number): V2 => [x, y];
    s.add(
      extrude(
        [q(0, 0), q(0.075, -0.13), q(0.06, -0.86), q(-0.06, -0.86), q(-0.075, -0.13)],
        [0, 0, 0],
        0.03,
        M,
        0.003,
        0.05,
      ),
      { m: P.steel, k: 0 },
    );
    const g = (x: number, y: number): V3 => {
      const a = (40 * Math.PI) / 180;
      return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 0];
    };
    s.add(limb(g(-0.2, -0.88), g(0.2, -0.88), 0.045), { m: gilt, k: 0.01 });
    s.add(limb(g(0, -0.88), g(0, -1.14), 0.04), { m: P.red, k: 0.006 });
    s.add(sphere(g(0, -1.2), 0.07), { m: gilt, k: 0.006 });
    return s;
  },
  cur_spade: () => {
    const s = mk(0.011, 5000);
    const a = (40 * Math.PI) / 180;
    const g = (x: number, y: number): V3 => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 0];
    s.add(
      extrude(
        [
          [0, 0],
          [0.15, -0.12],
          [0.18, -0.3],
          [0.17, -0.48],
          [0.05, -0.5],
          [-0.05, -0.5],
          [-0.17, -0.48],
          [-0.18, -0.3],
          [-0.15, -0.12],
        ],
        [0, 0, 0],
        0.028,
        rot(0, 0, 40),
        0.004,
        0.04,
      ),
      { m: P.iron, k: 0 },
    );
    s.add(limb(g(0, -0.4), g(0, -1.12), 0.042), { m: P.wood, k: 0.01 });
    s.add(limb(g(-0.13, -1.16), g(0.13, -1.16), 0.042), { m: P.woodDark, k: 0.01 });
    return s;
  },
  cur_talk: () => {
    const s = mk(0.011, 6000);
    s.add(
      tube(
        [
          [0.04, -0.02, 0],
          [0.2, -0.05, 0],
          [0.34, -0.02, 0],
        ],
        [0.03, 0.035, 0.03],
      ),
      { m: gilt, k: 0.01 },
    );
    s.add(torus([0.19, 0.02, 0], 0.07, 0.022, rot(90, 0, 0)), { m: gilt, k: 0.01 });
    s.add(cone([0.19, -0.05, 0], [0.19, -0.17, 0], 0.05, 0.19, 0.01), { m: gilt, k: 0.01 });
    s.add(cone([0.19, -0.17, 0], [0.19, -0.5, 0], 0.15, 0.17, 0.02), {
      m: mat('ffb648', { rough: 0.6, glow: 0.9, vary: 0.2, wear: 0 }),
      k: 0.003,
    });
    for (let i = 0; i < 6; i++) {
      const q = i * 1.047 + 0.5;
      s.add(
        limb(
          [0.19 + Math.sin(q) * 0.16, -0.17, Math.cos(q) * 0.16],
          [0.19 + Math.sin(q) * 0.185, -0.5, Math.cos(q) * 0.185],
          0.017,
        ),
        { m: gilt, k: 0.004 },
      );
    }
    s.add(cone([0.19, -0.5, 0], [0.19, -0.58, 0], 0.2, 0.22, 0.01), { m: gilt, k: 0.006 });
    return s;
  },
};
void cut;
void rough;
