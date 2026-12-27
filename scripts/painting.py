import json
import math
import os
import struct

import bpy
import numpy as np

from carving import TAU, Model, linked, tone

SIZE = 1024
LAMP = np.array((-0.35, -0.45, 0.82)) / np.linalg.norm((-0.35, -0.45, 0.82))
STEP = 0.007
DAYLIGHT = 0.62


def ease(low, high, value):
    share = np.clip((value - low) / (high - low), 0, 1)
    return share * share * (3 - 2 * share)


def hashed(cell, seed=0.0):
    value = np.sin(cell @ np.array((127.1, 311.7, 74.7))[:cell.shape[1]] + seed * 17.3) * 43758.5453
    return value - np.floor(value)


def fuzz(spot, seed=0.0):
    base = np.floor(spot)
    part = spot - base
    part = part * part * (3 - 2 * part)
    total = np.zeros(len(spot))
    for corner in np.ndindex(*(2,) * spot.shape[1]):
        corner = np.array(corner)
        total += hashed(base + corner, seed) * np.prod(np.where(corner, part, 1 - part), axis=1)
    return total


def clouded(spot, seed=0.0):
    return 0.55 * fuzz(spot, seed) + 0.3 * fuzz(spot * 2.1, seed + 1) + 0.15 * fuzz(spot * 4.3, seed + 2)


def cracks(spot, seed=0.0):
    base = np.floor(spot)
    near, next_near = np.full(len(spot), 9.0), np.full(len(spot), 9.0)
    for corner in np.ndindex(*(3,) * spot.shape[1]):
        cell = base + np.array(corner) - 1
        away = np.linalg.norm(cell + np.stack([hashed(cell, seed + 3 + k) for k in range(spot.shape[1])], 1) - spot, axis=1)
        next_near = np.where(away < near, near, np.minimum(next_near, away))
        near = np.minimum(near, away)
    return near, next_near - near


def pair(a, b):
    return np.stack([a, b], 1)


def waves(a, b, size):
    x, y = a / size, b / size
    reach = np.full(len(a), -1.0)
    for i in (0, 1, 2):
        row = np.floor(y * 2) - i + 1
        side = np.mod(row, 2)
        away = np.hypot(x - (np.floor((x - side) * 0.5 + 0.5) * 2 + side), y - row * 0.5 + 0.5)
        reach = np.where((reach < 0) & (away < 1), away, reach)
    rings = np.abs(reach * 3 - np.floor(reach * 3 + 0.5))
    return ease(0.2, 0.1, rings) * (reach > 0.2)


def stars(a, b, size):
    x, y = a / size, b / size
    cell = pair(np.floor(x), np.floor(y))
    u, v = x - cell[:, 0] - 0.3 - 0.4 * hashed(cell, 1), y - cell[:, 1] - 0.3 - 0.4 * hashed(cell, 2)
    big = 0.2 + 0.25 * hashed(cell, 4)
    star = ease(0.08, -0.04, np.sqrt(np.abs(u)) + np.sqrt(np.abs(v)) - np.sqrt(big))
    away = np.hypot(u, v)
    moon = ease(0.03, 0.0, away - 0.24) * ease(0.0, 0.03, np.hypot(u - 0.11, v - 0.07) - 0.2)
    return np.where(hashed(cell, 6) > 0.7, moon, star)


def leaves(a, b, size):
    x, y = a / size, b / size
    row = np.floor(x)
    u = x - row - 0.5 - 0.1 * np.sin(y * math.pi)
    step = np.floor(y * 2)
    v = y * 2 - step - 0.5
    side = np.where(np.mod(step, 2) == 0, 1, -1)
    along, across = (u * side - 0.2) * 0.8 + v * 0.3, v * 0.8 - (u * side - 0.2) * 0.7
    leaf = ease(0.03, -0.03, np.hypot(along / 0.24, across / 0.17) * 0.17 - 0.15) * ease(0.0, 0.025, np.abs(across) - 0.012)
    return np.maximum(leaf, ease(0.045, 0.015, np.abs(u)))


