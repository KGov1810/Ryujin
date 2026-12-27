import math
import os
import random
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
from mathutils import Matrix, Vector, noise

from carving import TAU, Model, carve, grid, lump, mix, smooth, solid, stone, tone, tube, worn

DARK, LIGHT, PALE = '#161b2b', '#66738d', '#a3b4c2'
MOSS, BLADE, TIP = '#16302e', '#33615a', '#7fab98'
BARK, WOOD = '#1c1826', '#66566a'
DEEP, LEAF = '#12302f', '#5d9484'


def joined(meshes):
    verts, faces = [], []
    for mesh in meshes:
        base = len(verts)
        verts += [v.co.copy() for v in mesh.vertices]
        faces += [tuple(base + i for i in p.vertices) for p in mesh.polygons]
    mesh = bpy.data.meshes.new('joined')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    return mesh


def blade(foot, turn, tall, lean, wide, folds=2, both=False):
    along = Vector((math.cos(turn), math.sin(turn), 0))
    across = Vector((-along.y, along.x, 0))
    rows = []
    for i in range(folds + 1):
        t = i / folds
        at = Vector(foot) + along * lean * t ** 1.7 + Vector((0, 0, tall * (t - 0.28 * t * t * lean / max(tall, 0.01))))
        half = wide * (1 - t) ** 0.8 + 0.002
        rows.append([at - across * half, at + across * half])
    mesh = grid(rows)
    for face in mesh.polygons:
        if face.normal.dot(Vector((0.1, -0.35, 0.93))) < 0:
            face.flip()
    mesh.update()
    if not both:
        return mesh
    back = mesh.copy()
    back.flip_normals()
    return joined([mesh, back])


def grassy(tall):
    def paint(at, way, edge):
        up = smooth(0, tall, at.z)
        return mix(mix(MOSS, BLADE, up * 1.6), TIP, smooth(0.45, 1.0, up) * 0.8), 0
    return paint


def turf(edge_low, rock):
    def paint(at, way, edge):
        green = smooth(edge_low - 0.05, edge_low + 0.05, at.z + 0.07 * noise.noise(at * 5)) * smooth(-0.1, 0.35, way.z)
        tint, _ = rock(at, way, edge)
        spots = 0.5 + 0.5 * noise.noise(at * 5 + Vector((4, 1, 0)))
        return mix(tint, mix('#1f3b3a', '#79a78f', 0.15 + 0.55 * spots * max(0, way.z) + 1.5 * max(0, edge)), green), 0
    return paint


def cloud():
    puffs = [((0, 0.02, 0.2), 0.64), ((0.6, -0.14, 0.04), 0.48), ((-0.6, -0.12, 0.06), 0.5), ((0.2, 0.56, 0.04), 0.46), ((0.1, -0.54, 0.0), 0.44), ((-0.24, 0.1, 0.56), 0.4), ((0.34, 0.0, 0.46), 0.4), ((-0.44, 0.44, 0.04), 0.38)]
    reach = max(math.hypot(x, y) + r for (x, y, _), r in puffs)
    puffs = [(Vector(at) * 1.2 / reach, r * 1.2 / reach) for at, r in puffs]
    shells = []
    for i, (at, r) in enumerate(puffs):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=(0, 0, 0), rotation=(i, i * 2, i * 0.7))
        thing = bpy.context.object
        shell = thing.data
        shell.transform(thing.matrix_world)
        bpy.data.objects.remove(thing)
        verts = [at + Vector((v.co.x * r, v.co.y * r, v.co.z * r * 0.9)) for v in shell.vertices]
        faces = []
        for p in shell.polygons:
            middle = sum((verts[v] for v in p.vertices), Vector()) / 3
            hidden = any(j != i and all((verts[v] - other).length < size * 0.94 for v in p.vertices) for j, (other, size) in enumerate(puffs))
            if not hidden and middle.z > 0.02:
                faces.append(tuple(p.vertices))
        used = sorted({v for f in faces for v in f})
        place = {v: k for k, v in enumerate(used)}
        mesh = bpy.data.meshes.new('puff')
        mesh.from_pydata([verts[v] for v in used], [], [tuple(place[v] for v in f) for f in faces])
        mesh.update()
        shells.append(mesh)
    def paint(at, way, edge):
        light = max(0, way.z)
        tint = mix('#1b2238', '#8d9bb8', smooth(0.15, 0.95, light) * 0.75 + 0.25 * smooth(0, 0.8, at.z))
        return mix(tint, '#f1f5fb', smooth(0.5, 1.0, light) * smooth(0.1, 0.7, at.z) * 0.95), 0
    model = Model()
    body = joined(shells)
    model.add(body, paint, 1, None, body.copy())
    return model.build('cloud', 400)


