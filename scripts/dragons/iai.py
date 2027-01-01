import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, limb, locks, pair, skin, together, unit, voxels

HEAD = Frame((0, -1.47, 1.4), pitch=0.2, size=1.0)
HAT = Frame((-0.1, -0.46, 1.4), pitch=-0.5, roll=-0.14)
BRIM, CONE = 0.55, 0.27
BACK = -np.pi / 2

BODY = Tube([
    (0, -1.42, 1.41, 0.11), (0, -1.27, 1.47, 0.125), (0, -1.1, 1.44, 0.13), (0, -0.95, 1.31, 0.145), (0, -0.8, 1.13, 0.185), (0, -0.62, 0.95, 0.27), (0, -0.34, 0.92, 0.3),
    (0, -0.06, 1.01, 0.235), (0, 0.2, 1.1, 0.175), (0, 0.46, 1.16, 0.18), (0, 0.7, 1.16, 0.16), (0, 0.92, 1.1, 0.125), (-0.03, 1.16, 1.03, 0.1),
    (-0.1, 1.4, 1.06, 0.086), (-0.16, 1.58, 1.24, 0.074), (-0.15, 1.62, 1.48, 0.063), (-0.07, 1.57, 1.7, 0.052), (0.0, 1.57, 1.9, 0.04), (0.02, 1.64, 2.06, 0.026),
], 280)
PLANTED = (-1, -0.98)
HIND = ((1, 0.42), (-1, 0.72))
OUT = 0.36
HILT, GUARD, END = (np.array(v) for v in ((0.56, -1.4, 0.98), (0.47, -0.82, 1.02), (0.175, 0.9, 1.24)))
WRIST = np.array((0.53, -0.86, 0.92))


def grey(place, normal):
    return np.full_like(place, 0.6)


def toes(side, y):
    return [np.array((side * (OUT + shift), y - reach, 0.04)) for shift, reach in ((-0.12, 0.19), (0.0, 0.26), (0.12, 0.2))]


def paw(P, side, y):
    base = (side * OUT, y, 0.085)
    knuckles = [(side * (OUT + shift), y - reach, 0.085) for shift, reach in ((-0.08, 0.09), (0.0, 0.13), (0.08, 0.1))]
    return blend(0.018, ball(P, base, (0.1, 0.12, 0.08)), *(limb(P, base, knob, 0.055, 0.052) for knob in knuckles), *(limb(P, knob, tip, 0.05, 0.034) for knob, tip in zip(knuckles, toes(side, y))), limb(P, base, (side * OUT, y + 0.16, 0.05), 0.048, 0.022))


GRIP = [((0.53, -0.95, 1.07), (0.6, -0.97, 0.98), (0.57, -0.97, 0.9)), ((0.535, -1.04, 1.07), (0.615, -1.07, 0.98), (0.58, -1.07, 0.9)), ((0.54, -1.12, 1.06), (0.615, -1.16, 0.98), (0.585, -1.16, 0.9))]


