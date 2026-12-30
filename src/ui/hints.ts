import type { App } from '../app';
import type { Game } from '../sim/game';
import { INV_H, INV_W, sizeOf, wearable } from '../sim/character';
import { slotsFor } from '../sim/loot';
import { MEND } from '../sim/stats';
import type { GameEvent } from '../sim/types';
import { CLASSES } from '../data/classes';
import { SKILLS } from '../data/skills';
import { keyName, withKeys } from './keys';
import { LAST, type Held, type Lesson, LESSONS } from './lessons';

/** Things worth saying once, at the moment they matter, in the words of whatever is being held. */
type Say = string | ((key: (id: string) => string, g: Game) => string);
type By = [mouse: Say, touch: Say, pad: Say];
interface Hint {
  id: string;
  when: (g: Game, a: App) => boolean;
  /** True once the player has plainly understood. */
  got?: (g: Game, a: App) => boolean;
  say: By;
}

const foe = (g: Game, r: number) =>
  g.w.active.some(
    t => !t.dead && t.team === 1 && !t.data.buried && !t.data.dormant && Math.hypot(t.x - g.u.x, t.y - g.u.y) < r,
  );
const room = (g: Game) => INV_W * INV_H - g.ch.inv.reduce((n, p) => n + sizeOf(p.it)[0] * sizeOf(p.it)[1], 0);

/** What is on the second button. */
const other = (g: Game) => (g.ch.binds[1] && SKILLS[g.ch.binds[1]] ? SKILLS[g.ch.binds[1]].name : 'your other skill');

