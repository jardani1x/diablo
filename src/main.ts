import '@fontsource/im-fell-english/latin-400.css';
import '@fontsource/im-fell-english/latin-400-italic.css';
import '@fontsource/im-fell-english-sc/latin-400.css';
import '@fontsource/grenze-gotisch/latin-500.css';
import '@fontsource/grenze-gotisch/latin-700.css';
import './ui/ui.css';
import { App } from './app';
import { portable } from './portable';
import { SMALL } from './render/stage';
import { installArt } from './ui/art';

const say = (k: number, s?: string) => {
  const b = document.getElementById('bar');
  if (b) b.style.setProperty('--v', (k * 100).toFixed(1) + '%');
  const t = document.getElementById('loadnote');
  if (t && s) t.textContent = s;
};

function broken(s: string) {
  document.getElementById('boot')?.classList.add('bad');
  say(0, s);
}

async function start() {
  installArt();
  const cv = document.getElementById('view') as HTMLCanvasElement;
  const test = document.createElement('canvas').getContext('webgl2');
  if (!test) return broken('This game needs WebGL 2, and this browser will not give it any. Try another browser, or turn hardware acceleration on.');
  test.getExtension('WEBGL_lose_context')?.loseContext();
  const app = new App(cv, document.getElementById('game')!);
  (window as unknown as { velnias: App }).velnias = app;
  void app.account.start('./online.json');
  portable.onchange = () => app.title.account();
  void portable.start(SMALL);
  await Promise.all([app.load(k => say(k, k < 0.99 ? `Digging, ${Math.round(k * 100)} parts in a hundred` : 'Nearly there')), document.fonts.ready]);
  app.title.show();
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  await app.stage.settled();
  document.getElementById('boot')?.remove();
  app.title.account();
}

start().catch(e => {
  console.error(e);
  broken('Something went wrong while digging. Reload the page to try again.');
});
