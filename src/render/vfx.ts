import * as THREE from 'three';
import type { Unit } from '../sim/types';
import { C3, clamp, FxKit, MODE, mul, Pal, PAL, rnd, SHAPE, SP, ss, TAU } from './fxkit';

export interface VfxHost {
  unit(id: number | undefined): Unit | undefined;
  hand(id: number, o: THREE.Vector3): boolean;
  me: Unit;
  shake(a: number, x: number, y: number): void;
  screen(o: { flash?: number }): void;
  quake?: number;
}
const E = (e?: string): Pal => PAL[e ?? 'phys'] ?? PAL.phys;
/** What comes out of a thing when you hit it. */
type Gore = 'blood' | 'bone' | 'wax' | 'wisp' | 'gold' | 'stone' | 'wood' | 'ichor' | 'moth' | 'ash';
const GORE: Record<string, Gore> = {
  marrowman: 'bone',
  marrowarcher: 'bone',
  marrow: 'bone',
  mothermarrow: 'bone',
  gravehound: 'bone',
  wickling: 'wax',
  chandler: 'wax',
  mourner: 'wisp',
  kin: 'wisp',
  gargoyle: 'stone',
  bramblekin: 'wood',
  briar: 'wood',
  strawsister: 'wood',
  hartwight: 'bone',
  sunmaggot: 'ichor',
  lampmoth: 'moth',
  gilded: 'gold',
  halo: 'gold',
  aurel: 'gold',
  siraurel: 'gold',
  buriedsun: 'gold',
  cinderdead: 'ash',
  arclantern: 'stone',
  funeralcharge: 'stone',
  sunblind: 'gold',
  fenwretch: 'ichor',
};
const goreOf = (u: Unit): Gore =>
  GORE[u.def] ?? (u.tags?.includes('stone') ? 'stone' : u.tags?.includes('plant') ? 'wood' : 'blood');
const GC: Record<Gore, { c: C3; stain: C3; k: number; sp: number; lit: number; add: number }> = {
  blood: { c: [0.24, 0.009, 0.008], stain: [0.036, 0.0022, 0.002], k: 0.93, sp: SP.tear, lit: 0.75, add: 0 },
  bone: { c: [0.95, 0.86, 0.68], stain: [0.2, 0.17, 0.12], k: 0.35, sp: SP.chip, lit: 0.95, add: 0 },
  wax: { c: [1.1, 0.95, 0.7], stain: [0.26, 0.21, 0.13], k: 0.75, sp: SP.tear, lit: 0.8, add: 0 },
  wisp: { c: [0.6, 0.85, 1], stain: [0, 0, 0], k: 0, sp: SP.wisp, lit: 0.1, add: 0.7 },
  gold: { c: [2.2, 1.5, 0.5], stain: [0.4, 0.26, 0.06], k: 0.5, sp: SP.chip, lit: 0.2, add: 0.6 },
  stone: { c: [0.55, 0.54, 0.58], stain: [0.16, 0.16, 0.17], k: 0.5, sp: SP.chip, lit: 0.95, add: 0 },
  wood: { c: [0.42, 0.27, 0.14], stain: [0.05, 0.07, 0.015], k: 0.5, sp: SP.chip, lit: 0.95, add: 0 },
  ichor: { c: [0.72, 0.62, 0.12], stain: [0.09, 0.075, 0.008], k: 0.88, sp: SP.tear, lit: 0.7, add: 0 },
  moth: { c: [0.75, 0.72, 0.6], stain: [0.2, 0.2, 0.16], k: 0.4, sp: SP.mist, lit: 0.8, add: 0 },
  ash: { c: [0.3, 0.26, 0.24], stain: [0.02, 0.018, 0.016], k: 0.7, sp: SP.smoke, lit: 0.9, add: 0 },
};
const SHOUT: Record<string, C3> = {
  red: [1.6, 0.25, 0.12],
  gold: [2.2, 1.5, 0.5],
  ghost: [0.7, 1, 1.2],
  moon: [1, 1.2, 1.7],
  green: [0.6, 1.3, 0.35],
};
const v = new THREE.Vector3();

/** Turns what happened in the simulation into things you can see. */
/** The line round marked ground, by what is coming. */
const ALARM: Record<string, C3> = {
  phys: [1.95, 0.4, 0.2],
  fire: [1.8, 0.66, 0.1],
  cold: [0.55, 1.15, 2],
  light: [1.25, 1, 2.1],
  pois: [0.75, 1.6, 0.25],
  rad: [1.8, 1.25, 0.4],
};
/** Never the ink of the element itself: plain blows leave black, and a black ring on the floor is a stain. */
export const alarmOf = (e?: string): C3 => ALARM[e ?? 'phys'] ?? ALARM.phys;

