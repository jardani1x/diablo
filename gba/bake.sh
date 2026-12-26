#!/bin/sh
# Makes everything gba/build needs, from the browser game, then the cartridge. Run it from anywhere: gba/bake.sh
# Needs: npm ci; Playwright with Chromium; Python 3 with numpy, scipy and Pillow; gcc; gcc-arm-none-eabi with newlib;
# the X11 bitmap fonts (Debian: xfonts-75dpi) for the small lettering.
# The drawing is slow without a graphics card (tens of minutes). It is kept in RAW, and a part already there is not drawn again.
set -e
cd "$(dirname "$0")/.."; B=gba/build; RAW=${RAW:-$B/raw}; mkdir -p "$B" "$RAW"
need() { [ ! -e "$RAW/$1" ]; }
if need figs/amazon.json || need figs/props.json || need maps/lanthorn.col || need audio/m_title.wav; then
  npx vite --port 5173 --host 127.0.0.1 >/dev/null 2>&1 & V=$!; trap 'kill $V' EXIT; sleep 5
  if need figs/amazon.json; then node gba/bake/figures.mjs "$RAW/figs"; fi
  if need figs/props.json; then node gba/bake/props.mjs "$RAW/figs"; fi
  if need maps/lanthorn.col; then node gba/bake/maps.mjs "$RAW/maps"; fi
  if need audio/m_title.wav; then node gba/bake/audio.mjs "$RAW/audio" music; fi
fi
if need audio/sfx/bigbell.0.f32; then npx tsx gba/bake/sfx.ts "$RAW/audio/sfx"; fi
npx tsx gba/bake/info.ts > "$B/info.json"
npx tsx gba/bake/data.ts "$B"
python3 gba/tools/packsprites.py "$RAW/figs" "$B" & P1=$!
python3 gba/tools/packaudio.py "$RAW/audio" "$B" & P2=$!
python3 gba/tools/packmaps.py "$RAW/maps" "$B/info.json" "$B"
wait $P1; wait $P2
python3 gba/tools/packui.py "$RAW/figs" "$B"
python3 gba/tools/packcharts.py "$B"
make -C gba
