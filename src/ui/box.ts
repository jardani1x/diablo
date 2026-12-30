import type { Item } from '../sim/loot';
import { INV_H, INV_W, type KitSlot } from '../sim/character';
import { BOX_H, BOX_W, RECIPES } from '../sim/craft';
import { relicName } from '../sim/loot';
import { RELIC } from '../data/items';
import { h, Kid } from './dom';
import { artFit, face } from './art';
import { plainCard } from './cards';
import { Page } from './page';
import type { Ui } from './ui';

/** The Sexton's Box: put things in, shut the lid, count to three. It goes where you go. */
export class BoxPage extends Page {
  private said = '';
  constructor(ui: Ui) {
    super(ui, 'box', 'left', 'The Sexton\u2019s Box');
  }
  opened() {
    this.said = '';
  }
  build(): Kid {
    const g = this.g;
    const c = Math.max(30, this.ui.bag.cell);
    const l = g.box();
    const q = g.recipe();
    const shut = () => {
      const why = g.shut();
      this.said = why ?? '';
      this.ui.app.audio.ui(why === null ? 'socket' : 'nope');
      this.ui.dirty = true;
    };
    const done = g.ch.boxed ?? [];
    // a line can be read by whoever has done it, or has once put in something it is about
    const clear = (id: string) => id === 'three' || done.includes(id) || g.ch.seenTips.includes('lid:' + id);
    const lines = RECIPES.filter(r => r.hint || clear(r.id)),
      dim = RECIPES.length - lines.length;
    const thumbs = this.ui.bag.thumbs,
      one = !this.ui.pair;
    // the one line anybody can read says this much, so the box may as well
    const f = l[0]?.it.relic,
      short =
        f && f.g < 3 && l.length < 3 && l.every(p => p.it.relic?.id === f.id && p.it.relic.g === f.g)
          ? 3 - l.length
          : 0;
    return [
      h('p.flavour', null, 'It was made to bury something small. Nothing that has gone into it has come out the same.'),
      h(
        'div.halves',
        null,
        h(
          'div.boxrow',
          null,
          this.ui.bag.grid(l, BOX_W, BOX_H, 'box', c),
          h(
            'div.boxsay',
            null,
            h('h3', null, q ? q.name : short ? 'Not yet' : l.length ? 'Nothing in particular' : 'Empty'),
            q
              ? [
                  h('p', null, q.gives + '.'),
                  h(
                    'p.used',
                    null,
                    h('b', null, 'Used up: '),
                    l.map(p => p.it.name).join(', ') + '. There is no getting them back.',
                  ),
                ]
              : h(
                  'p',
                  null,
                  this.said ||
                    (short
                      ? `${short === 1 ? 'One more' : 'Two more'} the same as ${l.length === 1 ? 'this' : 'these'}, and it is worth shutting the lid.`
                      : l.length
                        ? 'These do not mean anything to each other. Nothing happens to them.'
                        : thumbs
                          ? 'Tap a thing in your bag to put it in.'
                          : `Drag things in, or ${this.ui.app.input.pad ? 'press X on them' : 'right-click them'} in your bag.`),
                ),
            h('button.btn.gold', { onclick: shut, disabled: !l.length }, 'Shut the lid'),
            l.length
              ? h(
                  'button.btn.small',
                  {
                    onclick: () => {
                      for (const p of l.slice()) g.fromBox(p.it);
                      this.ui.app.audio.ui('cloth');
                      this.ui.dirty = true;
                    },
                  },
                  'Take it all out',
                )
              : null,
          ),
        ),
        one ? this.ui.bag.grid(g.ch.inv, INV_W, INV_H, 'inv', this.ui.bag.cell) : null,
      ),
      done.length ? null : this.example(),
      h('h3', null, 'What is written inside the lid'),
      h(
        'dl.recipes',
        null,
        lines.map(r => [
          h('dt' + (r === q ? '.on' : ''), null, r.name, done.includes(r.id) ? h('small', null, 'done') : null),
          h(
            'dd',
            null,
            r.hint && !done.includes(r.id)
              ? h('span', null, r.hint)
              : [h('span', null, r.takes), h('small', null, r.gives)],
          ),
        ]),
      ),
      dim
        ? h(
            'p.dim',
            null,
            `${dim} more ${dim === 1 ? 'line' : 'lines'}, too faint to read. One comes up when something it is about is put in.`,
          )
        : null,
    ];
  }
  /** The plainest thing it does, done once in pictures for somebody who has never used it. */
  private example(): HTMLElement {
    const id = 'tooth',
      a = artFit;
    return h(
      'div.example',
      null,
      h('h3', null, 'For instance'),
      h(
        'div.sumline',
        { 'aria-hidden': 'true' },
        [0, 1, 2].map(i => [i ? h('b', null, '+') : null, a('relic_' + id, 34, 34)]),
        h('b', null, '\u2192'),
        a('relic_' + id, 44, 44),
      ),
      h(
        'p',
        null,
        `Three times ${relicName(id, 0)}, and nothing else in the box: shut the lid, and there is one ${relicName(id, 1)} instead. It costs no gold. The three are gone.`,
      ),
      h(
        'p.dim',
        null,
        `Any relic will do, so long as all three are the same saint and the same grade. ${RELIC[id].name} is only the example.`,
      ),
    );
  }
}

