import { addMods, Mod, newStats, Stat, Stats } from './stats';
import type { Unit } from './types';
import { BASES, blockOf, KEEP_ROOM, loose, SETS, SET_PIECE, Slot, UNIQUE, LITANY } from '../data/items';
import { CLASSES, ClassId, HIDE, SLIP, TOLL } from '../data/classes';
import { SKILLS, TIER_LEVEL } from '../data/skills';
import { Item, itemMods } from './loot';
import { mobXp } from '../data/monsters';
import { clamp } from '../core/math';

export const MAX_LEVEL = 99;
/** Kills of your own level needed: about 14 at level 1, 82 at 20, 172 at 45. */
export const xpNext = (l: number) => Math.round(mobXp(l) * (10 + 3.6 * l));
export interface Placed {
  it: Item;
  x: number;
  y: number;
}
export interface QuestState {
  s: 0 | 1 | 2 | 3;
  n: number;
}
interface Grave {
  zone: string;
  x: number;
  y: number;
  gold: number;
  xp: number;
  seed: number;
}
/** Everything that is saved about a character. Plain JSON. */
export interface Char {
  v: 1;
  id: string;
  name: string;
  cls: ClassId;
  mortal: boolean;
  fallen?: string;
  lvl: number;
  xp: number;
  attr: { str: number; dex: number; vit: number; spi: number };
  ap: number;
  sp: number;
  skills: Record<string, number>;
  binds: (string | null)[];
  gear: Partial<Record<Slot, Item>>;
  swap: { weapon?: Item; off?: Item };
  inv: Placed[];
  gold: number;
  red: number;
  blue: number;
  phialMax: number;
  ember: number;
  night: number;
  nights: number;
  quests: Record<string, QuestState>;
  wps: string[];
  deepest: number;
  hire: { kind: string; name: string; dead: boolean } | null;
  grave: Grave | null;
  /** Where they last fell, and how many times in a row (sim/ease.ts). */
  falls?: { zone: string; n: number };
  tomes: number[];
  litanies: string[];
  perm: Mod[];
  kills: number;
  deaths: number;
  time: number;
  best: Record<string, number>;
  seenTips: string[];
  /** What has been said to them, as ids (data/story.ts). */
  said?: string[];
  /** Mornings seen in Lanthorn. */
  dawns?: number;
  rite?: string;
  created: number;
  foes: Record<string, number>;
  found: string[];
  zone: string;
  /** The quest whose line is shown while fighting; without one, the first. */
  pin?: string;
  /** What was found out, in order (data/story.ts). */
  clues?: string[];
  /** Places gone into, for the map. */
  been?: string[];
  /** What is in the Sexton's Box, which boxes have been worked out, and what the hireling was given. */
  box?: Placed[];
  boxed?: string[];
  kit?: Partial<Record<KitSlot, Item>>;
}
export type KitSlot = 'weapon' | 'head' | 'chest';
export const INV_W = 10,
  INV_H = 5,
  STASH_W = 10,
  STASH_H = 12;

export function newChar(name: string, cls: ClassId, mortal = false): Char {
  const c = CLASSES[cls];
  return {
    v: 1,
    id: cls + '-' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
    name,
    cls,
    mortal,
    lvl: 1,
    xp: 0,
    attr: { str: 0, dex: 0, vit: 0, spi: 0 },
    ap: 0,
    sp: 0,
    skills: { [c.start.skill]: 1 },
    binds: ['strike', c.start.skill, null, null, null, null],
    gear: {},
    swap: {},
    inv: [],
    gold: 30,
    red: 4,
    blue: 3,
    phialMax: 5,
    ember: 0,
    night: 0,
    nights: 0,
    quests: {},
    wps: ['lanthorn'],
    deepest: 0,
    hire: null,
    grave: null,
    tomes: [],
    litanies: [],
    perm: [],
    kills: 0,
    deaths: 0,
    time: 0,
    best: {},
    seenTips: [],
    created: Date.now(),
    foes: {},
    found: [],
    zone: 'lanthorn',
  };
}

