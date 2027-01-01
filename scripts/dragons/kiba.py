import numpy as np

from kit import Frame, Sculpt, Tube, ball, blend, carve, limb, locks, pair, sheet, skin, spline, together, twin, unit, voxels

HEAD = Frame((0, -1.08, 1.86), pitch=0.2, size=1.1)
BACK = -np.pi / 2
BODY = Tube([
    (0, -1.02, 1.86, 0.13), (0, -0.82, 1.9, 0.15), (0, -0.62, 1.78, 0.17), (0, -0.55, 1.55, 0.22), (0, -0.52, 1.3, 0.3), (0, -0.38, 1.13, 0.41), (0, -0.12, 1.09, 0.41),
    (0, 0.18, 0.92, 0.27), (0, 0.45, 0.88, 0.28), (0, 0.68, 0.83, 0.26), (0.03, 0.94, 0.72, 0.2), (0.14, 1.18, 0.6, 0.155), (0.33, 1.36, 0.55, 0.115), (0.55, 1.43, 0.6, 0.082), (0.74, 1.36, 0.72, 0.055), (0.84, 1.22, 0.86, 0.03),
], 260)
FORE = ((1, -0.72), (-1, -0.52))
HIND = ((1, 0.5), (-1, 0.72))
OUT = 0.5


def toes(side, y):
    return [np.array((side * (OUT + shift), y - reach, 0.05)) for shift, reach in ((-0.12, 0.17), (0.0, 0.23), (0.12, 0.18))]


def paw(P, side, y):
    base = (side * OUT, y, 0.1)
    knuckles = [(side * (OUT + shift), y - reach, 0.095) for shift, reach in ((-0.085, 0.09), (0.0, 0.125), (0.085, 0.095))]
    return blend(0.018, ball(P, base, (0.125, 0.14, 0.095)), *(limb(P, base, knob, 0.07, 0.062) for knob in knuckles), *(limb(P, knob, tip, 0.062, 0.042) for knob, tip in zip(knuckles, toes(side, y))))


def legs(P):
    parts = []
    for side, y in FORE:
        shoulder, elbow, wrist = (side * 0.34, -0.38, 1.1), (side * 0.54, y + 0.45, 0.62), (side * OUT, y + 0.07, 0.24)
        upper = blend(0.03, ball(P, (side * 0.33, -0.4, 1.18), (0.22, 0.28, 0.36)), limb(P, shoulder, elbow, 0.2, 0.12), ball(P, (side * 0.47, y + 0.46, 0.86), (0.16, 0.17, 0.23)), ball(P, (side * 0.56, y + 0.53, 0.6), (0.09, 0.12, 0.1)))
        lower = blend(0.025, limb(P, elbow, wrist, 0.12, 0.078), ball(P, (side * 0.53, y + 0.3, 0.48), (0.13, 0.15, 0.17)), limb(P, wrist, (side * OUT, y, 0.1), 0.09, 0.1), paw(P, side, y))
        parts.append(blend(0.015, upper, lower))
    for side, y in HIND:
        hip, knee, hock = (side * 0.25, 0.52, 0.8), (side * 0.5, y - 0.26, 0.52), (side * OUT, y + 0.22, 0.32)
        thigh = blend(0.03, ball(P, (side * 0.25, 0.55, 0.8), (0.2, 0.3, 0.29)), limb(P, hip, knee, 0.21, 0.115), ball(P, (side * 0.4, y - 0.08, 0.68), (0.16, 0.24, 0.2)))
        shin = blend(0.02, limb(P, knee, hock, 0.12, 0.072), ball(P, (side * 0.5, y - 0.08, 0.48), (0.11, 0.15, 0.12)), ball(P, (side * OUT, y + 0.24, 0.33), (0.08, 0.1, 0.09)), limb(P, hock, (side * OUT, y + 0.01, 0.1), 0.078, 0.095), paw(P, side, y))
        parts.append(blend(0.015, thigh, shin))
    return blend(0.035, *parts)


def flesh(P):
    return blend(0.07, BODY.field(P), legs(P))


def skull(P):
    Q = twin(P)
    head = blend(0.035,
        ball(Q, (0, 0.04, 0.045), (0.18, 0.21, 0.15)),
        limb(Q, (0.05, -0.05, 0.02), (0.035, -0.52, -0.012), 0.11, 0.055),
        limb(Q, (0, -0.06, 0.07), (0, -0.52, 0.018), 0.08, 0.042),
        ball(Q, (0.125, 0.03, -0.055), (0.09, 0.15, 0.11)))
    jaw = blend(0.025, limb(Q, (0.13, 0.07, -0.14), (0.04, -0.44, -0.125), 0.07, 0.04), limb(Q, (0, 0.05, -0.15), (0, -0.46, -0.135), 0.085, 0.045))
    head = blend(0.008, head, jaw)
    head = blend(0.012, head,
        limb(Q, (0.03, -0.3, 0.085), (0.15, -0.16, 0.155), 0.022, 0.056), limb(Q, (0.15, -0.16, 0.155), (0.23, 0.08, 0.16), 0.052, 0.008),
        limb(Q, (0, -0.5, 0.062), (0, -0.28, 0.095), 0.02, 0.016),
        limb(Q, (0.06, -0.34, -0.015), (0.18, -0.02, -0.025), 0.016, 0.042), limb(Q, (0.18, -0.02, -0.025), (0.27, 0.2, -0.05), 0.042, 0.006),
        limb(Q, (0.11, 0.05, -0.17), (0.19, 0.22, -0.23), 0.045, 0.006))
    head = carve(0.01, head, ball(Q, (0.14, -0.19, 0.075), (0.052, 0.072, 0.024)))
    head = carve(0.006, head, ball(Q, (0.036, -0.555, 0.022), (0.014, 0.026, 0.012)))
    return carve(0.007, head, blend(0.008, limb(Q, (0.17, 0.04, -0.082), (0.095, -0.3, -0.082), 0.016, 0.016), limb(Q, (0.095, -0.3, -0.082), (0, -0.56, -0.072), 0.016, 0.014)))


