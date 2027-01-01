import type { Game } from './game';
import type { SkillDef, Unit } from './types';
import {
  applyStats,
  type Char,
  fits,
  handsClash,
  INV_H,
  INV_W,
  place,
  type Placed,
  sheet,
  skillRank,
  suits,
  wearable,
} from './character';
import { type Item, slotsFor } from './loot';
import { framesFor, type Mod, quicken, type Stats } from './stats';
import { LITANY, loose, SETS, SET_PIECE, type Slot, UNIQUE } from '../data/items';
import { SKILLS } from '../data/skills';
import { clamp } from '../core/math';

/** What putting something on would do, worked out on a copy. Nothing here touches the hero, the bag or the dice. */
export interface Preview {
  slot: Slot;
  /** Why it cannot be put on as things stand, in the game's own words, or null. */
  why: string | null;
  /** The level both outfits are judged at. The hero's own, unless the thing asks for more. */
  at: number;
  /** True when that is a level the hero has not reached: a forecast, and not something to be had by wearing it now. */
  later: boolean;
  /** What comes off, and where from. */
  out: { slot: Slot; it: Item }[];
  /** Change in percent, both outfits at the same level. */
  dps: number;
  tough: number;
  /** Resistances as they count, capped: before and after. */
  res: { fire: [number, number]; cold: [number, number]; light: [number, number]; pois: [number, number] };
  /** Vestment bonuses that go out or come alight. `n` is how many pieces it takes. */
  sets: { id: string; name: string; n: number; mods: Mod[]; power?: string; on: boolean }[];
  /** Powers (data/powers.ts) that go or come. */
  powers: { id: string; on: boolean }[];
  /** Skills on a button that would stop working with that in hand, and ones that would start again. */
  lost: string[];
  back: string[];
  /** Skills on a button that change rank. */
  ranks: { id: string; was: number; now: number }[];
  /** Swings and casts of the skills on a button that take a different number of frames (25 to the second). */
  pace: { id: string; was: number; now: number }[];
}

/** Where a thing goes if nobody says otherwise: an empty place first. */
export const homeOf = (ch: Char, it: Item): Slot | undefined => slotsFor(it).find(q => !ch.gear[q]) ?? slotsFor(it)[0];

/** The whole of putting something on, without doing it: what comes off, what the bag looks like after, or why not. */
export function plan(
  ch: Char,
  it: Item,
  s: Slot,
): { why: string } | { why: null; out: { slot: Slot; it: Item }[]; inv: Placed[] } {
  const from = ch.inv.find(p => p.it === it),
    out = comesOff(ch, it, s),
    inv = ch.inv.filter(p => p.it !== it);
  for (const o of out) {
    if (from && out.length === 1 && fits(inv, INV_W, INV_H, o.it, from.x, from.y))
      inv.push({ it: o.it, x: from.x, y: from.y });
    else if (!place(inv, INV_W, INV_H, o.it)) return { why: 'No room for what you are taking off.' };
  }
  return { why: null, out, inv };
}
function comesOff(ch: Char, it: Item, s: Slot) {
  const out: { slot: Slot; it: Item }[] = [],
    put = (q: Slot) => ch.gear[q] && out.push({ slot: q, it: ch.gear[q]! });
  put(s);
  if (s === 'weapon' && handsClash(it, ch.gear.off)) put('off');
  if (s === 'off' && handsClash(ch.gear.weapon, it)) put('weapon');
  return out;
}

const DRAWN = ['strike'];
const bound = (ch: Char) =>
  [...new Set([...ch.binds.filter((b): b is string => !!b), ...DRAWN])].filter(
    id => SKILLS[id] && (id === 'strike' || (ch.skills[id] ?? 0) > 0),
  );
/** Frames one use of a skill takes: the sum that sim/player.ts does when it starts one. */
function frames(s: SkillDef, u: Unit) {
  const st = u.st,
    rate = s.attack ? quicken(st.ias) * (u.data.spd ?? 1) : quicken(st.fcr + (st.ias < 0 ? st.ias : 0));
  return framesFor(s.time ?? 0.8, rate);
}
const usable = (s: SkillDef, u: Unit) => suits(s, u.weaponKind) && !(s.weapon === 'shield' && !u.data.hasShield);
const cap = (st: Stats, k: 'resF' | 'resC' | 'resL' | 'resP') =>
  Math.round(clamp(st[k] + st.resAll, -100, 75 + st.maxRes));

