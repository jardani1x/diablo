// The licences of what others made and this game carries with it, word for word as their packages have them. Only fetched when somebody wants to read one.
import three from '../../node_modules/three/LICENSE?raw';
import supabase from '../../node_modules/@supabase/supabase-js/LICENSE?raw';
import phoenix from '../../node_modules/@supabase/phoenix/LICENSE.md?raw';
import iceberg from '../../node_modules/iceberg-js/LICENSE?raw';
import tslib from '../../node_modules/tslib/LICENSE.txt?raw';
import grenze from '../../node_modules/@fontsource/grenze-gotisch/LICENSE?raw';
import jolt from '../../tools/physics/LICENSE-jolt.txt?raw';
import musl from '../../tools/physics/LICENSE-musl.txt?raw';
import fell from '../../node_modules/@fontsource/im-fell-english/LICENSE?raw';

/** The package of the Fell types signs for its maker with the name of the company that hands it out. The types themselves say whose they are. */
const FELL =
  '\u00a9 2007 Igino Marini (www.iginomarini.com)\nWith Reserved Font Names IM FELL English Roman, IM FELL English Italic, IM FELL English SC\n';

/** They are broken into lines of eighty letters. On a phone that makes a long line and a stump, so a line that was only full runs on into the next. */
const flow = (t: string) =>
  t
    .replace(/([^\n]{46,})\n(?=[^\s\-\d])/g, '$1 ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export const LICENCES: Record<string, string> = Object.fromEntries(
  Object.entries({
    three,
    jolt: `${jolt}\n\nmusl, the part of it that reckons sines and roots\n\n${musl}`,
    supabase: [
      supabase,
      `phoenix\n\n${phoenix.replace(/^#+ */gm, '')}`,
      `iceberg-js\n\n${iceberg}`,
      `tslib\n\n${tslib}`,
    ]
      .map(t => t.trim())
      .join('\n\n\n'),
    grenze,
    fell: FELL + fell.replace(/^Google Inc\.\s*/, '\n'),
  }).map(([k, t]) => [k, flow(t)]),
);
