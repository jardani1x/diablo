import type { Action, Aim, SkillDef, Unit } from './types';
import type { World } from './world';
import type { Game } from './game';
import { clamp, dirX, dirY, facing, turnTo } from '../core/math';
import { SKILLS } from '../data/skills';
import { FPS, framesFor } from './stats';
import { reach } from '../data/skills/util';
import { skillRank } from './character';
import { onDodge, onPhial, phialCap, setForm, setRite, startDawn } from './rules';
import { WALK_R } from './nav';
import { AWAY, CARRIES, LEAN, likeliest, PLACED, ROUND } from './target';

export type Thing = { k: 'obj' | 'item' | 'npc' | 'exit'; id: number };
/** What the player wants this frame. Mouse, keyboard, touch, gamepad and test bots all speak this. */
export interface Intent {
  mx: number;
  my: number;
  ax: number;
  ay: number;
  unit: number | null;
  thing: Thing | null;
  goto: { x: number; y: number } | null;
  hold: string | null;
  stand: boolean;
  assist: boolean;
  press: string[];
  /** `unit` was clicked and is being kept to: it is not followed over ground that is about to be struck. */
  keep?: boolean;
  /** With nobody pointed at, turn to whoever is nearest. */
  seek?: boolean;
}
export const newIntent = (): Intent => ({
  mx: 0,
  my: 0,
  ax: 0,
  ay: 0,
  unit: null,
  thing: null,
  goto: null,
  hold: null,
  stand: false,
  assist: false,
  press: [],
});
const DODGE_T = 0.32,
  DODGE_D = 3.6;
/** How far a skill carries, or 0 for one that is done by hand. */
const far = (u: Unit, s: SkillDef) =>
  s.id === 'strike'
    ? u.weaponKind === 'bow'
      ? 11
      : u.weaponKind === 'staff' || u.weaponKind === 'wand'
        ? 9
        : 0
    : (s.range ?? 0) >= 3
      ? s.range!
      : 0;

export class PlayerCtl {
  i: Intent = newIntent();
  private buf: { id: string; t: number } | null = null;
  private dodgeBuf = 0;
  private homeBuf = 0;
  private path: { x: number; y: number }[] | null = null;
  private pathKey = '';
  private pathT = 0;
  private useT = 0;
  private warnT = 0;
  private stuck = 0;
  constructor(private g: Game) {}
  reset() {
    this.i.goto = null;
    this.i.thing = null;
    this.i.unit = null;
    this.i.keep = false;
    this.path = null;
    this.buf = null;
    this.homeBuf = 0;
  }

  control = (w: World, u: Unit, dt: number) => {
    const I = this.i;
    this.dodgeBuf = Math.max(0, this.dodgeBuf - dt);
    this.homeBuf = Math.max(0, this.homeBuf - dt);
    this.useT = Math.max(0, this.useT - dt);
    this.warnT = Math.max(0, this.warnT - dt);
    if (this.buf && (this.buf.t -= dt) <= 0) this.buf = null;
    for (const p of I.press.splice(0)) this.press(w, u, p);
    const moving = Math.hypot(I.mx, I.my) > 0.2;
    if (u.act) {
      const a = u.act;
      if (a.channel) {
        this.channel(w, u, a, dt);
        if (u.act) return;
      } else {
        if (this.dodgeBuf > 0 && !a.uninterruptible && !a.move && this.canDodge(w, u)) {
          this.breakOff(w, u, a);
          this.dodge(w, u);
          return;
        }
        // the recovery half of a swing can be walked out of
        if (a.fired && moving && !a.move && !a.uninterruptible && a.t > a.hit + (a.dur - a.hit) * 0.45) u.act = null;
        else return;
      }
    }
    if (this.dodgeBuf > 0 && this.dodge(w, u)) return;
    if (u.stagger > 0) return;
    // asked for in the middle of a swing, the door home comes after it, and before the next one
    if (this.homeBuf > 0) {
      this.homeBuf = 0;
      this.g.castPortal();
      if (u.act) return;
    }
    if (this.buf) {
      const id = this.buf.id;
      if (this.use(w, u, id, dt, false)) {
        if (u.act) this.buf = null;
        return;
      }
    }
    if (I.hold && this.use(w, u, I.hold, dt, true)) return;
    if (moving) {
      I.goto = null;
      I.thing = null;
      w.walk(u, facing(I.mx, I.my), dt, clamp(Math.hypot(I.mx, I.my), 0.4, 1));
      return;
    }
    if (I.thing) {
      this.pursue(w, u, dt);
      return;
    }
    if (I.goto && !I.stand) {
      if (Math.hypot(I.goto.x - u.x, I.goto.y - u.y) < 0.18 || !this.go(w, u, I.goto.x, I.goto.y, dt)) {
        I.goto = null;
      }
    }
  };

