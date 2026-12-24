"""Renders the game's still art as PNG; pack.py turns it into the WebP files the game loads.

    render.py -- <out dir> places | sprites [resident ...] | run [resident ...] | panic [resident ...] | monsters | faces [who ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import anime as a  # noqa: E402
import common as c  # noqa: E402
import places  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
out, what, chosen = args[0], args[1], args[2:]

# Sheets the game can ask for. "noshadow" and "floating" reuse "normal"; the game draws those itself.
LOOKS = ['normal', 'eyes', 'smile', 'neck', 'back', 'faceless', 'longneck', 'veil']
# Frames in one stride. The game picks them by distance walked, so the feet stay where they were put.
FRAMES = 16
FAST = 12  # runners and monsters: fewer, they are gone sooner
HEAD = 1.16  # a slightly larger head reads as drawn, and keeps the face legible on a phone


def pose(person, look, phase):
    rig = person['rig']
    c.walk(person, phase, backwards=look == 'back')
    if look == 'neck':
        c.broken_neck(person, 62)
    if look == 'longneck':
        a.long_neck(person)
    rig.pose.bones['head'].scale = (HEAD, HEAD, HEAD)
    if look == 'back':
        rig.rotation_euler = (0, 0, math.pi)
        rig.location.x *= -1


def build(key, look):
    person = a.make_person(key)
    mood = look if look in ('eyes', 'smile', 'faceless', 'veil') else 'normal'
    a.draw_face(person, mood)
    if look in ('eyes', 'smile', 'veil'):
        a.shadow_over_eyes(person, 0.62)
    if look == 'back':
        a.back_of_hair(person)
    return person


if what == 'places':
    for kind in ('plain', 'broken', 'flooded', 'shrine'):
        c.reset()
        a.setup(1280, 720)
        places.corridor(kind)
        places.camera()
        c.render(os.path.join(out, f'bg-{kind}.png'))
    c.reset()
    a.setup(1280, 720, transparent=True)
    places.cabin()
    places.camera()
    c.render(os.path.join(out, 'cabin.png'))
    c.reset()
    a.setup(1280, 720, transparent=True)
    places.doors()
    places.camera()
    c.render(os.path.join(out, 'doors.png'))

if what == 'sprites':
    for key in chosen or list(c.RESIDENTS):
        for look in LOOKS:
            c.reset()
            a.setup(240, 504, transparent=True, samples=12)
            person = build(key, look)
            cam = c.camera((0, -6, 1.05), (0, 0, 1.05))
            cam.data.type, cam.data.ortho_scale, cam.data.sensor_fit = 'ORTHO', 2.1, 'VERTICAL'
            for frame in range(FRAMES):
                pose(person, look, frame / FRAMES)
                c.render(os.path.join(out, 'frames', f'{key}-{look}', f'{frame}.png'))

# Running for the doors, and shut out and fighting for it (see common.panic).
if what in ('run', 'panic'):
    for key in chosen or list(c.RESIDENTS):
        c.reset()
        a.setup(240, 504, transparent=True, samples=12)
        person = a.make_person(key)
        a.draw_face(person, 'fear')
        cam = c.camera((0, -6, 1.05), (0, 0, 1.05))
        cam.data.type, cam.data.ortho_scale, cam.data.sensor_fit = 'ORTHO', 2.1, 'VERTICAL'
        for frame in range(FAST if what == 'run' else sum(c.PANIC.values())):
            if what == 'run':
                c.run(person, frame / FAST)
            else:
                c.panic(person, frame)
            person['rig'].pose.bones['head'].scale = (HEAD, HEAD, HEAD)
            c.render(os.path.join(out, 'frames', f'{key}-{what}', f'{frame}.png'))

# 240 pixels to the metre, like everybody else, on frames that fit the pose.
if what == 'monsters':
    for key, move, size, head in (('crawler', c.crawl, (480, 312), 1.45), ('runner', c.sprint, (360, 504), 1.3)):
        c.reset()
        a.setup(*size, transparent=True, samples=12)
        person = a.make_person(key)
        a.draw_face(person, 'dead')
        a.shadow_over_eyes(person, 0.7)
        a.gaping_mouth(person)
        height = size[1] / 240
        cam = c.camera((0, -6, height / 2), (0, 0, height / 2))
        cam.data.type, cam.data.ortho_scale, cam.data.sensor_fit = 'ORTHO', height, 'VERTICAL'
        for frame in range(FAST):
            move(person, frame / FAST)
            person['rig'].pose.bones['head'].scale = (head,) * 3
            c.render(os.path.join(out, 'frames', key, f'{frame}.png'))

if what == 'faces':
    for key in chosen or [*c.RESIDENTS, *c.MONSTERS]:
        c.reset()
        a.setup(480, 600)
        person = a.make_person(key)
        a.draw_face(person, 'dead')
        a.shadow_over_eyes(person)
        c.stand(person)
        top = c.head_top(person)
        c.camera((0, -1.0, top - 0.125), (0, 0, top - 0.125), 115)
        c.render(os.path.join(out, f'face-{key}.png'))
