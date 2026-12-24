#!/bin/bash
# Everything made in Blender, a few at a time. PY is a Python with bpy 5.3.1, pillow, scipy and openexr.
#   PY=python3.13 tools/blender/all.sh [grounds|stuffs|sprigs|plants]
# After `plants`, pack the models:  npx tsx tools/sculpt/build.ts
cd "$(dirname "$0")"; PY=${PY:-python3}; want=${1:-all}; is() { [ "$want" = all ] || [ "$want" = "$1" ]; }
quiet() { grep -v '^Fra\|^$\|Saved\|Time:\|render  '; }; export PY; export -f quiet
is grounds && printf '%s\n' heath dirt leaves mud slag cobble flags tiles basalt rock bones moss vein | xargs -P 2 -I{} bash -c '$PY grounds.py {} 2>&1 | quiet | tail -3'
is stuffs && { $PY stuffs.py 2>&1 | quiet; $PY env.py 2>&1 | quiet; }
is sprigs && $PY sprigs.py 2>&1 | quiet
is plants && $PY - <<'P' | xargs -P 3 -n 5 bash -c '$PY plants.py "$@" 2>&1 | quiet' _
import os
print('\n'.join(sorted(f.split('.')[0] for f in os.listdir('grown'))))
P
exit 0
