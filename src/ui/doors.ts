import type { App } from '../app';
import type { Door } from '../cloud/account';
import { Saves } from '../save';
import { plainCard } from './cards';
import { fill, h, Kid } from './dom';

/** The two marks are drawn as their owners ask for them to be drawn on such a button. */
const MARKS = {
  google:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  apple:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.05 12.54c-.03-2.85 2.33-4.22 2.43-4.29-1.33-1.94-3.39-2.2-4.12-2.23-1.75-.18-3.42 1.03-4.31 1.03-.89 0-2.26-1.01-3.72-.98-1.91.03-3.68 1.11-4.66 2.82-1.99 3.45-.51 8.56 1.43 11.36.95 1.37 2.08 2.91 3.56 2.85 1.43-.06 1.97-.92 3.7-.92 1.72 0 2.21.92 3.72.89 1.54-.03 2.51-1.39 3.45-2.77 1.09-1.59 1.54-3.13 1.56-3.21-.03-.02-3-1.15-3.04-4.55zM14.2 4.18c.79-.95 1.32-2.28 1.17-3.6-1.13.05-2.51.76-3.32 1.71-.73.84-1.37 2.19-1.2 3.48 1.27.1 2.56-.64 3.35-1.59z"/></svg>',
};
const WAYS: Record<'google' | 'apple', string> = { google: 'Continue with Google', apple: 'Continue with Apple' };

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 6e4);
  return m < 1 ? 'just now' : m === 1 ? 'a minute ago' : m < 60 ? `${m} minutes ago` : 'over an hour ago';
};
const heroes = (n: number) => (n === 1 ? 'one hero' : `${n} heroes`);
const words = (e: unknown) => {
  const s = String((e as Error)?.message ?? e);
  if (/fetch|network|load failed/i.test(s)) return 'There is no connection just now.';
  if (/expired|invalid/i.test(s) && !/email/i.test(s)) return 'That code is wrong, or too old. Ask for another.';
  if (/not authorized/i.test(s)) return 'The game cannot send letters to that address yet. Try another way in.'; // no mail service of its own
  if (/rate|seconds|too many/i.test(s)) return 'Too many letters at once. Wait a little and try again.';
  if (/email/i.test(s)) return 'That address was not accepted. Is it written right?';
  return 'That did not work. Try again in a moment.';
};

/** Coming in, being in, and leaving. */
export class Doors {
  constructor(private app: App) {}
  private get ac() {
    return this.app.account;
  }

  /** The line on the title page. */
  line(): Kid {
    const a = this.ac;
    if (a.standing === 'off') return null;
    const s =
      a.standing === 'out'
        ? ['Sign in', 'Optional: the same heroes on every device']
        : a.standing === 'lapsed'
          ? ['Sign in again', a.who!.name]
          : [
              a.who!.name,
              a.busy && !a.at
                ? 'Fetching your heroes'
                : a.trouble
                  ? 'Kept on this device for now'
                  : a.at
                    ? 'Kept online'
                    : '',
            ];
    return h(
      'button.big.acct' + (a.standing === 'in' ? '.in' : ''),
      { onclick: () => this.show() },
      s[0],
      h('small', null, s[1]),
    );
  }
  show() {
    this.app.audio.ui('click');
    if (this.ac.standing === 'in') this.house();
    else void this.door();
  }

