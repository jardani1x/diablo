import type { App } from '../app';
import type { Unit } from '../sim/types';
import { clamp } from '../core/math';
import { SKILLS } from '../data/skills';
import { OMEN } from '../data/omens';
import { MONSTERS } from '../data/monsters';
import { NPCS } from '../data/quests';
import { ZONES } from '../data/zones';
import { skillRank, xpNext, MAX_LEVEL } from '../sim/character';
import { CLASSES } from '../data/classes';
import { add, fill, h, num, put } from './dom';
import { itemKey } from '../render/drops';
import { artFit, glass, hasGlass, setGlass } from './art';
import { plainCard, ruleCard, skillCard } from './cards';
import { keyName } from './keys';
import { Lantern } from './lantern';
import { Fray, goals, Notices, oneLine, pressed } from './notices';
import './hud.css';

/** Where the openings are in the shelf (tools/blender/people/orbs.py has the same numbers), 100 px to the unit.
    Two tall ones for the two hands, four small ones for the rest, a knob at either end. */
const TALL = [-2.17, -1.21], SMALL = [0.95, 1.44, 1.93, 2.42], KNOB = 2.93;
const X = (x: number) => (x + 3.32) * 100;
const Y = (y: number) => (1.78 - y) * 100;
/** Under this much of it, life is low; it has to come back to half before that is worth saying again. */
const LOW = 0.3;