  private press(w: World, u: Unit, p: string) {
    if (p === 'dodge') {
      this.dodgeBuf = 0.22;
      return;
    }
    if (p === 'red' || p === 'blue') return this.phial(w, u, p);
    if (p === 'dawn') {
      const ch = this.g.ch;
      if (ch.ember >= 100 && w.dawn <= 0 && !this.g.inTown) {
        ch.ember = 0;
        startDawn(w, u, ch);
      }
      return;
    }
    if (p === 'portal') {
      this.homeBuf = 1.5;
      return;
    }
    if (p === 'interact') {
      this.g.interactNearest();
      return;
    }
    if (p === 'run') {
      u.data.amble = !u.data.amble;
      w.emit('amble', { on: u.data.amble });
      return;
    }
    if (p === 'swap') {
      this.g.swapWeapons();
      return;
    }
    if (p.startsWith('skill:')) {
      const id = p.slice(6);
      const s = SKILLS[id];
      if (!s) return;
      if (s.aura) {
        if (skillRank(this.g.ch, u.st, id) > 0) {
          setRite(w, u, id);
          this.g.ch.rite = u.data.rite ?? undefined;
        }
        return;
      }
      this.buf = { id, t: 0.4 };
    }
  }

  private phial(w: World, u: Unit, k: 'red' | 'blue') {
    const ch = this.g.ch,
      id = 'phial_' + k;
    if (u.dead || ch[k] <= 0 || (u.cds[id] ?? 0) > w.time) {
      if (ch[k] <= 0) this.say(w, 'nophial', k);
      return;
    }
    if (k === 'red' ? u.hp >= u.maxHp - 1 : u.mp >= u.maxMp - 1) return;
    ch[k]--;
    u.cds[id] = w.time + 0.9;
    const p = 1 + u.st.potion / 100;
    if (k === 'red') {
      w.heal(u, u.maxHp * 0.22 * p);
      w.buff(u, { id, name: 'Red phial', icon: 'phial_red', dur: 3, mods: [['lifeRegenPct', 10 * p]] });
    } else {
      u.mp = Math.min(u.maxMp, u.mp + u.maxMp * 0.35 * p + 5);
      w.buff(u, { id, name: 'Blue phial', icon: 'phial_blue', dur: 4, mods: [['manaRegen', 250 * p]] });
    }
    w.emit('drink', { u: u.id, k });
    onPhial(w, u);
  }

