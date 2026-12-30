import { clamp } from '../core/math';
import { CLASSES } from '../data/classes';
import { LITANIES, RELIC, UNIQUES } from '../data/items';
import { TOMES } from '../data/lore';
import { MONSTERS } from '../data/monsters';
import { NPCS, NpcId, QUESTS } from '../data/quests';
import { CLUES, heard } from '../data/story';
import { CLASS_SKILLS, SKILLS, TIER_LEVEL, TREE_NAMES } from '../data/skills';
import { NIGHTS, WAYPOINTS, ZONES } from '../data/zones';
import { canLearn, MAX_LEVEL, rankParts, sheet, xpNext } from '../sim/character';
import { haste } from './sheet';
import { MEND, mending, pace } from '../sim/stats';
import { DEFAULTS, durable, Saves, Settings } from '../save';
import { face, glass, iconOf, itemArt } from './art';
import { plainCard, say, skillCard } from './cards';
import { clock, h, Kid, num } from './dom';
import type { CreditsPage } from './credits';
import { Page } from './page';
import { KeyList } from './keylist';
import { mouse } from './hud';
import { keyName, printKeys, slotKey, slotKeys } from './keys';
import type { Ui } from './ui';
import './journal.css';

const ATTR: ['str' | 'dex' | 'vit' | 'spi', string, string][] = [
  ['str', 'Strength', 'Weight behind the blow. Swords, axes, maces, mauls and spears hit harder.'],
  [
    'dex',
    'Dexterity',
    'A steady hand. Bows and knives hit harder, everything finds the gap more often, and a little less lands on you.',
  ],
  ['vit', 'Vitality', 'One and a half Life for every point.'],
  ['spi', 'Spirit', 'Mana, the strength of spells, and how well your servants serve.'],
];

