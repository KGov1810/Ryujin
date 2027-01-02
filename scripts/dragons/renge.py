import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fuzz, limb, locks, mixed, pair, sheet, skin, spline, strands, tint, together, twin, unit, voxels

PLUM, DUSK, ROSE, BLUSH, IVORY = '#47303a', '#7a5059', '#a97a7e', '#cfa8a4', '#efe2d2'
HEART, WINE = '#a65b68', '#7d3b49'
MOSS, JADE, CELADON, MILK = '#26443a', '#527f6b', '#93b196', '#d3dcc0'
AMBER, GOLD, POLLEN = '#9c7426', '#ffdb62', '#ffe278'
NIGHT = '#1d1015'

HEAD = Frame((0, -0.5, 2.35), pitch=0.2, size=1.18)
BACK, FRONT = -np.pi / 2, np.pi / 2
EYE = (0.136, -0.135, 0.05)
POD = np.array((0, -0.32, 0.0))
SPINE = [
    (0, -0.44, 2.35, 0.096), (0, -0.32, 2.41, 0.118), (0, -0.15, 2.34, 0.138), (0, -0.06, 2.12, 0.15), (0, -0.12, 1.85, 0.158),
    (0, -0.22, 1.6, 0.168), (0, -0.31, 1.32, 0.184), (0, -0.14, 1.04, 0.192), (0, 0.19, 0.81, 0.198), (0.06, 0.4, 0.57, 0.203),
    (0.265, 0.29, 0.4, 0.19), (0.18, 0.055, 0.32, 0.172), (-0.11, 0.01, 0.3, 0.158), (-0.31, 0.21, 0.3, 0.147), (-0.24, 0.45, 0.35, 0.132),
    (0.04, 0.58, 0.43, 0.114), (0.38, 0.61, 0.56, 0.093), (0.6, 0.78, 0.82, 0.064), (0.63, 1.01, 1.07, 0.036),
]
UNDER = [
    (0, 0, -1), (0, -0.2, -1), (0, -0.6, -1), (0, -1, -0.1), (0, -1, 0.2), (0, -1, 0.1), (0, -1, 0), (0, -1, -0.4), (0, -0.8, -0.8), (-0.3, -0.4, -1),
    (0, 0, -1), (0, 0, -1), (0, 0, -1), (0, 0, -1), (0, 0, -1), (0.1, 0, -1), (0.5, 0, -1), (1, 0, -0.4), (1, 0, 0),
]


class Body(Tube):
    def where(self, place):
        place = np.asarray(place, 'f')
        along, turn, away = (np.empty(len(place), 'f') for _ in range(3))
        middle, reach = self.middle.astype('f'), self.radius.astype('f')
        pace = self.length / (self.count - 1)
        for first in range(0, len(place), 200_000):
            part = place[first:first + 200_000]
            square = (part**2).sum(1)[:, None] - 2 * part @ middle.T + (middle**2).sum(1)[None]
            near = (np.sqrt(np.maximum(square, 0)) - reach[None]).argmin(1)
            u = np.clip(near + ((part - middle[near]) * self.way[near]).sum(1) / pace, 0, self.count - 1) / (self.count - 1)
            offset = part - self._read(self.middle, u)
            x, y = (offset * self._read(self.side, u)).sum(1), (offset * self._read(self.up, u)).sum(1)
            chosen = slice(first, first + len(part))
            along[chosen], turn[chosen], away[chosen] = u, np.arctan2(y, x), np.linalg.norm(offset, axis=1)
        return along, turn, away


def bodied(count=400):
    line, up = spline(SPINE, 4000), spline(UNDER, 4000)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    pick = np.interp(np.linspace(0, far[-1], count), far, np.arange(4000)).astype(int)
    tube = Body(line[pick], count)
    tube.up = unit(up[pick] - tube.way * (up[pick] * tube.way).sum(1)[:, None])
    tube.side = np.cross(tube.up, tube.way)
    return tube


BODY = bodied()


def near(*point):
    return float(BODY.where(np.array([point], float))[0][0])


SHOULDER, FOOT, COIL, STEM = near(0, -0.23, 1.57), near(0, 0.19, 0.81), near(0.265, 0.29, 0.4), near(0.38, 0.61, 0.56)
PLATE = 0.125


def scaled(tube, around, stretch):
    pace = tube.length / (tube.count - 1)
    rows = np.cumsum(pace / (np.maximum(tube.radius, 0.05) * TAU / around * stretch * 0.5))

    def read(place):
        along, turn, _ = tube.where(place)
        row, column = tube._read(rows, along), turn / TAU * around
        best, seed, rim = np.full(len(place), -1.0), np.zeros(len(place)), np.zeros(len(place))
        for back in range(3):
            line = np.floor(row) - back
            shift = 0.5 * (line % 2)
            cell = np.floor(column + shift)
            x = np.abs(column + shift - cell - 0.5) * 2
            y = (row - line) / 2
            edge = 1 - (x**2.1 + np.clip((y - 0.3) / 1.0, 0, 9) ** 1.9) ** 0.5
            newer = (edge > 0) & (y > best)
            best = np.where(newer, y, best)
            seed = np.where(newer, (line * 7.13 + (cell % around) * 3.71) % 1, seed)
            rim = np.where(newer, edge, rim)
        return best / 1.3, seed, rim
    return read


