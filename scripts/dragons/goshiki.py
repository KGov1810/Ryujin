import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, limb, locks, pair, rounded, shaped, skin, spline, together, unit, voxels

HEAD = Frame((0, -1.02, 2.15), pitch=0.3, size=0.9)
SPINE = -np.pi / 2
RISE = np.array((0, 0, 1.0))
AHEAD = np.array((0, -1.0, 0))
FRONT = np.array((0, -0.6, 0.8))

BODY = Tube([
    (0, -0.96, 2.16, 0.1), (0, -0.84, 2.24, 0.118), (0, -0.68, 2.22, 0.128), (0, -0.57, 2.06, 0.134), (0, -0.53, 1.85, 0.148), (0, -0.57, 1.62, 0.18), (0, -0.59, 1.38, 0.245),
    (0, -0.48, 1.16, 0.315), (0, -0.24, 1.08, 0.285), (0, 0.03, 1.1, 0.222), (0, 0.28, 1.13, 0.197), (0, 0.5, 1.11, 0.205), (0, 0.69, 1.03, 0.17), (0, 0.86, 0.96, 0.12),
], 240)
OUT = 0.32
PAW = 1.16
FORE = ((1, -0.72), (-1, -0.5))
HIND = ((1, 0.36), (-1, 0.56))
LEANS = (-1.34, -0.62, 0.42, 0.9, 1.44)


def grey(place, normal):
    return np.full_like(place, 0.6)


def toes(at, way, size):
    side = np.cross(way, RISE)
    return [(at + size * (side * a * 0.5 + way * b * 0.5 - RISE * 0.02), at + size * (side * a + way * b - RISE * 0.045)) for a, b in ((-0.115, 0.17), (0.0, 0.235), (0.115, 0.175))]


def paw(P, at, way, size=1.0):
    return blend(0.018, limb(P, at - way * 0.04 * size, at + way * 0.05 * size, 0.078 * size, 0.074 * size), limb(P, at, at - way * 0.14 * size - RISE * 0.03 * size, 0.05 * size, 0.024 * size), *(blend(0.01, limb(P, at, knuckle, 0.05 * size, 0.05 * size), limb(P, knuckle, tip, 0.05 * size, 0.034 * size)) for knuckle, tip in toes(at, way, size)))


def legs(P):
    parts = []
    for side, y in FORE:
        elbow, wrist, foot = (side * 0.325, y + 0.3, 0.71), (side * OUT, y + 0.06, 0.23), np.array((side * OUT, y, 0.1))
        parts.append(blend(0.04, ball(P, (side * 0.2, -0.42, 1.06), (0.195, 0.27, 0.36)), limb(P, (side * 0.23, -0.38, 1.0), elbow, 0.2, 0.145), limb(P, elbow, (side * 0.33, y + 0.44, 0.79), 0.095, 0.045), limb(P, elbow, wrist, 0.145, 0.076), ball(P, (side * 0.34, y + 0.215, 0.55), (0.132, 0.145, 0.15)), limb(P, wrist, foot, 0.078, 0.088), paw(P, foot, AHEAD, PAW)))
    for side, y in HIND:
        knee, hock, foot = (side * 0.345, y - 0.19, 0.61), (side * OUT, y + 0.22, 0.34), np.array((side * OUT, y, 0.1))
        parts.append(blend(0.04, ball(P, (side * 0.19, 0.45, 0.95), (0.2, 0.31, 0.34)), limb(P, (side * 0.22, 0.38, 0.9), knee, 0.25, 0.165), limb(P, knee, hock, 0.155, 0.078), ball(P, (side * 0.335, y - 0.02, 0.5), (0.11, 0.135, 0.14)), limb(P, hock, (side * OUT, y + 0.3, 0.42), 0.07, 0.036), limb(P, hock, foot, 0.084, 0.084), paw(P, foot, AHEAD, PAW)))
    return blend(0.03, *parts)


