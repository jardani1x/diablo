import { Rng, hashStr } from '../core/rng';
import { clamp, facing, segDist, valueNoise } from '../core/math';
import { Level, ObjInst } from './level';
import { ZONES, ZoneDef } from '../data/zones';
import { MONSTERS, heavy } from '../data/monsters';
import { EPITAPHS } from '../data/lore';
import { doorSolids } from './exits';
import { stage } from './encounters';
import { Nav } from './nav';
import { frost, gilt, graveside, rule, ward } from './evidence';
import { SCENES } from '../data/story';

type P = { x: number; y: number };
/** Scatter vocabulary per ground style. [model, radius (0 = no collision), scaleMin, scaleMax] */
type Sc = [string, number, number, number];
interface Dress {
  border: Sc[];
  big: Sc[];
  small: Sc[];
  grass: Sc[];
  grassD: number;
  bigD: number;
  smallD: number;
  cliff: number;
  bump: number;
}
const DRESS: Record<string, Dress> = {
  moor: {
    border: [
      ['tree1', 0, 0.9, 1.35],
      ['tree2', 0, 0.9, 1.3],
      ['rock1', 0, 1.2, 2.4],
      ['rock2', 0, 1.2, 2.2],
      ['bush1', 0, 1, 1.7],
    ],
    big: [
      ['tree1', 0.35, 0.8, 1.2],
      ['tree2', 0.35, 0.8, 1.1],
      ['rock1', 0.7, 0.8, 1.3],
      ['rock2', 0.6, 0.7, 1.2],
    ],
    small: [
      ['bones1', 0, 0.8, 1.2],
      ['bush1', 0, 0.6, 1],
      ['rock3', 0, 0.6, 1.2],
      ['stump1', 0.3, 0.8, 1.1],
    ],
    grass: [
      ['grass1', 0, 0.7, 1.3],
      ['grass2', 0, 0.7, 1.3],
    ],
    grassD: 0.3,
    bigD: 0.008,
    smallD: 0.016,
    cliff: 1.5,
    bump: 0.55,
  },
  church: {
    border: [
      ['yew1', 0, 0.9, 1.4],
      ['tree2', 0, 0.9, 1.3],
      ['fence1', 0, 1, 1],
      ['rock1', 0, 1, 2],
      ['yew1', 0, 1, 1.5],
    ],
    big: [
      ['yew1', 0.4, 0.8, 1.1],
      ['tree1', 0.35, 0.8, 1.1],
    ],
    small: [
      ['bones1', 0, 0.8, 1.2],
      ['grave2', 0.28, 0.8, 1.1],
      ['grave3', 0.28, 0.8, 1.1],
      ['rock3', 0, 0.6, 1.1],
      ['candles1', 0, 0.8, 1.1],
    ],
    grass: [
      ['grass1', 0, 0.6, 1.1],
      ['grass2', 0, 0.6, 1.1],
    ],
    grassD: 0.22,
    bigD: 0.006,
    smallD: 0.014,
    cliff: 1.2,
    bump: 0.4,
  },
  forest: {
    border: [
      ['weald1', 0, 0.9, 1.4],
      ['weald2', 0, 0.9, 1.4],
      ['weald1', 0, 1, 1.5],
      ['bush1', 0, 1.2, 2],
      ['rock1', 0, 1, 2],
    ],
    big: [
      ['weald1', 0.55, 0.8, 1.15],
      ['weald2', 0.5, 0.8, 1.15],
      ['log1', 0.5, 0.9, 1.2],
    ],
    small: [
      ['mush1', 0, 0.7, 1.5],
      ['bush1', 0, 0.6, 1.1],
      ['stump1', 0.3, 0.8, 1.2],
      ['fern1', 0, 0.8, 1.4],
      ['bones1', 0, 0.8, 1.2],
    ],
    grass: [
      ['fern1', 0, 0.6, 1.1],
      ['grass2', 0, 0.7, 1.2],
    ],
    grassD: 0.26,
    bigD: 0.02,
    smallD: 0.03,
    cliff: 1.3,
    bump: 0.6,
  },
  fen: {
    border: [
      ['fentree1', 0, 0.9, 1.4],
      ['tree2', 0, 0.9, 1.3],
      ['bush1', 0, 1, 1.8],
      ['reeds1', 0, 1, 1.5],
    ],
    big: [
      ['fentree1', 0.4, 0.8, 1.15],
      ['log1', 0.5, 0.9, 1.2],
      ['stump1', 0.3, 0.9, 1.3],
    ],
    small: [
      ['reeds1', 0, 0.8, 1.3],
      ['mush1', 0, 0.7, 1.3],
      ['bones1', 0, 0.8, 1.2],
      ['posts1', 0.2, 0.8, 1.2],
    ],
    grass: [
      ['reeds1', 0, 0.7, 1.2],
      ['grass2', 0, 0.7, 1.3],
    ],
    grassD: 0.24,
    bigD: 0.009,
    smallD: 0.03,
    cliff: 0.5,
    bump: 0.3,
  },
  spoil: {
    border: [
      ['mound1', 0, 1.1, 1.9],
      ['mound2', 0, 1.1, 1.8],
      ['rock1', 0, 1.2, 2.4],
      ['mound1', 0, 1.3, 2],
    ],
    big: [
      ['mound2', 1, 0.6, 0.9],
      ['rock2', 0.6, 0.7, 1.2],
      ['coffin1', 0.5, 0.9, 1.1],
    ],
    small: [
      ['bones1', 0, 0.8, 1.3],
      ['rock3', 0, 0.6, 1.3],
      ['spade1', 0, 0.9, 1.1],
      ['planks1', 0, 0.8, 1.2],
      ['skulls1', 0, 0.7, 1.2],
    ],
    grass: [['rock3', 0, 0.3, 0.6]],
    grassD: 0.05,
    bigD: 0.011,
    smallD: 0.03,
    cliff: 2,
    bump: 0.7,
  },
  cave: {
    border: [],
    big: [
      ['rock2', 0.6, 0.5, 0.9],
      ['stalag1', 0.35, 0.8, 1.3],
    ],
    small: [
      ['bones1', 0, 0.8, 1.2],
      ['rock3', 0, 0.6, 1.3],
      ['mush1', 0, 0.7, 1.4],
      ['skulls1', 0, 0.7, 1.1],
    ],
    grass: [['rock3', 0, 0.3, 0.6]],
    grassD: 0.05,
    bigD: 0.012,
    smallD: 0.05,
    cliff: 0,
    bump: 0.25,
  },
  mine: {
    border: [],
    big: [
      ['rock2', 0.6, 0.5, 0.9],
      ['goldrock1', 0.55, 0.7, 1.1],
      ['crate1', 0.45, 0.9, 1.1],
    ],
    small: [
      ['bones1', 0, 0.8, 1.2],
      ['rock3', 0, 0.6, 1.3],
      ['planks1', 0, 0.7, 1.1],
      ['spade1', 0, 0.9, 1.1],
    ],
    grass: [['rock3', 0, 0.3, 0.6]],
    grassD: 0.05,
    bigD: 0.014,
    smallD: 0.045,
    cliff: 0,
    bump: 0.2,
  },
};

