import * as THREE from 'three';
import type { Proj, Unit, Zone } from '../sim/types';
import type { World } from '../sim/world';
import { riteRadius } from '../data/skills/paladin';
import type { Assets } from './assets';
import type { Flame, Kit } from './dresser';
import type { LightField } from './lightfield';
import { CASTER } from './engine';
import { C3, clamp, FxKit, MODE, mul, PAL, rnd, SHAPE, SP, ss, TAU } from './fxkit';

const MESH: Record<string, [string, number]> = {
  arrow: ['proj_arrow', 1.15],
  firearrow: ['proj_arrow', 1.15],
  javelin: ['proj_javelin', 1.2],
  knife: ['proj_knife', 1.35],
  wheel: ['proj_wheel', 1.4],
  firepot: ['proj_pot', 1.5],
  boulder: ['proj_boulder', 1.25],
  bone: ['proj_bone', 1.3],
};
/** Across the picture, in the world: the camera of the game never turns. */
const SIDE = Math.SQRT1_2;
/** Things in flight and things on the ground that keep happening: drawn from the live simulation every frame. */
export class Shots {
  group = new THREE.Group();
  private pools = new Map<string, { list: THREE.Mesh[]; n: number }>();
  flames: Flame[] = [];
  private zoneSeeds = new Map<number, number>();
  private odd = 0;
  constructor(
    private a: Assets,
    private kit: Kit,
    private k: FxKit,
  ) {}
  mesh(model: string): THREE.Mesh | null {
    if (!this.a.has(model)) return null;
    let p = this.pools.get(model);
    if (!p) this.pools.set(model, (p = { list: [], n: 0 }));
    let m = p.list[p.n++];
    if (!m) {
      m = new THREE.Mesh(this.a.geo(model), this.kit.plain);
      m.frustumCulled = false;
      m.layers.enable(CASTER);
      p.list.push(m);
      this.group.add(m);
    }
    m.visible = true;
    m.scale.setScalar(1);
    m.rotation.set(0, 0, 0);
    return m;
  }
  begin() {
    for (const p of this.pools.values()) p.n = 0;
    this.flames.length = 0;
    this.odd++;
  }
  end() {
    for (const p of this.pools.values()) for (let i = p.n; i < p.list.length; i++) p.list[i].visible = false;
  }
  private fire(x: number, y: number, z: number, s: number, seed: number) {
    this.flames.push({ x, y: z, z: y, s, fire: true, seed, c: 0, own: !this.k.batch.keep });
  }