const HINTS: Hint[] = [
  {
    id: 'walk',
    when: g => g.inTown && !g.ch.seenTips.includes('met:ysolde'),
    got: g => g.ch.seenTips.includes('met:ysolde') || !g.inTown,
    say: [
      'Click the ground to walk. Click somebody to talk to them. Start with Ysolde, by the lamp.',
      'Drag on the left to walk. Tap somebody to talk to them. Start with Ysolde, by the lamp.',
      'The left stick walks, and A talks. Start with Ysolde, by the lamp.',
    ],
  },
  {
    id: 'gate',
    when: g => g.inTown && g.ch.kills === 0 && g.tracked().length > 0,
    got: g => !g.inTown,
    say: [
      k => `The gate to the moor is down and to the right. ${k('overlay')} lays the map over the ground.`,
      'The gate to the moor is down and to the right. Tap the round map to see all of it.',
      'The gate to the moor is down and to the right. The round map shows the way.',
    ],
  },
  {
    id: 'phial',
    when: g => !g.inTown && g.ch.red > 0 && g.u.hp < g.u.maxHp * 0.5,
    got: g => g.u.hp > g.u.maxHp * 0.8,
    say: [
      k =>
        `The sun is your life, and it is going down. ${k('red')} drinks a red phial. Agnes fills them again, in town.`,
      'The sun is your life, and it is going down. Tap the red phial to drink. Agnes fills it again, in town.',
      'The sun is your life, and it is going down. Left on the D-pad drinks a red phial. Agnes fills them again, in town.',
    ],
  },
  {
    id: 'moon',
    when: g => !g.inTown && g.ch.blue > 0 && g.u.mp < g.u.maxMp * 0.35,
    got: g => g.u.mp > g.u.maxMp * 0.6,
    say: [
      k =>
        `The moon is your mana, and it is on the wane. It comes back by itself, or ${k('blue')} drinks a blue phial.`,
      'The moon is your mana, and it is on the wane. It comes back by itself, or tap the blue phial to drink.',
      'The moon is your mana, and it is on the wane. It comes back by itself, or right on the D-pad drinks a blue phial.',
    ],
  },
  {
    id: 'strike',
    when: g => !g.inTown && foe(g, 8.5),
    got: g => g.ch.kills > 1,
    say: [
      (_, g) => `Click on an enemy to strike, and hold to keep at it. The right button is ${other(g)}.`,
      (_, g) => `Hold the large arch to strike whoever is nearest. A small one is ${other(g)}: drag off it to aim.`,
      (_, g) => `Hold A to strike whoever is nearest. X is ${other(g)}.`,
    ],
  },
  {
    id: 'dodge',
    when: (g, a) => !g.inTown && a.set.seen.includes('strike') && g.u.hp < g.u.maxHp * 0.82 && foe(g, 5),
    got: g => (g.u.cds.dodge ?? 0) > g.w.time,
    say: [
      k => `${k('dodge')} steps aside. Nothing can touch you while you do it.`,
      'The winged boot steps aside. Nothing can touch you while you do it.',
      'B steps aside. Nothing can touch you while you do it.',
    ],
  },
  {
    id: 'mend',
    when: g =>
      !g.inTown && !foe(g, 10) && g.u.hp < g.u.maxHp * 0.75 && g.w.time - (g.u.data.fought ?? -99) >= MEND.after,
    got: g => g.u.hp > g.u.maxHp * 0.95,
    say: [
      'Nobody is after you, and your wounds are closing by themselves. Keep the phials for when somebody is.',
      'Nobody is after you, and your wounds are closing by themselves. Keep the phials for when somebody is.',
      'Nobody is after you, and your wounds are closing by themselves. Keep the phials for when somebody is.',
    ],
  },
  {
    id: 'take',
    when: g => g.w.items.some(i => i.item && Math.hypot(i.x - g.u.x, i.y - g.u.y) < 7),
    got: g => g.ch.inv.length > 0,
    say: [
      'Walk over things to pick them up. Click a name to fetch one you put down.',
      'Walk over things to pick them up. Tap a name to fetch one you put down.',
      'Walk over things to pick them up. LB takes one you put down.',
    ],
  },
  {
    id: 'wear',
    when: g =>
      !foe(g, 9) &&
      g.ch.inv.some(
        p => p.it.fresh && !p.it.relic && p.it.req <= g.ch.lvl && slotsFor(p.it).some(q => !wearable(g.ch, p.it, q)),
      ),
    got: (_, a) => a.ui.isOpen('inv'),
    say: [
      k => `${k('inv')} opens your bag. Right-click a thing to wear it.`,
      'The sack opens your bag. Tap a thing in it to wear it.',
      'Start opens your bag. A shows what you can do with a thing.',
    ],
  },
  {
    id: 'grow',
    when: g => !foe(g, 9) && g.ch.ap + g.ch.sp > 0,
    got: (_, a) => a.ui.isOpen('char') || a.ui.isOpen('skill'),
    say: [
      k => `You have learned something. ${k('skill')} spends it on skills, ${k('char')} on yourself.`,
      'You have learned something. Spend it with the two marked buttons.',
      'You have learned something. Press the left stick for skills, the right for yourself.',
    ],
  },
  {
    id: 'dawn',
    when: g => !g.inTown && g.ch.ember >= 100,
    got: g => g.w.dawn > 0,
    say: [
      k => `The sun is full. ${k('dawn')} lets it out, and it is day for ten seconds.`,
      'The sun is full. Tap it, and it is day for ten seconds.',
      'The sun is full. Up on the D-pad lets it out, and it is day for ten seconds.',
    ],
  },
  {
    id: 'bell',
    when: g =>
      !g.inTown &&
      g.w.objs.some(o => o.kind === 'waypoint' && Math.hypot(o.x - g.u.x, o.y - g.u.y) < 7) &&
      !g.ch.wps.includes(g.zone.id),
    got: g => g.ch.wps.includes(g.zone.id),
    say: [
      'Ring a road bell once, and any other bell will bring you back to it.',
      'Ring a road bell once, and any other bell will bring you back to it.',
      'Ring a road bell once, and any other bell will bring you back to it.',
    ],
  },
  {
    id: 'home',
    when: g => !g.inTown && !foe(g, 10) && (g.ch.red === 0 || room(g) < 9),
    got: g => g.inTown || !!g.portal,
    say: [
      k => `${k('portal')} knocks a door home. It stays open until you come back through it.`,
      'The door in the corner goes home. It stays open until you come back through it.',
      'Down on the D-pad knocks a door home. It stays open until you come back through it.',
    ],
  },
  {
    id: 'relic',
    when: g => !foe(g, 9) && g.ch.inv.some(p => p.it.relic),
    say: [
      'That is a relic. It goes in a socket, and Dunstan can drill one.',
      'That is a relic. It goes in a socket, and Dunstan can drill one.',
      'That is a relic. It goes in a socket, and Dunstan can drill one.',
    ],
  },
];

/** What keeps somebody alive is said before what makes them good at it. */
const FIRST = ['phial', 'strike', 'dodge'];
const TEACH = 20,
  PRAISE = 7;

