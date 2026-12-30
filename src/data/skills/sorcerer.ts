import type { SkillDef, Unit, Dmg, HitOpts } from '../../sim/types';
import type { World } from '../../sim/world';
import { grow, cost, sd, spotAt, area, durn, facing, dirX, dirY, TAU, pct, sec, num, scale, total } from './util';
const C = 'sorcerer';
const ar = (u: any, r: number) => (r * (1 + (u?.st.area ?? 0) / 200)).toFixed(1);

/** Conjunction: a second element consumes the first and the two disagree violently. */
export function conjoin(w: World, u: Unit, t: Unit, d: Dmg, o: HitOpts) {
  if (o.proc || (t.data.conjT ?? 0) > w.time) return;
  const e =
    (d.fire ?? 0) >= (d.cold ?? 0) && (d.fire ?? 0) >= (d.light ?? 0)
      ? 'fire'
      : (d.cold ?? 0) >= (d.light ?? 0)
        ? 'cold'
        : 'light';
  const v = d[e] ?? 0;
  if (v <= 0) return;
  const burn = w.hasBuff(t, 'burn'),
    cold = w.hasBuff(t, 'chill') ?? w.hasBuff(t, 'freeze'),
    shock = w.hasBuff(t, 'shock');
  let k = '';
  if (e === 'fire' && cold) {
    k = 'scald';
    w.dropBuff(t, 'chill');
    w.dropBuff(t, 'freeze');
  } else if (e === 'cold' && burn) {
    k = 'scald';
    w.dropBuff(t, 'burn');
  } else if (e === 'cold' && shock) {
    k = 'shatter';
    w.dropBuff(t, 'shock');
  } else if (e === 'light' && cold) {
    k = 'shatter';
    w.dropBuff(t, 'chill');
    w.dropBuff(t, 'freeze');
  } else if (e === 'light' && burn) {
    k = 'flash';
    w.dropBuff(t, 'burn');
  } else if (e === 'fire' && shock) {
    k = 'flash';
    w.dropBuff(t, 'shock');
  }
  if (!k) return;
  t.data.conjT = w.time + 0.7;
  w.emit('conj', { x: t.x, y: t.y, k });
  const O = { proc: true, spell: true, chill: 0 } as HitOpts;
  if (k === 'scald') {
    w.fx('steam', t.x, t.y, { r: 2.3 });
    w.circle(u, t.x, t.y, 2.3, { fire: v * 0.4, cold: v * 0.4 }, { ...O, slow: 30 });
  } else if (k === 'shatter') {
    w.fx('shatter', t.x, t.y, { r: 1.5 });
    w.hit(u, t, { cold: v * 0.9 }, { ...O, forceCrit: true });
    for (let i = 0; i < 6; i++)
      w.shoot(u, {
        x: t.x,
        y: t.y,
        a: (i * TAU) / 6,
        speed: 9,
        art: 'iceshard',
        dmg: { cold: v * 0.3 },
        opts: O,
        life: 0.45,
        hit: new Set([t.id]),
      });
  } else {
    let n = 4;
    let from = t;
    for (const q of w.near(t.x, t.y, 5, 1, [])) {
      if (q === t || n-- <= 0) continue;
      w.fx('arc', from.x, from.y, { tx: q.x, ty: q.y, e: 'fire' });
      w.fx('blast', q.x, q.y, { r: 0.9, e: 'fire' });
      w.hit(u, q, { light: v * 0.35, fire: v * 0.35 }, O);
      from = q;
    }
    w.hit(u, t, { light: v * 0.5 }, O);
  }
}

