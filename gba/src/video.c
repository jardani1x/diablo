/* The picture. A painted map streamed into a ring of tiles as the camera moves; cut-outs of scenery laid back over whoever walks behind it; hardware sprites; a lantern's edge; fades and the dawn. */
#include "game.h"
#define RING_W 31
#define RING_H 21
#define OV0 652
#define OVN 116
#define SB(n) ((volatile u16 *)(0x06000000 + (n) * 0x800))
#define DYN0 FX_TILES
const ZoneD *Z; int cam_x, cam_y, shake, dawn_k; static int tx0, ty0, loaded; static u8 m31[256], m21[256]; static const u16 *night; static u16 SLOWMEM pal_now[192]; static u8 pal_dirty; static int dawn_shown = -1;
/* ------------------------------------------------ copies that must wait for the beam to be out of the way */
typedef struct { const void *s; u32 d; u16 n; } Copy; static Copy SLOWMEM Q[160]; static int qn; static u16 oam[512] __attribute__((aligned(4))); int oam_n; static int aff_n; static int sx_, sy_;
void q_copy(const void *s, u32 d, int w) { if (qn < 160) { Q[qn].s = s; Q[qn].d = d; Q[qn++].n = w; } }
/* ------------------------------------------------ the map ring */
FAST static void load_run(int x, int y, int dx, int dy, int n) {
  const ZoneD *z = Z; volatile u16 *map = SB(31);
  while (n--) { int s = m31[x] + RING_W * m21[y]; copy32(z->til + z->cel[x + y * z->tw] * 64, (void *)(0x06000000 + s * 64), 16); map[(x & 31) + (y & 31) * 32] = s; x += dx; y += dy; }
}
static void ring_all(void) { for (int y = 0; y < RING_H; y++) load_run(tx0, ty0 + y, 1, 0, RING_W); loaded = 1; }
static void ring_move(int nx, int ny) {
  if (!loaded || ABS(nx - tx0) > 4 || ABS(ny - ty0) > 4) { tx0 = nx; ty0 = ny; ring_all(); return; }
  while (tx0 < nx) { tx0++; load_run(tx0 + RING_W - 1, ty0, 0, 1, RING_H); } while (tx0 > nx) { tx0--; load_run(tx0, ty0, 0, 1, RING_H); }
  while (ty0 < ny) { ty0++; load_run(tx0, ty0 + RING_H - 1, 1, 0, RING_W); } while (ty0 > ny) { ty0--; load_run(tx0, ty0, 1, 0, RING_W); }
}
/* ------------------------------------------------ scenery in front of people */
static u8 SLOWMEM ov_slot[12000]; static u16 SLOWMEM ov_id[OVN]; static u32 SLOWMEM ov_used[OVN]; static u16 SLOWMEM ov_cell[2][240], SLOWMEM ov_val[240]; static int ov_n[2], ov_f; static u32 ov_t; static u8 SLOWMEM ov_mark[32 * 32]; static int ov_hand;
void ov_begin(void) { ov_f ^= 1; ov_n[ov_f] = 0; ov_t++; }
FAST static int ov_tile(int id) {
  int s = ov_slot[id]; if (s != 255) { ov_used[s] = ov_t; return s; }
  for (int i = 0; i < OVN; i++) { ov_hand = ov_hand + 1 >= OVN ? 0 : ov_hand + 1; if (ov_used[ov_hand] + 1 < ov_t) { s = ov_hand; if (ov_id[s] != 0xffff) ov_slot[ov_id[s]] = 255; ov_id[s] = id; ov_slot[id] = s; ov_used[s] = ov_t; q_copy(Z->ovt + id * 64, 0x06000000 + (OV0 + s) * 64, 16); return s; } } return -1; }