def hemp(a, b, size):
    x, y = a / size, b / size
    lines = np.full(len(a), 9.0)
    for turn, gap in ((0, 0.866), (60, 0.866), (120, 0.866), (30, 0.5), (90, 0.5), (150, 0.5)):
        way = math.radians(turn)
        place = (x * math.cos(way) + y * math.sin(way)) / gap
        lines = np.minimum(lines, np.abs(place - np.floor(place + 0.5)) * gap)
    return ease(0.045, 0.015, lines)


def swirls(a, b, size):
    x, y = a / size, b / size
    cell = pair(np.floor(x), np.floor(y))
    u, v = x - cell[:, 0] - 0.5, y - cell[:, 1] - 0.5 + 0.16 * np.where(np.mod(cell[:, 0], 2) == 0, 1, -1)
    away, around = np.hypot(u, v), np.arctan2(v, u)
    curl = np.abs(np.mod(away * 7 - around / TAU * np.where(hashed(cell, 2) > 0.5, 1, -1), 1) - 0.5)
    return ease(0.16, 0.28, curl) * ease(0.42, 0.38, away)


MOTIFS = {'waves': waves, 'stars': stars, 'leaves': leaves, 'hemp': hemp, 'swirls': swirls}


class Spots:
    def __init__(self, place, normal, frame):
        self.place, self.normal, self.frame = place, normal, frame
        middle, axes, kind, radius, half = frame
        away = place - middle
        first, second, third = (np.einsum('ij,ij->i', away, axes[:, k]) for k in range(3))
        disc, robe, fan, flat = kind == 1, kind == 2, kind == 3, kind == 4
        angle = np.where(disc, np.arctan2(second, first), np.arctan2(third, second))
        self.b = np.where(disc, third, first)
        self.a = angle * radius
        self.x = second
        self.a = np.where(robe, np.arctan2(place[:, 0], -place[:, 1]) * 0.7, np.where(flat, second, self.a))
        self.b = np.where(robe, place[:, 2], self.b)
        down = place - middle - half[:, None] * np.array((0, 0.25, 1))
        self.a = np.where(fan, np.arctan2(place[:, 0], np.maximum(-down[:, 2], 0.02)) * 0.75, self.a)
        self.b = np.where(fan, np.linalg.norm(down, axis=1), self.b)
        self.tall = self.b / half
        self.disc, self.robe = disc, robe

    def lit(self):
        way = LAMP - self.normal * (self.normal @ LAMP)[:, None]
        way /= np.maximum(np.linalg.norm(way, axis=1), 0.2)[:, None]
        return Spots(self.place + way * STEP, self.normal, self.frame)


def grain(s):
    return fuzz(s.place * 90, 5)


def gold(s):
    bead = np.abs(np.sin(s.a * 34 + s.b * 26)) ** 0.7
    near, edge = cracks(s.place * 13)
    dent = np.where(s.disc | s.robe, bead, 0.25 + 0.75 * ease(0.0, 0.45, near))
    return 0.75 * dent + 0.25 * fuzz(s.place * np.array((60, 60, 14)), 2)


def steel(s):
    scratch = fuzz(pair(s.a * 70 + s.b * 12, s.b * 7), 3)
    near, _ = cracks(s.place * 8, 4)
    return 0.45 * ease(0.3, 0.75, scratch) + 0.55 * ease(0.0, 0.5, near)


def leather(s):
    _, edge = cracks(s.place * 30, 1)
    crease = ease(0.0, 0.03, np.abs(clouded(s.place * 3.4, 7) - 0.5))
    return 0.25 * ease(0.02, 0.25, edge) + 0.25 * crease + 0.5 * ease(0.2, 0.75, clouded(s.place * 4.5, 3))


def wood(s):
    ring = clouded(pair(s.a * 24, s.b * 2.6), 2)
    return 0.7 * np.abs(np.sin(ring * 13)) ** 0.6 + 0.3 * fuzz(pair(s.a * 60, s.b * 5), 4)


