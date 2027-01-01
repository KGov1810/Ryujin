import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, rounded, shaped, sheet, skin, spline, strands, tint, together, unit, voxels

GROOVE, UMBER, BARK, BEIGE, CREAM = '#41332a', '#62493a', '#927859', '#bca382', '#dccaa6'
WINE, BRICK, EMBER, BLUSH = '#61201a', '#98382a', '#b55a40', '#d3a180'
FLESH, MILK, GILL = '#cdb995', '#ebdfc6', '#8b6b52'
PEAT, HORN, IVORY = '#2b211c', '#6f5b48', '#c4b292'
HEAD = Frame((0, -1.02, 1.3), pitch=0.2, size=1.1)
CAP = Frame((0, -0.42, 1.55), pitch=-0.3, size=0.89)
STEM = np.array([(0, -0.74, 1.24), (0, -0.66, 1.38), (0, -0.57, 1.47), (0, -0.47, 1.55)])
BODY = Tube([
    (0, -0.96, 1.29, 0.13), (0, -0.78, 1.33, 0.19), (0, -0.62, 1.22, 0.23), (0, -0.55, 1.02, 0.29), (0, -0.44, 0.8, 0.37), (0, -0.14, 0.75, 0.375),
    (0, 0.2, 0.76, 0.325), (0, 0.5, 0.73, 0.335), (0.02, 0.8, 0.59, 0.265), (0.1, 1.06, 0.42, 0.2), (0.26, 1.28, 0.3, 0.15), (0.5, 1.4, 0.23, 0.108), (0.74, 1.34, 0.25, 0.07), (0.93, 1.14, 0.35, 0.044), (0.97, 0.93, 0.51, 0.02), (0.93, 0.82, 0.66, 0.014),
], 260)
BACK = -np.pi / 2
FORE = ((1, -0.6), (-1, -0.42))
HIND = ((1, 0.46), (-1, 0.64))
OUT = 0.45
BAND = 0.1
PLATED = (-0.45, -0.25, 0, 0.4, 0.66, 1.06, 1.45, 1.7, 1.8), (0.12, 0.18, 0.245, 0.255, 0.245, 0.215, 0.165, 0.07, 0)
GILLS = 44
DOME = [(0.02, 0.4), (0.09, 0.396), (0.18, 0.378), (0.28, 0.34), (0.375, 0.28), (0.46, 0.198), (0.53, 0.1), (0.575, 0.0), (0.598, -0.07), (0.596, -0.115), (0.574, -0.145)]
SPOTS = ((0.1, 1.0, 0.11), (0.3, 5.45, 0.06), (0.3, 2.7, 0.13), (0.42, 4.1, 0.075), (0.47, 5.85, 0.12), (0.52, 1.45, 0.08), (0.63, 4.75, 0.1), (0.66, 3.2, 0.05), (0.68, 0.5, 0.06), (0.8, 2.3, 0.05), (0.79, 5.5, 0.04))
GILLED = [(0.55, -0.146), (0.51, -0.128), (0.42, -0.126), (0.33, -0.145), (0.25, -0.18), (0.175, -0.235)]


def toes(side, y):
    return [np.array((side * (OUT + 0.03 + shift), y - reach, 0.045)) for shift, reach in ((-0.125, 0.18), (-0.005, 0.24), (0.12, 0.19))]


def paw(P, side, y):
    base = (side * (OUT + 0.01), y, 0.1)
    knuckles = [(side * (OUT + 0.02 + shift), y - reach, 0.095) for shift, reach in ((-0.085, 0.085), (0.0, 0.12), (0.085, 0.09))]
    return blend(0.018, ball(P, base, (0.125, 0.135, 0.095)), *(limb(P, base, knob, 0.064, 0.06) for knob in knuckles), *(limb(P, knob, tip, 0.058, 0.04) for knob, tip in zip(knuckles, toes(side, y))), limb(P, base, (side * OUT, y + 0.16, 0.05), 0.055, 0.032))


