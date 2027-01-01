import type { Char } from '../sim/character';
import { BOSS_LINES, NPCS, NpcId, QUEST } from './quests';

/** Something the player found out, kept in the journal. Found once; read as often as they like. */
export interface Clue {
  title: string;
  text: string;
  act: 1 | 2 | 3;
  /** Where it was found, as a zone id. */
  zone?: string;
  /** Who said it, if somebody did. */
  who?: NpcId;
}
/** Kept by id in the save, so an id is never reused; the words behind it may be sharpened at any time. */
export const CLUES: Record<string, Clue> = {
  plot: {
    act: 1,
    zone: 'moor',
    title: 'A plot, kept',
    text: 'WILL TANSY, CARTER. Not in yet. The Abbess has him till morning.',
  },
  bed: {
    act: 1,
    zone: 'ossuary1',
    title: 'A bed, made up',
    text: 'WILL TANSY, CARTER. Comfortable. Broth on Thursdays. Asked again if he could go. Told him, not before morning.',
  },
  marrow: {
    act: 1,
    zone: 'ossuary2',
    title: 'Why she kept them',
    text: 'She told the dying they need not go before morning. Then there was no morning. When the nail came out they went, all of them, at once.',
  },
  tansy: {
    act: 1,
    zone: 'lanthorn',
    who: 'pell',
    title: 'Pell\u2019s practice grave',
    text: 'WILL TANSY, CARTER. It was not morning. We did not like to say.',
  },
  rule: {
    act: 2,
    zone: 'abbey1',
    title: 'A rule for the choir',
    text: 'Breathe in turn. Never together. If we all stop at once there is a gap, and it gets in.',
  },
  knocks: {
    act: 2,
    zone: 'abbey2',
    title: 'Three, and a rest',
    text: 'The lamps dip three times, and rest, and dip three times. The water does it too. The choir was singing so as not to notice.',
  },
  slate: {
    act: 3,
    zone: 'shaft2',
    title: 'A squire\u2019s slate',
    text: 'Tied a cloth over his eyes. It shines through. Two cloths. My hands. I can see the bones in them.',
  },
  pats: {
    act: 3,
    zone: 'lanthorn',
    who: 'pell',
    title: 'Three pats',
    text: 'He patted every grave three times when it was filled. A month after the big one, he said it was patting back. Pell told him it was the pipes.',
  },
  hand: {
    act: 3,
    zone: 'barrow2',
    title: 'The Sexton\u2019s hand',
    text: 'He was not guarding the grave. He was patting it, three pats, to get it off to sleep. Then he stopped, and three knocks came back.',
  },
  dawn: {
    act: 3,
    zone: 'lanthorn',
    title: 'A small dawn',
    text: 'It went in the lamp, and for a few minutes there was a morning. It was lopsided, and it reached as far as the wall. Then it yawned, and it was dark again. It will want time, and quiet. Under the place where it was buried the hole goes on down.',
  },
};

/** The little of a hero that the story looks at. */
export type Told = Pick<Char, 'quests' | 'night' | 'nights' | 'seenTips' | 'clues' | 'said' | 'dawns'>;
const stage = (c: Told, q: string) => c.quests[q]?.s ?? 0;
export const done = (c: Told, q: string) => stage(c, q) >= 2;
export const paid = (c: Told, q: string) => stage(c, q) === 3;
/** The small sun is inside the hero's coat and has not been handed over. */
export const carrying = (c: Told) => stage(c, 'buriedsun') === 2;
/** It has been done in front of the hero this Night, on the way in (sim/scenes.ts). */
const seen = (c: Told, id: string) => c.seenTips.includes('cue:' + id);
/** How many mornings Lanthorn has had. Heroes from before this was counted are credited with the Nights they have finished. */
export const mornings = (c: Told) =>
  Math.max(c.dawns ?? 0, c.nights - (carrying(c) && c.nights === c.night + 1 ? 1 : 0));
export const nails = (c: Told) => ['mothermarrow', 'cantorhollin', 'siraurel'].filter(q => paid(c, q)).length;