SCALES = scaled(BODY, 21, 1.25)


def arm(side):
    root = BODY.at(SHOULDER, BACK, -0.14)[0] + (side * 0.13, 0, 0)
    return root, root + (side * 0.17, 0.07, 0.11)


def flesh(P):
    return blend(0.045, BODY.field(P), *(limb(P, *arm(side), 0.098, 0.055) for side in (1, -1)))


def bellyof(place):
    along, turn, away = BODY.where(place)
    sign = (turn - FRONT + np.pi) % TAU - np.pi
    front = np.abs(sign)
    limbs = ease(0.015, 0.06, away - BODY._read(BODY.radius, along))
    wide = np.interp(along, (0, 0.08, 0.3, FOOT, 1), (1.05, 0.95, 0.9, 0.95, 1.0))
    return along, front, wide, ease(wide + 0.025, wide - 0.02, front) * (1 - limbs), limbs


def plates(along, front):
    row = along * BODY.length / PLATE - 0.95 * front**1.4
    return row, row - np.floor(row)


def relief(place, normal):
    along, front, wide, belly, limbs = bellyof(place)
    height, _, rim = SCALES(place)
    step = plates(along, front)[1]
    size = BODY._read(BODY.radius, along) / 0.18
    fine = 0.0035 * height
    ridge = 0.012 * ease(0.5, 0.0, np.pi - front) - 0.007 * np.exp(-((front - wide) / 0.07) ** 2)
    return size * (fine * (1 - belly) * (1 - limbs) + ridge * (1 - limbs) + belly * 0.02 * ease(0, 0.8, step) * ease(1, 0.9, step))


def hide(place, normal):
    along, front, wide, belly, limbs = bellyof(place)
    height, seed, rim = SCALES(place)
    spots = clouded(place * 2.3, 3)
    color = mixed(BLUSH, ROSE, ease(1.0, 1.9, front + 0.9 * (spots - 0.5)))
    color = mixed(color, tint(DUSK), ease(1.5, 2.6, front + 0.9 * (spots - 0.5)) * 0.85)
    color = mixed(color, tint(IVORY), ease(1.45, 0.95, front) * 0.45)
    color = mixed(color, tint(DUSK), ease(FOOT, COIL, along) * 0.4)
    color = mixed(color, mixed(JADE, MOSS, ease(1.2, 2.6, front)), ease(STEM - 0.06, STEM + 0.08, along + 0.06 * (spots - 0.5)) * 0.9)
    scaly = 1 - limbs
    color = color * (1 + 0.18 * (seed - 0.5) * scaly)[:, None]
    color = mixed(color, color * 0.6, ease(0.62, 0.25, height) * scaly * 0.6)
    color = mixed(color, tint(IVORY), ease(0.12, 0.22, rim) * ease(0.46, 0.26, rim) * ease(0.5, 0.95, height) * scaly * 0.42)
    color = mixed(color, color * 0.25 + tint(PLUM) * 0.5, ease(0.12, 0.02, rim) * scaly * 0.7)
    row, step = plates(along, front)
    share = np.clip(front / wide, 0, 1)
    under = mixed(JADE, CELADON, 0.05 + 0.75 * step + 0.7 * (spots - 0.5) - 0.25 * share)
    vein = np.abs((row * 3 + 1.7 * share) % 1 - 0.5) * 2
    under = mixed(under, tint(MILK), ease(0.72, 0.94, vein) * ease(0.02, 0.12, share) * ease(1.0, 0.75, share) * 0.32)
    under = mixed(under, tint(MILK), ease(0.075, 0.025, share) * 0.5)
    under = mixed(under, tint(MILK), ease(0.66, 0.9, step) * 0.35)
    under = mixed(under, tint(MOSS), ease(0.16, 0.02, step) * 0.65)
    under = mixed(under, tint(MOSS), ease(0.86, 1.0, share) * 0.4)
    return mixed(color, under, belly)


LONG, ACROSS = np.linspace(0, 1, 15), np.linspace(-1, 1, 9)
BROAD = np.interp(LONG, (0, 0.14, 0.34, 0.52, 0.7, 0.85, 0.95, 1), (0.42, 0.72, 0.97, 1.0, 0.78, 0.42, 0.15, 0.03))
SLIM = np.interp(LONG, (0, 0.14, 0.34, 0.5, 0.7, 0.88, 0.96, 1), (0.5, 0.8, 1.0, 0.95, 0.68, 0.3, 0.12, 0.03))


def petal(line, tops, half, cup=0.4, thick=0.038, shape=SLIM):
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(np.broadcast_to(tops, line.shape), way))
    up = np.cross(way, side)
    broad = np.maximum(half * shape, 0.006)
    return sheet(line[:, None] + side[:, None] * (broad[:, None] * ACROSS)[..., None] + up[:, None] * (cup * broad[:, None] * np.abs(ACROSS) ** 1.7)[..., None], thick)


