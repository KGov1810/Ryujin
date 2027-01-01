import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fuzz, limb, mixed, pair, rounded, shaped, skin, spline, tint, together, twin, unit, voxels

ABYSS, NIGHT, DUSK, SKY, FROST = '#0e1129', '#1c264e', '#334474', '#5a6d9e', '#a9b8da'
HOLLOW, PITCH = '#180e30', '#090816'
SHADE, STEEL, MOON = '#424b72', '#7a86a8', '#bac2d6'
UMBER, BRONZE, BRASS, SHINE = '#2a1b0d', '#64482a', '#a5834c', '#e6d4a4'
PATINA = '#4f6355'
ENAMEL, VIOLET = '#0c0a1d', '#251f4c'
CYAN = '#84e5ff'

RISE = np.array((0, 0, 1.0))
CLOCK = Frame((0, 0.0, 0.755), pitch=-np.radians(68))
HUB = CLOCK.at
RING, GIRTH, FACE = 0.84, 0.172, 0.055
HEAD = Frame((0, -0.08, 2.48), pitch=0.15, size=0.96)
BACK, FRONT = np.pi / 2, -np.pi / 2
PLATE = TAU * RING / 60


def around(degrees, reach=RING, back=0.0):
    a = np.radians(degrees)
    return CLOCK.world((reach * np.sin(a), back, reach * np.cos(a)))


def coiled(degrees, reach, high):
    a = np.radians(degrees)
    return reach * np.sin(a), reach * np.cos(a), high


NECK = [((0, -0.13, 2.48), 0.112), ((0, 0.0, 2.51), 0.124), ((0.02, 0.11, 2.42), 0.131), ((0.07, 0.14, 2.24), 0.138), ((0.15, 0.13, 2.02), 0.145), ((0.26, 0.1, 1.79), 0.153), ((0.39, 0.16, 1.61), 0.162), ((0.59, 0.25, 1.42), 0.168), ((0.82, 0.22, 1.13), 0.171), ((0.86, 0.1, 0.91), 0.172)]
LOOP = [(around(a), GIRTH) for a in range(98, 370, 18)]
TAIL = [(around(386, 0.845, 0.05), 0.17), (around(404, 0.86, 0.13), 0.167), (around(421, 0.89, 0.23), 0.164), (around(438, 0.92, 0.34), 0.161), (coiled(98, 0.97, 0.33), 0.158), (coiled(125, 0.95, 0.2), 0.156), (coiled(152, 0.88, 0.155), 0.153), (coiled(180, 0.81, 0.15), 0.15), (coiled(208, 0.84, 0.148), 0.148), (coiled(236, 0.87, 0.145), 0.145), (coiled(264, 0.86, 0.142), 0.142), (coiled(292, 0.77, 0.138), 0.138), (coiled(318, 0.65, 0.134), 0.134), (coiled(342, 0.56, 0.13), 0.13), ((0.1, 0.53, 0.125), 0.125), ((0.4, 0.61, 0.12), 0.12), ((0.68, 0.82, 0.115), 0.112), ((0.83, 1.1, 0.13), 0.098), ((0.81, 1.39, 0.22), 0.078), ((0.7, 1.6, 0.39), 0.045)]
SPINE = [(*spot, r) for spot, r in NECK + LOOP + TAIL]


def outward(knot, spot):
    if knot < len(NECK) - 4:
        return np.array((0, 1, 0.25))
    if knot < len(NECK) + len(LOOP) + 1:
        return unit(spot - HUB)
    return unit(spot * (1, 1, 0)) + RISE * np.interp(knot - len(NECK) - len(LOOP), (3, 14, 17), (0.3, 0.3, 1.2))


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


def bodied(count=460):
    line, up = spline(SPINE, 5000), spline([outward(k, np.array(knot[:3])) for k, knot in enumerate(SPINE)], 5000)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    pick = np.interp(np.linspace(0, far[-1], count), far, np.arange(5000)).astype(int)
    tube = Body(line[pick], count)
    tube.up = unit(up[pick] - tube.way * (up[pick] * tube.way).sum(1)[:, None])
    tube.side = np.cross(tube.up, tube.way)
    return tube


BODY = bodied()


def near(point):
    return float(BODY.where(np.array([point], float))[0][0])


CHEST, JOINT, CROSS, LEG, GROUND = near((0.26, 0.1, 1.79)), near(around(98)), near(around(386, 0.845, 0.05)), near(coiled(125, 0.95, 0.2)), near(coiled(318, 0.65, 0.134))


