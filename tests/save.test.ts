import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { NAME } from '../src/name';
import { DEFAULTS, mend, Saves } from '../src/save';
import { newChar } from '../src/sim/character';
import { outfit } from '../src/sim/game';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  Saves.enter('');
  (globalThis as unknown as { localStorage: object }).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) };
});
describe('saves', () => {
  it('survives nonsense in the settings', () => {
    for (const bad of [null, 5, 'x', [], { quality: 'med', music: 'loud', seen: 7, zoom: NaN, shake: 99 }]) {
      const s = mend(bad);
      expect(['auto', 'low', 'medium', 'high']).toContain(s.quality);
      expect(s.music).toBe(DEFAULTS.music);
      expect(s.zoom).toBe(1);
      expect(s.shake).toBeLessThanOrEqual(1);
      expect(s.seen).toEqual([]);
    }
  });
  it('keeps every choice an older version wrote, and gives the newer ones a sensible start', () => {
    const old = { music: 0.2, sound: 0, quality: 'low', numbers: false, labels: 'key', gather: 'good', stamina: false, hold: false, shake: 0, blood: false, retro: true, plain: true, calm: true, zoom: 1.1, seen: ['walk'] };
    const s = mend(old);
    expect(s).toMatchObject(old);
    expect([s.aim, s.cast, s.keys]).toEqual(['free', 'direct', {}]);
    expect(mend({ ...s, aim: 'commit', cast: 'select', keys: { dodge: 'KeyG', bad: 7, 'x y': 'KeyA' } })).toMatchObject({ aim: 'commit', cast: 'select', keys: { dodge: 'KeyG' } });
    expect(mend({ aim: 'x', cast: 4, keys: ['KeyA'] })).toMatchObject({ aim: 'free', cast: 'direct', keys: {} });
    // advice came later than most settings: somebody who never chose gets it, and a no is kept
    expect([mend({}).hints, mend({ hints: 'x' }).hints, mend({ hints: false }).hints]).toEqual([true, true, false]);
    expect(mend(null).keys).not.toBe(DEFAULTS.keys);
  });
  it('hands back the newest save when the disk is full', () => {
    const c = { ...newChar('A', 'druid'), id: 'full' };
    Saves.put({ ...c, gold: 1 });
    const ls = (globalThis as unknown as { localStorage: { setItem: (k: string, v: string) => void } }).localStorage;
    const good = ls.setItem;
    ls.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    Saves.put({ ...c, gold: 2 });
    expect(Saves.list()[0].gold).toBe(2);
    ls.setItem = good;
    Saves.put({ ...c, gold: 3 });
    expect(Saves.list()[0].gold).toBe(3);
    expect(JSON.parse(box.get('sungrave:char:full')!).gold).toBe(3);
  });
  it('survives a broken list, a broken character and an unknown class', () => {
    box.set('sungrave:chars', '{"a":1}');
    expect(Saves.list()).toEqual([]);
    box.set('sungrave:chars', '["a","b","c"]');
    box.set('sungrave:char:a', '{"v":1,');
    box.set('sungrave:char:b', JSON.stringify({ ...newChar('B', 'druid'), id: 'b', cls: 'wizard' }));
    expect(Saves.list()).toEqual([]);
  });
  it('gives back the character it was given, by store and by text', () => {
    const c = outfit(newChar('Bénédicte ☼', 'paladin'));
    Saves.put(c);
    expect(Saves.list()).toEqual([JSON.parse(JSON.stringify(c))]);
    expect(Saves.unpack('here: ' + Saves.pack(c))).toEqual(JSON.parse(JSON.stringify(c)));
    expect(Saves.unpack('SUNGRAVE1:abcd')).toBeNull();
    Saves.drop(c.id);
    expect(Saves.list()).toEqual([]);
  });
});
describe('spaces', () => {
  it('keeps each account and the device itself apart', () => {
    Saves.put({ ...newChar('Mine', 'druid'), id: 'x' });
    Saves.enter('u1');
    expect(Saves.list()).toEqual([]);
    Saves.put({ ...newChar('Theirs', 'druid'), id: 'x' });
    Saves.putStore({ stash: [], gold: 9 });
    Saves.enter('u2');
    expect(Saves.store().gold).toBe(0);
    Saves.enter('');
    expect(Saves.list().map(c => c.name)).toEqual(['Mine']);
    expect(box.has('sungrave:char:x')).toBe(true); // where it has always been
    Saves.clear('u1');
    expect([...box.keys()].some(k => k.includes('u1'))).toBe(false);
    expect(Saves.list().length).toBe(1);
  });
  it('remembers whom to tell the account about, and only in an account', () => {
    Saves.put({ ...newChar('A', 'druid'), id: 'a' });
    Saves.drop('a');
    expect(box.has('sungrave:gone')).toBe(false);
    Saves.enter('u1');
    Saves.put({ ...newChar('A', 'druid'), id: 'a' });
    Saves.drop('a');
    expect(Saves.local().dropped()).toEqual(['a']);
    Saves.local().undrop('a');
    expect(Saves.local().dropped()).toEqual([]);
  });
  it('keeps to its own space when another is entered in the middle of a round', () => {
    Saves.enter('u1');
    const l = Saves.local();
    Saves.enter('u2');
    l.put({ ...newChar('A', 'druid'), id: 'a' });
    expect(Saves.list()).toEqual([]);
    expect(l.list().length).toBe(1);
  });
  it('gives no two things the same number when the coffin comes from another device', () => {
    const c = newChar('A', 'amazon');
    outfit(c);
    const it = Object.values(c.gear)[0]!;
    const store = { stash: [{ it: { ...it }, x: 0, y: 0 }], gold: 0 };
    Saves.adopt([c], store);
    expect(store.stash[0].it.id).not.toBe(it.id);
  });
});
describe('the name', () => {
  it('is the same everywhere, and characters written down under the old one still come in', () => {
    expect(readFileSync('index.html', 'utf8')).toContain(`<title>${NAME}</title>`);
    expect(JSON.parse(readFileSync('package.json', 'utf8')).name).toBe(NAME.toLowerCase());
    expect(JSON.parse(readFileSync('public/app.webmanifest', 'utf8')).name).toBe(NAME);
    const c = newChar('Old', 'paladin'), s = Saves.pack(c);
    expect(s.startsWith(NAME.toUpperCase())).toBe(true);
    expect(Saves.unpack(s)).toEqual(c);
    expect(Saves.unpack(s.replace('VELNIAS', 'SUNGRAVE'))).toEqual(c);
  });
});
