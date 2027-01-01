import type { Unit, Zone } from '../../src/sim/types';
import type { World } from '../../src/sim/world';
import type { Bot } from './bot';

/**
 * Looks on while a bot fights and writes down what hurt it and what it was doing. It wraps the methods of the live
 * world and never rolls a die or changes a number, so a watched run and an unwatched one end the same way
 * (tests/study.test.ts holds it to that).
 */
export interface Seen {
  /** Damage taken, in lives, by "who/what". Includes the quiet kinds that send no event: pools, burns, poison. */
  by: Record<string, number>;
  /** What the hero was hit by last, each time he died, and whether a boss was awake. */
  ends: { by: string; boss: boolean; last5: Record<string, number> }[];
  /** Seconds, out of `alive`. */
  alive: number;
  warned: number;
  warned2: number;
  pool: number;
  fleeing: number;
  acting: number;
  walking: number;
  held: number;
  /** Warned circles that caught him, and that did not though he had stood in them. */
  caught: number;
  left: number;
  /** Boss fights: seconds awake, seconds it could be hurt, within reach of him, and with a hit landed in the last second. */
  boss: number;
  open: number;
  near: number;
  hitting: number;
  killed: string[];
  /** Lives lost to the second and later shots of one volley. */
  again: Record<string, number>;
}
interface Volley {
  u: number;
  t: number;
  hits: number;
  by: string;
}
interface Mark {
  x: number;
  y: number;
  r: number;
  inner: number;
  t0: number;
  t: number;
  was: boolean;
}
/** Damage kinds that can be switched off, for asking what a fight would be without them. */
export type Kind = 'warned' | 'pool' | 'blow' | 'shot' | 'dot';

export class Watch {
  s: Seen = {
    by: {},
    ends: [],
    alive: 0,
    warned: 0,
    warned2: 0,
    pool: 0,
    fleeing: 0,
    acting: 0,
    walking: 0,
    held: 0,
    caught: 0,
    left: 0,
    boss: 0,
    open: 0,
    near: 0,
    hitting: 0,
    killed: [],
    again: {},
  };
  private volleys: Volley[] = [];
  marks: Mark[] = [];
  private w: World | null = null;
  private label = '';
  private kind: Kind | '' = '';
  private recent: { t: number; by: string; d: number }[] = [];
  private lastHit = -9;
  private dead = false;
  constructor(
    private bot: Bot,
    private mute: Kind[] = [],
  ) {}

