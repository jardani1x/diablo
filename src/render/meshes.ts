import * as THREE from 'three';
export interface ModelData {
  name: string;
  vcount: number;
  pos: ArrayLike<number>;
  nrm: ArrayLike<number>;
  col: ArrayLike<number>;
  par: ArrayLike<number>;
  kind: ArrayLike<number>;
  /** Where each point lies on the figure's own picture, 0 to 65535; only the people have one. */
  uv?: ArrayLike<number> | null;
  skinI: ArrayLike<number> | null;
  skinW: ArrayLike<number> | null;
  index: ArrayLike<number>;
  /** Fewer triangles over the same points: all that its shadow needs (tools/sculpt/thin.ts). */
  shade?: ArrayLike<number> | null;
  min: number[];
  max: number[];
  bones: { name: string; parent: number; pos: number[]; rot: number[] }[];
  sockets: Record<string, { bone: string; pos: number[]; rot: number[] }>;
  meta: Record<string, any>;
}
const shades: { g: THREE.BufferGeometry; whole: THREE.BufferAttribute; few: THREE.BufferAttribute }[] = [];
/** Turned on while the shadows are drawn: every model then uses its short list of triangles. */
export function forShadow(on: boolean) {
  for (const s of shades) s.g.index = on ? s.few : s.whole;
}
export function toGeometry(m: ModelData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.name = m.name;
  const n = m.vcount;
  const N = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) N[i * 4 + k] = Math.round((m.nrm[i * 3 + k] as number) * 127);
  g.setAttribute(
    'position',
    new THREE.BufferAttribute(m.pos instanceof Float32Array ? m.pos : new Float32Array(m.pos as any), 3),
  );
  g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(m.col as any), 4, true));
  g.setAttribute('aPar', new THREE.BufferAttribute(new Uint8Array(m.par as any), 4, true));
  g.setAttribute('aKind', new THREE.BufferAttribute(new Uint8Array(m.kind as any), 1));
  if (m.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(m.uv as any), 2, true));
  if (m.skinI) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(m.skinI as any), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(m.skinW as any), 4, true));
  }
  g.setIndex(
    new THREE.BufferAttribute(n > 65535 ? new Uint32Array(m.index as any) : new Uint16Array(m.index as any), 1),
  );
  if (m.shade)
    shades.push({
      g,
      whole: g.index!,
      few: new THREE.BufferAttribute(n > 65535 ? new Uint32Array(m.shade) : new Uint16Array(m.shade), 1),
    });
  g.boundingBox = new THREE.Box3(
    new THREE.Vector3(...(m.min as [number, number, number])),
    new THREE.Vector3(...(m.max as [number, number, number])),
  );
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
const m4 = (r: number[], p: number[]) =>
  new THREE.Matrix4().set(r[0], r[1], r[2], p[0], r[3], r[4], r[5], p[1], r[6], r[7], r[8], p[2], 0, 0, 0, 1);
export function makeSkeleton(m: ModelData): {
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  map: Record<string, THREE.Bone>;
} {
  const bones = m.bones.map(b => {
    const x = new THREE.Bone();
    x.name = b.name;
    return x;
  });
  const inv: THREE.Matrix4[] = [];
  const map: Record<string, THREE.Bone> = {};
  m.bones.forEach((b, i) => {
    const w = m4(b.rot, b.pos);
    inv.push(w.clone().invert());
    map[b.name] = bones[i];
    if (b.parent >= 0) {
      const p = m.bones[b.parent];
      const pinv = m4(p.rot, p.pos).invert();
      const loc = new THREE.Vector3(...(b.pos as [number, number, number])).applyMatrix4(pinv);
      bones[i].position.copy(loc);
      bones[b.parent].add(bones[i]);
    } else bones[i].position.set(b.pos[0], b.pos[1], b.pos[2]);
  });
  return { bones, skeleton: new THREE.Skeleton(bones, inv), map };
}
