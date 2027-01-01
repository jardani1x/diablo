// Lighter copies of every model, made from the finished packs with meshoptimizer:
//   npx tsx tools/sculpt/thin.ts          (build.ts runs it by itself; run it after tools/blender/people/pack.py)
// 1. Shadows. A shadow is drawn from the key light, some 2 to 4 cm to the dot, and does not care about colours or folds. Each model
//    gets a second, much shorter list of triangles over its own points, kept behind the rest of it in public/pack/*.bin.
// 2. Phones. Everybody is seen from the same distance, and there a person is some 190 dots tall: a dot is 9 mm. public/pack/s/*.bin
//    holds the same models, nowhere further off than about half a dot, with about half the triangles.
// How fine a shadow or a picture can be is in src/render/engine.ts (QUALITY) and src/render/stage.ts (CLOSER).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier, type SimplifierFlags } from 'meshoptimizer';
import { unpack } from '../../src/render/pack.ts';
import type { ModelData } from '../../src/render/meshes.ts';
import { delta16, pack } from './build.ts';
import type { BakedMesh } from './mesh.ts';

const PACKS = ['figures', 'people', 'world'];
const here = join(dirname(fileURLToPath(import.meta.url)), '../../public/pack');
/** Metres that a surface may move. What is held in a hand is thin: it would fold up. Grass throws no shadow. */
const NEAR = 0.006,
  SHADE = 0.015,
  SHADE_SMALL = 0.024,
  SLIM = 0.006;
/** A list this close to the whole is not worth its place in the file: the shadow is then drawn from everything. */
const WORTH = 0.6;
const slim = (n: string) => /^(wpn|proj|relic)_/.test(n),
  grass = (n: string) => /^(grass|fern|reeds|tuft|umbel|sprig)/.test(n);

/** The same surface with fewer triangles. Colour, slope, stuff, picture and bones count as distance too, so they stay where they were. */
function lighter(m: ModelData, error: number): Uint32Array {
  const n = m.vcount,
    weights = [0.012, 0.012, 0.012, 0.03, 0.03, 0.03, 0.02];
  if (m.uv) weights.push(0.6, 0.6);
  const at = weights.length,
    bones = m.skinI ? Math.min(m.bones.length, 32 - at) : 0;
  for (let i = 0; i < bones; i++) weights.push(0.02);
  const w = weights.length,
    a = new Float32Array(n * w);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) a[i * w + c] = m.nrm[i * 3 + c];
    for (let c = 0; c < 4; c++) a[i * w + 3 + c] = m.col[i * 4 + c] / 255;
    if (m.uv) for (let c = 0; c < 2; c++) a[i * w + 7 + c] = m.uv[i * 2 + c] / 65535;
    if (bones)
      for (let c = 0; c < 4; c++) {
        const b = m.skinI![i * 4 + c];
        if (b < bones) a[i * w + at + b] += m.skinW![i * 4 + c] / 255;
      }
  }
  const flags: SimplifierFlags[] = ['ErrorAbsolute', 'Prune'];
  return MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(m.index),
    new Float32Array(m.pos),
    3,
    a,
    w,
    weights,
    null,
    0,
    error,
    flags,
  )[0];
}
/** Only the shape of it, in an order the graphics card likes. */
function shade(m: { name: string; pos: ArrayLike<number>; index: ArrayLike<number> }, error: number): Uint32Array {
  if (grass(m.name)) return new Uint32Array();
  const [i] = MeshoptSimplifier.simplify(
    new Uint32Array(m.index),
    new Float32Array(m.pos),
    3,
    0,
    slim(m.name) ? SLIM : error,
    ['ErrorAbsolute', 'Permissive', 'Prune'],
  );
  if (i.length > m.index.length * WORTH) return new Uint32Array();
  const order = new Uint32Array(i),
    [remap] = MeshoptEncoder.reorderMesh(order, true, true),
    back = new Uint32Array(remap.length);
  remap.forEach((to, from) => {
    if (to !== 0xffffffff) back[to] = from;
  });
  return order.map(v => back[v]);
}
/** Without the points that no triangle uses any more. */
function compact(m: ModelData, index: Uint32Array): BakedMesh {
  const [remap, n] = MeshoptEncoder.reorderMesh(index, true, true);
  const take = <T extends Float32Array | Uint8Array | Uint16Array>(
    from: ArrayLike<number>,
    stride: number,
    to: T,
  ): T => {
    remap.forEach((r, i) => {
      if (r !== 0xffffffff) for (let c = 0; c < stride; c++) to[r * stride + c] = from[i * stride + c];
    });
    return to;
  };
  const u8 = (a: ArrayLike<number> | null | undefined, stride: number) =>
    a ? take(a, stride, new Uint8Array(n * stride)) : null;
  return {
    ...m,
    vcount: n,
    pos: take(m.pos, 3, new Float32Array(n * 3)),
    nrm: take(m.nrm, 3, new Float32Array(n * 3)),
    col: u8(m.col, 4)!,
    par: u8(m.par, 4)!,
    kind: u8(m.kind, 1)!,
    uv: m.uv ? take(m.uv, 2, new Uint16Array(n * 2)) : null,
    skinI: u8(m.skinI, 4),
    skinW: u8(m.skinW, 4),
    index,
  } as BakedMesh;
}
/** Adds the shadows to a pack and leaves every other byte of it as it is. */
function withShade(raw: Buffer, lists: Uint32Array[]): Buffer {
  const hl = raw.readUInt32LE(4),
    dir = JSON.parse(raw.subarray(8, 8 + hl).toString()),
    body: Uint8Array[] = [];
  let o = 8 + hl;
  dir.forEach((m: Record<string, any>, k: number) => {
    const len = m.i * 2 + m.v * (17 + (m.uv ? 4 : 0) + (m.skin ? 8 : 0));
    body.push(raw.subarray(o, o + len));
    o += len + (m.shade ?? 0) * 2;
    delete m.shade;
    if (lists[k].length) {
      m.shade = lists[k].length;
      delta16(lists[k], 1, body);
    }
  });
  if (o !== raw.length) throw new Error('the pack is not as long as it says');
  const head = Buffer.alloc(8),
    d = Buffer.from(JSON.stringify(dir));
  head.writeUInt32LE(0x47525653, 0);
  head.writeUInt32LE(d.length, 4);
  return gzipSync(Buffer.concat([head, d, ...body]), { level: 9 });
}
export async function thin() {
  await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
  mkdirSync(join(here, 's'), { recursive: true });
  for (const f of PACKS) {
    const raw = gunzipSync(readFileSync(join(here, f + '.bin'))),
      all = [...unpack(new Uint8Array(raw)).values()],
      n = { full: 0, shade: 0, small: 0, smallShade: 0 };
    const big = withShade(
        raw,
        all.map(m => {
          const s = shade(m, SHADE);
          n.full += m.index.length / 3;
          n.shade += s.length / 3;
          return s;
        }),
      ),
      small = pack(
        all.map(m => {
          const s = compact(m, lighter(m, NEAR));
          s.shade = shade(s, SHADE_SMALL);
          n.small += s.index.length / 3;
          n.smallShade += s.shade.length / 3;
          return s;
        }),
        6,
      );
    writeFileSync(join(here, f + '.bin'), big);
    writeFileSync(join(here, 's', f + '.bin'), small);
    const mb = (b: Buffer) => (b.length / 1e6).toFixed(2) + ' MB';
    console.log(
      `${f}: ${n.full} triangles, ${n.shade} for shadows, ${mb(big)}; on phones ${n.small}, ${n.smallShade} for shadows, ${mb(small)}`,
    );
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await thin();
