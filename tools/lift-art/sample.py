"""The picture sent for approval: how a call looks from inside the lift, and a ghost's face up close."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import anime as a  # noqa: E402
import common as c  # noqa: E402
import places  # noqa: E402

out, only = sys.argv[sys.argv.index('--') + 1], sys.argv[sys.argv.index('--') + 2]


def place(key, x, y, mood, phase):
    person = a.make_person(key)
    a.draw_face(person, mood)
    if mood != 'normal':
        a.shadow_over_eyes(person)
    c.walk(person, phase)
    person['rig'].location = (x, y, 0)
    return person


def closeup(key, mood, path):
    c.reset()
    a.setup(560, 700)
    person = a.make_person(key)
    a.draw_face(person, mood)
    if mood != 'normal':
        a.shadow_over_eyes(person)
    c.stand(person)
    top = c.head_top(person)
    c.camera((0, -1.0, top - 0.14), (0, 0, top - 0.14), 80)
    c.render(path)


if only in ('all', 'scene'):
    c.reset()
    a.setup(1280, 720)
    places.cabin()
    places.corridor('plain')
    places.camera()
    place('congnhan', -0.34, 3.7, 'normal', 0.2)
    place('shipper', 0.42, 5.6, 'dead', 0.7)
    c.render(os.path.join(out, 'sample-scene.png'))
if only in ('all', 'faces'):
    closeup('congnhan', 'normal', os.path.join(out, 'sample-normal.png'))
    closeup('congnhan', 'dead', os.path.join(out, 'sample-ghost.png'))
