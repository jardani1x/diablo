// Animation strips: every row one animation, every column a moment in it.
// window.strip({ model, gear, kind, rows: [[anim, hit, dur, extra?] | 'walk' | 'run' | 'idle' | 'die:0'], cols, yaw })
import * as THREE from 'three';
import { Engine } from '../src/render/engine';
import { Assets } from '../src/render/assets';
import { UnitView, Gear } from '../src/render/figures';
import { U, Q } from '../src/render/materials';
import { UNI, NOISE, LIGHT, BUMP } from '../src/render/glsl';
import type { Unit } from '../src/sim/types';
const e = new Engine(document.getElementById('c') as HTMLCanvasElement, true);
const W = innerWidth,
  H = innerHeight;
e.resize(W, H, 1);
const a = new Assets('/');
await a.load(() => {});
const gm = new THREE.ShaderMaterial({
  uniforms: { ...U },
  defines: { SHADOW_TAPS: Q.shadowTaps },
  vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `${UNI}${NOISE}${LIGHT}${BUMP} varying vec3 vW; void main(){ vec2 p=vW.xz; vec4 g=texture(uGrunge,p*.11), g2=texture(uGrunge,p*.6); vec3 al=mix(vec3(.10,.085,.07),vec3(.2,.17,.135),g.r*g2.r*1.8)*(.7+g2.g*.4); float ln=smoothstep(.03,.0,abs(fract(p.x+.5)-.5))+smoothstep(.03,.0,abs(fract(p.y+.5)-.5)); al*=1.-.25*ln; vec3 N=bump(vW,vec3(0,1,0),g2.r*.8,.03); Surf s=Surf(al,1.,N,.9,0.,0.); gl_FragColor=vec4(shade(s,vW,normalize(uCam-vW),p,1.,.05),1.); }`,
});
e.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), gm));
const occ = new THREE.DataTexture(new Uint8Array(64 * 64), 64, 64, THREE.RedFormat);
occ.needsUpdate = true;
e.lf.setOccluders(occ, 64, 64);
let shown: UnitView[] = [];
let id = 1;
const mk = (model: string, x: number, y: number, ang: number, kind: string): Unit =>
  ({
    id: id++,
    kind: kind === 'hero' ? 'player' : 'monster',
    team: kind === 'hero' ? 0 : 1,
    def: model,
    name: model,
    model,
    x,
    y,
    px: x,
    py: y,
    a: ang,
    r: 0.4,
    z: 0,
    pz: 0,
    lvl: 1,
    hp: 60,
    maxHp: 100,
    mp: 1,
    maxMp: 1,
    st: {} as any,
    speed: 4,
    dead: false,
    deadT: 0,
    act: null,
    buffs: [],
    cds: {},
    vx: 0,
    vy: 0,
    moving: false,
    kx: 0,
    ky: 0,
    stagger: 0,
    stun: 0,
    root: 0,
    fear: 0,
    hitFlash: 0,
    rank: 0,
    scale: 1,
    ghost: false,
    invuln: 0,
    stealth: 0,
    tags: [],
    form: 'human',
    spawnT: 0,
    data: {},
    light: 0,
    mass: 1,
    weaponKind: 'fist',
  }) as any;
