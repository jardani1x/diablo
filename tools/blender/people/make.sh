#!/bin/bash
# make.sh <folder> <size> <triangles> <name>...   bakes figures two at a time and packs those that worked.
# Needs PY (a Python with bpy, xatlas, meshoptimizer, pillow, scipy) and MH_DATA (see fetch.sh).
cd "$(dirname "$0")"; out=$1; size=$2; tris=$3; shift 3; mkdir -p "$out"; for n in "$@"; do rm -f "$out/$n.npz"; done
printf '%s\n' "$@" | xargs -P "${JOBS:-2}" -I{} sh -c "${PY:-python3} bake.py {} $out --size $size --tris $tris > $out/{}.log 2>&1 || tail -3 $out/{}.log"
ok=(); for n in "$@"; do [ -f "$out/$n.npz" ] && ok+=("$n"); done; ${PY:-python3} pack.py "$out" "${ok[@]}"
