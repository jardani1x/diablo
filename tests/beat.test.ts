import { describe, expect, it } from 'vitest';
import { Beat, tempo, type Going } from '../src/render/beat';
import { Pace } from '../src/render/pace';

/** Pictures a second on a screen that can show `hz`, if `wanted` are wanted. `round`: some browsers tell the time in whole milliseconds. */
const rate = (hz: number, wanted: number, round = false, seconds = 10) => {
  const b = new Beat(),
    at: number[] = [];
  for (let i = 0; i < hz * seconds; i++) {
    const t = 1000 + (i * 1000) / hz;
    if (b.due(round ? Math.round(t) : t, wanted)) at.push(t);
  }
  const gaps = at.slice(3).map((t, i) => t - at[i + 2]);
  return { n: at.length / seconds, uneven: Math.max(...gaps) - Math.min(...gaps) };
};
const PLAY: Going = { saving: true, portable: true, telling: false, still: false, covered: false };

describe('how often the world is drawn', () => {
  it('is thirty times a second when saving, evenly, whatever the screen', () => {
    for (const hz of [60, 90, 120])
      for (const round of [false, true]) {
        const r = rate(hz, 30, round);
        expect(r.n, `${hz} Hz`).toBeGreaterThan(29.5);
        expect(r.n, `${hz} Hz`).toBeLessThan(30.5);
        expect(r.uneven, `${hz} Hz`).toBeLessThan(0.01);
      }
  });
  it('is as often as a slow screen allows', () => {
    expect(rate(30, 30, true).n).toBeCloseTo(30, 0);
    expect(rate(30, 60, true).n).toBeCloseTo(30, 0);
    expect(rate(20, 30).n).toBeCloseTo(20, 0);
  });
  it('is sixty at most on a phone whose screen could do twice that', () => {
    expect(rate(120, 60).n).toBeCloseTo(60, 0);
    expect(rate(60, 60, true).n).toBeCloseTo(60, 0);
  });
  it('is as often as the screen likes where nothing is said', () => {
    expect(rate(144, 0).n).toBeCloseTo(144, 0);
  });
  it('is thirty again soon after a slow spell', () => {
    const b = new Beat();
    let t = 0,
      n = 0;
    for (let i = 0; i < 40; i++) b.due((t += 70), 30);
    for (let i = 0; i < 120; i++) if (b.due((t += 1000 / 60), 30)) n++;
    expect(n).toBeGreaterThan(57);
    expect(n).toBeLessThan(63);
  });
  it('is next to never while the world waits behind a page', () => {
    expect(tempo({ ...PLAY, still: true }).scene).toBeGreaterThanOrEqual(200);
    expect(tempo({ ...PLAY, saving: false, still: true }).scene).toBeGreaterThanOrEqual(100);
    expect(tempo(PLAY).scene).toBe(0);
  });
  it('tells nobody that a machine is slow because it is being held back', () => {
    // what is drawn less often on purpose is not to be learnt from
    for (const q of [{ still: true }, { covered: true }]) expect(tempo({ ...PLAY, ...q }).goal).toBe(0);
    expect(tempo({ ...PLAY, saving: false, telling: true }).goal).toBe(0);
    expect(tempo({ ...PLAY, telling: true }).goal).toBe(30);
    expect(tempo({ ...PLAY, saving: false, portable: false, telling: true }).goal).toBe(60);
  });
});

describe('how fine a picture, at thirty a second', () => {
  const run = (ms: number, seconds: number) => {
    const p = new Pace(true);
    p.aim(30, 3, 6);
    const top = p.at;
    for (let t = 0; t < seconds * 1000; t += ms) p.feed(ms);
    return { p, top };
  };
  it('does not take thirty for slow', () => {
    const { p, top } = run(1000 / 30, 300);
    expect(p.at).toBe(top);
  });
  it('still gives way where even that is too much, but only so far', () => {
    const p = new Pace(true);
    p.aim(30, 3, 6);
    let low = 0;
    for (let t = 0; t < 60000; t += 50) {
      p.feed(65 - p.at * 3);
      low = Math.max(low, p.at);
    }
    expect(low).toBeGreaterThan(3);
    expect(low).toBeLessThanOrEqual(6);
  });
  it('never climbs to the finest picture because there is room for it, on a tablet either', () => {
    const p = new Pace(false);
    expect(p.step.tier).toBe('high');
    expect(p.aim(30, 3, 6)).toBe(true);
    for (let t = 0; t < 300000; t += 1000 / 30) {
      p.feed(1000 / 30);
      expect(p.step.tier).toBe('medium');
    }
    // asked again for the same, it is left as it is; asked for the smoothest, it is as it was
    expect(p.aim(30, 3, 6)).toBe(false);
    expect(p.aim(60, 0, 9)).toBe(true);
    expect(p.step.tier).toBe('high');
  });
});
