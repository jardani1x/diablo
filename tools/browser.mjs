// The browser that the checks and the picture-takers drive. Playwright is not one of the game's packages: it is looked for in the
// project, in the usual places for programs installed for everybody, and next to the node that runs this.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const find = () => {
  for (const at of [
    import.meta.url,
    '/usr/lib/node_modules/',
    '/opt/node22/lib/node_modules/',
    join(dirname(process.execPath), '../lib/node_modules/'),
  ]) {
    try {
      return createRequire(at)('playwright');
    } catch {
      /* the next place, then */
    }
  }
  throw new Error('Playwright is not installed: npm install -g playwright');
};
export const { chromium, devices } = find();
/** It draws in software, so that every machine paints the same picture. */
export const start = () =>
  chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
