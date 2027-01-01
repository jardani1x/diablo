import { LOOPS, TAKES } from './bank';
import { PEOPLE } from './voice';
/** The few facts about the sounds that the page itself needs. */
const keys = new Map<string, string[]>();
export const TAKES_OF = (id: string): string[] => {
  let k = keys.get(id);
  if (!k) keys.set(id, (k = Array.from({ length: TAKES[id] ?? 0 }, (_, i) => `s:${id}:${i}`)));
  return k;
};
export const LOOPED = LOOPS;
export const BEARS = (who: string) => who in PEOPLE;
