import * as THREE from 'three';
import type { Level } from '../sim/level';
import type { Assets, TexName } from './assets';
import { UNI, NOISE, LIGHT, BUMP, RIME } from './glsl';
import { U, Q } from './materials';
import type { GroundInk } from './ink';

/** What the four splat layers are made of, per style. s: metres per tile; wet: how glossy the hollows are; tint multiplies albedo. */
interface Layer {
  t: TexName;
  s: number;
  rough: number;
  wet: number;
  tint: [number, number, number];
}
const L = (t: TexName, s = 4.4, rough = 0.95, wet = 0, tint: [number, number, number] = [1, 1, 1]): Layer => ({
  t,
  s,
  rough,
  wet,
  tint,
});
export const GROUND: Record<string, [Layer, Layer, Layer, Layer]> = {
  town: [
    L('heath', 4.4, 0.95, 0.25, [0.9, 0.92, 0.95]),
    L('cobble', 4.2, 0.62, 0.5),
    L('moss', 4),
    L('cobble', 4.2, 0.6, 0.5, [1.1, 1.05, 1]),
  ],
  moor: [L('heath'), L('dirt', 4, 0.95, 0.3), L('moss', 4), L('cobble', 4.2, 0.75, 0.3, [0.85, 0.85, 0.9])],
  church: [
    L('heath', 4.4, 0.95, 0.15, [0.82, 0.92, 0.98]),
    L('dirt', 4, 0.95, 0.35, [0.9, 0.9, 0.95]),
    L('moss', 4),
    L('flags', 4.6, 0.75, 0.35, [0.95, 1, 1.02]),
  ],
  forest: [
    L('leaves', 4.2),
    L('dirt', 4, 0.95, 0.2, [0.8, 0.76, 0.72]),
    L('moss', 4),
    L('flags', 4.6, 0.8, 0.3, [0.8, 0.9, 0.8]),
  ],
  fen: [
    L('mud', 5, 0.75, 1),
    L('dirt', 4, 0.85, 0.8, [0.72, 0.75, 0.68]),
    L('moss', 4, 0.9, 0.5),
    L('flags', 4.6, 0.7, 0.8, [0.75, 0.85, 0.75]),
  ],
  spoil: [
    L('slag', 4.4, 0.9, 0.1),
    L('dirt', 4, 0.95, 0, [0.98, 0.88, 0.78]),
    L('bones', 4),
    L('flags', 4.6, 0.85, 0.1),
  ],
  cave: [L('rock', 4.6, 0.9, 0.35), L('dirt', 4, 0.95, 0.3, [0.9, 0.85, 0.8]), L('bones', 4), L('moss', 4, 0.9, 0.3)],
  mine: [
    L('rock', 4.6, 0.9, 0.2, [1.05, 0.94, 0.84]),
    L('dirt', 4, 0.95, 0.1, [1, 0.88, 0.74]),
    L('bones', 4),
    L('vein', 6.5, 0.4, 0),
  ],
  crypt: [
    L('flags', 4.8, 0.78, 0.4),
    L('dirt', 4, 0.95, 0.3, [0.8, 0.78, 0.78]),
    L('bones', 4),
    L('tiles', 4.4, 0.6, 0.3, [0.95, 0.92, 0.88]),
  ],
  abbey: [
    L('tiles', 4.4, 0.55, 1),
    L('flags', 4.8, 0.6, 1, [0.72, 0.86, 0.84]),
    L('moss', 4, 0.8, 1),
    L('flags', 4.8, 0.55, 1, [0.7, 0.84, 0.86]),
  ],
  barrow: [
    L('basalt', 5.4, 0.6, 0.2),
    L('basalt', 5.4, 0.7, 0.1, [1.25, 1.14, 1.02]),
    L('bones', 4, 0.9, 0, [0.9, 0.8, 0.7]),
    L('vein', 6.5, 0.4, 0),
  ],
};

