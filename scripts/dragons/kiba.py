import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, rounded, shaped, sheet, skin, spline, strands, tint, together, twin, unit, voxels

NIGHT, DEEP, WINE, EMBER, WORN = '#190a0e', '#38161c', '#5b232a', '#7a4036', '#b58171'
SCUTE, HORN = '#553230', '#98705f'
ROOT, BONE, IVORY, CREAM = '#6e4a38', '#b59a78', '#e2d3b2', '#f6edd8'
HEAD = Frame((0, -1.08, 1.86), pitch=0.2, size=1.1)
PLATE = 0.115
BACK = -np.pi / 2
BODY = Tube([
    (0, -1.02, 1.86, 0.14), (0, -0.82, 1.88, 0.18), (0, -0.62, 1.76, 0.21), (0, -0.55, 1.55, 0.25), (0, -0.52, 1.3, 0.32), (0, -0.38, 1.13, 0.41), (0, -0.12, 1.09, 0.4),
    (0, 0.18, 0.94, 0.28), (0, 0.45, 0.89, 0.28), (0, 0.68, 0.83, 0.25), (0.03, 0.94, 0.72, 0.195), (0.14, 1.18, 0.6, 0.15), (0.33, 1.36, 0.55, 0.112), (0.55, 1.43, 0.6, 0.082), (0.74, 1.36, 0.72, 0.06), (0.84, 1.22, 0.86, 0.04),
], 260)
FORE = ((1, -0.72), (-1, -0.52))
HIND = ((1, 0.5), (-1, 0.72))
OUT = 0.5


def combed(tube, size, stretch):
    def read(place):
        along, turn, _ = tube.where(place)
        around = np.round(tube.radius.max() * TAU / size)
        row, column = along * tube.length / (size * stretch * 0.5), turn / TAU * around
        best, seed, rim = np.full(len(place), -1.0), np.zeros(len(place)), np.zeros(len(place))
        for back in range(3):
            line = np.floor(row) - back
            shift = 0.5 * (line % 2)
            cell = np.floor(column + shift)
            x = np.abs(column + shift - cell - 0.5) * 2
            y = (row - line) / 2
            edge = 1 - np.clip((y - 0.35) / 1.0, 0, 2) ** 1.3 - x
            newer = (edge > 0) & (y > best)
            best = np.where(newer, y, best)
            seed = np.where(newer, (line * 7.13 + (cell % around) * 3.71) % 1, seed)
            rim = np.where(newer, edge, rim)
        return best / 1.35, seed, rim, fuzz(np.stack([column * 6.0 + seed * 40, row * 0.5 + seed * 9], 1), 5)
    return read


def fore(side, y):
    return Tube([(side * 0.12, -0.16, 1.62, 0.2), (side * 0.3, -0.34, 1.24, 0.2), (side * 0.42, (y + 0.05) / 2, 0.9, 0.18), (side * 0.54, y + 0.4, 0.62, 0.13), (side * 0.52, y + 0.24, 0.44, 0.1), (side * OUT, y + 0.07, 0.24, 0.085), (side * OUT, y - 0.02, 0.1, 0.1)], 60)


def hind(side, y):
    return Tube([(side * 0.08, 0.72, 1.2, 0.2), (side * 0.25, 0.54, 0.86, 0.2), (side * 0.4, (y + 0.3) / 2, 0.68, 0.19), (side * 0.49, y - 0.2, 0.52, 0.13), (side * 0.5, y + 0.03, 0.42, 0.1), (side * OUT, y + 0.21, 0.32, 0.08), (side * OUT, y + 0.02, 0.1, 0.1)], 60)


LIMBS = [fore(*foot) for foot in FORE] + [hind(*foot) for foot in HIND]
COAT = combed(BODY, 0.1, 1.9)
SOCKS = [combed(leg, 0.09, 1.8) for leg in LIMBS]


def toes(side, y):
    return [np.array((side * (OUT + shift), y - reach, 0.05)) for shift, reach in ((-0.14, 0.17), (0.0, 0.24), (0.14, 0.18))]


