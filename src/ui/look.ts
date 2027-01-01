import type { App } from '../app';
import type { Item } from '../sim/loot';
import type { GroundItem } from '../sim/types';
import { h, put } from './dom';
import { deepCard, itemCard } from './cards';
import { placesInOrder, view } from './compare';
import { foe } from './gather';
import { codeOf, keyName } from './keys';

/** Looking at what lies on the ground without going to it: a card beside the name under the pointer or the pad's stick, and for thumbs a
    card that stays until it is answered. Looking changes nothing. */
export class Look {
  el = h('div#look', { role: 'group', 'aria-label': 'On the ground', hidden: true });
  names = h<HTMLButtonElement>('button#names', { hidden: true, 'aria-pressed': 'false' });
  /** What a thumb has asked about. */
  pinned = -1;
  private id = -1;
  private t = 0;
  private key = '';
  private up = false;
  constructor(private app: App) {
    this.names.onclick = () => {
      app.ui.float.kept = !app.ui.float.kept;
      app.audio.ui('click');
    };
    addEventListener('keydown', e => {
      const t = e.target as HTMLElement | null;
      if (
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        !app.g ||
        e.code !== codeOf(app.set, 'detail') ||
        (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
      )
        return;
      this.turn();
    });
  }
  /** All of the comparison, or the short of it. */
  turn() {
    view.full = !view.full;
    this.key = '';
    this.app.audio.ui('click');
    this.app.ui.tips.refresh();
    if (this.app.ui.anyOpen) this.app.ui.dirty = true;
  }
  /** The words for it, wherever a comparison stands. */
  get more() {
    return this.app.input.pad
      ? null
      : `${keyName(this.app.set, 'detail')} for ${view.full ? 'the short of it' : 'all of it'}`;
  }
  private find(id: number): GroundItem | undefined {
    return this.app.g!.w.items.find(q => q.id === id && q.item);
  }
  /** A thumb on a name, or resting on a thing. False if it means what it always meant: go and get it. */
  tap(id: number): boolean {
    if (!this.app.input.touch || !this.find(id)) return this.drop();
    // no reading with somebody at the door, or behind a page: the thumb means the thing itself
    if (this.closed()) return this.drop();
    if (this.pinned === id) return this.drop();
    this.pinned = id;
    this.key = '';
    this.app.audio.ui('click');
    return true;
  }
  /** No time or no room for a card on the ground. */
  private closed() {
    const { ui, g } = this.app;
    return ui.anyOpen || !!ui.modal || ui.map.open || g!.dead || foe(g!, 4.5);
  }
  drop(): false {
    this.pinned = -1;
    this.el.hidden = true;
    return false;
  }
  reset() {
    this.drop();
    this.hide();
    this.names.hidden = true;
  }
  private hide() {
    this.id = -1;
    this.t = 0;
    if (this.up) this.app.ui.tips.away();
    this.up = false;
  }
  private sig(it: Item) {
    const ch = this.app.g!.ch;
    return [
      it.id,
      view.full,
      ch.lvl,
      ch.inv.length,
      Object.values(ch.gear)
        .map(q => q?.id)
        .join(),
      this.app.input.pad,
    ].join('|');
  }

  update(dt: number) {
    const a = this.app,
      g = a.g!,
      ui = a.ui,
      busy = ui.anyOpen || !!ui.modal || ui.map.open || g.dead;
    // thumbs
    const f = ui.float,
      some = f.unsaid > 0 || f.kept;
    put(this.names, 'hidden', !a.input.touch || busy || !some);
    if (some) {
      put(this.names, 'text', f.kept ? 'Fewer names' : `${f.unsaid} more`);
      put(this.names, 'aria-pressed', f.kept);
      put(this.names, 'aria-label', f.kept ? 'Show fewer names on the ground' : 'Show every name on the ground');
    }
    if (this.pinned >= 0) {
      const q = this.find(this.pinned);
      if (!q || busy || !a.input.touch || Math.hypot(q.x - g.u.x, q.y - g.u.y) > 13 || this.closed()) this.drop();
      else {
        const k = this.sig(q.item);
        if (k !== this.key) {
          this.key = k;
          this.pin(q);
        }
      }
    }
    // a pointer, or a stick
    const hv = a.stage.hover,
      id = busy || a.input.touch ? -1 : a.input.pad ? f.focus : hv?.k === 'item' ? hv.id : -1;
    // in a fight the ground is for standing on; whoever wants to read there says so by asking for the names
    const q = id >= 0 && (f.all || !foe(g, 7)) ? this.find(id) : undefined,
      box = q && f.box(id);
    if (!q || !box) return this.hide();
    if (id !== this.id) {
      this.id = id;
      this.t = 0;
      this.key = '';
      return;
    }
    if ((this.t += dt) < 0.1) return;
    const r = new DOMRect(box.x, box.y, box.w, box.h),
      k = this.sig(q.item);
    ui.tips.at(r, k === this.key && this.up ? null : this.cards(q.item));
    this.key = k;
    this.up = true;
  }
  private cards(it: Item): HTMLElement[] {
    const a = this.app,
      g = a.g!;
    const out = [
      itemCard(g, it, {
        compare: !view.full,
        short: true,
        hints: [a.input.pad ? 'LB takes it' : 'Click to take it', this.more ?? ''].filter(Boolean),
      }),
    ];
    if (view.full) {
      const d = deepCard(g, it);
      if (d) out.push(d);
      const s = placesInOrder(g.ch, it)[0],
        p = s && g.preview(it, s);
      if (p) for (const o of p.out) out.push(itemCard(g, o.it, { worn: true, short: true }));
    }
    return out;
  }
  private pin(q: GroundItem) {
    const a = this.app,
      g = a.g!,
      it = q.item as Item;
    const deep = view.full ? deepCard(g, it, undefined, true) : null;
    const more = placesInOrder(g.ch, it).length > 0;
    this.el.replaceChildren(
      h('div.said', null, deep ?? itemCard(g, it, { compare: true, short: true })),
      h(
        'div.acts',
        null,
        h(
          'button.btn.gold',
          {
            onclick: () => {
              g.ctl.i.thing = { k: 'item', id: q.id };
              g.ctl.i.goto = null;
              this.drop();
            },
          },
          'Take it',
        ),
        more ? h('button.btn', { onclick: () => this.turn() }, view.full ? 'The short of it' : 'Compare') : null,
        h('button.btn.quiet', { onclick: () => this.drop() }, 'Leave it'),
      ),
    );
    this.el.hidden = false;
  }
}