/** Something that stands in Lanthorn while a scene is, or is not, in force. */
export interface Piece {
  kind: 'scene' | 'epitaph' | 'lamp';
  model: string;
  x: number;
  y: number;
  a?: number;
  r?: number;
  scale?: number;
  state?: 0 | 1;
  name?: string;
  clue?: string;
  light?: [number, number, number, number];
}
export interface Scene {
  id: string;
  act: 1 | 2 | 3;
  zone: string;
  name: string;
  /** In plain words, for people. The same table is printed in docs/STORY.md. */
  trigger: string;
  needs: string;
  fallback: string;
  shows: string;
  again: string;
  /** Journal entry it leaves behind. */
  clue?: string;
  /** Whether it is in force. This is the only place that decides it: the town, the talk and the lamps all ask here. */
  when: (c: Told) => boolean;
  /** What stands in town while it is in force, and what stands there until then. */
  set?: Piece[];
  unset?: Piece[];
  /** Said by a neighbour, once, before anything else. */
  say?: { who: NpcId; lines: string[] };
  /** Happens in front of the hero on the dawn walk, when they come this near. Each place is chosen so that the thing is in the picture; on a tall phone the window is only just in it, at the top. */
  cue?: { x: number; y: number; r: number; who: string; npc?: NpcId; line: string };
}

const LAMP: [number, number, number, number] = [2.1, 1.15, 0.45, 8.5];
const PIT = { x: 22.7, y: 33.6 },
  PIT2 = { x: 24.9, y: 32 },
  GATE = { x: 48, y: 34.8 };
