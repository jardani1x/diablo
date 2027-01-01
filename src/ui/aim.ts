/**
 * Who a held button is for. Nothing in here knows about a page, a clock or a die: input.ts asks once a frame, and so do the tests.
 *
 * 'free' is how it has always been: whoever is under the pointer is struck, and a walk turns into a fight when somebody gets under it.
 * 'commit': the one that was clicked is struck until the button comes up, the enemy falls or there is no way to them; a walk stays a walk.
 */
export type Mode = 'none' | 'move' | 'attack' | 'thing';
export interface P {
  x: number;
  y: number;
}
export interface Sight {
  commit: boolean;
  /** Where the pointer is on the ground, and where the hero is. */
  at: P;
  me: P;
  /** The enemy under the pointer. A name lying over one hides it. */
  foe: number | null;
  /** The pointer is on a page or a button. */
  over: boolean;
  /** Told to stand still. */
  still: boolean;
  /** The walking keys are down, and seconds since they last were. */
  steer: boolean;
  walkT: number;
  /** A living enemy, or null when it is dead, gone or under the ground. */
  find(id: number): P | null;
  /** Whether the skill in this hand reaches it from where the hero stands. */
  near(id: number): boolean;
  /** Whether there is any way to get to it. */
  way(id: number): boolean;
}
export interface Want {
  /** Whom to strike, and whether to be striking at all. */
  unit: number | null;
  hold: boolean;
  /** Where to strike, if not at the pointer. */
  at: P | null;
  /** Where to walk. */
  goto: P | null;
  /** Do not take a step for it. */
  stay: boolean;
}
const idle = (): Want => ({ unit: null, hold: false, at: null, goto: null, stay: false });

/** One button of the mouse, or one key of the keyboard. */
export class Grip {
  mode: Mode = 'none';
  target: number | null = null;
  /** The one it was meant for is dead or out of reach: from here to letting go, not one step more. */
  spent = false;
  /** The picture moved under a pointer that did not: the ground that was clicked, which is meant until the pointer moves too. */
  fixed: P | null = null;

  down(mode: Mode, target: number | null = null, fixed: P | null = null) {
    this.mode = mode;
    this.target = target;
    this.spent = false;
    this.fixed = fixed;
  }
  up() {
    this.down('none');
  }

  /** What it comes to this frame. */
  frame(s: Sight): Want {
    if (this.mode === 'none' || this.mode === 'thing') return { ...idle(), unit: s.foe };
    return s.commit || this.fixed ? this.kept(s) : this.free(s);
  }

  private free(s: Sight): Want {
    const w = idle();
    w.unit = s.foe;
    if (this.mode === 'attack') {
      const t = this.target === null ? null : s.find(this.target);
      if (s.foe !== null) this.target = s.foe;
      else if (t && Math.hypot(t.x - s.at.x, t.y - s.at.y) < 2.2) w.unit = this.target;
      else if (!s.still && s.walkT >= 6) this.mode = 'move';
      w.hold = true;
    }
    if (this.mode === 'move' && !s.over) {
      if (s.foe !== null && Math.hypot(s.at.x - s.me.x, s.at.y - s.me.y) < 9) this.down('attack', s.foe);
      else {
        w.hold = false;
        w.goto = this.walk(s);
      }
    }
    return w;
  }

  private kept(s: Sight): Want {
    const w = idle();
    if (this.mode === 'move') {
      if (!s.over) w.goto = this.walk(s);
      return w;
    }
    if (this.target !== null) {
      const t = s.find(this.target);
      if (!t) {
        this.target = null;
        this.spent = true;
      } else {
        const near = s.near(this.target);
        // the walking keys know better than the button where to stand
        if (!near && !s.still && (this.spent || s.steer)) return w;
        if (!near && !s.still && !s.way(this.target)) {
          this.target = null;
          this.spent = true;
          return w;
        }
        return { unit: this.target, hold: true, at: { x: t.x, y: t.y }, goto: null, stay: s.still || this.spent };
      }
    }
    if (this.spent) {
      // the next one, if it is pointed at and can be had without a step
      if (s.over || s.foe === null || !s.near(s.foe)) return w;
      this.target = s.foe;
      return { unit: s.foe, hold: true, at: s.find(s.foe), goto: null, stay: true };
    }
    // pressed with nobody under it: it strikes where it points, and does not run after anybody
    return {
      unit: s.foe !== null && s.near(s.foe) ? s.foe : null,
      hold: true,
      at: this.fixed,
      goto: null,
      stay: s.still,
    };
  }

  private walk(s: Sight): P | null {
    const far = (p: P) => Math.hypot(p.x - s.me.x, p.y - s.me.y) > 0.35;
    // there, and the button is still down: on towards the pointer, as ever
    if (this.fixed && !far(this.fixed)) this.fixed = null;
    const p = this.fixed ?? s.at;
    return far(p) ? { x: p.x, y: p.y } : null;
  }
}
