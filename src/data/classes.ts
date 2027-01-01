import type { Fam } from './items';
export type ClassId = 'amazon' | 'sorcerer' | 'barbarian' | 'paladin' | 'druid' | 'assassin';
export interface ClassDef {
  id: ClassId;
  name: string;
  title: string;
  str: number;
  dex: number;
  vit: number;
  spi: number;
  lifeL: number;
  manaL: number;
  speed: number;
  start: { fam: Fam; off?: Fam; skill: string };
  rule: { name: string; text: string };
  blurb: string;
  color: string;
  voice: string;
}
/** What each Thread an assassin holds is worth, in percent, when somebody swings at them. */
export const SLIP = 6;
/** What each mark an amazon has put on somebody takes off their blows against her, in percent. */
export const SHY = 7;
/** What every Thread an assassin cuts gives back, in percent of full Life. */
export const MEND = 1.5;
/** What an amazon gets back for a kill that had all five marks on it, in percent of full Life. */
export const FEAST = 5;
/** What a barbarian with all of his Fury does not feel of a blow, in percent; with half of it, half of that. */
export const HIDE = 18;
/** The share of every blow a sorcerer pays for in mana, as long as there is any, in percent. */
export const TOLL = 25;
export const CLASSES: Record<ClassId, ClassDef> = {
  amazon: {
    id: 'amazon',
    name: 'Amazon',
    title: 'of the Drowned Fleet',
    str: 20,
    dex: 26,
    vit: 26,
    spi: 15,
    lifeL: 6.7,
    manaL: 1.5,
    speed: 5.5,
    color: '#5fb0a8',
    voice: 'f',
    start: { fam: 'bow', skill: 'splitshot' },
    rule: {
      name: 'Quarry',
      text: `Every hit marks your prey, up to five times. Each mark raises your critical chance against it and takes ${SHY}% off its blows against you. Killing a fully marked target gives back Life and mana, and quickens you.`,
    },
    blurb: 'Her fleet sailed east to find out where the morning had gone. She walked home along the bottom.',
  },
  sorcerer: {
    id: 'sorcerer',
    name: 'Sorcerer',
    title: 'Third Assistant Astronomer',
    str: 12,
    dex: 18,
    vit: 20,
    spi: 34,
    lifeL: 5.8,
    manaL: 2.8,
    speed: 5.2,
    color: '#8f7fd8',
    voice: 'f',
    start: { fam: 'wand', skill: 'cinderbolt' },
    rule: {
      name: 'Conjunction',
      text: `Strike a target with a second element and the first reacts. Fire and cold Scald. Cold and lightning Shatter. Fire and lightning Flash over and leap to others. ${TOLL}% of every blow is paid for with mana, while there is any.`,
    },
    blurb: 'She filed the report about the sun a week before it fell. Nobody had read it. She has kept the receipt.',
  },
  barbarian: {
    id: 'barbarian',
    name: 'Barbarian',
    title: 'of Nine Grandmothers',
    str: 30,
    dex: 18,
    vit: 26,
    spi: 10,
    lifeL: 7.6,
    manaL: 1,
    speed: 5.4,
    color: '#c4553a',
    voice: 'm',
    start: { fam: 'great', skill: 'cleave' },
    rule: {
      name: 'Fury',
      text: 'Every blow given or taken builds Fury, up to 100. Fury makes you faster, hit harder and feel less of theirs, and some skills spend it. It cools when nobody is trying to kill you.',
    },
    blurb: 'In the north the winter is long and the dead are family. He came south to ask who woke them.',
  },
  paladin: {
    id: 'paladin',
    name: 'Paladin',
    title: 'of the Order of Hours',
    str: 25,
    dex: 16,
    vit: 24,
    spi: 20,
    lifeL: 6.2,
    manaL: 1.6,
    speed: 5.2,
    color: '#d9b04a',
    voice: 'm',
    start: { fam: 'mace', off: 'shield', skill: 'litany' },
    rule: {
      name: 'Rites',
      text: 'One Rite burns around you at a time, as wide as your own light. When you change Rites the last one lingers for a while at half strength.',
    },
    blurb: 'Last ringer of the last bell. The vow was to serve until the final hour. Nobody specified which.',
  },
  druid: {
    id: 'druid',
    name: 'Druid',
    title: 'of the Weeping Weald',
    str: 21,
    dex: 16,
    vit: 23,
    spi: 24,
    lifeL: 6,
    manaL: 2,
    speed: 5.3,
    color: '#7d9a4a',
    voice: 'm',
    start: { fam: 'staff', skill: 'landslip' },
    rule: {
      name: 'Skins',
      text: 'Wolf and bear skills change your shape as you use them, and weather brings you back. Every change leaves you in Fresh Skin: more damage for a few seconds.',
    },
    blurb: 'The forest stopped growing when the light went. He did not. He tries not to think about that.',
  },
  assassin: {
    id: 'assassin',
    name: 'Assassin',
    title: 'late of the Tailors\u2019 Guild',
    str: 18,
    dex: 28,
    vit: 21,
    spi: 17,
    lifeL: 6.8,
    manaL: 1.7,
    speed: 5.7,
    color: '#a34a78',
    voice: 'f',
    start: { fam: 'dagger', skill: 'twinfangs' },
    rule: {
      name: 'Threads',
      text: `Some skills stitch Threads, up to five. Finishers cut every Thread at once, and hit harder and win back a little Life and mana for each one. Each Thread you hold is also ${SLIP}% to slip a blow.`,
    },
    blurb:
      'She was paid to kill a man who turned out to be dead already. She is a professional. She came to finish the job.',
  },
};
export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];
