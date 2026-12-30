import { Bot } from './bot';
import { Rng } from '../../src/core/rng';
import { makeItem } from '../../src/sim/loot';
import { BASES } from '../../src/data/items';

/** A par character for a level: points spent, gear of that level in every slot. */
export function par(build: string, lvl: number, seed: number, q: 1 | 2 | 3 = 1): Bot {
  const b = new Bot(build, seed),
    ch = b.g.ch,
    r = new Rng(seed);
  ch.lvl = lvl;
  ch.ap = 5 * (lvl - 1) + 5;
  ch.sp = lvl + 1;
  if (lvl > 1) {
    const fam = b.b.fam![0] as keyof typeof BASES;
    ch.gear.weapon = makeItem(r, lvl, { fam, q });
    if (BASES[fam].two) delete ch.gear.off;
    const off =
      fam === 'bow'
        ? 'quiver'
        : ch.gear.off?.fam === 'shield'
          ? 'shield'
          : b.build === 'barbarian:dual' || b.build.startsWith('assassin')
            ? fam
            : fam === 'wand'
              ? 'orb'
              : null;
    if (off) ch.gear.off = makeItem(r, lvl, { fam: off as keyof typeof BASES, q });
    for (const s of ['head', 'chest', 'hands', 'belt', 'feet', 'neck'] as const) {
      const fams = Object.keys(BASES).filter(k => BASES[k as keyof typeof BASES].slot === s) as (keyof typeof BASES)[];
      ch.gear[s] = makeItem(r, lvl, { fam: r.pick(fams), q });
    }
    ch.gear.ring1 = makeItem(r, lvl, { fam: 'ring', q });
    ch.gear.ring2 = makeItem(r, lvl, { fam: 'ring', q });
  }
  b.spend();
  b.spend();
  ch.red = ch.blue = 5;
  b.g.u.dirty = true;
  b.g.w.refresh(b.g.u);
  b.g.u.hp = b.g.u.maxHp;
  b.g.u.mp = b.g.u.maxMp;
  return b;
}