def gathered(dice, petals):
    count, one = len(petals), len(LONG) * len(ACROSS)
    return together(*petals), (np.tile(LONG.repeat(len(ACROSS)), count * 2), np.tile(ACROSS, count * 2 * len(LONG)), dice.random(count).repeat(one * 2), np.tile(np.repeat([1.0, 0.0], one), count))


def twice(traits):
    return tuple(np.tile(trait, 2) for trait in traits)


def bloom(base, middle, tip, green=0.8, late=0.0):
    def paint(place, normal, along, across, shade, above):
        side = np.abs(across)
        spots = clouded(place * 4 + shade[:, None] * 9, 7)
        color = mixed(base, middle, ease(0.3 + late, 0.78 + late, along + 0.3 * (spots - 0.5)))
        color = mixed(color, tint(tip), ease(0.6 + late, 1.0 + late / 2, along + 0.1 * side + 0.25 * (spots - 0.5)) * 0.9)
        color = mixed(color, tint(CELADON), ease(0.24, 0.0, along) * 0.5)
        line = np.abs((across * 4.5 + 0.5 + 0.12 * np.sin(along * 9 + shade * 30)) % 1 - 0.5) * 2
        color = mixed(color, color * 0.36 + tint(tip) * 0.5, ease(0.3, 0.06, line) * ease(0.02, 0.2, along) * ease(0.98, 0.8, along) * 0.5)
        color = mixed(color, tint(IVORY), ease(0.3, 0.05, np.abs(line - 0.5)) * ease(0.1, 0.4, along) * 0.1)
        color = mixed(color, tint(IVORY), ease(0.8, 0.97, side) * ease(0.1, 0.35, along) * 0.2)
        back = mixed(JADE, CELADON, ease(0.05, 0.6, along + 0.5 * (spots - 0.5)))
        back = mixed(back, tint(middle), ease(0.4, 0.95, along + 0.2 * side) * 0.85)
        back = mixed(back, tint(MOSS), ease(0.3, 0.06, line) * 0.3)
        back = mixed(back, tint(IVORY), ease(0.86, 0.98, side) * 0.4)
        color = mixed(color, mixed(color, back, np.full(len(along), green)), 1 - above)
        rim = mixed(mixed(base, middle, ease(0.1 + late, 0.55 + late, along)), tint(tip), ease(0.5 + late, 0.98, along) * 0.8)
        rim = mixed(rim, tint(IVORY), (0.22 + late) * ease(0.1, 0.4, along))
        return mixed(color, rim, np.maximum(ease(0.9, 0.97, side), ease(0.95, 0.99, along)) * 0.9)
    return paint


def hollow(P):
    return np.minimum(BODY.field(P), np.maximum(np.hypot(P[0], P[1] - POD[1]) - 0.19, P[2] - 0.34))


def edge(out, high=0.3):
    line = np.array((0, 0, high)) + out * np.linspace(0, 0.9, 181)[:, None]
    inside = np.nonzero(hollow(line.T) < 0)[0]
    return inside[-1] * 0.005 if len(inside) else 0.0


def lotus():
    petals = []
    for count, shift, reach, long, low, high, half, cup, clear in (
        (9, 0.5, 0.87, 0.5, 0.075, 0.15, 0.25, 0.34, 0.025),
        (9, 0.0, 0.8, 0.42, 0.1, 0.4, 0.205, 0.5, 0.035),
        (9, 0.5, 0.67, 0.32, 0.13, 0.52, 0.15, 0.6, 0.05),
    ):
        for k in range(count):
            turn = (k + shift) * TAU / count - np.pi / 2
            out = np.array((np.cos(turn), np.sin(turn), 0))
            wall = edge(out)
            if high > 0.45 and wall > 0.6:
                continue
            start = max(0.2, wall - 0.12)
            end = np.clip(start + long, reach, 0.87)
            bow = ease(-0.55, -0.95, np.sin(turn)) * 0.3
            for lean in np.linspace(bow, 1, 12):
                far = start + (end + (0.87 - end) * lean - start) * LONG
                rise = low + (high - low) * (1 - 0.8 * lean) * (0.5 * LONG + 0.5 * LONG**2) + 0.02 * lean
                line = out * far[:, None] + np.array((0, 0, 1.0)) * rise[:, None]
                rims = np.concatenate([line[6:] + (-out[1] * s, out[0] * s, 0) * (half * BROAD[6:, None]) for s in (-0.7, 0, 0.7)])
                if hollow(rims.T).min() > clear:
                    break
            petals.append(petal(line, (0, 0, 1.0), half, cup, 0.046, BROAD))
    return petals


