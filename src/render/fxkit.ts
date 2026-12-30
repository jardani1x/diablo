import * as THREE from 'three';
import { MODE, Particles, PSpec, SP, SpriteBatch } from './batch';
import { GroundInk, SHAPE } from './ink';
import { Alarm } from './alarm';
import type { LightField } from './lightfield';
import { U } from './materials';

export type C3 = [number, number, number];
export const rnd = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mul = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k];
/** Light, body, smoke and ground-glow colour of every element. Values above 1 bloom. */
export interface Pal {
  hot: C3;
  mid: C3;
  dark: C3;
  ink: C3;
  light: C3;
}
export const PAL: Record<string, Pal> = {
  phys: {
    hot: [1.5, 1.35, 1.1],
    mid: [0.75, 0.66, 0.55],
    dark: [0.12, 0.1, 0.09],
    ink: [0, 0, 0],
    light: [0.8, 0.7, 0.55],
  },
  fire: {
    hot: [2.7, 1.02, 0.12],
    mid: [1.7, 0.36, 0.03],
    dark: [0.05, 0.042, 0.04],
    ink: [1.5, 0.42, 0.06],
    light: [2.6, 1.05, 0.28],
  },
  cold: {
    hot: [1.7, 2.4, 3],
    mid: [0.6, 1.05, 1.7],
    dark: [0.3, 0.38, 0.46],
    ink: [0.1, 0.24, 0.42],
    light: [0.5, 1, 1.9],
  },
  light: {
    hot: [2.6, 2.7, 3.2],
    mid: [1.25, 1.15, 2.2],
    dark: [0.12, 0.11, 0.16],
    ink: [0.5, 0.46, 0.9],
    light: [1.7, 1.6, 2.4],
  },
  pois: {
    hot: [1.1, 2, 0.5],
    mid: [0.4, 0.85, 0.16],
    dark: [0.07, 0.11, 0.04],
    ink: [0.16, 0.42, 0.05],
    light: [0.5, 1.1, 0.2],
  },
  rad: {
    hot: [2.6, 1.85, 0.62],
    mid: [1.6, 0.92, 0.2],
    dark: [0.2, 0.16, 0.1],
    ink: [1, 0.66, 0.2],
    light: [2.3, 1.6, 0.65],
  },
  water: {
    hot: [1.2, 1.9, 1.9],
    mid: [0.4, 0.72, 0.74],
    dark: [0.16, 0.22, 0.23],
    ink: [0.05, 0.12, 0.13],
    light: [0.3, 0.6, 0.65],
  },
  shade: {
    hot: [1.2, 0.7, 1.9],
    mid: [0.5, 0.24, 0.85],
    dark: [0.035, 0.025, 0.05],
    ink: [0.2, 0.07, 0.36],
    light: [0.6, 0.3, 1.2],
  },
  blood: {
    hot: [0.9, 0.06, 0.05],
    mid: [0.42, 0.02, 0.02],
    dark: [0.12, 0.005, 0.005],
    ink: [0, 0, 0],
    light: [0.8, 0.1, 0.08],
  },
  ghost: {
    hot: [1.2, 1.6, 1.8],
    mid: [0.5, 0.7, 0.82],
    dark: [0.12, 0.17, 0.2],
    ink: [0.1, 0.17, 0.22],
    light: [0.5, 0.75, 0.9],
  },
};
interface L {
  x: number;
  y: number;
  z: number;
  r: number;
  c: C3;
  t: number;
  life: number;
  sh: number;
}
interface Decal {
  x: number;
  y: number;
  r: number;
  a: number;
  s: number;
  c: C3;
  k: number;
  g: C3;
  p: number;
  seed: number;
  asp: number;
  t: number;
  life: number;
  fade: number;
  grow: number;
  gl: number;
}
interface Timed {
  keep: boolean;
  t: number;
  life: number;
  f: (k: number, t: number, dt: number) => void;
  key?: string;
}

