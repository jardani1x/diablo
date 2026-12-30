import { hashStr, Rng } from '../core/rng';
import {
  ad,
  add,
  bell,
  bow,
  bubbles,
  buf,
  Buf,
  choir,
  Clip,
  crackle,
  creak,
  drive,
  fade,
  finish,
  gust,
  highpass,
  hiss,
  hump,
  hz,
  loop,
  lowpass,
  pluck,
  Pole,
  ring,
  scatter,
  SR,
  Svf,
  throat,
  thump,
  tick,
  trim,
  VOWEL,
  whoosh,
  widen,
} from './dsp';

/**
 * Every sound that is not music, as a recipe. `n` is how many different takes to make, `lv` how loud it sits in the mix
 * (decibels, measured the way dsp.loudness does), `sec` how long the tape runs before the silence is cut off.
 */
export interface Patch {
  n: number;
  lv: number;
  sec: number;
  make: (o: Clip, r: Rng, i: number) => void;
  stereo?: boolean;
  /** Beds go round for ever: [seconds before the loop, seconds of overlap]. */
  loop?: [number, number];
}
const TAU = Math.PI * 2;
const BANK: Record<string, Patch> = {};
const mono = (id: string, n: number, lv: number, sec: number, make: (o: Buf, r: Rng, i: number) => void) =>
  (BANK[id] = { n, lv, sec, make: (c, r, i) => make(c[0], r, i) });
const wide = (
  id: string,
  n: number,
  lv: number,
  sec: number,
  make: (o: Clip, r: Rng, i: number) => void,
  lp?: [number, number],
) => (BANK[id] = { n, lv, sec, make, stereo: true, loop: lp });
/** A pitch that slides through the given points. */
const slide =
  (dur: number, ...f: number[]) =>
  (t: number) => {
    const k = Math.max(0, Math.min(0.9999, t / dur)) * (f.length - 1),
      i = Math.floor(k),
      q = k - i;
    return f[i] * Math.pow(f[i + 1] / f[i], q * q * (3 - 2 * q));
  };
const D = [62, 64, 65, 67, 69, 71, 72, 74].map(hz);

// ------------------------------------------------------------ blades, fists and arrows
mono('sw_light', 4, -27, 0.3, (o, r) => {
  whoosh(o, r, 0, r.range(0.15, 0.2), 700, 3200, 1, 0.5, 1.3);
  ring(
    o,
    0.05,
    [
      [r.range(3000, 3600), 0.02, 0.04],
      [5200, 0.012, 0.03],
    ],
    1,
    0.03,
  );
});
mono('sw_heavy', 3, -25, 0.5, (o, r) => {
  whoosh(o, r, 0, r.range(0.3, 0.36), 170, 900, 1.2, 0.58, 0.9);
  whoosh(o, r, 0.04, 0.28, 500, 1700, 0.35, 0.6);
});
mono('sw_claw', 3, -26, 0.32, (o, r) => {
  for (let i = 0; i < 3; i++) whoosh(o, r, i * 0.026, 0.13, 1100 + i * 260, 4200, 0.7, 0.45, 1.8);
});
mono('dodge', 3, -28, 0.42, (o, r) => {
  gust(o, r, 0, 0.32, 500, 1500, 0.7, t => hump(t, 0.32, 0.3) * 0.8);
  scatter(r, 0.02, 0.26, 60, t => gust(o, r, t, 0.02, 1800, 900, 1, q => ad(q, 0.003, 0.005) * 0.5));
  thump(o, 0.25, 110, 60, 0.02, 0.03, 0.4);
});
mono('bow_draw', 2, -36, 0.5, (o, r) => creak(o, r, 0, 0.42, 22, 70, 0.5, [420, 760, 1300, 2300]));
mono('bow_shot', 4, -24, 0.5, (o, r) => {
  pluck(o, r, 0, r.range(92, 108), 0.35, 0.16, 0.8, 0.4);
  gust(o, r, 0.004, 0.11, 2600, 900, 1.2, t => ad(t, 0.004, 0.022) * 1.1);
  ring(
    o,
    0.002,
    [
      [340, 0.4, 0.02],
      [820, 0.25, 0.012],
    ],
    1,
  );
});
mono('throw', 3, -26, 0.36, (o, r) => whoosh(o, r, 0, 0.26, 420, 1500, 1, 0.35));
mono('knife', 3, -28, 0.36, (o, r) => {
  const f = r.range(24, 30);
  const s = hiss(r),
    b = new Svf(3400, 2.2);
  add(o, 0, 0.28, t => b.run(s()).bp * hump(t, 0.28, 0.25) * (0.35 + 0.65 * Math.abs(Math.sin(t * f * Math.PI))));
  ring(
    o,
    0,
    [
      [4100, 0.05, 0.06],
      [6300, 0.03, 0.04],
    ],
    1,
    0.01,
  );
});
mono('wheel', 2, -27, 0.7, (o, r) => {
  const s = hiss(r),
    b = new Svf(1900, 1.8);
  add(
    o,
    0,
    0.62,
    t => b.run(s()).bp * hump(t, 0.62, 0.3) * (0.2 + 0.8 * Math.pow(Math.abs(Math.sin(t * 17 * Math.PI)), 2)),
  );
  ring(
    o,
    0,
    [
      [1180, 0.12, 0.2],
      [1730, 0.09, 0.16],
      [2890, 0.06, 0.1],
    ],
    1,
    0.02,
  );
});

// ------------------------------------------------------------ what a blow lands on
mono('hit_flesh', 5, -21, 0.4, (o, r) => {
  thump(o, 0, r.range(150, 190), r.range(48, 62), 0.016, 0.05, 1);
  gust(o, r, 0, 0.07, 1900, 500, 0.8, t => ad(t, 0.001, 0.014) * 1.5);
  scatter(r, 0.01, 0.1, 90, (t, k) =>
    gust(o, r, t, 0.016, r.range(500, 1700), 420, 3, q => ad(q, 0.002, 0.005) * (1 - k) * 1.1),
  );
});
mono('hit_bone', 5, -21, 0.4, (o, r) => {
  thump(o, 0, 210, 95, 0.012, 0.025, 0.7);
  ring(
    o,
    0,
    Array.from({ length: 7 }, () => [r.range(620, 3900), r.range(0.2, 0.6), r.range(0.008, 0.03)] as const),
    0.9,
  );
  gust(o, r, 0, 0.03, 4200, 2200, 0.8, t => ad(t, 0.0006, 0.005) * 1.1);
  for (let i = 0; i < 4; i++) tick(o, r.range(0.03, 0.2), r.range(900, 3600), r.range(0.006, 0.02), r.range(0.05, 0.2));
});
mono('hit_wax', 3, -23, 0.34, (o, r) => {
  thump(o, 0, 240, 100, 0.012, 0.03, 0.9);
  gust(o, r, 0, 0.09, 1300, 380, 0.8, t => ad(t, 0.002, 0.022) * 1.3, 'lp');
  scatter(r, 0.01, 0.12, 50, t => tick(o, t, r.range(500, 1100), 0.006, 0.12));
});
mono('hit_ghost', 3, -25, 0.6, (o, r) => {
  const f = r.range(380, 560);
  throat(o, r, 0, 0.5, {
    f: slide(0.5, f, f * 0.55),
    say: 'uo',
    amp: t => ad(t, 0.01, 0.1),
    breath: 1.6,
    edge: 0.6,
    size: 0.9,
  });
  gust(o, r, 0, 0.3, 1500, 400, 1, t => ad(t, 0.004, 0.06) * 0.7);
});
mono('hit_wood', 4, -21, 0.4, (o, r) => {
  const k = r.range(0.9, 1.12);
  ring(
    o,
    0,
    [
      [170 * k, 0.9, 0.05],
      [390 * k, 0.8, 0.03],
      [760 * k, 0.6, 0.02],
      [1240 * k, 0.4, 0.014],
    ],
    1,
  );
  gust(o, r, 0, 0.03, 3000, 1200, 0.8, t => ad(t, 0.0008, 0.006) * 0.9);
  crackle(o, r, 0.01, 0.16, 70, 900, 3400, 0.35, q => 1 - q);
});
mono('hit_stone', 4, -21, 0.5, (o, r) => {
  thump(o, 0, 160, 70, 0.012, 0.035, 0.9);
  gust(o, r, 0, 0.06, 5200, 1500, 0.7, t => ad(t, 0.0006, 0.01) * 1.4);
  ring(
    o,
    0,
    [
      [r.range(1400, 1900), 0.35, 0.02],
      [r.range(2600, 3300), 0.25, 0.012],
    ],
    1,
  );
  crackle(o, r, 0.03, 0.3, 60, 1300, 4800, 0.3, q => (1 - q) ** 2);
});
const CLANG = [1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.2];
mono('hit_metal', 5, -22, 0.9, (o, r) => {
  const f = r.range(520, 880);
  ring(
    o,
    0,
    CLANG.map((q, i) => [f * q * r.range(0.985, 1.015), 0.55 / (1 + i * 0.35), 0.2 / (1 + i * 0.7)] as const),
    0.8,
  );
  gust(o, r, 0, 0.02, 6000, 3000, 0.8, t => ad(t, 0.0004, 0.004) * 1.1);
  thump(o, 0, 190, 90, 0.01, 0.03, 0.5);
});
mono('hit_light', 3, -24, 0.7, (o, r) => {
  for (let i = 0; i < 6; i++)
    ring(o, i * r.range(0.004, 0.02), [[r.pick(D) * r.pick([4, 6, 8]), r.range(0.1, 0.35), r.range(0.05, 0.16)]], 1);
  gust(o, r, 0, 0.08, 6000, 3500, 0.8, t => ad(t, 0.001, 0.02) * 0.5);
});
mono('hit_dust', 3, -27, 0.3, (o, r) => {
  gust(o, r, 0, 0.18, 1200, 500, 0.7, t => ad(t, 0.006, 0.035));
  thump(o, 0, 170, 90, 0.02, 0.025, 0.4);
});
mono('crit', 3, -17, 0.6, (o, r) => {
  thump(o, 0, 170, 36, 0.024, 0.085, 1.3);
  drive(o, 2);
  gust(o, r, 0, 0.05, 5200, 1500, 0.7, t => ad(t, 0.0005, 0.009) * 1.8);
  crackle(o, r, 0.006, 0.09, 190, 900, 4200, 0.6, k => 1 - k);
  ring(
    o,
    0,
    [
      [r.range(2300, 2800), 0.12, 0.12],
      [r.range(3700, 4300), 0.08, 0.08],
    ],
    1,
  );
});
mono('arrow_in', 4, -25, 0.3, (o, r) => {
  ring(
    o,
    0,
    [
      [r.range(210, 270), 0.8, 0.03],
      [r.range(520, 640), 0.5, 0.018],
      [1500, 0.25, 0.008],
    ],
    1,
  );
  gust(o, r, 0, 0.03, 2600, 1200, 0.9, t => ad(t, 0.0008, 0.006) * 0.8);
  add(o, 0.01, 0.2, t => Math.sin(t * TAU * 74) * Math.sin(t * TAU * 23) * ad(t, 0.005, 0.04) * 0.25);
});
mono('clang_shield', 4, -19, 1.2, (o, r) => {
  const f = r.range(330, 420);
  ring(
    o,
    0,
    CLANG.map((q, i) => [f * q * r.range(0.98, 1.02), 0.6 / (1 + i * 0.25), 0.3 / (1 + i * 0.6)] as const),
    0.9,
  );
  gust(o, r, 0, 0.03, 5200, 2400, 0.8, t => ad(t, 0.0004, 0.006) * 1.2);
  thump(o, 0, 170, 75, 0.012, 0.05, 1);
});
mono('ward_ring', 3, -23, 1, (o, r) => {
  const f = r.pick([D[4], D[5], D[7]]) * 2;
  ring(
    o,
    0,
    [
      [f, 0.5, 0.18],
      [f * 1.503, 0.35, 0.14],
      [f * 2.76, 0.25, 0.09],
      [f * 5.4, 0.12, 0.04],
    ],
    1,
    0.004,
  );
});

