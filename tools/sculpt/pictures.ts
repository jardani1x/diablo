// Draws every item in the satchel and the portraits of the living, with portrait.ts, in several processes.
//   npx tsx tools/sculpt/pictures.ts items|faces [--only regex] [--sheet out.png] [--ss n]
// items -> public/ui/items.webp + src/ui/items.json; faces -> pasted over the people in public/ui/faces.webp (made first by tools/qa/icons.mjs)
import { fork, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { v, V3, rot, mul3, M3 } from './sdf.ts';
import { draw, FIRESIDE, Scene } from './portrait.ts';
interface Job {
  i: number;
  n: string;
  w: number;
  h: number;
  ss: number;
  face?: Face;
  pose?: [number, number, number];
  fill?: number;
}
interface Face {
  half: number;
  dy: number;
  turn: number;
  el: number;
}
const FACES: Record<string, Face> = {
  npc_ysolde: { half: 0.24, dy: 0.05, turn: 24, el: 2 },
  npc_dunstan: { half: 0.25, dy: 0.06, turn: 24, el: 2 },
  npc_agnes: { half: 0.25, dy: 0.05, turn: 24, el: 2 },
  npc_thimblerig: { half: 0.27, dy: 0.075, turn: 24, el: 2 },
  npc_maud: { half: 0.25, dy: 0.05, turn: 24, el: 2 },
  npc_pell: { half: 0.24, dy: 0.05, turn: 24, el: 2 },
  hero_amazon: { half: 0.215, dy: 0.085, turn: 24, el: 0 },
  hero_sorcerer: { half: 0.25, dy: 0.055, turn: 28, el: 2 },
  hero_barbarian: { half: 0.29, dy: 0.1, turn: 30, el: 2 },
  hero_paladin: { half: 0.28, dy: 0.1, turn: 30, el: 2 },
  hero_druid: { half: 0.335, dy: 0.195, turn: 28, el: 2 },
  hero_assassin: { half: 0.235, dy: 0.08, turn: 30, el: 2 },
};
/** How each thing lies in its square: turned, tipped and leaned. */
const POSE: Record<string, [number, number, number]> = {
  sword: [0, 28, -9],
  axe: [0, 22, -10],
  mace: [0, 24, -12],
  dagger: [0, 25, -16],
  wand: [0, 20, -14],
  spear: [0, 25, -4],
  great: [0, 18, -12],
  maul: [0, 26, -12],
  bow: [0, 66, -9],
  staff: [0, 20, -4],
  shield: [-6, -24, 0],
  quiver: [0, 20, 10],
  orb: [14, 20, 0],
  head: [8, -30, 0],
  robe: [4, -18, 0],
  mail: [4, -18, 0],
  plate: [6, -20, 0],
  hands: [6, -16, 180],
  belt: [10, -12, 0],
  feet: [18, -34, 0],
  neck: [0, -12, 0],
  ring: [4, -20, 0],
};
const T = (m: M3, p: V3): V3 => [
  m[0] * p[0] + m[3] * p[1] + m[6] * p[2],
  m[1] * p[0] + m[4] * p[1] + m[7] * p[2],
  m[2] * p[0] + m[5] * p[1] + m[8] * p[2],
];
/** Fit the camera round a sculpt seen in a pose: walk its shapes' skins and take the box of what is really there. */
function frame(s: any, M: M3, asp: number, fill: number): Pick<Scene, 'cam'> {
  const mn = [1e9, 1e9],
    mx = [-1e9, -1e9];
  let zc = 0,
    n = 0;
  const adds = s.prims.filter((p: any) => p.op === 'add');
  const lo: V3 = [1e9, 1e9, 1e9],
    hi: V3 = [-1e9, -1e9, -1e9];
  for (const p of adds)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p.s.c[i] - p.s.r);
      hi[i] = Math.max(hi[i], p.s.c[i] + p.s.r);
    }
  const N = 70,
    step = Math.max(...[0, 1, 2].map(i => hi[i] - lo[i])) / N;
  for (let x = lo[0]; x <= hi[0]; x += step)
    for (let y = lo[1]; y <= hi[1]; y += step) {
      let near = adds.filter((p: any) => Math.hypot(x - p.s.c[0], y - p.s.c[1]) < p.s.r + step);
      if (!near.length) continue;
      for (let z = lo[2]; z <= hi[2]; z += step) {
        const L = near.filter((p: any) => Math.abs(z - p.s.c[2]) < p.s.r + step);
        if (!L.length || s.dist(x, y, z, L) > step * 0.45) continue;
        const q: V3 = [M[0] * x + M[1] * y + M[2] * z, M[3] * x + M[4] * y + M[5] * z, M[6] * x + M[7] * y + M[8] * z];
        for (let i = 0; i < 2; i++) {
          mn[i] = Math.min(mn[i], q[i]);
          mx[i] = Math.max(mx[i], q[i]);
        }
        zc += q[2];
        n++;
      }
    }
  const c: V3 = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, zc / Math.max(1, n)],
    half = Math.max((mx[1] - mn[1]) / 2, (mx[0] - mn[0]) / 2 / asp) / fill;
  const R = 9;
  return { cam: { eye: T(M, [c[0], c[1], c[2] + R]), at: T(M, c), half, up: T(M, [0, 1, 0]) } };
}
/** A plain dark light for small things: one hard window, an ember, and an edge behind so that black iron still has an outline. */
const BENCH: typeof FIRESIDE = {
  lamps: [
    { dir: v.norm([-0.5, 0.7, 0.75]), c: [3.0, 2.95, 2.9], size: 0.2 },
    { dir: v.norm([0.9, -0.3, 0.35]), c: [0.85, 0.5, 0.27], size: 0.3, shadow: false },
    { dir: v.norm([0.7, 0.4, -0.55]), c: [1.6, 2.0, 2.7], size: 0.1, shadow: false },
  ],
  amb: [0.33, 0.36, 0.43],
  ground: [0.16, 0.14, 0.14],
  exposure: 1.0,
};
async function render(j: Job) {
  const { MODELS: H } = await import('./models/heroes.ts'),
    { MODELS: I } = await import('./models/items.ts'),
    { MODELS: N } = await import('./models/folk.ts');
  const s = ({ ...N, ...H, ...I } as any)[j.n]();
  if (j.face) {
    const h = s.bones.find((b: any) => b.name === 'head').pos as V3,
      f = j.face,
      a = (f.turn * Math.PI) / 180,
      e = (f.el * Math.PI) / 180,
      R = 3.2;
    const at: V3 = [h[0], h[1] + f.dy, h[2]];
    return draw(s, {
      ...FIRESIDE,
      cam: {
        at,
        eye: [at[0] - Math.sin(a) * R * Math.cos(e), at[1] + Math.sin(e) * R, at[2] + Math.cos(a) * Math.cos(e) * R],
        half: f.half,
      },
      w: j.w,
      h: j.h,
      ss: j.ss,
    }).rgba.map((x, i, r) => {
      if (i % 4 === 3) return x;
      const k = i - (i % 4),
        l = r[k] * 0.3 + r[k + 1] * 0.59 + r[k + 2] * 0.11,
        y = l + (x - l) * 0.8;
      return Math.min(1, Math.max(0, y * 1.04 - 0.02));
    });
  } // colours held back: this is a winter
  const [x, y, z] = j.pose!;
  const M = mul3(rot(0, 0, z), mul3(rot(x, 0, 0), rot(0, y, 0)));
  return draw(s, {
    ...BENCH,
    lamps: BENCH.lamps.map(l => ({ ...l, dir: T(M, l.dir) })),
    ...frame(s, M, j.w / j.h, j.fill ?? 0.92),
    w: j.w,
    h: j.h,
    ss: j.ss,
  }).rgba;
}
const me = fileURLToPath(import.meta.url),
  root = join(me, '../../..'),
  arg = (k: string) => {
    const i = process.argv.indexOf(k);
    return i < 0 ? undefined : process.argv[i + 1];
  };
