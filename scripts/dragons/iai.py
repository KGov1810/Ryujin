import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, rounded, shaped, sheet, skin, spline, strands, tint, together, twin, unit, voxels

ABYSS, COLD, SLATE, FOG, EDGE = '#1a1f29', '#414c5b', '#6d7681', '#a8a49d', '#d2d6d6'
ASH, STONE, CHALK = '#6d655f', '#a1978b', '#cbc0b0'
BLOOD, CRIMSON, FADED = '#27070a', '#62161b', '#8c3a34'
STUBBLE, STRAW, WHEAT, BLEACHED = '#4a3d2a', '#8e7b54', '#baa478', '#dccfa9'
LACQUER, GLOSS, IRON, BRASS, SHINE, STEEL = '#121217', '#3b3e4b', '#2f3037', '#6f552b', '#b0925a', '#ccd5d9'
HEMP, RAYSKIN, PITCH = '#cdbd95', '#e0d6bd', '#0d0e13'

HEAD = Frame((0, -1.47, 1.4), pitch=0.2, size=1.0)
HAT = Frame((0.05, -0.3, 1.435), pitch=-0.3, roll=0.2)
BRIM, CONE, WEAVE = 0.55, 0.27, 0.052
BACK, FRONT = -np.pi / 2, np.pi / 2
PLATE = 0.088


def even(points, count, side=(1, 0, 0), flat=1.0):
    line = spline(points, 3000)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    goal = np.linspace(0, far[-1], count)
    return Tube(np.stack([np.interp(goal, far, line[:, k]) for k in range(4)], 1), count, side, flat)


BODY = even([
    (0, -1.42, 1.41, 0.11), (0, -1.27, 1.47, 0.125), (0, -1.1, 1.44, 0.13), (0, -0.95, 1.31, 0.145), (0, -0.8, 1.13, 0.185), (0, -0.62, 0.95, 0.27), (0, -0.34, 0.92, 0.3),
    (0, -0.06, 1.01, 0.235), (0, 0.2, 1.1, 0.175), (0, 0.46, 1.16, 0.18), (0, 0.7, 1.16, 0.16), (0, 0.92, 1.1, 0.125), (-0.03, 1.16, 1.03, 0.1),
    (-0.1, 1.4, 1.06, 0.086), (-0.16, 1.58, 1.24, 0.074), (-0.15, 1.62, 1.48, 0.063), (-0.07, 1.57, 1.7, 0.052), (0.0, 1.57, 1.9, 0.04), (0.02, 1.64, 2.06, 0.026),
], 320)


def rowof(*place):
    return float(BODY.where(np.array([place], float))[0][0])


NAPE, THROAT, CHEST, WAIST, RUMP = rowof(0, -1.27, 1.47), rowof(0, -0.95, 1.31), rowof(0, -0.62, 0.95), rowof(0, 0.21, 1.1), rowof(0, 0.66, 1.16)
PLANTED = (-1, -0.98)
HIND = ((1, 0.42), (-1, 0.72))
OUT = 0.36
HILT, GUARD, MOUTH, END = (np.array(v) for v in ((0.56, -1.42, 0.97), (0.475, -0.83, 1.02), (0.462, -0.735, 1.032), (0.315, 0.82, 1.24)))
BOW = np.array((-0.065, 0, 0.065))
WRIST = np.array((0.53, -0.86, 0.92))
GRIP = [((0.53, -0.95, 1.07), (0.605, -0.97, 0.98), (0.57, -0.97, 0.895)), ((0.535, -1.04, 1.07), (0.62, -1.07, 0.98), (0.58, -1.07, 0.895)), ((0.54, -1.12, 1.06), (0.62, -1.16, 0.98), (0.585, -1.16, 0.895)), ((0.5, -0.94, 1.055), (0.425, -0.99, 0.99), (0.445, -1.0, 0.91))]


def sheathed(t):
    t = np.asarray(t, float)[..., None]
    return MOUTH + (END - MOUTH) * t + BOW * 4 * t * (1 - t)


LIMBS = [
    even([(-0.2, -0.46, 1.16, 0.17), (-0.27, -0.46, 0.92, 0.17), (-0.35, -0.54, 0.71, 0.13), (-0.37, -0.57, 0.57, 0.11), (-0.365, -0.72, 0.39, 0.1), (-0.36, -0.87, 0.21, 0.08), (-0.36, -0.98, 0.1, 0.09)], 70),
    even([(0.2, -0.46, 1.16, 0.17), (0.27, -0.45, 0.91, 0.17), (0.42, -0.39, 0.74, 0.13), (0.52, -0.36, 0.64, 0.11), (0.53, -0.58, 0.76, 0.1), (0.53, -0.86, 0.92, 0.08), (0.53, -0.99, 1.03, 0.075), (0.54, -1.25, 1.04, 0.075)], 80),
] + [even([(side * 0.14, 0.62, 1.2, 0.2), (side * 0.24, 0.47, 0.98, 0.21), (side * 0.33, (y + 0.24) / 2, 0.8, 0.17), (side * 0.37, y - 0.19, 0.64, 0.12), (side * 0.365, y + 0.05, 0.5, 0.1), (side * OUT, y + 0.25, 0.36, 0.08), (side * OUT, y + 0.08, 0.12, 0.08), (side * OUT, y - 0.03, 0.09, 0.08)], 80) for side, y in HIND]


def scaled(tube, around, stretch):
    rows = np.cumsum(tube.length / (tube.count - 1) / (np.maximum(tube.radius, 0.05) * TAU / around * stretch * 0.5))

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


SCALES = scaled(BODY, 18, 1.5)
GRAIN = [scaled(leg, 11, 1.4) for leg in LIMBS]


def toes(side, y):
    return [np.array((side * (OUT + shift), y - reach, 0.045)) for shift, reach in ((-0.125, 0.185), (0.0, 0.26), (0.125, 0.195))]


def paw(P, side, y):
    base = (side * OUT, y, 0.09)
    fingers = []
    for tip, (shift, reach) in zip(toes(side, y), ((-0.085, 0.085), (0.0, 0.135), (0.085, 0.095))):
        knob = (side * (OUT + shift), y - reach, 0.1)
        fingers.append(blend(0.01, limb(P, base, knob, 0.056, 0.05), ball(P, knob, (0.052, 0.06, 0.054)), limb(P, knob, tip, 0.046, 0.036), ball(P, tip, (0.042, 0.052, 0.042))))
    return blend(0.007, ball(P, base, (0.102, 0.12, 0.084)), limb(P, base, (side * OUT, y + 0.12, 0.06), 0.056, 0.042), *fingers)


