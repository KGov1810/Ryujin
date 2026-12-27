import math
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np
from mathutils import Matrix, Vector, noise

import painting
from bosses import BRASS, G, GOLD, LEATHER, WOOD, cloth, crate, dough, exact, faceted, facing, lathe, lerp, light, meshed, metal, moved, orb, outward, pills, placed, plain, ring, spline, stalk, whiskers
from carving import TAU, grid, mix, smooth, tone
from painting import Painted, clouded, ease, fuzz, hashed, pair, seen

BUDGET = 3500
STERN, LENGTH = -1.75, 3.3
PROPELLERS = ((-1.14, 0.72, 0.0), (1.14, 0.72, 0.0))
BLADE = 0.46
INDIGO, CRIMSON, GILT = ('#0a0d34', '#2f3da8'), ('#7a0f1c', '#ff5a3c'), ('#8a5212', '#ffd765')
JADE, CINNABAR, OCHRE = ('#0a3a3c', '#23a08c'), ('#5a100c', '#d23c26'), ('#8a5a1c', '#f0c468')
BARE = '#a8683a'
NECK = [(0, 0.56, 0.8, 0.16), (0, 0.8, 1.32, 0.2), (0, 1.03, 1.64, 0.215), (0, 1.24, 1.77, 0.195), (0, 1.4, 1.76, 0.185), (0, 1.55, 1.9, 0.17)]
TAIL = [(0, 0.5, -1.35, 0.2), (0, 0.85, -1.74, 0.19), (0, 1.3, -1.92, 0.15), (0, 1.75, -1.96, 0.115), (0, 2.1, -1.84, 0.08)]
THUNDER = [(-.3, .43, .3, .43), (0, .43, 0, .05), (-.43, .29, .43, .29), (-.43, .29, -.47, .14), (.43, .29, .38, .15), (-.29, .2, -.13, .17), (-.29, .09, -.13, .06), (.13, .2, .29, .17), (.13, .09, .29, .06), (-.29, -.05, .29, -.05), (-.29, -.05, -.29, -.46), (.29, -.05, .29, -.46), (-.29, -.255, .29, -.255), (-.29, -.45, .29, -.45), (0, -.05, 0, -.45)]


def tiles(a, b, size):
    x, y = a / size, b / size
    first = np.ceil((y - 0.5) / 0.28)
    best, found = np.full(len(a), 0.5), np.zeros(len(a), bool)
    for i in range(4):
        row = first + i
        side = np.mod(row, 2) * 0.5
        away = np.hypot(x - np.floor(x - side + 0.5) - side, y - row * 0.28) / 0.5
        fresh = ~found & (away < 1)
        best = np.where(fresh, away, best)
        found |= fresh
    return best


def curl(u, v, r, flip):
    away, around = np.hypot(u, v), np.arctan2(v, u * flip)
    line = np.abs(np.mod(away / r * 1.9 - around / TAU, 1) - 0.5)
    return ease(0.2, 0.32, line) * ease(r, r * 0.92, away)


def clouds(a, b, size):
    x, y = a / size, b / size
    row = np.floor(y * 1.5)
    x = x + 0.5 * np.mod(row, 2)
    u, v = np.mod(x, 1) - 0.5, (y * 1.5 - row - 0.5) / 1.5
    left, right, top = curl(u + 0.19, v + 0.06, 0.16, 1), curl(u - 0.19, v + 0.06, 0.16, -1), curl(u, v - 0.08, 0.19, 1)
    inside = np.hypot(u, v - 0.08) < 0.19
    body = np.where(inside, top, np.maximum(left, right))
    tail = ease(0.022, 0.01, np.abs(v + 0.23 + 0.03 * np.sin(u * 12))) * ease(0.46, 0.4, np.abs(u))
    return np.maximum(body, tail)


def fret(a, b, size):
    x, y = a / size, b / size
    cell = np.floor(x)
    u, v = (x - cell - 0.5) * np.where(np.mod(cell, 2) == 0, 1, -1), y - np.floor(y) - 0.5
    away = np.maximum(np.abs(u), np.abs(v))
    lap = np.where(np.abs(u) > np.abs(v), np.where(u > 0, v / np.maximum(away, 1e-6), 4 - v / np.maximum(away, 1e-6)), np.where(v > 0, 2 - u / np.maximum(away, 1e-6), 6 + u / np.maximum(away, 1e-6))) / 8
    line = np.abs(np.mod(away * 6 - lap, 1) - 0.5)
    return ease(0.2, 0.3, line) * ease(0.47, 0.43, away)


def tomoe(a, b, size):
    x, y = a / size, b / size
    mark = np.zeros(len(a))
    for k in range(3):
        w = k * TAU / 3
        u, v = x * math.cos(w) + y * math.sin(w), y * math.cos(w) - x * math.sin(w)
        head = ease(0.03, -0.03, np.hypot(u - 0.36, v) - 0.23)
        away, around = np.hypot(u, v), np.mod(np.arctan2(v, u), TAU)
        width = 0.2 * (1 - around / 2.5)
        tail = ease(0.03, -0.03, np.abs(away - 0.4 - 0.08 * around) - width) * (around < 2.5)
        mark = np.maximum(mark, np.maximum(head, tail))
    return np.maximum(mark, ease(0.05, 0.02, np.abs(np.hypot(x, y) - 0.86)))


