import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, type Settings } from '../src/save';
import { newIntent } from '../src/sim/player';
import { Input } from '../src/ui/input';

/** Just enough of a page for input.ts to believe in: things that listen, and a hero with six places on the shelf. */
type L = (e: any) => void;
const on = new Map<string, L[]>();
const listen = (t: string, f: L) => void on.set(t, [...(on.get(t) ?? []), f]);
let pads: (null | {
  connected: boolean;
  mapping: string;
  axes: number[];
  buttons: { pressed: boolean; value: number }[];
})[] = [];
const view: any = { addEventListener: (t: string, f: L) => listen('view:' + t, f), style: {} };
const elsewhere = { tagName: 'BUTTON' };

beforeEach(() => {
  on.clear();
  pads = [];
  vi.stubGlobal('addEventListener', listen);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  vi.stubGlobal('navigator', { getGamepads: () => pads });
  vi.stubGlobal('document', {
    body: { classList: { toggle: () => {} } },
    activeElement: null,
    querySelectorAll: () => [],
  });
});
afterEach(() => vi.unstubAllGlobals());

function page(set: Partial<Settings> = {}) {
  const units = new Map<number, any>();
  const u = { id: 1, x: 0, y: 0, a: 0, r: 0.4 };
  const foe = (id: number, x: number, y: number) => {
    const t = { id, x, y, r: 0.4, team: 1, dead: false, data: {} };
    units.set(id, t);
    return t;
  };
  const i = newIntent();
  const pressed: string[] = [];
  const app: any = {
    state: 'play',
    set: { ...DEFAULTS, keys: {}, seen: [], ...set },
    compact: false,
    audio: { unlock: () => {}, ui: () => {} },
    title: { escape: () => {} },
    press: (p: string) => pressed.push(p),
    applySettings: () => {},
    g: {
      u,
      ch: { binds: ['strike', 'fireball', 'frostnova', 'blizzard', null, null] },
      ctl: {
        i,
        reaches: (_: string, t: any) => Math.hypot(t.x - u.x, t.y - u.y) < 2,
        canGet: () => true,
        meant: () => null as any,
      },
      w: {
        get: (id: number) => units.get(id),
        get active() {
          return [...units.values()];
        },
      },
      nearestThing: () => null,
    },
    // one metre of ground is a hundred pixels, and the hero stands in the middle
    stage: {
      way: 0,
      hover: null,
      lock: -1,
      ground: (x: number, y: number) => ({ x: (x - 640 + app.stage.way) / 100, y: (y - 360) / 100 }),
      pick: (x: number, y: number) => {
        const p = app.stage.ground(x, y);
        const t = [...units.values()].find(q => !q.dead && Math.hypot(q.x - p.x, q.y - p.y) < 0.6);
        return t ? { k: 'unit', id: t.id } : null;
      },
    },
    ui: {
      modal: false,
      anyOpen: false,
      float: { at: () => null, showAll: false, steer: () => {} },
      hud: { toast: () => {} },
      bindHover: () => false,
      dropCarried: () => false,
      closeSoft: () => {},
      escape: () => {},
      toggle: (p: string) => pressed.push('page:' + p),
      stick: (x: number) => (app.stickAt = x),
      padCursor: () => {},
    },
  };
  const input = new Input(app, view);
  app.input = input;
  const go = (t: string, e: object) =>
    (on.get(t) ?? []).forEach(f =>
      f({
        type: t.replace('view:', ''),
        preventDefault: () => {},
        target: view,
        pointerType: 'mouse',
        pointerId: 1,
        button: -1,
        buttons: 0,
        timeStamp: 0,
        shiftKey: false,
        ...e,
      }),
    );
  const px = (x: number, y: number) => ({ clientX: 640 + x * 100, clientY: 360 + y * 100 });
  return {
    app,
    input,
    i,
    foe,
    pressed,
    go,
    frame: (n = 1) => {
      for (let k = 0; k < n; k++) input.frame(1 / 60);
      return i;
    },
    key: (code: string, down = true, o = {}) => go(down ? 'keydown' : 'keyup', { code, key: '', target: view, ...o }),
    move: (x: number, y: number, o = {}) => go('pointermove', { ...px(x, y), ...o }),
    down: (x: number, y: number, o: any = {}) => {
      const e = { ...px(x, y), button: 0, buttons: 1, ...o };
      go('pointerdown', e);
      go('view:pointerdown', e);
    },
    up: (o = {}) => go('pointerup', { button: 0, buttons: 0, ...o }),
    still: () => {
      input.frame(1 / 60);
      return i.hold === null && !i.stand && Math.hypot(i.mx, i.my) < 0.01;
    },
  };
}

