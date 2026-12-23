"""2D horror-anime look on top of the MPFB bodies: flat cel colours, ink outlines and drawn faces.

Nothing here depends on scene lights: every material works out its own two-tone shading from the
surface normal, so the same colours come out in sprites, backgrounds and the kill scenes.
"""
import math
import os
import random

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import common as c
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

LIGHT = Vector((-0.42, -0.72, 0.55)).normalized()


def rgb(code):
    """sRGB hex to the linear values Blender wants."""
    value = [int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in value)


def setup(width, height, transparent=False, samples=16):
    c.setup_render(width, height, samples=samples, transparent=transparent)
    scene = bpy.context.scene
    scene.cycles.use_denoising = False
    scene.cycles.transparent_max_bounces = 24
    scene.view_settings.view_transform = 'Standard'
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (*rgb('05070a'), 1)


class Nodes:
    def __init__(self, mat):
        self.tree = mat.node_tree
        self.tree.nodes.clear()

    def add(self, kind, **settings):
        node = self.tree.nodes.new(kind)
        for key, value in settings.items():
            setattr(node, key, value)
        return node

    def link(self, value, socket):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        else:
            socket.default_value = value

    def math(self, operation, a, b=None):
        node = self.add('ShaderNodeMath', operation=operation)
        self.link(a, node.inputs[0])
        if b is not None:
            self.link(b, node.inputs[1])
        return node.outputs[0]

    def mix(self, factor, a, b):
        node = self.add('ShaderNodeMix', data_type='RGBA')
        self.link(factor, node.inputs['Factor'])
        for name, value in (('A', a), ('B', b)):
            socket = next(s for s in node.inputs if s.name == name and s.type == 'RGBA')
            self.link(value if isinstance(value, bpy.types.NodeSocket) else (*value, 1), socket)
        return next(s for s in node.outputs if s.type == 'RGBA')


