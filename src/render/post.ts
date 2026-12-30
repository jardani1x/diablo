import * as THREE from 'three';
import { NOISE } from './glsl';

const FS = `out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export class Pass {
  scene = new THREE.Scene();
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  mat: THREE.ShaderMaterial;
  constructor(
    fragment: string,
    uniforms: Record<string, THREE.IUniform>,
    defines: Record<string, string | number> = {},
  ) {
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms,
      defines,
      vertexShader: FS,
      fragmentShader: `precision highp float; in vec2 vUv; out vec4 o; ${fragment}`,
      depthTest: false,
      depthWrite: false,
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }
  draw(r: THREE.WebGLRenderer, t: THREE.WebGLRenderTarget | null) {
    r.setRenderTarget(t);
    r.render(this.scene, this.cam);
  }
}

export interface Look {
  exposure: number;
  sat: number;
  contrast: number;
  tint: THREE.Color;
  shadowTint: THREE.Color;
  vignette: number;
  fogCol: THREE.Color;
  fogDen: number;
  fogH: number;
  hatch: number;
  ink: number;
  bloom: number;
  grain: number;
}
export const defaultLook = (): Look => ({
  exposure: 1.25,
  sat: 0.86,
  contrast: 1.06,
  tint: new THREE.Color(1.02, 1, 0.95),
  shadowTint: new THREE.Color(0.9, 0.98, 1.12),
  vignette: 0.85,
  fogCol: new THREE.Color(0.05, 0.07, 0.1),
  fogDen: 0.5,
  fogH: 1.1,
  hatch: 0,
  ink: 0,
  bloom: 0.42,
  grain: 0.022,
});

export class Post {
  scene!: THREE.WebGLRenderTarget;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private pDown: Pass;
  private pUp: Pass;
  private pAo: Pass;
  private pAa: Pass;
  ao!: THREE.WebGLRenderTarget;
  private ldr: THREE.WebGLRenderTarget | null = null;
  /** Darkens where things meet. */
  contact = true;
  comp: Pass;
  w = 0;
  h = 0;
  levels = 5;
  samples = 0;
  constructor() {
    this.pDown = new Pass(
      `uniform sampler2D t; uniform vec2 px; uniform float first; vec3 S(vec2 u){ vec3 c=texture(t,u).rgb; if(first>.5){ c=mix(vec3(0.),c,vec3(equal(c,c))); c=clamp(c,0.,24.); c/=1.+max(c.r,max(c.g,c.b))*.09; } return c; } void main(){ vec3 a=S(vUv)*4.; a+=S(vUv+px*vec2(-1,-1))+S(vUv+px*vec2(1,-1))+S(vUv+px*vec2(-1,1))+S(vUv+px*vec2(1,1)); a/=8.; if(first>.5){ float l=max(a.r,max(a.g,a.b)); a*=smoothstep(.55,1.6,l); a=min(a,vec3(12.)); } o=vec4(a,1.); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } },
    );
    this.pUp = new Pass(
      `uniform sampler2D t, b; uniform vec2 px; void main(){ vec3 a=texture(b,vUv+px*vec2(-1,0)).rgb+texture(b,vUv+px*vec2(1,0)).rgb+texture(b,vUv+px*vec2(0,-1)).rgb+texture(b,vUv+px*vec2(0,1)).rgb; a=a*2.+texture(b,vUv+px*vec2(-1,-1)).rgb+texture(b,vUv+px*vec2(1,-1)).rgb+texture(b,vUv+px*vec2(-1,1)).rgb+texture(b,vUv+px*vec2(1,1)).rgb; o=vec4(texture(t,vUv).rgb+a/12.*.9,1.); }`,
      { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } },
    );
    // what stands close by keeps the light of the sky out: eleven looks round each point, on half the pixels
    this.pAo = new Pass(
      `uniform sampler2D tD; uniform mat4 uInvVP; uniform vec3 uCam; uniform vec2 px; uniform float uPr;
      vec3 W(vec2 u){ vec4 c=uInvVP*vec4(u*2.-1.,texture(tD,u).r*2.-1.,1.); return c.xyz/c.w; }
      void main(){ vec3 P=W(vUv); vec3 a=W(vUv+vec2(px.x,0.))-P, b=P-W(vUv-vec2(px.x,0.)), c=W(vUv+vec2(0.,px.y))-P, d=P-W(vUv-vec2(0.,px.y)); vec3 dx=dot(a,a)<dot(b,b)?a:b, dy=dot(c,c)<dot(d,d)?c:d; vec3 N=normalize(cross(dx,dy)); float z=length(P-uCam); N*=sign(dot(N,uCam-P));
        ivec2 q=ivec2(gl_FragCoord.xy)&3; float r0=float((q.x*4+q.y*7+((q.x^q.y)<<1))&15)/16.; float R=.62, s=0.; vec2 k=vec2(px.x/px.y,1.)*R*uPr/z;
        for(int i=0;i<11;i++){ float f=(float(i)+r0+.3)/11.3, t=(float(i)+r0)*2.39996+r0*6.2831; vec3 v=W(vUv+vec2(cos(t),sin(t))*f*k)-P; float l=dot(v,v); s+=max(0.,dot(v,N)-.018*z*.05-.012)/(l+.03)*max(0.,1.-l/(R*R*1.6)); }
        o=vec4(vec3(clamp(1.-s*.17,0.,1.)),1.); }`,
      {
        tD: { value: null },
        uInvVP: { value: new THREE.Matrix4() },
        uCam: { value: new THREE.Vector3() },
        px: { value: new THREE.Vector2() },
        uPr: { value: 1 },
      },
    );
    // smooths the stairs on edges when the picture is drawn without several samples a pixel, and gives back a little bite
    this.pAa = new Pass(
      `uniform sampler2D t; uniform vec2 px; uniform float uGr, uT; float L(vec3 c){ return dot(c,vec3(.3,.59,.11)); } float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 m=texture(t,vUv).rgb; float a=L(texture(t,vUv+px*vec2(-1,-1)).rgb), b=L(texture(t,vUv+px*vec2(1,-1)).rgb), c=L(texture(t,vUv+px*vec2(-1,1)).rgb), d=L(texture(t,vUv+px*vec2(1,1)).rgb), l=L(m); float lo=min(l,min(min(a,b),min(c,d))), hi=max(l,max(max(a,b),max(c,d))); vec3 r=m;
        if(hi-lo>max(.035,hi*.12)){ vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float q=1./(min(abs(g.x),abs(g.y))+max((a+b+c+d)*.03,.0078)); g=clamp(g*q,-8.,8.)*px; vec3 A=.5*(texture(t,vUv+g*(1./3.-.5)).rgb+texture(t,vUv+g*(2./3.-.5)).rgb), B=A*.5+.25*(texture(t,vUv-g*.5).rgb+texture(t,vUv+g*.5).rgb); float k=L(B); r=k<lo||k>hi?A:B; }
        else r=clamp(m+(m-.25*(texture(t,vUv+vec2(px.x,0.)).rgb+texture(t,vUv-vec2(px.x,0.)).rgb+texture(t,vUv+vec2(0.,px.y)).rgb+texture(t,vUv-vec2(0.,px.y)).rgb))*.35,0.,1.); o=vec4(r,1.); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, uGr: { value: 0 }, uT: { value: 0 } },
    );
    this.comp = new Pass(
      `${NOISE}
      uniform sampler2D tS, tB, tD, tLF, tVis, tAO; uniform float uAO; uniform vec2 uAp; uniform vec4 uRect; uniform mat4 uInvVP; uniform vec3 uCam; uniform vec2 uPx; uniform float uTime, uExp, uSat, uCon, uVig, uFogD, uFogH, uHatch, uInk, uBloom, uGrain, uNear, uFar, uMinVis, uHurt, uDawn, uGray, uFade, uFlash; uniform vec3 uTint, uShT, uFogC; uniform vec2 uPan; uniform float uRetro;
      float lin(float d){ float z=d*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
      vec3 world(vec2 u, float d){ vec4 c=uInvVP*vec4(u*2.-1.,d*2.-1.,1.); return c.xyz/c.w; }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){
        vec2 uv=vUv; vec2 ts=vec2(textureSize(tS,0)); if(uRetro>.5){ vec2 q=vec2(640.*uPx.y/uPx.x,640.); q=vec2(floor(480.*uPx.y/uPx.x),480.); uv=(floor(uv*q)+.5)/q; }
        vec3 c=max(texture(tS,uv).rgb,0.); float d0=texture(tD,uv).r; float z0=lin(d0);
        // ink: silhouettes from depth curvature
        vec2 e=1.15/ts; if(uRetro>.5) e=vec2(1./640.,1./480.); float zl=lin(texture(tD,uv-vec2(e.x,0.)).r), zr=lin(texture(tD,uv+vec2(e.x,0.)).r), zu=lin(texture(tD,uv+vec2(0.,e.y)).r), zd=lin(texture(tD,uv-vec2(0.,e.y)).r);
        float lap=abs(zl+zr-2.*z0)+abs(zu+zd-2.*z0); float ink=smoothstep(.16,.62,lap)*uInk; c*=1.-ink*.85;
        if(uAO>0.){ float a=.25*(texture(tAO,uv+uAp*vec2(-1,-1)).r+texture(tAO,uv+uAp*vec2(1,-1)).r+texture(tAO,uv+uAp*vec2(-1,1)).r+texture(tAO,uv+uAp*vec2(1,1)).r); c*=mix(1.,a*a*.35+a*.65,uAO*(1.-smoothstep(1.2,4.,dot(c,vec3(.33))))); }
        // lit ground fog: march the slab between y=0 and fogH, sampling the light field
        vec3 W=world(uv,d0); vec3 V=W-uCam; float len=length(V); vec3 rd=V/len; if(uFogD>0.){ float iy=1./(abs(rd.y)<1e-4?1e-4:rd.y); float fa=(uFogH-uCam.y)*iy, fb0=(-.1-uCam.y)*iy; float tA=max(0.,min(fa,fb0)); float tB1=min(len,max(fa,fb0)); if(tB1>tA){ float seg=(tB1-tA)/float(FOG_STEPS); float j=h12(gl_FragCoord.xy+fract(uTime)*61.); float T=1.; vec3 acc=vec3(0.); for(int i=0;i<FOG_STEPS;i++){ vec3 p=uCam+rd*(tA+seg*(float(i)+j)); float hh=clamp(1.-p.y/uFogH,0.,1.); float n=fb(p.xz*.42+vec2(uTime*.05,uTime*.021)+p.y*.6); float n2=vn(p.xz*.13-uTime*.02); float dn=uFogD*hh*smoothstep(.28,.85,n*.75+n2*.45)*seg; vec2 lu=(p.xz-uRect.xy)*uRect.zw; vec3 li=texture(tLF,lu).rgb*.2+uFogC; float v=mix(uMinVis,1.,texture(tVis,lu).r); float a=1.-exp(-dn); acc+=T*a*li*v; T*=1.-a; } c=c*T+acc; } }
        vec3 bl=texture(tB,uv).rgb; c+=bl*uBloom; c*=uExp;
        c=mix(c,c*vec3(1.25,.55,.45),uHurt*smoothstep(.2,.8,length(vUv-.5))); 
        // grade
        float l=dot(c,vec3(.25,.6,.15)); c=mix(vec3(l),c,uSat*(1.-uGray)); c*=mix(uShT,uTint,smoothstep(0.,.35,l)); { float m=max(c.r,max(c.g,c.b)); vec3 hp=c/max(m,1e-4)*aces(vec3(m)).r; c=mix(aces(c),hp,.22*smoothstep(.7,2.6,m)); } c=pow(c,vec3(1./2.2)); c=clamp((c-.5)*uCon+.5,0.,1.);
        vec2 q=vUv-.5; q.x*=.92; float vg=1.-smoothstep(.32,.95,length(q)*1.18)*uVig; c*=vg;
        // engraving: burin lines that thicken as the tone falls; anchored to the world so they do not swim
        if(uHatch>0.&&uRetro<.5){ float t=dot(c,vec3(.3,.59,.11)); vec2 p=gl_FragCoord.xy+uPan; float wv=(vn(p*.013)-.5)*7.; float a1=sin((p.x*.52+p.y*.86)*.98+wv); float a2=sin((p.x*.86-p.y*.5)*.98-wv); float k1=smoothstep(.34,.06,t); float ln=smoothstep(1.-k1*1.5,1.-k1*1.5+.75,a1*.5+.5); float k2=smoothstep(.17,.02,t); float ln2=smoothstep(1.-k2*1.4,1.-k2*1.4+.75,a2*.5+.5); float ht=max(ln*.8,ln2*.7)*smoothstep(.006,.05,t); c*=1.-ht*uHatch; c+=(1.-ht)*k1*uHatch*.012*smoothstep(.0,.04,t); }
        c+=(h12(gl_FragCoord.xy+fract(uTime*7.)*311.)-.5)*uGrain*(1.-.5*l); if(uRetro>.5){ vec3 lv=vec3(18.); c=floor(c*lv+h12(floor(uv*vec2(640.,480.)))*.8)/lv; }
        c=mix(c,vec3(1.,.93,.78),uFlash); o=vec4(c*uFade,1.);
      }`,
      {
        tAO: { value: null },
        uAO: { value: 0 },
        uAp: { value: new THREE.Vector2() },
        tS: { value: null },
        tB: { value: null },
        tD: { value: null },
        tLF: { value: null },
        tVis: { value: null },
        uRect: { value: new THREE.Vector4() },
        uInvVP: { value: new THREE.Matrix4() },
        uCam: { value: new THREE.Vector3() },
        uPx: { value: new THREE.Vector2() },
        uTime: { value: 0 },
        uExp: { value: 1 },
        uSat: { value: 1 },
        uCon: { value: 1 },
        uVig: { value: 1 },
        uFogD: { value: 0 },
        uFogH: { value: 1 },
        uHatch: { value: 0 },
        uInk: { value: 0 },
        uBloom: { value: 0 },
        uGrain: { value: 0 },
        uNear: { value: 0.1 },
        uFar: { value: 100 },
        uMinVis: { value: 0 },
        uHurt: { value: 0 },
        uDawn: { value: 0 },
        uGray: { value: 0 },
        uFade: { value: 1 },
        uFlash: { value: 0 },
        uTint: { value: new THREE.Color() },
        uShT: { value: new THREE.Color() },
        uFogC: { value: new THREE.Color() },
        uPan: { value: new THREE.Vector2() },
        uRetro: { value: 0 },
      },
      { FOG_STEPS: 6 },
    );
  }
  resize(w: number, h: number, samples: number) {
    if (w === this.w && h === this.h && samples === this.samples) return;
    this.w = w;
    this.h = h;
    this.samples = samples;
    this.scene?.dispose();
    this.scene?.depthTexture?.dispose();
    this.ao?.dispose();
    this.ao = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    for (const t of [...this.down, ...this.up]) t.dispose();
    this.down = [];
    this.up = [];
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    dt.format = THREE.DepthFormat;
    this.scene = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture: dt,
      samples,
    });
    let a = w,
      b = h;
    for (let i = 0; i < this.levels; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      const o = {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      } as const;
      this.down.push(new THREE.WebGLRenderTarget(a, b, o));
      if (i < this.levels - 1) this.up.push(new THREE.WebGLRenderTarget(a, b, o));
    }
  }
  /** Half-size picture of how closed in every point is. `inv` turns screen into world; `pr` is the lens: 1 / tan(half the height). */
  shade(r: THREE.WebGLRenderer, inv: THREE.Matrix4, eye: THREE.Vector3, pr: number) {
    const u = this.comp.mat.uniforms;
    u.uAO.value = this.contact ? 0.85 : 0;
    if (!this.contact) return;
    const q = this.pAo.mat.uniforms;
    q.tD.value = this.scene.depthTexture;
    q.uInvVP.value.copy(inv);
    q.uCam.value.copy(eye);
    q.px.value.set(1 / this.ao.width, 1 / this.ao.height);
    q.uPr.value = pr * 0.5;
    this.pAo.draw(r, this.ao);
    u.tAO.value = this.ao.texture;
    u.uAp.value.set(1 / this.ao.width, 1 / this.ao.height);
  }
  /** The last step, on to the screen: through the edge smoother when there is only one sample a pixel. */
  show(r: THREE.WebGLRenderer, w: number, h: number) {
    if (this.samples) {
      this.ldr?.dispose();
      this.ldr = null;
      this.comp.draw(r, null);
      return;
    }
    if (!this.ldr || this.ldr.width !== w || this.ldr.height !== h) {
      this.ldr?.dispose();
      this.ldr = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      });
    }
    this.comp.draw(r, this.ldr);
    const u = this.pAa.mat.uniforms;
    u.t.value = this.ldr.texture;
    u.px.value.set(1 / w, 1 / h);
    this.pAa.draw(r, null);
  }
  bloom(r: THREE.WebGLRenderer) {
    let src: THREE.WebGLRenderTarget = this.scene;
    const u = this.pDown.mat.uniforms;
    for (let i = 0; i < this.levels; i++) {
      u.t.value = src.texture;
      u.px.value.set(1 / src.width, 1 / src.height);
      u.first.value = i === 0 ? 1 : 0;
      this.pDown.draw(r, this.down[i]);
      src = this.down[i];
    }
    let b: THREE.WebGLRenderTarget = this.down[this.levels - 1];
    const q = this.pUp.mat.uniforms;
    for (let i = this.levels - 2; i >= 0; i--) {
      q.t.value = this.down[i].texture;
      q.b.value = b.texture;
      q.px.value.set(1 / b.width, 1 / b.height);
      this.pUp.draw(r, this.up[i]);
      b = this.up[i];
    }
    return b.texture;
  }
}
