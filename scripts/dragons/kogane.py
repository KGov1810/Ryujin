import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, limb, locks, pair, rounded, shaped, skin, spline, together, unit, voxels

HEAD = Frame((-0.24, -0.5, 1.74), pitch=0.22, yaw=0.1, size=0.98)
RISE = np.array((0, 0, 1.0))
SPINE = [
    (-0.25, -0.42, 1.75, 0.115), (-0.27, -0.25, 1.82, 0.142), (-0.34, -0.06, 1.77, 0.158), (-0.45, 0.06, 1.59, 0.172), (-0.6, 0.04, 1.35, 0.196), (-0.76, -0.08, 1.1, 0.235), (-0.89, -0.18, 0.84, 0.285),
    (-0.98, -0.08, 0.56, 0.315), (-1.0, 0.2, 0.39, 0.312), (-0.89, 0.58, 0.31, 0.295), (-0.58, 0.9, 0.28, 0.265), (-0.1, 1.06, 0.26, 0.25), (0.42, 0.99, 0.27, 0.262), (0.84, 0.7, 0.295, 0.287), (1.05, 0.26, 0.295, 0.285),
    (1.06, -0.2, 0.25, 0.235), (0.87, -0.6, 0.2, 0.19), (0.5, -0.9, 0.165, 0.155), (0.04, -1.03, 0.14, 0.128), (-0.38, -0.98, 0.13, 0.1), (-0.66, -0.86, 0.2, 0.072), (-0.78, -0.82, 0.34, 0.05),
]
TOP = [
    (0, 0.2, 1), (-0.1, 0.6, 0.9), (-0.1, 1, 0.4), (-0.2, 1, 0.3), (-0.3, 1, 0.5), (-0.3, 1, 0.7), (-0.4, 1, 0.6),
    (-0.6, 0.7, 0.8), (-0.5, 0.2, 1), (-0.3, 0.2, 1), (-0.2, 0.3, 1), (0, 0.3, 1), (0.1, 0.3, 1), (0.3, 0.2, 1), (0.3, 0, 1),
    (0.3, 0, 1), (0.2, -0.2, 1), (0.1, -0.2, 1), (0, -0.2, 1), (0, -0.2, 1), (0.5, -0.2, 1), (1, -0.2, 0.3),
]
PILE = (0.02, -0.02)
PAW = 1.05


def grey(place, normal):
    return np.full_like(place, 0.6)


def bodied(count=420):
    line, up = spline(SPINE, 4000), spline(TOP, 4000)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    pick = np.interp(np.linspace(0, far[-1], count), far, np.arange(4000)).astype(int)
    tube = Tube(line[pick], count)
    tube.up = unit(up[pick] - tube.way * (up[pick] * tube.way).sum(1)[:, None])
    tube.side = np.cross(tube.up, tube.way)
    return tube


BODY = bodied()
BACK = np.pi / 2


def along(knot):
    line = spline(SPINE, 2000)[:, :3]
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    return float(np.interp(knot / (len(SPINE) - 1), np.linspace(0, 1, 2000), far / far[-1]))


def heap(x, y):
    return 0.42 * np.clip(1 - np.hypot(x - PILE[0], y - PILE[1]) / 0.98, 0, 1) ** 0.85


def toes(at, way, up, size):
    side = np.cross(way, up)
    return [(at + size * (side * a * 0.55 + way * b * 0.55), at + size * (side * a + way * b - up * 0.045)) for a, b in ((-0.11, 0.15), (0.0, 0.2), (0.11, 0.15))]


def paw(P, at, way, up, size):
    return blend(0.018, limb(P, at - way * 0.05 * size, at + way * 0.04 * size, 0.085 * size, 0.082 * size), *(blend(0.01, limb(P, at, knuckle, 0.05 * size, 0.056 * size), limb(P, knuckle, tip, 0.056 * size, 0.04 * size)) for knuckle, tip in toes(at, way, up, size)))


