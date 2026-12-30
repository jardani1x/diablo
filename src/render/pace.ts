/**
 * How fine a picture this machine can keep up with, found out while playing.
 *
 * A picture that comes too slowly is made coarser a step at a time. Two things are not a slow machine and used to be
 * taken for one: the stutter while a place is being got ready, and a machine that is held back by something other than
 * the number of dots (a phone saving its battery shows thirty pictures a second however coarse they are). So nothing is
 * judged for a while after arriving, and if half the dots have been given up and it is no quicker, they are given back.
 */
export type Tier = 'low' | 'medium' | 'high';
export interface Step {
  tier: Tier;
  k: number;
}

const LADDER: Step[] = [
  { tier: 'high', k: 1 },
  { tier: 'high', k: 0.85 },
  { tier: 'high', k: 0.7 },
  { tier: 'medium', k: 1 },
  { tier: 'medium', k: 0.85 },
  { tier: 'medium', k: 0.72 },
  { tier: 'low', k: 0.85 },
  { tier: 'low', k: 0.7 },
  // big screens with next to nothing behind them
  { tier: 'low', k: 0.55 },
  { tier: 'low', k: 0.42 },
];
/** Next to what is wanted: slower than this is too slow, quicker than this is easy. */
const SLOW = 1.26,
  EASY = 1.056;
/** Milliseconds: looked at together, not looked at after arriving, and how long to leave it alone once it has been no use. */
const LOOK = 1500,
  SETTLE = 4000,
  REST = 60000;

export class Pace {
  at: number;
  private last: number;
  private top: number;
  private goal = 1000 / 60;
  private l: number[] = [];
  private sum = 0;
  private wait = SETTLE;
  private rest = 0;
  private restFor = REST;
  private slow = 0;
  private easy = 0;
  /** Milliseconds since it was last made finer. */
  private up = Infinity;
  private climb = 0;
  private climbFor = 12000;
  /** Where the way down began, and how slow it was there. */
  private from: { at: number; ms: number } | null = null;
  /** `small`: a phone. It starts in the middle, and its picture is never coarser than one dot to a point of the page. */
  constructor(small: boolean) {
    this.top = small ? 3 : 0;
    this.at = this.top;
    this.last = small ? 7 : LADDER.length - 1;
  }
  get step(): Step {
    return LADDER[this.at];
  }
  /** So many pictures a second are wanted from now on, on the steps from `first` to `last`. True if that is news: it begins again at the finest of them. */
  aim(perSecond: number, first: number, last: number): boolean {
    const goal = 1000 / perSecond;
    if (goal === this.goal && first === this.top && last === this.last) return false;
    this.goal = goal;
    this.top = this.at = first;
    this.last = last;
    this.from = null;
    this.slow = this.easy = 0;
    this.rest = this.climb = 0;
    this.up = Infinity;
    this.settle();
    return true;
  }
  /** A new place, another size of window: what comes now is not to be judged. */
  settle(ms = SETTLE) {
    this.wait = Math.max(this.wait, ms);
    this.l.length = 0;
    this.sum = 0;
  }
  /** One more picture, so many milliseconds after the one before. True if the step has changed. */
  feed(ms: number): boolean {
    if (this.wait > 0) {
      this.wait -= ms;
      return false;
    }
    this.rest -= ms;
    this.climb -= ms;
    this.up += ms;
    this.l.push(ms);
    this.sum += ms;
    if (this.sum < LOOK) return false;
    // the middle one, so that a single hitch is only a single hitch
    const s = this.l.sort((a, b) => a - b),
      mid = s[s.length >> 1],
      late = s[Math.floor(s.length * 0.9)];
    this.l = [];
    this.sum = 0;
    if (mid > SLOW * this.goal) {
      this.easy = 0;
      return this.down(mid);
    }
    this.slow = 0;
    this.from = null;
    if (late < EASY * this.goal) this.easy++;
    else this.easy = 0;
    if (this.easy < 4 || this.at <= this.top || this.climb > 0) return false;
    this.easy = 0;
    this.up = 0;
    return this.go(this.at - 1);
  }
  private down(ms: number): boolean {
    if (this.rest > 0 || ++this.slow < 2) return false;
    // it was quick enough until it was made finer: back, and not again for a good while
    if (this.up < 15000 && !this.from) {
      this.climbFor = Math.min(this.climbFor * 3, 600000);
      this.climb = this.climbFor;
    }
    this.from ??= { at: this.at, ms };
    const no = this.at >= this.last || dots(this.at) < dots(this.from.at) * 0.45;
    if (no) {
      const { at, ms: was } = this.from;
      this.from = null;
      this.slow = 0;
      this.rest = this.restFor;
      this.restFor = Math.min(this.restFor * 2, 960000);
      // the dots were not what held it back
      return ms > was * 0.92 ? this.go(at) : false;
    }
    return this.go(this.at + 1);
  }
  private go(to: number): boolean {
    const was = this.at;
    this.at = Math.max(this.top, Math.min(this.last, to));
    this.wait = 700;
    return this.at !== was;
  }
}
/** How many dots a step has, next to the others. */
const dots = (i: number) => {
  const s = LADDER[i],
    k = { high: 1, medium: 0.9, low: 0.7 }[s.tier] * s.k;
  return k * k;
};
