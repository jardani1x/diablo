import { h, Kid } from './dom';
import { Page } from './page';
import type { Ui } from './ui';
import './credits.css';

/** What others made: what it is, what it does here, whose it is and on what terms. The last is a key of LICENCES. */
const LENT: [string, string, string, string?][] = [
  ['three.js', 'Draws the world', '\u00a9 2010\u20132026 three.js authors. MIT licence', 'three'],
  ['Jolt Physics', 'Lets the dead fall and the urns break', '\u00a9 2021 Jorrit Rouwe. MIT licence', 'jolt'],
  [
    'Supabase',
    'Signs you in and keeps your heroes, if you ask it to',
    '\u00a9 2020\u20132025 Supabase, \u00a9 2014 Chris McCord, \u00a9 Microsoft Corporation. MIT licence, and Zero-Clause BSD',
    'supabase',
  ],
  [
    'Grenze Gotisch',
    'The letters of the headings',
    '\u00a9 2020 The Grenze Gotisch Project Authors. SIL Open Font License 1.1',
    'grenze',
  ],
  ['IM Fell English', 'The letters you are reading', '\u00a9 2007 Igino Marini. SIL Open Font License 1.1', 'fell'],
  [
    'MakeHuman',
    'The bodies, faces and hair that the figures began as',
    'Given to everyone without conditions: Creative Commons Zero',
  ],
  [
    'Blender',
    'The workshop where things were modelled and lit. None of it is in the game',
    'The Blender Foundation and its contributors',
  ],
];

/** Who made what. Open to somebody who has no hero yet. */
export class CreditsPage extends Page {
  /** The way back, for those who came by way of the options. */
  from = '';
  private reading = '';
  private texts?: Record<string, string>;
  constructor(ui: Ui) {
    super(ui, 'credits', 'left', 'Credits');
  }
  closed() {
    this.from = this.reading = '';
  }
  build(): Kid {
    return [
      h(
        'p',
        null,
        'Velnias is a game of its own. Its story, its places and its people were made up for it. The name is the devil\u2019s, in the folk tales of Lithuania.',
      ),
      h(
        'p',
        null,
        'The figures, pictures, sounds and music come from programs that were written for this game. All of it was made with the help of an AI.',
      ),
      h('h3', null, 'With thanks for'),
      ...LENT.map(([name, use, whose, key]) =>
        h(
          'div.thanks',
          null,
          h('h4', null, name),
          h('p', null, use),
          h('p.dim', null, whose.replace(/\u00a9 /g, '\u00a9\u00a0')),
          key
            ? h(
                'button.btn.quiet',
                {
                  'aria-expanded': this.reading === key ? 'true' : 'false',
                  'aria-label': `Licence of ${name}`,
                  'data-l': key,
                  onclick: () => this.read(key),
                },
                this.reading === key ? 'Put the licence away' : 'Read the licence',
              )
            : null,
          key && this.reading === key
            ? h('p.licence', { tabindex: '0' }, this.texts?.[key] ?? 'It is being fetched.')
            : null,
        ),
      ),
      this.from
        ? h('div.acts', null, h('button.btn', { onclick: () => this.ui.open(this.from) }, 'Back to the options'))
        : null,
    ];
  }
  private read(key: string) {
    this.ui.app.audio.ui('click');
    this.reading = this.reading === key ? '' : key;
    const again = () => {
      this.render();
      this.body.querySelector<HTMLElement>(`[data-l="${key}"]`)?.focus({ preventScroll: true });
    };
    again();
    if (this.reading && !this.texts)
      import('../data/licences').then(
        m => {
          this.texts = m.LICENCES;
          if (this.shown) again();
        },
        () => {
          this.reading = '';
          if (this.shown) again();
          this.ui.hud.toast('The licence could not be fetched. Try again with a network', 'bad');
        },
      );
  }
}
