import base64
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

OUTPUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'packages', 'client', 'src', 'scene', 'volcano-props.ts')
PICTURE = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else None
TAU = math.tau


def smooth(low, high, value):
    share = min(1, max(0, (value - low) / (high - low)))
    return share * share * (3 - 2 * share)


def tone(value):
    parts = np.array([int(value[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(parts <= 0.04045, parts / 12.92, ((parts + 0.055) / 1.055) ** 2.4)


def mix(first, second, share):
    a, b = (tone(v) if isinstance(v, str) else np.asarray(v) for v in (first, second))
    return a + (b - a) * min(1, max(0, share))


def linked(mesh):
    thing = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.collection.objects.link(thing)
    return thing


def baked(thing):
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(thing.evaluated_get(graph))
    bpy.data.objects.remove(thing)
    return mesh


def solid(points):
    bm = bmesh.new()
    for point in points:
        bm.verts.new(point)
    result = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in set(result['geom_interior'] + result['geom_unused']) if isinstance(v, bmesh.types.BMVert)], context='VERTS')
    mesh = bpy.data.meshes.new('solid')
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def lump(center, size, seed, rough=0.22, count=70):
    dice = random.Random(seed)
    points = []
    for i in range(count):
        up = 1 - (i + 0.5) / count * 2
        around = i * 2.39996
        out = Vector((math.cos(around) * math.sqrt(1 - up * up), math.sin(around) * math.sqrt(1 - up * up), up))
        swell = 1 + rough * noise.noise(out * 1.3 + Vector((seed * 3.1, 0, seed))) + rough * 0.35 * (dice.random() - 0.5)
        points.append(Vector(center) + Vector(a * b for a, b in zip(out * swell, size)))
    return points


def worn(mesh, voxel, rounds, bumps=0.0, scale=5.0, seed=0.0):
    thing = linked(mesh)
    remesh = thing.modifiers.new('remesh', 'REMESH')
    remesh.mode, remesh.voxel_size = 'VOXEL', voxel
    if rounds:
        soft = thing.modifiers.new('soft', 'SMOOTH')
        soft.factor, soft.iterations = 0.5, rounds
    mesh = baked(thing)
    normals = [v.normal.copy() for v in mesh.vertices]
    for vertex, normal in zip(mesh.vertices, normals):
        at = vertex.co * scale + Vector((seed, seed * 1.7, 0))
        vertex.co += normal * bumps * (noise.noise(at) + 0.5 * noise.noise(at * 2.3))
    mesh.update()
    return mesh


def cells(points, seeds, gap):
    whole = solid(points)
    result = []
    for i, seed in enumerate(seeds):
        bm = bmesh.new()
        bm.from_mesh(whole)
        for j, other in enumerate(seeds):
            if i == j or not bm.verts:
                continue
            way = (other - seed).normalized()
            cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(seed + other) / 2 - way * gap / 2, plane_no=way, clear_outer=True)
            rim = [e for e in cut['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
            if rim:
                bmesh.ops.holes_fill(bm, edges=rim, sides=0)
        mesh = bpy.data.meshes.new('cell')
        bm.to_mesh(mesh)
        bm.free()
        if len(mesh.vertices) > 3:
            result.append(mesh)
    return result


def tube(points, sides=6):
    points = [(Vector(p[:3]), p[3]) for p in points]
    verts, faces = [], []
    for i, (at, radius) in enumerate(points):
        way = (points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]).normalized()
        across = way.cross(Vector((0.3, 0.9, 0.1))).normalized()
        up = way.cross(across)
        for k in range(sides):
            verts.append(at + (across * math.cos(k * TAU / sides) + up * math.sin(k * TAU / sides)) * radius)
            if i:
                a, b = (i - 1) * sides + k, (i - 1) * sides + (k + 1) % sides
                faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(len(verts) - sides, len(verts))))
    mesh = bpy.data.meshes.new('tube')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    return mesh


def grid(rows):
    verts = [p for row in rows for p in row]
    wide = len(rows[0])
    faces = [(r * wide + c, r * wide + c + 1, (r + 1) * wide + c + 1, (r + 1) * wide + c) for r in range(len(rows) - 1) for c in range(wide - 1)]
    mesh = bpy.data.meshes.new('grid')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    if sum(p.normal.z for p in mesh.polygons) < 0:
        mesh.flip_normals()
    return mesh