/** Ribbons behind blades: a strip between grip and tip, remembered for a few hundredths of a second. */
export class Trails {
  mesh: THREE.Mesh;
  private pos: Float32Array;
  private col: Float32Array;
  private geo = new THREE.BufferGeometry();
  private max: number;
  private n = 0;
  list = new Map<number, { p: { a: THREE.Vector3; b: THREE.Vector3; t: number }[]; c: C3; w: number }>();
  constructor(maxQ = 900) {
    this.max = maxQ;
    this.pos = new Float32Array(maxQ * 4 * 3);
    this.col = new Float32Array(maxQ * 4 * 4);
    const ix = new Uint16Array(maxQ * 6);
    for (let i = 0; i < maxQ; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aC', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(new THREE.BufferAttribute(ix, 1));
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.ShaderMaterial({
        name: 'trails',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        vertexShader: `attribute vec4 aC; varying vec4 vC; void main(){ vC=aC; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec4 vC; void main(){ float e=vC.a; float s=(e*e*e*.5+.6*smoothstep(.72,.95,e)*(1.-.5*smoothstep(.95,1.,e)))*(.8+.2*sin(e*44.)); gl_FragColor=vec4(vC.rgb*s,.16*s*max(vC.r,max(vC.g,vC.b))); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    void U;
  }
  push(id: number, grip: THREE.Vector3, tip: THREE.Vector3, c: C3, from = 0.35, w = 1) {
    let q = this.list.get(id);
    if (!q) this.list.set(id, (q = { p: [], c, w }));
    q.c = c;
    q.w = w;
    const a = new THREE.Vector3().lerpVectors(grip, tip, from),
      b = tip.clone();
    const l = q.p[q.p.length - 1];
    if (l && l.b.distanceToSquared(b) < 1e-4) {
      l.t = 0;
      return;
    }
    q.p.push({ a, b, t: 0 });
    if (q.p.length > 16) q.p.shift();
  }
  step(dt: number) {
    this.n = 0;
    const P = this.pos,
      C = this.col;
    const L = 0.13;
    const v = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (const [id, q] of this.list) {
      for (const p of q.p) p.t += dt;
      while (q.p.length && q.p[0].t > L) q.p.shift();
      if (!q.p.length) {
        this.list.delete(id);
        continue;
      }
      const n = q.p.length;
      for (let i = 0; i < n - 1; i++) {
        const p0 = q.p[Math.max(0, i - 1)],
          p1 = q.p[i],
          p2 = q.p[i + 1],
          p3 = q.p[Math.min(n - 1, i + 2)];
        for (let s = 0; s < 3; s++) {
          if (this.n >= this.max) break;
          const u0 = s / 3,
            u1 = (s + 1) / 3;
          const cr = (k: 'a' | 'b', u: number, o: THREE.Vector3) => {
            const u2 = u * u,
              u3 = u2 * u;
            const f0 = -0.5 * u3 + u2 - 0.5 * u,
              f1 = 1.5 * u3 - 2.5 * u2 + 1,
              f2 = -1.5 * u3 + 2 * u2 + 0.5 * u,
              f3 = 0.5 * u3 - 0.5 * u2;
            return o
              .set(0, 0, 0)
              .addScaledVector(p0[k], f0)
              .addScaledVector(p1[k], f1)
              .addScaledVector(p2[k], f2)
              .addScaledVector(p3[k], f3);
          };
          cr('a', u0, v[0]);
          cr('b', u0, v[1]);
          cr('b', u1, v[2]);
          cr('a', u1, v[3]);
          const f0 = 1 - (p1.t + (p2.t - p1.t) * u0) / L,
            f1 = 1 - (p1.t + (p2.t - p1.t) * u1) / L;
          const o = this.n * 12,
            c = this.n * 16;
          for (let k = 0; k < 4; k++) {
            P[o + k * 3] = v[k].x;
            P[o + k * 3 + 1] = v[k].y;
            P[o + k * 3 + 2] = v[k].z;
            const g = Math.pow(clamp(k < 2 ? f0 : f1), 1.7) * q.w * 0.8;
            C[c + k * 4] = q.c[0] * g;
            C[c + k * 4 + 1] = q.c[1] * g;
            C[c + k * 4 + 2] = q.c[2] * g;
            C[c + k * 4 + 3] = k === 1 || k === 2 ? 1 : 0;
          }
          this.n++;
        }
      }
    }
    const g = this.geo;
    g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
    for (const k of ['position', 'aC'] as const) {
      const b = g.getAttribute(k) as THREE.BufferAttribute;
      b.clearUpdateRanges();
      b.addUpdateRange(0, this.n * 4 * b.itemSize);
      b.needsUpdate = true;
    }
  }
}

/** Everything short-lived: lights that die, stains that fade, and small programs that draw themselves for a while. */
export class FxKit {
  parts = new Particles(3600);
  trails = new Trails();
  lights: L[] = [];
  decals: Decal[] = [];
  timed: Timed[] = [];
  time = 0;
  detail = 1;
  maxDecals = 150;
  alarm: Alarm;
  constructor(
    public batch: SpriteBatch,
    public ink: GroundInk,
    public h: (x: number, y: number) => number,
  ) {
    this.alarm = new Alarm(h);
  }
  /** x, y on the ground plane, z above it. */
  /** The same spark with the glare taken out: no brighter than cloth in lamplight, and half see-through. */
  private dull<T extends { c?: C3; c1?: C3; a?: number; add?: number }>(s: T): T {
    const lid = (c: C3 | undefined) => {
      const m = c ? Math.max(...c) : 0;
      return c && m > 0.6 ? mul(c, 0.6 / m) : c;
    };
    return { ...s, c: lid(s.c), ...(s.c1 ? { c1: lid(s.c1) } : {}), a: (s.a ?? 1) * 0.55, add: (s.add ?? 0) * 0.4 };
  }
  p(x: number, y: number, z: number, s: Omit<PSpec, 'x' | 'y' | 'z'> & { ground?: boolean }) {
    if (this.calm && (s.life ?? 1) < 1) s = this.dull(s);
    const g = this.h(x, y);
    this.parts.add({
      ...(s.mode === MODE.vel ? { asp: 0.09 } : {}),
      ...s,
      mode: (s.mode ?? 0) + (this.batch.keep ? 8 : 0),
      x,
      y: g + z,
      z: y,
      ...(s.ground ? { floor: g + 0.03 } : {}),
    });
  }
  many(n: number, f: (i: number, n: number) => void) {
    const m = Math.max(1, Math.round(n * this.detail));
    for (let i = 0; i < m; i++) f(i, m);
  }
  /** No sudden light. Lamps that are topped up every frame (very short lives) are steady, and stay. */
  calm = false;
  flash(x: number, y: number, z: number, r: number, c: C3, life = 0.25, k = 1, sh = 1) {
    if (this.calm && life > 0.1) k *= 0.18;
    this.lights.push({ x, y, z, r, c: mul(c, k), t: 0, life, sh });
    if (this.lights.length > 60) this.lights.shift();
  }
  decal(d: {
    x: number;
    y: number;
    r: number;
    s: number;
    a?: number;
    c?: C3;
    k?: number;
    g?: C3;
    p?: number;
    asp?: number;
    life?: number;
    fade?: number;
    grow?: number;
    gl?: number;
  }) {
    this.decals.push({
      a: rnd(TAU),
      c: [0, 0, 0],
      k: 0.8,
      g: [0, 0, 0],
      p: 0,
      asp: 1,
      life: 30,
      fade: 0.3,
      grow: 0,
      gl: 1.2,
      t: 0,
      seed: rnd(1),
      ...d,
    });
    if (this.decals.length > this.maxDecals) this.decals.shift();
  }
  run(life: number, f: Timed['f'], key?: string) {
    if (key) this.timed = this.timed.filter(q => q.key !== key);
    this.timed.push({ t: 0, life, f, key, keep: this.batch.keep });
  }
  stop(key: string) {
    this.timed = this.timed.filter(q => q.key !== key);
  }
  /** A flat ring rushing outwards. */
  ring(
    x: number,
    y: number,
    r: number,
    c: C3,
    life = 0.35,
    o: { sp?: number; z?: number; w?: number; from?: number; a?: number } = {},
  ) {
    const g = this.h(x, y);
    this.run(life, k => {
      const e = 1 - (1 - k) * (1 - k);
      const a = (1 - k) * (1 - k * 0.3) * (o.a ?? 1) * (this.calm ? 0.4 : 1);
      this.batch.put(
        x,
        g + (o.z ?? 0.12),
        y,
        (o.from ?? 0.15) * r + r * e * (1 - (o.from ?? 0.15)),
        o.sp ?? SP.ring,
        c[0],
        c[1],
        c[2],
        a,
        0,
        1,
        MODE.flat,
      );
    });
  }
  /** A bolt between two points, redrawn every few frames so it writhes. */
  bolt(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    P: Pal,
    life = 0.16,
    w = 0.1,
    jag = 0.35,
  ) {
    const pts: number[][] = [];
    const build = () => {
      pts.length = 0;
      const d = Math.hypot(bx - ax, by - ay, bz - az);
      const n = Math.max(3, Math.min(14, Math.round(d * 1.7)));
      let o1 = 0,
        o2 = 0;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const e = Math.sin(t * Math.PI) * jag;
        o1 = o1 * 0.5 + rnd(-1, 1) * e;
        o2 = o2 * 0.5 + rnd(-1, 1) * e;
        pts.push([ax + (bx - ax) * t + o1, az + (bz - az) * t + o2, ay + (by - ay) * t + (o2 - o1) * 0.6]);
      }
    };
    build();
    let next = 0.045;
    const B = this.batch;
    this.run(life, (k, t) => {
      if (t > next) {
        next += 0.045;
        build();
      }
      const a = k < 0.15 ? 1 : 1 - (k - 0.15) / 0.85;
      for (let i = 0; i < pts.length - 1; i++) {
        const p = pts[i],
          q = pts[i + 1];
        B.beam(
          p[0],
          p[1],
          p[2],
          q[0],
          q[1],
          q[2],
          w * 2.6,
          SP.band,
          P.mid[0] * 0.6,
          P.mid[1] * 0.6,
          P.mid[2] * 0.6,
          a * 0.5,
          1,
          0.4,
        );
        const e = 0.04,
          dx = (q[0] - p[0]) * e,
          dy = (q[1] - p[1]) * e,
          dz = (q[2] - p[2]) * e;
        B.beam(
          p[0] - dx,
          p[1] - dy,
          p[2] - dz,
          q[0] + dx,
          q[1] + dy,
          q[2] + dz,
          w * 0.7,
          SP.band,
          P.hot[0],
          P.hot[1],
          P.hot[2],
          a,
          1,
          0.3,
        );
      }
    });
  }
  /** Draw a mark on the ground for this frame only. */
  mark(
    x: number,
    y: number,
    r: number,
    s: number,
    a: number,
    k: number,
    c: C3,
    g: C3,
    p = 0,
    seed = 0.3,
    asp = 1,
    hole = 0,
  ) {
    this.ink.add(x, y, r, a, s, c[0], c[1], c[2], k, g[0], g[1], g[2], p, seed, asp, hole);
  }
  step(dt: number, lf: LightField, wx: number, wz: number) {
    this.time += dt;
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.t += dt;
      if (d.t >= d.life) {
        this.decals.splice(i, 1);
        continue;
      }
      const k = d.t / d.life;
      const f = k > 1 - d.fade ? (1 - k) / d.fade : 1;
      const g = Math.max(0, 1 - d.t / d.gl);
      const r = d.grow ? d.r * (1 - Math.exp(-d.t / d.grow)) : d.r;
      if (r > 0.01)
        this.ink.add(
          d.x,
          d.y,
          r,
          d.a,
          d.s,
          d.c[0],
          d.c[1],
          d.c[2],
          d.k * f,
          d.g[0] * g,
          d.g[1] * g,
          d.g[2] * g,
          d.p,
          d.seed,
          d.asp,
        );
    }
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i];
      l.t += dt;
      if (l.t >= l.life) {
        this.lights.splice(i, 1);
        continue;
      }
      const k = 1 - l.t / l.life;
      const f = k * k;
      lf.add(l.x, l.y, this.h(l.x, l.y) + l.z, l.r, l.c[0] * f, l.c[1] * f, l.c[2] * f, l.sh);
    }
    const T = this.timed;
    for (let i = 0; i < T.length; i++) {
      const q = T[i];
      q.t += dt;
      if (q.t >= q.life) {
        T.splice(i--, 1);
        continue;
      }
      this.batch.keep = q.keep;
      q.f(q.t / q.life, q.t, dt);
    }
    this.batch.keep = false;
    this.parts.step(dt, this.batch, wx, wz);
    this.trails.step(dt);
  }
  clear() {
    this.parts.clear();
    this.lights = [];
    this.decals = [];
    this.timed = [];
    this.trails.list.clear();
    this.alarm.clear();
  }
}
export { SP, MODE, SHAPE };