export class Builder {
  L: Level;
  r: Rng;
  n: ReturnType<typeof valueNoise>;
  col: [number, number, number][] = [];
  keep: Uint8Array;
  group = 1;
  z: ZoneDef;
  constructor(L: Level, r: Rng, z: ZoneDef) {
    this.L = L;
    this.r = r;
    this.z = z;
    this.n = valueNoise(r.int(1, 1e9));
    this.keep = new Uint8Array(L.w * L.h);
  }
  disc(x: number, y: number, rad: number, f: (i: number, d: number) => void) {
    const L = this.L;
    for (let b = Math.max(0, Math.floor(y - rad)); b <= Math.min(L.h - 1, y + rad); b++)
      for (let a = Math.max(0, Math.floor(x - rad)); a <= Math.min(L.w - 1, x + rad); a++) {
        const d = Math.hypot(a + 0.5 - x, b + 0.5 - y);
        if (d <= rad) f(a + b * L.w, d);
      }
  }
  hold(x: number, y: number, rad: number) {
    this.disc(x, y, rad, i => {
      this.keep[i] = 1;
    });
  }
  prop(m: string, x: number, y: number, a = 0, s = 1, rad = 0, o: Partial<Level['props'][0]> = {}) {
    this.L.props.push({ m, x, y, a, s, ...o });
    if (rad > 0) this.col.push([x, y, rad]);
  }
  obj(o: ObjInst) {
    this.L.objs.push(o);
    if (o.blocks) this.col.push([o.x, o.y, o.r ?? 0.5]);
  }
  light(x: number, y: number, z: number, r: number, c: [number, number, number], f = 1) {
    this.L.lights.push({ x, y, z, r, c, f });
  }
  free(x: number, y: number, rad = 0.6) {
    const L = this.L;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) if (!L.open(Math.floor(x + a * rad), Math.floor(y + b * rad))) return false;
    return !this.col.some(c => Math.hypot(c[0] - x, c[1] - y) < c[2] + rad);
  }
  kept(x: number, y: number) {
    const L = this.L;
    const a = Math.floor(x),
      b = Math.floor(y);
    return L.in(a, b) && this.keep[a + b * L.w] === 1;
  }
  /** Drop a pack of monsters around a point. */
  pack(def: string, x: number, y: number, rank: 0 | 1 | 2 = 0, n?: number, dormant = false) {
    const d = MONSTERS[def];
    if (!d) return;
    const g = this.group++;
    let cnt = n ?? this.r.int(d.pack[0], d.pack[1]);
    if (rank === 1) cnt = this.r.int(2, 3);
    if (rank === 2) cnt = Math.max(cnt, 3) + 1;
    // Who is left out is drawn all the same: what is placed after this stays where it is for those who know the place.
    // Champions come in twos and threes, but not those who each count for three as they are
    const alone = rank === 1 && heavy(d),
      come = alone ? 1 : rank === 1 || n ? cnt : cnt - (d.less ?? 0);
    for (let i = 0; i < cnt; i++) {
      const p = this.spot(x, y, i === 0 ? 0 : 0.7 + Math.sqrt(i) * 1.15, d.r ?? 0.4);
      if (!p || i >= come) continue;
      this.L.spawns.push({ def, x: p.x, y: p.y, rank: rank === 2 ? (i === 0 ? 2 : 0) : rank, group: g, dormant });
    }
    const r = this.r;
    if (alone) this.r = new Rng(hashStr(`${def}:${Math.round(x * 100)}:${Math.round(y * 100)}`));
    if (d.with && (rank !== 1 || alone))
      for (const [o, a, b] of d.with) {
        const k = this.r.int(a, b);
        for (let i = 0; i < k; i++) {
          const p = this.spot(x, y, 1.5 + this.r.next() * 1.8);
          if (p) this.L.spawns.push({ def: o, x: p.x, y: p.y, rank: 0, group: g, dormant });
        }
      }
    this.r = r;
  }
  spot(x: number, y: number, rad: number, ur = 0.4): P | null {
    for (let t = 0; t < 14; t++) {
      const a = this.r.next() * 6.283;
      const px = x + Math.cos(a) * rad,
        py = y + Math.sin(a) * rad;
      if (this.free(px, py, ur + 0.15)) return { x: px, y: py };
      rad += 0.12;
    }
    return null;
  }
  finish() {
    this.solidify(false);
    this.rescue();
    this.solidify();
    this.unstack();
    for (let i = 0; i < 3 && this.unshut(); i++);
    this.rescue();
    this.unshut();
    return this.L;
  }
  /** Everything that cannot be walked through, from the walls up. */
  private solidify(urns = true) {
    const { L } = this,
      pots = new Set(urns ? [] : L.objs.filter(o => o.kind === 'urn').map(o => o.x + ' ' + o.y));
    L.nav.block.fill(0);
    L.finish();
    for (const [x, y, r] of [...this.col, ...doorSolids(L)]) if (!pots.has(x + ' ' + y)) L.nav.setCircle(x, y, r, 1);
    L.nav.buildClearance();
  }
  /**
   * A row of urns right across a doorway loses one of them. Before, they were counted as rubble like any other: half the
   * level's coffins were carried out from behind them and set down in front of the door, which closed it for good.
   */
  private unstack() {
    const { L } = this,
      n = L.nav,
      f = n.nearestFree(L.entry.x, L.entry.y, 0.4, 6);
    for (let t = 0; f && t < 24; t++) {
      n.buildFlow(f.x, f.y, 60000);
      if (
        L.exits.every(e => n.reached(e.x, e.y, 1.5)) &&
        L.objs.every(o => n.reached(o.x, o.y, (o.r ?? 0.5) + 0.8)) &&
        L.spawns.every(s => n.reached(s.x, s.y, 0.8))
      )
        return;
      let best = 1e9,
        at = -1;
      L.objs.forEach((o, i) => {
        // how far it is across this one, from where somebody can stand to where nobody can get
        let near = 9,
          far = 9;
        if (o.kind === 'urn')
          for (const d of [0.9, 1.4, 1.9, 2.4])
            for (let k = 0; k < 16; k++) {
              const x = o.x + Math.cos(k * 0.393) * d,
                y = o.y + Math.sin(k * 0.393) * d;
              if (n.fits(x, y, 0.36)) n.reached(x, y, 0.5) ? (near = Math.min(near, d)) : (far = Math.min(far, d));
            }
        if (near + far < Math.min(best, 9)) {
          best = near + far;
          at = i;
        }
      });
      if (at < 0) return;
      const [o] = L.objs.splice(at, 1);
      this.col = this.col.filter(c => c[0] !== o.x || c[1] !== o.y);
      this.solidify();
    }
  }
  /** Now and then an urn, a chest or a pillar stands across the only way on. Then the way is cleared: what can be used is moved aside, the rest is gone. */
  private unshut(): boolean {
    const { L } = this,
      n = L.nav,
      f = n.nearestFree(L.entry.x, L.entry.y, 0.4, 6);
    const goals = [...L.exits.filter(e => !e.back), ...(L.arena ? [L.arena] : []), ...(L.waypoint ? [L.waypoint] : [])];
    if (f) n.buildFlow(f.x, f.y, 60000);
    const shut = goals.filter(g => !f || !n.reached(g.x, g.y, 2.5));
    if (!shut.length) return false;
    const bare = new Nav(L.w, L.h);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (!L.open(x, y)) bare.setRect(x, y, x + 1, y + 1, 1);
    for (const [x, y, r] of doorSolids(L)) bare.setCircle(x, y, r, 1);
    bare.buildClearance();
    const ways = shut.map(g => [
      { x: L.entry.x, y: L.entry.y },
      ...(bare.path(L.entry.x, L.entry.y, g.x, g.y, 0.7, 4e6) ??
        bare.path(L.entry.x, L.entry.y, g.x, g.y, 0.4, 4e6) ??
        []),
    ]);
    const near = (x: number, y: number, r: number, but?: object | null) =>
      ways.some(
        (w, k) =>
          shut[k] !== but && w.some((q, i) => i > 0 && segDist(x, y, w[i - 1].x, w[i - 1].y, q.x, q.y) < r + 0.7),
      );
    const at = (x: number, y: number) => (o: { x: number; y: number }) => Math.hypot(o.x - x, o.y - y) < 0.01;
    const aside: ObjInst[] = [];
    let any = false;
    this.col = this.col.filter(([x, y, r]) => {
      if (!near(x, y, r)) return true;
      const o = L.objs.find(at(x, y));
      // a bell-shrine at the end of the way is what the way is for
      if (o?.kind === 'waypoint' && !near(x, y, r, L.waypoint)) return true;
      any = true;
      if (o && o.kind !== 'urn') aside.push(o);
      else {
        L.objs = L.objs.filter(q => q !== o);
        L.props = L.props.filter(q => !at(x, y)(q));
        L.lights = L.lights.filter(q => !at(x, y)(q));
      }
      return false;
    });
    this.solidify();
    for (const o of aside) {
      const r = o.r ?? 0.5,
        x = o.x,
        y = o.y;
      look: for (let d = 1; d < 9; d += 0.5)
        for (let i = 0; i < 16; i++) {
          const X = x + Math.sin(i * 0.3927) * d,
            Y = y + Math.cos(i * 0.3927) * d;
          if (near(X, Y, r) || !n.fits(X, Y, r + 0.15) || !L.open(Math.floor(X), Math.floor(Y))) continue;
          o.x = X;
          o.y = Y;
          if (o.kind === 'waypoint') L.waypoint = { x: X, y: Y };
          this.col.push([X, Y, r]);
          n.setCircle(X, Y, r, 1);
          n.buildClearance();
          break look;
        }
    }
    return any;
  }
  /**
   * Rubble sometimes closes a corner off. Whatever stands behind it is brought out to where it can be reached.
   */
  private rescue(again = 2) {
    const { L } = this,
      n = L.nav;
    const f = n.nearestFree(L.entry.x, L.entry.y, 0.4, 6);
    if (!f) return;
    n.buildFlow(f.x, f.y, 60000);
    for (const s of L.spawns) if (!n.reached(s.x, s.y, 0.8)) Object.assign(s, n.nearestReached(s.x, s.y, 0.45) ?? {});
    let moved = false;
    for (const o of L.objs) {
      const r = o.r ?? 0.5;
      if (n.reached(o.x, o.y, r + 0.8)) continue;
      const p = n.nearestReached(o.x, o.y, r + 0.7);
      if (!p) continue;
      const c = this.col.find(q => q[0] === o.x && q[1] === o.y);
      o.x = p.x;
      o.y = p.y;
      if (c) {
        [c[0], c[1]] = [p.x, p.y];
        n.setCircle(p.x, p.y, r, 1);
        moved = true;
      }
    }
    n.buildClearance();
    // a chest set down somewhere new can close a gap of its own
    if (moved && again) this.rescue(again - 1);
  }
  torch(x: number, y: number, kind = 'torch1', c: [number, number, number] = [2.1, 1.05, 0.38], r = 8) {
    this.prop(kind, x, y, this.r.next() * 6.28, 1, 0.22, { glow: 1 });
    this.light(x, y, 1.7, r, c);
  }
  urns(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.spot(x, y, 0.5 + i * 0.35, 0.3);
      if (p)
        this.obj({
          kind: 'urn',
          x: p.x,
          y: p.y,
          a: this.r.next() * 6.28,
          model: this.r.chance(0.6) ? 'urn1' : 'crate1',
          r: 0.35,
          hp: 1,
          blocks: true,
          name: 'Urn',
          scale: this.r.range(0.85, 1.1),
        });
    }
  }
  grave(x: number, y: number, a = 0.78, good = false) {
    this.obj({
      kind: 'grave',
      x,
      y,
      a,
      model: 'digmound',
      r: 0.9,
      name: 'Fresh grave',
      data: { good, warm: this.r.chance(0.33) },
    });
    this.prop(
      this.r.pick(['grave1', 'grave2', 'grave3']),
      x - Math.sin(a) * 1.05,
      y - Math.cos(a) * 1.05,
      a,
      this.r.range(0.85, 1.05),
      0.25,
    );
  }
  epitaph(x: number, y: number, a = 0.78) {
    this.obj({
      kind: 'epitaph',
      x,
      y,
      a,
      model: this.r.pick(['grave1', 'grave4']),
      r: 0.45,
      blocks: true,
      name: 'Epitaph',
      data: { text: this.r.pick(EPITAPHS) },
      scale: 1.05,
    });
  }
  shrine(x: number, y: number) {
    const k = this.r.pick(['might', 'haste', 'ward', 'lantern', 'plenty', 'spirit', 'ember']);
    this.obj({
      kind: 'shrine',
      x,
      y,
      a: 0.78,
      model: 'shrine1',
      r: 0.6,
      blocks: true,
      name: 'Votive shrine',
      data: { k },
      light: [0.5, 1.3, 1.6, 5],
    });
  }
  chest(x: number, y: number, a = 0.78, good = false) {
    this.obj({
      kind: 'chest',
      x,
      y,
      a,
      model: 'chest1',
      r: 0.6,
      blocks: true,
      name: good ? 'Reliquary' : 'Strongbox',
      data: { good },
      light: good ? [1.6, 1.1, 0.4, 4] : undefined,
    });
  }
}

function crom(pts: P[], step = 1): P[] {
  const o: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / step));
    for (let j = 0; j < n; j++) {
      const t = j / n,
        t2 = t * t,
        t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      o.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  o.push(pts[pts.length - 1]);
  return o;
}