def scaled(tube, around, stretch):
    rows = np.cumsum(tube.length / (tube.count - 1) / (np.maximum(tube.radius, 0.07) * TAU / around * stretch * 0.5))

    def read(place):
        along, turn, _ = tube.where(place)
        row, column = tube._read(rows, along), turn / TAU * around
        best, seed, rim = np.full(len(place), -1.0), np.zeros(len(place)), np.zeros(len(place))
        for back in range(3):
            line = np.floor(row) - back
            shift = 0.5 * (line % 2)
            cell = np.floor(column + shift)
            x, y = np.abs(column + shift - cell - 0.5) * 2, (row - line) / 2
            edge = 1 - (x**1.7 + np.clip((y - 0.3) / 1.0, 0, 9) ** 1.6) ** 0.6
            newer = (edge > 0) & (y > best)
            best = np.where(newer, y, best)
            seed = np.where(newer, (line * 7.13 + (cell % around) * 3.71) % 1, seed)
            rim = np.where(newer, edge, rim)
        return best / 1.3, seed, rim
    return read


SCALES = scaled(BODY, 14, 1.5)
PLATES = np.cumsum(BODY.length / (BODY.count - 1) / (PLATE * np.interp(BODY.radius, (0.04, 0.16), (0.55, 1))))
FIRST = float(np.interp(near(around(120)), np.linspace(0, 1, BODY.count), PLATES))


def width(along):
    return np.interp(along, (0, CHEST, JOINT, CROSS, LEG, GROUND, 1), (0.85, 0.95, 1.22, 1.2, 0.95, 0.9, 0.9))


def read(place):
    along, turn, _ = BODY.where(place)
    front = np.abs((turn - FRONT + np.pi) % TAU - np.pi)
    wide = width(along)
    belly = ease(wide + 0.03, wide - 0.03, front)
    row = BODY._read(PLATES, along) + 0.22 * front**2 * ease(JOINT, CHEST, along)
    return along, front, belly, ease(0.07, 0.02, np.abs(front - wide)), row - np.floor(row), np.cos((BODY._read(PLATES, along) - FIRST) / 5 * TAU)


def relief(place, normal):
    along, front, belly, seam, step, _ = read(place)
    height, seed, rim = SCALES(place)
    size = BODY._read(BODY.radius, along) / 0.17
    ridge = 0.02 * ease(0.5, 0.0, np.pi - front) - 0.009 * np.exp(-((front - 2.35) / 0.25) ** 2)
    fine = 0.008 * height + 0.004 * ease(0.0, 0.25, rim) - 0.008 * seam
    return size * (ridge + fine * (1 - belly) + belly * ease(0.0, 0.25, width(along) - front) * 0.013 * ease(0, 0.5, step) * ease(1, 0.6, step))


def blued(share):
    color = mixed(SKY, DUSK, ease(0.0, 0.42, share))
    color = mixed(color, tint(NIGHT), ease(0.36, 0.8, share))
    return mixed(color, tint(ABYSS), ease(0.8, 1.25, share) * 0.75)


def metal(place, lit, seed=3):
    spots, fine = clouded(place * 9, seed), fuzz(place * 46, seed + 4)
    color = mixed(BRONZE, BRASS, lit + 0.9 * (spots - 0.5) + 0.25 * (fine - 0.5))
    color = mixed(color, tint(SHINE), ease(0.85, 1.35, lit + 0.5 * (spots - 0.5)) * 0.75)
    return mixed(color, tint(PATINA), ease(0.6, 0.72, clouded(place * 6, seed + 9)) * ease(0.9, 0.4, lit) * 0.4)


def hide(place, normal):
    along, front, belly, seam, step, hour = read(place)
    height, seed, rim = SCALES(place)
    spots = clouded(place * 1.9, 3)
    share = 0.02 + ease(0.95, 2.8, front) * 0.95 + 0.3 * ease(0.0, 0.9, hour) * ease(1.3, 2.3, front) + 0.35 * (spots - 0.5) + 0.15 * ease(GROUND, 1.0, along)
    color = blued(share) * (1 + 0.16 * (seed - 0.5))[:, None]
    shown = 0.4 + 0.6 * ease(0.62, 0.42, clouded(place * 1.5, 41))
    color = mixed(color, color * 0.55 + tint(HOLLOW) * 0.25, ease(0.65, 0.25, height) * shown * 0.6)
    color = mixed(color, tint(FROST), ease(0.1, 0.19, rim) * ease(0.42, 0.24, rim) * ease(0.4, 0.9, height) * shown * 0.5)
    color = mixed(color, tint(HOLLOW), ease(0.11, 0.03, rim) * (0.3 + 0.5 * shown))
    under = mixed(SHADE, STEEL, 0.25 + 0.75 * step + 0.6 * (spots - 0.5))
    under = mixed(under, tint(MOON), ease(0.5, 0.82, step) * 0.6)
    under = mixed(under, tint(DUSK), ease(-0.35, -0.05, front - width(along)) * 0.4 + ease(GROUND, 1.0, along) * 0.35)
    under = mixed(under, tint(HOLLOW), np.maximum(ease(0.15, 0.03, step), ease(0.92, 0.99, step)) * 0.9)
    return mixed(mixed(color, under, belly), tint(HOLLOW), seam * 0.65)


