import { Nav } from './nav';
import { clamp } from '../core/math';

export interface PropInst {
  m: string;
  x: number;
  y: number;
  a: number;
  s: number;
  h?: number;
  sway?: number;
  low?: boolean;
  glow?: number;
}
export interface LightInst {
  x: number;
  y: number;
  z: number;
  r: number;
  c: [number, number, number];
  f: number;
}
export interface ExitInst {
  x: number;
  y: number;
  a: number;
  to: string;
  label: string;
  back?: boolean;
}
export interface SpawnInst {
  def: string;
  x: number;
  y: number;
  rank: 0 | 1 | 2 | 3;
  group: number;
  dormant?: boolean;
  name?: string;
  /** Part of a scene. Its sleepers get up together. */
  scene?: string;
  /** Holds this spot, and goes no further from it than this. */
  post?: number;
  /** Carries a shield, and needs this many seconds to get it up again. */
  guard?: number;
  /** What is in the other hand. */
  gear?: string;
  /** How strong it is beside others of its kind. */
  k?: number;
}
/** A place laid out to be read before it is fought over (sim/encounters.ts). */
export interface Scene {
  id: string;
  group: number;
  x: number;
  y: number;
  a: number;
  gate: { x: number; y: number };
  court: { x: number; y: number };
  before: { x: number; y: number };
  way: { x: number; y: number }[];
}
export interface ObjInst {
  kind: string;
  x: number;
  y: number;
  a?: number;
  model?: string;
  r?: number;
  name?: string;
  data?: any;
  scale?: number;
  blocks?: boolean;
  light?: [number, number, number, number];
  hp?: number;
}

/** Static description of a generated place. Units, loot and state live in the World. */
export class Level {
  id: string;
  style: string;
  seed: number;
  w: number;
  h: number;
  indoor = false;
  solid: Uint8Array;
  water: Uint8Array;
  sight: Uint8Array;
  explored: Uint8Array;
  splat: Uint8Array;
  height: Float32Array;
  nav: Nav;
  props: PropInst[] = [];
  lights: LightInst[] = [];
  exits: ExitInst[] = [];
  spawns: SpawnInst[] = [];
  objs: ObjInst[] = [];
  entry = { x: 0, y: 0, a: 0 };
  backEntry: { x: number; y: number; a: number } | null = null;
  waypoint: { x: number; y: number } | null = null;
  arena: { x: number; y: number; r: number } | null = null;
  rooms: { x: number; y: number; w: number; h: number; kind: string }[] = [];
  scenes: Scene[] = [];
  /** Ground the frost will not lie on. Everything outside the circle is white. */
  warm: { x: number; y: number; r: number } | null = null;
  /** Spots the story knows by name, for the pictures and the tests. */
  marks: Record<string, { x: number; y: number }> = {};
  constructor(id: string, style: string, seed: number, w: number, h: number) {
    this.id = id;
    this.style = style;
    this.seed = seed;
    this.w = w;
    this.h = h;
    const n = w * h;
    this.solid = new Uint8Array(n);
    this.water = new Uint8Array(n);
    this.sight = new Uint8Array(n);
    this.explored = new Uint8Array(n);
    this.splat = new Uint8Array(n * 16);
    this.height = new Float32Array((w + 1) * (h + 1));
    this.nav = new Nav(w, h);
  }
  i(x: number, y: number) {
    return x + y * this.w;
  }
  in(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  isSolid(x: number, y: number) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h || this.solid[x + y * this.w] === 1;
  }
  solidAt(x: number, y: number) {
    return this.isSolid(Math.floor(x), Math.floor(y));
  }
  open(x: number, y: number) {
    return this.in(x, y) && !this.solid[x + y * this.w] && !this.water[x + y * this.w];
  }
  heightAt(x: number, y: number) {
    const w1 = this.w + 1;
    const fx = clamp(x, 0, this.w - 0.001),
      fy = clamp(y, 0, this.h - 0.001),
      a = Math.floor(fx),
      b = Math.floor(fy),
      u = fx - a,
      v = fy - b,
      H = this.height;
    const p = H[a + b * w1],
      q = H[a + 1 + b * w1],
      r = H[a + (b + 1) * w1],
      s = H[a + 1 + (b + 1) * w1];
    return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v;
  }
  /** Paint a splat layer (0..3) with a soft disc. */
  paint(layer: number, x: number, y: number, r: number, k = 1, soft = 0.5) {
    const W = this.w * 2,
      H = this.h * 2;
    for (let b = Math.max(0, Math.floor((y - r) * 2)); b <= Math.min(H - 1, Math.ceil((y + r) * 2)); b++)
      for (let a = Math.max(0, Math.floor((x - r) * 2)); a <= Math.min(W - 1, Math.ceil((x + r) * 2)); a++) {
        const d = Math.hypot(a / 2 + 0.25 - x, b / 2 + 0.25 - y) / r;
        if (d >= 1) continue;
        const v = k * 255 * Math.min(1, (1 - d) / Math.max(0.01, soft));
        const i = (a + b * W) * 4 + layer;
        if (v > this.splat[i]) this.splat[i] = v;
      }
  }
  finish() {
    const { w, h, solid, water, sight, nav } = this;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = x + y * w;
        if (solid[i] || water[i]) nav.setRect(x, y, x + 1, y + 1, 1);
        if (solid[i]) sight[i] = 1;
      }
    nav.buildClearance();
    return this;
  }
  /** Reveal explored cells around a point. Returns true if anything new was seen. */
  explore(px: number, py: number, r: number, los: (x: number, y: number) => boolean): boolean {
    let c = false;
    for (let y = Math.max(0, Math.floor(py - r)); y <= Math.min(this.h - 1, py + r); y++)
      for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(this.w - 1, px + r); x++) {
        const i = x + y * this.w;
        if (this.explored[i]) continue;
        if (Math.hypot(x + 0.5 - px, y + 0.5 - py) > r) continue;
        if (los(x + 0.5, y + 0.5)) {
          this.explored[i] = 1;
          c = true;
        }
      }
    return c;
  }
}
