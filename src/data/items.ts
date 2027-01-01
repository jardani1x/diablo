import type { Mod, Stat } from '../sim/stats';

/** Static item vocabulary: bases, affixes, uniques, sets, relics and litanies. Rolling lives in sim/loot.ts. */
export type Fam =
  | 'sword'
  | 'axe'
  | 'mace'
  | 'dagger'
  | 'wand'
  | 'spear'
  | 'great'
  | 'maul'
  | 'bow'
  | 'staff'
  | 'shield'
  | 'quiver'
  | 'orb'
  | 'head'
  | 'robe'
  | 'mail'
  | 'plate'
  | 'hands'
  | 'belt'
  | 'feet'
  | 'neck'
  | 'ring'
  | 'relic'
  | 'keep1'
  | 'keep2'
  | 'keep3';
export type Slot = 'weapon' | 'off' | 'head' | 'chest' | 'hands' | 'belt' | 'feet' | 'neck' | 'ring1' | 'ring2';

/** Average weapon damage and body armour a character of a given level is expected to have, before affixes. */
export const wavg = (l: number) => 3.6 + 0.9 * l + 0.018 * l * l;
export const abase = (l: number) => 4 + 2.2 * l + 0.03 * l * l;

export interface Base {
  fam: Fam;
  slot: Slot;
  names: string[];
  w: number;
  h: number;
  dmg?: number;
  spread?: number;
  spd?: number;
  reach?: number;
  two?: boolean;
  armor?: number;
  block?: number;
  imp?: (l: number) => Mod[];
  sockets: number;
  weight: number;
  kind: 'weapon' | 'off' | 'armor' | 'jewel' | 'relic' | 'keep';
}
export const TIER_LVL = [1, 9, 18, 30, 44];
const B = (
  fam: Fam,
  slot: Slot,
  kind: Base['kind'],
  w: number,
  h: number,
  sockets: number,
  weight: number,
  names: string[],
  o: Partial<Base> = {},
): Base => ({ fam, slot, kind, w, h, sockets, weight, names, ...o });
export const BASES: Record<Fam, Base> = {
  sword: B(
    'sword',
    'weapon',
    'weapon',
    1,
    3,
    3,
    10,
    ['Parish Sword', 'Warden Blade', 'Vigil Sword', 'Oathblade', 'Eclipse Blade'],
    { dmg: 1, spread: 0.3, spd: 1.05, reach: 1.2, imp: () => [['crit', 2]] },
  ),
  axe: B(
    'axe',
    'weapon',
    'weapon',
    2,
    3,
    3,
    9,
    ['Woodman\u2019s Axe', 'Bearded Axe', 'Moor Axe', 'Reaver', 'Crescent Axe'],
    { dmg: 1.1, spread: 0.45, spd: 0.98, reach: 1.15 },
  ),
  mace: B(
    'mace',
    'weapon',
    'weapon',
    2,
    3,
    3,
    9,
    ['Coffin Mallet', 'Flanged Mace', 'Bell Hammer', 'Reliquary Mace', 'Knell'],
    { dmg: 1.14, spread: 0.25, spd: 0.94, reach: 1.1, imp: () => [['undead', 25]] },
  ),
  dagger: B(
    'dagger',
    'weapon',
    'weapon',
    1,
    2,
    2,
    8,
    ['Paring Knife', 'Stiletto', 'Embalmer\u2019s Knife', 'Misericorde', 'Thirteenth Hour'],
    { dmg: 0.82, spread: 0.35, spd: 1.2, reach: 0.95, imp: () => [['crit', 5]] },
  ),
  wand: B('wand', 'weapon', 'weapon', 1, 2, 2, 8, ['Taper', 'Bone Wand', 'Wick-rod', 'Gravebranch', 'Sunsplinter'], {
    dmg: 0.6,
    spread: 0.3,
    spd: 1.08,
    reach: 1,
    imp: l => [
      ['spellPct', 8 + l * 0.35],
      ['fcr', 5],
    ],
  }),
  spear: B(
    'spear',
    'weapon',
    'weapon',
    1,
    4,
    4,
    8,
    ['Eel Spear', 'Boar Spear', 'Partisan', 'Saltglaive', 'Tidelance'],
    { dmg: 1.36, spread: 0.4, spd: 0.96, reach: 1.75, two: true, block: 18 },
  ),
  great: B(
    'great',
    'weapon',
    'weapon',
    2,
    4,
    4,
    8,
    ['Splitting Axe', 'Gallows Axe', 'Great Axe', 'Headsman', 'Harvest'],
    { dmg: 1.62, spread: 0.45, spd: 0.85, reach: 1.5, two: true },
  ),
  maul: B('maul', 'weapon', 'weapon', 2, 4, 4, 7, ['Fence Maul', 'Sledge', 'Stonebreaker', 'Bell Maul', 'Cathedral'], {
    dmg: 1.74,
    spread: 0.3,
    spd: 0.8,
    reach: 1.4,
    two: true,
    imp: () => [['stunCh', 4]],
  }),
  bow: B(
    'bow',
    'weapon',
    'weapon',
    2,
    4,
    4,
    9,
    ['Poacher\u2019s Bow', 'Hunting Bow', 'Yew Longbow', 'Gull Bow', 'Horizon'],
    { dmg: 1.16, spread: 0.4, spd: 1, reach: 1, two: true },
  ),
  staff: B(
    'staff',
    'weapon',
    'weapon',
    1,
    4,
    4,
    9,
    ['Walking Stick', 'Crook', 'Lamplighter\u2019s Pole', 'Elder Staff', 'Gnomon'],
    {
      dmg: 0.95,
      spread: 0.3,
      spd: 0.95,
      reach: 1.3,
      two: true,
      imp: l => [
        ['spellPct', 16 + l * 0.55],
        ['mana', 8 + l * 0.8],
      ],
    },
  ),
  shield: B(
    'shield',
    'off',
    'off',
    2,
    3,
    3,
    9,
    ['Coffin Lid', 'Round Shield', 'Heater', 'Church Door', 'Aegis of Hours'],
    { armor: 0.85, block: 16 },
  ),
  quiver: B(
    'quiver',
    'off',
    'off',
    1,
    3,
    1,
    5,
    ['Quiver', 'Hide Quiver', 'Fletcher\u2019s Quiver', 'Saltquiver', 'Pinion Case'],
    {
      imp: l => [
        ['ias', 5 + l * 0.08],
        ['dmgMin', 0.5 + l * 0.14],
        ['dmgMax', 1 + l * 0.32],
      ],
    },
  ),
  orb: B('orb', 'off', 'off', 2, 2, 2, 6, ['Candle Stub', 'Skull Lantern', 'Censer', 'Glass Reliquary', 'Ember Jar'], {
    imp: l => [
      ['spellPct', 6 + l * 0.3],
      ['mana', 5 + l * 0.6],
    ],
  }),
  head: B(
    'head',
    'head',
    'armor',
    2,
    2,
    2,
    11,
    ['Hood', 'Kettle Hat', 'Visor', 'Pallbearer\u2019s Helm', 'Crowned Helm'],
    { armor: 0.5 },
  ),
  robe: B('robe', 'chest', 'armor', 2, 3, 3, 6, ['Shroud', 'Mourning Robe', 'Vestment', 'Cope', 'Robe of Hours'], {
    armor: 0.62,
    imp: l => [
      ['manaRegen', 12 + l * 0.4],
      ['spellPct', 3 + l * 0.12],
    ],
  }),
  mail: B(
    'mail',
    'chest',
    'armor',
    2,
    3,
    3,
    7,
    ['Leather Jerkin', 'Studded Coat', 'Mail Shirt', 'Watch Hauberk', 'Nightmail'],
    { armor: 1 },
  ),
  plate: B(
    'plate',
    'chest',
    'armor',
    2,
    3,
    3,
    6,
    ['Padded Plate', 'Breastplate', 'Tomb Plate', 'Effigy Plate', 'Cathedral Plate'],
    { armor: 1.45, imp: () => [['ms', -4]] },
  ),
  hands: B(
    'hands',
    'hands',
    'armor',
    2,
    2,
    1,
    10,
    ['Wool Gloves', 'Leather Gloves', 'Mail Gloves', 'Gauntlets', 'Gilt Gauntlets'],
    { armor: 0.35 },
  ),
  belt: B(
    'belt',
    'belt',
    'armor',
    2,
    1,
    1,
    9,
    ['Rope Belt', 'Leather Belt', 'Buckled Belt', 'Chain Girdle', 'Reliquary Belt'],
    { armor: 0.3 },
  ),
  feet: B(
    'feet',
    'feet',
    'armor',
    2,
    2,
    1,
    10,
    ['Clogs', 'Walking Boots', 'Moor Boots', 'Greaves', 'Pilgrim Greaves'],
    { armor: 0.4 },
  ),
  neck: B('neck', 'neck', 'jewel', 1, 1, 0, 5, ['Cord', 'Pendant', 'Locket', 'Amulet', 'Holy Medal']),
  ring: B('ring', 'ring1', 'jewel', 1, 1, 0, 8, ['Copper Ring', 'Mourning Ring', 'Silver Ring', 'Signet', 'Sun Band']),
  relic: B('relic', 'weapon', 'relic', 1, 1, 0, 0, ['Relic']),
  // Keepsakes: never worn, only carried. They do their work from the bag, and take up room in it.
  keep1: B('keep1', 'weapon', 'keep', 1, 1, 0, 0, ['Button', 'Thimble', 'Milk Tooth', 'Lock of Hair', 'Wedding Penny']),
  keep2: B('keep2', 'weapon', 'keep', 1, 2, 0, 0, [
    'Rag Doll',
    'Small Shoe',
    'Tin Soldier',
    'Prayer Spoon',
    'Bell Clapper',
  ]),
  keep3: B('keep3', 'weapon', 'keep', 1, 3, 0, 0, [
    'Ribbon',
    'Reed Flute',
    'Unsent Letter',
    'Choir Roll',
    'Sexton\u2019s Rule',
  ]),
};
export const WEAPONS: Fam[] = ['sword', 'axe', 'mace', 'dagger', 'wand', 'spear', 'great', 'maul', 'bow', 'staff'];
/** How often it turns a blow aside. A spear made before spears did has nothing of it written down. */
export const blockOf = (it: { fam: Fam; block?: number }) => it.block ?? BASES[it.fam].block ?? 0;
export const GEAR: Fam[] = (Object.keys(BASES) as Fam[]).filter(
  f => BASES[f].kind !== 'relic' && BASES[f].kind !== 'keep',
);
export const KEEPS: Fam[] = ['keep1', 'keep2', 'keep3'];
/** Relics and keepsakes are carried, not worn. */
export const loose = (f: Fam) => BASES[f].kind === 'relic' || BASES[f].kind === 'keep';
/** How many squares of keepsakes do you any good. The rest are only luggage. */
export const KEEP_ROOM = 16;
export const KEEP_SIZE: Record<string, number> = { keep1: 1, keep2: 1.8, keep3: 2.8 };
const MELEE: Fam[] = ['sword', 'axe', 'mace', 'dagger', 'spear', 'great', 'maul'];
const CAST: Fam[] = ['wand', 'staff', 'orb', 'robe', 'head', 'neck', 'ring', 'hands'];
const ARM: Fam[] = ['head', 'robe', 'mail', 'plate', 'hands', 'belt', 'feet', 'shield'];
const JEW: Fam[] = ['neck', 'ring'];
const CHEST: Fam[] = ['robe', 'mail', 'plate'];

