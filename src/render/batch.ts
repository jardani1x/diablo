import * as THREE from 'three';
import { UNI, NOISE } from './glsl';
import { STATIC_FOCUS, U } from './materials';
import type { Flame } from './dresser';
import { AL, THIN } from './alarm';

/** Cells of the sprite sheet (tools/textures/sprites.py). */
export const SP = {
  soft: 0,
  smoke: 1,
  smoke2: 2,
  wisp: 3,
  flame: 4,
  flame2: 5,
  flame3: 6,
  streak: 7,
  orb: 8,
  chip: 9,
  feather: 10,
  leaf: 11,
  ring: 12,
  ringsoft: 13,
  glint: 14,
  star: 15,
  tear: 16,
  splat: 17,
  splat2: 18,
  splat3: 19,
  smear: 20,
  scorch: 21,
  crack: 22,
  slash: 23,
  claws: 24,
  bone: 25,
  snow: 26,
  shard: 27,
  mist: 28,
  moth: 29,
  web: 30,
  skull: 31,
  rune: 32,
  wave: 36,
  needle: 37,
  gull: 38,
  spiral: 39,
  moon: 40,
  hand: 41,
  rays: 42,
  spark: 43,
  thorn: 44,
  bubble: 45,
  heart: 46,
  eye: 47,
  veil: 48,
  shaft: 49,
  chevron: 50,
  foot: 51,
  lump: 52,
  rock: 53,
  scratch: 54,
  bones: 55,
  fire: 56,
  lens: 60,
  band: 61,
  dash: 62,
  solid: 63,
} as const;
/** How a quad faces: camera, flat on the ground, stretched along its velocity, upright, or a beam from A to B. */
export const MODE = { bill: 0, flat: 1, vel: 2, up: 3, beam: 4 } as const;
const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};

