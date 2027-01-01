import { make } from './make';
/** Sounds are made off the main thread, most urgent first. */
let jobs: string[] = [],
  busy = false;
const post = (m: unknown, t: Transferable[]) =>
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, t);
function next() {
  const k = jobs.shift();
  if (!k) return void (busy = false);
  try {
    const c = make(k);
    post(
      { k, c },
      c.map(o => o.buffer),
    );
  } catch {
    post({ k, c: null }, []);
  }
  setTimeout(next, 0);
}
self.onmessage = (e: MessageEvent<{ keys: string[]; first: boolean }>) => {
  jobs = e.data.first ? [...e.data.keys, ...jobs] : [...jobs, ...e.data.keys];
  if (!busy) {
    busy = true;
    next();
  }
};
