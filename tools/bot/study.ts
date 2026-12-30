/**
 * Where the last act hurts, and whether that is the game or the bot. The same maps for every build, one line of JSON a
 * run, two processes at a time. It carries on from what is already in the file, and stops starting new runs when its
 * time is up.
 *
 *   npx tsx tools/bot/study.ts run <out.jsonl> <modes> <fights> <builds|melee|ranged|all> <seeds> [seconds]
 *   npx tsx tools/bot/study.ts show <out.jsonl> [modes]
 */
import { fork } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Unit } from '../../src/sim/types';
import type { Bot, BotOpt } from './bot';
import { mean } from './bot';
import { par } from './par';
import { Watch, type Kind, type Seen } from './watch';

export const MELEE = [
  'barbarian:axe',
  'barbarian:dual',
  'paladin:blade',
  'amazon:spear',
  'assassin:knife',
  'druid:beast',
];
export const RANGED = ['amazon:bow', 'sorcerer:fire', 'sorcerer:storm', 'paladin:sun', 'druid:storm', 'assassin:trap'];
/** What a hero who has done everything on the way is worth when he gets there. */
export const FIGHTS: Record<string, { zone: string; lvl: number; maxT: number; last?: string }> = {
  shaft2: { zone: 'shaft2', lvl: 20, maxT: 480 },
  barrow2: { zone: 'barrow2', lvl: 22, maxT: 480, last: 'buriedsun' },
};
/** Ways to play and ways to bend the fight. The game itself is the same in all of them. */
export const MODES: Record<string, { opt?: BotOpt; mute?: Kind[]; apart?: boolean }> = {
  base: {},
  // the bot plays differently
  still: { opt: { smart: false } },
  pools: { opt: { pools: true } },
  plan: { opt: { plan: true } },
  focus: { opt: { focus: true } },
  wise: { opt: { plan: true, pools: true } },
  wisest: { opt: { plan: true, pools: true, focus: true } },
  // the fight is bent
  apart: { apart: true },
  nowarned: { mute: ['warned'] },
  nopool: { mute: ['pool'] },
  noblow: { mute: ['blow'] },
  noshot: { mute: ['shot'] },
  nodot: { mute: ['dot'] },
};
export interface Run extends Seen {
  mode: string;
  fight: string;
  build: string;
  seed: number;
  t: number;
  deaths: number;
  phials: number;
  done: boolean;
  hp: number;
  ttk: number;
  kills: number;
}

/** Nobody starts anything with a warning while another warning is still up near the hero. */
function apart(bot: Bot) {
  const w = bot.g.w,
    act = w.mobAction.bind(w);
  let until = 0;
  const emit = w.emit.bind(w),
    u = bot.g.u;
  w.emit = (t, o = {}) => {
    if ((t === 'warn' || t === 'warnLine') && Math.hypot(o.x - u.x, o.y - u.y) < 12)
      until = Math.max(until, w.time + o.dur);
    emit(t, o);
  };
  const LATE = new Set(['roots', 'burrow', 'bell', 'spikes', 'flood', 'pillars', 'dig']);
  w.mobAction = (m: Unit, s, t) => {
    if ((s.start || LATE.has(s.id)) && w.time < until) {
      m.cds[s.id] = until + 0.05;
      return;
    }
    act(m, s, t);
  };
}