def emblem(middle, size):
    def draw(s):
        x, y = (s.place[:, 0] - middle[0]) / size, (s.place[:, 2] - middle[1]) / size
        near = np.full(len(x), 9.0)
        for x0, y0, x1, y1 in THUNDER:
            dx, dy = x1 - x0, y1 - y0
            t = np.clip(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1)
            near = np.minimum(near, np.hypot(x - x0 - t * dx, y - y0 - t * dy) - 0.036 + 0.014 * t)
        away = np.hypot(x, y)
        halo = np.maximum(ease(0.03, 0.015, np.abs(away - 0.72)), ease(0.02, 0.008, np.abs(away - 0.79)))
        far = clouds(s.place[:, 0], s.place[:, 2], 0.3) * ease(0.84, 0.9, away) * 0.75
        return np.maximum(np.maximum(ease(0.012, -0.004, near), halo), far)
    return draw


def hullwork(s):
    return clouds(s.place[:, 1], s.place[:, 2] * 1.1 + 0.05, 0.46)


def fretted(s):
    z = -s.place[:, 1]
    u = (z + 1.75) / 3.3
    top = 0.78 + 0.26 * ease(0.7, 1, u) + 0.46 * ease(0.34, 0, u)
    v = (s.place[:, 2] - top) / 0.135 + 0.98
    return fret(z, (v + 0.02) * 0.125, 0.125) * ease(0.02, 0.06, v) * ease(0.98, 0.94, v)


def laced(s):
    row = np.mod(s.place[:, 2] / 0.075, 1)
    turn = np.arctan2(s.place[:, 0], -(s.place[:, 1] + 0.35))
    knot = np.abs(np.mod(turn * 7, 1) - 0.5)
    return ease(0.2, 0.12, knot) * ease(0.12, 0.2, row) * ease(0.78, 0.68, row)


def lames(s):
    row = np.mod(s.place[:, 2] / 0.075, 1)
    turn = np.arctan2(s.place[:, 0], -(s.place[:, 1] + 0.35)) if s.place[:, 2].min() > 0.7 else s.a
    plate = np.abs(np.sin(turn * 22))
    return (0.35 + 0.65 * row ** 0.6) * ease(0.0, 0.14, row) * (0.75 + 0.25 * plate ** 0.4)


def lacquer(s):
    return 0.6 + 0.4 * clouded(s.place * 5, 3)


def decked(s):
    line = np.abs(np.mod(s.place[:, 0] / 0.125, 1) - 0.5)
    cut = np.abs(np.mod(s.place[:, 1] / 0.9 + np.floor(s.place[:, 0] / 0.125) * 0.37, 1) - 0.5) * 0.9
    return ease(0.5, 0.44, line) * ease(0.0, 0.02, np.abs(cut - 0.45)) * (0.7 + 0.3 * fuzz(np.stack([s.place[:, 0] * 60, s.place[:, 1] * 5, s.place[:, 2]], 1), 3))


def grained(along, across):
    return np.abs(np.sin(8 * clouded(pair(along * 2.2, across * 22), 3))) ** 0.6


def seam(across, along, wide, long):
    row = np.floor(across / wide)
    side = np.abs(across / wide - row - 0.5) * wide
    end = np.abs(np.mod(along / long + row * 0.39, 1) - 0.5) * long
    gap = np.minimum(wide / 2 - side, long / 2 - end)
    nail = np.hypot(np.abs(long / 2 - end) - 0.035, side - wide * 0.22)
    return row, gap, nail


def boards(across, along, wide, long=0.62):
    row, gap, nail = seam(across, along, wide, long)
    return ease(0.002, 0.016, gap) * (0.66 + 0.34 * grained(along + row * 1.7, across)) * (1 - 0.7 * ease(0.016, 0.01, nail))


def painted_wood(place, base, across, along, wide, wear, long=0.62):
    row, gap, _ = seam(across, along, wide, long)
    base = base * (0.78 + 0.44 * hashed(pair(row, np.floor(along / long + row * 0.39)), 5))[:, None]
    scrape = clouded(pair(along * 3.2 + row * 5, across * 30), 8) + 0.5 * (clouded(place * 3.6, 4) - 0.5) + 0.12 * ease(0.034, 0.008, gap)
    base = base * (1 - 0.72 * ease(0.013, 0.004, gap))[:, None]
    bare = tone(BARE) * (0.5 + 0.7 * grained(along, across))[:, None]
    return base + (bare - base) * (0.92 * ease(0.62 - wear, 0.69 - wear, scrape) * ease(0.004, 0.012, gap))[:, None]


def follow(path):
    line = np.array([(-z, y, r) for _, y, z, r in spline(path, 60)])
    step = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))])
    way = np.gradient(line[:, :2], axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]

    def read(s):
        spot = s.place[:, 1:3]
        near = np.argmin(((spot[:, None] - line[None, :, :2]) ** 2).sum(2), axis=1)
        off = spot - line[near, :2]
        along = step[near] + (off * way[near]).sum(1)
        out = off[:, 0] * way[near, 1] - off[:, 1] * way[near, 0]
        return np.arctan2(s.place[:, 0], -out), along
    return read


