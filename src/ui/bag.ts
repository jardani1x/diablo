import type { Item } from '../sim/loot';
import { relicName, sellPrice } from '../sim/loot';
import { keepsIn, INV_H, INV_W, Placed, sizeOf, sortGrid, STASH_H, STASH_W, wearable } from '../sim/character';
import { BASES, Fam, GRADES, KEEP_ROOM, loose, RELIC, Slot } from '../data/items';
import type { Mod } from '../sim/stats';
import { homeOf } from '../sim/preview';
import { BOX_H, BOX_W } from '../sim/craft';
import type { KitSlot } from '../sim/character';
import { NpcId, NPCS } from '../data/quests';
import { h, Kid, num } from './dom';
import { artFit, artOf, face } from './art';
import { itemKey } from '../render/drops';
import { deepCard, hollowSays, itemCard, itemColor, plainCard, relicGives, SLOT_NAME, tint } from './cards';
import { say } from './words';
import { brief, gains, placesFor, placesInOrder, view, where } from './compare';
import { keyName } from './keys';
import { Page } from './page';
import type { Ui } from './ui';

/** The paper doll, in cells. */
const DOLL: Record<Slot, [number, number, number, number]> = {
  weapon: [0, 0, 2, 4],
  head: [4, 0, 2, 2],
  neck: [6.5, 0.5, 1, 1],
  chest: [4, 2.2, 2, 3],
  off: [8, 0, 2, 4],
  ring1: [2.6, 4.2, 1, 1],
  ring2: [6.4, 4.2, 1, 1],
  belt: [4, 5.4, 2, 1],
  hands: [0, 4.4, 2, 2],
  feet: [8, 4.4, 2, 2],
};
const GHOST: Record<Slot, string> = {
  weapon: 'sword0',
  head: 'head1',
  neck: 'neck0',
  chest: 'mail1',
  off: 'shield1',
  ring1: 'ring0',
  ring2: 'ring0',
  belt: 'belt0',
  hands: 'hands1',
  feet: 'feet1',
};
export type From = 'inv' | 'stash' | 'shop' | 'box' | 'mate' | Slot;
type Grid = 'inv' | 'stash' | 'box';
const GRIDS: Record<Grid, [number, number]> = { inv: [INV_W, INV_H], stash: [STASH_W, STASH_H], box: [BOX_W, BOX_H] };
/** On the body, rather than in a bag, a box, a shop or somebody else's hands. */
const onBody = (f: From): f is Slot => !(f in GRIDS) && f !== 'shop' && f !== 'mate';

export class Bag extends Page {
  private carry: { it: Item; from: From; el: HTMLElement; ox: number; oy: number; sticky: boolean } | null = null;
  private feed: HTMLElement | null = null;
  /** What each chip on the page is, for whatever is held over it. */
  private things = new WeakMap<Element, Item>();
  /** What a thumb has picked out, and the strip along the bottom that keeps it in sight. */
  private sel: { it: Item; from: From; at?: Slot } | null = null;
  tray = h('div#tray', { role: 'group', 'aria-label': 'What you have picked out', hidden: true });
  constructor(ui: Ui) {
    super(ui, 'inv', 'right', 'Belongings');
    addEventListener('pointermove', e => this.moveCarry(e));
    addEventListener('pointerup', e => this.endDrag(e), true);
    // whatever breaks a drag off puts the thing back where it was: the system, another finger, another window
    addEventListener('pointercancel', () => this.cancelCarry(), true);
    addEventListener('blur', () => this.cancelCarry());
    addEventListener(
      'pointerdown',
      e => {
        if (!this.carry || this.carry.sticky || e.isPrimary) return;
        e.preventDefault();
        e.stopPropagation();
        this.cancelCarry();
      },
      true,
    );
  }
  get carrying() {
    return !!this.carry;
  }
  /** Cells shrink on small screens so the doll and the grid always fit without scrolling. */
  get cell() {
    const pk = Math.max(1, Math.min(1.22, this.ui.hud.k));
    // a phone on its side: the doll and the bag stand next to each other
    if (this.ui.low)
      return Math.floor(Math.max(24, Math.min((innerWidth - this.ui.edges - 84) / 20.6, (innerHeight - 150) / 6.5)));
    const w = this.ui.wide ? 405 * pk : Math.min(innerWidth, 527) - (innerWidth <= 560 ? 54 : 66);
    return Math.floor(Math.max(24, Math.min(w / INV_W, (this.ui.room() - 204) / 11.5)));
  }
  opened() {
    for (const p of this.g.ch.inv) if (p.it.fresh) p.it.fresh = false;
  }