export function play(mode: string, fight: string, build: string, seed: number): Run {
  const F = FIGHTS[fight],
    M = MODES[mode],
    bot = par(build, F.lvl, seed),
    g = bot.g;
  bot.opt = M.opt ?? {};
  g.enter(F.zone, 'entry');
  if (M.apart) apart(bot);
  const watch = new Watch(bot, M.mute);
  watch.step(0);
  bot.onStep = () => watch.step();
  const t0 = g.ch.time,
    d0 = g.ch.deaths;
  const r = bot.runZone(F.zone, { share: 1, maxT: F.maxT });
  let phials = r.phials;
  // the last of them gets up a little while after the one before is down
  if (F.last && watch.s.killed.length) {
    bot.phials = 0;
    const t1 = g.ch.time,
      boss = () => g.w.units.find(q => q.boss && !q.dead);
    for (let i = 0; g.ch.time - t1 < 300 && !watch.s.killed.includes(F.last) && g.ch.deaths - d0 < 12; i++) {
      if (g.u.dead) {
        for (let k = 0; k < 90; k++) g.step();
        g.respawn();
        g.refill();
        g.ch.red = Math.max(g.ch.red, 5);
        g.ch.blue = Math.max(g.ch.blue, 5);
        bot.drain();
        g.enter(F.zone, 'entry');
        continue;
      }
      if (i % 6 === 0) bot.think(() => boss() ?? g.w.level.arena);
      g.step();
      watch.step();
      bot.drain();
    }
    phials += bot.phials;
  }
  return {
    mode,
    fight,
    build,
    seed,
    t: Math.round(g.ch.time - t0),
    deaths: g.ch.deaths - d0,
    phials,
    done: watch.s.killed.includes(F.last ?? 'siraurel'),
    hp: Math.round(g.u.maxHp),
    ttk: r.ttk,
    kills: r.kills,
    ...watch.s,
  };
}

const read = (f: string): Run[] =>
  existsSync(f)
    ? readFileSync(f, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(l => JSON.parse(l))
    : [];
const key = (r: { mode: string; fight: string; build: string; seed: number }) =>
  [r.mode, r.fight, r.build, r.seed].join(' ');
const sd = (a: number[]) => {
  const m = mean(a);
  return a.length > 1 ? Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)) : 0;
};

