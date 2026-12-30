// Small things that lie about. Trees, rocks, grass and mounds are made in Blender now: tools/blender/plants.py
import { Sculpt, v, rot, limb, ellipsoid, cone, tube, mat, rough, smooth, box } from '../sdf.ts';
import { rng, skullAt, longbone, Raw, planks } from '../kit.ts';
import { P } from '../palette.ts';
const mk = (cell: number, tris: number) => {
  const s = new Sculpt('');
  s.cell = cell;
  s.tris = tris;
  s.ground = true;
  return s;
};
const add = v.add;
const soil = mat('3a2c21', { rough: 1, vary: 0.5, wear: 0.25 }),
  fungus = mat('7fc8b4', { rough: 0.5, glow: 0.45, vary: 0.3, wear: 0.2 });
export const MODELS: Record<string, () => Sculpt | Raw> = {
  mush1: () => {
    const s = mk(0.018, 1100);
    [
      [0, 0, 0.24, 0.12],
      [0.14, 0.07, 0.16, 0.085],
      [-0.12, 0.08, 0.13, 0.075],
      [0.03, -0.14, 0.18, 0.09],
      [-0.09, -0.08, 0.09, 0.05],
      [0.2, -0.06, 0.08, 0.045],
    ].forEach(([x, z, h, r], i) => {
      s.add(
        tube(
          [
            [x * 0.8, -0.02, z * 0.8],
            [x, h * 0.6, z],
            [x * 1.1, h, z],
          ],
          [r * 0.24, r * 0.2, r * 0.22],
        ),
        { m: P.linen, k: 0.01 },
      );
      s.add(smooth(0.01, cone([x * 1.1, h, z], [x * 1.12, h + r * 0.62, z], r, r * 0.35, r * 0.18)), {
        m: i % 2 ? fungus : mat('8a5a48', { rough: 0.5, glow: 0.12, vary: 0.35, wear: 0.4 }),
        k: 0.004,
      });
    });
    return s;
  },
  bones1: () => {
    const s = mk(0.019, 1300);
    const b = P.boneOld;
    s.add(longbone([-0.35, 0.03, 0.2], [0.02, 0.05, 0.32], 0.03), { m: b, k: 0.004 });
    s.add(longbone([0.12, 0.03, -0.25], [0.42, 0.04, -0.05], 0.027), { m: b, k: 0.004 });
    skullAt(s, [-0.2, 0.07, -0.14], 1.15, 0.8);
    for (let i = 0; i < 5; i++) {
      const z = -0.18 + i * 0.085;
      s.add(
        tube(
          [
            [0.02, 0.0, z],
            [0.05, 0.16, z + 0.01],
            [0.19, 0.2, z + 0.02],
            [0.28, 0.06, z + 0.03],
          ],
          [0.017, 0.018, 0.017, 0.014],
        ),
        { m: b, k: 0.006 },
      );
    }
    s.add(limb([0.02, 0.01, -0.24], [0.04, 0.02, 0.24], 0.027), { m: b, k: 0.01 });
    s.add(longbone([-0.42, 0.02, -0.3], [-0.3, 0.03, -0.02], 0.02), { m: b, k: 0.004 });
    return s;
  },
  skulls1: () => {
    const s = mk(0.021, 2600);
    const r = rng(12);
    for (let L = 0; L < 3; L++) {
      const n = [11, 6, 2][L],
        R = [0.4, 0.24, 0.08][L];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + L * 0.4;
        skullAt(
          s,
          [Math.cos(a) * R + (r() - 0.5) * 0.06, 0.08 + L * 0.135, Math.sin(a) * R + (r() - 0.5) * 0.06],
          1.05 + r() * 0.15,
          1.57 - a + (r() - 0.5) * 0.9,
          i % 3 ? P.boneOld : P.bone,
          -0.2 + r() * 0.3,
        );
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28;
      s.add(
        longbone(
          [Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3],
          [Math.cos(a + 0.7) * 0.62, 0.03, Math.sin(a + 0.7) * 0.62],
          0.024,
        ),
        { m: P.boneOld, k: 0.004 },
      );
    }
    return s;
  },
  planks1: () => {
    const s = mk(0.028, 900);
    [
      [-0.1, 0.05, 0.1, 0.4],
      [0.15, 0.09, -0.1, -0.5],
      [0.0, 0.13, 0.05, 1.1],
      [-0.25, 0.04, -0.25, 0.1],
    ].forEach(([x, y, z, a], i) =>
      s.add(
        planks(
          box([x, y, z], [0.09, 0.025, 0.55 + (i % 2) * 0.12], 0.008, rot(i === 2 ? 6 : 0, (a * 180) / Math.PI, 3)),
          (px, _py, pz) => px * 0.7 + pz * 0.7,
          0.3,
          0.008,
        ),
        { m: i % 2 ? P.wood : P.woodDark, k: 0.003 },
      ),
    );
    return s;
  },
  spade1: () => {
    const s = mk(0.021, 700);
    s.add(limb([0, 0.05, 0], [0.12, 1.08, 0.05], 0.024), { m: P.wood, k: 0.004 });
    s.add(limb([0.03, 1.1, 0.08], [0.21, 1.08, 0.02], 0.026), { m: P.wood, k: 0.01 });
    s.add(box([0.012, 0.16, 0.006], [0.115, 0.16, 0.018], 0.012, rot(3, 10, -7)), { m: P.iron, k: 0.008 });
    s.add(rough(ellipsoid([0, 0, 0], [0.32, 0.11, 0.28]), 0.06, 6), { m: soil, k: 0.03 });
    return s;
  },
};
