import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, rounded, shaped, skin, spline, strands, tint, together, unit, voxels

NIGHT, UMBER, BRONZE, GOLD, PALE, WORN = '#24140a', '#5e3a12', '#a8701f', '#dba53c', '#f3d07c', '#fdeebc'
SOOT, COPPER, ROSE, EMBER, BLUSH = '#2c0d05', '#6c2b0a', '#a9521a', '#d27f30', '#eeb272'
WINE, LACQUER, SHEEN = '#3f0908', '#9c1f16', '#cf4a34'
BARK, HORN, IVORY = '#2b1d12', '#8a6a3c', '#eadcb4'

HEAD = Frame((-0.42, -0.73, 1.82), pitch=0.22, yaw=0.1, size=1.07)
BACK, FRONT = np.pi / 2, -np.pi / 2
BAND = 0.1
SPINE = [
    (-0.43, -0.65, 1.83, 0.122), (-0.45, -0.48, 1.9, 0.155), (-0.51, -0.31, 1.845, 0.177), (-0.6, -0.21, 1.655, 0.192), (-0.69, -0.125, 1.39, 0.212), (-0.8, -0.13, 1.115, 0.248), (-0.89, -0.18, 0.83, 0.298),
    (-0.98, -0.08, 0.53, 0.325), (-1.0, 0.2, 0.36, 0.315), (-0.89, 0.58, 0.28, 0.292), (-0.58, 0.9, 0.25, 0.262), (-0.1, 1.06, 0.23, 0.247), (0.42, 0.99, 0.24, 0.262), (0.84, 0.7, 0.27, 0.292), (1.05, 0.26, 0.27, 0.29),
    (1.06, -0.2, 0.22, 0.235), (0.87, -0.6, 0.18, 0.19), (0.5, -0.9, 0.15, 0.155), (0.04, -1.03, 0.125, 0.128), (-0.38, -0.98, 0.12, 0.1), (-0.66, -0.86, 0.19, 0.074), (-0.78, -0.82, 0.33, 0.05),
]
TOP = [
    (0, 0.2, 1), (-0.1, 0.6, 0.9), (-0.1, 1, 0.4), (-0.2, 1, 0.3), (-0.3, 1, 0.5), (-0.3, 1, 0.7), (-0.4, 1, 0.6),
    (-0.6, 0.7, 0.8), (-0.5, 0.2, 1), (-0.3, 0.2, 1), (-0.2, 0.3, 1), (0, 0.3, 1), (0.1, 0.3, 1), (0.3, 0.2, 1), (0.3, 0, 1),
    (0.3, 0, 1), (0.2, -0.2, 1), (0.1, -0.2, 1), (0, -0.2, 1), (0, -0.2, 1), (0.5, -0.2, 1), (1, -0.2, 0.3),
]
PILE = (0.02, -0.02)
UP = np.array((0, 0, 1.0))


def spaced(line, count):
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    return np.interp(np.linspace(0, far[-1], count), far, np.arange(len(line))).astype(int)


def bodied(count=420):
    line, up = spline(SPINE, 6000), spline(TOP, 6000)
    pick = spaced(line, count)
    tube = Tube(line[pick], count)
    tube.up = unit(up[pick] - tube.way * (up[pick] * tube.way).sum(1)[:, None])
    tube.side = np.cross(tube.up, tube.way)
    return tube


def even(points, count):
    line = spline(points, 3000)
    return Tube(line[spaced(line, count)], count)


BODY = bodied()


def rowof(knot):
    return float(BODY.where(np.array([SPINE[knot][:3]]))[0][0])


WITHERS, CHEST, LOIN, HIP, THIN = rowof(4), rowof(6), rowof(11), rowof(14), rowof(19)


def heap(x, y):
    return 0.42 * np.clip(1 - np.hypot(x - PILE[0], y - PILE[1]) / 0.98, 0, 1) ** 0.85


FEET = [
    (np.array((-1.13, -0.74, 0.095)), unit(np.array((0.05, -1, 0))), UP, 1.1),
    (np.array((-0.2, -0.33, 0.475)), unit(np.array((0.45, -0.85, -0.3))), unit(np.array((0.1, -0.3, 1))), 1.25),
    (np.array((1.47, 0.24, 0.09)), unit(np.array((0.93, 0.1, 0))), UP, 1.05),
    (np.array((0.5, 0.36, 0.36)), unit(np.array((-0.9, 0.1, 0.1))), unit(np.array((0.25, 0.1, 1))), 1.0),
]
LIMBS = [
    even([(-1.0, -0.2, 0.78, 0.2), (-1.17, -0.21, 0.57, 0.18), (-1.27, -0.12, 0.37, 0.135), (-1.24, -0.32, 0.25, 0.12), (-1.17, -0.56, 0.15, 0.092), (-1.13, -0.74, 0.1, 0.09)], 70),
    even([(-0.84, -0.1, 0.78, 0.2), (-0.68, -0.01, 0.64, 0.175), (-0.52, 0.07, 0.53, 0.132), (-0.41, -0.07, 0.53, 0.118), (-0.29, -0.23, 0.52, 0.094), (-0.2, -0.33, 0.48, 0.095)], 70),
    even([(1.1, 0.3, 0.3, 0.22), (1.28, 0.47, 0.34, 0.19), (1.42, 0.56, 0.29, 0.13), (1.4, 0.36, 0.19, 0.098), (1.36, 0.2, 0.11, 0.085), (1.47, 0.24, 0.09, 0.085)], 70),
    even([(0.96, 0.36, 0.3, 0.2), (0.8, 0.5, 0.36, 0.17), (0.68, 0.58, 0.41, 0.125), (0.66, 0.42, 0.4, 0.094), (0.62, 0.32, 0.37, 0.082), (0.5, 0.36, 0.36, 0.08)], 70),
]


