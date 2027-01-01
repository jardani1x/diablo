/**
 * How hard is the game for somebody ordinary, whoever they chose to be? Plays the first Night as every build, as three
 * people of different skill, and prints how often each of them dies in every place.
 *
 *   npx tsx tools/bot/people.ts [seeds] [slow|plain|keen|all] [classes|builds|all] [from] [to]
 *
 * bot.ts plays too well to say anything about that, and beginner.ts never learns a skill. These spend their points and
 * wear what they find, as people do, but they look up only so often, their thumb is in the wrong place some of the time,
 * they see only some of what is marked on the floor, and they drink late. They are a guess at people, not people: good
 * for "harder for her than for him" and "harder here than there", not for "fun".
 *
 * Few of them die as things are, which says little about who is nearest to it. HARD=2 lets every monster hit twice as
 * hard, for the trial only, and MERCY=0 leaves out what is given to whoever keeps falling in one place, which would
 * hide the very thing looked for. FIRST=901 plays other evenings than the ones the numbers were tuned on.
 */
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Bot, BUILDS, mean, type Report } from './bot';
import { ROUTE } from './campaign';
import { wearable } from '../../src/sim/character';
import { MERCY } from '../../src/sim/ease';
import { CARRIES } from '../../src/sim/target';
import { CLASS_IDS } from '../../src/data/classes';
import { NIGHTS } from '../../src/data/zones';

export interface Person {
  /** Seconds between one look at the screen and the next. */
  look: number;
  /** The share of those in which the thumb does what it should. */
  hands: number;
  /** The share of marks on the floor that are noticed in time. */
  eyes: number;
  /** How often one thinks of stepping back from whoever bites, instead of standing and shooting. */
  feet: number;
  /** Drinks below this share of Life, and so many seconds after. */
  drink: number;
  late: number;
}
export const PEOPLE: Record<string, Person> = {
  slow: { look: 0.6, hands: 0.3, eyes: 0.15, feet: 0.1, drink: 0.3, late: 0.9 },
  plain: { look: 0.5, hands: 0.45, eyes: 0.35, feet: 0.3, drink: 0.35, late: 0.6 },
  keen: { look: 0.3, hands: 0.75, eyes: 0.7, feet: 0.7, drink: 0.45, late: 0.3 },
};

const SPENDS = ['fanofknives', 'lastrites'];

export class Somebody extends Bot {
  private next = 0;
  private low = 0;
  private missed = new Map<number, boolean>();
  constructor(
    build: string,
    seed: number,
    public who: Person,
  ) {
    super(build, seed);
  }
  /** New things are tried on in town and when the bag is full, not in the middle of a fight. In town a better weapon may be bought. */
  gear() {
    const g = this.g,
      town = g.zone.id === 'lanthorn';
    if (!town && !this.full) return;
    super.gear();
    if (!town) return;
    for (const it of [...g.shop('dunstan')])
      if (this.b.fam?.includes(it.fam) && !wearable(g.ch, it, 'weapon')) {
        const c = g.preview(it, 'weapon');
        if (c && c.dps > 12 && c.tough > -10 && g.buy('dunstan', it)) super.gear();
      }
  }
  /** Nobody makes a living out of a leap: what carries one into the middle of them is for now and then. */
  protected attacks() {
    return super.attacks().filter(id => !CARRIES.has(id));
  }
  /** The one with the most points in it, mostly; the others are remembered now and then. */
  protected choose(opts: string[]) {
    let main = this.g.ch.binds[0];
    // what spends Threads is not thrown before there are some: that much of the rule is read
    if (main && SPENDS.includes(main) && (this.g.u.data.threads ?? 0) < 3 && opts.includes('twinfangs'))
      main = 'twinfangs';
    const some = this.r.chance(0.15) ? opts : opts.filter(id => !CARRIES.has(id));
    if (main && some.includes(main) && this.r.chance(0.7)) return main;
    return this.r.pick(some.length ? some : opts);
  }
  protected thirsty() {
    const u = this.g.u,
      t = this.g.w.time;
    if (u.hp > u.maxHp * this.who.drink || !this.g.ch.red) this.low = 0;
    else if (!this.low || this.low > t + 5) this.low = t + this.who.late;
    else if (t >= this.low) {
      this.low = t + 1.5;
      return true;
    }
    return false;
  }
  drain() {
    const n = this.warns.length;
    super.drain();
    // a mark is seen or it is not: all of a line, or none of it
    for (const q of this.warns.slice(n)) if (!this.missed.has(q.t)) this.missed.set(q.t, !this.r.chance(this.who.eyes));
    this.warns = this.warns.filter(q => !this.missed.get(q.t));
    if (this.missed.size > 200) this.missed.clear();
  }
  think(goal: () => { x: number; y: number } | null) {
    const g = this.g,
      u = g.u,
      I = g.ctl.i,
      t = g.w.time;
    if (!u.dead && t < this.next && this.next - t < 1) {
      // the thumb stays where it is. It follows whoever it is on, as the game does for it
      const f = I.unit != null ? g.w.get(I.unit) : null;
      if (f && !f.dead) {
        I.ax = f.x;
        I.ay = f.y;
      } else if (f) I.hold = null;
      if (this.thirsty()) I.press.push('red');
      return;
    }
    this.next = t + this.who.look * (0.75 + this.r.next() * 0.5);
    const keep = this.b.keep;
    if (!this.r.chance(this.who.feet)) this.b = { ...this.b, keep: 0 };
    this.opt.smart = this.r.chance(this.who.feet) || this.warns.length > 0;
    super.think(goal);
    this.b = { ...this.b, keep };
    if (u.dead || I.hold == null || this.r.chance(this.who.hands)) return;
    // in the wrong place: half the time it does nothing, and half the time one runs off somewhere
    I.hold = null;
    I.unit = null;
    if (this.r.chance(0.5)) {
      const a = this.r.next() * 6.283;
      I.mx = Math.sin(a);
      I.my = Math.cos(a);
    }
  }
}