// ------------------------------------------------------------------ wilderness, caves, mines
function genWild(z: ZoneDef, r: Rng, seed: number, deep = false): Level {
  const L = new Level(z.id, z.style, seed, z.w, z.h);
  const b = new Builder(L, r, z);
  const { w, h } = L;
  const D = DRESS[z.style];
  const cave = z.style === 'cave' || z.style === 'mine';
  L.indoor = cave;
  L.solid.fill(1);
  const R = z.R ?? 10;
  const m = cave ? 9 : 14;
  // main road
  const ori = r.int(0, 3),
    flip = r.chance(0.5);
  const map = (u: number, v: number): P => {
    if (flip) v = 1 - v;
    let x = u,
      y = v;
    if (ori === 1) {
      x = v;
      y = 1 - u;
    } else if (ori === 2) {
      x = 1 - u;
      y = 1 - v;
    } else if (ori === 3) {
      x = 1 - v;
      y = u;
    }
    return { x: m + x * (w - 2 * m), y: m + y * (h - 2 * m) };
  };
  const k = cave ? 5 : 4;
  const ctl: P[] = [];
  for (let i = 0; i <= k; i++)
    ctl.push(map(i / k, i === 0 || i === k ? r.range(0.3, 0.7) : r.range(cave ? 0.05 : 0.18, cave ? 0.95 : 0.82)));
  const road = crom(ctl);
  const branches: P[][] = [];
  // points of interest hang off the road
  const pois: { x: number; y: number; k: string; r: number }[] = [];
  const list = [...(z.pois ?? [])];
  const bossArena = z.boss ? { r: 11 } : null;
  const endP = road[road.length - 1];
  if (bossArena) pois.push({ x: endP.x, y: endP.y, k: 'arena', r: bossArena.r });
  list.forEach((kind, i) => {
    const pr = cave ? 5.5 : kind === 'bell' ? 10 : 8.5;
    for (let t = 0; t < 60; t++) {
      const at =
        road[
          clamp(Math.floor(((i + 0.8 + r.range(-0.35, 0.35)) / (list.length + 0.6)) * road.length), 6, road.length - 8)
        ];
      const a = r.next() * 6.283,
        d = r.range(R + (cave ? 5 : 4), R + (cave ? 16 : 17));
      const p = { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d };
      if (p.x < m || p.y < m || p.x > w - m || p.y > h - m) continue;
      if (pois.some(q => Math.hypot(q.x - p.x, q.y - p.y) < q.r + pr + (cave ? 3 : 5))) continue;
      if (road.some(q => Math.hypot(q.x - p.x, q.y - p.y) < pr + (cave ? 2.5 : 1))) continue;
      pois.push({ ...p, k: kind, r: pr });
      const mid = { x: (at.x + p.x) / 2 + r.range(-4, 4), y: (at.y + p.y) / 2 + r.range(-4, 4) };
      branches.push(crom([at, mid, p]));
      break;
    }
  });
  if (cave)
    for (let i = 0; i < 3; i++) {
      const a = road[r.int(4, road.length - 5)],
        c = road[r.int(4, road.length - 5)];
      branches.push(
        crom([
          a,
          {
            x: clamp((a.x + c.x) / 2 + r.range(-16, 16), m, w - m),
            y: clamp((a.y + c.y) / 2 + r.range(-16, 16), m, h - m),
          },
          c,
        ]),
      );
    }
  // carve
  const dRoad = new Float32Array(w * h).fill(1e9),
    dBr = new Float32Array(w * h).fill(1e9);
  const stampD = (F: Float32Array, pts: P[], rad: number) => {
    for (let q = 0; q < pts.length; q += 1)
      b.disc(pts[q].x, pts[q].y, rad, (i, d) => {
        if (d < F[i]) F[i] = d;
      });
  };
  stampD(dRoad, road, R * 1.7 + 3);
  for (const q of branches) stampD(dBr, q, R + 3);
  const Rb = cave ? 3 : 5.5;
  for (let y = 3; y < h - 3; y++)
    for (let x = 3; x < w - 3; x++) {
      const i = x + y * w;
      const f = b.n.fbm(x * 0.09, y * 0.09, 3),
        g = b.n.fbm(x * 0.24 + 40, y * 0.24, 2) - 0.5;
      const wob = (cave ? 0.55 : 0.5) + f * (cave ? 0.95 : 1.05) + g * 0.35;
      let open = dRoad[i] < Math.max(2.2, R * wob) || dBr[i] < Math.max(cave ? 1.8 : 2.5, Rb * wob);
      if (!open)
        for (const p of pois)
          if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < p.r * (p.k === 'arena' ? 1 : 0.85 + f * 0.35)) {
            open = true;
            break;
          }
      if (open) L.solid[i] = 0;
    }
  for (const q of road) b.hold(q.x, q.y, 1.9);
  for (const br of branches) for (const q of br) b.hold(q.x, q.y, 1.5);
  // obstacles / water inside the open ground
  const inPoi = (x: number, y: number, pad = 0) => pois.some(p => Math.hypot(p.x - x, p.y - y) < p.r + pad);
  const wet = z.style === 'fen';
  for (let y = 3; y < h - 3; y++)
    for (let x = 3; x < w - 3; x++) {
      const i = x + y * w;
      if (L.solid[i] || b.keep[i] || inPoi(x, y, wet ? -2 : -0.5)) continue;
      const f = b.n.fbm(x * 0.13 + 90, y * 0.13 + 20, 3);
      if (wet ? f > 0.55 : !cave && f > 0.665) {
        if (wet) L.water[i] = 1;
        else L.solid[i] = 1;
      }
    }
  // remove unreachable pockets
  const reach = new Uint8Array(w * h);
  const st = [Math.floor(road[0].x) + Math.floor(road[0].y) * w];
  reach[st[0]] = 1;
  while (st.length) {
    const i = st.pop()!;
    const x = i % w;
    for (const j of [i - 1, i + 1, i - w, i + w])
      if (j >= 0 && j < w * h && !reach[j] && !L.solid[j] && !L.water[j] && Math.abs((j % w) - x) <= 1) {
        reach[j] = 1;
        st.push(j);
      }
  }
  for (let i = 0; i < w * h; i++) if (!reach[i] && !L.water[i]) L.solid[i] = 1;
  if (wet)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = x + y * w;
        if (
          L.water[i] &&
          !L.open(x - 1, y) &&
          !L.open(x + 1, y) &&
          !L.open(x, y - 1) &&
          !L.open(x, y + 1) &&
          L.solid[i - 1] + L.solid[i + 1] + L.solid[i - w] + L.solid[i + w] > 2
        ) {
          L.solid[i] = 1;
          L.water[i] = 0;
        }
      }
  // ground: heights and splat
  const depth = new Float32Array(w * h).fill(0),
    dirS = new Float32Array(w * h);
  {
    const q: number[] = [];
    const seen = new Int32Array(w * h).fill(-1);
    for (let i = 0; i < w * h; i++)
      if (!L.solid[i]) {
        seen[i] = i;
        q.push(i);
      }
    for (let a = 0; a < q.length; a++) {
      const i = q[a],
        x = i % w,
        y = (i / w) | 0;
      if (depth[i] > 9) continue;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx,
          ny = y + dy;
        if (!L.in(nx, ny)) continue;
        const j = nx + ny * w;
        if (seen[j] >= 0) continue;
        seen[j] = seen[i];
        depth[j] = depth[i] + 1;
        const s = seen[i];
        dirS[j] = Math.sign((s % w) - nx + ((s / w) | 0) - ny);
        q.push(j);
      }
    }
  }
  for (let y = 0; y <= h; y++)
    for (let x = 0; x <= w; x++) {
      const xi = clamp(x, 0, w - 1),
        yi = clamp(y, 0, h - 1),
        i = xi + yi * w;
      let v = (b.n.fbm(x * 0.07, y * 0.07, 3) - 0.5) * 2 * D.bump + (b.n.n(x * 0.45, y * 0.45) - 0.5) * 0.16;
      const dr = dRoad[i];
      v *= clamp(0.25 + dr / 6, 0.25, 1);
      if (L.solid[i] && D.cliff) {
        const e = Math.min(1, depth[i] / 3.5);
        v += dirS[i] >= 0 ? D.cliff * e * (0.7 + 0.6 * b.n.n(x * 0.3, y * 0.3)) : -0.5 * e;
      }
      if (L.water[i]) v = -0.55;
      L.height[x + y * (w + 1)] = v;
    }
  if (wet) {
    const H = L.height,
      H2 = H.slice();
    for (let y = 1; y < h; y++)
      for (let x = 1; x < w; x++) {
        const i = x + y * (w + 1);
        let near = false;
        for (const [dx, dy] of [
          [0, 0],
          [-1, 0],
          [0, -1],
          [-1, -1],
        ]) {
          const a = x + dx,
            c = y + dy;
          if (L.in(a, c) && L.water[a + c * w]) near = true;
        }
        H2[i] = near ? -0.42 : Math.max(-0.05, H[i]);
      }
    L.height = H2;
  }
  for (const q of road) L.paint(1, q.x + r.range(-0.4, 0.4), q.y + r.range(-0.4, 0.4), cave ? 1.8 : 2.1, 0.95, 0.6);
  for (const br of branches)
    for (const q of br) L.paint(1, q.x + r.range(-0.4, 0.4), q.y + r.range(-0.4, 0.4), 1.3, 0.8, 0.7);
  for (let y = 0; y < h * 2; y++)
    for (let x = 0; x < w * 2; x++) {
      const i = (x + y * w * 2) * 4;
      const f = b.n.fbm(x * 0.06 + 7, y * 0.06 + 3, 4),
        g = b.n.fbm(x * 0.05 + 77, y * 0.05 + 33, 3);
      L.splat[i + 2] = Math.max(L.splat[i + 2], clamp((f - 0.5) * 7, 0, 1) * 255);
      L.splat[i + 3] = Math.max(L.splat[i + 3], clamp((g - 0.6) * 9, 0, 1) * 255);
    }
  // entries
  const e0 = road[2],
    e1 = road[Math.min(9, road.length - 1)];
  L.entry = { x: e0.x, y: e0.y, a: facing(e1.x - e0.x, e1.y - e0.y) };
  if (z.prev && !deep) {
    L.exits.push({
      x: road[0].x,
      y: road[0].y,
      a: L.entry.a,
      to: z.prev,
      label: ZONES[z.prev]?.name ?? '',
      back: true,
    });
  }
  const last = road[road.length - 1],
    bl = road[road.length - 8];
  if (z.next && !z.boss) {
    L.exits.push({
      x: last.x,
      y: last.y,
      a: facing(bl.x - last.x, bl.y - last.y),
      to: z.next,
      label: ZONES[z.next]?.name ?? 'Deeper',
    });
    L.backEntry = { x: road[road.length - 4].x, y: road[road.length - 4].y, a: facing(bl.x - last.x, bl.y - last.y) };
  }
  if (z.boss) {
    L.arena = { x: endP.x, y: endP.y, r: 10 };
    L.exits.push({
      x: endP.x,
      y: endP.y - 0.01,
      a: 0.78,
      to: z.next ?? 'deep',
      label: ZONES[z.next ?? '']?.name ?? 'Deeper',
    });
    L.backEntry = { x: bl.x, y: bl.y, a: 0 };
    b.hold(endP.x, endP.y, 9.5);
  }
  if (z.wp) {
    const p = road[Math.floor(road.length * (z.boss ? 0.45 : 0.22))];
    const q = b.spot(p.x, p.y, 2.8, 0.9) ?? p;
    L.waypoint = { x: q.x, y: q.y };
    b.obj({
      kind: 'waypoint',
      x: q.x,
      y: q.y,
      a: 0.78,
      model: 'bellshrine',
      r: 0.8,
      blocks: true,
      name: 'Bell-shrine',
      light: [1.1, 0.8, 0.45, 5],
    });
    b.hold(q.x, q.y, 1.5);
  }
  // points of interest
  for (const p of pois) poi(b, p.x, p.y, p.k, p.r);
  if (z.side) {
    const p = road[Math.floor(road.length * 0.62)];
    const q = b.spot(p.x, p.y, R * 0.62, 1.4) ?? b.spot(p.x, p.y, 3, 1) ?? p;
    L.exits.push({ x: q.x, y: q.y, a: 0.78, to: z.side, label: ZONES[z.side].name });
    b.hold(q.x, q.y, 2);
  }
  // dressing
  const put: P[] = [];
  const okD = (x: number, y: number, d: number) => {
    for (const q of put) if (Math.abs(q.x - x) < d && Math.hypot(q.x - x, q.y - y) < d) return false;
    put.push({ x, y });
    return true;
  };
  if (D.border.length)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = x + y * w;
        if (!L.solid[i]) continue;
        const dp = depth[i];
        if (dp > 6 || dp < 1) continue;
        if (!r.chance(dp <= 2 ? 0.5 : 0.22)) continue;
        const px = x + r.next(),
          py = y + r.next();
        const near = dirS[i] < 0;
        if (!okD(px, py, dp <= 2 ? 1.25 : 2)) continue;
        let c = r.pick(D.border);
        if (near && dp < 5 && /tree|weald|yew|fentree/.test(c[0]) && r.chance(0.75))
          c = r.pick([
            ['bush1', 0, 0.7, 1.2],
            ['rock1', 0, 0.7, 1.2],
            ['rock2', 0, 0.7, 1.1],
          ] as Sc[]);
        b.prop(c[0], px, py, r.next() * 6.28, r.range(c[2], c[3]) * (near ? 0.85 : 1), 0, {
          sway: /tree|yew|fen/.test(c[0]) ? 0.004 : 0,
        });
      }
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = x + y * w;
      if (L.solid[i]) continue;
      if (L.water[i]) {
        if (r.chance(0.09))
          b.prop('reeds1', x + r.next(), y + r.next(), r.next() * 6.28, r.range(0.8, 1.3), 0, { sway: 0.03 });
        continue;
      }
      const px = x + r.next(),
        py = y + r.next();
      const pave = L.splat[(x * 2 + y * 2 * w * 2) * 4 + 1] / 255;
      const dn = b.n.fbm(x * 0.12 + 5, y * 0.12 + 50, 3);
      if (r.chance(D.grassD * 2.2 * clamp((dn - 0.33) * 2.6, 0, 1) * (1 - pave * 0.95))) {
        const n = z.style === 'moor' || z.style === 'forest' ? 2 : 1;
        for (let q = 0; q < n; q++) {
          const c = r.pick(D.grass);
          b.prop(c[0], x + r.next(), y + r.next(), r.next() * 6.28, r.range(c[2], c[3]), 0, {
            sway: c[0].startsWith('rock') ? 0 : 0.05,
          });
        }
      }
      if (b.kept(px, py) || inPoi(px, py, 0.5)) continue;
      if (r.chance(D.bigD * (0.4 + dn * 1.4))) {
        const c = r.pick(D.big),
          s = r.range(c[2], c[3]);
        if (b.free(px, py, c[1] * s + 0.9) && okD(px, py, 2.6))
          b.prop(c[0], px, py, r.next() * 6.28, s, c[1] * s, { sway: /tree|yew|weald/.test(c[0]) ? 0.003 : 0 });
      } else if (r.chance(D.smallD)) {
        const c = r.pick(D.small),
          s = r.range(c[2], c[3]);
        if (c[1] === 0 || b.free(px, py, 0.9)) b.prop(c[0], px, py, r.next() * 6.28, s, c[1] * s);
      }
    }
  if (z.style === 'church') {
    // rows of headstones
    for (let y = 6; y < h - 6; y += 3)
      for (let x = 6; x < w - 6; x += 2) {
        if (b.n.fbm(x * 0.06 + 9, y * 0.06 + 9, 2) < 0.46) continue;
        const px = x + r.range(-0.25, 0.25),
          py = y + r.range(-0.2, 0.2);
        if (r.chance(0.25) || b.kept(px, py) || inPoi(px, py, 0) || !b.free(px, py, 0.8)) continue;
        if (r.chance(0.045)) b.grave(px, py + 0.6, 0);
        else if (r.chance(0.02)) b.epitaph(px, py, 0);
        else
          b.prop(
            r.pick(['grave1', 'grave2', 'grave3', 'grave4', 'cross1']),
            px,
            py,
            r.range(-0.18, 0.18),
            r.range(0.8, 1.1),
            0.28,
          );
      }
  }
  if (z.style === 'mine') {
    for (let i = 6; i < road.length - 6; i += 7) {
      const p = road[i],
        q = road[i + 1];
      const a = facing(q.x - p.x, q.y - p.y);
      b.prop('timber1', p.x, p.y, a, 1);
      if (r.chance(0.7)) b.light(p.x, p.y, 2.2, 6.5, [1.8, 1.05, 0.42]);
    }
    for (let i = 3; i < road.length - 3; i++) {
      const p = road[i],
        q = road[i + 1];
      if (i % 2 === 0) b.prop('rail1', p.x, p.y, facing(q.x - p.x, q.y - p.y), 1);
    }
    for (let i = 0; i < 3; i++) {
      const p = road[r.int(10, road.length - 10)];
      const s = b.spot(p.x, p.y, 2, 0.8);
      if (s) b.prop('minecart1', s.x, s.y, r.next() * 6.28, 1, 0.7);
    }
  }
  if (cave)
    for (const br of branches)
      for (let i = 8; i < br.length; i += 14) {
        const s = b.spot(br[i].x, br[i].y, 1.7, 0.3);
        if (s)
          b.torch(
            s.x,
            s.y,
            z.style === 'mine' ? 'lantern1' : 'candles1',
            z.style === 'mine' ? [1.8, 1.05, 0.42] : [1.6, 0.85, 0.35],
            6.5,
          );
      }
  if (z.style === 'cave')
    for (let i = 12; i < road.length; i += 15) {
      const s = b.spot(road[i].x, road[i].y, 2.2, 0.3);
      if (s) b.torch(s.x, s.y, 'candles1', [1.6, 0.85, 0.35], 6.5);
    }
  if (!cave)
    for (let i = 16; i < road.length - 4; i += r.int(15, 22)) {
      const s = b.spot(road[i].x, road[i].y, 2.6, 0.4);
      if (s) b.torch(s.x, s.y, z.style === 'spoil' ? 'lantern1' : 'torch1');
    }
  // things to click on
  const roam = (min: number): P | null => {
    for (let t = 0; t < 80; t++) {
      const x = r.range(4, w - 4),
        y = r.range(4, h - 4);
      if (!L.open(Math.floor(x), Math.floor(y)) || b.kept(x, y) || inPoi(x, y, 0) || !b.free(x, y, 1.1)) continue;
      if (Math.hypot(x - L.entry.x, y - L.entry.y) < min) continue;
      return { x, y };
    }
    return null;
  };
  for (let i = 0; i < (z.style === 'church' ? 4 : cave ? 4 : 6); i++) {
    const p = roam(12);
    if (p) b.grave(p.x, p.y, r.pick([0, 0.78, 1.57]));
  }
  for (let i = 0; i < 6; i++) {
    const p = roam(8);
    if (p) b.urns(p.x, p.y, r.int(1, 3));
  }
  for (let i = 0; i < 2; i++) {
    const p = roam(15);
    if (p) b.shrine(p.x, p.y);
  }
  if (z.style !== 'cave' && z.style !== 'mine')
    for (let i = 0; i < 2; i++) {
      const p = roam(8);
      if (p) b.epitaph(p.x, p.y);
    }
  if (z.side && !deep) frost(b, road, seed);
  if (z.id === 'shaft2') gilt(b, road, seed);
  spawnPacks(
    b,
    z,
    L.entry,
    pois.filter(p => p.k !== 'arena'),
    L.arena,
  );
  if (!deep) stage(b, z, seed, road, pois);
  return b.finish();
}

