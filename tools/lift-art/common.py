"""Shared helpers for rendering the lift game's art. Run through render.ps1 / blender --background.

People come from MPFB (MakeHuman for Blender) with the CC0 system assets, installed into
output/lift-art/blender-user so the normal Blender profile is never touched. See README.md.
"""
import math
import os
import random

import bpy
from mathutils import Matrix, Vector

from bl_ext.user_default.mpfb.services.assetservice import AssetService
from bl_ext.user_default.mpfb.services.humanservice import HumanService

SKIN_DIR = {'female': 'female', 'male': 'male'}


def reset():
    bpy.ops.wm.read_homefile(use_empty=True)


def setup_render(width, height, samples=48, transparent=False, exposure=0.0):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(device.type == kind for device in prefs.devices):
                for device in prefs.devices:
                    device.use = device.type == kind
                scene.cycles.device = 'GPU'
                break
        except TypeError:
            continue
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = exposure
    world = bpy.data.worlds.new('dark')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.005, 0.007, 0.01, 1)
    scene.world = world


def render(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def material(name, color, roughness=0.8, metallic=0.0, emission=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1)
        bsdf.inputs['Emission Strength'].default_value = strength
    return mat


def grime(mat, scale=2.5, dark=0.35):
    """Stains and damp: multiply the base colour by soft noise."""
    tree = mat.node_tree
    bsdf = tree.nodes['Principled BSDF']
    base = tuple(bsdf.inputs['Base Color'].default_value)
    coords = tree.nodes.new('ShaderNodeNewGeometry')
    noise = tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 8
    noise.inputs['Roughness'].default_value = 0.65
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.36
    ramp.color_ramp.elements[0].color = (base[0] * dark, base[1] * dark, base[2] * dark * 0.8, 1)
    ramp.color_ramp.elements[1].position = 0.66
    ramp.color_ramp.elements[1].color = base
    tree.links.new(coords.outputs['Position'], noise.inputs['Vector'])
    tree.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    tree.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def box(name, location, size, mat, bevel=0.0, rotation=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    x, y, z = (value / 2 for value in size)
    verts = [(sx * x, sy * y, sz * z) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location, obj.rotation_euler = location, rotation
    bpy.context.collection.objects.link(obj)
    if bevel:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width, mod.segments = bevel, 2
    return obj


def light(kind, location, energy, color=(1, 1, 1), size=0.3, rotation=(0, 0, 0), spot=None):
    data = bpy.data.lights.new(kind, kind)
    data.energy, data.color = energy, color
    if kind == 'AREA':
        data.size = size
    elif kind in ('POINT', 'SPOT'):
        data.shadow_soft_size = size
    if spot:
        data.spot_size, data.spot_blend = spot, 0.6
    obj = bpy.data.objects.new(kind, data)
    obj.location, obj.rotation_euler = location, rotation
    bpy.context.collection.objects.link(obj)
    return obj


def camera(location, target, lens=32):
    data = bpy.data.cameras.new('cam')
    data.lens = lens
    obj = bpy.data.objects.new('cam', data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector(target) - Vector(location)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = obj
    return obj


# ---------------------------------------------------------------- people

RESIDENTS = {
    'xoi':      dict(sex='female', age=0.82, weight=0.68, height=0.3, muscle=0.45, skin='old_asian_female',
                     hair='bob02', brows='eyebrow001', clothes=['female_casualsuit01'], shoes='shoes02',
                     tint=(0.42, 0.20, 0.16), legs=(0.025, 0.022, 0.02), hat='conical'),
    'shipper':  dict(sex='male', age=0.45, weight=0.42, height=0.55, muscle=0.6, skin='young_asian_male',
                     hair='short01', brows='eyebrow003', clothes=['male_casualsuit02'], shoes='shoes01',
                     tint=(0.05, 0.30, 0.12), legs=(0.015, 0.018, 0.025), hat='helmet'),
    'congnhan': dict(sex='female', age=0.5, weight=0.45, height=0.42, muscle=0.5, skin='young_asian_female',
                     hair='ponytail01', brows='eyebrow002', clothes=['female_casualsuit01'], shoes='shoes03',
                     tint=(0.10, 0.22, 0.40), legs=(0.03, 0.05, 0.09), hat=None),
    'totruong': dict(sex='male', age=0.88, weight=0.62, height=0.4, muscle=0.45, skin='old_asian_male',
                     hair='short04', brows='eyebrow006', clothes=['male_elegantsuit01'], shoes='shoes04',
                     tint=(0.30, 0.28, 0.22), legs=(0.09, 0.08, 0.06), hat=None),
    'sinhvien': dict(sex='male', age=0.4, weight=0.32, height=0.68, muscle=0.4, skin='young_asian_male',
                     hair='short02', brows='eyebrow004', clothes=['male_casualsuit04'], shoes='shoes05',
                     tint=(0.55, 0.55, 0.58), legs=(0.02, 0.035, 0.09), hat=None),
    'laocong':  dict(sex='female', age=0.68, weight=0.55, height=0.36, muscle=0.5, skin='middleage_asian_female',
                     hair='braid01', brows='eyebrow005', clothes=['female_casualsuit02'], shoes='shoes06',
                     tint=(0.55, 0.30, 0.03), legs=(0.025, 0.04, 0.035), hat=None),
    'yta':      dict(sex='female', age=0.52, weight=0.4, height=0.5, muscle=0.45, skin='young_asian_female',
                     hair='ponytail01', brows='eyebrow002', clothes=['female_casualsuit01'], shoes='shoes02',
                     tint=(0.8, 0.82, 0.8), legs=(0.6, 0.65, 0.68), hat='nurse'),
    'baove':    dict(sex='male', age=0.7, weight=0.62, height=0.55, muscle=0.55, skin='middleage_asian_male',
                     hair='short02', brows='eyebrow005', clothes=['male_casualsuit03'], shoes='shoes04',
                     tint=(0.03, 0.06, 0.16), legs=(0.012, 0.02, 0.05), hat='cap'),
    'vanphong': dict(sex='male', age=0.48, weight=0.45, height=0.62, muscle=0.45, skin='young_asian_male',
                     hair='short04', brows='eyebrow003', clothes=['male_elegantsuit01'], shoes='shoes05',
                     tint=(0.015, 0.015, 0.02), legs=(0.012, 0.012, 0.016), hat=None),
    'banhmi':   dict(sex='male', age=0.62, weight=0.75, height=0.38, muscle=0.5, skin='middleage_asian_male',
                     hair='short01', brows='eyebrow004', clothes=['male_worksuit01'], shoes='shoes01',
                     tint=(0.45, 0.04, 0.03), legs=(0.07, 0.04, 0.02), hat=None),
}

# Not neighbours: the two things that burst out of the building. Drawn like people, never on the cast list.
MONSTERS = {
    'crawler': dict(sex='female', age=0.5, weight=0.12, height=0.6, muscle=0.35, skin='young_asian_female',
                    hair='long01', brows='eyebrow002', clothes=['female_elegantsuit01'], shoes='shoes03',
                    tint=(0.5, 0.5, 0.45), legs=(0.5, 0.5, 0.45), hat=None),
    'runner':  dict(sex='male', age=0.6, weight=0.08, height=0.62, muscle=0.4, skin='old_asian_male',
                    hair='long01', brows='eyebrow004', clothes=['male_worksuit01'], shoes='shoes01',
                    tint=(0.05, 0.05, 0.06), legs=(0.03, 0.03, 0.04), hat=None),
}


def asset(subdir, name, ext='mhclo'):
    for root in AssetService.get_asset_roots(subdir):
        folder = os.path.join(root, name)
        if os.path.isdir(folder):
            files = sorted(f for f in os.listdir(folder) if f.endswith('.' + ext))
            exact = name + '.' + ext
            if files:
                return os.path.join(folder, exact if exact in files else files[0])
    raise RuntimeError(f'missing asset {subdir}/{name}.{ext}')


def make_person(key):
    spec = RESIDENTS[key]
    male = spec['sex'] == 'male'
    macro = {
        'gender': 1.0 if male else 0.0, 'age': spec['age'], 'muscle': spec['muscle'], 'weight': spec['weight'],
        'height': spec['height'], 'proportions': 0.5, 'cupsize': 0.45, 'firmness': 0.5,
        'race': {'asian': 1.0, 'caucasian': 0.0, 'african': 0.0},
    }
    body = HumanService.create_human(scale=0.1, feet_on_ground=True, macro_detail_dict=macro)
    rig = HumanService.add_builtin_rig(body, 'game_engine')
    HumanService.set_character_skin(asset('skins', spec['skin'], 'mhmat'), body, skin_type='GAMEENGINE')
    add = lambda subdir, name, kind: HumanService.add_mhclo_asset(
        asset(subdir, name), body, asset_type=kind, subdiv_levels=1, material_type='GAMEENGINE')
    eyes = add('eyes', 'low-poly', 'Eyes')
    add('eyebrows', spec['brows'], 'Eyebrows')
    add('eyelashes', 'eyelashes02', 'Eyelashes')
    teeth = add('teeth', 'teeth_base', 'Teeth')
    add('tongue', 'tongue01', 'Tongue')
    hair = add('hair', spec['hair'], 'Hair')
    clothes = [add('clothes', name, 'Clothes') for name in spec['clothes']]
    shoes = add('clothes', spec['shoes'], 'Clothes')
    for garment in clothes:
        tint(garment, spec['tint'], spec['legs'])
    person = dict(key=key, body=body, rig=rig, eyes=eyes, hair=hair, teeth=teeth, clothes=clothes, shoes=shoes, spec=spec)
    if spec['hat']:
        add_hat(person, spec['hat'])
    return person


def tint(obj, top, legs, waist=0.56):
    """Plain cloth in two colours (shirt above the waist, trousers below). Drops the stock print, keeps the folds."""
    for slot in obj.material_slots:
        tree = slot.material.node_tree
        bsdf = next((n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        coords = tree.nodes.new('ShaderNodeTexCoord')
        split = tree.nodes.new('ShaderNodeSeparateXYZ')
        above = tree.nodes.new('ShaderNodeMath')
        above.operation = 'GREATER_THAN'
        above.inputs[1].default_value = waist
        colour = tree.nodes.new('ShaderNodeMix')
        colour.data_type = 'RGBA'
        colour.inputs['A'].default_value = (*legs, 1)
        colour.inputs['B'].default_value = (*top, 1)
        noise = tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 9
        noise.inputs['Detail'].default_value = 6
        shade = tree.nodes.new('ShaderNodeMapRange')
        shade.inputs['From Min'].default_value, shade.inputs['From Max'].default_value = 0.3, 0.7
        shade.inputs['To Min'].default_value, shade.inputs['To Max'].default_value = 0.65, 1.15
        final = tree.nodes.new('ShaderNodeVectorMath')
        final.operation = 'SCALE'
        # Generated coordinates follow the cloth, so the waistline stays put while the person moves.
        tree.links.new(coords.outputs['Generated'], split.inputs['Vector'])
        tree.links.new(split.outputs['Z'], above.inputs[0])
        tree.links.new(above.outputs['Value'], colour.inputs['Factor'])
        tree.links.new(coords.outputs['Generated'], noise.inputs['Vector'])
        tree.links.new(noise.outputs['Fac'], shade.inputs['Value'])
        tree.links.new(colour.outputs['Result'], final.inputs[0])
        tree.links.new(shade.outputs['Result'], final.inputs['Scale'])
        tree.links.new(final.outputs['Vector'], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.85


def parent_to_bone(obj, rig, bone):
    # matrix_world of something made a moment ago is not worked out yet; its own placement always is.
    world = obj.matrix_basis.copy() if obj.parent is None else obj.matrix_world.copy()
    obj.parent, obj.parent_type, obj.parent_bone = rig, 'BONE', bone
    obj.matrix_world = world


def head_top(person):
    bpy.context.view_layer.update()
    body = person['body'].evaluated_get(bpy.context.evaluated_depsgraph_get())
    return max((body.matrix_world @ Vector(corner)).z for corner in body.bound_box)


def add_hat(person, kind):
    rig = person['rig']
    top = head_top(person)
    head = rig.matrix_world @ rig.pose.bones['head'].head
    centre = Vector((head.x, head.y - 0.02, top))
    if kind == 'conical':
        bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=0.25, radius2=0.004, depth=0.14, location=centre + Vector((0, 0, 0.012)))
        hat = bpy.context.object
        hat.data.materials.append(grime(material('leaf', (0.55, 0.45, 0.22), 0.7), 14, 0.6))
    else:
        shell = material('shell', (0.015, 0.16, 0.06), 0.35)
        centre = Vector((head.x, head.y - 0.005, top - 0.048))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.112, location=centre)
        hat = bpy.context.object
        hat.scale = (1.0, 1.14, 0.9)
        for vertex in hat.data.vertices:
            vertex.co.z = max(vertex.co.z, -0.022)
        bpy.ops.object.shade_smooth()
        hat.data.materials.append(shell)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.11, minor_radius=0.009, location=centre + Vector((0, 0, -0.02)))
        brim = bpy.context.object
        brim.scale = (1.01, 1.15, 1.0)
        brim.data.materials.append(material('brim', (0.01, 0.012, 0.012), 0.5))
        parent_to_bone(brim, rig, 'head')
    person['hat'] = hat
    parent_to_bone(hat, rig, 'head')


# ---------------------------------------------------------------- posing

def turn(rig, name, axis, degrees):
    """Rotate a pose bone about a world axis through its own head."""
    bone = rig.pose.bones[name]
    bpy.context.view_layer.update()
    pivot = bone.head.copy()
    spin = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(degrees), 4, axis) @ Matrix.Translation(-pivot)
    bone.matrix = spin @ bone.matrix


def clear_pose(rig):
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    rig.location = (rig.location.x, rig.location.y, 0)


def stand(person, slump=0.0):
    """Arms down from the rest pose."""
    rig = person['rig']
    clear_pose(rig)
    for side, sign in (('l', 1), ('r', -1)):
        turn(rig, f'upperarm_{side}', 'Y', sign * 38)
        turn(rig, f'lowerarm_{side}', 'X', -10)
    turn(rig, 'spine_02', 'X', slump)


def plant(person, lift=0.0):
    """Put the lower foot on the floor: the body rises and dips over its legs instead of the feet sliding through."""
    rig = person['rig']
    bpy.context.view_layer.update()
    low = min((rig.matrix_world @ rig.pose.bones[f'{name}_{side}'].tail).z for name in ('foot', 'ball') for side in 'lr')
    rig.location.z += 0.03 - low + lift  # the sole, under the toe joint


def walk(person, phase, backwards=False):
    """phase 0..1 through one stride (about 1.4 m). The person faces -Y, towards the camera."""
    rig = person['rig']
    rig.rotation_euler = (0, 0, 0)
    stand(person, slump=3)
    swing = math.sin(phase * math.tau)
    if backwards:
        swing = -swing
    for side, sign in (('l', 1), ('r', -1)):
        lead = swing * sign
        lift_ = max(0.0, math.cos(phase * math.tau) * sign) ** 1.4
        thigh, calf = -23 * lead - 12 * lift_, 6 + 46 * lift_
        turn(rig, f'thigh_{side}', 'Y', sign * 4)
        turn(rig, f'thigh_{side}', 'X', thigh)
        turn(rig, f'calf_{side}', 'X', calf)
        # Heel first, flat, then off the toe.
        turn(rig, f'foot_{side}', 'X', -(thigh + calf) * 0.8 - 6 * lead)
        turn(rig, f'upperarm_{side}', 'X', 20 * lead)
        turn(rig, f'lowerarm_{side}', 'X', -9 + 9 * lead)
    turn(rig, 'spine_01', 'Z', 5 * swing)
    turn(rig, 'spine_01', 'Y', 1.6 * math.cos(phase * math.tau))
    turn(rig, 'neck_01', 'Z', -5 * swing)
    plant(person)
    rig.location.x = 0.014 * math.cos(phase * math.tau)


def run(person, phase):
    """Running for the lift: knees up, elbows bent and pumping. One stride is about 2.5 m."""
    rig = person['rig']
    rig.rotation_euler = (0, 0, 0)
    stand(person, slump=11)
    beat = math.sin(phase * math.tau)
    for side, sign in (('l', 1), ('r', -1)):
        lead, lift_ = beat * sign, max(0.0, math.cos(phase * math.tau) * sign) ** 1.2
        thigh, calf = -38 * lead - 26 * lift_, 16 + 84 * lift_
        turn(rig, f'thigh_{side}', 'X', thigh)
        turn(rig, f'calf_{side}', 'X', calf)
        turn(rig, f'foot_{side}', 'X', -(thigh + calf) * 0.55)
        turn(rig, f'upperarm_{side}', 'X', 42 * lead)
        turn(rig, f'lowerarm_{side}', 'X', -72)
    turn(rig, 'spine_01', 'Z', 9 * beat)
    turn(rig, 'neck_01', 'Z', -9 * beat)
    turn(rig, 'neck_01', 'X', -8)
    plant(person, 0.07 * abs(beat) ** 2)


def crawl(person, phase):
    """On all fours, elbows and knees out like a spider's, face up at whoever is watching."""
    rig = person['rig']
    clear_pose(rig)
    beat = math.sin(phase * math.tau)
    for side, sign in (('l', 1), ('r', -1)):
        reach = beat * sign
        turn(rig, f'upperarm_{side}', 'X', -62 - 26 * reach)
        turn(rig, f'upperarm_{side}', 'Y', -sign * 30)
        turn(rig, f'lowerarm_{side}', 'Y', sign * 46)
        turn(rig, f'thigh_{side}', 'X', -72 + 20 * reach)
        turn(rig, f'thigh_{side}', 'Z', sign * 52)
        turn(rig, f'calf_{side}', 'X', 96)
    turn(rig, 'spine_02', 'Z', 9 * beat)
    turn(rig, 'neck_01', 'X', -38)
    turn(rig, 'head', 'X', -40)
    turn(rig, 'head', 'Y', 16 * beat)
    rig.rotation_euler = (math.radians(82), 0, 0)
    rig.location = (0, 0, 0.42)


def sprint(person, phase):
    """Flat out and off balance, both hands already reaching."""
    rig = person['rig']
    rig.rotation_euler = (0, 0, 0)
    stand(person, slump=16)
    beat = math.sin(phase * math.tau)
    for side, sign in (('l', 1), ('r', -1)):
        lead, lift_ = beat * sign, max(0.0, math.cos(phase * math.tau) * sign)
        turn(rig, f'thigh_{side}', 'X', -40 * lead - 16 * lift_)
        turn(rig, f'calf_{side}', 'X', 18 + 66 * lift_)
        turn(rig, f'upperarm_{side}', 'Y', -sign * (54 + 14 * lead))
        turn(rig, f'upperarm_{side}', 'X', -46)
        turn(rig, f'lowerarm_{side}', 'X', -30 + 18 * lead)
    turn(rig, 'neck_01', 'X', -12)
    turn(rig, 'head', 'Y', 26 * math.cos(phase * math.tau))
    plant(person, 0.05 * abs(beat) ** 2)


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    t = t * t * (3 - 2 * t)
    return a + (b - a) * t


PANIC = dict(pound=8, recoil=5, struggle=6, limp=1)  # frames of each, in this order on the sheet


def panic(person, frame):
    """0-7 beat on the glass (a loop), 8-12 start back from something, 13-18 fight what has hold of them (a loop), 19 gives up."""
    rig = person['rig']
    rig.rotation_euler = (0, 0, 0)
    if frame < 8:
        beat = frame / 8 * math.tau
        stand(person, slump=5 + 3 * math.cos(2 * beat))
        for side, sign in (('l', 1), ('r', -1)):
            strike = (1 + math.cos(beat) * sign) / 2  # 1 = the fist is on the glass
            strike = strike ** 1.8
            turn(rig, f'upperarm_{side}', 'X', mix(-72, -106, strike))
            turn(rig, f'lowerarm_{side}', 'X', mix(-84, -30, strike))
            turn(rig, f'upperarm_{side}', 'Y', -sign * 24)
            turn(rig, f'calf_{side}', 'X', 8)
            turn(rig, f'thigh_{side}', 'X', -5)
        turn(rig, 'head', 'Y', 7 * math.sin(beat))
        plant(person)
    elif frame < 13:
        t = (frame - 7) / 5
        stand(person, slump=mix(3, -13, t))
        for side, sign in (('l', 1), ('r', -1)):
            turn(rig, f'upperarm_{side}', 'X', mix(0, -58 if sign > 0 else -44, t))
            turn(rig, f'upperarm_{side}', 'Y', -sign * mix(0, 20, t))
            turn(rig, f'lowerarm_{side}', 'X', mix(-10, -88, t))
            turn(rig, f'thigh_{side}', 'X', mix(0, -22 if sign > 0 else 14, t))
            turn(rig, f'calf_{side}', 'X', mix(6, 30, t))
            turn(rig, f'foot_{side}', 'X', mix(0, -10 if sign > 0 else -30, t))
        turn(rig, 'head', 'X', mix(0, 9, t))
        plant(person)
    elif frame < 19:
        beat = (frame - 13) / 6 * math.tau
        stand(person, slump=-10 + 7 * math.sin(beat))
        for side, sign in (('l', 1), ('r', -1)):
            kick = math.sin(beat + (0 if sign > 0 else math.pi))
            turn(rig, f'upperarm_{side}', 'Y', -sign * (142 + 12 * math.cos(beat + sign)))
            turn(rig, f'lowerarm_{side}', 'X', -58 - 26 * kick)
            turn(rig, f'thigh_{side}', 'X', -22 - 30 * kick)
            turn(rig, f'calf_{side}', 'X', 48 + 26 * kick)
        turn(rig, 'head', 'X', -20)
        turn(rig, 'head', 'Y', 20 * math.sin(beat))
    else:
        stand(person, slump=-14)
        for side, sign in (('l', 1), ('r', -1)):
            turn(rig, f'upperarm_{side}', 'Y', -sign * 6)
            turn(rig, f'thigh_{side}', 'Y', -sign * 5)
        turn(rig, 'head', 'X', 34)
        turn(rig, 'head', 'Y', 18)


# ---------------------------------------------------------------- ghost looks

def world_points(obj):
    bpy.context.view_layer.update()
    shown = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return [shown.matrix_world @ v.co for v in shown.data.vertices]


def on_face(person, x, z):
    """Where the skin is, looking straight at the face from the front."""
    shown = person['body'].evaluated_get(bpy.context.evaluated_depsgraph_get())
    inverse = shown.matrix_world.inverted()
    start, toward = inverse @ Vector((x, -2, z)), inverse.to_3x3() @ Vector((0, 1, 0))
    hit, point, _normal, _face = shown.ray_cast(start, toward.normalized())
    return (shown.matrix_world @ point).y if hit else None


def rest_points(obj):
    """Vertex positions in the rest pose, indexed like the mesh itself (helpers included)."""
    switched = [m for m in obj.modifiers if m.type in ('MASK', 'ARMATURE', 'SUBSURF', 'SOLIDIFY') and m.show_viewport]
    for modifier in switched:
        modifier.show_viewport = False
    points = world_points(obj)
    for modifier in switched:
        modifier.show_viewport = True
    return points


def stain(obj, name, centres, color, strength=1.0):
    """Soft dark patches that travel with the skin. centres = [(position, (rx, ry, rz)), ...]."""
    attribute = obj.data.attributes.new(name, 'FLOAT', 'POINT')
    for index, point in enumerate(rest_points(obj)):
        weight = 0.0
        for centre, radius in centres:
            distance = math.sqrt(sum(((point[axis] - centre[axis]) / radius[axis]) ** 2 for axis in range(3)))
            fall = max(0.0, min(1.0, (1.45 - distance) / 0.9))
            weight = max(weight, fall * fall * (3 - 2 * fall))
        attribute.data[index].value = weight * strength
    for slot in obj.material_slots:
        tree = slot.material.node_tree
        bsdf = next((n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf or not bsdf.inputs['Base Color'].is_linked:
            continue
        source = bsdf.inputs['Base Color'].links[0].from_socket
        read = tree.nodes.new('ShaderNodeAttribute')
        read.attribute_name = name
        mix = tree.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs['B'].default_value = (*color, 1)
        tree.links.new(read.outputs['Fac'], mix.inputs['Factor'])
        tree.links.new(source, mix.inputs['A'])
        tree.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])


def eye_centres(person):
    points = world_points(person['eyes'])
    centres = []
    for side in (1, -1):
        eye = [p for p in points if p.x * side > 0]
        centres.append(Vector((sum(p.x for p in eye) / len(eye), min(p.y for p in eye), sum(p.z for p in eye) / len(eye))))
    return centres


def black_eyes(person):
    """Black eyeballs sunk in bruised hollows. Call with the person in the rest pose."""
    person['eyes'].data.materials.clear()
    person['eyes'].data.materials.append(material('void', (0.001, 0.001, 0.001), 0.22))
    stain(person['body'], 'hollows', [(c, (0.027, 0.05, 0.021)) for c in eye_centres(person)], (0.012, 0.004, 0.006), 0.97)


def ribbon(name, rows, mat):
    """A smooth strip of quads between two lines of points."""
    top, bottom = rows
    verts = top + bottom
    n = len(top)
    faces = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def wide_grin(person, amount=1.0, gape=1.0):
    """A grin that reaches far past where a mouth ends, full of uneven pointed teeth. Rest pose."""
    rng = random.Random(person['key'])
    teeth_points = world_points(person['teeth'])
    mouth_z = sum(p.z for p in teeth_points) / len(teeth_points) + 0.002
    mouth_x = sum(p.x for p in teeth_points) / len(teeth_points)
    width = 0.058 * amount

    def lip(u):
        x = mouth_x + u * width
        z = mouth_z + (abs(u) ** 2.6) * 0.028 * amount
        half = (0.0009 + 0.0105 * max(0.0, 1 - u * u) ** 0.8) * gape
        return x, z, half

    def surface(x, z, lifted):
        y = on_face(person, x, z)
        return Vector((x, (y if y is not None else -0.1) - lifted, z))

    samples = [lip(i / 48) for i in range(-48, 49)]
    edge_top = [surface(x, z + half, 0.0022) for x, z, half in samples]
    edge_bottom = [surface(x, z - half, 0.0022) for x, z, half in samples]
    middle = [surface(x, z, 0.003) for x, z, half in samples]
    gum = material('gum', (0.06, 0.006, 0.006), 0.25)
    throat = material('throat', (0.004, 0.0, 0.0), 0.6)
    parts = [ribbon('maw-top', (edge_top, middle), throat), ribbon('maw-bottom', (middle, edge_bottom), throat),
             ribbon('gum-top', ([p + Vector((0, -0.0006, 0.0022)) for p in edge_top], edge_top), gum),
             ribbon('gum-bottom', (edge_bottom, [p + Vector((0, -0.0006, -0.0022)) for p in edge_bottom]), gum)]
    enamel = material('tooth', (0.42, 0.34, 0.19), 0.28)
    stained = material('tooth-stained', (0.2, 0.13, 0.06), 0.35)
    for side in (1, -1):
        for i in range(-10, 11):
            u = (i + rng.uniform(-0.25, 0.25) + (0.5 if side < 0 else 0)) / 11
            if abs(u) > 0.95:
                continue
            x, z, half = lip(u)
            length = max(0.0022, half * rng.uniform(0.7, 1.35))
            base = surface(x, z + side * half, 0.0052)
            bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=width / 24 * rng.uniform(0.75, 1.1), radius2=0.00035,
                                            depth=length, location=base + Vector((0, -0.0006, -side * length / 2)),
                                            rotation=(math.pi if side > 0 else 0, rng.uniform(-0.18, 0.18), 0))
            fang = bpy.context.object
            fang.scale.y = 0.55
            fang.data.materials.append(stained if rng.random() < 0.3 else enamel)
            parts.append(fang)
    for part in parts:
        parent_to_bone(part, person['rig'], 'head')
    stain(person['body'], 'lips', [(surface(*lip(u)[:2], 0.0), (0.02, 0.05, 0.013)) for u in (-0.8, -0.4, 0, 0.4, 0.8)], (0.05, 0.012, 0.014), 0.75)
    return parts


def broken_neck(person, angle=58):
    turn(person['rig'], 'neck_01', 'Y', angle * 0.55)
    turn(person['rig'], 'head', 'Y', angle * 0.45)
    turn(person['rig'], 'head', 'X', 8)


def pale(person, amount=0.6):
    """Drain the colour out of the skin and mottle it, like something left in water."""
    for slot in person['body'].material_slots:
        tree = slot.material.node_tree
        bsdf = next((n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf or not bsdf.inputs['Base Color'].is_linked:
            continue
        source = bsdf.inputs['Base Color'].links[0].from_socket
        hsv = tree.nodes.new('ShaderNodeHueSaturation')
        hsv.inputs['Saturation'].default_value = 1 - amount
        hsv.inputs['Value'].default_value = 0.92
        hsv.inputs['Hue'].default_value = 0.53
        coords = tree.nodes.new('ShaderNodeTexCoord')
        noise = tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 6
        noise.inputs['Detail'].default_value = 10
        noise.inputs['Roughness'].default_value = 0.72
        blotch = tree.nodes.new('ShaderNodeMapRange')
        blotch.inputs['From Min'].default_value, blotch.inputs['From Max'].default_value = 0.38, 0.62
        blotch.inputs['To Min'].default_value, blotch.inputs['To Max'].default_value = 0.55, 1.08
        final = tree.nodes.new('ShaderNodeVectorMath')
        final.operation = 'SCALE'
        tree.links.new(source, hsv.inputs['Color'])
        tree.links.new(coords.outputs['Object'], noise.inputs['Vector'])
        tree.links.new(noise.outputs['Fac'], blotch.inputs['Value'])
        tree.links.new(hsv.outputs['Color'], final.inputs[0])
        tree.links.new(blotch.outputs['Result'], final.inputs['Scale'])
        tree.links.new(final.outputs['Vector'], bsdf.inputs['Base Color'])
