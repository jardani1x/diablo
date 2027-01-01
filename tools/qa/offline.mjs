// Is it really on the device? Serves the build under a folder, opens it, pulls the plug, opens it again, plays; then a newer build.
//   npm run build && node tools/qa/offline.mjs [phone]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { start } from '../browser.mjs';
const heads = Object.fromEntries(
    [
      ...(existsSync('dist/_headers')
        ? readFileSync('dist/_headers', 'utf8')
        : ''
      ) /* the pages build carries its rules itself */
        .split('/assets/*')[0]
        .matchAll(/^  ([\w-]+): (.+)$/gm),
    ].map(m => [m[1], m[2]]),
  ),
  T = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.woff2': 'font/woff2',
    '.wasm': 'application/wasm',
  };
const phone = process.argv[2] === 'phone';
let plugged = true,
  newer = false,
  got = [];
const log = [];
const ok = (c, s) => {
  console.log((c ? 'ok    ' : 'WRONG ') + s);
  if (!c) process.exitCode = 1;
};
const srv = createServer((q, r) => {
  if (!plugged) return q.socket.destroy();
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p === '/play/index.html') {
    r.writeHead(308, { location: '/play/' });
    return r.end();
  }
  // as some hosts do
  const f = join('dist', p.replace(/^\/play\//, '') || 'index.html');
  got.push(p);
  if (!p.startsWith('/play/') || !existsSync(f) || !statSync(f).isFile()) {
    r.writeHead(404);
    return r.end();
  }
  let b = readFileSync(f);
  if (newer && p.endsWith('/sw.js'))
    b = Buffer.from(b.toString().replace(/"index\.html":"\w+"/, '"index.html":"aaaaaaaaaa"'));
  if (newer && p === '/play/') b = Buffer.from(b.toString().replace('<title>', '<title>Newer '));
  r.writeHead(200, { ...heads, 'content-type': T[extname(f)] ?? 'application/octet-stream' });
  r.end(b);
});
await new Promise(k => srv.listen(0, '127.0.0.1', k));
const url = `http://127.0.0.1:${srv.address().port}/play/`;
const b = await start(),
  c = await b.newContext({
    viewport: { width: 480, height: 300 },
    ...(phone && { hasTouch: true, isMobile: true, screen: { width: 480, height: 300 } }),
  });
const open = async () => {
  const p = await c.newPage();
  p.on('console', m => {
    if (m.type() === 'error' || /Content Security/.test(m.text())) log.push(m.text().slice(0, 300));
  });
  p.on('pageerror', e => log.push('! ' + e.message));
  await p.goto(url);
  await p.waitForFunction(() => window.velnias?.vigil?.on && !document.getElementById('boot'), null, {
    timeout: 60000,
  });
  await p.evaluate(() => {
    window.velnias.stopped = true;
  });
  return p;
};
try {
  let p = await open();
  await p.evaluate(() =>
    navigator.serviceWorker.ready.then(
      () =>
        new Promise(k => {
          const t = setInterval(() => navigator.serviceWorker.controller && (clearInterval(t), k()), 50);
        }),
    ),
  );
  ok(
    !log.length,
    'opens online, nothing refused by its own security policy' + (log.length ? ': ' + log.join(' | ') : ''),
  );
  await p.evaluate(
    stock =>
      new Promise(k => {
        navigator.serviceWorker.addEventListener('message', e => e.data?.stocked && k());
        navigator.serviceWorker.controller.postMessage({ stock });
      }),
    phone ? 'small' : 'large',
  );
  const kept = await p.evaluate(async () => {
    const c = await caches.open('velnias');
    let n = 0,
      s = 0;
    const models = [];
    for (const r of await c.keys()) {
      n++;
      s += (await (await c.match(r)).blob()).size;
      if (r.url.includes('/pack/')) models.push(r.url.replace(/.*\/pack\/|\?.*/g, ''));
    }
    return { n, mb: (s / 1e6).toFixed(1), models };
  });
  console.log(`      kept on the device: ${kept.n} files, ${kept.mb} MB`);
  ok(
    kept.models.length === 3 && kept.models.every(m => m.startsWith('s/') === phone),
    'of the models only the size it uses: ' + kept.models.join(' '),
  );
  await p.close();
  plugged = false;
  got = [];
  log.length = 0;
  p = await open();
  ok(true, 'opens with the network cut');
  await p.evaluate(() => {
    const v = window.velnias;
    v.stopped = false;
    v.title.show('pick');
  });
  await p.waitForTimeout(500);
  const bad = await p.evaluate(
    async tex => {
      const o = [];
      for (const f of [`${tex}basalt.webp`, `${tex}heath_n.webp`, 'ui/faces.webp']) {
        const r = await fetch('./' + f).catch(() => null);
        if (!r?.ok) o.push(f);
      }
      return o;
    },
    phone ? 'tex/s/' : 'tex/',
  );
  ok(!bad.length, 'later places are there too' + (bad.length ? ', but not ' + bad : ''));
  // what lets the dead fall: compiled, so the security policy must allow it
  const falls = await p.evaluate(async () => {
    const s = window.velnias.stage;
    s.adapt = () => {};
    s.setTier('medium');
    for (const t = Date.now(); Date.now() - t < 15000 && !s.falls; await new Promise(k => setTimeout(k, 100))) {
      s.time = Math.max(s.time, 10);
      s.wake();
    }
    return !!s.falls;
  });
  ok(falls, 'and the dead can fall');
  const left = log.filter(l => !/online\.json|ERR_/.test(l));
  ok(!left.length, 'and nothing complains' + (left.length ? ': ' + left.join(' | ') : ''));
  await p.close();
  plugged = true;
  newer = true;
  got = [];
  p = await open();
  await p.waitForFunction(() => navigator.serviceWorker.getRegistration().then(r => !!r?.waiting), null, {
    timeout: 30000,
  });
  ok(!(await p.title()).startsWith('Newer'), 'a newer build does not change a game that is open');
  const again = got.filter(f => !/sw\.js|online\.json/.test(f));
  ok(again.length === 1, 'and only what changed is fetched: ' + again.join(' '));
  await p.evaluate(() => {
    window.velnias.title.show();
  });
  const btn = p.getByRole('button', { name: 'Newer version ready' });
  await btn.waitFor({ timeout: 5000 });
  await Promise.all([p.waitForEvent('load'), btn.evaluate(e => e.click())]);
  ok((await p.title()).startsWith('Newer'), 'the button opens it');
} catch (e) {
  ok(false, e.message.slice(0, 600) + ' ' + log.join(' | '));
} finally {
  await b.close();
  srv.close();
}
