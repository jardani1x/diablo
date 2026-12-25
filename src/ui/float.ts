import type { App } from '../app';
import type { GameEvent, Unit } from '../sim/types';
import type { Item } from '../sim/loot';
import { clamp } from '../core/math';
import { QUALITY } from '../data/items';
import { NPCS, NpcId } from '../data/quests';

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
}
interface Label {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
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
}
const NUMC: Record<string, string> = { phys: '#efe6d2', fire: '#ffa45c', cold: '#9ed4ff', light: '#d2bcff', pois: '#b4dc6a', rad: '#ffe07a' };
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
  /** Alt held down. */
  showAll = false;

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
    if (e.t === 'hit') this.hit(e, g.u);
    else if (e.t === 'evade') this.words(e.u, 'Evaded', '#cfc6b0');
    else if (e.t === 'block') this.words(e.u, 'Blocked', '#d9b04a');
    else if (e.t === 'heal' && e.u === g.u.id && e.v >= g.u.maxHp * 0.02) this.words(e.u, '+' + Math.round(e.v), '#8fd070');
    else if (e.t === 'text') this.nums.push({ x: e.x, y: e.y, z: 2, dx: 0, t: 0, life: 1.6, s: e.s, c: e.c ?? '#ffe0a0', size: 19, crit: false, u: -1, v: 0, dot: false });
    else if (e.t === 'gold') this.words(g.u.id, `+${e.n} gold`, '#e8c25a');
    else if (e.t === 'immune') this.words(e.u, 'Immune', '#9aa0a8');
    else if (e.t === 'winded') this.words(g.u.id, 'Out of breath', '#d8b45a');
    else if (e.t === 'conj') this.nums.push({ x: e.x, y: e.y, z: 2.2, dx: 0, t: 0, life: 1.1, s: e.k === 'scald' ? 'Scald' : e.k === 'shatter' ? 'Shatter' : 'Flash', c: e.k === 'scald' ? '#ffd0a0' : e.k === 'shatter' ? '#bfe6ff' : '#e2c8ff', size: 22, crit: true, u: -1, v: 0, dot: false });
    else if (e.t === 'bark') {
      const q = e.u != null ? g.w.get(e.u) : undefined;
      this.barks = this.barks.filter(b => b.who !== e.who).slice(-3);
      this.barks.push({ u: e.u ?? -1, x: q?.x ?? e.x ?? g.u.x, y: q?.y ?? e.y ?? g.u.y, who: e.who, s: e.s, t: 0, life: 2.4 + e.s.length * 0.055, boss: !!q?.boss });
    }
  }
  private words(u: number, s: string, c: string) {
    const q = this.app.g!.w.get(u) ?? (this.app.g!.u.id === u ? this.app.g!.u : undefined);
    if (!q || (!this.app.set.numbers && u !== this.app.g!.u.id)) return;
    if (this.nums.some(n => n.u === u && n.s === s && n.t < 0.4)) return;
    this.nums.push({ x: q.x, y: q.y, z: 1.9, dx: 0, t: 0, life: 0.9, s, c, size: 17, crit: false, u, v: 0, dot: false });
  }
  private hit(e: GameEvent, me: Unit) {
    if (!this.app.set.numbers || !(e.d >= 0.5)) return;
    const mine = e.u === me.id;
    // small hits on the same body within a moment add up into one figure
    const o = this.nums.find(n => n.u === e.u && n.v > 0 && n.dot === !!e.dot && n.t < (e.dot ? 0.6 : 0.12) && !n.crit && !e.crit && !e.dead);
    if (e.crush && !mine) this.words(e.u, 'Crushed', '#d8a070');
    if (o) {
      o.v += e.d;
      o.s = String(Math.max(1, Math.round(o.v)));
      return;
    }
    if (this.nums.length > 60) this.nums.shift();
    const big = clamp(e.d / Math.max(12, me.maxHp * 0.6), 0, 1);
    this.nums.push({ x: e.x, y: e.y, z: 1.35 + Math.random() * 0.4, dx: (Math.random() - 0.5) * 34, t: 0, life: e.dot ? 0.75 : e.crit || e.dead ? 1.15 : 0.85, s: String(Math.max(1, Math.round(e.d))), c: mine ? '#ff6a52' : e.dead ? '#ffd24a' : (NUMC[e.e] ?? NUMC.phys), size: Math.round(((mine ? 17 : 18) + big * 8) * (e.crit || e.dead ? 1.45 : e.dot ? 0.78 : 1)), crit: !!(e.crit || e.dead), u: e.u, v: e.d, dot: !!e.dot });
  }

  /** The loot label under a point, if any. */
  at(x: number, y: number, slack = 0): number | null {
    for (const l of this.labels) if (x > l.x - slack && x < l.x + l.w + slack && y > l.y - slack && y < l.y + l.h + slack) return l.id;
    return null;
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
    this.bars(q, g.u);
    this.people(q);
    this.loot(q);
    // damage
    for (const n of this.nums) {
      n.t += dt;
      const p = st.toScreen(n.x, n.y, n.z);
      if (!p.ok) continue;
      const k = n.t / n.life;
      if (k >= 1) continue;
      const pop = n.crit ? 1 + 0.7 * Math.exp(-n.t * 14) : 1 + 0.25 * Math.exp(-n.t * 18);
      const i = this.word(n.s, n.size, n.c, true, n.crit ? 700 : 500);
      const y = p.y - 62 * (1 - Math.pow(1 - k, 2.2)) * (n.dot ? 0.5 : 1);
      q.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      q.drawImage(i.c, p.x + n.dx * Math.min(1, k * 2) - (i.w * pop) / 2, y - (i.h * pop) / 2, i.w * pop, i.h * pop);
    }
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
        // a boss is heard from the top of the screen, wherever it is standing
        this.speech(q, this.W / 2, Math.max(168, this.H * 0.24), b.who, b.s.slice(0, Math.ceil(b.t * 42)), b.s, a);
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

  private speech(q: CanvasRenderingContext2D, x: number, y: number, who: string, s: string, full: string, a: number) {
    q.save();
    q.globalAlpha = a;
    q.font = this.font(19);
    q.textAlign = 'center';
    q.textBaseline = 'alphabetic';
    const max = Math.min(340, this.W - 40);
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
    const y0 = y - lines.length * 23;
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
      if (u.dead || u === me || u.kind === 'npc' || u.kind === 'dummy' || u.boss || u.data.buried || u.data.dormant) continue;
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
        q.drawImage(i.c, p.x - i.w / 2, app.ui.hud.below(p.x - i.w / 2, top, i.w, i.h) + Math.sin(t * 2.4 + u.id) * 2.5, i.w, i.h);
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

  private loot(q: CanvasRenderingContext2D) {
    const app = this.app;
    const g = app.g!;
    const st = app.stage;
    const all = this.showAll || app.set.labels === 'always' || app.input.touch;
    const hv = st.hover?.k === 'item' ? st.hover.id : -1;
    const L: (Label & { s: string; c: string; hot: boolean; q: number })[] = [];
    for (const it of g.w.items) {
      if (it.t < 0.45) continue;
      const dx = it.x - g.u.x;
      const dy = it.y - g.u.y;
      if (dx * dx + dy * dy > 170) continue;
      // the spoils can wait until the boss is down
      if (g.boss && !g.boss.dead && !it.orb && !this.showAll && dx * dx + dy * dy > 9) continue;
      const i = it.item as Item | undefined;
      const rare = i ? (i.relic ? 5 : i.q === 5 ? 3 : i.q) : -1;
      if (!all && it.id !== hv && rare < 3) continue;
      const p = st.toScreen(it.x, it.y, 0.35);
      if (!p.ok) continue;
      const s = i ? i.name : it.orb ? (it.orb === 'life' ? 'Red phial' : 'Blue phial') : `${it.gold} gold`;
      const c = i ? (i.relic ? '#c99ae0' : QUALITY[i.q].color) : it.orb ? (it.orb === 'life' ? '#e07a6a' : '#7aa4e8') : '#d8b45a';
      const size = i && rare > 0 ? 17 : 15;
      q.font = this.font(size);
      const w = Math.ceil(q.measureText(s).width) + 14;
      L.push({ id: it.id, x: p.x - w / 2, y: p.y - 24, w, h: size + 7, s, c, hot: it.id === hv, q: rare });
    }
    // nudge labels up until none overlap
    L.sort((a, b) => b.y - a.y);
    for (let i = 0; i < L.length; i++) {
      for (let n = 0; n < 14; n++) {
        const a = L[i];
        const b = L.find((o, j) => j < i && a.x < o.x + o.w + 2 && a.x + a.w + 2 > o.x && a.y < o.y + o.h + 2 && a.y + a.h + 2 > o.y);
        if (!b) break;
        a.y = b.y - a.h - 2;
      }
    }
    for (const l of L) {
      if (l.y < -20 || l.y > this.H) continue;
      // nor under the map and the small buttons
      if (this.app.ui.hud.below(l.x, l.y, l.w, l.h) !== l.y) continue;
      // nor under the boss's name and what it is saying
      if (g.boss && l.y < Math.max(168, this.H * 0.24) + 24 && l.x + l.w > this.W / 2 - 310 && l.x < this.W / 2 + 310) continue;
      q.fillStyle = l.hot ? 'rgba(58,40,20,.94)' : 'rgba(12,9,8,.78)';
      q.fillRect(Math.round(l.x), Math.round(l.y), l.w, l.h);
      if (l.q >= 3 || l.hot) {
        q.strokeStyle = l.c;
        q.lineWidth = 1;
        q.strokeRect(Math.round(l.x) + 0.5, Math.round(l.y) + 0.5, l.w - 1, l.h - 1);
      }
      q.font = this.font(l.h - 7);
      q.textBaseline = 'middle';
      q.textAlign = 'center';
      q.fillStyle = l.hot ? '#fff4d8' : l.c;
      q.fillText(l.s, l.x + l.w / 2, l.y + l.h / 2 + 1);
      this.labels.push(l);
    }
  }
}
