import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, limb, pair, rounded, shaped, skin, spline, together, unit, voxels

RISE = np.array((0, 0, 1.0))
CLOCK = Frame((0, 0.0, 0.84), pitch=-np.pi / 4)
RING = 0.84
GIRTH = 0.172
FACE = 0.055
HEAD = Frame((0, 0.66, 2.3), pitch=0.3, size=0.94)


def grey(place, normal):
    return np.full_like(place, 0.6)


def around(degrees, reach=RING, back=0.0):
    a = np.radians(degrees)
    return CLOCK.world((reach * np.sin(a), back, reach * np.cos(a)))


NECK = [((0, 0.6, 2.31), 0.108), ((0, 0.78, 2.36), 0.128), ((0, 0.96, 2.28), 0.138), ((0.02, 1.03, 2.1), 0.145), ((0.09, 0.95, 1.89), 0.153), ((0.25, 0.79, 1.7), 0.163)]
LOOP = [(around(a), GIRTH + 0.012 * np.sin(np.radians(a) / 2)) for a in np.arange(38, 345, 18)]
TAIL = [(around(352, back=0.03), 0.17), (around(372, back=0.1), 0.165), ((0.5, 0.86, 1.3), 0.158), ((0.66, 1.12, 0.98), 0.148), ((0.66, 1.34, 0.58), 0.138), ((0.46, 1.46, 0.25), 0.128), ((0.08, 1.42, 0.125), 0.118), ((-0.38, 1.28, 0.108), 0.105), ((-0.82, 1.08, 0.095), 0.09), ((-1.1, 0.76, 0.085), 0.075), ((-1.14, 0.42, 0.11), 0.058), ((-1.02, 0.2, 0.24), 0.04)]
SPINE = [(*spot, r) for spot, r in NECK + LOOP + TAIL]
HUB = CLOCK.at


def outward(knot, spot):
    if knot < len(NECK):
        return np.array((0, 1, 0.25))
    if knot < len(NECK) + len(LOOP) + 1:
        return unit(spot - HUB)
    return unit(spot - np.array((0, 0.7, 0.3))) * 0.5 + RISE


def bodied(count=460):
    line, up = spline(SPINE, 5000), spline([outward(k, np.array(knot[:3])) for k, knot in enumerate(SPINE)], 5000)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    pick = np.interp(np.linspace(0, far[-1], count), far, np.arange(5000)).astype(int)
    tube = Tube(line[pick], count)
    tube.up = unit(up[pick] - tube.way * (up[pick] * tube.way).sum(1)[:, None])
    tube.side = np.cross(tube.up, tube.way)
    return tube


BODY = bodied()
BACK = np.pi / 2


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.06, 0.035), (0.155, 0.23, 0.12)),
        limb(Q, (0, -0.07, 0.015), (0, -0.36, -0.03), 0.114, 0.066),
        ball(Q, (0, -0.41, -0.03), (0.07, 0.066, 0.045)),
        ball(Q, (0.11, 0.07, -0.05), (0.08, 0.17, 0.08)))
    jaw = blend(0.025, limb(Q, (0.11, 0.1, -0.105), (0.032, -0.35, -0.11), 0.05, 0.03), limb(Q, (0, 0.06, -0.11), (0, -0.37, -0.112), 0.07, 0.034))
    head = blend(0.01, head, jaw)
    head = blend(0.016, head,
        limb(Q, (0.035, -0.3, 0.035), (0.14, -0.1, 0.105), 0.014, 0.042), limb(Q, (0.14, -0.1, 0.105), (0.23, 0.14, 0.15), 0.04, 0.008),
        limb(Q, (0.055, -0.3, -0.045), (0.155, 0.0, -0.045), 0.014, 0.038), limb(Q, (0.155, 0.0, -0.045), (0.25, 0.25, -0.07), 0.038, 0.008),
        limb(Q, (0, -0.4, 0.015), (0, 0.0, 0.145), 0.02, 0.036),
        ball(Q, (0.042, -0.435, -0.002), (0.028, 0.046, 0.024)))
    head = carve(0.012, head, ball(Q, (0.153, -0.14, 0.034), (0.046, 0.076, 0.028)))
    head = carve(0.007, head, ball(Q, (0.05, -0.475, -0.008), (0.013, 0.026, 0.011)))
    return carve(0.008, head, blend(0.01, limb(Q, (0.16, -0.01, -0.07), (0.085, -0.31, -0.088), 0.006, 0.008), limb(Q, (0.085, -0.31, -0.088), (0, -0.5, -0.075), 0.008, 0.008)))


