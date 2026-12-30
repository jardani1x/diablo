import { Bot } from './bot';
const build = process.argv[2],
  zones = (process.argv[3] ?? 'moor').split(','),
  seed = +(process.argv[4] ?? 7),
  maxT = +(process.argv[5] ?? 300),
  share = +(process.argv[6] ?? 0.85),
  verbose = !!process.argv[7];
const t0 = Date.now();
const b = new Bot(build, seed);
let out = '';
for (const z of zones) {
  const r = b.runZone(z, { maxT, share });
  const u = b.g.u;
  out += `${build.padEnd(16)} ${z.padEnd(11)} L${String(r.lvl).padStart(2)} ${String(r.t).padStart(4)}s kills ${String(r.kills).padStart(3)} deaths ${r.deaths} dmgIn/s ${(r.dmgIn / r.t).toFixed(1).padStart(5)} hp ${u.maxHp} min ${r.hpMin.toFixed(2)} phials ${String(r.phials).padStart(2)} items ${String(r.items).padStart(3)} u${r.uniques} gold ${r.gold} stuck ${r.stuck} wdmg ${u.wdmg.map(v => v.toFixed(0)).join('-')}\n`;
}
const c = b.g.ch;
console.log(
  out +
    (verbose
      ? `  ${Date.now() - t0}ms sim ${Math.round(c.time)}s ${JSON.stringify(c.skills)} ${JSON.stringify(b.skillUse)}\n  ${JSON.stringify(b.evs)}\n  ${JSON.stringify(b.tips)}`
      : ''),
);