  proj(p: Proj, alpha: number, lf: LightField, dt: number) {
    const K = this.k,
      B = K.batch;
    const x = p.px + (p.x - p.px) * alpha,
      y = p.py + (p.y - p.py) * alpha;
    const g = K.h(x, y),
      z = g + p.z;
    const a = Math.atan2(p.vx, p.vy);
    const S = p.size ?? 1;
    const t = p.t;
    const often = Math.random() < dt * 60 * K.detail;
    const foe = p.owner?.team === 1;
    B.keep = foe;
    const L = (c: C3, r: number, k = 1) => lf.add(x, y, z, r, c[0] * k, c[1] * k, c[2] * k, 0);
    if (foe) {
      K.mark(x, y, 0.42 * Math.max(1, S), SHAPE.disc, 0, 0.35, [0, 0, 0], [0.42, 0.09, 0.03]);
      K.alarm.shot(x, y, z, 0.2 * Math.max(1, S), [1.7, 0.42, 0.16]);
    }
    const q = MESH[p.art];
    if (q) {
      const m = this.mesh(q[0]);
      if (m) {
        m.position.set(x, z, y);
        m.scale.setScalar(q[1] * S);
        m.rotation.order = 'YXZ';
        const vz = p.arc ? Math.cos(clamp(t / p.life) * Math.PI) * p.arc * 1.2 : 0;
        m.rotation.set(-Math.atan2(vz, Math.hypot(p.vx, p.vy) * p.life * 0.5 || 1), a, 0);
        if (p.art === 'knife') m.rotation.z = t * 30;
        if (p.art === 'wheel') m.rotation.set(0, t * 24, 0);
        if (p.art === 'firepot' || p.art === 'bone') m.rotation.x = t * 13;
        if (p.art === 'boulder') {
          m.rotation.x = (t * Math.hypot(p.vx, p.vy)) / 0.62;
          m.position.y = g + 0.55 * S;
        }
      }
    }
    const back = (l: number): [number, number, number] => {
      const s = Math.hypot(p.vx, p.vy) || 1;
      return [x - (p.vx / s) * l, z, y - (p.vy / s) * l];
    };
    const trail = (l: number, w: number, c: C3, al: number) => {
      const b = back(Math.min(l, t * Math.hypot(p.vx, p.vy)));
      B.beam(b[0], b[1], b[2], x, z, y, w, SP.tear, c[0], c[1], c[2], al);
    };
    switch (p.art) {
      case 'arrow':
        trail(1.3, 0.05, [0.9, 0.85, 0.7], 0.35);
        return;
      case 'knife':
        trail(0.8, 0.06, [0.9, 0.9, 1], 0.4);
        return;
      case 'firearrow':
        this.puff(x, y, p.z, often, 0.3);
        trail(1.6, 0.16, PAL.fire.mid, 0.8);
        B.put(x, z, y, 0.55, SP.soft, 2, 0.9, 0.2, 0.7, 0, 1);
        L(PAL.fire.light, 4, 0.9);
        return;
      case 'javelin':
        trail(2.4, 0.13, PAL.light.mid, 0.8);
        if (Math.random() < 0.5) {
          const b = back(rnd(0.3, 1.6));
          K.bolt(
            b[0],
            b[2],
            z,
            b[0] + rnd(-0.8, 0.8),
            b[2] + rnd(-0.8, 0.8),
            z + rnd(-0.7, 0.3),
            PAL.light,
            0.1,
            0.045,
            0.3,
          );
        }
        L(PAL.light.light, 3.6, 0.9);
        return;
      case 'gull': {
        const f = 0.75 + 0.35 * Math.sin(t * 22);
        B.put(x, z + 0.1, y, 0.62, SP.gull, 1.5, 1.7, 1.9, 0.95, 0, 0.85, MODE.bill, 1, 0, 0, 0);
        B.put(x, z + 0.1 + 0.05 * f, y, 0.7, SP.soft, 0.4, 0.55, 0.7, 0.5, 0, 1);
        trail(1.5, 0.12, [0.7, 0.9, 1.1], 0.5);
        if (often && Math.random() < 0.12)
          K.p(x, y, p.z, {
            vy: 0.2,
            g: 0.6,
            life: 1.1,
            s: 0.09,
            c: [0.9, 1, 1.1],
            sp: SP.feather,
            add: 0.6,
            vr: 3,
            rot: rnd(TAU),
          });
        L([0.5, 0.7, 0.9], 3, 0.7);
        return;
      }
      case 'mote':
        B.put(x, z, y, 0.17, SP.orb, 2.4, 2, 1.3, 1, 0, 1);
        B.put(x, z, y, 0.42, SP.soft, 1.2, 0.85, 0.4, 0.6, 0, 1);
        trail(1, 0.1, [1.6, 1.1, 0.5], 0.7);
        L(PAL.rad.light, 3, 0.55);
        return;
      case 'wheel':
        B.put(x, z, y, 0.72, SP.slash, 1.2, 1.15, 1.2, 0.5, -t * 24, 0.8, MODE.flat);
        if (often && Math.random() < 0.35) this.sparky(x, y, 0.8, PAL.phys);
        return;
      case 'firepot':
        if (often) this.puff(x, y, p.z + 0.15, true, 0.14);
        L(PAL.fire.light, 3, 0.6);
        K.mark(x, y, 0.4, SHAPE.shadow, 0, 0.5, [0, 0, 0], [0, 0, 0]);
        return;
      case 'boulder':
        K.mark(x, y, 0.95 * S, SHAPE.shadow, 0, 0.75, [0, 0, 0], [0, 0, 0]);
        if (often)
          K.p(x - p.vx * 0.05, y - p.vy * 0.05, 0.1, {
            vx: rnd(-0.7, 0.7),
            vz: rnd(-0.7, 0.7),
            vy: rnd(0.3, 1.2),
            drag: 2,
            life: 0.8,
            s: 0.25,
            s1: 0.75,
            c: [0.28, 0.24, 0.19],
            sp: SP.smoke2,
            a: 0.4,
            rot: rnd(TAU),
            lit: 0.9,
          });
        return;
      case 'twister': {
        for (let i = 0; i < 6; i++) {
          const e = i / 5;
          const w = (0.3 + 0.62 * e) * (1 + 0.06 * Math.sin(t * 9 + i));
          B.put(
            x + Math.sin(t * 7 + i) * 0.1,
            g + 0.15 + e * 1.75,
            y + Math.cos(t * 7 + i) * 0.1,
            w,
            SP.spiral,
            0.3,
            0.33,
            0.3,
            0.42 - 0.04 * i,
            -t * 15 - i * 0.9,
            0.25,
            MODE.flat,
            1,
            0,
            0,
            0,
            0.8,
          );
        }
        if (often) {
          const q = rnd(TAU);
          K.p(x + Math.cos(q) * 0.5, y + Math.sin(q) * 0.5, 0.1, {
            vx: -Math.sin(q) * 4,
            vz: Math.cos(q) * 4,
            vy: rnd(2, 4),
            life: 0.6,
            s: 0.1,
            c: [0.085, 0.1, 0.035],
            sp: SP.leaf,
            vr: 8,
            lit: 0.9,
          });
          if (often)
            K.p(x, y, 0.1, {
              vx: rnd(-1, 1),
              vz: rnd(-1, 1),
              vy: rnd(1, 2.4),
              life: 0.7,
              s: 0.2,
              s1: 0.6,
              c: [0.2, 0.17, 0.12],
              sp: SP.smoke2,
              a: 0.3,
              rot: rnd(TAU),
              lit: 0.95,
            });
        }
        return;
      }
      case 'censer': {
        if (often)
          K.p(x, y, 1, {
            vy: rnd(0.2, 0.8),
            life: 0.9,
            s: 0.18,
            s1: 0.6,
            c: [0.42, 0.34, 0.22],
            sp: SP.smoke,
            a: 0.4,
            rot: rnd(TAU),
            lit: 0.4,
          });
        B.put(x, g + 1, y, 0.2, SP.orb, 2.8, 1.7, 0.6, 1, 0, 1);
        B.put(x, g + 1, y, 0.6, SP.soft, 1.5, 0.7, 0.18, 0.65, 0, 1);
        const o = p.owner;
        if (o) {
          const h = K.h(o.x, o.y) + 1.3;
          B.beam(o.x, h, o.y, x, g + 1.05, y, 0.025, SP.dash, 0.8, 0.6, 0.3, 0.8, 0.2);
        }
        L(PAL.fire.light, 4, 0.85);
        return;
      }
      case 'sunlance': {
        const s = Math.hypot(p.vx, p.vy) || 1;
        const dx = p.vx / s,
          dy = p.vy / s;
        B.beam(x - dx * 2.6, z, y - dy * 2.6, x + dx * 0.5, z, y + dy * 0.5, 0.34, SP.band, 2, 1.3, 0.45, 0.7);
        B.beam(x - dx * 1.9, z, y - dy * 1.9, x + dx * 0.55, z, y + dy * 0.55, 0.13, SP.band, 3.4, 3, 2.1, 1);
        B.put(x, z, y, 0.6, SP.star, 2.4, 1.8, 0.9, 0.8, t * 5, 1);
        if (often) this.sparky(x, y, p.z, PAL.rad);
        L(PAL.rad.light, 5, 1.1);
        return;
      }
      case 'hoarorb': {
        B.put(x, z, y, 0.5 * S * 0.6, SP.lens, 1, 1.6, 2.2, 0.9, t * 3, 0.6);
        for (let i = 0; i < 3; i++) B.put(x, z, y, 0.42 * S * 0.75, SP.snow, 1.3, 1.9, 2.5, 0.8, t * (2 + i) + i, 0.9);
        B.put(x, z, y, 1.15, SP.soft, 0.3, 0.6, 1.1, 0.7, 0, 1);
        if (often)
          K.p(x + rnd(-0.4, 0.4), y + rnd(-0.4, 0.4), p.z + rnd(-0.3, 0.3), {
            vy: rnd(-0.6, 0.2),
            life: 0.8,
            s: 0.35,
            s1: 0.8,
            c: [0.4, 0.55, 0.75],
            sp: SP.mist,
            a: 0.3,
            rot: rnd(TAU),
            lit: 0.3,
          });
        L(PAL.cold.light, 5.5, 1);
        return;
      }
      case 'iceshard': {
        const s = Math.hypot(p.vx, p.vy) || 1;
        B.put(x, z, y, 0.36 * S, SP.shard, 1.3, 1.9, 2.5, 1, Math.PI / 2, 0.45, MODE.vel, 0, p.vx / s, 0, p.vy / s);
        trail(1.3, 0.12 * S, PAL.cold.mid, 0.6);
        if (often && Math.random() < 0.3)
          K.p(x, y, p.z, { life: 0.5, s: 0.05, c: PAL.cold.hot, sp: SP.snow, add: 0.8, vr: 3 });
        L(PAL.cold.light, 2.6, 0.5);
        return;
      }
      case 'spark': {
        for (let i = 0; i < 2; i++)
          B.put(x, z - 0.35, y, 0.45 * rnd(0.7, 1.15), SP.spark, 1.9, 1.8, 2.7, 0.95, rnd(TAU), 1);
        B.put(x, z - 0.35, y, 0.15, SP.orb, 3, 3, 3, 1, 0, 1);
        K.mark(x, y, 0.5, SP.crack, rnd(TAU), 0, [0, 0, 0], mul(PAL.light.ink, 1.2));
        L(PAL.light.light, 3.2, 0.6);
        return;
      }
      case 'firebolt': {
        B.put(x, z, y, 0.24 * S, SP.orb, 3.4, 2.5, 1.1, 1, 0, 1);
        B.put(x, z, y, 0.7 * S, SP.soft, 1.9, 0.75, 0.14, 0.75, 0, 1);
        trail(1.7, 0.3 * S, PAL.fire.mid, 0.85);
        this.puff(x, y, p.z, often, 0.3 * S);
        L(PAL.fire.light, 5, 1.05);
        return;
      }
      case 'crow': {
        B.put(x, z, y, 0.55, SP.gull, 0.035, 0.035, 0.055, 1, 0.2 * Math.sin(t * 18), 0, MODE.bill, 1, 0, 0, 0, 0.2);
        trail(0.9, 0.09, [0.05, 0.04, 0.09], 0.6);
        if (often && Math.random() < 0.15)
          K.p(x, y, p.z, {
            g: 0.8,
            life: 1,
            s: 0.09,
            c: [0.05, 0.05, 0.07],
            sp: SP.feather,
            vr: 3,
            rot: rnd(TAU),
            lit: 0.6,
          });
        return;
      }
      case 'wax':
        B.put(x, z, y, 0.17, SP.orb, 2.3, 1.45, 0.6, 1, 0, 0.7);
        B.put(x, z, y, 0.5, SP.soft, 1.4, 0.6, 0.13, 0.6, 0, 1);
        trail(0.9, 0.12, [1.5, 0.75, 0.25], 0.7);
        L(PAL.fire.light, 3, 0.6);
        return;
      case 'tear': {
        const s = Math.hypot(p.vx, p.vy) || 1;
        B.put(x, z, y, 0.32, SP.tear, 0.8, 1.35, 1.8, 0.95, Math.PI, 0.65, MODE.vel, 0, p.vx / s, 0, p.vy / s);
        B.put(x, z, y, 0.5, SP.soft, 0.2, 0.45, 0.75, 0.6, 0, 1);
        L(PAL.ghost.light, 2.8, 0.6);
        return;
      }
      case 'bile': {
        B.put(x, z, y, 0.24, SP.orb, 0.9, 1.5, 0.28, 1, 0, 0.35);
        B.put(x, z, y, 0.5, SP.soft, 0.3, 0.7, 0.08, 0.6, 0, 1);
        if (often)
          K.p(x, y, p.z, {
            vx: rnd(-0.5, 0.5),
            vz: rnd(-0.5, 0.5),
            g: 7,
            life: 0.5,
            s: 0.08,
            c: [0.6, 1, 0.22],
            sp: SP.tear,
            mode: MODE.vel,
            ground: true,
          });
        L(PAL.pois.light, 3, 0.6);
        return;
      }
      case 'note': {
        B.put(x, z, y, 0.3 + 0.05 * Math.sin(t * 14), SP.ring, 0.9, 1.9, 1.8, 0.95, 0, 1);
        B.put(x, z, y, 0.16, SP.orb, 1.6, 2.4, 2.3, 1, 0, 1);
        B.put(x, z, y, 0.6, SP.soft, 0.25, 0.65, 0.6, 0.6, 0, 1);
        L([0.5, 1.2, 1.1], 3, 0.6);
        return;
      }
      case 'gold': {
        B.put(x, z, y, 0.24, SP.orb, 3, 2.1, 0.8, 1, 0, 1);
        B.put(x, z, y, 0.62, SP.soft, 1.6, 0.8, 0.18, 0.7, 0, 1);
        trail(1.1, 0.16, [2, 1.1, 0.3], 0.7);
        L(PAL.rad.light, 3.4, 0.7);
        return;
      }
      case 'ray': {
        const s = Math.hypot(p.vx, p.vy) || 1;
        B.beam(
          x - (p.vx / s) * 0.8,
          z,
          y - (p.vy / s) * 0.8,
          x + (p.vx / s) * 0.5,
          z,
          y + (p.vy / s) * 0.5,
          0.13,
          SP.band,
          3,
          2.3,
          1.1,
          1,
        );
        B.put(x, z, y, 0.4, SP.soft, 1.3, 0.8, 0.25, 0.6, 0, 1);
        L(PAL.rad.light, 2.6, 0.5);
        return;
      }
      case 'dirt':
        B.put(x, z, y, 0.24, SP.lump, 0.22, 0.16, 0.1, 1, t * 9, 0, MODE.bill, 1, 0, 0, 0, 0.9);
        if (often) K.p(x, y, p.z, { g: 5, life: 0.5, s: 0.06, c: [0.2, 0.15, 0.1], sp: SP.lump, lit: 0.9 });
        return;
      case 'bone':
        trail(0.8, 0.07, [0.8, 0.75, 0.6], 0.4);
        return;
      case 'throw':
        return;
    }
  }
  private puff(x: number, y: number, z: number, on: boolean, s: number) {
    if (on)
      this.k.p(x + rnd(-0.06, 0.06), y + rnd(-0.06, 0.06), z, {
        vx: rnd(-0.4, 0.4),
        vz: rnd(-0.4, 0.4),
        vy: rnd(0.2, 1),
        life: rnd(0.25, 0.5),
        s,
        s1: s * 0.3,
        c: PAL.fire.hot,
        c1: PAL.fire.mid,
        sp: SP.fire,
        n: 4,
        rot: rnd(TAU),
        add: 0.95,
        a: 0.85,
      });
  }
  private sparky(x: number, y: number, z: number, P: typeof PAL.fire) {
    const a = rnd(TAU);
    this.k.p(x, y, z, {
      vx: Math.cos(a) * 2,
      vz: Math.sin(a) * 2,
      vy: rnd(0, 2),
      g: 8,
      life: 0.4,
      s: 0.05,
      c: P.hot,
      sp: SP.streak,
      mode: MODE.vel,
      asp: 0.5,
      add: 1,
    });
  }

