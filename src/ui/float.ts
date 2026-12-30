import type { App } from '../app';
import type { GameEvent, Unit } from '../sim/types';
import type { Item } from '../sim/loot';
import { clamp } from '../core/math';
import { QUALITY } from '../data/items';
import { NPCS, NpcId } from '../data/quests';
import { Fig, lean, pile } from './pile';
import { choose, corner, covers, lay, type Off, type Patch, type Tag } from './labels';

/** Everything written on top of the world: damage, names, loot labels, speech. One canvas, drawn once a frame. */
interface Num {
  x: number;
  y: number;
  z: number;
  dx: number;
  t: number;
  life: number;
  s: string;
  c: string;
  size: number;
  crit: boolean;
  u: number;
  v: number;
  dot: boolean;
  /** Not a figure but a word, as it was before anything was counted. */
  word?: string;
  many: number;
  /** How far the others have pushed it up. */
  up?: number;
}
interface Label {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Ground that is about to hurt. */
interface Danger {
  x: number;
  y: number;
  r: number;
  end: number;
}
interface Bark {
  u: number;
  x: number;
  y: number;
  who: string;
  s: string;
  t: number;
  life: number;
  boss: boolean;
  /** How far down a boss's line has had to stand. It does not climb again while it is being said. */
  down?: number;
}
const NUMC: Record<string, string> = {
  phys: '#efe6d2',
  fire: '#ffa45c',
  cold: '#9ed4ff',
  light: '#d2bcff',
  pois: '#b4dc6a',
  rad: '#ffe07a',
};
/** What a blow came to when it did not simply land: the word, its colour, its size, and how long before it is worth saying again of the same body. */
const SAY: Record<string, [string, string, number, number]> = {
  evade: ['Evaded', '#cfc6b0', 17, 0.4],
  block: ['Blocked', '#d9b04a', 17, 0.4],
  miss: ['Missed', '#ded7c8', 17, 0.8],
  slip: ['Sidestepped', '#d6e4ea', 17, 0.8],
  immune: ['Immune', '#d3dae4', 17, 1.6],
  broken: ['Interrupted', '#f2dcae', 17, 0.6],
};
const ELEM: Record<string, string> = {
  phys: 'plain blows',
  fire: 'fire',
  cold: 'cold',
  light: 'lightning',
  pois: 'poison',
  rad: 'radiance',
};
const HEAD = '"Grenze Gotisch", "IM Fell English", serif';
const TEXT = '"IM Fell English", Georgia, serif';

export class Float {
  cv: HTMLCanvasElement;
  private q: CanvasRenderingContext2D;
  private nums: Num[] = [];
  private barks: Bark[] = [];
  private labels: Label[] = [];
  private glyphs = new Map<string, { c: HTMLCanvasElement; w: number; h: number }>();
  private dpr = 1;
  private W = 1;
  private H = 1;
  private clock = 0;
  private told = new Map<string, number>();
  /** Every name on the ground: a key held down, a button for thumbs that stays in, or a pad's right stick. */
  showAll = false;
  kept = false;
  private tilt = 0;
  get all() {
    return this.showAll || this.kept || this.tilt > 0;
  }
  /** Gear in sight whose name is not up. */
  unsaid = 0;
  /** What a pad has picked out of the names. */
  focus = -1;
  private aimed = 0;
  private danger: Danger[] = [];
  private stand = new Map<number, Off>();
  private drawn = new Map<number, Off>();
  private wide = new Map<number, { s: string; w: number }>();
  private rects: DOMRect[] = [];
  private rectT = 0;
  private asked = '';

