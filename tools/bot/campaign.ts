/** Plays the whole campaign headlessly with every build, a few processes at a time, and prints a balance table. */
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Bot, BUILDS, Report } from './bot';
import { ZONES } from '../../src/data/zones';

export const ROUTE: [string, number, number][] = [
  ['moor', 0.75, 420],
  ['barrowhole', 1, 300],
  ['churchyard', 0.75, 480],
  ['ossuary1', 0.7, 420],
  ['ossuary2', 1, 480],
  ['weald', 0.6, 480],
  ['fen', 0.6, 480],
  ['abbey1', 0.7, 480],
  ['abbey2', 1, 480],
  ['spoil', 0.6, 480],
  ['shaft1', 0.7, 480],
  ['shaft2', 1, 480],
  ['barrow1', 0.7, 480],
  ['barrow2', 1, 600],
];
const self = fileURLToPath(import.meta.url);
if (process.argv[1] !== self) {
  // only the route is wanted
} else if (process.send) {
  const [, , build, seed, from, to] = process.argv;
  const b = new Bot(build, +seed);
  const out: Report[] = [];
  for (const [z, share, t] of ROUTE.slice(+from, +to)) {
    b.town();
    out.push(b.runZone(z, { share, maxT: t }));
  }
  process.send({
    build,
    out,
    hp: b.g.u.maxHp,
    sk: b.g.ch.skills,
    use: b.skillUse,
    time: b.g.ch.time,
    q: b.g.ch.quests,
  });
  process.disconnect!();
} else {
  const args = process.argv.slice(2);
  const only = args[0] && args[0] !== 'all' ? args[0].split(',') : Object.keys(BUILDS);
  const seed = args[1] ?? '11',
    from = args[2] ?? '0',
    to = args[3] ?? String(ROUTE.length),
    verbose = args[4] === 'v';
  const q = [...only],
    res: any[] = [];
  let live = 0;
  const t0 = Date.now();
  const next = () => {
    while (live < cpus().length && q.length) {
      const b = q.shift()!;
      live++;
      const c = fork(self, [b, seed, from, to], { execArgv: process.execArgv });
      c.on('message', m => res.push(m));
      c.on('exit', code => {
        live--;
        if (code) console.log(b, 'exited', code);
        next();
      });
    }
    if (!live && !q.length) print();
  };
  const print = () => {
    res.sort((a, b) => only.indexOf(a.build) - only.indexOf(b.build));
    const Z = ROUTE.slice(+from, +to).map(r => r[0]);
    const row = (name: string, f: (r: Report) => string | number, w = 7) => {
      console.log('\n' + name.padEnd(17) + Z.map(z => z.slice(0, w - 1).padStart(w)).join(''));
      for (const r of res)
        console.log(r.build.padEnd(17) + r.out.map((q: Report) => String(f(q)).padStart(w)).join(''));
    };
    console.log('zone level'.padEnd(17) + Z.map(z => String(ZONES[z].lvl).padStart(7)).join(''));
    row('level', r => r.lvl);
    row('minutes', r => (r.t / 60).toFixed(1));
    row('deaths', r => r.deaths || '.');
    row('ttk normal', r => r.ttk.toFixed(1));
    row('ttk elite', r => r.ttkE.toFixed(1));
    row('phials/min', r => (r.phials / (r.t / 60)).toFixed(1));
    row('boss sec', r => r.boss || '.');
    if (verbose) {
      row('kills', r => r.kills);
      row('items', r => r.items);
      row('gold', r => r.gold);
      for (const r of res)
        console.log(
          r.build,
          'hp',
          r.hp,
          'hours',
          (r.time / 3600).toFixed(2),
          JSON.stringify(r.sk),
          JSON.stringify(r.use),
        );
    }
    console.log(`\n${res.length} campaigns in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  };
  next();
}
