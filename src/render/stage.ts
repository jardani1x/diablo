import { Falls } from './falls';
import { Sherds } from './sherds';
import { openJolt } from './jolt';
import * as THREE from 'three';
import type { Game } from '../sim/game';
import type { GameEvent, Obj, Unit } from '../sim/types';
import type { World } from '../sim/world';
import { MONSTERS } from '../data/monsters';
import { nails } from '../data/story';
import type { Item } from '../sim/loot';
import type { Char } from '../sim/character';
import { Assets } from './assets';
import { Flames, SpriteBatch } from './batch';
import { Kit, LevelView, LUSH, Flame } from './dresser';
import { Drops } from './drops';
import { Engine, QUALITY } from './engine';
import { Pace, type Tier } from './pace';
import { standBack } from './view';
import { UnitView, Gear } from './figures';
import { C3, clamp, FxKit, MODE, mul, PAL, rnd, SHAPE, SP, ss, TAU } from './fxkit';
import { GroundInk } from './ink';
import { applyLook, DAWN, LOOKS, mixLook, ZoneLook } from './looks';
import { U } from './materials';
import { makeThings } from './made';
import { Shots } from './shots';
import { glaring, lampReach, lookOf, pulse } from './story';
import { tells } from './tells';
import { Vfx } from './vfx';
import { Weather } from './weather';

export interface Hover {
  k: 'unit' | 'npc' | 'obj' | 'item' | 'exit';
  id: number;
}
export interface StageEvent extends GameEvent {
  t: string;
}
/** Body tint by rarity of the armour worn: enough to notice, not enough to turn anyone into a sweet. */
const WORN: [number, number, number, number][] = [
  [1, 1, 1, 0],
  [0.42, 0.52, 0.78, 0.3],
  [0.86, 0.68, 0.3, 0.34],
  [0.95, 0.5, 0.24, 0.4],
  [0.4, 0.72, 0.42, 0.38],
];
const DUSTY: Record<string, C3> = {
  moor: [0.2, 0.19, 0.15],
  church: [0.2, 0.2, 0.19],
  forest: [0.15, 0.13, 0.09],
  fen: [0.1, 0.12, 0.1],
  spoil: [0.34, 0.3, 0.29],
  cave: [0.24, 0.19, 0.14],
  crypt: [0.3, 0.28, 0.25],
  abbey: [0.2, 0.25, 0.26],
  mine: [0.3, 0.24, 0.16],
  barrow: [0.34, 0.27, 0.16],
  town: [0.22, 0.2, 0.17],
};
const SOFT = new Set(['moor', 'church', 'forest', 'fen', 'spoil']);
const v3 = new THREE.Vector3();

/** Somebody else in charge of the camera and the air: the title, the opening tale and the ending. */
export interface Director {
  look: ZoneLook;
  day: number;
  camera(e: Engine, dt: number, aspect: number): void;
  draw(st: Stage, K: FxKit, flames: Flame[], dt: number): void;
}
/** What a character holds and wears, as the figures understand it. */
export function gearOf(ch: Char, kind?: string): Gear {
  const G = ch.gear,
    n = (it?: Item) => (it ? `wpn_${it.fam}${it.tier}` : undefined);
  return { main: n(G.weapon), off: n(G.off), kind: kind ?? G.weapon?.fam ?? 'none', tint: WORN[G.chest?.q ?? 0] };
}
/** The body a unit is wearing: druids change theirs. */
const bodyOf = (u: Unit) => (u.form === 'wolf' ? 'hero_wolf' : u.form === 'bear' ? 'hero_bear' : u.model);

/** A phone, or something as small: half-size pictures are more than its screen can show, and less to fetch. */
export const SMALL =
  typeof matchMedia === 'function' &&
  matchMedia('(pointer: coarse)').matches &&
  Math.min(screen.width, screen.height) < 700;
/** How much moss has settled on stone, by kind of place. */
const MOSS: Record<string, number> = {
  town: 0.5,
  moor: 0.55,
  church: 0.8,
  forest: 1,
  fen: 0.95,
  cave: 0.4,
  mine: 0.12,
  crypt: 0.25,
  abbey: 0.8,
  barrow: 0.15,
};
/** Draws the live game. The simulation never knows it is being watched. */
/** People stand about a sixth as high as the picture: near enough to see who they are. */
const CLOSER = 0.82;
/** Seconds of pictures before anything is fetched that the game can do without. */
const WAKE = 4;
/** Everybody who may walk on here: whose pictures to have ready, and whose to keep. */
const cast = (w: World) =>
  new Set([
    ...w.units.map(u => u.model),
    ...w.units.flatMap(u => (MONSTERS[u.def]?.with ?? []).map(q => MONSTERS[q[0]].model)),
  ]);
export class Stage {
  director: Director | null = null;
  e: Engine;
  a: Assets;
  kit = new Kit();
  ink!: GroundInk;
  flames = new Flames();
  batch!: SpriteBatch;
  fx!: FxKit;
  vfx!: Vfx;
  shots!: Shots;
  weather = new Weather();
  drops!: Drops;
  views = new Map<number, UnitView>();
  /** Comes once somebody is playing, if it can (wake). */
  falls: Falls | null = null;
  private sherds = new Sherds();
  lv: LevelView | null = null;
  w: World | null = null;
  g: Game | null = null;
  hover: Hover | null = null;
  /** Who a held button is being kept to. */
  lock = -1;
  time = 0;
  cam = { x: 0, y: 0 };
  private lean = { x: 0, y: 0 };
  zoom = 1;
  shakeK = 1;
  retro = 0;
  blood = true;
  numbers = true;
  sink: (e: StageEvent) => void = () => {};
  private cache = new Map<World, LevelView>();
  private trauma = 0;
  private dawn = 0;
  private fade = 0;
  private flash = 0;
  private hurt = 0;
  private gray = 0;
  private low = 0;
  /** How far the lamps are down at this moment, for the three knocks. */
  private knockLow = 0;
  private gearA: unknown[] = [];
  private seenExits = new Set<string>();
  private fl: Flame[] = [];
  private look: ZoneLook = LOOKS.town;
  private vw = 1;
  private vh = 1;
  private frameMs = 16;
  auto = true;
  readonly pace = new Pace(SMALL);
  /** Whether the time between pictures says anything about this machine, or they are being held back. */
  judged = true;
  tier: Tier = 'high';
  ready = false;
  private hy = 0;
  private boxKey = '';