def crossed(soft, *fields):
    return -blend(soft, *(-field for field in fields))


def lips(y):
    return -0.066 + 0.012 * np.sin((y + 0.47) * 13) + 0.035 * ease(-0.12, 0.04, y)


def skull(P):
    Q = twin(P)
    x, y, z = Q
    wide = np.interp(y, (-0.5, -0.43, -0.3, -0.13, 0.06), (0.034, 0.067, 0.082, 0.122, 0.152))
    top = np.interp(y, (-0.5, -0.44, -0.37, -0.28, -0.14, 0.0), (0.012, 0.045, 0.044, 0.058, 0.112, 0.145))
    muzzle = crossed(0.02, 0.95 * (x - wide) + 0.3 * (z + 0.04), 0.92 * (z - top) + 0.4 * x, -(z + 0.084), -0.94 * (y + 0.492) + 0.34 * (z + 0.03), y - 0.06)
    under = np.interp(y, (-0.48, -0.38, -0.1, 0.08), (-0.116, -0.142, -0.168, -0.19))
    chin = np.interp(y, (-0.47, -0.38, -0.12, 0.1), (0.032, 0.052, 0.094, 0.13))
    jaw = crossed(0.02, 0.9 * (x - chin) - 0.42 * (z + 0.085), z + 0.066, 0.95 * (under - z), -(y + 0.474), y - 0.1)
    head = blend(0.03, muzzle, ball(Q, (0, 0.06, 0.045), (0.152, 0.21, 0.13)), ball(Q, (0.104, 0.05, -0.05), (0.08, 0.15, 0.105)))
    head = blend(0.008, head, jaw)
    head = blend(0.01, head,
        limb(Q, (0.046, -0.31, 0.048), (0.1, -0.185, 0.094), 0.007, 0.022), limb(Q, (0.1, -0.185, 0.094), (0.146, -0.055, 0.11), 0.023, 0.027), limb(Q, (0.146, -0.055, 0.11), (0.2, 0.09, 0.142), 0.026, 0.004),
        limb(Q, (0.072, -0.35, -0.03), (0.145, -0.09, -0.016), 0.012, 0.03), limb(Q, (0.145, -0.09, -0.016), (0.19, 0.06, -0.06), 0.03, 0.03), limb(Q, (0.19, 0.06, -0.06), (0.245, 0.24, -0.14), 0.029, 0.005),
        limb(Q, (0.11, 0.02, -0.15), (0.155, 0.22, -0.235), 0.034, 0.005),
        ball(Q, (0.036, -0.452, 0.004), (0.028, 0.046, 0.03)))
    head = blend(0.006, head, limb(Q, (0.088, -0.25, 0.012), (0.137, -0.105, 0.028), 0.009, 0.013))
    head = carve(0.007, head, limb(Q, (0.098, -0.24, 0.042), (0.142, -0.11, 0.066), 0.018, 0.022))
    head = carve(0.005, head, limb(Q, (0.046, -0.478, 0.002), (0.074, -0.428, 0.018), 0.008, 0.004))
    return carve(0.006, head, np.maximum(np.abs(z - lips(y)) - 0.0045, np.maximum(y - 0.03, 0.045 - np.hypot(x, np.minimum(y + 0.42, 0)))))


def needle(place):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    wide = np.interp(y, (-0.4, -0.33, -0.27, -0.08, 0.0, 0.09), (0.0, 0.034, 0.014, 0.017, 0.047, 0.0))
    return wide - x - 1.0 * (z < 0) - 1.0 * (y < -0.4) - 1.0 * (y > 0.09)


