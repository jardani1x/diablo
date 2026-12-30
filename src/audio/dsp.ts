import { Rng } from '../core/rng';

/**
 * Sound made from arithmetic. Everything heard in the game is computed here from sines, noise and filters:
 * nothing is recorded and nothing is downloaded. All of it is plain functions on arrays, so it runs in a worker,
 * on the page, or in a test.
 */
export const SR = 32000;
export type Buf = Float32Array;
/** One channel or two. */
export type Clip = Buf[];
const TAU = Math.PI * 2;

export const buf = (sec: number): Buf => new Float32Array(Math.max(1, Math.round(sec * SR)));
export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
export const db = (d: number) => Math.pow(10, d / 20);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

/** Quick up, slow down. `d` is a time constant, so it is silent after about 7 d. */
export const ad = (t: number, a: number, d: number) => (t < a ? t / a : Math.exp(-(t - a) / d));
/** A swell and a fall inside `dur`, leaning toward `peak` (0..1). */
export const hump = (t: number, dur: number, peak = 0.5) => {
  const k = clamp(t / dur);
  const q = k < peak ? k / peak : (1 - k) / (1 - peak);
  return q * q * (3 - 2 * q);
};
export const fade = (t: number, dur: number, a: number, r: number) => clamp(t / a) * clamp((dur - t) / r);

/** Mix a function of time into a buffer. */
export function add(o: Buf, at: number, dur: number, f: (t: number, i: number) => number) {
  const a = Math.max(0, Math.round(at * SR));
  const n = Math.min(o.length - a, Math.round(dur * SR));
  for (let i = 0; i < n; i++) o[a + i] += f(i / SR, i);
}

// ------------------------------------------------------------ filters
/** State-variable filter that can be moved while it runs. After `run`, `lp`, `bp` and `hp` hold the outputs. */
export class Svf {
  lp = 0;
  bp = 0;
  hp = 0;
  private a = 0;
  private b = 0;
  private g = 0;
  private k = 1;
  private n = 1;
  constructor(f = 1000, q = 0.7) {
    this.set(f, q);
  }
  set(f: number, q = 1 / this.k) {
    this.g = Math.tan((Math.PI * clamp(f, 10, SR * 0.46)) / SR);
    this.k = 1 / q;
    this.n = 1 / (1 + this.g * (this.g + this.k));
    return this;
  }
  run(x: number) {
    const v3 = x - this.b;
    const v1 = (this.a + this.g * v3) * this.n;
    const v2 = this.b + this.g * v1;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    this.bp = v1 * this.k;
    this.lp = v2;
    this.hp = x - this.bp - v2;
    return this;
  }
}
/** One pole, for taking the edge off. */
export class Pole {
  y = 0;
  k: number;
  constructor(f: number) {
    this.k = 1 - Math.exp((-TAU * f) / SR);
  }
  lp(x: number) {
    return (this.y += (x - this.y) * this.k);
  }
  hp(x: number) {
    return x - this.lp(x);
  }
}
export function lowpass(o: Buf, f: number, q = 0.7): Buf {
  const s = new Svf(f, q);
  for (let i = 0; i < o.length; i++) o[i] = s.run(o[i]).lp;
  return o;
}
export function highpass(o: Buf, f: number, q = 0.7): Buf {
  const s = new Svf(f, q);
  for (let i = 0; i < o.length; i++) o[i] = s.run(o[i]).hp;
  return o;
}
/** Warmth and a ceiling at once. */
export function drive(o: Buf, k: number): Buf {
  const n = 1 / Math.tanh(k);
  for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * k) * n;
  return o;
}

