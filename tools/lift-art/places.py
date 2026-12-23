"""The building: the lift cabin the player stands in and the corridor beyond its doors.

The camera is the same everywhere (the game draws its sprites with the same numbers):
eye height 1.5 m, level, 22 mm on a 36 mm wide frame, horizon 45% down the picture.
The doorway is 3 m ahead, 1.5 m wide and 2.3 m high; the corridor runs from there into the dark.
"""
import math
import random

import bpy

import anime as a
import common as c

DOOR_Y, DOOR_W, DOOR_H = 3.0, 1.5, 2.3
MURK = '05080b'


def camera():
    cam = c.camera((0, 0, 1.5), (0, 1, 1.5), 22)
    cam.data.sensor_width, cam.data.sensor_fit = 36, 'HORIZONTAL'
    cam.data.shift_y = -36 / 1280
    return cam


def mat(name, base, dim, fog=True, threshold=0.12):
    return a.toon(name, a.rgb(base), a.rgb(dim), threshold=threshold, fog=(4.0, 11.0, a.rgb(MURK)) if fog else None)


def block(name, location, size, material, ink=0.0, rotation=(0, 0, 0)):
    obj = c.box(name, location, size, material, rotation=rotation)
    if ink:
        a.outline(obj, ink)
    return obj


def corridor(kind='plain'):
    rng = random.Random(kind)
    wall, wall_low = mat('wall', '8d9a88', '58655e'), mat('wall-low', '3f5a52', '2a3d3a')
    floor_a, floor_b = mat('floor-a', '6d6a5e', '46453f', threshold=0.3), mat('floor-b', '57554d', '383833', threshold=0.3)
    ceiling = mat('ceiling', '3b423f', '2a302e')
    trim, door_wood = mat('trim', '241f1c', '171412'), mat('wood', '6b3f2c', '472a20')
    length = 14.0
    middle = DOOR_Y + length / 2
    for side in (1, -1):
        block('wall', (side * 1.35, middle, 1.85), (0.1, length, 1.7), wall)
        block('dado', (side * 1.34, middle, 0.5), (0.1, length, 1.0), wall_low)
        block('rail', (side * 1.29, middle, 1.02), (0.03, length, 0.05), trim)
    block('ceiling', (0, middle, 2.75), (2.8, length, 0.1), ceiling)
    for i in range(int(length / 0.45)):
        for j in range(6):
            wet = kind == 'flooded'
            tile = (floor_a if (i + j) % 2 else floor_b)
            block('tile', (-1.3 + 0.45 * j + 0.22, DOOR_Y + 0.45 * i + 0.22, -0.05), (0.44, 0.44, 0.1), mat('water', '1d3440', '12222c') if wet else tile)
    for n, y in enumerate((5.0, 7.6, 10.2, 12.8)):
        side = 1 if n % 2 else -1
        block('frame', (side * 1.3, y, 1.08), (0.07, 1.06, 2.16), trim, 0.008)
        block('door', (side * 1.265, y, 1.04), (0.05, 0.92, 2.04), door_wood, 0.006)
        block('knob', (side * 1.22, y - side * 0.0 + 0.34, 1.0), (0.05, 0.06, 0.06), mat('brass', 'b79a4c', '6f5a2a'), 0.006)
        # Barred window over each door.
        block('transom', (side * 1.27, y, 2.3), (0.04, 0.8, 0.26), mat('glass', '1a2a30', '10191d'), 0.006)
        for k in (-0.22, 0, 0.22):
            block('bar', (side * 1.24, y + k, 2.3), (0.02, 0.02, 0.28), trim)
    block('end', (0, DOOR_Y + length, 1.4), (2.8, 0.1, 2.8), mat('end', '1a2422', '101616'))
    for n, y in enumerate((4.3, 8.0, 11.7)):
        dead = kind == 'broken' and n != 1
        block('tube-base', (0, y, 2.66), (0.22, 1.25, 0.06), trim)
        block('tube', (0, y, 2.61), (0.08, 1.15, 0.04), a.flat('39423f' if dead else 'eafff0'))
    # Pipes, a meter box, stains and scraps of paper.
    pipe = mat('pipe', '55605c', '343c3a')
    for x in (-1.22, -1.1):
        block('pipe', (x, middle, 2.55), (0.06, length, 0.06), pipe, 0.008)
    block('meter', (1.27, 3.8, 1.55), (0.08, 0.34, 0.45), mat('meter', '8b8f86', '5a5e58'), 0.007)
    for _ in range(46):
        y = rng.uniform(DOOR_Y + 0.4, DOOR_Y + 9)
        side = rng.choice((1, -1))
        block('stain', (side * 1.289, y, rng.uniform(1.15, 2.5)), (0.004, rng.uniform(0.03, 0.3), rng.uniform(0.02, 0.09)), mat('stain', '5f6a58', '3f4a41'))
    for _ in range(16):
        block('paper', (rng.uniform(-1.1, 1.1), rng.uniform(DOOR_Y + 0.3, DOOR_Y + 7), 0.004), (0.16, 0.11, 0.002), mat('paper', 'b9b39c', '7d7867'), 0.004,
              (0, 0, rng.uniform(0, math.pi)))
    if kind == 'shrine':
        red = a.flat('ff3b30')
        block('shelf', (-1.14, 6.3, 1.25), (0.34, 0.66, 0.06), door_wood, 0.008)
        block('tablet', (-1.22, 6.3, 1.5), (0.05, 0.34, 0.44), mat('red-wood', '7e1f1c', '4d1311'), 0.008)
        for k in (-0.24, 0.24):
            block('lamp', (-1.14, 6.3 + k, 1.38), (0.07, 0.07, 0.16), red, 0.006)
        for k in (-0.05, 0, 0.05):
            block('incense', (-1.08, 6.3 + k, 1.42), (0.006, 0.006, 0.24), trim)
            block('ember', (-1.08, 6.3 + k, 1.55), (0.012, 0.012, 0.014), red)