def fanned(place):
    y, z = place[:, 1] + 0.1, place[:, 2] + 0.03
    reach = np.hypot(y, z * 1.15)
    row = (reach - 0.085) / 0.052
    on = ease(0.0, 0.25, row) * ease(3.2, 2.9, row) * ease(0.02, 0.06, y) * ease(0.1, 0.06, place[:, 2]) * ease(0.07, 0.09, np.abs(place[:, 0]))
    return row - np.floor(row), on


def crease(place, normal):
    step, on = fanned(place)
    return 0.009 * on * ease(0, 0.8, step) * ease(1, 0.84, step) + 0.008 * ease(-0.008, 0.012, needle(place))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    near, rim = cracks(place * (30, 20, 30), 4)
    color = blued(0.46 - 0.06 * normal[:, 2] + 0.45 * ease(-0.3, 0.1, y) + 0.4 * (spots - 0.5))
    step, on = fanned(place)
    calm = (1 - on) * ease(-0.38, -0.2, y) * ease(0.09, 0.06, z)
    color = mixed(color, tint(HOLLOW), ease(0.12, 0.02, rim) * 0.32 * calm)
    color = mixed(color, tint(FROST), ease(0.14, 0.24, rim) * ease(0.4, 0.26, rim) * 0.1 * calm)
    color = mixed(color, mixed(NIGHT, DUSK, step), on * 0.7)
    color = mixed(color, tint(FROST), ease(0.58, 0.84, step) * ease(0.98, 0.9, step) * on * 0.6)
    color = mixed(color, tint(HOLLOW), np.maximum(ease(0.16, 0.03, step), ease(0.96, 1.0, step)) * on * 0.75)
    ridge = np.interp(y, (-0.31, -0.185, -0.055, 0.09), (0.046, 0.102, 0.15, 0.202))
    color = mixed(color, tint(FROST), ease(0.016, 0.004, np.abs(x - ridge)) * ease(0.0, 0.5, normal[:, 2]) * ease(-0.3, -0.2, y) * ease(0.1, 0.0, y) * ease(0.04, 0.07, z) * 0.55)
    color = mixed(color, tint(HOLLOW), ease(0.02, 0.008, np.abs(x - ridge + 0.036)) * ease(-0.28, -0.18, y) * ease(0.1, 0.02, y) * ease(0.04, 0.07, z) * 0.5)
    cheek = np.interp(y, (-0.34, -0.09, 0.06, 0.24), (-0.02, 0.01, -0.034, -0.136))
    color = mixed(color, tint(FROST), ease(0.018, 0.005, np.abs(z - cheek)) * ease(-0.3, -0.18, y) * ease(0.085, 0.11, x) * 0.5)
    color = mixed(color, mixed(SHADE, STEEL, 0.75 + spots - 0.5), ease(-0.085, -0.115, z) * ease(0.1, -0.05, y) * 0.65)
    slant = z - 0.055 - 0.24 * (y + 0.175)
    socket = np.sqrt(((y + 0.175) / 0.082) ** 2 + (slant / 0.033) ** 2)
    color = mixed(color, tint(PITCH), ease(1.4, 0.85, socket) * ease(0.055, 0.075, x) * 0.95)
    tail = ease(1.1, 0.4, np.abs(z - 0.074 - 0.2 * (y + 0.1)) / 0.02) * ease(-0.13, -0.1, y) * ease(0.1, -0.02, y) * ease(0.08, 0.1, x)
    color = mixed(color, tint(HOLLOW), tail * 0.8)
    lip, ahead = lips(y), ease(0.05, 0.0, y)
    color = mixed(color, tint(FROST), ease(0.03, 0.02, np.abs(z - lip - 0.014)) * ease(0.008, 0.016, z - lip) * ahead * 0.45)
    color = mixed(color, tint(PITCH), ease(0.0125, 0.006, np.abs(z - lip)) * ahead)
    nose = np.clip((y + 0.478) / 0.05, 0, 1)
    slit = np.sqrt((0.5 * (x - 0.046 - 0.028 * nose)) ** 2 + (z - 0.002 - 0.016 * nose) ** 2 + (0.8 * (y + 0.478 - 0.05 * nose)) ** 2)
    color = mixed(color, tint(PITCH), ease(0.012, 0.006, slit))
    gold = needle(place)
    color = mixed(color, tint(HOLLOW), ease(-0.014, -0.004, gold) * 0.85)
    return mixed(color, metal(place, 0.75 + 12 * np.clip(0.02 - x, 0, 0.02)), ease(-0.002, 0.003, gold))