def legs(P):
    side, y = PLANTED
    elbow, wrist = (side * 0.375, y + 0.42, 0.58), (side * OUT, y + 0.1, 0.21)
    parts = [blend(0.016,
        blend(0.03, ball(P, (side * 0.23, -0.5, 1.0), (0.155, 0.2, 0.27)), ball(P, (side * 0.15, -0.38, 1.13), (0.1, 0.2, 0.12))),
        limb(P, (side * 0.27, -0.47, 0.92), elbow, 0.15, 0.1), ball(P, (side * 0.31, -0.42, 0.78), (0.1, 0.13, 0.18)), ball(P, (side * 0.38, y + 0.49, 0.58), (0.058, 0.075, 0.07)),
        limb(P, elbow, wrist, 0.1, 0.07), ball(P, (side * 0.415, y + 0.31, 0.46), (0.078, 0.115, 0.155)), ball(P, (side * 0.335, y + 0.34, 0.44), (0.074, 0.1, 0.14)),
        ball(P, (side * OUT, y + 0.09, 0.2), (0.086, 0.08, 0.06)), limb(P, wrist, (side * OUT, y, 0.1), 0.068, 0.08), paw(P, side, y))]
    elbow = (0.52, -0.35, 0.64)
    hand = blend(0.012, ball(P, (0.53, -0.99, 1.035), (0.078, 0.14, 0.07)), limb(P, WRIST, (0.53, -0.96, 1.03), 0.076, 0.072), *(blend(0.005, limb(P, a, b, 0.044, 0.036), ball(P, a, 0.05), ball(P, b, 0.046), limb(P, b, c, 0.036, 0.033)) for a, b, c in GRIP))
    parts.append(blend(0.016,
        blend(0.03, ball(P, (0.22, -0.48, 0.99), (0.15, 0.2, 0.27)), ball(P, (0.15, -0.38, 1.13), (0.1, 0.2, 0.12))),
        limb(P, (0.26, -0.45, 0.92), elbow, 0.15, 0.1), ball(P, (0.4, -0.37, 0.8), (0.115, 0.125, 0.14)), ball(P, (0.53, -0.29, 0.63), (0.062, 0.07, 0.066)),
        limb(P, elbow, WRIST, 0.1, 0.07), ball(P, (0.555, -0.5, 0.69), (0.08, 0.155, 0.095)), ball(P, (0.49, -0.52, 0.75), (0.075, 0.14, 0.085)), ball(P, WRIST, (0.082, 0.075, 0.076)), hand))
    for side, y in HIND:
        knee, hock = (side * 0.375, y - 0.23, 0.65), (side * OUT, y + 0.27, 0.37)
        parts.append(blend(0.016,
            blend(0.03, ball(P, (side * 0.18, 0.5, 1.02), (0.165, 0.28, 0.27)), limb(P, (side * 0.23, 0.46, 0.97), knee, 0.19, 0.105)),
            ball(P, (side * 0.31, y * 0.6 + 0.14, 0.83), (0.135, 0.21, 0.2)), ball(P, (side * 0.385, y - 0.24, 0.66), (0.09, 0.085, 0.09)),
            limb(P, knee, hock, 0.1, 0.064), ball(P, (side * 0.385, y + 0.0, 0.57), (0.095, 0.15, 0.115)), ball(P, (side * OUT, y + 0.305, 0.385), (0.062, 0.07, 0.074)),
            limb(P, hock, (side * OUT, y + 0.04, 0.11), 0.068, 0.076), ball(P, (side * OUT, y + 0.08, 0.18), (0.08, 0.078, 0.06)), paw(P, side, y)))
    return blend(0.02, *parts)


def trunk(P):
    Q = twin(P)
    return blend(0.045, BODY.field(P), ball(Q, (0.11, -0.74, 0.96), (0.13, 0.15, 0.2)), ball(Q, (0.12, -0.16, 1.0), (0.15, 0.32, 0.2)), limb(Q, (0.04, -1.16, 1.4), (0.14, -0.62, 1.08), 0.09, 0.12))


def flesh(P):
    return blend(0.03, trunk(P), legs(P))


def width(along):
    return np.interp(along, (0, NAPE, THROAT, CHEST, WAIST, RUMP, 1), (1.05, 1.0, 0.9, 0.72, 0.82, 0.8, 0.85))


def read(place):
    P = place.T.astype('f')
    apart = legs(P) - trunk(P)
    along, turn, _ = BODY.where(place)
    limbs = ease(0.006, -0.006, apart)
    front = np.abs((turn - FRONT + np.pi) % TAU - np.pi)
    wide = width(along)
    belly = ease(wide + 0.025, wide - 0.025, front) * (1 - limbs)
    height, seed, rim = SCALES(place)
    found = [leg.where(place) for leg in LIMBS]
    reach = np.stack([away - leg._read(leg.radius, share) for leg, (share, _, away) in zip(LIMBS, found)]).argmin(0)
    for k, grain in enumerate(GRAIN):
        mine = (reach == k) & (limbs > 0.5)
        if mine.any():
            height[mine], seed[mine], rim[mine] = grain(place[mine])
    far = np.choose(reach, [share for share, _, _ in found])
    paws = limbs * np.maximum(ease(0.2, 0.11, place[:, 2]), (reach == 1) * ease(-0.86, -0.94, place[:, 1]))
    row = along * BODY.length / PLATE + 0.5 * front**2
    seam = np.maximum(ease(0.03, 0.006, np.abs(apart)), ease(0.05, 0.02, np.abs(front - wide)) * (1 - limbs))
    return along, front, belly, limbs, height, seed, rim, seam, row - np.floor(row), np.where(belly > 0.5, 1, ease(0.006, 0.04, np.abs(apart))), far, paws


