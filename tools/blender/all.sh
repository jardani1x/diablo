#!/bin/bash
# Everything made in Blender, a few at a time. PY is a Python with bpy 5.3.1, pillow, scipy and openexr.
#   PY=python3.13 tools/blender/all.sh [grounds|stuffs|sprigs|small|plants|faces|title]
# After `plants`, pack the models:  npx tsx tools/sculpt/build.ts     `title` needs the game running at URL (npm run dev).
cd "$(dirname "$0")"; PY=${PY:-python3}; want=${1:-all}; is() { [ "$want" = all ] || [ "$want" = "$1" ]; }
quiet() { grep -v '^Fra\|^$\|Saved\|Time:\|render  '; }; export PY; export -f quiet
is grounds && printf '%s\n' heath dirt leaves mud slag cobble flags tiles basalt rock bones moss vein | xargs -P 2 -I{} bash -c '$PY grounds.py {} 2>&1 | quiet | tail -3'
is stuffs && { $PY stuffs.py 2>&1 | quiet; $PY env.py 2>&1 | quiet; }
is sprigs && $PY sprigs.py 2>&1 | quiet
is small && $PY small.py
is plants && $PY - <<'P' | xargs -P 3 -n 5 bash -c '$PY plants.py "$@" 2>&1 | quiet' _
import os
print('\n'.join(sorted(f.split('.')[0] for f in os.listdir('grown'))))
P
T=${T:-$(mktemp -d)}
is faces && { (cd ../..; npx tsx tools/sculpt/bust.ts "$T/bust"); $PY stills.py "$T/bust" 2>&1 | quiet; $PY stills.py "$T/bust" --sheet; $PY stills.py "$T/bust" boss_marrow --icon --px 640; }
is title && (cd ../..; node tools/qa/scene.mjs "${URL:-http://localhost:5173/}" "$T/grave.scene" grave barbarian && $PY tools/blender/scene.py "$T/grave.scene" "$T/title.png" --px 2100 900 --samples 72 --eye 42.6 1.35 42.6 --look 36.35 1.6 35.75 --fov 30 2>&1 | quiet; ffmpeg -y -loglevel error -i "$T/title.png" -c:v libwebp -quality 84 public/ui/title.webp)
exit 0
