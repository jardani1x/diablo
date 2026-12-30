import type { Game } from '../sim/game';
import type { World } from '../sim/world';
import { dip, rings } from '../data/story';
import { LOOKS, mixLook, ZoneLook } from './looks';
import { U } from './materials';
import type { SpriteBatch } from './batch';
import type { Engine } from './engine';
import type { UnitView } from './figures';
import { SP } from './fxkit';

/**
 * The part of the story that is told by light: the three knocks, which every lamp and all standing water give away
 * without a sound, and the last act, which gets brighter the deeper it goes.
 */
/** What it is like close to the sun: light from below, and nothing left in shadow. */
const GLARE: ZoneLook = {
  ...LOOKS.barrow,
  key: [7.2, 5.6, 3.2],
  up: [0.11, 0.09, 0.05],
  dn: [0.42, 0.29, 0.1],
  lantern: [0.7, 0.5, 0.25],
  fog: [0.25, 0.19, 0.1],
  fogDen: 0.26,
  fogH: 1.3,
  exp: 1.34,
  sat: 0.94,
  con: 1.02,
  tint: [1.06, 1.02, 0.91],
  shade: [1.08, 1, 0.88],
  vig: 0.6,
  minVis: 0.16,
  weather: 'embers',
};
const NEAR: Record<string, number> = { shaft1: 0.14, shaft2: 0.34, barrow1: 0.52, barrow2: 0.72 };
const lit = new Map<string, ZoneLook>();
export function lookOf(w: World): ZoneLook {
  const L = w.level,
    base = LOOKS[L.style] ?? LOOKS.moor,
    k = NEAR[L.id];
  if (!k) return base;
  let z = lit.get(L.id);
  if (!z) lit.set(L.id, (z = mixLook(base, GLARE, k)));
  return z;
}

/** Tell the lamps and the water where the three have got to. Returns how far down the lamps are, 0 to 1. */
export function pulse(g: Game, calm: boolean): number {
  const n = g.scenes?.beat ?? null,
    d = n ? dip(n, calm) : 0;
  U.uDip.value = d;
  const r = n ? rings(n, calm ? 3.6 : 2.6) : null;
  U.uRings.value.set(r ? r[0] : -1, r ? r[1] : -1, r ? r[2] : -1, n ? n.k * (calm ? 0.7 : 1) : 0);
  return d;
}
/** The great lamp reaches further with every nail that is put beside it. */
export const lampReach = (nails: number) => 1 + nails * 0.26;

/** The light in Sir Aurel, getting out past his arm. It swells and sinks like breath, and there is no shutting it in. */
export function glaring(v: UnitView, B: SpriteBatch, lf: Engine['lf'], T: number) {
  const sc = v.u.scale || 1,
    h = v.gh + 1.62 * sc,
    s = Math.sin(v.a),
    c = Math.cos(v.a),
    x = v.x + s * 0.24 * sc,
    y = v.y + c * 0.24 * sc,
    k = 0.72 + 0.28 * Math.sin(T * 1.5);
  lf.add(x + s * 0.5, y + c * 0.5, h, 10, 4.2 * k, 3 * k, 1 * k, 1);
  for (let i = 0; i < 7; i++) {
    const a = v.a + (i - 3) * 0.33 + 0.07 * Math.sin(T * 0.7 + i * 2.1),
      up = (((i * 5) % 7) - 2.4) * 0.34,
      l = (2.6 + ((i * 3) % 4) * 0.5) * k;
    B.beam(
      x,
      h,
      y,
      x + Math.sin(a) * l,
      h + up * l * 0.6,
      y + Math.cos(a) * l,
      0.2 + 0.1 * (i & 1),
      SP.band,
      2.3,
      1.6,
      0.55,
      0.42 * k,
    );
  }
  B.put(x, h, y, 0.95 * k, SP.soft, 2.2, 1.5, 0.5, 0.55, 0, 1);
}
