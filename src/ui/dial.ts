import { clamp } from '../core/math';
import { fill, h, num, put } from './dom';

/** Under this much of it, life is low; it has to come back to half before that is worth saying again. */
export const LOW = 0.3;
const TAU = Math.PI * 2;
/** Marks round the window: three to each of the eight hours. */
const MARKS = 24;
/** Where the ground begins, where the sun stands at its height and the moon always, and how large they are. In hundredths of the window. */
const GROUND = 61,
  NOON = 34,
  SUN = 18,
  MOON = 22;

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join()})`;

/** The churchyard in front of it: a mound in the middle, a few stones, and the spade somebody left. */
const yard = () => {
  const p = new Path2D(`M-2 102V66Q14 60 30 63Q50 54 70 63Q86 60 102 66V102Z`);
  p.addPath(
    new Path2D(
      'M12 66V54Q12 49.5 16 49.5Q20 49.5 20 54V66Z M23 66L24.6 55Q25.4 52 28.4 52.6Q31.2 53.2 30.7 56.4L29.4 66Z',
    ),
  );
  p.addPath(
    new Path2D(
      'M85 66V52L87.5 48.5L90 52V66Z M72.6 65L70.6 47.4L67.9 47.7L67.7 45.9L74.8 45.1L75 46.9L72.3 47.2L74.3 65Z',
    ),
  );
  return p;
};

/** The dark places on the moon. */
const seas = () => {
  const p = new Path2D();
  for (const [x, y, r] of [
    [43, 27, 4.6],
    [55, 24, 3],
    [36, 38, 3.4],
    [51, 41, 5.4],
    [62, 34, 3.8],
    [44, 49, 2.6],
  ]) {
    p.moveTo(x + r, y);
    p.arc(x, y, r, 0, TAU);
  }
  return p;
};

export interface Weather {
  shield?: number;
  poison?: boolean;
  calm?: boolean;
  dead?: boolean;
}

/**
 * The two gauges, each a round window in a wayside shrine. Life is the sun, and it goes down behind the graves as life is lost;
 * mana is the moon, and it wanes. The marks round the edge give the measure exactly, to an eye that sees no colours too.
 */
export class Dial {
  el: HTMLElement;
  globe: HTMLButtonElement;
  cv = h<HTMLCanvasElement>('canvas');
  text = h('span.amount');
  pips = h('span.pips');
  left = h('span.left');
  kbd = h('kbd');
  /** What is wrong, in a word; the colour of the sky alone would not tell everybody. */
  cry = h('span.cry');
  /** How much the page enlarges this window, so that it is drawn sharp. */
  scale = 1;
  private q = this.cv.getContext('2d')!;
  private ground = yard();
  private seas = seas();
  private lvl = 1;
  /** What has just been lost stays a moment as pale marks. */
  private ghost = 1;
  private wait = 0;
  private wide = 0;
  private last = '';
  private drawn = '';

  constructor(
    private kind: 'life' | 'mana',
    onclick: () => void,
  ) {
    this.globe = h<HTMLButtonElement>(
      'button.globe',
      { onclick, 'aria-label': kind === 'life' ? 'Life. Drink a red phial' : 'Mana. Drink a blue phial' },
      this.cv,
      this.text,
      this.cry,
    );
    this.el = h(
      'div.orb.' + kind,
      null,
      this.globe,
      h('i.seat'),
      h('span.supply', null, this.pips, h('b.nil', null, 'None'), this.kbd),
      this.left,
    );
  }

  update(dt: number, t: number, cur: number, max: number, phials: number, cap: number, cool: number, w: Weather = {}) {
    const f = clamp(cur / Math.max(1, max), 0, 1);
    this.lvl += (f - this.lvl) * Math.min(1, dt * 9);
    if (Math.abs(f - this.lvl) < 0.002) this.lvl = f;
    if (this.lvl >= this.ghost) {
      this.ghost = this.lvl;
      this.wait = 0.45;
    } else if ((this.wait -= dt) <= 0) this.ghost = Math.max(this.lvl, this.ghost - dt * 0.6);
    const n = num(Math.max(0, cur));
    put(this.text, 'text', n);
    put(this.text, '.long', n.length > 3);
    const s = `${phials}/${cap}/${cool > 0.02 ? 1 : 0}`;
    if (s !== this.last) {
      this.last = s;
      fill(
        this.pips,
        Array.from({ length: Math.max(cap, phials) }, (_, i) => h('i' + (i < phials ? '.on' : ''))),
      );
      this.left.textContent = String(phials);
      this.el.classList.toggle('cool', cool > 0.02);
      this.el.classList.toggle('dry', !phials);
    }
    // reading the width makes the browser lay the page out, so not in every picture
    if (!(this.wide > 0) || Math.floor(t * 2) !== Math.floor((t - dt) * 2)) this.wide = this.cv.clientWidth || 120;
    const px = Math.max(40, Math.round(this.wide * this.scale * Math.min(2, devicePixelRatio || 1)));
    const low = this.kind === 'life' && f < LOW && !w.dead;
    const beat = low && !w.calm ? 0.5 + 0.5 * Math.sin(t * 7) : low ? 0.6 : 0;
    // nothing is drawn again until something has moved; the sky by itself does so four times a second
    const key = `${px} ${Math.round(this.lvl * 600)} ${Math.round(this.ghost * 300)} ${Math.round(beat * 12)} ${Math.round((w.shield ?? 0) * 24)} ${w.poison ? 1 : 0} ${w.calm ? 0 : Math.floor(t * 4)}`;
    if (key === this.drawn) return;
    this.drawn = key;
    if (this.cv.width !== px) this.cv.width = this.cv.height = px;
    const q = this.q;
    q.setTransform(px / 100, 0, 0, px / 100, 0, 0);
    q.globalAlpha = 1;
    q.clearRect(0, 0, 100, 100);
    q.save();
    q.beginPath();
    q.arc(50, 50, 50, 0, TAU);
    q.clip();
    if (this.kind === 'life') this.day(q, w.calm ? 0 : t, beat, !!w.poison);
    else this.night(q, w.calm ? 0 : t);
    q.fillStyle = this.kind === 'life' ? '#0c0706' : '#06070c';
    q.fill(this.ground);
    // the window is set deep in the wood
    const rim = q.createRadialGradient(50, 53, 30, 50, 50, 50);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(0.62, 'rgba(0,0,0,.42)');
    rim.addColorStop(1, 'rgba(0,0,0,.9)');
    q.fillStyle = rim;
    q.fillRect(0, 0, 100, 100);
    if ((w.shield ?? 0) > 0) {
      q.strokeStyle = `rgba(255,226,150,${0.4 + 0.6 * Math.min(1, w.shield!)})`;
      q.lineWidth = 2.6;
      q.beginPath();
      q.arc(50, 50, 40, 0, TAU);
      q.stroke();
    }
    this.marks(q, low, beat);
    q.restore();
  }

  /** The sun, all points, going down into the ground it was buried in. */
  private day(q: CanvasRenderingContext2D, t: number, beat: number, poison: boolean) {
    const f = this.lvl,
      y = NOON + (1 - f) * (GROUND + SUN - NOON);
    const sky = q.createLinearGradient(0, 4, 0, GROUND + 4);
    sky.addColorStop(0, poison ? mix([10, 14, 7], [26, 36, 14], f) : mix([12, 6, 8], [58, 26, 20], f));
    sky.addColorStop(1, poison ? mix([34, 44, 12], [98, 116, 38], f) : mix([92 + beat * 70, 20, 10], [190, 92, 34], f));
    q.fillStyle = sky;
    q.fillRect(0, 0, 100, 100);
    const c0: RGB = poison ? [222, 238, 150] : [255, 226, 158],
      c1: RGB = poison ? [122, 150, 44] : [226, 92, 26],
      c2: RGB = poison ? [70, 96, 22] : [150, 22, 12];
    const glow = q.createRadialGradient(50, y, SUN * 0.7, 50, y, 40);
    glow.addColorStop(0, poison ? 'rgba(170,200,80,.55)' : `rgba(255,${Math.round(110 + 60 * f)},60,.6)`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = glow;
    q.fillRect(0, 0, 100, 100);
    q.fillStyle = mix(c2, c0, 0.25 + 0.6 * f);
    q.beginPath();
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU + t * 0.05,
        r = i % 2 ? SUN - 1 : i % 4 ? SUN + 5 : SUN + 8.5;
      q.lineTo(50 + Math.sin(a) * r, y - Math.cos(a) * r);
    }
    q.closePath();
    q.fill();
    const sun = q.createRadialGradient(46, y - 5, 1, 50, y, SUN);
    sun.addColorStop(0, mix(c1, c0, 0.35 + 0.65 * f));
    sun.addColorStop(0.7, mix(c2, c1, 0.4 + 0.6 * f));
    sun.addColorStop(1, mix(c2, c1, 0.2 + 0.5 * f));
    q.fillStyle = sun;
    q.strokeStyle = 'rgba(40,10,4,.75)';
    q.lineWidth = 1.2;
    q.beginPath();
    q.arc(50, y, SUN - 1.5, 0, TAU);
    q.fill();
    q.stroke();
  }

  /** The moon: as much of its face is lit as there is mana, to the pixel. */
  private night(q: CanvasRenderingContext2D, t: number) {
    const f = this.lvl;
    const sky = q.createLinearGradient(0, 4, 0, GROUND + 4);
    sky.addColorStop(0, mix([5, 7, 16], [13, 24, 60], f));
    sky.addColorStop(1, mix([12, 17, 32], [48, 80, 142], f));
    q.fillStyle = sky;
    q.fillRect(0, 0, 100, 100);
    q.fillStyle = '#dfe8ff';
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + 0.5,
        d = 27 + ((i * 7) % 11),
        x = 50 + Math.sin(a) * d * 1.05,
        y = NOON + Math.cos(a) * d * 0.8;
      q.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t * 0.5 + i * 1.9));
      q.fillRect(x, y, i % 3 ? 1.1 : 1.7, i % 3 ? 1.1 : 1.7);
    }
    q.globalAlpha = 1;
    const glow = q.createRadialGradient(50, NOON, MOON * 0.8, 50, NOON, 42);
    glow.addColorStop(0, `rgba(140,176,255,${0.12 + 0.4 * f})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = glow;
    q.fillRect(0, 0, 100, 100);
    // the whole of it, dark, so that one sees what is missing
    q.fillStyle = '#141c33';
    q.strokeStyle = 'rgba(150,176,230,.55)';
    q.lineWidth = 0.9;
    q.beginPath();
    q.arc(50, NOON, MOON, 0, TAU);
    q.fill();
    q.stroke();
    if (f <= 0.004) return;
    // lit on the left, as a moon on the wane is: half a circle, and the edge of the shadow is half an ellipse
    const k = 2 * f - 1;
    q.save();
    q.beginPath();
    q.arc(50, NOON, MOON, Math.PI / 2, Math.PI * 1.5);
    q.ellipse(50, NOON, MOON * Math.abs(k), MOON, 0, -Math.PI / 2, Math.PI / 2, k < 0);
    q.closePath();
    const face = q.createRadialGradient(43, NOON - 7, 2, 50, NOON, MOON + 3);
    face.addColorStop(0, '#fbfcff');
    face.addColorStop(0.6, '#cfdcf7');
    face.addColorStop(1, '#7f9cd6');
    q.fillStyle = face;
    q.fill();
    q.clip();
    q.fillStyle = 'rgba(82,106,160,.42)';
    q.fill(this.seas);
    q.restore();
  }

  /** The measure, clockwise from the top. What is gone while life is low turns to thorns. Marks of one colour are painted together. */
  private marks(q: CanvasRenderingContext2D, low: boolean, beat: number) {
    const life = this.kind === 'life',
      step = TAU / MARKS,
      gap = step * 0.17,
      up = TAU / 4;
    const bare = new Path2D(),
      lost = new Path2D(),
      hours = new Path2D(),
      rest = new Path2D(),
      thorns = new Path2D();
    for (let i = 0; i < MARKS; i++) {
      const have = clamp(this.lvl * MARKS - i, 0, 1),
        had = clamp(this.ghost * MARKS - i, 0, 1),
        hour = i % 3 === 0;
      const a0 = i * step + gap - up,
        long = step - 2 * gap;
      const mark = (to: Path2D, k: number) => {
        const r = hour ? 42.4 : 44.6,
          a1 = a0 + long * k;
        to.moveTo(50 + Math.cos(a0) * 48.2, 50 + Math.sin(a0) * 48.2);
        to.arc(50, 50, 48.2, a0, a1);
        to.arc(50, 50, r, a1, a0, true);
        to.closePath();
      };
      if (low && had <= 0) {
        const r = hour ? 36.5 : 40,
          m = a0 + long / 2;
        thorns.moveTo(50 + Math.cos(a0) * 48.5, 50 + Math.sin(a0) * 48.5);
        thorns.lineTo(50 + Math.cos(m) * r, 50 + Math.sin(m) * r);
        thorns.lineTo(50 + Math.cos(a0 + long) * 48.5, 50 + Math.sin(a0 + long) * 48.5);
        thorns.closePath();
        continue;
      }
      if (have < 1) mark(bare, 1);
      if (had > have) mark(lost, had);
      if (have > 0) mark(hour ? hours : rest, have);
    }
    q.fillStyle = 'rgba(210,200,190,.13)';
    q.fill(bare);
    if (this.ghost > this.lvl) {
      q.fillStyle = '#f6e6c8';
      q.fill(lost);
    }
    q.fillStyle = life ? (low ? '#ff7a4a' : '#e2a04c') : '#9cb9ee';
    q.fill(hours);
    q.fillStyle = life ? (low ? '#ff7a4a' : '#bd7d36') : '#6f8fcd';
    q.fill(rest);
    if (low) {
      q.fillStyle = `rgba(239,224,191,${0.62 + 0.38 * beat})`;
      q.fill(thorns);
    } else if (life) {
      // where it begins to be too little
      const a = LOW * TAU - up;
      q.strokeStyle = 'rgba(245,232,205,.9)';
      q.lineWidth = 1.5;
      q.beginPath();
      q.moveTo(50 + Math.cos(a) * 49, 50 + Math.sin(a) * 49);
      q.lineTo(50 + Math.cos(a) * 41, 50 + Math.sin(a) * 41);
      q.stroke();
    }
  }
}