// ------------------------------------------------------------ building blocks
/** Fast white noise. */
export function hiss(r: Rng) {
  let s = (r.next() * 4294967296) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2147483648 - 1;
  };
}
/** Filtered noise with the filter sliding from f0 to f1. */
export function gust(
  o: Buf,
  r: Rng,
  at: number,
  dur: number,
  f0: number,
  f1: number,
  q: number,
  env: (t: number) => number,
  kind: 'lp' | 'bp' | 'hp' = 'bp',
) {
  const n = hiss(r),
    s = new Svf(f0, q),
    k = Math.log(f1 / f0);
  add(o, at, dur, (t, i) => {
    if ((i & 31) === 0) s.set(f0 * Math.exp(k * Math.min(1, t / dur)), q);
    return s.run(n())[kind] * env(t);
  });
}
/** A drum skin, a body hitting the ground: a sine that falls. */
export function thump(o: Buf, at: number, f0: number, f1: number, drop: number, d: number, g: number, snap = 0.002) {
  let p = 0;
  add(o, at, d * 7, t => {
    p += (f1 + (f0 - f1) * Math.exp(-t / drop)) / SR;
    return Math.sin(p * TAU) * ad(t, snap, d) * g;
  });
}
/** Damped resonances set ringing by one tap: [frequency, loudness, seconds]. */
export function ring(o: Buf, at: number, list: readonly (readonly [number, number, number])[], g = 1, soft = 0) {
  const a = Math.round(at * SR);
  for (const [f, k, d] of list) {
    if (f >= SR * 0.47 || k === 0) continue;
    const w = (TAU * f) / SR,
      rr = Math.exp(-1 / (d * SR)),
      c = 2 * rr * Math.cos(w),
      e = rr * rr;
    let y1 = 0,
      y0 = Math.sin(w) * k * g;
    const n = Math.min(o.length - a, Math.round(d * 7.5 * SR)),
      m = soft * SR;
    for (let i = 1; i < n; i++) {
      o[a + i] += m && i < m ? y0 * (i / m) : y0;
      const y = c * y0 - e * y1;
      y1 = y0;
      y0 = y;
    }
  }
}
/** Many small things happening at random, `rate` a second. */
export function scatter(r: Rng, at: number, dur: number, rate: number, f: (t: number, k: number) => void) {
  let t = at + r.next() / rate;
  while (t < at + dur) {
    f(t, (t - at) / dur);
    t += Math.max(0.0008, -Math.log(1 - r.next() * 0.999) / rate);
  }
}
/** One dry tick with a pitch: gravel, sparks, joints, insects. */
export function tick(o: Buf, at: number, f: number, d: number, g: number) {
  ring(
    o,
    at,
    [
      [f, 1, d],
      [f * 1.73, 0.4, d * 0.6],
    ],
    g,
  );
}
export function crackle(
  o: Buf,
  r: Rng,
  at: number,
  dur: number,
  rate: number,
  lo: number,
  hi: number,
  g: number,
  env: (k: number) => number = () => 1,
) {
  scatter(r, at, dur, rate, (t, k) =>
    tick(o, t, lo * Math.pow(hi / lo, r.next()), r.range(0.0006, 0.004), g * env(k) * (0.15 + r.next() * r.next())),
  );
}
/** Air under water: each bubble is a short sine that rises as it shrinks. */
export function bubbles(
  o: Buf,
  r: Rng,
  at: number,
  dur: number,
  rate: number,
  lo: number,
  hi: number,
  g: number,
  env: (k: number) => number = () => 1,
) {
  scatter(r, at, dur, rate, (t, k) => {
    const f = lo * Math.pow(hi / lo, r.next()),
      d = clamp(9 / f, 0.006, 0.05) * r.range(0.8, 1.6),
      up = r.range(0.2, 1.4);
    let p = 0;
    const v = g * env(k) * (0.2 + r.next());
    add(o, t, d * 6, q => {
      p += (f * (1 + up * (q / (d * 6)))) / SR;
      return Math.sin(p * TAU) * ad(q, 0.002, d) * v;
    });
  });
}
/** Something passing quickly: air, not metal. */
export function whoosh(
  o: Buf,
  r: Rng,
  at: number,
  dur: number,
  lo: number,
  hi: number,
  g: number,
  peak = 0.45,
  q = 1.1,
) {
  const n = hiss(r),
    s = new Svf(lo, q),
    s2 = new Svf(lo * 2.6, 1.4),
    wob = r.next() * 6;
  add(o, at, dur, (t, i) => {
    const h = hump(t, dur, peak);
    if ((i & 31) === 0) {
      const f = lo * Math.pow(hi / lo, h) * (1 + 0.05 * Math.sin(t * 60 + wob));
      s.set(f, q);
      s2.set(f * 2.7, 1.6);
    }
    const x = n();
    return (s.run(x).bp + s2.run(x).bp * 0.35) * h * h * g;
  });
}
/** Wood giving way: stick and slip, through the resonances of a plank. */
export function creak(
  o: Buf,
  r: Rng,
  at: number,
  dur: number,
  f0: number,
  f1: number,
  g: number,
  body: number[] = [310, 520, 910, 1450],
) {
  const tmp = new Float32Array(Math.min(o.length - Math.round(at * SR), Math.round(dur * SR)));
  if (tmp.length < 8) return;
  let p = 0,
    jit = 1;
  const wander = r.range(4, 9),
    ph = r.next() * 6;
  for (let i = 0; i < tmp.length; i++) {
    const t = i / SR,
      k = t / dur;
    p += (lerp(f0, f1, k) * jit * (1 + 0.35 * Math.sin(t * wander + ph))) / SR;
    if (p >= 1) {
      p -= 1;
      jit = r.range(0.75, 1.3);
      tmp[i] = r.range(0.5, 1) * hump(t, dur, 0.4);
    }
  }
  const S = body.map(f => new Svf(f * r.range(0.94, 1.06), 14));
  const a = Math.round(at * SR);
  for (let i = 0; i < tmp.length; i++) {
    let y = 0;
    for (let j = 0; j < S.length; j++) y += S[j].run(tmp[i]).bp * (1 - j * 0.16);
    o[a + i] += y * g * 5;
  }
}

