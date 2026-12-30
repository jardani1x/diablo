import { ZONES } from '../data/zones';

/** What stands for what on the map. Every sign has an outline of its own, so that none of them needs its colour to be told from the rest. No page in here; map.ts prints them. */
export type Sign =
  | 'been'
  | 'open'
  | 'barred'
  | 'bell'
  | 'dumb'
  | 'door'
  | 'grave'
  | 'candle'
  | 'chest'
  | 'coffin'
  | 'soul'
  | 'friend'
  | 'task'
  | 'crown'
  | 'you';
export const INK: Record<Sign, string> = {
  been: '#9fd0f0',
  open: '#9fd0f0',
  barred: '#e08a72',
  bell: '#f0b03c',
  dumb: '#f0b03c',
  door: '#ffe0a0',
  grave: '#ece4d0',
  candle: '#d3aef0',
  chest: '#d8b45a',
  coffin: '#d8cbb0',
  soul: '#b4d487',
  friend: '#8fd070',
  task: '#ffd257',
  crown: '#f0694c',
  you: '#fff6dc',
};
/** Those that are only drawn round, not filled: nobody has been through it, or rung it. */
const HOLLOW: Partial<Record<Sign, true>> = { open: true, barred: true, dumb: true };

type Q = CanvasRenderingContext2D;
type Path = (q: Q) => void;
const poly =
  (...p: number[]): Path =>
  q => {
    for (let i = 0; i < p.length; i += 2) q[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]);
    q.closePath();
  };
const arch: Path = q => {
  q.moveTo(-0.75, 1);
  q.lineTo(-0.75, -0.15);
  q.quadraticCurveTo(-0.7, -0.8, 0, -1.15);
  q.quadraticCurveTo(0.7, -0.8, 0.75, -0.15);
  q.lineTo(0.75, 1);
  q.closePath();
};
const bell: Path = q => {
  q.moveTo(-1.05, 0.62);
  q.quadraticCurveTo(-0.62, 0.35, -0.6, -0.3);
  q.quadraticCurveTo(-0.5, -1.05, 0, -1.05);
  q.quadraticCurveTo(0.5, -1.05, 0.6, -0.3);
  q.quadraticCurveTo(0.62, 0.35, 1.05, 0.62);
  q.closePath();
  q.moveTo(0.26, 0.86);
  q.arc(0, 0.86, 0.26, 0, 6.2832);
};
/** Each drawn in a box from -1 to 1, foot down. */
const SHAPE: Record<Sign, Path> = {
  been: arch,
  open: arch,
  barred: arch,
  bell,
  dumb: bell,
  // a door standing by itself, ajar
  door: q => {
    q.rect(-0.8, -1.1, 1.0, 2.15);
    q.moveTo(0.36, -0.85);
    q.lineTo(0.95, -0.5);
    q.lineTo(0.95, 1.3);
    q.lineTo(0.36, 1.05);
    q.closePath();
  },
  grave: q => {
    q.moveTo(-0.7, 1.1);
    q.lineTo(-0.7, -0.3);
    q.arc(0, -0.3, 0.7, Math.PI, 0);
    q.lineTo(0.7, 1.1);
    q.closePath();
  },
  candle: q => {
    q.rect(-0.3, -0.1, 0.6, 1.2);
    q.moveTo(0, -1.25);
    q.quadraticCurveTo(0.5, -0.6, 0, -0.28);
    q.quadraticCurveTo(-0.5, -0.6, 0, -1.25);
  },
  chest: q => {
    q.moveTo(-1, 0.9);
    q.lineTo(-1, -0.2);
    q.quadraticCurveTo(-1, -0.95, -0.3, -0.95);
    q.lineTo(0.3, -0.95);
    q.quadraticCurveTo(1, -0.95, 1, -0.2);
    q.lineTo(1, 0.9);
    q.closePath();
  },
  coffin: poly(-0.35, -1.15, 0.35, -1.15, 0.72, -0.5, 0.4, 1.15, -0.4, 1.15, -0.72, -0.5),
  // head and shoulders
  soul: q => {
    q.arc(0, -0.5, 0.46, 0, 6.2832);
    q.moveTo(-0.85, 0.95);
    q.quadraticCurveTo(-0.75, 0.12, 0, 0.12);
    q.quadraticCurveTo(0.75, 0.12, 0.85, 0.95);
    q.closePath();
  },
  friend: q => q.arc(0, 0, 0.62, 0, 6.2832),
  task: poly(0, -1.15, 0.95, 0, 0, 1.15, -0.95, 0),
  // all thorns
  crown: q => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.2832 - 1.5708,
        r = i % 2 ? 0.62 : 1.3;
      q[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    q.closePath();
  },
  you: poly(1.1, 0, -0.75, 0.7, -0.38, 0, -0.75, -0.7),
};
const DARK = 'rgba(8,6,6,.92)';
/** Draw one, `r` pixels from its middle to its edge. */
export function sign(q: Q, k: Sign, x: number, y: number, r: number, turn = 0) {
  q.save();
  q.translate(x, y);
  if (turn) q.rotate(turn);
  q.scale(r, r);
  q.lineJoin = 'round';
  q.beginPath();
  SHAPE[k](q);
  q.strokeStyle = DARK;
  q.lineWidth = HOLLOW[k] ? 1.05 : 0.6;
  q.stroke();
  q.fillStyle = HOLLOW[k] ? 'rgba(12,9,8,.92)' : INK[k];
  q.fill();
  if (HOLLOW[k]) {
    q.strokeStyle = INK[k];
    q.lineWidth = 0.4;
    q.stroke();
  }
  // what is cut into it
  q.strokeStyle = k === 'barred' ? INK.barred : DARK;
  q.lineWidth = k === 'barred' ? 0.4 : 0.26;
  q.beginPath();
  if (k === 'barred') (q.moveTo(-1.15, -0.35), q.lineTo(1.15, 0.45), q.moveTo(-1.15, 0.45), q.lineTo(1.15, -0.35));
  else if (k === 'grave') (q.moveTo(0, -0.62), q.lineTo(0, 0.6), q.moveTo(-0.36, -0.2), q.lineTo(0.36, -0.2));
  else if (k === 'chest') (q.moveTo(-1, -0.1), q.lineTo(1, -0.1), q.moveTo(0, -0.1), q.lineTo(0, 0.4));
  else if (k === 'task') (q.moveTo(0, -0.42), q.lineTo(0, 0.42));
  else if (k === 'coffin') (q.moveTo(0, -0.7), q.lineTo(0, 0.6), q.moveTo(-0.3, -0.35), q.lineTo(0.3, -0.35));
  q.stroke();
  q.restore();
}
/** Where the errand leads: a ring of short strokes round the way to it. */
export function ring(q: Q, x: number, y: number, r: number) {
  q.lineCap = 'butt';
  for (const [c, w] of [
    [DARK, 5],
    [INK.task, 2.4],
  ] as const) {
    q.strokeStyle = c;
    q.lineWidth = w;
    for (let i = 0; i < 8; i++) {
      q.beginPath();
      q.arc(x, y, r, i * 0.7854 + 0.12, i * 0.7854 + 0.62);
      q.stroke();
    }
  }
}

