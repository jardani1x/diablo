import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/data/quests';
import { Prints, road } from '../src/ui/signs';

describe('the way to an errand', () => {
  it('goes along the road, and back along it', () => {
    expect(road('lanthorn', 'barrowhole')).toEqual(['moor', 'barrowhole']);
    expect(road('barrowhole', 'ossuary1')).toEqual(['moor', 'churchyard', 'ossuary1']);
    expect(road('churchyard', 'lanthorn')).toEqual(['moor', 'lanthorn']);
    expect(road('moor', 'moor')).toEqual([]);
  });
  it('is there for everything anybody asks for, from anywhere on the road', () => {
    for (const q of QUESTS) expect(road('lanthorn', q.zone).at(-1), q.id).toBe(q.zone);
  });
  it('never gives away a place nobody has told of', () => {
    expect(road('lanthorn', 'lowerfield')).toEqual([]);
    expect(road('lanthorn', 'nowhere')).toEqual([]);
  });
});
describe('footprints', () => {
  it('are kept apart, and not doubled on the way back', () => {
    const p = new Prints(),
      l = {};
    for (let x = 0; x <= 20; x += 0.1) p.step(l, x, 0);
    const n = p.of(l).length;
    expect(n).toBeGreaterThan(8);
    expect(n).toBeLessThan(12);
    for (let x = 20; x >= 0; x -= 0.1) p.step(l, x, 0);
    expect(p.of(l).length).toBe(n);
    expect(p.of({})).toEqual([]);
  });
});
