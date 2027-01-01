import { SKILLS, TREE_NAMES } from '../data/skills';
import { type Mod, modText } from '../sim/stats';

export const skillName = (id: string) => SKILLS[id]?.name ?? id;
/** Mod text with the class's own words for its three trees. */
export function say(m: Mod, cls: string): string {
  const t = /^skT([012])$/.exec(m[0]);
  if (t) return `${m[1] >= 0 ? '+' : ''}${Math.round(m[1])} to ${TREE_NAMES[cls][+t[1]]}`;
  return modText(m, skillName);
}
