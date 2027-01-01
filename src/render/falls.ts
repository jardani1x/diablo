import * as THREE from 'three';
import type { Level } from '../sim/level';
import type { ModelData } from './meshes';
import type { Jolt } from './jolt';

/**
 * How the dead fall: thrown the way they were hit, over whatever ground is there, until they lie still. Nothing here is known to the
 * simulation. A body that has come to rest costs nothing: what it was made of is taken away, and it keeps the pose.
 */
const STEP = 1 / 60;
/** So many may be falling at once. Whoever comes after them lies down the old way. */
const MOST = 10;
/** So many may begin in one picture, so that a whole crowd dying at once does not hold it up. */
const AT_ONCE = 4;
/** Seconds after which a body is left as it is, lying still or not. */
const ENOUGH = 3.2;
/** Metres on a side of a piece of ground, and how many pieces are kept. */
const CHUNK = 8,
  KEPT = 20,
  WALL = 3;

/** Bones that move as one with another. Capes swing by themselves. */
const WITH: Record<string, string> = {
  root: 'hips',
  clavL: 'chest',
  clavR: 'chest',
  neck: 'head',
  jaw: 'head',
  handL: 'foreL',
  handR: 'foreR',
  footL: 'shinL',
  footR: 'shinR',
  tail1: 'hips',
  tail2: 'hips',
};
interface Rule {
  n: string;
  /** What it hangs on. */
  on?: string;
  /** Which bone it points at. */
  to?: string;
  /** Ball: how far it may lean (degrees), turn about itself, and which way its middle leans forward of the way it was made. */
  ball?: [number, number, number?];
  hinge?: 1 | -1;
  box?: boolean;
  /** Share of the weight, and how stiff. */
  kg: number;
  stiff: number;
}
const MAN: Rule[] = [
  { n: 'hips', to: 'spine', box: true, kg: 14, stiff: 0 },
  { n: 'spine', on: 'hips', to: 'chest', box: true, ball: [14, 14, 2], kg: 12, stiff: 3.5 },
  { n: 'chest', on: 'spine', to: 'neck', box: true, ball: [14, 14, 2], kg: 18, stiff: 3.5 },
  { n: 'head', on: 'chest', ball: [42, 45], kg: 6, stiff: 0.8 },
  { n: 'armL', on: 'chest', to: 'foreL', ball: [88, 50, 25], kg: 3, stiff: 0.4 },
  { n: 'foreL', on: 'armL', to: 'handL', hinge: -1, kg: 2.4, stiff: 0.2 },
  { n: 'armR', on: 'chest', to: 'foreR', ball: [88, 50, 25], kg: 3, stiff: 0.4 },
  { n: 'foreR', on: 'armR', to: 'handR', hinge: -1, kg: 2.4, stiff: 0.2 },
  { n: 'thighL', on: 'hips', to: 'shinL', ball: [42, 20, 16], kg: 9, stiff: 1 },
  { n: 'shinL', on: 'thighL', to: 'footL', hinge: 1, kg: 5, stiff: 0.5 },
  { n: 'thighR', on: 'hips', to: 'shinR', ball: [42, 20, 16], kg: 9, stiff: 1 },
  { n: 'shinR', on: 'thighR', to: 'footR', hinge: 1, kg: 5, stiff: 0.5 },
];
const BEAST: Rule[] = [
  { n: 'hips', to: 'spine', box: true, kg: 16, stiff: 0 },
  { n: 'spine', on: 'hips', to: 'chest', box: true, ball: [22, 14], kg: 12, stiff: 3.5 },
  { n: 'chest', on: 'spine', to: 'neck', box: true, ball: [20, 14], kg: 18, stiff: 3.5 },
  { n: 'head', on: 'chest', ball: [44, 35], kg: 7, stiff: 1 },
  ...(['L', 'R'] as const).flatMap((s): Rule[] => [
    { n: 'arm' + s, on: 'chest', to: 'fore' + s, ball: [48, 14], kg: 4, stiff: 0.5 },
    { n: 'fore' + s, on: 'arm' + s, to: 'hand' + s, hinge: 1, kg: 2.5, stiff: 0.2 },
    { n: 'thigh' + s, on: 'hips', to: 'shin' + s, ball: [48, 14], kg: 5, stiff: 0.5 },
    { n: 'shin' + s, on: 'thigh' + s, to: 'foot' + s, hinge: 1, kg: 2.5, stiff: 0.2 },
  ]),
];

