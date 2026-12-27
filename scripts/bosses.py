import math
import os
import random
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

from carving import TAU, grid, mix, smooth, solid, worn
from painting import Painted, saved, seen, textured

GOLD, BRASS = ('#8a5212', '#ffd765'), ('#6e4316', '#e9b04c')
LEATHER, WOOD = ('#2f1c14', '#8f5f3e'), ('#38231a', '#96683f')
IRON, STEEL = ('#1d1f29', '#6b7080'), ('#717c8e', '#f4f8ff')
BONE = ('#8d7550', '#fff3d6')
BUDGET = 3440
MADE_OF = {GOLD: 'gold', BRASS: 'gold', LEATHER: 'leather', WOOD: 'wood', IRON: 'steel', STEEL: 'steel', BONE: 'bone'}


def G(x, y, z):
    return Vector((x, -z, y))


def lerp(low, high, share):
    return low + (high - low) * share


def spline(points, count):
    result = []
    for step in range(count):
        place = step / (count - 1) * (len(points) - 1)
        i = min(int(place), len(points) - 2)
        q = place - i
        a, b, c, d = (points[min(max(i + k, 0), len(points) - 1)] for k in (-1, 0, 1, 2))
        result.append(tuple((2 * f + (g - e) * q + (2 * e - 5 * f + 4 * g - h) * q * q + (3 * f - e - 3 * g + h) * q**3) / 2 for e, f, g, h in zip(a, b, c, d)))
    return result


