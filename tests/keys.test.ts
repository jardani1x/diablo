import { describe, expect, it } from 'vitest';
import {
  actOf,
  clash,
  codeOf,
  keyName,
  KEYS,
  moveKey,
  printKeys,
  slotKeys,
  tidyKeys,
  whyNot,
  withKeys,
} from '../src/ui/keys';

const set = (keys: Record<string, string> = {}) => ({ keys });

describe('the table of keys', () => {
  it('has every old key where it was, and no key twice', () => {
    const was: Record<string, string> = {
      KeyW: 'up',
      ArrowUp: 'up',
      KeyS: 'down',
      KeyA: 'left',
      KeyD: 'right',
      Digit1: 'skill2',
      Numpad4: 'skill5',
      Space: 'dodge',
      KeyQ: 'red',
      KeyE: 'blue',
      KeyR: 'dawn',
      KeyX: 'swap',
      KeyF: 'interact',
      KeyT: 'portal',
      AltLeft: 'labels',
      AltRight: 'labels',
      KeyI: 'inv',
      KeyB: 'inv',
      KeyC: 'char',
      KeyK: 'skill',
      KeyJ: 'journal',
      KeyM: 'map',
      Tab: 'overlay',
      KeyU: 'box',
      KeyH: 'mate',
      KeyO: 'options',
      KeyZ: 'run',
    };
    for (const [code, id] of Object.entries(was)) expect([code, actOf(set(), code)]).toEqual([code, id]);
    const all = KEYS.flatMap(k => [k.code, ...(k.also ?? [])]);
    expect(new Set(all).size).toBe(all.length);
    for (const c of all) expect(whyNot(c)).toBeNull();
  });
  it('one key does one thing, wherever they have been moved', () => {
    let s = set();
    // a long and pointless evening of moving keys about
    let r = 7;
    const rnd = (n: number) => (r = (r * 16807) % 2147483647) % n;
    const pool = [...KEYS.flatMap(k => [k.code, ...(k.also ?? [])]), 'KeyG', 'KeyN', 'KeyY', 'KeyP', 'F1', 'Backquote'];
    for (let i = 0; i < 600; i++) {
      s = set(moveKey(s, KEYS[rnd(KEYS.length)].id, pool[rnd(pool.length)]));
      const codes = KEYS.map(k => codeOf(s, k.id));
      expect(new Set(codes).size).toBe(codes.length);
      for (const k of KEYS) expect(actOf(s, codeOf(s, k.id))).toBe(k.id);
      expect(tidyKeys(s.keys)).toEqual(s.keys);
    }
  });
});

describe('moving a key', () => {
  it('to one that is free leaves the old one with nothing to do', () => {
    const s = set(moveKey(set(), 'dodge', 'KeyG'));
    expect(s.keys).toEqual({ dodge: 'KeyG' });
    expect(actOf(s, 'KeyG')).toBe('dodge');
    expect(actOf(s, 'Space')).toBeNull();
  });
  it('to one that is taken says whose it is, and the two change places', () => {
    expect(clash(set(), 'dodge', 'KeyE')).toMatchObject({ id: 'blue', name: 'Drink a blue phial', spare: false });
    const s = set(moveKey(set(), 'dodge', 'KeyE'));
    expect(actOf(s, 'KeyE')).toBe('dodge');
    expect(actOf(s, 'Space')).toBe('blue');
    // and back again leaves nothing behind
    expect(moveKey(s, 'dodge', 'Space')).toEqual({});
  });
  it('to the second key of something takes only that', () => {
    expect(clash(set(), 'dodge', 'KeyB')).toMatchObject({ id: 'inv', spare: true });
    const s = set(moveKey(set(), 'dodge', 'KeyB'));
    expect(actOf(s, 'KeyB')).toBe('dodge');
    expect(actOf(s, 'KeyI')).toBe('inv');
  });
  it('never to one that is spoken for', () => {
    for (const c of [
      'Escape',
      'ShiftLeft',
      'ControlRight',
      'MetaLeft',
      'Enter',
      'F5',
      'F11',
      'F12',
      'Unidentified',
      '',
    ]) {
      expect(whyNot(c), c).toBeTruthy();
      expect(moveKey(set({ red: 'KeyG' }), 'dodge', c)).toEqual({ red: 'KeyG' });
    }
    expect(moveKey(set(), 'nonsense', 'KeyG')).toEqual({});
  });
});

describe('what was stored', () => {
  it('is mended where it makes no sense', () => {
    expect(tidyKeys({ dodge: 'KeyE' })).toEqual({});
    expect(tidyKeys({ dodge: 'KeyG', red: 'KeyG' })).toEqual(expect.objectContaining({}));
    expect(Object.values(tidyKeys({ dodge: 'KeyG', red: 'KeyG' }))).toEqual(['KeyG']);
    expect(tidyKeys({ dodge: 'Escape', gone: 'KeyG', red: 5 as unknown as string, blue: 'Space' })).toEqual({});
    expect(tidyKeys({ dodge: 'KeyE', blue: 'Space' })).toEqual({ dodge: 'KeyE', blue: 'Space' });
  });
});

describe('what is written about them', () => {
  it('follows them', () => {
    const s = set({ red: 'KeyG', skill3: 'Backquote' });
    expect(keyName(s, 'red')).toBe('G');
    expect(withKeys(s, '[red] drinks a red phial. [dodge] steps aside.')).toBe(
      'G drinks a red phial. Space steps aside.',
    );
    expect(slotKeys(s)).toBe('1, `, 3 or 4');
    const e = { dataset: { key: 'red' }, textContent: 'Q' };
    printKeys({ querySelectorAll: () => [e] } as unknown as ParentNode, s);
    expect(e.textContent).toBe('G');
  });
});
