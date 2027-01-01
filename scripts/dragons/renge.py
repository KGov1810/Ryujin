import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, ease, limb, locks, pair, sheet, skin, spline, together, twin, unit, voxels

HEAD = Frame((0, -0.5, 2.34), pitch=0.2, size=1.1)
BACK = -np.pi / 2
BODY = Tube([
    (0, -0.44, 2.34, 0.082), (0, -0.23, 2.43, 0.096), (0, 0.07, 2.37, 0.105), (0, 0.25, 2.13, 0.118), (0, 0.17, 1.85, 0.137),
    (0, -0.08, 1.6, 0.145), (0, -0.17, 1.32, 0.165), (0, -0.02, 1.04, 0.185), (0, 0.26, 0.82, 0.205), (0.07, 0.42, 0.57, 0.22),
    (0.3, 0.3, 0.4, 0.21), (0.21, 0.04, 0.31, 0.19), (-0.13, -0.02, 0.29, 0.175), (-0.36, 0.2, 0.3, 0.16), (-0.27, 0.48, 0.35, 0.14),
    (0.04, 0.6, 0.43, 0.118), (0.38, 0.61, 0.56, 0.093), (0.62, 0.68, 0.84, 0.064), (0.63, 0.82, 1.12, 0.03),
], 340)
BELLY = np.pi / 2


def flesh(P):
    return BODY.field(P)


def front(place):
    along, turn, _ = BODY.where(place)
    away = np.abs((turn - BELLY + np.pi) % TAU - np.pi)
    return along, ease(1.15, 1.0, away) * ease(0.96, 0.9, along) * ease(0.0, 0.03, along)


def plates(place, normal):
    along, belly = front(place)
    step = (along * BODY.length / 0.15) % 1
    return belly * (0.01 + 0.028 * ease(0.0, 0.8, step) * ease(1.0, 0.88, step))


def petal(turn, root, reach, low, high, wide, curl, thick):
    t, x = np.linspace(0, 1, 16), np.linspace(-1, 1, 11)
    out = np.array((np.cos(turn), np.sin(turn), 0))
    side = np.array((-np.sin(turn), np.cos(turn), 0))
    far = root + (reach - root) * t
    up = low + (high - low) * t**1.8 + 0.07 * t**5
    outline = np.maximum(np.interp(t, (0, 0.2, 0.45, 0.65, 0.82, 0.93, 1), (0.45, 0.85, 1.0, 0.86, 0.5, 0.22, 0.04)), 0.04)
    rows = out * far[:, None, None] + side * (wide * outline[:, None] * x)[..., None] + np.array((0, 0, 1.0)) * (up[:, None] + curl * outline[:, None] * x**2 + 0.03 * t[:, None] ** 3 * (1 - x**2))[..., None]
    return sheet(rows, thick)


def lotus():
    petals = []
    for count, shift, root, reach, low, high, wide, curl, thick, dip in (
        (8, 0.0, 0.3, 0.86, 0.06, 0.08, 0.235, 0.07, 0.08, 1.0),
        (8, 0.5, 0.3, 0.69, 0.09, 0.36, 0.17, 0.08, 0.072, 0.45),
        (10, 0.25, 0.3, 0.48, 0.1, 0.34, 0.095, 0.04, 0.065, 0.5),
    ):
        for k in range(count):
            turn = (k + shift) * TAU / count - np.pi / 2
            lift = dip if np.sin(turn) < -0.6 else 1.0
            petals.append(petal(turn, root, reach, low, low + (high - low) * lift, wide, curl, thick))
    return together(*petals)


