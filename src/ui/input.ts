import type { App } from '../app';
import type { Thing } from '../sim/player';
import type { Unit } from '../sim/types';
import { SKILLS } from '../data/skills';
import { dirX, dirY } from '../core/math';

/** Mouse, keyboard, touch and gamepad, all turned into the same intent (sim/player.ts). */
const C = Math.SQRT1_2;
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const SKILLKEY: Record<string, number> = { Digit1: 2, Digit2: 3, Digit3: 4, Digit4: 5, Numpad1: 2, Numpad2: 3, Numpad3: 4, Numpad4: 5 };
const PRESS: Record<string, string> = { KeyQ: 'red', KeyE: 'blue', KeyR: 'dawn', Space: 'dodge', KeyF: 'interact', KeyT: 'portal', KeyX: 'swap', KeyZ: 'run' };
const PAGE: Record<string, string> = { KeyI: 'inv', KeyB: 'inv', KeyC: 'char', KeyK: 'skill', KeyJ: 'journal', KeyM: 'map', Tab: 'overlay', KeyO: 'options', KeyU: 'box', KeyH: 'mate' };

export class Input {
  touch = false;
  pad = false;
  mx = 0;
  my = 0;
  shift = false;
  private keys = new Set<string>();
  private left = false;
  private right = false;
  private mode: 'none' | 'move' | 'attack' | 'thing' = 'none';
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
    private view: HTMLElement
  ) {
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.release());
    view.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      if (this.touch) this.setTouch(false);
      this.pad = false;
      this.mx = e.clientX;
      this.my = e.clientY;
      this.over = e.target !== view;
    });
    addEventListener('pointerdown', e => {
      app.audio.unlock();
      if (e.pointerType === 'touch') this.setTouch(true);
      else if (this.touch) this.setTouch(false);
    }, true);
    view.addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointerup', e => this.up(e));
    addEventListener('pointercancel', e => this.up(e));
    addEventListener('pointermove', e => this.drag(e));
    view.addEventListener('wheel', e => {
      const s = app.set;
      s.zoom = Math.max(0.8, Math.min(1.25, s.zoom + Math.sign(e.deltaY) * 0.05));
      app.applySettings();
    }, { passive: true });
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) this.setTouch(true);
  }

  private setTouch(on: boolean) {
    if (this.touch === on) return;
    this.touch = on;
    document.body.classList.toggle('touch', on);
    document.body.classList.toggle('compact', this.app.compact);
    this.release();
  }
  /** Let go of everything: focus was lost or a page opened. */
  release() {
    this.keys.clear();
    this.left = this.right = false;
    this.mode = 'none';
    this.held.length = 0;
    this.stick = null;
    this.aim = null;
    const g = this.app.g;
    if (g) {
      const I = g.ctl.i;
      I.mx = I.my = 0;
      I.hold = null;
      I.unit = null;
      I.stand = false;
    }
  }

  // ------------------------------------------------------------ keyboard
  private key(e: KeyboardEvent, on: boolean) {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && e.code !== 'Escape') return;
    this.shift = e.shiftKey;
    const app = this.app;
    if (on) app.audio.unlock();
    if (app.state !== 'play') {
      if (on && e.code === 'Escape') app.title.escape();
      return;
    }
    if (e.code === 'AltLeft' || e.code === 'AltRight') {
      app.ui.float.showAll = on;
      e.preventDefault();
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    if (!on) {
      this.keys.delete(e.code);
      const s = SKILLKEY[e.code];
      if (s !== undefined) this.held = this.held.filter(q => q !== s);
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      app.ui.escape();
      return;
    }
    if (e.repeat) {
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      return;
    }
    // with something open, Tab moves along it, as it does everywhere else
    if (e.code === 'Tab' && (app.ui.modal || app.ui.anyOpen)) return;
    if (PAGE[e.code]) {
      e.preventDefault();
      app.ui.toggle(PAGE[e.code]);
      return;
    }
    // a number pressed over a skill puts it on that key
    const s = SKILLKEY[e.code];
    if (s !== undefined && app.ui.bindHover(s)) return;
    if (app.ui.modal) return;
    this.touch = false;
    this.pad = false;
    if (MOVE[e.code]) {
      this.keys.add(e.code);
      this.walkT = 0;
      e.preventDefault();
    } else if (s !== undefined) {
      this.hold(s);
      e.preventDefault();
    } else if (PRESS[e.code]) {
      // a button that was clicked earlier must not hear the space bar
      (document.activeElement as HTMLElement | null)?.blur?.();
      app.press(PRESS[e.code]);
      e.preventDefault();
    }
  }
  private hold(slot: number) {
    const g = this.app.g;
    const id = g?.ch.binds[slot];
    if (!g || !id) return;
    if (!this.held.includes(slot)) this.held.push(slot);
    g.ctl.i.press.push('skill:' + id);
  }

  // ------------------------------------------------------------ mouse and touch on the world
  private down(e: PointerEvent) {
    const app = this.app;
    const g = app.g;
    if (!g || app.state !== 'play' || app.ui.modal) return;
    if (e.pointerType === 'touch') {
      e.preventDefault();
      if (!this.stick && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.25) {
        this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp };
        app.ui.stick(this.stick.x0, this.stick.y0, 0, 0);
      } else this.tap(e.clientX, e.clientY);
      return;
    }
    this.mx = e.clientX;
    this.my = e.clientY;
    if (app.ui.dropCarried()) return;
    app.ui.closeSoft();
    if (e.button === 2) {
      this.right = true;
      if (!g.ch.binds[1]) app.ui.hud.toast('Nothing is on the right button yet', '');
      else g.ctl.i.press.push('skill:' + g.ch.binds[1]);
      return;
    }
    if (e.button !== 0) return;
    this.left = true;
    const hv = this.look();
    if (this.shift) this.mode = 'attack';
    else if (hv && hv.k !== 'unit') {
      this.mode = 'thing';
      g.ctl.i.thing = { k: hv.k, id: hv.id } as Thing;
      g.ctl.i.goto = null;
    } else if (hv) {
      this.mode = 'attack';
      this.target = hv.id;
    } else {
      this.mode = this.walkT < 6 ? 'attack' : 'move';
      // a quick click can come and go between two frames, and still means it
      if (this.mode === 'move') {
        g.ctl.i.goto = app.stage.ground(e.clientX, e.clientY);
        g.ctl.i.thing = null;
      }
    }
    if (this.mode === 'attack' && g.ch.binds[0]) g.ctl.i.press.push('skill:' + g.ch.binds[0]);
  }
  private up(e: PointerEvent) {
    if (this.stick?.id === e.pointerId) {
      const s = this.stick;
      this.stick = null;
      this.app.ui.stick(-1, -1, 0, 0);
      // a thumb that never moved was pointing, not steering; a slow one only counts if it was pointing at something
      const held = e.timeStamp - s.t;
      if (held < 900 && Math.hypot(e.clientX - s.x0, e.clientY - s.y0) < 12) this.tap(e.clientX, e.clientY, held > 230);
    }
    if (this.aim?.id === e.pointerId) {
      this.held = this.held.filter(q => q !== this.aim!.slot);
      this.aim = null;
    }
    if (e.pointerType === 'touch') return;
    if (e.button === 0) {
      this.left = false;
      this.mode = 'none';
      this.target = -1;
    }
    if (e.button === 2) this.right = false;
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
    this.aim = { id: e.pointerId, slot, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
    this.hold(slot);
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

  private look() {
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
    this.readPad();
    if (app.ui.modal) {
      I.mx = I.my = 0;
      I.hold = null;
      st.hover = null;
      this.cursor('hand');
      return;
    }
    // walking keys, stick or thumb
    let sx = 0;
    let sy = 0;
    for (const k of this.keys) {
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
    let hold: string | null = null;
    const last = this.held[this.held.length - 1];
    if (last !== undefined) hold = g.ch.binds[last];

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
      const q = I.unit != null ? g.w.get(I.unit)! : this.ahead(g.u);
      st.hover = q ? { k: 'unit', id: q.id } : null;
    } else {
      const p = st.ground(this.mx, this.my);
      I.ax = p.x;
      I.ay = p.y;
      const hv = overUi ? null : this.look();
      st.hover = hv;
      const foe = hv?.k === 'unit' ? hv.id : null;
      I.unit = foe;
      this.cursor(hv ? (hv.k === 'unit' ? 'sword' : hv.k === 'npc' ? 'talk' : hv.k === 'obj' ? 'spade' : 'hand') : 'hand');
      if (this.right && !overUi) hold = g.ch.binds[1] ?? hold;
      else if (this.left && last === undefined) {
        if (this.mode === 'attack') {
          const t = g.w.get(this.target);
          if (foe !== null) this.target = foe;
          else if (t && !t.dead && Math.hypot(t.x - p.x, t.y - p.y) < 2.2) I.unit = t.id;
          else if (!this.shift && this.walkT >= 6) this.mode = 'move';
          hold = g.ch.binds[0];
        }
        if (this.mode === 'move' && !overUi) {
          if (foe !== null && Math.hypot(I.ax - g.u.x, I.ay - g.u.y) < 9) {
            this.mode = 'attack';
            this.target = foe;
          } else {
            hold = null;
            if (Math.hypot(p.x - g.u.x, p.y - g.u.y) > 0.35) I.goto = { x: p.x, y: p.y };
            I.thing = null;
          }
        }
      }
    }
    if (hold && SKILLS[hold]?.aura) hold = null;
    I.hold = hold;
  }

  /** For thumbs: whoever is most plainly in front of you gets the name plate. */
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
    if (!gp) return;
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
        const slots: [number, number][] = [[0, 0], [2, 1], [3, 2], [5, 3], [7, 4], [6, 5]];
        for (const [i, s] of slots) {
          if (hit(i)) {
            if (i === 0 && !this.ahead(app.g!.u) && app.g!.nearestThing(2.4)) app.press('interact');
            else this.hold(s);
          } else if (!b[i] && this.padWas[i]) this.held = this.held.filter(q => q !== s);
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
