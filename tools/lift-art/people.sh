#!/bin/sh
# Renders everyone's sheets three at a time (a 4 GB card holds that many). Called by all.sh.
export BLENDER_USER_RESOURCES="$PWD/output/lift-art/blender-user"
blender="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
render="$PWD/output/lift-art/render"
shard() {
  name=$1; shift
  for what in run panic sprites; do
    "$blender" --background --python-exit-code 1 --python tools/lift-art/render.py -- "$render" $what "$@" > "output/lift-art/$what-$name.log" 2>&1 || { echo "failed: $what $*"; return 1; }
  done
}
shard 1 xoi laocong vanphong & one=$!
shard 2 shipper congnhan totruong & two=$!
(shard 3 sinhvien yta baove banhmi && "$blender" --background --python-exit-code 1 --python tools/lift-art/render.py -- "$render" monsters > output/lift-art/monsters.log 2>&1) & three=$!
wait $one && wait $two && wait $three && echo "rendered everyone"