  private hook(w: World) {
    this.w = w;
    this.marks = [];
    const me = this,
      hit = w.hit.bind(w),
      shoot = w.shoot.bind(w),
      zone = w.zone.bind(w),
      emit = w.emit.bind(w);
    const what = (u: Unit) => u.act?.id ?? (u.dead ? 'death' : u.omens?.length ? 'omen' : 'touch');
    w.shoot = (u, p) => {
      const q = shoot(u, p);
      // shots fired in the same instant by the same hand are one volley
      if (u.team === 1) {
        const v = me.volleys.at(-1);
        if (!v || v.u !== u.id || v.t !== w.time)
          me.volleys.push({ u: u.id, t: w.time, hits: 0, by: `${u.def}/${what(u)}` });
        if (me.volleys.length > 300) me.volleys.splice(0, 100);
        q.opts = { ...q.opts, label: what(u), volley: me.volleys.at(-1) } as any;
      }
      return q;
    };
    w.zone = z => {
      const q = zone(z);
      if (q.team === 1) {
        const name = what(q.owner),
          f = q.onTick;
        if (q.dmg) q.opts = { ...q.opts, label: 'pool:' + q.art } as any;
        if (f)
          q.onTick = (w, z) => {
            const a = me.label,
              k = me.kind;
            me.label = name;
            me.kind = 'warned';
            f(w, z);
            me.label = a;
            me.kind = k;
          };
      }
      return q;
    };
    w.emit = (t, o = {}) => {
      if (t === 'warn')
        me.marks.push({ x: o.x, y: o.y, r: o.r, inner: o.inner ?? 0, t0: w.time, t: w.time + o.dur, was: false });
      if (t === 'warnLine') {
        const n = Math.ceil(o.len / 1.2);
        for (let i = 0; i <= n; i++)
          me.marks.push({
            x: o.x + Math.sin(o.a) * (i / n) * o.len,
            y: o.y + Math.cos(o.a) * (i / n) * o.len,
            r: Math.max(0.6, (o.w ?? 1.6) / 2),
            inner: 0,
            t0: w.time,
            t: w.time + o.dur,
            was: false,
          });
      }
      emit(t, o);
    };
    w.hit = (src, dst, dmg, o = {}) => {
      if (dst !== me.bot.g.u) {
        const v = hit(src, dst, dmg, o);
        if (v > 0 && dst.boss) me.lastHit = w.time;
        return v;
      }
      const [by, kind] = me.name(src, o);
      if (me.mute.includes(kind)) return 0;
      const life = dst.maxHp,
        was = dst.hp,
        v = hit(src, dst, dmg, o),
        d = Math.max(0, Math.min(was, v)) / life;
      const V = (o as any).volley as Volley | undefined;
      if (d > 0 && V && ++V.hits > 1) {
        me.s.again[V.by] = (me.s.again[V.by] ?? 0) + d;
      }
      if (d > 0) {
        me.s.by[by] = (me.s.by[by] ?? 0) + d;
        me.recent.push({ t: w.time, by, d });
      }
      if (dst.dead && !me.dead) {
        me.dead = true;
        const last5: Record<string, number> = {};
        for (const q of me.recent) if (q.t > w.time - 5) last5[q.by] = (last5[q.by] ?? 0) + q.d;
        me.s.ends.push({ by, boss: !!me.boss(), last5 });
      }
      return v;
    };
  }
  /** Who did it, with what, and what sort of thing that is. */
  private name(src: Unit | null, o: any): [string, Kind] {
    const who = src?.def ?? 'none';
    if (this.label) return [`${who}/${this.label}`, this.kind || 'warned'];
    if (o.label) return [`${who}/${o.label}`, String(o.label).startsWith('pool:') ? 'pool' : 'shot'];
    if (o.dot) return [`${who}/lingers`, 'dot'];
    if (o.proc) return [`${who}/omen`, 'dot'];
    const id = src?.act?.id ?? 'touch',
      m = src?.act?.mob;
    if (m?.start) return [`${who}/${id}`, 'warned'];
    return [`${who}/${id}`, o.melee ? 'blow' : 'shot'];
  }
  private boss() {
    return this.bot.g.w.active.find(q => q.boss && !q.dead && !q.data.dormant);
  }
  /** Call once a step, after the simulation has moved and before the events are read. */
  step(dt = 1 / 60) {
    const g = this.bot.g,
      w = g.w,
      u = g.u,
      S = this.s;
    if (w !== this.w) this.hook(w);
    if (u.dead) return;
    this.dead = false;
    if (g.inTown) return;
    S.alive += dt;
    if (this.recent.length > 400) this.recent = this.recent.filter(q => q.t > w.time - 6);
    let n = 0;
    this.marks = this.marks.filter(m => {
      const d = Math.hypot(m.x - u.x, m.y - u.y),
        inside = d < m.r + u.r && d >= m.inner;
      if (m.t > w.time) {
        if (inside) {
          n++;
          if (w.time - m.t0 > 0.28) m.was = true;
        }
        return true;
      }
      if (inside) S.caught++;
      else if (m.was) S.left++;
      return false;
    });
    if (n) S.warned += dt;
    if (n > 1) S.warned2 += dt;
    if (w.zones.some(z => this.hurts(z) && Math.hypot(z.x - u.x, z.y - u.y) < z.r + u.r)) S.pool += dt;
    if (u.stun > 0 || u.stagger > 0 || u.root > 0) S.held += dt;
    else if (u.act && u.act.id !== 'dodge') S.acting += dt;
    else if (this.bot.fleeing) S.fleeing += dt;
    else if (u.moving) S.walking += dt;
    const b = this.boss();
    if (b) {
      S.boss += dt;
      const open = !b.data.buried && b.invuln <= 0 && !b.data.immune;
      if (open) {
        S.open += dt;
        if (Math.hypot(b.x - u.x, b.y - u.y) <= this.bot.range() + b.r && w.sees(u.x, u.y, b.x, b.y) && u.stun <= 0)
          S.near += dt;
      }
      if (w.time - this.lastHit < 1) S.hitting += dt;
    }
    for (const e of w.events)
      if (e.t === 'die') {
        const v = w.get(e.u);
        if (v?.boss && !S.killed.includes(v.def)) S.killed.push(v.def);
      }
  }
  private hurts(z: Zone) {
    return z.team === 1 && !!z.dmg && !(z.delay && z.delay > 0);
  }
}