function spawnPacks(
  b: Builder,
  z: ZoneDef,
  entry: P,
  avoid: { x: number; y: number; r: number }[],
  arena: Level['arena'],
) {
  const { L, r } = b;
  const pts: P[] = [];
  let tries = 0;
  const minE = z.kind === 'rooms' ? 12 : 16;
  let elites = 0;
  let sep = 8.5;
  while (pts.length < z.packs && tries++ < 2600) {
    if (tries % 500 === 0) sep *= 0.8;
    const x = r.range(4, L.w - 4),
      y = r.range(4, L.h - 4);
    if (!L.open(Math.floor(x), Math.floor(y)) || !b.free(x, y, 0.8)) continue;
    if (Math.hypot(x - entry.x, y - entry.y) < minE) continue;
    if (arena && Math.hypot(x - arena.x, y - arena.y) < arena.r + 5) continue;
    if (L.waypoint && Math.hypot(x - L.waypoint.x, y - L.waypoint.y) < 7) continue;
    if (pts.some(p => Math.hypot(p.x - x, p.y - y) < sep) || avoid.some(p => Math.hypot(p.x - x, p.y - y) < p.r + 1))
      continue;
    pts.push({ x, y });
    const roll = r.next();
    const rank = roll < 0.07 || (pts.length > z.packs - 2 && elites < 2) ? 2 : roll < 0.15 ? 1 : 0;
    if (rank) elites++;
    b.pack(r.weighted(z.mobs, m => m[1])[0], x, y, rank as 0 | 1 | 2);
  }
  if (!z.spare) return;
  const [def, n] = z.spare,
    own = new Set(L.spawns.filter(s => s.def === def && s.rank === 0).map(s => s.group)),
    out = new Set([...own].slice(-n));
  L.spawns = L.spawns.filter(s => !out.has(s.group));
}