// ------------------------------------------------------------ throats
/** Formants in Hz for the shapes a mouth makes. */
export const VOWEL: Record<string, [number, number, number, number]> = {
  a: [760, 1180, 2550, 3500],
  e: [480, 1850, 2550, 3500],
  i: [290, 2250, 3000, 3700],
  o: [450, 820, 2500, 3400],
  u: [310, 760, 2300, 3300],
  m: [240, 1050, 2150, 3000],
  r: [420, 1250, 1650, 3100],
};
export interface Throat {
  /** Pitch in Hz over time. */
  f: (t: number) => number;
  /** Mouth shapes, evenly spread over the sound. */
  say: string;
  amp: (t: number) => number;
  /** Air mixed with the voice, 0..1. */
  breath?: number;
  /** Alternate pulses weak and strong, so it growls. */
  rough?: number;
  /** Bigger than one is a longer neck. */
  size?: number;
  /** 0 a soft, rounded voice; 1 a hard, buzzing one. */
  edge?: number;
}
export function throat(o: Buf, r: Rng, at: number, dur: number, p: Throat) {
  const n = hiss(r);
  const { breath = 0.12, rough = 0, size = 1, edge = 0.5 } = p;
  const V = [...p.say].map(c => VOWEL[c] ?? VOWEL.a);
  const S = [new Svf(500, 8), new Svf(1100, 9), new Svf(2500, 10), new Svf(3500, 9)];
  const G = [1, 0.62, 0.3, 0.16];
  let ph = r.next(),
    jit = 1,
    amp = 1,
    odd = false,
    last = 0;
  const lift = new Pole(lerp(700, 3800, edge));
  add(o, at, dur, (t, i) => {
    if ((i & 63) === 0) {
      const k = clamp(t / dur) * (V.length - 1),
        a = Math.min(V.length - 1, Math.floor(k)),
        b = Math.min(V.length - 1, a + 1);
      let q = k - a;
      q = q * q * (3 - 2 * q);
      for (let j = 0; j < 4; j++) S[j].set(lerp(V[a][j], V[b][j], q) / size, j ? 9 : 7);
    }
    ph += (p.f(t) * jit) / SR;
    if (ph >= 1) {
      ph -= 1;
      odd = !odd;
      jit = 1 + (r.next() - 0.5) * (0.012 + rough * 0.16);
      amp = 1 - (odd ? rough * 0.75 : 0) - r.next() * rough * 0.25;
    }
    // the folds open slowly and shut suddenly; the ear gets the slope of that
    const g = ph < 0.62 ? 0.5 - 0.5 * Math.cos((Math.PI * ph) / 0.42) : 0;
    const d = (ph < 0.62 ? g : 0) * amp;
    const x = lift.lp((d - last) * 9 + n() * breath * (0.35 + d) * 0.9);
    last = d;
    let y = 0;
    for (let j = 0; j < 4; j++) y += S[j].run(x).bp * G[j];
    return y * p.amp(t);
  });
}