def paw(P, side, y):
    base = (side * OUT, y + 0.02, 0.1)
    fingers = []
    for tip, (shift, reach) in zip(toes(side, y), ((-0.1, 0.075), (0.0, 0.125), (0.1, 0.08))):
        knob = (side * (OUT + shift), y - reach, 0.112)
        fingers.append(blend(0.012, limb(P, base, knob, 0.06, 0.054), ball(P, knob, (0.057, 0.066, 0.06)), limb(P, knob, tip, 0.05, 0.04), ball(P, tip, (0.047, 0.056, 0.047))))
    return blend(0.006, ball(P, base, (0.115, 0.125, 0.088)), *fingers)


def legs(P):
    parts = []
    for side, y in FORE:
        elbow, wrist = (side * 0.53, y + 0.43, 0.64), (side * OUT, y + 0.07, 0.25)
        parts.append(blend(0.016,
            blend(0.03, ball(P, (side * 0.34, -0.43, 1.14), (0.205, 0.25, 0.33)), ball(P, (side * 0.22, -0.26, 1.33), (0.17, 0.24, 0.19))),
            limb(P, (side * 0.36, -0.4, 1.05), elbow, 0.165, 0.105),
            ball(P, (side * 0.465, y + 0.45, 0.85), (0.125, 0.15, 0.21)), ball(P, (side * 0.55, y + 0.52, 0.63), (0.062, 0.085, 0.072)),
            limb(P, elbow, wrist, 0.1, 0.07), ball(P, (side * 0.57, y + 0.29, 0.5), (0.088, 0.125, 0.165)), ball(P, (side * 0.475, y + 0.32, 0.47), (0.082, 0.11, 0.15)),
            ball(P, (side * OUT, y + 0.075, 0.235), (0.088, 0.082, 0.062)), limb(P, wrist, (side * OUT, y, 0.11), 0.068, 0.08), paw(P, side, y)))
    for side, y in HIND:
        knee, hock = (side * 0.5, y - 0.26, 0.52), (side * OUT, y + 0.22, 0.33)
        parts.append(blend(0.016,
            blend(0.03, ball(P, (side * 0.25, 0.55, 0.8), (0.2, 0.3, 0.29)), limb(P, (side * 0.27, 0.5, 0.78), knee, 0.2, 0.1)),
            ball(P, (side * 0.41, y - 0.09, 0.68), (0.15, 0.22, 0.2)), ball(P, (side * 0.5, y - 0.27, 0.53), (0.092, 0.085, 0.09)),
            limb(P, knee, hock, 0.1, 0.062), ball(P, (side * 0.51, y - 0.05, 0.47), (0.095, 0.15, 0.11)), ball(P, (side * OUT, y + 0.255, 0.34), (0.066, 0.075, 0.078)),
            limb(P, hock, (side * OUT, y + 0.03, 0.11), 0.07, 0.08), ball(P, (side * OUT, y + 0.06, 0.18), (0.084, 0.08, 0.062)), paw(P, side, y)))
    return blend(0.02, *parts)


def trunk(P):
    Q = twin(P)
    return blend(0.05, BODY.field(P), limb(P, (0, -0.96, 1.74), (0, -0.72, 1.42), 0.13, 0.2), blend(0.02, ball(Q, (0.15, -0.5, 1.16), (0.17, 0.19, 0.22)), ball(Q, (0.11, -0.44, 0.92), (0.13, 0.17, 0.13))))


def flesh(P):
    return blend(0.03, trunk(P), legs(P))


def read(place):
    P = place.T.astype('f')
    apart = legs(P) - trunk(P)
    along, turn, _ = BODY.where(place)
    limbs = ease(0.005, -0.005, apart)
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(along, (0, 0.15, 0.3, 0.45, 0.6, 1), (1.1, 1.0, 0.85, 0.8, 0.7, 0.5))
    belly = ease(wide + 0.02, wide - 0.02, front) * (1 - limbs) * ease(0.94, 0.88, along)
    coat = [np.array(value) for value in COAT(place)]
    found = [leg.where(place) for leg in LIMBS]
    reach = np.stack([away - leg._read(leg.radius, share) for leg, (share, _, away) in zip(LIMBS, found)]).argmin(0)
    for k, sock in enumerate(SOCKS):
        mine = (reach == k) & (limbs > 0.5)
        if mine.any():
            for whole, part in zip(coat, sock(place[mine])):
                whole[mine] = part
    seam = np.maximum(ease(0.05, 0.01, np.abs(apart)), ease(0.06, 0.02, np.abs(front - wide)) * (1 - limbs) * ease(0.94, 0.88, along))
    return along, front, belly, limbs, coat, seam


