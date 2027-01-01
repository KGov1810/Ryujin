import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, limb, locks, pair, sheet, skin, spline, together, unit, voxels

HEAD = Frame((0, -0.56, 2.15), pitch=0.26, size=0.96)
BODY = Tube([
    (0, -0.52, 2.14, 0.1), (0, -0.37, 2.15, 0.125), (0, -0.25, 2.03, 0.14), (0, -0.22, 1.84, 0.16), (0, -0.28, 1.62, 0.215), (0, -0.37, 1.38, 0.295), (0, -0.25, 1.12, 0.31),
    (0, -0.06, 0.86, 0.275), (0, 0.16, 0.62, 0.285), (0, 0.38, 0.42, 0.27), (0.03, 0.66, 0.27, 0.19), (0.2, 0.92, 0.17, 0.145), (0.5, 1.0, 0.13, 0.12), (0.78, 0.82, 0.12, 0.108),
    (0.92, 0.48, 0.11, 0.1), (0.94, 0.08, 0.11, 0.094), (0.86, -0.34, 0.1, 0.088), (0.66, -0.72, 0.1, 0.08), (0.32, -0.95, 0.1, 0.07), (-0.06, -1.0, 0.11, 0.058), (-0.38, -0.92, 0.16, 0.044), (-0.55, -0.82, 0.28, 0.03), (-0.58, -0.84, 0.42, 0.012),
], 420)
BACK = -np.pi / 2
FORE = ((1, -0.52), (-1, -0.46))
HIND = ((1, -0.2), (-1, -0.14))
NEAR, FAR = 0.2, 0.46


def toes(side, y, out):
    return [np.array((side * (out + shift), y - reach, 0.036)) for shift, reach in ((-0.085, 0.14), (0.0, 0.185), (0.085, 0.14))]


def paw(P, side, y, out):
    base = (side * out, y, 0.08)
    knuckles = [(side * (out + shift), y - reach, 0.07) for shift, reach in ((-0.06, 0.07), (0.0, 0.095), (0.06, 0.07))]
    return blend(0.02, ball(P, base, (0.105, 0.12, 0.085)), *(limb(P, base, knob, 0.058, 0.052) for knob in knuckles), *(limb(P, knob, tip, 0.05, 0.036) for knob, tip in zip(knuckles, toes(side, y, out))))


def legs(P):
    parts = []
    for side, y in FORE:
        shoulder, elbow, wrist = (side * 0.2, -0.3, 1.22), (side * 0.25, -0.26, 0.78), (side * NEAR, y + 0.05, 0.22)
        parts.append(blend(0.04, ball(P, shoulder, (0.17, 0.22, 0.27)), limb(P, shoulder, elbow, 0.17, 0.13), limb(P, elbow, wrist, 0.135, 0.09), limb(P, wrist, (side * NEAR, y, 0.09), 0.09, 0.088), paw(P, side, y, NEAR)))
    for side, y in HIND:
        hip, knee = (side * 0.27, 0.3, 0.42), (side * 0.4, y + 0.1, 0.46)
        parts.append(blend(0.05, ball(P, hip, (0.2, 0.33, 0.33)), limb(P, hip, knee, 0.22, 0.13), limb(P, knee, (side * FAR, y + 0.24, 0.14), 0.12, 0.085), limb(P, (side * FAR, y + 0.24, 0.12), (side * FAR, y, 0.085), 0.085, 0.08), paw(P, side, y, FAR)))
    return blend(0.03, *parts)


def flesh(P):
    return blend(0.05, BODY.field(P), legs(P))


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.05,
        ball(Q, (0, 0.05, 0.05), (0.155, 0.23, 0.145)),
        limb(Q, (0, -0.1, 0.02), (0, -0.36, -0.03), 0.118, 0.075),
        ball(Q, (0, -0.4, -0.022), (0.075, 0.075, 0.056)),
        ball(Q, (0.105, 0.05, -0.05), (0.075, 0.15, 0.085)))
    jaw = blend(0.03, limb(Q, (0.1, 0.07, -0.11), (0.035, -0.33, -0.11), 0.054, 0.036), limb(Q, (0, 0.05, -0.11), (0, -0.36, -0.11), 0.07, 0.04))
    head = blend(0.012, head, jaw)
    head = blend(0.02, head,
        limb(Q, (0.035, -0.32, 0.04), (0.07, -0.2, 0.08), 0.014, 0.024), limb(Q, (0.07, -0.2, 0.08), (0.155, -0.04, 0.14), 0.03, 0.036), limb(Q, (0.155, -0.04, 0.14), (0.215, 0.16, 0.22), 0.034, 0.007),
        limb(Q, (0.07, -0.3, -0.045), (0.14, 0.0, -0.04), 0.016, 0.032), limb(Q, (0.14, 0.0, -0.04), (0.22, 0.24, -0.06), 0.036, 0.007),
        limb(Q, (0.1, 0.08, -0.12), (0.15, 0.26, -0.19), 0.038, 0.007),
        limb(Q, (0, -0.36, 0.035), (0, -0.04, 0.18), 0.012, 0.034),
        ball(Q, (0.04, -0.44, 0.005), (0.026, 0.036, 0.024)),
        limb(Q, (0.022, -0.34, -0.13), (0.03, -0.27, -0.25), 0.026, 0.007))
    head = carve(0.014, head, ball(Q, (0.158, -0.12, 0.05), (0.05, 0.074, 0.028)))
    head = carve(0.007, head, ball(Q, (0.052, -0.47, 0.0), (0.012, 0.024, 0.011)))
    return carve(0.007, head, blend(0.01, limb(Q, (0.14, -0.0, -0.085), (0.07, -0.34, -0.078), 0.01, 0.009), limb(Q, (0.07, -0.34, -0.078), (0, -0.5, -0.07), 0.009, 0.009)))