def toes(at, way, up, size):
    side = np.cross(way, up)
    return [(at + size * (side * a * 0.62 + way * b * 0.52 + up * 0.016), at + size * (side * a + way * b - up * 0.042), unit(way + side * a * 1.9)) for a, b in ((-0.125, 0.16), (0.0, 0.215), (0.125, 0.16))]


def paw(P, at, way, up, size):
    made = [blend(0.01 * size, limb(P, at, knuckle, 0.056 * size, 0.052 * size), ball(P, knuckle, 0.057 * size), limb(P, knuckle, tip, 0.049 * size, 0.041 * size), ball(P, tip, 0.045 * size)) for knuckle, tip, _ in toes(at, way, up, size)]
    return blend(0.007, limb(P, at - way * 0.05 * size, at + way * 0.02 * size, 0.088 * size, 0.088 * size), *made)


def legs(P):
    outer, inner, hind, tucked = (leg.field(P) for leg in LIMBS)
    return blend(0.02,
        blend(0.03, outer, ball(P, (-1.14, -0.24, 0.68), (0.19, 0.23, 0.26)), ball(P, (-1.28, -0.06, 0.37), (0.115, 0.12, 0.115)), ball(P, (-1.25, -0.28, 0.29), (0.115, 0.17, 0.11)), paw(P, *FEET[0])),
        blend(0.03, inner, ball(P, (-0.71, -0.03, 0.68), (0.19, 0.21, 0.26)), ball(P, (-0.51, 0.08, 0.53), (0.11, 0.11, 0.11)), ball(P, (-0.43, -0.06, 0.55), (0.115, 0.15, 0.105)), paw(P, *FEET[1])),
        blend(0.03, hind, ball(P, (1.18, 0.33, 0.31), (0.26, 0.37, 0.27)), ball(P, (1.42, 0.55, 0.31), (0.105, 0.11, 0.11)), ball(P, (1.34, 0.17, 0.12), (0.075, 0.08, 0.085)), paw(P, *FEET[2])),
        blend(0.03, tucked, ball(P, (0.85, 0.38, 0.34), (0.2, 0.34, 0.23)), ball(P, (0.68, 0.58, 0.42), (0.1, 0.1, 0.1)), paw(P, *FEET[3])))


def trunk(P):
    return blend(0.06, BODY.field(P), ball(P, (-0.9, -0.29, 0.76), (0.27, 0.25, 0.33)))


def flesh(P):
    return np.maximum(blend(0.07, trunk(P), legs(P)), -P[2])


def scaled(tube, around, stretch):
    pace = tube.length / (tube.count - 1)
    rows = np.cumsum(pace / (np.maximum(tube.radius, 0.06) * TAU / around * stretch * 0.5))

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
            edge = 1 - (x**2.1 + np.clip((y - 0.32) / 0.98, 0, 9) ** 2) ** 0.48
            newer = (edge > 0) & (y > best)
            best = np.where(newer, y, best)
            seed = np.where(newer, (line * 7.13 + (cell % around) * 3.71) % 1, seed)
            rim = np.where(newer, edge, rim)
        return best / 1.35, seed, rim
    return read


SCALES = scaled(BODY, 24, 1.2)
GRAIN = [scaled(leg, 13, 1.15) for leg in LIMBS]
WIDTHS = (0, WITHERS, CHEST, LOIN, 1), (1.0, 0.95, 0.86, 0.95, 0.95)


def read(place):
    P = place.T.astype('f')
    apart = legs(P) - trunk(P)
    along, turn, _ = BODY.where(place)
    limbs = ease(0.006, -0.006, apart)
    front = np.abs((turn - FRONT + np.pi) % TAU - np.pi)
    wide = np.interp(along, *WIDTHS)
    belly = ease(wide + 0.02, wide - 0.02, front) * (1 - limbs)
    height, seed, rim = SCALES(place)
    found = [leg.where(place) for leg in LIMBS]
    reach = np.stack([away - leg._read(leg.radius, share) for leg, (share, _, away) in zip(LIMBS, found)]).argmin(0)
    share = np.choose(reach, [f[0] for f in found])
    for k, grain in enumerate(GRAIN):
        mine = (reach == k) & (limbs > 0.5)
        if mine.any():
            height[mine], seed[mine], rim[mine] = grain(place[mine])
    bare = limbs * ease(0.84, 0.92, share)
    row = along * BODY.length / BAND + 0.45 * front**2
    seam = np.maximum(ease(0.03, 0.006, np.abs(apart)), ease(0.05, 0.02, np.abs(front - wide)) * (1 - limbs))
    clear = np.where(belly > 0.5, 1, ease(0.008, 0.05, np.abs(apart))) * (1 - bare)
    at, way, up, size = (np.array([foot[k] for foot in FEET])[reach] for k in range(4))
    joint = ((place - at) * way).sum(1) / size / 0.047 % 1
    top = bare * ease(0.0, 0.04, ((place - at) * up).sum(1))
    return along, front, belly, limbs, height, seed, rim, seam, row - np.floor(row), clear, share, joint, top


