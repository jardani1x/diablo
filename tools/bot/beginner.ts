/**
 * The first ten minutes of somebody who has never played: how often does it kill them?
 *
 *   npx tsx tools/bot/beginner.ts [seeds] [zones]        FEW=0 SOFT=0 for how it was before the start was made easier
 *
 * The other bots dodge on time, leave what is marked on the floor and drink at half their Life. They said for a long
 * time that nobody dies, and somebody who picked the game up could not get out of the first field. This one looks up
 * twice a second, never dodges, drinks late, spends no points, wears what it woke up in, and strikes in only so many of
 * its moments (HANDS, a share); in the others its thumb is somewhere else and it stumbles about. It is a guess at a
 * beginner, not a person: good for "easier than before", not for "easy enough".
 */
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { EASE } from '../../src/sim/ease';
import type { Unit } from '../../src/sim/types';
import { Bot, FIRST, mean, type Report } from './bot';

const HANDS = +(process.env.HANDS ?? 0.35);

export class Beginner extends Bot {
  private look = 0;
  private foe = -1;
  private low = 0;
  private mx = 0;
  private my = 0;
  private use = 'strike';
  private lost = false;
  gear() {}
  spend() {}
  think(goal: () => { x: number; y: number } | null) {
    const g = this.g,
      w = g.w,
      u = g.u,
      I = g.ctl.i,
      ch = g.ch;
    I.assist = false;
    I.mx = I.my = 0;
    I.hold = null;
    I.unit = null;
    I.stand = false;
    if (u.dead) {
      this.low = 0;
      return;
    }
    this.hpMin = Math.min(this.hpMin, u.hp / u.maxHp);
    // low Life is noticed when it is low, and then a thumb has to find the button
    if (u.hp > u.maxHp * 0.35) this.low = 0;
    else if (!this.low) this.low = w.time + 0.7;
    else if (w.time > this.low && ch.red > 0) {
      I.press.push('red');
      this.low = w.time + 1.5;
    }
    if (w.time < this.look && this.look - w.time < 1) {
      const t = w.get(this.foe);
      if (this.lost) {
        I.mx = this.mx;
        I.my = this.my;
      } else if (t && !t.dead) this.strike(t);
      return;
    }
    this.look = w.time + 0.5;
    let foe: Unit | null = null,
      bd = 11;
    for (const t of w.active) {
      if (t.dead || t.team !== 1 || t.data.buried || t.data.immune) continue;
      const d = Math.hypot(t.x - u.x, t.y - u.y);
      if (d < bd && w.sees(u.x, u.y, t.x, t.y)) {
        bd = d;
        foe = t;
      }
    }
    this.foe = foe?.id ?? -1;
    this.lost = !!foe && !this.r.chance(HANDS);
    if (this.lost) {
      const a = this.r.next() * 6.283;
      this.mx = Math.sin(a);
      this.my = Math.cos(a);
      I.goto = null;
      return;
    }
    if (foe) {
      const first = ch.binds.find((b): b is string => !!b && b !== 'strike');
      this.use = first && this.r.chance(0.35) ? first : 'strike';
      this.strike(foe);
      return;
    }
    const t = goal();
    if (t) I.goto = { x: t.x, y: t.y };
  }
  private strike(t: Unit) {
    const I = this.g.ctl.i;
    I.goto = null;
    I.thing = null;
    I.unit = t.id;
    I.ax = t.x;
    I.ay = t.y;
    I.hold = this.use;
  }
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] !== self) {
  // only the bot is wanted
} else if (process.send) {
  const [, , cls, seed, zones] = process.argv,
    b = new Beginner(FIRST[cls], +seed),
    out: (Report & { first: number; foes: number })[] = [];
  EASE.few = +(process.env.FEW ?? EASE.few);
  EASE.soft = +(process.env.SOFT ?? EASE.soft);
  for (const z of zones.split(',')) {
    b.town();
    const t0 = b.g.ch.time;
    let first = 0,
      foes = 0;
    b.onStep = () => {
      if (!foes) foes = b.g.w.units.filter(q => q.team === 1).length;
      if (!first && b.g.u.dead) first = b.g.ch.time - t0;
    };
    out.push({ ...b.runZone(z, { share: 0.75, maxT: 420 }), first, foes });
  }
  process.send({ cls, seed, out });
  process.disconnect!();
} else {
  const seeds = Array.from({ length: +(process.argv[2] ?? 8) }, (_, i) => 101 + i),
    zones = process.argv[3] ?? 'moor',
    jobs = seeds.flatMap(s => Object.keys(FIRST).map(c => [c, String(s), zones])),
    res: { cls: string; out: (Report & { first: number; foes: number })[] }[] = [];
  let live = 0;
  const show = () => {
    console.log(
      `hands ${HANDS}  few ${process.env.FEW ?? EASE.few}  soft ${process.env.SOFT ?? EASE.soft}   ${res.length} beginners`,
    );
    zones.split(',').forEach((z, i) => {
      console.log(z.padEnd(12) + 'deaths  none  7 or more  first at  foes  phials  level  minutes');
      for (const c of [...Object.keys(FIRST), 'all']) {
        const l = res.filter(r => c === 'all' || r.cls === c).map(r => r.out[i]),
          f = l.filter(r => r.first).map(r => r.first),
          share = (n: number) => `${Math.round((100 * n) / l.length)}%`.padStart(6);
        console.log(
          c.padEnd(12) +
            mean(l.map(r => r.deaths))
              .toFixed(2)
              .padStart(6) +
            share(l.filter(r => !r.deaths).length) +
            share(l.filter(r => r.deaths > 6).length).padStart(11) +
            (f.length ? `${Math.round(mean(f))} s` : '-').padStart(10) +
            mean(l.map(r => r.foes))
              .toFixed(0)
              .padStart(6) +
            mean(l.map(r => r.phials))
              .toFixed(1)
              .padStart(8) +
            mean(l.map(r => r.lvl))
              .toFixed(1)
              .padStart(7) +
            (mean(l.map(r => r.t)) / 60).toFixed(1).padStart(9),
        );
      }
    });
  };
  const next = () => {
    while (live < cpus().length && jobs.length) {
      live++;
      const c = fork(self, jobs.shift()!, { execArgv: process.execArgv });
      c.on('message', m => res.push(m as (typeof res)[0]));
      c.on('exit', () => {
        live--;
        next();
      });
    }
    if (!live && !jobs.length) show();
  };
  next();
}
