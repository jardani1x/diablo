import { NAME } from '../name';
import type { App } from '../app';
import type { Char } from '../sim/character';
import { CLASSES, CLASS_IDS, ClassId } from '../data/classes';
import { TREE_NAMES } from '../data/skills';
import { CALLINGS } from '../data/callings';
import { NIGHTS, ZONES } from '../data/zones';
import { durable, Saves } from '../save';
import { face } from './art';
import { plainCard } from './cards';
import { clamp } from '../core/math';
import { clock, fill, h, Kid } from './dom';
import { Doors } from './doors';
import { PadNav } from './padnav';
import { portable } from '../portable';
import './title.css';

const NAMES: Record<ClassId, string[]> = {
  amazon: ['Maren', 'Tamsin', 'Corisande', 'Morwenna', 'Isaura', 'Lowenna', 'Keren', 'Petra', 'Brine', 'Ondine'],
  sorcerer: ['Ambrose', 'Tobit', 'Erasmus', 'Lazar', 'Septimus', 'Crispin', 'Osric', 'Phineas', 'Quill', 'Ptolemy'],
  barbarian: ['Hrolf', 'Bodvar', 'Sten', 'Torvald', 'Ketil', 'Grim', 'Orm', 'Haldor', 'Ulf', 'Snorri'],
  paladin: ['Godric', 'Aldous', 'Benedict', 'Anselm', 'Leofric', 'Edmund', 'Ansgar', 'Hilary', 'Tancred', 'Odo'],
  druid: ['Rowan', 'Bram', 'Alder', 'Merrin', 'Gwydion', 'Oswin', 'Briar', 'Moss', 'Hob', 'Linden'],
  assassin: ['Lucasta', 'Vesper', 'Nell', 'Thimble', 'Sabine', 'Mercy', 'Rook', 'Silence', 'Bodkin', 'Lace'],
};
export class Title {
  el = h('section#title', { hidden: true });
  private cls: ClassId = 'amazon';
  private name = '';
  private typed = false;
  private mortal = false;
  private view: 'menu' | 'pick' | 'list' = 'menu';

  private doors: Doors;
  private nav: PadNav;

  constructor(private app: App) {
    this.doors = new Doors(app);
    this.nav = new PadNav(app, this.el);
    this.swipe();
  }
  private stood = '';
  /** The account has something new to show. `heroes`: some of them have changed. Nobody's typing is disturbed for it. */
  account(heroes = false) {
    const a = this.app.account;
    if (this.el.hidden || !this.app.vigil) return;
    const now = [a.standing, a.who?.id].join();
    if (now !== this.stood) {
      heroes = true;
      if (a.standing === 'in') this.app.ui.closeSheet();
    }
    this.stood = now;
    if (heroes && this.view === 'list') this.show(Saves.list().length ? 'list' : 'menu');
    else if (this.view === 'menu') {
      if (heroes) this.app.vigil.dress(this.last() ?? null);
      this.redraw();
    }
    for (const s of a.news.splice(0)) this.app.ui.hud.toast(s);
    if (a.strays && a.standing === 'in' && !this.app.ui.sheeted) this.doors.strays();
  }