def staved(path):
    read = follow(path)

    def relief(s):
        turn, along = read(s)
        return boards(turn * 0.2 + 0.0785, along, 0.157) * (1 - 0.3 * tiles(turn * 0.2, along, 0.17) ** 5)

    def over(s, base):
        turn, along = read(s)
        belly = ease(0.44, 0.38, np.abs(turn))[:, None]
        shade = np.clip(base @ np.array((0.3, 0.6, 0.1)) / 0.2, 0.35, 1.3)[:, None]
        base = base + (tone(OCHRE[1]) * 0.62 * shade - base) * belly
        return painted_wood(s.place, base, turn * 0.2 + 0.0785, along, 0.157, -0.03)
    return relief, over


def planked(wide, wear, long, read):
    def relief(s):
        return boards(*read(s), wide, long)

    def over(s, base):
        return painted_wood(s.place, base, *read(s), wide, wear, long)
    return relief, over


HULL, HULL_PAINT = planked(0.115, -0.05, 0.95, lambda s: (s.place[:, 2], s.place[:, 1]))
STERN_WOOD, STERN_PAINT = planked(0.115, -0.05, 0.95, lambda s: (s.place[:, 2], s.place[:, 0]))
HEAD, HEAD_PAINT = planked(0.125, -0.03, 5, lambda s: (s.place[:, 2] + 0.25 * s.place[:, 1], s.place[:, 1]))
MANE, MANE_PAINT = planked(0.135, -0.02, 5, lambda s: (s.place[:, 2] - 0.62 * s.place[:, 1], -s.place[:, 1] - 0.5 * s.place[:, 2]))
NECK_WOOD, NECK_PAINT = staved(NECK)
TAIL_WOOD, TAIL_PAINT = staved(TAIL)

painting.MOTIFS.update({'clouds': clouds, 'tomoe': tomoe})
painting.LOOKS.update({
    'deck': (decked, 0.4, 0.85, 0.2), 'lames': (lames, 0.32, 0.85, 0.25), 'lacquer': (lacquer, 0.03, 0.2, 0.3), 'gild': (painting.gold, 0.06, 0.4, 0.4),
    'hull': (HULL, 0.3, 0.85, 0.4), 'stern': (STERN_WOOD, 0.3, 0.85, 0.4), 'head': (HEAD, 0.26, 0.8, 0.5), 'mane': (MANE, 0.3, 0.85, 0.5),
    'neck': (NECK_WOOD, 0.3, 0.9, 0.4), 'tail': (TAIL_WOOD, 0.3, 0.9, 0.4),
})


def gilt(glint=0.0, **more):
    def paint(at, way, edge):
        bright = 0.2 + 0.55 * smooth(-0.2, 0.95, way.z * 0.8 - way.y * 0.3 - way.x * 0.35) + 2 * max(0, edge)
        return mix(*GILT, bright + glint), 0
    return seen(paint, 'gild', **more)


def jade(kind, **more):
    return seen(lambda at, way, edge: (jaded(at, way, edge), 0), kind, **more)


def jaded(at, way, edge):
    return mix(*JADE, 0.34 + 0.46 * max(0, way.z) + 0.18 * max(0, -way.x) + 0.12 * noise.noise(at * 4) + 2 * edge)


def fang(root, tip, width, sides=3, flat=1.0):
    a, b = G(*root), G(*tip)
    way = (b - a).normalized()
    side = way.orthogonal().normalized()
    up = way.cross(side)
    verts = [a + (side * math.cos(k * TAU / sides) + up * math.sin(k * TAU / sides) * flat) * width for k in range(sides)] + [b]
    return faceted(outward(meshed('fang', verts, [(k, (k + 1) % sides, sides) for k in range(sides)] + [tuple(range(sides))])))


def panel(model, outline, thick, paint, x=lambda z: 0):
    n = len(outline)
    verts = [G(x(z) + d, y, z) for d in (-thick, thick) for y, z in outline]
    for d, low in ((-1, 0), (1, n)):
        side = meshed('side', verts[low:low + n], [tuple(range(n))])
        exact(model, facing(side, sum(verts, Vector()) / (2 * n) - Vector((d, 0, 0))), paint)
    rim = outward(meshed('rim', verts, [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]))
    exact(model, faceted(rim), gilt(0.05))


def locks(roots, tips, inner):
    line = []
    for a, b, tip in zip(roots, roots[1:], tips):
        up = (lerp(a[0], tip[0], 0.55) - 0.02, lerp(a[1], tip[1], 0.5) - 0.02)
        down = (lerp(b[0], tip[0], 0.45) - 0.05, lerp(b[1], tip[1], 0.62) - 0.02)
        line += [a, up, tip, down]
    return line + [roots[-1]] + inner


def beam(u):
    return lerp(0.52, 0.64, u / 0.5) if u < 0.5 else 0.64 * math.sqrt(max(0, 1 - ((u - 0.5) / 0.5) ** 2.6)) + 0.03


