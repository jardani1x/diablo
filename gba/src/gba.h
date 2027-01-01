#pragma once
#include <stdint.h>
typedef uint8_t u8; typedef uint16_t u16; typedef uint32_t u32; typedef int8_t s8; typedef int16_t s16; typedef int32_t s32;
#define REG16(a) (*(volatile u16 *)(0x04000000 + (a)))
#define REG32(a) (*(volatile u32 *)(0x04000000 + (a)))
#define DISPCNT REG16(0x00)
#define DISPSTAT REG16(0x04)
#define VCOUNT REG16(0x06)
#define BGCNT(n) REG16(0x08 + (n) * 2)
#define BGHOFS(n) REG16(0x10 + (n) * 4)
#define BGVOFS(n) REG16(0x12 + (n) * 4)
#define WINOUT REG16(0x4A)
#define MOSAIC REG16(0x4C)
#define BLDCNT REG16(0x50)
#define BLDALPHA REG16(0x52)
#define BLDY REG16(0x54)
#define SOUNDCNT_L REG16(0x80)
#define SOUNDCNT_H REG16(0x82)
#define SOUNDCNT_X REG16(0x84)
#define SOUNDBIAS REG16(0x88)
#define FIFO_A 0x040000A0
#define FIFO_B 0x040000A4
#define DMASAD(n) REG32(0xB0 + (n) * 12)
#define DMADAD(n) REG32(0xB4 + (n) * 12)
#define DMACNT(n) REG32(0xB8 + (n) * 12)
#define TM0CNT REG32(0x100)
#define TM1CNT REG32(0x104)
#define TM2CNT REG32(0x108)
#define TM3CNT REG32(0x10C)
#define KEYINPUT REG16(0x130)
#define IE REG16(0x200)
#define IF REG16(0x202)
#define WAITCNT REG16(0x204)
#define IME REG16(0x208)
#define PAL_BG ((volatile u16 *)0x05000000)
#define PAL_OBJ ((volatile u16 *)0x05000200)
#define VRAM ((volatile u16 *)0x06000000)
#define VRAM_OBJ 0x06010000
#define OAM ((volatile u16 *)0x07000000)
#define SRAM ((volatile u8 *)0x0E000000)
#define FAST __attribute__((section(".iwram"), long_call, target("arm"), noinline))
#define SLOWMEM __attribute__((section(".ewram")))
enum { K_A = 1, K_B = 2, K_SELECT = 4, K_START = 8, K_RIGHT = 16, K_LEFT = 32, K_UP = 64, K_DOWN = 128, K_R = 256, K_L = 512 };
static inline void copy32(const void *s, volatile void *d, u32 words) { DMASAD(3) = (u32)s; DMADAD(3) = (u32)d; DMACNT(3) = words | 0x84000000; }
static inline void copy16(const void *s, volatile void *d, u32 halves) { DMASAD(3) = (u32)s; DMADAD(3) = (u32)d; DMACNT(3) = halves | 0x80000000; }
static inline void fill32(u32 v, volatile void *d, u32 words) { static volatile u32 k; k = v; DMASAD(3) = (u32)&k; DMADAD(3) = (u32)d; DMACNT(3) = words | 0x85000000; }
