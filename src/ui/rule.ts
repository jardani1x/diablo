import { SKILLS } from '../data/skills';
import type { Game } from '../sim/game';
import type { GameEvent, Unit } from '../sim/types';
import { CLASSES, HIDE, SLIP } from '../data/classes';
import { ruleCard } from './cards';
import { h, put } from './dom';
import { AGAINST, elements, finisher, inside, MEETS, quarry } from './lessons';
import type { Tips } from './tips';
import './rule.css';

/**
 * The strip over the skills that keeps count of a class's one rule. What it says is worked out by `tally`, which knows nothing
 * of the page, so that the tests can read it; `Rule` only puts it up.
 */
export interface Tally {
  name: string;
  /** Told by shape as well as by colour: so many out of so many. */
  marks?: [number, number];
  /** Or a bar, from 0 to 1. */
  bar?: number;
  /** The short word that has to be read in the middle of a fight. */
  word: string;
  /** What it is worth, for when there is time and room to read. */
  more: string;
  /** The rule is giving something just now. */
  hot?: boolean;
}
export interface Meeting {
  k: string;
  /** World time. */
  t: number;
}
const secs = (t: number) => `${Math.max(1, Math.ceil(t - 0.05))}s`;
const rite = (id: string) => SKILLS[id].name.replace(/^Rite of /, '');
const buff = (u: Unit, id: string) => u.buffs.find(b => b.id === id);
const ELEMENT: [id: string, clings: string, word: string][] = [
  ['burn', 'Burning', 'fire'],
  ['chill', 'Cold', 'cold'],
  ['freeze', 'Frozen', 'cold'],
  ['shock', 'Shocked', 'lightning'],
];
const MEET: Record<string, Record<string, string>> = {
  fire: { cold: 'Scald', lightning: 'Flash' },
  cold: { fire: 'Scald', lightning: 'Shatter' },
  lightning: { fire: 'Flash', cold: 'Shatter' },
};
const THROWN = ['fire', 'cold', 'lightning'];
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function tally(g: Game, met: Meeting | null = null, look: Unit | null = null): Tally {
  const u = g.u,
    D = u.data,
    w = g.w,
    cls = g.ch.cls,
    name = CLASSES[cls].rule.name;
  const day = w.dawn > 0;
  if (cls === 'amazon') {
    const q = quarry(g),
      hunt = buff(u, 'fedhunter');
    if (!q)
      return hunt
        ? { name, marks: [0, 5], word: 'The Hunt', more: `Faster for ${secs(hunt.t)}`, hot: true }
        : { name, marks: [0, 5], word: '', more: 'Nobody is marked' };
    return {
      name,
      marks: [q.n, 5],
      word: secs(q.t),
      more: q.n >= 5 ? 'Kill it for Life, mana, speed' : `${q.u.name}, +${Math.round(q.crit)}% critical`,
      hot: q.n >= 5,
    };
  }
  if (cls === 'sorcerer') {
    if (met && w.time - met.t < 3) {
      const [word, what] = MEETS[met.k].split(': ');
      return { name, word, more: what.split('. ')[0].replace(/\.$/, ''), hot: true };
    }
    const own = elements(g).map(i => THROWN[i]);
    // the one being looked at, or else the nearest that something still clings to
    const clung = (t: Unit | null) => (t && !t.dead ? ELEMENT.find(q => buff(t, q[0])) : undefined);
    let t = clung(look) ? look : null,
      d = 14;
    if (!t)
      for (const q of w.active)
        if (q.team === 1 && clung(q)) {
          const r = Math.hypot(q.x - u.x, q.y - u.y);
          if (r < d) ((d = r), (t = q));
        }
    const c = clung(t);
    if (!c) return { name, word: '', more: own.length > 1 ? 'Nothing clings to anybody' : 'It takes two elements' };
    const next = own.filter(e => MEET[c[2]][e]).map(e => `${upper(e)} makes it ${MEET[c[2]][e]}`);
    return { name, word: c[1], more: next.length ? next.join('. ') : 'A second element would react' };
  }
  if (cls === 'barbarian') {
    const f = Math.round(D.fury ?? 0),
      idle = (D.combatT ?? 0) <= 0,
      floor = D.powers?.has('furyfloor') ? 50 : 0;
    return {
      name: `${name} ${f}`,
      bar: f / 100,
      word: !f ? '' : f >= 100 ? 'Full' : !idle ? 'Hot' : f > floor ? 'Cooling' : 'Banked',
      more: f
        ? `+${Math.round(f * 0.3)}% damage, +${Math.round(f * 0.2)}% speed, \u2212${Math.round((f * HIDE) / 100)}% taken`
        : 'Every blow adds some',
      hot: f >= 100,
    };
  }
  if (cls === 'paladin') {
    const on = D.rite as string | null,
      glow = D.glow as { id: string; t: number } | null,
      n = inside(g).length;
    const left = glow && glow.id !== on ? `${rite(glow.id)} lingers${glow.t < 1e6 ? ', ' + secs(glow.t) : ''}` : '';
    const known = Object.keys(g.ch.skills).some(id => SKILLS[id]?.aura && g.ch.skills[id] > 0);
    if (day && known) return { name, word: 'All of them', more: 'While it is day', hot: true };
    if (!on)
      return {
        name,
        word: 'None lit',
        more: left || (known ? 'Use one of your Rites to light it' : 'Learned from level 2'),
      };
    const more = left ? `${left}, at half` : '';
    if (!AGAINST.includes(on))
      return { name: rite(on), word: 'On you', more: more || 'And on friends inside the ring', hot: true };
    return {
      name: rite(on),
      word: n ? `${n} inside` : 'Nobody inside',
      more: more || 'As wide as your light',
      hot: !!n,
    };
  }
  if (cls === 'druid') {
    const s = buff(u, 'freshskin'),
      skin = u.form === 'wolf' ? 'Wolf' : u.form === 'bear' ? 'Bear' : 'Own skin';
    if (!s) return { name: skin, bar: 0, word: '', more: 'A change is worth 20% more damage' };
    return {
      name: skin,
      bar: Math.min(1, s.t / s.dur),
      word: s.dur > 900 ? 'Fresh Skin' : `Fresh Skin ${secs(s.t)}`,
      more: '+20% damage',
      hot: true,
    };
  }
  const n = Math.round(D.threads ?? 0),
    max = D.maxThreads ?? 5,
    f = finisher(g);
  const spent =
    f === 'fanofknives'
      ? `Fan of Knives: ${10 + n * 3} knives, +${n * 14}% damage`
      : f
        ? `Last Rites: +${n * 38}% damage`
        : '';
  return {
    name,
    marks: [n, max],
    word: !n ? '' : day ? 'Day' : (D.threadT ?? 9) > 1.5 ? secs(D.threadT) : 'Falling',
    more: n && spent ? spent : n ? `+${n * SLIP}% to slip a blow` : f ? 'Nothing to spend yet' : 'Cuts stitch them on',
    hot: n >= max,
  };
}

