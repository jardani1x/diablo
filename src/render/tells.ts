import { THORNS, thornTurn } from '../data/omens';
import type { Unit } from '../sim/types';
import type { World } from '../sim/world';
import { C3, clamp, FxKit, MODE, mul, PAL, rnd, SHAPE, SP, TAU } from './fxkit';

/**
 * What an elite carries can be seen on it before it is felt. Every omen has a shape and a movement of its own and a
 * place on the body of its own, so that several can be read at once, and none of them is told by colour alone.
 * Nothing here flashes: with calm on, the same shapes simply turn slower.
 */
interface At {
  x: number;
  y: number;
  z: number;
  a: number;
  h: number;
  r: number;
  T: number;
  K: FxKit;
  u: Unit;
  w: World;
  often: (n: number) => boolean;
}
const lit = 0.9;

export const TELLS: Record<string, (q: At) => void> = {
  /** Three chevrons running away behind it. */
  quick: ({ x, y, z, a, r, T, K }) => {
    for (let i = 0; i < 3; i++) {
      const p = (T * 1.3 + i / 3) % 1,
        d = r + 0.25 + p * 1.25;
      K.batch.put(
        x - Math.sin(a) * d,
        z + 0.05,
        y - Math.cos(a) * d,
        0.3,
        SP.chevron,
        1.5,
        1.35,
        0.7,
        0.85 * Math.sin(p * Math.PI),
        Math.PI - a,
        0.7,
        MODE.flat,
      );
    }
  },
  /** Five slabs going slowly round its knees. */
  stone: ({ x, y, z, r, T, K, u }) => {
    for (let i = 0; i < 5; i++) {
      const b = T * 0.45 + (i * TAU) / 5,
        d = r + 0.34;
      K.batch.put(
        x + Math.sin(b) * d,
        z + 0.34 + 0.05 * (i % 2),
        y + Math.cos(b) * d,
        0.2,
        SP.rock,
        0.62,
        0.6,
        0.62,
        1,
        (i * 1.7 + u.id) % TAU,
        0,
        MODE.bill,
        1,
        0,
        0,
        0,
        lit,
      );
    }
  },
  /** A flame on each shoulder. */
  cinder: ({ x, y, z, a, h, r, T, K }) => {
    for (const s of [1, -1]) {
      const f = Math.floor(T * 7 + (s > 0 ? 0 : 1.5)) % 3;
      K.batch.put(
        x + Math.cos(a) * s * r * 0.75,
        z + h * 0.92,
        y - Math.sin(a) * s * r * 0.75,
        0.3,
        SP.flame + f,
        1.9,
        0.72,
        0.12,
        0.95,
        0,
        1,
        MODE.up,
      );
    }
  },
  /** Spikes of ice standing round its feet, and rime on the ground between them. */
  rime: ({ x, y, z, r, K, u }) => {
    K.mark(x, y, r + 0.75, SHAPE.frost, 0, 0.6, [0.4, 0.5, 0.6], [0.05, 0.13, 0.22], 0, (u.id * 0.13) % 1);
    for (let i = 0; i < 7; i++) {
      const b = (i * TAU) / 7 + u.id,
        d = r + 0.42;
      K.batch.put(
        x + Math.sin(b) * d,
        z + 0.2,
        y + Math.cos(b) * d,
        0.2 + 0.06 * (i % 3),
        SP.shard,
        0.95,
        1.3,
        1.6,
        0.9,
        Math.sin(b) * -0.35,
        0.5,
        MODE.up,
        0.6,
      );
    }
  },
  /** A triangle of wire over its head, and a hoop on the ground that closes in. When it has closed, the sparks fly. */
  storm: ({ x, y, z, h, r, T, K, u }) => {
    const n = [0, 1, 2].map(i => {
      const b = T * 0.9 + (i * TAU) / 3;
      return [x + Math.sin(b) * 0.36, z + h + 0.24, y + Math.cos(b) * 0.36] as const;
    });
    for (let i = 0; i < 3; i++) {
      const p = n[i],
        q = n[(i + 1) % 3];
      K.batch.beam(p[0], p[1], p[2], q[0], q[1], q[2], 0.05, SP.band, 1.5, 1.45, 2.2, 0.8);
      K.batch.put(p[0], p[1], p[2], 0.13, SP.spark, 1.9, 1.8, 2.6, 0.9, i, 1);
    }
    if (u.aggro) {
      const k = clamp((((u.data.omN ?? 0) % 3) + 1 - (u.data.omT ?? 1)) / 3);
      K.mark(x, y, r + 0.3 + (1 - k) * 1.5, SHAPE.ring, 0, 0, [0, 0, 0], mul(PAL.light.ink, 0.5 + k));
    }
  },
  /** Drops running in towards it from all sides, and up into it. */
  leech: ({ x, y, z, h, r, T, K }) => {
    for (let i = 0; i < 9; i++) {
      const p = (T * 0.5 + i / 9) % 1,
        b = i * 2.4,
        d = r * 0.4 + (1 - p) * 1.25,
        k = Math.sin(p * Math.PI);
      const X = x + Math.sin(b) * d,
        Y = y + Math.cos(b) * d,
        Z = z + 0.12 + p * p * h * 0.55;
      K.batch.put(X, Z, Y, 0.19, SP.streak, 1.9, 0.1, 0.08, k, Math.PI - b, 0.25, MODE.flat);
      K.batch.put(X, Z, Y, 0.1, SP.orb, 2.1, 0.14, 0.1, k, 0, 0.3);
    }
  },
  /** Its shadow is not where it is standing, and does not stay where it fell. */
  flicker: ({ x, y, z, h, r, T, K, u }) => {
    const step = K.calm ? 1.6 : 0.9,
      n = Math.floor(T / step + u.id * 0.37),
      p = (T / step + u.id * 0.37) % 1,
      k = Math.min(1, p * 5, (1 - p) * 5),
      b = n * 2.4;
    const X = x + Math.sin(b) * (r + 0.9),
      Y = y + Math.cos(b) * (r + 0.9);
    K.mark(X, Y, r + 0.5, SHAPE.shadow, 0, k, [0.004, 0.002, 0.01], [0, 0, 0]);
    K.batch.put(X, z + h * 0.5, Y, h * 0.5, SP.veil, 0.75, 0.38, 1.25, 0.85 * k, 0, 0.35, MODE.up, 0.6);
  },
  /** Four small skulls going round its waist: that is how many are inside. */
  swarm: ({ x, y, z, h, r, T, K }) => {
    for (let i = 0; i < 4; i++) {
      const b = -T * 1.5 + (i * TAU) / 4,
        d = r + 0.3;
      K.batch.put(
        x + Math.sin(b) * d,
        z + h * 0.45 + 0.07 * Math.sin(T * 3 + i * 2),
        y + Math.cos(b) * d,
        0.15,
        SP.skull,
        0.95,
        0.95,
        0.7,
        1,
        0.15 * Math.sin(T * 2 + i),
        0.15,
        MODE.bill,
        1,
        0,
        0,
        0,
        0.5,
      );
    }
  },
  /** A dark hoop as wide as the dread reaches. */
  dread: ({ x, y, z, h, K }) => {
    K.mark(x, y, 6, SHAPE.ring, 0, 0.55, [0.01, 0.005, 0.015], mul(PAL.shade.ink, 0.5));
    K.mark(x, y, 2.4, SHAPE.shadow, 0, 0.75, [0.006, 0.004, 0.01], [0, 0, 0]);
    K.batch.put(x, z + h + 0.2, y, 0.42, SP.veil, 0.05, 0.03, 0.08, 0.8, 0, 0, MODE.up);
  },
  /** Thorns all round it. They stand out while a blow comes back, lie flat while it does not, and stir before they rise again. */
  mirror: ({ x, y, z, r, K, u, w }) => {
    const t = thornTurn(u, w.time),
      up = t < THORNS.out ? Math.min(1, t * 9) : Math.max(0, 1 - (t - THORNS.out) * 5),
      stir = clamp((t - THORNS.turn + 0.7) / 0.7) * 0.35,
      k = Math.max(up, stir);
    for (let i = 0; i < 9; i++) {
      const b = (i * TAU) / 9 + (1 - k) * 0.5,
        d = r + 0.16 + 0.42 * k;
      K.batch.put(
        x + Math.sin(b) * d,
        z + 0.08 + 0.16 * k,
        y + Math.cos(b) * d,
        0.22 + 0.18 * k,
        SP.thorn,
        0.5 + 0.4 * k,
        0.72 + 0.58 * k,
        0.26 + 0.2 * k,
        0.75 + 0.25 * k,
        Math.PI - b - (1 - k) * 1.3,
        0.1,
        MODE.flat,
        0.75,
        0,
        0,
        0,
        0.4,
      );
    }
  },
  /** Too heavy for the ground: a slow ripple under it, over and over. */
  huge: ({ x, y, r, T, K, u }) => {
    for (const o of [0, 0.5])
      K.mark(
        x,
        y,
        r + 1.4,
        SHAPE.ripple,
        0,
        0.8,
        [0.03, 0.025, 0.02],
        [1.1, 0.85, 0.55],
        (T * 0.55 + o + u.id * 0.21) % 1,
      );
  },
  /** Standing in its own puddle, which bubbles. */
  plague: ({ x, y, z, r, K, u, often }) => {
    K.mark(x, y, r + 0.55, SHAPE.pool, u.id, 0.85, [0.05, 0.085, 0.015], mul(PAL.pois.ink, 0.5), 0, (u.id * 0.29) % 1);
    if (often(5)) {
      const b = rnd(TAU),
        d = rnd(r + 0.45);
      K.p(x + Math.sin(b) * d, y + Math.cos(b) * d, 0.05 + z * 0, {
        vy: rnd(0.25, 0.6),
        life: rnd(0.8, 1.2),
        s: 0.05,
        s1: 0.14,
        c: [0.6, 1.05, 0.25],
        sp: SP.bubble,
        a: 0.85,
      });
    }
  },
};

