import math
import os
import random
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

from carving import TAU, Model, carve, grid, lump, mix, smooth, solid, stone, tone, tube, worn

STONE, SLATE, SHINE = '#3f4463', '#8186ab', '#eef7ff'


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


def moved(mesh, matrix):
    mesh.transform(matrix)
    mesh.update()
    return mesh


def lined(mesh, depth=0.014):
    back = mesh.copy()
    for vertex, normal in zip(back.vertices, [v.normal.copy() for v in mesh.vertices]):
        vertex.co -= normal * depth
    back.flip_normals()
    back.update()
    return mesh, back


def ray(spokes, rings, spread, spot):
    return [[spot(r, spread * (k / spokes - 0.5), k) for k in range(spokes + 1)] for r in rings]


def turned(profile, sides, lean=(0, 0), at=(0, 0, 0)):
    top = max(z for z, _ in profile)
    rows = [[Vector(at) + Vector((math.cos(k * TAU / sides) * r + lean[0] * max(0, z / top) ** 1.5, math.sin(k * TAU / sides) * r + lean[1] * max(0, z / top) ** 1.5, z)) for k in range(sides + 1)] for z, r in profile]
    mesh = grid(rows)
    low = mesh.polygons[0]
    if (low.center - Vector(at)).to_2d().dot(low.normal.to_2d()) < 0:
        mesh.flip_normals()
    return mesh


def welded(mesh):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.004)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return mesh


def whole(model, mesh, paint):
    model.add(mesh, paint, 1, None, mesh.copy())


def staghorn():
    model = Model()
    def paint(at, way, edge):
        up = smooth(0.05, 1.05, at.z + 0.3 * math.hypot(at.x, at.y))
        return mix(mix('#c22a66', '#fa6b9c', up * 1.7), '#ffe6ec', smooth(0.6, 0.98, up)), 0.2
    for i, (tall, out) in enumerate(((1.06, 0.3), (0.78, 0.52), (0.92, 0.44), (0.7, 0.56), (0.86, 0.46))):
        a = i * TAU / 5 + 0.5
        spot = lambda r, z, b=0.0: (math.cos(a + b) * r, math.sin(a + b) * r, z)
        fork = spot(out * 0.6, tall * 0.4)
        whole(model, tube([(*spot(0.05, -0.06), 0.13), (*fork, 0.1), (*spot(out * 0.95, tall * 0.72, 0.12), 0.088), (*spot(out * 1.02, tall * 0.95, 0.2), 0.07), (*spot(out * 1.0, tall * 1.02, 0.22), 0.02)], 5), paint)
        if i == 0:
            continue
        side = 0.85 if i % 2 else -0.85
        tip = Vector((math.cos(a + side), math.sin(a + side), 0))
        base = Vector(fork)
        whole(model, tube([(*base, 0.08), (*(base + tip * 0.22 + Vector((0, 0, tall * 0.2))), 0.075), (*(base + tip * 0.27 + Vector((0, 0, tall * 0.4))), 0.028)], 4), paint)
    return model.build('staghorn', 330)


def tables():
    model = Model()
    trunk = lambda at, way, edge: (mix('#6f2a24', '#c9582a', smooth(0, 0.8, at.z)), 0)
    whole(model, tube([(0.02, 0, -0.06, 0.17), (0.02, 0.02, 0.3, 0.1), (-0.06, 0.06, 0.6, 0.07)], 4), trunk)
    for (x, y, z), size, sides, seed in (((0.08, -0.1, 0.36), 0.6, 13, 3), ((-0.16, 0.1, 0.62), 0.42, 10, 6), ((0.14, 0.1, 0.84), 0.27, 8, 9)):
        def spot(r, k, lift):
            a = k * TAU / sides
            swell = 1 + 0.1 * math.sin(a * 3 + seed) + 0.06 * math.sin(a * 5 + seed * 2)
            wave = 0.05 * math.sin(a * 3 + seed * 1.3) * r * r
            return Vector((x + math.cos(a) * r * swell * size, y + math.sin(a) * r * swell * size, z + (lift + wave) * size))
        top = grid([[spot(r, k, lift) for k in range(sides + 1)] for r, lift in ((0.001, 0.03), (0.7, 0.04), (1.0, 0.13))])
        under = grid([[spot(r, k, lift) for k in range(sides + 1)] for r, lift in ((1.0, 0.126), (0.001, -0.5))])
        under.flip_normals()
        def paint(at, way, edge, x=x, y=y, size=size):
            r = math.hypot(at.x - x, at.y - y) / size
            return mix(mix('#cf3f16', '#ff8f3c', smooth(0.0, 0.7, r)), '#ffe3a8', smooth(0.8, 1.0, r)), 0.14
        whole(model, welded(top), paint)
        whole(model, welded(under), lambda at, way, edge: (tone('#9c3318'), 0))
    return model.build('tables', 200)


