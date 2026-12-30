import type { Game } from '../sim/game';
import type { Item } from '../sim/loot';
import { relicName, sellPrice } from '../sim/loot';
import { BASES, GRADES, KEEP_ROOM, LITANY, loose, QUALITY, RELIC, SET, SET_PIECE, Slot, UNIQUE } from '../data/items';
import { POWERS } from '../data/powers';
import { CLASSES } from '../data/classes';
import { CLASS_SKILLS, SKILLS, TIER_LEVEL, TREE_NAMES } from '../data/skills';
import { comparison } from './compare';
import { say, skillName } from './words';
import { synergy } from '../data/skills/util';
import { ELEM_ADD, ELEM_NAME, ELEM_PCT, Elem, Mod } from '../sim/stats';
import { keepsIn, rankParts, skillRank, sizeOf, suits } from '../sim/character';
import type { SkillDef } from '../sim/types';
import { h, Kid, num } from './dom';
import { glass, iconOf, itemArt } from './art';

export { say, skillName };
const speedWord = (s: number) =>
  s >= 1.15 ? 'Very quick' : s >= 1.03 ? 'Quick' : s >= 0.95 ? 'Steady' : s >= 0.84 ? 'Slow' : 'Very slow';
const slotWord: Record<Slot, string> = {
  weapon: 'Weapon',
  off: 'Off hand',
  head: 'Head',
  chest: 'Body',
  hands: 'Hands',
  belt: 'Belt',
  feet: 'Feet',
  neck: 'Neck',
  ring1: 'Finger',
  ring2: 'Finger',
};
export const SLOT_NAME = slotWord;
/** The colour class of a thing: five is relics, six is Wrought. */
export const tint = (it: Item) => (it.relic ? 5 : it.q === 5 ? 6 : it.q);
export const itemColor = (it: Item) => (it.relic ? '#c99ae0' : QUALITY[it.q].color);
/** What a relic does in this particular thing. */
export const relicGives = (it: Item, id: string, g: number): Mod[] => {
  const d = RELIC[id],
    k = BASES[it.fam].kind;
  return k === 'weapon' ? d.weapon(g) : it.fam === 'shield' || k === 'off' ? d.shield(g) : d.armor(g);
};
/** What a Hollow thing is, for good. Nothing in the game wears out, and this does not either. */
export const hollowSays = (it: Item) =>
  `Hollow. Its ${it.dmg ? 'damage' : 'armour'} is four tenths more than it should be, and that never wears off. No smith can drill it or cast it again${it.gems.length < it.so ? ', though relics still go into the sockets it has' : ''}.`;
/** What the room a keepsake takes in the bag buys, and whether it is buying anything now. */
export function keepSays(g: Game, it: Item): { text: string; bad: boolean } {
  const size = (i: Item) => sizeOf(i)[0] * sizeOf(i)[1],
    n = size(it),
    on = keepsIn(g.ch),
    used = on.reduce((a, k) => a + size(k), 0);
  const takes = `Takes ${n} ${n === 1 ? 'square' : 'squares'} of your bag and works from there.`;
  if (it.req > g.ch.lvl) return { text: `${takes} Not before level ${it.req}.`, bad: true };
  if (on.includes(it))
    return { text: `${takes} Keepsakes fill ${used} of the ${KEEP_ROOM} squares that count.`, bad: false };
  if (g.has(it))
    return {
      text: `${takes} Only ${KEEP_ROOM} squares of keepsakes count, read like a page, and those before it fill them. This one does nothing where it is.`,
      bad: true,
    };
  return used + n <= KEEP_ROOM
    ? { text: `${takes} ${KEEP_ROOM - used} of the ${KEEP_ROOM} squares that count are free.`, bad: false }
    : { text: `${takes} Only ${KEEP_ROOM} squares of keepsakes count, and yours fill ${used}.`, bad: true };
}

export interface CardOpts {
  /** What a click would do, and what it costs. */
  price?: [string, number];
  compare?: boolean;
  /** Keep to this hand or finger. */
  at?: Slot;
  /** Only what matters while standing over it. */
  short?: boolean;
  worn?: boolean;
  hints?: string[];
}

