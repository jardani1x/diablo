import * as X from './models/proto.ts';
import { bake } from './mesh.ts';
import { writeFileSync } from 'node:fs';
const out: any = {};
for (const [n, f] of Object.entries(X)) {
  const t = Date.now();
  const m = await bake((f as any)());
  console.log(
    n,
    'v',
    m.vcount,
    't',
    m.index.length / 3,
    Date.now() - t + 'ms',
    m.min.map(x => x.toFixed(2)),
    m.max.map(x => x.toFixed(2)),
  );
  out[m.name] = {
    ...m,
    pos: [...m.pos],
    nrm: [...m.nrm],
    col: [...m.col],
    par: [...m.par],
    skinI: m.skinI && [...m.skinI],
    skinW: m.skinW && [...m.skinW],
    index: [...m.index],
  };
}
writeFileSync(process.argv[2], JSON.stringify(out));
