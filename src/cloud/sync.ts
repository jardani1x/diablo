import type { Char, Placed } from '../sim/character';
import { fits, place, STASH_H, STASH_W } from '../sim/character';
import type { Store } from '../sim/game';
import type { Item } from '../sim/loot';

/**
 * Keeps the heroes on this device and the heroes in the account the same.
 *
 * The rule that everything here serves: nothing anybody has played is ever thrown away without being asked. A device may
 * only write over the revision it last saw. When two devices have both gone on with one hero, both heroes are kept.
 */
export interface Head {
  id: string;
  rev: number;
  gone: boolean;
}
export interface Remote {
  heads(): Promise<Head[]>;
  /** Heroes as the server has them, unchecked. */
  read(ids: string[]): Promise<{ id: string; rev: number; data: unknown }[]>;
  /** Writes over revision `base` (0: there is no row yet). Gives the new revision, or null when somebody else was first. */
  write(id: string, data: Char | null, base: number): Promise<number | null>;
  vault(): Promise<{ rev: number; data: unknown } | null>;
  writeVault(data: Store, base: number): Promise<number | null>;
}
export interface Local {
  list(): Char[];
  put(c: Char): void;
  drop(id: string): void;
  /** Heroes that were forgotten here since the last time. */
  dropped(): string[];
  undrop(id: string): void;
  store(): Store;
  putStore(s: Store): void;
  notes(): Notes;
  putNotes(n: Notes): void;
  okChar(c: unknown): c is Char;
}
/**
 * What this device last knew the account to hold. `mark` is a digest of the hero as it was then.
 * `sent` is what was sent and never answered. It may have arrived all the same (a phone that is put away often hears no
 * answer), and must then be known again as this device's own, not taken for another's.
 */
export interface Notes {
  heroes: Record<string, { rev: number; mark: string; sent?: string[] }>;
  vault?: { rev: number; base: Store; sent?: { tag: string; box: Store }[] };
}
/** The coffin in the account also carries the tags of the last few times it was written. */
type Kept = Store & { tags?: string[] };
/** `behind`: the hero being played here has been played further elsewhere, and nothing has happened to them here since. */
export interface Report {
  up: number;
  down: number;
  twins: string[];
  newer: number;
  behind: boolean;
}

/** JSON with the keys in order, because the database gives them back in another. */
export function canon(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(x => canon(x === undefined ? null : x)).join(',') + ']';
  if (v && typeof v === 'object')
    return (
      '{' +
      Object.keys(v)
        .filter(k => (v as Record<string, unknown>)[k] !== undefined)
        .sort()
        .map(k => JSON.stringify(k) + ':' + canon((v as Record<string, unknown>)[k]))
        .join(',') +
      '}'
    );
  return JSON.stringify(v) ?? 'null';
}
export function mark(v: unknown): string {
  const s = canon(v);
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return s.length.toString(36) + '-' + (b >>> 0).toString(36) + (a >>> 0).toString(36);
}

const bare = (it: Item) => canon({ ...it, id: 0 });
export const okStore = (s: unknown): s is Store =>
  !!s &&
  Array.isArray((s as Store).stash) &&
  Number.isFinite((s as Store).gold) &&
  (s as Store).stash.every(
    p => !!p?.it && typeof p.it.fam === 'string' && Number.isInteger(p.x) && Number.isInteger(p.y),
  );
/** Two devices have both been at the coffin since `base`. What either put in is in it; what either took out is not. */
export function mergeStore(base: Store, here: Store, there: Store): Store {
  const all = (s: Store): Placed[] => [...s.stash, ...(s.late ?? []).map(it => ({ it, x: -1, y: -1 }))];
  const count = (l: Placed[]) => {
    const m = new Map<string, number>();
    for (const p of l) m.set(bare(p.it), (m.get(bare(p.it)) ?? 0) + 1);
    return m;
  };
  const was = count(all(base)),
    now = count(all(here));
  const took = new Map<string, number>();
  for (const [k, n] of was) if (n > (now.get(k) ?? 0)) took.set(k, n - (now.get(k) ?? 0));
  const stash: Placed[] = [],
    late: Item[] = [];
  const lay = (p: Placed) => {
    if (p.x >= 0 && fits(stash, STASH_W, STASH_H, p.it, p.x, p.y)) stash.push({ it: p.it, x: p.x, y: p.y });
    else if (!place(stash, STASH_W, STASH_H, p.it)) late.push(p.it);
  };
  for (const p of all(there)) {
    const k = bare(p.it),
      n = took.get(k) ?? 0;
    if (n) took.set(k, n - 1);
    else lay(p);
  }
  const old = new Map(was);
  for (const p of all(here)) {
    const k = bare(p.it),
      n = old.get(k) ?? 0;
    if (n) old.set(k, n - 1);
    else lay(p);
  }
  const out: Store = { stash, gold: Math.max(0, there.gold + here.gold - base.gold) };
  if (late.length) out.late = late;
  return out;
}
/** The coffin as other devices see it. */
const box = (s: Store) =>
  canon({
    gold: s.gold,
    stash: s.stash.map(p => ({ x: p.x, y: p.y, it: { ...p.it, id: 0 } })),
    late: (s.late ?? []).map(it => ({ ...it, id: 0 })),
  });
const empty = (s: Store) => !s.stash.length && !s.gold && !s.late?.length;

/**
 * One round. `live` names the hero being played at this moment, if any: that one is never changed under the player's hands.
 * It may be stopped anywhere (the page closed, the line cut) and simply run again. Whatever is asked of the server, the
 * player may have gone on meanwhile, so what is here is looked at afresh after every wait and before every change.
 */
