import type { App } from '../app';
import type { Level } from '../sim/level';
import { NPCS, NpcId } from '../data/quests';

/** The parish map: gilt lines for walls, ink for water, drawn only where you have been.
    Turned to match the view, so up on the map is up on the screen. */
const PX = 6;
/** Foreshortened by the same angle as the camera. */
const SQUASH = 0.8;
const C = Math.SQRT1_2;

export class AutoMap {
  mini = document.createElement('canvas');
  /** The corner map in its stone ring. */
  box = document.createElement('div');
  big = document.createElement('canvas');
  open = false;
  /** Laid thinly over the world while you walk, instead of on the table. */
  over = false;
  private base = document.createElement('canvas');
  private lv: Level | null = null;
  private seen = 0;
  private timer = 0;
  private dpr = 1;
  private W = 1;
  private H = 1;
  private pan = { x: 0, y: 0 };

  constructor(private app: App) {
    this.mini.id = 'mini';
    this.big.id = 'bigmap';
    this.box.id = 'minibox';
    this.box.append(this.mini);
    this.big.hidden = true;
    let d: { x: number; y: number; px: number; py: number } | null = null;
    this.box.addEventListener('click', () => app.ui.toggle('map'));
    this.big.addEventListener('pointerdown', e => {
      d = { x: e.clientX, y: e.clientY, px: this.pan.x, py: this.pan.y };
      this.big.setPointerCapture(e.pointerId);
    });
    this.big.addEventListener('pointermove', e => {
      if (d) this.pan = { x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y };
    });
    this.big.addEventListener('pointerup', e => {
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) app.ui.toggle('map');
      d = null;
    });
  }
  resize(w: number, h: number, dpr: number) {
    this.W = w;
    this.H = h;
    this.dpr = Math.min(2, dpr);
    this.big.width = Math.round(w * this.dpr);
    this.big.height = Math.round(h * this.dpr);
    const s = Math.round(Math.min(168, Math.max(96, Math.min(w, h) * 0.22)));
    document.documentElement.style.setProperty('--mini', s + 'px');
    // the ring takes a fifth of it
    this.mini.width = this.mini.height = Math.round(s * 0.8 * this.dpr);
  }
  show(on: boolean, over = false) {
    this.open = on && !over;
    this.over = on && over;
    this.big.hidden = !on;
    this.big.classList.toggle('over', this.over);
    this.pan = { x: 0, y: 0 };
  }
  reset() {
    this.lv = null;
  }

  private count(L: Level) {
    let n = 0;
    for (let i = 0; i < L.explored.length; i += 3) n += L.explored[i];
    return n;
  }
  /** Engrave what has been seen onto a flat plate; the turning is done when it is printed. */
  private engrave(L: Level) {
    const b = this.base;
    b.width = L.w * PX;
    b.height = L.h * PX;
    const q = b.getContext('2d')!;
    q.clearRect(0, 0, b.width, b.height);
    const all = this.app.g!.inTown;
    const ex = (x: number, y: number) => x >= 0 && y >= 0 && x < L.w && y < L.h && (all || L.explored[y * L.w + x] > 0);
    const so = (x: number, y: number) => x < 0 || y < 0 || x >= L.w || y >= L.h || L.solid[y * L.w + x] > 0;
    q.fillStyle = 'rgba(150,120,78,.20)';
    for (let y = 0; y < L.h; y++)
      for (let x = 0; x < L.w; x++) {
        if (!ex(x, y)) continue;
        const i = y * L.w + x;
        if (L.water[i]) {
          q.fillStyle = 'rgba(64,112,140,.42)';
          q.fillRect(x * PX, y * PX, PX, PX);
          q.fillStyle = 'rgba(150,120,78,.20)';
        } else if (!so(x, y)) q.fillRect(x * PX, y * PX, PX, PX);
      }
    q.lineCap = 'round';
    q.beginPath();
    for (let y = 0; y < L.h; y++)
      for (let x = 0; x < L.w; x++) {
        if (!ex(x, y) || so(x, y)) continue;
        const X = x * PX;
        const Y = y * PX;
        if (so(x - 1, y)) q.moveTo(X, Y), q.lineTo(X, Y + PX);
        if (so(x + 1, y)) q.moveTo(X + PX, Y), q.lineTo(X + PX, Y + PX);
        if (so(x, y - 1)) q.moveTo(X, Y), q.lineTo(X + PX, Y);
        if (so(x, y + 1)) q.moveTo(X, Y + PX), q.lineTo(X + PX, Y + PX);
      }
    // dark under the gold, so that it reads over bright grass as well as over black
    q.strokeStyle = 'rgba(6,4,3,.6)';
    q.lineWidth = 4.2;
    q.stroke();
    q.strokeStyle = '#e2b354';
    q.lineWidth = 1.9;
    q.stroke();
  }

  update(dt: number) {
    const g = this.app.g;
    if (!g) return;
    const L = g.level;
    this.timer -= dt;
    if (L !== this.lv || this.timer <= 0) {
      this.timer = 0.4;
      const n = this.count(L);
      if (L !== this.lv || n !== this.seen) {
        this.lv = L;
        this.seen = n;
        this.engrave(L);
      }
    }
    if (this.over) this.print(this.big, this.W, this.H, Math.max(7, Math.min(this.W, this.H) / 84), 0, 0, true);
    else if (this.open) this.print(this.big, this.W, this.H, Math.max(9, Math.min(this.W, this.H) / 62), this.pan.x, this.pan.y, true);
    else {
      const s = this.mini.width / this.dpr;
      this.print(this.mini, s, s, s / 23, 0, 0, false);
    }
  }

  private print(cv: HTMLCanvasElement, W: number, H: number, k: number, ox: number, oy: number, big: boolean) {
    const g = this.app.g!;
    const u = g.u;
    const w = g.w;
    const L = g.level;
    const q = cv.getContext('2d')!;
    q.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    q.clearRect(0, 0, W, H);
    const cx = W / 2 + ox;
    const cy = H / 2 + oy;
    q.save();
    if (!big) {
      q.beginPath();
      q.arc(W / 2, H / 2, W / 2, 0, 6.2832);
      q.fillStyle = 'rgba(9,8,8,.93)';
      q.fill();
      q.clip();
    }
    const T = (x: number, y: number): [number, number] => {
      const dx = x - u.x;
      const dy = y - u.y;
      return [cx + (dx - dy) * C * k, cy + (dx + dy) * C * k * SQUASH];
    };
    q.save();
    const m = (C * k) / PX;
    const [x0, y0] = T(0, 0);
    q.transform(m, m * SQUASH, -m, m * SQUASH, x0, y0);
    q.globalAlpha = big ? 0.92 : 1;
    q.drawImage(this.base, 0, 0);
    q.restore();
    const seen = (x: number, y: number) => g.inTown || L.explored[Math.floor(y) * L.w + Math.floor(x)] > 0;
    const dot = (x: number, y: number, r: number, c: string, sq = false) => {
      const [a, b] = T(x, y);
      q.fillStyle = 'rgba(8,6,6,.9)';
      q.beginPath();
      if (sq) q.rect(a - r - 1.2, b - r - 1.2, r * 2 + 2.4, r * 2 + 2.4);
      else q.arc(a, b, r + 1.4, 0, 6.2832);
      q.fill();
      q.fillStyle = c;
      q.beginPath();
      if (sq) q.rect(a - r, b - r, r * 2, r * 2);
      else q.arc(a, b, r, 0, 6.2832);
      q.fill();
    };
    const label = (x: number, y: number, s: string, c: string, up = 12) => {
      const [a, b] = T(x, y);
      q.font = `${big ? 16 : 12}px "IM Fell English", Georgia, serif`;
      q.textAlign = 'center';
      q.lineWidth = 4;
      q.strokeStyle = 'rgba(8,6,6,.92)';
      q.strokeText(s, a, b - up);
      q.fillStyle = c;
      q.fillText(s, a, b - up);
    };
    const r = big ? 4 : 2.6;
    for (const e of L.exits) {
      if (!seen(e.x, e.y)) continue;
      dot(e.x, e.y, r + 0.6, '#7fbce8', true);
      if (big) label(e.x, e.y, e.label, '#bfe0f6');
    }
    for (const o of w.objs) {
      if (!seen(o.x, o.y)) continue;
      if (o.kind === 'waypoint') {
        dot(o.x, o.y, r + 0.6, '#f0b03c');
        if (big) label(o.x, o.y, 'The bell', '#f0d9a0');
      } else if (o.kind === 'portal' || o.kind === 'mygrave') {
        dot(o.x, o.y, r + 0.6, o.kind === 'portal' ? '#ffd890' : '#e8e0cc');
        if (big) label(o.x, o.y, o.kind === 'portal' ? 'Your door' : 'Your grave', '#f0e6cc');
      } else if (o.kind === 'shrine' && !o.state) dot(o.x, o.y, r, '#c99ae0');
      else if (o.kind === 'chest' && !o.state) dot(o.x, o.y, r - 0.6, '#d8b45a', true);
      else if (o.kind === 'stash' && big) label(o.x, o.y, 'Your coffin', '#d8cbb0', 4);
      else if ((o.kind === 'cage' || o.kind === 'cocoon' || o.kind === 'tenebrae' || o.kind === 'bigbell') && !o.state) dot(o.x, o.y, r, '#ffd257');
    }
    for (const n of w.units) {
      if (n.kind === 'npc') {
        dot(n.x, n.y, r, '#9cc85a');
        const mk = NPCS[n.def as NpcId] ? g.mark(n.def as NpcId) : '';
        if (big && NPCS[n.def as NpcId]) label(n.x, n.y, NPCS[n.def as NpcId].name + (mk ? ' ' + mk : ''), mk ? '#ffd257' : '#cfe0b0');
        else if (mk) label(n.x, n.y, mk, '#ffd257', 5);
      } else if (n.data.hire && !n.dead) dot(n.x, n.y, r - 0.4, '#8fd070');
      else if (n.boss && !n.dead && seen(n.x, n.y)) dot(n.x, n.y, r + 2, '#d8402c');
    }
    if (L.arena && seen(L.arena.x, L.arena.y) && w.units.some(n => n.boss && !n.dead) && big) label(L.arena.x, L.arena.y, 'Something is in there', '#f08a6a', 14);
    // you
    const [px, py] = T(u.x, u.y);
    const vx = Math.sin(u.a);
    const vy = Math.cos(u.a);
    const a = Math.atan2((vx + vy) * C * SQUASH, (vx - vy) * C);
    q.translate(px, py);
    q.rotate(a);
    const s = big ? 9 : 6;
    q.beginPath();
    q.moveTo(s, 0);
    q.lineTo(-s * 0.7, s * 0.62);
    q.lineTo(-s * 0.35, 0);
    q.lineTo(-s * 0.7, -s * 0.62);
    q.closePath();
    q.fillStyle = '#fff6dc';
    q.strokeStyle = 'rgba(8,6,6,.95)';
    q.lineWidth = 2.4;
    q.stroke();
    q.fill();
    q.restore();
    if (big) {
      q.font = '30px "Grenze Gotisch", "IM Fell English", serif';
      q.textAlign = 'center';
      q.lineWidth = 6;
      q.strokeStyle = 'rgba(8,6,6,.9)';
      const nm = g.zone.name;
      q.strokeText(nm, W / 2, 52);
      q.fillStyle = '#e6c888';
      q.fillText(nm, W / 2, 52);
    } else {
      // it lies under the ring, and the light falls off towards the edge
      const gr = q.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W / 2);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(0,0,0,.72)');
      q.fillStyle = gr;
      q.beginPath();
      q.arc(W / 2, H / 2, W / 2, 0, 6.2832);
      q.fill();
    }
  }
}
