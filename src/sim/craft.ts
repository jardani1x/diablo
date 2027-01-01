import { Rng } from '../core/rng';
import { BASES, GRADES, loose, RELIC } from '../data/items';
import { hollow, Item, makeItem, makeKeep, makeRelic } from './loot';
import type { Mod } from './stats';

/** The Sexton's Box: three squares by four. Put things in, shut the lid, count to three. */
export const BOX_W = 3,
  BOX_H = 4;
export interface Recipe {
  id: string;
  name: string;
  takes: string;
  gives: string;
  /** Said in the list until it has been done once. */
  hint?: string;
  fits: (it: Item[], lvl: number) => boolean;
  make: (r: Rng, it: Item[], lvl: number) => Item | 'field';
}

const rel = (l: Item[]) => l.filter(i => i.relic),
  gear = (l: Item[]) => l.filter(i => !loose(i.fam)),
  keep = (l: Item[]) => l.filter(i => BASES[i.fam].kind === 'keep');
const only = (l: Item[], g: number, r: number, k = 0) =>
  l.length === g + r + k && gear(l).length === g && rel(l).length === r && keep(l).length === k;
const best = (l: Item[]) => Math.max(...l.map(i => i.il));
/** What each saint does to a thing that is Wrought in their name. */
const WROUGHT: Record<string, (l: number) => Mod[]> = {
  tongue: l => [
    ['firePct', 10 + l * 0.25],
    ['fireAdd', 2 + l * 0.4],
  ],
  finger: l => [
    ['coldPct', 10 + l * 0.25],
    ['coldAdd', 2 + l * 0.36],
  ],
  eye: l => [
    ['lightPct', 10 + l * 0.25],
    ['lightAdd', 2 + l * 0.4],
  ],
  rib: l => [
    ['ll', 1.5 + l * 0.04],
    ['life', 8 + l * 0.9],
  ],
  tooth: l => [
    ['deadly', 8 + l * 0.2],
    ['crush', 4 + l * 0.12],
  ],
  heart: l => [
    ['resAll', 5 + l * 0.14],
    ['radPct', 8 + l * 0.2],
  ],
  skull: l => [
    ['mf', 10 + l * 0.35],
    ['allPct', 4 + l * 0.12],
  ],
};
export const RECIPES: Recipe[] = [
  {
    id: 'three',
    name: 'Three of a kind',
    takes: 'Three relics alike',
    gives: 'One, a grade better',
    fits: l =>
      only(l, 0, 3) &&
      l.every(i => i.relic!.id === l[0].relic!.id && i.relic!.g === l[0].relic!.g) &&
      l[0].relic!.g < GRADES.length - 1,
    make: (r, l) => makeRelic(r, 1, l[0].relic!.id, l[0].relic!.g + 1),
  },
  {
    id: 'again',
    name: 'Try again',
    takes: 'A Tempered or Storied thing and three relics',
    gives: 'The same shape, with other properties',
    fits: l => only(l, 1, 3) && [1, 2].includes(gear(l)[0].q) && !gear(l)[0].hol,
    make: (r, l, lvl) => {
      const g = gear(l)[0];
      const n = makeItem(r, Math.max(g.il, lvl), { fam: g.fam, q: g.q as 1 | 2 });
      n.so = Math.max(n.so, g.so);
      return n;
    },
  },
  {
    id: 'wrought',
    name: 'Wrought work',
    takes: 'A Tempered thing, a relic and a keepsake',
    gives: 'Something Wrought: two gifts from the saint, the rest by luck',
    fits: l => only(l, 1, 1, 1) && gear(l)[0].q === 1,
    make: (r, l, lvl) => {
      const g = gear(l)[0],
        s = rel(l)[0].relic!,
        il = Math.max(g.il, lvl),
        n = makeItem(r, il, { fam: g.fam, q: 2 });
      n.q = 5;
      n.name = `${RELIC[s.id].name}-Wrought ${n.base}`;
      const k = 0.7 + s.g * 0.15;
      const own = WROUGHT[s.id](il).map(
        ([a, b]) => [a, Math.max(1, Math.round(b * k * r.range(0.85, 1.15) * 10) / 10)] as Mod,
      );
      n.mods = [
        ...own.map(([a, b]) => [a, b >= 10 ? Math.round(b) : b] as Mod),
        ...n.mods.filter(m => !own.some(o => o[0] === m[0])).slice(0, 4),
      ];
      return n;
    },
  },
  {
    id: 'raise',
    name: 'Bring it up to date',
    takes: 'Something with a name of its own, below your level, and two relics',
    gives: 'The same thing, made again for who you are now',
    fits: (l, lvl) => only(l, 1, 2) && gear(l)[0].q >= 2 && gear(l)[0].il < lvl && !gear(l)[0].gems.length,
    make: (r, l, lvl) => {
      const g = gear(l)[0];
      if (g.uniq || g.piece) {
        const n = makeItem(r, lvl, g.uniq ? { uniq: g.uniq } : { piece: g.piece });
        n.so = Math.max(n.so, g.so);
        return g.hol && !n.hol ? hollow(n) : n;
      }
      const n = makeItem(r, lvl, { fam: g.fam, q: 0, sockets: 0 });
      if (n.hol && !g.hol) {
        delete n.hol;
        if (n.dmg) n.dmg = [Math.round(n.dmg[0] / 1.4), Math.round(n.dmg[1] / 1.4)];
        if (n.armor) n.armor = Math.round(n.armor / 1.4);
      } else if (g.hol && !n.hol) hollow(n);
      return { ...n, q: g.q, name: g.name, mods: g.mods, so: g.so, req: Math.max(n.req, Math.floor(lvl * 0.78)) };
    },
  },
  {
    id: 'open',
    name: 'Holes',
    takes: 'A Common thing without sockets, and two relics',
    gives: 'The same thing, with as many as it felt like',
    fits: l => only(l, 1, 2) && gear(l)[0].q === 0 && !gear(l)[0].so && BASES[gear(l)[0].fam].sockets > 0,
    make: (r, l) => {
      const g = gear(l)[0];
      g.so = r.int(1, BASES[g.fam].sockets);
      return g;
    },
  },
  {
    id: 'rings',
    name: 'Links',
    takes: 'Three rings',
    gives: 'Something for the neck',
    fits: l => l.length === 3 && l.every(i => i.fam === 'ring'),
    make: (r, l) => makeItem(r, best(l), { fam: 'neck', q: Math.min(2, ...l.map(i => i.q)) as 1 | 2 }),
  },
  {
    id: 'necks',
    name: 'Unlinking',
    takes: 'Three things from necks',
    gives: 'A ring',
    fits: l => l.length === 3 && l.every(i => i.fam === 'neck'),
    make: (r, l) => makeItem(r, best(l), { fam: 'ring', q: Math.min(2, ...l.map(i => i.q)) as 1 | 2 }),
  },
  {
    id: 'keeps',
    name: 'Other people\u2019s things',
    takes: 'Three keepsakes the same size',
    gives: 'One, remembering something else',
    fits: l => l.length === 3 && keep(l).length === 3 && l.every(i => i.fam === l[0].fam),
    make: (r, l, lvl) => makeKeep(r, Math.max(best(l), lvl), l[0].fam),
  },
  {
    id: 'field',
    name: 'A way to the lower field',
    takes: 'A Walking Stick and a Skull of Saint Nobody',
    gives: 'A hole in the middle of Lanthorn',
    hint: 'There was a letter for Maud about turnips. Nobody walked back from it, though somebody left with a stick.',
    fits: l => only(l, 1, 1) && gear(l)[0].fam === 'staff' && gear(l)[0].tier === 0 && rel(l)[0].relic!.id === 'skull',
    make: () => 'field',
  },
];
/** Which lines in the lid have something to say about this. The way to the lower field is not one of them: that is told elsewhere, and only half. */
export function writtenAbout(i: Item): string[] {
  const o: string[] = [];
  if (i.relic) o.push('three');
  if (BASES[i.fam].kind === 'keep') o.push('keeps', 'wrought');
  if (!loose(i.fam)) {
    if (i.q === 1) o.push('again', 'wrought');
    if (i.q >= 2) o.push('raise');
    if (i.q === 2) o.push('again');
    if (i.q === 0 && !i.so && BASES[i.fam].sockets > 0) o.push('open');
    if (i.fam === 'ring') o.push('rings');
    if (i.fam === 'neck') o.push('necks');
  }
  return o;
}
export const recipeFor = (l: Item[], lvl: number): Recipe | null =>
  l.length ? (RECIPES.find(q => q.fits(l, lvl)) ?? null) : null;
