import type { SpawnInst } from './level';

/**
 * How gently the first Night begins. All through Act I there are `few` fewer of them and each hits `soft` less hard;
 * from there it wears off, and by the last cellar of Act II it is gone. The later Nights know nothing of it.
 */
export const EASE = { few: 0.2, soft: 0.2, full: 7, gone: 14 };

/** So many metres round the way in, a pack counts as so many times its size when it is asked who goes. */
const PORCH = 45,
  BYGATE = 3;

/** How much of it is left in a place of this level: 1 is all of it. */
export const ease = (lvl: number, night: number) =>
  night ? 0 : Math.max(0, Math.min(1, (EASE.gone - lvl) / (EASE.gone - EASE.full)));

/**
 * Sends some of a level's monsters home: `k` of the whole, out of the ordinary ones. Those by the way in go first, for a
 * beginner used to die twenty metres from the gate with a dozen on him; after that the largest packs grow smaller.
 * Whoever leads a pack stays, nobody is left alone who had company, and the set pieces keep their cast. It uses no dice,
 * so the place is the same place. `worth` is what an ordinary one left has to be worth for the place to teach and pay
 * what it did before: whoever learns less on the way is only met by a harder second act.
 */
export function thin(
  spawns: SpawnInst[],
  k: number,
  entry: { x: number; y: number },
): { spawns: SpawnInst[]; worth: number } {
  const all = spawns.filter(s => !s.def.startsWith('npc:'));
  if (k <= 0 || !all.length) return { spawns, worth: 1 };
  const packs = new Map<number, SpawnInst[]>();
  for (const s of all) if (!s.scene && s.rank === 0) packs.set(s.group, [...(packs.get(s.group) ?? []), s]);
  const led = new Set(all.filter(s => s.rank > 0).map(s => s.group));
  const out = new Set<SpawnInst>();
  let owed = Math.round(all.length * k);
  // one at a time: eight at once is what a beginner has no answer to
  const left = [...packs].map(([g, l]) => ({
    g,
    l: [...l],
    k: Math.hypot(l[0].x - entry.x, l[0].y - entry.y) < PORCH ? BYGATE : 1,
  }));
  while (owed > 0) {
    let big: (typeof left)[0] | null = null;
    for (const q of left)
      if (q.l.length > (led.has(q.g) ? 1 : 2) && (!big || q.l.length * q.k > big.l.length * big.k)) big = q;
    if (!big) break;
    out.add(big.l.pop()!);
    owed--;
  }
  const plain = all.filter(s => s.rank === 0).length;
  return { spawns: spawns.filter(s => !out.has(s)), worth: out.size ? plain / (plain - out.size) : 1 };
}

/**
 * Whoever keeps falling in one place is let through a little: from the `from`th death there, whatever lives there hits
 * `first` per cent less hard, `step` more with every other, and never more than `most`. It is said on the grave and
 * shown among the blessings, it ends as soon as they stand somewhere deeper, and only the first Night knows it.
 */
export const MERCY = { from: 2, first: 10, step: 5, most: 30 };
export const mercy = (falls: number) =>
  falls < MERCY.from ? 0 : Math.min(MERCY.most, MERCY.first + (falls - MERCY.from) * MERCY.step);
