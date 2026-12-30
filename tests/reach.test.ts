import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { CLASSES, type ClassId } from '../src/data/classes';
import { CLASS_SKILLS } from '../src/data/skills';
import { newChar } from '../src/sim/character';
import { Game, outfit } from '../src/sim/game';

/**
 * Held on somebody who stands still, a skill walks the hero up to where it says it reaches and is used from there. It
 * ought to land from there, or he will stand at that spot and miss for as long as the key is down.
 */
describe('a skill that says how far it reaches', () => {
  for (const cls of Object.keys(CLASSES) as ClassId[])
    it(`${cls}: lands from there`, () => {
      const g = new Game(outfit(newChar('T', cls), new Rng(5)), { stash: [], gold: 0 }, 5);
      g.ch.lvl = 30;
      g.start();
      g.enter('moor', 'entry');
      const w = g.w,
        L = w.level;
      w.units = [g.u];
      let at = { x: 0, y: 0 },
        best = -1;
      for (let x = 14; x < L.w - 14; x += 3)
        for (let y = 14; y < L.h - 14; y += 3) {
          let n = 0;
          for (let i = -12; i <= 12; i += 2)
            for (let j = -12; j <= 12; j += 2) if (L.nav.fits(x + i, y + j, 0.5) && w.sees(x, y, x + i, y + j)) n++;
          if (n > best) {
            best = n;
            at = { x, y };
          }
        }
      const kind = g.u.weaponKind;
      for (const s of CLASS_SKILLS[cls]) {
        if (s.passive || s.aura || s.minion || s.self || !(s.dmg || s.wd) || (s.range ?? 0) < 3) continue;
        if ((s.weapon === 'bow') !== (kind === 'bow') && s.weapon) continue;
        g.ch.skills = { [s.id]: 8 };
        g.u.dirty = true;
        w.units = [g.u];
        w.zones = [];
        w.teleport(g.u, at.x - 12.4, at.y);
        const m = g.spawnMonster(w, 'gravewoken', at.x, at.y, {});
        m.data.baseHp = 1e7;
        w.refresh(m);
        m.hp = m.maxHp;
        g.u.cds = {};
        let casts = 0,
          hits = 0;
        for (let i = 0; i < 60 * 6; i++) {
          g.u.mp = g.u.maxMp;
          g.u.invuln = m.root = m.stun = 1e9;
          const I = g.ctl.i,
            was = g.u.act;
          I.unit = m.id;
          I.ax = m.x;
          I.ay = m.y;
          I.hold = s.id;
          w.events.length = 0;
          g.step(1 / 60);
          if (g.u.act && g.u.act !== was && g.u.act.id === s.id) casts++;
          hits += w.events.filter(e => e.t === 'hit' && e.u === m.id).length;
        }
        expect(casts, `${s.id} was never used`).toBeGreaterThan(0);
        expect(hits, `${s.id}: ${casts} times, and ${hits} landed`).toBeGreaterThanOrEqual(Math.floor(casts / 4));
      }
    }, 60000);
});