/** The way from one place to another along the road, as the places one goes through, the last included. Nothing if there is none that anybody talks about. */
export function road(from: string, to: string): string[] {
  if (from === to) return [];
  const was: Record<string, string> = { [from]: '' },
    todo = [from];
  for (let at = todo.shift(); at; at = todo.shift()) {
    const z = ZONES[at];
    for (const n of [z?.next, z?.prev, z?.side]) {
      if (!n || n in was || !ZONES[n]) continue;
      was[n] = at;
      if (n !== to) todo.push(n);
      else {
        const l = [n];
        while (was[l[0]] !== from) l.unshift(was[l[0]]);
        return l;
      }
    }
  }
  return [];
}

/** Ground that has been walked on, one print to every few steps. Kept only while the place itself is. */
export class Prints {
  private by = new WeakMap<object, { x: number; y: number; a: number }[]>();
  of(level: object) {
    return this.by.get(level) ?? [];
  }
  step(level: object, x: number, y: number) {
    let l = this.by.get(level);
    if (!l) this.by.set(level, (l = []));
    const p = l[l.length - 1];
    if (p && Math.hypot(p.x - x, p.y - y) < 2) return;
    // somebody going back the way they came leaves no second row
    if (l.some(q => Math.hypot(q.x - x, q.y - y) < 1.5)) return;
    l.push({ x, y, a: p && Math.hypot(p.x - x, p.y - y) < 6 ? Math.atan2(y - p.y, x - p.x) : 0 });
    if (l.length > 900) l.splice(0, 100);
  }
}
