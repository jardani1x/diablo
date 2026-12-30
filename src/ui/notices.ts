import type { QuestDef } from '../data/quests';
import type { QuestState } from '../sim/character';
import type { Unit } from '../sim/types';

/** What is said, when, and in how few words. No page in here: hud.ts puts it on the screen, the journal reads the log. */

// ------------------------------------------------------------ is there a fight on
export interface Field {
  u: Pick<Unit, 'x' | 'y' | 'dead'>;
  boss: Pick<Unit, 'dead'> | null;
  inTown: boolean;
  w: { active: Unit[] };
}
/** How far off somebody who has noticed you still counts. */
const REACH = 13;
/** Somebody is coming for the hero, or already here. Reads the simulation and never touches it. */
export function pressed(g: Field): boolean {
  if (g.inTown || g.u.dead) return false;
  if (g.boss && !g.boss.dead) return true;
  for (const t of g.w.active) {
    if (t.dead || t.team !== 1 || !t.aggro || t.data.dormant || t.data.buried) continue;
    if (Math.hypot(t.x - g.u.x, t.y - g.u.y) < REACH) return true;
  }
  return false;
}
/** A fight begins at once and is over a moment after the last of them, so that nothing flickers between two of a pack. */
export class Fray {
  on = false;
  private left = 0;
  constructor(private calmAfter = 2.4) {}
  update(dt: number, now: boolean): boolean {
    if (now) this.left = this.calmAfter;
    else this.left = Math.max(0, this.left - dt);
    return (this.on = this.left > 0);
  }
  reset() {
    this.on = false;
    this.left = 0;
  }
}

// ------------------------------------------------------------ what is asked of you
export interface Goal {
  id: string;
  name: string;
  /** The whole of it, for when there is time to read. */
  text: string;
  /** What follows the name on the one short line. */
  short: string;
  ready: boolean;
  /** How far along, in words, or nothing. */
  tally: string;
}
type Look = (id: string) => QuestState;
type Names = { place: (zone: string) => string; who: (npc: string) => string };

const SHORT = 30;
export function goal(q: QuestDef, s: QuestState, here: string, n: Names): Goal {
  const ready = s.s === 2;
  const tally = ready
    ? ''
    : q.count > 1
      ? `${Math.max(0, s.n)} of ${q.count}`
      : q.count === 0 && s.n > 0 && here === q.zone
        ? `${s.n} ${q.unit ?? 'left'}`
        : '';
  const back = `Go back to ${n.who(q.giver)}`;
  const short = ready ? back : tally || (here === q.zone && q.goal.length <= SHORT ? q.goal : n.place(q.zone));
  return { id: q.id, name: q.name, text: ready ? back : q.goal, short, ready, tally };
}
/** Everything asked of you, the pinned one first. A pin on something finished or not begun counts for nothing. */
export function goals(open: readonly QuestDef[], look: Look, pin: string | undefined, here: string, n: Names): Goal[] {
  const l = open.map(q => goal(q, look(q.id), here, n));
  const i = l.findIndex(q => q.id === pin);
  if (i > 0) l.unshift(...l.splice(i, 1));
  return l;
}
/** The one line there is room for in a fight. A bell that is ringing comes before anything promised to anybody. */
export function oneLine(l: readonly Goal[], bell: number): { name: string; short: string; ready: boolean } | null {
  if (bell > 0) return { name: 'The bell', short: `Hold for ${Math.ceil(bell)} seconds`, ready: false };
  return l[0] ? { name: l[0].name, short: l[0].short, ready: l[0].ready } : null;
}
/** The next one along, for a key or a button that goes round them. */
export function nextPin(open: readonly { id: string }[], pin: string | undefined, step = 1): string | undefined {
  if (!open.length) return undefined;
  const i = Math.max(
    0,
    open.findIndex(q => q.id === pin),
  );
  return open[(i + step + open.length) % open.length].id;
}

// ------------------------------------------------------------ what is said in passing
export interface Note {
  id: number;
  s: string;
  /** Its colour, and its weight: see `urgent`. */
  k: string;
  /** Seconds it still has on the screen. */
  left: number;
  /** Said this many times over. */
  n: number;
}
export interface Logged {
  s: string;
  k: string;
  n: number;
  /** Hours of dark the hero had seen by then, and where it was. */
  at: number;
  where: string;
}
/** What has to be read now, even with something's hand round your ankle. Everything else keeps until it lets go. */
export const urgent = (k: string) => k === 'bad' || k === 'warn' || k === 'now';
/** What somebody has only this moment asked for is no use to them afterwards. */
const ANSWER = /^Shrine of /;
/** Said again within this long, it was heard the first time. The bag goes on being full for as long as you stand there. */
const DEAF: [RegExp, number][] = [
  [/bag is full/, 90],
  [/cannot carry another/, 30],
  [/ is immune to /, 60],
  [/^Not enough mana|phials left$/, 6],
];
const deaf = (s: string) => DEAF.find(([r]) => r.test(s))?.[1] ?? 0;
const RANK = (k: string) => (k === 'q3' || k === 'q4' || k === 'q6' ? 3 : k === 'level' ? 2 : k === 'gold' ? 1 : 0);

