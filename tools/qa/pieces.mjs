// Renders the sculpted interface metalwork (tools/sculpt/models/ui.ts) to transparent images in public/ui.
//   node tools/qa/pieces.mjs   (needs the dev server and a baked icons.bin)
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const T = mkdtempSync(join(tmpdir(), 'pieces-'));
const b = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(process.argv[2] ?? 'http://127.0.0.1:5173/dev/icons.html');
await p.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
mkdirSync('public/ui', { recursive: true });
const run = async (list, ppu, ext, q = 88) => {
  const r = await p.evaluate(([l, k]) => window.pieces(l, k), [list, ppu]);
  for (const [n, d] of Object.entries(r)) {
    const f = join(T, n + '.png');
    writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
    const out = 'public/ui/' + n.replace(/^ui_/, '') + '.' + ext;
    if (ext === 'webp')
      execFileSync('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-i',
        f,
        '-c:v',
        'libwebp',
        '-quality',
        String(q),
        '-compression_level',
        '6',
        out,
      ]);
    else writeFileSync(out, Buffer.from(d.split(',')[1], 'base64'));
  }
};
await run(
  {
    ui_shelf: [-3.32, -0.02, 3.32, 1.52],
    ui_vial: [-0.64, -0.02, 0.64, 2.06],
    ui_frame: [-1.6, -1.6, 1.6, 1.6],
    ui_rule: [-2.12, -0.2, 2.12, 0.2],
    ui_close: [-0.28, -0.28, 0.28, 0.28],
    ui_key: [-0.21, -0.17, 0.21, 0.17],
  },
  200,
  'webp',
);
const C = {
  cur_hand: [-0.05, -1.2, 1.2, 0.05],
  cur_sword: [-0.05, -1.2, 1.2, 0.05],
  cur_spade: [-0.05, -1.2, 1.2, 0.05],
  cur_talk: [-0.05, -0.62, 0.62, 0.05],
};
for (const [n, r] of Object.entries(C)) await run({ [n]: r }, 40 / (r[2] - r[0]), 'png');
await b.close();
console.log('pieces done');
