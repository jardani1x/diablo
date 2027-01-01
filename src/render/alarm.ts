import * as THREE from 'three';

/**
 * What may not be lost in the fireworks: ground that is about to be struck, whatever the enemy has in the air, and who is being kept to.
 * It is drawn once more after every spark, with a dark edge so that it shows on snow and on fire alike, and by its shape, not only its colour.
 * Everything that glows is thinned where it would lie over it (batch.ts reads `AL`).
 */
type C3 = [number, number, number];
/** Shared with the sprites and the flames: where to thin out, how far up the ground is, and whether there is anything to do at all. */
export const AL = {
  uAl: { value: null as THREE.Texture | null },
  uAlR: { value: new THREE.Vector4() },
  uAlH: { value: 0 },
  uAlK: { value: 0 },
};
/** The ground behind a spark, as the eye sees it, and how much of the spark to leave. */
export const THIN = /* glsl */ `
uniform sampler2D uAl; uniform vec4 uAlR; uniform float uAlH, uAlK;
float thinned(vec3 w, vec3 cam){ if(uAlK<.5) return 1.; vec3 d=w-cam; float t=max(1.,(uAlH-cam.y)/min(d.y,-.01)); return 1.-texture2D(uAl,(cam.xz+d.xz*t-uAlR.xy)*uAlR.zw).r; }
`;
const enum K {
  ring,
  line,
  safe,
  dot,
  kept,
}
interface Zone {
  x: number;
  y: number;
  r: number;
}
const MAXV = 9000,
  SIZE = 30,
  FULL = 0.8;

export class Alarm {
  mesh: THREE.Mesh;
  private geo = new THREE.BufferGeometry();
  private at: Record<'position' | 'aL' | 'aA' | 'aC', THREE.BufferAttribute>;
  private ix: THREE.BufferAttribute;
  private v = 0;
  private i = 0;
  private rt: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private m: THREE.InstancedBufferAttribute[];
  private mg: THREE.InstancedBufferGeometry;
  private mn = 0;
  /** What was marked in the last picture. The hero's own zones are drawn before this one's warnings are known. */
  private was: Zone[] = [];
  private now: Zone[] = [];
  private day = { value: 0 };