interface Out {
  who: string;
  build: string;
  /** `hurt` is everything that was taken, counted in whole lives: it says more than deaths do, which come in heaps. */
  out: (Report & { by: Record<string, number>; first: number; hurt: number })[];
}
const self = fileURLToPath(import.meta.url);
if (process.argv[1] !== self) {
  // only the people are wanted
} else if (process.send) {
  NIGHTS[0].dmg *= +(process.env.HARD ?? 1);
  if (process.env.MERCY === '0') MERCY.first = MERCY.most = 0;
  process.on('message', (m: { who: string; build: string; seed: number; from: number; to: number } | 0) => {
    if (!m) return process.exit(0);
    const b = new Somebody(m.build, m.seed, PEOPLE[m.who]),
      out: Out['out'] = [];
    for (const [z, share, t] of ROUTE.slice(m.from, m.to)) {
      b.town();
      const by: Record<string, number> = {},
        t0 = b.g.ch.time;
      let was = false,
        first = 0,
        hurt = 0,
        last: string[] = [];
      b.onEvent = e => {
        if (e.t !== 'hit' || e.u !== b.g.u.id) return;
        last = [...last.slice(-5), (e.src && b.g.w.get(e.src)?.def) || 'floor'];
        hurt += e.d / b.g.u.maxHp;
      };
      b.onStep = () => {
        const d = b.g.u.dead;
        if (d && !was) {
          first ||= b.g.ch.time - t0;
          const k = last[last.length - 1] ?? '?';
          by[k] = (by[k] ?? 0) + 1;
        }
        was = d;
      };
      const r = b.runZone(z, { share, maxT: t });
      out.push({ ...r, by, first, hurt: Math.round(hurt * 100) / 100 });
    }
    process.send!({ who: m.who, build: m.build, out } satisfies Out);
  });
} else {
  const [, , n = '4', who = 'plain', what = 'all', from = '0', to = String(ROUTE.length)] = process.argv,
    folk = who === 'all' ? Object.keys(PEOPLE) : who.split(','),
    builds = Object.keys(BUILDS).filter(
      b => what === 'all' || what.split(',').some(w => b === w || b.startsWith(w + ':')),
    ),
    jobs = Array.from({ length: +n }, (_, i) => +(process.env.FIRST ?? 301) + i).flatMap(seed =>
      folk.flatMap(w => builds.map(build => ({ who: w, build, seed, from: +from, to: +to }))),
    ),
    res: Out[] = [],
    t0 = Date.now();
  const show = () => {
    const places = ROUTE.slice(+from, +to).map(r => r[0]);
    if (process.env.JSON) {
      console.log(JSON.stringify(res));
      return;
    }
    for (const w of folk) {
      const l = res.filter(r => r.who === w);
      console.log(`\n${w}: deaths in each place, mean of ${+n} tries for every build`);
      console.log(''.padEnd(17) + places.map(z => z.slice(0, 7).padStart(8)).join('') + '     all');
      const row = (name: string, q: Out[], f: (r: Out['out'][0]) => number = r => r.deaths, d = 1) =>
        console.log(
          name.padEnd(17) +
            places
              .map((_, i) =>
                mean(q.map(r => f(r.out[i])))
                  .toFixed(d)
                  .padStart(8),
              )
              .join('') +
            mean(q.map(r => r.out.reduce((a, o) => a + f(o), 0)))
              .toFixed(1)
              .padStart(8),
        );
      for (const c of CLASS_IDS) {
        const q = l.filter(r => r.build.startsWith(c));
        if (!q.length) continue;
        row(c.toUpperCase(), q);
        for (const b of builds.filter(b => b.startsWith(c)))
          row(
            '  ' + b.split(':')[1],
            l.filter(r => r.build === b),
          );
      }
      row('everybody', l);
      for (const c of CLASS_IDS) {
        const q = l.filter(r => r.build.startsWith(c));
        if (q.length) row(`lives, ${c}`, q, r => r.hurt);
      }
      row('level', l, r => r.lvl, 0);
      row('minutes', l, r => r.t / 60);
      row('red phials', l, r => r.phials);
      console.log(
        'who did it: ' +
          places
            .map((z, i) => {
              const by: Record<string, number> = {};
              for (const r of l) for (const k in r.out[i].by) by[k] = (by[k] ?? 0) + r.out[i].by[k];
              const t = Object.entries(by).sort((a, b) => b[1] - a[1]);
              return t.length
                ? `${z}: ${t
                    .slice(0, 3)
                    .map(([k, v]) => `${k} ${v}`)
                    .join(', ')}`
                : '';
            })
            .filter(Boolean)
            .join('; '),
      );
    }
    console.log(`\n${res.length} campaigns in ${Math.round((Date.now() - t0) / 1000)} s`);
  };
  let live = 0;
  for (let i = 0; i < Math.min(cpus().length, jobs.length); i++) {
    live++;
    const c = fork(self, [], { execArgv: process.execArgv });
    c.send(jobs.shift()!);
    c.on('message', m => {
      res.push(m as Out);
      const j = jobs.shift();
      c.send(j ?? 0);
    });
    c.on('exit', () => {
      if (!--live) show();
    });
  }
}