def relief(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, step, clear, far, paws = read(place)
    fine = 0.007 * height + 0.004 * ease(0.0, 0.25, rim) - 0.008 * seam
    return fine * (1 - belly) * (1 - paws) * clear + belly * ease(0.0, 0.3, width(along) - front) * 0.02 * ease(0, 0.8, step) * ease(1, 0.84, step)


def dusk(share):
    color = mixed(FOG, SLATE, ease(0.0, 0.4, share))
    color = mixed(color, tint(COLD), ease(0.4, 0.85, share))
    return mixed(color, tint(ABYSS), ease(0.85, 1.3, share) * 0.6)


def hide(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, step, clear, far, paws = read(place)
    spots = clouded(place * 1.9, 3)
    trunk_share = ease(0.75, 2.5, front) * 1.05 + 0.2 * ease(RUMP, 1.0, along)
    limb_share = np.interp(far, (0, 0.25, 0.5, 0.75, 0.9, 1), (0.85, 0.48, 0.14, 0.45, 0.9, 1.05))
    share = trunk_share + (limb_share - trunk_share) * limbs + 0.35 * (spots - 0.5)
    color = dusk(share) * (1 + 0.16 * (seed - 0.5))[:, None]
    calm = 0.45 + 0.55 * ease(0.6, 0.42, clouded(place * 1.6, 41))
    shown = (1 - paws) * clear * calm
    near, gap = cracks(place * 21, 6)
    color = mixed(color, tint(ABYSS), ease(0.13, 0.03, gap) * paws * 0.45)
    color = mixed(color, tint(FOG), ease(0.2, 0.45, gap) * paws * 0.22)
    color = mixed(color, color * 0.7, ease(0.65, 0.25, height) * shown * 0.55)
    color = mixed(color, tint(EDGE), ease(0.1, 0.19, rim) * ease(0.42, 0.24, rim) * ease(0.4, 0.9, height) * shown * 0.5)
    color = mixed(color, tint(ABYSS), ease(0.11, 0.03, rim) * shown * 0.62)
    under = mixed(ASH, STONE, 0.15 + 0.85 * step + 0.7 * (spots - 0.5))
    under = mixed(under, tint(CHALK), ease(0.62, 0.86, step) * 0.6)
    under = mixed(under, tint(SLATE), ease(-0.3, -0.05, front - width(along)) * 0.55 + ease(RUMP, 1.0, along) * 0.35)
    under = mixed(under, tint(ABYSS), ease(0.16, 0.02, step) * 0.85)
    return mixed(mixed(color, under, belly), tint(ABYSS), seam * 0.5)


def crossed(soft, *fields):
    return -blend(soft, *(-field for field in fields))


def lips(y):
    return -0.07 + 0.01 * np.sin((y + 0.46) * 12) + 0.03 * ease(-0.14, 0.03, y)


def skull(P):
    Q = twin(P)
    x, y, z = Q
    wide = np.interp(y, (-0.53, -0.44, -0.3, -0.13, 0.06), (0.036, 0.064, 0.084, 0.125, 0.155))
    top = np.interp(y, (-0.53, -0.44, -0.31, -0.16, 0.0), (0.014, 0.036, 0.054, 0.1, 0.14))
    muzzle = crossed(0.018, 0.94 * (x - wide) + 0.34 * (z + 0.045), 0.94 * (z - top) + 0.34 * x, -(z + 0.085), -0.95 * (y + 0.522) + 0.3 * (z + 0.045), y - 0.06)
    under = np.interp(y, (-0.5, -0.4, -0.1, 0.08), (-0.118, -0.14, -0.172, -0.19))
    chin = np.interp(y, (-0.5, -0.4, -0.12, 0.1), (0.032, 0.05, 0.095, 0.13))
    jaw = crossed(0.018, 0.9 * (x - chin) - 0.42 * (z + 0.085), z + 0.07, 0.95 * (under - z), -(y + 0.495), y - 0.1)
    head = blend(0.03, muzzle, ball(Q, (0, 0.06, 0.045), (0.15, 0.2, 0.125)), ball(Q, (0.1, 0.06, -0.05), (0.074, 0.14, 0.1)))
    head = blend(0.008, head, jaw)
    head = blend(0.011, head,
        limb(Q, (0.034, -0.35, 0.046), (0.1, -0.19, 0.118), 0.011, 0.028), limb(Q, (0.1, -0.19, 0.118), (0.172, -0.03, 0.142), 0.03, 0.032), limb(Q, (0.172, -0.03, 0.142), (0.275, 0.2, 0.16), 0.03, 0.005),
        limb(Q, (0.078, -0.34, -0.032), (0.152, -0.07, -0.01), 0.013, 0.032), limb(Q, (0.152, -0.07, -0.01), (0.255, 0.22, -0.05), 0.033, 0.005),
        limb(Q, (0.115, 0.04, -0.145), (0.185, 0.25, -0.215), 0.036, 0.005),
        limb(Q, (0, -0.5, 0.004), (0, -0.2, 0.098), 0.013, 0.022), ball(Q, (0.034, -0.48, -0.002), (0.028, 0.045, 0.028)))
    head = blend(0.006, head, limb(Q, (0.086, -0.26, 0.016), (0.135, -0.11, 0.032), 0.009, 0.014))
    head = carve(0.007, head, limb(Q, (0.096, -0.25, 0.042), (0.142, -0.115, 0.068), 0.018, 0.022))
    head = carve(0.005, head, limb(Q, (0.046, -0.505, -0.006), (0.074, -0.455, 0.008), 0.007, 0.004))
    return carve(0.006, head, np.maximum(np.abs(z - lips(y)) - 0.006, np.maximum(y - 0.02, 0.045 - np.hypot(x, np.minimum(y + 0.45, 0)))))


def bridge(place):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    row = (y + 0.53 + 0.8 * x) / 0.07
    return row - np.floor(row), ease(0.05, 0.035, x - 0.13 * np.clip(y + 0.4, 0, 1)) * ease(-0.47, -0.43, y) * ease(0.12, 0.05, y) * ease(0.0, 0.03, z)


def crease(place, normal):
    step, on = bridge(place)
    return 0.009 * on * ease(0, 0.8, step) * ease(1, 0.84, step)


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    near, rim = cracks(place * (23, 14, 23), 4)
    color = dusk(0.36 + 0.3 * normal[:, 2] + 0.35 * ease(-0.2, 0.15, y) + 0.45 * (spots - 0.5))
    step, on = bridge(place)
    calm = (1 - on) * ease(-0.42, -0.25, y)
    color = mixed(color, tint(ABYSS), ease(0.12, 0.02, rim) * 0.42 * calm)
    color = mixed(color, tint(EDGE), ease(0.14, 0.24, rim) * ease(0.4, 0.26, rim) * 0.22 * calm)
    color = mixed(color, mixed(COLD, SLATE, step), on * 0.6)
    color = mixed(color, tint(EDGE), ease(0.6, 0.84, step) * ease(0.97, 0.89, step) * on * 0.5)
    color = mixed(color, tint(ABYSS), np.maximum(ease(0.14, 0.03, step), ease(0.96, 1.0, step)) * on * 0.6)
    brow = np.interp(y, (-0.35, -0.19, -0.03, 0.2), (0.058, 0.136, 0.168, 0.165))
    color = mixed(color, tint(EDGE), ease(0.02, 0.006, np.abs(z - brow)) * ease(-0.34, -0.27, y) * ease(0.045, 0.07, x) * 0.7)
    cheek = np.interp(y, (-0.34, -0.07, 0.22), (-0.022, 0.016, -0.045))
    color = mixed(color, tint(EDGE), ease(0.018, 0.005, np.abs(z - cheek)) * ease(-0.3, -0.18, y) * ease(0.09, 0.12, x) * 0.5)
    color = mixed(color, mixed(ASH, STONE, 0.7 + spots - 0.5), ease(-0.09, -0.12, z) * ease(0.1, -0.05, y) * ease(-0.19, -0.165, z + 0.06 * (x > 0.05)) * 0.6)
    slant = z - 0.056 - 0.24 * (y + 0.18)
    socket = np.sqrt(((y + 0.18) / 0.08) ** 2 + (slant / 0.032) ** 2)
    color = mixed(color, tint(PITCH), ease(1.35, 0.85, socket) * ease(0.055, 0.075, x) * 0.95)
    tail = ease(1.1, 0.4, np.abs(z - 0.075 - 0.2 * (y + 0.1)) / 0.02) * ease(-0.13, -0.1, y) * ease(0.1, -0.02, y) * ease(0.08, 0.1, x)
    color = mixed(color, tint(ABYSS), tail * 0.75)
    lip, ahead = lips(y), ease(0.04, 0.0, y)
    color = mixed(color, tint(EDGE), ease(0.03, 0.02, np.abs(z - lip - 0.014)) * ease(0.008, 0.016, z - lip) * ahead * 0.45)
    color = mixed(color, tint(PITCH), ease(0.014, 0.007, np.abs(z - lip)) * ahead)
    nose = np.clip((y + 0.505) / 0.05, 0, 1)
    slit = np.sqrt((0.5 * (x - 0.046 - 0.028 * nose)) ** 2 + (z + 0.006 - 0.014 * nose) ** 2 + (0.8 * (y + 0.505 - 0.05 * nose)) ** 2)
    color = mixed(color, tint(PITCH), ease(0.012, 0.006, slit))
    cut = np.abs(y + 0.21 - 0.42 * (z - 0.04) + 0.006 * np.sin(z * 90))
    long = ease(-0.1, -0.06, z) * ease(0.22, 0.18, z) * (place[:, 0] > 0.03) * ease(1.0, 1.3, socket)
    color = mixed(color, tint(ABYSS), ease(0.024, 0.013, cut) * long * 0.6)
    return mixed(color, tint('#dcc6b8'), ease(0.014, 0.007, cut) * long * 0.9)


def gaze(place, normal):
    y = (place[:, 1] + 0.186) / 0.046
    z = (place[:, 2] - 0.054 - 0.24 * (place[:, 1] + 0.186)) / 0.02
    round = np.hypot(y, z)
    color = mixed('#dfc08a', '#7c5229', ease(0.15, 0.95, round))
    color = mixed(color, tint(PITCH), np.maximum(ease(1.0, 0.75, np.hypot((y + 0.1) * 4.8, z * 0.95)), ease(0.88, 1.15, round)))
    return mixed(color, tint('#fffaf0'), ease(1.2, 0.7, np.hypot((y + 0.3) * 4.2, (z - 0.4) * 3.2)))


def horn(place, normal, share, cos, sin):
    line = np.abs(np.sin(np.arctan2(sin, cos) * 5 + share * 5))
    grain = fuzz(np.stack([cos * 9, sin * 9, share * 5], 1), 5)
    far = share + 0.16 * (grain - 0.5)
    color = mixed(ABYSS, '#454950', ease(0.0, 0.4, far))
    color = mixed(color, tint('#8f887d'), ease(0.34, 0.66, far))
    color = mixed(color, tint('#e3dac7'), ease(0.62, 0.92, far))
    color = mixed(color, color * 0.55, ease(0.4, 0.1, line) * ease(1.0, 0.7, share) * 0.75)
    return mixed(color, color**0.8, ease(0.75, 0.95, line) * 0.5)


def spike(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 2, place[:, 1] * 3], 1), 4)
    color = mixed(ABYSS, COLD, ease(0.05, 0.4, share + 0.2 * (line - 0.5)))
    color = mixed(color, tint(FOG), ease(0.35, 0.8, share + 0.25 * (line - 0.5)))
    return mixed(color, tint(EDGE), ease(0.72, 0.98, share) * 0.8)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    color = mixed(mixed('#3b3430', '#a3967f', ease(0.08, 0.4, share + 0.15 * (line - 0.5))), tint('#ebe2cd'), ease(0.35, 0.85, share))
    return mixed(color, color * 0.8, ease(0.45, 0.25, line) * 0.4)