  build(): Kid {
    const g = this.g;
    const ch = g.ch;
    const c = this.cell;
    const doll = h('div.doll', { style: `width:${c * 10}px;height:${c * 6.5}px` });
    for (const s in DOLL) {
      const slot = s as Slot;
      const [x, y, w, hh] = DOLL[slot];
      const it = ch.gear[slot];
      const d = h('div.gslot', {
        'data-gear': slot,
        style: `left:${x * c}px;top:${y * c}px;width:${w * c}px;height:${hh * c}px`,
      });
      if (it) {
        d.appendChild(this.chip(it, slot, w * c, hh * c));
        if (it.req > ch.lvl) d.classList.add('bad');
      } else {
        const two = slot === 'off' && ch.gear.weapon && BASES[ch.gear.weapon.fam].two && ch.gear.weapon.fam !== 'bow';
        d.append(
          two
            ? artFit(ch.gear.weapon!.fam + ch.gear.weapon!.tier, w * c - 8, hh * c - 8)
            : artFit(GHOST[slot], w * c - 10, hh * c - 10),
        );
        d.lastElementChild!.classList.add(two ? 'held' : 'ghost');
        this.ui.tips.on(d, () =>
          this.carry
            ? null
            : plainCard(
                SLOT_NAME[slot],
                h('p.dim', null, two ? 'Your weapon needs both hands.' : 'Nothing worn here.'),
              ),
        );
      }
      doll.appendChild(d);
    }
    const key = this.ui.app.input.pad || this.ui.app.input.touch ? '' : keyName(this.ui.app.set, 'swap');
    const swap = h<HTMLButtonElement>(
      'button.swap',
      {
        onclick: () => (g.swapWeapons(), this.ui.app.audio.ui('click'), (this.ui.dirty = true)),
        'aria-label': 'Swap weapons',
        style: `left:${c * 2.35}px;top:${c * 0.2}px`,
      },
      key ? h('kbd', { 'data-key': 'swap' }, key) : null,
      ch.swap.weapon ? artFit(ch.swap.weapon.fam + ch.swap.weapon.tier, c * 0.9, c * 1.7) : h('span.dim', null, 'swap'),
    );
    this.ui.tips.on(swap, () =>
      plainCard(
        'A second pair of hands',
        h(
          'p',
          null,
          ch.swap.weapon ? ch.swap.weapon.name : 'Nothing slung on your back.',
          ch.swap.off ? ` and ${ch.swap.off.name}` : '',
        ),
        key ? h('p.hint', null, `${key} swaps them`) : null,
      ),
    );
    doll.appendChild(swap);
    this.feed = h('div.hearth', { 'data-hearth': '', role: 'note' }, h('i'), h('span', null, 'Feed the lantern'));
    this.ui.tips.on(this.feed, () =>
      plainCard(
        'Feed the lantern',
        h(
          'p',
          null,
          'Your lantern will burn anything. Drop what you do not want here and it goes to the Ember instead of the merchant. It does not come back.',
        ),
      ),
    );
    return [
      h(
        'div.halves',
        null,
        doll,
        h(
          'div',
          null,
          this.grid(ch.inv, INV_W, INV_H, 'inv', c),
          h(
            'div.purse',
            null,
            this.keeps() ?? h('span'),
            h('span.gold', null, artFit('gold', 20, 20), h('b', null, num(ch.gold))),
          ),
        ),
      ),
      h(
        'div.purse',
        null,
        this.feed,
        h('button.btn.small', { onclick: () => this.ui.toggle('box') }, 'Sexton\u2019s Box'),
        ch.hire ? h('button.btn.small', { onclick: () => this.ui.toggle('mate') }, 'Watchman') : null,
        h(
          'button.btn.small',
          { onclick: () => (sortGrid(ch.inv, INV_W, INV_H), this.ui.app.audio.ui('cloth'), this.render()) },
          'Tidy',
        ),
      ),
    ];
  }
  /** What the squares given over to keepsakes are buying, all told. */
  private keeps(): Kid {
    const g = this.g,
      all = g.ch.inv.filter(p => BASES[p.it.fam].kind === 'keep');
    if (!all.length) return null;
    const on = keepsIn(g.ch),
      size = (i: Item) => sizeOf(i)[0] * sizeOf(i)[1],
      used = on.reduce((n, i) => n + size(i), 0),
      idle = all.length - on.length;
    const sum = new Map<string, number>();
    for (const k of on) for (const [s, v] of k.mods) sum.set(s, (sum.get(s) ?? 0) + v);
    const card = () =>
      plainCard(
        'What your keepsakes buy',
        h(
          'p',
          null,
          `They work from your bag, and cost you the room they lie in. ${KEEP_ROOM} squares of them count, the ones nearest the top first, and ${used} ${used === 1 ? 'is' : 'are'} in use.`,
        ),
        sum.size
          ? h(
              'ul.mods',
              null,
              [...sum].map(m => h('li', null, say(m as Mod, g.ch.cls))),
            )
          : h('p.dim', null, 'Nothing, at the moment.'),
        idle
          ? h(
              'p.bad',
              null,
              `${idle} more ${idle === 1 ? 'does' : 'do'} nothing: there is no room left that counts, or you are not ready for ${idle === 1 ? 'it' : 'them'}.`,
            )
          : null,
      );
    const b = h(
      'button.keeps',
      { onclick: () => this.ui.sheet(card(), []) },
      h('span', null, 'Keepsakes'),
      h(
        'i',
        null,
        Array.from({ length: KEEP_ROOM }, (_, i) => h('u' + (i < used ? '.on' : ''))),
      ),
      h('span' + (idle ? '.bad' : '.dim'), null, idle ? `${idle} idle` : `${used} of ${KEEP_ROOM}`),
    );
    this.ui.tips.on(b, card);
    return b;
  }

  /** A grid of things. `kind` says whose it is. */
  grid(list: Placed[], W: number, H: number, kind: Grid, c: number): HTMLElement {
    const e = h('div.grid', {
      ['data-' + kind]: '',
      style: `width:${W * c}px;height:${H * c}px;background-size:${c}px ${c}px`,
    });
    for (const p of list) {
      const [w, hh] = sizeOf(p.it);
      const b = this.chip(p.it, kind, w * c, hh * c);
      b.style.left = p.x * c + 'px';
      b.style.top = p.y * c + 'px';
      e.appendChild(b);
    }
    // a ring is smaller than a thumb: beside it is near enough
    e.addEventListener('click', ev => {
      if (ev.target !== e || !this.thumbs || this.carry) return;
      const r = e.getBoundingClientRect(),
        x = ev.clientX - r.left,
        y = ev.clientY - r.top;
      let best = 23,
        hit: Placed | null = null;
      for (const p of list) {
        const [w, hh] = sizeOf(p.it),
          d = Math.hypot(x - (p.x + w / 2) * c, y - (p.y + hh / 2) * c);
        if (d < best) {
          best = d;
          hit = p;
        }
      }
      if (hit) this.select(hit.it, kind);
      else this.deselect();
    });
    return e;
  }
  /** Thumbs pick a thing out first and say what to do with it after. */
  get thumbs() {
    return this.ui.app.input.touch || (!this.ui.wide && !this.ui.app.input.pad);
  }