/** Everything there is to see on this one. `z` is the height of its feet above the ground under it. */
export function tells(u: Unit, w: World, K: FxKit, x: number, y: number, z: number, a: number, h: number, dt: number) {
  if (u.dead || u.data.buried || u.data.dormant) return;
  const g = K.h(x, y),
    T = K.time * (K.calm ? 0.6 : 1);
  if (u.omens?.length && u.team === 1) {
    const q: At = { x, y, z: g + z, a, h, r: u.r, T, K, u, w, often: n => Math.random() < n * dt * K.detail };
    for (const id of u.omens) TELLS[id]?.(q);
  }
  if (u.data.seen !== undefined && w.time - u.data.seen < 6) minds(K, u, x, y, g + z + h, w.time - u.data.seen);
  if (u.data.guard && w.guarding(u)) shield(K, x, y, g + z, a, u.r);
}
/** What it does not mind, over its head for the first few seconds it is in view: the thing itself, in a hoop, struck through. */
const SIGN: Record<string, [number, C3]> = {
  fire: [SP.flame, [1.9, 0.75, 0.15]],
  cold: [SP.snow, [0.75, 1.3, 1.9]],
  light: [SP.spark, [1.6, 1.5, 2.3]],
  pois: [SP.bubble, [0.7, 1.3, 0.3]],
};
function minds(K: FxKit, u: Unit, x: number, y: number, z: number, t: number) {
  const l = (u.data.imm ?? []) as string[],
    k = Math.min(1, t * 3, (6 - t) * 1.5);
  // side by side as the camera sees them: it looks north-west, so right is north-east
  l.forEach((e, i) => {
    const o = (i - (l.length - 1) / 2) * 0.62,
      X = x + o * Math.SQRT1_2,
      Y = y - o * Math.SQRT1_2,
      Z = z + 0.62,
      [sp, c] = SIGN[e] ?? SIGN.fire;
    K.batch.put(X, Z, Y, 0.34, SP.soft, 0.02, 0.02, 0.025, 0.9 * k, 0, 0);
    K.batch.put(X, Z, Y, 0.25, sp, c[0], c[1], c[2], k, 0, 0.35);
    K.batch.put(X, Z, Y, 0.29, SP.ring, 1.1, 1.05, 0.95, k, 0, 0.3);
    for (const [w, c] of [
      [0.085, 0.02],
      [0.045, 1.5],
    ]) {
      const d = 0.2 * Math.SQRT1_2;
      K.batch.beam(X - d, Z - 0.2, Y + d, X + d, Z + 0.2, Y - d, w, SP.band, c, c * 0.96, c * 0.88, k, 0);
    }
  });
}
/** A shield that is up: a bright rim across the front of whoever holds it. It goes out while the shield is down. */
function shield(K: FxKit, x: number, y: number, z: number, a: number, r: number) {
  const c: C3 = [1.5, 1.25, 0.8];
  for (let i = -3; i <= 3; i++) {
    const b = a + i * 0.33,
      d = r + 0.42;
    K.batch.put(
      x + Math.sin(b) * d,
      z + 0.06,
      y + Math.cos(b) * d,
      0.17,
      SP.dash,
      c[0],
      c[1],
      c[2],
      0.85 - Math.abs(i) * 0.12,
      Math.PI - b,
      0.6,
      MODE.flat,
    );
  }
}