def cabin():
    steel = a.toon('steel', a.rgb('6d777b'), a.rgb('444d52'), threshold=0.2)
    steel_dark = a.toon('steel-dark', a.rgb('434b50'), a.rgb('2b3236'), threshold=0.2)
    trim = a.flat('151a1d')
    side_w = (2.3 - DOOR_W) / 2
    for side in (1, -1):
        block('front', (side * (DOOR_W / 2 + side_w / 2), DOOR_Y, 1.3), (side_w, 0.08, 2.6), steel, 0.008)
        block('jamb', (side * (DOOR_W / 2 + 0.02), DOOR_Y - 0.05, DOOR_H / 2), (0.05, 0.04, DOOR_H), trim)
        block('side', (side * 1.17, 1.6, 1.3), (0.06, 2.9, 2.6), steel_dark)
        for k in range(3):
            block('seam', (side * 1.135, 0.9 + k * 0.75, 1.3), (0.01, 0.015, 2.6), trim)
        block('handrail', (side * 1.09, 1.7, 0.95), (0.05, 2.4, 0.06), steel, 0.008)
    block('head', (0, DOOR_Y, DOOR_H + 0.15), (DOOR_W, 0.08, 0.3), steel, 0.008)
    block('lintel', (0, DOOR_Y - 0.05, DOOR_H + 0.02), (DOOR_W + 0.1, 0.04, 0.05), trim)
    block('floor', (0, 1.6, -0.04), (2.4, 2.8, 0.06), a.toon('lino', a.rgb('3a332f'), a.rgb('27221f'), threshold=0.3))
    block('sill', (0, DOOR_Y - 0.03, 0.004), (DOOR_W, 0.12, 0.012), steel)
    block('roof', (0, 1.6, 2.64), (2.4, 2.9, 0.06), steel_dark)
    block('lamp', (0, 2.2, 2.6), (0.7, 0.35, 0.02), a.flat('d9f2e4'))
    # Floor indicator, button column and the sheet of rules (the game writes on top of these).
    block('screen', (0, DOOR_Y - 0.06, DOOR_H + 0.16), (0.42, 0.02, 0.17), a.flat('0b0505'), 0.008)
    block('panel', (0.95, DOOR_Y - 0.07, 1.25), (0.2, 0.03, 0.85), steel, 0.007)
    for row in range(5):
        for col in range(2):
            block('button', (0.915 + col * 0.075, DOOR_Y - 0.1, 0.99 + row * 0.11), (0.045, 0.02, 0.045), a.flat('e9b14a' if (row, col) == (2, 0) else '2a3034'), 0.006)
    block('notice', (-0.96, DOOR_Y - 0.06, 1.55), (0.27, 0.01, 0.38), a.flat('d8cfae'), 0.006)
    for k in range(7):
        block('line', (-0.96, DOOR_Y - 0.072, 1.67 - k * 0.04), (0.2 - (k % 3) * 0.03, 0.002, 0.008), a.flat('5a2a26'))


def doors():
    """The two sliding leaves, shut: steel frames round clear glass. The game splits the picture down the middle,
    slides each half away and paints the reflections and marks on the glass itself."""
    steel = a.toon('door-steel', a.rgb('6f7b81'), a.rgb('465056'), threshold=0.2)
    edge = a.flat('1b2226')
    for side in (1, -1):
        def bar(name, x, z, width, height, mat=steel, y=DOOR_Y - 0.01):
            block(name, (side * x, y, z), (width, 0.02, height), mat, 0.004)
        half = DOOR_W / 2 - 0.006
        bar('stile', half - 0.035, DOOR_H / 2, 0.07, DOOR_H)
        bar('meeting', 0.028, DOOR_H / 2, 0.044, DOOR_H)
        bar('head', half / 2 + 0.003, DOOR_H - 0.05, half, 0.10)
        bar('kick', half / 2 + 0.003, 0.13, half, 0.26)
        bar('push', half / 2 + 0.003, 0.98, half - 0.1, 0.028, y=DOOR_Y - 0.035)
    block('seam', (0, DOOR_Y - 0.03, DOOR_H / 2), (0.008, 0.004, DOOR_H), edge)