  /** Whether a sidestep would start this instant. Nothing may be given up for one that would not. */
  private canDodge(w: World, u: Unit) {
    return (u.cds.dodge ?? 0) <= w.time && u.root <= 0;
  }
  /** Leave off what is being done, and say so if it had not landed yet. */
  private breakOff(w: World, u: Unit, a: Action) {
    u.act = null;
    if (!a.fired) w.emit('broken', { u: u.id, id: a.id, self: true });
  }
  private dodge(w: World, u: Unit): boolean {
    if (!this.canDodge(w, u)) return false;
    const I = this.i;
    this.dodgeBuf = 0;
    u.stagger = 0;
    const a = Math.hypot(I.mx, I.my) > 0.2 ? facing(I.mx, I.my) : I.assist ? u.a : facing(I.ax - u.x, I.ay - u.y);
    const ox = u.x,
      oy = u.y;
    I.goto = null;
    I.thing = null;
    const act: Action = {
      id: 'dodge',
      anim: 'dodge',
      t: 0,
      dur: DODGE_T + 0.03,
      hit: 9,
      fired: true,
      aim: { x: I.ax, y: I.ay, a, target: null },
      lvl: 1,
      rate: 1,
      uninterruptible: true,
      lockTurn: true,
    };
    act.move = w.dash(u, a, DODGE_D, DODGE_D / DODGE_T, { onEnd: (w, u) => onDodge(w, u, ox, oy, true) });
    w.startAction(u, act);
    u.a = a;
    u.invuln = Math.max(u.invuln, 0.28);
    u.cds.dodge = w.time + 2.4 / (1 + u.st.dodgeCd / 100);
    u.data.dodgeMax = 2.4 / (1 + u.st.dodgeCd / 100);
    w.fx('dust', ox, oy);
    w.emit('dodge', { u: u.id });
    return true;
  }

  private say(w: World, k: string, arg?: string) {
    if (this.warnT > 0) return;
    this.warnT = 1.2;
    w.emit('nope', { k, arg });
  }
  /** Which way the hero means: where the stick points, or else where they look. With a mouse, towards the pointer. */
  private bent(u: Unit): number {
    const I = this.i;
    return !I.assist ? facing(I.ax - u.x, I.ay - u.y) : this.steers() ? facing(I.mx, I.my) : u.a;
  }
  private steers() {
    return Math.hypot(this.i.mx, this.i.my) > 0.2;
  }
  /** Whom a skill would be for if it were used now, with nobody pointed at. */
  meant(id: string): Unit | null {
    const w = this.g.w,
      u = this.g.u,
      I = this.i,
      s = SKILLS[id];
    if (!s || s.self || s.aura || s.passive) return null;
    const ranged = far(u, s),
      arm = reach(u),
      a = this.bent(u);
    // a mouse with Shift held, or a skill for a piece of ground, goes exactly where it is pointed
    const seek = !!I.seek && !AWAY.has(id) && (I.assist || (!I.stand && !PLACED.has(id)));
    let ahead: Unit | null = null;
    if (I.assist) ahead = likeliest(w, u, a, ranged || arm + 2.6, ranged ? 0.9 : 1.6, 3);
    else if (!ranged) ahead = likeliest(w, u, a, arm + 1.1, 0.8, 3);
    else if (seek) ahead = likeliest(w, u, a, ranged, 0.35, 3);
    if (!seek) return ahead;
    const steers = this.steers();
    if (steers && CARRIES.has(id)) return ahead;
    if (ahead && (steers || !I.assist)) return ahead;
    // on the move nobody is gone after who is not in the way: the thumb knows better
    const near = ranged ? Math.min(ranged, ROUND) : arm + (steers ? 0.25 : 2.6);
    return likeliest(w, u, a, near, Math.PI, LEAN, !ranged && !steers) ?? ahead;
  }

