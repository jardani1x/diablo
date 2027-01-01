import { forShadow } from './meshes';
import * as THREE from 'three';
import { LightField } from './lightfield';
import { Post, defaultLook, Look } from './post';
import { U, depthMaterial, makeGrunge, STATIC_FOCUS, Q } from './materials';

export const CASTER = 1; // layer drawn into the key light's shadow map
export interface Quality {
  scale: number;
  /** Most pixels drawn, in millions, before it is stretched to the window. */
  max: number;
  samples: number;
  shadow: number;
  taps: number;
  fog: number;
  bloom: boolean;
  /** Darken where things meet. */
  contact: boolean;
}
export const QUALITY: Record<string, Quality> = {
  low: { scale: 0.7, max: 0.9, samples: 0, shadow: 1024, taps: 3, fog: 3, bloom: true, contact: false },
  medium: { scale: 0.9, max: 1.7, samples: 0, shadow: 1536, taps: 5, fog: 5, bloom: true, contact: true },
  high: { scale: 1, max: 3, samples: 4, shadow: 2048, taps: 9, fog: 7, bloom: true, contact: true },
};

/** Owns the GL context and the frame graph: light field -> shadows -> HDR scene -> bloom -> composite. */
export class Engine {
  gl: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 1, 90);
  lf: LightField;
  post = new Post();
  look: Look = defaultLook();
  q: Quality = { ...QUALITY.high };
  focus = new THREE.Vector3();
  eye = new THREE.Vector3();
  yaw = Math.PI / 4;
  pitch = 0.92;
  dist = 20;
  time = 0;
  los = true;
  private snap = true;
  private fx = { hurt: 0, gray: 0, fade: 1, flash: 0, retro: 0 };
  key = {
    spot: false,
    pos: new THREE.Vector3(),
    dir: new THREE.Vector3(0.5, 0.8, 0.25).normalize(),
    color: new THREE.Color(0.4, 0.5, 0.7),
    range: 17,
    height: 4.6,
  };
  private shCam = new THREE.PerspectiveCamera(150, 1, 0.3, 24);
  private shOrtho = new THREE.OrthographicCamera(-20, 20, 20, -20, 1, 70);
  private shRT!: THREE.WebGLRenderTarget;
  private depthMat = depthMaterial();
  shake = 0;
  private shakeV = new THREE.Vector3();
  overlay = new THREE.Scene();
  w = 1;
  h = 1;
  dpr = 1;
  dynScale = 1;
  constructor(canvas: HTMLCanvasElement, preserve = false) {
    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: preserve,
      stencil: false,
    });
    this.gl.autoClear = false;
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.gl.info.autoReset = false;
    this.lf = new LightField(256);
    U.uGrunge.value = makeGrunge();
    this.camera.layers.enableAll();
    this.camera.layers.disable(CASTER);
    this.camera.layers.enable(0);
    this.shCam.layers.set(CASTER);
    this.shOrtho.layers.set(CASTER);
    this.setQuality(this.q);
    this.scene.matrixWorldAutoUpdate = true;
  }
  setQuality(q: Quality) {
    this.q = q;
    this.post.contact = q.contact;
    U.uMany.value = q.samples ? 1 : 0;
    this.shRT?.dispose();
    this.shRT?.depthTexture?.dispose();
    const dt = new THREE.DepthTexture(q.shadow, q.shadow, THREE.UnsignedIntType);
    dt.compareFunction = THREE.LessEqualCompare;
    dt.minFilter = dt.magFilter = THREE.LinearFilter;
    this.shRT = new THREE.WebGLRenderTarget(q.shadow, q.shadow, {
      depthTexture: dt,
      depthBuffer: true,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    U.uShT.value = dt;
    U.uShS.value.set(1 / q.shadow, 2.2);
    Q.shadowTaps = q.taps;
    this.scene.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
      if (m && !Array.isArray(m) && m.defines && 'SHADOW_TAPS' in m.defines) {
        m.defines.SHADOW_TAPS = q.taps;
        m.needsUpdate = true;
      }
    });
    this.post.comp.mat.defines.FOG_STEPS = q.fog;
    this.post.comp.mat.needsUpdate = true;
    if (this.w > 1) this.resize(this.w, this.h, this.dpr);
  }
  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h, false);
    const s = Math.min(this.q.scale, Math.sqrt((this.q.max * 1e6) / (w * h * dpr * dpr))) * this.dynScale;
    this.post.resize(Math.max(2, Math.round(w * dpr * s)), Math.max(2, Math.round(h * dpr * s)), this.q.samples);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  setFx(o: Partial<Engine['fx']>) {
    Object.assign(this.fx, o);
  }
  cut() {
    this.snap = true;
  }
  updateCamera() {
    const cp = Math.cos(this.pitch),
      sp = Math.sin(this.pitch);
    this.camera.position.set(
      this.focus.x + Math.sin(this.yaw) * cp * this.dist,
      this.focus.y + sp * this.dist,
      this.focus.z + Math.cos(this.yaw) * cp * this.dist,
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.focus);
    if (this.shake > 0) {
      const s = this.shake,
        t = this.time * 43;
      this.shakeV.set(Math.sin(t) * s, Math.sin(t * 1.31 + 2) * s, 0).applyQuaternion(this.camera.quaternion);
      this.camera.position.add(this.shakeV);
    }
    this.camera.updateMatrixWorld();
  }
  render(dt: number) {
    this.time += dt;
    const gl = this.gl;
    gl.info.reset();
    this.updateCamera();
    U.uTime.value = this.time;
    U.uCam.value.copy(this.camera.position);
    STATIC_FOCUS.set(this.eye.x, this.eye.y + 0.9, this.eye.z, 2.1);
    // light field (caller has already called lf.begin / lf.add)
    this.lf.render(gl, this.eye.x, this.eye.z, this.time, this.los, this.snap, dt);
    this.snap = false;
    U.uLF.value = this.lf.rt.textures[0];
    U.uLD.value = this.lf.rt.textures[1];
    U.uVis.value = this.lf.vis.texture;
    U.uRect.value.copy(this.lf.rect);
    // key light + shadows
    const k = this.key;
    U.uKeySpot.value = k.spot ? 1 : 0;
    U.uKeyCol.value.copy(k.color);
    let sc: THREE.Camera;
    if (k.spot) {
      U.uKeyPos.value.copy(k.pos);
      U.uKeyRange.value = k.range;
      const c = this.shCam;
      c.position.copy(k.pos);
      c.up.set(0, 0, -1);
      c.lookAt(k.pos.x, k.pos.y - 1, k.pos.z);
      c.updateMatrixWorld();
      sc = c;
    } else {
      U.uKeyDir.value.copy(k.dir);
      const c = this.shOrtho;
      const R = 21;
      const t = (2 * R) / this.q.shadow;
      c.left = -R;
      c.right = R;
      c.top = R;
      c.bottom = -R;
      c.updateProjectionMatrix();
      c.up.set(0, 1, 0);
      c.position.copy(k.dir).multiplyScalar(34).add(this.focus);
      c.lookAt(this.focus);
      c.updateMatrixWorld();
      const v = new THREE.Vector3().setFromMatrixPosition(c.matrixWorldInverse.copy(c.matrixWorld).invert());
      const m = c.matrixWorldInverse;
      m.elements[12] = Math.round(v.x / t) * t;
      m.elements[13] = Math.round(v.y / t) * t;
      c.matrixWorld.copy(m).invert();
      c.matrixAutoUpdate = false;
      c.matrixWorldAutoUpdate = false;
      sc = c;
    }
    U.uShM.value.multiplyMatrices((sc as THREE.PerspectiveCamera).projectionMatrix, sc.matrixWorldInverse);
    this.scene.overrideMaterial = this.depthMat;
    gl.setRenderTarget(this.shRT);
    gl.clear(false, true, false);
    forShadow(true);
    gl.render(this.scene, sc);
    forShadow(false);
    this.scene.overrideMaterial = null;
    // scene
    gl.setRenderTarget(this.post.scene);
    gl.setClearColor(0x000000, 1);
    gl.clear(true, true, false);
    gl.render(this.scene, this.camera);
    const bl = this.post.bloom(gl);
    const u = this.post.comp.mat.uniforms,
      L = this.look;
    u.tS.value = this.post.scene.texture;
    u.tB.value = bl;
    u.tD.value = this.post.scene.depthTexture;
    u.tLF.value = U.uLF.value;
    u.tVis.value = U.uVis.value;
    u.uRect.value.copy(this.lf.rect);
    u.uInvVP.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).invert();
    u.uCam.value.copy(this.camera.position);
    u.uPx.value.set(this.w * this.dpr, this.h * this.dpr);
    u.uTime.value = this.time;
    u.uExp.value = L.exposure;
    u.uSat.value = L.sat;
    u.uCon.value = L.contrast;
    u.uVig.value = L.vignette;
    u.uFogD.value = L.fogDen;
    u.uFogH.value = L.fogH;
    u.uHatch.value = L.hatch;
    u.uInk.value = L.ink;
    u.uBloom.value = L.bloom;
    u.uGrain.value = L.grain;
    u.uNear.value = this.camera.near;
    u.uFar.value = this.camera.far;
    u.uMinVis.value = U.uMinVis.value;
    u.uTint.value.copy(L.tint);
    u.uShT.value.copy(L.shadowTint);
    u.uFogC.value.copy(L.fogCol);
    u.uHurt.value = this.fx.hurt;
    u.uGray.value = this.fx.gray;
    u.uFade.value = this.fx.fade;
    u.uFlash.value = this.fx.flash;
    u.uRetro.value = this.fx.retro;
    const p = new THREE.Vector3(0, 0, 0).project(this.camera);
    u.uPan.value.set(-(p.x * 0.5 + 0.5) * this.w * this.dpr, -(p.y * 0.5 + 0.5) * this.h * this.dpr);
    this.post.shade(gl, u.uInvVP.value, this.camera.position, this.camera.projectionMatrix.elements[5]);
    this.post.show(gl, Math.round(this.w * this.dpr), Math.round(this.h * this.dpr));
  }
}
