import { dirX, dirY, facing } from '../core/math';
import { Rng } from '../core/rng';
import type { ZoneDef } from '../data/zones';
import type { Scene, SpawnInst } from './level';
import type { Builder } from './levelgen';
import { Nav } from './nav';

/**
 * Places that ask a question before the first blow: who first, from where, and is this a good spot to be standing in?
 *
 * Each one is laid over a finished level with dice of its own, so the map around it is the same map as before. Nothing
 * here may ever close a road: every wall has a second way through it, and the way is lit.
 */
type P = { x: number; y: number };
/** A spot seen from the road: `f` paces further along it, `s` paces to the side. */
class Frame {
  constructor(
    readonly c: P,
    readonly a: number,
    readonly k: 1 | -1,
  ) {}
  at(f: number, s: number): P {
    const { c, a, k } = this;
    return { x: c.x + dirX(a) * f + dirY(a) * s * k, y: c.y + dirY(a) * f - dirX(a) * s * k };
  }
}
interface Plan {
  id: string;
  /** Where along the road, as shares of its length. */
  from: number;
  to: number;
  /** Stretches of floor that have to be clear, as [f0, f1, s0, s1]. */
  lanes: [number, number, number, number][];
  /** Where the hero would walk if the straight way were shut. Empty when the only way out is the way in. */
  way: [number, number][];
  /** Packs camped closer than this go elsewhere. Less where there are walls between. */
  near?: number;
  /** Stands square to the walls if it can, also where the road turns. */
  square?: boolean;
  build(b: Builder, F: Frame, sc: Scene): void;
}
const WARM: [number, number, number] = [2.1, 1.05, 0.38];

/** Somebody who has been told to stand there. */
const put = (b: Builder, F: Frame, sc: Scene, def: string, f: number, s: number, o: Partial<SpawnInst> = {}) => {
  const p = F.at(f, s);
  b.L.spawns.push({ def, x: p.x, y: p.y, rank: 0, group: sc.group, scene: sc.id, ...o });
};
const wall = (b: Builder, F: Frame, s: number, m: string) => {
  const p = F.at(0, s);
  if (!b.L.open(Math.floor(p.x), Math.floor(p.y))) return;
  b.prop(m, p.x, p.y, F.a, 1, 0);
  for (const d of [-0.9, 0, 0.9]) {
    const q = F.at(0, s + d);
    b.col.push([q.x, q.y, d ? 0.5 : 0.75]);
  }
};
/** Two lines of stone with one body's width between them. */
const pinch = (b: Builder, F: Frame, m: string[]) => {
  for (const k of [1, -1])
    for (let s = 1.95; s < 9; s += 1.05) {
      const p = F.at(b.r.range(-0.15, 0.15), s * k);
      if (!b.L.open(Math.floor(p.x), Math.floor(p.y))) break;
      b.prop(b.r.pick(m), p.x, p.y, b.r.next() * 6.28, b.r.range(0.95, 1.2), 0.62);
    }
};

