#!/bin/sh
# Renders one death scene and encodes it: kill.sh <who> <style> [start seconds]
# Run from the repository root in Git Bash. Picture and sound are kept apart so the game can play them itself.
set -e
resident=$1
style=${2:-lunge}
start=${3:-0}
sound=$style; [ "$start" = 0 ] || sound=rush
work="output/lift-art/kill/$resident"
rm -rf "$work"
export BLENDER_USER_RESOURCES="$PWD/output/lift-art/blender-user"
"${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}" --background --python-exit-code 1 \
  --python tools/lift-art/kill.py -- "$PWD/$work" "$resident" "$style" "$start" > "$work.log" 2>&1
python tools/lift-art/sound.py "output/lift-art/kill/$style.wav" "$style"
mkdir -p public/tea/lift
# Colder, darker, grainy, with the corners closing in.
grade="eq=contrast=1.16:brightness=-0.055:saturation=0.86,colorbalance=rs=-0.06:bs=0.05:rm=-0.03:bm=0.03,vignette=angle=PI/3.3,noise=alls=7:allf=t"
ffmpeg -v error -y -framerate 24 -i "$work/%04d.png" -vf "$grade" -c:v libx264 -profile:v main -pix_fmt yuv420p \
  -crf 31 -preset slow -movflags +faststart -an "public/tea/lift/kill-$resident.mp4"
ffmpeg -v error -y -ss "$start" -i "output/lift-art/kill/$style.wav" -c:a libmp3lame -b:a 80k "public/tea/lift/kill-$sound.mp3"
ffmpeg -v error -y -i "public/tea/lift/kill-$resident.mp4" -i "public/tea/lift/kill-$sound.mp3" -c:v copy -c:a aac -shortest "output/lift-art/kill/draft-$resident.mp4"
ls -l "public/tea/lift/kill-$resident.mp4" "public/tea/lift/kill-$sound.mp3" "output/lift-art/kill/draft-$resident.mp4"