/** Which weapon families a class naturally looks for; used to bias drops, not to forbid anything. */
export const CLASS_FAMS: Record<string, Fam[]> = {
  amazon: ['bow', 'spear', 'quiver'],
  sorcerer: ['wand', 'staff', 'orb'],
  barbarian: ['great', 'axe', 'maul', 'sword'],
  paladin: ['mace', 'sword', 'shield'],
  druid: ['staff', 'maul', 'spear'],
  assassin: ['dagger', 'sword'],
};

export interface Affix {
  id: string;
  pre?: string[];
  suf?: string[];
  s: Stat[];
  v: (l: number) => [number, number];
  on: Fam[];
  min: number;
  w: number;
  g?: string;
}
/** Percent-type rolls creep up toward a cap around item level 55. */
const p =
  (a: number, b: number) =>
  (l: number): [number, number] => {
    const k = Math.min(1, l / 55);
    const hi = a + (b - a) * (0.25 + 0.75 * k);
    return [Math.max(1, hi * 0.6), hi];
  };
/** Flat rolls grow with level. */
const f =
  (a: number, b: number, c = 0) =>
  (l: number): [number, number] => {
    const hi = a + b * l + c * l * l;
    return [hi * 0.62, hi];
  };
const ALLG: Fam[] = GEAR;
/** What a keepsake can remember. Values are for the smallest kind. */
export const MEMORIES: {
  pre?: string;
  suf?: string;
  s: Stat;
  v: (l: number) => [number, number];
  big?: number;
  min?: number;
  w: number;
}[] = [
  { suf: 'of the Living', s: 'life', v: f(3, 0.26), w: 10 },
  { suf: 'of Still Water', s: 'mana', v: f(3, 0.22), w: 7 },
  { pre: 'Warm', s: 'resC', v: f(3, 0.12), w: 6 },
  { pre: 'Damp', s: 'resF', v: f(3, 0.12), w: 6 },
  { pre: 'Rubber', s: 'resL', v: f(3, 0.12), w: 6 },
  { pre: 'Bitter', s: 'resP', v: f(3, 0.12), w: 5 },
  { pre: 'Blessed', s: 'resAll', v: f(1.4, 0.05), min: 10, w: 4 },
  { suf: 'of Luck', s: 'mf', v: f(2, 0.08), w: 6 },
  { suf: 'of Thrift', s: 'gf', v: f(5, 0.25), w: 5 },
  { suf: 'of Schooling', s: 'xp', v: f(1, 0.04), min: 5, w: 3 },
  { suf: 'of Leaving', s: 'ms', v: f(1.2, 0.03), big: 2, min: 8, w: 4 },
  { pre: 'Sharp', s: 'dmgPct', v: f(3, 0.14), w: 6 },
  { pre: 'Clever', s: 'spellPct', v: f(3, 0.14), w: 6 },
  { pre: 'Stout', s: 'armor', v: f(3, 0.9), w: 6 },
  { pre: 'Scorched', s: 'fireAdd', v: f(0.6, 0.12), w: 3 },
  { pre: 'Chilled', s: 'coldAdd', v: f(0.6, 0.11), w: 3 },
  { pre: 'Singing', s: 'lightAdd', v: f(0.6, 0.12), w: 3 },
  { suf: 'of Long Roads', s: 'stam', v: f(5, 0.3), w: 4 },
  { suf: 'of the Match', s: 'light', v: () => [1, 1], w: 2 },
  { suf: 'of the First Lesson', s: 'skT0', v: () => [0.36, 0.36], big: 3, min: 20, w: 2 },
  { suf: 'of the Second Lesson', s: 'skT1', v: () => [0.36, 0.36], big: 3, min: 20, w: 2 },
  { suf: 'of the Third Lesson', s: 'skT2', v: () => [0.36, 0.36], big: 3, min: 20, w: 2 },
];
/** Four nails that were never used. Each opens what nothing else will, and costs whoever carries it. */
export const NAILS: { s: Stat; res: Stat; name: string }[] = [
  { s: 'brkF', res: 'resF', name: 'The Nail That Burned' },
  { s: 'brkC', res: 'resC', name: 'The Nail Left in the Snow' },
  { s: 'brkL', res: 'resL', name: 'The Nail the Storm Found' },
  { s: 'brkP', res: 'resP', name: 'The Nail from the Well' },
];
export const AFFIXES: Affix[] = [
  {
    id: 'crush',
    pre: ['Cracking', 'Crushing', 'Cathedral'],
    s: ['crush'],
    v: p(6, 18),
    on: ['axe', 'mace', 'great', 'maul', 'hands', 'feet'],
    min: 8,
    w: 4,
  },
  {
    id: 'deadly',
    suf: ['of the Sure Hand', 'of the Undertaker'],
    s: ['deadly'],
    v: p(8, 24),
    on: ['sword', 'dagger', 'bow', 'spear', 'hands', 'neck'],
    min: 8,
    w: 4,
  },
  {
    id: 'wound',
    suf: ['of Opening', 'of the Long Cut'],
    s: ['wound'],
    v: p(12, 34),
    on: ['sword', 'axe', 'dagger', 'spear', 'great', 'bow', 'hands'],
    min: 5,
    w: 4,
  },
  {
    id: 'stam',
    suf: ['of Long Roads', 'of the Pilgrim'],
    s: ['stam'],
    v: f(12, 0.7),
    on: ['feet', 'belt'],
    min: 2,
    w: 4,
  },
  // offence
  {
    id: 'dmg',
    pre: ['Keen', 'Cruel', 'Merciless', 'Sovereign'],
    s: ['dmgPct'],
    v: l => [10 + l * 0.55, 18 + l * 1.05],
    on: WEAPONS,
    min: 1,
    w: 12,
  },
  {
    id: 'flat',
    pre: ['Heavy', 'Jagged', 'Brutal', 'Butchering'],
    s: ['dmgMin', 'dmgMax'],
    v: f(0.6, 0.13, 0.002),
    on: [...WEAPONS, 'ring', 'hands', 'neck'],
    min: 1,
    w: 9,
  },
  {
    id: 'phys',
    pre: ['Hard', 'Bitter', 'Savage'],
    s: ['physPct'],
    v: p(8, 26),
    on: [...MELEE, 'bow', 'hands', 'ring', 'neck', 'belt'],
    min: 4,
    w: 5,
  },
  {
    id: 'fire',
    pre: ['Smouldering', 'Kindled', 'Burning', 'Furnace'],
    s: ['fireAdd'],
    v: f(1, 0.26, 0.004),
    on: [...WEAPONS, 'ring', 'neck', 'hands'],
    min: 1,
    w: 6,
    g: 'el',
  },
  {
    id: 'cold',
    pre: ['Damp', 'Rimed', 'Frozen', 'Midwinter'],
    s: ['coldAdd'],
    v: f(1, 0.22, 0.004),
    on: [...WEAPONS, 'ring', 'neck', 'hands'],
    min: 1,
    w: 6,
    g: 'el',
  },
  {
    id: 'light',
    pre: ['Prickling', 'Crackling', 'Storm-struck', 'Thunderous'],
    s: ['lightAdd'],
    v: f(1, 0.27, 0.004),
    on: [...WEAPONS, 'ring', 'neck', 'hands'],
    min: 2,
    w: 6,
    g: 'el',
  },
  {
    id: 'pois',
    pre: ['Tainted', 'Septic', 'Festering', 'Plaguebearer\u2019s'],
    s: ['poisAdd'],
    v: f(1, 0.25, 0.004),
    on: [...WEAPONS, 'ring', 'hands'],
    min: 2,
    w: 5,
    g: 'el',
  },
  {
    id: 'rad',
    pre: ['Votive', 'Anointed', 'Hallowed', 'Dawnlit'],
    s: ['radAdd'],
    v: f(1, 0.24, 0.004),
    on: [...WEAPONS, 'ring', 'neck'],
    min: 6,
    w: 4,
    g: 'el',
  },
  { id: 'fireP', pre: ['Ashen', 'Cindered', 'Pyre'], s: ['firePct'], v: p(8, 30), on: CAST, min: 5, w: 4, g: 'elp' },
  { id: 'coldP', pre: ['Pale', 'Frost', 'Hoar'], s: ['coldPct'], v: p(8, 30), on: CAST, min: 5, w: 4, g: 'elp' },
  {
    id: 'lightP',
    pre: ['Bright', 'Tempest', 'Stormglass'],
    s: ['lightPct'],
    v: p(8, 30),
    on: CAST,
    min: 5,
    w: 4,
    g: 'elp',
  },
  {
    id: 'poisP',
    pre: ['Mouldering', 'Rotting', 'Pestilent'],
    s: ['poisPct'],
    v: p(8, 30),
    on: CAST.concat('dagger'),
    min: 5,
    w: 3,
    g: 'elp',
  },
  {
    id: 'radP',
    pre: ['Lamplit', 'Radiant', 'Noonday'],
    s: ['radPct'],
    v: p(8, 30),
    on: CAST.concat('mace', 'shield'),
    min: 5,
    w: 3,
    g: 'elp',
  },
  {
    id: 'spell',
    pre: ['Muttering', 'Chanting', 'Invoking', 'Unspeakable'],
    s: ['spellPct'],
    v: l => [6 + l * 0.35, 10 + l * 0.7],
    on: ['wand', 'staff', 'orb', 'robe', 'neck'],
    min: 1,
    w: 10,
  },
  {
    id: 'crit',
    suf: ['of Aim', 'of the Needle', 'of Execution'],
    s: ['crit'],
    v: p(1.5, 6),
    on: [...WEAPONS, 'hands', 'ring', 'neck', 'quiver', 'orb'],
    min: 3,
    w: 7,
  },
  {
    id: 'critd',
    suf: ['of Malice', 'of Slaughter', 'of the Abattoir'],
    s: ['critDmg'],
    v: p(8, 36),
    on: [...WEAPONS, 'hands', 'neck', 'quiver'],
    min: 6,
    w: 5,
  },
  {
    id: 'ias',
    suf: ['of Haste', 'of Quickness', 'of the Hornet'],
    s: ['ias'],
    v: p(5, 18),
    on: [...MELEE, 'bow', 'hands', 'ring', 'quiver', 'belt'],
    min: 2,
    w: 7,
  },
  {
    id: 'fcr',
    suf: ['of Whispers', 'of the Quick Tongue', 'of Recitation'],
    s: ['fcr'],
    v: p(5, 20),
    on: ['wand', 'staff', 'orb', 'hands', 'ring', 'neck', 'robe'],
    min: 2,
    w: 7,
  },
  {
    id: 'll',
    suf: ['of the Leech', 'of the Tick', 'of Red Teeth'],
    s: ['ll'],
    v: p(1.4, 4.4),
    on: [...MELEE, 'bow', 'ring', 'hands'],
    min: 5,
    w: 5,
  },
  { id: 'ml', suf: ['of the Moth', 'of Thirst'], s: ['ml'], v: p(1.4, 4), on: [...MELEE, 'bow', 'ring'], min: 5, w: 3 },
  {
    id: 'undead',
    pre: ['Gravedigger\u2019s', 'Undertaker\u2019s', 'Exorcist\u2019s'],
    s: ['undead'],
    v: p(14, 55),
    on: [...WEAPONS, 'hands', 'neck'],
    min: 1,
    w: 5,
  },
  {
    id: 'boss',
    pre: ['Hunter\u2019s', 'Executioner\u2019s'],
    s: ['boss'],
    v: p(8, 26),
    on: [...WEAPONS, 'neck', 'ring'],
    min: 8,
    w: 3,
  },
  {
    id: 'exec',
    suf: ['of Last Words', 'of the Short Drop'],
    s: ['execute'],
    v: p(3, 8),
    on: [...MELEE, 'bow', 'hands'],
    min: 10,
    w: 2,
  },
  {
    id: 'pierce',
    suf: ['of Holes', 'of the Skewer'],
    s: ['pierce'],
    v: p(12, 42),
    on: ['bow', 'quiver', 'spear'],
    min: 4,
    w: 6,
  },
  {
    id: 'psp',
    suf: ['of Fletching'],
    s: ['projSpd'],
    v: p(10, 30),
    on: ['bow', 'quiver', 'wand', 'orb'],
    min: 3,
    w: 3,
  },
  {
    id: 'stun',
    suf: ['of the Bell', 'of Concussion'],
    s: ['stunCh'],
    v: p(2, 7),
    on: ['mace', 'maul', 'shield', 'hands'],
    min: 4,
    w: 4,
  },
  {
    id: 'knock',
    suf: ['of Shoving', 'of the Ram'],
    s: ['knock'],
    v: p(6, 22),
    on: ['mace', 'maul', 'shield', 'great', 'spear'],
    min: 2,
    w: 3,
  },
  {
    id: 'slow',
    suf: ['of Mud', 'of Treacle'],
    s: ['slowHit'],
    v: p(8, 22),
    on: [...MELEE, 'bow', 'ring'],
    min: 5,
    w: 3,
  },
  {
    id: 'reach',
    suf: ['of the Long Arm'],
    s: ['range'],
    v: () => [2, 4],
    on: ['spear', 'great', 'maul', 'sword'],
    min: 6,
    w: 2,
  },
  {
    id: 'burn',
    suf: ['of Embers', 'of Pitch'],
    s: ['burnPct'],
    v: p(14, 45),
    on: ['wand', 'staff', 'orb', 'hands'],
    min: 6,
    w: 2,
  },
  {
    id: 'chill',
    suf: ['of Shivering'],
    s: ['chillPct'],
    v: p(14, 45),
    on: ['wand', 'staff', 'orb', 'hands'],
    min: 6,
    w: 2,
  },
  {
    id: 'area',
    pre: ['Wide', 'Spreading', 'Engulfing'],
    s: ['area'],
    v: p(6, 20),
    on: ['staff', 'orb', 'maul', 'great', 'neck', 'head'],
    min: 8,
    w: 3,
  },
  {
    id: 'cdr',
    suf: ['of the Clock', 'of the Early Hour'],
    s: ['cdr'],
    v: p(4, 11),
    on: ['head', 'neck', 'orb', 'staff', 'belt'],
    min: 8,
    w: 3,
  },
  {
    id: 'dur',
    suf: ['of Lingering', 'of the Overstayed Guest'],
    s: ['dur'],
    v: p(8, 26),
    on: ['head', 'staff', 'orb', 'belt', 'robe'],
    min: 6,
    w: 2,
  },
  {
    id: 'mind',
    pre: ['Shepherd\u2019s', 'Pack-leader\u2019s'],
    s: ['minDmg'],
    v: p(10, 36),
    on: ['staff', 'neck', 'head', 'orb', 'wand', 'hands'],
    min: 5,
    w: 3,
  },
  {
    id: 'minl',
    suf: ['of Company', 'of the Flock'],
    s: ['minLife'],
    v: p(12, 42),
    on: ['staff', 'neck', 'head', 'orb', 'belt'],
    min: 5,
    w: 2,
  },
  // defence
  {
    id: 'life',
    suf: ['of the Living', 'of the Ox', 'of the Unburied', 'of the Bear'],
    s: ['life'],
    v: f(5, 1.3, 0.012),
    on: [...ARM, ...JEW],
    min: 1,
    w: 13,
  },
  { id: 'lifeP', pre: ['Stout', 'Hale'], s: ['lifePct'], v: p(2.5, 8), on: [...CHEST, 'belt', 'neck'], min: 10, w: 3 },
  {
    id: 'mana',
    suf: ['of the Well', 'of the Cistern', 'of Deep Water'],
    s: ['mana'],
    v: f(4, 0.75),
    on: [...ARM, ...JEW, 'wand', 'staff', 'orb'],
    min: 1,
    w: 9,
  },
  {
    id: 'mreg',
    pre: ['Brooding', 'Meditative'],
    s: ['manaRegen'],
    v: p(12, 46),
    on: ['robe', 'head', 'orb', 'neck', 'ring', 'staff'],
    min: 3,
    w: 5,
  },
  {
    id: 'lreg',
    suf: ['of Mending', 'of the Newt'],
    s: ['lifeRegen'],
    v: f(0.4, 0.07, 0.001),
    on: [...CHEST, 'belt', 'ring', 'neck', 'shield'],
    min: 2,
    w: 5,
  },
  {
    id: 'arm',
    pre: ['Sturdy', 'Strong', 'Fortified', 'Unyielding'],
    s: ['armor'],
    v: f(4, 1.3, 0.01),
    on: ARM,
    min: 1,
    w: 8,
  },
  { id: 'armP', pre: ['Reinforced', 'Buttressed'], s: ['armorPct'], v: p(10, 36), on: ARM, min: 6, w: 5 },
  { id: 'block', pre: ['Warding', 'Barring'], s: ['block'], v: p(4, 13), on: ['shield'], min: 2, w: 8 },
  {
    id: 'evade',
    suf: ['of Smoke', 'of the Eel'],
    s: ['evade'],
    v: p(2, 8),
    on: ['feet', 'mail', 'head', 'ring'],
    min: 5,
    w: 4,
  },
  {
    id: 'rf',
    suf: ['of the Salamander', 'of Quenching'],
    s: ['resF'],
    v: p(8, 34),
    on: [...ARM, ...JEW],
    min: 1,
    w: 6,
    g: 'resf',
  },
  {
    id: 'rc',
    suf: ['of the Hearth', 'of Wool'],
    s: ['resC'],
    v: p(8, 34),
    on: [...ARM, ...JEW],
    min: 1,
    w: 6,
    g: 'resc',
  },
  {
    id: 'rl',
    suf: ['of the Low Ground', 'of Cork'],
    s: ['resL'],
    v: p(8, 34),
    on: [...ARM, ...JEW],
    min: 1,
    w: 6,
    g: 'resl',
  },
  {
    id: 'rp',
    suf: ['of the Taster', 'of the Mongoose'],
    s: ['resP'],
    v: p(8, 34),
    on: [...ARM, ...JEW],
    min: 1,
    w: 5,
    g: 'resp',
  },
  {
    id: 'ra',
    pre: ['Prismatic', 'Eightfold'],
    s: ['resAll'],
    v: p(4, 15),
    on: ['shield', 'neck', 'ring', 'staff', ...CHEST],
    min: 9,
    w: 3,
  },
  {
    id: 'dr',
    pre: ['Padded', 'Calloused'],
    s: ['dr'],
    v: f(0.5, 0.11),
    on: [...CHEST, 'shield', 'belt', 'hands'],
    min: 3,
    w: 4,
  },
  {
    id: 'thorns',
    suf: ['of Brambles', 'of the Hedgehog'],
    s: ['thorns'],
    v: f(2, 1.1, 0.02),
    on: ['shield', 'plate', 'mail', 'belt', 'hands'],
    min: 2,
    w: 3,
  },
  {
    id: 'stag',
    pre: ['Rooted', 'Immovable'],
    s: ['stagRes'],
    v: p(12, 42),
    on: ['belt', 'plate', 'feet', 'shield'],
    min: 4,
    w: 2,
  },
  {
    id: 'lok',
    suf: ['of the Vulture', 'of the Crow'],
    s: ['lok'],
    v: f(1, 0.3),
    on: [...WEAPONS, 'ring', 'belt'],
    min: 2,
    w: 5,
  },
  { id: 'mok', suf: ['of the Collector'], s: ['mok'], v: f(1, 0.06), on: [...WEAPONS, 'ring', 'orb'], min: 2, w: 4 },
  { id: 'loh', suf: ['of Small Mercies'], s: ['loh'], v: f(0.6, 0.09), on: [...MELEE, 'bow', 'ring'], min: 4, w: 3 },
  // attributes, utility
  {
    id: 'str',
    suf: ['of the Mule', 'of the Smith', 'of the Giant'],
    s: ['str'],
    v: f(2, 0.24),
    on: ALLG,
    min: 1,
    w: 5,
    g: 'attr',
  },
  {
    id: 'dex',
    suf: ['of the Thief', 'of the Cat', 'of the Swift'],
    s: ['dex'],
    v: f(2, 0.24),
    on: ALLG,
    min: 1,
    w: 5,
    g: 'attr',
  },
  {
    id: 'vit',
    suf: ['of the Goat', 'of the Boar', 'of the Oak'],
    s: ['vit'],
    v: f(2, 0.24),
    on: ALLG,
    min: 1,
    w: 5,
    g: 'attr',
  },
  {
    id: 'spi',
    suf: ['of the Novice', 'of the Owl', 'of the Hermit'],
    s: ['spi'],
    v: f(2, 0.24),
    on: ALLG,
    min: 1,
    w: 5,
    g: 'attr',
  },
  {
    id: 'all',
    suf: ['of the Whole Parish'],
    s: ['allAttr'],
    v: f(1, 0.11),
    on: [...JEW, 'head'],
    min: 12,
    w: 2,
    g: 'attr',
  },
  { id: 'ms', pre: ['Brisk', 'Fleet', 'Hound\u2019s'], s: ['ms'], v: p(7, 24), on: ['feet'], min: 1, w: 16 },
  { id: 'dodge', suf: ['of the Sidelong Step'], s: ['dodgeCd'], v: p(8, 26), on: ['feet', 'belt'], min: 5, w: 5 },
  {
    id: 'mf',
    pre: ['Lucky', 'Magpie\u2019s', 'Graverobber\u2019s'],
    s: ['mf'],
    v: p(8, 28),
    on: [...JEW, 'feet', 'hands', 'head', 'belt'],
    min: 3,
    w: 4,
  },
  {
    id: 'gf',
    suf: ['of Greed', 'of the Toll-keeper'],
    s: ['gf'],
    v: p(14, 60),
    on: [...JEW, 'feet', 'hands', 'belt'],
    min: 1,
    w: 4,
  },
  {
    id: 'lr',
    suf: ['of the Lantern', 'of the Beacon'],
    s: ['light'],
    v: () => [1, 3],
    on: ['head', 'neck', 'ring', 'wand', 'staff', 'mace', 'orb'],
    min: 1,
    w: 3,
  },
  {
    id: 'ember',
    pre: ['Warm', 'Glowing'],
    s: ['ember'],
    v: p(8, 34),
    on: [...JEW, 'orb', 'head', 'belt'],
    min: 5,
    w: 3,
  },
  { id: 'potion', suf: ['of the Apothecary'], s: ['potion'], v: p(10, 36), on: ['belt', 'neck'], min: 3, w: 4 },
  { id: 'xp', suf: ['of Hard Lessons'], s: ['xp'], v: p(2, 7), on: ['neck', 'ring', 'head'], min: 8, w: 1 },
  {
    id: 'skall',
    pre: ['Ordained', 'Archon\u2019s'],
    s: ['skAll'],
    v: l => (l > 40 ? [1, 2] : [1, 1]),
    on: ['neck', 'staff', 'orb', 'head', 'wand'],
    min: 20,
    w: 1.2,
    g: 'sk',
  },
  {
    id: 'sk0',
    pre: ['Disciple\u2019s', 'Master\u2019s'],
    s: ['skT0'],
    v: l => (l > 30 ? [1, 2] : [1, 1]),
    on: ['neck', 'head', 'hands', ...WEAPONS, 'orb', 'quiver'],
    min: 10,
    w: 1.4,
    g: 'sk',
  },
  {
    id: 'sk1',
    pre: ['Adept\u2019s', 'Elder\u2019s'],
    s: ['skT1'],
    v: l => (l > 30 ? [1, 2] : [1, 1]),
    on: ['neck', 'head', 'hands', ...WEAPONS, 'orb', 'shield'],
    min: 10,
    w: 1.4,
    g: 'sk',
  },
  {
    id: 'sk2',
    pre: ['Initiate\u2019s', 'Prelate\u2019s'],
    s: ['skT2'],
    v: l => (l > 30 ? [1, 2] : [1, 1]),
    on: ['neck', 'head', 'hands', ...WEAPONS, 'orb', 'feet'],
    min: 10,
    w: 1.4,
    g: 'sk',
  },
];

