/**
 * Plays the campaign with every build on several seeds and prints one line per build:
 *
 *   [BOT=plain] [JOBS=2] npx tsx tools/bot/balance.ts [builds|all] [seeds] [from] [to]
 *   npx tsx tools/bot/balance.ts nights [seed]
 *
 * The bot gets out of what burns on the floor and stays for the Buried Sun. BOT=plain is the one from before that, which
 * does neither. `nights` is a short look at the Second and the Last Night instead: one build of every class in gear a shop
 * sells, against a pack that does not mind two elements, and against the last fight.
 */
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Bot, BUILDS, CAREFUL, FIRST, mean, type Report } from './bot';
import { ROUTE } from './campaign';
import { boss, pack } from './nights';
import { Watch } from './watch';
import type { Elem } from '../../src/sim/stats';
import { NIGHTS, ZONES } from '../../src/data/zones';

const self = fileURLToPath(import.meta.url);
interface Run {
  sun: boolean;
  build: string;
  out: Report[];
  hours: number;
  by: Record<string, number>;
  hp: number;
}
if (process.send) {
  const [, , build, seed, from, to] = process.argv;
  const b = new Bot(build, +seed);
  if (process.env.BOT !== 'plain') b.opt = CAREFUL;
  const out: Report[] = [];
  const by: Record<string, number> = {};
  for (const [z, share, t] of ROUTE.slice(+from, +to)) {
    b.town();
    // everything that hurt, the quiet kinds too: floor, burns, poison
    const watch = new Watch(b);
    watch.step(0);
    b.onStep = () => watch.step();
    out.push(b.runZone(z, { share, maxT: t }));
    if (ZONES[z].act === 3)
      for (const k in watch.s.by) by[k.split('/')[0]] = (by[k.split('/')[0]] ?? 0) + watch.s.by[k];
  }
  process.send({ build, out, by, sun: b.sun, hours: b.g.ch.time / 3600, hp: b.g.u.maxHp });
  process.disconnect!();
} else if (process.argv[2] === 'nights') {
  const seed = +(process.argv[3] ?? 1),
    n = (v: number) => v.toFixed(1).padStart(6),
    pair: Elem[][] = [
      ['fire', 'cold'],
      ['light', 'pois'],
      ['fire', 'light'],
      ['cold', 'pois'],
    ];
  console.log(
    'won, deaths, seconds: a pack, then the Buried Sun with something on against fire; shop gear, nobody along',
  );
  for (const night of [1, 2])
    Object.values(FIRST).forEach((b, i) => {
      const e = pair[(i + seed) % pair.length],
        p = pack(b, night, night === 2 ? e : [], seed, false, 4),
        s = boss(b, night, 'buriedsun', seed, false, true);
      console.log(
        NIGHTS[night].name.padEnd(17) +
          b.padEnd(17) +
          (night === 2 ? 'not ' + e.join(' or ') : '').padEnd(20) +
          [p, s].map(f => (f.won ? 'won ' : 'lost') + n(f.deaths) + n(f.t)).join('   |  '),
      );
    });
} else {
  const [what = 'all', seeds = '21,22,23', from = '0', to = String(ROUTE.length)] = process.argv.slice(2);
  const builds = what === 'all' ? Object.keys(BUILDS) : what.split(',');
  const jobs = seeds.split(',').flatMap(s => builds.map(b => [b, s]));
  const res: Run[] = [];
  let live = 0;
  const next = () => {
    while (live < +(process.env.JOBS ?? 4) && jobs.length) {
      const [b, s] = jobs.shift()!;
      live++;
      const c = fork(self, [b, s, from, to], { execArgv: process.execArgv });
      c.on('message', m => res.push(m as Run));
      c.on('exit', () => (live--, next()));
    }
    if (!live && !jobs.length) print();
  };
  const print = () => {
    const act = (r: Run, a: number) =>
      r.out.filter(
        z => (ROUTE.findIndex(q => q[0] === z.zone) < 5 ? 1 : ROUTE.findIndex(q => q[0] === z.zone) < 9 ? 2 : 3) === a,
      );
    const f = (v: number, n = 1) => v.toFixed(n).padStart(7);
    console.log(
      'build'.padEnd(17) +
        ['level', 'hours', 'dth I', 'dth II', 'dth III', 'ttk I', 'ttk II', 'ttk III', 'bosses', 'life']
          .map(s => s.padStart(7))
          .join(''),
    );
    const tot: number[] = [];
    for (const b of builds) {
      const R = res.filter(r => r.build === b);
      const dth = (a: number) => mean(R.map(r => act(r, a).reduce((s, z) => s + z.deaths, 0)));
      const ttk = (a: number) =>
        mean(
          R.flatMap(r =>
            act(r, a)
              .map(z => z.ttk)
              .filter(v => v > 0),
          ),
        );
      const row = [
        mean(R.map(r => r.out.at(-1)!.lvl)),
        mean(R.map(r => r.hours)),
        dth(1),
        dth(2),
        dth(3),
        ttk(1),
        ttk(2),
        ttk(3),
        mean(R.map(r => r.out.filter(z => z.boss > 0).length)),
        mean(R.map(r => r.hp)),
      ];
      row.forEach((v, i) => (tot[i] = (tot[i] ?? 0) + v / builds.length));
      console.log(b.padEnd(17) + row.map((v, i) => f(v, i === 9 ? 0 : 1)).join(''));
    }
    console.log('average'.padEnd(17) + tot.map((v, i) => f(v, i === 9 ? 0 : 1)).join(''));
    console.log(
      'deaths by zone',
      ROUTE.slice(+from, +to)
        .map(([z]) => `${z} ${mean(res.map(r => r.out.find(q => q.zone === z)?.deaths ?? 0)).toFixed(1)}`)
        .join('  '),
    );
    console.log(`the Buried Sun: ${res.filter(r => r.sun).length} of ${res.length}`);
    const by: Record<string, number> = {};
    for (const r of res) for (const k in r.by) by[k] = (by[k] ?? 0) + r.by[k];
    console.log(
      'hurt by, in Act III',
      Object.entries(by)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 11)
        .map(([k, v]) => `${k} ${Math.round((100 * v) / Object.values(by).reduce((a, b) => a + b, 0))}%`)
        .join('  '),
    );
  };
  next();
}