def bands(place, along):
    around = np.arctan2(1.72 - place[:, 2], 0.1 - place[:, 1])
    row = np.where(along < 0.55, around, along * BODY.length) / PLATE + 1.3 * np.abs(place[:, 0])
    return np.floor(row), row - np.floor(row)


def relief(place, normal):
    along, front, belly, limbs, (height, seed, rim, hair), seam = read(place)
    step = bands(place, along)[1]
    return (0.011 * height + 0.006 * ease(0.0, 0.25, rim)) * (1 - belly) * ease(0.14, 0.26, place[:, 2]) + belly * 0.026 * ease(0, 0.75, step) * ease(1, 0.76, step)


def dusk(share):
    color = mixed(EMBER, WINE, ease(0.2, 0.5, share))
    color = mixed(color, tint(DEEP), ease(0.48, 0.74, share))
    return mixed(color, tint(NIGHT), ease(0.76, 1.0, share) * 0.75)


def hide(place, normal):
    along, front, belly, limbs, (height, seed, rim, hair), seam = read(place)
    z = place[:, 2]
    spots = clouded(place * 1.7, 3)
    flank = front / np.pi + 0.12 * ease(0.6, 1.0, along)
    arm = np.interp(z, (0.06, 0.2, 0.42, 0.62, 0.95, 1.2, 1.45), (0.86, 0.72, 0.42, 0.28, 0.44, 0.64, 0.86))
    color = dusk(flank + (arm - flank) * limbs + 0.12 * (spots - 0.5))
    shown = ease(0.12, 0.24, z)
    color = color * (1 + 0.14 * (seed - 0.5) * shown)[:, None]
    color = mixed(color, color * 0.7, ease(0.45, 0.25, hair) * shown * 0.3)
    color = mixed(color, color**0.9, ease(0.55, 0.78, hair) * shown * 0.5)
    color = mixed(color, color * 0.5, ease(0.15, 0.04, rim) * shown * 0.8)
    color = mixed(color, tint(WORN), ease(0.13, 0.2, rim) * ease(0.45, 0.26, rim) * ease(0.45, 0.9, height) * shown * 0.24)
    color = mixed(color, tint(NIGHT), seam * 0.5)
    row, step = bands(place, along)
    under = mixed(mixed(DEEP, SCUTE, ease(0.05, 0.7, step)), tint(HORN), ease(0.45, 0.95, step) * 0.45 + 0.25 * (spots - 0.5))
    line = fuzz(np.stack([place[:, 0] * 45, step * 1.2, row], 1), 7)
    under = mixed(under, under * 0.75, ease(0.45, 0.25, line) * 0.5)
    under = mixed(under, tint(BONE), ease(0.78, 0.88, step) * ease(1.0, 0.93, step) * 0.45)
    under = mixed(under, tint(NIGHT), np.maximum(ease(0.16, 0.02, step), seam * 0.8) * 0.8)
    return mixed(color, under, belly)


def crossed(soft, *fields):
    return -blend(soft, *(-field for field in fields))


def lips(y):
    return -0.074 + 0.014 * np.sin((y + 0.5) * 11) + 0.02 * ease(-0.12, 0.04, y)