class Model:
    def __init__(self):
        self.parts = []

    def add(self, mesh, paint, share=1.0, keep=None, cage=None):
        self.parts.append((mesh, paint, share, keep, cage))

    def build(self, name, budget):
        verts, faces = [], []
        for mesh, *_ in self.parts:
            base = len(verts)
            verts += [v.co.copy() for v in mesh.vertices]
            faces += [tuple(base + i for i in p.vertices) for p in mesh.polygons]
        verts += [Vector(p) for p in ((-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0))]
        faces.append((len(verts) - 4, len(verts) - 3, len(verts) - 2, len(verts) - 1))
        around = BVHTree.FromPolygons(verts, faces)
        sizes = []
        kept = []
        for mesh, paint, share, keep, cage in self.parts:
            bm = bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < -0.05 or (keep and not keep(f.calc_center_median(), f.normal))], context='FACES')
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
            small = bpy.data.meshes.new('small')
            bm.to_mesh(small)
            area = sum(f.calc_area() for f in bm.faces) * share
            bm.free()
            if cage:
                tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
                for vertex in cage.vertices:
                    vertex.co = tree.find_nearest(vertex.co)[0]
                small = cage
            sizes.append(0 if cage else area ** 0.75)
            kept.append(small)
        spare = budget
        low = [None] * len(kept)
        order = sorted(range(len(kept)), key=lambda i: (sizes[i] > 0, len(kept[i].polygons)))
        pending = sum(sizes)
        for i in order:
            small = kept[i]
            small.calc_loop_triangles()
            now = len(small.loop_triangles)
            goal = max(8, int(spare * sizes[i] / pending)) if sizes[i] else now
            pending -= sizes[i]
            if now > goal:
                thing = linked(small)
                thing.modifiers.new('tri', 'TRIANGULATE')
                less = thing.modifiers.new('less', 'DECIMATE')
                less.ratio, less.use_collapse_triangulate = goal / now, True
                small = baked(thing)
                small.calc_loop_triangles()
            spare -= len(small.loop_triangles)
            low[i] = small
        place, normal, color, index = [], [], [], []
        for small, (mesh, paint, *_) in zip(low, self.parts):
            tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
            hollow = convexity(mesh)
            base = len(place)
            for vertex in small.vertices:
                near, _, face, _ = tree.find_nearest(vertex.co)
                poly = mesh.polygons[face]
                weights = [1 / (1e-5 + (mesh.vertices[i].co - near).length) for i in poly.vertices]
                way = sum((mesh.vertices[i].normal * w for i, w in zip(poly.vertices, weights)), Vector()).normalized()
                edge = sum(hollow[i] * w for i, w in zip(poly.vertices, weights)) / sum(weights)
                tint, glow = paint(vertex.co, way, edge)
                tint = np.asarray(tint, float) * (1 if glow > 0.3 else 0.14 + 0.86 * openness(around, vertex.co, way))
                place.append(tuple(vertex.co))
                normal.append(tuple(way))
                color.append((*np.clip(tint, 0, 1), glow))
            index += [tuple(base + i for i in t.vertices) for t in small.loop_triangles]
        return {'name': name, 'place': np.array(place), 'normal': np.array(normal), 'color': np.array(color), 'index': np.array(index)}


def convexity(mesh):
    total = [Vector() for _ in mesh.vertices]
    count = [0] * len(mesh.vertices)
    for edge in mesh.edges:
        a, b = edge.vertices
        total[a] += mesh.vertices[b].co
        total[b] += mesh.vertices[a].co
        count[a] += 1
        count[b] += 1
    length = sum((mesh.vertices[e.vertices[0]].co - mesh.vertices[e.vertices[1]].co).length for e in mesh.edges) / max(1, len(mesh.edges))
    raw = [(v.co - t / max(1, c)).dot(v.normal) / length for v, t, c in zip(mesh.vertices, total, count)]
    for _ in range(3):
        added = [0.0] * len(raw)
        for edge in mesh.edges:
            a, b = edge.vertices
            added[a] += raw[b]
            added[b] += raw[a]
        raw = [(r + s) / (1 + c) for r, s, c in zip(raw, added, count)]
    return raw


