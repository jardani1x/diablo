import type { Unit, HitOpts } from '../sim/types';
import type { World } from '../sim/world';
import { fan } from '../sim/mobkit';
/** Omens: what makes an elite worth crossing the field for, or running from. */
export interface OmenDef {
  id: string;
  name: string;
  adj: string;
  min: number;
  tint: [number, number, number];
  mods?: [any, number][];
  hp?: number;
}
export const OMENS: OmenDef[] = [
  {
    id: 'quick',
    name: 'Quickened',
    adj: 'Quick',
    min: 1,
    tint: [0.9, 0.85, 0.5],
    mods: [
      ['ms', 32],
      ['ias', 30],
    ],
  },
  {
    id: 'stone',
    name: 'Stoneflesh',
    adj: 'Stone',
    min: 1,
    tint: [0.45, 0.45, 0.5],
    mods: [
      ['drPct', 38],
      ['stagRes', 80],
    ],
  },
  { id: 'cinder', name: 'Cinder-hearted', adj: 'Burning', min: 3, tint: [1, 0.35, 0.08] },
  { id: 'rime', name: 'Rimebound', adj: 'Frozen', min: 4, tint: [0.35, 0.65, 1] },
  { id: 'storm', name: 'Storm-called', adj: 'Crackling', min: 5, tint: [0.75, 0.75, 1] },
  { id: 'leech', name: 'Bloodfast', adj: 'Red', min: 3, tint: [0.7, 0.05, 0.08], mods: [['lifeRegenPct', 1.2]] },
  { id: 'flicker', name: 'Flickering', adj: 'Flickering', min: 6, tint: [0.55, 0.3, 0.9] },
  { id: 'swarm', name: 'Many', adj: 'Hollow', min: 7, tint: [0.6, 0.7, 0.4] },
  { id: 'dread', name: 'Dreadful', adj: 'Dread', min: 8, tint: [0.25, 0.15, 0.3] },
  { id: 'mirror', name: 'Thorned', adj: 'Thorned', min: 8, tint: [0.3, 0.5, 0.2] },
  { id: 'huge', name: 'Overfed', adj: 'Great', min: 2, tint: [0.7, 0.55, 0.45], hp: 1.6 },
  { id: 'plague', name: 'Plague-warm', adj: 'Rotten', min: 5, tint: [0.45, 0.65, 0.15] },
];
/**
 * What may not come together, and why. An elite may be hard in any one way; there must always be another way left to
 * deal with it. So never two that take away the same answer, and never more than two that take away the floor.
 */
export const RIVALS: { ids: string[]; most: number; why: string }[] = [
  {
    ids: ['quick', 'rime', 'flicker'],
    most: 1,
    why: 'getting away: faster than you, or you slower, or suddenly beside you',
  },
  {
    ids: ['stone', 'leech', 'huge'],
    most: 1,
    why: 'wearing it down: less gets in, or it heals, or there is more of it',
  },
  { ids: ['mirror', 'dread'], most: 1, why: 'standing up to it: your blows come back, or your arm goes weak near it' },
  {
    ids: ['cinder', 'storm', 'plague', 'swarm'],
    most: 2,
    why: 'a place to stand: fire, sparks, filth or small ones all over the floor',
  },
];
/** True if one and the same elite may carry all of these. */
export const together = (ids: string[]): boolean =>
  RIVALS.every(r => ids.filter(i => r.ids.includes(i)).length <= r.most);
/** The first n of a shuffled lot that can go together. */
export function lot(pool: OmenDef[], n: number): OmenDef[] {
  const got: OmenDef[] = [];
  for (const o of pool) if (got.length < n && together([...got.map(q => q.id), o.id])) got.push(o);
  return got;
}
export const OMEN = Object.fromEntries(OMENS.map(o => [o.id, o])) as Record<string, OmenDef>;
/** Thorns stand out for a while and lie flat for a while. Only what is struck while they are out comes back, and no one blow costs more than this share of a life. */
export const THORNS = { turn: 4.6, out: 2.2, share: 0.22, most: 0.12 };
/** How far into its turn it is, in seconds: below THORNS.out they are out. */
export const thornTurn = (u: Unit, t: number) => (t + u.id * 1.3) % THORNS.turn;
export const barbed = (u: Unit, t: number) => !!u.omens?.includes('mirror') && thornTurn(u, t) < THORNS.out;
/** What a blow struck by hand gets back for its trouble. */
export const pricks = (u: Unit, by: Unit, dmg: number, t: number) =>
  barbed(u, t) ? Math.min(dmg * THORNS.share, by.maxHp * THORNS.most) : 0;
