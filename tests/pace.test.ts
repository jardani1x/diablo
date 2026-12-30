import { describe, expect, it } from 'vitest';
import { Pace, type Step } from '../src/render/pace';
import { standBack } from '../src/render/view';

const SIZE = { high: 1, medium: 0.9, low: 0.7 };
const dots = (s: Step) => (SIZE[s.tier] * s.k) ** 2;
/** A made-up machine: `work` ms a picture whatever it looks like, `paint` ms more at full size, shown in step with a screen. */
interface Machine {
  work: number;
  paint: number;
  every?: number;
  hitch?: (t: number) => number;
}
const play = (p: Pace, m: Machine, seconds: number, from = 0) => {
  const every = m.every ?? 1000 / 60,
    seen: { t: number; at: number; ms: number }[] = [];
  let t = from * 1000;
  while (t < (from + seconds) * 1000) {
    const need = m.work + m.paint * dots(p.step) + (m.hitch?.(t / 1000) ?? 0),
      ms = Math.min(100, Math.max(1, Math.ceil(need / every - 1e-6)) * every);
    t += ms;
    p.feed(ms);
    seen.push({ t: t / 1000, at: p.at, ms });
  }
  return seen;
};
const share = (l: { at: number; ms: number }[], at: number) =>
  l.reduce((a, q) => a + (q.at === at ? q.ms : 0), 0) / l.reduce((a, q) => a + q.ms, 0);

describe('how fine a picture', () => {
  it('leaves a machine that keeps up alone', () => {
    const p = new Pace(true),
      at = p.at;
    expect(play(p, { work: 5, paint: 8 }, 300).every(q => q.at === at)).toBe(true);
  });

  it('does not take the stutter of arriving for a slow phone', () => {
    const p = new Pace(true),
      at = p.at;
    play(p, { work: 5, paint: 8, hitch: t => (t < 4 ? 40 : 0) }, 60);
    expect(p.at).toBe(at);
    p.settle();
    play(p, { work: 5, paint: 8, hitch: t => (t < 63.5 ? 60 : 0) }, 60, 60);
    expect(p.at).toBe(at);
  });

  it('comes back up after a slow spell', () => {
    const p = new Pace(true),
      at = p.at;
    play(p, { work: 5, paint: 8, hitch: t => (t > 10 && t < 25 ? 30 : 0) }, 40);
    play(p, { work: 5, paint: 8 }, 120, 40);
    expect(p.at).toBe(at);
  });

  it('and soon, if it only stumbled at the start', () => {
    const p = new Pace(true),
      at = p.at,
      l = play(p, { work: 5, paint: 8, hitch: t => (t < 9 ? 30 : 0) }, 60);
    expect(l.some(q => q.at !== at)).toBe(true);
    expect(l.find(q => q.t > 12 && q.at === at)?.t ?? 99).toBeLessThan(30);
  });

  it('is not made coarser for nothing where thirty a second is all there is', () => {
    const p = new Pace(true),
      at = p.at,
      l = play(p, { work: 5, paint: 8, every: 1000 / 30 }, 600);
    expect(share(l, at)).toBeGreaterThan(0.9);
    expect(p.at).toBe(at);
  });

  it('nor where it is the thinking that takes the time', () => {
    const p = new Pace(true),
      at = p.at;
    expect(share(play(p, { work: 24, paint: 4 }, 600), at)).toBeGreaterThan(0.9);
  });

  it('finds what a weak machine can do, and stays there', () => {
    for (const small of [true, false]) {
      const p = new Pace(small);
      play(p, { work: 6, paint: 24 }, 60);
      const l = play(p, { work: 6, paint: 24 }, 600, 60),
        quick = l.filter(q => q.ms < 17).length / l.length;
      expect(quick, `small ${small}`).toBeGreaterThan(0.95);
      expect(l.filter((q, i) => i && q.at !== l[i - 1].at).length, `small ${small}`).toBeLessThan(10);
    }
  });

  it('never gives a phone less than one dot to a point of the page', () => {
    const p = new Pace(true);
    let least = 1;
    for (const q of play(p, { work: 2, paint: 300 }, 300)) {
      void q;
      least = Math.min(least, Math.sqrt(dots(p.step)));
    }
    // the canvas has two dots to a point
    expect(least * 2).toBeGreaterThan(0.95);
  });
});

describe('how far off the camera stands', () => {
  it('shows an upright phone half as much again each way, and leaves wide screens alone', () => {
    expect(standBack(440 / 894)).toBeCloseTo(1.5, 1);
    expect(standBack(390 / 844)).toBeGreaterThan(1.5);
    for (const a of [894 / 440, 16 / 9, 4 / 3, 1, 0.75]) expect(standBack(a)).toBe(1);
  });
  it('has no jump, and an end', () => {
    for (let a = 0.3; a < 1.2; a += 0.01) expect(Math.abs(standBack(a) - standBack(a + 0.01))).toBeLessThan(0.05);
    expect(standBack(0.2)).toBeLessThanOrEqual(1.6);
    expect(standBack(0)).toBeLessThanOrEqual(1.6);
  });
});