def ears():
    line = spline([(0.12, 0.08, 0.0), (0.23, 0.18, 0.0), (0.31, 0.32, -0.03), (0.34, 0.47, -0.09)], 14)
    t = np.linspace(0, 1, 14)
    half = np.interp(t, (0, 0.35, 1), (0.036, 0.05, 0.005))
    across = np.linspace(-1, 1, 7)
    way, top = unit(np.gradient(line, axis=0)), np.array((1, -0.15, 0.55))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    return sheet(line[:, None] + side[:, None] * (half[:, None] * across)[..., None] + up[:, None] * (across**2 * half[:, None] * 0.55)[..., None], 0.04)


def talisman(root, way, top, long, half, curl, thick=0.034):
    way = unit(np.asarray(way, float))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    t, x = np.array([0, 0.14, 0.3, 0.46, 0.62, 0.76, 0.88, 1.0]), np.array([-1, -0.97, -0.5, 0, 0.5, 0.97, 1])
    far = t[:, None] * (1 - 0.16 * np.abs(x) ** 1.0 * (t[:, None] > 0.95))
    return sheet(root + way * (far * long)[..., None] + side * np.broadcast_to(x * half, far.shape)[..., None] + up * (curl * long * far**2.6 - 0.16 * half * x**2)[..., None], thick)


def surface(y, z, side):
    x = np.linspace(0.9, 0.0, 400)
    inside = flesh(np.stack([side * x, x * 0 + y, x * 0 + z])) < 0
    at = np.array((side * x[inside.argmax()], y, z))
    near = at[:, None] + 0.01 * np.concatenate([np.eye(3), -np.eye(3)], 1)
    field = flesh(near)
    return at, unit(field[:3] - field[3:])


def papers(dice):
    made = []
    for k, row in enumerate(np.linspace(0.1, 0.47, 11)):
        girth = BODY._read(BODY.radius, np.array([row]))[0]
        half = np.interp(row, (0.1, 0.25, 0.47), (0.07, 0.105, 0.11))
        gap = 2.1 * half / (girth + 0.02)
        for turn in (np.arange(-5, 6) + 0.5 * (k % 2)) * gap:
            if abs(turn) > np.interp(row, (0.1, 0.2, 0.3, 0.47), (1.3, 1.5, 1.45, 1.2)):
                continue
            at, out, ahead = BODY.at(row, BACK + turn, 0.0)[0], BODY.out(row, BACK + turn)[0], BODY.ahead(np.array([row]))[0]
            made.append(talisman(at, ahead + out * 0.2 + np.array((0, 0, -0.12)), out, half * 3.8 * dice.uniform(0.94, 1.06), half, 0.17 + 0.06 * dice.uniform(-1, 1)))
    for k, row in enumerate(np.linspace(0.51, 0.9, 15)):
        girth = BODY._read(BODY.radius, np.array([row]))[0]
        for turn in ((-0.62, 0.62) if k % 2 else (0.0,)):
            at, out, ahead = BODY.at(row, BACK + turn, -0.005)[0], BODY.out(row, BACK + turn)[0], BODY.ahead(np.array([row]))[0]
            made.append(talisman(at, ahead + out * 0.24, out, girth * 2.1 + 0.04, girth * 0.7, 0.14))
    spots = [(-0.38, 1.42), (-0.2, 1.38), (-0.46, 1.24), (-0.28, 1.2), (-0.1, 1.16), (-0.37, 1.04), (-0.19, 1.0), (0.08, 0.74), (0.27, 0.72), (-0.02, 0.58), (0.17, 0.57), (0.36, 0.56), (0.08, 0.42), (0.27, 0.41), (0.46, 0.4)]
    for y, z in spots:
        for side in (1, -1):
            at, out = surface(y, z, side)
            way = np.array((0, 0.28 if z > 0.9 else 0.45, -1.0))
            way = unit(way - out * (way @ out))
            made.append(talisman(at - way * 0.05, way + out * 0.12, out, 0.37, 0.1, 0.14))
    return together(*made)


def cord(points, radius=0.032, count=40):
    return skin(Tube([(*p, radius) for p in points], count), 10)