def joints(kind, side, y):
    if kind == 'fore':
        return (side * 0.27, -0.4, 0.82), (side * 0.47, y + 0.26, 0.5), (side * OUT, y + 0.05, 0.2)
    return (side * 0.23, 0.5, 0.68), (side * 0.47, y - 0.14, 0.46), (side * OUT, y + 0.15, 0.24)


def legs(P):
    parts = []
    for side, y in FORE:
        hip, elbow, wrist = joints('fore', side, y)
        parts.append(blend(0.035,
            ball(P, (side * 0.29, -0.42, 0.86), (0.165, 0.2, 0.25)), ball(P, (side * 0.16, -0.68, 0.74), (0.16, 0.13, 0.19)),
            limb(P, hip, elbow, 0.17, 0.125), ball(P, (side * 0.4, y * 0.5 - 0.1, 0.66), (0.115, 0.17, 0.15)),
            limb(P, elbow, wrist, 0.125, 0.1), ball(P, (side * 0.48, y + 0.17, 0.42), (0.105, 0.11, 0.15)), ball(P, (side * 0.47, y + 0.33, 0.52), (0.06, 0.07, 0.07)),
            limb(P, wrist, (side * OUT, y + 0.02, 0.1), 0.1, 0.1), paw(P, side, y)))
    for side, y in HIND:
        hip, knee, hock = joints('hind', side, y)
        parts.append(blend(0.035,
            ball(P, (side * 0.25, 0.5, 0.7), (0.2, 0.28, 0.25)), ball(P, (side * 0.36, y - 0.06, 0.56), (0.14, 0.2, 0.19)),
            limb(P, hip, knee, 0.2, 0.135), limb(P, knee, hock, 0.13, 0.088), ball(P, (side * 0.46, y + 0.04, 0.38), (0.09, 0.11, 0.12)), ball(P, (side * OUT, y + 0.19, 0.255), (0.06, 0.065, 0.06)),
            limb(P, hock, (side * OUT, y + 0.03, 0.11), 0.092, 0.1), paw(P, side, y)))
    return blend(0.03, *parts)


def flesh(P):
    return blend(0.06, BODY.field(P), legs(P), limb(P, STEM[0], STEM[1], 0.2, 0.15))


def lengthwise(place):
    return np.stack([fuzz(place * 4.5, seed) for seed in (31, 32, 33)], 1) * 0.07


def downward(place):
    fore, low = -0.4 - place[:, 1], 0.8 - place[:, 2]
    return np.where(low < 0, low, np.where(fore < 0, 0.66 - fore, 0.42 * np.arctan2(low, np.maximum(fore, 1e-6))))


def bands(place):
    row = downward(place) / BAND + 1.5 * np.abs(place[:, 0])
    return row - np.floor(row)


def regions(place):
    along, turn, away = BODY.where(place)
    limbs = ease(-0.01, 0.15, away - BODY._read(BODY.radius, along))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    edge = np.interp(downward(place), *PLATED) * (1 - 0.07 * np.abs(2 * bands(place) - 1) ** 3) - np.abs(place[:, 0])
    return along, front, np.where(front < 1.6, edge, -1.0), limbs


def seams(place, scales, seed):
    rims = [cracks((place + 0.006 * step) * scales, seed)[1] for step in np.concatenate([np.zeros((1, 3)), np.eye(3)])]
    return 0.006 * rims[0] / np.maximum(np.sqrt(sum((rim - rims[0]) ** 2 for rim in rims[1:])), 0.02)


def fissures(place, front, edge, limbs):
    bent = place + lengthwise(place)
    scales = np.where(limbs[:, None] > 0.5, (7.4, 7.4, 2.9), (7.0, 2.3, 7.0))
    deep = clouded(place * 2.7, 17) + (0.15 * ease(1.0, 1.9, front) + 0.1 * ease(-0.45, -0.65, place[:, 1])) * (1 - limbs)
    return seams(bent, scales, 3), ease(0.34, 0.54, deep) * ease(0.16, 0.32, place[:, 2]) * ease(0.05, 0.24, -edge)


