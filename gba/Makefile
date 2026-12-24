# make: build/ holds what bake/ and tools/pack*.py made (see README.md); this links it with the game into sungrave.gba
CC = arm-none-eabi-gcc
CFLAGS = -mcpu=arm7tdmi -mthumb -mthumb-interwork -O2 -std=gnu11 -Wall -Wno-misleading-indentation -Wno-missing-braces -Wno-parentheses -Wno-dangling-else -ffreestanding -fno-builtin-printf -fno-strict-aliasing -ffunction-sections -Isrc -Ibuild $(DEF)
SRC = audio video world items save chart ui main
OBJ = build/crt0.o $(SRC:%=build/%.o) build/data.o build/figs.o build/assets.o
sungrave.gba: build/sungrave.elf tools/fix.py
	arm-none-eabi-objcopy -O binary $< $@
	python3 tools/fix.py $@
build/sungrave.elf: $(OBJ) src/gba.ld
	$(CC) -mcpu=arm7tdmi -mthumb-interwork -nostartfiles -T src/gba.ld -Wl,--gc-sections,-Map=build/map.txt -o $@ $(OBJ) -lc -lgcc
	@arm-none-eabi-size -A $@ | grep -E 'iwram|bss|ewram|text|assets'
build/%.o: src/%.c src/game.h src/gba.h build/ids.h build/art.h build/sfx.h
	$(CC) $(CFLAGS) -c $< -o $@
build/data.o: build/data.c src/game.h
	$(CC) $(CFLAGS) -c $< -o $@
build/figs.o: build/figs.c src/game.h
	$(CC) $(CFLAGS) -c $< -o $@
build/crt0.o: src/crt0.s
	$(CC) -mcpu=arm7tdmi -mthumb-interwork -c $< -o $@
build/assets.o: build/assets.s
	$(CC) -mcpu=arm7tdmi -c $< -o $@
build/figs.c build/assets.s: tools/assets.py src/game.h build/sprites.json build/charts.json
	python3 tools/assets.py build
clean:
	rm -f build/*.o build/*.elf