/** Mods from worn gear, including set bonuses. Also lists the active powers. */
function gearMods(ch: Char): { mods: Mod[]; powers: string[] } {
  const mods: Mod[] = [];
  const powers: string[] = [];
  const sets: Record<string, number> = {};
  for (const k in ch.gear) {
    const it = ch.gear[k as Slot];
    if (!it || it.req > ch.lvl) continue;
    mods.push(...itemMods(it));
    if (it.uniq && UNIQUE[it.uniq]?.power) powers.push(UNIQUE[it.uniq].power!);
    if (it.lit && LITANY[it.lit]?.power) powers.push(LITANY[it.lit].power!);
    if (it.piece) {
      const id = SET_PIECE[it.piece].set.id;
      sets[id] = (sets[id] ?? 0) + 1;
    }
  }
  for (const s of SETS)
    for (const b of s.bonus)
      if ((sets[s.id] ?? 0) >= b.n) {
        mods.push(...b.mods);
        if (b.power) powers.push(b.power);
      }
  for (const k of keepsIn(ch)) mods.push(...k.mods);
  return { mods, powers };
}
/** The keepsakes that count: the first few squares' worth, reading the bag like a page, that are not above your level. */
export function keepsIn(ch: Char): Item[] {
  let room = KEEP_ROOM;
  const out: Item[] = [];
  for (const p of ch.inv
    .filter(p => BASES[p.it.fam].kind === 'keep' && p.it.req <= ch.lvl)
    .sort((a, b) => a.y - b.y || a.x - b.x)) {
    const [w, h] = sizeOf(p.it);
    if (w * h > room) continue;
    room -= w * h;
    out.push(p.it);
  }
  return out;
}

/** Effective skill rank: hard points plus bonuses, only if at least one point is invested. */
export function skillRank(ch: Char, st: Stats, id: string): number {
  const h = ch.skills[id] ?? 0;
  if (id === 'strike') return 1;
  if (h <= 0) return 0;
  const s = SKILLS[id];
  return h + Math.floor(st.skAll + st[('skT' + s.tree) as Stat] + (st.sk[id] ?? 0));
}
/** The same rank in two parts: what the player has put in, and what is lent by things worn, rites and spells. Take the ring off and only the first part stays. */
export function rankParts(ch: Char, st: Stats, id: string): { base: number; gear: number } {
  const base = id === 'strike' ? 1 : Math.max(0, ch.skills[id] ?? 0);
  return { base, gear: skillRank(ch, st, id) - base };
}
export const canLearn = (ch: Char, id: string) =>
  ch.sp > 0 && (ch.skills[id] ?? 0) < 20 && ch.lvl >= TIER_LEVEL[SKILLS[id].tier] && SKILLS[id].cls === ch.cls;