def wound(points, count, sides, lift, side=(1, 0, 0), flat=1.0):
    tube = even(points, count, side, flat)
    far, turn = (v.ravel() for v in np.meshgrid(np.linspace(0, tube.length, count), np.arange(sides) * TAU / sides, indexing='ij'))
    raised = lift(far, turn)
    rings = tube.at(far / tube.length, turn, raised).reshape(count, sides, 3)
    ends = np.array([0, tube.length])
    return shaped('wound', *rounded(rings)), np.stack([np.concatenate([far, ends]), np.concatenate([np.cos(turn), [1, 1]]), np.concatenate([np.sin(turn), [0, 0]]), np.concatenate([raised, [0, 0]])])


def twisted(far, turn):
    return 0.0055 * np.abs(np.cos(turn * 1.5 + far * 42)) - 0.0035


def gathered(*made):
    return together(*(mesh for mesh, _ in made)), tuple(np.concatenate([traits for _, traits in made], 1))


def rope(dark, light):
    def paint(place, normal, far, cos, sin, raised):
        ridge = np.abs(np.cos(np.arctan2(sin, cos) * 1.5 + far * 42))
        line = fuzz(np.stack([ridge * 4, far * 60, sin * 2], 1), 3)
        return mixed(mixed(dark, light, ease(0.1, 0.75, ridge)), tint(dark), ease(0.5, 0.2, line) * 0.4)
    return paint