RAYS = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - u * u), math.sin(i * 2.39996) * math.sqrt(1 - u * u), u)) for i in range(40) for u in [1 - (i + 0.5) / 40]]


def openness(tree, at, way):
    turn = Vector((0, 0, 1)).rotation_difference(way)
    start = at + way * 0.02
    free = 0
    for ray in RAYS:
        hit = tree.ray_cast(start, turn @ ray, 0.7)
        free += 1 if hit[0] is None else smooth(0, 0.7, hit[3]) * 0.8
    return free / len(RAYS)


def stone(dark, light, dust, heat=None, dusted=0.55, seed=0.0, tall=0.9):
    def paint(at, way, edge):
        spots = 0.5 + 0.5 * noise.noise(at * 4.2 + Vector((seed, 0, 0)))
        tint = mix(dark, light, -0.1 + 0.42 * max(0, way.z) ** 1.5 + 0.34 * spots + 0.2 * smooth(0, tall, at.z) + 0.12 * max(0, -way.x) + 3 * max(0, edge))
        tint = mix(tint, dust, dusted * smooth(0.6, 0.95, way.z) * smooth(0.42, 0.62, 0.5 + 0.5 * noise.noise(at * 2.6 + Vector((9, seed, 2)))))
        warm = heat(at) if heat else 0
        return mix(tint, '#e8440f', warm * 0.85), 0.75 * warm if warm > 0.35 else 0
    return paint


DARK, LIGHT, DUST = '#110e13', '#6a6168', '#958c8a'


def lava_rock():
    model = Model()
    size = (0.62, 0.58, 0.5)
    points = lump((0, 0, 0.26), size, 5, 0.3, 90)
    dice = random.Random(12)
    seeds = []
    while len(seeds) < 11:
        way = Vector((dice.gauss(0, 1), dice.gauss(0, 1), dice.gauss(0.35, 0.8))).normalized()
        at = Vector((way.x * size[0], way.y * size[1], 0.26 + way.z * size[2])) * 0.86
        if at.z > -0.05 and all((at - other).length > 0.36 for other in seeds):
            seeds.append(at)
    middle = Vector((0, 0, 0.24))
    inner = lambda at: (Vector((at.x / 0.5, at.y / 0.47, (at.z - 0.24) / 0.41))).length
    heat = lambda at: smooth(1.1, 0.98, inner(at))
    for i, cell in enumerate(cells(points, seeds, 0.05)):
        model.add(worn(cell, 0.02, 5, 0.022, 6, i), stone(DARK, LIGHT, DUST, heat, 0.6, i), 1, lambda at, way: inner(at) > 0.93)
    core = worn(solid(lump((0, 0, 0.24), (0.5, 0.47, 0.41), 3, 0.05)), 0.04, 2)
    model.add(core, lambda at, way, edge: (mix('#ffb13d', '#e2430f', smooth(0.05, 0.62, at.z)), 1), 0.35)
    for at, wide, seed in (((0.76, -0.24, 0.05), 0.13, 7), ((-0.66, -0.42, 0.03), 0.1, 8)):
        model.add(worn(solid(lump(at, (wide, wide * 0.9, wide * 0.7), seed, 0.4)), 0.02, 3, 0.01, 8, seed), stone(DARK, LIGHT, DUST, None, 0.4, seed))
    return model.build('lavaRock', 440)


def prism(sections):
    sides = len(sections[0])
    verts = [p for ring in sections for p in ring]
    faces = [((r - 1) * sides + k, (r - 1) * sides + (k + 1) % sides, r * sides + (k + 1) % sides, r * sides + k) for r in range(1, len(sections)) for k in range(sides)]
    faces.append(tuple(range(len(verts) - sides, len(verts))))
    mesh = bpy.data.meshes.new('prism')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    return mesh