/** Flat stats scale with item level so that a favourite unique stays worth wearing on later Nights. */
const FLAT = new Set<string>([
  'life',
  'mana',
  'lifeRegen',
  'dmgMin',
  'dmgMax',
  'fireAdd',
  'coldAdd',
  'lightAdd',
  'poisAdd',
  'radAdd',
  'armor',
  'dr',
  'lok',
  'mok',
  'loh',
  'thorns',
  'str',
  'dex',
  'vit',
  'spi',
  'allAttr',
]);
const curve: Record<string, (l: number) => number> = {
  life: l => 5 + 1.3 * l + 0.012 * l * l,
  armor: l => 4 + 1.3 * l,
  thorns: l => 2 + 1.1 * l + 0.02 * l * l,
  mana: l => 4 + 0.75 * l,
  lok: l => 1 + 0.3 * l,
  loh: l => 0.6 + 0.09 * l,
  mok: l => 1 + 0.06 * l,
  dr: l => 0.5 + 0.11 * l,
  lifeRegen: l => 0.4 + 0.07 * l,
};
export function scaleFlat(stat: string, v: number, from: number, to: number): number {
  if (!FLAT.has(stat) || to <= from) return v;
  const c = curve[stat] ?? (/Add|dmgM/.test(stat) ? wavg : (l: number) => 2 + 0.24 * l);
  return v * (c(to) / c(from));
}

