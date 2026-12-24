/** Plays the campaign with every build on several seeds and prints one line per build: `npx tsx tools/bot/balance.ts [builds|all] [seeds] [from] [to]`. */
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Bot, BUILDS, mean, type Report } from './bot';
import { ROUTE } from './campaign';
import { ZONES } from '../../src/data/zones';

const self = fileURLToPath(import.meta.url);
interface Run { build: string; out: Report[]; hours: number; by: Record<string, number>; hp: number }
if (process.send) {
  const [, , build, seed, from, to] = process.argv;
  const b = new Bot(build, +seed);
  const out: Report[] = [];
  const by: Record<string, number> = {};
  for (const [z, share, t] of ROUTE.slice(+from, +to)) {
    b.town();
    b.dmgBy = {};
    out.push(b.runZone(z, { share, maxT: t }));
    if (ZONES[z].act === 3) for (const k in b.dmgBy) by[k] = (by[k] ?? 0) + b.dmgBy[k];
  }
  process.send({ build, out, by, hours: b.g.ch.time / 3600, hp: b.g.u.maxHp });
  process.disconnect!();
} else {
  const [what = 'all', seeds = '21,22,23', from = '0', to = String(ROUTE.length)] = process.argv.slice(2);
  const builds = what === 'all' ? Object.keys(BUILDS) : what.split(',');
  const jobs = seeds.split(',').flatMap(s => builds.map(b => [b, s]));
  const res: Run[] = [];
  let live = 0;
  const next = () => {
    while (live < 4 && jobs.length) {
      const [b, s] = jobs.shift()!;
      live++;
      const c = fork(self, [b, s, from, to], { execArgv: process.execArgv });
      c.on('message', m => res.push(m as Run));
      c.on('exit', () => (live--, next()));
    }
    if (!live && !jobs.length) print();
  };
  const print = () => {
    const act = (r: Run, a: number) => r.out.filter(z => (ROUTE.findIndex(q => q[0] === z.zone) < 5 ? 1 : ROUTE.findIndex(q => q[0] === z.zone) < 9 ? 2 : 3) === a);
    const f = (v: number, n = 1) => v.toFixed(n).padStart(7);
    console.log('build'.padEnd(17) + ['level', 'hours', 'dth I', 'dth II', 'dth III', 'ttk I', 'ttk II', 'ttk III', 'bosses', 'life'].map(s => s.padStart(7)).join(''));
    const tot: number[] = [];
    for (const b of builds) {
      const R = res.filter(r => r.build === b);
      const dth = (a: number) => mean(R.map(r => act(r, a).reduce((s, z) => s + z.deaths, 0)));
      const ttk = (a: number) => mean(R.flatMap(r => act(r, a).map(z => z.ttk).filter(v => v > 0)));
      const row = [mean(R.map(r => r.out.at(-1)!.lvl)), mean(R.map(r => r.hours)), dth(1), dth(2), dth(3), ttk(1), ttk(2), ttk(3), mean(R.map(r => r.out.filter(z => z.boss > 0).length)), mean(R.map(r => r.hp))];
      row.forEach((v, i) => (tot[i] = (tot[i] ?? 0) + v / builds.length));
      console.log(b.padEnd(17) + row.map((v, i) => f(v, i === 9 ? 0 : 1)).join(''));
    }
    console.log('average'.padEnd(17) + tot.map((v, i) => f(v, i === 9 ? 0 : 1)).join(''));
    console.log('deaths by zone', ROUTE.slice(+from, +to).map(([z]) => `${z} ${mean(res.map(r => r.out.find(q => q.zone === z)?.deaths ?? 0)).toFixed(1)}`).join('  '));
    const by: Record<string, number> = {};
    for (const r of res) for (const k in r.by) by[k] = (by[k] ?? 0) + r.by[k];
    console.log('hurt by, in Act III', Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 11).map(([k, v]) => `${k} ${Math.round((100 * v) / Object.values(by).reduce((a, b) => a + b, 0))}%`).join('  '));
  };
  next();
}