(window as any).strip = (o: any) => {
  for (const s of shown) s.dispose();
  shown = [];
  const rows: any[] = o.rows;
  const cols = o.cols ?? 8,
    gx = o.gx ?? 1.9,
    gy = o.gy ?? 3;
  const ux = [Math.SQRT1_2, -Math.SQRT1_2],
    uy = [Math.SQRT1_2, Math.SQRT1_2];
  e.lf.begin(0, 0);
  const yaw = Math.PI / 4 + (o.yaw ?? 0.9);
  rows.forEach((r, j) => {
    for (let i = 0; i < cols; i++) {
      const cx = (i - (cols - 1) / 2) * gx,
        cy = (j - (rows.length - 1) / 2) * gy;
      const x = cx * ux[0] + cy * uy[0],
        y = cx * ux[1] + cy * uy[1];
      const model = Array.isArray(o.model) ? o.model[j] : o.model;
      const u = mk(model, x, y, yaw, o.kind ?? (/^hero_(?!wolf|bear)/.test(model) ? 'hero' : 'mob'));
      const v = new UnitView(u, a, model);
      const gear: Gear | undefined = Array.isArray(o.gear) ? o.gear[j] : o.gear;
      if (gear) v.setGear(gear);
      e.scene.add(v.group);
      shown.push(v);
      const f = i / Math.max(1, cols - 1);
      const dt = 1 / 60;
      const ctx = { dt, time: 0, alpha: 1, h: () => 0, hover: 0, flames: [], playerX: 0, playerY: 0, quality: 2 };
      v.stop = 0;
      for (let k = 0; k < 20; k++) v.update(ctx);
      if (typeof r === 'string') {
        const [n, q] = r.split(':');
        if (n === 'walk' || n === 'run') {
          const sp = q ? +q : n === 'run' ? 4.6 : 1.7;
          u.moving = true;
          const cyc = (1.2 + 0.31 * sp) / sp;
          const T = 1.2 + f * cyc;
          const s = Math.sin(u.a),
            c = Math.cos(u.a);
          const steps = Math.round(T / dt);
          u.x -= s * sp * dt * steps;
          u.y -= c * sp * dt * steps;
          v.x = u.x;
          v.y = u.y;
          for (let k = 0; k < steps; k++) {
            u.px = u.x;
            u.py = u.y;
            u.x += s * sp * dt;
            u.y += c * sp * dt;
            v.update(ctx);
          }
        } else if (n === 'die') {
          u.dead = true;
          u.kx = 0;
          v['dieK' as never] = 0 as never;
          const T = f * 0.95;
          u.dead = true;
          v.flinch(
            ...((+q === 0 ? [-Math.sin(u.a), -Math.cos(u.a)] : +q === 1 ? [Math.sin(u.a), Math.cos(u.a)] : [0, 0]) as [
              number,
              number,
            ]),
            0.01,
          );
          u.id = +q;
          for (let k = 0; k < Math.round(T / dt); k++) v.update(ctx);
        } else if (n === 'hurt') {
          v.flinch(
            ...((i & 1 ? [Math.sin(u.a), Math.cos(u.a)] : [-Math.sin(u.a), -Math.cos(u.a)]) as [number, number]),
            f,
          );
          v.update(ctx);
        } else if (n === 'stun') {
          u.stun = 1;
          for (let k = 0; k < i * 8; k++) v.update(ctx);
        } else for (let k = 0; k < i * 14; k++) v.update(ctx);
      } else {
        const [anim, hit, dur, ex] = r;
        const T = f * dur * 0.98;
        const act: any = {
          id: 'x',
          anim,
          t: 0,
          dur,
          hit: hit * dur,
          fired: false,
          aim: { x: 0, y: 0, a: u.a },
          lvl: 1,
          rate: 1,
          ...(ex ?? {}),
        };
        if (ex?.nth)
          for (let q = 0; q < ex.nth; q++) {
            u.act = { ...act };
            v.update(ctx);
            u.act = null;
            v.update(ctx);
            for (let k = 0; k < 20; k++) v.update(ctx);
          }
        u.act = act;
        const st = Math.max(1, Math.round(T / dt));
        for (let k = 0; k < st; k++) {
          act.t = Math.min(T, act.t + dt);
          if (ex?.jump) {
            const k0 = act.t / dur;
            if (k0 > 0.15 && k0 < 0.72) {
              act.move = { t0: 0.15 * dur, t1: 0.72 * dur };
              u.z = u.pz = Math.sin(((k0 - 0.15) / 0.57) * Math.PI) * 1.3;
            } else {
              act.move = null;
              u.z = u.pz = 0;
            }
          }
          v.update(ctx);
        }
      }
    }
  });
  for (const v of shown) {
    v.group.updateMatrixWorld(true);
    e.lf.add(v.x - 0.6, v.y + 1.3, 1.7, 3.6, 0.6, 0.36, 0.17, 0);
  }
  const span = Math.max((cols * gx) / (W / H), rows.length * gy * 0.8 + 1.4);
  e.dist = o.dist ?? (span / (2 * Math.tan(Math.PI / 12))) * 1.02;
  e.focus.set(0, 0.8, 0);
  e.eye.set(0, 0, 0);
  e.los = false;
  Object.assign(e.look, { fogDen: 0, exposure: 1.15, vignette: 0.2, hatch: 0.2, bloom: 0.2 });
  U.uAmbUp.value.set(0.06, 0.075, 0.1);
  U.uAmbDn.value.set(0.05, 0.036, 0.025);
  e.key.color.set(0.7, 0.72, 0.82);
  e.key.dir.set(-0.25, 0.75, 0.75).normalize();
  e.render(0.016);
  e.lf.begin(0, 0);
  return shown.length;
};
(window as any).ready = true;