const V = () => new THREE.Vector3(),
  Q = () => new THREE.Quaternion(),
  DEG = Math.PI / 180,
  UP = new THREE.Vector3(0, 1, 0),
  clamp = THREE.MathUtils.clamp;

interface Part {
  r: Rule;
  bone: string;
  on: number;
  /** In the bone's own space: its middle, and how a body standing along y is turned to lie along it. */
  mid: THREE.Vector3;
  turn: THREE.Quaternion;
  /** Half the three sides of a box; or radius and half the length. */
  size: [number, number, number];
  /** Which way the bone runs, and sideways across the figure, in its own space. */
  along: THREE.Vector3;
  side: THREE.Vector3;
  /** How it was turned to what it hangs on when it was made, and whether to lean forward is to turn one way or the other. */
  rest: THREE.Quaternion;
  fore: 1 | -1;
}
const plans = new WeakMap<ModelData, Part[] | null>();

/** What a figure is made of, read off its own shape: armour and bulk count. */
function planOf(m: ModelData): Part[] | null {
  const old = plans.get(m);
  if (old !== undefined) return old;
  const rules = m.meta.rig === 'humanoid' ? MAN : m.meta.rig === 'quad' ? BEAST : null,
    at = new Map(m.bones.map((b, i) => [b.name, i]));
  if (!rules || !m.skinI || rules.some(r => !at.has(r.n) || (r.to && !at.has(r.to)))) {
    plans.set(m, null);
    return null;
  }
  const pos = m.bones.map(b => new THREE.Vector3(...(b.pos as [number, number, number]))),
    rot = m.bones.map(({ rot: r }) =>
      Q().setFromRotationMatrix(
        new THREE.Matrix4().set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1),
      ),
    );
  /** Which part each bone belongs to. */
  const of = m.bones.map(b => {
    let n = b.name,
      i = at.get(n)!;
    for (let k = 0; k < 9; k++) {
      if (/^cape/.test(n)) return -1;
      const p = rules.findIndex(r => r.n === (WITH[n] ?? n));
      if (p >= 0) return p;
      i = m.bones[i].parent;
      if (i < 0) return 0;
      n = m.bones[i].name;
    }
    return 0;
  });
  const pts: THREE.Vector3[][] = rules.map(() => []);
  // a few hundred points say as much about a limb as all of them
  for (let i = 0, every = Math.max(1, Math.floor(m.vcount / 2400)); i < m.vcount; i += every) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (m.skinW![i * 4 + k] > m.skinW![i * 4 + best]) best = k;
    const p = of[m.skinI[i * 4 + best]];
    if (p >= 0) pts[p].push(new THREE.Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]));
  }
  const parts = rules.map((r, k): Part => {
    const b = at.get(r.n)!,
      back = rot[b].clone().invert(),
      here = pts[k].map(p => p.sub(pos[b]).applyQuaternion(back));
    // along the bone; a head goes the way most of it lies
    const along = V();
    if (r.to) along.copy(pos[at.get(r.to)!]).sub(pos[b]).applyQuaternion(back);
    else for (const p of here) along.add(p);
    if (along.lengthSq() < 1e-8) along.set(0, 1, 0);
    along.normalize();
    const side = V().set(1, 0, 0).applyQuaternion(back);
    side.addScaledVector(along, -side.dot(along));
    if (side.lengthSq() < 1e-4) side.set(0, 0, 1).addScaledVector(along, -along.z);
    side.normalize();
    const out = V().crossVectors(side, along);
    const spread = (d: THREE.Vector3, lo: number, hi: number): [number, number] => {
      const l = here.map(p => p.dot(d)).sort((a, b) => a - b);
      return l.length ? [l[Math.floor(l.length * lo)], l[Math.min(l.length - 1, Math.floor(l.length * hi))]] : [0, 0.1];
    };
    // antlers and hoods stand a long way out from a head
    const e = r.to ? 0.06 : 0.2,
      [y0, y1] = spread(along, e, 1 - e),
      [x0, x1] = spread(side, 0.12, 0.88),
      [z0, z1] = spread(out, 0.12, 0.88);
    const mid = V()
      .addScaledVector(along, (y0 + y1) / 2)
      .addScaledVector(side, (x0 + x1) / 2)
      .addScaledVector(out, (z0 + z1) / 2);
    const turn = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, along, out));
    const half = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2].map(x => Math.max(0.025, x));
    const rad = clamp((half[0] + half[2]) / 2, 0.03, Math.max(0.05, half[1] * 0.8));
    const on = r.on ? rules.findIndex(q => q.n === r.on) : -1,
      pb = r.on ? at.get(r.on)! : b,
      pback = rot[pb].clone().invert();
    return {
      r,
      bone: r.n,
      on,
      mid,
      turn,
      size: r.box ? [half[0], half[1], half[2]] : [rad, Math.max(0.01, half[1] - rad), 0],
      along,
      side,
      rest: pback.multiply(rot[b]),
      fore: along.clone().applyQuaternion(rot[b]).y >= 0 ? 1 : -1,
    };
  });
  plans.set(m, parts);
  return parts;
}

