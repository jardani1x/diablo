import './keylist.css';
import type { App } from '../app';
import { fill, h, Kid } from './dom';
import { clash, type Clash, codeOf, KEYS, KeyAct, keyName, label, learn, moveKey, printKeys, whyNot } from './keys';

/** What cannot be moved. */
const FIXED: [string, string][] = [
  ['Left click', 'Walk, strike, talk, take'],
  ['Right click', 'The skill in the right hand'],
  ['Shift', 'Stand still and strike'],
  ['Esc', 'Close what is open, or come here'],
  ['Wheel', 'Nearer and further'],
];
const GROUPS: KeyAct['group'][] = ['Fighting', 'Walking', 'Pages'];

/** The keys, on the options page: press one of them, then the key it should be. */
export class KeyList {
  el = h('section.keylist', { 'aria-label': 'Keys' });
  /** Which one is waiting for its new key. */
  waiting: string | null = null;
  /** The key that was pressed for it belongs to something else. */
  private ask: { id: string; code: string; who: Clash } | null = null;
  private note: { id: string; s: string; bad?: boolean } | null = null;

  constructor(private app: App) {}

  build(): Kid {
    this.draw();
    return this.el;
  }
  /** The page closed, or the player thought better of it. */
  cancel() {
    this.listen(false);
    this.waiting = this.ask = this.note = null;
  }

  private draw(focus?: string) {
    const s = this.app.set,
      moved = Object.keys(s.keys).length;
    fill(
      this.el,
      h('h3', null, 'Keys'),
      h('p.dim', null, 'Press one of them, and then the key you would rather have.'),
      GROUPS.map(g => [
        h('h4', null, g),
        h(
          'ul',
          null,
          KEYS.filter(k => k.group === g).map(k => this.row(k)),
        ),
      ]),
      h('h4', null, 'These stay where they are'),
      h(
        'dl.keys',
        null,
        FIXED.map(([k, v]) => [h('dt', null, k), h('dd', null, v)]),
      ),
      h(
        'div.acts',
        null,
        h(
          'button.btn',
          { disabled: !moved, onclick: () => this.put({}, 'All keys are back where they were', '') },
          'Put the keys back',
        ),
      ),
      this.note && !this.note.id ? h('p.keynote', { role: 'status' }, this.note.s) : null,
    );
    // the page was built again under the finger that pressed it
    if (focus) this.el.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }
  private row(k: KeyAct): Kid {
    const s = this.app.set,
      on = this.waiting === k.id,
      a = this.ask?.id === k.id ? this.ask : null,
      n = this.note?.id === k.id ? this.note : null;
    const also = (k.also ?? [])
      .filter(c => label(c) !== keyName(s, k.id) && !Object.values(s.keys).includes(c))
      .map(label);
    return h(
      'li' + (on ? '.waits' : '') + (a ? '.ask' : ''),
      null,
      h('span', null, k.name, also.length ? h('small', null, `${also.join(', ')} as well`) : null),
      h(
        'button.key',
        {
          'data-id': k.id,
          'aria-label': on ? `Press the new key for: ${k.name}` : `${k.name}: ${keyName(s, k.id)}. Change it`,
          onclick: () => (on ? this.stop() : this.start(k.id)),
        },
        on ? 'Press a key' : keyName(s, k.id),
      ),
      a
        ? h(
            'div.clash',
            { role: 'alert' },
            h(
              'p',
              null,
              h('kbd', null, label(a.code)),
              ' is already: ',
              h('b', null, a.who.name),
              '. ',
              `If they change places, that goes to ${keyName(s, k.id)}.`,
            ),
            h(
              'div',
              null,
              h(
                'button.btn.gold.swapkeys',
                {
                  onclick: () =>
                    this.put(
                      moveKey(s, k.id, a.code),
                      `${k.name}: ${label(a.code)}. ${a.who.name}: ${keyName(s, k.id)}.`,
                      k.id,
                    ),
                },
                'Change places',
              ),
              h('button.btn', { onclick: () => this.stop() }, 'Leave both'),
            ),
          )
        : null,
      n ? h('p.keynote' + (n.bad ? '.bad' : ''), { role: 'status' }, n.s) : null,
    );
  }

  private start(id: string) {
    this.cancel();
    this.waiting = id;
    this.listen(true);
    this.draw(`[data-id="${id}"]`);
  }
  private stop() {
    const id = this.waiting ?? this.ask?.id;
    this.cancel();
    this.draw(id ? `[data-id="${id}"]` : undefined);
  }
  private put(keys: Record<string, string>, s: string, id: string) {
    this.cancel();
    this.app.set.keys = keys;
    this.app.applySettings();
    printKeys(document, this.app.set);
    this.note = { id, s };
    this.app.audio.ui('click');
    this.draw(id ? `[data-id="${id}"]` : undefined);
  }

  /** While one is waiting, every key is for us, and the game does not hear it. */
  private key = (e: KeyboardEvent) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat || !this.waiting) return;
    learn(e.code, e.key);
    this.hear(e.code);
  };
  hear(code: string) {
    const id = this.waiting!,
      s = this.app.set,
      no = whyNot(code);
    if (code === 'Escape' || code === codeOf(s, id)) return this.stop();
    // not that one: go on waiting
    if (no) {
      this.note = { id, s: no + '. Another?', bad: true };
      return this.draw(`[data-id="${id}"]`);
    }
    const who = clash(s, id, code),
      name = KEYS.find(k => k.id === id)!.name;
    // somebody's second key can be had for the asking, they still have the first
    if (!who || who.spare)
      return this.put(
        moveKey(s, id, code),
        `${name}: ${label(code)}.` + (who ? ` ${who.name} is still on ${keyName(s, who.id)}.` : ''),
        id,
      );
    this.listen(false);
    this.waiting = null;
    this.note = null;
    this.ask = { id, code, who };
    this.app.audio.ui('nope');
    this.draw('.swapkeys');
  }
  private away = (e: Event) => {
    if (!(e.target as HTMLElement | null)?.closest?.('.waits .key')) this.stop();
  };
  private gone = () => this.stop();
  private listen(on: boolean) {
    const f = on ? addEventListener : removeEventListener;
    f('keydown', this.key as EventListener, true);
    f('pointerdown', this.away, true);
    f('blur', this.gone);
  }
}