const PLANS: Record<string, Plan> = {
  /**
   * Gallowmoor. A sheep wall across the road, a dead man with a shield in the gap, and behind him a Chandler who lights
   * his wicklings again as fast as they are put out. Push through, go round by the stile with the torches, or stand
   * back where his light does not reach and let them come to you.
   */
  moor: {
    id: 'stile',
    from: 0.2,
    to: 0.6,
    way: [
      [-3, 6],
      [0, 6],
      [3.5, 5.5],
      [6.5, 0.5],
    ],
    lanes: [
      [-4, 7, -1.5, 1.5],
      [-3, 5, 4.7, 7.3],
      [2, 7, -2, 6.5],
    ],
    build(b, F, sc) {
      for (const s of [2.9, 8.8, 11.5, -2.9, -5.6, -8.3, -11])
        wall(b, F, s, b.r.pick(['wallruin1', 'wallruin2', 'wallruin1']));
      for (const s of [4.35, 7.65]) {
        const p = F.at(-0.7, s);
        b.torch(p.x, p.y, 'torch1', WARM, 7);
      }
      for (let f = -5; f <= 6; f += 1.2) {
        const p = F.at(f, 6 - Math.max(0, f - 2) * 0.9);
        b.L.paint(1, p.x, p.y, 1.3, 0.85, 0.7);
      }
      put(b, F, sc, 'gravewoken', 0.2, 0, {
        name: 'The Keeper of the Stile',
        post: 4.2,
        guard: 2.4,
        gear: 'wpn_shield0',
        k: 1.4,
      });
      put(b, F, sc, 'chandler', 6.4, -0.8, { post: 9.5 });
      for (const [f, s] of [
        [4.6, 1.4],
        [5.6, 2.6],
        [4.4, -1.8],
        [5.2, 0.4],
      ])
        put(b, F, sc, 'wickling', f, s);
      const c = F.at(8.2, -1.6);
      if (b.free(c.x, c.y, 0.7)) b.chest(c.x, c.y, F.a + Math.PI);
    },
  },
  /**
   * Wormsill Barrow. The gallery narrows to one body's width between two candles, and the ground past it is full.
   * They all get up at once. Two steps back, only one of them can reach you.
   */
  barrowhole: {
    id: 'neck',
    from: 0.3,
    to: 0.72,
    way: [],
    lanes: [
      [-4, 8, -1.2, 1.2],
      [3, 7.5, -2, 2],
    ],
    build(b, F, sc) {
      pinch(b, F, ['rock2', 'stalag1', 'rock2']);
      for (const k of [1, -1]) {
        const c = F.at(-0.9, 1.45 * k);
        if (b.free(c.x, c.y, 0.2)) b.torch(c.x, c.y, 'candles1', [0.95, 0.48, 0.18], 5);
      }
      const warm = F.at(6, 0);
      b.L.paint(3, warm.x, warm.y, 3, 0.8);
      b.light(warm.x, warm.y, 0.3, 4.5, [0.6, 0.26, 0.08]);
      for (const [f, s] of [
        [5, 0.9],
        [5.4, -1],
        [6.4, 1.6],
        [6.6, -1.7],
        [7.2, 0],
        [7.6, -0.9],
      ])
        put(b, F, sc, 'wickling', f, s, { dormant: true });
      for (const [f, s] of [
        [6.2, 0.2],
        [7.8, 1.1],
      ])
        put(b, F, sc, 'gravewoken', f, s, { dormant: true });
    },
  },
  /**
   * The Drowned Abbey. A Tollman in the middle of the floor and two of the Cantor's Boys behind him, singing him whole
   * again. He is slow and they are weak. Go past him to the singers, or take six steps back with him after you, out of
   * the song, and do it there.
   */
  abbey1: {
    id: 'choir',
    from: 0.12,
    to: 0.88,
    near: 8,
    square: true,
    way: [
      [-1.5, 2.1],
      [1, 2.1],
      [4, 2.1],
    ],
    lanes: [
      [-2, 6.7, -2.7, 2.7],
      [-5, 0, -1.2, 1.2],
    ],
    build(b, F, sc) {
      const c = F.at(5.6, 0);
      b.L.paint(1, c.x, c.y, 5.6, 0.9, 0.12);
      for (const s of [2.5, -2.5]) {
        const p = F.at(6.6, s);
        if (b.free(p.x, p.y, 0.25)) b.torch(p.x, p.y, 'candles1', [1.3, 1.05, 0.7], 6);
      }
      put(b, F, sc, 'tollman', 0.4, 0, { post: 9 });
      for (const s of [1.3, -1.3]) put(b, F, sc, 'cantorsboy', 6, s, { post: 1.6 });
    },
  },
  /**
   * The Shaft. One of the Gilded in the neck of the gallery, and two Pilgrims at the far end of it who look straight
   * down the middle. What they look at burns. Beside the neck they cannot see you, and he will come out as far as that.
   */
  shaft1: {
    id: 'lamp',
    from: 0.2,
    to: 0.78,
    way: [],
    lanes: [
      [-5, 9, -1.2, 1.2],
      [-4.5, -1.5, -2.7, 2.7],
    ],
    build(b, F, sc) {
      pinch(b, F, ['rock2', 'rock1', 'goldrock1']);
      const g = F.at(8.2, 0);
      b.L.paint(3, g.x, g.y, 2.2, 0.7);
      b.light(g.x, g.y, 0.8, 7, [1.5, 0.95, 0.3]);
      put(b, F, sc, 'gilded', 1.2, 0, { post: 5.5, k: 1.5 });
      for (const s of [0.75, -0.75]) put(b, F, sc, 'sunblind', 8.4, s, { post: 1.8 });
    },
  },
};

