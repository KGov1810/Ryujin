import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, shingles, skin, spline, strands, tint, together, twin, unit, voxels

PEARL, NACRE, MIST, DUSK, SHADE, INK = '#e2d8ca', '#c8bdb9', '#948fa6', '#6c677d', '#433e51', '#17141c'
ROSE, MINT, SKY = '#cd9595', '#88b69d', '#88a8cd'
EMBER, ICE, GOLD, VENOM, JADE = '#9c4f3e', '#86abc0', '#a18648', '#6b4a8a', '#5c9679'
FLAME, FROST, FLASH, POISON, WIND = ('#cc6753', '#a8452f', '#73291f'), ('#66acd0', '#4785ab', '#2d5c7d'), ('#d2a95c', '#a97d3b', '#6f4f24'), ('#9065c4', '#6a4699', '#40296b'), ('#5cc29a', '#418f72', '#285c49')
HEAD = Frame((0, -1.02, 2.15), pitch=0.3, size=0.9)
SPINE, UNDER = -np.pi / 2, np.pi / 2
RISE = np.array((0, 0, 1.0))
AHEAD = np.array((0, -1.0, 0))
FRONT = np.array((0, -0.6, 0.8))
PLATE = 0.092

BODY = Tube([
    (0, -0.96, 2.16, 0.1), (0, -0.84, 2.24, 0.118), (0, -0.68, 2.22, 0.128), (0, -0.57, 2.06, 0.134), (0, -0.53, 1.85, 0.148), (0, -0.57, 1.62, 0.18), (0, -0.59, 1.38, 0.24),
    (0, -0.48, 1.17, 0.3), (0, -0.24, 1.1, 0.27), (0, 0.03, 1.13, 0.205), (0, 0.28, 1.15, 0.18), (0, 0.5, 1.12, 0.185), (0, 0.69, 1.03, 0.16), (0, 0.86, 0.96, 0.12),
], 280)
OUT = 0.32
PAW = 1.2
FORE = ((1, -0.72), (-1, -0.5))
HIND = ((1, 0.36), (-1, 0.56))
LEANS = (-1.47, -0.74, 0.08, 0.8, 1.5)


def rowof(*place):
    return float(BODY.where(np.array([place], float))[0][0])


NAPE, THROAT, CHEST, WAIST, RUMP = rowof(0, -0.84, 2.24), rowof(0, -0.53, 1.85), rowof(0, -0.59, 1.38), rowof(0, 0.2, 1.14), rowof(0, 0.69, 1.03)
SCALES = shingles(BODY, 0.1, 1.45)
LIMBS = [Tube([(side * 0.18, -0.44, 1.3, 0.16), (side * 0.25, -0.38, 1.0, 0.19), (side * 0.33, y + 0.3, 0.71, 0.14), (side * 0.33, y + 0.18, 0.46, 0.12), (side * OUT, y + 0.06, 0.23, 0.08), (side * OUT, y - 0.05, 0.08, 0.09)], 70) for side, y in FORE]
LIMBS += [Tube([(side * 0.14, 0.52, 1.14, 0.2), (side * 0.24, 0.4, 0.92, 0.23), (side * 0.345, y - 0.17, 0.62, 0.15), (side * 0.335, y + 0.05, 0.47, 0.11), (side * OUT, y + 0.22, 0.34, 0.08), (side * OUT, y + 0.06, 0.1, 0.08)], 80) for side, y in HIND]
GRAIN = [shingles(leg, 0.085, 1.4) for leg in LIMBS]


def route(lean):
    x, z, bend = np.sin(lean), np.cos(lean), 1 if lean > 0 else -1
    points = [(0, 0.64, 1.02, 0.15), (0.1 * x, 0.86, 0.94, 0.14), (0.38 * x - 0.03 * bend, 1.08, 0.79 + 0.12 * z, 0.122), (0.8 * x + 0.05 * bend, 1.24 + 0.1 * z, 0.74 + 0.4 * z, 0.102), (1.02 * x + 0.13 * bend, 1.28 + 0.26 * z, 0.84 + 0.6 * z, 0.088), (1.16 * x + 0.08 * bend, 1.2 + 0.36 * z, 1.02 + 0.76 * z, 0.09), (1.26 * x + 0.04 * bend, 1.12 + 0.46 * z, 1.14 + 0.88 * z, 0.086)]
    last = np.array(points[-1][:3])
    way = last - points[-2][:3]
    way = unit(way - FRONT * (way @ FRONT))
    return [*points, (*(last + way * 0.15), 0.07)]


TAILS = [Tube(route(lean), 220) for lean in LEANS]


def toes(at, way, size):
    side = np.cross(way, RISE)
    return [(at + size * (side * a * 0.62 + way * b * 0.5 - RISE * 0.01), at + size * (side * a + way * b - RISE * 0.05)) for a, b in ((-0.115, 0.17), (0.0, 0.235), (0.115, 0.175))]


def paw(P, at, size=PAW):
    fingers = [blend(0.01, limb(P, at, knob, 0.05 * size, 0.044 * size), ball(P, knob, 0.049 * size), limb(P, knob, tip, 0.041 * size, 0.032 * size), ball(P, tip, np.array((0.035, 0.044, 0.036)) * size)) for knob, tip in toes(at, AHEAD, size)]
    return blend(0.008, ball(P, at, np.array((0.085, 0.1, 0.075)) * size), limb(P, at, at - AHEAD * 0.13 * size - RISE * 0.03 * size, 0.052 * size, 0.034 * size), *fingers)


