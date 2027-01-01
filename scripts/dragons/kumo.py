import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, limb, locks, pair, skin, together, unit, voxels

HEAD = Frame((0, -1.1, 1.47), pitch=0.3, size=1.1)
BACK = -np.pi / 2

BODY = Tube([
    (0, -1.05, 1.48, 0.115), (0, -0.9, 1.55, 0.145), (0, -0.74, 1.53, 0.158), (0, -0.62, 1.4, 0.17), (0, -0.57, 1.21, 0.2), (0, -0.54, 1.0, 0.25), (0, -0.4, 0.81, 0.31), (0, -0.13, 0.74, 0.335),
    (0, 0.14, 0.78, 0.285), (0, 0.35, 0.86, 0.2), (0, 0.49, 0.92, 0.175), (0, 0.64, 0.99, 0.28), (0, 0.82, 1.05, 0.385), (0, 1.03, 1.08, 0.415), (0, 1.23, 1.06, 0.335), (0, 1.38, 1.02, 0.225), (0, 1.52, 0.97, 0.16),
    (0.05, 1.68, 0.97, 0.13), (0.16, 1.8, 1.08, 0.112), (0.23, 1.79, 1.28, 0.094), (0.17, 1.7, 1.47, 0.074), (0.04, 1.67, 1.62, 0.055), (-0.06, 1.72, 1.76, 0.03),
], 300)
LEGS = [((0.2, -0.42, 0.84), (0.58, -0.67, 1.13), (0.73, -0.93, 0.44), (0.79, -1.05, 0.08)), ((0.24, -0.22, 0.82), (0.77, -0.29, 1.2), (1.07, -0.37, 0.44), (1.17, -0.4, 0.08)),
    ((0.24, 0.02, 0.82), (0.79, 0.17, 1.2), (1.09, 0.28, 0.44), (1.19, 0.32, 0.08)), ((0.2, 0.22, 0.84), (0.66, 0.63, 1.13), (0.9, 0.91, 0.44), (0.99, 1.01, 0.08))]


def grey(place, normal):
    return np.full_like(place, 0.6)


def toes(leg):
    _, _, ankle, sole = (np.array(v) for v in leg)
    way = unit((sole - ankle) * (1, 1, 0))
    side = np.array((-way[1], way[0], 0))
    return [(sole * (1, 1, 0) + (0, 0, 0.032) + way * ahead + side * across, unit(way + side * across * 3)) for ahead, across in ((0.1, -0.06), (0.15, 0.0), (0.1, 0.06))]


def leg(P, joints):
    hip, knee, ankle, sole = (np.array(v) for v in joints)
    bulge = hip + (knee - hip) * 0.5 + (0, 0, -0.015)
    shin = knee + (ankle - knee) * 0.28 + unit(ankle * (1, 1, 0)) * 0.015
    return blend(0.03, ball(P, hip, (0.2, 0.16, 0.18)), limb(P, hip, bulge, 0.15, 0.158), limb(P, bulge, knee, 0.155, 0.095), ball(P, knee, 0.112), limb(P, knee, shin, 0.1, 0.13), limb(P, shin, ankle, 0.128, 0.074), limb(P, ankle, sole, 0.074, 0.068), ball(P, sole + (0, 0, 0.005), (0.082, 0.082, 0.07)), *(limb(P, sole, tip, 0.044, 0.03) for tip, _ in toes(joints)))


def legs(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    return blend(0.03, *(leg(Q, joints) for joints in LEGS))


def flesh(P):
    return blend(0.05, BODY.field(P), legs(P))


def relief(place, normal):
    along, turn, away = BODY.where(place)
    near = np.clip((0.06 - away + BODY._read(BODY.radius, along)) * 20, 0, 1)
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    step = (along * BODY.length / 0.12 + 0.45 * front) % 1
    plates = 0.028 * np.clip((1.0 - front) * 12, 0, 1) * np.clip(step * 1.2, 0, 1) * np.clip((1 - step) * 8, 0, 1) * (place[:, 1] < 0.5)
    glass = 0.05 + 0.6 * np.abs(place[:, 1] - 1.01)
    mark = 0.03 * np.clip((glass - np.abs(place[:, 0])) * 50, 0, 1) * np.clip((0.3 - np.abs(place[:, 1] - 1.01)) * 50, 0, 1) * (normal[:, 2] > 0.1)
    return near * (plates + mark)


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.042,
        ball(Q, (0, 0.05, 0.035), (0.16, 0.23, 0.13)),
        limb(Q, (0, -0.08, 0.01), (0, -0.33, -0.045), 0.125, 0.074),
        ball(Q, (0, -0.37, -0.04), (0.076, 0.085, 0.055)),
        ball(Q, (0.115, 0.05, -0.05), (0.08, 0.15, 0.09)))
    jaw = blend(0.03, limb(Q, (0.11, 0.08, -0.13), (0.04, -0.31, -0.13), 0.055, 0.036), limb(Q, (0, 0.06, -0.13), (0, -0.34, -0.132), 0.075, 0.04))
    head = blend(0.01, head, jaw)
    head = blend(0.018, head,
        limb(Q, (0.035, -0.33, 0.0), (0.075, -0.2, 0.07), 0.02, 0.03), limb(Q, (0.075, -0.2, 0.07), (0.17, -0.05, 0.125), 0.032, 0.046), limb(Q, (0.17, -0.05, 0.125), (0.26, 0.18, 0.19), 0.044, 0.008),
        limb(Q, (0.08, -0.26, -0.055), (0.165, 0.0, -0.05), 0.018, 0.038), limb(Q, (0.165, 0.0, -0.05), (0.27, 0.22, -0.06), 0.042, 0.008),
        limb(Q, (0.11, 0.08, -0.14), (0.17, 0.25, -0.22), 0.038, 0.008))
    head = carve(0.012, head, ball(Q, (0.165, -0.14, 0.038), (0.05, 0.075, 0.029)))
    head = carve(0.008, head, ball(Q, (0.05, -0.43, -0.022), (0.014, 0.028, 0.012)))
    return carve(0.006, head, blend(0.01, limb(Q, (0.155, 0.0, -0.09), (0.085, -0.3, -0.098), 0.011, 0.01), limb(Q, (0.085, -0.3, -0.098), (0, -0.48, -0.095), 0.01, 0.01)))