// ------------------------------------------------------------ fire
const flame = (o: Buf, r: Rng, at: number, dur: number, g: number, lo = 260, hi = 2600) => {
  const n = hiss(r),
    s = new Svf(hi, 0.8),
    w = new Svf(7, 0.8),
    n2 = hiss(r);
  add(o, at, dur, (t, i) => {
    const wob = w.run(n2()).lp * 26;
    if ((i & 31) === 0) s.set(lo + (hi - lo) * Math.exp((-t / dur) * 3.2), 0.8);
    return s.run(n()).lp * Math.max(0.1, 0.75 + wob) * hump(t, dur, 0.14) * g;
  });
};
mono('fire_cast', 3, -23, 0.7, (o, r) => {
  flame(o, r, 0, 0.5, 1.3, 300, 3400);
  thump(o, 0, 130, 60, 0.05, 0.06, 0.6, 0.01);
  crackle(o, r, 0.05, 0.4, 45, 1200, 5200, 0.35, k => 1 - k);
});
mono('fire_blast', 4, -17, 1.5, (o, r) => {
  thump(o, 0, 130, 34, 0.05, 0.16, 1.4, 0.004);
  drive(o, 1.8);
  flame(o, r, 0, 1.1, 1.8, 180, 5200);
  gust(o, r, 0, 0.08, 6000, 900, 0.7, t => ad(t, 0.001, 0.018) * 1.2);
  crackle(o, r, 0.08, 1.1, 55, 900, 5000, 0.4, k => (1 - k) ** 1.5);
});
mono('fire_big', 2, -13.5, 2.8, (o, r) => {
  thump(o, 0, 110, 26, 0.09, 0.42, 1.8, 0.004);
  drive(o, 2);
  flame(o, r, 0, 2.1, 2, 120, 5600);
  gust(o, r, 0, 0.14, 7000, 700, 0.7, t => ad(t, 0.001, 0.03) * 1.6);
  crackle(o, r, 0.1, 2.3, 60, 500, 4200, 0.6, k => (1 - k) ** 1.4);
  for (let i = 0; i < 9; i++) thump(o, 0.25 + r.next() * 1.3, r.range(120, 260), 70, 0.02, 0.03, r.range(0.1, 0.3));
});
mono('fire_hit', 4, -25, 0.5, (o, r) => {
  flame(o, r, 0, 0.32, 1.2, 400, 4200);
  crackle(o, r, 0.02, 0.3, 80, 1500, 6000, 0.4, k => 1 - k);
});
mono('breath', 3, -22, 0.75, (o, r) => {
  const n = hiss(r),
    s = new Svf(1400, 0.7),
    rr = r.range(26, 34);
  add(o, 0, 0.72, t => s.run(n()).lp * fade(t, 0.72, 0.2, 0.36) * (0.75 + 0.25 * Math.sin(t * TAU * rr)) * 1.3);
  crackle(o, r, 0.05, 0.6, 70, 1000, 5000, 0.35, k => hump(k, 1, 0.5));
});
mono('meteor', 1, -23, 1.3, (o, r) => {
  const n = hiss(r),
    s = new Svf(300, 2.4);
  add(o, 0, 1.2, (t, i) => {
    if ((i & 31) === 0) s.set(2600 * Math.exp(-t * 1.9), 2.4);
    return s.run(n()).bp * Math.pow(t / 1.2, 1.6) * 2.4;
  });
  crackle(o, r, 0.3, 0.9, 60, 900, 4200, 0.35, k => k);
});
mono('steam', 2, -23, 1.2, (o, r) => gust(o, r, 0, 1.1, 6200, 2400, 0.6, t => ad(t, 0.02, 0.24), 'bp'));

// ------------------------------------------------------------ cold
const ice = (o: Buf, r: Rng, at: number, n: number, spread: number, g: number, lo = 2100, hi = 8600) => {
  for (let i = 0; i < n; i++) {
    const f = lo * Math.pow(hi / lo, r.next());
    ring(
      o,
      at + spread * r.next() ** 1.6,
      [
        [f, 1, r.range(0.012, 0.07)],
        [f * 1.52, 0.5, 0.02],
      ],
      g * r.range(0.15, 0.7),
    );
  }
};
mono('cold_cast', 3, -25, 0.8, (o, r) => {
  ice(o, r, 0, 14, 0.24, 0.5);
  gust(o, r, 0, 0.4, 3000, 7000, 1, t => hump(t, 0.4, 0.3) * 0.7);
});
mono('cold_hit', 4, -25, 0.5, (o, r) => {
  ice(o, r, 0, 9, 0.07, 0.7);
  gust(o, r, 0, 0.12, 6500, 3500, 0.8, t => ad(t, 0.001, 0.02) * 0.7);
});
mono('cold_nova', 2, -19, 1.7, (o, r) => {
  whoosh(o, r, 0, 0.8, 500, 5200, 1.5, 0.25, 0.8);
  thump(o, 0, 140, 45, 0.04, 0.12, 0.9);
  ice(o, r, 0.02, 60, 0.9, 0.5);
});
mono('shatter', 4, -18, 1.1, (o, r) => {
  gust(o, r, 0, 0.06, 7200, 2600, 0.7, t => ad(t, 0.0006, 0.012) * 1.6);
  ice(o, r, 0, 46, 0.5, 0.8, 1500, 9000);
  thump(o, 0, 200, 80, 0.015, 0.04, 0.7);
});

// ------------------------------------------------------------ lightning
const zap = (o: Buf, r: Rng, at: number, dur: number, g: number, rate = 120) => {
  const n = hiss(r),
    hp = new Svf(1900, 0.8);
  let gate = 0,
    hold = 0,
    ph = 0;
  add(o, at, dur, t => {
    if (--hold <= 0) {
      gate = r.chance(0.5) ? r.range(0.3, 1) : 0.05;
      hold = (SR / rate) * r.range(0.15, 1.6);
    }
    ph += r.range(85, 125) / SR;
    const buzz = ph % 1 < 0.12 ? 1 : 0;
    return hp.run(n() * gate + buzz * gate * 0.8).hp * hump(t, dur, 0.1) * g;
  });
};
mono('zap', 5, -22, 0.5, (o, r) => {
  gust(o, r, 0, 0.02, 7000, 3000, 0.7, t => ad(t, 0.0004, 0.004) * 1.4);
  zap(o, r, 0, r.range(0.2, 0.36), 1);
  thump(o, 0, 160, 80, 0.02, 0.03, 0.4);
});
mono('strike', 4, -14, 2.8, (o, r) => {
  gust(o, r, 0, 0.12, 8000, 1400, 0.6, t => ad(t, 0.0004, 0.022) * 2.4);
  zap(o, r, 0, 0.3, 1.2, 220);
  thump(o, 0, 120, 38, 0.04, 0.16, 1.2, 0.002);
  // the sky rolls away afterwards
  const n = hiss(r),
    s = new Svf(240, 0.7),
    w = new Svf(5, 0.7),
    n2 = hiss(r);
  add(o, 0.05, 2.6, t => s.run(n()).lp * (0.5 + w.run(n2()).lp * 30) * Math.exp(-t * 1.5) * 1.7);
});
mono('light_hit', 4, -25, 0.3, (o, r) => zap(o, r, 0, 0.18, 1, 260));

// ------------------------------------------------------------ the light itself
mono('holy_hit', 4, -25, 1, (o, r) => {
  const f = r.pick([D[0], D[2], D[4], D[7]]) * 2;
  ring(
    o,
    0,
    [
      [f, 0.6, 0.22],
      [f * 2.001, 0.35, 0.16],
      [f * 3.01, 0.22, 0.1],
      [f * 4.2, 0.12, 0.06],
    ],
    1,
    0.002,
  );
  gust(o, r, 0, 0.12, 5000, 2500, 0.8, t => ad(t, 0.002, 0.025) * 0.5);
});
wide('holy', 3, -20, 1.6, (o, r, i) => {
  const f = [D[0], D[4], D[3]][i % 3];
  choir(o, r, 0, 1.3, f, 'a', 0.5, 4, 0.2, t => hump(t, 1.3, 0.16));
  choir(o, r, 0.02, 1.3, f * 1.5, 'a', 0.4, 3, 0.2, t => hump(t, 1.3, 0.2));
  for (const c of o) bell(c, r, 0, f * 2, 1.6, 0.35, 0.4);
});
wide('sunbeam', 2, -18, 1.4, (o, r) => {
  for (const c of o) {
    whoosh(c, r, 0, 0.9, 700, 5200, 1, 0.2, 0.7);
    thump(c, 0, 150, 48, 0.04, 0.12, 0.8);
  }
  choir(o, r, 0, 1.2, D[0], 'a', 0.5, 4, 0.2, t => hump(t, 1.2, 0.1));
  choir(o, r, 0, 1.2, D[4], 'a', 0.5, 4, 0.2, t => hump(t, 1.2, 0.1));
});
wide('dawn', 1, -12.5, 5.6, (o, r) => {
  const major = [50, 57, 62, 66, 69, 74].map(hz);
  major.forEach((f, i) => choir(o, r, i * 0.07, 4.9 - i * 0.07, f, 'oaaa', 0.42, 4, 0.12, t => hump(t, 4.9, 0.2)));
  for (const c of o) {
    bell(c, r, 0.02, hz(62), 5.5, 0.8, 0.4);
    bell(c, r, 0.34, hz(69), 4.5, 0.5, 0.5);
    bell(c, r, 0.62, hz(74), 4, 0.42, 0.5);
    whoosh(c, r, 0, 1.6, 200, 3800, 1.1, 0.35, 0.6);
    thump(c, 0, 90, 36, 0.1, 0.5, 0.9, 0.02);
  }
});
wide('dawn_end', 1, -22, 3, (o, r) => {
  [62, 65, 69].forEach(m => choir(o, r, 0, 2.6, hz(m), 'ou', 0.4, 3, 0.3, t => hump(t, 2.6, 0.12)));
  for (const c of o) gust(c, r, 0.1, 2.4, 1800, 260, 0.7, t => hump(t, 2.4, 0.3) * 0.9);
});
mono('ember_full', 1, -21, 2.4, (o, r) =>
  [62, 66, 69, 74, 78, 81].forEach((m, i) =>
    ring(
      o,
      i * 0.07,
      [
        [hz(m), 0.5, 0.42],
        [hz(m) * 2.003, 0.3, 0.26],
        [hz(m) * 3.02, 0.14, 0.12],
      ],
      1,
      0.004,
    ),
  ),
);
wide('noon', 1, -10.5, 5, (o, r) => {
  [38, 50, 57, 62, 69, 74, 81].forEach(m => choir(o, r, 0, 4.4, hz(m), 'aaa', 0.4, 4, 0.2, t => ad(t, 0.03, 1.1)));
  for (const c of o) {
    thump(c, 0, 120, 24, 0.12, 0.9, 2);
    gust(c, r, 0, 2.6, 7800, 500, 0.6, t => ad(t, 0.004, 0.5) * 1.6);
    bell(c, r, 0, hz(38), 5, 1.1, 0.8);
  }
});

