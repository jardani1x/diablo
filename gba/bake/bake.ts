// Runs in a page. Draws the browser game's world and figures with a true isometric camera, for the handheld build.
import * as THREE from 'three';
import { Engine } from '../../src/render/engine';
import { Assets } from '../../src/render/assets';
import { GroundInk } from '../../src/render/ink';
import { Kit, LevelView, type Flame } from '../../src/render/dresser';
import { Flames } from '../../src/render/batch';
import { UnitView, type Gear } from '../../src/render/figures';
import { Pass } from '../../src/render/post';
import { U } from '../../src/render/materials';
import { LOOKS, DAWN, applyLook, mixLook, type ZoneLook } from '../../src/render/looks';
import { build, IX, IY } from './zones';

const PPM = IX * Math.SQRT2, SS = 3, DIST = 600;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const e = new Engine(canvas, true); const assets = new Assets('/'); let ink: GroundInk, flames: Flames; const kit = new Kit();
e.setQuality({ scale: 1, max: 999, samples: 4, shadow: 2048, taps: 9, fog: 7, bloom: true });
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, DIST - 60, DIST + 60); cam.layers.enableAll(); cam.layers.disable(1); cam.layers.enable(0); (e as any).camera = cam;
e.yaw = Math.PI / 4; e.pitch = Math.asin(IY / IX); e.dist = DIST; e.los = false; e.key.spot = false; e.eye.set(1e4, 0, 1e4);
const posPass = new Pass(`uniform sampler2D tD; uniform mat4 uInv; void main(){ float d=texture(tD,vUv).r; vec4 c=uInv*vec4(vUv*2.-1.,d*2.-1.,1.); o=vec4(c.xyz/c.w, d>=1.?0.:1.); }`, { tD: { value: null }, uInv: { value: new THREE.Matrix4() } });
const covPass = new Pass(`uniform sampler2D tC, tD; void main(){ vec3 c=texture(tC,vUv).rgb; float d=texture(tD,vUv).r; float l=max(c.r,max(c.g,c.b)); o=vec4(c, d<1.||l>.3?1.:0.); }`, { tC: { value: null }, tD: { value: null } });
let covRT: THREE.WebGLRenderTarget;
let posRT: THREE.WebGLRenderTarget, outRT: THREE.WebGLRenderTarget, W = 0, H = 0;
function size(w: number, h: number) {
  if (w === W && h === H) return; W = w; H = h; cam.left = -w / 2 / PPM; cam.right = w / 2 / PPM; cam.top = h / 2 / PPM; cam.bottom = -h / 2 / PPM; cam.updateProjectionMatrix(); e.resize(w * SS, h * SS, 1);
  posRT?.dispose(); outRT?.dispose(); covRT?.dispose(); const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false } as const;
  posRT = new THREE.WebGLRenderTarget(w * SS, h * SS, { ...o, type: THREE.FloatType }); outRT = new THREE.WebGLRenderTarget(w * SS, h * SS, { ...o, type: THREE.UnsignedByteType }); covRT = outRT.clone();
}
/** World point that lands on a given picture pixel, on the ground. */
const at = (px: number, py: number) => [(px / IX + py / IY) / 2, (py / IY - px / IX) / 2];
function draw(cx: number, cy: number): { rgb: Uint8Array; pos: Float32Array } {
  const [x, z] = at(cx, cy); e.focus.set(x, 0, z); e.render(0);
  e.post.comp.draw(e.gl, outRT); posPass.mat.uniforms.tD.value = e.post.scene.depthTexture; posPass.mat.uniforms.uInv.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); posPass.draw(e.gl, posRT);
  const rgb = new Uint8Array(W * H * SS * SS * 4), pos = new Float32Array(W * H * SS * SS * 4); e.gl.readRenderTargetPixels(outRT, 0, 0, W * SS, H * SS, rgb); e.gl.readRenderTargetPixels(posRT, 0, 0, W * SS, H * SS, pos); return { rgb, pos };
}
const b64 = (a: Uint8Array) => { let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };

/** How the places are lit when there is no lantern to follow you about: everything a touch brighter and flatter than on a monitor. */
function look(style: string, dawn: boolean): ZoneLook {
  const z = LOOKS[style] ?? LOOKS.crypt; const out = { ...z, fogDen: z.fogDen * 0.5, vig: 0, minVis: 1, exp: z.exp * 1.5, sat: z.sat * 1.12 };
  if (z.spot) { out.spot = false; out.key = [0.62, 0.5, 0.4]; out.dir = [-0.35, 0.92, 0.3]; out.up = [0.03, 0.034, 0.05]; out.dn = [0.03, 0.021, 0.014]; out.exp = 1.7; }
  if (!dawn) return out; const d = { ...mixLook(z, DAWN, 1), vig: 0, minVis: 1, fogDen: 0.18 }; if (z.spot) { d.key = [2.4, 1.75, 1]; d.dir = [-0.45, 0.8, 0.4]; } return d;
}
function setLook(z: ZoneLook) { applyLook(e.look, z); e.look.vignette = 0; e.look.hatch = 0; e.look.grain = 0; e.look.ink = 0; e.look.bloom = 0.45; e.key.color.setRGB(...z.key); e.key.dir.set(...z.dir).normalize(); U.uAmbUp.value.setRGB(...z.up); U.uAmbDn.value.setRGB(...z.dn); U.uWet.value = z.wet; U.uMinVis.value = 1; }

// ------------------------------------------------------------------ places
let lv: LevelView | null = null; let level: ReturnType<typeof build>;
const api = {
  ready: false,
  open(id: string) {
    if (lv) { lv.group.removeFromParent(); lv.dispose(); } level = build(id); lv = new LevelView(level, assets, kit, ink); lv.seeAll(); e.scene.add(lv.group); e.lf.setOccluders(lv.occ, level.w, level.h);
    // things that never change belong to the picture; chests, urns and graves are sprites
    const fixed = level.objs.filter(o => ['waypoint', 'bigbell', 'stash', 'epitaph'].includes(o.kind)); let id_ = 1; lv.syncObjs(fixed.map(o => ({ id: id_++, state: 0, a: 0, r: 0.5, name: '', data: {}, t: 0, scale: 1, model: '', ...o })) as any, 0);
    for (const x of lv.exits) x.mesh.visible = true; lv.refresh(level.w / 2, level.h / 2, true);
  },
  /** One patch of ground, w x h pixels around a picture point. Returns colour and, per pixel, height above ground and ground depth. */
  patch(cx: number, cy: number, w: number, h: number, dawn: boolean) {
    size(w, h); const z = look(level.style, dawn); setLook(z); const [x, y] = at(cx, cy); ink.center(x, y); ink.begin(); e.lf.begin(x, y); const k = level.indoor ? 1 : 1.1;
    for (const l of level.lights) e.lf.add(l.x, l.y, l.z, l.r, l.c[0] * k * (dawn ? 0.4 : 1), l.c[1] * k * (dawn ? 0.4 : 1), l.c[2] * k * (dawn ? 0.4 : 1), 1);
    for (const o of level.objs) if (o.light && ['waypoint', 'bigbell'].includes(o.kind)) e.lf.add(o.x, o.y, 1.2, o.light[3], o.light[0] * k, o.light[1] * k, o.light[2] * k, 1);
    flames.mesh.visible = true; flames.update(lv!.flames, []); ink.render(e.gl, 1); e.cut(); const { rgb, pos } = draw(cx, cy);
    const col = new Uint8Array(w * h * 3), dep = new Uint8Array(w * h * 3);
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
      const o = (u + (h - 1 - v) * w) * 3; const s = [0, 0, 0]; let best = -1, hh = 0, key = 0;
      for (let b = 0; b < SS; b++) for (let a = 0; a < SS; a++) { const i = (u * SS + a + (v * SS + b) * W * SS) * 4; for (let c = 0; c < 3; c++) s[c] += (rgb[i + c] / 255) ** 2.2; }
      { const i = (u * SS + (SS >> 1) + (v * SS + (SS >> 1)) * W * SS) * 4; best = pos[i + 3]; hh = pos[i + 1]; key = (pos[i] + pos[i + 2]) * IY; }
      for (let c = 0; c < 3; c++) col[o + c] = Math.round((s[c] / (SS * SS)) ** (1 / 2.2) * 255); if (best > 0) { dep[o] = Math.max(0, Math.min(255, Math.round(hh * 32))); const q = Math.max(0, Math.min(65535, Math.round(key))); dep[o + 1] = q & 255; dep[o + 2] = q >> 8; }
    } return { col: b64(col), dep: b64(dep) };
  },
};

