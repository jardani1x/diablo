import type { Game } from '../sim/game';
import type { Item } from '../sim/loot';
import { relicName, sellPrice, slotsFor } from '../sim/loot';
import { BASES, GRADES, LITANY, QUALITY, RELIC, SET, SET_PIECE, Slot, UNIQUE } from '../data/items';
import { POWERS } from '../data/powers';
import { CLASSES } from '../data/classes';
import { SKILLS, TIER_LEVEL, TREE_NAMES } from '../data/skills';
import { synergy } from '../data/skills/util';
import { ELEM_ADD, ELEM_NAME, ELEM_PCT, Elem, Mod, modText } from '../sim/stats';
import { skillRank, suits } from '../sim/character';
import type { SkillDef } from '../sim/types';
import { h, Kid, num } from './dom';
import { glass, itemArt } from './art';

export const skillName = (id: string) => SKILLS[id]?.name ?? id;
/** Mod text with the class's own words for its three trees. */
export function say(m: Mod, cls: string): string {
  const t = /^skT([012])$/.exec(m[0]);
  if (t) return `${m[1] >= 0 ? '+' : ''}${Math.round(m[1])} to ${TREE_NAMES[cls][+t[1]]}`;
  return modText(m, skillName);
}
const speedWord = (s: number) => (s >= 1.15 ? 'Very quick' : s >= 1.03 ? 'Quick' : s >= 0.95 ? 'Steady' : s >= 0.84 ? 'Slow' : 'Very slow');
const slotWord: Record<Slot, string> = { weapon: 'Weapon', off: 'Off hand', head: 'Head', chest: 'Body', hands: 'Hands', belt: 'Belt', feet: 'Feet', neck: 'Neck', ring1: 'Finger', ring2: 'Finger' };
export const SLOT_NAME = slotWord;
/** The colour class of a thing: five is relics, six is Wrought. */
export const tint = (it: Item) => (it.relic ? 5 : it.q === 5 ? 6 : it.q);
export const itemColor = (it: Item) => (it.relic ? '#c99ae0' : QUALITY[it.q].color);
const pct = (v: number) => `${v >= 0 ? '+' : '\u2212'}${Math.abs(Math.round(v))}%`;

export interface CardOpts {
  /** What a click would do, and what it costs. */
  price?: [string, number];
  compare?: boolean;
  worn?: boolean;
  hints?: string[];
}

