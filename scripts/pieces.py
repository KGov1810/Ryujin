import json
import math
import os
import struct

import bmesh
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

OUTPUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'packages', 'client', 'public', 'effects', 'pieces.glb')
TAU = math.tau
RAYS = 72
SIGHT = Vector((0, -math.cos(1.07), math.sin(1.07)))
LIFT = Vector((0, SIGHT.z, -SIGHT.y))
RIGHT = Vector((1, 0, 0))
UP = Vector((0, 0, 1))
SHADE = np.array((0.42, 0.4, 0.54))
LEAST_GLOW = 0.14
SMOOTH = 180


def lerp(low, high, share):
    return low + (high - low) * share


def smooth(low, high, value):
    share = min(1, max(0, (value - low) / (high - low)))
    return share * share * (3 - 2 * share)


def tone(color):
    if not isinstance(color, str):
        return np.asarray(color, float)
    parts = np.array([int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(parts <= 0.04045, parts / 12.92, ((parts + 0.055) / 1.055) ** 2.4)


def mix(first, second, share):
    return lerp(tone(first), tone(second), min(1, max(0, share)))


def ramp(value, *stops):
    for (low, first), (high, second) in zip(stops, stops[1:]):
        if value <= high:
            return mix(first, second, (value - low) / (high - low))
    return tone(stops[-1][1])


def polar(angle, away, height=0.0):
    return Vector((math.cos(angle) * away, math.sin(angle) * away, height))


def screen(x, y, near=0.0):
    return RIGHT * x + LIFT * y + SIGHT * near


def bend(points, count):
    points = [Vector(point) for point in points]
    result = []
    for step in range(count):
        place = step / (count - 1) * (len(points) - 1)
        i = min(int(place), len(points) - 2)
        q = place - i
        a, b, c, d = (points[min(max(i + k, 0), len(points) - 1)] for k in (-1, 0, 1, 2))
        result.append((2 * b + (c - a) * q + (2 * a - 5 * b + 4 * c - d) * q * q + (3 * b - a - 3 * c + d) * q**3) / 2)
    return result


def rows(count, wide, closed=False):
    last = wide if closed else wide - 1
    return [(i * wide + j, i * wide + (j + 1) % wide, (i + 1) * wide + (j + 1) % wide, (i + 1) * wide + j) for i in range(count - 1) for j in range(last)]


def lathe(profile, sides, turn=0.0):
    points = [polar(k / sides * TAU + turn, away, height) for away, height in profile for k in range(sides)]
    return points, rows(len(profile), sides, True)


def globe(sides=8, rings=6, size=(1, 1, 1)):
    points, faces = lathe([(math.sin(i / rings * math.pi), -math.cos(i / rings * math.pi)) for i in range(rings + 1)], sides)
    return [Vector((p.x * size[0], p.y * size[1], p.z * size[2])) for p in points], faces


def tube(path, widths, sides=6, flat=1.0, up=UP):
    path = [Vector(point) for point in path]
    points = []
    for i, at in enumerate(path):
        along = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = along.cross(up if abs(along.dot(up)) < 0.98 else Vector((0, 1, 0.1))).normalized()
        other = side.cross(along)
        points += [at + (side * math.cos(k / sides * TAU) + other * math.sin(k / sides * TAU) * flat) * widths[i] for k in range(sides)]
    return points, rows(len(path), sides, True) + [tuple(range(sides))[::-1], tuple(range(len(points) - sides, len(points)))]


def hull(points, bevel=0.0):
    mesh = bmesh.new()
    for point in points:
        mesh.verts.new(point)
    bmesh.ops.convex_hull(mesh, input=mesh.verts)
    bmesh.ops.dissolve_limit(mesh, angle_limit=0.12, verts=mesh.verts, edges=mesh.edges)
    if bevel:
        bmesh.ops.bevel(mesh, geom=mesh.edges[:], offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
    mesh.verts.index_update()
    result = [v.co.copy() for v in mesh.verts], [tuple(v.index for v in face.verts) for face in mesh.faces]
    mesh.free()
    return result


def box(low, high):
    return [Vector((x, y, z)) for x in (low[0], high[0]) for y in (low[1], high[1]) for z in (low[2], high[2])]


def rock(rng, size, at=(0, 0, 0)):
    points = [Vector(rng.normal(size=3)).normalized() for _ in range(11)]
    return hull([Vector(at) + Vector((p.x * size, p.y * size, p.z * size * 0.8)) for p in points])


def corners_of(faces):
    for face in faces:
        for i in range(1, len(face) - 1):
            yield face[0], face[i], face[i + 1]


class Piece:
    def __init__(self, seed=1, ground=True, reach=0.45):
        self.rng = np.random.default_rng(seed)
        self.parts = []
        self.ground = ground
        self.reach = reach

    def add(self, shape, color, glow=0.0, alpha=1.0, crease=0, vary=0.0, open_=False, place=None):
        points, faces = shape
        points = np.array([place @ point if place else point for point in points], float)
        triangles = np.array([t for t in corners_of(faces)], int)
        a, b, c = (points[triangles[:, k]] for k in range(3))
        areas = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        triangles = triangles[areas > 1e-9]
        a, b, c = (points[triangles[:, k]] for k in range(3))
        outward = np.cross(b - a, c - a)
        middle = points.mean(0)
        turned = (outward @ np.array(SIGHT)).sum() if open_ else (outward * (a - middle)).sum()
        if turned < 0:
            triangles = triangles[:, ::-1]
        source = np.repeat(np.arange(len(faces)), [len(face) - 2 for face in faces])[areas > 1e-9]
        shades = 1 + self.rng.uniform(-vary, vary, len(faces))
        self.parts.append((points, triangles, color, glow, alpha, crease, shades[source]))

    def build(self, fit):
        everything = np.concatenate([part[0] for part in self.parts])
        low, high = everything.min(0), everything.max(0)
        sides = high - low
        scale = {'height': np.full(3, 1 / sides[2]), 'width': np.full(3, 1 / max(sides[0], sides[1])), 'cube': 1 / sides}[fit]
        shift = np.array((0, 0, low[2])) if fit != 'cube' else np.array((*((low + high) / 2)[:2], low[2]))
        natural = 1 / max(sides)
        tree = self.tree(everything, low[2] if self.ground else None)
        lists = [[] for _ in range(5)]
        for points, triangles, color, glow, alpha, crease, shades in self.parts:
            normals = np.cross(points[triangles[:, 1]] - points[triangles[:, 0]], points[triangles[:, 2]] - points[triangles[:, 0]])
            units = normals / np.linalg.norm(normals, axis=1, keepdims=True)
            keys = np.unique(np.round(points / natural, 6), axis=0, return_inverse=True)[1].ravel()
            around = {}
            for index, triangle in enumerate(triangles):
                for corner in triangle:
                    around.setdefault(keys[corner], []).append(index)
            light = {}
            for index, triangle in enumerate(triangles):
                for corner in triangle:
                    near = [other for other in around[keys[corner]] if other == index or units[other] @ units[index] > math.cos(math.radians(crease)) - 1e-4]
                    normal = normals[near].sum(0)
                    normal = normal / max(np.linalg.norm(normal), 1e-12)
                    key = (corner, *np.round(normal, 3))
                    if key not in light:
                        inside = points[triangle].mean(0) * 0.12 + points[corner] * 0.88
                        light[key] = self.open_sky(tree, inside, normal, 1 / natural)
                    paint = color(Vector(points[corner]), Vector(normal)) if callable(color) else tone(color if isinstance(color, (str, np.ndarray)) else color[corner])
                    shine = max(LEAST_GLOW, glow[corner] if hasattr(glow, '__len__') else glow)
                    lit = lerp(SHADE + (1 - SHADE) * light[key], 1, shine) * (1 + 0.1 * normal[2] * (1 - shine)) * shades[index]
                    slope = normal / scale
                    for values, value in zip(lists, (points[corner] * scale - shift * scale, slope / np.linalg.norm(slope), np.clip(tone(paint) * lit, 0, 1), alpha[corner] if hasattr(alpha, '__len__') else alpha, shine)):
                        values.append(value)
        return self.weld([np.array(values, float) for values in lists]), sides * scale

    def tree(self, everything, floor):
        points, triangles, start = [], [], 0
        for part in self.parts:
            points += [Vector(p) for p in part[0]]
            triangles += [tuple(int(k) + start for k in triangle) for triangle in part[1]]
            start += len(part[0])
        if floor is not None:
            far = float(np.abs(everything).max()) * 6
            points += [Vector((x * far, y * far, floor)) for x, y in ((-1, -1), (1, -1), (0, 2))]
            triangles.append((start, start + 1, start + 2))
        return BVHTree.FromPolygons(points, triangles)

    def open_sky(self, tree, at, normal, size):
        normal = Vector(normal)
        turn = normal.to_track_quat('Z', 'Y')
        start = Vector(at) + normal * size * 0.004
        free = 0.0
        for i in range(RAYS):
            height = math.sqrt(1 - (i + 0.5) / RAYS)
            way = turn @ polar(i * 2.399963, math.sqrt(1 - height * height), height)
            away = tree.ray_cast(start, way, size * self.reach)[3]
            free += 1 if away is None else (away / (size * self.reach)) ** 1.5 * 0.7
        return free / RAYS

    def weld(self, lists):
        position, normal, color, alpha, glow = lists
        position = np.stack([position[:, 0], position[:, 2], -position[:, 1]], 1).astype(np.float32)
        normal = np.stack([normal[:, 0], normal[:, 2], -normal[:, 1]], 1)
        packed = [position, np.round(np.c_[normal, np.zeros(len(normal))] * 127).astype(np.int8), np.round(np.c_[color, alpha] * 65535).astype(np.uint16), np.round(glow[:, None], 2).astype(np.float32)]
        keys = np.c_[np.round(position, 5), packed[1], packed[2] // 200, packed[3]]
        first, index = np.unique(keys, axis=0, return_index=True, return_inverse=True)[1:]
        return [values[first] for values in packed], index.ravel().astype(np.uint16)


def pack(pieces):
    tables = [('POSITION', 5126, 'VEC3', 12), ('NORMAL', 5120, 'VEC3', 4), ('COLOR_0', 5123, 'VEC4', 8), ('_GLOW', 5126, 'SCALAR', 4)]
    streams = [b''] * 5
    accessors, meshes = [], []
    for name, (columns, index) in pieces.items():
        attributes = {}
        for view, ((label, component, kind, stride), values) in enumerate(zip(tables, columns)):
            accessor = {'bufferView': view, 'byteOffset': len(streams[view]), 'componentType': component, 'count': len(values), 'type': kind}
            if label in ('NORMAL', 'COLOR_0'):
                accessor['normalized'] = True
            if label == 'POSITION':
                accessor |= {'min': values.min(0).tolist(), 'max': values.max(0).tolist()}
            attributes[label] = len(accessors)
            accessors.append(accessor)
            streams[view] += values.tobytes()
        accessors.append({'bufferView': 4, 'byteOffset': len(streams[4]), 'componentType': 5123, 'count': len(index), 'type': 'SCALAR'})
        streams[4] += index.tobytes()
        meshes.append({'name': name, 'primitives': [{'attributes': attributes, 'indices': len(accessors) - 1}]})
    views, start = [], 0
    for i, stream in enumerate(streams):
        view = {'buffer': 0, 'byteOffset': start, 'byteLength': len(stream), 'target': 34962 if i < 4 else 34963}
        if i < 4:
            view['byteStride'] = tables[i][3]
        views.append(view)
        streams[i] += b'\0' * (-len(stream) % 4)
        start += len(streams[i])
    names = list(pieces)
    tree = {
        'asset': {'version': '2.0', 'generator': 'scripts/pieces.py'},
        'extensionsUsed': ['KHR_mesh_quantization'],
        'extensionsRequired': ['KHR_mesh_quantization'],
        'scene': 0,
        'scenes': [{'nodes': list(range(len(names)))}],
        'nodes': [{'name': name, 'mesh': i} for i, name in enumerate(names)],
        'meshes': meshes,
        'accessors': accessors,
        'bufferViews': views,
        'buffers': [{'byteLength': start}],
    }
    text = json.dumps(tree, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    body = b''.join(streams)
    return struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(body)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(body), b'BIN\0') + body


def patches(color, other, scale=3.0, amount=0.5):
    return lambda point, _: mix(color, other, smooth(0.35, 0.65, noise.noise(point * scale) * 0.6 + amount))


def column():
    piece = Piece(3)
    six = ((1, 0), (0.52, 0.9), (-0.48, 0.94), (-1, 0.06), (-0.55, -0.9), (0.5, -0.94))
    levels = ((1.04, 0), (1, 0.3), (0.93, 0.315), (1, 0.33), (0.97, 0.63), (0.89, 0.645), (0.96, 0.66), (0.95, 0.94), (0.85, 1))
    points = [Vector((x * k * 0.27 + 0.012 * math.sin(i * 2.1), y * k * 0.27, z + (0.05 * x + 0.03 * y) * (i > 6))) for i, (k, z) in enumerate(levels) for x, y in six]

    def paint(point, normal):
        base = ramp(point.z, (0, '#9a917c'), (0.25, '#bdb299'), (0.9, '#d3cab2'), (1, '#e4dcc6'))
        moss = smooth(0.1, 0.5, noise.noise(point * 4.3) + 0.25 - point.z * 0.9)
        return mix(base, '#97a86f', moss * 0.7) * (1.06 if normal.z > 0.5 else 1)

    piece.add((points, rows(len(levels), 6, True) + [tuple(range(48, 54))]), paint, vary=0.13)
    return piece, 'height'


def block():
    piece = Piece(8)
    points = [point + Vector(piece.rng.uniform(-0.05, 0.05, 3)) for point in box((-0.6, -0.36, 0), (0.6, 0.36, 0.52))]
    points += [Vector((-0.62, -0.1, 0.3)), Vector((0.63, 0.08, 0.2)), Vector((0.1, -0.41, 0.33)), Vector((-0.15, 0.4, 0.25))]
    piece.add(hull(points, 0.05), lambda point, normal: mix(ramp(point.z, (0, '#a39a84'), (0.55, '#e0d7be')), '#a9b487', smooth(0.2, 0.6, noise.noise(point * 3 + Vector((3, 1, 0))) + 0.15) * 0.45), vary=0.09)
    for x, y, turn in ((-0.22, -0.392, 0.5), (0.3, -0.385, -0.7)):
        way = Vector((math.sin(turn), 0, math.cos(turn)))
        piece.add(tube([Vector((x, y, 0.27)) - way * 0.13, Vector((x + 0.03, y - 0.006, 0.27)), Vector((x, y, 0.27)) + way * 0.14], (0.002, 0.014, 0.002), 3), '#6d6453')
    return piece, 'cube'


def rib(piece, start, end, width, height, color, sides=4, ends=True):
    along = (end - start).normalized()
    side = along.cross(UP).normalized()
    over = side.cross(along)
    ring = [side * math.cos(k / sides * math.pi) * width + over * math.sin(k / sides * math.pi) * height for k in range(sides + 1)]
    points = [at + step for at in (start, end) for step in ring]
    count = sides + 1
    piece.add((points, rows(2, count) + [tuple(range(count)), tuple(range(count, 2 * count))] * ends), color, crease=50, open_=True)


SLATE = '#70727f'
SLATE_TOP = '#9ea2b0'


def roofing(point, _):
    return ramp(point.z, (0, '#5c5d6a'), (0.3, SLATE), (0.6, SLATE_TOP))


def tile():
    piece = Piece(4, ground=False)
    section = [(-0.6, 0), (-0.6, 0.1), (0, 0.46), (0.6, 0.1), (0.6, 0)]
    points = [Vector((x, y, z)) for x in (-0.5, 0.5) for y, z in section]
    piece.add((points, rows(2, 5, True) + [tuple(range(5)), tuple(range(5, 10))]), lambda point, _: ramp(point.z, (0, '#4a4a56'), (0.1, '#555663'), (0.46, '#7d808d')))
    for i in range(3):
        x = (i + 0.5) / 3 - 0.5
        for side in (-1, 1):
            rib(piece, Vector((x, side * 0.05, 0.43)), Vector((x, side * 0.62, 0.09)), 0.085, 0.1, roofing)
            piece.add(tube([Vector((x, side * 0.6, 0.12)), Vector((x, side * 0.645, 0.1))], (0.085, 0.085), 6), '#b4b8c4')
    rib(piece, Vector((-0.5, 0, 0.43)), Vector((0.5, 0, 0.43)), 0.12, 0.17, lambda point, _: ramp(point.z, (0.43, SLATE), (0.6, '#b9bdc9')))
    return piece, 'cube'


def tower():
    piece = Piece(6)
    half = lambda z: 0.8 + 0.3 * (1 - z / 1.6) ** 1.8
    for course in range(3):
        low, high = course * 0.533, (course + 1) * 0.533
        for side in range(4):
            turn = Matrix.Rotation(side * TAU / 4, 3, 'Z')
            joint = 0.24 if course % 2 else -0.2
            for left, right in ((-1, joint), (joint, 1)):
                corners = [turn @ Vector((x * half(z), -half(z), z)) for x, z in ((left, low), (right, low), (right, high), (left, high))]
                inner = [corners[k].lerp(corners[(k + 2) % 4], 0.06) + turn @ Vector((0, -0.045, 0)) for k in range(4)]
                stone = mix('#a59d88', '#ddd4bb', piece.rng.uniform())
                piece.add((corners, [(0, 1, 2, 3)]), stone * 0.4)
                piece.add((inner, [(0, 1, 2, 3)]), [stone * 0.8] * 2 + [stone * 1.1] * 2)
    piece.add((box((-0.8, -0.8, 1.55), (0.8, 0.8, 1.6)), [(1, 5, 7, 3)]), '#8f8874')
    walls = [polar(k * TAU / 4 + TAU / 8, 0.6 * math.sqrt(2), z) for z in (1.55, 2.3) for k in range(4)]
    piece.add((walls, rows(2, 4, True)), lambda point, _: ramp(point.z, (1.55, '#e9e0cc'), (2.3, '#fffaf0')))
    for side in range(4):
        turn = Matrix.Rotation(side * TAU / 4, 3, 'Z')
        for x in (-0.33, 0, 0.33):
            piece.add(([turn @ Vector((x + a * 0.09, -0.606, 1.95 + b * 0.16)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)]), '#3a3440')
        edge = lambda q: 2.24 + 0.2 * abs(q) ** 2.4
        steps = (-1, -0.5, 0, 0.5, 1)
        low = [turn @ Vector((q * 1.05, -1.02 - 0.07 * abs(q) ** 3, edge(q))) for q in steps]
        middle = [turn @ Vector((q * 0.5, -0.5, 2.62 + 0.03 * abs(q))) for q in steps]
        top = turn @ Vector((0, 0, 3.12))
        under = [point - UP * 0.1 for point in low]
        net = low + middle + [top] + under
        faces = rows(2, 5) + [(5 + k, 6 + k, 10) for k in range(4)] + [(11 + k, 12 + k, k + 1, k) for k in range(4)]
        piece.add((net, faces), lambda point, _: ramp(point.z, (2.1, '#3f3f4b'), (2.25, '#5d5e6b'), (3.1, '#8d909e')), crease=30, open_=False)
        for q in (-0.55, 0, 0.55):
            start = turn @ Vector((q * 1.05, -1.04, edge(q) + 0.01))
            end = turn @ Vector((q * 0.34, -0.36, 2.76))
            rib(piece, start, end, 0.075, 0.09, lambda point, _: ramp(point.z, (2.2, '#8f93a1'), (2.8, '#a9adba')), 2, False)
        path = bend([turn @ Vector((1.16, -1.16, 2.5)), low[4] + UP * 0.04, turn @ Vector((0.5, -0.5, 2.7)), top], 3)
        piece.add(tube(path, (0.05, 0.1, 0.1), 4), lambda point, _: ramp(point.z, (2.3, '#a5a9b7'), (3.1, '#c3c6d1')), crease=60)
    piece.add(lathe([(0.16, 3.02), (0.2, 3.16), (0.07, 3.26), (0.12, 3.36), (0, 3.52)], 6), '#f0c566', crease=60)
    return piece, 'height'


def agaric(shades):
    piece = Piece(5)
    stem = bend([(0.05, -0.3, 0), (-0.03, -0.04, 0.38), (0.03, 0.4, 0.78)], 5)
    piece.add(tube(stem, (0.15, 0.1, 0.085, 0.09, 0.12), 8), lambda point, _: ramp(point.z, (0, '#a8b384'), (0.25, '#eef0cf'), (0.7, '#fffbe6')), glow=0.35, crease=SMOOTH)
    place = Matrix.Translation((0.03, 0.42, 0.74)) @ Matrix.Rotation(-0.25, 4, 'X') @ Matrix.Diagonal((0.92, 0.92, 0.5, 1))
    profile = [(0, 0.5), (0.24, 0.465), (0.44, 0.33), (0.545, 0.12), (0.56, -0.02), (0.5, -0.07), (0.12, 0.04)]
    points, faces = lathe(profile, 14)
    piece.add((points, faces), [tone(shades[i // 14]) for i in range(len(points))], crease=70, place=place)
    for angle, share, size in ((-1.4, 0.3, 0.115), (0.2, 0.62, 0.1), (1.6, 0.45, 0.1), (2.75, 0.62, 0.115), (-2.35, 0.95, 0.09), (-0.62, 1.02, 0.085), (-1.55, 1.12, 0.075)):
        steep = share * 1.15
        out = Vector((math.cos(angle) * math.sin(steep), math.sin(angle) * math.sin(steep), math.cos(steep)))
        at = Vector((out.x * 0.555, out.y * 0.555, out.z * 0.5))
        spot = Matrix.Translation(at) @ out.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        piece.add(([Vector((0, 0, 0.035))] + [polar(k / 6 * TAU, size, -0.012) for k in range(6)], [(0, k + 1, (k + 1) % 6 + 1) for k in range(6)]), '#f4ffb0', glow=0.55, crease=SMOOTH, place=place @ spot, open_=True)
    return piece, 'height'


def mushroom():
    return agaric(['#c79bff', '#b884f7', '#9c5fe6', '#7b3fc4', '#5a2a99', '#d7f59a', '#8fbf4a'])


def toadstool():
    return agaric(['#ff9be0', '#f47fd2', '#df58ba', '#b93a9c', '#852274', '#d7f59a', '#8fbf4a'])


def bubble():
    piece = Piece(2, ground=False)
    points, faces = globe(16, 10, (0.5, 0.5, 0.5))
    tint = [mix(ramp(p.z, (-0.5, '#b4e58e'), (0.1, '#dcffb8'), (0.5, '#f6ffe6')), '#d9b8ff', smooth(0.05, 0.4, noise.noise(p * 3)) * 0.8) for p in points]
    piece.add((points, faces), tint, glow=0.45, alpha=[0.2 + 0.26 * smooth(0.1, -0.5, p.z) for p in points], crease=SMOOTH)
    for turn, lift, wide, high in ((-0.55, 0.5, 0.24, 0.13), (-0.17, 0.27, 0.07, 0.06)):
        centre = (SIGHT + RIGHT * turn + LIFT * lift).normalized()
        side = centre.cross(UP).normalized()
        top = side.cross(centre)
        ring = [(centre + side * math.cos(k / 10 * TAU) * wide + top * (math.sin(k / 10 * TAU) * high + math.cos(k / 10 * TAU) ** 2 * -0.06)).normalized() * 0.507 for k in range(10)]
        piece.add(([centre * 0.51] + ring, [(0, k + 1, (k + 1) % 10 + 1) for k in range(10)]), '#ffffff', glow=1, alpha=[0.95] + [0.75] * 10, open_=True)
    return piece, 'height'


def blade(length, wide, notch=0.0, cup=0.3, tall=5, across=5, droop=0.0, peak=0.6, sharp=0.75):
    points = []
    for i in range(tall):
        q = i / (tall - 1)
        spread = wide * math.sin(math.pi * min(1, q ** peak * 0.94 + 0.03)) ** sharp
        for j in range(across):
            s = j / (across - 1) * 2 - 1
            points.append(Vector((s * spread, length * (q - notch * (1 - abs(s)) * q**6), cup * (q * q * 0.5 + s * s * spread) - droop * q**3)))
    return points, rows(tall, across)


def blossom():
    piece = Piece(7, ground=False)
    tilt = Vector((0, -0.42, 1)).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for k in range(5):
        shape = blade(0.5, 0.235, notch=0.16, cup=0.34, tall=6, across=5, peak=0.72, sharp=0.62)
        paint = [ramp(p.y / 0.5, (0, '#e8788f'), (0.22, '#f9b9c4'), (0.5, '#ffe9ec'), (1, '#ffffff')) * (0.86 if abs(p.x) < 0.01 and p.y < 0.4 else 1) for p in shape[0]]
        lift = Matrix.Rotation(k * TAU / 5 + 0.05, 4, 'Z') @ Matrix.Translation((0, 0.02, 0.01 * (k % 2))) @ Matrix.Rotation(0.12 + 0.07 * (k % 2), 4, 'X') @ Matrix.Rotation(0.1, 4, 'Y')
        piece.add(shape, paint, glow=0.12, crease=SMOOTH, open_=True, place=tilt @ lift)
    piece.add(lathe([(0.085, 0), (0.08, 0.04), (0.045, 0.075), (0, 0.08)], 8), '#ffc43a', glow=0.3, crease=SMOOTH, place=tilt)
    for k in range(7):
        foot = polar(k / 7 * TAU, 0.05, 0.03)
        tip = polar(k / 7 * TAU, 0.15, 0.1)
        piece.add(tube([foot, tip], (0.008, 0.006), 3), '#fff0b8', place=tilt)
        piece.add(globe(4, 2, (0.022, 0.022, 0.02)), '#ffb21e', glow=0.4, crease=SMOOTH, place=tilt @ Matrix.Translation(tip))
    return piece, 'width'


def spirit():
    piece = Piece(9)
    lean = Matrix.Rotation(-0.62, 4, 'X')
    piece.add(lathe([(0, 0), (0.16, 0.02), (0.2, 0.13), (0.15, 0.32), (0.09, 0.46)], 9), lambda point, _: ramp(point.z, (0, '#a8dca0'), (0.2, '#d5f3cb'), (0.4, '#f4ffee')), glow=0.25, crease=SMOOTH, place=lean)
    for side in (-1, 1):
        piece.add(tube([(side * 0.12, -0.02, 0.32), (side * 0.25, -0.07, 0.3), (side * 0.32, -0.1, 0.42)], (0.05, 0.045, 0.03), 5), '#e9fce0', glow=0.25, crease=SMOOTH, place=lean)
        piece.add(globe(6, 3, (0.075, 0.11, 0.06)), '#b9e6ae', glow=0.15, crease=SMOOTH, place=lean @ Matrix.Translation((side * 0.1, -0.1, 0.05)))
    points, faces = globe(12, 8, (0.34, 0.3, 0.29))
    points = [Vector((p.x * (1 + 0.1 * math.sin(p.z * 9 + 1)), p.y, p.z + 0.05 * p.x)) for p in points]
    face = lean @ Matrix.Translation((0, -0.01, 0.67)) @ Matrix.Rotation(-0.12, 4, 'X') @ Matrix.Rotation(0.1, 4, 'Y')
    piece.add((points, faces), lambda point, _: ramp(point.z, (0.36, '#b4e3aa'), (0.55, '#eefce7'), (0.8, '#ffffff')), glow=0.25, crease=SMOOTH, place=face)
    for x, z, size in ((-0.125, 0.02, 0.05), (0.13, 0.035, 0.036), (0.01, -0.085, 0.018)):
        out = -math.sqrt(max(0.01, 1 - (x / 0.34) ** 2 - (z / 0.29) ** 2)) * 0.3 - 0.014
        ring = [Vector((x + math.cos(k / 8 * TAU) * size, out + (0.012 + size * 0.22), z + math.sin(k / 8 * TAU) * size * 1.15)) for k in range(8)]
        piece.add(([Vector((x, out, z))] + ring, [(0, k + 1, (k + 1) % 8 + 1) for k in range(8)]), '#24402c', glow=0.4, open_=True, crease=SMOOTH, place=face)
    piece.add(tube([(0, 0.0, 0.93), (0.02, 0.0, 1.03)], (0.018, 0.012), 4), '#7fc04a', place=lean)
    for side in (-1, 1):
        shape = blade(0.22, 0.1, cup=0.2, tall=4, across=3)
        turn = lean @ Matrix.Translation((0.02, 0.0, 1.02)) @ Matrix.Rotation(-side * 1.25 - 0.1, 4, 'Z') @ Matrix.Rotation(0.7, 4, 'X')
        piece.add(shape, [ramp(p.y, (0, '#6fae3a'), (0.2, '#c4f07a')) for p in shape[0]], crease=SMOOTH, open_=True, place=turn)
    return piece, 'height'


def leaf():
    piece = Piece(10, ground=False)
    count, across = 11, 7
    path = bend([(0, 0.0, 0), (0.0, -0.3, 0.2), (0.03, -0.66, 0.24), (0.1, -1.0, 0.08)], count)
    points, paint = [], []
    for i, at in enumerate(path):
        q = i / (count - 1)
        spread = 0.31 * math.sin(math.pi * max(0, (q - 0.06) / 0.94) ** 0.8) ** 1.05 + 0.016 * (1 - q)
        along = (path[min(i + 1, count - 1)] - path[max(i - 1, 0)]).normalized()
        over = RIGHT.cross(along).normalized() * -1
        for j in range(across):
            s = j / (across - 1) * 2 - 1
            ripple = 0.022 * (1 if (i + abs(j - 3)) % 2 else -1) * (0.2 < abs(s) < 0.9) * (0.15 < q < 0.95)
            points.append(at + RIGHT * s * spread + along * abs(s) * -0.05 + over * (abs(s) * spread * 0.38 + ripple))
            base = ramp(q, (0, '#5d9c3a'), (0.4, '#8fd04c'), (0.85, '#bdea66'), (1, '#e2f58c'))
            paint.append(tone('#eefabc') if s == 0 else base * (1.08 if ripple > 0 else 0.84))
    piece.add((points, rows(count, across)), paint, glow=0.2, crease=35, open_=True)
    piece.add(tube([(0, 0.06, 0.0), (0, -0.05, 0.035), (0, -0.2, 0.13)], (0.02, 0.022, 0.012), 5), '#cfe88f', crease=SMOOTH)
    return piece, 'width'


def lotus():
    piece = Piece(11, reach=0.18)
    for layer, (count, length, wide, raised, first) in enumerate(((7, 0.52, 0.17, 0.3, 0.0), (6, 0.42, 0.145, 0.62, 0.5), (5, 0.29, 0.1, 0.92, 0.2))):
        for k in range(count):
            shape = blade(length, wide, cup=0.62, tall=7, across=5, droop=0.1 if layer == 0 else 0.02, peak=0.8, sharp=0.85)
            paint = []
            for p in shape[0]:
                q = p.y / length
                base = ramp(q, (0, '#f07c12'), (0.35, '#ffa826'), (0.75, '#ffcb52'), (1, '#ffeaa0'))
                rim = smooth(0.55, 1, abs(p.x) / (wide + 1e-6))
                paint.append(mix(base, '#fff1b0', rim * 0.6) * (0.86 if abs(p.x) < 1e-4 and q < 0.85 else 1))
            turn = Matrix.Rotation((k + first) / count * TAU + 0.12 * math.sin(k * 4), 4, 'Z') @ Matrix.Translation((0, 0.035, 0.03 + 0.012 * layer)) @ Matrix.Rotation(raised * 0.8 + 0.05 * math.sin(k * 3), 4, 'X')
            piece.add(shape, paint, glow=0.4, crease=SMOOTH, open_=True, place=turn)
    piece.add(lathe([(0.03, 0.02), (0.075, 0.1), (0.085, 0.15), (0.06, 0.165), (0, 0.16)], 12), lambda point, _: ramp(point.z, (0.02, '#7a9a35'), (0.15, '#d9e06a')), crease=50)
    for k in range(6):
        piece.add(globe(5, 2, (0.013, 0.013, 0.012)), '#8d7a1e', crease=SMOOTH, place=Matrix.Translation(polar(k / 6 * TAU, 0.045, 0.166)))
    for k in range(16):
        angle = k / 16 * TAU
        tip = polar(angle, 0.15 + 0.02 * (k % 2), 0.17 + 0.03 * (k % 3))
        piece.add(tube([polar(angle, 0.07, 0.05), tip], (0.006, 0.005), 3), '#ffe27a', glow=0.3)
        piece.add(globe(5, 2, (0.015, 0.015, 0.02)), '#fff6c4', glow=0.5, crease=SMOOTH, place=Matrix.Translation(tip))
    return piece, 'width'


def thorn():
    piece = Piece(12)
    for path, width in ((((0, 0.05, 0), (-0.05, 0.06, 0.4), (0.02, -0.02, 0.75), (0.22, -0.16, 1)), 0.15), (((0.14, 0, 0), (0.24, -0.02, 0.2), (0.4, -0.08, 0.36)), 0.085), (((-0.12, -0.03, 0), (-0.23, -0.07, 0.24), (-0.38, -0.16, 0.44)), 0.095)):
        count = 7 if width > 0.1 else 5
        points, faces = tube(bend(path, count), [width * (1 - i / (count - 1)) ** 0.75 + 0.002 for i in range(count)], 7)
        high = path[-1][2]
        piece.add((points, faces), [ramp(max(0, p.z) / high, (0, '#7fa53a'), (0.22, '#c9c86a'), (0.5, '#ffe9ae'), (1, '#fffdf0')) for p in points], glow=0.28, crease=35, vary=0.05)
    points, faces = lathe([(0.3, 0), (0.24, 0.07), (0.1, 0.12), (0, 0.13)], 9)
    piece.add(([Vector((p.x * 1.05, p.y * 0.7, p.z)) for p in points], faces), lambda point, _: ramp(point.z, (0, '#54702c'), (0.12, '#86a548')), crease=40, vary=0.1)
    return piece, 'height'


def grave():
    piece = Piece(13)
    arch = [(-0.34, 0), (0.34, 0), (0.33, 0.64)] + [(math.cos(k / 6 * math.pi) * 0.33, 0.66 + math.sin(k / 6 * math.pi) * 0.3) for k in range(1, 6)] + [(-0.33, 0.64)]
    lean = Matrix.Rotation(-0.1, 4, 'X') @ Matrix.Rotation(0.05, 4, 'Y')
    rings = [[(x * k, y, 0.46 + (z - 0.46) * k) for x, z in arch] for y, k in ((-0.12, 0.9), (-0.085, 1), (0.1, 1), (0.12, 0.92))]
    points = [Vector(p) for ring in rings for p in ring]
    count = len(arch)

    def paint(point, normal):
        base = ramp(point.z, (0, '#7f857e'), (0.5, '#a9b0a8'), (0.96, '#d3d9d0'))
        return mix(base, '#7f9a5a', smooth(0.05, 0.4, noise.noise(point * 3.6 + Vector((5, 0, 2))) + 0.1 + 0.25 * (0.45 - point.z)) * 0.75)

    piece.add((points, rows(4, count, True) + [tuple(range(count)), tuple(range(3 * count, 4 * count))]), paint, place=lean, vary=0.05)
    for a, b in (((-0.15, 0.66), (0.15, 0.7)), ((-0.17, 0.51), (0.17, 0.55)), ((-0.03, 0.82), (0.04, 0.36))):
        start, end = (Vector((x, -0.127, z)) for x, z in (a, b))
        side = (end - start).cross(Vector((0, 1, 0))).normalized() * 0.026
        piece.add(([start - side, end - side * 0.6, end + side * 0.6, start + side], [(0, 1, 2, 3)]), '#5dffa6', glow=1, open_=True, place=lean)
    points, faces = lathe([(0.5, 0), (0.4, 0.07), (0.22, 0.12), (0, 0.12)], 11)
    points = [Vector((p.x * (1 + 0.12 * math.sin(i * 2.3)), p.y * 0.66 - 0.06, p.z)) for i, p in enumerate(points)]
    piece.add((points, faces), lambda point, _: ramp(point.z, (0, '#4c3524'), (0.12, '#80603f')), vary=0.12)
    for angle, away, size in ((-2.2, 0.42, 0.08), (-0.7, 0.45, 0.095), (-1.5, 0.4, 0.06), (0.2, 0.46, 0.06)):
        at = polar(angle, away, size * 0.45)
        piece.add(rock(piece.rng, size, (at.x, at.y * 0.75 - 0.04, at.z)), '#6d5036', vary=0.12)
    return piece, 'height'


BONE = ((0, '#b39d74'), (0.35, '#e6d8b4'), (1, '#fff8e4'))


def limb(piece, joints, width, sides=4, tip=None):
    path, widths, shades = [], [], []
    for i, joint in enumerate(joints):
        path.append(joint)
        widths.append(width * (1 - 0.08 * i))
        shades.append('#eadbb6')
        if i < len(joints) - 1:
            path.append(joint.lerp(joints[i + 1], 0.45))
            widths.append(width * (0.5 - 0.03 * i))
            shades.append('#fff6df')
    if tip:
        widths[-2:] = [width * 0.62, 0.004]
        shades[-2:] = ['#e3d1a4', tip]
    piece.add(tube(path, widths, sides), [tone(shade) for shade in shades for _ in range(sides)], crease=SMOOTH)


def grip(seed, tilt, curl):
    piece = Piece(seed)
    out = Vector((0, math.cos(tilt), math.sin(tilt)))
    face = Vector((0, -math.sin(tilt), math.cos(tilt)))
    wrist = Vector((0, -0.74, 0.3))
    at = lambda u, v, w=0.0: wrist + RIGHT * u + out * v + face * w
    for u in (-0.12, 0.12):
        limb(piece, [Vector((u * 1.3, -0.98, -0.3)), at(u, 0.02)], 0.11)
    for k, (u, v, spread, long) in enumerate(((-0.42, 0.8, 0.34, 0.86), (-0.15, 0.9, 0.11, 1.0), (0.13, 0.87, -0.1, 0.95), (0.39, 0.74, -0.32, 0.78))):
        joints = [at(u * 0.5, 0.0), at(u, v, 0.06 + abs(u) * 0.1)]
        angle = 0.0
        for length, share in ((0.62, 0.95), (0.44, 1.15), (0.42, 0.8)):
            angle += 0.12 + (curl + 0.06 * math.sin(k * 2.2)) * share
            way = (out * math.cos(angle) + face * math.sin(angle) - RIGHT * spread * (1 - 0.8 * curl) * math.cos(min(angle, 1.5))).normalized()
            joints.append(joints[-1] + way * length * long)
        limb(piece, joints, 0.105, tip='#6b5a4a')
    joints = [at(-0.2, 0.08, 0.03)]
    for joint, (length, more) in enumerate(((0.42, 0.0), (0.42, 0.5), (0.38, 0.95))):
        angle = 0.35 + curl * (0.35 + more)
        way = (-RIGHT * math.cos(angle) * (1 - 0.3 * curl) + out * (0.75 + 0.1 * joint) + face * math.sin(angle) * 1.25 + RIGHT * 0.75 * curl * joint).normalized()
        joints.append(joints[-1] + way * length)
    limb(piece, joints, 0.105, tip='#6b5a4a')
    piece.add(globe(6, 3, (0.27, 0.15, 0.12)), '#e9dab5', crease=SMOOTH, place=Matrix.Translation(at(0, 0.04)))
    return piece, 'height'


def palm():
    return grip(28, 0.16, 0.3)


def hand():
    return grip(15, 0.42, 0.92)


def skeleton():
    piece = Piece(29)
    lean = Matrix.Rotation(-0.3, 4, 'X')
    at = lambda x, y, z: lean @ Vector((x, y, z))
    for side in (-1, 1):
        step = 0.17 * side
        limb(piece, [at(0.1 * side, 0, 0.44), at(0.15 * side, -step * 0.5 - 0.1, 0.24), Vector((0.14 * side, -step, 0.04))], 0.07, 3)
        limb(piece, [at(0.2 * side, 0, 0.86), at(0.33 * side, 0.02, 0.66), at(0.27 * side, -0.2, 0.52)], 0.06, 3)
    piece.add(globe(6, 3, (0.15, 0.1, 0.08)), '#e6d8b4', crease=SMOOTH, place=lean @ Matrix.Translation((0, 0, 0.45)))
    piece.add(tube([at(0, 0.06, 0.44), at(0, 0.04, 0.96)], (0.045, 0.04), 3), '#c9b588')
    for z, wide in ((0.58, 0.14), (0.7, 0.185), (0.82, 0.2)):
        points = [at(math.sin(angle) * wide, -math.cos(angle) * 0.13, z - 0.03 * math.cos(angle)) for angle in np.linspace(-2.5, 2.5, 7)]
        piece.add(tube(points, [0.032] * 7, 3), '#fff6df', crease=SMOOTH)
    head = lean @ Matrix.Translation((0, -0.03, 1.07)) @ Matrix.Rotation(-0.3, 4, 'X')
    piece.add(globe(7, 4, (0.165, 0.17, 0.16)), lambda point, _: ramp(point.z, (0.85, '#d9c79c'), (1.0, '#fff6df')), crease=SMOOTH, place=head)
    piece.add(hull(box((-0.08, -0.155, -0.2), (0.08, -0.02, -0.06))), '#eadbb6', place=head)
    for side in (-1, 1):
        for size, near, color, glow in ((0.058, 0.168, '#17231b', 0.3), (0.034, 0.178, '#4dff9a', 1)):
            piece.add(([Vector((side * 0.068 + math.cos(k / 5 * TAU) * size, -near, math.sin(k / 5 * TAU) * size)) for k in range(5)], [tuple(range(5))]), color, glow=glow, open_=True, place=head)
    straw = head @ Matrix.Translation((0, 0.06, 0.07)) @ Matrix.Rotation(-0.5, 4, 'X')
    points, faces = lathe([(0.33, 0.0), (0.25, 0.06), (0.22, 0.08), (0.11, 0.17), (0.0, 0.22)], 8)
    points = [point * (1 + 0.06 * (i % 2)) if i < 8 else point for i, point in enumerate(points)]
    piece.add((points, faces), [tone(color) for color in ('#a87a30', '#c9994a', '#8a6228', '#cfa052', '#dcb468') for _ in range(8)], crease=30, vary=0.08, place=straw)
    along = Vector((0.25, -0.86, 0.2)).normalized()
    held = at(-0.27, -0.2, 0.52)
    piece.add(tube([held - along * 0.4, held + along * 0.6], (0.025, 0.025), 3), '#7a5530')
    piece.add(tube([held + along * 0.58, held + along * 0.66, held + along * 0.88], (0.02, 0.055, 0.002), 4), '#c3cbc8', crease=20)
    return piece, 'height'


def lip():
    piece = Piece(30)
    for middle, half, long, bend_, skew in ((-0.3, 0.24, 0.5, 1.5, -0.1), (0.1, 0.27, 0.72, 1.9, 0.08), (0.4, 0.17, 0.4, 1.3, 0.12)):
        round_ = long / bend_
        net = []
        for q in (0, 0.3, 0.6, 0.85, 1):
            away = Vector((skew * q, -round_ * (1 - math.cos(bend_ * q)), round_ * math.sin(bend_ * q)))
            narrow = (1 - q) ** 0.8
            net.append([Vector((middle + side * half * narrow, 0.05 * (1 - side * side) * narrow, 0)) + away for side in (-1, 0, 1)])
        cloth = [('#4313a0', '#5a1fc8', '#7a2df0', '#8f45f5', '#d6a5ff')[i] for i in range(5) for _ in range(3)]
        piece.add(([point for row in net for point in row], rows(5, 3)), cloth, glow=0.35, crease=40, open_=True)
        rim = [row[0] for row in net] + [row[2] for row in net[-2::-1]]
        piece.add(tube(rim, [0.026] * len(rim), 3), '#d6a5ff', glow=0.8)
    return piece, 'width'


def crow():
    piece = Piece(16, ground=False)
    ink = lambda point, normal: mix('#2a2334', '#6a6184', max(0, normal.z) ** 2 * 0.8)
    piece.add(tube([(0, 0.24, 0.02), (0, 0.1, 0.035), (0, -0.08, 0.04), (0, -0.2, 0.06), (0, -0.27, 0.075), (0, -0.32, 0.07)], (0.02, 0.06, 0.07, 0.05, 0.05, 0.022), 7), ink, crease=SMOOTH)
    piece.add(tube([(0, -0.31, 0.072), (0, -0.4, 0.055)], (0.022, 0.002), 5), '#a99a86', crease=60)
    for side in (-1, 1):
        piece.add(globe(5, 2, (0.012, 0.012, 0.012)), '#ff4a5e', glow=1, place=Matrix.Translation((side * 0.034, -0.285, 0.1)))
        front = [(0.03, -0.12, 0.06), (0.15, -0.19, 0.11), (0.28, -0.16, 0.12), (0.4, -0.08, 0.1), (0.5, 0.06, 0.07)]
        hem = [(0.03, 0.1, 0.05), (0.1, 0.12, 0.07), (0.14, 0.07, 0.085), (0.21, 0.15, 0.08), (0.24, 0.08, 0.09), (0.31, 0.18, 0.075), (0.33, 0.08, 0.085), (0.4, 0.2, 0.065), (0.41, 0.09, 0.075), (0.47, 0.19, 0.055)]
        middle = [Vector(front[i // 2]).lerp(Vector(front[min(i // 2 + 1, 4)]), 0.5 * (i % 2)) for i in range(10)]
        half = [a.lerp(Vector(b), 0.45) + UP * 0.012 for a, b in zip(middle, hem)]
        points = [Vector((p[0] * side, p[1], p[2])) for p in [*middle, *half, *hem]]
        shades = [tone('#85799f')] * 10 + [tone('#4a4160')] * 10 + [tone('#2b2438') if i in (0, 2, 4, 6, 8) else tone('#3b3350') for i in range(10)]
        piece.add((points, rows(3, 10)), shades, crease=25, open_=True)
    fan = [Vector((0, 0.17, 0.035))] + [Vector((x, y, 0.025)) for x, y in ((-0.09, 0.36), (-0.055, 0.34), (-0.035, 0.4), (0, 0.36), (0.035, 0.4), (0.055, 0.34), (0.09, 0.36))]
    piece.add((fan, [(0, k, k + 1) for k in range(1, 7)]), ['#5b5175'] + ['#322a42'] * 7, open_=True)
    return piece, 'width'


def reaper():
    piece = Piece(17, reach=0.3)
    lean = Matrix.Rotation(-0.42, 4, 'X')
    sides, levels = 44, 11
    points, paint = [], []
    outline = [(0, 2.35, 1.35), (0.12, 2.15, 1.2), (0.3, 1.72, 0.98), (0.47, 1.32, 0.8), (0.58, 1.12, 0.68), (0.64, 0.8, 0.5), (0.68, 0.42, 0.3)]
    for i in range(levels):
        q = i / (levels - 1)
        height = q * 0.68
        wide = np.interp(height, [o[0] for o in outline], [o[1] for o in outline])
        deep = np.interp(height, [o[0] for o in outline], [o[2] for o in outline])
        for k in range(sides):
            angle = k / sides * TAU
            fold = math.sin(angle * 11 + 0.8 * math.sin(angle * 2 + 1)) * (1 - q) ** 0.8
            swell = 1 + 0.085 * fold
            hem = (0.42 * abs(math.sin(angle * 4.5 + 0.4)) + 0.12 * math.sin(angle * 13)) * max(0, 1 - q * 5)
            points.append(Vector((math.cos(angle) * wide * swell, math.sin(angle) * deep * swell, height * 6 + hem)))
            paint.append(mix(ramp(q, (0, '#431020'), (0.35, '#5a1626'), (1, '#6a1c2c')), '#a02c3a', smooth(0.2, 1, fold) * 0.7) * (0.62 + 0.38 * smooth(-1, 0.1, fold)))
    piece.add((points, rows(levels, sides, True)), paint, crease=SMOOTH, place=lean)
    hood = Matrix.Translation((0, -0.05, 4.05)) @ Matrix.Rotation(-0.25, 4, 'X')
    opening = [(math.sin(k / 20 * TAU) * (0.6 + 0.07 * math.cos(k / 20 * TAU)), math.cos(k / 20 * TAU) * 0.8 + 0.42) for k in range(20)]
    rings = [(0.8, -0.38, 0.03), (1.08, -0.62, 0.02), (1.32, -0.4, 0.05), (1.42, 0.05, 0.12), (1.22, 0.5, 0.3), (0.7, 0.85, 0.6), (0.0, 1.0, 0.75)]
    net = []
    for size, depth, lift in rings:
        for x, z in opening:
            peak = max(0, z - 0.75) * 0.75 * smooth(0.9, 1.4, size)
            net.append(Vector((x * size * (1 - 0.35 * smooth(0.7, 1.3, z)), depth + peak * 0.5, (z - 0.42) * size + 0.42 + lift + peak)))
    shades = ['#240810', '#a03844', '#742334', '#5e1a2a', '#501624', '#43121e', '#3a101a']
    piece.add((net, rows(len(rings), 20, True)), [tone(shades[i // 20]) for i in range(len(net))], crease=SMOOTH, place=lean @ hood)
    piece.add(([Vector((0, -0.1, 0.42))] + [Vector((x * 0.95, -0.34, (z - 0.42) * 0.95 + 0.42)) for x, z in opening], [(0, k + 1, (k + 1) % 20 + 1) for k in range(20)]), '#0c0510', glow=0.7, open_=True, place=lean @ hood)
    for side in (-1, 1):
        eye = [(0.08, 0.3), (0.24, 0.36), (0.44, 0.58), (0.3, 0.54), (0.14, 0.44)]
        piece.add(([Vector((side * x, -0.42, z)) for x, z in eye], [tuple(range(5))]), '#ff3c55', glow=1, open_=True, place=lean @ hood)
        inner = [(0.15, 0.36), (0.24, 0.4), (0.34, 0.51), (0.24, 0.49)]
        piece.add(([Vector((side * x, -0.44, z)) for x, z in inner], [tuple(range(4))]), '#ffd0c8', glow=1, open_=True, place=lean @ hood)
        sleeve = bend([(side * 0.5, -0.1, 3.75), (side * 1.25, -0.35, 3.35), (side * 1.85, -0.95, 2.75), (side * 2.25, -1.55, 2.35)], 8)
        around = 14
        shape, faces = tube(sleeve, [lerp(0.42, 0.72, (i / 7) ** 1.3) for i in range(8)], around, 0.8)
        shape += [sleeve[-2]]
        faces = faces[:7 * around] + [(7 * around + (k + 1) % around, 7 * around + k, 8 * around) for k in range(around)]
        tones = [ramp(i // around / 7, (0, '#6a1c2c'), (0.6, '#5a1626'), (0.95, '#8c2a38')) * (0.8 + 0.2 * math.sin(i % around / around * TAU * 3)) for i in range(8 * around)] + [tone('#0c0510')]
        piece.add((shape, faces), tones, crease=75, place=lean)
        palm = sleeve[-1] + Vector((side * 0.02, -0.12, -0.03))
        piece.add(globe(8, 5, (0.17, 0.2, 0.12)), '#e8dcc2', crease=SMOOTH, place=lean @ Matrix.Translation(palm))
        for k in range(4):
            foot = palm + Vector(((k - 1.5) * 0.09, -0.12, 0))
            piece.add(tube(bend([foot, foot + Vector(((k - 1.5) * 0.06, -0.24, 0.05)), foot + Vector(((k - 1.5) * 0.08, -0.4, -0.12))], 4), (0.05, 0.045, 0.04, 0.008), 5), lambda point, _: '#f3e8cf', crease=SMOOTH, place=lean)
        for first, drift in ((0.38, 0.55), (0.75, 0.75)):
            path = []
            for i in range(7):
                q = 0.72 - i / 6 * 0.6
                height = q * 0.73
                angle = -TAU / 4 + side * (first + drift * (1 - q) * 0.35)
                wide = np.interp(height, [o[0] for o in outline], [o[1] for o in outline])
                deep = np.interp(height, [o[0] for o in outline], [o[2] for o in outline])
                path.append(Vector((math.cos(angle) * wide * 1.1, math.sin(angle) * deep * 1.1, height * 6)))
            piece.add(tube(path, [0.045 * math.sin(math.pi * (i + 0.3) / 6.6) + 0.004 for i in range(7)], 4), '#ff3355', glow=0.9, crease=SMOOTH, place=lean)
    return piece, 'height'


def scythe():
    piece = Piece(18, ground=False)
    shaft = bend([(0, 0.05, 0.1), (0, -0.4, 0.07), (0, -0.9, 0.1), (0, -1.5, 0.12)], 7)
    piece.add(tube(shaft, (0.035, 0.03, 0.03, 0.03, 0.03, 0.034, 0.04), 7), lambda point, _: ramp(-point.y, (0, '#4c4152'), (0.7, '#8b7c90'), (1.5, '#4c4152')), crease=SMOOTH)
    for y in (-0.08, -0.55, -1.36, -1.44):
        piece.add(tube([(0, y + 0.02, 0.085 + 0.02 * (y < -1)), (0, y - 0.02, 0.085 + 0.02 * (y < -1))], (0.05, 0.05), 7), '#c23c56', crease=60)
    count = 11
    top, ridge, edge, tip = [], [], [], []
    for i in range(count):
        q = i / (count - 1)
        angle = lerp(-0.16, 1.32, q)
        spine = Vector((-0.12 + 1.28 * math.sin(angle), -1.58 + 0.95 * (1 - math.cos(angle)), 0.12))
        inward = Vector((-math.sin(angle * 0.9), 0.0, 0)) + Vector((0, math.cos(angle * 0.9), 0))
        wide = 0.34 * (1 - q) ** 0.62 * (0.75 + 0.25 * min(1, q * 5))
        top.append(spine)
        ridge.append(spine + inward * wide * 0.35 + UP * 0.05 * (1 - q))
        edge.append(spine + inward * wide * 0.72 + UP * 0.03 * (1 - q))
        tip.append(spine + inward * wide)
    below = [point - UP * (0.07 * (1 - i / count)) for i, point in enumerate(ridge)]
    shades = [tone('#2c2434')] * count + [tone('#8a7d99')] * count
    piece.add((top + ridge, rows(2, count)), shades, crease=30, open_=True)
    piece.add((ridge + edge, rows(2, count)), [tone('#6b5f7c')] * count + [tone('#3f3449')] * count, crease=30, open_=True)
    piece.add((edge + tip, rows(2, count)), [tone('#ff2f50')] * count + [tone('#ffc2c6')] * count, glow=0.9, open_=True)
    piece.add((top + below + tip, rows(3, count)[::-1]), '#2a2231', crease=30, open_=False)
    piece.add(globe(7, 4, (0.085, 0.085, 0.07)), '#5d5068', crease=SMOOTH, place=Matrix.Translation((0, -1.52, 0.13)))
    return piece, 'width'


def star():
    piece = Piece(19, ground=False)
    tips = []
    for k in range(10):
        away = 0.56 if k % 2 == 0 else 0.235
        tips.append(screen(math.sin(k / 10 * TAU) * away, math.cos(k / 10 * TAU) * away))
    points = tips + [screen(0, 0, 0.2), screen(0, 0, -0.2)]
    front = [(k, (k + 1) % 10, 10) for k in range(10)]
    faces = front + [((k + 1) % 10, k, 11) for k in range(10)]
    piece.add((points, faces), lambda point, normal: ramp(normal.x * -0.5 + normal.z * 0.6, (-0.7, '#c9b896'), (0.1, '#f3e3bd'), (0.75, '#ffffff')), glow=0.35)
    return piece, 'width'


def coral():
    piece = Piece(20)
    lean = Matrix.Rotation(-0.6, 4, 'X')

    def grow(foot, way, width, length, left, side):
        end = foot + way * length
        curve = bend([foot, foot.lerp(end, 0.5) + Vector((side * 0.02, 0.01, 0)), end], 3)
        shape = tube(curve + [end + way * width * 0.7], (width, width * 0.8, width * 0.88, width * 0.4), 5) if left else tube([foot, end, end + way * width * 0.8], (width, width * 0.9, width * 0.4), 4)
        piece.add(shape, lambda point, _: ramp(point.z, (0, '#b87a68'), (0.35, '#eab39f'), (0.7, '#ffe2d4'), (0.95, '#ffffff')), glow=0.2, crease=SMOOTH, place=lean)
        for k in range(2 if left else 0):
            angle = (0.62 if k else -0.5) * side + 0.12 * math.sin(left * 5 + k * 3 + foot.x * 20)
            turned = (Matrix.Rotation(angle, 3, 'Y') @ way + Vector((0, 0.16 * (-1) ** (k + left), 0))).normalized()
            grow(foot.lerp(end, 0.96 if k else 0.7), turned, width * 0.8, length * (0.72 if k else 0.8), left - 1, -side if k else side)

    for side, size, left in ((-0.62, 0.34, 1), (0.08, 0.42, 2), (0.72, 0.32, 1)):
        grow(Vector((side * 0.12, 0, -0.02)), Vector((math.sin(side), -0.08, math.cos(side))), 0.072, size, left, 1 if side > 0 else -1)
    points, faces = lathe([(0.2, 0), (0.14, 0.05), (0, 0.08)], 8)
    piece.add(([Vector((p.x, p.y * 0.8, p.z)) for p in points], faces), '#a4695a', crease=60, vary=0.08)
    return piece, 'height'


def starfish():
    piece = Piece(21)
    stations = [(0.0, 0.15, 0.13), (0.14, 0.135, 0.125), (0.27, 0.095, 0.095), (0.4, 0.062, 0.062), (0.5, 0.026, 0.03)]
    for k in range(5):
        turn = Matrix.Rotation(k * TAU / 5 + 0.1, 3, 'Z')
        curl = 0.05 * math.sin(k * 2.4 + 1)
        points = []
        for away, wide, high in stations:
            for s, h in ((-1, 0), (-0.72, 0.62), (0, 1), (0.72, 0.62), (1, 0)):
                points.append(turn @ Vector((s * wide + curl * (away / 0.5) ** 2, away, h * high)))
        points.append(turn @ Vector((curl * 1.15, 0.535, 0.004)))
        faces = rows(5, 5) + [(20 + j, 21 + j, 25) for j in range(4)]
        shades = [tone(('#eeb487', '#ffd7ac', '#ffefd2', '#ffd7ac', '#eeb487')[i % 5]) if i < 25 else tone('#eeb487') for i in range(26)]
        piece.add((points, faces), shades, crease=SMOOTH)
        for away, high in ((0.1, 0.128), (0.2, 0.112), (0.3, 0.09), (0.39, 0.066)):
            at = turn @ Vector((curl * (away / 0.5) ** 2, away, high))
            size = 0.026 * (1.15 - away)
            piece.add(([at + UP * 0.016] + [at + polar(j / 5 * TAU, size, -0.008) for j in range(5)], [(0, j + 1, (j + 1) % 5 + 1) for j in range(5)]), '#ffffff', glow=0.2, crease=SMOOTH, open_=True)
    piece.add(([Vector((0, 0, 0.15))] + [polar(j / 7 * TAU, 0.05, 0.128) for j in range(7)], [(0, j + 1, (j + 1) % 7 + 1) for j in range(7)]), '#fff6e2', crease=SMOOTH, open_=True)
    return piece, 'width'


def volcano():
    piece = Piece(22, reach=0.35)
    sides, levels = 48, 13
    grooves = (-2.23, -1.57, -0.79, 0.65, 2.36)
    points, paint, shine = [], [], []
    for i in range(levels):
        q = i / (levels - 1)
        away = 0.23 + 0.68 * (1 - q) ** 1.6
        for k in range(sides):
            angle = k / sides * TAU
            rough = noise.noise(Vector((math.cos(angle) * 3, math.sin(angle) * 3, q * 2.5)))
            ridge = math.sin(angle * 9 + 2 * math.sin(angle * 2)) * 0.5 + math.sin(angle * 17 + 1) * 0.25
            near = min(abs((angle - g - 0.1 * math.sin(q * 5 + g * 5) + math.pi) % TAU - math.pi) for g in grooves)
            flow = smooth(0.24, 0.06, near) * smooth(0.1, 0.3, q)
            wide = away * (1 + 0.05 * ridge * (1 - q * 0.6) + 0.1 * rough * (1 - q)) - 0.02 * flow
            jag = 0.05 * math.sin(k * 1.9) * smooth(0.85, 1, q)
            points.append(polar(angle, wide, q * 0.95 + jag + (0.03 * rough if 0 < i else 0)))
            stone = mix(ramp(q, (0, '#5b4e50'), (0.5, '#7a6866'), (0.9, '#99796f'), (1, '#b08674')), '#40363a', smooth(0.2, -0.6, ridge))
            paint.append(mix(stone, ramp(q, (0.1, '#d8360c'), (0.45, '#ff7a1a'), (0.9, '#ffd24a')), flow))
            shine.append(0.95 * flow)
    piece.add((points, rows(levels, sides, True)), paint, glow=shine, crease=50)
    inside, tones, hot = [], [], []
    for away, height, color, light in ((0.226, 0.955, '#b98a78', 0.1), (0.19, 0.88, '#ff7a1a', 0.8), (0.12, 0.84, '#ffb52e', 1), (0.05, 0.85, '#fff3b0', 1), (0, 0.855, '#fffbe0', 1)):
        for k in range(24):
            inside.append(polar(k / 24 * TAU, away, height + (0.05 * math.sin(k * 3.8) if light < 0.5 else 0)))
            tones.append(tone(color))
            hot.append(light)
    piece.add((inside, rows(5, 24, True)), tones, glow=hot, crease=SMOOTH, open_=True)
    for k in range(13):
        angle = k / 13 * TAU + 0.2 + piece.rng.uniform(-0.12, 0.12)
        size = piece.rng.uniform(0.045, 0.1)
        at = polar(angle, piece.rng.uniform(0.84, 0.98), size * 0.4)
        piece.add(rock(piece.rng, size, at), mix('#4c4144', '#7b6a68', piece.rng.uniform()), vary=0.12)
    return piece, 'height'


def sun():
    piece = Piece(23, ground=False)
    count = 14
    for layer, (inner, long, wide, near, low, high) in enumerate(((0.62, 0.42, 0.19, -0.08, '#ff9a1f', '#f2500a'), (0.6, 0.27, 0.16, 0.05, '#ffcf3f', '#ff8a14'))):
        for k in range(count):
            angle = (k + 0.5 * layer) / count * TAU
            reach = long * (1.15 + 0.4 * math.sin(k * 2.4 + layer))
            curve = 0.24 * (1 if layer == 0 else 0.7)
            points, shades = [], []
            for q, w in ((0, 1), (0.42, 0.72), (1, 0)):
                turned = angle + curve * q * q
                away = inner + reach * q
                for side in (-1, 1) if w else (0,):
                    points.append(screen(math.sin(turned + side * w * wide) * away, math.cos(turned + side * w * wide) * away, near + 0.06 * q))
                    shades.append(mix(low, high, q))
            piece.add((points, [(0, 1, 3, 2), (2, 3, 4)]), shades, glow=1, open_=True)
    points, faces = globe(16, 9, (0.7, 0.7, 0.7))
    paint = []
    for p in points:
        front = p.normalized().dot(SIGHT)
        base = ramp(front, (-0.1, '#ff9a1c'), (0.35, '#ffc02e'), (0.68, '#ffe567'), (0.95, '#fffbdc'))
        paint.append(mix(base, '#ffb428', smooth(0.1, 0.45, noise.noise(p * 4.5)) * 0.45))
    piece.add((points, faces), paint, glow=1, crease=SMOOTH)
    return piece, 'width'


def moon():
    piece = Piece(24, ground=False)
    count = 19
    points, paint, shine = [], [], []
    for i in range(count):
        q = i / (count - 1) * 2 - 1
        angle = q * 2.3
        thick = 0.3 * max(0, math.cos(q * math.pi / 2)) ** 0.75
        for s, depth in ((0, 0), (0.28, 0.75), (0.62, 0.85), (1, 0), (0.62, -0.85), (0.28, -0.75)):
            away = 0.5 - thick * s
            points.append(screen(-math.cos(angle) * away - 0.05 * s, math.sin(angle) * away, depth * thick * 0.36 + 0.002))
            spot = noise.noise(Vector((angle * 2.4, s * 2.2, 3)))
            base = ramp(s, (0, '#ffffff'), (0.4, '#fff6cf'), (1, '#c9c8f2'))
            paint.append(mix(base, '#b9b4d8', smooth(0.12, 0.4, spot) * 0.55))
            shine.append(0.62)
    piece.add((points, rows(count, 6, True)), paint, glow=shine, crease=50)
    for q, s, size in ((-0.42, 0.5, 0.045), (-0.1, 0.42, 0.06), (0.12, 0.72, 0.03), (0.3, 0.42, 0.045), (0.55, 0.5, 0.03)):
        angle = q * 2.3
        thick = 0.3 * math.cos(q * math.pi / 2) ** 0.75
        away = 0.5 - thick * s
        near = thick * 0.36 * 0.86
        centre = (-math.cos(angle) * away - 0.05 * s, math.sin(angle) * away)
        ring = [screen(centre[0] + math.cos(k / 8 * TAU) * size, centre[1] + math.sin(k / 8 * TAU) * size * 0.9, near + 0.006) for k in range(8)]
        middle = screen(centre[0] + size * 0.12, centre[1] - size * 0.15, near + 0.002)
        piece.add(([middle] + ring, [(0, k + 1, (k + 1) % 8 + 1) for k in range(8)]), [tone('#a19bc9')] + [mix('#8f89ba', '#efe9d8', 0.5 - 0.5 * math.sin(k / 8 * TAU)) for k in range(8)], glow=0.6, open_=True)
    return piece, 'width'


def eye():
    piece = Piece(25, ground=False)
    count = 15
    top = lambda u: 0.36 * max(0, 1 - u * u) ** 0.75 * (1 - 0.12 * u)
    low = lambda u: -0.27 * max(0, 1 - u * u) ** 0.9 * (1 + 0.15 * u)
    places = [i / (count - 1) * 2 - 1 for i in range(count)]
    white = [screen(u * 0.5, lerp(low(u), top(u), q), 0.05 * math.sin(q * math.pi) * (1 - u * u)) for q in (0, 0.5, 1) for u in places]
    piece.add((white, rows(3, count)), [mix('#1c0a38', '#3c1a6e', 1 - abs(i // count - 1)) for i in range(len(white))], glow=0.55, crease=SMOOTH, open_=True)
    for side, lid in ((1, top), (-1, low)):
        net, shades, shine = [], [], []
        for out, near, color, light in ((0, 0.06, '#c07bff', 1), (0.022, 0.085, '#9a4df0', 0.9), (0.03, 0.1, '#4b2d72', 0), (0.1, 0.09, '#6d4a9a', 0), (0.17, 0.0, '#2c1845', 0)):
            for i, u in enumerate(places):
                rag = 1 + (0.25 if i % 2 else 0) * (out > 0.12)
                net.append(screen(u * 0.5 * (1 + out * 0.45), lid(u) + side * out * (0.25 + 0.75 * (1 - u * u) ** 0.5) * rag, near * (0.3 + 0.7 * (1 - u * u))))
                shades.append(tone(color))
                shine.append(light)
        piece.add((net, rows(5, count)), shades, glow=shine, crease=60, open_=True)
        for k in range(7):
            u = -0.78 + 0.26 * k
            tall = (0.13 + 0.05 * ((k * 3 + (side < 0)) % 3)) * (1 if side > 0 else 0.7)
            foot = lid(u) + side * 0.09
            path = [screen(u * 0.52 - 0.022, foot, 0.05), screen(u * 0.52 + 0.022, foot, 0.05), screen(u * 0.5 * 1.3, foot + side * (tall + 0.02), 0.05), screen(u * 0.52, foot, 0.095)]
            piece.add((path, [(0, 3, 2), (3, 1, 2)]), ['#4b2f6d', '#4b2f6d', '#1d1029', '#7d5cab'], open_=True)
    ring = 14
    iris, shades = [], []
    for share, color in ((0, '#fff4d0'), (0.38, '#f3c4ff'), (0.72, '#a64dff'), (1, '#4d12b0')):
        for k in range(ring):
            angle = k / ring * TAU
            iris.append(screen(math.cos(angle) * 0.185 * share, math.sin(angle) * 0.2 * share + 0.03, 0.105 - 0.02 * share * share))
            shades.append(tone(color) * (0.78 if k % 2 and share == 0.72 else 1))
    piece.add((iris, rows(4, ring, True)), shades, glow=1, open_=True)
    slit = [screen(0, 0.195, 0.112), screen(-0.036, 0.03, 0.115), screen(0, -0.135, 0.112), screen(0.036, 0.03, 0.115)]
    piece.add((slit, [(0, 1, 2, 3)]), '#05010a', glow=1, open_=True)
    piece.add(([screen(-0.085 + math.cos(k / 6 * TAU) * 0.032, 0.12 + math.sin(k / 6 * TAU) * 0.03, 0.12) for k in range(6)], [tuple(range(6))]), '#ffffff', glow=1, open_=True)
    return piece, 'width'


def icecube():
    piece = Piece(26, ground=False)
    points = [Vector(p) for p in ((-0.4, -0.34, 0), (0.3, -0.42, 0), (0.44, 0.2, 0), (-0.2, 0.42, 0), (-0.5, 0.05, 0.3), (0.5, -0.16, 0.42), (-0.36, -0.4, 0.62), (0.2, -0.46, 0.76), (0.42, 0.28, 0.72), (-0.05, 0.42, 0.94), (-0.4, 0.2, 0.86), (0.12, -0.05, 1.0))]
    solid, faces = hull(points)
    for face in faces:
        corners = [solid[k] for k in face]
        middle = sum(corners, Vector()) / len(corners)
        inner = [middle.lerp(corner, 0.84) for corner in corners]
        count = len(corners)
        rim = [(k, (k + 1) % count, count + (k + 1) % count, count + k) for k in range(count)]
        normal = (corners[1] - corners[0]).cross(corners[2] - corners[0]).normalized()
        outward = normal if normal.dot(middle - Vector((0, 0, 0.45))) > 0 else -normal
        order = 1 if outward == normal else -1
        light = 0.5 + 0.5 * outward.dot(Vector((-0.4, -0.3, 0.86)))
        body = mix('#3f9dff', '#a5dcff', light)
        start = len(piece.parts)
        piece.add((corners + inner, [quad[::order] for quad in rim]), [tone('#ffffff')] * count + [tone('#b5e2ff')] * count, glow=0.7, alpha=[1] * count + [0.7] * count, open_=True)
        piece.add((inner, [tuple(range(count))[::order]]), [body * (1.25 if k == 0 else 0.92) for k in range(count)], glow=0.45, alpha=[0.8 if k == 0 else 0.5 for k in range(count)], open_=True)
        for index in range(start, len(piece.parts)):
            part = piece.parts[index]
            a, b, c = (part[0][part[1][0, k]] for k in range(3))
            if np.cross(b - a, c - a) @ np.array(outward) < 0:
                piece.parts[index] = (part[0], part[1][:, ::-1], *part[2:])
    return piece, 'height'


def tuft():
    piece = Piece(27)
    for k in range(11):
        angle = k * 2.4 + 0.4
        tall = (0.72 + 0.28 * ((k * 7) % 5) / 4) * (1.0 if k < 7 else 0.62)
        lean = (0.16 + 0.24 * ((k * 3) % 4) / 3) * (1 if k < 7 else 1.5)
        foot = polar(angle, 0.05 + 0.05 * (k % 3))
        way = polar(angle, 1)
        side = polar(angle + TAU / 4 + 0.5 * math.sin(k * 5), 1)
        points, shades = [], []
        for q, w in ((0, 0.8), (0.35, 1), (0.7, 0.66), (1, 0)):
            at = foot + way * lean * q * q + UP * tall * (q - 0.1 * q * q * lean)
            for s in (-1, 0, 1) if w else (0,):
                points.append(at + side * s * w * 0.052 + way * (0.022 * w if s == 0 else 0))
                shades.append(ramp(q, (0, '#3a6a2a'), (0.4, '#76b440'), (1, '#dcf58c')) * (1.12 if s == 0 else 0.95))
        piece.add((points, rows(3, 3) + [(6, 7, 9), (7, 8, 9)]), shades, glow=0.25, crease=30, open_=True)
    return piece, 'height'


def swallow():
    piece = Piece(31, ground=False)
    back = lambda point, normal: '#d8cbb4' if normal.z < -0.25 else mix('#27345f', '#4b64a0', max(0, normal.z) ** 2 * 0.55)
    piece.add(tube([(0, 0.3, 0.04), (0, 0.16, 0.05), (0, -0.02, 0.06), (0, -0.16, 0.075), (0, -0.24, 0.085), (0, -0.31, 0.08)], (0.016, 0.05, 0.066, 0.056, 0.046, 0.02), 8), back, crease=SMOOTH)
    piece.add(tube([(0, -0.3, 0.08), (0, -0.35, 0.07)], (0.018, 0.002), 4), '#1c2038', crease=60)
    piece.add(globe(6, 4, (0.036, 0.04, 0.026)), '#9a4631', crease=SMOOTH, place=Matrix.Translation((0, -0.25, 0.062)))
    for side in (-1, 1):
        bone = bend([(0.02, -0.08, 0.075), (0.15, -0.2, 0.11), (0.28, -0.22, 0.13), (0.4, -0.15, 0.13), (0.5, -0.03, 0.115)], 11)
        for long, lift, first, second in ((0.31, 0.0, '#27345f', '#1d2749'), (0.17, 0.012, '#4b64a0', '#34467c'), (0.075, 0.022, '#27345f', '#5a73ae')):
            for i in range(10):
                q = i / 9
                angle = lerp(1.62, 0.74, q ** 1.3)
                size = long * (0.62 + 0.7 * q**1.6 if lift == 0 else 0.85 + 0.35 * q)
                way = Vector((math.cos(angle), math.sin(angle), -0.05))
                foot, near = bone[i], bone[i + 1]
                points = [foot, near, near + way * size * 0.72, foot.lerp(near, 0.35) + way * size, foot + way * size * 0.7]
                shades = [tone(second)] * 2 + [tone(first)] * 3
                piece.add(([Vector((p.x * side, p.y, p.z + lift + 0.001 * i)) for p in points], [(0, 1, 2, 3, 4)]), [shade * (1.12 if i % 2 else 0.92) for shade in shades], open_=True)
        fork = [(0.0, 0.2, 0.05), (0.05, 0.22, 0.05), (0.1, 0.42, 0.055), (0.16, 0.72, 0.07), (0.055, 0.46, 0.055)]
        piece.add(([Vector((x * side, y, z)) for x, y, z in fork], [(0, 1, 2, 4), (2, 3, 4)]), ['#4b64a0', '#34467c', '#27345f', '#1d2749', '#27345f'], open_=True)
    return piece, 'width'


CRUST = ((0.3, '#2b1b15'), (0.42, '#4b2e22'), (0.52, '#70442e'), (0.6, '#94603f'), (0.7, '#b98f68'))


def crust(point, scale=6.0):
    return ramp(0.5 + 0.34 * noise.noise(point * scale) + 0.2 * noise.noise(point * scale * 2.7), *CRUST)


def sheet(piece, net, thick, color, back):
    count, wide = len(net), len(net[0])
    normal = [[(net[min(i + 1, count - 1)][j] - net[max(i - 1, 0)][j]).cross(net[i][max(j - 1, 0)] - net[i][min(j + 1, wide - 1)]).normalized() for j in range(wide)] for i in range(count)]
    over = [point for row in net for point in row]
    under = [net[i][j] - normal[i][j] * thick for i in range(count) for j in range(wide)]
    border = [j for j in range(wide)] + [i * wide + wide - 1 for i in range(1, count)] + [(count - 1) * wide + j for j in range(wide - 2, -1, -1)] + [i * wide for i in range(count - 2, 0, -1)]
    size = len(border)
    piece.add((over, rows(count, wide)), color, crease=30, open_=True)
    piece.add((under, [face[::-1] for face in rows(count, wide)]), back, crease=30, open_=True)
    piece.add(([over[k] for k in border] + [under[k] for k in border], [(k, (k + 1) % size, size + (k + 1) % size, size + k) for k in range(size)]), '#8d6a4c', open_=True)


def plate():
    piece = Piece(32, ground=False)
    count, wide = 7, 6
    net = []
    for i in range(count):
        q = i / (count - 1)
        angle = 1.5 * q**1.6
        row = []
        for j in range(wide):
            across = j / (wide - 1) * 2 - 1
            rag = piece.rng.uniform(-0.07, 0.04) if i in (0, count - 1) else 0
            half = 0.36 * (1 - 0.18 * q) * (1 + (piece.rng.uniform(-0.16, 0.08) if j in (0, wide - 1) else 0))
            row.append(Vector((across * half, math.sin(angle) / 1.5 + rag - 0.4, (1 - math.cos(angle)) / 1.5 + 0.03 * (i % 2) - 0.15 * across * across)))
        net.append(row)
    steel = lambda point, _: mix('#85888b', crust(point), smooth(-0.12, 0.12, noise.noise(point * 3.1 + Vector((5, 2, 0))) + 0.05))
    sheet(piece, net, 0.035, steel, lambda point, _: mix('#5a4a40', crust(point, 4), 0.6))
    for i in (1, 4):
        for j in (1, 4):
            piece.add(globe(6, 3, (0.036, 0.036, 0.026)), '#b39a7c', crease=60, place=Matrix.Translation(net[i][j] + Vector((0, 0, 0.012))))
    return piece, 'width'


def slab():
    piece = Piece(33, ground=False)
    count, wide = 7, 7
    net = []
    for i in range(count):
        row = []
        for j in range(wide):
            x, y = j / (wide - 1) * 2 - 1, i / (count - 1) * 2 - 1
            away = max(abs(x), abs(y))
            round_ = away / max(0.001, math.hypot(x, y)) if away else 1
            angle = math.atan2(y, x)
            rag = 1 + (0.1 * math.sin(angle * 3 + 1) + 0.09 * math.sin(angle * 7 + 2) + piece.rng.uniform(-0.05, 0.05)) * (away > 0.9)
            row.append(Vector((x * lerp(1, round_, 0.7) * 0.5 * rag, y * lerp(1, round_, 0.7) * 0.36 * rag, 0.1 + 0.05 * noise.noise(Vector((x * 1.6, y * 1.6, 4))) + 0.07 * x * x)))
        net.append(row)
    sheet(piece, net, 0.075, lambda point, _: crust(point, 7), lambda point, _: mix('#2b1b15', crust(point, 5), 0.5))
    return piece, 'width'


def peel():
    piece = Piece(34, ground=False)
    count, across = 13, 5
    points, paint = [], []
    y = z = 0.0
    angle = -0.2
    for i in range(count):
        q = i / (count - 1)
        half = 0.17 * min(1, 0.45 + q * 4) * (1 - q**2.2) ** 0.7 * (1 + 0.2 * math.sin(q * 11 + 1) + 0.14 * math.sin(q * 27)) + 0.01
        for j in range(across):
            s = j / (across - 1) * 2 - 1
            points.append(Vector((math.sin(s * 0.9) * half / 0.9 + 0.12 * q * math.sin(q * 5), y, z + (1 - math.cos(s * 0.9)) * half * 1.1)))
            shade = tone('#fffef6') if abs(s) == 1 else mix('#cfd3ad', '#f4f3dc', 0.5 + 0.6 * noise.noise(points[-1] * 6))
            paint.append(mix(shade, '#6f9a80', 0.55) if (i + j) % 2 and abs(s) < 1 else shade)
        angle += (1.7 * (0.2 + 1.5 * q * q) + 0.9 * math.sin(q * 9 + 2)) / count * 2
        y += math.cos(angle) / count
        z += math.sin(angle) / count
    piece.add((points, rows(count, across)), paint, glow=0.25, crease=40, open_=True)
    return piece, 'width'


def feather():
    piece = Piece(35, ground=False)
    count = 8
    points, paint = [], []
    for i in range(count):
        q = i / (count - 1)
        half = 0.13 * max(0, math.sin(math.pi * (0.06 + 0.86 * q))) ** 0.7
        for s in (-1, 0, 1):
            points.append(Vector((s * half, q, 0.1 * q * q + (0.025 if s == 0 else 0))))
            paint.append(ramp(q, (0, '#d8cbb4'), (0.45, '#8d97bd'), (1, '#3b4d84')) if s == 0 else ramp(q, (0, '#a8a2ac'), (0.25, '#4b64a0'), (1, '#1d2749')) * (1.1 if i % 2 else 0.9))
    piece.add((points, rows(count, 3)), paint, glow=0.2, crease=30, open_=True)
    return piece, 'width'


def firefly():
    piece = Piece(36, ground=False)
    piece.add(globe(8, 5, (0.17, 0.3, 0.14)), lambda point, _: ramp(point.y, (-0.12, '#d8b832'), (0.1, '#f2e25a'), (0.4, '#fbf6b4')), glow=1, crease=SMOOTH, place=Matrix.Translation((0, 0.16, 0.16)))
    piece.add(globe(7, 4, (0.17, 0.17, 0.13)), '#8a4a3c', crease=SMOOTH, place=Matrix.Translation((0, -0.18, 0.2)))
    piece.add(globe(6, 4, (0.1, 0.1, 0.085)), '#2f2230', crease=SMOOTH, place=Matrix.Translation((0, -0.38, 0.18)))
    for side in (-1, 1):
        wing = [(0.03, -0.18, 0.3), (0.2, -0.26, 0.36), (0.44, -0.14, 0.42), (0.5, 0.1, 0.43), (0.36, 0.24, 0.4), (0.12, 0.1, 0.32)]
        piece.add(([Vector((x * side, y, z)) for x, y, z in wing], [tuple(range(6))]), ['#8d8468', '#a9a07e', '#cfc9a6', '#e2dcbc', '#cfc9a6', '#a9a07e'], glow=0.35, open_=True)
        case = [(0.03, -0.2, 0.31), (0.17, -0.24, 0.36), (0.3, 0.0, 0.38), (0.24, 0.2, 0.36), (0.09, 0.14, 0.32)]
        piece.add(([Vector((x * side, y, z + 0.03)) for x, y, z in case], [tuple(range(5))]), ['#2f2230', '#3d2c3c', '#4b3646', '#3d2c3c', '#2f2230'], open_=True)
        piece.add(([Vector((side * 0.03, -0.45, 0.22)), Vector((side * 0.06, -0.45, 0.22)), Vector((side * 0.17, -0.62, 0.3))], [(0, 1, 2)]), '#2f2230', open_=True)
    return piece, 'width'


def lick(piece, foot, way, long, wide, paint, bow=0.0, lift=0.0):
    foot, way = Vector(foot), Vector(way).normalized()
    side = Vector((way.y, -way.x, 0))
    points, shades = [], []
    for i in range(5):
        q = i / 4
        half = wide * (math.sin(math.pi * min(1, 0.3 + q * 0.72)) ** 0.9 if q < 1 else 0.02)
        middle = foot + way * long * q + side * bow * math.sin(q * 4.2) + Vector((0, 0, lift * q))
        for s in (-1, 0, 1):
            points.append(middle + side * s * half + Vector((0, 0, 0.02 * (s == 0))))
            shades.append(ramp(q * 0.55 + abs(s) * 0.4, *paint))
    piece.add((points, rows(5, 3)), shades, glow=1, open_=True)


FIRE = ((0.04, '#eef8fc'), (0.2, '#dcecf5'), (0.38, '#8fb9df'), (0.58, '#6f9fd0'), (0.85, '#2c4f86'))


def foxfire():
    piece = Piece(37, ground=False)
    head = [(0.7, 0), (0.64, 0.085), (0.48, 0.11), (0.3, 0.15), (0.2, 0.21), (0.1, 0.31), (-0.12, 0.36), (-0.2, 0.28), (-0.34, 0.2), (-0.45, 0)]
    outline = head + [(f, -g) for f, g in head[-2:0:-1]]
    count = len(outline)
    points, shades = [Vector((0, -0.05, 0.3))], [tone('#eef8fc')]
    for q in (0.5, 0.82, 1):
        for f, g in outline:
            points.append(Vector((g * q, -(0.05 + (f - 0.05) * q), 0.3 - 0.12 * q * q)))
            shades.append(ramp(q * lerp(0.62, 0.3, smooth(0.1, 0.5, f)), *FIRE))
    faces = [(0, 1 + i, 1 + (i + 1) % count) for i in range(count)]
    faces += [(1 + r * count + i, 1 + (r + 1) * count + i, 1 + (r + 1) * count + (i + 1) % count, 1 + r * count + (i + 1) % count) for r in (0, 1) for i in range(count)]
    piece.add((points, faces), shades, glow=1, open_=True)
    for side in (-1, 1):
        for k, height, shade in ((1.16, 0.2, '#6f9fd0'), (0.72, 0.23, '#2c4f86'), (0.36, 0.25, '#0e1a36')):
            corners = [Vector((side * 0.1, -0.04, height)), Vector((side * 0.47, 0.56, height + 0.04)), Vector((side * 0.06, 0.3, height))]
            middle = sum(corners, Vector()) / 3
            piece.add(([middle + (corner - middle) * k for corner in corners], [(0, 1, 2)]), shade, glow=1, open_=True)
        piece.add(([Vector((side * g, -f, 0.31)) for f, g in ((0.32, 0.06), (0.26, 0.17), (0.03, 0.27), (0.14, 0.11))], [(0, 1, 2, 3)]), '#0e1a36', glow=1, open_=True)
        for foot, way, long, wide in (((0.2, 0.0, 0.16), (0.75, 1, 0), 0.42, 0.075), ((0.17, 0.2, 0.14), (0.42, 1, 0), 0.55, 0.085), ((0.08, 0.3, 0.12), (0.14, 1, 0), 0.7, 0.1)):
            lick(piece, (foot[0] * side, foot[1], foot[2]), (way[0] * side, way[1], way[2]), long, wide, FIRE, 0.03 * side, 0.12)
    lick(piece, (0, 0.2, 0.1), (0.05, 1, 0), 1.0, 0.17, FIRE, 0.07, 0.2)
    piece.add(([Vector((g, -f, 0.31)) for f, g in ((0.72, 0), (0.65, 0.07), (0.57, 0), (0.65, -0.07))], [(0, 1, 2, 3)]), '#0e1a36', glow=1, open_=True)
    return piece, 'width'


def needle():
    piece = Piece(38, ground=False)
    tilt = Matrix.Rotation(0.35, 4, 'X')
    gold = lambda point, _: mix('#a8781f', '#e6c264', 0.5 + 0.9 * noise.noise(point * 7))
    piece.add(tube([(0, 0.34, 0), (0, 0.22, 0), (0, -0.2, 0), (0, -0.5, 0)], (0.028, 0.042, 0.03, 0.002), 6), gold, glow=0.3, crease=50, place=tilt)
    ring = [(0.045 * math.sin(i / 9 * TAU), 0.42 - 0.085 * math.cos(i / 9 * TAU), 0) for i in range(10)]
    piece.add(tube(ring, (0.018,) * 10, 4), gold, glow=0.3, crease=50, place=tilt)
    return piece, 'width'


def pane():
    piece = Piece(39, ground=False)
    outer = [Vector(point) for point in ((-0.27, -0.5, 0.05), (0.25, -0.47, 0.05), (0.5, 0.46, 0.05), (0.06, 0.52, 0.05), (-0.48, 0.44, 0.05))]
    middle = sum(outer, Vector()) / 5
    inner = [middle + (point - middle) * 0.87 + Vector((0, 0, 0.012)) for point in outer]
    under = [point - Vector((0, 0, 0.05)) for point in outer]
    ring = lambda first, second: (first + second, [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)])
    crease = [inner[4].lerp(inner[0], 0.35), inner[1].lerp(inner[2], 0.6)]
    piece.add(([crease[0], inner[0], inner[1], crease[1]], [(0, 1, 2, 3)]), ['#8fa0b8', '#5f6f8c', '#76879f', '#b4c0cf'], glow=0.75, open_=True)
    piece.add(([crease[0], crease[1], inner[2], inner[3], inner[4]], [(0, 1, 2, 3, 4)]), ['#eef2f5', '#dfe6ec', '#b9c4d1', '#f4f6f7', '#cdd6df'], glow=0.75, open_=True)
    piece.add(ring(inner, outer), '#c9973c', glow=0.35, open_=True)
    piece.add(ring(outer, under), '#8d6424', glow=0.2)
    piece.add((under, [(4, 3, 2, 1, 0)]), '#7d8aa0', glow=0.4, open_=True)
    return piece, 'width'


def fang():
    piece = Piece(40, ground=False)
    sides = 9
    points, shades = [], []
    for u in (0, 0.06, 0.15, 0.28, 0.43, 0.58, 0.73, 0.85, 0.94, 1):
        middle = Vector((0.2 * math.sin(math.pi * (1 - u) ** 0.85) + 0.03 * u, 0, u))
        wide = 0.114 * (1 - (1 - min(u / 0.78, 1)) ** 1.55) * math.sqrt(1 - (0.93 * max(0, (u - 0.74) / 0.26)) ** 2.4)
        for k in range(sides):
            angle = k / sides * TAU
            flute = (k in (1, 5)) * smooth(0.2, 0.5, u) * (1 - smooth(0.8, 1, u))
            away = wide * (1 - 0.14 * flute)
            points.append(middle + Vector((math.cos(angle) * away * 1.16, math.sin(angle) * away * 0.92, 0)))
            line = noise.noise(Vector((k * 1.7, 3.1, u * 2)))
            share = 1 - u + line * 0.1
            bone = ramp(share, (0, '#3a171b'), (0.09, '#6e4a38'), (0.2, '#b59a78'), (0.36, '#e4d0a6'), (0.7, '#f1e4c4'), (1, '#f8f1de'))
            shades.append(mix(bone, '#8d6f52', flute * 0.5 + max(0, line) * 0.3 * u))
    piece.add((points, rows(len(points) // sides, sides, True) + [tuple(range(len(points) - sides, len(points)))]), shades, glow=0.34, crease=70)
    return piece, 'height'


def stroke(piece, line, place, wide, color):
    line = [Vector(point) for point in line]
    ways = [(b - a).normalized() for a, b in zip(line, line[1:])]
    points, shades = [], []
    for i, at in enumerate(line):
        first, second = ways[max(i - 1, 0)], ways[min(i, len(ways) - 1)]
        across = first + second
        across = across.normalized() if across.length > 0.3 else second
        side = Vector((-across.y, across.x)) * wide * (1.15 - 0.55 * i / len(ways)) * min(1.5, 1 / max(0.3, across.dot(second)))
        start = -first * wide * 0.5 if i == 0 else second * wide * 0.5 if i == len(ways) else Vector((0, 0))
        points += [place(at + start - side), place(at + start + side)]
        shades += [mix(color, '#7d0f12', 0.5 * i / len(ways))] * 2
    piece.add((points, rows(len(line), 2)), shades, glow=0.4, open_=True)


def talisman():
    piece = Piece(41, ground=False)
    sink = lambda x, z: 0.17 * min(z, 1.04 - z) - 0.02 * (1 - 16 * x * x)
    levels = (0, 0.03, 0.26, 0.52, 0.76, 0.97, 1)
    points, shades = [], []
    for i, z in enumerate(levels):
        for x in (-0.26, -0.225, 0, 0.225, 0.26):
            points.append(Vector((x + 0.008 * math.sin(i * 2.3), sink(x, z) + 0.02, z)))
            edge = abs(x) > 0.25 or i in (0, 6)
            shades.append(mix(mix('#e2d3ad', '#f3e9d0', 0.5 + noise.noise(points[-1] * 5)), '#a98a58', 0.7 * edge + 0.3 * (i == 3)))
    piece.add((points, rows(len(levels), 5)), shades, glow=0.42, open_=True, crease=12)
    place = lambda at: Vector(((at.x - 0.5) * 0.52, sink((at.x - 0.5) * 0.52, 1 - at.y) + 0.008, 1 - at.y))
    for line in ([(0.5, 0.09), (0.5, 0.54)], [(0.18, 0.23), (0.82, 0.2)], [(0.5, 0.33), (0.2, 0.53)], [(0.5, 0.33), (0.82, 0.51)], [(0.24, 0.66), (0.72, 0.62), (0.7, 0.85), (0.28, 0.87), (0.24, 0.64)]):
        stroke(piece, line, place, 0.045, '#c11f16')
    return piece, 'height'


def plume():
    piece = Piece(42, ground=False)
    fire = ((0, '#8f1c0b'), (0.4, '#d8420f'), (0.72, '#f0801a'), (1, '#ffcb55'))
    count = 11
    for side in (-1, 1):
        points, shades, faces = [], [], []
        for i in range(count):
            q = i / (count - 1)
            z = 0.13 + 0.66 * q
            long = 0.215 * math.sin(math.pi * (0.22 + 0.66 * q)) ** 0.8 * (1 + 0.1 * math.sin(i * 2.4 + side))
            angle = 1.02 - 0.28 * q
            way = Vector((side * math.sin(angle), 0, math.cos(angle)))
            over = Vector((-side * math.cos(angle), 0, math.sin(angle)))
            foot = Vector((0, 0, z))
            start = len(points)
            points += [foot - over * 0.024, foot + over * 0.032 + Vector((0, -0.012, 0)), foot + way * long * 0.55 - over * 0.04, foot + way * long * 0.55 + over * 0.032 + Vector((0, -0.022, 0)), foot + way * long * 1.06 + over * long * 0.22 + Vector((0, 0.012, 0))]
            shades += [ramp(u, *fire) for u in (0, 0.1, 0.4, 0.62, 1)]
            faces += [(start, start + 2, start + 3, start + 1), (start + 2, start + 4, start + 3)]
        piece.add((points, faces), shades, glow=0.5, open_=True)
    piece.add(tube([(0, -0.016, 0), (0, -0.016, 0.12), (0, -0.016, 0.84)], (0.006, 0.014, 0.008), 3), '#6a150c', glow=0.2)
    outline = [(math.sin(t) * 0.115 * (1 - 0.05 * math.cos(t)), 0.115 * math.cos(t) + (0.055 if k == 0 else 0)) for k in range(12) for t in (k / 12 * TAU,)]
    ring = lambda share, near, low=0.0: [Vector((x * share, near, 0.868 - low + z * share)) for x, z in outline]
    fan = [(0, 1 + k, 1 + (k + 1) % 12) for k in range(12)]
    piece.add(([Vector((0, -0.045, 0.868))] + ring(0.74, -0.034), fan), ['#f0a01e'] + ['#ffc23a'] * 12, glow=0.45, open_=True)
    piece.add((ring(0.74, -0.034) + ring(1, -0.012), rows(2, 12, True)), ['#f6a52a'] * 12 + ['#a82a10'] * 12, glow=0.35, open_=True)
    piece.add(([Vector((0, -0.058, 0.862))] + ring(0.4, -0.05, 0.006), fan), ['#1f1014'] + ['#3a1214'] * 12, glow=0.2, open_=True)
    return piece, 'height'


def redcap():
    piece = Piece(43)
    sides = 12
    dome = ((0.5, 0.64), (0.475, 0.72), (0.385, 0.81), (0.24, 0.89), (0.1, 0.94), (0, 0.955))
    streaks = ('#6b231e', '#94322b', '#a53f33', '#94322b', '#7d2822', '#94322b')
    cap = [(0.1, 0.66, ('#8a6a3c',)), (0.47, 0.57, ('#e3cb9f', '#b98f5c')), (0.515, 0.6, ('#e3cb9f',))] + [(away, z, streaks) for away, z in dome]
    points, shades = [], []
    for away, z, tones in cap:
        for k in range(sides):
            angle = k / sides * TAU
            warp = 1 + 0.07 * (math.sin(2 * angle + 0.6) + 0.7 * math.sin(3 * angle + 2))
            points.append(polar(angle, away * warp, z + 0.056 * away * math.sin(2 * angle + 1.3)))
            shades.append(tone(tones[k % len(tones)]))
    piece.add((points, rows(len(cap), sides, True)), shades, crease=60)
    stalk = lathe([(0.15, 0), (0.1, 0.16), (0.085, 0.4), (0.1, 0.68)], 7)
    piece.add(stalk, lambda point, _: ramp(point.z, (0, '#b39a76'), (0.3, '#dccaa6'), (0.68, '#a58a62')), crease=SMOOTH)
    for angle, away, size in ((0.3, 0.2, 0.08), (1.7, 0.31, 0.074), (2.9, 0.16, 0.086), (4.1, 0.33, 0.086), (5.2, 0.24, 0.074), (5.95, 0.41, 0.07)):
        middle = polar(angle, away, float(np.interp(away, [a for a, _ in dome[::-1]], [z for _, z in dome[::-1]])))
        out = Vector((middle.x * 0.9, middle.y * 0.9, 0.55)).normalized()
        side = out.cross(UP).normalized()
        lift = side.cross(out)
        low = [middle - out * 0.03 + (side * math.cos(a) + lift * math.sin(a)) * size * (1 + 0.25 * math.sin(a * 2 + angle * 5)) for a in (i / 5 * TAU for i in range(5))]
        top = [middle + out * 0.045 + (point - middle + out * 0.03) * 0.62 for point in low]
        piece.add((low + top, rows(2, 5, True) + [(5, 6, 7, 8, 9)]), ['#c3a582'] * 5 + ['#ecdcc2'] * 5)
    return piece, 'height'


def net():
    piece = Piece(44, ground=False)
    count = 8
    levels = ((0, 0.56), (0.13, 0.47), (0.32, 0.38), (0.53, 0.37), (0.75, 0.38), (0.97, 0.3))
    flare = (1.3, 0.94, 1.12, 0.9, 1.34, 1.02, 0.9, 1.16)
    silk = ('#ffffff', '#ece9f6', '#c6c1dc', '#f8f7fc')

    def knot(k, level):
        k %= count
        height, away = levels[level]
        angle = (k + 0.5) / count * TAU + 0.3 * noise.noise(Vector((k * 2.3, level * 1.9, 4)))
        rise = 0.14 * noise.noise(Vector((k * 3.1, level * 2.7, 9))) * (level > 0)
        spread = lerp(flare[k], 1, min(1, level / 2)) * (1 + 0.12 * noise.noise(Vector((k * 1.3, level * 3.3, 2))))
        return polar(angle, away * spread, height + rise + (0.05 if level == 5 and k % 3 == 0 else 0))

    def strand(path, widths, shade):
        points = []
        for i, at in enumerate(path):
            along = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
            out = (Vector((at.x, at.y, 0)).normalized() + UP * 0.9).normalized()
            side = out.cross(along).normalized() * widths[i] / 2
            points += [at - side, at + side]
        shades = [mix(silk[(shade + i // 2) % 4], '#a49dc4', 0.22 * (i % 2)) for i in range(len(points))]
        piece.add((points, rows(len(path), 2)), shades, glow=0.7, open_=True)

    for k in range(count):
        strand([knot(k, level) for level in range(k % 3 == 1, 6)], [0.06 + 0.025 * ((k + i) % 3 == 0) for i in range(6)], k)
    for level in range(1, 6):
        for k in range(count):
            if (level, k) in ((2, 1), (3, 5), (4, 2), (5, 6), (1, 4)):
                continue
            first, second = knot(k, level), knot(k + 1, level)
            middle = (first + second) / 2
            middle = Vector((middle.x * 0.98, middle.y * 0.98, middle.z - 0.06 - 0.03 * ((k + level) % 3)))
            strand([first, middle, second], [0.066, 0.04 + 0.02 * ((k * level) % 3 == 0), 0.066], k + level)
    for k, level, drift in ((1, 2, 0.5), (5, 3, -0.45), (2, 4, 0.4), (6, 5, 0.5), (4, 1, 0.5)):
        first, second = knot(k, level), knot(k + 1, level)
        tip = first.lerp(second, 0.45) * 1.12
        strand([first, Vector((tip.x, tip.y, first.z - 0.12))], [0.055, 0.012], k)
    for k, low, turn in ((5, 1, 1), (4, 3, 1), (7, 2, -1), (1, 3, 1), (6, 3, -1)):
        first, second = knot(k, low), knot(k + turn, low + 1)
        strand([first, (first + second) / 2 * 1.03 - UP * 0.05, second], [0.03, 0.05, 0.03], k)
    for k, low in ((5, 1), (6, 2), (4, 2), (1, 2), (7, 3)):
        corners = [knot(k, low), knot(k, low + 1), knot(k + 1, low + 1).lerp(knot(k, low + 1), 0.55), knot(k + 1, low).lerp(knot(k, low), 0.8)]
        piece.add(([Vector((at.x * 0.96, at.y * 0.96, at.z)) for at in corners], [(0, 1, 2, 3)]), ['#f4f2fb', '#ffffff', '#e2deef', '#d3cee6'], glow=0.7, open_=True)
    return piece, 'height'


def worm():
    piece = Piece(45)
    path = bend([(-0.5, -0.16, 0), (-0.36, 0.05, 0), (-0.12, 0.06, 0.03), (0.06, -0.14, 0.08), (0.27, -0.11, 0.03), (0.38, 0.12, 0), (0.5, 0.2, 0)], 8)
    widths = (0.022, 0.068, 0.076, 0.078, 0.095, 0.094, 0.064, 0.016)
    points, faces = tube([at + UP * wide for at, wide in zip(path, widths)], widths, 5)
    flesh = ('#ab5f60', '#c97a77', '#d2867f', '#c97a77', '#ecb8ae', '#e8b0a6', '#c97a77', '#ab5f60')
    piece.add((points, faces), [mix(flesh[i // 5], '#8f4d4a', 0.3 * (i % 5 == 3)) for i in range(len(points))], glow=0.3, crease=SMOOTH)
    return piece, 'width'


def petal():
    piece = Piece(46, ground=False)
    broad = ((0, 0.4), (0.14, 0.7), (0.34, 0.95), (0.55, 1), (0.74, 0.8), (0.88, 0.47), (1, 0.01))
    inside = ((0, '#eadb9e'), (0.16, '#f9e6de'), (0.5, '#f3bcc4'), (0.8, '#dc7d94'), (1, '#b54a66'))
    outside = ((0, '#b4bd8c'), (0.16, '#e8bcb6'), (0.45, '#e39ead'), (0.8, '#cc667f'), (1, '#a53f5a'))
    points, shades = [], []
    for front in (1, 0):
        for q, share in broad:
            half = 0.36 * share
            for j in range(5):
                s = j / 2 - 1
                thick = 0.022 * (1 - s * s) * (1 - q)
                points.append(Vector((s * half, 0.15 * math.sin(math.pi * q * 0.95) - 0.02 * q - 0.5 * half * abs(s) ** 1.8 + thick * (1 - 2 * front), q)))
                vein = (j % 2) * 0.07 + 0.1 * noise.noise(Vector((s * 4, q * 2, front)))
                shades.append(mix(ramp(q + s * s * 0.14 + vein, *(inside if front else outside)), '#a8455f', 0.35 * (abs(s) == 1) * (q > 0.1)))
    net = rows(7, 5)
    foot = [(j, j + 1, 36 + j, 35 + j) for j in range(4)]
    piece.add((points, net + [tuple(35 + i for i in face[::-1]) for face in net] + [face[::-1] for face in foot]), shades, glow=0.45, crease=75)
    return piece, 'height'


def mirrored(points, faces):
    return points + [Vector((at.x, at.y, -at.z)) for at in points], faces + [tuple(len(points) + i for i in face[::-1]) for face in faces]


def koban():
    piece = Piece(47, ground=False)
    sides = 16
    ring = lambda away, height: [Vector((math.copysign(abs(math.cos(a)) ** 0.9, math.cos(a)) * away, math.copysign(abs(math.sin(a)) ** 0.9, math.sin(a)) * away * 0.62, height)) for a in ((k + 0.5) / sides * TAU for k in range(sides))]
    metal = lambda point, _: mix('#c08a2c', '#e8bd58', 0.55 + noise.noise(point * 4))
    piece.add((ring(1, -0.045) + ring(1, 0.045), rows(2, sides, True)), lambda point, normal: mix(metal(point, normal), '#8f5814', 0.25), glow=0.22, crease=50)
    piece.add(mirrored(ring(1, 0.045) + ring(0.9, 0.1) + ring(0.79, 0.055), rows(3, sides, True)), metal, glow=0.3, crease=20)
    field = ring(0.79, 0.055)
    strips = [(i, i + 1, sides - 2 - i, sides - 1 - i) for i in range(sides // 2 - 1)]
    lines = [mix('#9c6418', '#b67c26', 0.5 + noise.noise(at * 9)) if min(i, sides - 1 - i) % 2 else tone('#7c4a12') for i, at in enumerate(field)]
    piece.add(mirrored(field, strips), lines * 2, glow=0.25)
    frame = [Vector((x * wide, y * wide, 0.064)) for wide in (0.19, 0.1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    piece.add(mirrored(frame, rows(2, 4, True)), '#e6bb5a', glow=0.35)
    for side in (-1, 1):
        seal = [polar(k / 6 * TAU, away, 0.064) + RIGHT * 0.5 * side for away in (0.19, 0.11) for k in range(6)]
        piece.add(mirrored(seal, rows(2, 6, True)), '#e6bb5a', glow=0.35)
    return piece, 'width'


def coin():
    piece = Piece(48, ground=False)
    sides = 16
    ring = lambda away, height: [polar((k + 0.5) / sides * TAU, away, height) for k in range(sides)]
    square = lambda wide, height: [Vector((x * wide, y * wide, height)) for x, y in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
    metal = lambda point, _: mix('#a65f27', '#d99850', 0.55 + noise.noise(point * 4))
    piece.add((ring(1, -0.06) + ring(1, 0.06), rows(2, sides, True)), lambda point, normal: mix(metal(point, normal), '#7d3d16', 0.3), glow=0.22, crease=50)
    piece.add(mirrored(ring(1, 0.06) + ring(0.9, 0.11) + ring(0.79, 0.06), rows(3, sides, True)), metal, glow=0.28, crease=20)
    quarter = sides // 4
    faces = []
    for k in range(sides):
        corner, after = k // quarter, (k + 1) % sides // quarter
        faces.append((k, (k + 1) % sides, sides + corner))
        if after != corner:
            faces.append(((k + 1) % sides, sides + after, sides + corner))
    piece.add(mirrored(ring(0.79, 0.06) + square(0.4, 0.06), faces), lambda point, _: mix('#6b3013', '#86441b', 0.5 + noise.noise(point * 6)), glow=0.25)
    piece.add(mirrored(square(0.42, 0.06) + square(0.3, 0.1), rows(2, 4, True)), '#d99850', glow=0.3)
    hole = square(0.3, 0.1) + square(0.3, -0.1)
    piece.add((hole, rows(2, 4, True)), '#8a4a20', glow=0.2, open_=True)
    for turn in range(4):
        spin = Matrix.Rotation(turn / 4 * TAU, 3, 'Z')
        for y, wide, high in ((0.67, 0.17, 0.035), (0.54, 0.11, 0.035)) if turn % 2 else ((0.6, 0.15, 0.035), (0.6, 0.035, 0.13)):
            piece.add(mirrored([spin @ Vector((x * wide, y + z * high, 0.068)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)]), '#dba05a', glow=0.3)
    return piece, 'width'


def brass(share, blued=0.0):
    return mix(ramp(share, (0, '#5a3b1a'), (0.5, '#a47b40'), (1, '#e2c17a')), ramp(share, (0, '#1b2758'), (1, '#5573ba')), blued)


def clockhand():
    piece = Piece(49, ground=False)
    turn = lambda x, y, z: Vector((x * 1.2, -y, 1 - z))

    def strip(sections, closed, blued=None):
        points = [turn(*at) for section in sections for at, _ in section]
        shades = [brass(ridge + 0.5 * noise.noise(turn(*at) * 7), 0 if blued is None else smooth(0.68, 0.71, at[2])) for section in sections for at, ridge in section]
        last = len(points)
        faces = rows(len(sections), 4, True)
        if closed:
            faces += [(last - 4 + k, last - 4 + (k + 1) % 4, (k + 1) % 4, k) for k in range(4)]
        else:
            faces += [(3, 2, 1, 0), tuple(range(last - 4, last))]
        piece.add((points, faces), shades, glow=0.25, crease=25)

    def band(outer, inner, high):
        strip([[((x, 0, z), 0.15), (((x + a) / 2, high, (z + b) / 2), 0.95), ((a, 0, b), 0.1), (((x + a) / 2, -high, (z + b) / 2), 0.95)] for (x, z), (a, b) in zip(outer, inner)], True)

    def stem(keys, blued=None):
        strip([[((half, 0, z), 0.2), ((0, high, z), 0.95), ((-half, 0, z), 0.2), ((0, -high, z), 0.95)] for z, half, high in keys], False, blued)

    eye = lambda away: [(math.sin(k / 8 * TAU) * away, 0.055 + math.cos(k / 8 * TAU) * away) for k in range(8)]
    band(eye(0.055), eye(0.022), 0.02)
    stem([(0.1, 0.022, 0.02), (0.135, 0.046, 0.028), (0.17, 0.024, 0.02), (0.33, 0.03, 0.02), (0.355, 0.052, 0.028), (0.38, 0.024, 0.02), (0.58, 0.018, 0.018)])
    both = lambda half: half + [(-x, z) for x, z in half[:0:-1]]
    band(both([(0, 0.385), (0.07, 0.36), (0.128, 0.41), (0.118, 0.49), (0.062, 0.575), (0.034, 0.64)]), both([(0, 0.432), (0.045, 0.415), (0.066, 0.44), (0.056, 0.492), (0.026, 0.54), (0.004, 0.575)]), 0.026)
    stem([(0.57, 0.05, 0.018), (0.64, 0.038, 0.026), (0.67, 0.06, 0.03), (0.705, 0.046, 0.028), (0.84, 0.03, 0.022), (1, 0, 0)], True)
    return piece, 'height'


def gear():
    piece = Piece(50, ground=False)
    teeth = 12
    points, shades, faces = [], [], []
    for i in range(teeth):
        for share, away in ((-0.3, 0.82), (-0.17, 1), (0.17, 1), (0.3, 0.82), (-0.25, 0.6), (0.25, 0.6)):
            for height in (0.07, -0.07):
                points.append(polar((i + share) / teeth * TAU, away, height))
                shades.append(brass((0.62 if away > 0.7 else 0.3) * (1 if height > 0 else 0.3) + 0.5 * noise.noise(points[-1] * 3)))
        a = i * 12
        b = (i + 1) % teeth * 12
        faces += [(a + 2, a + 4, a + 6, a), (a, a + 6, a + 10, a + 8), (a + 6, b, b + 8, a + 10)]
        faces += [(first, first + 1, second + 1, second) for first, second in ((a, a + 2), (a + 2, a + 4), (a + 4, a + 6), (a + 6, b))]
        faces += [(second, second + 1, first + 1, first) for first, second in ((a + 8, a + 10), (a + 10, b + 8))]
    piece.add((points, faces), shades, glow=0.25, crease=25)
    for i in range(5):
        angle = i / 5 * TAU + 0.2
        way, side = polar(angle, 1), polar(angle + TAU / 4, 1)
        arm = [way * away + side * wide * k + UP * height for away, wide in ((0.1, 0.1), (0.66, 0.065)) for k, height in ((-1, 0), (0, 0.05), (1, 0))]
        piece.add((arm, rows(2, 3)), [brass(share) for share in (0.3, 0.9, 0.3) * 2], glow=0.25, open_=True)
    hub = [polar(k / 8 * TAU, away, height) for away, height in ((0.22, 0), (0.18, 0.12)) for k in range(8)]
    piece.add((hub, rows(2, 8, True)), [brass(0.3)] * 8 + [brass(1)] * 8, glow=0.25, crease=25, open_=True)
    jewel = [polar(k / 8 * TAU, 0.18, 0.12) for k in range(8)] + [polar(k / 8 * TAU, 0.1, 0.13) for k in range(8)]
    piece.add((jewel, rows(2, 8, True)), brass(0.85), glow=0.3, open_=True)
    piece.add((jewel[8:], [tuple(range(8))]), [brass(0.3 + 0.1 * (k % 4), 1) for k in range(8)], glow=0.35, open_=True)
    return piece, 'width'


def rubble():
    piece = Piece(51, reach=0.12)
    for k in range(13):
        angle = k * 2.399963 + piece.rng.uniform(-0.3, 0.3)
        speed = (0.95, 2.6, 1.6, 3.1, 2.1)[k % 5]
        rise = (4.4, 7.4, 2.6, 5.6, 8.2, 3.4, 6.4)[k % 7]
        size = piece.rng.uniform(0.085, 0.16)
        middle = Vector((math.cos(angle) * (0.18 + speed * 0.25), math.sin(angle) * (0.18 + speed * 0.2), rise * 0.2 - 0.18))
        shape = []
        for i in range(8):
            height = 1 - (i + 0.5) / 4
            shape.append(middle + polar(i * 2.399963 + k, math.sqrt(1 - height * height), height * 0.8) * size * piece.rng.uniform(0.8, 1.2))
        if k == 6:
            shape = [at - UP * min(point.z for point in shape) for at in shape]
        piece.add(hull(shape), mix(('#8a7757', '#6f6350', '#a8926b')[k % 3], '#a39a8a', 0.4), glow=0.2, vary=0.14)
    return piece, 'width'


def ember():
    piece = Piece(52, ground=False)
    for x, z, long, wide, lean, turn, start, count, sides in ((0, 0, 1, 0.165, 0.1, 0, 0, 8, 6), (-0.05, 0.1, 0.62, 0.1, -0.55, 0.4, 0.2, 5, 5), (0.06, 0.05, 0.42, 0.08, 0.75, 0.7, 0.2, 5, 5)):
        line = []
        for i in range(count):
            u = i / (count - 1)
            line.append(Vector((x + lean * long * u**1.4 * 0.8 + 0.1 * long * (math.sin(u * 5.2 + turn * 6) - math.sin(turn * 6) * (1 - u)), 0.02 * turn, z + long * u * (1 - 0.1 * abs(lean) * u))))
        points, shades = [], []
        for i, at in enumerate(line):
            u = i / (count - 1)
            along = (line[min(i + 1, count - 1)] - line[max(i - 1, 0)]).normalized()
            over = Vector((along.z, 0, -along.x))
            away = wide * (0.35 + 0.65 * math.sin(min(1, u * 3.2) * math.pi / 2)) * (1 - u**1.6)
            for k in range(sides):
                angle = k / sides * TAU
                points.append(at + (over * math.cos(angle) + Vector((0, 0.6, 0)) * math.sin(angle)) * away)
                heat = lerp(start, 1, u) * 0.85 + 0.1 + 0.16 * (k % 2) * (u < 0.9) + 0.25 * noise.noise(points[-1] * 5)
                shades.append(ramp(heat, (0, '#6b241a'), (0.28, '#a83a28'), (0.55, '#d4573a'), (0.8, '#e28656'), (1, '#efb588')))
        piece.add((points, rows(count, sides, True) + [tuple(range(sides))[::-1]]), shades, glow=0.42, crease=SMOOTH)
    return piece, 'height'


def bolt():
    piece = Piece(53, ground=False)
    main = [(x * 1.25, 0, z) for x, z in ((0, 0), (0.15, 0.28), (-0.12, 0.36), (0.13, 0.64), (-0.06, 0.7), (0.08, 1.05))]
    for line, half, seed in ((main, (0.05, 0.105, 0.112, 0.092, 0.08, 0), 0), ([(-0.08, 0.01, 0.33), (-0.27, 0, 0.42), (-0.2, 0, 0.5), (-0.3, 0, 0.68)], (0.055, 0.054, 0.045, 0), 0.4)):
        line = [Vector(at) for at in line]
        ways = [(b - a).normalized() for a, b in zip(line, line[1:])]
        rims = []
        for i, at in enumerate(line):
            first, second = ways[max(i - 1, 0)], ways[min(i, len(ways) - 1)]
            along = first + second
            along = along.normalized() if along.length > 0.2 else second
            side = Vector((-along.z, 0, along.x)) * half[i] * min(1.5, 1 / max(0.3, along.dot(second)))
            deep = Vector((0, -0.55 * half[i], 0))
            rims += [at - side, at + deep, at + side, at - deep]
        points, shades, faces = [], [], []
        for index, face in enumerate(rows(len(line), 4, True)):
            body = ramp((index // 4 * 0.382 + index % 4 * 0.29 + seed) % 1, (0.1, '#b47c14'), (0.5, '#dca02a'), (0.9, '#efbd48'))
            faces.append(tuple(range(len(points), len(points) + 4)))
            points += [rims[i] for i in face]
            shades += [body if i % 2 else tone('#f8dc86') for i in face]
        piece.add((points, faces), shades, glow=0.5)
    return piece, 'height'


def drop():
    piece = Piece(54, ground=False)
    sides = 12
    points, shades = [], []
    for z, wide in ((0, 0), (0.035, 0.13), (0.12, 0.222), (0.25, 0.268), (0.4, 0.222), (0.57, 0.125), (0.77, 0.052), (1, 0)):
        for k in range(sides):
            angle = k / sides * TAU
            lobe = math.sin(3 * angle + 5 * z)
            away = wide * (1 + 0.1 * lobe)
            points.append(Vector((math.cos(angle) * away + 0.1 * z**3, math.sin(angle) * away, z)))
            shades.append(mix(ramp(lobe * 0.5 + 0.5, (0, '#3f2560'), (0.35, '#64429a'), (0.75, '#8a63b8'), (1, '#ab8cd0')), '#bda0dc', smooth(0.55, 1, z) * 0.5))
    piece.add((points, rows(8, sides, True)), shades, glow=0.24, crease=SMOOTH)
    return piece, 'height'


MAKERS = (column, block, tile, tower, mushroom, toadstool, bubble, blossom, spirit, leaf, lotus, thorn, grave, hand, crow, reaper, scythe, star, coral, starfish, volcano, sun, moon, eye, icecube, tuft, palm, skeleton, lip, swallow, plate, slab, peel, feather, firefly, foxfire, needle, pane, fang, talisman, plume, redcap, net, worm, petal, koban, coin, clockhand, gear, rubble, ember, bolt, drop)

pieces = {}
for make in MAKERS:
    piece, fit = make()
    pieces[make.__name__], size = piece.build(fit)
    columns, index = pieces[make.__name__]
    print('PIECE', make.__name__, len(index) // 3, 'triangles', len(columns[0]), 'corners', 'x {:.2f} y {:.2f} z {:.2f}'.format(size[0], size[2], size[1]))
os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
with open(OUTPUT, 'wb') as target:
    target.write(pack(pieces))
print('PIECES', sum(len(index) for _, index in pieces.values()) // 3, 'triangles', os.path.getsize(OUTPUT))