def skull(P):
    Q = twin(P)
    x, y, z = Q
    wide = np.interp(y, (-0.56, -0.47, -0.33, -0.15, 0.06), (0.044, 0.078, 0.098, 0.145, 0.175))
    top = np.interp(y, (-0.56, -0.48, -0.34, -0.2, -0.05), (0.022, 0.05, 0.068, 0.11, 0.16))
    muzzle = crossed(0.022, 0.94 * (x - wide) + 0.34 * (z + 0.05), 0.95 * (z - top) + 0.3 * x, -(z + 0.09), -0.95 * (y + 0.555) + 0.3 * (z + 0.05), y - 0.06)
    under = np.interp(y, (-0.53, -0.42, -0.1, 0.08), (-0.13, -0.158, -0.185, -0.205))
    chin = np.interp(y, (-0.53, -0.42, -0.12, 0.1), (0.04, 0.056, 0.105, 0.145))
    jaw = crossed(0.02, 0.9 * (x - chin) - 0.42 * (z + 0.09), z + 0.075, 0.95 * (under - z), -(y + 0.525), y - 0.1)
    head = blend(0.03, muzzle, ball(Q, (0, 0.05, 0.05), (0.165, 0.2, 0.135)), ball(Q, (0.11, 0.05, -0.05), (0.08, 0.14, 0.11)))
    head = blend(0.008, head, jaw)
    head = blend(0.012, head,
        limb(Q, (0.045, -0.34, 0.058), (0.118, -0.19, 0.134), 0.014, 0.034), limb(Q, (0.118, -0.19, 0.134), (0.18, -0.05, 0.165), 0.034, 0.034), limb(Q, (0.18, -0.05, 0.165), (0.26, 0.14, 0.21), 0.034, 0.005),
        limb(Q, (0.09, -0.34, -0.03), (0.175, -0.08, -0.005), 0.016, 0.036), limb(Q, (0.175, -0.08, -0.005), (0.28, 0.16, -0.01), 0.036, 0.005),
        limb(Q, (0.125, 0.02, -0.16), (0.215, 0.2, -0.2), 0.04, 0.005), limb(Q, (0.07, -0.25, -0.155), (0.1, -0.13, -0.225), 0.024, 0.005),
        ball(Q, (0.083, -0.42, -0.045), (0.034, 0.07, 0.036)),
        limb(Q, (0.04, -0.51, 0.034), (0.078, -0.42, 0.054), 0.016, 0.008), limb(Q, (0, -0.555, -0.03), (0, -0.44, 0.062), 0.018, 0.022))
    head = blend(0.006, head, limb(Q, (0.095, -0.28, 0.025), (0.15, -0.13, 0.05), 0.01, 0.015))
    head = carve(0.008, head, limb(Q, (0.11, -0.265, 0.054), (0.152, -0.145, 0.09), 0.021, 0.026))
    head = carve(0.005, head, limb(Q, (0.05, -0.54, 0.0), (0.088, -0.475, 0.03), 0.01, 0.005))
    return carve(0.006, head, np.maximum(np.abs(z - lips(y)) - 0.006, np.maximum(y - 0.03, 0.05 - np.hypot(x, np.minimum(y + 0.47, 0)))))


def bridge(place):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    row = (y + 0.56 - 0.55 * x) / 0.062
    on = ease(0.075, 0.055, x - 0.12 * np.clip(y + 0.4, 0, 1)) * ease(-0.48, -0.44, y) * ease(0.06, -0.02, y) * ease(0.0, 0.03, z)
    return row - np.floor(row), on