def folded(far, turn):
    return 0.011 * np.sin(turn * 4 + 1.6 * np.sin(far * 5)) + 0.005 * np.sin(turn * 9 - far * 6)


def cloth(place, normal, far, cos, sin, raised):
    spots, fine = clouded(place * 5, 6), fuzz(np.stack([cos * 22, far * 5, sin * 22], 1), 4)
    color = mixed(BLOOD, CRIMSON, ease(-0.013, 0.006, raised) * 0.75 + 0.5 * (spots - 0.3))
    color = mixed(color, tint(FADED), ease(0.002, 0.014, raised) * 0.5 + ease(0.6, 0.8, spots) * 0.2)
    return mixed(color, color * 0.75, ease(0.45, 0.25, fine) * 0.35)


def loops():
    made = []
    for k, (shift, lean, wide, thick, lift) in enumerate(((-0.075, 0.4, 0.062, 0.72, 0.03), (0.0, 1.5, 0.075, 0.68, 0.05), (0.08, 2.6, 0.066, 0.7, 0.035))):
        turn = TIED + np.linspace(0, TAU, 40)
        sag = 0.5 + 0.5 * np.sin(turn)
        place = BODY.at(BOUND + (shift + 0.022 * np.sin(turn * 2 + lean) + 0.05 * sag) / BODY.length, turn, lift + 0.028 * sag * (k > 0))
        made.append(wound([(*spot, wide * (1 + 0.1 * np.sin(turn[i] * 3 + lean))) for i, spot in enumerate(place)], 150, 26, folded, BODY.ahead([BOUND])[0], thick))
    return gathered(*made)


def knotted(at, size, ways):
    first, second = (unit(np.array(way, float)) for way in ways)
    return voxels(lambda P: blend(0.01 * size, ball(P, at, 0.066 * size), limb(P, at - first * 0.05 * size, at + first * 0.05 * size, 0.05 * size, 0.056 * size), limb(P, at - second * 0.07 * size, at + second * 0.07 * size, 0.032 * size, 0.036 * size)), at - 0.15 * size, at + 0.15 * size, 0.009)


def rumpled(place, normal):
    return 0.007 * np.sin(place @ (55, 20, 70) + 2 * np.sin(place @ (20, -30, 10)))


def bunched(place, normal):
    return cloth(place, normal, place[:, 1], place[:, 0] * 8, place[:, 2] * 8, rumpled(place, normal) * 1.7)


def trail(points, tops, widths, pleat, phase, count=80):
    t, x = np.linspace(0, 1, count), np.linspace(-1, 1, 11)
    line, top = spline(points, count), spline(tops, count)
    wide = np.interp(t, np.linspace(0, 1, len(widths)), widths)
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    wave = pleat * np.cos(x[None] * 5.6 + phase + 1.4 * np.sin(far * 4)[:, None]) * (1 - 0.35 * t[:, None])
    rows = line[:, None] + side[:, None] * (wide[:, None] * x)[..., None] + up[:, None] * wave[..., None]
    rows[-1] += way[-1] * (np.array([0, 0.03, -0.01, 0.035, 0.0, 0.03, -0.015, 0.03, 0.0, 0.035, -0.005]) + 0.03 * x)[:, None]
    return sheet(rows, 0.036), np.stack([np.tile(v.ravel(), 2) for v in (np.broadcast_to(far[:, None], wave.shape), np.broadcast_to(x, wave.shape), wave / pleat, np.broadcast_to(far[-1] - far[:, None], wave.shape))])


def banner(place, normal, far, across, wave, left):
    spots, fine = clouded(place * 4, 6), fuzz(np.stack([across * 9, far * 3], 1), 4)
    crest = np.maximum(wave, -wave * 0.6)
    color = mixed(BLOOD, CRIMSON, 0.4 + 0.6 * crest + 0.9 * (spots - 0.5) + ease(0.0, 0.2, far) * 0.15)
    color = mixed(color, tint(FADED), ease(0.55, 1.0, wave) * 0.45 + ease(0.82, 0.97, np.abs(across)) * 0.35)
    color = mixed(color, color * 0.72, ease(0.45, 0.25, fine) * 0.35)
    stripe = ease(0.022, 0.014, np.abs(left - 0.1)) + ease(0.012, 0.006, np.abs(left - 0.15))
    return mixed(color, tint(HEMP), stripe * 0.7)


def frayed(turn):
    return BRIM - 0.016 * fuzz(np.stack([np.cos(turn) * 9, np.sin(turn) * 9], 1), 2).astype('f') - sum(deep * np.clip(1 - np.abs((turn - at + np.pi) % TAU - np.pi) / half, 0, 1) for at, half, deep in ((-0.5, 0.12, 0.075), (1.2, 0.1, 0.05), (2.7, 0.13, 0.085), (-2.1, 0.1, 0.05)))


def hat(P):
    far, turn = np.hypot(P[0], P[1]), np.arctan2(P[1], P[0])
    slope = np.hypot(1, CONE / BRIM)
    row = far / WEAVE
    step = row - np.floor(row)
    weave = 0.008 * ease(0, 0.3, step) * ease(1.0, 0.75, step) * ease(0.06, 0.1, far) + 0.004 * np.cos(turn * 20) * ease(0.1, 0.4, far)
    shell = np.maximum(np.abs(P[2] - CONE * (1 - far / BRIM) + 0.02 * ease(0.35, 0.55, far)) / slope - 0.023 + 0.008 * ease(0.47, 0.54, far) - weave, (far - frayed(turn)) * 0.85)
    return blend(0.008, shell, ball(P, (0, 0, CONE + 0.005), (0.07, 0.07, 0.045)))


