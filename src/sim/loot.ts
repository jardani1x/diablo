import { Rng } from '../core/rng';
import type { Mod, Stat } from './stats';
import {
  AFFIXES,
  Affix,
  BASES,
  CLASS_FAMS,
  Fam,
  GEAR,
  KEEPS,
  KEEP_SIZE,
  MEMORIES,
  NAILS,
  loose,
  GRADES,
  GRADE_LVL,
  LITANIES,
  RARE_A,
  RARE_B,
  RELIC,
  RELICS,
  SETS,
  SET_PIECE,
  Slot,
  TIER_LVL,
  UNIQUE,
  UNIQUES,
  abase,
  scaleFlat,
  wavg,
} from '../data/items';

/** A rolled item. Plain data: it is saved as JSON exactly as it is. */
export interface Item {
  id: number;
  fam: Fam;
  tier: number;
  il: number;
  q: 0 | 1 | 2 | 3 | 4 | 5;
  name: string;
  base: string;
  mods: Mod[];
  imp: Mod[];
  req: number;
  dmg?: [number, number];
  armor?: number;
  block?: number;
  so: number;
  gems: string[];
  lit?: string;
  uniq?: string;
  piece?: string;
  relic?: { id: string; g: number };
  fresh?: boolean;
  /** Hollow: stronger than it should be, and no smith will touch it. */ hol?: boolean;
}
let ID = 1;
export const newItemId = () => ID++;
export const bumpItemId = (n: number) => {
  ID = Math.max(ID, n + 1);
};

const round = (stat: string, v: number) =>
  /^(lifeRegen|ll|ml|mok|loh|dr|crit)$/.test(stat) ? Math.round(v * 10) / 10 : Math.round(v) || (v < 0 ? -1 : 1);
export const tierOf = (il: number) => {
  let t = 0;
  for (let i = 0; i < TIER_LVL.length; i++) if (il >= TIER_LVL[i]) t = i;
  return t;
};

function shell(r: Rng, fam: Fam, il: number, q: Item['q']): Item {
  const b = BASES[fam];
  let tier = tierOf(il);
  if (tier > 0 && r.chance(q === 0 ? 0.35 : 0.18)) tier--;
  // Damage and armour follow the item level itself; the tier only decides the name, look and requirement.
  const eff = Math.max(1, tier < tierOf(il) ? Math.min(il, TIER_LVL[tier + 1]) : il);
  const it: Item = {
    id: newItemId(),
    fam,
    tier,
    il,
    q,
    name: b.names[tier],
    base: b.names[tier],
    mods: [],
    imp: (b.imp?.(eff) ?? []).map(([k, v]) => [k, round(k, v)] as Mod),
    req: Math.max(1, Math.min(TIER_LVL[tier], il)),
    so: 0,
    gems: [],
  };
  if (b.dmg) {
    const a = wavg(eff) * 0.7 * b.dmg * r.range(0.92, 1.08);
    it.dmg = [Math.max(1, Math.round(a * (1 - b.spread!))), Math.max(2, Math.round(a * (1 + b.spread!)))];
  }
  if (b.armor) it.armor = Math.max(1, Math.round(abase(eff) * b.armor * r.range(0.9, 1.12)));
  if (b.block) it.block = b.block;
  if ((it.dmg || it.armor) && il > 4 && r.chance(0.04)) hollow(it);
  return it;
}

export function hollow(it: Item) {
  it.hol = true;
  if (it.dmg) it.dmg = [Math.round(it.dmg[0] * 1.4), Math.round(it.dmg[1] * 1.4)];
  if (it.armor) it.armor = Math.round(it.armor * 1.4);
  return it;
}
function rollAffix(
  r: Rng,
  fam: Fam,
  il: number,
  used: Set<string>,
  side: 'pre' | 'suf' | null,
): { a: Affix; mods: Mod[] } | null {
  const c = AFFIXES.filter(a => a.min <= il && a.on.includes(fam) && !used.has(a.g ?? a.id) && (!side || a[side]));
  if (!c.length) return null;
  const a = r.weighted(c, q => q.w);
  used.add(a.g ?? a.id);
  const [lo, hi] = a.v(il);
  if (a.id === 'flat') {
    const v = r.range(lo, hi);
    return {
      a,
      mods: [
        ['dmgMin', Math.max(1, Math.round(v))],
        ['dmgMax', Math.max(2, Math.round(v * 1.8))],
      ],
    };
  }
  return { a, mods: a.s.map(s => [s, round(s, r.range(lo, hi))] as Mod) };
}
const affixName = (a: Affix, side: 'pre' | 'suf', il: number) => {
  const n = a[side]!;
  return n[Math.min(n.length - 1, Math.floor((il / 58) * n.length))];
};

