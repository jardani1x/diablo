import * as THREE from 'three';
import type { Falls, Loose } from './falls';
import { Rng } from '../core/rng';
import { CASTER } from './engine';
import { makeSkeleton, toGeometry, type ModelData } from './meshes';

/**
 * What is left of an urn or a crate: pieces of the thing itself, which fly, fall, lie about for a while and go into the ground. They are one
 * figure with a bone to each piece, so that all of them together are drawn at once.
 */
const PIECES = 11;
/** Metres that the wall of it is thick. */
const THICK = 0.025;
/** Seconds for which it lies there, and for which it sinks. */
const LIES = 7,
  SINKS = 1.5;
/** So many broken things at once. */
const MOST = 5;

interface Broken {
  m: ModelData;
  geo: THREE.BufferGeometry;
  /** The corners of each piece, about its own middle. */
  corners: number[][];
}
/** A point of the surface: place, normal, and its eight numbers of colour and make; then its kind. */
type Point = number[];
const KIND = 14,
  between = (a: Point, b: Point, t: number): Point =>
    a.map((x, i) => (i === KIND ? (t < 0.5 ? x : b[i]) : x + (b[i] - x) * t));

/** Cuts a surface in two along a plane. */
function cut(tris: Point[][], n: number[], d: number): [Point[][], Point[][]] {
  const two: [Point[][], Point[][]] = [[], []];
  for (const t of tris) {
    const h = t.map(p => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d),
      sides: [Point[], Point[]] = [[], []];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      sides[h[i] > 0 ? 0 : 1].push(t[i]);
      if (h[i] > 0 === h[j] > 0) continue;
      // always reckoned from the same end, so that the triangle next to it comes to the same point
      const x = h[i] > 0 ? between(t[i], t[j], h[i] / (h[i] - h[j])) : between(t[j], t[i], h[j] / (h[j] - h[i]));
      sides[0].push(x);
      sides[1].push(x);
    }
    sides.forEach((s, k) => {
      for (let i = 2; i < s.length; i++) two[k].push([s[0], s[i - 1], s[i]]);
    });
  }
  return two;
}
/** Breaks a model. The same one always breaks the same way: how it falls is different enough. */
export function breakUp(m: ModelData): Omit<Broken, 'geo'> {
  const point = (i: number): Point => [
      ...[0, 1, 2].map(k => m.pos[i * 3 + k]),
      ...[0, 1, 2].map(k => m.nrm[i * 3 + k]),
      ...[0, 1, 2, 3].map(k => m.col[i * 4 + k]),
      ...[0, 1, 2, 3].map(k => m.par[i * 4 + k]),
      m.kind[i],
    ],
    points = Array.from({ length: m.vcount }, (_, i) => point(i));
  const wood = /crate|barrel/.test(m.name),
    all = Array.from({ length: m.index.length / 3 }, (_, t) => [0, 1, 2].map(k => points[m.index[t * 3 + k]]));
  // wood comes apart into its sides, and those into boards; clay breaks any way at all
  const pieces = [all];
  if (wood)
    for (const [k, way] of [
      [1, 1],
      [0, 1],
      [0, -1],
      [2, 1],
      [2, -1],
    ]) {
      const n = [0, 1, 2].map(i => (i === k ? way : 0)),
        end = way > 0 ? m.max[k] : -m.min[k],
        [side, rest] = cut(pieces.pop()!, n, end - 0.09);
      pieces.push(side, rest);
    }
  const askew = wood ? 0.1 : 0.9,
    r = new Rng(9);
  const boxOf = (p: Point[][]) => {
      const b = [0, 1, 2].map(() => [Infinity, -Infinity]);
      for (const t of p)
        for (const q of t)
          for (let k = 0; k < 3; k++) ((b[k][0] = Math.min(b[k][0], q[k])), (b[k][1] = Math.max(b[k][1], q[k])));
      return b;
    },
    boxes = pieces.map(boxOf);
  while (pieces.length < PIECES) {
    // the biggest one goes next: clay across the way it is longest, a board along it
    const long = boxes.map(b => Math.hypot(...b.map(x => x[1] - x[0]))),
      w = long.indexOf(Math.max(...long)),
      box = boxes[w],
      size = box.map(x => x[1] - x[0]),
      way = size.indexOf([...size].sort((a, b) => b - a)[wood ? 1 : 0]),
      n = size.map((_, k) => (k === way ? 1 : 0) + r.range(-askew, askew)),
      l = Math.hypot(...n);
    const two = cut(
      pieces[w],
      n.map(x => x / l),
      box.reduce((a, b, k) => a + ((b[0] + (b[1] - b[0]) * r.range(0.38, 0.62)) * n[k]) / l, 0),
    ).filter(x => x.length);
    pieces.splice(w, 1, ...two);
    boxes.splice(w, 1, ...two.map(boxOf));
    if (two.length < 2) break;
  }
  const out = { pos: [], nrm: [], col: [], par: [], kind: [], skinI: [], skinW: [], index: [] } as Record<
      'pos' | 'nrm' | 'col' | 'par' | 'kind' | 'skinI' | 'skinW' | 'index',
      number[]
    >,
    bones: ModelData['bones'] = [],
    corners: number[][] = [],
    keys = new Map<Point, number>(),
    /** Points at the same spot, to half a millimetre, have the same one. */
    key = (p: Point) => {
      let k = keys.get(p);
      if (k === undefined)
        keys.set(p, (k = p.slice(0, 3).reduce((a, x) => a * 65536 + Math.round(x * 2000) + 32768, 0)));
      return k;
    };
  pieces.forEach((tris, b) => {
    // where it broke: an edge that only one triangle has
    const edges = new Map<number, Map<number, number>>();
    for (const t of tris)
      t.forEach((a, k) => {
        const [x, y] = [key(a), key(t[(k + 1) % 3])].sort((p, q) => p - q),
          e = edges.get(x) ?? new Map<number, number>();
        edges.set(x, e.set(y, (e.get(y) ?? 0) + 1));
      });
    const rim = new Set<number>();
    for (const [x, e] of edges) for (const [y, n] of e) if (n === 1) rim.add(x).add(y);
    const used = [...new Set(tris.flat())],
      c = [0, 1, 2].map(k => used.reduce((a, p) => a + p[k], 0) / used.length);
    const put = (p: Point, inner: boolean) => {
      // inside, and a little way in, except where the two meet
      const deep = inner && !rim.has(key(p)) ? THICK : 0;
      for (let k = 0; k < 3; k++) {
        out.pos.push(p[k] - p[3 + k] * deep);
        out.nrm.push(inner ? -p[3 + k] : p[3 + k]);
      }
      for (let k = 0; k < 4; k++) {
        out.col.push(Math.round(p[6 + k] * (inner && k < 3 ? 0.55 : 1)));
        out.par.push(Math.round(p[10 + k]));
        out.skinI.push(k ? 0 : b);
        out.skinW.push(k ? 0 : 255);
      }
      out.kind.push(p[KIND]);
      return out.kind.length - 1;
    };
    const outer = new Map(used.map(p => [p, put(p, false)])),
      inner = new Map(used.map(p => [p, put(p, true)]));
    for (const [x, y, z] of tris)
      out.index.push(outer.get(x)!, outer.get(y)!, outer.get(z)!, inner.get(x)!, inner.get(z)!, inner.get(y)!);
    // the points that stick out the most, whichever way one looks
    const most = new Set<Point>();
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) {
          const d = (p: Point) => p[0] * x + p[1] * y + p[2] * z;
          if (x || y || z) most.add(used.reduce((a, p) => (d(p) > d(a) ? p : a)));
        }
    corners.push([...most].flatMap(p => [0, 1, 2].map(k => p[k] - c[k])));
    bones.push({ name: 'p' + b, parent: -1, pos: c, rot: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
  });
  return {
    m: {
      ...m,
      ...out,
      pos: new Float32Array(out.pos),
      name: m.name + '-broken',
      vcount: out.kind.length,
      uv: null,
      shade: null,
      bones,
      sockets: {},
      meta: {},
    },
    corners,
  };
}

const V = () => new THREE.Vector3(),
  UP = V().set(0, 1, 0);
/** The broken things that lie about. */
export class Sherds {
  readonly group = new THREE.Group();
  private kinds = new WeakMap<ModelData, Broken>();
  private heaps: { mesh: THREE.SkinnedMesh; bones: THREE.Bone[]; l: Loose; t: number }[] = [];

  private shown: THREE.SkinnedMesh | null = null;
  /** Breaks one ahead of time, out of sight, so that the first one in the game does not make it stop. */
  learn(m: ModelData, look: THREE.Material) {
    const { mesh } = this.make(this.broken(m), look);
    mesh.position.y = -90;
    this.shown = mesh;
  }
  private broken(m: ModelData): Broken {
    let k = this.kinds.get(m);
    if (!k) {
      const b = breakUp(m);
      this.kinds.set(m, (k = { ...b, geo: toGeometry(b.m) }));
    }
    return k;
  }
  private make(k: Broken, look: THREE.Material) {
    const { bones, skeleton } = makeSkeleton(k.m),
      mesh = new THREE.SkinnedMesh(k.geo, look);
    mesh.add(...bones);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.layers.enable(CASTER);
    this.group.add(mesh);
    return { mesh, bones };
  }
  /** `at`, `a` and `s`: how it stood. `from`: who broke it. False if it cannot be seen to break. */
  smash(
    f: Falls,
    m: ModelData,
    look: THREE.Material,
    at: THREE.Vector3,
    a: number,
    s: number,
    from: { x: number; y: number },
  ): boolean {
    const k = this.broken(m),
      turn = new THREE.Quaternion().setFromAxisAngle(UP, a),
      away = V()
        .set(at.x - from.x, 0, at.z - from.y)
        .normalize(),
      high = m.max[1] / 2;
    const l = f.scatter(
      k.m.bones.map((b, i) => {
        const c = V().set(b.pos[0], b.pos[1], b.pos[2]),
          v = V()
            .set(c.x, (c.y - high) * 0.7, c.z)
            .applyQuaternion(turn)
            .normalize()
            .multiplyScalar(1.3 + Math.random())
            .addScaledVector(away, 1.1 + Math.random());
        v.y += 1.2 + Math.random() * 1.6;
        return {
          corners: k.corners[i].map(x => x * s),
          at: c.multiplyScalar(s).applyQuaternion(turn).add(at),
          turn,
          v,
          kg: 0.5,
        };
      }),
    );
    if (!l) return false;
    const { mesh, bones } = this.make(k, look);
    for (const b of bones) {
      b.scale.setScalar(s);
      b.position.multiplyScalar(s).applyQuaternion(turn).add(at);
      b.quaternion.copy(turn);
    }
    this.heaps.push({ mesh, bones, l, t: 0 });
    if (this.heaps.length > MOST) this.away(this.heaps.shift()!.mesh);
    return true;
  }
  update(dt: number) {
    if (this.shown && dt) {
      if (this.shown.userData.seen) this.shown = (this.away(this.shown), null);
      else this.shown.userData.seen = true;
    }
    for (const h of this.heaps) {
      h.t += dt;
      if (h.l.t && h.t < LIES)
        h.bones.forEach((b, i) => {
          b.position.fromArray(h.l.now, i * 7);
          b.quaternion.fromArray(h.l.now, i * 7 + 3);
        });
      else if (h.t >= LIES) h.mesh.position.y = (-0.35 * (h.t - LIES)) / SINKS;
      if (h.t > LIES + SINKS) this.away(h.mesh);
    }
    this.heaps = this.heaps.filter(h => h.t <= LIES + SINKS);
  }
  clear() {
    for (const h of this.heaps) this.away(h.mesh);
    this.heaps = [];
  }
  private away(mesh: THREE.SkinnedMesh) {
    mesh.removeFromParent();
    mesh.skeleton.dispose();
  }
}