def relief(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, step, clear, share, joint, top = read(place)
    fine = (0.007 * height + 0.004 * ease(0.0, 0.25, rim)) * np.maximum(limbs, ease(1.85, 1.6, front)) - 0.004 * seam
    edge = ease(0.0, 0.3, np.interp(along, *WIDTHS) - front) * ease(0.14, 0.26, place[:, 2])
    return 0.008 * top * ease(0, 0.75, joint) * ease(1, 0.84, joint) + fine * (1 - belly) * clear + belly * edge * 0.026 * ease(0, 0.8, step) * ease(1, 0.84, step)


def gilt(place, normal, spots):
    color = mixed(BRONZE, GOLD, 0.5 + 0.35 * normal[:, 2] + 1.1 * (spots - 0.5))
    return mixed(color, tint(PALE), ease(0.45, 0.95, spots + 0.25 * normal[:, 2]) * 0.4)


def hide(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, step, clear, share, joint, top = read(place)
    spots = clouded(place * 2.1, 3)
    color = gilt(place, normal, spots)
    flank = ease(2.3, 1.1, front) * (1 - limbs)
    color = mixed(color, tint(PALE), flank * 0.3)
    color = mixed(color, tint(UMBER), ease(1.75, 2.35, front) * (1 - limbs) * 0.7)
    color = mixed(color, tint(PALE), limbs * ease(0.6, 0.15, share) * 0.28)
    color = mixed(color, tint(UMBER), limbs * ease(0.45, 0.95, share + 0.15 * (spots - 0.5)) * 0.5)
    color = mixed(color, tint(UMBER), ease(0.3, 0.02, place[:, 2] + 0.12 * (spots - 0.5)) * 0.45)
    color = color * (1 + 0.2 * (seed - 0.5))[:, None]
    color = mixed(color, color * 0.58, ease(0.66, 0.3, height) * clear * 0.6)
    color = mixed(color, tint(WORN), ease(0.1, 0.18, rim) * ease(0.42, 0.24, rim) * ease(0.5, 0.95, height) * clear * 0.5)
    color = mixed(color, tint(NIGHT), ease(0.1, 0.02, rim) * clear * 0.72)
    color = mixed(color, tint(GOLD), top * ease(0.45, 0.85, joint) * 0.5)
    color = mixed(color, tint(NIGHT), top * ease(0.2, 0.03, joint) * 0.7)
    color = mixed(color, tint(NIGHT), seam * 0.35)
    under = mixed('#b08c50', '#ead8a6', 0.1 + 0.75 * step + 0.6 * (spots - 0.5))
    under = mixed(under, tint(WORN), ease(0.66, 0.9, step) * 0.6)
    under = mixed(under, tint(NIGHT), ease(0.17, 0.02, step) * 0.8)
    under = mixed(under, tint(BRONZE), ease(0.25, 0.0, place[:, 2]) * 0.5)
    under = mixed(under, tint(NIGHT), seam * 0.5)
    return mixed(color, under, belly)


SIDES = 24
RIM = [(-0.5, 0.95, 0), (-0.2, 1, 0), (0.25, 1, 0), (0.5, 0.95, 0)]
KOBAN = RIM + [(0.5, r, 0) for r in (0.86, 0.77, 0.66, 0.54, 0.42, 0.3, 0.18, 0.06)]
MON = RIM + [(0.5, 0.86, 0), (0.5, 0.77, 0.1), (0.5, 0.62, 0.6), (0.5, 0.47, 1), (0.5, 0.38, 1), (0.5, 0.32, 1), (0.2, 0.3, 1), (0.2, 0.1, 1)]


SCALE = [(-2.2, 0.96, 0), *RIM[1:], (0.5, 0.86, 0)] + [(0.24, r, 0) for r in (0.77, 0.66, 0.54, 0.42, 0.3, 0.18, 0.06)]


def minted(coins, oblong=KOBAN):
    turn = (np.arange(SIDES) + 0.5) * TAU / SIDES
    circle = np.stack([np.cos(turn), np.sin(turn)], 1)
    oval = np.sign(circle) * np.abs(circle) ** 0.88
    square = circle / np.abs(circle).max(1)[:, None]
    verts, faces, traits = [], [], []
    for k, (at, way, up, long, wide, thick, bend, holed, seed) in enumerate(coins):
        up = unit(np.asarray(up, float))
        way = unit(np.asarray(way, float) - up * (np.asarray(way, float) @ up))
        side = np.cross(up, way)
        rings, marks = [], []
        for high, r, q in MON if holed else oblong:
            flat = ((circle if holed else oval) * (1 - q) + square * q * 0.9) * r
            if oblong is SCALE:
                flat[:, 0] = np.maximum(flat[:, 0], -0.6)
            rings.append(at + up * (high * thick - bend * wide * flat[:, 1:] ** 2) + way * long * flat[:, :1] + side * wide * flat[:, 1:])
            marks.append(np.column_stack([flat, np.full(SIDES, high), np.full(SIDES, r)]))
        v, f = rounded(np.array(rings))
        m = np.concatenate([*marks, marks[0].mean(0, keepdims=True), marks[-1].mean(0, keepdims=True)])
        m[-1, 3] = 0
        verts.append(v)
        faces.append(f + k * len(v))
        traits.append(np.column_stack([m, np.full((len(v), 2), (float(holed), seed))]))
    return shaped('coins', np.concatenate(verts), np.concatenate(faces)), tuple(np.concatenate(traits).T)


def hoard(dice):
    made = []
    for reach, count in ((0.0, 1), (0.25, 6), (0.47, 10), (0.67, 14), (0.8, 12)):
        for k in range(count):
            turn = (k + 0.4 * dice.random()) * TAU / count + reach * 5
            x, y = PILE[0] + reach * np.cos(turn), PILE[1] + reach * np.sin(turn)
            slope = np.array([heap(x - 0.03, y) - heap(x + 0.03, y), heap(x, y - 0.03) - heap(x, y + 0.03), 0.06])
            lean = unit(unit(slope) + (*dice.uniform(-0.18, 0.18, 2), 0))
            spin, holed = turn + dice.uniform(-1.1, 1.1), k % 3 == 1
            long, wide = np.array((0.15, 0.15) if holed else (0.235, 0.145)) * dice.uniform(0.94, 1.08)
            made.append((np.array((x, y, heap(x, y) + 0.02 + 0.05 * (k % 2) + 0.02 * dice.random())), (np.cos(spin), np.sin(spin), 0), lean, long, wide, 0.055, 0, holed, dice.random()))
    return minted(made)


def mail(dice):
    made = []
    u, last, row = WITHERS - 0.1 / BODY.length, rowof(20), 0
    while u < last:
        r = BODY._read(BODY.radius, np.array([u]))[0]
        grow = np.interp(r, (0.13, 0.19), (1.32, 1))
        for turn in grow * (np.arange(-2, 3) if row % 2 else np.arange(-1.5, 2)) * 0.72:
            if abs(turn) > np.interp(u, (WITHERS, CHEST - 0.03, CHEST + 0.02), (0.45, 0.9, 1.5)):
                continue
            out, way = BODY.out(u, BACK + turn)[0], BODY.ahead([u])[0]
            at, long = BODY.at(u, BACK + turn)[0], 0.84 * grow * r * dice.uniform(0.97, 1.03)
            ends = np.array([at - way * long * 0.6, at + way * long * 0.8])
            spots = ends.T.astype('f')
            apart = (legs(spots) - trunk(spots)).min()
            if abs(turn) > 0.6 and apart < -0.02:
                continue
            ends = ends + out * (np.array((-0.02 * r - 0.3 * r * ease(0.12, 0.0, apart) * (abs(turn) > 0.6), 0.27 * r)) - flesh(spots))[:, None]
            ahead = unit(ends[1] - ends[0])
            made.append((ends[0] + ahead * long * 0.6, ahead, out - ahead * (ahead @ out), long, 0.47 * grow * r, max(0.03, 0.17 * r), 0.16, False, dice.random()))
        u += 0.66 * grow * r / BODY.length
        row += 1
    return minted(made, SCALE)


def struck(low, deep, body, light, edge, cuts=(0.36, 0.56)):
    def paint(place, normal, x, y, high, r, holed, seed):
        spots, fine = clouded(place * 3, 3), fuzz(place * 22, 6)
        sheen = ease(0.42, 0.0, np.abs(x - 0.55 * y - 0.3 * (seed - 0.5)))
        color = mixed(deep, body, 0.5 + 0.3 * x + 0.8 * (spots - 0.5) + 1.1 * (seed - 0.5))
        color = mixed(color, tint(light), sheen * ease(0.74, 0.5, r) * 0.6)
        gap = np.min([np.abs(np.abs(x) - at) for at in cuts], 0)
        lip = np.min([np.abs(np.abs(x) - at + 0.055) for at in cuts], 0)
        field = ease(0.74, 0.66, r) * (1 - holed)
        color = mixed(color, tint(light), field * ease(0.045, 0.015, lip) * 0.55)
        color = mixed(color, tint(low), field * ease(0.04, 0.015, gap) * 0.65)
        color = mixed(color, tint(low), ease(0.065, 0.02, np.abs(r - 0.775)) * 0.7)
        color = mixed(color, tint(edge), ease(0.81, 0.87, r) * ease(0.15, 0.4, high) * (0.6 + 0.35 * ease(0.3, 0.7, fine)))
        color = mixed(color, tint(edge), holed * ease(0.3, 0.45, high) * ease(0.5, 0.44, r) * 0.75)
        color = mixed(color, tint(SOOT), holed * ease(0.33, 0.3, r) * 0.95)
        return mixed(color, tint(low), ease(0.2, -0.25, high) * 0.8)
    return paint


def backed(place, normal, x, y, high, r, holed, seed):
    color = struck(UMBER, '#bd8026', '#e4ae46', '#f9de98', WORN, (0.54,))(place, normal, x, y, high, r, holed, seed)
    along, turn, _ = BODY.where(place)
    off = np.abs((turn - BACK + np.pi) % TAU - np.pi)
    color = mixed(color, tint(UMBER), ease(0.4, -0.25, x) * 0.85)
    color = mixed(color, tint(NIGHT), ease(0.0, -0.4, x) * 0.5)
    color = mixed(color, tint(BRONZE), ease(HIP, 0.97, along) * ease(0.85, 0.5, r) * 0.35)
    return mixed(color, tint(UMBER), ease(0.6, 1.6, off) * 0.35)


def lock(root, way, top, long, wide, sway=0.0, rise=0.1, sag=0.1, flat=0.42, count=16, sides=8):
    t = np.linspace(0, 1, count)
    way, top = unit(np.asarray(way, float)), np.asarray(top, float)
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    line = np.asarray(root, float) + long * (way * t[:, None] + up * (rise * np.sin(t * 4))[:, None] + side * (sway * np.sin(t * 4.6) * t**0.5)[:, None] - UP * (sag * t**2)[:, None])
    mesh = skin(Tube(np.column_stack([line, wide * np.interp(t, (0, 0.15, 0.35, 0.6, 0.85, 1), (0.5, 0.9, 1, 0.78, 0.38, 0.05))]), count, side, flat), sides)
    across = np.tile(np.cos(np.arange(sides) * TAU / sides), count)
    return mesh, np.stack([np.concatenate([t.repeat(sides), [0, 1]]), np.concatenate([across, [0, 0]])], 1)


def gathered(dice, *made):
    traits = [np.column_stack([marks, np.full(len(marks), dice.random())]) for _, marks in made]
    return together(*(mesh for mesh, _ in made)), tuple(np.concatenate(traits).T)


def hair(low, high, edge, tip=None):
    def paint(place, normal, along, across, shade):
        line = fuzz(np.stack([across * 4 + shade * 41, along * 1.5, shade * 17], 1), 8)
        color = mixed(low, high, ease(0.05, 0.9, along * 0.85 + 0.55 * (line - 0.5) + 0.35 * (shade - 0.5) + 0.08))
        if tip:
            color = mixed(color, mixed(tip[0], tip[1], ease(0.6, 1, along) * 0.8), ease(0.42, 0.6, along + 0.25 * (line - 0.5)))
        color = mixed(color, color * 0.5, ease(0.42, 0.22, line) * 0.6)
        return mixed(color, tint(edge), ease(0.72, 0.95, np.abs(across)) * ease(0.15, 0.45, along) * 0.55)
    return paint


def mane(dice):
    made = []
    for k, u in enumerate(np.linspace(0.04 / BODY.length, WITHERS + 0.28 / BODY.length, 11)):
        for turn, share, wide in ((0.12 * (-1) ** k, 1, 0.082), (0.75, 0.92, 0.074), (-0.75, 0.92, 0.074), (1.4, 0.72, 0.062), (-1.4, 0.72, 0.062)):
            if abs(turn) > 1 and k > 6:
                continue
            at = u + 0.012 * abs(turn)
            out = BODY.out(at, BACK + turn)[0]
            made.append(lock(BODY.at(at, BACK + turn, -0.035)[0], BODY.ahead([at])[0] + out * (0.6 - 0.16 * abs(turn)), out, share * np.interp(k, (0, 4, 9), (0.36, 0.5, 0.4)) * dice.uniform(0.92, 1.08), wide, 0.08 * np.sign(turn), 0.1, 0.05))
    return gathered(dice, *made)


def tuft(dice):
    end, way = BODY.middle[-1], BODY.way[-1]
    side = unit(np.cross(way, (0, -1, 0)))
    up = np.cross(side, way)
    return gathered(dice, *(lock(end - way * 0.06, way + side * a + up * b, up + side * 0.01, long, 0.064, 0.1 * np.sign(a), 0.1, 0, 0.55) for a, b, long in ((0, 0, 0.44), (0.5, 0.1, 0.32), (-0.5, 0.1, 0.32), (0.1, 0.5, 0.28), (0, -0.45, 0.27))))


EYE = (0.158, -0.195, 0.06)
BROW = [(0.034, -0.32, 0.086), (0.09, -0.25, 0.132), (0.17, -0.08, 0.182), (0.275, 0.13, 0.26)]


def browline(Q):
    return np.min([limb(Q, a, b, 0, 0) for a, b in zip(BROW, BROW[1:])], 0)


NOSTRIL = (0.04, -0.474, 0.0), (0.1, -0.405, 0.028)


def lips(y):
    return np.interp(y, (-0.5, -0.43, -0.33, -0.2, -0.06, 0.02), (-0.052, -0.074, -0.066, -0.094, -0.078, -0.052))


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.06, 0.05), (0.18, 0.235, 0.15)),
        limb(Q, (0, -0.08, 0.02), (0, -0.31, -0.008), 0.14, 0.1),
        ball(Q, (0, -0.395, -0.012), (0.096, 0.082, 0.056)),
        limb(Q, (0.055, -0.4, -0.03), (0.115, -0.16, -0.045), 0.042, 0.05),
        ball(Q, (0.125, 0.06, -0.06), (0.095, 0.165, 0.105)))
    jaw = blend(0.028, limb(Q, (0.118, 0.09, -0.14), (0.054, -0.31, -0.142), 0.066, 0.052), limb(Q, (0, 0.06, -0.14), (0, -0.35, -0.142), 0.088, 0.056))
    head = blend(0.01, head, jaw)
    head = blend(0.016, head,
        limb(Q, BROW[0], BROW[1], 0.016, 0.029), limb(Q, BROW[1], BROW[2], 0.029, 0.043), limb(Q, BROW[2], BROW[3], 0.043, 0.008),
        limb(Q, (0.1, -0.3, -0.02), (0.182, -0.05, -0.028), 0.016, 0.042), limb(Q, (0.182, -0.05, -0.028), (0.275, 0.2, -0.025), 0.042, 0.007),
        limb(Q, (0.125, 0.08, -0.145), (0.2, 0.28, -0.205), 0.05, 0.007),
        limb(Q, (0, -0.455, 0.012), (0, -0.32, 0.078), 0.014, 0.03), limb(Q, (0, -0.32, 0.078), (0, 0.0, 0.185), 0.03, 0.044),
        limb(Q, (0.036, -0.44, 0.032), (0.085, -0.375, 0.052), 0.018, 0.026), limb(Q, (0.085, -0.375, 0.052), (0.128, -0.29, 0.075), 0.026, 0.007),
        limb(Q, (0, -0.37, -0.16), (0, -0.32, -0.235), 0.036, 0.008))
    head = carve(0.01, head, ball(Q, (0.18, -0.215, 0.054), (0.056, 0.075, 0.036)))
    head = blend(0.006, head, limb(Q, (0.118, -0.262, 0.07), (0.158, -0.2, 0.1), 0.009, 0.01), limb(Q, (0.158, -0.2, 0.1), (0.196, -0.105, 0.064), 0.01, 0.01), limb(Q, (0.122, -0.265, 0.03), (0.186, -0.125, 0.018), 0.011, 0.013))
    head = carve(0.006, head, limb(Q, *NOSTRIL, 0.007, 0.01))
    return carve(0.006, head, np.maximum(np.abs(Q[2] - lips(Q[1])) - 0.0048, np.maximum(Q[1] + 0.01, 0.055 - np.hypot(Q[0], np.minimum(Q[1] + 0.39, 0)))))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    rim = cracks(place * (18, 13, 18), 4)[1]
    color = mixed('#e8ab42', '#fbd980', 0.5 + 0.4 * normal[:, 2] + 1.0 * (spots - 0.5))
    color = mixed(color, tint('#ffe79c'), ease(-0.05, -0.35, y) * 0.45)
    color = mixed(color, tint(BRONZE), ease(0.06, 0.32, y + 0.15 * (spots - 0.5)) * 0.5)
    color = mixed(color, tint('#f3d690'), ease(-0.06, -0.15, z + 0.03 * (spots - 0.5)) * 0.55)
    scaly = ease(-0.36, -0.2, y)
    color = mixed(color, tint(UMBER), ease(0.13, 0.03, rim) * scaly * 0.55)
    color = mixed(color, tint(WORN), ease(0.16, 0.26, rim) * ease(0.5, 0.3, rim) * scaly * 0.25)
    near = browline(np.stack([x, y, z])) - np.interp(y, (-0.32, -0.25, -0.08, 0.13), (0.016, 0.029, 0.043, 0.008))
    lid = ease(0.014, 0.004, near)
    color = mixed(color, tint(UMBER), ease(0.03, 0.01, near) * (1 - lid) * 0.5)
    furrow = (y * 17 + 9 * x) % 1
    bony = mixed(mixed('#d29a38', '#f6c966', 0.2 + 0.8 * furrow), tint('#ffe9a2'), ease(0.1, 0.9, normal[:, 2]) * ease(0.3, 0.85, furrow) * 0.8)
    color = mixed(color, mixed(bony, tint(UMBER), ease(0.18, 0.03, furrow) * 0.65), lid * 0.95)
    tip = ease(-0.066, -0.06, y + 0.3 * (x - 0.19)) * lid
    color = mixed(color, tint(NIGHT), ease(0.012, 0.004, np.abs(y + 0.063 + 0.3 * (x - 0.19))) * lid * 0.7)
    color = mixed(color, mixed(WINE, LACQUER, 0.55 + 0.5 * normal[:, 2]), tip)
    color = mixed(color, tint(SHEEN), tip * ease(0.6, 0.95, normal[:, 2]) * 0.5)
    color = mixed(color, tint(WORN), ease(0.03, 0.014, np.abs(z - lips(y) - 0.022)) * ease(0.0, -0.1, y) * 0.45)
    color = mixed(color, tint(GOLD), ease(-0.44, -0.48, y) * 0.35)
    socket = ease(1.6, 1.0, np.sqrt(((x - 0.17) / 0.06) ** 2 + ((y - EYE[1]) / 0.08) ** 2 + ((z - EYE[2]) / 0.038) ** 2))
    color = mixed(color, tint('#140b06'), socket * 0.94)
    color = mixed(color, tint('#140b06'), ease(0.015, 0.006, np.abs(z - lips(y))) * ease(0.02, -0.03, y) * 0.92)
    hole = limb(np.stack([x, y, z]), *NOSTRIL, 0.007, 0.01)
    color = mixed(color, tint(WORN), ease(0.028, 0.01, hole) * 0.45)
    return mixed(color, tint('#140b06'), ease(0.005, 0.0, hole) * 0.95)


