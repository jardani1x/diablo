import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Some hosts hand out .bin files only as downloads, or not at all. The finished build carries the models as text instead. */
const packAsText = (): Plugin => {
  let out = '';
  return {
    name: 'pack-as-text',
    apply: 'build',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir, 'pack');
    },
    closeBundle() {
      for (const f of readdirSync(out, { recursive: true, encoding: 'utf8' })
        .filter(n => n.endsWith('.bin'))
        .map(n => n.slice(0, -4))) {
        writeFileSync(join(out, f + '.json'), JSON.stringify([readFileSync(join(out, f + '.bin')).toString('base64')]));
        rmSync(join(out, f + '.bin'));
      }
    },
  };
};

/** Tells the service worker (src/sw.js) what there is to keep. Runs last, when every file is as it will be served. */
const keepOffline = (): Plugin => {
  let out = '';
  return {
    name: 'keep-offline',
    apply: 'build',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir);
    },
    closeBundle: {
      order: 'post',
      sequential: true,
      handler() {
        const files = readdirSync(out, { recursive: true, withFileTypes: true })
          .filter(f => f.isFile())
          .map(f => relative(out, join(f.parentPath, f.name)).split(sep).join('/'))
          .filter(f => !/^(_headers|404\.html|sw\.js|\.nojekyll)$|\.woff$/.test(f))
          .sort();
        const list = Object.fromEntries(
          files.map(f => [
            f,
            createHash('sha256')
              .update(readFileSync(join(out, f)))
              .digest('hex')
              .slice(0, 10),
          ]),
        );
        writeFileSync(
          join(out, 'sw.js'),
          readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8').replace('/*FILES*/ {}', () =>
            JSON.stringify(list),
          ),
        );
      },
    },
  };
};

/**
 * What goes on the branch gh-pages: `npm run build:pages`. GitHub Pages sends no headers of our choosing, so the rules go into the page itself.
 * `_headers` stays beside it for Cloudflare Pages, which can serve the same branch and does read it.
 */
const forPages = (): Plugin => {
  let out = '';
  return {
    name: 'for-pages',
    apply: (_, e) => e.command === 'build' && e.mode === 'pages',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir);
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const rules = /Content-Security-Policy: (.+)/
          .exec(readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'))![1]
          .replace(/; frame-ancestors [^;]+/, ''); // which only a header may say
        return html.replace(
          '<meta charset="utf-8">',
          m =>
            `${m}\n<meta http-equiv="Content-Security-Policy" content="${rules}">\n<meta name="referrer" content="strict-origin-when-cross-origin">`,
        );
      },
    },
    closeBundle() {
      writeFileSync(join(out, '.nojekyll'), '');
    },
  };
};

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
  plugins: [packAsText(), forPages(), keepOffline()],
  server: { hmr: false, watch: null },
});
