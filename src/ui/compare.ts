import type { Game } from '../sim/game';
import type { Item } from '../sim/loot';
import { slotsFor } from '../sim/loot';
import type { Preview } from '../sim/preview';
import { homeOf } from '../sim/preview';
import { type Char, MAX_LEVEL, wearable } from '../sim/character';
import { POWERS } from '../data/powers';
import { BASES, QUALITY, type Slot } from '../data/items';
import { h, Kid } from './dom';
import { say, skillName } from './words';

/** What a thing would change: a few words at first, all of it when asked. The figures are the game's own (sim/preview.ts). */
const WHERE: Record<Slot, string> = {
  weapon: 'Main hand',
  off: 'Other hand',
  head: 'Head',
  chest: 'Body',
  hands: 'Hands',
  belt: 'Belt',
  feet: 'Feet',
  neck: 'Neck',
  ring1: 'Left finger',
  ring2: 'Right finger',
};
export const where = (s: Slot, it?: Item) =>
  s === 'weapon' && it && BASES[it.fam].two && it.fam !== 'bow' ? 'Both hands' : WHERE[s];
/** Everything at once, instead of a line or two. It stays as it was left. */
export const view = { full: false };

/** Every hand or finger it could go on, once the hero is good enough. */
export const placesFor = (ch: Char, it: Item): Slot[] => {
  const grown = { ...ch, lvl: MAX_LEVEL };
  return [...new Set<Slot>([...slotsFor(it), 'off'])].filter(s => !wearable(grown, it, s));
};
/** Where it would go if nobody says otherwise, first. */
export const placesInOrder = (ch: Char, it: Item): Slot[] => {
  const l = placesFor(ch, it),
    home = homeOf(ch, it);
  return home && l.includes(home) ? [home, ...l.filter(s => s !== home)] : l;
};

