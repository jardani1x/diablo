import type { App } from '../app';
import type { Level } from '../sim/level';
import { NPCS, NpcId, QUEST } from '../data/quests';
import { ZONES } from '../data/zones';
import { fill, h, Kid } from './dom';
import { keyName } from './keys';
import { nextPin } from './notices';
import { Prints, ring, road, sign, Sign } from './signs';
import './map.css';

/** The parish map: gilt lines for walls, ink for water, drawn only where you have been.
    Turned to match the view, so up on the map is up on the screen. */
const PX = 6;
/** Foreshortened by the same angle as the camera. */
const SQUASH = 0.8;
const C = Math.SQRT1_2;
/** What the marks mean, in the order they are wanted. */
const LEGEND: [Sign | 'prints' | 'ring', string][] = [
  ['you', 'You'],
  ['prints', 'Ground you have walked'],
  ['ring', 'Where your errand leads'],
  ['been', 'A way you have taken'],
  ['open', 'A way not yet taken'],
  ['barred', 'Nailed shut'],
  ['bell', 'A bell that answers you'],
  ['dumb', 'A bell not yet rung'],
  ['door', 'Your door home'],
  ['grave', 'Your grave'],
  ['task', 'Part of an errand'],
  ['candle', 'A shrine'],
  ['chest', 'A chest'],
  ['coffin', 'Your coffin'],
  ['soul', 'Somebody to talk to'],
  ['crown', 'Something large'],
];
const DARK = 'rgba(8,6,6,.92)';
const PAN: Record<string, [number, number]> = {
  ArrowLeft: [60, 0],
  ArrowRight: [-60, 0],
  ArrowUp: [0, 60],
  ArrowDown: [0, -60],
};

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
  /** What is written beside the big map: the errand, and what the marks mean. */
  leaf = h('section#mapleaf', { role: 'dialog', 'aria-label': 'Map', hidden: true });
  private leafKey = '';
  private legend = false;
  private prints = new Prints();
  /** The middle of what the leaf leaves free, off the middle of the screen. */
  private mid = { x: 0, y: 0 };
  /** What lies on top of the big map, so that no name is written under it: middle and half size. Looked up now and then, since asking costs a layout. */
  private lids: number[][] = [];
  private lidT = 0;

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
    // a call coming in is not a tap
    this.big.addEventListener('pointercancel', () => (d = null));
    // the arrows move the paper while it is on the table, not the hero under it
    addEventListener(
      'keydown',
      e => {
        const p = this.open && !app.ui.modal ? PAN[e.code] : undefined;
        if (!p) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.nudge(...p);
      },
      true,
    );
  }
  /** A place as it is this Night. The next one has everything still to be walked. */
  private lit(zone: string) {
    const n = this.app.g!.ch.night;
    return n ? n + ':' + zone : zone;
  }
  nudge(x: number, y: number) {
    this.pan = { x: this.pan.x + x, y: this.pan.y + y };
  }
  resize(w: number, h: number, dpr: number) {
    this.W = w;
    this.H = h;
    this.dpr = Math.min(2, dpr);
    this.big.width = Math.round(w * this.dpr);
    this.big.height = Math.round(h * this.dpr);
    const s = Math.round(Math.min(this.app.compact ? 168 : 216, Math.max(96, Math.min(w, h) * 0.22)));
    document.documentElement.style.setProperty('--mini', s + 'px');
    // the ring takes a fifth of it
    this.mini.width = this.mini.height = Math.round(s * 0.8 * this.dpr);
    this.leafKey = '';
  }
  show(on: boolean, over = false) {
    this.open = on && !over;
    this.over = on && over;
    this.big.hidden = !on;
    this.big.classList.toggle('over', this.over);
    this.pan = { x: 0, y: 0 };
    this.leaf.hidden = !this.open;
    this.app.ui.root.classList.toggle('mapped', this.open);
    this.leafKey = '';
    this.lidT = 0;
    if (this.open) this.write();
  }

  /** The leaf beside the map: what is being done, where, for whom, and whether it is time to go back. */
  private write() {
    const app = this.app,
      g = app.g;
    if (!g) return;
    const l = g.tracked(),
      q = l.find(e => e.id === g.ch.pin) ?? l[0],
      s = q ? g.q(q.id) : null,
      small = app.compact;
    const key = [g.zone.id, q?.id, s?.s, s?.n, l.length, this.legend, small, keyName(app.set, 'journal')].join('|');
    if (key === this.leafKey) return;
    this.leafKey = key;
    const row = (k: string, v: Kid) => h('div', null, h('dt', null, k), h('dd', null, v));
    const errand = (): Kid => {
      if (!q || !s) return h('p', null, 'Nobody is waiting on you for anything.');
      const done = s.s === 2,
        to = done ? 'lanthorn' : q.zone,
        way = road(g.zone.id, to),
        who = NPCS[q.giver];
      return [
        h('h3', null, q.name),
        h(
          'p' + (done ? '.good' : ''),
          null,
          done
            ? `Done. ${who.name} has your reward.`
            : q.goal + (q.count > 1 ? ` (${Math.max(0, s.n)}\u00a0of\u00a0${q.count})` : ''),
        ),
        h(
          'dl',
          null,
          row('Where', [
            ZONES[to].name,
            to === g.zone.id ? ', here' : way.length > 1 && !done ? `, by way of ${ZONES[way[0]].name}` : '',
          ]),
          row('For', `${who.name}, ${who.role.toLowerCase()}`),
          row(done ? 'Waiting' : 'Reward', q.reward),
        ),
      ];
    };
    const show = !small || this.legend;
    fill(
      this.leaf,
      h('h2', null, g.zone.name),
      h('button.close', { onclick: () => app.ui.toggle('map'), 'aria-label': 'Close the map' }),
      h(
        'div.leafbody',
        null,
        errand(),
        h(
          'div.acts',
          null,
          q && l.length > 1
            ? h(
                'button.btn.small',
                {
                  'data-pin': '',
                  onclick: () => (
                    app.ui.pin(nextPin(l, q.id)!),
                    this.write(),
                    this.leaf.querySelector<HTMLElement>('[data-pin]')?.focus({ preventScroll: true })
                  ),
                },
                'Another errand',
              )
            : null,
          h(
            'button.btn.small',
            { onclick: () => app.ui.toggle('journal') },
            small ? 'Journal' : `Journal (${keyName(app.set, 'journal')})`,
          ),
          small
            ? h(
                'button.btn.small',
                {
                  'aria-expanded': this.legend ? 'true' : 'false',
                  'data-marks': '',
                  onclick: () => (
                    (this.legend = !this.legend),
                    this.write(),
                    this.leaf.querySelector<HTMLElement>('[data-marks]')?.focus({ preventScroll: true })
                  ),
                },
                'The marks',
              )
            : null,
        ),
        show
          ? h(
              'ul.marks',
              null,
              LEGEND.map(([k, n]) => h('li', null, this.stamp(k), n)),
            )
          : null,
      ),
    );
    const r = this.leaf.getBoundingClientRect();
    // beside it, or above it: wherever there is more room left
    this.mid = r.width > this.W * 0.6 ? { x: 0, y: -(this.H - r.top) / 2 } : { x: r.right / 2, y: 0 };
  }
  /** One mark by itself, for the list of them. */
  private stamp(k: Sign | 'prints' | 'ring') {
    const c = h<HTMLCanvasElement>('canvas', { 'aria-hidden': 'true' }),
      q = c.getContext('2d')!,
      n = 24;
    c.width = c.height = n * this.dpr;
    q.scale(this.dpr, this.dpr);
    if (k === 'prints') for (let i = 0; i < 4; i++) this.print1(q, 4 + i * 5.4, 12 + (i % 2 ? 2.6 : -2.6), 0);
    else if (k === 'ring') ring(q, 12, 12, 8.6);
    else sign(q, k, 12, 12, 7.4, k === 'you' ? -0.9 : 0);
    return c;
  }
  private print1(q: CanvasRenderingContext2D, x: number, y: number, a: number) {
    q.fillStyle = 'rgba(8,6,6,.75)';
    q.beginPath();
    q.ellipse(x, y, 3.6, 2.6, a, 0, 6.2832);
    q.fill();
    q.fillStyle = '#e6d8b8';
    q.beginPath();
    q.ellipse(x, y, 2.5, 1.5, a, 0, 6.2832);
    q.fill();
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
        if (so(x - 1, y)) (q.moveTo(X, Y), q.lineTo(X, Y + PX));
        if (so(x + 1, y)) (q.moveTo(X + PX, Y), q.lineTo(X + PX, Y + PX));
        if (so(x, y - 1)) (q.moveTo(X, Y), q.lineTo(X + PX, Y));
        if (so(x, y + 1)) (q.moveTo(X, Y + PX), q.lineTo(X + PX, Y + PX));
      }
    // dark under the gold, so that it reads over brown leaves as well as over black
    q.strokeStyle = 'rgba(6,4,3,.8)';
    q.lineWidth = 6;
    q.stroke();
    q.strokeStyle = '#e2b354';
    q.lineWidth = 2.3;
    q.stroke();
  }

  update(dt: number) {
    const g = this.app.g;
    if (!g) return;
    const L = g.level;
    this.prints.step(L, g.u.x, g.u.y);
    this.timer -= dt;
    if (L !== this.lv || this.timer <= 0) {
      this.timer = 0.4;
      const n = this.count(L);
      if (L !== this.lv || n !== this.seen) {
        // (what is under the last grave has no end, and neither would a list of it)
        const been = (g.ch.been ??= []),
          here = this.lit(g.zone.id);
        if (ZONES[g.zone.id] && !been.includes(here)) been.push(here);
        this.lv = L;
        this.seen = n;
        this.engrave(L);
      }
    }
    if ((this.over || this.open) && (this.lidT -= dt) <= 0) {
      this.lidT = 0.7;
      this.lids = [
        ...this.app.ui.root.querySelectorAll(
          '#mapleaf, #menu, #minibox, #track, #target, #buffs, #cluster, #belt, .orb, .predella, #res',
        ),
      ]
        .filter(e => getComputedStyle(e).visibility !== 'hidden')
        .map(e => e.getBoundingClientRect())
        .filter(r => r.width && r.height)
        .map(r => [r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2]);
    }
    if (this.over) this.print(this.big, this.W, this.H, Math.max(7, Math.min(this.W, this.H) / 84), 0, 0, true);
    else if (this.open) {
      this.write();
      this.print(
        this.big,
        this.W,
        this.H,
        Math.max(9, Math.min(this.W, this.H) / 62),
        this.pan.x + this.mid.x,
        this.pan.y + this.mid.y,
        true,
      );
    } else {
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
    // over the world the hero is not drawn over: the sheet has a hole worn in it there
    const worn = big && this.over;
    q.save();
    const m = (C * k) / PX;
    const [x0, y0] = T(0, 0);
    q.transform(m, m * SQUASH, -m, m * SQUASH, x0, y0);
    q.globalAlpha = big ? 0.92 : 1;
    q.drawImage(this.base, 0, 0);
    q.restore();
    if (worn) {
      const f = q.createRadialGradient(cx, cy - 18, 22, cx, cy - 18, 62);
      f.addColorStop(0, '#000');
      f.addColorStop(1, 'transparent');
      q.globalCompositeOperation = 'destination-out';
      q.fillStyle = f;
      q.fillRect(cx - 62, cy - 80, 124, 124);
      q.globalCompositeOperation = 'source-over';
    }
    const seen = (x: number, y: number) => g.inTown || L.explored[Math.floor(y) * L.w + Math.floor(x)] > 0;
    const mark = (k: Sign, x: number, y: number, r: number) => {
      const [a, b] = T(x, y);
      sign(q, k, a, b, r);
    };
    // what is written goes on last, the most wanted first, wherever it finds room; what finds none is left off
    const words: { a: number; b: number; s: string; c: string; pr: number; up: number }[] = [];
    const label = (x: number, y: number, s: string, c: string, pr = 1, up = 13) => {
      const [a, b] = T(x, y);
      words.push({ a, b, s, c, pr, up });
    };
    const r = big ? 7 : 4;
    if (big) {
      const p = this.prints.of(L);
      p.forEach((e, i) => {
        const o = i % 2 ? 0.34 : -0.34,
          [a, b] = T(e.x - Math.sin(e.a) * o, e.y + Math.cos(e.a) * o),
          [a1, b1] = T(e.x - Math.sin(e.a) * o + Math.cos(e.a), e.y + Math.cos(e.a) * o + Math.sin(e.a));
        this.print1(q, a, b, Math.atan2(b1 - b, a1 - a));
      });
    }
    // the way on, and which of them the errand wants. One that has not been found is not shown, and neither is the ring round it.
    const open = g.tracked(),
      pin = open.find(e => e.id === g.ch.pin) ?? open[0],
      to = pin ? (g.q(pin.id).s === 2 ? 'lanthorn' : QUEST[pin.id].zone) : '',
      next = to ? road(g.zone.id, to)[0] : undefined;
    L.exits.forEach((e, i) => {
      if (!seen(e.x, e.y)) return;
      mark(
        g.exitLocked(i)
          ? 'barred'
          : e.back || g.ch.been?.includes(this.lit(e.to)) || g.ch.wps.includes(e.to)
            ? 'been'
            : 'open',
        e.x,
        e.y,
        r + (big ? 1 : 0.6),
      );
      if (e.to === next) ring(q, ...T(e.x, e.y), r * 1.9);
      if (big) label(e.x, e.y, e.label, '#cfe6f8', e.to === next ? 5 : 3, e.to === next ? 19 : 15);
    });
    for (const o of w.objs) {
      // you know where you were buried, and where you left your door
      if (!seen(o.x, o.y) && o.kind !== 'mygrave' && !(o.kind === 'portal' && o.data.to === 'lanthorn')) continue;
      if (o.kind === 'waypoint') {
        const rung = g.ch.wps.includes(g.zone.id);
        mark(rung ? 'bell' : 'dumb', o.x, o.y, r + 0.6);
        if (big) label(o.x, o.y, 'The bell', '#f0d9a0', 2);
      } else if (o.kind === 'portal' || o.kind === 'mygrave') {
        const own = o.kind === 'mygrave' || !o.data.to || o.data.to === 'lanthorn' || o.data.to === g.portal?.zone;
        mark(o.kind === 'portal' ? 'door' : 'grave', o.x, o.y, r + 0.6);
        if (big) label(o.x, o.y, o.kind === 'mygrave' ? 'Your grave' : own ? 'Your door' : o.name, '#f0e6cc', 4);
      } else if (o.kind === 'shrine' && !o.state) mark('candle', o.x, o.y, r - 0.4);
      else if (o.kind === 'chest' && !o.state) mark('chest', o.x, o.y, r - 1.2);
      else if (o.kind === 'stash') {
        mark('coffin', o.x, o.y, r);
        if (big) label(o.x, o.y, 'Your coffin', '#d8cbb0', 1);
      } else if (
        (o.kind === 'cage' || o.kind === 'cocoon' || o.kind === 'tenebrae' || o.kind === 'bigbell') &&
        !o.state
      )
        mark('task', o.x, o.y, r - 0.6);
    }
    for (const n of w.units) {
      if (n.kind === 'npc') {
        if (!seen(n.x, n.y)) continue;
        mark('soul', n.x, n.y, r - 0.6);
        const mk = NPCS[n.def as NpcId] ? g.mark(n.def as NpcId) : '';
        if (big && NPCS[n.def as NpcId])
          label(n.x, n.y, NPCS[n.def as NpcId].name + (mk ? ' ' + mk : ''), mk ? '#ffd257' : '#cfe0b0', mk ? 4 : 2);
        else if (mk) label(n.x, n.y, mk, '#ffd257', 4, 5);
      } else if (n.data.hire && !n.dead) mark('friend', n.x, n.y, r - 1.4);
      else if (n.boss && !n.dead && seen(n.x, n.y)) mark('crown', n.x, n.y, r + 1);
    }
    if (L.arena && seen(L.arena.x, L.arena.y) && w.units.some(n => n.boss && !n.dead) && big)
      label(L.arena.x, L.arena.y, 'Something is in there', '#f08a6a', 4, 14);
    q.font = `${big ? 16 : 12}px ${this.app.set.plain ? '' : '"IM Fell English", '}Georgia, serif`;
    q.textAlign = 'center';
    q.lineWidth = 4;
    q.strokeStyle = DARK;
    const put: number[][] = [];
    for (const e of words.sort((a, b) => b.pr - a.pr)) {
      const wd = q.measureText(e.s).width / 2 + 3,
        spots = [
          [0, -e.up],
          [0, e.up + 11],
          [wd + 12, 5],
          [-wd - 12, 5],
        ];
      // a mark that lies under the bar has no use for a name beside the bar
      if (this.lids.some(l => Math.abs(l[0] - e.a) < l[2] && Math.abs(l[1] - e.b) < l[3])) continue;
      const free = ([x, y]: number[]) =>
        !this.lids.some(l => Math.abs(l[0] - e.a - x) < l[2] + wd && Math.abs(l[1] - e.b - y + 5) < l[3] + 10);
      const at =
        spots.find(
          p =>
            free(p) && !put.some(q => Math.abs(q[0] - (e.a + p[0])) < q[2] + wd && Math.abs(q[1] - (e.b + p[1])) < 17),
        ) ?? (e.pr > 3 ? (spots.find(free) ?? spots[0]) : null);
      if (!at) continue;
      put.push([e.a + at[0], e.b + at[1], wd]);
      q.strokeText(e.s, e.a + at[0], e.b + at[1]);
      q.fillStyle = e.c;
      q.fillText(e.s, e.a + at[0], e.b + at[1]);
    }
    // you
    const [px, py] = T(u.x, u.y);
    const vx = Math.sin(u.a);
    const vy = Math.cos(u.a);
    const a = Math.atan2((vx + vy) * C * SQUASH, (vx - vy) * C);
    sign(q, 'you', px, py, big ? 9 : 6, a);
    q.restore();
    if (!big) {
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