  show(view: 'menu' | 'pick' | 'list' = 'menu') {
    const v = this.app.vigil;
    this.view = view;
    this.el.hidden = false;
    this.render();
    const shot = view === 'pick' ? 'coffins' : 'grave';
    if (v.on) {
      v.dress(this.last() ?? null);
      v.go(shot);
    } else v.begin(shot, this.last() ?? null);
  }
  hide() {
    this.el.hidden = true;
    this.app.vigil.over = -1;
    fill(this.el);
  }
  /** The Escape key goes back a page. */
  escape() {
    const ui = this.app.ui;
    if (ui.sheeted) {
      ui.closeSheet();
      if (!this.el.hidden) this.land();
    } else if (ui.anyOpen) ui.closeAll();
    else if (!this.el.hidden && this.view !== 'menu') this.go('menu');
  }
  /** Keep the buttons over the coffins, and the coffins clear of the words. */
  frame() {
    this.nav.frame();
    if (this.el.hidden) return;
    const v = this.app.vigil,
      W = innerWidth,
      H = innerHeight;
    const key = `${this.view} ${W} ${H} ${this.stamp}`;
    if (key !== this.measured) {
      this.measured = key;
      const box = (q: string) => this.el.querySelector(q)?.getBoundingClientRect();
      v.solo = W < H * 1.15 || H < 520;
      const beside = v.solo && W > H;
      this.el.classList.toggle('solo', v.solo);
      this.el.classList.toggle('beside', beside);
      const head = this.view === 'menu' ? box('.mast') : box('header');
      const low = this.view === 'menu' ? box('nav') : v.solo && !beside ? box('.six') : box('.about');
      v.top = this.view === 'list' ? 0 : clamp((head?.bottom ?? 0) / H, 0, 0.45);
      // (over the coffins stand the names, and they want a line of their own)
      v.bottom =
        this.view === 'list' || beside
          ? 0
          : clamp((H - (low?.top ?? H) + (this.view === 'pick' && !v.solo ? 30 : 0)) / H, 0, 0.68);
      v.side = this.view === 'pick' && beside ? clamp((W - (low?.left ?? W)) / W, 0, 0.7) : 0;
    }
    if (this.view !== 'pick') return;
    v.pick = CLASS_IDS.indexOf(this.cls);
    this.el.querySelectorAll<HTMLElement>('.hero').forEach((b, i) => {
      if (v.solo) {
        if (b.style.transform) b.style.transform = b.style.width = b.style.height = '';
        return;
      }
      const s = v.seat(i);
      const w = Math.round(s.w),
        t = `translate(${Math.round(s.x - s.w / 2)}px,${Math.round(s.top)}px)`;
      if (b.style.transform === t) return;
      b.style.transform = t;
      b.style.width = w + 'px';
      b.style.height = Math.round(s.foot - s.top + 34) + 'px';
    });
  }
  private measured = '';
  private stamp = 0;
  private last() {
    const all = Saves.list();
    return all.find(c => c.id === Saves.last() && !c.fallen) ?? all.find(c => !c.fallen);
  }

  private go(v: 'menu' | 'pick' | 'list') {
    this.app.audio.ui('click');
    this.show(v);
    this.land();
  }
  /** Put the keyboard and the pad on whatever a new page is about. */
  private land() {
    this.el.querySelector<HTMLElement>('.hero.on, .gold, button')?.focus({ preventScroll: true });
  }
  /** Draw the same page again without taking the keyboard away from where it was. */
  private redraw() {
    const at = (document.activeElement as HTMLElement | null)?.dataset?.f;
    this.render();
    if (at) this.el.querySelector<HTMLElement>(`[data-f="${at}"]`)?.focus({ preventScroll: true });
  }
  private render() {
    this.stamp++;
    this.el.className = this.view;
    fill(this.el, this.view === 'menu' ? this.menu() : this.view === 'pick' ? this.pick() : this.list());
    // class names on the page depend on its shape, so measure before it is ever seen
    if (this.app.vigil.on) this.frame();
  }

  // ------------------------------------------------------------ front page
  private where(c: Char) {
    const z = ZONES[c.zone]?.name ?? (c.zone.startsWith('deep:') ? 'the Deepening' : 'Lanthorn');
    return `${CLASSES[c.cls].name}, level ${c.lvl}. ${c.fallen ? 'Fallen, and cannot be played again' : `Last seen in ${z}`}`;
  }
  /** What the parish calls it, and what it does. */
  private verb(f: string, sel: string, name: Kid, does: Kid, onclick: () => void) {
    return h('button.' + sel, { onclick, 'data-f': f }, name, h('small', null, does));
  }
  private menu(): Kid {
    const app = this.app;
    const all = Saves.list();
    const last = this.last();
    return [
      h('div.mast', null, h('h1', null, NAME), h('p', null, 'Someone has buried the sun. Dig.')),
      h(
        'nav',
        { 'aria-label': 'Start' },
        last
          ? this.verb('go', 'big.gold', `Continue as ${last.name}`, this.where(last), () => app.play(last))
          : this.verb('go', 'big.gold', 'New hero', 'Six coffins to choose from', () => this.go('pick')),
        h(
          'div.more',
          null,
          last ? this.verb('new', 'big', 'New hero', 'Someone new climbs out', () => this.go('pick')) : null,
          all.length
            ? this.verb(
                'all',
                'big',
                'Your heroes',
                all.length > 1 ? `${all.length} of them. Play or delete` : 'Play, copy or delete',
                () => this.go('list'),
              )
            : null,
          all.length ? null : this.verb('bring', 'big', 'Bring someone in', 'From a copy you kept', () => this.bring()),
          this.verb('opt', 'big', 'Options', 'Sound, picture, comfort', () => app.ui.open('options')),
        ),
        this.local(),
        h(
          'div.foot',
          null,
          this.doors.line(),
          this.keep(),
          h('button.acct', { onclick: () => app.ui.open('credits'), 'data-f': 'credits' }, 'Credits'),
        ),
      ),
    ];
  }
  /** Nobody has to sign in, and it is said where they would wonder. */
  private local(): Kid {
    if (!durable)
      return h('p.local', null, 'This browser keeps nothing. You can play, but copy your hero out before you leave.');
    return this.app.account.who ? null : h('p.local', null, 'No account needed. Heroes are kept in this browser.');
  }

