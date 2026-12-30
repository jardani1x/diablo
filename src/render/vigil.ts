import * as THREE from 'three';
import { Level } from '../sim/level';
import { World } from '../sim/world';
import type { Game } from '../sim/game';
import type { Char } from '../sim/character';
import type { Unit } from '../sim/types';
import { clamp, valueNoise } from '../core/math';
import { Rng } from '../core/rng';
import { CLASSES, CLASS_IDS, ClassId } from '../data/classes';
import type { Flame } from './dresser';
import type { Gear } from './figures';
import { FxKit, rnd, SHAPE, SP, ss, TAU } from './fxkit';
import { NOISE, UNI } from './glsl';
import { LOOKS, ZoneLook } from './looks';
import { U } from './materials';
import type { Director, Stage } from './stage';
import { gearOf } from './stage';

/**
 * The one place outside the game proper: a grave on the moor with something warm in it, and in front of it six coffins.
 * The title, the class choice, the opening tale and the ending are all told here, by moving the camera and the light.
 * Everything is placed on screen axes: u to the right, v toward the viewer, in metres from the grave.
 */
interface Shot {
  /** Point looked at. */
  u: number;
  v: number;
  h: number;
  turn?: number;
  pitch: number;
  dist: number;
  fov: number;
  /** Half the width that must stay in view, whatever the shape of the window. */
  half: number;
  /** Height that must fit between the words, if it matters. */
  tall?: number;
  /** Slow push, metres a second, and how far it may go. */
  push?: number;
}
export type ShotName =
  'grave' | 'coffins' | 'fall' | 'ridge' | 'spade' | 'dug' | 'wake' | 'coal' | 'walk' | 'dawn' | 'yawn' | 'below';

const SHOTS: Record<ShotName, Shot> = {
  grave: { u: 0, v: 0, h: 1.2, pitch: 0.15, dist: 13.2, fov: 33, half: 2.6, tall: 3.2 },
  coffins: { u: 0, v: 14, h: 1.22, pitch: 0.12, dist: 11.5, fov: 30, half: 5.25, tall: 2.75 },
  fall: { u: 0, v: -14, h: 6.6, pitch: 0.02, dist: 26, fov: 40, half: 6, push: 0.12 },
  ridge: { u: -3, v: -18, h: 4.4, pitch: 0.05, dist: 20, fov: 26, half: 4, push: 0.2 },
  spade: { u: -6.1, v: 14.7, h: 0.72, turn: 0.32, pitch: 0.13, dist: 4.4, fov: 30, half: 0.75, push: 0.04 },
  dug: { u: 0, v: 0.2, h: 0.4, turn: -0.25, pitch: 0.62, dist: 9, fov: 33, half: 1.8, push: 0.06 },
  wake: { u: 0, v: 14, h: 1.25, turn: -0.34, pitch: 0.1, dist: 7.4, fov: 32, half: 1.2, push: 0.05 },
  coal: { u: 1.55, v: 1.1, h: 1.15, turn: 0.3, pitch: 0.16, dist: 5.4, fov: 30, half: 1, push: 0.04 },
  walk: { u: 0, v: 5, h: 1.3, turn: 0.1, pitch: 0.12, dist: 9.5, fov: 32, half: 1.7 },
  dawn: { u: 0, v: -14, h: 5.2, pitch: 0.02, dist: 27, fov: 38, half: 6, push: 0.15 },
  yawn: { u: 0, v: -14, h: 5.2, pitch: 0.02, dist: 24, fov: 38, half: 6, push: 0.1 },
  below: { u: 0, v: 0, h: 0.3, turn: 0.3, pitch: 0.85, dist: 8, fov: 32, half: 1.6, push: 0.12 },
};

const S = Math.SQRT1_2;
const C = 36;
/** Facing the viewer. */
const FRONT = Math.PI / 4;
const GAP = 1.78;
const ROW = 14;
const GRAVE_A = FRONT + 0.95;
const at = (u: number, v: number): [number, number] => [C + (u + v) * S, C + (v - u) * S];

const KIT: Record<ClassId, Gear> = {
  amazon: { main: 'wpn_bow2', off: 'wpn_quiver2', kind: 'bow' },
  sorcerer: { main: 'wpn_wand2', off: 'wpn_orb2', kind: 'wand' },
  barbarian: { main: 'wpn_great2', kind: 'great' },
  paladin: { main: 'wpn_mace2', off: 'wpn_shield2', kind: 'mace' },
  druid: { main: 'wpn_staff2', kind: 'staff' },
  assassin: { main: 'wpn_dagger3', off: 'wpn_dagger2', kind: 'dagger' },
};
/** What each of them does on being let out: clip, length, moment of effect. */
const STRETCH: Record<ClassId, [string, number, number]> = {
  amazon: ['shoot', 1.5, 0.95],
  sorcerer: ['cast', 1.1, 0.55],
  barbarian: ['howl', 1.5, 0.6],
  paladin: ['push', 1, 0.5],
  druid: ['cast', 1.2, 0.6],
  assassin: ['flurry', 0.8, 0.35],
};