  chip(it: Item, from: From, w: number, hh: number): HTMLElement {
    const g = this.g;
    const c = this.cell;
    const worn = onBody(from);
    const b = h<HTMLButtonElement>(
      'button.chip.q' + tint(it),
      { 'aria-label': it.name, style: `width:${w}px;height:${hh}px` },
      artOf(it, c),
    );
    if (it.so)
      b.appendChild(
        h(
          'span.dots',
          null,
          Array.from({ length: it.so }, (_, i) => h('i' + (it.gems[i] ? '.on' : ''))),
        ),
      );
    if (from === 'inv' && it.fresh) b.classList.add('fresh');
    if (!worn && !it.relic && it.req > g.ch.lvl) b.classList.add('later');
    if (it.hol) b.classList.add('hollow');
    if (from === 'inv' && BASES[it.fam].kind === 'keep' && !keepsIn(g.ch).includes(it)) b.classList.add('later');
    if (this.carry?.it === it) b.classList.add('gone');
    if (this.sel?.it === it) b.classList.add('sel');
    this.things.set(b, it);
    this.ui.tips.on(b, () => (this.carry ? null : this.card(it, from)));
    b.addEventListener('contextmenu', e => {
      e.preventDefault();
      this.quick(it, from);
    });
    b.addEventListener('pointerdown', e => {
      if (e.button !== 0 || this.carry) return;
      this.press = { it, from, b, x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    b.addEventListener('click', e => {
      if (this.carry) return;
      this.press = null;
      const p = e as PointerEvent;
      const mouse = p.pointerType === 'mouse' || (p.pointerType === undefined && e.detail > 0);
      if (e.shiftKey) this.quick(it, from);
      else if (this.thumbs) this.select(it, from);
      else if (mouse && !this.ui.app.input.touch && e.detail > 0 && from !== 'shop') this.lift(it, from, b, e, true);
      else this.acts(it, from);
      e.stopPropagation();
    });
    return b;
  }

  card(it: Item, from: From): HTMLElement[] {
    const g = this.g,
      ui = this.ui;
    const worn = onBody(from);
    const shop = ui.pages.shop as Shop;
    const hints: string[] = [];
    // the other way of doing things: a right click, or the pad's X
    const use = (s: string) => hints.push(`${ui.app.input.pad ? 'X' : 'Right-click'} ${s}`);
    let price: [string, number] | undefined;
    if (from === 'shop') {
      price = ['Buy', g.priceOf(it)];
      use('to buy');
    } else if (ui.isOpen('shop') && shop.buysFrom && from === 'inv') {
      price = ['Sells for', sellPrice(it)];
      use('to sell');
    } else if (ui.isOpen('coffin') && !worn) use(from === 'stash' ? 'to take' : 'to put away');
    else if (worn) use('to take off');
    else if (from === 'mate') use('to take it back');
    else if (from === 'box') use('to take it out');
    else if (ui.isOpen('box')) use('to put it in the box');
    else if (ui.isOpen('mate') && g.kitSlot(it)) use(`to give it to ${g.ch.hire?.name}`);
    else if (it.relic) hints.push(ui.app.input.pad ? 'A to set it in something' : 'Drop it on something with a socket');
    else if (!loose(it.fam) && !placesFor(g.ch, it).every(s => wearable(g.ch, it, s))) use('to wear');
    const own = !worn && from !== 'mate',
      places = own ? placesInOrder(g.ch, it) : [],
      deep = view.full && own ? deepCard(g, it) : null;
    if (places.length && ui.look.more) hints.push(ui.look.more);
    const out = [itemCard(g, it, { price, compare: own && !deep, worn, hints })];
    if (deep) out.push(deep);
    // what would have to come off, whole
    const p = places[0] && g.preview(it, places[0]);
    const off = p ? p.out.map(o => itemCard(g, o.it, { worn: true, short: p.out.length > 1 || !!deep })) : [];
    if (off.length > 1) out.push(h('div.stack', null, off));
    else out.push(...off);
    return out;
  }

  // ------------------------------------------------------------ what can be done with it
  /** `null` is success, and an empty string is a failure the game has already spoken about. */
  private done(why: string | null, snd = 'cloth') {
    if (why) this.ui.hud.toast(why, 'bad');
    this.ui.app.audio.ui(why === null ? snd : 'nope');
    this.ui.dirty = true;
  }
  quick(it: Item, from: From) {
    const g = this.g;
    if (this.carry) return;
    this.ui.tips.hide();
    if (from === 'shop') this.done(g.buy((this.ui.pages.shop as Shop).npc, it) ? null : '', 'coin');
    else if (from === 'stash') this.done(g.fromStash(it) ? null : '');
    else if (from === 'box') this.done(g.fromBox(it) ? null : '');
    else if (from === 'mate') this.done(g.disarm(this.kitOf(it)));
    else if (from === 'inv') {
      if (this.ui.isOpen('shop') && (this.ui.pages.shop as Shop).buysFrom) this.sell(it);
      else if (this.ui.isOpen('coffin')) this.done(g.toStash(it) ? null : '');
      else if (this.ui.isOpen('box')) this.done(g.toBox(it) ? null : '');
      else if (this.ui.isOpen('mate') && g.kitSlot(it)) this.done(g.arm(it), 'gear');
      else if (it.relic) this.ui.hud.toast('Drop it on something with an empty socket');
      else if (loose(it.fam)) this.ui.hud.toast('Keep it in your bag. It works from there');
      else this.done(g.equip(it), 'gear');
    } else this.done(g.unequip(from) ? null : '');
  }
  private sell(it: Item) {
    this.g.sell(it);
    this.done(null, 'coin');
  }
  private kitOf(it: Item): KitSlot {
    const k = this.g.ch.kit ?? {};
    return (Object.keys(k) as KitSlot[]).find(s => k[s] === it) ?? 'weapon';
  }
  /** Everything that can be done with it, likeliest first. */
  private choices(it: Item, from: From): [string, () => void, string?][] {
    const g = this.g;
    const A: [string, () => void, string?][] = [];
    const shop = this.ui.isOpen('shop') ? (this.ui.pages.shop as Shop) : null;
    if (from === 'shop') A.push([`Buy for ${num(g.priceOf(it))}`, () => this.quick(it, from)]);
    if (from === 'stash' || from === 'box' || from === 'mate')
      A.push([from === 'box' ? 'Take it out' : 'Take it', () => this.quick(it, from)]);
    if (onBody(from)) A.push(['Take it off', () => this.done(g.unequip(from) ? null : '')]);
    const wear = () => {
      if (loose(it.fam)) return;
      const l = placesInOrder(g.ch, it).filter(s => !wearable(g.ch, it, s));
      for (const s of l)
        A.push([
          l.length > 1
            ? `${BASES[it.fam].kind === 'weapon' ? 'Wield' : 'Wear'}: ${where(s, it).toLowerCase()}`
            : BASES[it.fam].kind === 'weapon'
              ? 'Wield it'
              : 'Wear it',
          () => this.done(g.wearFrom(it, s), 'gear'),
        ]);
    };
    if (from === 'stash') wear();
    if (from === 'inv') {
      if (shop?.buysFrom) A.push([`Sell for ${num(sellPrice(it))}`, () => this.sell(it)]);
      if (this.ui.isOpen('coffin')) A.push(['Put it away', () => this.done(g.toStash(it) ? null : '')]);
      const box = (): unknown => A.push(['Put it in the box', () => this.done(g.toBox(it) ? null : '')]),
        give = (): unknown =>
          g.ch.hire &&
          !g.ch.hire.dead &&
          g.kitSlot(it) &&
          A.push([`Give it to ${g.ch.hire.name}`, () => this.done(g.arm(it), 'gear')]);
      if (this.ui.isOpen('box')) box();
      if (this.ui.isOpen('mate')) give();
      wear();
      if (it.relic) for (const q of this.hosts().slice(0, 5)) A.push([`Set into ${q.name}`, () => this.ask(q, it)]);
      if (!this.ui.isOpen('mate')) give();
      if (!this.ui.isOpen('box')) box();
      if (g.ch.ember < 100)
        A.push([`Feed the lantern (+${g.kindleValue(it)} Ember)`, () => this.done(g.kindle(it) ? null : '', 'kindle')]);
      A.push(['Drop it', () => (g.discard(it), this.done(null))]);
    }
    return A;
  }
  /** Whatever has a socket with nothing in it. */
  private hosts(): Item[] {
    const g = this.g;
    return [...(Object.values(g.ch.gear) as Item[]), ...g.ch.inv.map(p => p.it)].filter(
      q => q && !q.relic && q.gems.length < q.so,
    );
  }
  /** What a relic does in this very thing, what it costs and what it takes to undo, before it goes in. */
  setting(host: Item, rel: Item): HTMLElement {
    const g = this.g,
      m = relicGives(host, rel.relic!.id, rel.relic!.g),
      left = host.so - host.gems.length - 1;
    return plainCard(
      `${rel.name}, in ${host.name}`,
      h(
        'ul.mods',
        null,
        m.map(q => h('li', null, say(q, g.ch.cls))),
      ),
      h(
        'p',
        null,
        `It leaves your bag and fills a socket. ${left ? `${left} more ${left === 1 ? 'is' : 'are'} empty.` : 'That is the last one.'}`,
      ),
      h(
        'p.dim',
        null,
        `Setting it is free. Dunstan takes relics out again, all of them at once, for ${num(g.unsetCost(host))} gold, and you keep them.`,
      ),
      host.q === 0 && host.so > 1 ? h('p.dim', null, 'In a plain thing the order they go in matters.') : null,
    );
  }
  ask(host: Item, rel: Item) {
    this.ui.sheet(this.setting(host, rel), [['Set it', () => this.set(host, rel), 'gold']]);
  }
  private set(host: Item, rel: Item) {
    const ch = this.g.ch;
    if (!ch.seenTips.includes('set')) ch.seenTips.push('set');
    this.done(this.g.setRelic(host, rel), 'socket');
  }
  /** The same choices as buttons. */
  acts(it: Item, from: From) {
    const g = this.g,
      own = !onBody(from) && from !== 'mate',
      deep = own && view.full ? deepCard(g, it) : null,
      A = this.choices(it, from);
    if (own && placesInOrder(g.ch, it).length)
      A.push([
        view.full ? 'The short of it' : 'All of the comparison',
        () => (this.ui.look.turn(), this.acts(it, from)),
        'quiet',
      ]);
    const card = itemCard(g, it, { compare: own && !deep, worn: onBody(from) });
    this.ui.sheet(deep ? h('div.both', null, card, deep) : card, A);
  }

  // ------------------------------------------------------------ the strip along the bottom, for thumbs
  select(it: Item, from: From) {
    this.sel = this.sel?.it === it ? null : { it, from };
    this.ui.app.audio.ui('click');
    this.ui.dirty = true;
    if (this.sel) this.pin();
    else this.deselect();
  }
  deselect(): boolean {
    const had = !!this.sel;
    this.sel = null;
    this.tray.hidden = true;
    document.body.classList.remove('trayed');
    if (had) this.ui.dirty = true;
    return had;
  }
  /** Is it still where it was picked out? */
  private there(): boolean {
    const k = this.sel,
      g = this.g;
    if (!k || !this.ui.anyOpen) return false;
    const { it, from } = k;
    if (from === 'inv') return g.has(it);
    if (from === 'stash') return this.ui.isOpen('coffin') && g.store.stash.some(p => p.it === it);
    if (from === 'box') return this.ui.isOpen('box') && g.box().some(p => p.it === it);
    if (from === 'shop') return this.ui.isOpen('shop') && !!g.shops[(this.ui.pages.shop as Shop).npc]?.includes(it);
    if (from === 'mate') return this.ui.isOpen('mate') && Object.values(g.ch.kit ?? {}).includes(it);
    return g.ch.gear[from] === it;
  }
  /** Called with every page that is drawn again. */
  pin() {
    if (!this.sel) return;
    if (!this.there()) return void this.deselect();
    const g = this.g,
      { it, from } = this.sel,
      own = !onBody(from) && from !== 'mate',
      places = own ? placesInOrder(g.ch, it) : [];
    const at = this.sel.at && places.includes(this.sel.at) ? this.sel.at : places[0],
      p = at && g.preview(it, at);
    const A = this.choices(it, from),
      wears = (a?: [string, ...unknown[]]) => !!a && /^(Wield|Wear)/.test(a[0]);
    // onto the hand or finger that is picked out above
    const wear =
      A.some(a => wears(a)) && at && !wearable(g.ch, it, at)
        ? h(
            'button.btn' + (wears(A[0]) ? '.gold' : ''),
            { onclick: () => this.done(g.wearFrom(it, at), 'gear') },
            BASES[it.fam].kind === 'weapon' ? 'Wield it' : 'Wear it',
          )
        : null;
    const first = wears(A[0]) ? null : A[0];
    const what = p
      ? brief(it, p, g.ch.lvl)
      : onBody(from)
        ? h('p.dim', null, 'You are wearing this.')
        : it.relic
          ? h('p.dim', null, 'It goes in a socket.')
          : h('p.dim', null, SLOT_NAME[from as Slot] ?? '');
    const core = [
      it.dmg ? `${Math.round(it.dmg[0])}\u2013${Math.round(it.dmg[1])} damage` : '',
      it.armor ? `${num(it.armor)} armour` : '',
      it.hol ? 'Hollow' : '',
      it.so ? `${it.so} ${it.so === 1 ? 'socket' : 'sockets'}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    this.tray.replaceChildren(
      h(
        'div.what',
        null,
        h('h3', { style: `color:${itemColor(it)}` }, it.name, core ? h('small', null, core) : null),
        places.length > 1
          ? h(
              'div.hands',
              { role: 'group', 'aria-label': 'Where' },
              places.map(s =>
                h(
                  'button' + (s === at ? '.on' : ''),
                  { 'aria-pressed': s === at ? 'true' : 'false', onclick: () => ((this.sel!.at = s), this.pin()) },
                  where(s, it),
                ),
              ),
            )
          : null,
        what,
      ),
      h(
        'div.acts',
        null,
        first ? h('button.btn.gold', { onclick: () => first[1]() }, first[0]) : null,
        wear,
        h('button.btn', { onclick: () => this.acts(it, from) }, 'More'),
        h('button.btn.quiet', { onclick: () => this.deselect() }, 'Back'),
      ),
    );
    this.tray.hidden = false;
    document.body.classList.add('trayed');
    document.documentElement.style.setProperty('--tray', this.tray.offsetHeight + 'px');
    this.ui.root.querySelector('.page:not([hidden]) .chip.sel')?.scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------ carrying
  private lift(
    it: Item,
    from: From,
    src: HTMLElement,
    e: PointerEvent | MouseEvent,
    sticky: boolean,
    held = { x: e.clientX, y: e.clientY },
  ) {
    const r = src.getBoundingClientRect();
    const [w, hh] = sizeOf(it);
    const c = this.cell;
    const el = h('div.carried', { style: `width:${w * c}px;height:${hh * c}px` }, artOf(it, c));
    const inGrid = from in GRIDS;
    this.carry = {
      it,
      from,
      el,
      ox: inGrid ? held.x - r.left : (w * c) / 2,
      oy: inGrid ? held.y - r.top : (hh * c) / 2,
      sticky,
    };
    this.ui.root.insertBefore(el, this.ui.tips.el);
    this.ui.tips.hide();
    this.deselect();
    this.over = null;
    src.classList.add('gone');
    this.moveCarry(e as PointerEvent);
    this.ui.app.audio.ui('lift');
    document.body.classList.add('carrying');
    if (sticky) setTimeout(() => addEventListener('pointerdown', this.stickyDown, { capture: true }), 0);
  }
  /** A chip with a finger on it that has not gone anywhere yet. Watched from the window, because a quick hand is off a ring before the ring hears of it. */
  private press: { it: Item; from: From; b: HTMLElement; x: number; y: number; id: number } | null = null;
  private pull(e: PointerEvent) {
    const p = this.press,
      touch = e.pointerType === 'touch';
    if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) < (touch ? 14 : 5)) return;
    this.press = null;
    // (the page may have been drawn again under the finger)
    const b = p.b.isConnected
      ? p.b
      : [...this.ui.root.querySelectorAll<HTMLElement>('.page:not([hidden]) .chip')].find(
          q => this.things.get(q) === p.it,
        );
    if (p.from === 'shop' || !b || !(e.buttons & 1)) return;
    if (touch) b.releasePointerCapture?.(e.pointerId);
    this.lift(p.it, p.from, b, e, false, p);
  }
  private moveCarry(e: PointerEvent) {
    if (!this.carry) this.pull(e);
    const k = this.carry;
    if (!k) return;
    k.el.style.transform = `translate(${e.clientX - k.ox}px,${e.clientY - k.oy}px)`;
    // what letting go here would do
    const el =
      document.elementFromPoint(e.clientX, e.clientY)?.closest('.chip, [data-gear], [data-hearth], [data-sell]') ??
      null;
    if (el !== this.over) {
      this.over = el;
      const c = el && this.would(k, el);
      if (c) this.ui.tips.at(new DOMRect(e.clientX - 40, e.clientY - 40, 80, 80), [c]);
      else this.ui.tips.hide();
    }
  }
  private over: Element | null = null;
  /** A card for what is under the thing being carried, if letting go there would do more than move it. */
  private would(k: { it: Item; from: From }, el: Element): HTMLElement | null {
    const g = this.g,
      it = k.it,
      slot = (el.closest('[data-gear]') as HTMLElement | null)?.dataset.gear as Slot | undefined,
      host = slot ? g.ch.gear[slot] : el.closest('[data-inv]') ? this.things.get(el) : undefined;
    if (el.matches('[data-hearth]'))
      return k.from === 'inv'
        ? plainCard(
            'Feed the lantern',
            h(
              'p',
              null,
              g.ch.ember >= 100
                ? 'The Ember is already full.'
                : `+${g.kindleValue(it)} Ember, and ${it.name} is gone for good.`,
            ),
          )
        : null;
    if (el.closest('[data-sell]'))
      return k.from === 'inv'
        ? plainCard(
            `Sells for ${num(sellPrice(it))} gold`,
            h('p.dim', null, 'You can have it back for the same until you leave town.'),
          )
        : null;
    if (it.relic)
      return host && !host.relic && host !== it && !loose(host.fam)
        ? host.gems.length < host.so
          ? this.setting(host, it)
          : plainCard(host.name, h('p.dim', null, host.so ? 'Its sockets are full.' : 'It has no socket.'))
        : null;
    if (!slot || slot === k.from || loose(it.fam)) return null;
    const p = g.preview(it, slot),
      why = p ? null : wearable(g.ch, it, slot);
    return p
      ? h('article.card', null, brief(it, p, g.ch.lvl))
      : why
        ? h('article.card', null, h('p.no', null, why))
        : null;
  }
  private stickyDown = (e: PointerEvent) => {
    if (!this.carry) return;
    const over = document.elementFromPoint(e.clientX, e.clientY);
    // on the world the canvas handles it, because that click must not also walk
    if (over?.closest('#view') && e.button !== 2) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.button === 2) {
      this.cancelCarry();
      // and the same press does nothing to whatever is under it
      const eat = (ev: Event) => (ev.preventDefault(), ev.stopPropagation());
      addEventListener('contextmenu', eat, { capture: true, once: true });
      setTimeout(() => removeEventListener('contextmenu', eat, { capture: true }), 400);
    } else this.drop(e.clientX, e.clientY);
  };
  private endDrag(e: PointerEvent) {
    this.press = null;
    if (!this.carry || this.carry.sticky) return;
    const over = document.elementFromPoint(e.clientX, e.clientY);
    if (!over)
      this.cancelCarry(); // let go outside the window
    else if (over.closest('#view')) this.dropOnGround();
    else this.drop(e.clientX, e.clientY);
    // the click that follows a drag is not a click
    const eat = (ev: Event) => ev.stopPropagation();
    addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', eat, { capture: true }), 60);
  }
  private letGo() {
    const k = this.carry;
    this.carry = null;
    k?.el.remove();
    this.over = null;
    this.ui.tips.hide();
    document.body.classList.remove('carrying');
    removeEventListener('pointerdown', this.stickyDown, { capture: true });
    return k;
  }
  cancelCarry() {
    this.press = null;
    if (!this.carry) return;
    this.letGo();
    this.ui.dirty = true;
  }
  dropOnGround(): boolean {
    const k = this.carry;
    if (!k) return false;
    this.letGo();
    const g = this.g;
    if (k.from === 'inv') g.discard(k.it);
    else if (k.from === 'stash') {
      if (g.fromStash(k.it)) g.discard(k.it);
    } else if (k.from === 'box') {
      if (g.fromBox(k.it)) g.discard(k.it);
    } else if (k.from === 'mate') {
      if (g.disarm(this.kitOf(k.it)) === null) g.discard(k.it);
    } else if (k.from !== 'shop' && g.unequip(k.from)) g.discard(k.it);
    this.done(null);
    return true;
  }
  private drop(x: number, y: number) {
    const k = this.carry!;
    const g = this.g;
    const it = k.it;
    k.el.style.display = 'none';
    const over = document.elementFromPoint(x, y) as HTMLElement | null;
    k.el.style.display = '';
    const c = this.cell;
    const grid = over?.closest<HTMLElement>('[data-inv],[data-stash],[data-box]');
    const slotEl = over?.closest<HTMLElement>('[data-gear]');
    const worn = onBody(k.from);
    if (over?.closest('[data-mate]') && k.from === 'inv') {
      this.letGo();
      return this.done(g.arm(it), 'gear');
    }
    if (k.from === 'mate' && (grid || slotEl)) {
      this.letGo();
      return this.done(g.disarm(this.kitOf(it)));
    }
    if (over?.closest('[data-hearth]')) {
      this.letGo();
      if (k.from === 'inv') {
        if (g.ch.ember >= 100) return this.done('The Ember is already full.');
        return this.done(g.kindle(it) ? null : '', 'kindle');
      }
      return this.done('Take it off first.');
    }
    if (over?.closest('[data-sell]') && k.from === 'inv') {
      this.letGo();
      return this.sell(it);
    }
    if (slotEl) {
      const slot = slotEl.dataset.gear as Slot;
      const host = g.ch.gear[slot];
      this.letGo();
      if (it.relic && host) return this.give(k.from, host, it);
      if (worn) return this.done(g.otherHand(k.from as Slot, slot), 'gear');
      return this.done(g.wearFrom(it, slot), 'gear');
    }
    if (grid) {
      const to: Grid = 'inv' in grid.dataset ? 'inv' : 'box' in grid.dataset ? 'box' : 'stash';
      const list = to === 'inv' ? g.ch.inv : to === 'box' ? g.box() : g.store.stash;
      const [W, H] = GRIDS[to];
      if (sizeOf(it)[0] > W || sizeOf(it)[1] > H) return this.refuse();
      const r = grid.getBoundingClientRect();
      const [w, hh] = sizeOf(it);
      const gx = Math.max(0, Math.min(W - w, Math.round((x - k.ox - r.left) / c)));
      const gy = Math.max(0, Math.min(H - hh, Math.round((y - k.oy - r.top) / c)));
      // a relic dropped on something with room for it goes in
      const cx = (x - r.left) / c;
      const cy = (y - r.top) / c;
      const under = list.find(
        p => p.it !== it && cx >= p.x && cy >= p.y && cx < p.x + sizeOf(p.it)[0] && cy < p.y + sizeOf(p.it)[1],
      );
      if (it.relic && under && !under.it.relic && under.it.gems.length < under.it.so && to === 'inv') {
        this.letGo();
        return this.give(k.from, under.it, it);
      }
      if (worn) {
        if (to !== 'inv' || !g.ch.gear[k.from as Slot]) return this.refuse();
        this.letGo();
        return this.done(g.unequip(k.from as Slot, gx, gy) ? null : '');
      }
      const m = g.shift(it, to, gx, gy);
      if (!m.ok) return this.refuse();
      this.letGo();
      this.done(null);
      if (m.other) {
        // what was there comes up on the pointer. It has a place of its own by now, so letting it be is as good as putting it somewhere
        this.ui.refresh();
        const el = [...this.ui.root.querySelectorAll<HTMLElement>('.page .chip')].find(
          q => this.things.get(q) === m.other && q.offsetParent,
        );
        const at = (['inv', 'stash', 'box'] as const).find(q => el?.closest(`[data-${q}]`));
        if (el && at) this.lift(m.other, at, el, new MouseEvent('click', { clientX: x, clientY: y }), true);
      }
      return;
    }
    // nowhere in particular: put it back
    if (!k.sticky) this.cancelCarry();
    else this.ui.app.audio.ui('nope');
  }
  /** It will not go there. A thing on the pointer stays on it, and one that was dragged goes back. */
  private refuse() {
    this.ui.app.audio.ui('nope');
    if (!this.carry?.sticky) this.cancelCarry();
  }
  /** A relic let go over something with room for it. The first one ever is asked about. */
  private give(from: From, host: Item, rel: Item) {
    const g = this.g;
    if (from === 'stash' && !g.fromStash(rel)) return this.done('');
    if (from === 'box' && !g.fromBox(rel)) return this.done('');
    if (rel.relic && host.gems.length < host.so && !g.ch.seenTips.includes('set')) return this.ask(host, rel);
    this.set(host, rel);
  }
  closed() {
    this.cancelCarry();
  }
}

/** Two halves of one errand, where there is no room to show them side by side. */
const halves = (ui: Ui, on: boolean, a: string, b: string, go: (second: boolean) => void) =>
  h(
    'div.tabs',
    { role: 'tablist' },
    [a, b].map((n, i) =>
      h(
        'button' + (on === !!i ? '.on' : ''),
        {
          role: 'tab',
          'aria-selected': on === !!i ? 'true' : 'false',
          onclick: () => (ui.bag.deselect(), go(!!i), ui.app.audio.ui('click'), (ui.dirty = true)),
        },
        n,
      ),
    ),
  );

/** Your coffin. Everyone in Lanthorn has one; you keep things in it. */
export class Coffin extends Page {
  private mine = false;
  constructor(ui: Ui) {
    super(ui, 'coffin', 'left', 'Your coffin');
  }
  opened() {
    // somebody who has come with their arms full wants to put something down
    this.mine = this.g.ch.inv.length > 0;
  }
  build(): Kid {
    const g = this.g,
      ui = this.ui,
      one = !ui.pair,
      mine = one && this.mine;
    const move = (into: boolean) => {
      g.coffinGold(into);
      ui.dirty = true;
    };
    const list = mine ? g.ch.inv : g.store.stash,
      [W, H] = mine ? [INV_W, INV_H] : [STASH_W, STASH_H];
    return [
      one ? halves(ui, mine, 'In the coffin', 'In your bag', b => (this.mine = b)) : null,
      h(
        'p.dim',
        null,
        mine
          ? `${ui.bag.thumbs ? 'Tap' : 'Pick'} a thing to put it away.`
          : 'It holds what you leave in it, for whichever of you comes next.',
      ),
      h(
        'div.halves',
        null,
        ui.bag.grid(list, W, H, mine ? 'inv' : 'stash', ui.bag.cell),
        h(
          'div.purse',
          null,
          h(
            'span.gold',
            null,
            artFit('gold', 20, 20),
            h('b', null, num(g.store.gold)),
            one ? h('span.dim', null, `here, ${num(g.ch.gold)} on you`) : null,
          ),
          h('button.btn.small', { onclick: () => move(true), disabled: !g.ch.gold }, 'Leave gold'),
          h('button.btn.small', { onclick: () => move(false), disabled: !g.store.gold }, 'Take gold'),
          h('button.btn.small', { onclick: () => (sortGrid(list, W, H), (ui.dirty = true)) }, 'Tidy'),
        ),
      ),
    ];
  }
}

const TRADES: Record<string, [string, string][]> = {
  dunstan: [
    ['wares', 'Wares'],
    ['bench', 'The bench'],
    ['meld', 'Melt relics'],
  ],
  thimblerig: [
    ['bags', 'Bags'],
    ['wares', 'Curiosities'],
  ],
  maud: [['watch', 'The Watch']],
};
/** Everyone who will take your money, apart from Agnes, who does it standing up. */
export class Shop extends Page {
  npc: NpcId = 'dunstan';
  private tab = 'wares';
  private pickIt: Item | null = null;
  private won: Item | null = null;
  constructor(ui: Ui) {
    super(ui, 'shop', 'left', 'Trade');
  }
  get buysFrom() {
    return this.npc === 'dunstan' || this.npc === 'thimblerig';
  }
  at(npc: NpcId) {
    this.npc = npc;
    this.tab = TRADES[npc][0][0];
    this.pickIt = null;
    this.asked = null;
    this.won = null;
    this.el.querySelector('h2')!.textContent = NPCS[npc].name;
    this.ui.open('shop');
    if (this.buysFrom && this.ui.pair) this.ui.open('inv');
  }
  private act(why: string | null, snd: string) {
    if (why) this.ui.hud.toast(why, 'bad');
    this.ui.app.audio.ui(why === null ? snd : 'nope');
    this.ui.dirty = true;
  }
  build(): Kid {
    // no room for your bag beside the counter: it is behind a tab of its own
    const tabs: [string, string][] = [
      ...TRADES[this.npc],
      ...(this.buysFrom && !this.ui.pair ? [['mine', 'Your bag'] as [string, string]] : []),
    ];
    if (!tabs.some(t => t[0] === this.tab)) this.tab = tabs[0][0];
    const out: Kid[] = [];
    if (tabs.length > 1)
      out.push(
        h(
          'div.tabs',
          { role: 'tablist' },
          tabs.map(([id, n]) =>
            h(
              'button' + (id === this.tab ? '.on' : ''),
              {
                role: 'tab',
                'aria-selected': id === this.tab ? 'true' : 'false',
                onclick: () => (
                  (this.tab = id),
                  this.ui.bag.deselect(),
                  this.ui.app.audio.ui('click'),
                  (this.ui.dirty = true)
                ),
              },
              n,
            ),
          ),
        ),
      );
    out.push(...([] as Kid[]).concat((this as unknown as Record<string, () => Kid[]>)[this.tab]()));
    // (at the bench it would only lie over what is being decided there)
    const sells = this.buysFrom && (this.tab === 'wares' || this.tab === 'mine'),
      junk = sells ? this.g.junk() : [],
      much = junk.reduce((n, it) => n + sellPrice(it), 0);
    const all = sells
      ? h<HTMLButtonElement>(
          'button.btn.small',
          {
            disabled: !junk.length,
            onclick: () => {
              const n = this.g.sellJunk();
              this.act(null, 'coin');
              this.ui.hud.toast(`Sold ${n} ${n === 1 ? 'thing' : 'things'}`);
            },
          },
          junk.length ? `Sell the plain things: ${junk.length} for ${num(much)}` : 'Nothing plain to sell',
        )
      : null;
    if (all && junk.length)
      this.ui.tips.on(all, () =>
        plainCard(
          'The plain things',
          h(
            'p.dim',
            null,
            'Whatever is Common or Tempered, and has nothing set in it. You can have it back until you leave town.',
          ),
          h(
            'ul.mods',
            null,
            junk.slice(0, 12).map(it => h('li', { style: `color:${itemColor(it)}` }, it.name)),
          ),
          junk.length > 12 ? h('p.dim', null, `And ${junk.length - 12} more.`) : null,
        ),
      );
    // (with the bag beside it the purse is there to be seen already)
    if (all || !this.ui.isOpen('inv'))
      out.push(
        h(
          'div.purse' + (sells ? '.stays' : ''),
          null,
          this.ui.isOpen('inv')
            ? null
            : h('span.gold', null, artFit('gold', 20, 20), h('b', null, num(this.g.ch.gold))),
          all,
        ),
      );
    return out;
  }
  protected mine(): Kid[] {
    const g = this.g;
    return [
      h('p.dim', null, `${this.ui.bag.thumbs ? 'Tap' : 'Pick'} a thing to see what he gives for it.`),
      this.ui.bag.grid(g.ch.inv, INV_W, INV_H, 'inv', this.ui.bag.cell),
      ...this.back(),
    ];
  }
  /** What was sold on this visit can be had again for what was paid for it. */
  private back(): Kid[] {
    const g = this.g;
    if (!g.sold.length) return [];
    return [
      h('h3', null, 'Sold just now'),
      h(
        'div.wares.small',
        null,
        g.sold
          .slice(-14)
          .reverse()
          .map(({ it, gold }) => {
            const b = h<HTMLButtonElement>(
              'button.chip.q' + tint(it),
              {
                onclick: () => this.act(g.unsell(it) ? null : '', 'coin'),
                'aria-label': `Have ${it.name} back for ${gold} gold`,
                style: 'width:56px;height:70px',
              },
              artFit(itemKey(it), 44, 44),
              h('b', null, num(gold)),
            );
            this.ui.tips.on(b, () => itemCard(g, it, { hints: [`Click to have it back for ${num(gold)} gold`] }));
            return b;
          }),
      ),
      h('p.dim', null, 'You can have these back for the same until you leave town.'),
    ];
  }

  protected wares(): Kid[] {
    const g = this.g;
    const l = g.shop(this.npc);
    return [
      h(
        'p.how',
        null,
        this.ui.app.input.pad
          ? 'X buys. On a thing in your bag, X sells.'
          : this.ui.pair
            ? 'Right-click buys. In your bag, it sells.'
            : `${this.ui.bag.thumbs ? 'Tap' : 'Click'} a thing for a closer look.`,
      ),
      h(
        'div.goods',
        { 'data-sell': '' },
        l.map(it => {
          const b = this.ui.bag.chip(it, 'shop', 0, 0),
            cost = g.priceOf(it),
            at = placesInOrder(g.ch, it)[0],
            p = at && g.preview(it, at);
          b.removeAttribute('style');
          b.setAttribute('aria-label', `${it.name}, ${num(cost)} gold`);
          // the short of the short: the first thing in the way, or what it would do
          const no = p
            ? p.later
              ? `Needs level ${p.at}`
              : null
            : loose(it.fam)
              ? null
              : wearable(g.ch, it, homeOf(g.ch, it) ?? 'weapon');
          b.replaceChildren(
            h(
              'span.pic',
              null,
              artFit(itemKey(it), 42, 44),
              h('b.cost' + (cost > g.ch.gold ? '.bad' : ''), null, artFit('gold', 13, 13), num(cost)),
            ),
            h(
              'span.deal',
              null,
              h('span.label', { style: `color:${itemColor(it)}` }, it.name),
              no
                ? h('small.bad', null, no.split('. ')[0].replace(/\.$/, ''))
                : h('small', null, p ? gains(p) : it.relic ? 'Goes in a socket' : null),
            ),
          );
          return b;
        }),
      ),
      l.length ? null : h('p', null, 'All sold. Come back when you have been somewhere.'),
      ...(this.ui.pair ? this.back() : []),
    ];
  }

  protected bags(): Kid[] {
    const g = this.g;
    const fams: Fam[] = [
      'ring',
      'neck',
      'head',
      'hands',
      'belt',
      'feet',
      'robe',
      'mail',
      'plate',
      'shield',
      'orb',
      'quiver',
      'sword',
      'axe',
      'mace',
      'dagger',
      'wand',
      'spear',
      'great',
      'maul',
      'bow',
      'staff',
    ];
    const go = (f: Fam) => {
      const it = g.gamble(f);
      if (!it) return this.act('', '');
      this.won = it;
      this.ui.app.audio.ui(it.q >= 3 ? 'jackpot' : it.q === 2 ? 'good' : 'cloth');
      this.render();
    };
    return [
      h('p.flavour', null, 'Pick a shape. What is in it is between you and the bag.'),
      h(
        'div.wares.bags',
        null,
        fams.map(f => {
          const c = g.gambleCost(f);
          const b = h<HTMLButtonElement>(
            'button.chip',
            { onclick: () => go(f), 'aria-label': BASES[f].names[0], style: 'width:66px;height:84px' },
            artFit(f + '0', 54, 58),
            h('b' + (c > g.ch.gold ? '.bad' : ''), null, num(c)),
          );
          b.firstElementChild!.classList.add('ghost');
          this.ui.tips.on(b, () =>
            plainCard(
              BASES[f].names[0],
              h(
                'p.dim',
                null,
                `Some ${SLOT_NAME[homeOf(g.ch, { fam: f } as Item) ?? 'weapon'].toLowerCase()} thing of this shape or a better one, for ${num(c)} gold. You see what it is when it is yours.`,
              ),
            ),
          );
          return b;
        }),
      ),
      this.won ? h('div.won', null, itemCard(g, this.won, { compare: true })) : null,
    ];
  }

  /** What the smith has been asked to do, and has not done yet. */
  private asked: { say: Kid[]; go: () => string | null; name: string; cost: number } | null = null;
  /** What was just asked for may be below the edge of a small window. */
  private look = false;
  render() {
    super.render();
    if (this.look) this.body.querySelector('.asked, .onbench')?.scrollIntoView({ block: 'nearest' });
    this.look = false;
  }
  protected bench(): Kid[] {
    const g = this.g,
      gold = g.ch.gold;
    const mine = [...(Object.values(g.ch.gear) as Item[]), ...g.ch.inv.map(p => p.it)].filter(
      it => it && !loose(it.fam) && (it.hol || it.so || BASES[it.fam].sockets > 0 || it.q === 1 || it.q === 2),
    );
    if (this.pickIt && !mine.includes(this.pickIt)) this.pickIt = this.asked = null;
    const it = this.pickIt,
      own = [...(Object.values(g.ch.gear) as Item[]), ...g.ch.inv.map(p => p.it)];
    const out: Kid[] = [
      h('p.flavour', null, 'Dunstan drills sockets, sets relics and casts things again. Put something on the bench.'),
      h(
        'div.wares.small',
        null,
        mine.map(q => {
          const b = h<HTMLButtonElement>(
            'button.chip.q' + q.q + (q === it ? '.on' : '') + (q.hol ? '.hollow' : ''),
            {
              onclick: () => ((this.pickIt = q), (this.asked = null), (this.look = true), this.render()),
              'aria-label': q.name,
              style: 'width:52px;height:60px',
            },
            artFit(q.fam + q.tier, 44, 52),
          );
          if (q.so)
            b.appendChild(
              h(
                'span.dots',
                null,
                Array.from({ length: q.so }, (_, i) => h('i' + (q.gems[i] ? '.on' : ''))),
              ),
            );
          this.ui.tips.on(b, () => itemCard(g, q));
          return b;
        }),
      ),
    ];
    // nobody with a relic in anything needs telling
    if (!it && !own.some(q => q.gems.length)) out.push(this.example());
    if (!it) return out;
    const ask = (name: string, cost: number, sub: string, say: Kid[], go: () => string | null) =>
      h(
        'button.row' + (cost > gold ? '.poor' : ''),
        {
          onclick: () => (
            (this.asked = { name, cost, say, go }),
            (this.look = true),
            this.ui.app.audio.ui('click'),
            this.render()
          ),
        },
        h('span', null, name, h('small', null, sub)),
        h('b', null, num(cost)),
      );
    const cap = it.q === 0 ? BASES[it.fam].sockets : Math.min(BASES[it.fam].sockets, 2);
    const rel = g.ch.inv.map(p => p.it).filter(q => q.relic);
    const rows: Kid[] = [];
    if (!it.hol && it.so < cap)
      rows.push(
        ask(
          'Drill a socket',
          g.socketCost(it),
          `${it.so} of ${cap} drilled`,
          [
            h('p', null, 'It gets one empty socket. Everything else about it stays as it is.'),
            h('p.dim', null, 'A socket cannot be filled in again.'),
          ],
          () => g.addSocket(it),
        ),
      );
    if (it.gems.length)
      rows.push(
        ask(
          'Take the relics out',
          g.unsetCost(it),
          'You keep them',
          [
            h(
              'p',
              null,
              `${it.gems.length === 1 ? 'The relic goes' : `All ${it.gems.length} relics go`} back in your bag, and the sockets are empty again.`,
            ),
            it.lit ? h('p.bad', null, 'It will stop saying what it says.') : null,
          ],
          () => g.unset(it),
        ),
      );
    if (!it.hol && (it.q === 1 || it.q === 2))
      rows.push(
        ask(
          'Cast it again',
          g.recastCost(it),
          'Same shape, new properties',
          [
            h(
              'p',
              null,
              `It stays ${/^[aeiou]/i.test(it.base) ? 'an' : 'a'} ${it.base}, or a better one of the kind. It keeps its sockets and what is in them, and it may ask for a higher level.`,
            ),
            h('p.no', null, 'What it does now is lost for good:'),
            h(
              'ul.gone',
              null,
              it.mods.map(m => h('li', null, say(m, g.ch.cls))),
            ),
          ],
          () => g.recast(it),
        ),
      );
    const q = this.asked;
    out.push(h('h3', { style: `color:${itemColor(it)}` }, it.name));
    if (it.hol) out.push(h('p.hol', null, hollowSays(it)));
    if (q)
      out.push(
        h(
          'div.asked',
          null,
          h('h4', null, q.name),
          q.say,
          h('p' + (q.cost > gold ? '.bad' : ''), null, `${num(q.cost)} gold, of the ${num(gold)} you have.`),
          h(
            'div.acts',
            null,
            h(
              'button.btn.gold',
              { disabled: q.cost > gold, onclick: () => ((this.asked = null), this.act(q.go(), 'anvil')) },
              'Do it',
            ),
            h('button.btn.quiet', { onclick: () => ((this.asked = null), this.render()) }, 'Leave it'),
          ),
        ),
      );
    else if (rows.length || !it.hol)
      out.push(
        h(
          'div.rows.onbench',
          null,
          rows.length ? rows : h('p.dim', null, 'There is nothing more he can do for this one.'),
        ),
      );
    if (!q && it.gems.length < it.so)
      out.push(
        h('h3', null, 'Set a relic'),
        rel.length
          ? h(
              'div.wares.small',
              null,
              rel.map(r => {
                const b = h<HTMLButtonElement>(
                  'button.chip.q5',
                  { onclick: () => this.ui.bag.ask(it, r), 'aria-label': r.name, style: 'width:46px;height:46px' },
                  artFit('relic_' + r.relic!.id, 40, 40),
                );
                this.ui.tips.on(b, () => this.ui.bag.setting(it, r));
                return b;
              }),
            )
          : h('p.dim', null, 'You have no relics with you.'),
        it.q === 0 && it.so > 1
          ? h('p.dim', null, 'The order matters. In a plain thing, the right relics in the right order will speak.')
          : null,
      );
    return out;
  }
  /** One relic in two places, for somebody who has never set one. */
  private example(): HTMLElement {
    const g = this.g,
      id = 'tooth',
      r = RELIC[id],
      cls = g.ch.cls,
      line = (m: Mod[]) => m.map(q => say(q, cls)).join(', ');
    return h(
      'div.example',
      null,
      h('h3', null, 'For instance'),
      h(
        'div.sumline',
        { 'aria-hidden': 'true' },
        artFit('sword0', 30, 52),
        h('i.socket'),
        h('b', null, '+'),
        artFit('relic_' + id, 34, 34),
        h('b', null, '\u2192'),
        artFit('sword0', 30, 52),
        h('i.socket.full', null, artFit('relic_' + id, 20, 20)),
      ),
      h(
        'p',
        null,
        `Dunstan drills a socket, for gold, and ${relicName(id, 0)} goes in it. In a weapon that is ${line(r.weapon(0))}; in something you wear, ${line(r.armor(0))}; in a shield, ${line(r.shield(0))}.`,
      ),
      h(
        'p.dim',
        null,
        'The relic is used up, unless you pay him to take it out again. Every price is told before he starts.',
      ),
    );
  }

  protected meld(): Kid[] {
    const g = this.g;
    const n = new Map<string, number>();
    for (const p of g.ch.inv)
      if (p.it.relic) n.set(p.it.relic.id + ':' + p.it.relic.g, (n.get(p.it.relic.id + ':' + p.it.relic.g) ?? 0) + 1);
    const l = [...n].sort((a, b) => b[1] - a[1]);
    return [
      h('p.flavour', null, 'Three the same, into one better. It works for relics. It does not work for apprentices.'),
      h(
        'div.rows',
        null,
        l.length
          ? l.map(([k, c]) => {
              const [id, gs] = k.split(':');
              const gr = +gs;
              const ok = c >= 3 && gr < 3;
              const cost = 40 * (gr + 1) * (gr + 1);
              return h(
                'button.row' + (ok && cost <= g.ch.gold ? '' : '.poor'),
                { disabled: !ok, onclick: () => this.act(g.meld(id, gr), 'anvil') },
                artFit('relic_' + id, 40, 40),
                h(
                  'span',
                  null,
                  `${GRADES[gr]} ${RELIC[id].name}`,
                  h(
                    'small',
                    null,
                    gr >= 3
                      ? 'As good as it gets'
                      : c >= 3
                        ? `Three are used up, for one ${GRADES[gr + 1].toLowerCase()}`
                        : `${c} of 3`,
                  ),
                ),
                ok ? h('b', null, num(cost)) : null,
              );
            })
          : h('p.dim', null, 'You have no relics with you.'),
      ),
    ];
  }

  protected watch(): Kid[] {
    const g = this.g;
    const c = g.hireCost();
    const K: [string, string, string][] = [
      ['watch_bow', 'Bow', 'Stands well back and does not waste arrows.'],
      ['watch_pike', 'Pike', 'Goes in front. Shouts at things until they look round.'],
      ['watch_candle', 'Candle', 'Carries a light, mends you with it, and burns the dead with it.'],
    ];
    const has = g.ch.hire && !g.ch.hire.dead ? g.ch.hire : null;
    return [
      h(
        'p.flavour',
        null,
        has
          ? `${has.name} is with you. Keep it that way.`
          : g.ch.hire?.dead
            ? `${g.ch.hire.name} did not come back. I have written it down.`
            : 'One at a time, and you bring them back.',
      ),
      h(
        'div.rows',
        null,
        K.map(([id, n, d]) =>
          h(
            'button.row.tall' + (c > g.ch.gold ? '.poor' : ''),
            { onclick: () => this.act(g.hire(id) ? null : 'You cannot afford it.', 'coin') },
            face('mon_' + id.replace('_', ''), 84),
            h(
              'span',
              null,
              `${n} of the Watch`,
              h('small', null, d),
              has?.kind === id ? h('small.good', null, 'With you now') : null,
            ),
            h('b', null, num(c)),
          ),
        ),
      ),
      has
        ? h(
            'button.btn',
            {
              onclick: () => {
                g.release();
                this.act(null, 'click');
              },
            },
            'Send them back to the gate',
          )
        : null,
    ];
  }
}
