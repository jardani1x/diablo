import type { App } from '../app';
import type { Game } from '../sim/game';
import { INV_H, INV_W, sizeOf, wearable } from '../sim/character';
import { slotsFor } from '../sim/loot';
import { withKeys } from './keys';

/** Things worth saying once, at the moment they matter, in the words of whatever is being held. */
type By = [mouse: string, touch: string, pad: string];
interface Hint {
  id: string;
  when: (g: Game, a: App) => boolean;
  /** True once the player has plainly understood. */
  got?: (g: Game, a: App) => boolean;
  say: By;
}

const foe = (g: Game, r: number) => g.w.active.some(t => !t.dead && t.team === 1 && !t.data.buried && !t.data.dormant && Math.hypot(t.x - g.u.x, t.y - g.u.y) < r);
const room = (g: Game) => INV_W * INV_H - g.ch.inv.reduce((n, p) => n + sizeOf(p.it)[0] * sizeOf(p.it)[1], 0);

const HINTS: Hint[] = [
  {
    id: 'walk',
    when: g => g.inTown && !g.ch.seenTips.includes('met:ysolde'),
    got: g => g.ch.seenTips.includes('met:ysolde') || !g.inTown,
    say: ['Click the ground to walk. Click somebody to talk to them. Start with Ysolde, by the lamp.', 'Drag on the left to walk. Tap somebody to talk to them. Start with Ysolde, by the lamp.', 'The left stick walks, and A talks. Start with Ysolde, by the lamp.'],
  },
  {
    id: 'gate',
    when: g => g.inTown && g.ch.kills === 0 && g.tracked().length > 0,
    got: g => !g.inTown,
    say: ['The gate to the moor is down and to the right. [overlay] lays the map over the ground.', 'The gate to the moor is down and to the right. Tap the round map to see all of it.', 'The gate to the moor is down and to the right. The round map shows the way.'],
  },
  {
    id: 'phial',
    when: g => !g.inTown && g.ch.red > 0 && g.u.hp < g.u.maxHp * 0.5,
    got: g => g.u.hp > g.u.maxHp * 0.8,
    say: ['[red] drinks a red phial. Agnes fills them again, in town.', 'Tap the red phial to drink. Agnes fills it again, in town.', 'Left on the D-pad drinks a red phial. Agnes fills them again, in town.'],
  },
  {
    id: 'strike',
    when: g => !g.inTown && foe(g, 8.5),
    got: g => g.ch.kills > 4,
    say: ['Click on them, and hold to keep striking. The right button is your other skill.', 'Hold the large arch to strike. Drag off a small one to aim it.', 'Hold A to strike. X is your other skill.'],
  },
  {
    id: 'dodge',
    when: (g, a) => !g.inTown && a.set.seen.includes('strike') && g.u.hp < g.u.maxHp * 0.82 && foe(g, 5),
    got: g => (g.u.cds.dodge ?? 0) > g.w.time,
    say: ['[dodge] steps aside. Nothing can touch you while you do it.', 'The winged boot steps aside. Nothing can touch you while you do it.', 'B steps aside. Nothing can touch you while you do it.'],
  },
  {
    id: 'take',
    when: g => g.w.items.some(i => i.item && Math.hypot(i.x - g.u.x, i.y - g.u.y) < 7),
    got: g => g.ch.inv.length > 0,
    say: ['Walk over things to pick them up. Click a name to fetch one you put down.', 'Walk over things to pick them up. Tap a name to fetch one you put down.', 'Walk over things to pick them up. LB takes one you put down.'],
  },
  {
    id: 'wear',
    when: g => !foe(g, 9) && g.ch.inv.some(p => p.it.fresh && !p.it.relic && p.it.req <= g.ch.lvl && slotsFor(p.it).some(q => !wearable(g.ch, p.it, q))),
    got: (_, a) => a.ui.isOpen('inv'),
    say: ['[inv] opens your bag. Right-click a thing to wear it.', 'The sack opens your bag. Tap a thing in it to wear it.', 'Start opens your bag. A shows what you can do with a thing.'],
  },
  {
    id: 'grow',
    when: g => !foe(g, 9) && g.ch.ap + g.ch.sp > 0,
    got: (_, a) => a.ui.isOpen('char') || a.ui.isOpen('skill'),
    say: ['You have learned something. [skill] spends it on skills, [char] on yourself.', 'You have learned something. Spend it with the two marked buttons.', 'You have learned something. Press the left stick for skills, the right for yourself.'],
  },
  {
    id: 'dawn',
    when: g => !g.inTown && g.ch.ember >= 100,
    got: g => g.w.dawn > 0,
    say: ['The sun is full. [dawn] lets it out, and it is day for ten seconds.', 'The sun is full. Tap it, and it is day for ten seconds.', 'The sun is full. Up on the D-pad lets it out, and it is day for ten seconds.'],
  },
  {
    id: 'bell',
    when: g => !g.inTown && g.w.objs.some(o => o.kind === 'waypoint' && Math.hypot(o.x - g.u.x, o.y - g.u.y) < 7) && !g.ch.wps.includes(g.zone.id),
    got: g => g.ch.wps.includes(g.zone.id),
    say: ['Ring a road bell once, and any other bell will bring you back to it.', 'Ring a road bell once, and any other bell will bring you back to it.', 'Ring a road bell once, and any other bell will bring you back to it.'],
  },
  {
    id: 'home',
    when: g => !g.inTown && !foe(g, 10) && (g.ch.red === 0 || room(g) < 9),
    got: g => g.inTown || !!g.portal,
    say: ['[portal] knocks a door home. It stays open until you come back through it.', 'The door in the corner goes home. It stays open until you come back through it.', 'Down on the D-pad knocks a door home. It stays open until you come back through it.'],
  },
  {
    id: 'relic',
    when: g => !foe(g, 9) && g.ch.inv.some(p => p.it.relic),
    say: ['That is a relic. It goes in a socket, and Dunstan can drill one.', 'That is a relic. It goes in a socket, and Dunstan can drill one.', 'That is a relic. It goes in a socket, and Dunstan can drill one.'],
  },
];

export class Hints {
  private on: Hint | null = null;
  private left = 0;
  private wait = 2.5;
  constructor(private app: App) {}
  reset() {
    this.on = null;
    this.wait = 2.5;
    this.app.ui.hud.tip('');
  }
  update(dt: number) {
    const a = this.app, g = a.g!;
    if (g.dead || a.ui.modal || g.boss) {
      if (this.on) this.drop(1);
      return;
    }
    if (this.on) {
      a.ui.hud.hint.classList.toggle('under', a.ui.anyOpen);
      this.left -= dt;
      if (this.left <= 0 || this.on.got?.(g, a)) this.drop(3.5);
      return;
    }
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.4;
    // not on top of a page, and not while the name of the place is still up
    if (a.ui.anyOpen || a.ui.hud.titled) return;
    const s = a.set.seen;
    for (const q of HINTS) {
      if (s.includes(q.id) || !q.when(g, a)) continue;
      a.set.seen = [...s, q.id];
      a.keepSettings();
      // somebody who already does it does not need telling
      if (q.got?.(g, a)) continue;
      this.on = q;
      this.left = 11;
      a.ui.hud.tip(withKeys(a.set, q.say[a.input.pad ? 2 : a.compact ? 1 : 0]));
      a.audio.ui('tip');
      return;
    }
  }
  private drop(wait: number) {
    this.on = null;
    this.wait = wait;
    this.app.ui.hud.tip('');
  }
}