  /** Try to use a skill now. True if it started, or if we are walking into range for it. */
  use(w: World, u: Unit, id: string, dt: number, held: boolean): boolean {
    let s: SkillDef | undefined = SKILLS[id];
    const g = this.g,
      ch = g.ch,
      I = this.i;
    if (!s || s.passive || s.aura) return false;
    let l = skillRank(ch, u.st, id);
    if (l <= 0) return false;
    if (g.inTown) return false;
    const cost = s.mana ? s.mana(l) * Math.max(0, 1 + u.st.manaCost / 100) : 0;
    const kind = u.weaponKind;
    if (s.weapon === 'bow' && kind !== 'bow') {
      this.say(w, 'weapon', 'a bow');
      return this.fallback(w, u, id, dt);
    }
    if (s.weapon === 'melee' && (kind === 'bow' || kind === 'wand')) {
      this.say(w, 'weapon', 'a hand weapon');
      return this.fallback(w, u, id, dt);
    }
    if ((u.cds[id] ?? 0) > w.time) {
      if (!held) this.say(w, 'cd', id);
      return held && id === ch.binds[0] ? this.fallback(w, u, id, dt) : false;
    }
    if (u.mp < cost) {
      this.say(w, 'mana', id);
      return this.fallback(w, u, id, dt);
    }
    let t = I.unit != null ? w.get(I.unit) : undefined;
    if (t && (t.dead || t.team !== 1 || t.data.buried)) t = undefined;
    const ranged = far(u, s);
    let a = this.bent(u);
    if (!t) t = this.meant(id) ?? undefined;
    if (t && !s.self) {
      const d = Math.hypot(t.x - u.x, t.y - u.y);
      const need = ranged ? ranged : reach(u) + 0.25 + t.r;
      if (d > need || (ranged && !w.sees(u.x, u.y, t.x, t.y))) {
        if (!I.stand && (I.unit != null || I.assist || I.seek)) {
          this.useT = 0;
          this.chase(w, u, t, dt);
          return true;
        }
        if (!ranged) t = undefined;
      }
    }
    if (t) a = facing(t.x - u.x, t.y - u.y);
    const tx = t ? t.x : I.assist ? u.x + dirX(a) * Math.min(5, ranged || 2) : I.ax,
      ty = t ? t.y : I.assist ? u.y + dirY(a) * Math.min(5, ranged || 2) : I.ay;
    const aim: Aim = { x: tx, y: ty, a, target: t ?? null };
    if (s.can && !s.can(w, u, aim, l)) return false;
    if (s.form && s.form !== 'any') {
      setForm(w, u, s.form);
      if (u.dirty) w.refresh(u);
      l = skillRank(ch, u.st, id);
    }
    const rate = s.attack ? w.haste(u) * (u.data.spd ?? 1) : w.castRate(u);
    const dur = framesFor(s.time ?? 0.8, rate) / FPS;
    const anim = s.anim === 'auto' ? autoAnim(u.weaponKind) : (s.anim ?? 'attack');
    const act: Action = {
      id,
      anim,
      t: 0,
      dur,
      hit: (s.hit ?? 0.5) * dur,
      fired: false,
      aim,
      lvl: l,
      rate,
      skill: s,
      uninterruptible: s.uninterruptible,
      lockTurn: s.lockTurn,
    };
    if (s.channel) {
      act.channel = true;
      act.fired = true;
      act.chT = 0.06;
      act.n = 0;
    } else {
      u.mp -= cost;
      g.ember(0);
    }
    if (s.cd) {
      const c = s.cd(l, u.st) * Math.max(0.4, 1 - u.st.cdr / 100);
      u.cds[id] = w.time + c;
      (u.data.cdMax ??= {})[id] = c;
    }
    const cl = w.hasBuff(u, 'cloak');
    if (cl && (s.attack || s.dmg) && id !== 'cloakofash') {
      const k = cl.data.k as number;
      w.dropBuff(u, 'cloak');
      w.buff(u, {
        id: 'ambush',
        name: 'Ambush',
        icon: 'cloakofash',
        dur: dur * 0.9 + 0.35,
        mods: [
          ['crit', 100],
          ['allPct', (k - 1) * 100 + 40],
        ],
        hidden: true,
      });
    }
    I.goto = null;
    I.thing = null;
    this.path = null;
    w.startAction(u, act);
    g.ch.best.casts = (g.ch.best.casts ?? 0) + 1;
    return true;
  }
  /** Walk up to somebody. One who is being kept to is not followed over ground that is about to be struck: we wait at the edge of it. */
  private chase(w: World, u: Unit, t: Unit, dt: number) {
    const x = u.x,
      y = u.y;
    w.approach(u, t.x, t.y, dt);
    if (this.i.keep && w.danger(u.x, u.y, u.r) && !w.danger(x, y, u.r)) {
      u.x = x;
      u.y = y;
      u.moving = false;
    }
  }
  /** Whether a skill would strike that one from where we stand. */
  reaches(id: string, t: Unit): boolean {
    const w = this.g.w,
      u = this.g.u,
      s = SKILLS[id];
    if (!s || s.self) return true;
    const r = far(u, s);
    return Math.hypot(t.x - u.x, t.y - u.y) <= (r || reach(u) + 0.25 + t.r) && (!r || w.sees(u.x, u.y, t.x, t.y));
  }
  private wayTo = { id: -1, t: -1, ok: true };
  /** Whether there is ground to walk on all the way to where it could be struck. Looked at again a few times a second. */
  canGet(id: string, t: Unit): boolean {
    const w = this.g.w,
      u = this.g.u,
      q = this.wayTo;
    if (q.id === t.id && w.time < q.t) return q.ok;
    const p = u.root > 0 ? null : w.level.nav.path(u.x, u.y, t.x, t.y, Math.min(u.r, WALK_R), 40000),
      e = p?.[p.length - 1];
    const r = SKILLS[id] ? far(u, SKILLS[id]) : 0;
    this.wayTo = {
      id: t.id,
      t: w.time + 0.3,
      ok: u.root > 0 || (!!e && Math.hypot(e.x - t.x, e.y - t.y) <= (r || reach(u) + 0.6 + t.r)),
    };
    return this.wayTo.ok;
  }
  /** Out of mana or holding the wrong thing: do something rather than nothing. */
  private fallback(w: World, u: Unit, id: string, dt: number): boolean {
    return id !== 'strike' && id === this.g.ch.binds[0] ? this.use(w, u, 'strike', dt, true) : false;
  }

