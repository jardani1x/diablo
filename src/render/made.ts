import type { ModelData } from './meshes';
import type { Assets } from './assets';

/**
 * A few plain things the story needs, put together here out of boards and nails instead of being sculpted: a sickbed,
 * a pair of shutters, a slate. The same stuffs as everything else (materials.ts), so that they sit in the same light.
 */
type V3 = [number, number, number];
interface Stuff {
  c: V3;
  k: number;
  rough: number;
  metal?: number;
  glow?: number;
  ao?: number;
}
const WOOD: Stuff = { c: [80, 60, 43], k: 40, rough: 220 },
  OAK: Stuff = { c: [58, 44, 33], k: 8, rough: 222 },
  LINEN: Stuff = { c: [150, 138, 116], k: 4, rough: 240 },
  BLANKET: Stuff = { c: [92, 60, 50], k: 4, rough: 244 },
  IRON: Stuff = { c: [88, 84, 80], k: 13, rough: 150, metal: 185 },
  SLATE: Stuff = { c: [40, 43, 50], k: 0, rough: 120 },
  CHALK: Stuff = { c: [196, 194, 184], k: 0, rough: 240 },
  PANE: Stuff = { c: [250, 186, 92], k: 0, rough: 160, glow: 200 },
  HOLE: Stuff = { c: [16, 14, 13], k: 0, rough: 250 };

class Carpenter {
  private pos: number[] = [];
  private nrm: number[] = [];
  private col: number[] = [];
  private par: number[] = [];
  private kind: number[] = [];
  private idx: number[] = [];
  private seed = 7;
  private rnd() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  /** One board: middle, size, stuff, turns about x, y, z. `out` lets the middle of the top swell, for a mattress. */
  box(at: V3, size: V3, s: Stuff, turn: V3 = [0, 0, 0], swell = 0) {
    const [cx, sx] = [Math.cos(turn[0]), Math.sin(turn[0])],
      [cy, sy] = [Math.cos(turn[1]), Math.sin(turn[1])],
      [cz, sz] = [Math.cos(turn[2]), Math.sin(turn[2])];
    const spin = (v: V3): V3 => {
      let [x, y, z] = v;
      [x, y] = [x * cz - y * sz, x * sz + y * cz];
      [y, z] = [y * cx - z * sx, y * sx + z * cx];
      [x, z] = [x * cy + z * sy, -x * sy + z * cy];
      return [x, y, z];
    };
    const shade = 0.86 + this.rnd() * 0.26,
      n = swell ? 4 : 1;
    for (const [axis, sign] of [
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [2, 1],
      [2, -1],
    ] as [number, number][]) {
      const u = (axis + 1) % 3,
        v = (axis + 2) % 3,
        base = this.kind.length,
        N: V3 = [0, 0, 0];
      N[axis] = sign;
      const nn = spin(N);
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const p: V3 = [0, 0, 0],
            a = (i / n) * 2 - 1,
            b = (j / n) * 2 - 1;
          p[axis] = (sign * size[axis]) / 2;
          p[u] = (a * size[u]) / 2;
          p[v] = (b * size[v]) / 2;
          // soft things sag at their edges
          if (swell)
            p[1] +=
              (p[1] > 0 ? swell : 0) *
              (1 - Math.abs((2 * p[0]) / size[0]) ** 2) *
              (1 - Math.abs((2 * p[2]) / size[2]) ** 4);
          const q = spin(p);
          this.pos.push(at[0] + q[0], at[1] + q[1], at[2] + q[2]);
          this.nrm.push(...nn);
          const low = axis === 1 && sign < 0 ? 0.5 : axis === 1 ? 1 : 0.7 + 0.3 * (p[1] / size[1] + 0.5);
          this.col.push(
            ...s.c.map(c => Math.max(0, Math.min(255, Math.round(c * shade)))),
            Math.round((s.ao ?? 205) * low),
          );
          this.par.push(s.rough, s.metal ?? 0, s.glow ?? 0, 0);
          this.kind.push(s.k);
        }
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = base + i + j * (n + 1),
            b = a + 1,
            c = a + n + 1,
            d = c + 1;
          if (sign > 0) this.idx.push(a, b, d, a, d, c);
          else this.idx.push(a, d, b, a, c, d);
        }
    }
    return this;
  }
  done(name: string, meta: ModelData['meta'] = {} as ModelData['meta']): ModelData {
    const min = [1e9, 1e9, 1e9],
      max = [-1e9, -1e9, -1e9];
    this.pos.forEach((v, i) => {
      min[i % 3] = Math.min(min[i % 3], v);
      max[i % 3] = Math.max(max[i % 3], v);
    });
    return {
      name,
      vcount: this.kind.length,
      pos: new Float32Array(this.pos),
      nrm: new Float32Array(this.nrm),
      col: new Uint8Array(this.col),
      par: new Uint8Array(this.par),
      kind: new Uint8Array(this.kind),
      skinI: null,
      skinW: null,
      index: new Uint16Array(this.idx),
      min,
      max,
      bones: [],
      meta,
    } as unknown as ModelData;
  }
}

