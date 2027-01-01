import type { App } from '../app';
import type { Game } from '../sim/game';
import { ASK, type Settings } from '../save';
import { h } from './dom';

type How = Settings['gather'];
const SAY: Record<How, [string, string]> = {
  off: ['Leave gear where it falls', 'Gold and phials come to you. Look a thing over, then click it if you want it.'],
  good: ['Leave the plain things', 'The rest goes into your bag as you walk past.'],
  all: ['Pick everything up for me', 'Whatever you walk past goes into your bag.'],
};
/** A hand on a mouse likes to look first. A thumb has enough to do. */
export const order = (thumbs: boolean): How[] => (thumbs ? ['all', 'good', 'off'] : ['off', 'good', 'all']);
/** Still to be asked? Anybody who has settings of their own never is. */
export const owed = (s: Settings) => s.seen.includes(ASK);
export function answer(s: Settings, how: How) {
  s.gather = how;
  s.seen = [...s.seen.filter(q => q !== ASK && q !== 'gather'), 'gather'];
}
const foe = (g: Game, r: number) =>
  g.w.active.some(
    t => !t.dead && t.team === 1 && !t.data.buried && !t.data.dormant && Math.hypot(t.x - g.u.x, t.y - g.u.y) < r,
  );
export { foe };

/** What to do about gear on the ground: asked once, beside the first piece of it, when nobody is trying to kill you. Nothing stops for it,
    and until it is answered things stay where they are. */
export class Gather {
  el = h('div#gather', { role: 'group', 'aria-label': 'Things on the ground', hidden: true });
  constructor(private app: App) {}
  /** Is this the moment? Once it is up it stays up a little longer than it took to bring it. */
  when(g: Game, up: boolean): boolean {
    const a = this.app;
    if (
      g.dead ||
      a.ui.modal ||
      a.ui.map.open ||
      a.ui.look.pinned >= 0 ||
      (g.boss && !g.boss.dead) ||
      foe(g, up ? 8 : 11)
    )
      return false;
    if (a.ui.anyOpen && !(up && a.input.pad)) return false; // (a pad has a pointer only while a page is open)
    if (!up && a.ui.hud.titled) return false;
    return g.w.items.some(i => i.item && !i.left && i.t > 0.6 && Math.hypot(i.x - g.u.x, i.y - g.u.y) < (up ? 14 : 8));
  }
  update() {
    const a = this.app,
      g = a.g!,
      s = a.set,
      up = !this.el.hidden;
    if (!owed(s)) {
      if (up) this.el.hidden = true;
      return;
    }
    // they have been to Options by themselves
    if (s.gather !== 'off') return this.choose(s.gather, true);
    const now = this.when(g, up);
    if (now === up) return;
    this.el.hidden = !now;
    if (!now) return;
    const L = order(a.input.touch || a.input.pad);
    this.el.replaceChildren(
      h('h3', null, 'Something has dropped'),
      h(
        'div',
        null,
        L.map((k, i) =>
          h(
            'button' + (i ? '' : '.first'),
            { onclick: () => this.choose(k) },
            h('b', null, SAY[k][0]),
            h('small', null, a.input.touch ? SAY[k][1].replace('click', 'tap') : SAY[k][1]),
          ),
        ),
      ),
      h(
        'p',
        null,
        a.input.pad
          ? 'Open your bag to get a pointer. Options has this too.'
          : 'Options has this too, if you change your mind.',
      ),
    );
    a.audio.ui('tip');
  }
  choose(k: How, quiet = false) {
    const a = this.app;
    answer(a.set, k);
    a.applySettings();
    this.el.hidden = true;
    if (!quiet) a.audio.ui('click');
  }
  reset() {
    this.el.hidden = true;
  }
}
