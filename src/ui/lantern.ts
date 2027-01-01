import { clamp } from '../core/math';
import { h, put } from './dom';

/** The Ember, in a parish bell with a window cut in it (tools/blender/people/orbs.py, bell()).
    While it fills, the leaves of the window are shut and the light climbs behind the holes in them.
    When it is full they stand open with a small sun between them, and the word on the beam changes: nobody has to see a colour or a movement to know. */
export class Lantern {
  el: HTMLButtonElement;
  private hearth = h('i.firebox', null, h('i.coals'), h('i.sol'));
  private word = h('span.word');
  constructor(sel: string, props: Record<string, unknown>, ...kids: Node[]) {
    this.el = h<HTMLButtonElement>(
      'button.emberbell' + sel,
      props,
      h('span.hung', null, this.hearth, h('i.bell'), this.word),
      h('i.flash'),
      kids,
    );
  }
  /** `ember` 0 to 100. `dawn` is the seconds of day still left, `whole` how many there were. */
  update(ember: number, dawn: number, whole: number, short = false) {
    const day = dawn > 0,
      full = ember >= 100 || day;
    const v = day ? clamp(dawn / Math.max(1, whole), 0, 1) : clamp(ember / 100, 0, 1);
    put(this.hearth, '--v', (v * 100).toFixed(0) + '%');
    if (put(this.el, '.full', full) && full) {
      this.el.classList.remove('back');
      void this.el.offsetWidth;
      this.el.classList.add('back');
    }
    put(this.el, '.day', day);
    put(
      this.word,
      'text',
      day
        ? `Dawn ${Math.ceil(dawn)}`
        : full
          ? 'Dawn'
          : short
            ? String(Math.floor(ember))
            : `Ember ${Math.floor(ember)}`,
    );
  }
}