type RGB = [number, number, number];
/** A glass globe of something, set in stone in a bottom corner. The surface tilts and slops when the level jumps or the bearer runs. */
class Orb {
  el: HTMLElement;
  globe: HTMLButtonElement;
  cv = h<HTMLCanvasElement>('canvas');
  text = h('span.amount');
  pips = h('span.pips');
  left = h('span.left');
  kbd = h('kbd');
  private q = this.cv.getContext('2d')!;
  private lvl = 1;
  private tilt = 0;
  private tv = 0;
  private amp = 0;
  private bub = Array.from({ length: 9 }, (_, i) => ({ x: Math.sin(i * 2.4) * 0.66, y: (i * 0.37) % 1, s: 0.6 + ((i * 0.61) % 1) }));
  private last = '';
  /** What is wrong, in a word; the colour of the glass alone would not tell everybody. */
  cry = h('span.cry');
  constructor(private kind: 'life' | 'mana', onclick: () => void) {
    this.globe = h<HTMLButtonElement>('button.globe', { onclick, 'aria-label': kind === 'life' ? 'Life. Drink a red phial' : 'Mana. Drink a blue phial' }, this.cv, this.text, this.cry);
    this.el = h('div.orb.' + kind, null, this.globe, h('i.seat'), h('span.supply', null, this.pips, h('b.nil', null, 'None'), this.kbd), this.left);
  }
  update(dt: number, t: number, cur: number, max: number, phials: number, cap: number, c0: RGB, c1: RGB, moving: number, cool: number, shield = 0) {
    const f = clamp(cur / Math.max(1, max), 0, 1);
    const d = f - this.lvl;
    this.lvl += d * Math.min(1, dt * 9);
    this.amp = Math.min(1, this.amp + Math.abs(d) * dt * 26 + moving * dt * 0.7) * Math.exp(-dt * 1.5);
    this.tv += (-this.tilt * 34 - this.tv * 2.6 + moving * Math.sin(t * 9) * 7 + d * 30) * dt;
    this.tilt = clamp(this.tilt + this.tv * dt, -0.5, 0.5);
    put(this.text, 'text', `${num(Math.max(0, cur))}`);
    const s = `${phials}/${cap}/${cool > 0.02 ? 1 : 0}`;
    if (s !== this.last) {
      this.last = s;
      fill(this.pips, Array.from({ length: Math.max(cap, phials) }, (_, i) => h('i' + (i < phials ? '.on' : ''))));
      this.left.textContent = String(phials);
      this.el.classList.toggle('cool', cool > 0.02);
      this.el.classList.toggle('dry', !phials);
    }
    // one drawing unit is a hundredth of the globe, whatever size the page gives it
    const px = Math.max(40, Math.round((this.cv.clientWidth || 120) * this.scale * Math.min(2, devicePixelRatio || 1)));
    if (this.cv.width !== px) this.cv.width = this.cv.height = px;
    const q = this.q;
    q.setTransform(px / 100, 0, 0, px / 100, 0, 0);
    q.clearRect(0, 0, 100, 100);
    const c = 50, r = 50;
    q.save();
    q.beginPath();
    q.arc(c, c, r, 0, 6.2832);
    q.clip();
    const bg = q.createRadialGradient(c, c + 8, 4, c, c, 54);
    bg.addColorStop(0, `rgb(${c0[0] * 0.4 + 18},${c0[1] * 0.4 + 14},${c0[2] * 0.4 + 16})`);
    bg.addColorStop(1, 'rgb(7,5,7)');
    q.fillStyle = bg;
    q.fillRect(0, 0, 100, 100);
    const y0 = c + r - this.lvl * r * 2;
    const surf = (o: number, ph: number, k: number) => {
      q.beginPath();
      q.moveTo(-2, 102);
      for (let x = -2; x <= 102; x += 4) q.lineTo(x, y0 + o + (x - c) * this.tilt * 0.5 * k + Math.sin(x * 0.12 + t * 4.2 + ph) * (0.6 + 5 * this.amp) * k + Math.sin(x * 0.055 - t * 2.6 + ph) * (0.7 + 3.4 * this.amp));
      q.lineTo(102, 102);
      q.closePath();
    };
    if (this.lvl > 0.004) {
      surf(-2.2, 1.7, -0.8);
      q.fillStyle = `rgb(${c0[0] * 0.7 + c1[0] * 0.25},${c0[1] * 0.7 + c1[1] * 0.25},${c0[2] * 0.7 + c1[2] * 0.25})`;
      q.fill();
      surf(0, 0, 1);
      // thick liquid: bright where the light comes through low on the right, nearly black round the edge
      const g = q.createRadialGradient(c + 10, c + 16, 3, c, c, 52);
      g.addColorStop(0, `rgb(${c1.join()})`);
      g.addColorStop(0.42, `rgb(${c0.map((v, i) => Math.round(v * 0.5 + c1[i] * 0.5)).join()})`);
      g.addColorStop(1, `rgb(${c0.map(v => Math.round(v * 0.62)).join()})`);
      q.fillStyle = g;
      q.fill();
      q.save();
      q.clip();
      q.globalCompositeOperation = 'lighter';
      // slow smoke turning over inside it
      for (let i = 0; i < 4; i++) {
        const a = t * (0.16 + i * 0.05) * (i % 2 ? -1 : 1) + i * 1.7;
        const x = c + Math.cos(a) * 20, y = c + 12 + Math.sin(a * 1.3) * 18;
        const gl = q.createRadialGradient(x, y, 1, x, y, 22);
        gl.addColorStop(0, `rgba(${c1.join()},.2)`);
        gl.addColorStop(1, 'rgba(0,0,0,0)');
        q.fillStyle = gl;
        q.fillRect(0, 0, 100, 100);
      }
      for (const b of this.bub) {
        b.y -= dt * (0.08 + this.amp * 0.8) * b.s;
        if (b.y < 0) b.y = 1;
        q.fillStyle = `rgba(${c1.join()},.32)`;
        q.beginPath();
        q.arc(c + b.x * 42 + Math.sin(t * 2 + b.s * 9) * 2, c + r - b.y * this.lvl * r * 2, 0.8 + b.s * 1.1, 0, 6.2832);
        q.fill();
      }
      q.strokeStyle = `rgba(${c1.join()},.55)`;
      q.lineWidth = 1.2;
      surf(0, 0, 1);
      q.stroke();
      q.restore();
    }
    if (shield > 0) {
      q.strokeStyle = `rgba(255,226,150,${0.25 + 0.6 * Math.min(1, shield)})`;
      q.lineWidth = 4;
      q.beginPath();
      q.arc(c, c, r - 2.5, 0, 6.2832);
      q.stroke();
    }
    // a tide-mark where it begins to be too little, and thorns all round once it is
    if (this.kind === 'life') {
      const y = c + r - LOW * r * 2, x = Math.sqrt(r * r - (y - c) * (y - c)), low = f < LOW && cur > 0;
      q.strokeStyle = low ? 'rgba(245,232,205,.95)' : 'rgba(245,232,205,.5)';
      q.lineWidth = 1.6;
      q.beginPath();
      for (const s of [-1, 1]) q.moveTo(c + s * (x - 1), y), q.lineTo(c + s * (x - 10), y);
      q.stroke();
      if (low) {
        q.fillStyle = '#efe0bf';
        q.strokeStyle = 'rgba(10,4,4,.9)';
        q.lineWidth = 1;
        for (let i = 0; i < 16; i++) {
          const a = ((i + 0.5) / 16) * 6.2832, p = (k: number, w: number) => [c + Math.cos(a + w) * k, c + Math.sin(a + w) * k] as const;
          q.beginPath();
          q.moveTo(...p(r, -0.11));
          q.lineTo(...p(r - (i % 2 ? 9 : 13), 0));
          q.lineTo(...p(r, 0.11));
          q.closePath();
          q.stroke();
          q.fill();
        }
      }
    }
    const rim = q.createRadialGradient(c, c, 28, c, c, 50);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(0.72, 'rgba(0,0,0,.22)');
    rim.addColorStop(1, 'rgba(0,0,0,.86)');
    q.fillStyle = rim;
    q.fillRect(0, 0, 100, 100);
    // the window shining on the glass
    q.globalCompositeOperation = 'lighter';
    const hi = q.createRadialGradient(32, 25, 0, 32, 25, 20);
    hi.addColorStop(0, 'rgba(255,248,235,.5)');
    hi.addColorStop(0.35, 'rgba(255,240,220,.16)');
    hi.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = hi;
    q.fillRect(0, 0, 100, 100);
    q.lineWidth = 2;
    q.lineCap = 'round';
    q.strokeStyle = 'rgba(255,240,220,.2)';
    q.beginPath();
    q.arc(c, c, r - 7, 0.5, 1.3);
    q.stroke();
    q.restore();
  }
  /** How much the page enlarges this orb, so that it is drawn sharp. */
  scale = 1;
}

/** A seal that goes dark when used and brightens again from the bottom up.
    What can be used at this moment has a flame standing on it. What cannot says why: an empty drop for too little mana, a crossed nail for the wrong weapon. */
