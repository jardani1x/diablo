import type { App } from '../app';
import type { Char } from '../sim/character';
import { CLASSES, CLASS_IDS, ClassId } from '../data/classes';
import { TREE_NAMES } from '../data/skills';
import { NIGHTS, ZONES } from '../data/zones';
import { Saves } from '../save';
import { face } from './art';
import { plainCard } from './cards';
import { clock, fill, h, Kid } from './dom';

const NAMES: Record<ClassId, string[]> = {
  amazon: ['Maren', 'Tamsin', 'Corisande', 'Morwenna', 'Isaura', 'Lowenna', 'Keren', 'Petra', 'Brine', 'Ondine'],
  sorcerer: ['Ambrose', 'Tobit', 'Erasmus', 'Lazar', 'Septimus', 'Crispin', 'Osric', 'Phineas', 'Quill', 'Ptolemy'],
  barbarian: ['Hrolf', 'Bodvar', 'Sten', 'Torvald', 'Ketil', 'Grim', 'Orm', 'Haldor', 'Ulf', 'Snorri'],
  paladin: ['Godric', 'Aldous', 'Benedict', 'Anselm', 'Leofric', 'Edmund', 'Ansgar', 'Hilary', 'Tancred', 'Odo'],
  druid: ['Rowan', 'Bram', 'Alder', 'Merrin', 'Gwydion', 'Oswin', 'Briar', 'Moss', 'Hob', 'Linden'],
  assassin: ['Lucasta', 'Vesper', 'Nell', 'Thimble', 'Sabine', 'Mercy', 'Rook', 'Silence', 'Bodkin', 'Lace'],
};
const FEEL: Record<ClassId, string> = {
  amazon: 'Bow, spear and tide. Keeps her distance, then stops keeping it.',
  sorcerer: 'Fire, cold and lightning, best when mixed.',
  barbarian: 'Large blows. The angrier he is, the faster they come.',
  paladin: 'Shield, mace and holy ground. Hard to move.',
  druid: 'Storms, roots, and two other shapes.',
  assassin: 'Quick knives and patient traps.',
};

export class Title {
  el = h('section#title', { hidden: true });
  private cls: ClassId = 'amazon';
  private name = '';
  private typed = false;
  private mortal = false;
  private view: 'menu' | 'pick' | 'list' = 'menu';

  constructor(private app: App) {}

  show(view: 'menu' | 'pick' | 'list' = 'menu') {
    this.view = view;
    this.el.hidden = false;
    this.render();
  }
  hide() {
    this.el.hidden = true;
    fill(this.el);
  }
  frame(_dt: number) {}

  private go(v: 'menu' | 'pick' | 'list') {
    this.app.audio.ui('click');
    this.show(v);
  }
  private render() {
    this.el.className = this.view;
    fill(this.el, this.view === 'menu' ? this.menu() : this.view === 'pick' ? this.pick() : this.list());
  }

  // ------------------------------------------------------------ front page
  private where(c: Char) {
    const z = ZONES[c.zone]?.name ?? (c.zone.startsWith('deep:') ? 'the Deepening' : 'Lanthorn');
    return `${CLASSES[c.cls].name}, level ${c.lvl}. ${c.fallen ? 'Fallen' : `Last seen in ${z}`}`;
  }
  private menu(): Kid {
    const app = this.app;
    const all = Saves.list();
    const last = all.find(c => c.id === Saves.last() && !c.fallen) ?? all.find(c => !c.fallen);
    return [
      h('div.mast', null, h('h1', null, 'Sungrave'), h('p', null, 'Someone has buried the sun. Dig.')),
      h('nav', { 'aria-label': 'Start' },
        last ? h('button.big.gold', { onclick: () => app.play(last) }, `Go on as ${last.name}`, h('small', null, this.where(last))) : null,
        h('button.big' + (last ? '' : '.gold'), { onclick: () => this.go('pick') }, last ? 'Someone new' : 'Begin'),
        all.length ? h('button.big', { onclick: () => this.go('list') }, all.length > 1 ? 'Everyone you have been' : 'Your grave plot') : h('button.big', { onclick: () => this.bring() }, 'Bring someone in'),
        h('button.big', { onclick: () => app.ui.open('options') }, 'Options')
      ),
    ];
  }