  constructor(private app: App) {
    this.cv = document.createElement('canvas');
    this.cv.id = 'float';
    this.q = this.cv.getContext('2d')!;
  }
  resize(w: number, h: number, dpr: number) {
    this.dpr = Math.min(2, dpr);
    this.W = w;
    this.H = h;
    this.cv.width = Math.round(w * this.dpr);
    this.cv.height = Math.round(h * this.dpr);
    this.glyphs.clear();
  }
  reset() {
    this.nums.length = 0;
    this.barks.length = 0;
    this.labels.length = 0;
    this.danger.length = 0;
    this.stand.clear();
    this.drawn.clear();
    this.wide.clear();
    this.kept = false;
    this.focus = -1;
    this.unsaid = this.tilt = 0;
  }
  private font(size: number, head = false, weight = 400) {
    const plain = this.app.set.plain;
    return `${weight} ${size}px ${plain ? 'Georgia, "Times New Roman", serif' : head ? HEAD : TEXT}`;
  }
  /** Outlined text is slow to draw, so each string is drawn once and kept. */
  private word(s: string, size: number, color: string, head = false, weight = 400) {
    const key = `${s}|${size}|${color}|${head ? 1 : 0}|${weight}|${this.app.set.plain ? 1 : 0}`;
    let g = this.glyphs.get(key);
    if (g) return g;
    if (this.glyphs.size > 500) this.glyphs.clear();
    const c = document.createElement('canvas');
    const q = c.getContext('2d')!;
    q.font = this.font(size, head, weight);
    const w = Math.ceil(q.measureText(s).width) + 10;
    const h = Math.ceil(size * 1.45) + 6;
    c.width = Math.ceil(w * this.dpr);
    c.height = Math.ceil(h * this.dpr);
    q.scale(this.dpr, this.dpr);
    q.font = this.font(size, head, weight);
    q.textBaseline = 'middle';
    q.lineJoin = 'round';
    q.strokeStyle = 'rgba(8,6,6,.92)';
    q.lineWidth = Math.max(3, size * 0.2);
    q.strokeText(s, 5, h / 2);
    q.fillStyle = color;
    q.fillText(s, 5, h / 2);
    this.glyphs.set(key, (g = { c, w, h }));
    return g;
  }