const KIT: [KitSlot, string, string][] = [
  ['head', 'Head', 'head1'],
  ['chest', 'Body', 'mail1'],
  ['weapon', 'Weapon', 'spear0'],
];
/** Whoever Maud sent with you, and what you have given them to wear. */
export class MatePage extends Page {
  constructor(ui: Ui) {
    super(ui, 'mate', 'left', 'Your watchman');
  }
  build(): Kid {
    const g = this.g;
    const m = g.ch.hire;
    const how = this.ui.bag.thumbs ? 'Tap' : this.ui.app.input.pad ? 'Press X on' : 'Right-click';
    if (!m) return [h('p', null, 'Nobody is with you. Maud Harrow, at the gate, hires out the Watch.')];
    const c = Math.max(30, this.ui.bag.cell);
    const u = g.w.units.find(q => q.data.hire && !q.dead);
    const arm = { watch_bow: 'bow0', watch_pike: 'spear0', watch_candle: 'staff0' }[m.kind] ?? 'spear0';
    const word = { watch_bow: 'a bow', watch_pike: 'a spear', watch_candle: 'a staff' }[m.kind] ?? 'a weapon';
    return [
      h(
        'div.boxrow',
        null,
        face('mon_' + m.kind.replace('_', ''), 120),
        h(
          'div.boxsay',
          null,
          h('h3', null, m.name),
          h(
            'p',
            null,
            m.dead
              ? 'Fallen. Maud can send another, and what they wore came back with the cart.'
              : `Level ${g.ch.lvl}. ${u ? `${Math.round(u.hp)} of ${Math.round(u.maxHp)} Life, hits for ${Math.round(u.wdmg[0])}\u2013${Math.round(u.wdmg[1])}.` : ''}`,
          ),
        ),
      ),
      h(
        'div.halves',
        null,
        h(
          'div.kit',
          null,
          KIT.map(([s, n, ghost]) => {
            const it = g.ch.kit?.[s];
            const d = h('div.gslot', {
              'data-mate': s,
              style: `width:${c * 2}px;height:${c * (s === 'head' ? 2 : s === 'chest' ? 3 : 4)}px`,
            });
            if (it) d.appendChild(this.ui.bag.chip(it, 'mate', c * 2, c * (s === 'head' ? 2 : s === 'chest' ? 3 : 4)));
            else {
              const a = artFit(s === 'weapon' ? arm : ghost, c * 2 - 10, c * (s === 'weapon' ? 4 : 2) - 10);
              a.classList.add('ghost');
              d.appendChild(a);
              this.ui.tips.on(d, () =>
                plainCard(n, h('p.dim', null, s === 'weapon' ? `They were trained on ${word}.` : 'Nothing yet.')),
              );
            }
            return h('figure', null, d, h('figcaption', null, n));
          }),
        ),
        this.ui.pair ? null : this.ui.bag.grid(g.ch.inv, INV_W, INV_H, 'inv', this.ui.bag.cell),
      ),
      h(
        'p.dim',
        null,
        `${how} ${word}, a helm or something for the body in your bag to hand it over. All of its properties work for them.`,
      ),
    ];
  }
}
export type { Item };
