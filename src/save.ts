import { CLASS_IDS } from './data/classes';
import type { Local, Notes } from './cloud/sync';
import { type Char, place, STASH_H, STASH_W, type Placed } from './sim/character';
import type { Store } from './sim/game';
import { bumpItemId, Item, newItemId } from './sim/loot';
import { tidyKeys } from './ui/keys';

/** Everything the player keeps lives in this browser. If storage is blocked the game still runs, it just forgets. */
export interface Settings {
  music: number;
  sound: number;
  quality: 'auto' | 'low' | 'medium' | 'high';
  /** 'save': half as many pictures a second, and a little softer. 'auto' does so on what is held in the hand. */
  battery: 'auto' | 'save' | 'smooth';
  numbers: boolean;
  labels: 'always' | 'key';
  /** What is picked up by walking near it. */
  gather: 'all' | 'good' | 'off';
  /** Whether running tires you out. */
  stamina: boolean;
  hold: boolean;
  shake: number;
  blood: boolean;
  retro: boolean;
  plain: boolean;
  calm: boolean;
  /** Advice the first time something matters, and the lessons of each class. */
  hints: boolean;
  zoom: number;
  /** Mouse: 'free' strikes whoever is under the pointer, 'commit' stays with the one that was clicked until the button comes up. */
  aim: 'free' | 'commit';
  /** With nobody pointed at, a skill turns the hero to whoever is nearest. */
  seek: boolean;
  /** 'direct': a skill's key uses it. 'select': the key puts it in the right hand, and the right button uses it. */
  cast: 'direct' | 'select';
  /** Keys the player has moved: what it does, and the key (KeyboardEvent.code). Whatever is not in here is where it always was. */
  keys: Record<string, string>;
  /** First-time hints that have been given. */
  seen: string[];
}
export const DEFAULTS: Settings = {
  music: 0.7,
  sound: 0.8,
  quality: 'auto',
  battery: 'auto',
  numbers: true,
  labels: 'always',
  gather: 'all',
  stamina: true,
  hold: true,
  shake: 1,
  blood: true,
  retro: false,
  plain: false,
  calm: false,
  hints: true,
  zoom: 1,
  aim: 'free',
  seek: true,
  cast: 'direct',
  keys: {},
  seen: [],
};
/** Among `Settings.seen` for somebody who has never been here: what to pick up is still to be asked (ui/gather.ts). */
export const ASK = 'gather?';
const K = 'sungrave:'; // the game's first name. Heroes are kept under it, so it stays
const mem = new Map<string, string>();
export let durable = true;
/** Each account has heroes of its own on this device. Those of somebody who is not signed in are kept without a prefix, as they always were. */
let space = '';

