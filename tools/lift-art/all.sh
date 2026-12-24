#!/bin/sh
# Renders everything the game loads into public/tea/lift/. Run from the repository root in Git Bash.
#   all.sh            every picture and every death scene (about half an hour on an RTX 3050)
#   all.sh films      only the death scenes
set -e
export BLENDER_USER_RESOURCES="$PWD/output/lift-art/blender-user"
blender="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
render="$PWD/output/lift-art/render"
if [ "$1" != films ]; then
rm -rf "$render"
for what in places faces; do
  "$blender" --background --python-exit-code 1 --python tools/lift-art/render.py -- "$render" $what > "output/lift-art/$what.log" 2>&1
  echo "rendered $what"
done
sh tools/lift-art/people.sh
python tools/lift-art/pack.py "$render" public/tea/lift
fi
# The style follows lift.js: KILLS[RESIDENTS.indexOf(resident) % 3].
index=0
for resident in xoi shipper congnhan totruong sinhvien laocong yta baove vanphong banhmi; do
  case $((index % 3)) in 0) style=lunge ;; 1) style=ceiling ;; 2) style=behind ;; esac
  sh tools/lift-art/kill.sh $resident $style
  index=$((index + 1))
done
sh tools/lift-art/kill.sh crawler ceiling 3.2
sh tools/lift-art/kill.sh runner lunge 3.2
du -sh public/tea/lift