def pillars(name, spec, budget, rubble=0, joints=0):
    model = Model()
    for i, (x, y, tall, radius) in enumerate(spec):
        dice = random.Random(i + 31)
        sides = dice.choice((5, 6, 6, 7))
        ring = [(k + 0.6 * (dice.random() - 0.5)) * TAU / sides for k in range(sides)]
        lean = Vector((x, y, 0)) * 0.16 * tall
        tilt = Vector((dice.random() - 0.5, -0.12 - 0.25 * dice.random())) * 0.7
        points = []
        for a in ring:
            out = Vector((math.cos(a), math.sin(a), 0)) * radius
            points.append(Vector((x, y, -0.12)) + out * 1.12)
            points.append(Vector((x, y, tall + out.x * tilt.x + out.y * tilt.y)) + lean + out * 0.94)
        body = worn(solid(points), 0.018, 2, 0.012, 5, i * 2.1)
        for vertex in body.vertices:
            groove = math.exp(-((((vertex.co.z + 0.13 * i) % 0.42) - 0.21) / 0.02) ** 2)
            middle = Vector((x, y, vertex.co.z)) + lean * smooth(0, tall, vertex.co.z)
            if vertex.co.z < tall - 0.08:
                vertex.co += (middle - vertex.co) * 0.07 * groove
        body.update()
        def ring_at(share, wide):
            return [Vector((x, y, -0.05 + (tall + 0.05) * share)) + lean * share + Vector((math.cos(a), math.sin(a), 0)) * radius * wide + Vector((0, 0, (math.cos(a) * tilt.x + math.sin(a) * tilt.y) * radius * share)) for a in ring]
        rim = 0.05 / tall
        middle = [ring_at(0.55, 0.97)] if joints else []
        cage = prism([ring_at(0, 1.1), *middle, ring_at(1 - rim, 0.96), ring_at(1, 0.74)])
        model.add(body, stone(DARK, LIGHT, DUST, None, 0.8, i * 1.9, tall), 1, None, cage)
    for i in range(rubble):
        a = i * 2.2 + 0.6
        wide = 0.12 + 0.03 * (i % 3)
        model.add(worn(solid(lump((math.sin(a) * 0.62, -math.cos(a) * 0.54, 0.03), (wide, wide * 0.85, wide * 0.7), i + 60, 0.4)), 0.022, 3, 0.01, 8, i), stone(DARK, LIGHT, DUST, None, 0.4, i))
    return model.build(name, budget)


def causeway():
    return pillars('causeway', [(0, 0.16, 1.05, 0.21), (0.34, 0.08, 0.78, 0.19), (-0.34, 0.1, 0.62, 0.2), (0.17, -0.2, 0.54, 0.19), (-0.18, -0.22, 0.36, 0.19), (0.5, -0.24, 0.24, 0.17)], 330, 3, 1)


def organ():
    return pillars('organ', [(0, 0, 1.85, 0.22), (0.36, -0.06, 1.35, 0.21), (-0.36, -0.04, 1.55, 0.21), (0.17, -0.34, 0.85, 0.2), (-0.2, -0.36, 0.58, 0.2)], 200)


def boulder():
    model = Model()
    for i, (at, size) in enumerate([((-0.1, 0.06, 0.12), (0.36, 0.31, 0.3)), ((0.3, -0.12, 0.05), (0.21, 0.19, 0.18)), ((-0.2, -0.3, 0.02), (0.13, 0.12, 0.1))]):
        model.add(worn(solid(lump(at, size, 21 + i, 0.5)), 0.022, 4, 0.018, 4, 3 + i), stone(DARK, LIGHT, DUST, None, 0.9, 4 + i, 0.4))
    return model.build('boulder', 120)


def shards():
    model = Model()
    for i, (x, y, tall, lean, turn) in enumerate([(0, 0, 0.92, 0.08, 0.3), (0.17, -0.1, 0.62, 0.5, 0.2), (-0.19, -0.06, 0.56, 0.5, 2.7), (0.05, -0.2, 0.42, 0.6, 4.9), (-0.05, 0.14, 0.5, 0.55, 1.6)]):
        dice = random.Random(i + 80)
        points = [Vector((0.02, 0, tall))]
        for k in range(5):
            a = (k + 0.5 * dice.random()) * TAU / 5
            points += [Vector((math.cos(a) * tall * 0.13, math.sin(a) * tall * 0.09, -0.2)), Vector((math.cos(a) * tall * 0.19, math.sin(a) * tall * 0.12, tall * (0.42 + 0.2 * dice.random())))]
        move = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(lean, 4, 'Y')
        body = worn(solid([move @ p for p in points]), 0.016, 1)
        model.add(body, lambda at, way, edge, tall=tall: (mix('#0f0c14', '#766e96', -0.02 + 0.5 * max(0, way.x * 0.6 - way.y * 0.4 + way.z * 0.4) + 3.2 * max(0, edge) + 0.12 * smooth(0, tall, at.z)), 0))
    return model.build('shards', 90)