export class Rule {
  el = h('div#res', { role: 'group', tabindex: 0 });
  private name = h('span');
  private marks = h('div.threads', { 'aria-hidden': 'true' });
  private bar = h('div.fury', { 'aria-hidden': 'true' }, h('i'));
  private word = h('b');
  private more = h('small');
  private cls = '';
  private was = 0;
  private met: Meeting | null = null;
  /** `game` is asked anew every time: heroes come and go, and this stays. */
  constructor(
    private game: () => Game | null,
    tips: Tips,
  ) {
    this.el.append(this.name, this.marks, this.bar, this.word, this.more);
    const card = () => (this.game() ? ruleCard(this.game()!.ch.cls) : null);
    tips.on(this.el, card);
    // a finger cannot hover: a tap puts the card up, and it goes by itself or with the next tap
    let gone = 0;
    this.el.addEventListener('pointerup', e => {
      if (e.pointerType !== 'touch') return;
      clearTimeout(gone);
      if (!tips.el.hidden) return tips.hide(this.el);
      tips.show(this.el, card);
      gone = window.setTimeout(() => tips.hide(this.el), 7000);
    });
  }
  /** A reaction is over before anybody can read it. The strip remembers it for a moment. */
  event(e: GameEvent) {
    if (e.t === 'conj' && this.game()) this.met = { k: e.k, t: this.game()!.w.time };
  }
  update(look: Unit | null) {
    const g = this.game()!,
      cls = g.ch.cls;
    if (cls !== this.cls) {
      this.el.className = this.cls = cls;
      this.met = null;
      this.was = 0;
    }
    if (this.met && this.met.t > g.w.time) this.met = null; // another hero's clock
    const s = tally(g, this.met, look);
    put(this.name, 'text', s.name);
    put(this.word, 'text', s.word);
    put(this.word, 'hidden', !s.word);
    put(this.more, 'text', s.more);
    put(this.el, '.hot', !!s.hot);
    put(this.marks, 'hidden', !s.marks);
    put(this.bar, 'hidden', s.bar === undefined);
    if (s.marks) {
      const [n, of] = s.marks;
      while (this.marks.childElementCount > of) this.marks.lastChild!.remove();
      while (this.marks.childElementCount < of) this.marks.appendChild(h('i'));
      for (let i = 0; i < of; i++) put(this.marks.children[i] as HTMLElement, '.on', i < n);
    }
    if (s.bar !== undefined) {
      put(this.bar, '--v', Math.round(s.bar * 100) + '%');
      // it was given a push: that is what a blow is worth
      if (cls === 'barbarian' && s.bar > this.was + 0.025) {
        this.bar.classList.remove('up');
        void this.bar.offsetWidth;
        this.bar.classList.add('up');
      }
      this.was = s.bar;
    }
  }
}
