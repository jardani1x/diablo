import { hashStr, Rng } from '../core/rng';
import {
  ad,
  add,
  bell,
  bow,
  buf,
  Buf,
  choir,
  Clip,
  crackle,
  drive,
  finish,
  gust,
  hiss,
  hump,
  hz,
  loop,
  pluck,
  Pole,
  ring,
  saw,
  Svf,
  thump,
  trim,
} from './dsp';

/**
 * The parish band. Each instrument is a handful of notes rendered once; the notes between are the nearest one played
 * faster or slower, never by more than a tone and a half.
 */
export interface Inst {
  /** Lowest and highest rendered note (midi) and how far apart they are. */
  lo: number;
  hi: number;
  step: number;
  sec: (midi: number) => number;
  lv: number;
  stereo?: boolean;
  /** [seconds before the loop, seconds of overlap]; notes then last as long as they are held. */
  loop?: [number, number];
  /** Seconds to come in and to die away. */
  in: number;
  out: number;
  /** How much of it goes to the hall. */
  wet: number;
  make: (o: Clip, r: Rng, f: number, m: number) => void;
}
const TAU = Math.PI * 2;
const all = (s: number) => () => s;

/** The wooden box behind the strings. */
function body(o: Buf, list: readonly (readonly [number, number, number])[], dry = 1) {
  const S = list.map(([f, q, g]) => ({ s: new Svf(f, q), g }));
  for (let i = 0; i < o.length; i++) {
    const x = o[i];
    let y = x * dry;
    for (const { s, g } of S) y += s.run(x).bp * g;
    o[i] = y;
  }
}

