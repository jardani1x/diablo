/**
 * One hero of the right level against one elite and four of its kind, on open ground, for every set of omens asked for.
 *
 *   npx tsx tools/bot/omens.ts <out.jsonl> <night 0-2> <size 1-5> <builds> [seconds] [seeds] [all]
 *
 * `all` also fights the sets the game will not roll, to see whether it is right not to.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OMENS, together } from '../../src/data/omens';
import { NIGHTS } from '../../src/data/zones';
import { par } from './par';
import { Watch } from './watch';

export function sets(n: number, from = OMENS.map(o => o.id)): string[][] {
  if (!n) return [[]];
  return from.flatMap((id, i) => sets(n - 1, from.slice(i + 1)).map(r => [id, ...r]));
}
export interface Duel {
  night: number;
  build: string;
  omens: string[];
  seed: number;
  dead: number;
  won: number;
  t: number;
  lives: number;
  min: number;
  body: string;
}
const BODIES = ['flagellant', 'gilded', 'halo'];

export function duel(
  build: string,
  night: number,
  omens: string[],
  seed: number,
  body = BODIES[seed % BODIES.length],
): Duel {
  const lvl = 20 + NIGHTS[night].add,
    bot = par(build, lvl, seed, night ? 2 : 1),
    g = bot.g;
  bot.opt = { plan: true, pools: true };
  g.ch.night = night;
  g.enter('spoil', 'entry');
  g.w.units = g.w.units.filter(u => u === g.u);
  const at = g.w.level.nav.nearestFree(g.w.level.w / 2, g.w.level.h / 2, 1, 20)!;
  g.w.teleport(g.u, at.x, at.y);
  const near = (d: number, a: number) =>
    g.w.level.nav.nearestFree(at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, 0.6, 6) ?? at;
  const p = near(8, 0.6),
    boss = g.spawnMonster(g.w, body, p.x, p.y, { rank: 2, omens, group: 9001 });
  for (let i = 0; i < 4; i++) {
    const q = near(9, 0.2 + i * 0.3);
    g.spawnMonster(g.w, body, q.x, q.y, { group: 9001 });
  }
  const watch = new Watch(bot);
  watch.step(0);
  g.u.invuln = 0;
  let min = 1,
    t = 0;
  const goal = () => {
    const m = g.w.units
      .filter(u => u.team === 1 && !u.dead)
      .sort((a, b) => Math.hypot(a.x - g.u.x, a.y - g.u.y) - Math.hypot(b.x - g.u.x, b.y - g.u.y))[0];
    return m ? { x: m.x, y: m.y } : null;
  };
  for (let i = 0; i < 90 * 60 && !g.u.dead && !boss.dead; i++) {
    if (i % 6 === 0) bot.think(goal);
    g.step();
    watch.step();
    bot.drain();
    min = Math.min(min, g.u.hp / g.u.maxHp);
    t += 1 / 60;
  }
  // what it leaves behind counts too
  for (let i = 0; i < 4 * 60 && !g.u.dead; i++) {
    if (i % 6 === 0) bot.think(goal);
    g.step();
    watch.step();
    bot.drain();
    min = Math.min(min, g.u.hp / g.u.maxHp);
  }
  return {
    night,
    build,
    omens,
    seed,
    dead: +g.u.dead,
    won: +boss.dead,
    t: +t.toFixed(1),
    lives: +Object.values(watch.s.by)
      .reduce((a, b) => a + b, 0)
      .toFixed(2),
    min: +Math.max(0, min).toFixed(2),
    body,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , file, night, size, who, secs = '100', seeds = '1,2,3', all] = process.argv;
  const key = (d: { night: number; build: string; omens: string[]; seed: number }) =>
    [d.night, d.build, d.omens.join('+'), d.seed].join(' ');
  const have = new Set(
      existsSync(file)
        ? readFileSync(file, 'utf8')
            .split('\n')
            .filter(Boolean)
            .map(l => key(JSON.parse(l)))
        : [],
    ),
    t0 = Date.now();
  let n = 0,
    left = 0;
  for (const seed of seeds.split(',').map(Number))
    for (const omens of sets(+size))
      for (const build of who.split(',')) {
        if (!all && !together(omens)) continue;
        if (have.has(key({ night: +night, build, omens, seed }))) continue;
        if (Date.now() - t0 > +secs * 1000) {
          left++;
          continue;
        }
        appendFileSync(file, JSON.stringify(duel(build, +night, omens, seed)) + '\n');
        n++;
      }
  console.log(`${n} duels in ${((Date.now() - t0) / 1000).toFixed(0)}s, ${left} to go`);
}
