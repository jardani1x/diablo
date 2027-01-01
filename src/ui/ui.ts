import type { App } from '../app';
import type { GameEvent } from '../sim/types';
import type { Thing } from '../sim/player';
import type { Item } from '../sim/loot';
import { SKILLS } from '../data/skills';
import { NPCS, NpcId } from '../data/quests';
import { CLUES } from '../data/story';
import { h, put } from './dom';
import { Tips } from './tips';
import { Hud } from './hud';
import { Float } from './float';
import { AutoMap } from './map';
import type { Page } from './page';
import { Bag, Coffin, Shop } from './bag';
import { BoxPage, MatePage } from './box';
import { CharPage, JournalPage, OptionsPage, SkillPage, BellPage } from './pages';
import { CreditsPage } from './credits';
import { Talk } from './talk';
import { Hints } from './hints';
import { Hands } from './hands';
import { Gather } from './gather';
import { Look } from './look';
import './loot.css';
import { glass, iconOf } from './art';
import { skillCard } from './cards';
import { keyName } from './keys';

const ELEM: Record<string, string> = { fire: 'fire', cold: 'cold', light: 'lightning', pois: 'poison' };

export class Ui {
  root = h('div#ui');
  tips: Tips;
  float: Float;
  map: AutoMap;
  hud: Hud;
  pages: Record<string, Page> = {};
  bag: Bag;
  talk: Talk;
  hints: Hints;
  hands: Hands;
  /** The one question about gear on the ground, and the card for what lies there. */
  gather: Gather;
  look: Look;
  dirty = false;
  private sheetEl: HTMLElement | null = null;
  private chooser: HTMLElement | null = null;
  hoverSkill: string | null = null;
  private curEl = h('div#padcursor', { hidden: true });
  private cur = { x: 0, y: 0 };