def toon(name, base, shadow, threshold=0.12, alpha_image=None, shine=None, split=None, fog=None, kage=None):
    """Two flat tones. split=(legs, legs_shadow, waist) recolours below the waist; fog=(start, length, colour)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    n = Nodes(mat)
    geometry = n.add('ShaderNodeNewGeometry')
    dot = n.add('ShaderNodeVectorMath', operation='DOT_PRODUCT')
    n.link(geometry.outputs['Normal'], dot.inputs[0])
    dot.inputs[1].default_value = LIGHT
    lit = n.math('GREATER_THAN', dot.outputs['Value'], threshold)
    colour = n.mix(lit, shadow, base)
    if split:
        legs, legs_shadow, waist = split
        coords = n.add('ShaderNodeTexCoord')
        axis = n.add('ShaderNodeSeparateXYZ')
        n.link(coords.outputs['Generated'], axis.inputs['Vector'])
        colour = n.mix(n.math('GREATER_THAN', axis.outputs['Z'], waist), n.mix(lit, legs_shadow, legs), colour)
    if shine:
        normal = n.add('ShaderNodeSeparateXYZ')
        n.link(geometry.outputs['Normal'], normal.inputs['Vector'])
        band = n.math('MULTIPLY', n.math('GREATER_THAN', normal.outputs['Z'], 0.5), n.math('LESS_THAN', normal.outputs['Z'], 0.68))
        colour = n.mix(n.math('MULTIPLY', band, lit), colour, shine)
    if kage:
        read = n.add('ShaderNodeAttribute', attribute_name='kage')
        colour = n.mix(read.outputs['Fac'], colour, kage)
    if fog:
        start, length, murk = fog
        axis = n.add('ShaderNodeSeparateXYZ')
        n.link(geometry.outputs['Position'], axis.inputs['Vector'])
        depth = n.math('MINIMUM', 1.0, n.math('MAXIMUM', 0.0, n.math('DIVIDE', n.math('SUBTRACT', axis.outputs['Y'], start), length)))
        # Stepped, like painted bands rather than a smooth gradient.
        depth = n.math('DIVIDE', n.math('ROUND', n.math('MULTIPLY', depth, 7)), 7)
        colour = n.mix(depth, colour, murk)
    glow = n.add('ShaderNodeEmission')
    n.link(colour, glow.inputs['Color'])
    out = n.add('ShaderNodeOutputMaterial')
    surface = glow.outputs['Emission']
    if alpha_image:
        image = n.add('ShaderNodeTexImage', image=alpha_image)
        clear = n.add('ShaderNodeBsdfTransparent')
        mask = n.add('ShaderNodeMixShader')
        n.link(n.math('GREATER_THAN', image.outputs['Alpha'], 0.3), mask.inputs['Fac'])
        n.link(clear.outputs['BSDF'], mask.inputs[1])
        n.link(surface, mask.inputs[2])
        surface = mask.outputs['Shader']
    n.link(surface, out.inputs['Surface'])
    return mat


def flat(code, name=None):
    return toon(name or code, rgb(code), rgb(code))


def ink_hull(colour='0b0708'):
    """Material for the inverted hull: only its far side shows, as a line around the shape."""
    mat = bpy.data.materials.new('ink')
    mat.use_nodes = True
    n = Nodes(mat)
    geometry = n.add('ShaderNodeNewGeometry')
    glow = n.add('ShaderNodeEmission')
    glow.inputs['Color'].default_value = (*rgb(colour), 1)
    clear = n.add('ShaderNodeBsdfTransparent')
    pick = n.add('ShaderNodeMixShader')
    skip = n.add('ShaderNodeAttribute', attribute_name='noink')
    n.link(n.math('MAXIMUM', geometry.outputs['Backfacing'], skip.outputs['Fac']), pick.inputs['Fac'])
    n.link(glow.outputs['Emission'], pick.inputs[1])
    n.link(clear.outputs['BSDF'], pick.inputs[2])
    out = n.add('ShaderNodeOutputMaterial')
    n.link(pick.outputs['Shader'], out.inputs['Surface'])
    return mat


def outline(obj, thickness=0.0042):
    obj.data.materials.append(ink_hull())
    modifier = obj.modifiers.new('ink', 'SOLIDIFY')
    modifier.thickness = thickness
    modifier.offset = 1
    modifier.use_flip_normals = True
    modifier.use_rim = False
    modifier.material_offset = len(obj.data.materials) - 1


def repaint(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.material_index = 0


# ---------------------------------------------------------------- the cast

SKIN = {'young': ('f6dccb', 'c99a92'), 'middle': ('ebc6ac', 'b3827a'), 'old': ('ddbb9f', 'a27a6d'), 'dead': ('b9c4b9', '6c7a7c')}

LOOKS = {
    'xoi':      dict(skin='old', hair='5b5a60', top='8a3f38', legs='25222a', eyes='6b4632', old=True, female=True),
    'shipper':  dict(skin='young', hair='1b1c26', top='1f7a45', legs='22273a', eyes='3d5a46', female=False),
    'congnhan': dict(skin='young', hair='241a22', top='35618f', legs='273654', eyes='4a5f8a', female=True),
    'totruong': dict(skin='old', hair='76767c', top='8d8468', legs='4d4636', eyes='4a3a30', old=True, female=False),
    'sinhvien': dict(skin='young', hair='221c1c', top='b9bcc4', legs='2a3f6e', eyes='5a4632', female=False),
    'laocong':  dict(skin='middle', hair='20161a', top='c98a1c', legs='2e3d38', eyes='59391f', female=True),
    'yta':      dict(skin='young', hair='3a241c', top='e6ebe4', legs='b9c6cc', eyes='6a4a3a', female=True),
    'baove':    dict(skin='middle', hair='3a3a42', top='2b467a', legs='1c2844', eyes='3a2c26', female=False),
    'vanphong': dict(skin='young', hair='14161f', top='2a2c38', legs='20222b', eyes='33465c', female=False),
    'banhmi':   dict(skin='middle', hair='241a16', top='b23b2c', legs='4c3929', eyes='4a2e1c', female=False),
    'crawler':  dict(skin='dead', hair='0d0a10', top='a9aa98', legs='a9aa98', eyes='3a2c26', female=True),
    'runner':   dict(skin='dead', hair='131016', top='2c2a30', legs='1d1c22', eyes='3a2c26', female=False),
}

# Gentle pushes towards anime proportions: big eyes, small nose and mouth, narrow chin.
FACE = [('eyes', 'l-eye-scale-incr', .7), ('eyes', 'r-eye-scale-incr', .7), ('nose', 'nose-scale-horiz-decr', .8),
        ('nose', 'nose-volume-decr', .7), ('nose', 'nose-scale-vert-decr', .5), ('chin', 'chin-width-decr', .6),
        ('mouth', 'mouth-scale-horiz-decr', .5)]


def target_path(folder, name):
    root = os.path.join(os.environ['BLENDER_USER_RESOURCES'], 'extensions', 'user_default', 'mpfb', 'data', 'targets', folder)
    return os.path.join(root, name + '.target.gz')


def make_person(key):
    spec, look = c.RESIDENTS.get(key) or c.MONSTERS[key], LOOKS[key]
    male = spec['sex'] == 'male'
    macro = {
        'gender': 1.0 if male else 0.0, 'age': spec['age'], 'muscle': spec['muscle'], 'weight': spec['weight'],
        'height': spec['height'], 'proportions': 0.8, 'cupsize': 0.45, 'firmness': 0.5,
        'race': {'asian': 1.0, 'caucasian': 0.0, 'african': 0.0},
    }
    body = HumanService.create_human(scale=0.1, feet_on_ground=True, macro_detail_dict=macro)
    for folder, name, weight in FACE:
        TargetService.load_target(body, target_path(folder, name), weight=weight if not look.get('old') else weight * 0.6)
    rig = HumanService.add_builtin_rig(body, 'game_engine')
    add = lambda subdir, name, kind: HumanService.add_mhclo_asset(
        c.asset(subdir, name), body, asset_type=kind, subdiv_levels=1, material_type='GAMEENGINE')
    eyes = add('eyes', 'low-poly', 'Eyes')
    teeth = add('teeth', 'teeth_base', 'Teeth')
    hair = add('hair', spec['hair'], 'Hair')
    clothes = [add('clothes', name, 'Clothes') for name in spec['clothes']]
    shoes = add('clothes', spec['shoes'], 'Clothes')
    person = dict(key=key, body=body, rig=rig, eyes=eyes, teeth=teeth, hair=hair, clothes=clothes, shoes=shoes, spec=spec, look=look)
    paint(person, SKIN[look['skin']])
    if spec['hat']:
        add_hat(person, spec['hat'])
    return person


def shade(code, amount=0.55):
    """The shadow tone of a colour: darker and a little bluer."""
    r, g, b = (int(code[i:i + 2], 16) for i in (0, 2, 4))
    return '%02x%02x%02x' % (int(r * amount), int(g * amount * 0.97), int(min(255, b * amount * 1.18)))


def paint(person, skin):
    look = person['look']
    repaint(person['body'], toon('skin', rgb(skin[0]), rgb(skin[1]), threshold=0.02, kage=rgb('1a1420')))
    outline(person['body'], 0.0032)
    for garment in person['clothes']:
        repaint(garment, toon('cloth', rgb(look['top']), rgb(shade(look['top'])), threshold=0.42, split=(rgb(look['legs']), rgb(shade(look['legs'])), 0.56)))
        outline(garment)
    repaint(person['shoes'], toon('shoe', rgb('33262a'), rgb('1b1418')))
    outline(person['shoes'])
    image = next((node.image for slot in person['hair'].material_slots for node in slot.material.node_tree.nodes
                  if node.type == 'TEX_IMAGE' and node.image and 'normal' not in node.image.name.lower()), None)
    repaint(person['hair'], toon('hair', rgb(look['hair']), rgb(shade(look['hair'], 0.5)), threshold=0.2,
                                 alpha_image=image, shine=rgb(shade(look['hair'], 2.1))))
    for name in ('eyes', 'teeth'):
        person[name].hide_render = True


def add_hat(person, kind):
    rig = person['rig']
    top = c.head_top(person)
    head = rig.matrix_world @ rig.pose.bones['head'].head
    if kind == 'conical':
        bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=0.25, radius2=0.004, depth=0.14,
                                        location=(head.x, head.y - 0.02, top + 0.016))
        hat = bpy.context.object
        repaint(hat, toon('leaf', rgb('cfb578'), rgb('8a7048'), threshold=0.45))
        outline(hat)
        c.parent_to_bone(hat, rig, 'head')
        person['hat'] = hat
        return
    if kind == 'nurse':
        white, red = toon('nurse', rgb('f2f4ee'), rgb('aeb9bc')), flat('c3242c')
        y = head.y - 0.07
        top += 0.022
        for name, location, size, mat in (('band', (head.x, y + 0.02, top + 0.004), (0.13, 0.085, 0.05), white),
                                          ('cross-up', (head.x, y - 0.025, top + 0.006), (0.009, 0.004, 0.032), red),
                                          ('cross-side', (head.x, y - 0.025, top + 0.006), (0.032, 0.004, 0.009), red)):
            part = c.box(name, location, size, mat, bevel=0.006 if name == 'band' else 0)
            if name == 'band':
                outline(part, 0.003)
            c.parent_to_bone(part, rig, 'head')
        return
    colour = ('2f4f86', '1a2c52') if kind == 'cap' else ('23995a', '135c38')
    centre = Vector((head.x, head.y - 0.005, top - 0.046))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.112, location=centre)
    dome = bpy.context.object
    dome.scale = (1.0, 1.14, 0.9)
    for vertex in dome.data.vertices:
        vertex.co.z = max(vertex.co.z, -0.022)
    bpy.ops.object.shade_smooth()
    repaint(dome, toon('shell', rgb(colour[0]), rgb(colour[1]), shine=None if kind == 'cap' else rgb('8fe0b0')))
    outline(dome)
    c.parent_to_bone(dome, rig, 'head')
    if kind == 'cap':
        for name, location, size, mat in (('visor', (head.x, centre.y - 0.135, top - 0.062), (0.15, 0.075, 0.012), flat('10151f')),
                                          ('badge', (head.x, centre.y - 0.128, top - 0.015), (0.026, 0.006, 0.03), flat('e2b94a'))):
            part = c.box(name, location, size, mat, bevel=0.004)
            c.parent_to_bone(part, rig, 'head')


# ---------------------------------------------------------------- drawn faces

class Pen:
    """Draws flat shapes on the front of a face. x is sideways, z is height, lift is the layer."""

    def __init__(self, person):
        self.person = person
        self.eyes = c.eye_centres(person)  # [left of the face (+x), right (-x)]
        self.front = min(e.y for e in self.eyes) - 0.001
        points = c.world_points(person['teeth'])
        self.mouth = Vector((sum(p.x for p in points) / len(points), 0, sum(p.z for p in points) / len(points) + 0.003))
        # The skin alone, without its ink line, so drawings sit on the face and not on the outline shell.
        hulls = [m for m in person['body'].modifiers if m.type == 'SOLIDIFY']
        for modifier in hulls:
            modifier.show_viewport = False
        points = c.world_points(person['body'])
        shown = person['body'].evaluated_get(bpy.context.evaluated_depsgraph_get())
        self.skin = BVHTree.FromPolygons(points, [list(p.vertices) for p in shown.data.polygons])
        for modifier in hulls:
            modifier.show_viewport = True

    def at(self, x, z, lift):
        hit = self.skin.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))[0]
        return Vector((x, min(self.front, hit.y if hit else self.front) - lift, z))

    def mesh(self, verts, faces, mat):
        data = bpy.data.meshes.new('ink')
        data.from_pydata(verts, [], faces)
        data.materials.append(mat)
        obj = bpy.data.objects.new('ink', data)
        bpy.context.collection.objects.link(obj)
        c.parent_to_bone(obj, self.person['rig'], 'head')
        return obj

    def fill(self, outline_points, lift, mat):
        centre = (sum(p[0] for p in outline_points) / len(outline_points), sum(p[1] for p in outline_points) / len(outline_points))
        verts = [self.at(*centre, lift)] + [self.at(x, z, lift) for x, z in outline_points]
        count = len(outline_points)
        return self.mesh(verts, [(0, 1 + i, 1 + (i + 1) % count) for i in range(count)], mat)

    def stroke(self, points, widths, lift, mat):
        """A brush line through points, with its own width at each one."""
        verts = []
        for i, (x, z) in enumerate(points):
            ax, az = points[max(0, i - 1)]
            bx, bz = points[min(len(points) - 1, i + 1)]
            length = math.hypot(bx - ax, bz - az) or 1
            nx, nz = -(bz - az) / length, (bx - ax) / length
            half = widths[i] / 2
            verts += [self.at(x + nx * half, z + nz * half, lift), self.at(x - nx * half, z - nz * half, lift)]
        return self.mesh(verts, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(points) - 1)], mat)


def curve(a, b, c_, steps=14):
    """Quadratic curve from a to c_ pulled towards b."""
    return [tuple((1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * c_[k] for k in (0, 1)) for t in (i / steps for i in range(steps + 1))]


def taper(count, peak, ends=0.25):
    return [peak * (ends + (1 - ends) * math.sin(math.pi * i / (count - 1))) for i in range(count)]


def draw_face(person, mood='normal'):
    """mood: normal | eyes (black sclera, red pupils) | smile (grin to the ears) | dead (both) |
    faceless (nothing there) | veil (hair over everything but one eye). Rest pose."""
    pen, look = Pen(person), person['look']
    if mood == 'faceless':
        return faceless(pen)
    if mood == 'veil':
        draw_face(person, 'eyes')
        return veil(Pen(person))
    ink, white = flat('140d12'), flat('f4f1ee')
    black_sclera = mood in ('eyes', 'dead')
    grinning, fear = mood in ('smile', 'dead'), mood == 'fear'
    skin_dark = flat(SKIN[look['skin']][1])
    for side, centre in zip((1, -1), pen.eyes):
        ex, ez = centre.x, centre.z
        half_w, half_h = 0.0205, 0.0092 if look.get('old') else 0.0118
        if grinning and not black_sclera:
            half_h *= 1.12
        if fear:
            half_h *= 1.3
        slant = 0.0022 if look['female'] else 0.0008

        def top(u):
            return ez + half_h * (1 - abs(u) ** 2.4) + u * slant

        def bottom(u):
            return ez - half_h * 0.78 * (1 - abs(u) ** 2.1) + u * slant

        steps = [i / 14 for i in range(-14, 15)]
        rim = [(ex + side * u * half_w, top(u)) for u in steps] + [(ex + side * u * half_w, bottom(u)) for u in reversed(steps)][1:-1]
        pen.fill(rim, 0.0046, flat('170309') if black_sclera else white)

        def disc(cx, cz, rx, rz, lift, mat):
            points = []
            for i in range(28):
                angle = i / 28 * math.tau
                x, z = cx + rx * math.cos(angle), cz + rz * math.sin(angle)
                u = max(-1.0, min(1.0, side * (x - ex) / half_w))
                points.append((x, max(bottom(u), min(top(u), z))))
            pen.fill(points, lift, mat)

        if black_sclera:
            disc(ex, ez, 0.0058, 0.0058, 0.0054, flat('b01322'))
            disc(ex, ez, 0.0026, 0.0026, 0.0060, white)
        else:
            small = 0.62 if grinning else 0.5 if fear else 1.0
            disc(ex, ez - 0.0006, 0.0102 * small, 0.0128 * small, 0.0052, flat(shade(look['eyes'], 0.6)))
            disc(ex, ez - 0.0048 * small, 0.0078 * small, 0.0064 * small, 0.0056, flat(look['eyes']))
            disc(ex, ez, 0.0042 * small, 0.0058 * small, 0.0060, ink)
            disc(ex - 0.0042, ez + 0.0050, 0.0030, 0.0033, 0.0066, white)
            disc(ex + 0.0040, ez - 0.0056, 0.0013, 0.0013, 0.0066, white)
        lash = [(ex + side * u * half_w, top(u)) for u in steps]
        widths = [(0.0012 + 0.0030 * ((u + 1) / 2)) * (1.15 if look['female'] else 0.85) for u in steps]
        pen.stroke(lash, widths, 0.0070, ink)
        if look['female'] and not look.get('old'):
            tip = (ex + side * half_w, top(1))
            pen.stroke(curve(tip, (tip[0] + side * 0.004, tip[1]), (tip[0] + side * 0.0065, tip[1] + 0.0042), 6), [0.003 * (1 - i / 6.6) for i in range(7)], 0.0071, ink)
        pen.stroke([(ex + side * u * half_w, bottom(u)) for u in steps[14:27]], taper(13, 0.0012), 0.0068, ink)
        brow_z = ez + half_h + 0.0115
        brow = curve((ex - side * 0.021, brow_z - (0.002 if side else 0)), (ex, brow_z + 0.0055), (ex + side * 0.023, brow_z + 0.0005))
        pen.stroke(brow, [0.0034 * (1 - 0.7 * i / 14) for i in range(15)] if not look['female'] else taper(15, 0.0020), 0.0066,
                   flat(shade(look['hair'], 0.8)))
        if look.get('old'):
            pen.stroke(curve((ex - side * 0.014, ez - 0.018), (ex, ez - 0.022), (ex + side * 0.018, ez - 0.016)), taper(15, 0.0011), 0.0050, skin_dark)
        if black_sclera or grinning:
            # Gloom lines under the eyes, the way horror manga draws them.
            rng = random.Random(f'{person["key"]}{side}')
            for i in range(9):
                x = ex + (i - 4) * 0.0046
                z = ez - half_h - 0.004 - abs(i - 4) * 0.0003
                pen.stroke([(x, z), (x + rng.uniform(-0.0008, 0.0008), z - rng.uniform(0.008, 0.017))], [0.0010, 0.0002], 0.0050, flat('3b2433'))
    mx, mz = pen.mouth.x, pen.mouth.z
    nose_z = (mz + pen.eyes[0].z) / 2 - 0.004
    pen.stroke([(mx + 0.002, nose_z + 0.006), (mx + 0.0036, nose_z), (mx + 0.001, nose_z - 0.0016)], [0.0003, 0.0014, 0.0003], 0.0056, skin_dark)
    if grinning:
        grin(pen, mx, mz)
    elif fear:
        gape = [(mx + 0.013 * math.cos(t), mz - 0.006 + 0.019 * math.sin(t)) for t in (i / 24 * math.tau for i in range(24))]
        pen.fill(gape, 0.0058, flat('2a0a10'))
        pen.stroke(gape + gape[:1], [0.0018] * 25, 0.0064, ink)
    elif look['female']:
        pen.fill(curve((mx - 0.012, mz), (mx, mz + 0.0046), (mx + 0.012, mz)) + curve((mx + 0.012, mz), (mx, mz - 0.0088), (mx - 0.012, mz))[1:-1], 0.0050, flat('b65a62'))
        pen.stroke(curve((mx - 0.013, mz + 0.0004), (mx, mz - 0.0022), (mx + 0.013, mz + 0.0004)), taper(15, 0.0014), 0.0056, ink)
    else:
        pen.stroke(curve((mx - 0.014, mz), (mx, mz - 0.0018), (mx + 0.014, mz)), taper(15, 0.0016), 0.0052, ink)
    hair(pen)
    calm_ink(person, pen)
    if look.get('old'):
        for side in (1, -1):
            pen.stroke(curve((mx + side * 0.012, nose_z - 0.004), (mx + side * 0.024, mz + 0.006), (mx + side * 0.025, mz - 0.008)), taper(15, 0.0011), 0.0050, skin_dark)


def grin(pen, mx, mz):
    """A crescent from ear to ear, packed with teeth."""
    half = 0.047
    rng = random.Random(pen.person['key'])
    us = [i / 20 for i in range(-20, 21)]
    upper = {u: mz - 0.004 + 0.027 * abs(u) ** 2.3 for u in us}
    lower = {u: mz - 0.021 * (1 - abs(u) ** 2.1) - 0.004 + 0.027 * abs(u) ** 2.3 for u in us}
    top = [(mx + u * half, upper[u]) for u in us]
    low = [(mx + u * half, lower[u]) for u in us]
    verts = [pen.at(x, z, 0.0060) for x, z in top] + [pen.at(x, z, 0.0060) for x, z in low]
    count = len(us)
    pen.mesh(verts, [(i, i + 1, count + i + 1, count + i) for i in range(count - 1)], flat('2a0308'))
    ivory = flat('e9e2c8')
    for row, sign in ((upper, -1), (lower, 1)):
        for i in range(2, count - 2, 3):
            a, b = us[i - 1], us[i + 2] if i + 2 < count else us[-1]
            middle = us[i]
            gap = upper[middle] - lower[middle]
            length = gap * rng.uniform(0.5, 0.78)
            tip = (mx + (middle + rng.uniform(-0.02, 0.02)) * half, row[middle] + sign * length)
            pen.fill([(mx + a * half, row[a]), tip, (mx + b * half, row[b])], 0.0068 + (0.0002 if sign > 0 else 0), ivory)
    ink = flat('0d0507')
    pen.stroke(top, [0.0004 + 0.0021 * (1 - abs(u) ** 3) for u in us], 0.0076, ink)
    pen.stroke(low, [0.0004 + 0.0024 * (1 - abs(u) ** 3) for u in us], 0.0076, ink)
    for side in (1, -1):
        corner = (mx + side * half, upper[side])
        pen.stroke(curve((corner[0] - side * 0.003, corner[1] - 0.005), (corner[0] + side * 0.003, corner[1]), (corner[0] + side * 0.004, corner[1] + 0.006), 6),
                   taper(7, 0.0016), 0.0076, ink)


def shadow_over_eyes(person, strength=0.85):
    """The classic horror-anime shade: brow and forehead fall into darkness. Rest pose."""
    eye_z = c.eye_centres(person)[0].z
    body = person['body']
    attribute = body.data.attributes.get('kage') or body.data.attributes.new('kage', 'FLOAT', 'POINT')
    for index, point in enumerate(c.rest_points(body)):
        rise = max(0.0, min(1.0, (point.z - (eye_z - 0.014)) / 0.05))
        attribute.data[index].value = rise * rise * (3 - 2 * rise) * strength


def calm_ink(person, pen):
    """No ink shell over the middle of the face: nostrils and lips would grow stray lines."""
    body, eye_z = person['body'], pen.eyes[0].z
    attribute = body.data.attributes.get('noink') or body.data.attributes.new('noink', 'FLOAT', 'POINT')
    for index, point in enumerate(c.rest_points(body)):
        inside = abs(point.x) < 0.05 and pen.mouth.z - 0.022 < point.z < eye_z + 0.04 and point.y < pen.front + 0.045
        attribute.data[index].value = 1.0 if inside else 0.0


# fringe: (where the tip falls, how low it reaches below the hairline); locks: how far they hang below the eyes
HAIR = {
    'xoi': dict(fringe=[-.75, -.35, .1, .55], drop=.030, locks=.085, width=.022),
    'shipper': dict(fringe=[-.7, -.3, .15, .6], drop=.030, locks=.012, width=.012),
    'congnhan': dict(fringe=[-.8, -.45, -.1, .3, .72], drop=.043, locks=.19, width=.024),
    'totruong': dict(fringe=[], drop=0, locks=.008, width=.010),
    'sinhvien': dict(fringe=[-.75, -.4, -.05, .32, .68], drop=.047, locks=.028, width=.014),
    'laocong': dict(fringe=[-.6, -.15, .35, .75], drop=.036, locks=.11, width=.028),
    'yta': dict(fringe=[-.65, -.25, .2, .62], drop=.034, locks=.095, width=.030),
    'baove': dict(fringe=[], drop=0, locks=.010, width=.012),
    'vanphong': dict(fringe=[-.7, -.42, -.12, .2], drop=.040, locks=.02, width=.013),
    'banhmi': dict(fringe=[], drop=0, locks=.006, width=.012),
    'crawler': dict(fringe=[-.8, -.5, .55, .85], drop=.075, locks=.27, width=.034),
    'runner': dict(fringe=[-.7, -.2, .3, .75], drop=.05, locks=.15, width=.026),
}


def hair(pen):
    """Anime hair drawn over the head: crown, pointed fringe and side locks."""
    person, look = pen.person, pen.person['look']
    spec, rng = HAIR[person['key']], random.Random(person['key'])
    top, eye_z = c.head_top(person), pen.eyes[0].z
    ink, fill, light = flat('100a10'), flat(look['hair']), flat(shade(look['hair'], 2.0))
    y = pen.front - 0.012
    half, line = 0.079, eye_z + (0.056 if spec['fringe'] else 0.066)
    hat = person['spec']['hat']

    def poly(points, depth, mat):
        cx, cz = sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points)
        verts = [(cx, depth, cz)] + [(x, depth, z) for x, z in points]
        return pen.mesh(verts, [(0, 1 + i, 1 + (i + 1) % len(points)) for i in range(len(points))], mat)

    def edge(points, width, depth=y - 0.001):
        verts = []
        for i, (x, z) in enumerate(points):
            ax, az = points[max(0, i - 1)]
            bx, bz = points[min(len(points) - 1, i + 1)]
            length = math.hypot(bx - ax, bz - az) or 1
            w = width * (0.35 + 0.65 * math.sin(math.pi * (i + 0.5) / len(points))) / 2
            nx, nz = -(bz - az) / length * w, (bx - ax) / length * w
            verts += [(x + nx, depth, z + nz), (x - nx, depth, z - nz)]
        pen.mesh(verts, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(points) - 1)], ink)

    if not hat:
        arc = [(half * math.cos(a_), line + (top + 0.02 - line) * math.sin(a_)) for a_ in (math.pi * i / 24 for i in range(25))]
        poly(arc, y, fill)
        edge(arc, 0.0032)
        shine_z = line + (top - line) * 0.62
        poly([(-0.048 + 0.008 * i, shine_z + (0.006 if i % 2 else -0.004) - abs(i - 6) * 0.0011) for i in range(13)] +
             [(0.048 - 0.016 * i, shine_z - 0.009 - abs(3 - i) * 0.0012) for i in range(7)], y - 0.0005, light)
        if not spec['fringe']:  # receding: just the hairline
            edge(curve((-half, line), (0, line + 0.014), (half, line)), 0.002)
    for index, where in enumerate(spec['fringe']):
        root = where * half * 0.85
        width = 0.042 if len(spec['fringe']) < 5 else 0.036
        lean = rng.uniform(-0.012, 0.012) - where * 0.004
        tip = (root + lean, line - spec['drop'] * rng.uniform(0.75, 1.05))
        left = curve((root - width / 2, line + 0.012), (root - width / 3 + lean * 0.3, line - spec['drop'] * 0.35), tip, 8)
        right = curve(tip, (root + width / 4 + lean * 0.7, line - spec['drop'] * 0.25), (root + width / 2, line + 0.012), 8)
        depth = y - 0.0015 - index * 0.0004
        poly(left + right[1:], depth, fill)
        edge(left, 0.0022, depth - 0.0002)
        edge(right, 0.0022, depth - 0.0002)
    for side in (1, -1):
        x0, start = side * (half - 0.006), line + 0.008
        end = (side * (half - 0.012 + rng.uniform(-0.006, 0.008)), eye_z - spec['locks'])
        outer = curve((x0 + side * 0.006, start), (side * (half + spec['width'] * 0.8), (start + end[1]) / 2), end, 12)
        inner = curve(end, (side * (half - spec['width']), (start + end[1]) / 2), (x0 - side * spec['width'] * 0.7, start), 12)
        poly(outer + inner[1:], y - 0.003, fill)
        edge(outer, 0.0028, y - 0.0033)
        edge(inner, 0.0022, y - 0.0033)


def back_of_hair(person):
    """For someone seen from behind: the hair that would hang down their back."""
    pen, look = Pen(person), person['look']
    spec = HAIR[person['key']]
    top, eye_z = c.head_top(person), pen.eyes[0].z
    head = person['rig'].matrix_world @ person['rig'].pose.bones['head'].head
    low = eye_z - max(spec['locks'], 0.055)
    half, line, y = 0.082, eye_z + 0.02, head.y + 0.105
    points = [(half * math.cos(t), line + (top + 0.016 - line) * math.sin(t)) for t in (math.pi * i / 20 for i in range(21))]
    points += [(-half - 0.004, low + 0.02), (-half * 0.5, low - 0.012), (-half * 0.15, low + 0.012), (half * 0.2, low - 0.014), (half * 0.6, low + 0.008), (half + 0.004, low + 0.016)]
    verts = [(0, y, line)] + [(x, y, z) for x, z in points]
    pen.mesh(verts, [(0, 1 + i, 1 + (i + 1) % len(points)) for i in range(len(points))], flat(look['hair']))
    edge = points + points[:1]
    lines = []
    for x, z in edge:
        lines += [(x, y + 0.001, z), (x * 1.045, y + 0.001, line + (z - line) * 1.045)]
    pen.mesh(lines, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(edge) - 1)], flat('100a10'))


def gaping_mouth(person):
    """The mouth unhinged: a black hole down past the chin with fangs top and bottom. Returns the parts."""
    pen = Pen(person)
    mx, mz = pen.mouth.x, pen.mouth.z
    us = [i / 14 for i in range(-14, 15)]
    half = 0.043
    upper = {u: mz + 0.002 + 0.022 * abs(u) ** 2.2 for u in us}
    lower = {u: mz - 0.062 * max(0.0, 1 - abs(u) ** 2) ** 0.55 + 0.022 * abs(u) ** 2.2 for u in us}
    top, low = [(mx + u * half, upper[u]) for u in us], [(mx + u * half, lower[u]) for u in us]
    count, lift = len(us), 0.016
    verts = [pen.at(x, z, lift) for x, z in top] + [pen.at(x, z, lift) for x, z in low]
    parts = [pen.mesh(verts, [(i, i + 1, count + i + 1, count + i) for i in range(count - 1)], flat('140104'))]
    parts.append(pen.fill([(mx - 0.017, mz - 0.050), (mx, mz - 0.031), (mx + 0.017, mz - 0.050), (mx, mz - 0.058)], lift + 0.001, flat('5a0d16')))
    rng = random.Random(person['key'] + 'maw')
    ivory = flat('e9e2c8')
    for row, sign in ((upper, -1), (lower, 1)):
        for i in range(1, count - 2, 2):
            a_, b = us[i], us[i + 2]
            middle = us[i + 1]
            length = (0.007 + 0.010 * (1 - abs(middle))) * rng.uniform(0.6, 1.15)
            tip = (mx + (middle + rng.uniform(-0.03, 0.03)) * half, row[middle] + sign * length)
            parts.append(pen.fill([(mx + a_ * half, row[a_]), tip, (mx + b * half, row[b])], lift + 0.002, ivory))
    ink = flat('050102')
    parts.append(pen.stroke(top + low[::-1] + top[:1], [0.0032] * (2 * count + 1), lift + 0.003, ink))
    return parts


def faceless(pen):
    """Smooth skin where a face should be."""
    person = pen.person
    skin = SKIN['dead']
    # Swap only the colour: painting twice would add a second ink shell over the first.
    person['body'].data.materials[0] = toon('blank-skin', rgb(skin[0]), rgb(skin[1]), threshold=0.02)
    blank = flat(skin[0])
    for centre in pen.eyes:
        pen.fill([(centre.x + 0.028 * math.cos(t), centre.z + 0.022 * math.sin(t)) for t in (i / 24 * math.tau for i in range(24))], 0.006, blank)
    mx, mz = pen.mouth.x, pen.mouth.z
    pen.fill([(mx + 0.032 * math.cos(t), mz + 0.02 * math.sin(t)) for t in (i / 24 * math.tau for i in range(24))], 0.006, blank)
    hair(pen)
    calm_ink(person, pen)


def veil(pen):
    """Long wet hair hanging over the face, with one eye looking out."""
    person, look = pen.person, pen.person['look']
    rng = random.Random(person['key'] + 'veil')
    top, eye_z = c.head_top(person), pen.eyes[0].z
    if person['spec']['hat']:
        top -= 0.045
    fill, ink = flat('0e0a10'), flat('050306')
    y = pen.front - 0.022
    peek = pen.eyes[1]
    for index, x in enumerate((-0.07, -0.052, -0.012, 0.004, 0.018, 0.034, 0.05, 0.066)):
        width = 0.024 if abs(x) < 0.06 else 0.03
        if abs(x - peek.x) < 0.02:
            continue
        low = eye_z - rng.uniform(0.11, 0.17)
        sway = rng.uniform(-0.012, 0.012)
        left = curve((x * 0.55 - width / 2, top + 0.008), (x - width * 0.6, (top + low) / 2), (x + sway, low), 10)
        right = curve((x + sway, low), (x + width * 0.6, (top + low) / 2), (x * 0.55 + width / 2, top + 0.008), 10)
        points = left + right[1:]
        depth = y - index * 0.0004
        cx, cz = sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points)
        verts = [(cx, depth, cz)] + [(px, depth, pz) for px, pz in points]
        pen.mesh(verts, [(0, 1 + i, 1 + (i + 1) % len(points)) for i in range(len(points))], fill)
        pen.mesh([v for i, (px, pz) in enumerate(left) for v in ((px - 0.0009, depth - 0.0002, pz), (px + 0.0009, depth - 0.0002, pz))],
                 [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(left) - 1)], ink)


def long_neck(person, stretch=0.16):
    """Push the head up off the shoulders; the neck skin stretches after it. Pose, not rest."""
    bone = person['rig'].pose.bones['head']
    bone.location = (0, stretch, 0)
