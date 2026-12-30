import type { Unit, HitOpts, Dmg } from './types';
import type { World } from './world';
import type { Char } from './character';
import { skillRank } from './character';
import { CLASSES } from '../data/classes';
import { addQuarry } from '../data/skills/amazon';
import { conjoin } from '../data/skills/sorcerer';
import { ritePulse } from '../data/skills/paladin';
import { thread } from '../data/skills/assassin';
import { grow, scale } from '../data/skills/util';
import { SKILLS } from '../data/skills';
import { TAU } from '../core/math';

/** The one rule each class has, the item powers, and the Dawn. Everything here plugs into hooks the World calls. */
const has = (u: Unit, p: string): boolean => u.data.powers?.has(p) ?? false;
const avg = (u: Unit) => (u.wdmg[0] + u.wdmg[1]) / 2;
export const RITES = ['riteembers', 'ritevigil', 'riteprocession', 'ritepenance', 'ritenoon'];

export function setForm(w: World, u: Unit, f: 'human' | 'wolf' | 'bear') {
  if ((u.form ?? 'human') === f) return;
  u.form = f;
  u.dirty = true;
  w.buff(u, {
    id: 'freshskin',
    name: 'Fresh Skin',
    icon: 'freshskin',
    dur: has(u, 'freshskin') ? 9999 : 5,
    mods: [
      ['allPct', 20],
      ['ms', 8],
    ],
  });
  w.fx('shift', u.x, u.y, { f, u: u.id });
  w.emit('form', { u: u.id, f });
}

export function setRite(w: World, u: Unit, id: string | null) {
  const D = u.data;
  if (D.rite === id) id = null;
  if (D.rite) D.glow = { id: D.rite, t: has(u, 'doublerite') ? 1e9 : 6 };
  if (D.glow?.id === id) D.glow = null;
  D.rite = id;
  u.dirty = true;
  w.emit('rite', { u: u.id, id });
}

