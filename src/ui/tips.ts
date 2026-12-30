import { h } from './dom';

/** One floating card. Follows whatever is hovered or focused, and always stays on the page. */
export class Tips {
  el = h('div#tip', { role: 'tooltip', hidden: true });
  private owner: Element | null = null;
  private make: (() => HTMLElement | HTMLElement[] | null) | null = null;
  touch = false;

  constructor(root: HTMLElement) {
    root.appendChild(this.el);
  }

  /** Attach a card to an element. The card is built when it is needed, so it is never stale. */
  on(el: HTMLElement, make: () => HTMLElement | HTMLElement[] | null) {
    el.addEventListener('pointerenter', e => {
      if ((e as PointerEvent).pointerType !== 'touch') this.show(el, make);
    });
    el.addEventListener('pointerleave', () => this.hide(el));
    el.addEventListener('focus', () => {
      if (el.matches(':focus-visible')) this.show(el, make);
    });
    el.addEventListener('blur', () => this.hide(el));
    return el;
  }

  show(owner: Element, make: () => HTMLElement | HTMLElement[] | null) {
    const c = make();
    if (!c) return this.hide();
    this.owner = owner;
    this.make = make;
    this.el.replaceChildren(...(Array.isArray(c) ? c : [c]));
    this.el.hidden = false;
    this.place(owner.getBoundingClientRect());
  }

  /** Beside something in the world, which may be moving. Without cards it is the same ones, somewhere else. */
  at(r: DOMRect, c: HTMLElement[] | null) {
    this.owner = null;
    this.make = null;
    if (c) this.el.replaceChildren(...c);
    this.el.hidden = false;
    this.place(r);
  }

  /** The card about something in the world goes, and nobody else's. */
  away() {
    if (!this.owner) this.hide();
  }

  refresh() {
    if (this.owner && this.make && !this.el.hidden) {
      if (!this.owner.isConnected) this.hide();
      else this.show(this.owner, this.make);
    }
  }

  hide(owner?: Element) {
    if (owner && owner !== this.owner) return;
    this.owner = null;
    this.make = null;
    this.el.hidden = true;
  }

  private place(r: DOMRect) {
    const e = this.el;
    e.style.left = '0px';
    e.style.top = '0px';
    const W = innerWidth;
    const H = innerHeight;
    let b = e.getBoundingClientRect();
    const gap = 10;
    // something on a page: beside the page, so that what stands next to it can still be seen
    const page = this.owner?.closest('.page')?.getBoundingClientRect();
    // the first card names what the others are about: they go before the whole of it has to lie over the page
    if (page)
      while (e.children.length > 1 && b.width > Math.max(page.left, W - page.right) - gap - 6) {
        e.lastElementChild!.remove();
        b = e.getBoundingClientRect();
      }
    // on the side with the more room, if it will not go to the right
    let x = r.right + gap;
    if (x + b.width > W - 6) x = r.left - gap - b.width;
    let y = r.top + r.height / 2 - b.height / 2;
    if (page) {
      const p = page.left > W - page.right ? page.left - gap - b.width : page.right + gap;
      if (p >= 6 && p + b.width <= W - 6) x = p;
    }
    if (x < 6 && x > -46) x = 6; // near enough: over the edge of the thing itself, rather than over everything else
    if (x < 6) {
      // no room at either side: above or below
      x = Math.min(Math.max(6, r.left + r.width / 2 - b.width / 2), W - b.width - 6);
      y = r.top - gap - b.height;
      if (y < 6) y = r.bottom + gap;
    }
    y = Math.max(6, Math.min(y, H - b.height - 6));
    e.style.left = Math.round(x) + 'px';
    e.style.top = Math.round(y) + 'px';
  }
}
