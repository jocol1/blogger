"""Crops poses to one shared frame, so they swap without a jump, and writes them as <prefix>-<pose>.webp."""
import os
import subprocess
import sys

source, target, prefix = sys.argv[1:4]
# She points out of the frame when she throws someone out, so her pictures are wider.
frame = '710:580:5:140' if prefix == 'owner' else '620:580:50:140'
os.makedirs(target, exist_ok=True)
for name in sys.argv[4:]:
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(source, name + '.png'), '-vf', 'crop=' + frame,
                    '-c:v', 'libwebp', '-quality', '86', '-compression_level', '6', os.path.join(target, f'{prefix}-{name}.webp')], check=True)