FEET = [
    (np.array((-1.13, -0.74, 0.09)), unit(np.array((0.1, -1, 0))), RISE, PAW),
    (np.array((-0.22, -0.34, 0.475)), unit(np.array((0.45, -0.8, -0.28))), unit(np.array((0.05, -0.3, 1))), PAW),
    (np.array((1.44, 0.14, 0.09)), unit(np.array((0.75, -0.66, 0))), RISE, 0.95),
]


def legs(P):
    outer, inner, hind = (foot for foot, *_ in FEET)
    return blend(0.03,
        blend(0.05, ball(P, (-1.08, -0.2, 0.64), (0.19, 0.25, 0.28)), limb(P, (-1.12, -0.16, 0.56), (-1.24, -0.2, 0.3), 0.16, 0.125), limb(P, (-1.24, -0.2, 0.3), (-1.16, -0.58, 0.15), 0.125, 0.085), limb(P, (-1.16, -0.58, 0.15), outer, 0.085, 0.085), paw(P, *FEET[0])),
        blend(0.05, ball(P, (-0.74, -0.3, 0.76), (0.17, 0.2, 0.24)), limb(P, (-0.72, -0.28, 0.78), (-0.58, -0.46, 0.72), 0.16, 0.125), limb(P, (-0.58, -0.46, 0.72), (-0.34, -0.3, 0.6), 0.125, 0.09), limb(P, (-0.34, -0.3, 0.6), inner, 0.082, 0.082), paw(P, *FEET[1])),
        blend(0.05, ball(P, (1.14, 0.3, 0.38), (0.24, 0.33, 0.27)), limb(P, (1.18, 0.34, 0.4), (1.38, 0.5, 0.32), 0.19, 0.125), limb(P, (1.38, 0.5, 0.32), (1.42, 0.26, 0.15), 0.115, 0.08), limb(P, (1.42, 0.26, 0.15), hind, 0.08, 0.08), paw(P, *FEET[2])))


def flesh(P):
    return blend(0.06, BODY.field(P), legs(P), ball(P, (-0.9, -0.27, 0.76), (0.25, 0.25, 0.33)))


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.05,
        ball(Q, (0, 0.06, 0.05), (0.175, 0.23, 0.15)),
        limb(Q, (0, -0.08, 0.02), (0, -0.33, -0.025), 0.135, 0.09),
        ball(Q, (0, -0.38, -0.01), (0.1, 0.085, 0.066)),
        ball(Q, (0.115, 0.05, -0.06), (0.095, 0.16, 0.105)))
    jaw = blend(0.03, limb(Q, (0.115, 0.08, -0.135), (0.05, -0.32, -0.142), 0.062, 0.044), limb(Q, (0, 0.06, -0.135), (0, -0.34, -0.145), 0.085, 0.052))
    head = blend(0.01, head, jaw)
    head = blend(0.02, head,
        limb(Q, (0.045, -0.26, 0.07), (0.158, -0.11, 0.118), 0.024, 0.052), limb(Q, (0.158, -0.11, 0.118), (0.24, 0.12, 0.185), 0.052, 0.012),
        limb(Q, (0.09, -0.28, -0.045), (0.175, -0.02, -0.045), 0.022, 0.044), limb(Q, (0.175, -0.02, -0.045), (0.255, 0.22, -0.04), 0.044, 0.01),
        limb(Q, (0, -0.33, 0.045), (0, 0.0, 0.19), 0.03, 0.044),
        ball(Q, (0.058, -0.41, 0.022), (0.042, 0.055, 0.036)))
    head = carve(0.013, head, ball(Q, (0.17, -0.145, 0.045), (0.05, 0.076, 0.026)))
    head = carve(0.008, head, ball(Q, (0.07, -0.455, 0.008), (0.018, 0.03, 0.014)))
    return carve(0.008, head, blend(0.01, limb(Q, (0.18, 0.0, -0.085), (0.105, -0.3, -0.1), 0.008, 0.01), limb(Q, (0.105, -0.3, -0.1), (0, -0.48, -0.085), 0.01, 0.01)))


