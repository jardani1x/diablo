/* The charts. A small round one under glass in the corner: it slides beneath the hero, and ground lights up on it when somebody first walks there.
   And the map page: the country as it was painted, bright round the lantern, blue where it is only remembered, gold where it is new. Both are made by tools/packcharts.py. */
#include "game.h"
#define CELLS 1296                      /* squares of 2 m, 36 to the row, the same ones the save remembers */
VS chart_vs; u8 opt_map = 1, chart_have; int chart_y = -66;
static u8 SLOWMEM lit[2048], SLOWMEM news[2048]; static u32 SLOWMEM gl[512];
typedef struct { u16 c; s16 t; } Found; static Found SLOWMEM fq[128]; static int fn, dirty, jr = -1, jx, jy, sx0, sy0_, bank; static u32 rest; u32 chart_outs; /* times it had to make room */
/* what each kind of ground is drawn as: [dark, remembered, cooling, just found][far, near the lantern][six tones of ground, near wall, far wall] */
static u8 LUT[64] = {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 3, 4, 5, 6, 7, 8, 9, 3, 4, 5, 6, 7, 7, 9, 14, 4, 5, 6, 7, 7, 7, 9, 14, 4, 5, 6, 7, 7, 14, 14, 14, 9, 9, 10, 14, 14, 15, 14, 15, 9, 9, 10, 14, 14, 15, 14, 15};
/* one row of eight tiles. Only the smoke is drawn on: 1 far from the hero, 2 near */
FAST static void glass_row(u32 *d, const u32 *t, const u16 *s, int W, int H, int x0, int y0) {
  for (int y = 0; y < 8; y++, y0++) { const u16 *r = s + y0 * W; int in = y0 >= 0 && y0 < H; for (int c = 0; c < 8; c++) { u32 w = t[c * 8 + y], o = 0; if (w) { int x = x0 + c * 8; for (int i = 0; i < 32; i += 4, x++) { u32 k = w >> i & 15; if (k - 1 < 2) { u32 n = (k - 1) << 3; k = 1; if (in && (u32)x < (u32)W) { u32 q = r[x], l = lit[q & 0x7ff]; if (l) k = LUT[l << 4 | n | q >> 11]; } } o |= k << i; } } d[c * 8 + y] = o; } } }
static void dot(int x, int y, int c) { if ((u32)x < 64 && (u32)y < 64 && (x - 32) * (x - 32) + (y - 32) * (y - 32) < 930) { u32 *p = &gl[((y >> 3) * 8 + (x >> 3)) * 8 + (y & 7)]; int i = (x & 7) * 4; *p = (*p & ~(15u << i)) | (u32)c << i; } }
static void blob(int x, int y, int c) { for (int b = -2; b <= 2; b++) for (int a = -2; a <= 2; a++) if (ABS(a) + ABS(b) < 4) dot(x + a, y + b, ABS(a) < 2 && ABS(b) < 2 ? c : 1); }
static int at_x(fx x, fx y, int k) { return (((x - y) >> 8) - Z->ox) / k; }
static int at_y(fx x, fx y, int k) { return ((((x + y) * 11) >> 12) - Z->oy) / k; }
static int known(fx x, fx y) { int q = (x >> 13) + (y >> 13) * 36; return S.seen[zone_id][q >> 3] >> (q & 7) & 1; }
static void marks(void) {
  const ZoneD *z = Z; int ox = 32 - jx, oy = 32 - jy; for (int i = 0; i < z->nex; i++) { fx x = z->ex[i].x << 4, y = z->ex[i].y << 4; if (known(x, y)) blob(ox + at_x(x, y, 10), oy + at_y(x, y, 10), 11); } if (z->wx > 0 && S.ways >> zone_id & 1) blob(ox + at_x(z->wx << 4, z->wy << 4, 10), oy + at_y(z->wx << 4, z->wy << 4, 10), 12);
  fx gx, gy; if (objective(&gx, &gy)) { int x = at_x(gx, gy, 10) - jx, y = at_y(gx, gy, 10) - jy, r = isqrt(x * x + y * y); if (r > 27) { x = x * 27 / r; y = y * 27 / r; } blob(32 + x, 32 + y, 13); }
  dot(32, 32, 15); dot(31, 32, 15); dot(33, 32, 15); dot(32, 31, 15); dot(32, 33, 15); }