def fans():
    model = Model()
    model.add(solid(lump((0.02, 0, 0.0), (0.22, 0.18, 0.12), 7, 0.4, 12)), stone(STONE, SLATE, '#d9c9ec', None, 0.4, 3, 0.3))
    for at, size, turn, lean, spokes, spread in (((-0.08, 0.04, 0.0), 1.1, 0.16, 0.5, 12, 2.3), ((0.2, -0.12, 0.0), 0.68, -0.6, 0.72, 8, 2.1)):
        place = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(-lean, 4, 'X')
        def spot(r, a, k):
            ridge = 1 if k % 2 else -1
            out = r * size * (1 + (0.03 * ridge + 0.05 * math.sin(a * 5 + size * 4)))
            return Vector((math.sin(a) * out, -0.028 * ridge * r * size + 0.12 * size * math.sin(a * 2.2) * r, math.cos(a) * out))
        def sheet(rings):
            mesh = moved(grid(ray(spokes, rings, spread, spot)), place)
            if sum(p.normal.dot(Vector((0, -0.6, 0.8))) * p.area for p in mesh.polygons) < 0:
                mesh.flip_normals()
                mesh.update()
            return mesh
        front = sheet((0.06, 0.62, 1.0))
        back = lined(sheet((0.06, 1.0)), 0.02)[1]
        home = place.inverted()
        def paint(at, way, edge, home=home, size=size, spokes=spokes, spread=spread):
            p = home @ at
            r = math.hypot(p.x, p.z) / size
            k = round((math.atan2(p.x, p.z) / spread + 0.5) * spokes)
            tint = mix(mix('#4f1b96', '#9a55da', smooth(0.05, 0.7, r)), '#f0d2ff', smooth(0.72, 1.0, r))
            return mix(tint, '#4a1a8e', 0.0 if k % 2 else 0.42), 0.16
        whole(model, front, paint)
        whole(model, back, lambda at, way, edge: (mix('#6a30b4', '#bb86ea', smooth(0.1, 0.9, at.z)), 0.16))
    return model.build('fans', 190)


def sponges():
    model = Model()
    for (x, y), tall, wide, lean in (((-0.02, 0.06), 0.72, 0.15, (0.04, 0.03)), ((0.24, -0.08), 0.48, 0.13, (0.13, -0.03)), ((-0.25, -0.08), 0.56, 0.13, (-0.12, -0.02))):
        mesh = welded(turned([(-0.04, wide * 0.95), (tall, wide * 1.12), (tall * 0.95, wide * 0.7), (tall * 0.8, 0.001)], 6, lean, (x, y, 0)))
        def paint(at, way, edge, t=tall, c=(x + lean[0], y + lean[1]), w=wide):
            inner = math.hypot(at.x - c[0], at.y - c[1]) < w * 0.8 and at.z > t * 0.7
            if inner:
                return tone('#7d3412'), 0
            return mix(mix('#b8611a', '#f7a92c', smooth(0, t * 0.8, at.z)), '#ffec9a', smooth(t * 0.8, t, at.z)), 0.1
        whole(model, mesh, paint)
    return model.build('sponges', 100)


def valve(at, length, lift, bowl, wave, spokes, rings, spread):
    def spot(r, a, k):
        ridge = 1 if k % 2 else -1
        out = r * length * (1 + (0.05 * ridge if r == 1 else 0)) * (1 - 0.02 * a * a)
        rise = bowl * length * math.sin(math.pi * 0.62 * r) + wave * ridge * r * length
        ahead = math.cos(a) * out
        return Vector(at) + Vector((math.sin(a) * out, -ahead * math.cos(lift) - rise * math.sin(lift), ahead * math.sin(lift) - rise * math.cos(lift)))
    mesh = grid(ray(spokes, rings, spread, spot))
    if sum(p.normal.dot(Vector((0, -0.6, 0.8))) * p.area for p in mesh.polygons) < 0:
        mesh.flip_normals()
        mesh.update()
    return mesh