const steps = (time: number, v: number, what: string) => {
  const p = pace(time, v);
  return `A plain ${what} takes ${p.now} frames, 25 to the second. ${p.more ? `Another ${p.more}% makes it ${p.now - 1} or fewer; anything less changes nothing.` : 'It will not get any faster.'}`;
};
export class CharPage extends Page {
  constructor(ui: Ui) {
    super(ui, 'char', 'left', 'Character');
  }
  build(): Kid {
    const g = this.g;
    const ch = g.ch;
    const u = g.u;
    const st = u.st;
    const c = CLASSES[ch.cls];
    const row = (k: string, v: Kid, tip?: string) => {
      const e = h('li', null, h('span', null, k), h('b', null, v));
      if (tip) this.ui.tips.on(e, () => plainCard(k, h('p', null, tip)));
      return e;
    };
    const arm = u.armorBase * (1 + st.armorPct / 100) + st.armor;
    const mit = clamp(arm / (arm + 60 + 22 * ch.lvl), 0, 0.78);
    const sh = sheet(ch, u);
    const cap = 75 + st.maxRes;
    const res = (n: string, v: number, col: string) => {
      const r = Math.min(cap, v + st.resAll);
      const e = h(
        'li.res',
        null,
        h('span', null, n),
        h('div', null, h('i', { style: `width:${clamp(r, 0, 100)}%;background:${col}` })),
        h('b' + (r < 0 ? '.bad' : ''), null, Math.round(r) + '%'),
      );
      this.ui.tips.on(e, () =>
        plainCard(
          `${n} resistance`,
          h('p', null, `${Math.round(r)}% less ${n.toLowerCase()} damage. It stops at ${cap}%.`),
        ),
      );
      return e;
    };
    const heal = (quiet: number) => mending(st, u.maxHp, quiet).toFixed(1);
    const worn = (k: 'str' | 'dex' | 'vit' | 'spi') => Math.round(u.data.attr[k] - c[k] - ch.attr[k]);
    const buy = (k: 'str' | 'dex' | 'vit' | 'spi', n: number) => {
      g.addAttr(k, n);
      g.save();
      this.ui.app.audio.ui('learn');
      this.ui.dirty = true;
    };
    return [
      h(
        'div.who',
        null,
        face('hero_' + ch.cls, 132),
        h(
          'div',
          null,
          h('h3', null, ch.name),
          h('p', null, `${c.name} ${c.title}`),
          h('p.dim', null, `Level ${ch.lvl}${ch.mortal ? ', mortal' : ''}`),
          h(
            'div.xpline',
            null,
            h('i', { style: `width:${ch.lvl >= MAX_LEVEL ? 100 : (ch.xp / xpNext(ch.lvl)) * 100}%` }),
          ),
          h(
            'p.dim',
            null,
            ch.lvl >= MAX_LEVEL ? 'As far as it goes' : `${num(xpNext(ch.lvl) - ch.xp)} to the next level`,
          ),
        ),
      ),
      h('p.rule', null, h('b', null, c.rule.name + '. '), c.rule.text),
      ch.ap ? h('p.points', null, `${ch.ap} ${ch.ap === 1 ? 'point' : 'points'} to spend`) : null,
      h(
        'ul.attrs',
        null,
        ATTR.map(([k, n, d]) => {
          const e = h(
            'li',
            null,
            h('span', null, n),
            h(
              'b',
              null,
              num(u.data.attr[k]),
              worn(k) ? h('small', null, ` ${c[k] + ch.attr[k]}`, h('i.lent', null, ` +${worn(k)}`)) : null,
            ),
            ch.ap
              ? h(
                  'button.plus',
                  { onclick: (ev: MouseEvent) => buy(k, ev.shiftKey ? 5 : 1), 'aria-label': `Raise ${n}` },
                  '+',
                )
              : null,
          );
          this.ui.tips.on(e, () =>
            plainCard(
              n,
              h('p', null, d),
              h('p.dim', null, `${c[k]} born with, ${ch.attr[k]} learned, ${worn(k)} worn`),
              ch.ap && !this.ui.app.input.pad && !this.ui.app.input.touch
                ? h('p.hint', null, 'Shift spends five')
                : null,
            ),
          );
          return e;
        }),
      ),
      h(
        'div.cols',
        null,
        h(
          'ul.stats',
          null,
          row(
            'Damage',
            num(sh.dps),
            'What your best skill does each second to something of your own level that is not wearing much.',
          ),
          row('Toughness', num(sh.tough), 'Your Life, counted with everything that softens a blow.'),
          row('In hand', `${num(u.wdmg[0])}\u2013${num(u.wdmg[1])}`, 'One plain swing or shot.'),
          row('Critical', `${Math.round(st.crit)}%`, `Critical blows do ${Math.round(150 + st.critDmg)}% damage.`),
          row('Attack speed', `${Math.round(haste(st.ias) * 100)}%`, steps(0.8, st.ias, 'attack')),
          row('Cast speed', `${Math.round(haste(st.fcr) * 100)}%`, steps(0.8, st.fcr, 'cast')),
          st.crush || st.deadly || st.wound
            ? row(
                'Special blows',
                [
                  st.crush ? `${Math.round(st.crush)}% crushing` : '',
                  st.deadly ? `${Math.round(st.deadly)}% deadly` : '',
                  st.wound ? `${Math.round(st.wound)}% wounding` : '',
                ]
                  .filter(Boolean)
                  .join(', '),
                'A Crushing Blow takes a share of the Life that is left. A Deadly Strike doubles the plain part of a blow. A Wound bleeds for six seconds.',
              )
            : null,
          row('Walking pace', `${Math.round(100 + st.ms)}%`),
        ),
        h(
          'ul.stats',
          null,
          row('Life', `${num(u.hp)} / ${num(u.maxHp)}`),
          row(
            'Mending',
            `${heal(MEND.after)} a second`,
            `Life that comes back without a phial. While there is fighting it is ${heal(0)}, until nobody has struck for ${MEND.after} seconds.`,
          ),
          row('Mana', `${num(u.mp)} / ${num(u.maxMp)}`),
          row('Armour', num(arm), `Against things of your level it takes ${Math.round(mit * 100)}% off a plain blow.`),
          row('Block', `${Math.round(st.block)}%`),
          row('Evade', `${Math.round(st.evade)}%`),
          row(
            'Light',
            u.light && typeof u.light === 'number' ? u.light.toFixed(1) : '6.5',
            'How far your lantern reaches. Rites reach exactly as far.',
          ),
          row('Ember', `+${Math.round(st.ember)}%`, 'How much faster the Ember fills.'),
        ),
      ),
      h(
        'ul.resist',
        null,
        res('Fire', st.resF, '#c9542a'),
        res('Cold', st.resC, '#4f8fc4'),
        res('Lightning', st.resL, '#8a6fd0'),
        res('Poison', st.resP, '#7a9a3a'),
      ),
    ];
  }
}