// ------------------------------------------------------------ earth, wood, wind, rot
const rubble = (o: Buf, r: Rng, at: number, dur: number, g: number) => {
  scatter(r, at, dur, 34, (t, k) => {
    const s = (1 - k) * r.range(0.3, 1) * g;
    thump(o, t, r.range(120, 380), r.range(70, 160), 0.01, r.range(0.01, 0.03), s * 0.7);
    tick(o, t, r.range(700, 2600), r.range(0.004, 0.014), s * 0.4);
  });
};
mono('slam', 4, -15, 1.6, (o, r) => {
  thump(o, 0, 120, 32, 0.035, 0.2, 1.6, 0.002);
  gust(o, r, 0, 0.2, 2600, 260, 0.7, t => ad(t, 0.001, 0.04) * 1.6, 'lp');
  drive(o, 2.2);
  rubble(o, r, 0.03, 0.9, 0.7);
});
mono('dig', 3, -22, 0.8, (o, r) => {
  const n = hiss(r),
    s = new Svf(1300, 0.9);
  add(o, 0, 0.3, t => s.run(n()).bp * hump(t, 0.3, 0.35) * (0.6 + 0.4 * Math.sin(t * 190)) * 1.4);
  crackle(o, r, 0.02, 0.6, 130, 600, 3600, 0.45, k => (1 - k) ** 1.3);
  thump(o, 0.02, 120, 60, 0.02, 0.05, 0.6);
});
mono('rise', 4, -20, 1.4, (o, r) => {
  gust(o, r, 0, 0.9, 300, 1200, 0.8, t => hump(t, 0.9, 0.35) * 1.3, 'lp');
  rubble(o, r, 0.05, 1, 0.8);
  crackle(o, r, 0.05, 1, 90, 500, 2600, 0.4, k => 1 - k);
});
mono('dust', 3, -27, 0.7, (o, r) => gust(o, r, 0, 0.6, 900, 300, 0.7, t => ad(t, 0.02, 0.12), 'lp'));
mono('fissure', 2, -14, 2.4, (o, r) => {
  thump(o, 0, 110, 28, 0.06, 0.34, 1.6, 0.003);
  drive(o, 2);
  rubble(o, r, 0, 1.9, 1.3);
  creak(o, r, 0, 1.4, 30, 9, 1.1, [120, 260, 480, 900]);
  gust(o, r, 0, 1.6, 900, 120, 0.7, t => ad(t, 0.01, 0.35) * 1.4, 'lp');
});
mono('roots', 3, -20, 1.2, (o, r) => {
  creak(o, r, 0, 0.8, 18, 60, 1.2, [260, 440, 760, 1300]);
  creak(o, r, 0.15, 0.7, 30, 14, 0.9, [340, 610, 1100, 1900]);
  crackle(o, r, 0.02, 0.8, 80, 400, 2600, 0.4, k => 1 - k);
  thump(o, 0, 110, 50, 0.03, 0.06, 0.4);
});
mono('gale', 3, -21, 1.8, (o, r) => {
  const n = hiss(r),
    s = new Svf(500, 2.6),
    s2 = new Svf(1500, 3.5),
    w = r.range(2, 3.4);
  add(o, 0, 1.7, (t, i) => {
    if ((i & 63) === 0) {
      const q = 1 + 0.4 * Math.sin(t * TAU * w);
      s.set(480 * q, 2.4);
      s2.set(1350 * q, 4);
    }
    const x = n();
    return (s.run(x).bp + s2.run(x).bp * 0.5) * hump(t, 1.7, 0.35) * 1.2;
  });
});
mono('spew', 3, -21, 1, (o, r) => {
  throat(o, r, 0, 0.7, {
    f: slide(0.7, 75, 58),
    say: 'oa',
    amp: t => hump(t, 0.7, 0.3),
    breath: 0.9,
    rough: 0.8,
    size: 1.3,
  });
  gust(o, r, 0.05, 0.6, 900, 400, 0.8, t => hump(t, 0.6, 0.3) * 0.9);
  bubbles(o, r, 0.05, 0.8, 50, 180, 900, 0.5, k => 1 - k);
});
mono('poison', 3, -26, 0.8, (o, r) => {
  bubbles(o, r, 0, 0.5, 46, 260, 1200, 0.5, k => 1 - k);
  gust(o, r, 0, 0.6, 5200, 3200, 0.9, t => ad(t, 0.02, 0.12) * 0.5);
});
mono('splash', 3, -20, 1.2, (o, r) => {
  gust(o, r, 0, 0.6, 3600, 700, 0.6, t => ad(t, 0.004, 0.1) * 1.4);
  thump(o, 0, 160, 60, 0.03, 0.08, 0.8);
  bubbles(o, r, 0.04, 0.9, 60, 280, 1800, 0.5, k => (1 - k) ** 1.4);
});

// ------------------------------------------------------------ tricks
mono('blink', 3, -23, 0.7, (o, r) => {
  gust(o, r, 0, 0.28, 400, 5200, 1.4, t => Math.pow(t / 0.28, 2) * 1.1);
  thump(o, 0.28, 240, 70, 0.02, 0.05, 0.9);
  gust(o, r, 0.28, 0.3, 3800, 600, 0.8, t => ad(t, 0.001, 0.05));
});
mono('needles', 3, -24, 0.7, (o, r) => {
  for (let i = 0; i < 9; i++) {
    const t = i * 0.022 + r.next() * 0.01;
    whoosh(o, r, t, 0.09, 2200, 6200, 0.5, 0.4, 2);
    ring(o, t + 0.06, [[r.range(4200, 7000), 0.12, 0.02]], 1);
  }
});
mono('execute', 2, -16, 0.9, (o, r) => {
  whoosh(o, r, 0, 0.14, 900, 5000, 1.2, 0.7, 1.2);
  thump(o, 0.11, 150, 36, 0.02, 0.1, 1.5);
  gust(o, r, 0.11, 0.07, 5200, 1200, 0.7, t => ad(t, 0.0005, 0.012) * 1.8);
  ring(
    o,
    0.11,
    [
      [2900, 0.16, 0.2],
      [4350, 0.1, 0.14],
      [6900, 0.05, 0.08],
    ],
    1,
  );
  scatter(r, 0.13, 0.3, 60, t => gust(o, r, t, 0.02, 900, 420, 3, q => ad(q, 0.002, 0.006)));
});
mono('hush', 2, -26, 1.4, (o, r) => gust(o, r, 0, 1.3, 5200, 260, 0.9, t => hump(t, 1.3, 0.2)));
mono('snuff', 3, -24, 0.7, (o, r) => {
  gust(o, r, 0, 0.16, 1700, 700, 0.8, t => hump(t, 0.16, 0.4) * 1.2);
  gust(o, r, 0.12, 0.5, 6200, 4200, 0.9, t => ad(t, 0.01, 0.09) * 0.5);
});
mono('sonic', 2, -18, 1.2, (o, r) => {
  thump(o, 0, 200, 44, 0.05, 0.16, 1.3);
  add(o, 0, 0.9, t => Math.sin(TAU * (900 * t * Math.exp(-t * 2.2))) * ad(t, 0.004, 0.13) * 0.5);
  gust(o, r, 0, 0.5, 2600, 300, 0.7, t => ad(t, 0.002, 0.07) * 1.2);
});

// ------------------------------------------------------------ shouting and shape changing
mono('shout', 3, -15, 1.4, (o, r, i) => {
  const f = [128, 116, 138][i % 3],
    n = 1.1;
  throat(o, r, 0, n, {
    f: slide(n, f * 0.8, f * 1.5, f * 1.42, f * 0.9),
    say: ['oaao', 'aaao', 'eaao'][i % 3],
    amp: t => fade(t, n, 0.04, 0.4),
    breath: 0.35,
    rough: 0.55,
    edge: 0.95,
    size: 1.12,
  });
  drive(o, 1.6);
  thump(o, 0.03, 110, 48, 0.05, 0.12, 0.35);
});
mono('rage', 2, -17, 1.3, (o, r) => {
  throat(o, r, 0, 1.1, {
    f: slide(1.1, 74, 128, 92),
    say: 'raar',
    amp: t => fade(t, 1.1, 0.1, 0.4),
    breath: 0.4,
    rough: 0.9,
    edge: 0.9,
    size: 1.2,
  });
  drive(o, 1.8);
});
mono('howl', 2, -18, 2.4, (o, r, i) => {
  const f = i ? 340 : 380;
  throat(o, r, 0, 2.2, {
    f: t => slide(2.2, f * 0.62, f, f * 1.03, f, f * 0.7)(t) * (1 + 0.012 * Math.sin(t * 34)),
    say: 'uouu',
    amp: t => fade(t, 2.2, 0.18, 0.7),
    breath: 0.25,
    rough: 0.05,
    edge: 0.4,
    size: 0.85,
  });
});
mono('shift', 3, -19, 1.1, (o, r) => {
  throat(o, r, 0.05, 0.8, {
    f: slide(0.8, 150, 66),
    say: 'era',
    amp: t => hump(t, 0.8, 0.35),
    breath: 0.5,
    rough: 0.9,
    edge: 0.8,
    size: 1.25,
  });
  scatter(r, 0, 0.5, 36, t => tick(o, t, r.range(500, 1900), 0.012, 0.35));
  gust(o, r, 0, 0.5, 600, 1800, 0.8, t => hump(t, 0.5, 0.4) * 0.7);
});

