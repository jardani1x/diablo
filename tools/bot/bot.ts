import { Game, outfit } from '../../src/sim/game';
import { newChar, canLearn, wearable } from '../../src/sim/character';
import { CLASS_SKILLS, SKILLS } from '../../src/data/skills';
import type { ClassId } from '../../src/data/classes';
import { slotsFor } from '../../src/sim/loot';
import { Rng } from '../../src/core/rng';
import { facing, segDist } from '../../src/core/math';
import { bites, immune } from '../../src/sim/immune';
import { barbed } from '../../src/data/omens';
import { reach } from '../../src/data/skills/util';
import type { Unit } from '../../src/sim/types';

/** What each test build puts its points into, in order of preference. */
export interface Build {
  skills: string[];
  attr: ('str' | 'dex' | 'vit' | 'spi')[];
  keep: number;
  fam?: string[];
  rite?: string;
}
export const BUILDS: Record<string, Build> = {
  'amazon:bow': {
    skills: ['splitshot', 'coalshaft', 'gullwing', 'stitch', 'blackrain', 'keeneye', 'saltwalker', 'through'],
    attr: ['dex', 'vit'],
    keep: 5,
    fam: ['bow'],
  },
  'amazon:spear': {
    skills: ['gore', 'stormcast', 'vault', 'undertow', 'thunderhead', 'keeneye', 'saltwalker', 'through'],
    attr: ['str', 'vit'],
    keep: 0,
    fam: ['spear'],
  },
  'sorcerer:fire': {
    skills: ['cinderbolt', 'candlewall', 'furnacebreath', 'bankedcoals', 'fallennoon', 'coatofrime'],
    attr: ['spi', 'vit'],
    keep: 5,
    fam: ['wand', 'staff', 'orb'],
  },
  'sorcerer:cold': {
    skills: ['rimeshard', 'winterring', 'coatofrime', 'hoarlantern', 'longwinter'],
    attr: ['spi', 'vit'],
    keep: 5,
    fam: ['wand', 'staff', 'orb'],
  },
  'sorcerer:storm': {
    skills: ['static', 'forkedtongue', 'skip', 'stormglass', 'stormcrown', 'coatofrime'],
    attr: ['spi', 'vit'],
    keep: 4,
    fam: ['wand', 'staff', 'orb'],
  },
  'barbarian:axe': {
    skills: ['cleave', 'felldrop', 'threshing', 'worldsplitter', 'ironhide', 'weaponcraft', 'headhunter'],
    attr: ['str', 'vit'],
    keep: 0,
    fam: ['great'],
  },
  'barbarian:dual': {
    skills: ['redhanded', 'howl', 'gravesong', 'bloodtoll', 'callkin', 'weaponcraft', 'unbroken', 'tooangry'],
    attr: ['str', 'vit'],
    keep: 0,
    fam: ['axe', 'sword', 'mace'],
  },
  'paladin:blade': {
    skills: ['litany', 'charge', 'riteembers', 'ritevigil', 'bulwark', 'executionbell'],
    attr: ['str', 'vit'],
    keep: 0,
    fam: ['mace', 'sword'],
  },
  'paladin:sun': {
    skills: ['sunlance', 'hallowedground', 'candleward', 'turndead', 'daybreak', 'ritenoon'],
    attr: ['spi', 'vit'],
    keep: 4,
    fam: ['mace', 'sword', 'wand'],
  },
  'paladin:censer': {
    skills: ['censer', 'sunlance', 'hallowedground', 'candleward', 'bulwark', 'ritevigil', 'executionbell'],
    attr: ['spi', 'vit'],
    keep: 0,
    fam: ['mace', 'sword', 'wand'],
  },
  'druid:beast': {
    skills: ['rend', 'maul', 'moonrush', 'thickblood', 'oldhunger', 'pack'],
    attr: ['str', 'vit'],
    keep: 0,
    fam: ['staff', 'spear'],
  },
  'druid:root': {
    skills: ['corpsebriar', 'pack', 'strangleroot', 'hartking', 'elderbramble', 'landslip'],
    attr: ['spi', 'vit'],
    keep: 4,
    fam: ['staff'],
  },
  'druid:storm': {
    skills: ['landslip', 'gale', 'thunderwood', 'skinningwind', 'drowningseason', 'thickblood'],
    attr: ['spi', 'vit'],
    keep: 4,
    fam: ['staff'],
  },
  'assassin:knife': {
    skills: ['twinfangs', 'fanofknives', 'shadowstep', 'hemlock', 'lastrites', 'sidelong', 'cloakofash'],
    attr: ['dex', 'vit'],
    keep: 0,
    fam: ['dagger', 'claw'],
  },
  'assassin:trap': {
    skills: ['firepot', 'arclantern', 'reaperswheel', 'clockwork', 'funeralcharge', 'hush', 'sidelong'],
    attr: ['dex', 'vit'],
    keep: 5,
    fam: ['dagger', 'claw'],
  },
};
export const FIRST: Record<string, string> = {
  amazon: 'amazon:bow',
  sorcerer: 'sorcerer:fire',
  barbarian: 'barbarian:axe',
  paladin: 'paladin:blade',
  druid: 'druid:storm',
  assassin: 'assassin:knife',
};
export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export interface Report {
  ttk: number;
  ttkE: number;
  boss: number;
  hits: number;
  cls: string;
  zone: string;
  lvl: number;
  t: number;
  kills: number;
  deaths: number;
  dmgIn: number;
  hpMin: number;
  phials: number;
  items: number;
  uniques: number;
  gold: number;
  stuck: number;
}

