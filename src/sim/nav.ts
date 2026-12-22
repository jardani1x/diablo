import { clamp } from '../core/math';

/** Navigation grid at half-unit resolution with clearance, A*, line walks and a flow field toward the player. */
export const SUB = 2;
export class Nav {
  w: number; h: number; block: Uint8Array; clear: Uint8Array; private flow: Uint16Array; private fq: Int32Array; flowStamp = -1; private flowI = -1;
  private g: Float32Array; private from: Int32Array; private stamp: Uint32Array; private closed: Uint32Array; private run = 0; private heap: Int32Array; private hf: Float32Array; private hn = 0;
  constructor(w: number, h: number) { this.w = w * SUB; this.h = h * SUB; const n = this.w * this.h; this.block = new Uint8Array(n); this.clear = new Uint8Array(n); this.flow = new Uint16Array(n).fill(65535); this.fq = new Int32Array(n); this.g = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Uint32Array(n); this.closed = new Uint32Array(n); this.heap = new Int32Array(n * 2 + 16); this.hf = new Float32Array(n * 2 + 16); }
  idx(x: number, y: number) { return clamp(Math.floor(x * SUB), 0, this.w - 1) + clamp(Math.floor(y * SUB), 0, this.h - 1) * this.w; }
  blocked(x: number, y: number) { const a = Math.floor(x * SUB), b = Math.floor(y * SUB); return a < 0 || b < 0 || a >= this.w || b >= this.h || this.block[a + b * this.w] === 1; }
  setRect(x0: number, y0: number, x1: number, y1: number, v: number) { for (let y = Math.max(0, Math.floor(y0 * SUB)); y < Math.min(this.h, Math.ceil(y1 * SUB)); y++) for (let x = Math.max(0, Math.floor(x0 * SUB)); x < Math.min(this.w, Math.ceil(x1 * SUB)); x++) this.block[x + y * this.w] = v; }
  setCircle(cx: number, cy: number, r: number, v: number) { for (let y = Math.max(0, Math.floor((cy - r) * SUB)); y <= Math.min(this.h - 1, Math.floor((cy + r) * SUB)); y++) for (let x = Math.max(0, Math.floor((cx - r) * SUB)); x <= Math.min(this.w - 1, Math.floor((cx + r) * SUB)); x++) if (Math.hypot((x + 0.5) / SUB - cx, (y + 0.5) / SUB - cy) <= r + 0.05) this.block[x + y * this.w] = v; }
  /** Chebyshev distance to the nearest blocked cell, capped; used to keep fat units out of thin gaps. */
  buildClearance() {
    const { w, h, block: b, clear: c } = this; for (let i = 0; i < c.length; i++) c[i] = b[i] ? 0 : 9;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = x + y * w; if (!c[i]) continue; let m: number = c[i]; if (x === 0 || y === 0 || x === w - 1 || y === h - 1) m = 1; else m = Math.min(m, c[i - 1] + 1, c[i - w] + 1, c[i - w - 1] + 1, c[i - w + 1] + 1); c[i] = m; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = x + y * w; if (!c[i] || x === w - 1 || y === h - 1 || x === 0 || y === 0) continue; c[i] = Math.min(c[i], c[i + 1] + 1, c[i + w] + 1, c[i + w + 1] + 1, c[i + w - 1] + 1); }
  }
  /** Can a disc of radius r stand here? */
  fits(x: number, y: number, r: number) {
    const x0 = Math.floor((x - r) * SUB), x1 = Math.floor((x + r) * SUB), y0 = Math.floor((y - r) * SUB), y1 = Math.floor((y + r) * SUB);
    for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) { if (a < 0 || b < 0 || a >= this.w || b >= this.h || this.block[a + b * this.w]) { const cx = clamp(x, a / SUB, (a + 1) / SUB), cy = clamp(y, b / SUB, (b + 1) / SUB); if ((cx - x) ** 2 + (cy - y) ** 2 < r * r) return false; } } return true;
  }
  /** Straight walk test for a disc. */
  clearLine(ax: number, ay: number, bx: number, by: number, r = 0.3) { const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d * 3); for (let i = 1; i <= n; i++) { const t = i / n; if (!this.fits(ax + (bx - ax) * t, ay + (by - ay) * t, r)) return false; } return true; }
  /** Move a disc with sliding. Returns the resolved position in out. */
  slide(x: number, y: number, dx: number, dy: number, r: number, out: { x: number; y: number }) {
    const l = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(l / 0.2)); dx /= n; dy /= n;
    for (let i = 0; i < n; i++) {
      if (this.fits(x + dx, y + dy, r)) { x += dx; y += dy; continue; } const ox = this.fits(x + dx, y, r), oy = this.fits(x, y + dy, r);
      if (ox && Math.abs(dx) > 1e-5) x += dx; else if (oy && Math.abs(dy) > 1e-5) y += dy;
      else { // nudge around corners
        const s = Math.hypot(dx, dy), px = -dy / (s || 1) * s * 0.7, py = dx / (s || 1) * s * 0.7; if (this.fits(x + px + dx * 0.3, y + py + dy * 0.3, r)) { x += px + dx * 0.3; y += py + dy * 0.3; } else if (this.fits(x - px + dx * 0.3, y - py + dy * 0.3, r)) { x -= px - dx * 0.3; y -= py - dy * 0.3; }
      }
    } out.x = x; out.y = y;
  }
  /** Nearest free spot for a disc, spiralling outward. */
  nearestFree(x: number, y: number, r = 0.4, max = 8): { x: number; y: number } | null {
    if (this.fits(x, y, r)) return { x, y }; for (let d = 0.25; d < max; d += 0.25) for (let a = 0; a < 16; a++) { const t = a * Math.PI / 8 + d; const nx = x + Math.cos(t) * d, ny = y + Math.sin(t) * d; if (this.fits(nx, ny, r)) return { x: nx, y: ny }; } return null;
  }
  // --- flow field -----------------------------------------------------------
  buildFlow(tx: number, ty: number, maxD = 110) {
    const i0 = this.idx(tx, ty); if (i0 === this.flowI) return; this.flowI = i0; const { w, flow, fq, clear } = this; flow.fill(65535); let a = 0, b = 0; flow[i0] = 0; fq[b++] = i0; const n = this.w * this.h;
    while (a < b) { const i = fq[a++], d = flow[i] + 1; if (d > maxD) break; const x = i % w; if (x > 0) { const j = i - 1; if (flow[j] === 65535 && clear[j] > 0) { flow[j] = d; fq[b++] = j; } } if (x < w - 1) { const j = i + 1; if (flow[j] === 65535 && clear[j] > 0) { flow[j] = d; fq[b++] = j; } } if (i >= w) { const j = i - w; if (flow[j] === 65535 && clear[j] > 0) { flow[j] = d; fq[b++] = j; } } if (i < n - w) { const j = i + w; if (flow[j] === 65535 && clear[j] > 0) { flow[j] = d; fq[b++] = j; } } }
  }
  resetFlow() { this.flowI = -1; }
  flowAt(x: number, y: number) { return this.flow[this.idx(x, y)]; }
  /** Direction that descends the flow field, preferring open cells. */
  flowDir(x: number, y: number, out: { x: number; y: number }, r = 0.4): boolean {
    const cx = Math.floor(x * SUB), cy = Math.floor(y * SUB); let best = 1e9, bx = 0, by = 0; const need = r > 0.6 ? 2 : 1; const here = this.flow[this.idx(x, y)]; if (here === 65535) return false;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { if (!dx && !dy) continue; const a = cx + dx, b = cy + dy; if (a < 0 || b < 0 || a >= this.w || b >= this.h) continue; const i = a + b * this.w; const f = this.flow[i]; if (f === 65535 || this.clear[i] < 1) continue; const s = f + (this.clear[i] < need ? 2.5 : 0) + (this.clear[i] < need + 1 ? 0.6 : 0) - Math.hypot(dx, dy) * 0.2; if (s < best) { const mx = (cx + dx * 0.5 + 0.5) / SUB, my = (cy + dy * 0.5 + 0.5) / SUB; if (this.blocked(mx, my)) continue; best = s; bx = (a + 0.5) / SUB - x; by = (b + 0.5) / SUB - y; } }
    if (best > 1e8) return false; const l = Math.hypot(bx, by) || 1; out.x = bx / l; out.y = by / l; return true;
  }
  // --- A* -------------------------------------------------------------------
  private push(i: number, f: number) { let n = this.hn++; const H = this.heap, F = this.hf; while (n > 0) { const p = (n - 1) >> 1; if (F[p] <= f) break; H[n] = H[p]; F[n] = F[p]; n = p; } H[n] = i; F[n] = f; }
  private pop() { const H = this.heap, F = this.hf, r = H[0]; const li = H[--this.hn], lf = F[this.hn]; let n = 0; for (;;) { let c = n * 2 + 1; if (c >= this.hn) break; if (c + 1 < this.hn && F[c + 1] < F[c]) c++; if (F[c] >= lf) break; H[n] = H[c]; F[n] = F[c]; n = c; } H[n] = li; F[n] = lf; return r; }
  /** Path as a list of world points (excluding start). Falls back to the closest reachable cell. */
  path(ax: number, ay: number, bx: number, by: number, r = 0.35, limit = 9000): { x: number; y: number }[] | null {
    if (this.clearLine(ax, ay, bx, by, r)) return [{ x: bx, y: by }]; const { w, h, clear } = this; const s = this.idx(ax, ay), t = this.idx(bx, by); const tx = t % w, ty = (t / w) | 0; const need = 1; this.run++; const run = this.run; this.hn = 0; this.g[s] = 0; this.from[s] = -1; this.stamp[s] = run; this.push(s, 0); let best = s, bestH = 1e9, n = 0;
    while (this.hn > 0 && n++ < limit) { const i = this.pop(); if (this.closed[i] === run) continue; this.closed[i] = run; const x = i % w, y = (i / w) | 0; const hx = Math.abs(x - tx), hy = Math.abs(y - ty); const hh = Math.max(hx, hy) + 0.414 * Math.min(hx, hy); if (hh < bestH) { bestH = hh; best = i; } if (i === t) break;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = nx + ny * w; if (clear[j] < need || this.closed[j] === run) continue; if (dx && dy && (clear[x + dx + y * w] < 1 || clear[x + (y + dy) * w] < 1)) continue; const g = this.g[i] + (dx && dy ? 1.414 : 1) + (clear[j] < 2 ? 0.9 : 0); if (this.stamp[j] === run && g >= this.g[j]) continue; this.stamp[j] = run; this.g[j] = g; this.from[j] = i; const ax2 = Math.abs(nx - tx), ay2 = Math.abs(ny - ty); this.push(j, g + Math.max(ax2, ay2) + 0.414 * Math.min(ax2, ay2)); } }
    if (best === s) return null; const cells: { x: number; y: number }[] = []; for (let i = best; i !== -1 && i !== s; i = this.from[i]) cells.push({ x: (i % w + 0.5) / SUB, y: (((i / w) | 0) + 0.5) / SUB }); cells.reverse(); if (best === t) cells[cells.length - 1] = { x: bx, y: by };
    // string pulling
    const out: { x: number; y: number }[] = []; let cx = ax, cy = ay, k = 0; while (k < cells.length) { let far = k; for (let j = Math.min(cells.length - 1, k + 40); j > k; j--) if (this.clearLine(cx, cy, cells[j].x, cells[j].y, r)) { far = j; break; } out.push(cells[far]); cx = cells[far].x; cy = cells[far].y; k = far + 1; } return out;
  }
}
/** Sight grid at unit resolution. */
export function lineOfSight(sight: Uint8Array, w: number, h: number, ax: number, ay: number, bx: number, by: number): boolean {
  let x = Math.floor(ax), y = Math.floor(ay); const ex = Math.floor(bx), ey = Math.floor(by); const dx = Math.abs(bx - ax), dy = Math.abs(by - ay); const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1; const tx = dx > 0 ? 1 / dx : 1e9, ty = dy > 0 ? 1 / dy : 1e9; let mx = (sx > 0 ? x + 1 - ax : ax - x) * tx, my = (sy > 0 ? y + 1 - ay : ay - y) * ty;
  for (let i = 0; i < 200; i++) { if (x === ex && y === ey) return true; if (mx < my) { mx += tx; x += sx; } else { my += ty; y += sy; } if (x < 0 || y < 0 || x >= w || y >= h) return false; if (sight[x + y * w] && !(x === ex && y === ey)) return false; } return true;
}
