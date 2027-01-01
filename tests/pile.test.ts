import { describe, expect, it } from 'vitest';
import { Fig, lean, pile } from '../src/ui/pile';

const fig = (x: number, y: number, t: number, o: Partial<Fig> = {}): Fig => ({ x, y, w: 24, h: 18, t, up: 0, ...o });
const clash = (l: Fig[]) =>
  l.flatMap((a, i) =>
    l
      .slice(i + 1)
      .filter(b => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - a.up - b.y + b.up) < (a.h + b.h) / 2),
  ).length;

describe('figures over a fight', () => {
  it('leaves alone what is not in the way', () => {
    const l = [fig(0, 0, 0), fig(40, 0, 0.1), fig(0, -40, 0.3)];
    pile(l, 1);
    expect(l.map(f => f.up)).toEqual([0, 0, 0]);
  });
  it('keeps the newest where the blow fell, and moves the older ones above it in order', () => {
    const l = [fig(0, 0, 0.4), fig(3, 0, 0.2), fig(-4, 0, 0)];
    pile(l, 1);
    expect(l[2].up).toBe(0);
    expect(l[1].up).toBeGreaterThan(18);
    expect(l[0].up).toBeGreaterThan(l[1].up + 18);
    expect(clash(l)).toBe(0);
  });
  it('sorts out nine of them in the space of a hand', () => {
    for (const still of [false, true]) {
      const l = Array.from({ length: 9 }, (_, i) =>
        fig((i * 47) % 80, (i * 31) % 40, i * 0.05, { w: 16 + (i % 3) * 14 }),
      );
      expect(clash(l)).toBeGreaterThan(4);
      pile(l, 1, still);
      expect(clash(l)).toBe(0);
    }
  });
  it('does not jump, and does not come down again', () => {
    const l = [fig(0, 0, 0.4), fig(0, 0, 0)];
    pile(l, 1 / 60);
    expect(l[0].up).toBeCloseTo(15, 5);
    l[1].x = 500;
    pile(l, 1 / 60);
    expect(l[0].up).toBeCloseTo(15, 5);
  });
  it('moves nothing that is being read when the picture is to be calm', () => {
    const l = [fig(0, 0, 0.4), fig(0, 0, 0)];
    pile(l, 1 / 60, true);
    expect(l[0].up).toBe(0);
    expect(l[1].up).toBeGreaterThan(18);
  });
  it('leans to where there is room', () => {
    expect(lean(0, 20, [], 0.2)).toBe(0);
    expect(lean(0, 20, [{ x: 0, w: 20 }], 0.9)).toBeGreaterThan(0);
    expect(lean(0, 20, [{ x: 0, w: 20 }], 0.1)).toBeLessThan(0);
    expect(
      lean(
        0,
        20,
        [
          { x: 0, w: 20 },
          { x: 26, w: 20 },
        ],
        0.9,
      ),
    ).toBeLessThan(0);
  });
});