  // ------------------------------------------------------------ coming in
  private async door() {
    const a = this.ac;
    const body = h('div.doors', { 'aria-live': 'polite' }, h('p.dim', null, 'Looking for the door\u2026'));
    this.app.ui.sheet(
      plainCard(
        a.standing === 'lapsed' ? 'Sign in again' : 'Keep your heroes online',
        h(
          'p',
          null,
          a.standing === 'lapsed'
            ? `The heroes of ${a.who!.name} are still on this device. Sign in and they will be kept online again.`
            : 'Sign in once, and your heroes follow you to any phone or computer. You can also go on without an account.',
        ),
        body,
      ),
      [],
    );
    const doors = await a.knock();
    if (!body.isConnected) return;
    this.ways(body, doors);
  }
  private ways(body: HTMLElement, doors: Door[]) {
    const note = h('p.bad', { role: 'alert' }, this.ac.trouble);
    const go = (by: 'google' | 'apple') => async () => {
      body.classList.add('busy');
      try {
        await this.ac.enter(by); // the page goes away from here
      } catch (e) {
        body.classList.remove('busy');
        note.textContent = words(e);
      }
    };
    const way = (by: 'google' | 'apple') => {
      const b = h('button.way.' + by, { onclick: go(by) }, h('i'), h('span', null, WAYS[by]));
      b.firstElementChild!.innerHTML = MARKS[by];
      return b;
    };
    fill(
      body,
      (['google', 'apple'] as const).filter(d => doors.includes(d)).map(way),
      doors.includes('email') ? this.letter(body, doors) : null,
      note,
    );
    body.querySelector('button')?.focus({ preventScroll: true });
  }
  /** A code by email: for those with neither, and for the game on a home screen, where leaving the page is a nuisance. */
  private letter(body: HTMLElement, doors: Door[]): Kid {
    const box = h<HTMLInputElement>('input', {
      type: 'email',
      inputmode: 'email',
      autocomplete: 'email',
      maxlength: '254',
      'aria-label': 'Email address',
      placeholder: 'you@example.com',
    });
    const send = h<HTMLButtonElement>('button.btn', { type: 'submit' }, 'Send me a code');
    const note = h('p.bad', { role: 'alert' });
    return h(
      'form',
      {
        novalidate: true,
        onsubmit: async (e: Event) => {
          e.preventDefault();
          const to = box.value.trim();
          if (!/^\S+@\S+\.\S+$/.test(to)) return void (note.textContent = 'That is not an email address.');
          send.disabled = true;
          note.textContent = '';
          try {
            await this.ac.post(to);
            if (body.isConnected) this.token(body, doors, to);
          } catch (x) {
            send.disabled = false;
            note.textContent = words(x);
          }
        },
      },
      doors.length > 1 ? h('p.or', null, 'or by email') : null,
      box,
      send,
      note,
    );
  }
  private token(body: HTMLElement, doors: Door[], to: string) {
    const box = h<HTMLInputElement>('input.code', {
      type: 'text',
      inputmode: 'numeric',
      autocomplete: 'one-time-code',
      maxlength: '12',
      'aria-label': 'The code from the letter',
    });
    const come = h<HTMLButtonElement>('button.btn.gold', { type: 'submit' }, 'Come in');
    const note = h('p.bad', { role: 'alert' });
    const go = async (e?: Event) => {
      e?.preventDefault();
      const code = box.value.replace(/\D/g, '');
      if (code.length < 6 || come.disabled)
        return void (note.textContent = come.disabled ? '' : 'The code has at least six figures.');
      come.disabled = true;
      note.textContent = '';
      try {
        await this.ac.code(to, code); // (the title page closes the sheet when somebody has come in)
      } catch (x) {
        come.disabled = false;
        note.textContent = words(x);
        box.select();
      }
    };
    fill(
      body,
      h(
        'form',
        { novalidate: true, onsubmit: go },
        h(
          'p',
          null,
          'A letter with a code is on its way to ',
          h('b', null, to),
          '. It may take a minute, or land among the unwanted ones.',
        ),
        box,
        come,
        h('button.btn.quiet', { onclick: () => this.ways(body, doors) }, 'Another way'),
        note,
      ),
    );
    box.focus();
  }

  /** Somebody has come in, and there are heroes on this device that belong to nobody's account. */
  strays() {
    const a = this.ac,
      n = a.strays;
    a.strays = 0;
    this.app.ui.sheet(
      plainCard(
        'Bring them along?',
        h(
          'p',
          null,
          `There ${n === 1 ? 'is' : 'are'} ${heroes(n)} on this device from before you signed in. Bring them into your account, with whatever is in the coffin, and they will be kept online too.`,
        ),
        h('p.dim', null, 'Left here, they are still here when you sign out.'),
      ),
      [[n === 1 ? 'Bring them' : 'Bring them all', () => a.adopt(), 'gold']],
    );
  }

  // ------------------------------------------------------------ being in, and leaving
  private house() {
    const a = this.ac,
      n = Saves.list().length,
      left = Saves.within('', () => Saves.list().length);
    this.app.ui.sheet(
      plainCard(
        a.who!.name,
        h(
          'p',
          null,
          a.trouble ||
            (a.at
              ? `${n ? `Your ${heroes(n)} and the coffin are` : 'The coffin is'} kept online, as of ${ago(a.at)}.`
              : 'Your heroes are being fetched.'),
        ),
        h(
          'p.dim',
          null,
          'Whatever you play here is on your other devices the next time you open the game there. Without a connection you can play on; it catches up later.',
        ),
      ),
      [
        [
          'Keep now',
          () =>
            void a
              .sync()
              .then(() => this.app.ui.hud.toast(a.trouble || 'Everything is kept online.', a.trouble ? 'bad' : 'gold')),
        ],
        ...(left ? [[`Bring in ${heroes(left)}`, () => a.adopt()] as [string, () => void]] : []),
        ['Sign out', () => void this.leave()],
        ['Delete account', () => this.remove(), 'quiet'],
      ],
    );
  }
  private async leave() {
    const a = this.ac;
    this.app.ui.hud.toast('Keeping everything first');
    if (await a.kept()) {
      await a.leave(true);
      return this.app.ui.hud.toast('Signed out. Your heroes are kept online.', 'gold');
    }
    this.app.ui.sheet(
      plainCard(
        'Not everything is online yet',
        h(
          'p',
          null,
          `${a.trouble || 'Your account could not be reached.'} If you sign out now, your heroes wait on this device, and are there when you sign in again.`,
        ),
      ),
      [['Sign out all the same', () => void a.leave(false), 'bad']],
    );
  }
  private remove() {
    const a = this.ac;
    this.app.ui.sheet(
      plainCard(
        'Delete your account?',
        h(
          'p',
          null,
          'Everything kept online is deleted at once and for good, on every device. The heroes on this device stay here, without an account.',
        ),
      ),
      [
        [
          'Delete it',
          () =>
            void a.remove().then(
              () => this.app.ui.hud.toast('Your account is gone. Your heroes are on this device.', 'gold'),
              e => this.app.ui.hud.toast(words(e), 'bad'),
            ),
          'bad',
        ],
      ],
    );
  }
}