/* ------------------------------------------------ what is lit */
void chart_zone(void) { for (int i = 0; i < 2048; i++) { lit[i] = i < CELLS && S.seen[zone_id][i >> 3] >> (i & 7) & 1; news[i] = 0; } fn = 0; dirty = 1; jr = -1; chart_y = -66; }
void chart_found(int q) { news[q] = 1; if (fn < 128) { fq[fn].c = q; fq[fn].t = -2 * fn; if (fq[fn].t < -40) fq[fn].t = -40; fn++; } else lit[q] = 1; }
static void cool(void) { if (opt_map && chart_y < 0 && fn < 64) return; /* new ground waits to glow until the glass can be seen */ int n = 0; for (int i = 0; i < fn; i++) { int t = ++fq[i].t, c = fq[i].c; if (t == 1) { lit[c] = 3; dirty = 1; } else if (t == 26) { lit[c] = 2; dirty = 1; } else if (t >= 70) { lit[c] = 1; dirty = 1; continue; } fq[n++] = fq[i]; } fn = n; }
/* Its picture memory is only borrowed: when a creature needs it, video.c takes it back, and the glass stays away for a while. */
void chart_lost(void) { chart_have = 0; jr = -1; dirty = 1; }
void chart_evicted(void) { chart_lost(); rest = clock_ + 240; chart_outs++; }
static void colours(void) { bank = zone_id != Z_OSSUARY2 ? 7 : S.watch != 1 ? PB_ALLY2 : S.cls != C_DRUID ? PB_ALLY : PB_FIRE; if (bank != PB_FIRE) q_copy(charts[zone_id].pal, 0x05000200 + bank * 32, 8); /* with no bank to spare it is drawn in the colours of fire, which run dark to bright as well */ }
/* once a frame, before anybody else is drawn: move, draw a strip or two of the next picture, and put the glass in front of everything */
void chart_frame(int show, int low) {
  cool(); int to = show && opt_map && chart_have ? low ? 18 : 3 : -66; chart_y += chart_y < to ? MIN(to - chart_y, chart_y < 0 ? 4 : 1) : chart_y > to ? -MIN(chart_y - to, chart_y > 3 && to > 0 ? 1 : 4) : 0;
  if (!opt_map || (!show && chart_y <= -66)) { if (chart_vs.cap) { vs_free(&chart_vs); chart_lost(); } return; } if (!chart_vs.cap && ((s32)(clock_ - rest) < 0 || vs_alloc(&chart_vs, 64) < 0)) { chart_y = -66; return; }
  int tile = vs_alloc(&chart_vs, 64); const ChartD *c = &charts[zone_id]; if (jr < 0) { int x = at_x(U[0].x, U[0].y, 10), y = at_y(U[0].x, U[0].y, 10); if (dirty || x != sx0 || y != sy0_ || !(clock_ & 63)) { jx = x; jy = y; jr = 0; dirty = 0; } }
  static u32 late; static u8 held, turn; int busy = dbg[1] != late && ++held < 5; late = dbg[1]; if (!busy) held = 0; turn++; /* nothing is drawn just after a frame that came late, and little in a fight; but a slow machine must get its map too, so it never waits for long */
  if (jr >= 0 && !busy && !(combat_now() && turn & 1)) { for (int n = combat_now() ? 1 : 2; n && jr < 8; n--, jr++) glass_row(gl + jr * 64, (const u32 *)glass_bin + jr * 64, c->sml, c->sw, c->sh, jx - 32, jy - 32 + jr * 8); if (jr == 8) { marks(); q_copy(gl, VRAM_OBJ + tile * 32, 512); jr = -1; sx0 = jx; sy0_ = jy; if (!chart_have) { chart_have = 1; colours(); } } }
  /* See-through, with a hole of the same shape in the lantern's dark; but in the bright town, where all of it is known, the ground would shine through and drown it, so there it is solid. */
  if (chart_have && chart_y > -64) { if (zone_id == Z_LANTHORN) obj(173, chart_y, 0, 3, tile, bank, 0, 0); else { obj(173, chart_y, 0, 3, tile, bank, 0, OF_BLEND); obj(173, chart_y, 0, 3, tile, bank, 0, OF_WIN); } } }
