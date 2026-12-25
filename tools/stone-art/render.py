"""Render the user's three Blender characters without saving over their source files.
blender --background <character.blend> --python render.py -- <asset-root> <CC|VB|MC> <output>
"""
import os
import sys

import bpy

source, code, out = sys.argv[sys.argv.index('--') + 1:]
if not os.path.isabs(out):
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', out))
sys.path.insert(0, os.path.join(source, 'cong-cu'))
from dien_vien import Actor, G
from ve_gp import setup_scene, render

os.makedirs(out, exist_ok=True)
actor = Actor(code)
frames = range(1, 6)
for frame, (pose, face) in enumerate([
    ('v_guard' if code == 'VB' else 'guard', 1),
    ('v_wind' if code == 'VB' else 'wind', 6),
    ('v_smash' if code == 'VB' else 'punch', 6),
    ('hit', 9),
    ('cheer', 2),
], 1):
    actor.set(frame, pose=pose, x=0, y=0, F=1, bc=face)
actor.sample(frames)
actor.bake(frames)
setup_scene((0, G-720), 1900, (720, 720))
scene = bpy.context.scene
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
for frame, name in enumerate(['idle', 'wind', 'throw', 'hit', 'win'], 1):
    scene.frame_set(frame)
    render(os.path.join(out, name + '.png'), True)
scene.frame_set(1)
setup_scene((0, 1050) if code == 'MC' else (50, 660), 720 if code == 'MC' else 1600, (480, 480))
render(os.path.join(out, 'card.png'), True)