  constructor(private h: (x: number, y: number) => number) {
    const b = (n: number) =>
      new THREE.BufferAttribute(new Float32Array(MAXV * n), n).setUsage(
        THREE.DynamicDrawUsage,
      ) as THREE.BufferAttribute;
    this.at = { position: b(3), aL: b(2), aA: b(4), aC: b(4) };
    for (const k of Object.keys(this.at) as (keyof typeof this.at)[]) this.geo.setAttribute(k, this.at[k]);
    this.ix = new THREE.BufferAttribute(new Uint16Array(MAXV * 6), 1).setUsage(
      THREE.DynamicDrawUsage,
    ) as THREE.BufferAttribute;
    this.geo.setIndex(this.ix);
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.ShaderMaterial({
        name: 'alarm',
        uniforms: { uDay: this.day },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        vertexShader: /* glsl */ `
        attribute vec2 aL; attribute vec4 aA, aC; varying vec2 vL; flat varying vec4 vA; flat varying vec4 vC;
        void main(){ vL=aL; vA=aA; vC=aC; vec3 w=position; float kd=floor(aA.w+.5);
          if(kd==3.){ vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); w+=R*aL.x+Up*aL.y; }
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); gl_Position.z-=.0022*gl_Position.w; /* it lies on whatever lies on the ground */ }`,
        fragmentShader: /* glsl */ `
        varying vec2 vL; flat varying vec4 vA; flat varying vec4 vC; uniform float uDay;
        // vA: radius or half width, inner radius or length, how far along it is, kind
        float px; float ln(float d,float w){ return 1.-smoothstep(w-px*.5,w+px*.5,abs(d)); }
        vec2 thorn(float in_,float an,float R){ float n=max(9.,floor(R*4.)), z=clamp(R*.42,.5,1.), al=abs(fract(an*n)-.5)/n*6.2831853*R; in_/=z; float w=.11*z*(1.-in_/.34); return vec2(smoothstep(px*.6,-px*.6,al-w),smoothstep(px*.6,-px*.6,al-w-.05-.04*uDay))*step(0.,in_)*step(in_,.36); }
        void main(){
          px=max(length(vec2(dFdx(vL.x),dFdy(vL.x))),length(vec2(dFdx(vL.y),dFdy(vL.y))))*1.2; float kd=floor(vA.w+.5), R=vA.x, I=vA.y, t=vA.z; float core=0., edge=0., fill=0.;
          float W=max(.034,px*.75), D=W+max(.075+.055*uDay,px*1.6);
          if(kd==0.||kd==2.||kd==4.){
            float d=length(vL), an=atan(vL.y,vL.x)/6.2831853+.5;
            if(kd==4.){ float on=step(abs(fract(an*4.+.5)-.5),.2); core=ln(d-R,W*1.15)*on; edge=ln(d-R,D*1.1)*step(abs(fract(an*4.+.5)-.5),.23); }
            else {
              core=ln(d-R,W); edge=ln(d-R,D);
              if(kd==2.){ core=max(core,ln(d-R+.2,W*.7)); edge=max(edge,ln(d-R+.2,D*.85)); }
              else {
                // thorns: they point into the ground that is not safe
                vec2 q=thorn(R-d,an,R); core=max(core,q.x); edge=max(edge,q.y);
                if(I>0.){ q=thorn(d-I,an,I); core=max(core,max(ln(d-I,W),q.x)); edge=max(edge,max(ln(d-I,D),q.y)); }
                float p=I+(R-I)*t, on=step(I,d)*step(d,R); core=max(core,ln(d-p,W*.6)*.85*on); edge=max(edge,ln(d-p,D*.75)*.8*on);
                fill=on*(.12+.16*step(d,p))*(1.+uDay);
              }
            }
          } else if(kd==1.){
            float e=min(R-abs(vL.x),min(vL.y,I-vL.y)); core=ln(e-.04,W); edge=ln(e-.04,D); float on=step(0.,e); float p=I*t; core=max(core,ln(vL.y-p,W*.6)*.85*on); edge=max(edge,ln(vL.y-p,D*.75)*.8*on);
            fill=on*(.12+.16*step(vL.y,p))*(1.+uDay);
          } else { float d=length(vL); core=ln(d-R,W*.72); edge=ln(d-R,D*.95); }
          float a=max(max(core,edge),fill)*vC.a; if(a<.004) discard;
          // on a floor in full light no light shows: there the dark edge carries it, and the line must not wash it out
          vec3 c=vC.rgb*(core*(1.-.5*uDay)+fill*.35*(1.-.45*uDay)*(1.-edge)); gl_FragColor=vec4(c*vC.a,a); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 14;
    // where to thin: looked at from above, coarse is enough
    this.rt = new THREE.WebGLRenderTarget(256, 256, {
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    AL.uAl.value = this.rt.texture;
    const g = (this.mg = new THREE.InstancedBufferGeometry());
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.m = [0, 1].map(k => {
      const q = new THREE.InstancedBufferAttribute(new Float32Array(160 * 4), 4);
      q.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('i' + k, q);
      return q;
    });
    const mask = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendEquation: THREE.MaxEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        uniforms: { uAlR: AL.uAlR },
        // i0: middle, half width, half length; i1: heading, strength, softness, round or square
        vertexShader: `attribute vec4 i0,i1; uniform vec4 uAlR; varying vec2 vU; flat varying vec4 vI; flat varying vec2 vH; void main(){ vec2 half_=i0.zw+i1.z; vU=position.xy*half_; vI=i1; vH=i0.zw; float c=cos(i1.x), s=sin(i1.x); vec2 w=i0.xy+vec2(vU.x*c+vU.y*s,-vU.x*s+vU.y*c); gl_Position=vec4((w-uAlR.xy)*uAlR.zw*2.-1.,0.,1.); }`,
        fragmentShader: `varying vec2 vU; flat varying vec4 vI; flat varying vec2 vH; void main(){ float r=vI.w>.5?min(vH.x,vH.y):0.; vec2 q=abs(vU)-vH+r; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r; gl_FragColor=vec4(vI.y*smoothstep(vI.z,-vI.z*.2,d)); }`,
      }),
    );
    mask.frustumCulled = false;
    this.scene.add(mask);
  }

  /** `day`: how far the Dawn is up, and with it how bright the floor. */
  begin(cx: number, cy: number, ground: number, day = 0) {
    this.day.value = day;
    this.v = this.i = this.mn = 0;
    [this.was, this.now] = [this.now, this.was];
    this.now.length = 0;
    AL.uAlR.value.set(cx - SIZE / 2, cy - SIZE / 2, 1 / SIZE, 1 / SIZE);
    AL.uAlH.value = ground;
  }
  /** Whether one of the hero's own zones lies over marked ground. */
  over(x: number, y: number, r: number) {
    return this.was.some(z => Math.hypot(z.x - x, z.y - y) < z.r + r);
  }
  /** Ground that will be struck. `k` is how far along it is, `inner` the part in the middle that will not be. */
  circle(x: number, y: number, r: number, k: number, c: C3, a: number, inner = 0) {
    this.sheet(x, y, r + 0.2, K.ring, r, inner, k, c, a);
    this.shade(x, y, r, r, 0, FULL * a, 0.5);
    this.now.push({ x, y, r });
  }
  /** The same, in a line. */
  lane(x: number, y: number, dir: number, len: number, w: number, k: number, c: C3, a: number) {
    const n = Math.min(24, Math.ceil(len / 1.2)),
      s = Math.sin(dir),
      q = Math.cos(dir),
      W = w / 2 + 0.1,
      o = this.v;
    for (let i = 0; i <= n; i++)
      for (const e of [-1, 1]) {
        const l = -0.1 + ((len + 0.2) * i) / n,
          px = x + s * l + q * e * W,
          py = y + q * l - s * e * W;
        this.put(px, this.h(px, py) + 0.05, py, e * W, l, w / 2, len, k, K.line, c, a);
      }
    for (let i = 0; i < n; i++) this.quad(o + i * 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2);
    this.shade(x + (s * len) / 2, y + (q * len) / 2, w / 2, len / 2, dir, FULL * a, 0.35, 0);
    for (let l = w / 2; l < len; l += Math.max(1, w)) this.now.push({ x: x + s * l, y: y + q * l, r: w / 2 });
  }
  /** Ground that will be spared when everything else is not. */
  spared(x: number, y: number, r: number, c: C3, a: number) {
    this.sheet(x, y, r + 0.2, K.safe, r, 0, 0, c, a);
    this.shade(x, y, r, r, 0, FULL * a, 0.4);
  }
  /** Something of the enemy's in the air. */
  shot(x: number, y: number, z: number, r: number, c: C3) {
    const o = this.v,
      R = r + 0.16;
    for (const [u, v] of [
      [-R, -R],
      [R, -R],
      [R, R],
      [-R, R],
    ])
      this.put(x, z, y, u, v, r, 0, 0, K.dot, c, 0.95);
    this.quad(o, o + 1, o + 2, o + 3);
  }
  /** Whoever a held button is being kept to. */
  kept(x: number, y: number, r: number) {
    this.sheet(x, y, r + 0.2, K.kept, r, 0, 0, [1.5, 1.2, 0.75], 0.95);
  }
  /** Thin out what glows between the eye and somebody, from the feet to where the top of the head covers the ground. */
  figure(x: number, y: number, r: number, H: number, eye: THREE.Vector3, k: number) {
    const dx = x - eye.x,
      dy = y - eye.z,
      d = Math.hypot(dx, dy) || 1,
      l = (H * d) / Math.max(2, eye.y - AL.uAlH.value - H);
    this.shade(x + ((dx / d) * l) / 2, y + ((dy / d) * l) / 2, r, l / 2 + r * 0.6, Math.atan2(dx, dy), k, 0.35);
  }

  private shade(x: number, y: number, w: number, l: number, a: number, k: number, soft: number, round = 1) {
    if (this.mn >= 160) return;
    const i = this.mn++ * 4,
      [A, B] = this.m.map(q => q.array as Float32Array);
    A[i] = x;
    A[i + 1] = y;
    A[i + 2] = w;
    A[i + 3] = l;
    B[i] = a;
    B[i + 1] = k;
    B[i + 2] = soft;
    B[i + 3] = round;
  }
  /** A sheet laid over the ground, following it up and down. */
  private sheet(x: number, y: number, R: number, kind: K, r: number, inner: number, k: number, c: C3, a: number) {
    const n = Math.max(2, Math.min(14, Math.ceil(R * 1.4))),
      o = this.v;
    if (o + (n + 1) * (n + 1) > MAXV) return;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const u = ((i / n) * 2 - 1) * R,
          v = ((j / n) * 2 - 1) * R;
        this.put(x + u, this.h(x + u, y + v) + 0.05, y + v, u, v, r, inner, k, kind, c, a);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const q = o + j * (n + 1) + i;
        this.quad(q, q + 1, q + n + 2, q + n + 1);
      }
  }
  private put(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    r: number,
    inner: number,
    k: number,
    kind: K,
    c: C3,
    a: number,
  ) {
    if (this.v >= MAXV) return;
    const i = this.v++,
      { position: P, aL, aA, aC } = this.at;
    P.setXYZ(i, x, y, z);
    aL.setXY(i, u, v);
    aA.setXYZW(i, r, inner, k, kind);
    aC.setXYZW(i, c[0], c[1], c[2], a);
  }
  private quad(a: number, b: number, c: number, d: number) {
    if (Math.max(a, b, c, d) >= this.v) return;
    (this.ix.array as Uint16Array).set([a, b, c, a, c, d], this.i);
    this.i += 6;
  }

  /** Everything has been said: hand it over, and draw the coarse picture of where to thin. */
  end(r: THREE.WebGLRenderer) {
    this.mesh.visible = this.i > 0;
    this.geo.setDrawRange(0, this.i);
    if (this.i)
      for (const b of [...Object.values(this.at), this.ix]) {
        b.clearUpdateRanges();
        b.addUpdateRange(0, b === this.ix ? this.i : this.v * b.itemSize);
        b.needsUpdate = true;
      }
    AL.uAlK.value = this.mn ? 1 : 0;
    if (!this.mn) return;
    for (const b of this.m) {
      b.clearUpdateRanges();
      b.addUpdateRange(0, this.mn * 4);
      b.needsUpdate = true;
    }
    this.mg.instanceCount = this.mn;
    const old = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    r.setClearColor(0, 0);
    r.clear(true, false, false);
    r.render(this.scene, this.cam);
    r.setRenderTarget(old);
  }
  clear() {
    this.now.length = this.was.length = 0;
    AL.uAlK.value = 0;
  }
}