def flesh(P):
    return blend(0.06, BODY.field(P), legs(P), ball(P, (0, -0.5, 1.06), (0.25, 0.27, 0.35)))


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.06, 0.045), (0.135, 0.22, 0.13)),
        limb(Q, (0, -0.06, 0.03), (0, -0.32, -0.02), 0.108, 0.064), limb(Q, (0, -0.32, -0.02), (0, -0.55, -0.045), 0.064, 0.05),
        ball(Q, (0, -0.58, -0.035), (0.058, 0.062, 0.044)),
        ball(Q, (0.085, 0.07, -0.05), (0.07, 0.16, 0.085)))
    jaw = blend(0.025, limb(Q, (0.082, 0.09, -0.11), (0.022, -0.5, -0.125), 0.045, 0.026), limb(Q, (0, 0.05, -0.115), (0, -0.52, -0.125), 0.06, 0.03))
    head = blend(0.01, head, jaw)
    head = blend(0.018, head,
        limb(Q, (0.03, -0.36, 0.03), (0.12, -0.1, 0.112), 0.014, 0.036), limb(Q, (0.12, -0.1, 0.112), (0.18, 0.18, 0.18), 0.036, 0.008),
        limb(Q, (0.045, -0.4, -0.05), (0.13, -0.01, -0.04), 0.014, 0.034), limb(Q, (0.13, -0.01, -0.04), (0.19, 0.26, -0.03), 0.034, 0.008),
        limb(Q, (0, -0.5, 0.005), (0, -0.04, 0.16), 0.014, 0.03),
        ball(Q, (0.036, -0.59, -0.004), (0.026, 0.05, 0.026)))
    head = carve(0.012, head, ball(Q, (0.137, -0.14, 0.038), (0.046, 0.076, 0.03)))
    head = carve(0.007, head, ball(Q, (0.046, -0.63, -0.012), (0.013, 0.028, 0.011)))
    return carve(0.008, head, blend(0.01, limb(Q, (0.14, -0.02, -0.07), (0.07, -0.42, -0.096), 0.006, 0.008), limb(Q, (0.07, -0.42, -0.096), (0, -0.66, -0.085), 0.008, 0.008)))


def lock(root, way, top, long, wide, sway=0.0, rise=0.1, sag=0.1, flat=0.42, count=14):
    t = np.linspace(0, 1, count)
    way, top = unit(np.asarray(way, float)), np.asarray(top, float)
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    line = np.asarray(root, float) + long * (way * t[:, None] + up * (rise * np.sin(t * 4))[:, None] + side * (sway * np.sin(t * 4.6) * t**0.5)[:, None] - RISE * (sag * t**2)[:, None])
    return skin(Tube(np.column_stack([line, wide * np.interp(t, (0, 0.15, 0.35, 0.6, 0.85, 1), (0.5, 0.9, 1, 0.78, 0.38, 0.06))]), count, side, flat), 8)


def combed(u, turn, long, wide, lift, **bend):
    out = BODY.out(u, turn)[0]
    return lock(BODY.at(u, turn, -0.03)[0], BODY.ahead([u])[0] + out * lift, out, long, wide, **bend)


def mane():
    made = []
    for k, u in enumerate(np.linspace(0.03, 0.37, 9)):
        size = np.interp(u, (0, 0.14, 0.3, 0.4), (0.4, 0.56, 0.48, 0.32))
        made.append(combed(u, SPINE + 0.14 * (-1) ** k, size, 0.066, 0.62, sway=0.07 * (-1) ** k, sag=0.0))
        if u < 0.32:
            made += [combed(u + 0.018, SPINE + side * 0.72, size * 0.88, 0.06, 0.42, sway=0.07 * side, sag=0.05) for side in (1, -1)]
        if u < 0.24:
            made += [combed(u + 0.006, SPINE + side * 1.25, size * 0.66, 0.05, 0.3, sway=0.05 * side, sag=0.08) for side in (1, -1)]
    return together(*made)