  constructor(public app: App) {
    this.tips = new Tips(this.root);
    this.float = new Float(app);
    this.map = new AutoMap(app);
    this.hud = new Hud((this.app = this.bindSelf(app)));
    this.bag = new Bag(this);
    this.talk = new Talk(this);
    this.hints = new Hints(app);
    this.gather = new Gather(app);
    this.look = new Look(app);
    for (const p of [
      new CharPage(this),
      this.bag,
      new SkillPage(this),
      new JournalPage(this),
      new OptionsPage(this),
      new CreditsPage(this),
      new BellPage(this),
      new Coffin(this),
      new Shop(this),
      new BoxPage(this),
      new MatePage(this),
    ]) {
      this.pages[p.id] = p;
      this.root.appendChild(p.el);
    }
    this.root.append(
      this.float.cv,
      this.map.big,
      this.hud.root,
      this.map.box,
      this.map.leaf,
      this.look.names,
      this.look.el,
      this.gather.el,
      this.talk.el,
      this.curEl,
    );
    this.root.appendChild(this.bag.tray);
    // cards float above everything
    this.root.appendChild(this.tips.el);
    this.root.addEventListener('contextmenu', e => e.preventDefault());
    // with something open, Tab starts in it, and not at the far end of the bar underneath
    addEventListener('keydown', e => {
      if (e.code !== 'Tab' || e.ctrlKey || e.altKey || this.modal || !this.anyOpen) return;
      const l = [...this.root.querySelectorAll<HTMLElement>('.page:not([hidden]), #mapleaf:not([hidden])')];
      if (l.some(p => p.contains(document.activeElement))) return;
      const b = l
        .flatMap(p => [...p.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, [tabindex="0"]')])
        .filter(q => q.offsetParent);
      if (!b.length) return;
      e.preventDefault();
      b[e.shiftKey ? b.length - 1 : 0].focus();
    });
    for (const id of ['#cluster', '#belt'])
      this.hud.root.querySelector(id)!.addEventListener('pointerdown', ev => {
        const e = ev as PointerEvent;
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-slot],[data-press]');
        if (!b) return;
        e.preventDefault();
        if (b.dataset.press) app.press(b.dataset.press);
        else if (app.input.skillAt(+b.dataset.slot!)) app.input.slotDown(+b.dataset.slot!, e);
        else this.toggle('skill');
      });
    this.hands = new Hands(this);
  }
  /** The HUD asks for `app.ui` while the UI is still being built. */
  private bindSelf(app: App) {
    app.ui = this;
    return app;
  }

  // ------------------------------------------------------------ pages
  isOpen(id: string) {
    return id === 'map' ? this.map.open : !!this.pages[id]?.shown;
  }
  get anyOpen() {
    return this.map.open || Object.values(this.pages).some(p => p.shown);
  }
  /** Something that must be answered before play goes on. */
  get modal() {
    return this.talk.active || !!this.sheetEl || this.isOpen('options') || this.isOpen('credits');
  }
  get sheeted() {
    return !!this.sheetEl;
  }
  get wide() {
    return innerWidth >= 900;
  }
  /** Room for a page at either side, with the hero still to be seen between them. */
  get pair() {
    return innerWidth >= 940 * Math.max(1, Math.min(1.22, this.hud.k)) + 200;
  }
  /** A phone on its side. */
  get low() {
    return innerHeight <= 460 && innerWidth > 560;
  }
  /** What a phone keeps for its camera, left and right together. */
  edges = 0;
  /** And for the camera and the home bar, above and below. */
  sills = 0;
  /** The page that brought the bag along with it. */
  private brought = '';
  /** One page has one side of a window that is not very wide: the hero is moved out from behind it. */
  private clearView() {
    const l = Object.values(this.pages).filter(p => p.shown),
      st = this.app.stage;
    let px = 0;
    if (l.length === 1 && this.wide) {
      const r = l[0].el.getBoundingClientRect(),
        c = innerWidth / 2;
      px = Math.round(l[0].side === 'right' ? Math.max(0, c - r.left + 90) : Math.min(0, c - r.right - 90));
    }
    if (st.ready) st.makeWay(px);
  }
  /** How tall a page may be, in pixels. `full` pages may cover the shelf. */
  room(full = false) {
    return innerHeight - 16 - this.sills - (full || this.app.compact || innerHeight <= 690 ? 0 : 158 * this.hud.k);
  }
  open(id: string) {
    const p = this.pages[id];
    const alone = id === 'options' || id === 'credits'; // (these need no hero)
    if (!p || (!this.app.g && !alone)) return;
    this.closeChooser();
    this.tips.hide();
    for (const q of Object.values(this.pages))
      if (q.shown && q !== p && (q.side === p.side || !this.pair || alone)) this.close(q.id);
    if (!this.map.over) this.map.show(false);
    p.shown = true;
    p.el.hidden = false;
    p.opened();
    p.render();
    this.bag.pin();
    this.dirty = true; // (a page may say less with another beside it)
    this.app.audio.ui('page');
    this.app.input.release();
    // things go into these out of the bag, so the bag comes too
    if ((id === 'box' || id === 'mate') && this.pair && !this.isOpen('inv')) {
      this.open('inv');
      this.brought = id;
    }
    this.clearView();
  }
  close(id: string) {
    const p = this.pages[id];
    if (!p?.shown) return;
    p.shown = false;
    p.el.hidden = true;
    p.closed();
    this.tips.hide();
    this.hoverSkill = null;
    this.bag.cancelCarry();
    this.closeSheet();
    // leaving a counter puts your bag away too
    if (id === 'shop' || id === 'coffin' || id === this.brought) {
      this.brought = '';
      this.close('inv');
    }
    if (id === 'inv') {
      this.close('shop');
      this.close('coffin');
      this.brought = '';
    }
    this.bag.pin();
    this.clearView();
    this.app.audio.ui('close');
  }
  closeAll() {
    for (const id in this.pages) this.close(id);
    this.map.show(false);
    this.closeChooser();
    this.closeSheet();
  }
  toggle(id: string) {
    if (!this.app.g || this.talk.active) return;
    if (id === 'overlay') {
      this.map.show(!this.map.over, true);
      this.app.audio.ui(this.map.over ? 'page' : 'close');
      return;
    }
    if (id === 'map') {
      const on = !this.map.open;
      if (on) for (const k in this.pages) this.close(k);
      this.map.show(on);
      this.app.audio.ui(on ? 'page' : 'close');
      return;
    }
    if (this.isOpen(id)) this.close(id);
    else this.open(id);
  }
  /** Clicking back on the world puts the book away. */
  closeSoft() {
    this.closeChooser();
    if (this.app.set.hold || !this.wide) for (const id in this.pages) this.close(id);
  }
  escape() {
    if (this.bag.carrying) this.bag.cancelCarry();
    else if (this.sheetEl) this.closeSheet();
    else if (this.chooser || this.hands.open) this.closeChooser();
    else if (this.look.pinned >= 0) this.look.drop();
    else if (this.bag.deselect()) this.app.audio.ui('close');
    else if (this.talk.active) this.talk.escape();
    else if (this.map.open || this.map.over) this.map.show(false);
    else if (this.anyOpen) for (const id in this.pages) this.close(id);
    else this.open('options');
  }
  refresh() {
    this.dirty = false;
    for (const p of Object.values(this.pages)) if (p.shown) p.render();
    this.hands.refresh();
    this.bag.pin();
    this.tips.refresh();
  }

  /** The errand to keep in sight when there is no time for all of them. */
  pin(id: string) {
    const g = this.app.g!;
    g.ch.pin = id;
    g.save();
    this.app.audio.ui('click');
    this.dirty = true;
  }

  // ------------------------------------------------------------ small things
  npcName(id: NpcId) {
    return NPCS[id].name;
  }
  describe(t: Thing): string | null {
    const g = this.app.g!;
    if (t.k === 'npc') {
      const u = g.w.get(t.id);
      return u ? 'Talk to ' + u.name : null;
    }
    if (t.k === 'exit') return g.level.exits[t.id]?.label ?? null;
    if (t.k === 'item') {
      const it = g.w.items.find(q => q.id === t.id);
      return it?.item ? 'Take ' + (it.item as Item).name : null;
    }
    return g.w.objs.find(o => o.id === t.id)?.name ?? null;
  }
  stick(x: number, y: number, dx: number, dy: number) {
    const s = this.hud.root.querySelector<HTMLElement>('#stick')!;
    s.classList.toggle('on', x >= 0);
    if (x < 0) {
      s.style.left = s.style.top = '';
      (s.firstElementChild as HTMLElement).style.transform = '';
      return;
    }
    s.style.left = x + 'px';
    s.style.top = y + 'px';
    // the boss stays inside the rim
    const k = (s.offsetWidth * 0.27) / Math.max(46, Math.hypot(dx, dy));
    (s.firstElementChild as HTMLElement).style.transform = `translate(${dx * k}px,${dy * k}px)`;
  }

  /** A card with things to do about it. For thumbs, keyboards and gamepads. */
  sheet(card: HTMLElement, acts: [string, () => void, string?][]) {
    this.closeSheet();
    this.tips.hide();
    const row = h(
      'div.acts',
      null,
      acts.map(([s, f, c]) => h('button.btn' + (c ? '.' + c : ''), { onclick: () => (this.closeSheet(), f()) }, s)),
      h('button.btn.quiet', { onclick: () => this.closeSheet() }, 'Back'),
    );
    this.sheetEl = h(
      'div.sheetwrap',
      { onpointerdown: (e: Event) => e.target === this.sheetEl && this.closeSheet() },
      h('div.sheet', { role: 'dialog' }, card, row),
    );
    this.root.insertBefore(this.sheetEl, this.tips.el);
    row.querySelector('button')?.focus({ preventScroll: true });
  }
  closeSheet() {
    this.sheetEl?.remove();
    this.sheetEl = null;
  }

  /** Which skill goes in a window. */
  choose(slot: number, at: HTMLElement) {
    if (slot === 0 || slot === 1) return this.hands.show(slot);
    const had = this.chooser?.dataset.slot === String(slot);
    this.closeChooser();
    if (had) return;
    const g = this.app.g!;
    const ids = [
      'strike',
      ...Object.keys(g.ch.skills).filter(id => g.ch.skills[id] > 0 && SKILLS[id] && !SKILLS[id].passive),
    ];
    const put = (id: string | null) => {
      g.bind(slot, id);
      this.closeChooser();
      this.dirty = true;
      this.app.audio.ui('click');
    };
    const c = h(
      'div.chooser',
      { 'data-slot': String(slot) },
      h('p', null, 'What goes here?'),
      h(
        'div',
        null,
        ids.map(id => {
          const b = h<HTMLButtonElement>(
            'button.arch' + (g.ch.binds[slot] === id ? '.on' : ''),
            { onclick: () => put(id), 'aria-label': SKILLS[id].name },
            glass(iconOf(SKILLS[id], g.u.weaponKind), 48),
          );
          this.skillTip(b, id, []);
          return b;
        }),
      ),
      slot > 0 && g.ch.binds[slot] ? h('button.btn.quiet', { onclick: () => put(null) }, 'Leave it empty') : null,
    );
    this.chooser = c;
    this.root.insertBefore(c, this.tips.el);
    const r = at.getBoundingClientRect();
    const b = c.getBoundingClientRect();
    c.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, r.left + r.width / 2 - b.width / 2)) + 'px';
    c.style.top = Math.max(6, r.top - b.height - 12) + 'px';
  }
  closeChooser() {
    this.hoverSkill = null; // what was under the pointer goes with it, and nothing says so
    this.hands.close();
    this.chooser?.remove();
    this.chooser = null;
  }
  /** Remembers which skill is under the pointer, so a number key can bind it. */
  skillTip(el: HTMLElement, id: string, hints: string[]) {
    this.tips.on(el, () => skillCard(this.app.g!, id, { hints }));
    el.addEventListener('pointerenter', () => (this.hoverSkill = id));
    el.addEventListener('pointerleave', () => (this.hoverSkill = null));
  }
  bindHover(slot: number): boolean {
    const id = this.hoverSkill;
    const g = this.app.g;
    if (!id || !g || !(this.isOpen('skill') || this.chooser || this.hands.open)) return false;
    if (!g.ch.skills[id] || SKILLS[id].passive) return true;
    g.bind(slot, id);
    this.dirty = true;
    this.app.audio.ui('click');
    return true;
  }
  dropCarried(): boolean {
    return this.bag.dropOnGround();
  }

  // ------------------------------------------------------------ gamepad pointer for pages
  padCursor(ax: number, ay: number, a: boolean, x: boolean) {
    const c = this.curEl;
    if (c.hidden) {
      c.hidden = false;
      this.cur = { x: innerWidth / 2, y: innerHeight / 2 };
    }
    this.cur.x = Math.max(4, Math.min(innerWidth - 4, this.cur.x + ax * 13));
    this.cur.y = Math.max(4, Math.min(innerHeight - 4, this.cur.y + ay * 13));
    c.style.transform = `translate(${this.cur.x}px,${this.cur.y}px)`;
    // against the edge of the screen it takes the map along
    if (this.map.open)
      this.map.nudge(
        this.cur.x < 6 || this.cur.x > innerWidth - 6 ? -ax * 10 : 0,
        this.cur.y < 6 || this.cur.y > innerHeight - 6 ? -ay * 10 : 0,
      );
    const el = document.elementFromPoint(this.cur.x, this.cur.y);
    const b = el?.closest<HTMLElement>('button,[role=button],input,select');
    if (b && document.activeElement !== b) b.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
    if (a) (b ?? (el as HTMLElement | null))?.click();
    if (x && b) b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  }

  // ------------------------------------------------------------ events and frames
  event(e: GameEvent) {
    const g = this.app.g!;
    this.float.event(e);
    this.hints.event(e);
    const hud = this.hud;
    hud.rule.event(e);
    switch (e.t) {
      case 'toast':
        hud.toast(e.s, e.k);
        break;
      case 'nope':
        hud.nope(e.k, e.arg);
        break;
      case 'travel':
        hud.title(e.name, e.lvl && !g.inTown ? `${e.sub ? e.sub + ' ' : ''}Level ${e.lvl}` : (e.sub ?? ''));
        if (e.omens?.length) hud.toast(e.omens.map((o: { name: string }) => o.name ?? o).join(', '), 'bad');
        this.map.reset();
        this.float.reset();
        this.look.reset();
        this.close('shop');
        this.close('coffin');
        break;
      case 'levelup':
        hud.toast(`Level ${e.lvl}`, 'level');
        break;
      case 'quest':
        this.talk.quest(e.id, e.k);
        break;
      case 'talk':
        this.talk.npc(e.npc, e.u);
        break;
      case 'read':
        this.talk.read(e.title, e.text, e.k, e.lit);
        break;
      case 'openStash':
        this.open('coffin');
        if (this.pair) this.open('inv');
        break;
      case 'openMap':
        this.open('bells');
        break;
      case 'litany':
        this.talk.litany(e.id);
        break;
      case 'death':
        this.closeAll();
        this.talk.death(e);
        break;
      case 'ending':
        this.closeAll();
        this.talk.ending();
        break;
      case 'dusk':
        this.talk.dusk(e);
        break;
      case 'emberFull':
        hud.toast(
          this.app.compact || this.app.input.pad
            ? 'The lantern is full'
            : `The lantern is full. ${keyName(this.app.set, 'dawn')} lets the Dawn out`,
          'now',
        );
        break;
      case 'boss':
        hud.toast(`${e.name} is awake`, 'warn');
        break;
      case 'immune': {
        const q = g.w.get(e.u);
        if (q?.rank || q?.boss) hud.toast(`${q.name} is immune to ${ELEM[e.e as string] ?? e.e}`, 'now');
        break;
      }
      case 'clue':
        if (CLUES[e.id]) hud.toast(`Written in the journal: ${CLUES[e.id].title}`, 'gold');
        break;
      // what is picked up one after another is one thing to read
      case 'gold':
        hud.notes.take({ gold: e.n });
        break;
      case 'phial':
        hud.notes.take({ phial: e.k });
        break;
      case 'got':
        if (!e.took) hud.toast(`You are given ${e.it.name}`, 'gold');
        else hud.notes.take({ s: e.it.name, k: 'q' + (e.it.q === 5 ? 3 : e.it.q) });
        break;
    }
    if (/^(got|pickup|gear|learn|gold|coin|equip|socket|anvil|levelup|quest|drink|phial|gotitem)$/.test(e.t))
      this.dirty = true;
  }

  update(dt: number, t: number) {
    if (!this.app.g) return;
    this.hud.update(dt, t);
    this.map.update(dt);
    this.gather.update();
    this.look.update(dt);
    this.float.draw(dt);
    this.talk.update(dt);
    this.hints.update(dt);
    if (this.dirty) this.refresh();
    // whether the world waits is up to the player (Options), so it is said where they are looking
    if (this.anyOpen)
      for (const p of Object.values(this.pages))
        if (p.shown)
          put(
            p.waits,
            'text',
            this.app.g.inTown
              ? ''
              : this.app.held
                ? 'The dark waits while you read'
                : 'Nothing out there waits for you',
          );
    if (!(this.app.input.pad && (this.anyOpen || this.modal))) this.curEl.hidden = true;
  }
  resize(w: number, hgt: number, dpr: number) {
    this.hud.resize(w, hgt);
    this.float.resize(w, hgt, dpr);
    this.map.resize(w, hgt, dpr);
    this.tips.hide();
    const c = getComputedStyle(this.hud.root);
    this.edges = (parseFloat(c.scrollPaddingLeft) || 0) + (parseFloat(c.scrollPaddingRight) || 0);
    this.sills = (parseFloat(c.scrollPaddingTop) || 0) + (parseFloat(c.scrollPaddingBottom) || 0);
    // a window made narrower than two pages keeps the one that matters
    if (!this.pair && this.isOpen('inv'))
      for (const id of ['coffin', 'shop', 'box', 'mate'])
        if (this.isOpen(id)) {
          const b = this.pages.inv;
          b.shown = false;
          b.el.hidden = true;
          this.brought = '';
          this.bag.cancelCarry();
        }
    if (this.app.g) this.refresh();
    this.clearView();
  }
  reset() {
    this.closeAll();
    this.talk.reset();
    this.hud.reset();
    this.float.reset();
    this.map.reset();
    this.hints.reset();
    this.gather.reset();
    this.look.reset();
  }
}