def bone(s):
    _, edge = cracks(np.stack([s.place[:, 0] * 5.5, s.place[:, 1] * 5.5, s.place[:, 2] * 3], 1) + 0.6 * fuzz(s.place * 11)[:, None], 2)
    faded = ease(0.62, 0.4, fuzz(s.place * 5, 8))
    rib = np.abs(np.sin(s.b * 42 + 3 * fuzz(s.place * 6)))
    stain = ease(0.2, 0.7, clouded(s.place * 6, 5))
    return np.maximum(ease(0.0, 0.05, edge), faded) * (0.5 + 0.22 * rib ** 0.5 + 0.28 * stain)


def hair(s):
    flow = s.a * 24 + 2.2 * fuzz(pair(s.a * 6, s.b * 3), 1)
    return 0.6 * np.abs(np.sin(flow * 1.7)) ** 0.8 + 0.4 * fuzz(pair(s.a * 42, s.b * 4), 6)


def fur(s):
    lock = fuzz(pair(s.x * 46 + 0.5 * np.sin(s.b * 14), s.b * 7), 3)
    return ease(0.15, 0.85, 0.65 * lock + 0.35 * fuzz(pair(s.x * 95, s.b * 11), 5))


def feather(s):
    barb = np.abs(np.sin(s.b * 30 - np.abs(s.x) * 46))
    quill = ease(0.02, 0.008, np.abs(s.x))
    return np.maximum(0.15 + 0.7 * barb ** 0.7, quill)


def fabric(s):
    weave = fuzz(pair(s.a * 110, s.b * 24), 3) * 0.5 + fuzz(pair(s.a * 24, s.b * 110), 4) * 0.5
    fold = clouded(np.stack([s.place[:, 0] * 5, s.place[:, 1] * 5, s.place[:, 2] * 1.8], 1), 4)
    return 0.3 * weave + 0.7 * ease(0.25, 0.75, fold)


def canvas(s):
    seam = np.abs(np.mod(s.b / 0.3, 1) - 0.5) * 0.3
    return ease(0.0, 0.014, seam) * (0.55 + 0.45 * ease(0.25, 0.75, clouded(s.place * 4, 4)))


def rope(s):
    return np.abs(np.sin(s.a * 30 + s.b * 40)) ** 0.7


def straw(s):
    out = np.hypot(s.a, s.x)
    here, turn = np.linalg.norm(s.place - s.frame[0], axis=1), np.arctan2(s.x, np.einsum('ij,ij->i', s.place - s.frame[0], s.frame[1][:, 0]))
    row = np.floor(here * 20)
    return 0.35 + 0.65 * np.abs(np.sin(here * 20 * math.pi)) ** 0.6 * np.abs(np.sin(turn * 22 + row * math.pi / 2)) ** 0.5


def shell(s):
    out = np.hypot(np.abs(s.place[:, 0]) - 0.42, s.place[:, 1] + 0.03)
    return 0.35 + 0.65 * np.abs(np.sin(out * 46 + 0.8 * fuzz(s.place * 14))) ** 0.6


def flesh(s):
    vein = ease(0.0, 0.05, np.abs(clouded(s.place * 4.2, 9) - 0.5))
    return 0.55 * clouded(s.place * 9, 2) + 0.3 * vein + 0.15 * fuzz(s.place * 55, 3)


def crust(s):
    _, edge = cracks(s.place * 7.5 + 0.5 * fuzz(s.place * 9)[:, None], 6)
    return 1 - ease(0.05, 0.2, edge)


def brew(s):
    return ease(0.25, 0.75, clouded(s.place * 9 + 1.5 * fuzz(s.place * 6)[:, None], 8))


def planks(s):
    board = s.place[:, 2] / 0.115
    line = np.abs(board - np.floor(board + 0.5)) * 0.115
    grains = np.abs(np.sin(9 * clouded(np.stack([s.place[:, 1] * 2.4, np.floor(board + 0.5) * 7.3, s.place[:, 2] * 26], 1), 3)))
    return ease(0.002, 0.013, line) * (0.45 + 0.55 * grains ** 0.6)


def smoothed(s):
    return clouded(s.place * 7, 3)