interface Haul {
  gold: number;
  red: number;
  blue: number;
  things: { s: string; k: string }[];
  left: number;
  id: number;
}
const empty = (): Haul => ({ gold: 0, red: 0, blue: 0, things: [], left: 0, id: 0 });
/** "Gold +35", "3 things": everything picked up in one go, on one line. */
export function haul(h: Pick<Haul, 'gold' | 'red' | 'blue' | 'things'>): { s: string; k: string } | null {
  const p: string[] = [];
  if (h.gold) p.push(`Gold +${h.gold.toLocaleString('en-GB')}`);
  const vial = (n: number, c: string) => (n === 1 ? `a ${c} phial` : `${n} ${c} phials`);
  if (h.red) p.push(vial(h.red, 'red'));
  if (h.blue) p.push(vial(h.blue, 'blue'));
  if (h.things.length === 1) p.push(h.things[0].s);
  else if (h.things.length) p.push(`${h.things.length} things`);
  if (!p.length) return null;
  const s = p.join(', ');
  return {
    s: s.charAt(0).toUpperCase() + s.slice(1),
    k: p.length === 1 && h.things.length === 1 ? h.things[0].k : 'haul',
  };
}

/** How long a line stays: long enough to be read twice. */
const stay = (s: string) => 2.6 + s.length * 0.03;
export class Notices {
  /** On the screen, oldest first. */
  shown: Note[] = [];
  /** Kept for after the fight. */
  waiting: { s: string; k: string }[] = [];
  /** Everything that was said, newest first, for the journal. */
  log: Logged[] = [];
  /** How many lines there is room for. */
  max = 3;
  /** Goes up whenever `shown` is not what it was. */
  rev = 0;
  fighting = false;
  private ids = 0;
  private t = 0;
  private gap = 0;
  private bag = empty();
  private heard = new Map<string, number>();
  constructor(private stamp: () => { at: number; where: string } = () => ({ at: 0, where: '' })) {}

  add(s: string, k = '') {
    if (!s) return;
    if (ANSWER.test(s)) k = 'now';
    const d = deaf(s),
      last = this.heard.get(s);
    if (d && last !== undefined && this.t - last < d) return;
    this.heard.set(s, this.t);
    // the same words again: the line that is there already speaks for both
    const o = this.shown.find(n => n.s === s);
    if (o) {
      o.left = Math.max(o.left, stay(s));
      o.n++;
      if (this.log[0]?.s === s) this.log[0].n++;
      return;
    }
    if (!urgent(k) && this.fighting) {
      if (!this.waiting.some(q => q.s === s)) this.waiting.push({ s, k });
      return;
    }
    this.put(s, k);
  }
  /** Something came to hand. Whatever comes within the same few seconds goes on the same line. */
  take(o: { gold?: number; phial?: 'life' | 'mana'; s?: string; k?: string }) {
    // what is hallowed is worth a line of its own
    if (o.s && RANK(o.k ?? '') >= 3) return this.add(o.s, o.k);
    // what was said before the fight began has been read: what comes now is a line of its own, for afterwards
    if (this.fighting && this.bag.id) {
      const l = haul(this.bag);
      if (l) this.write(l.s, l.k);
      this.bag = empty();
    }
    const h = this.bag;
    if (o.gold) h.gold += o.gold;
    if (o.phial) h[o.phial === 'life' ? 'red' : 'blue']++;
    if (o.s) h.things.push({ s: o.s, k: o.k ?? '' });
    h.left = 2.8;
    if (!this.fighting) this.pour();
  }
  private pour() {
    const h = this.bag,
      l = haul(h);
    if (!l) return;
    const n = this.shown.find(q => q.id === h.id);
    if (n) {
      n.s = l.s;
      n.k = l.k;
      n.left = h.left;
      this.rev++;
    } else h.id = this.put(l.s, l.k, false, h.left);
  }
  private put(s: string, k: string, write = true, left = stay(s)): number {
    const id = ++this.ids;
    this.shown.push({ id, s, k, left, n: 1 });
    // somebody has to make room: the oldest that can wait, and if none can, the oldest
    while (this.shown.length > this.max)
      this.shown.splice(
        Math.max(
          0,
          this.shown.findIndex(n => !urgent(n.k)),
        ),
        1,
      );
    if (write) this.write(s, k);
    this.rev++;
    return id;
  }
  private write(s: string, k: string) {
    this.log.unshift({ s, k, n: 1, ...this.stamp() });
    if (this.log.length > 80) this.log.length = 80;
  }

  update(dt: number, fighting: boolean) {
    this.t += dt;
    this.fighting = fighting;
    const n = this.shown.length;
    for (const q of this.shown) q.left -= dt;
    this.shown = this.shown.filter(q => q.left > 0);
    if (this.shown.length !== n) this.rev++;
    const h = this.bag;
    if (h.left > 0 && !fighting) {
      if (!h.id) this.pour();
      if ((h.left -= dt) <= 0) {
        const l = haul(h);
        if (l) this.write(l.s, l.k);
        this.bag = empty();
      }
    }
    this.gap = Math.max(0, this.gap - dt);
    if (fighting || !this.waiting.length || this.gap > 0 || this.shown.length >= this.max) return;
    // more than can be read: the best of it, and the rest is in the journal
    if (this.waiting.length > 4) {
      const l = this.waiting,
        keep = l
          .map((q, i) => ({ q, i }))
          .sort((a, b) => RANK(b.q.k) - RANK(a.q.k) || a.i - b.i)
          .slice(0, 3)
          .sort((a, b) => a.i - b.i)
          .map(e => e.q);
      const rest = l.filter(q => !keep.includes(q));
      for (const q of rest) this.write(q.s, q.k);
      this.waiting = [...keep, { s: `${rest.length} more in the journal`, k: 'more' }];
    }
    const q = this.waiting.shift()!;
    if (q.k === 'more') this.put(q.s, '', false);
    else this.put(q.s, q.k);
    this.gap = 0.5;
  }
  reset() {
    this.shown = [];
    this.waiting = [];
    this.log = [];
    this.bag = empty();
    this.heard.clear();
    this.fighting = false;
    this.rev++;
  }
}