def meshed(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    return mesh


def outward(mesh):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return mesh


def facing(mesh, middle):
    if sum((p.center - middle).dot(p.normal) * p.area for p in mesh.polygons) < 0:
        mesh.flip_normals()
    return mesh


def joined(meshes):
    verts, faces = [], []
    for mesh in meshes:
        base = len(verts)
        verts += [v.co.copy() for v in mesh.vertices]
        faces += [tuple(base + i for i in p.vertices) for p in mesh.polygons]
    return meshed('joined', verts, faces)


def moved(mesh, matrix):
    mesh.transform(matrix)
    mesh.update()
    return mesh


def placed(mesh, at, turn=(0, 0, 0)):
    x, y, z = turn
    return moved(mesh, Matrix.Translation(G(*at)) @ Matrix.Rotation(y, 4, 'Z') @ Matrix.Rotation(x, 4, 'X') @ Matrix.Rotation(-z, 4, 'Y'))


def faceted(mesh):
    verts, faces = [], []
    for p in mesh.polygons:
        base = len(verts)
        verts += [mesh.vertices[i].co.lerp(p.center, 0.012) for i in p.vertices]
        faces.append(tuple(range(base, len(verts))))
    return meshed('faceted', verts, faces)


def globe(at, radius, count=60):
    points = []
    for i in range(count):
        up = 1 - (i + 0.5) / count * 2
        away = math.sqrt(1 - up * up)
        points.append(at + Vector((math.cos(i * 2.39996) * away, math.sin(i * 2.39996) * away, up)) * radius)
    return points


def pill(a, b, count=50):
    return solid(globe(G(*a[:3]), a[3], count) + globe(G(*b[:3]), b[3], count))


def pills(points):
    return [pill(a, b) for a, b in zip(points, points[1:])]


def orb(at, size, sides=10, rings=7, turn=(0, 0, 0)):
    verts, faces = [G(0, size[1], 0)], []
    for r in range(1, rings):
        lean = r / rings * math.pi
        verts += [G(math.sin(k * TAU / sides) * math.sin(lean) * size[0], math.cos(lean) * size[1], math.cos(k * TAU / sides) * math.sin(lean) * size[2]) for k in range(sides)]
    verts.append(G(0, -size[1], 0))
    faces += [(0, 1 + k, 1 + (k + 1) % sides) for k in range(sides)]
    for r in range(rings - 2):
        faces += [(1 + r * sides + k, 1 + (r + 1) * sides + k, 1 + (r + 1) * sides + (k + 1) % sides, 1 + r * sides + (k + 1) % sides) for k in range(sides)]
    last = len(verts) - 1
    faces += [(last, last - sides + (k + 1) % sides, last - sides + k) for k in range(sides)]
    return placed(outward(meshed('orb', verts, faces)), at, turn)


def lathe(profile, sides, at=(0, 0, 0), turn=(0, 0, 0), capped=True, start=0.0):
    verts = [G(math.sin(k * TAU / sides + start) * r, y, math.cos(k * TAU / sides + start) * r) for y, r in profile for k in range(sides)]
    faces = [((r - 1) * sides + k, (r - 1) * sides + (k + 1) % sides, r * sides + (k + 1) % sides, r * sides + k) for r in range(1, len(profile)) for k in range(sides)]
    if capped:
        faces += [tuple(range(sides)), tuple(range(len(verts) - sides, len(verts)))]
    return placed(outward(meshed('lathe', verts, faces)), at, turn)


def ring(at, wide, deep, thick, count=18, sides=3, turn=(0, 0, 0), tall=None):
    verts, faces = [], []
    for i in range(count):
        a = i * TAU / count
        for k in range(sides):
            b = k * TAU / sides + math.pi / sides
            out = math.cos(b) * thick
            verts.append(G(math.sin(a) * (wide + out), math.sin(b) * (tall or thick), math.cos(a) * (deep + out)))
            faces.append((i * sides + k, i * sides + (k + 1) % sides, (i + 1) % count * sides + (k + 1) % sides, (i + 1) % count * sides + k))
    return placed(outward(meshed('ring', verts, faces)), at, turn)


def stalk(points, sides=6, steps=None, flat=1.0, across=None):
    path = spline(points, steps or len(points) * 2)
    spots = [G(*p[:3]) for p in path]
    verts, faces = [], []
    side = None
    for i, (at, (*_, radius)) in enumerate(zip(spots, path)):
        way = (spots[min(i + 1, len(spots) - 1)] - spots[max(i - 1, 0)]).normalized()
        side = side or (G(*across) if across else way.orthogonal())
        side = (side - way * side.dot(way)).normalized()
        up = way.cross(side)
        verts += [at + (side * math.cos(k * TAU / sides) + up * math.sin(k * TAU / sides) * flat) * max(radius, 0.004) for k in range(sides)]
        if i:
            faces += [((i - 1) * sides + k, (i - 1) * sides + (k + 1) % sides, i * sides + (k + 1) % sides, i * sides + k) for k in range(sides)]
    faces += [tuple(range(sides)), tuple(range(len(verts) - sides, len(verts)))]
    return outward(meshed('stalk', verts, faces))


def spike(root, tip, width, bend=(0, 0, 0), flat=0.5, across=None, sides=4):
    middle = tuple(lerp(a, b, 0.5) + c for a, b, c in zip(root, tip, bend))
    return stalk([(*root, width * 0.8), (*middle, width), (*tip, 0.006)], sides, 3, flat, across)


def crate(at, half, soft=0.02, turn=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    for v in bm.verts:
        v.co = Vector((v.co.x * half[0], v.co.y * half[2], v.co.z * half[1]))
    if soft:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=soft, segments=1, affect='EDGES', profile=0.5)
    mesh = bpy.data.meshes.new('crate')
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return placed(mesh, at, turn)


def dough(meshes, voxel=0.022, rounds=3, bumps=0.0, scale=6.0):
    return worn(joined(meshes), voxel, rounds, bumps, scale)


def exact(model, mesh, paint, open=False):
    mesh.calc_loop_triangles()
    model.exact = getattr(model, 'exact', 0) + len(mesh.loop_triangles)
    model.add(mesh, paint, 1, None, mesh.copy(), open)


def cloth(dark, light, ends=None, seed=0.0, kind='cloth', **more):
    def paint(at, way, edge):
        weave = noise.noise(at * 3.1 + Vector((seed, 0, 3)))
        shine = 0.24 + 0.34 * max(0, way.z) + 0.14 * max(0, -way.x) + 0.16 * smooth(0, 1.9, at.z) + 0.16 * weave + 4.5 * edge
        tint = mix(dark, light, shine)
        if ends:
            tint = mix(tint, ends[0], ends[3] * smooth(ends[1], ends[2], at.z + 0.05 * weave))
        return tint, 0
    return seen(paint, kind, **more)


def metal(pair, glint=0.0):
    def paint(at, way, edge):
        bright = 0.18 + 0.55 * smooth(-0.2, 0.95, way.z * 0.8 - way.y * 0.3 - way.x * 0.35) + 2.6 * max(0, edge) + 0.1 * noise.noise(at * 5)
        return mix(*pair, bright + glint), 0
    return seen(paint, MADE_OF.get(pair, 'rope'))


def skin(pair, blush=None, **more):
    def paint(at, way, edge):
        tint = mix(*pair, 0.3 + 0.42 * max(0, way.z) + 0.12 * max(0, -way.x) + 3.4 * edge)
        if blush:
            tint = mix(tint, blush[0], 0.6 * smooth(blush[2], 0, (at - G(*blush[1])).length))
        return tint, 0
    return seen(paint, 'skin', **more)


def light(color, core=None, middle=None, reach=1.0, kind='brew'):
    def paint(at, way, edge):
        near = smooth(reach, 0, (at - G(*middle)).length) if middle else 0.6 * max(0, way.z) + 0.2
        return mix(color, core or '#ffffff', near), 1
    return seen(paint, kind)


def plain(color, glow=0):
    return lambda at, way, edge: (mix(color, '#ffffff', 0.12 * max(0, way.z)), glow)


class Robe:
    def __init__(self, rows, folds=11, depth=0.08, waist=0.9, seed=0.0, crisp=1.0):
        self.rows, self.folds, self.depth, self.waist, self.seed, self.crisp = rows, folds, depth, waist, seed, crisp

    def sizes(self, y):
        rows = self.rows
        i = next((i for i in range(len(rows) - 2) if y <= rows[i + 1][0]), len(rows) - 2)
        q = (y - rows[i][0]) / (rows[i + 1][0] - rows[i][0])
        q = lerp(q, q * q * (3 - 2 * q), 0.4)
        return [lerp(a, b, q) for a, b in zip(rows[i][1:], rows[i + 1][1:])]

    def at(self, angle, y, lift=0.0):
        wide, deep, middle = self.sizes(y)
        wave = math.cos(self.folds * angle + self.seed + 0.7 * math.sin(2 * angle + self.seed) + 0.5 * y)
        wave = math.copysign(abs(wave) ** self.crisp, wave)
        swell = 1 + self.depth * smooth(self.waist, self.rows[0][0], y) * wave
        return G(math.sin(angle) * (wide * swell + lift), y, middle + math.cos(angle) * (deep * swell + lift))

    def sheet(self, low, high, lift=0.0, start=-math.pi, end=math.pi, across=132, up=22, edge=None):
        rows = []
        for r in range(up + 1):
            line = []
            for c in range(across + 1):
                a = lerp(start, end, c / across)
                y = lerp(low + (edge(a) if edge else 0), high, r / up)
                line.append(self.at(a, y, lift))
            rows.append(line)
        mesh = facing(grid(rows), G(0, (low + high) / 2, self.sizes((low + high) / 2)[2]))
        mesh.name = 'robe'
        return mesh


def fist(model, at, paint, grip=(0, 1, 0), size=0.13, side=1):
    x, y, z = at
    along = G(*grip).normalized()
    out = Vector((0, -1, 0)) if abs(along.y) < 0.8 else Vector((0, 0, 1))
    out = (out - along * out.dot(along)).normalized()
    across = along.cross(out)
    middle = G(x, y, z)
    parts = [solid(globe(middle, size * 0.86, 40))]
    for k in range(4):
        root = middle + along * size * (k - 1.5) * 0.56 + out * size * 0.56
        parts.append(solid(globe(root - across * size * 0.5, size * 0.33, 16) + globe(root + across * size * 0.5, size * 0.33, 16)))
    parts.append(solid(globe(middle + along * size * 0.9 - across * side * size * 0.3, size * 0.3, 16) + globe(middle + along * size * 0.7 + out * size * 0.8, size * 0.27, 16)))
    model.add(dough(parts, size * 0.11, 1), paint, 1.5)


def sleeve(model, points, paint):
    model.add(dough(pills(points), 0.026, 4, 0.018, 7), paint, 0.9)


def tufts(model, count, spot, paint):
    exact(model, joined([spike(*spot(i / count * TAU, i), sides=3) for i in range(count)]), paint)


def hair(root, tips, width, voxel=0.02):
    parts = []
    for tip, bend in tips:
        middle = [lerp(a, b, 0.45) + c for a, b, c in zip(root, tip, bend)]
        start = [lerp(a, b, 0.12) for a, b in zip(root, tip)]
        parts += pills([(*start, width), (*middle, width * 0.82), (*[lerp(a, b, 0.75) + c * 0.6 for a, b, c in zip(root, tip, bend)], width * 0.5), (*tip, width * 0.14)])
    mesh = dough(parts, voxel, 1)
    mesh.name = 'beard'
    return mesh


def whiskers(dark, light, low, high):
    def paint(at, way, edge):
        return mix(dark, light, 0.4 + 0.3 * smooth(low, high, at.z) + 0.3 * max(0, way.z) + 6 * edge), 0
    return seen(paint, 'hair')


def flask(model, at, size, dark, light, sides=7, turn=(0, 0, 0)):
    x, y, z = at
    profile = [(-0.95, 0.42), (-0.5, 0.92), (0.15, 1.0), (0.7, 0.62), (1.02, 0.3), (1.3, 0.3)]
    def brew(at_, way, edge):
        up = (at_ - G(*at)).z / size
        return mix(mix(dark, light, smooth(-0.9, 0.8, up) * 0.7 + 0.4 * max(0, -way.x)), '#e6f6f2', 0.8 * smooth(0.75, 1.0, up)), 0.85 if up < 0.95 else 0.2
    exact(model, placed(lathe([(a * size, b * size) for a, b in profile], sides, capped=False), at, turn), seen(brew, 'brew'))
    cork = lathe([(1.2 * size, 0.4 * size), (1.62 * size, 0.36 * size)], 5)
    exact(model, placed(cork, at, turn), metal(WOOD, 0.25))


def huntsman():
    model = Painted()
    robe = Robe([(0.08, 0.84, 0.82, -0.08), (0.5, 0.69, 0.66, -0.04), (0.88, 0.55, 0.5, 0.04), (1.2, 0.56, 0.48, 0.05), (1.5, 0.58, 0.44, 0.03), (1.74, 0.4, 0.34, 0.03)], 11, 0.085, 0.95, 0.4)
    coat = cloth('#0c2b22', '#3f8a66')
    model.add(robe.sheet(0.08, 1.72), cloth('#0c2b22', '#3f8a66', motif='leaves', thread='#d9a93f', size=0.25, span=(0.2, 0.82)), 0.95)
    model.add(robe.sheet(0.06, 0.2, 0.022, up=4), metal(GOLD), 1.3)
    model.add(robe.sheet(0.3, 1.6, 0.03, -0.42, 0.42, 30, 20, lambda a: -0.16 * math.cos(a * 3.4)), cloth('#5e1a16', '#d6533a', motif='hemp', thread='#ffc65c', size=0.2, ink=0.6), 1.1)
    for side in (-1, 1):
        model.add(robe.sheet(0.28, 1.6, 0.045, side * 0.42 - 0.06, side * 0.42 + 0.06, 6, 20), metal(GOLD), 1.6)
    exact(model, ring((0, 0.88, 0.04), 0.58, 0.53, 0.04, 22, 3, tall=0.075), metal(LEATHER, 0.1))
    exact(model, orb((0, 0.88, 0.62), (0.15, 0.14, 0.05), 9, 5), metal(GOLD, 0.1))
    exact(model, orb((0, 0.88, 0.67), (0.07, 0.065, 0.03), 7, 4), light('#e0381e', '#ffb067'))

    def fur(at, way, edge):
        out = math.hypot(at.x, at.y)
        return mix(mix('#5b3a22', '#c99a62', smooth(0.44, 0.7, out)), '#fff0cf', smooth(0.66, 0.86, out) * 0.85), 0
    def lower(a, i):
        s, c = math.sin(a), math.cos(a)
        long = 0.86 + 0.05 * (i % 3)
        return (s * 0.5, 1.68, c * 0.38 + 0.03), (s * long, 1.36 + 0.05 * (i % 2), c * long * 0.84 + 0.02), 0.135, (s * 0.06, 0.12, c * 0.06), 0.42, (c, 0, -s)
    def upper(a, i):
        s, c = math.sin(a + 0.16), math.cos(a + 0.16)
        return (s * 0.3, 1.8, c * 0.24 + 0.03), (s * 0.68, 1.62 + 0.04 * (i % 2), c * 0.56 + 0.03), 0.125, (s * 0.06, 0.12, c * 0.05), 0.42, (c, 0, -s)
    seen(fur, 'fur')
    tufts(model, 17, lower, fur)
    tufts(model, 13, upper, fur)

    for side in (-1, 1):
        sleeve(model, [(side * 0.6, 1.52, 0.03, 0.18), (side * 0.72, 1.28, 0.1, 0.155), (side * 0.78, 1.08, 0.24, 0.165)], coat)
        exact(model, placed(ring((0, 0, 0), 0.15, 0.15, 0.035, 10, 3, tall=0.06), (side * 0.785, 1.07, 0.25), (-0.6, 0, 0)), metal(GOLD))
        fist(model, (side * 0.8, 0.98, 0.33), metal(LEATHER, 0.12), size=0.125, side=side)
        exact(model, orb((side * 0.24, 0.1, 0.22), (0.15, 0.13, 0.26), 8, 5), metal(LEATHER, -0.1))

    face = skin(('#8c4d33', '#f0b98d'))
    model.add(dough([orb((0, 1.95, 0.14), (0.24, 0.25, 0.24), 14, 10), orb((0, 1.95, 0.4), (0.065, 0.075, 0.09))], 0.02, 2), face, 0.7)
    beard = [((x * 0.34, 1.34 + abs(x) * 0.42, 0.66 - abs(x) * 0.2), (x * 0.1, 0.02, 0.1)) for x in (-1, -0.5, 0, 0.5, 1)]
    model.add(hair((0, 1.9, 0.3), beard, 0.095), whiskers('#5a2208', '#e98a34', 1.3, 1.95), 1.3)

    def ivory(at, way, edge):
        tint = mix(*BONE, 0.42 + 0.42 * max(0, way.z) + 3.4 * edge + 0.14 * noise.noise(at * 7))
        for x in (-1, 1):
            tint = mix(tint, '#2b160f', smooth(0.115, 0.06, (at - G(x * 0.165, 2.2, 0.37)).length))
            tint = mix(tint, '#3a2015', smooth(0.06, 0.02, (at - G(x * 0.045, 2.11, 0.8)).length))
        return tint, 0
    skull = [orb((0, 2.27, 0.14), (0.27, 0.2, 0.3), 14, 10)] + pills([(0, 2.24, 0.34, 0.2), (0, 2.14, 0.56, 0.135), (0, 2.08, 0.74, 0.115)])
    skull += [m for x in (-1, 1) for m in pills([(x * 0.24, 2.27, 0.3, 0.055), (x * 0.15, 2.35, 0.42, 0.05)]) + pills([(x * 0.22, 2.12, 0.3, 0.05), (x * 0.1, 2.09, 0.62, 0.045)])]
    model.add(dough(skull, 0.018, 2), seen(ivory, 'bone'), 1.9)
    for x in (-1, 1):
        exact(model, orb((x * 0.19, 2.24, 0.42), (0.095, 0.08, 0.075), 7, 5), plain('#24120c'))
        exact(model, orb((x * 0.2, 2.265, 0.47), (0.05, 0.045, 0.045), 6, 4), light('#ff7a14', '#ffe27a'))
        exact(model, orb((x * 0.045, 2.17, 0.76), (0.028, 0.03, 0.06), 5, 4), plain('#24120c'))
        ear = spike((x * 0.24, 2.3, -0.02), (x * 0.56, 2.32, -0.12), 0.085, (0, 0.05, 0), 0.4, (0, 0, 1))
        exact(model, ear, cloth('#4a2c1a', '#b57f4e', kind='fur'))
        horn = lambda at, way, edge: (mix(mix('#6d4a2b', '#d9bd8b', smooth(2.35, 2.75, at.z)), '#fffaf0', smooth(2.8, 3.3, at.z)), 0)
        seen(horn, 'bone')
        beam = [(x * 0.15, 2.4, 0.04, 0.095), (x * 0.48, 2.62, -0.14, 0.08), (x * 0.86, 2.92, -0.36, 0.062), (x * 0.86, 3.4, -0.5, 0.012)]
        exact(model, stalk(beam, 6, 8), horn)
        for root, tip, bend in (((0.24, 2.45, 0.0), (0.42, 2.72, 0.3), (0.07, -0.04, 0.03)), ((0.5, 2.62, -0.15), (0.42, 3.1, -0.34), (-0.09, 0, 0.02)), ((0.82, 2.86, -0.34), (1.2, 3.12, -0.36), (0.05, -0.08, 0.04))):
            exact(model, spike(*[(x * a, b, c) for a, b, c in (root, tip)], 0.06, (x * bend[0], *bend[1:]), 1), horn)
    model.add(dough([orb((0, 2.08, -0.06), (0.3, 0.32, 0.27), 14, 10)], 0.03, 2), coat, 0.7)

    exact(model, stalk([(0.8, -0.04, 0.21, 0.042), (0.8, 1.2, 0.36, 0.04), (0.8, 2.36, 0.49, 0.036)], 6, 4), metal(WOOD))
    blade = meshed('blade', [G(*p) for p in ((0.8, 3.24, 0.59), (0.61, 2.6, 0.52), (0.99, 2.6, 0.52), (0.8, 2.34, 0.485), (0.8, 2.6, 0.62), (0.8, 2.6, 0.42))], [(0, 1, 4), (0, 4, 2), (3, 4, 1), (3, 2, 4), (0, 5, 1), (0, 2, 5), (3, 1, 5), (3, 5, 2)])
    exact(model, faceted(outward(blade)), metal(STEEL, 0.1))
    exact(model, lathe([(-0.05, 0.05), (0, 0.075), (0.06, 0.05)], 7, (0.8, 2.34, 0.487), (-0.11, 0, 0)), metal(GOLD))
    for i in range(4):
        a = i * TAU / 4 + 0.5
        exact(model, spike((0.8, 2.28, 0.48), (0.8 + 0.17 * math.sin(a), 1.94, 0.46 + 0.17 * math.cos(a)), 0.045, (0.04 * math.sin(a), 0.04, 0.04 * math.cos(a)), 0.5), cloth('#8a1712', '#ff6040'))

    exact(model, orb((-0.8, 0.76, 0.42), (0.27, 0.25, 0.27), 9, 6), cloth('#4a3520', '#a07a48'))
    for turn in ((0, 0, 0), (1.57, 0, 0), (1.57, 1.05, 0), (1.57, 2.1, 0), (0.8, 0.3, 0)):
        exact(model, ring((-0.8, 0.76, 0.42), 0.275, 0.265, 0.026, 12, 3, turn), metal(('#8d6a38', '#ffeab8'), 0.1))
    exact(model, stalk([(0.3, 1.0, -0.44, 0.13), (0.42, 1.95, -0.5, 0.15)], 8, 2), metal(LEATHER, 0.06))
    exact(model, ring((0.42, 1.93, -0.5), 0.15, 0.15, 0.028, 10, 3), metal(GOLD))
    for i, (x, z) in enumerate(((0.35, -0.45), (0.49, -0.45), (0.38, -0.58), (0.5, -0.56))):
        exact(model, spike((x, 1.9, z), (x + 0.07, 2.36 + 0.05 * (i % 2), z - 0.03), 0.055, (0, 0.06, 0), 0.35), cloth('#a3271d', '#ff8d6a', kind='feather') if i % 2 else cloth('#c9b288', '#fffbe8', kind='feather'))
    print('huntsman', model.exact, 'kept exact')
    return model.build('huntsman', BUDGET)


def apothecary():
    model = Painted()
    robe = Robe([(0.08, 0.86, 0.84, -0.04), (0.45, 0.7, 0.68, -0.04), (0.85, 0.52, 0.49, 0.0), (1.1, 0.46, 0.43, 0.03), (1.4, 0.52, 0.45, 0.07), (1.76, 0.36, 0.32, 0.13)], 10, 0.1, 1.05, 1.3)
    coat = cloth('#26123a', '#8a55ab')
    model.add(robe.sheet(0.08, 1.74), cloth('#26123a', '#8a55ab', motif='stars', thread='#ffd36a', size=0.24, span=(0.2, 1.0)), 0.9)
    exact(model, robe.sheet(0.05, 0.2, 0.05, across=40, up=1), cloth('#8c4a17', '#ffb84d'))
    for angle, y, wide, tall, pair in ((0.95, 0.52, 0.17, 0.14, ('#0f5a54', '#4fc9b4')), (-0.92, 0.62, 0.16, 0.13, ('#8f3420', '#f0784a')), (-1.75, 0.45, 0.17, 0.13, ('#5b7a1f', '#c2e061')), (1.75, 0.7, 0.18, 0.13, ('#a06414', '#ffcb55')), (-0.72, 0.32, 0.12, 0.09, ('#a06414', '#ffcb55')), (2.7, 0.55, 0.2, 0.15, ('#0f5a54', '#4fc9b4'))):
        exact(model, robe.sheet(y - tall, y + tall, 0.045, angle - wide, angle + wide, 3, 2), cloth(*pair))
    model.add(robe.sheet(0.3, 1.08, 0.035, -0.46, 0.46, 24, 14, lambda a: -0.1 * math.cos(a * 3.2)), cloth('#5a3517', '#d39a57', kind='leather'), 1.1)
    exact(model, ring((0, 1.1, 0.03), 0.48, 0.45, 0.045, 20, 3, tall=0.07), metal(LEATHER, 0.12))
    exact(model, orb((0, 1.1, 0.53), (0.12, 0.11, 0.045), 8, 5), metal(GOLD, 0.1))
    for x, pair in ((-0.31, ('#0a8fc4', '#7df0ff')), (-0.19, ('#d99a00', '#fff07a')), (0.19, ('#39a51e', '#c9ff7d')), (0.31, ('#c43a12', '#ffb067'))):
        exact(model, lathe([(-0.12, 0.045), (0.02, 0.058), (0.07, 0.035)], 5, (x, 1.01, 0.52 - abs(x) * 0.32)), light(*pair))

    def crow(at, way, edge):
        out = math.hypot(at.x, at.y + 0.1)
        return mix(mix('#120c1f', '#3d2f63', smooth(0.35, 0.72, out)), '#8f86d8', 0.75 * smooth(0.6, 0.84, out)), 0
    def lower(a, i):
        s, c = math.sin(a), math.cos(a)
        long = 0.76 + 0.04 * (i % 2)
        return (s * 0.4, 1.68, c * 0.34 + 0.1), (s * long, 1.32 + 0.06 * (i % 2), c * long * 0.84 + 0.08), 0.12, (s * 0.07, 0.12, c * 0.07), 0.3, (c, 0, -s)
    def upper(a, i):
        s, c = math.sin(a + 0.2), math.cos(a + 0.2)
        return (s * 0.25, 1.8, c * 0.22 + 0.14), (s * 0.6, 1.58, c * 0.5 + 0.12), 0.11, (s * 0.07, 0.12, c * 0.06), 0.3, (c, 0, -s)
    seen(crow, 'feather')
    tufts(model, 16, lower, crow)
    tufts(model, 10, upper, crow)

    for side in (-1, 1):
        hand = (side * 0.8, 1.14, 0.42)
        sleeve(model, [(side * 0.52, 1.52, 0.08, 0.16), (side * 0.68, 1.3, 0.2, 0.15), (side * 0.77, 1.17, 0.36, 0.19)], coat)
        exact(model, placed(ring((0, 0, 0), 0.165, 0.165, 0.032, 10, 3, tall=0.045), (side * 0.785, 1.165, 0.385), (-0.95, 0, 0)), cloth('#8c4a17', '#ffb84d'))
        fist(model, hand if side > 0 else (-0.78, 1.17, 0.47), metal(LEATHER, 0.2), size=0.115, side=side)
        exact(model, orb((side * 0.22, 0.1, 0.22), (0.14, 0.12, 0.25), 8, 5), metal(IRON, -0.1))

    model.add(dough([orb((0, 1.97, 0.22), (0.27, 0.28, 0.27), 14, 10)], 0.026, 2), cloth('#1c1128', '#5a3f7a'), 0.7)
    def beak(at, way, edge):
        tint = mix(*BONE, 0.45 + 0.4 * max(0, way.z) + 3 * edge)
        return mix(tint, '#7a5a30', 0.75 * smooth(0.93, 1.16, -at.y) + 0.5 * smooth(0.02, 0.0, abs(at.x)) * smooth(0.5, 0.6, -at.y)), 0
    model.add(dough(pills([(0, 2.02, 0.4, 0.19), (0, 2.0, 0.64, 0.135), (0, 1.88, 0.92, 0.08), (0, 1.68, 1.12, 0.028)]), 0.018, 2), seen(beak, 'bone'), 1.8)
    exact(model, placed(ring((0, 0, 0), 0.15, 0.15, 0.022, 10, 3), (0, 2.0, 0.62), (1.35, 0, 0)), metal(GOLD))
    for x in (-1, 1):
        goggle = (x * 0.155, 2.13, 0.43)
        exact(model, placed(ring((0, 0, 0), 0.095, 0.095, 0.032, 10, 3), goggle, (0.95, x * 0.35, 0)), metal(GOLD, 0.05))
        exact(model, orb((x * 0.16, 2.14, 0.44), (0.082, 0.075, 0.07), 8, 5), light('#1fd66a', '#eaffc0'))

    felt = cloth('#1a1029', '#6a4a92', motif='stars', thread='#ffd36a', size=0.3, ink=0.7)
    tilt = Matrix.Translation(G(0, 2.25, 0.04)) @ Matrix.Rotation(-0.5, 4, 'X')
    rows = [[G(math.sin(a) * r, 0.07 * (r / 0.56) ** 2 * math.sin(2 * a + 0.6) + 0.03 * (r / 0.56) ** 2 * math.sin(5 * a), math.cos(a) * r * 0.96) for a in (c * TAU / 20 for c in range(21))] for r in (0.22, 0.42, 0.57)]
    exact(model, moved(grid(rows), tilt), cloth('#1a1029', '#6a4a92'))
    cone = stalk([(0, -0.02, 0, 0.33), (0.01, 0.12, 0, 0.3), (0.02, 0.24, 0, 0.275), (0.03, 0.31, 0.01, 0.21), (0.05, 0.43, 0, 0.215), (0.09, 0.52, -0.03, 0.15), (0.16, 0.65, -0.08, 0.135), (0.27, 0.72, -0.17, 0.075), (0.42, 0.66, -0.28, 0.012)], 9, 12)
    exact(model, moved(cone, tilt), felt)
    exact(model, moved(ring((0, 0.08, 0), 0.31, 0.31, 0.035, 14, 3, tall=0.07), tilt), metal(GOLD))
    exact(model, moved(orb((0, 0.08, 0.34), (0.075, 0.08, 0.03), 7, 4), tilt), light('#d63cff', '#ffd6ff'))

    timber = metal(WOOD, 0.08)
    for side in (-1, 1):
        exact(model, crate((side * 0.72, 1.92, -0.56), (0.055, 0.86, 0.055), 0), timber)
        exact(model, orb((side * 0.72, 2.82, -0.56), (0.075, 0.075, 0.075), 6, 4), metal(GOLD))
    brews = (('#b81fe0', '#ff9cff'), ('#0fa3dc', '#9df6ff'), ('#eaa100', '#fff49a'), ('#3cc02a', '#d2ff96'), ('#e04a14', '#ffc37a'))
    for row, y in enumerate((1.3, 1.86, 2.4)):
        exact(model, crate((0, y, -0.55), (0.76, 0.035, 0.18), 0), timber)
        for i, x in enumerate((-0.5, -0.17, 0.17, 0.5)):
            if row == 0 and i in (1, 2):
                continue
            size = 0.145 + 0.02 * ((i + row) % 2)
            flask(model, (x, y + 0.03 + size, -0.53), size, *brews[(i * 2 + row * 3) % 5], 7 if row == 2 else 6)

    shaft = stalk([(0.82, -0.04, 0.42, 0.05), (0.8, 0.9, 0.43, 0.042), (0.84, 1.8, 0.41, 0.045), (0.82, 2.5, 0.42, 0.045), (0.95, 2.82, 0.42, 0.045), (1.17, 2.8, 0.42, 0.04), (1.25, 2.6, 0.42, 0.02)], 5, 12)
    exact(model, shaft, metal(WOOD, 0.05))
    exact(model, lathe([(0, 0.014), (0.3, 0.014)], 3, (1.24, 2.34, 0.42), capped=False), metal(BRASS))
    exact(model, lathe([(-0.22, 0.09), (-0.14, 0.19), (0, 0.235), (0.09, 0.2)], 9, (1.24, 2.22, 0.42)), metal(IRON, 0.05))
    exact(model, ring((1.24, 2.31, 0.42), 0.2, 0.2, 0.034, 10, 3), metal(BRASS))
    exact(model, lathe([(0, 0.18), (0.035, 0.1), (0.05, 0.02)], 8, (1.24, 2.31, 0.42)), light('#4fd017', '#f0ff9a'))
    for x, y, z, r in ((1.18, 2.42, 0.46, 0.05), (1.31, 2.48, 0.38, 0.035)):
        exact(model, orb((x, y, z), (r, r, r), 6, 4), light('#7dea2a', '#f6ffc0'))
    flask(model, (-0.78, 1.36, 0.56), 0.19, '#b81fe0', '#ffa8ff', 8)
    print('apothecary', model.exact, 'kept exact')
    return model.build('apothecary', BUDGET)


def harpooner():
    model = Painted()
    robe = Robe([(0.08, 0.86, 0.84, -0.04), (0.45, 0.71, 0.68, -0.03), (0.86, 0.56, 0.52, 0.0), (1.1, 0.52, 0.47, 0.02), (1.42, 0.58, 0.48, 0.04), (1.76, 0.4, 0.34, 0.06)], 9, 0.09, 1.0, 2.2)
    coat = cloth('#0c2c3d', '#3f8fa6')
    model.add(robe.sheet(0.08, 1.74), cloth('#0c2c3d', '#3f8fa6', motif='waves', thread='#bff2ea', size=0.15, span=(0.2, 1.0), ink=0.7), 0.95)
    model.add(robe.sheet(0.05, 0.21, 0.022, up=5), cloth('#6fc7bd', '#f2fff6'), 1.3)
    model.add(robe.sheet(0.34, 1.62, 0.03, -0.36, 0.36, 24, 18, lambda a: -0.12 * math.cos(a * 4)), cloth('#6e1f1a', '#e8604a', motif='swirls', thread='#ffd08a', size=0.2, ink=0.65), 1.1)
    exact(model, ring((0, 1.1, 0.02), 0.54, 0.49, 0.045, 18, 3, tall=0.085), metal(LEATHER, 0.12))
    exact(model, placed(lathe([(0, 0.17), (0.05, 0.13)], 10), (0, 1.1, 0.5), (1.4, 0, 0)), metal(GOLD, 0.1))
    rope = metal(('#8f6a35', '#fff0c4'), 0.12)
    for i in range(8):
        a = 1.35 + i * (TAU - 2.7) / 7
        for side in (-1, 1):
            spots = [robe.at(a + side * 0.4 * k / 2, 1.0 - 0.3 * k, 0.055) for k in range(3)]
            exact(model, stalk([(p.x, p.z, -p.y, 0.02) for p in spots], 3, 3), rope)
    for a, y, size in ((0.72, 0.72, 0.15), (-0.78, 0.46, 0.17), (0.62, 0.32, 0.12)):
        at = robe.at(a, y, 0.03)
        rim = [G(math.sin(k * TAU / 10) * size * (1 if k % 2 == 0 else 0.42), math.cos(k * TAU / 10) * size * (1 if k % 2 == 0 else 0.42), 0) for k in range(10)]
        star = meshed('star', [G(0, 0, size * 0.36), *rim], [(0, 1 + k, 1 + (k + 1) % 10) for k in range(10)])
        exact(model, faceted(facing(moved(star, Matrix.Translation(at) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(-0.35, 4, 'X')), G(0, 0.8, 0))), metal(('#b3341a', '#ff9a5c'), 0.15))

    def shell(at, way, edge):
        out = (at - G(math.copysign(0.42, at.x), 1.74, 0.02)).length
        ridge = math.atan2(at.y + 0.03, abs(at.x) - 0.42) / 1.35 * 8 + 8
        return mix(mix('#fff1e4', '#ff6f7c', smooth(0.05, 0.42, out) * (0.35 + 0.65 * (round(ridge) % 2))), '#ffffff', 0.15 * max(0, way.z)), 0
    for side in (-1, 1):
        rows = []
        for r in (0.05, 0.2, 0.36, 0.5):
            line = []
            for c in range(17):
                q = c / 16 * 2 - 1
                rib = 0.035 * math.cos(c * math.pi) * r / 0.5
                long = r * (1 + 0.05 * math.cos(c * math.pi) * (r > 0.4))
                line.append(G(side * (0.42 + math.cos(q * 1.35) * long * 0.94), 1.78 - 0.85 * long * long + 0.1 * r * (1 - q * q) + rib, 0.03 + math.sin(q * 1.35) * long * 1.0))
            rows.append(line)
        exact(model, facing(grid(rows), G(side * 0.4, 1.2, 0)), seen(shell, 'shell'))
        exact(model, orb((side * 0.42, 1.8, 0.06), (0.1, 0.09, 0.1), 7, 5), metal(GOLD, 0.1))
        hand = (side * 0.82, 1.06, 0.33)
        sleeve(model, [(side * 0.6, 1.5, 0.06, 0.17), (side * 0.75, 1.28, 0.14, 0.16), (side * 0.8, 1.15, 0.25, 0.16)], coat)
        exact(model, placed(ring((0, 0, 0), 0.15, 0.15, 0.035, 10, 3, tall=0.05), (side * 0.81, 1.14, 0.27), (-0.6, 0, 0)), cloth('#6fc7bd', '#f2fff6'))
        if side > 0:
            fist(model, hand, skin(('#7a4128', '#e0a077')), (1, 0, 0), 0.13, side)
        exact(model, orb((side * 0.25, 0.1, 0.22), (0.15, 0.13, 0.26), 7, 4), metal(LEATHER, -0.1))

    model.add(dough([orb((0, 1.98, 0.2), (0.27, 0.28, 0.27), 14, 10), orb((0, 2.0, 0.47), (0.065, 0.08, 0.085))] + pills([(-0.18, 2.09, 0.41, 0.045), (0.18, 2.09, 0.41, 0.045)]), 0.02, 2), skin(('#7a4128', '#e8ab80'), ('#e0563c', (0, 2.0, 0.52), 0.14)), 1.1)
    beard = [((x * 0.42, 1.36 + abs(x) * 0.32, 0.78 - abs(x) * 0.26), (x * 0.12, 0.02, 0.1)) for x in (-1, -0.5, 0, 0.5, 1)]
    model.add(hair((0, 1.94, 0.3), beard, 0.105), whiskers('#7f98a5', '#ffffff', 1.35, 1.9), 1.4)
    for x in (-1, 1):
        exact(model, stalk([(x * 0.03, 1.94, 0.52, 0.055), (x * 0.18, 1.89, 0.55, 0.055), (x * 0.36, 1.94, 0.5, 0.012)], 5, 5), whiskers('#a9bdc6', '#ffffff', 1.8, 2))
        exact(model, stalk([(x * 0.05, 2.12, 0.47, 0.03), (x * 0.15, 2.16, 0.45, 0.035), (x * 0.25, 2.11, 0.38, 0.01)], 4, 4), whiskers('#a9bdc6', '#ffffff', 2, 2.2))
    exact(model, orb((-0.12, 2.06, 0.445), (0.045, 0.04, 0.035), 6, 4), plain('#fffdf0', 0.3))
    exact(model, orb((-0.115, 2.06, 0.477), (0.02, 0.024, 0.015), 5, 4), plain('#1d1510'))
    exact(model, orb((0.125, 2.06, 0.435), (0.085, 0.075, 0.045), 7, 4), plain('#17131a'))

    tilt = Matrix.Translation(G(0, 2.24, -0.02)) @ Matrix.Rotation(-0.62, 4, 'X')
    def straw(at, way, edge):
        here = tilt.inverted() @ at
        a, out = math.atan2(here.x, here.y), math.hypot(here.x, here.y)
        weave = 0.5 + 0.5 * math.sin(out * 60)
        return mix('#9b6a2c', '#ffe09a', 0.34 + 0.2 * weave + 0.36 * max(0, way.z) + 0.1 * math.cos(a * 24)), 0
    hat = lathe([(-0.05, 0.63), (0.07, 0.48), (0.16, 0.32), (0.27, 0.27), (0.36, 0.2), (0.4, 0.05)], 16)
    exact(model, moved(hat, tilt), seen(straw, 'straw'))
    exact(model, moved(ring((0, -0.045, 0), 0.63, 0.63, 0.035, 18, 3), tilt), rope)
    exact(model, moved(ring((0, 0.19, 0), 0.31, 0.31, 0.035, 14, 3, tall=0.06), tilt), cloth('#6e1f1a', '#e8604a'))
    for i in range(7):
        a = (i - 3) * 0.72
        s, c = math.sin(a), math.cos(a)
        tooth = stalk([(s * 0.5, 0.02, c * 0.5, 0.075), (s * 0.68, 0.2, c * 0.68, 0.062), (s * 0.66, 0.46, c * 0.66, 0.008)], 4, 4)
        exact(model, moved(tooth, tilt), metal(BONE, 0.18))

    x, y = -0.84, 1.32
    exact(model, lathe([(-0.72, 0.09), (-0.66, 0.2), (-0.46, 0.21), (-0.4, 0.17), (0.3, 0.17), (0.36, 0.25), (0.52, 0.29), (0.56, 0.2)], 10, (x, y, 0.36), (1.53, 0, 0)), metal(IRON, 0.08))
    for z, wide in ((-0.02, 0.19), (0.44, 0.19), (0.86, 0.285)):
        exact(model, placed(ring((0, 0, 0), wide, wide, 0.034, 12, 3, tall=0.05), (x, y + 0.03 * z, z), (1.53, 0, 0)), metal(GOLD, 0.05))
    exact(model, orb((x, y + 0.035, 0.91), (0.205, 0.205, 0.03), 10, 4), plain('#0d0e14'))
    exact(model, stalk([(x, y + 0.03, 0.7, 0.05), (x, y + 0.04, 1.2, 0.045)], 5, 2), metal(WOOD, 0.1))
    tip = meshed('tip', [G(x, y + 0.05, 1.82), G(x - 0.15, y + 0.04, 1.3), G(x + 0.15, y + 0.04, 1.3), G(x, y + 0.17, 1.28), G(x, y - 0.08, 1.28), G(x, y + 0.04, 1.14)], [(0, 1, 3), (0, 3, 2), (0, 4, 1), (0, 2, 4), (5, 3, 1), (5, 2, 3), (5, 1, 4), (5, 4, 2)])
    exact(model, faceted(outward(tip)), metal(STEEL, 0.12))
    for side in (-1, 1):
        exact(model, spike((x + side * 0.08, y + 0.05, 1.36), (x + side * 0.36, y + 0.06, 1.08), 0.05, (side * 0.06, 0, 0.06), 0.6), metal(STEEL, 0.05))
    exact(model, lathe([(-0.15, 0.17), (0.15, 0.17)], 10, (x, 1.08, 0.36), (0, 0, 1.571), capped=False), rope)
    for side in (-1, 1):
        exact(model, lathe([(-0.03, 0.22), (0.03, 0.22)], 10, (x + side * 0.17, 1.08, 0.36), (0, 0, 1.571)), metal(WOOD, 0.05))
    for i in range(3):
        exact(model, ring((0.83, 0.93, 0.32 + i * 0.085), 0.25 - 0.02 * abs(i - 1), 0.25 - 0.02 * abs(i - 1), 0.052, 12, 3, (1.35, 0.3, 0)), rope)
    for i in range(3):
        exact(model, ring((0, 1.42, -0.5 - i * 0.075), 0.36 - 0.03 * i, 0.36 - 0.03 * i, 0.05, 12, 3, (1.42, 0, 0)), rope)
    print('harpooner', model.exact, 'kept exact')
    return model.build('harpooner', BUDGET)


def smith():
    model = Painted()
    robe = Robe([(0.06, 0.82, 0.8, -0.03), (0.4, 0.78, 0.74, -0.02), (0.8, 0.68, 0.62, 0.0), (1.08, 0.62, 0.56, 0.01), (1.3, 0.66, 0.58, 0.03), (1.62, 0.62, 0.5, 0.06), (1.86, 0.36, 0.3, 0.12)], 13, 0.06, 1.0, 0.0)
    model.add(robe.sheet(0.06, 1.1), cloth('#171c3f', '#5f72b8', motif='hemp', thread='#c9d6ff', size=0.2, ink=0.6), 0.8)
    clay = skin(('#6a2c20', '#ee9068'))
    inked = skin(('#6a2c20', '#ee9068'), motif='swirls', thread='#2a2350', size=0.19, ink=0.6, where=lambda p: (np.abs(p[:, 0]) > 0.6) & (p[:, 2] > 1.38))
    body = [orb((0, 1.36, 0.02), (0.62, 0.42, 0.56), 16, 10), orb((0, 1.7, 0.06), (0.6, 0.3, 0.42), 16, 10), orb((0, 1.86, 0.1), (0.32, 0.18, 0.28), 12, 8)]
    for side in (-1, 1):
        body += [orb((side * 0.23, 1.68, 0.32), (0.27, 0.2, 0.2), 12, 8), orb((side * 0.75, 1.68, 0.05), (0.31, 0.29, 0.3), 14, 9)]
        body += pills([(side * 0.8, 1.56, 0.07, 0.22), (side * 0.89, 1.32, 0.12, 0.2), (side * 0.9, 1.12, 0.28, 0.16)])
    model.add(dough(body, 0.03, 2), inked, 1.2)
    model.add(robe.sheet(0.16, 1.72, 0.05, -0.86, 0.86, 40, 22, lambda a: 0.1 * smooth(0.5, 0.86, abs(a))), cloth('#5a3416', '#dda15c', kind='leather'), 1.0)
    for side in (-1, 1):
        model.add(robe.sheet(0.2, 1.66, 0.065, side * 0.83 - 0.05, side * 0.83 + 0.05, 4, 20), cloth('#a5712f', '#ffe3a0'), 1.5)
        model.add(robe.sheet(0.5, 0.82, 0.075, side * 0.4 - 0.2, side * 0.4 + 0.2, 8, 6), cloth('#3a1f14', '#94603a', kind='leather'), 1.4)
        exact(model, stalk([(side * 0.34, 1.68, 0.56, 0.05), (side * 0.38, 1.96, 0.24, 0.055), (side * 0.3, 1.86, -0.26, 0.05)], 4, 6, 0.5, (1, 0, 0)), metal(LEATHER, 0.05))
        exact(model, orb((side * 0.34, 1.67, 0.6), (0.055, 0.055, 0.035), 6, 4), metal(GOLD, 0.1))
    model.add(robe.sheet(0.14, 0.24, 0.066, -0.84, 0.84, 24, 3), cloth('#a5712f', '#ffe3a0'), 1.4)
    exact(model, ring((0, 1.08, 0.01), 0.69, 0.63, 0.045, 18, 3, tall=0.11), metal(LEATHER, 0.02))
    exact(model, crate((0, 1.08, 0.71), (0.17, 0.13, 0.04), 0.03), metal(GOLD, 0.05))
    exact(model, orb((0, 1.08, 0.745), (0.075, 0.07, 0.035), 7, 4), light('#ff5a14', '#ffd27a', kind='crust'))

    for side in (-1, 1):
        exact(model, lathe([(-0.17, 0.17), (0.0, 0.205), (0.17, 0.235)], 9, (side * 0.9, 1.17, 0.24), (-0.75, 0, 0), capped=False), metal(LEATHER, 0.08))
        for lift, wide in ((-0.15, 0.185), (0.15, 0.235)):
            exact(model, ring((side * 0.9, 1.17 + lift * 0.73, 0.24 - lift * 0.68), wide, wide, 0.032, 10, 3, (-0.75, 0, 0), 0.04), metal(GOLD, 0.05))
        fist(model, (side * 0.9, 1.04, 0.42), clay, (0, 0, 1) if side < 0 else (0.2, 0, 1), 0.165, side)
        exact(model, orb((side * 0.3, 0.12, 0.26), (0.18, 0.15, 0.32), 8, 5), metal(LEATHER, -0.12))
        exact(model, orb((side * 0.3, 0.11, 0.46), (0.17, 0.13, 0.14), 7, 4), metal(IRON, 0.1))

    face = [orb((0, 2.12, 0.28), (0.33, 0.34, 0.32), 14, 10), orb((0, 2.12, 0.62), (0.095, 0.085, 0.1))] + pills([(-0.24, 2.22, 0.54, 0.06), (0, 2.19, 0.6, 0.05), (0.24, 2.22, 0.54, 0.06)])
    face += [orb((x * 0.34, 2.12, 0.24), (0.06, 0.11, 0.08)) for x in (-1, 1)]
    model.add(dough(face, 0.024, 2), skin(('#7a3322', '#f59a70'), ('#d8351e', (0, 2.12, 0.68), 0.17)), 1.1)
    beard = [((x * 0.5, 1.16 + abs(x) * 0.42, 0.9 - abs(x) * 0.26), (x * 0.14, 0.03, 0.14)) for x in (-1, -0.52, 0, 0.52, 1)]
    model.add(hair((0, 2.02, 0.38), beard, 0.135, 0.024), whiskers('#a58f84', '#fffaf0', 1.1, 2.0), 1.3)
    for x in (-1, 1):
        exact(model, stalk([(x * 0.03, 2.03, 0.68, 0.07), (x * 0.22, 1.97, 0.7, 0.07), (x * 0.46, 2.06, 0.58, 0.012)], 5, 5), whiskers('#c4b2a6', '#ffffff', 1.9, 2.1))
        exact(model, stalk([(x * 0.05, 2.24, 0.64, 0.04), (x * 0.18, 2.32, 0.6, 0.05), (x * 0.33, 2.29, 0.48, 0.01)], 4, 4), whiskers('#c4b2a6', '#ffffff', 2.1, 2.4))
        exact(model, orb((x * 0.135, 2.17, 0.595), (0.05, 0.034, 0.035), 6, 4), plain('#fff8e0', 0.4))
        exact(model, orb((x * 0.125, 2.17, 0.63), (0.02, 0.024, 0.014), 5, 4), plain('#1d1012'))
    exact(model, moved(ring((0, 0, 0), 0.325, 0.31, 0.03, 16, 3, tall=0.085), Matrix.Translation(G(0, 2.32, 0.24)) @ Matrix.Rotation(-0.28, 4, 'X')), cloth('#b9a48e', '#ffffff'))
    exact(model, placed(lathe([(0, 0.085), (0.025, 0.075)], 9), (0, 2.42, 0.55), (1.05, 0, 0)), plain('#d8281c'))
    model.add(dough([orb((0, 2.42, 0.18), (0.27, 0.17, 0.27), 12, 8), orb((0, 2.62, 0.06), (0.12, 0.14, 0.12))], 0.026, 2), whiskers('#1a1218', '#5b434c', 2.3, 2.75), 0.8)

    z = -0.66
    exact(model, lathe([(-0.52, 0.4), (-0.42, 0.52), (0.1, 0.55), (0.42, 0.47), (0.62, 0.33)], 12, (0, 1.62, z)), metal(IRON, 0.04))
    exact(model, lathe([(0, 0.32), (0.03, 0.2), (0.05, 0.02)], 10, (0, 2.22, z)), light('#ff7a14', '#fff3a0', (0, 2.25, z), 0.34, kind='crust'))
    for y, wide in ((1.26, 0.545), (1.98, 0.505), (2.24, 0.335)):
        exact(model, ring((0, y, z), wide, wide, 0.035, 14, 3, tall=0.05), metal(GOLD))
    exact(model, lathe([(-0.42, 0.15), (0.3, 0.13), (0.34, 0.2), (0.46, 0.2)], 8, (0.36, 2.44, z - 0.1), (0, 0, 0.12)), metal(IRON, 0.1))
    exact(model, lathe([(0.45, 0.16), (0.475, 0.01)], 8, (0.36, 2.44, z - 0.1), (0, 0, 0.12)), light('#ff4a0c', '#ffe58a', (0.306, 2.91, z - 0.1), 0.17, kind='crust'))
    for turn in (-1.7, 1.7, math.pi):
        s, c = math.sin(turn), math.cos(turn)
        exact(model, crate((s * 0.53, 1.62, z + c * 0.53), (0.18, 0.15, 0.03), 0, (0, turn, 0)), light('#ff5a14', '#ffc060', (s * 0.55, 1.62, z + c * 0.55), 0.24, kind='crust'))
        for k in (-1, 0, 1):
            exact(model, crate((s * 0.55 + c * k * 0.1, 1.62, z + c * 0.55 - s * k * 0.1), (0.018, 0.15, 0.02), 0, (0, turn, 0)), metal(IRON, 0.2))

    hx, hy, hz = -0.9, 1.2, 1.36
    exact(model, stalk([(hx, 1.0, -0.4, 0.06), (hx, 1.08, 0.5, 0.055), (hx, hy, hz, 0.06)], 6, 3), metal(WOOD))
    exact(model, orb((hx, 0.995, -0.42), (0.085, 0.085, 0.085), 6, 4), metal(GOLD))
    head = lambda rows, sides=12: lathe(rows, sides, (hx, hy, hz), (-0.12, 0, 0))
    exact(model, head([(-0.3, 0.38), (-0.24, 0.33), (0.24, 0.33), (0.3, 0.38)]), metal(IRON, 0.12))
    for side in (-1, 1):
        exact(model, placed(ring((0, side * 0.22, 0), 0.355, 0.355, 0.04, 12, 3, tall=0.06), (hx, hy, hz), (-0.12, 0, 0)), metal(GOLD))
        exact(model, head([(side * 0.27, 0.4), (side * 0.42, 0.42), (side * 0.48, 0.36)]), light('#f03a06', '#ff8a2c', kind='crust'))
        if side > 0:
            exact(model, head([(0.485, 0.35), (0.5, 0.2), (0.505, 0.01)]), light('#ff5a10', '#fff6b0', (hx, hy + 0.5, hz - 0.06), 0.36, kind='crust'))
    for k in range(4):
        a = k * TAU / 4 + 0.78
        exact(model, spike((hx + math.sin(a) * 0.335, hy - 0.16, hz + math.cos(a) * 0.335), (hx + math.sin(a + 0.35) * 0.335, hy + 0.2, hz + math.cos(a + 0.35) * 0.335), 0.035, (0, 0, 0), 0.5), light('#ff6a1c', '#ffd27a', kind='crust'))
    for side in (-1, 1):
        exact(model, stalk([(0.9 + side * 0.03, 0.98, 0.2, 0.028), (0.92 + side * 0.07, 1.1, 0.62, 0.028), (0.92 + side * 0.08, 1.24, 0.98, 0.028)], 4, 4), metal(IRON, 0.25))
    exact(model, crate((0.92, 1.27, 1.08), (0.1, 0.09, 0.2), 0.03, (-0.35, 0, 0)), light('#ff7a14', '#fff3a0', (0.92, 1.36, 1.08), 0.24, kind='crust'))
    print('smith', model.exact, 'kept exact')
    return model.build('smith', BUDGET)


PROPELLERS = ((-1, 0.6, 0.5), (1, 0.6, 0.5))
BLADE = 0.4
STERN, LENGTH = -1.15, 2.5


def commodore():
    model = Painted()
    def beam(u):
        return lerp(0.36, 0.46, u / 0.55) if u < 0.55 else 0.46 * math.sqrt(max(0, 1 - ((u - 0.55) / 0.45) ** 2.4)) + 0.01
    def rail(u):
        return 0.72 + 0.24 * smooth(0.6, 1, u) + 0.2 * smooth(0.25, 0, u)
    def keel(u):
        return 0.12 + 0.52 * smooth(0.62, 1.05, u) + 0.12 * smooth(0.2, 0, u)
    def gunwale(side, z, lift=0.0):
        u = (z - STERN) / LENGTH
        return (side * beam(u), rail(u) + lift, z)
    def shell(low, high, out, across, along=11):
        rows = []
        for c in range(across + 1):
            angle = (lerp(low, high, c / across) - 0.5) * math.pi
            rows.append([G(math.sin(angle) * (beam(u) + out), rail(u) - (rail(u) - keel(u) + out) * max(0, math.cos(angle)) ** 0.7, STERN + u * LENGTH) for u in (1 - (1 - i / along) ** 1.35 for i in range(along + 1))])
        return facing(grid(rows), G(0, 0.75, 0))
    def planks(at, way, edge):
        return mix('#4a2616', '#c2814a', 0.4 + 0.35 * max(0, way.z) + 0.25 * max(0, -way.x) + 0.2 * noise.noise(at * 6)), 0
    exact(model, shell(0, 1, 0, 8), seen(planks, 'planks'))
    for low in (0.0, 0.8):
        exact(model, shell(low, low + 0.2, 0.02, 2), cloth('#122457', '#4a78dc'))
    for low in (0.0, 0.94, 0.2, 0.755):
        exact(model, shell(low, low + (0.06 if low in (0.0, 0.94) else 0.045), 0.045 if low in (0.0, 0.94) else 0.03, 1), metal(GOLD))
    deck = [[G(q * beam(u) * 0.95, rail(u) - 0.05, STERN + u * LENGTH) for q in (-1, -0.33, 0.33, 1)] for u in (i / 7 for i in range(8))]
    exact(model, facing(grid(deck), G(0, -3, 0)), lambda at, way, edge: (mix('#8a5a30', '#e0ad6c', 0.5 + 0.4 * math.cos(at.x * 40)), 0))
    for side in (-1, 1):
        spots = [gunwale(side, z, 0.17) for z in (-1.1, -0.6, -0.1, 0.4, 0.85, 1.15)]
        exact(model, stalk([(*p, 0.026) for p in spots], 3, 8), metal(GOLD))
        for z in (-0.6, 0.1, 0.85):
            exact(model, stalk([(*gunwale(side, z), 0.022), (*gunwale(side, z, 0.17), 0.022)], 3, 2), metal(GOLD, -0.05))
    prow = [(0, 0.86, 1.12, 0.13), (0, 0.98, 1.36, 0.12), (0, 1.14, 1.52, 0.1), (0, 1.16, 1.72, 0.06), (0, 1.05, 1.84, 0.012)]
    exact(model, stalk(prow, 7, 8), metal(GOLD, 0.06))
    for side in (-1, 1):
        exact(model, orb((side * 0.075, 1.2, 1.56), (0.03, 0.035, 0.035), 5, 4), light('#e0381e', '#ffb067'))
        exact(model, spike((side * 0.06, 1.0, 1.3), (side * 0.38, 1.16, 0.98), 0.1, (side * 0.06, 0, 0.08), 0.35, (0, 1, 0)), metal(GOLD, 0.05))
    exact(model, crate((0, 1.02, -0.92), (0.36, 0.2, 0.24), 0), cloth('#122457', '#4a78dc'))
    exact(model, crate((0, 1.06, -0.92), (0.3, 0.09, 0.262), 0), light('#ffb52e', '#fff6bd', (0, 1.06, -0.7), 0.3))
    exact(model, crate((0, 1.25, -0.92), (0.41, 0.035, 0.29), 0), metal(GOLD))

    wide, tall, long, high, back = 0.74, 0.64, 1.24, 1.92, -0.72
    gores = 10
    def skinned(u, a, out=0.0):
        girth = max(0, math.sin(u * math.pi)) ** 0.72
        puff = 1 + 0.085 * abs(math.sin(gores * a / 2)) ** 0.7
        return G(math.sin(a) * (girth * wide * puff + out), high + math.cos(a) * (girth * tall * puff + out), back + math.cos(u * math.pi) * long)
    cuts = (0.004, 0.05, 0.13, 0.24, 0.36, 0.5, 0.64, 0.78, 0.9, 0.996)
    for i in range(gores):
        part = [[skinned(u, (i + q) * TAU / gores) for q in (0, 0.5, 1)] for u in cuts]
        pair = ('#13296e', '#4a74dc') if i % 2 else ('#2c5cc4', '#9cc6ff')
        exact(model, facing(grid(part), G(0, high, back)), cloth(*pair, kind='canvas', motif='stars', thread='#ffe08a', size=0.3, ink=0.8 if i % 2 else 0.0))
    for u, thick in ((0.13, 0.04), (0.36, 0.026), (0.64, 0.026), (0.9, 0.04)):
        band = [[skinned(u + q * thick * 0.7, k * TAU / 20, 0.022) for k in range(21)] for q in (-1, 1)]
        exact(model, facing(grid(band), G(0, high, back + math.cos(u * math.pi) * long)), metal(GOLD, 0.05))
    exact(model, orb((0, high, back + long * 0.97), (0.26, 0.23, 0.17), 9, 5), metal(GOLD, 0.05))
    badge = Matrix.Translation(G(0, high + 0.5, back + 0.74)) @ Matrix.Rotation(0.42, 4, 'X')
    for radius, sides, lift, paint in ((0.3, 12, 0.07, metal(GOLD, 0.1)), (0.24, 12, 0.1, plain('#c91f2c')), (0.17, 3, 0.13, plain('#fff4dc'))):
        exact(model, moved(lathe([(lift - 0.06, radius), (lift, radius * 0.96)], sides, start=math.pi), badge), paint)
    for x, y in ((0, 1), (-1, 0.18), (1, 0.18)):
        def spot(u, v):
            reach = lerp(0.2, 0.62 + 0.55 * u, 1 - v)
            return G(x * reach * 1.05, high + (y * reach if x == 0 else y * reach + 0.02), lerp(-1.1, -2.1, u) - 0.12 * (1 - v) * u)
        blade = [[spot(u / 3, v / 2) for v in range(3)] for u in range(4)]
        exact(model, grid(blade), cloth('#1b3a94', '#7fb0ff', kind='canvas', motif='swirls', thread='#ffe08a', size=0.24, ink=0.6))
        rim = [spot(u, 0) for u in (0, 0.33, 0.66, 1)] + [spot(1, v) for v in (0.33, 0.66, 1)]
        exact(model, stalk([(p.x, p.z, -p.y, 0.038) for p in rim], 3, 7), metal(GOLD))

    for side in (-1, 1):
        def canvas(u, v):
            scallop = abs(math.sin(u * math.pi * 3))
            front, rear = 0.44 - 0.62 * u ** 1.4, -0.7 - 0.12 * u + 0.18 * scallop
            return G(side * (0.4 + 1.1 * u), 1.2 + 0.36 * u ** 0.8 + 0.14 * scallop * math.sin(v * math.pi), lerp(front, rear, v))
        for first, last, pair in ((0, 6, ('#d9b985', '#fffdf2')), (6, 9, ('#2453b4', '#8ab8ff'))):
            part = [[canvas(u / 9, v / 3) for u in range(first, last + 1)] for v in range(4)]
            shade = lambda at, way, edge, pair=pair, side=side: (mix(*pair, 0.55 + 0.45 * math.cos((abs(at.x) - 0.4) / 1.1 * TAU * 3)), 0)
            exact(model, facing(grid(part), G(side, 0, 0)), seen(shade, 'canvas', **({'motif': 'swirls', 'thread': '#ffe08a', 'size': 0.2, 'ink': 0.6} if first else {})), True)
        for u in (1 / 3, 2 / 3, 1):
            spots = [canvas(u, v) for v in (0, 0.5, 1)]
            exact(model, stalk([(p.x, p.z + 0.02, -p.y, 0.022) for p in spots], 3, 3), metal(BRASS))
        lead = [canvas(u, 0) for u in (0, 0.33, 0.66, 1)]
        exact(model, stalk([(p.x, p.z + 0.01, -p.y, 0.034) for p in lead], 4, 6), metal(GOLD))
        exact(model, stalk([(side * 0.38, 0.86, 0.3, 0.026), (lead[2].x, lead[2].z, -lead[2].y, 0.022)], 3, 2), metal(BRASS))

    for x, y, z in PROPELLERS:
        side = math.copysign(1, x)
        for i in range(3):
            a = i * TAU / 3
            s, c = math.sin(a), math.cos(a)
            turn = lambda p, q, d: G(x + p * c + q * s, y + q * c - p * s, z + d)
            blade = meshed('blade', [turn(-0.03, 0.03, 0.01), turn(0.03, 0.03, -0.01), turn(0.1, 0.24, -0.025), turn(0.05, 0.375, -0.02), turn(-0.05, 0.375, 0.02), turn(-0.085, 0.2, 0.025)], [(0, 1, 2, 5), (5, 2, 3, 4)])
            exact(model, faceted(blade), lambda at, way, edge, x=x, y=y: (mix('#ffb52e', '#fffaea', smooth(0.33, 0.25, math.hypot(at.x - x, at.z - y))), 0))
        exact(model, orb((x, y, z), (0.06, 0.06, 0.046), 6, 4), metal(GOLD, 0.1))
        exact(model, orb((x, y, z - 0.25), (0.115, 0.115, 0.19), 7, 5), cloth('#122457', '#4a78dc'))
        exact(model, placed(ring((0, 0, 0), BLADE + 0.055, BLADE + 0.055, 0.034, 14, 3), (x, y, z), (math.pi / 2, 0, 0)), metal(GOLD))
        exact(model, stalk([(side * 0.4, 0.58, 0.16, 0.055), (x, y, z - 0.26, 0.05)], 5, 2), metal(BRASS))
        for q in (-1, 1):
            exact(model, stalk([(x, y, z - 0.12, 0.018), (x, y + q * (BLADE + 0.05), z - 0.06, 0.018)], 3, 2), metal(BRASS))

    def cannon(a, b):
        def along(q, r):
            return (*[lerp(m, n, q) for m, n in zip(a, b)], r)
        exact(model, stalk([along(0, 0.075), along(0.9, 0.055)], 6, 2), metal(IRON, 0.12))
        exact(model, stalk([along(0.88, 0.085), along(1.06, 0.085)], 6, 2), metal(GOLD))
    for side in (-1, 1):
        for z in (-0.55, -0.1):
            cannon((side * 0.3, 0.6, z), (side * 0.72, 0.63, z + 0.14))

    size, base, ahead = 1.45, 0.76, 0.72
    here = Matrix.Translation(G(0, base, ahead)) @ Matrix.Scale(size, 4)
    man = lambda mesh: moved(mesh, here)
    navy = cloth('#14265e', '#4d7ce0')
    exact(model, man(lathe([(0.0, 0.2), (0.2, 0.17), (0.34, 0.125), (0.5, 0.17), (0.62, 0.1)], 9)), navy)
    exact(model, man(ring((0, 0.33, 0), 0.135, 0.135, 0.026, 9, 3, tall=0.04)), plain('#c91f2c'))
    exact(model, man(crate((0, 0.47, 0.145), (0.05, 0.1, 0.025), 0)), plain('#fff4dc'))
    cape = [[G((q - 0.5) * (0.34 + 0.46 * v), 0.62 - 0.56 * v, -0.12 - 0.3 * v - 0.05 * math.sin(q * math.pi * 3) * v) for q in (k / 6 for k in range(7))] for v in (0, 0.4, 0.8, 1)]
    exact(model, man(facing(grid(cape), G(0, 0.4, 1))), cloth('#7a121a', '#f0504a'))
    exact(model, man(orb((0, 0.75, 0.03), (0.135, 0.14, 0.13), 8, 6)), skin(('#9a5a3c', '#ffd0a4')))
    exact(model, man(orb((0, 0.745, 0.165), (0.032, 0.032, 0.04), 5, 4)), skin(('#b0523c', '#ffb48c')))
    for x in (-1, 1):
        exact(model, man(orb((x * 0.17, 0.6, 0), (0.095, 0.05, 0.095), 7, 4)), metal(GOLD, 0.12))
        exact(model, man(stalk([(x * 0.01, 0.715, 0.165, 0.032), (x * 0.09, 0.69, 0.16, 0.032), (x * 0.17, 0.75, 0.12, 0.006)], 4, 4)), whiskers('#d9cfc2', '#ffffff', 1, 2))
        exact(model, man(orb((x * 0.052, 0.785, 0.145), (0.02, 0.024, 0.018), 5, 4)), plain('#141424'))
    hat = [[G(math.sin(a) * r * 1.22, 0.85 + h + 0.07 * abs(math.sin(a)) ** 2 * (r > 0.17), math.cos(a) * r * 0.86 - 0.04) for a in (c * TAU / 12 for c in range(13))] for r, h in ((0.2, 0.0), (0.225, 0.05), (0.15, 0.16), (0.001, 0.23))]
    exact(model, man(facing(grid(hat), G(0, 0.6, 0))), lambda at, way, edge: (mix('#14265e', '#5a88ec', 0.25 + 0.6 * max(0, way.z)), 0))
    brim = [(p.x, p.z + 0.01, -p.y, 0.018) for p in hat[1]]
    exact(model, man(stalk(brim, 3, 13)), metal(GOLD, 0.1))
    exact(model, man(orb((0, 0.94, 0.16), (0.045, 0.045, 0.02), 6, 4)), light('#e0381e', '#ffb067'))
    for i in range(3):
        exact(model, man(spike((0.08, 1.0, -0.02), (0.24 + i * 0.07, 1.27 - i * 0.06, -0.14 - i * 0.05), 0.05, (0.0, 0.06, 0), 0.4)), plain('#ffffff', 0.1))
    exact(model, man(stalk([(0.15, 0.57, 0, 0.058), (0.27, 0.58, 0.08, 0.052), (0.35, 0.68, 0.17, 0.045)], 6, 4)), navy)
    exact(model, man(stalk([(-0.15, 0.57, 0, 0.058), (-0.29, 0.46, 0.03, 0.052), (-0.17, 0.36, 0.13, 0.045)], 6, 4)), navy)
    exact(model, man(orb((0.36, 0.7, 0.19), (0.055, 0.055, 0.055), 6, 4)), plain('#fff4dc'))
    exact(model, man(ring((0.37, 0.72, 0.2), 0.06, 0.06, 0.014, 7, 3, (0.6, 0, 0))), metal(GOLD))
    exact(model, man(stalk([(0.36, 0.7, 0.2, 0.024), (0.47, 0.92, 0.38, 0.026), (0.53, 1.16, 0.44, 0.004)], 4, 4, 0.4)), metal(STEEL, 0.25))
    print('commodore', model.exact, 'kept exact')
    return model.build('commodore', BUDGET)


BOSSES = [huntsman, apothecary, harpooner, smith, commodore]

if __name__ == '__main__':
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    models = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'packages', 'client', 'public', 'models')
    for build in BOSSES:
        if wanted and build.__name__ not in wanted:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        data = build()
        for thing in list(bpy.data.objects):
            bpy.data.objects.remove(thing)
        saved(textured(data), models, 768, 80)
