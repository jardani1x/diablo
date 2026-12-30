// What stuff each paint stands for, so that the renderer can lay the right photographed grain over it (tools/blender/stuffs.py). Told by colour, because colours are what the models name.
import type { Mat, Shape } from './sdf.ts';
export const KINDS = [
  'plain',
  'metal',
  'mail',
  'leather',
  'cloth',
  'skin',
  'hair',
  'fur',
  'wood',
  'bone',
  'stone',
  'bark',
  'foliage',
  'iron',
  'thatch',
  'masonry',
] as const;
type Kind = (typeof KINDS)[number];
const BY: Partial<Record<Kind, string>> = {
  skin: 'b98a6c c9a994 7a4f38 a06d48 7f8468 4d5143 5f7c78 5a1512 4a1114 4d0d10 9b7763 8d6f58 8d7462 7f948c 51696a 8f6e48 3e5450 8a8370 6c5a50',
  bone: 'c9b994 9a8762 d8cfb8 d9d3c6',
  leather: '5b3d28 33251c 1f1b1c 4a3020 201c1c 3d2a1d 5c4029 17110e 15110f 2f2a26 42382e 7a4a30',
  hair: '1c1614 4b2f1d 8a3b16 b9b4aa a97f3f 77706a 1f1511',
  fur: '7a5b3c 5a432e 6b6862 4a4438 3c2c20 6a5138 5f7780 45413c 2a2725 8d7d63 5d4a34 c9b98a 3c4230 8d8371',
  cloth:
    'b9ab8d 7d7059 4a4038 2c2a31 17151a 7c1c1a 2b2f5e 2c6260 9a6a2a 7b6d55 5e3630 8b8068 4b4437 5d2f26 3c4a35 3b2b2a b9c4c9 4c5661 8d7f68 6a1f2b b8b2a2 5a4a36 9b8456 5a3e52 4b4f3c 1d1a22 b4a88e 5c1f33 9b9a84 a59676 4e2348 5c2550 5b1f22 4a1f24 b7a988 5e1a1a b7b293 8e8a72 1b1a1d 575040 6a5a40',
  wood: '5e4530 3a2b20 54423a',
  bark: '41372e 4a3a2a 4a4039 41382f 4b3f35 3b3a30 46382a 2a211c 3b2015 231c19',
  foliage: '232b1e 3a2f22 2c3524 4a5a2c 5c4a22 4a5030 3e4a22 33431f 6a7050',
  thatch: '6a5a3c 8a7550 b0914a',
  iron: '57534f 6b3f28 553322 5a3114 5a3512',
  masonry: '6b5647',
  stone:
    '4c4640 77746e 4b4a4c 857560 26242a a8a49c 3a322e 3a3836 4a4d55 454852 2c2a29 5c6260 37353a 34402f 544536 3f3630 5f5e60 3a2c21 4d3a2a 3d2c1f 5b4028 8a7c66 6a5a44 6d6252 8fa6ad',
};
const MAP = new Map<string, Kind>();
for (const [k, v] of Object.entries(BY)) for (const h of v!.split(' ')) MAP.set(h, k as Kind);
const hex = (c: readonly number[]) =>
  c
    .map(x =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
export function kindOf(m: Mat): number {
  let k: Kind | undefined =
    m.tx === 'plate' ? 'metal' : (KINDS as readonly string[]).includes(m.tx ?? '') ? (m.tx as Kind) : MAP.get(hex(m.c));
  if (!k) k = m.glow > 0.25 ? 'plain' : m.metal > 0.75 ? 'metal' : m.metal > 0.3 ? 'iron' : 'plain';
  return KINDS.indexOf(k);
}
const GRAINED = new Set(['wood', 'bark'].map(k => KINDS.indexOf(k as Kind)));
const WAY = new WeakMap<Shape, number>();
/** Which way the grain runs: up (0), along x (32) or along z (64), told by where the piece is longest. */
export function grain(k: number, s: Shape): number {
  if (!GRAINED.has(k)) return k;
  let w = WAY.get(s);
  if (w === undefined) {
    const len = [0, 1, 2].map(a => {
      let L = 0;
      for (const d of [-1, 1])
        for (let i = 1; i <= 40; i++) {
          const t = (i / 40) * s.r * 1.05,
            p = [...s.c] as [number, number, number];
          p[a] += d * t;
          if (s.d(...p) > 0.012) break;
          L += s.r / 40;
        }
      return L;
    });
    w = len[0] > len[1] * 1.3 && len[0] >= len[2] ? 32 : len[2] > len[1] * 1.3 ? 64 : 0;
    WAY.set(s, w);
  }
  return k + w;
}