/** Set pieces. */
function poi(b: Builder, x: number, y: number, k: string, rad: number) {
  const { r, L, z } = b;
  const mob = () => r.weighted(z.mobs, m => m[1])[0];
  const ring = (
    n: number,
    d: number,
    f: (x: number, y: number, a: number, i: number) => void,
    a0 = r.next() * 6.28,
  ) => {
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283;
      f(x + Math.sin(a) * d, y + Math.cos(a) * d, a, i);
    }
  };
  switch (k) {
    case 'gallows':
      L.paint(1, x, y, 5, 0.9);
      b.prop('gallows1', x, y, 0.4, 1.1, 0.5);
      b.prop('gallows1', x + 3.6, y - 3, 1.1, 1, 0.5);
      b.torch(x - 2.4, y + 2.2);
      b.prop('bones1', x + 1.5, y + 1.4, 1, 1);
      b.pack('crow', x + 2, y + 2, 0);
      b.pack(mob(), x - 1, y - 2.5, 2);
      b.grave(x - 3.6, y - 1.4, 0.78, true);
      break;
    case 'stones':
      L.paint(2, x, y, 6, 0.8);
      ring(7, 4.6, (a, c, t) =>
        b.prop(r.pick(['standing1', 'standing2']), a, c, t + r.range(-0.3, 0.3), r.range(0.9, 1.2), 0.42),
      );
      b.shrine(x, y);
      b.light(x, y, 0.8, 6, [0.5, 1.2, 1.5]);
      b.pack(mob(), x + 2, y + 2.4, 1);
      break;
    case 'ruin':
      L.paint(3, x, y, 6, 0.9);
      for (const [dx, dy, a, m] of [
        [-4, 0, 1.57, 'wallruin1'],
        [-4, -2.4, 1.57, 'wallruin2'],
        [-2.6, -4, 0, 'wallruin1'],
        [0, -4, 0, 'wallruin3'],
        [2.6, -4, 0, 'wallruin2'],
        [4, -2.4, 1.57, 'wallruin3'],
      ] as [number, number, number, string][]) {
        b.prop(m, x + dx, y + dy, a, 1, 0);
        b.col.push(
          [x + dx, y + dy, 0.8],
          [x + dx + Math.cos(a) * 0.9, y + dy - Math.sin(a) * 0.9, 0.5],
          [x + dx - Math.cos(a) * 0.9, y + dy + Math.sin(a) * 0.9, 0.5],
        );
      }
      b.chest(x - 2.4, y - 2.4, 0.78, r.chance(0.4));
      b.torch(x + 2.5, y - 2.6);
      b.pack(mob(), x, y + 0.6, 2);
      b.urns(x + 1, y - 2.8, 2);
      break;
    case 'camp':
      L.paint(1, x, y, 5.5, 0.9);
      b.prop('bonfire1', x, y, 0, 1, 0.8, { glow: 1 });
      b.light(x, y, 0.9, 10, [2.8, 1.35, 0.45]);
      b.prop('tent1', x - 3, y - 2.6, 0.9, 1, 1.1);
      b.prop('tent1', x + 2.8, y - 3, -0.4, 1, 1.1);
      b.chest(x - 0.4, y - 3.6, 0, false);
      b.pack(z.act === 1 ? 'chandler' : mob(), x + 1.8, y + 1.6, z.act === 1 ? 0 : 2);
      b.urns(x + 3.6, y + 1, 2);
      if (z.act > 1) b.pack(mob(), x - 2, y + 2, 0);
      break;
    case 'cart':
      b.prop('cart1', x, y, r.next() * 6.28, 1, 1.1);
      b.urns(x + 2, y + 1, 3);
      b.pack(mob(), x - 2.4, y + 1.4, 0);
      b.prop('bones1', x + 1.4, y - 1.2, 0, 1.1);
      b.chest(x - 1.6, y - 1.8, 0.4);
      break;
    case 'plot':
      L.paint(1, x, y, 5, 0.6);
      for (let i = -2; i <= 2; i++)
        for (let j = -1; j <= 1; j++) {
          const px = x + i * 1.9 + r.range(-0.15, 0.15),
            py = y + j * 2.7;
          if (r.chance(0.2)) continue;
          if ((i + j + 9) % 4 === 0) b.grave(px, py, 0, r.chance(0.2));
          else
            b.prop(
              r.pick(['grave1', 'grave2', 'grave3', 'grave4', 'cross1']),
              px,
              py - 0.4,
              r.range(-0.15, 0.15),
              1,
              0.28,
            );
        }
      ring(4, 5.8, (a, c) => b.prop('candles1', a, c, 0, 1, 0.2, { glow: 1 }));
      b.light(x, y, 0.8, 7, [1.2, 0.65, 0.28]);
      b.pack(z.act === 1 ? 'gravewoken' : mob(), x, y + 4.6, 0, undefined, false);
      break;
    case 'mausoleum':
      L.paint(3, x, y, 6, 0.9);
      b.prop('mausoleum1', x, y - 2, 0, 1, 2.1);
      b.chest(x + 2.9, y - 0.2, 0.3, true);
      b.torch(x - 2.4, y + 1.2);
      b.torch(x + 2.4, y + 1.4);
      b.pack('marrowman', x, y + 2.6, 2);
      b.prop('angel1', x - 4.2, y - 0.6, 0.6, 1, 0.5);
      break;
    case 'angel':
      L.paint(3, x, y, 4, 0.8);
      b.prop('angel1', x, y, 0.78, 1.35, 0.7);
      ring(5, 3.4, (a, c, t) => b.prop('candles1', a, c, t, 1, 0.2, { glow: 1 }));
      b.light(x, y, 1.2, 7.5, [1.5, 0.85, 0.35]);
      b.pack('mourner', x + 2.2, y + 2.8, 1);
      b.epitaph(x + 1.6, y + 1.6);
      break;
    case 'bell':
      L.paint(3, x, y, 7, 0.9);
      b.obj({
        kind: 'bigbell',
        x,
        y,
        a: 0.78,
        model: 'belltower',
        r: 1.4,
        blocks: true,
        name: 'The Dawn Bell',
        data: {},
        light: [1.4, 0.9, 0.4, 6],
      });
      ring(6, 6.6, (a, c, t) => (r.chance(0.5) ? b.torch(a, c) : b.prop('angel1', a, c, t + 3.14, 0.9, 0.45)));
      b.hold(x, y, 5);
      break;
    case 'nest':
      L.paint(3, x, y, 4.5, 1);
      b.prop('skulls1', x, y - 1.6, 0, 1.4, 0.5);
      b.prop('bones1', x + 1.4, y, 1, 1.3);
      b.grave(x - 1.6, y + 0.6, 0.78);
      b.pack(mob(), x, y + 1, r.chance(0.6) ? 2 : 1);
      b.light(x, y, 0.5, 6, [1.5, 0.6, 0.2]);
      break;
    case 'hoard':
      b.chest(x, y - 1.8, 0, true);
      b.torch(x - 1.8, y - 1.4, 'candles1');
      b.torch(x + 1.8, y - 1.4, 'candles1');
      b.pack(mob(), x, y + 1.4, 2);
      b.urns(x + 2.2, y + 0.6, 3);
      break;
    case 'cocoon':
      L.paint(2, x, y, 5, 1);
      b.obj({
        kind: 'cocoon',
        x,
        y,
        a: 0,
        model: 'cocoon1',
        r: 0.8,
        blocks: true,
        name: 'Moth cocoon',
        data: {},
        light: [0.8, 1.3, 0.5, 6],
      });
      ring(4, 3.6, (a, c, t) => b.prop('weald2', a, c, t, 0.9, 0.5));
      b.pack('lampmoth', x + 1.8, y + 1.8, 1);
      b.pack('lampmoth', x - 1.8, y + 1.2, 0);
      break;
    case 'grove':
      L.paint(2, x, y, 6, 0.9);
      b.prop('weald1', x, y, 0, 1.7, 1.1);
      ring(8, 2.4, (a, c) => b.prop('mush1', a, c, r.next() * 6, r.range(1, 1.7)));
      b.light(x, y, 0.6, 7, [0.4, 1.2, 0.9]);
      b.pack('bramblekin', x + 2.8, y + 2, 2);
      b.chest(x + 1.2, y - 2.6, 0.2, true);
      break;
    case 'wreck':
      b.prop('boat1', x, y, r.next() * 6.28, 1, 1.4);
      b.chest(x + 2.2, y + 0.4, 0.78, true);
      b.pack('fenwretch', x - 1, y + 2.6, 2);
      b.prop('posts1', x - 2.8, y - 1, 0, 1.1, 0.25);
      b.torch(x + 1.4, y - 2.2, 'lantern1');
      break;
    case 'stilts':
      b.prop('hut1', x, y - 1.4, 0.78, 1, 1.9);
      b.torch(x + 2.4, y + 1, 'lantern1');
      b.pack('flagellant', x, y + 2.2, 2);
      b.urns(x - 2.6, y + 1, 3);
      b.chest(x + 2.8, y - 1.2, 0.5);
      break;
    case 'crane':
      L.paint(1, x, y, 5.5, 0.9);
      b.prop('crane1', x, y, r.next() * 6.28, 1, 0.9);
      b.torch(x + 2.6, y + 1.8, 'lantern1');
      b.prop('coffin1', x - 2.2, y + 1.6, 0.5, 1, 0.6);
      b.pack('delver', x + 1.4, y + 3, r.chance(0.5) ? 2 : 0);
      b.urns(x - 2.8, y - 1.4, 3);
      break;
    case 'coffins':
      L.paint(1, x, y, 6, 0.8);
      for (let i = 0; i < 9; i++) {
        const px = x + ((i % 3) - 1) * 2.3,
          py = y + (Math.floor(i / 3) - 1) * 2.5;
        if (i === 4) b.chest(px, py, 0.3, true);
        else if (r.chance(0.35)) b.grave(px, py, 0.2);
        else b.prop('coffin1', px, py, r.range(-0.4, 0.4), 1, 0.55);
      }
      b.pack('cinderdead', x, y + 4.4, 2);
      break;
    case 'pit':
      L.paint(3, x, y, 5, 1);
      b.prop('goldrock1', x, y, 0, 1.6, 1.1, { glow: 1 });
      b.light(x, y, 0.6, 9, [2.4, 1.5, 0.45]);
      b.pack('sunblind', x + 2.2, y + 2.2, 1);
      b.pack('cinderdead', x - 2.2, y + 1.6, 0);
      b.chest(x + 0.4, y - 2.6, 0);
      break;
    case 'cage':
      b.obj({
        kind: 'cage',
        x,
        y,
        a: 0.78,
        model: 'cage1',
        r: 0.8,
        blocks: true,
        name: 'Miner\u2019s cage',
        data: {},
        light: [1.2, 0.8, 0.4, 4.5],
      });
      b.torch(x + 1.8, y - 1.4, 'lantern1');
      b.pack('delver', x + 1, y + 1.8, 1);
      b.pack(mob(), x - 1.4, y + 1.6, 0);
      break;
    case 'arena': {
      L.paint(3, x, y, rad, 1);
      ring(10, rad - 1.4, (a, c, t, i) => {
        if (i % 2) b.torch(a, c, 'lantern1', [2.2, 1.35, 0.45], 7);
        else b.prop('goldrock1', a, c, t, 1.1, 0.6, { glow: 1 });
      });
      break;
    }
  }
}

