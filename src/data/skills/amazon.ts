import type { SkillDef } from '../../sim/types';
import { grow, lin, cost, sd, spotAt, area, reach, facing, dirX, dirY, pct, sec, num, hard, scale, durn } from './util';
/** Quarry: every hit marks the prey (max 5). Marks raise crit against it; a fully marked kill feeds the hunter. */
const C = 'amazon';
export const AMAZON: SkillDef[] = [
  {
    id: 'splitshot',
    name: 'Splitshot',
    cls: C,
    tree: 0,
    tier: 0,
    icon: 'splitshot',
    attack: true,
    weapon: 'bow',
    anim: 'shoot',
    time: 0.78,
    hit: 0.52,
    range: 12,
    mana: cost(2.5, 0.2),
    wd: lin(0.86, 0.036),
    syn: [
      ['coalshaft', 3],
      ['stitch', 3],
    ],
    desc: 'Loose a fan of arrows from one string.',
    info: l => [['Arrows', num(Math.min(11, 3 + Math.floor(l / 4)))]],
    fire(w, u, aim, l) {
      const n = Math.min(11, 3 + Math.floor(l / 4));
      for (let i = 0; i < n; i++)
        w.shoot(u, {
          a: aim.a + (i - (n - 1) / 2) * 0.115,
          speed: 17,
          art: 'arrow',
          dmg: sd(w, u, this, l),
          opts: { skill: this.id },
          life: 0.85,
        });
      w.emit('shoot', { u: u.id, art: 'arrow' });
    },
  },
  {
    id: 'coalshaft',
    name: 'Coalshaft',
    cls: C,
    tree: 0,
    tier: 1,
    icon: 'coalshaft',
    attack: true,
    weapon: 'bow',
    anim: 'shoot',
    time: 0.85,
    hit: 0.52,
    range: 12,
    mana: cost(4, 0.35),
    wd: lin(1, 0.05),
    dmg: l => ({ fire: grow(3.8, l) }),
    syn: [
      ['splitshot', 5],
      ['blackrain', 5],
    ],
    desc: 'A pitch-soaked arrow that bursts and leaves the ground burning.',
    info: (_l, u) => [['Burst radius', (2 * (1 + (u?.st.area ?? 0) / 200)).toFixed(1)]],
    fire(w, u, aim, l) {
      const d = sd(w, u, this, l);
      const S = this;
      w.shoot(u, {
        a: aim.a,
        speed: 15,
        art: 'firearrow',
        dmg: d,
        opts: { skill: this.id, burn: 0.3 },
        onEnd: (w, p) => {
          const r = area(u, 2);
          w.fx('blast', p.x, p.y, { r, e: 'fire' });
          w.circle(u, p.x, p.y, r, scale(d, 0.7), { skill: S.id, spell: true, burn: 0.25 });
          w.zone({
            owner: u,
            x: p.x,
            y: p.y,
            r: r * 0.7,
            dur: durn(u, 2.5),
            tick: 0.5,
            art: 'fire',
            dmg: scale(d, 0.12),
            opts: { dot: true, noCrit: true, quiet: true, skill: S.id },
          });
        },
      });
      w.emit('shoot', { u: u.id, art: 'arrow' });
    },
  },
  {
    id: 'gullwing',
    name: 'Gullwing',
    cls: C,
    tree: 0,
    tier: 2,
    icon: 'gullwing',
    attack: true,
    weapon: 'bow',
    anim: 'shoot',
    time: 0.8,
    hit: 0.52,
    range: 13,
    mana: cost(5, 0.3),
    wd: lin(1.55, 0.08),
    syn: [
      ['splitshot', 4],
      ['keeneye', 5],
    ],
    desc: 'An arrow that turns in the air to find you out. Pierces, and hunts marked prey harder.',
    info: l => [
      ['Pierces', num(2 + Math.floor(l / 5))],
      ['Against Quarry', '+' + pct(20 + 2 * l)],
    ],
    fire(w, u, aim, l) {
      const S = this;
      const n = l >= 10 ? 2 : 1;
      for (let i = 0; i < n; i++)
        w.shoot(u, {
          a: aim.a + (i - (n - 1) / 2) * 0.5,
          speed: 14,
          art: 'gull',
          homing: 6,
          pierce: 2 + Math.floor(l / 5),
          dmg: sd(w, u, S, l, n > 1 ? 0.65 : 1),
          opts: { skill: S.id },
          life: 1.8,
          onHit: (w, p, t) => {
            p.target = null;
            const q = w.hasBuff(t, 'quarry');
            w.hit(u, t, scale(p.dmg, q ? 1.2 + 0.02 * l : 1), { ...p.opts });
            if (p.pierce-- <= 0) {
              p.dead = true;
              return true;
            }
            return 'handled' as any;
          },
        });
      w.emit('shoot', { u: u.id, art: 'arrow' });
    },
  },
  {
    id: 'stitch',
    name: 'Stitch',
    cls: C,
    tree: 0,
    tier: 3,
    icon: 'stitch',
    attack: true,
    weapon: 'bow',
    anim: 'shootfast',
    time: 0.5,
    channel: true,
    tick: 0.17,
    range: 12,
    mana: cost(1.3, 0.05),
    wd: lin(0.7, 0.036),
    syn: [
      ['splitshot', 5],
      ['through', 4],
    ],
    desc: 'Hold to stitch the field shut. Arrows pour into whatever stands before you, and out at the back.',
    info: () => [['Pierces', '1']],
    fire(w, u, aim, l) {
      const t = w.nearest(u.x + dirX(aim.a) * 5, u.y + dirY(aim.a) * 5, 5.5, 1, t => w.sees(u.x, u.y, t.x, t.y));
      const a = t && w.rng.chance(0.65) ? facing(t.x - u.x, t.y - u.y) : aim.a + w.rng.range(-0.14, 0.14);
      w.shoot(u, {
        a,
        speed: 19,
        art: 'arrow',
        dmg: sd(w, u, this, l),
        opts: { skill: this.id },
        pierce: 1,
        life: 0.75,
      });
      w.emit('shoot', { u: u.id, art: 'arrow', q: 1 });
    },
  },
  {
    id: 'blackrain',
    name: 'Black Rain',
    cls: C,
    tree: 0,
    tier: 4,
    icon: 'blackrain',
    attack: true,
    weapon: 'bow',
    anim: 'shootup',
    time: 0.9,
    hit: 0.5,
    range: 11,
    mana: cost(14, 0.6),
    cd: l => Math.max(4, 8 - l * 0.12),
    wd: lin(0.7, 0.036),
    syn: [
      ['splitshot', 4],
      ['stitch', 4],
      ['coalshaft', 2],
    ],
    desc: 'Fire straight up. Wait. Everyone beneath it learns the same lesson.',
    info: (_l, u) => [
      ['Radius', area0(u, 3.4)],
      ['Duration', '3.0s'],
    ],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 11);
      const r = area(u, 3.4);
      w.zone({
        owner: u,
        x: p.x,
        y: p.y,
        r,
        dur: durn(u, 3),
        delay: 0.45,
        tick: 0.3,
        art: 'arrowrain',
        onTick: (w, z) => {
          w.circle(u, z.x, z.y, r, () => sd(w, u, S, l), { skill: S.id, slow: 20 });
        },
      });
    },
  },
  {
    id: 'gore',
    name: 'Gore',
    cls: C,
    tree: 1,
    tier: 0,
    icon: 'gore',
    attack: true,
    weapon: 'melee',
    anim: 'thrust',
    time: 0.72,
    hit: 0.42,
    range: 2.2,
    mana: cost(1.8, 0.15),
    wd: lin(1.75, 0.088),
    syn: [
      ['undertow', 4],
      ['keeneye', 3],
    ],
    desc: 'A deep thrust that goes on hurting. Marked prey bleeds twice as fast.',
    info: () => [['Bleeding', '35% of damage over 4s']],
    fire(w, u, aim, l) {
      const R = reach(u) + 1.1;
      w.line(u, u.x, u.y, aim.a, R, 0.9, () => sd(w, u, this, l), { skill: this.id, melee: true, bleed: 0.35 }).forEach(
        t => {
          if ((w.hasBuff(t, 'quarry')?.stacks ?? 0) >= 3)
            w.dot(u, t, 'bleed', 'phys', sd(w, u, this, l).phys! * 0.35, 4);
        },
      );
      w.emit('swing', { u: u.id });
    },
  },
  {
    id: 'stormcast',
    name: 'Stormcast',
    cls: C,
    tree: 1,
    tier: 1,
    icon: 'stormcast',
    attack: true,
    weapon: 'melee',
    anim: 'throw',
    time: 0.85,
    hit: 0.5,
    range: 11,
    mana: cost(3.2, 0.2),
    wd: lin(0.8, 0.045),
    dmg: l => ({ light: grow(6, l) }),
    syn: [
      ['thunderhead', 6],
      ['gore', 4],
    ],
    desc: 'Throw your spear as the storm throws. It passes through, and sparks jump to the next in line.',
    info: l => [['Arcs', num(2 + Math.floor(l / 5))]],
    fire(w, u, aim, l) {
      const S = this;
      const arcs = 2 + Math.floor(l / 5);
      w.shoot(u, {
        a: aim.a,
        speed: 16,
        art: 'javelin',
        pierce: 99,
        dmg: sd(w, u, S, l),
        opts: { skill: S.id },
        life: 0.95,
        r: 0.32,
        onHit: (w, p, t) => {
          let n = arcs;
          for (const o of w.near(t.x, t.y, 3.6, 1, [])) {
            if (o === t || n <= 0 || p.hit.has(o.id)) continue;
            n--;
            w.fx('arc', t.x, t.y, { tx: o.x, ty: o.y });
            w.hit(u, o, { light: (p.dmg.light ?? 0) * 0.45 }, { skill: S.id, proc: true });
          }
        },
      });
      w.emit('shoot', { u: u.id, art: 'javelin' });
    },
  },
  {
    id: 'vault',
    name: 'Vault',
    cls: C,
    tree: 1,
    tier: 2,
    icon: 'vault',
    attack: true,
    weapon: 'melee',
    anim: 'leap',
    time: 0.72,
    hit: 0,
    range: 7.5,
    mana: cost(7, 0.2),
    cd: l => Math.max(2, 4.5 - l * 0.09),
    wd: lin(1, 0.05),
    dmg: l => ({ light: grow(5, l) }),
    syn: [
      ['stormcast', 4],
      ['saltwalker', 4],
    ],
    uninterruptible: true,
    desc: 'Over them, and down hard. Nothing touches you in the air.',
    info: (_l, u) => [['Shock radius', area0(u, 2.3)]],
    fire(w, u, aim, l, act) {
      const S = this;
      const p = spotAt(w, u, aim, 7.5);
      const d = Math.max(1, Math.hypot(p.x - u.x, p.y - u.y));
      u.invuln = Math.max(u.invuln, 0.5);
      act.move = w.dash(u, facing(p.x - u.x, p.y - u.y), d, d / 0.42, {
        z: 1.9,
        ghost: true,
        onEnd: (w, u) => {
          const r = area(u, 2.3);
          w.fx('nova', u.x, u.y, { r, e: 'light' });
          w.circle(u, u.x, u.y, r, () => sd(w, u, S, l), { skill: S.id, knock: 4, stun: 0.35 });
        },
      });
      act.move.t0 = act.t;
      act.move.t1 = act.t + 0.42;
    },
  },
  {
    id: 'undertow',
    name: 'Undertow',
    cls: C,
    tree: 1,
    tier: 3,
    icon: 'undertow',
    attack: true,
    weapon: 'melee',
    anim: 'spin',
    time: 0.8,
    hit: 0.45,
    range: 3.6,
    mana: cost(5.5, 0.2),
    cd: () => 1.2,
    wd: lin(1.5, 0.078),
    syn: [
      ['gore', 5],
      ['vault', 3],
    ],
    desc: 'A wide low sweep that drags them in off their feet.',
    info: (_l, u) => [
      ['Reach', area0(u, 4.4)],
      ['Slows', '35%'],
    ],
    fire(w, u, _aim, l) {
      const r = area(u, 4.4);
      w.fx('whirl', u.x, u.y, { r, e: 'water' });
      w.circle(
        u,
        u.x,
        u.y,
        r,
        () => sd(w, u, this, l),
        { skill: this.id, melee: true, slow: 35, slowDur: 2 },
        t => {
          if (t.rank < 3) {
            const d = Math.hypot(t.x - u.x, t.y - u.y);
            const k = (Math.max(0, d - 1.4) * 2.6) / t.mass;
            t.kx = ((u.x - t.x) / (d || 1)) * k;
            t.ky = ((u.y - t.y) / (d || 1)) * k;
          }
        },
      );
    },
  },
  {
    id: 'thunderhead',
    name: 'Thunderhead',
    cls: C,
    tree: 1,
    tier: 4,
    icon: 'thunderhead',
    attack: true,
    weapon: 'melee',
    anim: 'castUp',
    time: 0.85,
    hit: 0.5,
    range: 12,
    mana: cost(15, 0.7),
    cd: l => Math.max(3, 6 - l * 0.1),
    wd: lin(0.6, 0.03),
    dmg: l => ({ light: grow(13, l) }),
    syn: [
      ['stormcast', 6],
      ['vault', 4],
      ['keeneye', 2],
    ],
    desc: 'Point at the sky. Lightning answers for every mark you have made.',
    info: l => [['Unmarked strikes', num(2 + Math.floor(l / 5))]],
    fire(w, u, _aim, l) {
      let free = 2 + Math.floor(l / 5);
      for (const t of w.near(u.x, u.y, 12, 1, [])) {
        const q = w.hasBuff(t, 'quarry');
        if (!q && free-- <= 0) continue;
        w.fx('strike', t.x, t.y);
        w.circle(u, t.x, t.y, 1.1, sd(w, u, this, l, q ? 0.8 + q.stacks * 0.1 : 0.7), { skill: this.id, stun: 0.25 });
      }
      w.emit('shake', { a: 0.12, x: u.x, y: u.y });
    },
  },
  {
    id: 'keeneye',
    name: 'Keen Eye',
    cls: C,
    tree: 2,
    tier: 0,
    icon: 'keeneye',
    passive: true,
    desc: 'You see where it will hurt. Raises critical chance and the worth of every mark.',
    mods: l => [['crit', 2 + 0.7 * l]],
    info: l => [
      ['Critical chance', '+' + (2 + 0.7 * l).toFixed(1) + '%'],
      ['Per mark', '+' + (4 + 0.25 * l).toFixed(1) + '%'],
    ],
  },
  {
    id: 'strawsister',
    name: 'Straw Sister',
    cls: C,
    tree: 2,
    tier: 1,
    icon: 'strawsister',
    spell: true,
    anim: 'cast',
    time: 0.6,
    hit: 0.4,
    range: 8,
    mana: cost(10, 0.4),
    cd: () => 9,
    dmg: l => ({ phys: grow(9, l) }),
    syn: [['saltwalker', 5]],
    minion: true,
    desc: 'An effigy in your coat. They cannot leave her alone, and she is full of needles.',
    info: (l, u) => [
      ['Her life', num(grow(34, l) * (1 + (u?.st.minLife ?? 0) / 100))],
      ['Stands for', sec(7 + 0.15 * l)],
    ],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 8);
      const m = w.summon(u, 'strawsister', p.x, p.y, { hp: grow(34, l), life: 7 + 0.15 * l, max: 1 });
      if (!m) return;
      const burst = (w2: typeof w, s: typeof m) => {
        w2.fx('needles', s.x, s.y, { r: 3.2 });
        w2.circle(u, s.x, s.y, area(u, 3.2), () => sd(w2, u, S, l), { skill: S.id, spell: true, bleed: 0.2 });
      };
      m.data.onExpire = burst;
      m.data.onDeath = burst;
      for (const e of w.near(p.x, p.y, 9, 1, [])) if (e.data) e.data.tT = 0;
    },
  },
  {
    id: 'saltwalker',
    name: 'Saltwalker',
    cls: C,
    tree: 2,
    tier: 2,
    icon: 'saltwalker',
    passive: true,
    desc: 'Raised on wet rocks. Harder to catch, harder to hit.',
    mods: l => [
      ['evade', 4 + (22 * l) / (l + 14)],
      ['ms', 3 + (16 * l) / (l + 16)],
      ['dodgeCd', 8 + l],
    ],
    info: l => [
      ['Evade', pct(4 + (22 * l) / (l + 14))],
      ['Movement', '+' + pct(3 + (16 * l) / (l + 16))],
    ],
  },
  {
    id: 'erne',
    name: 'Erne',
    cls: C,
    tree: 2,
    tier: 3,
    icon: 'erne',
    spell: true,
    anim: 'castUp',
    time: 0.7,
    hit: 0.5,
    range: 0,
    self: true,
    mana: cost(18, 0.8),
    minion: true,
    dmg: l => ({ phys: grow(4.2, l) }),
    syn: [
      ['keeneye', 6],
      ['strawsister', 3],
    ],
    desc: 'A sea eagle. She dives, she marks, she does not come when called, she was already here.',
    info: (l, u) => [
      ['Her damage', num(grow(4.2, l) * (1 + (u?.st.minDmg ?? 0) / 100))],
      ['Stays', 'until dismissed'],
    ],
    fire(w, u, _a, l) {
      const d = grow(4.2, l) * (1 + (hard(u, 'keeneye') * 6 + hard(u, 'strawsister') * 3) / 100);
      const m = w.summon(u, 'erne', u.x + 1, u.y + 1, { hp: 9999, dmg: d, max: 1 });
      if (m) {
        m.data.onHit = (w: any, _s: any, t: any) => addQuarry(w, u, t, 2);
        m.invuln = 1e9;
      }
    },
  },
  {
    id: 'through',
    name: 'Through and Through',
    cls: C,
    tree: 2,
    tier: 4,
    icon: 'through',
    passive: true,
    desc: 'One arrow, several funerals.',
    mods: l => [
      ['pierce', 14 + 4.5 * l],
      ['physPct', 4 + 2.5 * l],
      ['lightPct', 4 + 2 * l],
      ['projSpd', 10],
    ],
    info: l => [
      ['Pierce chance', pct(14 + 4.5 * l)],
      ['Physical damage', '+' + pct(4 + 2.5 * l)],
      ['Lightning damage', '+' + pct(4 + 2 * l)],
    ],
  },
];
const area0 = (u: any, r: number) => (r * (1 + (u?.st.area ?? 0) / 200)).toFixed(1);
export function addQuarry(w: any, u: any, t: any, n = 1) {
  if (t.dead) return;
  const kl = u.data.char ? hard(u, 'keeneye') + (u.st.sk.keeneye ?? 0) : 0;
  w.buff(t, { id: 'quarry', dur: 6, stacks: n, maxStacks: 5, debuff: true, data: { crit: 4 + 0.25 * kl }, src: u });
}
