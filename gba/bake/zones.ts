// The handheld's six places: the browser game's own generator, run once at a smaller size with a fixed seed.
import { generate } from '../../src/sim/levelgen';
import { ZONES } from '../../src/data/zones';
import type { Level } from '../../src/sim/level';

export interface HandZone { id: string; w: number; h: number; packs: number; seed: number; R?: number }
export const HAND: HandZone[] = [
  { id: 'lanthorn', w: 64, h: 64, packs: 0, seed: 3 },
  { id: 'moor', w: 72, h: 72, packs: 12, seed: 3, R: 8 },
  { id: 'barrowhole', w: 50, h: 50, packs: 8, seed: 4 },
  { id: 'churchyard', w: 70, h: 70, packs: 12, seed: 3, R: 8 },
  { id: 'ossuary1', w: 56, h: 56, packs: 10, seed: 3 },
  { id: 'ossuary2', w: 56, h: 56, packs: 8, seed: 3 },
];
/** Isometric scale: one metre is 16 px across and 11 px down per axis; a metre of height is 16.44 px. */
export const IX = 16, IY = 11, IZ = Math.sqrt(1 - (11 / 16) ** 2) * 16 * Math.SQRT2;
export function build(id: string): Level {
  const z = HAND.find(q => q.id === id)!;
  const L = generate({ ...ZONES[id], w: z.w, h: z.h, packs: z.packs, R: z.R ?? ZONES[id].R }, z.seed);
  L.height.fill(0); // the small screen has no hills: feet, scenery and collisions must agree to the pixel
  return L;
}
/** The part of the picture anyone can ever see, in tiles of 8 px: [x, y, w, h]. */
export function frame(L: Level): [number, number, number, number] {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (!L.isSolid(x, y)) { const u = (x - y) * IX, v = (x + y + 1) * IY; a = Math.min(a, u); c = Math.max(c, u); b = Math.min(b, v); d = Math.max(d, v); }
  const x0 = Math.floor((a - 136) / 8), y0 = Math.floor((b - 104) / 8), x1 = Math.ceil((c + 136) / 8), y1 = Math.ceil((d + 88) / 8);
  return [x0, y0, x1 - x0, y1 - y0];
}