// ------------------------------------------------------------------ rooms and corridors
interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: string;
  cx: number;
  cy: number;
  links: number[];
  d: number;
}
function genRooms(z: ZoneDef, r: Rng, seed: number, deep = false): Level {
  const L = new Level(z.id, z.style, seed, z.w, z.h);
  const b = new Builder(L, r, z);
  const { w, h } = L;
  L.indoor = true;
  L.solid.fill(1);
  const rooms: Room[] = [];
  const sep = 4;
  const add = (x: number, y: number, rw: number, rh: number, kind = '') => {
    rooms.push({ x, y, w: rw, h: rh, kind, cx: x + rw / 2, cy: y + rh / 2, links: [], d: -1 });
  };
  if (z.boss) {
    const c = r.int(0, 3),
      s = 21;
    add(c & 1 ? w - s - 4 : 4, c & 2 ? h - s - 4 : 4, s, s, 'arena');
  }
  for (let t = 0; t < 420 && rooms.length < 15; t++) {
    const big = r.chance(0.28);
    let rw = r.int(big ? 13 : 8, big ? 18 : 12),
      rh = r.int(big ? 13 : 8, big ? 18 : 12);
    if (z.style === 'abbey' && r.chance(0.4)) {
      if (r.chance(0.5)) rw += 5;
      else rh += 5;
    }
    const x = r.int(4, w - rw - 5),
      y = r.int(4, h - rh - 5);
    if (rooms.some(q => x < q.x + q.w + sep && x + rw + sep > q.x && y < q.y + q.h + sep && y + rh + sep > q.y))
      continue;
    add(x, y, rw, rh);
  }
  const carve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = Math.max(2, y0); y < Math.min(h - 2, y1); y++)
      for (let x = Math.max(2, x0); x < Math.min(w - 2, x1); x++) L.solid[x + y * w] = 0;
  };
  // minimum spanning tree plus a few loops
  const edges: [number, number, number][] = [];
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++)
      edges.push([
        i,
        j,
        Math.hypot(rooms[i].cx - rooms[j].cx, rooms[i].cy - rooms[j].cy) +
          (rooms[i].kind === 'arena' || rooms[j].kind === 'arena' ? 8 : 0),
      ]);
  edges.sort((a, c) => a[2] - c[2]);
  const par = rooms.map((_, i) => i);
  const find = (i: number): number => (par[i] === i ? i : (par[i] = find(par[i])));
  const used: [number, number][] = [];
  let loops = 3;
  for (const [i, j, d] of edges) {
    if (find(i) !== find(j)) {
      par[find(i)] = find(j);
      used.push([i, j]);
    } else if (loops > 0 && d < 26 && rooms[i].kind !== 'arena' && rooms[j].kind !== 'arena' && r.chance(0.35)) {
      loops--;
      used.push([i, j]);
    }
  }
  const cors: P[][] = [];
  for (const [i, j] of used) {
    const A = rooms[i],
      C = rooms[j];
    A.links.push(j);
    C.links.push(i);
    const ax = Math.floor(A.cx),
      ay = Math.floor(A.cy),
      cx = Math.floor(C.cx),
      cy = Math.floor(C.cy);
    const W = z.style === 'abbey' || r.chance(0.35) ? 2 : 1;
    const hf = r.chance(0.5);
    const mx = hf ? cx : ax,
      my = hf ? ay : cy;
    carve(Math.min(ax, mx) - W, Math.min(ay, my) - W, Math.max(ax, mx) + W + 1, Math.max(ay, my) + W + 1);
    carve(Math.min(cx, mx) - W, Math.min(cy, my) - W, Math.max(cx, mx) + W + 1, Math.max(cy, my) + W + 1);
    const line: P[] = [];
    const seg = (x0: number, y0: number, x1: number, y1: number) => {
      const n = Math.max(1, Math.abs(x1 - x0) + Math.abs(y1 - y0));
      for (let q = 0; q <= n; q++) line.push({ x: x0 + ((x1 - x0) * q) / n + 0.5, y: y0 + ((y1 - y0) * q) / n + 0.5 });
    };
    seg(ax, ay, mx, my);
    seg(mx, my, cx, cy);
    cors.push(line);
    for (const p of line) b.hold(p.x, p.y, 1.3);
  }
  for (const q of rooms) {
    carve(q.x, q.y, q.x + q.w, q.y + q.h);
    if (q.kind !== 'arena' && r.chance(0.3) && q.w > 9 && q.h > 9) {
      const c = r.int(2, 3);
      for (const [x, y] of [
        [q.x, q.y],
        [q.x + q.w - c, q.y],
        [q.x, q.y + q.h - c],
        [q.x + q.w - c, q.y + q.h - c],
      ])
        for (let a = 0; a < c; a++)
          for (let e = 0; e < c; e++) {
            const i = x + a + (y + e) * w;
            if (!b.keep[i]) L.solid[i] = 1;
          }
    }
  }
  // distances from goal
  const goal = z.boss
    ? 0
    : (() => {
        let bi = 0,
          bd = -1;
        rooms.forEach((q, i) => {
          const d = Math.max(Math.abs(q.cx - w / 2), Math.abs(q.cy - h / 2));
          if (d > bd) {
            bd = d;
            bi = i;
          }
        });
        return bi;
      })();
  const qu = [goal];
  rooms[goal].d = 0;
  while (qu.length) {
    const i = qu.shift()!;
    for (const j of rooms[i].links)
      if (rooms[j].d < 0) {
        rooms[j].d = rooms[i].d + 1;
        qu.push(j);
      }
  }
  let start = goal;
  rooms.forEach((q, i) => {
    if (q.d > rooms[start].d) start = i;
  });
  const S = rooms[start],
    G = rooms[goal];
  S.kind = 'start';
  if (!z.boss) G.kind = 'goal';
  // ground
  for (let y = 0; y < h * 2; y++)
    for (let x = 0; x < w * 2; x++) {
      const i = (x + y * w * 2) * 4;
      L.splat[i + 2] = clamp((b.n.fbm(x * 0.07 + 7, y * 0.07 + 3, 4) - 0.5) * 7, 0, 1) * 255;
      L.splat[i + 3] =
        z.style === 'barrow' ? 0 : clamp((b.n.fbm(x * 0.06 + 77, y * 0.06 + 33, 3) - 0.6) * 9, 0, 1) * 255;
    }
  for (const l of cors) for (const p of l) L.paint(1, p.x, p.y, 1.6, 0.75, 0.8);
  // entry and exits sit against the up-screen walls so the camera sees them
  L.entry = { x: S.cx, y: S.cy, a: 0.78 };
  const stair = (q: Room, to: string, label: string, back: boolean) => {
    const x = q.x + q.w / 2,
      y = q.y + 1.2;
    b.hold(x, y + 1, 2.2);
    L.exits.push({ x, y, a: 0, to, label, back });
    return { x, y: y + 2, a: 0 };
  };
  if (z.prev && !deep) {
    const p = stair(S, z.prev, ZONES[z.prev]?.name ?? 'Up', true);
    L.entry = p;
  }
  b.hold(L.entry.x, L.entry.y, 2);
  if (z.boss) {
    L.arena = { x: G.cx, y: G.cy, r: 9.5 };
    L.exits.push({ x: G.cx, y: G.y + 1.2, a: 0, to: z.next ?? 'deep', label: ZONES[z.next ?? '']?.name ?? 'Deeper' });
    L.backEntry = { x: G.cx, y: G.y + 4, a: 0 };
  } else if (z.next) {
    L.backEntry = stair(G, z.next, ZONES[z.next]?.name ?? 'Deeper', false);
  }
  if (z.wp) {
    const mid =
      rooms.filter(q => !q.kind && q.d > 0).sort((a, c) => Math.abs(a.d - S.d * 0.5) - Math.abs(c.d - S.d * 0.5))[0] ??
      S;
    const p = b.spot(mid.cx, mid.cy, 2.6, 0.9) ?? { x: mid.cx, y: mid.cy };
    mid.kind = 'way';
    L.waypoint = p;
    b.obj({
      kind: 'waypoint',
      x: p.x,
      y: p.y,
      a: 0.78,
      model: 'bellshrine',
      r: 0.8,
      blocks: true,
      name: 'Bell-shrine',
      light: [1.1, 0.8, 0.45, 5],
    });
  }
  const kinds =
    z.style === 'crypt'
      ? ['hall', 'tombs', 'ossuary', 'chapel', 'store', 'tombs', 'ossuary']
      : z.style === 'abbey'
        ? ['hall', 'chapel', 'library', 'flooded', 'hall', 'store', 'flooded']
        : ['hall', 'sunken', 'tombs', 'hall', 'sunken', 'store', 'chapel'];
  let ki = r.int(0, 6);
  for (const q of rooms) if (!q.kind) q.kind = kinds[ki++ % kinds.length];
  for (const q of rooms) roomDecor(b, q, z.style);
  L.rooms = rooms.map(q => ({ x: q.x, y: q.y, w: q.w, h: q.h, kind: q.kind }));
  if (z.quest === 'tenebrae') {
    const c = rooms.filter(q => !['start', 'goal', 'arena', 'way'].includes(q.kind));
    r.shuffle(c);
    for (let i = 0; i < 5; i++) {
      const q = c[i % c.length];
      const p = b.spot(q.cx, q.cy, 1.6 + i * 0.2, 0.6) ?? { x: q.cx, y: q.cy };
      b.obj({
        kind: 'tenebrae',
        x: p.x,
        y: p.y,
        a: 0,
        model: 'candelabrum1',
        r: 0.4,
        blocks: true,
        name: 'Tenebrae candle',
        data: { i },
        light: [1.8, 1.6, 2.4, 6],
      });
    }
  }
  // corridor lights along walls
  for (const l of cors)
    for (let i = 9; i < l.length - 6; i += 12) {
      const p = l[i];
      for (const [dx, dy] of [
        [-2.4, 0],
        [0, -2.4],
        [2.4, 0],
        [0, 2.4],
      ]) {
        const x = p.x + dx,
          y = p.y + dy;
        if (b.free(x, y, 0.35) && L.isSolid(Math.floor(x + Math.sign(dx)), Math.floor(y + Math.sign(dy)))) {
          b.torch(
            x,
            y,
            z.style === 'barrow' ? 'brazier1' : 'candles1',
            z.style === 'barrow' ? [2.2, 1.3, 0.4] : [1.7, 0.9, 0.36],
            7,
          );
          break;
        }
      }
    }
  // scatter
  const sm: Sc[] =
    z.style === 'crypt'
      ? [
          ['bones1', 0, 0.7, 1.2],
          ['skulls1', 0, 0.6, 1],
          ['rock3', 0, 0.5, 1],
        ]
      : z.style === 'abbey'
        ? [
            ['rock3', 0, 0.5, 1],
            ['bones1', 0, 0.7, 1.1],
            ['reeds1', 0, 0.5, 0.8],
          ]
        : [
            ['rock3', 0, 0.5, 1.1],
            ['goldrock1', 0, 0.25, 0.45],
            ['bones1', 0, 0.7, 1.1],
          ];
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      if (!L.open(x, y)) continue;
      let nw = 0;
      for (const [a, c] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (L.isSolid(x + a, y + c)) nw++;
      if (r.chance(nw ? 0.1 : 0.022)) {
        const c = r.pick(sm);
        b.prop(c[0], x + r.next(), y + r.next(), r.next() * 6.28, r.range(c[2], c[3]));
      }
    }
  if (z.id === 'ossuary1') ward(b, G, seed);
  if (z.id === 'abbey1') rule(b, S);
  if (z.id === 'barrow2') graveside(b);
  spawnPacks(b, z, L.entry, [], L.arena);
  if (!deep) {
    // the way through: from room to room, each one nearer the goal than the last
    const way: P[] = [];
    for (let i = start; i !== goal;) {
      const j = rooms[i].links.find(q => rooms[q].d === rooms[i].d - 1);
      if (j === undefined) break;
      const c = used.findIndex(([p, q]) => (p === i && q === j) || (p === j && q === i)),
        line = used[c][0] === i ? cors[c] : [...cors[c]].reverse();
      for (const p of line)
        if (!way.length || Math.hypot(way[way.length - 1].x - p.x, way[way.length - 1].y - p.y) > 0.4) way.push(p);
      i = j;
    }
    if (way.length > 20) stage(b, z, seed, way, []);
    // no room for it there: anywhere else, then
    if (!L.scenes.length) stage(b, z, seed, cors.flat(), []);
  }
  return b.finish();
}
function roomDecor(b: Builder, q: Room, style: string) {
  const { r, L } = b;
  const pil = style === 'crypt' ? 'pillar1' : style === 'abbey' ? 'pillar2' : 'pillar3';
  const tc: [number, number, number] =
    style === 'barrow' ? [2.3, 1.35, 0.42] : style === 'abbey' ? [1.5, 1.15, 0.7] : [2, 1, 0.38];
  const tk = style === 'barrow' ? 'brazier1' : 'torch1';
  const T = (x: number, y: number) => {
    if (b.free(x, y, 0.4) && !b.kept(x, y)) b.torch(x, y, tk, tc, 7.5);
  };
  const cols = (dx: number, dy: number, m = 2.6) => {
    for (let x = q.x + m; x <= q.x + q.w - m + 0.01; x += dx)
      for (let y = q.y + m; y <= q.y + q.h - m + 0.01; y += dy)
        if (!b.kept(x, y) && b.free(x, y, 0.7)) b.prop(pil, x, y, 0, 1, 0.55);
  };
  const corner = () => {
    for (const [x, y] of [
      [q.x + 1.1, q.y + 1.1],
      [q.x + q.w - 1.1, q.y + 1.1],
      [q.x + 1.1, q.y + q.h - 1.1],
      [q.x + q.w - 1.1, q.y + q.h - 1.1],
    ])
      T(x, y);
  };
  switch (q.kind) {
    case 'hall':
      cols(
        (q.w - 5.2) / Math.max(1, Math.round((q.w - 5.2) / 4.5)),
        (q.h - 5.2) / Math.max(1, Math.round((q.h - 5.2) / 4.5)),
      );
      corner();
      L.paint(1, q.cx, q.cy, Math.min(q.w, q.h) * 0.45, 0.7, 0.4);
      if (r.chance(0.5)) b.urns(q.x + 2, q.y + 2, 2);
      break;
    case 'tombs':
      for (let x = q.x + 2.4; x < q.x + q.w - 1.6; x += 3.4)
        for (let y = q.y + 2.4; y < q.y + q.h - 1.6; y += 3.8) {
          if (b.kept(x, y) || !b.free(x, y, 1.1)) continue;
          if (r.chance(0.3))
            b.obj({
              kind: 'grave',
              x,
              y,
              a: 0,
              model: 'sarco1',
              r: 0.9,
              blocks: true,
              name: 'Sarcophagus',
              data: { good: r.chance(0.15), warm: r.chance(0.35), sarco: true },
            });
          else b.prop('sarco1', x, y, 0, 1, 0.8);
        }
      corner();
      if (r.chance(0.4)) b.epitaph(q.x + 1.4, q.y + q.h / 2, 0.78);
      break;
    case 'ossuary':
      L.paint(2, q.cx, q.cy, 5, 1);
      for (let i = 0; i < 5; i++) {
        const s = b.spot(q.cx, q.cy, r.range(1, Math.min(q.w, q.h) / 2 - 1.5), 0.8);
        if (s && !b.kept(s.x, s.y)) b.prop('skulls1', s.x, s.y, r.next() * 6.28, r.range(1, 1.6), 0.6);
      }
      for (const y of [q.y + 0.8])
        for (let x = q.x + 1.4; x < q.x + q.w - 1; x += 2.1)
          if (!b.kept(x, y) && b.free(x, y, 0.4)) b.prop('candles1', x, y, 0, 1, 0.2, { glow: 1 });
      b.light(q.cx, q.y + 1.5, 1, 7, [1.6, 0.85, 0.35]);
      if (r.chance(0.6)) {
        const s = b.spot(q.cx, q.cy, 2.4, 0.8);
        if (s) b.chest(s.x, s.y, 0.78, r.chance(0.3));
      }
      break;
    case 'chapel':
      if (!b.kept(q.cx, q.y + 1.6)) b.prop('altar1', q.cx, q.y + 1.6, 0, 1, 1);
      T(q.cx - 2, q.y + 1.4);
      T(q.cx + 2, q.y + 1.4);
      for (let y = q.y + 4.4; y < q.y + q.h - 1.5; y += 1.9)
        for (const dx of [-2.3, 2.3])
          if (!b.kept(q.cx + dx, y) && b.free(q.cx + dx, y, 0.9)) b.prop('pew1', q.cx + dx, y, 0, 1, 0.6);
      {
        const s = b.spot(q.x + 2, q.cy, 0.5, 0.8);
        if (s) b.shrine(s.x, s.y);
      }
      corner();
      L.paint(1, q.cx, q.cy, 3, 0.8);
      break;
    case 'library':
      for (let y = q.y + 1; y < q.y + q.h - 2; y += 3.4)
        for (let x = q.x + 1.6; x < q.x + q.w - 1; x += 2.1)
          if (!b.kept(x, y) && b.free(x, y, 0.8) && r.chance(0.85)) {
            b.prop('shelf1', x, y, 0, 1, 0.8);
          }
      corner();
      {
        const s = b.spot(q.cx, q.cy, 1.5, 0.8);
        if (s)
          b.obj({
            kind: 'tome',
            x: s.x,
            y: s.y,
            a: 0.78,
            model: 'lectern1',
            r: 0.45,
            blocks: true,
            name: 'Open book',
            data: { i: r.int(0, 999) },
            light: [1, 0.8, 0.5, 4],
          });
      }
      break;
    case 'flooded':
      for (let y = q.y + 3; y < q.y + q.h - 3; y++)
        for (let x = q.x + 3; x < q.x + q.w - 3; x++) {
          const i = x + y * L.w;
          if (!b.keep[i] && b.n.fbm(x * 0.2, y * 0.2, 2) > 0.3) L.water[i] = 1;
        }
      for (let y = q.y + 2; y < q.y + q.h - 1; y++)
        for (let x = q.x + 2; x < q.x + q.w - 1; x++) {
          let wn = 0;
          for (const [a, c] of [
            [0, 0],
            [-1, 0],
            [0, -1],
            [-1, -1],
          ])
            if (L.in(x + a, y + c) && L.water[x + a + (y + c) * L.w]) wn++;
          if (wn) L.height[x + y * (L.w + 1)] = -0.45;
        }
      corner();
      if (r.chance(0.6)) b.chest(q.x + 1.6, q.y + 1.6, 0.78);
      break;
    case 'store':
      b.urns(q.x + 2.2, q.y + 2.2, 4);
      b.urns(q.x + q.w - 2.2, q.y + 2.2, 4);
      b.urns(q.x + 2.2, q.y + q.h - 2.4, 3);
      b.chest(q.cx, q.y + 1.4, 0, r.chance(0.35));
      corner();
      break;
    case 'sunken': {
      const n = r.int(3, 5);
      for (let i = 0; i < n; i++) {
        let x = r.range(q.x + 2, q.x + q.w - 2),
          y = r.range(q.y + 2, q.y + q.h - 2),
          a = r.next() * 6.28;
        for (let k = 0; k < 9; k++) {
          L.paint(3, x, y, 0.55, 1, 0.8);
          a += r.range(-0.6, 0.6);
          x += Math.cos(a) * 0.6;
          y += Math.sin(a) * 0.6;
        }
        b.light(clamp(x, q.x + 1, q.x + q.w - 1), clamp(y, q.y + 1, q.y + q.h - 1), 0.2, 6, [1.7, 1.05, 0.3], 0.4);
      }
      if (r.chance(0.6)) cols(5, 5, 2.8);
      if (r.chance(0.5)) {
        const s = b.spot(q.cx, q.cy, 1.5, 0.8);
        if (s) b.prop('goldrock1', s.x, s.y, 0, 1.1, 0.6, { glow: 1 });
      }
      corner();
      break;
    }
    case 'arena':
      L.paint(1, q.cx, q.cy, 9, 0.9, 0.3);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + 0.39;
        const x = q.cx + Math.sin(a) * 8.6,
          y = q.cy + Math.cos(a) * 8.6;
        if (b.kept(x, y) || !b.free(x, y, 0.6)) continue;
        b.prop(pil, x, y, 0, 1.15, 0.6);
      }
      for (const [x, y] of [
        [q.x + 1.4, q.y + 1.4],
        [q.x + q.w - 1.4, q.y + 1.4],
        [q.x + 1.4, q.y + q.h - 1.4],
        [q.x + q.w - 1.4, q.y + q.h - 1.4],
      ])
        b.torch(x, y, tk, tc, 9);
      if (style === 'barrow') {
        L.paint(3, q.cx, q.cy, 3.4, 1, 0.5);
        b.light(q.cx, q.cy, 0.2, 9, [2.2, 1.4, 0.4], 0.4);
      }
      break;
    case 'goal':
    case 'start':
    case 'way':
      corner();
      if (q.kind === 'goal') cols(5.5, 5.5, 2.8);
      break;
  }
}

