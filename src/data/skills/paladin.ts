import type { SkillDef, Unit } from '../../sim/types';
import type { World } from '../../sim/world';
import { grow, lin, cost, sd, spotAt, area, durn, dirX, dirY, reach, pct, sec, num, scale } from './util';
const C = 'paladin';
/** What the last of the three blows of a Litany gives back when it lands, in percent of full Life. */
export const AMEN = 0.8;
const ar = (u: any, r: number) => (r * (1 + (u?.st.area ?? 0) / 200)).toFixed(1);
export const riteRadius = (u: Unit | null) => 5 + (u?.st.light ?? 0) * 0.5;
const rad = (u: any) => ['Radius (your light)', riteRadius(u).toFixed(1)] as [string, string];
/** Rites: one burns at a time. When you change rites the last lingers at half strength (Afterglow). */
export const PALADIN: SkillDef[] = [
  {
    id: 'litany',
    name: 'Litany of Blows',
    cls: C,
    tree: 0,
    tier: 0,
    icon: 'litany',
    attack: true,
    weapon: 'melee',
    anim: 'flurry',
    time: 0.86,
    hit: 0.25,
    hits: [0.22, 0.48, 0.74],
    range: 1.5,
    mana: cost(1.8, 0.1),
    wd: lin(0.9, 0.047),
    syn: [
      ['charge', 4],
      ['riteembers', 3],
    ],
    desc: 'Three strikes, one breath, and amen.',
    info: () => [
      ['Strikes', '3'],
      ['If the third lands', `+${AMEN}% Life`],
    ],
    fire(w, u, aim, l, act) {
      const h = w.arc(u, reach(u) + 0.35, 80, () => sd(w, u, this, l), { skill: this.id, melee: true }, aim.a, 3);
      if (h.length && act.n === 3) w.heal(u, (u.maxHp * AMEN) / 100, true);
      w.emit('swing', { u: u.id });
    },
  },
  {
    id: 'charge',
    name: 'Penitent Charge',
    cls: C,
    tree: 0,
    tier: 1,
    icon: 'charge',
    attack: true,
    weapon: 'melee',
    anim: 'charge',
    time: 0.75,
    hit: 0,
    range: 9,
    uninterruptible: true,
    mana: cost(5, 0.2),
    cd: l => Math.max(1.5, 4 - l * 0.1),
    wd: lin(1.7, 0.09),
    syn: [
      ['litany', 5],
      ['bulwark', 4],
    ],
    desc: 'Forgiveness at a dead run.',
    info: () => [
      ['Distance', '9'],
      ['Stuns', '0.6s'],
    ],
    fire(w, u, aim, l, act) {
      const S = this;
      const D = Math.min(9, Math.hypot(aim.x - u.x, aim.y - u.y) + 0.6);
      act.move = w.dash(u, aim.a, Math.max(2, D), 17, {
        hitR: 0.95,
        onHit: (w, u, t) => w.hit(u, t, sd(w, u, S, l), { skill: S.id, melee: true, knock: 8, stun: 0.6, heavy: true }),
      });
      act.move.t0 = act.t;
      act.move.t1 = act.t + Math.max(2, D) / 17;
      act.dur = act.move.t1 + 0.14;
      w.fx('dust', u.x, u.y);
    },
  },
  {
    id: 'censer',
    name: 'Censer',
    cls: C,
    tree: 0,
    tier: 2,
    icon: 'censer',
    spell: true,
    anim: 'cast',
    time: 0.62,
    hit: 0.42,
    range: 3,
    self: true,
    mana: cost(4, 0.23),
    dmg: l => ({ rad: grow(7.2, l), fire: grow(3, l) }),
    syn: [
      ['sunlance', 5],
      ['hallowedground', 5],
    ],
    desc: 'A burning censer swings out from you in a widening spiral. Mind the smoke.',
    info: () => [['Swings for', '3.4s']],
    fire(w, u, aim, l) {
      const cx = u.x,
        cy = u.y;
      let a = aim.a;
      const S = this;
      w.shoot(u, {
        a,
        speed: 0.01,
        art: 'censer',
        dmg: sd(w, u, S, l),
        opts: { skill: S.id, spell: true, burn: 0.15 },
        pierce: 999,
        rehit: 0.45,
        life: 3.4,
        r: 0.6,
        ghost: true,
        onTick: (_w, p, dt) => {
          const r = 0.95 + p.t * 0.95;
          a += (9.5 / r) * dt;
          p.x = cx + dirX(a) * r;
          p.y = cy + dirY(a) * r;
          p.vx = p.vy = 0.001;
        },
      });
      w.emit('shoot', { u: u.id, art: 'censer' });
    },
  },
  {
    id: 'bulwark',
    name: 'Bulwark',
    cls: C,
    tree: 0,
    tier: 3,
    icon: 'bulwark',
    passive: true,
    desc: 'What breaks on your shield breaks into light. Needs a shield.',
    mods: (l, u) =>
      u.data.hasShield
        ? [
            ['block', 6 + (30 * l) / (l + 12)],
            ['armorPct', 8 + 2 * l],
          ]
        : [['armorPct', 4 + l]],
    info: l => [
      ['Block chance', '+' + pct(6 + (30 * l) / (l + 12))],
      ['Flash on block', num(grow(5, l)) + ' radiant'],
    ],
  },
  {
    id: 'executionbell',
    name: 'Execution Bell',
    cls: C,
    tree: 0,
    tier: 4,
    icon: 'executionbell',
    spell: true,
    anim: 'castUp',
    time: 0.95,
    hit: 0.5,
    range: 9,
    mana: cost(20, 0.9),
    cd: l => Math.max(5, 10 - l * 0.2),
    dmg: l => ({ rad: grow(18, l), phys: grow(9, l) }),
    syn: [
      ['censer', 5],
      ['daybreak', 5],
      ['charge', 3],
    ],
    desc: 'It fell from the tower the night the sun did. It has been falling since.',
    info: (_l, u) => [
      ['Radius', ar(u, 3.4)],
      ['Stuns', '1.6s'],
    ],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 9),
        r = area(u, 3.4);
      w.fx('bigbell', p.x, p.y, { r, dur: 0.85 });
      w.zone({
        owner: u,
        x: p.x,
        y: p.y,
        r,
        dur: 0.05,
        delay: 0.85,
        tick: 9,
        art: 'none',
        onTick: (w, z) => {
          w.fx('bellhit', z.x, z.y, { r });
          w.emit('shake', { a: 0.4, x: z.x, y: z.y });
          w.circle(u, z.x, z.y, r, () => sd(w, u, S, l), { skill: S.id, spell: true, stun: 1.6, heavy: true });
        },
      });
    },
  },
  {
    id: 'riteembers',
    name: 'Rite of Embers',
    cls: C,
    tree: 1,
    tier: 0,
    icon: 'riteembers',
    aura: true,
    self: true,
    range: 0,
    dmg: l => ({ fire: grow(1.5, l) }),
    syn: [['ritenoon', 6]],
    desc: 'Your blade remembers fire, and so does the air around you.',
    mods: l => [['fireAdd', 1.5 + grow(1.1, l)]],
    info: (l, u) => [['Adds to attacks', num(1.5 + grow(1.1, l)) + ' fire'], ['Pulse', 'every 0.8s'], rad(u)],
  },
  {
    id: 'ritevigil',
    name: 'Rite of Vigil',
    cls: C,
    tree: 1,
    tier: 1,
    icon: 'ritevigil',
    aura: true,
    self: true,
    range: 0,
    desc: 'Stand the watch. Whatever comes, comes slower and goes home.',
    mods: l => [
      ['armorPct', 20 + 6 * l],
      ['resAll', 5 + (35 * l) / (l + 12)],
      ['lifeRegenPct', 0.3 + 0.05 * l],
    ],
    info: (l, u) => [
      ['Armour', '+' + pct(20 + 6 * l)],
      ['All resistances', '+' + pct(5 + (35 * l) / (l + 12))],
      ['Life per second', (0.3 + 0.05 * l).toFixed(2) + '%'],
      rad(u),
    ],
  },
  {
    id: 'riteprocession',
    name: 'Rite of Procession',
    cls: C,
    tree: 1,
    tier: 2,
    icon: 'riteprocession',
    aura: true,
    self: true,
    range: 0,
    desc: 'The dead walk slowly. You need not.',
    mods: l => [
      ['ms', 8 + (26 * l) / (l + 14)],
      ['ias', 8 + 1.7 * l],
      ['fcr', 8 + 1.7 * l],
    ],
    info: (l, u) => [
      ['Movement', '+' + pct(8 + (26 * l) / (l + 14))],
      ['Attack and cast speed', '+' + pct(8 + 1.7 * l)],
      rad(u),
    ],
  },
  {
    id: 'ritepenance',
    name: 'Rite of Penance',
    cls: C,
    tree: 1,
    tier: 3,
    icon: 'ritepenance',
    aura: true,
    self: true,
    range: 0,
    desc: 'Let them share what they give.',
    mods: l => [
      ['thornsPct', 60 + 22 * l],
      ['thorns', grow(2.5, l)],
    ],
    info: (l, u) => [['Returned damage', pct(60 + 22 * l)], ['Nearby foes slowed', pct(15 + 0.8 * l)], rad(u)],
  },
  {
    id: 'ritenoon',
    name: 'Rite of Noon',
    cls: C,
    tree: 1,
    tier: 4,
    icon: 'ritenoon',
    aura: true,
    self: true,
    range: 0,
    dmg: l => ({ rad: grow(4.4, l) }),
    syn: [
      ['riteembers', 6],
      ['sunlance', 4],
    ],
    desc: 'You carry a noon with you. They were not expecting one.',
    mods: l => [
      ['radPct', 5 + 3 * l],
      ['light', 2],
    ],
    info: (l, u) => [['Pulse', 'every 1s'], ['Radiant damage', '+' + pct(5 + 3 * l)], rad(u)],
  },
  {
    id: 'sunlance',
    name: 'Sunlance',
    cls: C,
    tree: 2,
    tier: 0,
    icon: 'sunlance',
    spell: true,
    anim: 'throw',
    time: 0.74,
    hit: 0.45,
    range: 12,
    mana: cost(2.8, 0.28),
    dmg: l => ({ rad: grow(8.7, l) }),
    syn: [
      ['daybreak', 6],
      ['ritenoon', 5],
    ],
    desc: 'A length of daylight, thrown. Passes through the dead and mends the living.',
    info: l => [['Heals allies for', num(grow(4, l))]],
    fire(w, u, aim, l) {
      w.shoot(u, {
        a: aim.a,
        speed: 19,
        art: 'sunlance',
        dmg: sd(w, u, this, l),
        opts: { skill: this.id, spell: true },
        pierce: 6,
        life: 0.75,
        r: 0.34,
      });
      for (const t of w.near(u.x + dirX(aim.a) * 4, u.y + dirY(aim.a) * 4, 4.5, 0, []))
        if (t !== u) w.heal(t, grow(4, l));
      w.emit('shoot', { u: u.id, art: 'sunlance' });
    },
  },
  {
    id: 'hallowedground',
    name: 'Hallowed Ground',
    cls: C,
    tree: 2,
    tier: 1,
    icon: 'hallowedground',
    spell: true,
    anim: 'castDown',
    time: 0.7,
    hit: 0.45,
    range: 0,
    self: true,
    mana: cost(8, 0.35),
    cd: () => 5,
    dmg: l => ({ rad: grow(3.5, l) }),
    syn: [
      ['sunlance', 5],
      ['censer', 5],
    ],
    desc: 'You bless the spot you are standing on. Somebody ought to.',
    info: (l, u) => [
      ['Radius', ar(u, 3.3)],
      ['Heals you', (0.9 + 0.045 * l).toFixed(1) + '% each half second'],
      ['Lasts', sec(durn0(u, 6))],
    ],
    fire(w, u, _a, l) {
      const S = this;
      const r = area(u, 3.3);
      w.zone({
        owner: u,
        x: u.x,
        y: u.y,
        r,
        dur: durn(u, 6),
        tick: 0.5,
        art: 'hallowed',
        onTick: (w, z) => {
          w.circle(u, z.x, z.y, r, () => sd(w, u, S, l), { skill: S.id, spell: true, noCrit: false });
          for (const t of w.near(z.x, z.y, r, 0, [])) w.heal(t, t.maxHp * (0.009 + 0.00045 * l), true);
        },
      });
    },
  },
  {
    id: 'candleward',
    name: 'Candle Ward',
    cls: C,
    tree: 2,
    tier: 2,
    icon: 'candleward',
    spell: true,
    anim: 'cast',
    time: 0.5,
    hit: 0.4,
    range: 0,
    self: true,
    mana: cost(10, 0.4),
    cd: l => Math.max(6, 13 - l * 0.25),
    syn: [],
    desc: 'Seven candles between you and it.',
    info: (l, u) => [
      ['Absorbs', num(grow(17, l) * (1 + (u?.st.radPct ?? 0) / 250))],
      ['Lasts', sec(durn0(u, 12))],
    ],
    fire(w, u, _a, l) {
      w.fx('ward', u.x, u.y, { u: u.id });
      const v = grow(17, l) * (1 + u.st.radPct / 250);
      for (const t of [u, ...w.near(u.x, u.y, 6, 0, [])])
        w.buff(t, {
          id: 'candleward',
          name: this.name,
          icon: this.icon,
          dur: durn(u, 12),
          absorb: t === u ? v : v * 0.5,
          mods: [['resAll', 10]],
          art: 'ward',
        });
    },
  },
  {
    id: 'turndead',
    name: 'Turn the Dead',
    cls: C,
    tree: 2,
    tier: 3,
    icon: 'turndead',
    spell: true,
    anim: 'castUp',
    time: 0.75,
    hit: 0.45,
    range: 0,
    self: true,
    mana: cost(12, 0.5),
    cd: l => Math.max(5, 11 - l * 0.25),
    dmg: l => ({ rad: grow(5, l) }),
    syn: [
      ['hallowedground', 4],
      ['sunlance', 4],
    ],
    desc: 'Tell them they are dead. Some will take it badly.',
    info: (l, u) => [
      ['Radius', ar(u, 5.5)],
      ['Marked dead burst for', pct(14 + 0.8 * l) + ' of their life'],
    ],
    fire(w, u, _a, l) {
      const r = area(u, 5.5);
      const S = this;
      w.fx('nova', u.x, u.y, { r, e: 'rad' });
      w.circle(
        u,
        u.x,
        u.y,
        r,
        () => sd(w, u, S, l),
        { skill: S.id, spell: true },
        t => {
          if (t.dead) return;
          if (t.rank < 2 && t.tags.includes('undead')) t.fear = 2;
          const mh = t.maxHp;
          w.buff(t, {
            id: 'turned',
            dur: 8,
            debuff: true,
            mods: [['dmgTaken', 8]],
            data: {
              onDeath: (w: World, d: Unit) => {
                w.fx('blast', d.x, d.y, { r: 2.4, e: 'rad' });
                w.circle(u, d.x, d.y, 2.4, { rad: mh * (0.14 + 0.008 * l) }, { proc: true, spell: true });
              },
            },
          });
        },
      );
    },
  },
  {
    id: 'daybreak',
    name: 'Daybreak',
    cls: C,
    tree: 2,
    tier: 4,
    icon: 'daybreak',
    spell: true,
    anim: 'castUp',
    time: 0.9,
    hit: 0.5,
    range: 10,
    self: true,
    mana: cost(16, 0.85),
    cd: () => 2,
    dmg: l => ({ rad: grow(14, l) }),
    syn: [
      ['sunlance', 6],
      ['executionbell', 4],
    ],
    desc: 'For one moment it is morning, and morning is unkind.',
    info: l => [['Beams', num(6 + Math.floor(l / 3))]],
    fire(w, u, _a, l) {
      const c = w.near(u.x, u.y, 10, 1, []).filter(t => w.sees(u.x, u.y, t.x, t.y));
      w.rng.shuffle(c);
      let n = 6 + Math.floor(l / 3);
      let i = 0;
      const S = this;
      while (n-- > 0 && c.length) {
        const t = c[i++ % c.length];
        if (i > c.length * 2) break;
        w.zone({
          owner: u,
          x: t.x,
          y: t.y,
          r: 1.15,
          dur: 0.02,
          delay: 0.05 + i * 0.06,
          tick: 9,
          art: 'none',
          onTick: (w, z) => {
            w.fx('sunbeam', z.x, z.y, { r: 1.15 });
            w.circle(u, z.x, z.y, area(u, 1.15), () => sd(w, u, S, l), { skill: S.id, spell: true });
          },
        });
      }
    },
  },
];
/** One pulse of an aura; `k` is strength (Afterglow runs at half). Called every 0.25s with accumulated phase. */
export function ritePulse(w: World, u: Unit, id: string, l: number, k: number, phase: number) {
  const s = PALADIN.find(q => q.id === id)!;
  const r = riteRadius(u);
  const every = (n: number) => phase % n === 0;
  if (id === 'riteembers' && every(3)) {
    for (const t of w.near(u.x, u.y, r, 1, []))
      if (w.sees(u.x, u.y, t.x, t.y))
        w.hit(u, t, scale(sd(w, u, s, l), k), { proc: true, spell: true, quiet: true, burn: 0.3, skill: id });
  }
  if (id === 'ritenoon' && every(4)) {
    w.fx('nova', u.x, u.y, { r, e: 'rad', soft: 1 });
    for (const t of w.near(u.x, u.y, r, 1, []))
      if (w.sees(u.x, u.y, t.x, t.y))
        w.hit(u, t, scale(sd(w, u, s, l), k * (t.tags.includes('undead') ? 1.35 : 1)), {
          proc: true,
          spell: true,
          skill: id,
        });
  }
  if (id === 'ritepenance' && every(2))
    for (const t of w.near(u.x, u.y, r, 1, []))
      w.buff(t, {
        id: 'penance',
        dur: 0.8,
        mods: [
          ['ms', -(15 + 0.8 * l) * k],
          ['ias', -(10 + 0.5 * l) * k],
        ],
        debuff: true,
      });
}
const durn0 = (u: any, t: number) => t * (1 + (u?.st.dur ?? 0) / 100);