  constructor(
    public canvas: HTMLCanvasElement,
    private base = './',
    preserve = false,
  ) {
    this.e = new Engine(canvas, preserve);
    this.a = new Assets(base);
    if (SMALL) {
      this.a.size = 512;
      this.setTier('medium');
    }
  }
  async load(progress: (k: number) => void, base = './') {
    const tl = new THREE.TextureLoader();
    const icons = tl.loadAsync(base + 'ui/items.webp');
    await this.a.load(k => progress(k * 0.94));
    makeThings(this.a);
    const it = await icons;
    it.colorSpace = THREE.NoColorSpace;
    it.generateMipmaps = true;
    it.minFilter = THREE.LinearMipmapLinearFilter;
    it.anisotropy = 4;
    it.flipY = false;
    it.needsUpdate = true;
    this.ink = new GroundInk(this.a);
    this.batch = new SpriteBatch(this.a.sprites);
    this.fx = new FxKit(this.batch, this.ink, (x, y) => this.w?.level.heightAt(x, y) ?? 0);
    this.shots = new Shots(this.a, this.kit, this.fx);
    this.drops = new Drops(it);
    this.vfx = new Vfx(this.fx, {
      unit: id => (id === undefined ? undefined : (this.w?.get(id) ?? this.views.get(id)?.u)),
      hand: (id, o) => this.hand(id, o),
      me: undefined as unknown as Unit,
      shake: (a, x, y) => this.shake(a, x, y),
      screen: o => {
        if (o.flash) this.flash = Math.max(this.flash, o.flash);
      },
    });
    const s = this.e.scene;
    s.add(
      this.flames.mesh,
      this.batch.mesh,
      this.fx.trails.mesh,
      this.fx.alarm.mesh,
      this.shots.group,
      this.drops.mesh,
    );
    this.ready = true;
    progress(1);
  }
  resize(w: number, h: number, dpr: number) {
    this.vw = w;
    this.vh = h;
    this.pace.settle();
    this.e.resize(w, h, dpr);
    this.boxKey = '';
  }
  /** How far the picture has moved over, in pixels. */
  way = 0;
  /** A page has taken one side of the window: the picture moves over by this many pixels, and with it everything anybody asks about where things are. */
  makeWay(px: number) {
    this.way = px;
    const c = this.e.camera;
    if (px) c.setViewOffset(this.vw, this.vh, px, 0, this.vw, this.vh);
    else if (c.view?.enabled) c.clearViewOffset();
    this.boxKey = '';
  }
  setTier(t: Tier) {
    this.tier = t;
    this.e.setQuality({ ...QUALITY[t] });
    LUSH.k = t === 'low' ? 0.35 : t === 'medium' ? 0.7 : 1;
    if (this.fx) this.fx.detail = t === 'low' ? 0.5 : t === 'medium' ? 0.75 : 1;
  }

  // ---------------------------------------------------------------- helpers
  private hand(id: number, o: THREE.Vector3): boolean {
    const v = this.views.get(id);
    if (!v) return false;
    const b = v.b.handR ?? v.b.head ?? v.b.hips;
    if (!b) return false;
    b.updateWorldMatrix(true, false);
    o.setFromMatrixPosition(b.matrixWorld);
    return true;
  }
  shake(a: number, x: number, y: number) {
    const me = this.g?.u;
    const d = me ? Math.hypot(x - me.x, y - me.y) : 0;
    this.trauma = Math.min(1, Math.max(this.trauma, a * 1.25 * clamp(1.15 - d / 18)));
  }
  h(x: number, y: number) {
    return this.w?.level.heightAt(x, y) ?? 0;
  }
  /** World to CSS pixels. z is height above the ground. */
  toScreen(x: number, y: number, z: number): { x: number; y: number; ok: boolean } {
    v3.set(x, this.h(x, y) + z, y).project(this.e.camera);
    return {
      x: (v3.x * 0.5 + 0.5) * this.vw,
      y: (0.5 - v3.y * 0.5) * this.vh,
      ok: v3.z < 1 && Math.abs(v3.x) < 1.15 && Math.abs(v3.y) < 1.2,
    };
  }
  /** Pixels per metre at the player's distance. */
  get ppu() {
    return this.vh / (2 * Math.tan((this.e.camera.fov * Math.PI) / 360) * this.e.dist);
  }
  ground(sx: number, sy: number): { x: number; y: number } {
    const c = this.e.camera;
    v3.set((sx / this.vw) * 2 - 1, 1 - (sy / this.vh) * 2, 0.5)
      .unproject(c)
      .sub(c.position)
      .normalize();
    if (v3.y > -0.05) v3.y = -0.05;
    let h = this.e.eye.y,
      x = 0,
      y = 0;
    for (let i = 0; i < 3; i++) {
      const t = (h - c.position.y) / v3.y;
      x = c.position.x + v3.x * t;
      y = c.position.z + v3.z * t;
      h = this.h(x, y);
    }
    return { x, y };
  }
  /** What is under the pointer. Bodies are tested as capsules on screen, so tall things can be clicked by the head. */
  pick(sx: number, sy: number, loose = 1): Hover | null {
    const g = this.g,
      w = this.w;
    if (!g || !w || !this.lv) return null;
    const P = this.ppu;
    let best: Hover | null = null,
      bs = 1;
    const seg = (x: number, y: number, z0: number, z1: number, r: number) => {
      const a = this.toScreen(x, y, z0),
        b = this.toScreen(x, y, z1);
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const l = dx * dx + dy * dy;
      const t = l ? clamp(((sx - a.x) * dx + (sy - a.y) * dy) / l) : 0;
      return Math.hypot(sx - a.x - dx * t, sy - a.y - dy * t) / (r * P);
    };
    const put = (h: Hover, d: number) => {
      if (d < bs) {
        bs = d;
        best = h;
      }
    };
    for (const v of this.views.values()) {
      const u = v.u;
      if (u.dead || u === g.u || !v.visible || u.data.buried || u.team === 0 || !this.lit(u.x, u.y)) continue;
      const H = v.height * (u.scale || 1);
      const fly = v.rig === 'fly' || v.rig === 'halo';
      const d = seg(u.x, u.y, fly ? H * 0.5 : 0.1, H * 0.92, (u.r * 1.05 + 0.2) * loose);
      put({ k: u.kind === 'npc' ? 'npc' : 'unit', id: u.id }, u.kind === 'npc' ? d * 1.1 : d);
    }
    if (best) return best;
    for (const it of w.items) {
      if (!it.item || !this.lv.inView(it.x, it.y, 0.5)) continue;
      const q = this.toScreen(it.x, it.y, 0.2);
      put({ k: 'item', id: it.id }, Math.hypot(sx - q.x, sy - q.y) / (0.5 * P * loose));
    }
    if (best) return best;
    for (const o of w.objs) {
      if (o.kind === 'none' || !g.usable(o) || !this.lv.inView(o.x, o.y, 1)) continue;
      const tall =
        o.kind === 'waypoint' || o.kind === 'shrine' || o.kind === 'portal' || o.kind === 'bigbell'
          ? 2
          : o.kind === 'epitaph'
            ? 1.1
            : 0.8;
      put({ k: 'obj', id: o.id }, seg(o.x, o.y, 0.1, tall, (o.r + 0.28) * loose));
    }
    w.level.exits.forEach((e, i) => {
      const x = this.lv!.exits.find(q => q.i === i);
      if (x && !x.mesh.visible) return;
      const bx = e.x - Math.sin(e.a) * 0.6,
        by = e.y - Math.cos(e.a) * 0.6;
      put({ k: 'exit', id: i }, seg(bx, by, 0.2, 2.3, 1.15 * loose));
    });
    return best;
  }
  /** Is this spot visible to the player (lit or in line of sight)? Keeps the pointer from finding things in the dark. */
  private lit(x: number, y: number) {
    const w = this.w!,
      u = this.g!.u;
    return !this.e.los || w.sees(u.x, u.y, x, y) || Math.hypot(u.x - x, u.y - y) < 2;
  }