def rail(u):
    return 0.78 + 0.26 * smooth(0.7, 1, u) + 0.46 * smooth(0.34, 0, u)


def keel(u):
    return 0.1 + 0.66 * smooth(0.6, 1.05, u) + 0.3 * smooth(0.25, 0, u)


def gunwale(side, z, lift=0.0):
    u = (z - STERN) / LENGTH
    return (side * beam(u), rail(u) + lift, z)


def ship(model):
    def shell(low, high, out, across):
        rows = []
        for c in range(across + 1):
            angle = (lerp(low, high, c / across) - 0.5) * math.pi
            rows.append([G(math.sin(angle) * (beam(u) + out), rail(u) - (rail(u) - keel(u) + out) * max(0, math.cos(angle)) ** 0.7, STERN + u * LENGTH) for u in (i / 10 for i in range(11))])
        return facing(grid(rows), G(0, 0.8, 0))
    exact(model, shell(0.25, 0.75, 0, 4), jade('hull', over=HULL_PAINT))
    for low in (0.0, 0.75):
        exact(model, shell(low, low + 0.25, 0.0, 2), cloth(*INDIGO, draw=hullwork, thread='#ffd970', ink=1, kind='hull', over=HULL_PAINT, fine=1.2))
    for low in (-0.01, 0.95):
        exact(model, shell(low, low + 0.06, 0.03, 1), gilt(0.1, draw=fretted, thread='#5a2606', ink=0.8))
    for low in (0.235, 0.735):
        exact(model, shell(low, low + 0.03, 0.012, 1), gilt())
    deck = [[G(q * beam(u) * 0.97, rail(u) - 0.05, STERN + u * LENGTH) for q in (-1, 0, 1)] for u in (i / 7 for i in range(8))]
    exact(model, facing(grid(deck), G(0, -3, 0)), seen(lambda at, way, edge: (mix('#4a2a20', '#c08a5c', 0.6 + 0.3 * noise.noise(at * 4)), 0), 'deck'))
    half = [((c / 8) - 0.5) * math.pi for c in range(9)]
    back = meshed('back', [G(math.sin(a) * beam(0), rail(0) - (rail(0) - keel(0)) * max(0, math.cos(a)) ** 0.7, STERN) for a in half], [tuple(range(9))])
    exact(model, facing(back, G(0, 0.8, 0)), cloth(*INDIGO, motif='clouds', thread='#ffd970', size=0.36, ink=0.95, kind='stern', over=STERN_PAINT))
    for side in (-1, 1):
        exact(model, stalk([(*gunwale(side, z, 0.17), 0.03) for z in (-1.7, -1.1, -0.4, 0.4, 0.95, 1.3)], 3, 7), plain('#d8372c'))
        for z in (-1.68, 0.62):
            exact(model, crate(gunwale(side, z, 0.1), (0.026, 0.12, 0.026), 0), gilt())


