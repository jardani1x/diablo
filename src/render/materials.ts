import * as THREE from 'three';
import { UNI, NOISE, LIGHT, BUMP, STUFF, RIME } from './glsl';

/** Uniforms shared (by reference) by every surface material. */
export const U = {
  uLF: { value: null as THREE.Texture | null },
  uLD: { value: null as THREE.Texture | null },
  uVis: { value: null as THREE.Texture | null },
  uRect: { value: new THREE.Vector4() },
  uAmbUp: { value: new THREE.Color(0.02, 0.03, 0.05) },
  uAmbDn: { value: new THREE.Color(0.03, 0.02, 0.01) },
  uKeyPos: { value: new THREE.Vector3(0, 5, 0) },
  uKeyDir: { value: new THREE.Vector3(0.4, 0.8, 0.2).normalize() },
  uKeyCol: { value: new THREE.Color(1, 1, 1) },
  uKeyRange: { value: 16 },
  uKeySpot: { value: 0 },
  uShM: { value: new THREE.Matrix4() },
  uShT: { value: null as THREE.Texture | null },
  uShS: { value: new THREE.Vector2(1 / 1024, 2) },
  uCam: { value: new THREE.Vector3() },
  uTime: { value: 0 },
  uMinVis: { value: 0.05 },
  uGrunge: { value: null as THREE.Texture | null },
  uWet: { value: 0 },
  uEnv: { value: null as THREE.Texture | null },
  uEnvK: { value: 1 },
  uMany: { value: 0 },
  uStA: { value: null as THREE.Texture | null },
  uStN: { value: null as THREE.Texture | null },
  uSpr: { value: null as THREE.Texture | null },
  uMoss: { value: 0 },
  uWarm: { value: new THREE.Vector4(0, 0, 1, 0) },
  uDip: { value: 0 },
  uRings: { value: new THREE.Vector4(-1, -1, -1, 0) },
};
export const Q = { shadowTaps: 7 };
// Multisampling extrapolates varyings past a triangle's edge, so paint has to be clamped before anything raises it to a power.
const VARV = `vec3 vW; vec3 vN; vec4 vC; vec4 vP; vec3 vO; vec3 vOn;`.replace(/(vec\d) (\w+);/g, 'varying $1 $2;');
const VAR =
  VARV.replace('vec4 vC;', 'vec4 vC_;').replace('vec4 vP;', 'vec4 vP_;') +
  '\nflat varying float vK;\n#define vC clamp(vC_,0.,1.)\n#define vP clamp(vP_,0.,1.)\n';

const VERT = /* glsl */ `
#ifdef SKIN
varying vec2 vU;
#endif
attribute vec4 aCol; attribute vec4 aPar; attribute float aKind; flat varying float vK; ${VARV.replace('vec4 vC;', 'vec4 vC_;').replace('vec4 vP;', 'vec4 vP_;')}
#include <common>
#include <skinning_pars_vertex>
uniform float uTime;
#ifdef SWAY
uniform float uSway;
#endif
void main(){
  vec3 transformed=position; vec3 objectNormal=normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=modelMatrix*instanceMatrix;
  #endif
  vec4 w=m*vec4(transformed,1.);
  #ifdef SWAY
  { float k=max(0.,position.y); float ph=uTime*1.1+m[3].x*.35+m[3].z*.27; w.x+=(sin(ph)+.4*sin(ph*2.7+position.x))*uSway*k*k; w.z+=cos(ph*.83)*uSway*.7*k*k; }
  #endif
  vW=w.xyz; vN=normalize(mat3(m)*objectNormal); vC_=aCol; vP_=aPar; vK=aKind; vOn=normal; vO=position*length(m[0].xyz);
  #ifdef SKIN
  vU=uv;
  #endif
  #ifdef USE_INSTANCING
  vO+=fract(vec3(m[3].x*.731+m[3].z*.417,0.,m[3].x*.293+m[3].z*.871))*7.; /* no two alike */
  #endif
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

/** Seeing through things: a share of the samples in every pixel where there are several, a fine even noise where there is one. */
const DITHER = /* glsl */ `
uniform float uMany; float thin(float a){ float n=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if(uMany<.5){ if(n>=a) discard; return 1.; } a=clamp(a+(n-.5)*.24*step(.004,a)*step(a,.996),0.,1.); if(a<.1) discard; return a; }`;

/** The edge of somebody, drawn after everything that glows: the same body, a finger wider, seen from the inside. */
export const outlineMaterial = () =>
  new THREE.ShaderMaterial({
    name: 'outline',
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: { uK: { value: 0 }, uW: { value: 0.03 }, uC: { value: new THREE.Color(0.05, 0.004, 0.004) } },
    vertexShader: `uniform float uW;
