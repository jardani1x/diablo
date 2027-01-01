// Bakes every model in models/*.ts (in parallel, cached by source) and packs them into one compressed binary.
//   npx tsx tools/sculpt/build.ts [--only regex] [--force regex] [--out dir] [--nopack]
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { availableParallelism } from 'node:os';
import { Sculpt } from './sdf.ts';
import type { BakedMesh } from './mesh.ts';
import type { Raw } from './kit.ts';
import { P } from './palette.ts';
type Make = () => Sculpt | Raw;
const BAKE_V = 9;
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const cache = join(root, 'node_modules/.cache/sculpt');
mkdirSync(cache, { recursive: true });
/** Faces for the dialogue and class screens: the same sculpts, baked again at half the cell size around the head. */
const FACES: Record<string, [number, number, number]> = {
  boss_marrow: [0.6, 0.6, 0.6],
  boss_cantor: [0.8, 0.7, 0.8],
  boss_aurel: [0.6, 0.6, 0.6],
  boss_sexton: [0.6, 0.6, 0.6],
  mon_watchbow: [0.42, 0.45, 0.4],
  mon_watchpike: [0.42, 0.45, 0.4],
  mon_watchcandle: [0.42, 0.45, 0.4],
};
const face = (n: string, fn: Make): Make => {
  const g = () => {
    const s = fn() as Sculpt;
    const [w, d, u] = FACES[n];
    const h = s.bones.find(b => b.name === 'head')!.pos;
    s.clip = [
      [h[0] - w, h[1] - d, h[2] - w],
      [h[0] + w, h[1] + u + 0.2, h[2] + w],
    ];
    s.cell *= 0.5;
    s.tris = 26000;
    s.fine = 0.3;
    return s;
  };
  (g as any).deps = 'face2' + fn.toString() + ((fn as any).deps ?? '') + FACES[n];
  return g;
};
export async function registry(): Promise<Map<string, Make>> {
  const M = new Map<string, Make>();
  for (const f of readdirSync(join(here, 'models')).sort()) {
    if (!f.endsWith('.ts') || f === 'proto.ts') continue;
    const m = await import(pathToFileURL(join(here, 'models', f)).href);
    for (const [k, fn] of Object.entries(m.MODELS as Record<string, Make>)) M.set(k, fn);
  }
  const folk = readFileSync(join(here, 'models', 'folk.ts'), 'utf8')
      .split('\n')
      .slice(0, 12)
      .join(''),
    shared = ['armour.ts', 'arsenal.ts'].map(f => readFileSync(join(here, f), 'utf8')).join('');
  for (const [n, fn] of M)
    if (/^(hero|npc)_|^(wpn|gear)_[a-z]+[0-4]$/.test(n))
      (fn as any).deps =
        ((fn as any).deps ?? '') +
        (n.startsWith('npc_') ? folk : '') +
        (/^(hero|npc)_/.test(n) ? shared.slice(0, shared.indexOf('// Every weapon')) : shared);
  for (const n of Object.keys(FACES)) M.set('face_' + n, face(n, M.get(n)!));
  for (const n of [...M.keys()]) if (n.startsWith('gear_')) M.delete(n);
  // armour only ever appears as a picture: see pictures.ts
  return M;
}
const keyOf = (n: string, fn: Make) =>
  join(
    cache,
    n +
      '-' +
      createHash('sha1')
        .update(BAKE_V + n + fn.toString() + ((fn as any).deps ?? ''))
        .digest('hex')
        .slice(0, 12) +
      '.json',
  );
