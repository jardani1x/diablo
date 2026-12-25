import type { App } from '../app';
import type { Unit } from '../sim/types';
import { clamp } from '../core/math';
import { SKILLS } from '../data/skills';
import { OMEN } from '../data/omens';
import { MONSTERS } from '../data/monsters';
import { skillRank, xpNext, MAX_LEVEL } from '../sim/character';
import { CLASSES } from '../data/classes';
import { add, fill, h, num, put } from './dom';
import { glass, hasGlass, setGlass } from './art';
import { plainCard, ruleCard, skillCard } from './cards';
import { keyName, slotKey } from './keys';

/** Where the openings are in the sculpted shelf (tools/sculpt/models/ui.ts), 100 px to the unit. */
const LANCETS = [-2.3, -1.58, -0.86, 0.86, 1.58, 2.3];
const X = (x: number) => (x + 3.32) * 100;
const Y = (y: number) => (1.52 - y) * 100;

type RGB = [number, number, number];
/** A glass globe of something, set in stone in a bottom corner. The surface tilts and slops when the level jumps or the bearer runs. */
class Orb {
  el: HTMLElement;
  globe: HTMLButtonElement;
  cv = h<HTMLCanvasElement>('canvas');
  text = h('span.amount');
  pips = h('span.pips');
  left = h('span.left');
  private q = this.cv.getContext('2d')!;
  private lvl = 1;
  private tilt = 0;
  private tv = 0;
  private amp = 0;
  private bub = Array.from({ length: 9 }, (_, i) => ({ x: Math.sin(i * 2.4) * 0.66, y: (i * 0.37) % 1, s: 0.6 + ((i * 0.61) % 1) }));
  private last = '';
  constructor(kind: 'life' | 'mana', key: string, onclick: () => void) {
    this.globe = h<HTMLButtonElement>('button.globe', { onclick, 'aria-label': kind === 'life' ? 'Life. Drink a red phial' : 'Mana. Drink a blue phial' }, this.cv, this.text);
    this.el = h('div.orb.' + kind, null, this.globe, h('i.seat'), h('span.supply', null, this.pips, h('kbd', { 'data-key': kind === 'life' ? 'red' : 'blue' }, key)), this.left);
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

/** A seal that goes dark when used and brightens again from the bottom up. */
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
    this.el = h<HTMLButtonElement>('button.' + sel, props, this.dark, this.lit, h('i.flash'), this.num, kids);
  }
  icon(id: string | null) {
    if (id === this.id) return;
    this.id = id ?? '';
    this.el.classList.toggle('none', !id);
    if (id) for (const e of [this.dark, this.lit]) setGlass(e, id, this.width, this.square);
  }
  /** `left` is the part of the wait still to go, 0 to 1. */
  cool(left: number, secs = 0) {
    const v = Math.round(clamp(left, 0, 1) * 100);
    put(this.lit, '--gone', v + '%');
    if (this.was > 0 && v === 0) {
      this.el.classList.remove('back');
      void this.el.offsetWidth;
      this.el.classList.add('back');
    }
    this.was = v;
    put(this.num, 'text', secs > 0.95 ? Math.ceil(secs) : '');
  }
}

