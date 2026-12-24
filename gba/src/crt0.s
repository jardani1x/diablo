@ Cartridge header and start-up. The header's logo field is left empty: emulators do not need it, and it is not ours to include.
    .section .crt0,"ax",%progbits
    .arm
    .global _start
_start:
    b   reset
    .space 156, 0
    .ascii "SUNGRAVE\0\0\0\0"
    .ascii "BSGE"
    .ascii "00"
    .byte 0x96, 0, 0
    .space 7, 0
    .byte 0                 @ version
    .byte 0                 @ checksum, filled in by tools/fix.py
    .space 2, 0
reset:
    mov r0, #0x12           @ interrupts get their own stack
    msr cpsr_c, r0
    ldr sp, =0x03007FA0
    mov r0, #0x1F
    msr cpsr_c, r0
    ldr sp, =0x03007C00
    mov r0, #0x04000000     @ everything quiet while memory is set up
    mov r1, #0
    str r1, [r0, #0x208]
    ldr r0, =__iwram_lma
    ldr r1, =__iwram_start
    ldr r2, =__iwram_end
1:  cmp r1, r2
    ldrlt r3, [r0], #4
    strlt r3, [r1], #4
    blt 1b
    ldr r1, =__bss_start
    ldr r2, =__bss_end
    mov r3, #0
2:  cmp r1, r2
    strlt r3, [r1], #4
    blt 2b
    ldr r1, =__ewram_start
    ldr r2, =__ewram_end
3:  cmp r1, r2
    strlt r3, [r1], #4
    blt 3b
    ldr r0, =irq
    ldr r1, =0x03007FFC
    str r0, [r1]
    ldr r0, =main
    mov lr, pc
    bx  r0
4:  b   4b

@ Two interrupts: the end of the picture (hand over the next slice of sound) and the first line of it (mix the one after).
    .section .iwram,"ax",%progbits
    .arm
    .align 2
irq:
    mov r3, #0x04000000
    ldr r2, [r3, #0x200]
    and r1, r2, r2, lsr #16
    ldr r0, =0x03007FF8
    ldrh r2, [r0]
    orr r2, r2, r1
    strh r2, [r0]
    add r3, r3, #0x200
    strh r1, [r3, #2]
    push {lr}
    tst r1, #1
    beq 1f
    push {r1, r2}
    ldr r0, =on_vblank
    mov lr, pc
    bx  r0
    pop {r1, r2}
1:  tst r1, #4
    beq 2f
    ldr r0, =on_line
    mov lr, pc
    bx  r0
2:  pop {lr}
    bx  lr
    .pool

    .section .text,"ax",%progbits
    .arm
    .align 2
    .ascii "SRAM_V113\0\0\0"    @ tells emulators and flash cartridges how this game saves
    .global save_tag
save_tag:
    .word 0
    @ the small lettering is the X Consortium's Times bitmap, whose licence asks that this goes with every copy
    .ascii "Sungrave. Small lettering: Copyright 1984-1989, 1994 Adobe Systems Incorporated. Copyright 1988, 1994 Digital Equipment Corporation. Large lettering: Grenze Gotisch, SIL Open Font License 1.1."
    .align 2