def gaze(place, normal):
    y = (place[:, 1] + 0.18) / 0.046
    z = (place[:, 2] - 0.053 - 0.24 * (place[:, 1] + 0.18)) / 0.02
    round = np.hypot(y, z)
    color = mixed('#f2d592', '#9a6420', ease(0.15, 0.95, round))
    color = mixed(color, tint(PITCH), np.maximum(ease(1.0, 0.75, np.hypot((y + 0.1) * 4.8, z * 0.95)), ease(0.88, 1.15, round)))
    return mixed(color, tint('#fffaf0'), ease(1.2, 0.7, np.hypot((y + 0.3) * 4.2, (z - 0.4) * 3.2)))


def blade(root, way, top, long, wide, thick, bend=0.0, count=22, sides=12):
    t = np.linspace(0, 1, count)
    way, top = unit(np.asarray(way, float)), np.asarray(top, float)
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    line = np.asarray(root, float) + long * (way * t[:, None] + up * (bend * np.sin(t * np.pi * 0.9))[:, None])
    reach = np.interp(t, (0, 0.2, 0.45, 0.7, 0.88, 1), (0.72, 1, 0.9, 0.58, 0.27, 0.03))
    turn = np.arange(sides) * TAU / sides
    a, b = (np.sign(v) * np.abs(v) ** 1.6 for v in (np.cos(turn), np.sin(turn)))
    rings = line[:, None] + (up[None, None] * (a * wide)[None, :, None] + side[None, None] * (b * thick)[None, :, None]) * reach[:, None, None]
    return shaped('blade', *rounded(rings)), np.stack([np.append(t.repeat(sides), (0, 1)), np.append(np.tile(a, count), (0, 0)), np.append(np.tile(b, count), (0, 0))])


def gathered(made):
    return together(*(mesh for mesh, _ in made)), tuple(np.concatenate([traits for _, traits in made], 1))


def doubled(mesh, traits):
    return pair(mesh), tuple(np.tile(trait, 2) for trait in traits)


def gilded(low=0.1, high=0.34):
    def paint(place, normal, share, across, over):
        line = fuzz(np.stack([across * 5, share * 1.5, over * 3], 1), 6)
        far = share + 0.1 * (line - 0.5)
        color = mixed(mixed(ABYSS, NIGHT, line), metal(place, 0.15 + 0.85 * far), ease(low, high, far))
        groove = ease(0.16, 0.04, np.abs(np.abs(across) - 0.42)) * ease(0.15, 0.3, share) * ease(0.85, 0.6, share)
        color = mixed(color, tint(UMBER), groove * 0.55)
        color = mixed(color, tint(SHINE), ease(0.72, 0.95, np.abs(across)) * ease(low, high, far) * 0.6)
        return mixed(color, tint(SHINE), ease(0.78, 1.0, share) * 0.6)
    return paint


def crest():
    made = []
    for u in np.linspace(0.02, JOINT - 0.008, 11):
        long, wide = np.interp(u, (0, 0.03, 0.08, JOINT), (0.34, 0.42, 0.4, 0.25)), np.interp(u, (0, 0.05, JOINT), (0.06, 0.08, 0.07))
        made.append((u, 0.85, long, wide, 0.56 * wide, 0.14))
    for k in range(-1, int((PLATES[-1] - FIRST) * 0.6)):
        u = float(np.interp(FIRST + k / 0.6, PLATES, np.linspace(0, 1, BODY.count)))
        if u > 0.97 or BODY.field((BODY.at(u, BACK, 0.09)[0] + BODY.ahead([u])[0] * 0.07)[:, None])[0] < 0.02:
            continue
        low = ease(-0.35, -0.68, BODY.out(u, BACK)[0][2]) * (u < CROSS)
        thin, main = np.interp(u, (CROSS, LEG, 0.97), (1, 0.75, 0.45)), k % 3 == 0
        made.append((u, 1.0, (0.3 if main else 0.19) * thin * (1 - 0.4 * low), (0.074 if main else 0.05) * thin, (0.036 if main else 0.027) * thin, 0.07))
    return gathered([blade(BODY.at(u, BACK, -0.03)[0], BODY.ahead([u])[0] + BODY.out(u, BACK)[0] * lift, BODY.out(u, BACK)[0], long, wide, thick, -bend) for u, lift, long, wide, thick, bend in made])


def stroke(x, z, *outline):
    points = np.array(outline, float)
    edge = np.roll(points, -1, 0) - points
    out = unit(np.stack([edge[:, 1], -edge[:, 0]], 1))
    return np.max([a * (x - p[0]) + b * (z - p[1]) for (a, b), p in zip(out, points)], 0)