def gaze(place, normal):
    y, z = (place[:, 1] - EYE[1] + 0.008) / 0.055, (place[:, 2] - EYE[2]) / 0.03
    color = mixed('#f2cf6a', '#a0521a', ease(0.25, 0.95, np.hypot(y, z)))
    color = mixed(color, tint('#0a0605'), np.maximum(ease(1.0, 0.8, np.hypot(y * 3.8, z * 0.9)), ease(0.82, 1.0, np.hypot(y, z))))
    return mixed(color, tint('#fff6e6'), ease(1.15, 0.8, np.hypot((y + 0.22) / 0.16, (z - 0.38) / 0.3)))


CREST = [(-0.215, 0.138, 0.085), (-0.09, 0.19, 0.1), (0.035, 0.222, 0.11)]


def crested():
    made = []
    for k, (y, z, size) in enumerate(CREST):
        made.append((np.array((0, y, z)), (0, 1, 0.42), (0, -0.42, 1), size, size * 0.68, 0.03, 0.25, False, 0.9 - 0.1 * k))
    return minted(made)


HORNS = [
    ([(0.095, 0.05, 0.14, 0.06), (0.155, 0.2, 0.25, 0.057), (0.25, 0.38, 0.33, 0.049), (0.33, 0.5, 0.47, 0.035), (0.32, 0.56, 0.64, 0.005)], 50, 14),
    ([(0.19, 0.27, 0.29, 0.042), (0.25, 0.25, 0.42, 0.032), (0.28, 0.27, 0.56, 0.005)], 26, 12),
    ([(0.27, 0.41, 0.35, 0.038), (0.4, 0.5, 0.37, 0.029), (0.49, 0.6, 0.45, 0.005)], 26, 12),
]


