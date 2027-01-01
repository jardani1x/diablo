import * as THREE from 'three';
import type { Action, Unit } from '../sim/types';
import type { Assets } from './assets';
import type { Flame } from './dresser';
import { figureMaterial, FigureMaterial, outlineMaterial } from './materials';
import { makeSkeleton } from './meshes';
import { CASTER } from './engine';
import type { Fall, Falls } from './falls';
import { apply, applyDeath, Clip, CLIPS, gait, Gait, HB, LEN, phase, pose, settle, STANCE } from './pose';

const D = Math.PI / 180,
  TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** How each creature carries itself: stance, gait, and which clips its two attacks use. */
interface Style {
  st: string;
  g?: Partial<Gait>;
  a?: string[];
  a2?: string[];
  two?: boolean;
  quick?: number;
}
const claws = ['slash', 'slashL'],
  S: Record<string, Style> = {
    mon_gravewoken: { st: 'shamble', g: { limp: 0.75, stride: 0.8, arms: 0.3 }, a: ['grab', 'slash'] },
    mon_marrowman: { st: 'one', a: ['slash', 'slashB', 'chop'] },
    mon_marrowarcher: { st: 'bow' },
    mon_wickling: { st: 'imp', g: { stride: 0.8, sway: 2.2, arms: 0.4 }, a: ['chop', 'slash'], quick: 1.3 },
    mon_chandler: { st: 'pole', a: ['chop'] },
    mon_mourner: { st: 'pray', a: ['grab'] },
    mon_sineater: { st: 'heavy', g: { sway: 1.8, stride: 0.9 }, a: ['chopL', 'chop'], a2: ['grab'] },
    mon_bramblekin: { st: 'hunch', g: { stride: 1.1 }, a: claws, a2: ['grab'] },
    mon_fenwretch: { st: 'hunch', g: { stride: 0.9 }, a: claws, a2: ['grab'] },
    mon_flagellant: { st: 'one', a: ['chop', 'slash'] },
    mon_cantor: { st: 'pole' },
    mon_tollman: { st: 'two', g: { sway: 1.5 }, a: ['slash2', 'chop2'], a2: ['chop2'], two: true },
    mon_gargoyle: { st: 'hunch', g: { stride: 1.2 }, a: claws, a2: ['grab'] },
    mon_delver: { st: 'hunch', a: ['chop'] },
    mon_cinderdead: { st: 'shamble', g: { limp: 0.3, arms: 0.8 }, a: ['grab', 'slashL'] },
    mon_sunblind: { st: 'shamble', g: { limp: 0.4 }, a: claws, a2: ['grab'] },
    mon_gilded: { st: 'two', g: { sway: 0.7 }, a: ['slash2', 'chop2', 'thrust2'], two: true },
    mon_kin: { st: 'one', a: ['chop', 'slash', 'slashB'] },
    mon_watchbow: { st: 'bow' },
    mon_watchpike: { st: 'spear', a: ['thrust2'], two: true },
    mon_watchcandle: { st: 'pole', a: ['cast'] },
    mon_strawsister: { st: 'scare' },
    boss_marrow: { st: 'two', g: { sway: 1.2 }, a: ['slash2', 'slash2B'], a2: ['slash2'], two: true },
    boss_cantor: { st: 'float', a: ['chop'], a2: ['cast'] },
    boss_aurel: { st: 'two', a: ['slash2', 'slash2B', 'chop2'], a2: ['chop2'], two: true },
    boss_sexton: { st: 'two', a: ['slash2', 'chop2'], a2: ['chop2'], two: true },
    npc_ysolde: { st: 'pole' },
    npc_dunstan: { st: 'one' },
    npc_agnes: { st: 'pray' },
    npc_thimblerig: { st: 'none' },
    npc_maud: { st: 'pole' },
    npc_pell: { st: 'pole' },
    default: { st: 'none', a: claws },
  };
const HERO_ST: Record<string, string> = {
  sword: 'one',
  axe: 'one',
  mace: 'one',
  dagger: 'claws',
  wand: 'one',
  great: 'two',
  maul: 'two',
  spear: 'spear',
  staff: 'pole',
  bow: 'bow',
  fist: 'none',
  claw: 'claws',
};
const STANCES: Record<string, Float32Array> = {};
for (const k in STANCE) STANCES[k] = pose(STANCE[k]);
/** Clips whose clock is the action itself, not wind-up/strike. */
const LINEAR = new Set(['spin', 'whirl', 'channel', 'charge', 'dodge', 'dig', 'push']);
const v1 = new THREE.Vector3(),
  v2 = new THREE.Vector3(),
  v3 = new THREE.Vector3(),
  q1 = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  m1 = new THREE.Matrix4(),
  X = new THREE.Vector3(),
  Y = new THREE.Vector3(),
  Z = new THREE.Vector3(),
  XAX = new THREE.Vector3(1, 0, 0);

/** Two-bone reach: put the hand on a world point with the elbow pushed toward a pole. */
function reach(
  parent: THREE.Object3D,
  up: THREE.Bone,
  fore: THREE.Bone,
  hand: THREE.Bone,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  w: number,
) {
  if (w <= 0.001) return;
  m1.copy(parent.matrixWorld).invert();
  const T = v1.copy(target).applyMatrix4(m1).sub(up.position);
  const P = v2.copy(pole).transformDirection(m1);
  const a = fore.position.length(),
    b = hand.position.length() + 0.05;
  const d = clamp(T.length(), Math.abs(a - b) + 0.02, a + b - 0.004);
  T.normalize();
  const ca = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1),
    sa = Math.sqrt(1 - ca * ca);
  const e = P.addScaledVector(T, -P.dot(T));
  if (e.lengthSq() < 1e-6) e.set(0, -1, 0.1).addScaledVector(T, -T.y);
  e.normalize();
  const u = v3.copy(T).multiplyScalar(ca).addScaledVector(e, sa);
  const flex = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  Y.copy(u).negate();
  Z.copy(T)
    .multiplyScalar(d)
    .addScaledVector(u, -a - b * Math.cos(flex));
  if (Z.lengthSq() < 1e-8) Z.copy(e).negate();
  Z.addScaledVector(Y, -Z.dot(Y)).normalize();
  X.crossVectors(Y, Z);
  m1.makeBasis(X, Y, Z);
  q1.setFromRotationMatrix(m1);
  up.quaternion.slerp(q1, w);
  q2.setFromAxisAngle(XAX, -flex);
  fore.quaternion.slerp(q2, w);
}

/** Orientation of something held: +Y along (az, el), +X along the cutting edge. */
function aimQ(az: number, el: number, ed: number, out: THREE.Quaternion) {
  const sa = Math.sin(az),
    ca = Math.cos(az),
    se = Math.sin(el),
    ce = Math.cos(el),
    s = Math.sin(ed),
    c = Math.cos(ed);
  Y.set(sa * ce, se, ca * ce);
  X.set(ca * c + sa * se * s, -ce * s, -sa * c + ca * se * s).normalize();
  Z.crossVectors(X, Y);
  return out.setFromRotationMatrix(m1.makeBasis(X, Y, Z));
}
const HOLD = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),
  PALM_R = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI),
  PALM_L = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
const g1 = new THREE.Vector3(),
  g2 = new THREE.Vector3(),
  pl = new THREE.Vector3(),
  qa = new THREE.Quaternion(),
  qb = new THREE.Quaternion(),
  qc = new THREE.Quaternion();

export interface Gear {
  main?: string;
  off?: string;
  tint?: [number, number, number, number];
  kind?: string;
}
export interface ViewCtx {
  dt: number;
  time: number;
  alpha: number;
  h: (x: number, y: number) => number;
  hover: number;
  flames: Flame[];
  playerX: number;
  playerY: number;
  quality: number;
  /** Who falls, and onto what; null while there is none (falls.ts). */
  falls?: Falls | null;
}
type Pose = [THREE.Vector3, THREE.Quaternion][];
/** How the dead came to lie, for when they are seen again. */
interface Laid {
  a: number;
  turn: THREE.Euler;
  bones: Pose;
}
const laid = new WeakMap<Unit, Laid>();