def legs(P):
    parts = []
    for side, y in FORE:
        elbow, wrist, foot = (side * 0.33, y + 0.31, 0.72), (side * OUT, y + 0.07, 0.23), np.array((side * OUT, y, 0.1))
        parts.append(blend(0.016,
            blend(0.03, ball(P, (side * 0.205, -0.43, 1.06), (0.17, 0.235, 0.33)), limb(P, (side * 0.24, -0.38, 0.98), elbow, 0.175, 0.115)),
            ball(P, (side * 0.275, -0.5, 1.0), (0.11, 0.13, 0.2)), ball(P, (side * 0.315, y * 0.5 - 0.02, 0.84), (0.1, 0.14, 0.17)), ball(P, (side * 0.34, y + 0.395, 0.735), (0.06, 0.08, 0.075)),
            limb(P, elbow, wrist, 0.115, 0.078), ball(P, (side * 0.375, y + 0.22, 0.54), (0.085, 0.115, 0.165)), ball(P, (side * 0.29, y + 0.25, 0.52), (0.078, 0.1, 0.15)),
            ball(P, (side * OUT, y + 0.07, 0.225), (0.092, 0.086, 0.064)), limb(P, wrist, foot, 0.076, 0.086), paw(P, foot)))
    for side, y in HIND:
        knee, hock, foot = (side * 0.35, y - 0.19, 0.62), (side * OUT, y + 0.23, 0.35), np.array((side * OUT, y, 0.1))
        parts.append(blend(0.016,
            blend(0.03, ball(P, (side * 0.18, 0.46, 0.97), (0.175, 0.28, 0.29)), limb(P, (side * 0.23, 0.38, 0.92), knee, 0.21, 0.125)),
            ball(P, (side * 0.3, y * 0.6 + 0.1, 0.82), (0.13, 0.2, 0.21)), ball(P, (side * 0.3, y * 0.5 + 0.34, 0.8), (0.09, 0.13, 0.19)), ball(P, (side * 0.365, y - 0.215, 0.63), (0.095, 0.085, 0.09)),
            limb(P, knee, hock, 0.11, 0.07), ball(P, (side * 0.355, y + 0.01, 0.53), (0.096, 0.14, 0.12)), ball(P, (side * OUT, y + 0.265, 0.37), (0.064, 0.072, 0.078)),
            limb(P, hock, foot, 0.076, 0.082), ball(P, (side * OUT, y + 0.06, 0.18), (0.086, 0.08, 0.062)), paw(P, foot)))
    return blend(0.02, *parts)


def trunk(P):
    Q = twin(P)
    roots = [limb(P, a[:3], b[:3], a[3] - 0.012, b[3] - 0.03) for lean in LEANS for a, b in zip(route(lean)[:2], route(lean)[1:3])]
    return blend(0.05, blend(0.045, BODY.field(P), ball(Q, (0.1, -0.56, 1.14), (0.15, 0.2, 0.27)), ball(Q, (0.1, -0.16, 1.07), (0.14, 0.31, 0.2)), limb(Q, (0.05, -0.56, 2.0), (0.13, -0.56, 1.32), 0.085, 0.12), ball(Q, (0.09, 0.5, 1.1), (0.12, 0.26, 0.16))), blend(0.03, *roots))


def flesh(P):
    return blend(0.03, trunk(P), legs(P))


def width(along):
    return np.interp(along, (0, NAPE, THROAT, CHEST, WAIST, RUMP, 1), (1.15, 1.05, 0.95, 0.72, 0.85, 0.75, 0.6))


def read(place):
    P = place.T.astype('f')
    apart = legs(P) - trunk(P)
    along, turn, _ = BODY.where(place)
    limbs = ease(0.006, -0.006, apart)
    front = np.abs((turn - UNDER + np.pi) % TAU - np.pi)
    belly = ease(width(along) + 0.025, width(along) - 0.025, front) * (1 - limbs)
    height, seed = SCALES(place)
    found = [leg.where(place) for leg in LIMBS]
    reach = np.stack([away - leg._read(leg.radius, share) for leg, (share, _, away) in zip(LIMBS, found)]).argmin(0)
    for k, grain in enumerate(GRAIN):
        mine = (reach == k) & (limbs > 0.5)
        if mine.any():
            height[mine], seed[mine] = grain(place[mine])
    far = np.choose(reach, [share for share, _, _ in found])
    seam = np.maximum(ease(0.022, 0.004, np.abs(apart)), ease(0.045, 0.015, np.abs(front - width(along))) * (1 - limbs))
    row = along * BODY.length / PLATE + 0.5 * front**2
    return along, front, belly, limbs, height, seed, seam, row - np.floor(row), np.where(belly > 0.5, 1, ease(0.004, 0.03, np.abs(apart))), far, limbs * ease(0.2, 0.11, place[:, 2])


def relief(place, normal):
    along, front, belly, limbs, height, seed, seam, step, clear, far, paws = read(place)
    ribs = np.sin((along * BODY.length - 0.35 * front) / 0.105 * TAU) * ease(CHEST + 0.04, CHEST + 0.1, along) * ease(WAIST + 0.03, WAIST - 0.03, along) * ease(0.75, 1.1, front) * ease(2.3, 1.8, front) * (1 - limbs)
    return (0.0125 * height - 0.005 * seam + 0.009 * ribs) * (1 - belly) * (1 - paws) * clear + belly * ease(0.0, 0.3, width(along) - front) * 0.02 * ease(0, 0.8, step) * ease(1, 0.84, step)


def sheen(place, seed):
    flow = (clouded(place * 1.5, 51) * 2.6 + 0.3 * seed + 0.25 * place[:, 2]) % 1 * 3
    weight = [np.clip(1 - np.abs((flow - k + 1.5) % 3 - 1.5), 0, 1)[:, None] for k in range(3)]
    return sum(w * tint(c) for w, c in zip(weight, (ROSE, MINT, SKY)))


def muted(color):
    top = color.max(1, keepdims=True)
    share = 1 - color.min(1, keepdims=True) / np.maximum(top, 1e-4)
    calm = top - (top - color) * np.minimum(1, 0.37 / np.maximum(share, 1e-4))
    return color + (calm - color) * ease(0.52, 0.57, top)


def scaly(color, hollow, height, seed, shown):
    color = color * (1 + 0.1 * (seed - 0.5))[:, None]
    color = mixed(color, hollow, (ease(1.0, 0.5, height) * 0.8 + 0.16) * shown)
    color = mixed(color, hollow * (0.56, 0.52, 0.6), ease(0.62, 0.4, height) * shown * 0.8)
    return mixed(color, tint('#f3ece0'), ease(0.9, 0.99, height) * shown * 0.55)


def hide(place, normal):
    along, front, belly, limbs, height, seed, seam, step, clear, far, paws = read(place)
    spots = clouded(place * 1.9, 3)
    trunk_share = ease(1.1, 2.7, front) * 1.15
    share = trunk_share + (np.interp(far, (0, 0.3, 0.55, 0.75, 0.9, 1), (0.5, 0.2, 0.12, 0.5, 0.95, 1.2)) - trunk_share) * limbs + 0.3 * (spots - 0.5)
    color = mixed(mixed(PEARL, NACRE, ease(0.0, 0.4, share)), tint(MIST), ease(0.35, 1.0, share) * 0.95)
    hollow = sheen(place, seed)
    color = mixed(color, hollow, 0.16 + 0.22 * ease(0.3, 0.9, share))
    color = scaly(color, hollow, height, seed, (1 - paws) * clear)
    near, gap = cracks(place * 20, 6)
    color = mixed(color, tint(DUSK), paws * (0.35 + 0.5 * ease(0.14, 0.03, gap)))
    under = mixed(tint(NACRE) * 0.6 + hollow * 0.4, tint('#ead8bd'), 0.1 + 0.95 * step + 0.5 * (spots - 0.5))
    under = mixed(under, tint(DUSK), ease(0.17, 0.02, step) * 0.8 + ease(-0.25, -0.04, front - width(along)) * 0.3)
    return mixed(mixed(color, under, belly), tint(SHADE), seam * 0.28)