def relief(place, normal):
    along, front, edge, limbs = regions(place)
    rim, deep = fissures(place, front, edge, limbs)
    step, belly = bands(place), ease(-0.01, 0.014, edge)
    return 0.007 * (ease(0.002, 0.016, rim) * deep + 1 - deep) * (1 - belly) + belly * (0.01 + 0.013 * ease(0, 0.75, step) * ease(1, 0.8, step))


def grained(place, limbs):
    bent = place + lengthwise(place) * 0.6
    low, high = fuzz(bent * (48, 5, 48), 5), fuzz(bent * (48, 48, 5), 6)
    return low + (high - low) * ease(0.3, 0.7, limbs)


def hide(place, normal):
    along, front, edge, limbs = regions(place)
    (rim, deep), line = fissures(place, front, edge, limbs), grained(place, limbs)
    spots = clouded(place * 2.3, 3)
    height = place[:, 2]
    color = mixed(BARK, BEIGE, 0.55 + 0.7 * (spots - 0.5))
    color = mixed(color, tint(UMBER), ease(1.3, 2.5, front + 0.9 * (spots - 0.5)) * (1 - limbs) * 0.9)
    color = mixed(color, tint(UMBER), ease(0.62, 1.0, height + 0.25 * (spots - 0.5)) * limbs * 0.65)
    color = mixed(color, tint(CREAM), ease(1.45, 0.95, front) * (1 - limbs) * 0.35)
    color = mixed(color, tint(UMBER), ease(0.5, 0.1, height + 0.14 * (spots - 0.5)) * ease(1.1, 0.95, place[:, 1]) * 0.95)
    color = mixed(color, color * 0.74, ease(0.33, 0.27, line) * (0.25 + 0.35 * deep))
    color = mixed(color, color * 1.16, ease(0.01, 0.016, rim) * ease(0.04, 0.022, rim) * deep * 0.6)
    color = mixed(color, tint(GROOVE), ease(0.0095, 0.004, rim) * deep * 0.78)
    color = mixed(color, tint(UMBER), ease(0.84, 0.97, along) * 0.8)
    step = bands(place)
    under = mixed(BEIGE, CREAM, 0.3 + 0.7 * step + 0.7 * (spots - 0.5))
    under = mixed(under, tint(BARK), ease(0.09, 0.0, edge) * 0.45)
    under = mixed(under, tint(UMBER), np.maximum(ease(0.1, 0.03, step), ease(0.97, 1.0, step)) * 0.8)
    color = mixed(color, tint(UMBER), ease(0.03, 0.0, -edge) * 0.7)
    return mixed(color, under, ease(-0.004, 0.004, edge))


def petiole(place, normal, share):
    turn = np.arctan2(place[:, 0], place[:, 1] - np.interp(place[:, 2], STEM[:, 2], STEM[:, 1]))
    line = fuzz(np.stack([turn * 9, share * 3, share * 0], 1), 7)
    color = mixed(FLESH, MILK, 0.25 + 0.7 * share + 0.5 * (clouded(place * 6, 4) - 0.5))
    color = mixed(color, color * 0.76, ease(0.4, 0.3, line) * 0.7)
    return mixed(color, tint(BARK), ease(0.36, 0.2, share + 0.25 * (line - 0.5)) * 0.9)


def gilled(turn, count):
    return np.abs(((turn * count + 0.9 * np.sin(3 * turn) + 0.7 * np.sin(7 * turn)) / TAU) % 1 * 2 - 1)