def fang():
    line = [(0.075, -0.42, -0.05, 0.056), (0.105, -0.48, -0.11, 0.05), (0.108, -0.495, -0.19, 0.043), (0.104, -0.49, -0.28, 0.034), (0.096, -0.45, -0.37, 0.022)]
    points = np.array(line)
    return skin(Tube(np.column_stack([HEAD.world(points[:, :3]), points[:, 3]]), 40), 14)


def quills():
    dice = np.random.default_rng(4)
    roots, ways, lengths, widths = [], [], [], []
    for u, swings, long, wide in (
        (0.04, (-1.3, 0.0, 1.3), 0.2, 0.045),
        (0.11, (-0.75, 0.0, 0.75), 0.27, 0.055),
        (0.18, (-0.8, -0.27, 0.27, 0.8), 0.36, 0.065),
        (0.26, (-1.25, -0.65, 0.0, 0.65, 1.25), 0.5, 0.078),
        (0.34, (-0.75, -0.25, 0.25, 0.75), 0.46, 0.07),
        (0.43, (-0.3, 0.3), 0.38, 0.06),
        (0.52, (0.0,), 0.3, 0.052),
        (0.61, (0.0,), 0.24, 0.045),
        (0.7, (0.0,), 0.2, 0.04),
    ):
        for swing in swings:
            turn = BACK + swing
            out = BODY.out(u, turn)[0]
            roots.append(BODY.at(u, turn, -0.05)[0])
            ways.append(unit(BODY.ahead(u)[0] + out * 0.55))
            lengths.append(long * 1.25 * dice.uniform(0.88, 1.12))
            widths.append(wide * 1.3)
    for swing, long in ((0.0, 0.48), (1.5, 0.4), (-1.5, 0.4)):
        out = BODY.out(0.975, BACK + swing)[0]
        roots.append(BODY.at(0.975, BACK + swing, -0.02)[0])
        ways.append(unit(BODY.ahead(0.975)[0] + out * 0.35))
        lengths.append(long)
        widths.append(0.062)
    return locks(roots, ways, lengths, widths, 0.04, 0, 0.55)


def ruff():
    roots = np.array([(0.18, 0.08, 0.02), (0.2, 0.08, -0.07), (0.16, 0.08, -0.16), (0.08, 0.08, -0.22)])
    ways = np.array([(0.5, 1, 0.1), (0.55, 1, -0.2), (0.4, 1, -0.55), (0.15, 1, -0.75)])
    mesh = locks(HEAD.world(roots), ways, (0.3, 0.34, 0.3, 0.24), 0.055, 0.05, 0, 0.55)
    return pair(mesh)


def ear():
    t, x = np.linspace(0, 1, 18), np.linspace(-1, 1, 9)
    line = spline([(0.17, 0.08, 0.1), (0.27, 0.15, 0.19), (0.34, 0.27, 0.27)], 18)
    wide = np.interp(t, (0, 0.3, 0.7, 1), (0.06, 0.075, 0.045, 0.005))
    way = unit(np.gradient(line, axis=0))
    out = unit(np.cross(way, unit(np.array((0.6, -0.7, 0.3)))))
    ahead = np.cross(out, way)
    return sheet(line[:, None] + out[:, None] * (wide[:, None] * x)[..., None] + ahead[:, None] * (wide[:, None] * (0.6 * x**2 - 0.3))[..., None], 0.04)


def build():
    grey = lambda place, normal: np.full_like(place, 0.6)
    dark = lambda place, normal: np.full_like(place, 0.08)
    ivory = lambda place, normal: np.full_like(place, 0.82)
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-0.9, -1.3, -0.02), (1.05, 1.65, 2.2), 0.014), grey)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.34, -0.62, -0.32), (0.34, 0.32, 0.3), 0.008)), grey)
    eye = pair(voxels(lambda P: ball(P, (0.115, -0.19, 0.073), (0.03, 0.044, 0.018)), (0.06, -0.26, 0.03), (0.18, -0.11, 0.12), 0.004))
    dragon.add('eyes', HEAD.moved(eye), dark, wear=0)
    dragon.add('fangs', pair(fang()), ivory, wear=0.2)
    horns = pair(together(
        skin(Tube([(0.1, -0.02, 0.14, 0.075), (0.16, 0.16, 0.26, 0.064), (0.22, 0.39, 0.27, 0.044), (0.25, 0.66, 0.3, 0.009)], 34), 10),
        skin(Tube([(0.17, 0.18, 0.24, 0.036), (0.28, 0.3, 0.22, 0.024), (0.35, 0.47, 0.25, 0.008)], 18), 8)))
    dragon.add('horns', HEAD.moved(horns), ivory, wear=0.2)
    dragon.add('ears', HEAD.moved(pair(ear())), grey)
    dragon.add('ruff', ruff(), grey)
    dragon.add('quills', quills(), grey)
    tips = np.array([tip for feet in (FORE, HIND) for side, y in feet for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.025, 0.02), np.tile((0, -1, 0.15), (12, 1)), 0.19, 0.044, 0.4, 0, 0.9), ivory, wear=0.2)
    return dragon
