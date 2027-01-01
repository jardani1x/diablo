import type { SkillDef, Unit } from '../../sim/types';
import type { World } from '../../sim/world';
import { MEND } from '../classes';
import {
  grow,
  lin,
  cost,
  sd,
  spotAt,
  area,
  durn,
  facing,
  dirX,
  dirY,
  reach,
  pct,
  sec,
  num,
  scale,
  hard,
  TAU,
} from './util';
const C = 'assassin';
const ar = (u: any, r: number) => (r * (1 + (u?.st.area ?? 0) / 200)).toFixed(1);
const durn0 = (u: any, t: number) => t * (1 + (u?.st.dur ?? 0) / 100);
const thread = (u: Unit, n: number) => {
  u.data.threads = Math.min(u.data.maxThreads ?? 5, (u.data.threads ?? 0) + n);
  u.data.threadT = 9;
  u.dirty = true;
};
/** Cuts them all: how many there were. Each gives back a little of both. */
const cutThreads = (w: World, u: Unit) => {
  const n = u.data.threads ?? 0;
  u.data.threads = 0;
  u.dirty = true;
  u.mp = Math.min(u.maxMp, u.mp + n * (1.2 + u.maxMp * 0.015));
  w.heal(u, (u.maxHp * n * MEND) / 100, true);
  return n;
};
const trapMax = (u: Unit) => 2 + Math.floor((hard(u, 'clockwork') + (u.st.sk.clockwork ?? 0)) / 5) + u.st.minMax;
/** Threads: builders stitch them on (max 5), finishers cut every one of them at once. */
export const ASSASSIN: SkillDef[] = [
  {
    id: 'twinfangs',
    name: 'Twin Fangs',
    cls: C,
    tree: 0,
    tier: 0,
    icon: 'twinfangs',
    attack: true,
    weapon: 'melee',
    anim: 'flurry',
    time: 0.6,
    hit: 0.3,
    hits: [0.28, 0.62],
    range: 1.4,
    mana: cost(1.4, 0.08),
    wd: lin(1.1, 0.057),
    syn: [
      ['lastrites', 4],
      ['hemlock', 3],
    ],
    desc: 'Two small arguments, back to back. Stitches a Thread.',
    info: () => [['Threads', '+1']],
    fire(w, u, aim, l, act) {
      const h = w.arc(u, reach(u) + 0.3, 70, () => sd(w, u, this, l), { skill: this.id, melee: true }, aim.a, 2);
      if (h.length && act.n === 2) thread(u, 1);
      w.emit('swing', { u: u.id });
    },
  },
  {
    id: 'fanofknives',
    name: 'Fan of Knives',
    cls: C,
    tree: 0,
    tier: 1,
    icon: 'fanofknives',
    attack: true,
    weapon: 'melee',
    anim: 'spin',
    time: 0.62,
    hit: 0.42,
    range: 5,
    self: true,
    mana: cost(4, 0.16),
    wd: lin(0.82, 0.045),
    syn: [
      ['twinfangs', 4],
      ['reaperswheel', 5],
    ],
    desc: 'Finisher. Everything in your sleeves, in every direction.',
    info: () => [
      ['Knives', '10, +3 per Thread'],
      ['Damage', '+14% per Thread'],
    ],
    fire(w, u, aim, l) {
      const t = cutThreads(w, u);
      if (t) w.emit('cut', { u: u.id, n: t });
      const n = 10 + t * 3;
      for (let i = 0; i < n; i++)
        w.shoot(u, {
          a: aim.a + (i / n) * TAU,
          speed: 15,
          art: 'knife',
          dmg: sd(w, u, this, l, 1 + t * 0.14),
          opts: { skill: this.id },
          life: 0.42,
          pierce: 1,
        });
      w.emit('shoot', { u: u.id, art: 'knife' });
    },
  },
  {
    id: 'shadowstep',
    name: 'Shadowstep',
    cls: C,
    tree: 0,
    tier: 2,
    icon: 'shadowstep',
    attack: true,
    weapon: 'melee',
    anim: 'thrust',
    time: 0.42,
    hit: 0.3,
    range: 9,
    uninterruptible: true,
    mana: cost(5, 0.12),
    cd: l => Math.max(1.8, 4.5 - l * 0.11),
    wd: lin(1.45, 0.078),
    syn: [
      ['twinfangs', 5],
      ['cloakofash', 4],
    ],
    desc: 'You were there. You are behind them. Stitches two Threads.',
    info: () => [
      ['Threads', '+2'],
      ['Critical chance', '+20%'],
    ],
    fire(w, u, aim, l) {
      const t = aim.target && !aim.target.dead && aim.target.team === 1 ? aim.target : w.nearest(aim.x, aim.y, 3.2, 1);
      w.fx('blink', u.x, u.y);
      if (!t || Math.hypot(t.x - u.x, t.y - u.y) > 10.5 || !w.sees(u.x, u.y, t.x, t.y)) {
        const p = spotAt(w, u, aim, 6);
        w.teleport(u, p.x, p.y);
        w.fx('blink', u.x, u.y);
        return;
      }
      const a = t.a + Math.PI;
      w.teleport(u, t.x + dirX(a) * (t.r + 0.7), t.y + dirY(a) * (t.r + 0.7));
      u.a = facing(t.x - u.x, t.y - u.y);
      w.fx('blink', u.x, u.y);
      u.invuln = Math.max(u.invuln, 0.25);
      w.hit(u, t, sd(w, u, this, l), { skill: this.id, melee: true, critBonus: 20 });
      thread(u, 2);
    },
  },
  {
    id: 'hemlock',
    name: 'Hemlock',
    cls: C,
    tree: 0,
    tier: 3,
    icon: 'hemlock',
    passive: true,
    desc: 'You are very careful about washing your hands.',
    mods: l => [
      ['poisAdd', grow(1.4, l)],
      ['poisPct', 5 + 4 * l],
    ],
    info: l => [
      ['Adds to attacks', num(grow(1.4, l)) + ' poison'],
      ['Hits also envenom for', pct(20 + 2 * l) + ' over 3s'],
      ['Poison damage', '+' + pct(5 + 4 * l)],
    ],
  },
  {
    id: 'lastrites',
    name: 'Last Rites',
    cls: C,
    tree: 0,
    tier: 4,
    icon: 'lastrites',
    attack: true,
    weapon: 'melee',
    anim: 'stab',
    time: 0.72,
    hit: 0.48,
    range: 1.6,
    mana: cost(6, 0.22),
    cd: () => 1.2,
    wd: lin(1.7, 0.085),
    syn: [
      ['twinfangs', 4],
      ['shadowstep', 4],
      ['hemlock', 2],
    ],
    desc: 'Finisher. You say the words quickly. They were always short.',
    info: () => [
      ['Damage', '+38% per Thread'],
      ['Below a quarter life', '+50%'],
      ['On kill', '3 Threads back'],
    ],
    fire(w, u, aim, l) {
      const c =
        aim.target &&
        !aim.target.dead &&
        Math.hypot(aim.target.x - u.x, aim.target.y - u.y) < reach(u) + aim.target.r + 1.2
          ? aim.target
          : w.near(u.x + dirX(aim.a) * 1.1, u.y + dirY(aim.a) * 1.1, 1.3, 1, [])[0];
      w.emit('swing', { u: u.id, big: 1 });
      if (!c) return; // (nobody there: the Threads are kept)
      const t = cutThreads(w, u);
      if (t) w.emit('cut', { u: u.id, n: t });
      const k = (1 + t * 0.38) * (c.hp / c.maxHp < 0.25 ? 1.5 : 1);
      w.fx('execute', c.x, c.y);
      w.hit(u, c, sd(w, u, this, l, k), { skill: this.id, melee: true, heavy: true, critBonus: 15 });
      w.circle(u, c.x, c.y, 1.7, sd(w, u, this, l, k * 0.3), { skill: this.id, proc: true });
      if (c.dead) thread(u, 3);
    },
  },
  {
    id: 'cloakofash',
    name: 'Cloak of Ash',
    cls: C,
    tree: 1,
    tier: 0,
    icon: 'cloakofash',
    spell: true,
    anim: 'cast',
    time: 0.35,
    hit: 0.4,
    range: 0,
    self: true,
    mana: cost(8, 0.15),
    cd: l => Math.max(7, 14 - l * 0.25),
    desc: 'A handful of someone, thrown in the air. While it settles, nobody can find you.',
    info: (l, u) => [
      ['Unseen for', sec(durn0(u, 3 + 0.12 * l))],
      ['Movement', '+25%'],
      ['First strike', 'critical, +' + pct(40 + 3 * l)],
    ],
    fire(w, u, _a, l) {
      w.fx('ash', u.x, u.y, { r: 2.4 });
      u.stealth = true;
      for (const t of w.near(u.x, u.y, 14, 1, []))
        if (t.rank < 3) {
          t.data.tgt = null;
          t.data.tT = 0;
        }
      w.buff(u, {
        id: 'cloak',
        name: this.name,
        icon: this.icon,
        dur: durn(u, 3 + 0.12 * l),
        mods: [['ms', 25]],
        data: { k: 1.4 + 0.03 * l },
        onEnd: (_w, u) => {
          u.stealth = false;
        },
      });
    },
  },
  {
    id: 'hush',
    name: 'Hush',
    cls: C,
    tree: 1,
    tier: 1,
    icon: 'hush',
    spell: true,
    anim: 'cast',
    time: 0.55,
    hit: 0.42,
    range: 9,
    mana: cost(7, 0.35),
    cd: l => Math.max(3, 7 - l * 0.15),
    dmg: l => ({ phys: grow(5.6, l) }),
    syn: [
      ['duskmantle', 6],
      ['cloakofash', 5],
    ],
    desc: 'You put one finger to your lips. They listen.',
    info: (l, u) => [
      ['Radius', ar(u, 2.8)],
      ['Stuns', sec(1.3 + 0.04 * l)],
    ],
    fire(w, u, aim, l) {
      const p = spotAt(w, u, aim, 9),
        r = area(u, 2.8);
      w.fx('hush', p.x, p.y, { r });
      w.circle(u, p.x, p.y, r, () => sd(w, u, this, l), { skill: this.id, spell: true, stun: 1.3 + 0.04 * l });
    },
  },
  {
    id: 'duskmantle',
    name: 'Dusk Mantle',
    cls: C,
    tree: 1,
    tier: 2,
    icon: 'duskmantle',
    spell: true,
    anim: 'cast',
    time: 0.6,
    hit: 0.42,
    range: 10,
    mana: cost(9, 0.3),
    cd: () => 7,
    desc: 'A darker patch of dark. They strike at shapes; you do not.',
    info: (l, u) => [
      ['Radius', ar(u, 3.8)],
      ['They take', '+' + pct(12 + 1.2 * l) + ' damage'],
      ['They deal', '-' + pct(20 + l)],
      ['Lasts', sec(durn0(u, 8))],
    ],
    fire(w, u, aim, l) {
      const p = spotAt(w, u, aim, 10),
        r = area(u, 3.8);
      w.zone({
        owner: u,
        x: p.x,
        y: p.y,
        r,
        dur: durn(u, 8),
        tick: 0.4,
        art: 'dusk',
        onTick: (w, z) => {
          for (const t of w.near(z.x, z.y, r, 1, []))
            w.buff(t, {
              id: 'dusk',
              dur: 0.9,
              mods: [
                ['dmgTaken', 12 + 1.2 * l],
                ['allPct', -(20 + l)],
                ['ms', -20],
              ],
              debuff: true,
            });
        },
      });
    },
  },
  {
    id: 'sidelong',
    name: 'Sidelong',
    cls: C,
    tree: 1,
    tier: 3,
    icon: 'sidelong',
    passive: true,
    desc: 'You stand at an angle to things.',
    mods: l => [
      ['evade', 4 + (22 * l) / (l + 14)],
      ['crit', 2 + 0.45 * l],
      ['ms', 2 + 0.4 * l],
      ['dodgeCd', 10 + 1.2 * l],
    ],
    info: l => [
      ['Evade', pct(4 + (22 * l) / (l + 14))],
      ['Critical chance', '+' + (2 + 0.45 * l).toFixed(1) + '%'],
      ['Sidestep recovery', '+' + pct(10 + 1.2 * l)],
    ],
  },
  {
    id: 'otheryou',
    name: 'The Other You',
    cls: C,
    tree: 1,
    tier: 4,
    icon: 'otheryou',
    spell: true,
    anim: 'cast',
    time: 0.6,
    hit: 0.45,
    range: 0,
    self: true,
    minion: true,
    mana: cost(18, 0.5),
    cd: l => Math.max(14, 28 - l * 0.5),
    wd: lin(0.55, 0.035),
    syn: [
      ['cloakofash', 5],
      ['hush', 4],
    ],
    desc: 'It has been practising. When you finish, it finishes too.',
    info: (l, u) => [
      ['Its strikes', pct((0.55 + 0.035 * (l - 1)) * 100) + ' of your weapon'],
      ['Stays', sec(durn0(u, 18))],
    ],
    fire(w, u, _a, l) {
      const d =
        ((u.wdmg[0] + u.wdmg[1]) / 2) *
        (0.55 + 0.035 * (l - 1)) *
        (1 + (hard(u, 'cloakofash') * 5 + hard(u, 'hush') * 4) / 100);
      const m = w.summon(u, 'otheryou', u.x + 1, u.y + 1, { hp: u.maxHp * 0.7, dmg: d, life: durn(u, 18), max: 1 });
      if (m) {
        m.ghost = true;
        m.data.ghostK = 0.45;
        m.data.shade = true;
      }
      w.fx('blink', u.x + 1, u.y + 1);
    },
  },
  {
    id: 'firepot',
    name: 'Fire-pot',
    cls: C,
    tree: 2,
    tier: 0,
    icon: 'firepot',
    spell: true,
    anim: 'throw',
    time: 0.62,
    hit: 0.42,
    range: 9,
    mana: cost(2.8, 0.26),
    dmg: l => ({ fire: grow(8.8, l) }),
    syn: [
      ['funeralcharge', 6],
      ['clockwork', 5],
    ],
    desc: 'Pottery, pitch, and poor intentions.',
    info: (_l, u) => [['Radius', ar(u, 2)]],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 9);
      const d = Math.max(0.8, Math.hypot(p.x - u.x, p.y - u.y));
      w.shoot(u, {
        a: facing(p.x - u.x, p.y - u.y),
        speed: d / 0.5,
        art: 'firepot',
        dmg: {},
        opts: { spell: true },
        life: 0.5,
        arc: 1.8,
        x: u.x,
        y: u.y,
        onEnd: (w, q) => {
          const r = area(u, 2);
          w.fx('blast', q.x, q.y, { r, e: 'fire' });
          w.circle(u, q.x, q.y, r, () => sd(w, u, S, l), { skill: S.id, spell: true, burn: 0.35 });
        },
      });
      w.emit('shoot', { u: u.id, art: 'throw' });
    },
  },
  {
    id: 'arclantern',
    name: 'Arc Lantern',
    cls: C,
    tree: 2,
    tier: 1,
    icon: 'arclantern',
    spell: true,
    anim: 'castDown',
    time: 0.5,
    hit: 0.42,
    range: 7,
    minion: true,
    mana: cost(5.2, 0.3),
    dmg: l => ({ light: grow(7.4, l) }),
    syn: [
      ['reaperswheel', 5],
      ['clockwork', 5],
    ],
    desc: 'Set it down and walk away. It does not like company.',
    info: () => [['Charges', '6']],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 7);
      const m = w.summon(u, 'arclantern', p.x, p.y, { hp: 9999, life: 14, max: trapMax(u), key: 'trap' });
      if (!m) return;
      m.invuln = 1e9;
      let ch = 6;
      const every = 0.75 / (1 + hard(u, 'clockwork') * 0.015);
      m.data.tick = (w: World, s: Unit, dt: number) => {
        s.data.sh = (s.data.sh ?? 0.35) - dt;
        if (s.data.sh > 0) return;
        const t = w.nearest(s.x, s.y, 7.5, 1, q => w.sees(s.x, s.y, q.x, q.y));
        if (!t) {
          s.data.sh = 0.15;
          return;
        }
        s.data.sh = every;
        let from: { x: number; y: number } = s;
        let c: Unit | null = t;
        const seen = new Set<number>();
        let n = 3;
        while (c && n-- > 0) {
          w.fx('arc', from.x, from.y, { tx: c.x, ty: c.y, z: from === s ? 1 : undefined });
          seen.add(c.id);
          w.hit(u, c, sd(w, u, S, l), { skill: S.id, spell: true });
          from = c;
          const b: Unit = c;
          c = w.nearest(b.x, b.y, 3.6, 1, q => !seen.has(q.id));
        }
        if (--ch <= 0) s.life = 0.05;
      };
    },
  },
  {
    id: 'reaperswheel',
    name: 'Reaper\u2019s Wheel',
    cls: C,
    tree: 2,
    tier: 2,
    icon: 'reaperswheel',
    spell: true,
    anim: 'throw',
    time: 0.62,
    hit: 0.42,
    range: 5,
    mana: cost(4.4, 0.25),
    dmg: l => ({ phys: grow(8, l) }),
    syn: [
      ['fanofknives', 5],
      ['arclantern', 5],
    ],
    desc: 'A blade that goes out, thinks better of it, and comes back.',
    info: () => [['Can hit', 'twice each way']],
    fire(w, u, aim, l) {
      const sp = 13;
      const vx = dirX(aim.a) * sp,
        vy = dirY(aim.a) * sp;
      let back = false;
      w.shoot(u, {
        a: aim.a,
        speed: sp,
        art: 'wheel',
        dmg: sd(w, u, this, l),
        opts: { skill: this.id, spell: true, bleed: 0.25 },
        pierce: 999,
        rehit: 0.45,
        life: 2.2,
        r: 0.5,
        ghost: true,
        onTick: (w, p, dt) => {
          if (!back) {
            const f = Math.max(0, 1 - p.t / 0.6);
            p.vx = vx * f;
            p.vy = vy * f;
            if (f <= 0.05 || w.level.solidAt(p.x + p.vx * dt * 2, p.y + p.vy * dt * 2)) {
              back = true;
              p.hit.clear();
            }
          } else {
            const a = facing(u.x - p.x, u.y - p.y);
            const v = Math.min(18, Math.hypot(p.vx, p.vy) + dt * 45);
            p.vx = dirX(a) * v;
            p.vy = dirY(a) * v;
            if (Math.hypot(u.x - p.x, u.y - p.y) < 0.6) p.dead = true;
          }
        },
      });
      w.emit('shoot', { u: u.id, art: 'wheel' });
    },
  },
  {
    id: 'clockwork',
    name: 'Clockwork',
    cls: C,
    tree: 2,
    tier: 3,
    icon: 'clockwork',
    passive: true,
    desc: 'Better springs, meaner pottery.',
    mods: l => [
      ['firePct', 5 + 3.4 * l],
      ['lightPct', 5 + 3.4 * l],
      ['physPct', 3 + 1.6 * l],
    ],
    info: l => [
      ['Traps at once', num(2 + Math.floor(l / 5))],
      ['Fire and lightning', '+' + pct(5 + 3.4 * l)],
      ['Physical', '+' + pct(3 + 1.6 * l)],
    ],
  },
  {
    id: 'funeralcharge',
    name: 'Funeral Charge',
    cls: C,
    tree: 2,
    tier: 4,
    icon: 'funeralcharge',
    spell: true,
    anim: 'castDown',
    time: 0.55,
    hit: 0.42,
    range: 7,
    minion: true,
    mana: cost(13, 0.6),
    dmg: l => ({ fire: grow(9.5, l) }),
    syn: [
      ['firepot', 6],
      ['clockwork', 4],
    ],
    desc: 'It attends to the newly dead, and through them, to everybody else.',
    info: (l, u) => [
      ['Radius', ar(u, 2.6)],
      ['Adds from each corpse', pct(16 + 0.7 * l) + ' of its life'],
      ['Charges', '5'],
    ],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 7);
      const m = w.summon(u, 'funeralcharge', p.x, p.y, { hp: 9999, life: 16, max: trapMax(u), key: 'trap' });
      if (!m) return;
      m.invuln = 1e9;
      let ch = 5;
      m.data.tick = (w: World, s: Unit, dt: number) => {
        s.data.sh = (s.data.sh ?? 0.4) - dt;
        if (s.data.sh > 0) return;
        const foes = w.near(s.x, s.y, 9, 1, []);
        if (!foes.length) {
          s.data.sh = 0.2;
          return;
        }
        const c = w.corpses(s.x, s.y, 8).find(c => foes.some(f => Math.hypot(f.x - c.x, f.y - c.y) < 3));
        const r = area(u, 2.6);
        if (c) {
          c.corpseUsed = true;
          w.fx('burst', c.x, c.y, { r });
          w.fx('blast', c.x, c.y, { r, e: 'fire' });
          const d = sd(w, u, S, l);
          d.phys = (d.phys ?? 0) + c.maxHp * (0.16 + 0.007 * l);
          w.circle(u, c.x, c.y, r, d, { skill: S.id, spell: true, heavy: true, burn: 0.2 });
          s.data.sh = 0.45;
          if (--ch <= 0) s.life = 0.05;
        } else {
          const t = foes[0];
          w.fx('arc', s.x, s.y, { tx: t.x, ty: t.y, e: 'fire', z: 0.8 });
          w.hit(u, t, scale(sd(w, u, S, l), 0.45), { skill: S.id, spell: true });
          s.data.sh = 0.7;
          if (w.rng.chance(0.5) && --ch <= 0) s.life = 0.05;
        }
      };
    },
  },
];