def turned(frame, top, low, sides, wave, count=0, deep=0.0, lift=None, finer=1):
    turn = np.arange(sides) * TAU / sides
    radius, height = (spline(top + low, (len(top + low) - 1) * finer + 1).T if finer > 1 else np.array(top + low, float).T)
    most = radius.max()
    share = radius[:, None] / most
    far = radius[:, None] * (1 + wave(turn) * share**2)
    under = np.arange(len(radius)) >= len(top) * finer - finer // 2
    blades = deep * (under & (radius < 0.95 * most))[:, None] * gilled(turn, count) if count else 0
    droop = 0.4 * wave(turn + 1.3) * most * share**3 + (lift(turn) * share**4 if lift else 0)
    rings = np.stack([far * np.cos(turn), far * np.sin(turn), height[:, None] + blades + droop], -1)
    spots = np.stack([share * np.cos(turn), share * np.sin(turn), np.broadcast_to(height[:, None] / most, far.shape)], -1)
    order = slice(None, None, -1)
    bare, faces = rounded(rings[order])
    spot, _ = rounded(spots[order])
    below = np.concatenate([np.repeat(under[order], sides), [1, 0]])
    return shaped('cap', frame.world(bare), faces), (spot, below.astype(float))


def curled(turn):
    return sum(high * np.exp(-(((turn - at + np.pi) % TAU - np.pi) / wide) ** 2) for at, wide, high in ((4.6, 0.7, -0.025), (5.9, 0.4, 0.02), (2.6, 0.5, 0.05), (1.6, 0.6, -0.04)))


def warted(x, y, under):
    best = np.zeros(len(x))
    rough = 0.55 * (fuzz(np.stack([x * 13, y * 13], 1), 41) - 0.5) + 0.25 * (fuzz(np.stack([x * 31, y * 31], 1), 42) - 0.5)
    for far, turn, size in SPOTS:
        best = np.maximum(best, 1 - np.hypot(x - far * np.cos(turn), y - far * np.sin(turn)) / size + rough)
    return best * (1 - under)


def rim(turn):
    split = sum(deep * np.exp(-(((turn - at + np.pi) % TAU - np.pi) / 0.055) ** 2) for at, deep in ((0.45, 0.1), (3.75, 0.08), (2.2, 0.05)))
    return 0.028 * np.sin(2 * turn + 0.6) + 0.02 * np.sin(5 * turn + 2.0) + 0.008 * np.sin(11 * turn) - split


def toadstool(large):
    def paint(place, normal, spot, under, seed):
        turn, out = np.arctan2(spot[:, 1], spot[:, 0]), np.hypot(spot[:, 0], spot[:, 1])
        tone = np.stack([spot[:, 0] * 2 + seed * 9, spot[:, 1] * 2, seed * 5], 1)
        spots = clouded(tone, 3)
        ray = fuzz(np.stack([np.cos(turn) * (24 if large else 6), np.sin(turn) * (24 if large else 6), out * 1.4 + seed * 20], 1), 8)
        color = mixed(WINE, BRICK, 0.1 + 1.0 * ease(0.0, 0.7, out) + 1.1 * (spots - 0.5))
        color = mixed(color, tint(EMBER if large else WINE), ease(0.35, 0.9, out + 1.3 * (spots - 0.5)) * (0.75 if large else 0.3))
        color = mixed(color, tint(UMBER), (0.1 + 0.4 * (seed * 7.3 % 1)) * (not large))
        color = mixed(color, color * 0.72, ease(0.4, 0.3, ray) * ease(0.15, 0.5, out) * 0.55)
        color = mixed(color, tint(BLUSH), ease(0.7, 0.8, ray) * ease(0.6, 0.95, out) * (0.3 if large else 0.15))
        color = mixed(color, tint(WINE), ease(0.84, 0.96, out + 0.06 * (ray - 0.5)) * 0.4)
        if large:
            wart = warted(spot[:, 0], spot[:, 1], under)
            color = mixed(color, color * 0.55, ease(-0.16, 0.02, wart) * 0.7)
            color = mixed(color, mixed('#8c6049', '#bd9674', 1.5 * wart + 1.3 * (spots - 0.35)), ease(0.03, 0.09, wart) * ease(0.24, 0.36, fuzz(np.stack([spot[:, 0] * 34, spot[:, 1] * 34], 1), 44) + 1.2 * wart))
        blade = gilled(turn, GILLS if large else 15)
        below = mixed(GILL, MILK, ease(0.15, 0.75, blade) * 0.85 + 0.15 * ease(0.4, 1, out))
        below = mixed(below, tint(FLESH if large else GILL), ease(0.55, 0.25, out) * 0.5)
        below = mixed(below, tint(BLUSH), ease(0.9, 0.96, out) * 0.9)
        return mixed(color, below, under)
    return paint