export function itemCard(g: Game, it: Item, o: CardOpts = {}): HTMLElement {
  const ch = g.ch;
  const b = BASES[it.fam];
  const L: Kid[] = [];
  const kind = it.relic ? 'Relic' : b.kind === 'keep' ? `Keepsake${it.q === 3 ? '' : `, ${it.base.toLowerCase()}`}` : `${it.hol ? 'Hollow ' : ''}${it.q === 5 ? 'Wrought ' : ''}${it.q === 3 ? 'Hallowed ' : it.q === 4 ? 'Vestment, ' : ''}${it.base}`;
  L.push(h('header', null, h('h3', { style: `color:${itemColor(it)}` }, it.name), it.name !== it.base || it.q > 2 || it.hol || b.kind === 'keep' ? h('p.base', null, kind) : null));
  const core: Kid[] = [];
  if (it.dmg) core.push(h('li', null, h('b', null, `${Math.round(it.dmg[0])}\u2013${Math.round(it.dmg[1])}`), ' damage'), h('li.dim', null, `${speedWord(b.spd ?? 1)}${b.two ? ', two hands' : ''}`));
  if (it.armor) core.push(h('li', null, h('b', null, num(it.armor)), ' armour'));
  if (it.block) core.push(h('li', null, h('b', null, `${Math.round(it.block)}%`), ' chance to block'));
  if (core.length) L.push(h('ul.core', null, core));
  if (it.relic) {
    const d = RELIC[it.relic.id];
    const gr = it.relic.g;
    const line = (w: string, m: Mod[]) => h('li', null, h('span.dim', null, w + ' '), m.map(q => say(q, ch.cls)).join(', '));
    L.push(h('ul.mods', null, line('In a weapon:', d.weapon(gr)), line('In armour:', d.armor(gr)), line('In a shield or off hand:', d.shield(gr))));
    if (gr < 3) L.push(h('p.dim', null, `Dunstan can melt three alike into one ${GRADES[gr + 1].toLowerCase()}.`));
  }
  if (it.hol) L.push(h('p.dim', null, 'There is nothing inside it. It is stronger than it should be, and no smith will touch it.'));
  if (it.imp.length) L.push(h('ul.imp', null, it.imp.map(m => h('li', null, say(m, ch.cls)))));
  if (it.mods.length) L.push(h('ul.mods', null, it.mods.map(m => h('li', null, say(m, ch.cls)))));
  const pw = it.uniq ? UNIQUE[it.uniq]?.power : it.lit ? LITANY[it.lit]?.power : undefined;
  if (pw) L.push(h('p.power', null, POWERS[pw] + '.'));
  if (it.so) {
    const row: Kid[] = [];
    for (let i = 0; i < it.so; i++) row.push(h('i.socket' + (it.gems[i] ? '.full' : ''), null, it.gems[i] ? itemArt('relic_' + it.gems[i].split(':')[0], 22) : null));
    L.push(h('div.sockets', null, row));
    if (it.gems.length) {
      const lines = it.gems.flatMap(s => {
        const [id, gr] = s.split(':');
        const d = RELIC[id];
        const ms = b.kind === 'weapon' ? d.weapon(+gr) : it.fam === 'shield' || b.kind === 'off' ? d.shield(+gr) : d.armor(+gr);
        return ms.map(m => h('li', null, say(m, ch.cls)));
      });
      L.push(h('ul.gems', null, lines));
    }
    if (it.lit) L.push(h('p.litany', null, `It says ${LITANY[it.lit].name}.`), h('ul.gems', null, (LITANY[it.lit].mods as Mod[]).map(m => h('li', null, say(m, ch.cls)))));
    else if (it.gems.length < it.so) L.push(h('p.dim', null, `${it.so - it.gems.length} empty ${it.so - it.gems.length === 1 ? 'socket' : 'sockets'}`));
  }
  if (it.piece) {
    const s = SET[SET_PIECE[it.piece].set.id];
    const worn = new Set(Object.values(ch.gear).map(q => q?.piece));
    const n = s.pieces.filter(p => worn.has(p.id)).length;
    L.push(
      h('div.set', null, h('p', null, s.name), h('ul', null, s.pieces.map(p => h('li' + (worn.has(p.id) ? '.on' : ''), null, p.name))), h('ul.bonus', null, s.bonus.map(q => h('li' + (n >= q.n ? '.on' : ''), null, `${q.n} worn: ${[...q.mods.map(m => say(m, s.cls)), q.power ? POWERS[q.power] : ''].filter(Boolean).join(', ')}`))))
    );
  }
  const fl = it.uniq ? UNIQUE[it.uniq]?.flavor : it.piece ? SET_PIECE[it.piece].set.flavor : '';
  if (fl) L.push(h('p.flavour', null, fl));
  const foot: Kid[] = [];
  if (!it.relic && it.req > 1) foot.push(h('p' + (it.req > ch.lvl ? '.bad' : '.dim'), null, `Needs level ${it.req}`));
  let lost: string[] = [];
  if (o.compare && BASES[it.fam].kind === 'weapon') {
    lost = ch.binds.filter((b): b is string => !!b && !!SKILLS[b] && !!ch.skills[b] && !suits(SKILLS[b], it.fam));
    if (lost.length) foot.push(h('p.bad', null, `No use for ${lost.map(skillName).join(' or ')}`));
  }
  if (o.compare && !it.relic && b.kind !== 'keep') {
    const c = g.compare(it);
    const s = slotsFor(it);
    const has = s.some(q => ch.gear[q]);
    if (c) {
      const part = (v: number, w: string) => (Math.abs(v) < 0.5 ? null : h('span.' + (v > 0 ? 'good' : 'bad'), null, `${pct(v)} ${w} `));
      const a = lost.length ? null : part(c.dps, 'damage'); // a figure for a weapon that shuts your skills off would only mislead
      const t = part(c.tough, 'toughness');
      foot.push(h('p.compare', null, h('span.dim', null, has ? 'Against what you wear: ' : 'If worn: '), a, t, !a && !t && !lost.length ? h('span.dim', null, 'no real change') : null));
    }
  }
  if (o.worn) foot.push(h('p.dim', null, 'You are wearing this'));
  if (o.price) foot.push(h('p.price' + (o.price[0] === 'Buy' && o.price[1] > ch.gold ? '.bad' : ''), null, `${o.price[0]}: ${num(o.price[1])} gold`));
  else if (!o.worn) foot.push(h('p.dim', null, `Worth ${num(sellPrice(it))} gold`));
  if (o.hints?.length) foot.push(h('p.hint', null, o.hints.join(' \u00b7 ')));
  L.push(h('footer', null, foot));
  return h('article.card.item', { class: 'q' + tint(it) }, L);
}