describe('a held attack', () => {
  it('free: goes to whoever is under the pointer', () => {
    const p = page();
    p.foe(5, 1, 0);
    p.foe(6, 1, 1.5);
    p.down(1, 0);
    expect(p.frame()).toMatchObject({ unit: 5, hold: 'strike' });
    p.move(1, 1.5, { buttons: 1 });
    expect(p.frame()).toMatchObject({ unit: 6, hold: 'strike' });
    expect(p.i.keep).toBe(false);
  });
  it('committed: stays, on either button and on the keys', () => {
    for (const how of ['left', 'right', 'key'] as const) {
      const p = page({ aim: 'commit' });
      p.foe(5, 1, 0);
      p.foe(6, 1, 1.5);
      p.move(1, 0);
      if (how === 'key') p.key('Digit1');
      else p.down(1, 0, how === 'left' ? {} : { button: 2, buttons: 2 });
      const id = { left: 'strike', right: 'fireball', key: 'frostnova' }[how];
      expect(p.frame()).toMatchObject({ unit: 5, hold: id });
      p.move(1, 1.5, { buttons: how === 'left' ? 1 : how === 'right' ? 2 : 0 });
      expect(p.frame()).toMatchObject({ unit: 5, hold: id, keep: true, ax: 1, ay: 0 });
      expect(p.app.stage.lock).toBe(5);
      if (how === 'key') p.key('Digit1', false);
      else p.up({ button: how === 'left' ? 0 : 2 });
      p.frame(30);
      expect(p.i).toMatchObject({ unit: 6, hold: null });
      expect(p.app.stage.lock).toBe(-1);
    }
  });
  it('a quick click on one who moves still means that one', () => {
    const p = page({ aim: 'commit' });
    const t = p.foe(5, 1, 0);
    p.down(1, 0);
    p.up();
    t.x = 4;
    expect(p.frame()).toMatchObject({ unit: 5, hold: null });
    p.frame(30);
    expect(p.i.unit).toBe(null);
  });
});