// ------------------------------------------------------------ bells
wide('toll', 3, -16, 5, (o, r, i) => {
  const f = [146.8, 130.8, 110][i % 3];
  for (const c of o) bell(c, r, 0, f, 4.8, 1, 0.7, 0.002);
});
wide('bellhit', 2, -14, 3.4, (o, r) => {
  for (const c of o) {
    bell(c, r, 0, r.range(170, 200), 3.2, 1, 1, 0.012);
    thump(c, 0, 160, 50, 0.02, 0.1, 0.9);
    rubble(c, r, 0.05, 0.5, 0.4);
  }
});
wide('bigbell', 1, -9.5, 13, (o, r) => {
  for (const c of o) {
    bell(c, r, 0, 73.4, 13, 1.3, 0.85, 0.001);
    bell(c, r, 0.004, 146.9, 7, 0.35, 0.6);
    thump(c, 0, 90, 36, 0.03, 0.3, 0.7);
  }
});
mono('knock', 2, -17, 1.9, (o, r) => {
  // three, a rest, and nothing
  for (let i = 0; i < 3; i++) {
    const t = i * 0.44 + r.next() * 0.01,
      g = [1, 0.86, 1.08][i];
    thump(o, t, 105, 46, 0.018, 0.12, g);
    ring(
      o,
      t,
      [
        [118, 0.5, 0.07],
        [262, 0.32, 0.04],
        [540, 0.12, 0.02],
      ],
      g,
    );
    gust(o, r, t, 0.05, 900, 300, 0.8, q => ad(q, 0.001, 0.01) * g * 0.7);
  }
});

// ------------------------------------------------------------ blessings and doors
wide('ward', 2, -20, 1.8, (o, r) => {
  [62, 69, 74].forEach((m, i) => choir(o, r, i * 0.03, 1.5, hz(m), 'ua', 0.4, 3, 0.2, t => hump(t, 1.5, 0.2)));
  for (const c of o)
    ring(
      c,
      0,
      [
        [hz(86), 0.3, 0.3],
        [hz(93), 0.2, 0.2],
      ],
      1,
      0.02,
    );
});
wide('shrine', 2, -17, 3.4, (o, r, i) => {
  const c0 = i ? [57, 64, 69, 73] : [62, 66, 69, 74];
  c0.forEach((m, j) => choir(o, r, j * 0.09, 2.8, hz(m), 'oa', 0.4, 4, 0.16, t => hump(t, 2.8, 0.2)));
  for (const c of o) {
    c0.forEach((m, j) => bell(c, r, 0.05 + j * 0.1, hz(m + 12), 3, 0.35, 0.4));
    creak(c, r, 0, 0.5, 12, 34, 0.35, [180, 340, 640, 1100]);
  }
});
mono('relight', 2, -22, 1, (o, r) => {
  gust(o, r, 0, 0.1, 6200, 3000, 0.9, t => ad(t, 0.002, 0.02) * 1.2);
  flame(o, r, 0.05, 0.7, 1, 300, 2600);
  ring(
    o,
    0.05,
    [
      [880, 0.2, 0.2],
      [1320, 0.12, 0.14],
    ],
    1,
    0.02,
  );
});
wide('heal', 2, -23, 1.4, (o, r) =>
  [69, 74, 78].forEach((m, i) => choir(o, r, i * 0.07, 1.1, hz(m), 'ua', 0.4, 3, 0.2, t => hump(t, 1.1, 0.25))),
);
wide('levelup', 1, -12, 5.4, (o, r) => {
  // a peal in the major: the oldest way of saying something good has happened
  const peal = [86, 85, 83, 81, 79, 78, 74];
  for (const c of o) peal.forEach((m, i) => bell(c, r, i * 0.115, hz(m - 12), 3.4, 0.55 + (i === 6 ? 0.4 : 0), 0.55));
  [50, 57, 62, 66, 69, 74].forEach(m => choir(o, r, 0.5, 4.2, hz(m), 'oaa', 0.36, 3, 0.14, t => hump(t, 4.2, 0.18)));
  for (const c of o) thump(c, 0.74, 90, 40, 0.05, 0.35, 0.9);
});
wide('portal', 1, -17, 3.4, (o, r) => {
  for (const c of o) {
    for (let i = 0; i < 3; i++) {
      thump(c, i * 0.24, 130, 62, 0.02, 0.07, 1);
      ring(
        c,
        i * 0.24,
        [
          [170, 0.8, 0.06],
          [390, 0.5, 0.035],
          [820, 0.25, 0.02],
        ],
        1,
      );
    }
    creak(c, r, 0.72, 1.1, 14, 46, 0.8, [240, 430, 820, 1500]);
    whoosh(c, r, 0.7, 1.8, 300, 1700, 0.8, 0.3, 0.8);
  }
  [57, 64, 69].forEach(m => choir(o, r, 0.9, 2.2, hz(m), 'ou', 0.35, 3, 0.2, t => hump(t, 2.2, 0.3)));
});
mono('door', 1, -20, 1.6, (o, r) => {
  whoosh(o, r, 0, 0.9, 240, 1400, 1.2, 0.3, 0.7);
  creak(o, r, 0.05, 0.9, 16, 40, 0.7);
  thump(o, 0.9, 100, 44, 0.03, 0.12, 1);
});
mono('smash', 4, -20, 1, (o, r) => {
  gust(o, r, 0, 0.05, 5600, 1800, 0.7, t => ad(t, 0.0006, 0.009) * 1.4);
  thump(o, 0, 210, 90, 0.015, 0.04, 0.8);
  for (let i = 0; i < 22; i++) {
    const f = r.range(900, 4300);
    ring(
      o,
      0.01 + 0.45 * r.next() ** 1.7,
      [
        [f, 1, r.range(0.008, 0.035)],
        [f * 1.46, 0.5, 0.012],
      ],
      r.range(0.08, 0.35),
    );
  }
});
mono('chest', 2, -20, 1.5, (o, r) => {
  ring(
    o,
    0,
    [
      [620, 0.4, 0.03],
      [1500, 0.3, 0.02],
      [2700, 0.2, 0.012],
    ],
    1,
  );
  creak(o, r, 0.08, 0.8, 20, 58, 1, [280, 520, 980, 1700]);
  thump(o, 0.86, 130, 60, 0.02, 0.07, 1);
  ring(
    o,
    0.86,
    [
      [240, 0.5, 0.05],
      [560, 0.3, 0.03],
    ],
    1,
  );
});
mono('coffin', 2, -20, 1.8, (o, r) => {
  creak(o, r, 0, 1.2, 9, 30, 1.2, [170, 330, 620, 1150]);
  gust(o, r, 0.1, 1.1, 500, 260, 0.8, t => hump(t, 1.1, 0.5) * 0.5);
  thump(o, 1.2, 100, 46, 0.03, 0.12, 1.1);
});
mono('cage', 2, -20, 1.6, (o, r) => {
  for (let i = 0; i < 5; i++)
    ring(
      o,
      i * 0.05 + r.next() * 0.02,
      CLANG.slice(0, 5).map((q, j) => [430 * q * r.range(0.96, 1.04), 0.4 / (1 + j * 0.4), 0.1] as const),
      0.6,
    );
  creak(o, r, 0.25, 0.9, 34, 90, 0.9, [700, 1240, 2100, 3300]);
});
wide('sunrise', 1, -15, 4, (o, r) => {
  [50, 57, 62, 66, 74].forEach((m, i) => choir(o, r, i * 0.1, 3.4, hz(m), 'ua', 0.4, 4, 0.14, t => hump(t, 3.4, 0.35)));
  for (const c of o) whoosh(c, r, 0, 2.4, 240, 3000, 0.8, 0.5, 0.6);
});

// ------------------------------------------------------------ warnings
mono('warn', 2, -28, 0.9, (o, r) => {
  add(o, 0, 0.7, t => Math.sin(TAU * (110 * t + 60 * t * t)) * hump(t, 0.7, 0.75) * 0.8);
  gust(o, r, 0, 0.7, 300, 900, 1.4, t => hump(t, 0.7, 0.8) * 0.6);
});

// ------------------------------------------------------------ throats of the dead
const say = (id: string, n: number, lv: number, sec: number, f: (o: Buf, r: Rng, i: number) => void) =>
  mono('v_' + id, n, lv, sec, f);