def legs(P):
    side, y = PLANTED
    x = side * OUT
    elbow, wrist = (side * 0.37, y + 0.44, 0.58), (x, y + 0.1, 0.2)
    planted = blend(0.05, ball(P, (side * 0.2, -0.48, 0.96), (0.16, 0.23, 0.27)), limb(P, (side * 0.24, -0.46, 0.94), elbow, 0.185, 0.13), limb(P, elbow, wrist, 0.138, 0.09), ball(P, (side * 0.385, y + 0.31, 0.46), (0.095, 0.11, 0.15)), limb(P, wrist, (x, y, 0.09), 0.09, 0.09), paw(P, side, y))
    elbow = (0.52, -0.34, 0.63)
    raised = blend(0.045, ball(P, (0.2, -0.46, 0.96), (0.16, 0.23, 0.27)), limb(P, (0.24, -0.46, 0.94), elbow, 0.185, 0.125), limb(P, elbow, WRIST, 0.135, 0.086), ball(P, (0.53, -0.46, 0.67), (0.095, 0.15, 0.11)))
    hand = blend(0.018, ball(P, (0.53, -0.99, 1.03), (0.078, 0.14, 0.078)), limb(P, WRIST, (0.53, -0.96, 1.03), 0.082, 0.074), *(blend(0.01, limb(P, a, b, 0.05, 0.042), limb(P, b, c, 0.042, 0.03)) for a, b, c in GRIP))
    parts = [planted, blend(0.03, raised, hand)]
    for side, y in HIND:
        x = side * OUT
        knee, hock = (side * 0.37, y - 0.24, 0.66), (x, y + 0.27, 0.37)
        parts.append(blend(0.05, ball(P, (side * 0.17, 0.5, 1.02), (0.17, 0.28, 0.27)), limb(P, (side * 0.21, 0.47, 0.98), knee, 0.215, 0.14), limb(P, knee, hock, 0.145, 0.082), ball(P, (side * 0.37, y - 0.03, 0.57), (0.095, 0.14, 0.14)), limb(P, hock, (x, y + 0.03, 0.09), 0.085, 0.085), paw(P, side, y)))
    return blend(0.03, *parts)


def flesh(P):
    return blend(0.05, BODY.field(P), legs(P), limb(P, GUARD + (-0.1, 0.2, -0.05), END + (-0.07, -0.25, -0.07), 0.07, 0.055))


def relief(place, normal):
    along, turn, away = BODY.where(place)
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    step = (along * BODY.length / 0.125 + 0.45 * front) % 1
    return 0.03 * np.clip((1.0 - front) * 12, 0, 1) * np.clip((0.06 - away + BODY._read(BODY.radius, along)) * 20, 0, 1) * np.clip(step * 1.2, 0, 1) * np.clip((1 - step) * 8, 0, 1)


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.04,
        ball(Q, (0, 0.05, 0.04), (0.14, 0.24, 0.125)),
        limb(Q, (0, -0.08, 0.01), (0, -0.4, -0.045), 0.11, 0.062),
        ball(Q, (0, -0.43, -0.04), (0.064, 0.085, 0.052)),
        ball(Q, (0.1, 0.07, -0.05), (0.068, 0.16, 0.085)))
    jaw = blend(0.03, limb(Q, (0.095, 0.1, -0.13), (0.03, -0.38, -0.13), 0.048, 0.03), limb(Q, (0, 0.06, -0.125), (0, -0.41, -0.13), 0.066, 0.036))
    head = blend(0.01, head, jaw)
    head = blend(0.016, head,
        limb(Q, (0.03, -0.4, 0.0), (0.06, -0.24, 0.07), 0.018, 0.024), limb(Q, (0.06, -0.24, 0.07), (0.15, -0.07, 0.115), 0.026, 0.042), limb(Q, (0.15, -0.07, 0.115), (0.235, 0.2, 0.16), 0.042, 0.008),
        limb(Q, (0.065, -0.32, -0.055), (0.145, -0.01, -0.05), 0.016, 0.034), limb(Q, (0.145, -0.01, -0.05), (0.25, 0.26, -0.07), 0.038, 0.008),
        limb(Q, (0.09, 0.08, -0.14), (0.15, 0.27, -0.21), 0.034, 0.008),
        limb(Q, (0, -0.38, -0.14), (0, -0.2, -0.24), 0.03, 0.008))
    head = carve(0.012, head, ball(Q, (0.15, -0.155, 0.035), (0.05, 0.085, 0.027)))
    head = carve(0.008, head, ball(Q, (0.045, -0.49, -0.022), (0.013, 0.028, 0.011)))
    return carve(0.006, head, blend(0.01, limb(Q, (0.14, 0.0, -0.085), (0.075, -0.36, -0.096), 0.011, 0.01), limb(Q, (0.075, -0.36, -0.096), (0, -0.54, -0.09), 0.01, 0.01)))