export interface UniqueDef {
  id: string;
  name: string;
  fam: Fam;
  lvl: number;
  mods: [string, number, number][];
  flavor: string;
  power?: string;
  dmg?: number;
  w?: number;
}
export const UNIQUES: UniqueDef[] = [
  {
    id: 'vesper',
    name: 'Vesper',
    fam: 'sword',
    lvl: 6,
    dmg: 1.25,
    power: 'knell',
    mods: [
      ['dmgPct', 30, 45],
      ['radAdd', 2, 3],
      ['ias', 10, 14],
    ],
    flavor: 'Rung once, at dusk. It is always dusk.',
  },
  {
    id: 'argument',
    name: 'The Parish Argument',
    fam: 'sword',
    lvl: 3,
    dmg: 1.15,
    mods: [
      ['dmgPct', 20, 35],
      ['ias', 14, 20],
      ['stunCh', 4, 7],
      ['str', 3, 5],
    ],
    flavor: 'It has been going on for some time.',
  },
  {
    id: 'oathless',
    name: 'Oathless',
    fam: 'sword',
    lvl: 27,
    dmg: 1.3,
    mods: [
      ['dmgPct', 70, 95],
      ['crit', 6, 9],
      ['ll', 3, 5],
      ['resAll', -15, -10],
      ['critDmg', 30, 45],
    ],
    flavor: 'He swore on everything he had. Then he had nothing, and was free.',
  },
  {
    id: 'shovelful',
    name: 'Second Shovelful',
    fam: 'great',
    lvl: 9,
    dmg: 1.2,
    power: 'digger',
    mods: [
      ['dmgPct', 35, 50],
      ['execute', 7, 10],
      ['str', 5, 8],
      ['undead', 30, 50],
    ],
    flavor: 'The first was for him. This one is for whoever comes looking.',
  },
  {
    id: 'disappointment',
    name: 'Mother\u2019s Disappointment',
    fam: 'great',
    lvl: 25,
    dmg: 1.25,
    mods: [
      ['dmgPct', 75, 100],
      ['ias', 14, 20],
      ['ll', 3, 5],
      ['sk:redhanded', 2, 3],
      ['sk:cleave', 2, 3],
    ],
    flavor: 'You could have been a cooper.',
  },
  {
    id: 'tongueless',
    name: 'Bell Without a Tongue',
    fam: 'maul',
    lvl: 17,
    dmg: 1.25,
    power: 'knell',
    mods: [
      ['dmgPct', 55, 75],
      ['stunCh', 10, 14],
      ['sk:executionbell', 2, 3],
      ['area', 12, 18],
    ],
    flavor: 'It says what it means.',
  },
  {
    id: 'hearse',
    name: 'Slow Hearse',
    fam: 'maul',
    lvl: 32,
    dmg: 1.55,
    mods: [
      ['dmgPct', 90, 120],
      ['ias', -18, -12],
      ['knock', 50, 50],
      ['life', 60, 80],
      ['stagRes', 60, 80],
    ],
    flavor: 'It will get there. So will you.',
  },
  {
    id: 'thurible',
    name: 'Thurible of Saint Orison',
    fam: 'mace',
    lvl: 8,
    dmg: 1.1,
    mods: [
      ['dmgPct', 25, 35],
      ['fireAdd', 3, 4],
      ['radAdd', 3, 4],
      ['sk:censer', 2, 3],
      ['light', 2, 3],
    ],
    flavor: 'Swing gently. He did not.',
  },
  {
    id: 'regent',
    name: 'Knucklebone Regent',
    fam: 'mace',
    lvl: 21,
    dmg: 1.2,
    power: 'servant',
    mods: [
      ['dmgPct', 50, 70],
      ['undead', 60, 90],
      ['minDmg', 20, 35],
      ['skT1', 1, 1],
    ],
    flavor: 'The dead make excellent subjects. They never ask what for.',
  },
  {
    id: 'kindling',
    name: 'Kindling',
    fam: 'axe',
    lvl: 5,
    dmg: 1.15,
    power: 'kindle',
    mods: [
      ['dmgPct', 20, 30],
      ['fireAdd', 3, 5],
      ['resF', 15, 25],
    ],
    flavor: 'We burned the chairs first. Then the doors.',
  },
  {
    id: 'grudge',
    name: 'Old Grudge',
    fam: 'axe',
    lvl: 29,
    dmg: 1.35,
    mods: [
      ['dmgPct', 80, 110],
      ['boss', 25, 40],
      ['physPct', 20, 30],
      ['crit', 5, 8],
    ],
    flavor: 'Nobody remembers what about.',
  },
  {
    id: 'thirteenth',
    name: 'Needle of the Thirteenth Hour',
    fam: 'dagger',
    lvl: 12,
    dmg: 1.25,
    mods: [
      ['crit', 8, 12],
      ['critDmg', 40, 60],
      ['sk:lastrites', 2, 3],
      ['ias', 10, 15],
    ],
    flavor: 'The clock struck it once. Everyone agreed not to mention it.',
  },
  {
    id: 'rat',
    name: 'What the Rat Knew',
    fam: 'dagger',
    lvl: 2,
    dmg: 1.2,
    mods: [
      ['poisAdd', 2, 3],
      ['ms', 8, 12],
      ['evade', 4, 6],
      ['mf', 15, 20],
    ],
    flavor: 'It knew where, and it knew when to leave.',
  },
  {
    id: 'cousin',
    name: 'Cousin Murder',
    fam: 'dagger',
    lvl: 26,
    dmg: 1.3,
    power: 'crows',
    mods: [
      ['dmgPct', 60, 85],
      ['lok', 6, 9],
      ['crit', 6, 9],
      ['ms', 8, 12],
    ],
    flavor: 'A small family. Close-knit. Black clothes.',
  },
  {
    id: 'snuffed',
    name: 'Snuffed Wick',
    fam: 'wand',
    lvl: 5,
    mods: [
      ['spellPct', 22, 32],
      ['light', -3, -3],
      ['cdr', 6, 9],
      ['manaRegen', 25, 40],
      ['coldPct', 12, 18],
    ],
    flavor: 'It is easier to think with it out.',
  },
  {
    id: 'pointed',
    name: 'The Finger That Pointed',
    fam: 'wand',
    lvl: 19,
    mods: [
      ['spellPct', 40, 55],
      ['lightPct', 25, 35],
      ['sk:forkedtongue', 2, 4],
      ['fcr', 12, 18],
    ],
    flavor: 'It was him. It was him. It was him. It was him.',
  },
  {
    id: 'matchgirl',
    name: 'The Match Girl\u2019s Last',
    fam: 'wand',
    lvl: 11,
    power: 'kindle',
    mods: [
      ['spellPct', 28, 38],
      ['firePct', 20, 30],
      ['burnPct', 40, 60],
      ['resC', 20, 30],
    ],
    flavor: 'In it she saw a warm room, and a table laid, and you.',
  },
  {
    id: 'wintercane',
    name: 'Winter\u2019s Walking Stick',
    fam: 'staff',
    lvl: 13,
    mods: [
      ['spellPct', 38, 52],
      ['coldPct', 22, 32],
      ['sk:longwinter', 1, 2],
      ['sk:hoarlantern', 1, 2],
      ['chillPct', 40, 60],
    ],
    flavor: 'He does not need it. He likes the sound it makes.',
  },
  {
    id: 'unspared',
    name: 'The Rod Unspared',
    fam: 'staff',
    lvl: 23,
    mods: [
      ['spellPct', 60, 80],
      ['firePct', 25, 35],
      ['sk:fallennoon', 2, 3],
      ['area', 14, 20],
      ['fcr', 10, 14],
    ],
    flavor: 'The child was, in the end, spoiled.',
  },
  {
    id: 'hollowshepherd',
    name: 'The Hollow Shepherd',
    fam: 'staff',
    lvl: 9,
    mods: [
      ['spellPct', 24, 34],
      ['minMax', 1, 1],
      ['minDmg', 25, 35],
      ['minLife', 25, 35],
      ['skT1', 1, 1],
    ],
    flavor: 'They follow him because he does not look back.',
  },
  {
    id: 'lowtide',
    name: 'Low Tide',
    fam: 'spear',
    lvl: 9,
    dmg: 1.15,
    mods: [
      ['dmgPct', 30, 45],
      ['lightAdd', 4, 6],
      ['sk:undertow', 2, 3],
      ['sk:vault', 1, 2],
      ['slowHit', 15, 20],
    ],
    flavor: 'This is the part where the water goes out, and you should run.',
  },
  {
    id: 'goodbye',
    name: 'The Long Goodbye',
    fam: 'spear',
    lvl: 25,
    dmg: 1.25,
    mods: [
      ['dmgPct', 70, 95],
      ['range', 6, 8],
      ['crit', 6, 9],
      ['ias', 12, 18],
      ['skT1', 1, 2],
    ],
    flavor: 'No, you hang up.',
  },
  {
    id: 'widow',
    name: 'The Widowmaker\u2019s Widow',
    fam: 'bow',
    lvl: 7,
    dmg: 1.12,
    mods: [
      ['dmgPct', 25, 40],
      ['sk:splitshot', 2, 3],
      ['ias', 10, 15],
      ['dex', 4, 6],
    ],
    flavor: 'She took up archery afterwards. She is better.',
  },
  {
    id: 'parliament',
    name: 'Parliament of Crows',
    fam: 'bow',
    lvl: 22,
    dmg: 1.2,
    power: 'crows',
    mods: [
      ['dmgPct', 60, 80],
      ['pierce', 35, 50],
      ['sk:erne', 2, 3],
      ['critDmg', 25, 35],
    ],
    flavor: 'The motion is carried.',
  },
  {
    id: 'horizon',
    name: 'Nobody\u2019s Coming',
    fam: 'bow',
    lvl: 31,
    dmg: 1.4,
    mods: [
      ['dmgPct', 85, 115],
      ['ias', -10, -6],
      ['physPct', 25, 35],
      ['sk:blackrain', 2, 3],
      ['projSpd', 40, 40],
    ],
    flavor: 'Lieutenant Crowe held the bridge with this. For six years.',
  },
  {
    id: 'lastdoor',
    name: 'Door of the Last House',
    fam: 'shield',
    lvl: 4,
    mods: [
      ['block', 8, 12],
      ['armorPct', 30, 45],
      ['life', 12, 18],
      ['dr', 1, 2],
    ],
    flavor: 'KNOCK LOUDLY. NOBODY HOME.',
  },
  {
    id: 'refusal',
    name: 'Saint Orison\u2019s Refusal',
    fam: 'shield',
    lvl: 18,
    mods: [
      ['block', 8, 12],
      ['resAll', 18, 26],
      ['sk:bulwark', 2, 3],
      ['radPct', 15, 25],
      ['maxRes', 2, 3],
    ],
    flavor: 'He was asked very nicely.',
  },
  {
    id: 'pool',
    name: 'The Reflecting Pool',
    fam: 'shield',
    lvl: 27,
    power: 'mirror',
    mods: [
      ['block', 6, 10],
      ['resC', 30, 40],
      ['thornsPct', 60, 90],
      ['mana', 25, 35],
    ],
    flavor: 'Something looks back. It is not on your side.',
  },
  {
    id: 'borrowed',
    name: 'Borrowed Time',
    fam: 'quiver',
    lvl: 12,
    mods: [
      ['ias', 16, 22],
      ['pierce', 25, 35],
      ['skT0', 1, 1],
      ['cdr', 6, 10],
    ],
    flavor: 'With interest.',
  },
  {
    id: 'evening',
    name: 'Jar of Evening',
    fam: 'orb',
    lvl: 13,
    mods: [
      ['spellPct', 24, 34],
      ['mana', 18, 26],
      ['skAll', 1, 1],
      ['light', -1, -1],
    ],
    flavor: 'Do not open until after.',
  },
  {
    id: 'needleeye',
    name: 'Eye of the Needle',
    fam: 'orb',
    lvl: 26,
    mods: [
      ['spellPct', 35, 45],
      ['crit', 8, 12],
      ['critDmg', 30, 45],
      ['fcr', 14, 20],
    ],
    flavor: 'A rich man got through once. In pieces.',
  },
  {
    id: 'coldcandles',
    name: 'Crown of Cold Candles',
    fam: 'head',
    lvl: 7,
    mods: [
      ['light', 3, 4],
      ['firePct', 12, 18],
      ['coldPct', 12, 18],
      ['mana', 10, 15],
      ['manaRegen', 20, 30],
    ],
    flavor: 'Lit, it gives no heat. Unlit, it gives no comfort.',
  },
  {
    id: 'unbelled',
    name: 'The Unbelled Cat',
    fam: 'head',
    lvl: 15,
    mods: [
      ['evade', 6, 9],
      ['crit', 4, 7],
      ['ms', 6, 9],
      ['skT2', 1, 1],
      ['dex', 5, 8],
    ],
    flavor: 'The mice had a meeting about it.',
  },
  {
    id: 'wimple',
    name: 'The Abbess\u2019s Wimple',
    fam: 'head',
    lvl: 8,
    power: 'servant',
    mods: [
      ['minLife', 25, 35],
      ['undead', 20, 30],
      ['spi', 5, 8],
      ['resP', 20, 30],
    ],
    flavor: 'Under it, she was smiling the whole time. She had no choice.',
  },
  {
    id: 'usedhalo',
    name: 'Halo, Slightly Used',
    fam: 'head',
    lvl: 24,
    mods: [
      ['light', 4, 5],
      ['radPct', 25, 35],
      ['resAll', 12, 18],
      ['skAll', 1, 1],
      ['ember', 20, 30],
    ],
    flavor: 'One careful owner.',
  },
  {
    id: 'burialsuit',
    name: 'Burial Suit, Nearly New',
    fam: 'mail',
    lvl: 5,
    mods: [
      ['lifeRegen', 1, 1.6],
      ['resAll', 8, 12],
      ['life', 14, 20],
      ['gf', 25, 40],
    ],
    flavor: 'The previous gentleman was hardly in it.',
  },
  {
    id: 'unanswered',
    name: 'Robe of the Unanswered',
    fam: 'robe',
    lvl: 14,
    mods: [
      ['spellPct', 22, 30],
      ['mana', 20, 28],
      ['cdr', 10, 14],
      ['manaRegen', 40, 60],
      ['skAll', 1, 1],
    ],
    flavor: 'He prayed every night for forty years. He was not upset. He just wanted to know if it was going through.',
  },
  {
    id: 'cuirass',
    name: 'Sunken Cuirass',
    fam: 'plate',
    lvl: 22,
    power: 'mirror',
    mods: [
      ['armorPct', 50, 70],
      ['life', 40, 55],
      ['resC', 30, 40],
      ['drPct', 5, 8],
    ],
    flavor: 'It floated up. Nothing should have made it float.',
  },
  {
    id: 'buttons',
    name: 'Coat of Many Buttons',
    fam: 'mail',
    lvl: 10,
    mods: [
      ['mf', 30, 40],
      ['gf', 30, 50],
      ['allAttr', 3, 5],
      ['armorPct', 20, 30],
    ],
    flavor: 'One from everybody he ever buried. He knew all their names.',
  },
  {
    id: 'noonpall',
    name: 'Pall of Noon',
    fam: 'plate',
    lvl: 30,
    power: 'longdawn',
    mods: [
      ['ember', 40, 60],
      ['radPct', 20, 30],
      ['lifePct', 8, 12],
      ['resAll', 14, 20],
      ['armorPct', 30, 45],
    ],
    flavor: 'It was draped over something bright. It never quite cooled.',
  },
  {
    id: 'regret',
    name: 'Pickpocket\u2019s Regret',
    fam: 'hands',
    lvl: 3,
    mods: [
      ['gf', 40, 60],
      ['mf', 15, 22],
      ['ias', 8, 12],
      ['dex', 3, 5],
    ],
    flavor: 'The first pocket he picked had a hand in it.',
  },
  {
    id: 'strangler',
    name: 'The Strangler\u2019s Courtesy',
    fam: 'hands',
    lvl: 16,
    mods: [
      ['critDmg', 30, 45],
      ['ias', 12, 16],
      ['execute', 5, 8],
      ['str', 4, 7],
    ],
    flavor: 'He always took his hat off.',
  },
  {
    id: 'unnamed',
    name: 'Hands of Saint Unnamed',
    fam: 'hands',
    lvl: 23,
    mods: [
      ['skAll', 1, 1],
      ['resAll', 10, 14],
      ['fcr', 12, 18],
      ['spi', 6, 10],
      ['lok', 5, 8],
    ],
    flavor: 'We know what they did. We thought it best not to write down who.',
  },
  {
    id: 'promised',
    name: 'The Rope He Was Promised',
    fam: 'belt',
    lvl: 4,
    power: 'phials',
    mods: [
      ['life', 12, 18],
      ['str', 4, 6],
      ['potion', 25, 35],
    ],
    flavor: 'Enough of it, at last.',
  },
  {
    id: 'swallowed',
    name: 'Serpent, Swallowed',
    fam: 'belt',
    lvl: 19,
    power: 'spit',
    mods: [
      ['poisPct', 20, 30],
      ['resP', 30, 40],
      ['life', 30, 40],
      ['vit', 6, 9],
    ],
    flavor: 'The trick is to go first.',
  },
  {
    id: 'wetboots',
    name: 'Wet Boots',
    fam: 'feet',
    lvl: 2,
    mods: [
      ['ms', 14, 18],
      ['resC', 15, 20],
      ['evade', 3, 5],
    ],
    flavor: 'They were dry when we buried him.',
  },
  {
    id: 'errand',
    name: 'Thunder\u2019s Errand',
    fam: 'feet',
    lvl: 13,
    power: 'thunderstep',
    mods: [
      ['ms', 16, 22],
      ['lightPct', 12, 18],
      ['dodgeCd', 15, 25],
      ['resL', 20, 30],
    ],
    flavor: 'Deliver by hand. Run.',
  },
  {
    id: 'wayround',
    name: 'The Long Way Round',
    fam: 'feet',
    lvl: 20,
    power: 'waxtrail',
    mods: [
      ['ms', 18, 24],
      ['evade', 5, 8],
      ['fireAdd', 5, 8],
      ['dodgeCd', 20, 30],
    ],
    flavor: 'There was a shorter road. It had something in it.',
  },
  {
    id: 'coffinkey',
    name: 'Coffin Key',
    fam: 'neck',
    lvl: 8,
    mods: [
      ['skAll', 1, 1],
      ['light', -1, -1],
      ['resAll', 6, 10],
      ['undead', 20, 30],
    ],
    flavor: 'The lock is on the inside. Think about that.',
  },
  {
    id: 'threesisters',
    name: 'Thread of the Three Sisters',
    fam: 'neck',
    lvl: 17,
    mods: [
      ['skT0', 1, 1],
      ['skT1', 1, 1],
      ['skT2', 1, 1],
      ['resAll', 12, 18],
      ['mana', 14, 20],
    ],
    flavor: 'One spun it. One measured it. One is looking for her scissors.',
  },
  {
    id: 'ticking',
    name: 'Locket, Still Ticking',
    fam: 'neck',
    lvl: 25,
    power: 'lastbreath',
    mods: [
      ['life', 40, 55],
      ['cdr', 8, 12],
      ['lifeRegen', 3, 5],
    ],
    flavor: 'There is no clockwork in it.',
  },
  {
    id: 'weddingband',
    name: 'Till Then',
    fam: 'ring',
    lvl: 5,
    mods: [
      ['life', 10, 15],
      ['lok', 2, 3],
      ['resAll', 5, 8],
    ],
    flavor: 'Engraved inside. The other one says the same.',
  },
  {
    id: 'hairknot',
    name: 'Knot of Hair',
    fam: 'ring',
    lvl: 11,
    mods: [
      ['crit', 4, 6],
      ['ll', 2, 3],
      ['ias', 6, 9],
      ['dex', 3, 5],
    ],
    flavor: 'Whose? It keeps growing.',
  },
  {
    id: 'sunband',
    name: 'Band of the Buried Sun',
    fam: 'ring',
    lvl: 21,
    mods: [
      ['radPct', 15, 22],
      ['firePct', 15, 22],
      ['ember', 25, 35],
      ['light', 2, 2],
      ['spellPct', 10, 15],
    ],
    flavor: 'It leaves a mark. The mark is warm.',
  },
  {
    id: 'regrets',
    name: 'Small Regrets',
    fam: 'ring',
    lvl: 14,
    mods: [
      ['mf', 25, 35],
      ['allAttr', 3, 5],
      ['mok', 2, 3],
    ],
    flavor: 'They add up.',
  },
];
export const UNIQUE = Object.fromEntries(UNIQUES.map(u => [u.id, u])) as Record<string, UniqueDef>;