export function installRules(u: Unit, ch: Char) {
  const D = u.data;
  const cls = ch.cls;
  D.setForm = setForm;
  D.char = ch;
  D.tick = (w: World, u: Unit, dt: number) => tick(w, u, ch, dt);
  if (cls === 'sorcerer')
    D.conjoin = (w: World, s: Unit, t: Unit, d: Dmg, o: HitOpts) =>
      conjoin(w, s, t, has(s, 'conjunct') ? scale(d, 2) : d, o);

  D.onHit = (w: World, s: Unit, t: Unit, tot: number, crit: boolean, o: HitOpts) => {
    D.combatT = 4;
    if (cls === 'amazon') addQuarry(w, s, t, has(s, 'doublemark') ? 2 : 1);
    if (cls === 'barbarian') {
      D.fury = Math.min(100, (D.fury ?? 0) + (o.melee ? 5 : 3) + (crit ? 3 : 0));
      s.dirty = true;
    }
    if (cls === 'assassin') {
      const l = skillRank(ch, s.st, 'hemlock');
      if (l > 0 && !o.dot) w.poison(s, t, tot * (0.2 + 0.02 * l), 3);
    }
    if (has(s, 'knell')) {
      D.knell = (D.knell ?? 0) + 1;
      if (D.knell >= 8) {
        D.knell = 0;
        w.fx('toll', t.x, t.y, { r: 3.2 });
        w.circle(s, t.x, t.y, 3.2, { phys: avg(s) * 1.6, rad: avg(s) * 0.8 }, { proc: true, stun: 0.6, heavy: true });
      }
    }
  };
  D.onStruck = (w: World, me: Unit, src: Unit, tot: number, o: HitOpts) => {
    D.combatT = 4;
    if (cls === 'barbarian') {
      D.fury = Math.min(100, (D.fury ?? 0) + 5 + (tot / me.maxHp) * 60);
      me.dirty = true;
    }
    if (w.hasBuff(me, 'rimecoat') && o.melee)
      w.hit(
        me,
        src,
        { cold: grow(3.6, w.hasBuff(me, 'rimecoat')!.data.l) * (1 + me.st.coldPct / 100) },
        { proc: true, chill: 2.5, spell: true },
      );
    if (has(me, 'mirror') && w.rng.chance(1 / 6)) {
      w.fx('nova', me.x, me.y, { r: 3.6, e: 'cold' });
      w.circle(me, me.x, me.y, 3.6, { cold: avg(me) * 0.9 + me.lvl * 2 }, { proc: true, spell: true, chill: 2.5 });
    }
  };
  D.onBlock = (w: World, me: Unit, src: Unit | null) => {
    const l = skillRank(ch, me.st, 'bulwark');
    if (l > 0 && src) {
      w.fx('nova', me.x, me.y, { r: 2.6, e: 'rad' });
      w.circle(
        me,
        me.x,
        me.y,
        2.6,
        { rad: grow(5, l) * (1 + (me.st.radPct + me.st.spellPct) / 100) },
        { proc: true, spell: true },
      );
    }
    if (cls === 'barbarian') D.fury = Math.min(100, (D.fury ?? 0) + 4);
  };
  D.onKill = (w: World, me: Unit, v: Unit) => {
    if (cls === 'amazon') {
      const q = v.data.marked ?? 0;
      if (q >= 5) {
        me.mp = Math.min(me.maxMp, me.mp + me.maxMp * 0.04 + 1);
        w.buff(me, {
          id: 'fedhunter',
          name: 'The Hunt',
          icon: 'keeneye',
          dur: 3,
          mods: [
            ['ms', 10],
            ['ias', 8],
          ],
        });
      }
    }
    if (cls === 'sorcerer') {
      const l = skillRank(ch, me.st, 'bankedcoals');
      if (l > 0 && v.data.burned && w.rng.chance((20 + 2.5 * l) / 100)) boom(w, me, v, 0.1 + 0.004 * l);
    }
    if (has(me, 'kindle') && v.data.burned) boom(w, me, v, 0.12);
    if (has(me, 'servant') && v.def !== 'crow' && v.def !== 'lampmoth' && w.rng.chance(1 / 8)) {
      const m = w.summon(me, 'marrowman', v.x, v.y, {
        hp: 20 + me.maxHp * 0.35,
        dmg: avg(me) * 0.6,
        life: 14,
        max: 4,
        key: 'servant',
        name: 'Servant',
      });
      if (m) {
        m.kind = 'minion';
        m.ghost = true;
        m.data.ghostK = 0.35;
        v.corpseUsed = true;
        w.fx('rise', v.x, v.y);
      }
    }
  };
  D.cheatDeath = (w: World, me: Unit): boolean => {
    if (cls === 'barbarian' && w.dawn > 0) {
      me.hp = 1;
      return true;
    }
    const l = skillRank(ch, me.st, 'tooangry');
    if (cls === 'barbarian' && l > 0 && (D.fury ?? 0) >= 20 && (me.cds.tooangry ?? 0) <= w.time) {
      me.cds.tooangry = w.time + Math.max(40, 90 - 2.2 * l);
      D.fury = 0;
      me.hp = me.maxHp * (0.2 + 0.015 * l);
      me.invuln = 1.2;
      w.fx('rage', me.x, me.y);
      w.fx('shout', me.x, me.y, { r: 4, c: 'red' });
      w.text(me.x, me.y, 'Too angry to die', '#e0533a');
      for (const t of w.near(me.x, me.y, 4, 1)) if (t.rank < 2) t.fear = 1.5;
      return true;
    }
    if (has(me, 'lastbreath') && (me.cds.lastbreath ?? 0) <= w.time) {
      me.cds.lastbreath = w.time + 120;
      me.hp = me.maxHp * 0.35;
      me.invuln = 1.5;
      w.fx('ward', me.x, me.y, { u: me.id });
      w.text(me.x, me.y, 'Still ticking', '#e8c050');
      return true;
    }
    return false;
  };
}
function boom(w: World, me: Unit, v: Unit, k: number) {
  const r = 2.3;
  w.fx('blast', v.x, v.y, { r, e: 'fire' });
  v.corpseUsed = true;
  w.circle(me, v.x, v.y, r, { fire: v.maxHp * k * (1 + me.st.firePct / 200) }, { proc: true, spell: true, burn: 0.2 });
}

