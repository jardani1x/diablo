// usage: node tools/qa/shot.mjs <url> <out.png> [js expression to run] [w] [h]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const [url, out, js = '', w = '1280', h = '720'] = process.argv.slice(2);
const b = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', m => {
  if (m.type() !== 'debug') console.log('[page]', m.type(), m.text().slice(0, 1500));
});
p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto(url);
await p.waitForFunction('window.ready===true', null, { timeout: 90000 });
const t = Date.now();
if (js) console.log(JSON.stringify(await p.evaluate(js)));
console.log('eval ms', Date.now() - t);
await p.screenshot({ path: out });
await b.close();