say('groan_a', 4, -24, 1.4, (o, r, i) => {
  const d = r.range(0.8, 1.15),
    f = r.range(62, 84);
  throat(o, r, 0, d, {
    f: slide(d, f, f * r.range(1.1, 1.35), f * 0.85),
    say: ['uoa', 'oau', 'moo', 'oa'][i % 4],
    amp: t => hump(t, d, 0.4),
    breath: 0.55,
    rough: 0.7,
    size: 1.22,
    edge: 0.55,
  });
});
say('groan_d', 3, -22, 1.6, (o, r) => {
  const f = r.range(80, 98);
  throat(o, r, 0, 1.2, {
    f: slide(1.2, f * 1.2, f, f * 0.5),
    say: 'aoum',
    amp: t => fade(t, 1.2, 0.05, 0.9),
    breath: 0.7,
    rough: 0.75,
    size: 1.2,
    edge: 0.6,
  });
  thump(o, 0.7, 100, 48, 0.03, 0.08, 0.8);
});
const bones = (o: Buf, r: Rng, at: number, n: number, dur: number, g: number, bias = 1.5) => {
  for (let i = 0; i < n; i++) {
    const f = r.range(480, 2600),
      t = at + dur * Math.pow(r.next(), bias);
    ring(
      o,
      t,
      [
        [f, 1, r.range(0.012, 0.035)],
        [f * r.range(2.4, 2.9), 0.5, 0.012],
        [f * 5.1, 0.2, 0.006],
      ],
      g * r.range(0.25, 1),
    );
  }
};
say('bone_a', 4, -27, 0.8, (o, r) => {
  // teeth
  const k = r.range(20, 30);
  for (let i = 0; i < 9; i++)
    ring(
      o,
      i / k + r.next() * 0.008,
      [
        [r.range(1500, 2100), 0.7, 0.012],
        [r.range(3600, 4300), 0.4, 0.007],
      ],
      hump(i / 9, 1, 0.4) + 0.2,
    );
  throat(o, r, 0, 0.5, {
    f: () => 90,
    say: 'eu',
    amp: t => hump(t, 0.5, 0.4) * 0.5,
    breath: 2.4,
    size: 0.9,
    edge: 0.7,
  });
});
say('bone_d', 4, -20, 1.2, (o, r) => {
  bones(o, r, 0, 26, 0.75, 0.8);
  thump(o, 0, 170, 80, 0.02, 0.04, 0.7);
});
say('imp_a', 5, -26, 0.5, (o, r, i) => {
  const f = r.range(420, 620),
    d = r.range(0.2, 0.32);
  throat(o, r, 0, d, {
    f: t => slide(d, f, f * r.range(1.3, 1.31), f * 0.9)(t) * (1 + 0.05 * Math.sin(t * 160)),
    say: ['ia', 'aie', 'iei', 'ea', 'ii'][i % 5],
    amp: t => hump(t, d, 0.3),
    breath: 0.3,
    rough: 0.25,
    size: 0.62,
    edge: 0.8,
  });
});
say('imp_d', 4, -23, 0.9, (o, r) => {
  const f = r.range(620, 780);
  throat(o, r, 0, 0.42, {
    f: slide(0.42, f, f * 1.25, f * 0.5),
    say: 'iaou',
    amp: t => fade(t, 0.42, 0.02, 0.25),
    breath: 0.35,
    rough: 0.2,
    size: 0.6,
    edge: 0.8,
  });
  gust(o, r, 0.3, 0.45, 5600, 3000, 0.9, t => ad(t, 0.01, 0.08) * 0.6);
});
say('chant_a', 3, -24, 1.6, (o, r, i) => {
  for (const q of [1, 1.004, 1.5])
    throat(o, r, 0, 1.3, {
      f: () => [98, 110, 104][i % 3] * q,
      say: ['mom', 'oeo', 'umo'][i % 3],
      amp: t => fade(t, 1.3, 0.15, 0.4) * 0.6,
      breath: 0.2,
      rough: 0.15,
      size: 1.1,
      edge: 0.4,
    });
});
say('chant_d', 2, -22, 1.2, (o, r) => {
  throat(o, r, 0, 0.9, {
    f: slide(0.9, 150, 120, 70),
    say: 'aou',
    amp: t => fade(t, 0.9, 0.03, 0.6),
    breath: 0.6,
    rough: 0.3,
    size: 1.1,
  });
  bubbles(o, r, 0.3, 0.6, 30, 200, 700, 0.3);
});
say('hound_a', 4, -22, 0.7, (o, r, i) => {
  const f = r.range(105, 135);
  if (i % 2)
    throat(o, r, 0, 0.6, {
      f: slide(0.6, f * 0.7, f * 0.8),
      say: 'rr',
      amp: t => hump(t, 0.6, 0.5),
      breath: 0.5,
      rough: 1,
      size: 0.95,
      edge: 0.7,
    });
  else
    throat(o, r, 0, 0.22, {
      f: slide(0.22, f * 1.2, f * 2.1, f),
      say: 'ra',
      amp: t => ad(t, 0.012, 0.07),
      breath: 0.7,
      rough: 0.7,
      size: 0.88,
      edge: 1,
    });
  drive(o, 1.5);
});
say('hound_d', 3, -22, 0.8, (o, r) => {
  const f = r.range(520, 640);
  throat(o, r, 0, 0.55, {
    f: slide(0.55, f, f * 1.2, f * 0.45),
    say: 'aiu',
    amp: t => fade(t, 0.55, 0.02, 0.4),
    breath: 0.3,
    rough: 0.1,
    size: 0.8,
    edge: 0.7,
  });
  thump(o, 0.4, 120, 60, 0.02, 0.05, 0.7);
});
say('wail_a', 3, -23, 2, (o, r) => {
  const f = r.range(330, 420);
  throat(o, r, 0, 1.7, {
    f: t => slide(1.7, f * 0.8, f * 1.35, f * 1.1, f * 0.62)(t) * (1 + 0.022 * Math.sin(t * 38)),
    say: 'uoau',
    amp: t => hump(t, 1.7, 0.35),
    breath: 0.8,
    size: 0.95,
    edge: 0.5,
  });
});
say('wail_d', 2, -22, 1.8, (o, r) => {
  throat(o, r, 0, 1.5, {
    f: t => slide(1.5, 560, 380, 180)(t) * (1 + 0.03 * Math.sin(t * 44)),
    say: 'aou',
    amp: t => fade(t, 1.5, 0.05, 1.2),
    breath: 1.4,
    size: 0.95,
    edge: 0.6,
  });
});
say('crow_a', 4, -24, 0.7, (o, r) => {
  const f = r.range(390, 480),
    two = r.chance(0.5);
  for (let i = 0; i < (two ? 2 : 1); i++)
    throat(o, r, i * 0.28, 0.24, {
      f: slide(0.24, f * 1.1, f * 1.15, f * 0.85),
      say: 'ae',
      amp: t => fade(t, 0.24, 0.02, 0.12),
      breath: 0.7,
      rough: 0.95,
      size: 0.6,
      edge: 1,
    });
  drive(o, 1.7);
});
say('crow_d', 2, -23, 0.7, (o, r) => {
  throat(o, r, 0, 0.36, {
    f: slide(0.36, 620, 700, 300),
    say: 'ea',
    amp: t => fade(t, 0.36, 0.01, 0.25),
    breath: 0.8,
    rough: 0.9,
    size: 0.56,
    edge: 1,
  });
  scatter(r, 0.1, 0.4, 28, t => gust(o, r, t, 0.03, 1500, 700, 1, q => ad(q, 0.005, 0.008) * 0.8));
});
say('wood_a', 4, -23, 0.9, (o, r) => {
  creak(o, r, 0, r.range(0.5, 0.75), r.range(12, 22), r.range(34, 60), 1.2, [210, 390, 720, 1250]);
});
say('wood_d', 3, -19, 1.4, (o, r) => {
  gust(o, r, 0, 0.04, 4200, 1500, 0.8, t => ad(t, 0.0006, 0.008) * 1.5);
  ring(
    o,
    0,
    [
      [190, 0.9, 0.06],
      [430, 0.8, 0.04],
      [860, 0.6, 0.024],
    ],
    1.1,
  );
  creak(o, r, 0.04, 0.9, 60, 12, 1.2, [190, 360, 640, 1200]);
  crackle(o, r, 0.02, 0.9, 70, 600, 3000, 0.4, k => 1 - k);
  thump(o, 0.6, 90, 44, 0.03, 0.1, 0.9);
});
say('moth_a', 3, -28, 0.9, (o, r) => {
  const n = hiss(r),
    s = new Svf(620, 0.9),
    w = r.range(24, 32);
  add(o, 0, 0.8, t => s.run(n()).bp * hump(t, 0.8, 0.4) * Math.pow(0.5 + 0.5 * Math.sin(t * TAU * w), 2.4) * 2);
  scatter(r, 0.05, 0.6, 40, t => tick(o, t, r.range(3200, 5200), 0.004, 0.09));
});
say('moth_d', 2, -26, 0.9, (o, r) => {
  gust(o, r, 0, 0.6, 1100, 400, 0.7, t => ad(t, 0.01, 0.12) * 1.2);
  scatter(r, 0, 0.5, 90, (t, k) => tick(o, t, r.range(2600, 5600), 0.004, 0.16 * (1 - k)));
});
say('stag_a', 2, -20, 1.7, (o, r) => {
  const f = r.range(120, 140);
  throat(o, r, 0, 1.4, {
    f: slide(1.4, f, f * 2.2, f * 2.4, f * 1.1),
    say: 'uoau',
    amp: t => hump(t, 1.4, 0.45),
    breath: 0.35,
    rough: 0.55,
    size: 1.3,
    edge: 0.8,
  });
});
say('stag_d', 2, -20, 1.8, (o, r) => {
  throat(o, r, 0, 1.4, {
    f: slide(1.4, 290, 220, 80),
    say: 'aou',
    amp: t => fade(t, 1.4, 0.04, 1),
    breath: 0.6,
    rough: 0.6,
    size: 1.3,
    edge: 0.8,
  });
  thump(o, 0.9, 85, 40, 0.04, 0.16, 1);
});
say('gurgle_a', 4, -24, 1.1, (o, r) => {
  const f = r.range(68, 90);
  throat(o, r, 0, 0.8, {
    f: slide(0.8, f, f * 1.3, f),
    say: 'oro',
    amp: t => hump(t, 0.8, 0.4),
    breath: 0.5,
    rough: 0.6,
    size: 1.12,
  });
  bubbles(o, r, 0, 0.85, 42, 170, 800, 0.35, k => hump(k, 1, 0.4));
});
say('gurgle_d', 3, -22, 1.4, (o, r) => {
  throat(o, r, 0, 0.9, {
    f: slide(0.9, 120, 60),
    say: 'aou',
    amp: t => fade(t, 0.9, 0.03, 0.7),
    breath: 0.7,
    rough: 0.7,
    size: 1.15,
  });
  bubbles(o, r, 0.1, 1.1, 50, 150, 900, 0.5, k => 1 - k);
});
say('human_a', 5, -24, 0.6, (o, r, i) => {
  const f = r.range(128, 170),
    d = r.range(0.22, 0.36);
  throat(o, r, 0, d, {
    f: slide(d, f, f * 1.35, f * 0.95),
    say: ['a', 'ea', 'ao', 'aa', 'ra'][i % 5],
    amp: t => ad(t, 0.02, d * 0.35),
    breath: 0.35,
    rough: 0.35,
    size: r.range(0.98, 1.08),
    edge: 0.8,
  });
});
say('human_d', 4, -21, 1.2, (o, r, i) => {
  const f = r.range(170, 215);
  throat(o, r, 0, 0.8, {
    f: slide(0.8, f, f * 1.15, f * 0.55),
    say: ['aao', 'eau', 'aou', 'oau'][i % 4],
    amp: t => fade(t, 0.8, 0.02, 0.55),
    breath: 0.45,
    rough: 0.3,
    size: 1.03,
    edge: 0.8,
  });
  thump(o, 0.62, 110, 50, 0.03, 0.08, 0.7);
});
BANK.v_choir_a = {
  n: 3,
  lv: -23,
  sec: 1.4,
  stereo: true,
  make: (o, r, i) =>
    [
      [69, 70],
      [72, 73],
      [74, 80],
    ][i % 3].forEach(m => choir(o, r, 0, 1.2, hz(m), 'ao', 0.4, 2, 0.15, t => hump(t, 1.2, 0.2))),
};
BANK.v_choir_d = {
  n: 2,
  lv: -22,
  sec: 1.4,
  stereo: true,
  make: (o, r) =>
    [72, 73].forEach(m =>
      throat(o[0], r, 0, 1.1, {
        f: slide(1.1, hz(m), hz(m - 7), hz(m - 19)),
        say: 'aou',
        amp: t => fade(t, 1.1, 0.02, 0.8),
        breath: 0.3,
        size: 0.8,
      }),
    ),
};
say('brute_a', 3, -19, 1.4, (o, r, i) => {
  const f = r.range(50, 62);
  throat(o, r, 0, 1.1, {
    f: slide(1.1, f, f * 1.5, f * 0.9),
    say: ['oa', 'uao', 'ra'][i % 3],
    amp: t => hump(t, 1.1, 0.35),
    breath: 0.35,
    rough: 0.8,
    size: 1.45,
    edge: 0.75,
  });
  drive(o, 1.5);
});
say('brute_d', 2, -17, 2, (o, r) => {
  throat(o, r, 0, 1.5, {
    f: slide(1.5, 92, 70, 38),
    say: 'aou',
    amp: t => fade(t, 1.5, 0.05, 1.1),
    breath: 0.5,
    rough: 0.8,
    size: 1.45,
    edge: 0.7,
  });
  thump(o, 1.05, 80, 32, 0.04, 0.26, 1.5);
  rubble(o, r, 1.05, 0.6, 0.4);
});
say('stone_a', 3, -22, 1, (o, r) => {
  const n = hiss(r),
    s = new Svf(420, 1.6),
    q = r.range(13, 19);
  add(o, 0, 0.8, t => s.run(n()).bp * hump(t, 0.8, 0.4) * (0.4 + 0.6 * Math.abs(Math.sin(t * q * TAU))) * 2);
  crackle(o, r, 0, 0.8, 90, 500, 2600, 0.4, k => hump(k, 1, 0.5));
});
say('stone_d', 3, -17, 1.8, (o, r) => {
  thump(o, 0, 120, 42, 0.03, 0.14, 1.2);
  rubble(o, r, 0, 1.4, 1.4);
  crackle(o, r, 0, 1.2, 120, 700, 4200, 0.4, k => (1 - k) ** 1.5);
});
say('metal_a', 3, -21, 1.6, (o, r) => {
  const f = r.range(150, 190);
  creak(o, r, 0, 1, 46, 100, 0.9, [f * 2.3, f * 4.1, f * 6.7, f * 11]);
  ring(
    o,
    0.05,
    CLANG.map((q, i) => [f * q, 0.3 / (1 + i * 0.4), 0.4 / (1 + i * 0.4)] as const),
    0.6,
    0.05,
  );
});
say('metal_d', 2, -17, 2.6, (o, r) => {
  for (let i = 0; i < 7; i++) {
    const f = r.range(170, 420);
    ring(
      o,
      i * 0.12 * r.range(0.7, 1.3),
      CLANG.map((q, j) => [f * q, 0.5 / (1 + j * 0.4), 0.3 / (1 + j * 0.5)] as const),
      0.6,
    );
  }
  thump(o, 0.2, 100, 40, 0.03, 0.2, 1.2);
  coins(o, r, 0.4, 16, 1.2, 0.35);
});

