import * as THREE from 'three';
import { NOISE } from './glsl';

export interface Light {
  x: number;
  z: number;
  y: number;
  r: number;
  cr: number;
  cg: number;
  cb: number;
  shadow: number;
}

/** World-space accumulation of every light that is not the key light. Two attachments: colour, and luminance-weighted direction.
 *  The colour's alpha is how well the hero sees each spot. It lies there, and not in a texture of its own, because an iPhone allows sixteen
 *  textures in one shader and the ground wanted seventeen: it was never drawn there at all (tools/qa/limits.mjs). */
export class LightField {
  readonly size = 54;
  res: number;
  rt: THREE.WebGLRenderTarget;
  vis: THREE.WebGLRenderTarget;
  visPrev: THREE.WebGLRenderTarget;
  rect = new THREE.Vector4();
  max = 128;
  count = 0;
  private a0: THREE.InstancedBufferAttribute;
  private a1: THREE.InstancedBufferAttribute;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private visScene = new THREE.Scene();
  private visMat: THREE.ShaderMaterial;
  private seenScene = new THREE.Scene();
  private seenMat: THREE.ShaderMaterial;
  private lastX = 1e9;
  private lastZ = 1e9;
  constructor(res = 256) {
    this.res = res;
    const o = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      generateMipmaps: false,
    };
    this.rt = new THREE.WebGLRenderTarget(res, res, { ...o, count: 2 });
    const vo = { ...o, type: THREE.UnsignedByteType };
    this.vis = new THREE.WebGLRenderTarget(res, res, vo);
    this.visPrev = new THREE.WebGLRenderTarget(res, res, vo);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a0 = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4);
    this.a1 = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4);
    this.a0.setUsage(THREE.DynamicDrawUsage);
    this.a1.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('a0', this.a0);
    g.setAttribute('a1', this.a1);
    g.instanceCount = 0;
    const occ = {
      uOcc: { value: null as THREE.Texture | null },
      uOccS: { value: new THREE.Vector2(1, 1) },
      uRect: { value: this.rect },
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: occ,
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquation: THREE.AddEquation,
      vertexShader: `in vec4 a0; in vec4 a1; uniform vec4 uRect; out vec2 vP; flat out vec4 v0; flat out vec4 v1; void main(){ v0=a0; v1=a1; vec2 w=a0.xy+position.xy*a0.w; vP=w; gl_Position=vec4((w-uRect.xy)*uRect.zw*2.-1.,0.,1.); }`,
      fragmentShader: `precision highp float; in vec2 vP; flat in vec4 v0; flat in vec4 v1; uniform sampler2D uOcc; uniform vec2 uOccS; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; ${NOISE}
      void main(){ vec2 d=v0.xy-vP; float l=length(d); float q=clamp(1.-(l*l)/(v0.w*v0.w),0.,1.); if(q<=0.) discard; float a=q*q/(1.+.12*l*l);
        float sh=1.; if(v1.w>.5){ float j=h12(gl_FragCoord.xy)*.6+.2; float n=14.; float o=0.; for(float i=0.;i<n;i++){ vec2 p=vP+d*((i+j)/n); o=max(o,smoothstep(.35,.75,texture(uOcc,p*uOccS).r)*step(.12,(i+j)/n*l)); } sh=1.-o; }
        vec3 c=v1.rgb*a*sh; float lum=dot(c,vec3(.3,.5,.2)); o0=vec4(c,0.); vec3 dir=normalize(vec3(d.x,max(v0.z,.25),d.y)); o1=vec4(dir.x*lum,dir.z*lum,dir.y*lum,lum); }`,
    });
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
    this.visMat = new THREE.ShaderMaterial({
      uniforms: {
        ...occ,
        uEye: { value: new THREE.Vector4() },
        uPrev: { value: null },
        uPrevRect: { value: new THREE.Vector4() },
        uMix: { value: 0.18 },
        uOn: { value: 1 },
      },
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      vertexShader: `out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `precision highp float; in vec2 vUv; uniform vec4 uRect, uEye, uPrevRect; uniform sampler2D uOcc, uPrev; uniform vec2 uOccS; uniform float uMix, uOn; out vec4 o; ${NOISE}
      void main(){ vec2 w=uRect.xy+vUv/uRect.zw; vec2 d=uEye.xy-w; float l=length(d); float v=1.; if(uOn>.5){ float n=34.; float j=h12(gl_FragCoord.xy+fract(uEye.w)*97.); float oc=0.; for(float i=0.;i<n;i++){ float t=(i+j)/n; vec2 p=w+d*t; oc=max(oc,smoothstep(.4,.8,texture(uOcc,p*uOccS).r)*step(.35,t*l)); } v=1.-oc; }
        vec2 pu=(w-uPrevRect.xy)*uPrevRect.zw; float pv=texture(uPrev,pu).r; if(pu.x<0.||pu.y<0.||pu.x>1.||pu.y>1.) pv=v; o=vec4(mix(pv,v,uMix),0.,0.,1.); }`,
    });
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const vm = new THREE.Mesh(tri, this.visMat);
    vm.frustumCulled = false;
    this.visScene.add(vm);
    this.seenMat = new THREE.ShaderMaterial({
      uniforms: { uSeen: { value: null } },
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquation: THREE.AddEquation,
      vertexShader: `void main(){ gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `precision highp float; uniform sampler2D uSeen; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; void main(){ o0=vec4(0.,0.,0.,texelFetch(uSeen,ivec2(gl_FragCoord.xy),0).r); o1=vec4(0.); }`,
    });
    const sm = new THREE.Mesh(tri, this.seenMat);
    sm.frustumCulled = false;
    this.seenScene.add(sm);
  }
  setOccluders(tex: THREE.Texture, w: number, h: number) {
    this.mat.uniforms.uOcc.value = tex;
    this.visMat.uniforms.uOcc.value = tex;
    this.mat.uniforms.uOccS.value.set(1 / w, 1 / h);
    this.visMat.uniforms.uOccS.value = this.mat.uniforms.uOccS.value;
  }
  begin(cx: number, cz: number) {
    const t = this.size / this.res;
    this.visMat.uniforms.uPrevRect.value.copy(this.rect);
    this.rect.set(
      Math.floor((cx - this.size / 2) / t) * t,
      Math.floor((cz - this.size / 2) / t) * t,
      1 / this.size,
      1 / this.size,
    );
    this.count = 0;
  }
  add(x: number, z: number, y: number, r: number, cr: number, cg: number, cb: number, shadow = 1) {
    if (this.count >= this.max) return;
    const R = this.rect,
      s = this.size;
    if (x + r < R.x || z + r < R.y || x - r > R.x + s || z - r > R.y + s) return;
    const i = this.count++ * 4;
    const a = this.a0.array as Float32Array,
      b = this.a1.array as Float32Array;
    a[i] = x;
    a[i + 1] = z;
    a[i + 2] = y;
    a[i + 3] = r;
    b[i] = cr;
    b[i + 1] = cg;
    b[i + 2] = cb;
    b[i + 3] = shadow;
  }
  render(r: THREE.WebGLRenderer, eyeX: number, eyeZ: number, time: number, los: boolean, snap = false, dt = 1 / 60) {
    const old = r.getRenderTarget();
    // what the hero sees
    const t = this.vis;
    this.vis = this.visPrev;
    this.visPrev = t;
    const u = this.visMat.uniforms,
      jump = snap || Math.hypot(eyeX - this.lastX, eyeZ - this.lastZ) > 4;
    u.uEye.value.set(eyeX, eyeZ, 0, time);
    u.uPrev.value = this.visPrev.texture;
    u.uOn.value = los ? 1 : 0;
    u.uMix.value = jump ? 1 : 1 - Math.pow(0.84, Math.min(6, dt * 60)); // as quickly, however many pictures there are
    this.lastX = eyeX;
    this.lastZ = eyeZ;
    r.setRenderTarget(this.vis);
    r.render(this.visScene, this.cam);
    // the lights, and that beside them
    this.a0.needsUpdate = this.a1.needsUpdate = true;
    ((this.scene.children[0] as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount = this.count;
    r.setClearColor(0, 0);
    r.setRenderTarget(this.rt);
    r.clear(true, false, false);
    this.seenMat.uniforms.uSeen.value = this.vis.texture;
    r.render(this.seenScene, this.cam);
    if (this.count) r.render(this.scene, this.cam);
    r.setRenderTarget(old);
  }
}