const el = (u: Unit) => (u.wdmg[0] + u.wdmg[1]) / 2;
export function onOmenHit(w: World, u: Unit, t: Unit, dmg: number, o: HitOpts) {
  if (o.dot || o.proc) return;
  const O = u.omens!;
  if (O.includes('cinder')) {
    w.hit(u, t, { fire: el(u) * 0.35 }, { proc: true, quiet: true });
    w.burn(u, t, el(u) * 0.6, 3);
  }
  if (O.includes('rime')) w.hit(u, t, { cold: el(u) * 0.35 }, { proc: true, quiet: true, chill: 2.5 });
  if (O.includes('storm')) w.hit(u, t, { light: el(u) * 0.4 }, { proc: true, quiet: true });
  if (O.includes('leech')) w.heal(u, dmg * 1.5);
  if (O.includes('plague')) w.poison(u, t, el(u) * 1.2, 4);
}
export function onOmenDeath(w: World, u: Unit) {
  const O = u.omens!;
  const d = el(u);
  if (O.includes('cinder')) {
    w.warn(u.x, u.y, 2.8, 1.25, { c: 'fire' });
    w.zone({
      owner: u,
      x: u.x,
      y: u.y,
      r: 2.8,
      dur: 0.1,
      delay: 1.25,
      tick: 9,
      art: 'none',
      team: 1,
      onTick: (w, z) => {
        w.fx('blast', z.x, z.y, { r: 2.8, e: 'fire' });
        w.circle(u, z.x, z.y, 2.8, { fire: d * 2.2 }, { spell: true });
      },
    });
  }
  if (O.includes('rime')) {
    w.fx('nova', u.x, u.y, { r: 4, e: 'cold' });
    fan(w, u, 10, i => ({
      x: u.x,
      y: u.y,
      a: i * 0.628,
      speed: 6,
      art: 'iceshard',
      dmg: { cold: d * 0.8 },
      opts: { spell: true, chill: 2.5 },
      life: 0.8,
    }));
  }
  if (O.includes('swarm')) {
    for (let i = 0; i < 4; i++) {
      const m = w.summon(u, u.def, u.x + Math.cos(i * 1.57), u.y + Math.sin(i * 1.57), {
        hp: u.maxHp * 0.09,
        dmg: d * 0.5,
        scale: u.scale * 0.6,
        key: 'spawnling',
      });
      if (m) {
        m.xpv = 0;
        m.owner = undefined;
        m.noCorpse = false;
      }
    }
  }
  if (O.includes('plague'))
    w.zone({
      owner: u,
      x: u.x,
      y: u.y,
      r: 2.6,
      dur: 6,
      tick: 0.5,
      art: 'poison',
      team: 1,
      dmg: { pois: d * 0.28 },
      opts: { dot: true, noCrit: true, quiet: true },
    });
}
export function tickOmen(w: World, u: Unit, dt: number) {
  if (!u.aggro) return;
  const O = u.omens!,
    D = u.data;
  D.omT = (D.omT ?? 2) - dt;
  if (D.omT > 0) return;
  D.omT = 1;
  const p = w.player;
  const d = Math.hypot(p.x - u.x, p.y - u.y);
  D.omN = (D.omN ?? 0) + 1;
  if (p.dead) return;
  if (O.includes('flicker') && D.omN % 4 === 0 && d < 12 && !u.act) {
    const a = w.rng.next() * 6.28;
    w.fx('blink', u.x, u.y);
    w.teleport(u, p.x + Math.cos(a) * 2.2, p.y + Math.sin(a) * 2.2);
    w.fx('blink', u.x, u.y);
  }
  if (O.includes('storm') && D.omN % 3 === 0 && d < 11) {
    w.fx('nova', u.x, u.y, { r: 1.5, e: 'light' });
    const o = w.rng.next();
    fan(w, u, 6, i => ({
      a: (i + o) * 1.047,
      x: u.x,
      y: u.y,
      speed: 5.5,
      art: 'spark',
      dmg: { light: el(u) * 0.7 },
      opts: { spell: true },
      life: 1.6,
    }));
  }
  if (O.includes('cinder') && d < 14)
    w.zone({
      owner: u,
      x: u.x,
      y: u.y,
      r: 0.9,
      dur: 3,
      tick: 0.5,
      art: 'fire',
      team: 1,
      dmg: { fire: el(u) * 0.3 },
      opts: { dot: true, noCrit: true, quiet: true },
    });
  if (O.includes('dread') && d < 6)
    w.buff(p, {
      id: 'dread',
      dur: 2,
      mods: [
        ['allPct', -18],
        ['armorPct', -25],
      ],
      debuff: true,
      name: 'Dread',
      icon: 'skull',
    });
}
const A = [
  'Marrow',
  'Grave',
  'Candle',
  'Ash',
  'Bell',
  'Rot',
  'Hollow',
  'Worm',
  'Gutter',
  'Pall',
  'Soot',
  'Crow',
  'Knell',
  'Tallow',
  'Bone',
  'Shroud',
  'Cinder',
  'Thorn',
];
const B = [
  'bite',
  'mouth',
  'hand',
  'eye',
  'song',
  'jaw',
  'heel',
  'tooth',
  'gut',
  'ribs',
  'wick',
  'maw',
  'skin',
  'lung',
  'throat',
  'knuckle',
];
const C = [
  'the Patient',
  'the Unpaid',
  'the Early Riser',
  'Who Was Not Asked',
  'the Ninth Son',
  'the Widow\u2019s Second',
  'Twice-Buried',
  'of the Shallow End',
  'the Reasonable',
  'the Damp',
  'Who Heard It First',
  'the Lightly Missed',
  'the Overdue',
  'of No Fixed Plot',
  'the Still Hungry',
];
export function omenName(r: { pick<T>(a: readonly T[]): T; chance(p: number): boolean }) {
  return r.pick(A) + r.pick(B) + (r.chance(0.6) ? ' ' + r.pick(C) : '');
}