export interface SetDef {
  id: string;
  name: string;
  cls: string;
  lvl: number;
  pieces: { id: string; name: string; fam: Fam; mods: [string, number, number][] }[];
  bonus: { n: number; mods: Mod[]; power?: string }[];
  flavor: string;
}
export const SETS: SetDef[] = [
  {
    id: 'fleet',
    name: 'The Drowned Fleet',
    cls: 'amazon',
    lvl: 12,
    flavor: 'Forty ships went out to look for it. Boots came back.',
    pieces: [
      {
        id: 'fleet1',
        name: 'The Fleet\u2019s Lookout',
        fam: 'head',
        mods: [
          ['crit', 4, 6],
          ['dex', 5, 8],
          ['light', 1, 2],
        ],
      },
      {
        id: 'fleet2',
        name: 'The Fleet\u2019s Netting',
        fam: 'mail',
        mods: [
          ['evade', 5, 8],
          ['life', 18, 26],
          ['resC', 18, 26],
        ],
      },
      {
        id: 'fleet3',
        name: 'The Fleet\u2019s Ropeburn',
        fam: 'hands',
        mods: [
          ['ias', 10, 14],
          ['critDmg', 18, 26],
        ],
      },
      {
        id: 'fleet4',
        name: 'The Fleet\u2019s Last Step',
        fam: 'feet',
        mods: [
          ['ms', 14, 20],
          ['evade', 3, 5],
        ],
      },
    ],
    bonus: [
      {
        n: 2,
        mods: [
          ['dmgPct', 25],
          ['ms', 6],
        ],
      },
      {
        n: 3,
        mods: [
          ['pierce', 35],
          ['lightPct', 25],
          ['ias', 10],
        ],
      },
      { n: 4, mods: [['skAll', 2]], power: 'doublemark' },
    ],
  },
  {
    id: 'weathers',
    name: 'Three Weathers',
    cls: 'sorcerer',
    lvl: 12,
    flavor: 'She could never decide what to wear.',
    pieces: [
      {
        id: 'weathers1',
        name: 'Hat for Rain',
        fam: 'head',
        mods: [
          ['mana', 14, 20],
          ['lightPct', 12, 18],
          ['manaRegen', 15, 25],
        ],
      },
      {
        id: 'weathers2',
        name: 'Coat for Snow',
        fam: 'robe',
        mods: [
          ['life', 18, 26],
          ['coldPct', 12, 18],
          ['resAll', 6, 10],
        ],
      },
      {
        id: 'weathers3',
        name: 'Medal for the Heat',
        fam: 'neck',
        mods: [
          ['firePct', 12, 18],
          ['spellPct', 10, 14],
        ],
      },
      {
        id: 'weathers4',
        name: 'Glass for the Rest',
        fam: 'orb',
        mods: [
          ['spellPct', 16, 22],
          ['fcr', 10, 14],
        ],
      },
    ],
    bonus: [
      {
        n: 2,
        mods: [
          ['fcr', 15],
          ['mana', 20],
        ],
      },
      {
        n: 3,
        mods: [
          ['spellPct', 30],
          ['manaRegen', 40],
        ],
      },
      { n: 4, mods: [['skAll', 2]], power: 'conjunct' },
    ],
  },
  {
    id: 'grandmother',
    name: 'Grandmother\u2019s Funeral Clothes',
    cls: 'barbarian',
    lvl: 12,
    flavor: 'She was buried in better.',
    pieces: [
      {
        id: 'grandmother1',
        name: 'Grandmother\u2019s Bonnet',
        fam: 'head',
        mods: [
          ['life', 18, 26],
          ['str', 5, 8],
          ['stagRes', 20, 30],
        ],
      },
      {
        id: 'grandmother2',
        name: 'Grandmother\u2019s Good Coat',
        fam: 'plate',
        mods: [
          ['armorPct', 25, 35],
          ['life', 24, 32],
          ['dr', 2, 3],
        ],
      },
      {
        id: 'grandmother3',
        name: 'Grandmother\u2019s Sash',
        fam: 'belt',
        mods: [
          ['str', 5, 8],
          ['potion', 20, 30],
          ['resAll', 6, 10],
        ],
      },
      {
        id: 'grandmother4',
        name: 'Grandmother\u2019s Slap',
        fam: 'hands',
        mods: [
          ['ias', 10, 14],
          ['physPct', 12, 18],
          ['stunCh', 4, 6],
        ],
      },
    ],
    bonus: [
      {
        n: 2,
        mods: [
          ['lifePct', 8],
          ['ll', 2],
        ],
      },
      {
        n: 3,
        mods: [
          ['physPct', 30],
          ['stagRes', 40],
        ],
      },
      { n: 4, mods: [['skAll', 2]], power: 'furyfloor' },
    ],
  },
  {
    id: 'eighth',
    name: 'Vestments of the Eighth Hour',
    cls: 'paladin',
    lvl: 12,
    flavor: 'For the service after the last service.',
    pieces: [
      {
        id: 'eighth1',
        name: 'Mitre of the Eighth Hour',
        fam: 'head',
        mods: [
          ['radPct', 12, 18],
          ['light', 2, 2],
          ['spi', 5, 8],
        ],
      },
      {
        id: 'eighth2',
        name: 'Plate of the Eighth Hour',
        fam: 'plate',
        mods: [
          ['armorPct', 20, 30],
          ['life', 20, 28],
          ['resAll', 6, 10],
        ],
      },
      {
        id: 'eighth3',
        name: 'Door of the Eighth Hour',
        fam: 'shield',
        mods: [
          ['block', 6, 9],
          ['resAll', 8, 12],
          ['thorns', 6, 10],
        ],
      },
      {
        id: 'eighth4',
        name: 'Sandals of the Eighth Hour',
        fam: 'feet',
        mods: [
          ['ms', 12, 18],
          ['mana', 10, 15],
        ],
      },
    ],
    bonus: [
      {
        n: 2,
        mods: [
          ['block', 6],
          ['radPct', 15],
        ],
      },
      {
        n: 3,
        mods: [
          ['light', 3],
          ['radPct', 20],
          ['armorPct', 25],
        ],
      },
      { n: 4, mods: [['skAll', 2]], power: 'doublerite' },
    ],
  },
  {
    id: 'greenman',
    name: 'The Green Man\u2019s Leavings',
    cls: 'druid',
    lvl: 12,
    flavor: 'He shed them in the autumn. There was no spring.',
    pieces: [
      {
        id: 'greenman1',
        name: 'The Green Man\u2019s Antlers',
        fam: 'head',
        mods: [
          ['life', 18, 26],
          ['minDmg', 14, 20],
          ['spi', 4, 7],
        ],
      },
      {
        id: 'greenman2',
        name: 'The Green Man\u2019s Bark',
        fam: 'mail',
        mods: [
          ['armorPct', 20, 30],
          ['lifeRegen', 1.5, 2.2],
          ['resP', 20, 28],
        ],
      },
      {
        id: 'greenman3',
        name: 'The Green Man\u2019s Vine',
        fam: 'belt',
        mods: [
          ['life', 18, 26],
          ['minLife', 20, 30],
          ['str', 4, 7],
        ],
      },
      {
        id: 'greenman4',
        name: 'The Green Man\u2019s Seed',
        fam: 'neck',
        mods: [
          ['resAll', 8, 12],
          ['physPct', 10, 15],
          ['lightPct', 10, 15],
        ],
      },
    ],
    bonus: [
      {
        n: 2,
        mods: [
          ['lifePct', 8],
          ['minDmg', 20],
        ],
      },
      {
        n: 3,
        mods: [
          ['allPct', 20],
          ['minMax', 1],
        ],
      },
      { n: 4, mods: [['skAll', 2]], power: 'freshskin' },
    ],
  },
  {
    id: 'tailor',
    name: 'What the Tailor Saw',
    cls: 'assassin',
    lvl: 12,
    flavor: 'He measured them all beforehand. He never said how he knew.',
    pieces: [
      {
        id: 'tailor1',
        name: 'The Tailor\u2019s Veil',
        fam: 'head',
        mods: [
          ['evade', 4, 6],
          ['crit', 4, 6],
          ['dex', 4, 7],
        ],
      },
      {
        id: 'tailor2',
        name: 'The Tailor\u2019s Fingers',
        fam: 'hands',
        mods: [
          ['ias', 10, 14],
          ['poisAdd', 4, 6],
          ['critDmg', 16, 24],
        ],
      },
      {
        id: 'tailor3',
        name: 'The Tailor\u2019s Slippers',
        fam: 'feet',
        mods: [
          ['ms', 14, 20],
          ['dodgeCd', 15, 22],
        ],
      },
      {
        id: 'tailor4',
        name: 'The Tailor\u2019s Thimble',
        fam: 'ring',
        mods: [
          ['dex', 4, 7],
          ['lok', 3, 5],
          ['crit', 2, 4],
        ],
      },
    ],
    bonus: [
      {
        n: 2,
        mods: [
          ['crit', 6],
          ['ms', 6],
        ],
      },
      {
        n: 3,
        mods: [
          ['dmgPct', 30],
          ['critDmg', 30],
        ],
      },
      { n: 4, mods: [['skAll', 2]], power: 'seventhreads' },
    ],
  },
];
export const SET = Object.fromEntries(SETS.map(s => [s.id, s])) as Record<string, SetDef>;
export const SET_PIECE: Record<string, { set: SetDef; piece: SetDef['pieces'][0] }> = {};
for (const s of SETS) for (const q of s.pieces) SET_PIECE[q.id] = { set: s, piece: q };