def crease(place, normal):
    step, on = bridge(place)
    return 0.013 * on * ease(0, 0.8, step) * ease(1, 0.84, step)


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    near, rim = cracks(place * (24, 15, 24), 4)
    color = dusk(0.5 + 0.34 * normal[:, 2] + 0.16 * ease(-0.15, 0.12, y) + 0.2 * (spots - 0.5))
    step, on = bridge(place)
    color = mixed(color, color * 0.5, ease(0.12, 0.02, rim) * 0.6 * (1 - on))
    color = mixed(color, color**0.82, ease(0.25, 0.5, rim) * 0.6 * (1 - on))
    color = mixed(color, mixed(DEEP, WINE, step), on * 0.7)
    color = mixed(color, tint(WORN), ease(0.6, 0.84, step) * ease(0.96, 0.88, step) * on * 0.45)
    color = mixed(color, tint(NIGHT), np.maximum(ease(0.16, 0.03, step), ease(0.95, 1.0, step)) * on * 0.7)
    brow = np.interp(y, (-0.34, -0.19, -0.05, 0.14), (0.08, 0.142, 0.178, 0.215))
    color = mixed(color, tint(WORN), ease(0.02, 0.006, np.abs(z - brow)) * ease(-0.33, -0.26, y) * ease(0.055, 0.08, x) * 0.5)
    cheek = np.interp(y, (-0.34, -0.08, 0.16), (-0.022, 0.012, -0.01))
    color = mixed(color, tint(WORN), ease(0.02, 0.006, np.abs(z - cheek)) * ease(-0.3, -0.2, y) * ease(0.1, 0.13, x) * 0.4)
    low = ease(-0.1, -0.13, z)
    color = mixed(color, tint(SCUTE), low * ease(0.0, -0.6, normal[:, 2]) * 0.7)
    slant = z - 0.07 - 0.3 * (y + 0.195)
    socket = np.sqrt(((y + 0.195) / 0.082) ** 2 + (slant / 0.034) ** 2)
    color = mixed(color, tint('#0e0406'), ease(1.3, 0.85, socket) * ease(0.075, 0.09, x) * 0.95)
    lip, ahead = lips(y), ease(0.05, 0.0, y)
    color = mixed(color, tint(WORN), ease(0.032, 0.022, np.abs(z - lip - 0.014)) * ease(0.008, 0.016, z - lip) * ahead * 0.4)
    color = mixed(color, tint('#0e0406'), ease(0.014, 0.007, np.abs(z - lip)) * ahead)
    nose = np.clip((y + 0.55) / 0.085, 0, 1)
    slit = 0.35 * np.abs(x - 0.048 - 0.04 * nose) + np.abs(z + 0.006 - 0.036 * nose) + 0.6 * np.abs(y + 0.55 - 0.085 * nose)
    return mixed(color, tint('#0a0304'), ease(0.02, 0.009, slit))


def gaze(place, normal):
    y = (place[:, 1] + 0.206) / 0.05
    z = (place[:, 2] - 0.068 - 0.3 * (place[:, 1] + 0.206)) / 0.022
    round = np.hypot(y, z)
    color = mixed('#f2b64a', '#a5401a', ease(0.2, 0.95, round))
    color = mixed(color, tint('#0c0405'), np.maximum(ease(1.0, 0.75, np.hypot((y + 0.1) * 5.2, z * 0.95)), ease(0.88, 1.15, round)))
    return mixed(color, tint('#fff6e0'), ease(1.2, 0.7, np.hypot((y + 0.3) * 4.4, (z - 0.4) * 3.4)))


def fang():
    line = np.array([(0.082, -0.4, -0.03, 0.05), (0.106, -0.465, -0.1, 0.05), (0.112, -0.495, -0.19, 0.045), (0.109, -0.49, -0.28, 0.036), (0.1, -0.455, -0.37, 0.024), (0.092, -0.405, -0.435, 0.003)])
    tube = Tube(np.column_stack([HEAD.world(line[:, :3]), line[:, 3]]), 40, flat=1.28)
    return skin(tube, 14), (np.append(np.linspace(0, 1, 40).repeat(14), (0, 1)), np.append(np.tile(np.arange(14) * TAU / 14, 40), (0, 0)))


def enamel(place, normal, share, turn):
    line = fuzz(np.stack([np.cos(turn) * 4, np.sin(turn) * 4, share * 1.6], 1), 2)
    color = mixed(ROOT, BONE, ease(0.1, 0.24, share + 0.08 * (line - 0.5)))
    color = mixed(color, tint(IVORY), ease(0.18, 0.42, share + 0.1 * (line - 0.5)))
    color = mixed(color, tint(CREAM), ease(0.45, 0.9, share) * 0.85)
    return mixed(color, color * (0.8, 0.72, 0.62), ease(0.42, 0.25, line) * ease(0.95, 0.5, share) * 0.6)


def horn(place, normal):
    y = place[:, 1]
    line = fuzz(place * (60, 7, 60), 5)
    color = mixed(NIGHT, DEEP, ease(0.0, 0.2, y + 0.1 * (line - 0.5)))
    color = mixed(color, tint('#5d3a33'), ease(0.22, 0.5, y + 0.12 * (line - 0.5)))
    color = mixed(color, tint('#96735c'), ease(0.44, 0.68, y + 0.08 * (line - 0.5)) * 0.9)
    color = mixed(color, color * 0.6, ease(0.45, 0.28, line) * 0.5)
    return mixed(color, color**0.75, ease(0.6, 0.78, line) * 0.5)