def dragon(model):
    high, ahead, size = 1.56, 1.96, 1.18
    H = lambda x, y, z, *r: (x, high + y * size, ahead + z * size, *[q * size for q in r])
    lowered = lambda line: [(y - 0.24 * smooth(1.05, 1.55, y), z + 0.06) for y, z in line]
    red = seen(lambda at, way, edge: (mix(*CINNABAR, 0.42 + 0.3 * max(0, way.z) + 0.3 * abs(way.x) * (0.6 + 0.5 * noise.noise(at * 4))), 0), 'mane', over=MANE_PAINT, fine=1.25)
    exact(model, stalk(NECK, 8, 8, 1.25, (1, 0, 0)), jade('neck', over=NECK_PAINT, fine=1.5))
    panel(model, lowered(locks([(2.06, 1.72), (1.84, 1.46), (1.58, 1.42), (1.34, 1.42), (1.1, 1.36)], [(2.3, 1.12), (2.02, 0.98), (1.7, 0.98), (1.42, 1.02)], [(1.1, 1.52), (1.5, 1.6), (1.85, 1.66)])), 0.045, red)

    def face(at, way, edge):
        x, y, z = at.x, (at.z - high) / size, (-at.y - ahead) / size
        lip = max(smooth(0.05, 0.02, abs(y + 0.1)) * smooth(0.0, 0.1, z), smooth(0.08, 0.05, math.hypot(abs(x) - 0.08, y - 0.07, z - 0.56)))
        tint = mix(jaded(at, way, edge), mix(*GILT, 0.65 + 0.35 * max(0, way.z)), 0.85 * lip)
        for s in (-1, 1):
            tint = mix(tint, '#1c0604', smooth(0.05, 0.025, math.hypot(x - s * 0.09, y - 0.065, z - 0.63)))
        return tint, 0
    upper = [orb(H(0, 0, 0), (0.2, 0.2, 0.23), 10, 7)] + pills([H(0, 0.03, 0.05, 0.165), H(0, -0.01, 0.25, 0.12), H(0, -0.03, 0.4, 0.1), H(0, 0.02, 0.54, 0.105), H(0, 0.1, 0.6, 0.055)])
    for s in (-1, 1):
        upper += pills([H(s * 0.13, -0.06, 0.0, 0.1), H(s * 0.1, -0.075, 0.28, 0.06), H(s * 0.08, -0.06, 0.52, 0.055)])
        upper += pills([H(s * 0.08, 0.05, 0.58, 0.06), H(s * 0.12, 0.09, 0.48, 0.038)])
        upper += pills([H(s * 0.06, 0.11, 0.3, 0.045), H(s * 0.14, 0.17, 0.14, 0.055), H(s * 0.2, 0.2, -0.04, 0.035)])
    model.add(dough(upper, 0.014, 1), seen(face, 'head', over=HEAD_PAINT, fine=1.7), 1.25)
    jaw = pills([H(0, -0.15, 0.0, 0.12), H(0, -0.25, 0.24, 0.08), H(0, -0.27, 0.42, 0.075)]) + pills([H(0, -0.27, 0.42, 0.07), H(0, -0.2, 0.5, 0.04)])
    model.add(dough(jaw, 0.018, 1), seen(lambda at, way, edge: (mix(*OCHRE, 0.35 + 0.4 * max(0, way.z) - 0.2 * way.x), 0), 'head', over=HEAD_PAINT, fine=1.5), 0.9)
    exact(model, stalk([H(0, -0.1, 0.02, 0.12), H(0, -0.17, 0.26, 0.085), H(0, -0.19, 0.4, 0.05)], 5, 3, 0.55, (1, 0, 0)), plain('#8a1420'))
    exact(model, orb(H(0, -0.135, 0.44), (0.085, 0.085, 0.085), 7, 5), light('#1f8cff', '#e8fbff'))
    ivory = plain('#f6e6bd')
    for s in (-1, 1):
        exact(model, fang(H(s * 0.08, -0.08, 0.53), H(s * 0.085, -0.22, 0.54), 0.036), ivory)
        exact(model, fang(H(s * 0.095, -0.1, 0.34), H(s * 0.09, -0.18, 0.34), 0.028), ivory)
        exact(model, fang(H(s * 0.065, -0.22, 0.44), H(s * 0.08, -0.1, 0.46), 0.03), ivory)
        exact(model, fang(H(s * 0.075, -0.21, 0.24), H(s * 0.09, -0.14, 0.25), 0.024), ivory)
        exact(model, orb(H(s * 0.128, 0.075, 0.2), (0.056, 0.05, 0.06), 6, 4), light('#2f9cff', '#f0fcff'))
        lid = [[G(*H(s * (0.06 + 0.14 * q), 0.12 + 0.06 * q - 0.05 * p, 0.31 - 0.17 * q + 0.035 * p)) for q in (0, 0.5, 1)] for p in (0, 1)]
        exact(model, facing(grid(lid), G(0, 1.2, 0)), gilt(0.1))
        for a, b in (((0.12, 0.17, 0.2), (0.27, 0.32, 0.02)), ((0.16, 0.18, 0.08), (0.27, 0.34, -0.14))):
            exact(model, fang(H(s * a[0], *a[1:]), H(s * b[0], *b[1:]), 0.055, 3, 0.7), gilt(0.05))
        antler = [H(s * 0.08, 0.15, 0.03, 0.055), H(s * 0.19, 0.29, -0.1, 0.048), H(s * 0.35, 0.35, -0.28, 0.042), H(s * 0.42, 0.5, -0.4, 0.03), H(s * 0.38, 0.62, -0.38, 0.008)]
        exact(model, stalk(antler, 4, 6), gilt(0.05))
        exact(model, fang(H(s * 0.19, 0.28, -0.1), H(s * 0.22, 0.48, -0.06), 0.045), gilt(0.05))
        exact(model, stalk([H(s * 0.18, 0.05, -0.04, 0.05), H(s * 0.3, 0.1, -0.14, 0.075), H(s * 0.34, 0.18, -0.3, 0.006)], 3, 3, 0.45), jade('head', over=HEAD_PAINT))
        exact(model, stalk([H(s * 0.1, -0.02, 0.56, 0.03), H(s * 0.2, -0.05, 0.5, 0.034), H(s * 0.23, 0.02, 0.36, 0.03), H(s * 0.19, 0.08, 0.31, 0.024), H(s * 0.19, 0.03, 0.39, 0.012)], 3, 8), gilt(0.1))
        panel(model, lowered(locks([(1.92, 1.9), (1.72, 1.62), (1.5, 1.62), (1.38, 1.7)], [(2.12, 1.3), (1.74, 1.18), (1.34, 1.3)], [(1.56, 1.92)])), 0.03, red, lambda z, s=s: s * (0.17 + 0.34 * (1.9 - z)))
        scroll = [(*gunwale(s, 0.75, 0.02), 0.03), (*gunwale(s, 1.25, 0.06), 0.045), (s * 0.27, 1.16, 1.6, 0.05), (s * 0.24, 1.24, 1.74, 0.045), (s * 0.235, 1.35, 1.66, 0.036), (s * 0.24, 1.29, 1.57, 0.028), (s * 0.24, 1.22, 1.63, 0.012)]
        exact(model, stalk(scroll, 3, 9), gilt(0.05))
    panel(model, [(y - 0.24, z + 0.06) for y, z in ((1.5, 2.36), (1.36, 2.42), (1.2, 2.3), (1.32, 2.26), (1.26, 2.12), (1.12, 2.04), (1.32, 1.96), (1.5, 1.98))], 0.045, red)
    exact(model, stalk(TAIL, 6, 5, 1.2, (1, 0, 0)), jade('tail', over=TAIL_PAINT))
    panel(model, [(2.02, -1.74), (2.4, -1.62), (2.86, -1.78), (2.5, -1.86), (2.42, -1.93), (2.64, -2.22), (2.3, -2.12), (2.2, -2.04), (2.3, -2.4), (2.06, -2.2), (1.98, -1.98)], 0.045, red)