export interface RollOpts {
  fam?: Fam;
  q?: Item['q'];
  uniq?: string;
  piece?: string;
  cls?: string;
  sockets?: number;
}
export function makeItem(r: Rng, il: number, o: RollOpts = {}): Item {
  il = Math.max(1, Math.round(il));
  if (o.uniq) return makeUnique(r, il, o.uniq);
  if (o.piece) return makePiece(r, il, o.piece);
  const fam = o.fam ?? pickFam(r, o.cls);
  const q = o.q ?? 0;
  if (q === 3) {
    const c = UNIQUES.filter(u => u.fam === fam && u.lvl <= il + 2);
    if (c.length) return makeUnique(r, il, r.pick(c).id);
    return makeItem(r, il, { ...o, fam, q: 2 });
  }
  if (q === 4) {
    const c = SETS.flatMap(s => (s.lvl <= il + 2 ? s.pieces : [])).filter(p => p.fam === fam);
    if (c.length) return makePiece(r, il, r.pick(c).id);
    return makeItem(r, il, { ...o, fam, q: 2 });
  }
  const it = shell(r, fam, il, q);
  const b = BASES[fam];
  const used = new Set<string>();
  if (q === 0) {
    if (b.sockets && (o.sockets !== undefined || r.chance(0.42)))
      it.so = Math.min(b.sockets, o.sockets ?? r.int(1, b.sockets));
    return it;
  }
  if (q === 1) {
    const both = r.chance(0.6);
    const pre = both || r.chance(0.5) ? rollAffix(r, fam, il, used, 'pre') : null;
    const suf = both || !pre ? rollAffix(r, fam, il, used, 'suf') : null;
    if (pre) {
      it.mods.push(...pre.mods);
      it.name = affixName(pre.a, 'pre', il) + ' ' + it.name;
    }
    if (suf) {
      it.mods.push(...suf.mods);
      it.name += ' ' + affixName(suf.a, 'suf', il);
    }
    // Tempered items roll a little higher per line, so a good pair can still beat a scattered Storied item.
    it.mods = it.mods.map(([k, v]) => (/^sk/.test(k) ? [k, v] : [k, round(k, v * 1.25)]) as Mod);
    if (b.sockets && r.chance(0.12)) it.so = 1;
    it.req = Math.max(it.req, Math.floor(il * 0.7));
    return it;
  }
  const n = il < 6 ? 3 : il < 14 ? r.int(3, 4) : r.int(4, il > 30 ? 6 : 5);
  for (let i = 0; i < n; i++) {
    const a = rollAffix(r, fam, il, used, null);
    if (a) it.mods.push(...a.mods);
  }
  it.name = r.pick(RARE_A) + ' ' + r.pick(RARE_B[b.kind === 'relic' ? 'jewel' : b.kind]);
  if (b.sockets && r.chance(0.15)) it.so = r.int(1, Math.min(2, b.sockets));
  it.req = Math.max(it.req, Math.floor(il * 0.78));
  return it;
}

