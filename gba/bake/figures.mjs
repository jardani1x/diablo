// Draws the people and creatures. node gba/bake/figures.mjs <outdir> [name,name] [dirs]
// Each creature becomes <name>.rgba (frames one after another) and <name>.json (what they are).
import { openBake } from './browser.mjs'; import fs from 'node:fs';
const [, , out, only, dirs] = process.argv; fs.mkdirSync(out, { recursive: true }); const figs = JSON.parse(fs.readFileSync(new URL('./figures.json', import.meta.url)));
const jobs = []; for (const id of only && only !== 'all' ? only.split(',') : Object.keys(figs)) for (const d of dirs ? dirs.split(',').map(Number) : figs[id].dirs ?? [0, 1, 2, 3, 4, 5, 6, 7]) jobs.push([id, d]);
const done = {}; const t0 = Date.now(); let k = 0;
await Promise.all([0, 1, 2].map(async () => { const { b, p } = await openBake(); while (k < jobs.length) { const [id, d] = jobs[k++]; (done[id] ??= {})[d] = await p.evaluate(([f, d]) => window.bake.figure(f, d), [figs[id], d]); } await b.close(); }));
for (const id in done) { const f = figs[id], frames = [], bufs = []; for (const d of Object.keys(done[id]).map(Number).sort((a, b) => a - b)) for (const [an, i, b] of done[id][d]) { frames.push([d, an, i]); bufs.push(Buffer.from(b, 'base64')); } fs.writeFileSync(`${out}/${id}.rgba`, Buffer.concat(bufs)); fs.writeFileSync(`${out}/${id}.json`, JSON.stringify({ w: f.w, h: f.h, ax: f.ax, ay: f.ay, frames })); }
console.log(jobs.length, 'turns', ((Date.now() - t0) / 1000).toFixed(1) + 's');
