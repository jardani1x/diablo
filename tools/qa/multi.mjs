// usage: node tools/qa/multi.mjs <url> <outdir> <w> <h> "name=js expression" "name=js expression" ...   one page load, many screenshots
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const [url, out, w, h, ...shots] = process.argv.slice(2);
const b = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const p = await b.newPage({ viewport: { width: +w, height: +h } });
let errs = 0;
p.on('console', m => {
  const t = m.text();
  if (m.type() === 'debug' || /GL Driver Message|GPU stall/.test(t)) return;
  if (errs++ < 14) console.log('[page]', m.type(), t.slice(0, 900));
});
p.on('pageerror', e => {
  if (errs++ < 14) console.log('[pageerror]', e.message, (e.stack ?? '').split('\n').slice(1, 4).join(' | '));
});
await p.goto(url);
await p.waitForFunction('window.ready===true', null, { timeout: 90000 });
for (const s of shots) {
  const i = s.indexOf('=');
  const n = s.slice(0, i),
    js = s.slice(i + 1);
  const t = Date.now();
  let r;
  try {
    r = await p.evaluate(js);
  } catch (e) {
    r = String(e).slice(0, 600);
  }
  console.log(n, Date.now() - t + 'ms', JSON.stringify(r)?.slice(0, 700));
  await p.screenshot({ path: `${out}/${n}.png` });
}
await b.close();
