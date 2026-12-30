import { h, Kid } from './dom';
import type { Ui } from './ui';

/** A page of the book. Rebuilt whole whenever something on it changes; they are small. */
export abstract class Page {
  el: HTMLElement;
  body = h('div.pagebody');
  /** Whether the world is waiting meanwhile. */
  waits = h('p.waits', { 'aria-live': 'off' });
  shown = false;
  constructor(
    protected ui: Ui,
    public id: string,
    public side: 'left' | 'right',
    public title: string,
  ) {
    this.el = h(
      'section.page.' + side + '.p-' + id,
      { role: 'dialog', 'aria-label': title, hidden: true },
      h('h2', null, title),
      h('button.close', { onclick: () => ui.close(id), 'aria-label': 'Close' }),
      this.body,
      this.waits,
    );
  }
  get g() {
    return this.ui.app.g!;
  }
  abstract build(): Kid;
  render() {
    const y = this.body.scrollTop;
    this.body.replaceChildren();
    const k = this.build();
    if (k) for (const n of Array.isArray(k) ? k : [k]) if (n) this.body.append(n as Node);
    this.body.scrollTop = y;
  }
  /** Called when it is opened and closed. */
  opened() {}
  closed() {}
}