SKULL = Tube([(0, -0.68, -0.05, 0.05), (0, -0.5, -0.045, 0.055), (0, -0.3, -0.02, 0.085), (0, -0.1, 0.01, 0.13), (0, 0.1, 0.03, 0.14), (0, 0.36, 0.02, 0.13)], 120)
FACET = shingles(SKULL, 0.043, 1.5)


def lips(y):
    return -0.083 + 0.012 * np.sin((y + 0.6) * 11) * ease(-0.62, -0.5, y) + 0.022 * ease(-0.2, -0.04, y)


def skull(P):
    Q = twin(P)
    x, y, z = Q
    head = blend(0.035,
        ball(Q, (0, 0.06, 0.045), (0.132, 0.22, 0.128)),
        limb(Q, (0, -0.06, 0.035), (0, -0.3, -0.012), 0.104, 0.062), limb(Q, (0, -0.3, -0.012), (0, -0.54, -0.04), 0.062, 0.046),
        ball(Q, (0, -0.57, -0.036), (0.054, 0.06, 0.04)),
        ball(Q, (0.083, 0.07, -0.05), (0.066, 0.15, 0.086)))
    jaw = blend(0.022, limb(Q, (0.084, 0.09, -0.112), (0.022, -0.5, -0.118), 0.044, 0.022), limb(Q, (0, 0.05, -0.12), (0, -0.52, -0.12), 0.056, 0.028))
    head = blend(0.008, head, jaw)
    head = blend(0.011, head,
        limb(Q, (0.03, -0.37, 0.034), (0.086, -0.21, 0.09), 0.009, 0.017), limb(Q, (0.086, -0.21, 0.09), (0.138, -0.07, 0.108), 0.018, 0.021), limb(Q, (0.138, -0.07, 0.108), (0.17, 0.1, 0.112), 0.021, 0.015), limb(Q, (0.17, 0.1, 0.112), (0.195, 0.2, 0.125), 0.015, 0.005),
        limb(Q, (0.05, -0.4, -0.044), (0.122, -0.08, -0.024), 0.011, 0.021), limb(Q, (0.122, -0.08, -0.024), (0.155, 0.08, -0.03), 0.021, 0.021), limb(Q, (0.155, 0.08, -0.03), (0.19, 0.22, -0.045), 0.021, 0.005),
        limb(Q, (0.1, 0.07, -0.13), (0.15, 0.25, -0.18), 0.032, 0.005),
        limb(Q, (0, -0.52, 0.002), (0, -0.28, 0.062), 0.01, 0.018), limb(Q, (0, -0.28, 0.062), (0, -0.02, 0.165), 0.018, 0.026),
        limb(Q, (0.03, -0.615, -0.016), (0.044, -0.54, 0.004), 0.017, 0.016), ball(Q, (0, -0.53, -0.145), (0.024, 0.05, 0.02)))
    head = carve(0.009, head, limb(Q, (0.113, -0.235, 0.032), (0.143, -0.085, 0.05), 0.022, 0.022))
    head = blend(0.005, head, limb(Q, (0.083, -0.235, 0.012), (0.13, -0.15, 0.007), 0.006, 0.01), limb(Q, (0.13, -0.15, 0.007), (0.152, -0.055, 0.03), 0.01, 0.007))
    head = carve(0.005, head, limb(Q, (0.046, -0.63, -0.02), (0.058, -0.585, -0.004), 0.008, 0.004))
    return carve(0.006, head, np.maximum(np.abs(z - lips(y)) - 0.005, np.maximum(y + 0.05, 0.03 - np.hypot(x, np.minimum(y + 0.55, 0)))))


EYE, BALL = np.array((0.109, -0.148, 0.041)), np.array((0.038, 0.053, 0.03))


def lidded(place):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    return np.sqrt(((y + 0.14) / 0.082) ** 2 + ((z - 0.04 - 0.17 * (y + 0.14)) / 0.033) ** 2)


def bare(place):
    return ease(1.5, 2.2, lidded(place)) * ease(-0.5, -0.36, place[:, 1]) * ease(0.012, 0.03, np.abs(place[:, 2] - lips(place[:, 1])))