  zone(z: Zone, alpha: number, lf: LightField, dt: number) {
    const K = this.k,
      B = K.batch;
    const f = z.follow;
    const x = f ? f.px + (f.x - f.px) * alpha : z.x,
      y = f ? f.py + (f.y - f.py) * alpha : z.y;
    const g = K.h(x, y);
    if ((z.delay ?? 0) > 0) return;
    const t = z.t;
    B.keep = z.team === 1;
    let k = Math.min(1, t * 4) * Math.min(1, (z.dur - t) * 2.5);
    if (z.team === 0 && K.alarm.over(x, y, z.r)) k *= 0.5;
    if (k <= 0) return;
    let seed = this.zoneSeeds.get(z.id);
    if (seed === undefined) {
      this.zoneSeeds.set(z.id, (seed = Math.random()));
      if (this.zoneSeeds.size > 200) this.zoneSeeds.delete(this.zoneSeeds.keys().next().value!);
    }
    const r = z.r;
    const ch = (n: number) => Math.random() < n * dt * K.detail;
    const pt = (i: number): [number, number] => {
      const a = i * 2.39996 + seed! * 9,
        d = Math.sqrt((i + 0.5) / 12) * r * 0.85;
      return [x + Math.cos(a) * d, y + Math.sin(a) * d];
    };
    switch (z.art) {
      case 'poison':
        K.mark(x, y, r, SHAPE.pool, seed * 6, 0.85 * k, [0.045, 0.08, 0.012], mul(PAL.pois.ink, 0.75 * k), 0, seed);
        if (ch(9 * r)) {
          const a = rnd(TAU),
            d = Math.sqrt(Math.random()) * r * 0.85;
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.08, {
            vy: rnd(0.3, 0.9),
            life: rnd(0.5, 1),
            s: 0.03,
            s1: rnd(0.07, 0.13),
            c: [0.55, 1, 0.22],
            sp: SP.bubble,
            a: 0.85,
          });
        }
        if (ch(4 * r)) {
          const a = rnd(TAU),
            d = rnd(r * 0.8);
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.2, {
            vy: 0.35,
            life: 1.5,
            s: 0.4,
            s1: 1,
            c: [0.16, 0.28, 0.07],
            sp: SP.mist,
            a: 0.3,
            rot: rnd(TAU),
            lit: 0.5,
          });
        }
        lf.add(
          x,
          y,
          g + 0.5,
          r * 2,
          PAL.pois.light[0] * 0.5 * k,
          PAL.pois.light[1] * 0.5 * k,
          PAL.pois.light[2] * 0.5 * k,
          0,
        );
        return;
      case 'fire':
      case 'firewall': {
        const n = z.art === 'firewall' ? 2 : Math.max(2, Math.round(r * r * 1.7));
        K.mark(x, y, r * 1.05, SP.scorch, seed * 6, 0.7 * k, [0.01, 0.008, 0.007], mul(PAL.fire.ink, 0.55 * k));
        for (let i = 0; i < n; i++) {
          const [X, Y] = pt(i * (12 / n));
          this.fire(
            X,
            Y,
            K.h(X, Y) + 0.02,
            (0.55 + 0.3 * ((i * 0.618 + seed) % 1)) * k * (z.art === 'firewall' ? 1.25 : 1),
            (seed + i * 0.37) % 1,
          );
        }
        if (ch(6)) {
          const a = rnd(TAU),
            d = rnd(r);
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.5, {
            vy: rnd(1, 2.4),
            life: rnd(0.6, 1.2),
            s: 0.035,
            c: PAL.fire.hot,
            c1: PAL.fire.mid,
            sp: SP.orb,
            add: 1,
            turb: 5,
          });
        }
        if (ch(3))
          K.p(x + rnd(-r, r) * 0.6, y + rnd(-r, r) * 0.6, 1, {
            vy: 1.2,
            life: 1.4,
            s: 0.3,
            s1: 0.9,
            c: PAL.fire.dark,
            sp: SP.smoke,
            a: 0.32,
            rot: rnd(TAU),
          });
        const fl = 0.8 + 0.12 * Math.sin(K.time * 17 + seed * 50) + 0.08 * Math.sin(K.time * 29 + seed * 20);
        lf.add(
          x,
          y,
          g + 0.9,
          2.6 + r * 1.5,
          PAL.fire.light[0] * fl * k * 0.8,
          PAL.fire.light[1] * fl * k * 0.8,
          PAL.fire.light[2] * fl * k * 0.8,
          1,
        );
        return;
      }
      case 'molten':
        K.mark(x, y, r * 1.1, SHAPE.pool, seed * 6, 0.9 * k, [0.03, 0.012, 0.004], mul([1.25, 0.42, 0.05], k), 0, seed);
        if (ch(5)) {
          const a = rnd(TAU),
            d = rnd(r * 0.8);
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.1, {
            vy: rnd(1.5, 3.4),
            g: 7,
            life: 0.9,
            s: 0.06,
            c: PAL.rad.hot,
            c1: PAL.fire.mid,
            sp: SP.orb,
            add: 1,
            ground: true,
          });
        }
        lf.add(x, y, g + 0.5, r * 3, 0.75 * k, 0.32 * k, 0.06 * k, 0);
        return;
      case 'arrowrain': {
        K.mark(x, y, r, SHAPE.ring, 0, 0.3 * k, [0, 0, 0], mul([0.35, 0.3, 0.2], k));
        if (ch(48))
          for (let i = 0; i < 2; i++) {
            const a = rnd(TAU),
              d = Math.sqrt(Math.random()) * r;
            const X = x + Math.cos(a) * d,
              Y = y + Math.sin(a) * d;
            const T = 0.22;
            K.p(X - 2.2, Y - 2.2, 8, {
              vx: 2.2 / T,
              vz: 2.2 / T,
              vy: -8 / T,
              life: T,
              s: 0.5,
              c: [1, 0.92, 0.75],
              sp: SP.streak,
              mode: MODE.vel,
              asp: 0.012,
              add: 0.5,
              a: 0.8,
              fo: 0.05,
              fi: 0.05,
            });
            K.run(T + 0.9, (_q, tt) => {
              if (tt < T) return;
              const e = (tt - T) / 0.9;
              const h = K.h(X, Y);
              B.beam(X - 0.16, h + 0.55, Y - 0.16, X, h, Y, 0.028, SP.solid, 0.4, 0.3, 0.19, 1 - e, 0);
            });
            if (Math.random() < 0.4)
              K.p(X, Y, 0.1, {
                vy: 0.8,
                delay: T,
                life: 0.5,
                s: 0.12,
                s1: 0.4,
                c: [0.28, 0.24, 0.19],
                sp: SP.smoke2,
                a: 0.4,
                lit: 0.9,
              });
          }
        return;
      }
      case 'blizzard': {
        K.mark(x, y, r, SHAPE.frost, 0, 0.7 * k, [0.42, 0.52, 0.62], mul(PAL.cold.ink, 0.5 * k), 0, seed);
        if (ch(60))
          for (let i = 0; i < 2; i++) {
            const a = rnd(TAU),
              d = Math.sqrt(Math.random()) * r;
            const X = x + Math.cos(a) * d,
              Y = y + Math.sin(a) * d;
            const T = 0.34;
            K.p(X - 1.6, Y - 1.6, 7, {
              vx: 1.6 / T,
              vz: 1.6 / T,
              vy: -7 / T,
              life: T,
              s: rnd(0.2, 0.42),
              c: PAL.cold.hot,
              sp: SP.shard,
              mode: MODE.vel,
              rot: Math.PI / 2,
              asp: 0.01,
              add: 0.4,
              fo: 0.05,
              fi: 0.1,
            });
            if (Math.random() < 0.5)
              K.p(X, Y, 0.1, {
                delay: T,
                vy: 1.4,
                vx: rnd(-1, 1),
                vz: rnd(-1, 1),
                g: 6,
                life: 0.4,
                s: 0.09,
                c: PAL.cold.hot,
                sp: SP.chip,
                vr: 9,
                add: 0.4,
              });
          }
        if (ch(26)) {
          const a = rnd(TAU),
            d = Math.sqrt(Math.random()) * r * 1.1;
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0.5, 3), {
            vx: -Math.sin(a) * 3.4,
            vz: Math.cos(a) * 3.4,
            vy: -0.8,
            life: 1,
            s: rnd(0.05, 0.1),
            c: [0.9, 1.1, 1.3],
            sp: SP.snow,
            a: 0.9,
            add: 0.4,
            vr: 2,
          });
        }
        if (ch(9)) {
          const a = rnd(TAU),
            d = rnd(r);
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.5, {
            vx: -Math.sin(a) * 1.5,
            vz: Math.cos(a) * 1.5,
            life: 1.3,
            s: 0.7,
            s1: 1.5,
            c: [0.42, 0.52, 0.66],
            sp: SP.mist,
            a: 0.28,
            rot: rnd(TAU),
            lit: 0.4,
          });
        }
        lf.add(x, y, g + 1.5, r * 1.8, 0.3 * k, 0.6 * k, 1.1 * k, 0);
        return;
      }
      case 'hallowed':
        K.mark(
          x,
          y,
          r,
          SHAPE.runes,
          K.time * 0.1,
          0.5 * k,
          [0.06, 0.04, 0.015],
          mul([1, 0.68, 0.22], (0.8 + 0.2 * Math.sin(t * 4)) * k),
        );
        if (ch(9 * r)) {
          const a = rnd(TAU),
            d = Math.sqrt(Math.random()) * r;
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.05, {
            vy: rnd(0.6, 1.5),
            life: rnd(0.8, 1.5),
            s: rnd(0.03, 0.06),
            c: PAL.rad.hot,
            sp: SP.orb,
            add: 1,
            turb: 2,
          });
        }
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + K.time * 0.1;
          B.put(
            x + Math.cos(a) * r * 0.95,
            g + 0.75,
            y + Math.sin(a) * r * 0.95,
            0.75,
            SP.shaft,
            0.7,
            0.48,
            0.17,
            0.35 * k,
            0,
            1,
            MODE.up,
          );
        }
        lf.add(x, y, g + 0.8, r * 2.1, 1.1 * k, 0.75 * k, 0.28 * k, 0);
        return;
      case 'roots':
        K.mark(x, y, r, SHAPE.roots, 0, 0.95 * k, [0.03, 0.022, 0.011], mul([0.12, 0.2, 0.03], k), 0, seed);
        if (ch(8)) {
          const a = rnd(TAU),
            d = Math.sqrt(Math.random()) * r * 0.9;
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.3, {
            vy: 0.5,
            life: 0.9,
            s: rnd(0.35, 0.55),
            c: [0.1, 0.066, 0.036],
            sp: SP.thorn,
            mode: MODE.up,
            rot: rnd(0.8, 2.3),
            lit: 0.95,
            fi: 0.15,
          });
        }
        return;
      case 'dusk':
        K.mark(x, y, r, SHAPE.shadow, 0, 0.92 * k, [0.004, 0.003, 0.009], mul([0.16, 0.06, 0.3], k));
        K.mark(x, y, r, SHAPE.ring, 0, 0.3 * k, [0, 0, 0], mul([0.5, 0.2, 0.9], k));
        if (ch(22)) {
          const a = rnd(TAU),
            d = Math.sqrt(Math.random()) * r;
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0.1, 1.4), {
            vx: -Math.sin(a) * 0.8,
            vz: Math.cos(a) * 0.8,
            vy: rnd(0, 0.5),
            life: rnd(1, 1.8),
            s: rnd(0.5, 1),
            s1: 1.3,
            c: [0.018, 0.012, 0.03],
            sp: SP.wisp,
            a: 0.5,
            rot: rnd(TAU),
            vr: rnd(-0.6, 0.6),
          });
        }
        if (ch(7)) {
          const a = rnd(TAU),
            d = rnd(r);
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0.6, 2), {
            life: 1.2,
            s: 0.07,
            c: [1.1, 0.8, 1.9],
            sp: SP.glint,
            add: 1,
            fi: 0.4,
          });
        }
        return;
      case 'hurricane': {
        for (let i = 0; i < 5; i++) {
          const q = K.time * (5.5 - i * 0.5) + i * 1.3;
          B.put(
            x,
            g + 0.35 + i * 0.4,
            y,
            r * (0.72 + 0.09 * i),
            SP.slash,
            0.5,
            0.66,
            0.74,
            0.34 * k,
            -q,
            0.6,
            MODE.flat,
          );
          B.put(
            x,
            g + 0.35 + i * 0.4,
            y,
            r * (0.6 + 0.09 * i),
            SP.slash,
            0.4,
            0.52,
            0.6,
            0.26 * k,
            -q - 3.1,
            0.6,
            MODE.flat,
          );
        }
        if (ch(40)) {
          const a = rnd(TAU),
            d = rnd(0.5, 1) * r;
          const s = 7;
          K.p(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0.2, 1.8), {
            vx: -Math.sin(a) * s - Math.cos(a) * 2,
            vz: Math.cos(a) * s - Math.sin(a) * 2,
            vy: rnd(0, 1.4),
            life: rnd(0.35, 0.7),
            s: rnd(0.07, 0.14),
            c: Math.random() < 0.5 ? [0.85, 1, 1.15] : [0.26, 0.32, 0.15],
            sp: Math.random() < 0.5 ? SP.snow : SP.leaf,
            lit: 0.5,
            vr: 9,
            a: 0.95,
          });
        }
        if (ch(12)) {
          const a = rnd(TAU);
          K.p(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, 0.2, {
            vx: -Math.sin(a) * 4,
            vz: Math.cos(a) * 4,
            vy: 0.4,
            life: 0.8,
            s: 0.5,
            s1: 1.1,
            c: [0.34, 0.4, 0.44],
            sp: SP.mist,
            a: 0.3,
            rot: rnd(TAU),
            lit: 0.7,
          });
        }
        return;
      }
      case 'storm': {
        for (let i = 0; i < 4; i++) {
          const q = K.time * 0.4 + i * 1.57;
          B.put(
            x + Math.cos(q) * 0.6,
            g + 3.3 + 0.12 * Math.sin(q * 2),
            y + Math.sin(q) * 0.6,
            1.25,
            SP.smoke2,
            0.16,
            0.16,
            0.21,
            0.55 * k,
            q,
            0,
            MODE.bill,
            1.3,
            0,
            0,
            0,
            0.35,
          );
        }
        if (ch(3)) {
          const a = rnd(TAU);
          K.bolt(
            x,
            y,
            g + 3.2,
            x + Math.cos(a) * rnd(0.6, 1.4),
            y + Math.sin(a) * rnd(0.6, 1.4),
            g + rnd(2.2, 3.4),
            PAL.light,
            0.13,
            0.05,
            0.4,
          );
          K.flash(x, y, 3, 5, PAL.light.light, 0.12, 0.6, 0);
        }
        return;
      }
    }
  }

  /** What ails or blesses a body, hung on the body itself. */
  /** How far a Rite reaches, as a ring on the ground. One that only lingers is dotted, and closes like a clock as it runs out. */
  private rites(u: Unit, x: number, y: number) {
    const D = u.data;
    if (!D.rite && !D.glow) return;
    const K = this.k,
      R = riteRadius(u),
      T = K.time;
    if (D.rite)
      K.mark(x, y, R, SHAPE.ring, 0, 0.12, [0.05, 0.03, 0.01], mul([0.85, 0.56, 0.18], 0.3 + 0.04 * Math.sin(T * 2)));
    if (D.glow) {
      const n = 36,
        left = Math.min(1, D.glow.t / 6) * n;
      for (let i = 0; i < left; i++) {
        const a = (i / n) * TAU;
        K.mark(
          x + Math.sin(a) * (R - 0.45),
          y + Math.cos(a) * (R - 0.45),
          0.09,
          SHAPE.disc,
          0,
          0.3,
          [0.05, 0.04, 0.03],
          [0.6, 0.5, 0.36],
        );
      }
    }
  }

  status(
    u: Unit,
    x: number,
    y: number,
    z: number,
    H: number,
    lf: LightField,
    dt: number,
    /** nobody in town, where a Rite has nobody to reach */ me: Unit | null,
  ) {
    const K = this.k,
      B = K.batch,
      g = K.h(x, y) + z;
    const ch = (n: number) => Math.random() < n * dt * K.detail;
    const T = K.time;
    for (const b of u.buffs)
      switch (b.id) {
        case 'burn': {
          const s = 0.5 * Math.sqrt(H / 1.8);
          for (let i = 0; i < 2; i++)
            this.fire(
              x + Math.sin(i * 3 + u.id) * 0.18,
              y + Math.cos(i * 3 + u.id) * 0.18,
              g + H * (0.3 + 0.35 * i),
              s,
              (u.id * 0.31 + i * 0.4) % 1,
            );
          lf.add(x, y, g + 1, 2.8, 1.5, 0.6, 0.15, 0);
          if (ch(4))
            K.p(x, y, z + H * 0.7, {
              vy: 1.6,
              vx: rnd(-0.4, 0.4),
              vz: rnd(-0.4, 0.4),
              life: 0.9,
              s: 0.035,
              c: PAL.fire.hot,
              sp: SP.orb,
              add: 1,
              turb: 4,
            });
          break;
        }
        case 'poison':
          if (ch(7))
            K.p(x + rnd(-0.3, 0.3), y + rnd(-0.3, 0.3), z + rnd(0.4, H), {
              vy: rnd(0.3, 0.8),
              life: 0.7,
              s: 0.04,
              s1: 0.11,
              c: [0.55, 1, 0.22],
              sp: SP.bubble,
              a: 0.8,
            });
          break;
        case 'bleed':
          if (ch(6))
            K.p(x + rnd(-0.2, 0.2), y + rnd(-0.2, 0.2), z + H * 0.55, {
              g: 9,
              life: 0.7,
              s: 0.06,
              c: [0.5, 0.02, 0.018],
              sp: SP.tear,
              mode: MODE.vel,
              rot: Math.PI,
              lit: 0.6,
              ground: true,
            });
          break;
        case 'shock':
          if (ch(6)) {
            const a = rnd(TAU);
            K.bolt(
              x + Math.cos(a) * 0.3,
              y + Math.sin(a) * 0.3,
              g + rnd(0.2, H),
              x - Math.cos(a) * 0.3,
              y - Math.sin(a) * 0.3,
              g + rnd(0.2, H),
              PAL.light,
              0.1,
              0.035,
              0.25,
            );
          }
          break;
        case 'chill':
          if (ch(4))
            K.p(x + rnd(-0.3, 0.3), y + rnd(-0.3, 0.3), z + rnd(0.2, H), {
              vy: -0.3,
              life: 0.8,
              s: 0.05,
              c: PAL.cold.hot,
              sp: SP.snow,
              add: 0.6,
              vr: 2,
            });
          break;
        case 'root':
          K.mark(x, y, u.r + 0.45, SHAPE.roots, 0, 0.95, [0.03, 0.022, 0.011], [0.1, 0.17, 0.02], 0, (u.id * 0.17) % 1);
          break;
        case 'quarry': {
          // one eye for each mark, and they flicker before they close
          const dim = b.t < 1.6 ? 0.35 + 0.65 * Math.abs(Math.sin(T * 7)) : 1,
            full = b.stacks >= 5,
            s = full ? 0.17 : 0.13;
          for (let i = 0; i < b.stacks; i++) {
            const o = i - (b.stacks - 1) / 2;
            B.put(
              x + o * s * 1.75 * SIDE,
              g + H + 0.34 + 0.03 * Math.sin(T * 4 + i) - 0.018 * o * o,
              y - o * s * 1.75 * SIDE,
              s,
              SP.eye,
              full ? 2.6 : 1.7,
              full ? 0.7 : 0.14,
              0.1,
              0.95 * dim,
              0,
              0.6,
            );
          }
          break;
        }
        case 'fear':
          B.put(x, g + H + 0.4, y, 0.2, SP.skull, 1, 1, 1.2, 0.7, 0.1 * Math.sin(T * 9), 0.5);
          break;
      }
    if (u === me) this.rites(u, x, y);
    if (u.stun > 0.05 && !u.buffs.some(b => b.id === 'freeze'))
      for (let i = 0; i < 3; i++) {
        const a = T * 5 + (i * TAU) / 3;
        B.put(x + Math.cos(a) * 0.32, g + H + 0.12, y + Math.sin(a) * 0.32, 0.11, SP.glint, 2.2, 1.9, 0.9, 1, a, 1);
      }
    for (const b of u.buffs)
      switch (b.art) {
        case 'rime':
          if (ch(6))
            K.p(x + rnd(-0.5, 0.5), y + rnd(-0.5, 0.5), z + rnd(0.1, H), {
              vy: rnd(-0.2, 0.3),
              life: 1,
              s: 0.06,
              c: PAL.cold.hot,
              sp: SP.snow,
              add: 0.7,
              vr: 2,
            });
          K.mark(x, y, 0.85, SHAPE.frost, 0, 0.4, [0.4, 0.5, 0.6], [0.05, 0.12, 0.2], 0, 0.4);
          break;
        case 'storm':
          for (let i = 0; i < 5; i++) {
            const a = T * 2 + (i * TAU) / 5;
            B.put(
              x + Math.cos(a) * 0.34,
              g + H + 0.14 + 0.04 * Math.sin(T * 9 + i),
              y + Math.sin(a) * 0.34,
              0.12,
              SP.spark,
              2,
              1.9,
              2.7,
              1,
              T * 9 + i,
              1,
            );
          }
          lf.add(x, y, g + 2, 3.4, 0.7, 0.65, 1.1, 0);
          break;
        case 'blood':
          if (ch(9)) {
            const a = rnd(TAU);
            K.p(x + Math.cos(a) * 0.6, y + Math.sin(a) * 0.6, z + rnd(0.1, 0.6), {
              vx: -Math.sin(a) * 1.4,
              vz: Math.cos(a) * 1.4,
              vy: rnd(0.8, 1.7),
              life: 0.8,
              s: 0.07,
              c: [1.6, 0.13, 0.09],
              sp: SP.orb,
              add: 0.9,
            });
          }
          break;
        case 'ward':
          K.mark(x, y, 0.95, SHAPE.runes, T * 0.5, 0.3, [0.04, 0.025, 0.01], [0.6, 0.4, 0.13]);
          break;
        case 'moon':
          B.put(x, g + H + 0.55, y, 0.26, SP.moon, 1.1, 1.3, 1.7, 0.7, -0.4, 0.9);
          break;
      }
    if (u.team === 1 && !u.boss && u.rank > 0 && !u.dead) {
      const c: C3 = u.rank === 1 ? [0.16, 0.3, 0.85] : [0.95, 0.6, 0.13];
      K.mark(
        x,
        y,
        u.r + 0.55,
        u.rank === 1 ? SHAPE.ring : SHAPE.runes,
        T * 0.25,
        0.2,
        [0, 0, 0],
        mul(c, u.rank === 1 ? 0.42 : 0.3),
      );
      if (u.rank === 2 && ch(3))
        K.p(x + rnd(-0.5, 0.5), y + rnd(-0.5, 0.5), z + 0.1, {
          vy: rnd(0.5, 1.2),
          life: 1,
          s: 0.05,
          c: [1.5, 0.95, 0.3],
          sp: SP.orb,
          add: 0.9,
        });
    }
    void me;
    void ss;
  }
}
export type ZoneWorld = World;