/** Average hit of a skill at a rank, with everything you wear counted, split by element. */
export function skillDamage(g: Game, s: SkillDef, l: number): { parts: [Elem, number, number][]; weapon: number } {
  const u = g.u;
  const st = u.st;
  const parts = new Map<Elem, [number, number]>();
  const put = (e: Elem, a: number, b: number) => {
    const q = parts.get(e) ?? [0, 0];
    parts.set(e, [q[0] + a, q[1] + b]);
  };
  const sy = synergy(u, s);
  const wm = s.wd ? s.wd(l) * sy : 0;
  if (wm) {
    const e: Elem = s.conv ?? 'phys';
    const k = wm * (1 + (st[ELEM_PCT[e]] + st.allPct) / 100);
    put(e, u.wdmg[0] * k, u.wdmg[1] * k);
    for (const q in ELEM_ADD) {
      const el = q as Elem;
      const a = st[ELEM_ADD[el]!] * wm * (1 + (st[ELEM_PCT[el]] + st.allPct) / 100);
      if (a) put(el, a, a);
    }
  }
  if (s.dmg) {
    const d = s.dmg(l, u);
    for (const q in d) {
      const el = q as Elem;
      const v = (d[el] ?? 0) * sy * (1 + (st[ELEM_PCT[el]] + st.allPct + st.spellPct) / 100);
      put(el, v * 0.85, v * 1.15);
    }
  }
  return { parts: [...parts].map(([e, [a, b]]) => [e, a, b]), weapon: wm };
}
export const ELEM_COL: Record<Elem, string> = { phys: '#d8cbb0', fire: '#f0894a', cold: '#7fbce8', light: '#c0a8ff', pois: '#9cc85a', rad: '#f2d06a' };

function numbers(g: Game, s: SkillDef, l: number): HTMLElement[] {
  const out: HTMLElement[] = [];
  const row = (k: string, ...v: Kid[]) => out.push(h('li', null, h('span', null, k), h('b', null, v)));
  const d = skillDamage(g, s, l);
  if (d.parts.length) {
    row(s.channel ? 'Damage each time' : 'Damage', d.parts.map(([e, a, b], i) => [i ? ' + ' : '', h('span', { style: `color:${ELEM_COL[e]}` }, `${num(a)}\u2013${num(Math.max(b, a + 1))}${e === 'phys' ? '' : ' ' + ELEM_NAME[e]}`)]));
  }
  for (const [k, v] of s.info?.(l, g.u) ?? []) row(k, v);
  if (s.mods) for (const m of s.mods(l, g.u)) if (Math.abs(m[1]) > 0.01) out.push(h('li.wide', null, say(m, g.ch.cls)));
  const cost = s.mana ? s.mana(l) * Math.max(0, 1 + g.u.st.manaCost / 100) : 0;
  if (cost >= 0.5) row(s.channel ? 'Mana each time' : 'Mana', cost < 10 ? cost.toFixed(1) : num(cost));
  const cd = s.cd ? s.cd(l, g.u.st) * Math.max(0.4, 1 - g.u.st.cdr / 100) : 0;
  if (cd) row('Ready again in', `${cd.toFixed(cd < 10 ? 1 : 0)} seconds`);
  return out;
}

export function skillCard(g: Game, id: string, o: { hints?: string[]; brief?: boolean } = {}): HTMLElement {
  const s = SKILLS[id];
  const ch = g.ch;
  const hard = id === 'strike' ? 1 : (ch.skills[id] ?? 0);
  const r = skillRank(ch, g.u.st, id);
  const tree = s.cls ? TREE_NAMES[s.cls][s.tree] : 'Anyone';
  const L: Kid[] = [];
  L.push(h('header', null, glass(s.icon, 44, s.passive ? 'round' : 'arch'), h('div', null, h('h3', null, s.name), h('p.base', null, [tree, s.passive ? 'always at work' : s.aura ? 'a Rite, one at a time' : s.form && s.form !== 'any' && s.form !== 'human' ? s.form + ' skin' : null].filter(Boolean).join(', ')))));
  L.push(h('p.flavour', null, s.desc));
  if (s.weapon) L.push(h('p.dim', null, s.weapon === 'bow' ? 'Needs a bow' : s.weapon === 'melee' ? 'Needs a hand weapon' : 'Needs a shield'));
  if (r > 0) L.push(h('p.rank', null, id === 'strike' ? 'Free' : `Rank ${r}`, r > hard ? h('span.good', null, ` (${hard} learned, +${r - hard} worn)`) : null), h('ul.nums', null, numbers(g, s, r)));
  if (id !== 'strike' && hard < 20 && !o.brief) {
    const lv = TIER_LEVEL[s.tier];
    L.push(h('div.next', null, h('p.rank', null, r > 0 ? 'Next rank' : 'First rank'), h('ul.nums', null, numbers(g, s, r + 1))));
    if (ch.lvl < lv) L.push(h('p.bad', null, `Opens at level ${lv}`));
  }
  if (s.syn?.length && !o.brief) L.push(h('p.dim', null, 'Stronger for each rank of ' + s.syn.map(([q, v]) => `${skillName(q)} (+${v}%)`).join(', ')));
  if (o.hints?.length) L.push(h('footer', null, h('p.hint', null, o.hints.join(' \u00b7 '))));
  return h('article.card.skill', null, L);
}

export function ruleCard(cls: string): HTMLElement {
  const c = CLASSES[cls as keyof typeof CLASSES];
  return h('article.card', null, h('header', null, h('h3', null, c.rule.name)), h('p', null, c.rule.text));
}
export const plainCard = (title: string, ...body: Kid[]) => h('article.card', null, h('header', null, h('h3', null, title)), body);
export { relicName };
