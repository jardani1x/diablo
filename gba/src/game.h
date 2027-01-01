#pragma once
#include "gba.h"
#include "../build/ids.h"
#include "../build/sfx.h"
#include "../build/art.h"
/* ------------------------------------------------ tables written by bake/data.ts */
enum { OB_URN, OB_CHEST, OB_GRAVE, OB_SHRINE, OB_WAY, OB_BELL, OB_STASH, OB_EPITAPH };
typedef struct { s16 x, y; u8 def, rank, group, dormant; } SpawnD;
typedef struct { s16 x, y; u8 kind, data; } ObjD;
typedef struct { s16 x, y; s8 to; u8 back; } ExitD;
typedef struct { s16 x, y; u8 who; } PersonD;
typedef struct { const char *name, *sub; u8 lvl, w, h, dark, music; s16 ox, oy, tw, th; const u8 *til; const u16 *cel; const u8 *ovt; const u16 *ovi, *ovd, *pal; const u8 *walk, *shot; const SpawnD *sp; const ObjD *ob; const ExitD *ex; u8 nsp, nob, nex; s16 ex0, ey0, bx, by, wx, wy, ax, ay, ar; } ZoneD;
typedef struct { const char *name; s16 hp, dmg, speed, reach; u16 xp; u8 fly, mass; } MonD;
typedef struct { const char *name, *role; const char *const *first, *const *greet, *const *gossip; const s8 *need; u8 ngossip, ngreet; } NpcD;
typedef struct { const char *name, *goal; u8 giver, zone; const char *const *offer; const char *remind; const char *const *thanks; const char *after; } QuestD;
typedef struct { const char *name, *title, *blurb, *rule; u8 str, dex, vit, spi; s16 lifeL, manaL, speed; struct { const char *name, *desc; } sk[4]; } ClassD;
extern const ZoneD zones[]; extern const PersonD people[]; extern const int people_n; extern const MonD mons[]; extern const NpcD npcs[]; extern const QuestD quests[]; extern const ClassD classes[];
extern const char *const base_names[][5], *const epitaphs[], *const intro_text[], *const boss_wake, *const boss_die; extern const s32 lv_hp[], lv_dmg[], lv_xp[], lv_wpn[], lv_arm[]; extern const s16 sine[256];
#define A8(n) extern const u8 n[]
A8(fx_bin); A8(ramps_pal); A8(props_spr); A8(props_pal); A8(dark_bin); A8(dark_map); A8(hud_pal); A8(orbs_bin); A8(phial_bin); A8(squares_bin); A8(squares_pal); A8(faces_bin); A8(faces_pal); A8(font_small_bin); A8(font_big_bin); A8(ui_pal); A8(icons_bin); A8(windows_bin); A8(heroes_bin); A8(panel_bin); A8(title_bin); A8(glass_bin); A8(chartframe_bin); A8(title_pal); A8(sfx_bin); A8(sfx_tab);
#define VERSION "5" /* on the title page, so that nobody has to wonder which cartridge they are playing. One more for every cartridge handed out */
typedef struct { const u16 *sml; const u8 *big; const u16 *cel, *pal; s16 sw, sh, bw, bh; } ChartD; extern const ChartD charts[];
extern const u8 *const music_data[]; typedef struct { u16 n, most; struct { u32 off; u16 poff; u8 np, nt; } f[]; } Spr;
enum { AN_IDLE, AN_WALK, AN_ATK, AN_CAST, AN_ATK2, AN_HURT, AN_DIE, AN_N };
typedef struct { const u8 *spr, *pal; u8 per, dirs; u8 an[AN_N][2]; } Fig; extern const Fig figs[]; /* six heroes, then monsters and allies, then townsfolk */
enum { FG_MON = 6, FG_NPC = FG_MON + M_N };
/* ------------------------------------------------ small tools */
typedef s32 fx; /* metres, 12 bits of fraction */
#define M(v) ((fx)((v) * 4096))
#define SIN(a) (sine[(a) & 255])
#define COS(a) (sine[((a) + 64) & 255])
#define ABS(v) ((v) < 0 ? -(v) : (v))
#define MIN(a, b) ((a) < (b) ? (a) : (b))
#define MAX(a, b) ((a) > (b) ? (a) : (b))
#define CLAMP(v, a, b) ((v) < (a) ? (a) : (v) > (b) ? (b) : (v))
u32 rnd(void) __attribute__((long_call)); static inline int rn(int n) { return (int)(((rnd() >> 16) * (u32)n) >> 16); } static inline int chance(int pct) { return rn(100) < pct; }
#define QUICK __attribute__((section(".iwram"), long_call, noinline))
int angle(int dx, int dy) __attribute__((long_call)); int isqrt(u32 v);
/* how far, within four parts in a hundred, without a square root */
static inline s32 dist(s32 dx, s32 dy) { if (dx < 0) dx = -dx; if (dy < 0) dy = -dy; return dx > dy ? (dx * 123 + dy * 51) >> 7 : (dy * 123 + dx * 51) >> 7; } char *put(char *o, const char *s); char *num(char *o, int v);
extern u32 dbg[]; extern u16 key, hit; extern u32 clock_; extern volatile u8 pressed_[10]; extern volatile u16 seen_;
/* ------------------------------------------------ sound */
void snd_init(void); void play(int s); void play_at(int s, int vol, int pitch); void music(int m); void snd_frame(void); extern u8 opt_music, opt_sound;
/* ------------------------------------------------ picture */
typedef struct { s16 at, fr; u8 cap; } VS;
extern int cam_x, cam_y, shake; extern const ZoneD *Z;
void vid_init(void); void vid_zone(const ZoneD *z); void vid_play_mode(void); void vid_frame(void); void vid_wait(void); void vid_cam(int x, int y); void fade(int to, int frames); void set_dawn(int k); extern int dawn_k;
void q_copy(const void *s, u32 d, int words); void obj(int x, int y, int shape, int size, int tile, int pal, int prio, int flags) __attribute__((long_call)); int aff_left(void); int aff(int ang, int sx, int sy); void obj_aff(int x, int y, int shape, int size, int tile, int pal, int prio, int flags, int m);
enum { OF_BLEND = 1, OF_FLIP = 2, OF_VFLIP = 4, OF_WIN = 8 };
void spr_draw(const Spr *s, int fr, VS *v, int x, int y, int pal, int prio, int flags) __attribute__((long_call)); int spr_behind(const Spr *s, int fr, int x, int y, int ground) __attribute__((long_call)); void vs_free(VS *v); void vs_all_lost(void); void ov_begin(void); void ring(int x, int y, int r8, int tile, int pal, int flags); int to_sx(fx x, fx y) __attribute__((long_call)); int to_sy(fx x, fx y) __attribute__((long_call)); extern int oam_n;
enum { PB_HERO = 0, PB_MON = 1, PB_WHITE = 8, PB_COLD = 9, PB_FIRE = 10, PB_POIS = 11, PB_RED = 12, PB_PROP = 13, PB_ALLY = 14, PB_ALLY2 = 15 };
/* ------------------------------------------------ words and screens */
enum { INK_DIM = 3, INK_CREAM = 5, INK_GOLD = 8, INK_BLUE = 9, INK_YELLOW = 10, INK_ORANGE = 11, INK_GREEN = 12, INK_RED = 13, INK_GREY = 14 };
extern u8 canvas[240 * 160]; extern const u8 *const small, *const big;
int text_w(const u8 *f, const char *s); int text8(const u8 *f, int x, int y, const char *s, int c); int text4(const u8 *f, u8 *buf, int cols, int rows, int x, int y, const char *s, int c, int shadow); const char *wrap(const u8 *f, const char *s, int w, char *line);
void screen_open(const u8 *pal); void screen_show(void); void screen_close(void); void box8(int x, int y, int w, int h, int c); void shade8(int x, int y, int w, int h); void blit8(const u8 *s, int sw, int sh, int x, int y); void frame8(int x, int y, int w, int h, int c);
void ui_reset(void); void ui_frame(void); void say(const char *a, int ink); void banner(const char *a, const char *b); void prompt(const char *a); void target_bar(int unit); int talk_page(int who, const char *name, const char *text); int choose(const char *title, const char *const *opt, int n, int at);
void title_screen(void); void menu(int tab); void map_screen(void); void shop(int kind); void death_screen(void); void ending(void); int way_menu(void); void story(const char *const *pages);
/* ------------------------------------------------ charts */
extern VS chart_vs; extern u8 opt_map, chart_have; extern int chart_y; void chart_zone(void); void chart_found(int q); void chart_lost(void); void chart_evicted(void); void chart_frame(int show, int low); int ui_quiet(void); int ui_low(void);
/* ------------------------------------------------ things */
enum { ST_NONE, ST_DMG, ST_FLAT, ST_FIRE, ST_COLD, ST_LIGHT, ST_CRIT, ST_CRITD, ST_IAS, ST_LIFE, ST_MANA, ST_MREG, ST_LREG, ST_ARMOR, ST_RES, ST_STR, ST_DEX, ST_VIT, ST_SPI, ST_ALL, ST_MS, ST_MF, ST_GF, ST_LEECH, ST_LOK, ST_SKILL, ST_EMBER, ST_LANTERN, ST_KNELL, ST_KINDLE, ST_N };
enum { SL_WEAPON, SL_HEAD, SL_CHEST, SL_HANDS, SL_FEET, SL_NECK, SL_RING, SL_N };
typedef struct { u8 fam, tier, rar, lvl, uniq, name; u8 st[5]; u8 val[5]; u16 base; u8 has, pad; } Item; /* 20 bytes; base: weapon damage x4, or armour */
enum { R_COMMON, R_MAGIC, R_RARE, R_UNIQUE };
int slot_of(int fam); void item_name(const Item *i, char *o); int item_ink(const Item *i); int item_price(const Item *i); void item_make(Item *o, int lvl, int mf, int minrar); void item_fam(Item *o, int fam, int lvl, int rar); const char *item_flavor(const Item *i); int stat_line(int st, int v, char *o); int item_icon(const Item *i); int item_score(const Item *i);
/* ------------------------------------------------ the hero and the save */
#define BAG 20
typedef struct {
  u32 magic, seq; u8 used, cls, lvl, night; u32 xp, gold; u8 attr[4]; u8 pts, skp; u8 rank[4]; u8 slot[2]; u8 phials, phial_max; u8 quest[Q_N]; u8 met, ways, watch, zone; u32 time; u16 deaths, kills; u16 qn; u8 told[6]; u8 bell; u8 won, taught; u8 barrow[8];
  Item eq[SL_N]; Item bag[BAG]; u8 seen[Z_N][164]; u32 sum;
} Save;
extern Save S; extern int save_slot; int save_read(int slot, Save *o); void save_write(void); void save_erase(int slot); void opt_load(void); void opt_save(void);
typedef struct { s32 life, mana, dmg, dmin, dmax, armor; int fire, cold, light, crit, critd, ias, mreg, lreg, res, ms, mf, gf, leech, lok, skill, ember, lantern, knell, kindle, str, dex, vit, spi; } Stats;
extern Stats T; void stats(void); void stats_with(Stats *t, const Item *i); int power_of(const Stats *t); u32 xp_next(int l);
/* ------------------------------------------------ the world */
enum { EL_PHYS, EL_FIRE, EL_COLD, EL_LIGHT, EL_POIS, EL_HOLY };
typedef struct {
  fx x, y, z, kx, ky; s32 hp, maxhp, dmg; VS vs; u8 on, def, fig, rank, team, group, dir, a, an, fr, st, pal; s16 t, cd, cd2, cd3; u16 walk; u8 flash, dead, aggro, dormant, mod, lvl, spawn, marks, lastel; s16 stun, fear, root, slow, chill, dot_t, invis; s32 dot; u8 dot_el, act, acthit, acta; s16 actt, actd; fx ax, ay; s16 life, busy, el_t; s16 sx, sy; u8 seen, big, path_t, path_a, los, owner;
} Unit;
#define MAXU 112
extern Unit U[MAXU]; extern int zone_id, in_zone_t, boss_u, hero_dead; extern s32 mana_, ember_; extern u8 near_kind, near_i;
void world_enter(int zone, int from); void world_tick(void); void world_draw(void); int walk_ok(fx x, fx y) __attribute__((long_call)); int shot_ok(fx x, fx y) __attribute__((long_call)); void quest_done(int q); void give_xp(int v); int add_item(const Item *i); void drop_item(fx x, fx y, const Item *i); void hero_heal(int pct); void go_zone(int zone, int from); extern int pending_zone, pending_from; void hire_watch(void); int left_in_zone(void); void use_near(void); void call_dawn(int secs); int skill_cd(int i); int skill_mana(int i); int skill_req(int i); void skill_line(int i, int rank, char *o); void hero_reset(void); void unit_name(int u, char *o); void world_refresh_all(void); int objective(fx *x, fx *y); int skill_cdmax(int i); void world_pals(void); void world_forget(void); void world_lost(void); u8 hud_fury(void); s32 life_now(void); void set_life(s32 l, s32 m); int buff_line(char *o); int quest_mark(int who); int combat_now(void);
void keys(void); int vs_alloc(VS *v, int tiles); int new_hero(int cls, int slot); extern u8 quit_;
