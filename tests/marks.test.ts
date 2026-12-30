import { describe, expect, it } from 'vitest';
import { FxKit, PAL } from '../src/render/fxkit';
import { alarmOf, Vfx } from '../src/render/vfx';

/** The part of the picture that answers to events, with nothing behind it to draw on. */
function picture() {
  const drawn: { keep: boolean }[] = [];
  const batch: any = {
    keep: false,
    put: (...a: number[]) => drawn.push({ keep: batch.keep || a[11] >= 8 }),
    beam: () => drawn.push({ keep: batch.keep }),
  };
  const holes: number[] = [];
  const ink: any = {
    add: (...a: number[]) => {
      if (a[4] === 66) holes.push(a[15]);
    },
  };
  const k = new FxKit(batch, ink, () => 0);
  const units = new Map(
    [5, 6].map(id => [id, { id, x: id, y: 0, r: 0.4, scale: 1, maxHp: 100, tags: [], data: {}, def: 'cinderdead' }]),
  );
  const v = new Vfx(k, {
    unit: (id: number) => units.get(id),
    me: units.get(6),
    shake: () => {},
    screen: () => {},
    hand: () => false,
  } as any);
  const rings: { x: number; inner: number }[] = [];
  k.alarm.circle = (x, _y, _r, _k, _c, _a, inner = 0) => void rings.push({ x, inner });
  const lf: any = { add: () => {} };
  /** What is on the ground in the next picture. */
  const next = () => {
    rings.length = drawn.length = holes.length = 0;
    k.step(1 / 60, lf, 0, 0);
    return rings.map(r => r.x);
  };
  return { v, k, next, rings, drawn, holes };
}
const warn = (x: number, by?: number, o = {}) => ({ t: 'warn', x, y: 0, r: 4, dur: 1, by, ...o });

describe('marked ground in the picture', () => {
  it('stays until its time is up', () => {
    const p = picture();
    p.v.event(warn(1));
    for (let i = 0; i < 58; i++) expect(p.next()).toEqual([1]);
    for (let i = 0; i < 4; i++) p.next();
    expect(p.next()).toEqual([]);
  });
  it('goes when the one who marked it is stopped or dies, and only his', () => {
    for (const end of [
      { t: 'broken', u: 5, id: 'slam', big: true },
      { t: 'die', u: 5, x: 5, y: 0, e: 'phys', over: 0 },
    ]) {
      const p = picture();
      p.v.event(warn(1, 5));
      p.v.event(warn(2, 6));
      p.v.event(warn(3));
      expect(p.next()).toEqual([1, 2, 3]);
      p.v.event(end);
      expect(p.next()).toEqual([2, 3]);
      // and he may try again
      p.v.event(warn(4, 5));
      expect(p.next()).toEqual([2, 3, 4]);
      p.v.event({ t: 'bossDead' });
      expect(p.next()).toEqual([]);
    }
  });
  it('leaves out the middle when the middle is spared', () => {
    const p = picture();
    p.v.event(warn(1, 5, { r: 8, inner: 2 }));
    p.next();
    expect(p.rings).toEqual([{ x: 1, inner: 2 }]);
    expect(p.holes).toEqual([0.25]);
  });
});

describe('the colour of a warning', () => {
  it('is bright for everything that can hurt, and for what nobody has thought of yet', () => {
    for (const e of [undefined, ...Object.keys(PAL), 'treacle']) {
      const [r, g, b] = alarmOf(e);
      expect(0.21 * r + 0.72 * g + 0.07 * b, String(e)).toBeGreaterThan(0.6);
    }
  });
  it('is the same on the floor as on the line round it', () => {
    for (const c of ['phys', 'fire', 'cold', undefined]) {
      const p = picture();
      let floor: number[] = [],
        line: number[] = [];
      p.k.alarm.circle = (_x, _y, _r, _k, l) => void (line = l);
      (p.k.ink as any).add = (...a: any[]) => {
        if (a[4] === 66) floor = a.slice(9, 12);
      };
      p.v.event(warn(1, 5, { c }));
      p.next();
      expect(line).toEqual(alarmOf(c));
      expect(Math.max(...floor)).toBeGreaterThan(0.3);
    }
  });
});

describe('what is thinned over it', () => {
  it('is the work of the hero, and never of the enemy', () => {
    for (const foe of [true, false]) {
      const p = picture();
      p.v.event({ t: 'fx', id: 'nova', x: 0, y: 0, r: 3, e: 'fire', ...(foe ? { foe } : {}) });
      p.next();
      expect(p.drawn.length).toBeGreaterThan(0);
      expect(new Set(p.drawn.map(d => d.keep))).toEqual(new Set([foe]));
      expect(p.k.batch.keep).toBe(false);
    }
  });
});