export const SCENES: Scene[] = [
  {
    id: 'frost',
    act: 1,
    zone: 'moor',
    name: 'Where the frost stops',
    clue: 'plot',
    trigger: 'Walking the moor road',
    needs: 'None',
    when: () => true,
    fallback: 'Pell says it when the errand is given, and again when asked. The errand can be done without noticing',
    shows:
      'Rime on the whole moor, and a bare green circle round Wormsill that lies across the road. Beside the road, a grave dug and paid for, with nobody in it',
    again: 'Always there. The stone can be read again; the journal keeps it once',
  },
  {
    id: 'ward',
    act: 1,
    zone: 'ossuary1',
    name: 'The Abbess\u2019s ward',
    clue: 'bed',
    trigger: 'Reaching the last room of the Ossuary',
    needs: 'None. The plot on the moor makes the name mean something',
    when: c => !done(c, 'mothermarrow'),
    fallback:
      'Ysolde says what the Abbess promised when she gives the errand; the Abbess says it herself; the journal says it when she is dead',
    shows: 'Beds along the wall beside the stairs, one with a candle and the name from the moor',
    again: 'Until the nail is out. After that the beds are empty and the candle is out',
  },
  {
    id: 'marrow',
    act: 1,
    zone: 'ossuary2',
    name: 'Not before morning',
    clue: 'marrow',
    trigger: 'Mother Marrow dies',
    needs: 'None. It counts even if nobody asked for it',
    when: c => done(c, 'mothermarrow'),
    fallback: 'Always seen: the entry is written when she falls',
    shows: 'She asks if it is morning',
    again: 'Her words every time, the entry once',
  },
  {
    id: 'tansy',
    act: 1,
    zone: 'lanthorn',
    name: 'Pell\u2019s practice grave',
    clue: 'tansy',
    trigger: 'The next time the hero is in Lanthorn',
    needs: 'Mother Marrow dead, handed in or not',
    when: c => done(c, 'mothermarrow'),
    fallback: 'Pell explains who it is, for whoever read neither the stone nor the bed',
    shows: 'The practice grave beside Pell is filled in and has a name on it. A new one is begun next to it',
    again: 'Stays for the rest of the Night. Pell says it once',
    unset: [
      { kind: 'scene', model: 'digmoundo', ...PIT, r: 1 },
      { kind: 'scene', model: 'planks1', ...PIT2, a: 0.4, r: 0.8 },
      { kind: 'scene', model: 'spade1', x: PIT2.x + 0.3, y: PIT2.y - 0.7, a: 0.9, r: 0.3 },
    ],
    set: [
      { kind: 'scene', model: 'digmound', ...PIT, r: 1 },
      {
        kind: 'epitaph',
        model: 'grave1',
        x: PIT.x,
        y: PIT.y - 1.5,
        r: 0.45,
        scale: 1.1,
        name: 'A new stone',
        clue: 'tansy',
      },
      { kind: 'scene', model: 'candles1', x: PIT.x - 0.8, y: PIT.y - 1.1, r: 0.2, light: [1.5, 0.85, 0.36, 4.5] },
      { kind: 'scene', model: 'digmoundo', ...PIT2, r: 1 },
    ],
    say: {
      who: 'pell',
      lines: [
        'When you took the nail out of her they all went. Down there. All at once, like a breath.',
        'I\u2019ve done one so far. Will Tansy. He had a plot on the moor, but it\u2019s warm there, he wouldn\u2019t have stayed in it. So he\u2019s got mine. I\u2019ve started another.',
      ],
    },
  },
  {
    id: 'farwall',
    act: 1,
    zone: 'lanthorn',
    name: 'The far wall',
    trigger: 'A nail is put beside the great lamp',
    needs: 'Each of the three nails handed to Ysolde',
    when: c => nails(c) > 0,
    fallback: 'Nothing to miss: it happens as she says it',
    shows: 'The great lamp reaches further with every nail',
    again: 'Stays for the rest of the Night',
  },
  {
    id: 'hush',
    act: 2,
    zone: 'abbey1',
    name: 'The choir takes a breath',
    clue: 'rule',
    trigger: 'Being in the Abbey while Cantor Hollin sings',
    needs: 'None',
    when: c => !done(c, 'cantorhollin'),
    fallback: 'Hollin stops once in the fight, for the same three beats, and shouts for more noise',
    shows:
      'Now and then every lamp dips three times, faintly, and three rings go out over the standing water. A page of rules for the choir lies on the way in',
    again: 'About twice a minute, for as long as he sings',
  },
  {
    id: 'knocks',
    act: 2,
    zone: 'abbey2',
    name: 'Three, and a rest',
    clue: 'knocks',
    trigger: 'Cantor Hollin falls silent',
    needs: 'Cantor Hollin dead, handed in or not',
    when: c => done(c, 'cantorhollin'),
    fallback: 'He says to look at the lamps; the entry is written after the first three; Ysolde says it again in town',
    shows:
      'Three slow dips of every lamp and three rings over the water, a rest, and again. The great lamp in Lanthorn has it too, very faintly',
    again: 'Every few seconds in both floors of the Abbey, until the sun is lifted',
  },
  {
    id: 'brighter',
    act: 3,
    zone: 'shaft1',
    name: 'Lighter as you go down',
    trigger: 'Going down',
    needs: 'None',
    when: () => true,
    fallback: 'Nothing to miss',
    shows:
      'Four floors, each brighter and yellower than the last. The lamps on the last road to Sir Aurel have been put out, because nobody needs them',
    again: 'Always',
  },
  {
    id: 'gilt',
    act: 3,
    zone: 'shaft2',
    name: 'What the light did to him',
    clue: 'slate',
    trigger: 'Coming up to Sir Aurel',
    needs: 'None',
    when: c => !done(c, 'siraurel'),
    fallback: 'He is seen before he turns round: hands over his eyes, and the light coming through them',
    shows: 'Gold running down the road to him. A slate left by his squire. Sir Aurel with his hands over his eyes',
    again: 'Until he is dead',
  },
  {
    id: 'pats',
    act: 3,
    zone: 'lanthorn',
    name: 'What Pell never said',
    clue: 'pats',
    trigger: 'Pell gives the last errand but one',
    needs: 'Sir Aurel dead',
    when: c => !!c.said?.includes('offer:sexton'),
    fallback: 'Whoever goes down without asking meets the Sexton doing it, and the journal keeps his hand instead',
    shows: 'Nothing changes. It is the first time anybody says that the Sexton knew',
    again: 'Once',
  },
  {
    id: 'hand',
    act: 3,
    zone: 'barrow2',
    name: 'Three pats',
    clue: 'hand',
    trigger: 'Meeting the Sexton',
    needs: 'None',
    when: c => !done(c, 'sexton'),
    fallback: 'Always seen: he is at it when he is found, twice in the fight, and at the end',
    shows:
      'He kneels with a hand on the grave and pats it. Twice in the fight he stops with the spade halfway up and listens. When he falls there are three pats, a rest, and three knocks from below',
    again: 'Every time he is fought',
  },
  {
    id: 'gatelamp',
    act: 3,
    zone: 'lanthorn',
    name: 'A lamp put out',
    clue: 'dawn',
    trigger: 'Walking in at the gate with the small sun',
    needs: 'The Buried Sun laid to rest',
    when: c => paid(c, 'buriedsun') || seen(c, 'gatelamp'),
    fallback: 'Whoever comes home another way finds it out once the sun is in Ysolde\u2019s lamp',
    shows: 'Captain Harrow has the lamp by the gate put out, because it is morning',
    again: 'Out until another Night is asked for',
    unset: [{ kind: 'lamp', model: 'lamppost1', ...GATE, r: 0.3, light: LAMP }],
    set: [{ kind: 'lamp', model: 'lamppost1', ...GATE, r: 0.3, state: 1 }],
    cue: { x: 48, y: 32.4, r: 1.9, who: 'Maud Harrow', npc: 'maud', line: 'Put that lamp out. It is morning.' },
  },
  {
    id: 'shutter',
    act: 3,
    zone: 'lanthorn',
    name: 'A shutter opened',
    trigger: 'Walking in at the gate with the small sun',
    needs: 'The Buried Sun laid to rest',
    when: c => mornings(c) > 0 || paid(c, 'buriedsun') || seen(c, 'shutter'),
    fallback: 'As the lamp',
    shows: 'The shutters on the gate cottage open. They have been closed for twelve years',
    again: 'Stays open for good, whatever Night it is',
    unset: [{ kind: 'scene', model: 'shutter1', x: 50.22, y: 27.76, r: 1.3 }],
    set: [{ kind: 'scene', model: 'shutter1', x: 50.22, y: 27.76, r: 1.3, state: 1, light: [2.2, 1.35, 0.6, 5] }],
    cue: {
      x: 50.5,
      y: 32.4,
      r: 1.6,
      who: 'Somebody indoors',
      line: 'There is a street out there. It has been there the whole time.',
    },
  },
];
export const SCENE = Object.fromEntries(SCENES.map(s => [s.id, s])) as Record<string, Scene>;