export class Pane {
  el: HTMLButtonElement;
  dark = h('i.glass.dark');
  lit = h('i.glass.lit');
  num = h('b.count');
  private was = 0;
  private id = '';
  private square: boolean;
  constructor(sel: string, public width: number, props: Record<string, unknown>, ...kids: Node[]) {
    this.square = /\.(round|square)\b/.test(sel);
    this.el = h<HTMLButtonElement>('button.' + sel, props, this.dark, this.lit, h('i.flash'), h('i.mark'), this.num, h('i.wick'), kids);
  }
  icon(id: string | null) {
    if (id === this.id) return;
    this.id = id ?? '';
    this.el.classList.toggle('none', !id);
    if (id) for (const e of [this.dark, this.lit]) setGlass(e, id, this.width, this.square);
  }
  private held = '';
  private art: HTMLElement | null = null;
  /** The plain blow is struck with whatever is in the hand, so that is what is on the button. */
  arm(key: string) {
    if (key === this.held) return;
    this.held = key;
    this.art?.remove();
    this.art = key ? h('i.arm', null, artFit(key, this.width * 0.86, this.width * 1.12, 2)) : null;
    if (this.art) this.lit.after(this.art);
  }
  /** `left` is the part of the wait still to go, 0 to 1. */
  cool(left: number, secs = 0) {
    const v = Math.round(clamp(left, 0, 1) * 100);
    put(this.lit, '--gone', v + '%');
    put(this.el, '.cooling', v > 0);
    if (this.was > 0 && v === 0) {
      this.el.classList.remove('back');
      void this.el.offsetWidth;
      this.el.classList.add('back');
    }
    this.was = v;
    put(this.num, 'text', secs > 0.95 ? Math.ceil(secs) : '');
  }
  /** Whether anything but the wait stands in the way. `away` is a place where nobody fights. */
  able(why: '' | 'dry' | 'wrong' | 'away') {
    put(this.el, '.dry', why === 'dry');
    put(this.el, '.wrong', why === 'wrong');
    put(this.el, '.away', why === 'away');
    put(this.el, '.ready', !why && !this.was && !!this.id);
  }
}

const mouse = (side: 0 | 1) => {
  const s = h('span.mouse' + (side ? '.r' : '.l'), { 'aria-hidden': 'true' });
  add(s, [h('i')]);
  return s;
};
const AIL: [string, string, string, (u: Unit) => number][] = [
  ['chill', 'ail_chill', 'Chilled: slower in everything', () => 0],
  ['burn', 'ail_burn', 'Burning', () => 0],
  ['poison', 'ail_poison', 'Poisoned', () => 0],
  ['bleed', 'ail_bleed', 'Bleeding: worse if you run', () => 0],
  ['shock', 'ail_shock', 'Shocked: you take more damage', () => 0],
  ['slow', 'ail_slow', 'Slowed', () => 0],
];

const ELEM_WORD: Record<string, string> = { fire: 'Fire', cold: 'Cold', light: 'Lightning', pois: 'Poison' };
const NAMES = { place: (z: string) => ZONES[z]?.name ?? '', who: (n: string) => NPCS[n as keyof typeof NPCS]?.name ?? '' };
export class Hud {
  root = h('div#hud');
  bar = h('div.predella');
  life: Orb;
  mana: Orb;
  slots: Pane[] = [];
  pad: Pane[] = [];
  sun: Lantern;
  sun2: Lantern;
  dodge: Pane;
  dodge2: Pane;
  portal: Pane;
  /** On the belt, for thumbs: a red phial, a blue one, the dawn, the way home. */
  red2: Pane;
  blue2: Pane;
  door2: Pane;
  private stock = { red: h('b.stock'), blue: h('b.stock') };
  use = h<HTMLButtonElement>('button.usebtn', { hidden: true });
  private lvl = h('span.lvl');
  private xp = h('i');
  private xpWrap: HTMLElement;
  private stamI = h('i');
  private stam = h('span.stam', null, this.stamI);
  private tImm = h('p.imm', { hidden: true });
  private buffs = h('div#buffs');
  private res = h('div#res');
  private target = h('div#target', { hidden: true });
  private tName = h('p.name');
  private tSub = h('p.sub');
  private tBar = h('i');
  private tLag = h('i.lag');
  private track = h('div#track');
  private toasts = h('div#toasts', { role: 'status', 'aria-live': 'polite' });
  private zone = h('div#zonename', { hidden: true });
  hint = h('div#hint', { hidden: true });
  menu = h('nav#menu', { 'aria-label': 'Pages' });
  /** What was said, what is waiting to be, and everything there has been. */
  notes = new Notices(() => ({ at: this.app.g?.ch.time ?? 0, where: this.app.g?.zone.name ?? '' }));
  private fray = new Fray();
  /** Somebody is trying to kill the hero: whatever can wait, waits. */
  get fighting() {
    return this.fray.on;
  }
  private menuPts: Record<string, HTMLElement> = {};
  private keys: [HTMLElement, string][] = [];
  private keyT = 0;
  private buffEls = new Map<string, { el: HTMLElement; b: HTMLElement; n: HTMLElement; s: HTMLElement }>();
  private noteEls = new Map<number, HTMLElement>();
  private noteRev = -1;
  private idling = 0;
  private lag = 1;
  private tid = -1;
  private tKeep = 0;
  private zoneT = 0;
  private trackKey = '';
  private resKey = '';
  private nopeT = 0;
  private lowSaid = false;
  /** How many errands there is room to write out in full. */
  private lines = 3;
  k = 1;

