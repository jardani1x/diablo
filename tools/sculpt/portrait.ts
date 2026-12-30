// Draws a sculpt one pixel at a time, straight from its shapes: no polygons, so metal has scratches, mail has rings and skin has pores.
// Slow and lovely. Used for the hero portraits and every item in the satchel.
import { Sculpt, V3, v, fbm, noise3, Mat, Prim } from './sdf.ts';

export interface Cam {
  eye: V3;
  at: V3;
  /** Half the height of the picture, in metres at the point looked at. */
  half: number;
  up?: V3;
}
export interface Lamp {
  dir: V3;
  c: V3;
  size?: number;
  shadow?: boolean;
}
export interface Scene {
  cam: Cam;
  lamps: Lamp[];
  amb: V3;
  ground: V3;
  w: number;
  h: number;
  ss: number;
  exposure: number;
  /** Where the fire is, for the glow on the edges. */
  rim?: V3;
}

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  mix = (a: number, b: number, t: number) => a + (b - a) * t,
  step = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
const fract = (x: number) => x - Math.floor(x);

/** How each stuff is roughened, as a height in metres; its slope tilts the light. */
const GRAIN: Record<string, (x: number, y: number, z: number) => number> = {
  plate: (x, y, z) =>
    0.0007 * fbm(x * 38, y * 38, z * 38, 2) +
    0.00012 * noise3(x * 420 + y * 160, y * 60, z * 420) +
    0.0011 * noise3(x * 13, y * 13, z * 13),
  leather: (x, y, z) => {
    const a = Math.abs(noise3(x * 170, y * 170, z * 170)),
      b = Math.abs(noise3(x * 420 + 9, y * 420, z * 420));
    return -0.00034 * Math.exp(-a * 9) - 0.00014 * Math.exp(-b * 9) + 0.0011 * fbm(x * 20, y * 20, z * 20, 2);
  },
  cloth: (x, y, z) => 0.00016 * noise3(x * 700, y * 700, z * 700) + 0.0021 * fbm(x * 26, y * 11, z * 26, 3),
  mail: (x, y, z) => {
    const q = 105,
      row = Math.floor(y * q),
      u = fract(Math.atan2(x, z + 0.0001) * 0.155 * q + (row & 1) * 0.5) - 0.5,
      w = fract(y * q) - 0.5;
    const r = Math.hypot(u, w * 1.05);
    return 0.0034 * Math.exp(-(((r - 0.33) / 0.13) ** 2));
  },
  hair: (x, y, z) => 0.0036 * noise3(x * 230, y * 10, z * 230) + 0.0045 * noise3(x * 80 + 5, y * 5, z * 80),
  fur: (x, y, z) =>
    0.0055 * noise3(x * 130, y * 26 + noise3(x * 14, y * 14, z * 14) * 3, z * 130) +
    0.0032 * noise3(x * 330, y * 46 + noise3(x * 14, y * 14, z * 14) * 5, z * 330),
  skin: (x, y, z) => 0.00005 * noise3(x * 520, y * 520, z * 520) + 0.0003 * fbm(x * 60, y * 60, z * 60, 3),
  wood: (x, y, z) => 0.0011 * noise3(x * 190, y * 9, z * 190) + 0.0011 * noise3(x * 60, y * 5 + 3, z * 60),
  bone: (x, y, z) =>
    -0.0011 * Math.max(0, noise3(x * 130, y * 130, z * 130) - 0.25) + 0.001 * fbm(x * 40, y * 40, z * 40, 2),
};
const guess = (m: Mat) => m.tx ?? (m.metal > 0.5 ? 'plate' : m.glow > 0.3 ? '' : m.rough > 0.85 ? 'cloth' : 'leather');

