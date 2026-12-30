import { clamp } from '../core/math';

/**
 * Navigation on a half-unit grid.
 *
 * Walls and props fill cells; walkers are discs. Paths run along cell *corners*, not centres: a disc up to
 * WALK_R fits on a corner exactly when the four cells around it are free, and any disc standing anywhere legal
 * always covers at least one such corner. That makes "a path exists" and "the disc can actually walk it" the
 * same statement, so nobody ever wedges against a corner the planner thought was open.
 */
export const SUB = 2;
/** Everyone walks with at most this radius, whatever they look like. */
export const WALK_R = 0.46;
const FAR = 65535;

export class Nav {
  w: number;
  h: number;
  block: Uint8Array;
  /** Corner grid, (w+1) x (h+1): 0 = impassable, otherwise distance to the nearest impassable corner (capped). */
  clear: Uint8Array;
  private vw: number;
  private vh: number;
  private flow: Uint16Array;
  private fq: Int32Array;
  private flowI = -1;
  private g: Float32Array;
  private from: Int32Array;
  private stamp: Uint32Array;
  private closed: Uint32Array;
  private run = 0;
  private heap: Int32Array;
  private hf: Float32Array;
  private hn = 0;

  constructor(w: number, h: number) {
    this.w = w * SUB;
    this.h = h * SUB;
    this.vw = this.w + 1;
    this.vh = this.h + 1;
    this.block = new Uint8Array(this.w * this.h);
    const n = this.vw * this.vh;
    this.clear = new Uint8Array(n);
    this.flow = new Uint16Array(n).fill(FAR);
    this.fq = new Int32Array(n);
    this.g = new Float32Array(n);
    this.from = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    this.heap = new Int32Array(n * 4 + 16);
    this.hf = new Float32Array(n * 4 + 16);
  }

  blocked(x: number, y: number) {
    const a = Math.floor(x * SUB),
      b = Math.floor(y * SUB);
    return a < 0 || b < 0 || a >= this.w || b >= this.h || this.block[a + b * this.w] === 1;
  }
  setRect(x0: number, y0: number, x1: number, y1: number, v: number) {
    for (let y = Math.max(0, Math.floor(y0 * SUB)); y < Math.min(this.h, Math.ceil(y1 * SUB)); y++)
      for (let x = Math.max(0, Math.floor(x0 * SUB)); x < Math.min(this.w, Math.ceil(x1 * SUB)); x++)
        this.block[x + y * this.w] = v;
  }
  setCircle(cx: number, cy: number, r: number, v: number) {
    for (let y = Math.max(0, Math.floor((cy - r) * SUB)); y <= Math.min(this.h - 1, Math.floor((cy + r) * SUB)); y++)
      for (let x = Math.max(0, Math.floor((cx - r) * SUB)); x <= Math.min(this.w - 1, Math.floor((cx + r) * SUB)); x++)
        if (Math.hypot((x + 0.5) / SUB - cx, (y + 0.5) / SUB - cy) <= r + 0.05) this.block[x + y * this.w] = v;
  }

  /** Rebuild the corner graph. Call after any setRect/setCircle. */
  buildClearance() {
    const { w, h, vw, vh, block: b, clear: c } = this;
    for (let y = 0; y < vh; y++)
      for (let x = 0; x < vw; x++) {
        const edge = x === 0 || y === 0 || x === w || y === h;
        c[x + y * vw] =
          edge || b[x - 1 + (y - 1) * w] || b[x + (y - 1) * w] || b[x - 1 + y * w] || b[x + y * w] ? 0 : 9;
      }
    for (let y = 1; y < h; y++)
      for (let x = 1; x < w; x++) {
        const i = x + y * vw;
        if (c[i]) c[i] = Math.min(c[i], c[i - 1] + 1, c[i - vw] + 1, c[i - vw - 1] + 1, c[i - vw + 1] + 1);
      }
    for (let y = h - 1; y > 0; y--)
      for (let x = w - 1; x > 0; x--) {
        const i = x + y * vw;
        if (c[i]) c[i] = Math.min(c[i], c[i + 1] + 1, c[i + vw] + 1, c[i + vw + 1] + 1, c[i + vw - 1] + 1);
      }
    this.flowI = -1;
  }

