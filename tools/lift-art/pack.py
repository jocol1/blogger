"""Turns the rendered PNGs into the files the game loads from public/tea/lift/.

    python tools/lift-art/pack.py <render dir> <public/tea/lift>
"""
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

source, target = sys.argv[1], sys.argv[2]
LAYOUT = {'walk': (160, '8x2'), 'run': (192, '6x2'), 'panic': (240, '5x4'), 'crawler': (480, '4x3'), 'runner': (360, '4x3')}
os.makedirs(target, exist_ok=True)
pool = ThreadPoolExecutor(max(2, (os.cpu_count() or 4) // 2))
jobs = []


def webp(inputs, name, quality, extra=()):
    jobs.append(pool.submit(subprocess.run, ['ffmpeg', '-v', 'error', '-y', *inputs, *extra, '-c:v', 'libwebp', '-quality', str(quality),
                                             '-compression_level', '5', '-frames:v', '1', os.path.join(target, name)], check=True))


for name in sorted(os.listdir(source)):
    if name.endswith('.png') and (name.startswith(('bg-', 'face-')) or name in ('cabin.png', 'doors.png')):
        webp(['-i', os.path.join(source, name)], name[:-4] + '.webp', 82)

frames = os.path.join(source, 'frames')
for sheet in sorted(os.listdir(frames)) if os.path.isdir(frames) else []:
    # The middle of each frame, in rows: must match SHEETS in public/tea/lift-motion.js.
    width, layout = LAYOUT.get(sheet) or LAYOUT.get(sheet.split('-')[-1]) or LAYOUT['walk']
    webp(['-i', os.path.join(frames, sheet, '%d.png')], sheet + '.webp', 74,
         ['-vf', f'crop={width}:ih,tile={layout}:color=black@0.0'])

for job in jobs:
    job.result()
total = sum(os.path.getsize(os.path.join(target, f)) for f in os.listdir(target) if f.endswith('.webp'))
print(f'{total / 1e6:.2f} MB of pictures')