def pad():
    share, turn = np.linspace(0.06, 1, 16), np.linspace(0.06, TAU - 0.06, 73) + 2.2
    edge = 0.825 + 0.02 * np.sin(turn * 5) + 0.012 * np.sin(turn * 11 + 1)
    far = share[:, None] * edge
    high = 0.024 + 0.035 * share[:, None] ** 3 * (1 + 0.6 * np.sin(turn * 7))
    mesh = sheet(np.stack([np.cos(turn) * far, np.sin(turn) * far, np.broadcast_to(high, far.shape)], 2), 0.04)
    return mesh, (np.tile(share.repeat(73), 2), np.tile(turn, 32))


def leaf(place, normal, share, turn):
    spots = clouded(place * 5, 5)
    color = mixed(MOSS, JADE, 0.2 + 0.7 * share + 0.9 * (spots - 0.5))
    line = np.abs((turn / TAU * 22) % 1 - 0.5) * 2
    color = mixed(color, tint(CELADON), ease(0.16 / np.maximum(share, 0.2), 0.02, line) * 0.7)
    color = mixed(color, tint(MOSS), ease(0.5, 0.95, line) * 0.3)
    return mixed(color, tint(MILK), ease(0.95, 1.0, share) * 0.4)


SEEDS = [(0.0, 0.0)] + [(0.117 * np.cos(k * TAU / 7 + 0.3), 0.117 * np.sin(k * TAU / 7 + 0.3)) for k in range(7)]


def seedpod(P):
    radial = np.hypot(P[0], P[1] - POD[1])
    base = np.maximum(np.hypot(P[0], P[1]) - 0.36, np.maximum(0.02 - P[2], P[2] - 0.12)) - 0.02
    cup = np.maximum(radial - 0.09 - 0.38 * np.clip(P[2] - 0.08, 0, 0.26), np.maximum(0.05 - P[2], P[2] - 0.33)) - 0.02
    cup = carve(0.01, cup, *(ball(P, (x, POD[1] + y, 0.365), (0.047, 0.047, 0.04)) for x, y in SEEDS[:1]))
    for x, y in SEEDS[1:]:
        cup = carve(0.01, cup, ball(P, (x, POD[1] + y, 0.365), (0.047, 0.047, 0.04)))
    return blend(0.008, base, cup, *(ball(P, (x, POD[1] + y, 0.352), (0.034, 0.034, 0.034)) for x, y in SEEDS))


def honey(place, normal):
    radial = np.hypot(place[:, 0], place[:, 1] - POD[1])
    spots = clouded(place * 9, 5)
    color = mixed(CELADON, GOLD, ease(0.12, 0.26, place[:, 2] + 0.05 * (spots - 0.5)))
    rib = np.abs((np.arctan2(place[:, 1] - POD[1], place[:, 0]) / TAU * 16) % 1 - 0.5) * 2
    color = mixed(color, tint(AMBER), ease(0.3, 0.05, rib) * ease(0.33, 0.3, place[:, 2]) * 0.5)
    gap = np.min([np.hypot(place[:, 0] - x, place[:, 1] - POD[1] - y) for x, y in SEEDS], 0)
    top = ease(0.31, 0.33, place[:, 2])
    color = mixed(color, tint(GOLD), top)
    color = mixed(color, tint(AMBER), top * ease(0.05, 0.042, gap) * 0.9)
    color = mixed(color, mixed(CELADON, JADE, gap / 0.032), top * ease(0.034, 0.028, gap))
    color = mixed(color, tint(AMBER), top * ease(0.45, 0.6, clouded(place * 16, 8)) * ease(0.19, 0.17, radial) * 0.15)
    color = mixed(color, tint(POLLEN), top * ease(0.175, 0.2, radial) * 0.8)
    return mixed(mixed(JADE, CELADON, spots), color, ease(0.1, 0.16, place[:, 2]))


def fringe(roots, outs, lean, high, count, swing):
    columns = np.linspace(0, len(roots) - 1, count * 4 + 1)
    index = np.arange(len(roots))
    base = np.stack([np.interp(columns, index, roots[:, k]) for k in range(3)], 1)
    out = unit(np.stack([np.interp(columns, index, outs[:, k]) for k in range(3)], 1))
    share = (np.arange(count * 4 + 1) / 4) % 1
    tooth = 1 - 0.3 * (np.abs(share - 0.5) * 2) ** 1.5 + 0.1 * np.sin(np.floor(np.arange(count * 4 + 1) / 4) * 2.4 + swing)
    t = np.array([0, 0.3, 0.55, 0.75, 0.9, 1.0])[:, None]
    rows = base + out * (lean * (t * tooth) ** 1.6)[..., None] + np.array((0, 0, 1.0)) * (high * t * tooth)[..., None]
    wide = count * 4 + 1
    return sheet(rows, 0.036), np.stack([np.tile(np.repeat(t[:, 0], wide), 2), np.tile(np.arange(wide) / 4, 12)], 1)