LOOKS = {
    'gold': (gold, 0.16, 0.66, 0.4), 'steel': (steel, 0.12, 0.5, 0.45), 'leather': (leather, 0.09, 0.5, 0.35),
    'wood': (wood, 0.13, 0.65, 0.3), 'bone': (bone, 0.14, 0.62, 0.32), 'hair': (hair, 0.16, 0.6, 0.0),
    'fur': (fur, 0.17, 0.72, 0.0), 'feather': (feather, 0.17, 0.78, 0.06), 'cloth': (fabric, 0.08, 0.45, 0.25),
    'canvas': (canvas, 0.1, 0.42, 0.25), 'rope': (rope, 0.16, 0.65, 0.0), 'straw': (straw, 0.15, 0.62, 0.3),
    'shell': (shell, 0.12, 0.45, 0.35), 'skin': (flesh, 0.09, 0.36, 0.0), 'crust': (crust, 0.0, 0.0, 0.0),
    'brew': (brew, 0.0, 0.35, 0.3), 'planks': (planks, 0.14, 0.65, 0.35), 'plain': (smoothed, 0.05, 0.2, 0.15),
}


def seen(paint, kind, **more):
    paint.look = {'kind': kind, **more}
    return paint


class Painted(Model):
    def build(self, name, budget):
        self.notes = []
        parts = self.parts
        self.parts = [(mesh, self.noted(paint, i), *rest) for i, (mesh, paint, *rest) in enumerate(parts)]
        data = super().build(name, budget)
        data['part'] = np.array([n[0] for n in self.notes])
        data['tint'] = np.array([n[1] for n in self.notes])
        data['looks'] = [{'kind': 'plain', **getattr(paint, 'look', {}), 'robe': mesh.name.startswith('robe'), 'beard': mesh.name.startswith('beard'), 'lit': rest[3]} for mesh, paint, *rest in parts]
        return data

    def noted(self, paint, i):
        def note(at, way, edge):
            tint, glow = paint(at, way, edge)
            self.notes.append((i, (*np.clip(np.asarray(tint, float), 0, 1), glow)))
            return tint, glow
        return note


def islands(count, index):
    root = np.arange(count)
    for _ in range(200):
        low = root[index].min(1)
        before = root.copy()
        for k in range(3):
            np.minimum.at(root, index[:, k], low)
        root = root[root]
        if (root == before).all():
            break
    return np.unique(root, return_inverse=True)[1]


def frames(data):
    place, index = data['place'], data['index']
    piece = islands(len(place), index)
    count = piece.max() + 1
    middle, axes, kind, radius, half = np.zeros((count, 3)), np.zeros((count, 3, 3)), np.zeros(count, int), np.ones(count), np.ones(count)
    for i in range(count):
        mine = place[piece == i]
        middle[i] = (mine.max(0) + mine.min(0)) / 2
        spread, ways = np.linalg.eigh(np.cov((mine - mine.mean(0)).T) + np.eye(3) * 1e-9)
        ways = ways[:, ::-1].T
        spread = spread[::-1]
        along = (mine - mine.mean(0)) @ ways[0]
        if (along ** 3).mean() < 0:
            ways[0] = -ways[0]
        axes[i] = ways
        look = data['looks'][data['part'][np.argmax(piece == i)]]
        kind[i] = 2 if look['robe'] else 1 if look['kind'] in ('gold', 'rope', 'leather', 'cloth', 'straw') and spread[1] > spread[0] * 0.55 and spread[2] < spread[1] * 0.2 else 0
        if look['beard']:
            kind[i] = 3
        elif kind[i] == 0 and spread[2] < spread[1] * 0.06:
            kind[i] = 4
        away = (mine - middle[i]) @ ways.T
        radius[i] = np.hypot(away[:, 0], away[:, 1]).max() if kind[i] == 1 else max(0.02, np.hypot(away[:, 1], away[:, 2]).mean())
        half[i] = np.ptp(mine[:, 2]) / 2 if kind[i] == 3 else max(0.004, np.abs(away[:, 2 if kind[i] == 1 else 0]).max())
    return piece, (middle, axes, kind, radius, half)


