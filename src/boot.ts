import { h, type Kid } from './ui/dom';
import './ui/boot.css';

/** Why there is no picture. webgl: the browser gives none. load: a file did not come. odd: something else, after the game had begun to stand. */
export type Why = 'webgl' | 'load' | 'odd';

/** The steps from an empty page to the title. They are handed in, so that a test can walk them without a browser. */
export interface Steps<A> {
  /** Does the browser give WebGL 2 just now? */
  probe(): boolean;
  /** Build the game on a canvas nobody has used. If the canvas gives nothing this throws, and leaves nothing behind. */
  build(): A;
  /** What must happen once in the life of a page: the service worker, the account, everything that listens for good. */
  once(app: A): void;
  load(app: A): Promise<void>;
  show(app: A): Promise<void>;
  fail(why: Why, tries: number, again: () => void): void;
  /** Start the whole page over: the only honest way back from 'odd'. */
  reload(): void;
}

/**
 * Trying again is the same walk from where it stopped. There is never a second game: listeners, loop and service worker
 * hang on the first one that stood up, so a retry may only build while there is none.
 */
export function booter<A>(s: Steps<A>): () => Promise<void> {
  let app: A | null = null,
    loaded = false,
    busy = false,
    done = false,
    tries = 0;
  const go = async () => {
    if (busy || done) return;
    busy = true;
    tries++;
    let why: Why = 'webgl';
    try {
      if (!app) {
        if (!s.probe()) return s.fail(why, tries, go);
        app = s.build();
        why = 'odd';
        s.once(app);
      }
      if (!loaded) {
        why = 'load';
        await s.load(app);
        loaded = true;
      }
      why = 'odd';
      await s.show(app);
      done = true;
    } catch (e) {
      console.error(e);
      // a build that fell over for any other reason may have left listeners behind
      if (!app && !/webgl/i.test(String((e as Error)?.message ?? e))) why = 'odd';
      s.fail(why, tries, why === 'odd' ? s.reload : go);
    } finally {
      busy = false;
    }
  };
  return go;
}

/** A plain board over whatever is behind it, for when the picture cannot be trusted to be there. */
export function board(title: string, text: Kid[], acts: [string, () => void, string?][]): HTMLElement {
  const row = h(
    'div.acts',
    null,
    acts.map(([s, f, c]) => h('button.btn' + (c ? '.' + c : ''), { onclick: f }, s)),
  );
  return h(
    'div.board',
    { role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title },
    h('h2', null, title),
    text,
    row,
  );
}

/** What to tell somebody whose browser will not play. */
export function excuse(why: Why, tries: number, apple = false): { title: string; text: Kid[] } {
  const safe = h('p', null, 'Heroes you have here are kept in this browser. Nothing on this page touches them.');
  if (why === 'webgl')
    return {
      title: 'No light to dig by',
      text: [
        h('p', null, 'The game draws with WebGL 2, and this browser is not giving it any.'),
        h(
          'ul',
          null,
          h(
            'li',
            null,
            apple
              ? 'On an iPhone or iPad, any browser will do once the system is iOS 15 or newer.'
              : 'A recent Chrome, Edge, Firefox or Safari (15 or newer) has it.',
          ),
          apple
            ? null
            : h(
                'li',
                null,
                'If yours is recent, look in its settings for graphics or hardware acceleration, turn it on, and restart the browser.',
              ),
          h('li', null, 'If it worked a moment ago, close a few tabs and try again.'),
        ),
        safe,
        tries > 1
          ? h('p.tried', { role: 'status' }, `Tried again just now, ${tries} times in all. Still nothing.`)
          : null,
      ],
    };
  if (why === 'load')
    return {
      title: 'Something did not arrive',
      text: [
        h(
          'p',
          null,
          'A part of the game could not be fetched. Is there a connection? What has come already is kept, so trying again is quick.',
        ),
        safe,
        tries > 1 ? h('p.tried', { role: 'status' }, `Tried ${tries} times.`) : null,
      ],
    };
  return {
    title: 'The spade broke',
    text: [
      h('p', null, 'Something went wrong before the game could open. Starting the page again usually mends it.'),
      safe,
    ],
  };
}