def isle():
    model = Model()
    rock = stone('#141a2c', LIGHT, PALE, None, 0.3, 3, 1.6)
    rings = [(1.62, 0.52), (1.44, 0.6), (1.2, 0.46), (1.02, 0.42), (0.86, 0.3), (0.62, 0.22), (0.4, 0.12), (0.12, 0.02)]
    verts, faces, sides = [], [], 40
    for r, (z, wide) in enumerate(rings):
        for k in range(sides):
            a = k * TAU / sides
            out = Vector((math.cos(a), math.sin(a), 0))
            jag = 1 + 0.32 * noise.noise(out * 1.7 + Vector((0, 0, z * 1.4))) + 0.12 * noise.noise(out * 4 + Vector((3, 0, z * 3)))
            verts.append(Vector((0.04 * math.sin(z * 4), 0, z + 0.05 * noise.noise(out * 2 + Vector((7, 0, z))))) + out * wide * jag)
            if r:
                faces.append((r * sides + k, r * sides + (k + 1) % sides, (r - 1) * sides + (k + 1) % sides, (r - 1) * sides + k))
    faces += [tuple(range(sides)), tuple(reversed(range(len(verts) - sides, len(verts))))]
    core = bpy.data.meshes.new('core')
    core.from_pydata(verts, [], faces)
    core.update()
    model.add(worn(core, 0.03, 3, 0.02, 5, 2), rock, 1)
    model.add(worn(solid(lump((0, 0, 1.6), (0.62, 0.58, 0.2), 9, 0.3)), 0.03, 3, 0.02, 5, 4), turf(1.52, rock), 1, lambda at, way: way.z > -0.5)
    model.add(worn(solid(lump((0.3, -0.26, 1.72), (0.17, 0.14, 0.13), 14, 0.4)), 0.025, 3), stone(DARK, LIGHT, PALE, None, 0.6, 5, 1.8))
    model.add(worn(solid(lump((-0.5, 0.1, 0.72), (0.1, 0.1, 0.16), 15, 0.4)), 0.025, 3), rock, 0.8)
    bark = lambda at, way, edge: (mix(BARK, WOOD, 0.3 + 0.5 * max(0, way.z)), 0)
    model.add(tube([(-0.08, 0.05, 1.68, 0.055), (-0.16, 0.05, 1.92, 0.042), (0.04, 0.02, 2.12, 0.03), (0.26, 0.0, 2.2, 0.012)], 5), bark)
    for at, size, seed in (((0.1, 0.02, 2.2), (0.32, 0.24, 0.12), 31), ((0.42, 0, 2.3), (0.24, 0.18, 0.09), 32)):
        model.add(cushion(at, size, seed), needles(at[2], size[2]), 1.2)
    return model.build('isle', 400)


def needles(low, tall):
    def paint(at, way, edge):
        light = max(0, way.z * 0.75 + way.x * 0.3 + way.y * 0.1)
        return mix(DEEP, LEAF, 0.05 + 0.75 * light + 0.25 * noise.noise(at * 9) + 1.6 * max(0, edge)), 0
    return paint