def hat(P):
    far = np.hypot(P[0], P[1])
    turn = np.arctan2(P[1], P[0])
    slope = np.hypot(1, CONE / BRIM)
    rib = 0.007 * np.cos(turn * 18) * np.clip(far / BRIM, 0, 1)
    top = CONE * (1 - far / BRIM)
    shell = np.maximum(np.abs(P[2] - top) / slope - 0.024 - rib, far - BRIM)
    return blend(0.02, shell, np.hypot(far - BRIM, P[2]) - 0.034, ball(P, (0, 0, CONE), (0.06, 0.06, 0.045)))


def scarf(P):
    turn = np.linspace(0, TAU, 40)
    parts = [Tube([(*place, 0.066 - 0.012 * np.cos(angle * 3)) for place, angle in zip(BODY.at(np.full(40, u) + 0.012 * np.sin(turn + lean), turn, 0.02), turn)], 120).field(P) for u, lean in ((0.118, 0.0), (0.148, 1.4))]
    return blend(0.012, *parts, ball(P, KNOT, (0.085, 0.085, 0.085)))


KNOT = BODY.at(0.135, np.pi, 0.07)[0]


def straps():
    made = []
    for side in (1, -1):
        rim = HAT.world((side * 0.3, -0.38, 0.06))
        throat = BODY.at(0.2, np.pi / 2, 0.025)[0]
        made.append(skin(Tube([(*rim, 0.022), (side * 0.25, -0.98, 1.38, 0.022), (side * 0.15, -1.1, 1.24, 0.022), (*throat, 0.022)], 30), 8))
    return together(*made)


def streamer(points, widths):
    return skin(Tube([(*place, wide) for place, wide in zip(points, widths)], 60, side=(-0.6, 0, 0.8), flat=0.24), 16)