export const INST: Record<string, Inst> = {
  /** Gut strings, played with the fingers. The sound of somebody still being awake. */
  lute: {
    lo: 38,
    hi: 82,
    step: 4,
    sec: m => 3.6 - (m - 38) * 0.04,
    lv: -20,
    in: 0.001,
    out: 0.25,
    wet: 0.24,
    make: ([o], r, f) => {
      pluck(o, r, 0, f, 0.42, 2.6, 0.9, 0.22);
      body(
        o,
        [
          [112, 3, 0.7],
          [224, 4, 0.5],
          [430, 3, 0.35],
          [2300, 1.4, 0.25],
        ],
        0.8,
      );
      gust(o, r, 0, 0.02, 1500, 700, 1.4, t => ad(t, 0.001, 0.004) * 0.12);
    },
  },
  /** A psaltery: paired wires, struck with a quill. */
  wire: {
    lo: 58,
    hi: 94,
    step: 4,
    sec: m => 4.2 - (m - 58) * 0.045,
    lv: -21,
    in: 0.001,
    out: 0.4,
    wet: 0.42,
    make: ([o], r, f) => {
      pluck(o, r, 0, f, 0.8, 3.6, 0.7, 0.11);
      pluck(o, r, 0.007, f * 1.0032, 0.72, 3, 0.45, 0.13);
      body(
        o,
        [
          [330, 2, 0.4],
          [1250, 2, 0.3],
          [3100, 1.6, 0.3],
        ],
        0.75,
      );
      gust(o, r, 0, 0.012, 4200, 2500, 1.2, t => ad(t, 0.0006, 0.0025) * 0.2);
    },
  },
  viol: {
    lo: 38,
    hi: 78,
    step: 4,
    sec: all(5),
    lv: -23,
    loop: [1.7, 1.3],
    in: 0.22,
    out: 0.5,
    wet: 0.36,
    make: ([o], r, f, m) =>
      bow(o, r, 0, 5, f, 1, {
        n: 3,
        vib: 0.0034,
        apart: m < 50 ? 0.35 : 1,
        dark: 0.62 - (m - 38) * 0.004,
        body: m < 50 ? 0.62 : 1,
      }),
  },
  /** Hurdy-gurdy. It rattles because the bridge is loose; they leave it loose on purpose. */
  gurdy: {
    lo: 38,
    hi: 74,
    step: 6,
    sec: all(4.6),
    lv: -24,
    loop: [1.5, 1.2],
    in: 0.12,
    out: 0.3,
    wet: 0.22,
    make: ([o], r, f) => {
      bow(o, r, 0, 4.6, f, 1, { n: 2, vib: 0, dark: 0.18, buzz: 0.16, body: 1.25 });
      const w = r.range(5.2, 6);
      for (let i = 0; i < o.length; i++) o[i] *= 1 + 0.12 * Math.sin((i / o.length) * TAU * w);
    },
  },
  men: {
    lo: 38,
    hi: 62,
    step: 4,
    sec: all(4.6),
    lv: -22,
    stereo: true,
    loop: [1.4, 1.4],
    in: 0.3,
    out: 0.7,
    wet: 0.5,
    make: (o, r, f) => choir(o, r, 0, 4.6, f, 'o', 0.5, 6, 0.07),
  },
  women: {
    lo: 57,
    hi: 81,
    step: 4,
    sec: all(4.6),
    lv: -23,
    stereo: true,
    loop: [1.4, 1.4],
    in: 0.28,
    out: 0.7,
    wet: 0.55,
    make: (o, r, f) => choir(o, r, 0, 4.6, f, 'a', 0.5, 6, 0.1),
  },
  /** A bone whistle, mostly breath. */
  pipe: {
    lo: 62,
    hi: 90,
    step: 4,
    sec: all(3.4),
    lv: -23,
    loop: [1.2, 0.8],
    in: 0.05,
    out: 0.16,
    wet: 0.5,
    make: ([o], r, f) => {
      const n = hiss(r),
        a = new Svf(f, 9),
        b = new Svf(f * 2, 7),
        c = new Svf(f * 3.1, 2),
        w = r.range(4.7, 5.3);
      let p = 0;
      add(o, 0, 3.4, t => {
        const vib = Math.min(1, Math.max(0, (t - 0.4) / 0.6));
        p += (f * (1 - 0.02 * Math.exp(-t / 0.03) + 0.0045 * vib * Math.sin(t * w * TAU))) / 32000;
        const q = p * TAU,
          air = n();
        const tone = Math.sin(q) + 0.26 * Math.sin(2 * q + 0.4) + 0.12 * Math.sin(3 * q) + 0.04 * Math.sin(4 * q);
        return (
          tone * 0.42 * (1 + 0.07 * vib * Math.sin(t * w * TAU + 1)) +
          a.run(air).bp * 0.3 +
          b.run(air).bp * 0.12 +
          c.run(air).bp * (0.03 + 0.35 * Math.exp(-t / 0.018))
        );
      });
    },
  },
  organ: {
    lo: 38,
    hi: 78,
    step: 5,
    sec: all(4),
    lv: -23,
    loop: [1.2, 1.2],
    in: 0.06,
    out: 0.2,
    wet: 0.5,
    make: ([o], r, f) => {
      const P = [
        [0.5, 0.2],
        [1, 0.8],
        [2, 0.5],
        [3, 0.2],
        [4, 0.26],
        [6, 0.09],
        [8, 0.08],
      ].map(([k, g]) => ({ f: f * k * r.range(0.9992, 1.0008), g, p: r.next() }));
      const n = hiss(r),
        b = new Svf(f * 3, 3);
      add(o, 0, 4, t => {
        let y = 0;
        for (const q of P) y += Math.sin((q.p + t * q.f) * TAU) * q.g;
        return y * (1 + 0.02 * Math.sin(t * 5.4 * TAU)) + b.run(n()).bp * (0.04 + 0.5 * Math.exp(-t / 0.02));
      });
    },
  },
  /** Wet fingers on the rims of cups. */
  glass: {
    lo: 62,
    hi: 92,
    step: 5,
    sec: all(5),
    lv: -24,
    loop: [1.6, 1.6],
    in: 0.5,
    out: 1.1,
    wet: 0.6,
    make: ([o], r, f) => {
      const a = r.range(0.4, 0.8),
        b = r.range(0.9, 1.4),
        w = r.next() * 6,
        n = hiss(r),
        s = new Svf(f * 2, 12);
      add(o, 0, 5, t => {
        const q = t * f * TAU;
        return (
          Math.sin(q) * (0.7 + 0.18 * Math.sin(t * a * TAU + w)) +
          Math.sin(q * 1.0024 + 1) * 0.35 +
          Math.sin(q * 2.003) * 0.16 * (1 + 0.6 * Math.sin(t * b * TAU)) +
          Math.sin(q * 3.01) * 0.04 +
          s.run(n()).bp * 0.03
        );
      });
    },
  },
  /** Something with a great deal of breath behind it, a long way down. */
  horn: {
    lo: 33,
    hi: 61,
    step: 4,
    sec: all(3.2),
    lv: -20,
    in: 0.02,
    out: 0.4,
    wet: 0.4,
    make: ([o], r, f) => {
      const V = [0.997, 1, 1.0035].map(d => ({ d, p: r.next() }));
      const lp = new Svf(200, 0.8),
        lp2 = new Svf(200, 0.7);
      add(o, 0, 3.2, (t, i) => {
        const e = Math.min(1, t / 0.16) * Math.exp(-Math.max(0, t - 0.5) / 0.8);
        if ((i & 31) === 0) {
          lp.set(f * 1.4 + 2600 * e * e, 0.9);
          lp2.set(f * 2 + 3200 * e, 0.7);
        }
        let x = 0;
        for (const v of V) {
          const q = (f * v.d * (1 - 0.02 * Math.exp(-t / 0.05))) / 32000;
          v.p = (v.p + q) % 1;
          x += saw(v.p, q);
        }
        return lp2.run(lp.run(x).lp).lp * e * 0.5;
      });
      drive(o, 1.6);
    },
  },
  bell: {
    lo: 50,
    hi: 74,
    step: 6,
    sec: m => 6.4 - (m - 50) * 0.1,
    lv: -21,
    in: 0.001,
    out: 1.2,
    wet: 0.4,
    make: ([o], r, f, m) => bell(o, r, 0, f, 6.2 - (m - 50) * 0.1, 1, 0.3, 0.001),
  },
};

