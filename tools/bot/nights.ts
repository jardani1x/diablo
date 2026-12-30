/**
 * The Second and the Last Night, one fight at a time: gear of the kind the shops sell (nothing rare), points spent, and
 * either nobody along or a Watchman.
 *
 *   npx tsx tools/bot/nights.ts packs  <out.jsonl> <night 1-2> <builds|all> [seconds] [seeds]
 *   npx tsx tools/bot/nights.ts bosses|dressed <out.jsonl> <night 0-2> <builds|all> [seconds] [seeds]
 *   npx tsx tools/bot/nights.ts show   <out.jsonl>
 *
 * packs: an elite and four of its kind, all of whom ignore the same one or two elements, for every such pair.
 * bosses: each of the five, alone in its arena. Everybody has to get past these.
 * dressed: the same, by a hero who has been back to the shops six times for something against what killed him.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NIGHTS, ZONES } from '../../src/data/zones';
import { Rng } from '../../src/core/rng';
import { BASES } from '../../src/data/items';
import { itemMods, type Item } from '../../src/sim/loot';
import type { Elem, Stat } from '../../src/sim/stats';
import { BUILDS, mean, type Bot } from './bot';
import { par } from './par';
import { Watch } from './watch';

/** The first skill of each of her other two books. One point there gets her past those who do not mind the first; four each get her past them alive. */
const ALSO: Record<string, string[]> = { sorcerer: ['cinderbolt', 'rimeshard', 'static'] };
const FOUR: Elem[] = ['fire', 'cold', 'light', 'pois'];
export const PAIRS: Elem[][] = [
  [],
  ...FOUR.map(e => [e]),
  ...FOUR.flatMap((a, i) => FOUR.slice(i + 1).map(b => [a, b])),
];
export const BOSSES: [string, string][] = Object.values(ZONES)
  .filter(z => z.boss)
  .map(z => [z.boss!, z.id]);
export interface Fight {
  kind: 'pack' | 'boss' | 'dressed';
  night: number;
  build: string;
  what: string;
  watch: boolean;
  seed: number;
  won: boolean;
  deaths: number;
  t: number;
  lives: number;
  phials: number;
  near: number;
}