function fixed(r: Rng, il: number, lvl: number, mods: [string, number, number][]): Mod[] {
  return mods.map(
    ([k, a, b]) =>
      [
        k,
        k.startsWith('sk') || k === 'light' || k === 'minMax'
          ? Math.round(r.range(a, b))
          : round(k, scaleFlat(k, r.range(a, b), lvl, il)),
      ] as Mod,
  );
}
function makeUnique(r: Rng, il: number, id: string): Item {
  const u = UNIQUE[id];
  const l = Math.max(il, u.lvl);
  const it = shell(r, u.fam, l, 3);
  it.tier = tierOf(l);
  it.base = BASES[u.fam].names[it.tier];
  it.name = u.name;
  it.uniq = id;
  it.req = Math.max(1, Math.min(l, Math.max(u.lvl, Math.floor(l * 0.85))));
  if (it.dmg && u.dmg) it.dmg = [Math.round(it.dmg[0] * u.dmg), Math.round(it.dmg[1] * u.dmg)];
  if (it.armor) it.armor = Math.round(it.armor * 1.25);
  it.mods = fixed(r, l, u.lvl, u.mods);
  if (BASES[u.fam].sockets && r.chance(0.2)) it.so = 1;
  return it;
}
function makePiece(r: Rng, il: number, id: string): Item {
  const { set, piece } = SET_PIECE[id];
  const l = Math.max(il, set.lvl - 2);
  const it = shell(r, piece.fam, l, 4);
  it.tier = tierOf(l);
  it.base = BASES[piece.fam].names[it.tier];
  it.name = piece.name;
  it.piece = id;
  it.req = Math.max(1, Math.floor(l * 0.8));
  if (it.armor) it.armor = Math.round(it.armor * 1.15);
  it.mods = fixed(r, l, set.lvl, piece.mods);
  return it;
}
export function makeRelic(r: Rng, il: number, id?: string, g?: number): Item {
  const d = id ? RELIC[id] : r.pick(RELICS);
  let gr = 0;
  for (let i = 0; i < GRADE_LVL.length; i++) if (il >= GRADE_LVL[i]) gr = i;
  const grade = g ?? Math.max(0, gr - (r.chance(0.55) ? 1 : 0));
  return {
    id: newItemId(),
    fam: 'relic',
    tier: grade,
    il,
    q: 0,
    name: relicName(d.id, grade),
    base: 'Relic',
    mods: [],
    imp: [],
    req: GRADE_LVL[grade],
    so: 0,
    gems: [],
    relic: { id: d.id, g: grade },
  };
}
/** Something small that belonged to somebody. */
export function makeKeep(r: Rng, il: number, fam?: Fam): Item {
  const k = fam ?? r.weighted(KEEPS, q => (q === 'keep1' ? 5 : q === 'keep2' ? 3 : 2)),
    n = KEEP_SIZE[k],
    cells = BASES[k].h,
    tier = tierOf(il);
  const it: Item = {
    id: newItemId(),
    fam: k,
    tier,
    il,
    q: 1,
    name: BASES[k].names[tier],
    base: BASES[k].names[tier],
    mods: [],
    imp: [],
    req: Math.max(1, Math.floor(il * 0.7)),
    so: 0,
    gems: [],
  };
  const roll = (side: 'pre' | 'suf') => {
    const c = MEMORIES.filter(m => m[side] && (m.min ?? 1) <= il && (m.big ?? 1) <= cells);
    if (!c.length) return;
    const m = r.weighted(c, q => q.w),
      [lo, hi] = m.v(il);
    it.mods.push([m.s, m.s === 'light' ? 1 : round(m.s, r.range(lo, hi) * n)]);
    it.name = side === 'pre' ? `${m.pre} ${it.name}` : `${it.name} ${m.suf}`;
  };
  const both = r.chance(0.45),
    first = r.chance(0.5);
  if (both || first) roll('pre');
  if (both || !first) roll('suf');
  return it;
}
export function makeNail(r: Rng, il: number, i = r.int(0, 3)): Item {
  const n = NAILS[i],
    it = makeKeep(r, Math.max(45, il), 'keep3');
  return {
    ...it,
    q: 3,
    tier: 4,
    name: n.name,
    base: 'Coffin Nail',
    req: 45,
    mods: [
      [n.s, 1],
      [n.res, -r.int(35, 50)],
      ['dmgPct', r.int(8, 15)],
      ['spellPct', r.int(8, 15)],
    ],
  };
}
export const relicName = (id: string, g: number) => `${GRADES[g]} ${RELIC[id].name} of ${RELIC[id].saint}`;

export function pickFam(r: Rng, cls?: string): Fam {
  if (cls && r.chance(0.34)) return r.pick(CLASS_FAMS[cls]);
  return r.weighted(GEAR, f => BASES[f].weight * (cls && BASES[f].kind === 'weapon' ? 0.55 : 1));
}