def vent():
    model = Model()
    def height(angle, away):
        wobble = 1 + 0.12 * noise.noise(Vector((math.cos(angle) * 1.6, math.sin(angle) * 1.6, 3)))
        r = away / wobble
        cone = 0.4 * (1 - smooth(0.17, 0.66, r) ** 0.8) - 0.03
        ridges = 0.035 * math.sin(angle * 7 + 2 * noise.noise(Vector((angle, 0, 1)))) * smooth(0.2, 0.4, r) * smooth(0.7, 0.5, r)
        return cone + ridges - 0.16 * smooth(0.2, 0.12, r)
    rows = [[Vector((math.cos(a) * r, math.sin(a) * r, height(a, r))) for a in [k * TAU / 72 for k in range(73)]] for r in [0.05 + 0.65 * j / 26 for j in range(27)]]
    heat = lambda at: smooth(0.2, 0.15, math.hypot(at.x, at.y))
    cone = grid([[Vector((math.cos(a) * r, math.sin(a) * r, height(a, r))) for a in [k * TAU / 21 for k in range(22)]] for r in (0.12, 0.19, 0.3, 0.45, 0.7)])
    model.add(grid(rows), stone(DARK, LIGHT, DUST, heat, 0.35, 2, 0.4), 1, None, cone)
    slope = BVHTree.FromPolygons([v.co.copy() for v in cone.vertices], [p.vertices for p in cone.polygons])
    model.add(grid([[Vector((math.cos(a) * r, math.sin(a) * r, 0.25)) for a in [k * TAU / 12 for k in range(13)]] for r in (0.0005, 0.1, 0.18)]), lambda at, way, edge: (mix('#ffe07a', '#ff6a1c', math.hypot(at.x, at.y) / 0.16), 1), 0.4)
    for turn, reach in ((-1.1, 0.6), (-2.5, 0.52), (0.5, 0.5)):
        rows = []
        for j in range(8):
            t = j / 7
            r = 0.13 + (reach - 0.13) * t
            a = turn + 0.22 * math.sin(t * 5 + turn)
            half = 0.05 * (1 - 0.55 * t) * (1 + 0.25 * math.sin(t * 11))
            side = half / r
            spots = [(math.cos(a + s * side) * r, math.sin(a + s * side) * r) for s in (-1, 0, 1)]
            rows.append([Vector((x, y, slope.ray_cast(Vector((x, y, 2)), Vector((0, 0, -1)))[0].z + (0.03 if k == 1 else 0.012))) for k, (x, y) in enumerate(spots)])
        flow = grid(rows)
        model.add(flow, lambda at, way, edge: (mix('#ffc04a', '#d8380e', smooth(0.15, 0.55, math.hypot(at.x, at.y))), 1), 1, None, flow.copy())
    for i, (x, y, wide) in enumerate([(0.56, -0.2, 0.15), (-0.55, -0.14, 0.17), (-0.36, -0.5, 0.12), (0.3, 0.5, 0.14)]):
        model.add(worn(solid(lump((x, y, 0.04), (wide, wide * 0.85, wide * 0.8), i + 90, 0.4)), 0.022, 3, 0.012, 7, i), stone(DARK, LIGHT, DUST, None, 0.5, i, 0.3))
    return model.build('vent', 330)


