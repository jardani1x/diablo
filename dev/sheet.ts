import * as THREE from 'three';
import { Engine, CASTER } from '../src/render/engine';
import { figureMaterial, staticMaterial, U, Q } from '../src/render/materials';
import { UNI, NOISE, LIGHT, BUMP } from '../src/render/glsl';
import { toGeometry, makeSkeleton, ModelData } from '../src/render/meshes';
import { unpack, gunzip } from '../src/render/pack';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const e = new Engine(canvas, true);
(window as any).e = e;
const W = innerWidth,
  H = innerHeight;
e.resize(W, H, 1);
const M = new Map<string, ModelData>();
for (const f of ['figures', 'people', 'world']) {
  const r = await fetch('/pack/' + f + '.bin');
  if (r.ok) for (const [k, v] of unpack(await gunzip(await r.arrayBuffer()))) M.set(k, v);
}
(window as any).names = [...M.keys()];
const skins = new Map<string, { a: THREE.Texture; b: THREE.Texture }>();
const pic = async (u: string) => {
  const t = new THREE.Texture(
    (await createImageBitmap(await (await fetch(u + '?' + Math.random())).blob(), {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })) as unknown as HTMLImageElement,
  );
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};
(window as any).fetchSkins = async (l: string[]) => {
  await Promise.all(
    l
      .filter(n => M.get(n)?.uv && !skins.has(n))
      .map(async n => {
        skins.set(n, { a: await pic(`/tex/who/${n}.webp`), b: await pic(`/tex/who/${n}_n.webp`) });
      }),
  );
};
const gm = new THREE.ShaderMaterial({
  uniforms: { ...U },
  defines: { SHADOW_TAPS: Q.shadowTaps },
  vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `${UNI}${NOISE}${LIGHT}${BUMP} varying vec3 vW; void main(){ vec2 p=vW.xz; vec4 g=texture(uGrunge,p*.11), g2=texture(uGrunge,p*.6), g3=texture(uGrunge,p*2.1); vec3 a=mix(vec3(.10,.085,.07),vec3(.2,.17,.135),g.r*g2.r*1.8); a*=.6+g2.g*.4+g3.r*.3; vec3 N=bump(vW,vec3(0,1,0),g2.r*.8+g3.r*.5,.04); Surf s=Surf(a,1.,N,.9,0.,0.); gl_FragColor=vec4(shade(s,vW,normalize(uCam-vW),p,1.,.05),1.); }`,
});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), gm);
e.scene.add(ground);
const occ = new THREE.DataTexture(new Uint8Array(64 * 64), 64, 64, THREE.RedFormat);
occ.needsUpdate = true;
e.lf.setOccluders(occ, 64, 64);
let shown: THREE.Object3D[] = [];
/** Lay models out on a grid. o: { re, cols, gap, dist, yaw (model turn), pose, zoom } */
(window as any).sheet = (o: any) => {
  for (const s of shown) s.removeFromParent();
  shown = [];
  const list: string[] = o.list ?? [...M.keys()].filter(n => new RegExp(o.re).test(n));
  const cols = o.cols ?? Math.ceil(Math.sqrt(list.length * 1.6));
  const gap = o.gap ?? 2.2;
  const rows = Math.ceil(list.length / cols);
  const st = staticMaterial();
  const ux = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2),
    uy = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);
  e.lf.begin(0, 0);
  list.forEach((n, i) => {
    const d = M.get(n)!;
    const c = i % cols,
      r = Math.floor(i / cols);
    const p = new THREE.Vector3()
      .addScaledVector(ux, (c - (Math.min(cols, list.length) - 1) / 2) * gap)
      .addScaledVector(uy, (r - (rows - 1) / 2) * gap * (o.rowk ?? 1.25));
    const g = toGeometry(d);
    let m: THREE.Mesh;
    if (d.skinI) {
      const sk = makeSkeleton(d);
      const mat = figureMaterial(skins.get(n));
      const sm = new THREE.SkinnedMesh(g, mat);
      sm.add(sk.bones[0]);
      sm.bind(sk.skeleton, new THREE.Matrix4());
      mat.uniforms.uBase.value.set(p.x, p.z);
      if (o.pose !== false && d.meta.rig === 'humanoid') {
        const b = sk.map;
        b.armL.rotation.set(-0.15, 0, 0.32);
        b.armR.rotation.set(-0.35, 0, -0.32);
        b.foreL.rotation.x = -0.45;
        b.foreR.rotation.x = -0.75;
        b.thighL.rotation.x = -0.18;
        b.thighR.rotation.x = 0.12;
        b.shinL.rotation.x = 0.14;
        b.shinR.rotation.x = 0.16;
      }
      if (o.tint) mat.uniforms.uTintC.value.set(...(o.tint as [number, number, number, number]));
      m = sm;
      m.frustumCulled = false;
    } else m = new THREE.Mesh(g, st);
    m.position.copy(p);
    m.rotation.y = Math.PI / 4 + (o.yaw ?? 0.35);
    m.layers.enable(CASTER);
    if (o.scale) m.scale.setScalar(o.scale);
    if (o.lift) m.position.y = o.lift;
    e.scene.add(m);
    shown.push(m);
    if (o.warm !== false)
      e.lf.add(p.x - 0.9, p.z + 1.1, 1.5, 4, 0.75 * (o.lamp ?? 1), 0.42 * (o.lamp ?? 1), 0.18 * (o.lamp ?? 1), 0);
  });
  const span = Math.max((cols * gap) / (W / H), rows * gap * (o.rowk ?? 1.25) * 0.8 + (o.h ?? 1.6));
  e.dist = o.dist ?? (span / (2 * Math.tan(Math.PI / 12))) * 1.02;
  e.focus.set(0, o.fy ?? 0.75, 0);
  e.eye.set(0, 0, 0);
  if (o.pitch) e.pitch = o.pitch;
  e.los = false;
  Object.assign(e.look, { fogDen: 0, exposure: 1.1, vignette: 0.3, hatch: 0.25, bloom: 0.25 }, o.look ?? {});
  U.uAmbUp.value.set(0.05, 0.065, 0.095);
  U.uAmbDn.value.set(0.04, 0.03, 0.022);
  e.key.color.set(0.62, 0.66, 0.78);
  e.key.dir.set(-0.25, 0.75, 0.75).normalize();
  e.render(0.016);
  e.lf.begin(0, 0);
  return list.length;
};
(window as any).ready = true;
