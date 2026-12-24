"""Crops the five poses to one shared frame, so they swap without a jump, and writes them as WebP."""
import os
import subprocess
import sys

source, target = sys.argv[1:3]
os.makedirs(target, exist_ok=True)
for name in ('idle', 'raise', 'chop', 'shock', 'laugh'):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(source, name + '.png'), '-vf', 'crop=620:580:50:140',
                    '-c:v', 'libwebp', '-quality', '86', '-compression_level', '6', os.path.join(target, f'cook-{name}.webp')], check=True)