describe('nothing stays pressed that is not', () => {
  const holds: [string, (p: ReturnType<typeof page>) => void][] = [
    [
      'the left button on an enemy',
      p => {
        p.foe(5, 1, 0);
        p.down(1, 0);
      },
    ],
    ['the right button', p => p.down(1, 0, { button: 2, buttons: 2 })],
    ['a walking key', p => p.key('KeyW')],
    ['a skill key', p => p.key('Digit1')],
    ['shift', p => p.key('ShiftLeft', true, { shiftKey: true })],
    [
      'a thumb on the left',
      p => {
        p.down(-3, 1, { pointerType: 'touch' });
        p.move(-3, 0, { pointerType: 'touch' });
      },
    ],
    [
      'a thumb on a skill',
      p => {
        p.go('pointerdown', { pointerType: 'touch' });
        p.input.slotDown(2, { pointerId: 7, clientX: 0, clientY: 0, preventDefault: () => {} } as never);
      },
    ],
    [
      'a button of the pad',
      p => {
        pads = [
          {
            connected: true,
            mapping: 'standard',
            axes: [0.9, 0],
            buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 2, value: 0 })),
          },
        ];
        p.frame();
      },
    ],
  ];
  const ends: [string, (p: ReturnType<typeof page>) => void][] = [
    [
      'the window loses the keyboard',
      p => {
        on.get('blur')!.forEach(f => f({}));
        pads = [];
      },
    ],
    [
      'a page opens',
      p => {
        p.input.release();
        if (pads.length) p.app.ui.anyOpen = true;
      },
    ],
    [
      'a question is asked',
      p => {
        p.app.ui.modal = true;
        p.frame();
        p.app.ui.modal = false;
        if (pads.length) {
          p.frame();
          pads[0]!.axes = [0, 0];
        }
      },
    ],
  ];
  for (const [what, hold] of holds)
    for (const [how, end] of ends) {
      it(`${what}, when ${how}`, () => {
        const p = page();
        hold(p);
        p.frame();
        expect(p.i.hold !== null || p.i.stand || Math.hypot(p.i.mx, p.i.my) > 0.1).toBe(true);
        end(p);
        expect(p.still()).toBe(true);
      });
    }
  it('two mouse buttons, let go of in either order', () => {
    const p = page();
    p.foe(5, 1, 0);
    p.down(1, 0);
    // a second button comes, and the first goes, as a move
    p.move(1, 0, { button: 2, buttons: 3 });
    expect(p.frame().hold).toBe('fireball');
    p.move(1, 0, { button: 0, buttons: 2 });
    expect(p.frame().hold).toBe('fireball');
    p.up({ button: 2 });
    expect(p.still()).toBe(true);
  });
  it('a button that came up outside the window', () => {
    const p = page();
    p.foe(5, 1, 0);
    p.down(1, 0);
    p.frame();
    p.move(1, 0, { buttons: 0 });
    expect(p.still()).toBe(true);
  });
  it('a finger the phone takes away is neither a stick nor a tap', () => {
    const p = page();
    p.foe(5, -3, 1);
    p.down(-3, 1, { pointerType: 'touch' });
    p.frame();
    expect(p.app.stickAt).toBeGreaterThan(0);
    p.go('pointercancel', { pointerType: 'touch', clientX: 340, clientY: 460, timeStamp: 100 });
    expect(p.still()).toBe(true);
    expect(p.app.stickAt).toBe(-1);
    expect([p.i.unit, p.i.goto, p.i.press.length]).toEqual([null, null, 0]);
  });
  it('a second thumb on another skill', () => {
    const p = page();
    p.go('pointerdown', { pointerType: 'touch' });
    const e = (pointerId: number) =>
      ({ pointerId, pointerType: 'touch', clientX: 0, clientY: 0, preventDefault: () => {} }) as never;
    p.input.slotDown(2, e(7));
    p.input.slotDown(3, e(8));
    p.go('pointerup', e(7));
    p.go('pointerup', e(8));
    expect(p.still()).toBe(true);
  });
  it('a key that comes up in a box after a page took the letters', () => {
    const p = page();
    p.key('KeyW');
    p.key('KeyW', false, { target: { tagName: 'INPUT' } });
    expect(p.still()).toBe(true);
  });
  it('a pad that is pulled out', () => {
    const p = page();
    holds[7][1](p);
    p.frame();
    pads = [null];
    p.frame();
    expect(p.still()).toBe(true);
    expect(p.input.pad).toBe(false);
  });
});