  // ------------------------------------------------------------ events
  event(e: GameEvent) {
    const g = this.app.g!;
    if (e.t === 'warn') this.danger.push({ x: e.x, y: e.y, r: e.r, end: g.w.time + e.dur });
    else if (e.t === 'warnLine')
      for (let k = 0, r = Math.max(0.6, e.w ?? 1); k <= e.len; k += r)
        this.danger.push({ x: e.x + Math.sin(e.a) * k, y: e.y + Math.cos(e.a) * k, r, end: g.w.time + e.dur });
    else if (e.t === 'hit') this.hit(e, g.u);
    else if (e.t in SAY) this.said(e);
    else if (e.t === 'heal' && e.u === g.u.id && e.v >= g.u.maxHp * 0.02)
      this.words(e.u, '+' + Math.round(e.v), '#8fd070');
    else if (e.t === 'text')
      this.nums.push({
        x: e.x,
        y: e.y,
        z: 2,
        dx: 0,
        t: 0,
        life: 1.6,
        s: e.s,
        c: e.c ?? '#ffe0a0',
        size: 19,
        crit: false,
        u: -1,
        v: 0,
        dot: false,
        many: 1,
      });
    else if (e.t === 'winded') this.words(g.u.id, 'Out of breath', '#d8b45a');
    else if (e.t === 'conj')
      this.nums.push({
        x: e.x,
        y: e.y,
        z: 2.2,
        dx: 0,
        t: 0,
        life: 1.1,
        s: e.k === 'scald' ? 'Scald' : e.k === 'shatter' ? 'Shatter' : 'Flash',
        c: e.k === 'scald' ? '#ffd0a0' : e.k === 'shatter' ? '#bfe6ff' : '#e2c8ff',
        size: 22,
        crit: true,
        u: -1,
        v: 0,
        dot: false,
        many: 1,
      });
    else if (e.t === 'bark') {
      const q = e.u != null ? g.w.get(e.u) : undefined;
      this.barks = this.barks.filter(b => b.who !== e.who).slice(-3);
      this.barks.push({
        u: e.u ?? -1,
        x: q?.x ?? e.x ?? g.u.x,
        y: q?.y ?? e.y ?? g.u.y,
        who: e.who,
        s: e.s,
        t: 0,
        life: 2.4 + e.s.length * 0.055,
        boss: !!q?.boss,
      });
    }
  }
  /** What became of a blow, over whoever it was meant for. Only the hero's own quarrels: what two others do to each other is their business. */
  private said(e: GameEvent) {
    const g = this.app.g!,
      me = g.u.id;
    const src = e.src !== undefined ? g.w.get(e.src) : undefined;
    if (e.u !== me && src && src.id !== me && src.owner?.id !== me) return;
    const [s, c, size, gap] = SAY[e.t];
    if (e.t === 'broken') {
      if (e.u === me) return this.words(me, e.self ? 'Broken off' : s, c, size, 0.4);
      // every blow stops some poor soul from scratching. It is said of those that had something in hand
      if (!e.big || g.w.get(e.u)?.team !== 1) return;
    }
    this.words(e.u, e.t === 'immune' ? (e.e ? `Immune to ${ELEM[e.e] ?? e.e}` : 'No effect') : s, c, size, gap);
  }
  private words(u: number, s: string, c: string, size = 17, gap = 0.4) {
    const q = this.app.g!.w.get(u) ?? (this.app.g!.u.id === u ? this.app.g!.u : undefined);
    if (!q || (!this.app.set.numbers && u !== this.app.g!.u.id)) return;
    const key = u + s;
    if (this.clock - (this.told.get(key) ?? -9) < gap) return;
    if (this.told.size > 200) this.told.clear();
    this.told.set(key, this.clock);
    // the same thing happening to a crowd is said once, with a number
    const o =
      u === this.app.g!.u.id
        ? undefined
        : this.nums.find(
            n => n.word === s && n.u !== this.app.g!.u.id && n.t < 0.5 && Math.hypot(n.x - q.x, n.y - q.y) < 3.2,
          );
    if (o) {
      o.s = `${s} \u00d7${++o.many}`;
      return;
    }
    // two things said of one body stand one above the other
    const z = 2.1 + 0.42 * this.nums.filter(n => n.u === u && n.word && n.t < 0.45).length;
    this.nums.push({
      x: q.x,
      y: q.y,
      z,
      dx: 0,
      t: 0,
      life: 0.95,
      s,
      c,
      size,
      crit: false,
      u,
      v: 0,
      dot: false,
      word: s,
      many: 1,
    });
  }
  private ours(id: number | undefined) {
    const g = this.app.g!,
      s = g.w.get(id);
    return !!s && (s === g.u || s.owner === g.u);
  }
  private hit(e: GameEvent, me: Unit) {
    if (!this.app.set.numbers || !(e.d >= 0.5)) return;
    const mine = e.u === me.id;
    // small hits on the same body within a moment add up into one figure
    const o = this.nums.find(
      n => n.u === e.u && n.v > 0 && n.dot === !!e.dot && n.t < (e.dot ? 0.6 : 0.2) && !n.crit && !e.crit && !e.dead,
    );
    if (e.crush && !mine) this.words(e.u, 'Crushed', '#d8a070');
    // how much of it was turned aside is a thing to know about them, not about each blow
    if (e.res >= 40 && !e.dot && (mine || this.ours(e.src))) this.words(e.u, 'Resisted', '#d3dae4', 16, 2.5);
    if (o) {
      o.v += e.d;
      o.s = (mine ? '\u2212' : '') + Math.max(1, Math.round(o.v));
      return;
    }
    if (this.nums.length > 60) this.nums.shift();
    const big = clamp(e.d / Math.max(12, me.maxHp * 0.6), 0, 1);
    const size = Math.round(((mine ? 17 : 18) + big * 8) * (e.crit || e.dead ? 1.45 : e.dot ? 0.78 : 1));
    const P = this.app.stage.ppu,
      wide = size * 0.5 * (String(Math.round(e.d)).length + (mine ? 1 : 0));
    const near = this.nums
      .filter(n => !n.word && n.t < 0.4 && Math.abs(n.y - e.y) < 1.5 && Math.abs(n.x - e.x) < 2.5)
      .map(n => ({ x: n.x * P + n.dx, w: n.size * 0.5 * n.s.length }));
    this.nums.push({
      x: e.x,
      y: e.y,
      z: 1.55,
      dx: lean(e.x * P, wide, near, Math.random()) + (Math.random() - 0.5) * 8,
      t: 0,
      life: e.dot ? 0.75 : e.crit || e.dead ? 1.15 : 0.85,
      s: (mine ? '\u2212' : '') + Math.max(1, Math.round(e.d)),
      c: mine ? '#ff6a52' : e.dead ? '#ffd24a' : (NUMC[e.e] ?? NUMC.phys),
      size,
      crit: !!(e.crit || e.dead),
      u: e.u,
      v: e.d,
      dot: !!e.dot,
      many: 1,
    });
  }