interface Chunk {
  id: number;
  used: number;
}
/** Some bodies that fall together. */
export class Loose {
  /** They have come to rest, and are bodies no more. */
  done = false;
  /** Seconds since it began. */
  t = 0;
  /** Where each of them is: place and turn, seven numbers each. */
  readonly now: Float32Array;
  constructor(readonly ids: number[]) {
    this.now = new Float32Array(ids.length * 7);
  }
}
/** One that falls. */
export class Fall extends Loose {
  constructor(
    private parts: Part[],
    ids: number[],
    private big: number,
  ) {
    super(ids);
  }
  /** Puts the bones where the bodies are. */
  pose(bones: Record<string, THREE.Object3D>) {
    if (!this.t) return;
    const turned = new Map<THREE.Object3D, THREE.Quaternion>();
    /** How a bone is turned in the world, with everything above it where it is now. */
    const turnOf = (o: THREE.Object3D): THREE.Quaternion => {
      const k = turned.get(o);
      if (k) return k;
      const q = o.parent ? turnOf(o.parent).clone().multiply(o.quaternion) : o.quaternion.clone();
      turned.set(o, q);
      return q;
    };
    this.parts.forEach((k, i) => {
      const n = this.now,
        a = i * 7,
        b = bones[k.bone],
        q = Q()
          .set(n[a + 3], n[a + 4], n[a + 5], n[a + 6])
          .multiply(T.copy(k.turn).invert());
      if (k.on < 0) {
        b.position
          .copy(k.mid)
          .multiplyScalar(-this.big)
          .applyQuaternion(q)
          .add(W.set(n[a], n[a + 1], n[a + 2]));
        b.parent!.worldToLocal(b.position);
      }
      b.quaternion.copy(turnOf(b.parent!)).invert().multiply(q);
      turned.set(b, q);
    });
  }
}
const T = Q(),
  W = V();
/** How the bone is turned, from how its body is. */
const outOf = (body: THREE.Quaternion, k: Part) => T.copy(k.turn).invert().premultiply(body);

interface Piece {
  corners: number[];
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  v: THREE.Vector3;
  kg: number;
}
export class Falls {
  private lv: Level | null = null;
  private chunks = new Map<number, Chunk>();
  private live: Loose[] = [];
  private left = 0;
  private clock = 0;
  constructor(private j: Jolt) {}

