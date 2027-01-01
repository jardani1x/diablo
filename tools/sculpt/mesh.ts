// Polygonise a Sculpt: surface nets -> projection -> attribute baking (paint, AO, wear) -> simplification -> skin weights.
import { grain, kindOf } from './kinds.ts';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { Sculpt, V3, fbm, noise3, Mat, Prim } from './sdf.ts';

export interface BakedMesh {
  name: string;
  vcount: number;
  pos: Float32Array;
  nrm: Float32Array;
  col: Uint8Array;
  par: Uint8Array;
  /** What it is made of: see kinds.ts. */
  kind?: Uint8Array;
  skinI: Uint8Array | null;
  skinW: Uint8Array | null;
  uv?: ArrayLike<number> | null;
  index: Uint32Array;
  /** Far fewer triangles over the same points, for its shadow (thin.ts). */
  shade?: ArrayLike<number> | null;
  min: V3;
  max: V3;
  bones: { name: string; parent: number; pos: V3; rot: number[] }[];
  sockets: Sculpt['sockets'];
  meta: Record<string, unknown>;
}

const DIRS: V3[] = [];
{
  const n = 22,
    g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2,
      r = Math.sqrt(1 - y * y);
    DIRS.push([Math.cos(g * i) * r, y, Math.sin(g * i) * r]);
  }
}