/** The scene this place gets, if it gets one, on the first stretch of road with room for it. */
export function stage(b: Builder, z: ZoneDef, seed: number, road: P[], shun: { x: number; y: number; r: number }[]) {
  const plan = PLANS[z.id];
  if (!plan) return;
  const L = b.L,
    own = b.r,
    r = new Rng(seed ^ 0x57a6e);
  // Things that can be used stay where they are: a stretch with one in the way is passed over.
  const lo = Math.floor(plan.from * road.length),
    hi = Math.floor(plan.to * road.length),
    n = hi - lo + 1,
    o = r.int(0, n - 1),
    flip = r.chance(0.5) ? 1 : -1;
  const far = [...shun, ...L.exits.map(e => ({ ...e, r: 5 })), ...(L.waypoint ? [{ ...L.waypoint, r: 6 }] : [])];
  const open = (p: P) => {
    const x = Math.floor(p.x),
      y = Math.floor(p.y);
    return L.open(x, y);
  };
  const fits = (F: Frame, pad: number) => {
    const m = F.at(3, 0);
    if (
      Math.hypot(m.x - L.entry.x, m.y - L.entry.y) < 20 ||
      far.some(q => Math.hypot(q.x - m.x, q.y - m.y) < q.r + pad)
    )
      return false;
    for (const [f0, f1, s0, s1] of plan.lanes)
      for (let f = f0; f <= f1; f++) for (let s = s0; s <= s1 + 0.01; s += 0.9) if (!open(F.at(f, s))) return false;
    return true;
  };
  // well away from everything if possible, a little closer if not
  for (const pad of [7.5, 5, 3])
    for (let t = 0; t < n; t++) {
      const i = lo + ((o + t) % n),
        way = (d: number) => {
          const p = road[Math.max(0, i - d)],
            q = road[Math.min(road.length - 1, i + d)];
          return facing(q.x - p.x, q.y - p.y);
        },
        soft = way(3);
      for (const a of plan.square
        ? [...[0, 1, 2, 3].map(q => (q * Math.PI) / 2).filter(q => Math.cos(q - soft) > 0.6), soft]
        : [soft])
        for (const k of [flip, -flip] as (1 | -1)[]) {
          const F = new Frame(road[i], a, k);
          if (!fits(F, pad)) continue;
          // what already lies in the lanes has to go, and whoever was camped here, or where one would fall back to, camps somewhere else
          const inLane = (x: number, y: number, pad: number) => {
            const dx = x - F.c.x,
              dy = y - F.c.y,
              f = dx * dirX(a) + dy * dirY(a),
              s = (dx * dirY(a) - dy * dirX(a)) * k;
            return plan.lanes.some(([f0, f1, s0, s1]) => f > f0 - pad && f < f1 + pad && s > s0 - pad && s < s1 + pad);
          };
          const gone = b.col.filter(c => inLane(c[0], c[1], c[2] + 0.3)),
            hit = (x: number, y: number) => gone.some(c => Math.hypot(c[0] - x, c[1] - y) < 0.01);
          if (L.objs.some(q => q.kind !== 'urn' && inLane(q.x, q.y, 0.4 + (q.r ?? 0.5)))) continue;
          b.col = b.col.filter(c => !gone.includes(c));
          L.props = L.props.filter(p => !hit(p.x, p.y));
          L.objs = L.objs.filter(q => !hit(q.x, q.y) && !inLane(q.x, q.y, 0.5));
          const m = F.at(3, 0),
            back = F.at(-7, 0),
            near = new Set(
              L.spawns
                .filter(
                  s =>
                    Math.hypot(s.x - m.x, s.y - m.y) < (plan.near ?? 10.5) ||
                    Math.hypot(s.x - back.x, s.y - back.y) < (plan.near ? 5.5 : 7),
                )
                .map(s => s.group),
            );
          L.spawns = L.spawns.filter(s => !near.has(s.group));
          const sc: Scene = {
            id: plan.id,
            group: b.group++,
            x: F.c.x,
            y: F.c.y,
            a,
            gate: F.at(0, 0),
            court: F.at(6, 0),
            before: F.at(-4, 0),
            way: plan.way.map(([f, s]) => F.at(f, s)),
          };
          b.r = r;
          plan.build(b, F, sc);
          b.r = own;
          L.scenes.push(sc);
          return;
        }
    }
}

/** Can the court be walked to with somebody immovable in the gate? Asked by the tests, over many maps. */
export function roundabout(nav: Nav, from: P, sc: Scene, fat = 1.4): boolean {
  const n = new Nav(nav.w / 2, nav.h / 2);
  n.block.set(nav.block);
  n.setCircle(sc.gate.x, sc.gate.y, fat, 1);
  n.buildClearance();
  const f = n.nearestFree(from.x, from.y, 0.4, 4);
  if (!f) return false;
  n.buildFlow(f.x, f.y, 60000);
  return n.reached(sc.court.x, sc.court.y, 1.5);
}
