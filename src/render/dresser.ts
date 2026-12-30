import * as THREE from 'three';
import type { Level } from '../sim/level';
import type { Obj } from '../sim/types';
import type { Assets } from './assets';
import { Terrain } from './terrain';
import type { GroundInk } from './ink';
import { staticMaterial } from './materials';
import { CASTER } from './engine';
import { doorstone, exitDoor, STONE } from '../sim/exits';

/** A flame that belongs to a model: world position, height, and whether it is a candle or a real fire. */
/** Metres of a gate that always stand. */
const GATE_FOOT = 0.7;
export interface Flame {
  x: number;
  y: number;
  z: number;
  s: number;
  fire: boolean;
  seed: number;
  c: number;
  /** the hero's own: thinned over marked ground (alarm.ts) */ own?: boolean;
  /** Hangs on something that gives way to whoever is behind it, and does so too. */ gives?: boolean;
}
interface Pool {
  mesh: THREE.InstancedMesh;
  all: Float32Array;
  x: Float32Array;
  y: Float32Array;
  reach: number;
  tall: number;
  n: number;
}

const hash = (x: number, y: number, s = 0) => {
  const q = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return q - Math.floor(q);
};
/** What does not lie about, or grow, on a round stone. */
const LITTER = /^(grass|fern|reeds|tuft|umbel|rock3|bones|skulls|mush|rail|planks|spade)/;
const BLADES = /^(grass|fern|reeds|tuft|umbel)/,
  TREE = /^(tree|weald|yew|fentree)/,
  TALL =
    /^(tree|weald|yew|fentree|house|forge|chapel|stall|hut|crane|gallows|mausoleum|belltower|tent|waygate|lamppost|timber|pillar|stairs|descent|wallruin|standing|angel|shelf|well|boat|greatlamp|palisade|mound|rock)/;
const CARPET: Record<string, { m: string[]; n: number; d: number; gap: number; moss: number }> = {
  town: { m: ['tuft1', 'tuft2', 'tuft2'], n: 4, d: 0.8, gap: -0.8, moss: 0.5 },
  moor: {
    m: ['tuft1', 'tuft1', 'tuft2', 'tuft1', 'grass1', 'tuft2', 'tuft1', 'umbel1'],
    n: 4,
    d: 0.85,
    gap: -0.8,
    moss: 0.35,
  },
  church: { m: ['tuft2', 'tuft1', 'tuft2', 'grass2', 'tuft2', 'tuft1'], n: 4, d: 0.8, gap: -0.8, moss: 0.35 },
  forest: { m: ['tuft2', 'fern1', 'tuft1', 'tuft2', 'fern1'], n: 1, d: 0.3, gap: 0, moss: 0 },
  fen: { m: ['tuft2', 'grass2', 'tuft1', 'grass2'], n: 3, d: 0.5, gap: -0.3, moss: 0.2 },
};
/** How thickly grass grows: less of it on slow machines. */
export const LUSH = { k: 1 };
/** The things a torch-lit world is made of, sharing a handful of materials. */
export class Kit {
  plain = staticMaterial();
  fade = staticMaterial({ fade: true });
  /** Gates: the foot of one always stands, so that nobody has to guess where it is. */ gate = staticMaterial({
    fade: true,
    foot: GATE_FOOT,
  });
  /** A round stone before a way that is shut: no light in the carving. */ cold = staticMaterial({ glow: 0 });
  leafy = staticMaterial({ sway: 0.012, doubleSide: true });
  tree = staticMaterial({ fade: true, sway: 0.004, doubleSide: true });
  blade = staticMaterial({ sway: 0.05, doubleSide: true });
  hot = staticMaterial({ fade: true, glow: 1.35 });
  hover = staticMaterial({ hover: true });
  for(model: string): THREE.ShaderMaterial {
    return BLADES.test(model)
      ? this.blade
      : TREE.test(model)
        ? this.tree
        : /^(bush|log)/.test(model)
          ? this.leafy
          : TALL.test(model)
            ? this.fade
            : this.plain;
  }
}

