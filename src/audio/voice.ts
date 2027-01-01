import { Rng } from '../core/rng';
import { Buf, buf, Clip, finish, hiss, Pole, Svf, trim, VOWEL, SR } from './dsp';

/** Who is talking. Nobody's words can be made out; you know them by the noise. */
export interface Person {
  /** Speaking pitch (Hz), length of neck, roughness, breath, hardness, syllables a second, how far the pitch travels. */
  f: number;
  size: number;
  rough: number;
  breath: number;
  edge: number;
  rate: number;
  tune: number;
}
const P = (
  f: number,
  size: number,
  rough: number,
  breath: number,
  edge: number,
  rate: number,
  tune: number,
): Person => ({ f, size, rough, breath, edge, rate, tune });
export const PEOPLE: Record<string, Person> = {
  ysolde: P(182, 0.92, 0.03, 0.3, 0.35, 4.4, 0.16),
  dunstan: P(96, 1.14, 0.22, 0.2, 0.75, 3.5, 0.26),
  agnes: P(208, 0.88, 0.02, 0.6, 0.2, 4.2, 0.12),
  thimblerig: P(148, 0.94, 0.08, 0.2, 0.85, 6.6, 0.34),
  maud: P(164, 0.97, 0.14, 0.2, 0.7, 4.9, 0.14),
  pell: P(176, 0.97, 0.05, 0.3, 0.5, 5.6, 0.3),
  mothermarrow: P(118, 1.2, 0.5, 0.8, 0.6, 3.2, 0.2),
  cantorhollin: P(104, 1.12, 0.12, 0.35, 0.6, 3, 0.4),
  siraurel: P(88, 1.18, 0.35, 0.3, 0.9, 3.4, 0.16),
  sexton: P(70, 1.34, 0.55, 0.45, 0.7, 3, 0.12),
  buriedsun: P(48, 1.5, 0.8, 0.8, 0.8, 2.2, 0.1),
  man: P(128, 1.03, 0.14, 0.3, 0.6, 4.8, 0.2),
  woman: P(198, 0.89, 0.06, 0.3, 0.55, 4.9, 0.2),
};
/** Mouth shapes and stops from spelling: rough, but it gives every sentence its own gait. */
function syllables(text: string, max: number) {
  const out: { v: string; c: string; last: boolean }[] = [];
  for (const w of text.toLowerCase().match(/[a-z']+/g) ?? []) {
    const m = [...w.matchAll(/([^aeiouy]*)([aeiouy]+)/g)];
    if (m.length > 1 && w.endsWith('e')) m.pop();
    m.forEach((q, i) => out.push({ c: q[1].slice(-1), v: q[2][0] === 'y' ? 'i' : q[2][0], last: i === m.length - 1 }));
    if (out.length >= max) break;
  }
  return out.slice(0, max);
}
export function speak(who: string, text: string): Clip {
  const p = PEOPLE[who] ?? PEOPLE.man,
    r = new Rng([...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7));
  const S = syllables(text, Math.round(p.rate * 2.3));
  if (!S.length) return [buf(0.05)];
  const ask = text.trim().endsWith('?'),
    loud = /[A-Z]{3}|!/.test(text) ? 1.2 : 1;
  let t = 0.03;
  const T = S.map(s => {
    const d = ((s.last ? 1.18 : 0.88) / p.rate) * r.range(0.85, 1.2);
    const q = { ...s, at: t, d, hi: r.chance(0.35) ? 1 : 0 };
    t += d + (s.last && r.chance(0.14) ? 0.09 : 0);
    return q;
  });
  const o: Buf = buf(t + 0.3),
    n = hiss(r),
    F = [new Svf(500, 7), new Svf(1200, 9), new Svf(2500, 9)],
    lift = new Pole(700 + 3000 * p.edge),
    nz = new Svf(3800, 1);
  let ph = 0,
    last = 0,
    j = 1,
    k = 0,
    odd = false,
    pitch = p.f,
    env = 0,
    air = 0;
  const cur = [500, 1200, 2500];
  for (let i = 0; i < o.length; i++) {
    const s = i / SR;
    while (k < T.length - 1 && s >= T[k + 1].at) k++;
    const y = T[k],
      q = (s - y.at) / y.d;
    if ((i & 31) === 0) {
      const V = VOWEL[y.v] ?? VOWEL.a;
      for (let a = 0; a < 3; a++) F[a].set((cur[a] += (V[a] - cur[a]) * 0.035) / p.size, a ? 8 : 6);
      const down = 1 - 0.2 * (s / t),
        end = k === T.length - 1 ? (ask ? 1 + 0.45 * q : 1 - 0.12 * q) : 1;
      pitch +=
        (p.f * loud * down * end * (1 + p.tune * (y.hi ? Math.sin(Math.min(1, Math.max(0, q)) * Math.PI) : -0.15)) -
          pitch) *
        0.03;
    }
    // consonants shut the mouth: stops completely, hums only a little
    const stop = 'ptkbdgcqx'.includes(y.c) && y.c,
      fric = 'sfhvzj'.includes(y.c) && y.c;
    const shut = stop ? 0.22 : fric ? 0.16 : 0.06;
    const open =
      q >= 1 || q < 0
        ? 0
        : q < shut
          ? stop
            ? 0
            : 0.25
          : Math.min(1, (q - shut) / 0.12) * Math.min(1, (1 - q) / 0.2 + 0.25);
    env += (open - env) * 0.004;
    air += ((fric && q < shut ? 0.5 : stop && q > shut - 0.05 && q < shut + 0.03 ? 0.7 : 0) - air) * 0.01;
    ph += (pitch * j) / SR;
    if (ph >= 1) {
      ph -= 1;
      odd = !odd;
      j = 1 + (r.next() - 0.5) * (0.014 + p.rough * 0.12);
    }
    const g = ph < 0.62 ? (0.5 - 0.5 * Math.cos((Math.PI * ph) / 0.42)) * (odd ? 1 - p.rough * 0.6 : 1) : 0;
    const x = lift.lp((g - last) * 9 + n() * p.breath * (0.2 + g) * 0.6);
    last = g;
    o[i] = (F[0].run(x).bp + F[1].run(x).bp * 0.55 + F[2].run(x).bp * 0.22) * env + nz.run(n()).bp * air * 0.05;
  }
  return finish(trim([o]), -24);
}