describe('the keys', () => {
  it('are where they always were', () => {
    const p = page();
    for (const [c, a] of [
      ['KeyQ', 'red'],
      ['KeyE', 'blue'],
      ['KeyR', 'dawn'],
      ['Space', 'dodge'],
      ['KeyF', 'interact'],
      ['KeyT', 'portal'],
      ['KeyX', 'swap'],
      ['KeyZ', 'run'],
      ['KeyI', 'page:inv'],
      ['KeyB', 'page:inv'],
      ['KeyC', 'page:char'],
      ['KeyK', 'page:skill'],
      ['KeyJ', 'page:journal'],
      ['KeyM', 'page:map'],
      ['Tab', 'page:overlay'],
      ['KeyO', 'page:options'],
      ['KeyU', 'page:box'],
      ['KeyH', 'page:mate'],
    ]) {
      p.key(c);
      p.key(c, false);
      expect(p.pressed.pop(), c).toBe(a);
    }
    for (const [c, x, y] of [
      ['KeyW', 0, -1],
      ['ArrowUp', 0, -1],
      ['KeyS', 0, 1],
      ['KeyA', -1, 0],
      ['KeyD', 1, 0],
      ['ArrowRight', 1, 0],
    ] as const) {
      p.key(c);
      p.frame();
      expect(
        [p.i.mx, p.i.my].map(v => Math.round(v * 100)),
        c,
      ).toEqual([x + y, y - x].map(v => Math.round(v * 70.71)));
      p.key(c, false);
    }
    for (const [c, id] of [
      ['Digit1', 'frostnova'],
      ['Numpad1', 'frostnova'],
      ['Digit2', 'blizzard'],
    ]) {
      p.key(c);
      expect(p.frame().hold, c).toBe(id);
      p.key(c, false);
      expect(p.still()).toBe(true);
    }
    p.key('AltLeft');
    expect(p.app.ui.float.showAll).toBe(true);
    p.key('AltLeft', false);
    expect(p.app.ui.float.showAll).toBe(false);
  });
  it('go where they are moved to, and the old one is silent', () => {
    const p = page({ keys: { dodge: 'KeyG', up: 'KeyY' } });
    p.key('KeyG');
    expect(p.pressed.pop()).toBe('dodge');
    p.key('Space');
    expect(p.pressed.length).toBe(0);
    p.key('KeyY');
    p.frame();
    expect(p.i.my).toBeLessThan(0);
    p.key('KeyY', false);
    expect(p.still()).toBe(true);
  });
});

describe('choosing first and casting after', () => {
  it('a key puts the skill in the right hand, and the right button uses it', () => {
    const p = page({ cast: 'select' });
    p.key('Digit2');
    p.key('Digit2', false);
    expect(p.frame().hold).toBe(null);
    expect(p.i.press.length).toBe(0);
    expect(p.input.skillAt(1)).toBe('blizzard');
    p.down(1, 0, { button: 2, buttons: 2 });
    expect(p.frame().hold).toBe('blizzard');
    expect(p.i.press).toEqual(['skill:blizzard']);
    p.up({ button: 2 });
    // the same key again gives the hand back what it had
    p.key('Digit2');
    expect(p.input.skillAt(1)).toBe('fireball');
  });
  it('an empty place is not picked up', () => {
    const p = page({ cast: 'select' });
    p.key('Digit3');
    expect(p.input.skillAt(1)).toBe('fireball');
  });
  it('direct: a key uses it at once, and the right hand keeps what it has', () => {
    const p = page();
    p.key('Digit2');
    expect(p.frame().hold).toBe('blizzard');
    expect(p.input.skillAt(1)).toBe('fireball');
  });
});

describe('a click that closes a page', () => {
  /** A page on one side, and the picture moved over by a metre to make way for it. */
  const beside = (set: Partial<Settings> = {}) => {
    const p = page(set);
    p.app.stage.way = -100;
    p.app.ui.closeSoft = () => (p.app.stage.way = 0);
    return p;
  };
  it('means whoever was under it before the picture moved back', () => {
    for (const aim of ['free', 'commit'] as const)
      for (const button of [0, 2]) {
        const p = beside({ aim });
        p.foe(5, 0.4, 0); // a metre further right on the screen, as long as the page is there
        p.down(1.4, 0, { button, buttons: button || 1 });
        expect(p.app.stage.way).toBe(0);
        expect(p.frame()).toMatchObject({ unit: 5, hold: button ? 'fireball' : 'strike' });
        p.up({ button });
        expect(p.still()).toBe(true);
      }
  });
  it('and the ground that was under it, for a walk as for a throw', () => {
    const p = beside();
    p.frame(400);
    p.input['walkT'] = 99;
    p.down(3, 1);
    expect(p.frame().goto).toEqual({ x: 2, y: 1 });
    p.up();
    const q = beside();
    q.down(3, 1, { button: 2, buttons: 2 });
    expect(q.frame()).toMatchObject({ hold: 'fireball', ax: 2, ay: 1 });
    // as soon as the pointer moves, it means what it points at
    q.move(3, 1.2, { buttons: 2 });
    expect(q.frame()).toMatchObject({ hold: 'fireball', ax: 3, ay: 1.2 });
  });
});