export class SkillPage extends Page {
  constructor(ui: Ui) {
    super(ui, 'skill', 'right', 'Skills');
  }
  private learn(id: string) {
    const g = this.g;
    if (!g.learn(id)) return;
    this.ui.app.audio.ui('learn');
    this.render();
    const b = this.body.querySelector<HTMLElement>(`[data-skill="${id}"]`);
    b?.classList.add('struck');
    b?.focus({ preventScroll: true });
    this.ui.tips.hide();
  }
  private fresh = false;
  opened() {
    this.fresh = true;
  }
  /** Where all five tiers do not fit, it opens on the ones that can be learned now. */
  render() {
    super.render();
    const b = this.body,
      t = b.querySelector<HTMLElement>('.sk:not(.shut)');
    if (this.fresh && t && b.scrollHeight > b.clientHeight + 30)
      b.scrollTop = t.getBoundingClientRect().top - b.getBoundingClientRect().top - 30;
    this.fresh = false;
  }
  /** What to press for each of the six, on whatever is in the player's hands. */
  private key(i: number): string {
    const I = this.ui.app.input;
    return I.pad
      ? ['A', 'X', 'Y', 'RB', 'RT', 'LT'][i]
      : I.touch
        ? String(i + 1)
        : i
          ? i > 1
            ? keyName(this.ui.app.set, 'skill' + i)
            : 'R'
          : 'L';
  }
  /** And in words. */
  private place(i: number): string {
    const I = this.ui.app.input;
    return I.pad
      ? this.key(i)
      : I.touch
        ? i
          ? `button ${i + 1}`
          : 'the big button'
        : (['the left button', 'the right button'][i] ?? `key ${this.key(i)}`);
  }
  /** The same on a tag. The two buttons of a mouse are drawn, because R is a key as well. */
  private mark(i: number): HTMLElement {
    const I = this.ui.app.input;
    return i < 2 && !I.pad && !I.touch ? h('span.tag', null, mouse(i as 0 | 1)) : h('kbd', null, this.key(i));
  }
  private sheet(id: string) {
    const g = this.g,
      ch = g.ch,
      s = SKILLS[id],
      I = this.ui.app.input;
    const A: [string, () => void, string?][] = [];
    if (canLearn(ch, id)) A.push(['Learn it, for 1 point', () => this.learn(id), 'gold']);
    const long = (i: number) => this.place(i);
    const at = ch.binds.indexOf(id),
      put = (i: number) => {
        this.ui.closeSheet();
        g.bind(i, id);
        this.ui.app.audio.ui('click');
        this.ui.dirty = true;
      };
    // two skills never share a button: what was there goes where this one came from, or off the bar
    const row =
      ch.skills[id] && !s.passive
        ? h(
            'div.putrow',
            null,
            h(
              'p',
              null,
              at < 0
                ? 'It is on no button yet. What is on the one you pick comes off, and can be put back.'
                : `It is on ${long(at)}. Pick another, and whatever is there comes here.`,
            ),
            h(
              'div',
              { role: 'group', 'aria-label': 'Put it on a button' },
              [0, 1, 2, 3, 4, 5].map(i => {
                const o = ch.binds[i];
                return h(
                  'button' + (o === id ? '.on' : ''),
                  {
                    disabled: o === id,
                    onclick: () => put(i),
                    'aria-label': `Put it on ${long(i)}${o && o !== id ? (at >= 0 ? `, and ${SKILLS[o].name} on ${long(at)}` : `, instead of ${SKILLS[o].name}`) : ''}`,
                  },
                  o ? glass(iconOf(SKILLS[o], g.u.weaponKind), 34) : h('i.none'),
                  this.mark(i),
                );
              }),
            ),
          )
        : null;
    this.ui.sheet(row ? h('div.withrow', null, skillCard(g, id), row) : skillCard(g, id), A);
  }
  build(): Kid {
    const g = this.g;
    const ch = g.ch;
    const all = CLASS_SKILLS[ch.cls];
    // five tiers have to fit between the sill and the top of the screen
    const pk = Math.max(1, Math.min(1.22, this.ui.hud.k));
    const w = Math.floor(
      Math.max(
        this.ui.app.compact ? 44 : 38,
        Math.min(
          64 * pk,
          (Math.min(innerWidth, 510 * pk) - 100) / 4.6,
          ((this.ui.room(true) - (this.ui.app.compact ? 225 : 243 * pk)) / 5 - 32 * pk) / 1.2667,
        ),
      ),
    );
    let lent = false;
    const light = (tree: 0 | 1 | 2) => {
      const lit = all.filter(s => s.tree === tree && ch.skills[s.id]).length;
      return h(
        'div.light',
        { style: `--lit:${lit / 5}` },
        h('h3', null, TREE_NAMES[ch.cls][tree]),
        [4, 3, 2, 1, 0].map(tier => {
          const s = all.find(q => q.tree === tree && q.tier === tier)!;
          const hard = ch.skills[s.id] ?? 0;
          const { gear } = rankParts(ch, g.u.st, s.id);
          if (hard && gear) lent = true;
          const can = canLearn(ch, s.id);
          const slot = ch.binds.indexOf(s.id);
          const b = h<HTMLButtonElement>(
            'button.sk' +
              (s.passive ? '.round' : '.arch') +
              (hard ? '.lit' : '') +
              (can ? '.can' : '') +
              (ch.lvl < TIER_LEVEL[tier] ? '.shut' : ''),
            {
              'data-skill': s.id,
              'aria-label': `${s.name}, rank ${hard}${slot < 0 ? '' : ', on ' + this.place(slot)}`,
              onclick: (e: MouseEvent) =>
                can && !this.ui.app.input.touch && !this.ui.app.input.pad && e.detail > 0
                  ? this.learn(s.id)
                  : this.sheet(s.id),
              oncontextmenu: (e: Event) => {
                e.preventDefault();
                if (!hard || s.passive) return;
                g.bind(1, s.id);
                this.ui.app.audio.ui('click');
                this.ui.dirty = true;
              },
            },
            glass(s.icon, w, s.passive ? 'round' : 'arch'),
            h('i.lead'),
            hard
              ? h(
                  'b.count',
                  null,
                  hard,
                  gear ? h('i.lent' + (gear < 0 ? '.bad' : ''), null, (gear > 0 ? '+' : '') + gear) : null,
                )
              : null,
            slot >= 0 ? this.mark(slot) : null,
          );
          this.ui.skillTip(
            b,
            s.id,
            this.ui.app.input.pad
              ? ['A for what to do with it']
              : [
                  can ? 'Click to learn' : '',
                  hard && !s.passive
                    ? `Right-click for the right button, or press ${[2, 3, 4, 5].map(i => this.key(i)).join(', ')}`
                    : '',
                ].filter(Boolean),
          );
          return h('div.cell', { style: `--w:${w}px` }, b, h('span', null, s.name));
        }),
      );
    };
    const window = h(
      'div.window',
      null,
      h(
        'div.tiers',
        { 'aria-hidden': 'true' },
        [4, 3, 2, 1, 0].map(t => h('span' + (ch.lvl >= TIER_LEVEL[t] ? '.on' : ''), null, TIER_LEVEL[t])),
      ),
      light(0),
      light(1),
      light(2),
    );
    return [
      h(
        'p.points' + (ch.sp ? '' : '.none'),
        null,
        ch.sp ? `${ch.sp} skill ${ch.sp === 1 ? 'point' : 'points'} to spend` : 'Each level teaches another',
      ),
      window,
      h(
        'p.dim.foot',
        null,
        lent
          ? ['Ranks in ', h('span.lent', null, 'green'), ' are lent by what you wear.']
          : 'Learn what your level has opened, in any order.',
      ),
    ];
  }
}

