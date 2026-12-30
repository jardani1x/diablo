// Portraits of the monsters with headless Chromium, then the heroes, the townsfolk and every item with the slow renderer: node tools/qa/icons.mjs [url]
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const { chromium } = pw;
const T = mkdtempSync(join(tmpdir(), 'icons-'));
import { execFileSync } from 'node:child_process';
const url = process.argv[2] ?? 'http://127.0.0.1:5173/dev/icons.html';
const b = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
mkdirSync('public/ui', { recursive: true });
mkdirSync('src/ui', { recursive: true });
const run = async (fn, args, out) => {
  const p = await b.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 400)));
  await p.goto(url);
  await p.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
  const map = await p.evaluate(([f, a]) => window[f](...a), [fn, args]);
  const png = await p.evaluate(() => window.png);
  writeFileSync(join(T, out + '.png'), Buffer.from(png.split(',')[1], 'base64'));
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    join(T, out + '.png'),
    '-c:v',
    'libwebp',
    '-quality',
    '84',
    '-compression_level',
    '6',
    'public/ui/' + out + '.webp',
  ]);
  writeFileSync('src/ui/' + out + '.json', JSON.stringify(map));
  await p.close();
  return map.w + 'x' + map.h;
};
console.log(await run('faces', [220], 'faces'));
await b.close();
for (const w of ['faces', 'items']) execFileSync('npx', ['tsx', 'tools/sculpt/pictures.ts', w], { stdio: 'inherit' });
