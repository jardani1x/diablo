#!/bin/bash
# Fetches the human base model that tools/blender/people works from: MakeHuman 1.1.1's data (CC0 art), as packaged by Ubuntu. About 260 MB; not kept in the repository.
#   tools/blender/people/fetch.sh <folder>     then  export MH_DATA=<folder>/usr/share/makehuman/data
set -e; mkdir -p "$1"; cd "$1"; f=makehuman-data_1.1.1-1.2_all.deb
[ -f $f ] || curl -fLO http://old-releases.ubuntu.com/ubuntu/pool/universe/m/makehuman/$f
dpkg-deb -x $f . ; ls usr/share/makehuman/data