def spun(x, z, clock):
    c, s = np.cos(np.radians(clock)), np.sin(np.radians(clock))
    return x * c - z * s, x * s + z * c


def faced(P):
    return P[0], -P[1], P[2]


def ribbed(x, z):
    return ease(0.7, 0.9, np.cos(12 * np.arctan2(x, z))) * ease(0.12, 0.2, np.hypot(x, z))


def disc(P):
    x, h, z = faced(P)
    r = np.hypot(x, z)
    enamel = np.maximum(np.maximum(r - 0.72, -h), h - FACE + 0.006 * ease(0.012, 0.006, np.abs(r - 0.405)))
    rim = np.maximum(np.maximum(np.abs(r - 0.675) - 0.055, -h - 0.104), np.maximum(0.8 * (h - 0.104) + 0.6 * np.maximum(0.652 - r, r - 0.692), h - 0.104))
    case = np.maximum(h, 0.5 * (((r / 0.67) ** 2.6 + (np.maximum(-h, 0) / 0.55) ** 2.6) ** (1 / 2.6) - 1 - 0.025 * ribbed(x, z)))
    return np.minimum(np.minimum(enamel, rim), case)


def enamel(place, normal):
    x, h, z = faced(place.T)
    r, a = np.hypot(x, z), np.arctan2(x, z)
    spots, fine = clouded(place * 4, 5), fuzz(place * 60, 2)
    color = mixed(VIOLET, ENAMEL, ease(0.05, 0.6, r) * 0.9 + 0.5 * (spots - 0.5) + 0.2 * (fine - 0.5))
    ray = np.abs((a / TAU * 24) % 1 - 0.5) * 2
    long = np.where(np.floor(a / TAU * 24 + 0.5) % 2 > 0, 0.29, 0.37)
    lines = ease(0.045, 0.02, (1 - ray) * np.pi / 24 * r / 0.3) * ease(0.1, 0.13, r) * ease(long + 0.01, long - 0.01, r)
    lines = np.maximum(lines * 0.75, ease(0.0095, 0.005, np.minimum(np.abs(r - 0.405), np.abs(r - 0.6))))
    color = mixed(color, metal(place, 0.6), lines * 0.85)
    color = mixed(color, tint(PITCH), np.max([ease(reach + 0.065, reach + 0.015, np.hypot(x - at[0], z - at[1])) for at, reach, _ in WHEELS], 0) * 0.8)
    brass = metal(place, 0.55 + 0.25 * ease(0.66, 0.7, r) + 0.2 * (fine - 0.5))
    minute = np.abs((a / TAU * 60 + 0.5) % 1 - 0.5) * TAU / 60 * r
    heavy = np.abs((a / TAU * 12 + 0.5) % 1 - 0.5) * TAU / 12 * r
    cut = np.maximum(ease(0.0085, 0.004, minute) * ease(0.664, 0.668, r), ease(0.014, 0.009, heavy)) * ease(0.654, 0.658, r) * ease(0.69, 0.686, r)
    brass = mixed(brass, tint(UMBER), cut * 0.85)
    brass = mixed(brass, tint(SHINE), ease(0.01, 0.003, np.abs(r - 0.65)) * 0.7)
    case = mixed(mixed(ENAMEL, VIOLET, 0.3 + 0.9 * (spots - 0.5) + ease(0.3, 0.65, r) * 0.5), metal(place, 0.5), np.maximum(ribbed(x, z), ease(0.16, 0.15, r)) * 0.95)
    return mixed(mixed(color, brass, ease(0.615, 0.621, r + 0.2 * np.clip(h - FACE - 0.008, 0, 0.1))), case, ease(-0.095, -0.107, h))


def hours(x, z):
    marks = []
    for hour in range(12):
        a, b = spun(x, z, hour * 30)
        if hour % 3:
            marks.append(stroke(a, b, (0.022, 0.465), (0.032, 0.578), (-0.032, 0.578), (-0.022, 0.465)))
        else:
            marks += [stroke(a, b, (0.036, 0.498), (0.05, 0.582), (-0.05, 0.582), (-0.036, 0.498)), stroke(a, b, (0.0, 0.405), (0.039, 0.446), (0.0, 0.487), (-0.039, 0.446))]
    return np.min(marks, 0)


def spear(x, z, clock, long, wide):
    a, b = spun(x, z, clock)
    return np.minimum(stroke(a, b, (wide * 0.5, -0.1), (wide * 0.42, long * 0.7), (-wide * 0.42, long * 0.7), (-wide * 0.5, -0.1)), stroke(a, b, (0.0, long * 0.36), (wide, long * 0.6), (0.0, long), (-wide, long * 0.6)))