def straw(place, normal):
    far, turn = np.hypot(place[:, 0], place[:, 1]), np.arctan2(place[:, 1], place[:, 0])
    above = ease(-0.15, 0.15, normal[:, 2])
    row = far / WEAVE
    line, step = np.floor(row), row - np.floor(row)
    around = np.maximum(np.round((line + 0.5) * WEAVE * TAU / 0.034), 6)
    lean = np.where(line % 2 > 0, 0.55, -0.55)
    cell = turn / TAU * around + lean * step
    seed = (np.floor(cell) * 0.618 + line * 0.37) % 1
    gap = np.abs(cell - np.floor(cell) - 0.5) * 2
    spots = clouded(place * 4.5, 8)
    blade = fuzz(np.stack([cell * 4, step * 1.2, line], 1), 3)
    color = mixed(STRAW, WHEAT, 0.3 + 0.55 * seed + 1.1 * (spots - 0.5) + 0.25 * step)
    color = mixed(color, tint(BLEACHED), ease(0.55, 0.85, step) * ease(1.0, 0.9, step) * 0.55)
    color = mixed(color, color * 0.72, ease(0.45, 0.25, blade) * 0.5)
    color = mixed(color, tint(STUBBLE), np.maximum(ease(0.78, 0.97, gap) * 0.55, np.maximum(ease(0.16, 0.0, step), ease(0.94, 1.0, step)) * 0.8))
    edge = far - frayed(turn)
    color = mixed(color, tint(STUBBLE), ease(-0.12, -0.01, edge + 0.06 * (spots - 0.5)) * 0.45)
    fringe = fuzz(np.stack([turn * 95, far * 8], 1), 12)
    torn = ease(-0.05, -0.02, edge + 0.03 * (fringe - 0.5))
    color = mixed(color, mixed(STRAW, BLEACHED, ease(0.3, 0.7, fringe)), torn * 0.7)
    color = mixed(color, tint('#6a5a3c'), ease(0.6, 0.75, clouded(place * 2.6, 31)) * 0.35)
    thread = np.maximum(ease(0.012, 0.007, np.abs(far - 0.345)), ease(0.012, 0.007, np.abs(far - 0.39)))
    color = mixed(color, mixed(BLOOD, CRIMSON, ease(0.9, 0.4, gap)), thread * 0.9)
    wrap = np.abs((turn / TAU * 26 + far * 30) % 1 - 0.5) * 2
    color = mixed(color, mixed(CRIMSON, BLOOD, ease(0.4, 0.95, wrap)), ease(0.095, 0.085, far))
    rib = ease(0.25, 0.08, np.abs((turn / TAU * 16) % 1 - 0.5))
    inner = mixed(mixed(STUBBLE, STRAW, 0.35 + 0.4 * seed + 0.25 * step), tint(WHEAT), rib * 0.45)
    inner = mixed(inner, tint('#2c2216'), ease(0.14, 0.0, step) * 0.6 + ease(0.45, 0.1, far) * 0.3)
    return mixed(inner, color, above)


def straps():
    throat = BODY.at(rowof(0, -0.86, 1.2), FRONT, 0.045)[0]
    made = []
    for side in (1, -1):
        anchor = HAT.world((side * 0.34, -0.3, 0.025))
        made.append(wound([(*spot, 0.021) for spot in (anchor, anchor * 0.55 + np.array((side * 0.31, -0.97, 1.36)) * 0.45, (side * 0.285, -0.98, 1.34), (side * 0.2, -1.05, 1.19), throat + (side * 0.02, -0.01, 0.01))], 90, 12, twisted))
        made.append(wound([(*spot, 0.021) for spot in (throat, throat + (side * 0.05, -0.05, -0.07), throat + (side * 0.075, -0.05, -0.17), throat + (side * 0.07, -0.045, -0.25))], 30, 12, twisted))
        made.append(wound([(*(throat + (side * 0.07, -0.045, -0.25 - drop)), wide) for drop, wide in ((-0.03, 0.024), (0.01, 0.034), (0.03, 0.024), (0.06, 0.032), (0.12, 0.036))], 24, 12, twisted))
    return gathered(*made), knotted(throat + (0, -0.02, 0), 0.62, ((1, 0, 0), (0, -0.3, 1)))


def sheath(P):
    spots = sheathed(np.linspace(0, 1, 7))
    return blend(0.004, *(limb(P, a, b, 0.066, 0.066) for a, b in zip(spots, spots[1:])))


def carried(P):
    return blend(0.07, trunk(P), sheath(P))


def sash(P):
    along = BODY.where(P.T)[0]
    return np.maximum(np.abs(carried(P) - 0.022) - 0.02, np.abs(along - WAIST) * BODY.length - 0.07)


def pleated(place):
    along, turn, _ = BODY.where(place)
    return (along - WAIST) * BODY.length / 0.07, turn


def creased(place, normal):
    across, turn = pleated(place)
    return 0.008 * np.cos(across * 7 + 0.8 * np.sin(turn * 3)) * ease(1.0, 0.8, np.abs(across))


def belt(place, normal):
    across, turn = pleated(place)
    fold = np.cos(across * 7 + 0.8 * np.sin(turn * 3))
    spots, fine = clouded(place * 5, 6), fuzz(np.stack([across * 16, turn * 5], 1), 4)
    color = mixed(BLOOD, CRIMSON, 0.45 + 0.5 * fold + 0.7 * (spots - 0.5))
    color = mixed(color, tint(FADED), ease(0.5, 1, fold) * 0.45)
    return mixed(color, color * 0.72, ease(0.45, 0.25, fine) * 0.4)


def lashing(row):
    turn = np.linspace(0, TAU, 50)
    spots, out = BODY.at(np.full(50, row), turn, 0.4), BODY.out(np.full(50, row), turn)
    for _ in range(16):
        spots = spots - out * (carried(spots.T.astype('f')) - 0.014)[:, None] * 0.8
    return wound([(*spot, 0.025) for spot in spots], 170, 12, twisted)


def scabbard():
    t = np.linspace(0, 1, 90)
    wide = np.interp(t, (0, 0.035, 0.04, 0.3, 0.305, 0.33, 0.335, 0.7, 0.93, 0.935, 0.985, 1), (0.088, 0.088, 0.079, 0.079, 0.086, 0.086, 0.079, 0.075, 0.07, 0.077, 0.072, 0.03))
    tube = Tube(np.column_stack([sheathed(t), wide]), 90, side=(0, 0, 1), flat=0.62)
    share, turn = np.append(t.repeat(18), (0, 1)), np.append(np.tile(np.arange(18) * TAU / 18, 90), (0, 0))
    return skin(tube, 18), (share, np.cos(turn), np.sin(turn))


