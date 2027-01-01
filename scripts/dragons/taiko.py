import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, limb, locks, pair, skin, together, unit, voxels

HEAD = Frame((0, -0.4, 1.9), pitch=0.26, size=1.02)
AXIS = np.array((0, -np.cos(np.radians(50)), np.sin(np.radians(50))))
RISE = np.array((0, np.sin(np.radians(50)), np.cos(np.radians(50))))
SIDE = np.array((1.0, 0, 0))
DRUM = np.array((0, -0.64, 0.99))
WIDE, DEEP = 0.5, 0.56
BACK = -np.pi / 2
OUT, FOOT = 0.66, -0.52

BODY = Tube([
    (0, -0.35, 1.91, 0.14), (0, -0.18, 1.98, 0.17), (0, 0.03, 1.95, 0.18), (0, 0.18, 1.81, 0.19), (0, 0.24, 1.61, 0.215), (0, 0.18, 1.36, 0.33), (0, 0.17, 1.08, 0.41),
    (0, 0.3, 0.8, 0.42), (0, 0.42, 0.52, 0.42), (0.02, 0.74, 0.34, 0.3), (0.08, 1.04, 0.22, 0.2), (0.22, 1.3, 0.17, 0.16), (0.43, 1.46, 0.17, 0.135), (0.62, 1.45, 0.25, 0.115), (0.7, 1.33, 0.42, 0.095), (0.66, 1.22, 0.62, 0.07),
], 280)


def grey(place, normal):
    return np.full_like(place, 0.6)


def on_drum(across, up, lift):
    return DRUM + SIDE * across + RISE * up + AXIS * lift


def toes(side):
    return [np.array((side * (OUT + shift), FOOT - reach, 0.045)) for shift, reach in ((-0.14, 0.2), (0.0, 0.28), (0.15, 0.22))]


def foot(P, side):
    base = (side * OUT, FOOT, 0.11)
    knuckles = [(side * (OUT + shift), FOOT - reach, 0.095) for shift, reach in ((-0.095, 0.09), (0.0, 0.14), (0.1, 0.1))]
    return blend(0.02, ball(P, base, (0.135, 0.17, 0.11)), *(limb(P, base, knob, 0.072, 0.068) for knob in knuckles), *(limb(P, knob, tip, 0.066, 0.042) for knob, tip in zip(knuckles, toes(side))), limb(P, base, (side * OUT, FOOT + 0.26, 0.08), 0.1, 0.07))


WRIST = on_drum(0.34, 0.24, 0.17)
PALM = on_drum(0.27, 0.1, 0.085)
FINGERS = [(on_drum(a, b, 0.085), on_drum(c, d, 0.05)) for a, b, c, d in ((0.18, 0.03, 0.12, -0.05), (0.255, 0.0, 0.225, -0.1), (0.335, 0.02, 0.345, -0.08))]


def arm(P):
    shoulder, elbow = (0.35, 0.0, 1.29), (0.62, 0.03, 1.02)
    hand = blend(0.022, ball(P, PALM, (0.125, 0.12, 0.1)), limb(P, WRIST, PALM, 0.1, 0.095), *(blend(0.01, limb(P, PALM, a, 0.065, 0.064), limb(P, a, b, 0.062, 0.044)) for a, b in FINGERS))
    return blend(0.03, blend(0.06, ball(P, shoulder, (0.23, 0.26, 0.3)), limb(P, shoulder, elbow, 0.21, 0.155), limb(P, elbow, WRIST, 0.165, 0.11), ball(P, (0.58, -0.12, 1.15), (0.135, 0.17, 0.14))), hand)


def leg(P):
    hip, knee, ankle = (0.34, 0.36, 0.42), (0.66, -0.2, 0.58), (OUT, FOOT + 0.14, 0.17)
    return blend(0.06, ball(P, hip, (0.26, 0.34, 0.34)), limb(P, hip, knee, 0.26, 0.17), limb(P, knee, ankle, 0.17, 0.11), ball(P, (0.66, -0.14, 0.42), (0.12, 0.15, 0.18)), foot(P, 1))