def fissure():
    model = Model()
    cracks = [
        [(-1.15, -0.2, 0.0), (-0.86, -0.02, 0.05), (-0.62, -0.1, 0.07), (-0.34, 0.1, 0.1), (-0.1, 0.0, 0.12), (0.12, 0.13, 0.12), (0.36, -0.06, 0.1), (0.62, 0.06, 0.08), (0.84, -0.1, 0.05), (1.15, 0.04, 0.0)],
        [(-0.34, 0.08, 0.07), (-0.24, 0.26, 0.045), (-0.34, 0.42, 0.0)],
        [(0.36, -0.04, 0.07), (0.32, -0.22, 0.045), (0.44, -0.38, 0.0)],
    ]
    dice = random.Random(5)
    rim = [(math.cos(k * TAU / 18), math.sin(k * TAU / 18), 0.85 + 0.35 * dice.random()) for k in range(18)]
    rim.append(rim[0])
    scorch = grid([[Vector((x * wide * (1 + (far - 1) * loose), y * deep * (1 + (far - 1) * loose), 0.012)) for x, y, far in rim] for wide, deep, loose in ((0.0005, 0.0005, 0), (0.86, 0.2, 0.5), (1.24, 0.5, 1))])
    model.add(scorch, lambda at, way, edge: (mix('#0b080a', '#20222b', smooth(0.75, 1.0, math.hypot(at.x / 1.1, at.y / 0.42))), 0), 1, None, scorch.copy())
    for c, crack in enumerate(cracks):
        path = [(Vector(p[:2]), p[2] * 0.8) for p in crack]
        sides = []
        for i, (at, half) in enumerate(path):
            way = (path[min(i + 1, len(path) - 1)][0] - path[max(i - 1, 0)][0]).normalized()
            sides.append((at, Vector((-way.y, way.x)), half))
        model.add(grid([[(at + across * s * (half + 0.02)).to_3d() + Vector((0, 0, 0.022 + (0.008 if s == 0 else 0))) for s in (-1, -0.45, 0, 0.45, 1)] for at, across, half in sides]),
                  lambda at, way, edge: (mix('#d8380c', '#ffb044', smooth(0.022, 0.03, at.z)), 1), 0.2)
        for s in (-1, 1):
            for i in range(len(sides) - 1):
                dice = random.Random(c * 100 + i * 7 + s)
                (a, across, wa), (b, bcross, wb) = sides[i], sides[i + 1]
                start, end = a.lerp(b, 0.05), a.lerp(b, 0.95)
                outer = 0.05 + 0.14 * dice.random() ** 1.6
                rise = 0.03 + 0.035 * dice.random()
                if dice.random() < 0.3:
                    continue
                ring = [start + across * s * (wa + 0.004), end + bcross * s * (wb + 0.004), end + bcross * s * (wb + outer * 0.8), (start + end) / 2 + (across + bcross) * 0.5 * s * ((wa + wb) / 2 + outer * 1.25), start + across * s * (wa + outer * 0.8)]
                points = [p.to_3d() + Vector((0, 0, z * (1 if k < 2 else 0.55) if z > 0 else z)) for k, p in enumerate(ring) for z in (-0.06, rise)]
                model.add(worn(solid(points), 0.014, 2, 0.008, 8, i + c), stone('#0d0a0f', '#39333a', '#4d464a', None, 0.4, i + c * 3, 0.2))
    return model.build('fissure', 420)


def spring():
    model = Model()
    model.add(grid([[Vector((math.cos(a) * r, math.sin(a) * r, 0.09)) for a in [k * TAU / 16 for k in range(17)]] for r in (0.0005, 0.3, 0.62)]), lambda at, way, edge: (mix('#d6fff4', '#1f9fa6', smooth(0.05, 0.6, math.hypot(at.x - 0.1, at.y + 0.1))), 0.55), 0.3)
    for i in range(10):
        a = i / 10 * TAU + 0.2
        size = 0.17 + ((i * 5) % 4) * 0.028
        model.add(worn(solid(lump((math.sin(a) * 0.68, -math.cos(a) * 0.68, 0.05), (size * 1.12, size, size * 0.85), i + 2, 0.35)), 0.025, 4, 0.014, 5, i), stone('#262228', '#8a8386', '#b5adab', None, 0.6, i, 0.25))
    bamboo = lambda at, way, edge: (mix('#8c7436', '#d8c274', 0.5 + 0.5 * way.z), 0)
    model.add(tube([(-0.62, 0.5, 0, 0.05), (-0.6, 0.48, 0.62, 0.05)], 7), bamboo)
    model.add(tube([(-0.7, 0.56, 0.6, 0.045), (-0.2, 0.14, 0.42, 0.045)], 7), bamboo)
    model.add(tube([(-0.2, 0.14, 0.42, 0.03), (-0.15, 0.1, 0.09, 0.045)], 5), lambda at, way, edge: (tone('#c6fff4'), 0.8))
    return model.build('spring', 330)