  // ---------------------------------------------------------------- worlds
  private enterWorld(g: Game) {
    const w = g.w;
    this.w = w;
    for (const v of this.views.values()) v.dispose();
    this.views.clear();
    this.fx.clear();
    this.gearA = [];
    if (this.lv) this.lv.group.removeFromParent();
    let lv = this.cache.get(w);
    if (!lv) {
      lv = new LevelView(w.level, this.a, this.kit, this.ink);
      this.cache.set(w, lv);
    } else {
      this.cache.delete(w);
      this.cache.set(w, lv);
    }
    this.lv = lv;
    U.uMoss.value = MOSS[w.level.style] ?? 0;
    {
      const f = w.level.warm;
      U.uWarm.value.set(f?.x ?? 0, f?.y ?? 0, f?.r ?? 1, f ? 1 : 0);
    }
    this.e.scene.add(lv.group, this.sherds.group);
    this.sherds.clear();
    this.falls?.enter(w.level);
    for (const [k, q] of this.cache)
      if (this.cache.size > 3 && k !== w && k.level.style !== 'town') {
        q.dispose();
        this.cache.delete(k);
      }
    this.a.keep([...this.cache.values()].flatMap(q => q.terrain.names));
    this.a.keepSkins(cast(g.w));
    for (const n of cast(g.w)) this.a.skin(n);
    this.e.lf.setOccluders(lv.occ, w.level.w, w.level.h);
    this.e.los = g.zone.los;
    this.cam.x = g.u.x;
    this.cam.y = g.u.y;
    this.fade = 0;
    this.dawn = w.dawn > 0 || (g.inTown && g.dawnTown > 0) ? 1 : 0;
    this.boxKey = '';
    this.seenExits.clear();
    this.e.cut();
    this.vfx.host.me = g.u;
  }
  private woken = false;
  /** Fetches what lets the dead fall (falls.ts), once, a while after somebody has begun to play. Not for a machine that has enough to do. */
  private wake() {
    if (this.woken || this.time < WAKE || this.tier === 'low' || typeof WebAssembly !== 'object') return;
    this.woken = true;
    fetch(this.base + 'lib/falls.wasm')
      .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then(openJolt)
      .then(j => {
        const f = new Falls(j);
        if (this.w) f.enter(this.w.level);
        this.falls = f;
        for (const n of ['urn1', 'crate1']) if (this.a.has(n)) this.sherds.learn(this.a.data(n), this.kit.for(n));
      })
      .catch(e => console.info('the dead lie down the old way:', (e as Error).message));
  }
  /** Hand the camera to someone, or take it back. */
  direct(d: Director | null) {
    this.director = d;
    this.boxKey = '';
    if (d) return;
    const e = this.e;
    e.yaw = Math.PI / 4;
    e.pitch = 0.92;
    e.camera.fov = 30;
    e.camera.updateProjectionMatrix();
    e.cut();
  }
  /** Start the next picture from black instead of sliding to it. */
  cut(from = 0) {
    this.fade = from;
  }
  /** When the ground of this place has come. A slow line is not waited for longer than `ms`. */
  async settled(ms = 6000) {
    await Promise.race([this.a.settled(), new Promise(r => setTimeout(r, ms))]);
  }
  /** Forget everything about a finished session. */
  reset() {
    for (const v of this.views.values()) v.dispose();
    this.views.clear();
    for (const q of this.cache.values()) q.dispose();
    this.cache.clear();
    this.lv = null;
    this.w = null;
    this.g = null;
    this.fx?.clear();
    this.gray = 0;
    this.hurt = 0;
    this.hover = null;
  }
  private playerGear(v: UnitView, g: Game) {
    const G = g.ch.gear,
      k = [G.weapon, G.off, G.chest, v];
    if (k.every((q, i) => q === this.gearA[i])) return;
    this.gearA = k;
    if (g.u.form && g.u.form !== 'human') return;
    v.setGear(gearOf(g.ch, g.u.weaponKind ?? 'none'));
  }