/** A narrow bed, head at -z. Slept in, or stripped. */
function bed(made: boolean): ModelData {
  const c = new Carpenter(),
    W = 0.92,
    L = 1.9;
  for (const x of [-1, 1]) {
    c.box([(x * W) / 2, 0.42, -L / 2], [0.09, 0.98, 0.09], OAK).box([(x * W) / 2, 0.3, L / 2], [0.09, 0.62, 0.09], OAK);
    c.box([(x * W) / 2, 0.3, 0], [0.06, 0.16, L], WOOD);
  }
  for (const y of [0.5, 0.68, 0.84]) c.box([0, y, -L / 2], [W, 0.12, 0.05], WOOD, [0, 0, (y - 0.68) * 0.05]);
  c.box([0, 0.42, L / 2], [W, 0.14, 0.05], WOOD);
  for (let i = 0; i < 7; i++) c.box([0, 0.27, -0.8 + i * 0.27], [W - 0.05, 0.03, 0.15], WOOD);
  if (!made) return c.box([0.06, 0.33, 0.62], [0.62, 0.12, 0.34], LINEN, [0, 0.25, 0], 0.03).done('sickbedo');
  c.box([0, 0.37, 0], [W - 0.08, 0.16, L - 0.08], LINEN, [0, 0, 0], 0.03);
  c.box([0, 0.49, -0.68], [0.6, 0.13, 0.36], LINEN, [-0.14, 0.05, 0], 0.07);
  c.box([0, 0.41, 0.24], [W + 0.06, 0.15, 1.24], BLANKET, [0, 0, 0], 0.05).box(
    [0, 0.49, -0.34],
    [W + 0.04, 0.05, 0.22],
    LINEN,
    [0.05, 0.02, 0],
    0.03,
  );
  // a board at the foot with something written on it
  c.box([0, 0.62, L / 2 + 0.05], [0.36, 0.26, 0.03], OAK, [-0.12, 0, 0]);
  for (let i = 0; i < 3; i++)
    c.box(
      [-0.02 + (i & 1) * 0.02, 0.69 - i * 0.06, L / 2 + 0.072 - i * 0.007 + 0.004],
      [0.24 - i * 0.05, 0.016, 0.008],
      CHALK,
      [-0.12, 0, 0],
    );
  return c.done('sickbed');
}