const night: ZoneLook = {
  ...LOOKS.moor,
  key: [0.44, 0.56, 0.86],
  dir: [-0.62, 0.5, -0.12],
  up: [0.03, 0.042, 0.07],
  dn: [0.028, 0.022, 0.02],
  fog: [0.03, 0.038, 0.056],
  fogDen: 0.13,
  fogH: 1.2,
  exp: 1.25,
  vig: 0.8,
  dist: 13,
  wind: 0.5,
  weather: '',
};

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const rgb = (hex: string): [number, number, number] => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

interface Sleeper {
  u: Unit;
  cls: ClassId;
  at: number;
  /** 0 dark, 1 chosen. */
  lit: number;
  awake: number;
  wicks: Flame[];
  color: [number, number, number];
}

export class Vigil implements Director {
  look = night;
  /** 0 night, 1 full day. */
  day = 0;
  /** Which coffin is chosen, and which one the pointer is on. */
  pick = -1;
  over = -1;
  /** Part of the window covered by words at the top and at the bottom, 0..1. */
  top = 0;
  bottom = 0;
  /** Part of the window covered on the right. */
  side = 0;
  /** Show one coffin at a time instead of the whole row. */
  solo = false;
  calm = false;
  readonly g: Game;
  private w: World;
  private row: Sleeper[] = [];
  private you: Unit;
  private shot: ShotName = 'grave';
  private from: Shot = SHOTS.grave;
  private cur: Shot = { ...SHOTS.grave, turn: 0 };
  private t = 0;
  private travel = 0;
  private glow = 1;
  private sun = -1;
  private walked = 0;
  private rise = 0;
  private sky: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private rays = shine();

  constructor(private st: Stage) {
    const nop = () => {};
    this.w = new World(1, {
      onKill: nop,
      onPlayerDeath: nop,
      onUse: nop,
      onPickup: () => false,
      onNpc: nop,
      stats: nop,
      areaLevel: 1,
    });
    this.w.level = plot();
    const eye = at(0, 7);
    const u = this.w.makeUnit('player', 'x', '', '', eye[0], eye[1]);
    this.w.units = this.w.units.filter(q => q !== u);
    this.w.byId.delete(u.id);
    u.maxHp = u.hp = 1;
    this.g = {
      w: this.w,
      u,
      paused: false,
      dead: false,
      inTown: false,
      dawnTown: 0,
      zone: { id: 'title', los: false },
      ch: { gear: {}, wps: [] },
      events: [],
      boss: null,
      bellLeft: () => 0,
      exitLocked: () => false,
      usable: () => false,
    } as unknown as Game;
    CLASS_IDS.forEach((cls, i) => {
      const s = (i - 2.5) * GAP;
      const [x, y] = at(s, ROW);
      const h = this.actor(cls, x, y, FRONT);
      h.data.gear = KIT[cls];
      h.data.laid = 1;
      h.data.fold = cls === 'paladin' || cls === 'sorcerer';
      if (cls === 'barbarian') h.data.stands = 'pole'; // the axe stands beside him; held ready it hides his face
      this.row.push({ u: h, cls, at: s, lit: 0, awake: 0, wicks: [], color: rgb(CLASSES[cls].color) });
    });
    const [yx, yy] = at(2.15, 0.9);
    this.you = this.actor('amazon', yx, yy, FRONT - 0.5);
    this.you.data.off = true;
    this.sky = heaven();
  }

  private actor(cls: ClassId, x: number, y: number, a: number): Unit {
    const u = this.w.makeUnit('player', cls, cls, 'hero_' + cls, x, y);
    u.a = a;
    u.hp = u.maxHp = 1;
    if (!this.w.units.includes(u)) this.w.units.push(u);
    this.w.byId.set(u.id, u);
    return u;
  }

  /** Take over the stage. `who` stands by the grave as they were last seen. */
  begin(shot: ShotName, who: Char | null = null) {
    const st = this.st;
    st.director = this;
    if (!this.sky.parent) st.e.scene.add(this.sky, this.rays);
    this.dress(who);
    this.go(shot, false);
  }
  end() {
    this.sky.removeFromParent();
    this.rays.removeFromParent();
    this.st.direct(null);
  }
  /** Who stands at the graveside. */
  dress(who: Char | null) {
    const y = this.you;
    y.data.off = !who;
    if (!who) return;
    y.model = 'hero_' + who.cls;
    y.weaponKind = who.gear.weapon?.fam ?? 'none';
    y.data.gear = gearOf(who);
  }