/** Everything that stands still in a level. Props and walls are instanced per model; only what the camera can see is uploaded. */
export class LevelView {
  group = new THREE.Group();
  terrain: Terrain;
  occ: THREE.DataTexture;
  flames: Flame[] = [];
  smokes: { x: number; y: number; z: number; t: number }[] = [];
  private pools = new Map<string, Pool>();
  private src: { m: string; x: number; y: number; a: number; s: number; h: number; sy?: number }[] = [];
  private allFlames: Flame[] = [];
  private lastU = 1e9;
  private lastV = 1e9;
  objs = new Map<
    number,
    { mesh: THREE.Mesh; o: Obj; model: string; flames: Flame[]; bob: number; under?: THREE.Mesh }
  >();
  exits: {
    mesh: THREE.Mesh;
    i: number;
    model: string;
    flames: Flame[];
    stone: { mesh: THREE.Mesh; x: number; y: number };
  }[] = [];
  private box: { u: number; v0: number; v1: number } = { u: 14, v0: -12, v1: 10 };
  constructor(
    readonly lv: Level,
    private a: Assets,
    private kit: Kit,
    ink: GroundInk,
  ) {
    this.terrain = new Terrain(lv, a, ink);
    this.group.add(this.terrain.group);
    const d = new Uint8Array(lv.sight.length);
    for (let i = 0; i < d.length; i++) d[i] = lv.sight[i] ? 255 : 0;
    this.occ = new THREE.DataTexture(d, lv.w, lv.h, THREE.RedFormat);
    this.occ.minFilter = this.occ.magFilter = THREE.LinearFilter;
    this.occ.unpackAlignment = 1;
    this.occ.needsUpdate = true;
    const veg = !lv.indoor;
    for (const p of lv.props) {
      if (!a.has(p.m)) continue;
      const sink = veg && !BLADES.test(p.m) ? 0.03 : 0;
      this.put(p.m, p.x, p.y, p.a, p.s, lv.heightAt(p.x, p.y) + (p.h ?? 0) - sink);
    }
    if (veg) this.carpet();
    if (lv.indoor) {
      if (lv.style === 'cave' || lv.style === 'mine') this.rockWalls();
      else this.builtWalls();
      this.casters();
    }
    this.makeExits();
    this.compile();
  }
  /** Real blades wherever the bare grass shows, on top of the picture of grass. Only for the eye: nothing in the game knows they are there. */
  private carpet() {
    const L = this.lv,
      K = CARPET[L.style];
    if (!K) return;
    const W = L.w * 2;
    for (let y = 1; y < L.h - 1; y++)
      for (let x = 1; x < L.w - 1; x++)
        for (let k = 0; k < K.n; k++) {
          const r = hash(x, y, 11 + k * 5),
            px = x + hash(x, y, 12 + k * 5),
            py = y + hash(x, y, 13 + k * 5);
          if (r > K.d * LUSH.k) continue;
          const i = x + y * L.w;
          if (L.water[i]) continue;
          const j = (Math.floor(px * 2) + Math.floor(py * 2) * W) * 4,
            bare = L.splat[j + 1] + L.splat[j + 2] * K.moss + L.splat[j + 3];
          if (bare > 90) continue;
          const clump = Math.sin(px * 0.9 + Math.sin(py * 0.7) * 2) * Math.sin(py * 0.8 + 1.7 * Math.sin(px * 0.5));
          if (clump < K.gap) continue;
          const q = hash(x, y, 14 + k * 5);
          this.put(K.m[Math.floor(q * K.m.length)], px, py, r * 97, 1 + 0.9 * hash(y, x, k), L.heightAt(px, py) - 0.01);
        }
  }
  private put(m: string, x: number, y: number, a: number, s: number, h: number, sy?: number) {
    this.src.push({ m, x, y, a, s, h, sy });
    const meta = this.a.data(m).meta;
    this.addFlames(this.allFlames, meta, x, y, a, s, h);
    if (meta.smoke) {
      const [q, w] = this.turn(meta.smoke[0] * s, meta.smoke[2] * s, a);
      this.smokes.push({ x: x + q, y: h + meta.smoke[1] * s, z: y + w, t: hash(x, y) });
    }
  }
  private turn(x: number, z: number, a: number): [number, number] {
    const c = Math.cos(a),
      s = Math.sin(a);
    return [x * c + z * s, -x * s + z * c];
  }
  private addFlames(to: Flame[], meta: any, x: number, y: number, a: number, s: number, h: number) {
    for (const [px, py, pz, r] of (meta.fire ?? []) as number[][]) {
      const [q, w] = this.turn(px * s, pz * s, a);
      to.push({ x: x + q, y: h + py * s, z: y + w, s: r * s, fire: r > 0.3, seed: hash(x + px, y + pz, 3), c: 0 });
    }
    for (const [, px, py, pz, r] of (meta.flames ?? []) as [string, number, number, number, number][]) {
      const [q, w] = this.turn(px * s, pz * s, a);
      to.push({ x: x + q, y: h + py * s, z: y + w, s: r * s, fire: false, seed: hash(x + px, y + pz, 4), c: 0 });
    }
  }

