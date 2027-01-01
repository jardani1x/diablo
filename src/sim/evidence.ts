import { Rng } from '../core/rng';
import type { Builder } from './levelgen';
import type { ObjInst } from './level';

/**
 * What the story leaves lying about: things a player can walk up to and read for themselves.
 *
 * Placed on a finished map with dice of its own, so that adding a grave does not move every wall in the parish.
 * Everything here is set beside the way, never on it, and can be passed without a glance.
 */
type P = { x: number; y: number };
const gap = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

/** Something to be read, known by name from then on. (The very same object, so that the name follows if it is moved.) */
const mark = (b: Builder, name: string, o: ObjInst) => {
  b.obj(o);
  b.L.marks[name] = o;
};
/** Room for something to stand, clear of walls, water, trees and of the ground that is kept open for walking. */
const room = (b: Builder, x: number, y: number, r: number) => b.free(x, y, r) && !b.kept(x, y);

/**
 * The frost on the moor ends in a circle round Wormsill. The circle is always wide enough to lie across the road, so
 * that whoever follows the road walks out of the white before they have seen the barrow, and the door is in the middle.
 */
export function frost(b: Builder, road: P[], seed: number) {
  const L = b.L,
    r = new Rng(seed ^ 0x3f057),
    door = L.exits.find(e => e.to === 'barrowhole');
  if (!door) return;
  const by = road.reduce((m, p) => Math.min(m, gap(p, door)), 1e9);
  const warm = (L.warm = { x: door.x, y: door.y, r: Math.max(8, Math.min(12.5, by + 3)) });
  // the ground is soft here, and things grow in it that have no business growing
  for (let i = 0; i < 26; i++) {
    const a = r.next() * 6.283,
      d = Math.sqrt(r.next()) * (warm.r - 1),
      x = door.x + Math.cos(a) * d,
      y = door.y + Math.sin(a) * d;
    L.paint(r.chance(0.6) ? 2 : 1, x, y, r.range(1, 1.9), 0.9, 0.7);
    if (d > 2.4 && L.open(Math.floor(x), Math.floor(y)))
      b.prop(r.pick(['umbel1', 'grass1', 'tuft1', 'umbel1']), x, y, r.next() * 6.283, r.range(1, 1.5), 0, {
        sway: 0.05,
      });
  }
  // a plot beside the road, just inside the line, with a name on it and nobody in it
  const near = road.map((p, i) => ({ p, i })).filter(q => gap(q.p, door) < warm.r + 2);
  L.marks.line = near.map(q => q.p).find(p => gap(p, door) <= warm.r)!;
  let best: { x: number; y: number; k: number } | null = null;
  let tried = 0;
  // (the first time round it is particular about what it stands next to)
  for (const [off, by, far] of [
    [2.7, 3.2, 5.4],
    [2.4, 2, 8],
    [2.1, 1.7, 11],
  ])
    for (const { p, i } of near) {
      if (tried !== off && best) break;
      tried = off;
      const q = road[Math.min(road.length - 1, i + 1)],
        o = road[Math.max(0, i - 1)],
        l = gap(o, q) || 1,
        nx = -(q.y - o.y) / l,
        ny = (q.x - o.x) / l;
      for (const s of [1, -1])
        for (let d = 3; d <= far; d += 0.6) {
          const x = p.x + nx * s * d,
            y = p.y + ny * s * d;
          if (
            gap({ x, y }, door) > warm.r - 0.4 ||
            gap({ x, y }, door) < 4 ||
            road.some(t => gap(t, { x, y }) < off) ||
            !room(b, x, y, 1.15) ||
            !b.free(x, y - 1.5, 0.6) ||
            L.objs.some(t => gap(t, { x, y }) < by)
          )
            continue;
          // first come to is best; close to the road is better; the far side of the road faces the camera
          const k = i + d * 2 - (x + y < p.x + p.y ? 3 : 0);
          if (!best || k < best.k) best = { x, y, k };
        }
    }
  if (!best) return;
  plot(b, best.x, best.y);
}