  // ---------------------------------------------------------------- the frame
  /** dt is real time since the last frame; alpha is how far we are between two simulation steps. */
  frame(g: Game, dt: number, alpha: number) {
    if (this.g !== g) {
      this.g = g;
      this.w = null;
    }
    if (g.w !== this.w) this.enterWorld(g);
    const w = g.w,
      u = g.u,
      lv = this.lv!,
      L = w.level,
      e = this.e,
      K = this.fx;
    this.time += dt;
    this.vfx.host.me = u;
    const run = g.paused ? 0 : dt;
    let px = u.px + (u.x - u.px) * alpha,
      py = u.py + (u.y - u.py) * alpha;
    if (Math.hypot(u.x - u.px, u.y - u.py) > 2.5) {
      px = u.x;
      py = u.y;
    }
    // against a boss the camera leans toward it, so that neither of you is off the edge
    const foe = g.dead ? null : g.boss && !g.boss.dead ? g.boss : (g.scenes?.sight ?? null);
    const fd = foe ? Math.hypot(foe.x - px, foe.y - py) : 99;
    const lk = foe && fd < 14 ? (foe === g.boss ? 0.34 : 0.42) : 0;
    this.lean.x += ((foe ? (foe.x - px) * lk : 0) - this.lean.x) * Math.min(1, dt * 2.2);
    this.lean.y += ((foe ? (foe.y - py) * lk : 0) - this.lean.y) * Math.min(1, dt * 2.2);
    const qx = px + this.lean.x,
      qy = py + this.lean.y;
    // camera: glued to the player, with just enough give to soften a sidestep
    const cd = Math.hypot(qx - this.cam.x, qy - this.cam.y);
    if (cd > 11) {
      this.cam.x = qx;
      this.cam.y = qy;
      e.cut();
    } else {
      const k = 1 - Math.exp(-dt * (cd > 3 ? 9 : 16));
      this.cam.x += (qx - this.cam.x) * k;
      this.cam.y += (qy - this.cam.y) * k;
    }
    const cx = this.cam.x,
      cy = this.cam.y;
    const hh = L.heightAt(px, py);
    // light and air
    const day = w.dawn > 0 || (g.inTown && g.dawnTown > 0);
    if (this.director) this.dawn = this.director.day;
    else this.dawn = clamp(this.dawn + (day ? dt * 1.9 : -dt * 0.55));
    const D = ss(0, 1, this.dawn);
    const dir = this.director;
    const base = dir?.look ?? lookOf(w);
    const z = (this.look = mixLook(base, DAWN, D));
    let spot = base.spot;
    let key: C3 = z.key;
    if (base.spot && D > 0) {
      if (D > 0.35) {
        spot = false;
        key = mul(DAWN.key, ss(0.35, 0.8, D) * 0.8);
      } else key = mul(base.key, 1 - ss(0, 0.35, D) * 0.7);
    }
    applyLook(e.look, z);
    this.knockLow = pulse(g, this.fx.calm);
    e.dist = z.dist * this.zoom * CLOSER * standBack(this.vw / this.vh);
    e.los = g.zone.los;
    e.key.spot = spot;
    e.key.color.setRGB(...key);
    e.key.dir.set(...(base.spot ? ([-0.3, 0.92, 0.34] as C3) : z.dir)).normalize();
    const lr = 0.6 + (0.4 * (typeof u.light === 'number' ? u.light : 6.5)) / 6.5;
    e.key.range = 17 * (0.7 + 0.3 * lr);
    const fk = 1 + 0.035 * Math.sin(this.time * 9.1) + 0.025 * Math.sin(this.time * 14.7 + 1);
    if (spot) e.key.color.multiplyScalar(fk * (1 - 0.42 * this.knockLow));
    e.focus.set(cx, L.heightAt(cx, cy) * 0.35 + hh * 0.65 + 0.9, cy);
    this.hy += (e.focus.y - this.hy) * (Math.abs(e.focus.y - this.hy) > 2 ? 1 : 1 - Math.exp(-dt * 8));
    e.focus.y = this.hy;
    e.eye.set(px, hh, py);
    e.key.pos.set(px, hh + 4.4, py);
    U.uAmbUp.value.setRGB(...z.up);
    U.uAmbDn.value.setRGB(...z.dn);
    U.uWet.value = z.wet;
    U.uMinVis.value = z.minVis;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    e.shake = this.trauma * this.trauma * 0.32 * this.shakeK;
    dir?.camera(e, dt, this.vw / this.vh);
    e.updateCamera();
    const bk = dir ? 'all' : `${this.vw}x${this.vh}@${e.dist.toFixed(2)}`;
    if (dir) {
      if (bk !== this.boxKey) lv.seeAll();
      this.boxKey = bk;
    } else if (bk !== this.boxKey) {
      const s = e.shake;
      e.shake = 0;
      e.updateCamera();
      lv.setView(e.camera, e.focus);
      e.shake = s;
      e.updateCamera();
      this.boxKey = bk;
    }
    // things on the ground first
    this.batch.begin();
    this.ink.center(cx, cy);
    this.ink.begin();
    K.alarm.begin(cx, cy, hh, ss(0, 1, this.dawn));
    this.shots.begin();
    e.lf.begin(px, py);
    this.fl.length = 0;
    this.events(g, w);
    this.lights(w, px, py, hh, z, lr, fk);
    this.units(g, w, dt, run, alpha, px, py);
    dir?.draw(this, K, this.fl, run);
    for (const p of w.projs) if (!p.dead && lv.inView(p.x, p.y, 2)) this.shots.proj(p, alpha, e.lf, run);
    for (const q of w.zones) if (!q.dead && lv.inView(q.x, q.y, q.r + 1)) this.shots.zone(q, alpha, e.lf, run);
    this.batch.keep = false;
    this.drops.draw(w, cx, cy, K, e.lf, this.hover?.k === 'item' ? this.hover.id : -1);
    this.objects(g, w, run);
    if (run)
      for (const s of lv.smokes)
        if (Math.random() < run * 2.2 * K.detail && lv.inView(s.x, s.z, 2, 5))
          K.parts.add({
            x: s.x,
            y: s.y,
            z: s.z,
            vx: 0.25 + rnd(-0.1, 0.1),
            vy: rnd(0.5, 0.8),
            vz: 0.12,
            life: rnd(3, 4.6),
            s: 0.16,
            s1: rnd(0.7, 1.1),
            c: [0.2, 0.2, 0.22],
            sp: Math.random() < 0.5 ? SP.smoke : SP.smoke2,
            a: 0.3,
            rot: rnd(TAU),
            vr: rnd(-0.3, 0.3),
            lit: 0.9,
            turb: 0.4,
            fi: 0.2,
          });
    this.weather.draw(this.batch, this.ink, z, cx, cy, hh, run, K.detail * (1 - D * 0.6), (x, y) => L.heightAt(x, y));
    if (D > 0 && !dir) this.dawnAir(cx, cy, hh, D);
    K.step(run, e.lf, z.wind * 0.5, z.wind * 0.25);
    this.batch.end();
    this.shots.end();
    lv.syncObjs(w.objs, this.hover?.k === 'obj' ? this.hover.id : 0);
    this.exits(g, w);
    lv.refresh(cx, cy);
    this.flames.update(lv.flames, this.fl.concat(this.shots.flames));
    this.ink.render(e.gl, this.time);
    K.alarm.end(e.gl);
    // the eye
    this.fade = Math.min(1, this.fade + dt * 1.7);
    this.flash = Math.max(0, this.flash - dt * 1.9);
    this.hurt = Math.max(0, this.hurt - dt * 2.6);
    const lf = u.hp / Math.max(1, u.maxHp);
    this.low += ((!u.dead && lf < 0.32 ? (0.32 - lf) / 0.32 : 0) - this.low) * Math.min(1, dt * 4);
    this.gray += ((u.dead ? 1 : 0) - this.gray) * Math.min(1, dt * 1.6);
    const beat = Math.pow(Math.max(0, Math.sin(this.time * 5.2)), 6);
    e.setFx({
      hurt: clamp(this.hurt + this.low * (0.45 + 0.4 * beat)),
      gray: this.gray * 0.9,
      fade: ss(0, 1, this.fade),
      flash: this.fx.calm ? 0 : this.flash * this.flash * 0.9,
      retro: this.retro,
    });
    e.render(dt);
    this.adapt(dt);
  }