def lock(root, way, top, long, wide, sway=0.0, rise=0.1, sag=0.1, flat=0.42, count=14):
    t = np.linspace(0, 1, count)
    way, top = unit(np.asarray(way, float)), np.asarray(top, float)
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    line = np.asarray(root, float) + long * (way * t[:, None] + up * (rise * np.sin(t * 4))[:, None] + side * (sway * np.sin(t * 4.6) * t**0.5)[:, None] - RISE * (sag * t**2)[:, None])
    return skin(Tube(np.column_stack([line, wide * np.interp(t, (0, 0.15, 0.35, 0.6, 0.85, 1), (0.5, 0.9, 1, 0.78, 0.38, 0.06))]), count, side, flat), 8)


def coin(at, way, up, long, wide, thick):
    turn = np.arange(18) * TAU / 18
    up = unit(np.asarray(up, float))
    way = unit(np.asarray(way, float) - up * (np.asarray(way, float) @ up))
    side = np.cross(up, way)
    return shaped('coin', *rounded(np.stack([at + up * high * thick + r * (way * long * np.cos(turn)[:, None] + side * wide * np.sin(turn)[:, None]) for high, r in ((-0.5, 0.94), (-0.3, 1), (0.3, 1), (0.5, 0.94), (0.5, 0.8), (0.18, 0.74), (0.18, 0.3))])))


def hoard(dice):
    made, spots = [], []
    for reach, count in ((0.0, 1), (0.2, 5), (0.4, 10), (0.58, 13), (0.73, 16)):
        for k in range(count):
            turn = (k + 0.5 * dice.random()) * TAU / count + reach * 5
            spots.append((PILE[0] + reach * np.cos(turn), PILE[1] + reach * np.sin(turn)))
    for x, y in spots:
        slope = np.array([heap(x - 0.03, y) - heap(x + 0.03, y), heap(x, y - 0.03) - heap(x, y + 0.03), 0.06])
        lean = unit(unit(slope) + (*dice.uniform(-0.6, 0.6, 2), 0))
        spin = dice.uniform(0, TAU)
        made.append(coin(np.array((x, y, heap(x, y) + 0.03 + 0.035 * dice.random())), (np.cos(spin), np.sin(spin), 0), lean, *(np.array((0.185, 0.115)) * dice.uniform(0.9, 1.15)), 0.05))
    return together(*made)


def mail():
    made = []
    u, last = along(4.2), along(19.3)
    row = 0
    while u < last:
        r = BODY._read(BODY.radius, np.array([u]))[0]
        for turn in ((0,) if row % 2 else (-0.5, 0.5)):
            u_here = u
            out, way = BODY.out(u_here, BACK + turn)[0], BODY.ahead([u_here])[0]
            made.append(coin(BODY.at(u_here, BACK + turn, 0.022)[0], way + out * 0.22, out - way * 0.22, 0.84 * r, 0.47 * r, 0.05))
        u += 0.5 * r / BODY.length
        row += 1
    return together(*made)


def mane():
    made = []
    for k, u in enumerate(np.linspace(along(0.55), along(4.6), 10)):
        for turn, share, wide in ((0.12 * (-1) ** k, 1, 0.082), (0.75, 0.9, 0.074), (-0.75, 0.9, 0.074), (1.4, 0.7, 0.062), (-1.4, 0.7, 0.062)):
            if abs(turn) > 1 and k > 6:
                continue
            at = u + 0.012 * abs(turn)
            out = BODY.out(at, BACK + turn)[0]
            made.append(lock(BODY.at(at, BACK + turn, -0.035)[0], BODY.ahead([at])[0] + out * (0.6 - 0.16 * abs(turn)), out, share * np.interp(k, (0, 4, 9), (0.36, 0.5, 0.36)), wide, 0.07 * np.sign(turn), 0.1, 0.05))
    return together(*made)


def tuft():
    end, way = BODY.middle[-1], BODY.way[-1]
    side = unit(np.cross(way, (0, -1, 0)))
    up = np.cross(side, way)
    return together(*(lock(end - way * 0.06, way + side * a + up * b, up + side * 0.01, long, 0.062, 0.1 * np.sign(a), 0.1, 0, 0.55) for a, b, long in ((0, 0, 0.44), (0.5, 0.1, 0.32), (-0.5, 0.1, 0.32), (0.1, 0.5, 0.28), (0, -0.45, 0.27))))


