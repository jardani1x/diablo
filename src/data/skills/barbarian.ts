import type { SkillDef } from '../../sim/types';
import { byLevel } from '../../sim/world';
import { grow, lin, cost, sd, spotAt, area, durn, facing, dirX, dirY, reach, pct, sec, num, clamp } from './util';
const C = 'barbarian';
const ar = (u: any, r: number) => (r * (1 + (u?.st.area ?? 0) / 200)).toFixed(1);
/** Fury (0-100) rises with every blow given or taken. It is spent only on purpose. */
export const BARBARIAN: SkillDef[] = [
  {
    id: 'cleave',
    name: 'Cleave',
    cls: C,
    tree: 0,
    tier: 0,
    icon: 'cleave',
    attack: true,
    weapon: 'melee',
    anim: 'slash',
    time: 0.78,
    hit: 0.45,
    range: 1.9,
    mana: cost(1.6, 0.1),
    wd: lin(1.2, 0.058),
    syn: [
      ['threshing', 4],
      ['weaponcraft', 3],
    ],
    desc: 'One swing. Several apologies.',
    info: () => [['Arc', '170 degrees']],
    fire(w, u, aim, l) {
      w.arc(u, reach(u) + 0.6, 170, () => sd(w, u, this, l), { skill: this.id, melee: true, knock: 1.5 }, aim.a);
      w.emit('swing', { u: u.id, big: 1 });
    },
  },
  {
    id: 'felldrop',
    name: 'Fell Drop',
    cls: C,
    tree: 0,
    tier: 1,
    icon: 'felldrop',
    attack: true,
    weapon: 'melee',
    anim: 'leap',
    time: 0.8,
    hit: 0,
    range: 8.5,
    uninterruptible: true,
    mana: cost(5, 0.15),
    cd: l => Math.max(2, 5 - l * 0.12),
    wd: lin(1.55, 0.075),
    syn: [
      ['cleave', 4],
      ['worldsplitter', 4],
    ],
    desc: 'From up there to down here, on top of them.',
    info: (_l, u) => [
      ['Radius', ar(u, 2.5)],
      ['Stuns', '0.7s'],
    ],
    fire(w, u, aim, l, act) {
      const S = this;
      const p = spotAt(w, u, aim, 8.5);
      const d = Math.max(1, Math.hypot(p.x - u.x, p.y - u.y));
      u.invuln = Math.max(u.invuln, 0.45);
      act.move = w.dash(u, facing(p.x - u.x, p.y - u.y), d, d / 0.48, {
        z: 2.4,
        ghost: true,
        onEnd: (w, u) => {
          const r = area(u, 2.5);
          w.fx('slam', u.x, u.y, { r });
          w.emit('shake', { a: 0.22, x: u.x, y: u.y });
          w.circle(u, u.x, u.y, r, () => sd(w, u, S, l), {
            skill: S.id,
            melee: true,
            stun: 0.7,
            knock: 3,
            heavy: true,
          });
        },
      });
      act.move.t0 = act.t;
      act.move.t1 = act.t + 0.48;
    },
  },
  {
    id: 'redhanded',
    name: 'Redhanded',
    cls: C,
    tree: 0,
    tier: 2,
    icon: 'redhanded',
    attack: true,
    weapon: 'melee',
    anim: 'flurry',
    time: 0.72,
    hit: 0.3,
    hits: [0.28, 0.66],
    range: 1.6,
    mana: cost(2, 0.1),
    wd: lin(0.92, 0.046),
    syn: [
      ['cleave', 4],
      ['weaponcraft', 3],
    ],
    desc: 'Left, right, left, right. Each pair comes faster than the last.',
    info: () => [['Attack speed', '+9% per stack, 5 stacks']],
    fire(w, u, aim, l) {
      const h = w.arc(u, reach(u) + 0.35, 75, () => sd(w, u, this, l), { skill: this.id, melee: true }, aim.a);
      w.emit('swing', { u: u.id });
      if (h.length)
        w.buff(u, {
          id: 'red',
          name: 'Redhanded',
          icon: this.icon,
          dur: 3,
          mods: [
            ['ias', 9],
            ['ms', 2],
          ],
          maxStacks: 5,
        });
    },
  },
  {
    id: 'threshing',
    name: 'Threshing',
    cls: C,
    tree: 0,
    tier: 3,
    icon: 'threshing',
    attack: true,
    weapon: 'melee',
    anim: 'whirl',
    time: 0.4,
    channel: true,
    tick: 0.26,
    range: 9,
    mana: cost(2.6, 0.06),
    wd: lin(0.68, 0.034),
    syn: [
      ['cleave', 4],
      ['redhanded', 4],
    ],
    desc: 'Hold to become agricultural equipment.',
    info: (_l, u) => [
      ['Radius', ar(u, 2)],
      ['Movement while turning', '90%'],
    ],
    fire(w, u, _aim, l) {
      const r = area(u, reach(u) + 0.85);
      w.circle(u, u.x, u.y, r, () => sd(w, u, this, l), { skill: this.id, melee: true, noReact: false });
      w.fx('whirl', u.x, u.y, { r, u: u.id, q: 1 });
      w.emit('swing', { u: u.id, q: 1 });
    },
  },
  {
    id: 'worldsplitter',
    name: 'Worldsplitter',
    cls: C,
    tree: 0,
    tier: 4,
    icon: 'worldsplitter',
    attack: true,
    weapon: 'melee',
    anim: 'slam',
    time: 1,
    hit: 0.5,
    range: 8,
    mana: cost(10, 0.4),
    cd: () => 4,
    wd: lin(2.3, 0.12),
    syn: [
      ['felldrop', 5],
      ['thunderthroat', 4],
    ],
    desc: 'Spend your Fury on the floor. The floor passes it on.',
    info: () => [
      ['Length', '8.5'],
      ['Damage per Fury spent', '+1.2%'],
    ],
    fire(w, u, aim, l) {
      const f = u.data.fury ?? 0;
      u.data.fury = 0;
      const k = 1 + f * 0.012;
      w.fx('fissure', u.x, u.y, { a: aim.a, len: 8.5, k: f / 100 });
      w.emit('shake', { a: 0.25 + f * 0.002, x: u.x, y: u.y });
      w.line(
        u,
        u.x + dirX(aim.a) * 0.4,
        u.y + dirY(aim.a) * 0.4,
        aim.a,
        8.5,
        area(u, 1.9),
        () => sd(w, u, this, l, k),
        { skill: this.id, melee: true, stun: 0.6, knock: 3, heavy: true },
      );
    },
  },
  {
    id: 'howl',
    name: 'Howl',
    cls: C,
    tree: 1,
    tier: 0,
    icon: 'howl',
    spell: true,
    anim: 'howl',
    time: 0.7,
    hit: 0.35,
    range: 0,
    self: true,
    mana: cost(4, 0.1),
    cd: l => Math.max(4, 9 - l * 0.2),
    desc: 'A noise from before language. The weak run; the rest forget their armour.',
    info: (l, u) => [
      ['Radius', ar(u, 5)],
      ['Fear', sec(1.6 + 0.08 * l)],
      ['Their armour', '-' + pct(clamp(20 + 2 * l, 0, 70))],
    ],
    fire(w, u, _a, l) {
      const r = area(u, 5);
      w.fx('shout', u.x, u.y, { r, c: 'red' });
      w.circle(u, u.x, u.y, r, null, {}, t => {
        if (t.rank < 2) t.fear = 1.6 + 0.08 * l;
        w.buff(t, {
          id: 'howl',
          dur: 7,
          mods: [
            ['armorPct', -clamp(20 + 2 * l, 0, 70)],
            ['dmgTaken', 5 + 0.5 * l],
          ],
          debuff: true,
        });
        t.aggro = true;
      });
      u.data.fury = Math.min(100, (u.data.fury ?? 0) + 20);
    },
  },
  {
    id: 'gravesong',
    name: 'Grave-Song',
    cls: C,
    tree: 1,
    tier: 1,
    icon: 'gravesong',
    spell: true,
    anim: 'howl',
    time: 0.8,
    hit: 0.4,
    range: 0,
    self: true,
    mana: cost(10, 0.35),
    desc: 'The old song for going down into the dark. It makes you larger than you are.',
    info: (l, u) => [
      ['Life', '+' + pct(8 + 1.5 * l)],
      ['Armour', '+' + pct(15 + 3 * l)],
      ['Lasts', sec(durn0(u, 60 + 3 * l))],
    ],
    fire(w, u, _a, l) {
      const m: any = [
        ['lifePct', 8 + 1.5 * l],
        ['armorPct', 15 + 3 * l],
      ];
      w.fx('shout', u.x, u.y, { r: 5, c: 'gold' });
      for (const t of [u, ...w.near(u.x, u.y, 12, 0, [])])
        w.buff(t, { id: 'gravesong', name: this.name, icon: this.icon, dur: durn(u, 60 + 3 * l), mods: m });
    },
  },
  {
    id: 'thunderthroat',
    name: 'Thunderthroat',
    cls: C,
    tree: 1,
    tier: 2,
    icon: 'thunderthroat',
    attack: true,
    spell: true,
    anim: 'howl',
    time: 0.75,
    hit: 0.4,
    range: 5,
    mana: cost(6, 0.3),
    cd: l => Math.max(1.5, 4 - l * 0.1),
    wd: lin(0.7, 0.03),
    dmg: l => ({ phys: grow(4.5, l) }),
    syn: [
      ['howl', 6],
      ['gravesong', 4],
    ],
    desc: 'Shout at them until they come apart.',
    info: () => [
      ['Cone', '6 paces'],
      ['Stuns', '0.9s'],
    ],
    fire(w, u, aim, l) {
      w.fx('sonic', u.x, u.y, { a: aim.a, len: 6 });
      w.emit('shake', { a: 0.15, x: u.x, y: u.y });
      w.arc(
        u,
        area(u, 6),
        75,
        () => sd(w, u, this, l),
        { skill: this.id, spell: true, melee: false, stun: 0.9, knock: 5 },
        aim.a,
      );
    },
  },
  {
    id: 'bloodtoll',
    name: 'Blood Toll',
    cls: C,
    tree: 1,
    tier: 3,
    icon: 'bloodtoll',
    spell: true,
    anim: 'howl',
    time: 0.5,
    hit: 0.4,
    range: 0,
    self: true,
    mana: cost(10, 0.2),
    cd: l => Math.max(12, 22 - l * 0.4),
    desc: 'For a little while, everything you hit pays your bill.',
    info: (l, u) => [
      ['Life stolen', (5 + 0.5 * l).toFixed(1) + '%'],
      ['Attack speed', '+' + pct(10 + l)],
      ['Lasts', sec(durn0(u, 8))],
    ],
    fire(w, u, _a, l) {
      w.fx('shout', u.x, u.y, { r: 3, c: 'red' });
      w.buff(u, {
        id: 'bloodtoll',
        name: this.name,
        icon: this.icon,
        dur: durn(u, 8),
        mods: [
          ['ll', 5 + 0.5 * l],
          ['ias', 10 + l],
        ],
        art: 'blood',
      });
    },
  },
  {
    id: 'callkin',
    name: 'Call the Kin',
    cls: C,
    tree: 1,
    tier: 4,
    icon: 'callkin',
    spell: true,
    anim: 'howl',
    time: 0.9,
    hit: 0.5,
    range: 0,
    self: true,
    minion: true,
    mana: cost(20, 0.6),
    cd: l => Math.max(16, 30 - l * 0.5),
    dmg: l => ({ phys: grow(7, l) }),
    syn: [
      ['gravesong', 6],
      ['howl', 4],
    ],
    desc: 'Your grandmothers. They were worse than you.',
    info: l => [
      ['Kin', num(2 + Math.floor(l / 6))],
      ['Stay for', '16s'],
    ],
    fire(w, u, _a, l) {
      const n = 2 + Math.floor(l / 6);
      const d = sd(w, u, this, l).phys! / byLevel(u);
      // summon() adds the hero's level itself
      w.fx('shout', u.x, u.y, { r: 5, c: 'ghost' });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28;
        const m = w.summon(u, 'kin', u.x + Math.cos(a) * 1.8, u.y + Math.sin(a) * 1.8, {
          hp: grow(60, l),
          dmg: d,
          life: durn(u, 16),
          max: n,
        });
        if (m) {
          m.ghost = true;
          m.data.ghostK = 0.5;
        }
      }
    },
  },
  {
    id: 'ironhide',
    name: 'Iron Hide',
    cls: C,
    tree: 2,
    tier: 0,
    icon: 'ironhide',
    passive: true,
    desc: 'Scar tissue, mostly.',
    mods: l => [
      ['armorPct', 10 + 5 * l],
      ['dr', 0.6 * l],
    ],
    info: l => [
      ['Armour', '+' + pct(10 + 5 * l)],
      ['Damage reduced by', (0.6 * l).toFixed(1)],
    ],
  },
  {
    id: 'weaponcraft',
    name: 'Weaponcraft',
    cls: C,
    tree: 2,
    tier: 1,
    icon: 'weaponcraft',
    passive: true,
    desc: 'There is a right way to hold it. You hold it the other way.',
    mods: l => [
      ['physPct', 6 + 3.4 * l],
      ['crit', 2 + 0.5 * l],
    ],
    info: l => [
      ['Physical damage', '+' + pct(6 + 3.4 * l)],
      ['Critical chance', '+' + (2 + 0.5 * l).toFixed(1) + '%'],
    ],
  },
  {
    id: 'headhunter',
    name: 'Headhunter',
    cls: C,
    tree: 2,
    tier: 2,
    icon: 'headhunter',
    passive: true,
    desc: 'Every one you put down puts something back.',
    mods: l => [
      ['lok', 3 + 2.2 * l + 0.05 * l * l],
      ['mok', 1 + 0.25 * l],
      ['gf', 3 * l],
    ],
    info: l => [
      ['Life per kill', '+' + num(3 + 2.2 * l + 0.05 * l * l)],
      ['Mana per kill', '+' + (1 + 0.25 * l).toFixed(1)],
      ['Gold found', '+' + pct(3 * l)],
    ],
  },
  {
    id: 'unbroken',
    name: 'Unbroken',
    cls: C,
    tree: 2,
    tier: 3,
    icon: 'unbroken',
    passive: true,
    desc: 'Fire, frost, thunder, and other opinions.',
    mods: l => [
      ['resAll', 4 + (46 * l) / (l + 14)],
      ['stagRes', 15 + 3 * l],
    ],
    info: l => [
      ['All resistances', '+' + pct(4 + (46 * l) / (l + 14))],
      ['Stagger resistance', '+' + pct(15 + 3 * l)],
    ],
  },
  {
    id: 'tooangry',
    name: 'Too Angry to Die',
    cls: C,
    tree: 2,
    tier: 4,
    icon: 'tooangry',
    passive: true,
    desc: 'A killing blow empties your Fury instead of you.',
    mods: l => [['lifePct', 3 + 0.8 * l]],
    info: l => [
      ['Restores', pct(20 + 1.5 * l) + ' life'],
      ['Again after', sec(Math.max(40, 90 - 2.2 * l))],
      ['Life', '+' + pct(3 + 0.8 * l)],
    ],
  },
];
const durn0 = (u: any, t: number) => t * (1 + (u?.st.dur ?? 0) / 100);