def grained(place, normal):
    return 0.0055 * FACET(place)[0] * bare(place)


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    height, seed = FACET(place)
    hollow = sheen(place * 1.6, seed)
    color = mixed(PEARL, NACRE, ease(0.1, 0.8, 0.5 - 0.3 * normal[:, 2] + 0.5 * (spots - 0.5) + 0.3 * ease(0.0, 0.25, y)))
    color = mixed(color, hollow, 0.2 + 0.25 * ease(0.1, 0.02, z + 0.1 * y))
    color = scaly(color, hollow, height, seed, bare(place))
    color = mixed(color, tint(MIST), ease(0.075, 0.0, x - 0.25 * np.clip(y + 0.15, 0, 1)) * ease(-0.34, 0.05, y) * ease(0.02, 0.08, z) * 0.7)
    color = mixed(color, tint(MIST), ease(-0.38, -0.6, y) * ease(-0.06, 0.0, z) * 0.75)
    color = mixed(color, tint(DUSK), ease(-0.56, -0.64, y) * ease(-0.07, -0.03, z) * 0.6)
    color = mixed(color, tint('#ddbfbb'), ease(-0.095, -0.12, z) * 0.5)
    brow = np.interp(y, (-0.37, -0.21, -0.07, 0.1, 0.2), (0.046, 0.108, 0.13, 0.128, 0.13))
    color = mixed(color, tint(DUSK), ease(0.018, 0.006, np.abs(z - brow + 0.03)) * ease(-0.36, -0.24, y) * ease(0.06, 0.09, x) * 0.5)
    ridged = ease(0.034, 0.012, np.abs(z - brow)) * ease(0.035, 0.055, x - 0.25 * (y + 0.37))
    color = mixed(color, mixed(MIST, DUSK, ease(-0.15, 0.15, y)), ridged * ease(-0.38, -0.2, y) * 0.8)
    cheek = np.interp(y, (-0.4, -0.08, 0.08, 0.22), (-0.044, -0.024, -0.03, -0.045))
    color = mixed(color, tint(DUSK), ease(0.026, 0.01, np.abs(z - cheek)) * ease(0.0, 0.18, y) * ease(0.1, 0.13, x) * 0.7)
    away = lidded(place)
    color = mixed(color, tint(DUSK), ease(2.6, 1.2, away) * ease(0.06, 0.085, x) * 0.75)
    color = mixed(color, tint(INK), ease(1.06, 0.9, away) * ease(0.06, 0.08, x) * 0.96)
    sweep = np.abs(z - 0.062 - 0.3 * (y + 0.07)) / np.interp(y, (-0.07, 0.1), (0.018, 0.005))
    color = mixed(color, tint(INK), ease(1.2, 0.7, sweep) * ease(-0.1, -0.07, y) * ease(0.1, 0.07, y) * ease(0.08, 0.1, x) * 0.85)
    tear = np.abs(z - 0.01 - 0.16 * (y + 0.22)) / 0.009
    color = mixed(color, tint(INK), ease(1.2, 0.6, tear) * ease(-0.31, -0.25, y) * ease(-0.19, -0.21, y) * ease(0.04, 0.06, x) * 0.8)
    color = mixed(color, tint(INK), ease(1.0, 0.45, np.abs(z - lips(y)) / np.interp(y, (-0.35, -0.08), (0.011, 0.007))) * ease(-0.04, -0.09, y) * 0.92)
    nose = np.clip((y + 0.63) / 0.045, 0, 1)
    slit = np.sqrt((0.5 * (x - 0.046 - 0.012 * nose)) ** 2 + (z + 0.02 - 0.016 * nose) ** 2 + (0.8 * (y + 0.63 - 0.045 * nose)) ** 2)
    return mixed(color, tint(INK), ease(0.012, 0.007, slit))


def gaze(place, normal):
    away = unit((np.column_stack([np.abs(place[:, 0]), place[:, 1:]]) - EYE) / BALL)
    ahead = unit(np.array((0.72, -0.69, 0.06)))
    aside = unit(np.cross(ahead, RISE))
    a, b = away @ aside, away @ np.cross(aside, ahead)
    round = np.where(away @ ahead > 0, np.hypot(a, b), 2)
    color = mixed('#f4e4bd', '#c0a06c', ease(0.25, 0.85, round))
    color = mixed(color, tint(INK), np.maximum(ease(0.24, 0.15, np.hypot(a, b * 0.34)), ease(0.84, 0.94, round)))
    return mixed(color, tint('#fffaf0'), ease(0.3, 0.2, np.hypot(a - 0.26, b - 0.3)))


def gathered(*made):
    return together(*(mesh for mesh, _ in made)), tuple(np.concatenate([traits for _, traits in made], 1))


def mirrored(made):
    mesh, traits = made
    return pair(mesh), tuple(np.tile(trait, 2) for trait in traits)


def lock(root, way, top, long, wide, own=0.0, sway=0.0, rise=0.1, sag=0.1, flat=0.42, count=20, sides=12):
    t = np.linspace(0, 1, count)
    way, top = unit(np.asarray(way, float)), np.asarray(top, float)
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    line = np.asarray(root, float) + long * (way * t[:, None] + up * (rise * np.sin(t * 4))[:, None] + side * (sway * np.sin(t * 4.6) * t**0.5)[:, None] - RISE * (sag * t**2)[:, None])
    tube = Tube(np.column_stack([line, wide * np.interp(t, (0, 0.15, 0.35, 0.6, 0.85, 1), (0.5, 0.9, 1, 0.78, 0.38, 0.06))]), count, side, flat)
    turn = np.append(np.tile(np.arange(sides) * TAU / sides, count), (0, 0))
    share = np.append(t.repeat(sides), (0, 1))
    return skin(tube, sides), np.stack([share, np.cos(turn), np.sin(turn), np.full(len(turn), own), np.full(len(turn), (abs(line[0]) @ (37.1, 51.7, 83.3)) % 1)])


def fibre(color, share, cos, sin, seed, deep):
    line = fuzz(np.stack([cos * 4.5 + seed * 50, share * 1.5, np.sign(sin) * 3], 1), 4)
    color = mixed(color, color * 0.62, ease(0.42, 0.22, line) * deep)
    color = mixed(color, color**0.72, ease(0.6, 0.78, line) * deep * 0.7)
    color = mixed(color, color * 0.6, ease(0.3, 0.02, share) * 0.45)
    return mixed(color, color * 0.7, ease(-0.2, -0.7, sin) * 0.5)


HUES = tuple(tint(hue) for hue in ('#92402d', '#c9a673', '#47896c', '#93bed2', '#5f4380'))


def silk(place, normal, share, cos, sin, own, seed):
    hue = np.array(HUES)[np.clip(np.round(own).astype(int), 0, 4)]
    color = mixed(hue * 0.42, hue, ease(0.05, 0.4, share)) * (1 + 0.12 * (seed - 0.5))[:, None]
    color = mixed(color, hue * 0.6 + tint(PEARL) * 0.4, ease(0.55, 1.0, share) * 0.8)
    return muted(fibre(color, 0.3 + 0.7 * share, cos, sin, seed, 0.5))


def quill(place, normal, share, cos, sin, own, seed):
    color = mixed(mixed(DUSK, MIST, 0.4 + 0.5 * seed), tint(PEARL), ease(0.25, 0.8, share))
    return fibre(color, share, cos, sin, seed, 0.45)


def dyed(hue):
    def paint(place, normal, share, cos, sin, own, seed):
        full = ease(0.3, 0.85, own + 0.25 * share)
        color = mixed(mixed('#b9b0b6', NACRE, ease(0.0, 0.4, share)), mixed(tint(hue) * 0.9, tint(hue) ** 0.85, ease(0.0, 0.6, share)), full)
        color = mixed(color, tint(PEARL), ease(0.6, 1.0, share) * (0.75 - 0.4 * full))
        return muted(fibre(color, 0.15 + 0.85 * share, cos, np.abs(sin), seed, 0.4))
    return paint