  private channel(w: World, u: Unit, a: Action, dt: number) {
    const I = this.i,
      s = a.skill!;
    const held = I.hold === s.id || this.buf?.id === s.id;
    const cost = s.mana!(a.lvl) * Math.max(0, 1 + u.st.manaCost / 100);
    if ((this.dodgeBuf > 0 && this.canDodge(w, u)) || (!held && a.t > 0.18)) {
      u.act = null;
      w.emit('chanEnd', { u: u.id });
      return;
    }
    const t = I.unit != null ? w.get(I.unit) : undefined;
    let want =
      t && !t.dead && t.team === 1
        ? facing(t.x - u.x, t.y - u.y)
        : I.assist
          ? Math.hypot(I.mx, I.my) > 0.2
            ? facing(I.mx, I.my)
            : u.a
          : facing(I.ax - u.x, I.ay - u.y);
    if (s.id !== 'threshing' && (I.assist || (I.seek && !t))) {
      const q = I.assist && this.steers() ? likeliest(w, u, want, (s.range ?? 6) + 1, 1.2, 3) : (t ?? this.meant(s.id));
      if (q) want = facing(q.x - u.x, q.y - u.y);
    }
    a.aim.a = want;
    a.aim.x = I.ax;
    a.aim.y = I.ay;
    if (s.id === 'threshing') {
      const m =
        Math.hypot(I.mx, I.my) > 0.2
          ? facing(I.mx, I.my)
          : I.assist
            ? null
            : Math.hypot(I.ax - u.x, I.ay - u.y) > 0.6
              ? want
              : null;
      const fa = u.a;
      if (m !== null) w.walk(u, m, dt, 0.9);
      u.a = fa;
    } else u.a = turnTo(u.a, want, dt * 9);
    a.chT = (a.chT ?? 0) - dt;
    if (a.chT <= 0) {
      if (u.mp < cost) {
        this.say(w, 'mana', s.id);
        u.act = null;
        w.emit('chanEnd', { u: u.id });
        return;
      }
      a.chT += s.tick! / a.rate;
      u.mp -= cost;
      a.n = (a.n ?? 0) + 1;
      s.fire!(w, u, a.aim, a.lvl, a);
    }
  }

