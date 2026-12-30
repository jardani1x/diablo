import type { ClassId } from '../data/classes';
import { SKILLS } from '../data/skills';
import { riteRadius } from '../data/skills/paladin';
import type { Settings } from '../save';
import type { Game } from '../sim/game';
import type { GameEvent, Unit } from '../sim/types';
import { keyName } from './keys';

/**
 * The one rule of each class, taught in the first fights with whatever is there to be fought. A lesson says what to do,
 * waits until the simulation shows that it was done, and says what that was. It never stops the world and never asks twice.
 * Nothing here draws: hints.ts shows the words, tests/classes.test.ts plays them through.
 */

/** Who is holding what: 0 mouse and keys, 1 touch, 2 pad. */
export type Held = 0 | 1 | 2;
export interface Lesson {
  id: string;
  cls: ClassId;
  /** The skill it is about, if it comes before the rule itself. */
  about?: string;
  /** A good moment to say it. */
  when(g: Game): boolean;
  /** It has been done. Asked with every event, and once a frame with none. */
  done(g: Game, e: GameEvent | null): boolean;
  say(g: Game, set: Settings, by: Held): string;
  well(g: Game, e: GameEvent | null): string;
}

/** Past this level somebody has been this hero for a while, and knows. */
export const LAST = 10;

const PAD = ['A', 'X', 'Y', 'RB', 'RT', 'LT'];
/** A skill, and how to use it as things are bound now: "Cleave (right button)". */
export function named(g: Game, set: Pick<Settings, 'keys' | 'cast'>, by: Held, id: string): string {
  const i = g.ch.binds.indexOf(id),
    n = SKILLS[id].name;
  if (i < 0 || by === 1) return n;
  if (by === 2) return `${n} (${PAD[i]})`;
  return `${n} (${i === 0 ? 'left button' : i === 1 ? 'right button' : keyName(set, 'skill' + i) + (set.cast === 'select' ? ', then the right button' : '')})`;
}
const spend = (set: Settings, by: Held) =>
  by === 0
    ? `press ${keyName(set, 'skill')}`
    : by === 1
      ? 'the marked button opens your skills'
      : 'press the left stick';

export const foes = (g: Game, r: number): Unit[] =>
  g.w.active.filter(
    t => !t.dead && t.team === 1 && !t.data.buried && !t.data.dormant && Math.hypot(t.x - g.u.x, t.y - g.u.y) < r,
  );
const near = (g: Game, r: number) => !g.inTown && foes(g, r).length > 0;
const calm = (g: Game) => !near(g, 9);
const has = (g: Game, id: string) => (g.ch.skills[id] ?? 0) > 0;
const mine = (g: Game, e: GameEvent | null) => e?.t === 'hit' && e.src === g.u.id && !e.dot;
const buff = (u: Unit, id: string) => u.buffs.find(b => b.id === id);
/** Fire, cold and lightning: how many of the three this sorcerer can throw. */
export const elements = (g: Game) =>
  [0, 1, 2].filter(t =>
    Object.keys(g.ch.skills).some(id => has(g, id) && SKILLS[id]?.tree === t && !SKILLS[id].passive),
  );
const shaped = (g: Game) =>
  Object.keys(g.ch.skills).filter(id => has(g, id) && (SKILLS[id]?.form === 'wolf' || SKILLS[id]?.form === 'bear'));
/** The Assassin's finishers, in the order they are bound. */
export const FINISH = ['fanofknives', 'lastrites'];
export const finisher = (g: Game) => g.ch.binds.find((b): b is string => !!b && FINISH.includes(b) && has(g, b));
/** The marked one to look at: the one with the most marks, and of those the freshest. */
export const quarry = (g: Game): { u: Unit; n: number; t: number; crit: number } | null => {
  let best: { u: Unit; n: number; t: number; crit: number } | null = null;
  for (const u of g.w.active) {
    const b = !u.dead && u.team === 1 ? buff(u, 'quarry') : undefined;
    if (b && (!best || b.stacks > best.n || (b.stacks === best.n && b.t > best.t)))
      best = { u, n: b.stacks, t: b.t, crit: b.stacks * (b.data?.crit ?? 4) };
  }
  return best;
};
/** The Rites that work on them. The other two are for you, and for whoever stands with you. */
export const AGAINST = ['riteembers', 'ritepenance', 'ritenoon'];
/** Who stands where the Rite reaches. */
export const inside = (g: Game) => foes(g, riteRadius(g.u)).filter(t => g.w.sees(g.u.x, g.u.y, t.x, t.y));

