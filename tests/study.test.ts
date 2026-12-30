import { describe, expect, it, vi } from 'vitest';

/** Where everybody is and how they are, after a while in the lower Shaft. Ids count up for as long as the program runs, and creatures take their turns by them, so each go gets a fresh start. */
const after = async (watched: boolean) => {
  vi.resetModules();
  const { par } = await import('../tools/bot/par'),
    { Watch } = await import('../tools/bot/watch');
  const bot = par('barbarian:axe', 20, 3),
    g = bot.g;
  g.enter('shaft2', 'entry');
  const watch = watched ? new Watch(bot) : null;
  watch?.step(0);
  bot.onStep = () => watch?.step();
  bot.runZone('shaft2', { share: 1, maxT: 60 });
  return {
    seen: watch?.s,
    sum: g.w.units.map(u => [u.id, u.def, u.x, u.y, u.hp].join()),
    dice: g.w.rng.next(),
    hp: g.u.hp,
  };
};

describe('the onlooker', () => {
  it('changes nothing about the fight it watches', async () => {
    const a = await after(false),
      b = await after(true),
      c = await after(false);
    expect(c.sum).toEqual(a.sum);
    expect(b.sum).toEqual(a.sum);
    expect(b.dice).toBe(a.dice);
    expect(b.hp).toBe(a.hp);
    expect(b.seen!.alive).toBeGreaterThan(30);
    expect(Object.values(b.seen!.by).reduce((x, y) => x + y, 0)).toBeGreaterThan(0);
  }, 60000);
});
