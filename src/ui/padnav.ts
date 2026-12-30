import type { App } from '../app';

/** What one press of the cross or push of the stick means: at once, and then again after a moment if it is held. */
export class Repeat {
  private x = 0;
  private y = 0;
  private t = 0;
  constructor(
    private first = 0.38,
    private then = 0.15,
  ) {}
  /** The step to take now, or null. */
  step(x: number, y: number, dt: number): [number, number] | null {
    if (x !== this.x || y !== this.y) {
      this.x = x;
      this.y = y;
      this.t = this.first;
      return x || y ? [x, y] : null;
    }
    if (!x && !y) return null;
    if ((this.t -= dt) > 0) return null;
    this.t = this.then;
    return [x, y];
  }
}

interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Which of these lies next in that direction: near counts, straight ahead counts double. -1 if there is none. */
export function next(from: Spot, all: Spot[], dx: number, dy: number): number {
  let best = -1,
    least = Infinity;
  all.forEach((q, i) => {
    // from edge to edge along the way, and how far the two miss each other across it
    const ahead = dx
      ? dx > 0
        ? q.x - (from.x + from.w)
        : from.x - (q.x + q.w)
      : dy > 0
        ? q.y - (from.y + from.h)
        : from.y - (q.y + q.h);
    if (ahead < -6) return;
    const aside = dx
      ? Math.max(0, q.y - (from.y + from.h), from.y - (q.y + q.h))
      : Math.max(0, q.x - (from.x + from.w), from.x - (q.x + q.w));
    const mid = dx ? Math.abs(q.y + q.h / 2 - from.y - from.h / 2) : Math.abs(q.x + q.w / 2 - from.x - from.w / 2);
    const far = Math.max(0, ahead) + aside * 2.5 + mid * 0.2;
    if (far < least) {
      least = far;
      best = i;
    }
  });
  return best;
}

const REACH = 'button:not(:disabled), input:not(:disabled), textarea, a[href]';

/** A gamepad outside the game: the title, the coffins, the grave plot, sheets, options and the opening tale. (In play the pad belongs to input.ts.) */
export class PadNav {
  private was: boolean[] = [];
  private rep = new Repeat();
  private last = 0;
  constructor(
    private app: App,
    private title: HTMLElement,
  ) {}

  /** The page the pad is on: whatever lies on top. */
  private scope(): HTMLElement {
    const ui = this.app.ui;
    return (
      ui.root.querySelector<HTMLElement>('.sheet') ??
      (ui.talk.active
        ? ui.talk.el
        : ui.anyOpen
          ? ([...ui.root.querySelectorAll<HTMLElement>('.page')].find(p => p.offsetParent) ?? this.title)
          : this.title)
    );
  }

  frame() {
    const now = performance.now(),
      dt = Math.min(0.2, (now - this.last) / 1000);
    this.last = now;
    const gp = navigator.getGamepads?.().find(p => p && p.connected && p.mapping === 'standard');
    if (!gp) return;
    const b = gp.buttons.map(q => q.pressed || q.value > 0.4);
    const hit = (i: number) => b[i] && !this.was[i];
    const way = (v: number) => (Math.abs(v) > 0.55 ? Math.sign(v) : 0);
    const x = (b[15] ? 1 : 0) - (b[14] ? 1 : 0) || way(gp.axes[0]),
      y = (b[13] ? 1 : 0) - (b[12] ? 1 : 0) || way(gp.axes[1]);
    const go = this.rep.step(x, x ? 0 : y, dt);
    if (go || b.some((v, i) => v && !this.was[i])) this.app.input.pad = true;
    if (go) this.move(...go);
    if (hit(0)) this.press();
    if (hit(1)) this.app.title.escape();
    this.was = b;
  }

  private at(box: HTMLElement): HTMLElement | null {
    const a = document.activeElement as HTMLElement | null;
    return a && a !== document.body && box.contains(a) ? a : null;
  }
  private focus(el: HTMLElement | undefined | null) {
    el?.focus({ preventScroll: false, focusVisible: true } as FocusOptions);
  }
  private first(box: HTMLElement) {
    return box.querySelector<HTMLElement>('.hero.on, .gold') ?? box.querySelector<HTMLElement>(REACH);
  }
  private press() {
    const box = this.scope(),
      a = this.at(box);
    if (!a) return this.focus(this.first(box));
    this.app.audio.unlock();
    // a name cannot be written with a pad, so A there goes on to the next thing
    if (a.tagName === 'INPUT' && (a as HTMLInputElement).type === 'text') return this.move(1, 0);
    a.click();
  }
  private move(dx: number, dy: number) {
    const box = this.scope(),
      a = this.at(box);
    if (!a) return this.focus(this.first(box));
    if (dx && a.getAttribute('role') === 'radio' && a.classList.contains('hero'))
      return void a.dispatchEvent(new KeyboardEvent('keydown', { key: dx > 0 ? 'ArrowRight' : 'ArrowLeft' }));
    // the coffins are where the camera has them, and it may still be on its way: down from any of them is the panel
    if (dy && a.classList.contains('hero'))
      return dy > 0 ? this.focus(box.querySelector<HTMLElement>('.about input')) : undefined;
    if (dx && a instanceof HTMLInputElement && a.type === 'range') {
      if (dx > 0) a.stepUp();
      else a.stepDown();
      return void a.dispatchEvent(new Event('input'));
    }
    // of six coffins only the chosen one is a place to stop
    const all = [...box.querySelectorAll<HTMLElement>(REACH)].filter(
      q =>
        q !== a &&
        q.tabIndex >= 0 &&
        q.offsetParent &&
        !(q.classList.contains('hero') && (dy || !box.classList.contains('beside'))),
    );
    const r = all.map(q => q.getBoundingClientRect()).map(q => ({ x: q.x, y: q.y, w: q.width, h: q.height })),
      o = a.getBoundingClientRect();
    const i = next({ x: o.x, y: o.y, w: o.width, h: o.height }, r, dx, dy);
    if (i >= 0) this.focus(all[i]);
    else if (dy < 0) this.focus(box.querySelector<HTMLElement>('.hero.on'));
  }
}
