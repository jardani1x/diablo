import type { ClassId } from '../data/classes';
import { CLASS_SKILLS, SKILLS } from '../data/skills';
import type { Elem } from './stats';
import type { SkillDef, Unit } from './types';

/**
 * What does not bite on whom, and what does instead. Force and radiance get through to everybody, and nothing minds
 * more than two of the other four; so there is always an answer, and it is always among a hero's own skills.
 */
export const MOST = 2;

/** What this creature does not feel at all. */
export const immune = (u: Unit): Elem[] => (u.data.imm as Elem[] | undefined) ?? [];

/** What a skill hurts with. A blow with the thing in your hand is force, whatever else rides on it. */
export function elemsOf(s: SkillDef | undefined): Elem[] {
  if (!s) return [];
  const o = new Set<Elem>();
  if (s.id === 'strike' || s.wd) o.add(s.conv ?? 'phys');
  const d = s.dmg?.(1, null) ?? {};
  for (const e of Object.keys(d) as Elem[]) if (d[e]) o.add(e);
  return [...o];
}
/** Whether this skill does anything to somebody who does not mind these. Skills that do no harm of their own are not in question. */
export const bites = (id: string, imm: Elem[]) => {
  const l = elemsOf(SKILLS[id]);
  return !l.length || l.some(e => !imm.includes(e));
};

/** A class's own ways past these immunities, cheapest first. */
export const answers = (cls: ClassId, imm: Elem[]): string[] =>
  CLASS_SKILLS[cls]
    .filter(s => !s.passive && !s.aura && elemsOf(s).length && bites(s.id, imm))
    .sort((a, b) => a.tier - b.tier)
    .map(s => s.id);