def machinery(model):
    for x, y, z in PROPELLERS:
        side = math.copysign(1, x)
        for i in range(4):
            a = i * TAU / 4 + 0.4
            s, c = math.sin(a), math.cos(a)
            turn = lambda p, q, d: G(x + p * c + q * s, y + q * c - p * s, z + d)
            blade = meshed('blade', [turn(-0.03, 0.03, 0.02), turn(0.03, 0.03, -0.02), turn(0.13, 0.28, -0.035), turn(0.06, 0.43, -0.03), turn(-0.05, 0.43, 0.03), turn(-0.08, 0.22, 0.035)], [(0, 1, 2, 5), (5, 2, 3, 4)])
            exact(model, faceted(blade), seen(lambda at, way, edge, x=x, y=y: (mix(mix('#c9d8f4', '#ffffff', 0.5), '#e0432c', smooth(0.3, 0.34, math.hypot(at.x - x, at.z - y))), 0), 'steel'))
        exact(model, orb((x, y, z), (0.09, 0.09, 0.05), 6, 3), gilt(0.1))
        exact(model, orb((x, y, z - 0.25), (0.13, 0.13, 0.19), 6, 4), cloth(*INDIGO, motif='swirls', thread='#ffd970', size=0.12))
        exact(model, lathe([(-0.045, BLADE + 0.03), (0, BLADE + 0.09), (0.045, BLADE + 0.03)], 14, (x, y, z), (math.pi / 2, 0, 0), False), gilt())
        exact(model, stalk([(side * 0.5, 0.62, -0.34, 0.06), (x, y, z - 0.26, 0.055)], 4, 2), metal(BRASS))
        exact(model, stalk([(side * 0.58, 0.9, -0.2, 0.034), (x, y + BLADE + 0.07, z - 0.02, 0.025)], 3, 2), metal(BRASS))


def storm(model):
    high, back, big, r = 1.74, -0.3, 0.98, 0.215
    upright = (math.pi / 2, 0, 0)
    exact(model, ring((0, high, back), big, big, 0.035, 10, 3, upright), metal(GOLD))
    for k in range(7):
        a = (k - 3) * 0.66
        x, y = math.sin(a) * big, high + math.cos(a) * big
        skin = lambda name, d: meshed(name, [G(x + math.sin(q * TAU / 8) * r * 0.86, y + math.cos(q * TAU / 8) * r * 0.86, back + d) for q in range(8)], [tuple(range(8))])
        exact(model, lathe([(-0.12, r * 0.86), (0.09, r * 0.98)], 8, (x, y, back), upright, False), cloth('#8a1018', '#ff5040', kind='lacquer', motif='clouds', thread='#ffd970', size=0.16, ink=0.8))
        exact(model, lathe([(0.085, r * 0.98), (0.115, r * 0.82)], 8, (x, y, back), upright, False), gilt())
        exact(model, facing(skin('rear', -0.118), G(x, y, back + 1)), cloth('#5a0a12', '#e0402c', kind='lacquer'))
        exact(model, facing(skin('front', 0.112), G(x, y, back - 1)), seen(lambda at, way, edge: (mix('#d9b27a', '#fff6de', 0.72), 0), 'plain', motif='tomoe', size=r * 0.86, thread='#1c2470', ink=1))

    foot, tall, z = 1.36, 1.35, -1.12
    exact(model, stalk([(0, 0.75, z - 0.04, 0.055), (0, foot + tall + 0.16, z - 0.08, 0.035)], 4, 2), metal(WOOD))
    exact(model, orb((0, foot + tall + 0.2, z - 0.08), (0.07, 0.09, 0.07), 6, 4), gilt(0.1))
    def spot(u, v):
        span = 0.74 * (0.74 + 0.4 * math.sin(min(1, v * 1.15) * math.pi * 0.62))
        return lerp(-1, 1, u) * span, foot + tall * v + 0.12 * (1 - (2 * u - 1) ** 2) * v, z + 0.05 + 0.15 * math.sin(u * math.pi) + 0.03 * math.sin(v * math.pi * 5) ** 2
    exact(model, facing(grid([[G(*spot(u / 4, v / 5)) for u in range(5)] for v in range(6)]), G(0, foot, z - 3)), cloth('#10165a', '#3a49c0', kind='canvas', draw=emblem((0, foot + tall * 0.52 + 0.03), 0.62), thread='#ffe08a', ink=1), True)
    for k in range(6):
        batten = [(x, y, ahead + 0.01, 0.024) for x, y, ahead in (spot(u, k / 5) for u in (0, 0.5, 1))]
        exact(model, stalk(batten, 3, 3), plain('#d8372c') if k in (0, 5) else metal(GOLD))
    for s in (-1, 1):
        x, z = s * 0.52, -1.5
        exact(model, stalk([(x, 1.1, z, 0.035), (x * 1.25, 2.3, z, 0.022)], 4, 2), metal(BRASS))
        exact(model, lathe([(0, 0.03), (0.02, 0.1), (0.05, 0.03)], 6, (x * 1.177, 1.95, z), capped=False), gilt())
        exact(model, orb((x * 1.25, 2.38, z), (0.11, 0.11, 0.11), 6, 4), light('#2a90ff', '#e8fbff'))
        way = [(0, 0), (0.17, -0.12), (0.09, -0.2), (0.34, -0.46), (0.14, -0.25), (0.2, -0.16), (0.02, -0.08)]
        exact(model, outward(meshed('bolt', [G(x * 1.25 + s * p, 2.4 + q, z + d) for d in (0, 0.03) for p, q in way], [tuple(range(7)), tuple(range(7, 14))])), seen(lambda at, way, edge: (mix('#1c86ff', '#9fe6ff', smooth(1.9, 2.4, at.z)), 0), 'plain'), True)


