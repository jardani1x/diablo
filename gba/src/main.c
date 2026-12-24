/* Sungrave for the handheld: start-up and the turning of the wheel. */
#include "game.h"
u32 clock_; u32 SLOWMEM dbg[12]; /* the test harness reads these: frames missed, frames drawn, then where the time went, in 64ths of a cycle count */
#ifdef PROFILE
#define LAP(k) (dbg[k] += (u16)(TM3CNT - lap), lap = TM3CNT)
static u16 lap;
#else
#define LAP(k) ((void)0)
#endif
extern const u32 save_tag;
static void enter(int z, int from) { world_enter(z, from); vid_play_mode(); world_pals(); banner(zones[z].name, S.night && z == Z_LANTHORN ? "Another night, and a longer one" : zones[z].sub); prompt(0); save_write(); }
static void play_game(void) {
  quit_ = 0; enter(S.zone < Z_N ? S.zone : 0, -1); u32 last = clock_; for (;;) {
    keys(); u16 press = hit; LAP(3); u32 now = clock_; int n = CLAMP((int)(now - last), 1, 3); last = now; if (n > 1) dbg[1] += n - 1; dbg[2]++; for (int i = 0; i < n; i++) { world_tick(); hit = 0; if (pending_zone >= 0) break; }
    if (pending_zone >= 0) { int z = pending_zone, f = pending_from; pending_zone = -1; fade(16, 12); enter(z, f); last = clock_; continue; }
    LAP(4); chart_frame(ui_quiet() && !hero_dead, ui_low()); world_draw(); LAP(5); ui_frame(); LAP(6); vid_frame(); LAP(7); if (press & (K_START | K_SELECT) && !hero_dead) { if (press & K_START) menu(S.skp ? 2 : S.pts ? 1 : 0); else map_screen(); last = clock_; if (quit_) return; } } }
int main(void) {
  WAITCNT = 0x4317; DISPCNT = 0x80; vid_init(); snd_init(); opt_load(); (void)*(volatile const u32 *)&save_tag; TM3CNT = 0x00810000; DISPSTAT = 0x0028 | 1 << 8; IE = 5; IME = 1; for (;;) { title_screen(); play_game(); fade(16, 16); } }