export function hero(build: string, night: number, lvl: number, seed: number, watch: boolean, spare = 1): Bot {
  const cls = build.split(':')[0],
    bot = par(build, lvl, seed, 1);
  // taken back out of the pile for these
  for (const id of ALSO[cls] ?? [])
    if (!bot.g.ch.skills[id])
      for (let i = 0; i < spare; i++) {
        const from = Object.entries(bot.g.ch.skills).sort((a, b) => b[1] - a[1])[0][0];
        bot.g.ch.skills[from]--;
        bot.g.ch.skills[id] = (bot.g.ch.skills[id] ?? 0) + 1;
      }
  if (ALSO[cls])
    bot.g.ch.binds = [
      bot.g.ch.binds[0],
      ...new Set([...ALSO[cls], ...bot.g.ch.binds.slice(1)].filter(b => b && b !== bot.g.ch.binds[0])),
    ].slice(0, 6);
  bot.g.ch.night = night;
  bot.opt = { plan: true, pools: true };
  if (watch) {
    bot.g.ch.gold = 1e6;
    bot.g.hire('watch_bow');
  }
  return bot;
}
/** What each of them mostly hurts with. */
const HURTS: Record<string, Stat> = { mothermarrow: 'resC', cantorhollin: 'resL', siraurel: 'resF', buriedsun: 'resF' };
/** Goes round Dunstan and Thimblerig a few times and puts on whatever helps most against one thing. Nothing found, only bought. */
export function dress(bot: Bot, want: Stat, visits = 6) {
  const g = bot.g,
    r = new Rng(g.seed ^ 0xd2e55);
  const worth = (it: Item | undefined) =>
    it
      ? itemMods(it).reduce((s, [k, v]) => s + (k === want || k === 'resAll' ? v : k === 'life' ? v * 0.04 : 0), 0)
      : 0;
  const had = g.r;
  g.r = r;
  for (let i = 0; i < visits; i++) {
    g.shops = {};
    for (const it of [...g.shop('dunstan'), ...g.shop('thimblerig')]) {
      const slot = BASES[it.fam as keyof typeof BASES]?.slot as string | undefined;
      if (!slot || slot === 'weapon' || it.req > g.ch.lvl) continue;
      // a shield is no use to somebody with both hands full
      if (slot === 'off' && g.ch.gear.off?.fam !== it.fam) continue;
      const at = (
        slot === 'ring'
          ? ['ring1', 'ring2'].sort((a, b) => worth(g.ch.gear[a as 'ring1']) - worth(g.ch.gear[b as 'ring1']))[0]
          : slot
      ) as 'head';
      if (worth(it) > worth(g.ch.gear[at]) + 4) g.ch.gear[at] = it;
    }
  }
  g.shops = {};
  g.r = had;
  g.u.dirty = true;
  g.w.refresh(g.u);
  g.u.hp = g.u.maxHp;
  g.u.mp = g.u.maxMp;
}
function fight(
  bot: Bot,
  foes: () => { x: number; y: number; dead: boolean }[],
  max: number,
): Omit<Fight, 'kind' | 'night' | 'build' | 'what' | 'watch' | 'seed'> {
  const g = bot.g,
    watch = new Watch(bot),
    zone = g.zone.id,
    back = { x: g.u.x, y: g.u.y };
  watch.step(0);
  g.u.invuln = 0;
  bot.phials = 0;
  let t = 0,
    deaths = 0;
  const goal = () =>
    foes()
      .filter(f => !f.dead)
      .sort((a, b) => Math.hypot(a.x - g.u.x, a.y - g.u.y) - Math.hypot(b.x - g.u.x, b.y - g.u.y))[0] ?? null;
  for (let i = 0; t < max && foes().some(f => !f.dead) && deaths < 4; i++) {
    if (g.u.dead) {
      deaths++;
      for (let k = 0; k < 60; k++) g.step();
      g.respawn();
      g.refill();
      g.enter(zone, 'entry', back);
      g.u.invuln = 0;
      bot.drain();
      continue;
    }
    if (i % 6 === 0) bot.think(goal);
    g.step();
    watch.step();
    bot.drain();
    t += 1 / 60;
  }
  return {
    won: foes().every(f => f.dead),
    deaths,
    t: Math.round(t),
    lives: +Object.values(watch.s.by)
      .reduce((a, b) => a + b, 0)
      .toFixed(2),
    phials: bot.phials,
    near: watch.s.boss ? +(watch.s.near / watch.s.boss).toFixed(2) : 0,
  };
}
export function pack(build: string, night: number, imm: Elem[], seed: number, watch: boolean, spare = 1): Fight {
  const bot = hero(build, night, 18 + NIGHTS[night].add + 1, seed, watch, spare),
    g = bot.g;
  g.enter('spoil', 'entry');
  const w = g.w,
    L = w.level;
  w.units = w.units.filter(u => u.team !== 1);
  const at = L.nav.nearestFree(L.w / 2, L.h / 2, 1, 20)!;
  g.enter('spoil', 'entry', at);
  const body = ['flagellant', 'delver', 'marrowman'][seed % 3],
    foes = [0, 1, 2, 3, 4].map(i => {
      const a = 0.2 + i * 0.28,
        p = L.nav.nearestFree(at.x + Math.cos(a) * 9, at.y + Math.sin(a) * 9, 0.6, 6) ?? at;
      const u = g.spawnMonster(w, body, p.x, p.y, { rank: i ? 0 : 2, omens: i ? undefined : ['huge'], group: 9001 });
      if (imm.length) u.data.imm = [...imm];
      else delete u.data.imm;
      return u;
    });
  return { kind: 'pack', night, build, what: imm.join('+') || 'none', watch, seed, ...fight(bot, () => foes, 120) };
}
export function boss(build: string, night: number, def: string, seed: number, watch: boolean, dressed = false): Fight {
  const zone = BOSSES.find(b => b[0] === def)?.[1] ?? 'barrow2',
    bot = hero(build, night, ZONES[zone].lvl + NIGHTS[night].add + 1, seed, watch),
    g = bot.g;
  if (dressed && HURTS[def]) dress(bot, HURTS[def]);
  g.enter(zone, 'entry');
  const w = g.w,
    A = w.level.arena!;
  w.units = w.units.filter(u => u.team !== 1);
  const b = g.spawnMonster(w, def, A.x, A.y - 1.5, { rank: 3 });
  b.boss = true;
  b.aggro = true;
  b.leash = { x: A.x, y: A.y };
  const p = w.level.nav.nearestFree(A.x + 6, A.y + 5, 0.5, 8) ?? A;
  g.enter(zone, 'entry', p);
  return { kind: dressed ? 'dressed' : 'boss', night, build, what: def, watch, seed, ...fight(bot, () => [b], 240) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , mode, file, night, who, secs = '100', seeds = '1,2,3'] = process.argv;
  const all: Fight[] = existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(l => JSON.parse(l))
    : [];
  const key = (f: Omit<Fight, 'won' | 'deaths' | 't' | 'lives' | 'phials' | 'near'>) =>
    [f.kind, f.night, f.build, f.what, f.watch, f.seed].join(' ');
  if (mode === 'show') {
    for (const kind of ['pack', 'boss', 'dressed'] as const)
      for (const n of [0, 1, 2]) {
        const R = all.filter(f => f.kind === kind && f.night === n);
        if (!R.length) continue;
        const cols = [...new Set(R.map(f => f.what))];
        console.log(
          `\n${{ pack: 'packs', boss: 'bosses', dressed: 'bosses, dressed for them' }[kind]}, ${NIGHTS[n].name}: won/fought, deaths, seconds, alone | with a Watchman`,
        );
        for (const b of Object.keys(BUILDS)) {
          const Q = R.filter(f => f.build === b);
          if (Q.length)
            console.log(
              b.padEnd(16) +
                cols
                  .map(
                    c =>
                      c.slice(0, 11).padStart(12) +
                      ' ' +
                      [false, true]
                        .map(v => {
                          const q = Q.filter(f => f.what === c && f.watch === v);
                          return q.length
                            ? `${q.filter(f => f.won).length}/${q.length} ${mean(q.map(f => f.deaths)).toFixed(1)} ${mean(q.map(f => f.t)).toFixed(0)}`
                            : '-';
                        })
                        .join(' | '),
                  )
                  .join('\n' + ' '.repeat(16)),
            );
        }
      }
  } else {
    const kind = mode === 'packs' ? 'pack' : mode === 'dressed' ? 'dressed' : 'boss',
      have = new Set(all.map(key)),
      t0 = Date.now(),
      builds = who === 'all' ? Object.keys(BUILDS) : who.split(',');
    let n = 0,
      left = 0;
    for (const seed of seeds.split(',').map(Number))
      for (const build of builds)
        for (const watch of [false, true])
          for (const what of mode === 'packs'
            ? PAIRS.map(p => p.join('+') || 'none')
            : [...BOSSES.map(b => b[0]), 'buriedsun']) {
            if (have.has(key({ kind, night: +night, build, what, watch, seed }))) continue;
            if (Date.now() - t0 > +secs * 1000) {
              left++;
              continue;
            }
            const f =
              mode === 'packs'
                ? pack(build, +night, what === 'none' ? [] : (what.split('+') as Elem[]), seed, watch)
                : boss(build, +night, what, seed, watch, kind === 'dressed');
            appendFileSync(file, JSON.stringify(f) + '\n');
            n++;
          }
    console.log(`${n} fights in ${((Date.now() - t0) / 1000).toFixed(0)}s, ${left} to go`);
  }
}