def general(model):
    here = Matrix.Translation(G(0, 0.75, 0.36)) @ Matrix.Scale(1.14, 4)
    put = lambda mesh, paint: exact(model, moved(mesh, here), paint)
    plates = cloth('#07081c', '#343c80', kind='lames', draw=laced, thread='#ffb93a', ink=1, fine=1.15)
    silk = cloth('#c9c0a8', '#ffffff', motif='clouds', thread='#3f63d8', size=0.2, ink=0.85)
    skirt = [[G(math.sin(a) * r * (1 + 0.07 * math.cos(6 * a) * (1 - v)), v * 0.44, math.cos(a) * r * 0.9 * (1 + 0.07 * math.cos(6 * a) * (1 - v))) for a in (k * TAU / 12 for k in range(13))] for v, r in ((0, 0.42), (1, 0.2))]
    put(facing(grid(skirt), G(0, 0.2, 0)), silk)
    for i in range(7):
        a = (i - 3) * 0.66
        rows = [[G(math.sin(a + q) * out, y, math.cos(a + q) * out * 0.92) for q in (-wide, wide)] for wide, y, out in ((0.29, 0.13, 0.41), (0.26, 0.29, 0.33), (0.25, 0.46, 0.235))]
        put(facing(grid(rows), G(0, 0.25, 0)), plates)
    put(lathe([(0.42, 0.2), (0.52, 0.22), (0.66, 0.265), (0.78, 0.24), (0.85, 0.12)], 9), plates)
    put(lathe([(0.41, 0.235), (0.51, 0.25)], 9, capped=False), cloth(*CRIMSON))
    put(orb((0, 0.46, 0.25), (0.09, 0.075, 0.03), 6, 3), gilt(0.1))
    for s in (-1, 1):
        put(stalk([(s * 0.04, 0.44, 0.25, 0.03), (s * 0.09, 0.28, 0.35, 0.045), (s * 0.08, 0.12, 0.42, 0.02)], 4, 3, 0.3, (1, 0, 0)), cloth(*CRIMSON))
        guard = [[G(s * x, y, z * 0.18) for z in (-1, 0, 1)] for x, y in ((0.2, 0.89), (0.36, 0.84), (0.47, 0.66), (0.52, 0.5))]
        put(facing(grid(guard), G(0, 0.5, 0)), plates)
    arms = {1: [(0.26, 0.76, 0.02, 0.09), (0.45, 0.72, 0.17, 0.085), (0.48, 0.93, 0.3, 0.07)], -1: [(-0.26, 0.76, 0.02, 0.09), (-0.46, 0.58, 0.12, 0.085), (-0.34, 0.5, 0.32, 0.07)]}
    for s, path in arms.items():
        put(stalk(path, 6, 4), silk)
        elbow, (x, y, z, _) = path[1:]
        between = lambda share: [lerp(p, q, share) for p, q in zip(elbow, (x, y, z))]
        put(stalk([(*between(0.3), 0.098), (*between(0.95), 0.085)], 6, 2), metal(GOLD))
        put(orb((x, y + 0.03 * s, z + 0.02), (0.08, 0.08, 0.08), 5, 4), metal(LEATHER, 0.1))
    put(stalk([(0.47, 0.84, 0.27, 0.026), (0.5, 1.1, 0.36, 0.026)], 4, 2), cloth(*CRIMSON))
    put(lathe([(-0.014, 0.085), (0.014, 0.085)], 7, (0.5, 1.1, 0.36), (0.3, 0, 0)), gilt())
    steel = seen(lambda at, way, edge: (mix('#1f86ff', '#d8f6ff', smooth(2.0, 3.0, at.z) * 0.6 + 0.4 * abs(way.x)), 1), 'brew')
    put(stalk([(0.5, 1.1, 0.365, 0.045), (0.54, 1.45, 0.45, 0.047), (0.51, 1.75, 0.4, 0.042), (0.46, 1.95, 0.29, 0.004)], 4, 6, 0.32), steel)
    put(stalk([(-0.22, 0.45, 0.28, 0.03), (-0.4, 0.42, -0.1, 0.034), (-0.56, 0.36, -0.48, 0.026)], 5, 3), cloth(*CRIMSON, kind='lacquer', motif='swirls', thread='#ffd970', size=0.1))

    beard = whiskers('#d9d2c8', '#ffffff', 1, 2)
    mask = [orb((0, 1.0, 0.03), (0.17, 0.18, 0.165), 12, 8)] + pills([(-0.09, 0.94, 0.12, 0.07), (0.09, 0.94, 0.12, 0.07)]) + pills([(0, 0.88, 0.12, 0.075), (0, 0.86, 0.17, 0.055)]) + pills([(0, 1.03, 0.17, 0.03), (0, 0.985, 0.215, 0.04)])
    oni = seen(lambda at, way, edge: (mix('#7d1016', '#f2503c', 0.35 + 0.4 * max(0, way.z) + 0.15 * max(0, -way.x) + 4 * edge), 0), 'lacquer')
    model.add(moved(dough(mask, 0.018, 1), here), oni, 0.6)
    for s in (-1, 1):
        eye = [G(s * x, y, z) for x, y, z in ((0.022, 1.02, 0.212), (0.06, 1.015, 0.212), (0.125, 1.055, 0.18), (0.06, 1.05, 0.21))]
        put(meshed('eye', eye, [(0, 1, 2, 3)]), light('#ffe05a', '#ffffff'))
        put(stalk([(s * 0.012, 1.055, 0.215, 0.018), (s * 0.09, 1.095, 0.2, 0.03), (s * 0.19, 1.16, 0.11, 0.004)], 3, 3), beard)
        put(stalk([(s * 0.01, 0.955, 0.235, 0.034), (s * 0.12, 0.915, 0.235, 0.036), (s * 0.27, 1.0, 0.15, 0.004)], 4, 4), beard)
        put(fang((s * 0.045, 0.9, 0.21), (s * 0.05, 0.965, 0.235), 0.016), plain('#fff6dc'))
    put(stalk([(0, 0.87, 0.17, 0.05), (0, 0.74, 0.27, 0.062), (0, 0.58, 0.27, 0.005)], 4, 4, 0.7), beard)
    dome = [[G(math.sin(a) * r, 1.07 + h, math.cos(a) * r - 0.01) for a in (c * TAU / 10 for c in range(11))] for r, h in ((0.225, 0.0), (0.2, 0.14), (0.02, 0.26))]
    put(facing(grid(dome), G(0, 1, 0)), cloth('#07081c', '#343c80', kind='lacquer', motif='clouds', thread='#ffd970', size=0.17, ink=0.9))
    put(fang((0, 1.31, -0.01), (0, 1.45, -0.03), 0.045, 5), gilt(0.1))
    flap = [[G(math.sin(a) * r, y, math.cos(a) * r - 0.03) for a in (lerp(1.05, TAU - 1.05, c / 6) for c in range(7))] for r, y in ((0.21, 1.1), (0.33, 0.97), (0.42, 0.83))]
    put(facing(grid(flap), G(0, 0.9, 0)), plates)
    put(facing(grid([[G(math.sin(a) * r, y, math.cos(a) * r) for a in (lerp(-1.05, 1.05, c / 4) for c in range(5))] for r, y in ((0.21, 1.14), (0.33, 1.13))]), G(0, 0, 0)), gilt())
    put(orb((0, 1.2, 0.21), (0.065, 0.065, 0.035), 6, 3), light('#1f8cff', '#e8fbff'))
    for s in (-1, 1):
        horn = [(0.04, 1.17), (0.21, 1.33), (0.17, 1.4), (0.4, 1.74), (0.29, 1.46), (0.34, 1.38), (0.14, 1.13)]
        faces = [(0, 1, 5, 6), (1, 2, 4, 5), (2, 3, 4)]
        verts = [G(s * x, y, 0.2 + d) for d in (0, 0.035) for x, y in horn]
        put(outward(meshed('horn', verts, faces + [tuple(7 + i for i in f) for f in faces] + [(k, (k + 1) % 7, 7 + (k + 1) % 7, 7 + k) for k in range(7)])), gilt(0.15))
    cape = [[G((q - 0.5) * (0.42 + 0.5 * v), 0.84 - 0.8 * v, -0.2 - 0.26 * v - 0.06 * math.sin(q * math.pi * 3) * v) for q in (k / 5 for k in range(6))] for v in (0, 0.5, 1)]
    put(facing(grid(cape), G(0, 0.4, 1)), cloth(*CRIMSON, motif='clouds', thread='#ffd970', size=0.26, ink=0.85))


def commodore():
    model = Painted()
    for part in (ship, dragon, machinery, storm, general):
        part(model)
    print('commodore', model.exact, 'kept exact')
    return model.build('commodore', BUDGET)
