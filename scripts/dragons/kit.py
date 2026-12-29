import json
import math
import os
import struct
import sys
import tempfile
from collections import namedtuple

import bpy
import numpy as np
import openvdb
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

from painting import clouded, cracks, ease, fuzz

TAU = math.tau
SHEET = 4096
MOST_FACES = 1_000_000
CELL = 0.03
HIDDEN = 0.02
RAYS = 28
SHADE = 0.6
BLOCK = 8
FINE = 0.005


class Loose(Exception):
    pass


def tint(color):
    return np.array([int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def mixed(first, second, share):
    first, second = (tint(c) if isinstance(c, str) else c for c in (first, second))
    return first + (second - first) * np.clip(share, 0, 1)[:, None]


def spline(points, count):
    p = np.asarray(points, float)
    along = np.linspace(0, len(p) - 1, count)
    i = np.minimum(along.astype(int), len(p) - 2)
    q = (along - i)[:, None]
    a, b, c, d = (p[np.clip(i + k, 0, len(p) - 1)] for k in (-1, 0, 1, 2))
    return (2 * b + (c - a) * q + (2 * a - 5 * b + 4 * c - d) * q**2 + (3 * b - a - 3 * c + d) * q**3) / 2


def ball(P, at, radii):
    away = P - np.asarray(at, P.dtype)[:, None]
    radii = np.broadcast_to(np.asarray(radii, P.dtype), (3,))[:, None]
    near = np.sqrt(((away / radii) ** 2).sum(0))
    return near * (near - 1) / np.maximum(np.sqrt(((away / radii**2) ** 2).sum(0)), 1e-6)


def limb(P, a, b, start, end):
    a, b = np.asarray(a, P.dtype), np.asarray(b, P.dtype)
    way = b - a
    share = np.clip((way @ (P - a[:, None])) / (way @ way), 0, 1)
    return np.sqrt(((P - a[:, None] - way[:, None] * share) ** 2).sum(0)) - (start + (end - start) * share)


def blend(soft, *fields):
    result = fields[0]
    for field in fields[1:]:
        share = np.clip(0.5 + 0.5 * (field - result) / soft, 0, 1)
        result = field + (result - field) * share - soft * share * (1 - share)
    return result


def carve(soft, field, hole):
    return -blend(soft, -field, hole)


def twin(P):
    return np.stack([np.abs(P[0]), P[1], P[2]])


class Tube:
    def __init__(self, points, count=80, side=(1, 0, 0), flat=1.0):
        line = spline(points, count)
        self.middle, self.radius, self.count, self.flat = line[:, :3], np.maximum(line[:, 3], 0.002), count, flat
        self.way = unit(np.gradient(self.middle, axis=0))
        across, sides = np.array(side, float), []
        for way in self.way:
            across = unit(across - way * (across @ way))
            sides.append(across)
        self.side = np.array(sides)
        self.up = np.cross(self.way, self.side)
        self.length = np.linalg.norm(np.diff(self.middle, axis=0), axis=1).sum()

    def _read(self, values, u):
        x = np.clip(u, 0, 1) * (self.count - 1)
        i = np.minimum(x.astype(int), self.count - 2)
        q = x - i
        return values[i] * (1 - q)[:, None] + values[i + 1] * q[:, None] if values.ndim > 1 else values[i] * (1 - q) + values[i + 1] * q

    def at(self, u, turn, lift=0.0):
        u, turn = np.broadcast_arrays(np.asarray(u, float), np.asarray(turn, float))
        u, turn = u.ravel(), turn.ravel()
        reach = self._read(self.radius, u) + lift
        return self._read(self.middle, u) + (self._read(self.side, u) * np.cos(turn)[:, None] + self._read(self.up, u) * np.sin(turn)[:, None] * self.flat) * reach[:, None]

    def out(self, u, turn):
        u, turn = np.broadcast_arrays(np.asarray(u, float), np.asarray(turn, float))
        u, turn = u.ravel(), turn.ravel()
        return unit(self._read(self.side, u) * np.cos(turn)[:, None] + self._read(self.up, u) * np.sin(turn)[:, None])

    def ahead(self, u):
        return unit(self._read(self.way, np.asarray(u, float).ravel()))

    def where(self, place):
        place = np.asarray(place, 'f')
        along, turn, away = (np.empty(len(place), 'f') for _ in range(3))
        middle = self.middle.astype('f')
        for first in range(0, len(place), 200_000):
            part = place[first:first + 200_000]
            near = ((part**2).sum(1)[:, None] - 2 * part @ middle.T + (middle**2).sum(1)[None]).argmin(1)
            offset = part - middle[near]
            pace = self.length / (self.count - 1)
            u = np.clip(near + (offset * self.way[near]).sum(1) / pace, 0, self.count - 1) / (self.count - 1)
            offset = part - self._read(self.middle, u)
            x = (offset * self._read(self.side, u)).sum(1)
            y = (offset * self._read(self.up, u)).sum(1)
            chosen = slice(first, first + len(part))
            along[chosen], turn[chosen], away[chosen] = u, np.arctan2(y / self.flat, x), np.linalg.norm(offset, axis=1)
        return along, turn, away

    def field(self, P):
        along, turn, away = self.where(P.T)
        return away - self._read(self.radius, along) * np.sqrt(np.cos(turn) ** 2 + (np.sin(turn) * self.flat) ** 2)


def shaped(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    faces = np.asarray(faces, 'i')
    kept = np.ones(faces.shape, bool)
    if faces.shape[1] == 4:
        kept[:, 3] = faces[:, 2] != faces[:, 3]
    sizes = kept.sum(1)
    corners = faces[kept]
    mesh.vertices.add(len(verts))
    mesh.vertices.foreach_set('co', np.asarray(verts, 'f').ravel())
    mesh.loops.add(len(corners))
    mesh.loops.foreach_set('vertex_index', corners)
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set('loop_start', (np.cumsum(sizes) - sizes).astype('i'))
    mesh.update(calc_edges=True)
    if mesh.validate():
        raise ValueError(f'{name} has broken faces')
    return mesh


def pointsof(mesh):
    place = np.empty(len(mesh.vertices) * 3, 'f')
    mesh.vertices.foreach_get('co', place)
    return place.reshape(-1, 3).astype(float)


def facesof(mesh):
    corners = np.empty(len(mesh.loops), 'i')
    mesh.loops.foreach_get('vertex_index', corners)
    sizes = np.empty(len(mesh.polygons), 'i')
    mesh.polygons.foreach_get('loop_total', sizes)
    starts = np.empty(len(mesh.polygons), 'i')
    mesh.polygons.foreach_get('loop_start', starts)
    four = np.stack([corners[starts + np.minimum(k, sizes - 1)] for k in range(4)], 1)
    if (sizes > 4).any():
        raise ValueError('only triangles and quads')
    return four


def together(*meshes):
    verts, faces, base = [], [], 0
    for mesh in meshes:
        place = pointsof(mesh)
        verts.append(place)
        faces.append(facesof(mesh) + base)
        base += len(place)
    return shaped(meshes[0].name, np.concatenate(verts), np.concatenate(faces))


def mirrored(mesh):
    faces = facesof(mesh)
    three = faces[:, 2:3] == faces[:, 3:4]
    return shaped(mesh.name, pointsof(mesh) * (-1, 1, 1), np.where(three, faces[:, [2, 1, 0, 0]], faces[:, ::-1]))


def pair(mesh):
    return together(mesh, mirrored(mesh))


def voxels(field, low, high, step=0.02):
    low = np.asarray(low, float)
    size = np.ceil((np.asarray(high, float) - low) / step / BLOCK).astype(int)
    band = step * 3
    corner = np.stack(np.meshgrid(*(np.arange(n) for n in size), indexing='ij'), -1).reshape(-1, 3)
    middle = low + (corner * BLOCK + (BLOCK - 1) / 2) * step
    rough = field(middle.T.astype('f'))
    values = np.where(rough < 0, -band, band).astype('f')[:, None].repeat(BLOCK**3, 1)
    inner = np.stack(np.meshgrid(*(np.arange(BLOCK),) * 3, indexing='ij'), -1).reshape(-1, 3)
    live = np.nonzero(np.abs(rough) < step * BLOCK * 1.8)[0]
    for first in range(0, len(live), 1500):
        some = live[first:first + 1500]
        spots = low + (corner[some][:, None] * BLOCK + inner[None]) * step
        values[some] = np.clip(field(spots.reshape(-1, 3).T.astype('f')), -band, band).reshape(len(some), -1)
    whole = values.reshape(*size, BLOCK, BLOCK, BLOCK).transpose(0, 3, 1, 4, 2, 5).reshape(*(size * BLOCK))
    grid = openvdb.FloatGrid(band)
    grid.gridClass = openvdb.GridClass.LEVEL_SET
    grid.copyFromArray(whole)
    verts, quads = grid.convertToQuads(0.0)
    return shaped('voxels', verts * step + low, quads[:, ::-1])


def rounded(rings):
    count, sides = rings.shape[:2]
    verts = np.concatenate([rings.reshape(-1, 3), rings[:1].mean(1), rings[-1:].mean(1)])
    k = np.arange(sides)
    after = (k + 1) % sides
    walls = np.concatenate([np.stack([r * sides + k, r * sides + after, (r + 1) * sides + after, (r + 1) * sides + k], 1) for r in range(count - 1)])
    first, last = count * sides, count * sides + 1
    top = (count - 1) * sides
    ends = np.concatenate([np.stack([after, k, np.full(sides, first), np.full(sides, first)], 1), np.stack([top + k, top + after, np.full(sides, last), np.full(sides, last)], 1)])
    return verts, np.concatenate([walls, ends])


def skin(tube, sides=24):
    turn = np.arange(sides) * TAU / sides
    u = np.linspace(0, 1, tube.count)
    rings = tube.at(np.repeat(u, sides), np.tile(turn, tube.count)).reshape(tube.count, sides, 3)
    return shaped('skin', *rounded(rings))


PROFILE = np.array([(0, 0.62), (0.12, 0.88), (0.3, 1), (0.5, 0.96), (0.68, 0.78), (0.84, 0.48), (0.95, 0.2), (1, 0.05)])


def locks(roots, ways, lengths, widths, droop=0.3, curl=0.0, flat=0.6, sides=8):
    roots, ways = np.asarray(roots, float), unit(np.asarray(ways, float))
    count = len(roots)
    lengths, widths, curl = (np.broadcast_to(np.asarray(v, float), (count,)) for v in (lengths, widths, curl))
    down = np.array([0, 0, -1.0])
    side = np.cross(ways, down + 1e-3)
    side = unit(np.where(np.linalg.norm(side, axis=1, keepdims=True) < 0.05, np.array([[1.0, 0, 0]]), side))
    up = np.cross(ways, side)
    turn = np.arange(sides) * TAU / sides
    rings = []
    for t, wide in PROFILE:
        middle = roots + ways * (lengths * t)[:, None] + down * (droop * lengths * t * t)[:, None] + side * (curl * lengths * (t * t - 0.35 * t))[:, None]
        rings.append(middle[:, None] + (side[:, None] * np.cos(turn)[None, :, None] + up[:, None] * np.sin(turn)[None, :, None] * flat) * (widths * wide)[:, None, None])
    rings = np.stack(rings, 1)
    made = [rounded(one) for one in rings]
    size = len(made[0][0])
    return shaped('locks', np.concatenate([v for v, _ in made]), np.concatenate([f + i * size for i, (_, f) in enumerate(made)]))


def feathers(roots, ways, faces, lengths, widths, bend=0.2, thick=0.03, blunt=0.55):
    roots, ways, faces = np.asarray(roots, float), unit(np.asarray(ways, float)), np.asarray(faces, float)
    faces = np.broadcast_to(faces, roots.shape)
    side = unit(np.cross(ways, faces))
    up = np.cross(side, ways)
    lengths, widths = (np.broadcast_to(np.asarray(v, float), (len(roots),)) for v in (lengths, widths))
    parts, base = [], 0
    across = np.linspace(-1, 1, 7)
    along = np.linspace(0, 1, 14)
    outline = np.sqrt(np.clip(1 - np.clip((along - blunt) / (1 - blunt), 0, 1) ** 2, 0, 1)) * (0.45 + 0.55 * ease(0, 0.35, along))
    outline = np.maximum(outline, 0.05)
    for root, way, out, top, length, width in zip(roots, ways, side, up, lengths, widths):
        rows = root + way * (along * length)[:, None, None] + out * (outline[:, None] * across * width)[..., None] - top * ((along**2 * bend * length)[:, None] + (across**2 * width * 0.25)[None])[..., None]
        parts.append(sheet(rows, thick))
    return together(*parts)


def sheet(rows, thick=0.03):
    rows = np.asarray(rows, float)
    high, wide = rows.shape[:2]
    way = unit(np.cross(np.gradient(rows, axis=0), np.gradient(rows, axis=1)))
    i, j = np.meshgrid(np.arange(high), np.arange(wide), indexing='ij')
    rim = np.minimum(np.minimum(i, high - 1 - i), np.minimum(j, wide - 1 - j)) == 0
    half = np.where(rim, 0.25, 0.5)[..., None] * thick
    verts = np.concatenate([(rows + way * half).reshape(-1, 3), (rows - way * half).reshape(-1, 3)])
    cells = np.array([(r * wide + c, (r + 1) * wide + c, (r + 1) * wide + c + 1, r * wide + c + 1) for r in range(high - 1) for c in range(wide - 1)])
    edge = [(0, c) for c in range(wide - 1)] + [(r, wide - 1) for r in range(high - 1)] + [(high - 1, c) for c in range(wide - 1, 0, -1)] + [(r, 0) for r in range(high - 1, 0, -1)]
    loop = np.array([r * wide + c for r, c in edge])
    after = np.roll(loop, -1)
    under = high * wide
    walls = np.stack([loop, after, after + under, loop + under], 1)
    return shaped('sheet', verts, np.concatenate([cells, cells[:, ::-1] + under, walls]))


def fin(roots, tips, bow=(0, 0, 0), scallop=0.14, thick=0.035, steps=14, fill=6):
    roots, tips = np.asarray(roots, float), np.asarray(tips, float)
    count = (len(roots) - 1) * fill + 1
    base, ends = spline(roots, count), spline(tips, count)
    across = np.arange(count) / fill
    near = np.abs(across - np.round(across)) * 2
    reach = 1 - scallop * (1 - (1 - near) ** 2)
    t = np.linspace(0, 1, steps)[:, None, None]
    way = (ends - base) * reach[:, None]
    rows = base + way * t + np.asarray(bow, float) * np.sin(t * math.pi) + 0.018 * (near[None, :, None] - 0.5) * unit(np.cross(way, np.gradient(base, axis=0)))
    mesh = sheet(rows, thick)
    share = np.broadcast_to(np.linspace(0, 1, steps)[:, None], (steps, count)).ravel()
    rib = np.broadcast_to(1 - near, (steps, count)).ravel()
    return mesh, np.tile(share, 2), np.tile(rib, 2)


def strands(count, sides=8):
    share = np.concatenate([PROFILE[:, 0].repeat(sides), [0, 1]])
    return np.arange(count).repeat(len(share)), np.tile(share, count)


def fibres(count, sides=8):
    turn = np.abs(np.arange(sides) / sides * 2 - 1)
    return np.tile(np.concatenate([np.tile(turn, len(PROFILE)), [0.5, 0.5]]), count)


class Frame:
    def __init__(self, at, pitch=0.0, yaw=0.0, roll=0.0, size=1.0):
        cp, sp, cy, sy, cr, sr = (f(a) for a in (pitch, yaw, roll) for f in (math.cos, math.sin))
        nod = np.array([(1, 0, 0), (0, cp, -sp), (0, sp, cp)])
        spin = np.array([(cy, -sy, 0), (sy, cy, 0), (0, 0, 1)])
        lean = np.array([(cr, 0, sr), (0, 1, 0), (-sr, 0, cr)])
        self.turn, self.at, self.size = spin @ nod @ lean, np.asarray(at, float), size

    def world(self, place):
        return np.asarray(place, float) @ self.turn.T * self.size + self.at

    def local(self, place):
        return (np.asarray(place, float) - self.at) @ self.turn / self.size

    def moved(self, mesh):
        return shaped(mesh.name, self.world(pointsof(mesh)), facesof(mesh))


def shingles(tube, size, stretch=1.3):
    def read(place):
        along, turn, _ = tube.where(place)
        girth = tube._read(tube.radius, along) * TAU
        around = np.maximum(6, np.round(np.maximum(girth.max(), 1e-3) / size))
        row = along * tube.length / (size * stretch * 0.5)
        column = turn / TAU * around
        best, seed = np.full(len(place), -1.0), np.zeros(len(place))
        for ahead in range(3):
            line = np.floor(row) - ahead
            shift = 0.5 * (line % 2)
            cell = np.floor(column + shift)
            x = (column + shift - cell - 0.5) * 2
            y = (row - line) / 2
            edge = 1 - np.sqrt(np.clip(np.abs(x) ** 2.4 * 0.9 + np.clip((y - 0.45) / 0.95, 0, 9) ** 2 * 1.0, 0, 9))
            inside = (edge > 0) & (y < 1.4)
            height = np.where(inside, 0.35 + 0.65 * np.clip(y, 0, 1) - 0.1 * x * x, -1)
            newer = height > best
            best = np.where(newer, height, best)
            seed = np.where(newer, (line * 7.13 + (cell % around) * 3.71) % 1, seed)
        return np.clip(best, 0, 1), seed
    return read


Part = namedtuple('Part', 'name mesh paint relief traits wear')


class Sculpt:
    def __init__(self):
        self.parts = []

    def add(self, name, mesh, paint, relief=None, traits=(), wear=1.0):
        self.parts.append(Part(name, mesh, paint, relief, traits, wear))


def linked(count, a, b):
    root = np.arange(count)
    while True:
        first, second = root[a], root[b]
        apart = first != second
        if not apart.any():
            return root
        low, high = np.minimum(first, second)[apart], np.maximum(first, second)[apart]
        np.minimum.at(root, high, low)
        while True:
            above = root[root]
            if (above == root).all():
                break
            root = above


def sampled(place, faces):
    corners = place[faces]
    spans = np.maximum(np.linalg.norm(corners[:, 1] - corners[:, 0], axis=1), np.linalg.norm(corners[:, 2] - corners[:, 1], axis=1))
    owners, spots = [np.arange(len(place))], [place]
    steps = np.clip(np.ceil(spans / CELL * 1.5).astype(int), 1, 60)
    for count in np.unique(steps):
        chosen = np.nonzero(steps == count)[0]
        share = (np.arange(count) + 0.5) / count
        s, t = (v.ravel() for v in np.meshgrid(share, share))
        weights = np.stack([(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t], 1)
        spots.append((weights[None, :, :, None] * corners[chosen][:, None]).sum(2).reshape(-1, 3))
        owners.append(faces[chosen, 0].repeat(len(s)))
    return np.concatenate(owners), np.concatenate(spots)


def held(sculpt, place, faces, owner):
    edges = [(faces[:, k], faces[:, (k + 1) % 4]) for k in range(4)]
    who, spots = sampled(place, faces)
    count = len(place)
    for shift in (0, 0.5):
        cell = np.floor(spots / CELL + shift).astype('i8')
        code = (cell[:, 0] + 4096) * 2**26 + (cell[:, 1] + 4096) * 2**13 + cell[:, 2] + 4096
        kinds, index = np.unique(code, return_inverse=True)
        edges.append((who, index.ravel() + count))
        count += len(kinds)
    root = linked(count, *(np.concatenate(side) for side in zip(*edges)))[:len(place)]
    names, sizes = np.unique(root, return_counts=True)
    if len(names) == 1:
        return
    lost = root != names[sizes.argmax()]
    parts = sorted({sculpt.parts[i].name for i in np.unique(owner[lost])})
    spots = [np.round(place[root == name].mean(0), 2).tolist() for name in names[sizes.argsort()[::-1][1:6]]]
    raise Loose(f'{", ".join(parts)}: {len(names) - 1} loose pieces, such as {spots}')


def shaded(place, faces, normal):
    tree = BVHTree.FromPolygons(place.tolist(), [face[:3] if face[2] == face[3] else face for face in faces.tolist()])
    rise = 1 - (np.arange(RAYS) + 0.5) / RAYS
    spin = np.arange(RAYS) * 2.39996
    wide = np.sqrt(1 - rise)
    side = unit(np.cross(normal, np.where(np.abs(normal[:, 2:]) < 0.9, [[0.0, 0, 1]], [[1.0, 0, 0]])))
    up = np.cross(normal, side)
    start = (place + normal * 0.012).tolist()
    free = np.zeros(len(place))
    cast = tree.ray_cast
    for k in range(RAYS):
        ways = side * (wide[k] * math.cos(spin[k])) + up * (wide[k] * math.sin(spin[k])) + normal * math.sqrt(rise[k])
        far = [cast(at, way, SHADE)[3] for at, way in zip(start, ways.tolist())]
        free += [1 if hit is None else hit / SHADE * 0.6 for hit in far]
    return free / RAYS


def normalsof(mesh):
    normal = np.empty(len(mesh.vertices) * 3, 'f')
    mesh.vertices.foreach_get('normal', normal)
    return normal.reshape(-1, 3).astype(float)


def folds(place, faces, normal):
    first, second = (np.concatenate([faces[:, k] if side == 0 else faces[:, (k + 1) % 4] for k in range(4)]) for side in (0, 1))
    count = np.maximum(np.bincount(first, minlength=len(place)) + np.bincount(second, minlength=len(place)), 1)
    span = (np.bincount(first, np.linalg.norm(place[first] - place[second], axis=1), len(place)) + np.bincount(second, np.linalg.norm(place[first] - place[second], axis=1), len(place))) / count
    soft = place
    for _ in range(3):
        soft = np.stack([(np.bincount(first, soft[second, k], len(place)) + np.bincount(second, soft[first, k], len(place))) / count for k in range(3)], 1)
    return ((soft - place) * normal).sum(1) / np.maximum(span, 1e-6)


def grid(side):
    share = np.linspace(0, 1, side)
    down, across = np.meshgrid(share, share, indexing='ij')
    return np.stack([(1 - across) * (1 - down), across * (1 - down), across * down, (1 - across) * down], -1).reshape(-1, 4)


def spread(values, faces, weights):
    corners = values[faces]
    three = faces[:, 2] == faces[:, 3]
    corners[three, 3] = corners[three, 0] + corners[three, 2] - corners[three, 1]
    return np.einsum('sk,fk...->fs...', weights, corners).reshape(-1, *values.shape[1:])


def worn(color, place, fold, amount):
    bend = place + 0.05 * np.stack([fuzz(place * 5, seed) for seed in (21, 22, 23)], 1)
    brush = fuzz(bend * (70, 70, 24), 24)
    patch = clouded(bend * 7, 25)
    pale = ease(0.022, 0.0, np.abs(clouded(bend * 15, 27) - 0.5)) * ease(0.5, 0.35, patch)
    deep = 0.5 * (0.5 - brush) + 0.8 * (0.5 - patch) + 0.9 * ease(0.12, 0.5, fold)
    lit = np.clip(0.25 * pale + 0.65 * ease(0.1, 0.45, -fold), 0, 1)
    color = np.clip(color, 0.004, 1) ** np.exp(amount * deep)[:, None] * (1 - 0.16 * amount * np.clip(deep, 0, 1))[:, None]
    return color + (color**0.5 - color) * (amount * lit)[:, None]


def mosaic(colors, cells, side, image):
    wide = SHEET // side
    count = math.isqrt(colors.shape[1])
    weights = np.zeros((side, count))
    reach = np.linspace(0, count - 1, side)
    low = np.minimum(reach.astype(int), count - 2)
    weights[np.arange(side), low] = 1 - (reach - low)
    weights[np.arange(side), low + 1] = reach - low
    for first in range(0, len(colors), 8000):
        some = colors[first:first + 8000].reshape(-1, count, count, 3)
        tiles = np.round(np.einsum('ay,bx,fyxc->fabc', weights, weights, some, optimize=True).clip(0, 1) * 255).astype('u1')
        cell = cells[first:first + 8000]
        rows = (cell // wide * side)[:, None, None] + np.arange(side)[None, :, None]
        columns = (cell % wide * side)[:, None, None] + np.arange(side)[None, None, :]
        image[rows, columns] = tiles


def png(image):
    picture = bpy.data.images.new('paint', SHEET, SHEET)
    pixels = np.ones((SHEET, SHEET, 4), 'f')
    pixels[:, :, :3] = image[::-1] / np.float32(255)
    picture.pixels.foreach_set(pixels.ravel())
    path = os.path.join(tempfile.mkdtemp(), 'paint.png')
    picture.filepath_raw, picture.file_format = path, 'PNG'
    picture.save()
    bpy.data.images.remove(picture)
    with open(path, 'rb') as file:
        return file.read()


def written(path, place, uv, index, picture):
    parts = [place.astype('<f4').tobytes(), uv.astype('<f4').tobytes(), index.astype('<u4').tobytes(), picture]
    views, body = [], b''
    for part in parts:
        views.append({'buffer': 0, 'byteOffset': len(body), 'byteLength': len(part)})
        body += part + b'\0' * (-len(part) % 4)
    gltf = {
        'asset': {'version': '2.0'},
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'TEXCOORD_0': 1}, 'indices': 2, 'material': 0}]}],
        'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}}}],
        'textures': [{'source': 0}],
        'images': [{'bufferView': 3, 'mimeType': 'image/png'}],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(place), 'type': 'VEC3', 'min': place.min(0).tolist(), 'max': place.max(0).tolist()},
            {'bufferView': 1, 'componentType': 5126, 'count': len(uv), 'type': 'VEC2'},
            {'bufferView': 2, 'componentType': 5125, 'count': index.size, 'type': 'SCALAR'},
        ],
        'bufferViews': views,
        'buffers': [{'byteLength': len(body)}],
    }
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as file:
        file.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(text) + len(body), len(text), 0x4E4F534A) + text + struct.pack('<II', len(body), 0x004E4942) + body)


