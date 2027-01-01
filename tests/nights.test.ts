import { describe, expect, it } from 'vitest';
import { FIRST } from '../tools/bot/bot';
import { boss, pack } from '../tools/bot/nights';
import type { Elem } from '../src/sim/stats';

/**
 * Whatever has to be got past on the Last Night can be got past by every class, with what the shops sell, points
 * anybody has and nobody along. These are bot runs: they show that there is a way, not that it is a pleasant one.
 */
const WORST: Record<string, Elem[]> = {
  amazon: ['cold', 'pois'],
  sorcerer: ['fire', 'cold'],
  barbarian: ['cold', 'pois'],
  paladin: ['fire', 'light'],
  druid: ['cold', 'light'],
  assassin: ['fire', 'pois'],
};
describe('the Last Night', () => {
  for (const [cls, build] of Object.entries(FIRST))
    it(`${cls}: gets past a pack that minds neither ${WORST[cls].join(' nor ')}`, () => {
      const f = pack(build, 2, WORST[cls], 1, false, 4);
      expect(f.won, JSON.stringify(f)).toBe(true);
      expect(f.deaths).toBeLessThanOrEqual(2);
    }, 60000);
  // the two fights that go hardest on somebody at arm's length, by somebody who went to the shops for it first
  for (const def of ['cantorhollin', 'buriedsun'])
    for (const build of ['barbarian:axe', 'paladin:blade', 'amazon:spear'])
      it(`${build}: gets past ${def}`, () => {
        const f = [2, 3].map(seed => boss(build, 2, def, seed, false, true));
        expect(
          f.some(q => q.won),
          JSON.stringify(f),
        ).toBe(true);
      }, 60000);
});