def combed(u, turn, long, wide, lift, **bend):
    out = BODY.out(u, turn)[0]
    return lock(BODY.at(u, turn, -0.03)[0], BODY.ahead([u])[0] + out * lift, out, long, wide, np.clip(u // 0.076, 0, 4), **bend)


def mane():
    made = []
    for k, u in enumerate(np.linspace(0.03, 0.37, 11)):
        size = np.interp(u, (0, 0.14, 0.3, 0.4), (0.4, 0.56, 0.48, 0.34))
        made.append(combed(u, SPINE + 0.14 * (-1) ** k, size, 0.07, 0.62, sway=0.07 * (-1) ** k, sag=0.0))
        if u < 0.34:
            made += [combed(u + 0.016, SPINE + side * 0.66, size * 0.9, 0.064, 0.44, sway=0.07 * side, sag=0.05) for side in (1, -1)]
        if u < 0.3:
            made += [combed(u + 0.004, SPINE + side * 1.18, size * 0.72, 0.056, 0.32, sway=0.05 * side, sag=0.08) for side in (1, -1)]
        if u < 0.16:
            made += [combed(u + 0.012, SPINE + side * 1.62, size * 0.55, 0.046, 0.26, sway=0.05 * side, sag=0.08) for side in (1, -1)]
    return gathered(*made)


def crown():
    return gathered(*(lock((x * 0.05, 0.06 + 0.02 * abs(x), 0.15 - 0.02 * abs(x)), (x * 0.24, 1, 0.5 - 0.13 * abs(x)), (x * 0.3, -0.3, 1), 0.62 - 0.05 * abs(x), 0.058, 0, 0.05 * x, 0.1, 0.0) for x in (-2, -1, 0, 1, 2)))


def crest():
    return gathered(*(lock(BODY.at(u, SPINE, -0.03)[0], BODY.ahead([u])[0] + BODY.out(u, SPINE)[0] * 0.55, BODY.out(u, SPINE)[0], np.interp(u, (0.4, 0.95), (0.29, 0.2)), 0.07, u, rise=0.05, sag=0, flat=0.3) for u in np.linspace(0.41, 0.93, 11)))


def facing(tube, u):
    way = tube.ahead([u])[0]
    out = unit(FRONT - way * (way @ FRONT))
    return tube._read(tube.middle, np.array([u]))[0], tube._read(tube.radius, np.array([u]))[0], way, out


def ridge(tube):
    made = []
    for u in np.linspace(0.2, 0.84, 8):
        middle, thick, way, out = facing(tube, u)
        made.append(lock(middle + out * (thick - 0.022), way + out * np.interp(u, (0.5, 0.9), (0.46, 0.36)), out, np.interp(u, (0.2, 0.6, 0.86), (0.33, 0.27, 0.24)), 0.07, u, 0, 0.05, 0, 0.42, 14, 10))
    for u, turns, size in ((0.86, (1.05, -1.05, 2.1, -2.1, np.pi), 0.19),):
        middle, thick, way, out = facing(tube, u)
        side = np.cross(way, out)
        for turn in turns:
            away = out * np.cos(turn) + side * np.sin(turn)
            made.append(lock(middle + away * (thick - 0.026), way + away * 0.2, away, size, 0.052, u, 0, 0.04, 0, 0.4, 14, 10))
    return gathered(*made)


def bark(tube, hue):
    grain = shingles(tube, 0.07, 1.45)

    def traced(place):
        along, turn, _ = tube.where(place)
        way, out = tube.ahead(along), tube.out(along, turn)
        lower = -(out * unit(FRONT - way * (way @ FRONT)[:, None])).sum(1)
        row = along * tube.length / 0.075 - 0.9 * (1 - lower)
        return along, ease(0.56, 0.62, lower), row - np.floor(row), ease(0.1, 0.03, np.abs(lower - 0.59))

    def raised(place, normal):
        along, belly, step, seam = traced(place)
        return 0.008 * grain(place)[0] * (1 - belly) + belly * 0.012 * ease(0, 0.8, step) * ease(1, 0.84, step) - 0.005 * seam

    def paint(place, normal):
        along, belly, step, seam = traced(place)
        height, seed = grain(place)
        full = ease(0.28, 0.92, along + 0.1 * (seed - 0.5) + 0.12 * (clouded(place * 3, 8) - 0.5))[:, None]
        hollow = sheen(place, seed)
        color = scaly(mixed(PEARL, NACRE, 0.3 + 0.8 * (clouded(place * 2, 3) - 0.3)), hollow, height, seed, 0.9 * np.ones(len(place)))
        deep = mixed(tint(hue) * 0.5, tint(hue), ease(0.45, 0.85, height)) * (1 + 0.14 * (seed - 0.5))[:, None]
        deep = mixed(deep, tint(hue) ** 0.7, ease(0.86, 0.99, height) * 0.6)
        color = color + (deep - color) * full
        under = mixed(hollow, tint(PEARL), 0.3 + 0.7 * step)
        under = under + (mixed(tint(hue) * 0.8, tint(hue) ** 0.6, step) - under) * full * 0.8
        under = mixed(under, under * 0.45, ease(0.17, 0.02, step) * 0.8)
        return muted(mixed(mixed(color, under, belly), color * 0.5, seam * 0.5))
    return paint, raised


class Standing:
    def __init__(self, tube):
        self.at = tube.middle[-1]
        way = unit(tube.way[-1] - FRONT * (FRONT @ tube.way[-1]))
        self.turn = np.stack([np.cross(way, FRONT), way, FRONT], 1)

    def grown(self, field, paint, hue, low, high, step=0.0095):
        mesh = voxels(field, low, high, step)
        place = np.empty(len(mesh.vertices) * 3, 'f')
        mesh.vertices.foreach_get('co', place)
        mesh.vertices.foreach_set('co', (place.reshape(-1, 3) @ self.turn.T + self.at).astype('f').ravel())
        mesh.update()

        def brushed(place, normal):
            spot = (place - self.at) @ self.turn
            rise = spot[:, 1] + 0.06 * (fuzz(spot * 22, 3) - 0.5)
            color = paint(spot, normal @ self.turn) * (0.55 + 0.45 * ease(-0.02, 0.24, rise))[:, None]
            return mixed(muted(tint(hue) * np.full_like(place, 0.8)), color, ease(-0.06, 0.05, rise))
        return mesh, brushed


def chain(P, points, count=14, soft=0.008):
    line = spline(points, count)
    return blend(soft, *(limb(P, a[:3], b[:3], a[3], b[3]) for a, b in zip(line, line[1:])))


TONGUES = (
    ((0, -0.12, 0, 0.066), (0.01, 0.08, 0, 0.1), (0.06, 0.25, 0.01, 0.086), (0.01, 0.42, 0.02, 0.054), (0.03, 0.56, 0.02, 0.028), (0.12, 0.67, 0.0, 0.005)),
    ((-0.02, -0.08, 0, 0.055), (-0.11, 0.07, 0.01, 0.062), (-0.16, 0.22, 0.02, 0.046), (-0.11, 0.35, 0.02, 0.028), (-0.17, 0.48, 0.02, 0.005)),
    ((0.02, -0.08, 0, 0.055), (0.12, 0.04, 0.01, 0.056), (0.18, 0.16, 0.02, 0.041), (0.155, 0.28, 0.03, 0.025), (0.21, 0.39, 0.02, 0.005)),
    ((0, -0.06, 0.03, 0.055), (-0.04, 0.1, 0.1, 0.056), (-0.07, 0.24, 0.125, 0.036), (-0.02, 0.36, 0.15, 0.005)),
    ((0, -0.06, -0.03, 0.055), (0.04, 0.12, -0.09, 0.056), (0.08, 0.28, -0.11, 0.036), (0.03, 0.42, -0.14, 0.005)))


def flame(P):
    return blend(0.012, *(chain(P, tongue) for tongue in TONGUES))


def burning(place, normal):
    lick = fuzz(np.stack([place[:, 0] * 26 + 1.5 * np.sin(place[:, 1] * 12), place[:, 1] * 4, place[:, 2] * 26], 1), 3)
    color = mixed(FLAME[1], FLAME[0], ease(0.3, 0.6, lick))
    color = mixed(color, tint('#d98f6b'), ease(0.55, 0.8, lick) * ease(0.5, 0.15, place[:, 1]) * 0.8)
    color = mixed(color, tint(FLAME[2]), ease(0.34, 0.16, lick) * 0.75)
    return mixed(color, tint('#dfa48c'), ease(0.38, 0.66, place[:, 1]) * 0.55)


def prism(at, lean, tilt, long, wide, spin):
    way = unit(np.array((np.sin(lean) * np.cos(tilt), np.cos(lean) * np.cos(tilt), np.sin(tilt))))
    side = unit(np.cross(way, (0.1, 0, 1.0)))
    up = np.cross(way, side)
    turn = spin + np.arange(6) * TAU / 6
    return np.asarray(at, float), way, side * np.cos(turn)[:, None] + up * np.sin(turn)[:, None], long, wide


GEMS = [prism((0.0, -0.1, 0), 0.05, 0.05, 0.74, 0.098, 0.2), prism((0.02, -0.06, 0.0), 0.36, 0.1, 0.48, 0.07, 0.5), prism((-0.02, -0.06, 0), -0.35, -0.05, 0.45, 0.068, 0.1), prism((0, -0.04, 0.02), -0.1, 0.62, 0.42, 0.066, 0.3), prism((0, -0.04, -0.02), 0.12, -0.6, 0.42, 0.066, 0.0), prism((0.03, -0.04, 0), 0.72, -0.2, 0.26, 0.054, 0.4), prism((-0.03, -0.04, 0), -0.74, 0.15, 0.25, 0.054, 0.7)]


def facets(P):
    planes = []
    for at, way, sides, long, wide in GEMS:
        away = P - at.astype(P.dtype)[:, None]
        high, across = way.astype(P.dtype) @ away, sides.astype(P.dtype) @ away
        walls = across - wide * (0.8 + 0.2 * np.clip(high / (long * 0.6), 0, 1))
        planes.append(np.concatenate([walls, 0.86 * across + 0.5 * (high - long), -high[None] - 0.02]))
    return planes


def crystal(P):
    return blend(0.004, limb(P, (0, -0.16, 0), (0, 0.04, 0), 0.066, 0.08), *(planes.max(0) for planes in facets(P)))


def glassy(place, normal):
    planes = np.stack(facets(place.T))
    fields = planes.max(1)
    gem = fields.argmin(0)
    mine = planes[gem, :, np.arange(len(place))]
    order = np.sort(mine, axis=1)
    which = mine.argmax(1)
    shade = (which * 0.382 + gem * 0.27) % 1
    color = mixed(FROST[1], FROST[0], 0.1 + shade)
    core = clouded(place * 13, 6)
    color = mixed(color, tint(FROST[2]), ease(0.52, 0.3, core) * 0.6)
    color = mixed(color, tint('#94c4da'), ease(0.6, 0.75, core) * 0.5)
    return mixed(color, tint('#c3dde5'), ease(0.008, 0.002, order[:, -1] - order[:, -2]) * 0.75)


def outlined(points):
    points = np.array(points, float) * (1, 0.9, 1)
    flat, half = points[:, :2], points[:, 2:]
    ways = unit(np.diff(flat, axis=0))
    bends = unit(np.concatenate([ways[:1], ways[:-1] + ways[1:], ways[-1:]]))
    stretch = np.minimum(1 / (bends * np.concatenate([ways[:1], ways])).sum(1), 1.6)[:, None]
    out = np.column_stack([bends[:, 1], -bends[:, 0]]) * half * stretch
    return np.concatenate([flat + out, (flat - out)[::-1]])


FORKS = [(spin, outlined(points)) for spin, points in (
    (0.0, ((0, -0.17, 0.07), (-0.01, 0.0, 0.078), (0.13, 0.25, 0.092), (-0.09, 0.3, 0.088), (0.115, 0.56, 0.07), (-0.035, 0.6, 0.062), (0.1, 0.94, 0.003))),
    (0.0, ((0.0, 0.3, 0.045), (-0.18, 0.37, 0.046), (-0.15, 0.45, 0.036), (-0.2, 0.59, 0.003))))]


def edges(x, y, outline):
    far, inside = [], np.zeros(x.shape, bool)
    for (ax, ay), (bx, by) in zip(outline, np.roll(outline, -1, axis=0)):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        far.append(np.hypot(x - ax - dx * t, y - ay - dy * t))
        inside ^= ((ay > y) != (by > y)) & (x < dx * (y - ay) / (dy if dy else 1e-9) + ax)
    return np.stack(far), inside


def forked(P):
    for spin, outline in FORKS:
        x, z = P[0] * np.cos(spin) + P[2] * np.sin(spin), P[2] * np.cos(spin) - P[0] * np.sin(spin)
        far, inside = edges(x, P[1], outline)
        yield np.maximum(0.72 * np.where(inside, -far.min(0), far.min(0)) + 0.69 * np.abs(z), np.abs(z) - 0.08), far, z


def bolt(P):
    return blend(0.005, *(field for field, _, _ in forked(P)), limb(P, (0, -0.16, 0), (0, 0.0, 0), 0.066, 0.05))


def charged(place, normal):
    shade, rim, best = np.zeros(len(place)), np.ones(len(place)), np.full(len(place), 9.0)
    for k, (field, far, z) in enumerate(forked(place.T)):
        nearer = field < best
        order = np.sort(far, axis=0)
        shade = np.where(nearer, (far.argmin(0) * 0.382 + 0.3 * (z > 0) + 0.2 * k) % 1, shade)
        rim = np.where(nearer, np.minimum(order[1] - order[0], np.abs(z)), rim)
        best = np.where(nearer, field, best)
    color = mixed(FLASH[1], FLASH[0], 0.1 + shade)
    color = mixed(color, tint(FLASH[2]), ease(0.5, 0.28, clouded(place * 12, 2)) * 0.55)
    return mixed(color, tint('#e8d7ae'), ease(0.009, 0.002, rim) * 0.75)


CRESTS = [[(np.cos(a) * r, y, np.sin(a) * r, w) for a, r, y, w in ((turn, 0.02, -0.14, 0.055), (turn + 0.5, 0.1, -0.05, 0.058), (turn + 1.3, 0.17, 0.04, 0.05), (turn + 2.1, 0.178, 0.14, 0.038), (turn + 2.8, 0.18, 0.24, 0.024), (turn + 3.1, 0.2, 0.31, 0.005))] for turn in np.arange(3) * TAU / 3 + 1.2]


def drop(P):
    pearl = blend(0.04, ball(P, (0, 0.2, 0), 0.165), chain(P, ((0, 0.27, 0, 0.138), (0.0, 0.39, 0, 0.08), (0.02, 0.5, 0, 0.038), (0.06, 0.62, 0, 0.005))))
    return blend(0.008, pearl, limb(P, (0, -0.16, 0), (0, 0.06, 0), 0.066, 0.08), *(chain(P, crest) for crest in CRESTS))


def flowing(place, normal):
    swirl = np.arctan2(place[:, 2], place[:, 0]) + place[:, 1] * 3.5
    wave = np.min([chain(place.T, crest) for crest in CRESTS], axis=0)
    crest = ease(0.012, 0.002, wave)
    band = np.abs((swirl / TAU * 3 + 0.3 * clouded(place * 5, 5)) % 1 - 0.5) * 2
    color = mixed(POISON[1], POISON[0], ease(0.25, 0.6, clouded(place * 6, 4) + 0.5 * (place[:, 1] - 0.2)))
    color = mixed(color, tint('#b493dd'), ease(0.24, 0.08, band) * 0.7)
    color = mixed(color, tint(POISON[2]), ease(0.7, 0.95, band) * 0.5)
    color = mixed(color, tint('#c6aee2'), ease(0.42, 0.6, place[:, 1]) * 0.5)
    foam = mixed(POISON[2], '#cdb9e0', ease(-0.03, 0.28, place[:, 1]))
    return mixed(mixed(color, tint(POISON[2]), ease(0.045, 0.012, wave) * 0.6), foam, crest)


COIL = np.linspace(-0.9, TAU * 0.92, 26)
REACH = np.linspace(0.135, 0.046, 26)
BANDS = [spline(points, 40) for points in (
    [(0, -0.17, 0, 0.066), (-0.01, -0.07, 0, 0.058), *zip(0.08 - REACH * np.cos(COIL), 0.15 + REACH * np.sin(COIL), np.linspace(0, 0.07, 26), np.interp(COIL, (-0.9, 2.5, TAU * 0.92), (0.05, 0.043, 0.006)))],
    [(-0.01, -0.15, -0.01, 0.06), (-0.1, 0.01, -0.03, 0.05), (-0.155, 0.16, -0.045, 0.046), (-0.11, 0.31, -0.045, 0.041), (0.02, 0.39, -0.03, 0.033), (0.15, 0.385, -0.01, 0.021), (0.25, 0.31, 0.01, 0.004)],
    [(0.01, -0.15, 0.01, 0.06), (0.11, -0.095, 0.0, 0.048), (0.215, -0.02, -0.02, 0.042), (0.27, 0.1, -0.03, 0.03), (0.265, 0.23, -0.02, 0.004)])]


def streams(P):
    for line in BANDS:
        best = [np.full(P.shape[1], 9.0), np.zeros(P.shape[1]), np.zeros(P.shape[1])]
        for k, (a, b) in enumerate(zip(line, line[1:])):
            way = b[:2] - a[:2]
            t = np.clip(((P[0] - a[0]) * way[0] + (P[1] - a[1]) * way[1]) / max(way @ way, 1e-9), 0, 1)
            x, y, z, wide = (a[i] + (b[i] - a[i]) * t for i in range(4))
            far = np.hypot(P[0] - x, P[1] - y)
            field = 0.55 * (far - wide) + 0.83 * np.abs(P[2] - z)
            nearer = field < best[0]
            best = [np.where(nearer, new, old) for new, old in zip((field, (k + t) / (len(line) - 1), far / wide), best)]
        yield best


def swirl(P):
    return blend(0.004, *(field for field, _, _ in streams(P)), limb(P, (0, -0.18, 0), (0, -0.06, 0), 0.066, 0.05))


def windy(place, normal):
    bands = np.array(list(streams(place.T)))
    share, across = np.take_along_axis(bands, bands[:, :1].argmin(0)[None], 0)[0, 1:]
    flow = np.abs((across * 1.6 + 0.5 * np.sin(share * 9)) % 1 - 0.5) * 2
    color = mixed(WIND[1], WIND[0], ease(0.1, 0.5, share) * 0.8 + 0.5 * (clouded(place * 9, 3) - 0.3))
    color = mixed(color, tint(WIND[2]), ease(0.75, 0.95, flow) * 0.5)
    color = mixed(color, tint('#93d6b9'), ease(0.3, 0.1, flow) * 0.45)
    return mixed(color, tint('#c0e2d2'), np.maximum(ease(0.72, 0.95, across) * 0.6, ease(0.75, 1.0, share) * 0.45))


ENDS = (('flame', EMBER, flame, burning, (-0.28, -0.2, -0.22), (0.28, 0.7, 0.22)), ('crystal', ICE, crystal, glassy, (-0.36, -0.2, -0.32), (0.36, 0.7, 0.32)), ('bolt', GOLD, bolt, charged, (-0.28, -0.24, -0.24), (0.28, 0.92, 0.24)), ('drop', VENOM, drop, flowing, (-0.26, -0.24, -0.26), (0.26, 0.66, 0.26)), ('swirl', JADE, swirl, windy, (-0.24, -0.28, -0.14), (0.3, 0.52, 0.18)))


def horn(place, normal, share, cos, sin, own, seed):
    line = np.abs(np.sin(np.arctan2(sin, cos) * 2.5 + share * 9))
    far = share * own + 0.14 * (fuzz(np.stack([cos * 9, sin * 9, share * 5], 1), 5) - 0.5)
    color = mixed(mixed(SHADE, DUSK, ease(0.0, 0.35, far)), tint('#b9ab95'), ease(0.3, 0.62, far))
    color = mixed(color, tint('#efe4cb'), ease(0.6, 0.95, far))
    color = mixed(color, color * 0.55, ease(0.4, 0.1, line) * ease(1.0, 0.75, share) * 0.7)
    return mixed(color, color**0.8, ease(0.75, 0.95, line) * 0.5)


def traced(points, count, sides, own, flat=1.0):
    turn = np.append(np.tile(np.arange(sides) * TAU / sides, count), (0, 0))
    return skin(Tube(points, count, flat=flat), sides), np.stack([np.append(np.linspace(0, 1, count).repeat(sides), (0, 1)), np.cos(turn), np.sin(turn), np.full(len(turn), own), np.full(len(turn), 0.5)])


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    color = mixed(mixed(SHADE, '#a3927c', ease(0.05, 0.35, share + 0.15 * (line - 0.5))), tint('#eadfc6'), ease(0.3, 0.8, share))
    return mixed(color, color * 0.75, ease(0.45, 0.25, line) * 0.4)


def whisker(place, normal, share, cos, sin, own, seed):
    return mixed(mixed(DUSK, NACRE, ease(0.0, 0.35, share)), tint(PEARL), ease(0.4, 1.0, share))


def build():
    dragon = Sculpt()
    local = lambda paint: lambda place, normal, *traits: paint(HEAD.local(place), normal @ HEAD.turn, *traits)
    dragon.add('body', voxels(flesh, (-0.62, -1.25, -0.02), (0.62, 1.4, 2.5), 0.0115), hide, relief, wear=0.2)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.27, -0.72, -0.27), (0.27, 0.4, 0.3), 0.0068)), local(face), local(grained), wear=0.2)
    eye = pair(voxels(lambda P: ball(P, EYE, BALL), (0.04, -0.23, -0.02), (0.17, -0.06, 0.1), 0.004))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    mesh, traits = mirrored(gathered(
        traced([(0.075, 0.03, 0.12, 0.044), (0.11, 0.17, 0.25, 0.042), (0.18, 0.37, 0.33, 0.036), (0.235, 0.56, 0.42, 0.029), (0.2, 0.7, 0.6, 0.005)], 50, 16, 1.0),
        traced([(0.17, 0.34, 0.32, 0.03), (0.27, 0.42, 0.42, 0.026), (0.31, 0.44, 0.58, 0.005)], 26, 14, 1.0)))
    dragon.add('horns', HEAD.moved(mesh), horn, None, traits, 0.25)
    mesh, traits = mirrored(gathered(lock((0.125, 0.12, 0.025), (0.8, 1, 0.1), (0.6, -0.8, 0.3), 0.38, 0.064, 0.0, 0, 0.06, -0.12, 0.4), lock((0.135, 0.13, -0.03), (0.6, 1, -0.1), (1, -0.5, 0.1), 0.27, 0.05, 0.0, 0, 0.05, 0.0, 0.4), lock((0.115, 0.13, -0.1), (0.4, 1, -0.45), (1, -0.3, 0), 0.24, 0.044, 0.0, 0, 0.05, 0.0, 0.4)))
    dragon.add('ears', HEAD.moved(mesh), quill, None, traits, 0.25)
    mesh, traits = mirrored(traced([(0.044, -0.55, -0.04, 0.022), (0.095, -0.57, -0.075, 0.021), (0.14, -0.5, -0.15, 0.019), (0.15, -0.36, -0.235, 0.0175), (0.165, -0.2, -0.27, 0.016), (0.215, -0.07, -0.24, 0.012), (0.24, 0.0, -0.17, 0.004)], 44, 10, 1.0))
    dragon.add('whiskers', HEAD.moved(mesh), whisker, None, traits, 0)
    mesh, traits = gathered(lock((0, -0.46, -0.13), (0, 0.35, -1), (0, -1, 0), 0.2, 0.03, 0.1, flat=0.7), lock((0.03, -0.36, -0.13), (0.1, 0.5, -1), (0, -1, 0), 0.16, 0.028, 0.1, flat=0.7), lock((-0.03, -0.36, -0.13), (-0.1, 0.5, -1), (0, -1, 0), 0.16, 0.028, 0.1, flat=0.7))
    dragon.add('beard', HEAD.moved(mesh), quill, None, traits, 0.2)
    mesh, traits = crown()
    dragon.add('crown', HEAD.moved(mesh), silk, None, traits, 0.25)
    mesh, traits = mane()
    dragon.add('mane', mesh, silk, None, traits, 0.25)
    mesh, traits = crest()
    dragon.add('crest', mesh, quill, None, traits, 0.25)
    mesh, traits = gathered(*(lock((side * 0.3, y + behind, z), (side * 0.12, 1, rise), (0, -0.4, 1), long, 0.052, flat=0.4) for feet, spurs in ((FORE, ((0.4, 0.76, 0.45, 0.27), (0.33, 0.62, 0.1, 0.2))), (HIND, ((0.28, 0.41, 0.45, 0.24), (0.13, 0.55, 0.3, 0.18)))) for side, y in feet for behind, z, rise, long in spurs))
    dragon.add('spurs', mesh, quill, None, traits, 0.25)
    for tube, (name, hue, field, paint, low, high) in zip(TAILS, ENDS):
        scales, raised = bark(tube, hue)
        dragon.add(f'{name} tail', skin(tube, 40), scales, raised, wear=0.2)
        mesh, traits = ridge(tube)
        dragon.add(f'{name} ridge', mesh, dyed(hue), None, traits, 0.2)
        mesh, glow = Standing(tube).grown(field, paint, hue, low, high, 0.0085)
        dragon.add(name, mesh, glow, wear=0.3)
    tips = np.array([tip for feet in (FORE, HIND) for side, y in feet for _, tip in toes(np.array((side * OUT, y, 0.1)), AHEAD, PAW)])
    dragon.add('claws', locks(tips + (0, 0.03, 0.014), np.tile((0, -1, 0.15), (12, 1)), 0.2, 0.04, 0.35, 0, 0.9), claw, None, (strands(12)[1], fibres(12)), 0.2)
    return dragon
