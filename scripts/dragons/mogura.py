import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, limb, locks, pair, sheet, skin, spline, together, twin, unit, voxels

HEAD = Frame((0, -1.04, 1.17), pitch=0.1, size=1.15)
BACK = -np.pi / 2
BODY = Tube([
    (0, -1.0, 1.15, 0.2), (0, -0.82, 1.12, 0.27), (0, -0.58, 0.98, 0.45), (0, -0.28, 0.86, 0.59), (0, 0.1, 0.82, 0.63),
    (0, 0.48, 0.76, 0.57), (0, 0.8, 0.62, 0.41), (0, 1.02, 0.48, 0.27), (0.04, 1.28, 0.4, 0.2), (0.16, 1.5, 0.35, 0.13), (0.34, 1.62, 0.37, 0.07), (0.52, 1.64, 0.42, 0.028),
], 200, flat=0.9)
PAWS = ((1, -0.82), (-1, -0.66))
HIND = ((1, 0.58), (-1, 0.74))


def fingers(side, y):
    found = []
    for across, ahead in ((-0.18, 0.15), (-0.06, 0.2), (0.07, 0.19), (0.18, 0.11)):
        start = np.array((side * (0.82 + across), y - ahead, 0.13))
        way = unit(np.array((side * (0.25 + across * 0.9), -1.0, 0)))
        found.append((start, way))
    return found


def paw(P, side, y):
    wrist = (side * 0.74, y + 0.15, 0.2)
    palm = (side * 0.82, y, 0.14)
    parts = [ball(P, palm, (0.25, 0.21, 0.12)), limb(P, wrist, palm, 0.17, 0.13)]
    for start, way in fingers(side, y):
        parts.append(limb(P, palm, start, 0.1, 0.082))
    return blend(0.03, *parts)


def legs(P):
    parts = []
    for side, y in PAWS:
        shoulder, elbow, wrist = (side * 0.42, -0.42, 0.82), (side * 0.84, y + 0.44, 0.5), (side * 0.74, y + 0.15, 0.2)
        parts.append(blend(0.05, ball(P, (side * 0.46, -0.42, 0.76), (0.27, 0.33, 0.34)), limb(P, shoulder, elbow, 0.28, 0.2), limb(P, elbow, wrist, 0.22, 0.165), paw(P, side, y)))
    for side, y in HIND:
        knee, hock, foot = (side * 0.64, y - 0.17, 0.42), (side * 0.6, y + 0.15, 0.2), (side * 0.62, y - 0.04, 0.09)
        toes = [blend(0.01, limb(P, foot, (side * (0.62 + shift), y - 0.19, 0.065), 0.075, 0.055)) for shift in (-0.09, 0.02, 0.13)]
        parts.append(blend(0.04, ball(P, (side * 0.42, y, 0.62), (0.24, 0.3, 0.3)), limb(P, (side * 0.44, y, 0.62), knee, 0.22, 0.15), limb(P, knee, hock, 0.15, 0.1), limb(P, hock, foot, 0.1, 0.095), ball(P, foot, (0.14, 0.15, 0.09)), *toes))
    return blend(0.035, *parts)


def flesh(P):
    return blend(0.08, BODY.field(P), legs(P))


def patches():
    dice = np.random.default_rng(8)
    spots = []
    for u, swing, size in (
        (0.23, -0.65, 0.25), (0.25, 0.7, 0.23), (0.29, 0.0, 0.17), (0.41, -0.12, 0.16), (0.43, 0.75, 0.13),
        (0.53, 0.1, 0.17), (0.57, -0.55, 0.15), (0.65, 0.12, 0.14), (0.75, -0.08, 0.12),
    ):
        middle = BODY.at(u, BACK + swing, 0.0)[0]
        spots.append((middle, size * 0.85))
        for _ in range(5):
            turn = dice.uniform(0, TAU)
            shift = np.array((np.cos(turn), np.sin(turn) * 1.25, 0)) * size * dice.uniform(0.7, 1.0)
            spots.append((middle + shift, size * dice.uniform(0.3, 0.55)))
    return spots


