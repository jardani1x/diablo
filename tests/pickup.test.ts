import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { INV_H, INV_W, newChar, place } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';
import { makeItem } from '../src/sim/loot';
import type { GroundItem } from '../src/sim/types';

const game = () => {
  const g = new Game(outfit(newChar('T', 'paladin'), new Rng(11)), { stash: [], gold: 0 }, 11);
  g.start();
  return g;
};
/** Put something on the ground exactly here, old enough to be picked up. */
const lay = (g: Game, o: Partial<GroundItem>, dx = 0.4) => {
  const it = { id: 900000 + g.w.items.length, x: g.u.x + dx, y: g.u.y, t: 1, ...o } as GroundItem;
  g.w.items.push(it);
  return it;
};
const run = (g: Game, n: number) => {
  const got = { gold: 0, phial: 0, item: 0, said: [] as string[] };
  for (let i = 0; i < n; i++) {
    g.step();
    for (const e of g.w.events.splice(0)) {
      if (e.t === 'gold') got.gold++;
      if (e.t === 'phial') got.phial++;
      if (e.t === 'pickup') got.item++;
    }
    for (const e of g.events.splice(0)) if (e.t === 'toast') got.said.push(e.s);
  }
  return got;
};
const copies = (g: Game, id: number) =>
  [
    ...g.ch.inv.map(p => p.it),
    ...Object.values(g.ch.gear),
    ...g.w.items.map(q => q.item),
    ...g.box().map(p => p.it),
    ...g.store.stash.map(p => p.it),
  ].filter(q => q?.id === id).length;

describe('one thing on the ground is one thing in the bag', () => {
  it('gold asked for by its label is paid once, however often it is asked for', () => {
    const g = game();
    const had = g.ch.gold,
      it = lay(g, { gold: 50 });
    for (let i = 0; i < 5; i++) g.interact({ k: 'item', id: it.id });
    expect(g.ch.gold).toBe(had + 50);
    run(g, 60);
    expect(g.ch.gold).toBe(had + 50);
    expect(g.w.items).toHaveLength(0);
  });
  it('gold asked for by name while it is also sliding towards you', () => {
    const g = game();
    const had = g.ch.gold,
      it = lay(g, { gold: 50 }, 1.6);
    g.ctl.i.thing = { k: 'item', id: it.id };
    const got = run(g, 90);
    expect(g.ch.gold).toBe(had + 50);
    expect(got.gold).toBe(1);
  });
  it('a phial nobody has room for stays where it is, and says why when it is asked for', () => {
    const g = game();
    g.ch.red = g.ctl.phialCap();
    const it = lay(g, { orb: 'life' });
    for (let i = 0; i < 4; i++) expect(g.pick(it)).toBe(false);
    const got = run(g, 120);
    expect(g.ch.red).toBe(g.ctl.phialCap());
    expect(g.w.items).toContain(it);
    expect(got.phial).toBe(0);
    expect(got.said.filter(s => /phial/i.test(s))).toHaveLength(1);
    g.ch.red--;
    run(g, 60);
    expect(g.ch.red).toBe(g.ctl.phialCap());
    expect(g.w.items).toHaveLength(0);
  });
  it('cannot be taken twice by holding on to what it was', () => {
    const g = game();
    const own = makeItem(new Rng(5), 3, { fam: 'axe', q: 1 }),
      it = lay(g, { item: own });
    expect(g.pick(it)).toBe(true);
    expect(g.pick(it)).toBe(false);
    expect(copies(g, own.id)).toBe(1);
    const coin = lay(g, { gold: 9 }),
      had = g.ch.gold;
    g.w.items.length = 0; // somebody else had it
    expect(g.pick(coin)).toBe(false);
    expect(g.ch.gold).toBe(had);
  });
  it('a click and the lantern reaching for the same thing in the same moment', () => {
    const g = game();
    g.gather = 'all';
    const own = makeItem(new Rng(5), 3, { fam: 'axe', q: 1 }),
      it = lay(g, { item: own }, 0.5);
    g.ctl.i.thing = { k: 'item', id: it.id };
    const got = run(g, 60);
    expect(got.item).toBe(1);
    expect(copies(g, own.id)).toBe(1);
  });
  it('with a full bag it stays in sight', () => {
    const g = game();
    while (place(g.ch.inv, INV_W, INV_H, makeItem(new Rng(9), 3, { fam: 'ring', q: 0 })));
    const own = makeItem(new Rng(5), 3, { fam: 'axe', q: 1 }),
      it = lay(g, { item: own });
    for (let i = 0; i < 3; i++) expect(g.pick(it)).toBe(false);
    g.gather = 'all';
    run(g, 60);
    expect(g.w.items).toContain(it);
    expect(copies(g, own.id)).toBe(1);
  });
  it('what you put down stays down until you ask for it, and putting it down twice does not make two', () => {
    const g = game();
    g.gather = 'all';
    const own = makeItem(new Rng(5), 3, { fam: 'axe', q: 1 });
    place(g.ch.inv, INV_W, INV_H, own);
    g.discard(own);
    g.discard(own);
    expect(g.w.items).toHaveLength(1);
    const got = run(g, 300);
    expect(got.item).toBe(0);
    expect(copies(g, own.id)).toBe(1);
    g.interact({ k: 'item', id: g.w.items[0].id });
    expect(copies(g, own.id)).toBe(1);
    expect(g.has(own)).toBe(true);
  });
  it('only what is in the bag can be put on', () => {
    const g = game();
    const own = makeItem(new Rng(5), 1, { fam: 'ring', q: 0 });
    place(g.ch.inv, INV_W, INV_H, own);
    expect(g.equip(own)).toBeNull();
    expect(g.equip(own)).not.toBeNull();
    expect(copies(g, own.id)).toBe(1);
  });
});
