import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULTS, mend, Saves } from '../src/save';
import { newChar } from '../src/sim/character';
import { outfit } from '../src/sim/game';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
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