export const SORCERER: SkillDef[] = [
  {
    id: 'cinderbolt',
    name: 'Cinderbolt',
    cls: C,
    tree: 0,
    tier: 0,
    icon: 'cinderbolt',
    spell: true,
    anim: 'cast',
    time: 0.72,
    hit: 0.42,
    range: 12,
    mana: cost(3.2, 0.45),
    dmg: l => ({ fire: grow(7, l) }),
    syn: [
      ['fallennoon', 8],
      ['bankedcoals', 5],
    ],
    desc: 'A coal from no hearth in particular. Bursts on what it meets.',
    info: (_l, u) => [['Burst radius', ar(u, 1.5)]],
    fire(w, u, aim, l) {
      const d = sd(w, u, this, l),
        S = this;
      w.shoot(u, {
        a: aim.a,
        speed: 13,
        art: 'firebolt',
        dmg: d,
        opts: { skill: S.id, spell: true, burn: 0.3 },
        r: 0.3,
        onEnd: (w, p) => {
          const r = area(u, 1.5);
          w.fx('blast', p.x, p.y, { r, e: 'fire' });
          w.near(p.x, p.y, r, 1, []).forEach(t => {
            if (!p.hit.has(t.id)) w.hit(u, t, scale(d, 0.6), { skill: S.id, spell: true, burn: 0.3 });
          });
        },
      });
      w.emit('shoot', { u: u.id, art: 'firebolt' });
    },
  },
  {
    id: 'candlewall',
    name: 'Candlewall',
    cls: C,
    tree: 0,
    tier: 1,
    icon: 'candlewall',
    spell: true,
    anim: 'cast',
    time: 0.75,
    hit: 0.45,
    range: 10,
    mana: cost(9, 0.6),
    cd: () => 1.5,
    dmg: l => ({ fire: grow(2.3, l) }),
    syn: [
      ['cinderbolt', 5],
      ['furnacebreath', 6],
    ],
    desc: 'A row of candles the height of a man. Walking through is a decision.',
    info: (l, u) => [
      ['Damage is per', 'half second'],
      ['Length', num(5 + 0.12 * l)],
      ['Burns for', sec(durn0(u, 4.5))],
    ],
    fire(w, u, aim, l) {
      const p = spotAt(w, u, aim, 10);
      const L = 5 + 0.12 * l,
        n = Math.round(L / 0.95);
      const a = aim.a + Math.PI / 2;
      const d = sd(w, u, this, l);
      for (let i = 0; i < n; i++) {
        const k = (i - (n - 1) / 2) * 0.95;
        const x = p.x + dirX(a) * k,
          y = p.y + dirY(a) * k;
        if (w.level.solidAt(x, y)) continue;
        w.zone({
          owner: u,
          x,
          y,
          r: 0.7,
          dur: durn(u, 4.5),
          tick: 0.5,
          tt: 0.05 + Math.abs(k) * 0.03,
          art: 'firewall',
          dmg: d,
          opts: { skill: this.id, spell: true, burn: 0.3, noCrit: true },
        });
      }
      w.fx('ignite', p.x, p.y, {});
    },
  },
  {
    id: 'furnacebreath',
    name: 'Furnace Breath',
    cls: C,
    tree: 0,
    tier: 2,
    icon: 'furnacebreath',
    spell: true,
    anim: 'channel',
    time: 0.4,
    channel: true,
    tick: 0.16,
    range: 5,
    mana: cost(1.7, 0.11),
    dmg: l => ({ fire: grow(2.5, l) }),
    syn: [
      ['candlewall', 7],
      ['bankedcoals', 5],
    ],
    desc: 'Hold to exhale what the furnace dreams about.',
    info: (_l, u) => [
      ['Damage is', 'six times a second'],
      ['Reach', ar(u, 5)],
    ],
    fire(w, u, aim, l) {
      const R = area(u, 5);
      w.arc(
        u,
        R,
        48,
        () => sd(w, u, this, l),
        { skill: this.id, spell: true, melee: false, burn: 0.5, noReact: false },
        aim.a,
      );
      w.fx('breath', u.x, u.y, { a: aim.a, len: R, u: u.id });
    },
  },
  {
    id: 'bankedcoals',
    name: 'Banked Coals',
    cls: C,
    tree: 0,
    tier: 3,
    icon: 'bankedcoals',
    passive: true,
    desc: 'What you set alight stays lit, and sometimes goes off.',
    mods: l => [
      ['firePct', 6 + 4 * l],
      ['burnPct', 10 + 6 * l],
    ],
    info: l => [
      ['Fire damage', '+' + pct(6 + 4 * l)],
      ['Burning dead explode', pct(20 + 2.5 * l)],
    ],
  },
  {
    id: 'fallennoon',
    name: 'Fallen Noon',
    cls: C,
    tree: 0,
    tier: 4,
    icon: 'fallennoon',
    spell: true,
    anim: 'castUp',
    time: 0.95,
    hit: 0.5,
    range: 11,
    mana: cost(17, 1),
    cd: () => 2,
    dmg: l => ({ fire: grow(27, l) }),
    syn: [
      ['cinderbolt', 7],
      ['candlewall', 5],
    ],
    desc: 'You remember where noon used to be, and you call a piece of it down.',
    info: (_l, u) => [
      ['Radius', ar(u, 3.1)],
      ['Falls after', '0.9s'],
    ],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 11);
      const r = area(u, 3.1);
      const d = sd(w, u, S, l);
      w.fx('meteor', p.x, p.y, { r, dur: 0.9 });
      w.zone({
        owner: u,
        x: p.x,
        y: p.y,
        r,
        dur: 0.05,
        delay: 0.9,
        tick: 9,
        art: 'none',
        onTick: (w, z) => {
          w.fx('meteorhit', z.x, z.y, { r });
          w.emit('shake', { a: 0.3, x: z.x, y: z.y });
          w.circle(u, z.x, z.y, r, d, { skill: S.id, spell: true, burn: 0.35, stun: 0.4, heavy: true });
          w.zone({
            owner: u,
            x: z.x,
            y: z.y,
            r: r * 0.75,
            dur: durn(u, 3),
            tick: 0.5,
            art: 'fire',
            dmg: scale(d, 0.07),
            opts: { dot: true, noCrit: true, quiet: true, skill: S.id },
          });
        },
      });
    },
  },
  {
    id: 'rimeshard',
    name: 'Rimeshard',
    cls: C,
    tree: 1,
    tier: 0,
    icon: 'rimeshard',
    spell: true,
    anim: 'cast',
    time: 0.68,
    hit: 0.42,
    range: 12,
    mana: cost(2.8, 0.38),
    dmg: l => ({ cold: grow(7.6, l) }),
    syn: [
      ['hoarlantern', 6],
      ['winterring', 5],
    ],
    desc: 'A sliver of the first winter. Goes through, and slows whoever is left.',
    info: l => [
      ['Shards', num(l >= 16 ? 5 : l >= 8 ? 3 : 1)],
      ['Pierces', num(1 + Math.floor(l / 6))],
    ],
    fire(w, u, aim, l) {
      const n = l >= 16 ? 5 : l >= 8 ? 3 : 1;
      for (let i = 0; i < n; i++)
        w.shoot(u, {
          a: aim.a + (i - (n - 1) / 2) * 0.13,
          speed: 16,
          art: 'iceshard',
          dmg: sd(w, u, this, l, n > 1 ? 0.72 : 1),
          opts: { skill: this.id, spell: true, chill: 2.5 },
          pierce: 1 + Math.floor(l / 6),
          life: 0.85,
        });
      w.emit('shoot', { u: u.id, art: 'iceshard' });
    },
  },
  {
    id: 'winterring',
    name: 'Winterring',
    cls: C,
    tree: 1,
    tier: 1,
    icon: 'winterring',
    spell: true,
    anim: 'castDown',
    time: 0.7,
    hit: 0.42,
    range: 0,
    self: true,
    mana: cost(9, 0.55),
    cd: l => Math.max(2.5, 5 - l * 0.1),
    dmg: l => ({ cold: grow(6.8, l) }),
    syn: [
      ['rimeshard', 5],
      ['longwinter', 5],
    ],
    desc: 'Everything near you is reminded of the weather.',
    info: (l, u) => [
      ['Radius', ar(u, 4.2)],
      ['Freezes for', sec(1.2 + 0.05 * l)],
    ],
    fire(w, u, _a, l) {
      const r = area(u, 4.2);
      w.fx('nova', u.x, u.y, { r, e: 'cold' });
      w.circle(
        u,
        u.x,
        u.y,
        r,
        () => sd(w, u, this, l),
        { skill: this.id, spell: true, chill: 3 },
        t => {
          if (!t.dead) w.stun(t, 1.2 + 0.05 * l, true);
        },
      );
    },
  },
  {
    id: 'coatofrime',
    name: 'Coat of Rime',
    cls: C,
    tree: 1,
    tier: 2,
    icon: 'coatofrime',
    spell: true,
    anim: 'cast',
    time: 0.55,
    hit: 0.4,
    range: 0,
    self: true,
    mana: cost(12, 0.6),
    cd: () => 10,
    dmg: l => ({ cold: grow(3.6, l) }),
    syn: [['winterring', 5]],
    desc: 'Wear the frost. It takes the blow, and gives some back.',
    info: (l, u) => [
      ['Absorbs', num(grow(17, l) * (1 + (u?.st.coldPct ?? 0) / 200))],
      ['Armour', '+' + pct(20 + 4 * l)],
      ['Lasts', sec(durn0(u, 18))],
    ],
    fire(w, u, _a, l) {
      const S = this;
      w.fx('frostcoat', u.x, u.y, { u: u.id });
      w.buff(u, {
        id: 'rimecoat',
        name: S.name,
        icon: S.icon,
        dur: durn(u, 18),
        absorb: grow(17, l) * (1 + u.st.coldPct / 200),
        mods: [['armorPct', 20 + 4 * l]],
        art: 'rime',
        data: { l },
      });
    },
  },
  {
    id: 'hoarlantern',
    name: 'Hoarlantern',
    cls: C,
    tree: 1,
    tier: 3,
    icon: 'hoarlantern',
    spell: true,
    anim: 'cast',
    time: 0.85,
    hit: 0.45,
    range: 12,
    mana: cost(12, 0.7),
    cd: () => 1,
    dmg: l => ({ cold: grow(5, l) }),
    syn: [
      ['rimeshard', 6],
      ['longwinter', 4],
    ],
    desc: 'A lamp that burns cold. It drifts, spitting ice in every direction, then breaks.',
    info: () => [['Damage is', 'per shard']],
    fire(w, u, aim, l) {
      const S = this;
      w.shoot(u, {
        a: aim.a,
        speed: 5.4,
        art: 'hoarorb',
        dmg: {},
        opts: { spell: true },
        pierce: 999,
        life: 1.7,
        r: 0.1,
        size: 1.6,
        onHit: () => 'handled' as any,
        onTick: (w, p, dt) => {
          p.data ??= { t: 0, a: 0 };
          p.data.t -= dt;
          if (p.data.t <= 0) {
            p.data.t += 0.075;
            p.data.a += 2.4;
            w.shoot(u, {
              x: p.x,
              y: p.y,
              a: p.data.a,
              speed: 10,
              art: 'iceshard',
              size: 0.7,
              dmg: sd(w, u, S, l),
              opts: { skill: S.id, spell: true, chill: 2 },
              life: 0.5,
            });
          }
        },
        onEnd: (w, p) => {
          w.fx('nova', p.x, p.y, { r: 2, e: 'cold' });
          for (let i = 0; i < 14; i++)
            w.shoot(u, {
              x: p.x,
              y: p.y,
              a: (i * TAU) / 14,
              speed: 10,
              art: 'iceshard',
              size: 0.8,
              dmg: sd(w, u, S, l),
              opts: { skill: S.id, spell: true, chill: 2 },
              life: 0.5,
            });
        },
      });
      w.emit('shoot', { u: u.id, art: 'hoarorb' });
    },
  },
  {
    id: 'longwinter',
    name: 'The Long Winter',
    cls: C,
    tree: 1,
    tier: 4,
    icon: 'longwinter',
    spell: true,
    anim: 'castUp',
    time: 0.95,
    hit: 0.5,
    range: 11,
    mana: cost(20, 1.05),
    cd: l => Math.max(3, 6 - l * 0.12),
    dmg: l => ({ cold: grow(9.4, l) }),
    syn: [
      ['rimeshard', 4],
      ['winterring', 4],
      ['hoarlantern', 4],
    ],
    desc: 'Twelve years of it, in one place, all at once.',
    info: (_l, u) => [
      ['Radius', ar(u, 4)],
      ['Lasts', sec(durn0(u, 5))],
    ],
    fire(w, u, aim, l) {
      const S = this;
      const p = spotAt(w, u, aim, 11),
        r = area(u, 4);
      w.zone({
        owner: u,
        x: p.x,
        y: p.y,
        r,
        dur: durn(u, 5),
        tick: 0.45,
        art: 'blizzard',
        onTick: (w, z) => {
          w.circle(u, z.x, z.y, r, () => sd(w, u, S, l), { skill: S.id, spell: true, chill: 2.5, noCrit: false });
        },
      });
    },
  },
  {
    id: 'static',
    name: 'Static',
    cls: C,
    tree: 2,
    tier: 0,
    icon: 'static',
    spell: true,
    anim: 'cast',
    time: 0.66,
    hit: 0.42,
    range: 9,
    mana: cost(3, 0.4),
    dmg: l => ({ light: grow(3.6, l) }),
    syn: [
      ['forkedtongue', 6],
      ['stormglass', 5],
    ],
    desc: 'Loose sparks along the ground. They wander, as sparks will.',
    info: l => [['Sparks', num(3 + Math.floor(l / 3))]],
    fire(w, u, aim, l) {
      const n = 3 + Math.floor(l / 3);
      for (let i = 0; i < n; i++) {
        let s = w.rng.next() * 9;
        w.shoot(u, {
          a: aim.a + (i - (n - 1) / 2) * 0.17,
          speed: 7.5,
          art: 'spark',
          dmg: sd(w, u, this, l),
          opts: { skill: this.id, spell: true },
          life: 1.25,
          onTick: (_w, p, dt) => {
            s += dt;
            const a = facing(p.vx, p.vy) + Math.sin(s * 13) * dt * 7,
              v = Math.hypot(p.vx, p.vy);
            p.vx = dirX(a) * v;
            p.vy = dirY(a) * v;
          },
        });
      }
      w.emit('shoot', { u: u.id, art: 'spark' });
    },
  },
  {
    id: 'forkedtongue',
    name: 'Forked Tongue',
    cls: C,
    tree: 2,
    tier: 1,
    icon: 'forkedtongue',
    spell: true,
    anim: 'cast',
    time: 0.72,
    hit: 0.42,
    range: 10,
    mana: cost(6, 0.6),
    dmg: l => ({ light: grow(8.6, l) }),
    syn: [
      ['static', 5],
      ['stormcrown', 5],
    ],
    desc: 'Lightning that tells one lie, then another, then another.',
    info: l => [['Leaps', num(4 + Math.floor(l / 4))]],
    fire(w, u, aim, l) {
      let t =
        aim.target && !aim.target.dead && aim.target.team === 1
          ? aim.target
          : w.nearest(u.x + dirX(aim.a) * 5, u.y + dirY(aim.a) * 5, 5.2, 1, q => w.sees(u.x, u.y, q.x, q.y));
      let fx = u.x,
        fy = u.y;
      let n = 4 + Math.floor(l / 4);
      const seen = new Set<number>();
      const d = sd(w, u, this, l);
      let k = 1;
      if (!t) {
        w.fx('arc', u.x, u.y, { tx: u.x + dirX(aim.a) * 5, ty: u.y + dirY(aim.a) * 5, z: 1.1 });
        return;
      }
      while (t && n-- >= 0) {
        w.fx('arc', fx, fy, { tx: t.x, ty: t.y, big: seen.size === 0 });
        seen.add(t.id);
        w.hit(u, t, scale(d, k), { skill: this.id, spell: true });
        k *= 0.92;
        fx = t.x;
        fy = t.y;
        const c: Unit = t;
        t = w.nearest(c.x, c.y, 4.6, 1, q => !seen.has(q.id) && w.sees(c.x, c.y, q.x, q.y));
      }
    },
  },
  {
    id: 'skip',
    name: 'Skip',
    cls: C,
    tree: 2,
    tier: 2,
    icon: 'skip',
    spell: true,
    anim: 'cast',
    time: 0.3,
    hit: 0.35,
    range: 9,
    mana: cost(9, -0.15),
    cd: l => Math.max(0.6, 3 - l * 0.12),
    dmg: l => ({ light: grow(4.6, l) }),
    syn: [
      ['static', 5],
      ['forkedtongue', 3],
    ],
    desc: 'You leave out the part in between. Thunder fills the gap.',
    info: (l, u) => [
      ['Distance', num(7 + 0.15 * l)],
      ['Clap radius', ar(u, 2.1)],
    ],
    fire(w, u, aim, l) {
      const M = 7 + 0.15 * l;
      let dx = aim.x - u.x,
        dy = aim.y - u.y;
      const d = Math.hypot(dx, dy);
      if (d > M) {
        dx *= M / d;
        dy *= M / d;
      }
      const ox = u.x,
        oy = u.y;
      let ok = false;
      for (let i = 0; i < 6 && !ok; i++) {
        const x = ox + dx,
          y = oy + dy;
        if (w.level.open(Math.floor(x), Math.floor(y)) && w.level.nav.path(ox, oy, x, y, 0.35, 6000))
          ok = w.teleport(u, x, y);
        dx *= 0.8;
        dy *= 0.8;
      }
      const r = area(u, 2.1);
      for (const [x, y] of [
        [ox, oy],
        [u.x, u.y],
      ]) {
        w.fx('nova', x, y, { r, e: 'light' });
        w.circle(u, x, y, r, () => sd(w, u, this, l), { skill: this.id, spell: true, stun: 0.3 });
      }
      u.invuln = Math.max(u.invuln, 0.15);
    },
  },
  {
    id: 'stormglass',
    name: 'Stormglass',
    cls: C,
    tree: 2,
    tier: 3,
    icon: 'stormglass',
    passive: true,
    desc: 'You keep a little weather in a bottle, and the bottle is you.',
    mods: l => [
      ['lightPct', 6 + 4 * l],
      ['crit', 1 + 0.55 * l],
      ['critDmg', 5 + 3 * l],
    ],
    info: l => [
      ['Lightning damage', '+' + pct(6 + 4 * l)],
      ['Critical chance', '+' + (1 + 0.55 * l).toFixed(1) + '%'],
      ['Critical damage', '+' + pct(5 + 3 * l)],
    ],
  },
  {
    id: 'stormcrown',
    name: 'Stormcrown',
    cls: C,
    tree: 2,
    tier: 4,
    icon: 'stormcrown',
    spell: true,
    anim: 'castUp',
    time: 0.8,
    hit: 0.5,
    range: 0,
    self: true,
    mana: cost(22, 1),
    cd: () => 12,
    dmg: l => ({ light: grow(11, l) }),
    syn: [
      ['forkedtongue', 5],
      ['stormglass', 4],
    ],
    desc: 'Wear the storm for a while. It strikes whoever it likes least.',
    info: (l, u) => [
      ['Strikes every', sec(Math.max(0.35, 0.8 - 0.015 * l))],
      ['Lasts', sec(durn0(u, 15))],
    ],
    fire(w, u, _a, l) {
      const S = this;
      w.buff(u, {
        id: 'stormcrown',
        name: S.name,
        icon: S.icon,
        dur: durn(u, 15),
        tick: Math.max(0.35, 0.8 - 0.015 * l),
        art: 'storm',
        onTick: (w, u) => {
          const c = w.near(u.x, u.y, 8.5, 1, []).filter(t => t.aggro && w.sees(u.x, u.y, t.x, t.y));
          if (!c.length) return;
          const t = w.rng.pick(c);
          w.fx('strike', t.x, t.y);
          w.circle(u, t.x, t.y, area(u, 1.2), sd(w, u, S, l), { skill: S.id, spell: true });
        },
      });
    },
  },
];
const durn0 = (u: any, t: number) => t * (1 + (u?.st.dur ?? 0) / 100);
void total;