  /** The loot label under a point, if any. With some slack it is the nearest of those within reach of a thumb. */
  at(x: number, y: number, slack = 0): number | null {
    let id: number | null = null,
      best = slack + 0.01;
    for (const l of this.labels) {
      const d = Math.max(l.x - x, x - l.x - l.w, l.y - y, y - l.y - l.h);
      if (d < 0) return l.id;
      if (d < best) {
        best = d;
        id = l.id;
      }
    }
    return id;
  }
  /** Where the name of something on the ground stands, if it is up. */
  box(id: number): Label | null {
    return this.labels.find(l => l.id === id) ?? null;
  }
  /** A pad's right stick: it brings up every name, and goes from one to the next that way. */
  steer(x: number, y: number) {
    const m = Math.hypot(x, y),
      g = this.app.g!;
    if (m < 0.4) {
      this.aimed = 0;
      return;
    }
    this.tilt = 2.6;
    if (this.aimed > 0 || !this.labels.length) return;
    this.aimed = 0.3;
    const from = this.box(this.focus),
      p = this.app.stage.toScreen(g.u.x, g.u.y, 0.35);
    const cx = from ? from.x + from.w / 2 : p.x,
      cy = from ? from.y + from.h / 2 : p.y;
    let best = 1e9;
    for (const l of this.labels) {
      if (l.id === this.focus) continue;
      const dx = l.x + l.w / 2 - cx,
        dy = l.y + l.h / 2 - cy,
        d = Math.hypot(dx, dy) || 1,
        k = (dx * x + dy * y) / (d * m);
      if (k > 0.35 && d / k < best) {
        best = d / k;
        this.focus = l.id;
      }
    }
    if (best > 1e8 && !from)
      this.focus = this.labels.reduce((a, l) =>
        Math.hypot(l.x + l.w / 2 - cx, l.y - cy) < Math.hypot(a.x + a.w / 2 - cx, a.y - cy) ? l : a,
      ).id;
  }
  /** Go and get what the stick has picked out. */
  take(): boolean {
    const g = this.app.g!;
    if (this.tilt <= 0 || !this.box(this.focus)) return false;
    g.ctl.i.thing = { k: 'item', id: this.focus };
    g.ctl.i.goto = null;
    this.tilt = 0;
    return true;
  }