export async function sync(L: Local, R: Remote, live: () => string | null, twin: () => string): Promise<Report> {
  const out: Report = { up: 0, down: 0, twins: [], newer: 0, behind: false };
  const heads = new Map((await R.heads()).map(q => [q.id, q]));
  const note = (id: string, rev: number, m: string) => {
    const n = L.notes();
    n.heroes[id] = { rev, mark: m };
    L.putNotes(n);
  };
  const unnote = (id: string) => {
    const n = L.notes();
    delete n.heroes[id];
    L.putNotes(n);
  };
  const here = (id: string) => L.list().find(c => c.id === id);
  const push = async (c: Char, base: number) => {
    const m = mark(c),
      n = L.notes(),
      was = (n.heroes[c.id] ??= { rev: 0, mark: '' });
    was.sent = [...(was.sent ?? []).filter(x => x !== m), m].slice(-4);
    L.putNotes(n);
    const rev = await R.write(c.id, c, base);
    if (rev === null) return false; // somebody was faster: the next round sorts it out
    note(c.id, rev, m);
    out.up++;
    return true;
  };

  for (const id of L.dropped()) {
    const h = heads.get(id),
      n = L.notes().heroes[id];
    // gone on with elsewhere after this device last looked: that one comes back rather than going
    if (h && !h.gone && n && n.rev === h.rev && (await R.write(id, null, h.rev)) !== null) h.gone = true;
    L.undrop(id);
    if (!here(id)) unnote(id);
  }

  const mine = L.list().map(c => c.id);
  const want = [...heads.values()]
    .filter(h => !h.gone && (!mine.includes(h.id) || L.notes().heroes[h.id]?.rev !== h.rev))
    .map(h => h.id);
  const got = new Map((want.length ? await R.read(want) : []).map(q => [q.id, q]));

  for (const id of mine) {
    const c = here(id);
    if (!c) continue; // forgotten this very moment
    const h = heads.get(id),
      q = got.get(id);
    let n = L.notes().heroes[id] as Notes['heroes'][string] | undefined;
    if (q && n?.sent?.includes(mark(q.data))) {
      note(id, q.rev, mark(q.data));
      n = { rev: q.rev, mark: mark(q.data) };
      if (h) h.rev = q.rev;
    }
    const dirty = !n || mark(c) !== n.mark;
    if (!h) {
      await push(c, 0);
      continue;
    }
    if (h.gone) {
      // forgotten on another device. If anything has happened to them here since, they stay
      if (dirty || id === live()) await push(c, h.rev);
      else {
        L.drop(id);
        L.undrop(id);
        unnote(id);
        out.down++;
      }
      continue;
    }
    if (n && n.rev === h.rev) {
      if (dirty) await push(c, h.rev);
      continue;
    }
    if (!q) continue;
    if (!L.okChar(q.data) || q.data.id !== id) {
      out.newer++; // written by a later version of the game than this one: leave it be
      continue;
    }
    if (mark(q.data) === mark(c)) note(id, q.rev, mark(c));
    else if (!dirty && id !== live()) {
      L.put(q.data);
      note(id, q.rev, mark(q.data));
      out.down++;
    } else if (!dirty) out.behind = true;
    else {
      // both have moved on. The other one gets a place of its own first; only then is this one written over it
      const like = (k: Char) => canon({ ...k, id: '' }),
        other = like(q.data);
      if (!L.list().some(k => like(k) === other)) {
        const copy: Char = { ...q.data, id: twin() };
        L.put(copy);
        out.twins.push(copy.name);
        if (!(await push(copy, 0))) continue;
      }
      await push(here(id) ?? c, q.rev);
    }
  }
  const gone = L.dropped();
  for (const [id, q] of got) {
    if (mine.includes(id) || here(id) || gone.includes(id)) continue;
    if (!L.okChar(q.data) || q.data.id !== id) {
      out.newer++;
      continue;
    }
    L.put(q.data);
    note(id, q.rev, mark(q.data));
    out.down++;
  }

  const v = await R.vault(),
    mineBox = L.store();
  let was = L.notes().vault;
  const keep = (s: Store, rev: number) => {
    const n = L.notes();
    n.vault = { rev, base: copy(s) };
    L.putNotes(n);
  };
  const send = async (s: Store, base: number, tags: string[] = []) => {
    const tag = twin(),
      n = L.notes(),
      w = (n.vault ??= { rev: 0, base: { stash: [], gold: 0 } });
    w.sent = [...(w.sent ?? []), { tag, box: copy(s) }].slice(-3);
    L.putNotes(n);
    const rev = await R.writeVault({ ...s, tags: [...tags, tag].slice(-12) } as Kept, base);
    if (rev !== null) keep(s, rev);
  };
  if (!v) {
    if (!empty(mineBox)) await send(mineBox, 0);
    return out;
  }
  if (!okStore(v.data)) {
    if (was?.rev !== v.rev) out.newer++;
    return out;
  }
  const { tags = [], ...there } = v.data as Kept;
  // the last of what was sent from here that did arrive is what both sides have in common
  const own = was?.rev === v.rev ? undefined : was?.sent?.filter(q => tags.includes(q.tag)).pop();
  if (own) was = { rev: was!.rev, base: own.box };
  if (was?.rev === v.rev) {
    if (box(mineBox) !== box(was.base)) await send(mineBox, v.rev, tags);
    return out;
  }
  const base = was?.base ?? { stash: [], gold: 0 };
  const m = box(mineBox) === box(base) ? there : mergeStore(base, mineBox, there);
  L.putStore(m);
  keep(there, v.rev); // before anything is sent: cut off here, the next round must not add the same things again
  if (box(m) !== box(there)) await send(m, v.rev, tags);
  return out;
}
const copy = (s: Store): Store => JSON.parse(JSON.stringify(s)) as Store;