// ------------------------------------------------------------ the four at the graveside, and what they buried
say('bossbone_a', 3, -16, 2.2, (o, r, i) => {
  throat(o, r, 0, 1.8, {
    f: slide(1.8, 88, 130, 74),
    say: ['uoa', 'moa', 'oeu'][i % 3],
    amp: t => hump(t, 1.8, 0.4),
    breath: 0.7,
    rough: 0.6,
    size: 1.35,
    edge: 0.7,
  });
  throat(o, r, 0.08, 1.6, {
    f: slide(1.6, 178, 262, 150),
    say: 'uou',
    amp: t => hump(t, 1.6, 0.5) * 0.4,
    breath: 0.6,
    size: 1,
  });
  bones(o, r, 0.2, 16, 1.4, 0.3, 1);
});
say('bosssexton_a', 3, -16, 2, (o, r, i) => {
  throat(o, r, 0, 1.4, {
    f: slide(1.4, 58, 78, 50),
    say: ['oa', 'mao', 'rao'][i % 3],
    amp: t => hump(t, 1.4, 0.35),
    breath: 0.4,
    rough: 0.75,
    size: 1.42,
    edge: 0.75,
  });
  const n = hiss(r),
    s = new Svf(3200, 3);
  add(o, 0.3, 0.9, t => s.run(n()).bp * hump(t, 0.9, 0.6) * (0.5 + 0.5 * Math.sin(t * 210)) * 0.4);
});
BANK.v_bosschoir_a = {
  n: 2,
  lv: -16,
  sec: 2.6,
  stereo: true,
  make: (o, r, i) => {
    (i ? [50, 57, 58, 64, 65] : [45, 52, 53, 59, 60]).forEach(m =>
      choir(o, r, 0, 2.3, hz(m), 'uaao', 0.4, 3, 0.18, t => hump(t, 2.3, 0.45)),
    );
    throat(o[0], r, 0, 2, { f: () => hz(38), say: 'oao', amp: t => hump(t, 2, 0.4) * 0.6, rough: 0.4, size: 1.3 });
  },
};
BANK.v_bosssun_a = {
  n: 2,
  lv: -13,
  sec: 3.2,
  stereo: true,
  make: (o, r) => {
    for (const c of o) {
      throat(c, r, 0, 2.7, {
        f: slide(2.7, 38, 58, 34),
        say: 'uoau',
        amp: t => hump(t, 2.7, 0.4),
        breath: 0.6,
        rough: 0.9,
        size: 1.6,
        edge: 0.7,
      });
      gust(c, r, 0, 2.6, 200, 1500, 0.7, t => hump(t, 2.6, 0.5) * 0.8);
      bell(c, r, 0.1, 97, 3, 0.4, 0.3, 0.03);
    }
    [50, 56, 62].forEach(m => choir(o, r, 0.1, 2.6, hz(m), 'oa', 0.3, 3, 0.2, t => hump(t, 2.6, 0.5)));
  },
};
wide('boss_in', 1, -12, 5.6, (o, r) => {
  for (const c of o) {
    thump(c, 0, 76, 27, 0.08, 0.7, 1.8, 0.004);
    bell(c, r, 0, hz(38), 5.4, 0.9, 0.7, 0.004);
    gust(c, r, 0, 3, 1600, 140, 0.7, t => ad(t, 0.01, 0.6) * 0.8, 'lp');
  }
  [38, 45, 50, 51, 57].forEach(m => choir(o, r, 0.1, 4.2, hz(m), 'uoo', 0.42, 4, 0.16, t => hump(t, 4.2, 0.3)));
});
wide('boss_dead', 1, -11, 8, (o, r) => {
  for (const c of o) {
    thump(c, 0, 90, 26, 0.09, 0.7, 1.8, 0.003);
    rubble(c, r, 0.05, 2, 0.9);
    bell(c, r, 0.02, hz(50), 7.5, 1, 0.8);
    bell(c, r, 1.5, hz(57), 5.5, 0.5, 0.5);
    bell(c, r, 2.6, hz(62), 5, 0.45, 0.5);
  }
  [50, 57, 62, 66, 69].forEach((m, i) =>
    choir(o, r, 1.6 + i * 0.12, 5.4, hz(m), 'oaa', 0.38, 4, 0.14, t => hump(t, 5.4, 0.25)),
  );
});

// ------------------------------------------------------------ you
const grunt = (id: string, f0: number, size: number) => {
  mono('hurt_' + id, 4, -22, 0.6, (o, r, i) => {
    const f = f0 * r.range(0.95, 1.1),
      d = r.range(0.2, 0.32);
    throat(o, r, 0, d, {
      f: slide(d, f * 1.1, f * 1.35, f * 0.85),
      say: ['a', 'au', 'ea', 'oa'][i % 4],
      amp: t => ad(t, 0.012, d * 0.34),
      breath: 0.4,
      rough: 0.22,
      size,
      edge: 0.7,
    });
  });
  mono('dead_' + id, 1, -17, 1.8, (o, r) => {
    throat(o, r, 0, 1.3, {
      f: slide(1.3, f0 * 1.5, f0 * 1.3, f0 * 0.55),
      say: 'aoum',
      amp: t => fade(t, 1.3, 0.03, 1),
      breath: 0.5,
      rough: 0.2,
      size,
      edge: 0.7,
    });
    thump(o, 0.95, 95, 42, 0.03, 0.14, 1);
  });
};
grunt('f', 235, 0.86);
grunt('m', 132, 1.02);
grunt('b', 104, 1.14);

// ------------------------------------------------------------ boots
mono('ft_stone', 5, -35, 0.2, (o, r) => {
  thump(o, 0, 150, 80, 0.01, 0.016, 0.8);
  gust(o, r, 0, 0.03, r.range(2200, 3200), 1400, 1, t => ad(t, 0.0008, 0.005) * 0.9);
  gust(o, r, 0.035, 0.06, 3200, 2000, 1.1, t => ad(t, 0.01, 0.012) * 0.25);
});
mono('ft_grass', 5, -36, 0.26, (o, r) => {
  thump(o, 0, 110, 60, 0.012, 0.02, 0.7);
  scatter(r, 0, 0.14, 130, (t, k) =>
    gust(o, r, t, 0.012, r.range(2400, 5200), 2200, 1.4, q => ad(q, 0.002, 0.003) * (1 - k) * 0.5),
  );
});
mono('ft_gravel', 5, -35, 0.24, (o, r) => {
  thump(o, 0, 120, 70, 0.01, 0.016, 0.6);
  crackle(o, r, 0, 0.14, 240, 900, 4200, 0.6, k => 1 - k);
});
mono('ft_wood', 4, -34, 0.24, (o, r) =>
  ring(
    o,
    0,
    [
      [r.range(130, 170), 0.9, 0.035],
      [r.range(310, 380), 0.5, 0.022],
      [820, 0.25, 0.01],
    ],
    1,
  ),
);
mono('ft_water', 5, -33, 0.4, (o, r) => {
  gust(o, r, 0, 0.16, 1900, 700, 0.7, t => ad(t, 0.006, 0.03) * 1.1);
  bubbles(o, r, 0.02, 0.24, 46, 420, 1700, 0.4, k => 1 - k);
});