function tick(w: World, u: Unit, ch: Char, dt: number) {
  const D = u.data;
  D.combatT = Math.max(0, (D.combatT ?? 0) - dt);
  const cls = ch.cls;
  if (cls === 'barbarian') {
    const fl = has(u, 'furyfloor') ? 50 : 0;
    const b = D.fury ?? 0;
    if (D.combatT <= 0 && b > fl) D.fury = Math.max(fl, b - 9 * dt);
    else if (b < fl) D.fury = fl;
    const q = Math.floor(D.fury / 10);
    if (q !== D.furyQ) {
      D.furyQ = q;
      u.dirty = true;
    }
  }
  if (cls === 'assassin') {
    if (w.dawn > 0) {
      if (D.threads !== (D.maxThreads ?? 5)) {
        D.threads = D.maxThreads ?? 5;
        u.dirty = true;
      }
    } else if ((D.threads ?? 0) > 0) {
      D.threadT -= dt;
      if (D.threadT <= 0) {
        D.threads--;
        D.threadT = 1.5;
        u.dirty = true;
      }
    }
  }
  if (cls === 'paladin') {
    if (D.glow) {
      D.glow.t -= dt;
      if (has(u, 'doublerite') && D.glow.t < 1e6) D.glow.t = 1e9;
      if (D.glow.t <= 0) {
        D.glow = null;
        u.dirty = true;
      }
    }
    D.riteT = (D.riteT ?? 0) - dt;
    if (D.riteT <= 0) {
      D.riteT = 0.25;
      D.ritePh = (D.ritePh ?? 0) + 1;
      const on =
        w.dawn > 0
          ? RITES.filter(id => skillRank(ch, u.st, id) > 0).map(id => [id, 1] as const)
          : [...(D.rite ? [[D.rite, 1] as const] : []), ...(D.glow ? [[D.glow.id, 0.5] as const] : [])];
      for (const [id, k] of on) {
        const l = skillRank(ch, u.st, id);
        if (l > 0) ritePulse(w, u, id, l, k, D.ritePh);
      }
      if (D.rite && D.rite !== 'riteembers' && D.rite !== 'ritenoon' && D.rite !== 'ritepenance') {
        const l = skillRank(ch, u.st, D.rite);
        if (l > 0 && D.ritePh % 2 === 0)
          for (const m of w.near(u.x, u.y, 5 + u.st.light * 0.5, 0))
            if (m !== u)
              w.buff(m, { id: 'rite', dur: 0.8, mods: SKILLS[D.rite].mods!(l, u).filter(q => q[0] !== 'light') });
      }
    }
  }
  if (has(u, 'crows')) {
    D.crowT = (D.crowT ?? 0) - dt;
    if (D.crowT <= 0) {
      D.crowT = 2;
      const t = w.nearest(u.x, u.y, 9, 1, t => t.aggro && w.sees(u.x, u.y, t.x, t.y));
      if (t)
        w.shoot(u, {
          a: Math.atan2(t.x - u.x, t.y - u.y) + 0.5,
          speed: 11,
          art: 'crow',
          homing: 9,
          dmg: { phys: avg(u) * 0.8 },
          opts: { proc: true },
          life: 1.6,
          target: t,
        });
    }
  }
  if (w.dawn > 0) {
    D.triple = cls === 'amazon';
    if (cls === 'assassin') {
      D.slowT = (D.slowT ?? 0) - dt;
      if (D.slowT <= 0) {
        D.slowT = 0.4;
        for (const t of w.near(u.x, u.y, 14, 1))
          w.buff(t, {
            id: 'timeslow',
            dur: 0.7,
            mods: [
              ['ms', -45],
              ['ias', -45],
            ],
            debuff: true,
          });
      }
    }
  } else D.triple = false;
  void TAU;
  void thread;
  void CLASSES;
}

/** Called when Sidestep begins and ends. */
export function onDodge(w: World, u: Unit, ox: number, oy: number, end: boolean) {
  if (!end) return;
  if (has(u, 'thunderstep')) {
    w.fx('nova', u.x, u.y, { r: 2.4, e: 'light' });
    w.circle(u, u.x, u.y, 2.4, { light: avg(u) * 1.1 + u.lvl * 2 }, { proc: true, spell: true, stun: 0.3 });
  }
  if (has(u, 'waxtrail')) {
    const n = 5;
    for (let i = 0; i < n; i++)
      w.zone({
        owner: u,
        x: ox + ((u.x - ox) * i) / (n - 1),
        y: oy + ((u.y - oy) * i) / (n - 1),
        r: 0.75,
        dur: 3,
        tick: 0.5,
        art: 'fire',
        dmg: { fire: avg(u) * 0.28 + u.lvl },
        opts: { dot: true, noCrit: true, quiet: true },
      });
  }
}
export function onPhial(w: World, u: Unit) {
  if (has(u, 'spit')) {
    w.fx('burst', u.x, u.y, { r: 3 });
    for (const t of w.circle(u, u.x, u.y, 3, { pois: avg(u) * 0.6 + u.lvl * 2 }, { proc: true, spell: true }))
      w.poison(u, t, avg(u) * 1.6 + u.lvl * 5, 4);
  }
}
export const phialCap = (ch: Char, u: Unit) => ch.phialMax + (has(u, 'phials') ? 2 : 0);

/** Remember a dawn. */
export function startDawn(w: World, u: Unit, ch: Char) {
  const T = 10 + (has(u, 'longdawn') ? 5 : 0);
  w.dawn = T;
  u.data.dawnT = 0;
  const m: [any, number][] = [
    ['allPct', 25],
    ['ms', 12],
    ['resAll', 15],
  ];
  if (ch.cls === 'sorcerer') m.push(['fcr', 30], ['manaCost', -100]);
  if (ch.cls === 'druid') m.push(['minDmg', 80], ['ias', 20], ['ll', 5]);
  if (ch.cls === 'barbarian') m.push(['ias', 25]);
  w.buff(u, { id: 'dawn', name: 'Dawn', icon: 'dawn', dur: T, mods: m });
  if (ch.cls === 'druid')
    for (const q of w.units)
      if (q.owner === u && !q.dead)
        w.buff(q, {
          id: 'dawn',
          dur: T,
          mods: [
            ['ias', 40],
            ['ms', 25],
            ['allPct', 80],
          ],
        });
  w.emit('dawn', { x: u.x, y: u.y, dur: T });
  for (const t of w.near(u.x, u.y, 13, 1)) {
    if (t.rank < 2) t.fear = Math.max(t.fear, 1.2);
    w.stun(t, 0.5);
  }
}