def cushion(at, size, seed):
    dice = random.Random(seed)
    puffs = [solid(lump(at, (size[0] * 0.72, size[1] * 0.72, size[2]), seed, 0.1))]
    for k in range(7):
        a = k * TAU / 7 + 0.4 * dice.random()
        r = 0.3 + 0.08 * dice.random()
        puffs.append(solid(lump((at[0] + math.cos(a) * size[0] * 0.68, at[1] + math.sin(a) * size[1] * 0.68, at[2] - 0.02 + 0.05 * dice.random()), (size[0] * r, size[0] * r, size[2] * 0.85), k, 0.1)))
    puffs.append(solid(lump((at[0] + 0.1 * size[0], at[1], at[2] + size[2] * 0.55), (size[0] * 0.42, size[1] * 0.42, size[2] * 0.75), 9, 0.1)))
    return worn(joined(puffs), 0.022, 3, 0.018, 13, seed)


def pine():
    model = Model()
    def bark(at, way, edge):
        return mix(BARK, WOOD, 0.2 + 0.4 * max(0, way.z) + 0.3 * (0.5 + 0.5 * noise.noise(Vector((at.x * 9, at.y * 9, at.z * 2)))) + max(0, edge)), 0
    limbs = [
        [(0.0, 0, -0.1, 0.17), (-0.13, 0.02, 0.22, 0.125), (-0.14, 0, 0.5, 0.1), (0.1, 0.02, 0.8, 0.085), (0.38, 0, 1.0, 0.065), (0.62, 0.02, 1.24, 0.045), (0.98, 0, 1.36, 0.015)],
        [(-0.12, 0, 0.46, 0.06), (0.06, -0.2, 0.62, 0.045), (0.34, -0.36, 0.7, 0.015)],
        [(0.16, 0.02, 0.84, 0.05), (0.26, 0.26, 1.06, 0.035), (0.56, 0.36, 1.18, 0.012)],
        [(-0.02, 0.02, 0.66, 0.045), (-0.2, 0.04, 0.9, 0.03), (-0.12, 0.05, 1.12, 0.012)],
    ]
    for limb in limbs:
        model.add(tube(limb, 6), bark, 0.7)
    for k in range(3):
        a = k * 2.1 + 0.4
        model.add(tube([(0, 0, 0.1, 0.07), (math.cos(a) * 0.2, math.sin(a) * 0.2, 0.02, 0.05), (math.cos(a) * 0.36, math.sin(a) * 0.36, -0.06, 0.015)], 5), bark, 0.6)
    pads = [((0.44, -0.36, 0.78), (0.4, 0.26, 0.12)), ((0.66, 0.36, 1.26), (0.42, 0.28, 0.12)), ((0.02, 0.05, 1.2), (0.38, 0.28, 0.13)), ((0.98, 0, 1.44), (0.48, 0.3, 0.13)), ((0.5, 0.02, 1.46), (0.34, 0.26, 0.12))]
    for i, (at, size) in enumerate(pads):
        model.add(cushion(at, size, i), needles(at[2], size[2]), 1.6)
    return model.build('pine', 760)


def spire():
    model = Model()
    def strata(mesh):
        for v in mesh.vertices:
            v.co.x += 0.03 * math.sin(v.co.z * 17) * (1 if v.co.x > 0 else -1) * smooth(0, 0.2, v.co.z)
        mesh.update()
        return mesh
    for (x, y, tall, wide, lean), seed in (((0, 0.05, 1.7, 0.4, 0.22), 2), ((0.44, -0.1, 0.95, 0.27, 0.14), 5), ((-0.36, -0.14, 0.62, 0.22, 0.08), 8)):
        dice = random.Random(seed)
        points = []
        for t, w in ((-0.1, 1.15), (0.2, 1), (0.5, 0.78), (0.78, 0.56), (0.93, 0.36), (1, 0.12)):
            for k in range(7):
                a = (k + 0.7 * dice.random()) * TAU / 7
                points.append(Vector((x + lean * t * t * 1.6, y, tall * (t + 0.05 * (dice.random() - 0.5)))) + Vector((math.cos(a), math.sin(a) * 0.8, 0)) * wide * w * (0.85 + 0.3 * dice.random()))
        model.add(strata(worn(solid(points), 0.028, 2, 0.03, 4, seed)), stone(DARK, LIGHT, PALE, None, 0.8, seed, tall))
    return model.build('spire', 120)


