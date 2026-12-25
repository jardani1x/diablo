import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import type { ClassId } from '../src/data/classes';
import { SKILLS } from '../src/data/skills';
import { newChar, rankParts, skillRank } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { makeItem } from '../src/sim/loot';
import type { Stat } from '../src/sim/stats';

const begin = (cls: ClassId) => {
  const g = new Game(outfit(newChar('T', cls), new Rng(11)), { stash: [], gold: 0 }, 11);
  g.start();
  return g;
};

describe('the two parts of a rank', () => {
  it('keeps what was learned apart from what is worn', () => {
    const g = begin('sorcerer'), ch = g.ch;
    ch.skills.cinderbolt = 3;
    const tree = SKILLS.cinderbolt.tree;
    const ring = makeItem(new Rng(5), 10, { fam: 'ring', q: 1 })!;
    ring.mods = [['skAll', 1], [`skT${tree}` as Stat, 2]];
    ring.req = 1;
    expect(rankParts(ch, g.u.st, 'cinderbolt')).toEqual({ base: 3, gear: 0 });
    ch.gear.ring1 = ring;
    g.u.dirty = true;
    g.step();
    expect(rankParts(ch, g.u.st, 'cinderbolt')).toEqual({ base: 3, gear: 3 });
    // nothing learned, nothing lent; and the plain blow is always one
    expect(rankParts(ch, g.u.st, 'rimeshard')).toEqual({ base: 0, gear: 0 });
    expect(rankParts(ch, g.u.st, 'strike')).toEqual({ base: 1, gear: 0 });
    for (const id of ['cinderbolt', 'rimeshard', 'strike']) {
      const p = rankParts(ch, g.u.st, id);
      expect(p.base + p.gear).toBe(skillRank(ch, g.u.st, id));
    }
    delete ch.gear.ring1;
    g.u.dirty = true;
    g.step();
    expect(rankParts(ch, g.u.st, 'cinderbolt')).toEqual({ base: 3, gear: 0 });
  });
});