  constructor(private app: App) {
    const press = (p: string) => () => app.press(p);
    const key = (id: string, e = h('kbd')) => (this.keys.push([e, id]), e);
    this.life = new Orb('life', press('red'));
    this.mana = new Orb('mana', press('blue'));
    key('red', this.life.kbd);
    key('blue', this.mana.kbd);
    const shelf = h('div.shelf');
    [...TALL, ...SMALL].forEach((x, i) => {
      const tall = i < 2, w = tall ? 80 : 45;
      const p = new Pane('slot.arch' + (tall ? '.tall' : '.small'), w, { onclick: () => app.ui.choose(i, p.el), oncontextmenu: (e: Event) => e.preventDefault() }, tall ? mouse(i as 0 | 1) : key('skill' + i));
      p.el.style.cssText = `left:${X(x) - w / 2}px;top:${tall ? Y(1.24) : Y(0.995)}px`;
      app.ui.tips.on(p.el, () => this.slotCard(i));
      this.slots.push(p);
      shelf.appendChild(p.el);
    });
    this.sun = new Lantern('.big', { onclick: press('dawn'), 'aria-label': 'The Ember. Let the Dawn out when it is full' }, key('dawn'));
    this.sun.el.style.cssText = `left:${X(0) - 59}px;top:${Y(1.55)}px`;
    this.dodge = new Pane('knob.round', 42, { onclick: press('dodge'), 'aria-label': 'Sidestep' }, key('dodge'));
    this.dodge.icon('dodge');
    this.dodge.el.style.cssText = `left:${X(-KNOB) - 21}px;top:${Y(0.64) - 21}px`;
    this.portal = new Pane('knob.round', 42, { onclick: press('portal'), 'aria-label': 'Knock a door home' }, key('portal'));
    this.portal.icon('portal');
    this.portal.el.style.cssText = `left:${X(KNOB) - 21}px;top:${Y(0.64) - 21}px`;
    app.ui.tips.on(this.sun.el, () => this.sunCard());
    app.ui.tips.on(this.dodge.el, () => plainCard('Sidestep', h('p', null, 'Slip out of the way. Nothing touches you while you do it, and it breaks off any swing.'), h('footer', null, h('p.hint', null, keyName(app.set, 'dodge')))));
    app.ui.tips.on(this.portal.el, () => plainCard('The way back', h('p', null, 'Knock a door in the air to Lanthorn. It stays open until you come back through it.'), h('footer', null, h('p.hint', null, keyName(app.set, 'portal')))));
    this.xpWrap = h('div.xpbar', { role: 'img' }, this.lvl, this.stam, h('span.xp', null, this.xp));
    app.ui.tips.on(this.xpWrap, () => {
      const g_ = app.g!;
      const c = g_.ch;
      return plainCard(`Level ${c.lvl}`, h('p', null, c.lvl >= MAX_LEVEL ? 'There is nothing left to learn from them.' : `${num(c.xp)} of ${num(xpNext(c.lvl))} experience`), ...(g_.tireless ? [] : [h('p.dim', null, `Stamina ${Math.round(g_.u.data.stam ?? 0)} of ${Math.round(g_.u.data.stamMax ?? 0)}. Running spends it. ${keyName(app.set, 'run')} walks.`)]));
    });
    add(shelf, [this.dodge.el, this.portal.el, h('i.metal'), this.sun.el]);
    this.bar.appendChild(shelf);
    app.ui.tips.on(this.life.globe, () => this.vialCard('red'));
    app.ui.tips.on(this.mana.globe, () => this.vialCard('blue'));
    for (const [id, icon, name] of [['char', 'menu_char', 'Character'], ['inv', 'menu_inv', 'Belongings'], ['skill', 'menu_skill', 'Skills'], ['journal', 'menu_journal', 'Journal'], ['map', 'menu_map', 'Map'], ['options', 'menu_opt', 'Options']]) {
      const pt = h('b.pt', { hidden: true });
      this.menuPts[id] = pt;
      const b = h<HTMLButtonElement>('button', { onclick: () => app.ui.toggle(id), 'aria-label': name }, h('i.coin', null, glass(icon, 24, 'round')), pt, key(id));
      app.ui.tips.on(b, () => plainCard(name, h('p.hint', null, id === 'options' ? `${keyName(app.set, id)}, or Esc` : keyName(app.set, id))));
      this.menu.appendChild(b);
    }
    // who it is, how much is left of them, what is odd about them and what will not hurt them, all on one plate
    add(this.target, [this.tName, h('div.bar', null, this.tLag, this.tBar), this.tSub, this.tImm]);
    // for thumbs: the skills in one piece of tracery, and what is drunk or let loose on the belt between the orbs
    const cl = h('div#cluster');
    for (let i = 0; i < 6; i++) {
      const p = new Pane('padbtn.arch.p' + i, i ? 46 : 72, { 'data-slot': String(i) });
      this.pad.push(p);
      cl.appendChild(p.el);
    }
    this.dodge2 = new Pane('padbtn.round.pd', 46, { 'data-press': 'dodge', 'aria-label': 'Sidestep' });
    this.dodge2.icon('dodge');
    cl.append(this.dodge2.el, h('i.tracery'));
    const place = (press: string, icon: string, name: string, ...kids: Node[]) => {
      const p = new Pane('place.square', 36, { 'data-press': press, 'aria-label': name }, ...kids);
      p.icon(icon);
      return p;
    };
    this.red2 = place('red', 'phial_red', 'Drink a red phial', this.stock.red);
    this.blue2 = place('blue', 'phial_blue', 'Drink a blue phial', this.stock.blue);
    this.sun2 = new Lantern('.hand', { 'data-press': 'dawn', 'aria-label': 'The Ember. Let the Dawn out when it is full' });
    this.door2 = place('portal', 'portal', 'Knock a door home');
    const belt = h('div#belt', null, this.red2.el, this.blue2.el, this.sun2.el, this.door2.el);
    this.use.addEventListener('pointerdown', e => {
      e.preventDefault();
      app.press('interact');
    });
    // thumbs have no key for the journal: what is asked of you opens it
    this.track.addEventListener('click', () => {
      if (!app.compact) return;
      if (!app.ui.isOpen('journal')) (app.ui.pages.journal as unknown as { tab: string }).tab = 'errands';
      app.ui.toggle('journal');
    });
    // one course of stone along the bottom carries everything. On a desk these two wrappers are not there as far as the layout is concerned.
    const dais = h('div.dais', null, this.xpWrap, belt);
    const base = h('div.base', null, h('div.sill'), this.bar, dais, this.life.el, this.mana.el, this.res, this.menu, cl, this.use);
    // everything that is only words has a place of its own in one grid (hud.css), so that none of it can be laid over the rest
    add(this.root, [base, h('div#stick', null, h('i')), h('div#field', null, this.track, this.target, this.zone, this.buffs, h('div#word', null, this.toasts, this.hint))]);
    this.nameKeys();
  }
  /** Keys can be moved, so what is printed on the stone is looked up. */
  private nameKeys() {
    for (const [e, id] of this.keys) put(e, 'text', keyName(this.app.set, id));
  }