/** What a corpse is carrying. `rank`: 0 common, 1 omened pack, 2 omened leader, 3 boss. `luck` is magic find in percent. */
export function rollDrops(r: Rng, il: number, rank: number, luck: number, cls: string, bonus = 1): Item[] {
  const out: Item[] = [];
  const n =
    rank === 3
      ? 6
      : rank === 2
        ? 2 + (r.chance(0.4) ? 1 : 0)
        : rank === 1
          ? r.chance(0.6)
            ? 1
            : 0
          : r.chance(0.13 * bonus)
            ? 1
            : 0;
  for (let i = 0; i < n; i++) {
    const it = rollItem(r, il, rank, luck, cls, rank === 3 && i < 2 ? 2 : rank === 2 && i === 0 ? 1 : 0);
    if (it.q === 0 && !it.so && il > 4) continue;
    // past the first hour, plain things are only worth carrying if they have sockets
    out.push(it);
  }
  if (r.chance((rank === 3 ? 1 : rank === 2 ? 0.35 : rank === 1 ? 0.1 : 0.018) * bonus)) out.push(makeRelic(r, il));
  if (r.chance([0.012, 0.05, 0.22, 0.6][rank] * bonus)) out.push(makeKeep(r, il));
  if (il >= 45 && rank >= 2 && r.chance(rank === 3 ? 0.12 : 0.025)) out.push(makeNail(r, il));
  return out;
}
export function rollItem(r: Rng, il: number, rank: number, luck: number, cls: string, floor = 0): Item {
  // Diminishing returns on luck, harsher for the best things.
  const m = 1 + luck / 100,
    mu = 1 + (luck * 250) / (luck + 250) / 100;
  const k = [1, 2.2, 3.2, 7][rank];
  const pu = Math.min(0.32, 0.009 * k * mu),
    ps = Math.min(0.22, 0.007 * k * mu),
    pr = Math.min(0.6, 0.075 * k * mu),
    pm = Math.min(0.95, 0.36 * k * m);
  const x = r.next();
  let q: Item['q'] = x < pu ? 3 : x < pu + ps ? 4 : x < pu + ps + pr ? 2 : x < pu + ps + pr + pm ? 1 : 0;
  if (q < floor) q = floor as Item['q'];
  if (q === 3) {
    const c = UNIQUES.filter(u => u.lvl <= il + 1);
    return makeUnique(
      r,
      il,
      r.weighted(c, u => (u.w ?? 1) * (CLASS_FAMS[cls]?.includes(u.fam) ? 2 : 1) * (u.lvl > il - 14 ? 2 : 1)).id,
    );
  }
  if (q === 4) {
    if (il < 8) q = 2;
    else
      return makePiece(
        r,
        il,
        r.weighted(
          SETS.flatMap(s => s.pieces.map(p => ({ s, p }))),
          e => (e.s.cls === cls ? 4 : 1),
        ).p.id,
      );
  }
  return makeItem(r, il, { q, cls });
}
export const goldDrop = (r: Rng, l: number, rank: number) =>
  Math.round((3 + 1.6 * l + 0.05 * l * l) * r.range(0.6, 1.5) * [1, 2, 4, 14][rank]);

/** Everything an item contributes to its wearer, sockets and litany included. */
export function itemMods(it: Item): Mod[] {
  const m: Mod[] = [...it.imp, ...it.mods];
  const b = BASES[it.fam];
  for (const g of it.gems) {
    const [id, gr] = g.split(':');
    const d = RELIC[id];
    const k = b.kind === 'weapon' ? d.weapon : it.fam === 'shield' || b.kind === 'off' ? d.shield : d.armor;
    m.push(...k(+gr));
  }
  if (it.lit) m.push(...(LITANIES.find(l => l.id === it.lit)!.mods as Mod[]));
  return m;
}
/** After filling sockets: does it say anything? */
export function checkLitany(it: Item): string | null {
  if (it.q !== 0 || !it.so || it.gems.length !== it.so) return null;
  const seq = it.gems.map(g => g.split(':')[0]).join(',');
  const l = LITANIES.find(q => q.on.includes(it.fam) && q.seq.length === it.so && q.seq.join(',') === seq);
  return l?.id ?? null;
}
export function price(it: Item): number {
  if (it.relic) return Math.round(20 * Math.pow(3.2, it.relic.g) + 5);
  const l = it.il;
  const base = 4 + l * 2.2 + l * l * 0.11;
  const k = [1, 2.6, 6, 14, 12, 8][it.q];
  return Math.round(base * k * (1 + it.so * 0.25) * (BASES[it.fam].kind === 'weapon' ? 1.2 : 1));
}
export const sellPrice = (it: Item) => Math.max(1, Math.round(price(it) * 0.22));
export const slotsFor = (it: Item): Slot[] =>
  loose(it.fam) ? [] : it.fam === 'ring' ? ['ring1', 'ring2'] : [BASES[it.fam].slot];
export const modSum = (m: Mod[], k: Stat) => m.reduce((s, [a, v]) => s + (a === k ? v : 0), 0);