/** Will Tansy's plot: dug, paid for, and waiting. */
function plot(b: Builder, x: number, y: number) {
  const L = b.L;
  L.props = L.props.filter(p => Math.abs(p.x - x) > 1 || Math.abs(p.y - y + 0.2) > 1.7);
  L.paint(1, x, y, 1.9, 1, 0.5);
  b.obj({ kind: 'scene', x, y, a: 0, model: 'digmoundo', r: 1, name: '' });
  b.col.push([x, y - 0.35, 0.62], [x, y + 0.45, 0.62]);
  mark(b, 'plot', {
    kind: 'epitaph',
    x,
    y: y - 1.55,
    a: 0,
    model: 'grave1',
    r: 0.45,
    blocks: true,
    name: 'A plot, kept',
    data: { note: 'plot' },
    scale: 1.1,
  });
  b.hold(x, y, 2);
}

/**
 * The Abbess's ward: beds along the wall of the last room of the Ossuary, by the stairs everybody has to go down.
 * One of them has a name on it that was on a stone on the moor.
 */
export function ward(
  b: Builder,
  q: { x: number; y: number; w: number; h: number; cx: number; cy: number },
  seed: number,
) {
  const L = b.L,
    r = new Rng(seed ^ 0xbed5),
    beds: (P & { a: number })[] = [];
  const add = (x: number, y: number, a: number) => {
    if (beds.length < 5 && beds.every(o => gap(o, { x, y }) > 1.9) && room(b, x, y, 0.95)) beds.push({ x, y, a });
  };
  // against the two walls the camera can see, then anywhere there is space for one
  for (let y = q.y + 2.2; y < q.y + q.h - 1.4; y += 0.5) add(q.x + 1.5, y, Math.PI / 2);
  for (let x = q.x + 2; x < q.x + q.w - 1.4; x += 0.5) add(x, q.y + 1.5, 0);
  for (let y = q.y + 1.6; y < q.y + q.h - 1.4 && !beds.length; y += 0.4)
    for (let x = q.x + 1.6; x < q.x + q.w - 1.4; x += 0.4) add(x, y, 0);
  if (!beds.length) return;
  const way = L.exits.find(e => !e.back) ?? q;
  beds.sort((a, c) => gap(a, way) - gap(c, way));
  beds.forEach((p, i) => {
    if (i) b.obj({ kind: 'scene', x: p.x, y: p.y, a: p.a, model: 'sickbedo', r: 0.8, blocks: true, name: '' });
    else
      mark(b, 'bed', {
        kind: 'epitaph',
        x: p.x,
        y: p.y,
        a: p.a,
        model: 'sickbed',
        r: 0.8,
        blocks: true,
        name: 'A bed, made up',
        data: { note: 'bed' },
        light: [1.5, 0.85, 0.36, 4.5],
      });
    // a candle at every head, though only one of them has been lit lately
    const hx = p.x - Math.sin(p.a) * 0.2 + Math.cos(p.a) * 0.95,
      hy = p.y - Math.cos(p.a) * 0.2 - Math.sin(p.a) * 0.95;
    if (b.free(hx, hy, 0.12) && r.chance(i ? 0.6 : 1))
      b.prop(i ? 'candlesout' : 'candles1', hx, hy, r.next() * 6.283, 0.8, 0, { glow: 1 });
  });
}

/** The choir's rules, on a stand just inside the Abbey, where nobody can come in without passing it. */
export function rule(b: Builder, q: { x: number; y: number; w: number; h: number }) {
  const L = b.L,
    e = L.entry;
  let best: (P & { k: number }) | null = null;
  for (let d = 2.4; d < 7; d += 0.4)
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.283,
        x = e.x + Math.cos(a) * d,
        y = e.y + Math.sin(a) * d;
      if (
        x < q.x + 1 ||
        y < q.y + 1 ||
        x > q.x + q.w - 1 ||
        y > q.y + q.h - 1 ||
        !b.free(x, y, 0.55) ||
        L.objs.some(o => gap(o, { x, y }) < 1.8)
      )
        continue;
      // to the right of whoever comes in, and off the ground that is kept open if there is any other
      const k = d + (b.kept(x, y) ? 6 : 0) + (x - y < e.x - e.y ? 1.5 : 0);
      if (!best || k < best.k) best = { x, y, k };
    }
  if (!best) return;
  mark(b, 'rule', {
    kind: 'epitaph',
    x: best.x,
    y: best.y,
    a: 0.78,
    model: 'lectern1',
    r: 0.4,
    blocks: true,
    name: 'A rule for the choir',
    data: { note: 'rule' },
    light: [1.5, 0.85, 0.36, 4.5],
  });
}