export class Vfx {
  constructor(
    public k: FxKit,
    public host: VfxHost,
  ) {}
  private f: Record<string, (x: number, y: number, o: any) => void> = {
    blast: (x, y, o) => this.blast(x, y, o.r ?? 2, o.e ?? 'fire'),
    nova: (x, y, o) => this.nova(x, y, o.r ?? 3, o.e ?? 'rad', o.soft),
    arc: (x, y, o) => {
      const K = this.k,
        P = E(o.e ?? 'light');
      const z = o.z ?? 1;
      K.bolt(
        x,
        y,
        K.h(x, y) + z,
        o.tx,
        o.ty,
        K.h(o.tx, o.ty) + z,
        P,
        o.big ? 0.24 : 0.17,
        o.big ? 0.15 : 0.085,
        o.big ? 0.5 : 0.32,
      );
      K.flash(o.tx, o.ty, 1, o.big ? 4 : 2.6, P.light, 0.2, 0.8, 0);
      this.sparks(o.tx, o.ty, 1, 5, P);
    },
    strike: (x, y) => {
      const K = this.k,
        P = PAL.light;
      const g = K.h(x, y);
      K.bolt(x + rnd(-2.5, 2.5), y - 2 + rnd(-1, 1), g + 13, x, y, g, P, 0.24, 0.2, 0.9);
      K.bolt(x + rnd(-1, 1), y - 1, g + 7, x + rnd(-1, 1), y + rnd(-1, 1), g, P, 0.14, 0.07, 0.8);
      K.flash(x, y, 2, 8, P.light, 0.28, 1.5);
      K.ring(x, y, 1.6, P.mid, 0.3, { sp: SP.ringsoft });
      K.decal({ x, y, r: 0.95, s: SP.scorch, c: [0.012, 0.01, 0.012], k: 0.85, g: P.ink, life: 14, gl: 0.5 });
      this.sparks(x, y, 0.2, 10, P, 6);
      this.smoke(x, y, 3, 0.5, [0.16, 0.15, 0.18]);
    },
    execute: (x, y) => {
      const K = this.k;
      const a = rnd(TAU);
      for (const s of [0, Math.PI / 2])
        K.run(0.26, k => {
          const g = K.h(x, y) + 1;
          const L = 2.6 * ss(0, 0.35, k);
          const dx = Math.cos(a + s) * L,
            dy = Math.sin(a + s) * L;
          K.batch.beam(x - dx, g + 0.5, y - dy, x + dx, g - 0.5, y + dy, 0.16 * (1 - k), SP.streak, 2.6, 0.5, 0.7, 1);
        });
      this.gore(x, y, 1.1, 'blood', 26, 0, 0, 1.6);
      K.p(x, y, 2.35, {
        vy: 0.5,
        life: 0.75,
        s: 0.3,
        s1: 0.36,
        c: [1.9, 0.2, 0.3],
        sp: SP.skull,
        add: 1,
        a: 0.8,
        fo: 0.7,
      });
      K.flash(x, y, 1, 4, [1.8, 0.2, 0.4], 0.3);
    },
    needles: (x, y, o) => {
      const K = this.k,
        P = PAL.cold;
      K.many(20, (i, n) => {
        const a = (i / n) * TAU + rnd(0.2);
        K.p(x, y, 1, {
          vx: Math.cos(a) * 9,
          vz: Math.sin(a) * 9,
          vy: rnd(0.5, 2),
          g: 6,
          life: (o.r ?? 3) / 9,
          s: 0.17,
          c: P.hot,
          sp: SP.shard,
          mode: MODE.vel,
          rot: Math.PI / 2,
          add: 0.5,
          fo: 0.3,
        });
      });
      K.ring(x, y, o.r ?? 3, P.mid, 0.3);
      K.flash(x, y, 1, 4, P.light, 0.25);
    },
    whirl: (x, y, o) => {
      const K = this.k;
      if (o.u !== undefined && o.q) {
        const u = this.host.unit(o.u);
        K.run(
          0.3,
          (k, t) => {
            const ux = u?.x ?? x,
              uy = u?.y ?? y;
            const g = K.h(ux, uy);
            for (let i = 0; i < 2; i++)
              K.batch.put(
                ux,
                g + 0.95 + i * 0.14,
                uy,
                (o.r ?? 2) * 1.08,
                SP.slash,
                1.1,
                0.95,
                0.75,
                (1 - k) * 0.5,
                -t * 22 - i * 3.14,
                0.75,
                MODE.flat,
              );
          },
          'whirl' + ((K.time * 20) | 0),
        );
        return;
      }
      const w = o.e === 'water';
      const P = w ? PAL.water : PAL.phys;
      K.run(0.42, k => {
        const g = K.h(x, y);
        for (let i = 0; i < 3; i++)
          K.batch.put(
            x,
            g + 0.4 + i * 0.3,
            y,
            (o.r ?? 3) * (0.55 + 0.5 * ss(0, 0.6, k)),
            SP.slash,
            P.hot[0],
            P.hot[1],
            P.hot[2],
            (1 - k) * 0.7,
            -k * 9 - i * 2.1,
            0.7,
            MODE.flat,
          );
      });
      if (w)
        K.many(26, () => {
          const a = rnd(TAU),
            r = rnd(0.5, 1) * (o.r ?? 3);
          K.p(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.4, {
            vx: -Math.sin(a) * 4,
            vz: Math.cos(a) * 4,
            vy: rnd(1.5, 4),
            g: 9,
            life: 0.7,
            s: 0.09,
            c: [0.7, 1, 1.05],
            sp: SP.tear,
            mode: MODE.vel,
            lit: 0.5,
            ground: true,
          });
        });
      else this.dust(x, y, 10, o.r ?? 3);
    },
    steam: (x, y, o) => {
      this.smoke(x, y, 16, 0.9, [0.75, 0.78, 0.82], o.r ?? 2.2, 1.6);
      this.k.flash(x, y, 1, 3, PAL.cold.light, 0.3, 0.6);
    },
    shatter: (x, y, o) => this.ice(x, y, 22, o.r ?? 1.5),
    ignite: (x, y) => {
      this.fireball(x, y, 0.8, 7);
      this.k.flash(x, y, 1, 3, PAL.fire.light, 0.35);
    },
    breath: (x, y, o) => {
      const K = this.k;
      const at = this.host.hand(o.u, v) ? [v.x, v.z, v.y - K.h(v.x, v.z)] : [x, y, 1.1];
      const L = o.len ?? 6;
      K.many(9, () => {
        const a = o.a + rnd(-0.26, 0.26),
          sp = rnd(0.75, 1.15) * L * 2.1;
        K.p(at[0] + Math.sin(a) * 0.3, at[1] + Math.cos(a) * 0.3, at[2], {
          vx: Math.sin(a) * sp,
          vz: Math.cos(a) * sp,
          vy: rnd(-1.4, 0.4),
          drag: 2.4,
          life: rnd(0.36, 0.55),
          s: 0.16,
          s1: rnd(0.6, 1),
          c: [1.5, 0.4, 0.035],
          c1: [0.7, 0.07, 0.008],
          sp: SP.fire,
          n: 4,
          rot: rnd(TAU),
          vr: rnd(-3, 3),
          add: 0.12,
          a: 0.5,
          fi: 0.05,
          fo: 0.4,
        });
      });
      K.many(3, () => {
        const a = o.a + rnd(-0.3, 0.3);
        K.p(at[0], at[1], at[2], {
          vx: Math.sin(a) * L * 1.8,
          vz: Math.cos(a) * L * 1.8,
          vy: rnd(0, 2),
          drag: 1.4,
          life: rnd(0.5, 1),
          s: 0.045,
          c: PAL.fire.hot,
          sp: SP.orb,
          add: 1,
          turb: 9,
          g: -1,
        });
      });
      K.p(at[0] + Math.sin(o.a) * L * 0.7, at[1] + Math.cos(o.a) * L * 0.7, 1.2, {
        vx: Math.sin(o.a) * 2,
        vz: Math.cos(o.a) * 2,
        vy: 1.4,
        life: 0.9,
        s: 0.4,
        s1: 1.1,
        c: PAL.fire.dark,
        sp: SP.smoke,
        a: 0.45,
        rot: rnd(TAU),
        delay: 0.2,
      });
      for (const q of [0.25, 0.62])
        K.flash(x + Math.sin(o.a) * L * q, y + Math.cos(o.a) * L * q, 1, 5, PAL.fire.light, 0.16, 0.95);
      if (Math.random() < 0.3)
        K.decal({
          x: x + Math.sin(o.a) * L * rnd(0.5, 0.9),
          y: y + Math.cos(o.a) * L * rnd(0.5, 0.9),
          r: rnd(0.6, 1),
          s: SP.scorch,
          c: [0.012, 0.01, 0.009],
          k: 0.6,
          g: [0.8, 0.2, 0.03],
          life: 9,
        });
    },
    meteor: (x, y, o) => {
      const K = this.k,
        D = o.dur ?? 0.9,
        r = o.r ?? 2;
      K.run(D, (k, _t, dt) => {
        const g = K.h(x, y);
        const e = k * k;
        const z = 13 * (1 - e),
          X = x - 5 * (1 - e),
          Y = y - 5 * (1 - e);
        K.batch.put(X, g + z, Y, 0.62, SP.orb, 3.4, 2.6, 1.3, 1, 0, 1);
        K.batch.put(X, g + z, Y, 1.5, SP.star, 2.4, 1.3, 0.4, 0.6, k * 6, 1);
        K.batch.put(X, g + z, Y, 2.2, SP.soft, 1.5, 0.65, 0.14, 0.55, 0, 1);
        for (let i = 0; i < 3; i++)
          K.p(X + rnd(-0.2, 0.2), Y + rnd(-0.2, 0.2), z - K.h(X, Y) + g + rnd(-0.2, 0.2), {
            vx: 1.5,
            vy: 1,
            vz: 1.5,
            life: rnd(0.3, 0.6),
            s: 0.5,
            s1: 0.15,
            c: [2.6, 1.3, 0.35],
            c1: [1.1, 0.15, 0.02],
            sp: SP.fire,
            n: 4,
            rot: rnd(TAU),
            add: 0.95,
            a: 0.8,
          });
        K.mark(x, y, r, SHAPE.sun, k * 2, 0.25 + 0.3 * k, [0.02, 0.012, 0.004], mul([1.7, 1.05, 0.28], 0.25 + k));
        void dt;
      });
      K.run(D, k => K.flash(x, y, 3 * (1 - k) + 0.6, 7, PAL.rad.light, 0.05, 0.6 * k));
    },
    meteorhit: (x, y, o) => {
      this.blast(x, y, (o.r ?? 2.4) * 1.15, 'fire', 1.5);
      const K = this.k;
      this.chips(x, y, 16, 'stone', 7);
      K.decal({
        x,
        y,
        r: (o.r ?? 2.4) * 1.1,
        s: SHAPE.cracks,
        c: [0.012, 0.009, 0.007],
        k: 0.9,
        g: [2.2, 0.75, 0.12],
        life: 16,
        gl: 3.4,
      });
      for (let i = 0; i < 10; i++) {
        const a = rnd(TAU);
        K.p(x, y, 0.4, {
          vx: Math.cos(a) * rnd(3, 7),
          vz: Math.sin(a) * rnd(3, 7),
          vy: rnd(4, 9),
          g: 13,
          life: 1.1,
          s: 0.12,
          c: PAL.rad.hot,
          c1: PAL.fire.mid,
          sp: SP.orb,
          add: 1,
          ground: true,
        });
      }
    },
    frostcoat: (x, y, o) => {
      const K = this.k;
      const u = this.host.unit(o.u);
      K.run(0.7, (k, t) => {
        const X = u?.x ?? x,
          Y = u?.y ?? y,
          g = K.h(X, Y);
        for (let i = 0; i < 3; i++)
          K.batch.put(
            X,
            g + 0.2 + k * 1.7 - i * 0.12,
            Y,
            0.95 - k * 0.3,
            SP.slash,
            1,
            1.6,
            2.2,
            (1 - k) * 0.8,
            -t * 13 - i * 2.1,
            0.8,
            MODE.flat,
          );
      });
      K.many(16, () => {
        const a = rnd(TAU);
        K.p(x + Math.cos(a) * 0.7, y + Math.sin(a) * 0.7, rnd(0.1, 0.6), {
          vx: -Math.sin(a) * 2,
          vz: Math.cos(a) * 2,
          vy: rnd(1, 2.4),
          drag: 1,
          life: rnd(0.5, 1),
          s: rnd(0.06, 0.13),
          c: PAL.cold.hot,
          sp: SP.snow,
          add: 0.6,
          vr: 3,
        });
      });
      K.flash(x, y, 1, 4, PAL.cold.light, 0.5);
      K.decal({ x, y, r: 1.3, s: SHAPE.frost, c: [0.35, 0.45, 0.55], k: 0.6, g: PAL.cold.ink, life: 5, grow: 0.15 });
    },
    slam: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 2;
      K.decal({ x, y, r: r * 0.95, s: SHAPE.cracks, c: [0.012, 0.01, 0.009], k: 0.85, life: 16, grow: 0.05 });
      this.dust(x, y, 18, r, 1.2);
      this.chips(x, y, 14, 'stone', 5.5);
      K.ring(x, y, r * 1.15, [0.55, 0.48, 0.38], 0.32, { sp: SP.ringsoft });
      K.flash(x, y, 0.6, r * 1.6, [0.9, 0.6, 0.3], 0.16, 0.7);
    },
    fissure: (x, y, o) => {
      const K = this.k,
        L = o.len ?? 8;
      const n = Math.round(L / 1.1);
      const hot = clamp(o.k ?? 0);
      for (let i = 0; i < n; i++) {
        const d = 1 + i * 1.1;
        const X = x + Math.sin(o.a) * d,
          Y = y + Math.cos(o.a) * d;
        setLater(K, i * 0.032, () => {
          K.decal({
            x: X,
            y: Y,
            r: 1.05,
            s: SHAPE.cracks,
            c: [0.012, 0.01, 0.009],
            k: 0.95,
            g: mul([1.7, 0.5, 0.08], 0.35 + hot),
            life: 14,
            gl: 1.6,
            grow: 0.03,
          });
          this.chips(X, Y, 6, 'stone', 6);
          this.dust(X, Y, 4, 0.8);
          if (hot > 0.2)
            K.p(X, Y, 0.1, {
              vy: 3 + 3 * hot,
              life: 0.4,
              s: 0.7,
              s1: 0.3,
              c: PAL.fire.hot,
              c1: PAL.fire.mid,
              sp: SP.fire,
              n: 4,
              add: 1,
              rot: rnd(TAU),
            });
          K.flash(X, Y, 0.5, 3.2, [1.6, 0.7, 0.25], 0.3, 0.5 + hot);
        });
      }
    },
    shout: (x, y, o) => {
      const K = this.k,
        c = SHOUT[o.c ?? 'red'] ?? SHOUT.red,
        r = o.r ?? 4;
      for (let i = 0; i < 3; i++)
        setLater(K, i * 0.09, () =>
          K.ring(x, y, r * (1 - i * 0.1), mul(c, 0.75), 0.42, { sp: i ? SP.ring : SP.ringsoft, z: 0.5 + i * 0.35 }),
        );
      K.flash(x, y, 1.3, r * 1.5, c, 0.4, 0.9);
      K.many(22, (i, n) => {
        const a = (i / n) * TAU + rnd(0.2);
        K.p(x + Math.cos(a) * 0.6, y + Math.sin(a) * 0.6, 1.1, {
          vx: Math.cos(a) * r * 3,
          vz: Math.sin(a) * r * 3,
          drag: 3,
          life: rnd(0.3, 0.5),
          s: 0.05,
          c,
          sp: SP.streak,
          mode: MODE.vel,
          asp: 0.45,
          add: 1,
          fo: 0.7,
        });
      });
      this.dust(x, y, 8, r * 0.6);
    },
    sonic: (x, y, o) => {
      const K = this.k;
      for (let i = 0; i < 5; i++)
        K.p(x + Math.sin(o.a) * 0.6, y + Math.cos(o.a) * 0.6, 1.1, {
          vx: Math.sin(o.a) * 17,
          vz: Math.cos(o.a) * 17,
          life: (o.len ?? 6) / 17,
          s: 0.35,
          s1: 1.7,
          c: [1, 0.95, 0.85],
          sp: SP.wave,
          mode: MODE.vel,
          add: 0.7,
          a: 0.65,
          delay: i * 0.05,
          fo: 0.7,
        });
      this.dust(x + Math.sin(o.a) * 2, y + Math.cos(o.a) * 2, 8, 1.6);
    },
    dust: (x, y) => this.dust(x, y, 9, 0.8),
    dig: (x, y) => {
      this.dust(x, y, 12, 1.1, 1.3, [0.2, 0.15, 0.1]);
      this.chips(x, y, 16, 'wood', 5.5, [0.16, 0.12, 0.08], SP.lump, 0.16);
      this.k.decal({ x, y, r: 1.1, s: SP.lump, c: [0.05, 0.036, 0.024], k: 0.85, life: 24 });
    },
    bigbell: (x, y, o) => {
      const K = this.k,
        D = o.dur ?? 0.85;
      K.run(D, k => K.mark(x, y, o.r ?? 3, SHAPE.shadow, 0, 0.75 * k, [0, 0, 0], [0, 0, 0]));
      this.props.push({
        m: 'proj_bell',
        x,
        y,
        t: 0,
        life: D + 0.55,
        f: (t, m) => {
          const k = clamp(t / D);
          m.position.set(
            x,
            K.h(x, y) + 15 * (1 - k * k) + (t > D ? Math.sin((t - D) * 26) * 0.12 * Math.exp(-(t - D) * 7) : 0),
            y,
          );
          m.scale.setScalar((o.r ?? 3) * 0.62);
          m.rotation.set(0, 0.4, 0);
          return t > D + 0.25 ? 1 - (t - D - 0.25) / 0.3 : 1;
        },
      });
    },
    bellhit: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 3;
      for (let i = 0; i < 3; i++)
        setLater(K, i * 0.08, () =>
          K.ring(x, y, r * (1.05 + i * 0.25), [2, 1.3, 0.45], 0.45, {
            sp: i ? SP.ring : SP.ringsoft,
            z: 0.2 + i * 0.3,
          }),
        );
      this.dust(x, y, 22, r, 1.3);
      this.chips(x, y, 14, 'stone', 6);
      K.decal({
        x,
        y,
        r: r * 0.8,
        s: SHAPE.cracks,
        c: [0.012, 0.01, 0.009],
        k: 0.9,
        g: [1.4, 0.8, 0.2],
        life: 14,
        gl: 1.1,
      });
      K.flash(x, y, 1.2, r * 3, PAL.rad.light, 0.45, 1.2);
    },
    ward: (x, y, o) => {
      const K = this.k;
      const u = this.host.unit(o.u);
      K.run(0.8, k => {
        const X = u?.x ?? x,
          Y = u?.y ?? y,
          g = K.h(X, Y);
        K.batch.put(X, g + 0.9, Y, 1.15 + 0.2 * k, SP.lens, 1.5, 1.05, 0.4, (1 - k) * 0.6, 0, 0.9);
        K.mark(X, Y, 1.25, SHAPE.runes, 0, 0.3 * (1 - k), [0.05, 0.03, 0.01], mul([1.3, 0.85, 0.28], 1 - k));
      });
      K.flash(x, y, 1, 4, PAL.rad.light, 0.5, 0.8);
    },
    sunbeam: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 1.15;
      K.run(0.4, k => {
        const g = K.h(x, y);
        const a = k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88;
        K.batch.beam(x, g, y, x + 1.6, g + 14, y - 1.6, r * (0.75 - 0.4 * k), SP.band, 2.2, 1.6, 0.7, a * 0.5);
        K.batch.beam(x, g, y, x + 1.6, g + 14, y - 1.6, r * 0.28 * (1 - k * 0.5), SP.band, 3.2, 2.8, 1.8, a);
        K.mark(x, y, r, SHAPE.sun, 0, 0.3 * a, [0.05, 0.03, 0.01], mul(PAL.rad.ink, 1.6 * a));
      });
      K.ring(x, y, r * 1.5, PAL.rad.mid, 0.3);
      K.flash(x, y, 1, 4.5, PAL.rad.light, 0.35, 1.1);
      this.motes(x, y, 6, PAL.rad.hot, r);
    },
    roots: (x, y, o) => {
      const r = o.r ?? 1;
      this.k.decal({ x, y, r, s: SHAPE.roots, c: [0.03, 0.022, 0.012], k: 0.95, life: 5, grow: 0.12 });
      this.chips(x, y, 8, 'wood', 4);
      this.dust(x, y, 6, r * 0.7, 0.9, [0.16, 0.14, 0.09]);
      this.k.many(Math.min(10, 4 + r * 2), () => {
        const a = rnd(TAU),
          d = rnd(r);
        this.k.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.35, {
          vy: 0.4,
          life: 1.6,
          s: 0.5,
          c: [0.1, 0.066, 0.036],
          sp: SP.thorn,
          lit: 0.95,
          mode: MODE.up,
          rot: rnd(0.8, 2.2),
          fi: 0.06,
          fo: 0.3,
        });
      });
    },
    rise: (x, y) => {
      this.dust(x, y, 10, 0.8, 1.1, [0.18, 0.14, 0.1]);
      this.chips(x, y, 10, 'wood', 4.4, [0.15, 0.11, 0.075], SP.lump, 0.14);
      this.k.decal({ x, y, r: 0.85, s: SP.lump, c: [0.045, 0.032, 0.022], k: 0.8, life: 18 });
    },
    blink: (x, y) => {
      const K = this.k,
        P = PAL.shade;
      K.many(26, () => {
        const a = rnd(TAU),
          z = rnd(0.2, 1.8);
        K.p(x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, z, {
          vx: Math.cos(a) * rnd(1, 4),
          vz: Math.sin(a) * rnd(1, 4),
          vy: rnd(-0.4, 1.6),
          drag: 2.6,
          life: rnd(0.45, 0.95),
          s: rnd(0.4, 0.75),
          s1: 0.1,
          c: [0.012, 0.008, 0.02],
          sp: SP.smoke,
          rot: rnd(TAU),
          vr: rnd(-4, 4),
          a: 0.85,
        });
      });
      K.many(9, () =>
        K.p(x, y, 1, {
          vx: rnd(-3, 3),
          vz: rnd(-3, 3),
          vy: rnd(0, 2.4),
          drag: 2,
          life: 0.6,
          s: 0.13,
          c: mul(P.hot, 1.6),
          sp: SP.glint,
          add: 1,
          vr: 6,
        }),
      );
      K.flash(x, y, 1, 3.2, P.light, 0.25, 0.8);
    },
    ash: (x, y, o) => {
      this.smoke(x, y, 16, 0.8, [0.12, 0.1, 0.12], o.r ?? 2.2, 1.3);
      this.k.many(14, () => {
        const a = rnd(TAU);
        this.k.p(x + Math.cos(a) * rnd(1.5), y + Math.sin(a) * rnd(1.5), rnd(0.3, 1.8), {
          vy: rnd(-0.3, 0.5),
          vx: rnd(-0.6, 0.6),
          vz: rnd(-0.6, 0.6),
          life: rnd(1, 2.2),
          s: 0.05,
          c: [0.35, 0.3, 0.32],
          sp: SP.chip,
          vr: 4,
          lit: 0.8,
          turb: 2,
        });
      });
    },
    hush: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 4;
      K.run(0.5, k => {
        const g = K.h(x, y);
        K.batch.put(
          x,
          g + 0.3,
          y,
          r * (1.05 - 0.9 * k),
          SP.ringsoft,
          0.42,
          0.2,
          0.85,
          ss(0, 0.2, k) * (1 - k) * 0.7,
          0,
          0.9,
          MODE.flat,
        );
      });
      K.decal({ x, y, r, s: SHAPE.shadow, k: 0.6, life: 1.6, g: [0.1, 0.03, 0.2], gl: 1 });
      K.many(18, () => {
        const a = rnd(TAU);
        K.p(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.7, {
          vx: -Math.cos(a) * r * 1.7,
          vz: -Math.sin(a) * r * 1.7,
          life: 0.5,
          s: 0.3,
          s1: 0.1,
          c: PAL.shade.dark,
          sp: SP.wisp,
          a: 0.9,
          rot: rnd(TAU),
        });
      });
    },
    burst: (x, y, o) => {
      if (o.e === 'fire') {
        this.blast(x, y, o.r ?? 1.6, 'fire');
        return;
      }
      this.gore(x, y, 0.8, 'blood', 30, 0, 0, 1.8);
      this.chips(x, y, 10, 'bone', 6);
      this.k.ring(x, y, o.r ?? 2.4, [0.9, 0.1, 0.07], 0.32, { sp: SP.ringsoft });
      this.k.decal({ x, y, r: (o.r ?? 2.4) * 0.8, s: SP.splat3, c: GC.blood.stain, k: 0.9, life: 40 });
      this.k.flash(x, y, 1, 4, [1.5, 0.2, 0.12], 0.25);
    },
    relight: (x, y) => {
      this.k.p(x, y, 1, {
        vy: 0.7,
        life: 0.8,
        s: 0.5,
        s1: 0.2,
        c: PAL.fire.hot,
        sp: SP.flame,
        n: 3,
        add: 0.9,
        mode: MODE.up,
      });
      this.k.flash(x, y, 1.2, 4, PAL.fire.light, 0.7);
      this.motes(x, y, 7, PAL.fire.hot, 0.6);
    },
    wail: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 5;
      for (let i = 0; i < 4; i++)
        setLater(K, i * 0.12, () =>
          K.ring(x, y, r, [0.7, 1.05, 1.3], 0.55, { sp: i & 1 ? SP.ring : SP.ringsoft, z: 0.6 + i * 0.25, a: 0.55 }),
        );
      K.many(10, () => {
        const a = rnd(TAU);
        K.p(x, y, 1.4, {
          vx: Math.cos(a) * 5,
          vz: Math.sin(a) * 5,
          vy: rnd(-0.5, 1),
          drag: 1.5,
          life: 0.9,
          s: 0.3,
          s1: 0.8,
          c: [0.6, 0.9, 1.1],
          sp: SP.wisp,
          add: 0.92,
          a: 0.4,
          rot: rnd(TAU),
        });
      });
    },
    spew: (x, y, o) => {
      const K = this.k;
      const d = Math.hypot(o.tx - x, o.ty - y) || 1;
      const T = 0.55;
      K.many(22, () => {
        const e = rnd(0.7, 1.12);
        K.p(x + ((o.tx - x) / d) * 0.6, y + ((o.ty - y) / d) * 0.6, 1.3, {
          vx: ((o.tx - x) / T) * e + rnd(-1, 1),
          vz: ((o.ty - y) / T) * e + rnd(-1, 1),
          vy: rnd(2, 3.4),
          g: 9.5,
          life: T * 1.15,
          s: rnd(0.12, 0.26),
          c: [0.55, 0.9, 0.2],
          sp: SP.tear,
          mode: MODE.vel,
          lit: 0.6,
          delay: rnd(0.25),
          ground: true,
        });
      });
    },
    hymn: (x, y, o) => {
      this.motes(x, y, 16, [0.7, 1.5, 1.4], o.r ?? 5, SP.moon);
      this.k.ring(x, y, o.r ?? 6, [0.6, 1.3, 1.2], 0.8, { sp: SP.ringsoft });
      this.k.flash(x, y, 1.5, 7, [0.5, 1.2, 1.1], 0.7, 0.8);
    },
    rage: (x, y) => {
      const K = this.k;
      K.many(18, () => {
        const a = rnd(TAU);
        K.p(x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, rnd(0.2, 1.4), {
          vy: rnd(1.5, 4),
          life: rnd(0.4, 0.9),
          s: rnd(0.12, 0.3),
          s1: 0.04,
          c: [1.8, 0.2, 0.1],
          sp: SP.flame,
          n: 3,
          add: 0.85,
          mode: MODE.up,
        });
      });
      K.flash(x, y, 1, 5, [2, 0.2, 0.1], 0.5);
      K.ring(x, y, 2, [1.6, 0.2, 0.1], 0.35);
    },
    toll: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 5;
      for (let i = 0; i < 4; i++)
        setLater(K, i * 0.11, () =>
          K.ring(x, y, r, mul([1.5, 1.05, 0.5], 0.7 - i * 0.12), 0.5 + r * 0.045, {
            sp: i ? SP.ring : SP.ringsoft,
            z: 0.5 + i * 0.25,
            from: 0.04,
          }),
        );
      K.flash(x, y, 1.4, Math.min(12, r * 1.2), PAL.rad.light, 0.6, 0.6);
      this.dust(x, y, 10, Math.min(5, r * 0.5));
    },
    bonespike: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 1.5;
      this.dust(x, y, 10, r);
      K.many(7, () => {
        const a = rnd(TAU),
          d = rnd(r * 0.8);
        K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.55, {
          vy: 0.05,
          life: rnd(0.7, 1),
          s: rnd(0.55, 0.95),
          c: [0.9, 0.82, 0.64],
          sp: SP.shard,
          lit: 0.95,
          mode: MODE.up,
          rot: rnd(-0.35, 0.35),
          asp: 0.7,
          fi: 0.05,
          fo: 0.35,
        });
      });
      this.chips(x, y, 10, 'bone', 5);
      K.decal({ x, y, r, s: SHAPE.cracks, c: [0.015, 0.012, 0.01], k: 0.8, life: 10 });
    },
    geyser: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 1.5;
      K.many(34, () => {
        const a = rnd(TAU),
          s = rnd(0.2, 1.3);
        K.p(x + Math.cos(a) * rnd(r * 0.4), y + Math.sin(a) * rnd(r * 0.4), 0.1, {
          vx: Math.cos(a) * s,
          vz: Math.sin(a) * s,
          vy: rnd(5, 11),
          g: 14,
          life: rnd(0.8, 1.3),
          s: rnd(0.12, 0.3),
          c: [0.55, 0.85, 0.85],
          sp: SP.tear,
          mode: MODE.vel,
          lit: 0.65,
          ground: true,
          delay: rnd(0.15),
        });
      });
      this.smoke(x, y, 8, 0.8, [0.4, 0.52, 0.54], r);
      K.ring(x, y, r * 1.3, [0.5, 0.9, 0.95], 0.4, { sp: SP.ringsoft });
      K.flash(x, y, 1, 4, PAL.water.light, 0.4);
    },
    pillar: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 1.6;
      const P = E(o.e ?? 'rad');
      K.run(0.6, k => {
        const g = K.h(x, y);
        const a = k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9;
        K.batch.beam(x, g, y, x, g + 11, y, r * 0.85, SP.band, P.mid[0], P.mid[1], P.mid[2], a * 0.65);
        K.batch.beam(x, g, y, x, g + 11, y, r * 0.4, SP.band, P.hot[0], P.hot[1], P.hot[2], a);
      });
      this.motes(x, y, 14, P.hot, r);
      K.ring(x, y, r * 1.3, P.mid, 0.35);
      K.flash(x, y, 1.5, r * 4, P.light, 0.5, 1.2);
      K.decal({ x, y, r, s: SP.scorch, c: [0.012, 0.01, 0.008], k: 0.7, g: P.ink, life: 10 });
    },
    erupt: (x, y, o) => {
      const K = this.k,
        r = o.r ?? 1.5;
      const P = E(o.e ?? 'fire');
      this.blast(x, y, r, o.e ?? 'fire');
      K.many(8, () =>
        K.p(x + rnd(-r, r) * 0.5, y + rnd(-r, r) * 0.5, 0.2, {
          vy: rnd(4, 8),
          g: 9,
          life: 0.9,
          s: 0.35,
          s1: 0.1,
          c: P.hot,
          c1: P.mid,
          sp: SP.fire,
          n: 4,
          add: 0.95,
          rot: rnd(TAU),
        }),
      );
    },
    bellfall: (x, y, o) => this.f.bellhit(x, y, { r: (o.r ?? 2) * 0.9 }),
    beam: (x, y, o) => {
      const K = this.k;
      const u = this.host.unit(o.u);
      const S = o.sun;
      const L = o.len ?? 10;
      K.run(o.dur ?? 0.4, k => {
        const X = u?.x ?? x,
          Y = u?.y ?? y;
        const g = K.h(X, Y) + (S ? 1.3 : 1.2);
        const a = S ? 1 : k < 0.1 ? k / 0.1 : 1 - Math.max(0, k - 0.6) / 0.4;
        const dx = Math.sin(o.a) * L,
          dy = Math.cos(o.a) * L;
        const w = (S ? 0.9 : 0.62) * (0.9 + 0.1 * Math.sin(K.time * 60));
        K.batch.beam(X, g, Y, X + dx, g - 0.5, Y + dy, w, SP.band, 1.9, 0.95, 0.25, a * 0.7);
        K.batch.beam(X, g, Y, X + dx, g - 0.5, Y + dy, w * 0.42, SP.band, 3.4, 2.7, 1.5, a);
        K.mark(
          X + dx / 2,
          Y + dy / 2,
          L / 2,
          SHAPE.beam,
          o.a,
          0,
          [0, 0, 0],
          mul([1.4, 0.7, 0.16], a * 0.8),
          1,
          0.3,
          (w * 1.1) / (L / 2),
        );
        for (let i = 1; i < 5; i++) K.flash(X + (dx * i) / 5, Y + (dy * i) / 5, 1, 4, PAL.rad.light, 0.08, 0.35 * a, 0);
      });
    },
    noon: (x, y, o) => {
      const K = this.k;
      this.host.screen({ flash: 1 });
      K.ring(x, y, o.r ?? 16, [2.4, 1.7, 0.7], 0.9, { sp: SP.ringsoft, from: 0.02 });
      K.flash(x, y, 4, 24, PAL.rad.light, 1.2, 3, 0);
    },
    shift: (x, y, o) => {
      const K = this.k;
      const u = this.host.unit(o.u);
      K.many(22, () => {
        const a = rnd(TAU);
        K.p(x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, rnd(0.2, 1.6), {
          vx: -Math.sin(a) * rnd(2, 4),
          vz: Math.cos(a) * rnd(2, 4),
          vy: rnd(0.5, 2.4),
          g: 2,
          drag: 1,
          life: rnd(0.6, 1.2),
          s: 0.11,
          c: [0.085, 0.12, 0.035],
          sp: SP.leaf,
          vr: rnd(-6, 6),
          rot: rnd(TAU),
          lit: 0.7,
        });
      });
      K.run(0.45, k => {
        const X = u?.x ?? x,
          Y = u?.y ?? y;
        K.batch.put(X, K.h(X, Y) + 1.1, Y, 1.1 + k, SP.moon, 0.5, 0.62, 0.8, (1 - k) * 0.5, -0.4 + k, 0.8);
      });
      K.flash(x, y, 1, 5, [0.7, 1.1, 1.2], 0.45, 1);
      this.smoke(x, y, 6, 0.6, [0.2, 0.24, 0.22], 0.8);
    },
    portal: (x, y) => {
      const K = this.k;
      K.ring(x, y, 1.8, [0.6, 1.6, 1.4], 0.6);
      K.flash(x, y, 1.2, 6, [0.5, 1.5, 1.3], 0.8, 1.2);
      this.motes(x, y, 16, [0.7, 1.8, 1.6], 0.9);
    },
    smash: (x, y, o) => {
      const m = String(o.m ?? '');
      const mat = /urn|pot|jar/.test(m)
        ? 'clay'
        : /barrel|crate|coffin|cart/.test(m)
          ? 'wood'
          : /cage/.test(m)
            ? 'stone'
            : /cocoon/.test(m)
              ? 'web'
              : 'stone';
      const c: C3 =
        mat === 'clay'
          ? [0.42, 0.24, 0.15]
          : mat === 'wood'
            ? [0.36, 0.23, 0.12]
            : mat === 'web'
              ? [0.75, 0.73, 0.66]
              : [0.45, 0.44, 0.46];
      this.chips(x, y, 16, 'stone', 4.6, c, SP.chip, 0.12);
      this.dust(x, y, 8, 0.7, 0.9, mul(c, 0.5));
    },
    shrine: (x, y, o) => {
      const C: Record<string, C3> = {
        might: [1.9, 0.35, 0.15],
        haste: [1.8, 1.7, 0.6],
        ward: [0.7, 0.9, 1.6],
        lantern: [2.4, 1.6, 0.6],
        plenty: [2.2, 1.6, 0.35],
        spirit: [0.5, 0.8, 2],
        ember: [2.4, 0.9, 0.2],
      };
      const c = C[o.k] ?? C.lantern;
      const K = this.k;
      K.run(1.1, k => {
        const g = K.h(x, y);
        const a = 1 - k;
        K.batch.beam(x, g, y, x, g + 9, y, 0.9 * (1 - k * 0.6), SP.band, c[0], c[1], c[2], a * 0.6);
      });
      this.motes(x, y, 26, c, 1.2);
      for (let i = 0; i < 2; i++) setLater(K, i * 0.15, () => K.ring(x, y, 3, c, 0.6));
      K.flash(x, y, 1.5, 8, c, 1, 1.1);
    },
    open: (x, y) => {
      this.motes(x, y, 12, PAL.rad.hot, 0.6);
      this.k.flash(x, y, 0.8, 4, PAL.rad.light, 0.8, 0.9);
      this.dust(x, y, 6, 0.6);
    },
    pat: (x, y) => {
      this.dust(x, y, 7, 0.4, 0.5, [0.2, 0.16, 0.11]);
    },
    snuff: (x, y) => {
      this.smoke(x, y, 6, 0.4, [0.3, 0.3, 0.33], 0.4, 1.4);
    },
    sunrise: (x, y, o) => {
      const K = this.k;
      this.host.screen({ flash: 0.85 });
      for (let i = 0; i < 3; i++)
        setLater(K, i * 0.12, () =>
          K.ring(x, y, (o.r ?? 9) * (1 + i * 0.3), PAL.rad.hot, 0.9, { sp: i ? SP.ring : SP.ringsoft }),
        );
      K.run(1.4, k => {
        const g = K.h(x, y);
        const a = (1 - k) * (1 - k);
        K.batch.put(x, g + 1.2 + k * 3, y, 3.6 + k * 4, SP.star, 2.4, 1.7, 0.7, a * 0.8, k * 0.6, 1);
        K.batch.beam(x, g, y, x, g + 16, y, 2.2 * (1 - k * 0.5), SP.band, 2.6, 1.9, 0.9, a);
      });
      this.motes(x, y, 40, PAL.rad.hot, 4);
      K.flash(x, y, 3, 20, PAL.rad.light, 1.6, 2.4, 0);
    },
    levelup: (x, y, o) => {
      const K = this.k;
      const u = this.host.unit(o.u);
      K.run(1.5, (k, t) => {
        const X = u?.x ?? x,
          Y = u?.y ?? y,
          g = K.h(X, Y);
        const a = Math.min(1, k * 8) * (1 - k);
        K.batch.beam(X, g, Y, X, g + 10, Y, 0.8 * (1 - 0.4 * k), SP.band, 2, 1.5, 0.6, a * 0.75);
        K.batch.beam(X, g, Y, X, g + 10, Y, 0.3, SP.band, 3.2, 2.9, 2, a);
        K.mark(X, Y, 1.7 * ss(0, 0.25, k), SHAPE.sun, t * 0.8, 0.2 * a, [0.1, 0.06, 0.02], mul(PAL.rad.ink, 2.4 * a));
        K.flash(X, Y, 1.4, 7, PAL.rad.light, 0.06, 0.8 * a, 0);
        if (Math.random() < 0.6 * K.detail) {
          const q = rnd(TAU);
          K.p(X + Math.cos(q) * 0.8, Y + Math.sin(q) * 0.8, 0.1, {
            vy: rnd(2, 4),
            life: 0.9,
            s: 0.09,
            c: PAL.rad.hot,
            sp: SP.glint,
            add: 1,
            vr: 4,
          });
        }
      });
      K.ring(x, y, 3.4, PAL.rad.mid, 0.6);
    },
    kindle: (x, y, o) => {
      const K = this.k;
      const at = this.host.hand(o.u, v);
      const z = at ? v.y - K.h(v.x, v.z) : 1.1,
        X = at ? v.x : x,
        Y = at ? v.z : y;
      K.many(10, () =>
        K.p(X, Y, z, {
          vx: rnd(-0.6, 0.6),
          vz: rnd(-0.6, 0.6),
          vy: rnd(1, 2.4),
          life: rnd(0.4, 0.8),
          s: 0.24,
          s1: 0.06,
          c: PAL.fire.hot,
          c1: PAL.fire.mid,
          sp: SP.fire,
          n: 4,
          add: 0.95,
          rot: rnd(TAU),
        }),
      );
      this.motes(X, Y, 8, PAL.fire.hot, 0.3);
      K.flash(X, Y, z, 4, PAL.fire.light, 0.5);
    },
  };
  props: {
    m: string;
    x: number;
    y: number;
    t: number;
    life: number;
    f: (t: number, m: THREE.Object3D) => number;
    mesh?: THREE.Mesh;
  }[] = [];

  // ---------------------------------------------------------------- building blocks
  sparks(x: number, y: number, z: number, n: number, P: Pal, sp = 4) {
    const K = this.k;
    K.many(n, () => {
      const a = rnd(TAU),
        s = rnd(0.4, 1) * sp;
      K.p(x, y, z, {
        vx: Math.cos(a) * s,
        vz: Math.sin(a) * s,
        vy: rnd(0.5, sp),
        g: 11,
        drag: 1,
        life: rnd(0.2, 0.5),
        s: rnd(0.045, 0.09),
        c: P.hot,
        c1: P.mid,
        sp: SP.streak,
        mode: MODE.vel,
        asp: 0.5,
        add: 1,
        ground: true,
        fo: 0.5,
      });
    });
  }
  smoke(x: number, y: number, n: number, s: number, c: C3, r = 0.5, life = 1) {
    const K = this.k;
    K.many(n, () => {
      const a = rnd(TAU),
        d = Math.sqrt(Math.random()) * r;
      K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0.1, 0.6), {
        vx: Math.cos(a) * 0.5,
        vz: Math.sin(a) * 0.5,
        vy: rnd(0.4, 1.3),
        drag: 0.8,
        life: rnd(0.7, 1.3) * life,
        s: s * 0.5,
        s1: s * rnd(1, 1.7),
        c,
        sp: Math.random() < 0.5 ? SP.smoke : SP.smoke2,
        a: 0.42,
        rot: rnd(TAU),
        vr: rnd(-0.6, 0.6),
        lit: 0.7,
        turb: 0.6,
      });
    });
  }
  dust(x: number, y: number, n: number, r: number, k = 1, c: C3 = [0.3, 0.26, 0.21]) {
    const K = this.k;
    K.many(n, (i, m) => {
      const a = (i / m) * TAU + rnd(0.5);
      K.p(x + Math.cos(a) * r * 0.25, y + Math.sin(a) * r * 0.25, 0.12, {
        vx: Math.cos(a) * r * 2.6 * rnd(0.6, 1.1),
        vz: Math.sin(a) * r * 2.6 * rnd(0.6, 1.1),
        vy: rnd(0.2, 1) * k,
        drag: 3.4,
        life: rnd(0.45, 0.9) * k,
        s: 0.18 * k,
        s1: rnd(0.45, 0.8) * k,
        c,
        sp: SP.smoke2,
        a: 0.4,
        rot: rnd(TAU),
        vr: rnd(-1, 1),
        lit: 0.9,
      });
    });
  }
  chips(x: number, y: number, n: number, kind: Gore, sp: number, c?: C3, sprite?: number, size = 0.1) {
    const K = this.k,
      G = GC[kind];
    const col = c ?? G.c;
    K.many(n, () => {
      const a = rnd(TAU),
        s = rnd(0.25, 1) * sp;
      const q = rnd(0.6, 1.15);
      K.p(x, y, rnd(0.2, 0.9), {
        vx: Math.cos(a) * s,
        vz: Math.sin(a) * s,
        vy: rnd(0.4, 1) * sp,
        g: 14,
        life: rnd(0.8, 2),
        s: size * rnd(0.6, 1.5),
        c: mul(col, q),
        sp: sprite ?? G.sp,
        rot: rnd(TAU),
        vr: rnd(-14, 14),
        lit: G.lit,
        add: G.add,
        ground: true,
        fo: 0.25,
      });
    });
  }
  motes(x: number, y: number, n: number, c: C3, r: number, sp: number = SP.orb) {
    const K = this.k;
    K.many(n, () => {
      const a = rnd(TAU),
        d = Math.sqrt(Math.random()) * r;
      K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0.1, 1), {
        vy: rnd(0.8, 2.6),
        life: rnd(0.6, 1.4),
        s: rnd(0.035, 0.08) * (sp === SP.orb ? 1.3 : 2.2),
        c,
        sp,
        add: 1,
        turb: 3,
        drag: 0.6,
      });
    });
  }
  fireball(x: number, y: number, r: number, n: number, z = 0.7, P = PAL.fire) {
    const K = this.k;
    K.many(n, () => {
      const a = rnd(TAU),
        s = rnd(0.3, 1) * r * 2.6;
      K.p(x + Math.cos(a) * r * 0.12, y + Math.sin(a) * r * 0.12, z * rnd(0.5, 1.2), {
        vx: Math.cos(a) * s,
        vz: Math.sin(a) * s,
        vy: rnd(0.4, 2.2) * Math.sqrt(r),
        drag: 3.6,
        life: rnd(0.3, 0.62),
        s: 0.3 * Math.sqrt(r),
        s1: rnd(0.6, 0.95) * Math.sqrt(r),
        c: P.hot,
        c1: mul(P.mid, 0.6),
        sp: SP.fire,
        n: 4,
        rot: rnd(TAU),
        vr: rnd(-3, 3),
        add: 0.3,
        a: 0.66,
        fi: 0.04,
        fo: 0.6,
      });
    });
  }
  ice(x: number, y: number, n: number, r: number) {
    const K = this.k,
      P = PAL.cold;
    K.many(n, () => {
      const a = rnd(TAU),
        s = rnd(0.4, 1) * r * 4;
      K.p(x, y, rnd(0.3, 1.3), {
        vx: Math.cos(a) * s,
        vz: Math.sin(a) * s,
        vy: rnd(1, 5),
        g: 13,
        life: rnd(0.5, 1.1),
        s: rnd(0.07, 0.17),
        c: P.hot,
        c1: P.mid,
        sp: SP.chip,
        vr: rnd(-12, 12),
        rot: rnd(TAU),
        add: 0.35,
        ground: true,
        fo: 0.3,
      });
    });
    this.smoke(x, y, 7, 0.6, [0.45, 0.6, 0.75], r * 0.6, 0.8);
    K.flash(x, y, 1, r * 2.6, P.light, 0.3, 1);
    K.decal({ x, y, r: r * 0.95, s: SHAPE.frost, c: [0.2, 0.27, 0.35], k: 0.6, g: P.ink, life: 7, grow: 0.06 });
  }
  /** Goes up when a boss dies, and every warning still on the floor goes out. */
  private quench = 0;
  /** How often each of them has been stopped in the middle of something. */
  private taken = new Map<number, number>();
  /** Whether a warning given now still holds later: nobody has died of it, and the one who gave it was not stopped. */
  private standing(by?: number) {
    const n = this.quench,
      k = by === undefined ? 0 : (this.taken.get(by) ?? 0);
    return () => n === this.quench && (by === undefined || (this.taken.get(by) ?? 0) === k);
  }
  /** It rang, and that was all: a ring that closes, the colour of old iron. */
  private clank(x: number, y: number, z: number, s: number) {
    const K = this.k;
    K.p(x, y, z, { life: 0.26, s: s * 1.25, s1: s * 0.7, c: [0.62, 0.66, 0.74], sp: SP.ring, add: 0.35, a: 0.9 });
    K.many(4, () => {
      const a = rnd(TAU);
      K.p(x, y, z, {
        vx: Math.cos(a) * 2.2,
        vz: Math.sin(a) * 2.2,
        vy: rnd(1, 2.4),
        g: 12,
        life: 0.4,
        s: 0.05,
        c: [0.7, 0.72, 0.78],
        sp: SP.chip,
        vr: 9,
        add: 0.2,
      });
    });
  }
  /** What it had in hand comes apart: two halves of a ring, going down. */
  private snapped(u: Unit) {
    const K = this.k,
      z = 1.5 * (u.scale || 1),
      h = K.h(u.x, u.y) + z;
    K.run(0.42, k => {
      const a = 1 - k * k,
        m = K.calm ? 0.3 : k,
        s = 0.42 + 0.12 * m;
      for (const e of [-1, 1])
        K.batch.put(
          u.x + e * 0.24 * m,
          h - 0.55 * m * m,
          u.y - e * 0.24 * m,
          s,
          SP.slash,
          1.5,
          1.25,
          0.8,
          a,
          (e < 0 ? 0 : Math.PI) + e * 0.7 * m,
          0.4,
        );
    });
  }
  private recent: { x: number; y: number; t: number }[] = [];
  blast(x: number, y: number, r: number, e: string, k = 1) {
    const K = this.k,
      P = E(e);
    if (e === 'cold') {
      this.ice(x, y, 24, r);
      K.ring(x, y, r, P.mid, 0.3, { sp: SP.ringsoft });
      return;
    }
    // a chain of explosions should read as many blasts, not as one white screen
    const now = performance.now();
    this.recent = this.recent.filter(b => now - b.t < 450);
    const near = this.recent.filter(b => Math.hypot(b.x - x, b.y - y) < 4).length;
    this.recent.push({ x, y, t: now });
    k /= 1 + near * 0.7;
    if (K.calm) k *= 0.45;
    if (e === 'light') {
      this.nova(x, y, r, 'light');
      return;
    }
    this.fireball(x, y, r * 0.8, 11 * k, 0.7, P);
    K.ring(x, y, r * 1.1, P.mid, 0.28, { sp: SP.ringsoft });
    K.flash(x, y, 1.1, r * 3.2, P.light, 0.42 * k, 1.5);
    this.sparks(x, y, 0.6, 12 * k, P, 6.5);
    K.many(6 * k, () => {
      const a = rnd(TAU),
        d = rnd(r * 0.6);
      K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.7, {
        vy: rnd(0.9, 2),
        vx: Math.cos(a) * 0.6,
        vz: Math.sin(a) * 0.6,
        life: rnd(0.8, 1.5),
        s: 0.4,
        s1: rnd(0.9, 1.4) * Math.sqrt(r),
        c: e === 'rad' ? [0.4, 0.33, 0.2] : P.dark,
        sp: SP.smoke,
        a: e === 'rad' ? 0.18 : 0.5,
        rot: rnd(TAU),
        vr: rnd(-0.7, 0.7),
        delay: 0.1,
        lit: 0.6,
      });
    });
    K.decal({
      x,
      y,
      r: r * 0.95,
      s: SP.scorch,
      c: e === 'rad' ? [0.1, 0.075, 0.035] : e === 'pois' ? [0.03, 0.05, 0.01] : [0.01, 0.009, 0.008],
      k: 0.85,
      g: P.ink,
      life: 18,
      gl: 1.4,
    });
  }
  nova(x: number, y: number, r: number, e: string, soft?: number) {
    const K = this.k,
      P = E(e);
    const life = 0.22 + r * 0.045;
    K.ring(x, y, r, P.hot, life + 0.08, { sp: SP.ring, z: 0.25 });
    K.ring(x, y, r * 0.98, mul(P.mid, 0.8), life + 0.16, { sp: SP.ringsoft, z: 0.12 });
    K.flash(x, y, 1.2, r * 2.2, P.light, 0.4, soft ? 0.6 : 1.2);
    if (soft) return;
    const n = Math.round(14 + r * 7);
    if (e === 'cold') {
      K.many(n, (i, m) => {
        const a = (i / m) * TAU + rnd(0.1);
        K.p(x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4, 0.35, {
          vx: (Math.cos(a) * r) / life,
          vz: (Math.sin(a) * r) / life,
          life: life * 1.1,
          s: rnd(0.2, 0.42),
          c: P.hot,
          c1: P.mid,
          sp: SP.shard,
          mode: MODE.vel,
          rot: Math.PI / 2,
          add: 0.4,
          fo: 0.35,
        });
      });
      K.decal({
        x,
        y,
        r: r * 1.02,
        s: SHAPE.frost,
        c: [0.2, 0.27, 0.35],
        k: 0.55,
        g: mul(P.ink, 1.4),
        life: 6,
        grow: life * 0.5,
      });
      this.smoke(x, y, 10, 0.8, [0.4, 0.52, 0.66], r * 0.8, 0.9);
    } else if (e === 'light') {
      K.many(7 + r, (i, m) => {
        const a = (i / m) * TAU + rnd(0.4);
        const g = K.h(x, y);
        K.bolt(
          x,
          y,
          g + 0.8,
          x + Math.cos(a) * r,
          y + Math.sin(a) * r,
          K.h(x + Math.cos(a) * r, y + Math.sin(a) * r) + 0.4,
          P,
          rnd(0.16, 0.28),
          0.07,
          0.5,
        );
      });
      this.sparks(x, y, 0.7, n * 0.6, P, r * 1.6);
    } else {
      K.many(n, (i, m) => {
        const a = (i / m) * TAU + rnd(0.1);
        K.p(x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4, 0.5, {
          vx: (Math.cos(a) * r) / life,
          vz: (Math.sin(a) * r) / life,
          vy: rnd(0, 0.8),
          drag: 0.6,
          life: life * 1.3,
          s: rnd(0.25, 0.5),
          c: P.hot,
          c1: P.mid,
          sp: e === 'rad' ? SP.needle : SP.fire,
          n: e === 'rad' ? 1 : 4,
          mode: MODE.vel,
          rot: Math.PI / 2,
          add: 0.9,
          fo: 0.5,
        });
      });
      K.decal({
        x,
        y,
        r,
        s: e === 'rad' ? SHAPE.sun : SP.scorch,
        c: [0.03, 0.02, 0.01],
        k: 0.35,
        g: mul(P.ink, 1.2),
        life: 2.2,
        gl: 0.9,
        fade: 0.8,
      });
    }
  }
  gore(x: number, y: number, z: number, kind: Gore, n: number, dx: number, dy: number, k = 1) {
    const K = this.k,
      G = GC[kind];
    K.many(n, () => {
      const a = rnd(TAU),
        s = rnd(0.3, 1) * 2.4 * k;
      const f = rnd(0.4, 1.4) * 4 * k;
      K.p(x, y, z + rnd(-0.2, 0.3), {
        vx: Math.cos(a) * s + dx * f,
        vz: Math.sin(a) * s + dy * f,
        vy: rnd(0.4, 3.4) * k,
        g: kind === 'wisp' ? -1 : 13,
        drag: kind === 'wisp' ? 2 : 0.4,
        life: rnd(0.5, 1.1),
        s: rnd(0.05, 0.13) * (kind === 'wisp' ? 3 : kind === 'moth' ? 2.4 : kind === 'ash' ? 2.6 : 1.15),
        c: mul(G.c, rnd(0.7, 1.2)),
        sp: G.sp,
        mode: G.sp === SP.tear ? MODE.vel : MODE.bill,
        rot: G.sp === SP.tear ? Math.PI : rnd(TAU),
        vr: rnd(-10, 10),
        lit: G.lit,
        add: G.add,
        ground: true,
        fo: 0.3,
      });
    });
    if (G.k > 0 && Math.random() < 0.35 + n * 0.02) {
      const d = rnd(0.3, 1.1) * k;
      K.decal({
        x: x + dx * d + rnd(-0.3, 0.3),
        y: y + dy * d + rnd(-0.3, 0.3),
        r: rnd(0.25, 0.5) * Math.sqrt(k) * (n > 12 ? 1.5 : 1),
        s: [SP.splat, SP.splat2, SP.splat3][(Math.random() * 3) | 0],
        c: G.stain,
        k: G.k,
        life: kind === 'blood' ? 45 : 22,
      });
    }
  }

  // ---------------------------------------------------------------- events
  event(e: any) {
    const K = this.k,
      H = this.host;
    switch (e.t) {
      case 'fx':
        K.batch.keep = !!e.foe;
        this.f[e.id]?.(e.x, e.y, e);
        K.batch.keep = false;
        return;
      case 'hit': {
        const u = H.unit(e.u);
        if (!u) return;
        const s = H.unit(e.src);
        const P = E(e.e);
        let dx = 0,
          dy = 0;
        if (s && s !== u) {
          const l = Math.hypot(e.x - s.x, e.y - s.y) || 1;
          dx = (e.x - s.x) / l;
          dy = (e.y - s.y) / l;
        }
        const f = clamp(e.d / Math.max(1, u.maxHp), 0, 0.6);
        const z = 0.95 * Math.min(1.8, u.scale || 1);
        if (e.dot) {
          if (Math.random() < 0.4) {
            if (e.e === 'fire')
              K.p(e.x + rnd(-0.2, 0.2), e.y + rnd(-0.2, 0.2), rnd(0.4, 1.3), {
                vy: 1.4,
                life: 0.5,
                s: 0.26,
                s1: 0.08,
                c: PAL.fire.hot,
                c1: PAL.fire.mid,
                sp: SP.fire,
                n: 4,
                add: 0.95,
                rot: rnd(TAU),
              });
            else if (e.e === 'phys') this.gore(e.x, e.y, z, goreOf(u), 3, 0, 0, 0.7);
          }
          return;
        }
        // most of it was turned aside: a small burst, and a dull ring where it met something hard
        const dull = e.res >= 40,
          big = (e.crit || e.heavy) && !dull;
        if (dull) this.clank(e.x - dx * 0.3, e.y - dy * 0.3, z, 0.28);
        this.gore(
          e.x,
          e.y,
          z,
          goreOf(u),
          Math.round((4 + f * 22 + (big ? 6 : 0)) * (dull ? 0.5 : 1)),
          dx,
          dy,
          big ? 1.35 : 1,
        );
        K.p(e.x - dx * 0.25, e.y - dy * 0.25, z, {
          life: big ? 0.18 : 0.12,
          s: big ? 0.75 : 0.42,
          s1: big ? 1.05 : 0.6,
          c: mul(P.hot, 0.8),
          sp: SP.star,
          add: 1,
          rot: rnd(TAU),
          a: 0.85,
          fi: 0.01,
        });
        if (e.e === 'fire') {
          this.fireball(e.x, e.y, 0.5, 4, z);
          K.flash(e.x, e.y, 1, 2.6, P.light, 0.18, 0.7, 0);
        } else if (e.e === 'cold') {
          K.many(5, () => {
            const a = rnd(TAU);
            K.p(e.x, e.y, z, {
              vx: Math.cos(a) * 3,
              vz: Math.sin(a) * 3,
              vy: rnd(1, 3),
              g: 11,
              life: 0.6,
              s: 0.1,
              c: P.hot,
              sp: SP.chip,
              vr: 9,
              add: 0.4,
              ground: true,
            });
          });
          K.flash(e.x, e.y, 1, 2.4, P.light, 0.18, 0.6, 0);
        } else if (e.e === 'light') {
          this.sparks(e.x, e.y, z, 6, P, 5);
          K.flash(e.x, e.y, 1, 2.8, P.light, 0.14, 0.7, 0);
        } else if (e.e === 'pois')
          K.many(5, () =>
            K.p(e.x + rnd(-0.3, 0.3), e.y + rnd(-0.3, 0.3), z, {
              vy: rnd(0.5, 1.4),
              life: 0.7,
              s: 0.07,
              s1: 0.13,
              c: [0.6, 1.1, 0.25],
              sp: SP.bubble,
              a: 0.8,
            }),
          );
        else if (e.e === 'rad') {
          this.sparks(e.x, e.y, z, 6, P, 4);
          K.flash(e.x, e.y, 1, 2.8, P.light, 0.2, 0.7, 0);
        } else if (big) this.sparks(e.x, e.y, z, 7, P, 6);
        return;
      }
      case 'block': {
        const u = H.unit(e.u);
        if (!u) return;
        const x = u.x + Math.sin(u.a) * 0.5,
          y = u.y + Math.cos(u.a) * 0.5;
        this.sparks(x, y, 1.1, 9, PAL.rad, 5);
        K.p(x, y, 1.1, { life: 0.16, s: 0.3, s1: 0.5, c: [1.6, 1.4, 1], sp: SP.ring, add: 1 });
        K.flash(x, y, 1.1, 2.6, PAL.rad.light, 0.14, 0.7, 0);
        return;
      }
      case 'absorb': {
        const u = H.unit(e.u);
        if (u) K.p(u.x, u.y, 1, { life: 0.22, s: 0.8, s1: 1.05, c: [0.9, 0.75, 0.4], sp: SP.lens, add: 0.8, a: 0.5 });
        return;
      }
      case 'immune': {
        const u = H.unit(e.u);
        if (u) this.clank(u.x, u.y, 1.1 * Math.min(2, u.scale || 1), 0.4 * Math.min(2.2, u.scale || 1));
        return;
      }
      case 'miss':
      case 'slip':
      case 'evade': {
        const u = H.unit(e.u);
        if (u)
          K.p(u.x, u.y, 1, { life: 0.25, s: 0.4, s1: 0.9, c: [0.6, 0.62, 0.7], sp: SP.wisp, a: 0.4, rot: rnd(TAU) });
        return;
      }
      case 'heal': {
        const u = H.unit(e.u);
        if (u && e.v > u.maxHp * 0.03)
          this.motes(u.x, u.y, Math.min(14, 3 + (e.v / u.maxHp) * 30), [1.5, 0.35, 0.25], 0.5);
        return;
      }
      case 'drink': {
        const u = H.unit(e.u);
        if (!u) return;
        const c: C3 = e.k === 'red' ? [1.9, 0.25, 0.16] : [0.3, 0.6, 2];
        K.run(0.6, (k, t) => {
          const g = K.h(u.x, u.y);
          for (let i = 0; i < 2; i++)
            K.batch.put(
              u.x,
              g + 0.2 + k * 1.6,
              u.y,
              0.8 - k * 0.2,
              SP.slash,
              c[0],
              c[1],
              c[2],
              (1 - k) * 0.8,
              -t * 12 - i * 3.14,
              0.9,
              MODE.flat,
            );
        });
        this.motes(u.x, u.y, 14, c, 0.6);
        K.flash(u.x, u.y, 1, 4, c, 0.6, 0.8, 0);
        return;
      }
      case 'die':
        this.taken.set(e.u, (this.taken.get(e.u) ?? 0) + 1);
        this.death(e);
        return;
      case 'summon': {
        this.f.rise(e.x, e.y, {});
        K.flash(e.x, e.y, 0.8, 3, [0.5, 1, 0.8], 0.4, 0.7, 0);
        return;
      }
      case 'unsummon':
        this.smoke(e.x, e.y, 7, 0.6, [0.25, 0.27, 0.28], 0.5);
        return;
      case 'wake':
        this.chips(e.x, e.y, 18, 'stone', 5);
        this.dust(e.x, e.y, 12, 1.1, 1.2, [0.34, 0.33, 0.34]);
        return;
      case 'dodge': {
        const u = H.unit(e.u);
        if (u) this.dust(u.x, u.y, 7, 0.6);
        return;
      }
      case 'projEnd':
        this.impact(e);
        return;
      case 'bossDead':
        this.quench++;
        this.taken.clear();
        return;
      case 'broken': {
        const u = H.unit(e.u);
        if (e.self || !u) return;
        this.taken.set(e.u, (this.taken.get(e.u) ?? 0) + 1);
        if (e.big) this.snapped(u);
        return;
      }
      case 'warn': {
        const seed = rnd(1),
          on = this.standing(e.by),
          line = alarmOf(e.c),
          c = mul(line, 0.68);
        K.run(e.dur, (k, t) => {
          if (!on()) return;
          K.mark(
            e.x,
            e.y,
            e.r,
            SHAPE.warn,
            0,
            0.8,
            [0.05, 0.008, 0.004],
            mul(c, 0.55 + 0.55 * k),
            k,
            seed,
            1,
            (e.inner ?? 0) / e.r,
          );
          K.alarm.circle(e.x, e.y, e.r, k, line, Math.min(1, t * 9), e.inner);
        });
        return;
      }
      case 'warnLine': {
        const seed = rnd(1),
          on = this.standing(e.by),
          line = alarmOf(e.c),
          c = mul(line, 0.68);
        K.run(e.dur, (k, t) => {
          if (!on()) return;
          const L = e.len;
          K.alarm.lane(e.x, e.y, e.a, L, e.w, k, line, Math.min(1, t * 9));
          K.mark(
            e.x + (Math.sin(e.a) * L) / 2,
            e.y + (Math.cos(e.a) * L) / 2,
            L / 2,
            SHAPE.beam,
            e.a,
            0.8,
            [0.05, 0.008, 0.004],
            mul(c, 0.55 + 0.55 * k),
            k,
            seed,
            e.w / L,
          );
        });
        return;
      }
      case 'safe':
        K.run(e.dur, (k, t) => {
          const a = Math.min(1, k * 6) * (k > 0.9 ? (1 - k) / 0.1 : 1);
          K.alarm.spared(e.x, e.y, e.r, [0.7, 1.25, 2.2], a);
          K.mark(
            e.x,
            e.y,
            e.r,
            SHAPE.runes,
            0,
            0.5 * a,
            [0.01, 0.015, 0.03],
            mul([0.35, 0.65, 1.4], a * (0.9 + 0.3 * Math.sin(t * 7))),
          );
          K.batch.put(e.x, K.h(e.x, e.y) + 1.6, e.y, e.r * 0.9, SP.shaft, 0.2, 0.35, 0.7, a * 0.5, 0, 1, MODE.up);
          if (Math.random() < 0.3) this.motes(e.x, e.y, 1, [0.5, 0.9, 1.8], e.r);
        });
        return;
      case 'conj': {
        const x = e.x,
          y = e.y;
        if (e.k === 'shatter') {
          this.ice(x, y, 18, 1.4);
          this.sparks(x, y, 1, 8, PAL.light, 6);
        } else if (e.k === 'scald') this.f.steam(x, y, { r: 1.6 });
        else {
          K.flash(x, y, 1.2, 5, PAL.rad.light, 0.35, 1.3);
          K.ring(x, y, 1.8, PAL.rad.hot, 0.28);
          this.sparks(x, y, 1, 10, PAL.fire, 6);
        }
        return;
      }
      case 'emberFull': {
        const u = H.me;
        this.motes(u.x, u.y, 18, PAL.rad.hot, 0.8);
        K.ring(u.x, u.y, 1.8, PAL.rad.mid, 0.5);
        K.flash(u.x, u.y, 1.2, 5, PAL.rad.light, 0.7, 0.9, 0);
        return;
      }
      case 'rite': {
        const u = H.unit(e.u);
        if (u) {
          this.f.shift(u.x, u.y, { u: u.id });
          K.ring(u.x, u.y, 2.2, [1, 1.3, 1.7], 0.5);
        }
        return;
      }
      case 'tele': {
        const u = H.unit(e.u);
        if (u) this.f.blink(u.x, u.y, {});
        return;
      }
    }
  }
  private death(e: any) {
    const K = this.k;
    const u = this.host.unit(e.u);
    if (!u) return;
    const G = goreOf(u),
      sc = u.scale || 1;
    const me = this.host.me;
    const l = Math.hypot(e.x - me.x, e.y - me.y) || 1;
    const dx = (e.x - me.x) / l,
      dy = (e.y - me.y) / l;
    const over = clamp(e.over * 1.6, 0, 1);
    this.gore(e.x, e.y, 0.9 * sc, G, 14 + over * 26, dx, dy, 1.15 + over * 0.7);
    if (over > 0.35 && (G === 'blood' || G === 'ichor')) {
      this.chips(e.x, e.y, 6, 'bone', 5.5);
      this.chips(e.x, e.y, 6 + over * 8, 'blood', 5.5, [0.3, 0.02, 0.018], SP.rock, 0.13);
    }
    if (GC[G].k > 0)
      setLater(K, 0.45, () =>
        K.decal({
          x: e.x + dx * 0.4,
          y: e.y + dy * 0.4,
          r: rnd(0.75, 1.05) * Math.sqrt(sc),
          s: G === 'blood' || G === 'ichor' ? SHAPE.pool : SP.splat3,
          c: GC[G].stain,
          k: GC[G].k * 0.9,
          life: 45,
          grow: 0.7,
        }),
      );
    if (e.frozen) this.ice(e.x, e.y, 26, 1.3 * sc);
    else if (e.e === 'fire' || e.burn) {
      this.fireball(e.x, e.y, 0.9 * sc, 9);
      this.f.ash(e.x, e.y, { r: 0.8 });
      K.flash(e.x, e.y, 1, 4, PAL.fire.light, 0.4);
      K.decal({
        x: e.x,
        y: e.y,
        r: 0.9 * sc,
        s: SP.scorch,
        c: [0.01, 0.009, 0.008],
        k: 0.8,
        g: PAL.fire.ink,
        life: 20,
      });
    } else if (e.e === 'light') {
      this.sparks(e.x, e.y, 0.9, 16, PAL.light, 7);
      K.flash(e.x, e.y, 1, 4, PAL.light.light, 0.25);
    } else if (e.e === 'rad') {
      this.motes(e.x, e.y, 16, PAL.rad.hot, 0.6);
      K.flash(e.x, e.y, 1, 4.5, PAL.rad.light, 0.5);
    } else if (e.e === 'pois') this.smoke(e.x, e.y, 9, 0.7, [0.2, 0.32, 0.08], 0.7);
    if (u.def === 'wickling' || u.def === 'chandler') this.f.snuff(e.x, e.y, {});
    if (u.boss) {
      for (let i = 0; i < 6; i++)
        setLater(K, i * 0.22, () => {
          this.blast(
            e.x + rnd(-1.4, 1.4),
            e.y + rnd(-1.4, 1.4),
            1.8,
            u.def === 'mothermarrow' ? 'pois' : u.def === 'cantorhollin' ? 'cold' : 'rad',
          );
        });
      this.host.shake(0.5, e.x, e.y);
      setLater(K, 1.4, () => this.f.sunrise(e.x, e.y, { r: 6 }));
    }
  }
  private impact(e: any) {
    const K = this.k;
    const x = e.x,
      y = e.y;
    switch (e.art) {
      case 'arrow':
      case 'javelin':
      case 'knife':
        if (e.wall) {
          this.sparks(x, y, 1, 4, PAL.phys, 3);
          this.chips(x, y, 3, 'stone', 2.4);
        }
        return;
      case 'mote':
        K.p(x, y, 1, { life: 0.22, s: 0.3, s1: 0.75, c: [1.2, 1, 0.7], sp: SP.ringsoft, add: 1 });
        this.sparks(x, y, 1, 5, PAL.rad, 3);
        K.flash(x, y, 1, 2.4, PAL.rad.light, 0.18, 0.6, 0);
        return;
      case 'iceshard':
        K.many(5, () => {
          const a = rnd(TAU);
          K.p(x, y, 1, {
            vx: Math.cos(a) * 3,
            vz: Math.sin(a) * 3,
            vy: rnd(1, 3),
            g: 12,
            life: 0.5,
            s: 0.09,
            c: PAL.cold.hot,
            sp: SP.chip,
            vr: 9,
            add: 0.4,
            ground: true,
          });
        });
        return;
      case 'spark':
        this.sparks(x, y, 0.8, 5, PAL.light, 4);
        return;
      case 'sunlance':
        K.p(x, y, 1, { life: 0.2, s: 0.5, s1: 1.2, c: PAL.rad.hot, sp: SP.star, add: 1 });
        this.sparks(x, y, 1, 8, PAL.rad, 6);
        return;
      case 'boulder':
        this.chips(x, y, 18, 'stone', 5.5, undefined, SP.rock, 0.2);
        this.dust(x, y, 14, 1.3, 1.2);
        return;
      case 'wax':
        K.many(6, () => {
          const a = rnd(TAU);
          K.p(x, y, 0.9, {
            vx: Math.cos(a) * 2,
            vz: Math.sin(a) * 2,
            vy: rnd(0.5, 2),
            g: 12,
            life: 0.6,
            s: 0.09,
            c: [1.3, 0.9, 0.45],
            sp: SP.tear,
            mode: MODE.vel,
            lit: 0.4,
            ground: true,
          });
        });
        K.decal({ x, y, r: 0.35, s: SP.splat, c: [0.6, 0.48, 0.28], k: 0.8, life: 14, g: [0.7, 0.3, 0.05] });
        K.flash(x, y, 1, 2, PAL.fire.light, 0.2, 0.5, 0);
        return;
      case 'bile':
        K.many(8, () => {
          const a = rnd(TAU);
          K.p(x, y, 0.8, {
            vx: Math.cos(a) * 2.6,
            vz: Math.sin(a) * 2.6,
            vy: rnd(1, 3),
            g: 12,
            life: 0.6,
            s: 0.12,
            c: [0.5, 0.85, 0.2],
            sp: SP.tear,
            mode: MODE.vel,
            lit: 0.4,
            ground: true,
          });
        });
        K.decal({ x, y, r: 0.6, s: SP.splat3, c: [0.07, 0.12, 0.02], k: 0.85, life: 14, g: PAL.pois.ink });
        return;
      case 'tear':
      case 'note':
        K.p(x, y, 1, { life: 0.25, s: 0.2, s1: 0.7, c: [0.6, 1.2, 1.3], sp: SP.ring, add: 1 });
        this.sparks(x, y, 1, 4, PAL.water, 3);
        return;
      case 'gold':
      case 'ray':
        this.sparks(x, y, 1, 5, PAL.rad, 4);
        K.flash(x, y, 1, 2, PAL.rad.light, 0.15, 0.6, 0);
        return;
      case 'bone':
        this.chips(x, y, 6, 'bone', 3.4);
        return;
      case 'dirt':
        this.dust(x, y, 6, 0.6, 1, [0.18, 0.14, 0.1]);
        this.chips(x, y, 5, 'wood', 3, [0.15, 0.11, 0.07], SP.lump, 0.12);
        return;
      case 'crow':
      case 'gull':
        K.many(6, () =>
          K.p(x, y, 1, {
            vx: rnd(-1.6, 1.6),
            vz: rnd(-1.6, 1.6),
            vy: rnd(0, 1.6),
            g: 1.4,
            drag: 1.6,
            life: rnd(0.8, 1.6),
            s: 0.13,
            c: e.art === 'gull' ? [0.9, 0.95, 1.1] : [0.05, 0.05, 0.07],
            sp: SP.feather,
            rot: rnd(TAU),
            vr: rnd(-4, 4),
            lit: e.art === 'gull' ? 0 : 0.8,
            add: e.art === 'gull' ? 0.7 : 0,
          }),
        );
        return;
      case 'twister':
        this.dust(x, y, 10, 1, 1.2);
        return;
      case 'censer':
        this.smoke(x, y, 5, 0.5, [0.3, 0.26, 0.2], 0.4);
        return;
      case 'wheel':
        this.sparks(x, y, 0.8, 6, PAL.phys, 4);
        return;
    }
  }
}
/** Run something once, a moment from now, on the effects clock. */
export function setLater(K: FxKit, t: number, f: () => void) {
  if (t <= 0) {
    f();
    return;
  }
  let done = false;
  K.run(t + 0.5, (_k, q) => {
    if (!done && q >= t) {
      done = true;
      f();
    }
  });
}