  /** Cut or glide to another view. */
  go(shot: ShotName, glide = true) {
    if (shot === this.shot && glide) return;
    this.from = { ...this.cur };
    this.travel = glide && !this.calm ? 0 : 1;
    if (this.travel === 1) this.st.cut();
    this.shot = shot;
    this.t = 0;
    const [x, y] = at(2.15, 0.9);
    if (shot !== 'walk') this.place(this.you, x, y, FRONT - 0.5);
    this.walked = 0;
  }
  get where() {
    return this.shot;
  }
  get on() {
    return this.st.director === this;
  }
  private place(u: Unit, x: number, y: number, a: number) {
    u.x = u.px = x;
    u.y = u.py = y;
    u.a = a;
    u.moving = false;
  }

  /** Where a coffin stands on screen, in CSS pixels: the middle, the foot, and the width of its share of the row. */
  seat(i: number): { x: number; top: number; foot: number; w: number } {
    const [x, y] = at((i - 2.5) * GAP, ROW);
    const [xr, yr] = at((i - 1.5) * GAP, ROW);
    const a = this.st.toScreen(x, y, 0.1),
      b = this.st.toScreen(x, y, 2.45),
      c = this.st.toScreen(xr, yr, 0.1);
    return { x: a.x, top: b.y, foot: a.y, w: Math.abs(c.x - a.x) };
  }

  // ------------------------------------------------------------ every frame
  frame(dt: number) {
    this.t += dt;
    this.w.time += dt;
    this.act(dt);
    this.st.frame(this.g, dt, 1);
  }

  private act(dt: number) {
    const s = this.shot,
      t = this.t;
    // the light in the grave, and the other light
    const wantGlow =
      s === 'fall'
        ? 0
        : s === 'spade' || s === 'ridge'
          ? 0
          : s === 'dug'
            ? 1 - 0.93 * ss(1.5, 7, t)
            : s === 'wake'
              ? 0.35
              : s === 'coal' || s === 'walk'
                ? 0
                : s === 'dawn' || s === 'yawn'
                  ? 0
                  : s === 'below'
                    ? 0.5 + 0.3 * Math.sin(t * 0.9)
                    : 1;
    this.glow += (wantGlow - this.glow) * Math.min(1, s === 'dug' ? 1 : dt * 3);
    if (s === 'fall') {
      const k = ease(clamp((t - 0.6) / 8.5, 0, 1));
      this.sun = mix(13.5, -2.6, k);
      this.day = 0.86 * (1 - ss(0.35, 1, k));
    } else if (s === 'dawn') {
      const k = ease(clamp(t / 7, 0, 1));
      this.sun = mix(-2.6, 5.4, k);
      this.day = 0.8 * ss(0.1, 0.9, k);
    } else if (s === 'yawn') {
      const k = ease(clamp((t - 0.8) / 4, 0, 1));
      this.sun = mix(5.4, -2.6, k);
      this.day = 0.8 * (1 - k);
    } else {
      this.day = Math.max(0, this.day - dt * 2);
      this.sun = -3;
    }
    this.rise += ((s === 'ridge' ? 1 : 0) - this.rise) * Math.min(1, dt * 4);

    // the row
    const choosing = s === 'coffins';
    this.row.forEach((q, i) => {
      const on = (choosing || s === 'wake') && i === this.pick;
      const turn = on ? 1 : choosing && i === this.over ? 0.42 : 0;
      q.lit += (turn - q.lit) * Math.min(1, dt * (turn > q.lit ? 5 : 3));
      const was = q.awake;
      const up = s === 'wake' ? (on && t > 2.2 ? 1 : 0) : on ? 1 : 0;
      q.awake = clamp(q.awake + (up ? dt * 1.9 : -dt * 1.5), 0, 1);
      q.u.data.laid = 1 - ease(clamp(q.awake * 1.5, 0, 1));
      const out = ease(clamp(q.awake * 1.35 - 0.35, 0, 1)) * 1.05;
      const [x, y] = at(q.at, ROW + out);
      q.u.px = q.u.x;
      q.u.py = q.u.y;
      q.u.moving = up === 1 && Math.hypot(x - q.u.x, y - q.u.y) > 0.002;
      q.u.x = x;
      q.u.y = y;
      const [anim, dur, hit] = STRETCH[q.cls];
      if (up && was < 1 && q.awake === 1 && !q.u.act)
        q.u.act = {
          id: 'x',
          anim,
          t: 0,
          dur,
          hit,
          fired: false,
          aim: { x, y, a: FRONT },
          lvl: 1,
          rate: 1,
        } as unknown as Unit['act'];
      const a = q.u.act as { t: number; dur: number } | null;
      if (a && ((a.t += dt) >= a.dur || !up)) q.u.act = null;
    });

    // the one by the grave
    const y = this.you;
    y.px = y.x;
    y.py = y.y;
    if (s === 'walk') {
      const sp = 1.35;
      this.walked += dt * sp;
      const [x, z] = at(-6 + this.walked, 5);
      if (t < 0.05) this.place(y, x, z, FRONT + Math.PI / 2);
      y.x = x;
      y.y = z;
      y.a = FRONT + Math.PI / 2;
      y.moving = true;
    } else y.moving = false;
  }