  /** Somewhere else: nothing of the last place is kept. */
  enter(lv: Level) {
    if (lv === this.lv) return;
    for (const f of this.live) this.free(f);
    this.live = [];
    for (const c of this.chunks.values()) this.j.drop(c.id);
    this.chunks.clear();
    this.lv = lv;
  }
  private begun = 0;
  /** Enough have begun for now: the others wait for the next picture, as they are. */
  get busy() {
    return this.begun >= AT_ONCE && !this.full;
  }
  private get full() {
    return this.live.length >= MOST;
  }
  /** It has failed once and is not asked again: everybody lies down the old way from now on. */
  private broken = false;
  private safe<X>(what: () => X | null): X | null {
    if (this.broken) return null;
    try {
      return what();
    } catch (e) {
      console.warn('the dead lie down the old way from now on:', e);
      this.broken = true;
      for (const f of this.live) f.done = true;
      this.live = [];
      return null;
    }
  }
  /** Makes sure of the ground about a spot. False if it cannot be had. */
  private floor(x: number, y: number, r: number): boolean {
    for (let b = Math.floor((y - r) / CHUNK); b <= Math.floor((y + r) / CHUNK); b++)
      for (let a = Math.floor((x - r) / CHUNK); a <= Math.floor((x + r) / CHUNK); a++) {
        const k = a + b * 512,
          old = this.chunks.get(k);
        if (old) {
          old.used = this.clock;
          continue;
        }
        const id = this.lay(a * CHUNK, b * CHUNK);
        if (id < 0) return false;
        this.chunks.set(k, { id, used: this.clock });
      }
    if (this.chunks.size <= KEPT) return true;
    // the oldest, if nothing can be falling on them any more
    for (const [k, c] of [...this.chunks].sort((a, b) => a[1].used - b[1].used).slice(0, this.chunks.size - KEPT))
      if (c.used < this.clock - ENOUGH - 1) {
        this.j.drop(c.id);
        this.chunks.delete(k);
      }
    return true;
  }
  /** One piece of ground, with the same triangles as it is drawn with (terrain.ts), and the walls on it. */
  private lay(x0: number, y0: number): number {
    const lv = this.lv!,
      io = this.j.io,
      most = Math.floor(this.j.words / 9);
    let n = 0;
    const tri = (...p: number[]) => {
      if (n < most) io.set(p, n++ * 9);
    };
    const at = (x: number, y: number) => [x, lv.height[clamp(x, 0, lv.w) + clamp(y, 0, lv.h) * (lv.w + 1)], y];
    for (let y = y0; y < y0 + CHUNK; y++)
      for (let x = x0; x < x0 + CHUNK; x++) {
        const a = at(x, y),
          b = at(x + 1, y),
          c = at(x, y + 1),
          d = at(x + 1, y + 1);
        if ((x + y) & 1) (tri(...a, ...c, ...b), tri(...b, ...c, ...d));
        else (tri(...a, ...c, ...d), tri(...a, ...d, ...b));
      }
    // whatever nobody can walk through. It is only felt from outside, so that an arm that is already in a wall can come out of it
    const wet = (x: number, y: number) => {
        const a = Math.floor(x),
          b = Math.floor(y);
        return lv.in(a, b) && lv.water[lv.i(a, b)] === 1;
      },
      shut = (x: number, y: number) => lv.nav.blocked(x, y) && !wet(x, y);
    for (let y = y0; y < y0 + CHUNK; y += 0.5)
      for (let x = x0; x < x0 + CHUNK; x += 0.5) {
        if (!shut(x + 0.25, y + 0.25)) continue;
        for (const [nx, ny, ax, ay, bx, by] of [
          [0, -1, x + 0.5, y, x, y],
          [0, 1, x, y + 0.5, x + 0.5, y + 0.5],
          [-1, 0, x, y, x, y + 0.5],
          [1, 0, x + 0.5, y + 0.5, x + 0.5, y],
        ]) {
          if (shut(x + 0.25 + nx * 0.5, y + 0.25 + ny * 0.5)) continue;
          const g = Math.min(lv.heightAt(ax, ay), lv.heightAt(bx, by)) - 0.5;
          tri(ax, g, ay, bx, g, by, bx, g + WALL, by);
          tri(ax, g, ay, bx, g + WALL, by, ax, g + WALL, ay);
        }
      }
    return this.j.ground(n);
  }

