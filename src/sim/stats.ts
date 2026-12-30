/** All numeric modifiers in the game. Items, buffs, passives and auras contribute [stat, value] pairs; units sum them. */
export const STAT_KEYS = [
  'str',
  'dex',
  'vit',
  'spi',
  'allAttr',
  'life',
  'lifePct',
  'mana',
  'manaPct',
  'lifeRegen',
  'lifeRegenPct',
  'manaRegen',
  'dmgMin',
  'dmgMax',
  'dmgPct',
  'allPct',
  'physPct',
  'firePct',
  'coldPct',
  'lightPct',
  'poisPct',
  'radPct',
  'fireAdd',
  'coldAdd',
  'lightAdd',
  'poisAdd',
  'radAdd',
  'spellPct',
  'ias',
  'fcr',
  'ms',
  'crit',
  'critDmg',
  'armor',
  'armorPct',
  'block',
  'evade',
  'resF',
  'resC',
  'resL',
  'resP',
  'resAll',
  'maxRes',
  'dr',
  'drPct',
  'll',
  'ml',
  'lok',
  'mok',
  'loh',
  'thorns',
  'thornsPct',
  'mf',
  'gf',
  'xp',
  'light',
  'ember',
  'skAll',
  'skT0',
  'skT1',
  'skT2',
  'pierce',
  'knock',
  'stunCh',
  'slowHit',
  'minDmg',
  'minLife',
  'minMax',
  'cdr',
  'area',
  'dur',
  'undead',
  'boss',
  'stagRes',
  'range',
  'projSpd',
  'manaCost',
  'potion',
  'dodgeCd',
  'dmgTaken',
  'execute',
  'burnPct',
  'chillPct',
  'crush',
  'deadly',
  'wound',
  'stam',
  'brkF',
  'brkC',
  'brkL',
  'brkP',
] as const;
export type Stat = (typeof STAT_KEYS)[number];
export type Mod = [Stat | `sk:${string}`, number];
export type Stats = Record<Stat, number> & { sk: Record<string, number> };
export function newStats(): Stats {
  const s = { sk: {} } as Stats;
  for (const k of STAT_KEYS) s[k] = 0;
  return s;
}
export function addMods(s: Stats, m: readonly Mod[] | undefined, mul = 1) {
  if (!m) return;
  for (const [k, v] of m) {
    if (k.startsWith('sk:')) {
      const q = k.slice(3);
      s.sk[q] = (s.sk[q] ?? 0) + v * mul;
    } else s[k as Stat] += v * mul;
  }
}

export type Elem = 'phys' | 'fire' | 'cold' | 'light' | 'pois' | 'rad';
export const ELEMS: Elem[] = ['phys', 'fire', 'cold', 'light', 'pois', 'rad'];
export const ELEM_NAME: Record<Elem, string> = {
  phys: 'physical',
  fire: 'fire',
  cold: 'cold',
  light: 'lightning',
  pois: 'poison',
  rad: 'radiant',
};
export const ELEM_PCT: Record<Elem, Stat> = {
  phys: 'physPct',
  fire: 'firePct',
  cold: 'coldPct',
  light: 'lightPct',
  pois: 'poisPct',
  rad: 'radPct',
};
export const ELEM_ADD: Partial<Record<Elem, Stat>> = {
  fire: 'fireAdd',
  cold: 'coldAdd',
  light: 'lightAdd',
  pois: 'poisAdd',
  rad: 'radAdd',
};

