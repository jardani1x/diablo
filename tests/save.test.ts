import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Rng } from '../src/core/rng';
import { NAME } from '../src/name';
import { DEFAULTS, mend, Saves } from '../src/save';
import { newChar } from '../src/sim/character';
import { outfit } from '../src/sim/game';
import { makeItem } from '../src/sim/loot';
import { answer, order, owed } from '../src/ui/gather';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  Saves.enter('');
  (globalThis as unknown as { localStorage: object }).localStorage = {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => box.set(k, v),
    removeItem: (k: string) => box.delete(k),
  };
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
    const old = {
      music: 0.2,
      sound: 0,
      quality: 'low',
      numbers: false,
      labels: 'key',
      gather: 'good',
      stamina: false,
      hold: false,
      shake: 0,
      blood: false,
      retro: true,
      plain: true,
      calm: true,
      zoom: 1.1,
      seen: ['walk'],
    };
    const s = mend(old);
    expect(s).toMatchObject(old);
    expect([s.aim, s.cast, s.keys]).toEqual(['free', 'direct', {}]);
    expect(mend({ ...s, aim: 'commit', cast: 'select', keys: { dodge: 'KeyG', bad: 7, 'x y': 'KeyA' } })).toMatchObject(
      { aim: 'commit', cast: 'select', keys: { dodge: 'KeyG' } },
    );
    expect(mend({ aim: 'x', cast: 4, keys: ['KeyA'] })).toMatchObject({ aim: 'free', cast: 'direct', keys: {} });
    // advice came later than most settings: somebody who never chose gets it, and a no is kept
    expect([mend({}).hints, mend({ hints: 'x' }).hints, mend({ hints: false }).hints]).toEqual([true, true, false]);
    // settings from before there was such a thing: it is on
    expect([mend({ aim: 'free' }).seek, mend({ seek: 1 }).seek, mend({ seek: false }).seek]).toEqual([
      true,
      true,
      false,
    ]);
    // nor did they say anything about the battery: what is held in the hand saves it, and a choice is kept
    expect([
      mend(old).battery,
      mend({ battery: 'smooth' }).battery,
      mend({ battery: 'save' }).battery,
      mend({ battery: true }).battery,
    ]).toEqual(['auto', 'smooth', 'save', 'auto']);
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
    const c = newChar('Old', 'paladin'),
      s = Saves.pack(c);
    expect(s.startsWith(NAME.toUpperCase())).toBe(true);
    expect(Saves.unpack(s)).toEqual(c);
    expect(Saves.unpack(s.replace('VELNIAS', 'SUNGRAVE'))).toEqual(c);
  });
});
describe('somebody new', () => {
  it('is asked once what to pick up, and until then gear stays on the ground', () => {
    const s = Saves.settings();
    expect(owed(s)).toBe(true);
    expect(s.gather).toBe('off');
    // it is written down at once, before anything has dropped, and is still owed the next day
    Saves.putSettings(s);
    const next = Saves.settings();
    expect(owed(next)).toBe(true);
    answer(next, 'good');
    Saves.putSettings(next);
    const after = Saves.settings();
    expect([owed(after), after.gather]).toEqual([false, 'good']);
    expect(after.seen).toContain('gather');
  });
  it('is not anybody who has been here before: their choice stands, and they are not asked', () => {
    for (const raw of [
      { quality: 'low' },
      { gather: 'all', seen: ['walk'] },
      { gather: 'good' },
      { gather: 'off', seen: [] },
    ]) {
      box.clear();
      Saves.putSettings(mend(raw));
      const s = Saves.settings();
      expect(owed(s)).toBe(false);
      expect(s.gather).toBe((raw as { gather?: string }).gather ?? 'all');
    }
    // nor somebody whose settings are gone but whose heroes are not
    box.clear();
    Saves.put({ ...newChar('A', 'druid'), id: 'old' });
    expect(owed(Saves.settings())).toBe(false);
    box.set('sungrave:settings', '{"gather":');
    expect(Saves.settings().gather).toBe('all');
  });
  it('sees the likelier answer first, whatever is in their hand, and holding something else changes nothing', () => {
    expect(order(false)[0]).toBe('off');
    expect(order(true)[0]).toBe('all');
    expect(order(true).slice().sort()).toEqual(order(false).slice().sort());
    const s = Saves.settings(),
      was = JSON.stringify(s);
    order(true);
    order(false);
    expect(JSON.stringify(s)).toBe(was);
  });
});