/** Recompute a player's live stats from the saved character, worn gear, passives, rites and buffs. */
export function applyStats(ch: Char, u: Unit) {
  const c = CLASSES[ch.cls];
  const s = newStats();
  const D = u.data;
  const { mods, powers } = gearMods(ch);
  D.powers = new Set(powers);
  addMods(s, mods);
  addMods(s, ch.perm);
  for (const b of u.buffs) addMods(s, b.mods, b.stacks);
  const w = ch.gear.weapon,
    off = ch.gear.off;
  const fam = w && w.req <= ch.lvl ? w.fam : null;
  const wb = fam ? BASES[fam] : null;
  D.hasShield = off?.fam === 'shield';
  const beast = u.form === 'wolf' || u.form === 'bear';
  // passives and rites need skill bonuses first
  for (const id in ch.skills) {
    const k = SKILLS[id];
    if (k?.passive && k.mods) {
      const r = skillRank(ch, s, id);
      if (r > 0) addMods(s, k.mods(r, u));
    }
  }
  if (D.rite) {
    const r = skillRank(ch, s, D.rite);
    if (r > 0) addMods(s, SKILLS[D.rite].mods?.(r, u));
    if (D.glow && D.glow.id !== D.rite) {
      const q = skillRank(ch, s, D.glow.id);
      if (q > 0) addMods(s, SKILLS[D.glow.id].mods?.(q, u), 0.5);
    }
  }
  if (ch.cls === 'barbarian') {
    const f = D.fury ?? 0;
    s.ias += f * 0.2;
    s.allPct += f * 0.3;
    s.drPct += (f * HIDE) / 100;
  }
  if (ch.cls === 'assassin') s.evade += (D.threads ?? 0) * SLIP;
  if (u.form === 'wolf') {
    s.ias += 15;
    s.ms += 18;
    s.ll += 1.5;
  } else if (u.form === 'bear') {
    s.armorPct += 40;
    s.lifePct += 20;
    s.stagRes += 40;
    s.allPct += 12;
    s.ias -= 5;
  }
  const at = (k: 'str' | 'dex' | 'vit' | 'spi') => c[k] + ch.attr[k] + s[k] + s.allAttr;
  const str = at('str'),
    dex = at('dex'),
    vit = at('vit'),
    spi = at('spi');
  D.attr = { str, dex, vit, spi };
  s.crit += 5 + dex * 0.04;
  if (ch.cls === 'assassin' || ch.cls === 'amazon') s.spellPct += dex * 0.4;
  else if (ch.cls === 'barbarian') s.spellPct += str * 0.5;
  else if (ch.cls === 'paladin') s.spellPct += (spi + str * 0.4) * 0.5;
  s.spellPct += spi * 0.5;
  s.minDmg += spi * 0.45;
  s.minLife += spi * 0.35;
  // life and mana
  const lf = u.maxHp > 1 ? u.hp / u.maxHp : 1,
    mf = u.maxMp > 1 ? u.mp / u.maxMp : 1;
  const hp = (30 + vit * 1.5 + (ch.lvl - 1) * c.lifeL + s.life) * (1 + s.lifePct / 100),
    mp = (16 + spi * 1.15 + (ch.lvl - 1) * c.manaL + s.mana) * (1 + s.manaPct / 100);
  u.maxHp = Math.round(Math.max(10, hp));
  u.maxMp = Math.round(Math.max(5, mp));
  if (!u.dead) {
    u.hp = Math.min(u.maxHp, u.hp > 0 ? lf * u.maxHp : u.hp);
    u.mp = Math.min(u.maxMp, mf * u.maxMp);
  }
  // weapon
  let [a, b] = w?.dmg && fam ? w.dmg : [1, 3];
  if (off?.dmg && off.req <= ch.lvl) {
    a += off.dmg[0] * 0.45;
    b += off.dmg[1] * 0.45;
    s.ias += 8;
  }
  if (beast) {
    const l = 2.2 + ch.lvl * 0.42 + ch.lvl * ch.lvl * 0.006;
    a += l;
    b += l * 1.6;
  }
  a += s.dmgMin;
  b += s.dmgMax;
  if (b < a + 1) b = a + 1;
  const ap = beast
    ? str * 0.7 + spi * 0.45
    : fam === 'bow' || fam === 'dagger'
      ? dex
      : fam === 'spear'
        ? (str + dex) * 0.55
        : fam === 'wand' || fam === 'staff'
          ? spi * 0.7 + str * 0.3
          : fam === 'sword'
            ? str * 0.7 + dex * 0.35
            : str;
  const k = 1 + (s.dmgPct + ap) / 100;
  u.wdmg = [a * k, b * k];
  u.weaponKind = beast ? 'claw' : (fam ?? 'fist');
  D.reach = beast ? (u.form === 'bear' ? 1.35 : 1.05) : (wb?.reach ?? 0.9);
  D.spd = beast ? 1 : (wb?.spd ?? 1.1);
  D.two = !!wb?.two;
  let ar = dex * 0.25;
  for (const q in ch.gear) {
    const it = ch.gear[q as Slot];
    if (it?.armor && it.req <= ch.lvl) ar += it.armor;
    if (it && it.req <= ch.lvl) s.block += blockOf(it);
  }
  u.armorBase = ar;
  s.evade = clamp(s.evade, 0, 55);
  s.block = beast ? 0 : clamp(s.block, 0, 65);
  u.lvl = ch.lvl;
  u.speed = c.speed;
  u.st = s;
  u.dirty = false;
  u.light = clamp(6.5 + s.light * 0.8, 3, 14);
  D.stamMax = Math.round(64 + vit * 0.8 + ch.lvl * 1.2 + s.stam);
  D.stam = Math.min(D.stam ?? D.stamMax, D.stamMax);
  D.maxThreads = D.powers.has('seventhreads') ? 7 : 5;
}

/** Can this skill be used with that kind of weapon in hand? */
export const suits = (s: { weapon?: string }, kind: string | undefined) =>
  !(s.weapon === 'bow' && kind !== 'bow') && !(s.weapon === 'melee' && (kind === 'bow' || kind === 'wand'));