  /** Offer to put the game on the device, or to open the newer one that lies ready. */
  private keep(): Kid {
    if (portable.fresh) return h('button.acct', { onclick: () => portable.renew() }, 'Newer version ready');
    if (portable.home || !(portable.ask || (portable.apple && import.meta.env.PROD))) return null;
    return h('button.acct', { onclick: () => (portable.ask ? void portable.install() : this.how()) }, 'Install');
  }
  private how() {
    const a = this.app.account;
    this.app.ui.sheet(
      plainCard(
        'Put it on your home screen',
        h(
          'p',
          null,
          'Tap the Share button of your browser, then “Add to Home Screen”. The game then opens full screen, and without a network too.',
        ),
        // Apple gives an app on the home screen a store of its own, so heroes kept in the browser are not in it
        Saves.list().length && a.standing !== 'in'
          ? h(
              'p',
              null,
              a.standing === 'off'
                ? 'It will not see the heroes you have here. Copy each one out under “Your heroes” first, then bring them in there.'
                : 'It will not see the heroes you have here, unless you sign in here and there.',
            )
          : null,
      ),
      [],
    );
  }

  // ------------------------------------------------------------ who are you
  private choose(id: ClassId) {
    if (id !== this.cls) {
      this.cls = id;
      if (!this.typed) this.newName();
      this.app.audio.ui('lift');
      this.render();
    }
    this.el.querySelector<HTMLElement>('.hero.on')?.focus({ preventScroll: true });
  }
  /** Drag sideways to look along the row. */
  private swipe() {
    let x0 = 0,
      id = -1;
    this.el.addEventListener('pointerdown', e => {
      if (this.view !== 'pick' || !this.app.vigil.solo || (e.target as HTMLElement).closest('button,input,.about'))
        return;
      x0 = e.clientX;
      id = e.pointerId;
    });
    addEventListener('pointerup', e => {
      if (e.pointerId !== id) return;
      id = -1;
      const d = e.clientX - x0;
      const at = CLASS_IDS.indexOf(this.cls);
      const step =
        Math.abs(d) > 34
          ? d < 0
            ? 1
            : -1
          : e.clientX > innerWidth * 0.66
            ? 1
            : e.clientX < innerWidth * 0.34
              ? -1
              : 0;
      if (step && CLASS_IDS[at + step]) this.choose(CLASS_IDS[at + step]);
    });
  }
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
    const inp = h<HTMLInputElement>('input#who', {
      type: 'text',
      maxlength: '16',
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-label': 'Name',
    });
    inp.value = this.name;
    inp.addEventListener('input', () => {
      this.name = inp.value;
      this.typed = !!inp.value.trim();
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') start();
    });
    const pad = this.app.input.pad,
      call = CALLINGS[this.cls];
    const kept = h('small', null);
    const note = () =>
      (kept.textContent = this.typed
        ? 'It stays when you look at the others.'
        : 'Write your own, and it stays when you look at the others.');
    note();
    inp.addEventListener('input', note);
    return [
      h(
        'header',
        null,
        h('h2', null, 'Six coffins. One of them is yours.'),
        h(
          'p.how',
          null,
          pad
            ? 'Left and right look into the next one.'
            : this.app.input.touch
              ? 'Tap a face, or drag sideways, to look into the next one.'
              : 'Click a coffin, or use the arrow keys, to look into the next one.',
        ),
      ),
      h(
        'div.six',
        { role: 'radiogroup', 'aria-label': 'Class' },
        CLASS_IDS.map((id, i) =>
          h(
            'button.hero' + (id === this.cls ? '.on' : ''),
            {
              role: 'radio',
              'aria-checked': id === this.cls ? 'true' : 'false',
              'aria-label': `${CLASSES[id].name}. ${CALLINGS[id].promise}`,
              tabindex: id === this.cls ? '0' : '-1',
              style: `--c:${CLASSES[id].color}`,
              onpointerenter: () => (this.app.vigil.over = i),
              onpointerleave: () => (this.app.vigil.over = -1),
              onclick: () => this.choose(id),
              onkeydown: (e: KeyboardEvent) => {
                const d =
                  e.key === 'ArrowRight' || e.key === 'ArrowDown'
                    ? 1
                    : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                      ? -1
                      : 0;
                if (!d) return;
                e.preventDefault();
                this.choose(CLASS_IDS[(i + d + 6) % 6]);
              },
            },
            face('hero_' + id, 62),
            h('span', null, CLASSES[id].name, id === this.cls ? h('small', null, 'chosen') : null),
          ),
        ),
      ),
      h(
        'div.about',
        null,
        h(
          'div.whom',
          { 'aria-live': 'polite' },
          h('h3', null, c.name, h('small', null, c.title)),
          h('p.promise', null, call.promise),
          h('p.blurb', null, c.blurb),
          h('p.dim.trees', null, 'Learns ', TREE_NAMES[this.cls].join(', ')),
        ),
        h(
          'div.law',
          null,
          h('h4', null, c.rule.name, h('small', null, 'the rule of this class')),
          h('p', null, c.rule.text),
          h('h4', null, 'A first move'),
          h('p', null, call.opening),
          call.soon ? h('p.soon', null, call.soon) : null,
        ),
        h(
          'div.sign',
          null,
          h('label', { for: 'who' }, 'Name for the stone', kept),
          h(
            'div.namerow',
            null,
            inp,
            h(
              'button.btn.small',
              {
                'data-f': 'other',
                'aria-label': 'Another name',
                onclick: () => {
                  this.newName();
                  this.typed = false;
                  inp.value = this.name;
                  note();
                  this.app.audio.ui('click');
                },
              },
              'Another',
            ),
          ),
          h(
            'button.opt.tick.mortal' + (this.mortal ? '.on' : ''),
            {
              role: 'switch',
              'data-f': 'mortal',
              'aria-checked': this.mortal ? 'true' : 'false',
              onclick: () => {
                this.mortal = !this.mortal;
                this.app.audio.ui('click');
                this.redraw();
              },
            },
            h(
              'span',
              null,
              `Mortal: ${this.mortal ? 'yes' : 'no'}`,
              h(
                'small',
                null,
                this.mortal ? 'One death ends this hero for good' : 'Death costs a little, and you wake again',
              ),
            ),
            h('i'),
          ),
          h(
            'p.fate',
            { role: 'status' },
            this.mortal
              ? 'One life. The first death is the last: this hero can never be played again, and what they carry is lost.'
              : 'Death costs some gold and experience, and you wake in your coffin. Switch this on, and the first death ends the hero for good.',
          ),
          h(
            'div.acts',
            null,
            h('button.btn.quiet', { 'data-f': 'back', onclick: () => this.go('menu') }, 'Back'),
            h(
              'button.btn.gold.verb',
              { 'data-f': 'start', onclick: start },
              'Climb out',
              h('small', null, this.mortal ? 'start, with one life' : 'start the game'),
            ),
          ),
        ),
      ),
    ];
  }

  // ------------------------------------------------------------ everyone so far
  private list(): Kid {
    const all = Saves.list();
    return [
      h(
        'header',
        null,
        h('h2', null, all.length ? 'Everyone you have been' : 'Nobody yet'),
        all.length
          ? h('p.how', null, durable && !this.app.account.who ? 'Your heroes, kept in this browser.' : 'Your heroes.')
          : null,
      ),
      h(
        'div.plot',
        null,
        all.map(c =>
          h(
            'article.stone' + (c.fallen ? '.fallen' : ''),
            { 'aria-label': c.name },
            face('hero_' + c.cls, 96),
            h(
              'div.whose',
              null,
              h('h3', null, c.name),
              h('p', null, this.where(c)),
              h(
                'p.dim',
                null,
                c.fallen
                  ? `Who ${c.fallen}`
                  : [NIGHTS[c.night]?.name, clock(c.time), c.mortal ? 'mortal: one life' : '']
                      .filter(Boolean)
                      .join(', '),
              ),
            ),
            c.fallen
              ? null
              : this.verb('up:' + c.id, 'btn.gold.verb', 'Get up', 'go on playing', () => this.app.play(c)),
            // out of the way of the hand that wants to play
            h(
              'div.aside',
              null,
              this.verb('copy:' + c.id, 'btn.quiet.verb', 'Copy out', 'to keep as text', () => this.copy(c)),
              this.verb('drop:' + c.id, 'btn.quiet.verb', 'Forget', 'delete for good', () => this.forget(c)),
            ),
          ),
        ),
      ),
      h(
        'div.acts',
        null,
        h('button.btn.quiet', { onclick: () => this.go('menu') }, 'Back'),
        h('button.btn', { onclick: () => this.bring() }, 'Bring someone in'),
        h('button.btn' + (all.some(c => !c.fallen) ? '' : '.gold'), { onclick: () => this.go('pick') }, 'New hero'),
      ),
    ];
  }
  private copy(c: Char) {
    const s = Saves.pack(c);
    navigator.clipboard?.writeText(s).then(
      () => this.app.ui.hud.toast(`${c.name} is copied. “Bring someone in” takes the text, in any browser.`, 'gold'),
      () => this.written(c, s),
    ) ?? this.written(c, s);
  }
  /** For browsers that will not let a page copy anything. */
  private written(c: Char, s: string) {
    const box = h<HTMLTextAreaElement>('textarea', { readonly: true, rows: '4', 'aria-label': `${c.name} as text` });
    box.value = s;
    this.app.ui.sheet(
      plainCard(
        `${c.name}, written down`,
        h('p', null, 'Copy this and keep it somewhere. “Bring someone in” takes it, in any browser.'),
        box,
      ),
      [],
    );
    box.select();
  }
  private forget(c: Char) {
    const ui = this.app.ui,
      a = this.app.account;
    const back = () =>
      this.el.querySelector<HTMLElement>(`[data-f="drop:${CSS.escape(c.id)}"]`)?.focus({ preventScroll: true });
    ui.sheet(
      plainCard(
        `Forget ${c.name}?`,
        h(
          'p',
          null,
          `This deletes ${c.name} for good: ${CLASSES[c.cls].name}, level ${c.lvl}, and everything they carry.${a.who ? ' Your account forgets them too.' : ''} It cannot be undone.`,
        ),
        h('p', null, 'The coffin is shared by all your heroes, and what is in it stays.'),
      ),
      [
        // first, and so under the keyboard: the answer that breaks nothing
        [`Keep ${c.name}`, back, 'gold'],
        [
          `Delete ${c.name}`,
          () => {
            Saves.drop(c.id);
            this.show(Saves.list().length ? 'list' : 'menu');
            this.land();
            ui.hud.toast(`${c.name} is forgotten.`);
          },
          'bad',
        ],
      ],
    );
    const el = ui.root.querySelector('.sheet');
    el?.classList.add('forget');
    el?.setAttribute('aria-label', `Forget ${c.name}?`);
    el?.querySelector('.acts > :last-child')?.remove(); // "Leave it" would say the same as "Keep"
  }
  private bring() {
    const box = h<HTMLTextAreaElement>('textarea', {
      rows: '5',
      placeholder: 'VELNIAS1:\u2026',
      'aria-label': 'A character as text',
    });
    this.app.ui.sheet(
      plainCard('Bring someone in', h('p', null, 'Paste a character you copied out of another browser.'), box),
      [
        [
          'Bring them in',
          () => {
            const c = Saves.unpack(box.value);
            if (!c) return this.app.ui.hud.toast('That is not one of ours.', 'bad');
            if (Saves.list().some(q => q.id === c.id)) c.id = c.id + '-' + Math.random().toString(36).slice(2, 6);
            Saves.put(c);
            this.show('list');
            this.land();
            this.app.ui.hud.toast(`${c.name} is here.`, 'gold');
          },
          'gold',
        ],
      ],
    );
    box.focus();
  }
}