def minute(x, z):
    return spear(x, z, 48, 0.57, 0.066)


def hour(x, z):
    return spear(x, z, -52, 0.41, 0.086)


def standing(outline, low, high):
    def field(P):
        x, h, z = faced(P)
        return np.maximum(outline(x, z), np.maximum(low - h, h - high))
    return field


def glowing(outline):
    def paint(place, normal):
        x, _, z = faced(place.T)
        return mixed(metal(place, 0.55), tint(CYAN), ease(0.45, 0.75, np.abs(normal[:, 1])) * ease(-0.007, -0.0105, outline(x, z)))
    return paint


def boss(P):
    x, h, z = faced(P)
    r = np.hypot(x, z)
    return np.maximum(np.minimum(np.maximum(r - 0.074, 0.8 * (h - 0.168) + 0.6 * (r - 0.062)), np.maximum(r - 0.028, h - 0.188)), FACE - 0.02 - h)


WHEELS = (((0.128, -0.24), 0.138, 12), ((-0.109, -0.292), 0.102, 9))


def meshed():
    (first, _, _), (second, _, other) = WHEELS
    way = np.arctan2(second[1] - first[1], second[0] - first[0])
    return way, way + np.pi + np.pi / other


PHASES = meshed()


def wheel(x, h, z, at, reach, teeth, phase):
    x, z = x - at[0], z - at[1]
    r, a = np.hypot(x, z), np.arctan2(z, x) - phase
    part = TAU / teeth
    lean = (a + part / 2) % part - part / 2
    u, v = r * np.cos(lean), np.abs(r * np.sin(lean))
    tooth = np.maximum(u - reach - 0.022, 0.94 * (v - part * reach * 0.235) + 0.34 * (u - reach))
    solid = np.maximum(np.minimum(r - reach + 0.02, tooth), reach * 0.62 - r)
    arm = TAU / 5
    lean = (a + arm / 2) % arm - arm / 2
    spoke = np.maximum(np.abs(r * np.sin(lean)) - 0.0125, np.maximum(r - reach * 0.7, -np.cos(lean) * r))
    return np.minimum(np.maximum(np.minimum(np.minimum(solid, spoke), r - reach * 0.3), h - FACE - 0.045), np.maximum(r - 0.02, h - FACE - 0.07))


def gears(P):
    x, h, z = faced(P)
    return np.maximum(np.minimum(*(wheel(x, h, z, at, reach, teeth, phase) for (at, reach, teeth), phase in zip(WHEELS, PHASES))), FACE - 0.02 - h)


def turned(place, normal):
    x, h, z = faced(place.T)
    color = metal(place, 0.1 + 0.95 * ease(0.3, 0.8, np.abs(normal[:, 1])), 6)
    for at, reach, _ in WHEELS:
        r = np.hypot(x - at[0], z - at[1])
        color = mixed(color, tint(UMBER), np.maximum(ease(0.008, 0.003, np.abs(r - reach * 0.78)) * 0.7, ease(0.007, 0.003, np.abs(r - 0.024)) * 0.9))
    return color


def horn(place, normal, share, cos, sin):
    line = np.abs(np.sin(np.arctan2(sin, cos) * 5 + share * 5))
    grain = fuzz(np.stack([cos * 9, sin * 9, share * 5], 1), 5)
    color = mixed(mixed(ABYSS, NIGHT, grain), tint(DUSK), ease(0.1, 0.5, share + 0.2 * (grain - 0.5)) * 0.8)
    color = mixed(color, tint(FROST), ease(0.7, 0.95, line) * 0.3)
    color = mixed(color, tint(HOLLOW), ease(0.4, 0.1, line) * 0.6)
    color = mixed(color, metal(place, 0.95 * share) * (0.75 + 0.25 * ease(0.1, 0.4, line))[:, None], ease(0.38, 0.72, share + 0.12 * (grain - 0.5)))
    return mixed(color, tint(SHINE), ease(0.8, 1.0, share) * 0.5)


def horns(points, count=46, sides=20):
    share, turn = np.append(np.linspace(0, 1, count).repeat(sides), (0, 1)), np.append(np.tile(np.arange(sides) * TAU / sides, count), (0, 0))
    return doubled(skin(Tube(points, count, flat=0.86), sides), (share, np.cos(turn), np.sin(turn)))