type Leaf = 'errands' | 'clues' | 'talk' | 'litanies' | 'notices' | 'tally';
export class JournalPage extends Page {
  tab: Leaf = 'errands';
  private open_ = -1;
  constructor(ui: Ui) {
    super(ui, 'journal', 'left', 'Journal');
  }
  /** Written afresh whenever something changes; whoever is on a button stays on it. */
  render() {
    const l = () => [...this.body.querySelectorAll<HTMLElement>('button')],
      i = l().indexOf(document.activeElement as HTMLElement);
    super.render();
    if (i >= 0) l()[i]?.focus({ preventScroll: true });
  }
  build(): Kid {
    const T: [Leaf, string][] = [
      ['errands', 'Errands'],
      ['clues', 'Clues'],
      ['talk', 'Heard'],
      ['litanies', 'Litanies'],
      ['notices', 'Notices'],
      ['tally', 'Tally'],
    ];
    const go = (id: Leaf) => {
      this.tab = id;
      this.ui.app.audio.ui('click');
      this.body.scrollTop = 0;
      this.render();
      this.body.querySelector<HTMLElement>('.tabs .on')?.focus({ preventScroll: true });
    };
    return [
      h(
        'div.tabs.six',
        { role: 'tablist' },
        T.map(([id, n]) =>
          h(
            'button' + (id === this.tab ? '.on' : ''),
            { role: 'tab', 'aria-selected': id === this.tab ? 'true' : 'false', onclick: () => go(id) },
            n,
          ),
        ),
      ),
      ...([] as Kid[]).concat(this[this.tab]()),
    ];
  }
  /** What is asked of you, and what is done with in as few words as will do. */
  protected errands(): Kid {
    const g = this.g,
      open = g.tracked(),
      pin = open.find(q => q.id === g.ch.pin) ?? open[0];
    const done = QUESTS.filter(q => g.q(q.id).s === 3);
    if (!open.length && !done.length)
      return h('p', null, 'Nobody has asked you for anything yet. The lamplighter stands by the lamp.');
    const row = (k: string, v: Kid) => h('div', null, h('dt', null, k), h('dd', null, v));
    return [
      open.length ? null : h('p', null, 'Nothing is asked of you at the moment.'),
      h(
        'div.entries',
        null,
        open.map(q => {
          const s = g.q(q.id),
            ready = s.s === 2,
            who = NPCS[q.giver],
            on = q === pin;
          return h(
            'article' + (ready ? '.done' : '') + (on ? '.pinned' : ''),
            null,
            h('h3', null, q.name),
            h(
              'p' + (ready ? '.good' : ''),
              null,
              ready
                ? `Done. ${who.name} has your reward.`
                : q.goal + (q.count > 1 ? ` (${Math.max(0, s.n)}\u00a0of\u00a0${q.count})` : ''),
            ),
            h(
              'dl.errand',
              null,
              row('Where', ready ? ZONES.lanthorn.name : (ZONES[q.zone]?.name ?? '')),
              row('For', `${who.name}, ${who.role.toLowerCase()}`),
              row(ready ? 'Waiting' : 'Reward', q.reward),
            ),
            // with only one there is nothing to choose
            open.length > 1
              ? h(
                  'button.btn.small' + (on ? '.quiet' : ''),
                  {
                    'aria-pressed': on ? 'true' : 'false',
                    'data-pin': q.id,
                    onclick: () => (this.ui.pin(q.id), this.render()),
                  },
                  on ? 'Kept in sight' : 'Keep this in sight',
                )
              : null,
          );
        }),
      ),
      done.length
        ? [
            h('h3.over', null, 'Done, and thanked for'),
            h(
              'ul.dones',
              null,
              done.map(q => h('li', null, h('b', null, q.name), ` for ${NPCS[q.giver].name}`)),
            ),
          ]
        : null,
    ];
  }
  /** What was found out, the newest first, and under it whatever was still legible out there. */
  protected clues(): Kid {
    const l = [...(this.g.ch.clues ?? [])]
      .reverse()
      .map(id => CLUES[id])
      .filter(Boolean);
    return [
      l.length
        ? h(
            'div.entries',
            null,
            l.map(c =>
              h(
                'article',
                null,
                h('h3', null, c.title),
                h('p.book', null, c.text),
                h(
                  'p.dim',
                  null,
                  [c.who ? NPCS[c.who].name : '', c.zone ? (ZONES[c.zone]?.name ?? '') : ''].filter(Boolean).join(', '),
                ),
              ),
            ),
          )
        : h('p', null, 'You have found nothing out yet. Look at what does not belong, and ask about it.'),
      h('h3.over', null, 'Pages you have read'),
      this.readings(),
    ];
  }
  protected talk(): Kid {
    const l = heard(this.g.ch),
      by: { who: string; text: string[] }[] = [];
    if (!l.length) return h('p', null, 'Nobody has told you anything yet. What they say will be written down here.');
    // one after another from the same mouth is one speech
    for (const e of l) {
      const p = by[by.length - 1];
      if (p?.who === e.who) p.text.push(e.text);
      else by.push({ who: e.who, text: [e.text] });
    }
    return [
      h('p.dim', null, 'What was said to you, the latest first.'),
      h(
        'div.entries',
        null,
        by.reverse().map(e =>
          h(
            'article',
            null,
            h('h3', null, NPCS[e.who as NpcId]?.name ?? e.who),
            e.text.map(t => h('p.book', null, t)),
          ),
        ),
      ),
    ];
  }
  /** What went past on the screen. It is not kept once you put the lantern down. */
  protected notices(): Kid {
    const l = this.ui.hud.notes.log;
    if (!l.length) return h('p', null, 'Nothing has happened since you picked up the lantern.');
    return [
      h('p.dim', null, 'Since you picked up the lantern, the latest first.'),
      h(
        'ul.notes',
        null,
        l.map(n =>
          h(
            'li' + (n.k ? '.' + n.k : ''),
            null,
            h('span', null, n.s + (n.n > 1 ? ` (${n.n} times)` : '')),
            h('small', null, n.where),
          ),
        ),
      ),
    ];
  }
  protected litanies(): Kid {
    const g = this.g;
    return [
      h(
        'p',
        null,
        'A plain thing with sockets says a litany once the right relics are set in them, in the right order, and is worth more for it. What you have worked out is written here in full. For the rest there is only a line to go by.',
      ),
      h(
        'div.entries',
        null,
        LITANIES.map(l => {
          const k = g.ch.litanies.includes(l.id);
          return h(
            'article' + (k ? '' : '.past'),
            null,
            k ? h('h3', null, l.name) : h('p', null, l.hint),
            k
              ? h(
                  'div.seq',
                  null,
                  l.seq.map(r => h('span', null, itemArt('relic_' + r, 30), RELIC[r].name)),
                )
              : h('p.dim', null, `Not yet heard. It wants ${l.seq.length} sockets.`),
            k
              ? h(
                  'p.dim',
                  null,
                  'In: ' +
                    l.on
                      .map(
                        f =>
                          ({
                            head: 'helms',
                            robe: 'robes',
                            mail: 'mail',
                            plate: 'plate',
                            shield: 'shields',
                            wand: 'wands',
                            staff: 'staves',
                          })[f as string] ?? f + 's',
                      )
                      .join(', '),
                )
              : null,
            k ? h('p', null, (l.mods as [never, number][]).map(m => say(m, g.ch.cls)).join(', ')) : null,
          );
        }),
      ),
    ];
  }
  protected readings(): Kid {
    const g = this.g;
    if (!g.ch.tomes.length)
      return h('p', null, 'You have not read anything out there yet. Some of it is still legible.');
    return h(
      'div.entries',
      null,
      [...g.ch.tomes]
        .sort((a, b) => a - b)
        .map(i =>
          h(
            'article',
            null,
            h(
              'button.reading',
              {
                'aria-expanded': this.open_ === i ? 'true' : 'false',
                onclick: () => ((this.open_ = this.open_ === i ? -1 : i), this.render()),
              },
              TOMES[i][0],
            ),
            this.open_ === i ? h('p.book', null, TOMES[i][1]) : null,
          ),
        ),
      h('p.dim', null, `${g.ch.tomes.length} of ${TOMES.length}`),
    );
  }
  protected tally(): Kid {
    const ch = this.g.ch;
    const foes = Object.entries(ch.foes).sort((a, b) => b[1] - a[1]);
    const row = (k: string, v: Kid) => h('li', null, h('span', null, k), h('b', null, v));
    return [
      h(
        'ul.stats',
        null,
        row('Put back in the ground', num(ch.kills)),
        row('Times you went in yourself', num(ch.deaths)),
        row('Hours of dark', clock(ch.time)),
        row('Hallowed things found', `${ch.found.length} of ${UNIQUES.length}`),
        ch.deepest ? row('How far down', `Floor ${ch.deepest}`) : null,
      ),
      foes.length
        ? h(
            'ul.stats.foes',
            null,
            foes.map(([id, n]) => row(MONSTERS[id]?.name ?? id, num(n))),
          )
        : null,
    ];
  }
}