def enlarge(mesh, data):
    fine = np.array([look.get('fine', 1.0) for look in data['looks']])[data['part'][data['index'][:, 0]]]
    spots = np.zeros(len(mesh.loops) * 2)
    mesh.uv_layers.active.data.foreach_get('uv', spots)
    mesh.uv_layers.active.data.foreach_set('uv', (spots.reshape(-1, 6) * fine[:, None]).ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=0.0025, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')


def unwrapped(data):
    mesh = bpy.data.meshes.new(data['name'])
    mesh.from_pydata(data['place'].tolist(), [], data['index'].tolist())
    mesh.shade_smooth()
    thing = linked(mesh)
    bpy.ops.object.select_all(action='DESELECT')
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.0025, area_weight=0.3)
    bpy.ops.object.mode_set(mode='OBJECT')
    if any('fine' in look for look in data['looks']):
        enlarge(mesh, data)
    spots = np.zeros(len(mesh.loops) * 2)
    mesh.uv_layers.active.data.foreach_get('uv', spots)
    return thing, spots.reshape(-1, 3, 2)


def shadowed(thing, size=512):
    scene = bpy.context.scene
    scene.render.engine, scene.cycles.samples = 'CYCLES', 48
    scene.world = scene.world or bpy.data.worlds.new('w')
    scene.world.light_settings.distance = 0.55
    floor = bpy.data.meshes.new('floor')
    floor.from_pydata([(-9, -9, -0.05), (9, -9, -0.05), (9, 9, -0.05), (-9, 9, -0.05)], [], [(0, 1, 2, 3)])
    floor = linked(floor)
    picture = bpy.data.images.new('shade', size, size, float_buffer=True)
    look = bpy.data.materials.new('bake')
    look.use_nodes = True
    node = look.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = picture
    look.node_tree.nodes.active = node
    thing.data.materials.append(look)
    scene.render.bake.margin = 6
    bpy.ops.object.bake(type='AO')
    values = np.zeros(size * size * 4, 'f')
    picture.pixels.foreach_get(values)
    bpy.data.objects.remove(floor)
    return values.reshape(size, size, 4)[:, :, 0]


def sharpness(data):
    place, index = data['place'], data['index']
    corners = place[index]
    flat = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    flat /= np.maximum(np.linalg.norm(flat, axis=1), 1e-12)[:, None]
    keys = {}
    spots = np.round(place, 3)
    for t, tri in enumerate(index):
        for k in range(3):
            ends = tuple(sorted((tuple(spots[tri[(k + 1) % 3]]), tuple(spots[tri[(k + 2) % 3]]))))
            keys.setdefault(ends, []).append((t, k))
    sharp = np.zeros((len(index), 3))
    for ends, owners in keys.items():
        if len(owners) == 1:
            sharp[owners[0]] = 0.7
        elif len(owners) == 2:
            (t, k), (u, j) = owners
            turn = math.acos(max(-1, min(1, float(flat[t] @ flat[u]))))
            rise = (corners[u][j] - corners[t][(k + 1) % 3]) @ flat[t]
            sharp[t, k] = sharp[u, j] = float(ease(0.7, 1.3, turn)) * (1 if rise < 0 else -1)
    return sharp


def raster(uv, size):
    owner, share = np.full((size, size), -1), np.zeros((size, size, 3))
    for t, tri in enumerate(uv * size - 0.5):
        low, high = np.floor(tri.min(0)).astype(int) - 1, np.ceil(tri.max(0)).astype(int) + 1
        low, high = np.maximum(low, 0), np.minimum(high, size - 1)
        x, y = np.meshgrid(np.arange(low[0], high[0] + 1), np.arange(low[1], high[1] + 1))
        a, b, c = tri
        area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(area) < 1e-9:
            continue
        one = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / area
        two = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area
        bary = np.stack([one, two, 1 - one - two], 2)
        inside = bary.min(2) >= -1e-4
        here = owner[low[1]:high[1] + 1, low[0]:high[0] + 1]
        here[inside] = t
        share[low[1]:high[1] + 1, low[0]:high[0] + 1][inside] = bary[inside]
    return owner, share