#include <common>
#include <skinning_pars_vertex>
void main(){ vec3 transformed=position; vec3 objectNormal=normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w=modelMatrix*vec4(transformed,1.); w.xyz+=normalize(mat3(modelMatrix)*objectNormal)*uW; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; uniform float uK; void main(){ gl_FragColor=vec4(uC,uK); }`,
  });

export interface FigureUniforms {
  uTintC: THREE.IUniform<THREE.Vector4>;
  uFlash: THREE.IUniform<number>;
  uFrost: THREE.IUniform<number>;
  uDiss: THREE.IUniform<number>;
  uRimC: THREE.IUniform<THREE.Color>;
  uGlow: THREE.IUniform<number>;
  uBase: THREE.IUniform<THREE.Vector2>;
  uGhost: THREE.IUniform<number>;
  uDissC: THREE.IUniform<THREE.Color>;
}

/** Characters, monsters, weapons in hand. */
export type FigureMaterial = THREE.ShaderMaterial & { uniforms: FigureUniforms & typeof U };
/** Skin and stuff of one creature. With pictures of its own (tools/blender/people) it is drawn from those; what it holds shares its flashes and frosts through `like`. */
export function figureMaterial(
  skin?: { a: THREE.Texture; b: THREE.Texture } | null,
  like?: FigureMaterial,
): FigureMaterial {
  const own: FigureUniforms = like
    ? (like.uniforms as FigureUniforms)
    : {
        uTintC: { value: new THREE.Vector4(1, 1, 1, 0) },
        uFlash: { value: 0 },
        uFrost: { value: 0 },
        uDiss: { value: 0 },
        uRimC: { value: new THREE.Color(0.06, 0.08, 0.12) },
        uGlow: { value: 1 },
        uBase: { value: new THREE.Vector2() },
        uGhost: { value: 0 },
        uDissC: { value: new THREE.Color(1, 0.45, 0.1) },
      };
  return new THREE.ShaderMaterial({
    name: 'figure',
    alphaToCoverage: true,
    uniforms: { ...U, ...own, ...(skin ? { uSkA: { value: skin.a }, uSkB: { value: skin.b } } : {}) },
    defines: { SHADOW_TAPS: Q.shadowTaps, PERSON: 1, ...(skin ? { SKIN: 1 } : {}) },
    vertexShader: VERT,
    side: THREE.FrontSide,
    fragmentShader: `${UNI}${NOISE}${LIGHT}${BUMP}${STUFF}${DITHER}${VAR}
    uniform vec4 uTintC; uniform float uFlash, uFrost, uDiss, uGlow, uGhost; uniform vec3 uRimC, uDissC; uniform vec2 uBase;
    #ifdef SKIN
    uniform sampler2D uSkA, uSkB; varying vec2 vU;
    #endif
    void main(){
      #ifdef SKIN
      vec4 ta=texture(uSkA,vU), tb=texture(uSkB,vU); float hole=clamp((ta.a-.45)/max(fwidth(ta.a),.0001)+.5,0.,1.); if(uMany>.5?hole<.05:ta.a<.45) discard;
      vec4 g=vec4(.5), g2=g; if(uFrost+uDiss>0.){ vec3 on=normalize(vOn); g=tri(uGrunge,vO*1.35,on,1.); g2=tri(uGrunge,vO*4.3+.37,on,1.); }
      vec3 alb=pow(ta.rgb,vec3(2.2)); float gl=vP.b; alb=mix(alb,uTintC.rgb*(dot(alb,vec3(.33))*1.6+.02),uTintC.a*vP.a);
      vec3 N=normalize(vN); { vec3 sx=dFdx(vW), sy=dFdy(vW); vec2 ux=dFdx(vU), uy=dFdy(vU); vec3 px=cross(sy,N), py=cross(N,sx); vec3 T=px*ux.x+py*uy.x, Bt=px*ux.y+py*uy.y; float l=max(dot(T,T),dot(Bt,Bt)); vec2 n=tb.xy*2.-1.; if(l>1e-30) N=normalize(N*sqrt(max(1.-dot(n,n),.05))+(T*n.x+Bt*n.y)*inversesqrt(l)*(gl_FrontFacing?1.:-1.)); }
      float ao=vC.a, metal=smoothstep(.46,.6,tb.z), rough=clamp(tb.z<.5?tb.z*2.:(1.-tb.z)*2.,.12,1.);
      #else
      vec3 on=normalize(vOn), ox=dFdx(vO), oy=dFdy(vO); vec4 g=tri(uGrunge,vO*1.35,on,1.); vec4 g2=tri(uGrunge,vO*4.3+.37,on,1.); Det d=stuff(vO,on,vK,ox,oy);
      vec3 alb=pow(vC.rgb,vec3(2.2)); float gl=vP.b; alb=mix(alb,uTintC.rgb*(dot(alb,vec3(.33))*1.6+.02),uTintC.a*vP.a);
      alb*=mix(vec3(1.),d.tint,1.-gl); alb*=mix(1.,.78+.44*g.r,1.-gl); vec3 N=bumpD(vW,normalize(vN),dot(d.g,ox)*(1.-gl),dot(d.g,oy)*(1.-gl)); float ao=vC.a*mix(1.,d.ao,.8);
      float metal=vP.g; float rough=clamp(mix(vP.r,d.rough,.45)*(.9+.2*g2.r),.09,1.);
      #endif
      if(uFrost>0.){ float f=uFrost*smoothstep(.25,.7,g.r+N.y*.3+.15); alb=mix(alb,vec3(.42,.62,.8),f*.85); rough=mix(rough,.22,f); metal*=1.-f; }
      float edge=0.; if(uDiss>0.){ float n=g.r*.6+g2.r*.4; n=smoothstep(.2,.8,n); if(n<uDiss) discard; edge=smoothstep(uDiss+.12,uDiss,n)*step(.001,uDiss); }
      float see=1.;
      #ifdef SKIN
      see=uMany>.5?hole:1.;
      #endif
      if(uGhost>0.) see=thin(1.-uGhost*(.35+.65*dot(normalize(vN),normalize(uCam-vW))));
      vec3 V=normalize(uCam-vW); Surf s=Surf(alb*(1.-gl),ao,N,rough,metal,gl); float hAtt=mix(1.,.55,smoothstep(.3,3.2,vW.y));
      vec3 c=shade(s,vW,V,mix(uBase,vW.xz,.55),hAtt,.22);
      float fr=pow(1.-clamp(dot(N,V),0.,1.),3.2); vec3 lf=texture(uLF,lfUV(uBase)).rgb; c+=fr*(uRimC+lf*.22)*(.35+.65*vC.a)*(N.y*.4+.6);
      #ifdef SKIN
      { /* a painter's light, high on the left of the picture, as strong as whatever light there is: it keeps people readable against the ground and gives steel something to shine with */
        const vec3 SL=vec3(-.10,.80,.59); float w=clamp(dot(N,SL)*.6+.4,0.,1.), lum=dot(lf,vec3(.3,.5,.2)); vec3 H=normalize(V+SL), fill=mix(vec3(lum),lf,.55)*.95+uAmbUp*1.7; float nh=clamp(dot(N,H),0.,1.), e=mix(70.,7.,rough);
        vec3 steel=alb*(.13*w+pow(nh,e)*(3.4-2.4*rough)+.5*pow(clamp(dot(reflect(-V,N),normalize(vec3(-.75,.62,-.2))),0.,1.),9.)+.10*smoothstep(-.2,1.,N.y));
        c+=fill*ao*(1.-gl)*mix(alb*w*w*.62+pow(nh,e)*.05*(1.-rough),steel,metal); }
      #endif
      c+=pow(vC.rgb,vec3(2.2))*gl*(2.6*uGlow)*(.85+.15*sin(uTime*11.+vO.x*9.+vO.y*5.)); c+=uDissC*edge*4.; c=mix(c,vec3(1.6,1.45,1.3)*(.35+.65*vC.a),uFlash);
      gl_FragColor=vec4(c*mix(.25,1.,visAt(uBase)),see);
    }`,
  }) as any;
}

export interface StaticOpts {
  sway?: number;
  /** Gives way to whoever is behind it. */ fade?: boolean;
  /** So many metres of it from the ground up never give way. */ foot?: number;
  glow?: number;
  doubleSide?: boolean;
  detail?: number;
  hover?: boolean;
}
/** Props, walls, trees; instanced or not. */
export function staticMaterial(o: StaticOpts = {}): THREE.ShaderMaterial {
  const defines: Record<string, string | number> = { SHADOW_TAPS: Q.shadowTaps };
  if (o.sway) defines.SWAY = 1;
  if (o.fade) defines.FADE = 1;
  if (o.foot) defines.FOOT = o.foot.toFixed(2);
  if (o.hover) defines.HOVER = 1;
  return new THREE.ShaderMaterial({
    name: 'static',
    alphaToCoverage: !!o.fade || !!o.sway,
    uniforms: {
      ...U,
      uSway: { value: o.sway ?? 0 },
      uGlow: { value: o.glow ?? 1 },
      uFocus: { value: STATIC_FOCUS },
      uDet: { value: o.detail ?? 1 },
    },
    defines,
    vertexShader: VERT,
    side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    fragmentShader: `${UNI}${NOISE}${LIGHT}${BUMP}${STUFF}${RIME}${DITHER}${VAR} uniform float uGlow, uDet, uMoss, uDip; uniform vec4 uFocus; uniform sampler2DArray uSpr;
    void main(){ float see=1.; bool card=vK>15.5&&vK<31.5; vec2 cu=vP_.ga, cx=dFdx(cu), cy=dFdy(cu); vec4 spr=vec4(0.);
      if(card){ spr=textureGrad(uSpr,vec3(cu,vK-16.),cx*.62,cy*.62); float px=max(length(cx),length(cy))*512.; see=clamp((spr.a*(1.+.22*max(0.,log2(px)))-.42)*(uMany>.5?2.6:1000.)+.5,0.,1.); if(see<.05) discard; }
      #ifdef FADE
      { vec3 d=vW-uCam; vec3 f=uFocus.xyz-uCam; float fl=length(f); vec3 fd=f/fl; float t=dot(d,fd); float r=length(d-fd*t); float k=smoothstep(uFocus.w,uFocus.w*.55,r)*step(t,fl-.4)*
      #ifdef FOOT
      smoothstep(FOOT,FOOT+.5,vW.y-uFocus.y+.9);
      #else
      smoothstep(.35,1.1,vW.y);
      #endif
      if(k>.004) see=thin(see*(1.-k*.88)); }
      #endif
      vec3 n0=normalize(vN), on=normalize(vOn), ox=dFdx(vO), oy=dFdy(vO); vec4 g=tri(uGrunge,vW*.42*uDet,n0,1.); float gl=vP.b; Det d=Det(vec3(1.),0.,vec3(0.),.7,1.); if(!card) d=stuff(vO,on,vK,ox,oy); /* a blade of grass is a picture and has no stuff: working it out cost more than the grass */
      vec3 alb=pow(vC.rgb,vec3(2.2)); alb*=mix(vec3(1.),d.tint*(.62+.76*g.r),1.-gl); if(uGlow<=0.) alb*=1.-.86*smoothstep(0.,.3,gl);
      vec3 N=bumpD(vW,n0,dot(d.g,ox)*(1.-gl),dot(d.g,oy)*(1.-gl)); float ao=vC.a*mix(1.,d.ao,.85); float rough=clamp(mix(vP.r,d.rough,.6),.1,1.);
      float met=vP.g, wrap=.12;
      if(card){ alb=pow(spr.rgb,vec3(2.2))*pow(vC.rgb,vec3(2.2))*4.59*(.7+.6*g.r); gl=0.; met=0.; wrap=.45; rough=.72; ao=vC.a; N=normalize(n0+(spr.rgb-.25)*vec3(1.2,.2,-1.2)); }
      else if(uMoss>0.&&(abs(vK-10.)<1.6||abs(vK-15.)<.5||abs(vK-42.)<1.6||abs(vK-74.)<1.6)){ float m=smoothstep(.0,.16,uMoss*(n0.y*.55+.45*vC.a)+(g.r-.5)*1.1-d.h*.42-.24); alb=mix(alb,mix(vec3(.028,.038,.010),vec3(.085,.105,.024),d.h*.6+g.g*.5)*(.6+.8*g.r),m); rough=mix(rough,1.,m); N=normalize(mix(N,n0,m*.55)); }
      { float fz=rime(vW.xz,texture(uGrunge,vW.xz*.043).r*.5+texture(uGrunge,vW.xz*.19+.31).r*.5,g.g)*(card?smoothstep(.05,.5,vW.y)*.5+.25:smoothstep(.3,.95,n0.y+(g.r-.5)*.7)*.6)*(1.-gl); if(fz>0.){ alb=mix(alb,RIMEC,fz); met*=1.-fz; } }
      float wet=uWet*smoothstep(.2,.9,N.y)*.8; alb*=1.-.45*wet; rough=mix(rough,.18,wet*.8);
      vec3 V=normalize(uCam-vW); Surf s=Surf(alb*(1.-gl),ao,N,rough,met,gl); float hAtt=mix(1.,.38,smoothstep(.4,4.,vW.y)); vec3 c=shade(s,vW,V,vW.xz,hAtt,wrap);
      c+=pow(vC.rgb,vec3(2.2))*gl*2.6*uGlow*(1.-.82*uDip)*(.85+.15*sin(uTime*9.+vW.x*7.+vW.z*5.));
      #ifdef HOVER
      c+=(alb*.55+.05)*vec3(1.25,.95,.55)*(.35+pow(1.-clamp(dot(N,V),0.,1.),2.)*1.4);
      #endif
      gl_FragColor=vec4(c*visAt(vW.xz+n0.xz*.5),see);
    }`,
  });
}
export const STATIC_FOCUS = new THREE.Vector4(0, 1, 0, 1.6);

export function depthMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'depth',
    uniforms: { uSpr: U.uSpr },
    vertexShader: `#include <common>
#include <skinning_pars_vertex>
attribute vec4 aPar; attribute float aKind; varying vec2 vU; flat varying float vK;
void main(){ vec3 transformed=position; vU=aPar.ga; vK=aKind;
  #include <skinbase_vertex>
  #include <skinning_vertex>
  mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=modelMatrix*instanceMatrix;
  #endif
  gl_Position=projectionMatrix*viewMatrix*m*vec4(transformed,1.); }`,
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray uSpr; varying vec2 vU; flat varying float vK; void main(){ if(vK>15.5&&vK<31.5&&textureLod(uSpr,vec3(vU,vK-16.),1.).a<.4) discard; gl_FragColor=vec4(1.); }`,
    colorWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 3,
  });
}

