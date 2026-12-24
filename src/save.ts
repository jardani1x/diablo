import { CLASS_IDS } from './data/classes';
import type { Char, Placed } from './sim/character';
import type { Store } from './sim/game';
import { bumpItemId, Item } from './sim/loot';

/** Everything the player keeps lives in this browser. If storage is blocked the game still runs, it just forgets. */
export interface Settings {
  music: number;
  sound: number;
  quality: 'auto' | 'low' | 'medium' | 'high';
  numbers: boolean;
  labels: 'always' | 'key';
  hold: boolean;
  shake: number;
  blood: boolean;
  retro: boolean;
  plain: boolean;
  calm: boolean;
  zoom: number;
  /** First-time hints that have been given. */
  seen: string[];
}
export const DEFAULTS: Settings = { music: 0.7, sound: 0.8, quality: 'auto', numbers: true, labels: 'always', hold: true, shake: 1, blood: true, retro: false, plain: false, calm: false, zoom: 1, seen: [] };
const K = 'sungrave:';
const mem = new Map<string, string>();
export let durable = true;

function read(k: string): string | null {
  try {
    // what could not be stored is newer than what was
    return mem.get(k) ?? localStorage.getItem(K + k);
  } catch {
    durable = false;
    return mem.get(k) ?? null;
  }
}
function write(k: string, v: string | null) {
  if (v === null) mem.delete(k);
  else mem.set(k, v);
  try {
    if (v === null) localStorage.removeItem(K + k);
    else localStorage.setItem(K + k, v);
    mem.delete(k);
    durable = true;
  } catch {
    durable = false;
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
  const o: Settings = { ...DEFAULTS, seen: [] };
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
  for (const k of ['numbers', 'hold', 'blood', 'retro', 'plain', 'calm'] as const) if (typeof r[k] === 'boolean') o[k] = r[k];
  if (['auto', 'low', 'medium', 'high'].includes(r.quality as string)) o.quality = r.quality as Settings['quality'];
  if (r.labels === 'key' || r.labels === 'always') o.labels = r.labels;
  if (Array.isArray(r.seen)) o.seen = r.seen.filter((x): x is string => typeof x === 'string');
  return o;
}
const ids = (): string[] => {
  const v = json<unknown>('chars');
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};

const okChar = (c: unknown): c is Char => {
  const q = c as Char;
  return !!q && q.v === 1 && typeof q.id === 'string' && typeof q.name === 'string' && CLASS_IDS.includes(q.cls) && typeof q.lvl === 'number' && Array.isArray(q.inv) && !!q.gear && !!q.skills;
};
const allItems = (c: Char): Item[] => [...c.inv.map(p => p.it), ...(Object.values(c.gear) as Item[]), ...(Object.values(c.swap) as Item[])].filter(Boolean);

export const Saves = {
  list(): Char[] {
    return ids().map(id => json<Char>('char:' + id)).filter(okChar);
  },
  put(c: Char) {
    const all = ids();
    if (!all.includes(c.id)) write('chars', JSON.stringify([c.id, ...all]));
    write('char:' + c.id, JSON.stringify(c));
    write('last', c.id);
  },
  drop(id: string) {
    write('chars', JSON.stringify(ids().filter(i => i !== id)));
    write('char:' + id, null);
  },
  last: () => read('last'),
  store(): Store {
    const s = json<Store>('store');
    return s && Array.isArray(s.stash) ? s : { stash: [] as Placed[], gold: 0 };
  },
  putStore(s: Store) {
    write('store', JSON.stringify(s));
  },
  settings(): Settings {
    const raw = json<unknown>('settings');
    const s = mend(raw);
    // nobody has chosen yet: do as the rest of their computer does
    if (!raw && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) s.calm = true;
    return s;
  },
  putSettings(s: Settings) {
    write('settings', JSON.stringify(s));
  },
  /** Item ids only have to be unique within a session. */
  adopt(chars: Char[], store: Store) {
    let n = 1;
    for (const it of [...chars.flatMap(allItems), ...store.stash.map(p => p.it)]) n = Math.max(n, it.id);
    bumpItemId(n);
  },
  /** A character as text, for moving between browsers. */
  pack(c: Char): string {
    return 'SUNGRAVE1:' + btoa(unescape(encodeURIComponent(JSON.stringify(c))));
  },
  unpack(s: string): Char | null {
    const m = /SUNGRAVE1:([A-Za-z0-9+/=]+)/.exec(s.replace(/\s+/g, ''));
    if (!m) return null;
    try {
      const c = JSON.parse(decodeURIComponent(escape(atob(m[1])))) as unknown;
      return okChar(c) ? c : null;
    } catch {
      return null;
    }
  },
};