def cairn():
    model = Model()
    paint = lambda seed: stone(DARK, LIGHT, PALE, None, 0.75, seed, 0.9)
    model.add(worn(solid(lump((-0.06, 0.04, 0.2), (0.46, 0.38, 0.36), 50, 0.55)), 0.025, 3, 0.02, 4, 1), paint(1))
    slab = Matrix.Translation((0.34, -0.06, 0.32)) @ Matrix.Rotation(0.42, 4, 'Y') @ Matrix.Rotation(0.5, 4, 'Z')
    model.add(worn(solid([slab @ p for p in lump((0, 0, 0), (0.17, 0.27, 0.5), 53, 0.45)]), 0.025, 3, 0.02, 4, 2), paint(4))
    model.add(worn(solid(lump((-0.36, -0.32, 0.06), (0.22, 0.18, 0.16), 54, 0.5)), 0.025, 3, 0.012, 5, 3), paint(6))
    model.add(worn(solid(lump((0.16, -0.42, 0.03), (0.13, 0.12, 0.1), 57, 0.5)), 0.022, 3, 0.012, 5, 4), paint(8))
    return model.build('cairn', 210)


def slate():
    model = Model()
    for i, (at, size) in enumerate([((0, 0, 0.06), (0.44, 0.32, 0.16)), ((0.1, 0.06, 0.2), (0.28, 0.22, 0.09)), ((-0.36, -0.2, 0.02), (0.15, 0.13, 0.1))]):
        model.add(worn(solid(lump(at, size, 60 + i, 0.45)), 0.022, 3, 0.014, 5, i), stone(DARK, LIGHT, PALE, None, 0.7, i * 3, 0.4))
    return model.build('slate', 90)


def mote():
    model = Model()
    rock = stone('#141a2c', LIGHT, PALE, None, 0.3, 6, 0.9)
    points = lump((0, 0, 0.76), (0.27, 0.24, 0.16), 71, 0.4) + lump((0.02, 0, 0.5), (0.15, 0.14, 0.14), 72, 0.4) + [Vector((0.05, 0, 0.16))]
    model.add(worn(solid(points), 0.022, 2, 0.03, 6, 1), turf(0.82, rock))
    return model.build('mote', 60)


def shrine():
    model = Model()
    lime = lambda at, way, edge: (mix('#59627e', '#e3e8ee', 0.2 + 0.5 * max(0, way.z) + 0.35 * smooth(0, 0.6, at.z) + 2 * max(0, edge)), 0)
    def slab(z, tall, wide, seed):
        a = [math.pi / 4 + k * TAU / 4 + 0.4 for k in range(4)]
        ring = lambda h, w: [Vector((math.cos(b) * w, math.sin(b) * w, h)) for b in a]
        return worn(solid(ring(z, wide * 1.06) + ring(z + tall, wide)), 0.018, 2, 0.006, 6, seed)
    model.add(slab(-0.05, 0.18, 0.56, 1), stone(DARK, '#8a97ab', PALE, None, 0.7, 1, 0.3))
    model.add(slab(0.13, 0.13, 0.42, 2), lime)
    rounds = [[Vector((math.cos(k * TAU / 12) * r, math.sin(k * TAU / 12) * r, z)) for k in range(13)] for z, r in ((0.24, 0.27), (0.36, 0.31), (0.47, 0.28), (0.57, 0.17), (0.61, 0.08))]
    model.add(grid(rounds), lime, 1, None, grid(rounds))
    band = [[Vector((math.cos(k * TAU / 12) * 0.318, math.sin(k * TAU / 12) * 0.318, z)) for k in range(13)] for z in (0.335, 0.385)]
    model.add(grid(band), lambda at, way, edge: (tone('#c23c34'), 0), 1, None, grid(band))
    gold = lambda at, way, edge: (mix('#8a5312', '#ffd772', 0.35 + 0.6 * max(0, way.z + way.x * 0.4)), 0.3)
    model.add(slab(0.6, 0.1, 0.13, 3), gold, 0.7)
    tip = [(0, 0, 0.68, 0.1), (0, 0, 0.76, 0.07), (0, 0, 0.8, 0.085), (0, 0, 0.88, 0.05), (0, 0, 0.92, 0.06), (0, 0, 1.12, 0.004)]
    model.add(tube(tip, 6), gold, 0.7)
    return model.build('shrine', 200)


