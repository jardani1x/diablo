import { Rng } from '../core/rng';
import { SHY, TOLL } from '../data/classes';
import { angDiff, clamp, dirX, dirY, facing, turnTo, segDist } from '../core/math';
import { newStats, addMods, ELEMS, ELEM_ADD, ELEM_PCT, mending, quicken, Mod, Elem, Stat } from './stats';
import type {
  Action,
  Buff,
  Dmg,
  GameEvent,
  GroundItem,
  HitOpts,
  MobSkill,
  Obj,
  Proj,
  Unit,
  UnitKind,
  Zone,
} from './types';
import type { Level } from './level';
import { lineOfSight, WALK_R } from './nav';
import { thinkMonster, thinkMinion } from './ai';
import { MONSTERS } from '../data/monsters';
import { onOmenHit, onOmenDeath, tickOmen, pricks } from '../data/omens';

const DT = 1 / 60;
const ACTIVE = 34; // simulation radius around the player
let NEXT = 1;
export const nextId = () => NEXT++;

/** Spells and companions grow a little with their owner's level, as weapons do with item level. */
/** Spells have no blade to sharpen, so the caster's level stands in for what better steel does for everyone else. */
export const byLevel = (u: Unit) => (u.kind === 'player' ? 1 + 0.035 * (u.lvl - 1) + 0.0022 * (u.lvl - 1) ** 2 : 1);

export interface WorldHooks {
  onKill(w: World, victim: Unit, killer: Unit | null): void;
  onPlayerDeath(w: World, killer: Unit | null): void;
  onUse(w: World, o: Obj): void;
  onPickup(w: World, g: GroundItem): boolean;
  onNpc(w: World, u: Unit): void;
  stats(u: Unit): void;
  areaLevel: number;
}

/** One live level: units, projectiles, ground effects, objects, loot, and the rules that move them. Knows nothing about rendering. */
/** The nail that gets past each immunity. */
const BREAK: Partial<Record<Elem, Stat>> = { fire: 'brkF', cold: 'brkC', light: 'brkL', pois: 'brkP' };
export class World {
  level!: Level;
  units: Unit[] = [];
  projs: Proj[] = [];
  zones: Zone[] = [];
  items: GroundItem[] = [];
  objs: Obj[] = [];
  events: GameEvent[] = [];
  rng: Rng;
  time = 0;
  player!: Unit;
  hooks: WorldHooks;
  active: Unit[] = [];
  byId = new Map<number, Unit>();
  dawn = 0;
  paused = false;
  diff = 0;
  playersDmg = 1;
  private tmp = { x: 0, y: 0 };
  constructor(seed: number, hooks: WorldHooks) {
    this.rng = new Rng(seed);
    this.hooks = hooks;
  }

  emit(t: string, o: Record<string, any> = {}) {
    if (t === 'warn' || t === 'warnLine') {
      // a warning given while winding up is taken back if the blow is
      if (this.winding !== undefined) o = { by: this.winding, ...o };
      this.dangers.push({
        x: o.x,
        y: o.y,
        r: o.r ?? o.w / 2,
        inner: o.inner ?? 0,
        a: o.a ?? 0,
        len: o.len ?? 0,
        until: this.time + o.dur,
        by: o.by,
      });
    }
    if (this.events.length < 600) this.events.push({ t, ...o });
  }
  /** Ground that has been marked and not yet struck. */
  dangers: { x: number; y: number; r: number; inner: number; a: number; len: number; until: number; by?: number }[] =
    [];
  private winding: number | undefined;
  /** Whether somebody this wide would be standing on marked ground. */
  danger(x: number, y: number, pad = 0): boolean {
    for (const d of this.dangers) {
      if (d.until <= this.time) continue;
      const l = d.len
        ? segDist(x, y, d.x, d.y, d.x + dirX(d.a) * d.len, d.y + dirY(d.a) * d.len)
        : Math.hypot(x - d.x, y - d.y);
      if (l < d.r + pad && l >= d.inner) return true;
    }
    return false;
  }
  /** It is the enemy's turn, or the turn of something he has thrown or left lying. What is seen of it must not be mistaken for the hero's own. */
  private theirs = false;
  fx(id: string, x: number, y: number, o: Record<string, any> = {}) {
    this.emit('fx', this.theirs ? { id, x, y, foe: true, ...o } : { id, x, y, ...o });
  }
  text(x: number, y: number, s: string, c = '#d8c79a') {
    this.emit('text', { x, y, s, c });
  }