export function itemCard(g: Game, it: Item, o: CardOpts = {}): HTMLElement {
  const ch = g.ch;
  const b = BASES[it.fam];
  const L: Kid[] = [];
  const kind = it.relic
    ? 'Relic'
    : b.kind === 'keep'
      ? `Keepsake${it.q === 3 ? '' : `, ${it.base.toLowerCase()}`}`
      : `${it.hol ? 'Hollow ' : ''}${it.q === 5 ? 'Wrought ' : ''}${it.q === 3 ? 'Hallowed ' : it.q === 4 ? 'Vestment, ' : ''}${it.base}`;
  L.push(
    h(
      'header',
      null,
      h('h3', { style: `color:${itemColor(it)}` }, it.name),
      it.name !== it.base || it.q > 2 || it.hol || b.kind === 'keep' ? h('p.sort', null, kind) : null,
    ),
  );
  const core: Kid[] = [];
  if (it.dmg)
    core.push(
      h('li', null, h('b', null, `${Math.round(it.dmg[0])}\u2013${Math.round(it.dmg[1])}`), ' damage'),
      h('li.dim', null, `${speedWord(b.spd ?? 1)}${b.two ? ', two hands' : ''}`),
    );
  if (it.armor) core.push(h('li', null, h('b', null, num(it.armor)), ' armour'));
  if (it.block) core.push(h('li', null, h('b', null, `${Math.round(it.block)}%`), ' chance to block'));
  if (core.length) L.push(h('ul.core', null, core));
  if (it.relic) {
    const d = RELIC[it.relic.id];
    const gr = it.relic.g;
    const line = (w: string, m: Mod[]) =>
      h('li', null, h('span.dim', null, w + ' '), m.map(q => say(q, ch.cls)).join(', '));
    L.push(
      h(
        'ul.mods',
        null,
        line('In a weapon:', d.weapon(gr)),
        line('In armour:', d.armor(gr)),
        line('In a shield or off hand:', d.shield(gr)),
      ),
    );
    if (gr < 3 && !o.short)
      L.push(h('p.dim', null, `Dunstan can melt three alike into one ${GRADES[gr + 1].toLowerCase()}.`));
  }
  if (it.hol) L.push(h('p.hol', null, hollowSays(it)));
  if (it.imp.length)
    L.push(
      h(
        'ul.imp',
        null,
        it.imp.map(m => h('li', null, say(m, ch.cls))),
      ),
    );
  if (it.mods.length)
    L.push(
      h(
        'ul.mods',
        null,
        it.mods.map(m => h('li', null, say(m, ch.cls))),
      ),
    );
  if (b.kind === 'keep') {
    const k = keepSays(g, it);
    L.push(h('p' + (k.bad ? '.bad' : '.dim'), null, k.text));
  }
  const pw = it.uniq ? UNIQUE[it.uniq]?.power : it.lit ? LITANY[it.lit]?.power : undefined;
  if (pw) L.push(h('p.power', null, POWERS[pw] + '.'));
  if (it.so) {
    const row: Kid[] = [];
    for (let i = 0; i < it.so; i++)
      row.push(
        h(
          'i.socket' + (it.gems[i] ? '.full' : ''),
          null,
          it.gems[i] ? itemArt('relic_' + it.gems[i].split(':')[0], 22) : null,
        ),
      );
    L.push(h('div.sockets', null, row));
    if (it.gems.length) {
      const lines = it.gems.flatMap(s => {
        const [id, gr] = s.split(':');
        return relicGives(it, id, +gr).map(m => h('li', null, say(m, ch.cls)));
      });
      L.push(h('ul.gems', null, lines));
    }
    if (it.lit)
      L.push(
        h('p.litany', null, `It says ${LITANY[it.lit].name}.`),
        h(
          'ul.gems',
          null,
          (LITANY[it.lit].mods as Mod[]).map(m => h('li', null, say(m, ch.cls))),
        ),
      );
    else if (it.gems.length < it.so)
      L.push(
        h('p.dim', null, `${it.so - it.gems.length} empty ${it.so - it.gems.length === 1 ? 'socket' : 'sockets'}`),
      );
  }
  if (it.piece && o.short) L.push(h('p.dim', null, `Part of ${SET[SET_PIECE[it.piece].set.id].name}`));
  else if (it.piece) {
    const s = SET[SET_PIECE[it.piece].set.id];
    const worn = new Set(Object.values(ch.gear).map(q => q?.piece));
    const n = s.pieces.filter(p => worn.has(p.id)).length;
    L.push(
      h(
        'div.set',
        null,
        h('p', null, s.name),
        h(
          'ul',
          null,
          s.pieces.map(p => h('li' + (worn.has(p.id) ? '.on' : ''), null, p.name)),
        ),
        h(
          'ul.bonus',
          null,
          s.bonus.map(q =>
            h(
              'li' + (n >= q.n ? '.on' : ''),
              null,
              `${q.n} worn: ${[...q.mods.map(m => say(m, s.cls)), q.power ? POWERS[q.power] : ''].filter(Boolean).join(', ')}`,
            ),
          ),
        ),
      ),
    );
  }
  const fl = it.uniq ? UNIQUE[it.uniq]?.flavor : it.piece ? SET_PIECE[it.piece].set.flavor : '';
  if (fl && !o.short) L.push(h('p.flavour', null, fl));
  const foot: Kid[] = [];
  const c = o.compare && !loose(it.fam) ? comparison(g, it, o.at) : null;
  if (c) foot.push(c.short);
  else if (!it.relic && it.req > 1 && b.kind !== 'keep' && !(o.worn && it.req <= ch.lvl))
    foot.push(h('p' + (it.req > ch.lvl ? '.no' : '.dim'), null, `Needs level ${it.req}`));
  if (o.worn) foot.push(h('p.dim', null, 'You are wearing this'));
  if (o.price)
    foot.push(
      h(
        'p.price' + (o.price[0] === 'Buy' && o.price[1] > ch.gold ? '.bad' : ''),
        null,
        `${o.price[0]}: ${num(o.price[1])} gold`,
      ),
    );
  else if (!o.worn && !o.short) foot.push(h('p.dim', null, `Worth ${num(sellPrice(it))} gold`));
  if (o.hints?.length) foot.push(h('p.hint', null, o.hints.join(' \u00b7 ')));
  if (foot.length) L.push(h('footer', null, foot));
  return h('article.card.item', { class: 'q' + tint(it) }, L);
}