def horns():
    made, far = [], []
    for k, (points, count, sides) in enumerate(HORNS):
        tube = even(points, count)
        t = np.linspace(0, 1, count)
        if k == 0:
            for middle in (0.3, 0.4):
                tube.radius = tube.radius + 0.009 * ease(0.034, 0.02, np.abs(t - middle))
        made.append(skin(tube, sides))
        far.append(np.concatenate([t.repeat(sides), [0, 1]]) + (k > 0) * 2)
    return pair(together(*made)), (np.tile(np.concatenate(far), 2),)


def antler(place, normal, far):
    main, share = far < 1.5, np.where(far < 1.5, far, far - 2)
    line = fuzz(place * (34, 7, 7), 5)
    color = mixed(mixed(BARK, HORN, ease(0.05, 0.5, share + 0.3 * (line - 0.5) + 0.25 * ~main)), tint(IVORY), ease(0.45, 0.9, share + 0.15 * (line - 0.5)))
    color = mixed(color, color * 0.6, ease(0.42, 0.2, line) * 0.5)
    ring = np.abs((share * 22 + 0.4 * fuzz(place * 13, 2)) % 1 - 0.5) * 2
    color = mixed(color, color * 0.5, main * ease(0.7, 0.95, ring) * ease(0.28, 0.2, share) * 0.75)
    for middle in (0.3, 0.4):
        gap = np.where(main, np.abs(share - middle), 9)
        color = mixed(color, mixed(WINE, LACQUER, 0.6 + 0.5 * normal[:, 2]), ease(0.034, 0.03, gap))
        color = mixed(color, tint(SHEEN), ease(0.012, 0.004, gap) * 0.45)
    return color