  // ---------------------------------------------------------------- units
  makeUnit(
    kind: UnitKind,
    def: string,
    name: string,
    model: string,
    x: number,
    y: number,
    o: Partial<Unit> = {},
  ): Unit {
    const u: Unit = {
      id: nextId(),
      kind,
      team: kind === 'monster' ? 1 : kind === 'npc' ? 2 : 0,
      def,
      name,
      model,
      x,
      y,
      px: x,
      py: y,
      a: 0,
      r: 0.38,
      z: 0,
      pz: 0,
      lvl: 1,
      hp: 1,
      maxHp: 1,
      mp: 0,
      maxMp: 0,
      base: [],
      st: newStats(),
      dirty: true,
      speed: 3,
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
      invuln: 0,
      tags: [],
      wdmg: [1, 2],
      aggro: false,
      spawnT: 0,
      xpv: 0,
      data: {},
      mass: 1,
      armorBase: 0,
      res: {},
      ...o,
    };
    return u;
  }
  addUnit(u: Unit) {
    this.units.push(u);
    this.byId.set(u.id, u);
    if (u.dirty) this.refresh(u);
    return u;
  }
  refresh(u: Unit) {
    u.dirty = false;
    const lf = u.maxHp > 0 ? u.hp / u.maxHp : 1;
    if (u.kind === 'player') {
      this.hooks.stats(u);
      return;
    }
    const s = newStats();
    addMods(s, u.base);
    for (const b of u.buffs) addMods(s, b.mods, b.stacks);
    u.st = s;
    const mh = u.data.baseHp !== undefined ? u.data.baseHp * (1 + s.lifePct / 100) + s.life : u.maxHp;
    if (mh !== u.maxHp) {
      u.maxHp = mh;
      u.hp = Math.min(mh, lf * mh);
    }
  }
  get(id: number | null | undefined) {
    return id == null ? undefined : this.byId.get(id);
  }
  enemies(a: Unit, b: Unit) {
    return a.team !== b.team && a.team !== 2 && b.team !== 2;
  }
  /** Living units within r of a point; `team` is the team to find. */
  near(x: number, y: number, r: number, team: number, out: Unit[] = []): Unit[] {
    out.length = 0;
    for (const u of this.active) {
      if (u.dead || u.team !== team) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d <= r + u.r) out.push(u);
    }
    return out;
  }
  nearest(x: number, y: number, r: number, team: number, f?: (u: Unit) => boolean): Unit | null {
    let b: Unit | null = null,
      bd = r;
    for (const u of this.active) {
      if (u.dead || u.team !== team || u.stealth || (u.spawnT > 0 && u.data.buried)) continue;
      const d = Math.hypot(u.x - x, u.y - y) - u.r;
      if (d < bd && (!f || f(u))) {
        bd = d;
        b = u;
      }
    }
    return b;
  }
  corpses(x: number, y: number, r: number) {
    return this.units.filter(
      u => u.dead && !u.corpseUsed && !u.noCorpse && u.team === 1 && u.deadT < 20 && Math.hypot(u.x - x, u.y - y) < r,
    );
  }
  sees(ax: number, ay: number, bx: number, by: number) {
    return lineOfSight(this.level.sight, this.level.w, this.level.h, ax, ay, bx, by);
  }

  // ---------------------------------------------------------------- buffs
  buff(u: Unit, b: Partial<Buff> & { id: string; dur: number }): Buff {
    const o = u.buffs.find(q => q.id === b.id);
    if (o) {
      o.t = Math.max(o.t, b.dur);
      o.dur = Math.max(b.dur, o.t);
      if (b.maxStacks) o.stacks = Math.min(b.maxStacks, o.stacks + (b.stacks ?? 1));
      else if (b.mods) o.mods = b.mods;
      if (b.absorb) o.absorb = Math.max(o.absorb ?? 0, b.absorb);
      if (b.data) o.data = b.data;
      if (b.src) o.src = b.src;
      u.dirty = true;
      return o;
    }
    const n: Buff = { stacks: 1, tickT: b.tick ?? 0, ...b, t: b.dur } as Buff;
    u.buffs.push(n);
    u.dirty = true;
    return n;
  }
  hasBuff(u: Unit, id: string) {
    return u.buffs.find(b => b.id === id);
  }
  dropBuff(u: Unit, id: string) {
    const i = u.buffs.findIndex(b => b.id === id);
    if (i >= 0) {
      const [b] = u.buffs.splice(i, 1);
      u.dirty = true;
      b.onEnd?.(this, u, b);
    }
  }

  // ---------------------------------------------------------------- damage
  /** Weapon damage roll for a unit, including flat elemental adds. */
  weapon(u: Unit, mult = 1, convert?: Elem): Dmg {
    const [a, b] = u.wdmg;
    const p = this.rng.range(a, b) * mult * (1 + u.st.physPct / 100 + u.st.allPct / 100);
    const d: Dmg = {};
    if (convert) d[convert] = p * (1 + u.st[ELEM_PCT[convert]] / 100);
    else d.phys = p;
    for (const e of ELEMS) {
      const k = ELEM_ADD[e];
      if (!k) continue;
      const v = u.st[k];
      if (v > 0)
        d[e] = (d[e] ?? 0) + v * this.rng.range(0.8, 1.2) * mult * (1 + (u.st[ELEM_PCT[e]] + u.st.allPct) / 100);
    }
    return d;
  }
  /** Scale a spell's base damage by the caster's stats. */
  spell(u: Unit, d: Dmg, mult = 1): Dmg {
    const o: Dmg = {};
    mult *= byLevel(u);
    for (const e of ELEMS)
      if (d[e])
        o[e] =
          d[e]! *
          mult *
          this.rng.range(0.86, 1.14) *
          (1 + (u.st[ELEM_PCT[e]] + u.st.allPct + (u.kind === 'player' ? u.st.spellPct : 0)) / 100);
    return o;
  }

  hit(src: Unit | null, dst: Unit, dmg: Dmg, o: HitOpts = {}): number {
    if (dst.dead || dst.invuln > 0 || dst.team === 2 || dst.data.immune) {
      if (src && !o.dot && !o.proc && !o.quiet) this.spared(src, dst);
      return 0;
    }
    if (src && !this.enemies(src, dst)) return 0;
    const S = src?.st,
      D = dst.st;
    const isP = dst.kind === 'player';
    if (!o.dot && !o.proc) {
      if (D.evade > 0 && this.rng.chance(clamp(D.evade, 0, 60) / 100)) {
        this.emit('evade', { u: dst.id, src: src?.id });
        return 0;
      }
      if (dst.data.guard && !o.noBlock && src && this.shielded(dst, src)) {
        this.emit('block', { u: dst.id, src: src.id, guard: 1 });
        return 0;
      }
      if (D.block > 0 && !o.noBlock && !dst.stun && this.rng.chance(clamp(D.block, 0, 65) / 100)) {
        this.emit('block', { u: dst.id, src: src?.id });
        if (dst.data.onBlock) dst.data.onBlock(this, dst, src);
        return 0;
      }
    }
    let crit = false;
    if (S && !o.dot && !o.noCrit) {
      let c = S.crit + (o.critBonus ?? 0);
      const q = this.hasBuff(dst, 'quarry');
      if (q && src!.kind !== 'monster') c += q.stacks * (q.data?.crit ?? 4);
      if (this.hasBuff(dst, 'shock')) c += 8;
      crit = !!o.forceCrit || this.rng.chance(clamp(c, 0, 95) / 100);
    }
    let mul = 1;
    if (crit) mul *= 1.5 + S!.critDmg / 100;
    if (S) {
      if (dst.tags.includes('undead')) mul *= 1 + S.undead / 100;
      if (dst.rank > 0) mul *= 1 + S.boss / 100;
    }
    mul *= Math.max(0.1, 1 + D.dmgTaken / 100);
    mul *= Math.max(0.2, 1 - D.drPct / 100);
    // whoever the amazon has marked has eyes on him, and knows it
    if (isP && src) mul *= 1 - (SHY / 100) * (this.hasBuff(src, 'quarry')?.stacks ?? 0);
    const own = src?.owner?.st ?? S,
      blow = !!S && !o.dot && !o.proc && !o.spell;
    const dead = blow && !crit && S!.deadly > 0 && this.rng.chance(Math.min(75, S!.deadly) / 100),
      imm = dst.data.imm as Elem[] | undefined;
    let tot = 0,
      main: Elem = 'phys',
      mv = 0,
      held = 0;
    const pen = isP ? this.diff * 25 : 0;
    for (const e of ELEMS) {
      let v = dmg[e],
        r = 0;
      if (!v) continue;
      if (imm?.includes(e)) {
        if (!own || !own[BREAK[e]!]) {
          if (this.time - (dst.data.immT ?? -9) > 0.8) {
            dst.data.immT = this.time;
            this.emit('immune', { u: dst.id, e, src: src?.id });
          }
          continue;
        }
        v *= 0.35;
      }
      v *= mul;
      if (e === 'phys') {
        if (dead) v *= 2;
        if (!o.dot) {
          const al = src?.lvl ?? dst.lvl;
          const ar = Math.max(0, dst.armorBase + D.armor) * (1 + D.armorPct / 100);
          v *= 1 - clamp(ar / (ar + 60 + 22 * al), 0, 0.78);
        }
      } else {
        const k = e === 'fire' ? D.resF : e === 'cold' ? D.resC : e === 'light' ? D.resL : e === 'pois' ? D.resP : 0;
        r = clamp(
          (dst.res[e] ?? 0) + k + (e === 'rad' ? 0 : D.resAll) - (e === 'rad' ? 0 : pen),
          -100,
          isP ? 75 + D.maxRes : 90,
        );
        v *= 1 - r / 100;
      }
      if (v > mv) {
        mv = v;
        main = e;
        held = r;
      }
      tot += v;
    }
    if (!o.dot) tot = Math.max(tot * 0.15, tot - D.dr);
    if (tot <= 0) return 0;
    if (src?.kind === 'player' || src?.owner?.kind === 'player') tot *= this.playersDmg;
    // a crushing blow takes a share of whatever is left
    let crush = false;
    if (blow && S!.crush > 0 && this.rng.chance(Math.min(75, S!.crush) / 100)) {
      crush = true;
      tot += Math.max(0, dst.hp) * [0.2, 0.12, 0.08, 0.03][dst.rank] * (o.melee ? 1 : 0.5);
    }
    // absorbs
    for (const b of dst.buffs)
      if (b.absorb && tot > 0) {
        const a = Math.min(b.absorb, tot);
        b.absorb -= a;
        tot -= a;
        this.emit('absorb', { u: dst.id });
        if (b.absorb <= 0) {
          b.t = 0;
        }
      }
    if (isP && dst.data.char?.cls === 'sorcerer') {
      const m = Math.min(dst.mp, (tot * TOLL) / 100);
      dst.mp -= m;
      tot -= m;
    }
    dst.hp -= tot;
    dst.hitFlash = o.dot ? Math.max(dst.hitFlash, 0.25) : 1;
    dst.data.lastHit = this.time;
    const by = src?.owner ?? src;
    if (isP) dst.data.fought = this.time;
    if (by?.kind === 'player') by.data.fought = this.time;
    if (!o.quiet)
      this.emit('hit', {
        u: dst.id,
        x: dst.x,
        y: dst.y,
        d: tot,
        crit,
        e: main,
        src: src?.id,
        dot: !!o.dot,
        heavy: !!o.heavy,
        sk: o.skill,
        dead,
        crush,
        res: Math.round(held),
      });
    if (blow && S!.wound > 0 && dst.hp > 0 && this.rng.chance(Math.min(100, S!.wound) / 100))
      this.dot(src!, dst, 'bleed', 'phys', Math.max(tot * 0.6, 4 + src!.lvl * 2 + src!.lvl * src!.lvl * 0.05), 6);
    if (src && !o.noReact) this.react(src, dst, dmg, tot, crit, o);
    if (!dst.aggro && dst.team === 1) this.alert(dst);
    if (dst.hp > 0 && S && S.execute > 0 && dst.hp / dst.maxHp < S.execute / 100 && dst.rank < 3 && !o.dot) {
      this.fx('execute', dst.x, dst.y);
      dst.hp = 0;
    }
    if (dst.hp <= 0) {
      if (isP && dst.data.cheatDeath?.(this, dst)) return tot;
      this.kill(dst, src, main, tot);
    }
    return tot;
  }
  /** A raised shield stops one blow from the front and then takes a while to come back up. Nobody guards and swings at once. */
  guarding(u: Unit) {
    const G = u.data.guard;
    return !!G && this.time >= G.t && !u.act && u.stun <= 0 && u.stagger <= 0 && !u.data.dormant;
  }
  private shielded(u: Unit, src: Unit) {
    if (!this.guarding(u) || Math.abs(angDiff(u.a, facing(src.x - u.x, src.y - u.y))) > 1.15) return false;
    u.data.guard.t = this.time + u.data.guard.rest;
    return true;
  }
  /** Everything that follows a landed hit: leech, statuses, stagger, thorns, hooks. */
  private react(src: Unit, dst: Unit, dmg: Dmg, tot: number, crit: boolean, o: HitOpts) {
    const S = src.st;
    if (!o.dot) {
      if (o.melee || (o.skill && !o.spell)) {
        if (S.ll > 0) this.heal(src, ((tot * Math.min(S.ll, 25)) / 100) * (this.diff ? 0.6 : 1), true);
        if (S.ml > 0) src.mp = Math.min(src.maxMp, src.mp + ((tot * Math.min(S.ml, 25)) / 100) * 0.5);
      }
      if (o.leech) this.heal(src, tot * o.leech, true);
      if (S.loh > 0 && !o.proc) this.heal(src, S.loh, true);
      const thr =
        0.16 *
        dst.maxHp *
        (1 + dst.st.stagRes / 100) *
        (dst.rank === 3 ? 9 : dst.rank === 2 ? 3 : dst.rank === 1 ? 2 : 1);
      if ((tot > thr || o.stun) && !dst.act?.uninterruptible && dst.kind !== 'dummy') {
        if (tot > thr) {
          dst.stagger = Math.max(dst.stagger, 0.26);
          if (dst.act && !dst.act.move && dst.kind !== 'player') this.cut(dst, src);
        }
      }
      const kr = 1 - clamp(dst.st.stagRes / 100, 0, 1);
      let kn = o.knock ?? 0;
      if (S.knock > 0 && this.rng.chance(S.knock / 100)) kn = Math.max(kn, 5);
      if (kn > 0 && dst.rank < 3) {
        const fx = o.fromX ?? src.x,
          fy = o.fromY ?? src.y;
        const dx = dst.x - fx,
          dy = dst.y - fy,
          l = Math.hypot(dx, dy) || 1;
        const m = (kn * kr) / (dst.mass * (dst.rank ? 1.8 : 1));
        dst.kx += (dx / l) * m;
        dst.ky += (dy / l) * m;
      }
      let st = o.stun ?? 0;
      if (S.stunCh > 0 && !o.proc && this.rng.chance(S.stunCh / 100)) st = Math.max(st, 0.8);
      if (st > 0) this.stun(dst, st);
      if (o.root)
        (this.buff(dst, { id: 'root', dur: o.root * (dst.rank === 3 ? 0.2 : 1), debuff: true }),
          (dst.root = Math.max(dst.root, o.root * (dst.rank === 3 ? 0.2 : 1))));
      if (o.fear && dst.rank < 2) dst.fear = Math.max(dst.fear, o.fear);
      const sl = Math.max(o.slow ?? 0, S.slowHit);
      if (sl > 0)
        this.buff(dst, {
          id: 'slow',
          dur: o.slowDur ?? 1.5,
          mods: [
            ['ms', -sl],
            ['ias', -sl * 0.6],
          ],
          debuff: true,
        });
      if (src.data.onHit && !o.proc) src.data.onHit(this, src, dst, tot, crit, o);
      if (dst.data.onStruck) dst.data.onStruck(this, dst, src, tot, o);
      if (src.omens?.length) onOmenHit(this, src, dst, tot, o);
      const th =
        dst.st.thorns + (tot * dst.st.thornsPct) / 100 + (dst.omens?.length ? pricks(dst, src, tot, this.time) : 0);
      if (th > 0 && o.melee) this.hit(dst, src, { phys: th }, { proc: true, noCrit: true, quiet: true, noReact: true });
    }
    // elemental ailments
    if (dst.dead || dst.hp <= 0) return;
    const share = (e: Elem) => (dmg[e] ?? 0) > 0;
    if (!o.dot && src.kind !== 'monster' && dst.data.conj !== false) src.data.conjoin?.(this, src, dst, dmg, o);
    if (o.chill !== 0 && share('cold') && !o.dot) {
      const p = Math.max(o.chill ?? 0, 2) * (dst.kind === 'player' ? 0.6 : 1);
      this.buff(dst, {
        id: 'chill',
        dur: p * (dst.rank === 3 ? 0.4 : 1),
        mods: [
          ['ms', -(35 + S.chillPct * 0.3)],
          ['ias', -20],
        ],
        debuff: true,
        src,
      });
    }
    if (o.burn && share('fire') && !o.dot) this.burn(src, dst, tot * o.burn, 3);
    if (share('light') && !o.dot) this.buff(dst, { id: 'shock', dur: 3, debuff: true, src });
    if (o.bleed) this.dot(src, dst, 'bleed', 'phys', tot * o.bleed, 4);
  }
  /** Damage over time: total spread over dur, refreshed rather than stacked if weaker. */
  dot(src: Unit, dst: Unit, id: string, e: Elem, total: number, dur: number) {
    const per = (total / dur) * 0.5;
    const ex = this.hasBuff(dst, id);
    const v = ex ? Math.max(per, ex.data * 0.85) : per;
    this.buff(dst, {
      id,
      dur,
      tick: 0.5,
      data: v,
      debuff: true,
      src,
      onTick: (w, u, b) => {
        w.hit(b.src && !b.src.dead ? b.src : null, u, { [e]: b.data }, { dot: true, noCrit: true, quiet: true });
      },
    });
  }
  burn(src: Unit, dst: Unit, total: number, dur: number) {
    this.dot(src, dst, 'burn', 'fire', total * (1 + src.st.burnPct / 100), dur);
  }
  poison(src: Unit, dst: Unit, total: number, dur: number) {
    this.dot(src, dst, 'poison', 'pois', total, dur);
  }
  stun(u: Unit, t: number, freeze = false) {
    if (u.rank === 3) t *= 0.15;
    else if (u.rank === 2) t *= 0.5;
    const last = u.data.stunDR ?? -9;
    if (this.time - last < 3) t *= 0.6;
    u.data.stunDR = this.time;
    if (t < 0.1) return;
    u.stun = Math.max(u.stun, t);
    if (freeze) this.buff(u, { id: 'freeze', dur: t, debuff: true });
    else this.buff(u, { id: 'stun', dur: t, debuff: true });
    if (u.act && !u.act.uninterruptible) this.cut(u);
  }
  /** Something was stopped before it was done. Says so, and whether it was worth stopping, and takes its warnings back. */
  private cut(u: Unit, by?: Unit) {
    const a = u.act!;
    u.act = null;
    this.dangers = this.dangers.filter(d => d.by !== u.id);
    if (!a.fired || a.channel)
      this.emit('broken', {
        u: u.id,
        id: a.id,
        by: by?.id,
        big: u.kind === 'player' || u.rank > 0 || (a.mob?.cd ?? 0) > 0,
      });
  }
  /** A blow that came to nothing because it could not have done anything: the hero had stepped aside, or there is no hurting that one yet. */
  private spared(src: Unit, dst: Unit) {
    if (dst.dead || !this.enemies(src, dst)) return;
    if (dst.kind === 'player') {
      if (dst.act?.id === 'dodge') this.emit('slip', { u: dst.id, src: src.id });
    } else if (!dst.data.buried && (dst.boss || !dst.data.dormant) && this.time - (dst.data.immT ?? -9) > 1.6) {
      dst.data.immT = this.time;
      this.emit('immune', { u: dst.id, src: src.id });
    }
  }
  heal(u: Unit, v: number, quiet = false) {
    if (u.dead || v <= 0) return;
    const b = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + v);
    if (!quiet && u.hp - b > 1) this.emit('heal', { u: u.id, v: u.hp - b });
  }
  alert(u: Unit) {
    if (u.aggro) return;
    u.aggro = true;
    this.emit('aggro', { u: u.id });
    for (const q of this.active)
      if (!q.dead && q.team === 1 && !q.aggro && !q.data.dormant && Math.hypot(q.x - u.x, q.y - u.y) < 7) {
        q.aggro = true;
      }
  }
  kill(u: Unit, src: Unit | null, e: Elem = 'phys', over = 0) {
    if (u.dead) return;
    u.dead = true;
    u.deadT = 0;
    u.hp = 0;
    u.act = null;
    u.moving = false;
    if (this.dangers.length) this.dangers = this.dangers.filter(d => d.by !== u.id);
    const killer = src?.owner ?? src;
    const bs = u.buffs;
    u.data.marked = bs.find(b => b.id === 'quarry')?.stacks ?? 0;
    u.data.burned = bs.some(b => b.id === 'burn');
    u.buffs = [];
    for (const b of bs) if (b.id === 'burn' || b.id === 'poison' || b.data?.onDeath) b.data?.onDeath?.(this, u, b);
    this.emit('die', {
      u: u.id,
      x: u.x,
      y: u.y,
      e,
      over: over / u.maxHp,
      frozen: bs.some(b => b.id === 'freeze'),
      burn: bs.some(b => b.id === 'burn'),
    });
    u.data.deathE = e;
    u.data.onDeath?.(this, u, killer);
    if (u.omens?.length) onOmenDeath(this, u);
    if (u.kind === 'player') {
      this.hooks.onPlayerDeath(this, killer);
      return;
    }
    if (u.team === 1 && killer) {
      if (killer.kind === 'player' || killer.owner?.kind === 'player') {
        const p = this.player;
        if (p && !p.dead) {
          if (p.st.lok) this.heal(p, p.st.lok, true);
          if (p.st.mok) p.mp = Math.min(p.maxMp, p.mp + p.st.mok);
          p.data.onKill?.(this, p, u, src);
        }
      }
    }
    this.hooks.onKill(this, u, killer);
  }

  // ---------------------------------------------------------------- attack shapes
  arc(u: Unit, range: number, deg: number, dmg: Dmg | (() => Dmg), o: HitOpts = {}, a = u.a, max = 99): Unit[] {
    const hit: Unit[] = [];
    const half = (deg * Math.PI) / 360;
    const list = this.near(u.x, u.y, range + u.r, u.team === 1 ? 0 : 1, []);
    list.sort((p, q) => Math.hypot(p.x - u.x, p.y - u.y) - Math.hypot(q.x - u.x, q.y - u.y));
    for (const t of list) {
      const d = Math.hypot(t.x - u.x, t.y - u.y);
      const lee = Math.asin(clamp(t.r / Math.max(d, t.r), 0, 1));
      if (d > t.r + u.r + 0.15 && Math.abs(angDiff(a, facing(t.x - u.x, t.y - u.y))) > half + lee) continue;
      if (!this.sees(u.x, u.y, t.x, t.y)) continue;
      this.hit(u, t, typeof dmg === 'function' ? dmg() : dmg, { melee: true, ...o });
      hit.push(t);
      if (hit.length >= max) break;
    }
    // it was meant for somebody who is no longer there
    const A = u.act,
      m = A?.aim.target;
    if (A && m && !hit.length && !A.missed && !m.dead && Math.hypot(m.x - u.x, m.y - u.y) < range + 2 + m.r) {
      A.missed = true;
      this.emit('miss', { u: m.id, src: u.id });
    }
    this.smash(u.x + dirX(a) * range * 0.6, u.y + dirY(a) * range * 0.6, range * 0.7, u);
    return hit;
  }
  circle(
    src: Unit,
    x: number,
    y: number,
    r: number,
    dmg: Dmg | ((t: Unit) => Dmg) | null,
    o: HitOpts = {},
    f?: (t: Unit) => void,
  ): Unit[] {
    const l = this.near(x, y, r, src.team === 1 ? 0 : 1, []);
    const out: Unit[] = [];
    for (const t of l) {
      if (!this.sees(x, y, t.x, t.y)) continue;
      if (dmg) this.hit(src, t, typeof dmg === 'function' ? dmg(t) : dmg, { fromX: x, fromY: y, ...o });
      f?.(t);
      out.push(t);
    }
    this.smash(x, y, r, src);
    return out;
  }
  /** Rectangle from the unit forward. */
  line(
    src: Unit,
    x: number,
    y: number,
    a: number,
    len: number,
    width: number,
    dmg: Dmg | (() => Dmg) | null,
    o: HitOpts = {},
    f?: (t: Unit) => void,
  ): Unit[] {
    const ex = x + dirX(a) * len,
      ey = y + dirY(a) * len;
    const out: Unit[] = [];
    for (const t of this.near((x + ex) / 2, (y + ey) / 2, len / 2 + width, src.team === 1 ? 0 : 1, [])) {
      if (segDist(t.x, t.y, x, y, ex, ey) > width / 2 + t.r) continue;
      if (!this.sees(x, y, t.x, t.y)) continue;
      if (dmg) this.hit(src, t, typeof dmg === 'function' ? dmg() : dmg, o);
      f?.(t);
      out.push(t);
    }
    this.smash((x + ex) / 2, (y + ey) / 2, len / 2, src);
    return out;
  }
  /** Break urns and crates. */
  smash(x: number, y: number, r: number, src: Unit) {
    if (src.team === 1) return;
    for (const o of this.objs)
      if (o.hp && o.state === 0 && Math.hypot(o.x - x, o.y - y) < r + o.r) {
        o.state = 1;
        o.t = 0;
        o.hp = 0;
        if (o.blocks) {
          this.level.nav.setCircle(o.x, o.y, o.r, 0);
          this.level.nav.buildClearance();
        }
        this.hooks.onUse(this, o);
      }
  }

  shoot(u: Unit, p: Partial<Proj> & { a: number; speed: number; art: string; dmg: Dmg }): Proj {
    const sp = p.speed * (1 + (u.kind === 'player' ? u.st.projSpd : 0) / 100);
    const off = u.r + 0.1;
    const x = p.x ?? u.x + dirX(p.a) * off,
      y = p.y ?? u.y + dirY(p.a) * off;
    let pc = p.pierce ?? 0;
    if (u.st.pierce > 0 && !p.opts?.spell) {
      if (this.rng.chance(u.st.pierce / 100)) pc += 1;
      if (u.st.pierce > 100 && this.rng.chance((u.st.pierce - 100) / 100)) pc++;
    }
    const q: Proj = {
      id: nextId(),
      owner: u,
      px: x,
      py: y,
      z: 1,
      r: 0.22,
      life: 1.6,
      t: 0,
      homing: 0,
      hit: new Set(),
      size: 1,
      ...p,
      x,
      y,
      vx: dirX(p.a) * sp,
      vy: dirY(p.a) * sp,
      pierce: pc,
      opts: p.opts ?? {},
    } as Proj;
    this.projs.push(q);
    if (u.data.triple && !p.data?.tw && !p.opts?.proc && p.x === undefined)
      for (const k of [-0.13, 0.13])
        this.shoot(u, { ...p, a: p.a + k, data: { ...(p.data ?? {}), tw: 1 }, hit: new Set() });
    return q;
  }
  zone(z: Partial<Zone> & { owner: Unit; x: number; y: number; r: number; dur: number; art: string }): Zone {
    const q: Zone = { id: nextId(), t: 0, tick: 0.5, tt: 0, team: z.owner.team === 1 ? 1 : 0, ...z } as Zone;
    this.zones.push(q);
    return q;
  }
  dash(_u: Unit, a: number, d: number, speed: number, o: Partial<NonNullable<Action['move']>> = {}) {
    const t = d / speed;
    return { vx: dirX(a) * speed, vy: dirY(a) * speed, t0: 0, t1: t, ...o };
  }
  teleport(u: Unit, x: number, y: number) {
    const f = this.level.nav.nearestFree(x, y, Math.min(u.r, WALK_R), 3);
    if (!f) return false;
    u.x = u.px = f.x;
    u.y = u.py = f.y;
    this.emit('tele', { u: u.id });
    return true;
  }
  summon(
    owner: Unit,
    def: string,
    x: number,
    y: number,
    o: {
      life?: number;
      lvl?: number;
      hp?: number;
      dmg?: number;
      max?: number;
      ai?: string;
      model?: string;
      name?: string;
      key?: string;
      mods?: Mod[];
      data?: any;
      r?: number;
      speed?: number;
      scale?: number;
    } = {},
  ): Unit | null {
    const d = MONSTERS[def];
    const key = o.key ?? def;
    if (o.max) {
      const mine = this.units.filter(u => !u.dead && u.owner === owner && u.data.key === key);
      while (mine.length >= o.max) {
        const k = mine.shift()!;
        k.dead = true;
        k.noCorpse = true;
        k.deadT = 0;
        this.emit('unsummon', { u: k.id, x: k.x, y: k.y });
      }
    }
    const f = this.level.nav.nearestFree(x, y, d.r ?? 0.4, 4);
    if (!f) return null;
    const S = owner.st,
      bl = byLevel(owner);
    const hp =
        (o.hp ?? 50) *
        (o.hp === 9999 || o.key === 'hire' ? 1 : bl) *
        (1 + (owner.kind === 'player' ? S.minLife / 100 : 0)),
      dm =
        (o.dmg ?? 5) *
        (def === 'otheryou' || o.key === 'hire' ? 1 : bl) *
        (1 + (owner.kind === 'player' ? S.minDmg / 100 : 0));
    const u = this.makeUnit(
      owner.team === 1 ? 'monster' : 'minion',
      def,
      o.name ?? d.name,
      o.model ?? d.model,
      f.x,
      f.y,
      {
        team: owner.team,
        owner,
        lvl: o.lvl ?? owner.lvl,
        hp,
        maxHp: hp,
        r: o.r ?? d.r ?? 0.4,
        speed: o.speed ?? d.speed,
        wdmg: [dm * 0.85, dm * 1.15],
        life: o.life,
        a: owner.a,
        scale: o.scale ?? d.scale ?? 1,
        tags: [...d.tags],
        mass: d.mass ?? 1,
        aggro: true,
        noCorpse: true,
        light: d.light,
        res: { ...d.res },
        base: o.mods ?? [],
        spawnT: d.rise ? 0.7 : 0.3,
        armorBase: 8 * owner.lvl,
      },
    );
    u.data = { baseHp: hp, key, ai: o.ai ?? d.ai, dmg: dm, ...o.data };
    this.addUnit(u);
    this.active.push(u);
    this.emit('summon', { u: u.id, x: u.x, y: u.y, def });
    return u;
  }

  // ---------------------------------------------------------------- actions
  startAction(u: Unit, a: Action) {
    u.act = a;
    a.aim.a = u.a = a.aim.target ? facing(a.aim.target.x - u.x, a.aim.target.y - u.y) : a.aim.a;
    this.emit('act', { u: u.id, anim: a.anim, id: a.id, dur: a.dur });
  }
  mobAction(u: Unit, s: MobSkill, t: Unit) {
    const rate = this.haste(u);
    const a = facing(t.x - u.x, t.y - u.y);
    const act: Action = {
      id: s.id,
      anim: s.anim,
      t: 0,
      dur: s.time / rate,
      hit: (s.hit * s.time) / rate,
      fired: false,
      aim: { x: t.x, y: t.y, a, target: t },
      lvl: u.lvl,
      rate,
      mob: s,
      uninterruptible: s.hold || u.rank === 3,
    };
    u.cds[s.id] = this.time + s.cd * this.rng.range(0.85, 1.25);
    u.act = act;
    u.a = a;
    this.emit('act', { u: u.id, anim: s.anim, id: s.id, dur: act.dur });
    this.winding = u.id;
    s.start?.(this, u, act.aim, act);
    this.winding = undefined;
  }
  haste(u: Unit) {
    return quicken(u.st.ias);
  }
  castRate(u: Unit) {
    const i = u.st.fcr + (u.st.ias < 0 ? u.st.ias : 0);
    return quicken(i);
  }
  moveSpeed(u: Unit) {
    return u.speed * clamp(1 + u.st.ms / 100, 0.25, 2.2) * (u.data.walk ? 0.6 : 1);
  }

  private runAction(u: Unit, a: Action, dt: number) {
    a.t += dt;
    if (a.move) this.runMove(u, a, dt);
    const tr = a.aim.target;
    if (!a.fired && tr && !tr.dead && !a.lockTurn && !a.move && !(a.mob?.lock && (a.mob.start || a.t > a.hit * 0.55))) {
      a.aim.x = tr.x;
      a.aim.y = tr.y;
      a.aim.a = facing(tr.x - u.x, tr.y - u.y);
      u.a = turnTo(u.a, a.aim.a, dt * (u.kind === 'player' ? 30 : 9));
      if (u.kind !== 'player') a.aim.a = u.a;
    }
    if (a.skill?.hits) {
      const H = a.skill.hits;
      a.n ??= 0;
      while (a.n < H.length && a.t >= H[a.n] * a.dur) {
        a.n++;
        a.skill.fire?.(this, u, a.aim, a.lvl, a);
      }
      a.fired = a.n >= H.length;
    } else if (!a.fired && a.t >= a.hit) {
      a.fired = true;
      if (a.skill) a.skill.fire?.(this, u, a.aim, a.lvl, a);
      else a.mob?.fire(this, u, a.aim, a);
    }
    if (a.mob?.tick && a.fired && a.t < a.dur) {
      a.chT = (a.chT ?? a.mob.tick) - dt;
      if (a.chT <= 0) {
        a.chT += a.mob.tick;
        a.n = (a.n ?? 0) + 1;
        a.mob.fire(this, u, a.aim, a);
      }
    }
    if (a.t >= a.dur && !a.channel && u.act === a) {
      a.skill?.end?.(this, u, a);
      if (u.act === a) u.act = null;
    }
  }
  private runMove(u: Unit, a: Action, dt: number) {
    const m = a.move!;
    if (a.t < m.t0 || a.t > m.t1 + dt) return;
    const T = m.t1 - m.t0,
      k = clamp((a.t - m.t0) / T, 0, 1);
    if (m.z) u.z = Math.sin(k * Math.PI) * m.z;
    const ox = u.x,
      oy = u.y;
    if (m.ghost && m.z) {
      u.x += m.vx * dt;
      u.y += m.vy * dt;
    } else {
      this.level.nav.slide(u.x, u.y, m.vx * dt, m.vy * dt, Math.min(u.r, WALK_R), this.tmp);
      u.x = this.tmp.x;
      u.y = this.tmp.y;
    }
    if (m.hitR && m.onHit) {
      m.hitDone ??= new Set();
      for (const t of this.near(u.x, u.y, m.hitR, u.team === 1 ? 0 : 1, []))
        if (!m.hitDone.has(t.id)) {
          m.hitDone.add(t.id);
          m.onHit(this, u, t);
        }
    }
    if (k >= 1 || (!m.z && Math.hypot(u.x - ox, u.y - oy) < Math.hypot(m.vx, m.vy) * dt * 0.15)) {
      u.z = 0;
      a.move = undefined;
      if (!this.level.nav.fits(u.x, u.y, Math.min(u.r, WALK_R))) {
        const f = this.level.nav.nearestFree(u.x, u.y, Math.min(u.r, WALK_R), 6);
        if (f) {
          u.x = f.x;
          u.y = f.y;
        }
      }
      m.onEnd?.(this, u);
    }
  }

  // ---------------------------------------------------------------- frame
  step(dt = DT) {
    this.time += dt;
    if (this.dangers.length) this.dangers = this.dangers.filter(d => d.until > this.time);
    const p = this.player;
    this.active.length = 0;
    for (const u of this.units) {
      u.px = u.x;
      u.py = u.y;
      u.pz = u.z;
      if (u.kind === 'player' || u.owner || (Math.abs(u.x - p.x) < ACTIVE && Math.abs(u.y - p.y) < ACTIVE))
        this.active.push(u);
    }
    if (!p.dead) this.level.nav.buildFlow(p.x, p.y);
    if (this.dawn > 0) this.stepDawn(dt);
    for (let i = 0; i < this.active.length; i++) {
      this.theirs = this.active[i].team === 1;
      this.stepUnit(this.active[i], dt);
    }
    this.separate();
    this.stepProjs(dt);
    this.stepZones(dt);
    this.theirs = false;
    for (const g of this.items) g.t += dt;
    for (const o of this.objs) o.t += dt;
    // sweep
    if (this.units.length && ((this.time * 60) | 0) % 30 === 0) {
      const keep: Unit[] = [];
      for (const u of this.units) {
        if (
          u.dead &&
          u.kind !== 'player' &&
          (u.noCorpse ? u.deadT > 1.2 : u.deadT > 45 || (u.corpseUsed && u.deadT > 1.5))
        ) {
          this.byId.delete(u.id);
          this.emit('gone', { u: u.id });
        } else keep.push(u);
      }
      this.units = keep;
    }
  }
  private stepDawn(dt: number) {
    this.dawn = Math.max(0, this.dawn - dt);
    const p = this.player;
    p.data.dawnT = (p.data.dawnT ?? 0) - dt;
    if (p.data.dawnT <= 0) {
      p.data.dawnT = 0.5;
      const v = (6 + p.lvl * 3.2) * (1 + (p.st.radPct + p.st.allPct) / 100);
      for (const t of this.near(p.x, p.y, 13, 1, []))
        this.hit(p, t, { rad: v * (t.tags.includes('undead') ? 1.6 : 1) }, { dot: true, noCrit: true, quiet: true });
    }
    if (this.dawn <= 0) {
      this.emit('dawnEnd');
      p.dirty = true;
      this.dropBuff(p, 'dawn');
    }
  }

  stepUnit(u: Unit, dt: number) {
    if (u.dead) {
      u.deadT += dt;
      u.z = Math.max(0, u.z - dt * 6);
      return;
    }
    if (u.dirty) this.refresh(u);
    if (u.life !== undefined) {
      u.life -= dt;
      if (u.life <= 0) {
        u.data.onExpire?.(this, u);
        u.dead = true;
        u.noCorpse = true;
        this.emit('unsummon', { u: u.id, x: u.x, y: u.y });
        return;
      }
    }
    u.hitFlash = Math.max(0, u.hitFlash - dt * 7);
    u.invuln = Math.max(0, u.invuln - dt);
    if (u.spawnT > 0) {
      u.spawnT -= dt;
      if (u.spawnT <= 0) u.data.buried = false;
      else if (u.data.buried) return;
    }
    for (let i = u.buffs.length - 1; i >= 0; i--) {
      const b = u.buffs[i];
      if (!b) continue;
      b.t -= dt;
      if (b.tick) {
        b.tickT! -= dt;
        if (b.tickT! <= 0) {
          b.tickT! += b.tick;
          b.onTick?.(this, u, b);
          if (u.dead) return;
        }
      }
      if (b.t <= 0) {
        const j = u.buffs.indexOf(b);
        if (j >= 0) {
          u.buffs.splice(j, 1);
          u.dirty = true;
          b.onEnd?.(this, u, b);
        }
      }
    }
    const s = u.st;
    if (u.kind === 'player') {
      this.heal(u, mending(s, u.maxHp, this.time - (u.data.fought ?? -99)) * dt, true);
      u.mp = Math.min(u.maxMp, u.mp + (1.4 + u.maxMp * 0.023) * (1 + s.manaRegen / 100) * dt);
    } else if (s.lifeRegenPct) this.heal(u, ((u.maxHp * s.lifeRegenPct) / 100) * dt, true);
    if (u.omens?.length) tickOmen(this, u, dt);
    u.data.tick?.(this, u, dt);
    // knockback
    if (Math.abs(u.kx) + Math.abs(u.ky) > 0.05) {
      this.level.nav.slide(u.x, u.y, u.kx * dt * 3, u.ky * dt * 3, Math.min(u.r, WALK_R), this.tmp);
      u.x = this.tmp.x;
      u.y = this.tmp.y;
      const f = Math.exp(-dt * 7);
      u.kx *= f;
      u.ky *= f;
    } else u.kx = u.ky = 0;
    u.moving = false;
    if (u.stun > 0) {
      u.stun -= dt;
      return;
    }
    if (u.root > 0) u.root -= dt;
    if (u.stagger > 0) {
      u.stagger -= dt;
      if (u.kind !== 'player') return;
    }
    if (u.act) {
      this.runAction(u, u.act, dt);
      if (u.act) {
        if (u.kind === 'player') u.data.control?.(this, u, dt);
        return;
      }
    }
    if (u.fear > 0) {
      u.fear -= dt;
      const p = this.player;
      this.walk(u, facing(u.x - p.x, u.y - p.y), dt, 0.9);
      return;
    }
    if (u.kind === 'player') u.data.control?.(this, u, dt);
    else if (u.kind === 'monster') thinkMonster(this, u, dt);
    else if (u.kind === 'minion') thinkMinion(this, u, dt);
    else if (u.kind === 'npc') u.data.think?.(this, u, dt);
  }
  /** Walk along a heading; returns false when stuck. */
  walk(u: Unit, a: number, dt: number, k = 1): boolean {
    if (u.root > 0) {
      u.a = turnTo(u.a, a, dt * 8);
      return false;
    }
    const sp = this.moveSpeed(u) * k * dt;
    u.a = turnTo(u.a, a, dt * (u.kind === 'player' ? 18 : 8));
    if (u.data.fly) {
      u.x = clamp(u.x + dirX(a) * sp, 1, this.level.w - 1);
      u.y = clamp(u.y + dirY(a) * sp, 1, this.level.h - 1);
      u.moving = true;
      return true;
    }
    this.level.nav.slide(u.x, u.y, dirX(a) * sp, dirY(a) * sp, Math.min(u.r, WALK_R), this.tmp);
    const m = Math.hypot(this.tmp.x - u.x, this.tmp.y - u.y);
    u.x = this.tmp.x;
    u.y = this.tmp.y;
    u.moving = m > sp * 0.12;
    return m > sp * 0.25;
  }
  /** Steer toward a world point, using direct lines when clear and the flow field or A* otherwise. */
  approach(u: Unit, tx: number, ty: number, dt: number, k = 1) {
    const dx = tx - u.x,
      dy = ty - u.y;
    const nav = this.level.nav;
    const toP = Math.hypot(tx - this.player.x, ty - this.player.y) < 0.8;
    const now = this.time;
    const D = u.data;
    if (
      u.data.fly ||
      (D.clr =
        now > (D.clrT ?? 0)
          ? ((D.clrT = now + 0.18 + (u.id % 7) * 0.02), nav.clearLine(u.x, u.y, tx, ty, Math.min(u.r, WALK_R)))
          : D.clr)
    ) {
      let a = facing(dx, dy);
      if (D.weave) a += Math.sin(now * 5 + u.id) * D.weave;
      this.walk(u, a, dt, k);
      return;
    }
    if (toP && nav.flowDir(u.x, u.y, this.tmp, u.r, D)) {
      const a = facing(this.tmp.x, this.tmp.y);
      this.walk(u, a, dt, k);
      return;
    }
    if (!D.path || now > D.pathT) {
      D.path = nav.path(u.x, u.y, tx, ty, Math.min(u.r, WALK_R), 2500);
      D.pathT = now + 0.8 + (u.id % 5) * 0.1;
    }
    const pth = D.path as { x: number; y: number }[] | null;
    if (pth && pth.length) {
      const n = pth[0];
      if (Math.hypot(n.x - u.x, n.y - u.y) < 0.3) pth.shift();
      else this.walk(u, facing(n.x - u.x, n.y - u.y), dt, k);
    }
  }
  private separate() {
    const A = this.active;
    for (let i = 0; i < A.length; i++) {
      const a = A[i];
      if (a.dead || a.z > 0.3 || a.data.buried) continue;
      for (let j = i + 1; j < A.length; j++) {
        const b = A[j];
        if (b.dead || b.z > 0.3 || b.data.buried) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          r = (a.r + b.r) * 0.92;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r || a.data.fly !== b.data.fly) continue;
        const pl = a.kind === 'player' || b.kind === 'player';
        if (
          pl &&
          (a.kind === 'minion' ||
            b.kind === 'minion' ||
            (a.invuln > 0 && a.kind === 'player') ||
            (b.invuln > 0 && b.kind === 'player'))
        )
          continue;
        const d = Math.sqrt(d2) || 0.01,
          pu = (r - d) * 0.35;
        const ma = a.data.still ? 0 : b.mass / (a.mass + b.mass),
          mb = b.data.still ? 0 : a.mass / (a.mass + b.mass);
        const nx = dx / d,
          ny = dy / d;
        const nav = this.level.nav;
        const ax = a.x - nx * pu * ma,
          ay = a.y - ny * pu * ma,
          bx = b.x + nx * pu * mb,
          by = b.y + ny * pu * mb;
        if (ma && a.kind !== 'npc' && !(a.kind === 'player' && a.act) && nav.fits(ax, ay, Math.min(a.r, WALK_R))) {
          a.x = ax;
          a.y = ay;
        }
        if (mb && b.kind !== 'npc' && !(b.kind === 'player' && b.act) && nav.fits(bx, by, Math.min(b.r, WALK_R))) {
          b.x = bx;
          b.y = by;
        }
      }
    }
  }

  private stepProjs(dt: number) {
    let n = 0;
    for (const p of this.projs) {
      if (p.dead) continue;
      this.theirs = p.owner.team === 1;
      p.px = p.x;
      p.py = p.y;
      p.t += dt;
      if (p.homing > 0) {
        if (!p.target || p.target.dead)
          p.target = this.nearest(
            p.x,
            p.y,
            9,
            p.owner.team === 1 ? 0 : 1,
            u => !p.hit.has(u.id) && this.sees(p.x, p.y, u.x, u.y),
          );
        if (p.target) {
          const sp = Math.hypot(p.vx, p.vy),
            a = turnTo(facing(p.vx, p.vy), facing(p.target.x - p.x, p.target.y - p.y), p.homing * dt);
          p.vx = dirX(a) * sp;
          p.vy = dirY(a) * sp;
        }
      }
      if (p.acc) {
        const f = 1 + p.acc * dt;
        p.vx *= f;
        p.vy *= f;
      }
      p.onTick?.(this, p, dt);
      if (p.dead) continue;
      const sp = Math.hypot(p.vx, p.vy) * dt,
        st = Math.max(1, Math.ceil(sp / 0.3));
      let wall = false;
      for (let i = 0; i < st && !p.dead; i++) {
        const nx = p.x + (p.vx * dt) / st,
          ny = p.y + (p.vy * dt) / st;
        if (!p.ghost && !p.arc && this.level.solidAt(nx, ny)) {
          if (p.bounce && p.bounce > 0) {
            p.bounce--;
            if (this.level.solidAt(nx, p.y)) p.vx = -p.vx;
            if (this.level.solidAt(p.x, ny)) p.vy = -p.vy;
            continue;
          }
          wall = true;
          p.dead = true;
          break;
        }
        p.x = nx;
        p.y = ny;
        if (p.arc) continue;
        const team = p.owner.team === 1 ? 0 : 1;
        for (const u of this.active) {
          if (u.dead || u.team !== team || p.hit.has(u.id) || u.z > 1.4 || u.data.buried) continue;
          const d = Math.hypot(u.x - p.x, u.y - p.y);
          if (d > u.r + p.r) continue;
          p.hit.add(u.id);
          if (p.rehit) {
            const id = u.id;
            p.data ??= {};
            (p.data.re ??= []).push([id, p.t + p.rehit]);
          }
          const stop = p.onHit?.(this, p, u) as any;
          if (stop === 'handled') continue;
          if (stop !== true) {
            this.hit(p.owner, u, p.dmg, { fromX: p.x - p.vx, fromY: p.y - p.vy, ...p.opts });
          }
          if (stop === true || p.pierce-- <= 0) {
            p.dead = true;
            break;
          }
        }
        if (!p.dead && p.owner.team !== 1)
          for (const o of this.objs)
            if (o.hp && o.state === 0 && Math.hypot(o.x - p.x, o.y - p.y) < o.r + p.r) {
              this.smash(o.x, o.y, 0.2, p.owner);
              if (p.pierce-- <= 0) p.dead = true;
              break;
            }
      }
      if (p.rehit && p.data?.re)
        p.data.re = p.data.re.filter(([id, t]: [number, number]) => {
          if (p.t >= t) {
            p.hit.delete(id);
            return false;
          }
          return true;
        });
      if (!p.dead && p.t >= p.life) p.dead = true;
      if (p.dead) {
        p.onEnd?.(this, p, wall);
        this.emit('projEnd', { id: p.id, x: p.x, y: p.y, art: p.art, wall, hit: p.hit.size > 0 });
      } else this.projs[n++] = p;
    }
    this.projs.length = n;
  }
  private stepZones(dt: number) {
    const L = this.zones;
    this.zones = [];
    for (const z of L) {
      if (z.dead) continue;
      this.theirs = z.team === 1;
      if (z.delay && z.delay > 0) {
        z.delay -= dt;
        this.zones.push(z);
        if (z.delay <= 0) this.emit('zone', { id: z.id });
        continue;
      }
      z.t += dt;
      if (z.follow) {
        z.x = z.follow.x;
        z.y = z.follow.y;
        if (z.follow.dead) z.t = z.dur;
      }
      if (z.vx || z.vy) {
        const nx = z.x + (z.vx ?? 0) * dt,
          ny = z.y + (z.vy ?? 0) * dt;
        if (!this.level.solidAt(nx, ny)) {
          z.x = nx;
          z.y = ny;
        }
      }
      z.tt -= dt;
      if (z.tt <= 0) {
        z.tt += z.tick;
        if (z.onTick) z.onTick(this, z);
        else if (z.dmg) this.circle(z.owner, z.x, z.y, z.r, z.dmg, { spell: true, noReact: false, ...z.opts });
      }
      if (z.t < z.dur && !z.dead) this.zones.push(z);
      else {
        z.onEnd?.(this, z);
        this.emit('zoneEnd', { id: z.id });
      }
    }
  }
  /** Ground telegraph for enemy attacks. */
  warn(x: number, y: number, r: number, dur: number, o: Record<string, any> = {}) {
    this.emit('warn', { x, y, r, dur, ...o });
  }
}