/** Tileable RGBA grunge: r = blotches, g = fine grain, b = scratches, a = cracks. */
export function makeGrunge(n = 256): THREE.DataTexture {
  const d = new Uint8Array(n * n * 4);
  const P = 64;
  const rnd = (x: number, y: number, s: number) => {
    const q = Math.sin((((x % P) + P) % P) * 127.1 + (((y % P) + P) % P) * 311.7 + s * 74.7) * 43758.5453;
    return q - Math.floor(q);
  };
  const vn = (x: number, y: number, per: number, s: number) => {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    let fx = x - xi,
      fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const w = (a: number) => ((a % per) + per) % per;
    const a = rnd(w(xi), w(yi), s),
      b = rnd(w(xi + 1), w(yi), s),
      c = rnd(w(xi), w(yi + 1), s),
      e = rnd(w(xi + 1), w(yi + 1), s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy;
  };
  const pts: [number, number][] = [];
  const K = 7;
  for (let i = 0; i < K; i++)
    for (let j = 0; j < K; j++) pts.push([(i + 0.15 + 0.7 * rnd(i, j, 5)) / K, (j + 0.15 + 0.7 * rnd(i, j, 6)) / K]);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        w = y / n;
      let a = 0.5,
        s = 0,
        per = 4;
      for (let o = 0; o < 6; o++) {
        s += a * vn(u * per, w * per, per, o);
        per *= 2;
        a *= 0.5;
      }
      const fine = vn(u * 64, w * 64, 64, 9) * 0.5 + rnd(x, y, 11) * 0.5;
      const scr = Math.pow(vn(u * 6 + vn(u * 8, w * 8, 8, 3) * 0.3, w * 64, 64, 12), 2);
      const ux = u + (vn(u * 12, w * 12, 12, 21) - 0.5) * 0.05,
        uy = w + (vn(u * 12, w * 12, 12, 22) - 0.5) * 0.05;
      let d1 = 9,
        d2 = 9;
      for (const [px, py] of pts) {
        let dx = Math.abs(ux - px),
          dy = Math.abs(uy - py);
        dx = Math.min(dx, 1 - dx);
        dy = Math.min(dy, 1 - dy);
        const q = Math.hypot(dx, dy);
        if (q < d1) {
          d2 = d1;
          d1 = q;
        } else if (q < d2) d2 = q;
      }
      const crack = Math.max(0, 1 - (d2 - d1) / 0.012) * (vn(u * 5, w * 5, 5, 31) > 0.45 ? 1 : 0.15);
      const i = (y * n + x) * 4;
      d[i] = Math.min(255, Math.max(0, (s - 0.5) * 1.5 + 0.5) * 255);
      d[i + 1] = fine * 255;
      d[i + 2] = scr * 255;
      d[i + 3] = crack * 255;
    }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}