def build():
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-0.65, -1.5, -0.02), (0.72, 1.8, 2.15), 0.0135), grey, relief)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.3, -0.6, -0.3), (0.3, 0.4, 0.3), 0.009)), grey)
    eye = pair(voxels(lambda P: ball(P, (0.118, -0.15, 0.034), (0.042, 0.056, 0.022)), (0.04, -0.25, -0.04), (0.2, -0.03, 0.1), 0.006))
    dragon.add('eyes', HEAD.moved(eye), grey)
    horns = pair(skin(Tube([(0.08, 0.05, 0.1, 0.062), (0.16, 0.17, 0.19, 0.06), (0.29, 0.29, 0.26, 0.052), (0.41, 0.37, 0.37, 0.038), (0.46, 0.38, 0.52, 0.022), (0.455, 0.34, 0.63, 0.006)], 40), 12))
    ears = pair(locks([(0.14, 0.1, 0.03), (0.14, 0.12, -0.05), (0.12, 0.12, -0.12), (0.045, 0.02, 0.15)], [(0.9, 0.7, -0.02), (0.6, 0.9, -0.25), (0.35, 0.9, -0.6), (0.15, 1, 0.5)], [0.32, 0.27, 0.22, 0.24], [0.055, 0.045, 0.04, 0.038], 0.05, flat=0.5))
    dragon.add('horns', HEAD.moved(together(horns, ears)), grey)

    dragon.add('hat', HAT.moved(voxels(hat, (-0.62, -0.62, -0.08), (0.62, 0.62, 0.36), 0.0125)), grey)
    dragon.add('straps', straps(), grey)
    dragon.add('scarf', voxels(scarf, (-0.4, -1.5, 1.0), (0.4, -0.8, 1.75), 0.011), grey)
    ends = [streamer([KNOT, (-0.33, -0.98, 1.34), (-0.43, -0.72, 1.21), (-0.43, -0.4, 1.15), (-0.34, -0.08, 1.18), (-0.38, 0.24, 1.25), (-0.52, 0.5, 1.2), (-0.53, 0.72, 1.23)], (0.06, 0.08, 0.1, 0.12, 0.135, 0.14, 0.11, 0.03)),
        streamer([KNOT, (-0.31, -1.05, 1.22), (-0.42, -0.84, 1.06), (-0.45, -0.6, 0.97), (-0.4, -0.34, 0.97), (-0.43, -0.08, 0.9), (-0.54, 0.12, 0.86), (-0.56, 0.3, 0.9)], (0.06, 0.075, 0.09, 0.1, 0.11, 0.115, 0.09, 0.03))]
    dragon.add('scarf ends', together(*ends), grey)

    bow = np.array((0, 0, -0.07))
    sheath = skin(Tube([(*(GUARD + (END - GUARD) * t + bow * 4 * t * (1 - t)), r) for t, r in ((0, 0.08), (0.25, 0.077), (0.5, 0.074), (0.75, 0.07), (0.97, 0.064), (1, 0.035))], 60, flat=0.75), 16)
    grip = Tube([(*(GUARD + (HILT - GUARD) * t), 0.052) for t in np.linspace(0, 1, 5)], 60)
    grip.radius *= 1 + 0.1 * np.abs(np.sin(np.linspace(0, 8 * np.pi, 60)))
    way = unit(HILT - GUARD)
    guard = voxels(lambda P: np.maximum(limb(P, GUARD - way * 0.001, GUARD + way * 0.001, 0.135, 0.135), np.abs(way @ (P - GUARD[:, None])) - 0.026), GUARD - 0.2, GUARD + 0.2, 0.01)
    dragon.add('sabre', together(sheath, skin(grip, 12), guard), grey)
    turn = np.linspace(0, TAU, 40)
    for name, u in (('girth', 0.43), ('sash', 0.55)):
        dragon.add(name, skin(Tube([(*place, 0.045) for place in BODY.at(np.full(40, u), turn, 0.012)], 120), 10), grey)

    u = np.concatenate([np.linspace(0.055, 0.1, 2), np.linspace(0.44, 0.93, 15)])
    size = np.interp(u, (0, 0.1, 0.44, 0.55, 0.75, 0.93), (0.2, 0.24, 0.25, 0.25, 0.18, 0.12))
    dragon.add('crest', locks(BODY.at(u, BACK, -0.03), BODY.out(u, BACK) * 0.75 + BODY.ahead(u), size, size * 0.24, 0, flat=0.55), grey)
    spurs = [((-0.37, -0.52, 0.6), (-0.1, 1, 0.35), 0.3), ((-0.37, -0.58, 0.48), (-0.1, 1, 0.1), 0.24), ((-0.37, -0.68, 0.38), (-0.1, 1, -0.1), 0.18), ((0.52, -0.3, 0.64), (0.25, 1, 0.3), 0.28), ((0.54, -0.38, 0.55), (0.25, 1, -0.15), 0.22)]
    spurs += [((side * (OUT + 0.01), y + shift, z), (0, 1, rise), size) for side, y in HIND for shift, z, rise, size in ((0.28, 0.39, 0.45, 0.26), (0.16, 0.5, 0.6, 0.22), (0.2, 0.28, 0.0, 0.16))]
    dragon.add('spurs', locks(*(np.array(c) for c in zip(*((a, b) for a, b, _ in spurs))), [s[2] for s in spurs], 0.045, 0, flat=0.6), grey)
    tip = BODY.at(0.985, 0)[0]
    plume = locks([tip + (0, 0, -0.06), tip + (0, -0.01, -0.14), tip + (0, 0.02, -0.14)], [(0, 0.3, 1), (0, -0.5, 1), (0, 0.9, 0.9)], [0.42, 0.17, 0.2], [0.1, 0.04, 0.045], -0.1, flat=0.3)
    dragon.add('tail tip', plume, grey)
    tips = np.array([tip for side, y in (PLANTED, *HIND) for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.02, 0.01), np.tile((0, -1, 0.15), (9, 1)), 0.17, 0.034, 0.4, 0, 0.95), grey)
    ends = np.array([c for _, _, c in GRIP])
    dragon.add('talons', locks(ends, np.tile((-0.25, -0.1, -1), (3, 1)), 0.13, 0.03, 0, 0, 0.95), grey)
    return dragon