def build():
    dragon = Sculpt()
    local = lambda paint, frame=HEAD: lambda place, normal, *traits: paint(frame.local(place), normal @ frame.turn, *traits)
    low, high = BODY.middle.min(0) - 0.25, BODY.middle.max(0) + 0.25
    dragon.add('body', voxels(BODY.field, low, high, 0.0115), hide, relief, wear=0.35)

    dragon.add('dial', CLOCK.moved(voxels(disc, (-0.8, -0.14, -0.8), (0.8, 0.64, 0.8), 0.0075)), local(enamel, CLOCK), wear=0.25)
    dragon.add('gears', CLOCK.moved(voxels(gears, (-0.33, -0.16, -0.48), (0.33, 0.02, -0.06), 0.005)), local(turned, CLOCK), wear=0.5)
    for name, outline, low, high, reach in (('hours', hours, 0.03, 0.088, 0.62), ('minute', minute, 0.1, 0.13, 0.48), ('hour', hour, 0.126, 0.156, 0.4)):
        dragon.add(name, CLOCK.moved(voxels(standing(outline, low, high), (-reach, -0.2, -reach), (reach, 0.02, reach), 0.0055)), local(glowing(outline), CLOCK), wear=0)
    dragon.add('boss', CLOCK.moved(voxels(boss, (-0.11, -0.22, -0.11), (0.11, 0.02, 0.11), 0.006)), local(lambda place, normal: metal(place, 0.75), CLOCK), wear=0.4)

    mesh, traits = crest()
    dragon.add('crest', mesh, gilded(), None, traits, 0.3)

    dragon.add('head', HEAD.moved(voxels(skull, (-0.32, -0.58, -0.3), (0.32, 0.34, 0.28), 0.0068)), local(face), local(crease), wear=0.15)
    eye = pair(voxels(lambda P: ball(P, (0.09, -0.18, 0.053), (0.037, 0.052, 0.029)), (0.03, -0.26, 0.01), (0.16, -0.1, 0.11), 0.004))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    mesh, traits = horns([(0.085, 0.05, 0.11, 0.058), (0.15, 0.2, 0.2, 0.055), (0.26, 0.36, 0.29, 0.048), (0.33, 0.43, 0.43, 0.038), (0.325, 0.42, 0.58, 0.024), (0.28, 0.35, 0.73, 0.005)])
    dragon.add('horns', HEAD.moved(mesh), horn, None, traits, 0.3)
    fins = [((0.155, 0.11, 0.05), (0.85, 1, 0.1), 0.36, 0.05), ((0.16, 0.13, -0.03), (0.75, 1, -0.3), 0.3, 0.046), ((0.13, 0.12, -0.1), (0.5, 1, -0.65), 0.26, 0.042)]
    mesh, traits = doubled(*gathered([blade(at, way, (1, -0.5, 0.3), long, wide * 0.5, wide, 0.05) for at, way, long, wide in fins]))
    dragon.add('fins', HEAD.moved(mesh), gilded(0.3, 0.6), None, traits, 0.3)
    frill = [blade((x * 0.05, 0.08, 0.14 - 0.02 * abs(x)), (x * 0.3, 1, 0.55 - 0.16 * abs(x)), (x * 0.3, -0.4, 1), 0.46 - 0.06 * abs(x), 0.034, 0.066, 0.05) for x in (-2, -1, 0, 1, 2)]
    mesh, traits = gathered(frill)
    dragon.add('frill', HEAD.moved(mesh), gilded(0.2, 0.5), None, traits, 0.3)
    whiskers = pair(skin(Tube([(0.045, -0.42, -0.03, 0.0165), (0.1, -0.42, -0.06, 0.016), (0.15, -0.36, -0.13, 0.015), (0.185, -0.28, -0.2, 0.0125), (0.235, -0.215, -0.24, 0.0085), (0.295, -0.18, -0.235, 0.003)], 60), 10))
    dragon.add('whiskers', HEAD.moved(whiskers), local(lambda place, normal: metal(place, 0.1 + 2.4 * np.abs(place[:, 0]))), wear=0.3)
    end, way = BODY.middle[-1], BODY.way[-1]
    side = unit(np.cross(way, (0, -1, 0)))
    tip = [blade(end - way * 0.06, way + side * lean, (0, -1, 0), long, 0.035, wide, 0.0, 30) for lean, long, wide in ((0, 0.4, 0.075), (0.75, 0.24, 0.045), (-0.75, 0.24, 0.045))]
    mesh, traits = gathered(tip)
    dragon.add('tip', mesh, gilded(0.05, 0.2), None, traits, 0.3)
    return dragon