/** One creature on screen: a skinned body, what it holds, and everything that makes it move. */
export class UnitView {
  group = new THREE.Group();
  mesh!: THREE.SkinnedMesh;
  b!: Record<string, THREE.Bone>;
  mat!: FigureMaterial;
  /** For what is in the hands: the same flashes, no pictures. */
  private held!: FigureMaterial;
  rig = '';
  model = '';
  meta: any = {};
  x = 0;
  y = 0;
  z = 0;
  a = 0;
  gh = 0;
  speed = 0;
  gone = 0;
  visible = true;
  height = 1.8;
  private pose = new Float32Array(LEN);
  private base = new Float32Array(LEN);
  private from = new Float32Array(LEN);
  private blend = 1;
  private blendT = 0.1;
  private act: Action | null = null;
  private clip: Clip | null = null;
  private name = '';
  private n = 0;
  private hits = -1;
  private runK = 0;
  private runR = 0;
  private step = Math.random();
  private fl = 0;
  private flx = 0;
  private flz = 0;
  stop = 0;
  private age = Math.random() * 100;
  private die = -1;
  private dieK = 0;
  private cape = [0.1, 0.05, 0.05, 0, 0, 0];
  private capeV = [0, 0, 0, 0, 0, 0];
  private lastA = 0;
  private lean = 0;
  private style: Style = S.default;
  private L1 = 0.44;
  private L2 = 0.42;
  private bonesList: (THREE.Bone | undefined)[] = [];
  private flameB: { b: THREE.Object3D; p: THREE.Vector3; r: number; f: Flame }[] = [];
  private jaw = 0;
  private blockT = 0;
  private landT = 0;
  private posed = '';
  private poseK = 0;
  main: THREE.Mesh | null = null;
  off: THREE.Mesh | null = null;
  arrow: THREE.Mesh | null = null;
  private grip2: number | null = null;
  private bow = false;
  private shield = false;
  private orb = false;
  private gearKey = '';
  kind = 'none';
  tip = new THREE.Vector3();
  grip = new THREE.Vector3();
  tipOn = 0;
  foot = 0;
  onFoot?: (v: UnitView) => void;
  dissolve = 0;
  shadowR = 0.5;
  private wpar: 'R' | 'L' = 'R';
  constructor(
    public u: Unit,
    private assets: Assets,
    model: string,
  ) {
    this.build(model);
    this.x = u.x;
    this.y = u.y;
    this.a = this.lastA = u.a;
    this.z = u.z;
    if (u.dead) {
      this.die = 9;
      this.dieK = u.id % 3;
      const l = laid.get(u);
      if (l && l.bones.length === this.mesh.skeleton.bones.length) {
        this.lies = true;
        this.a = this.lastA = l.a;
        this.mesh.rotation.copy(l.turn);
        this.was = this.lay();
        this.lay(l.bones);
      }
    }
  }
  private fall: Fall | null = null;
  /** It fell, and has come to rest. */
  private lies = false;
  /** What hit it last: which way it was going, and how much harder than it took. */
  blow = { x: 0, y: 0, over: 0 };
  /** How its bones were before it fell. */
  private was: Pose | null = null;
  /** How its bones are; or puts them so. */
  private lay(to?: Pose): Pose {
    const all = this.mesh.skeleton.bones;
    to?.forEach(([p, q], i) => {
      all[i].position.copy(p);
      all[i].quaternion.copy(q);
    });
    return to ?? all.map(b => [b.position.clone(), b.quaternion.clone()]);
  }
  /** It is alive again. */
  private rise() {
    if (this.was) this.lay(this.was);
    this.was = this.fall = null;
    this.lies = false;
  }
  /** True if it falls by itself or has done so; otherwise it is to lie down the old way. */
  private tumbles(c: ViewCtx): boolean {
    if (this.lies) return true;
    if (this.fall) {
      this.fall.pose(this.b);
      if (this.fall.done) {
        this.fall = null;
        this.lies = true;
        laid.set(this.u, {
          a: this.a,
          turn: this.mesh.rotation.clone(),
          bones: this.lay(),
        });
      }
      return true;
    }
    const u = this.u;
    if (this.die >= 0 || !c.falls || u.boss || this.meta.float || u.data.pose || u.data.laid !== undefined)
      return false;
    if (c.falls.busy) return true;
    this.group.updateMatrixWorld(true);
    const { x, y, over } = this.blow,
      k = 0.55 + 1.3 * over;
    this.fall = c.falls.drop(this.assets.data(this.model), this.b, v1.set(x * k, 0, y * k), over);
    if (!this.fall) return false;
    this.was = this.lay();
    this.die = 0;
    this.act = null;
    this.clip = null;
    if (u.data.key || u.noCorpse) this.dissolve = Math.max(this.dissolve, 0.01);
    return true;
  }

