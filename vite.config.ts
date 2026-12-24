import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
      for (const f of ['figures', 'world']) {
        writeFileSync(join(out, f + '.json'), JSON.stringify([readFileSync(join(out, f + '.bin')).toString('base64')]));
        rmSync(join(out, f + '.bin'));
      }
    },
  };
};

export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 }, plugins: [packAsText()], server: { hmr: false, watch: null } });
