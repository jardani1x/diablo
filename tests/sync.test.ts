import { describe, expect, it } from 'vitest';
import { canon, Local, mark, mergeStore, Notes, Remote, sync } from '../src/cloud/sync';
import { Char, newChar, place, STASH_H, STASH_W } from '../src/sim/character';
import type { Store } from '../src/sim/game';
import type { Item } from '../src/sim/loot';
import { okChar } from '../src/save';
import { Rng } from '../src/core/rng';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** Keys come back from the database in another order. */
const shuffled = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(shuffled)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .reverse()
            .map(([k, x]) => [k, shuffled(x)]),
        )
      : v;

/** Behaves as the tables do: revisions go up by one, and only the revision that was seen can be written over. */
class Server implements Remote {
  rows = new Map<string, { rev: number; data: unknown }>();
  box: { rev: number; data: unknown } | null = null;
  /** Cut the line after this many more requests. The last of them may still arrive, and only the answer be lost. */
  cut = Infinity;
  mute = false;
  /** Something that happens between two requests. */
  meanwhile: (() => void) | null = null;
  private async ask() {
    if (this.cut-- <= 0) throw new Error('Failed to fetch');
    this.meanwhile?.();
  }
  private answer<T>(v: T): T {
    if (this.mute && this.cut <= 0) throw new Error('Failed to fetch');
    return v;
  }
  async heads() {
    await this.ask();
    return [...this.rows].map(([id, r]) => ({ id, rev: r.rev, gone: r.data === null }));
  }
  async read(ids: string[]) {
    await this.ask();
    return ids
      .filter(i => this.rows.has(i))
      .map(id => ({ id, rev: this.rows.get(id)!.rev, data: shuffled(this.rows.get(id)!.data) }));
  }
  async write(id: string, data: Char | null, base: number) {
    await this.ask();
    const r = this.rows.get(id);
    if ((r?.rev ?? 0) !== base) return null;
    this.rows.set(id, { rev: base + 1, data: copy(data) });
    return this.answer(base + 1);
  }
  async vault() {
    await this.ask();
    return this.box && { rev: this.box.rev, data: shuffled(this.box.data) };
  }
  async writeVault(data: Store, base: number) {
    await this.ask();
    if ((this.box?.rev ?? 0) !== base) return null;
    this.box = { rev: base + 1, data: copy(data) };
    return this.answer(base + 1);
  }
}
class Device implements Local {
  chars = new Map<string, Char>();
  gone: string[] = [];
  box: Store = { stash: [], gold: 0 };
  n: Notes = { heroes: {} };
  live: string | null = null;
  constructor(
    public name: string,
    public srv: Server,
  ) {}
  list = () => [...this.chars.values()].map(copy);
  put = (c: Char) => void this.chars.set(c.id, copy(c));
  drop = (id: string) => {
    this.chars.delete(id);
    this.gone = [...new Set([...this.gone, id])];
  };
  dropped = () => [...this.gone];
  undrop = (id: string) => void (this.gone = this.gone.filter(i => i !== id));
  store = () => copy(this.box);
  putStore = (s: Store) => void (this.box = copy(s));
  notes = () => copy(this.n);
  putNotes = (n: Notes) => void (this.n = copy(n));
  okChar = okChar;
  private k = 0;
  sync = () =>
    sync(
      this,
      this.srv,
      () => this.live,
      () => `twin-${this.name}-${this.k++}`,
    );
  play = (id: string, f: (c: Char) => void) => {
    const c = copy(this.chars.get(id)!);
    f(c);
    this.put(c);
  };
}
const thing = (n: number, id = n): Item =>
  ({
    id,
    fam: 'ring',
    tier: 0,
    il: 1,
    q: 1,
    name: 'Ring ' + n,
    base: 'Ring',
    mods: [],
    imp: [],
    req: 1,
    so: 0,
    gems: [],
  }) as unknown as Item;
const names = (s: Store) => [...s.stash.map(p => p.it.name), ...(s.late ?? []).map(i => i.name)].sort();
const two = () => {
  const srv = new Server();
  return { srv, a: new Device('a', srv), b: new Device('b', srv) };
};