  private build(model: string) {
    if (this.hull) {
      (this.hull.material as THREE.Material).dispose();
      this.hull = null;
    }
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.skeleton.dispose();
      this.mat.dispose();
      if (this.held !== this.mat) this.held.dispose();
    }
    this.model = model;
    const d = this.assets.data(model);
    const sk = makeSkeleton(d);
    const skin = this.assets.skin(model);
    this.mat = figureMaterial(skin);
    this.held = skin ? figureMaterial(null, this.mat) : this.mat;
    this.mesh = new THREE.SkinnedMesh(this.assets.geo(model), this.mat);
    this.mesh.add(sk.bones[0]);
    this.mesh.bind(sk.skeleton, new THREE.Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(CASTER);
    this.b = sk.map;
    this.meta = d.meta;
    this.rig = d.meta.rig;
    this.height = d.meta.height;
    this.group.add(this.mesh);
    this.group.rotation.order = 'YXZ';
    this.style = S[model] ?? S.default;
    this.bonesList = HB.map(n => this.b[n]);
    if (this.b.shinL) {
      this.L1 = this.b.shinL.position.length();
      this.L2 = this.b.footL?.position.length() ?? 0.4;
    }
    this.flameB = ((d.meta.flames ?? []) as [string, number, number, number, number][]).map(([bn, x, y, z, r], i) => {
      const bone = this.b[bn] ?? this.b.root;
      const bd = d.bones.find(q => q.name === bone.name)!;
      const inv = new THREE.Matrix4()
        .set(
          bd.rot[0],
          bd.rot[1],
          bd.rot[2],
          bd.pos[0],
          bd.rot[3],
          bd.rot[4],
          bd.rot[5],
          bd.pos[1],
          bd.rot[6],
          bd.rot[7],
          bd.rot[8],
          bd.pos[2],
          0,
          0,
          0,
          1,
        )
        .invert();
      return {
        b: bone,
        p: new THREE.Vector3(x, y, z).applyMatrix4(inv),
        r,
        f: { x: 0, y: 0, z: 0, s: r, fire: r > 0.3, seed: (this.u.id * 0.37 + i * 0.21) % 1, c: 0 },
      };
    });
    if (this.meta.ghost) this.mat.uniforms.uGhost.value = this.meta.ghost;
    this.gearKey = '';
    this.main = this.off = this.arrow = null;
    this.shadowR = this.rig === 'quad' ? 0.75 : this.rig === 'fly' ? 0.35 : 0.52;
    if (this.meta.weapon) this.setGear({ main: this.meta.weapon });
    if (this.u.tint) this.mat.uniforms.uTintC.value.set(...this.u.tint);
  }
  /** Put things in hands. Bows, shields and orbs belong to the left. */
  setGear(g: Gear) {
    const k = JSON.stringify(g);
    if (k === this.gearKey) return;
    this.gearKey = k;
    for (const m of [this.main, this.off, this.arrow]) m?.removeFromParent();
    this.main = this.off = this.arrow = null;
    this.grip2 = null;
    this.bow = this.shield = this.orb = false;
    if (g.kind) this.kind = g.kind;
    if (this.rig !== 'humanoid') return;
    const mk = (n?: string) => {
      if (!n || !this.assets.has(n)) return null;
      const m = new THREE.Mesh(this.assets.geo(n), this.held);
      m.frustumCulled = false;
      m.layers.enable(CASTER);
      return m;
    };
    const hold = (m: THREE.Mesh, side: 'L' | 'R') => {
      m.position.set(0, -0.09, 0);
      m.rotation.set(Math.PI / 2, 0, 0);
      this.b['hand' + side].add(m);
    };
    this.main = mk(g.main);
    if (this.main) {
      const mt = this.assets.data(g.main!).meta;
      if (/bow/.test(g.main!)) {
        this.bow = true;
        this.group.add(this.main);
        this.arrow = mk('proj_arrow');
        if (this.arrow) {
          this.group.add(this.arrow);
          this.arrow.visible = false;
        }
      } else if (mt.hand === 'L') {
        hold(this.main, 'L');
        this.wpar = 'L';
      } else {
        hold(this.main, 'R');
        this.wpar = 'R';
        this.grip2 = mt.grip2 ?? null;
      }
    }
    this.off = mk(g.off);
    if (this.off) {
      if (/shield/.test(g.off!)) {
        this.shield = true;
        this.group.add(this.off);
      } else if (/orb/.test(g.off!)) {
        this.orb = true;
        this.group.add(this.off);
      } else if (/quiver/.test(g.off!)) {
        this.off.position.set(-0.07, 0.1, -0.2);
        this.off.rotation.set(0.12, 0, 0.42);
        this.b.chest.add(this.off);
      } else hold(this.off, 'L');
    }
    if (g.tint) this.mat.uniforms.uTintC.value.set(...g.tint);
  }
  private stance(): string {
    const st = this.style;
    if (this.u.kind === 'player' || this.model === 'hero_assassin') {
      const k = (this.u.data.stands as string) ?? HERO_ST[this.kind] ?? 'none';
      return this.shield && k === 'one' ? 'shield' : k;
    }
    return st.st;
  }
  private pick(anim: string): string {
    const st = this.style,
      n = this.n,
      k = this.kind;
    if (this.u.kind === 'player' || (this.model === 'hero_assassin' && this.main)) {
      if (anim === 'slash')
        return k === 'great' || k === 'maul'
          ? ['slash2', 'slash2B', 'chop2'][n % 3]
          : k === 'axe' || k === 'mace'
            ? ['chop', 'slashB'][n % 2]
            : ['slash', 'slashB'][n % 2];
      if (anim === 'claw') return claws[n % 2];
      if (anim === 'thrust' && (k === 'spear' || k === 'staff')) return 'thrust2';
      if (anim === 'flurry')
        return k === 'great' || k === 'maul'
          ? ['slash2', 'slash2B'][n % 2]
          : this.off && !this.shield && !this.orb
            ? claws[n % 2]
            : ['slash', 'slashB', 'chop'][n % 3];
      if (anim === 'attack') return claws[n % 2];
      if (anim === 'cast' && k === 'spear') return 'cast';
      return anim;
    }
    if (anim === 'attack') {
      const l = st.a ?? claws;
      return l[n % l.length];
    }
    if (anim === 'attack2') {
      const l = st.a2 ?? st.a ?? claws;
      return l[n % l.length];
    }
    if (anim === 'flurry') {
      const l = st.two ? ['slash2', 'slash2B'] : claws;
      return l[n % l.length];
    }
    return anim;
  }
  flinch(dx: number, dy: number, k: number) {
    const s = Math.sin(this.a),
      c = Math.cos(this.a);
    const l = Math.hypot(dx, dy) || 1;
    this.fl = Math.min(1.3, Math.max(this.fl, k));
    this.flz = (dx * s + dy * c) / l;
    this.flx = (dx * c - dy * s) / l;
  }
  block() {
    this.blockT = 0.3;
  }
  private hull: THREE.SkinnedMesh | null = null;
  /** Stand out against whatever is burning in front: an edge round the body, drawn last. `k` is where it should get to. */
  stand(k: number, dt: number) {
    let m = this.hull;
    if (!m) {
      if (!k) return;
      m = this.hull = new THREE.SkinnedMesh(this.mesh.geometry, outlineMaterial());
      m.bind(this.mesh.skeleton, this.mesh.bindMatrix);
      m.frustumCulled = false;
      m.renderOrder = 12;
      this.mesh.add(m);
    }
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    u.uK.value += (k - u.uK.value) * Math.min(1, dt * 7);
    u.uW.value = 0.022 + 0.012 * (this.u.scale || 1);
    m.visible = u.uK.value > 0.02;
  }
  private begin(name: string, t: number) {
    this.from.set(this.pose);
    this.blend = 0;
    this.blendT = t;
    this.name = name;
    this.clip = CLIPS[name] ?? CLIPS.slash;
  }

  /** Returns false once the view may be thrown away. */
  update(c: ViewCtx): boolean {
    const u = this.u;
    const dt = c.dt;
    this.age += dt;
    const nx = lerp(u.px, u.x, c.alpha),
      ny = lerp(u.py, u.y, c.alpha);
    const mv = Math.hypot(nx - this.x, ny - this.y);
    if (dt > 0) this.speed += ((mv > 3 ? 0 : mv / dt) - this.speed) * Math.min(1, dt * 14);
    this.x = nx;
    this.y = ny;
    this.z = lerp(u.pz ?? u.z, u.z, c.alpha);
    let da = u.a - this.a;
    da -= Math.round(da / TAU) * TAU;
    const frozen = u.stun > 0 && u.buffs.some(b => b.id === 'freeze');
    if (!u.dead && !frozen) this.a += da * Math.min(1, dt * (u.kind === 'player' ? 24 : 13));
    const turn = clamp((this.a - this.lastA) / Math.max(dt, 1e-3), -8, 8);
    this.lastA = this.a;
    this.lean += (clamp(-turn * 0.045, -0.24, 0.24) * ss(1, 4, this.speed) - this.lean) * Math.min(1, dt * 7);
    this.gh = c.h(this.x, this.y);
    this.group.position.set(this.x, this.gh + this.z, this.y);
    this.group.rotation.set(0, this.a, 0);
    this.group.scale.setScalar(u.scale || 1);
    this.group.visible =
      this.visible && !(u.data.buried && this.rig !== 'worm' && u.spawnT <= 0 && !u.dead) && this.dissolve < 0.99;
    if (!this.group.visible) {
      this.tipOn = 0;
      return this.dissolve < 0.99;
    }
    const M = this.mat.uniforms;
    M.uBase.value.set(this.x, this.y);
    M.uFlash.value =
      (u.kind === 'player' ? u.hitFlash * 0.03 : u.hitFlash * 0.14) * (u.dead ? Math.max(0, 1 - u.deadT * 9) : 1);
    let fr = 0;
    for (const b of u.buffs)
      if (b.id === 'freeze') fr = 1;
      else if (b.id === 'chill') fr = Math.max(fr, 0.5);
    M.uFrost.value += (fr - M.uFrost.value) * Math.min(1, dt * 9);
    const hov = c.hover === u.id;
    const el = u.rank;
    if (hov) M.uRimC.value.setRGB(u.team === 1 ? 0.95 : 0.5, u.team === 1 ? 0.3 : 0.62, u.team === 1 ? 0.12 : 0.4);
    else if (el === 1) M.uRimC.value.setRGB(0.12, 0.2, 0.5);
    else if (el === 2) M.uRimC.value.setRGB(0.5, 0.34, 0.06);
    else M.uRimC.value.setRGB(0.06, 0.08, 0.12);
    M.uGhost.value = Math.max(this.meta.ghost ?? 0, u.ghost ? 0.5 : 0, u.stealth ? 0.72 : 0);
    if (this.dissolve > 0) {
      this.dissolve = Math.min(1, this.dissolve + dt * 1.25);
    }
    M.uDiss.value = this.dissolve;
    const t = frozen ? 0 : dt;
    this.foot = 0;
    if (this.rig === 'humanoid' || this.model === 'mon_strawsister') this.human(t, c);
    else if (this.rig === 'quad') this.quad(t, c);
    else this.other(t);
    if (u.spawnT > 0 && !u.dead && !this.posed) {
      const k = ss(0, 0.7, u.spawnT);
      if (u.team === 1 || this.rig === 'plant' || this.model === 'mon_strawsister')
        this.group.position.y -= k * this.height * (u.scale || 1) * 1.05;
      else M.uDiss.value = Math.max(M.uDiss.value, k * 0.95);
    }
    this.group.updateMatrixWorld(true);
    for (const f of this.flameB) {
      v1.copy(f.p).applyMatrix4(f.b.matrixWorld);
      f.f.x = v1.x;
      f.f.y = v1.y;
      f.f.z = v1.z;
      f.f.s = f.r * (u.scale || 1);
      if (!u.dead) c.flames.push(f.f);
    }
    return this.dissolve < 0.99;
  }