def thread(us, turns, radius=0.024, count=50):
    share = np.linspace(0, 1, count)
    steps = np.linspace(0, 1, len(us))
    u, turn = np.interp(share, steps, us), BACK + np.interp(share, steps, turns)
    out = BODY.out(u, turn)
    spots = BODY.at(u, turn)[:, None] + out[:, None] * np.linspace(0.25, -0.15, 160)[:, None]
    first = (flesh(spots.reshape(-1, 3).T).reshape(count, 160) < 0.008).argmax(1)
    return skin(Tube([(*place, radius) for place in spots[np.arange(count), first]], count), 8)


def silk():
    made = [thread((0.585, 0.67, 0.77), (side * first, side * middle, side * last)) for side in (1, -1) for first, middle, last in ((0.5, 0.85, 0.6), (1.2, 1.45, 1.3), (1.9, 2.0, 2.1))]
    for u in (0.61, 0.65, 0.69, 0.73):
        for side in (1, -1):
            made.append(thread([u + 0.012 * (k % 2) for k in range(5)], [side * t for t in (0.75, 1.1, 1.4, 1.7, 2.0)]))
    for side in (1, -1):
        made += [thread((0.22, 0.3, 0.38, 0.46, 0.53, 0.6), [side * t for t in turns], 0.026) for turns in ((0.3, 0.75, 0.4, 0.75, 0.55, 0.8), (1.0, 0.45, 0.72, 0.35, 0.8, 0.5))]
    return together(*made)


def build():
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-1.35, -1.38, -0.02), (1.35, 1.9, 2.05), 0.0145), grey, relief)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.34, -0.54, -0.3), (0.34, 0.4, 0.3), 0.0095)), grey)
    eye = pair(voxels(lambda P: ball(P, (0.13, -0.137, 0.038), (0.046, 0.055, 0.024)), (0.05, -0.24, -0.04), (0.22, -0.03, 0.11), 0.006))
    horns = pair(skin(Tube([(0.095, 0.08, 0.1, 0.058), (0.17, 0.23, 0.155, 0.056), (0.25, 0.42, 0.155, 0.046), (0.31, 0.6, 0.2, 0.032), (0.31, 0.73, 0.31, 0.006)], 40), 12))
    ears = pair(locks([(0.15, 0.12, 0.03), (0.14, 0.12, -0.06)], [(0.9, 0.8, 0.05), (0.6, 0.9, -0.3)], [0.27, 0.22], [0.05, 0.042], 0.05, flat=0.5))
    tusks = pair(skin(Tube([(0.1, -0.16, -0.14, 0.036), (0.13, -0.27, -0.2, 0.034), (0.1, -0.37, -0.24, 0.024), (0.05, -0.42, -0.25, 0.006)], 30), 9))
    dragon.add('face', HEAD.moved(together(eye, horns, ears, tusks)), grey)

    dragon.add('silk', silk(), grey)
    u = np.concatenate([np.linspace(0.04, 0.52, 13), np.linspace(0.8, 0.96, 6)])
    size = np.interp(u, (0.04, 0.2, 0.4, 0.52, 0.8, 0.96), (0.28, 0.4, 0.38, 0.2, 0.22, 0.14))
    dragon.add('crest', locks(BODY.at(u, BACK, -0.03), BODY.out(u, BACK) * 0.85 + BODY.ahead(u), size, size * 0.24, 0, flat=0.55), grey)
    tip = BODY.at(0.99, 0)[0]
    dragon.add('tail tip', locks([tip + (0, 0, -0.07), tip + (0, 0, -0.06), tip + (0, 0, -0.06)], [(-0.3, 0.25, 1), (0.8, 0.2, 0.9), (-1, 0.2, 0.3)], [0.32, 0.2, 0.2], [0.07, 0.042, 0.042], 0, flat=0.5), grey)
    knees = np.array([joints[1] for joints in LEGS])
    ways = unit(knees * (1, 1, 0)) + (0, 0, 0.75)
    dragon.add('knees', pair(locks(knees + unit(ways) * 0.06, ways, 0.2, 0.055, 0.1, flat=0.7)), grey)
    tips, ways = (np.array(column) for column in zip(*(toe for joints in LEGS for toe in toes(joints))))
    dragon.add('claws', pair(locks(tips + (0, 0, 0.004), ways + (0, 0, 0.1), 0.1, 0.026, 0.4, 0, 0.95)), grey)
    return dragon
