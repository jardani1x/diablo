import * as THREE from 'three';
import { Engine, CASTER } from '../src/render/engine';
import { figureMaterial, staticMaterial, U, Q } from '../src/render/materials';
import { UNI, NOISE, LIGHT, BUMP } from '../src/render/glsl';
import { toGeometry, makeSkeleton } from '../src/render/meshes';
const W = innerWidth,
  H = innerHeight;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const e = new Engine(canvas, true);
(window as any).e = e;
e.resize(W, H, 1);
const data = await (await fetch('/dev/proto.json')).json();
const geo: any = {};
for (const k in data) geo[k] = toGeometry(data[k]);
// ground
const gm = new THREE.ShaderMaterial({
  uniforms: { ...U },
  defines: { SHADOW_TAPS: Q.shadowTaps },
  vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `${UNI}${NOISE}${LIGHT}${BUMP} varying vec3 vW; void main(){ vec2 p=vW.xz; vec4 g=texture(uGrunge,p*.11), g2=texture(uGrunge,p*.6), g3=texture(uGrunge,p*2.1); float path=smoothstep(.35,.6,fb(p*.22+3.)+.35-abs(p.x-p.y)*.09); vec3 dirt=mix(vec3(.13,.10,.075),vec3(.22,.18,.13),g.r*g2.r*2.); vec3 grass=mix(vec3(.045,.06,.03),vec3(.12,.135,.065),g2.r*g3.g*1.6); vec3 a=mix(grass,dirt,path); a*=.55+g2.g*.5+g3.r*.35; float h=g2.r*.8+g3.r*.5+g3.g*.2; vec3 N=bump(vW,vec3(0,1,0),h,.05); vec3 V=normalize(uCam-vW); Surf s=Surf(a,1.-.35*g2.a,N,.9,0.,0.); vec3 c=shade(s,vW,V,p,1.,.05); gl_FragColor=vec4(c*visAt(p),1.); }`,
});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), gm);
ground.position.set(20, 0, 20);
e.scene.add(ground);
const sm = staticMaterial();
const prop = (n: string, x: number, z: number, r = 0, s = 1) => {
  const m = new THREE.Mesh(geo[n], sm);
  m.position.set(x, 0, z);
  m.rotation.y = r;
  m.scale.setScalar(s);
  m.layers.enable(CASTER);
  e.scene.add(m);
  return m;
};
const chars: any[] = [];
const fig = (n: string, x: number, z: number, r: number, pose: (b: any) => void) => {
  const sk = makeSkeleton(data[n]);
  const mat = figureMaterial();
  const m = new THREE.SkinnedMesh(geo[n], mat);
  m.add(sk.bones[0]);
  m.bind(sk.skeleton, new THREE.Matrix4());
  m.position.set(x, 0, z);
  m.rotation.y = r;
  m.layers.enable(CASTER);
  m.frustumCulled = false;
  mat.uniforms.uBase.value.set(x, z);
  pose(sk.map);
  e.scene.add(m);
  const w = new THREE.Mesh(geo.wpn_sword, figureMaterial());
  (w.material as any).uniforms.uBase.value.set(x, z);
  const h = sk.map.handR;
  w.position.set(0, -0.09, 0.0);
  w.rotation.set(Math.PI * 0.5, 0, 0);
  w.layers.enable(CASTER);
  h.add(w);
  chars.push(m);
  return { m, map: sk.map };
};
const R = (b: any, n: string, x: number, y = 0, z = 0) => b[n].rotation.set(x, y, z);
fig('hero_paladin', 20, 20, 0.7, b => {
  R(b, 'armR', -0.5, 0, -0.35);
  R(b, 'foreR', -1.2);
  R(b, 'armL', 0.1, 0, 0.3);
  R(b, 'foreL', -0.5);
  R(b, 'thighL', -0.35);
  R(b, 'shinL', 0.3);
  R(b, 'thighR', 0.25);
  R(b, 'shinR', 0.25);
});
[
  [22.6, 21.3, -2.2],
  [23.6, 19.2, -1.7],
  [19.6, 23.4, 2.9],
  [16.6, 21.2, 1.9],
].forEach(([x, z, r], i) =>
  fig('mon_marrowman', x, z, r, b => {
    R(b, 'armR', -1.6 + i * 0.3, 0, -0.3);
    R(b, 'foreR', -0.8);
    R(b, 'armL', -0.7, 0, 0.3);
    R(b, 'foreL', -0.9);
    R(b, 'thighL', -0.5 + i * 0.2);
    R(b, 'shinL', 0.4);
    R(b, 'thighR', 0.3 - i * 0.1);
    R(b, 'shinR', 0.35);
    R(b, 'head', 0.1, 0.2 * i, 0.1);
  }),
);
prop('prop_tree1', 15.4, 16.2, 1);
prop('prop_tree1', 26.5, 15.2, 3, 1.1);
prop('prop_tree1', 13, 24, 5, 0.9);
let sd = 3;
const rn = () => {
  sd = (sd * 16807) % 2147483647;
  return sd / 2147483647;
};
for (let i = 0; i < 26; i++) {
  const x = 9 + (i % 7) * 3.1 + rn(),
    z = 10 + Math.floor(i / 7) * 3.6 + rn();
  if (Math.hypot(x - 20, z - 20) < 2.4) continue;
  prop('prop_grave1', x, z, 0.78 + (rn() - 0.5) * 0.6, 0.85 + rn() * 0.4);
}
const occ = new THREE.DataTexture(new Uint8Array(64 * 64), 64, 64, THREE.RedFormat);
occ.needsUpdate = true;
e.lf.setOccluders(occ, 64, 64);
(window as any).shot = (o: any = {}) => {
  Object.assign(e, o.e ?? {});
  e.focus.set(o.x ?? 20, o.y ?? 0.8, o.z ?? 20);
  e.eye.set(20, 0, 20);
  if (o.dist) e.dist = o.dist;
  if (o.look) Object.assign(e.look, o.look);
  e.los = false;
  for (let i = 0; i < 2; i++) {
    e.lf.begin(e.focus.x, e.focus.z);
    e.lf.add(20.3, 20.3, 1.6, 9, 3.2, 1.9, 0.9, 0);
    e.lf.add(14.6, 19, 1.2, 6, 2.6, 1.1, 0.35, 0);
    e.lf.add(25.4, 22.8, 1.2, 6, 0.3, 0.9, 1.8, 0);
    U.uAmbUp.value.set(0.035, 0.05, 0.08);
    U.uAmbDn.value.set(0.035, 0.025, 0.018);
    e.key.color.set(0.42, 0.55, 0.85);
    e.key.dir.set(-0.5, 0.75, 0.35).normalize();
    e.render(0.016);
  }
  return e.gl.info.render;
};
(window as any).ready = true;
