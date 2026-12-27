import math
import os
import random
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

from carving import TAU, Model, carve, cells, grid, lump, mix, prism, smooth, solid, stone, tone, tube, worn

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
carve(MODELS, 'volcano')