FAST int spr_behind(const Spr *s, int fr, int x, int y, int ground) {
  const u8 *pc = (const u8 *)s + s->f[fr].poff; int np = s->f[fr].np, back = 0, wx = cam_x >> 3, wy = cam_y >> 3; const ZoneD *z = Z; static const u8 PW[3][4] = {{1, 2, 4, 8}, {2, 4, 4, 8}, {1, 1, 2, 4}}, PH[3][4] = {{1, 2, 4, 8}, {1, 1, 2, 4}, {2, 4, 4, 8}}; int f = ov_f;
  for (; np--; pc += 4) { int px = x + (s8)pc[0] + cam_x, py = y + (s8)pc[1] + cam_y, sh = pc[2] & 3, sz = pc[2] >> 2, cx0 = px >> 3, cy0 = py >> 3, cx1 = (px + PW[sh][sz] * 8 - 1) >> 3, cy1 = (py + PH[sh][sz] * 8 - 1) >> 3;
    cx0 = MAX(cx0, wx); cy0 = MAX(cy0, wy); cx1 = MIN(cx1, wx + 30); cy1 = MIN(cy1, wy + 20);
    for (int cy = cy0; cy <= cy1; cy++) { const u16 *o = z->ovi + cy * z->tw + cx0; for (int cx = cx0; cx <= cx1; cx++, o++) { int i = *o; if (!i) continue; const u16 *d = z->ovd + i; int n = *d++; while (n && d[0] <= ground + 2) { d += 2; n--; } if (!n) continue; back = 1; int c = (cx & 31) + (cy & 31) * 32; if (ov_mark[c] == (u8)ov_t) continue; int t = ov_tile(d[1]); if (t < 0 || ov_n[f] >= 240) continue; ov_mark[c] = (u8)ov_t; ov_cell[f][ov_n[f]] = c; ov_val[ov_n[f]++] = OV0 + t; } } }
  return back; }
static void ov_flush(void) { volatile u16 *m = SB(30); int o = ov_f ^ 1; for (int i = 0; i < ov_n[o]; i++) m[ov_cell[o][i]] = OV0 - 1; ov_n[o] = 0; for (int i = 0; i < ov_n[ov_f]; i++) m[ov_cell[ov_f][i]] = ov_val[i]; }
/* ------------------------------------------------ sprites */
FAST void obj(int x, int y, int shape, int size, int tile, int pal, int prio, int fl) {
  if (oam_n >= 128 || x <= -64 || x >= 240 || y <= -64 || y >= 160) return; u16 *o = oam + oam_n++ * 4; o[0] = (y & 255) | (fl & OF_BLEND ? 0x400 : fl & OF_WIN ? 0x800 : 0) | shape << 14; o[1] = (x & 511) | (fl & OF_FLIP ? 0x1000 : 0) | (fl & OF_VFLIP ? 0x2000 : 0) | size << 14; o[2] = tile | prio << 10 | pal << 12; }
int aff(int ang, int kx, int ky) { /* angle in 256ths, size in 256ths */
  if (aff_n >= 32) return -1; int m = aff_n++; s16 *o = (s16 *)oam + m * 16; int ix = kx ? 65536 / kx : 32767, iy = ky ? 65536 / ky : 32767, c = COS(ang), s = SIN(ang); o[3] = (c * ix) >> 12; o[7] = (s * ix) >> 12; o[11] = (-s * iy) >> 12; o[15] = (c * iy) >> 12; return m; }
int aff_left(void) { return 32 - aff_n; }
void obj_aff(int x, int y, int shape, int size, int tile, int pal, int prio, int fl, int m) { /* x, y: the middle; drawn at double area so nothing is clipped */
  if (m < 0) return; static const u8 W[3][4] = {{8, 16, 32, 64}, {16, 32, 32, 64}, {8, 8, 16, 32}}, H[3][4] = {{8, 16, 32, 64}, {8, 8, 16, 32}, {16, 32, 32, 64}}; int w = W[shape][size], h = H[shape][size]; x -= w; y -= h; if (oam_n >= 128 || x <= -w * 2 || x >= 240 || y <= -h * 2 || y >= 160) return;
  u16 *o = oam + oam_n++ * 4; o[0] = (y & 255) | 0x300 | (fl & OF_BLEND ? 0x400 : 0) | shape << 14; o[1] = (x & 511) | m << 9 | size << 14; o[2] = tile | prio << 10 | pal << 12; }