  // ------------------------------------------------------------ the camera
  camera(e: Stage['e'], dt: number, asp: number) {
    const s = { ...SHOTS[this.shot] };
    if (this.shot === 'coffins' && this.solo) {
      s.half = 1.55;
      s.u = (Math.max(0, this.pick) - 2.5) * GAP;
    } else if (this.shot === 'coffins' && this.pick >= 0) {
      // whoever steps out at either end comes nearer, and would stand half outside the window
      const end = Math.max(0, Math.abs(this.pick - 2.5) - 1.5);
      s.half += 0.6 * end;
      s.u += Math.sign(this.pick - 2.5) * 0.4 * end;
    }
    if (this.shot === 'wake') s.u = (Math.max(0, this.pick) - 2.5) * GAP;
    if (this.shot === 'walk') s.u = -6 + this.walked;
    if (this.shot === 'grave' && !this.you.data.off) {
      s.u = 0.75;
      s.half = 3;
    }
    // fit it into the window: a wider lens first, then a step back
    let th = Math.tan((s.fov * Math.PI) / 360);
    const open = Math.max(0.2, 1 - this.top - this.bottom);
    const need = Math.max(s.half / asp / Math.max(0.3, 1 - this.side), s.tall ? s.tall / 2 / open : 0);
    if (this.shot !== 'coffins' && need > s.dist * th) {
      s.fov = Math.min(56, (Math.atan(need / s.dist) * 360) / Math.PI);
      th = Math.tan((s.fov * Math.PI) / 360);
    }
    s.dist = Math.max(s.dist, need / th);
    if (s.push) s.dist -= Math.min(this.t * s.push, s.dist * 0.16);
    // words cover part of the window: move the subject into what is left
    const free = clamp((this.bottom - this.top) / 2, -0.4, 0.4);
    s.h -= free * 2 * s.dist * th;
    s.u += this.side * s.dist * th * asp;
    this.travel = Math.min(1, this.travel + dt / 1.5);
    const k = ease(this.travel),
      f = this.from,
      c = this.cur;
    const slide = this.travel < 1 ? 1 : this.shot === 'walk' ? 1 : 1 - Math.exp(-dt * 7);
    const to = (a: number, b: number, now: number) =>
      this.travel < 1 ? mix(a, b, k) : now + (b - now) * (this.t < 0.05 ? 1 : slide);
    c.u = to(f.u, s.u, c.u);
    c.v = to(f.v, s.v, c.v);
    c.h = to(f.h, s.h, c.h);
    c.turn = to(f.turn ?? 0, s.turn ?? 0, c.turn ?? 0);
    c.pitch = to(f.pitch, s.pitch, c.pitch);
    c.dist = to(f.dist, s.dist, c.dist);
    c.fov = to(f.fov, s.fov, c.fov);
    const sway = this.calm ? 0 : 1;
    const T = this.w.time;
    const [x, y] = at(c.u, c.v);
    e.focus.set(x, c.h + 0.03 * Math.sin(T * 0.37) * sway, y);
    e.yaw = FRONT + (c.turn ?? 0) + 0.012 * Math.sin(T * 0.23) * sway;
    e.pitch = c.pitch + 0.004 * Math.sin(T * 0.31 + 1) * sway;
    e.dist = c.dist;
    if (Math.abs(e.camera.fov - c.fov) > 0.01) {
      e.camera.fov = c.fov;
      e.camera.updateProjectionMatrix();
    }
    const sky = this.sky.material.uniforms;
    sky.uDay.value = this.day;
    sky.uRise.value = this.rise;
    const [sx, sy] = at(1.5, -34);
    (sky.uSunP.value as THREE.Vector3).set(sx, this.sun, sy);
  }