/** Ways of playing, each to be switched on by itself (tools/bot/study.ts). */
export interface BotOpt {
  /** false: stands in whatever is about to land. */
  smart?: boolean;
  /** Also gets out of what lies on the floor and burns. */
  pools?: boolean;
  /** Looks at everything that is coming at once, and picks a spot that is clear of all of it. Finishes a swing it has time for. */
  plan?: boolean;
  /** Goes for what shoots before what bites, when it is near enough. */
  focus?: boolean;
  /** Stays by the grave for whoever gets up after the Sexton. */
  last?: boolean;
}
/** What a person does once told what the marks on the floor mean. The plain bot walks through whatever burns. */
export const CAREFUL: BotOpt = { plan: true, pools: true, last: true };

/** A plain but competent player: fights what it sees, drinks when hurt, picks things up, explores until done. */
export class Bot {
  g: Game;
  r: Rng;
  path: { x: number; y: number } | null = null;
  stuck = 0;
  lastX = 0;
  lastY = 0;
  stuckT = 0;
  phials = 0;
  hpMin = 1;
  dmgIn = 0;
  items = 0;
  uniq = 0;
  log: string[] = [];
  visited = new Set<string>();
  evs: Record<string, number> = {};
  order: string[];
  onEvent?: (e: any) => void;
  /** After every step, before the events are read. */
  onStep?: () => void;
  skillUse: Record<string, number> = {};
  tta: number[] = [];
  cls: ClassId;
  b: Build;
  full = false;
  tips: Record<string, number> = {};
  constructor(
    public build: string,
    seed: number,
    public opt: BotOpt = {},
  ) {
    if (!build.includes(':')) build = this.build = FIRST[build];
    this.cls = build.split(':')[0] as ClassId;
    this.b = BUILDS[build];
    const ch = outfit(newChar(this.cls, this.cls), new Rng(seed));
    this.g = new Game(ch, { stash: [], gold: 0 }, seed);
    this.r = new Rng(seed ^ 99);
    this.order = this.b.skills;
    this.g.start();
  }
  /** What the points go into, once everything has been learnt. */
  protected attacks() {
    return this.order.filter(id => SKILLS[id].dmg || SKILLS[id].wd);
  }
  spend() {
    const g = this.g,
      ch = g.ch;
    const b = this.b;
    while (ch.ap > 0) {
      const k = b.attr[ch.ap % 5 < 3 ? 0 : 1];
      g.addAttr(k);
    }
    // Learn each listed skill once, then lean on the strongest attack: about half of all points go there.
    let guard = 0;
    const atk = this.attacks();
    while (ch.sp > 0 && guard++ < 60) {
      const cand = this.order.filter(id => canLearn(ch, id));
      const fresh = cand.find(id => !ch.skills[id]);
      const known = atk.filter(id => ch.skills[id]);
      const main = known.sort(
        (p, q) => SKILLS[q].tier - SKILLS[p].tier || (ch.skills[q] ?? 0) - (ch.skills[p] ?? 0),
      )[0];
      const tot = Object.values(ch.skills).reduce((x, y) => x + y, 0);
      const id =
        fresh ??
        (main && canLearn(ch, main) && (ch.skills[main] ?? 0) < tot * 0.45
          ? main
          : cand.sort((p, q) => (ch.skills[p] ?? 0) - (ch.skills[q] ?? 0))[0]) ??
        CLASS_SKILLS[this.cls].filter(s => canLearn(ch, s.id))[0]?.id;
      if (!id || !g.learn(id)) break;
    }
    // Keep the six slots filled with the build's best buttons.
    const act = this.order.filter(id => ch.skills[id] && !SKILLS[id].passive && !SKILLS[id].aura);
    if (act.length) {
      const best = act.filter(id => atk.includes(id)).sort((p, q) => (ch.skills[q] ?? 0) - (ch.skills[p] ?? 0));
      ch.binds = [best[0] ?? 'strike', ...act.filter(i => i !== best[0]).slice(-5)];
      while (ch.binds.length < 6) ch.binds.push(null);
    }
  }
  /** Wear upgrades, set relics, sell the rest. Real players do this in town; the bot does it on the spot. */
  gear() {
    const g = this.g,
      ch = g.ch;
    for (const p of [...ch.inv]) {
      const it = p.it;
      if (it.relic) continue;
      for (const s of slotsFor(it)) {
        if (wearable(ch, it, s)) continue;
        if (s === 'weapon' && !(this.b.fam ?? []).includes(it.fam)) continue;
        if (s === 'off' && ch.gear.off?.fam === 'shield' && it.fam !== 'shield') continue;
        if (s === 'off' && ch.gear.weapon && ['great', 'staff', 'spear'].includes(ch.gear.weapon.fam)) continue;
        const c = g.preview(it, s);
        if (c && c.dps * 1.0 + c.tough * 0.8 > 2 && c.tough > -25 && c.dps > -15) {
          g.equip(it, s);
          break;
        }
      }
    }
    for (const p of [...ch.inv])
      if (p.it.relic) {
        const h = Object.values(ch.gear).find(q => q && q.gems.length < q.so);
        if (h) g.setRelic(h, p.it);
      }
    if (this.full || ch.inv.length > 9) {
      this.full = false;
      for (const p of [...ch.inv]) g.sell(p.it);
    }
  }
  dmgBy: Record<string, number> = {};
  warns: { x: number; y: number; r: number; t: number; t0: number; inner?: number }[] = [];
  safes: { x: number; y: number; r: number; t: number }[] = [];
  firstHit = new Map<number, number>();
  ttk: number[] = [];
  ttkE: number[] = [];
  bossT = 0;
  hitsIn = 0;
  drain() {
    const g = this.g;
    for (const e of g.w.events) {
      if (e.t === 'hit' && e.u !== g.u.id && !this.firstHit.has(e.u)) this.firstHit.set(e.u, g.w.time);
      if (e.t === 'hit' && e.u === g.u.id && !e.dot) this.hitsIn++;
      if (e.t === 'hit' && e.u === g.u.id) {
        const s = e.src ? (g.w.get(e.src)?.def ?? '?') : 'none';
        this.dmgBy[s] = (this.dmgBy[s] ?? 0) + e.d;
      }
      if (e.t === 'warn')
        this.warns.push({ x: e.x, y: e.y, r: e.r, t0: g.w.time, t: g.w.time + e.dur, inner: e.inner });
      if (e.t === 'safe') this.safes.push({ x: e.x, y: e.y, r: e.r, t: g.w.time + e.dur });
      if (e.t === 'warnLine') {
        const n = Math.ceil(e.len / 1.5);
        for (let i = 0; i <= n; i++)
          this.warns.push({
            x: e.x + Math.sin(e.a) * (i / n) * e.len,
            y: e.y + Math.cos(e.a) * (i / n) * e.len,
            r: Math.max(0.9, (e.w ?? 1.6) / 2 + 0.3),
            t0: g.w.time,
            t: g.w.time + e.dur,
          });
      }
      if (e.t === 'die') {
        const f = this.firstHit.get(e.u);
        const v = g.w.get(e.u);
        if (f !== undefined && v && v.team === 1) {
          const d = g.w.time - f;
          if (v.rank === 0) this.ttk.push(d);
          else if (v.rank < 3) this.ttkE.push(d);
          else this.bossT = d;
        }
        this.firstHit.delete(e.u);
      }
      this.evs[e.t] = (this.evs[e.t] ?? 0) + 1;
      if (e.t === 'hit' && e.u === g.u.id) this.dmgIn += e.d;
      if (e.t === 'drink') this.phials++;
      if (e.t === 'act' && e.u === g.u.id) this.skillUse[e.id] = (this.skillUse[e.id] ?? 0) + 1;
      this.onEvent?.(e);
    }
    g.w.events.length = 0;
    for (const e of g.events) {
      this.evs['g:' + e.t] = (this.evs['g:' + e.t] ?? 0) + 1;
      if (e.t === 'got') {
        this.items++;
        if (e.it.q >= 3) this.uniq++;
      }
      if (e.t === 'toast') {
        this.tips[e.s] = (this.tips[e.s] ?? 0) + 1;
        if (/carry any more/.test(e.s)) this.full = true;
      }
      this.onEvent?.(e);
    }
    g.events.length = 0;
  }
  /** Getting out of the way of something at the moment. */
  fleeing = false;
  /** How far the main attack reaches, measured to the edge of what it hits. */
  range() {
    const u = this.g.u,
      s = SKILLS[this.g.ch.binds[0] ?? 'strike'];
    if (s && s.id !== 'strike' && (s.range ?? 0) >= 3) return s.range!;
    if (s?.id === 'strike' || !s)
      return u.weaponKind === 'bow' ? 11 : u.weaponKind === 'staff' || u.weaponKind === 'wand' ? 9 : reach(u) + 0.25;
    return reach(u) + 0.25;
  }
  /** What is dangerous here: circles about to be struck, once there was time to see them, floor that burns, and rays on their way round. */
  private threats() {
    const w = this.g.w,
      u = this.g.u,
      l: { x: number; y: number; r: number; t: number; inner: number }[] = [];
    if (this.opt.plan) {
      for (const q of this.warns)
        if (w.time - q.t0 >= 0.28) l.push({ x: q.x, y: q.y, r: q.r, t: q.t - w.time, inner: q.inner ?? 0 });
      const b = w.active.find(q => q.act?.id === 'rays' && !q.dead);
      if (b) {
        const d = Math.hypot(u.x - b.x, u.y - b.y),
          from = b.data.rayA + (b.act!.n ?? 0) * 0.055;
        for (const k of [0, Math.PI])
          for (let j = 0; j < 6; j++)
            for (const D of [d - 1, d, d + 1])
              if (D > 1.2)
                l.push({
                  x: b.x + Math.sin(from + k + j * 0.09) * D,
                  y: b.y + Math.cos(from + k + j * 0.09) * D,
                  r: 0.55,
                  t: 0.05 + j * 0.2,
                  inner: 0,
                });
      }
    }
    if (this.opt.pools)
      for (const z of w.zones)
        if (z.team === 1 && z.dmg && z.dur - z.t > 0.3) l.push({ x: z.x, y: z.y, r: z.r, t: 0, inner: 0 });
    return l;
  }
  /** When everywhere is about to burn but three places, be in one of them. */
  private shelter(): boolean {
    const g = this.g,
      u = g.u,
      I = g.ctl.i;
    this.safes = this.safes.filter(q => q.t > g.w.time);
    if (!this.opt.plan || !this.safes.length) return false;
    const q = this.safes.reduce((a, b) =>
        Math.hypot(a.x - u.x, a.y - u.y) < Math.hypot(b.x - u.x, b.y - u.y) ? a : b,
      ),
      d = Math.hypot(q.x - u.x, q.y - u.y);
    if (d < q.r * 0.6) return false;
    I.mx = (q.x - u.x) / d;
    I.my = (q.y - u.y) / d;
    I.goto = null;
    I.thing = null;
    if ((u.cds.dodge ?? 0) <= g.w.time && d / g.w.moveSpeed(u) > q.t - g.w.time - 0.2) I.press.push('dodge');
    return true;
  }
  /** Walks to the nearest clear spot, preferring one the fight can go on from. True if that is what it is doing now. */
  private clear(foe: Unit | null): boolean {
    const g = this.g,
      w = g.w,
      u = g.u,
      I = g.ctl.i,
      L = this.threats(),
      pad = u.r + 0.12;
    const hit = (q: (typeof L)[0], x: number, y: number) => {
        const d = Math.hypot(x - q.x, y - q.y);
        return d < q.r + pad && d > q.inner - pad;
      },
      on = L.filter(q => hit(q, u.x, u.y));
    if (!on.length) return false;
    const sp = w.moveSpeed(u),
      nav = w.level.nav,
      want = this.b.keep || 1.3;
    let best = { x: u.x, y: u.y, d: 0, s: 1e9 };
    for (let i = 0; i < 24; i++)
      for (const d of [0.7, 1.3, 2, 2.8, 3.7, 4.8]) {
        const a = (i * Math.PI) / 12,
          x = u.x + Math.sin(a) * d,
          y = u.y + Math.cos(a) * d;
        if (!nav.clearLine(u.x, u.y, x, y, Math.min(u.r, 0.4))) break;
        let s = d;
        // nor through one of them to get out of another
        for (const q of L)
          if (hit(q, x, y)) s += 6;
          else if (q.t < d / sp && !on.includes(q) && !q.inner && segDist(q.x, q.y, u.x, u.y, x, y) < q.r + pad) s += 4;
        if (foe) s += Math.abs(Math.hypot(x - foe.x, y - foe.y) - want) * 0.25;
        if (s < best.s) best = { x, y, d, s };
      }
    if (best.s >= 1e9) return false;
    const soon = Math.min(...on.map(q => q.t)),
      need = best.d / sp;
    // there is time to finish what was begun
    if (u.act && !u.act.fired && soon > need + 0.35) return true;
    I.mx = (best.x - u.x) / best.d;
    I.my = (best.y - u.y) / best.d;
    I.goto = null;
    I.thing = null;
    if ((u.cds.dodge ?? 0) <= w.time && soon < need + 0.05 && soon > 0) I.press.push('dodge');
    return true;
  }
  /** Does not walk into it on the way to somebody either: goes round, or waits a moment. */
  private round(to: { x: number; y: number }, near: number): boolean {
    const g = this.g,
      u = g.u,
      I = g.ctl.i;
    if (u.act || Math.hypot(to.x - u.x, to.y - u.y) < near) return false;
    const L = this.threats(),
      a = facing(to.x - u.x, to.y - u.y),
      pad = u.r + 0.12;
    const bad = (k: number) => {
      const x = u.x + Math.sin(a + k) * 0.8,
        y = u.y + Math.cos(a + k) * 0.8;
      return !g.w.level.nav.fits(x, y, 0.36) || L.some(q => Math.hypot(x - q.x, y - q.y) < q.r + pad);
    };
    if (!L.length || !bad(0)) return false;
    for (const k of [0.6, -0.6, 1.2, -1.2, 1.7, -1.7])
      if (!bad(k)) {
        I.mx = Math.sin(a + k);
        I.my = Math.cos(a + k);
        return true;
      }
    return true;
  }
  /** Is it time for a red phial? */
  protected thirsty() {
    const u = this.g.u;
    return u.hp < u.maxHp * 0.5 && this.g.ch.red > 0;
  }
  /** Which of the skills that could be used now. */
  protected choose(opts: string[]) {
    return this.r.chance(0.75) ? opts.sort((p, q) => SKILLS[q].tier - SKILLS[p].tier)[0] : this.r.pick(opts);
  }
  /** One decision; then the sim advances. */
  think(goal: () => { x: number; y: number } | null) {
    const g = this.g,
      w = g.w,
      u = g.u,
      I = g.ctl.i,
      ch = g.ch;
    I.assist = false;
    I.mx = I.my = 0;
    I.hold = null;
    I.unit = null;
    I.stand = false;
    if (u.dead) return;
    this.hpMin = Math.min(this.hpMin, u.hp / u.maxHp);
    if (this.thirsty()) I.press.push('red');
    if (u.mp < u.maxMp * 0.2 && ch.blue > 0) I.press.push('blue');
    if (ch.ember >= 100 && w.near(u.x, u.y, 8, 1).length > 4) I.press.push('dawn');
    // Step out of what is about to land, after a human reaction time.
    this.fleeing = false;
    this.warns = this.warns.filter(q => q.t > w.time);
    if (this.opt.smart !== false && !this.opt.plan)
      for (const q of this.warns) {
        if (w.time - q.t0 < 0.28) continue;
        const d = Math.hypot(u.x - q.x, u.y - q.y);
        if (d < q.r + 0.45) {
          let ax = u.x - q.x,
            ay = u.y - q.y;
          const L = Math.hypot(ax, ay) || 1;
          ax /= L;
          ay /= L;
          if (!w.level.nav.fits(u.x + ax, u.y + ay, 0.4)) [ax, ay] = [-ay, ax];
          I.mx = ax;
          I.my = ay;
          I.goto = null;
          I.thing = null;
          this.fleeing = true;
          if ((u.cds.dodge ?? 0) <= w.time && q.t - w.time < (q.r + 0.45 - d) / 5 + 0.1) I.press.push('dodge');
          return;
        }
      }
    let foe: Unit | null = null,
      bd = 13;
    for (const t of w.active) {
      if (t.dead || t.team !== 1 || t.data.buried || t.data.immune || (t.data.dormant && t.boss)) continue;
      const d =
        Math.hypot(t.x - u.x, t.y - u.y) -
        (this.opt.focus && !t.boss && (t.data.ai === 'caster' || t.data.ai === 'ranged') ? 4 : 0);
      if (d < bd && (t.aggro || d < 11) && w.sees(u.x, u.y, t.x, t.y)) {
        bd = d;
        foe = t;
      }
    }
    if (foe) bd = Math.hypot(foe.x - u.x, foe.y - u.y);
    if (this.opt.plan || this.opt.pools) {
      if (this.shelter()) {
        this.fleeing = true;
        return;
      }
      if (this.clear(foe)) {
        this.fleeing = true;
        return;
      }
      if (foe && this.round(foe, this.range() + foe.r)) return;
    }
    if (foe) {
      const keep = this.b.keep,
        imm = immune(foe);
      I.unit = foe.id;
      I.ax = foe.x;
      I.ay = foe.y;
      const n = w.near(u.x, u.y, 2.2, 1).length;
      if (
        this.opt.smart !== false &&
        (n >= 4 || (n >= 2 && keep > 0) || (u.hp < u.maxHp * 0.35 && n > 0)) &&
        (u.cds.dodge ?? 0) <= w.time &&
        this.r.chance(0.06)
      ) {
        let ax = 0,
          ay = 0;
        for (const t of w.near(u.x, u.y, 4, 1)) {
          ax += u.x - t.x;
          ay += u.y - t.y;
        }
        const L = Math.hypot(ax, ay) || 1;
        I.mx = ax / L;
        I.my = ay / L;
        I.press.push('dodge');
        return;
      }
      const ids = ch.binds.filter((b): b is string => !!b && b !== 'strike' && !SKILLS[b].aura && !SKILLS[b].passive);
      let id = 'strike';
      const opts = ids.filter(i => {
        const s = SKILLS[i];
        if (u.act?.channel && u.act.id === i && bd > (s.range ?? 0) + foe!.r) return false;
        // what swings round the hero is no use against somebody who does not come
        if ((this.opt.plan || foe!.data.post) && s.self && s.dmg && bd > (s.range ?? 0) + 1.5) return false;
        return (
          (u.cds[i] ?? 0) <= w.time &&
          u.mp >= (s.mana?.(ch.skills[i] ?? 1) ?? 0) &&
          !(s.minion && w.units.filter(q => q.owner === u && !q.dead).length > 3) &&
          !(s.self && w.hasBuff(u, i)) &&
          !(s.weapon === 'melee' && u.weaponKind === 'bow') &&
          !(s.weapon === 'bow' && u.weaponKind !== 'bow') &&
          (!imm.length || bites(i, imm))
        );
      });
      if (opts.length) {
        let cur = u.act?.id;
        if (u.act?.channel && bd > (u.act.skill?.range ?? 0) + foe.r) cur = undefined;
        id = cur && opts.includes(cur) ? cur : this.choose(opts);
      }
      if (keep > 0 && bd < keep * 0.5 && !u.act && this.r.chance(0.5)) {
        const a = facing(u.x - foe.x, u.y - foe.y);
        I.mx = Math.sin(a);
        I.my = Math.cos(a);
        I.hold = null;
        if (w.level.nav.fits(u.x + I.mx, u.y + I.my, 0.4)) return;
        I.mx = I.my = 0;
      }
      // thorns out, and this one fights by hand: step back until they lie flat
      if (this.opt.plan && keep <= 0 && u.hp < u.maxHp * 0.8 && barbed(foe, w.time)) {
        if (bd < 2.6) {
          const a = facing(u.x - foe.x, u.y - foe.y);
          I.mx = Math.sin(a);
          I.my = Math.cos(a);
        }
        I.hold = null;
        return;
      }
      I.hold = id;
      return;
    }
    // loot, then objects, then the goal
    let g0 = w.items.find(
      q => q.item && Math.hypot(q.x - u.x, q.y - u.y) < 8 && !(q as any).skip && w.sees(u.x, u.y, q.x, q.y),
    );
    const wait = (q: { x: number; y: number }) => {
      if (!(this.opt.plan || this.opt.pools) || !this.round(q, 0.3)) return false;
      I.thing = null;
      I.goto = null;
      return true;
    };
    if (g0 && wait(g0)) return;
    if (g0) {
      if (!I.thing || I.thing.id !== g0.id) {
        if ((g0 as any).tried > 400) (g0 as any).skip = 1;
        I.thing = { k: 'item', id: g0.id };
      }
      (g0 as any).tried = ((g0 as any).tried ?? 0) + 1;
      if ((g0 as any).tried > 500) {
        (g0 as any).skip = 1;
        I.thing = null;
      }
      return;
    }
    const o0 = w.objs.find(
      q =>
        (q.kind === 'chest' ||
          q.kind === 'grave' ||
          q.kind === 'shrine' ||
          q.kind === 'cocoon' ||
          q.kind === 'cage' ||
          q.kind === 'tenebrae' ||
          (q.kind === 'waypoint' && !ch.wps.includes(g.zone.id)) ||
          q.kind === 'mygrave' ||
          q.kind === 'tome' ||
          q.kind === 'bigbell') &&
        q.state === 0 &&
        g.usable(q) &&
        Math.hypot(q.x - u.x, q.y - u.y) < 9 &&
        !(q as any).skip,
    );
    if (o0 && wait(o0)) return;
    if (o0) {
      if (!I.thing || I.thing.id !== o0.id) I.thing = { k: 'obj', id: o0.id };
      (o0 as any).tried = ((o0 as any).tried ?? 0) + 1;
      if ((o0 as any).tried > 700) {
        (o0 as any).skip = 1;
        I.thing = null;
      }
      return;
    }
    const t = goal();
    if (t && wait(t)) return;
    if (t) {
      I.goto = { x: t.x, y: t.y };
    }
  }
  /** What a player does between trips: hand in quests, refill, hire, spend. */
  town() {
    const g = this.g;
    if (g.zone.id !== 'lanthorn') g.enter('lanthorn', 'portal');
    for (const q of g.tracked()) g.turnIn(q.id);
    for (const n of ['ysolde', 'agnes', 'maud', 'pell'] as const) for (const q of g.questsFor(n).offer) g.accept(q.id);
    g.refill();
    this.spend();
    this.gear();
    if (g.ch.hire?.dead && g.ch.gold > g.hireCost() * 2) g.hire(g.ch.hire.kind);
    this.drain();
  }
  sun = false;
  /** Waits for somebody and sees it through, however often it takes. */
  fight(def: string, maxT: number): boolean {
    const g = this.g,
      id = g.zone.id,
      t0 = g.ch.time,
      d0 = g.ch.deaths;
    const them = () => g.w.units.find(q => q.boss && !q.dead);
    let up = false;
    for (let i = 0; g.ch.time - t0 < maxT && g.ch.deaths - d0 < 7; i++) {
      const b = them();
      if (b?.def === def) up = true;
      else if (up && !b) return true;
      if (g.u.dead) {
        for (let k = 0; k < 90; k++) {
          g.step();
          this.onStep?.();
        }
        g.respawn();
        this.drain();
        g.enter(id, 'entry');
        g.refill();
        g.ch.red = Math.max(g.ch.red, 5);
        g.ch.blue = Math.max(g.ch.blue, 5);
        continue;
      }
      if (g.zone.id !== id) g.enter(id, 'entry');
      if (i % 6 === 0) this.think(() => b ?? g.w.level.arena);
      g.step();
      this.onStep?.();
      this.drain();
    }
    return false;
  }
  /** Clear a zone (or a share of it), then stop. */
  runZone(id: string, o: { maxT?: number; share?: number; exit?: boolean } = {}): Report {
    const g = this.g;
    const ch = g.ch;
    if (g.zone.id !== id) g.enter(id, 'entry');
    const t0 = ch.time,
      k0 = ch.kills,
      d0 = ch.deaths;
    this.phials = 0;
    this.hpMin = 1;
    this.dmgIn = 0;
    this.items = 0;
    this.uniq = 0;
    this.ttk = [];
    this.ttkE = [];
    this.bossT = 0;
    this.hitsIn = 0;
    let stuckN = 0;
    const maxT = o.maxT ?? 900;
    this.spend();
    let gearT = 0;
    let goalT: { x: number; y: number } | null = null;
    const bad = new Set<number>();
    const total = g.w.units.filter(u => u.team === 1).length;
    const goal = () => {
      const w = g.w,
        u = g.u;
      if (goalT && Math.hypot(goalT.x - u.x, goalT.y - u.y) > 1.5) return goalT;
      let b: Unit | null = null,
        bd = 1e9;
      for (const m of w.units) {
        if (m.dead || m.team !== 1 || bad.has(m.id) || m.boss) continue;
        const d = Math.hypot(m.x - u.x, m.y - u.y);
        if (d < bd) {
          bd = d;
          b = m;
        }
      }
      if (!b) {
        b = w.units.find(m => m.boss && !m.dead) ?? null;
      }
      goalT = b ? { x: b.x, y: b.y } : null;
      if (b) (goalT as any).id = b.id;
      return goalT;
    };
    let steps = 0;
    while (ch.time - t0 < maxT) {
      if (steps % 6 === 0) this.think(goal);
      g.step();
      this.onStep?.();
      this.drain();
      steps++;
      const u = g.u;
      if (g.zone.id !== id) {
        g.enter(id, 'entry');
        goalT = null;
        continue;
      }
      if (u.dead) {
        for (let i = 0; i < 90; i++) {
          g.step();
          this.onStep?.();
        }
        g.respawn();
        this.drain();
        g.enter(id, 'entry');
        goalT = null;
        if (ch.deaths - d0 > 6) break;
        this.g.refill();
        ch.red = Math.max(ch.red, 5);
        ch.blue = Math.max(ch.blue, 5);
        continue;
      }
      gearT += 1;
      if (gearT > 600 || this.full) {
        gearT = 0;
        this.spend();
        this.gear();
        goalT = null;
      }
      if (steps % 60 === 0) {
        if (
          Math.hypot(u.x - this.lastX, u.y - this.lastY) < 0.4 &&
          !u.act &&
          !g.w.near(u.x, u.y, 12, 1).some(t => t.aggro)
        ) {
          this.stuckT++;
          if (this.stuckT > 4) {
            stuckN++;
            if (goalT && (goalT as any).id) bad.add((goalT as any).id);
            goalT = null;
            g.ctl.reset();
            this.stuckT = 0;
          }
        } else this.stuckT = 0;
        this.lastX = u.x;
        this.lastY = u.y;
        const left = g.w.units.filter(m => m.team === 1 && !m.dead && !bad.has(m.id)).length;
        if (left === 0 || left < total * (1 - (o.share ?? 1))) break;
      }
    }
    // the last of them gets up a little while after the one before is down
    if (id === 'barrow2' && this.opt.last && !g.w.units.some(q => q.boss && !q.dead && q.def === 'sexton'))
      this.sun = this.fight('buriedsun', Math.min(300, maxT));
    return {
      cls: this.cls,
      zone: id,
      lvl: ch.lvl,
      t: Math.round(ch.time - t0),
      kills: ch.kills - k0,
      deaths: ch.deaths - d0,
      dmgIn: Math.round(this.dmgIn),
      hpMin: +this.hpMin.toFixed(2),
      phials: this.phials,
      items: this.items,
      uniques: this.uniq,
      gold: ch.gold,
      stuck: stuckN,
      ttk: +mean(this.ttk).toFixed(2),
      ttkE: +mean(this.ttkE).toFixed(2),
      boss: Math.round(this.bossT),
      hits: this.hitsIn,
    };
  }
}
