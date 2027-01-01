import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, limb, locks, pair, rounded, shaped, skin, together, unit, voxels

HEAD = Frame((0, -1.02, 1.3), pitch=0.2, size=1.1)
CAP = Frame((0, -0.34, 1.72), pitch=0.26, size=0.99)
BODY = Tube([
    (0, -0.96, 1.29, 0.13), (0, -0.78, 1.33, 0.19), (0, -0.62, 1.22, 0.23), (0, -0.55, 1.02, 0.29), (0, -0.44, 0.8, 0.365), (0, -0.14, 0.74, 0.385),
    (0, 0.2, 0.74, 0.35), (0, 0.5, 0.71, 0.345), (0.02, 0.8, 0.58, 0.27), (0.1, 1.06, 0.42, 0.2), (0.26, 1.28, 0.3, 0.15), (0.5, 1.4, 0.23, 0.105), (0.74, 1.34, 0.25, 0.064), (0.92, 1.14, 0.36, 0.034), (0.96, 0.96, 0.5, 0.012),
], 220)
BACK = -np.pi / 2
FORE = ((1, -0.6), (-1, -0.42))
HIND = ((1, 0.46), (-1, 0.64))
OUT = 0.45


def toes(side, y):
    return [np.array((side * (OUT + 0.03 + shift), y - reach, 0.045)) for shift, reach in ((-0.12, 0.17), (-0.005, 0.225), (0.115, 0.18))]


def paw(P, side, y):
    base = (side * (OUT + 0.01), y, 0.1)
    knuckles = [(side * (OUT + 0.02 + shift), y - reach, 0.09) for shift, reach in ((-0.08, 0.08), (0.0, 0.11), (0.08, 0.085))]
    return blend(0.02, ball(P, base, (0.125, 0.135, 0.1)), *(limb(P, base, knob, 0.068, 0.062) for knob in knuckles), *(limb(P, knob, tip, 0.06, 0.042) for knob, tip in zip(knuckles, toes(side, y))))


def legs(P):
    parts = []
    for side, y in FORE:
        hip, elbow, wrist = (side * 0.27, -0.4, 0.8), (side * 0.46, y + 0.24, 0.5), (side * OUT, y + 0.05, 0.2)
        parts.append(blend(0.05, ball(P, hip, (0.19, 0.25, 0.27)), limb(P, hip, elbow, 0.19, 0.155), limb(P, elbow, wrist, 0.16, 0.115), paw(P, side, y)))
    for side, y in HIND:
        hip, knee, hock = (side * 0.23, 0.5, 0.66), (side * 0.46, y - 0.13, 0.45), (side * OUT, y + 0.14, 0.24)
        parts.append(blend(0.05, ball(P, hip, (0.22, 0.29, 0.27)), limb(P, hip, knee, 0.22, 0.155), limb(P, knee, hock, 0.155, 0.1), limb(P, hock, (side * OUT, y + 0.02, 0.11), 0.1, 0.105), paw(P, side, y)))
    return blend(0.035, *parts)


def flesh(P):
    return blend(0.07, BODY.field(P), legs(P), limb(P, (0, -0.72, 1.34), (0, -0.38, 1.72), 0.18, 0.15))


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.05,
        ball(Q, (0, 0.05, 0.04), (0.19, 0.24, 0.15)),
        limb(Q, (0, -0.08, 0.02), (0, -0.33, -0.02), 0.145, 0.1),
        ball(Q, (0, -0.37, -0.01), (0.105, 0.085, 0.07)),
        ball(Q, (0.13, 0.05, -0.06), (0.09, 0.15, 0.1)))
    jaw = blend(0.03, limb(Q, (0.13, 0.08, -0.13), (0.05, -0.31, -0.115), 0.068, 0.046), limb(Q, (0, 0.05, -0.13), (0, -0.33, -0.115), 0.085, 0.05))
    head = blend(0.012, head, jaw)
    head = blend(0.02, head,
        limb(Q, (0.05, -0.29, 0.07), (0.1, -0.2, 0.1), 0.018, 0.03), limb(Q, (0.1, -0.2, 0.1), (0.19, -0.02, 0.15), 0.036, 0.046), limb(Q, (0.19, -0.02, 0.15), (0.27, 0.17, 0.2), 0.042, 0.008),
        limb(Q, (0.09, -0.3, -0.035), (0.18, 0.0, -0.03), 0.02, 0.036), limb(Q, (0.18, 0.0, -0.03), (0.29, 0.2, -0.02), 0.04, 0.008),
        limb(Q, (0.14, 0.08, -0.14), (0.21, 0.26, -0.2), 0.045, 0.008),
        ball(Q, (0.055, -0.405, 0.035), (0.034, 0.045, 0.028)),
        limb(Q, (0, -0.4, 0.04), (0, -0.34, 0.14), 0.03, 0.008),
        limb(Q, (0.03, -0.32, -0.14), (0.045, -0.27, -0.24), 0.026, 0.008), limb(Q, (0.075, -0.17, -0.16), (0.1, -0.08, -0.25), 0.028, 0.008))
    head = carve(0.014, head, ball(Q, (0.19, -0.12, 0.055), (0.055, 0.075, 0.033)))
    head = carve(0.008, head, ball(Q, (0.07, -0.44, 0.03), (0.014, 0.026, 0.012)))
    return carve(0.008, head, blend(0.01, limb(Q, (0.19, 0.0, -0.1), (0.1, -0.33, -0.075), 0.011, 0.01), limb(Q, (0.1, -0.33, -0.075), (0, -0.5, -0.07), 0.01, 0.01)))