  private events(g: Game, w: World) {
    const me = g.u;
    const go = (ev: GameEvent) => {
      const q = ev as any;
      switch (ev.t) {
        case 'die': {
          const v = this.views.get(q.u);
          if (v) v.blow.over = clamp(q.over * 1.6);
          break;
        }
        case 'hit': {
          const v = this.views.get(q.u);
          const s = q.src !== undefined ? this.views.get(q.src) : undefined;
          if (v) {
            // should this be the end of it, it goes down away from whoever did it. Who bled out or burned only sinks
            const d = s && !q.dot ? Math.hypot(v.x - s.x, v.y - s.y) : 0;
            v.blow = { x: d ? (v.x - s!.x) / d : 0, y: d ? (v.y - s!.y) / d : 0, over: 0 };
          }
          if (v && !q.dot) {
            const big = q.crit || q.heavy;
            v.flinch(
              s ? q.x - s.x : 0,
              s ? q.y - s.y : 1,
              clamp(0.35 + (q.d / Math.max(1, v.u.maxHp)) * 2.2 + (big ? 0.3 : 0), 0, 1.3),
            );
            if (s && !q.sk?.includes?.('proj') && s.u.act && Math.hypot(s.x - q.x, s.y - q.y) < 3.4) {
              const st = big ? 0.075 : 0.035;
              v.stop = Math.max(v.stop, st);
              s.stop = Math.max(s.stop, st);
            }
          }
          if (q.src === me.id && !q.dot && (q.crit || q.heavy)) this.shake(q.crit ? 0.2 : 0.15, q.x, q.y);
          if (q.u === me.id && !q.dot) {
            const f = q.d / Math.max(1, me.maxHp);
            this.hurt = Math.min(1, Math.max(this.hurt, 0.25 + f * 2.4));
            if (f > 0.06) this.shake(0.16 + f * 0.9, me.x, me.y);
          }
          break;
        }
        case 'block':
          this.views.get(q.u)?.block();
          break;
        case 'shake':
          this.shake(q.a, q.x, q.y);
          break;
        case 'gone': {
          const v = this.views.get(q.u);
          if (v && v.dissolve <= 0) v.dissolve = 0.01;
          break;
        }
        case 'unsummon': {
          const v = this.views.get(q.u);
          if (v && v.dissolve <= 0) v.dissolve = 0.01;
          break;
        }
        case 'travel':
          this.fade = 0;
          this.pace.settle();
          break;
        case 'gear':
        case 'equip':
          this.gearA = [];
          break;
      }
      if (ev.t === 'fx' && q.id === 'smash') this.smash(w, me, q);
      if (!(this.blood === false && ev.t === 'die')) this.vfx.event(ev);
      this.sink(ev as StageEvent);
    };
    const a = w.events.splice(0),
      b = g.events.splice(0);
    for (const q of a) go(q);
    for (const q of b) go(q);
  }

  /** An urn or a crate goes to pieces. */
  private smash(w: World, me: Unit, q: { x: number; y: number; m: string }) {
    const o = w.objs.find(o => o.x === q.x && o.y === q.y && o.model === q.m);
    if (!o || !this.falls || this.tier === 'low' || !this.a.has(q.m)) return;
    v3.set(o.x, this.h(o.x, o.y), o.y);
    this.sherds.smash(this.falls, this.a.data(q.m), this.kit.for(q.m), v3, o.a, o.scale || 1, me);
  }

  private lights(w: World, px: number, py: number, hh: number, z: ZoneLook, lr: number, fk: number) {
    const L = w.level,
      lf = this.e.lf,
      k = (L.indoor ? 0.6 : 1) * (1 - 0.78 * this.knockLow),
      T = this.time,
      far = L.style === 'town' ? lampReach(nails(this.g!.ch)) : 1;
    for (const l of L.lights) {
      const up = l.r > 20 ? far : 1;
      if (Math.abs(l.x - px) > 22 * up || Math.abs(l.y - py) > 22 * up) continue;
      const f = l.f ? 1 + l.f * (0.07 * Math.sin(T * 8.3 + l.x * 3.1) + 0.05 * Math.sin(T * 13.9 + l.y * 2.3)) : 1;
      const q = k * f * up;
      lf.add(l.x, l.y, L.heightAt(l.x, l.y) + l.z, l.r * up, l.c[0] * q, l.c[1] * q, l.c[2] * q, 1);
    }
    for (const o of w.objs)
      if (o.light && !(o.kind === 'lamp' && o.state) && Math.abs(o.x - px) < 20 && Math.abs(o.y - py) < 20) {
        const q = k * (1 + 0.06 * Math.sin(T * 5 + o.id));
        lf.add(o.x, o.y, L.heightAt(o.x, o.y) + 1.2, o.light[3], o.light[0] * q, o.light[1] * q, o.light[2] * q, 1);
      }
    const c = z.lantern;
    if (!this.g!.u.dead && !this.director) {
      const d = fk * (1 - 0.42 * this.knockLow);
      lf.add(px, py, hh + 1.4, z.lanternR * lr, c[0] * d, c[1] * d, c[2] * d, 0);
    }
  }