  /**
   * Lets a figure fall out of the pose it is in. `push`: which way it is thrown, and how fast. `over`: how much harder than it took, 0 to 1.
   * Null if it cannot: then it lies down the old way.
   */
  drop(m: ModelData, bones: Record<string, THREE.Object3D>, push: THREE.Vector3, over: number): Fall | null {
    const parts = planOf(m);
    return parts && this.lv && !this.full ? this.safe(() => this.begin(parts, m, bones, push, over)) : null;
  }
  private begin(
    parts: Part[],
    m: ModelData,
    bones: Record<string, THREE.Object3D>,
    push: THREE.Vector3,
    over: number,
  ): Fall | null {
    const turns: THREE.Quaternion[] = [],
      joints: THREE.Vector3[] = [],
      mids: THREE.Vector3[] = [],
      s = V();
    for (const k of parts) {
      const p = V(),
        q = Q();
      bones[k.bone].matrixWorld.decompose(p, q, s);
      joints.push(p);
      mids.push(k.mid.clone().multiplyScalar(s.x).applyQuaternion(q).add(p));
      turns.push(q.multiply(k.turn));
    }
    const big = s.x,
      hips = joints[0],
      // it goes over the way it is thrown: what is high goes faster than what stands on the ground
      spin = V().crossVectors(UP, push);
    // never quite straight over: otherwise one in four ends up on its knees. Whom nothing threw tips over some way or other
    const thrown = push.lengthSq() > 0.01,
      way = thrown ? V().copy(push) : V().set(Math.random() - 0.5, 0, Math.random() - 0.5);
    spin.addScaledVector(way.normalize(), (Math.random() < 0.5 ? -1 : 1) * (thrown ? 2 : 3.5) * (0.5 + Math.random()));
    if (!this.floor(hips.x, hips.z, 3)) return null;
    const ids: number[] = [];
    parts.forEach((k, i) => {
      const c = mids[i],
        t = turns[i],
        v = V().crossVectors(spin, W.copy(c).sub(hips)).multiplyScalar(0.9).add(push);
      v.y += over * 2.6 - 0.9;
      // and its knees give way
      const bend = W.set(0, 0, 0);
      if (k.r.hinge === 1) bend.copy(k.side).applyQuaternion(outOf(t, k)).multiplyScalar(3);
      // and its arms go wide, so that it does not lie on them
      else if (/^arm/.test(k.r.n) && m.meta.rig === 'humanoid')
        bend
          .subVectors(joints[i], joints[k.on])
          .setY(0)
          .normalize()
          .crossVectors(V().copy(k.along).applyQuaternion(outOf(t, k)), bend)
          .multiplyScalar(4);
      else if (/^thigh/.test(k.r.n)) bend.copy(k.side).applyQuaternion(outOf(t, k)).multiplyScalar(-3);
      const io = this.j.io;
      io.set([k.size[0] * big, k.size[1] * big, k.size[2] * big, 0, c.x, c.y, c.z, t.x, t.y, t.z, t.w]);
      io.set(
        [v.x, v.y, v.z, spin.x * 0.4 + bend.x, bend.y + (Math.random() - 0.5) * (2 + over * 4), spin.z * 0.4 + bend.z],
        11,
      );
      io.set([k.r.kg, /shin|thigh/.test(k.r.n) ? 0.3 : 0.85, 0.02, 0.1, 0.5], 17);
      ids.push(this.j.body(k.r.box ? 1 : 0));
    });
    if (!this.whole(ids)) return null;
    parts.forEach((k, i) => k.on >= 0 && this.tie(parts, i, ids, turns, mids, joints[i]));
    this.begun++;
    const f = new Fall(parts, ids, big);
    this.live.push(f);
    return f;
  }
  /** Lets pieces fly. Each has the corners of its hull about its own middle, where that is, how it is turned, and how fast it goes. */
  scatter(pieces: Piece[]): Loose | null {
    return this.lv && !this.full && pieces.length ? this.safe(() => this.fling(pieces)) : null;
  }
  private fling(pieces: Piece[]): Loose | null {
    if (!this.floor(pieces[0].at.x, pieces[0].at.z, 2.5)) return null;
    const ids = pieces.map(({ corners, at, turn: q, v, kg }) => {
      const io = this.j.io,
        spin = () => (Math.random() - 0.5) * 16;
      io.set([at.x, at.y, at.z, q.x, q.y, q.z, q.w, v.x, v.y, v.z, spin(), spin(), spin(), kg, 0.7, 0.25, 0.1, 0.4], 4);
      io.set(corners, 22);
      return this.j.body(2, corners.length / 3);
    });
    if (!this.whole(ids)) return null;
    const l = new Loose(ids);
    this.live.push(l);
    return l;
  }
  /** All of them or none. */
  private whole(ids: number[]) {
    if (ids.every(i => i >= 0)) return true;
    for (const i of ids) this.j.drop(i);
    return false;
  }
  /** Hangs part i on the one it belongs to, at `at`. */
  private tie(
    parts: Part[],
    i: number,
    ids: number[],
    turns: THREE.Quaternion[],
    mids: THREE.Vector3[],
    at: THREE.Vector3,
  ) {
    const k = parts[i],
      o = parts[k.on],
      io = this.j.io,
      outA = o.turn.clone().invert(),
      outB = k.turn.clone().invert();
    const put = (n: number, v: THREE.Vector3) => io.set([v.x, v.y, v.z], n),
      seen = (n: number) => at.clone().sub(mids[n]).applyQuaternion(T.copy(turns[n]).invert());
    put(0, seen(k.on));
    put(9, seen(i));
    if (k.r.ball) {
      const [lean, twist, fore = 0] = k.r.ball,
        x = k.side.clone().applyQuaternion(k.rest),
        y = k.along
          .clone()
          .applyQuaternion(k.rest)
          .applyAxisAngle(x, k.fore * fore * DEG);
      put(3, y.applyQuaternion(outA));
      put(6, x.applyQuaternion(outA));
      put(12, k.along.clone().applyQuaternion(outB));
      put(15, k.side.clone().applyQuaternion(outB));
      io.set([lean * DEG, lean * DEG, -twist * DEG, twist * DEG, k.r.stiff], 18);
      this.j.joint(0, ids[k.on], ids[i]);
      return;
    }
    // a knee or an elbow goes on bending the way it is bent now; a straight one the way it was made to
    const rel = turns[k.on].clone().multiply(outA).invert().multiply(turns[i]).multiply(outB),
      h = V().crossVectors(o.along, W.copy(k.along).applyQuaternion(rel));
    if (h.length() < 0.2) h.copy(o.side).multiplyScalar(k.r.hinge!);
    h.addScaledVector(o.along, -h.dot(o.along)).normalize();
    const h2 = h.clone().applyQuaternion(rel.invert()),
      n2 = k.along.clone().addScaledVector(h2, -k.along.dot(h2)).normalize();
    put(3, h.applyQuaternion(outA));
    put(6, o.along.clone().applyQuaternion(outA));
    put(12, h2.applyQuaternion(outB));
    put(15, n2.applyQuaternion(outB));
    io.set([-4 * DEG, 142 * DEG, 0, 0, k.r.stiff], 18);
    this.j.joint(1, ids[k.on], ids[i]);
  }
  private free(f: Loose) {
    for (const id of f.ids) this.j.drop(id);
    f.done = true;
  }
  /** Time goes by. */
  step(dt: number) {
    this.clock += dt;
    this.begun = 0;
    this.left = this.live.length ? Math.min(this.left + dt, STEP * 4) : 0;
    const n = Math.round(this.left / STEP);
    if (!n) return;
    this.left -= n * STEP;
    this.safe(() => this.move(n));
  }
  private move(n: number): null {
    for (let i = 0; i < n; i++) this.j.step(STEP);
    const io = this.j.io;
    for (const f of this.live) {
      f.t += n * STEP;
      f.ids.forEach((id, i) => f.now.set(io.subarray(id * 8 + 1, id * 8 + 8), i * 7));
      if (f.t > ENOUGH || !f.ids.some(id => io[id * 8])) this.free(f);
    }
    this.live = this.live.filter(f => !f.done);
    return null;
  }
}