/* A circle on the ground, from a quarter of one: four mirrored pieces. r8 is the reach in pixels across, times 8. */
void ring(int x, int y, int r8, int tile, int pal, int fl) {
  int k = (r8 * 256) / (63 * 8); k = CLAMP(k, 8, 500);
  for (int q = 0; q < 4; q++) { if (aff_n >= 32 || oam_n >= 128) return; int m = aff_n++; s16 *o = (s16 *)oam + m * 16; int i = 65536 / k; o[3] = q & 1 ? -i : i; o[7] = 0; o[11] = 0; o[15] = q & 2 ? -i : i; int h = (32 * k) >> 8, cx = q & 1 ? x - h : x + h, cy = q & 2 ? y - h : y + h; int e = k > 256 ? 64 : 32; cx -= e; cy -= e; if (cx <= -e * 2 || cx >= 240 || cy <= -e * 2 || cy >= 160) continue; /* the wide kind costs twice as much of the line's time, so only when it must */
    u16 *a = oam + oam_n++ * 4; a[0] = (cy & 255) | (e > 32 ? 0x300 : 0x100) | (fl & OF_BLEND ? 0x400 : 0); a[1] = (cx & 511) | m << 9 | 3 << 14; a[2] = tile | 3 << 10 | pal << 12; } }
/* tile memory for whoever is on the screen, handed out four tiles at a time */
#define GR ((1024 - DYN0) / 4)
static u8 SLOWMEM gran[GR];
void vs_free(VS *v) { if (v->cap) { for (int i = 0; i < v->cap; i++) gran[v->at + i] = 0; v->cap = 0; } v->fr = -1; }
static int vs_find(VS *v, int tiles) { int need = (tiles + 3) >> 2, run = 0; for (int i = 0; i < GR; i++) { run = gran[i] ? 0 : run + 1; if (run == need) { v->at = i - need + 1; v->cap = need; for (int k = v->at; k <= i; k++) gran[k] = 1; v->fr = -1; return 1; } } return 0; }
static int vs_take(VS *v, int tiles) {
  if (vs_find(v, tiles)) return 1; if (v == &chart_vs) return 0; Unit *me = 0; for (int i = 0; i < MAXU; i++) if (v == &U[i].vs) me = &U[i]; if (me && me->dead) return 0;
  for (;;) { Unit *old = 0; for (int i = 1; i < MAXU; i++) { Unit *u = &U[i]; if (u->on && u->dead && u->vs.cap && u->t > 60 && u->def != M_WICKLING && (!old || u->t > old->t)) old = u; } if (!old) break; vs_free(&old->vs); old->t = 460; if (vs_find(v, tiles)) return 1; } /* first the longest dead make room for the living */
  if (!chart_vs.cap) return 0; vs_free(&chart_vs); if (chart_have && chart_y > -64) { oam[0] = 0x200; if (zone_id != Z_LANTHORN) oam[4] = 0x200; } chart_evicted(); return vs_find(v, tiles); } /* the chart in the corner makes room for the living */
int vs_alloc(VS *v, int tiles) { return (v->cap || vs_take(v, tiles)) ? DYN0 + v->at * 4 : -1; }
FAST void spr_draw(const Spr *s, int fr, VS *v, int x, int y, int pal, int prio, int fl) {
  int nt = s->f[fr].nt; if (!nt) return; if (!v->cap && !vs_take(v, s->most)) return; int base = DYN0 + v->at * 4; if (v->fr != fr) { if (qn >= 150) { if (v->fr < 0) return; fr = v->fr; nt = s->f[fr].nt; } else { q_copy((const u8 *)s + s->f[fr].off, VRAM_OBJ + base * 32, nt * 8); v->fr = fr; } }
  const u8 *pc = (const u8 *)s + s->f[fr].poff; for (int n = s->f[fr].np; n; n--, pc += 4) obj(x + (s8)pc[0], y + (s8)pc[1], pc[2] & 3, pc[2] >> 2, base + pc[3], pal, prio, fl); }
FAST int to_sx(fx x, fx y) { return (((x - y) << 4) >> 12) - sx_; }
FAST int to_sy(fx x, fx y) { return (((x + y) * 11) >> 12) - sy_; }
/* ------------------------------------------------ colours */
static u16 mixc(int a, int b, int k) { int r = (a & 31) + ((((b & 31) - (a & 31)) * k) >> 8), g = (a >> 5 & 31) + ((((b >> 5 & 31) - (a >> 5 & 31)) * k) >> 8), l = (a >> 10 & 31) + ((((b >> 10 & 31) - (a >> 10 & 31)) * k) >> 8); return r | g << 5 | l << 10; }
void set_dawn(int k) { dawn_k = k; }
static void colours(void) {
  static u8 fl; static int hot; if (dawn_k != dawn_shown) { int d = dawn_k - dawn_shown; if (dawn_shown < 0) d = 0; int step = CLAMP(d, -4, 4); dawn_shown = dawn_shown < 0 ? dawn_k : dawn_shown + step; for (int i = 0; i < 191; i++) pal_now[i + 1] = mixc(night[i], night[191 + i], dawn_shown); pal_dirty = 1; }
  if (!(clock_ & 3)) { int k = rn(110); fl = (fl + k) >> 1; hot = fl; for (int i = 184; i < 191; i++) { int c = mixc(night[i], night[191 + i], dawn_shown); pal_now[i + 1] = mixc(c, i & 1 ? 0x0c6f : 0x2ddf, hot); } pal_dirty = 1; } }