describe('names that a thumb asked for', () => {
  it('are not left up when a mouse takes over, which has no button to put them down', () => {
    const p = page();
    p.move(0, 0, { pointerType: 'mouse' });
    p.input['setTouch'](true);
    p.app.ui.float.kept = true;
    p.move(1, 1);
    expect(p.app.ui.float.kept).toBe(false);
  });
});

describe('turning to whoever is nearest', () => {
  const thumb = { pointerType: 'touch' };
  it('is asked for with a thumb, whatever a held button is set to', () => {
    for (const aim of ['free', 'commit'] as const) {
      const p = page({ aim });
      p.go('pointerdown', thumb);
      expect([p.frame().seek, p.i.assist], aim).toEqual([true, true]);
    }
  });
  it('is asked for with a mouse, unless a button strikes only who was clicked', () => {
    expect(page().frame().seek).toBe(true);
    expect(page({ aim: 'commit' }).frame().seek).toBe(false);
  });
  it('can be switched off', () => {
    const p = page({ seek: false });
    expect(p.frame().seek).toBe(false);
    p.go('pointerdown', thumb);
    expect(p.frame().seek).toBe(false);
  });
  it('a skill dragged off its button goes where it was dragged', () => {
    const p = page();
    p.go('pointerdown', thumb);
    p.input.slotDown(1, { pointerId: 7, clientX: 0, clientY: 0, ...thumb, preventDefault: () => {} } as never);
    p.go('pointermove', { ...thumb, pointerId: 7, clientX: 60, clientY: 0 });
    p.frame();
    expect([p.i.assist, p.i.stand]).toEqual([false, true]);
  });
  it('the name plate is that of whoever would be struck', () => {
    const p = page();
    const near = p.foe(5, 0, -3),
      front = p.foe(6, 0, 4);
    p.go('pointerdown', thumb);
    p.app.g.ctl.meant = () => near;
    p.frame();
    expect(p.app.stage.hover).toEqual({ k: 'unit', id: near.id });
    p.app.g.ctl.meant = () => null;
    p.frame();
    expect(p.app.stage.hover).toEqual({ k: 'unit', id: front.id });
  });
  it('with a mouse too, for as long as the key is down', () => {
    const p = page();
    const near = p.foe(5, 0, -3);
    p.app.g.ctl.meant = () => near;
    p.move(4, 0);
    p.frame();
    expect(p.app.stage.hover).toBeNull();
    p.key('Digit2');
    p.frame();
    expect(p.app.stage.hover).toEqual({ k: 'unit', id: near.id });
    expect(p.i.unit).toBeNull();
    p.key('Digit2', false);
    p.frame();
    expect(p.app.stage.hover).toBeNull();
  });
  it('staying with the same one, it is the nearest that is stayed with', () => {
    const p = page({ aim: 'commit' });
    const near = p.foe(5, 0, -1.5);
    p.foe(6, 0, 1.6);
    p.go('pointerdown', thumb);
    p.app.g.ctl.meant = () => near;
    p.input.slotDown(1, { pointerId: 7, clientX: 0, clientY: 0, ...thumb, preventDefault: () => {} } as never);
    expect(p.frame().unit).toBe(near.id);
    p.app.g.ctl.meant = () => null;
    expect(p.frame().unit).toBe(near.id);
  });
});