function show(file: string, modes?: string[]) {
  const all = read(file).filter(r => !modes || modes.includes(r.mode));
  const p = (v: number, n = 1, w = 7) => (Number.isFinite(v) ? v.toFixed(n) : '-').padStart(w),
    share = (R: Run[], f: (r: Run) => number, of: (r: Run) => number) =>
      (100 * R.reduce((s, r) => s + f(r), 0)) / R.reduce((s, r) => s + of(r), 0);
  for (const fight of new Set(all.map(r => r.fight)))
    for (const mode of new Set(all.map(r => r.mode))) {
      const R = all.filter(r => r.fight === fight && r.mode === mode);
      if (!R.length) continue;
      console.log(`\n${fight}, ${mode}, ${new Set(R.map(r => r.seed)).size} seeds`);
      console.log(
        'build'.padEnd(17) +
          [
            'deaths',
            'sd',
            'boss',
            'done%',
            'min',
            'phials',
            'lives',
            'warn%',
            '2warn%',
            'caught',
            'pool%',
            'flee%',
            'act%',
            'held%',
            'open%',
            'near%',
            'hit%',
          ]
            .map(s => s.padStart(7))
            .join(''),
      );
      const row = (n: string, Q: Run[]) =>
        Q.length &&
        console.log(
          n.padEnd(17) +
            p(mean(Q.map(r => r.deaths))) +
            p(sd(Q.map(r => r.deaths))) +
            p(mean(Q.map(r => r.ends.filter(e => e.boss).length))) +
            p(100 * mean(Q.map(r => +r.done)), 0) +
            p(mean(Q.map(r => r.t / 60))) +
            p(mean(Q.map(r => r.phials))) +
            p(mean(Q.map(r => Object.values(r.by).reduce((a, b) => a + b, 0)))) +
            p(
              share(
                Q,
                r => r.warned,
                r => r.alive,
              ),
            ) +
            p(
              share(
                Q,
                r => r.warned2,
                r => r.alive,
              ),
            ) +
            p(mean(Q.map(r => r.caught))) +
            p(
              share(
                Q,
                r => r.pool,
                r => r.alive,
              ),
            ) +
            p(
              share(
                Q,
                r => r.fleeing,
                r => r.alive,
              ),
            ) +
            p(
              share(
                Q,
                r => r.acting,
                r => r.alive,
              ),
            ) +
            p(
              share(
                Q,
                r => r.held,
                r => r.alive,
              ),
            ) +
            p(
              share(
                Q,
                r => r.open,
                r => r.boss,
              ),
            ) +
            p(
              share(
                Q,
                r => r.near,
                r => r.boss,
              ),
            ) +
            p(
              share(
                Q,
                r => r.hitting,
                r => r.boss,
              ),
            ),
        );
      for (const b of [...MELEE, ...RANGED])
        row(
          b,
          R.filter(r => r.build === b),
        );
      row(
        'melee',
        R.filter(r => MELEE.includes(r.build)),
      );
      row(
        'ranged',
        R.filter(r => RANGED.includes(r.build)),
      );
      const by = (Q: Run[], f: (r: Run) => Record<string, number>) => {
        const o: Record<string, number> = {};
        for (const r of Q) for (const [k, v] of Object.entries(f(r))) o[k] = (o[k] ?? 0) + v;
        const s = Object.values(o).reduce((a, b) => a + b, 0) || 1;
        return Object.entries(o)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12)
          .map(([k, v]) => `${k} ${Math.round((100 * v) / s)}%`)
          .join('  ');
      };
      for (const [n, L] of [
        ['melee', MELEE],
        ['ranged', RANGED],
      ] as const) {
        const Q = R.filter(r => L.includes(r.build));
        if (Q.length)
          console.log(
            `${n} hurt by: ${by(Q, r => r.by)}\n${n} hit again by the same volley: ${p((100 * mean(Q.map(r => Object.values(r.again).reduce((a, b) => a + b, 0)))) / mean(Q.map(r => Object.values(r.by).reduce((a, b) => a + b, 0))), 0, 0)}% of all damage, ${by(Q, r => r.again)}\n${n} last five seconds: ${by(
              Q,
              r => {
                const o: Record<string, number> = {};
                for (const e of r.ends) for (const [k, v] of Object.entries(e.last5)) o[k] = (o[k] ?? 0) + v;
                return o;
              },
            )}`,
          );
      }
    }
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] !== self) {
  // only the pieces are wanted
} else if (process.send) {
  const [, , mode, fight, build, seed] = process.argv;
  process.send(play(mode, fight, build, +seed));
  process.disconnect!();
} else if (process.argv[2] === 'show') show(process.argv[3], process.argv[4]?.split(','));
else {
  const [, , , file, modes, fights, who, seeds, secs = '100'] = process.argv;
  const builds =
    who === 'all' ? [...MELEE, ...RANGED] : who === 'melee' ? MELEE : who === 'ranged' ? RANGED : who.split(',');
  const have = new Set(read(file).map(key));
  const jobs = seeds
    .split(',')
    .flatMap(s =>
      modes
        .split(',')
        .flatMap(mode => fights.split(',').flatMap(fight => builds.map(build => ({ mode, fight, build, seed: +s })))),
    )
    .filter(j => !have.has(key(j)));
  const t0 = Date.now(),
    all = jobs.length;
  let live = 0,
    done = 0;
  const next = () => {
    while (live < 2 && jobs.length && Date.now() - t0 < +secs * 1000) {
      const j = jobs.shift()!;
      live++;
      const c = fork(self, [j.mode, j.fight, j.build, String(j.seed)], { execArgv: process.execArgv });
      c.on('message', m => {
        done++;
        appendFileSync(file, JSON.stringify(m) + '\n');
      });
      c.on('exit', code => {
        live--;
        if (code) console.log(key(j), 'exited', code);
        next();
      });
    }
    if (!live) console.log(`${done} of ${all} runs in ${((Date.now() - t0) / 1000).toFixed(0)}s, ${jobs.length} to go`);
  };
  next();
}