function read(k: string): string | null {
  try {
    // what could not be stored is newer than what was
    return mem.get(k) ?? localStorage.getItem(K + k);
  } catch {
    durable = false;
    return mem.get(k) ?? null;
  }
}
/** What is really kept, whatever has been said since. */
function disk(k: string): string | null {
  try {
    return localStorage.getItem(K + k);
  } catch {
    return null;
  }
}
/** False if it is only remembered, and not kept. */
function write(k: string, v: string | null): boolean {
  if (v === null) mem.delete(k);
  else mem.set(k, v);
  try {
    if (v === null) localStorage.removeItem(K + k);
    else localStorage.setItem(K + k, v);
    mem.delete(k);
    // one thing going in does not make up for another that could not be kept
    durable = !mem.size;
    return true;
  } catch {
    durable = false;
    return false;
  }
}
function json<T>(k: string): T | null {
  const s = read(k);
  if (!s) return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

/** Whatever was stored, hand back settings the game can live with: right type, sensible range, known names. */
export function mend(raw: unknown): Settings {
  const o: Settings = { ...DEFAULTS, keys: {}, seen: [] };
  if (!raw || typeof raw !== 'object') return o;
  const r = raw as Record<string, unknown>;
  const num = (k: 'music' | 'sound' | 'shake' | 'zoom', lo: number, hi: number) => {
    const v = r[k];
    if (typeof v === 'number' && Number.isFinite(v)) o[k] = Math.min(hi, Math.max(lo, v));
  };
  num('music', 0, 1);
  num('sound', 0, 1);
  num('shake', 0, 1);
  num('zoom', 0.5, 2);
  for (const k of ['numbers', 'stamina', 'hold', 'blood', 'retro', 'plain', 'calm', 'hints', 'seek'] as const)
    if (typeof r[k] === 'boolean') o[k] = r[k];
  if (['auto', 'low', 'medium', 'high'].includes(r.quality as string)) o.quality = r.quality as Settings['quality'];
  if (r.battery === 'auto' || r.battery === 'save' || r.battery === 'smooth') o.battery = r.battery;
  if (r.labels === 'key' || r.labels === 'always') o.labels = r.labels;
  if (r.gather === 'all' || r.gather === 'good' || r.gather === 'off') o.gather = r.gather;
  if (r.aim === 'free' || r.aim === 'commit') o.aim = r.aim;
  if (r.cast === 'direct' || r.cast === 'select') o.cast = r.cast;
  if (r.keys && typeof r.keys === 'object' && !Array.isArray(r.keys))
    for (const [k, v] of Object.entries(r.keys))
      if (typeof v === 'string' && /^[\w:]{1,24}$/.test(k) && /^\w{1,24}$/.test(v)) o.keys[k] = v;
  o.keys = tidyKeys(o.keys);
  if (Array.isArray(r.seen)) o.seen = r.seen.filter((x): x is string => typeof x === 'string');
  return o;
}
const texts = (k: string): string[] => {
  const v = json<unknown>(k);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};
const ids = (): string[] => texts(space + 'chars');

export const okChar = (c: unknown): c is Char => {
  const q = c as Char;
  return (
    !!q &&
    q.v === 1 &&
    typeof q.id === 'string' &&
    typeof q.name === 'string' &&
    CLASS_IDS.includes(q.cls) &&
    typeof q.lvl === 'number' &&
    Array.isArray(q.inv) &&
    !!q.gear &&
    !!q.skills
  );
};
const allItems = (c: Char): Item[] =>
  [
    ...c.inv.map(p => p.it),
    ...(Object.values(c.gear) as Item[]),
    ...(Object.values(c.swap) as Item[]),
    ...(c.box ?? []).map(p => p.it),
    ...(Object.values(c.kit ?? {}) as Item[]),
  ].filter(Boolean);

/** A hero and the coffin written down together, for as long as it takes to put each in its own place. If it is still there when the
    game is opened, somebody was interrupted, and what it says is what was meant. */
const pair = () => json<{ c: Char; s: Store }>(space + 'pair');
function settle() {
  const n = pair();
  if (!n) return;
  if (!okChar(n.c) || !n.s || !Array.isArray(n.s.stash)) write(space + 'pair', null);
  else apart(n.c.id, JSON.stringify(n.c), JSON.stringify(n.s));
}
function apart(id: string, c: string, s: string) {
  const who = space + 'char:' + id,
    had = disk(who),
    old = disk(space + 'pair');
  const a = write(who, c),
    b = write(space + 'store', s);
  if (a && b) write(space + 'pair', null);
  else if (a && old && !old.includes(`"id":${JSON.stringify(id)}`)) {
    // somebody else's unfinished one will be replayed over the coffin at the next start: this hero must not have gone ahead of it by then
    write(who, had);
    mem.set(who, c);
  }
}

export const Saves = {
  list(): Char[] {
    settle();
    const l = ids()
      .map(id => json<Char>(space + 'char:' + id))
      .filter(okChar);
    // the box and the watchman's gear came later than the rest: a hero with a spoilt one is still a hero
    for (const c of l) {
      if (c.box && !Array.isArray(c.box)) delete c.box;
      if (c.kit && typeof c.kit !== 'object') delete c.kit;
    }
    return l;
  },
  /** The hero and the coffin, as one thing. Whatever goes from one to the other is for a moment in both or in neither, and that moment
      must never be what is found again: not if the page is closed halfway, and not if the browser has room for only one of them. */
  both(c: Char, s: Store): void {
    const who = space + 'char:' + c.id,
      C = JSON.stringify(c),
      S = JSON.stringify(s);
    if (disk(space + 'store') === S && !disk(space + 'pair')) {
      mem.delete(space + 'store'); // the coffin on disk is the one meant: an older one still held here would be read instead
      return Saves.put(c);
    }
    // somebody else's unfinished one is about to be written over or let go of: their half goes in first
    const n = pair(),
      had = disk(who),
      all = ids();
    if (n && okChar(n.c) && n.c.id !== c.id) write(space + 'char:' + n.c.id, JSON.stringify(n.c));
    // An older unfinished one that is still on disk would be replayed over this later, if there is no room to replace it. So the two are
    // still written, and apart() drops the old one only when both have gone in: until then whoever reloads finds it whole.
    if (write(space + 'pair', `{"c":${C},"s":${S}}`) || disk(space + 'pair')) apart(c.id, C, S);
    else {
      // no room to say it twice: one after the other, and if the second will not go, the first comes back
      mem.delete(space + 'pair');
      if (!write(who, C)) mem.set(space + 'store', S);
      else if (!write(space + 'store', S)) {
        write(who, had);
        mem.set(who, C);
        durable = false;
      }
    }
    if (!all.includes(c.id)) write(space + 'chars', JSON.stringify([c.id, ...all]));
    write(space + 'last', c.id);
  },
  put(c: Char, last = true): void {
    settle();
    const n = pair(),
      all = ids();
    if (n?.c.id === c.id) return Saves.both(c, n.s); // (it would not go in, and what is written there is older than this)
    // the hero first and the list after: a browser that runs out of room in between must not list somebody who is not there
    write(space + 'char:' + c.id, JSON.stringify(c));
    if (!all.includes(c.id)) write(space + 'chars', JSON.stringify([c.id, ...all]));
    if (last) write(space + 'last', c.id);
  },
  drop(id: string) {
    settle();
    write(space + 'chars', JSON.stringify(ids().filter(i => i !== id)));
    write(space + 'char:' + id, null);
    // an account has to be told
    if (space) write(space + 'gone', JSON.stringify([...new Set([...texts(space + 'gone'), id])]));
  },
  last: () => read(space + 'last'),
  store(): Store {
    settle();
    const s = json<Store>(space + 'store');
    if (!s || !Array.isArray(s.stash)) return { stash: [] as Placed[], gold: 0 };
    // things that came in from another device while the coffin was full
    if (s.late) s.late = s.late.filter(it => !place(s.stash, STASH_W, STASH_H, it));
    if (!s.late?.length) delete s.late;
    return s;
  },
  putStore(s: Store): void {
    settle();
    const n = pair();
    if (n) return Saves.both(n.c, s);
    write(space + 'store', JSON.stringify(s));
  },
  /** Whose heroes these are: '' for this device's own, or the account's id. */
  who: () => space.slice(2, -1),
  enter(id: string) {
    space = id ? `u:${id}:` : '';
  },
  /** Do something in another account's space (or this device's own) and come back. */
  within<T>(id: string, f: () => T): T {
    const was = space;
    try {
      Saves.enter(id);
      return f();
    } finally {
      space = was;
    }
  },
  /** Take everything an account keeps off this device. */
  clear(id: string) {
    Saves.within(id, () => {
      for (const c of ids()) write(space + 'char:' + c, null);
      for (const k of ['chars', 'last', 'store', 'gone', 'notes', 'pair']) write(space + k, null);
    });
  },
  /** Which account was used last, so that its heroes are there before the network is. */
  signed: () => json<{ id: string; name: string }>('signed'),
  putSigned(w: { id: string; name: string } | null) {
    write('signed', w && JSON.stringify(w));
  },
  /** What the syncing needs, for the space that is open now. It keeps to that space even if another is entered meanwhile. */
  local(): Local {
    const id = Saves.who(),
      here = <T>(f: () => T) => Saves.within(id, f);
    const notes = (): Notes => {
      const n = json<Notes>(space + 'notes');
      return n && typeof n.heroes === 'object' && n.heroes ? n : { heroes: {} };
    };
    return {
      list: () => here(Saves.list),
      put: c => here(() => Saves.put(c, false)),
      drop: q => here(() => Saves.drop(q)),
      dropped: () => here(() => texts(space + 'gone')),
      undrop: q => here(() => write(space + 'gone', JSON.stringify(texts(space + 'gone').filter(i => i !== q)))),
      store: () => here(Saves.store),
      putStore: s => here(() => Saves.putStore(s)),
      notes: () => here(notes),
      putNotes: n => here(() => write(space + 'notes', JSON.stringify(n))),
      okChar,
    };
  },
  settings(): Settings {
    const raw = json<unknown>('settings');
    const s = mend(raw);
    // nobody has chosen yet: do as the rest of their computer does
    if (!raw && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
      s.calm = true;
    // nor has anybody played here before: gear lies where it fell until they have said how they like it. The question says how to take things, so that hint is not needed
    if (!raw && !read('chars') && !read('signed')) {
      s.gather = 'off';
      s.seen = [ASK, 'take'];
    }
    return s;
  },
  putSettings(s: Settings) {
    write('settings', JSON.stringify(s));
  },
  /** Item ids only have to be unique within a session. */
  adopt(chars: Char[], store: Store) {
    let n = 1;
    const seen = new Set<number>(),
      all = [...chars.flatMap(allItems), ...store.stash.map(p => p.it), ...(store.late ?? [])];
    for (const it of all) n = Math.max(n, it.id);
    bumpItemId(n);
    // two devices number their finds without asking each other
    for (const it of all) {
      if (seen.has(it.id)) it.id = newItemId();
      seen.add(it.id);
    }
  },
  /** A character as text, for moving between browsers. */
  pack(c: Char): string {
    return 'VELNIAS1:' + btoa(unescape(encodeURIComponent(JSON.stringify(c))));
  },
  unpack(s: string): Char | null {
    const m = /(?:VELNIAS|SUNGRAVE)1:([A-Za-z0-9+/=]+)/.exec(s.replace(/\s+/g, ''));
    if (!m) return null;
    try {
      const c = JSON.parse(decodeURIComponent(escape(atob(m[1])))) as unknown;
      return okChar(c) ? c : null;
    } catch {
      return null;
    }
  },
};