def flesh(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    chest = blend(0.1, BODY.field(P), ball(Q, (0.16, -0.04, 1.2), (0.27, 0.3, 0.28)), ball(P, (0, 0.0, 0.72), (0.4, 0.42, 0.42)), limb(P, DRUM - AXIS * 0.62, DRUM - AXIS * 0.5, 0.3, 0.42))
    return blend(0.05, chest, arm(Q), leg(Q))


def relief(place, normal):
    along, turn, away = BODY.where(place)
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    step = (along * BODY.length / 0.15 + 0.4 * front) % 1
    return 0.036 * np.clip((1.0 - front) * 12, 0, 1) * np.clip((0.3 - away + BODY._read(BODY.radius, along)) * 20, 0, 1) * (np.abs(place[:, 0]) < 0.3) * np.clip(step * 1.2, 0, 1) * np.clip((1 - step) * 8, 0, 1)


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.04), (0.185, 0.24, 0.15)),
        limb(Q, (0, -0.08, 0.0), (0, -0.34, -0.035), 0.145, 0.105),
        ball(Q, (0, -0.38, -0.02), (0.115, 0.09, 0.075)),
        ball(Q, (0.135, 0.05, -0.07), (0.09, 0.16, 0.105)))
    jaw = blend(0.03, limb(Q, (0.13, 0.08, -0.15), (0.06, -0.33, -0.15), 0.068, 0.048), limb(Q, (0, 0.06, -0.15), (0, -0.35, -0.155), 0.085, 0.055))
    head = blend(0.01, head, jaw)
    head = blend(0.018, head,
        ball(Q, (0.062, -0.41, 0.025), (0.042, 0.055, 0.032)),
        limb(Q, (0.045, -0.3, 0.05), (0.1, -0.22, 0.095), 0.032, 0.042), limb(Q, (0.1, -0.22, 0.095), (0.2, -0.07, 0.15), 0.042, 0.055), limb(Q, (0.2, -0.07, 0.15), (0.285, 0.1, 0.235), 0.05, 0.01),
        limb(Q, (0.095, -0.28, -0.055), (0.19, 0.0, -0.055), 0.022, 0.045), limb(Q, (0.19, 0.0, -0.055), (0.285, 0.2, -0.04), 0.045, 0.01))
    head = carve(0.014, head, ball(Q, (0.195, -0.155, 0.045), (0.055, 0.075, 0.032)))
    head = carve(0.008, head, ball(Q, (0.07, -0.465, 0.018), (0.016, 0.03, 0.013)))
    return carve(0.006, head, blend(0.01, limb(Q, (0.185, -0.02, -0.105), (0.125, -0.32, -0.1), 0.012, 0.011), limb(Q, (0.125, -0.32, -0.1), (0, -0.5, -0.095), 0.011, 0.011)))


def barrel(P):
    away = P - DRUM[:, None].astype(P.dtype)
    deep = AXIS @ away
    far = np.sqrt((away**2).sum(0) - deep**2)
    half = DEEP / 2
    middle = deep + half
    shell = np.maximum(far - (WIDE - 0.035 + 0.05 * (1 - (middle / half) ** 2)), np.abs(middle) - half)
    hoops = [np.hypot(far - WIDE + 0.02, deep + at) - 0.042 for at in (0.02, DEEP - 0.04)]
    return blend(0.012, shell, *hoops)


def twisted(points, radius, turns, count=150):
    path = Tube([(*p, 0.01) for p in points], count)
    share = np.linspace(0, 1, count)
    return together(*(skin(Tube(np.column_stack([path.at(share, share * turns * TAU + phase, radius * 0.55), np.full(count, radius * 0.72)]), count), 9) for phase in (0, np.pi)))


def settled(place, out, field, lift=0.0):
    way = unit(np.array(out, float))
    spots = np.array(place, float) + way * np.linspace(0.6, -0.8, 400)[:, None]
    return spots[np.argmax(field(spots.T) < lift)]


def rope():
    made = []
    for side in (1, -1):
        rim = on_drum(side * 0.5, 0.02, -0.2)
        over = [settled((side * x, y, z), way, flesh, 0.02) for x, y, z, way in ((0.4, -0.25, 1.5, (0.3, -0.6, 1)), (0.34, 0.02, 1.7, (0.3, -0.1, 1)), (0.2, 0.4, 1.55, (0.2, 0.8, 0.6)), (-0.04, 0.6, 1.25, (0, 1, 0)), (-0.34, 0.5, 0.98, (-0.8, 0.8, 0)), (-0.52, 0.2, 0.84, (-1, 0.1, 0)))]
        low = on_drum(side * -0.5, -0.06, -0.3)
        made.append(twisted([rim, rim + np.array((side * -0.03, 0.08, 0.2)), *over, low], 0.055, 12, 200))
    ring = np.linspace(0, TAU, 60)
    made.append(twisted([on_drum(np.cos(a) * (WIDE + 0.045), np.sin(a) * (WIDE + 0.045), -DEEP / 2) for a in ring], 0.045, 16, 240))
    return together(*made)


def flame(root, out, ahead, length, width, sway):
    side = np.cross(out, ahead)
    steps = ((0, 0, 0, 0.7), (0.3, 0.22, 0.5, 1), (0.42, 0.52, 0.55, 0.85), (0.44, 0.78, -0.1, 0.45), (0.62, 1.0, -0.5, 0.04))
    return skin(Tube([(*(root + length * (out * o + ahead * a + side * s * sway)), width * r) for o, a, s, r in steps], 16, side=side, flat=0.5), 10)


