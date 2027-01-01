// Draws the places. node gba/bake/maps.mjs <outdir> [zone,zone] [quick]
import { openBake } from './browser.mjs'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const [, , out, only, quick] = process.argv; fs.mkdirSync(out, { recursive: true });
const info = JSON.parse(execFileSync('npx', ['tsx', 'gba/bake/info.ts'], { maxBuffer: 1e8 }));
const ids = only && only !== 'all' ? only.split(',') : info.map(z => z.id); const N = 256;
const one = async ids => {
  const { b, p } = await openBake();
  for (const id of ids) {
    const t0 = Date.now(); const z = info.find(q => q.id === id); const [x0, y0, w, h] = z.frame; const Wp = w * 8, Hp = h * 8; await p.evaluate(id => window.bake.open(id), id);
    const col = Buffer.alloc(Wp * Hp * 3), dawn = Buffer.alloc(Wp * Hp * 3), dep = Buffer.alloc(Wp * Hp * 3); let n = 0;
    for (let y = 0; y < Hp; y += N) for (let x = 0; x < Wp; x += N) {
      if (!z.near(x, y)) continue; n++;
      for (const d of quick ? [false] : [false, true]) { const r = await p.evaluate(a => window.bake.patch(...a), [x0 * 8 + x + N / 2, y0 * 8 + y + N / 2, N, N, d]); const c = Buffer.from(r.col, 'base64'), q = Buffer.from(r.dep, 'base64'); for (let v = 0; v < N && y + v < Hp; v++) { const m = Math.min(N, Wp - x) * 3; c.copy(d ? dawn : col, ((y + v) * Wp + x) * 3, v * N * 3, v * N * 3 + m); if (!d) q.copy(dep, ((y + v) * Wp + x) * 3, v * N * 3, v * N * 3 + m); } }
    }
    fs.writeFileSync(`${out}/${id}.col`, col); fs.writeFileSync(`${out}/${id}.dawn`, dawn); fs.writeFileSync(`${out}/${id}.dep`, dep); console.log(id, Wp, Hp, n, 'patches', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  } await b.close();
};
for (const z of info) z.near = (x, y) => { const R = 300; for (const [u, v] of z.cells) if (Math.abs(u - z.frame[0] * 8 - x - N / 2) < R && Math.abs(v - z.frame[1] * 8 - y - N / 2) < R - 40) return true; return false; };
const lanes = [[], [], []]; ids.forEach((id, i) => lanes[i % 3].push(id)); await Promise.all(lanes.filter(l => l.length).map(one));