def build():
    dice = np.random.default_rng(8)
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-1.5, -1.2, -0.04), (1.75, 1.45, 2.1), 0.0145), grey, wear=0)
    dragon.add('mail', mail(), grey, wear=0)
    dragon.add('pile', voxels(lambda P: np.maximum((P[2] - heap(P[0], P[1])) * 0.85, np.maximum(np.hypot(P[0] - PILE[0], P[1] - PILE[1]) - 0.86, 0.0 - P[2])), (-1, -1, -0.06), (1, 1, 0.55), 0.02), grey, wear=0)
    dragon.add('coins', hoard(dice), grey, wear=0)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.32, -0.56, -0.28), (0.32, 0.4, 0.34), 0.0095)), grey, wear=0)
    dragon.add('eyes', HEAD.moved(pair(voxels(lambda P: ball(P, (0.134, -0.145, 0.045), (0.044, 0.055, 0.02)), (0.05, -0.26, -0.03), (0.22, -0.03, 0.12), 0.006))), lambda place, normal: np.full_like(place, 0.2), wear=0)
    horns = pair(together(
        skin(Tube([(0.095, 0.05, 0.14, 0.055), (0.15, 0.2, 0.25, 0.052), (0.25, 0.38, 0.33, 0.046), (0.33, 0.5, 0.47, 0.034), (0.32, 0.56, 0.64, 0.006)], 40), 12),
        skin(Tube([(0.19, 0.27, 0.29, 0.04), (0.25, 0.25, 0.42, 0.031), (0.28, 0.27, 0.56, 0.006)], 20), 10),
        skin(Tube([(0.27, 0.41, 0.35, 0.036), (0.4, 0.5, 0.37, 0.028), (0.49, 0.6, 0.45, 0.006)], 20), 10)))
    dragon.add('horns', HEAD.moved(horns), grey, wear=0)
    dragon.add('ears', HEAD.moved(pair(lock((0.16, 0.1, 0.03), (1, 0.75, 0.05), (0.5, -0.8, 0.3), 0.32, 0.066, 0, 0.06, 0.1, 0.4))), grey, wear=0)
    whiskers = pair(skin(Tube([(0.07, -0.38, -0.04, 0.026), (0.17, -0.41, -0.07, 0.027), (0.28, -0.33, -0.17, 0.026), (0.36, -0.18, -0.3, 0.024), (0.47, -0.02, -0.36, 0.022), (0.6, 0.08, -0.28, 0.018), (0.66, 0.1, -0.17, 0.006)], 48), 8))
    dragon.add('whiskers', HEAD.moved(whiskers), grey, wear=0)
    beard = together(*(lock((x, -0.26 + abs(x), -0.17), (x * 3, 0.45, -1), (0, -1, 0), 0.3 - abs(x), 0.042, x, flat=0.6) for x in (0, 0.06, -0.06)), pair(together(lock((0.13, 0.08, -0.13), (0.55, 1, -0.5), (1, 0, 0.3), 0.34, 0.06), lock((0.15, 0.1, -0.04), (0.7, 1, -0.1), (1, 0, 0.3), 0.34, 0.06))))
    dragon.add('beard', HEAD.moved(beard), grey, wear=0)
    crown = together(*(lock((x * 0.055, 0.08, 0.17 - 0.015 * abs(x)), (x * 0.2, 1, 0.42 - 0.12 * abs(x)), (x * 0.3, -0.3, 1), 0.46 - 0.04 * abs(x), 0.066, 0.05 * x, 0.1, 0.0) for x in (-2, -1, 0, 1, 2)))
    dragon.add('crown', HEAD.moved(crown), grey, wear=0)
    dragon.add('mane', mane(), grey, wear=0)
    dragon.add('tuft', tuft(), grey, wear=0)
    claws = [(tip + up * 0.012 - way * 0.03, way + up * 0.12) for at, way, up, size in FEET for _, tip in toes(at, way, up, size)]
    dragon.add('claws', locks([at for at, _ in claws], [way for _, way in claws], 0.17, 0.04, 0.3, 0, 0.9), grey, wear=0)
    return dragon
