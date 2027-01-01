import type { SkillDef } from '../../sim/types';
import { grow, lin, cost, sd, spotAt, area, durn, facing, dirX, dirY, reach, pct, sec, num, hard, TAU } from './util';
const C = 'druid';
const ar = (u: any, r: number) => (r * (1 + (u?.st.area ?? 0) / 200)).toFixed(1);
const durn0 = (u: any, t: number) => t * (1 + (u?.st.dur ?? 0) / 100);
/** Skins: wolf and bear skills change your shape by themselves. Every change puts you in Fresh Skin (+20% damage, 5s). */
export const DRUID: SkillDef[] = [
  {
    id: 'rend',
    name: 'Rend',
    cls: C,
    tree: 0,
    tier: 0,
    icon: 'rend',
    form: 'wolf',
    attack: true,
    anim: 'claw',
    time: 0.56,
    hit: 0.42,
    range: 1.5,
    mana: cost(1.6, 0.1),
    wd: lin(1.12, 0.055),
    syn: [
      ['moonrush', 4],
      ['oldhunger', 3],
    ],
    desc: 'Wolf. Quick claws that open them and close you.',
    info: () => [
      ['Bleeding', '30% over 4s'],
      ['Life stolen', '4% of damage'],
    ],
    fire(w, u, aim, l) {
      w.arc(
        u,
        reach(u) + 0.4,
        100,
        () => sd(w, u, this, l),
        { skill: this.id, melee: true, bleed: 0.3, leech: 0.04 },
        aim.a,
      );
      w.emit('swing', { u: u.id, claw: 1 });
    },
  },
  {
    id: 'maul',
    name: 'Maul',
    cls: C,
    tree: 0,
    tier: 1,
    icon: 'maul',
    form: 'bear',
    attack: true,
    anim: 'slam',
    time: 0.92,
    hit: 0.46,
    range: 1.9,
    mana: cost(3, 0.15),
    wd: lin(1.6, 0.082),
    syn: [
      ['rend', 4],
      ['landslip', 4],
    ],
    desc: 'Bear. Put both paws through the problem.',
    info: (_l, u) => [
      ['Radius', ar(u, 2.1)],
      ['Stuns', '0.5s'],
    ],
    fire(w, u, aim, l) {
      const x = u.x + dirX(aim.a) * 1.3,
        y = u.y + dirY(aim.a) * 1.3,
        r = area(u, 2.1);
      w.fx('slam', x, y, { r });
      w.emit('shake', { a: 0.12, x, y });
      w.circle(u, x, y, r, () => sd(w, u, this, l), { skill: this.id, melee: true, stun: 0.5, knock: 3, heavy: true });
    },
  },
  {
    id: 'moonrush',
    name: 'Moonrush',
    cls: C,
    tree: 0,
    tier: 2,
    icon: 'moonrush',
    form: 'wolf',
    attack: true,
    anim: 'leap',
    time: 0.5,
    hit: 0,
    range: 8,
    uninterruptible: true,
    mana: cost(5, 0.15),
    cd: l => Math.max(2, 5 - l * 0.11),
    wd: lin(1.85, 0.095),
    syn: [
      ['rend', 5],
      ['skinningwind', 3],
    ],
    desc: 'Wolf. Cross the field in one breath. A kill lets you breathe again.',
    info: () => [
      ['Critical chance', '+25%'],
      ['On kill', 'ready at once'],
    ],
    fire(w, u, aim, l, act) {
      const S = this;
      const t = aim.target;
      const d = Math.min(8, Math.max(1.5, Math.hypot(aim.x - u.x, aim.y - u.y) - (t ? t.r : 0)));
      act.move = w.dash(u, aim.a, d, 21, {
        hitR: 0.8,
        onHit: (w, u, t) => {
          w.hit(u, t, sd(w, u, S, l), { skill: S.id, melee: true, critBonus: 25, bleed: 0.2 });
          if (t.dead) u.cds[S.id] = 0;
        },
      });
      act.move.t0 = act.t;
      act.move.t1 = act.t + d / 21;
      act.dur = act.move.t1 + 0.12;
      u.invuln = Math.max(u.invuln, d / 21);
      w.fx('dust', u.x, u.y);
    },
  },
  {
    id: 'thickblood',
    name: 'Thick Blood',
    cls: C,
    tree: 0,
    tier: 3,
    icon: 'thickblood',
    passive: true,
    desc: 'The skins get harder to take off. That is mostly good.',
    mods: (l, u) => {
      const k = u.form && u.form !== 'human' ? 1.6 : 1;
      return [
        ['lifePct', (4 + 1.2 * l) * k],
        ['armorPct', (8 + 3 * l) * k],
        ['physPct', 3 + 2.4 * l],
      ];
    },
    info: l => [
      ['Life', '+' + pct(4 + 1.2 * l)],
      ['Armour', '+' + pct(8 + 3 * l)],
      ['Physical damage', '+' + pct(3 + 2.4 * l)],
      ['In beast skin', 'life and armour x1.6'],
    ],
  },
  {
    id: 'oldhunger',
    name: 'The Old Hunger',
    cls: C,
    tree: 0,
    tier: 4,
    icon: 'oldhunger',
    form: 'any',
    spell: true,
    anim: 'howl',
    time: 0.7,
    hit: 0.4,
    range: 0,
    self: true,
    mana: cost(16, 0.4),
    cd: l => Math.max(14, 26 - l * 0.4),
    desc: 'Remember what you were before you were anyone.',
    info: (l, u) => [
      ['Attack speed', '+' + pct(20 + 1.4 * l)],
      ['Damage', '+' + pct(12 + 2 * l)],
      ['Life stolen', (4 + 0.35 * l).toFixed(1) + '%'],
      ['Lasts', sec(durn0(u, 11))],
    ],
    fire(w, u, _a, l) {
      w.fx('shout', u.x, u.y, { r: 4, c: 'moon' });
      if (!u.form || u.form === 'human') u.data.setForm?.(w, u, 'wolf');
      w.buff(u, {
        id: 'oldhunger',
        name: this.name,
        icon: this.icon,
        dur: durn(u, 11),
        mods: [
          ['ias', 20 + 1.4 * l],
          ['allPct', 12 + 2 * l],
          ['ll', 4 + 0.35 * l],
        ],
        art: 'moon',
        data: { big: 1 },
      });
    },
  },
  {
    id: 'corpsebriar',
    name: 'Corpse-briar',
    cls: C,
    tree: 1,
    tier: 0,
    icon: 'corpsebriar',
    spell: true,
    form: 'human',
    anim: 'castDown',
    time: 0.62,
    hit: 0.42,
    range: 8,
    minion: true,
    mana: cost(5, 0.3),
    dmg: l => ({ phys: grow(5.7, l), pois: grow(2, l) }),
    syn: [
      ['strangleroot', 6],
      ['pack', 4],
    ],
    desc: 'It grows best where someone has already been planted.',
    info: l => [
      ['Briars', num(2 + Math.floor(l / 6))],
      ['Each lasts', sec(14)],
    ],
    fire(w, u, aim, l) {
      const p = spotAt(w, u, aim, 8);
      const d = grow(5.7, l) * (1 + (hard(u, 'strangleroot') * 6 + hard(u, 'pack') * 4) / 100);
      const m = w.summon(u, 'briar', p.x, p.y, {
        hp: grow(30, l),
        dmg: d,
        life: durn(u, 14),
        max: 2 + Math.floor(l / 6) + u.st.minMax,
      });
      if (m) {
        w.fx('roots', p.x, p.y, { r: 1 });
        m.data.onHit = (w: any, s: any, t: any) => w.poison(s, t, d * 0.9, 3);
      }
    },
  },
  {
    id: 'pack',
    name: 'Pack of the Weald',
    cls: C,
    tree: 1,
    tier: 1,
    icon: 'pack',
    spell: true,
    form: 'human',
    anim: 'howl',
    time: 0.8,
    hit: 0.45,
    range: 0,
    self: true,
    minion: true,
    mana: cost(14, 0.5),
    cd: () => 1,
    dmg: l => ({ phys: grow(4.6, l) }),
    syn: [
      ['corpsebriar', 4],
      ['rend', 5],
    ],
    desc: 'You call. What comes is not strictly dogs.',
    info: (l, u) => [
      ['Wolves', num(Math.min(6, 2 + Math.floor(l / 5)) + (u?.st.minMax ?? 0))],
      ['Each bites for', num(grow(4.6, l) * (1 + (u?.st.minDmg ?? 0) / 100))],
      ['Life', num(grow(30, l) * (1 + (u?.st.minLife ?? 0) / 100))],
    ],
    fire(w, u, _a, l) {
      const n = Math.min(6, 2 + Math.floor(l / 5)) + u.st.minMax;
      const d = grow(4.6, l) * (1 + (hard(u, 'corpsebriar') * 4 + hard(u, 'rend') * 5) / 100);
      const have = w.units.filter(q => !q.dead && q.owner === u && q.data.key === 'wolf').length;
      const k = have >= n ? n : n - have;
      for (let i = 0; i < k; i++) {
        const a = (i / k) * TAU;
        w.summon(u, 'wolf', u.x + Math.cos(a) * 1.7, u.y + Math.sin(a) * 1.7, {
          hp: grow(30, l),
          dmg: d,
          max: n,
          key: 'wolf',
        });
      }
      w.fx('shout', u.x, u.y, { r: 4, c: 'green' });
    },
  },
  {
    id: 'strangleroot',
    name: 'Strangleroot',
    cls: C,
    tree: 1,
    tier: 2,
    icon: 'strangleroot',
    spell: true,
    form: 'human',
    anim: 'castDown',
    time: 0.7,
    hit: 0.45,
    range: 10,
    mana: cost(9, 0.45),
    cd: () => 3,
    dmg: l => ({ pois: grow(3.2, l) }),
    syn: [
      ['corpsebriar', 6],
      ['elderbramble', 4],
    ],
    desc: 'The ground takes hold of them by the ankles, and then the knees.',
    info: (_l, u) => [
      ['Radius', ar(u, 2.7)],
      ['Holds', '1.5s'],
      ['Damage is per', 'half second, 4s'],
    ],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 10),
        r = area(u, 2.7);
      w.fx('roots', p.x, p.y, { r });
      w.circle(u, p.x, p.y, r, { phys: 1 }, { skill: S.id, spell: true, root: 1.5, quiet: true });
      w.zone({
        owner: u,
        x: p.x,
        y: p.y,
        r,
        dur: durn(u, 4),
        tick: 0.5,
        art: 'roots',
        onTick: (w, z) => w.circle(u, z.x, z.y, r, () => sd(w, u, S, l), { skill: S.id, spell: true, slow: 40 }),
      });
    },
  },
  {
    id: 'hartking',
    name: 'Hart-King',
    cls: C,
    tree: 1,
    tier: 3,
    icon: 'hartking',
    spell: true,
    form: 'human',
    anim: 'castUp',
    time: 0.9,
    hit: 0.5,
    range: 0,
    self: true,
    minion: true,
    mana: cost(24, 0.8),
    cd: () => 2,
    dmg: l => ({ phys: grow(11.5, l) }),
    syn: [
      ['pack', 6],
      ['thickblood', 3],
    ],
    desc: 'He is older than the parish. He has agreed to be seen with you.',
    info: l => [
      ['Your damage near him', '+' + pct(5 + l)],
      ['Life per second', (0.5 + 0.06 * l).toFixed(2) + '%'],
    ],
    fire(w, u, _a, l) {
      const d = grow(11.5, l) * (1 + (hard(u, 'pack') * 6 + hard(u, 'thickblood') * 3) / 100);
      const m = w.summon(u, 'hartking', u.x + 1.5, u.y + 1, { hp: grow(85, l), dmg: d, max: 1 });
      if (m)
        m.data.tick = (w: any, s: any, dt: number) => {
          s.data.auT = (s.data.auT ?? 0) - dt;
          if (s.data.auT <= 0) {
            s.data.auT = 0.5;
            if (Math.hypot(u.x - s.x, u.y - s.y) < 11)
              w.buff(u, {
                id: 'hartking',
                name: 'Hart-King',
                icon: 'hartking',
                dur: 1,
                mods: [
                  ['allPct', 5 + l],
                  ['lifeRegenPct', 0.5 + 0.06 * l],
                ],
              });
          }
        };
      w.fx('rise', u.x + 1.5, u.y + 1);
    },
  },
  {
    id: 'elderbramble',
    name: 'Elder Bramble',
    cls: C,
    tree: 1,
    tier: 4,
    icon: 'elderbramble',
    passive: true,
    desc: 'What you raise, you raise well. What dies, dies thorny.',
    mods: l => [
      ['minLife', 10 + 8 * l],
      ['minDmg', 8 + 6 * l],
      ['poisPct', 4 + 3 * l],
    ],
    info: l => [
      ['Companion life', '+' + pct(10 + 8 * l)],
      ['Companion damage', '+' + pct(8 + 6 * l)],
      ['Poison damage', '+' + pct(4 + 3 * l)],
    ],
  },
  {
    id: 'landslip',
    name: 'Landslip',
    cls: C,
    tree: 2,
    tier: 0,
    icon: 'landslip',
    spell: true,
    form: 'human',
    anim: 'throw',
    time: 0.75,
    hit: 0.45,
    range: 10,
    mana: cost(3.6, 0.42),
    dmg: l => ({ phys: grow(7, l) }),
    syn: [
      ['gale', 5],
      ['maul', 5],
    ],
    desc: 'You ask the hill for a favour. It sends a boulder.',
    info: () => [['Knocks aside', 'everything']],
    fire(w, u, aim, l) {
      w.shoot(u, {
        a: aim.a,
        speed: 8.5,
        art: 'boulder',
        dmg: sd(w, u, this, l),
        opts: { skill: this.id, spell: true, knock: 6, heavy: true },
        pierce: 99,
        life: 1.35,
        r: 0.62,
        size: 1.2,
      });
      w.emit('shoot', { u: u.id, art: 'boulder' });
    },
  },
  {
    id: 'gale',
    name: 'Gale',
    cls: C,
    tree: 2,
    tier: 1,
    icon: 'gale',
    spell: true,
    form: 'human',
    anim: 'cast',
    time: 0.7,
    hit: 0.42,
    range: 9,
    mana: cost(5.5, 0.45),
    dmg: l => ({ phys: grow(2.5, l), cold: grow(1.8, l) }),
    syn: [
      ['landslip', 5],
      ['skinningwind', 6],
    ],
    desc: 'Small bad-tempered winds with nowhere to be.',
    info: l => [['Twisters', num(2 + Math.floor(l / 5))]],
    fire(w, u, aim, l) {
      const n = 2 + Math.floor(l / 5);
      for (let i = 0; i < n; i++) {
        let s = w.rng.next() * 9;
        w.shoot(u, {
          a: aim.a + (i - (n - 1) / 2) * 0.32,
          speed: 5,
          art: 'twister',
          dmg: sd(w, u, this, l),
          opts: { skill: this.id, spell: true, chill: 1 },
          pierce: 999,
          rehit: 0.4,
          life: 2.6,
          r: 0.6,
          onTick: (_w, p, dt) => {
            s += dt;
            const a = facing(p.vx, p.vy) + Math.sin(s * 5 + i) * dt * 4.2,
              v = Math.hypot(p.vx, p.vy);
            p.vx = dirX(a) * v;
            p.vy = dirY(a) * v;
          },
        });
      }
      w.emit('shoot', { u: u.id, art: 'twister' });
    },
  },
  {
    id: 'thunderwood',
    name: 'Thunderwood',
    cls: C,
    tree: 2,
    tier: 2,
    icon: 'thunderwood',
    spell: true,
    form: 'human',
    anim: 'castUp',
    time: 0.8,
    hit: 0.48,
    range: 11,
    mana: cost(9, 0.6),
    dmg: l => ({ light: grow(8.5, l) }),
    syn: [
      ['gale', 5],
      ['drowningseason', 5],
    ],
    desc: 'Lightning loves a tall thing. You decide what is tall.',
    info: l => [['Strikes', num(3 + Math.floor(l / 6))]],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 11);
      const n = 3 + Math.floor(l / 6);
      const c = w.near(p.x, p.y, 3.6, 1, []);
      for (let i = 0; i < n; i++) {
        const t = c.length ? c[i % c.length] : null;
        const x = t ? t.x : p.x + w.rng.range(-2, 2),
          y = t ? t.y : p.y + w.rng.range(-2, 2);
        w.zone({
          owner: u,
          x,
          y,
          r: 1.3,
          dur: 0.02,
          delay: 0.04 + i * 0.13,
          tick: 9,
          art: 'none',
          onTick: (w, z) => {
            w.fx('strike', z.x, z.y);
            w.circle(u, z.x, z.y, area(u, 1.3), () => sd(w, u, S, l), { skill: S.id, spell: true, stun: 0.15 });
          },
        });
      }
    },
  },
  {
    id: 'skinningwind',
    name: 'Skinning Wind',
    cls: C,
    tree: 2,
    tier: 3,
    icon: 'skinningwind',
    spell: true,
    form: 'any',
    anim: 'castUp',
    time: 0.7,
    hit: 0.45,
    range: 0,
    self: true,
    mana: cost(16, 0.8),
    cd: () => 9,
    dmg: l => ({ phys: grow(1.5, l), cold: grow(2, l) }),
    syn: [
      ['gale', 6],
      ['landslip', 4],
    ],
    desc: 'You are the still part. Everything else is the wind.',
    info: (l, u) => [
      ['Radius', ar(u, 3.6)],
      ['Damage taken', '-' + pct(6 + 0.5 * l)],
      ['Lasts', sec(durn0(u, 10))],
    ],
    fire(w, u, _a, l) {
      const S = this;
      const r = area(u, 3.6),
        T = durn(u, 10);
      w.buff(u, { id: 'skinningwind', name: S.name, icon: S.icon, dur: T, mods: [['drPct', 6 + 0.5 * l]] });
      w.zone({
        owner: u,
        x: u.x,
        y: u.y,
        r,
        dur: T,
        tick: 0.4,
        art: 'hurricane',
        follow: u,
        onTick: (w, z) => {
          w.circle(u, z.x, z.y, r, () => sd(w, u, S, l), { skill: S.id, spell: true, chill: 1 });
        },
      });
    },
  },
  {
    id: 'drowningseason',
    name: 'Drowning Season',
    cls: C,
    tree: 2,
    tier: 4,
    icon: 'drowningseason',
    spell: true,
    form: 'any',
    anim: 'castUp',
    time: 0.95,
    hit: 0.5,
    range: 0,
    self: true,
    mana: cost(26, 1.1),
    cd: l => Math.max(14, 24 - l * 0.4),
    dmg: l => ({ light: grow(9, l), cold: grow(4, l) }),
    syn: [
      ['thunderwood', 6],
      ['skinningwind', 5],
    ],
    desc: 'It rains for a reason, once.',
    info: (l, u) => [
      ['Radius', ar(u, 7)],
      ['Strikes every', sec(Math.max(0.2, 0.45 - 0.01 * l))],
      ['Lasts', sec(durn0(u, 12))],
    ],
    fire(w, u, _a, l) {
      const S = this;
      const r = area(u, 7);
      w.zone({
        owner: u,
        x: u.x,
        y: u.y,
        r,
        dur: durn(u, 12),
        tick: Math.max(0.2, 0.45 - 0.01 * l),
        art: 'storm',
        follow: u,
        onTick: (w, z) => {
          const c = w.near(z.x, z.y, r, 1, []);
          if (!c.length) return;
          for (const t of c)
            if (w.rng.chance(0.3)) w.buff(t, { id: 'slow', dur: 1, mods: [['ms', -30]], debuff: true });
          const t = w.rng.pick(c);
          w.fx('strike', t.x, t.y);
          w.circle(u, t.x, t.y, area(u, 1.4), () => sd(w, u, S, l), { skill: S.id, spell: true });
        },
      });
    },
  },
];