  private slotCard(i: number) {
    const g = this.app.g!;
    const id = g.ch.binds[i];
    const key = i === 0 ? 'Left button' : i === 1 ? 'Right button' : keyName(this.app.set, 'skill' + i);
    return id ? skillCard(g, id, { brief: true, hints: [key, 'Click to change'] }) : plainCard('An empty place', h('p', null, 'Click to put a skill here.'), h('footer', null, h('p.hint', null, key)));
  }
  private vialCard(k: 'red' | 'blue') {
    const g = this.app.g!;
    const u = g.u;
    const foot = h('footer', null, h('p.hint', null, `${keyName(this.app.set, k)}, or click`));
    return k === 'red' ? plainCard('Life', h('p', null, `${num(u.hp)} of ${num(u.maxHp)}`), h('p.dim', null, `A red phial gives back about a third. You have ${g.ch.red}.`), foot) : plainCard('Mana', h('p', null, `${num(u.mp)} of ${num(u.maxMp)}`), h('p.dim', null, `A blue phial gives back a third at once. You have ${g.ch.blue}.`), foot);
  }
  private sunCard() {
    const e = Math.floor(this.app.g!.ch.ember);
    return plainCard('Ember', h('p', null, 'Everything you kill gives back a little of the light it stole. When the lantern is full its doors open. Let it out, and for ten seconds it is day, you mend, and the dead burn.'), h('p.dim', null, e >= 100 ? 'It is full.' : `${e} parts in a hundred.`), h('footer', null, h('p.hint', null, `${keyName(this.app.set, 'dawn')}, or click`)));
  }

  resize(w: number, hgt: number) {
    this.k = clamp(Math.min(w / 1130, hgt / 790), 0.6, 1.45);
    const s = document.documentElement.style;
    s.setProperty('--k', this.k.toFixed(3));
    // pages grow a little on large screens, and stay clear of the shelf when there is room
    s.setProperty('--pk', clamp(this.k, 1, 1.22).toFixed(3));
    // what is written in the corners grows as well, and on a very wide screen all of it stands as if the screen were sixteen by nine: nobody can watch the middle and both ends
    const desk = !this.app.compact;
    s.setProperty('--z', desk ? clamp(1 + (this.k - 1) * 0.75, 1, 1.34).toFixed(3) : '1');
    s.setProperty('--side', (desk ? Math.max(0, Math.round(w / 2 - hgt * 0.9)) : 0) + 'px');
    s.setProperty('--clear', hgt > 690 ? '158px' : '0px');
    // thumbs: one size for the whole of the furniture, from a small phone to a tablet
    const low = w > hgt && hgt <= 460;
    // (what a phone keeps for its camera and its home bar comes back as a length, whatever the phone)
    const c = getComputedStyle(this.root), side = (parseFloat(c.scrollPaddingLeft) || 0) + (parseFloat(c.scrollPaddingRight) || 0), wide = w - side;
    // never so small that a thumb has less than 44 pixels: on a narrow phone the orbs give way instead (.tight)
    document.body.classList.toggle('tight', low ? wide < 720 : wide < 356);
    s.setProperty('--ck', (low ? clamp(Math.min(wide / 720, hgt / 360), Math.min(1, wide / 664), 1.12) : clamp(Math.min(wide / 372, hgt / 680), Math.min(1, wide / 316), 1.45)).toFixed(3));
    this.lines = hgt < 560 ? 1 : hgt < 700 ? 2 : 3;
    this.notes.max = this.app.compact ? (w < hgt && hgt < 700 ? 1 : 2) : hgt < 560 ? 2 : 3;
    this.trackKey = '\u0000';
    this.roofT = 0;
  }

