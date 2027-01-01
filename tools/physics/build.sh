#!/bin/sh
# Builds public/lib/falls.wasm: the part of Jolt Physics (MIT, https://github.com/jrouwe/JoltPhysics) that lets bodies fall.
#   sh tools/physics/build.sh <folder with Jolt's source> <folder for the work>
# Needs emcc on the path (https://github.com/emscripten-core/emsdk). Only for changing falls.cpp: the finished file is kept in the repository.
set -e
JOLT=$(cd "$1" && pwd)
mkdir -p "$2"
WORK=$(cd "$2" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
# the version it was last built from
WANT=294d99a680c085d9afcd398a8e38c84854e249eb
HAS=$(git -C "$JOLT" rev-parse HEAD)
[ "$HAS" = "$WANT" ] || echo "note: last built from Jolt $WANT, this is $HAS"
FLAGS="-std=c++17 -O2 -flto -fno-exceptions -fno-rtti -ffunction-sections -fdata-sections -ffp-contract=off -msimd128 -msse4.2 -DNDEBUG
  -DJPH_DISABLE_CUSTOM_ALLOCATOR -DJPH_OBJECT_LAYER_BITS=16 -DJPH_USE_SSE4_1 -DJPH_USE_SSE4_2 -I$JOLT"
cd "$WORK"
# no soft bodies, hair, cars or people walking: whatever of the rest is not reached falls out when it is put together
find "$JOLT/Jolt" -name '*.cpp' ! -path '*/Vehicle/*' ! -path '*/Hair/*' ! -path '*/Character/*' ! -path '*/Renderer/*' ! -path '*/ObjectStream/*' \
  ! -path '*/Compute/*' ! -path '*/Ragdoll/*' ! -path '*/Skeleton/*' ! -name 'RegisterTypes.cpp' ! -name 'PhysicsScene.cpp' > list
echo "$JOLT/Jolt/ObjectStream/SerializableObject.cpp" >> list
echo "$HERE/falls.cpp" >> list
xargs -P "$(nproc)" -I{} sh -c 'o=$(echo "$1" | tr / _).o; [ "$o" -nt "$1" ] || emcc $2 -c "$1" -o "$o"' _ {} "$FLAGS" < list
em++ $FLAGS ./*.o -o falls.wasm --no-entry -sSTANDALONE_WASM -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=6MB -sSTACK_SIZE=256KB \
  -sEXPORTED_FUNCTIONS=_f_io,_f_words,_f_open,_f_ground,_f_body,_f_joint,_f_drop,_f_step
cp falls.wasm "$HERE/../../public/lib/falls.wasm"
ls -l "$HERE/../../public/lib/falls.wasm"