/** A small mouse with one of its buttons lit. A letter would be taken for a key. */
export const mouse = (side: 0 | 1) => {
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
export class Hud {
  root = h('div#hud');
  bar = h('div.predella');
  life: Orb;
  mana: Orb;
  slots: Pane[] = [];
  pad: Pane[] = [];
  sun: Pane;
  sun2: Pane;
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
  private menuPts: Record<string, HTMLElement> = {};
  private buffEls = new Map<string, { el: HTMLElement; b: HTMLElement; n: HTMLElement }>();
  private lag = 1;
  private tid = -1;
  private tKeep = 0;
  private zoneT = 0;
  private trackKey = '';
  private resKey = '';
  private nopeT = 0;
  k = 1;

  constructor(private app: App) {
    const press = (p: string) => () => app.press(p);
    this.life = new Orb('life', keyName(app.set, 'red'), press('red'));
    this.mana = new Orb('mana', keyName(app.set, 'blue'), press('blue'));
    const shelf = h('div.shelf');
    LANCETS.forEach((x, i) => {
      const p = new Pane('slot.arch', 60, { onclick: () => app.ui.choose(i, p.el), oncontextmenu: (e: Event) => e.preventDefault() }, i < 2 ? mouse(i as 0 | 1) : h('kbd', { 'data-key': 'skill' + i }, slotKey(app.set, i)));
      p.el.style.cssText = `left:${X(x) - 30}px;top:${Y(0.995)}px`;
      app.ui.tips.on(p.el, () => this.slotCard(i));
      this.slots.push(p);
      shelf.appendChild(p.el);
    });
    this.sun = new Pane('sun.round', 80, { onclick: press('dawn') }, h('i.blaze'), h('kbd', { 'data-key': 'dawn' }, keyName(app.set, 'dawn')));
    this.sun.icon('dawn');
    this.sun.el.style.cssText = `left:${X(0) - 40}px;top:${Y(0.7) - 40}px`;
    this.dodge = new Pane('knob.round', 42, { onclick: press('dodge') });
    this.dodge.icon('dodge');
    this.dodge.el.style.cssText = `left:${X(-2.95) - 21}px;top:${Y(0.6) - 21}px`;
    this.portal = new Pane('knob.round', 42, { onclick: press('portal') });
    this.portal.icon('portal');
    this.portal.el.style.cssText = `left:${X(2.95) - 21}px;top:${Y(0.6) - 21}px`;
    app.ui.tips.on(this.sun.el, () => this.sunCard());
    app.ui.tips.on(this.dodge.el, () => plainCard('Sidestep', h('p', null, 'Slip out of the way. Nothing touches you while you do it, and it breaks off any swing.'), h('footer', null, h('p.hint', null, keyName(app.set, 'dodge')))));
    app.ui.tips.on(this.portal.el, () => plainCard('The way back', h('p', null, 'Knock a door in the air to Lanthorn. It stays open until you come back through it.'), h('footer', null, h('p.hint', null, keyName(app.set, 'portal')))));
    this.xpWrap = h('div.xpbar', { role: 'img' }, this.lvl, this.stam, h('span.xp', null, this.xp));
    app.ui.tips.on(this.xpWrap, () => {
      const g_ = app.g!;
      const c = g_.ch;
      return plainCard(`Level ${c.lvl}`, h('p', null, c.lvl >= MAX_LEVEL ? 'There is nothing left to learn from them.' : `${num(c.xp)} of ${num(xpNext(c.lvl))} experience`), ...(g_.tireless ? [] : [h('p.dim', null, `Stamina ${Math.round(g_.u.data.stam ?? 0)} of ${Math.round(g_.u.data.stamMax ?? 0)}. Running spends it. ${keyName(app.set, 'run')} walks.`)]));
    });
    add(shelf, [this.sun.el, this.dodge.el, this.portal.el, h('i.metal')]);
    this.bar.appendChild(shelf);
    app.ui.tips.on(this.life.globe, () => this.vialCard('red'));
    app.ui.tips.on(this.mana.globe, () => this.vialCard('blue'));
    for (const [id, icon, name] of [['char', 'menu_char', 'Character'], ['inv', 'menu_inv', 'Belongings'], ['skill', 'menu_skill', 'Skills'], ['journal', 'menu_journal', 'Journal'], ['map', 'menu_map', 'Map'], ['options', 'menu_opt', 'Options']]) {
      const pt = h('b.pt', { hidden: true });
      this.menuPts[id] = pt;
      const b = h<HTMLButtonElement>('button', { onclick: () => app.ui.toggle(id), 'aria-label': name }, h('i.coin', null, glass(icon, 24, 'round')), pt);
      app.ui.tips.on(b, () => plainCard(name, h('p.hint', null, id === 'options' ? 'Esc' : keyName(app.set, id))));
      this.menu.appendChild(b);
    }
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
    this.sun2 = place('dawn', 'dawn', 'Dawn', h('i.blaze'));
    this.door2 = place('portal', 'portal', 'Knock a door home');
    const belt = h('div#belt', null, this.red2.el, this.blue2.el, this.sun2.el, this.door2.el);
    this.use.addEventListener('pointerdown', e => {
      e.preventDefault();
      app.press('interact');
    });
    // one course of stone along the bottom carries everything. On a desk these two wrappers are not there as far as the layout is concerned.
    const dais = h('div.dais', null, this.xpWrap, belt);
    const base = h('div.base', null, h('div.sill'), this.bar, dais, this.life.el, this.mana.el, this.res, this.menu, cl, this.use);
    add(this.root, [base, h('div#stick', null, h('i')), h('div#corner', null, this.track, this.buffs, this.hint), this.target, this.toasts, this.zone]);
  }

  private slotCard(i: number) {
    const g = this.app.g!;
    const id = this.app.input.skillAt(i);
    const key = ['Left button', 'Right button'][i] ?? slotKey(this.app.set, i);
    return id ? skillCard(g, id, { brief: true, hints: [key, 'Click to change'] }) : plainCard('An empty place', h('p', null, 'Click to put a skill here.'), h('footer', null, h('p.hint', null, key)));
  }
  private vialCard(k: 'red' | 'blue') {
    const g = this.app.g!;
    const u = g.u;
    return k === 'red' ? plainCard('Life', h('p', null, `${num(u.hp)} of ${num(u.maxHp)}`), h('p.dim', null, `A red phial gives back about a third. You have ${g.ch.red}.`), h('footer', null, h('p.hint', null, `${keyName(this.app.set, 'red')}, or click`))) : plainCard('Mana', h('p', null, `${num(u.mp)} of ${num(u.maxMp)}`), h('p.dim', null, `A blue phial gives back a third at once. You have ${g.ch.blue}.`), h('footer', null, h('p.hint', null, `${keyName(this.app.set, 'blue')}, or click`)));
  }
  private sunCard() {
    const e = Math.floor(this.app.g!.ch.ember);
    return plainCard('Ember', h('p', null, 'Everything you kill gives back a little of the light it stole. When the sun is full, let it out: for ten seconds it is day, you mend, and the dead burn.'), h('p.dim', null, e >= 100 ? 'It is full.' : `${e} parts in a hundred.`), h('footer', null, h('p.hint', null, `${keyName(this.app.set, 'dawn')}, or click`)));
  }

  resize(w: number, hgt: number) {
    this.k = clamp(Math.min(w / 1130, hgt / 790), 0.6, 1.45);
    const s = document.documentElement.style;
    s.setProperty('--k', this.k.toFixed(3));
    // pages grow a little on large screens, and stay clear of the shelf when there is room
    s.setProperty('--pk', clamp(this.k, 1, 1.22).toFixed(3));
    s.setProperty('--clear', hgt > 690 ? '158px' : '0px');
    // thumbs: one size for the whole of the furniture, from a small phone to a tablet
    const low = w > hgt && hgt <= 460;
    // (what a phone keeps for its camera and its home bar comes back as a length, whatever the phone)
    const c = getComputedStyle(this.root), side = (parseFloat(c.scrollPaddingLeft) || 0) + (parseFloat(c.scrollPaddingRight) || 0);
    s.setProperty('--ck', (low ? clamp(Math.min((w - side) / 720, hgt / 360), 0.78, 1.12) : clamp(Math.min(w / 372, hgt / 680), 0.84, 1.45)).toFixed(3));
    this.roofT = 0;
  }

  private roof: DOMRect[] = [];
  private roofT = 0;
  /** Names drawn over people keep out from under the furniture at the top of the screen: how far down one has to start. */
  below(x: number, y: number, w: number, hgt: number): number {
    const now = performance.now();
    if (now > this.roofT) {
      this.roofT = now + 700;
      this.roof = [this.menu, this.app.ui.map.box].map(e => e.getBoundingClientRect()).filter(r => r.width && r.top < innerHeight * 0.2);
    }
    for (const r of this.roof) if (x < r.right + 4 && x + w > r.left - 4 && y < r.bottom + 2 && y + hgt > r.top) y = r.bottom + 2;
    return y;
  }

  // ------------------------------------------------------------ events
  toast(s: string, k = '') {
    const e = h('p' + (k ? '.' + k : ''), null, s);
    this.toasts.appendChild(e);
    while (this.toasts.children.length > 4) this.toasts.firstChild!.remove();
    setTimeout(() => e.classList.add('gone'), 2600 + s.length * 28);
    setTimeout(() => e.remove(), 3300 + s.length * 28);
  }
  title(name: string, sub: string) {
    fill(this.zone, h('h2', null, name), h('p', null, sub));
    this.zone.hidden = false;
    this.zone.classList.remove('go');
    void this.zone.offsetWidth;
    this.zone.classList.add('go');
    this.zoneT = 4.6;
  }
  /** The name of the place, or of somebody who matters, is on the screen. */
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
    const cap = g.ctl.phialCap();
    const pois = w.hasBuff(u, 'poison') ? 1 : 0;
    const mv = u.moving ? 1 : 0;
    let sh = 0;
    for (const b of u.buffs) if (b.absorb) sh += b.absorb;
    const low = u.hp / u.maxHp < 0.3 ? 0.25 + 0.2 * Math.sin(t * 7) : 0;
    // old blood and sapphire, neither of them bright
    const l0: RGB = pois ? [30, 46, 12] : [58 + low * 70, 2, 5];
    const l1: RGB = pois ? [118, 148, 44] : [140 + low * 100, 16 + low * 40, 13 + low * 20];
    this.life.scale = this.mana.scale = touch ? 1 : this.k;
    this.life.update(dt, t, u.hp, u.maxHp, ch.red, cap, l0, l1, mv, Math.max(0, (u.cds.phial_red ?? 0) - w.time), sh / u.maxHp);
    this.mana.update(dt, t, u.mp, u.maxMp, ch.blue, cap, [6, 13, 48], [32, 66, 142], mv, Math.max(0, (u.cds.phial_blue ?? 0) - w.time));
    put(this.life.el, '.low', u.hp / u.maxHp < 0.3 && !g.dead);
    // skills
    const panes = touch ? this.pad : this.slots;
    for (let i = 0; i < 6; i++) {
      const p = panes[i];
      const id = this.app.input.skillAt(i);
      const s = id ? SKILLS[id] : null;
      put(p.el, '.inhand', i > 1 && !!id && this.app.input.picks && this.app.input.hand === i);
      p.icon(s ? s.icon : null);
      if (!s || !id) {
        p.cool(0);
        continue;
      }
      const left = Math.max(0, (u.cds[id] ?? 0) - w.time);
      const full = u.data.cdMax?.[id] ?? 1;
      p.cool(left / Math.max(0.01, full), full > 2.5 ? left : 0);
      const r = skillRank(ch, st, id);
      const cost = s.mana ? s.mana(r) * Math.max(0, 1 + st.manaCost / 100) : 0;
      const wrong = (s.weapon === 'bow' && u.weaponKind !== 'bow') || (s.weapon === 'melee' && (u.weaponKind === 'bow' || u.weaponKind === 'wand')) || (s.weapon === 'shield' && !u.data.hasShield);
      put(p.el, '.dry', cost > u.mp);
      put(p.el, '.wrong', !!wrong || g.inTown);
      put(p.el, '.on', (!!s.aura && u.data.rite === id) || u.act?.id === id);
      if (!touch) put(p.el, 'aria-label', `${s.name}, ${['left button', 'right button'][i] ?? 'key ' + slotKey(this.app.set, i)}${i > 1 && this.app.input.picks && this.app.input.hand === i ? ', in the right hand' : ''}`);
    }
    const dm = u.data.dodgeMax ?? 2.4;
    (touch ? this.dodge2 : this.dodge).cool(Math.max(0, (u.cds.dodge ?? 0) - w.time) / dm);
    const sun = touch ? this.sun2 : this.sun;
    const dawnLeft = w.dawn > 0 ? 1 - Math.min(1, w.dawn / 10) : 1 - ch.ember / 100;
    sun.cool(dawnLeft);
    put(sun.el, '.full', ch.ember >= 100 || w.dawn > 0);
    if (!touch) {
      put(this.portal.el, '.wrong', g.inTown);
    } else {
      put(this.door2.el, '.wrong', g.inTown);
      for (const [p, n, e] of [[this.red2, ch.red, this.stock.red], [this.blue2, ch.blue, this.stock.blue]] as const) {
        put(e, 'text', n);
        put(p.el, '.dry', !n);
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
    put(this.stam, 'hidden', g.tireless);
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
    if (this.zoneT > 0 && (this.zoneT -= dt) <= 0) this.zone.hidden = true;
  }

  private updateBuffs(u: Unit, now: number) {
    const seen = new Set<string>();
    const show = (id: string, icon: string, name: string, frac: number, n: number, bad: boolean) => {
      if (!hasGlass(icon)) return;
      seen.add(id);
      let e = this.buffEls.get(id);
      if (!e) {
        const b = h('i.wane');
        const c = h('b.count');
        const el = h('div.buff.arch' + (bad ? '.bad' : ''), null, glass(icon, 30), b, c);
        this.app.ui.tips.on(el, () => plainCard(name));
        e = { el, b, n: c };
        this.buffEls.set(id, e);
        if (bad) this.buffs.prepend(el);
        else this.buffs.appendChild(el);
      }
      put(e.b, '--v', Math.round(clamp(1 - frac, 0, 1) * 50) * 2 + '%');
      put(e.n, 'text', n > 1 ? n : '');
    };
    for (const b of u.buffs) {
      if (b.hidden) continue;
      if (b.icon) show(b.id, b.icon, b.name ?? b.id, b.dur > 900 ? 1 : b.t / b.dur, b.stacks, !!b.debuff);
      else {
        const a = AIL.find(q => q[0] === b.id);
        if (a) show(b.id, a[1], a[2], b.t / b.dur, b.stacks, true);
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
      put(this.tSub, 'text', q.boss ? (MONSTERS[q.def]?.title ?? '') : om.length ? om.join(', ') : '');
      const im = (q.data.imm ?? []) as string[];
      put(this.tImm, 'hidden', !im.length);
      fill(this.tImm, ...im.map(e => h('b.im-' + e, null, 'Immune to ' + (ELEM_WORD[e] ?? e))));
    }
    this.lag += (f - this.lag) * Math.min(1, dt * 4);
    put(this.tBar, '--v', (f * 100).toFixed(1) + '%');
    put(this.tLag, '--v', (Math.max(f, this.lag) * 100).toFixed(1) + '%');
  }

  private updateTrack() {
    const g = this.app.g!;
    const l = g.tracked().slice(0, 4);
    const bell = Math.ceil(g.bellLeft());
    // with nothing asked of you, say who would like to ask
    const who = !l.length && g.inTown ? (['ysolde', 'pell', 'dunstan', 'agnes', 'thimblerig', 'maud'] as const).find(n => g.mark(n) === '!') : undefined;
    const key = l.map(q => q.id + g.q(q.id).s + '.' + g.q(q.id).n).join() + '|' + bell + '|' + (who ?? '');
    if (key === this.trackKey) return;
    this.trackKey = key;
    fill(
      this.track,
      l.map(q => {
        const s = g.q(q.id);
        return h('div' + (s.s === 2 ? '.done' : ''), null, h('b', null, q.name), h('p', null, s.s === 2 ? `Go back to ${this.app.ui.npcName(q.giver)}` : q.goal, s.s === 1 && q.count > 1 ? ` (${Math.max(0, s.n)} of ${q.count})` : ''));
      }),
      who ? h('div', null, h('b', null, 'Nothing promised yet'), h('p', null, `${this.app.ui.npcName(who)} has something to ask you`)) : null,
      bell > 0 ? h('div.done', null, h('b', null, 'The bell is ringing'), h('p', null, `Hold for ${bell} seconds`)) : null
    );
  }
  reset() {
    this.resKey = '';
    this.trackKey = '\u0000';
    this.tid = -1;
    this.toasts.replaceChildren();
    this.hint.hidden = true;
    this.zone.hidden = true;
    for (const e of this.buffEls.values()) e.el.remove();
    this.buffEls.clear();
  }
  color() {
    return CLASSES[this.app.g!.ch.cls].color;
  }
}
