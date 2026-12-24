import type { Item } from '../sim/loot';
import type { KitSlot } from '../sim/character';
import { BOX_H, BOX_W, RECIPES } from '../sim/craft';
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
    return [
      h('p.flavour', null, 'It was made to bury something small. Nothing that has gone into it has come out the same.'),
      h('div.boxrow', null,
        this.ui.bag.grid(l, BOX_W, BOX_H, 'box', c),
        h('div.boxsay', null,
          h('h3', null, q ? q.name : l.length ? 'Nothing in particular' : 'Empty'),
          h('p', null, q ? q.gives + '.' : this.said || (l.length ? 'These do not mean anything to each other.' : 'Drag things in, or right-click them in your bag.')),
          h('button.btn.gold', { onclick: shut, disabled: !l.length }, 'Shut the lid'),
          l.length ? h('button.btn.small', { onclick: () => { for (const p of l.slice()) g.fromBox(p.it); this.ui.app.audio.ui('cloth'); this.ui.dirty = true; } }, 'Take it all out') : null)),
      h('h3', null, 'What is written inside the lid'),
      h('dl.recipes', null, RECIPES.map(r => [h('dt' + (r === q ? '.on' : ''), null, r.name, done.includes(r.id) ? h('small', null, 'done') : null), h('dd', null, r.hint && !done.includes(r.id) ? h('span', null, r.hint) : [h('span', null, r.takes), h('small', null, r.gives)])])),
    ];
  }
}

const KIT: [KitSlot, string, string][] = [['head', 'Head', 'head1'], ['chest', 'Body', 'mail1'], ['weapon', 'Weapon', 'spear0']];
/** Whoever Maud sent with you, and what you have given them to wear. */
export class MatePage extends Page {
  constructor(ui: Ui) {
    super(ui, 'mate', 'left', 'Your watchman');
  }
  build(): Kid {
    const g = this.g;
    const m = g.ch.hire;
    if (!m) return [h('p', null, 'Nobody is with you. Maud Harrow, at the gate, hires out the Watch.')];
    const c = Math.max(30, this.ui.bag.cell);
    const u = g.w.units.find(q => q.data.hire && !q.dead);
    const arm = { watch_bow: 'bow0', watch_pike: 'spear0', watch_candle: 'staff0' }[m.kind] ?? 'spear0';
    const word = { watch_bow: 'a bow', watch_pike: 'a spear', watch_candle: 'a staff' }[m.kind] ?? 'a weapon';
    return [
      h('div.boxrow', null, face('mon_' + m.kind.replace('_', ''), 120), h('div.boxsay', null, h('h3', null, m.name), h('p', null, m.dead ? 'Fallen. Maud can send another, and what they wore came back with the cart.' : `Level ${g.ch.lvl}. ${u ? `${Math.round(u.hp)} of ${Math.round(u.maxHp)} Life, hits for ${Math.round(u.wdmg[0])}\u2013${Math.round(u.wdmg[1])}.` : ''}`))),
      h('div.kit', null, KIT.map(([s, n, ghost]) => {
        const it = g.ch.kit?.[s];
        const d = h('div.gslot', { 'data-mate': s, style: `width:${c * 2}px;height:${c * (s === 'head' ? 2 : s === 'chest' ? 3 : 4)}px` });
        if (it) d.appendChild(this.ui.bag.chip(it, 'mate', c * 2, c * (s === 'head' ? 2 : s === 'chest' ? 3 : 4)));
        else {
          const a = artFit(s === 'weapon' ? arm : ghost, c * 2 - 10, c * (s === 'weapon' ? 4 : 2) - 10);
          a.classList.add('ghost');
          d.appendChild(a);
          this.ui.tips.on(d, () => plainCard(n, h('p.dim', null, s === 'weapon' ? `They were trained on ${word}.` : 'Nothing yet.')));
        }
        return h('figure', null, d, h('figcaption', null, n));
      })),
      h('p.dim', null, `Right-click ${word}, a helm or something for the body in your bag to hand it over. All of its properties work for them.`),
    ];
  }
}
export type { Item };