function lit(ch: Char) {
  const n: Record<string, number> = {},
    sets = new Map<string, Preview['sets'][0]>(),
    powers = new Set<string>();
  for (const k in ch.gear) {
    const it = ch.gear[k as Slot];
    if (!it || it.req > ch.lvl) continue;
    if (it.piece) n[SET_PIECE[it.piece].set.id] = (n[SET_PIECE[it.piece].set.id] ?? 0) + 1;
    const own = it.uniq && UNIQUE[it.uniq]?.power,
      said = it.lit && LITANY[it.lit]?.power;
    if (own) powers.add(own);
    if (said) powers.add(said);
  }
  for (const s of SETS)
    for (const b of s.bonus)
      if ((n[s.id] ?? 0) >= b.n)
        sets.set(s.id + b.n, { id: s.id, name: s.name, n: b.n, mods: b.mods, power: b.power, on: true });
  return { sets, powers };
}

/** `slot` picks one hand or one finger. Without it, wherever `Game.equip` would put it. */
export function preview(g: Game, it: Item, slot?: Slot): Preview | null {
  const ch = g.ch,
    s = slot ?? homeOf(ch, it);
  if (loose(it.fam) || !s || Object.values(ch.gear).includes(it)) return null;
  const at = Math.max(ch.lvl, it.req);
  const doable = wearable({ ...ch, lvl: at }, it, s);
  if (doable) return null; // it does not go there at any level
  const out = comesOff(ch, it, s);
  const gear = { ...ch.gear, [s]: it };
  for (const o of out) if (o.slot !== s) delete gear[o.slot];
  const wears = (gear: Char['gear']) => {
    const c: Char = { ...ch, gear, lvl: at };
    const u: Unit = { ...g.u, data: { ...g.u.data }, dead: true }; // dead, so that nobody's life is topped up on the way
    applyStats(c, u);
    return { c, u, sum: sheet(c, u), lit: lit(c) };
  };
  const a = wears(ch.gear),
    b = wears(gear);
  const pct = (x: number, y: number) => (y / Math.max(0.01, x) - 1) * 100;
  const ids = bound(ch).filter(id => !SKILLS[id].passive);
  const both = ids.filter(id => usable(SKILLS[id], a.u) && usable(SKILLS[id], b.u));
  const change = <T>(f: (x: typeof a, id: string) => T, l: string[]) =>
    l.map(id => ({ id, was: f(a, id), now: f(b, id) })).filter(q => q.was !== q.now);
  const p = plan(ch, it, s);
  const held = ch.inv.some(q => q.it === it);
  return {
    slot: s,
    why: wearable(ch, it, s) ?? (held ? p.why : null),
    at,
    later: at > ch.lvl,
    out,
    dps: pct(a.sum.dps, b.sum.dps),
    tough: pct(a.sum.tough, b.sum.tough),
    res: {
      fire: [cap(a.u.st, 'resF'), cap(b.u.st, 'resF')],
      cold: [cap(a.u.st, 'resC'), cap(b.u.st, 'resC')],
      light: [cap(a.u.st, 'resL'), cap(b.u.st, 'resL')],
      pois: [cap(a.u.st, 'resP'), cap(b.u.st, 'resP')],
    },
    sets: [
      ...[...a.lit.sets].filter(([k]) => !b.lit.sets.has(k)).map(([, v]) => ({ ...v, on: false })),
      ...[...b.lit.sets].filter(([k]) => !a.lit.sets.has(k)).map(([, v]) => v),
    ],
    powers: [
      ...[...a.lit.powers].filter(q => !b.lit.powers.has(q)).map(id => ({ id, on: false })),
      ...[...b.lit.powers].filter(q => !a.lit.powers.has(q)).map(id => ({ id, on: true })),
    ],
    lost: ids.filter(id => usable(SKILLS[id], a.u) && !usable(SKILLS[id], b.u)),
    back: ids.filter(id => !usable(SKILLS[id], a.u) && usable(SKILLS[id], b.u)),
    ranks: change(
      (x, id) => skillRank(x.c, x.u.st, id),
      ids.filter(id => id !== 'strike'),
    ),
    pace: change(
      (x, id) => frames(SKILLS[id], x.u),
      both.filter(id => !SKILLS[id].aura && !SKILLS[id].channel),
    ),
  };
}