/** Human-readable modifier lines. `%v` is the value; sign is added for positives. */
export const STAT_TEXT: Record<Stat, string> = {
  str: '%v to Strength',
  dex: '%v to Dexterity',
  vit: '%v to Vitality',
  spi: '%v to Spirit',
  allAttr: '%v to all Attributes',
  life: '%v to Life',
  lifePct: '%v% maximum Life',
  mana: '%v to Mana',
  manaPct: '%v% maximum Mana',
  lifeRegen: '%v Life per second',
  lifeRegenPct: '%v% Life per second',
  manaRegen: '%v% Mana regeneration',
  dmgMin: '%v to minimum Damage',
  dmgMax: '%v to maximum Damage',
  dmgPct: '%v% Weapon Damage',
  allPct: '%v% to all Damage',
  physPct: '%v% Physical damage',
  firePct: '%v% Fire damage',
  coldPct: '%v% Cold damage',
  lightPct: '%v% Lightning damage',
  poisPct: '%v% Poison damage',
  radPct: '%v% Radiant damage',
  fireAdd: 'Adds %u Fire damage to attacks',
  coldAdd: 'Adds %u Cold damage to attacks',
  lightAdd: 'Adds %u Lightning damage to attacks',
  poisAdd: 'Adds %u Poison damage to attacks',
  radAdd: 'Adds %u Radiant damage to attacks',
  spellPct: '%v% Spell damage',
  ias: '%v% Attack Speed',
  fcr: '%v% Cast Speed',
  ms: '%v% Movement Speed',
  crit: '%v% Critical chance',
  critDmg: '%v% Critical damage',
  armor: '%v Armour',
  armorPct: '%v% Armour',
  block: '%v% Block chance',
  evade: '%v% Evade chance',
  resF: '%v% Fire Resistance',
  resC: '%v% Cold Resistance',
  resL: '%v% Lightning Resistance',
  resP: '%v% Poison Resistance',
  resAll: '%v% to all Resistances',
  maxRes: '%v% to maximum Resistances',
  dr: 'Damage reduced by %u',
  drPct: 'Damage reduced by %u%',
  ll: '%u% of attack damage stolen as Life',
  ml: '%u% of attack damage stolen as Mana',
  lok: '%v Life after each kill',
  mok: '%v Mana after each kill',
  loh: '%v Life on hit',
  thorns: 'Attackers take %u damage',
  thornsPct: 'Attackers take %u% of their damage',
  mf: '%v% better chance of finding magic',
  gf: '%v% Gold found',
  xp: '%v% Experience gained',
  light: '%v to Light Radius',
  ember: '%v% Ember gained',
  skAll: '%v to all Skills',
  skT0: '%v to first tree',
  skT1: '%v to second tree',
  skT2: '%v to third tree',
  pierce: '%v% chance to Pierce',
  knock: '%v% chance to Knock Back',
  stunCh: '%v% chance to Stun',
  slowHit: 'Hits slow targets by %u%',
  minDmg: '%v% Minion damage',
  minLife: '%v% Minion life',
  minMax: '%v to maximum Minions',
  cdr: '%v% Cooldown reduction',
  area: '%v% Area of effect',
  dur: '%v% Effect duration',
  undead: '%v% damage to Undead',
  boss: '%v% damage to Bosses and Omens',
  stagRes: '%v% Stagger resistance',
  range: '%v Melee reach',
  projSpd: '%v% Projectile speed',
  manaCost: '%v% Mana costs',
  potion: '%v% Phial potency',
  dodgeCd: '%v% faster Sidestep recovery',
  dmgTaken: '%v% damage taken',
  execute: 'Slays wounded foes below %u% life',
  burnPct: '%v% Burning damage',
  chillPct: '%v% Chill effect',
  crush: '%v% chance of a Crushing Blow',
  deadly: '%v% chance of a Deadly Strike',
  wound: '%v% chance to open a Wound',
  stam: '%v to Stamina',
  brkF: 'Breaks immunity to Fire',
  brkC: 'Breaks immunity to Cold',
  brkL: 'Breaks immunity to Lightning',
  brkP: 'Breaks immunity to Poison',
};
/** Speed bonuses thin out as they pile up. */
export const quicken = (v: number) =>
  Math.min(2.2, Math.max(0.35, v >= 0 ? 1 + (120 * v) / (120 + v) / 100 : 1 + v / 100));
/** Swings and spells last a whole number of frames, 25 to the second, so speed pays off in steps. */
export const FPS = 25;
export const framesFor = (time: number, rate: number) => Math.max(4, Math.round((time / rate) * FPS));
/** The frames an action takes now, and how much more of the speed stat would shave off the next one. */
export function pace(time: number, stat: number, k = 1): { now: number; more: number | null } {
  const now = framesFor(time, quicken(stat) * k);
  for (let m = 1; m <= 150; m++) if (framesFor(time, quicken(stat + m) * k) < now) return { now, more: m };
  return { now, more: null };
}
const fmt = (v: number) => (Math.abs(v) >= 10 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1));
export function modText(m: Mod, skillName?: (id: string) => string): string {
  const [k, v] = m;
  if (k.startsWith('sk:')) return `+${v} to ${skillName?.(k.slice(3)) ?? k.slice(3)}`;
  const t = STAT_TEXT[k as Stat];
  return t.replace('%v', (v >= 0 ? '+' : '') + fmt(v)).replace('%u', fmt(Math.abs(v)));
}

/** Wounds close by themselves, in hundredths of the whole Life a second: barely while there is fighting, properly once it has been quiet for `after` seconds. */
export const MEND = { slow: 0.4, quick: 2.5, after: 5 };
/** Life a player gets back in a second without drinking. `quiet`: seconds since they last hurt somebody or were hurt. */
export const mending = (st: Stats, maxHp: number, quiet: number) =>
  st.lifeRegen + (maxHp * (st.lifeRegenPct + (quiet >= MEND.after ? MEND.quick : MEND.slow))) / 100;