/**
 * The last road to Sir Aurel. The lamps along it have been put out, because nobody has needed them for years: the light
 * comes up out of the floor, more of it with every turn, and all of it runs the same way.
 */
export function gilt(b: Builder, road: P[], seed: number) {
  const L = b.L,
    r = new Rng(seed ^ 0x61d7),
    from = Math.floor(road.length * 0.55),
    n = road.length - from,
    arena = L.arena!;
  const last = (x: number, y: number) => {
    let k = -1;
    for (let i = from; i < road.length; i++) if (gap(road[i], { x, y }) < 3.2) k = i;
    return k;
  };
  L.lights = L.lights.filter(l => gap(l, arena) > arena.r + 2 && last(l.x, l.y) < 0);
  for (const p of L.props)
    if (p.m === 'lantern1' && (gap(p, arena) < arena.r + 2 || last(p.x, p.y) >= 0)) p.m = 'lantern1o';
  for (let i = from; i < road.length - 6; i++) {
    const p = road[i],
      k = (i - from) / n,
      side = r.chance(0.5) ? 1 : -1,
      q = road[i + 1],
      l = gap(p, q) || 1,
      off = side * r.range(0.3, 1.5),
      x = p.x - ((q.y - p.y) / l) * off,
      y = p.y + ((q.x - p.x) / l) * off;
    if (r.chance(0.35 + 0.65 * k)) L.paint(3, x, y, r.range(0.35, 0.6) + 0.55 * k, 1, 0.7);
    if (i % 5 === 0) b.light(p.x, p.y, 0.3, 5 + 3 * k, [1.2 + 2 * k, 0.82 + 1.3 * k, 0.26 + 0.4 * k], 0.4);
  }
  b.light(arena.x, arena.y, 0.6, 10, [1.5, 1.05, 0.36], 0.5);
  // what his squire wrote, where the lamps stop being lit, and not behind a pit prop
  const beams = L.props.filter(p => p.m === 'timber1');
  let best: (P & { k: number }) | null = null;
  for (let i = from + 2; i < road.length - 14; i++)
    for (const s of [1, -1])
      for (const d of [2.1, 2.5, 3]) {
        const p = road[i],
          q = road[i + 1],
          l = gap(p, q) || 1,
          x = p.x - ((q.y - p.y) / l) * s * d,
          y = p.y + ((q.x - p.x) / l) * s * d;
        if (!b.free(x, y, 0.6) || L.objs.some(o => gap(o, { x, y }) < 2) || gap({ x, y }, arena) < arena.r + 3)
          continue;
        const k =
          Math.abs(i - from - n * 0.3) +
          (b.kept(x, y) ? 5 : 0) +
          (x + y > p.x + p.y ? 2 : 0) +
          (beams.some(t => {
            const near = (t.x - x + t.y - y) * 0.707;
            return near > -1.5 && near < 4.6 && Math.abs(t.x - x - t.y + y) * 0.707 < 3.8;
          })
            ? 9
            : 0);
        if (!best || k < best.k) best = { x, y, k };
      }
  if (!best) return;
  mark(b, 'slate', {
    kind: 'epitaph',
    x: best.x,
    y: best.y,
    a: 0.78,
    model: 'slate1',
    r: 0.45,
    blocks: true,
    name: 'A slate',
    data: { note: 'slate' },
    light: [1.4, 1, 0.36, 4],
  });
}

/** Where the Sexton kneels, which way he faces, and the mound he has his hand on. */
export const KNEEL = { x: 0, y: -1.5, a: Math.PI * 0.75, reach: 1.75 };
export function graveside(b: Builder) {
  const L = b.L,
    a = L.arena!,
    x = a.x + Math.sin(KNEEL.a) * (KNEEL.reach + 0.35),
    y = a.y + KNEEL.y + Math.cos(KNEEL.a) * (KNEEL.reach + 0.35);
  L.paint(1, x, y, 2.6, 1, 0.5);
  b.obj({
    kind: 'scene',
    x,
    y,
    a: KNEEL.a + Math.PI / 2,
    model: 'digmound',
    r: 1.1,
    name: '',
    scale: 1.5,
    data: { sun: true },
  });
  L.marks.graveside = { x, y };
}