def lacquered(place, normal, share):
    color = mixed(WINE, LACQUER, 0.3 + 1.2 * share + 0.35 * normal[:, 2])
    return mixed(color, tint(SHEEN), ease(0.3, 0.9, normal[:, 2]) * 0.55)


def talon(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, HORN, ease(-0.05, 0.3, share + 0.3 * (line - 0.5))), tint(IVORY), ease(0.2, 0.6, share) * 0.95)


def whiskers():
    tube = even([(0.075, -0.4, -0.025, 0.025), (0.165, -0.42, -0.07, 0.025), (0.25, -0.35, -0.15, 0.023), (0.32, -0.22, -0.22, 0.021), (0.39, -0.08, -0.25, 0.018), (0.46, 0.04, -0.215, 0.013), (0.51, 0.11, -0.13, 0.005)], 56)
    mesh = skin(tube, 10)
    return pair(mesh), (np.tile(np.concatenate([np.linspace(0, 1, 56).repeat(10), [0, 1]]), 2),)


def twice(mesh, traits):
    return pair(mesh), tuple(np.tile(trait, 2) for trait in traits)


def build():
    dice = np.random.default_rng(8)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal, *traits: paint(HEAD.local(place), normal @ HEAD.turn, *traits)
    dragon.add('body', voxels(flesh, (-1.55, -1.25, -0.04), (1.85, 1.5, 2.2), 0.0125), hide, relief, wear=0.35)
    mesh, traits = mail(dice)
    dragon.add('mail', mesh, backed, None, traits, 0.35)
    mound = voxels(lambda P: np.maximum((P[2] - heap(P[0], P[1])) * 0.85, np.maximum(np.hypot(P[0] - PILE[0], P[1] - PILE[1]) - 0.86, 0.0 - P[2])), (-1, -1, -0.06), (1, 1, 0.55), 0.02)
    dragon.add('pile', mound, lambda place, normal: mixed(SOOT, COPPER, (0.2 + 0.9 * clouded(place * 9, 4)) * ease(-0.5, 0.2, normal[:, 2])), wear=0)
    mesh, traits = hoard(dice)
    dragon.add('coins', mesh, struck(SOOT, COPPER, ROSE, EMBER, BLUSH), None, traits, 0.25)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.36, -0.56, -0.3), (0.36, 0.4, 0.34), 0.0085)), local(face), wear=0.35)
    mesh, traits = crested()
    dragon.add('crest', HEAD.moved(mesh), struck(UMBER, '#d99a34', '#f6c864', '#ffe79c', '#fff3c8'), None, traits, 0.3)
    eye = pair(voxels(lambda P: ball(P, EYE, (0.05, 0.058, 0.03)), (0.08, -0.27, -0.02), (0.25, -0.05, 0.14), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    fangs = pair(locks([(0.088, -0.375, -0.055), (0.118, -0.27, -0.065)], [(0.16, -0.1, -1), (0.2, 0.05, -1)], (0.125, 0.085), (0.027, 0.022), 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(HORN, IVORY, ease(0.1, 0.45, share)), None, (strands(4)[1],), 0.3)
    mesh, traits = horns()
    dragon.add('horns', HEAD.moved(mesh), local(antler), None, traits, 0.25)
    mesh, traits = whiskers()
    dragon.add('whiskers', HEAD.moved(mesh), lacquered, None, traits, 0.2)
    mesh, traits = twice(*gathered(dice, lock((0.165, 0.1, 0.05), (1, 0.85, 0.15), (0.5, -0.8, 0.3), 0.27, 0.056, 0, 0.06, 0.05, 0.4)))
    dragon.add('ears', HEAD.moved(mesh), hair(BRONZE, GOLD, WORN), None, traits, 0.3)
    mesh, traits = twice(*gathered(dice, lock((0.13, 0.1, -0.13), (0.55, 1, -0.5), (1, 0, 0.3), 0.34, 0.06), lock((0.15, 0.12, -0.04), (0.7, 1, -0.1), (1, 0, 0.3), 0.34, 0.06)))
    dragon.add('cheeks', HEAD.moved(mesh), hair(UMBER, '#aa7324', PALE), None, traits, 0.35)
    mesh, traits = gathered(dice, *(lock((x, -0.27 + abs(x), -0.175), (x * 3, 0.45, -1), (0, -1, 0), 0.3 - abs(x), 0.044, x, flat=0.6) for x in (0, 0.062, -0.062)))
    dragon.add('beard', HEAD.moved(mesh), hair(UMBER, GOLD, WORN), None, traits, 0.35)
    mesh, traits = gathered(dice, *(lock((x * 0.055, 0.09, 0.17 - 0.015 * abs(x)), (x * 0.2, 1, 0.42 - 0.12 * abs(x)), (x * 0.3, -0.3, 1), 0.46 - 0.04 * abs(x), 0.066, 0.05 * x, 0.1, 0.0) for x in (-2, -1, 0, 1, 2)))
    dragon.add('crown', HEAD.moved(mesh), hair(NIGHT, '#9a651e', PALE), None, traits, 0.35)
    mesh, traits = mane(dice)
    dragon.add('mane', mesh, hair(NIGHT, '#9a651e', PALE), None, traits, 0.35)
    mesh, traits = tuft(dice)
    dragon.add('tuft', mesh, hair(UMBER, BRONZE, SHEEN, (LACQUER, '#b8301f')), None, traits, 0.35)
    claws = [(tip + up * 0.014 - way * 0.02, way + up * 0.16, size * 0.16) for at, heading, up, size in FEET for _, tip, way in toes(at, heading, up, size)]
    dragon.add('claws', locks([at for at, _, _ in claws], [way for _, way, _ in claws], [long for _, _, long in claws], 0.041, 0.5, 0, 0.9), talon, None, (strands(len(claws))[1], fibres(len(claws))), 0.25)
    return dragon
