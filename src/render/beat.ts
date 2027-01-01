/**
 * How many pictures a second, and when the next one is due.
 *
 * Drawing is nearly all the work this game does, so a phone in the hand gets as warm as there are pictures. A screen asks
 * for one every time it could show one, sixty or a hundred and twenty times a second, whether anything has moved or not.
 */
/** Held in the hand, and so running on a battery: a finger is what points at it. */
export const PORTABLE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export class Beat {
  private asked = -1;
  private drawn = -1e9;
  /** Milliseconds between two pictures this screen can show: the shortest gap of late. */
  private every = 1000 / 60;
  /** The screen could show a picture at `now`. Is it time for one, if so many a second are wanted? 0 wants every one. */
  due(now: number, wanted: number): boolean {
    const gap = this.asked < 0 ? 0 : now - this.asked;
    this.asked = now;
    if (gap > 2) this.every = gap < this.every ? gap : this.every + (Math.min(gap, 40) - this.every) * 0.05;
    // the next chance would be further from the right moment than this one
    if (wanted > 0 && now - this.drawn + this.every * 0.6 < 1000 / wanted) return false;
    this.drawn = now;
    return true;
  }
}

/** What is going on, as far as it matters for how often to draw. */
export interface Going {
  saving: boolean;
  portable: boolean;
  /** The title, or a story being told. */
  telling: boolean;
  /** Nothing moves: a page is open and the world waits. */
  still: boolean;
  /** A page lies over a place where nothing can happen to anybody. */
  covered: boolean;
}
/** `loop`: how often to look at the thumbs, move things and refresh the page. `scene`: the least milliseconds between two drawings of the world. `goal`: what this machine is expected to keep up with, 0 if there is nothing to be learnt from it now. */
export function tempo(q: Going): { loop: number; scene: number; goal: number } {
  const full = q.saving ? 30 : q.portable ? 60 : 0;
  if (q.telling) {
    const loop = q.portable ? 30 : full;
    return { loop, scene: 0, goal: loop === full ? full || 60 : 0 };
  }
  return {
    loop: full,
    scene: q.still ? (q.saving ? 250 : 100) : q.covered && q.saving ? 65 : 0,
    goal: q.still || (q.covered && q.saving) ? 0 : full || 60,
  };
}