// ------------------------------------------------------------ things
function coins(o: Buf, r: Rng, at: number, n: number, dur: number, g: number) {
  for (let i = 0; i < n; i++) {
    const f = r.range(2700, 4300),
      t = at + dur * Math.pow(r.next(), 1.5);
    ring(
      o,
      t,
      [
        [f, 0.7, 0.05],
        [f * 1.51, 0.6, 0.04],
        [f * 2.18, 0.35, 0.025],
        [f * 2.9, 0.2, 0.015],
      ],
      g * r.range(0.3, 1),
    );
  }
}
mono('coin_drop', 3, -25, 0.8, (o, r) => coins(o, r, 0, 6, 0.32, 0.8));
mono('coin_get', 3, -25, 0.7, (o, r) => coins(o, r, 0, 4, 0.12, 0.9));
mono('item_drop', 3, -25, 0.5, (o, r) => {
  thump(o, 0, 170, 80, 0.015, 0.035, 0.8);
  ring(
    o,
    0.002,
    [
      [r.range(480, 640), 0.4, 0.05],
      [1240, 0.25, 0.035],
      [2300, 0.14, 0.02],
    ],
    1,
  );
  gust(o, r, 0, 0.08, 1400, 600, 0.8, t => ad(t, 0.002, 0.02) * 0.6);
});
/** Something worth walking back for. Two notes and a breath, always the same, so that it can be known in the dark. */
wide('rare_drop', 1, -14.5, 3.6, (o, r) => {
  for (const c of o) {
    bell(c, r, 0, hz(74), 3.2, 0.7, 0.5);
    bell(c, r, 0.2, hz(81), 3.2, 0.8, 0.5);
    ring(
      c,
      0.2,
      [
        [hz(93), 0.2, 0.5],
        [hz(98), 0.12, 0.4],
      ],
      1,
      0.01,
    );
  }
  [62, 69, 74, 78].forEach(m => choir(o, r, 0.16, 2.6, hz(m), 'ua', 0.34, 3, 0.16, t => hump(t, 2.6, 0.2)));
});
wide('good_drop', 1, -21, 1.6, (o, r) => {
  for (const c of o) {
    bell(c, r, 0, hz(74), 1.5, 0.6, 0.4);
    bell(c, r, 0.1, hz(78), 1.5, 0.5, 0.4);
  }
});
wide('relic_drop', 1, -17, 2.8, (o, r) => {
  for (const c of o) {
    ring(
      c,
      0,
      [
        [hz(57), 0.7, 0.7],
        [hz(57) * 2.71, 0.4, 0.4],
        [hz(57) * 5.2, 0.2, 0.2],
        [hz(57) * 1.003, 0.6, 0.7],
      ],
      1,
      0.02,
    );
    thump(c, 0, 90, 55, 0.03, 0.12, 0.6);
  }
  [57, 64].forEach(m => choir(o, r, 0, 2.2, hz(m), 'mu', 0.4, 3, 0.2, t => hump(t, 2.2, 0.3)));
});
mono('orb_get', 3, -25, 0.6, (o, r) => {
  const f = r.pick([hz(74), hz(78), hz(81)]);
  ring(
    o,
    0,
    [
      [f, 0.5, 0.09],
      [f * 2.01, 0.2, 0.05],
    ],
    1,
    0.004,
  );
  bubbles(o, r, 0, 0.2, 40, 600, 1600, 0.4);
});
mono('drink', 3, -23, 0.9, (o, r) => {
  ring(
    o,
    0,
    [
      [1900, 0.3, 0.02],
      [3100, 0.2, 0.014],
    ],
    1,
  );
  for (let i = 0; i < 3; i++) {
    const t = 0.08 + i * 0.17;
    let p = 0;
    add(o, t, 0.13, q => {
      p += (190 + 420 * Math.pow(q / 0.13, 1.4)) / SR;
      return Math.sin(p * TAU) * hump(q, 0.13, 0.55) * 0.8;
    });
    gust(o, r, t, 0.1, 700, 1500, 2, q => hump(q, 0.1, 0.5) * 0.4);
  }
});
mono('eq_metal', 3, -24, 0.7, (o, r) => {
  for (let i = 0; i < 3; i++)
    ring(
      o,
      i * 0.05 + r.next() * 0.02,
      CLANG.slice(0, 5).map((q, j) => [r.range(620, 900) * q, 0.35 / (1 + j * 0.5), 0.07] as const),
      0.7,
    );
  gust(o, r, 0, 0.2, 2200, 1200, 0.8, t => hump(t, 0.2, 0.3) * 0.4);
});
mono('eq_cloth', 3, -28, 0.4, (o, r) =>
  scatter(r, 0, 0.26, 80, (t, k) =>
    gust(o, r, t, 0.03, r.range(900, 2600), 900, 0.9, q => ad(q, 0.006, 0.007) * hump(k, 1, 0.4)),
  ),
);
mono('eq_wood', 2, -25, 0.4, (o, r) => {
  ring(
    o,
    0,
    [
      [280, 0.8, 0.04],
      [640, 0.5, 0.025],
      [1300, 0.25, 0.012],
    ],
    1,
  );
  ring(
    o,
    0.09,
    [
      [330, 0.5, 0.03],
      [760, 0.3, 0.02],
    ],
    1,
  );
});
mono('eq_ring', 2, -27, 0.6, (o, r) =>
  ring(
    o,
    0,
    [
      [3300, 0.6, 0.12],
      [5020, 0.4, 0.09],
      [7600, 0.2, 0.05],
    ],
    1,
  ),
);

// ------------------------------------------------------------ the book, and the counter
mono('ui_page', 3, -29, 0.5, (o, r) => {
  const n = hiss(r),
    s = new Svf(2600, 0.8),
    w = r.range(3, 5);
  add(o, 0, 0.36, (t, i) => {
    if ((i & 31) === 0) s.set(1700 + 2600 * hump(t, 0.36, 0.6), 0.9);
    return s.run(n()).bp * hump(t, 0.36, 0.55) * (0.55 + 0.45 * Math.sin(t * TAU * w * 3));
  });
  crackle(o, r, 0.03, 0.3, 70, 2200, 6000, 0.3, k => hump(k, 1, 0.6));
});
mono('ui_close', 2, -30, 0.3, (o, r) => {
  gust(o, r, 0, 0.16, 2600, 900, 0.8, t => hump(t, 0.16, 0.6) * 0.8);
  thump(o, 0.12, 160, 90, 0.01, 0.02, 0.9);
});
mono('ui_click', 3, -31, 0.14, (o, r) =>
  ring(
    o,
    0,
    [
      [r.range(840, 960), 0.7, 0.012],
      [2100, 0.4, 0.007],
      [3900, 0.2, 0.004],
    ],
    1,
  ),
);
mono('ui_lift', 2, -31, 0.24, (o, r) => {
  gust(o, r, 0, 0.1, 1100, 2600, 1, t => hump(t, 0.1, 0.6) * 0.7);
  ring(
    o,
    0.05,
    [
      [1150, 0.4, 0.02],
      [2600, 0.2, 0.012],
    ],
    1,
  );
});
mono('ui_nope', 2, -27, 0.4, (o, r) => {
  ring(
    o,
    0,
    [
      [146, 0.9, 0.045],
      [294, 0.4, 0.03],
    ],
    1,
  );
  ring(
    o,
    0.1,
    [
      [138, 0.9, 0.05],
      [277, 0.4, 0.03],
    ],
    1,
  );
  gust(o, r, 0, 0.03, 900, 500, 0.8, t => ad(t, 0.001, 0.006) * 0.5);
});
mono('ui_tip', 1, -28, 1.2, (o, r) => bell(o, r, 0, hz(81), 1.1, 0.6, 0.25));
mono('ui_socket', 1, -20, 1.6, (o, r) => {
  ring(
    o,
    0,
    [
      [1240, 0.5, 0.03],
      [2700, 0.3, 0.02],
    ],
    1,
  );
  thump(o, 0.02, 180, 90, 0.015, 0.04, 0.8);
  bell(o, r, 0.08, hz(69), 1.5, 0.7, 0.3);
});
mono('ui_kindle', 2, -21, 1.2, (o, r) => {
  flame(o, r, 0, 1, 1.3, 260, 3000);
  crackle(o, r, 0.03, 0.9, 60, 1100, 5200, 0.4, k => 1 - k);
});
mono('ui_anvil', 3, -18, 1.6, (o, r) => {
  const f = r.range(860, 940);
  for (const [t, g] of [
    [0, 1],
    [0.19, 0.35],
  ])
    ring(
      o,
      t,
      [
        [f, 0.5, 0.26],
        [f * 1.86, 0.5, 0.2],
        [f * 2.73, 0.4, 0.15],
        [f * 3.9, 0.26, 0.09],
        [f * 5.3, 0.15, 0.05],
      ],
      g,
    );
  thump(o, 0, 170, 80, 0.012, 0.04, 0.7);
});
wide('ui_learn', 1, -18, 2.6, (o, r) => {
  // a pane of glass, lit from behind
  for (const c of o)
    [74, 78, 81, 86].forEach((m, i) =>
      ring(
        c,
        i * 0.055,
        [
          [hz(m), 0.5, 0.34],
          [hz(m) * 2.76, 0.2, 0.12],
          [hz(m) * 5.4, 0.08, 0.05],
        ],
        1,
        0.003,
      ),
    );
  choir(o, r, 0, 1.9, hz(62), 'ua', 0.4, 4, 0.16, t => hump(t, 1.9, 0.25));
  choir(o, r, 0, 1.9, hz(69), 'ua', 0.35, 4, 0.16, t => hump(t, 1.9, 0.25));
});
mono('ui_stone', 2, -26, 0.8, (o, r) => {
  const n = hiss(r),
    s = new Svf(900, 1.2);
  add(o, 0, 0.55, t => s.run(n()).bp * hump(t, 0.55, 0.4) * (0.6 + 0.4 * Math.sin(t * 120)) * 1.2);
  thump(o, 0.45, 110, 60, 0.02, 0.05, 0.8);
});
wide('quest_new', 1, -19, 2.6, (o, r) => {
  for (const c of o) {
    bell(c, r, 0, hz(62), 2.4, 0.7, 0.35);
    const n = hiss(r),
      s = new Svf(3200, 1.4);
    add(c, 0.1, 0.7, t => s.run(n()).bp * Math.pow(Math.abs(Math.sin(t * 17)), 3) * fade(t, 0.7, 0.05, 0.2) * 0.35);
  }
});
wide('quest_done', 1, -16, 4, (o, r) => {
  for (const c of o) {
    bell(c, r, 0, hz(62), 3.6, 0.7, 0.4);
    bell(c, r, 0.36, hz(69), 3.4, 0.7, 0.4);
    bell(c, r, 0.72, hz(74), 3.2, 0.7, 0.4);
  }
  [62, 69].forEach(m => choir(o, r, 0.7, 2.6, hz(m), 'oa', 0.3, 3, 0.16, t => hump(t, 2.6, 0.25)));
});
wide('death', 1, -14, 6, (o, r) => {
  for (const c of o) {
    bell(c, r, 0.4, hz(45), 5.5, 1, 0.35, 0.002);
    bow(c, r, 0.2, 4.2, hz(38), 0.5, { n: 2, dark: 0.8 });
    for (let i = 0, k = 0; i < c.length; i++, k = i / SR) c[i] *= Math.min(1, k / 0.3) * Math.min(1, (6 - k) / 2.6);
  }
  [57, 60, 64].forEach(m => choir(o, r, 0.7, 4.4, hz(m), 'ou', 0.3, 3, 0.3, t => hump(t, 4.4, 0.25)));
});

