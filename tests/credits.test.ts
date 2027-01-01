import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LICENCES } from '../src/data/licences';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
/** The packages that end up in the game, and under which licence on the page each is found. */
const UNDER: Record<string, string> = {
  three: 'three',
  '@supabase/supabase-js': 'supabase',
  '@fontsource/grenze-gotisch': 'grenze',
  '@fontsource/im-fell-english': 'fell',
  '@fontsource/im-fell-english-sc': 'fell',
  // not a package: built by tools/physics/build.sh
  'falls.wasm': 'jolt',
};

describe('the credits', () => {
  it('name everything the game carries that others made', () => {
    const fonts = [...read('src/main.ts').matchAll(/@fontsource\/[a-z-]+/g)].map(m => m[0]);
    const all = new Set([
      ...Object.keys(JSON.parse(read('package.json')).dependencies).filter(d => !d.startsWith('@fontsource/')),
      ...fonts,
      ...readdirSync(new URL('../public/lib', import.meta.url)),
    ]);
    expect([...all].filter(p => !LICENCES[UNDER[p]])).toEqual([]);
    const page = read('src/ui/credits.ts');
    for (const k of Object.keys(LICENCES)) expect(page).toMatch(new RegExp(`'${k}',?\\s*\\]`));
  });

  it('give each licence whole, and to the right people', () => {
    for (const who of ['three.js authors']) expect(LICENCES.three).toContain(who);
    for (const who of ['2020 Supabase', '2025 Supabase', '2014 Chris McCord', 'Microsoft Corporation'])
      expect(LICENCES.supabase).toContain(who);
    for (const who of ['2021 Jorrit Rouwe', '2005-2020 Rich Felker']) expect(LICENCES.jolt).toContain(who);
    expect(LICENCES.grenze).toContain('The Grenze Gotisch Project Authors');
    expect(LICENCES.fell).toMatch(/^\u00a9 2007 Igino Marini/);
    expect(LICENCES.fell).not.toMatch(/^Google Inc/m);
    // letting the lines run on has lost no words
    const words = (t: string) => t.split(/\s+/).filter(Boolean);
    expect(words(LICENCES.three)).toEqual(words(read('node_modules/three/LICENSE')));
    expect(words(LICENCES.grenze)).toEqual(words(read('node_modules/@fontsource/grenze-gotisch/LICENSE')));
    for (const k of ['grenze', 'fell'])
      for (const part of ['PREAMBLE', 'DEFINITIONS', 'PERMISSION & CONDITIONS', 'TERMINATION', 'DISCLAIMER'])
        expect(LICENCES[k]).toContain(part);
  });
});