  private units(g: Game, w: World, dt: number, run: number, alpha: number, px: number, py: number) {
    const lv = this.lv!,
      K = this.fx,
      lf = this.e.lf,
      L = w.level;
    const hv = this.hover && (this.hover.k === 'unit' || this.hover.k === 'npc') ? this.hover.id : -1;
    const ctx = {
      dt: run,
      time: this.time,
      alpha,
      h: (x: number, y: number) => L.heightAt(x, y),
      hover: hv,
      flames: this.fl,
      playerX: px,
      playerY: py,
      quality: this.tier === 'low' ? 0 : 1,
      falls: this.tier === 'low' ? null : this.falls,
    };
    if (!this.director) this.wake();
    this.falls?.step(run);
    this.sherds.update(run);
    // whose outline is in danger of being lost: everybody who stands in something of ours
    const own = w.zones.filter(z => z.team === 0 && !z.dead && !((z.delay ?? 0) > 0) && z.art !== 'none');
    let drawn = 0;
    for (const q of w.units) {
      if (q.data.off) {
        const v = this.views.get(q.id);
        if (v) {
          v.dispose();
          this.views.delete(q.id);
        }
        continue;
      }
      const mdl = bodyOf(q);
      let v = this.views.get(q.id);
      const near = q === g.u || lv.inView(q.x, q.y, 1.6 + (q.scale || 1), 2.4 * (q.scale || 1));
      if (v && v.model !== mdl) {
        const old = v;
        v.dispose();
        v = undefined;
        this.views.delete(q.id);
        if (this.a.has(mdl)) {
          v = new UnitView(q, this.a, mdl);
          v.a = old.a;
          this.e.scene.add(v.group);
          this.views.set(q.id, v);
          this.gearA = [];
        }
      }
      if (!v) {
        if (!near || !this.a.has(mdl) || (q.dead && q.noCorpse && q.deadT > 1.6) || (q.dead && q.corpseUsed)) continue;
        v = new UnitView(q, this.a, mdl);
        this.e.scene.add(v.group);
        this.views.set(q.id, v);
      }
      if (q === g.u) this.playerGear(v, g);
      else if (q.data.gear) v.setGear(q.data.gear as Gear);
      v.visible = true;
      if (v.stop > 0) v.stop = Math.max(0, v.stop);
      const alive = v.update(ctx);
      if (!alive || (!near && !lv.inView(q.x, q.y, 5 + (q.scale || 1), 5))) {
        v.dispose();
        this.views.delete(q.id);
        continue;
      }
      if (!near) continue;
      this.dress(v, q, g, K, lf, run);
      if (q.id === this.lock && !q.dead) K.alarm.kept(v.x, v.y, q.r + 0.3);
      const foe = q.team === 1 && !q.dead && !q.data.buried,
        lost =
          own.length > 0 &&
          (foe || q === g.u) &&
          own.some(z => {
            const f = z.follow ?? z;
            return Math.hypot(f.x - q.x, f.y - q.y) < z.r + 0.8;
          });
      v.stand(foe && lost && drawn < 16 ? 1 : 0, dt);
      if (foe && lost) drawn++;
      if (lost)
        K.alarm.figure(
          v.x,
          v.y,
          q.r * 1.15 + 0.1,
          v.height * (q.scale || 1) + v.z,
          this.e.camera.position,
          foe ? 0.62 : 0.45,
        );
    }
    for (const [id, v] of this.views)
      if (!w.byId.has(id) || !w.units.includes(v.u)) {
        if (v.dissolve <= 0) v.dissolve = 0.02;
        if (!v.update(ctx)) {
          v.dispose();
          this.views.delete(id);
        }
      }
  }
  private dress(v: UnitView, q: Unit, g: Game, K: FxKit, lf: Engine['lf'], dt: number) {
    const sc = q.scale || 1;
    const gone = v.dissolve > 0 ? 1 - v.dissolve : 1;
    const R = v.shadowR * sc;
    if (!(q.data.buried && !q.dead) && !v.meta.ghost)
      K.mark(
        v.x,
        v.y,
        R * (1 + v.z * 0.15) * (q.dead ? 1.35 : 1),
        SHAPE.shadow,
        v.a,
        0.62 * gone * clamp(1 - v.z * 0.22, 0.25),
        [0, 0, 0],
        [0, 0, 0],
        0,
        0.3,
        v.rig === 'quad' ? 0.62 : 1,
      );
    if (v.meta.ghost && !q.dead) K.mark(v.x, v.y, R * 1.6, SHAPE.disc, 0, 0.2, [0, 0, 0], [0.03, 0.06, 0.085]);
    const ul = q.light as unknown;
    if (Array.isArray(ul) && gone > 0.05 && !(q.data.buried && !q.dead)) {
      const k = (q.dead ? Math.max(0, 1 - q.deadT * 1.4) : 1) * (1 + 0.08 * Math.sin(this.time * 7 + q.id));
      if (k > 0) lf.add(v.x, v.y, v.gh + v.z + 1.3 * sc, ul[3], ul[0] * k, ul[1] * k, ul[2] * k, 1);
    }
    if (q.dead) return;
    if (q.data.pose === 'shade') glaring(v, this.batch, lf, this.time);
    this.shots.status(q, v.x, v.y, v.z, v.height * sc * 0.96, lf, dt, g.inTown ? null : g.u);
    tells(q, g.w, K, v.x, v.y, v.z, v.a, v.height * sc * 0.96, dt);
    if (v.tipOn > 0 && v.rig === 'humanoid' && dt > 0) {
      const el = q.act?.skill?.elem;
      const wt =
        el && el !== 'phys'
          ? PAL[el].mid
          : q.kind === 'player'
            ? ([1.15, 1.02, 0.82] as C3)
            : q.team === 1
              ? ([0.62, 0.5, 0.42] as C3)
              : ([0.7, 0.66, 0.56] as C3);
      K.trails.push(q.id, v.grip, v.tip, wt, 0.3, (v.main ? 1 : 0.6) * (q.kind === 'player' ? 0.9 : 0.7));
    }
    if (v.foot && v.speed > 0.8) this.step(v, q, g, K);
  }
  private step(v: UnitView, q: Unit, g: Game, K: FxKit) {
    const st = g.w.level.style,
      me = q === g.u;
    const side = v.foot * 0.11 * (q.scale || 1);
    const x = v.x + Math.cos(v.a) * side,
      y = v.y - Math.sin(v.a) * side;
    const run = v.speed > 2.6;
    if (me) this.sink({ t: 'foot', x, y, style: st, run } as unknown as StageEvent);
    const wet = this.look.wet > 0.4;
    if (SOFT.has(st) && (me || q.boss) && v.rig === 'humanoid')
      K.decal({
        x,
        y,
        r: 0.15 * (q.scale || 1),
        s: SP.foot,
        a: v.a,
        c: [0.012, 0.011, 0.01],
        k: 0.42,
        life: 7,
        fade: 0.6,
      });
    if (wet) K.mark(x, y, 0.4, SHAPE.ripple, 0, 0, [0, 0, 0], [0.05, 0.07, 0.075], 0.4);
    if (run && (me || Math.random() < 0.4))
      K.many(me ? 2 : 1, () =>
        K.p(x + rnd(-0.08, 0.08), y + rnd(-0.08, 0.08), 0.06, {
          vx: rnd(-0.3, 0.3) - Math.sin(v.a) * 0.5,
          vz: rnd(-0.3, 0.3) - Math.cos(v.a) * 0.5,
          vy: rnd(0.15, 0.5),
          drag: 2.4,
          life: rnd(0.35, 0.6),
          s: 0.08,
          s1: rnd(0.22, 0.38),
          c: DUSTY[st] ?? DUSTY.moor,
          sp: SP.smoke2,
          a: wet ? 0.18 : 0.34,
          rot: rnd(TAU),
          lit: 0.95,
        }),
      );
    if (q.boss || (q.scale || 1) > 1.4) this.shake(0.1, x, y);
  }

