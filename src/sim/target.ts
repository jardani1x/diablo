import { angDiff, facing } from '../core/math';
import { reach } from '../data/skills/util';
import { WALK_R } from './nav';
import type { Unit } from './types';
import type { World } from './world';

/**
 * Whom a skill is for when nobody was pointed at.
 *
 * With a thumb, a pad, or a skill key while the pointer is on empty ground, the hero turns by themself: standing still, to whoever is
 * nearest on any side; on the move, to whoever is in the way, and only then to somebody who can be struck without a step.
 */

/** Skills that carry the hero off. Somebody getting away does not want to land among those they are getting away from. */
export const AWAY = new Set(['vault', 'skip']);
/** Skills that take the hero with them. On the move these go where the thumb points: nobody running away is thrown back at who is after them. */
export const CARRIES = new Set([...AWAY, 'felldrop', 'moonrush', 'charge', 'shadowstep']);
/** Skills that are put down on a piece of ground. A mouse says exactly which, so they are never moved for it. */
export const PLACED = new Set([
  'blackrain',
  'vault',
  'strawsister',
  'felldrop',
  'corpsebriar',
  'strangleroot',
  'thunderwood',
  'executionbell',
  'candlewall',
  'fallennoon',
  'longwinter',
  'hush',
  'duskmantle',
  'firepot',
  'arclantern',
  'funeralcharge',
]);
/** Nobody further away than this is turned to unasked: on an upright phone they may not be on the screen. */
export const ROUND = 9;
/** Metres that a radian of turning counts for when standing: enough to stay with the one being fought, not to overlook one close behind. */
export const LEAN = 0.6;
/** Metres more than the straight line that somebody with a hand weapon is walked for, unasked. */
export const DETOUR = 3;

/** Whether it is only a few steps to where that one stands: round a gravestone, but not all the way round a fence. */
export function handy(w: World, u: Unit, t: Unit): boolean {
  const p = w.level.nav.path(u.x, u.y, t.x, t.y, Math.min(u.r, WALK_R), 400);
  if (!p) return false;
  let x = u.x,
    y = u.y,
    way = 0;
  for (const q of p) {
    way += Math.hypot(q.x - x, q.y - y);
    ({ x, y } = q);
  }
  return Math.hypot(t.x - x, t.y - y) < t.r + 0.8 && way < Math.hypot(t.x - u.x, t.y - u.y) + DETOUR;
}

/**
 * The likeliest enemy within r of u and within `cone` to either side of a. `lean`: what a radian of turning counts for, in metres.
 * `walk`: only somebody it is a few steps to.
 */
export function likeliest(
  w: World,
  u: Unit,
  a: number,
  r: number,
  cone: number,
  lean: number,
  walk = false,
): Unit | null {
  let best: Unit | null = null,
    least = Infinity;
  for (const t of w.active) {
    if (t.dead || t.team !== 1 || t.data.buried || t.data.dormant) continue;
    const d = Math.hypot(t.x - u.x, t.y - u.y) - t.r;
    if (d > r) continue;
    const turn = Math.abs(angDiff(a, facing(t.x - u.x, t.y - u.y)));
    if (turn > cone && d > 1.2) continue;
    const s = d + turn * lean;
    if (s < least && w.sees(u.x, u.y, t.x, t.y) && (!walk || d <= reach(u) || handy(w, u, t))) {
      least = s;
      best = t;
    }
  }
  return best;
}