/** Sheet numbers for comparing gear: damage per second of a given skill against an average foe, and effective life. */
export function sheet(ch: Char, u: Unit): { dps: number; tough: number } {
  const s = u.st;
  const bound = ch.binds
    .map(b => (b ? SKILLS[b] : null))
    .filter(k => k && !k.passive && !k.aura && (k.dmg || k.wd) && skillRank(ch, s, k.id) > 0) as any[];
  let main = bound.sort((p, q) => (ch.skills[q.id] ?? 0) - (ch.skills[p.id] ?? 0))[0] ?? SKILLS.strike;
  if (!suits(main, u.weaponKind)) main = SKILLS.strike;
  const r = Math.max(1, skillRank(ch, s, main.id));
  let v = 0;
  const cr = 1 + (clamp(s.crit, 0, 95) / 100) * (0.5 + s.critDmg / 100);
  const el: [string, Stat, Stat][] = [
    ['fire', 'firePct', 'fireAdd'],
    ['cold', 'coldPct', 'coldAdd'],
    ['light', 'lightPct', 'lightAdd'],
    ['pois', 'poisPct', 'poisAdd'],
    ['rad', 'radPct', 'radAdd'],
  ];
  const wm = main.wd ? main.wd(r) : 0;
  if (wm) {
    v += ((u.wdmg[0] + u.wdmg[1]) / 2) * wm * (1 + (s.physPct + s.allPct) / 100);
    for (const [, p, a] of el) v += s[a] * wm * (1 + (s[p] + s.allPct) / 100);
  }
  if (main.dmg) {
    const d = main.dmg(r, u);
    for (const e in d) {
      const p = e === 'phys' ? 'physPct' : (el.find(q => q[0] === e)![1] as Stat);
      v += d[e as 'phys'] * (1 + (s[p] + s.allPct + s.spellPct) / 100);
    }
  }
  const sp = main.spell && !main.attack ? s.fcr : s.ias;
  const rate = (sp >= 0 ? 1 + (120 * sp) / (120 + sp) / 100 : 1 + sp / 100) * (main.attack ? (u.data.spd ?? 1) : 1);
  const arm = u.armorBase * (1 + s.armorPct / 100) + s.armor;
  const mit = 1 - clamp(arm / (arm + 60 + 22 * ch.lvl), 0, 0.78);
  const res =
    1 -
    (clamp(s.resF + s.resAll, -100, 75) +
      clamp(s.resC + s.resAll, -100, 75) +
      clamp(s.resL + s.resAll, -100, 75) +
      clamp(s.resP + s.resAll, -100, 75)) /
      400;
  // what a sorcerer pays for in mana she does not lose in Life, for as long as the mana lasts
  const life = ch.cls === 'sorcerer' ? Math.min(u.maxHp / (1 - TOLL / 100), u.maxHp + u.maxMp) : u.maxHp;
  return {
    dps: (v * cr * rate) / (main.time ?? 0.8),
    tough:
      life /
      ((mit * 0.6 + res * 0.4) *
        (1 - clamp(s.block, 0, 65) / 150) *
        (1 - clamp(s.evade, 0, 60) / 120) *
        (1 - clamp(s.drPct, 0, 80) / 100)),
  };
}

// ------------------------------------------------------------------ grid inventory
export const sizeOf = (it: Item): [number, number] => [BASES[it.fam].w, BASES[it.fam].h];
export function fits(grid: Placed[], W: number, H: number, it: Item, x: number, y: number, ignore?: Item): boolean {
  const [w, h] = sizeOf(it);
  if (x < 0 || y < 0 || x + w > W || y + h > H) return false;
  return !grid.some(
    p =>
      p.it !== ignore &&
      p.it !== it &&
      (([a, b]) => x < p.x + a && x + w > p.x && y < p.y + b && y + h > p.y)(sizeOf(p.it)),
  );
}
export const roomFor = (grid: Placed[], W: number, H: number, it: Item): boolean => {
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (fits(grid, W, H, it, x, y)) return true;
  return false;
};
export function place(grid: Placed[], W: number, H: number, it: Item): boolean {
  for (let x = 0; x < W; x++)
    for (let y = 0; y < H; y++)
      if (fits(grid, W, H, it, x, y)) {
        grid.push({ it, x, y });
        return true;
      }
  return false;
}
export function sortGrid(grid: Placed[], W: number, H: number) {
  const all = grid
    .map(p => p.it)
    .sort((a, b) => {
      const [aw, ah] = sizeOf(a),
        [bw, bh] = sizeOf(b);
      return bh - ah || bw - aw || b.q - a.q || a.fam.localeCompare(b.fam);
    });
  const g: Placed[] = [];
  for (const it of all) if (!place(g, W, H, it)) return;
  grid.length = 0;
  grid.push(...g);
}
/** Can the item be worn at all, and if not, why? */
export function wearable(ch: Char, it: Item, slot: Slot): string | null {
  if (it.fam === 'relic') return 'Set relics into sockets.';
  if (loose(it.fam)) return 'Keep it in your bag. It works from there.';
  if (it.req > ch.lvl) return `Needs level ${it.req}.`;
  const s = BASES[it.fam].slot;
  if (slot === 'ring1' || slot === 'ring2') return s === 'ring1' ? null : 'That is not a ring.';
  if (slot === 'off' && BASES[it.fam].kind === 'weapon') {
    if (BASES[it.fam].two) return 'That needs both hands.';
    return ch.cls === 'barbarian' || ch.cls === 'assassin'
      ? null
      : 'Only barbarians and assassins fight with two weapons.';
  }
  return s === slot ? null : 'That does not go there.';
}
/** Two-handed weapons empty the other hand, except a bow with its quiver. */
export function handsClash(w: Item | undefined, off: Item | undefined): boolean {
  if (!w || !off) return false;
  if (w.fam === 'bow') return off.fam !== 'quiver';
  if (off.fam === 'quiver') return true;
  return !!BASES[w.fam].two;
}
