// The browser game's own sounds, one file each, for the handheld. npx tsx gba/bake/sfx.ts <outdir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { NAMES, TAKES, render } from '../../src/audio/bank';
import { SR } from '../../src/audio/dsp';
import list from './sfx.json';
const out = process.argv[2]; mkdirSync(out, { recursive: true }); const missing = list.filter(([k]) => !NAMES.includes(k as string)); if (missing.length) { console.log('unknown', missing.join(' ')); console.log(NAMES.join(' ')); process.exit(1); }
for (const [k, n] of list as [string, number][]) for (let i = 0; i < Math.min(n, TAKES[k]); i++) { const c = render(k, i); const m = new Float32Array(c[0].length); for (const ch of c) for (let j = 0; j < m.length; j++) m[j] += ch[j] / c.length; writeFileSync(`${out}/${k}.${i}.f32`, Buffer.from(m.buffer)); }
console.log(SR);
