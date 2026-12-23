"""The death scene, seen through the eyes of whoever runs the lift.

    kill.py -- <frame dir> <who> [style] [start]

start skips the quiet beginning: the two monsters come in running, so theirs opens on the lunge.

24 frames a second. The beats must stay in step with sound.py:
  0.0  doors shut, the passenger stands with their back to you
  1.5  lights out
  2.0  lights on: closer, and the head comes round the wrong way
  3.1  black
  3.35 the lunge, the face fills the screen
  4.6  you fall, it leans over you
  5.3  black
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

import anime as a  # noqa: E402
import common as c  # noqa: E402
import places  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
out, key = args[0], args[1]
style = args[2] if len(args) > 2 else 'lunge'
start = float(args[3]) if len(args) > 3 else 0.0
FPS, LENGTH = 24, 5.6


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


c.reset()
a.setup(960, 540, samples=10)
places.cabin()
places.doors()
person = a.make_person(key)
a.draw_face(person, 'dead')
a.shadow_over_eyes(person, 0.8)
maw = a.gaping_mouth(person)
rig = person['rig']
cam = c.camera((0, 0, 1.5), (0, 1, 1.5), 24)
scene = bpy.context.scene
rng = random.Random(key)
c.stand(person)
eye = c.eye_centres(person)[0].z


def look_at(position, target, roll=0.0):
    cam.location = position
    turn = (Vector(target) - Vector(position)).to_track_quat('-Z', 'Y').to_euler()
    turn.rotate_axis('Z', math.radians(roll))
    cam.rotation_euler = turn


def lunge_arms(amount):
    for side in ('l', 'r'):
        c.turn(rig, f'upperarm_{side}', 'X', -78 * amount)
        c.turn(rig, f'lowerarm_{side}', 'X', -22 * amount)


for frame in range(int(FPS * (LENGTH - start))):
    t = start + frame / FPS
    cam.rotation_euler = (0, 0, 0)
    dark = 1.5 <= t < 2.0 and not 1.66 <= t < 1.71 or 3.1 <= t < 3.35 or t >= 5.3
    scene.view_settings.exposure = -30 if dark else 0
    c.stand(person)
    rig.rotation_euler = (0, 0, math.pi)
    rig.location = (0, 2.15, 0)
    cam.data.lens = 24
    for part in maw:
        part.hide_render = not {'lunge': 3.42, 'ceiling': 3.95, 'behind': 4.05}[style] <= t
    if person.get('hat'):  # it falls off in the dark; the brim would hide the face
        person['hat'].hide_render = t >= 3.1
    head_size = 1.16
    breath = math.sin(t * 2.2) * 0.006
    look_at((0, 0, 1.5 + breath), (0, 2, 1.36 + breath))
    if t < 1.5:
        c.turn(rig, 'head', 'Y', math.sin(t * 1.4) * 2)
    elif t < 3.1:
        rig.location = (0, 1.35, 0)
        # The head turns in four hard jerks, like something seizing.
        twist = 0.0
        for start, share in ((2.18, 0.22), (2.45, 0.2), (2.68, 0.28), (2.9, 0.3)):
            twist += share * ease((t - start) / 0.07)
        c.turn(rig, 'neck_01', 'Z', 75 * twist)
        c.turn(rig, 'head', 'Z', 105 * twist)
        c.turn(rig, 'head', 'Y', 24 * twist)
        look_at((0, 0, 1.5), (0, 1.35, eye - 0.05))
    elif style == 'lunge':
        rush = ease((t - 3.35) / 0.3)
        cam.data.lens = 24 + 14 * rush - 12 * ease((t - 4.6) / 0.3)
        rig.rotation_euler = (0, 0, 0)
        # Someone short rises to your eyes, or you would only see the top of their head.
        rig.location = (0, 1.05 - 0.6 * rush, 0.02 + max(0.0, 1.5 - eye) * rush)
        head_size = 1.16 + 0.22 * rush
        c.turn(rig, 'head', 'Y', 16 - 30 * ease((t - 3.9) / 0.25))
        lunge_arms(0.35 + 0.65 * rush)
        jitter = 0.016 * rush if t < 4.6 else 0.004
        offset = Vector((rng.uniform(-jitter, jitter), 0, rng.uniform(-jitter, jitter)))
        fall = ease((t - 4.6) / 0.45)
        if fall > 0:
            # Thrown onto the floor; it bends over to keep looking.
            c.turn(rig, 'spine_02', 'X', 34 * fall)
            c.turn(rig, 'neck_01', 'X', 20 * fall)
            rig.location = (0, 0.45 + 0.4 * fall, 0)
        position = Vector((0, 0, 1.5 - 1.12 * fall)) + offset
        target = Vector((0, 0.6, eye + 0.02 - 0.2 * fall)) + offset
        look_at(position, target, roll=(rng.uniform(-3, 3) * rush if t < 4.6 else 0) + 34 * fall)
    elif style == 'ceiling':
        # It was never in front of you: the head drops from the roof, upside down, and keeps coming.
        drop = ease((t - 3.35) / 0.22)
        close = ease((t - 3.9) / 0.35)
        rig.rotation_euler = (math.pi, 0, math.pi)
        rig.location = (0, 0.92 - 0.42 * close, 1.55 + eye + (1 - drop) * 0.9)
        head_size = 1.3 + 0.12 * close
        c.turn(rig, 'head', 'Y', math.sin(t * 34) * 5 * drop + 10)
        for side, sign in (('l', 1), ('r', -1)):
            c.turn(rig, f'upperarm_{side}', 'Y', -sign * 105 * close)
        fall = ease((t - 4.7) / 0.45)
        jitter = 0.012 * drop
        offset = Vector((rng.uniform(-jitter, jitter), 0, rng.uniform(-jitter, jitter)))
        cam.data.lens = 26 + 12 * close - 8 * fall
        look_at(Vector((0, 0, 1.5 - 0.95 * fall)) + offset, Vector((0, 0.7, 1.5 - 0.3 * fall)) + offset, roll=26 * fall)
    else:
        # The cabin is empty. Then it is right beside you.
        pop = ease((t - 4.0) / 0.14)
        if t < 4.0:
            rig.location = (0, -3, 0)
            sweep = math.sin((t - 3.35) * 5.5) * 0.55
            look_at((0, 0, 1.5), (sweep, 1.6, 1.3))
        else:
            rig.rotation_euler = (0, 0, math.radians(-14))
            rig.location = (0.16 - 0.16 * ease((t - 4.25) / 0.2), 1.1 - 0.66 * pop, 0.02)
            head_size = 1.25 + 0.2 * pop
            c.turn(rig, 'head', 'Y', -28 + 28 * ease((t - 4.25) / 0.2))
            lunge_arms(0.8 * pop)
            fall = ease((t - 4.85) / 0.35)
            jitter = 0.015
            offset = Vector((rng.uniform(-jitter, jitter), 0, rng.uniform(-jitter, jitter)))
            cam.data.lens = 40 - 10 * fall
            look_at(Vector((0, 0, 1.5 - 1.0 * fall)) + offset, Vector((0, 0.6, eye + 0.02 - 0.2 * fall)) + offset, roll=30 * fall)
    rig.pose.bones['head'].scale = (head_size,) * 3
    c.render(os.path.join(out, f'{frame:04d}.png'))