def lock(root, way, top, long, wide, sway=0.0, rise=0.1, sag=0.0, flat=0.42, count=14):
    t = np.linspace(0, 1, count)
    way, top = unit(np.asarray(way, float)), np.asarray(top, float)
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    line = np.asarray(root, float) + long * (way * t[:, None] + up * (rise * np.sin(t * 4))[:, None] + side * (sway * np.sin(t * 4.6) * t**0.5)[:, None] - RISE * (sag * t**2)[:, None])
    return skin(Tube(np.column_stack([line, wide * np.interp(t, (0, 0.15, 0.35, 0.6, 0.85, 1), (0.5, 0.9, 1, 0.78, 0.38, 0.06))]), count, side, flat), 8)


def plate(outline, low, high):
    outline = np.asarray(outline, float)
    return shaped('plate', *rounded(np.stack([np.column_stack([outline[:, 0], np.full(len(outline), y), outline[:, 1]]) for y in (-low, -high)])))


def circle(reach, count=64, at=(0, 0)):
    turn = np.arange(count) * TAU / count
    return np.column_stack([at[0] + reach * np.cos(turn), at[1] + reach * np.sin(turn)])


def lathe(profile, count=72):
    turn = np.arange(count) * TAU / count
    return shaped('lathe', *rounded(np.stack([np.column_stack([r * np.cos(turn), np.full(count, -y), r * np.sin(turn)]) for r, y in profile])))


def spun(outline, clock):
    a = np.radians(clock)
    return np.asarray(outline, float) @ np.array(((np.cos(a), -np.sin(a)), (np.sin(a), np.cos(a))))


def gear(at, reach, teeth, phase):
    turn = (np.arange(teeth * 4) + phase) * TAU / teeth / 4
    wide = np.where(np.arange(teeth * 4) % 4 < 2, reach, reach * 0.76)
    outline = np.column_stack([at[0] + wide * np.cos(turn), at[1] + wide * np.sin(turn)])
    return together(plate(outline, 0.02, FACE + 0.05), plate(circle(reach * 0.34, 16, at), 0.02, FACE + 0.085))


def hand(clock, long, wide, high):
    shapes = ([(-wide * 0.6, -0.13), (wide * 0.6, -0.13), (wide * 0.5, long * 0.55), (-wide * 0.5, long * 0.55)], [(-wide * 0.5, long * 0.5), (wide * 0.5, long * 0.5), (wide * 1.5, long * 0.62), (-wide * 1.5, long * 0.62)], [(-wide * 1.5, long * 0.62), (wide * 1.5, long * 0.62), (wide * 0.08, long), (-wide * 0.08, long)])
    return together(*(plate(spun(shape, clock), FACE - 0.02, FACE + high) for shape in shapes))


def dial():
    marks = []
    for hour in range(12):
        main = hour % 3 == 0
        low, half = (0.43, 0.042) if main else (0.49, 0.026)
        marks.append(plate(spun([(-half, low), (half, low), (half * 1.3, 0.6), (-half * 1.3, 0.6)], hour * 30), 0.02, FACE + 0.045))
    rim = lathe([(0.74, 0.02), (0.74, FACE + 0.02), (0.7, FACE + 0.07), (0.65, FACE + 0.07), (0.625, FACE + 0.05), (0.625, 0.02)])
    return together(*marks, rim, gear((0.13, -0.27), 0.15, 9, 0), gear((-0.12, -0.3), 0.115, 7, 1.2), hand(-52, 0.36, 0.05, 0.085), hand(48, 0.54, 0.038, 0.06), plate(circle(0.075, 20), 0.02, FACE + 0.12))


def clock():
    front = dial()
    back = Frame((0, 0, 0), yaw=np.pi).moved(front)
    return CLOCK.moved(together(lathe([(r, -FACE) for r in np.arange(0.04, 0.77, 0.04)] + [(r, FACE) for r in np.arange(0.76, 0.03, -0.04)]), front, back))