def lacquer(place, normal, share, cos, sin):
    spots = clouded(place * 5, 12)
    color = mixed(LACQUER, '#23242d', 0.4 + 0.8 * (spots - 0.5) + 0.35 * cos)
    color = mixed(color, tint(GLOSS), ease(0.5, 0.95, cos) * 0.6)
    color = mixed(color, tint('#8f95a3'), ease(0.035, 0.012, np.abs(cos - 0.8)) * (sin > 0) * ease(0.35, 0.6, clouded(place * (3, 1.2, 3), 2)) * 0.6)
    metal = mixed(BRASS, SHINE, 0.25 + 0.5 * cos + 0.7 * (spots - 0.5))
    fitted = ease(0.932, 0.936, share) + ease(0.038, 0.034, share) + ease(0.302, 0.305, share) * ease(0.333, 0.33, share)
    return mixed(color, metal, fitted)


def handle():
    def raised(far, turn):
        return 0.008 * braided(far, turn)
    way = HILT - GUARD
    points = [(*(GUARD + way * t), wide) for t, wide in ((0, 0.058), (0.3, 0.054), (0.7, 0.054), (0.97, 0.058), (1, 0.046))]
    return wound(points, 130, 20, raised, (0, 0, 1), 0.82)


def braided(far, turn):
    first, second = (np.abs((far / 0.105 + sign * turn / TAU * 2) % 1 - 0.5) * 2 for sign in (1, -1))
    return np.maximum(ease(0.62, 0.5, first), ease(0.62, 0.5, second))


def grip(place, normal, far, cos, sin, raised):
    turn = np.arctan2(sin, cos)
    band = braided(far, turn)
    line = fuzz(np.stack([far * 60, turn * 9], 1), 4)
    color = mixed(RAYSKIN, mixed(BLOOD, CRIMSON, 0.5 + 0.9 * (line - 0.3)), band)
    length = np.linalg.norm(HILT - GUARD)
    cap = np.maximum(ease(0.055, 0.045, far), ease(length - 0.065, length - 0.055, far))
    iron = mixed(IRON, '#565963', clouded(place * 14, 3))
    ring = ease(0.016, 0.01, np.minimum(np.abs(far - 0.045), np.abs(far - length + 0.052)))
    return mixed(mixed(color, iron, cap), mixed(BRASS, SHINE, 0.5 + 0.4 * cos), ring)


def guard():
    way = unit(HILT - GUARD)
    first = unit(np.cross(way, (0, 0, 1)))
    second = np.cross(way, first)

    def disc(P):
        away = P - GUARD[:, None]
        a, b = first @ away, second @ away
        reach = np.hypot(a, b)
        lobe = 0.142 + 0.012 * np.cos(4 * np.arctan2(b, a))
        return np.maximum(reach - lobe, np.abs(way @ away) - 0.019 - 0.004 * ease(0.122, 0.13, reach))

    def paint(place, normal):
        away = place - GUARD
        reach = np.hypot(away @ first, away @ second)
        color = mixed(IRON, '#565963', clouded(place * 14, 3))
        return mixed(color, mixed(BRASS, SHINE, clouded(place * 9, 5) + 0.15), ease(0.13, 0.136, reach))
    return voxels(disc, GUARD - 0.2, GUARD + 0.2, 0.0085), paint


BOUND = rowof(0, -1.03, 1.39)
TIED = np.pi + 0.45
KNOT = BODY.at(BOUND, TIED, 0.1)[0]