  // ------------------------------------------------------------ drawing
  draw(dt: number) {
    const q = this.q;
    const app = this.app;
    const g = app.g;
    q.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    q.clearRect(0, 0, this.W, this.H);
    this.labels.length = 0;
    if (!g) return;
    const st = app.stage;
    const w = g.w;
    const calm = app.set.calm;
    this.clock += dt;
    this.bars(q, g.u);
    this.people(q);
    this.loot(q, dt);
    // damage
    const figs: Fig[] = [],
      drawn: { n: Num; i: ReturnType<Float['word']>; pop: number; k: number }[] = [];
    for (const n of this.nums) {
      n.t += dt;
      const p = st.toScreen(n.x, n.y, n.z);
      if (!p.ok) continue;
      const k = n.t / n.life;
      if (k >= 1) continue;
      const pop = calm ? 1 : n.crit ? 1 + 0.7 * Math.exp(-n.t * 14) : 1 + 0.25 * Math.exp(-n.t * 18);
      const i = this.word(n.s, n.size, n.c, true, n.crit ? 700 : 500);
      // calm: it comes up where it happened and fades there
      const y = p.y - (calm ? 10 : 62 * (1 - Math.pow(1 - k, 2.2)) * (n.dot || n.word ? 0.55 : 1));
      drawn.push({ n, i, pop, k });
      // the picture of a word has air around it, and that may overlap
      figs.push({
        x: p.x + n.dx * (calm ? 1 : Math.min(1, k * 4)),
        y,
        w: i.w - 9,
        h: n.size * 0.92,
        t: n.t,
        up: n.up ?? 0,
      });
    }
    pile(figs, dt, calm);
    drawn.forEach(({ n, i, pop, k }, j) => {
      const f = figs[j];
      n.up = f.up;
      // at the top of a tall heap they have been read, or never will be
      if (f.up > 96) n.t += dt * 2;
      q.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      q.drawImage(i.c, f.x - (i.w * pop) / 2, f.y - f.up - (i.h * pop) / 2, i.w * pop, i.h * pop);
    });
    this.nums = this.nums.filter(n => n.t < n.life);
    q.globalAlpha = 1;
    // speech: whole lines on a narrow screen too, under the map and the errand, and nobody on top of anybody else
    const half = Math.min(170, (this.W - 40) / 2) + 8;
    let above: { x: number; y: number } | null = null;
    for (const b of this.barks) {
      b.t += dt;
      const u = w.get(b.u);
      if (u) {
        b.x = u.x;
        b.y = u.y;
      }
      const p = st.toScreen(b.x, b.y, 2.5 * (u?.scale ?? 1));
      const a = Math.min(1, b.t * 4, (b.life - b.t) * 3);
      if (a <= 0) continue;
      if (b.boss) {
        // a boss is heard from the top of the screen, wherever it is standing, and under its own name
        const [x, y] = app.ui.hud.stageLeft();
        b.down = Math.max(b.down ?? 0, y);
        this.speech(q, x, b.down, b.who, b.s.slice(0, Math.ceil(b.t * 42)), b.s, a, true);
        continue;
      }
      const x = clamp(p.x, half, this.W - half);
      let y = clamp(p.y, this.W < 600 ? 190 : 90, this.H - 240);
      if (above && Math.abs(x - above.x) < half * 2 && Math.abs(y - above.y) < 78) y = above.y + 78;
      above = { x, y };
      this.speech(q, x, y, b.who, b.s.slice(0, Math.ceil(b.t * 42)), b.s, a);
    }
    this.barks = this.barks.filter(b => b.t < b.life);
  }

