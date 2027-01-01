import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { asked, AIR, knowsFx, knowsShot } from '../src/audio/cues';
import { make } from '../src/audio/make';
import { TAKES_OF } from '../src/audio/names';
import { samples } from '../src/audio/music';
import { PLACES } from '../src/audio/score';
import { MONSTERS } from '../src/data/monsters';
import { ZONES } from '../src/data/zones';

const src = (d: string): string =>
  readdirSync(d, { withFileTypes: true })
    .map(f => (f.isDirectory() ? src(`${d}/${f.name}`) : readFileSync(`${d}/${f.name}`, 'utf8')))
    .join('\n');
const game = src('src/sim') + src('src/data');
describe('sound', () => {
  it('has every sound its tables ask for', () => {
    for (const id of asked()) expect(TAKES_OF(id).length, id).toBeGreaterThan(0);
    for (const m of Object.values(MONSTERS))
      if (!m.snd.startsWith('boss')) expect(TAKES_OF(`v_${m.snd}_d`).length, m.snd).toBeGreaterThan(0);
  });
  it('knows every effect and missile the game makes', () => {
    for (const m of game.matchAll(/\bfx\('([a-z]+)'/g)) expect(knowsFx(m[1]), m[1]).toBe(true);
    for (const m of game.matchAll(/'shoot', \{ u: u\.id, art: '([a-z]+)'/g)) expect(knowsShot(m[1]), m[1]).toBe(true);
  });
  it('has air and music for every zone', () => {
    for (const z of Object.values(ZONES)) {
      expect(AIR[z.style], z.style).toBeTruthy();
      expect(PLACES[z.music], z.music).toBeTruthy();
    }
    for (const a of Object.values(AIR))
      for (const id of [a.bed, ...a.far.map(f => f[0])]) expect(TAKES_OF(id).length, id).toBeGreaterThan(0);
  });
  it('can make every note its music needs, cleanly', () => {
    for (const k of new Set(Object.keys(PLACES).flatMap(samples)))
      for (const o of make(k)) {
        let top = 0;
        for (const x of o) top = Math.max(top, Math.abs(x));
        expect(top, k).toBeGreaterThan(0.02);
        expect(top, k).toBeLessThan(0.99);
      }
  }, 30000);
  it('gives the same words the same voice', () => {
    const a = make('v:dunstan:Speak up.'),
      b = make('v:dunstan:Speak up.');
    expect(a[0].length).toBeGreaterThan(8000);
    expect(a[0]).toEqual(b[0]);
  });
});