export class BellPage extends Page {
  constructor(ui: Ui) {
    super(ui, 'bells', 'left', 'The bells');
  }
  build(): Kid {
    const g = this.g;
    const ch = g.ch;
    const go = (id: string) => {
      this.ui.closeAll();
      this.ui.app.travel(() => g.travelWaypoint(id));
    };
    const acts = ['Home', 'The Moor', 'The Weald and the Fen', 'The Spoil and the Shaft'];
    const out: Kid[] = [h('p.flavour', null, 'Ring one and the others answer.')];
    for (let a = 0; a <= 3; a++) {
      const l = WAYPOINTS.filter(id => ZONES[id].act === a);
      out.push(
        h('h3', null, acts[a]),
        h(
          'div.rows',
          null,
          l.map(id => {
            const z = ZONES[id];
            const k = ch.wps.includes(id);
            const here = g.zone.id === id;
            return h(
              'button.row' + (here ? '.on' : ''),
              { disabled: !k || here, onclick: () => go(id) },
              h('span', null, k ? z.name : 'A bell you have not found', here ? h('small', null, 'You are here') : null),
              k && z.kind !== 'town'
                ? h('b' + (id === g.restless() ? '.bad' : ''), null, `Level ${g.areaLevel(z)}`)
                : null,
            );
          }),
        ),
      );
    }
    const rs = g.restless();
    if (rs)
      out.splice(
        1,
        0,
        h(
          'p.points',
          null,
          `Restless this hour: ${ZONES[rs].name}. What lives there has risen to level ${g.areaLevel(ZONES[rs])}, knows more, and carries better.`,
        ),
      );
    if (ch.deepest > 0) {
      const f = [
        ...new Set([1, ...Array.from({ length: Math.floor(ch.deepest / 5) }, (_, i) => (i + 1) * 5), ch.deepest]),
      ]
        .sort((a, b) => b - a)
        .slice(0, 8);
      out.push(
        h('h3', null, 'Under the Barrow'),
        h(
          'div.rows',
          null,
          f.map(n =>
            h(
              'button.row',
              { onclick: () => go('deep:' + n) },
              h(
                'span',
                null,
                `The Deepening, floor ${n}`,
                n === ch.deepest ? h('small', null, 'As far as you have been') : null,
              ),
              h('b', null, `Level ${g.areaLevel(g.zoneDef('deep:' + n))}`),
            ),
          ),
        ),
      );
    }
    if (ch.nights > 0 && g.inTown) {
      out.push(
        h('h3', null, 'Which night is it?'),
        h(
          'div.rows',
          null,
          NIGHTS.map((n, i) =>
            h(
              'button.row' + (i === ch.night ? '.on' : ''),
              { disabled: i > ch.nights || i === ch.night, onclick: () => this.night(i) },
              h(
                'span',
                null,
                i <= ch.nights ? n.name : 'A longer night',
                h(
                  'small',
                  null,
                  i === ch.night
                    ? 'This one'
                    : i > ch.nights
                      ? 'Finish the one before'
                      : n.add
                        ? `Everything is ${n.add} levels worse, and carries better things`
                        : 'As it was at first',
                ),
              ),
            ),
          ),
        ),
      );
    }
    return out;
  }
  private night(i: number) {
    const g = this.g;
    this.ui.sheet(
      plainCard(
        NIGHTS[i].name,
        h(
          'p',
          null,
          'The parish goes back to how it was. Your errands begin again, and the bells forget you. You keep everything you have learned and everything you carry.',
        ),
      ),
      [
        [
          'Let it be ' + NIGHTS[i].name.toLowerCase(),
          () => {
            this.ui.closeAll();
            this.ui.app.travel(() => g.setNight(i));
          },
          'gold',
        ],
      ],
    );
  }
}

