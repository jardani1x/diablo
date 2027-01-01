import { describe, expect, it } from 'vitest';
import { next, Repeat } from '../src/ui/padnav';

describe('a pad on the title', () => {
  it('steps at once, waits, and then runs while it is held', () => {
    const r = new Repeat(0.4, 0.15),
      dt = 0.05;
    const l: number[] = [];
    for (let i = 0; i < 20; i++) if (r.step(1, 0, dt)) l.push(i);
    expect(l[0]).toBe(0);
    expect(l[1]).toBeGreaterThanOrEqual(8);
    expect(l[2] - l[1]).toBeLessThan(5);
    // let go, and the next press counts at once
    expect(r.step(0, 0, dt)).toBeNull();
    expect(r.step(0, 1, dt)).toEqual([0, 1]);
    // and so does another direction without letting go
    expect(r.step(-1, 0, dt)).toEqual([-1, 0]);
  });

  it('goes to what lies that way, straight ahead before aside', () => {
    //  [ 0      ]
    //  [1] [2] [3]
    const q = [
      { x: 0, y: 0, w: 300, h: 40 },
      { x: 0, y: 60, w: 90, h: 40 },
      { x: 105, y: 60, w: 90, h: 40 },
      { x: 210, y: 60, w: 90, h: 40 },
    ];
    const go = (i: number, dx: number, dy: number) => {
      const rest = q.map((_, j) => j).filter(j => j !== i),
        n = next(
          q[i],
          rest.map(j => q[j]),
          dx,
          dy,
        );
      return n < 0 ? -1 : rest[n];
    };
    expect(go(1, 1, 0)).toBe(2);
    expect(go(2, 1, 0)).toBe(3);
    expect(go(3, 1, 0)).toBe(-1);
    expect(go(3, -1, 0)).toBe(2);
    expect([go(1, 0, -1), go(2, 0, -1), go(3, 0, -1)]).toEqual([0, 0, 0]);
    expect(go(0, 0, 1)).toBe(2);
    expect(go(0, 0, -1)).toBe(-1);
  });
});