def mushroom(at, way, tall, wide, seed):
    at, way = np.asarray(at, float), unit(np.asarray(way, float))
    pitch, yaw = np.arccos(np.clip(way[2], -1, 1)), np.arctan2(way[0], -way[1])
    frame = Frame(at + way * tall, pitch=pitch, yaw=yaw, size=wide)
    wave = lambda turn: 0.06 * np.sin(2 * turn + seed) + 0.04 * np.sin(3 * turn + seed * 2.3)
    top = [(0.06, 0.66), (0.25, 0.63), (0.5, 0.52), (0.74, 0.33), (0.92, 0.08), (1.0, -0.17), (0.97, -0.28)]
    low = [(0.86, -0.25), (0.6, -0.08), (0.3, -0.02)]
    mesh, (spot, under) = turned(frame, top, low, 30, wave)
    lean = np.cross(way, (0.3, 0.7, 0.1)) * 0.12 * tall
    stalk = skin(Tube([(*(at - way * 0.07), wide * 0.42), (*(at + way * tall * 0.3 + lean), wide * 0.34), (*(at + way * tall * 0.7 + lean), wide * 0.3), (*(at + way * (tall + wide * 0.15)), wide * 0.32)], 9), 12)
    size = len(stalk.vertices)
    share = np.concatenate([np.linspace(0, 1, 9).repeat(12), [0, 1]])
    return (mesh, spot, under, np.full(len(spot), seed % 1)), (stalk, share, np.full(size, seed % 1))


def clusters():
    groups = (
        (0.335, 0.45, 0.13, ((0.0, 0.0, 1), (0.02, -0.75, 0.8), (-0.012, -1.15, 0.6))),
        (0.41, 0.35, 0.2, ((0.0, 0.0, 1), (0.03, 0.5, 0.62), (-0.022, -0.42, 0.55), (0.032, -0.3, 0.46))),
        (0.485, -0.38, 0.185, ((0.0, 0.0, 1), (-0.026, 0.42, 0.66), (0.027, 0.36, 0.52), (0.012, -0.5, 0.56))),
        (0.575, 0.3, 0.18, ((0.0, 0.0, 1), (-0.02, -0.56, 0.72), (0.03, -0.22, 0.58), (0.01, 0.58, 0.5))),
        (0.665, -0.25, 0.135, ((0.0, 0.0, 1), (0.02, 0.72, 0.72), (-0.024, 0.45, 0.55))),
        (0.755, 0.2, 0.105, ((0.0, 0.0, 1), (0.018, -0.85, 0.7), (-0.022, -0.4, 0.55))),
        (0.84, -0.2, 0.078, ((0.0, 0.0, 1), (0.018, 0.9, 0.7))),
    )
    made, seed = [], 0.37
    for row, turn, size, members in groups:
        for step, aside, share in members:
            u, angle = np.array([row + step]), BACK + turn + aside
            out, ahead = BODY.out(u, angle)[0], BODY.ahead(u)[0]
            wide = size * share ** 0.9
            made.append(mushroom(BODY.at(u, angle)[0], out * 0.75 + np.array((0, 0, 0.55)) + ahead * 0.2, wide * (0.72 + 0.3 * (1 - share)), wide * 0.74, seed * 7))
            seed += 0.618
    for at, way, size in (((0.16, -0.46, 1.22), (1, 0.3, 0.6), 0.1), ((-0.15, -0.45, 1.25), (-0.9, 0.3, 0.6), 0.11), ((-0.19, -0.55, 1.16), (-1, 0, 0.5), 0.075)):
        made.append(mushroom(at, way, size * 0.8, size, seed * 7))
        seed += 0.618
    caps, stalks = ([one[k] for one in made] for k in (0, 1))
    return [(together(*(part[0] for part in parts)), tuple(np.concatenate(values) for values in list(zip(*parts))[1:])) for parts in (caps, stalks)]


