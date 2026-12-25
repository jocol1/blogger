"""Cô Ba, who runs the stall in the small games: poses from the waist up, see-through behind.
   blender --background --python tools/lift-art/tofu.py -- output/tofu-art [pose ...]
   Đậu phụ né dao (with her cleaver): idle raise chop shock laugh. Lạc với hạt dưa: watch point scold out nod.
   then: python tools/lift-art/tofu_pack.py output/tofu-art public/tea/tofu cook idle raise chop shock laugh
         python tools/lift-art/tofu_pack.py output/tofu-art public/tea/nuts owner watch point scold out nod"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

import anime as a  # noqa: E402
import common as c  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
out, only = os.path.abspath(args[0]), args[1:]

c.RESIDENTS['bundau'] = dict(sex='female', age=0.6, weight=0.62, height=0.45, muscle=0.5, skin='middleage_asian_female',
                             hair='ponytail01', brows='eyebrow002', clothes=['female_casualsuit01'], shoes='shoes02',
                             tint=(0.8, 0.5, 0.2), legs=(0.03, 0.03, 0.05), hat=None)
a.LOOKS['bundau'] = {**a.LOOKS['laocong'], 'top': 'f0b63a', 'legs': '3a3f5c', 'hair': '4a2a22', 'eyes': 'a8482c', 'female': True, 'old': False}
a.HAIR['bundau'] = dict(fringe=[-.62, -.2, .28, .68], drop=.034, locks=.07, width=.024)

INK, WHITE, RED = '140d12', 'f4f1ee', 'c8322b'


def on_front(person, x, z):
    hit = person['front'].ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))[0]
    return hit.y if hit else None


def apron(person):
    """A red bib with a white pocket, laid over the shirt. Rest pose."""
    from mathutils.bvhtree import BVHTree
    rig, garment = person['rig'], person['clothes'][0]
    points = c.world_points(garment)
    shown = garment.evaluated_get(bpy.context.evaluated_depsgraph_get())
    person['front'] = BVHTree.FromPolygons(points, [list(p.vertices) for p in shown.data.polygons])
    chest = (rig.matrix_world @ rig.pose.bones['spine_03'].head).z
    hips = (rig.matrix_world @ rig.pose.bones['pelvis'].head).z

    def cloth(name, x0, x1, z0, z1, lift, mat, cols=14, rows=20, narrow=0.0):
        verts, faces, last = [], [], -0.12
        for r in range(rows + 1):
            v = r / rows
            z = z0 + (z1 - z0) * v
            for k in range(cols + 1):
                u = k / cols * 2 - 1
                x = (x0 + x1) / 2 + u * (x1 - x0) / 2 * (1 - narrow * max(0.0, v - 0.45) / 0.55)
                y = on_front(person, x, z)
                last = y if y is not None else last
                verts.append((x, last - lift, z))
        for r in range(rows):
            for k in range(cols):
                i = r * (cols + 1) + k
                faces.append((i, i + 1, i + cols + 2, i + cols + 1))
        data = bpy.data.meshes.new(name)
        data.from_pydata(verts, [], faces)
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        for polygon in data.polygons:
            polygon.use_smooth = True
        a.repaint(obj, mat)
        # It bends with the body underneath it.
        copy = obj.modifiers.new('weights', 'DATA_TRANSFER')
        copy.object = garment
        copy.use_vert_data = True
        copy.data_types_verts = {'VGROUP_WEIGHTS'}
        copy.vert_mapping = 'POLYINTERP_NEAREST'
        for group in garment.vertex_groups:
            obj.vertex_groups.new(name=group.name)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=copy.name)
        arm = obj.modifiers.new('rig', 'ARMATURE')
        arm.object = rig
        return obj
    red = a.toon('apron', a.rgb(RED), a.rgb(a.shade(RED, 0.6)), threshold=0.4)
    cloth('apron', -0.135, 0.135, hips - 0.14, chest + 0.1, 0.012, red, narrow=0.32)
    cloth('pocket', -0.07, 0.07, hips + 0.0, hips + 0.1, 0.018, a.flat('f6ead2'))


def knife(person):
    """A wide cleaver in the right hand, edge down."""
    rig = person['rig']
    bpy.context.view_layer.update()
    hand = rig.pose.bones['hand_r']
    palm = rig.matrix_world @ (hand.head.lerp(hand.tail, 0.9))
    along = ((rig.matrix_world @ hand.tail) - (rig.matrix_world @ hand.head)).normalized()
    steel, wood = a.toon('steel', a.rgb('dfe7ea'), a.rgb('8fa0aa'), threshold=0.35, shine=a.rgb('ffffff')), a.toon('wood', a.rgb('8a5530'), a.rgb('563219'))
    # The handle lies across the palm, pointing forward (-Y); the blade carries on from it.
    parts = [c.box('handle', (palm.x, palm.y - 0.01, palm.z), (0.026, 0.13, 0.03), wood, bevel=0.008),
             c.box('blade', (palm.x - 0.03, palm.y - 0.185, palm.z - 0.012), (0.13, 0.22, 0.008), steel, bevel=0.003, rotation=(0, math.radians(-24), 0))]
    for part in parts:
        a.outline(part, 0.004)
        c.parent_to_bone(part, rig, 'hand_r')
    return along


def brows(pen, angry):
    ink = a.flat(INK)
    for side, eye in zip((1, -1), pen.eyes):
        inner, outer = (eye.x - side * 0.019, eye.z + (0.013 if angry else 0.029)), (eye.x + side * 0.022, eye.z + (0.027 if angry else 0.021))
        pen.stroke(a.curve(inner, (eye.x, (inner[1] + outer[1]) / 2 + 0.004), outer), a.taper(15, 0.0044), 0.0080, ink)


def laughing(person):
    pen = a.Pen(person)
    ink = a.flat(INK)
    for side, eye in zip((1, -1), pen.eyes):
        pen.stroke(a.curve((eye.x - 0.02, eye.z - 0.004), (eye.x, eye.z + 0.021), (eye.x + 0.02, eye.z - 0.004)), a.taper(15, 0.0042), 0.0070, ink)
        for k in range(3):
            x = eye.x + side * (0.006 + k * 0.006)
            pen.stroke([(x, eye.z - 0.016), (x - 0.003, eye.z - 0.024)], [0.0015, 0.0008], 0.0050, a.flat('d8716a'))
    mx, mz = pen.mouth.x, pen.mouth.z
    top = a.curve((mx - 0.026, mz + 0.006), (mx, mz + 0.001), (mx + 0.026, mz + 0.006))
    low = a.curve((mx + 0.026, mz + 0.006), (mx, mz - 0.052), (mx - 0.026, mz + 0.006))
    pen.fill(top + low[1:-1], 0.0058, a.flat('5a1218'))
    pen.fill(a.curve((mx - 0.023, mz + 0.004), (mx, mz + 0.0), (mx + 0.023, mz + 0.004)) + a.curve((mx + 0.021, mz - 0.002), (mx, mz - 0.007), (mx - 0.021, mz - 0.002)), 0.0062, a.flat(WHITE))
    pen.fill(a.curve((mx - 0.012, mz - 0.017), (mx, mz - 0.008), (mx + 0.012, mz - 0.017)) + a.curve((mx + 0.012, mz - 0.017), (mx, mz - 0.025), (mx - 0.012, mz - 0.017))[1:-1], 0.0061, a.flat('d8716a'))
    pen.stroke(top + low[1:] , [0.0018] * (len(top) + len(low) - 1), 0.0066, ink)
    a.hair(pen)
    a.calm_ink(person, pen)


def shouting(person):
    """Teeth and all, over the calm mouth."""
    pen = a.Pen(person)
    mx, mz = pen.mouth.x, pen.mouth.z
    top = a.curve((mx - 0.021, mz + 0.010), (mx, mz + 0.018), (mx + 0.021, mz + 0.010))
    low = a.curve((mx + 0.021, mz + 0.010), (mx + 0.017, mz - 0.044), (mx - 0.017, mz - 0.044))
    pen.fill(top + low[1:], 0.0072, a.flat('5a1218'))
    pen.fill(a.curve((mx - 0.017, mz + 0.008), (mx, mz + 0.014), (mx + 0.017, mz + 0.008)) + a.curve((mx + 0.016, mz + 0.002), (mx, mz + 0.006), (mx - 0.016, mz + 0.002)), 0.0078, a.flat(WHITE))
    pen.fill(a.curve((mx - 0.012, mz - 0.024), (mx, mz - 0.014), (mx + 0.012, mz - 0.024)) + a.curve((mx + 0.012, mz - 0.026), (mx, mz - 0.031), (mx - 0.012, mz - 0.026))[1:-1], 0.0077, a.flat('d8716a'))
    pen.stroke(top + low[1:] + [top[0]], [0.0018] * (len(top) + len(low)), 0.0082, a.flat(INK))


def bun(person):
    """Hair tied up on top, with a red band: she is working."""
    rig = person['rig']
    head = rig.matrix_world @ rig.pose.bones['head'].head
    top = c.head_top(person)
    dark = a.toon('bun', a.rgb(person['look']['hair']), a.rgb(a.shade(person['look']['hair'], 0.5)), threshold=0.2, shine=a.rgb(a.shade(person['look']['hair'], 2.1)))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.052, location=(head.x, head.y + 0.01, top + 0.048))
    ball = bpy.context.object
    bpy.ops.object.shade_smooth()
    a.repaint(ball, dark)
    a.outline(ball)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.03, minor_radius=0.011, location=(head.x, head.y + 0.008, top + 0.014))
    band = bpy.context.object
    a.repaint(band, a.toon('band', a.rgb(RED), a.rgb(a.shade(RED, 0.6))))
    a.outline(band, 0.003)
    for part in (ball, band):
        c.parent_to_bone(part, rig, 'head')


def pose(person, name):
    rig = person['rig']
    c.stand(person)
    right, left = 'upperarm_r', 'upperarm_l'
    if name == 'idle':
        c.turn(rig, right, 'X', -28); c.turn(rig, 'lowerarm_r', 'X', -88); c.turn(rig, left, 'Y', 12); c.turn(rig, 'lowerarm_l', 'X', -28)
        c.turn(rig, 'neck_01', 'X', 7)
    if name == 'raise':
        c.turn(rig, right, 'Y', 34); c.turn(rig, right, 'X', -96); c.turn(rig, 'lowerarm_r', 'X', -22); c.turn(rig, left, 'X', -46); c.turn(rig, 'lowerarm_l', 'X', -34)
        c.turn(rig, 'spine_01', 'X', -7); c.turn(rig, 'spine_02', 'Z', -12); c.turn(rig, 'neck_01', 'Z', 10); c.turn(rig, 'neck_01', 'X', 10)
    if name == 'chop':
        c.turn(rig, 'spine_01', 'X', 17); c.turn(rig, 'spine_02', 'Z', 14)
        c.turn(rig, right, 'X', -44); c.turn(rig, 'lowerarm_r', 'X', -16); c.turn(rig, left, 'X', -34); c.turn(rig, 'lowerarm_l', 'X', -22); c.turn(rig, 'neck_01', 'X', -8)
    if name == 'shock':
        c.turn(rig, 'spine_01', 'X', -10)
        for side, sign in (('l', 1), ('r', -1)):
            c.turn(rig, f'upperarm_{side}', 'Y', -sign * 40); c.turn(rig, f'upperarm_{side}', 'X', -38); c.turn(rig, f'lowerarm_{side}', 'X', -92)
    if name == 'watch':
        for side, sign in (('l', 1), ('r', -1)):
            c.turn(rig, f'upperarm_{side}', 'Y', -sign * 34); c.turn(rig, f'lowerarm_{side}', 'Y', sign * 78)
        c.turn(rig, 'neck_01', 'X', 12); c.turn(rig, 'neck_01', 'Y', 5)
    if name in ('point', 'scold'):
        c.turn(rig, 'spine_01', 'X', 12 if name == 'scold' else 4)
        c.turn(rig, right, 'X', -78 if name == 'scold' else -52); c.turn(rig, right, 'Z', -10); c.turn(rig, 'lowerarm_r', 'X', -14 if name == 'scold' else -76)
        c.turn(rig, left, 'Y', -34); c.turn(rig, 'lowerarm_l', 'Y', 78); c.turn(rig, 'neck_01', 'X', 6)
    if name == 'out':
        c.turn(rig, 'spine_02', 'Z', -14); c.turn(rig, right, 'Y', 82); c.turn(rig, left, 'Y', -34); c.turn(rig, 'lowerarm_l', 'Y', 78); c.turn(rig, 'neck_01', 'Z', 12); c.turn(rig, 'neck_01', 'X', 6)
    if name == 'nod':
        c.turn(rig, 'neck_01', 'X', 12); c.turn(rig, left, 'X', -30); c.turn(rig, 'lowerarm_l', 'X', -88); c.turn(rig, right, 'X', -30); c.turn(rig, 'lowerarm_r', 'X', -88)
    if name in ('point', 'scold', 'out'):
        # Every finger but the first is folded away.
        for bone in rig.pose.bones:
            if bone.name.endswith('_r') and bone.name.split('_')[0] in ('middle', 'ring', 'pinky'):
                c.turn(rig, bone.name, 'X', 70)
    if name == 'laugh':
        c.turn(rig, 'spine_01', 'X', -8); c.turn(rig, 'neck_01', 'X', -8)
        c.turn(rig, right, 'X', -30); c.turn(rig, 'lowerarm_r', 'X', -84); c.turn(rig, left, 'Y', 20); c.turn(rig, 'lowerarm_l', 'X', -64); c.turn(rig, 'lowerarm_l', 'Z', -40)


os.makedirs(out, exist_ok=True)
for name in only or ('idle', 'raise', 'chop', 'shock', 'laugh'):
    c.reset()
    a.setup(720, 720, transparent=True)
    person = a.make_person('bundau')
    if name in ('laugh', 'nod'):
        laughing(person)
    else:
        a.draw_face(person, 'fear' if name == 'shock' else 'normal')
        brows(a.Pen(person), name != 'shock')
        if name in ('scold', 'out'):
            shouting(person)
    bun(person)
    apron(person)
    c.stand(person)
    if name in ('idle', 'raise', 'chop', 'shock', 'laugh'):
        knife(person)
    pose(person, name)
    c.camera((0, -4.2, 1.5), (0, 0, 1.36), 118)
    c.render(os.path.join(out, f'{name}.png'))
