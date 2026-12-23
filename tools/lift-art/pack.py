"""Turns the rendered PNGs into the files the game loads from public/tea/lift/.

    python tools/lift-art/pack.py <render dir> <public/tea/lift>
"""
import os
import subprocess
import sys

source, target = sys.argv[1], sys.argv[2]
os.makedirs(target, exist_ok=True)


def webp(inputs, name, quality, extra=()):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, *extra, '-c:v', 'libwebp', '-quality', str(quality),
                    '-compression_level', '6', '-frames:v', '1', os.path.join(target, name)], check=True)


for name in sorted(os.listdir(source)):
    if name.endswith('.png') and (name.startswith(('bg-', 'face-')) or name in ('cabin.png', 'doors.png')):
        webp(['-i', os.path.join(source, name)], name[:-4] + '.webp', 82)

frames = os.path.join(source, 'frames')
for sheet in sorted(os.listdir(frames)) if os.path.isdir(frames) else []:
    # Six walk frames side by side.
    webp(['-i', os.path.join(frames, sheet, '%d.png')], sheet + '.webp', 82, ['-vf', 'tile=6x1:color=black@0.0'])

total = sum(os.path.getsize(os.path.join(target, f)) for f in os.listdir(target) if f.endswith('.webp'))
print(f'{total / 1e6:.2f} MB of pictures')