// ------------------------------------------------------------ things that are hit
export interface Drum {
  n: number;
  lv: number;
  sec: number;
  wet: number;
  make: (o: Buf, r: Rng) => void;
}
const skin = (o: Buf, r: Rng, f: number, d: number, g: number, hand: number) => {
  thump(o, 0, f * 1.6, f, 0.02, d, g, 0.0015);
  ring(
    o,
    0,
    [
      [f * 1.59, 0.32, d * 0.5],
      [f * 2.14, 0.24, d * 0.36],
      [f * 2.65, 0.16, d * 0.25],
      [f * 3.5, 0.1, d * 0.16],
    ],
    g,
  );
  const s = new Pole(hand),
    n = hiss(r);
  add(o, 0, 0.09, t => s.lp(n()) * ad(t, 0.0012, 0.011) * g * 1.5);
};
export const DRUM: Record<string, Drum> = {
  dum: {
    n: 4,
    lv: -20,
    sec: 1.1,
    wet: 0.24,
    make: (o, r) => (skin(o, r, r.range(74, 78), 0.13, 1, 1300), void drive(o, 1.6)),
  },
  tek: {
    n: 4,
    lv: -25,
    sec: 0.4,
    wet: 0.24,
    make: (o, r) => {
      ring(
        o,
        0,
        [
          [r.range(360, 400), 0.6, 0.03],
          [r.range(600, 660), 0.5, 0.022],
          [980, 0.35, 0.016],
          [1700, 0.2, 0.01],
        ],
        1,
      );
      gust(o, r, 0, 0.05, 4200, 2200, 0.8, t => ad(t, 0.0008, 0.007) * 0.8);
    },
  },
  war: {
    n: 3,
    lv: -16,
    sec: 2.6,
    wet: 0.36,
    make: (o, r) => {
      skin(o, r, r.range(47, 50), 0.34, 1, 700);
      drive(o, 1.7);
    },
  },
  stick: {
    n: 4,
    lv: -27,
    sec: 0.3,
    wet: 0.3,
    make: (o, r) =>
      ring(
        o,
        0,
        [
          [r.range(840, 940), 0.8, 0.018],
          [r.range(1700, 2000), 0.5, 0.012],
          [3300, 0.25, 0.006],
        ],
        1,
      ),
  },
  clack: {
    n: 5,
    lv: -26,
    sec: 0.3,
    wet: 0.36,
    make: (o, r) => {
      const f = r.range(620, 1500);
      ring(
        o,
        0,
        [
          [f, 0.8, 0.022],
          [f * 2.71, 0.5, 0.012],
          [f * 5.2, 0.25, 0.006],
        ],
        1,
      );
      if (r.chance(0.4))
        ring(
          o,
          r.range(0.05, 0.09),
          [
            [f * 1.2, 0.5, 0.018],
            [f * 3.1, 0.3, 0.01],
          ],
          0.6,
        );
    },
  },
  anvil: {
    n: 3,
    lv: -25,
    sec: 1.6,
    wet: 0.44,
    make: (o, r) => {
      const f = r.range(585, 595);
      ring(
        o,
        0,
        [
          [f, 0.5, 0.24],
          [f * 1.86, 0.45, 0.2],
          [f * 2.73, 0.35, 0.14],
          [f * 3.9, 0.22, 0.08],
          [f * 5.3, 0.12, 0.05],
        ],
        1,
      );
      thump(o, 0, 150, 80, 0.012, 0.04, 0.5);
    },
  },
  shake: {
    n: 4,
    lv: -31,
    sec: 0.3,
    wet: 0.22,
    make: (o, r) => crackle(o, r, 0, 0.16, 260, 3000, 7000, 0.6, k => hump(k, 1, 0.35)),
  },
  spade: {
    n: 4,
    lv: -23,
    sec: 0.7,
    wet: 0.34,
    make: (o, r) => {
      const n = hiss(r),
        s = new Svf(1500, 0.9);
      add(o, 0, 0.2, t => s.run(n()).bp * ad(t, 0.006, 0.045) * 1.4);
      ring(
        o,
        0.002,
        [
          [r.range(1850, 2000), 0.12, 0.07],
          [r.range(2900, 3100), 0.08, 0.05],
        ],
        1,
      );
      thump(o, 0, 130, 62, 0.015, 0.05, 0.9);
      crackle(o, r, 0.12, 0.3, 90, 700, 2600, 0.25, k => 1 - k);
    },
  },
  /** What the ground does. */
  under: {
    n: 3,
    lv: -19,
    sec: 1.6,
    wet: 0.5,
    make: (o, r) => {
      thump(o, 0, 88, 41, 0.022, 0.17, 1, 0.003);
      ring(
        o,
        0,
        [
          [112, 0.4, 0.09],
          [231, 0.2, 0.05],
        ],
        1,
        0.002,
      );
      gust(o, r, 0, 0.08, 500, 200, 0.7, t => ad(t, 0.002, 0.02) * 0.5, 'lp');
    },
  },
};

// ------------------------------------------------------------ rendering
export const instNotes = (id: string): number[] => {
  const I = INST[id],
    a: number[] = [];
  for (let m = I.lo; m <= I.hi; m += I.step) a.push(m);
  return a;
};
/** The rendered note to use for a wanted one. */
export const nearest = (id: string, midi: number) => {
  const I = INST[id];
  return Math.max(
    I.lo,
    Math.min(I.lo + Math.floor((I.hi - I.lo) / I.step) * I.step, I.lo + Math.round((midi - I.lo) / I.step) * I.step),
  );
};
export function renderNote(id: string, m: number): Clip {
  const I = INST[id],
    r = new Rng(hashStr(id) + m * 131),
    s = I.sec(m);
  const c: Clip = I.stereo ? [buf(s), buf(s)] : [buf(s)];
  I.make(c, r, hz(m), m);
  if (I.loop) {
    finish(c, I.lv, 0);
    return loop(c, I.loop[0], I.loop[1]);
  }
  return finish(trim(c), I.lv, 0.03);
}
export function renderDrum(id: string, i: number): Clip {
  const D = DRUM[id],
    o = buf(D.sec);
  D.make(o, new Rng(hashStr(id) + i * 977));
  return finish(trim([o]), D.lv);
}