def build():
    dragon = Sculpt()
    local = lambda paint, frame=HEAD: lambda place, normal, *traits: paint(frame.local(place), normal @ frame.turn, *traits)
    dragon.add('body', voxels(flesh, (-0.65, -1.5, -0.02), (0.74, 1.8, 2.15), 0.0115), hide, relief, wear=0.35)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.32, -0.6, -0.3), (0.32, 0.34, 0.26), 0.0068)), local(face), local(crease), wear=0.35)
    eye = pair(voxels(lambda P: ball(P, (0.089, -0.186, 0.054), (0.037, 0.052, 0.029)), (0.03, -0.26, 0.01), (0.16, -0.11, 0.11), 0.004))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    horns = skin(Tube([(0.08, 0.05, 0.1, 0.066), (0.16, 0.17, 0.19, 0.062), (0.29, 0.29, 0.26, 0.053), (0.41, 0.37, 0.37, 0.04), (0.46, 0.38, 0.52, 0.025), (0.455, 0.34, 0.65, 0.006)], 44, flat=0.86), 20)
    share, turn = np.append(np.linspace(0, 1, 44).repeat(20), (0, 1)), np.append(np.tile(np.arange(20) * TAU / 20, 44), (0, 0))
    dragon.add('horns', HEAD.moved(pair(horns)), horn, None, tuple(np.tile(trait, 2) for trait in (share, np.cos(turn), np.sin(turn))), 0.3)
    frill = pair(locks([(0.13, 0.1, 0.05), (0.145, 0.1, -0.04), (0.12, 0.12, -0.12), (0.045, 0.04, 0.14)], [(0.75, 1, 0.12), (0.8, 1, -0.15), (0.4, 1, -0.55), (0.15, 1, 0.42)], [0.32, 0.3, 0.24, 0.26], [0.05, 0.048, 0.042, 0.04], 0.05, flat=0.5))
    dragon.add('frill', HEAD.moved(frill), spike, None, (strands(8)[1], fibres(8)), 0.3)

    dragon.add('hat', HAT.moved(voxels(hat, (-0.62, -0.62, -0.1), (0.62, 0.62, 0.36), 0.0105)), local(straw, HAT), wear=0.3)
    (cord, traits), bow = straps()
    dragon.add('cord', cord, rope(STUBBLE, HEMP), None, traits, 0.3)
    dragon.add('cord knot', bow, lambda place, normal: mixed(STRAW, HEMP, clouded(place * 18, 4) + 0.2), wear=0.4)

    mesh, traits = loops()
    dragon.add('scarf', mesh, cloth, None, tuple(traits), 0.35)
    dragon.add('scarf knot', knotted(KNOT, 1.25, ((0.3, 0.6, 1), (0, 1, -0.3))), bunched, rumpled, wear=0.35)
    mesh, traits = gathered(
        trail([KNOT, (-0.4, -0.84, 1.5), (-0.5, -0.6, 1.53), (-0.56, -0.28, 1.57), (-0.53, 0.06, 1.55), (-0.45, 0.36, 1.61), (-0.4, 0.62, 1.69), (-0.46, 0.86, 1.67)], [(-0.6, 0, 1), (-0.6, 0, 1), (-0.5, 0, 1), (-0.5, 0, 1), (-0.5, -0.2, 1), (-0.3, -0.2, 1), (-0.5, 0, 1), (-0.6, 0.2, 1)], (0.05, 0.08, 0.1, 0.11, 0.12, 0.125, 0.13, 0.125), 0.028, 0.4),
        trail([KNOT, (-0.34, -0.9, 1.34), (-0.43, -0.74, 1.18), (-0.46, -0.52, 1.07), (-0.44, -0.28, 1.05), (-0.43, -0.04, 0.99), (-0.5, 0.16, 0.95)], [(-1, 0, 0.6), (-1, 0, 0.6), (-1, 0, 0.6), (-1, 0, 0.5), (-1, 0, 0.5), (-1, 0, 0.6), (-1, 0.2, 0.9)], (0.05, 0.08, 0.1, 0.11, 0.12, 0.13, 0.13), 0.02, 2.0, 60))
    dragon.add('scarf ends', mesh, banner, None, traits, 0.35)

    mesh, traits = scabbard()
    dragon.add('scabbard', mesh, lacquer, None, traits, 0.15)
    blade = skin(Tube([(*(MOUTH + (GUARD - MOUTH) * t), 0.06) for t in (-0.3, 0.3, 0.9, 1.1)], 12, side=(0, 0, 1), flat=0.42), 14)
    dragon.add('blade', blade, lambda place, normal: mixed('#8b959d', STEEL, 0.5 + 0.6 * normal[:, 2] + 0.8 * (fuzz(place * 30, 2) - 0.5)), wear=0.1)
    mesh, traits = handle()
    dragon.add('hilt', mesh, grip, None, tuple(traits), 0.25)
    disc, iron = guard()
    dragon.add('guard', disc, iron, wear=0.35)
    dragon.add('sash', voxels(sash, (-0.4, 0.0, 0.74), (0.56, 0.42, 1.5), 0.0105), belt, creased, wear=0.35)
    mesh, traits = gathered(*(lashing(rowof(0, y, 1.16)) for y in (0.62, 0.675)))
    dragon.add('lashing', mesh, rope(BLOOD, '#96282a'), None, traits, 0.3)
    tie = sheathed([0.61])[0] + (0.04, 0, 0.085)
    dragon.add('sash knot', knotted(tie, 0.95, ((0.2, 0, 1), (0, 1, 0))), bunched, rumpled, wear=0.35)
    mesh, traits = gathered(
        trail([tie, tie + (0.09, 0.07, 0.0), tie + (0.12, 0.13, -0.12), tie + (0.1, 0.16, -0.26)], [(1, 0, 0.8), (1, 0, 0.7), (1, 0.2, 0.2), (1, 0.2, 0.1)], (0.04, 0.06, 0.07, 0.075), 0.012, 0.5, 26),
        trail([tie, tie + (0.09, -0.05, 0.0), tie + (0.125, -0.08, -0.1), tie + (0.11, -0.1, -0.2)], [(1, 0, 0.8), (1, 0, 0.7), (1, -0.2, 0.2), (1, -0.2, 0.1)], (0.04, 0.055, 0.065, 0.07), 0.012, 1.5, 24))
    dragon.add('sash ends', mesh, banner, None, traits, 0.35)

    u = np.concatenate([np.linspace(0.05, 0.088, 2), np.linspace(rowof(0, 0.3, 1.13), 0.93, 15)])
    size = np.interp(u, (0, 0.1, 0.44, 0.55, 0.75, 0.93), (0.22, 0.26, 0.24, 0.24, 0.18, 0.12))
    dragon.add('crest', locks(BODY.at(u, BACK, -0.03), BODY.out(u, BACK) * 0.75 + BODY.ahead(u), size, size * 0.26, 0, flat=0.55), spike, None, (strands(len(u))[1], fibres(len(u))), 0.3)
    spurs = [((-0.38, -0.5, 0.6), (-0.1, 1, 0.35), 0.28), ((-0.375, -0.58, 0.47), (-0.1, 1, 0.1), 0.2), ((0.53, -0.27, 0.64), (0.2, 1, 0.3), 0.26), ((0.55, -0.37, 0.57), (0.2, 1, -0.3), 0.2)]
    spurs += [((side * (OUT + 0.01), y + shift, z), (0, 1, rise), size) for side, y in HIND for shift, z, rise, size in ((0.32, 0.4, 0.45, 0.25), (0.15, 0.53, 0.6, 0.2))]
    dragon.add('spurs', locks(*(np.array(c) for c in zip(*((a, b) for a, b, _ in spurs))), [s[2] for s in spurs], 0.05, 0, flat=0.6), spike, None, (strands(8)[1], fibres(8)), 0.3)
    tip = BODY.at(0.985, 0)[0]
    plume = locks([tip + (0, 0, -0.06), tip + (0, -0.01, -0.14), tip + (0, 0.02, -0.14)], [(0, 0.3, 1), (0, -0.5, 1), (0, 0.9, 0.9)], [0.42, 0.19, 0.22], [0.1, 0.045, 0.05], -0.1, flat=0.3)
    dragon.add('tail tip', plume, spike, None, (strands(3)[1], fibres(3)), 0.3)
    tips = np.array([tip for side, y in (PLANTED, *HIND) for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.025, 0.012), np.tile((0, -1, 0.15), (9, 1)), 0.18, 0.04, 0.4, 0, 0.9), claw, None, (strands(9)[1], fibres(9)), 0.2)
    ends = np.array([c for _, _, c in GRIP])
    dragon.add('talons', locks(ends + (0, 0, 0.015), np.array([(-0.25, -0.1, -1)] * 3 + [(0.25, -0.1, -1)]), 0.13, 0.034, 0, 0, 0.9), claw, None, (strands(4)[1], fibres(4)), 0.2)
    return dragon