def flames(u, turns, lengths, width, lift=1.0):
    u, turn = np.asarray(u, float), BACK + np.asarray(turns, float)
    lengths = np.broadcast_to(lengths, u.shape)
    return together(*(flame(root, unit(out) * lift, ahead, length, width, 0.22 * (-1) ** k) for k, (root, out, ahead, length) in enumerate(zip(BODY.at(u, turn, -0.03), BODY.out(u, turn), BODY.ahead(u), lengths))))


def build():
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-1.0, -0.95, -0.02), (1.3, 1.5, 2.35), 0.0155), grey, relief)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.34, -0.56, -0.28), (0.34, 0.4, 0.34), 0.01)), grey)
    eye = pair(voxels(lambda P: ball(P, (0.155, -0.15, 0.045), (0.05, 0.056, 0.026)), (0.07, -0.25, -0.04), (0.24, -0.03, 0.12), 0.006))
    horns = pair(skin(Tube([(0.12, 0.05, 0.14, 0.078), (0.24, 0.13, 0.22, 0.078), (0.37, 0.16, 0.32, 0.062), (0.43, 0.12, 0.45, 0.04), (0.41, 0.05, 0.56, 0.006)], 40), 12))
    ears = pair(locks([(0.17, 0.12, 0.02)], [(0.95, 0.6, -0.05)], 0.3, 0.065, 0.15, flat=0.45))
    fangs = pair(locks([(0.1, -0.33, -0.13)], [(0.18, -0.1, 1)], 0.13, 0.026, 0, flat=1))
    dragon.add('face', HEAD.moved(together(eye, horns, ears, fangs)), grey)

    dragon.add('drum', voxels(barrel, DRUM - (0.66, 0.66, 0.9), DRUM + (0.66, 0.9, 0.66), 0.0135), grey)
    turn = np.arange(20) * TAU / 20
    studs = voxels(lambda P: np.min([ball(P, on_drum(np.cos(a) * (WIDE + 0.005), np.sin(a) * (WIDE + 0.005), -0.085), 0.034) for a in turn], 0), DRUM - 0.62, DRUM + 0.62, 0.012)
    dragon.add('studs', studs, grey)
    dragon.add('rope', rope(), grey)

    rows = [(u, t, size) for u, turns, size in ((0.03, (-0.75, 0, 0.75), 0.4), (0.07, (-1.45, -0.45, 0.45, 1.45), 0.44), (0.115, (-1.8, -0.95, 0, 0.95, 1.8), 0.46), (0.16, (-1.45, -0.5, 0.5, 1.45), 0.46), (0.205, (-0.95, 0, 0.95), 0.44), (0.25, (-0.4, 0.4), 0.4)) for t in turns]
    u, turns, size = np.array(rows).T
    dragon.add('mane', flames(u, turns, size, 0.082), grey)
    u = np.linspace(0.33, 0.9, 11)
    dragon.add('crest', flames(u, np.zeros(11), np.interp(u, (0.33, 0.6, 0.9), (0.38, 0.34, 0.22)), 0.06, 1.2), grey)
    u = np.repeat((0.9, 0.95, 0.985), (3, 3, 2))
    turns = np.array((0, 2.1, 4.2, 1.0, 3.1, 5.2, 0.4, 3.5))
    tufts = [((0.62, 0.1, 1.02), (0.5, 0.5, 0.5), (0.3, 1, 0.1), 0.27), ((0.64, 0.02, 0.94), (0.5, 0.3, -0.2), (0.3, 1, -0.3), 0.22), ((0.66, -0.26, 0.24), (0.2, 0.6, 0.4), (0.1, 1, 0.5), 0.28)]
    dragon.add('tufts', pair(together(*(flame(np.array(root), unit(np.array(out)), unit(np.array(ahead)), length, 0.06, 0.2) for root, out, ahead, length in tufts))), grey)
    dragon.add('tail flame', flames(u, turns - BACK, np.repeat((0.42, 0.52, 0.6), (3, 3, 2)), 0.095, 0.75), grey)

    tips = np.array([tip for side in (1, -1) for tip in toes(side)])
    dragon.add('claws', locks(tips + (0, 0.03, 0.015), np.tile((0, -1, 0.1), (6, 1)), 0.19, 0.042, 0.4, 0, 0.95), grey)
    ends = np.array([b for _, b in FINGERS])
    ways = np.array([b - a for a, b in FINGERS])
    dragon.add('talons', pair(locks(ends - unit(ways) * 0.02, unit(ways) - AXIS * 0.2, 0.12, 0.032, 0, 0, 0.95)), grey)
    return dragon