/* ------------------------------------------------ frames */
static int f_to, f_now, f_step;
void vid_wait(void) { u32 c = clock_; while (*(volatile u32 *)&clock_ == c) __asm__ volatile("swi 0x02" ::: "r0", "r1", "r2", "r3", "memory"); }
static int fading(void) { if (f_now != f_to) { f_now += f_now < f_to ? f_step : -f_step; if ((f_step > 0 && ABS(f_now - f_to) < f_step)) f_now = f_to; } return f_now; }
static void blend(void) { int f = fading() >> 4; if (f) { BLDCNT = 0x00FF; BLDY = MIN(f, 16); } else { BLDCNT = 0x3C42; BLDALPHA = 16 | 8 << 8; } }
void vid_frame(void) { /* finish the sprite list, wait for the beam, hand everything over */
  for (int i = oam_n; i < 128; i++) oam[i * 4] = 0x200; oam_n = 0; aff_n = 0; int cx = cam_x, cy = cam_y; colours();
#ifdef PROFILE
  extern u32 dbg[]; dbg[8] += VCOUNT < 160 ? 160 - VCOUNT : 0;
#endif
  vid_wait();
  if (shake) { cx += rn(5) - 2; cy += rn(5) - 2; shake--; cx = CLAMP(cx, 0, Z->tw * 8 - 240); cy = CLAMP(cy, 0, Z->th * 8 - 160); }
  blend(); ring_move(cx >> 3, cy >> 3); BGHOFS(3) = cx & 255; BGVOFS(3) = cy & 255; BGHOFS(2) = cx & 255; BGVOFS(2) = cy & 255; ov_flush(); copy32(oam, OAM, 256); for (int i = 0; i < qn; i++) copy32(Q[i].s, (void *)Q[i].d, Q[i].n); qn = 0; if (pal_dirty) { copy32(pal_now, PAL_BG, 96); pal_dirty = 0; }
}
void vid_cam(int x, int y) { cam_x = CLAMP(x, 0, Z->tw * 8 - 240); cam_y = CLAMP(y, 0, Z->th * 8 - 160); sx_ = Z->ox + cam_x; sy_ = Z->oy + cam_y; }
void fade(int to, int frames) { f_to = to * 16; f_step = frames ? MAX(1, 256 / frames) : 256; if (!frames) f_now = f_to; for (int i = 0; i < frames + 1; i++) { vid_wait(); int f = fading() >> 4; BLDCNT = 0x00FF; BLDY = MIN(f, 16); } }
void vs_all_lost(void) { for (int i = 0; i < GR; i++) gran[i] = 0; chart_vs.cap = 0; chart_lost(); }
void vid_play_mode(void) { /* back from a full-screen picture: put every tile where the play field expects it */
  DISPCNT = 0x80; PAL_BG[0] = 0; loaded = 0; for (int i = 0; i < OVN; i++) { ov_id[i] = 0xffff; ov_used[i] = 0; } ov_t = 10; for (int i = 0; i < 12000; i++) ov_slot[i] = 255; for (int i = 0; i < 1024; i++) ov_mark[i] = 0; ov_n[0] = ov_n[1] = 0; qn = 0;
  fill32(0, (void *)(0x06000000 + (OV0 - 1) * 64), 16); for (int i = 0; i < 1024; i++) { SB(30)[i] = OV0 - 1; SB(28)[i] = 0; } fill32(0, (void *)0x0600C000, 180 * 8); copy32(dark_bin, (void *)(0x0600C000 + 180 * 32), DARK_TILES * 8);
  const u16 *dm = (const u16 *)dark_map + (Z->dark ? 150 : 0); for (int y = 0; y < 32; y++) for (int x = 0; x < 32; x++) { int a = x >= 30 ? 0 : x < 15 ? x : 29 - x, b = y >= 20 ? 0 : y < 10 ? y : 19 - y; SB(29)[x + y * 32] = (180 + dm[a + b * 15]) | (x >= 15 ? 0x400 : 0) | (y >= 10 ? 0x800 : 0) | 0xC000; }
  copy32(fx_bin, (void *)VRAM_OBJ, FX_TILES * 8); copy32(ramps_pal, PAL_OBJ + 16 * PB_WHITE, 40); copy32(props_pal, PAL_OBJ + 16 * PB_PROP, 8);
  for (int i = 0; i < 16; i++) { PAL_BG[192 + i] = ink[i]; PAL_BG[208 + i] = ((const u16 *)hud_pal)[i]; } dawn_shown = -1; colours(); copy32(pal_now, PAL_BG, 96); pal_dirty = 0;
  BGCNT(0) = 0 | 3 << 2 | 28 << 8; BGCNT(1) = 0 | 3 << 2 | 29 << 8; BGCNT(2) = 1 | 0 << 2 | 1 << 7 | 30 << 8; BGCNT(3) = 3 | 0 << 2 | 1 << 7 | 31 << 8; BGHOFS(0) = BGVOFS(0) = BGHOFS(1) = 0; BGVOFS(1) = 4; tx0 = cam_x >> 3; ty0 = cam_y >> 3; ring_all(); sx_ = Z->ox + cam_x; sy_ = Z->oy + cam_y;
  for (int i = 0; i < 128; i++) OAM[i * 4] = 0x200; oam_n = 0; ui_reset(); f_now = 256; f_to = 0; f_step = 24; BLDCNT = 0x00FF; BLDY = 16; vid_wait(); WINOUT = 0x3D3F; DISPCNT = 0x8040 | 0x1F00; }