describe('saves in an account', () => {
  it('knows the same hero with its keys in another order', () => {
    const c = newChar('Maren', 'amazon');
    expect(mark(shuffled(c))).toBe(mark(c));
    expect(mark({ ...c, gold: c.gold + 1 })).not.toBe(mark(c));
    expect(canon({ a: undefined, b: [undefined, 1] })).toBe('{"b":[null,1]}'); // as JSON has it
  });

  it('carries a hero from one device to the other and back', async () => {
    const { a, b } = two();
    const c = newChar('Maren', 'amazon');
    a.put(c);
    await a.sync();
    expect((await b.sync()).down).toBe(1);
    expect(canon(b.list())).toBe(canon([c]));
    b.play(c.id, q => (q.lvl = 7));
    await b.sync();
    await a.sync();
    expect(a.chars.get(c.id)!.lvl).toBe(7);
    // nothing has happened since, so nothing is sent
    const r = await a.sync();
    expect([r.up, r.down, r.twins.length]).toEqual([0, 0, 0]);
  });

  it('keeps both when a hero was played on two devices at once', async () => {
    const { a, b } = two();
    const c = newChar('Sten', 'barbarian');
    a.put(c);
    await a.sync();
    await b.sync();
    a.play(c.id, q => (q.lvl = 9));
    b.play(c.id, q => (q.gold = 5000));
    await a.sync();
    expect((await b.sync()).twins).toEqual(['Sten']);
    await a.sync();
    for (const d of [a, b]) {
      expect(
        d
          .list()
          .map(q => q.lvl)
          .sort(),
      ).toEqual([1, 9]);
      expect(
        d
          .list()
          .map(q => q.gold)
          .sort((x, y) => x - y),
      ).toEqual([30, 5000]);
    }
    await b.sync();
    await a.sync();
    expect(a.chars.size).toBe(2); // and no more than both
  });

  it('forgets everywhere what was forgotten here, but not what has been played since', async () => {
    const { a, b } = two();
    const x = newChar('One', 'druid'),
      y = { ...newChar('Two', 'druid'), id: 'y' };
    a.put(x);
    a.put(y);
    await a.sync();
    await b.sync();
    a.drop(x.id);
    a.drop(y.id);
    b.play('y', q => (q.lvl = 3));
    await a.sync();
    await b.sync();
    expect(b.list().map(c => c.name)).toEqual(['Two']);
    await a.sync();
    expect(a.list().map(c => [c.name, c.lvl])).toEqual([['Two', 3]]);
    // the other way about: played first, dropped by a device that did not know
    b.play('y', q => (q.lvl = 4));
    await b.sync();
    a.drop('y');
    await a.sync();
    expect(a.chars.get('y')!.lvl).toBe(4);
  });

  it('never changes the hero who is being played', async () => {
    const { a, b } = two();
    const c = newChar('Rook', 'assassin');
    a.put(c);
    await a.sync();
    await b.sync();
    b.play(c.id, q => (q.lvl = 12));
    await b.sync();
    a.live = c.id;
    const r = await a.sync();
    expect(r.behind).toBe(true);
    expect(a.chars.get(c.id)!.lvl).toBe(1);
    a.live = null; // the game has put them down
    await a.sync();
    expect(a.chars.get(c.id)!.lvl).toBe(12);
  });

  it('notices what the player does while it waits for the server', async () => {
    const { srv, a, b } = two();
    const c = newChar('Odo', 'paladin');
    a.put(c);
    await a.sync();
    await b.sync();
    b.play(c.id, q => (q.lvl = 5));
    await b.sync();
    let n = 0;
    srv.meanwhile = () => {
      if (++n === 2) a.play(c.id, q => (q.gold = 777)); // a game begun and saved between two requests
    };
    await a.sync();
    srv.meanwhile = null;
    const all = a.list();
    expect(all.some(q => q.gold === 777)).toBe(true);
    expect(all.some(q => q.lvl === 5)).toBe(true);
  });

  it('knows its own hero again when the answer was lost', async () => {
    const { srv, a, b } = two();
    const c = newChar('Nell', 'assassin');
    a.put(c);
    a.box.stash.push({ it: thing(1), x: 0, y: 0 });
    await a.sync();
    a.play(c.id, q => (q.lvl = 2));
    srv.cut = 2; // it arrives; nobody hears back
    srv.mute = true;
    await expect(a.sync()).rejects.toThrow();
    srv.cut = Infinity;
    a.play(c.id, q => (q.lvl = 3));
    expect((await a.sync()).twins).toEqual([]);
    await b.sync();
    expect(b.list().map(q => q.lvl)).toEqual([3]);
    // the same with the coffin, and somebody else at it before we ask again
    a.box.stash.push({ it: thing(2), x: 1, y: 0 });
    srv.cut = 3;
    await expect(a.sync()).rejects.toThrow();
    srv.cut = Infinity;
    await b.sync();
    b.box.stash.push({ it: thing(3), x: 2, y: 0 });
    await b.sync();
    await a.sync();
    expect(names(a.box)).toEqual(['Ring 1', 'Ring 2', 'Ring 3']);
  });

  it('leaves alone what a newer version of the game has written', async () => {
    const { srv, a } = two();
    srv.rows.set('x', { rev: 4, data: { v: 2, id: 'x', name: 'Later' } });
    srv.box = { rev: 2, data: { odd: true } };
    a.box.gold = 5;
    expect((await a.sync()).newer).toBe(2);
    expect(srv.rows.get('x')!.rev).toBe(4);
    expect(srv.box.rev).toBe(2);
    expect(a.box.gold).toBe(5);
  });

  it('merges a coffin that two devices have been at', () => {
    const base: Store = {
      stash: [
        { it: thing(1), x: 0, y: 0 },
        { it: thing(2), x: 1, y: 0 },
      ],
      gold: 100,
    };
    const here: Store = {
      stash: [
        { it: thing(2), x: 1, y: 0 },
        { it: thing(3), x: 2, y: 0 },
      ],
      gold: 150,
    }; // took 1, left 3 and 50 gold
    const there: Store = {
      stash: [
        { it: thing(1, 99), x: 0, y: 0 },
        { it: thing(4), x: 2, y: 0 },
      ],
      gold: 70,
    }; // took 2 and 30 gold, left 4
    const m = mergeStore(base, here, there);
    expect(names(m)).toEqual(['Ring 3', 'Ring 4']);
    expect(m.gold).toBe(120);
    expect(new Set(m.stash.map(p => p.x + ',' + p.y)).size).toBe(2);
  });
  it('loses nothing when the coffin overflows', () => {
    const full = (from: number): Store => {
      const s: Store = { stash: [], gold: 0 };
      for (let i = 0; i < STASH_W * STASH_H; i++) place(s.stash, STASH_W, STASH_H, thing(from + i));
      return s;
    };
    const m = mergeStore({ stash: [], gold: 0 }, full(0), full(1000));
    expect(names(m).length).toBe(2 * full(0).stash.length);
    expect(m.late!.length).toBe(full(0).stash.length);
  });

  // The whole promise at once: many devices, a bad line, every order of events. Each thing a player does leaves a mark that must be found in the end.
  it('loses nothing in 400 muddles', async () => {
    for (let seed = 1; seed <= 400; seed++) {
      const r = new Rng(seed),
        srv = new Server(),
        all = [0, 1, 2].map(i => new Device('abc'[i], srv));
      let n = 0;
      const deeds = new Map<string, string>(),
        pick = <T>(l: T[]) => l[Math.floor(r.range(0, l.length - 1e-9))];
      let laid = 0,
        taken = 0;
      const line = async (d: Device) => {
        srv.cut = r.chance(0.4) ? Math.floor(r.range(0, 9)) : Infinity;
        srv.mute = r.chance(0.6);
        await d.sync().catch(() => {});
        srv.cut = Infinity;
      };
      for (let step = 0; step < 26; step++) {
        const d = pick(all),
          k = r.range(0, 1),
          ids = [...d.chars.keys()];
        if (k < 0.12) d.put({ ...newChar('H', 'druid'), id: `h${seed}-${n++}`, tomes: [] });
        else if (k < 0.45 && ids.length) {
          const id = pick(ids),
            deed = 'd' + n++;
          d.play(id, c => c.tomes.push(deed as never));
          deeds.set(deed, id);
        } else if (k < 0.6) {
          place(d.box.stash, STASH_W, STASH_H, thing(1000 + n++));
          laid++;
        } else if (k < 0.66 && d.box.stash.length) {
          d.box.stash.splice(0, 1);
          taken++;
        } else await line(d);
      }
      for (let i = 0; i < 4; i++) for (const d of all) await d.sync();
      const [a, b, c] = all.map(d => canon(d.list().sort((x, y) => (x.id < y.id ? -1 : 1))));
      expect(a, 'seed ' + seed).toBe(b);
      expect(b, 'seed ' + seed).toBe(c);
      expect(names(all[0].box), 'seed ' + seed).toEqual(names(all[1].box));
      const kept = new Set(all[0].list().flatMap(q => q.tomes as unknown as string[]));
      for (const deed of deeds.keys()) expect(kept.has(deed), `seed ${seed}: ${deed} was lost`).toBe(true);
      // two devices may each take the same thing before they hear of each other; nothing else may go missing or come from nowhere
      expect(names(all[0].box).length).toBeGreaterThanOrEqual(laid - taken);
      expect(new Set(names(all[0].box)).size).toBe(names(all[0].box).length);
    }
  }, 60_000); // a few seconds, and more when the machine is busy
});