// ------------------------------------------------------------------ the knocking
/** Seconds between the beats: the sound is recorded to the same measure. */
export const BEATS = [0, 0.44, 0.88];
export interface Knock {
  /** Seconds since the first of the three. */
  t: number;
  /** Seconds from one three to the next. */
  every: number;
  /** How plainly it shows, 0 to 1. */
  k: number;
}
/** How the three knocks come through in a place, or null where they do not. */
export function knocking(zone: string, c: Told): Omit<Knock, 't'> | null {
  if (done(c, 'buriedsun')) return null;
  const quiet = done(c, 'cantorhollin');
  if (zone === 'abbey1' || zone === 'abbey2') return quiet ? { every: 7, k: 1 } : { every: 28, k: 0.4 };
  if (zone === 'lanthorn') return quiet ? { every: 40, k: 0.3 } : null;
  if (zone === 'barrow1') return { every: 16, k: 0.6 };
  if (zone === 'barrow2') return { every: 10, k: 0.8 };
  return null;
}
/** How far down the lamps are at this moment: 0 as usual, 1 as low as they go. Each beat falls quickly and comes back slowly; `calm` rounds it off. */
export function dip(n: Knock, calm = false): number {
  let v = 0;
  for (const b of BEATS) {
    const t = (n.t - b * (calm ? 1.7 : 1)) / (calm ? 0.75 : 0.42);
    if (t > 0 && t < 1)
      v = Math.max(v, calm ? Math.sin(t * Math.PI) ** 2 * 0.6 : t < 0.16 ? t / 0.16 : (1 - (t - 0.16) / 0.84) ** 1.6);
  }
  return v * n.k;
}
/** How far each of the three rings has gone, 0 to 1, or less than 0 if it has not started or has died away. */
export const rings = (n: Knock, life = 2.6): number[] =>
  BEATS.map(b => {
    const t = (n.t - b) / life;
    return t > 0 && t < 1 ? t : -1;
  });