export async function bake(s: Sculpt): Promise<BakedMesh> {
  await MeshoptSimplifier.ready;
  await MeshoptEncoder.ready;
  const c = s.cell;
  const adds = s.prims.filter(p => p.op === 'add');
  const mn: V3 = [1e9, 1e9, 1e9],
    mx: V3 = [-1e9, -1e9, -1e9];
  for (const p of adds)
    for (let i = 0; i < 3; i++) {
      mn[i] = Math.min(mn[i], p.s.c[i] - p.s.r - p.k * 0.3);
      mx[i] = Math.max(mx[i], p.s.c[i] + p.s.r + p.k * 0.3);
    }
  if (s.ground) mn[1] = Math.max(mn[1], -c * 2.5);
  if (s.clip)
    for (let i = 0; i < 3; i++) {
      mn[i] = Math.max(mn[i], s.clip[0][i]);
      mx[i] = Math.min(mx[i], s.clip[1][i]);
    }
  for (let i = 0; i < 3; i++) {
    mn[i] -= c * 2;
    mx[i] += c * 2;
  }
  const nx = Math.ceil((mx[0] - mn[0]) / c) + 1,
    ny = Math.ceil((mx[1] - mn[1]) / c) + 1,
    nz = Math.ceil((mx[2] - mn[2]) / c) + 1;
  if (nx * ny * nz > 60e6) throw new Error(`${s.name}: grid too big ${nx}x${ny}x${nz}`);
  const F = new Float32Array(nx * ny * nz);
  const id = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  // Primitives are culled per 16-cell tile: only those whose bounds come within `reach` of the tile can change the answer there.
  const T = 16,
    half = T * 0.5 * Math.sqrt(3) * c;
  const tiles = (reach: number) => {
    const M = new Map<number, Prim[]>();
    return (x: number, y: number, z: number) => {
      const tx = Math.floor((x - mn[0]) / c / T),
        ty = Math.floor((y - mn[1]) / c / T),
        tz = Math.floor((z - mn[2]) / c / T);
      const key = tx + 1 + 512 * (ty + 1 + 512 * (tz + 1));
      let L = M.get(key);
      if (!L) {
        const cx = mn[0] + (tx + 0.5) * T * c,
          cy = mn[1] + (ty + 0.5) * T * c,
          cz = mn[2] + (tz + 0.5) * T * c;
        L = s.prims.filter(
          p => Math.hypot(cx - p.s.c[0], cy - p.s.c[1], cz - p.s.c[2]) - p.s.r <= half + reach + p.k + p.soft,
        );
        M.set(key, L);
      }
      return L;
    };
  };
  const nearL = tiles(c * 9),
    farL = tiles(c * 15);
  const B = 4,
    lim = B * c * 0.87 * 1.6 + c * 2;
  for (let bz = 0; bz < nz; bz += B)
    for (let by = 0; by < ny; by += B)
      for (let bx = 0; bx < nx; bx += B) {
        const h = (B - 1) / 2;
        const L = nearL(mn[0] + (bx + h) * c, mn[1] + (by + h) * c, mn[2] + (bz + h) * c);
        const d0 = s.dist(mn[0] + (bx + h) * c, mn[1] + (by + h) * c, mn[2] + (bz + h) * c, L);
        const X = Math.min(nx, bx + B),
          Y = Math.min(ny, by + B),
          Z = Math.min(nz, bz + B);
        const near = Math.abs(d0) < lim;
        for (let z = bz; z < Z; z++)
          for (let y = by; y < Y; y++)
            for (let x = bx; x < X; x++)
              F[id(x, y, z)] = near ? s.dist(mn[0] + x * c, mn[1] + y * c, mn[2] + z * c, L) : d0;
      }
  // surface nets
  const vmap = new Int32Array(nx * ny * nz).fill(-1);
  const V: number[] = [];
  const E = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  const f = new Float32Array(8);
  for (let z = 0; z < nz - 1; z++)
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        let m = 0;
        for (let i = 0; i < 8; i++) {
          f[i] = F[id(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2))];
          if (f[i] < 0) m |= 1 << i;
        }
        if (m === 0 || m === 255) continue;
        let px = 0,
          py = 0,
          pz = 0,
          n = 0;
        for (const [a, b] of E) {
          if (f[a] < 0 === f[b] < 0) continue;
          const t = f[a] / (f[a] - f[b]);
          px += (a & 1) + ((b & 1) - (a & 1)) * t;
          py += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          n++;
        }
        vmap[id(x, y, z)] = V.length / 3;
        V.push(mn[0] + (x + px / n) * c, mn[1] + (y + py / n) * c, mn[2] + (z + pz / n) * c);
      }
  const Q: number[] = [];
  const quad = (a: number, b: number, d: number, e: number, flip: boolean) => {
    if (a < 0 || b < 0 || d < 0 || e < 0) return;
    if (flip) Q.push(a, d, b, a, e, d);
    else Q.push(a, b, d, a, d, e);
  };
  for (let z = 1; z < nz - 1; z++)
    for (let y = 1; y < ny - 1; y++)
      for (let x = 1; x < nx - 1; x++) {
        const i = id(x, y, z),
          s0 = F[i] < 0;
        if (s0 !== F[i + 1] < 0)
          quad(vmap[id(x, y - 1, z - 1)], vmap[id(x, y, z - 1)], vmap[id(x, y, z)], vmap[id(x, y - 1, z)], !s0);
        if (s0 !== F[i + nx] < 0)
          quad(vmap[id(x - 1, y, z - 1)], vmap[id(x - 1, y, z)], vmap[id(x, y, z)], vmap[id(x, y, z - 1)], !s0);
        if (s0 !== F[i + nx * ny] < 0)
          quad(vmap[id(x - 1, y - 1, z)], vmap[id(x, y - 1, z)], vmap[id(x, y, z)], vmap[id(x - 1, y, z)], !s0);
      }
  let vc = V.length / 3;
  const pos = new Float32Array(V);
  const nrm = new Float32Array(vc * 3);
  const e = c * 0.4;
  const N = (x: number, y: number, z: number): V3 => {
    const L = nearL(x, y, z);
    const a = s.dist(x + e, y, z, L) - s.dist(x - e, y, z, L),
      b = s.dist(x, y + e, z, L) - s.dist(x, y - e, z, L),
      d = s.dist(x, y, z + e, L) - s.dist(x, y, z - e, L);
    const l = Math.hypot(a, b, d) || 1;
    return [a / l, b / l, d / l];
  };
  for (let i = 0; i < vc; i++) {
    let x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2];
    let n = N(x, y, z);
    for (let k = 0; k < 2; k++) {
      const d = Math.max(-c * 0.5, Math.min(c * 0.5, s.dist(x, y, z, nearL(x, y, z))));
      x -= n[0] * d * 0.9;
      y -= n[1] * d * 0.9;
      z -= n[2] * d * 0.9;
      if (k === 0) n = N(x, y, z);
    }
    n = N(x, y, z);
    pos.set([x, y, z], i * 3);
    nrm.set(n, i * 3);
  }
  // cut faces below ground
  let idx = new Uint32Array(Q);
  if (s.ground) {
    const k: number[] = [];
    for (let i = 0; i < idx.length; i += 3)
      if (Math.max(pos[idx[i] * 3 + 1], pos[idx[i + 1] * 3 + 1], pos[idx[i + 2] * 3 + 1]) > -c * 0.6)
        k.push(idx[i], idx[i + 1], idx[i + 2]);
    idx = new Uint32Array(k);
  }
  // base colours for all (needed by simplifier to respect paint borders)
  const base = new Float32Array(vc * 3);
  const mats: Mat[] = new Array(vc);
  const surf = (x: number, y: number, z: number): Mat => {
    let dm = 1e9;
    const ds: number[] = [];
    const P = nearL(x, y, z);
    for (const p of P) {
      const lb = Math.hypot(x - p.s.c[0], y - p.s.c[1], z - p.s.c[2]) - p.s.r;
      ds.push(p.op === 'paint' || lb < c * 4 ? p.s.d(x, y, z) : 1e3);
    }
    // stuff that was carved away earlier must not colour what was put into the hole later
    let cutAt = -1;
    P.forEach((p, i) => {
      if (p.op === 'sub' && ds[i] < -c * 0.4) cutAt = i;
    });
    if (cutAt >= 0 && !P.some((p, i) => i > cutAt && p.op === 'add' && ds[i] < c * 2)) cutAt = -1;
    P.forEach((p, i) => {
      if (p.op === 'add') {
        if (i < cutAt) ds[i] = 1e3;
        else if (ds[i] < dm) dm = ds[i];
      }
    });
    let w = 0;
    const o: Mat & { kind?: number } = { c: [0, 0, 0], rough: 0, metal: 0, glow: 0, tint: 0, vary: 0, wear: 0 };
    let best = -1;
    const acc = (m: Mat, k: number) => {
      o.c[0] += m.c[0] * k;
      o.c[1] += m.c[1] * k;
      o.c[2] += m.c[2] * k;
      o.rough += m.rough * k;
      o.metal += m.metal * k;
      o.glow += m.glow * k;
      o.tint += m.tint * k;
      o.vary += m.vary * k;
      o.wear += m.wear * k;
      w += k;
    };
    P.forEach((p, i) => {
      if (p.op === 'add') {
        const k = Math.exp(-(ds[i] - dm) / (c * 0.35));
        if (k > 0.01) acc(p.m, k);
        if (k > best) {
          best = k;
          o.kind = grain(kindOf(p.m), p.s);
        }
      }
    });
    const nrmz = () => {
      o.c = [o.c[0] / w, o.c[1] / w, o.c[2] / w];
      o.rough /= w;
      o.metal /= w;
      o.glow /= w;
      o.tint /= w;
      o.vary /= w;
      o.wear /= w;
      w = 1;
    };
    nrmz();
    const over = (m: Mat, t: number) => {
      for (let i = 0; i < 3; i++) o.c[i] += (m.c[i] - o.c[i]) * t;
      o.rough += (m.rough - o.rough) * t;
      o.metal += (m.metal - o.metal) * t;
      o.glow += (m.glow - o.glow) * t;
      o.tint += (m.tint - o.tint) * t;
      o.vary += (m.vary - o.vary) * t;
      o.wear += (m.wear - o.wear) * t;
    };
    P.forEach((p, i) => {
      if (p.op === 'sub' && (p as any).own) {
        const t = Math.max(0, 1 - Math.abs(ds[i]) / (c * 0.8));
        if (t > 0) over(p.m, t);
      } else if (p.op === 'paint') {
        const t = Math.min(1, Math.max(0, 0.5 - ds[i] / (2 * p.soft + 1e-5)));
        if (t > 0) over(p.m, t);
        if (t > 0.5) {
          const k = grain(kindOf(p.m), p.s);
          if (!(o.kind === 5 && (k === 6 || k === 7))) o.kind = k; /* war paint and stubble are still skin */
        }
      }
    });
    return o;
  };
  for (let i = 0; i < vc; i++) {
    const m = surf(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    mats[i] = m;
    base[i * 3] = m.c[0];
    base[i * 3 + 1] = m.c[1];
    base[i * 3 + 2] = m.c[2] + m.glow;
  }
  // simplify
  const attr = new Float32Array(vc * 6);
  for (let i = 0; i < vc; i++) {
    attr.set([nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2], base[i * 3], base[i * 3 + 1], base[i * 3 + 2]], i * 6);
  }
  const target = Math.min(idx.length, s.tris * 3);
  let out = idx;
  if (idx.length > target && s.fine) {
    // thin work (strings, chains): never move the surface by more than about a cell
    for (let e = c * s.fine; ; e *= 1.5) {
      const [r] = MeshoptSimplifier.simplifyWithAttributes(
        idx,
        pos,
        3,
        attr,
        6,
        [0.012, 0.012, 0.012, 0.03, 0.03, 0.03],
        null,
        target,
        e,
        ['ErrorAbsolute'],
      );
      out = r as Uint32Array<ArrayBuffer>;
      if (out.length <= target * 1.6 || e > c * 3) break;
    }
  } else if (idx.length > target) {
    const [r] = MeshoptSimplifier.simplifyWithAttributes(
      idx,
      pos,
      3,
      attr,
      6,
      [0.35, 0.35, 0.35, 0.7, 0.7, 0.7],
      null,
      target,
      0.08,
    );
    out = r as Uint32Array<ArrayBuffer>;
    if (out.length > target * 1.25) {
      const [r2] = MeshoptSimplifier.simplify(out, pos, 3, target, 0.1);
      out = r2 as Uint32Array<ArrayBuffer>;
    }
  }
  // drop tiny floating islands? no: authored on purpose. compact + reorder
  const [remap, uniq] = MeshoptEncoder.reorderMesh(new Uint32Array(out), true, true);
  const np = new Float32Array(uniq * 3),
    nn = new Float32Array(uniq * 3),
    nm: Mat[] = new Array(uniq);
  for (let i = 0; i < vc; i++) {
    const r = i < remap.length ? remap[i] : 0xffffffff;
    if (r >= uniq) continue;
    // remap only covers used vertices
    np.set(pos.subarray(i * 3, i * 3 + 3), r * 3);
    nn.set(nrm.subarray(i * 3, i * 3 + 3), r * 3);
    nm[r] = mats[i];
  }
  // MeshoptEncoder.reorderMesh rewrites a copy; rebuild index through remap
  const fi = new Uint32Array(out.length);
  for (let i = 0; i < out.length; i++) fi[i] = remap[out[i]];
  vc = uniq;
  const col = new Uint8Array(vc * 4),
    par = new Uint8Array(vc * 4),
    kind = new Uint8Array(vc);
  const B8 = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
  const bmn: V3 = [1e9, 1e9, 1e9],
    bmx: V3 = [-1e9, -1e9, -1e9];
  for (let i = 0; i < vc; i++) {
    const x = np[i * 3],
      y = np[i * 3 + 1],
      z = np[i * 3 + 2],
      n: V3 = [nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]];
    const m = nm[i];
    for (let k = 0; k < 3; k++) {
      bmn[k] = Math.min(bmn[k], np[i * 3 + k]);
      bmx[k] = Math.max(bmx[k], np[i * 3 + k]);
    }
    // ambient occlusion
    let occ = 0,
      tw = 0;
    const L = farL(x, y, z);
    if (!s.bare)
      for (const d of DIRS) {
        const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
        if (dn < 0.12) continue;
        for (const h of [c * 2, c * 5, c * 11]) {
          const sx = x + n[0] * c * 0.5 + d[0] * h,
            sy = y + n[1] * c * 0.5 + d[1] * h,
            sz = z + n[2] * c * 0.5 + d[2] * h;
          let q = s.dist(sx, sy, sz, L);
          if (s.ground) q = Math.min(q, sy + 0.02);
          occ += dn * (1 - Math.max(0, Math.min(1, q / (h * dn + c * 0.3))));
          tw += dn;
        }
      }
    const ao = Math.pow(Math.max(0, 1 - occ / (tw || 1)), 1.25);
    // curvature: + convex, - concave
    let cv = 0;
    const h = c * 1.4;
    for (const d of DIRS) cv += s.dist(x + d[0] * h, y + d[1] * h, z + d[2] * h, L);
    cv = cv / DIRS.length / h;
    const edge = Math.max(0, Math.min(1, (cv - 0.1) * 3.2)),
      cav = Math.max(0, Math.min(1, (-cv - 0.02) * 4));
    const nz1 = fbm(x * 5.1 + 3, y * 5.1, z * 5.1, 3),
      nz2 = noise3(x * 23, y * 23, z * 23);
    let g = 1 + m.vary * (nz1 * 1.6 + nz2 * 0.45);
    g *= 1 - 0.55 * cav;
    g *= 0.72 + 0.28 * ao;
    const wear = m.wear * edge * (0.6 + 0.6 * Math.max(0, nz1 + 0.35));
    const lit = 1 - m.glow;
    for (let k = 0; k < 3; k++) {
      let q = m.c[k];
      q = q * (1 + (g - 1) * lit);
      q += (Math.min(1, q * 1.7 + 0.06) - q) * wear * lit;
      col[i * 4 + k] = B8(q);
    }
    col[i * 4 + 3] = B8(ao);
    par[i * 4] = B8(Math.min(1, m.rough * (1 - 0.25 * wear) + 0.12 * cav));
    par[i * 4 + 1] = B8(m.metal);
    par[i * 4 + 2] = B8(m.glow);
    par[i * 4 + 3] = B8(m.tint);
    kind[i] = (m as Mat & { kind?: number }).kind ?? 0;
  }
  // skin
  let skinI: Uint8Array | null = null,
    skinW: Uint8Array | null = null;
  if (s.bones.length) {
    skinI = new Uint8Array(vc * 4);
    skinW = new Uint8Array(vc * 4);
    const bi = new Map(s.bones.map((b, i) => [b.name, i] as const));
    for (let i = 0; i < vc; i++) {
      const x = np[i * 3],
        y = np[i * 3 + 1],
        z = np[i * 3 + 2];
      let dm = 1e9;
      const ds: [number, number][] = [];
      const P = farL(x, y, z);
      P.forEach((p, j) => {
        if (p.op !== 'add') return;
        const lb = Math.hypot(x - p.s.c[0], y - p.s.c[1], z - p.s.c[2]) - p.s.r;
        if (lb > 0.2) return;
        const d = p.s.d(x, y, z);
        ds.push([j, d]);
        if (d < dm) dm = d;
      });
      const W = new Float32Array(s.bones.length);
      for (const [j, d] of ds) {
        const p = P[j];
        const w = Math.exp(-(d - dm) / Math.max(0.008, p.k * 0.45));
        if (w < 0.02) continue;
        if (typeof p.b === 'string') {
          const q = bi.get(p.b);
          if (q === undefined) throw new Error(`${s.name}: unknown bone ${p.b}`);
          W[q] += w;
        } else
          for (const [bn, bw] of Array.isArray(p.b) ? p.b : p.b(x, y, z)) {
            const q = bi.get(bn);
            if (q === undefined) throw new Error(`${s.name}: unknown bone ${bn}`);
            W[q] += w * bw;
          }
      }
      const ord = Array.from(W.keys())
        .sort((a, b) => W[b] - W[a])
        .slice(0, 4);
      let t = 0;
      for (const o of ord) t += W[o];
      if (t <= 0) {
        ord[0] = 0;
        W[0] = t = 1;
      }
      let rem = 255;
      ord.forEach((o, k) => {
        const q = k === 0 ? 0 : Math.round((W[o] / t) * 255);
        skinI![i * 4 + k] = o;
        skinW![i * 4 + k] = q;
        rem -= q;
      });
      skinW[i * 4] = rem;
    }
  }
  const bones = s.bones.map(b => ({
    name: b.name,
    parent: b.parent ? s.bones.findIndex(q => q.name === b.parent) : -1,
    pos: b.pos,
    rot: b.rot as number[],
  }));
  return {
    name: s.name,
    vcount: vc,
    pos: np,
    nrm: nn,
    col,
    par,
    kind,
    skinI,
    skinW,
    index: fi,
    min: bmn,
    max: bmx,
    bones,
    sockets: s.sockets,
    meta: s.meta,
  };
}