def knot():
    K = Frame((0, -0.03, 1.72), pitch=1.15, yaw=np.pi, size=1.3)
    made = [cord([(0, 0, 0.0), (side * 0.12, 0.1, 0.03), (side * 0.3, 0.16, 0.06), (side * 0.38, 0.05, 0.07), (side * 0.3, -0.07, 0.06), (side * 0.12, -0.05, 0.03), (0, 0, 0.0)]) for side in (1, -1)]
    made.append(cord([(0, 0, 0.02), (-0.09, 0.13, 0.05), (-0.07, 0.3, 0.07), (0.07, 0.3, 0.07), (0.09, 0.13, 0.05), (0, 0, 0.02)]))
    for side in (1, -1):
        made.append(cord([(0, 0, 0.02), (side * 0.07, -0.16, 0.05), (side * 0.13, -0.34, 0.07), (side * 0.11, -0.5, 0.08)]))
        made.append(skin(Tube([(side * 0.11, -0.48, 0.08, 0.045), (side * 0.112, -0.53, 0.082, 0.052), (side * 0.112, -0.56, 0.082, 0.036), (side * 0.115, -0.66, 0.085, 0.056), (side * 0.118, -0.74, 0.085, 0.05)], 20), 12))
    core = voxels(lambda P: blend(0.02, limb(P, (-0.07, 0, 0.03), (0.07, 0, 0.03), 0.062, 0.062), limb(P, (0, -0.06, 0.03), (0, 0.06, 0.03), 0.062, 0.062)), (-0.2, -0.2, -0.1), (0.2, 0.2, 0.2), 0.012)
    return K.moved(together(*made, core))


def collar():
    turn = np.linspace(0, TAU, 50)
    row = 0.158 + 0.052 * (0.5 + 0.5 * np.cos(turn - np.pi / 2))
    return skin(Tube([(*p, 0.034) for p in BODY.at(row, turn, 0.012)], 90), 10)


BELL = np.array((0, -0.79, 1.4))


def bell(P):
    Q = P - BELL.astype(P.dtype)[:, None]
    whole = np.sqrt((Q**2).sum(0)) - 0.215
    band = np.sqrt((np.hypot(Q[0], Q[1]) - 0.215) ** 2 + Q[2] ** 2) - 0.027
    whole = np.minimum(whole, band)
    whole = np.minimum(whole, np.sqrt((np.hypot(Q[0], Q[2] - 0.245) - 0.045) ** 2 + Q[1] ** 2) - 0.022)
    slit = np.maximum(np.abs(Q[0]) - 0.02, np.maximum(Q[2] + 0.04, -0.13 - Q[2] - 0.2))
    holes = np.sqrt(Q[0] ** 2 + (Q[1] + 0.2) ** 2 + (Q[2] + 0.06) ** 2) - 0.048
    core = np.sqrt((Q**2).sum(0)) - 0.155
    return np.maximum(whole, -np.maximum(np.minimum(slit, holes), -core))


def build():
    dice = np.random.default_rng(5)
    grey = lambda place, normal: np.full_like(place, 0.6)
    dark = lambda place, normal: np.full_like(place, 0.06)
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-0.8, -1.2, -0.02), (1.15, 1.25, 2.35), 0.0145), grey)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.32, -0.55, -0.3), (0.32, 0.38, 0.34), 0.0085)), grey)
    dragon.add('eyes', HEAD.moved(pair(voxels(lambda P: ball(P, (0.128, -0.12, 0.05), (0.042, 0.054, 0.022)), (0.05, -0.25, -0.03), (0.22, 0.0, 0.12), 0.005))), dark)
    horns = skin(Tube([(0.09, 0.04, 0.13, 0.055), (0.17, 0.17, 0.22, 0.053), (0.28, 0.35, 0.27, 0.042), (0.35, 0.55, 0.36, 0.027), (0.33, 0.68, 0.52, 0.007)], 36), 12)
    dragon.add('horns', HEAD.moved(pair(horns)), grey)
    spines = skin(Tube([(0, 0.0, 0.16, 0.045), (0, 0.13, 0.25, 0.036), (0, 0.27, 0.29, 0.02), (0, 0.38, 0.35, 0.006)], 24), 10)
    low = skin(Tube([(0.13, 0.1, 0.08, 0.036), (0.21, 0.24, 0.13, 0.03), (0.27, 0.38, 0.14, 0.018), (0.3, 0.48, 0.19, 0.006)], 24), 10)
    dragon.add('spines', HEAD.moved(together(spines, pair(low))), grey)
    dragon.add('ears', HEAD.moved(pair(ears())), grey)
    dragon.add('papers', papers(dice), grey)
    dragon.add('knot', knot(), grey)
    dragon.add('collar', collar(), grey)
    dragon.add('bell', voxels(bell, BELL - 0.3, BELL + 0.35, 0.01), lambda place, normal: np.full_like(place, 0.45))
    tips = np.array([tip for feet, out in ((FORE, NEAR), (HIND, FAR)) for side, y in feet for tip in toes(side, y, out)])
    dragon.add('claws', locks(tips + (0, 0.012, 0.006), np.tile((0, -1, 0.1), (12, 1)), 0.1, 0.027, 0.35, 0, 0.95), grey)
    return dragon