// ------------------------------------------------------------ instruments
/** A plucked wire, by Karplus and Strong, with a second wire very slightly out of tune beside it. */
export function pluck(o: Buf, r: Rng, at: number, f: number, bright: number, sustain: number, g: number, pos = 0.17) {
  const a = Math.round(at * SR);
  for (const [det, k] of [
    [1, 0.62],
    [1.0021, 0.5],
  ] as const) {
    const period = SR / (f * det);
    // how much of its top the string loses each time round; short strings lose less, or they would only click
    const damp = lerp(0.42, 0.06, bright) * Math.min(1, Math.pow(260 / f, 0.9));
    const N = Math.floor(period - damp - 0.2);
    const fr = period - damp - N;
    const c = (1 - fr) / (1 + fr);
    const line = new Float32Array(N);
    const n = hiss(r);
    // the pick: noise with its top taken off, and a notch where it touched
    const pl = new Pole(lerp(900, 9000, bright));
    const m = new Float32Array(N);
    for (let i = 0; i < N; i++) m[i] = pl.lp(n());
    const cut = Math.max(1, Math.round(N * pos));
    let mean = 0;
    for (let i = 0; i < N; i++) {
      line[i] = m[i] - m[(i - cut + N) % N];
      mean += line[i];
    }
    mean /= N;
    let top = 1e-6;
    for (let i = 0; i < N; i++) top = Math.max(top, Math.abs((line[i] -= mean)));
    for (let i = 0; i < N; i++) line[i] /= top;
    const loss = Math.pow(0.001, 1 / (f * sustain));
    let j = 0,
      prev = 0,
      ax = 0,
      ay = 0;
    const L = o.length - a;
    for (let i = 0; i < L; i++) {
      const x = line[j];
      const y = (x * (1 - damp) + prev * damp) * loss;
      prev = x;
      const z = c * y + ax - c * ay;
      ax = y;
      ay = z;
      line[j] = z;
      if (++j === N) j = 0;
      o[a + i] += x * k * g;
    }
  }
}
/** Partials of a church bell against its strike note: [ratio, loudness, how long against the hum]. */
export const BELL = [
  [0.5, 0.62, 1],
  [1, 0.75, 0.62],
  [1.19, 0.72, 0.5],
  [1.5, 0.28, 0.34],
  [2, 0.95, 0.3],
  [2.51, 0.32, 0.18],
  [2.66, 0.3, 0.16],
  [3.01, 0.44, 0.14],
  [4.17, 0.32, 0.09],
  [5.43, 0.2, 0.06],
  [6.8, 0.13, 0.045],
  [8.2, 0.08, 0.03],
] as const;
export function bell(o: Buf, r: Rng, at: number, f: number, dur: number, g: number, hard = 0.6, warp = 0) {
  const L: [number, number, number][] = [];
  for (const [q, k, d] of BELL) {
    const h = q > 2.2 ? lerp(0.35, 1.25, hard) : 1;
    const w = 1 + (warp ? r.range(-warp, warp) : 0);
    // no bell is round, so every partial is really two
    L.push(
      [f * q * w, k * h * 0.6, (d * dur) / 4.4],
      [f * q * w * (1 + r.range(0.0006, 0.0028)), k * h * 0.45, (d * dur) / 4.6],
    );
  }
  ring(o, at, L, g * 0.34, 0.0012);
  gust(o, r, at, 0.03, 3800, 1700, 1.2, t => ad(t, 0.0008, 0.006) * g * hard * 0.3);
}
/** A saw without the sting: polynomial corners. */
export function saw(ph: number, dt: number) {
  let v = 2 * ph - 1;
  if (ph < dt) {
    const x = ph / dt;
    v -= x + x - x * x - 1;
  } else if (ph > 1 - dt) {
    const x = (ph - 1) / dt;
    v -= x * x + x + x + 1;
  }
  return v;
}
/** Several bowed strings through one wooden body. */
export function bow(
  o: Buf,
  r: Rng,
  at: number,
  dur: number,
  f: number,
  g: number,
  p: { n?: number; vib?: number; dark?: number; buzz?: number; body?: number; apart?: number },
) {
  const { n = 2, vib = 0.004, dark = 0.4, buzz = 0, body = 1, apart = 1 } = p;
  // no two players agree for long: each wanders a little, or the ear hears one machine turning
  const V = Array.from({ length: n }, (_, i) => ({
    p: r.next(),
    d: 1 + (n > 1 ? (i / (n - 1) - 0.5) * 0.0052 : 0) * apart + r.range(-0.0008, 0.0008) * apart,
    v: r.range(4.6, 5.8),
    w: r.next() * 6,
    g: i === 0 ? 1 : 0.42 * Math.min(1, apart * 1.1),
    x: 0,
    u: r.range(0.16, 0.4),
  }));
  const S = [
    [230, 3.5, 0.9],
    [420, 4, 0.8],
    [710, 4, 0.55],
    [1250, 3, 0.45],
    [2400, 2.4, 0.34],
  ].map(([q, k, a]) => ({ s: new Svf(q * body, k), a }));
  const top = new Svf(lerp(5200, 1500, dark), 0.6),
    rs = hiss(r),
    rosin = new Svf(2600, 1.2),
    low = new Pole(90);
  add(o, at, dur, (t, i) => {
    let x = 0;
    const on = clamp((t - 0.35) / 0.7);
    if ((i & 255) === 0)
      for (const v of V) v.x += (Math.sin(TAU * v.u * t + v.w) * 0.0016 + r.range(-0.0012, 0.0012) - v.x) * 0.12;
    for (const v of V) {
      const q = f * v.d * (1 + v.x + vib * on * Math.sin(TAU * v.v * t + v.w));
      const dt = q / SR;
      v.p += dt;
      if (v.p >= 1) v.p -= 1;
      x += saw(v.p, dt) * v.g;
    }
    x /= Math.sqrt(n);
    // the trompette: a loose bridge that rattles at every turn of the wheel
    if (buzz) x += Math.max(0, saw(V[0].p, 0.002)) ** 6 * rs() * buzz * 3;
    x += rosin.run(rs()).bp * 0.05;
    let y = x * 0.22;
    for (const { s, a } of S) y += s.run(x).bp * a;
    return top.run(low.hp(y)).lp * g;
  });
}
/** People singing one note together. */
export function choir(
  o: Clip,
  r: Rng,
  at: number,
  dur: number,
  f: number,
  say: string,
  g: number,
  n = 6,
  breath = 0.1,
  amp: (t: number) => number = () => 1,
) {
  for (let i = 0; i < n; i++) {
    const pan = n > 1 ? i / (n - 1) : 0.5,
      det = 1 + r.range(-0.0055, 0.0055),
      rate = r.range(4.4, 5.9),
      w = r.next() * 6,
      slow = r.range(0.3, 0.7),
      dep = r.range(0.003, 0.007);
    const one = new Float32Array(Math.min(o[0].length - Math.round(at * SR), Math.round(dur * SR)));
    throat(one, r, 0, dur, {
      f: t => f * det * (1 + dep * Math.sin(TAU * rate * t + w) + 0.0035 * Math.sin(slow * t * TAU + w)),
      say,
      amp,
      breath,
      edge: 0.35,
      size: r.range(0.94, 1.08),
    });
    const a = Math.round(at * SR),
      L = Math.cos((pan * Math.PI) / 2) * g,
      R = Math.sin((pan * Math.PI) / 2) * g;
    for (let j = 0; j < one.length; j++) {
      o[0][a + j] += one[j] * L;
      if (o[1]) o[1][a + j] += one[j] * R;
    }
  }
}