MODELS = [lava_rock, causeway, organ, boulder, vent, fissure, shards, spring]


def shown(data, at, scale=1.0):
    mesh = bpy.data.meshes.new(data['name'])
    mesh.from_pydata([Vector(p) for p in data['place']], [], [tuple(int(i) for i in t) for t in data['index']])
    paint = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    paint.data.foreach_set('color', data['color'].astype('f').ravel())
    mesh.shade_smooth()
    mesh.normals_split_custom_set_from_vertices([Vector(n) for n in data['normal']])
    look = bpy.data.materials.get('prop')
    if not look:
        look = bpy.data.materials.new('prop')
        look.use_nodes = True
        tree = look.node_tree
        tree.nodes.clear()
        tint = tree.nodes.new('ShaderNodeVertexColor')
        tint.layer_name = 'Col'
        flat, bright, blend, out = (tree.nodes.new(kind) for kind in ('ShaderNodeBsdfDiffuse', 'ShaderNodeEmission', 'ShaderNodeMixShader', 'ShaderNodeOutputMaterial'))
        bright.inputs['Strength'].default_value = 1.15
        for node in (flat, bright):
            tree.links.new(tint.outputs['Color'], node.inputs['Color'])
        tree.links.new(tint.outputs['Alpha'], blend.inputs[0])
        tree.links.new(flat.outputs[0], blend.inputs[1])
        tree.links.new(bright.outputs[0], blend.inputs[2])
        tree.links.new(blend.outputs[0], out.inputs[0])
    mesh.materials.append(look)
    thing = linked(mesh)
    thing.location, thing.scale = at, (scale,) * 3
    return thing


def stage(wide, high, span):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising = 48, True
    scene.render.resolution_x, scene.render.resolution_y = wide, high
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.6, 0.7, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.5
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.color, sun.data.angle = 3.4, (1, 0.92, 0.84), 0.05
    sun.rotation_euler = (0.75, 0.25, -0.6)
    scene.collection.objects.link(sun)
    ground = bpy.data.meshes.new('ground')
    ground.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
    earth = bpy.data.materials.new('earth')
    earth.use_nodes = True
    earth.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*tone('#24262f'), 1)
    earth.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
    ground.materials.append(earth)
    linked(ground)
    eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    eye.data.type, eye.data.ortho_scale = 'ORTHO', span
    slope = 1.0
    eye.location = Vector((0, -math.cos(slope), math.sin(slope))) * 20
    eye.rotation_euler = (math.pi / 2 - slope, 0, 0)
    scene.collection.objects.link(eye)
    scene.camera = eye


def packed(data):
    span = float(np.abs(data['place']).max())
    flip = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    text = lambda a, kind: base64.b64encode(a.astype(kind).tobytes()).decode()
    linear = data['color'][:, :3]
    shade = np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)
    return {
        'span': round(span, 4),
        'place': text(np.round(flip(data['place']) / span * 32767), '<i2'),
        'normal': text(np.round(flip(data['normal']) * 127), 'i1'),
        'color': text(np.round(np.concatenate([shade, data['color'][:, 3:]], 1) * 255), 'u1'),
        'index': text(data['index'], '<u2'),
    }


bpy.ops.wm.read_factory_settings(use_empty=True)
made = {}
for build in MODELS:
    data = build()
    made[data['name']] = data
    print(data['name'], len(data['index']), 'triangles', flush=True)
for thing in list(bpy.data.objects):
    bpy.data.objects.remove(thing)
with open(OUTPUT, 'w', encoding='utf-8', newline='\n') as file:
    file.write("import type { Carving } from './props.ts';\n\nexport const volcanoProps = {\n")
    for name, data in made.items():
        file.write(f'  {name}: {{\n')
        for key, value in packed(data).items():
            file.write(f'    {key}: {value!r},\n')
        file.write('  },\n')
    file.write('} satisfies Record<string, Carving>;\n')
if PICTURE:
    stage(1600, 900, 8.4)
    for i, data in enumerate(made.values()):
        x, y = -3.0 + (i % 4) * 2.05, 1.05 - (i // 4) * 2.5
        shown(data, (x, y, 0))
    bpy.context.scene.render.filepath = os.path.abspath(PICTURE)
    bpy.ops.render.render(write_still=True)