def contents(path):
    with open(path, 'rb') as file:
        data = file.read()
    return json.loads(data[20:20 + struct.unpack_from('<I', data, 12)[0]])


def finished(sculpt, name, folder):
    meshes = []
    for part in sculpt.parts:
        mesh = part.mesh
        if part.relief:
            place = pointsof(mesh)
            moved = place + normalsof(mesh) * part.relief(place, normalsof(mesh))[:, None]
            mesh = mesh.copy()
            mesh.vertices.foreach_set('co', moved.astype('f').ravel())
            mesh.update()
        meshes.append(mesh)
    whole = together(*meshes)
    place, faces = pointsof(whole), facesof(whole)
    sizes = [len(mesh.vertices) for mesh in meshes]
    starts = np.cumsum([0, *sizes])
    owner = np.arange(len(meshes)).repeat(sizes)
    held(sculpt, place, faces, owner)
    normal = normalsof(whole)
    light = shaded(place, faces, normal)
    fold = folds(place, faces, normal)
    faces = faces[(light[faces] >= HIDDEN).any(1)]
    if len(faces) > MOST_FACES:
        raise ValueError(f'{len(faces)} faces, {MOST_FACES} at most')
    side = SHEET // math.ceil(math.sqrt(len(faces)))
    image = np.zeros((SHEET, SHEET, 3), 'u1')
    for i, part in enumerate(sculpt.parts):
        cells = np.nonzero(owner[faces[:, 0]] == i)[0]
        if not len(cells):
            continue
        some = faces[cells]
        spans = np.linalg.norm(place[some[:, :3]] - place[some[:, 1:]], axis=2)
        weights = grid(int(np.clip(math.ceil(np.percentile(spans, 75) / FINE) + 1, 2, side)))
        spots = spread(place, some, weights)
        ways = unit(spread(normal, some, weights))
        if callable(part.paint):
            color = part.paint(spots, ways, *(spread(np.asarray(trait, float), some - starts[i], weights) for trait in part.traits))
        else:
            color = spread(part.paint, some - starts[i], weights)
        color = worn(color.clip(0, 1), spots, spread(fold, some, weights), part.wear)
        bright = spread(light, some, weights).clip(0.35, 1)
        color = color.clip(0, 1) ** (1 + 0.5 * (1 - bright))[:, None] * (0.5 + 0.5 * bright)[:, None]
        mosaic(color.reshape(len(some), -1, 3), cells, side, image)
    wide = SHEET // side
    count = np.arange(len(faces))
    at = np.stack([count % wide, count // wide], 1) * side
    ends = np.array([(0.5, 0.5), (side - 0.5, 0.5), (side - 0.5, side - 0.5), (0.5, side - 0.5)])
    uv = (at[:, None] + ends[None]) / SHEET
    three = faces[:, 2] == faces[:, 3]
    base = np.arange(len(faces))[:, None] * 4
    index = np.concatenate([base + (0, 1, 2), base[~three] + (0, 2, 3)])
    turned = place[faces].reshape(-1, 3)
    path = os.path.join(folder, f'{name}.glb')
    written(path, np.stack([turned[:, 0], turned[:, 2], -turned[:, 1]], 1), uv.reshape(-1, 2), index, png(image))
    size = np.ptp(place, axis=0)
    print(name, len(faces), 'faces', 'x'.join(f'{v:.2f}' for v in size), flush=True)
    return path


if __name__ == '__main__':
    folder = tempfile.mkdtemp()
    grey = lambda place, normal: np.full_like(place, 0.5)
    body = voxels(lambda P: ball(P, (0, 0, 1), (0.6, 0.6, 1)), (-1, -1, -0.2), (1, 1, 2.2))
    horn = lambda low: skin(Tube([(0, 0, low, 0.1), (0, 0, low + 0.6, 0.04)]))
    held_horn, loose_horn = Sculpt(), Sculpt()
    for sculpt, low in ((held_horn, 1.8), (loose_horn, 2.4)):
        sculpt.add('body', body.copy(), grey)
        sculpt.add('horn', horn(low), grey)
    for mesh in (body, horn(1.8), locks([(0, 0, 0)], [(0, 0, 1)], 1, 0.2), sheet(np.stack(np.meshgrid([0, 1], [0, 1], [0.0]), -1)[:, :, 0])):
        corners = pointsof(mesh)[facesof(mesh)]
        assert np.einsum('ij,ij->i', corners[:, 0], np.cross(corners[:, 1], corners[:, 2]) + np.cross(corners[:, 2], corners[:, 3])).sum() > 0, mesh.name
    light = shaded(pointsof(body), facesof(body), normalsof(body))
    assert light.min() > 0.9, light.min()
    seen = []
    ball_paint = lambda place, normal, high: seen.append((place, high)) or grey(place, normal)
    held_horn.add('ring', body.copy(), ball_paint, traits=(pointsof(body)[:, 2],))
    path = finished(held_horn, 'held', folder)
    assert len(seen[0][0]) > 4 * len(body.vertices)
    assert np.abs(seen[0][0][:, 2] - seen[0][1]).max() < 1e-6
    gltf = contents(path)
    assert len(gltf['nodes']) == len(gltf['meshes']) == len(gltf['meshes'][0]['primitives']) == 1
    assert len(gltf['images']) == 1
    try:
        finished(loose_horn, 'loose', folder)
    except Loose as problem:
        assert 'horn' in str(problem)
        print('caught', problem)
    else:
        raise AssertionError('a floating horn was accepted')