def crown():
    return together(*(lock((x * 0.05, 0.06 + 0.02 * abs(x), 0.15 - 0.02 * abs(x)), (x * 0.24, 1, 0.5 - 0.17 * abs(x)), (x * 0.3, -0.3, 1), 0.62 - 0.05 * abs(x), 0.056, 0.05 * x, 0.1, 0.0) for x in (-2, -1, 0, 1, 2)))


def crest():
    return together(*(combed(u, SPINE, np.interp(u, (0.4, 0.95), (0.27, 0.19)), 0.07, 0.55, rise=0.05, sag=0, flat=0.3) for u in np.linspace(0.4, 0.95, 10)))


def tail(k, lean):
    x, z, bend = np.sin(lean), np.cos(lean), 1 if lean > 0 else -1
    points = [(0, 0.64, 1.02, 0.15), (0.1 * x, 0.86, 0.94, 0.145), (0.38 * x - 0.03 * bend, 1.08, 0.79 + 0.12 * z, 0.126), (0.8 * x + 0.05 * bend, 1.24 + 0.1 * z, 0.74 + 0.4 * z, 0.102), (1.06 * x + 0.13 * bend, 1.28 + 0.26 * z, 0.84 + 0.6 * z, 0.086), (1.22 * x + 0.08 * bend, 1.2 + 0.36 * z, 1.02 + 0.76 * z, 0.096), (1.34 * x + 0.04 * bend, 1.12 + 0.46 * z, 1.14 + 0.88 * z, 0.094)]
    last = np.array(points[-1][:3])
    way = last - points[-2][:3]
    way = unit(way - FRONT * (way @ FRONT))
    return Tube([*points, (*(last + way * 0.15), 0.072)], 90)


def standing(tube):
    way = unit(tube.way[-1] - FRONT * (FRONT @ tube.way[-1]))
    side = np.cross(way, FRONT)
    return lambda spots: tube.middle[-1] + np.asarray(spots, float) @ np.array((side, way, FRONT))


def ridge(tube, sleeve):
    made = []
    for u in np.linspace(0.2, 0.93, 10):
        way = tube.ahead([u])[0]
        out = unit(FRONT - way * (way @ FRONT))
        size = np.interp(u, (0.2, 0.6, 0.93), (0.27, 0.21, 0.24 + 0.12 * sleeve))
        made.append(lock(tube._read(tube.middle, np.array([u]))[0] + out * (tube._read(tube.radius, np.array([u]))[0] - 0.03), way + out * np.interp(u, (0.5, 0.93), (0.62, 0.34)), out, size, 0.056, 0, 0.05, 0, 0.36, 10))
    for u, turns, size in ((0.84 - 0.04 * (1 - sleeve), (1.05, -1.05, 2.1, -2.1, np.pi), 0.25), (0.93, (0.6, -0.6, 1.6, -1.6, 2.6, -2.6), 0.29))[:1 + sleeve]:
        way = tube.ahead([u])[0]
        out = unit(FRONT - way * (way @ FRONT))
        side = np.cross(way, out)
        for turn in turns:
            away = out * np.cos(turn) + side * np.sin(turn)
            made.append(lock(tube._read(tube.middle, np.array([u]))[0] + away * (tube._read(tube.radius, np.array([u]))[0] - 0.026), way + away * 0.26, away, size, 0.05, 0, 0.04, 0, 0.4, 10))
    return together(*made)


def strands(put, soft, step, *paths):
    tongues = []
    for path in paths:
        line = spline([(*put(point[:3]), point[3]) for point in path], 12)
        tongues.append([(a[:3], b[:3], a[3], b[3]) for a, b in zip(line, line[1:])])
    middle = put((0, 0.25, 0))
    return voxels(lambda P: blend(soft, *(blend(0.01, *(limb(P, *piece) for piece in tongue)) for tongue in tongues)), middle - 0.56, middle + 0.56, step)