def crumbs():
    dice = np.random.default_rng(3)
    spots = []
    for at, size in patches():
        for _ in range(int(size * 30)):
            turn, reach = dice.uniform(0, TAU), size * 0.75 * np.sqrt(dice.uniform(0, 1))
            spot = at + (np.cos(turn) * reach, np.sin(turn) * reach, 0.5)
            for _ in range(60):
                spot[2] -= 0.8 * max(float(BODY.field(spot[:, None].astype('f'))[0]), 0)
            spots.append((spot + (0, 0, 0.012), dice.uniform(0.035, 0.06)))
    return spots


def crust(P):
    skin_field = BODY.field(P)
    reach = np.full(P.shape[1], 9.0, P.dtype)
    for at, size in patches():
        reach = np.minimum(reach, ball(P, (at[0], at[1], at[2]), (size, size * 1.1, size * 1.6)))
    flat = np.maximum.reduce([skin_field - 0.038, -skin_field - 0.05, reach, 0.9 - P[2]])
    return blend(0.02, flat, *(ball(P, at, (size, size, size * 0.7)) for at, size in crumbs()))


def skull(P):
    Q = twin(P)
    head = blend(0.05,
        ball(Q, (0, 0.04, 0.03), (0.23, 0.22, 0.18)),
        limb(Q, (0, -0.06, -0.005), (0, -0.37, -0.02), 0.165, 0.08),
        ball(Q, (0, -0.4, -0.015), (0.08, 0.05, 0.068)),
        ball(Q, (0.15, 0.02, -0.06), (0.11, 0.15, 0.11)))
    jaw = blend(0.03, limb(Q, (0.13, 0.06, -0.14), (0.045, -0.26, -0.135), 0.065, 0.044), limb(Q, (0, 0.05, -0.15), (0, -0.27, -0.138), 0.095, 0.055))
    head = blend(0.012, head, jaw)
    head = blend(0.02, head,
        limb(Q, (0.05, -0.23, 0.08), (0.16, -0.11, 0.15), 0.035, 0.07), limb(Q, (0.16, -0.11, 0.145), (0.25, 0.09, 0.15), 0.052, 0.012),
        limb(Q, (0, -0.28, 0.035), (0, -0.04, 0.18), 0.025, 0.04),
        limb(Q, (0.05, -0.34, 0.035), (0, -0.14, 0.11), 0.025, 0.035))
    head = carve(0.012, head, ball(Q, (0.14, -0.17, 0.065), (0.045, 0.055, 0.022)))
    head = carve(0.006, head, ball(Q, (0.028, -0.445, -0.012), (0.017, 0.025, 0.018)))
    return carve(0.007, head, blend(0.01, limb(Q, (0.2, 0.02, -0.085), (0.105, -0.23, -0.09), 0.012, 0.012), limb(Q, (0.105, -0.23, -0.09), (0, -0.37, -0.085), 0.012, 0.012)))


def star():
    rays = []
    for turn, long in ((1.15, 0.17), (1.99, 0.17), (0.5, 0.2), (2.64, 0.2), (-0.15, 0.2), (3.29, 0.2), (-0.8, 0.17), (3.94, 0.17)):
        across, up = np.cos(turn), np.sin(turn)
        line = [(across * 0.06, -0.41, -0.015 + up * 0.05, 0.026), (across * long * 0.65, -0.43, -0.015 + up * long * 0.65, 0.02), (across * long, -0.44, -0.015 + up * long, 0.0145)]
        rays.append(skin(Tube(line, 20, flat=1.0), 10))
    return together(*rays)


def ear():
    t, x = np.linspace(0, 1, 14), np.linspace(-1, 1, 9)
    line = spline([(0.2, 0.08, 0.05), (0.3, 0.13, 0.09), (0.37, 0.2, 0.13)], 14)
    wide = np.interp(t, (0, 0.3, 0.7, 1), (0.055, 0.07, 0.05, 0.008))
    way = unit(np.gradient(line, axis=0))
    out = unit(np.cross(way, unit(np.array((0.5, -0.8, 0.3)))))
    ahead = np.cross(out, way)
    return sheet(line[:, None] + out[:, None] * (wide[:, None] * x)[..., None] + ahead[:, None] * (wide[:, None] * (0.6 * x**2 - 0.3))[..., None], 0.045)