/** A window high in a wall that faces +z: shutters to, and shutters back with a light behind them. */
function shutter(open: boolean): ModelData {
  const c = new Carpenter(),
    w = 0.4,
    h = 0.86,
    y = 1.31;
  for (const s of [-1, 1]) c.box([s * (w + 0.05), y, 0], [0.1, h + 0.2, 0.12], OAK);
  c.box([0, y + h / 2 + 0.06, 0], [2 * w + 0.24, 0.12, 0.14], OAK).box(
    [0, y - h / 2 - 0.05, 0.03],
    [2 * w + 0.3, 0.1, 0.2],
    OAK,
  );
  if (open) {
    c.box([0, y, -0.02], [2 * w, h, 0.03], PANE).box([0, y, 0.012], [0.045, h, 0.04], OAK);
    for (const q of [-0.16, 0.16]) c.box([0, y + q, 0.012], [2 * w, 0.035, 0.035], OAK);
  } else c.box([0, y, -0.03], [2 * w, h, 0.02], HOLE);
  for (const s of [-1, 1]) {
    // the leaf turns about its outer edge
    const t = open ? s * 2.5 : 0,
      hx = s * w,
      put = (dx: number, dy: number, dz: number, z: V3, m: Stuff, roll = 0) => {
        const X = -s * dx,
          cs = Math.cos(t),
          sn = Math.sin(t);
        c.box([hx + X * cs + dz * sn, y + dy, 0.075 - X * sn + dz * cs], z, m, [0, t, roll]);
      };
    for (let i = 0; i < 3; i++) put(0.076 + i * 0.152, 0, 0, [0.142, h - (i === 1 ? 0 : 0.02), 0.035], WOOD);
    for (const q of [-0.3, 0.3]) put(w / 2, q, 0.03, [w - 0.04, 0.09, 0.025], OAK);
    put(w / 2, 0, 0.03, [0.62, 0.07, 0.022], OAK, s * 0.93);
    for (const q of [-0.3, 0.3]) put(0.03, q, 0.05, [0.08, 0.05, 0.02], IRON);
  }
  // twelve years of the same nail
  if (!open)
    c.box([0, y, 0.13], [0.34, 0.1, 0.03], OAK, [0, 0, 0.08])
      .box([-0.1, y - 0.01, 0.15], [0.03, 0.03, 0.02], IRON)
      .box([0.1, y + 0.01, 0.15], [0.03, 0.03, 0.02], IRON);
  return c.done(open ? 'shutter1o' : 'shutter1');
}

/** A writing slate leaned against a box. */
function slate(): ModelData {
  const c = new Carpenter(),
    lean = -0.42;
  c.box([0, 0.24, -0.3], [0.62, 0.48, 0.42], WOOD).box([0, 0.5, -0.3], [0.68, 0.05, 0.48], OAK);
  const on = (x: number, up: number, out: number, z: V3, m: Stuff) =>
    c.box(
      [x, 0.02 + up * Math.cos(lean) + out * Math.sin(-lean), 0.26 + up * Math.sin(lean) + out * Math.cos(lean)],
      z,
      m,
      [lean, 0, 0],
    );
  on(0, 0.36, 0, [0.56, 0.7, 0.03], SLATE);
  for (const s of [-1, 1]) on(s * 0.29, 0.36, 0.005, [0.05, 0.76, 0.05], OAK);
  for (const u of [0, 0.72]) on(0, u, 0.005, [0.62, 0.05, 0.05], OAK);
  for (let i = 0; i < 6; i++)
    on(-0.03 + (i % 3) * 0.015, 0.6 - i * 0.085, 0.02, [i === 5 ? 0.2 : 0.4 - (i % 2) * 0.07, 0.018, 0.006], CHALK);
  return c.done('slate1');
}

/** The same thing with its light out. */
function unlit(m: ModelData, name: string): ModelData {
  const par = new Uint8Array(m.par),
    col = new Uint8Array(m.col);
  for (let i = 0; i < m.vcount; i++)
    if (par[i * 4 + 2] > 8) {
      par[i * 4 + 2] = 0;
      for (let k = 0; k < 3; k++) col[i * 4 + k] = 46 + 5 * (2 - k);
    }
  return { ...m, name, par, col, meta: { ...m.meta, fire: [], flames: [] } };
}

/** Add them to what has been loaded. */
export function makeThings(a: Assets) {
  for (const m of [bed(true), bed(false), shutter(false), shutter(true), slate()]) a.models.set(m.name, m);
  for (const n of ['lamppost1', 'lantern1'])
    if (a.has(n) && !a.has(n + 'o')) a.models.set(n + 'o', unlit(a.data(n), n + 'o'));
}