export class OptionsPage extends Page {
  constructor(ui: Ui) {
    super(ui, 'options', 'left', 'Options');
    this.keys = new KeyList(ui.app);
  }
  private keys: KeyList;
  closed() {
    this.keys.cancel();
  }
  build(): Kid {
    const app = this.ui.app;
    const s = app.set;
    // nothing is pointed at with a thumb or a pad
    const thumbs = app.input.touch || app.input.pad;
    const save = () => {
      app.applySettings();
      this.render();
    };
    const slide = (n: string, k: 'music' | 'sound' | 'shake', max = 1) => {
      const i = h<HTMLInputElement>('input', {
        type: 'range',
        min: '0',
        max: String(max),
        step: '0.05',
        'aria-label': n,
      });
      i.value = String(s[k]);
      i.addEventListener('input', () => {
        s[k] = +i.value;
        app.applySettings();
      });
      i.addEventListener('change', () => app.audio.ui('click'));
      return h('label.opt', null, h('span', null, n), i);
    };
    const tick = (n: string, k: keyof Settings, d: string) =>
      h(
        'button.opt.tick' + (s[k] ? '.on' : ''),
        {
          role: 'switch',
          'aria-checked': s[k] ? 'true' : 'false',
          onclick: () => {
            (s as unknown as Record<string, boolean>)[k] = !s[k];
            app.audio.ui('click');
            save();
          },
        },
        h('span', null, n, h('small', null, d)),
        h('i'),
      );
    const pick = <T extends string>(n: string, k: keyof Settings, l: [T, Kid][], d?: string, now: unknown = s[k]) =>
      h(
        'div.opt',
        null,
        h('span', null, n, d ? h('small', null, d) : null),
        h(
          'div.seg',
          { role: 'radiogroup', 'aria-label': n },
          l.map(([v, t]) =>
            h(
              'button' + (now === v ? '.on' : ''),
              {
                role: 'radio',
                'aria-checked': now === v ? 'true' : 'false',
                onclick: () => {
                  (s as unknown as Record<string, string>)[k] = v;
                  app.audio.ui('click');
                  save();
                },
              },
              t,
            ),
          ),
        ),
      );
    return [
      !durable
        ? h(
            'p.bad',
            null,
            'This browser will not let the game keep anything. Copy your character out before you leave.',
          )
        : null,
      slide('Music', 'music'),
      slide('Sound', 'sound'),
      slide('Shaking', 'shake'),
      pick('Picture', 'quality', [
        ['auto', 'Choose for me'],
        ['low', 'Plain'],
        ['medium', 'Good'],
        ['high', 'Best'],
      ]),
      pick(
        'Battery',
        'battery',
        [
          ['save', 'Save it'],
          ['smooth', 'Smoothest'],
        ],
        'Saving it keeps a phone cooler: half as many pictures a second, and a little softer',
        app.saving ? 'save' : 'smooth',
      ),
      pick('Pick things up by themselves', 'gather', [
        ['all', 'Everything'],
        ['good', 'Not the plain'],
        ['off', 'Only gold'],
      ]),
      pick(
        'A held button strikes',
        'aim',
        thumbs
          ? [
              ['free', 'Who is nearest'],
              ['commit', 'The same one'],
            ]
          : [
              ['free', 'Who is pointed at'],
              ['commit', 'Who was clicked'],
            ],
      ),
      pick(thumbs ? 'A small skill button' : 'A skill key', 'cast', [
        ['direct', 'Uses the skill at once'],
        ['select', thumbs ? 'Puts it on the second button' : 'Puts it on the right button'],
      ]),
      thumbs || s.aim === 'free'
        ? tick(
            'Aim for me',
            'seek',
            thumbs
              ? 'Turns you to whoever is nearest, behind you too'
              : 'With nobody pointed at, a skill goes to whoever is nearest. Hold Shift to strike where you point',
          )
        : null,
      app.input.touch
        ? null
        : pick('Names of things on the ground', 'labels', [
            ['always', 'Always'],
            ['key', h('span', null, 'With ', h('span', { 'data-key': 'labels' }, keyName(s, 'labels')))],
          ]),
      tick('Getting tired', 'stamina', 'Running wears you out, and standing still mends it'),
      tick('Damage numbers', 'numbers', 'What each blow did'),
      tick('Hold the world still', 'hold', 'While a page is open, out in the dark'),
      tick('Blood', 'blood', 'And what goes with it'),
      tick('1999', 'retro', 'The way it looked on the family computer'),
      tick('Plain lettering', 'plain', 'Easier to read'),
      tick('Calm', 'calm', 'No shaking, and light that comes up softly'),
      tick('Advice', 'hints', 'What to do, the first time it matters'),
      h(
        'div.acts',
        null,
        document.fullscreenEnabled
          ? h(
              'button.btn',
              {
                onclick: () =>
                  (document.fullscreenElement
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
                  ).catch(() => {}),
              },
              document.fullscreenElement ? 'Leave full screen' : 'Full screen',
            )
          : null,
        app.g ? h('button.btn', { onclick: () => this.copy() }, 'Copy this character out') : null,
        h(
          'button.btn.quiet',
          {
            onclick: () => {
              Object.assign(s, DEFAULTS, { keys: {}, seen: [] });
              this.keys.cancel();
              printKeys(document, s);
              save();
            },
          },
          'Put it all back',
        ),
        h(
          'button.btn.quiet',
          {
            onclick: () => {
              const c = this.ui.pages.credits as CreditsPage;
              this.ui.open('credits');
              c.from = 'options';
              c.render();
            },
          },
          'Credits',
        ),
        app.g ? h('button.btn.gold', { onclick: () => app.quit() }, 'Save and go to the title') : null,
      ),
      app.input.touch ? null : this.keys.build(),
    ];
  }
  private copy() {
    const s = Saves.pack(this.g.ch);
    const box = h<HTMLTextAreaElement>('textarea', {
      readonly: true,
      rows: '4',
      'aria-label': 'Your character as text',
    });
    box.value = s;
    const say_ = (t: string) => this.ui.hud.toast(t, 'gold');
    navigator.clipboard?.writeText(s).then(
      () => say_('Copied. Paste it into the title page anywhere.'),
      () => {
        this.ui.sheet(
          plainCard(
            'Your character, written down',
            h('p', null, 'Copy this and keep it somewhere. It can be pasted into the title page in any browser.'),
            box,
          ),
          [],
        );
        box.select();
      },
    );
  }
}
