import type { App } from '../app';
import type { Thing } from '../sim/player';
import type { Unit } from '../sim/types';
import { SKILLS } from '../data/skills';
import { dirX, dirY } from '../core/math';
import { Grip, type Sight } from './aim';
import { actOf, learn, printKeys } from './keys';

/** Mouse, keyboard, touch and gamepad, all turned into the same intent (sim/player.ts). */
const C = Math.SQRT1_2;
/** What the table in keys.ts names, and what this page does about it. */
const MOVE: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const SLOT: Record<string, number> = { skill2: 2, skill3: 3, skill4: 4, skill5: 5 };
const PRESS = new Set(['red', 'blue', 'dawn', 'dodge', 'interact', 'portal', 'swap', 'run']);
const PAGE = new Set(['inv', 'char', 'skill', 'journal', 'map', 'overlay', 'options', 'box', 'mate']);
/** A mouse button, as it is counted among those that are down. */
const BIT = [1, 4, 2];
type Hit = { k: 'unit' | 'item' | 'obj' | 'npc' | 'exit'; id: number } | null;

export class Input {
  touch = false;
  pad = false;
  mx = 0;
  my = 0;
  shift = false;
  /** Which place on the shelf the right hand holds. Always the second, unless the keys are set to put things in it. */
  hand = 1;
  private who: unknown = null;
  /** Walking keys that are down: the key, and the way it goes. */
  private keys = new Map<string, string>();
  private left = false;
  private right = false;
  /** The left button, the right one, and the skill keys: each has somebody it was pressed for. */
  private gl = new Grip();
  private gr = new Grip();
  private gk = new Grip();
  /** Who was clicked a moment ago. The click may have been over before the next picture was drawn. */
  private late = { id: -1, t: 0 };
  /** For thumbs and pads: who was last pointed at. */
  private target = -1;
  private held: number[] = [];
  private walkT = 99;
  private stick: { id: number; x0: number; y0: number; x: number; y: number; t: number } | null = null;
  private aim: { id: number; slot: number; x0: number; y0: number; dx: number; dy: number } | null = null;
  private padWas: boolean[] = [];
  private cur = '';
  private pointer = { x: 0, y: 0 };
  /** The pointer is on a page or a button, not on the world. */
  private over = false;