def crest():
    made = []
    for k, u in enumerate(np.concatenate([np.linspace(0.015, 0.17, 12), np.linspace(0.185, 0.965, 44)])):
        r = BODY._read(BODY.radius, np.array([u]))[0]
        out, way = BODY.out(u, BACK)[0], BODY.ahead([u])[0]
        if BODY.field((BODY.at(u, BACK, 0.08)[0] + way * 0.06)[:, None])[0] < 0.02:
            continue
        size = np.interp(u, (0, 0.06, 0.14, 0.22, 0.7, 1), (0.36, 0.46, 0.36, 0.23, 0.22, 0.12))
        made.append(lock(BODY.at(u, BACK, -0.035)[0], way + out * 0.72, out, size, np.interp(u, (0, 0.06, 0.16, 0.22, 1), (0.06, 0.082, 0.078, 0.066, 0.03)), 0, 0.03, 0, 0.36, 10))
    return together(*made)


def build():
    dragon = Sculpt()
    low, high = BODY.middle.min(0) - 0.25, BODY.middle.max(0) + 0.25
    dragon.add('body', voxels(BODY.field, low, high, 0.0145), grey, wear=0)
    dragon.add('clock', clock(), grey, wear=0)
    dragon.add('crest', crest(), grey, wear=0)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.3, -0.56, -0.24), (0.3, 0.42, 0.28), 0.009)), grey, wear=0)
    dragon.add('eyes', HEAD.moved(pair(voxels(lambda P: ball(P, (0.12, -0.14, 0.034), (0.042, 0.056, 0.022)), (0.04, -0.25, -0.03), (0.2, -0.03, 0.1), 0.006))), lambda place, normal: np.full_like(place, 0.2), wear=0)
    horns = pair(together(
        skin(Tube([(0.09, 0.06, 0.11, 0.045), (0.15, 0.22, 0.2, 0.043), (0.26, 0.38, 0.3, 0.037), (0.33, 0.42, 0.46, 0.028), (0.27, 0.36, 0.64, 0.006)], 44), 12),
        skin(Tube([(0.15, 0.12, 0.04, 0.032), (0.25, 0.26, 0.05, 0.028), (0.34, 0.4, 0.02, 0.02), (0.38, 0.52, 0.08, 0.005)], 30), 10)))
    dragon.add('horns', HEAD.moved(horns), grey, wear=0)
    frill = [lock((x * 0.05, 0.08, 0.14 - 0.02 * abs(x)), (x * 0.3, 1, 0.55 - 0.16 * abs(x)), (x * 0.3, -0.4, 1), 0.44 - 0.05 * abs(x), 0.066, 0, 0.05, 0, 0.35) for x in (-2, -1, 0, 1, 2)]
    dragon.add('frill', HEAD.moved(together(*frill)), grey, wear=0)
    jowl = pair(together(lock((0.12, 0.1, -0.09), (0.55, 1, -0.5), (1, 0, 0.3), 0.3, 0.05, flat=0.35), lock((0.07, -0.02, -0.13), (0.3, 0.8, -0.8), (1, 0, 0.3), 0.2, 0.04, flat=0.35)))
    dragon.add('jowl', HEAD.moved(jowl), grey, wear=0)
    whiskers = pair(skin(Tube([(0.05, -0.4, -0.04, 0.018), (0.14, -0.4, -0.08, 0.018), (0.25, -0.28, -0.15, 0.018), (0.38, -0.12, -0.13, 0.017), (0.5, 0.0, -0.02, 0.006)], 40), 8))
    dragon.add('whiskers', HEAD.moved(whiskers), grey, wear=0)
    end, way = BODY.middle[-1], BODY.way[-1]
    side = unit(np.cross(way, (0, -1, 0)))
    blades = [lock(end - way * 0.05, way + side * a, (0, -1, 0), long, 0.055, 0, 0.04, 0, 0.4) for a, long in ((0, 0.34), (0.55, 0.25), (-0.55, 0.25))]
    dragon.add('tip', together(*blades), grey, wear=0)
    return dragon