  // ---------------------------------------------------------------- walls
  /** A solid cell must stay low when open floor lies behind it from the camera's point of view. */
  private isLow(x: number, y: number) {
    const S = (a: number, b: number) => this.lv.isSolid(x + a, y + b);
    return !S(-1, 0) || !S(0, -1) || !S(-1, -1) || !S(-2, -1) || !S(-1, -2) || !S(-2, -2);
  }
  private builtWalls() {
    const L = this.lv,
      st = `wall_${L.style === 'crypt' || L.style === 'abbey' || L.style === 'barrow' ? L.style : 'crypt'}_`;
    const S = (x: number, y: number) => L.isSolid(x, y);
    const H = (x: number, y: number) => L.heightAt(x, y);
    // side: outward normal (nx,ny); cells run along the other axis
    const sides: [number, number, number][] = [
      [0, 1, 0],
      [1, 0, Math.PI / 2],
      [0, -1, Math.PI],
      [-1, 0, -Math.PI / 2],
    ];
    for (const [nx, ny, yaw] of sides) {
      const alongX = ny !== 0;
      const outer = alongX ? L.h : L.w,
        inner = alongX ? L.w : L.h;
      const lit = nx + ny > 0;
      for (let o = 0; o < outer; o++) {
        let i = 0;
        const cell = (k: number): [number, number] => (alongX ? [k, o] : [o, k]);
        const kind = (k: number) => {
          if (k >= inner) return 0;
          const [x, y] = cell(k);
          if (!S(x, y) || S(x + nx, y + ny) || !L.in(x + nx, y + ny)) return 0;
          return this.isLow(x, y) ? 1 : lit ? 2 : 1;
        };
        while (i < inner) {
          const k = kind(i);
          if (!k) {
            i++;
            continue;
          }
          let j = i;
          while (kind(j) === k) j++;
          const n = j - i;
          const edge = (alongX ? (ny > 0 ? o + 1 : o) : nx > 0 ? o + 1 : o) as number;
          const at = (t: number): [number, number] => (alongX ? [t, edge] : [edge, t]);
          const door =
            k === 2 && ny > 0 ? L.exits.find(e => Math.abs(e.y - 1.2 - edge) < 0.6 && e.x > i && e.x < j) : undefined;
          let p = i;
          const put = (w: number, kindName: string) => {
            const [x, y] = at(p + w / 2);
            this.put(st + kindName, x, y, yaw, 1, H(x + nx * 0.2, y + ny * 0.2));
            p += w;
          };
          if (door) {
            for (const [from, to] of [
              [i, door.x - 1.4],
              [door.x + 1.4, j],
            ]) {
              const len = to - from,
                m = Math.max(1, Math.round(len));
              const f = len / m;
              for (let t = 0; t < m;) {
                const w = m - t >= 2 ? 2 : 1;
                const c = from + (t + w / 2) * f;
                const [x, y] = at(c);
                this.put(st + (w === 2 ? (hash(t, o) < 0.5 ? 'a' : 'b') : 's'), x, y, yaw, 1, H(x, y + 0.2));
                t += w;
              }
            }
          } else if (k === 2) {
            let q = 0;
            const odd = n & 1;
            const mid = Math.floor(n / 4);
            while (p + 2 <= j) {
              const h = hash(p, o, yaw);
              put(2, n >= 6 && q === mid ? 'c' : h < 0.42 ? 'b' : h > 0.93 ? 'c' : 'a');
              q++;
            }
            if (odd) put(1, 's');
          } else {
            while (p + 2 <= j) put(2, 'low');
            if (p < j) put(1, 'lows');
          }
          // corner pieces: wherever the run stops without running into another wall
          for (const [e, d] of [
            [i, -1],
            [j, 1],
          ] as const) {
            const k0 = d < 0 ? i - 1 : j;
            const [cx, cy] = cell(k0);
            const convex = !S(cx, cy);
            const step = !convex && k === 2 && kind(k0) !== 2;
            if (!convex && !step) continue;
            const [x, y] = at(e);
            if (this.once(`p${x},${y}`)) this.put(st + (k === 2 ? 'post' : 'postl'), x, y, yaw, 1, H(x, y));
          }
          i = j;
        }
      }
    }
    // inner corners of low walls leave a one-cell notch in the coping
    for (let y = 1; y < L.h - 1; y++)
      for (let x = 1; x < L.w - 1; x++) {
        if (!S(x, y)) continue;
        if (!S(x + 1, y) || !S(x - 1, y) || !S(x, y + 1) || !S(x, y - 1)) continue;
        const diag = !S(x - 1, y - 1) || !S(x + 1, y - 1) || !S(x - 1, y + 1);
        if (diag && this.isLow(x, y)) this.put(st + 'lows', x + 0.5, y, Math.PI, 1, H(x + 0.5, y));
      }
  }
  private seen = new Set<string>();
  private once(k: string) {
    if (this.seen.has(k)) return false;
    this.seen.add(k);
    return true;
  }
  private rockWalls() {
    const L = this.lv,
      st = `wall_${L.style}_`;
    const grid = new Map<number, { x: number; y: number }[]>();
    const near = (x: number, y: number, d: number, k: number) => {
      const gx = x >> 1,
        gy = y >> 1;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++)
          for (const p of grid.get((gx + a) * 4096 + gy + b + k * 1e8) ?? [])
            if (Math.hypot(p.x - x, p.y - y) < d) return true;
      return false;
    };
    for (let y = 1; y < L.h - 1; y++)
      for (let x = 1; x < L.w - 1; x++) {
        if (!L.isSolid(x, y)) continue;
        let nx = 0,
          ny = 0;
        for (let b = -1; b <= 1; b++)
          for (let a = -1; a <= 1; a++)
            if (!L.isSolid(x + a, y + b)) {
              const w = a && b ? 0.6 : 1;
              nx += a * w;
              ny += b * w;
            }
        if (!nx && !ny) {
          if (
            ![
              [1, 0],
              [0, 1],
              [-1, 0],
              [0, -1],
            ].some(([a, b]) => !L.isSolid(x + a, y + b))
          )
            continue;
          nx = ny = 1;
        }
        const low = this.isLow(x, y);
        const l = Math.hypot(nx, ny);
        nx /= l;
        ny /= l;
        if (!low && nx + ny < 0.2) continue;
        const h = hash(x, y),
          k = low ? 1 : 0;
        const px = x + 0.5 + (h - 0.5) * 0.3,
          py = y + 0.5 + (hash(x, y, 1) - 0.5) * 0.3;
        if (near(px, py, low ? 1.2 : 1.35, k)) continue;
        const key = ((px >> 1) * 4096 + (py >> 1) + k * 1e8) | 0 || 1;
        const kk = (px >> 1) * 4096 + (py >> 1) + k * 1e8;
        void key;
        (grid.get(kk) ?? grid.set(kk, []).get(kk)!).push({ x: px, y: py });
        const yaw = Math.atan2(nx, ny) + (hash(x, y, 2) - 0.5) * 0.55;
        const s = 0.9 + hash(x, y, 5) * 0.35;
        const m = low ? (h < 0.5 ? 'low' : 'low1') : 'abc'[Math.floor(h * 2.999)];
        const push = low ? 0.32 : 0.42;
        this.put(
          st + m,
          px + nx * push,
          py + ny * push,
          yaw,
          s,
          L.heightAt(px, py) - 0.05,
          low ? 0.7 + hash(x, y, 6) * 0.5 : 0.85 + hash(x, y, 6) * 0.35,
        );
      }
  }
  /** Invisible full-height blocks behind the walls so lantern light never spills into the next room. */
  private casters() {
    const L = this.lv;
    const pts: [number, number][] = [];
    for (let y = 0; y < L.h; y++)
      for (let x = 0; x < L.w; x++) {
        if (!L.isSolid(x, y)) continue;
        let near = false,
          far = false;
        for (let b = -2; b <= 2; b++)
          for (let a = -2; a <= 2; a++)
            if (!L.isSolid(x + a, y + b)) {
              if (Math.max(Math.abs(a), Math.abs(b)) < 2) near = true;
              else far = true;
            }
        if (far && !near) pts.push([x, y]);
      }
    if (!pts.length) return;
    const g = new THREE.BoxGeometry(1.02, 3.4, 1.02);
    g.translate(0.5, 1.7, 0.5);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), pts.length);
    const M = new THREE.Matrix4();
    pts.forEach(([x, y], i) => m.setMatrixAt(i, M.makeTranslation(x, 0, y)));
    m.layers.set(CASTER);
    m.frustumCulled = false;
    this.group.add(m);
  }
  private makeExits() {
    const L = this.lv;
    L.exits.forEach((e, i) => {
      const { model, back, hidden } = exitDoor(L, e);
      if (!this.a.has(model)) return;
      const x = e.x - Math.sin(e.a) * back,
        y = e.y - Math.cos(e.a) * back;
      const mesh = new THREE.Mesh(this.a.geo(model), this.kit.gate);
      mesh.position.set(x, L.heightAt(e.x, e.y), y);
      mesh.rotation.y = e.a;
      mesh.layers.enable(CASTER);
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      mesh.visible = !hidden;
      this.group.add(mesh);
      const flames: Flame[] = [];
      this.addFlames(flames, this.a.data(model).meta, x, y, e.a, 1, mesh.position.y);
      for (const f of flames) f.gives = f.y - mesh.position.y > GATE_FOOT;
      const at = doorstone(L, e),
        stone = this.lay(at.x, at.y);
      stone.visible = !hidden;
      this.exits.push({ mesh, i, model, flames, stone: { mesh: stone, ...at } });
      // below ground, a doorway needs a rock face around it
      if (!back && !hidden && (L.style === 'cave' || L.style === 'mine'))
        for (const [px, pz, s, t] of [
          [-2.35, -0.9, 0.95, 0.2],
          [2.35, -0.9, 0.95, -0.2],
          [-1.5, -2.2, 1.1, 0],
          [1.4, -2.3, 1.15, 0],
        ]) {
          const [q, w] = this.turn(px, pz, e.a);
          this.put(
            `wall_${L.style}_${'abc'[(i + Math.round(px)) & 1]}`,
            e.x + q,
            e.y + w,
            e.a + t,
            s,
            L.heightAt(e.x, e.y) - 0.05,
          );
        }
    });
  }

  /** A round stone let into the ground, lying as the ground lies, with its picture the right way up for whoever looks. */
  private lay(x: number, y: number): THREE.Mesh {
    const L = this.lv,
      r = STONE * 0.8,
      h = (a: number, b: number) => L.heightAt(x + a, y + b),
      hx = h(r, 0) - h(-r, 0),
      hy = h(0, r) - h(0, -r);
    const mesh = new THREE.Mesh(this.a.geo('waystone'), this.kit.plain);
    mesh.position.set(x, (h(0, 0) * 2 + h(r, 0) + h(-r, 0) + h(0, r) + h(0, -r)) / 6, y);
    mesh.quaternion
      .setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-hx / (2 * r), 1, -hy / (2 * r)).normalize())
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4));
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return mesh;
  }

  // ---------------------------------------------------------------- instancing
  private compile() {
    const by = new Map<string, typeof this.src>();
    for (const p of this.src) {
      const l = by.get(p.m);
      if (l) l.push(p);
      else by.set(p.m, [p]);
    }
    const M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      P = new THREE.Vector3(),
      S = new THREE.Vector3();
    for (const [m, list] of by) {
      const g = this.a.geo(m);
      const n = list.length;
      const all = new Float32Array(n * 16),
        x = new Float32Array(n),
        y = new Float32Array(n);
      let sc = 0;
      list.forEach((p, i) => {
        M.compose(P.set(p.x, p.h, p.y), q.setFromAxisAngle(up, p.a), S.set(p.s, p.s * (p.sy ?? 1), p.s));
        M.toArray(all, i * 16);
        x[i] = p.x;
        y[i] = p.y;
        sc = Math.max(sc, p.s * Math.max(1, p.sy ?? 1));
      });
      const bb = g.boundingBox!;
      const mesh = new THREE.InstancedMesh(g, this.kit.for(m), Math.min(n, BLADES.test(m) ? 2600 : 700));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.matrixAutoUpdate = false;
      if (!BLADES.test(m)) mesh.layers.enable(CASTER);
      this.group.add(mesh);
      this.pools.set(m, {
        mesh,
        all,
        x,
        y,
        n,
        reach: Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z) * sc,
        tall: bb.max.y * sc,
      });
    }
    this.src = [];
  }
  /** Ground rectangle seen by the camera, in screen-aligned axes (u right, v down). */
  private cu = 0;
  private cv = 0;
  setView(cam: THREE.PerspectiveCamera, focus: THREE.Vector3) {
    let u = 0,
      v0 = 0,
      v1 = 0;
    const p = new THREE.Vector3();
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      p.set(a, b, 0.5).unproject(cam).sub(cam.position);
      if (p.y > -1e-3) p.y = -1e-3;
      const t = (focus.y - cam.position.y) / p.y;
      const x = cam.position.x + p.x * t - focus.x,
        z = cam.position.z + p.z * t - focus.z;
      u = Math.max(u, Math.abs(x - z) * Math.SQRT1_2);
      const v = (x + z) * Math.SQRT1_2;
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    this.box = { u, v0, v1 };
    this.lastU = 1e9;
  }
  /** For cameras that look along the ground: leave nothing out. */
  seeAll() {
    this.box = { u: 1e4, v0: -1e4, v1: 1e4 };
    this.lastU = 1e9;
  }
  /** Is a point on the ground (or something `tall` standing on it) inside the camera's view, give or take `pad`? */
  inView(x: number, y: number, pad = 0, tall = 2) {
    const B = this.box,
      u = (x - y) * Math.SQRT1_2 - this.cu,
      v = (x + y) * Math.SQRT1_2 - this.cv;
    return Math.abs(u) < B.u + pad && v > B.v0 - pad && v < B.v1 + pad + tall * 0.78;
  }
  /** Upload what is in view. Cheap enough to call every frame; does nothing until the camera has moved. */
  refresh(fx: number, fz: number, force = false) {
    const cu = (fx - fz) * Math.SQRT1_2,
      cv = (fx + fz) * Math.SQRT1_2;
    this.cu = cu;
    this.cv = cv;
    if (!force && Math.abs(cu - this.lastU) + Math.abs(cv - this.lastV) < 1.2) return;
    this.lastU = cu;
    this.lastV = cv;
    const B = this.box,
      pad = 1.6;
    const vis = (x: number, y: number, r: number, tall: number) => {
      const u = (x - y) * Math.SQRT1_2 - cu,
        v = (x + y) * Math.SQRT1_2 - cv;
      return Math.abs(u) < B.u + r + pad && v > B.v0 - r - pad - 1 && v < B.v1 + r + pad + tall * 0.78;
    };
    const bare: { x: number; y: number }[] = [];
    for (const e of this.exits) if (e.stone.mesh.visible) bare.push(e.stone);
    for (const o of this.objs.values()) if (o.under) bare.push(o.o);
    const near = bare.filter(s => vis(s.x, s.y, STONE, 0)),
      swept = (x: number, y: number) => near.some(s => (s.x - x) ** 2 + (s.y - y) ** 2 < (STONE + 0.1) ** 2);
    for (const [m, p] of this.pools) {
      const a = p.mesh.instanceMatrix.array as Float32Array;
      const cap = a.length / 16,
        sweep = near.length > 0 && LITTER.test(m);
      let c = 0;
      for (let i = 0; i < p.n && c < cap; i++)
        if (vis(p.x[i], p.y[i], p.reach, p.tall) && !(sweep && swept(p.x[i], p.y[i]))) {
          a.set(p.all.subarray(i * 16, i * 16 + 16), c * 16);
          c++;
        }
      p.mesh.count = c;
      p.mesh.visible = c > 0;
      const im = p.mesh.instanceMatrix;
      im.clearUpdateRanges();
      im.addUpdateRange(0, c * 16);
      im.needsUpdate = true;
    }
    this.flames.length = 0;
    for (const f of this.allFlames) if (vis(f.x, f.z, 0.5, f.y)) this.flames.push(f);
    for (const e of this.exits)
      if (e.mesh.visible) for (const f of e.flames) if (vis(f.x, f.z, 0.5, f.y)) this.flames.push(f);
    for (const o of this.objs.values()) {
      o.mesh.visible = vis(o.o.x, o.o.y, 1.6, 6);
      if (o.mesh.visible) for (const f of o.flames) this.flames.push(f);
    }
  }
  // ---------------------------------------------------------------- objects
  syncObjs(objs: Obj[], hover: number) {
    let dirty = false;
    const live = new Set<number>();
    for (const o of objs) {
      if (!o.model || !this.a.has(o.model)) continue;
      live.add(o.id);
      const dead = o.kind === 'urn' && o.state === 1;
      const want = dead ? '' : o.state === 1 && this.a.has(o.model + 'o') ? o.model + 'o' : o.model;
      let v = this.objs.get(o.id);
      if (!v || v.model !== want) {
        if (v) v.mesh.removeFromParent();
        const mesh = new THREE.Mesh(want ? this.a.geo(want) : undefined, this.kit.for(want || 'x'));
        mesh.position.set(o.x, this.lv.heightAt(o.x, o.y), o.y);
        mesh.rotation.y = o.a;
        mesh.scale.setScalar(o.scale || 1);
        mesh.layers.enable(CASTER);
        mesh.updateMatrix();
        mesh.matrixAutoUpdate = false;
        const flames: Flame[] = [];
        if (want && !(o.kind === 'tenebrae' && o.state === 1) && !(o.kind === 'shrine' && o.state === 1))
          this.addFlames(flames, this.a.data(want).meta, o.x, o.y, o.a, o.scale || 1, mesh.position.y);
        if (want) this.group.add(mesh);
        v?.under?.removeFromParent();
        v = { mesh, o, model: want, flames, bob: 0, under: o.kind === 'portal' ? this.lay(o.x, o.y) : undefined };
        this.objs.set(o.id, v);
        dirty = true;
      } else if (v.flames.length && o.state === 1 && (o.kind === 'tenebrae' || o.kind === 'shrine')) {
        v.flames = [];
        dirty = true;
      }
      if (want) v.mesh.material = o.id === hover ? this.kit.hover : this.kit.for(want);
    }
    for (const [id, v] of this.objs)
      if (!live.has(id)) {
        v.mesh.removeFromParent();
        v.under?.removeFromParent();
        this.objs.delete(id);
        dirty = true;
      }
    if (dirty) this.lastU = 1e9;
  }
  dispose() {
    this.terrain.dispose();
    this.occ.dispose();
    for (const p of this.pools.values()) p.mesh.dispose();
    this.pools.clear();
    this.group.removeFromParent();
  }
}