// ------------------------------------------------------------------ what was said
const KEEP = 90;
/** Remember that a thing was said. Newest last; the oldest are let go. */
export function note(c: Told, id: string) {
  const l = (c.said ??= []);
  if (l.includes(id) || !spoken(id)) return;
  l.push(id);
  if (l.length > KEEP) l.splice(0, l.length - KEEP);
}
/** The words behind an id: `first:npc`, `gossip:npc:n`, `offer:quest`, `thanks:quest`, `after:quest`, `scene:id`, `boss:id`. */
function spoken(id: string): { who: string; text: string } | null {
  const [k, a, n] = id.split(':'),
    q = QUEST[a],
    by = (npc: NpcId, l?: string[]) => (l?.length ? { who: NPCS[npc].name, text: l.join(' ') } : null);
  if (k === 'first') return NPCS[a as NpcId] ? by(a as NpcId, NPCS[a as NpcId].first) : null;
  if (k === 'gossip') {
    const g = NPCS[a as NpcId]?.gossip[+n];
    return g ? by(a as NpcId, [g[1]]) : null;
  }
  if (k === 'offer' || k === 'thanks') return q ? by(q.giver, q[k]) : null;
  if (k === 'after') return q?.after ? by(q.giver, [q.after]) : null;
  if (k === 'scene') {
    const s = SCENE[a]?.say;
    return s ? by(s.who, s.lines) : null;
  }
  if (k === 'boss') {
    const b = BOSS_LINES[a];
    return b ? { who: b.name, text: [...b.wake, ...b.die].join(' ') } : null;
  }
  return null;
}
/** Everything a hero has been told, oldest first, for the journal. Ids that no longer mean anything are passed over. */
export const heard = (c: Told): { who: string; text: string }[] => (c.said ?? []).map(spoken).filter(x => !!x);

/** What this neighbour has to say first, if something has happened that they have not spoken of yet. */
export const saying = (c: Told, who: NpcId): Scene | undefined =>
  SCENES.find(s => s.say?.who === who && s.when(c) && !c.seenTips.includes('told:' + s.id));
/** How somebody introduces themselves, which for Pell depends on who is in the grave. */
export function first(c: Told, who: NpcId): string[] {
  if (who !== 'pell' || !done(c, 'mothermarrow')) return NPCS[who].first;
  return [
    'Sorry. I\u2019m nearly done. This one\u2019s practice. That one was, till yesterday.',
    'I\u2019m Pell. I was learning to be a gravedigger. Then he went down the big one and there was nobody to tell me when I\u2019d finished learning.',
  ];
}

/** The table as it is printed in docs/STORY.md. A test keeps the two the same. */
export function storyTable(): string {
  const cell = (s: string) => s.replace(/\|/g, '/');
  return [
    '| Scene | Where | Trigger | Needs | If the evidence was missed | What changes | Journal | Again |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...SCENES.map(
      s =>
        '| ' +
        [
          `${s.name} (\`${s.id}\`)`,
          s.zone,
          s.trigger,
          s.needs,
          s.fallback,
          s.shows,
          s.clue ? CLUES[s.clue].title : '\u2013',
          s.again,
        ]
          .map(cell)
          .join(' | ') +
        ' |',
    ),
  ].join('\n');
}