// ------------------------------------------------------------------ the town, laid out by hand
function genTown(r: Rng, seed: number): Level {
  const z = ZONES.lanthorn;
  const L = new Level('lanthorn', 'town', seed, z.w, z.h);
  const b = new Builder(L, r, z);
  const { w, h } = L;
  const cx = 32,
    cy = 32;
  L.solid.fill(1);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d < 20 + b.n.fbm(x * 0.15, y * 0.15, 2) * 2) L.solid[x + y * w] = 0;
    }
  for (let x = 46; x < 60; x++) for (let y = 29; y < 36; y++) L.solid[x + y * w] = 0;
  for (let y = 0; y <= h; y++)
    for (let x = 0; x <= w; x++) {
      const d = Math.hypot(x - cx, y - cy);
      let v = (b.n.fbm(x * 0.12, y * 0.12, 3) - 0.5) * 0.3 * clamp((d - 8) / 8, 0, 1);
      if (d > 21 && !(x > 44 && y > 27 && y < 38)) v += (x + y < cx + cy ? 1.2 : -0.4) * clamp((d - 21) / 4, 0, 1);
      L.height[x + y * (w + 1)] = v;
    }
  L.paint(1, cx, cy, 9, 1, 0.35);
  for (let i = 0; i < 28; i++) L.paint(1, cx + i, cy + 0.6 + Math.sin(i * 0.3) * 0.4, 2.2, 1, 0.5);
  const road = (x1: number, y1: number) => {
    const n = Math.ceil(Math.hypot(x1 - cx, y1 - cy));
    for (let i = 0; i <= n; i++)
      L.paint(
        1,
        cx + ((x1 - cx) * i) / n + r.range(-0.3, 0.3),
        cy + ((y1 - cy) * i) / n + r.range(-0.3, 0.3),
        1.6,
        0.9,
        0.6,
      );
  };
  road(20, 24);
  road(26, 45);
  road(40, 20);
  road(43, 44);
  road(18, 36);
  for (let y = 0; y < h * 2; y++)
    for (let x = 0; x < w * 2; x++) {
      const i = (x + y * w * 2) * 4;
      L.splat[i + 2] = Math.max(L.splat[i + 2], clamp((b.n.fbm(x * 0.06, y * 0.06, 4) - 0.52) * 6, 0, 1) * 255);
    }
  b.prop('greatlamp', cx, cy, 0, 1, 1.9, { glow: 1 });
  b.light(cx, cy, 5, 24, [3.4, 1.95, 0.8], 0.5);
  b.light(cx, cy, 1.2, 9, [1.6, 0.8, 0.3]);
  const H = (m: string, x: number, y: number, a: number, rad: number, s = 1) => {
    b.prop(m, x, y, a, s, 0);
    const n = 3;
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) {
        const px = (i / n) * rad,
          py = (j / n) * rad * 0.82;
        b.col.push([x + px * Math.cos(a) + py * Math.sin(a), y - px * Math.sin(a) + py * Math.cos(a), rad * 0.3]);
      }
  };
  H('house1', 18, 20, 0.6, 2.4);
  H('house2', 26, 14, 0.15, 2.4);
  H('house3', 37, 14.5, -0.2, 2.4);
  H('house1', 14.5, 29, 1.2, 2.4);
  H('house2', 15, 39, 1.8, 2.4);
  H('house3', 46, 21, -0.7, 2.4);
  H('forge1', 41, 17.6, -0.3, 1.8);
  H('chapel1', 21.5, 47.5, 2.5, 2.6);
  H('stall1', 26.5, 41.8, 2.7, 1.3);
  H('stall2', 40.4, 41.2, -2.4, 1.3);
  H('house2', 46, 45, 3.6, 2.4);
  H('house2', 50.9, 26.1, 0, 2.4);
  // whatever the story has standing here, now or later, there is no walking through the place kept for it
  for (const s of SCENES)
    for (const p of [...(s.set ?? []), ...(s.unset ?? [])])
      if ((p.r ?? 0) >= 0.3 && p.model !== 'shutter1') {
        b.col.push([p.x, p.y, p.r!]);
        b.hold(p.x, p.y, 1.2);
      }
  const npc = (id: string, x: number, y: number) => L.spawns.push({ def: 'npc:' + id, x, y, rank: 0, group: 0 });
  npc('ysolde', 34.2, 34.6);
  npc('dunstan', 39.4, 21);
  npc('agnes', 24.2, 43.6);
  npc('thimblerig', 39, 39.6);
  npc('maud', 45, 31);
  npc('pell', 20.4, 32.4);
  b.obj({ kind: 'stash', x: 28.4, y: 27.4, a: 0.5, model: 'coffinstash', r: 0.7, blocks: true, name: 'Your coffin' });
  b.obj({
    kind: 'waypoint',
    x: 37,
    y: 27.6,
    a: 0.78,
    model: 'bellshrine',
    r: 0.8,
    blocks: true,
    name: 'Bell-shrine',
    light: [1.1, 0.8, 0.45, 5],
  });
  L.waypoint = { x: 37, y: 27.6 };
  for (const [x, y] of [
    [30, 25],
    [42, 28],
    [25, 30],
    [23, 38],
    [36, 45],
    [31, 40],
    [52, 29.6],
    [20, 26],
    [44, 38],
  ])
    b.torch(x, y, 'lamppost1', [2.1, 1.15, 0.45], 8.5);
  for (const [x, y, a] of [
    [44, 34.6, 0],
    [17, 33, 1],
    [33, 19.4, 0.3],
    [28.4, 46, 0.2],
  ])
    b.urns(x, y, a > 0.5 ? 3 : 2);
  b.prop('well1', 27, 34.6, 0, 1, 0.8);
  b.prop('cart1', 46.4, 26.4, 0.8, 1, 1.1);
  b.prop('bellheap', 42.6, 21.4, 0.4, 1, 0.8);
  for (let i = 0; i < 30; i++) {
    const a = r.next() * 6.28,
      d = r.range(13, 19);
    const x = cx + Math.cos(a) * d,
      y = cy + Math.sin(a) * d;
    if (b.free(x, y, 0.8) && !(x > 42 && Math.abs(y - 32) < 5))
      b.prop(
        r.pick(['candles1', 'crate1', 'bush1', 'grass1', 'grass2', 'rock3']),
        x,
        y,
        r.next() * 6.28,
        r.range(0.7, 1.1),
        0,
      );
  }
  for (let i = 0; i < 130; i++) {
    const a = r.next() * 6.283,
      d = r.range(22.5, 30);
    const x = cx + Math.cos(a) * d,
      y = cy + Math.sin(a) * d;
    if (!L.in(Math.floor(x), Math.floor(y)) || !L.solidAt(x, y) || (x > 42 && Math.abs(y - 32.5) < 6)) continue;
    const near = x + y > cx + cy;
    b.prop(
      near ? r.pick(['rock1', 'bush1', 'rock2']) : r.pick(['tree1', 'tree2', 'yew1', 'rock1', 'bush1']),
      x,
      y,
      r.next() * 6.28,
      r.range(0.8, 1.3),
      0,
      { sway: 0.004 },
    );
  }
  for (let a = 0; a < 6.283; a += 0.1) {
    const x = cx + Math.cos(a) * 21.4,
      y = cy + Math.sin(a) * 21.4;
    if (x > 48 && Math.abs(y - 32.5) < 4.4) continue;
    if (r.chance(0.92)) b.prop('palisade1', x, y, -a, 1);
  }
  for (let i = 0; i < 240; i++) {
    const x = r.range(12, 52),
      y = r.range(12, 52);
    if (
      L.open(Math.floor(x), Math.floor(y)) &&
      L.splat[(Math.floor(x) * 2 + Math.floor(y) * 2 * w * 2) * 4 + 1] < 60 &&
      b.free(x, y, 0.3)
    )
      b.prop(r.pick(['grass1', 'grass2']), x, y, r.next() * 6.28, r.range(0.5, 1), 0, { sway: 0.04 });
  }
  L.exits.push({ x: 57.4, y: 32.6, a: -1.57, to: 'moor', label: 'Gallowmoor' });
  L.entry = { x: 34.6, y: 36.4, a: 0.78 };
  L.backEntry = { x: 54, y: 32.6, a: -1.57 };
  return b.finish();
}

export function generate(z: ZoneDef, seed: number, deep = false): Level {
  const r = new Rng(seed);
  return z.kind === 'town'
    ? genTown(r, seed)
    : z.kind === 'rooms'
      ? genRooms(z, r, seed, deep)
      : genWild(z, r, seed, deep);
}