  constructor(
    private app: App,
    private view: HTMLElement,
  ) {
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.release());
    view.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      if (this.touch) this.setTouch(false);
      this.pad = false;
      if (Math.hypot(e.clientX - this.mx, e.clientY - this.my) > 1) this.gl.fixed = this.gr.fixed = null;
      this.mx = e.clientX;
      this.my = e.clientY;
      this.shift = e.shiftKey;
      this.over = e.target !== view;
      // a second button on a mouse that has one down already arrives as a move, and so does letting go of the first
      if (e.button >= 0) {
        if (!(e.buttons & (BIT[e.button] ?? 0))) this.up(e);
        else if (e.target === view) this.down(e);
      }
      // and one that came up where we could not see it does not arrive at all
      if (this.left && !(e.buttons & 1)) this.lift(0);
      if (this.right && !(e.buttons & 2)) this.lift(2);
    });
    addEventListener('gamepaddisconnected', () => {
      this.pad = false;
      this.padWas = [];
      this.release();
    });
    addEventListener(
      'pointerdown',
      e => {
        app.audio.unlock();
        if (e.pointerType === 'touch') this.setTouch(true);
        else if (this.touch) this.setTouch(false);
      },
      true,
    );
    view.addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointerup', e => this.up(e));
    addEventListener('pointercancel', e => this.up(e));
    addEventListener('pointermove', e => this.drag(e));
    view.addEventListener(
      'wheel',
      e => {
        const s = app.set;
        s.zoom = Math.max(0.8, Math.min(1.25, s.zoom + Math.sign(e.deltaY) * 0.05));
        app.applySettings();
      },
      { passive: true },
    );
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) this.setTouch(true);
  }

  private setTouch(on: boolean) {
    if (this.touch === on) return;
    this.touch = on;
    // whoever has a pointer again has a key for it, and no button to take it back
    if (!on && this.app.ui) this.app.ui.float.kept = false;
    document.body.classList.toggle('touch', on);
    document.body.classList.toggle('compact', this.app.compact);
    this.release();
  }
  /** Let go of everything: focus was lost or a page opened. */
  release() {
    this.keys.clear();
    this.left = this.right = this.shift = false;
    for (const q of [this.gl, this.gr, this.gk]) q.up();
    this.late.t = 0;
    this.target = -1;
    this.held.length = 0;
    this.pointer = { x: 0, y: 0 };
    if (this.stick) this.app.ui.stick(-1, -1, 0, 0);
    this.stick = null;
    this.aim = null;
    if (this.app.ui) this.app.ui.float.showAll = false;
    const g = this.app.g;
    if (g) {
      const I = g.ctl.i;
      I.mx = I.my = 0;
      I.hold = null;
      I.unit = null;
      I.stand = false;
      I.keep = false;
    }
  }
  /** What a place on the shelf uses now. The second is the right hand, and may be holding what belongs to another. */
  skillAt(i: number): string | null {
    const b = this.app.g?.ch.binds;
    if (!b) return null;
    return (i === 1 && this.picks && b[this.hand]) || b[i] || null;
  }
  get picks() {
    return this.app.set.cast === 'select';
  }

  // ------------------------------------------------------------ keyboard
  private key(e: KeyboardEvent, on: boolean) {
    const t = e.target as HTMLElement | null;
    // what goes into a box is not for us, but a key that comes up there may have gone down out here
    if (on && t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && e.code !== 'Escape') return;
    this.shift = e.shiftKey;
    const app = this.app;
    if (on) app.audio.unlock();
    if (on && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && e.key && learn(e.code, e.key))
      printKeys(document, app.set);
    if (app.state !== 'play') {
      if (on && e.code === 'Escape') app.title.escape();
      return;
    }
    const act = actOf(app.set, e.code) ?? '';
    if (act === 'labels') {
      app.ui.float.showAll = on;
      e.preventDefault();
      return;
    }
    // whatever it does now, a key that comes up is up
    if (!on) {
      this.keys.delete(e.code);
      if (act in SLOT) this.drop(SLOT[act]);
    }
    if (e.ctrlKey || e.metaKey || !on) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      app.ui.escape();
      return;
    }
    if (e.repeat) {
      if (act && (e.code === 'Tab' || e.code === 'Space')) e.preventDefault();
      return;
    }
    // with something open, Tab moves along it, as it does everywhere else
    if (e.code === 'Tab' && (app.ui.modal || app.ui.anyOpen)) return;
    if (act === 'hands') {
      e.preventDefault();
      app.ui.hands.toggle();
      return;
    }
    if (PAGE.has(act)) {
      e.preventDefault();
      app.ui.toggle(act);
      return;
    }
    // a number pressed over a skill puts it on that key
    const s: number | undefined = SLOT[act];
    if (s !== undefined && app.ui.bindHover(s)) return;
    if (app.ui.modal) return;
    this.touch = false;
    this.pad = false;
    if (act in MOVE) {
      this.keys.set(e.code, act);
      this.walkT = 0;
      e.preventDefault();
    } else if (s !== undefined) {
      this.hold(s);
      e.preventDefault();
    } else if (PRESS.has(act)) {
      // a button that was clicked earlier must not hear the space bar
      (document.activeElement as HTMLElement | null)?.blur?.();
      app.press(act);
      e.preventDefault();
    }
  }
  /** A key, a pad button or a thumb is on this place of the shelf. */
  private hold(slot: number) {
    const g = this.app.g;
    const id = this.skillAt(slot);
    if (!g || !id) return;
    // set to choose first: the key only puts it in the right hand. A rite is not aimed at anything, so it is simply begun
    if (this.picks && slot > 1 && !SKILLS[id]?.aura) {
      this.hand = this.hand === slot ? 1 : slot;
      this.app.audio.ui('click');
      return;
    }
    if (!this.held.length) {
      const hv = !this.kept || this.over || this.touch || this.pad ? null : this.look();
      this.gk.down('attack', hv?.k === 'unit' ? hv.id : null);
    }
    if (!this.held.includes(slot)) this.held.push(slot);
    g.ctl.i.press.push('skill:' + id);
  }
  private drop(slot: number) {
    this.held = this.held.filter(q => q !== slot);
    if (!this.held.length) this.let(this.gk);
  }
  /** A button came up. Who it was for still counts for as long as a press is remembered. */
  private let(q: Grip) {
    if (this.kept && q.target !== null && !q.spent) this.late = { id: q.target, t: 0.4 };
    q.up();
  }
  /** Set to stay with the one that was clicked. */
  private get kept() {
    return this.app.set.aim === 'commit';
  }

  // ------------------------------------------------------------ mouse and touch on the world
  private down(e: PointerEvent) {
    const app = this.app;
    const g = app.g;
    if (!g || app.state !== 'play' || app.ui.modal) return;
    if (e.pointerType === 'touch') {
      e.preventDefault();
      app.ui.hands?.close();
      if (!this.stick && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.25) {
        this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp };
        app.ui.stick(this.stick.x0, this.stick.y0, 0, 0);
      } else this.tap(e.clientX, e.clientY);
      return;
    }
    this.mx = e.clientX;
    this.my = e.clientY;
    this.shift = e.shiftKey;
    this.over = false;
    if (app.ui.dropCarried()) return;
    // what was clicked is what could be seen: a page that closes now moves the picture over
    const hv = this.look(),
      foe = hv?.k === 'unit' ? hv.id : null,
      spot = app.stage.ground(e.clientX, e.clientY),
      way = app.stage.way;
    app.ui.closeSoft();
    const moved = app.stage.way === way ? null : spot;
    const I = g.ctl.i,
      kept = this.kept || !!moved;
    this.late.t = 0;
    // one that is chosen is walked up to and struck. Whatever the hero was on his way to is forgotten
    if (kept && (e.button === 2 || this.shift || foe !== null)) I.goto = I.thing = null;
    if (e.button === 2) {
      const id = this.skillAt(1);
      this.right = true;
      this.gr.down('attack', kept ? foe : null, moved);
      if (!id) app.ui.hud.toast('Nothing is on the right button yet', '');
      else I.press.push('skill:' + id);
      return;
    }
    if (e.button !== 0) return;
    this.left = true;
    if (this.shift) this.gl.down('attack', kept ? foe : null, moved);
    else if (hv && hv.k !== 'unit') {
      this.gl.down('thing');
      I.thing = { k: hv.k, id: hv.id } as Thing;
      I.goto = null;
    } else if (hv) this.gl.down('attack', hv.id, moved);
    else {
      this.gl.down(this.walkT < 6 ? 'attack' : 'move', null, moved);
      // a quick click can come and go between two frames, and still means it
      if (this.gl.mode === 'move') {
        I.goto = spot;
        I.thing = null;
      }
    }
    if (this.gl.mode === 'attack' && g.ch.binds[0]) I.press.push('skill:' + g.ch.binds[0]);
  }
  private up(e: PointerEvent) {
    if (this.stick?.id === e.pointerId) {
      const s = this.stick;
      this.stick = null;
      this.app.ui.stick(-1, -1, 0, 0);
      // a thumb that never moved was pointing, not steering; a slow one only counts if it was pointing at something. One the phone took away meant nothing
      const held = e.timeStamp - s.t;
      if (e.type !== 'pointercancel' && held < 900 && Math.hypot(e.clientX - s.x0, e.clientY - s.y0) < 12)
        this.tap(e.clientX, e.clientY, held > 230);
    }
    if (this.aim?.id === e.pointerId) {
      const slot = this.aim!.slot;
      this.aim = null;
      this.drop(slot);
    }
    if (e.pointerType === 'touch') return;
    // a mouse that is taken away does not say which button it had
    if (e.button === 0 || e.type === 'pointercancel') this.lift(0);
    if (e.button === 2 || e.type === 'pointercancel') this.lift(2);
  }
  private lift(button: 0 | 2) {
    if (button) this.right = false;
    else {
      this.left = false;
      this.target = -1;
    }
    this.let(button ? this.gr : this.gl);
  }
  private drag(e: PointerEvent) {
    if (this.stick?.id === e.pointerId) {
      const s = this.stick;
      s.x = e.clientX;
      s.y = e.clientY;
      // the stick follows a thumb that wanders
      const d = Math.hypot(s.x - s.x0, s.y - s.y0);
      if (d > 62) {
        s.x0 += ((s.x - s.x0) * (d - 62)) / d;
        s.y0 += ((s.y - s.y0) * (d - 62)) / d;
      }
    }
    if (this.aim?.id === e.pointerId) {
      this.aim.dx = e.clientX - this.aim.x0;
      this.aim.dy = e.clientY - this.aim.y0;
    }
  }
  /** A touch button went down. */
  slotDown(slot: number, e: PointerEvent) {
    e.preventDefault();
    if (this.aim) this.held = this.held.filter(q => q !== this.aim!.slot);
    this.aim = { id: e.pointerId, slot, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
    this.hold(slot);
    // it only went into the other hand: there is nothing to aim
    if (!this.held.includes(slot)) this.aim = null;
  }
  private tap(x: number, y: number, slow = false) {
    const g = this.app.g!;
    const st = this.app.stage;
    const lb = this.app.ui.float.at(x, y, 8);
    const hv = lb !== null ? { k: 'item' as const, id: lb } : st.pick(x, y, 1.7);
    const I = g.ctl.i;
    // a name, or a thumb left on the thing: look before taking (ui/look.ts)
    if (hv?.k === 'item' && (lb !== null || slow) && this.app.ui.look.tap(hv.id)) return;
    if (!hv) {
      this.app.ui.look.drop();
      if (slow) return;
      const p = st.ground(x, y);
      I.goto = p;
      I.thing = null;
    } else if (hv.k === 'unit') {
      I.unit = hv.id;
      this.target = hv.id;
      if (g.ch.binds[0]) I.press.push('skill:' + g.ch.binds[0]);
    } else {
      I.thing = { k: hv.k, id: hv.id } as Thing;
      I.goto = null;
    }
  }

  private look(): Hit {
    const st = this.app.stage;
    const lb = this.app.ui.float.at(this.mx, this.my);
    return lb !== null ? { k: 'item' as const, id: lb } : st.pick(this.mx, this.my, 1);
  }

  // ------------------------------------------------------------ once a frame, before the simulation
  frame(dt: number) {
    const overUi = this.over;
    const app = this.app;
    const g = app.g!;
    const I = g.ctl.i;
    const st = app.stage;
    this.walkT += dt;
    // somebody else's hands
    if (this.who !== g) {
      if (this.who) this.hand = 1;
      this.who = g;
    }
    this.readPad();
    if (app.ui.modal) {
      // whatever was held when it opened is let go, however it was opened
      if (this.left || this.right || this.held.length || this.keys.size || this.stick || this.aim || this.shift)
        this.release();
      app.ui.hands?.close();
      st.lock = -1;
      I.mx = I.my = 0;
      I.hold = null;
      st.hover = null;
      this.cursor('hand');
      return;
    }
    // walking keys, stick or thumb
    let sx = 0;
    let sy = 0;
    for (const k of new Set(this.keys.values())) {
      sx += MOVE[k][0];
      sy += MOVE[k][1];
    }
    if (this.stick) {
      const dx = this.stick.x - this.stick.x0;
      const dy = this.stick.y - this.stick.y0;
      const d = Math.hypot(dx, dy);
      app.ui.stick(this.stick.x0, this.stick.y0, dx, dy);
      if (d > 9) {
        const v = Math.min(1, (d - 9) / 34);
        sx = (dx / d) * v;
        sy = (dy / d) * v;
      }
    }
    if (this.pad) {
      sx = this.pointer.x;
      sy = this.pointer.y;
    }
    const n = Math.max(1, Math.hypot(sx, sy));
    sx /= n;
    sy /= n;
    I.mx = (sx + sy) * C;
    I.my = (-sx + sy) * C;
    if (Math.hypot(I.mx, I.my) > 0.2) this.walkT = Math.min(this.walkT, this.keys.size ? 0 : this.walkT);
    I.assist = this.touch || this.pad;
    I.stand = this.shift && !I.assist;
    // who strikes only the one that was clicked has said where: a mouse is taken at its word
    I.seek = app.set.seek && (I.assist || !this.kept);
    let hold: string | null = null;
    const last = this.held[this.held.length - 1];
    if (last !== undefined) hold = this.skillAt(last);
    I.keep = false;
    this.locked = -1;

    if (I.assist) {
      const a = this.aim;
      const t = this.target >= 0 ? g.w.get(this.target) : undefined;
      if (a && Math.hypot(a.dx, a.dy) > 20) {
        // dragging off a button aims it
        const wx = (a.dx + a.dy) * C;
        const wy = (-a.dx + a.dy) * C;
        const d = Math.hypot(wx, wy);
        const reach = Math.min(8, d / 14);
        I.assist = false;
        I.stand = true;
        I.ax = g.u.x + (wx / d) * reach;
        I.ay = g.u.y + (wy / d) * reach;
        I.unit = null;
      } else {
        I.ax = g.u.x + dirX(g.u.a) * 5;
        I.ay = g.u.y + dirY(g.u.a) * 5;
        I.unit = t && !t.dead && t.team === 1 && Math.hypot(t.x - g.u.x, t.y - g.u.y) < 12 ? t.id : null;
        if (!I.unit) this.target = -1;
      }
      if (Math.hypot(I.mx, I.my) > 0.2 || (hold && !I.unit)) this.target = -1;
      if (hold && I.assist && this.kept && !SKILLS[hold]?.self) {
        // one who is plainly in front when the button goes down is the one it is for
        const f = g.ctl.meant(hold),
          G = this.gk;
        if (G.target === null && !G.spent)
          G.target =
            I.unit ??
            (f && Math.hypot(f.x - g.u.x, f.y - g.u.y) < 4.5 + (SKILLS[hold]?.range ?? 0) * 0.5 ? f.id : null);
        const q = G.frame(this.sight(hold, g.u, f?.id ?? null, false));
        if (!q.hold) hold = null;
        I.unit = q.unit;
        if (q.stay) I.stand = true;
        if (G.target !== null) this.lock(G.target);
      }
      const q =
        this.locked >= 0
          ? g.w.get(this.locked)!
          : I.unit != null
            ? g.w.get(I.unit)!
            : (g.ctl.meant(g.ch.binds[0] ?? 'strike') ?? this.ahead(g.u));
      st.hover = q ? { k: 'unit', id: q.id } : null;
    } else {
      const p = st.ground(this.mx, this.my);
      I.ax = p.x;
      I.ay = p.y;
      const hv = overUi ? null : this.look();
      st.hover = hv;
      const foe = hv?.k === 'unit' ? hv.id : null;
      I.unit = foe;
      this.cursor(
        hv ? (hv.k === 'unit' ? 'sword' : hv.k === 'npc' ? 'talk' : hv.k === 'obj' ? 'spade' : 'hand') : 'hand',
      );
      const kept = this.kept;
      this.late.t -= dt;
      // the right button before the keys, and the keys before the left
      const right = this.right && (kept || !overUi) ? this.skillAt(1) : null;
      const grip = right ? this.gr : hold ? this.gk : this.left ? this.gl : null;
      const id = right ?? hold ?? g.ch.binds[0];
      if (grip === this.gl || (grip && (kept || grip.fixed))) {
        const q = grip.frame(this.sight(id, p, foe, overUi));
        hold = q.hold ? id : null;
        I.unit = q.unit;
        if (q.stay) I.stand = true;
        if (q.at) {
          I.ax = q.at.x;
          I.ay = q.at.y;
        }
        if (q.goto) I.goto = q.goto;
        if (grip.mode === 'move' && !overUi) I.thing = null;
        if (kept && grip.target !== null) this.lock(grip.target);
      } else if (grip) hold = id;
      else if (kept && this.late.t > 0 && this.foe(this.late.id)) this.lock((I.unit = this.late.id));
    }
    if (hold && SKILLS[hold]?.aura) hold = null;
    I.hold = hold;
    // it points at nobody and turns to somebody: say to whom
    if (hold && I.seek && !I.assist && I.unit === null && !st.hover) {
      const q = g.ctl.meant(hold);
      if (q) st.hover = { k: 'unit', id: q.id };
    }
    st.lock = this.locked;
  }

  /** What a grip has to go by: the skill it is for, the pointer, who is under it, and whether it is on a page. */
  private sight(id: string | null, at: { x: number; y: number }, foe: number | null, over: boolean): Sight {
    const g = this.app.g!,
      I = g.ctl.i;
    return {
      commit: this.kept,
      at,
      me: g.u,
      foe,
      over,
      still: this.shift && !this.touch && !this.pad,
      steer: Math.hypot(I.mx, I.my) > 0.2,
      walkT: this.walkT,
      find: q => this.foe(q),
      near: q => !!id && g.ctl.reaches(id, g.w.get(q)!),
      way: q => !!id && g.ctl.canGet(id, g.w.get(q)!),
    };
  }
  /** An enemy that can be struck, by number. */
  private foe(id: number): Unit | null {
    const t = this.app.g!.w.get(id);
    return t && !t.dead && t.team === 1 && !t.data.buried ? t : null;
  }
  /** Who is being kept to, for the picture. */
  locked = -1;
  private lock(id: number) {
    this.locked = id;
    this.app.g!.ctl.i.keep = true;
    this.app.stage.hover = { k: 'unit', id };
    this.cursor('sword');
  }

  /** For thumbs: with nobody close enough to strike, whoever is most plainly in front of you gets the name plate. */
  private ahead(u: Unit): Unit | null {
    let b: Unit | null = null;
    let bs = 1e9;
    for (const t of this.app.g!.w.active) {
      if (t.dead || t.team !== 1 || t.data.buried || t.data.dormant) continue;
      const dx = t.x - u.x;
      const dy = t.y - u.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) continue;
      const s = d - ((dx * dirX(u.a) + dy * dirY(u.a)) / Math.max(0.2, d)) * 2.4;
      if (s < bs) {
        bs = s;
        b = t;
      }
    }
    return b;
  }

  cursor(k: string) {
    if (k === this.cur) return;
    this.cur = k;
    this.view.style.cursor = `var(--cur-${k}), default`;
  }

  // ------------------------------------------------------------ gamepad
  private readPad() {
    const gp = navigator.getGamepads?.().find(p => p && p.connected && p.mapping === 'standard');
    if (!gp) {
      // not every browser says so when one is pulled out
      if (this.pad) {
        this.pad = false;
        this.padWas = [];
        this.release();
      }
      return;
    }
    const b = gp.buttons.map(q => q.pressed || q.value > 0.4);
    const ax = Math.abs(gp.axes[0]) > 0.18 ? gp.axes[0] : 0;
    const ay = Math.abs(gp.axes[1]) > 0.18 ? gp.axes[1] : 0;
    if (ax || ay || Math.hypot(gp.axes[2] ?? 0, gp.axes[3] ?? 0) > 0.4 || b.some((v, i) => v && !this.padWas[i])) {
      this.pad = true;
      if (this.touch) this.setTouch(false);
    }
    const app = this.app;
    const hit = (i: number) => b[i] && !this.padWas[i];
    if (this.pad) {
      this.pointer = { x: ax, y: ay };
      if (app.ui.modal || app.ui.anyOpen) {
        app.ui.padCursor(ax, ay, hit(0), hit(2));
        this.pointer = { x: 0, y: 0 };
        if (hit(1)) app.ui.escape();
      } else {
        // A strikes, or uses what is at your feet when nobody is about
        const slots: [number, number][] = [
          [0, 0],
          [2, 1],
          [3, 2],
          [5, 3],
          [7, 4],
          [6, 5],
        ];
        for (const [i, s] of slots) {
          if (hit(i)) {
            if (i === 0 && !this.ahead(app.g!.u) && app.g!.nearestThing(2.4)) app.press('interact');
            else this.hold(s);
          } else if (!b[i] && this.held.includes(s)) this.drop(s);
        }
        if (hit(1)) app.press('dodge');
        app.ui.float.steer(gp.axes[2] ?? 0, gp.axes[3] ?? 0); // the right stick goes over the names on the ground
        if (hit(4) && !app.ui.float.take()) app.press('interact');
        if (hit(12)) app.press('dawn');
        if (hit(13)) app.press('portal');
        if (hit(14)) app.press('red');
        if (hit(15)) app.press('blue');
      }
      if (hit(8)) app.ui.toggle('map');
      if (hit(9)) app.ui.toggle('inv');
      if (hit(10)) app.ui.toggle('skill');
      if (hit(11)) app.ui.toggle('char');
    }
    this.padWas = b;
  }
}