  /** Can a disc of radius r stand here? */
  fits(x: number, y: number, r: number) {
    const x0 = Math.floor((x - r) * SUB),
      x1 = Math.floor((x + r) * SUB),
      y0 = Math.floor((y - r) * SUB),
      y1 = Math.floor((y + r) * SUB);
    for (let b = y0; b <= y1; b++)
      for (let a = x0; a <= x1; a++)
        if (a < 0 || b < 0 || a >= this.w || b >= this.h || this.block[a + b * this.w]) {
          const cx = clamp(x, a / SUB, (a + 1) / SUB),
            cy = clamp(y, b / SUB, (b + 1) / SUB);
          if ((cx - x) ** 2 + (cy - y) ** 2 < r * r - 1e-6) return false;
        }
    return true;
  }
  /** Straight walk test for a disc. Steps are short enough that no corner slips between two samples. */
  clearLine(ax: number, ay: number, bx: number, by: number, r = 0.3) {
    const d = Math.hypot(bx - ax, by - ay),
      n = Math.ceil(d / 0.18);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!this.fits(ax + (bx - ax) * t, ay + (by - ay) * t, r + (i < n && i > 1 ? 0.012 : 0))) return false;
    }
    return true;
  }
  /** Move a disc, sliding along whatever it meets. */
  slide(x: number, y: number, dx: number, dy: number, r: number, out: { x: number; y: number }) {
    const l = Math.hypot(dx, dy),
      n = Math.max(1, Math.ceil(l / 0.15));
    dx /= n;
    dy /= n;
    const s = l / n;
    for (let i = 0; i < n; i++) {
      if (this.fits(x + dx, y + dy, r)) {
        x += dx;
        y += dy;
        continue;
      }
      const ox = Math.abs(dx) > s * 0.08 && this.fits(x + dx, y, r),
        oy = Math.abs(dy) > s * 0.08 && this.fits(x, y + dy, r);
      if (ox && (!oy || Math.abs(dx) >= Math.abs(dy))) {
        x += dx;
        continue;
      }
      if (oy) {
        y += dy;
        continue;
      }
      // Round the corner: try headings progressively further from the wish.
      for (const a of [0.5, -0.5, 0.95, -0.95, 1.35, -1.35]) {
        const c = Math.cos(a),
          q = Math.sin(a),
          nx = x + dx * c - dy * q,
          ny = y + dx * q + dy * c;
        if (this.fits(nx, ny, r)) {
          x = nx;
          y = ny;
          break;
        }
      }
    }
    out.x = x;
    out.y = y;
  }
  /** Nearest free spot for a disc, spiralling outward. */
  nearestFree(x: number, y: number, r = 0.4, max = 8): { x: number; y: number } | null {
    if (this.fits(x, y, r)) return { x, y };
    for (let d = 0.25; d < max; d += 0.25)
      for (let a = 0; a < 16; a++) {
        const t = (a * Math.PI) / 8 + d,
          nx = x + Math.cos(t) * d,
          ny = y + Math.sin(t) * d;
        if (this.fits(nx, ny, r)) return { x: nx, y: ny };
      }
    return null;
  }

  /** The passable corner closest to a point, or -1. */
  private corner(x: number, y: number, reach = 2): number {
    const cx = Math.round(x * SUB),
      cy = Math.round(y * SUB);
    let best = -1,
      bd = 1e9;
    for (let b = Math.max(0, cy - reach); b <= Math.min(this.vh - 1, cy + reach); b++)
      for (let a = Math.max(0, cx - reach); a <= Math.min(this.vw - 1, cx + reach); a++) {
        const i = a + b * this.vw;
        if (!this.clear[i]) continue;
        const d = (a / SUB - x) ** 2 + (b / SUB - y) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    return best;
  }
  /** A diagonal step needs both flanking corners, or it would clip the cell between them. */
  private diag(i: number, dx: number, dy: number) {
    return this.clear[i + dx] > 0 && this.clear[i + dy * this.vw] > 0;
  }

  // --- flow field toward the player, shared by every monster ----------------
  buildFlow(tx: number, ty: number, maxD = 120) {
    const i0 = this.corner(tx, ty);
    if (i0 < 0 || i0 === this.flowI) return;
    this.flowI = i0;
    const { vw, flow, fq, clear } = this;
    flow.fill(FAR);
    let a = 0,
      b = 0;
    flow[i0] = 0;
    fq[b++] = i0;
    while (a < b) {
      const i = fq[a++],
        d = flow[i] + 1;
      if (d > maxD) break;
      // Impassable corners ring the whole grid, so neighbours are always in range.
      for (const j of [i - 1, i + 1, i - vw, i + vw])
        if (flow[j] === FAR && clear[j]) {
          flow[j] = d;
          fq[b++] = j;
        }
    }
  }
  /** After `buildFlow` from somewhere: can that somewhere be walked to from within `r` of this spot? */
  reached(x: number, y: number, r: number): boolean {
    const { vw, vh, flow } = this,
      k = Math.ceil(r * SUB),
      cx = Math.round(x * SUB),
      cy = Math.round(y * SUB);
    for (let b = Math.max(0, cy - k); b <= Math.min(vh - 1, cy + k); b++)
      for (let a = Math.max(0, cx - k); a <= Math.min(vw - 1, cx + k); a++)
        if (flow[a + b * vw] !== FAR && Math.hypot(a / SUB - x, b / SUB - y) <= r) return true;
    return false;
  }
  /** The nearest such spot with room for a disc of radius `r`. */
  nearestReached(x: number, y: number, r: number): { x: number; y: number } | null {
    const { vw, flow } = this;
    let best = 1e9,
      at: { x: number; y: number } | null = null;
    for (let i = 0; i < flow.length; i++) {
      if (flow[i] === FAR) continue;
      const a = (i % vw) / SUB,
        b = Math.floor(i / vw) / SUB,
        d = Math.hypot(a - x, b - y);
      if (d < best && this.fits(a, b, r)) {
        best = d;
        at = { x: a, y: b };
      }
    }
    return at;
  }
  /**
   * Heading that descends the flow field. False when the player cannot be reached from here.
   * `mem.fv` remembers the corner being walked to: committing to it until it is reached guarantees strict
   * descent, where re-choosing every frame can dither between two corners that hide each other.
   */
  flowDir(x: number, y: number, out: { x: number; y: number }, r = 0.4, mem: { fv?: number } = {}): boolean {
    const { vw, vh, flow, clear } = this;
    r = Math.min(r, WALK_R);
    const cx = Math.round(x * SUB),
      cy = Math.round(y * SUB),
      here = this.corner(x, y, 1),
      hf = here < 0 ? FAR : flow[here];
    const aim = (i: number) => {
      const px = (i % vw) / SUB - x,
        py = Math.floor(i / vw) / SUB - y,
        l = Math.hypot(px, py) || 1;
      out.x = px / l;
      out.y = py / l;
    };
    const sees = (i: number) => this.clearLine(x, y, (i % vw) / SUB, Math.floor(i / vw) / SUB, r);
    if (mem.fv !== undefined && flow[mem.fv] < hf) {
      const d = Math.hypot((mem.fv % vw) / SUB - x, Math.floor(mem.fv / vw) / SUB - y);
      if (d > 0.1 && d < 2.4 && sees(mem.fv)) {
        aim(mem.fv);
        return true;
      }
    }
    let floor = -1;
    for (let tries = 0; tries < 6; tries++) {
      let best = 1e9,
        bi = -1;
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const a = cx + dx,
            b = cy + dy;
          if (a < 0 || b < 0 || a >= vw || b >= vh) continue;
          const i = a + b * vw,
            f = flow[i];
          if (f === FAR || f >= hf) continue;
          const s = f + (clear[i] < 2 ? 0.6 : 0) + (((dx * 7 + dy * 13) & 7) + 1) * 1e-3;
          if (s < best && s > floor) {
            best = s;
            bi = i;
          }
        }
      if (bi < 0) break;
      if (sees(bi)) {
        mem.fv = bi;
        aim(bi);
        return true;
      }
      floor = best;
    }
    if (here < 0 || hf === FAR) return false;
    // Nothing better in plain sight: get onto the corner under our feet, from which the next one always is.
    mem.fv = undefined;
    if (Math.hypot((here % vw) / SUB - x, Math.floor(here / vw) / SUB - y) > 0.03) {
      aim(here);
      return true;
    }
    for (const j of [here - 1, here + 1, here - vw, here + vw])
      if (flow[j] < hf) {
        mem.fv = j;
        aim(j);
        return true;
      }
    return hf === 0;
  }

  // --- A* -------------------------------------------------------------------
  private push(i: number, f: number) {
    const H = this.heap,
      F = this.hf;
    let n = this.hn++;
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (F[p] <= f) break;
      H[n] = H[p];
      F[n] = F[p];
      n = p;
    }
    H[n] = i;
    F[n] = f;
  }
  private pop() {
    const H = this.heap,
      F = this.hf,
      r = H[0],
      li = H[--this.hn],
      lf = F[this.hn];
    let n = 0;
    for (;;) {
      let c = n * 2 + 1;
      if (c >= this.hn) break;
      if (c + 1 < this.hn && F[c + 1] < F[c]) c++;
      if (F[c] >= lf) break;
      H[n] = H[c];
      F[n] = F[c];
      n = c;
    }
    H[n] = li;
    F[n] = lf;
    return r;
  }
  /** Walkable polyline to a point (start excluded). Heads for the closest reachable spot if the point itself is not. */
  path(ax: number, ay: number, bx: number, by: number, r = 0.35, limit = 12000): { x: number; y: number }[] | null {
    r = Math.min(r, WALK_R);
    if (this.clearLine(ax, ay, bx, by, r)) return [{ x: bx, y: by }];
    const { vw, clear } = this;
    const s = this.corner(ax, ay);
    if (s < 0) return null;
    const t = this.corner(bx, by, 1),
      tx = clamp(Math.round(bx * SUB), 0, vw - 1),
      ty = clamp(Math.round(by * SUB), 0, this.vh - 1);
    const H = (x: number, y: number) => {
      const a = Math.abs(x - tx),
        b = Math.abs(y - ty);
      return Math.max(a, b) + 0.414 * Math.min(a, b);
    };
    const run = ++this.run;
    this.hn = 0;
    this.g[s] = 0;
    this.from[s] = -1;
    this.stamp[s] = run;
    this.push(s, H(s % vw, (s / vw) | 0));
    let best = s,
      bestH = 1e9,
      n = 0;
    while (this.hn > 0 && n++ < limit) {
      const i = this.pop();
      if (this.closed[i] === run) {
        n--;
        continue;
      }
      this.closed[i] = run;
      const x = i % vw,
        y = (i / vw) | 0,
        hh = H(x, y);
      if (hh < bestH) {
        bestH = hh;
        best = i;
      }
      if (i === t) break;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const j = i + dx + dy * vw;
          if (!clear[j] || this.closed[j] === run || (dx && dy && !this.diag(i, dx, dy))) continue;
          const g = this.g[i] + (dx && dy ? 1.414 : 1) + (clear[j] < 2 ? 0.5 : 0);
          if (this.stamp[j] === run && g >= this.g[j]) continue;
          this.stamp[j] = run;
          this.g[j] = g;
          this.from[j] = i;
          if (this.hn < this.heap.length - 1) this.push(j, g + H(x + dx, y + dy));
        }
    }
    const nodes: { x: number; y: number }[] = [];
    for (let i = best; i !== -1; i = this.from[i]) nodes.push({ x: (i % vw) / SUB, y: ((i / vw) | 0) / SUB });
    nodes.reverse();
    const end = nodes[nodes.length - 1];
    if (best === t && this.fits(bx, by, r) && this.clearLine(end.x, end.y, bx, by, r)) nodes.push({ x: bx, y: by });
    if (nodes.length === 1 && Math.hypot(end.x - ax, end.y - ay) < 0.3) return null;
    // String pulling: skip every corner we can see past.
    const out: { x: number; y: number }[] = [];
    let cx = ax,
      cy = ay,
      k = 0;
    while (k < nodes.length) {
      let far = k;
      for (let j = Math.min(nodes.length - 1, k + 48); j > k; j--)
        if (this.clearLine(cx, cy, nodes[j].x, nodes[j].y, r)) {
          far = j;
          break;
        }
      out.push(nodes[far]);
      cx = nodes[far].x;
      cy = nodes[far].y;
      k = far + 1;
    }
    return out;
  }
}

/** Grid ray walk on the sight map (one cell per unit). */
export function lineOfSight(
  sight: Uint8Array,
  w: number,
  h: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): boolean {
  let x = Math.floor(ax),
    y = Math.floor(ay);
  const ex = Math.floor(bx),
    ey = Math.floor(by),
    dx = Math.abs(bx - ax),
    dy = Math.abs(by - ay),
    sx = ax < bx ? 1 : -1,
    sy = ay < by ? 1 : -1;
  const tx = dx > 0 ? 1 / dx : 1e9,
    ty = dy > 0 ? 1 / dy : 1e9;
  // straight along a row never leaves it, not even from exactly on its edge
  let mx = dx > 0 ? (sx > 0 ? x + 1 - ax : ax - x) * tx : 1e9,
    my = dy > 0 ? (sy > 0 ? y + 1 - ay : ay - y) * ty : 1e9;
  for (let i = 0; i < 260; i++) {
    if (x === ex && y === ey) return true;
    if (mx < my) {
      mx += tx;
      x += sx;
    } else {
      my += ty;
      y += sy;
    }
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    if (sight[x + y * w] && !(x === ex && y === ey)) return false;
  }
  return true;
}