if (process.argv[2] === '--worker')
  process.on('message', async (j: Job) => {
    try {
      const r = await render(j);
      process.send!({ i: j.i, b: Buffer.from(new Uint8Array(r.map(x => Math.round(x * 255)))).toString('base64') });
    } catch (e) {
      process.send!({ i: j.i, err: `${j.n}: ${(e as Error).stack}` });
    }
  });
else {
  const what = process.argv[2],
    only = arg('--only') ? new RegExp(arg('--only')!) : null,
    ss = +(arg('--ss') ?? 3),
    t0 = Date.now();
  let W = 0,
    H = 0;
  let list: (Job & { x: number; y: number; k: string })[] = [];
  const map: Record<string, number[]> = {};
  if (what === 'items') {
    const { BASES } = await import('../../src/data/items.ts');
    const px = 64;
    W = 1536;
    const all: { k: string; n: string; w: number; h: number; p: [number, number, number]; f: number }[] = [];
    for (const [f, b] of Object.entries(BASES))
      if (b.kind !== 'relic' && b.kind !== 'keep')
        for (let t = 0; t < 5; t++) {
          const wpn = b.kind !== 'armor' && b.kind !== 'jewel';
          all.push({
            k: f + t,
            n: (wpn ? 'wpn_' : 'gear_') + f + t,
            w: b.w,
            h: b.h,
            p: POSE[f],
            f: f === 'ring' || f === 'neck' ? 0.86 : 0.93,
          });
        }
    for (const r of ['tongue', 'finger', 'eye', 'rib', 'tooth', 'heart', 'skull'])
      all.push({ k: 'relic_' + r, n: 'relic_' + r, w: 1, h: 1, p: [8, -20, 0], f: 0.84 });
    for (const [k, h] of [
      ['keep1', 1],
      ['keep2', 2],
      ['keep3', 3],
      ['nail', 3],
    ] as [string, number][])
      all.push({ k, n: 'item_' + k, w: 1, h, p: h === 1 ? [0, -16, 0] : [0, 22, -8], f: 0.88 });
    for (const r of ['red', 'blue', 'gold'])
      all.push({ k: r, n: 'item_' + r, w: 1, h: 1, p: [r === 'gold' ? 38 : 8, -20, 0], f: 0.88 });
    all.sort((a, b) => b.h - a.h || b.w - a.w);
    let x = 0,
      y = 0,
      row = 0;
    for (const i of all) {
      const w = i.w * px,
        h = i.h * px;
      if (x + w > W) {
        x = 0;
        y += row;
        row = 0;
      }
      map[i.k] = [x, y, w, h];
      list.push({ i: 0, n: i.n, k: i.k, w, h, ss, pose: i.p, fill: i.f, x, y });
      x += w;
      row = Math.max(row, h);
    }
    H = y + row;
  } else {
    const j = JSON.parse(readFileSync(join(root, 'src/ui/faces.json'), 'utf8'));
    W = j.w;
    H = j.h;
    for (const [n, f] of Object.entries(FACES)) {
      const [x, y, w, h] = j.map[n];
      list.push({ i: 0, n, k: n, w, h, ss, face: f, x, y });
    }
  }
  if (only) list = list.filter(l => only.test(l.k));
  list.sort((a, b) => b.w * b.h - a.w * a.h);
  list.forEach((l, i) => (l.i = i));
  const res: Buffer[] = [];
  let k = 0;
  await Promise.all(
    [0, 1, 2, 3].map(
      () =>
        new Promise<void>(ok => {
          const c = fork(me, ['--worker'], { execArgv: process.execArgv });
          const next = () => {
            if (k < list.length) c.send(list[k++]);
            else {
              c.kill();
              ok();
            }
          };
          c.on('message', (m: any) => {
            if (m.err) console.log(m.err);
            else res[m.i] = Buffer.from(m.b, 'base64');
            next();
          });
          next();
        }),
    ),
  );
  const tmp = mkdtempSync(join(tmpdir(), 'pic-')),
    sheet = arg('--sheet'),
    out = Buffer.alloc(W * H * 4);
  if (what === 'faces' && !sheet) {
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      join(root, 'public/ui/faces.webp'),
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      join(tmp, 'old.raw'),
    ]);
    readFileSync(join(tmp, 'old.raw')).copy(out);
  }
  for (const l of list) {
    const b = res[l.i];
    if (b) for (let y = 0; y < l.h; y++) b.copy(out, (l.x + (l.y + y) * W) * 4, y * l.w * 4, (y + 1) * l.w * 4);
  }
  writeFileSync(join(tmp, 'new.raw'), out);
  const raw = [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    `${W}x${H}`,
    '-i',
    join(tmp, 'new.raw'),
  ];
  if (sheet) execFileSync('ffmpeg', [...raw, sheet]);
  else {
    execFileSync('ffmpeg', [
      ...raw,
      '-c:v',
      'libwebp',
      '-quality',
      '88',
      '-compression_level',
      '6',
      join(root, `public/ui/${what}.webp`),
    ]);
    if (what === 'items') writeFileSync(join(root, 'src/ui/items.json'), JSON.stringify({ map, w: W, h: H }));
  }
  console.log(`${list.length} pictures ${W}x${H} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
