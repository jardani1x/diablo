import type { ExitInst, Level } from './level';
import { ZONES } from '../data/zones';

/** Which doorway an exit is drawn as, and how far it is set back into whatever stands behind it. */
export function exitDoor(
  L: Level,
  e: ExitInst,
): { model: 'stairs1' | 'descent1' | 'waygate'; back: number; hidden: boolean } {
  const z = ZONES[L.id],
    to = ZONES[e.to];
  const rooms = z ? z.kind === 'rooms' : L.style !== 'cave' && L.style !== 'mine';
  const cave = L.style === 'cave' || L.style === 'mine';
  const inside = !to || to.kind === 'rooms' || to.style === 'cave' || to.style === 'mine';
  const model = (rooms || cave) && (e.back || !inside) ? 'stairs1' : inside ? 'descent1' : 'waygate';
  const mid = !!L.arena && !rooms && Math.hypot(L.arena.x - e.x, L.arena.y - e.y) < 3;
  return { model, back: rooms ? 1.12 : 0, hidden: mid };
}
/** How far out the round stone that marks a passage reaches. */
export const STONE = 1.2;
/** Where that stone lies: under a gate, and before the first step wherever there are steps. */
export function doorstone(L: Level, e: ExitInst): { x: number; y: number } {
  const d = exitDoor(L, e),
    out = d.model === 'waygate' ? 0 : d.back ? 1 : 2.1;
  return { x: e.x + Math.sin(e.a) * out, y: e.y + Math.cos(e.a) * out };
}
/** Solid parts of the doorways, as circles. */
export function doorSolids(L: Level): [number, number, number][] {
  const o: [number, number, number][] = [];
  for (const e of L.exits) {
    const d = exitDoor(L, e);
    if (d.hidden || d.back) continue;
    const s = Math.sin(e.a),
      c = Math.cos(e.a);
    if (d.model === 'waygate') for (const k of [-1.85, 1.85]) o.push([e.x + c * k, e.y - s * k, 0.5]);
    else o.push([e.x - s * 2, e.y - c * 2, 1.35]);
  }
  return o;
}
