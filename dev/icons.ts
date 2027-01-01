import * as THREE from 'three';
import { toGeometry, makeSkeleton } from '../src/render/meshes';
import { unpack, gunzip } from '../src/render/pack';
import { makeGrunge } from '../src/render/materials';
// Renders portraits and interface metalwork. Driven by tools/qa/icons.mjs and tools/qa/pieces.mjs.
const get = async (u: string) => unpack(await gunzip(await (await fetch(u)).arrayBuffer()));
const [I, F, HF] = await Promise.all([
  get('/node_modules/.cache/icons/icons.bin'),
  get('/pack/figures.bin'),
  get('/node_modules/.cache/icons/faces.bin'),
]);
const R = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
  premultipliedAlpha: false,
});
R.outputColorSpace = THREE.LinearSRGBColorSpace;
document.body.append(R.domElement);
const grunge = makeGrunge();
const mat = (skin: boolean) => {
  void skin;
  return new THREE.ShaderMaterial({
    uniforms: { uG: { value: grunge }, uW: { value: 0 }, uTop: { value: 0 } },
    vertexShader: `attribute vec4 aCol; attribute vec4 aPar; varying vec4 vC,vP; varying vec3 vN,vV,vO,vOn; 
#include <common>
#include <skinning_pars_vertex>
void main(){ vec3 transformed=position; vec3 objectNormal=normal;
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <skinning_vertex>
 vC=aCol; vP=aPar; vO=position; vOn=normal; vN=normalMatrix*objectNormal; vec4 q=modelViewMatrix*vec4(transformed,1.); vV=q.xyz; gl_Position=projectionMatrix*q; }`,
    fragmentShader: `uniform sampler2D uG; uniform float uW,uTop; varying vec4 vC,vP; varying vec3 vN,vV,vO,vOn;
  vec4 tri(vec3 p, vec3 n){ vec3 b=pow(abs(n),vec3(4.)); b/=b.x+b.y+b.z; return texture2D(uG,p.zy)*b.x+texture2D(uG,p.xz)*b.y+texture2D(uG,p.xy)*b.z; }
  vec3 spec(vec3 N,vec3 V,vec3 L,vec3 F,float r){ vec3 H=normalize(V+L); float a=r*r; float nh=max(dot(N,H),0.); float d=nh*nh*(a*a-1.)+1.; return F*a*a/(3.14*d*d)*(.25*r+.25)*max(dot(N,L),0.); }
  void main(){ vec3 N=normalize(vN); vec3 V=uW>.5?normalize(-vV):vec3(0,0,1); vec4 g=tri(vO*2.2,vOn); vec3 a=pow(vC.rgb,vec3(2.2)); float gl=vP.b; a*=mix(1.,.6+.8*g.r,.7*(1.-gl)); float m=vP.g; vec3 F0=mix(vec3(.04),a,m), D=a*(1.-m); float r=clamp(vP.r,.16,1.);
  vec3 L1=normalize(vec3(-.5,.75,.65)), L2=normalize(vec3(.9,.1,-.25)), L3=normalize(vec3(.1,-.6,.5)); vec3 k1=vec3(3.6,3.1,2.4), k2=vec3(1.2,1.7,2.6), k3=vec3(1.1,.55,.22);
  vec3 c=D*(k1*max(dot(N,L1)*.85+.15,0.)+k2*max(dot(N,L2),0.)+k3*max(dot(N,L3)*.7+.3,0.))*.8+D*vec3(.2,.21,.26); c+=spec(N,V,L1,F0,r)*k1*1.6+spec(N,V,L2,F0,r)*k2*1.4; vec3 Rf=reflect(-V,N); float band=smoothstep(-.3,.5,Rf.y); c+=F0*mix(vec3(.22,.12,.06),vec3(.62,.66,.8),band*band)*m*1.7; c*=mix(.35,1.,vC.a); c+=pow(1.-max(dot(N,V),0.),3.)*vec3(.12,.15,.22)*vC.a; c+=pow(vC.rgb,vec3(2.2))*gl*1.9; if(uTop>.5) c*=smoothstep(-.1,.42,vO.y-1.1)*.0+1.;
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.); }`,
  });
};
const M = mat(false);
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
/** Head-and-shoulders portraits, candle from the left. */
(window as any).faces = (px: number) => {
  const names = [
    'npc_ysolde',
    'npc_dunstan',
    'npc_agnes',
    'npc_thimblerig',
    'npc_maud',
    'npc_pell',
    'hero_amazon',
    'hero_sorcerer',
    'hero_barbarian',
    'hero_paladin',
    'hero_druid',
    'hero_assassin',
    'boss_marrow',
    'boss_cantor',
    'boss_aurel',
    'boss_sexton',
    'boss_sun',
    'mon_wolf',
    'mon_watchbow',
    'mon_watchpike',
    'mon_watchcandle',
  ];
  const c = document.createElement('canvas');
  const cols = 7;
  c.width = px * cols;
  c.height = Math.ceil(names.length / cols) * Math.round(px * 1.2);
  const g = c.getContext('2d')!;
  const map: Record<string, number[]> = {};
  const W = px,
    H = Math.round(px * 1.2);
  const cam2 = new THREE.PerspectiveCamera(22, W / H, 0.1, 40);
  names.forEach((n, i) => {
    const d = HF.get('face_' + n) ?? F.get(n)!;
    const m = mat(true);
    m.uniforms.uW.value = 1;
    const sk = makeSkeleton(d);
    const sm = new THREE.SkinnedMesh(toGeometry(d), m);
    sm.add(sk.bones[0]);
    sm.bind(sk.skeleton, new THREE.Matrix4());
    sm.frustumCulled = false;
    const b = sk.map;
    if (b.armL && d.meta.rig === 'humanoid') {
      b.armL.rotation.set(-0.2, 0, 0.2);
      b.armR.rotation.set(-0.2, 0, -0.2);
      b.head.rotation.set(0.02, -0.22, 0.03);
    }
    sm.rotation.y = 0.5;
    scene.clear();
    scene.add(sm);
    sm.updateMatrixWorld(true);
    const hp = new THREE.Vector3();
    (b.head ?? b.hips).getWorldPosition(hp);
    const q = n === 'boss_sun' ? 5.4 : n === 'boss_cantor' ? 2.8 : n === 'mon_wolf' ? 1.7 : /boss/.test(n) ? 2.1 : 1.62;
    cam2.position.set(hp.x + 0.0, hp.y + 0.12 + (n === 'boss_sun' ? 0 : 0.03), hp.z + q);
    cam2.lookAt(hp.x, hp.y + (n === 'boss_sun' ? 0 : 0.02), hp.z);
    R.setSize(W * 2, H * 2, false);
    R.setClearColor(0, 0);
    R.render(scene, cam2);
    const x = (i % cols) * W,
      y = Math.floor(i / cols) * H;
    g.imageSmoothingQuality = 'high';
    g.drawImage(R.domElement, x, y, W, H);
    map[n] = [x, y, W, H];
  });
  document.body.replaceChildren(c);
  (window as any).png = c.toDataURL('image/png');
  return { map, w: c.width, h: c.height };
};
/** Interface metalwork at an exact scale: name -> [x0, y0, x1, y1] in units, px per unit. Returns one PNG per piece. */
(window as any).pieces = (list: Record<string, [number, number, number, number]>, ppu: number) => {
  const out: Record<string, string> = {};
  for (const [n, [x0, y0, x1, y1]] of Object.entries(list)) {
    const d = I.get(n)!;
    const W = Math.round((x1 - x0) * ppu),
      H = Math.round((y1 - y0) * ppu),
      S = 2;
    R.setPixelRatio(1);
    R.setSize(W * S, H * S, false);
    R.setClearColor(0, 0);
    const g = toGeometry(d),
      me = new THREE.Mesh(g, M);
    scene.clear();
    scene.add(me);
    me.updateMatrixWorld(true);
    cam.left = x0;
    cam.right = x1;
    cam.top = y1;
    cam.bottom = y0;
    cam.position.set(0, 0, 0);
    cam.near = -20;
    cam.far = 20;
    cam.updateProjectionMatrix();
    R.render(scene, cam);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const q = c.getContext('2d')!;
    q.imageSmoothingQuality = 'high';
    q.drawImage(R.domElement, 0, 0, W, H);
    out[n] = c.toDataURL('image/png');
    g.dispose();
  }
  return out;
};
(window as any).ready = true;
