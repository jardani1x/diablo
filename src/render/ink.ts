import * as THREE from 'three';
import { NOISE } from './glsl';
import type { Assets } from './assets';

/** Ground ink: everything that lies *on* the ground (blood, scorch, frost, warnings, contact shadows, holy circles) is
 *  drawn top-down into a scrolling texture that the terrain shader reads. It follows every bump and is lit like dirt. */
export interface Mark {
  x: number;
  y: number;
  r: number;
  a: number;
  /** sprite index, or a procedural shape (>= 64) */ s: number;
  col: [number, number, number];
  /** opacity of the stain */ k: number;
  /** glow colour */ g: [number, number, number];
  /** how much of the middle is left out, for a warning */ hole: number;
  /** shape parameter */ p: number;
  sx: number;
}
export const SHAPE = {
  disc: 64,
  ring: 65,
  warn: 66,
  beam: 67,
  runes: 68,
  cracks: 69,
  roots: 70,
  frost: 71,
  shadow: 72,
  ripple: 73,
  spiral: 74,
  sun: 75,
  pool: 76,
} as const;
const MAX = 1200;
export class GroundInk {
  size = 30;
  res: number;
  rt: THREE.WebGLRenderTarget;
  uniforms: { uInk: THREE.IUniform; uInkG: THREE.IUniform; uInkR: THREE.IUniform<THREE.Vector4> };
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private a: THREE.InstancedBufferAttribute[];
  private geo: THREE.InstancedBufferGeometry;
  private n = 0;
  private mat: THREE.ShaderMaterial;
  constructor(assets: Assets, res = 1280) {
    this.res = res;
    const o = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      generateMipmaps: false,
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
    };
    this.rt = new THREE.WebGLRenderTarget(res, res, { ...o, count: 2 });
    this.uniforms = {
      uInk: { value: this.rt.textures[0] },
      uInkG: { value: this.rt.textures[1] },
      uInkR: { value: new THREE.Vector4() },
    };
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = [0, 1, 2, 3].map(i => {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
      b.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('i' + i, b);
      return b;
    });
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquation: THREE.AddEquation,
      uniforms: { uR: this.uniforms.uInkR, uS: { value: assets.sprites }, uTime: { value: 0 } },
      vertexShader: `in vec4 i0,i1,i2,i3; uniform vec4 uR; out vec2 vU; out vec2 vL; flat out vec4 v1,v2,v3; flat out float vR; void main(){ v1=i1; v2=i2; v3=i3; vR=i0.z; float c=cos(i0.w), s=sin(i0.w); vec2 q=position.xy*vec2(i0.z*i3.w,i0.z); vU=position.xy; vL=q; vec2 w=i0.xy+vec2(q.x*c+q.y*s,-q.x*s+q.y*c); gl_Position=vec4((w-uR.xy)*uR.zw*2.-1.,0.,1.); }`,
      fragmentShader: `precision highp float; in vec2 vU; in vec2 vL; flat in vec4 v1,v2,v3; flat in float vR; uniform sampler2D uS; uniform float uTime; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; ${NOISE}
      // v1: rgb stain, opacity; v2: rgb glow, the part left out in the middle; v3: sprite, param, seed, aspect
      float ring(float d,float r,float w){ return smoothstep(w,0.,abs(d-r)); }
      void main(){ int s=int(v3.x+.5); float a=0., g=0.; float d=length(vU), t=v3.y; float px=.022/max(vR,.05); vec2 w=vL+v3.z*17.;
        if(s<64){ vec2 c=vec2(float(s&7),float(s>>3)); vec4 q=textureLod(uS,(c+clamp(vU*.5+.5,.02,.98))/8.,0.); a=q.a; g=q.a*q.r; }
        else if(s==64){ float q=clamp(1.-d*d,0.,1.); a=q*q; g=a; }
        else if(s==65){ a=ring(d,.96,.03+px); g=a; }
        else if(s==66){ float hole=v2.w, on=step(hole,d); t=mix(hole,1.,t); float e=ring(d,.965,.02+px*1.5); float f=smoothstep(t+.02,t-.02,d); float n=fb(w*2.2+uTime*.2); a=.55*step(d,1.)*(.35+.5*f)*on; g=(e+on*f*(.2+.55*n*n)+on*ring(d,t,.03)*.9*step(.02,t))*step(d,1.02); }
        else if(s==67){ vec2 q=abs(vU); float e=max(smoothstep(px*2.+.02,0.,abs(q.x-.97)),0.); float f=step(vU.y*.5+.5,t); a=.5*step(q.x,1.)*(.3+.6*f); g=e+f*(.25+.5*fb(w*2.+vec2(0.,-uTime*2.)))+smoothstep(.03,0.,abs(vU.y*.5+.5-t)); }
        else if(s==68){ float an=atan(vU.y,vU.x); float seg=floor((an+3.1416+uTime*.12)/6.2832*18.); float f1=fract((an+3.1416+uTime*.12)/6.2832*18.); float gl=step(.18,f1)*step(f1,.82)*step(.79,d)*step(d,.9); float bars=step(.45,fract(h12(vec2(seg,floor((d-.79)*32.)))*7.+f1*2.)); g=ring(d,.96,.018+px)+ring(d,.74,.014+px)+gl*bars*.8; float st=0.; for(int i=0;i<4;i++){ float b=float(i)*.7854+uTime*.05; vec2 n=vec2(cos(b),sin(b)); st+=smoothstep(.02+px,0.,abs(abs(dot(vU,n))-.52))*step(d,.74); } g+=st*.45; g+=.14*step(d,.96); a=g*.3; }
        else if(s==69){ float n=fb(w*1.3)*2.4; float an=atan(vU.y,vU.x)+n*.5; float r=abs(fract(an/6.2832*7.+.5*vn(w*1.5))-.5)*d*2.2; float c=smoothstep(.13+px*3.,.02,r)*smoothstep(1.,.55,d+.2*n*.4); a=max(c*.95,smoothstep(1.,.2,d)*.35); g=smoothstep(.06+px*2.,.0,r)*smoothstep(1.,.5,d); }
        else if(s==70){ vec2 q=w*1.1; q+=vec2(vn(q*1.6+3.),vn(q*1.6+9.))*1.3; float r=min(abs(fract(q.x)-.5),abs(fract(q.y+q.x*.4)-.5)); float c=smoothstep(.12,.03,r)*smoothstep(1.,.7,d); a=c; g=smoothstep(.05,.0,r)*smoothstep(1.,.7,d); }
        else if(s==71){ float n=fb(w*2.4); vec2 q=w*3.; float f=0.; for(int i=0;i<3;i++){ float b=float(i)*1.047+n*1.2; f=max(f,smoothstep(.14,.0,abs(fract(dot(q,vec2(cos(b),sin(b))))-.5))); } float m=smoothstep(1.,.5,d+n*.35-.15); a=m*(.55+.4*f); g=m*f*.5; }
        else if(s==72){ float q=clamp(1.-d,0.,1.); a=q*q*(3.-2.*q); }
        else if(s==73){ g=ring(d,t,.05+px)*(1.-t); a=g*.2; }
        else if(s==74){ float an=atan(vU.y,vU.x)/6.2832; float sp=abs(fract(d*3.6-an-uTime*.08)-.5); g=smoothstep(.17+px*2.,.06,sp)*smoothstep(1.,.86,d)*smoothstep(.02,.1,d); a=g*.4; }
        else if(s==75){ float an=atan(vU.y,vU.x); float ray=pow(abs(cos(an*8.)),14.)*step(.42,d)*smoothstep(1.,.5,d); g=ring(d,.4,.02+px)+ray+.22*smoothstep(1.,0.,d)+ring(d,.97,.02+px); a=g*.25; }
        else { float n=fb(w*1.7+uTime*.12); float m=smoothstep(1.,.74,d+(n-.5)*.4); float b=smoothstep(.62,.7,vn(w*4.+vec2(0.,uTime*.5))); a=m*.9; g=m*(.25+.8*n*n+b*.5); }
        a*=v1.a; o0=vec4(v1.rgb*a,a); o1=vec4(pow(max(v2.rgb,0.),vec3(1.4))*.72*g,s==76?a:0.); } // pools lie over one another; everything else shines together`,
    });
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }
  begin() {
    this.n = 0;
  }
  add(
    x: number,
    y: number,
    r: number,
    a: number,
    s: number,
    cr: number,
    cg: number,
    cb: number,
    k: number,
    gr = 0,
    gg = 0,
    gb = 0,
    p = 0,
    seed = 0,
    aspect = 1,
    hole = 0,
  ) {
    if (this.n >= MAX) return;
    const R = this.uniforms.uInkR.value;
    const q = r * Math.max(1, aspect);
    if (x + q < R.x || y + q < R.y || x - q > R.x + this.size || y - q > R.y + this.size) return;
    const i = this.n++ * 4;
    const [A, B, C, D] = this.a.map(b => b.array as Float32Array);
    A[i] = x;
    A[i + 1] = y;
    A[i + 2] = r;
    A[i + 3] = a;
    B[i] = cr;
    B[i + 1] = cg;
    B[i + 2] = cb;
    B[i + 3] = k;
    C[i] = gr;
    C[i + 1] = gg;
    C[i + 2] = gb;
    C[i + 3] = hole;
    D[i] = s;
    D[i + 1] = p;
    D[i + 2] = seed;
    D[i + 3] = aspect;
  }
  center(x: number, y: number) {
    const t = this.size / this.res;
    this.uniforms.uInkR.value.set(
      Math.floor((x - this.size / 2) / t) * t,
      Math.floor((y - this.size / 2) / t) * t,
      1 / this.size,
      1 / this.size,
    );
  }
  render(r: THREE.WebGLRenderer, time: number) {
    this.mat.uniforms.uTime.value = time;
    for (const b of this.a) {
      b.clearUpdateRanges();
      b.addUpdateRange(0, this.n * 4);
      b.needsUpdate = true;
    }
    this.geo.instanceCount = this.n;
    const old = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    r.setClearColor(0, 0);
    r.clear(true, false, false);
    if (this.n) r.render(this.scene, this.cam);
    r.setRenderTarget(old);
  }
}
