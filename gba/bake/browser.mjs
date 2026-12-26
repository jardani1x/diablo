// Opens the bake page in the installed Chromium. The dev server (npx vite --port 5173 --host 127.0.0.1) must be running.
import { createRequire } from 'node:module';
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire('/usr/lib/node_modules/')('playwright'); }
export async function openBake() {
  const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage();
  p.on('console', m => m.type() === 'error' && console.log('page:', m.text().slice(0, 500))); p.on('pageerror', x => console.log('page:', x.message.slice(0, 500)));
  await p.goto((process.env.URL_ ?? 'http://127.0.0.1:5173') + '/gba/bake/index.html'); await p.waitForFunction(() => window.bake?.ready, null, { timeout: 60000 }); return { b, p };
}