def seedpod(P):
    radial = np.sqrt(P[0] ** 2 + (P[1] + 0.34) ** 2)
    base = np.maximum(np.sqrt(P[0] ** 2 + P[1] ** 2) - 0.4, np.maximum(-P[2], P[2] - 0.11)) - 0.02
    cup = np.maximum(radial - 0.17 - 0.3 * np.clip(P[2] - 0.08, 0, 0.22), np.maximum(0.05 - P[2], P[2] - 0.27)) - 0.02
    seeds = [ball(P, (0, -0.34, 0.29), (0.055, 0.055, 0.05))]
    for k in range(7):
        turn = k * TAU / 7
        seeds.append(ball(P, (0.14 * np.cos(turn), -0.34 + 0.14 * np.sin(turn), 0.29), (0.05, 0.05, 0.045)))
    return blend(0.015, base, cup, *seeds)


def skull(P):
    Q = twin(P)
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.035), (0.135, 0.2, 0.125)),
        limb(Q, (0, -0.07, 0.015), (0, -0.33, -0.012), 0.102, 0.062),
        ball(Q, (0, -0.36, -0.006), (0.068, 0.065, 0.05)),
        ball(Q, (0.082, 0.05, -0.045), (0.07, 0.13, 0.08)))
    jaw = blend(0.03, limb(Q, (0.078, 0.07, -0.1), (0.028, -0.29, -0.095), 0.045, 0.03), limb(Q, (0, 0.05, -0.105), (0, -0.31, -0.096), 0.06, 0.034))
    head = blend(0.01, head, jaw)
    head = blend(0.018, head,
        ball(Q, (0.03, -0.37, 0.028), (0.028, 0.036, 0.024)),
        limb(Q, (0.028, -0.24, 0.05), (0.11, -0.09, 0.105), 0.016, 0.038), limb(Q, (0.11, -0.09, 0.105), (0.18, 0.12, 0.13), 0.035, 0.008),
        limb(Q, (0, -0.28, 0.045), (0, 0.0, 0.14), 0.014, 0.024),
        limb(Q, (0.07, -0.2, -0.035), (0.14, 0.04, -0.035), 0.016, 0.032), limb(Q, (0.14, 0.04, -0.035), (0.2, 0.2, -0.04), 0.032, 0.007))
    head = carve(0.01, head, ball(Q, (0.108, -0.125, 0.048), (0.038, 0.056, 0.024)))
    head = carve(0.006, head, ball(Q, (0.036, -0.41, 0.02), (0.012, 0.02, 0.01)))
    return carve(0.007, head, blend(0.01, limb(Q, (0.12, 0.0, -0.07), (0.07, -0.21, -0.075), 0.01, 0.009), limb(Q, (0.07, -0.21, -0.075), (0, -0.44, -0.06), 0.009, 0.01)))


def blade(root, way, face, long, wide, curl=0.12, thick=0.04):
    t, x = np.linspace(0, 1, 16), np.linspace(-1, 1, 9)
    way = unit(np.asarray(way, float))
    side = unit(np.cross(way, np.asarray(face, float)))
    up = np.cross(side, way)
    outline = np.maximum(np.sin(np.pi * (0.12 + 0.88 * t)) ** 0.8, 0.07)
    line = np.asarray(root, float) + way * (long * t)[:, None] + up * (curl * long * t**2)[:, None]
    return sheet(line[:, None] + side * (wide * outline[:, None] * x)[..., None] + up * (0.35 * wide * outline[:, None] * x**2)[..., None], thick)


def crest():
    made = []
    for u, long, wide in ((0.035, 0.24, 0.07), (0.1, 0.3, 0.085), (0.17, 0.34, 0.095), (0.24, 0.34, 0.095), (0.31, 0.31, 0.088), (0.38, 0.28, 0.08), (0.45, 0.24, 0.07), (0.53, 0.2, 0.06)):
        for swing, share in ((0.0, 1.0), (0.75, 0.75), (-0.75, 0.75)):
            if swing and u > 0.4:
                continue
            turn = BACK + swing
            out, ahead = BODY.out(u, turn)[0], BODY.ahead(u)[0]
            made.append(blade(BODY.at(u, turn, -0.03)[0], ahead + out * 0.5, out, long * share, wide * share))
    for u in (0.96, 0.985):
        for swing in (0.0, 2.1, -2.1):
            out, ahead = BODY.out(u, BACK + swing)[0], BODY.ahead(u)[0]
            made.append(blade(BODY.at(u, BACK + swing, -0.015)[0], ahead + out * 0.45, out, 0.28, 0.08))
    return together(*made)