// ------------------------------------------------------------ far away
mono('a_owl', 2, -33, 1.6, (o, r) => {
  const f = r.range(370, 420);
  for (const [t, d] of [
    [0, 0.22],
    [0.42, 0.14],
    [0.62, 0.55],
  ])
    throat(o, r, t, d, {
      f: slide(d, f, f * 1.06, f * 0.94),
      say: 'uu',
      amp: q => hump(q, d, 0.4),
      breath: 0.4,
      edge: 0.05,
      size: 0.9,
    });
});
mono('a_rope', 3, -34, 1.6, (o, r) =>
  creak(o, r, 0, r.range(0.9, 1.4), r.range(14, 20), r.range(26, 44), 1, [380, 690, 1150, 1900]),
);
mono('a_chain', 3, -34, 1.2, (o, r) => {
  for (let i = 0; i < 7; i++)
    ring(
      o,
      r.next() * 0.7,
      [
        [r.range(1500, 2300), 0.5, 0.05],
        [r.range(3000, 4600), 0.35, 0.03],
      ],
      r.range(0.2, 0.8),
    );
});
mono('a_drip', 5, -33, 0.6, (o, r) => {
  const f = r.range(620, 1500);
  let p = 0;
  add(o, 0, 0.12, t => {
    p += (f * (1 + 2.2 * t)) / SR;
    return Math.sin(p * TAU) * ad(t, 0.0015, 0.018);
  });
  tick(o, 0, f * 2.6, 0.006, 0.2);
});
mono('a_whisper', 4, -36, 1.8, (o, r) => {
  const w = Array.from({ length: 5 }, () => r.pick(['a', 'e', 'i', 'o', 'u'])).join('');
  throat(o, r, 0, 1.5, {
    f: () => 100,
    say: w,
    amp: t => hump(t, 1.5, 0.4) * (0.35 + 0.65 * Math.abs(Math.sin(t * r.range(11, 11.5)))),
    breath: 3,
    edge: 0.9,
    size: 0.95,
  });
  highpass(o, 500);
});
mono('a_frog', 4, -34, 0.7, (o, r) => {
  const f = r.range(95, 170),
    n = r.int(1, 3);
  for (let i = 0; i < n; i++)
    throat(o, r, i * 0.2, 0.15, {
      f: () => f,
      say: 'ro',
      amp: t => hump(t, 0.15, 0.4),
      rough: 0.9,
      size: 0.7,
      edge: 0.6,
    });
});
mono('a_cricket', 3, -40, 0.8, (o, r) => {
  const f = r.range(3700, 4500);
  for (let i = 0; i < 4; i++)
    add(o, i * 0.07, 0.05, t => Math.sin(t * TAU * f) * hump(t, 0.05, 0.5) * (0.6 + 0.4 * Math.sin(t * 900)));
});
mono('a_branch', 3, -31, 0.8, (o, r) => {
  ring(
    o,
    0,
    [
      [r.range(300, 420), 0.8, 0.03],
      [r.range(820, 1000), 0.6, 0.02],
      [2100, 0.4, 0.01],
    ],
    1,
  );
  crackle(o, r, 0.02, 0.4, 40, 700, 3000, 0.4, k => 1 - k);
});
mono('a_pick', 4, -33, 1, (o, r) => {
  const f = r.range(1500, 2000);
  ring(
    o,
    0,
    [
      [f, 0.5, 0.09],
      [f * 1.7, 0.4, 0.06],
      [f * 2.6, 0.2, 0.03],
    ],
    1,
  );
  crackle(o, r, 0.02, 0.3, 40, 900, 3000, 0.3, k => 1 - k);
});
mono('a_rocks', 3, -31, 1.8, (o, r) => rubble(o, r, 0, 1.4, 1));
mono('a_moan', 4, -34, 2.6, (o, r, i) => {
  const f = r.range(78, 120);
  throat(o, r, 0, 2.2, {
    f: slide(2.2, f, f * 1.25, f * 1.1, f * 0.8),
    say: ['uou', 'mou', 'oau', 'umu'][i % 4],
    amp: t => hump(t, 2.2, 0.4),
    breath: 0.5,
    rough: 0.25,
    size: 1.2,
    edge: 0.3,
  });
});
mono('a_wolf', 2, -34, 3, (o, r) => {
  const f = r.range(330, 400);
  throat(o, r, 0, 2.7, {
    f: t => slide(2.7, f * 0.6, f, f * 1.05, f * 0.98, f * 0.66)(t) * (1 + 0.01 * Math.sin(t * 32)),
    say: 'uouu',
    amp: t => fade(t, 2.7, 0.3, 1),
    breath: 0.25,
    edge: 0.3,
    size: 0.85,
  });
});
wide('a_bell', 3, -33, 6, (o, r, i) => {
  for (const c of o) bell(c, r, 0, hz([50, 53, 57][i % 3]), 5.6, 1, 0.15, 0.003);
});
mono('a_gust', 3, -31, 4, (o, r) => {
  const n = hiss(r),
    s = new Svf(420, 1.6),
    k = r.range(1.4, 2.2);
  add(o, 0, 3.8, (t, i) => {
    if ((i & 127) === 0) s.set(300 + 420 * hump(t, 3.8, 0.45) + 60 * Math.sin(t * k * 4), 1.7);
    return s.run(n()).bp * hump(t, 3.8, 0.45);
  });
});
mono('a_hammer', 3, -34, 1.4, (o, r) => {
  const f = r.range(900, 960);
  for (const [t, g] of [
    [0, 1],
    [0.24, 0.4],
    [0.62, 0.9],
  ])
    ring(
      o,
      t,
      [
        [f, 0.5, 0.16],
        [f * 1.86, 0.4, 0.12],
        [f * 2.73, 0.3, 0.08],
      ],
      g,
    );
});
mono('a_heart', 1, -26, 1, o => {
  thump(o, 0, 74, 40, 0.03, 0.07, 1, 0.006);
  thump(o, 0.27, 62, 36, 0.03, 0.08, 0.75, 0.006);
});
mono('a_bird', 6, -32, 1.4, (o, r) => {
  // nobody has heard one of these for twelve years
  const n = r.int(2, 5),
    f = r.range(2400, 4200);
  let t = 0;
  for (let i = 0; i < n; i++) {
    const d = r.range(0.05, 0.16),
      a = f * r.range(0.8, 1.25),
      b = f * r.range(0.8, 1.3),
      tr = r.chance(0.35) ? r.range(20, 34) : 0;
    let p = 0;
    add(o, t, d, q => {
      p += (a + (b - a) * (q / d) + (tr ? Math.sin(q * tr * TAU) * 320 : 0)) / SR;
      return Math.sin(p * TAU) * hump(q, d, 0.35) * 0.8;
    });
    t += d + r.range(0.03, 0.12);
  }
});

// ------------------------------------------------------------ beds
const wind = (o: Clip, r: Rng, f: number, q: number, g: number, sp = 1) => {
  for (const c of o) {
    const n = hiss(r),
      s = new Svf(f, q),
      a = r.next() * 6,
      b = r.next() * 6;
    add(c, 0, c.length / SR, (t, i) => {
      const w = 0.5 + 0.3 * Math.sin(t * 0.55 * sp + a) + 0.2 * Math.sin(t * 1.23 * sp + b);
      if ((i & 127) === 0) s.set(f * (0.65 + 0.8 * w), q);
      return s.run(n()).bp * (0.3 + w) * g;
    });
  }
};
const LP: [number, number] = [2, 2];
wide(
  'b_moor',
  1,
  -35,
  14,
  (o, r) => {
    wind(o, r, 330, 0.9, 1);
    wind(o, r, 1100, 3.2, 0.16, 1.4);
  },
  LP,
);
wide(
  'b_town',
  1,
  -40,
  12,
  (o, r) => {
    wind(o, r, 260, 0.8, 0.5);
    for (const c of o) crackle(c, r, 0, 12, 7, 900, 4200, 0.35);
  },
  LP,
);
wide(
  'b_crypt',
  1,
  -37,
  14,
  (o, r) => {
    wind(o, r, 130, 1.4, 1.2, 0.6);
    wind(o, r, 620, 5, 0.12, 0.8);
  },
  LP,
);
wide(
  'b_weald',
  1,
  -36,
  14,
  (o, r) => {
    wind(o, r, 1900, 0.5, 0.5, 1.2);
    wind(o, r, 300, 0.9, 0.7);
    for (const c of o) crackle(c, r, 0, 14, 5, 1500, 4500, 0.12);
  },
  LP,
);
wide(
  'b_fen',
  1,
  -36,
  14,
  (o, r) => {
    wind(o, r, 240, 0.9, 0.8);
    for (const c of o) {
      bubbles(c, r, 0, 13.6, 1.6, 140, 520, 0.4);
      const f = r.range(3900, 4300);
      add(
        c,
        0,
        14,
        t => Math.sin(t * TAU * f) * 0.012 * (0.5 + 0.5 * Math.sin(t * 90)) * (0.5 + 0.5 * Math.sin(t * 0.9)),
      );
    }
  },
  LP,
);
wide(
  'b_abbey',
  1,
  -35,
  14,
  (o, r) => {
    wind(o, r, 170, 1.2, 1.1, 0.7);
    for (const c of o) {
      const n = hiss(r),
        s = new Svf(700, 0.9),
        a = r.next() * 6;
      add(c, 0, 14, t => s.run(n()).bp * 0.35 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.1 + a), 3));
      bubbles(c, r, 0, 13.6, 2.2, 260, 1100, 0.2);
    }
  },
  LP,
);
wide(
  'b_mine',
  1,
  -36,
  14,
  (o, r) => {
    wind(o, r, 95, 1.3, 1.6, 0.5);
    for (const c of o) crackle(c, r, 0, 14, 4, 500, 2400, 0.2);
    for (const c of o) {
      const f = hz(74) * r.range(0.998, 1.002);
      add(c, 0, 14, t => Math.sin(t * TAU * f) * 0.01 * (0.5 + 0.5 * Math.sin(t * 0.7)));
    }
  },
  LP,
);
wide(
  'b_barrow',
  1,
  -34,
  14,
  (o, r) => {
    wind(o, r, 75, 1.2, 2, 0.5);
    for (const c of o) {
      const f = 36.7 * r.range(0.997, 1.003);
      add(
        c,
        0,
        14,
        t => (Math.sin(t * TAU * f) + 0.3 * Math.sin(t * TAU * f * 2)) * 0.16 * (0.6 + 0.4 * Math.sin(t * 0.9)),
      );
    }
  },
  LP,
);
wide(
  'b_fire',
  1,
  -33,
  7,
  (o, r) => {
    for (const c of o) {
      const n = hiss(r),
        s = new Svf(480, 0.6),
        w = new Svf(6, 0.8),
        n2 = hiss(r);
      add(c, 0, 7, t => s.run(n()).lp * (0.7 + w.run(n2()).lp * 24) * 0.5);
      crackle(c, r, 0, 7, 14, 900, 5200, 0.7);
    }
  },
  [1, 1],
);

// ------------------------------------------------------------ rendering
export const NAMES = Object.keys(BANK);
export const TAKES: Record<string, number> = Object.fromEntries(NAMES.map(k => [k, BANK[k].n]));
export const LOOPS: Record<string, { from: number; to: number }> = {};
for (const k of NAMES) {
  const l = BANK[k].loop;
  if (l) LOOPS[k] = { from: l[0], to: BANK[k].sec };
}
/** Make one take of one sound. The same name and number always give the same samples. */
export function render(id: string, i: number): Clip {
  const p = BANK[id];
  const r = new Rng(hashStr(id) + i * 7919);
  const c: Clip = p.stereo ? [buf(p.sec), buf(p.sec)] : [buf(p.sec)];
  p.make(c, r, i);
  if (p.loop) {
    finish(c, p.lv, 0);
    return loop(c, p.loop[0], p.loop[1]);
  }
  return finish(trim(c), p.lv);
}
export { BANK, lowpass, Pole, VOWEL, widen };