  private objects(g: Game, w: World, dt: number) {
    const K = this.fx,
      B = this.batch,
      T = this.time,
      lv = this.lv!;
    for (const o of w.objs) {
      if (!lv.inView(o.x, o.y, 2, 4)) continue;
      const h = K.h(o.x, o.y);
      const ch = (n: number) => Math.random() < n * dt * K.detail;
      switch (o.kind) {
        case 'portal': {
          const k = clamp((o.t ?? 1) * 2);
          const nx = Math.sin(o.a),
            ny = Math.cos(o.a);
          for (let i = 0; i < 3; i++)
            B.put(
              o.x + nx * (0.3 + 0.05 * i),
              h + 1.2,
              o.y + ny * (0.3 + 0.05 * i),
              (0.92 - i * 0.16) * k,
              SP.spiral,
              0.5 + i * 0.35,
              1.3 + i * 0.4,
              1.2 + i * 0.35,
              0.75,
              T * (1.5 + i * 0.9),
              0.85,
              MODE.up,
              0.68,
            );
          B.put(o.x, h + 1.15, o.y, 1.6 * k, SP.soft, 0.18, 0.5, 0.46, 0.4, 0, 1);
          K.mark(o.x, o.y, 1.4, SHAPE.spiral, -T * 1.2, 0.15, [0, 0, 0], mul([0.25, 0.75, 0.68], k));
          K.mark(o.x, o.y, 1.72, SHAPE.runes, T * 0.16, 0.3, [0.01, 0.01, 0.01], mul([0.12, 0.48, 0.44], k));
          if (ch(9)) {
            const a = rnd(TAU);
            K.p(o.x + Math.cos(a) * 1.1, o.y + Math.sin(a) * 1.1, rnd(0.1, 1.6), {
              vx: -Math.cos(a) * 1.3,
              vz: -Math.sin(a) * 1.3,
              vy: 0.3,
              life: 0.8,
              s: 0.05,
              c: [0.8, 2.1, 1.9],
              sp: SP.orb,
              add: 1,
            });
          }
          break;
        }
        case 'waypoint': {
          const known = g.ch.wps.includes(g.zone.id);
          K.mark(
            o.x,
            o.y,
            1.7,
            SHAPE.runes,
            T * 0.12,
            0.25,
            [0.01, 0.01, 0.01],
            known ? [0.42, 0.22, 0.05] : [0.06, 0.07, 0.085],
          );
          if (known && ch(3)) {
            const a = rnd(TAU);
            K.p(o.x + Math.cos(a) * 1.4, o.y + Math.sin(a) * 1.4, 0.05, {
              vy: rnd(0.4, 1),
              life: 1.6,
              s: 0.04,
              c: PAL.rad.hot,
              sp: SP.orb,
              add: 1,
              turb: 2,
            });
          }
          break;
        }
        case 'shrine':
          if (!o.state) {
            const C: Record<string, C3> = {
              might: [1.5, 0.3, 0.12],
              haste: [1.4, 1.3, 0.45],
              ward: [0.55, 0.7, 1.3],
              lantern: [1.9, 1.3, 0.5],
              plenty: [1.7, 1.25, 0.28],
              spirit: [0.4, 0.65, 1.6],
              ember: [1.9, 0.7, 0.16],
            };
            const c = C[o.data.k] ?? C.lantern;
            if (ch(7)) {
              const a = rnd(TAU);
              K.p(o.x + Math.cos(a) * 0.4, o.y + Math.sin(a) * 0.4, 1, {
                vy: rnd(0.4, 1.1),
                life: 1.4,
                s: 0.05,
                c,
                sp: SP.orb,
                add: 1,
                turb: 2.5,
              });
            }
            K.mark(o.x, o.y, 1.15, SHAPE.ring, 0, 0, [0, 0, 0], mul(c, 0.22 + 0.08 * Math.sin(T * 2)));
          }
          break;
        case 'mygrave':
          if (!o.state) {
            B.put(o.x, h + 1, o.y, 1, SP.shaft, 1.1, 0.75, 0.3, 0.6, 0, 1, MODE.up);
            if (ch(5))
              K.p(o.x + rnd(-0.5, 0.5), o.y + rnd(-0.5, 0.5), 0.1, {
                vy: rnd(0.5, 1.2),
                life: 1.6,
                s: 0.05,
                c: PAL.rad.hot,
                sp: SP.orb,
                add: 1,
                turb: 2,
              });
          }
          break;
        case 'tome':
          if (!o.state)
            B.put(
              o.x,
              h + 1.3 + 0.05 * Math.sin(T * 2 + o.id),
              o.y,
              0.16,
              SP.glint,
              1.6,
              1.3,
              0.7,
              0.55 + 0.35 * Math.sin(T * 3 + o.id),
              T * 0.4,
              1,
            );
          break;
        case 'chest':
          if (!o.state && o.data?.good && ch(2))
            K.p(o.x + rnd(-0.4, 0.4), o.y + rnd(-0.4, 0.4), 0.5, {
              life: 0.6,
              s: 0.12,
              c: [2, 1.5, 0.6],
              sp: SP.glint,
              add: 1,
              fi: 0.4,
              vr: 2,
            });
          break;
        case 'cocoon':
          if (!o.state && ch(2.5))
            K.p(o.x + rnd(-0.5, 0.5), o.y + rnd(-0.5, 0.5), rnd(0.4, 1.6), {
              vy: 0.2,
              life: 1.4,
              s: 0.06,
              c: [0.75, 0.72, 0.6],
              sp: SP.moth,
              turb: 6,
              lit: 0.5,
              rot: rnd(TAU),
            });
          break;
        case 'bigbell':
          if (g.bellLeft() > 0)
            K.mark(o.x, o.y, 5, SHAPE.ring, 0, 0, [0, 0, 0], mul([0.9, 0.6, 0.2], 0.4 + 0.25 * Math.sin(T * 3)));
          break;
      }
    }
    // the weather of bosses' rooms: exits that have just come unlocked, and the big props below ground
    this.bells(dt);
  }
  /** Big bells called down by skills are real models, dropped by the effects library. */
  private bells(dt: number) {
    const P = this.vfx.props;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.t += dt;
      if (p.t >= p.life) {
        P.splice(i, 1);
        continue;
      }
      const m = this.shots.mesh(p.m);
      if (!m) continue;
      const k = p.f(p.t, m);
      m.scale.multiplyScalar(Math.max(0.001, k));
    }
  }
  private exits(g: Game, w: World) {
    const lv = this.lv!,
      K = this.fx,
      T = this.time;
    for (const x of lv.exits) {
      const e = w.level.exits[x.i],
        s = x.stone,
        shut = g.exitLocked(x.i);
      s.mesh.material = shut ? this.kit.cold : this.kit.plain;
      if (x.mesh.visible) {
        if (!shut && lv.inView(s.x, s.y, 2))
          K.mark(
            s.x,
            s.y,
            1.72,
            SHAPE.runes,
            -T * 0.1,
            0.3,
            [0.01, 0.01, 0.01],
            mul([0.34, 0.18, 0.045], 0.85 + 0.15 * Math.sin(T * 1.7)),
          );
        continue;
      }
      if (shut) continue;
      x.mesh.visible = s.mesh.visible = true;
      const k = w.level.id + x.i;
      if (!this.seenExits.has(k)) {
        this.seenExits.add(k);
        this.vfx.dust(e.x, e.y, 16, 1.6, 1.3);
        this.vfx.motes(e.x, e.y, 22, PAL.rad.hot, 1.4);
      }
      lv.refresh(this.cam.x, this.cam.y, true);
    }
  }
  private dawnAir(x: number, y: number, h: number, D: number) {
    const T = this.time;
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4;
      const X = x + Math.sin(a) * (3 + i) + 2,
        Y = y + Math.cos(a) * (3 + i) - 2;
      const p = 0.5 + 0.5 * Math.sin(T * 0.5 + i * 1.7);
      this.batch.beam(
        X,
        h - 0.5,
        Y,
        X - 6.2 * 0.8,
        h + 9,
        Y + 6 * 0.8,
        0.9 + 0.5 * p,
        SP.band,
        0.5,
        0.37,
        0.16,
        0.16 * D * (0.4 + 0.6 * p),
      );
    }
  }

  /** Hold the frame rate: resolution first, then features. */
  private adapt(dt: number) {
    if (dt <= 0 || !this.judged) return;
    this.frameMs += (dt * 1000 - this.frameMs) * 0.05;
    if (this.auto && this.pace.feed(dt * 1000)) this.keepUp();
  }
  private keepUp() {
    const { tier, k } = this.pace.step;
    this.e.dynScale = k;
    if (this.tier !== tier) this.setTier(tier);
    else this.e.resize(this.vw, this.vh, this.e.dpr);
  }
  /** What was chosen in Options: 'auto' lets this machine find its own. */
  choose(q: 'auto' | Tier) {
    const was = this.auto;
    this.auto = q === 'auto';
    if (!this.ready) return;
    if (q === 'auto') {
      if (!was) this.keepUp();
    } else if (this.tier !== q || this.e.dynScale !== 1) {
      this.e.dynScale = 1;
      this.setTier(q);
    }
  }
  /** Going easy on the battery: half as many pictures, and never the finest, however easily this machine could. */
  saving(on: boolean) {
    if (this.pace.aim(on ? 30 : 60, on || SMALL ? 3 : 0, on ? 6 : SMALL ? 7 : 9)) this.unmet = true;
    if (this.unmet && this.auto && this.ready) {
      this.unmet = false;
      this.keepUp();
    }
  }
  /** What is wanted has changed, and the picture has not followed yet. */
  private unmet = false;
  get fps() {
    return 1000 / this.frameMs;
  }
  /** Objects near the player that can be used, for labels. */
  usable(): Obj[] {
    const g = this.g;
    return g && this.lv ? g.w.objs.filter(o => g.usable(o) && o.name && this.lv!.inView(o.x, o.y, 0)) : [];
  }
}
