import '@fontsource/im-fell-english/latin-400.css';
import '@fontsource/im-fell-english/latin-400-italic.css';
import '@fontsource/im-fell-english-sc/latin-400.css';
import '@fontsource/grenze-gotisch/latin-500.css';
import '@fontsource/grenze-gotisch/latin-700.css';
import './ui/ui.css';
import { App } from './app';
import { board, booter, excuse } from './boot';
import { portable } from './portable';
import { SMALL } from './render/stage';
import { installArt } from './ui/art';

const boot = () => document.getElementById('boot');
const say = (k: number, s: string) => {
  document.getElementById('bar')?.style.setProperty('--v', (k * 100).toFixed(1) + '%');
  const t = document.getElementById('loadnote');
  if (t) t.textContent = s;
};

/** A canvas that has once been refused WebGL never gets any, so each attempt has a new one. */
let used = false;
function canvas(): HTMLCanvasElement {
  let cv = document.getElementById('view') as HTMLCanvasElement;
  if (used) {
    const next = cv.cloneNode() as HTMLCanvasElement;
    cv.replaceWith(next);
    cv = next;
  }
  used = true;
  return cv;
}

installArt();
void booter<App>({
  probe() {
    boot()?.classList.remove('bad');
    boot()?.querySelector('.board')?.remove();
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  },
  build: () => new App(canvas(), document.getElementById('game')!),
  once(app) {
    (window as unknown as { velnias: App }).velnias = app;
    void app.account.start('./online.json');
    portable.onchange = () => app.title.account();
    void portable.start(SMALL);
  },
  async load(app) {
    boot()?.classList.remove('bad');
    boot()?.querySelector('.board')?.remove();
    await Promise.all([
      app.load(k => say(k, k < 0.99 ? `Digging, ${Math.round(k * 100)} parts in a hundred` : 'Nearly there')),
      document.fonts.ready,
    ]);
  },
  async show(app) {
    app.title.show();
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    await app.stage.settled();
    boot()?.remove();
    app.title.account();
  },
  fail(why, tries, again) {
    const b = boot();
    if (!b) return;
    const { title, text } = excuse(why, tries, portable.apple);
    b.classList.add('bad');
    b.querySelector('.board')?.remove();
    const reload = () => location.reload();
    const el = board(title, text, [
      [why === 'odd' ? 'Start the page again' : 'Try again', again, 'gold'],
      ...(why !== 'odd' && tries > 1 ? [['Reload the page', reload, 'quiet'] as [string, () => void, string]] : []),
    ]);
    b.append(el);
    el.querySelector('button')?.focus({ preventScroll: true });
  },
  reload: () => location.reload(),
})();