export function draw(s: Sculpt, sc: Scene): { rgba: Float32Array; w: number; h: number } {
  // which shapes matter where: a fine map for the surface itself and a coarse one for the soft dark round it
  const near = (G: number, reach: number) => {
    const cells = new Map<number, Prim[]>(),
      half = G * 0.5 * Math.sqrt(3);
    return (x: number, y: number, z: number) => {
      const a = Math.floor(x / G) + 512,
        b = Math.floor(y / G) + 512,
        c = Math.floor(z / G) + 512,
        key = a + 1024 * (b + 1024 * c);
      let L = cells.get(key);
      if (!L) {
        const cx = (a - 511.5) * G,
          cy = (b - 511.5) * G,
          cz = (c - 511.5) * G;
        L = s.prims.filter(
          p => !p.far && Math.hypot(cx - p.s.c[0], cy - p.s.c[1], cz - p.s.c[2]) - p.s.r <= half + reach + p.k + p.soft,
        );
        cells.set(key, L);
      }
      return L;
    };
  };
  const REACH = 0.028,
    FAR = 0.13,
    list = near(0.022, REACH),
    wide = near(0.09, FAR);
  const D = (x: number, y: number, z: number) => {
      const L = list(x, y, z);
      return L.length ? Math.min(REACH, s.dist(x, y, z, L)) : REACH;
    },
    D2 = (x: number, y: number, z: number) => Math.min(FAR, s.dist(x, y, z, wide(x, y, z)));
  // the sculpt's own box
  const mn: V3 = [1e9, 1e9, 1e9],
    mx: V3 = [-1e9, -1e9, -1e9];
  for (const p of s.prims)
    if (p.op === 'add')
      for (let i = 0; i < 3; i++) {
        mn[i] = Math.min(mn[i], p.s.c[i] - p.s.r - 0.02);
        mx[i] = Math.max(mx[i], p.s.c[i] + p.s.r + 0.02);
      }
  if (s.clip)
    for (let i = 0; i < 3; i++) {
      mn[i] = Math.max(mn[i], s.clip[0][i]);
      mx[i] = Math.min(mx[i], s.clip[1][i]);
    }
  const f = v.norm(v.sub(sc.cam.at, sc.cam.eye)),
    r = v.norm(v.cross(f, sc.cam.up ?? [0, 1, 0])),
    u = v.cross(r, f),
    dist0 = v.len(v.sub(sc.cam.at, sc.cam.eye));
  const hit = (o: V3, d: V3, tmax: number): number => {
    let t0 = 0,
      t1 = tmax;
    for (let i = 0; i < 3; i++) {
      const inv = 1 / (d[i] || 1e-9);
      let a = (mn[i] - o[i]) * inv,
        b = (mx[i] - o[i]) * inv;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, b);
    }
    if (t0 >= t1) return -1;
    let t = t0;
    for (let i = 0; i < 260 && t < t1; i++) {
      const q = D(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
      if (q < 0.00045) return t;
      t += q * 0.82;
    }
    return -1;
  };
  const shade = (p: V3, n: V3, d: V3, size: number, maxT: number) => {
    let k = 1,
      t = 0.006;
    for (let i = 0; i < 46 && t < maxT; i++) {
      const q = D(p[0] + n[0] * 0.004 + d[0] * t, p[1] + n[1] * 0.004 + d[1] * t, p[2] + n[2] * 0.004 + d[2] * t);
      k = Math.min(k, 0.5 + (0.5 * q) / (size * t));
      if (k < 0.01) return 0;
      t += clamp(q * 0.9, 0.004, 0.08);
    }
    return step(0, 1, k);
  };
  const surf = (x: number, y: number, z: number) => {
    const P = list(x, y, z),
      ds: number[] = [];
    let dm = 1e9,
      cutAt = -1;
    for (const p of P) ds.push(p.s.d(x, y, z));
    P.forEach((p, i) => {
      if (p.op === 'sub' && ds[i] < -0.004) cutAt = i;
    });
    if (cutAt >= 0 && !P.some((p, i) => i > cutAt && p.op === 'add' && ds[i] < 0.012)) cutAt = -1;
    P.forEach((p, i) => {
      if (p.op === 'add') {
        if (i < cutAt) ds[i] = 1e3;
        else if (ds[i] < dm) dm = ds[i];
      }
    });
    const o: Mat = { c: [0, 0, 0], rough: 0, metal: 0, glow: 0, tint: 0, vary: 0, wear: 0 };
    let w = 0,
      best = 1e9,
      tx = '',
      skin = 0;
    P.forEach((p, i) => {
      if (p.op !== 'add') return;
      const k = Math.exp(-(ds[i] - dm) / 0.0016);
      if (k < 0.01) return;
      const m = p.m;
      for (let j = 0; j < 3; j++) o.c[j] += m.c[j] ** 2.2 * k;
      o.rough += m.rough * k;
      o.metal += m.metal * k;
      o.glow += m.glow * k;
      o.vary += m.vary * k;
      o.wear += m.wear * k;
      w += k;
      if (ds[i] < best) {
        best = ds[i];
        tx = guess(m);
      }
    });
    for (let j = 0; j < 3; j++) o.c[j] /= w;
    o.rough /= w;
    o.metal /= w;
    o.glow /= w;
    o.vary /= w;
    o.wear /= w;
    P.forEach((p, i) => {
      let t = 0;
      if (p.op === 'sub' && p.own) t = clamp(1 - Math.abs(ds[i]) / 0.004);
      else if (p.op === 'paint') t = clamp(0.5 - ds[i] / (2 * Math.min(p.soft, 0.006) + 1e-5));
      if (t > 0) {
        const m = p.m;
        for (let j = 0; j < 3; j++) o.c[j] = mix(o.c[j], m.c[j] ** 2.2, t);
        o.rough = mix(o.rough, m.rough, t);
        o.metal = mix(o.metal, m.metal, t);
        o.glow = mix(o.glow, m.glow, t);
        if (t > 0.5 && m.tx) tx = m.tx;
      }
    });
    skin = tx === 'skin' ? 1 : 0;
    return { m: o, tx, skin };
  };
  /** What a mirror would see: a dim hall, a pale window high on the left, a fire low on the right. */
  const env = (d: V3, ro: number): V3 => {
    const up = d[1] * 0.5 + 0.5;
    const o: V3 = [
      mix(sc.ground[0], sc.amb[0], up),
      mix(sc.ground[1], sc.amb[1], up),
      mix(sc.ground[2], sc.amb[2], up),
    ];
    const sharp = mix(70, 2.2, Math.sqrt(ro)),
      norm = mix(1.5, 0.34, Math.sqrt(ro));
    for (const l of sc.lamps) {
      const c = Math.max(0, v.dot(d, l.dir)) ** sharp * norm;
      for (let i = 0; i < 3; i++) o[i] += l.c[i] * c;
    }
    return o;
  };
  const W = sc.w * sc.ss,
    H = sc.h * sc.ss,
    out = new Float32Array(sc.w * sc.h * 4),
    asp = sc.w / sc.h;
  const tan = sc.cam.half / dist0;
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const a = (((px + 0.5) / W) * 2 - 1) * tan * asp,
        b = (1 - ((py + 0.5) / H) * 2) * tan;
      const d = v.norm(v.add(f, v.add(v.mul(r, a), v.mul(u, b))));
      const t = hit(sc.cam.eye, d, dist0 * 3);
      if (t < 0) continue;
      const x = sc.cam.eye[0] + d[0] * t,
        y = sc.cam.eye[1] + d[1] * t,
        z = sc.cam.eye[2] + d[2] * t,
        e = 0.0007;
      let n: V3 = [D(x + e, y, z) - D(x - e, y, z), D(x, y + e, z) - D(x, y - e, z), D(x, y, z + e) - D(x, y, z - e)];
      n = v.norm(n);
      if (v.dot(n, d) > 0.2) n = v.mul(n, -1);
      const gn = n;
      const { m, tx, skin } = surf(x, y, z);
      // worn edges and dirty corners, from how the surface bends
      const h = 0.0065;
      let cv = 0;
      for (const q of [
        [1, 1, 1],
        [-1, -1, 1],
        [-1, 1, -1],
        [1, -1, -1],
        [-1, -1, -1],
        [1, 1, -1],
        [1, -1, 1],
        [-1, 1, 1],
      ])
        cv += D(x + q[0] * h, y + q[1] * h, z + q[2] * h);
      cv = cv / 8 / h;
      const nz = fbm(x * 21, y * 21, z * 21, 3),
        edge = clamp((cv - 0.12) * 2.6),
        cav = clamp((-cv - 0.03) * 3.4);
      const gr = GRAIN[tx];
      if (gr) {
        const E = 0.0009,
          g0 = gr(x, y, z);
        const g: V3 = [(gr(x + E, y, z) - g0) / E, (gr(x, y + E, z) - g0) / E, (gr(x, y, z + E) - g0) / E];
        const gdn = v.dot(g, n);
        n = v.norm([n[0] - (g[0] - n[0] * gdn), n[1] - (g[1] - n[1] * gdn), n[2] - (g[2] - n[2] * gdn)]);
      }
      const c: V3 = [...m.c];
      let ro = m.rough;
      const g1 = clamp(1 + m.vary * (nz * 2.6 + 0.5 * noise3(x * 140, y * 140, z * 140)), 0.35, 1.7) * (1 - 0.72 * cav);
      for (let i = 0; i < 3; i++) c[i] *= mix(g1, 1, m.glow);
      if (tx === 'hair' || tx === 'fur') {
        const k =
          tx === 'hair'
            ? 0.3 + 1.1 * clamp(0.5 + noise3(x * 190, y * 9, z * 190) + 0.5 * noise3(x * 480, y * 12, z * 480))
            : 0.25 +
              1.2 *
                clamp(
                  0.45 +
                    noise3(x * 130, y * 26 + noise3(x * 14, y * 14, z * 14) * 3, z * 130) +
                    0.6 * noise3(x * 330, y * 46, z * 330),
                );
        for (let i = 0; i < 3; i++) c[i] *= k;
      }
      if (tx === 'mail') {
        const k = clamp(0.25 + GRAIN.mail(x, y, z) * 330, 0.2, 1.25);
        for (let i = 0; i < 3; i++) c[i] *= k;
      }
      const wear = m.wear * edge * clamp(0.55 + nz * 1.6) * (1 - m.glow);
      for (let i = 0; i < 3; i++) c[i] = mix(c[i], Math.min(1, c[i] * 2.4 + 0.035), wear);
      if (m.metal > 0.4) {
        ro = clamp(ro + 0.28 * clamp(nz * 2) - 0.12 * wear + 0.25 * cav, 0.12, 1);
        const rust = clamp((noise3(x * 31 + 7, y * 31, z * 31) - 0.18) * 2.2) * 0.55 * m.vary * 2 + cav * 0.35;
        c[0] = mix(c[0], 0.075, clamp(rust));
        c[1] = mix(c[1], 0.04, clamp(rust));
        c[2] = mix(c[2], 0.024, clamp(rust));
      }
      let ao = 0,
        aw = 0;
      for (let i = 1; i <= 6; i++) {
        const q = i * i * 0.0033 + 0.002;
        const k = 0.78 ** i;
        ao += k * clamp((q - (i < 3 ? D : D2)(x + gn[0] * q, y + gn[1] * q, z + gn[2] * q)) / q);
        aw += k;
      }
      ao = (1 - ao / aw) ** 1.6;
      const V = v.mul(d, -1),
        nv = Math.max(0.02, v.dot(n, V)),
        met = m.metal;
      const f0: V3 = [mix(0.04, c[0], met), mix(0.04, c[1], met), mix(0.04, c[2], met)];
      const o: V3 = [0, 0, 0];
      const up = n[1] * 0.5 + 0.5;
      for (let i = 0; i < 3; i++) o[i] += c[i] * (1 - met) * mix(sc.ground[i], sc.amb[i], up) * ao * 1.0;
      for (const l of sc.lamps) {
        const nl0 = v.dot(n, l.dir);
        const wrapd = skin ? 0.28 : 0;
        if (nl0 <= -wrapd) continue;
        const sh = l.shadow === false ? ao : shade([x, y, z], gn, l.dir, l.size ?? 0.12, 0.9);
        if (sh <= 0 && !skin) continue;
        const nl = Math.max(0, nl0);
        for (let i = 0; i < 3; i++) {
          const sub = skin ? [0.28, 0.1, 0.055][i] : 0;
          const dif = skin ? Math.max(0, (nl0 + sub) / (1 + sub)) * mix(sh, 1, sub * 0.25) : nl * sh;
          o[i] += c[i] * (1 - met) * l.c[i] * dif;
        }
        const hv = v.norm(v.add(l.dir, V)),
          nh = Math.max(0, v.dot(n, hv)),
          vh = Math.max(0, v.dot(V, hv)),
          al = Math.max(0.02, ro * ro),
          a2 = al * al,
          dd = nh * nh * (a2 - 1) + 1,
          k = (ro + 1) ** 2 / 8;
        const spec = a2 / (3.14 * dd * dd) / (4 * (nl * (1 - k) + k) * (nv * (1 - k) + k));
        const fr = (1 - vh) ** 5;
        for (let i = 0; i < 3; i++) o[i] += Math.min(6, spec) * (f0[i] + (1 - f0[i]) * fr) * l.c[i] * nl * sh * 1.6;
      }
      const rf: V3 = v.sub(d, v.mul(n, 2 * v.dot(d, n))),
        en = env(rf, ro),
        fr = (1 - nv) ** 5 * (1 - ro);
      for (let i = 0; i < 3; i++)
        o[i] += en[i] * (f0[i] + (1 - f0[i]) * fr) * (met > 0.3 ? 1.15 : 0.5) * mix(ao, 1, 0.15);
      for (let i = 0; i < 3; i++) o[i] = o[i] * (1 - m.glow) + m.glow * c[i] * 2.6 * (0.55 + 0.75 * nv);
      const q = (Math.floor(px / sc.ss) + Math.floor(py / sc.ss) * sc.w) * 4;
      for (let i = 0; i < 3; i++) {
        const w = o[i] * sc.exposure,
          tm = (w * (2.51 * w + 0.03)) / (w * (2.43 * w + 0.59) + 0.14);
        out[q + i] += clamp(tm);
      }
      out[q + 3] += 1;
    }
  const nn = sc.ss * sc.ss,
    rgba = new Float32Array(sc.w * sc.h * 4);
  for (let i = 0; i < sc.w * sc.h; i++) {
    const k = out[i * 4 + 3];
    if (!k) continue;
    for (let j = 0; j < 3; j++) rgba[i * 4 + j] = (out[i * 4 + j] / k) ** (1 / 2.2);
    rgba[i * 4 + 3] = k / nn;
  }
  return { rgba, w: sc.w, h: sc.h };
}
/** A cold window above, a fire below, and a hard edge of light behind. */
export const FIRESIDE: Pick<Scene, 'lamps' | 'amb' | 'ground' | 'exposure'> = {
  lamps: [
    { dir: v.norm([-0.62, 0.72, 0.62]), c: [2.5, 2.38, 2.3], size: 0.14 },
    { dir: v.norm([0.8, -0.12, 0.5]), c: [0.95, 0.4, 0.13], size: 0.3 },
    { dir: v.norm([0.72, 0.42, -0.72]), c: [0.9, 1.35, 2.3], size: 0.1 },
    { dir: v.norm([-0.8, 0.2, -0.6]), c: [0.5, 0.62, 0.9], size: 0.1 },
  ],
  amb: [0.075, 0.09, 0.13],
  ground: [0.075, 0.045, 0.028],
  exposure: 0.8,
};
