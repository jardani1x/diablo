import type { NpcId } from './quests';

/** Something the player found out, kept in the journal. Found once; read as often as they like. */
export interface Clue { title: string; text: string; act: 1 | 2 | 3; /** Where it was found, as a zone id. */ zone?: string; /** Who said it, if somebody did. */ who?: NpcId }
export const CLUES: Record<string, Clue> = {};