def stamens():
    turn = np.linspace(0, TAU, 49)
    outs = np.stack([np.cos(turn), np.sin(turn), 0 * turn], 1)
    made = [fringe(POD + outs * 0.15 + (0, 0, 0.06), outs, 0.12, 0.33, 26, 0), fringe(POD + outs * 0.19 + (0, 0, 0.06), outs, 0.14, 0.27, 30, 2)]
    for first, last in ((-1.35, 0.5), (np.pi - 0.5, np.pi + 1.35)):
        turn = np.linspace(first, last, 40)
        outs = np.stack([np.cos(turn), np.sin(turn), 0 * turn], 1)
        walls = np.array([edge(out, 0.24) for out in outs])
        walls = np.convolve(np.pad(walls, 4, 'edge'), np.ones(9) / 9, 'valid')
        made.append(fringe(outs * (walls[:, None] - 0.01) + (0, 0, 0.08), outs, 0.1, 0.36, 22, 1))
    return together(*(mesh for mesh, _ in made)), tuple(np.concatenate([trait for _, trait in made]).T)


def pollen(place, normal, share, across):
    thread = np.abs(across % 1 - 0.5) * 2
    color = mixed('#6b4c1a', AMBER, ease(0.0, 0.5, share))
    color = mixed(color, tint(GOLD), ease(0.75, 0.4, thread) * ease(0.1, 0.4, share))
    bead = np.hypot(thread / 0.95, (share - 0.82) / 0.3)
    color = mixed(color, tint(AMBER), ease(1.25, 1.0, bead) * 0.8)
    return mixed(color, mixed(GOLD, POLLEN, ease(0.6, 0.1, bead)), ease(0.98, 0.82, bead))


def lying(u, turn, long, half, lift, cup=-0.3):
    us = np.minimum(u + long * LONG / BODY.length, 1)
    return petal(BODY.at(us, turn, -0.02 + lift * (0.45 * ease(0, 0.25, LONG) + 0.55 * LONG**1.6)), BODY.out(us, turn), half, cup)


def crest(first, last):
    made, far, k = [], first * BODY.length, 0
    while far < BODY.length * last:
        u = far / BODY.length
        size = np.interp(u, (0.0, 0.05, 0.15, SHOULDER, FOOT, COIL, STEM, 1), (0.8, 0.95, 1.1, 1.1, 1.0, 0.95, 0.72, 0.5))
        for swing, share in ((0.0, 1.0),) if k % 2 == 0 or u > FOOT else ((0.62, 0.84), (-0.62, 0.84)):
            one = lying(u, BACK + swing, 0.38 * size * share, 0.115 * size * share, 0.08 * size + 0.02)
            tip = BODY.at(u + 0.3 * size * share / BODY.length, BACK + swing, 0.1)
            if BODY.field(tip.T)[0] > 0.05:
                made.append(one)
        far += 0.15 * size
        k += 1
    return made


def blade(root, way, face, long, half, bend=0.12, cup=0.3, shape=SLIM, thick=0.038):
    way = unit(np.asarray(way, float))
    top = unit(np.asarray(face, float) - way * (way @ np.asarray(face, float)))
    return petal(np.asarray(root, float) + way * (long * LONG)[:, None] + top * (bend * long * LONG**2)[:, None], top, half, cup, thick, shape)


CROWN = (
    ((0, 0.07, 0.15), (0, 1, 0.66), 0.34, 0.064), ((0.1, 0.09, 0.1), (0.42, 1, 0.28), 0.38, 0.074), ((0.13, 0.09, 0.035), (0.68, 1, 0.06), 0.37, 0.078), ((0.125, 0.1, -0.05), (0.66, 1, -0.28), 0.31, 0.066),
    ((0, 0.0, 0.16), (0, 1, 0.5), 0.2, 0.044), ((0.145, 0.04, 0.065), (0.66, 1, 0.16), 0.22, 0.052), ((0.145, 0.06, -0.015), (0.72, 1, -0.1), 0.2, 0.05), ((0.105, 0.07, -0.12), (0.5, 1, -0.6), 0.2, 0.046),
)


def headpetals():
    made = []
    for k, (root, way, long, half) in enumerate(CROWN):
        for side in (1, -1) if root[0] else (1,):
            start, aim = np.array(root) * (side, 1, 1), unit(np.array(way, float) * (side, 1, 1))
            face = np.array((side * (0.25 + 4 * root[0]), -0.15, 0.3 + 5 * root[2]))
            made.append(blade(start - aim * 0.03 + unit(face) * (0 if k < 4 else 0.012), aim, face, long, half, 0.1 if k < 4 else 0.16, -0.12))
    return made


