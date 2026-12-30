// Drives the real page. node tools/qa/game.mjs <script.mjs> [outdir] [WxH] [touch]
// The script exports default async ({page, shot, js, click, key, wait, frames}) => {}
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
let pw;
try {
  pw = createRequire(import.meta.url)('playwright');
} catch {
  pw = createRequire('/usr/lib/node_modules/')('playwright');
}
const [, , script, out = '.', size = '1280x720', mode = ''] = process.argv;
const [w, h] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const b = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const touch = mode.includes('touch');
const ctx = await b.newContext({
  viewport: { width: w, height: h },
  deviceScaleFactor: +(process.env.DPR ?? 1),
  hasTouch: touch,
  isMobile: touch,
});
const page = await ctx.newPage();
const log = [];
page.on('console', m => {
  if (m.type() === 'error' || m.type() === 'warning') log.push(m.type() + ': ' + m.text().slice(0, 400));
});
page.on('pageerror', e => log.push('PAGEERROR ' + (e.stack ?? e.message).slice(0, 900)));
const t0 = Date.now();
const url = process.env.URL_ ?? 'http://127.0.0.1:5173/';
await page.goto(url, { waitUntil: 'commit' });
const js = (f, a) => page.evaluate(f, a);
const wait = ms => page.waitForTimeout(ms);
const api = {
  page,
  js,
  wait,
  w,
  h,
  log,
  shot: async (n, o = {}) => {
    await page.screenshot({ path: path.join(out, n + '.png'), ...o });
    console.log('shot', n, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  },
  ready: () => page.waitForFunction(() => window.velnias && !document.getElementById('boot'), null, { timeout: 40000 }),
  key: k => page.keyboard.press(k),
  click: s => page.click(s, { timeout: 8000 }),
  /** Let n frames be drawn. */
  frames: n =>
    js(
      n =>
        new Promise(r => {
          let i = 0;
          const f = () => (++i > n ? r() : requestAnimationFrame(f));
          f();
        }),
      n,
    ),
  /** Run the simulation without drawing. */
  sim: s =>
    js(s => {
      const g = window.velnias.g;
      for (let i = 0; i < s * 60; i++) g.step();
    }, s),
};
try {
  await (await import(pathToFileURL(path.resolve(script)).href)).default(api);
} catch (e) {
  console.log('SCRIPT', e.message.slice(0, 1200));
  await page.screenshot({ path: path.join(out, 'failed.png') }).catch(() => {});
}
if (log.length) console.log([...new Set(log)].slice(0, 14).join('\n'));
await b.close();