  // ------------------------------------------------------------ who are you
  private newName() {
    const l = NAMES[this.cls].filter(n => n !== this.name);
    this.name = l[Math.floor(Math.random() * l.length)];
  }
  private pick(): Kid {
    if (!this.name) this.newName();
    const c = CLASSES[this.cls];
    const start = () => {
      const n = this.name.trim().replace(/\s+/g, ' ').slice(0, 16) || NAMES[this.cls][0];
      this.name = '';
      this.typed = false;
      this.app.create(n, this.cls, this.mortal);
    };
    const inp = h<HTMLInputElement>('input#who', { type: 'text', maxlength: '16', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Name' });
    inp.value = this.name;
    inp.addEventListener('input', () => {
      this.name = inp.value;
      this.typed = !!inp.value.trim();
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') start();
    });
    return [
      h('h2', null, 'Six coffins. One of them is yours.'),
      h('div.six', { role: 'radiogroup', 'aria-label': 'Class' }, CLASS_IDS.map(id => h('button.hero' + (id === this.cls ? '.on' : ''), { role: 'radio', 'aria-checked': id === this.cls ? 'true' : 'false', style: `--c:${CLASSES[id].color}`, onclick: () => {
        this.cls = id;
        if (!this.typed) this.newName();
        this.app.audio.ui('lift');
        this.render();
        this.el.querySelector<HTMLElement>('.hero.on')?.focus({ preventScroll: true });
      } }, face('hero_' + id, 200), h('span', null, CLASSES[id].name)))),
      h('div.about', null,
        h('div', null, h('h3', null, c.name, h('small', null, c.title)), h('p.blurb', null, c.blurb), h('p', null, FEEL[this.cls]), h('p.dim', null, TREE_NAMES[this.cls].join(', '))),
        h('div', null, h('h4', null, c.rule.name), h('p', null, c.rule.text)),
        h('div.sign', null,
          h('label', { for: 'who' }, 'Name for the stone'),
          h('div.namerow', null, inp, h('button.btn.small', { onclick: () => {
            this.newName();
            this.typed = false;
            inp.value = this.name;
            this.app.audio.ui('click');
          } }, 'Another')),
          h('button.opt.tick' + (this.mortal ? '.on' : ''), { role: 'switch', 'aria-checked': this.mortal ? 'true' : 'false', onclick: () => {
            this.mortal = !this.mortal;
            this.app.audio.ui('click');
            this.render();
          } }, h('span', null, 'Mortal', h('small', null, 'Die once, and that is that')), h('i')),
          h('div.acts', null, h('button.btn.quiet', { onclick: () => this.go('menu') }, 'Back'), h('button.btn.gold', { onclick: start }, 'Climb out'))
        )
      ),
    ];
  }

  // ------------------------------------------------------------ everyone so far
  private list(): Kid {
    const all = Saves.list();
    return [
      h('h2', null, all.length ? 'Everyone you have been' : 'Nobody yet'),
      h('div.plot', null, all.map(c => h('article.stone' + (c.fallen ? '.fallen' : ''), null, face('hero_' + c.cls, 96), h('div', null, h('h3', null, c.name), h('p', null, this.where(c)), h('p.dim', null, c.fallen ? `Who ${c.fallen}` : [NIGHTS[c.night]?.name, clock(c.time), c.mortal ? 'mortal' : ''].filter(Boolean).join(', '))), h('div.acts', null, c.fallen ? null : h('button.btn.gold', { onclick: () => this.app.play(c) }, 'Get up'), h('button.btn.quiet', { onclick: () => this.forget(c) }, 'Forget'))))),
      h('div.acts', null, h('button.btn.quiet', { onclick: () => this.go('menu') }, 'Back'), h('button.btn', { onclick: () => this.bring() }, 'Bring someone in'), h('button.btn.gold', { onclick: () => this.go('pick') }, 'Someone new')),
    ];
  }
  private forget(c: Char) {
    this.app.ui.sheet(plainCard(`Forget ${c.name}?`, h('p', null, `${CLASSES[c.cls].name}, level ${c.lvl}. Everything they carry goes with them. What is in the coffin stays.`)), [[`Forget ${c.name}`, () => {
      Saves.drop(c.id);
      this.show(Saves.list().length ? 'list' : 'menu');
    }, 'bad']]);
  }
  private bring() {
    const box = h<HTMLTextAreaElement>('textarea', { rows: '5', placeholder: 'SUNGRAVE1:\u2026', 'aria-label': 'A character as text' });
    this.app.ui.sheet(plainCard('Bring someone in', h('p', null, 'Paste a character you copied out of another browser.'), box), [['Bring them in', () => {
      const c = Saves.unpack(box.value);
      if (!c) return this.app.ui.hud.toast('That is not one of ours.', 'bad');
      if (Saves.list().some(q => q.id === c.id)) c.id = c.id + '-' + Math.random().toString(36).slice(2, 6);
      Saves.put(c);
      this.show('list');
    }, 'gold']]);
    box.focus();
  }
}