describe('the hero and the coffin are kept together', () => {
  const thing = (id: number) => makeItem(new Rng(id), 3, { fam: 'ring', q: 1 });
  const ls = () =>
    (globalThis as unknown as { localStorage: { setItem: (k: string, v: string) => void } }).localStorage;
  /** What somebody finds who opens the game again. A new page has forgotten whatever could not be stored. */
  const found = async () => {
    vi.resetModules();
    const { Saves: S } = await import('../src/save');
    const c = S.list()[0],
      s = S.store();
    return { bag: c.inv.map(p => p.it.name + p.it.id), coffin: s.stash.map(p => p.it.name + p.it.id) };
  };
  const scene = () => {
    const c = newChar('A', 'druid'),
      it = thing(5),
      s = { stash: [] as { it: typeof it; x: number; y: number }[], gold: 0 };
    c.inv = [{ it, x: 0, y: 0 }];
    Saves.both(c, s);
    const name = it.name + it.id;
    // out of the bag and into the coffin
    c.inv = [];
    s.stash = [{ it, x: 0, y: 0 }];
    return { c, s, name };
  };
  it('wherever the writing stops, a thing is in one of them and not in both', async () => {
    for (let stop = 0; stop < 9; stop++) {
      box.clear();
      Saves.enter('');
      const { c, s, name } = scene(),
        good = ls().setItem,
        bad = ls() as unknown as { removeItem: (k: string) => void },
        gone = bad.removeItem;
      let n = 0;
      // the page is closed: nothing after this arrives, and nobody is told
      ls().setItem = (k, v) => void (n++ < stop && good(k, v));
      bad.removeItem = k => void (n++ < stop && gone(k));
      Saves.both(c, s);
      ls().setItem = good;
      bad.removeItem = gone;
      const f = await found();
      expect([...f.bag, ...f.coffin], `stopped after ${stop}`).toEqual([name]);
    }
  });
  it('nor when the browser has no room for some of it', async () => {
    for (let spare = -200; spare < 5000; spare += 50) {
      box.clear();
      Saves.enter('');
      const { c, s, name } = scene(),
        good = ls().setItem;
      const size = () => [...box].reduce((n, [k, v]) => n + k.length + v.length, 0),
        most = size() + Math.max(0, spare);
      ls().setItem = (k, v) => {
        if (size() - (box.get(k)?.length ?? -k.length) + v.length > most) throw new Error('QuotaExceededError');
        good(k, v);
      };
      Saves.both(c, s);
      // on this page the newest is what counts
      expect(Saves.list()[0].inv).toEqual([]);
      expect(Saves.store().stash).toHaveLength(1);
      ls().setItem = good;
      const f = await found();
      expect([...f.bag, ...f.coffin], `room for ${spare} more`).toEqual([name]);
    }
  });
  it('an unfinished one is finished, and what is saved later is what counts', async () => {
    const { c, s, name } = scene(),
      good = ls().setItem;
    let n = 0;
    ls().setItem = (k, v) => {
      if (n++ > 0 && !k.endsWith('pair')) throw new Error('QuotaExceededError');
      good(k, v);
    };
    Saves.both(c, s);
    c.gold = 77;
    Saves.both(c, s);
    ls().setItem = good;
    Saves.put({ ...c, gold: 78 });
    expect(box.has('sungrave:pair')).toBe(false);
    const f = await found();
    expect([f.bag, f.coffin]).toEqual([[], [name]]);
    expect(JSON.parse(box.get('sungrave:char:' + c.id)!).gold).toBe(78);
  });
});