  // ------------------------------------------------------------ light and air
  draw(st: Stage, K: FxKit, flames: Flame[], dt: number) {
    const lf = st.e.lf,
      B = st.batch,
      T = this.w.time;
    const [gx, gy] = at(0, 0);
    const beat = 1 + 0.07 * Math.sin(T * 1.3) + 0.04 * Math.sin(T * 3.1 + 1) + 0.02 * Math.sin(T * 7.7);
    const g = this.glow * beat;
    this.rays.visible = g > 0.02;
    this.rays.material.uniforms.uK.value = g;
    this.rays.material.uniforms.uO.value.set(gx, 0.05, gy);
    if (g > 0.02) {
      lf.add(gx, gy, 0.6, 15, 2.1 * g, 1.2 * g, 0.42 * g, 0);
      lf.add(gx, gy, 0.3, 4.2, 2.4 * g, 1.4 * g, 0.5 * g, 0);
      B.put(gx, 0.4, gy, 2.4, SP.soft, 2, 1.15, 0.38, 0.2 * g, 0, 1);
      if (dt > 0 && Math.random() < dt * 26 * g) {
        const a = rnd(TAU),
          d = Math.sqrt(Math.random()) * 0.6;
        K.p(gx + Math.cos(a) * d, gy + Math.sin(a) * d, 0.1, {
          vy: rnd(0.5, 1.5),
          life: rnd(2.5, 5),
          s: rnd(0.02, 0.05),
          c: [2.6, 1.6, 0.55],
          sp: SP.orb,
          add: 1,
          turb: 1.4,
          fi: 0.1,
        });
      }
      if (dt > 0 && Math.random() < dt * 0.9 * g) {
        const a = rnd(TAU);
        K.p(gx + Math.cos(a) * rnd(0.6, 2), gy + Math.sin(a) * rnd(0.6, 2), rnd(0.8, 2.6), {
          vy: 0.1,
          life: rnd(3, 5),
          s: rnd(0.03, 0.045),
          c: [0.75, 0.62, 0.42],
          sp: SP.moth,
          turb: 7,
          lit: 0.4,
          rot: rnd(TAU),
        });
      }
    }
    // the sun itself, on its way down or up
    if (this.sun > -2.9) {
      const [x, y] = at(1.5, -34);
      const q = 1 + 0.05 * Math.sin(T * 2);
      B.put(x, this.sun, y, 13 * q, SP.soft, 2.2, 1.1, 0.35, 0.55, 0, 1);
      B.put(x, this.sun, y, 5 * q, SP.soft, 3.2, 1.9, 0.7, 0.9, 0, 1);
      B.put(x, this.sun, y, 2.5, SP.orb, 5, 3.4, 1.6, 1, 0, 1);
      B.put(x, this.sun, y, 7.5 * q, SP.rays, 1.6, 0.85, 0.3, 0.45, T * 0.05, 1);
    }
    if (this.rise > 0.02) {
      const [x, y] = at(-1, -33);
      const q = this.rise * (0.75 + 0.25 * Math.sin(T * 0.8));
      B.put(x, 2.6, y, 13, SP.soft, 1.9, 0.95, 0.28, 0.6 * q, 0, 1);
      for (let i = 0; i < 6; i++)
        B.beam(
          x + (i - 2.5) * 1.6 * S,
          1,
          y - (i - 2.5) * 1.6 * S,
          x + (i - 2.5) * 5 * S,
          13,
          y - (i - 2.5) * 5 * S,
          1.6,
          SP.band,
          1.1,
          0.6,
          0.2,
          0.2 * q * (0.5 + 0.5 * Math.sin(T * 0.6 + i * 2)),
        );
    }

    // the row: candles, a lantern's worth of light, and something of their own colour behind them
    for (const u of [-4.2, 0, 4.2]) {
      const [fx, fy] = at(u, ROW + 4);
      lf.add(fx, fy, 3.2, 8, 0.36, 0.42, 0.58, 0);
    }
    const wicks = st.a.data('candles1').meta.flames as [string, number, number, number, number][];
    this.row.forEach((q, i) => {
      if (!q.wicks.length)
        for (const side of [-1, 1]) {
          const [cx, cy] = at(q.at + side * 0.68, ROW + 0.62);
          const s = side < 0 ? 0.95 : 0.8,
            h = this.w.level.heightAt(cx, cy);
          for (const [, x, z, y, r] of wicks)
            q.wicks.push({
              x: cx + (x * Math.cos(FRONT) + y * Math.sin(FRONT)) * s,
              y: h + z * s,
              z: cy + (-x * Math.sin(FRONT) + y * Math.cos(FRONT)) * s,
              s: r * s,
              fire: false,
              seed: (i * 0.37 + q.wicks.length * 0.13) % 1,
              c: 0,
            });
        }
      const k = q.lit;
      if (k > 0.03) {
        const n = Math.ceil(q.wicks.length * clamp(k * 1.25, 0, 1));
        for (let j = 0; j < n; j++) flames.push(q.wicks[(j * 5) % q.wicks.length]);
        const fl = 1 + 0.05 * Math.sin(T * 8.1 + i) + 0.03 * Math.sin(T * 13.3 + i * 2);
        const [lx, ly] = at(q.at + 0.35, ROW + 2.3);
        lf.add(lx, ly, 1.9, 4.6, 3.1 * k * fl, 1.75 * k * fl, 0.75 * k * fl, 0);
        const [bx, by] = at(q.at - 0.5, ROW + 0.2);
        lf.add(bx, by, 0.6, 2.2, q.color[0] * 2.6 * k, q.color[1] * 2.6 * k, q.color[2] * 2.6 * k, 0);
        K.mark(q.u.x, q.u.y, 1.15, SHAPE.ring, 0, 0, [0, 0, 0], [0.3 * k, 0.19 * k, 0.07 * k]);
        if (dt > 0 && Math.random() < dt * 5 * k)
          K.p(q.u.x + rnd(-0.7, 0.7), q.u.y + rnd(-0.7, 0.7), 0.1, {
            vy: rnd(0.3, 0.8),
            life: rnd(1.5, 2.6),
            s: 0.03,
            c: [2.2, 1.4, 0.5],
            sp: SP.orb,
            add: 1,
            turb: 1.6,
          });
      }
    });

    if (this.shot === 'spade') {
      const [x, y] = at(-5.3, ROW + 2.1);
      const k = ss(0.2, 2.2, this.t) * (1 + 0.05 * Math.sin(T * 7.3) + 0.04 * Math.sin(T * 12.1));
      lf.add(x, y, 1.5, 5, 2.7 * k, 1.5 * k, 0.6 * k, 0);
    }
    // whoever is standing at the graveside has their lantern with them
    const y = this.you;
    if (!y.data.off) {
      const coal =
        this.shot === 'coal'
          ? 1 + 0.35 * Math.sin(T * 1.6)
          : this.shot === 'walk'
            ? 1.25 + 0.2 * Math.sin(T * 1.6)
            : 0.55;
      lf.add(
        y.x + 0.6 * S,
        y.y + 0.6 * S,
        1.3,
        this.shot === 'grave' ? 3.4 : 5.5,
        1.35 * coal,
        0.74 * coal,
        0.28 * coal,
        0,
      );
      if (this.shot === 'coal' || this.shot === 'walk') {
        const s = Math.sin(y.a),
          c = Math.cos(y.a);
        const x = y.x + s * 0.3,
          z = y.y + c * 0.3;
        B.put(x, 1.18, z, 0.12, SP.orb, 4, 2.2, 0.8, 1, 0, 1);
        B.put(x, 1.18, z, 0.75 + 0.1 * Math.sin(T * 1.6), SP.soft, 1.7, 0.85, 0.28, 0.4, 0, 1);
      }
    }
  }
}