def tussock():
    model = Model()
    model.add(worn(solid(lump((0, 0, 0.02), (0.44, 0.34, 0.2), 81, 0.4)), 0.025, 4, 0.016, 4, 2), stone(DARK, LIGHT, PALE, None, 0.6, 3, 0.3), 0.7)
    dice = random.Random(8)
    for i in range(13):
        a, r = i * 2.399, 0.07 * math.sqrt(i)
        foot = (math.cos(a) * r - 0.12, math.sin(a) * r, 0.12)
        model.add(blade(foot, 0.25 * (dice.random() - 0.5), 0.46 + 0.22 * dice.random(), 0.36 + 0.2 * dice.random(), 0.07), grassy(0.62), 1, None, None, True)
    return model.build('tussock', 120)


def tuft():
    model = Model()
    dice = random.Random(3)
    for i in range(6):
        foot = ((i - 2.5) * 0.05, 0.1 * (dice.random() - 0.5), 0)
        body = blade(foot, (2.5 - i) * 0.5 + 0.5 * (dice.random() - 0.5), 0.36 + 0.22 * dice.random(), 0.2 + 0.12 * dice.random(), 0.075)
        model.add(body, grassy(0.46), 1, None, body.copy(), True)
    return model.build('tuft', 60)


def rod():
    model = Model()
    foot = Vector((0, 0.76, 0))
    gold = lambda at, way, edge: (mix('#6d3f0e', '#ffd466', 0.18 + 0.55 * max(0, way.z * 0.7 + way.x * 0.5 - way.y * 0.4) + 0.3 * smooth(0.4, 2.2, at.z) + 2 * max(0, edge)), 0)
    model.add(worn(solid(lump(foot + Vector((0, 0, 0.05)), (0.23, 0.22, 0.14), 91, 0.3)), 0.02, 3, 0.01, 6, 1), stone(DARK, LIGHT, PALE, None, 0.6, 2, 0.3), 1)
    def turned(profile, sides=8):
        ring = [[foot + Vector((math.cos(k * TAU / sides) * r, math.sin(k * TAU / sides) * r, z)) for k in range(sides + 1)] for z, r in profile]
        mesh = grid(ring)
        if sum((p.center - foot).to_2d().dot(p.normal.to_2d()) for p in mesh.polygons) < 0:
            mesh.flip_normals()
        return mesh
    shaft = turned([(0.1, 0.12), (0.2, 0.13), (0.26, 0.07), (0.6, 0.042), (0.66, 0.085), (0.72, 0.04), (1.26, 0.036), (1.32, 0.078), (1.38, 0.036), (1.84, 0.03), (1.9, 0.09), (1.98, 0.06), (2.04, 0.02)])
    model.add(shaft, gold, 1, None, shaft.copy())
    for k in range(3):
        a = k * TAU / 3 + 0.5
        out = Vector((math.cos(a), math.sin(a), 0))
        spot = lambda r, z: (*(foot + out * r + Vector((0, 0, z))),)
        model.add(tube([(*spot(0.04, 1.92), 0.026), (*spot(0.17, 2.0), 0.03), (*spot(0.215, 2.16), 0.024), (*spot(0.15, 2.4), 0.003)], 5), gold, 1)
    gem = [foot + Vector((0, 0, 2.62)), foot + Vector((0, 0, 2.08))] + [foot + Vector((math.cos(k * TAU / 6) * 0.085, math.sin(k * TAU / 6) * 0.085, 2.3)) for k in range(6)]
    model.add(solid(gem), lambda at, way, edge: (mix('#3f8fe8', '#e6f8ff', smooth(2.1, 2.5, at.z) * 0.6 + 0.4 * max(0, way.x)), 0.85), 1, None, solid(gem))
    return model.build('rod', 420)


MODELS = [cloud, isle, pine, spire, cairn, slate, mote, shrine, tussock, tuft, rod]
carve(MODELS, 'storm', '#2c4543', 4, 9.0, (1600, 1160))