def spilled(image, known, rounds=10):
    for _ in range(rounds):
        total, count = np.zeros_like(image), np.zeros(known.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            moved = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(image, (dy, dx), (0, 1)) * moved[:, :, None]
            count += moved
        fresh = ~known & (count > 0)
        image[fresh] = total[fresh] / count[fresh][:, None]
        known = known | fresh
    return image


def textured(data, size=SIZE):
    thing, uv = unwrapped(data)
    shade = shadowed(thing)
    bpy.data.objects.remove(thing)
    owner, share = raster(uv, size)
    known = owner >= 0
    tri, bary = owner[known], share[known]
    corner = data['index'][tri]
    blend = lambda values: np.einsum('ij,ijk->ik', bary, values[corner])
    place, normal, tint = blend(data['place']), blend(data['normal']), blend(data['tint'])
    normal /= np.maximum(np.linalg.norm(normal, axis=1), 1e-6)[:, None]
    glow = tint[:, 3]
    color = tint[:, :3]
    piece, frame = frames(data)
    mine = tuple(part[piece[corner[:, 0]]] for part in frame)
    part = data['part'][corner[:, 0]]
    ys, xs = np.nonzero(known)
    dark = shade[np.minimum(ys * len(shade) // size, len(shade) - 1), np.minimum(xs * len(shade) // size, len(shade) - 1)]
    sharp = sharpness(data)[tri]
    sides = data['place'][data['index']]
    area = np.linalg.norm(np.cross(sides[:, 1] - sides[:, 0], sides[:, 2] - sides[:, 0]), axis=1)
    height = np.stack([area / np.maximum(np.linalg.norm(sides[:, (k + 1) % 3] - sides[:, (k + 2) % 3], axis=1), 1e-9) for k in range(3)], 1)[tri]
    away = bary * height
    broken = 0.55 + 0.75 * fuzz(place * 16, 11)
    worn = np.max(np.clip(sharp, 0, 1) * ease(0.02, 0.004, away), axis=1) * np.clip(broken, 0, 1)
    sunk = np.max(np.clip(-sharp, 0, 1) * ease(0.035, 0.0, away), axis=1)
    result = np.zeros_like(color)
    for i, look in enumerate(data['looks']):
        chosen = part == i
        if not chosen.any():
            continue
        spots = Spots(place[chosen], normal[chosen], tuple(f[chosen] for f in mine))
        kind = look['kind']
        relief, slope, depth, wear = LOOKS[kind]
        rise = relief(spots)
        base = color[chosen]
        gray = base @ np.array((0.3, 0.6, 0.1))
        mottle = clouded(spots.place * 3.3, i * 0.37)[:, None] - 0.5
        base = base * (1 + mottle * np.array((0.5, 0.34, 0.24)))
        if 'motif' in look or 'draw' in look:
            mark = look['draw'](spots) if 'draw' in look else MOTIFS[look['motif']](spots.a, spots.b, look.get('size', 0.2))
            if 'span' in look:
                low, high = look['span']
                mark = mark * ease(low - 0.02, low, spots.b) * ease(high, high - 0.12, spots.b)
            if 'where' in look:
                mark = mark * look['where'](spots.place)
            mark = mark * look.get('ink', 0.85) * (0.75 + 0.25 * fuzz(spots.place * 30))
            thread = tone(look['thread']) * (0.7 + 0.6 * fuzz(pair(spots.a * 60, spots.b * 60), 3))[:, None]
            base = base + (thread * (0.55 + 0.9 * np.clip(gray / max(gray.mean(), 1e-3), 0.3, 1.4))[:, None] - base) * mark[:, None]
        if 'over' in look:
            base = look['over'](spots, base)
        lift = np.clip(1 - slope * 8 * (relief(spots.lit()) - rise), 0.55, 1.6) if slope else 1
        light = (1 - depth + depth * 1.45 * rise)
        cool = np.array((0.94, 0.97, 1.1))
        body = base * light[:, None] ** np.array((1.0, 1.08, 1.12)) * np.asarray(lift).reshape(-1, 1) * 1.08
        if not look['lit']:
            hidden = np.clip(dark[chosen], 0, 1)[:, None] ** 1.1
            body = body * (0.2 * cool + (1 - 0.2 * cool) * hidden)
        flame = np.clip(glow[chosen], 0, 1)[:, None]
        if kind == 'crust':
            body = base * (1 - 0.8 * rise[:, None] * np.array((0.75, 1, 1))) * 1.15
        elif kind == 'brew':
            body = base * (0.72 + 0.55 * rise[:, None])
            bubble, _ = cracks(spots.place * 15, 12)
            body = body + (1 - body) * (ease(0.2, 0.12, bubble) * 0.5 * flame[:, 0])[:, None]
        hint = np.minimum(1, base * 2.1 + 0.16)
        body = body + (hint - body) * (worn[chosen] * wear * 1.5)[:, None].clip(0, 0.85)
        body = body * (1 - 0.45 * sunk[chosen] * (flame[:, 0] < 0.3))[:, None]
        if kind == 'gold':
            body = body * np.array((1.0, 0.86, 0.8))
        peak = np.maximum(body.max(1), 1)[:, None]
        body = body / peak
        result[chosen] = body + (1 - body) * np.minimum(0.45, (peak - 1) * 0.5)
    result = np.clip(result, 0, 1)
    image = np.zeros((size, size, 3))
    image[known] = np.where(result <= 0.0031308, result * 12.92, 1.055 * result ** (1 / 2.4) - 0.055)
    image = spilled(image, known)
    flat = np.zeros((size, size))
    flat[known] = glow
    return {**data, 'uv': uv, 'image': image, 'glow': spilled(flat[:, :, None], known)[:, :, 0], 'used': known.mean()}


def saved(data, folder, size, quality):
    corners = np.concatenate([data['index'].reshape(-1, 1), np.round(data['uv'].reshape(-1, 2) * [1, -1] * 65535 + [0, 65535])], 1).astype(int)
    unique, index = np.unique(corners, axis=0, return_inverse=True)
    turned = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)[unique[:, 0]]
    place = turned(data['place']).astype('<f4')
    normal = np.zeros((len(unique), 4), 'i1')
    normal[:, :3] = np.round(turned(data['normal']) * 127)
    parts = [place, normal, unique[:, 1:].clip(0, 65535).astype('<u2'), index.reshape(-1).astype('<u2')]
    views, body = [], b''
    for part in parts:
        views.append({'buffer': 0, 'byteOffset': len(body), 'byteLength': part.nbytes})
        body += part.tobytes()
        body += b'\0' * (-len(body) % 4)
    views[1]['byteStride'] = 4
    count = len(unique)
    gltf = {
        'asset': {'version': '2.0'},
        'extensionsUsed': ['KHR_mesh_quantization'],
        'extensionsRequired': ['KHR_mesh_quantization'],
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3}]}],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': count, 'type': 'VEC3', 'min': place.min(0).tolist(), 'max': place.max(0).tolist()},
            {'bufferView': 1, 'componentType': 5120, 'normalized': True, 'count': count, 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5123, 'normalized': True, 'count': count, 'type': 'VEC2'},
            {'bufferView': 3, 'componentType': 5123, 'count': len(parts[3]), 'type': 'SCALAR'},
        ],
        'bufferViews': views,
        'buffers': [{'byteLength': len(body)}],
    }
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    path = os.path.join(folder, data['name'])
    with open(path + '.glb', 'wb') as file:
        file.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(text) + len(body), len(text), 0x4E4F534A) + text + struct.pack('<II', len(body), 0x004E4942) + body)
    painted = len(data['image'])
    picture = bpy.data.images.new(data['name'], painted, painted)
    gray = data['image'] @ np.array((0.3, 0.6, 0.1))
    image = np.clip((gray[:, :, None] + (data['image'] - gray[:, :, None]) * 1.12) * DAYLIGHT ** (1 / 2.2), 0, 1)
    picture.pixels.foreach_set(np.concatenate([image, np.ones((painted, painted, 1))], 2).astype('f').ravel())
    picture.scale(size, size)
    picture.filepath_raw, picture.file_format = path + '.webp', 'WEBP'
    picture.save(quality=quality)
    print(data['name'], len(data['index']), 'triangles', count, 'corners', os.path.getsize(path + '.glb'), '+', os.path.getsize(path + '.webp'), 'bytes', flush=True)
