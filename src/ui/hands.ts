import './hands.css';
import type { Ui } from './ui';
import { SKILLS } from '../data/skills';
import type { SkillDef } from '../sim/types';
import { glass } from './art';
import { fill, h, Kid } from './dom';
import { keyName } from './keys';

type Side = 0 | 1;

/** What the two hands do: one small card for the left button and the right one, or whatever stands for them. The world goes on behind it. */
export class Hands {
  el = h('div.grasp', { role: 'dialog', 'aria-label': 'What is in your hands', hidden: true });
  open = false;
  private side: Side = 1;
  /** For thumbs: it hangs on the ironwork beside the buttons it is about. */
  private knob = h(
    'button.handsbtn',
    { 'aria-label': 'Change what the two large buttons do', 'aria-haspopup': 'dialog' },
    h('i'),
  );

  constructor(private ui: Ui) {
    this.knob.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      this.toggle();
    });
    // a pad presses it by clicking
    this.knob.addEventListener('click', e => e.detail === 0 && this.toggle());
    ui.hud.root.querySelector('#cluster')?.append(this.knob);
    this.el.addEventListener('keydown', e => this.key(e));
    ui.root.insertBefore(this.el, ui.tips.el);
  }

  toggle() {
    if (this.open) this.close();
    else this.show(1);
  }
  show(side: Side) {
    const ui = this.ui;
    if (this.open && side === this.side) return this.close();
    if (!ui.app.g || ui.modal) return;
    ui.closeChooser();
    this.side = side;
    this.open = true;
    this.el.hidden = false;
    this.knob.setAttribute('aria-expanded', 'true');
    this.draw(true);
    ui.app.audio.ui('page');
  }
  /** Something on it changed. */
  refresh() {
    if (this.open) this.draw(this.el.contains(document.activeElement));
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.ui.hoverSkill = null;
    this.el.hidden = true;
    this.knob.setAttribute('aria-expanded', 'false');
    this.ui.tips.hide();
    // the next key is for the game again
    if (this.el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    fill(this.el);
  }

  private draw(focus = false) {
    const { app } = this.ui,
      g = app.g!,
      i = app.input,
      side = this.side,
      now = i.skillAt(side);
    const names = i.pad
      ? ['A', 'X']
      : app.compact
        ? ['Large button', 'Second button']
        : ['Left button', 'Right button'];
    const tab = (s: Side): Kid => {
      const id = i.skillAt(s);
      return h(
        'button.hand' + (s === side ? '.on' : ''),
        {
          role: 'tab',
          'aria-selected': s === side ? 'true' : 'false',
          onclick: () => {
            this.side = s;
            this.draw(true);
          },
        },
        h('small', null, names[s]),
        h('b', null, id ? SKILLS[id].name : 'Nothing'),
      );
    };
    const ids = [
      'strike',
      ...Object.keys(g.ch.skills).filter(id => g.ch.skills[id] > 0 && SKILLS[id] && !SKILLS[id].passive),
    ];
    const one = (id: string | null): Kid => {
      const s = id ? SKILLS[id] : null,
        on = now === id,
        at = id ? g.ch.binds.indexOf(id) : -1;
      const why = s ? lacks(s, g.u.weaponKind, !!g.u.data.hasShield) : '';
      const b = h(
        'button.what' + (on ? '.on' : '') + (why ? '.wrong' : ''),
        { role: 'radio', 'aria-checked': on ? 'true' : 'false', onclick: () => this.put(id) },
        s ? glass(s.icon, 34) : h('i.empty'),
        h('span', null, s ? s.name : 'Nothing', why ? h('small', null, why) : null),
        at > 1 && !app.compact
          ? h('kbd', { 'data-key': 'skill' + at }, keyName(app.set, 'skill' + at))
          : at === 1 - side
            ? h('small.there', null, app.compact ? (side ? 'large' : 'second') : side ? 'left' : 'right')
            : null,
      );
      if (id && !app.compact) this.ui.skillTip(b, id, []);
      return b;
    };
    fill(
      this.el,
      h('div.both', { role: 'tablist' }, tab(0), tab(1)),
      h('div.whats', { role: 'radiogroup', 'aria-label': names[side] }, ids.map(one), side ? one(null) : null),
      app.compact || i.pad
        ? null
        : h('p.hint', null, h('kbd', { 'data-key': 'hands' }, keyName(app.set, 'hands')), ' opens and closes this'),
    );
    // a list that goes on below its edge fades out there
    const l = this.el.querySelector<HTMLElement>('.whats')!,
      more = () => l.classList.toggle('more', l.scrollTop + l.clientHeight < l.scrollHeight - 6);
    l.addEventListener('scroll', more, { passive: true });
    const on = this.el.querySelector<HTMLElement>('.what.on') ?? this.el.querySelector<HTMLElement>('.what');
    if (focus && on) {
      on.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
      l.scrollTop = on.offsetTop - l.offsetTop + on.offsetHeight + 40 - l.clientHeight;
    }
    more();
  }
  private put(id: string | null) {
    const { app } = this.ui;
    app.g!.bind(this.side, id);
    // whatever a key had put in the right hand, this was asked for later
    if (this.side) app.input.hand = 1;
    this.ui.dirty = true;
    app.audio.ui('click');
    this.close();
  }

  /** Arrows move along it, and the rest is still for the game: a sidestep must not wait for a card to close. */
  private key(e: KeyboardEvent) {
    const l = [...this.el.querySelectorAll<HTMLElement>('.what')],
      n = l.indexOf(document.activeElement as HTMLElement);
    const by = { ArrowDown: 2, ArrowUp: -2, ArrowRight: 1, ArrowLeft: -1 }[e.code];
    if (by && n >= 0) l[Math.max(0, Math.min(l.length - 1, n + by))].focus();
    else if (e.code === 'Tab') {
      this.side = this.side ? 0 : 1;
      this.draw(true);
    } else if (!by && e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
    if (by || e.code === 'Tab') e.preventDefault();
    e.stopPropagation();
  }
}
const lacks = (s: SkillDef, kind: string | undefined, shield: boolean) =>
  s.weapon === 'bow' && kind !== 'bow'
    ? 'Needs a bow'
    : s.weapon === 'melee' && (kind === 'bow' || kind === 'wand')
      ? 'Needs a hand weapon'
      : s.weapon === 'shield' && !shield
        ? 'Needs a shield'
        : '';
