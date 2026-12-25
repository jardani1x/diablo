import { NPCS, NpcId, QUESTS } from './quests';

/** Something the player found out, kept in the journal. Found once; read as often as they like. */
export interface Clue { title: string; text: string; act: 1 | 2 | 3; /** Where it was found, as a zone id. */ zone?: string; /** Who said it, if somebody did. */ who?: NpcId }
export const CLUES: Record<string, Clue> = {};

/** What the people in town have said to this hero, oldest first, for the journal. Read off what is already known of a hero: whom they have met, and what they have promised and done. */
export function heard(ch: { said?: string[]; seenTips?: string[]; quests?: Record<string, { s: number }> }): { who: string; text: string }[] {
  const o: { who: string; text: string }[] = [];
  for (const n of Object.values(NPCS)) if (ch.seenTips?.includes('met:' + n.id)) for (const text of n.first) o.push({ who: n.name, text });
  for (const q of QUESTS) {
    const s = ch.quests?.[q.id]?.s ?? 0, who = NPCS[q.giver].name;
    if (s > 0) for (const text of q.offer) o.push({ who, text });
    if (s > 2) for (const text of q.thanks) o.push({ who, text });
  }
  return o;
}