def headpetals():
    made = []
    for root, way, long, wide in (
        ((0, 0.02, 0.14), (0, 1, 0.75), 0.34, 0.085), ((0.08, 0.08, 0.11), (0.45, 1, 0.5), 0.32, 0.08), ((0.12, 0.1, 0.04), (0.8, 1, 0.12), 0.3, 0.075), ((0.11, 0.1, -0.04), (0.7, 1, -0.3), 0.26, 0.065),
    ):
        for side in (1, -1) if root[0] else (1,):
            start, aim = np.array(root) * (side, 1, 1), np.array(way) * (side, 1, 1)
            made.append(blade(HEAD.world(start - unit(aim) * 0.03), unit(aim) @ HEAD.turn.T, np.array((side * 0.4, 0, 1)), long, wide, 0.18))
    return together(*made)


def wings():
    made = []
    u = 0.285
    for side in (1, -1):
        root = BODY.at(u, BACK, -0.14)[0] + (side * 0.15, 0, 0)
        arm = root + (side * 0.15, 0.07, 0.11)
        made.append(skin(Tube([(*root, 0.085), (*arm, 0.05)], 20), 10))
        for way, long, wide in (((0.7, 0.35, 0.7), 0.54, 0.14), ((1.0, 0.55, 0.22), 0.56, 0.14), ((0.7, 0.8, -0.15), 0.42, 0.11)):
            made.append(blade(arm - (side * 0.04, 0, 0), np.array(way) * (side, 1, 1), np.array((side * -0.25, -0.75, 0.65)), long, wide, 0.14, 0.05))
    return together(*made)


def build():
    grey = lambda place, normal: np.full_like(place, 0.6)
    pale = lambda place, normal: np.full_like(place, 0.72)
    dark = lambda place, normal: np.full_like(place, 0.08)
    heart = lambda place, normal: np.where(place[:, 2:3] > 0.13, 0.82, 0.45) * np.ones_like(place)
    hide = lambda place, normal: (0.6 + 0.16 * front(place)[1])[:, None] * np.ones_like(place)
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-0.7, -0.6, 0.05), (0.9, 1.0, 2.6), 0.012), hide, plates)
    dragon.add('lotus', lotus(), pale)
    dragon.add('heart', voxels(seedpod, (-0.45, -0.6, -0.04), (0.45, 0.45, 0.4), 0.008), heart)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.27, -0.46, -0.22), (0.27, 0.3, 0.24), 0.0075)), grey)
    eye = pair(voxels(lambda P: ball(P, (0.085, -0.125, 0.047), (0.03, 0.044, 0.018)), (0.03, -0.2, 0.0), (0.14, -0.05, 0.1), 0.004))
    dragon.add('eyes', HEAD.moved(eye), dark, wear=0)
    horns = pair(skin(Tube([(0.065, 0.03, 0.11, 0.036), (0.1, 0.15, 0.24, 0.031), (0.14, 0.29, 0.32, 0.022), (0.18, 0.45, 0.36, 0.008)], 30), 10))
    dragon.add('horns', HEAD.moved(horns), pale, wear=0.2)
    whiskers = pair(skin(Tube([(0.04, -0.37, -0.01, 0.025), (0.16, -0.43, -0.02, 0.023), (0.29, -0.42, -0.09, 0.021), (0.39, -0.31, -0.17, 0.019), (0.44, -0.18, -0.24, 0.018), (0.47, -0.02, -0.25, 0.017)], 44), 8))
    dragon.add('whiskers', HEAD.moved(whiskers), grey)
    dragon.add('headpetals', headpetals(), pale)
    dragon.add('crest', crest(), pale)
    dragon.add('wings', wings(), pale)
    return dragon