  /** Walk toward a point around obstacles. False when there is nowhere left to go. */
  go(w: World, u: Unit, x: number, y: number, dt: number, k = 1): boolean {
    const nav = w.level.nav,
      r = Math.min(u.r, WALK_R);
    this.pathT -= dt;
    if (nav.clearLine(u.x, u.y, x, y, r)) {
      this.path = null;
      const d = Math.hypot(x - u.x, y - u.y);
      w.walk(u, facing(x - u.x, y - u.y), dt, Math.min(k, d / (w.moveSpeed(u) * dt)));
      return d > 0.05 && this.notStuck(u, dt);
    }
    const key = Math.round(x * 2) + ',' + Math.round(y * 2);
    if (this.path?.length && this.pathT <= 0 && !nav.clearLine(u.x, u.y, this.path[0].x, this.path[0].y, r))
      this.path = null;
    if (!this.path || (key !== this.pathKey && this.pathT <= 0)) {
      this.path = nav.path(u.x, u.y, x, y, r, 40000);
      this.pathKey = key;
      this.pathT = 0.25;
    }
    const p = this.path;
    if (!p) return false;
    while (p.length && Math.hypot(p[0].x - u.x, p[0].y - u.y) < 0.12) p.shift();
    if (!p.length) return false;
    const d = Math.hypot(p[0].x - u.x, p[0].y - u.y);
    w.walk(u, facing(p[0].x - u.x, p[0].y - u.y), dt, Math.min(k, d / (w.moveSpeed(u) * dt)));
    return this.notStuck(u, dt);
  }
  private notStuck(u: Unit, dt: number) {
    if (Math.hypot(u.x - u.px, u.y - u.py) < u.speed * dt * 0.1) this.stuck += dt;
    else this.stuck = 0;
    if (this.stuck > 0.5) {
      this.stuck = 0;
      this.path = null;
      return false;
    }
    return true;
  }

  private pursue(w: World, u: Unit, dt: number) {
    const I = this.i,
      th = I.thing!;
    const p = this.g.locate(th);
    if (!p) {
      I.thing = null;
      return;
    }
    const d = Math.hypot(p.x - u.x, p.y - u.y);
    if (d < p.r) {
      u.a = facing(p.x - u.x, p.y - u.y);
      I.thing = null;
      I.goto = null;
      if (this.useT <= 0) {
        this.useT = 0.25;
        this.g.interact(th);
      }
      return;
    }
    if (!this.go(w, u, p.x, p.y, dt)) {
      if (d < p.r + 0.9) {
        I.thing = null;
        this.g.interact(th);
      } else I.thing = null;
    }
  }
  /** Cooldown fraction remaining for the HUD, 0 when ready. */
  cooldown(id: string): number {
    const u = this.g.u,
      w = this.g.w;
    const c = (u.cds[id] ?? 0) - w.time;
    if (c <= 0) return 0;
    const m = id === 'dodge' ? (u.data.dodgeMax ?? 2.4) : (u.data.cdMax?.[id] ?? c);
    return clamp(c / m, 0, 1);
  }
  phialCap() {
    return phialCap(this.g.ch, this.g.u);
  }
}
export const autoAnim = (k?: string) =>
  k === 'bow'
    ? 'shoot'
    : k === 'staff' || k === 'wand'
      ? 'cast'
      : k === 'spear' || k === 'dagger'
        ? 'thrust'
        : k === 'claw'
          ? 'claw'
          : 'slash';