def blades(roots, ways, tops, lengths, widths, ranks, clear=None, fall=0.3, high=14, sides=8):
    roots, ways, tops = np.asarray(roots, float), unit(np.asarray(ways, float)), np.asarray(tops, float)
    lengths, widths, ranks = (np.asarray(v, float) for v in (lengths, widths, ranks))
    count, t = len(roots), np.linspace(0, 1, high)
    ahead = unit(ways[:, None] + np.array((0, 0, -fall)) * t[None, :, None])
    line = roots[:, None] + np.cumsum(ahead, 1) * (lengths / high)[:, None, None]
    if clear is not None:
        lifts = unit(tops).repeat(high, 0)
        wanted = (-0.05 + 0.09 * ease(0, 0.3, t) + clear[:, None] * t[None] ** 1.3 * lengths[:, None]).ravel()
        for _ in range(4):
            flat = line.reshape(-1, 3)
            line = (flat + lifts * np.maximum(wanted - flesh(flat.T), 0)[:, None]).reshape(line.shape)
        for _ in range(4):
            line[:, 1:-1] = line[:, 1:-1] * 0.4 + (line[:, :-2] + line[:, 2:]) * 0.3
        paces = np.cumsum(np.linalg.norm(np.diff(line, axis=1, prepend=line[:, :1]), axis=2), 1)
        line = np.stack([np.stack([np.interp(t * long, pace, one[:, k]) for k in range(3)], 1) for one, pace, long in zip(line, paces, np.minimum(lengths, paces[:, -1]))])
    way = unit(np.gradient(line, axis=1))
    up = unit(tops[:, None] - way * (way * tops[:, None]).sum(2)[..., None])
    side = np.cross(up, way)
    outline = np.maximum((0.55 + 0.45 * ease(0, 0.28, t)) * (1 - np.clip((t - 0.28) / 0.72, 0, 1) ** 1.5), 0.03)
    turn = np.arange(sides) * TAU / sides
    crest = np.where(np.sin(turn) > 0, np.abs(np.sin(turn)) ** 2.2, np.sin(turn) * 0.4) * 0.5
    half = (widths[:, None] * outline)[..., None, None]
    rings = line[:, :, None] + half * (side[:, :, None] * np.cos(turn)[:, None] + up[:, :, None] * crest[:, None])
    made = [rounded(ring) for ring in rings]
    one = len(made[0][0])
    which = np.arange(count).repeat(one)
    share = np.tile(np.concatenate([t.repeat(sides), (0, 1)]), count)
    across = np.tile(np.concatenate([np.tile(np.cos(turn), high), (0, 0)]), count)
    return shaped('blades', np.concatenate([v for v, _ in made]), np.concatenate([f + k * one for k, (_, f) in enumerate(made)])), (share, across, (np.arange(count) * 0.618 % 1)[which], ranks[which])


def spine(place, normal, share, across, shade, rank):
    side = np.abs(across)
    line = fuzz(np.stack([across * 3.2 + shade * 40, share * 1.3, shade * 9], 1), 4)
    color = mixed(NIGHT, DEEP, ease(0.05, 0.4, share + 0.2 * (shade - 0.5)))
    color = mixed(color, mixed(WINE, EMBER, shade * 0.6), ease(0.25, 0.7, share + 0.3 * (line - 0.5)))
    color = mixed(color, color * 0.6, ease(0.45, 0.25, line) * 0.7)
    color = mixed(color, tint(WORN), ease(0.72, 0.98, side) * ease(0.15, 0.4, share) * 0.6)
    color = mixed(color, tint(NIGHT), ease(0.3, 0.04, share) * 0.7)
    edge = share + 0.05 * side + 0.05 * (line - 0.5)
    color = mixed(color, tint(NIGHT), ease(0.7, 0.77, edge) * 0.45 * (rank > 0))
    return mixed(color, mixed(BONE, mixed(IVORY, CREAM, ease(0.85, 1, share)), rank), ease(0.775, 0.815, edge) * ease(0.0, 0.3, rank))