describe('when there is not room for everything', () => {
  const thing = (id: number) => makeItem(new Rng(id), 3, { fam: 'ring', q: 1 });
  const ls = () =>
    (globalThis as unknown as { localStorage: { setItem: (k: string, v: string) => void } }).localStorage;
  /** A page just opened: it remembers nothing but what was stored. */
  const fresh = async () => {
    vi.resetModules();
    return import('../src/save');
  };
  const full = () => {
    throw new Error('QuotaExceededError');
  };
  const scene = (S: typeof Saves) => {
    const c = newChar('A', 'druid'),
      it = thing(5),
      s = { stash: [] as { it: typeof it; x: number; y: number }[], gold: 0 };
    c.inv = [{ it, x: 0, y: 0 }];
    S.both(c, s);
    return { c, s, it };
  };

  it('a thing put in the coffin and taken out again while nothing can be written is in one of them', async () => {
    const { Saves: S } = await fresh(),
      { c, s, it } = scene(S);
    ls().setItem = full;
    c.inv = [];
    s.stash = [{ it, x: 0, y: 0 }];
    S.both(c, s);
    c.inv = [{ it, x: 0, y: 0 }];
    s.stash = [];
    S.both(c, s);
    expect([S.list()[0].inv.length, S.store().stash.length]).toEqual([1, 0]);
  });

  it('an older unfinished saving does not come back over a newer one', async () => {
    const { Saves: S } = await fresh(),
      { c, s, it } = scene(S),
      good = ls().setItem;
    let n = 0;
    // only the first thing goes in: the two written down together
    ls().setItem = (k, v) => (n++ ? full() : good(k, v));
    c.inv = [];
    s.stash = [{ it, x: 0, y: 0 }];
    S.both(c, s);
    // then it is sold, and there is room for each by itself but not for the two together
    ls().setItem = (k, v) => (k.endsWith('pair') ? full() : good(k, v));
    s.stash = [];
    S.both(c, s);
    ls().setItem = good;
    const after = (await fresh()).Saves;
    expect([after.list()[0].inv.length, after.store().stash.length]).toEqual([0, 0]);
  });

  it('somebody else\u2019s unfinished saving does not leave a thing in two places', async () => {
    for (const refused of [['pair', 'store'], ['pair']]) {
      box.clear();
      const { Saves: S } = await fresh(),
        good = ls().setItem;
      const one = scene(S),
        other = newChar('B', 'druid'),
        s = one.s,
        theirs = thing(6);
      one.c.inv = [];
      s.stash = [{ it: one.it, x: 0, y: 0 }];
      S.both(one.c, s);
      other.inv = [{ it: theirs, x: 0, y: 0 }];
      S.both(other, s);
      // the second puts theirs away, and only what says both at once gets written
      let n = 0;
      ls().setItem = (k, v) => (n++ ? full() : good(k, v));
      other.inv = [];
      s.stash = [...s.stash, { it: theirs, x: 1, y: 0 }];
      S.both(other, s);
      // the first takes their own back, with some of it still not fitting
      ls().setItem = (k, v) => (refused.some(x => k.endsWith(x)) ? full() : good(k, v));
      one.c.inv = [{ it: one.it, x: 0, y: 0 }];
      s.stash = s.stash.filter(p => p.it !== one.it);
      S.both(one.c, s);
      ls().setItem = good;
      const after = (await fresh()).Saves;
      const all = [...after.list().flatMap(c => c.inv), ...after.store().stash].map(p => p.it.id);
      expect(new Set(all).size, `no room for ${refused}`).toBe(all.length);
      expect(all.length).toBe(2);
    }
  });

  it('the warning stays for as long as anything has not been kept', async () => {
    const m = await fresh(),
      good = ls().setItem;
    ls().setItem = (k, v) => (k.endsWith('store') ? full() : good(k, v));
    m.Saves.putStore({ stash: [], gold: 1 });
    expect(m.durable).toBe(false);
    m.Saves.putSettings(m.Saves.settings());
    expect(m.durable).toBe(false);
    ls().setItem = good;
    m.Saves.putStore({ stash: [], gold: 2 });
    expect(m.durable).toBe(true);
  });

  it('nothing is ever doubled, or goes back to how it was, however the moving about goes', async () => {
    const usual = ls().setItem;
    for (let seed = 1; seed <= 60; seed++) {
      const r = new Rng(seed);
      box.clear();
      ls().setItem = usual;
      let m = await fresh(),
        id = 1,
        most = Infinity;
      const size = () => [...box].reduce((n, [k, v]) => n + k.length + v.length, 0);
      ls().setItem = (k, v) => {
        if (size() - (box.has(k) ? k.length + box.get(k)!.length : 0) + k.length + v.length > most) full();
        usual(k, v);
      };
      const mk = () => Object.assign(thing(seed * 100 + id), { id: id++ });
      const cs = [0, 1].map(h => {
        const c = newChar('H' + h, 'druid');
        c.id = 'h' + h;
        c.inv = Array.from({ length: r.int(1, 5) }, () => ({ it: mk(), x: 0, y: 0 }));
        return c;
      });
      let c = cs[0],
        s = { stash: [] as typeof c.inv, gold: 0 };
      for (const q of cs) m.Saves.both(q, s);
      s.stash = [0, 1, 2].map(() => ({ it: mk(), x: 0, y: 0 }));
      m.Saves.both(c, s);
      most = size() + r.int(0, 2500);
      const held = (bag: typeof c.inv, coffin: typeof c.inv) =>
        JSON.stringify([bag.map(p => p.it.id), coffin.map(p => p.it.id)]);
      const read = () => held(m.Saves.list().find(q => q.id === c.id)!.inv, m.Saves.store().stash);
      const once = () => {
        const all = [...m.Saves.list().flatMap(q => q.inv), ...m.Saves.store().stash].map(p => p.it.id);
        expect(new Set(all).size, `seed ${seed}: something is there twice`).toBe(all.length);
      };
      for (let k = 0; k < 14; k++) {
        const o = r.int(0, 9);
        if (o < 2) {
          c.inv.push({ it: mk(), x: 0, y: 0 });
          continue;
        }
        if (o < 5 && c.inv.length) s.stash.push(c.inv.pop()!);
        else if (o < 8 && s.stash.length) c.inv.push(s.stash.pop()!);
        else if (o === 8 && c.inv.length) {
          c.inv.pop();
          c.gold += 10;
        }
        m.Saves.both(c, s);
        const live = held(c.inv, s.stash);
        expect(read(), `seed ${seed}, step ${k}`).toBe(live);
        once();
        if (o === 9) {
          // on to somebody else, or the same one again
          const h = r.int(0, 1);
          c = m.Saves.list().find(q => q.id === 'h' + h)!;
          s = m.Saves.store() as typeof s;
        }
      }
      // and the page is closed
      m.Saves.both(c, s);
      const kept = m.durable,
        live = held(c.inv, s.stash);
      m = await fresh();
      once();
      if (kept) expect(read(), `seed ${seed}: it said all was kept`).toBe(live);
    }
    ls().setItem = usual;
  }, 60000);
});