  private roof: DOMRect[] = [];
  private roofT = 0;
  /** Names drawn over people keep out from under whatever is at the top of the screen: how far down one has to start. */
  below(x: number, y: number, w: number, hgt: number): number {
    const now = performance.now();
    if (now > this.roofT) {
      this.roofT = now + 300;
      this.roof = [this.menu, this.app.ui.map.box, this.track, this.target, this.hint].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height && r.top < innerHeight * 0.4).sort((a, b) => a.top - b.top);
    }
    for (const r of this.roof) if (x < r.right + 4 && x + w > r.left - 4 && y < r.bottom + 2 && y + hgt > r.top) y = r.bottom + 2;
    return y;
  }
  /** The middle of the free ground under the plate with a boss's name on it. What the boss says is written there. */
  stageLeft(): [number, number] {
    const now = performance.now();
    if (now > this.stageT) {
      this.stageT = now + 250;
      const r = this.target.getBoundingClientRect(), H = innerHeight;
      this.stageAt = r.height ? [r.left + r.width / 2, Math.max(r.bottom + 4, this.app.compact ? 0 : Math.min(H * 0.17, r.bottom + 40))] : [innerWidth / 2, H * 0.14];
    }
    return this.stageAt;
  }
  private stageAt: [number, number] = [0, 0];
  private stageT = 0;

  // ------------------------------------------------------------ events
  /** One line in passing. What can wait until nobody is swinging at the hero does: see notices.ts. */
  toast(s: string, k = '') {
    this.notes.add(s, k);
    if (this.app.state !== 'play' && !this.idling) this.idling = window.setInterval(() => this.idle(), 100);
  }
  /** On the title page nothing is played, so nothing else turns the clock. */
  private idle() {
    if (this.app.state !== 'play') this.notes.update(0.1, false);
    this.sayNotes();
    if (this.app.state !== 'play' && this.notes.shown.length) return;
    clearInterval(this.idling);
    this.idling = 0;
  }
  private sayNotes() {
    for (const n of this.notes.shown) {
      const e = this.noteEls.get(n.id);
      if (e) put(e, '.gone', n.left < 0.5);
    }
    if (this.noteRev === this.notes.rev) return;
    this.noteRev = this.notes.rev;
    for (const [id, e] of this.noteEls)
      if (!this.notes.shown.some(n => n.id === id)) {
        e.remove();
        this.noteEls.delete(id);
      }
    for (const n of this.notes.shown) {
      let e = this.noteEls.get(n.id);
      if (!e) {
        this.noteEls.set(n.id, (e = h('p')));
        this.toasts.appendChild(e);
      }
      put(e, 'text', n.s);
      put(e, 'class', n.k);
    }
  }
  title(name: string, sub: string) {
    fill(this.zone, h('h2', null, name), h('p', null, sub));
    this.zone.hidden = false;
    this.zone.classList.remove('go');
    void this.zone.offsetWidth;
    this.zone.classList.add('go');
    this.zoneT = 4.6;
  }
  /** The name of the place is on the screen. */
  get titled() {
    return this.zoneT > 0;
  }
  /** One line of advice. An empty one takes it away. */
  tip(s: string) {
    if (s) fill(this.hint, s);
    this.hint.hidden = !s;
  }
  nope(k: string, arg?: string) {
    if (this.nopeT > 0) return;
    this.nopeT = 0.5;
    const g = this.app.g!;
    const i = arg ? g.ch.binds.indexOf(arg) : -1;
    for (const p of [this.slots[i], this.pad[i]]) {
      if (!p) continue;
      p.el.classList.remove('no');
      void p.el.offsetWidth;
      p.el.classList.add('no');
    }
    const s = k === 'nophial' ? `No ${arg} phials left` : k === 'weapon' ? `That needs ${arg}` : k === 'mana' ? 'Not enough mana' : '';
    if (s) this.toast(s, 'bad');
  }

  // ------------------------------------------------------------ every frame
  update(dt: number, t: number) {
    const g = this.app.g;
    if (!g) return;
    const ch = g.ch;
    const u = g.u;
    const w = g.w;
    const touch = this.app.compact;
    const st = u.st;
    this.nopeT = Math.max(0, this.nopeT - dt);
    if ((this.keyT -= dt) <= 0) {
      this.keyT = 0.5;
      this.nameKeys();
    }
    this.fray.update(dt, pressed(g) || g.bellLeft() > 0);
    this.notes.update(dt, this.fighting);
    this.sayNotes();
    const cap = g.ctl.phialCap();
    const pois = w.hasBuff(u, 'poison') ? 1 : 0;
    const mv = u.moving ? 1 : 0;
    let sh = 0;
    for (const b of u.buffs) if (b.absorb) sh += b.absorb;
    const lf = u.hp / u.maxHp;
    const low = lf < LOW ? (this.app.set.calm ? 0.4 : 0.25 + 0.2 * Math.sin(t * 7)) : 0;
    // old blood and sapphire, neither of them bright
    const l0: RGB = pois ? [30, 46, 12] : [58 + low * 70, 2, 5];
    const l1: RGB = pois ? [118, 148, 44] : [140 + low * 100, 16 + low * 40, 13 + low * 20];
    this.life.scale = this.mana.scale = touch ? 1 : this.k;
    this.life.update(dt, t, u.hp, u.maxHp, ch.red, cap, l0, l1, mv, Math.max(0, (u.cds.phial_red ?? 0) - w.time), sh / u.maxHp);
    this.mana.update(dt, t, u.mp, u.maxMp, ch.blue, cap, [6, 13, 48], [32, 66, 142], mv, Math.max(0, (u.cds.phial_blue ?? 0) - w.time));
    put(this.life.el, '.low', lf < LOW && !g.dead);
    put(this.life.cry, 'text', g.dead ? '' : lf < LOW ? 'Low' : pois ? 'Poison' : '');
    if (lf < LOW && !g.dead && !this.lowSaid) {
      this.lowSaid = true;
      this.toast(!ch.red ? 'Life is low, and there are no red phials left' : touch || this.app.input?.pad ? 'Life is low' : `Life is low. ${keyName(this.app.set, 'red')} drinks a red phial`, 'warn');
    } else if (lf > 0.5) this.lowSaid = false;
    // skills
    const panes = touch ? this.pad : this.slots;
    for (let i = 0; i < 6; i++) {
      const p = panes[i];
      const id = ch.binds[i];
      const s = id ? SKILLS[id] : null;
      p.icon(s ? s.icon : null);
      p.arm(id === 'strike' && ch.gear.weapon ? itemKey(ch.gear.weapon) : '');
      if (!s || !id) {
        p.cool(0);
        p.able('');
        continue;
      }
      const left = Math.max(0, (u.cds[id] ?? 0) - w.time);
      const full = u.data.cdMax?.[id] ?? 1;
      p.cool(left / Math.max(0.01, full), full > 2.5 ? left : 0);
      const r = skillRank(ch, st, id);
      const cost = s.mana ? s.mana(r) * Math.max(0, 1 + st.manaCost / 100) : 0;
      const wrong = (s.weapon === 'bow' && u.weaponKind !== 'bow') || (s.weapon === 'melee' && (u.weaponKind === 'bow' || u.weaponKind === 'wand')) || (s.weapon === 'shield' && !u.data.hasShield);
      p.able(wrong ? 'wrong' : g.inTown ? 'away' : cost > u.mp ? 'dry' : '');
      put(p.el, '.on', (!!s.aura && u.data.rite === id) || u.act?.id === id);
      put(p.el, 'aria-label', touch ? s.name : `${s.name}, ${i === 0 ? 'left button' : i === 1 ? 'right button' : 'key ' + keyName(this.app.set, 'skill' + i)}`);
    }
    const dm = u.data.dodgeMax ?? 2.4, dg = touch ? this.dodge2 : this.dodge;
    dg.cool(Math.max(0, (u.cds.dodge ?? 0) - w.time) / dm);
    dg.able(g.inTown ? 'away' : '');
    this.dawnMax = w.dawn > this.dawnWas ? w.dawn : this.dawnMax;
    this.dawnWas = w.dawn;
    (touch ? this.sun2 : this.sun).update(ch.ember, w.dawn, this.dawnMax, touch);
    if (!touch) {
      this.portal.cool(0);
      this.portal.able(g.inTown ? 'away' : '');
    } else {
      put(this.door2.el, '.away', g.inTown);
      for (const [p, n, e] of [[this.red2, ch.red, this.stock.red], [this.blue2, ch.blue, this.stock.blue]] as const) {
        put(e, 'text', n);
        put(p.el, '.spent', !n);
      }
      this.red2.cool(Math.max(0, (u.cds.phial_red ?? 0) - w.time) / Math.max(0.01, u.data.cdMax?.phial_red ?? 1));
      this.blue2.cool(Math.max(0, (u.cds.phial_blue ?? 0) - w.time) / Math.max(0.01, u.data.cdMax?.phial_blue ?? 1));
      const n = g.nearestThing(2.2);
      const o = n ? this.app.ui.describe(n) : null;
      put(this.use, 'hidden', !o);
      if (o) put(this.use, 'text', o);
    }
    const xp = ch.lvl >= MAX_LEVEL ? 100 : Math.min(100, (ch.xp / xpNext(ch.lvl)) * 100);
    put(this.lvl, 'text', `Level ${ch.lvl}`);
    put(this.xp, '--v', xp.toFixed(1) + '%');
    const sf = (u.data.stam ?? 1) / (u.data.stamMax ?? 1);
    put(this.stam, '.easy', g.tireless);
    put(this.stamI, '--v', (sf * 100).toFixed(1) + '%');
    put(this.stam, '.low', !!u.data.winded || sf < 0.25);
    put(this.stam, '.walk', !!u.data.amble);
    put(this.xpWrap, 'aria-label', `Level ${ch.lvl}, ${Math.floor(xp)} parts in a hundred of the way to the next`);
    for (const [id, n] of [['char', ch.ap], ['skill', ch.sp]] as const) {
      put(this.menuPts[id], 'hidden', !n);
      if (n) put(this.menuPts[id], 'text', n);
    }
    this.updateBuffs(u, w.time);
    this.updateRes(u);
    this.updateTarget(dt);
    this.updateTrack();
    // the name of the place has been read by the time anybody arrives
    if (this.zoneT > 0 && ((this.zoneT -= dt) <= 0 || (this.fighting && this.zoneT < 2.6))) {
      this.zoneT = 0;
      this.zone.hidden = true;
    }
  }
  private dawnWas = 0;
  private dawnMax = 10;

  private updateBuffs(u: Unit, now: number) {
    const seen = new Set<string>();
    const show = (id: string, icon: string, name: string, frac: number, n: number, bad: boolean, left = 0) => {
      if (!hasGlass(icon)) return;
      seen.add(id);
      let e = this.buffEls.get(id);
      if (!e) {
        const b = h('i.wane');
        const c = h('b.count');
        const s = h('b.secs');
        const el = h('div.buff.arch' + (bad ? '.bad' : ''), { 'aria-label': name }, glass(icon, 30), b, c, s);
        this.app.ui.tips.on(el, () => plainCard(name));
        e = { el, b, n: c, s };
        this.buffEls.set(id, e);
        if (bad) this.buffs.prepend(el);
        else this.buffs.appendChild(el);
      }
      put(e.b, '--v', Math.round(clamp(1 - frac, 0, 1) * 50) * 2 + '%');
      put(e.n, 'text', n > 1 ? n : '');
      // how long still, once it is short enough to matter
      put(e.s, 'text', left > 0 && left < 60 ? Math.ceil(left) : '');
    };
    for (const b of u.buffs) {
      if (b.hidden) continue;
      if (b.icon) show(b.id, b.icon, b.name ?? b.id, b.dur > 900 ? 1 : b.t / b.dur, b.stacks, !!b.debuff, b.dur > 900 ? 0 : b.t);
      else {
        const a = AIL.find(q => q[0] === b.id);
        if (a) show(b.id, a[1], a[2], b.t / b.dur, b.stacks, true, b.t);
      }
    }
    if (u.root > 0) show('root', 'ail_root', 'Held fast', 1, 0, true);
    if (u.stun > 0) show('stun', 'ail_stun', 'Stunned', 1, 0, true);
    const r = u.data.rite as string | null;
    if (r) show('rite', SKILLS[r].icon, SKILLS[r].name, 1, 0, false);
    const gl = u.data.glow as { id: string; t?: number } | null;
    if (gl && gl.id !== r) show('glow', SKILLS[gl.id].icon, `${SKILLS[gl.id].name}, fading`, 0.5, 0, false);
    void now;
    for (const [id, e] of this.buffEls)
      if (!seen.has(id)) {
        e.el.remove();
        this.buffEls.delete(id);
      }
  }

  /** Each class counts something. */
  private updateRes(u: Unit) {
    const g = this.app.g!;
    const c = g.ch.cls;
    let key: string = c;
    if (c === 'barbarian') key += Math.round(u.data.fury ?? 0);
    else if (c === 'assassin') key += (u.data.threads ?? 0) + '/' + (u.data.maxThreads ?? 5);
    else if (c === 'druid') key += u.form;
    if (key === this.resKey) return;
    const fresh = !this.resKey.startsWith(c);
    this.resKey = key;
    if (fresh) {
      this.res.className = c;
      this.res.replaceChildren();
      this.res.hidden = c !== 'barbarian' && c !== 'assassin' && c !== 'druid';
      if (c === 'barbarian') add(this.res, [h('span', null, 'Fury'), h('div.fury', null, h('i'))]);
      this.app.ui.tips.on(this.res, () => ruleCard(c));
    }
    if (c === 'barbarian') put(this.res.querySelector('.fury i') as HTMLElement, '--v', Math.round(u.data.fury ?? 0) + '%');
    else if (c === 'assassin') fill(this.res, h('span', null, 'Threads'), h('div.threads', null, Array.from({ length: u.data.maxThreads ?? 5 }, (_, i) => h('i' + (i < (u.data.threads ?? 0) ? '.on' : '')))));
    else if (c === 'druid') fill(this.res, h('span', null, u.form === 'wolf' ? 'Wolf' : u.form === 'bear' ? 'Bear' : 'Your own skin'));
  }

  private updateTarget(dt: number) {
    const g = this.app.g!;
    const w = g.w;
    let q: Unit | null | undefined = g.boss && !g.boss.dead ? g.boss : null;
    const hv = this.app.stage.hover;
    if (!q) {
      if (hv?.k === 'unit') q = w.get(hv.id);
      if (q && (q.dead || q.team !== 1)) q = null;
      if (q) this.tKeep = 1.2;
      else if ((this.tKeep -= dt) > 0) q = w.get(this.tid);
      if (q?.dead && this.tKeep > 0.35) this.tKeep = 0.35;
    }
    put(this.target, 'hidden', !q);
    if (!q) {
      this.tid = -1;
      return;
    }
    const f = clamp(q.hp / q.maxHp, 0, 1);
    if (this.tid !== q.id) {
      this.tid = q.id;
      this.lag = f;
      put(this.target, '.boss', !!q.boss);
      put(this.tName, 'text', q.name);
      this.tName.className = 'name r' + q.rank;
      const om = (q.omens ?? []).map(o => OMEN[o]?.name).filter(Boolean);
      const sub = q.boss ? (MONSTERS[q.def]?.title ?? '') : om.join(', ');
      put(this.tSub, 'text', sub);
      put(this.tSub, 'hidden', !sub);
      const im = (q.data.imm ?? []) as string[];
      put(this.tImm, 'hidden', !im.length);
      fill(this.tImm, im.length ? 'Immune to ' : null, im.map((e, i) => [i ? ', ' : null, h('b.im-' + e, null, ELEM_WORD[e] ?? e)]));
    }
    this.lag += (f - this.lag) * Math.min(1, dt * 4);
    put(this.tBar, '--v', (f * 100).toFixed(1) + '%');
    put(this.tLag, '--v', (Math.max(f, this.lag) * 100).toFixed(1) + '%');
  }

  private updateTrack() {
    const g = this.app.g!;
    const open = g.tracked();
    const l = goals(open, id => g.q(id), g.ch.pin, g.zone.id, NAMES);
    const bell = Math.ceil(g.bellLeft());
    const small = this.app.compact, fight = this.fighting;
    // with nothing asked of you, say who would like to ask
    const who = !l.length && g.inTown ? (['ysolde', 'pell', 'dunstan', 'agnes', 'thimblerig', 'maud'] as const).find(n => g.mark(n) === '!') : undefined;
    const key = [fight, small, l.map(q => q.id + q.short + q.ready).join(), g.ch.pin, bell, who].join('|');
    if (key === this.trackKey) return;
    this.trackKey = key;
    this.track.classList.toggle('brief', fight);
    if (fight) {
      const o = oneLine(l, bell);
      return fill(this.track, o ? h('div' + (o.ready ? '.done' : ''), null, h('b', null, o.name), h('span', null, o.short)) : null);
    }
    const n = small ? 1 : this.lines, more = l.length - n;
    fill(
      this.track,
      bell > 0 ? h('div.done', null, h('b', null, 'The bell is ringing'), h('p', null, `Hold for ${bell} seconds`)) : null,
      l.slice(0, n).map((q, i) => h('div' + (q.ready ? '.done' : '') + (i === 0 && l.length > 1 ? '.first' : ''), null, h('b', null, q.name), h('p', null, q.text, q.tally ? ` (${q.tally})` : ''))),
      more > 0 ? h('p.more', null, small ? `and ${more} more` : `and ${more} more. ${keyName(this.app.set, 'journal')} opens the journal`) : null,
      who ? h('div', null, h('b', null, 'Nothing promised yet'), h('p', null, `${this.app.ui.npcName(who)} has something to ask you`)) : null
    );
  }
  reset() {
    this.resKey = '';
    this.trackKey = '\u0000';
    this.tid = -1;
    this.notes.reset();
    this.fray.reset();
    this.sayNotes();
    this.lowSaid = false;
    this.hint.hidden = true;
    this.zone.hidden = true;
    this.zoneT = 0;
    for (const e of this.buffEls.values()) e.el.remove();
    this.buffEls.clear();
  }
  color() {
    return CLASSES[this.app.g!.ch.cls].color;
  }
}
