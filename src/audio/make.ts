import { hashStr, Rng } from '../core/rng';
import { NAMES, TAKES, render } from './bank';
import { DRUM, renderDrum, renderNote } from './inst';
import { buf, Clip, hiss, Pole, SR } from './dsp';
import { speak } from './voice';

/** How a place answers back: seconds of tail, darkness of it (Hz), seconds before the first wall, how thick the early part is. */
export const ROOMS: Record<string, [number, number, number, number]> = {
  open: [1.7, 1500, 0.06, 0.25],
  town: [1, 2600, 0.018, 0.7],
  vault: [2.8, 2100, 0.014, 0.9],
  cave: [2.2, 1100, 0.01, 1],
  nave: [4.4, 2600, 0.03, 0.7],
  tomb: [3.4, 3000, 0.02, 0.8],
  hall: [3.4, 3400, 0.026, 0.5],
};
function room(id: string): Clip {
  const [sec, dark, pre, early] = ROOMS[id],
    r = new Rng(hashStr(id));
  return [0, 1].map(() => {
    const o = buf(sec * 1.05),
      n = hiss(r),
      lo = new Pole(dark * 0.35),
      hi = new Pole(dark),
      a = Math.round(pre * SR);
    for (let i = a; i < o.length; i++) {
      const t = (i - a) / SR,
        x = n(),
        h = hi.lp(x);
      // the top goes first, as it does in stone
      o[i] =
        (lo.lp(h) * 1.6 + h * Math.exp((-t / sec) * 5) + x * 0.22 * Math.exp((-t / sec) * 16)) *
        Math.exp((-6.9 * t) / sec) *
        Math.min(1, 0.35 + t / (0.05 + 0.1 * (1 - early)));
    }
    for (let i = 0; i < 9; i++)
      o[a + Math.round(r.next() ** 1.4 * 0.075 * SR)] += r.range(-1, 1) * early * (1 - i * 0.08);
    return o;
  });
}
/**
 * One sound by its key: `s:name:take`, `i:instrument:note`, `d:drum:take`, `r:room` or `v:who:what they said`.
 * The same key always gives the same samples.
 */
export function make(key: string): Clip {
  const [k, a, ...b] = key.split(':');
  if (k === 's') return render(a, +b[0]);
  if (k === 'i') return renderNote(a, +b[0]);
  if (k === 'd') return renderDrum(a, +b[0]);
  if (k === 'r') return room(a);
  return speak(a, b.join(':'));
}
export const takesOf = (id: string) => TAKES[id] ?? 0;
export const isDrum = (id: string) => id in DRUM;
export { NAMES };