/** Relics: bones of saints, set into sockets. What they do depends on what you set them into. */
export interface RelicDef {
  id: string;
  name: string;
  saint: string;
  col: string;
  weapon: (g: number) => Mod[];
  armor: (g: number) => Mod[];
  shield: (g: number) => Mod[];
}
export const GRADES = ['Splintered', 'Whole', 'Gilded', 'Weeping'];
export const GRADE_LVL = [1, 14, 28, 42];
const G = (a: number, b: number, c: number, d: number) => (g: number) => [a, b, c, d][g];
export const RELICS: RelicDef[] = [
  {
    id: 'tongue',
    name: 'Tongue',
    saint: 'Saint Wilmot the Loud',
    col: '#e0602a',
    weapon: g => [['fireAdd', G(3, 8, 17, 32)(g)]],
    armor: g => [['resF', G(12, 18, 25, 33)(g)]],
    shield: g => [['firePct', G(8, 14, 20, 28)(g)]],
  },
  {
    id: 'finger',
    name: 'Finger',
    saint: 'Saint Ebba of the Ice',
    col: '#7fb4e0',
    weapon: g => [['coldAdd', G(3, 7, 15, 28)(g)]],
    armor: g => [['resC', G(12, 18, 25, 33)(g)]],
    shield: g => [['coldPct', G(8, 14, 20, 28)(g)]],
  },
  {
    id: 'eye',
    name: 'Eye',
    saint: 'Saint Cuthman Struck Twice',
    col: '#d9d27a',
    weapon: g => [['lightAdd', G(3, 8, 17, 32)(g)]],
    armor: g => [['resL', G(12, 18, 25, 33)(g)]],
    shield: g => [['lightPct', G(8, 14, 20, 28)(g)]],
  },
  {
    id: 'rib',
    name: 'Rib',
    saint: 'Saint Hob the Generous',
    col: '#b03030',
    weapon: g => [['ll', G(1.5, 2.2, 3, 4)(g)]],
    armor: g => [['life', G(10, 22, 40, 66)(g)]],
    shield: g => [['lifeRegen', G(0.6, 1.5, 3, 5)(g)]],
  },
  {
    id: 'tooth',
    name: 'Tooth',
    saint: 'Saint Aldhelm Who Bit',
    col: '#e8e0c8',
    weapon: g => [
      ['crit', G(2, 3, 4, 6)(g)],
      ['critDmg', G(6, 10, 15, 22)(g)],
    ],
    armor: g => [
      ['dex', G(3, 5, 8, 12)(g)],
      ['str', G(3, 5, 8, 12)(g)],
    ],
    shield: g => [['thorns', G(4, 12, 26, 50)(g)]],
  },
  {
    id: 'heart',
    name: 'Heart',
    saint: 'Saint Orison',
    col: '#e8c050',
    weapon: g => [['radAdd', G(3, 7, 15, 28)(g)]],
    armor: g => [['resAll', G(4, 7, 10, 14)(g)]],
    shield: g => [['radPct', G(8, 14, 20, 28)(g)]],
  },
  {
    id: 'skull',
    name: 'Skull',
    saint: 'Saint Nobody',
    col: '#9a8f7a',
    weapon: g => [['dmgPct', G(9, 15, 22, 32)(g)]],
    armor: g => [['mf', G(6, 10, 15, 22)(g)]],
    shield: g => [['spellPct', G(6, 10, 15, 22)(g)]],
  },
];
export const RELIC = Object.fromEntries(RELICS.map(r => [r.id, r])) as Record<string, RelicDef>;