/** One draw call for every sprite in the world. Premultiplied alpha, so smoke and light can share it. */
export class SpriteBatch {
  mesh: THREE.Mesh;
  n = 0;
  private A: Float32Array[];
  private at: THREE.InstancedBufferAttribute[];
  private geo: THREE.InstancedBufferGeometry;
  constructor(
    tex: THREE.Texture,
    readonly max = 5000,
  ) {
    const g = (this.geo = quad());
    this.at = [0, 1, 2, 3].map(i => {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      b.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('i' + i, b);
      return b;
    });
    this.A = this.at.map(b => b.array as Float32Array);
    const m = new THREE.ShaderMaterial({
      name: 'sprites',
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      side: THREE.DoubleSide,
      uniforms: { ...U, ...AL, uS: { value: tex } },
      vertexShader: `${UNI} attribute vec4 i0,i1,i2,i3; varying vec2 vU; varying vec4 vC; varying float vA; varying float vS; varying vec4 vW;
      void main(){ vec3 c=i0.xyz; float s=i0.w; vec4 col=i1; float kp=step(7.5,i3.w), mw=i3.w-8.*kp; float mode=floor(mw+.001); float lit=fract(mw+.001)*2.; float r=i2.y; vec2 q=position.xy; float cr=cos(r), sr=sin(r); vec2 p=vec2(q.x*cr-q.y*sr,q.x*sr+q.y*cr); vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec3 w; float asp=i2.w; vec3 d=i3.xyz;
        if(mode<.5) w=c+(R*p.x*asp+Up*p.y)*s; else if(mode<1.5){ vec2 k=vec2(q.x*asp,q.y); p=vec2(k.x*cr+k.y*sr,-k.x*sr+k.y*cr); w=c+vec3(p.x,0.,-p.y)*s; }
        else if(mode<2.5){ float l=length(d); vec3 t=l>1e-4?d/l:Up; vec3 V=normalize(uCam-c); vec3 n=normalize(cross(t,V)); w=c+(t*q.x*(1.+l*asp)+n*q.y)*s; }
        else if(mode<3.5){ vec3 u2=normalize(vec3(0.,.8,0.)+Up*.35); w=c+(R*p.x*asp+u2*p.y)*s; } else { vec3 V=normalize(uCam-(c+d*.5)); vec3 n=normalize(cross(d,V)); w=c+d*(q.x*.5+.5)+n*q.y*s; q.x*=asp; }
        vec2 lu=(c.xz-uRect.xy)*uRect.zw; if(lit>.01){ vec3 L=textureLod(uLF,lu,0.).rgb*.75+uAmbUp*1.5+uAmbDn+uKeyCol*(uKeySpot>.5?.12*clamp(1.-length(uKeyPos.xz-c.xz)/uKeyRange,0.,1.):.32); col.rgb*=mix(vec3(1.),L,lit); }
        col.rgb=mix(col.rgb,pow(max(col.rgb,0.),vec3(1.6))*.42,i2.z); col.rgb*=mix(uMinVis,1.,textureLod(uVis,lu,0.).r); float cell=i2.x; vec2 cc=vec2(mod(cell,8.),floor(cell/8.)); vec2 uq=mode>1.5&&mode<2.5?vec2(q.x*cr-q.y*sr,q.x*sr+q.y*cr):q; vU=(cc+vec2(uq.x*.5+.5,.5-uq.y*.5)*.98+.01)/8.; vC=col; vA=i2.z; vW=vec4(w,kp); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform sampler2D uS; uniform vec3 uCam; varying vec2 vU; varying vec4 vC; varying float vA; varying vec4 vW; ${THIN} void main(){ vec4 q=texture2D(uS,vU); float a=q.a*vC.a*(vW.w>.5?1.:thinned(vW.xyz,uCam)); if(a<.003) discard; gl_FragColor=vec4(vC.rgb*q.r*a,a*(1.-vA)); }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }
  begin() {
    this.n = 0;
  }
  /** Set while the enemy's own things are drawn: they are not thinned over marked ground (alarm.ts). Whatever lives on by itself remembers it. */
  keep = false;
  /** add: 0 = paint, 1 = light. lit: how much the world's light colours it. */
  put(
    x: number,
    y: number,
    z: number,
    s: number,
    sp: number,
    r: number,
    g: number,
    b: number,
    a: number,
    rot = 0,
    add = 0,
    mode = 0,
    asp = 1,
    dx = 0,
    dy = 0,
    dz = 0,
    lit = 0,
  ) {
    if (this.n >= this.max || a <= 0.002) return;
    const i = this.n++ * 4;
    const [A, B, C, D] = this.A;
    A[i] = x;
    A[i + 1] = y;
    A[i + 2] = z;
    A[i + 3] = s;
    B[i] = r;
    B[i + 1] = g;
    B[i + 2] = b;
    B[i + 3] = a;
    C[i] = sp;
    C[i + 1] = rot;
    C[i + 2] = add;
    C[i + 3] = asp;
    D[i] = dx;
    D[i + 1] = dy;
    D[i + 2] = dz;
    D[i + 3] = mode + Math.min(0.98, lit) * 0.5 + (this.keep ? 8 : 0);
  }
  beam(
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    w: number,
    sp: number,
    r: number,
    g: number,
    b: number,
    a: number,
    add = 1,
    span = 1,
  ) {
    this.put(x, y, z, w, sp, r, g, b, a, 0, add, MODE.beam, span, X - x, Y - y, Z - z);
  }
  end() {
    for (const b of this.at) {
      b.clearUpdateRanges();
      b.addUpdateRange(0, this.n * 4);
      b.needsUpdate = true;
    }
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
  }
}

export interface PSpec {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  life: number;
  s: number;
  s1?: number;
  c: [number, number, number];
  c1?: [number, number, number];
  a?: number;
  sp: number;
  n?: number;
  rot?: number;
  vr?: number;
  g?: number;
  drag?: number;
  add?: number;
  mode?: number;
  asp?: number;
  lit?: number;
  floor?: number;
  fi?: number;
  fo?: number;
  delay?: number;
  turb?: number;
  ax?: number;
  az?: number;
}
const F = 32;
/** CPU particles in one flat array. Sorting is not needed: smoke is drawn first by spawning order and light is additive. */
export class Particles {
  private d: Float32Array;
  n = 0;
  constructor(readonly max = 3600) {
    this.d = new Float32Array(max * F);
  }
  add(p: PSpec) {
    let i = this.n;
    if (i >= this.max) {
      i = (Math.random() * this.max) | 0;
    } else this.n++;
    const o = i * F,
      d = this.d;
    d[o] = p.x;
    d[o + 1] = p.y;
    d[o + 2] = p.z;
    d[o + 3] = p.vx ?? 0;
    d[o + 4] = p.vy ?? 0;
    d[o + 5] = p.vz ?? 0;
    d[o + 6] = -(p.delay ?? 0);
    d[o + 7] = p.life;
    d[o + 8] = p.s;
    d[o + 9] = p.s1 ?? p.s;
    const c1 = p.c1 ?? p.c;
    d[o + 10] = p.c[0];
    d[o + 11] = p.c[1];
    d[o + 12] = p.c[2];
    d[o + 13] = c1[0];
    d[o + 14] = c1[1];
    d[o + 15] = c1[2];
    d[o + 16] = p.a ?? 1;
    d[o + 17] = p.sp;
    d[o + 18] = p.n ?? 1;
    d[o + 19] = p.rot ?? 0;
    d[o + 20] = p.vr ?? 0;
    d[o + 21] = p.g ?? 0;
    d[o + 22] = p.drag ?? 0;
    d[o + 23] = p.add ?? 0;
    d[o + 24] = p.mode ?? 0;
    d[o + 25] = p.asp ?? 1;
    d[o + 26] = p.lit ?? 0;
    d[o + 27] = p.floor ?? -1e3;
    d[o + 28] = p.fi ?? 0.08;
    d[o + 29] = p.fo ?? 0.55;
    d[o + 30] = p.turb ?? 0;
    d[o + 31] = Math.random() * 100;
  }
  step(dt: number, out: SpriteBatch, wx = 0, wz = 0) {
    const d = this.d;
    for (let i = 0; i < this.n; i++) {
      const o = i * F;
      const t = (d[o + 6] += dt);
      if (t < 0) continue;
      const L = d[o + 7];
      if (t >= L) {
        this.n--;
        if (i < this.n) d.copyWithin(o, this.n * F, this.n * F + F);
        i--;
        continue;
      }
      const k = t / L;
      const dr = Math.exp(-d[o + 22] * dt);
      d[o + 3] *= dr;
      d[o + 5] *= dr;
      d[o + 4] = d[o + 4] * dr - d[o + 21] * dt;
      const tb = d[o + 30];
      if (tb) {
        const s = d[o + 31];
        d[o + 3] += Math.sin(t * 5.1 + s) * tb * dt;
        d[o + 5] += Math.cos(t * 4.3 + s * 1.7) * tb * dt;
        d[o + 4] += Math.sin(t * 3.7 + s * 2.3) * tb * 0.4 * dt;
      }
      d[o] += (d[o + 3] + wx * tb * 0.3) * dt;
      d[o + 1] += d[o + 4] * dt;
      d[o + 2] += (d[o + 5] + wz * tb * 0.3) * dt;
      const fl = d[o + 27];
      if (fl > -900 && d[o + 1] < fl) {
        d[o + 1] = fl;
        if (d[o + 4] < -1.2) {
          d[o + 4] *= -0.32;
          d[o + 3] *= 0.55;
          d[o + 5] *= 0.55;
          d[o + 20] *= 0.5;
        } else {
          d[o + 4] = 0;
          d[o + 3] = d[o + 5] = 0;
          d[o + 20] = 0;
          d[o + 21] = 0;
        }
      }
      d[o + 19] += d[o + 20] * dt;
      const fi = d[o + 28],
        fo = d[o + 29];
      const al = d[o + 16] * (k < fi ? k / fi : k > 1 - fo ? (1 - k) / fo : 1);
      const s = d[o + 8] + (d[o + 9] - d[o + 8]) * (1 - (1 - k) * (1 - k));
      const fr = d[o + 18] > 1 ? Math.min(d[o + 18] - 1, Math.floor(k * d[o + 18])) : 0;
      out.put(
        d[o],
        d[o + 1],
        d[o + 2],
        s,
        d[o + 17] + fr,
        d[o + 10] + (d[o + 13] - d[o + 10]) * k,
        d[o + 11] + (d[o + 14] - d[o + 11]) * k,
        d[o + 12] + (d[o + 15] - d[o + 12]) * k,
        al,
        d[o + 19],
        d[o + 23],
        d[o + 24],
        d[o + 25],
        d[o + 3],
        d[o + 4],
        d[o + 5],
        d[o + 26],
      );
    }
  }
  clear() {
    this.n = 0;
  }
}

/** Candles and fires. The whole flame is computed in the shader. A fire that belongs to the place opens in front of the hero, as walls do; one that burns anybody does not. */
export class Flames {
  mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private a: THREE.InstancedBufferAttribute;
  private b: THREE.InstancedBufferAttribute;
  max = 512;
  constructor() {
    const g = (this.geo = quad());
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4);
    this.a.setUsage(THREE.DynamicDrawUsage);
    this.b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('i0', this.a);
    g.setAttribute('i1', this.b);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        name: 'flames',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        uniforms: { ...U, ...AL, uFocus: { value: STATIC_FOCUS } },
        vertexShader:
          `${UNI} uniform float uDip; attribute vec4 i0,i1; varying vec3 vW; varying vec2 vP; varying vec4 vI; varying float vV; void main(){ vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec3 u=normalize(vec3(0.,.75,0.)+Up*.5); float s=i0.w; vP=position.xy*1.5+vec2(0.,.55); vI=i1; s*=1.-.5*uDip; vec3 w=i0.xyz+(R*vP.x+u*vP.y)*s*(i1.y>.5?1.:1.15)+normalize(uCam-i0.xyz)*.06; vV=mix(uMinVis,1.,textureLod(uVis,lfUVv(i0.xz),0.).r)*(1.-.55*uDip); vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`.replace(
            'void main',
            'vec2 lfUVv(vec2 p){ return (p-uRect.xy)*uRect.zw; } void main',
          ),
        fragmentShader: `${UNI}${NOISE}${THIN} uniform vec4 uFocus; varying vec3 vW; varying vec2 vP; varying vec4 vI; varying float vV;
      vec3 ramp(float h){ return vI.z<.5 ? mix(mix(vec3(.3,.02,.0),vec3(1.25,.2,.015),smoothstep(0.,.5,h)),vec3(2.1,1.02,.2),smoothstep(.45,1.,h)) : vI.z<1.5 ? mix(vec3(.05,.35,.3),vec3(.9,2.2,1.7),h) : mix(vec3(.2,.1,.5),vec3(1.4,1.1,2.4),h); }
      void main(){ float t=uTime*(vI.y>.5?1.:1.25)+vI.x*40.; vec2 p=vP; float y=p.y; float glow=exp(-dot(p-vec2(0.,.35),p-vec2(0.,.35))*(vI.y>.5?2.6:3.4)); vec3 c=ramp(.55)*glow*(vI.y>.5?.16:.2)*(.85+.15*sin(t*9.)); float a=0.;
        if(vI.y>.5){ float n=fb(vec2(p.x*2.3,y*1.7-t*2.3)+vI.x*9.); float n2=vn(vec2(p.x*4.6+3.,y*3.4-t*3.6)); float x=p.x+(n-.47)*1.15*smoothstep(-.1,1.2,y); float w=.52*sqrt(clamp((y+.32)*3.,0.,1.))*pow(clamp(1.-(y+.2)/2.05,0.,1.),.8); float d=abs(x)/max(w,1e-3); float h=clamp((1.-d)*1.5-.55*smoothstep(.2,1.7,y)*(.4+n2),0.,1.)*step(-.32,y); a=smoothstep(.02,.3,h); c+=ramp(clamp(h*1.15+.12-y*.12,0.,1.))*a; a*=.75; }
        else { float sw=sin(t*2.3)*.1+sin(t*5.7)*.05; float x=p.x-sw*y*y; float yy=y*.62+.02; float w=.24*sqrt(clamp(yy*5.,0.,1.))*pow(clamp(1.-yy,0.,1.),.85); float d=abs(x)/max(w,1e-3); float h=smoothstep(1.05,.35,d)*step(0.,yy)*step(yy,1.); c+=mix(vec3(1.5,.4,.07),vec3(2.4,1.55,.62),smoothstep(.2,.9,h))*h*(.55+.6*yy); a=h*.8; if(vI.z>.5) c=c.bgr*vec3(.6,1.,1.1); }
        float th=vI.w>.5?1.:thinned(vW,uCam);
        if(vI.w>1.5){ vec3 d=vW-uCam, f=uFocus.xyz-uCam; float fl=length(f), t=dot(d,f/fl), r=length(d-f/fl*t); th*=1.-.86*smoothstep(uFocus.w*1.25,uFocus.w*.6,r)*step(t,fl-.4); } gl_FragColor=vec4(c*vV*th,a*th); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
  }
  update(list: Flame[], extra: Flame[] = []) {
    const A = this.a.array as Float32Array,
      B = this.b.array as Float32Array;
    let n = 0;
    for (const l of [list, extra])
      for (const f of l) {
        if (n >= this.max) break;
        const i = n++ * 4;
        A[i] = f.x;
        A[i + 1] = f.y;
        A[i + 2] = f.z;
        A[i + 3] = f.s * (f.fire ? 1.25 : 1.9);
        B[i] = f.seed;
        B[i + 1] = f.fire ? 1 : 0;
        B[i + 2] = f.c;
        B[i + 3] = f.own ? 0 : f.gives || (l === list && f.fire) ? 2 : 1;
      }
    for (const b of [this.a, this.b]) {
      b.clearUpdateRanges();
      b.addUpdateRange(0, n * 4);
      b.needsUpdate = true;
    }
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
  }
}
