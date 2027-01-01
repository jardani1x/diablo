import type { MobSkill, Proj, Unit } from './types';
import type { World } from './world';

type Shot = Partial<Proj> & { a: number; speed: number; art: string; dmg: Proj['dmg'] };
/** Several shots let go at once. However near you stand, one volley lands on you once: the rest go by. */
export function fan(w: World, u: Unit, n: number, shot: (i: number) => Shot) {
  const got = new Set<number>();
  for (let i = 0; i < n; i++)
    w.shoot(u, {
      ...shot(i),
      onHit: (_w, _p, t) => {
        if (got.has(t.id)) return 'handled' as unknown as boolean;
        got.add(t.id);
      },
    });
}
/**
 * Something that sweeps round: whoever it has just gone over is left alone until it comes round again, so an arm of it
 * counts once whether you stand by the hub or out at the rim. Kept with the one who swings it, because the hero carries
 * his own data from place to place and every place starts its own clock.
 */
export function passed(w: World, u: Unit, t: Unit, gap: number): boolean {
  const got: Record<number, number> = (u.data.passed ??= {});
  if ((got[t.id] ?? -9) > w.time - gap) return true;
  got[t.id] = w.time;
  return false;
}
/** Shorthand builders for monster skills. */
export const melee = (
  id: string,
  range: number,
  arc: number,
  time: number,
  hit: number,
  mult = 1,
  o: Partial<MobSkill> & { hitO?: any } = {},
): MobSkill => ({
  id,
  cd: 0,
  range,
  time,
  hit,
  anim: 'attack',
  ...o,
  fire: (w, u) => {
    w.arc(u, range + 0.35, arc, w.weapon(u, mult), { melee: true, ...(o.hitO ?? {}) });
    w.emit('swing', { u: u.id });
  },
});
export const bolt = (
  id: string,
  range: number,
  cd: number,
  time: number,
  hit: number,
  art: string,
  speed: number,
  mult: number,
  elem: any,
  o: Partial<MobSkill> & { n?: number; spread?: number; hitO?: any; proj?: any } = {},
): MobSkill => ({
  id,
  cd,
  range,
  time,
  hit,
  anim: 'cast',
  ...o,
  fire: (w, u, aim) => {
    const n = o.n ?? 1,
      sp = o.spread ?? 0.16;
    fan(w, u, n, i => ({
      a: aim.a + (i - (n - 1) / 2) * sp,
      speed,
      art,
      dmg: { [elem]: w.weapon(u, mult).phys ?? 0 },
      opts: { spell: elem !== 'phys', ...(o.hitO ?? {}) },
      life: 2,
      ...(o.proj ?? {}),
    }));
    w.emit('shoot', { u: u.id, art });
  },
});
/** Delayed circle on the ground. */
export function slam(
  w: World,
  u: Unit,
  x: number,
  y: number,
  r: number,
  delay: number,
  dmg: any,
  o: any = {},
  fx = 'slam',
) {
  w.warn(x, y, r, delay, { c: o.c ?? 'phys' });
  w.zone({
    owner: u,
    x,
    y,
    r,
    dur: 0.05,
    delay,
    tick: 9,
    art: 'none',
    onTick: (w, z) => {
      w.fx(fx, z.x, z.y, { r, e: o.e });
      w.emit('shake', { a: (0.12 * r) / 3, x: z.x, y: z.y });
      w.circle(u, z.x, z.y, r, dmg, { heavy: true, ...o });
    },
  });
}