/** Litanies: the eight Hours and two others. A plain item, exactly filled, in the right order. */
export interface LitanyDef {
  id: string;
  name: string;
  on: Fam[];
  seq: string[];
  mods: [string, number][];
  power?: string;
  hint: string;
}
const MW: Fam[] = ['sword', 'axe', 'mace', 'dagger', 'spear', 'great', 'maul', 'bow'];
export const LITANIES: LitanyDef[] = [
  {
    id: 'matins',
    name: 'Matins',
    on: ['head'],
    seq: ['eye', 'heart'],
    mods: [
      ['skAll', 1],
      ['manaRegen', 40],
      ['light', 2],
      ['mana', 20],
      ['fcr', 10],
    ],
    hint: 'Before light, open the eye, and then the heart.',
  },
  {
    id: 'lauds',
    name: 'Lauds',
    on: ['robe', 'mail', 'plate'],
    seq: ['heart', 'rib'],
    mods: [
      ['resAll', 22],
      ['life', 40],
      ['armorPct', 30],
      ['lifeRegen', 2],
    ],
    hint: 'Praise with the heart, and guard it with the rib.',
  },
  {
    id: 'prime',
    name: 'Prime',
    on: MW,
    seq: ['skull', 'tongue'],
    mods: [
      ['dmgPct', 70],
      ['ias', 20],
      ['fireAdd', 8],
      ['ember', 20],
    ],
    hint: 'At the first hour nobody has much to say. Say it anyway.',
  },
  {
    id: 'terce',
    name: 'Terce',
    on: ['robe', 'mail', 'plate'],
    seq: ['skull', 'eye', 'skull'],
    mods: [
      ['mf', 60],
      ['allAttr', 8],
      ['ms', 12],
      ['gf', 60],
    ],
    hint: 'An eye between two skulls sees where they kept it.',
  },
  {
    id: 'sext',
    name: 'Sext',
    on: ['wand', 'staff'],
    seq: ['tongue', 'finger', 'eye'],
    mods: [
      ['spellPct', 80],
      ['firePct', 20],
      ['coldPct', 20],
      ['lightPct', 20],
      ['fcr', 20],
      ['skAll', 1],
    ],
    hint: 'At noon speak, point, and look, in that order.',
  },
  {
    id: 'none',
    name: 'None',
    on: ['shield'],
    seq: ['tooth', 'rib', 'tooth'],
    mods: [
      ['block', 14],
      ['drPct', 10],
      ['thornsPct', 80],
      ['life', 40],
    ],
    power: 'mirror',
    hint: 'None shall pass: a rib behind two teeth.',
  },
  {
    id: 'vespers',
    name: 'Vespers',
    on: MW,
    seq: ['tooth', 'finger', 'tooth'],
    mods: [
      ['dmgPct', 110],
      ['crit', 9],
      ['critDmg', 40],
      ['slowHit', 20],
      ['ias', 15],
    ],
    hint: 'In the evening, one finger to the teeth. Hush.',
  },
  {
    id: 'compline',
    name: 'Compline',
    on: MW,
    seq: ['rib', 'skull', 'finger', 'heart'],
    mods: [
      ['dmgPct', 170],
      ['ll', 6],
      ['execute', 10],
      ['coldAdd', 20],
      ['skAll', 1],
    ],
    power: 'servant',
    hint: 'Last of all: rib, skull, finger, heart. As they are found.',
  },
  {
    id: 'theknock',
    name: 'The Knock',
    on: [...MW, 'staff'],
    seq: ['skull', 'skull', 'skull'],
    mods: [
      ['dmgPct', 90],
      ['spellPct', 50],
      ['stunCh', 8],
      ['area', 20],
    ],
    power: 'knell',
    hint: 'Three knocks. A pause. Three knocks.',
  },
  {
    id: 'dawnmass',
    name: 'Dawn Mass',
    on: ['mace', 'sword', 'staff', 'spear', 'great', 'maul'],
    seq: ['heart', 'tongue', 'heart', 'eye'],
    mods: [
      ['dmgPct', 130],
      ['spellPct', 70],
      ['radAdd', 26],
      ['radPct', 30],
      ['ember', 60],
      ['light', 3],
      ['skAll', 2],
    ],
    power: 'longdawn',
    hint: 'The service nobody has needed for twelve years.',
  },
];
export const LITANY = Object.fromEntries(LITANIES.map(l => [l.id, l])) as Record<string, LitanyDef>;