def stalked(place, normal, share, seed):
    color = mixed(FLESH, MILK, 0.2 + 0.7 * share + 0.6 * (clouded(place * 9, 4) - 0.5))
    color = mixed(color, color * 0.78, ease(0.42, 0.32, fuzz(place * (60, 60, 14), 7)) * 0.6)
    return mixed(color, tint(UMBER), ease(0.5, 0.15, share) * 0.75)


def lips(y):
    return -0.072 + 0.01 * np.sin((y + 0.12) * 17) + 0.05 * ease(-0.12, 0.06, y) - 0.016 * ease(-0.33, -0.42, y)


def snubbed(y):
    return y - 0.16 * np.maximum(-0.16 - y, 0)


def skull(P):
    Q = np.stack([np.abs(P[0]), snubbed(P[1]), P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.035), (0.178, 0.24, 0.142)),
        limb(Q, (0, -0.08, 0.012), (0, -0.33, -0.022), 0.138, 0.096),
        ball(Q, (0, -0.37, -0.02), (0.1, 0.088, 0.066)),
        ball(Q, (0.128, 0.06, -0.05), (0.086, 0.15, 0.1)))
    jaw = blend(0.03, limb(Q, (0.13, 0.08, -0.12), (0.05, -0.32, -0.118), 0.068, 0.044), limb(Q, (0, 0.05, -0.125), (0, -0.335, -0.116), 0.085, 0.05))
    head = blend(0.01, head, jaw)
    head = blend(0.016, head,
        limb(Q, (0.04, -0.31, 0.055), (0.078, -0.2, 0.094), 0.018, 0.026), limb(Q, (0.078, -0.2, 0.094), (0.15, -0.06, 0.142), 0.028, 0.038), limb(Q, (0.15, -0.06, 0.142), (0.235, 0.14, 0.175), 0.038, 0.012),
        limb(Q, (0.08, -0.3, -0.03), (0.175, -0.03, -0.03), 0.018, 0.034), limb(Q, (0.175, -0.03, -0.03), (0.27, 0.19, -0.035), 0.036, 0.009),
        limb(Q, (0.14, 0.08, -0.13), (0.205, 0.26, -0.18), 0.045, 0.009),
        ball(Q, (0.056, -0.41, 0.022), (0.032, 0.044, 0.026)))
    head = carve(0.012, head, ball(Q, (0.188, -0.125, 0.06), (0.05, 0.075, 0.036)))
    lids = blend(0.01,
        limb(Q, (0.122, -0.2, 0.056), (0.148, -0.155, 0.09), 0.012, 0.015), limb(Q, (0.148, -0.155, 0.09), (0.163, -0.085, 0.098), 0.015, 0.016), limb(Q, (0.163, -0.085, 0.098), (0.182, -0.03, 0.062), 0.016, 0.011),
        limb(Q, (0.122, -0.2, 0.054), (0.166, -0.13, 0.024), 0.011, 0.014), limb(Q, (0.166, -0.13, 0.024), (0.184, -0.03, 0.056), 0.014, 0.011))
    head = blend(0.006, head, lids)
    head = carve(0.008, head, ball(Q, (0.072, -0.445, 0.02), (0.014, 0.028, 0.012)))
    return carve(0.007, head, np.maximum(np.abs(Q[2] - lips(Q[1])) - 0.0032, np.maximum(Q[1] - 0.03, 0.06 - np.hypot(Q[0], np.minimum(Q[1] + 0.32, 0)))))


def scored(place):
    return cracks((place + lengthwise(place * 1.5) * 0.4) * (14, 8.5, 14), 4)[1]


