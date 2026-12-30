import type { Aim, Dmg, SkillDef, Unit } from '../../sim/types';
import type { World } from '../../sim/world';
import { ELEMS } from '../../sim/stats';
import { facing, dirX, dirY, clamp, TAU } from '../../core/math';

/** Growth per rank. Character level adds the rest (see `byLevel`), so spreading points around stays playable. */
export const grow = (a: number, l: number) => a * (1 + 0.4 * (l - 1) + 0.016 * (l - 1) * (l - 1));
export const lin = (a: number, b: number) => (l: number) => a + b * (l - 1);
export const cost =
  (a: number, b = 0.35) =>
  (l: number) =>
    Math.round((a + b * (l - 1)) * 10) / 10;
export const hard = (u: Unit | null, id: string): number => (u?.owner ?? u)?.data.char?.skills?.[id] ?? 0;
export function synergy(u: Unit | null, s: SkillDef): number {
  let p = 0;
  if (s.syn) for (const [id, v] of s.syn) p += hard(u, id) * v;
  return 1 + p / 100;
}
/** Full damage packet for a skill at a level: weapon part, spell part, synergies, caster stats. */
export function sd(w: World, u: Unit, s: SkillDef, l: number, k = 1): Dmg {
  const syn = synergy(u, s) * k;
  let d: Dmg = {};
  if (s.wd) d = w.weapon(u, s.wd(l) * syn, s.conv);
  if (s.dmg) {
    const q = w.spell(u, s.dmg(l, u), syn);
    for (const e of ELEMS) if (q[e]) d[e] = (d[e] ?? 0) + q[e]!;
  }
  return d;
}
export const scale = (d: Dmg, k: number): Dmg => {
  const o: Dmg = {};
  for (const e of ELEMS) if (d[e]) o[e] = d[e]! * k;
  return o;
};
export const total = (d: Dmg) => ELEMS.reduce((s, e) => s + (d[e] ?? 0), 0);
export const reach = (u: Unit) => (u.data.reach ?? 1.1) + u.st.range * 0.1;
/** Clamp an aim point to a maximum range and to visible floor. */
export function spotAt(w: World, u: Unit, aim: Aim, max: number) {
  let dx = aim.x - u.x,
    dy = aim.y - u.y;
  const d = Math.hypot(dx, dy);
  if (d > max) {
    dx *= max / d;
    dy *= max / d;
  }
  let x = u.x + dx,
    y = u.y + dy;
  for (let i = 0; i < 8 && (w.level.solidAt(x, y) || !w.sees(u.x, u.y, x, y)); i++) {
    x = u.x + (dx *= 0.82);
    y = u.y + (dy *= 0.82);
  }
  return { x, y };
}
export const area = (u: Unit, r: number) => r * (1 + u.st.area / 200);
export const durn = (u: Unit, t: number) => t * (1 + u.st.dur / 100);
export { facing, dirX, dirY, clamp, TAU };
export const pct = (v: number) => `${Math.round(v)}%`;
export const sec = (v: number) => `${v.toFixed(1)}s`;
export const num = (v: number) => String(Math.round(v));