def wings():
    made = []
    for side in (1, -1):
        root, elbow = arm(side)
        for way, long, half, rise, start, face in (
            ((0.45, 0.3, 0.95), 0.46, 0.115, -0.012, 0.0, (-0.5, -0.85, 0.3)), ((0.78, 0.38, 0.6), 0.56, 0.14, 0.0, 0.0, (-0.35, -0.72, 0.65)), ((1.0, 0.55, 0.16), 0.57, 0.14, 0.012, 0.0, (-0.1, -0.45, 0.9)), ((0.72, 0.85, -0.2), 0.42, 0.11, -0.005, 0.0, (0.15, -0.1, 1.0)),
            ((0.62, 0.34, 0.78), 0.28, 0.085, 0.035, -0.02, (-0.45, -0.8, 0.45)), ((0.95, 0.45, 0.36), 0.3, 0.09, 0.045, -0.02, (-0.25, -0.6, 0.8)), ((0.9, 0.75, -0.06), 0.24, 0.075, 0.035, -0.02, (0.0, -0.3, 0.95)),
        ):
            way, face = unit(np.array(way) * (side, 1, 1)), unit(np.array(face) * (side, 1, 1))
            made.append(blade(elbow + way * (start - 0.03) + face * rise, way, face, long, half, 0.13, 0.32, BROAD, 0.042))
    return made


def bud():
    end, way = BODY.middle[-1], unit(BODY.ahead([1.0])[0] + (0.02, 0.0, 0.3))
    first = unit(np.cross(way, (0, 1, 0)))
    second = np.cross(way, first)
    made, sepals = [], []
    for count, shift, long, wide, half, flare in ((3, 0.0, 0.39, 0.072, 0.1, 0.0), (5, 0.3, 0.34, 0.098, 0.088, 0.035)):
        for k in range(count):
            turn = (k + shift) * TAU / count
            out = first * np.cos(turn) + second * np.sin(turn)
            line = end + way * (long * LONG - 0.03)[:, None] + out * (wide * np.sin(np.pi * (0.1 + 0.88 * LONG) ** 0.85) + flare * LONG**2)[:, None]
            made.append(petal(line, out, half, -0.5, 0.04, BROAD))
    for k in range(4):
        turn = (k + 0.1) * TAU / 4
        out = first * np.cos(turn) + second * np.sin(turn)
        sepals.append(petal(end + way * (0.2 * LONG - 0.05)[:, None] + out * (0.02 + 0.12 * ease(0, 0.6, LONG) + 0.03 * LONG**2)[:, None], out, 0.05, -0.3))
    return made, sepals, (end, way)


def lips(y):
    return np.interp(y, (-0.5, -0.41, -0.3, -0.14, 0.02), (-0.05, -0.066, -0.06, -0.082, -0.062))