const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i < 0 ? undefined : process.argv[i + 1];
};
async function worker() {
  const { bake } = await import('./mesh.ts');
  const M = await registry();
  process.on('message', async (n: string | null) => {
    if (n === null) process.exit(0);
    {
      const t = Date.now();
      try {
        const s = M.get(n!)!();
        s.name = n!;
        if (s instanceof Sculpt) {
          const fl = s.prims.filter(p => p.op === 'add' && p.m === P.flame && typeof p.b === 'string');
          if (fl.length)
            s.meta.flames = fl.map(p => [
              s.bones.length ? p.b : '',
              ...p.s.c.map(x => +x.toFixed(3)),
              +p.s.r.toFixed(3),
            ]);
        }
        const m = s instanceof Sculpt ? await bake(s) : s.build();
        const b = (a: ArrayBufferView | null) =>
          a ? Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64') : null;
        writeFileSync(
          keyOf(n!, M.get(n!)!),
          JSON.stringify({
            ...m,
            pos: b(m.pos),
            nrm: b(m.nrm),
            col: b(m.col),
            par: b(m.par),
            kind: b(m.kind ?? null),
            skinI: b(m.skinI),
            skinW: b(m.skinW),
            index: b(m.index),
          }),
        );
        process.send!({ n, v: m.vcount, t: m.index.length / 3, ms: Date.now() - t });
      } catch (e) {
        process.send!({ n: n!, err: String((e as Error).stack).slice(0, 400) });
      }
    }
  });
  process.send!({ ready: true });
}
/** Trees, rocks and grass come from Blender (tools/blender/plants.py) and are only packed here. They take the place of a sculpt with the same name. */
const grownDir = join(root, 'tools/blender/grown');
const GROWN = new Set(
  existsSync(grownDir)
    ? readdirSync(grownDir)
        .filter(f => f.endsWith('.json.gz'))
        .map(f => f.slice(0, -8))
    : [],
);
export function load(file: string): BakedMesh {
  const raw = readFileSync(file);
  const j = JSON.parse((file.endsWith('.gz') ? gunzipSync(raw) : raw).toString());
  const u8 = (s: string) => new Uint8Array(Buffer.from(s, 'base64'));
  const f = (s: string) => new Float32Array(u8(s).buffer);
  return {
    ...j,
    pos: f(j.pos),
    nrm: f(j.nrm),
    col: u8(j.col),
    par: u8(j.par),
    kind: j.kind && u8(j.kind),
    skinI: j.skinI && u8(j.skinI),
    skinW: j.skinW && u8(j.skinW),
    index: new Uint32Array(u8(j.index).buffer),
  };
}
/** People made in tools/blender/people come in a pack of their own; the sculpts they replaced are left out of figures.bin (the handheld version still uses them). */
function replaced(): Set<string> {
  const f = join(root, 'public/pack/people.bin');
  if (!existsSync(f)) return new Set();
  const b = gunzipSync(readFileSync(f));
  return new Set(JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()).map((m: { name: string }) => m.name));
}
// ---- packing: quantise, delta, split into byte planes, gzip. Decoder lives in src/render/pack.ts
class Out {
  parts: Uint8Array[] = [];
  n = 0;
  push(a: Uint8Array) {
    this.parts.push(a);
    this.n += a.length;
  }
}
const zz = (x: number) => (x << 1) ^ (x >> 31);
export function delta16(a: ArrayLike<number>, stride: number, out: { push(a: Uint8Array): void }) {
  const n = a.length / stride;
  const lo = new Uint8Array(a.length),
    hi = new Uint8Array(a.length);
  for (let c = 0; c < stride; c++) {
    let p = 0;
    for (let i = 0; i < n; i++) {
      const q = a[i * stride + c];
      let d = (q - p) & 0xffff;
      if (d > 32767) d -= 65536;
      p = q;
      const z = zz(d) & 0xffff;
      lo[c * n + i] = z & 255;
      hi[c * n + i] = z >> 8;
    }
  }
  out.push(lo);
  out.push(hi);
}
function delta8(a: ArrayLike<number>, stride: number, out: Out) {
  const n = a.length / stride;
  const o = new Uint8Array(a.length);
  for (let c = 0; c < stride; c++) {
    let p = 0;
    for (let i = 0; i < n; i++) {
      const q = a[i * stride + c];
      o[c * n + i] = (q - p) & 255;
      p = q;
    }
  }
  out.push(o);
}
const oct = (x: number, y: number, z: number): [number, number] => {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let a = x / s,
    b = y / s;
  if (z < 0) {
    const t = a;
    a = (1 - Math.abs(b)) * (t >= 0 ? 1 : -1);
    b = (1 - Math.abs(t)) * (b >= 0 ? 1 : -1);
  }
  return [Math.round(a * 127) & 255, Math.round(b * 127) & 255];
};
export function pack(list: BakedMesh[], digits = 4): Buffer {
  const out = new Out();
  const dir = list.map(m => {
    const n = m.vcount,
      ext = [0, 1, 2].map(k => Math.max(1e-6, m.max[k] - m.min[k]));
    const q = new Uint16Array(n * 3);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) q[i * 3 + k] = Math.round(((m.pos[i * 3 + k] - m.min[k]) / ext[k]) * 65535);
    const o = new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) o.set(oct(m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]), i * 2);
    delta16(m.index, 1, out);
    delta16(q, 3, out);
    delta8(o, 2, out);
    delta8(m.col, 4, out);
    delta8(m.par, 4, out);
    delta8(m.kind ?? new Uint8Array(n), 1, out);
    if (m.uv) delta16(m.uv, 2, out);
    if (m.skinI) {
      delta8(m.skinI, 4, out);
      delta8(m.skinW!, 4, out);
    }
    if (m.shade) delta16(m.shade, 1, out);
    const r4 = (a: number[]) => a.map(x => +x.toFixed(digits));
    return {
      name: m.name,
      v: n,
      i: m.index.length,
      min: r4(m.min),
      max: r4(m.max),
      skin: !!m.skinI,
      ...(m.uv && { uv: true }),
      ...(m.shade && { shade: m.shade.length }),
      bones: m.bones.map(b => ({ name: b.name, parent: b.parent, pos: r4(b.pos), rot: r4(b.rot as number[]) })),
      sockets: m.sockets,
      meta: m.meta,
    };
  });
  const h = Buffer.from(JSON.stringify(dir));
  const head = Buffer.alloc(8);
  head.writeUInt32LE(0x47525653, 0);
  head.writeUInt32LE(h.length, 4);
  return gzipSync(Buffer.concat([head, h, ...out.parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength))]), {
    level: 9,
  });
}
if (process.argv[2] === '--worker') await worker();
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const M = await registry();
  const only = arg('--only') && new RegExp(arg('--only')!),
    force = arg('--force') && new RegExp(arg('--force')!);
  const todo = [...M.keys()].filter(
    n => !GROWN.has(n) && (!only || only.test(n)) && ((force && force.test(n)) || !existsSync(keyOf(n, M.get(n)!))),
  );
  const J = Math.min(4, availableParallelism(), todo.length);
  const t0 = Date.now();
  let bad = 0;
  const big = (n: string) => (/^boss_/.test(n) ? 2 : /^(hero|npc)_/.test(n) ? 1 : 0);
  todo.sort((a, b) => big(b) - big(a));
  let at = 0;
  await Promise.all(
    Array.from(
      { length: J },
      () =>
        new Promise<void>(res => {
          const c = fork(fileURLToPath(import.meta.url), ['--worker'], { execArgv: process.execArgv });
          c.on('message', (m: any) => {
            if (m.err) {
              bad++;
              console.log('FAIL', m.n, m.err);
            } else if (m.n) {
              if (process.argv.includes('-v') || m.ms > 5000)
                console.log(
                  m.n.padEnd(20),
                  String(m.v).padStart(6),
                  'v',
                  String(m.t).padStart(6),
                  't',
                  String(m.ms).padStart(6),
                  'ms',
                );
            }
            c.send((at < todo.length ? todo[at++] : null) as string);
          });
          c.on('exit', () => res());
        }),
    ),
  );
  if (!process.argv.includes('--nopack')) {
    const list = [...new Set([...M.keys(), ...GROWN])]
      .map(n => (GROWN.has(n) ? join(grownDir, n + '.json.gz') : keyOf(n, M.get(n)!)))
      .filter(f => existsSync(f))
      .map(load);
    const fig = (n: string) => /^(hero|mon|boss|npc)_/.test(n);
    const dir = arg('--out') ?? join(root, 'public/pack');
    mkdirSync(dir, { recursive: true });
    const ico = (n: string) => /^face_|^ui_|^cur_/.test(n);
    const tmp = join(root, 'node_modules/.cache/icons');
    mkdirSync(tmp, { recursive: true });
    const NEW = replaced();
    for (const [f, l] of [
      ['figures', list.filter(m => fig(m.name) && !NEW.has(m.name))],
      ['world', list.filter(m => !fig(m.name) && !ico(m.name))],
      ['icons', list.filter(m => /^(ui|cur)_/.test(m.name))],
      ['faces', list.filter(m => m.name.startsWith('face_'))],
    ] as const) {
      const b = pack(l);
      writeFileSync(join(f === 'icons' || f === 'faces' ? tmp : dir, f + '.bin'), b);
      console.log(f, l.length, 'models', (b.length / 1e6).toFixed(2), 'MB');
    }
    if (!arg('--out')) await (await import('./thin.ts')).thin();
  }
  console.log(todo.length, 'baked in', ((Date.now() - t0) / 1000).toFixed(0) + 's', bad ? bad + ' FAILED' : '');
  process.exit(bad ? 1 : 0);
}