/** The long comparison, as a card of its own beside the thing. */
export function deepCard(g: Game, it: Item, at?: Slot, named = false): HTMLElement | null {
  const c = comparison(g, it, at);
  return (
    c &&
    h(
      'article.card.what',
      null,
      h(
        'header',
        null,
        named ? h('h3', { style: `color:${itemColor(it)}` }, it.name) : null,
        named ? h('p.sort', null, 'What would change') : h('h3', null, 'What would change'),
      ),
      c.long,
    )
  );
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
export const ELEM_COL: Record<Elem, string> = {
  phys: '#d8cbb0',
  fire: '#f0894a',
  cold: '#7fbce8',
  light: '#c0a8ff',
  pois: '#9cc85a',
  rad: '#f2d06a',
};

function numbers(g: Game, s: SkillDef, l: number): HTMLElement[] {
  const out: HTMLElement[] = [];
  const row = (k: string, ...v: Kid[]) => out.push(h('li', null, h('span', null, k), h('b', null, v)));
  const d = skillDamage(g, s, l);
  if (d.parts.length) {
    row(
      s.channel ? 'Damage each time' : 'Damage',
      d.parts.map(([e, a, b], i) => [
        i ? ' + ' : '',
        h(
          'span',
          { style: `color:${ELEM_COL[e]}` },
          `${num(a)}\u2013${num(Math.max(b, a + 1))}${e === 'phys' ? '' : ' ' + ELEM_NAME[e]}`,
        ),
      ]),
    );
  }
  for (const [k, v] of s.info?.(l, g.u) ?? []) row(k, v);
  if (s.mods) for (const m of s.mods(l, g.u)) if (Math.abs(m[1]) > 0.01) out.push(h('li.wide', null, say(m, g.ch.cls)));
  const cost = s.mana ? s.mana(l) * Math.max(0, 1 + g.u.st.manaCost / 100) : 0;
  if (cost >= 0.5)
    row(
      s.channel ? 'Mana each time' : 'Mana',
      h(
        'span' + (cost > g.u.maxMp ? '.bad' : ''),
        null,
        cost < 10 ? cost.toFixed(1) : num(cost),
        h('small', null, ` of your ${num(g.u.maxMp)}`),
      ),
    );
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
  L.push(
    h(
      'header',
      null,
      glass(iconOf(s, g.u.weaponKind), 44, s.passive ? 'round' : 'arch'),
      h(
        'div',
        null,
        h('h3', null, s.name),
        h(
          'p.sort',
          null,
          [
            tree,
            s.passive
              ? 'always at work'
              : s.aura
                ? 'a Rite, one at a time'
                : s.form && s.form !== 'any' && s.form !== 'human'
                  ? s.form + ' skin'
                  : null,
          ]
            .filter(Boolean)
            .join(', '),
        ),
      ),
    ),
  );
  L.push(h('p.flavour', null, s.desc));
  if (s.weapon) {
    const fit = suits(s, g.u.weaponKind) && !(s.weapon === 'shield' && !g.u.data.hasShield),
      what = s.weapon === 'bow' ? 'a bow' : s.weapon === 'melee' ? 'a hand weapon' : 'a shield';
    L.push(h('p' + (fit ? '.dim' : '.bad'), null, `Needs ${what}${fit ? '' : ', and you are not holding one'}`));
  }
  const { base, gear } = rankParts(ch, g.u.st, id),
    lent = gear ? `${gear > 0 ? '+' : ''}${gear}` : '';
  if (r > 0)
    L.push(
      h(
        'p.rank',
        null,
        id === 'strike' ? 'Free' : `Rank ${r}`,
        lent
          ? h('small', null, ` ${base} learned, `, h('span' + (gear > 0 ? '.good' : '.bad'), null, `${lent} worn`))
          : null,
      ),
      h('ul.nums', null, numbers(g, s, r)),
    );
  if (id !== 'strike' && hard < 20 && !o.brief) {
    // what is worn counts for the next rank as it does for this one, and for a skill nobody has learned it waits
    const lv = TIER_LEVEL[s.tier],
      next = rankParts({ ...ch, skills: { ...ch.skills, [id]: hard + 1 } }, g.u.st, id),
      to = next.base + next.gear;
    L.push(
      h(
        'div.next',
        null,
        h(
          'p.rank',
          null,
          r > 0 ? 'Next rank' : 'First rank',
          !r && next.gear ? h('small', null, ' 1 learned, ', h('span.good', null, `+${next.gear} worn`)) : null,
        ),
        h('ul.nums', null, numbers(g, s, Math.max(1, to))),
      ),
    );
    if (ch.lvl < lv) L.push(h('p.bad', null, `Opens at level ${lv}. No other skill has to come first.`));
  } else if (hard >= 20 && !o.brief) L.push(h('p.dim', null, 'Twenty ranks is all of it.'));
  if (s.syn?.length && !o.brief)
    L.push(
      h(
        'div.syn',
        null,
        h('p', null, 'Stronger for every rank you have learned of'),
        h(
          'ul.nums',
          null,
          s.syn.map(([q, v]) =>
            h(
              'li' + (ch.skills[q] ? '' : '.dim'),
              null,
              h('span', null, `${skillName(q)}, +${v}% each`),
              h('b', null, ch.skills[q] ? `+${v * ch.skills[q]}% now` : 'none yet'),
            ),
          ),
        ),
      ),
    );
  const helps = o.brief ? [] : CLASS_SKILLS[ch.cls].filter(q => q.syn?.some(([i]) => i === id));
  if (helps.length) L.push(h('p.dim', null, `Learning this also strengthens ${helps.map(q => q.name).join(' and ')}.`));
  if (o.hints?.length) L.push(h('footer', null, h('p.hint', null, o.hints.join(' \u00b7 '))));
  return h('article.card.skill', null, L);
}

export function ruleCard(cls: string): HTMLElement {
  const c = CLASSES[cls as keyof typeof CLASSES];
  return h('article.card', null, h('header', null, h('h3', null, c.rule.name)), h('p', null, c.rule.text));
}
export const plainCard = (title: string, ...body: Kid[]) =>
  h('article.card', null, h('header', null, h('h3', null, title)), body);
export { relicName };
