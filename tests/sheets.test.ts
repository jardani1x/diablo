import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Every part of the interface has a stylesheet of its own, and all of them end up in one. A rule that opens with a bare
 * name (`.what { … }`) then reaches whoever else uses that name: the card about the two hands once hid the choice of finger
 * in the bag and crumpled the comparison. A name used by several files may be styled bare only in ui.css, or if it is here.
 */
const SHARED = new Set([
  'loot.css both', // two cards under one another, in the bag and in the comparison
  'loot.css card', // what is known of a thing, wherever it is shown
  'loot.css example', // the drawn example in the bag and in the box
  'loot.css halves', // two pages taking turns, in the bag and in the box
  'loot.css sumline', // what a bargain comes to, in the bag and in the box
  'loot.css gone', // only its list, and only the comparison has one
  'title.css verb', // a large button with a word under it, on the title and by the grave
  'hud.css hand', // only what hangs in the lantern, and the card about the hands has no lantern
]);
const DIR = new URL('../src/ui/', import.meta.url),
  files = readdirSync(DIR),
  read = (f: string) => readFileSync(new URL(f, DIR), 'utf8');

/** Which files build something with that name: h('div.what.on'), new Lantern('.hand'). */
function builders() {
  const by = new Map<string, Set<string>>();
  for (const f of files.filter(f => f.endsWith('.ts')))
    for (const m of read(f).matchAll(/(?:h(?:<\w+>)?|new \w+)\('(\w*(?:[.#][\w-]+)+)'/g))
      for (const c of m[1].matchAll(/\.([\w-]+)/g)) (by.get(c[1]) ?? by.set(c[1], new Set()).get(c[1])!).add(f);
  return by;
}
/** The names a sheet styles bare: rules that open with one class and nothing in front of it to say whose it is. */
function bare(css: string) {
  const out = new Set<string>();
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g))
    for (const s of m[1].split(/,(?![^()]*\))/)) {
      const q = /^\s*\.([\w-]+)(?=[\s:>+~[]|$)/.exec(s);
      if (q) out.add(q[1]);
    }
  return out;
}

describe('names in the stylesheets', () => {
  it('no part dresses another by accident', () => {
    const by = builders(),
      clash: string[] = [];
    for (const f of files.filter(f => f.endsWith('.css') && f !== 'ui.css'))
      for (const c of bare(read(f)))
        if ((by.get(c)?.size ?? 0) > 1 && !SHARED.has(`${f} ${c}`))
          clash.push(`${f} styles .${c}, which ${[...by.get(c)!].join(' and ')} use`);
    expect(clash).toEqual([]);
  });
});