def turned(frame, profile, sides, wave, gills):
    turn = np.arange(sides) * TAU / sides
    radius, height, under = np.asarray(profile, float).T
    far = radius[:, None] * (1 + wave(turn) * (radius[:, None] / radius.max()) ** 2)
    ridge = under[:, None] * np.abs(((turn * gills + 1.6 * np.sin(3 * turn) + np.sin(7 * turn)) / TAU) % 1 * 2 - 1)
    droop = 0.35 * wave(turn * 1.0 + 1.3) * radius.max() * (radius[:, None] / radius.max()) ** 3
    rings = np.stack([far * np.cos(turn), far * np.sin(turn), height[:, None] + ridge + droop], -1)
    return frame.moved(shaped('cap', *rounded(rings[::-1])))


def bonnet():
    def wave(turn):
        split = sum(deep * np.exp(-(((turn - at + np.pi) % TAU - np.pi) / 0.07) ** 2) for at, deep in ((0.5, 0.09), (3.5, 0.11)))
        return 0.035 * np.sin(3 * turn + 0.6) + 0.025 * np.sin(5 * turn + 2.0) + 0.01 * np.sin(13 * turn) - split
    top = [(0.03, 0.42, 0), (0.08, 0.405, 0), (0.13, 0.36, 0), (0.18, 0.31, 0), (0.25, 0.265, 0.004), (0.34, 0.215, 0.008), (0.42, 0.16, 0.016), (0.5, 0.085, 0.024), (0.565, 0.0, 0.029), (0.605, -0.075, 0.028), (0.62, -0.125, 0.018), (0.6, -0.15, 0), (0.575, -0.14, 0)]
    low = [(0.54, -0.07, 0.03), (0.46, -0.03, 0.05), (0.36, 0.0, 0.055), (0.25, 0.01, 0.05), (0.14, 0.02, 0.02)]
    return turned(CAP, top + low, 192, wave, 32)


def mushroom(at, way, tall, wide, seed):
    way = unit(np.asarray(way, float))
    pitch, yaw = np.arccos(np.clip(way[2], -1, 1)), np.arctan2(way[0], -way[1])
    frame = Frame(np.asarray(at) + way * tall, pitch=pitch, yaw=yaw, size=wide)
    wave = lambda turn: 0.05 * np.sin(2 * turn + seed) + 0.04 * np.sin(3 * turn + seed * 2.3)
    top = [(0.05, 0.76, 0), (0.2, 0.69, 0), (0.42, 0.5, 0), (0.66, 0.28, 0), (0.88, 0.02, 0), (1.0, -0.22, 0), (0.95, -0.3, 0), (0.8, -0.18, 0), (0.45, -0.05, 0), (0.2, -0.04, 0)]
    stalk = skin(Tube([(*(np.asarray(at) - way * 0.06), wide * 0.48), (*(np.asarray(at) + way * tall * 0.6), wide * 0.36), (*(np.asarray(at) + way * (tall + wide * 0.2)), wide * 0.34)], 8), 12)
    return together(turned(frame, top, 28, wave, 0), stalk)


def clusters():
    made = []
    for k, (row, size) in enumerate(((0.33, 0.22), (0.43, 0.21), (0.53, 0.185), (0.625, 0.15), (0.71, 0.115), (0.79, 0.085))):
        for turn, step, share in ((0.12, 0, 1), (-0.62, 0.03, 0.68), (0.72, 0.022, 0.6)):
            turn = turn if k % 2 else -turn
            at, out, ahead = BODY.at(row + step, BACK + turn)[0], BODY.out(row + step, BACK + turn)[0], BODY.ahead(np.array([row + step]))[0]
            made.append(mushroom(at, out + ahead * 0.6, size * (0.4 + 0.5 * share), size * share, k * 1.7 + turn))
    for at, way, size in (((0.14, -0.5, 1.5), (0.9, 0.1, 0.6), 0.2), ((0.15, -0.4, 1.36), (1, 0.3, 0.35), 0.14), ((-0.14, -0.42, 1.46), (-0.9, 0.35, 0.5), 0.22), ((-0.13, -0.58, 1.4), (-1, -0.1, 0.45), 0.13)):
        made.append(mushroom(at, way, size * 0.7, size, size * 20))
    return together(*made)


def build():
    grey = lambda place, normal: np.full_like(place, 0.6)
    dark = lambda place, normal: np.full_like(place, 0.06)
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-0.8, -1.25, -0.02), (1.0, 1.65, 1.95), 0.015), grey)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.36, -0.55, -0.32), (0.36, 0.38, 0.34), 0.0085)), grey)
    dragon.add('eyes', HEAD.moved(pair(voxels(lambda P: ball(P, (0.158, -0.12, 0.053), (0.044, 0.055, 0.025)), (0.08, -0.25, -0.03), (0.24, 0.0, 0.12), 0.005))), dark)
    horns = skin(Tube([(0.12, 0.0, 0.12, 0.062), (0.23, 0.06, 0.2, 0.06), (0.37, 0.13, 0.23, 0.05), (0.47, 0.17, 0.28, 0.036), (0.53, 0.18, 0.36, 0.02), (0.54, 0.16, 0.44, 0.006)], 36), 12)
    dragon.add('horns', HEAD.moved(pair(horns)), grey)
    dragon.add('cap', bonnet(), grey)
    dragon.add('clusters', clusters(), grey)
    tips = np.array([tip for side, y in FORE + HIND for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.015, 0.008), np.tile((0, -1, 0.1), (12, 1)), 0.14, 0.035, 0.35, 0, 0.95), grey)
    return dragon
