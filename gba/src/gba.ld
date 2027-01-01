/* 32 MB of cartridge, 256 KB of slow memory, 32 KB of fast memory. */
OUTPUT_FORMAT("elf32-littlearm") OUTPUT_ARCH(arm) ENTRY(_start)
MEMORY { rom (rx) : ORIGIN = 0x08000000, LENGTH = 32M  iwram (rwx) : ORIGIN = 0x03000000, LENGTH = 32K - 0x200  ewram (rwx) : ORIGIN = 0x02000000, LENGTH = 256K }
SECTIONS {
  .text : { KEEP(*(.crt0)) *(.text*) *(.rodata*) KEEP(*(.init_array*)) . = ALIGN(4); } > rom
  .ARM.exidx : { *(.ARM.exidx*) *(.ARM.extab*) } > rom
  .iwram : { __iwram_start = .; *(.iwram*) . = ALIGN(4); *(.data*) . = ALIGN(4); __iwram_end = .; } > iwram AT > rom
  __iwram_lma = LOADADDR(.iwram);
  .bss (NOLOAD) : { . = ALIGN(4); __bss_start = .; *(.bss*) *(COMMON) . = ALIGN(4); __bss_end = .; } > iwram
  .ewram (NOLOAD) : { . = ALIGN(4); __ewram_start = .; *(.ewram*) . = ALIGN(4); __ewram_end = .; } > ewram
  .assets : { . = ALIGN(4); *(.assets*) } > rom
  /DISCARD/ : { *(.comment*) *(.note*) }
}
