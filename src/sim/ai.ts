import { angDiff, facing, turnTo } from '../core/math';
import type { Unit } from './types';
import type { World } from './world';
import { MONSTERS, MonsterDef } from '../data/monsters';

/** Pick whoever is worth hitting: decoys first, then whoever is closest, with a bias toward the player. */
function pickTarget(w: World, u: Unit, r: number): Unit | null {
  let b: Unit | null = null,
    bs = 1e9;
  for (const t of w.active) {
    if (t.dead || t.team === u.team || t.team === 2 || t.stealth || t.data.ignored) continue;
    const d = Math.hypot(t.x - u.x, t.y - u.y);
    if (d > r) continue;
    const s = d * (t.data.taunt ? 0.25 : t.kind === 'player' ? 0.85 : 1);
    if (s < bs) {
      bs = s;
      b = t;
    }
  }
  return b;
}

function trySkills(w: World, u: Unit, d: MonsterDef, t: Unit, dist: number): boolean {
  const los = w.sees(u.x, u.y, t.x, t.y);
  for (const s of d.skills) {
    if ((u.cds[s.id] ?? 0) > w.time) continue;
    const reach = s.range + t.r + (s.range < 3 ? u.r : 0);
    if (dist > reach || dist < (s.min ?? 0)) continue;
    if (!los && s.range > 0) continue;
    if (s.when && !s.when(w, u, t)) continue;
    w.mobAction(u, s, t);
    return true;
  }
  return false;
}

function rouse(w: World, u: Unit, t: number) {
  const D = u.data;
  D.dormant = false;
  D.immune = false;
  u.aggro = true;
  u.spawnT = t;
  w.emit('wake', { u: u.id, x: u.x, y: u.y, def: u.def });
}

/**
 * Somebody told to hold a spot fights what comes near it and then goes back. Shot at from where they cannot answer,
 * they stand it three times and then come.
 */
function holds(w: World, u: Unit, t: Unit, dist: number, a: number, dt: number): boolean {
  const D = u.data,
    P = D.post as { x: number; y: number; r: number };
  D.goad ??= 0;
  if ((D.lastHit ?? -9) > (D.stung ?? -9) + 0.4) {
    D.stung = D.lastHit;
    if (dist > P.r + 3 && ++D.goad >= 3) {
      D.post = undefined;
      return false;
    }
  }
  if (Math.hypot(t.x - P.x, t.y - P.y) <= P.r) return false;
  if (Math.hypot(u.x - P.x, u.y - P.y) > 0.6) w.approach(u, P.x, P.y, dt, 0.9);
  else u.a = turnTo(u.a, a, dt * 2.6);
  return true;
}

export function thinkMonster(w: World, u: Unit, dt: number) {
  const D = u.data,
    d = MONSTERS[u.def];
  if (!d) return;
  const p = w.player;
  if (D.dormant) {
    if (!p.dead && Math.hypot(p.x - u.x, p.y - u.y) < (D.wakeR ?? 5.5) && !p.stealth) {
      rouse(w, u, 0.9);
      if (D.scene)
        for (const q of w.active) if (q.data.dormant && q.group === u.group) rouse(w, q, 1 + (q.id % 5) * 0.16);
    }
    return;
  }
  if (u.spawnT > 0) return;
  if (!u.aggro) {
    // idle
    D.look = (D.look ?? w.rng.next() * 0.4) - dt;
    if (D.look <= 0) {
      D.look = 0.3;
      const r = (d.sight ?? 10) * (p.stealth ? 0.2 : 1);
      if (!p.dead && Math.hypot(p.x - u.x, p.y - u.y) < r && w.sees(u.x, u.y, p.x, p.y)) {
        w.alert(u, p);
        return;
      }
    }
    if (!d.still && !D.post) {
      D.idle = (D.idle ?? w.rng.range(1, 5)) - dt;
      if (D.idle <= 0) {
        if (D.wander) {
          D.wander = null;
          D.idle = w.rng.range(2, 6);
        } else {
          const a = w.rng.next() * 6.28;
          const h = u.leash ?? u;
          D.wander = { x: h.x + Math.cos(a) * 2.5, y: h.y + Math.sin(a) * 2.5 };
          D.idle = 2.2;
        }
      }
      if (D.wander) {
        const dx = D.wander.x - u.x,
          dy = D.wander.y - u.y;
        if (Math.hypot(dx, dy) > 0.3) {
          if (!w.walk(u, facing(dx, dy), dt, 0.35)) D.wander = null;
        }
      }
    }
    return;
  }
  D.tT = (D.tT ?? 0) - dt;
  if (D.tT <= 0 || !D.tgt || D.tgt.dead || D.tgt.stealth) {
    D.tT = 0.35 + (u.id % 5) * 0.05;
    D.tgt = pickTarget(w, u, 30);
  }
  const t = D.tgt as Unit | null;
  if (!t) {
    u.a += Math.sin(w.time * 2 + u.id) * dt;
    return;
  }
  const dx = t.x - u.x,
    dy = t.y - u.y,
    dist = Math.hypot(dx, dy),
    a = facing(dx, dy);
  if (d.think && d.think(w, u, t, dist, dt)) return;
  if (D.flee > 0) {
    D.flee -= dt;
    if (!w.walk(u, a + Math.PI + Math.sin(w.time * 3 + u.id) * 0.5, dt, 1.15)) D.flee -= dt * 2;
    return;
  }
  D.gcd = (D.gcd ?? 0) - dt;
  if (D.gcd <= 0 && trySkills(w, u, d, t, dist)) {
    D.gcd = d.rest ? w.rng.range(d.rest[0], d.rest[1]) + (u.act?.dur ?? 0) : 0;
    return;
  }
  if (D.post && holds(w, u, t, dist, a, dt)) return;
  const want = d.keep ?? 0;
  const ai = D.ai ?? d.ai;
  if (ai === 'ranged' || ai === 'caster') {
    const los = w.sees(u.x, u.y, t.x, t.y);
    if (dist < want * 0.55 && los) {
      if (!w.walk(u, a + Math.PI + (u.id & 1 ? 0.5 : -0.5), dt, 0.85)) u.a = turnTo(u.a, a, dt * 8);
    } else if (dist > want || !los) w.approach(u, t.x, t.y, dt);
    else {
      D.strafe = (D.strafe ?? 0) - dt;
      if (D.strafe <= 0) {
        D.strafe = w.rng.range(1, 2.4);
        D.sd = w.rng.chance(0.4) ? 0 : w.rng.chance(0.5) ? 1 : -1;
      }
      if (D.sd) {
        w.walk(u, a + D.sd * 1.5, dt, 0.45);
        u.a = turnTo(u.a, a, dt * 14);
      } else u.a = turnTo(u.a, a, dt * 8);
    }
    return;
  }
  if (ai === 'fly') {
    D.orb = (D.orb ?? w.rng.next() * 6.28) + dt * 1.6 * (u.id & 1 ? 1 : -1);
    D.dive = (D.dive ?? w.rng.range(0.5, 2)) - dt;
    if (D.dive <= 0) {
      if (dist < 1.1) D.dive = w.rng.range(1.2, 2.8);
      w.walk(u, a, dt, 1.25);
    } else {
      const ox = t.x + Math.sin(D.orb) * 4 - u.x,
        oy = t.y + Math.cos(D.orb) * 4 - u.y;
      w.walk(u, facing(ox, oy), dt, 0.9);
    }
    return;
  }
  // melee: spread around the target rather than queueing
  const stop = d.reach ?? 1;
  if (dist > stop + t.r + u.r * 0.5) {
    let gx = t.x,
      gy = t.y;
    if (dist < 4.5 && dist > 1.6 && d.flank) {
      const s = (u.id * 2.399) % 6.28;
      gx += Math.sin(s) * 1.2;
      gy += Math.cos(s) * 1.2;
    }
    w.approach(u, gx, gy, dt);
  } else {
    u.a = turnTo(u.a, a, dt * (D.guard ? 2.6 : 10));
    if (Math.abs(angDiff(u.a, a)) < 0.3 && D.gcd > 0.2 && w.rng.chance(dt * 0.4)) w.walk(u, a + 1.5, dt, 0.5);
  }
}

