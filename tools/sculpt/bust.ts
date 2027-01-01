// Fine meshes of heads and shoulders for the portraits taken in Blender (tools/blender/stills.py).
//   npx tsx tools/sculpt/bust.ts <folder> [names...]
import { fork } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Sculpt, V3 } from './sdf.ts';
import { bake } from './mesh.ts';
/** Half the height of the picture in metres, how far above the head's joint its middle lies, and how the camera stands. */
interface Face {
  half: number;
  dy: number;
  turn: number;
  el: number;
}
const F = (half: number, dy: number, turn = 24, el = 2): Face => ({ half, dy, turn, el });
export const FACES: Record<string, Face> = {
  npc_ysolde: F(0.24, 0.05),
  npc_dunstan: F(0.25, 0.06),
  npc_agnes: F(0.25, 0.05),
  npc_thimblerig: F(0.27, 0.075),
  npc_maud: F(0.25, 0.05),
  npc_pell: F(0.24, 0.05),
  hero_amazon: F(0.215, 0.085, 24, 0),
  hero_sorcerer: F(0.25, 0.055, 28),
  hero_barbarian: F(0.29, 0.1, 30),
  hero_paladin: F(0.28, 0.1, 30),
  hero_druid: F(0.335, 0.195, 28),
  hero_assassin: F(0.235, 0.08, 30),
  boss_marrow: F(0.5, 0.12),
  boss_cantor: F(0.62, 0.08),
  boss_aurel: F(0.6, 0.16),
  boss_sexton: F(0.55, 0.12),
  boss_sun: F(1.15, 0, 20, 4),
  mon_wolf: F(0.42, -0.02, 48, 6),
  mon_watchbow: F(0.24, 0.04),
  mon_watchpike: F(0.25, 0.04, -24),
  mon_watchcandle: F(0.25, 0.04, 14),
};
const here = dirname(fileURLToPath(import.meta.url));
async function one(n: string, dir: string) {
  let s: Sculpt | undefined;
  for (const f of readdirSync(join(here, 'models'))) {
    const m = (await import(pathToFileURL(join(here, 'models', f)).href)) as { MODELS?: Record<string, () => Sculpt> };
    if (m.MODELS?.[n]) {
      s = m.MODELS[n]();
      break;
    }
  }
  if (!s) throw new Error('no model ' + n);
  const f = FACES[n],
    h = (s.bones.find(b => b.name === 'head') ?? s.bones[s.bones.length - 1]).pos,
    at: V3 = [h[0], h[1] + f.dy, h[2]],
    R = f.half * 1.18;
  s.cell = f.half / 72;
  s.tris = 5e6;
  s.fine = 0;
  s.ground = false;
  s.bare = true;
  s.clip = [
    [at[0] - R * 1.15, at[1] - R * 1.05, at[2] - R * 1.2],
    [at[0] + R * 1.15, at[1] + R, at[2] + R * 1.2],
  ];
  const m = await bake(s),
    head = Buffer.from(JSON.stringify({ v: m.vcount, i: m.index.length, at, ...f, cut: at[1] - R * 1.05 }));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(head.length);
  const b = (a: Float32Array | Uint8Array | Uint32Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  writeFileSync(
    join(dir, n + '.bust'),
    Buffer.concat([len, head, b(m.pos), b(m.nrm), b(m.col), b(m.par), b(m.kind!), b(m.index)]),
  );
  return `${n} ${m.vcount} corners, head at ${h.map(x => x.toFixed(2))}`;
}
if (process.argv[2] === '--worker')
  process.on('message', async (m: { n: string; dir: string }) => {
    try {
      process.send!(await one(m.n, m.dir));
    } catch (e) {
      process.send!(`${m.n}: ${(e as Error).stack}`);
    }
  });
else {
  const [dir, ...only] = process.argv.slice(2),
    L = only.length ? only : Object.keys(FACES);
  mkdirSync(dir, { recursive: true });
  let k = 0;
  await Promise.all(
    [0, 1, 2, 3].map(
      () =>
        new Promise<void>(ok => {
          const c = fork(fileURLToPath(import.meta.url), ['--worker'], { execArgv: process.execArgv });
          const next = () => {
            if (k < L.length) c.send({ n: L[k++], dir });
            else {
              c.kill();
              ok();
            }
          };
          c.on('message', m => {
            console.log(m);
            next();
          });
          next();
        }),
    ),
  );
}
