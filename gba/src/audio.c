/* Sound: one tune (4-bit, unpacked as it goes) and up to six effects, mixed 304 samples a frame. */
#include "game.h"
#define N 304
static s8 buf[2][N + 16] __attribute__((aligned(4))); static u8 cur; static s32 mixb[N] ;
typedef struct { const s8 *p; u32 pos, end, step; s32 vol; u32 born; } Voice; static Voice V[6];
static const u8 *tune, *tune_d; static u32 tune_n, tune_i; static s32 pred, idx; static int want = -1, now_ = -1; static s32 mvol; u8 opt_music = 6, opt_sound = 8; static u32 beat;
static const s16 steps[89] = {7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767};
static const s8 idxt[8] = {-1,-1,-1,-1,2,4,6,8}; static s16 dif[89 * 16]; static u8 nxt[89 * 16]; /* every step the unpacker can take, worked out once */
FAST static void mix_tune(s32 *o, int vol) {
  s32 p = pred, k = idx; const u8 *d = tune_d + (tune_i >> 1); u32 i = tune_i, n = tune_n;
  for (int c = N / 4; c; c--) {
    u32 b = d[0] | d[1] << 8; d += 2;
#define ONE { int j = k * 16 + (b & 15); p += dif[j]; k = nxt[j]; if (p > 32767) p = 32767; else if (p < -32768) p = -32768; *o++ = (p * vol) >> 8; b >>= 4; }
    ONE ONE ONE ONE
    i += 4; if (i >= n) { i = 0; d = tune_d; p = (s16)(((const u32 *)tune)[1] & 0xffff); k = ((const u32 *)tune)[1] >> 16; }
  }
  tune_i = i; pred = p; idx = k;
}
FAST static void mix_voice(Voice *v, s32 *o, int vol) { u32 pos = v->pos, st = v->step, end = v->end; const s8 *p = v->p; for (int c = N; c && pos < end; c--) { *o++ += p[pos >> 12] * vol; pos += st; } v->pos = pos; if (pos >= end) v->p = 0; }
FAST static void out(s32 *m, s8 *d) { for (int c = N; c; c--) { s32 v = *m++ >> 8; if (v > 127) v = 127; else if (v < -128) v = -128; *d++ = v; } }
volatile u8 pressed_[10]; volatile u16 seen_; /* a press is remembered for a fifth of a second, in case the game is busy drawing */
void on_vblank(void) { DMACNT(1) = 0; DMASAD(1) = (u32)buf[cur]; DMADAD(1) = FIFO_A; DMACNT(1) = 0xB6400000; cur ^= 1; beat++; clock_++; u16 k = ~KEYINPUT & 0x3ff; for (int i = 0; i < 10; i++) if ((k & ~seen_) >> i & 1) pressed_[i] = 12; else if (pressed_[i]) pressed_[i]--; seen_ = k; }
void on_line(void) {
#ifdef PROFILE
  extern u32 dbg[]; u16 t0 = TM3CNT;
#endif
  if (want != now_) { mvol -= 6; if (mvol <= 0 || now_ < 0) { now_ = want; mvol = 0; if (now_ >= 0) { tune = music_data[now_]; tune_n = ((const u32 *)tune)[0]; pred = (s16)(((const u32 *)tune)[1] & 0xffff); idx = ((const u32 *)tune)[1] >> 16; tune_i = 0; tune_d = tune + 8; } } } else if (mvol < 256) mvol += 4;
  if (now_ >= 0 && opt_music) mix_tune(mixb, (MIN(mvol, 256) * opt_music * 13) >> 7); else for (int i = 0; i < N; i++) mixb[i] = 0;
  for (int i = 0; i < 6; i++) if (V[i].p) mix_voice(&V[i], mixb, V[i].vol);
  out(mixb, buf[cur]);
#ifdef PROFILE
  dbg[9] += (u16)(TM3CNT - t0);
#endif
}
typedef struct { u32 off, len; u16 vol, pad; } Snd;
void play_at(int s, int vol, int pitch) {
  if (!opt_sound || vol <= 0) return; const Snd *q = (const Snd *)sfx_tab + sfx_first[s][0] + rn(sfx_first[s][1]); int b = 0; const s8 *data = (const s8 *)sfx_bin + q->off;
  for (int i = 0; i < 6; i++) { if (V[i].p == data && V[i].pos < (6000 << 12) && clock_ - V[i].born < 4) return; } for (int i = 0; i < 6; i++) { if (!V[i].p) { b = i; break; } if (V[i].born < V[b].born) b = i; }
  Voice *v = &V[b]; v->p = 0; __asm__ volatile("" ::: "memory"); v->pos = 0; v->end = q->len << 12; v->step = (4096 * pitch) >> 8; v->vol = (q->vol * vol * opt_sound * 11) >> 13; v->born = clock_; __asm__ volatile("" ::: "memory"); v->p = data; }
void play(int s) { play_at(s, 256, 256); }
void music(int m) { want = m; }
void snd_init(void) { for (int k = 0; k < 89; k++) for (int v = 0; v < 16; v++) { int q = steps[k], e = q >> 3; if (v & 4) e += q; if (v & 2) e += q >> 1; if (v & 1) e += q >> 2; dif[k * 16 + v] = v & 8 ? -MIN(e, 32767) : MIN(e, 32767); nxt[k * 16 + v] = CLAMP(k + idxt[v & 7], 0, 88); } SOUNDCNT_X = 0x80; SOUNDCNT_L = 0; SOUNDCNT_H = 0x0B04; TM0CNT = (65536 - 924) | 0x00800000; }
