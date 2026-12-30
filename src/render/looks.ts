import * as THREE from 'three';
import type { Look } from './post';

type C3 = [number, number, number];
/** Everything that makes a place feel like itself. Outdoors the key light is the moon; below ground it is your lantern. */
export interface ZoneLook {
  spot: boolean;
  key: C3;
  dir: C3;
  up: C3;
  dn: C3;
  lantern: C3;
  lanternR: number;
  fog: C3;
  fogDen: number;
  fogH: number;
  exp: number;
  sat: number;
  con: number;
  tint: C3;
  shade: C3;
  vig: number;
  wet: number;
  minVis: number;
  weather: '' | 'motes' | 'rain' | 'ash' | 'leaves' | 'spores' | 'drip' | 'embers' | 'dust';
  wind: number;
  dist: number;
}
const night: ZoneLook = {
  spot: false,
  key: [0.62, 0.76, 1.08],
  dir: [-0.55, 0.72, 0.42],
  up: [0.034, 0.051, 0.086],
  dn: [0.034, 0.026, 0.02],
  lantern: [1.9, 1.02, 0.42],
  lanternR: 9,
  fog: [0.035, 0.05, 0.075],
  fogDen: 0.42,
  fogH: 1.15,
  exp: 1.28,
  sat: 0.9,
  con: 1.07,
  tint: [1.03, 1, 0.94],
  shade: [0.88, 0.97, 1.14],
  vig: 0.8,
  wet: 0,
  minVis: 1,
  weather: 'motes',
  wind: 0.6,
  dist: 19,
};
const under: ZoneLook = {
  ...night,
  spot: true,
  key: [5.3, 3.5, 1.95],
  dir: [0, 1, 0],
  up: [0.014, 0.018, 0.028],
  dn: [0.02, 0.013, 0.009],
  lantern: [0.5, 0.27, 0.11],
  lanternR: 6,
  fog: [0.012, 0.014, 0.02],
  fogDen: 0.3,
  fogH: 0.8,
  exp: 1.15,
  sat: 0.92,
  con: 1.1,
  vig: 0.95,
  minVis: 0.035,
  weather: 'dust',
  wind: 0,
  dist: 18.5,
};
const M = (a: ZoneLook, b: Partial<ZoneLook>): ZoneLook => ({ ...a, ...b });
export const LOOKS: Record<string, ZoneLook> = {
  town: M(night, {
    key: [0.34, 0.42, 0.66],
    fog: [0.05, 0.05, 0.06],
    fogDen: 0.3,
    up: [0.032, 0.042, 0.066],
    dn: [0.05, 0.032, 0.018],
    lanternR: 6,
    lantern: [0.9, 0.5, 0.2],
    sat: 0.98,
    vig: 0.7,
  }),
  moor: M(night, {}),
  church: M(night, {
    key: [0.46, 0.62, 0.8],
    fog: [0.04, 0.062, 0.075],
    fogDen: 0.75,
    fogH: 1.35,
    shade: [0.84, 0.98, 1.14],
    wind: 0.3,
  }),
  forest: M(night, {
    key: [0.36, 0.52, 0.52],
    up: [0.022, 0.042, 0.048],
    dn: [0.03, 0.026, 0.014],
    fog: [0.026, 0.05, 0.048],
    fogDen: 0.6,
    fogH: 1.5,
    shade: [0.84, 1.02, 1.05],
    weather: 'leaves',
    wind: 0.4,
  }),
  fen: M(night, {
    key: [0.4, 0.52, 0.5],
    up: [0.03, 0.045, 0.045],
    fog: [0.05, 0.07, 0.055],
    fogDen: 0.85,
    fogH: 1.2,
    shade: [0.88, 1.03, 1.02],
    wet: 0.7,
    weather: 'rain',
    wind: 0.9,
  }),
  spoil: M(night, {
    key: [0.62, 0.56, 0.62],
    up: [0.04, 0.036, 0.046],
    dn: [0.075, 0.04, 0.012],
    fog: [0.075, 0.045, 0.022],
    fogDen: 0.55,
    fogH: 1.6,
    shade: [1, 0.95, 1.06],
    tint: [1.06, 1, 0.9],
    weather: 'ash',
    wind: 1.4,
  }),
  cave: M(under, { fogDen: 0.42, dn: [0.028, 0.016, 0.009] }),
  crypt: M(under, { fogDen: 0.34 }),
  abbey: M(under, {
    key: [5.2, 4.1, 2.8],
    up: [0.014, 0.028, 0.036],
    dn: [0.01, 0.018, 0.018],
    fog: [0.012, 0.026, 0.03],
    fogDen: 0.5,
    fogH: 1,
    shade: [0.84, 1.02, 1.1],
    wet: 0.75,
    weather: 'drip',
    sat: 0.88,
  }),
  mine: M(under, {
    key: [6, 4.1, 2.2],
    dn: [0.05, 0.03, 0.01],
    fog: [0.03, 0.02, 0.009],
    fogDen: 0.45,
    weather: 'dust',
    shade: [1, 0.96, 1],
  }),
  barrow: M(under, {
    key: [5, 3.8, 2.4],
    up: [0.02, 0.018, 0.022],
    dn: [0.085, 0.052, 0.014],
    fog: [0.05, 0.032, 0.01],
    fogDen: 0.5,
    fogH: 1.3,
    shade: [1.02, 0.95, 0.98],
    tint: [1.05, 1, 0.92],
    weather: 'embers',
    minVis: 0.05,
  }),
};
export const DAWN: ZoneLook = M(night, {
  spot: false,
  key: [3.3, 2.5, 1.45],
  dir: [-0.62, 0.5, 0.6],
  up: [0.2, 0.17, 0.16],
  dn: [0.17, 0.12, 0.06],
  fog: [0.35, 0.25, 0.12],
  fogDen: 0.5,
  exp: 1.1,
  sat: 1.06,
  con: 1.03,
  tint: [1.05, 1, 0.9],
  shade: [1, 0.98, 1.02],
  vig: 0.45,
});
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const l3 = (a: C3, b: C3, k: number): C3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** Blend two looks; used for the Dawn and for bosses who bring their own light. */
export function mixLook(a: ZoneLook, b: ZoneLook, k: number): ZoneLook {
  if (k <= 0) return a;
  const r = { ...a };
  for (const q of ['key', 'dir', 'up', 'dn', 'lantern', 'fog', 'tint', 'shade'] as const) r[q] = l3(a[q], b[q], k);
  for (const q of ['lanternR', 'fogDen', 'fogH', 'exp', 'sat', 'con', 'vig', 'wet', 'minVis', 'wind'] as const)
    r[q] = lerp(a[q], b[q], k);
  return r;
}
export function applyLook(L: Look, z: ZoneLook) {
  L.exposure = z.exp;
  L.sat = z.sat;
  L.contrast = z.con;
  L.tint.setRGB(...z.tint);
  L.shadowTint.setRGB(...z.shade);
  L.vignette = z.vig;
  L.fogCol.setRGB(...z.fog);
  L.fogDen = z.fogDen;
  L.fogH = z.fogH;
  void THREE;
}