// ------------------------------------------------------------ finishing
/**
 * Fold the lead-in of a sustained sound over its tail, so that it can go round for ever between `lead` and its end.
 * The end is moved by up to one long wave so that crests meet crests; otherwise every note would dip at the join.
 */
export function loop(c: Clip, lead: number, over: number): Clip {
  const a = Math.round(lead * SR),
    x = Math.round(over * SR),
    end = c[0].length,
    m = c[0],
    N = Math.min(x, 6000);
  let best = -2,
    cut = 0;
  for (let s = 0; s < SR / 34; s++) {
    let p = 0,
      q = 0,
      w = 0;
    for (let i = (x - N) >> 1; i < (x + N) >> 1; i += 3) {
      const u = m[end - s - x + i],
        v = m[a - x + i];
      p += u * v;
      q += u * u;
      w += v * v;
    }
    const k = p / Math.sqrt(q * w + 1e-12);
    if (k > best) [best, cut] = [k, s];
  }
  const like = Math.max(0, best),
    n = end - cut;
  return c.map(o => {
    const y = o.slice(0, n);
    for (let i = 0; i < x; i++) {
      const k = i / x,
        w = Math.sin((k * Math.PI) / 2),
        v = Math.cos((k * Math.PI) / 2),
        g = 1 / Math.sqrt(1 + 2 * like * v * w);
      y[n - x + i] = (y[n - x + i] * v + y[a - x + i] * w) * g;
    }
    return y;
  });
}
/** Loudness roughly as an ear reports it: the loudest 60 ms after rolling off the bass and lifting the top. */
export function loudness(c: Clip): number {
  const W = Math.round(0.06 * SR);
  let best = 0;
  for (const o of c) {
    const hp = new Pole(110),
      sh = new Pole(1600);
    let acc = 0;
    const q = new Float32Array(W);
    for (let i = 0; i < o.length; i++) {
      const x = hp.hp(o[i]),
        y = x + 0.6 * (x - sh.lp(x));
      const j = i % W;
      acc += y * y - q[j];
      q[j] = y * y;
      if (acc > best) best = acc;
    }
  }
  return Math.sqrt(best / W);
}
/** Set how loud something is, keep it under the ceiling, and leave no clicks at the ends. */
export function finish(c: Clip, level: number, tail = 0.012): Clip {
  for (const o of c) {
    let dc = 0;
    for (let i = 0; i < o.length; i++) dc += o[i];
    dc /= o.length;
    if (Math.abs(dc) > 1e-4) highpass(o, 18);
  }
  const l = loudness(c);
  const g = l > 1e-7 ? db(level) / l : 1;
  for (const o of c) {
    const n = Math.min(o.length >> 1, Math.round(tail * SR));
    for (let i = 0; i < o.length; i++) {
      let x = o[i] * g;
      const a = Math.abs(x);
      if (a > 0.7) x = Math.sign(x) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
      o[i] = x;
    }
    for (let i = 0; i < n; i++) o[o.length - 1 - i] *= i / n;
    for (let i = 0; i < 24 && i < o.length; i++) o[i] *= i / 24;
  }
  return c;
}
/** Cut the silence off the end. */
export function trim(c: Clip, floor = 0.0004): Clip {
  let n = 0;
  for (const o of c) for (let i = o.length - 1; i > n; i--) if (Math.abs(o[i]) > floor) n = i;
  n = Math.min(c[0].length, n + 200);
  return n < c[0].length ? c.map(o => o.slice(0, n)) : c;
}
/** Two copies that differ by a hair, for width. */
export function widen(o: Buf, ms = 11, k = 0.6): Clip {
  const d = Math.round((ms / 1000) * SR),
    R = new Float32Array(o.length),
    L = new Float32Array(o.length);
  const p = new Pole(5200);
  for (let i = 0; i < o.length; i++) {
    const e = p.lp(i >= d ? o[i - d] : 0) * k;
    L[i] = o[i] + e;
    R[i] = o[i] * 0.86 - e;
  }
  return [L, R];
}