  private speech(
    q: CanvasRenderingContext2D,
    x: number,
    y: number,
    who: string,
    s: string,
    full: string,
    a: number,
    down = false,
  ) {
    q.save();
    q.globalAlpha = a;
    q.font = this.font(19);
    q.textAlign = 'center';
    q.textBaseline = 'alphabetic';
    const max = Math.min(340, this.W - 40, down ? 2 * Math.min(x, this.W - x) - 20 : 340);
    const lines: string[] = [''];
    for (const wd of full.split(' ')) {
      const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + wd : wd;
      if (q.measureText(t).width > max) lines.push(wd);
      else lines[lines.length - 1] = t;
    }
    let left = s.length;
    q.shadowColor = '#000';
    q.shadowBlur = 8;
    q.fillStyle = '#f3e7c8';
    const y0 = down ? y + 44 : y - lines.length * 23;
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, left));
      left -= l.length + 1;
      q.fillText(part, x, y0 + i * 23);
      q.fillText(part, x, y0 + i * 23);
    });
    q.font = this.font(14, true, 600);
    q.fillStyle = '#c79a45';
    q.fillText(who, x, y0 - 24);
    q.restore();
  }

  private bars(q: CanvasRenderingContext2D, me: Unit) {
    const st = this.app.stage;
    const w = this.app.g!.w;
    const hv = st.hover?.k === 'unit' ? st.hover.id : -1;
    for (const u of w.active) {
      if (u.dead || u === me || u.kind === 'npc' || u.kind === 'dummy' || u.boss || u.data.buried || u.data.dormant)
        continue;
      const f = u.hp / u.maxHp;
      const ally = u.team === 0;
      if (f >= 0.999 && u.id !== hv && !(ally && u.data.hire)) continue;
      if (ally && f >= 0.999) continue;
      const v = st.views.get(u.id);
      const p = st.toScreen(u.x, u.y, (v ? v.height : 1.9) * (u.scale || 1) + 0.15);
      if (!p.ok) continue;
      const wd = u.rank ? 54 : 36;
      const ht = u.rank ? 5 : 4;
      const x = Math.round(p.x - wd / 2);
      const y = Math.round(p.y - 8);
      q.fillStyle = '#080707';
      q.fillRect(x - 2, y - 2, wd + 4, ht + 4);
      q.fillStyle = '#5a5044';
      q.fillRect(x - 1, y - 1, wd + 2, ht + 2);
      q.fillStyle = '#0d0a09';
      q.fillRect(x, y, wd, ht);
      q.fillStyle = ally ? '#5f7f42' : u.rank === 3 ? '#a8692a' : u.rank ? '#ab8a38' : '#86181a';
      q.fillRect(x, y, Math.max(1, Math.round(wd * clamp(f, 0, 1))), ht);
      q.fillStyle = 'rgba(255,255,255,.18)';
      q.fillRect(x, y, Math.max(1, Math.round(wd * clamp(f, 0, 1))), 1);
    }
  }

  private people(q: CanvasRenderingContext2D) {
    const app = this.app;
    const g = app.g!;
    const st = app.stage;
    const hv = st.hover;
    const t = st.time;
    for (const u of g.w.units) {
      if (u.kind !== 'npc') continue;
      const p = st.toScreen(u.x, u.y, 2.25 * (u.scale || 1));
      if (!p.ok) continue;
      const id = u.def as NpcId;
      const d = Math.hypot(u.x - g.u.x, u.y - g.u.y);
      const near = !app.ui.hud.titled && (d < 4.5 || (hv?.k === 'npc' && hv.id === u.id));
      if (near && NPCS[id]) {
        const n = this.word(NPCS[id].name, 17, '#efe2c2');
        q.drawImage(n.c, p.x - n.w / 2, app.ui.hud.below(p.x - n.w / 2, p.y - n.h / 2 - 2, n.w, n.h), n.w, n.h);
      }
      const m = NPCS[id] ? g.mark(id) : '';
      if (m) {
        const i = this.word(m, 34, m === '?' ? '#ffd257' : '#f0b03c', true, 700);
        const top = p.y - i.h / 2 - (near ? 30 : 12);
        q.drawImage(
          i.c,
          p.x - i.w / 2,
          app.ui.hud.below(p.x - i.w / 2, top, i.w, i.h) + Math.sin(t * 2.4 + u.id) * 2.5,
          i.w,
          i.h,
        );
      }
    }
    // the name of whatever is pointed at
    if (hv?.k === 'obj' || hv?.k === 'exit') {
      const o = hv.k === 'obj' ? g.w.objs.find(b => b.id === hv.id) : null;
      const ex = hv.k === 'exit' ? g.w.level.exits[hv.id] : null;
      const s = o ? o.name : ex ? ex.label : '';
      const x = o?.x ?? ex?.x;
      const y = o?.y ?? ex?.y;
      if (s && x !== undefined && y !== undefined) {
        const p = st.toScreen(x, y, o ? 1.7 : 2.4);
        const n = this.word(s, 18, '#efe2c2');
        const l = clamp(p.x - n.w / 2, 4, this.W - n.w - 4);
        q.drawImage(n.c, l, app.ui.hud.below(l, p.y - n.h / 2, n.w, n.h), n.w, n.h);
      }
    }
  }

  /** Furniture that names keep clear of. */
  private furniture(): DOMRect[] {
    const now = performance.now(),
      hud = this.app.ui.hud,
      root = hud.root,
      says =
        (hud.hint.hidden ? '' : hud.hint.textContent!) +
        (hud.use.hidden ? '' : hud.use.textContent!) +
        this.app.ui.look.pinned;
    // (the offer to take something comes and goes with every step)
    if (now > this.rectT || says !== this.asked) {
      this.rectT = now + 500;
      this.asked = says;
      this.rects = [
        hud.menu,
        this.app.ui.map.box,
        hud.bar,
        hud.hint,
        hud.use,
        hud.life.el,
        hud.mana.el,
        ...root.querySelectorAll<HTMLElement>('#cluster, #belt, #stick, #track > *'),
        ...this.app.ui.root.querySelectorAll<HTMLElement>('#gather, #look, #names'),
      ]
        .map(e => e.getBoundingClientRect())
        .filter(r => r.width > 0);
    }
    return this.rects;
  }
  /** Warnings on the ground, as they look on the screen: whatever is written must not hide them. */
  private patches(): Patch[] {
    const st = this.app.stage,
      w = this.app.g!.w,
      out: Patch[] = [];
    this.danger = this.danger.filter(d => d.end > w.time);
    const put = (x: number, y: number, r: number) => {
      const p = st.toScreen(x, y, 0);
      if (!p.ok) return;
      let rx = 1,
        ry = 1;
      for (let i = 0; i < 8; i++) {
        const q = st.toScreen(x + Math.cos((i * Math.PI) / 4) * r, y + Math.sin((i * Math.PI) / 4) * r, 0);
        rx = Math.max(rx, Math.abs(q.x - p.x));
        ry = Math.max(ry, Math.abs(q.y - p.y));
      }
      out.push({ x: p.x, y: p.y, rx, ry });
    };
    for (const d of this.danger) put(d.x, d.y, d.r);
    for (const z of w.zones) if (z.team === 1 && !z.dead) put(z.x, z.y, z.r);
    return out;
  }

  private loot(q: CanvasRenderingContext2D, dt: number) {
    const app = this.app;
    const g = app.g!;
    const st = app.stage;
    this.tilt = Math.max(0, this.tilt - dt);
    this.aimed = Math.max(0, this.aimed - dt);
    if (this.tilt <= 0) this.focus = -1;
    const all = this.all,
      say = all || app.set.labels === 'always';
    const hv =
      this.focus >= 0
        ? this.focus
        : app.ui.look.pinned >= 0
          ? app.ui.look.pinned
          : st.hover?.k === 'item'
            ? st.hover.id
            : -1;
    const thumb = app.input.touch;
    // on a phone the button above the shelf has the name of the nearest thing already, and there is no room to say it twice
    const at = thumb && !all ? g.nearestThing(2.2) : null,
      told = at?.k === 'item' ? at.id : -1;
    interface Found extends Tag {
      d: number;
      s: string;
      c: string;
      size: number;
    }
    const near: Found[] = [],
      quiet: Found[] = [];
    for (const it of g.w.items) {
      if (it.t < 0.45) continue;
      const d = (it.x - g.u.x) ** 2 + (it.y - g.u.y) ** 2;
      if (d > 170) continue;
      const i = it.item as Item | undefined;
      const rare = i ? (i.relic ? 5 : i.q === 5 ? 3 : i.q) : -1;
      const p = st.toScreen(it.x, it.y, 0.2);
      if (!p.ok) continue;
      const s = i ? i.name : it.orb ? (it.orb === 'life' ? 'Red phial' : 'Blue phial') : `${it.gold} gold`;
      const c = i
        ? i.relic
          ? '#c99ae0'
          : QUALITY[i.q].color
        : it.orb
          ? it.orb === 'life'
            ? '#e07a6a'
            : '#7aa4e8'
          : '#d8b45a';
      const size = (i && rare > 0 ? 17 : 15) + (thumb ? 1 : 0),
        key = s + size + app.set.plain;
      let m = this.wide.get(it.id);
      if (m?.s !== key) {
        q.font = this.font(size);
        this.wide.set(it.id, (m = { s: key, w: Math.ceil(q.measureText(s).width) + 14 }));
      }
      const f: Found = { id: it.id, ax: p.x, ay: p.y, w: m.w, h: size + (thumb ? 14 : 7), rare, d, s, c, size };
      // the spoils can wait until the boss is down, and what is plain until somebody asks
      const wait = g.boss && !g.boss.dead && !it.orb && d > 9;
      if (it.id === hv || all || (!wait && it.id !== told && (say || rare >= 3))) near.push(f);
      else quiet.push(f);
    }
    // more than can be read at a glance is no use to anybody: the best of it is written out, and the rest is marked
    const up = choose(near, all ? 60 : this.W < 640 || this.H < 460 ? 7 : 12, this.stand);
    if (hv >= 0) up.add(hv);
    const shown = near.filter(f => up.has(f.id));
    quiet.push(...near.filter(f => !up.has(f.id)));
    const patches = this.patches(),
      rects = this.furniture(),
      roof = Math.max(168, this.H * 0.24) + 24;
    const shut = (x: number, y: number, w: number, h: number) =>
      x < 2 ||
      y < 2 ||
      x + w > this.W - 2 ||
      y + h > this.H - 2 ||
      rects.some(r => x < r.right + 2 && x + w > r.left - 2 && y < r.bottom + 2 && y + h > r.top - 2) ||
      // nor under the boss's name and what it is saying
      (!!g.boss && y < roof && x + w > this.W / 2 - 310 && x < this.W / 2 + 310) ||
      patches.some(p => covers(p, x, y, w, h));
    const was = this.stand;
    this.stand = lay(shown, was, shut, hv);
    const k = app.set.calm ? 1 : 1 - Math.exp(-dt * 16),
      now = new Map<number, Off>();
    this.unsaid = 0;
    q.lineWidth = 1;
    for (const f of [...quiet, ...shown.filter(f => !this.stand.has(f.id))]) {
      if (f.rare < 0) continue;
      this.unsaid++;
      this.speck(q, f.ax, f.ay, f.c);
    }
    const L: { f: Found; x: number; y: number; hot: boolean }[] = [];
    for (const f of shown) {
      const to = this.stand.get(f.id);
      if (!to) continue;
      const o = this.drawn.get(f.id) ?? to,
        at = { dx: o.dx + (to.dx - o.dx) * k, dy: o.dy + (to.dy - o.dy) * k };
      now.set(f.id, at);
      L.push({ f, ...corner(f, at), hot: f.id === hv });
    }
    this.drawn = now;
    // a name that had to stand aside is tied to its own thing
    for (const { f, x, y } of L) {
      if (Math.abs(y + f.h + 4 - f.ay) < f.h * 1.3 && Math.abs(x + f.w / 2 - f.ax) < 4) continue;
      const ty = y > f.ay ? y : y + f.h;
      this.speck(q, f.ax, f.ay, f.c);
      q.globalAlpha = 0.75;
      q.strokeStyle = f.c;
      q.beginPath();
      q.moveTo(f.ax, f.ay);
      q.lineTo(clamp(f.ax, x + 6, x + f.w - 6), ty);
      q.stroke();
      q.globalAlpha = 1;
    }
    q.textBaseline = 'middle';
    q.textAlign = 'center';
    for (const { f, x, y, hot } of L) {
      const X = Math.round(x),
        Y = Math.round(y);
      q.fillStyle = hot ? 'rgba(58,40,20,.96)' : 'rgba(12,9,8,.8)';
      q.fillRect(X, Y, f.w, f.h);
      if (f.rare >= 3 || hot) {
        q.strokeStyle = f.c;
        q.strokeRect(X + 0.5, Y + 0.5, f.w - 1, f.h - 1);
      }
      q.font = this.font(f.size);
      q.fillStyle = hot ? '#fff4d8' : f.c;
      q.fillText(f.s, X + f.w / 2, Y + f.h / 2 + 1);
      this.labels.push({ id: f.id, x, y, w: f.w, h: f.h });
    }
    if (this.wide.size > 400) this.wide.clear();
  }
  /** Something lies here, and its name is not up. */
  private speck(q: CanvasRenderingContext2D, x: number, y: number, c: string) {
    q.beginPath();
    q.moveTo(x, y - 5);
    q.lineTo(x + 4.5, y);
    q.lineTo(x, y + 5);
    q.lineTo(x - 4.5, y);
    q.closePath();
    q.strokeStyle = 'rgba(8,6,6,.9)';
    q.lineWidth = 3;
    q.stroke();
    q.lineWidth = 1;
    q.fillStyle = c;
    q.fill();
  }
}