/** The pictures show less ground than the old paintings did, so they are laid a little closer. */
const GAUGE = 0.72;
/** The ground of a level: a chunked heightfield with four blended materials, plus standing water. */
export class Terrain {
  group = new THREE.Group();
  private splat: THREE.DataTexture;
  mat: THREE.ShaderMaterial;
  water: THREE.Mesh | null = null;
  waterMat: THREE.ShaderMaterial | null = null;
  readonly names: TexName[];
  constructor(
    readonly lv: Level,
    a: Assets,
    ink: GroundInk,
  ) {
    const g = GROUND[lv.style] ?? GROUND.moor;
    this.names = g.map(l => l.t);
    this.splat = new THREE.DataTexture(lv.splat, lv.w * 2, lv.h * 2, THREE.RGBAFormat);
    this.splat.minFilter = this.splat.magFilter = THREE.LinearFilter;
    this.splat.needsUpdate = true;
    const V4 = (f: (l: Layer) => number) => ({
      value: new THREE.Vector4(...(g.map(f) as [number, number, number, number])),
    });
    const vein = g[3].t === 'vein';
    this.mat = new THREE.ShaderMaterial({
      name: 'ground',
      defines: { SHADOW_TAPS: Q.shadowTaps, ...(vein ? { VEIN: 1 } : {}), ...(lv.indoor ? { INDOOR: 1 } : {}) },
      uniforms: {
        ...U,
        ...ink.uniforms,
        ...Object.fromEntries(
          g.flatMap((l, k) => [
            [`uT${k}`, { value: a.ground(l.t).col }],
            [`uB${k}`, { value: a.ground(l.t).nrm }],
          ]),
        ),
        uSplat: { value: this.splat },
        uSize: { value: new THREE.Vector2(lv.w, lv.h) },
        uScale: V4(l => 1 / (l.s * GAUGE)),
        uRough: V4(l => l.rough),
        uWetL: V4(l => l.wet),
        uC0: { value: new THREE.Vector3(...g[0].tint) },
        uC1: { value: new THREE.Vector3(...g[1].tint) },
        uC2: { value: new THREE.Vector3(...g[2].tint) },
        uC3: { value: new THREE.Vector3(...g[3].tint) },
      },
      vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${UNI}${NOISE}${LIGHT}${BUMP}${RIME}
      uniform sampler2D uT0,uT1,uT2,uT3,uB0,uB1,uB2,uB3,uSplat,uInk,uInkG; uniform vec4 uInkR; uniform vec2 uSize; uniform vec4 uScale,uRough,uWetL; uniform vec3 uC0,uC1,uC2,uC3; varying vec3 vW; varying vec3 vN;
      vec2 gx, gy; /* how far the next dot lies: known before anything is skipped */
      vec4 lay(sampler2D t, vec2 p, float s, vec3 c){ vec4 q=textureGrad(t,p,gx*s,gy*s); q.rgb=pow(q.rgb,vec3(2.2))*c; return q; }
      /* lean along x and z, roughness, open sky */
      vec4 rel(sampler2D t, vec2 p, float s){ vec4 q=textureGrad(t,p,gx*s,gy*s); vec2 n=q.xy*2.-1.; return vec4(n/max(sqrt(max(1.-dot(n,n),0.)),.28),q.zw); }
      void main(){
        vec2 p=vW.xz; gx=dFdx(p); gy=dFdy(p); vec4 mac=texture(uGrunge,p*.043), mid=texture(uGrunge,p*.19+.31);
        vec2 sp=p+(vec2(mid.r,mac.r)-.5)*1.3; vec4 s=texture(uSplat,sp/uSize); s.x=max(s.x,0.);
        // two rotated reads of the base layer hide the tile
        vec2 pr=vec2(p.x*.83-p.y*.56,p.x*.56+p.y*.83); float mixr=smoothstep(.46,.56,mac.r+(mid.r-.5)*.25);
        #ifdef INDOOR
        mixr=0.;
        #endif
        // how much of each lies here. A picture that does not show is not fetched: most of the ground is one or two of them
        vec4 w=vec4(clamp(1.-max(s.y,max(s.z,s.w)),0.,1.),s.y,s.z,s.w); bvec4 has=greaterThanEqual(w,vec4(.004)); const vec4 NONE=vec4(0.);
        #ifdef VEIN
        has.x=true;
        #endif
        vec4 a0=NONE, b0=NONE, a1=NONE, b1=NONE, a2=NONE, b2=NONE, a3=NONE, b3=NONE;
        if(has.x){ if(mixr<1.){ a0=lay(uT0,p*uScale.x,uScale.x,uC0); b0=rel(uB0,p*uScale.x,uScale.x); }
        #ifndef INDOOR
        if(mixr>0.){ vec2 hx=gx, hy=gy; gx=vec2(hx.x*.83-hx.y*.56,hx.x*.56+hx.y*.83); gy=vec2(hy.x*.83-hy.y*.56,hy.x*.56+hy.y*.83); float sr=uScale.x*1.07; vec4 b=rel(uB0,pr*sr+.4,sr); b.xy=vec2(.83*b.x+.56*b.y,-.56*b.x+.83*b.y); a0=mix(a0,lay(uT0,pr*sr+.4,sr,uC0),mixr); b0=mix(b0,b,mixr); gx=hx; gy=hy; }
        #endif
        }
        if(has.y){ a1=lay(uT1,p*uScale.y+.13,uScale.y,uC1); b1=rel(uB1,p*uScale.y+.13,uScale.y); }
        if(has.z){ a2=lay(uT2,p*uScale.z+.71,uScale.z,uC2); b2=rel(uB2,p*uScale.z+.71,uScale.z); }
        #ifdef VEIN
        a3=texture(uT3,p*uScale.w); float vg=a3.a*s.w; vec3 vein=pow(a3.rgb,vec3(2.2)); a3=vec4(a0.rgb*.7,.5); b3=b0;
        #else
        if(has.w){ a3=lay(uT3,p*uScale.w+.37,uScale.w,uC3); b3=rel(uB3,p*uScale.w+.37,uScale.w); } float vg=0.; vec3 vein=vec3(0.);
        #endif
        // height-aware blend: the higher material wins at the seam
        vec4 hh=vec4(a0.a,a1.a,a2.a,a3.a)*.55+w; hh+=(mid.g-.5)*vec4(.10,-.05,.08,-.05); float mx=max(max(hh.x*step(.01,w.x),hh.y*step(.01,w.y)),max(hh.z*step(.01,w.z),hh.w*step(.01,w.w))); vec4 k=max(hh-(mx-.09),0.)*step(.004,w); k/=max(dot(k,vec4(1.)),1e-4);
        vec3 alb=a0.rgb*k.x+a1.rgb*k.y+a2.rgb*k.z+a3.rgb*k.w; float h=dot(k,vec4(a0.a,a1.a,a2.a,a3.a)); vec4 rl=b0*k.x+b1*k.y+b2*k.z+b3*k.w; float rough=mix(dot(k,uRough),rl.z,.6); float wetK=dot(k,uWetL)+uWet*.6;
        alb*=.7+.6*mac.r; float slope=1.-vN.y; alb*=1.-.4*smoothstep(.08,.4,slope);
        float hollow=smoothstep(.52,.24,h+(mac.g-.5)*.3)*clamp(wetK,0.,1.); alb*=1.-.5*hollow; rough=mix(rough,.12,hollow*.9);
        // rime: on what stands up first, never in the wet; and just inside the line, ground that has only now thawed
        if(uWarm.w>0.){ float n=mac.r*.5+mid.r*.5, fz=rime(p,n,mid.g)*smoothstep(.2,.85,h*1.05+mid.g*.6-.16); float in1=distance(p,uWarm.xy)-uWarm.z+(n-.5)*1.3, thaw=smoothstep(-1.5,-.25,in1)*(1.-smoothstep(-.12,.2,in1)); alb*=1.-.55*thaw; rough=mix(rough,.3,thaw*.7); alb=mix(alb,RIMEC*(.6+.7*mid.g),fz*.8); rough=mix(rough,.55,fz); }
        // ground ink: blood, scorch, frost, warnings, contact shadows
        vec2 iu=(p-uInkR.xy)*uInkR.zw; vec4 ink=vec4(0.); vec3 ig=vec3(0.); if(iu.x>0.&&iu.y>0.&&iu.x<1.&&iu.y<1.){ ink=texture(uInk,iu); vec4 g=texture(uInkG,iu); ig=g.rgb; float cut=clamp(ink.a*1.25-(1.-h)*.35*(1.-ink.a),0.,1.); alb=alb*(1.-cut)+ink.rgb/max(ink.a,.001)*cut; rough=mix(rough,g.a>.001?g.a:rough,cut); }
        vec3 N0=normalize(vN); vec3 N=normalize(N0+vec3(rl.x,0.,rl.y)*(1.-.85*hollow)*1.15); 
        #ifdef INDOOR
        float edge=0.;
        #else
        vec2 bd=min(p,uSize-p); float edge=1.-smoothstep(1.,9.,min(bd.x,bd.y)); 
        #endif
        vec3 V=normalize(uCam-vW); Surf q=Surf(alb,mix(rl.w*rl.w,1.,.12),N,rough,0.,0.); vec3 c=shade(q,vW,V,p,1.,.04);
        c+=vein*vg*smoothstep(.3,.7,mac.r+mid.g*.3)*(.8+.3*sin(uTime*1.3+mac.r*20.+p.x*.4)); c+=ig*(.65+.6*h); c*=1.-edge;
        gl_FragColor=vec4(c*visAt(p),1.);
      }`,
    });
    this.build();
    this.buildWater();
  }
  private build() {
    const lv = this.lv,
      C = 16,
      w1 = lv.w + 1;
    const H = lv.height;
    const nrm = (x: number, y: number) => {
      const c = (a: number, b: number) => H[Math.max(0, Math.min(lv.w, a)) + Math.max(0, Math.min(lv.h, b)) * w1];
      const n = new THREE.Vector3(c(x - 1, y) - c(x + 1, y), 2, c(x, y - 1) - c(x, y + 1)).normalize();
      return n;
    };
    const buried = (x: number, y: number) => {
      if (!lv.indoor) return false;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!lv.isSolid(x + a, y + b)) return false;
      return true;
    };
    for (let cy = 0; cy < lv.h; cy += C)
      for (let cx = 0; cx < lv.w; cx += C) {
        const nx = Math.min(C, lv.w - cx),
          ny = Math.min(C, lv.h - cy);
        const pos: number[] = [],
          nor: number[] = [],
          idx: number[] = [];
        for (let y = 0; y <= ny; y++)
          for (let x = 0; x <= nx; x++) {
            pos.push(cx + x, H[cx + x + (cy + y) * w1], cy + y);
            const n = nrm(cx + x, cy + y);
            nor.push(n.x, n.y, n.z);
          }
        for (let y = 0; y < ny; y++)
          for (let x = 0; x < nx; x++) {
            if (buried(cx + x, cy + y)) continue;
            const a = x + y * (nx + 1),
              b = a + 1,
              c = a + nx + 1,
              d = c + 1;
            if ((x + y) & 1) idx.push(a, c, b, b, c, d);
            else idx.push(a, c, d, a, d, b);
          }
        if (!idx.length) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setIndex(idx);
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, this.mat);
        m.matrixAutoUpdate = false;
        m.renderOrder = 1;
        // after whatever stands on it, so that nothing is worked out twice
        this.group.add(m);
      }
  }
  private buildWater() {
    const lv = this.lv;
    const pos: number[] = [],
      dep: number[] = [],
      idx: number[] = [];
    const map = new Map<number, number>();
    const lvl = -0.2;
    let any = false;
    const near = (x: number, y: number) => {
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) if (lv.in(x + a, y + b) && lv.water[x + a + (y + b) * lv.w]) return true;
      return false;
    };
    const vert = (x: number, y: number) => {
      const k = x + y * (lv.w + 1);
      let i = map.get(k);
      if (i === undefined) {
        i = dep.length;
        map.set(k, i);
        pos.push(x, lvl, y);
        dep.push(lvl - lv.height[k]);
      }
      return i;
    };
    for (let y = 0; y < lv.h; y++)
      for (let x = 0; x < lv.w; x++) {
        if (!near(x, y)) continue;
        any = true;
        const a = vert(x, y),
          b = vert(x + 1, y),
          c = vert(x, y + 1),
          d = vert(x + 1, y + 1);
        idx.push(a, c, b, b, c, d);
      }
    if (!any) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDep', new THREE.Float32BufferAttribute(dep, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const abbey = lv.style === 'abbey';
    const m = (this.waterMat = new THREE.ShaderMaterial({
      name: 'water',
      defines: { SHADOW_TAPS: Q.shadowTaps },
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...U,
        uDeep: { value: new THREE.Color(abbey ? 0x0a2024 : 0x10160e) },
        uScum: { value: new THREE.Color(abbey ? 0x24403a : 0x3a4522) },
      },
      vertexShader: `attribute float aDep; varying vec3 vW; varying float vD; void main(){ vD=aDep; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${UNI}${NOISE}${LIGHT} varying vec3 vW; varying float vD; uniform vec3 uDeep, uScum; uniform vec4 uRings;
      /* the three rings, going out from a scatter of places (story.ts) */
      vec3 ringing(vec2 p){ vec3 o=vec3(0.); if(uRings.w<=0.) return o; vec2 c0=floor(p/4.6); for(int b=-1;b<=1;b++) for(int a=-1;a<=1;a++){ vec2 c=c0+vec2(a,b), h=fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453), m=(c+.22+h*.56)*4.6, v=p-m; float d=length(v); for(int i=0;i<3;i++){ float t=uRings[i]; if(t<0.) continue; float e=(d-t*3.1)/(.07+.1*t), k=exp(-e*e)*(1.-t)*smoothstep(0.,.05,t); o.xy+=v/max(d,.05)*k*-e; o.z+=k; } } return o*uRings.w; }
      void main(){ vec2 p=vW.xz; float t=uTime; vec2 q=p*.9; float n1=vn(q*1.7+vec2(t*.16,t*.1)), n2=vn(q*3.9-vec2(t*.21,-t*.13)); vec2 g=vec2(vn(q*2.3+vec2(t*.22,3.))-vn(q*2.3+vec2(t*.22+.18,3.)),vn(q*2.3+vec2(7.,t*.2))-vn(q*2.3+vec2(7.18,t*.2)))*.55; vec3 rg=ringing(p); g+=rg.xy*.9; vec3 N=normalize(vec3(g.x,1.,g.y)); float sc=smoothstep(.55,.78,texture(uGrunge,p*.09).r+.2*n1)*.7; float d=smoothstep(0.,.3,vD+(n1-.5)*.05); float foam=smoothstep(.09,.0,abs(vD-.035-.02*sin(t*1.3+p.x*2.+p.y)))*.35;
        vec3 V=normalize(uCam-vW); vec3 alb=mix(uDeep,uScum,sc)*.6; Surf s=Surf(alb+foam*.12,1.,mix(N,vec3(0.,1.,0.),sc*.7),mix(.1,.7,sc),0.,0.); vec3 c=shade(s,vW,V,p,1.,.2); c+=vec3(.20,.27,.27)*rg.z; float fr=pow(1.-max(dot(N,V),0.),4.); c+=(uAmbUp*3.+texture(uLF,lfUV(p+N.xz*3.)).rgb*.6)*fr*(1.-sc); float a=clamp(d*.93+foam*.5,0.,1.); gl_FragColor=vec4(c*visAt(p),a); }`,
    }));
    this.water = new THREE.Mesh(g, m);
    this.water.renderOrder = 2;
    this.group.add(this.water);
  }
  dispose() {
    this.group.traverse(o => {
      (o as THREE.Mesh).geometry?.dispose();
    });
    this.mat.dispose();
    this.waterMat?.dispose();
    this.splat.dispose();
    this.group.removeFromParent();
  }
}
