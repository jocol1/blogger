"""Sleeping xe ôm driver on the passenger card. Same toon materials as the stall owner.
blender --background --python-exit-code 1 --python tools/lift-art/downhill.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import anime as art
import common as c

c.reset()
art.setup(240, 240, transparent=True)


def oval(name, mat, xyz, size, tilt=0, ink=False):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=xyz)
    obj = bpy.context.object
    obj.name, obj.scale = name, size
    obj.rotation_euler.y = tilt
    art.repaint(obj, mat)
    if ink:
        art.outline(obj, .034)


skin = art.toon('skin', art.rgb('ffc88d'), art.rgb('d37a55'))
helmet = art.toon('helmet', art.rgb('18bfa6'), art.rgb('096c67'))
cream = art.flat('fff7d5')
dark = art.flat('432520')
oval('coat', helmet, (0,0,-1.1), (1.04,.7,.7), ink=True)
oval('face', skin, (0,0,0), (.89,.8,.85), ink=True)
for side in (-1,1):
    oval('ear', skin, (side*.83,-.04,-.06), (.17,.14,.21), ink=True)
    oval('strap', dark, (side*.73,-.41,-.06), (.055,.09,.42), side*.12)
    oval('cheek', art.flat('ed9068'), (side*.5,-.64,-.23), (.14,.04,.08))
    oval('eyelid', dark, (side*.33,-.75,-.06), (.145,.054,.034), side*.2)
    oval('brow', dark, (side*.32,-.75,.085), (.145,.054,.037), -side*.21)
    oval('moustache', dark, (side*.15,-.74,-.34), (.21,.09,.083), side*.3)
oval('nose', skin, (0,-.8,-.19), (.124,.1,.09), ink=True)
oval('snore', dark, (0,-.66,-.48), (.101,.085,.12))
oval('helmet', helmet, (0,0,.45), (1,.92,.74), ink=True)
oval('stripe', cream, (0,0,.46), (.19,.935,.75))
oval('visor', helmet, (0,-.49,.26), (1,.62,.123), ink=True)
oval('shine', cream, (-.53,-.74,.69), (.13,.06,.065), -.5)
c.camera((.46,-6,.1), (0,0,0), 78)
c.render(os.path.abspath('public/tea/downhill/driver.png'))