// ------------------------------------------------------------------ figures
export interface Fig { model: string; gear?: Gear; scale?: number; speed?: number; hero?: boolean; npc?: boolean; atk?: string; atk2?: string; cast?: string; hit?: number; ghost?: boolean; bright?: number; w: number; h: number; ax: number; ay: number; anims: string[]; dirs?: number[]; tint?: [number, number, number, number] }
const figLook: ZoneLook = { ...LOOKS.moor, key: [1.75, 1.7, 1.8], up: [0.13, 0.15, 0.21], dn: [0.1, 0.075, 0.055], exp: 1.5, sat: 1.12, con: 1.1, fogDen: 0, shade: [0.92, 0.97, 1.1] };
/** The six heroes stand in a harder light than the rest: less sky, more shadow, colours held back, so that iron looks like iron. */
const heroLook: ZoneLook = { ...figLook, key: [2.6, 2.45, 2.35], up: [0.1, 0.115, 0.16], dn: [0.06, 0.045, 0.035], exp: 1.42, sat: 0.92, con: 1.22 };
let seed = 1; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
function shot(x: number, y: number, z: number, f: { w: number; h: number; ax: number; ay: number }, fl: Flame[]): Uint8Array {
  size(f.w, f.h); const rx = f.w / 2 - f.ax, ry = f.h / 2 - f.ay; e.focus.set(x + (rx / IX + ry / IY) / 2, z, y + (ry / IY - rx / IX) / 2); ink.center(x, y); ink.begin(); ink.render(e.gl, 1); flames.mesh.visible = true; flames.update([], fl);
  e.lf.begin(x, y); e.lf.add(x + 1.5, y + 1.6, 1.6, 6, 1.5, 0.95, 0.5, 0); for (const q of fl) e.lf.add(q.x, q.z, q.y, 1.6, 0.9 / fl.length ** 0.8, 0.5 / fl.length ** 0.8, 0.2 / fl.length ** 0.8, 0); e.cut(); e.render(0); e.post.comp.draw(e.gl, outRT); covPass.mat.uniforms.tC.value = outRT.texture; covPass.mat.uniforms.tD.value = e.post.scene.depthTexture; covPass.draw(e.gl, covRT);
  const a = new Uint8Array(W * H * SS * SS * 4); e.gl.readRenderTargetPixels(covRT, 0, 0, W * SS, H * SS, a); const o = new Uint8Array(W * H * 4); const need = (SS * SS) / 2.2;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) { let n = 0; const s = [0, 0, 0]; for (let b = 0; b < SS; b++) for (let c = 0; c < SS; c++) { const i = (u * SS + c + (v * SS + b) * W * SS) * 4; if (!a[i + 3]) continue; n++; for (let k = 0; k < 3; k++) s[k] += (a[i + k] / 255) ** 2.2; } if (n < need) continue; const q = (u + (H - 1 - v) * W) * 4; for (let k = 0; k < 3; k++) o[q + k] = Math.round((s[k] / n) ** (1 / 2.2) * 255); o[q + 3] = 255; } return o;
}
const TIMES: Record<string, number[]> = { atk: [0.1, 0.27, 0.41, 0.51, 0.64, 0.84], atk2: [0.1, 0.27, 0.41, 0.51, 0.64, 0.84], cast: [0.14, 0.32, 0.46, 0.54, 0.7, 0.86], die: [0.09, 0.22, 0.4, 0.65, 1.4], hurt: [0.05], idle: [0, 0.92, 1.85, 2.77] };
const more = {
  /** Every frame of one creature facing one way: a list of [anim, frame, RGBA]. */
  figure(f: Fig, d: number): [string, number, string][] {
    if (e.q.shadow !== 1024) e.setQuality({ ...e.q, shadow: 1024, taps: 5, fog: 1, samples: 0, bloom: false });
    if (lv) { lv.group.removeFromParent(); lv = null; } const out: [string, number, string][] = []; setLook(f.hero ? heroLook : figLook); e.look.bloom = 0; e.look.exposure *= f.bright ?? 1; const sp = f.speed ?? 2.4, A = Math.PI / 4 + (d * Math.PI) / 4;
    for (const an of f.anims) {
      const real = Math.random; Math.random = rnd; seed = 77; const u: any = { id: 1, kind: f.hero ? 'player' : f.npc ? 'npc' : 'monster', team: f.hero ? 0 : 1, def: '', name: '', model: f.model, x: 0, y: 0, px: 0, py: 0, a: A, r: 0.4, z: 0, pz: 0, hp: 9, maxHp: 9, dead: false, deadT: 0, act: null, buffs: [], cds: {}, vx: 0, vy: 0, moving: false, kx: 0, ky: 0, stun: 0, root: 0, fear: 0, hitFlash: 0, rank: 0, scale: f.scale ?? 1, tags: [], data: {}, spawnT: 0, invuln: 0, tint: f.tint }; if (f.ghost) u.ghost = true;
      const v = new UnitView(u, assets, f.model); if (f.gear) v.setGear(f.gear); if (f.hero) for (const m of [v.main, /shield|orb|quiver/.test(f.gear?.off ?? '') ? null : v.off]) m?.scale.set(1.55, 1.14, 1.55); /* a true blade is thinner than a pixel */ e.scene.add(v.group); let fl: Flame[] = []; let T = 0;
      const step = (dt = 1 / 60) => { fl = []; T += dt; u.px = u.x; u.py = u.y; if (u.moving) { u.x += Math.sin(A) * sp * dt; u.y += Math.cos(A) * sp * dt; } if (u.act) u.act.t += dt; if (u.dead) u.deadT += dt; v.update({ dt, time: T, alpha: 1, h: () => 0, hover: -1, flames: fl, playerX: 0, playerY: 0, quality: 1 } as any); };
      const snap = (i: number) => { out.push([an, i, b64(shot(v.x, v.y, 0, f, fl))]); };
      if (an === 'walk') { u.moving = true; for (let i = 0; i < 90; i++) step(); const S = v as any; let last = S.step ?? 0; const human = v.rig === 'humanoid' && !v.meta.float; if (human) { for (let g = 0; g < 600 && Math.floor(S.step) === Math.floor(last); g++) { last = S.step; step(1 / 120); } for (let i = 0; i < 8; i++) { const goal = Math.floor(S.step) + i / 8; let g = 0; while (S.step < goal && g++ < 400) step(1 / 240); snap(i); } } else { const per = f.model === 'mon_crow' ? 0.36 : 0.62; for (let i = 0; i < 8; i++) { snap(i); for (let q = 0; q < 6; q++) step(per / 48); } } }
      else { for (let i = 0; i < 60; i++) step(); if (an === 'idle') { TIMES.idle.forEach((t, i) => { const t0 = T; void t0; while (T < 1 + t) step(); snap(i); }); }
        else if (an === 'hurt') { v.flinch(-Math.sin(A), -Math.cos(A), 1.1); step(); step(); snap(0); }
        else if (an === 'die') { u.dead = true; u.kx = -Math.sin(A); u.ky = -Math.cos(A); let i = 0; for (const t of TIMES.die) { while (u.deadT < t) step(); snap(i++); } }
        else { const nm = an === 'atk' ? f.atk ?? 'attack' : an === 'atk2' ? f.atk2 ?? 'attack2' : f.cast ?? 'cast'; u.act = { id: nm, anim: nm, t: 0, dur: 1, hit: 0.5, fired: false, aim: { x: Math.sin(A) * 3, y: Math.cos(A) * 3, a: A, target: null }, lvl: 1, rate: 1 }; let i = 0; for (const t of TIMES[an]) { while (u.act.t < t) step(); snap(i++); } } }
      v.group.removeFromParent(); (v as any).dispose(); Math.random = real;
    } return out;
  },
  /** A prop on its own, seen from the usual angle. */
  prop(name: string, a: number, s: number, f: { w: number; h: number; ax: number; ay: number }): string {
    if (lv) { lv.group.removeFromParent(); lv = null; } setLook(figLook); e.look.bloom = 0; const m = new THREE.Mesh(assets.geo(name), kit.plain); m.rotation.y = a; m.scale.setScalar(s); m.layers.enable(1); e.scene.add(m); const fl: Flame[] = []; const meta: any = assets.data(name).meta; const c = Math.cos(a), q = Math.sin(a);
    for (const [px, py, pz, r] of (meta.fire ?? []) as number[][]) fl.push({ x: (px * c + pz * q) * s, y: py * s, z: (-px * q + pz * c) * s, s: r * s, fire: r > 0.3, seed: 0.3, c: 0 }); for (const [, px, py, pz, r] of (meta.flames ?? []) as any[]) fl.push({ x: (px * c + pz * q) * s, y: py * s, z: (-px * q + pz * c) * s, s: r * s, fire: false, seed: 0.3, c: 0 });
    const r = b64(shot(0, 0, 0, f, fl)); m.removeFromParent(); return r;
  },
};
Object.assign(api, more);
export type Bake = typeof api & typeof more;
(window as any).bake = api; (window as any).__int = { e, assets, U, THREE, UnitView, flames: () => flames, size, draw, setLook, look };
assets.load(() => {}).then(() => { ink = new GroundInk(assets); flames = new Flames(); e.scene.add(flames.mesh); api.ready = true; }).catch(x => console.error(x));
export type { Flame, Gear };