// ---------------------------------------------------------------- the ground they stand on
function plot(): Level {
  const n = C * 2;
  const L = new Level('title', 'church', 5, n, n);
  const r = new Rng(77);
  const N = valueNoise(4242);
  const uv = (x: number, y: number): [number, number] => [(x - y) * S, (x + y - 2 * C) * S];
  for (let y = 0; y <= n; y++)
    for (let x = 0; x <= n; x++) {
      const [u, v] = uv(x, y);
      const flat = ss(3, 9, Math.hypot(u, v)) * (v > 9 && v < 19 && Math.abs(u) < 8 ? 0 : 1);
      const bump = (N.fbm(x * 0.13, y * 0.13, 3) - 0.5) * 0.7 * flat;
      // a long ridge closes the view, so that nothing has to be drawn behind it
      const ridge = ss(-13, -24, v) * (2.5 + (N.fbm(u * 0.11 + 9, 3.3, 3) - 0.42) * 3.4);
      L.height[x + y * (n + 1)] = bump + ridge;
    }
  const paint = (l: number, u: number, v: number, rad: number, k = 1, soft = 0.6) =>
    L.paint(l, ...at(u, v), rad, k, soft);
  paint(1, 0, 0, 3.4, 1, 0.5);
  for (let i = 0; i < 26; i++) paint(1, Math.sin(i * 0.33) * 0.7, 1 + i * 0.75, 1.7, 0.85);
  for (let u = -6; u <= 6; u++) paint(1, u, ROW + 0.9, 2, 0.95);
  for (let y = 0; y < n * 2; y++)
    for (let x = 0; x < n * 2; x++) {
      const i = (x + y * n * 2) * 4;
      L.splat[i + 2] = Math.max(L.splat[i + 2], clamp((N.fbm(x * 0.05, y * 0.05, 4) - 0.55) * 5, 0, 1) * 220);
    }

  const put = (m: string, u: number, v: number, turn = 0, s = 1, h?: number) => {
    const [x, y] = at(u, v);
    L.props.push({ m, x, y, a: FRONT + turn, s, ...(h === undefined ? {} : { h }) } as Level['props'][0]);
  };
  // the grave
  put('gravelit', 0, 0, GRAVE_A - FRONT);
  const c = Math.cos(GRAVE_A),
    s = Math.sin(GRAVE_A);
  const near = (lx: number, lz: number): [number, number] => uv(C + lx * c + lz * s, C - lx * s + lz * c);
  put('spade1', ...near(1.12, 0.55), 0.7, 1.12, 0.4);
  put('gravesun', ...near(-0.1, -2.35), 0.42, 1.06);
  put('candles1', ...near(-1.35, -1.7), 0.4, 1);
  put('candles1', ...near(1.35, -2.1), 2.1, 0.8);
  put('skulls1', ...near(-1.7, 0.9), 0.5, 0.55);
  put('bones1', ...near(0.3, 2.1), 1.2, 0.9);
  // its neighbours
  for (const [m, u, v, t, k] of [
    ['grave1', -3.4, -1.6, 0.25, 1.05],
    ['grave3', -5.3, 0.6, -0.3, 1],
    ['cross1', 4.6, -2.4, 0.2, 1.1],
    ['grave2', 6.2, -0.4, -0.35, 1.05],
    ['grave4', -7.2, -3.4, 0.1, 1.05],
    ['angel1', 5.6, -6.2, -0.35, 1.25],
    ['grave1', 8.6, -4, -0.2, 1],
    ['cross1', -4.4, -6, 0.5, 1.15],
    ['grave2', -9.4, -6.6, 0.3, 1.1],
    ['grave3', 2.6, -7.4, 0, 1.05],
    ['cross1', 9.6, -9, 0.2, 1.2],
    ['grave1', -1.6, -9.6, 0.1, 1],
    ['grave4', -12, -10, 0.2, 1.1],
    ['grave2', 12.6, -8, -0.3, 1.1],
    ['grave3', 6.9, -11, 0.4, 1],
    ['cross1', -7.6, -12, 0.1, 1.1],
  ] as [string, number, number, number, number][]) {
    put(m, u, v, t, k);
    if (r.chance(0.6)) put('grass1', u + r.range(-0.6, 0.6), v + 0.4, r.next() * TAU, r.range(0.7, 1.1));
  }
  put('tree1', -7.4, -1.6, 0.9, 1.35);
  put('tree2', 10.6, -3.4, 2.4, 1.25);
  put('tree2', -13, -7, 0.4, 1.3);
  put('yew1', 14.5, -8.5, 0, 1.5);
  put('yew1', -17, -11.5, 1, 1.6);
  put('mausoleum1', 15.5, -13.5, -0.4, 1.1);
  for (let i = 0; i < 9; i++)
    if (i !== 4 && i !== 6) put('fence1', -9.4 + i * 2.35, -12.4 + Math.sin(i) * 0.12, (i % 3) * 0.02, 1.05);
  // on the ridge
  const top = (m: string, u: number, v: number, t: number, k: number) => put(m, u, v, t, k);
  top('chapel1', -10.6, -24.5, 0.5, 1.3);
  top('gallows1', 7.6, -23, -0.5, 1.35);
  top('tree2', 12, -24, 0.2, 1.5);
  top('tree1', -16.4, -24, 1.2, 1.5);
  top('tree2', -5.6, -24.6, 0.7, 1.15);
  top('cross1', 2.4, -23.4, 0.2, 1.35);
  top('cross1', 4, -24.2, -0.2, 1.2);
  top('gallows1', 18.5, -24, 0.4, 1.3);
  top('yew1', -19, -24, 1.3, 1.7);
  top('tree2', 22, -23, 2.2, 1.5);
  for (let i = 0; i < 10; i++)
    top(
      r.pick(['tree1', 'tree2', 'yew1', 'rock1']),
      (i % 2 ? 1 : -1) * r.range(15, 27),
      r.range(-26, -15),
      r.next() * TAU,
      r.range(1, 1.6),
    );
  // the six coffins, and candles nobody has lit
  for (let i = 0; i < 6; i++) {
    const u = (i - 2.5) * GAP;
    put('coffinup', u, ROW - 0.42, (i - 2.5) * -0.035, 1);
    put('candlesout', u - 0.68, ROW + 0.62, 0, 0.95);
    put('candlesout', u + 0.68, ROW + 0.62, 0, 0.8);
  }
  put('wallruin1', -5.9, ROW - 1.1, 0.05, 1);
  put('grave3', 6.6, ROW - 0.9, -0.3, 1.1);
  put('spade1', -6.2, ROW + 0.6, 0.4, 1.05);
  put('skulls1', 6.5, ROW + 0.5, 0.2, 0.8);
  // grass, everywhere it has not been trodden
  for (let i = 0; i < 620; i++) {
    const u = r.range(-20, 20),
      v = r.range(-20, 24);
    const [x, y] = at(u, v);
    if (
      Math.hypot(u, v) < 3.1 ||
      (Math.abs(u) < 6.6 && v > ROW - 0.6 && v < ROW + 5) ||
      !L.in(Math.floor(x), Math.floor(y))
    )
      continue;
    if (L.splat[(Math.floor(x * 2) + Math.floor(y * 2) * n * 2) * 4 + 1] > 110) continue;
    L.props.push({
      m: r.pick(['grass1', 'grass1', 'grass1', 'rock3']),
      x,
      y,
      a: r.next() * TAU,
      s: r.range(0.55, 1.15),
      sway: 0.04,
    } as Level['props'][0]);
  }
  L.finish();
  return L;
}