export class Hints {
  private on: Hint | null = null;
  /** The lesson being given, and whether it has been learned and only the last word is still up. */
  private lesson: Lesson | null = null;
  private praised = false;
  private left = 0;
  private wait = 2.5;
  constructor(private app: App) {}
  reset() {
    this.on = this.lesson = null;
    this.wait = 2.5;
    this.app.ui.hud.tip('');
  }
  /** Something has happened out there. If it is what a lesson was about, it has been learned, told or not. */
  event(e: GameEvent) {
    const a = this.app,
      g = a.g;
    if (!g || !a.set.hints || g.ch.lvl > LAST || (e.t !== 'hit' && e.t !== 'conj' && e.t !== 'cut')) return;
    // while one thing is being said the next can wait for its turn, or for the next time it happens
    if (this.on) return;
    if (this.lesson) {
      if (!this.praised && this.lesson.done(g, e)) this.learned(this.lesson, e);
      return;
    }
    // the event itself has to be the deed: what merely happens to be so has taught nobody anything
    for (const q of LESSONS)
      if (q.cls === g.ch.cls && !this.known(q) && q.done(g, e) && !q.done(g, null)) return this.learned(q, e);
  }
  private known(q: Lesson) {
    return this.app.set.seen.includes(q.id);
  }
  private see(id: string) {
    const s = this.app.set.seen;
    if (s.includes(id)) return;
    this.app.set.seen = [...s, id];
    this.app.keepSettings();
  }
  private get by(): Held {
    return this.app.input.pad ? 2 : this.app.compact ? 1 : 0;
  }
  /** Under the name of the rule it belongs to, so that the word on the class page is met again here. */
  private rule(q: Lesson, text: string) {
    this.app.ui.hud.tip(text, q.about ? SKILLS[q.about].name : CLASSES[q.cls].rule.name);
  }
  private learned(q: Lesson, e: GameEvent | null) {
    this.see(q.id);
    const well = q.well(this.app.g!, e);
    if (!well) return this.drop(1.5);
    this.on = null;
    this.lesson = q;
    this.praised = true;
    this.left = PRAISE;
    this.rule(q, well);
    this.app.audio.ui('tip');
  }
  update(dt: number) {
    const a = this.app,
      g = a.g!;
    if (g.dead || a.ui.modal || g.boss || !a.set.hints) {
      if (this.on || this.lesson) this.drop(1);
      return;
    }
    if (this.on || this.lesson) {
      a.ui.hud.hint.classList.toggle('under', a.ui.anyOpen);
      // what cannot be read does not run out
      if (!a.ui.hud.covered) this.left -= dt;
      const q = this.lesson;
      if (q && !this.praised && q.done(g, null)) return this.learned(q, null);
      if (q && this.left <= 0) this.see(q.id); // once is enough, heeded or not
      if (this.left <= 0 || this.on?.got?.(g, a)) this.drop(q || this.on?.id === 'strike' ? 1.5 : 3.5);
      return;
    }
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.4;
    // not on top of a page, and not while the name of the place is still up
    if (a.ui.anyOpen || a.ui.hud.titled) return;
    const say = (q: Hint) => {
      if (a.set.seen.includes(q.id) || !q.when(g, a)) return false;
      this.see(q.id);
      // somebody who already does it does not need telling
      if (q.got?.(g, a)) return false;
      this.on = q;
      this.left = 11;
      const s = q.say[this.by];
      a.ui.hud.tip(typeof s === 'string' ? withKeys(a.set, s) : s(id => keyName(a.set, id), g));
      a.audio.ui('tip');
      return true;
    };
    if (
      HINTS.filter(q => FIRST.includes(q.id)).some(say) ||
      this.teach(g) ||
      HINTS.filter(q => !FIRST.includes(q.id)).some(say)
    )
      return;
  }
  private teach(g: Game): boolean {
    const a = this.app;
    // how to strike comes first
    if (g.ch.lvl > LAST || (!a.set.seen.includes('strike') && g.ch.kills === 0)) return false;
    const q = LESSONS.find(q => q.cls === g.ch.cls && !this.known(q) && q.when(g));
    if (!q) return false;
    if (q.done(g, null)) {
      this.learned(q, null);
      return true;
    }
    this.lesson = q;
    this.praised = false;
    this.left = TEACH;
    this.rule(q, q.say(g, a.set, this.by));
    a.audio.ui('tip');
    return true;
  }
  private drop(wait: number) {
    this.on = this.lesson = null;
    this.wait = wait;
    this.app.ui.hud.tip('');
  }
}