/* ------------------------------------------------ the map page */
#define EDGE 12
#define PW (240 - 2 * EDGE)
#define PH (160 - 2 * EDGE)
FAST static void lay(u16 *d, const u8 *b, const u16 *c, int W, const u8 *st) { for (int y = 0; y < PH; y++) { for (int x = PW / 2; x; x--) { u32 q = *c++, l = st[q & 0x7ff], p = *b++, o = l ? l + p : 40 + (q >> 11); q = *c++; l = st[q & 0x7ff]; p = *b++; *d++ = o | (l ? l + p : 40 + (q >> 11)) << 8; } d += EDGE; b += W - PW; c += W - PW; } }
static void ink_text(int x, int y, const char *s, int c) { x = CLAMP(x, EDGE + 3, 240 - EDGE - 3 - text_w(small, s)); text8(small, x - 1, y - 1, s, 0); text8(small, x, y - 1, s, 0); text8(small, x - 1, y, s, 0); text8(small, x, y, s, c); }
static void pin(int x, int y, int c) { if (x < 4 || y < 4 || x > 235 || y > 155) return; box8(x - 2, y - 3, 5, 7, 2); box8(x - 3, y - 2, 7, 5, 2); box8(x - 1, y - 2, 3, 5, c); box8(x - 2, y - 1, 5, 3, c); }
static int hero_px, hero_py;
static void label(int x, int y, const char *s, int c) { if (x < EDGE || y < EDGE || x > 240 - EDGE || y > 160 - EDGE) return; int w = text_w(small, s) / 2, up = y >= 46; if (ABS(hero_px - CLAMP(x, EDGE + 3 + w, 237 - EDGE - w)) < w + 7) { int d = hero_py - y; if (up && d < 3 && d > -24) up = 0; else if (!up && d > -3 && d < 24 && y > 40) up = 1; } ink_text(x - w, up ? y - 17 : y + 5, s, c); }
static u16 mix(int a, int b, int k) { int r = (a & 31) + ((((b & 31) - (a & 31)) * k) >> 8), g = (a >> 5 & 31) + ((((b >> 5 & 31) - (a >> 5 & 31)) * k) >> 8), l = (a >> 10 & 31) + ((((b >> 10 & 31) - (a >> 10 & 31)) * k) >> 8); return r | g << 5 | l << 10; }
void map_screen(void) {
  play(S_UI_PAGE); const ZoneD *z = Z; const ChartD *c = &charts[zone_id]; const u16 *pal = c->pal + 16; Unit *h = &U[0]; screen_open((const u8 *)pal); u8 *st = (u8 *)gl; int hx = h->x >> 12, hy = h->y >> 12, hot = 0; /* the small chart's own memory serves for this */
  for (int i = 0; i < 2048; i++) { st[i] = 0; if (i >= CELLS || !(S.seen[zone_id][i >> 3] >> (i & 7) & 1)) continue; int dx = (i % 36) * 2 + 1 - hx, dy = i / 36 * 2 + 1 - hy; st[i] = dx * dx + dy * dy < 30 ? 128 : news[i] ? 192 : 64; hot |= st[i] == 192; }
  const int mx = c->bw - PW, my = c->bh - PH, X = at_x(h->x, h->y, 4), Y = at_y(h->x, h->y, 4); int fx_ = CLAMP(X - PW / 2, 0, mx) << 8, fy_ = CLAMP(Y - PH / 2, 0, my) << 8, vx = 0, vy = 0, sx = -1, sy = -1, redo = 1, f = 0, glow = 0;
  for (;;) {
    int x0 = fx_ >> 8, y0 = fy_ >> 8; if (redo || x0 != sx || y0 != sy) { redo = 0; sx = x0; sy = y0; int o = y0 * c->bw + x0; lay((u16 *)(canvas + EDGE * 240 + EDGE), c->big + o, c->cel + o, c->bw, st); x0 -= EDGE; y0 -= EDGE; int px, py; hero_px = X - x0; hero_py = Y - y0;
#define AT(a, b) (px = at_x(a, b, 4) - x0, py = at_y(a, b, 4) - y0)
      for (int i = 0; i < z->nex; i++) { fx a = z->ex[i].x << 4, b = z->ex[i].y << 4; if (known(a, b)) { AT(a, b); pin(px, py, INK_GREEN); label(px, py, z->ex[i].to < 0 ? "The Weald" : zones[z->ex[i].to].name, INK_GREEN); } } if (z->wx > 0 && S.ways >> zone_id & 1) { AT(z->wx << 4, z->wy << 4); pin(px, py, INK_BLUE); }
      if (zone_id == Z_LANTHORN) for (int i = 0; i < people_n; i++) { int m = quest_mark(people[i].who); AT(people[i].x << 4, people[i].y << 4); pin(px, py, m ? INK_ORANGE : INK_CREAM); label(px, py, npcs[people[i].who].name, m ? INK_ORANGE : INK_CREAM); }
      { fx a, b; if (objective(&a, &b)) { AT(a, b); px = CLAMP(px, EDGE + 6, 233 - EDGE); py = CLAMP(py, EDGE + 6, 153 - EDGE); frame8(px - 6, py - 6, 13, 13, 2); frame8(px - 5, py - 5, 11, 11, 57); frame8(px - 4, py - 4, 9, 9, 57); } } px = X - x0; py = Y - y0; if (px > 6 && py > 6 && px < 234 && py < 154) { box8(px - 2, py - 5, 5, 11, 2); box8(px - 5, py - 2, 11, 5, 2); box8(px - 1, py - 4, 3, 9, 56); box8(px - 4, py - 1, 9, 3, 56); }
      ink_text(16, 14, z->name, INK_GOLD); char b[40]; if (zone_id != Z_LANTHORN) { put(num(b, left_in_zone()), " still walking"); ink_text(240, 14, b, INK_CREAM - 1); } ink_text(240, 133, opt_map ? "A  corner map: on" : "A  corner map: off", INK_CREAM - 1);
      copy32(chartframe_bin, canvas, EDGE * 60); copy32(chartframe_bin + (160 - EDGE) * 240, canvas + (160 - EDGE) * 240, EDGE * 60); for (int y = EDGE; y < 160 - EDGE; y++) { copy32(chartframe_bin + y * 240, canvas + y * 240, EDGE / 4); copy32(chartframe_bin + y * 240 + 240 - EDGE, canvas + y * 240 + 240 - EDGE, EDGE / 4); } screen_show(); }
    else vid_wait();
    /* only colours move while the map is still: the lantern breathes, new ground cools from gold, and the marks beat */
    f++; if (!(f & 3)) { glow += (rn(60) - glow) >> 2; for (int i = 0; i < 64; i++) PAL_BG[128 + i] = mix(pal[128 + i], pal[64 + i], glow); } if (hot && f > 24 && f < 156 && f & 1) for (int i = 0; i < 64; i++) PAL_BG[192 + i] = mix(pal[192 + i], pal[64 + i], (f - 24) * 2 > 256 ? 256 : (f - 24) * 2); PAL_BG[56] = f & 16 ? 0x67ff : 0x213d; PAL_BG[57] = mix(0x1a1d, 0x4b7f, 128 + (SIN(f * 6) >> 5));
    keys(); int dx = (key & K_RIGHT ? 1 : 0) - (key & K_LEFT ? 1 : 0), dy = (key & K_DOWN ? 1 : 0) - (key & K_UP ? 1 : 0); vx += (dx * 900 - vx) >> 2; vy += (dy * 640 - vy) >> 2; if (!dx && ABS(vx) < 64) vx = 0; if (!dy && ABS(vy) < 64) vy = 0; fx_ = CLAMP(fx_ + vx, 0, mx << 8); fy_ = CLAMP(fy_ + vy, 0, my << 8);
    if (hit & K_A) { opt_map ^= 1; opt_save(); play(S_UI_CLICK); redo = 1; } else if (hit & (K_B | K_SELECT | K_START)) break; }
  for (int i = 0; i < CELLS; i++) news[i] = 0; play(S_UI_PAGE); screen_close(); hit = 0; }