def brow(place, normal):
    return 0.008 * ease(0.03, 0.2, scored(place)) * ease(0.0, 0.05, place[:, 2]) * ease(0.9, 1.4, np.sqrt(((np.abs(place[:, 0]) - 0.17) / 0.07) ** 2 + ((place[:, 1] + 0.12) / 0.11) ** 2 + ((place[:, 2] - 0.048) / 0.06) ** 2))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), snubbed(place[:, 1]), place[:, 2]
    spots = clouded(place * 6, 9)
    rim, line = scored(place), fuzz((place + lengthwise(place) * 0.6) * (64, 9, 64), 5)
    color = mixed(BARK, BEIGE, 0.55 + 0.9 * (spots - 0.5) - 0.3 * normal[:, 2])
    color = mixed(color, tint(UMBER), ease(0.03, 0.17, z + 0.08 * (spots - 0.5)) * ease(-0.3, -0.05, y) * 0.55)
    color = mixed(color, tint(UMBER), ease(-0.28, -0.44, y + 0.08 * (spots - 0.5)) * ease(-0.09, -0.04, z) * 0.6)
    color = mixed(color, color * 0.74, ease(0.34, 0.27, line) * 0.5)
    top = ease(-0.045, 0.0, z + 0.03 * (spots - 0.5))
    color = mixed(color, tint(CREAM), ease(0.1, 0.16, rim) * ease(0.32, 0.2, rim) * top * 0.25)
    color = mixed(color, tint(GROOVE), ease(0.085, 0.035, rim) * top * 0.6)
    color = mixed(color, mixed(BEIGE, CREAM, 0.2 + spots), ease(-0.07, -0.1, z + 0.02 * (spots - 0.5)) * 0.85)
    socket = np.sqrt(((x - 0.17) / 0.06) ** 2 + ((y + 0.118) / 0.088) ** 2 + ((z - 0.06) / 0.042) ** 2)
    color = mixed(color, tint('#3a2820'), ease(1.55, 1.0, socket) * 0.6)
    color = mixed(color, tint('#120c0a'), ease(1.05, 0.8, socket) * 0.92)
    color = mixed(color, tint('#1d1310'), ease(0.013, 0.006, np.abs(z - lips(y))) * ease(0.02, -0.06, y) * 0.85)
    return mixed(color, tint('#150d0b'), ease(1.5, 0.95, np.sqrt(((x - 0.072) / 0.016) ** 2 + ((y + 0.445) / 0.032) ** 2 + ((z - 0.02) / 0.013) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.122) / 0.046, (place[:, 2] - 0.06) / 0.03
    away = np.hypot(y, z)
    color = mixed('#b9893f', '#4c2c16', ease(0.25, 0.95, away))
    color = mixed(color, tint('#0b0705'), np.maximum(ease(0.5, 0.42, np.hypot(y * 1.25, z * 0.85)), ease(0.78, 0.98, away)))
    return mixed(color, tint('#fff6e2'), ease(0.19, 0.13, np.hypot(y + 0.3, (z - 0.38) * 0.75)))


def leaf(root, way, top, long, half, cup=0.5):
    way = unit(np.asarray(way, float))
    side = unit(np.cross(way, np.asarray(top, float)))
    up = np.cross(side, way)
    t, x = np.linspace(0, 1, 12)[:, None], np.linspace(-1, 1, 9)
    broad = half * np.maximum((0.5 + 0.5 * ease(0, 0.35, t)) * (1 - ease(0.35, 1.05, t)), 0.04)
    rows = np.asarray(root) + way * (t * long)[..., None] + side * (broad * x)[..., None] + up * (cup * broad * x**2 - 0.12 * long * t**2)[..., None]
    return sheet(rows, 0.034), (np.tile(t.ravel().repeat(9), 2), np.tile(x, 24), np.repeat([1.0, 0.0], 108))


def ear(place, normal, along, across, above):
    line = fuzz(np.stack([across * 9, along * 2, along * 0], 1), 3)
    color = mixed(UMBER, BARK, 0.2 + 0.9 * along + 0.5 * (line - 0.5))
    inner = mixed(mixed('#7c4a3b', BLUSH, 0.2 + 0.6 * along), tint(GROOVE), ease(0.4, 0.05, along) * 0.7)
    inner = mixed(inner, color, ease(0.5, 0.8, np.abs(across)))
    return mixed(mixed(color, inner, above), tint(BEIGE), ease(0.8, 0.97, np.abs(across)) * 0.6)


def prong(place, normal, share):
    line = fuzz(place * (50, 12, 50), 5)
    ring = np.abs((share * 15 + 0.5 * fuzz(place * 13, 2)) % 1 - 0.5) * 2
    color = mixed(mixed(PEAT, HORN, ease(0.02, 0.45, share + 0.15 * (line - 0.5))), tint(IVORY), ease(0.45, 0.95, share + 0.15 * (line - 0.5)) * 0.85)
    color = mixed(color, color * 0.68, ease(0.42, 0.3, line) * 0.5)
    return mixed(color, color * 0.5, ease(0.62, 0.9, ring) * ease(0.85, 0.6, share) * 0.8)


def horns():
    tube = Tube([(0.125, -0.985, 1.43, 0.055), (0.235, -0.93, 1.505, 0.052), (0.4, -0.81, 1.515, 0.044), (0.535, -0.61, 1.465, 0.036), (0.61, -0.38, 1.44, 0.027), (0.64, -0.17, 1.54, 0.014)], 72)
    tube.radius = tube.radius * (1 + 0.1 * np.sin(np.linspace(0, 15 * TAU, 72)) * np.linspace(1, 0, 72))
    share = np.concatenate([np.linspace(0, 1, 72).repeat(12), [0, 1]])
    return pair(skin(tube, 12)), (np.tile(share, 2),)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(PEAT, HORN, ease(0.2, 0.85, share + 0.3 * (line - 0.5)) * 0.7), tint(IVORY), ease(0.75, 1.0, share) * 0.4)


def build():
    dragon = Sculpt()
    local = lambda paint: lambda place, normal, *traits: paint(HEAD.local(place), normal @ HEAD.turn, *traits)
    dragon.add('body', voxels(flesh, (-0.8, -1.25, -0.02), (1.05, 1.65, 1.95), 0.0125), hide, relief, wear=0.22)
    skulls = HEAD.moved(voxels(skull, (-0.36, -0.55, -0.32), (0.36, 0.38, 0.34), 0.0075))
    dragon.add('head', skulls, local(face), lambda place, normal: HEAD.size * brow(HEAD.local(place), normal @ HEAD.turn), wear=0.4)
    eye = pair(voxels(lambda P: ball(P, (0.143, -0.122, 0.058), (0.046, 0.057, 0.036)), (0.06, -0.25, -0.04), (0.24, 0.0, 0.13), 0.004))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    mesh, traits = leaf((0.17, 0.07, 0.045), (0.85, 0.75, 0.12), (0.25, -0.7, 0.6), 0.27, 0.085)
    dragon.add('ears', HEAD.moved(pair(mesh)), ear, None, tuple(np.tile(v, 2) for v in traits), 0.3)
    mesh, traits = horns()
    dragon.add('horns', mesh, prong, None, traits, 0.4)

    stem = Tube([(*at, wide) for at, wide in zip(STEM, (0.19, 0.215, 0.26, 0.32))], 24)
    dragon.add('stem', skin(stem, 28), petiole, None, (np.concatenate([np.linspace(0, 1, 24).repeat(28), [0, 1]]),), 0.3)
    mesh, (spot, under) = turned(CAP, DOME, GILLED, 264, rim, GILLS, 0.012, curled, 6)
    dragon.add('cap', mesh, toadstool(True), lambda place, normal: 0.02 * ease(0, 0.3, warted(spot[:, 0], spot[:, 1], under)), (spot, under, np.zeros(len(spot))), 0.35)
    (caps, seen), (stalks, grown) = clusters()
    dragon.add('small caps', caps, toadstool(False), None, seen, 0.12)
    dragon.add('stalks', stalks, stalked, None, grown, 0.3)

    tips = np.array([tip for side, y in FORE + HIND for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.02, 0.01), np.tile((0, -1, 0.1), (12, 1)), 0.155, 0.036, 0.35, 0, 0.95), claw, None, (strands(12)[1], fibres(12)), 0.4)
    return dragon