def skull(P):
    Q = twin(P)
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.042), (0.142, 0.21, 0.13)),
        limb(Q, (0, -0.08, 0.02), (0, -0.34, -0.016), 0.108, 0.064),
        ball(Q, (0, -0.385, -0.014), (0.06, 0.07, 0.044)),
        ball(Q, (0.096, 0.03, -0.05), (0.072, 0.15, 0.082)))
    jaw = blend(0.025, limb(Q, (0.092, 0.07, -0.11), (0.028, -0.32, -0.106), 0.05, 0.032), limb(Q, (0, 0.05, -0.112), (0, -0.345, -0.104), 0.064, 0.036))
    head = blend(0.009, head, jaw)
    head = blend(0.015, head,
        limb(Q, (0.034, -0.34, 0.028), (0.078, -0.225, 0.076), 0.01, 0.026), limb(Q, (0.078, -0.225, 0.076), (0.146, -0.06, 0.12), 0.028, 0.036), limb(Q, (0.146, -0.06, 0.12), (0.255, 0.19, 0.172), 0.035, 0.007),
        limb(Q, (0.052, -0.18, 0.108), (0.105, -0.02, 0.165), 0.008, 0.022), limb(Q, (0.105, -0.02, 0.165), (0.15, 0.12, 0.2), 0.022, 0.006),
        limb(Q, (0.062, -0.29, -0.036), (0.145, -0.05, -0.026), 0.012, 0.028), limb(Q, (0.145, -0.05, -0.026), (0.215, 0.15, -0.02), 0.03, 0.007),
        limb(Q, (0.104, 0.04, -0.118), (0.175, 0.22, -0.185), 0.044, 0.007), limb(Q, (0.03, -0.36, -0.03), (0.07, -0.25, -0.036), 0.026, 0.022),
        limb(Q, (0, -0.4, 0.026), (0, -0.2, 0.1), 0.014, 0.022), limb(Q, (0, -0.35, 0.045), (0, -0.3, 0.098), 0.018, 0.006),
        ball(Q, (0, -0.085, 0.138), (0.05, 0.11, 0.03)),
        limb(Q, (0.026, -0.43, 0.006), (0.056, -0.36, 0.03), 0.021, 0.012),
        limb(Q, (0, -0.325, -0.118), (0, -0.25, -0.185), 0.028, 0.007))
    head = carve(0.01, head, ball(Q, (0.166, -0.14, 0.052), (0.05, 0.07, 0.029)))
    head = blend(0.006, head, limb(Q, (0.106, -0.205, 0.056), (0.138, -0.14, 0.08), 0.01, 0.011), limb(Q, (0.138, -0.14, 0.08), (0.162, -0.06, 0.062), 0.011, 0.01), limb(Q, (0.112, -0.195, 0.03), (0.155, -0.08, 0.022), 0.01, 0.012))
    head = carve(0.006, head, limb(Q, (0.036, -0.455, 0.002), (0.062, -0.415, 0.02), 0.007, 0.006))
    return carve(0.006, head, np.maximum(np.abs(Q[2] - lips(Q[1])) - 0.004, np.maximum(Q[1] + 0.02, 0.036 - np.hypot(Q[0], np.minimum(Q[1] + 0.37, 0)))))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 6, 9)
    rim = cracks(place * (21, 15, 21), 4)[1]
    color = mixed(ROSE, BLUSH, 0.55 + 0.4 * normal[:, 2] + 0.9 * (spots - 0.5))
    color = mixed(color, tint(IVORY), ease(-0.14, -0.36, y) * ease(-0.05, 0.02, z) * 0.65)
    color = mixed(color, tint(DUSK), ease(-0.1, 0.12, y + 0.06 * (spots - 0.5)) * ease(0.02, 0.1, z) * 0.75)
    color = mixed(color, mixed(mixed(JADE, CELADON, 0.8 * spots - 0.05), tint(MILK), ease(-0.14, -0.38, y) * 0.6), ease(-0.07, -0.095, z + 0.02 * (spots - 0.5)) * 0.85)
    color = mixed(color, tint(PLUM), ease(0.1, 0.02, rim) * ease(-0.3, -0.12, y) * 0.6)
    color = mixed(color, tint(IVORY), ease(0.3, 0.55, rim) * ease(-0.2, -0.05, y) * 0.16)
    scute = ((y + 0.7 * x) / 0.047) % 1
    bridge = ease(0.06, 0.045, x) * ease(-0.43, -0.39, y) * ease(-0.17, -0.2, y) * (z > 0.01)
    color = mixed(color, tint(DUSK), bridge * ease(0.3, 0.02, scute) * 0.75)
    color = mixed(color, tint(IVORY), bridge * ease(0.6, 0.95, scute) * 0.4)
    color = mixed(color, tint(DUSK), ease(0.045, 0.07, x) * ease(-0.24, -0.16, y) * ease(0.1, 0.07, z) * ease(-0.05, 0.0, z) * 0.5)
    brow = np.abs(z - np.interp(y, (-0.3, -0.225, -0.06, 0.19), (0.068, 0.1, 0.15, 0.178)))
    color = mixed(color, tint(IVORY), ease(0.02, 0.006, brow) * ease(0.05, 0.08, x) * 0.7)
    heart = (y + 0.2) / 0.2
    bulge = np.sin(np.pi * np.clip(heart, 0, 1) ** 0.8)
    sides = np.sin(np.pi * np.clip((heart - 0.05) / 0.62, 0, 1) ** 0.9)
    mark = np.maximum(0.021 * bulge - x, 0.011 * sides - np.abs(x - 0.012 - 0.05 * np.clip(heart, 0, 1)))
    color = mixed(color, tint(IVORY), ease(-0.014, -0.004, mark) * (z > 0.07) * 0.5)
    color = mixed(color, mixed(WINE, HEART, ease(0.2, 1.0, heart)), ease(-0.002, 0.002, mark) * (z > 0.07) * 0.9)
    streak = np.abs(z - np.interp(y, (-0.08, 0.06, 0.2), (0.024, 0.006, 0.01)))
    color = mixed(color, tint(PLUM), ease(0.0, 0.004, np.interp(y, (-0.08, 0.0, 0.18), (0.007, 0.017, 0.002)) - streak) * ease(-0.085, -0.06, y) * (x > 0.1) * 0.85)
    socket = ease(1.55, 1.0, np.sqrt(((x - 0.15) / 0.055) ** 2 + ((y - EYE[1]) / 0.078) ** 2 + ((z - EYE[2]) / 0.034) ** 2))
    color = mixed(color, tint(NIGHT), socket * 0.92)
    color = mixed(color, tint(NIGHT), ease(0.013, 0.006, np.abs(z - lips(y))) * ease(0.01, -0.04, y) * 0.9)
    return mixed(color, tint(NIGHT), ease(0.013, 0.006, limb(np.stack([x, y, z]), (0.036, -0.455, 0.002), (0.062, -0.415, 0.02), 0, 0)) * 0.85)


def gaze(place, normal):
    y, z = (place[:, 1] - EYE[1]) / 0.047, (place[:, 2] - EYE[2]) / 0.024
    color = mixed('#8fd0a8', '#2c5a48', ease(0.15, 0.9, np.hypot(y, z)))
    color = mixed(color, tint('#07100d'), np.maximum(ease(1.0, 0.8, np.hypot(y * 3.4, z * 0.8)), ease(0.78, 1.0, np.hypot(y, z))))
    return mixed(color, tint('#f6fff4'), ease(1.15, 0.8, np.hypot((y + 0.22) / 0.16, (z - 0.38) / 0.3)))