def flame(put):
    return strands(put, 0.02, 0.013,
        ((0, -0.1, 0, 0.07), (0.01, 0.1, 0, 0.1), (0.07, 0.27, 0.01, 0.082), (0.02, 0.44, 0.02, 0.05), (0.03, 0.57, 0.02, 0.027), (0.12, 0.66, 0.0, 0.006)),
        ((-0.01, -0.04, 0, 0.06), (-0.11, 0.1, 0, 0.066), (-0.15, 0.24, 0.0, 0.05), (-0.1, 0.36, 0.01, 0.031), (-0.15, 0.48, 0.02, 0.006)),
        ((0.02, -0.04, 0, 0.06), (0.12, 0.06, 0, 0.06), (0.19, 0.18, 0.0, 0.043), (0.17, 0.29, 0.01, 0.026), (0.23, 0.37, 0.02, 0.006)),
        ((0, -0.02, 0.04, 0.06), (-0.03, 0.12, 0.11, 0.056), (-0.06, 0.24, 0.13, 0.034), (-0.01, 0.34, 0.15, 0.006)))


def gem(put, lean, tilt, long, wide):
    turn = np.arange(6) * TAU / 6
    way = unit(np.array((np.sin(lean), np.cos(lean), tilt)))
    side = unit(np.cross(way, (0, 0, 1.0)))
    up = np.cross(way, side)
    rings = np.stack([way * high + wide * r * (side * np.cos(turn)[:, None] + up * np.sin(turn)[:, None]) for high, r in ((-0.1, 0.7), (long * 0.2, 0.92), (long * 0.66, 1), (long, 0.03))])
    return shaped('gem', *rounded(put(rings)))


def crystal(put):
    return together(*(gem(put, *one) for one in ((0.04, 0, 0.66, 0.1), (0.66, 0.06, 0.5, 0.074), (-0.68, -0.04, 0.45, 0.072), (1.3, -0.04, 0.33, 0.06), (-1.35, 0.05, 0.3, 0.058), (-0.14, 0.9, 0.32, 0.062))))


def branch(put, *points):
    points = np.array(points)
    flat, reach = points[:, :2], points[:, 2]
    ways = unit(np.diff(flat, axis=0))
    bends = unit(np.concatenate([ways[:1], ways[:-1] + ways[1:], ways[-1:]]))
    stretch = np.minimum(1 / (bends * np.concatenate([ways[:1], ways])).sum(1), 1.5)
    out = np.column_stack([bends[:, 1], -bends[:, 0]]) * (reach * stretch)[:, None]
    low, deep = np.zeros(len(points)), reach * 0.9
    rings = np.stack([np.column_stack([*(flat + out).T, low]), np.column_stack([*flat.T, -deep]), np.column_stack([*(flat - out).T, low]), np.column_stack([*flat.T, deep])], 1)
    return shaped('branch', *rounded(put(rings)))


def bolt(put):
    return together(
        branch(put, (0, -0.14, 0.09), (0.11, 0.15, 0.11), (-0.09, 0.24, 0.1), (0.1, 0.47, 0.082), (-0.03, 0.55, 0.066), (0.06, 0.84, 0.006)),
        branch(put, (0.05, 0.13, 0.06), (-0.13, 0.22, 0.064), (-0.11, 0.33, 0.052), (-0.21, 0.5, 0.006)),
        branch(put, (0.02, 0.39, 0.055), (0.16, 0.42, 0.055), (0.14, 0.52, 0.043), (0.22, 0.68, 0.006)))


def drop(put):
    heart = put((0, 0.22, 0.01))
    pearl = voxels(lambda P: ball(P, heart, 0.158), heart - 0.22, heart + 0.22, 0.013)
    return together(pearl, strands(put, 0.015, 0.013, *(((side * 0.02, -0.1, 0, 0.062), (side * 0.12, 0.03, 0.01, 0.062), (side * 0.205, 0.17, 0.02, 0.05), (side * 0.19, 0.33, 0.03, 0.036), (side * 0.07, 0.44 + 0.04 * side, 0.03, 0.006)) for side in (1, -1))))


