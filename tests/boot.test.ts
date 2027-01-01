import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { booter, type Steps, type Why } from '../src/boot';

/** A page that may or may not have WebGL 2, and may or may not have a connection. */
function page(o: Partial<{ gl: boolean; net: boolean; build: Error | null; show: Error | null }>) {
  const is = { gl: true, net: true, build: null as Error | null, show: null as Error | null, ...o };
  const n = { probe: 0, build: 0, once: 0, load: 0, show: 0, reload: 0 };
  const said: [Why, number][] = [];
  let again = () => {};
  const steps: Steps<object> = {
    probe: () => (n.probe++, is.gl),
    build: () => {
      n.build++;
      if (is.build) throw is.build;
      return {};
    },
    once: () => void n.once++,
    load: async () => {
      n.load++;
      if (!is.net) throw new Error('could not fetch world (503)');
    },
    show: async () => {
      n.show++;
      if (is.show) throw is.show;
    },
    fail: (why, tries, go) => {
      said.push([why, tries]);
      again = go;
    },
    reload: () => void n.reload++,
  };
  return { is, n, said, go: booter(steps), again: () => again() };
}
const settle = () => new Promise(r => setTimeout(r, 0));

describe('opening the game', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => void vi.restoreAllMocks());

  it('opens once when all is well, and cannot be opened twice', async () => {
    const p = page({});
    await Promise.all([p.go(), p.go()]);
    await p.go();
    expect(p.n).toEqual({ probe: 1, build: 1, once: 1, load: 1, show: 1, reload: 0 });
    expect(p.said).toEqual([]);
  });
  it('touches nothing that lasts while there is no WebGL 2, however often it is tried', async () => {
    const p = page({ gl: false });
    await p.go();
    for (let i = 0; i < 4; i++) {
      p.again();
      await settle();
    }
    expect(p.n).toMatchObject({ probe: 5, build: 0, once: 0, load: 0, show: 0 });
    expect(p.said.map(s => s[1])).toEqual([1, 2, 3, 4, 5]);
  });
  it('opens in the ordinary way when a later try finds WebGL 2, with one game and one set of listeners', async () => {
    const p = page({ gl: false });
    await p.go();
    p.again();
    await settle();
    p.is.gl = true;
    p.again();
    p.again(); // an impatient second press
    await settle();
    expect(p.n).toEqual({ probe: 3, build: 1, once: 1, load: 1, show: 1, reload: 0 });
  });
  it('tries another canvas when the first one is refused after all', async () => {
    const p = page({ build: new Error('Error creating WebGL context.') });
    await p.go();
    expect(p.said).toEqual([['webgl', 1]]);
    expect(p.n.once).toBe(0);
    p.is.build = null;
    p.again();
    await settle();
    expect(p.n).toMatchObject({ build: 2, once: 1, load: 1, show: 1 });
  });
  it('fetches again without a second game when a file did not come', async () => {
    const p = page({ net: false });
    await p.go();
    p.again();
    await settle();
    expect(p.said).toEqual([
      ['load', 1],
      ['load', 2],
    ]);
    p.is.net = true;
    p.again();
    await settle();
    expect(p.n).toEqual({ probe: 1, build: 1, once: 1, load: 3, show: 1, reload: 0 });
  });
  it('starts the page over when it cannot know what is still standing', async () => {
    for (const o of [{ build: new Error('x is not a function') }, { show: new Error('x is not a function') }]) {
      const p = page(o);
      await p.go();
      expect(p.said).toEqual([['odd', 1]]);
      p.again();
      await settle();
      expect(p.n).toMatchObject({ build: 1, reload: 1 });
    }
  });
});