  // ---------------------------------------------------------------- people
  private human(dt: number, c: ViewCtx) {
    const u = this.u,
      P = this.pose,
      B = this.base,
      st = this.style;
    const sc = u.scale || 1;
    const stance = this.stance();
    const hipY = (this.meta.hipY ?? 0.9) as number,
      LS = hipY / 0.93;
    if (u.dead) {
      if (!this.tumbles(c)) {
        this.death(dt);
        this.write(P);
      } else P.fill(0);
      this.hold(0);
      this.capeSim(dt, 0, true);
      return;
    }
    this.die = -1;
    this.rise();
    // stance and breath
    const S0 = STANCES[stance] ?? STANCES.none;
    B.set(S0);
    const br = Math.sin(this.age * 1.7),
      br2 = Math.sin(this.age * 0.83 + 1);
    B[6] += br * 1.6 * D;
    B[3] += br * 0.8 * D;
    B[20] += br * 0.9 * D;
    B[32] -= br * 0.9 * D;
    B[64] += br * 0.008;
    B[67] += br * 0.9 * D;
    if (!this.main) B[75] = 0;
    B[13] += br2 * 5 * D * (1 - this.runK);
    B[12] += br * 1.2 * D;
    B[1] += br2 * 1.6 * D;
    if (u.kind === 'npc' && this.model !== 'npc_agnes') {
      B[13] += Math.sin(this.age * 0.31 + u.id) * 16 * D;
      B[7] += Math.sin(this.age * 0.27 + u.id) * 5 * D;
    }
    if (st.st === 'imp') {
      B[2] += Math.sin(this.age * 6) * 3 * D;
      B[14] += Math.sin(this.age * 5) * 8 * D;
    }
    if (st.st === 'shamble') {
      B[14] += Math.sin(this.age * 1.1) * 8 * D;
      B[5] += Math.sin(this.age * 0.9) * 3 * D;
    }
    settle(B, this.L1, this.L2, 1);
    // walking
    const flo = !!this.meta.float;
    const mv = !u.act?.move && (u.moving || this.speed > 0.6) ? 1 : 0;
    this.runK += (mv * ss(0.15, 0.9, this.speed) - this.runK) * Math.min(1, dt * 12);
    const sp = this.speed / sc;
    this.runR += (ss(2, 3.9, sp) - this.runR) * Math.min(1, dt * 8);
    if (!flo) {
      const str = (1.2 + 0.31 * sp) * LS * (st.g?.stride ?? 1);
      const old = this.step;
      this.step += (dt * sp) / str;
      if (this.runK > 0.4 && Math.floor(old * 2 + 0.1) !== Math.floor(this.step * 2 + 0.1)) {
        this.foot = Math.floor(this.step * 2 + 0.1) & 1 ? 1 : -1;
      }
      const two = this.grip2 !== null || this.bow;
      gait(
        B,
        this.step,
        this.runK,
        this.runR,
        (st.g as Gait) ?? { stride: 1, run: 1 },
        this.L1,
        this.L2,
        two ? 0.15 : 1,
        two || this.shield ? 0.3 : 1,
      );
      const k = this.runK,
        r = this.runR,
        q = Math.sin(this.step * TAU + 0.5);
      if (!this.main) B[75] = 0;
      else if (stance === 'one' || stance === 'shield' || stance === 'claws') {
        B[65] -= k * (0.1 * r + q * (0.07 + 0.07 * r));
        B[64] += k * r * 0.06;
        B[66] -= k * r * 88 * D;
        B[67] += k * r * 14 * D;
      } else {
        B[65] -= k * q * 0.045;
        B[63] += k * q * 0.03;
        B[66] += k * q * 6 * D;
        B[67] += k * (Math.abs(q) * 4 - 6 * r) * D;
      }
    } else {
      B[58] += Math.sin(this.age * 1.5) * 0.06 + 0.12;
      const k = Math.min(1, this.speed / 2.5);
      B[0] += 16 * D * k;
      B[39] += 14 * D * k;
      B[48] += 20 * D * k;
      B[12] -= 12 * D * k;
    }
    B[2] += this.lean * 0.6;
    B[5] += this.lean * 0.4;
    P.set(B);
    // acting
    const a = u.act;
    let bowW = 0,
      draw = 0,
      tilt = 0,
      spin = 0;
    this.tipOn = 0;
    if (a !== this.act) {
      if (a) {
        this.n++;
        this.hits = -1;
        this.begin(this.pick(a.anim), 0.075);
        this.stop = 0;
        this.landT = 0;
      } else {
        this.from.set(this.last);
        this.blend = 0;
        this.blendT = 0.16;
        this.clip = null;
        this.name = '';
      }
      this.act = a;
    }
    if (a && this.clip) {
      let ph: number;
      const nm = this.name;
      const at = Math.max(0, a.t - (1 - c.alpha) * (1 / 60) - this.stop);
      this.stop = Math.max(0, this.stop - dt * 0.55);
      if (a.skill?.hits && !a.channel) {
        const H = a.skill.hits;
        let i = 0;
        while (i < H.length - 1 && a.t > H[i] * a.dur + 0.03) i++;
        if (i !== this.hits) {
          if (this.hits >= 0) {
            this.n++;
            this.begin(this.pick(a.anim), 0.05);
          }
          this.hits = i;
        }
        const h0 = i ? H[i - 1] * a.dur + 0.03 : 0,
          h1 = H[i] * a.dur;
        ph = phase(a.t - h0, h1 - h0, i === H.length - 1 ? a.dur - h0 : (h1 - h0) * 1.6);
      } else if (nm === 'leap') {
        if (a.move) {
          ph = 0.3 + 0.7 * clamp((a.t - a.move.t0) / Math.max(0.05, a.move.t1 - a.move.t0), 0, 1);
          this.landT = a.t;
        } else if (this.landT) ph = 1 + clamp((a.t - this.landT) / Math.max(0.08, a.dur - this.landT), 0, 1);
        else ph = Math.min(0.3, (a.t / Math.max(0.05, a.hit)) * 0.3);
      } else if (a.channel) {
        ph =
          nm === 'whirl'
            ? 1
            : a.anim === 'shootfast'
              ? (() => {
                  const r = a.skill?.tick ? a.skill.tick / a.rate : 0.2;
                  const k = clamp(1 - (a.chT ?? 0) / r, 0, 1);
                  return k < 0.25 ? 1 + k * 0.6 : 0.45 + ((k - 0.25) / 0.75) * 0.55;
                })()
              : Math.min(1.45, a.t * 5);
      } else if (nm === 'charge') ph = a.move ? Math.min(1.4, a.t * 6) : 1.6 + 0.4 * clamp(a.t / a.dur, 0, 1);
      else if (nm === 'dodge') ph = clamp((a.t / a.dur) * 2, 0, 2);
      else if (LINEAR.has(nm))
        ph = a.t < a.hit ? at / Math.max(0.02, a.hit) : 1 + clamp((a.t - a.hit) / Math.max(0.05, a.dur - a.hit), 0, 1);
      else ph = phase(at, a.hit, a.dur);
      const legs = this.clip.legs ? 1 : 1 - this.runK * 0.92;
      apply(this.clip, ph, P, legs);
      if (this.clip.bow && this.bow) {
        bowW = nm.startsWith('shoot') ? ss(0.05, 0.42, ph) * (1 - ss(1.35, 1.95, ph)) : 0;
        draw = ph < 1.0 ? ss(0.38, 0.92, ph) : 0;
        tilt = this.clip.tilt ?? 0;
      }
      if (this.clip.spin) {
        spin = this.clip.spin > 9 ? a.t * 14.5 : TAU * ss(0.45, 1.35, ph);
        if (this.clip.spin < 9 && ph >= 1.35) spin = 0;
      }
      this.tipOn =
        ph > 0.72 && ph < 1.28 && !/cast|howl|channel|shoot|dodge|push|dig/.test(nm) ? 1 : nm === 'whirl' ? 1 : 0;
      if (a.uninterruptible && ph > 0.35 && ph < 0.6 && a.hit > 0.6) {
        P[6] += Math.sin(this.age * 41) * 0.8 * D;
        P[30] += Math.sin(this.age * 37) * 1.1 * D;
      }
    }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / this.blendT);
      const k = this.blend * this.blend * (3 - 2 * this.blend);
      for (let i = 0; i < LEN; i++) P[i] = this.from[i] + (P[i] - this.from[i]) * k;
    }
    // being hurt
    if (this.fl > 0.002) {
      const k = this.fl,
        w = Math.sin(this.age * 31) * 0.12;
      P[3] += this.flz * 15 * D * k;
      P[6] += this.flz * 22 * D * k;
      P[12] += this.flz * 26 * D * (k + w * k);
      P[5] -= this.flx * 14 * D * k;
      P[8] -= this.flx * 16 * D * k;
      P[7] += this.flx * 16 * D * k;
      P[59] += this.flz * 0.09 * k;
      P[57] += this.flx * 0.08 * k;
      P[58] -= 0.05 * k;
      P[18] += 24 * D * k;
      P[20] += 18 * D * k;
      P[32] -= 18 * D * k;
      P[63] -= 0.12 * k;
      P[65] += this.flz * 0.1 * k;
      P[66] -= 26 * D * k;
      this.fl *= Math.exp(-dt * 9);
    }
    if (u.stun > 0 && !u.buffs.some(b => b.id === 'freeze')) {
      P[12] += 22 * D;
      P[14] += Math.sin(this.age * 5) * 14 * D;
      P[3] += 10 * D;
      P[5] += Math.sin(this.age * 3.3) * 6 * D;
      P[18] += 12 * D;
      P[30] += 14 * D;
      P[64] -= 0.12;
      P[67] -= 26 * D;
    }
    if (u.fear > 0) {
      P[18] -= 60 * D;
      P[30] -= 60 * D;
      P[21] -= 50 * D;
      P[33] -= 50 * D;
      P[12] += 14 * D;
    }
    if (this.blockT > 0) {
      this.blockT -= dt;
      const k = ss(0, 0.12, this.blockT) * ss(0.3, 0.24, this.blockT) + 0.001;
      P[18] += (-86 * D - P[18]) * k;
      P[21] += (-60 * D - P[21]) * k;
      P[4] += 14 * D * k;
      P[59] -= 0.05 * k;
    }
    // caught at something of their own (data/story.ts); `hand` lifts the left one off the ground
    const at = u.data.pose as string | undefined;
    if (at) this.posed = at;
    if (at || this.poseK) {
      this.poseK = clamp(this.poseK + (at ? (this.age < 0.1 || !this.poseK ? 1 : dt * 2) : -dt * 1.5), 0, 1);
      const Q = STANCES[this.posed],
        k = ss(0, 1, this.poseK);
      for (let i = 0; i < LEN; i++)
        P[i] += (Q[i] + (i === 6 ? br * 1.4 * D : i === 70 ? ((u.data.hand as number) ?? 0) * 0.34 : 0) - P[i]) * k;
    }
    // laid out: arms crossed, weapon put away
    const laid = u.data.laid as number | undefined;
    if (laid !== undefined) {
      if (laid > 0.001)
        for (let i = 0; i < LEN; i++)
          P[i] += ((u.data.fold ? STANCES.folded : STANCES.laid)[i] + (i === 6 ? br * 0.4 * D : 0) - P[i]) * laid;
      for (const m of [this.main, this.off]) if (m) m.visible = laid < 0.45;
      if (this.arrow && laid > 0.4) this.arrow.visible = false;
    }
    this.last.set(P);
    this.write(P);
    this.mesh.rotation.y = spin;
    this.mesh.position.z = 0;
    this.capeSim(dt, Math.max(this.speed, spin ? 5 : 0), false);
    this.hold(bowW, draw, tilt);
  }
  private last = new Float32Array(LEN);
  private write(P: Float32Array) {
    const L = this.bonesList;
    for (let j = 0; j < 19; j++) {
      const b = L[j];
      if (b) b.rotation.set(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]);
    }
    const h = this.b.hips;
    h.position.set(P[57], (this.meta.hipY ?? 0.9) + P[58], P[59]);
    const r = this.b.root;
    r.rotation.set(P[60], P[61], P[62]);
    if (P[60] || P[62]) {
      h.position.set(0, this.meta.hipY ?? 0.9, 0);
      r.position.set(P[57], P[58], P[59]);
    } else r.position.set(0, 0, 0);
  }
  private death(dt: number) {
    const u = this.u;
    if (this.die < 0) {
      this.die = 0;
      this.from.set(this.last);
      const s = Math.sin(this.a),
        c = Math.cos(this.a);
      const f = this.flz || u.kx * s + u.ky * c;
      this.dieK = f < -0.25 ? 0 : f > 0.35 ? 1 : u.id % 3;
      this.act = null;
      this.clip = null;
      this.mesh.rotation.y = 0;
      if (u.data.key || u.noCorpse) this.dissolve = Math.max(this.dissolve, 0.01);
    }
    this.die += dt;
    applyDeath(this.dieK, this.die, this.from, this.pose);
  }
  /** Hands go where the pose wants them; second hand, bow, shield and orb follow. */
  private hold(bowW: number, draw = 0, tilt = 0) {
    const P = this.pose,
      b = this.b;
    let iR = P[75],
      iL = P[76];
    const iH = this.grip2 !== null ? P[77] : 0;
    if (this.bow) iR = iL = 0;
    if (!iR && !iL && !iH && !this.bow && !this.shield && !this.orb && !this.tipOn) return;
    const g = this.group,
      M = this.mesh;
    g.updateMatrixWorld(true);
    const dead = this.u.dead;
    M.getWorldQuaternion(qa);
    const LS = ((this.meta.hipY ?? 0.9) as number) / 0.93;
    if (iR > 0.01) this.place('R', P, 63, iR, LS, !!this.main && this.wpar === 'R');
    if (iL > 0.01) this.place('L', P, 69, iL, LS, !!this.off && !this.shield && !this.orb);
    if (iH > 0.01 && this.main) {
      b.handR.updateWorldMatrix(false, true);
      g1.set(0, this.grip2!, 0);
      this.main.localToWorld(g1);
      reach(b.clavL, b.armL, b.foreL, b.handL, g1, pl.set(0.55, -0.7, -0.25).applyQuaternion(qa), iH);
    }
    if (this.bow && this.main) {
      if (bowW > 0.01) {
        const sh = b.head.getWorldPosition(new THREE.Vector3());
        g.worldToLocal(sh);
        sh.y -= 0.16;
        const dy = Math.sin(tilt),
          dz = Math.cos(tilt);
        const Lp = new THREE.Vector3(0.05, sh.y + dy * 0.6, 0.02 + dz * 0.62),
          Rp = new THREE.Vector3(-0.02, Lp.y - dy * (0.2 + draw * 0.4), Lp.z - dz * (0.2 + draw * 0.4));
        const Lw = g.localToWorld(Lp.clone()),
          Rw = g.localToWorld(Rp.clone());
        reach(b.clavL, b.armL, b.foreL, b.handL, Lw, pl.set(0.55, -0.7, -0.25).applyQuaternion(qa), bowW);
        reach(
          b.clavR,
          b.armR,
          b.foreR,
          b.handR,
          Rw,
          pl.set(-0.7, 0.12, -0.4).applyQuaternion(qa),
          bowW * (draw > 0 ? 1 : 0.5),
        );
        if (this.arrow) {
          this.arrow.visible = draw > 0.02;
          this.arrow.position.copy(Rp).add(new THREE.Vector3(0, dy * 0.32, dz * 0.32));
          this.arrow.rotation.set(-tilt, 0, 0);
        }
      } else if (this.arrow) this.arrow.visible = false;
      g.updateMatrixWorld(true);
      const p = v1.set(0, -0.07, 0).applyMatrix4(b.handL.matrixWorld);
      g.worldToLocal(p);
      this.main.position.copy(p);
      b.handL.getWorldQuaternion(q1);
      q2.setFromAxisAngle(XAX, Math.PI / 2);
      q1.multiply(q2);
      g.getWorldQuaternion(q2).invert();
      q1.premultiply(q2);
      q2.setFromAxisAngle(XAX, -tilt);
      this.main.quaternion.copy(q1).slerp(q2, bowW);
    }
    if (this.off && (this.shield || this.orb)) {
      b.handL.updateWorldMatrix(true, false);
      const p = v1.set(0, this.shield ? 0.02 : -0.1, 0).applyMatrix4(b.handL.matrixWorld);
      g.worldToLocal(p);
      if (this.shield) {
        const yaw = dead ? 0.4 : P[1] + P[4] + P[7] + 0.55;
        const k = this.blockT > 0 ? 1 : 0;
        const y2 = yaw * (1 - k * 0.8);
        this.off.position.set(p.x + Math.sin(y2) * 0.09, p.y + 0.04, p.z + Math.cos(y2) * 0.09);
        this.off.rotation.set(dead ? -1.35 : -0.08, y2, 0, 'YXZ');
      } else {
        this.off.position.set(p.x, p.y + 0.06 + Math.sin(this.age * 2.1) * 0.03, p.z + 0.03);
        this.off.rotation.set(0, this.age * 0.9, 0);
      }
    }
    if (this.main && this.tipOn) {
      const bb = this.main.geometry.boundingBox!;
      this.main.updateWorldMatrix(true, false);
      this.tip.set(0, bb.max.y * 0.92, 0).applyMatrix4(this.main.matrixWorld);
      this.grip.set(0, 0, 0).applyMatrix4(this.main.matrixWorld);
    } else if (this.tipOn) {
      const h = this.b[this.name.endsWith('L') ? 'handL' : 'handR'];
      h.updateWorldMatrix(true, false);
      this.tip.set(0, -0.2, 0).applyMatrix4(h.matrixWorld);
      this.grip.set(0, 0.1, 0).applyMatrix4(h.matrixWorld);
    }
  }
  private place(side: 'L' | 'R', P: Float32Array, o: number, w: number, LS: number, armed: boolean) {
    const b = this.b,
      M = this.mesh;
    aimQ(P[o + 3], P[o + 4], P[o + 5], qb)
      .multiply(armed ? HOLD : side === 'R' ? PALM_R : PALM_L)
      .premultiply(qa);
    g1.set((P[o] + P[57]) * LS, (P[o + 1] + P[58]) * LS, (P[o + 2] + P[59]) * LS);
    M.localToWorld(g1);
    const sc = this.u.scale || 1;
    g2.set(0, 0.09 * sc, 0).applyQuaternion(qb);
    g1.add(g2);
    const up = b['arm' + side],
      fo = b['fore' + side],
      ha = b['hand' + side];
    reach(b['clav' + side], up, fo, ha, g1, pl.set(side === 'R' ? -0.75 : 0.75, -0.65, -0.3).applyQuaternion(qa), w);
    up.updateWorldMatrix(false, true);
    fo.getWorldQuaternion(qc).invert();
    qc.multiply(qb);
    ha.quaternion.slerp(qc, w);
    ha.updateWorldMatrix(false, true);
  }
  private capeSim(dt: number, speed: number, dead: boolean) {
    const b = this.b;
    if (!b.cape1) return;
    const P = this.pose,
      C = this.cape,
      V = this.capeV;
    const body = P[0] + P[3] + P[6];
    const w = Math.sin(this.age * 2.1) * 0.05 + Math.sin(this.age * 7.3) * 0.035 * Math.min(1, speed / 3);
    const fall = dead ? 0.02 : 0.07 + Math.min(0.46, speed * 0.085) - body * 0.9 + w;
    // it lies on the back as far as the hips, however low the wearer bends, and only then hangs straight
    const tx = Math.max(dead ? 0.02 : 0.06, fall);
    const T = [
      tx,
      Math.max(-0.7, fall - tx) +
        0.04 +
        Math.min(0.25, speed * 0.03) +
        Math.sin(this.age * 5.2 - 1) * 0.05 * Math.min(1, speed / 3),
      Math.sin(this.age * 5.2 - 2) * 0.09 * Math.min(1, speed / 3),
      this.lean * 1.4,
      this.lean * 0.7,
      this.lean * 0.5,
    ];
    for (let i = 0; i < 6; i++) {
      V[i] += ((T[i] - C[i]) * (90 - i * 8) - V[i] * 11) * Math.min(dt, 0.033);
      C[i] += V[i] * Math.min(dt, 0.033);
      C[i] = clamp(C[i], i ? -0.75 : 0.01, 1.7);
    }
    for (let i = 0; i < 3; i++) b['cape' + (i + 1)].rotation.set(C[i] * (i ? 1 : 1), 0, C[i + 3]);
  }

  // ---------------------------------------------------------------- beasts
  private quad(dt: number, c: ViewCtx) {
    const u = this.u,
      b = this.b;
    const sc = u.scale || 1;
    const set = (n: string, x: number, y = 0, z = 0) => b[n]?.rotation.set(x, y, z);
    const hipY = this.meta.hipY as number;
    if (u.dead) {
      if (this.tumbles(c)) return;
      if (this.die < 0) {
        this.die = 0;
        this.dieK = u.id & 1 ? 1 : -1;
        if (u.data.key || u.noCorpse) this.dissolve = 0.01;
      }
      this.die += dt;
      const k = ss(0, 0.5, this.die),
        j = ss(0.3, 0.6, this.die);
      b.root.rotation.set(0, 0, this.dieK * 1.5 * k * k);
      b.root.position.set(-this.dieK * hipY * 0.55 * k, 0.1 * j, 0);
      for (const n of ['armL', 'armR']) set(n, -0.5 * k + (n === 'armL' ? 0.25 : 0) * j);
      for (const n of ['foreL', 'foreR']) set(n, 0.6 * k);
      for (const n of ['thighL', 'thighR']) set(n, 0.4 * k - (n === 'thighL' ? 0.3 : 0) * j);
      for (const n of ['shinL', 'shinR']) set(n, 0.4 * k);
      set('neck', 0.1 * k, this.dieK * 0.35 * k);
      set('head', -0.2 * k);
      set('jaw', 0.35 * k);
      set('tail1', -0.4 * k);
      set('hips', 0);
      set('spine', 0);
      set('chest', 0);
      b.hips.position.y = hipY;
      return;
    }
    this.die = -1;
    this.rise();
    b.root.rotation.set(0, 0, this.lean);
    b.root.position.set(0, 0, 0);
    const sp = this.speed / sc;
    const mv = !u.act?.move && (u.moving || sp > 0.6) ? 1 : 0;
    this.runK += (mv * ss(0.15, 0.9, sp) - this.runK) * Math.min(1, dt * 12);
    this.runR += (ss(2.6, 4.6, sp) - this.runR) * Math.min(1, dt * 8);
    const m = this.runK,
      r = this.runR;
    const LS = hipY / 0.7;
    const str = (0.95 + 0.4 * sp) * LS;
    const o0 = this.step;
    this.step += (dt * sp) / str;
    if (m > 0.4 && Math.floor(o0 * 2) !== Math.floor(this.step * 2)) this.foot = 1;
    const ph = this.step * TAU;
    const br = Math.sin(this.age * 2.2);
    const off = { FL: lerp(0, 0.5, r), FR: lerp(0.5, 0.62, r), HL: lerp(0.5, 0, r), HR: lerp(0, 0.12, r) };
    const A = lerp(0.42, 0.78, r) * m;
    const leg = (o: number) => {
      const q = ph + o * TAU;
      return [-Math.cos(q) * A, Math.max(0, -Math.sin(q)) * lerp(0.9, 1.35, r) * m];
    };
    const g = Math.sin(ph + 0.6) * r * m;
    let hipsX = -g * 0.2,
      spX = g * 0.16,
      chX = g * 0.2,
      nk = 0.06 * br - g * 0.12 - r * m * 0.1,
      hd = 0.03 * br + g * 0.1 + r * m * 0.12,
      jw = 0.04 + 0.05 * Math.max(0, br) + r * m * 0.14,
      py = Math.abs(g) * 0.09 - 0.02 * m,
      pz = 0,
      yawH = Math.sin(this.age * 0.6 + u.id) * 0.25 * (1 - m),
      fx = 0,
      hx = 0,
      fl = 0;
    const a = u.act;
    if (a !== this.act) {
      this.act = a;
      if (a) {
        this.n++;
        this.stop = 0;
        this.landT = 0;
        this.name = a.anim;
      }
    }
    this.tipOn = 0;
    if (a) {
      const nm = a.anim;
      let p = phase(Math.max(0, a.t - this.stop), a.hit || 0.05, a.dur);
      this.stop = Math.max(0, this.stop - dt * 0.55);
      if (nm === 'leap' || nm === 'charge')
        p = a.move
          ? 0.3 + 0.7 * clamp((a.t - a.move.t0) / Math.max(0.05, a.move.t1 - a.move.t0), 0, 1)
          : this.landT
            ? 1.2 + 0.8 * clamp((a.t - this.landT) / 0.3, 0, 1)
            : Math.min(0.3, a.t);
      if (a.move) this.landT = a.t;
      if (a.channel) p = Math.min(1.2, a.t * 4);
      const w = ss(0, 0.5, p) * (1 - ss(1.3, 2, p)),
        hit = ss(0.6, 1, p) * (1 - ss(1.25, 1.9, p));
      if (nm === 'howl' || nm === 'cast' || nm === 'castUp' || nm === 'channel') {
        nk += -0.75 * w;
        hd += -0.55 * w;
        jw += 0.5 * hit;
        hipsX += 0.12 * w;
        py -= 0.04 * w;
        yawH *= 1 - w;
      } else if (nm === 'leap') {
        const k = Math.sin(clamp((p - 0.3) / 0.7, 0, 1) * Math.PI);
        fx += -0.9 * k + 0.3 * (p < 0.4 ? 1 : 0);
        hx += 0.9 * k;
        hipsX += -0.25 * k;
        nk -= 0.2 * k;
        jw += 0.6 * k;
      } else if (nm === 'charge') {
        nk += 0.6 * w;
        hd += 0.35 * w;
      } else if (nm === 'slam' || (nm === 'claw' && this.model === 'hero_bear')) {
        const up = w * (1 - hit);
        hipsX += -0.95 * up;
        py += 0.12 * up;
        fx += -0.9 * up - 0.5 * hit;
        fl += 0.7 * up;
        nk += 0.3 * up;
        hd += 0.4 * up;
        jw += 0.5 * w;
        pz += 0.1 * hit;
        hx += 0.95 * up;
      } else {
        const back = w * (1 - hit);
        pz += -0.14 * back + 0.3 * hit;
        chX += -0.16 * back + 0.1 * hit;
        nk += -0.35 * back + 0.35 * hit;
        hd += -0.2 * back + 0.12 * hit;
        jw += 0.75 * back + (p > 0.98 ? 0 : 0.4 * hit);
        py -= 0.07 * back;
        if ((nm === 'attack' && this.model === 'mon_hartwight') || this.model === 'mon_hartking') {
          nk += 0.55 * back - 0.75 * hit;
        }
        const side = this.n & 1 ? 1 : -1;
        if (nm === 'claw' || nm === 'attack2' || nm === 'flurry') {
          this.paw(side, -1.25 * back - 0.7 * hit, 0.9 * back, side * 0.5 * hit);
        } else this.paw(side, 0, 0, 0);
      }
      this.tipOn = p > 0.75 && p < 1.25 ? 1 : 0;
    }
    if (this.fl > 0.002) {
      nk -= 0.4 * this.fl;
      yawH += this.flx * 0.7 * this.fl;
      pz += this.flz * 0.1 * this.fl;
      py -= 0.05 * this.fl;
      this.fl *= Math.exp(-dt * 9);
    }
    if (u.stun > 0) {
      hd += 0.5;
      yawH = Math.sin(this.age * 4) * 0.4;
    }
    const L = [
      ['armL', 'foreL', 'handL', off.FL],
      ['armR', 'foreR', 'handR', off.FR],
    ] as const;
    L.forEach(([p, f, h, o], i) => {
      const [x, k] = leg(o);
      const pw = this.pawV[i];
      set(p, x + fx - hipsX - spX - chX + pw[0], 0, pw[2]);
      set(f, k + fl + pw[1]);
      set(h, k * 0.6 - x * 0.3);
    });
    const Hh = [
      ['thighL', 'shinL', 'footL', off.HL],
      ['thighR', 'shinR', 'footR', off.HR],
    ] as const;
    for (const [p, f, h, o] of Hh) {
      const [x, k] = leg(o);
      set(p, x * 0.9 + hx - hipsX);
      set(f, k * 0.75 + 0.1 * Math.max(0, x));
      set(h, -k * 0.55 + 0.1);
    }
    set('hips', hipsX, 0, 0);
    set('spine', spX, 0, 0);
    set('chest', chX, yawH * 0.2, 0);
    set('neck', nk, yawH * 0.5, 0);
    set('head', hd, yawH * 0.5, 0);
    this.jaw += (jw - this.jaw) * Math.min(1, dt * 26);
    set('jaw', this.jaw);
    set('tail1', -0.2 * r * m + Math.sin(this.age * 2.1) * 0.05, Math.sin(this.age * (3 + 4 * m)) * 0.25);
    set('tail2', -0.2 * r * m, Math.sin(this.age * (3 + 4 * m) - 0.8) * 0.3);
    b.hips.position.y = hipY + py;
    b.hips.position.z = -0.41 * LS * 0.95 + pz;
    if (this.hz === undefined) this.hz = b.hips.position.z;
    b.hips.position.z = this.hz0() + pz;
    if (this.tipOn) {
      this.group.updateMatrixWorld(true);
      b.head.getWorldPosition(this.tip);
    }
  }
  private hz?: number;
  private hz0() {
    const d = this.assets.data(this.model);
    return d.bones.find(q => q.name === 'hips')!.pos[2];
  }
  private pawV = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  private paw(side: number, x: number, f: number, z: number) {
    const i = side > 0 ? 0 : 1;
    this.pawV[i] = [x, f, z];
    this.pawV[1 - i] = [0, 0, 0];
  }

  // ---------------------------------------------------------------- wings, worms and holy things
  private other(dt: number) {
    const u = this.u,
      b = this.b,
      t = this.age;
    const a = u.act;
    if (a !== this.act) {
      this.act = a;
      if (a) this.n++;
    }
    const p = a ? phase(a.t, a.hit || 0.05, a.dur) : 0;
    const w = a ? ss(0, 0.5, p) * (1 - ss(1.3, 2, p)) : 0,
      hit = a ? ss(0.6, 1, p) * (1 - ss(1.25, 1.9, p)) : 0;
    this.tipOn = 0;
    if (u.dead && this.die < 0) {
      this.die = 0;
      this.dieK = Math.random() * 6;
      if (this.rig !== 'fly' || u.data.key || u.noCorpse) this.dissolve = 0.01;
    }
    if (u.dead) this.die += dt;
    else this.die = -1;
    const dk = u.dead ? ss(0, 0.45, this.die) : 0;
    const H = this.meta.hipY as number;
    this.fl *= Math.exp(-dt * 8);
    if (this.rig === 'fly') {
      const f = u.dead ? 0 : 1;
      const moth = this.model === 'mon_lampmoth';
      const w0 = moth ? 15 : 11 + 5 * hit;
      const A = (moth ? 0.95 : 0.8) * f;
      const s = Math.sin(t * w0),
        s2 = Math.sin(t * w0 - 0.9);
      b.armL.rotation.set(0, 0, s * A + 0.12 - dk * 0.5);
      b.armR.rotation.set(0, 0, -s * A - 0.12 + dk * 0.5);
      b.foreL.rotation.set(0, 0, s2 * A * 0.7 - dk * 0.6);
      b.foreR.rotation.set(0, 0, -s2 * A * 0.7 + dk * 0.6);
      b.hips.position.y =
        (this.model === 'mon_crow' && !u.moving && !a ? 0 : 0) +
        (1.35 + Math.sin(t * 1.7) * 0.14 - s * 0.05 - hit * 0.5 + w * 0.3 * (1 - hit)) * f +
        0.06;
      b.hips.rotation.set(
        (0.15 + 0.5 * hit - 0.45 * w * (1 - hit)) * f + this.fl * 0.4,
        dk * this.dieK,
        this.lean * 1.6 + dk * 0.4,
      );
      b.head.rotation.x = -0.2 * f;
      if (b.tail1) b.tail1.rotation.x = 0.1 * s;
      this.tipOn = hit > 0.4 ? 1 : 0;
      if (this.tipOn) {
        this.group.updateMatrixWorld(true);
        b.head.getWorldPosition(this.tip);
      }
      return;
    }
    if (this.rig === 'worm') {
      const mv = ss(0.2, 1.2, this.speed);
      const up = w * (1 - hit * 0.6);
      const und = u.data.buried ? 0.9 : 0;
      b.seg0.position.y = H - und + 0.34 * up;
      b.seg0.rotation.set(-0.75 * w * (1 - hit) + 0.5 * hit, Math.sin(t * 4) * 0.12 * (1 + mv), dk * 1.4);
      for (let i = 1; i < 6; i++) {
        const s = Math.sin(t * (3 + 5 * mv) - i * 1.05);
        b['seg' + i].rotation.set(
          s * (0.07 + 0.22 * mv) * (1 - dk) + (i < 3 ? 0.42 * w * (1 - hit) - 0.25 * hit : 0),
          Math.cos(t * 3.1 - i * 0.9) * 0.14 * (1 - dk),
          0,
        );
      }
      b.seg0.position.y += 0.03 * Math.sin(t * 6) * mv - dk * 0.06;
      b.seg0.position.z = 0.6 + 0.3 * hit;
      this.tipOn = hit > 0.4 ? 1 : 0;
      if (this.tipOn) {
        this.group.updateMatrixWorld(true);
        b.seg0.getWorldPosition(this.tip);
      }
      return;
    }
    if (this.rig === 'halo') {
      const q = 1 + 3 * w;
      this.runR += dt * q;
      b.hips.position.y = H + 0.25 + Math.sin(t * 1.3) * 0.1 - dk * 1.1 + 0.25 * w * (1 - hit);
      b.ringA.rotation.set(0.35 + 0.2 * Math.sin(t * 0.9) + dk * 1.2, this.runR * 0.9, 0);
      b.ringB.rotation.set(1.1 + 0.3 * Math.sin(t * 0.7), 0, -this.runR * 1.2);
      b.head.rotation.set(-0.2 * w, Math.sin(t * 0.8) * 0.3, this.fl * 0.4);
      b.head.scale.setScalar(1 + 0.18 * hit);
      this.mat.uniforms.uGlow.value = 1 + 1.6 * w;
      return;
    }
    if (this.rig === 'plant') {
      b.hips.rotation.y = Math.sin(t * 0.7) * 0.2;
      const sw = Math.sin(t * 1.4) * 0.09;
      b.spine.rotation.set(sw - 0.35 * w * (1 - hit) + 0.5 * hit + dk, 0, sw * 0.8);
      b.chest.rotation.set(sw * 1.4 - 0.45 * w * (1 - hit) + 0.7 * hit + dk * 0.6, 0, 0);
      b.head.rotation.set(sw * 2 - 0.4 * w * (1 - hit) + 0.5 * hit, 0, 0);
      this.tipOn = hit > 0.4 ? 1 : 0;
      if (this.tipOn) {
        this.group.updateMatrixWorld(true);
        b.head.getWorldPosition(this.tip);
      }
      return;
    }
    if (this.rig === 'sun') {
      this.sun(dt, w, hit, dk);
      return;
    }
    if (b.hips) {
      b.hips.rotation.set(Math.sin(t * 1.7) * 0.05, 0, Math.sin(t * 1.3) * 0.07 + this.fl * 0.4 + dk * 1.3);
      if (this.model === 'mon_funeral')
        b.hips.scale.setScalar(1 + 0.05 * Math.sin(t * (6 + 10 * (1 - Math.min(1, u.life ?? 1)))));
    }
  }
  /** The Buried Sun looks at whoever is looking at it. Its lids open as it weakens; its rays grope. */
  private sun(dt: number, w: number, hit: number, dk: number) {
    const u = this.u,
      b = this.b,
      t = this.age;
    this.group.rotation.set(
      0,
      Math.PI / 4 + clamp(((this.a - Math.PI / 4 + Math.PI * 3) % TAU) - Math.PI, -0.5, 0.5) * 0.5,
      0,
    );
    const f = 1 - u.hp / Math.max(1, u.maxHp);
    const open = clamp(0.25 + f * 0.9 + 0.35 * w, 0, 1.15);
    this.runR += (open - this.runR) * Math.min(1, dt * 2.5);
    b.hips.position.y = (this.meta.hipY as number) + 0.5 + Math.sin(t * 0.9) * 0.12 + 0.3 * w * (1 - hit) - dk * 1.6;
    b.hips.rotation.set(-0.62 + 0.18 * hit + Math.sin(t * 0.7) * 0.03, 0, Math.sin(t * 0.5) * 0.05 + dk * 0.5);
    b.lidL.rotation.x = b.lidR.rotation.x = -this.runR * 0.95 - (Math.sin(t * 0.9) > 0.985 ? -0.5 : 0);
    b.jaw.rotation.x = 0.06 + 0.42 * hit + 0.1 * Math.max(0, Math.sin(t * 1.1)) + 0.25 * f;
    const n = (this.meta.rays ?? 14) as number;
    for (let i = 0; i < n; i++) {
      const r = b['ray' + i],
        q = b['rayb' + i];
      if (!r) continue;
      const s = Math.sin(t * (1.1 + (i % 3) * 0.3) + i * 1.7),
        g = 0.12 + 0.16 * f;
      r.rotation.set(0.18 * s * (1 + f) + 0.5 * w * (1 - hit) - 0.7 * hit, 0, g * Math.sin(t * 0.9 + i));
      q.rotation.set(0.3 * Math.sin(t * 1.6 + i * 2.1) + 0.6 * w - 0.6 * hit, 0, 0.35 * Math.sin(t * 1.3 + i * 0.8));
    }
    this.mat.uniforms.uGlow.value = 0.8 + 0.8 * f + 1.2 * w + 0.2 * Math.sin(t * 2.2);
  }
  dispose() {
    this.group.removeFromParent();
    (this.hull?.material as THREE.Material | undefined)?.dispose();
    this.mesh.skeleton.dispose();
    this.mat.dispose();
    if (this.held !== this.mat) this.held.dispose();
  }
}