export const RARE_A = [
  'Widow\u2019s',
  'Hangman\u2019s',
  'Grave',
  'Crow',
  'Bitter',
  'Hollow',
  'Tallow',
  'Ash',
  'Raven',
  'Dusk',
  'Marrow',
  'Beggar\u2019s',
  'Moor',
  'Cold',
  'Orphan',
  'Bone',
  'Parson\u2019s',
  'Sorrow',
  'Gallows',
  'Blind',
  'Rook',
  'Winter',
  'Drowned',
  'Iron',
  'Candle',
  'Wolf',
  'Saint\u2019s',
  'Sexton\u2019s',
  'Stone',
  'Thorn',
];
export const RARE_B: Record<string, string[]> = {
  weapon: [
    'Lament',
    'Verdict',
    'Bite',
    'Song',
    'Answer',
    'Edge',
    'Promise',
    'Toll',
    'Sermon',
    'Word',
    'Tooth',
    'Mercy',
    'Errand',
    'Quarrel',
    'Thirst',
  ],
  armor: ['Hide', 'Shell', 'Wrap', 'Guard', 'Vigil', 'Skin', 'Keep', 'Ward', 'Mantle', 'Cage', 'Carapace', 'Rest'],
  jewel: ['Knot', 'Eye', 'Loop', 'Tear', 'Whisper', 'Heart', 'Coil', 'Keepsake', 'Debt', 'Star', 'Vow'],
  off: ['Ward', 'Door', 'Wall', 'Lamp', 'Refuge', 'Gate', 'Bulwark', 'Lantern', 'Watch'],
};
export const QUALITY = [
  { name: 'Common', color: '#c9c0ab' },
  { name: 'Tempered', color: '#7ea2d6' },
  { name: 'Storied', color: '#e3c65a' },
  { name: 'Hallowed', color: '#d08a3c' },
  { name: 'Vestment', color: '#7fb069' },
  { name: 'Wrought', color: '#e0793a' },
];