const pct = (v: number) => `${v >= 0 ? '+' : '\u2212'}${Math.abs(Math.round(v))}%`;
const col = (it: Item) => (it.relic ? '#c99ae0' : QUALITY[it.q].color);
const list = (l: Kid[]): Kid[] => l.flatMap((k, i) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', k]);
const named = (p: Preview): Kid[] =>
  p.out.length
    ? ['instead of ', ...list(p.out.map(o => h('b', { style: `color:${col(o.it)}` }, o.it.name)))]
    : ['nothing there now'];

/** Damage and toughness. Nothing in it is coloured as a gain unless it can be had by wearing the thing now. */
function sums(p: Preview, plain = false): Kid[] {
  const part = (v: number, w: string) =>
    Math.abs(v) < 0.5 ? null : h('span.sum' + (plain ? '' : v > 0 ? '.good' : '.bad'), null, `${pct(v)} ${w}`);
  // a figure for a weapon that shuts your skills off would only mislead
  const l = [p.lost.length ? null : part(p.dps, 'damage'), part(p.tough, 'toughness')].filter(Boolean) as Kid[];
  return l.length
    ? l.flatMap((k, i) => [i ? ', ' : '', k])
    : [h('span.dim', null, p.lost.length ? 'toughness stays as it is' : 'damage and toughness stay as they are')];
}

/** The same for a list, where there is room for nothing else. */
export const gains = (p: Preview) => sums(p);

/** Two or three lines for one place on the body. What stands in the way comes first and by itself; what would come of it is told as a forecast. */
export function brief(it: Item, p: Preview, lvl: number, head = true): HTMLElement {
  const L: Kid[] = [];
  if (head) L.push(h('p.where', null, h('b', null, where(p.slot, it)), ', ', named(p)));
  if (p.why) {
    L.push(h('p.no', null, p.later ? `Needs level ${p.at}. You are level ${lvl}.` : p.why));
    L.push(h('p.fore', null, p.later ? `Both outfits at level ${p.at}: ` : 'With room for it: ', sums(p, true)));
  } else L.push(h('p.sums', null, sums(p)));
  if (p.lost.length) L.push(h('p.bad', null, `You could not use ${list(p.lost.map(skillName)).join('')} with it`));
  return h('div.cmp', null, L);
}

const RES: [keyof Preview['res'], string][] = [
  ['fire', 'Fire'],
  ['cold', 'Cold'],
  ['light', 'Lightning'],
  ['pois', 'Poison'],
];
const step = (k: Kid, a: Kid, b: Kid, way: number) =>
  h(
    'li',
    null,
    h('span', null, k),
    h('b', null, a, ' \u2192 ', h('span' + (way > 0 ? '.good' : way < 0 ? '.bad' : ''), null, b)),
  );
/** The whole of it. */
export function whole(g: Game, it: Item, p: Preview): HTMLElement {
  const L: Kid[] = [brief(it, p, g.ch.lvl)];
  const res = RES.filter(([k]) => p.res[k][0] !== p.res[k][1]);
  const part = (t: string, ...k: Kid[]) => L.push(h('h4', null, t), ...k);
  if (res.length)
    part(
      'Resistance, as it counts',
      h(
        'ul.steps',
        null,
        res.map(([k, n]) => step(n, p.res[k][0] + '%', p.res[k][1] + '%', p.res[k][1] - p.res[k][0])),
      ),
    );
  if (p.pace.length)
    part(
      'Time for a blow or a spell, in 25ths of a second',
      h(
        'ul.steps',
        null,
        p.pace.map(q => step(skillName(q.id), q.was, q.now, q.was - q.now)),
      ),
    );
  if (p.ranks.length)
    part(
      'Ranks',
      h(
        'ul.steps',
        null,
        p.ranks.map(q => step(skillName(q.id), q.was, q.now, q.now - q.was)),
      ),
    );
  if (p.back.length) L.push(h('p.good', null, `You could use ${list(p.back.map(skillName)).join('')} again`));
  const gone = [...p.sets.filter(s => !s.on), ...p.powers.filter(s => !s.on)],
    come = [...p.sets.filter(s => s.on), ...p.powers.filter(s => s.on)];
  const line = (q: Preview['sets'][0] | Preview['powers'][0]) =>
    h(
      'li',
      null,
      'mods' in q
        ? [
            h('b', null, `${q.name}, ${q.n} worn: `),
            [...q.mods.map(m => say(m, g.ch.cls)), q.power ? POWERS[q.power] : ''].filter(Boolean).join(', '),
          ]
        : POWERS[q.id],
    );
  if (gone.length) part('What would stop', h('ul.gone', null, gone.map(line)));
  if (come.length) part('What would start', h('ul.come', null, come.map(line)));
  if (!res.length && !p.pace.length && !p.ranks.length && !gone.length && !come.length)
    L.push(h('p.dim', null, 'No resistance, rank or speed of yours would change by enough to matter.'));
  return h('div.deep', null, L);
}

/** The comparison as it stands on a card. `at` keeps to one hand or finger; otherwise the likeliest, with a word about the other. */
export function comparison(g: Game, it: Item, at?: Slot): { short: HTMLElement; long: HTMLElement } | null {
  const places = placesInOrder(g.ch, it),
    all = (at ? [at] : places).map(s => g.preview(it, s)).filter((p): p is Preview => !!p);
  if (!all.length) return null;
  const [p, ...rest] = all,
    lvl = g.ch.lvl;
  const short = brief(it, p, lvl);
  // the reason it cannot be had has been given once, and holds for the other hand as well
  for (const q of rest)
    short.append(
      h(
        'p.other',
        null,
        h('b', null, where(q.slot, it)),
        ', ',
        named(q),
        ': ',
        q.why && !p.why ? h('span.bad', null, q.why) : sums(q, !!q.why),
      ),
    );
  return {
    short,
    long: h(
      'div.both',
      null,
      all.map(q => whole(g, it, q)),
    ),
  };
}