/** Light coming up out of the ground, which is the wrong way round. */
function shine() {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [],
    dir: number[] = [],
    k: number[] = [],
    ix: number[] = [];
  const r = new Rng(9),
    n = 17;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + r.range(-0.12, 0.12),
      lean = r.range(0.14, 0.62);
    const o = [r.range(0.22, 0.75), r.range(3.6, 8.2), r.next() * TAU, r.range(0.1, 0.5)];
    for (const [x, y] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(x, y, 0);
      dir.push(Math.sin(a) * lean, 1, Math.cos(a) * lean);
      k.push(...o);
    }
    ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('d', new THREE.Float32BufferAttribute(dir, 3));
  g.setAttribute('k', new THREE.Float32BufferAttribute(k, 4));
  g.setIndex(ix);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      name: 'shine',
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms: { ...U, uK: { value: 1 }, uO: { value: new THREE.Vector3() } },
      vertexShader: `${UNI} attribute vec3 d; attribute vec4 k; uniform vec3 uO; varying vec3 vP; void main(){ float t=uTime; vec3 a=normalize(d+vec3(sin(t*.13+k.z),0.,cos(t*.11+k.z*1.3))*.09); vec3 p=uO+vec3(d.x,0.,d.z)*k.w+a*k.y*position.y; vec3 s=normalize(cross(a,uCam-p)); p+=s*position.x*k.x*(.16+position.y*.84); vP=vec3(position.xy,.3+.7*(.5+.5*sin(t*.55+k.z*3.))); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec3 vP; uniform float uK; void main(){ float e=1.-abs(vP.x); e=e*e*(3.-2.*e); float a=e*pow(1.-vP.y,1.5)*smoothstep(0.,.05,vP.y)*vP.z*uK; gl_FragColor=vec4(vec3(1.,.56,.17)*a*.34,0.); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 8;
  return m;
}

/** A sky with nothing in it. Someone took that. */
function heaven() {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(60, 40, 20),
    new THREE.ShaderMaterial({
      name: 'sky',
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { ...U, uDay: { value: 0 }, uRise: { value: 0 }, uSunP: { value: new THREE.Vector3(0, -3, 0) } },
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=vec4(p.xy,p.w*.99999,p.w); }`,
      fragmentShader: `${UNI}${NOISE} varying vec3 vD; uniform float uDay,uRise; uniform vec3 uSunP;
      void main(){ vec3 d=normalize(vD); float h=d.y; vec2 p=d.xz/(max(h,0.)+.22);
        float t=uTime*.012; float c=fb(p*.8+vec2(t,t*.35)); float c2=fb(p*2.1-vec2(t*1.4,-t*.3)+c*1.7); float cl=smoothstep(.34,.8,c*.68+c2*.46)*smoothstep(-.02,.09,h);
        vec3 lo=mix(vec3(.034,.04,.058),vec3(.62,.36,.17),uDay), hi=mix(vec3(.007,.011,.024),vec3(.12,.17,.27),uDay);
        vec3 col=mix(lo,hi,smoothstep(-.02,.42,h));
        vec2 g=p*46.; vec2 ip=floor(g); float r=h12(ip); float s=smoothstep(.985,1.,r)*smoothstep(.42,.0,length(fract(g)-.5+(vec2(h12(ip+7.),h12(ip+3.))-.5)*.4)); col+=vec3(.75,.85,1.1)*s*(.55+.45*sin(uTime*(1.+r*3.)+r*90.))*(1.-uDay)*smoothstep(.02,.2,h);
        vec3 dark=mix(vec3(.012,.014,.022),vec3(.3,.2,.16),uDay), edge=mix(vec3(.052,.06,.082),vec3(1.05,.6,.28),uDay); col=mix(col,mix(dark,edge,smoothstep(.75,.35,c2)*.8+.1),cl*.85);
        vec3 sd=normalize(uSunP-uCam); float a=max(dot(d,sd),0.); col+=vec3(1.3,.6,.18)*(pow(a,7.)*.4+pow(a,40.)*.8)*uDay; col+=vec3(.62,.3,.08)*uRise*pow(a,24.)*(1.-smoothstep(.0,.3,h));
        gl_FragColor=vec4(col,1.); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -50;
  return m;
}