def mane():
    dice = np.random.default_rng(4)
    roots, ways, tops, longs, wides, ranks, clear = [], [], [], [], [], [], []
    for u, turns, long, wide in (
        (0.05, (0.0, 0.75, 1.5), 0.36, 0.056), (0.09, (0.38, 1.1, 1.75), 0.44, 0.064), (0.132, (0.0, 0.7, 1.4), 0.52, 0.072), (0.175, (0.33, 0.95, 1.55), 0.56, 0.078),
        (0.222, (0.0, 0.48, 0.88), 0.62, 0.084), (0.272, (0.26, 0.78), 0.62, 0.086), (0.33, (0.0, 0.52), 0.56, 0.084), (0.38, (0.22, 0.64), 0.52, 0.076),
        (0.435, (0.0, 0.46), 0.46, 0.07), (0.49, (0.2,), 0.4, 0.064), (0.545, (0.0,), 0.36, 0.06), (0.6, (0.0,), 0.32, 0.056), (0.655, (0.0,), 0.28, 0.052), (0.71, (0.0,), 0.25, 0.048), (0.765, (0.0,), 0.22, 0.045), (0.82, (0.0,), 0.2, 0.042),
    ):
        for turn in turns:
            for side in (1, -1) if turn else (1,):
                out = BODY.out(u, BACK + side * turn)[0]
                spot = BODY.at(u, BACK + side * turn)[0]
                for _ in range(12):
                    spot = spot - out * flesh(spot[:, None].astype('f'))[0] * 0.8
                roots.append(spot - out * 0.04)
                ways.append(BODY.ahead(u)[0] * 0.7 + out * 0.42 + np.array((0, 0.75, 0)) * ease(0.36, 0.2, u))
                tops.append(out)
                longs.append(long * dice.uniform(0.9, 1.1) * (1 - 0.12 * turn))
                wides.append(wide)
                clear.append(np.interp(u, (0.08, 0.17, 0.28, 0.36), (0.36, 0.54, 0.5, 0.36)))
                ranks.append(np.interp(turn, (0, 0.8, 1.6), (1, 0.8, 0.35)))
    return blades(roots, ways, tops, longs, wides, ranks, np.array(clear))


def plume():
    rows = []
    for u, swings, long in ((0.93, (0.0, 2.1, 4.2), 0.34), (0.965, (1.05, 3.14, 5.24), 0.38), (0.99, (0.0, 2.1, 4.2), 0.46)):
        for swing in swings:
            out, ahead = BODY.out(u, BACK + swing)[0], BODY.ahead(u)[0]
            rows.append((BODY.at(u, BACK + swing, -0.02)[0], ahead + out * 0.26, out, long, 0.054, 0.9))
    return blades(*zip(*rows), fall=0.0)


def ruff():
    rows = [((0, 0.1, 0.15), (0, 1, 0.3), (0, 0, 1), 0.4, 0.062, 1)]
    for side in (1, -1):
        rows += [((side * x, y, z), (side * a, b, c), (side * d, e, f), long, wide, rank) for (x, y, z), (a, b, c), (d, e, f), long, wide, rank in (
            ((0.07, 0.1, 0.145), (0.25, 1, 0.22), (0.3, 0, 1), 0.4, 0.056, 0.9), ((0.13, 0.12, 0.06), (0.5, 1, 0.12), (1, -0.2, 0.5), 0.4, 0.056, 0.8),
            ((0.16, 0.08, -0.03), (0.6, 1, -0.08), (1, -0.4, 0), 0.38, 0.056, 0.7), ((0.15, 0.06, -0.1), (0.52, 1, -0.35), (1, -0.4, -0.3), 0.36, 0.054, 0.6), ((0.11, 0.05, -0.16), (0.35, 1, -0.62), (0.7, -0.4, -0.7), 0.34, 0.05, 0.5),
            ((0.05, 0.0, -0.17), (0.12, 1, -0.85), (0.3, -0.7, -0.7), 0.28, 0.044, 0.0), ((0.06, -0.12, -0.155), (0.12, 1, -0.8), (0.3, -0.7, -0.7), 0.17, 0.034, 0.0))]
    mesh, traits = blades(*zip(*rows), fall=0.15)
    return HEAD.moved(mesh), traits