/** What each meeting of two elements does. */
export const MEETS: Record<string, string> = {
  scald: 'Scald: fire and cold make steam. It hurts and slows everybody close by.',
  shatter: 'Shatter: cold and lightning. A sure critical blow, and splinters for the rest.',
  flash: 'Flash: fire and lightning. It leaps from one to as many as four others.',
};

export const LESSONS: Lesson[] = [
  // ---- Amazon
  {
    id: 'amazon:marks',
    cls: 'amazon',
    when: g => near(g, 11),
    done: g => (quarry(g)?.n ?? 0) >= 3,
    say: () =>
      'Stay on one of them. Every hit hangs an eye over it, five at most, and every eye makes the next hit likelier to go deep.',
    well: () => 'Three eyes on one of them: that is your Quarry. Leave it alone for six seconds and they close.',
  },
  {
    id: 'amazon:hunt',
    cls: 'amazon',
    when: g => near(g, 11) && (quarry(g)?.n ?? 0) >= 2,
    done: g => !!buff(g.u, 'fedhunter'),
    say: () => 'Five eyes, and then the kill. That gives back mana, and speed for a few seconds.',
    well: () => 'The Hunt. Some mana back, and three seconds of speed to reach the next one.',
  },
  // ---- Sorcerer
  {
    id: 'sorcerer:burn',
    cls: 'sorcerer',
    about: 'cinderbolt',
    when: g => near(g, 13) && has(g, 'cinderbolt'),
    done: g => foes(g, 20).some(t => buff(t, 'burn')),
    say: (g, s, by) =>
      `${named(g, s, by, 'cinderbolt')} bursts, and leaves them burning. Keep away from them while they do.`,
    well: g =>
      elements(g).length > 1
        ? `Burning. Now hit the same one with ${elements(g).includes(1) ? 'cold' : 'lightning'}.`
        : 'Burning. A second element on top of it reacts. The first skill point comes at level 2.',
  },
  {
    id: 'sorcerer:second',
    cls: 'sorcerer',
    when: g => g.ch.sp > 0 && elements(g).length === 1 && calm(g),
    done: g => elements(g).length > 1,
    say: (_, s, by) =>
      `You have a point to spend: ${spend(s, by)}. Rimeshard is cold and Static is lightning. Either one reacts with fire.`,
    well: () => 'Two elements. Set one of them burning, then hit the same one with the other.',
  },
  {
    id: 'sorcerer:react',
    cls: 'sorcerer',
    when: g => elements(g).length > 1 && near(g, 12),
    done: (_, e) => e?.t === 'conj',
    say: () => 'One element first, then another on the same target while the first still clings to it.',
    well: (_, e) => MEETS[e?.k as string] ?? MEETS.scald,
  },
  // ---- Barbarian
  {
    id: 'barbarian:fury',
    cls: 'barbarian',
    when: g => near(g, 7),
    done: g => (g.u.data.fury ?? 0) >= 25,
    say: (g, s, by) =>
      `Get in among them. ${named(g, s, by, 'cleave')} hits everybody in front of you, and every blow, theirs too, adds Fury.`,
    well: () => 'That is Fury, in the bar with the number. The more there is, the faster and harder you swing.',
  },
  {
    id: 'barbarian:cool',
    cls: 'barbarian',
    when: g => (g.u.data.fury ?? 0) >= 12 && (g.u.data.combatT ?? 0) <= 0,
    done: g => (g.u.data.combatT ?? 0) > 0 || (g.u.data.fury ?? 0) < 3,
    say: () =>
      'Fury cools once four seconds have gone by without a blow. Carry it over to the next ones while it is hot.',
    well: () => '',
  },
  // ---- Paladin
  {
    id: 'paladin:ground',
    cls: 'paladin',
    about: 'litany',
    when: g => near(g, 8) && !g.u.data.rite,
    done: (g, e) => mine(g, e) && e!.sk === 'litany',
    say: (g, s, by) =>
      `Stand still and let them come to you. ${named(g, s, by, 'litany')} is three strikes in one go, and the shield stops some of theirs.`,
    well: g =>
      g.ch.lvl > 1
        ? 'Good ground. A Rite would work on everybody who walks into it.'
        : 'Good ground. At level 2 you can learn a Rite, which works on everybody who walks into it.',
  },
  {
    id: 'paladin:rite',
    cls: 'paladin',
    when: g => g.ch.sp > 0 && !g.u.data.rite && calm(g),
    done: g => !!g.u.data.rite,
    say: (_, s, by) =>
      `You have a point to spend: ${spend(s, by)}. The Rite of Embers burns whoever stands in your light, blow or no blow.`,
    well: () => 'It is lit. The ring on the ground shows how far it reaches, and more light makes it wider.',
  },
  {
    id: 'paladin:ring',
    cls: 'paladin',
    when: g => AGAINST.includes(g.u.data.rite) && near(g, 13),
    done: g => AGAINST.includes(g.u.data.rite) && inside(g).length > 0,
    say: () =>
      'The ring on the ground is your Rite. It moves with you, and only what is inside it counts. Stand so that they are.',
    well: g =>
      g.u.data.rite === 'riteembers'
        ? 'Inside, and burning. You need not even swing.'
        : 'Inside. That is where the Rite has hold of them.',
  },
  {
    id: 'paladin:linger',
    cls: 'paladin',
    when: g => !!g.u.data.glow && g.u.data.glow.t < 1e6,
    done: g => !g.u.data.glow,
    say: () => 'The Rite you left is not gone yet. The dotted ring is what lingers: half strength, for six seconds.',
    well: () => '',
  },
  // ---- Druid
  {
    id: 'druid:hill',
    cls: 'druid',
    about: 'landslip',
    when: g => near(g, 11) && has(g, 'landslip'),
    done: (g, e) => mine(g, e) && e!.sk === 'landslip',
    say: (g, s, by) =>
      `${named(g, s, by, 'landslip')} sends a boulder through all of them and knocks them aside. Wait until they stand in a line.`,
    well: g =>
      shaped(g).length
        ? 'Room to change shape in.'
        : 'That makes room. At level 2 you can learn Rend, and use the room as a wolf.',
  },
  {
    id: 'druid:learn',
    cls: 'druid',
    when: g => g.ch.sp > 0 && !shaped(g).length && calm(g),
    done: g => shaped(g).length > 0,
    say: (_, s, by) =>
      `You have a point to spend: ${spend(s, by)}. Rend is a wolf\u2019s skill, and using it makes you one.`,
    well: () => 'Every change of shape leaves you in Fresh Skin: 20% more damage for five seconds.',
  },
  {
    id: 'druid:fresh',
    cls: 'druid',
    when: g => shaped(g).length > 0 && near(g, 7),
    done: (g, e) => mine(g, e) && g.u.form !== 'human' && !!g.u.form && !!buff(g.u, 'freshskin'),
    say: (g, s, by) =>
      `${named(g, s, by, shaped(g)[0])} changes you, and the change is worth 20% more damage for five seconds. Strike while it lasts.`,
    well: () => 'That blow was struck in Fresh Skin. Landslip changes you back, and changing back counts too.',
  },
  // ---- Assassin
  {
    id: 'assassin:thread',
    cls: 'assassin',
    when: g => near(g, 6) && has(g, 'twinfangs'),
    done: g => (g.u.data.threads ?? 0) >= 3,
    say: (g, s, by) =>
      `${named(g, s, by, 'twinfangs')} cuts twice. Each time the second cut lands you have a Thread. Get three.`,
    well: g =>
      `Three Threads, and each makes you 3% harder to hit. They hold for nine seconds.${finisher(g) ? '' : ' From level 4 a finisher can spend them.'}`,
  },
  {
    id: 'assassin:cut',
    cls: 'assassin',
    when: g => !!finisher(g) && (g.u.data.threads ?? 0) >= 2 && near(g, 6),
    done: (_, e) => e?.t === 'cut',
    say: (g, s, by) =>
      `${named(g, s, by, finisher(g)!)} spends every Thread at once, and is worth ${finisher(g) === 'fanofknives' ? 'three more knives' : '38% more damage'} for each. Save up, then choose.`,
    well: (_, e) => `${e?.n ?? 'All'} spent, with a little mana back for each. Start again from nothing.`,
  },
];