def clam():
    model = Model()
    hinge = Vector((0, 0.26, 0.13))
    reach = lambda at: (at - hinge).length / 0.66
    def mantle(at, way, edge):
        r = reach(at)
        return mix(mix('#3d2596', '#8558ea', smooth(0.15, 0.7, r)), '#86f0ea', smooth(0.78, 1.0, r)), 0.2
    def bands(at, way, edge):
        r = reach(at)
        return mix(mix('#c25f56', '#ffdcc6', smooth(0.05, 0.6, r)), '#fff8ee', smooth(0.75, 1.0, r)), 0
    rings = (0.01, 0.55, 1.0)
    lower = valve(hinge, 0.66, 0.1, 0.16, 0.06, 8, rings, 2.5)
    upper = valve(hinge, 0.66, 1.75, -0.24, 0.05, 8, rings, 2.5)
    whole(model, lower, mantle)
    whole(model, upper, mantle)
    whole(model, lined(upper, 0.03)[1], bands)
    skirt = lined(valve(hinge, 0.66, 0.1, 0.16, 0.06, 8, (0.55, 1.0), 2.5), 0.035)[1]
    whole(model, skirt, bands)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.12, location=(0, 0, 0.18))
    thing = bpy.context.object
    pearl = thing.data
    pearl.transform(thing.matrix_world)
    bpy.data.objects.remove(thing)
    whole(model, pearl, lambda at, way, edge: (mix('#d9b4ec', '#ffffff', smooth(-0.3, 0.6, way.z)), 0.29))
    return model.build('clam', 180)


def star(model, at, size, turn, dark, light, on=None):
    way = (0, 0, 1)
    if on:
        ray_way = Vector((0, 0.5, -0.87))
        hit = BVHTree.FromPolygons([v.co for v in on.vertices], [p.vertices for p in on.polygons]).ray_cast(Vector(at) - ray_way * 3, ray_way)
        at, way = hit[0] + hit[1] * 0.02, hit[1]
    lay = Vector((0, 0, 1)).rotation_difference(Vector(way)).to_matrix().to_4x4()
    place = Matrix.Translation(at) @ lay @ Matrix.Rotation(turn, 4, 'Z')
    verts, faces = [Vector((0, 0, size * 0.26))], []
    for i in range(10):
        a, r = i * TAU / 10, size * (0.42 if i % 2 else 1)
        verts.append(Vector((math.cos(a) * r, math.sin(a) * r, size * (0.0 if i % 2 else 0.05))))
        faces.append((0, 1 + i, 1 + (i + 1) % 10))
    mesh = bpy.data.meshes.new('star')
    mesh.from_pydata([place @ v for v in verts], [], faces)
    mesh.update()
    centre = Vector(at)
    whole(model, mesh, lambda p, w, e: (mix(light, dark, smooth(0.15, 0.95, (p - centre).length / size)), 0.12))


def boulders():
    model = Model()
    wet = stone(STONE, SLATE, SHINE, None, 0.5, 2, 0.7)
    big = worn(solid(lump((0, 0, 0.12), (0.5, 0.42, 0.42), 31, 0.4)), 0.024, 4, 0.014, 4, 1)
    small = worn(solid(lump((0.44, -0.22, 0.04), (0.28, 0.27, 0.22), 33, 0.4)), 0.024, 4, 0.012, 4, 2)
    model.add(big, wet)
    model.add(small, wet)
    model.add(worn(solid(lump((-0.4, -0.26, 0.0), (0.16, 0.15, 0.13), 35, 0.4)), 0.022, 4, 0.01, 4, 3), wet, 0.8)
    star(model, (-0.1, -0.16, 0.4), 0.18, 0.5, '#d23a22', '#ffa968', big)
    star(model, (0.46, -0.28, 0.16), 0.13, 1.2, '#b92864', '#ffb0cc', small)
    return model.build('boulders', 190)