void vid_zone(const ZoneD *z) { Z = z; night = z->pal; dawn_shown = -1; vs_all_lost(); }
void vid_init(void) { for (int i = 0; i < 256; i++) { m31[i] = i % 31; m21[i] = i % 21; } dawn_shown = -1; }
/* ------------------------------------------------ whole-screen pictures: drawn in slow memory, shown in one go */
u8 SLOWMEM canvas[240 * 160] __attribute__((aligned(4))); static int page;
void screen_open(const u8 *pal) { fade(16, 6); DISPCNT = 0x80; for (int i = 0; i < 128; i++) OAM[i * 4] = 0x200; copy32(pal, PAL_BG, 128); page = 0; f_now = 256; f_to = 0; f_step = 40; }
void screen_show(void) { u32 d = page ? 0x0600A000 : 0x06000000; copy32(canvas, (void *)d, 9600); vid_wait(); DISPCNT = 4 | (page ? 0x10 : 0) | 0x400; page ^= 1; while (f_now != f_to) { fading(); BLDCNT = 0x00FF; BLDY = MIN(f_now >> 4, 16); vid_wait(); } BLDCNT = 0; }
void screen_close(void) { fade(16, 6); vs_all_lost(); world_lost(); vid_play_mode(); world_pals(); }
FAST void blit8(const u8 *s, int sw, int sh, int x, int y) { for (int j = 0; j < sh; j++) { u8 *d = canvas + (y + j) * 240 + x; for (int i = 0; i < sw; i++) { int c = *s++; if (c) d[i] = c; } } }
void box8(int x, int y, int w, int h, int c) { for (int j = y; j < y + h; j++) for (int i = x; i < x + w; i++) canvas[j * 240 + i] = c; }
void shade8(int x, int y, int w, int h) { for (int j = y; j < y + h; j++) for (int i = x; i < x + w; i++) if ((i ^ j) & 1) canvas[j * 240 + i] = 2; }
void frame8(int x, int y, int w, int h, int c) { box8(x, y, w, 1, c); box8(x, y + h - 1, w, 1, c); box8(x, y, 1, h, c); box8(x + w - 1, y, 1, h, c); }
/* ------------------------------------------------ letters */
const u8 *const small = font_small_bin, *const big = font_big_bin; static const u8 INKS[16][3] = {{0, 0, 0}, {1, 1, 1}, {2, 2, 2}, {3, 3, 3}, {3, 4, 4}, {3, 4, 5}, {6, 6, 6}, {6, 7, 7}, {6, 7, 8}, {9, 9, 9}, {10, 10, 10}, {11, 11, 11}, {12, 12, 12}, {13, 13, 13}, {14, 14, 14}, {15, 15, 15}};
int text_w(const u8 *f, const char *s) { int w = 0; for (; *s; s++) w += f[4 + (u8)*s - 32]; return w; }
static int glyphs(const u8 *f, int x, int y, const char *s, void (*put_)(int, int, int), const u8 *lv) { int h = *(const u16 *)f; const u32 *rows = (const u32 *)(f + 4 + 224); for (; *s; s++) { int c = (u8)*s - 32; if (c < 0) continue; const u32 *r = rows + c * h; for (int j = 0; j < h; j++) { u32 b = r[j]; for (int i = x; b; b >>= 2, i++) if (b & 3) put_(i, y + j, lv[(b & 3) - 1]); } x += f[4 + c]; } return x; }
static void p8(int x, int y, int c) { if (x >= 0 && y >= 0 && x < 240 && y < 160) canvas[y * 240 + x] = c; }
int text8(const u8 *f, int x, int y, const char *s, int c) { static const u8 K[3] = {2, 2, 2}; glyphs(f, x + 1, y + 1, s, p8, K); return glyphs(f, x, y, s, p8, INKS[c]); }
static u8 *b4; static int bc, bh; static void p4(int x, int y, int c) { if (x < 0 || y < 0 || x >= bc * 8 || y >= bh * 8) return; u8 *p = b4 + ((y >> 3) * bc + (x >> 3)) * 32 + (y & 7) * 4 + ((x & 7) >> 1); if (x & 1) *p = (*p & 15) | c << 4; else *p = (*p & 240) | c; }
int text4(const u8 *f, u8 *buf, int cols, int rows, int x, int y, const char *s, int c, int shadow) { static const u8 K[3] = {2, 2, 2}; b4 = buf; bc = cols; bh = rows; if (shadow) { glyphs(f, x + 1, y, s, p4, K); glyphs(f, x - 1, y, s, p4, K); glyphs(f, x, y + 1, s, p4, K); glyphs(f, x, y - 1, s, p4, K); } return glyphs(f, x, y, s, p4, INKS[c]); }
/* One line's worth of s that fits in w pixels goes to line; returns where the next line starts, or 0 at the end. */
const char *wrap(const u8 *f, const char *s, int w, char *line) { int x = 0, n = 0, brk = -1; const char *p = s; while (*p == ' ') p++; s = p; for (; *p && *p != '\n'; p++, n++) { x += f[4 + (u8)*p - 32]; if (*p == ' ') brk = n; if (x > w && brk > 0) { for (int i = 0; i < brk; i++) line[i] = s[i]; line[brk] = 0; return s + brk + 1; } line[n] = *p; } line[n] = 0; return *p == '\n' ? p + 1 : 0; }
/* ------------------------------------------------ sums */
static u32 seed_ = 0x1a2b3c4d;
QUICK u32 rnd(void) { seed_ ^= seed_ << 13; seed_ ^= seed_ >> 17; seed_ ^= seed_ << 5; return seed_; }
int isqrt(u32 v) { u32 r = 0, b = 1u << 30; while (b > v) b >>= 2; while (b) { if (v >= r + b) { v -= r + b; r = (r >> 1) + b; } else r >>= 1; b >>= 2; } return r; }
QUICK int angle(int dx, int dy) { /* the angle whose sine follows dx and cosine dy */ int ax = ABS(dx), ay = ABS(dy); if (!ax && !ay) return 0; while (ax > 0x3fffff || ay > 0x3fffff) { ax >>= 1; ay >>= 1; } int a; if (ax <= ay) { int r = ax * 256 / MAX(ay, 1); a = (r * (328 - ((r * 72) >> 8))) >> 11; } else { int r = ay * 256 / ax; a = 64 - ((r * (328 - ((r * 72) >> 8))) >> 11); } if (dy < 0) a = 128 - a; if (dx < 0) a = -a; return a & 255; }
char *put(char *o, const char *s) { while (*s) *o++ = *s++; *o = 0; return o; }
char *num(char *o, int v) { char b[12]; int n = 0; if (v < 0) { *o++ = '-'; v = -v; } do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) *o++ = b[--n]; *o = 0; return o; }
