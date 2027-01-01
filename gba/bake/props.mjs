// Draws the things that open, break or are picked up. node gba/bake/props.mjs <outdir>
import { openBake } from './browser.mjs'; import fs from 'node:fs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const A = Math.PI / 4;
const P = [['chest', 'chest1', A, 1], ['chesto', 'chest1o', A, 1], ['urn', 'urn1', 0.3, 1.1], ['shrine', 'shrine1', A, 0.9], ['mound', 'digmound', A, 0.9], ['moundo', 'digmoundo', A, 0.9], ['nail', 'wpn_spade', A, 1], ['bone', 'proj_bone', A, 1], ['gib', 'gib_meat', A, 1.2]];
const { b, p } = await openBake(); const f = { w: 64, h: 64, ax: 32, ay: 46 }; const bufs = [];
for (const [, m, a, s] of P) bufs.push(Buffer.from(await p.evaluate(q => window.bake.prop(...q), [m, a, s, f]), 'base64'));
fs.writeFileSync(out + '/props.rgba', Buffer.concat(bufs)); fs.writeFileSync(out + '/props.json', JSON.stringify({ ...f, frames: P.map(q => [0, q[0], 0]) })); await b.close();