export function thinkMinion(w: World, u: Unit, dt: number) {
  const o = u.owner ?? w.player,
    D = u.data,
    d = MONSTERS[u.def];
  if (d?.still) {
    D.tT = (D.tT ?? 0) - dt;
    if (D.tT <= 0) {
      D.tT = 0.25;
      D.tgt = w.nearest(u.x, u.y, d.sight ?? 7, 1, t => w.sees(u.x, u.y, t.x, t.y));
    }
    const t = D.tgt as Unit | null;
    if (t && !t.dead) {
      D.gcd = (D.gcd ?? 0) - dt;
      u.a = turnTo(u.a, facing(t.x - u.x, t.y - u.y), dt * 7);
      if (D.gcd <= 0) trySkills(w, u, d, t, Math.hypot(t.x - u.x, t.y - u.y));
    }
    return;
  }
  const od = Math.hypot(o.x - u.x, o.y - u.y);
  if (od > 17) {
    const a = w.rng.next() * 6.28;
    w.teleport(u, o.x + Math.cos(a) * 1.6, o.y + Math.sin(a) * 1.6);
    return;
  }
  D.tT = (D.tT ?? 0) - dt;
  if (D.tT <= 0 || D.tgt?.dead) {
    D.tT = 0.3;
    D.tgt =
      od > 12
        ? null
        : w.nearest(
            u.x,
            u.y,
            8.5,
            1,
            t =>
              (t.aggro || Math.hypot(t.x - o.x, t.y - o.y) < 6.5) &&
              Math.hypot(t.x - o.x, t.y - o.y) < 11 &&
              w.sees(u.x, u.y, t.x, t.y),
          );
  }
  const t = D.tgt as Unit | null;
  if (t && !t.dead) {
    const dist = Math.hypot(t.x - u.x, t.y - u.y);
    if (d.think?.(w, u, t, dist, dt)) return;
    D.gcd = (D.gcd ?? 0) - dt;
    if (D.gcd <= 0 && trySkills(w, u, d, t, dist)) return;
    const keep = d.keep ?? 0;
    if (keep && dist < keep) {
      u.a = turnTo(u.a, facing(t.x - u.x, t.y - u.y), dt * 10);
      if (dist < keep * 0.45) w.walk(u, facing(u.x - t.x, u.y - t.y), dt, 0.8);
      return;
    }
    if (dist > (d.reach ?? 1) + t.r) w.approach(u, t.x, t.y, dt, 1.05);
    return;
  }
  const slot = (u.id * 2.399) % 6.28,
    fx = o.x + Math.sin(slot) * 2.1,
    fy = o.y + Math.cos(slot) * 2.1;
  const fd = Math.hypot(fx - u.x, fy - u.y);
  if (fd > 1.3) w.approach(u, fx, fy, dt, fd > 5 ? 1.35 : fd > 2.5 ? 1.05 : 0.7);
}