def horn(place, normal, share, turn):
    line = fuzz(np.stack([turn * 9, share * 2.5, share * 0], 1), 5)
    ring = np.abs((share**0.8 * 11) % 1 - 0.5) * 2
    color = mixed(mixed(NIGHT, MOSS, ease(0.0, 0.3, share)), tint(CELADON), ease(0.28, 0.72, share + 0.1 * (line - 0.5)) * 0.9)
    color = mixed(color, tint(IVORY), ease(0.6, 0.92, share + 0.1 * (line - 0.5)))
    color = mixed(color, color * 0.62, ease(0.5, 0.25, line) * 0.55)
    return mixed(color, color * 0.5, ease(0.72, 0.96, ring) * ease(0.7, 0.4, share) * 0.6)


def tendril(place, normal):
    return mixed(mixed(MOSS, JADE, ease(0.05, 0.2, np.abs(place[:, 0]))), tint(CELADON), ease(0.2, 0.42, np.abs(place[:, 0])) * 0.9)


def build():
    dice = np.random.default_rng(8)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal: paint(HEAD.local(place), normal @ HEAD.turn)
    dragon.add('body', voxels(flesh, (-0.7, -0.6, 0.05), (0.95, 1.05, 2.62), 0.0105), hide, relief, wear=0.35)
    mesh, traits = pad()
    dragon.add('pad', mesh, leaf, None, traits, 0.4)
    mesh, traits = gathered(dice, lotus())
    dragon.add('lotus', mesh, bloom(IVORY, '#d6adac', HEART, 0.8, 0.16), None, traits, 0.3)
    dragon.add('heart', voxels(seedpod, (-0.42, -0.62, -0.02), (0.42, 0.42, 0.42), 0.0075), honey, wear=0)
    mesh, traits = stamens()
    dragon.add('stamens', mesh, pollen, None, traits, 0)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.3, -0.52, -0.25), (0.3, 0.32, 0.28), 0.0075)), local(face), wear=0.3)
    eye = pair(voxels(lambda P: ball(P, EYE, (0.042, 0.05, 0.026)), (0.05, -0.25, -0.03), (0.23, 0.0, 0.13), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    fangs = pair(locks([(0.05, -0.375, -0.045), (0.074, -0.24, -0.05)], [(0.1, 0.05, -1), (0.12, 0.08, -1)], (0.085, 0.055), (0.016, 0.013), 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed('#b9a58c', IVORY, ease(0.1, 0.5, share)), None, (strands(4)[1],), 0.2)
    horns = pair(skin(Tube([(0.07, 0.03, 0.1, 0.055), (0.12, 0.15, 0.225, 0.053), (0.175, 0.3, 0.3, 0.043), (0.22, 0.45, 0.385, 0.028), (0.232, 0.54, 0.51, 0.004)], 46), 14))
    share, turn = np.linspace(0, 1, 46).repeat(14), np.tile(np.abs(np.arange(14) / 7 - 1), 46)
    dragon.add('horns', HEAD.moved(horns), horn, None, twice((np.append(share, (0, 1)), np.append(turn, (0.5, 0.5)))), 0.4)
    whiskers = pair(skin(Tube([(0.042, -0.365, -0.022, 0.018), (0.1, -0.355, -0.055, 0.0175), (0.155, -0.285, -0.11, 0.0165), (0.205, -0.17, -0.175, 0.0155), (0.255, -0.04, -0.215, 0.0145), (0.32, 0.08, -0.21, 0.013), (0.39, 0.17, -0.165, 0.01), (0.44, 0.215, -0.1, 0.004)], 50), 8))
    dragon.add('whiskers', HEAD.moved(whiskers), local(tendril), wear=0.2)
    mesh, traits = gathered(dice, headpetals())
    dragon.add('headpetals', HEAD.moved(mesh), bloom(DUSK, ROSE, IVORY, 0.5), None, traits, 0.35)
    for name, first, last, colors in (('crest', 0.018, FOOT, (PLUM, ROSE, IVORY)), ('ridge', FOOT + 0.025, 0.95, (PLUM, DUSK, BLUSH))):
        mesh, traits = gathered(dice, crest(first, last))
        dragon.add(name, mesh, bloom(*colors, 0.5), None, traits, 0.35)
    mesh, traits = gathered(dice, wings())
    dragon.add('wings', mesh, bloom(IVORY, '#d3a8a8', HEART, 0.8, 0.08), None, traits, 0.3)
    petals, sepals, (end, way) = bud()
    mesh, traits = gathered(dice, petals)
    dragon.add('bud', mesh, bloom(IVORY, '#d39a9f', WINE, 0.3), None, traits, 0.3)
    dragon.add('budcore', voxels(lambda P: blend(0.02, limb(P, end - way * 0.04, end + way * 0.05, 0.036, 0.06), limb(P, end + way * 0.05, end + way * 0.27, 0.07, 0.03)), end - 0.2, end + 0.45, 0.01), lambda place, normal: mixed(JADE, HEART, ease(0.0, 0.16, (place - end) @ way)), wear=0.3)
    mesh, traits = gathered(dice, sepals)
    dragon.add('sepals', mesh, bloom(MOSS, JADE, CELADON, 0.8), None, traits, 0.3)
    return dragon
