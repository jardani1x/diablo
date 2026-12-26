/* Three graves in the churchyard: each hero is kept twice, and the older copy is the one written over. */
#include "game.h"
#define MAGIC 0x31475253
Save SLOWMEM S; int save_slot = -1; typedef char fits_[sizeof(Save) <= 2048 ? 1 : -1];
static u32 sum_of(const Save *s) { const u32 *p = (const u32 *)s; u32 a = 0x5a17, b = 1; for (u32 i = 0; i < sizeof(Save) / 4 - 1; i++) { a += p[i] ^ (b * 0x9E3779B9u); b += a >> 7 | 1; } return a ^ b; }
static void rd(int at, void *d, int n) { u8 *o = d; while (n--) *o++ = SRAM[at++]; }
static void wr(int at, const void *s, int n) { const u8 *i = s; while (n--) SRAM[at++] = *i++; }
static Save SLOWMEM tmp;
int save_read(int slot, Save *o) { int ok = 0; u32 best = 0; for (int c = 0; c < 2; c++) { rd((slot * 2 + c) * 2048, &tmp, sizeof tmp); if (tmp.magic == MAGIC && tmp.sum == sum_of(&tmp) && tmp.used && tmp.cls < 6 && (!ok || tmp.seq > best)) { ok = 1; best = tmp.seq; *o = tmp; } } return ok; }
void save_write(void) { if (save_slot < 0) return; S.magic = MAGIC; S.seq++; S.used = 1; S.sum = sum_of(&S); wr((save_slot * 2 + (S.seq & 1)) * 2048, &S, sizeof S); }
void save_erase(int slot) { for (int c = 0; c < 2; c++) for (int i = 0; i < 16; i++) SRAM[(slot * 2 + c) * 2048 + i] = 0; }
void opt_load(void) { u8 b[4]; rd(0x7000, b, 4); if (b[0] == 0x5A && b[3] == (u8)(b[1] * 7 + b[2] * 13 + 1) && b[1] <= 10 && b[2] <= 10) { opt_music = b[1]; opt_sound = b[2]; } rd(0x7004, b, 2); if (b[0] == 0xC3 && b[1] <= 1) opt_map = b[1]; }
void opt_save(void) { u8 b[4] = {0x5A, opt_music, opt_sound, (u8)(opt_music * 7 + opt_sound * 13 + 1)}; wr(0x7000, b, 4); u8 c[2] = {0xC3, opt_map}; wr(0x7004, c, 2); }