def swirl(put):
    turn = np.linspace(0, TAU * 1.3, 44)
    reach = np.interp(turn, (0, turn[-1]), (0.2, 0.035))
    spiral = np.column_stack([0.2 - reach * np.cos(turn), 0.1 + reach * np.sin(turn), 0 * turn])
    line = np.concatenate([[(0, -0.12, 0)], spiral])
    return skin(Tube(np.column_stack([put(line), np.interp(np.arange(len(line)), (0, 12, 30, 44), (0.074, 0.064, 0.042, 0.016))]), 100), 12)


def build():
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-0.6, -1.2, -0.02), (0.6, 1.1, 2.5), 0.0135), grey, wear=0)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.26, -0.72, -0.26), (0.26, 0.4, 0.3), 0.009)), grey, wear=0)
    dragon.add('eyes', HEAD.moved(pair(voxels(lambda P: ball(P, (0.106, -0.14, 0.038), (0.042, 0.056, 0.024)), (0.03, -0.25, -0.03), (0.18, -0.03, 0.11), 0.006))), lambda place, normal: np.full_like(place, 0.2), wear=0)
    horns = pair(together(
        skin(Tube([(0.075, 0.03, 0.12, 0.04), (0.11, 0.17, 0.25, 0.038), (0.18, 0.37, 0.33, 0.033), (0.235, 0.56, 0.42, 0.027), (0.2, 0.7, 0.6, 0.005)], 40), 12),
        skin(Tube([(0.17, 0.34, 0.32, 0.028), (0.27, 0.42, 0.42, 0.023), (0.31, 0.44, 0.58, 0.005)], 20), 10)))
    dragon.add('horns', HEAD.moved(horns), grey, wear=0)
    dragon.add('ears', HEAD.moved(pair(lock((0.12, 0.12, 0.04), (0.75, 1, 0.25), (0.6, -0.8, 0.3), 0.36, 0.062, 0, 0.06, -0.12, 0.4))), grey, wear=0)
    whiskers = pair(skin(Tube([(0.045, -0.54, -0.04, 0.018), (0.13, -0.56, -0.06, 0.018), (0.24, -0.45, -0.15, 0.018), (0.33, -0.22, -0.22, 0.017), (0.44, 0.03, -0.2, 0.016), (0.58, 0.2, -0.1, 0.006)], 40), 8))
    dragon.add('whiskers', HEAD.moved(whiskers), grey, wear=0)
    beard = together(lock((0, -0.46, -0.13), (0, 0.35, -1), (0, -1, 0), 0.2, 0.03, flat=0.7), pair(lock((0.085, 0.08, -0.12), (0.35, 1, -0.6), (1, 0, 0), 0.26, 0.042)))
    dragon.add('beard', HEAD.moved(beard), grey, wear=0)
    dragon.add('crown', HEAD.moved(crown()), grey, wear=0)
    dragon.add('mane', mane(), grey, wear=0)
    dragon.add('crest', crest(), grey, wear=0)
    spurs = [lock((side * 0.29, y + behind, z), (side * 0.15, 1, 0.45), (0, -0.4, 1), long, 0.055, flat=0.35) for feet, behind, z, long in ((FORE, 0.38, 0.75, 0.26), (HIND, 0.27, 0.4, 0.2)) for side, y in feet]
    dragon.add('spurs', together(*spurs), grey, wear=0)
    for k, (lean, name, end) in enumerate(zip(LEANS, ('flame', 'crystal', 'bolt', 'drop', 'swirl'), (flame, crystal, bolt, drop, swirl))):
        tube = tail(k, lean)
        dragon.add(f'{name} tail', skin(tube, 14), grey, wear=0)
        dragon.add(f'{name} ridge', ridge(tube, int(name not in ('crystal', 'bolt'))), grey, wear=0)
        dragon.add(name, end(standing(tube)), grey, wear=0)
    roots = [(tip, AHEAD) for feet in (FORE, HIND) for side, y in feet for _, tip in toes(np.array((side * OUT, y, 0.1)), AHEAD, PAW)]
    dragon.add('claws', locks([tip + (0, 0.03, 0.012) for tip, _ in roots], [(0, -1, 0.15)] * len(roots), 0.19, 0.037, 0.35, 0, 0.9), grey, wear=0)
    return dragon