def pebble():
    model = Model()
    wet = stone(STONE, SLATE, SHINE, None, 0.5, 5, 0.4)
    model.add(worn(solid(lump((0, 0, 0.06), (0.42, 0.33, 0.24), 41, 0.35)), 0.022, 5, 0.01, 4, 1), wet)
    model.add(worn(solid(lump((0.36, -0.2, 0.02), (0.15, 0.13, 0.1), 43, 0.3)), 0.02, 4), wet)
    return model.build('pebble', 80)


def scallop():
    model = Model()
    def spot(r, a, k):
        ridge = 1 if k % 2 else -1
        out = r * 0.62 * (1 + (0.03 * ridge if r == 1 else 0)) * (1 - 0.06 * a * a)
        return Vector((math.sin(a) * out, 0.3 - math.cos(a) * out, 0.24 * math.sin(math.pi * (0.22 + 0.76 * r)) * (1 - 0.14 * a * a) + 0.016 * ridge * r))
    def paint(at, way, edge):
        r = math.hypot(at.x, at.y - 0.3) / 0.62
        k = round((math.atan2(at.x, 0.3 - at.y) / 2.4 + 0.5) * 10)
        tint = mix(mix('#c03f60', '#ff9fae', smooth(0.0, 0.5, r)), '#fff0e6', smooth(0.5, 1.0, r))
        return mix(tint, '#cc4f70', 0.0 if k % 2 else 0.38), 0
    whole(model, grid(ray(10, (0.04, 0.42, 0.8, 1.0), 2.4, spot)), paint)
    return model.build('scallop', 70)


def seastar():
    model = Model()
    star(model, (0, 0, 0.0), 0.21, 0.3, '#d8502f', '#ffbe88')
    return model.build('seastar', 20)


def seagrass():
    model = Model()
    dice = random.Random(3)
    for i in range(5):
        a = i * TAU / 5 + 0.3
        foot = Vector((math.cos(a) * 0.05, math.sin(a) * 0.05, 0))
        along = Vector((math.cos(a), math.sin(a) * 0.8, 0))
        across = Vector((-along.y, along.x, 0)).normalized()
        tall = 0.3 + 0.16 * dice.random()
        rows = []
        for t, w in ((0, 0.03), (0.55, 0.05), (1, 0.004)):
            at = foot + along * (0.06 * t + 0.2 * t * t) + Vector((0, 0, tall * t * (1.2 - 0.3 * t)))
            rows.append([at - across * w, at + across * w])
        mesh = grid(rows)
        for face in mesh.polygons:
            if face.normal.dot(Vector((0.1, -0.35, 0.93))) < 0:
                face.flip()
        mesh.update()
        model.add(mesh, lambda at, way, edge: (mix('#0f6e63', '#8fe0b4', smooth(0, 0.42, at.z)), 0), 1, None, mesh.copy(), True)
    return model.build('seagrass', 20)


def domes():
    model = Model()
    for (x, y, r), dark, light, seed in (((-0.16, -0.05, 0.25), '#b52a66', '#ffb3cf', 1), ((0.21, -0.14, 0.18), '#cc5a1c', '#ffcb86', 2), ((0.1, 0.22, 0.15), '#6430ac', '#dcb2ff', 3)):
        def paint(at, way, edge, d=dark, l=light, s=seed):
            fold = 0.5 + 0.5 * math.sin(14 * noise.noise(at * 3.2 + Vector((s, 0, 0))))
            return mix(d, l, 0.1 + 0.55 * max(0, way.z) + 0.35 * fold), 0.12
        model.add(worn(solid(lump((x, y, 0), (r, r, r * 0.8), seed, 0.12)), 0.018, 4, 0.02, 9, seed), paint, 1, lambda at, way: at.z > 0.0)
        ring = grid([[Vector((x + math.cos(k * TAU / 9) * r * w, y + math.sin(k * TAU / 9) * r * w, 0.008 + seed * 0.006)) for k in range(10)] for w in (0.94, 1.34)])
        model.add(ring, lambda at, way, edge: (tone('#c4f4ec'), 0.15), 1, None, ring.copy(), True)
    return model.build('domes', 124)


MODELS = [staghorn, tables, fans, sponges, clam, boulders, pebble, scallop, domes, seagrass, seastar]
carve(MODELS, 'reef', '#d8bb84', 4, 6.8, (1600, 1160))