def ruff():
    roots = np.array([(0.2, 0.06, 0.0), (0.21, 0.06, -0.08), (0.15, 0.06, -0.15), (0.06, 0.05, -0.18)])
    ways = np.array([(0.6, 1, 0.0), (0.6, 1, -0.25), (0.45, 1, -0.55), (0.15, 1, -0.7)])
    return pair(locks(HEAD.world(roots), ways, (0.19, 0.2, 0.18, 0.14), 0.065, 0.08, 0, 0.6))


def build():
    grey = lambda place, normal: np.full_like(place, 0.6)
    soil = lambda place, normal: np.full_like(place, 0.42)
    dark = lambda place, normal: np.full_like(place, 0.08)
    ivory = lambda place, normal: np.full_like(place, 0.82)
    pink = lambda place, normal: np.full_like(place, 0.7)
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-1.2, -1.2, -0.02), (1.2, 1.75, 1.65), 0.015), grey)
    dragon.add('crust', voxels(crust, (-0.85, -0.75, 0.6), (0.85, 1.05, 1.75), 0.012), soil)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.34, -0.42, -0.27), (0.34, 0.3, 0.28), 0.008)), grey)
    eye = pair(voxels(lambda P: ball(P, (0.115, -0.172, 0.063), (0.026, 0.032, 0.017)), (0.06, -0.23, 0.02), (0.17, -0.11, 0.11), 0.004))
    dragon.add('eyes', HEAD.moved(eye), dark, wear=0)
    dragon.add('star', HEAD.moved(star()), pink, wear=0.2)
    horns = pair(skin(Tube([(0.12, 0.0, 0.16, 0.068), (0.19, 0.11, 0.23, 0.054), (0.25, 0.23, 0.3, 0.032), (0.28, 0.35, 0.39, 0.008)], 30), 10))
    dragon.add('horns', HEAD.moved(horns), ivory, wear=0.2)
    dragon.add('ears', HEAD.moved(pair(ear())), grey)
    dragon.add('ruff', ruff(), grey)
    whiskers = pair(skin(Tube([(0.09, -0.24, -0.07, 0.026), (0.22, -0.18, -0.12, 0.024), (0.28, -0.04, -0.23, 0.021), (0.3, 0.1, -0.33, 0.016)], 30), 8))
    dragon.add('whiskers', HEAD.moved(whiskers), grey)
    roots = [BODY.at(u, BACK + swing, -0.04)[0] for u, swing in ((0.74, 0), (0.8, 0), (0.93, 0.4), (0.93, -0.4), (0.97, 0))]
    ways = [unit(BODY.ahead(u)[0] + (0, 0, 0.55)) for u in (0.74, 0.8, 0.93, 0.93, 0.97)]
    dragon.add('tuft', locks(roots, ways, (0.22, 0.24, 0.24, 0.24, 0.27), 0.055, 0.05, 0, 0.6), grey)
    claws = []
    for side, y in PAWS:
        for start, way in fingers(side, y):
            line = [(*(start - way * 0.05), 0.07), (*(start + way * 0.11 + (0, 0, 0.035)), 0.06), (*(start + way * 0.24 + (0, 0, -0.005)), 0.042), (*(start + way * 0.34 + (0, 0, -0.085)), 0.014)]
            claws.append(skin(Tube(line, 30, flat=1.15), 12))
    dragon.add('claws', together(*claws), ivory, wear=0.2)
    small = [(side * (0.62 + shift), y - 0.18, 0.07) for side, y in HIND for shift in (-0.09, 0.02, 0.13)]
    dragon.add('nails', locks(small, np.tile((0, -1, -0.1), (6, 1)), 0.13, 0.038, 0.35, 0, 0.9), ivory, wear=0.2)
    return dragon