def tufts():
    rows = []
    for side, y in FORE:
        rows += [((side * (0.55 + x), y + 0.5, z), (side * 0.12, 1, -0.55), (side * 0.4, 0.6, 0.6), long, 0.06, 0) for x, z, long in ((0.0, 0.66, 0.3), (-0.03, 0.8, 0.28))]
    for side, y in HIND:
        rows += [((side * (OUT + x), y + 0.25, z), (side * 0.1, 1, -0.5), (side * 0.3, 0.6, 0.6), long, 0.052, 0) for x, z, long in ((0.0, 0.36, 0.26),)]
    return blades(*zip(*rows), fall=0.2)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    color = mixed(mixed(ROOT, IVORY, ease(0.1, 0.5, share + 0.15 * (line - 0.5))), tint(CREAM), ease(0.55, 0.95, share))
    return mixed(color, color * 0.8, ease(0.45, 0.25, line) * 0.4)


def ear():
    t, x = np.linspace(0, 1, 16), np.linspace(-1, 1, 7)
    line = spline([(0.16, 0.06, 0.07), (0.24, 0.14, 0.11), (0.31, 0.25, 0.13)], 16)
    wide = np.interp(t, (0, 0.3, 0.7, 1), (0.035, 0.046, 0.028, 0.004))
    way = unit(np.gradient(line, axis=0))
    out = unit(np.cross(way, unit(np.array((0.6, -0.7, 0.3)))))
    ahead = np.cross(out, way)
    return sheet(line[:, None] + out[:, None] * (wide[:, None] * x)[..., None] + ahead[:, None] * (wide[:, None] * (0.6 * x**2 - 0.3))[..., None], 0.036)


def listening(place, normal):
    share = ease(0.17, 0.3, np.abs(place[:, 0]))
    return mixed(mixed(NIGHT, WINE, share), tint(EMBER), ease(0.1, 0.6, -normal[:, 1]) * 0.5)


def build():
    dragon = Sculpt()
    local = lambda paint: lambda place, normal, *traits: paint(HEAD.local(place), normal @ HEAD.turn, *traits)
    dragon.add('body', voxels(flesh, (-0.9, -1.3, -0.02), (1.05, 1.65, 2.2), 0.0125), hide, relief, wear=0.3)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.34, -0.64, -0.32), (0.34, 0.32, 0.3), 0.007)), local(face), local(crease), wear=0.35)
    eye = pair(voxels(lambda P: ball(P, (0.101, -0.206, 0.068), (0.039, 0.056, 0.032)), (0.04, -0.27, 0.02), (0.17, -0.12, 0.13), 0.004))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    tooth, traits = fang()
    dragon.add('fangs', pair(tooth), enamel, None, tuple(np.tile(trait, 2) for trait in traits), 0.15)
    horns = pair(together(
        skin(Tube([(0.1, -0.01, 0.13, 0.07), (0.155, 0.16, 0.245, 0.06), (0.215, 0.39, 0.275, 0.043), (0.25, 0.68, 0.32, 0.006)], 34, flat=0.85), 12),
        skin(Tube([(0.165, 0.16, 0.22, 0.036), (0.27, 0.3, 0.22, 0.026), (0.35, 0.48, 0.255, 0.006)], 18), 8)))
    dragon.add('horns', HEAD.moved(horns), local(horn), wear=0.25)
    dragon.add('ears', HEAD.moved(pair(ear())), local(listening), wear=0.3)
    for name, (mesh, traits) in (('mane', mane()), ('plume', plume()), ('ruff', ruff()), ('tufts', tufts())):
        dragon.add(name, mesh, spine, None, traits, 0.25)
    tips = np.array([tip for side, y in FORE + HIND for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.025, 0.02), np.tile((0, -1, 0.15), (12, 1)), 0.19, 0.044, 0.4, 0, 0.9), claw, None, (strands(12)[1], fibres(12)), 0.2)
    return dragon
