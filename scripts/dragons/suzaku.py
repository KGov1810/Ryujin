import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, ease, limb, locks, pair, sheet, skin, spline, together, twin, unit, voxels

HEAD = Frame((0, -0.98, 1.98), pitch=0.22, size=0.95)
BODY = Tube([
    (0, -0.94, 1.97, 0.11), (0, -0.78, 1.98, 0.14), (0, -0.66, 1.86, 0.155), (0, -0.6, 1.66, 0.18), (0, -0.61, 1.43, 0.24), (0, -0.54, 1.2, 0.3),
    (0, -0.32, 1.08, 0.31), (0, -0.02, 1.06, 0.26), (0, 0.26, 1.06, 0.245), (0, 0.5, 1.04, 0.24), (0, 0.74, 0.98, 0.19), (0, 0.97, 0.97, 0.145), (0, 1.17, 1.03, 0.105), (0, 1.33, 1.14, 0.06),
], 220)
BACK = -np.pi / 2
ARM = [(0.13, -0.3, 1.3), (0.42, -0.02, 1.62), (0.72, -0.22, 2.16), (1.0, -0.1, 2.5)]
FORE = ((1, -0.74), (-1, -0.54))
HIND = ((1, 0.34), (-1, 0.52))
OUT = 0.31


def toes(side, y):
    return [np.array((side * (OUT + shift), y - reach, 0.04)) for shift, reach in ((-0.11, 0.18), (0.0, 0.24), (0.11, 0.18))]


def paw(P, side, y):
    base = (side * OUT, y, 0.09)
    knuckles = [(side * (OUT + shift), y - reach, 0.076) for shift, reach in ((-0.072, 0.08), (0.0, 0.11), (0.072, 0.08))]
    return blend(0.022, ball(P, base, (0.11, 0.125, 0.085)), *(limb(P, base, knob, 0.058, 0.05) for knob in knuckles), *(limb(P, knob, tip, 0.05, 0.034) for knob, tip in zip(knuckles, toes(side, y))), limb(P, base, (side * OUT, y + 0.15, 0.05), 0.05, 0.028))


def legs(P):
    parts = []
    for side, y in FORE:
        hip, elbow, wrist = (side * 0.2, -0.44, 1.12), (side * 0.32, y + 0.33, 0.74), (side * OUT, y + 0.08, 0.22)
        parts.append(blend(0.05, ball(P, hip, (0.18, 0.23, 0.29)), limb(P, hip, elbow, 0.18, 0.13), limb(P, elbow, wrist, 0.15, 0.1), limb(P, wrist, (side * OUT, y, 0.1), 0.1, 0.094), paw(P, side, y)))
    for side, y in HIND:
        hip, knee, hock = (side * 0.19, 0.46, 0.94), (side * 0.33, y - 0.14, 0.62), (side * OUT, y + 0.19, 0.34)
        parts.append(blend(0.05, ball(P, hip, (0.19, 0.28, 0.28)), limb(P, hip, knee, 0.21, 0.135), limb(P, knee, hock, 0.15, 0.095), limb(P, hock, (side * OUT, y + 0.02, 0.1), 0.095, 0.09), paw(P, side, y)))
    return blend(0.035, *parts)


def flesh(P):
    return blend(0.06, BODY.field(P), legs(P), limb(twin(P), ARM[0], ARM[1], 0.17, 0.1))


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.05,
        ball(Q, (0, 0.05, 0.045), (0.16, 0.25, 0.145)),
        limb(Q, (0, -0.1, 0.02), (0, -0.38, -0.02), 0.125, 0.082),
        ball(Q, (0, -0.43, -0.012), (0.082, 0.08, 0.06)),
        ball(Q, (0.11, 0.05, -0.055), (0.078, 0.16, 0.09)))
    jaw = blend(0.03, limb(Q, (0.105, 0.08, -0.12), (0.042, -0.36, -0.115), 0.058, 0.04), limb(Q, (0, 0.05, -0.12), (0, -0.385, -0.115), 0.075, 0.044))
    head = blend(0.012, head, jaw)
    head = blend(0.02, head,
        limb(Q, (0.04, -0.35, 0.05), (0.08, -0.2, 0.09), 0.016, 0.028), limb(Q, (0.08, -0.2, 0.09), (0.165, -0.04, 0.14), 0.034, 0.042), limb(Q, (0.165, -0.04, 0.14), (0.25, 0.18, 0.21), 0.038, 0.007),
        limb(Q, (0.075, -0.33, -0.04), (0.155, 0.0, -0.035), 0.018, 0.034), limb(Q, (0.155, 0.0, -0.035), (0.25, 0.25, -0.02), 0.038, 0.007),
        limb(Q, (0.11, 0.08, -0.13), (0.17, 0.29, -0.19), 0.04, 0.007),
        ball(Q, (0.046, -0.465, 0.022), (0.03, 0.042, 0.026)),
        limb(Q, (0.024, -0.4, -0.13), (0.035, -0.33, -0.23), 0.026, 0.007), limb(Q, (0.06, -0.24, -0.15), (0.08, -0.14, -0.24), 0.026, 0.007))
    head = carve(0.014, head, ball(Q, (0.168, -0.13, 0.05), (0.052, 0.076, 0.03)))
    head = carve(0.007, head, ball(Q, (0.06, -0.5, 0.016), (0.013, 0.026, 0.012)))
    return carve(0.007, head, blend(0.01, limb(Q, (0.155, -0.0, -0.092), (0.08, -0.37, -0.08), 0.011, 0.01), limb(Q, (0.08, -0.37, -0.08), (0, -0.54, -0.07), 0.01, 0.01)))


def ribbon(line, top, widths, across, thick, cup=0.3):
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    return sheet(line[:, None] + side[:, None] * (widths[:, None] * across)[..., None] - up[:, None] * (across**2 * cup * widths[:, None])[..., None], thick)


def quills(roots, tips, tops, widths, bow=(0, 0, 0), point=0.35, high=14, wide=7, thick=0.036):
    roots, tips = np.asarray(roots, float), np.asarray(tips, float)
    count = len(roots)
    tops, bow = (np.broadcast_to(np.asarray(v, float), (count, 3)) for v in (tops, bow))
    widths = np.broadcast_to(np.asarray(widths, float), (count,))
    t, x = np.linspace(0, 1, high), np.linspace(-1, 1, wide)
    outline = np.maximum((0.5 + 0.5 * ease(0, 0.35, t)) * (1 - np.clip((t - point) / (1 - point), 0, 1) ** 1.3), 0.04)
    return together(*(ribbon(root + (tip - root) * t[:, None] + arch * (4 * t * (1 - t))[:, None], top, outline * width, x, thick) for root, tip, top, width, arch in zip(roots, tips, tops, widths, bow)))


def wing(dice):
    roots = spline([ARM[3], ARM[2], (0.46, -0.06, 1.74), (0.18, -0.16, 1.34)], 60)
    tips = spline([(1.34, 0.2, 3.26), (1.72, 0.32, 2.62), (1.48, 0.42, 1.95), (0.74, 0.42, 1.4)], 60)
    rail, made = np.linspace(0, 1, 60), []
    for count, first, share, lift, width in ((13, 0, 1, 0, (0.11, 0.135, 0.13)), (10, 0.14, 0.58, 0.06, (0.11, 0.13, 0.12)), (9, 0.2, 0.32, 0.115, (0.1, 0.11, 0.1))):
        s = np.linspace(first, 1, count)
        pick, ends = (np.stack([np.interp(s, rail, line[:, k]) for k in range(3)], 1) for line in (roots, tips))
        way = (ends - pick) * (1 + 0.08 * dice.uniform(-1, 1, count))[:, None]
        top = unit(np.cross(way, np.gradient(pick, axis=0)))
        top *= -np.sign(top[:, 1:2])
        far = np.linalg.norm(way, axis=1)[:, None]
        made.append(quills(pick + top * lift, pick + way * share + top * lift * 0.5, top, np.interp(s, (0, 0.4, 1), width), np.array((0.35, 0, -0.45)) * far * share * 0.2, 0.3, 18, 7))
    return together(*made)


def tail():
    made = []
    for k in range(-2, 3):
        away, high = k * 0.5, (1.1, 0.88, 0.5)[abs(k)]
        reach, lift = (0, 0.3, 0.63, 0.98, 1.28), (0, 0.38, 0.76, 1.03, 1.1)
        sway = (0, 0.05, 0.03, -0.05, -0.02)
        lean = np.sign(k) or 1
        line = spline([(np.sin(away) * far * 1.12 + lean * bend * np.cos(away), 1.08 + np.cos(away) * far - lean * bend * np.sin(away), 1.0 + high * up) for far, up, bend in zip(reach, lift, sway)], 70)
        t = np.linspace(0, 1, 70)
        way = unit(np.gradient(line, axis=0))
        top = unit(np.cross(np.cross(way, (0, -0.45, 0.9)), way))
        made.append(skin(Tube(np.column_stack([line, np.interp(t, (0, 0.5, 1), (0.06, 0.038, 0.022))])[::3], 50), 10))
        eye = np.interp(t, (0.66, 0.7, 0.76, 0.81, 0.87, 0.93, 1), (0.02, 0.075, 0.15, 0.17, 0.145, 0.075, 0.004))
        made.append(ribbon(line[46:], top[46:], eye[46:], np.linspace(-1, 1, 9), 0.04, 0.12))
        middle = int(0.81 * 69)
        flank = np.cross(way[middle], top[middle])
        turn = np.linspace(0, TAU, 33)
        ring = line[middle] + top[middle] * 0.02 + flank * (np.cos(turn) * 0.1)[:, None] + way[middle] * (np.sin(turn) * 0.13)[:, None]
        made.append(skin(Tube(np.column_stack([ring, turn * 0 + 0.021]), 48), 8))
        made.append(locks([line[middle] - way[middle] * 0.055 + top[middle] * 0.02], [way[middle]], 0.13, 0.055, 0, 0, 0.9))
        for side in (1, -1):
            at = np.array([6, 13, 20, 27, 34, 41, 47])
            across = np.cross(way[at], top[at]) * side
            long = np.interp(t[at], (0, 0.3, 0.7), (0.26, 0.32, 0.16))[:, None]
            made.append(quills(line[at] - across * 0.01, line[at] + way[at] * long + across * long * 0.62, top[at], 0.062, across * 0.02, 0.3, 9, 5))
    return together(*made)


def cloak(dice):
    roots, tips, tops, wide = [], [], [], []
    rows = [(row, turns, size, half) for row, turns, size, half in (
        (0.1, (0, 0.7, 1.4), 0.3, 0.07), (0.16, (0.35, 1.05, 1.7), 0.32, 0.078), (0.225, (0, 0.65, 1.3, 1.95), 0.34, 0.088), (0.29, (0.32, 0.95, 1.55), 0.36, 0.098), (0.36, (0, 0.6, 1.2), 0.38, 0.105), (0.44, (0.35, 0.95), 0.38, 0.11),
        (0.53, (0, 0.65, 1.25), 0.38, 0.11), (0.62, (0.35, 1.0), 0.38, 0.11), (0.7, (0, 0.65, 1.3), 0.38, 0.105), (0.77, (0.35, 1.05, 1.8), 0.36, 0.095), (0.84, (0, 0.8, 1.6, 2.4), 0.34, 0.085), (0.91, (0.4, 1.2, 2.0), 0.3, 0.07))]
    for row, turns, size, half in rows:
        for turn in sorted({side * turn for turn in turns for side in (1, -1)}):
            out, ahead = BODY.out(row, BACK + turn)[0], BODY.ahead(np.array([row]))[0]
            root = BODY.at(row, BACK + turn, -0.03)[0]
            roots.append(root)
            tips.append(root + unit(ahead + out * 0.32) * size * dice.uniform(0.92, 1.1))
            tops.append(out)
            wide.append(half)
    return quills(roots, tips, tops, wide, np.array(tops) * 0.025, 0.25, 11, 7)


def breeches():
    roots, tips, tops, wide = [], [], [], []
    for feet, column in ((FORE, ((0.98, 0.3, 0.34), (0.82, 0.37, 0.32), (0.66, 0.33, 0.27))), (HIND, ((0.86, 0.06, 0.34), (0.7, 0.1, 0.32), (0.55, 0.16, 0.25)))):
        for side, y in feet:
            for z, back, size in column:
                for turn in (-0.07, 0.07, 0.0):
                    roots.append((side * (OUT + 0.02 + turn), y + back - abs(turn) * 0.5, z))
                    tips.append((side * (OUT + 0.04 + turn * 1.6), y + back + size * 0.55, z - size * 0.85))
                    tops.append((side * (0.4 + turn * 6), 1, 0.35))
                    wide.append(0.072)
    return quills(roots, tips, tops, wide, (0, 0.03, 0), 0.25, 10, 5)


def crest():
    roots = [(0, -0.06, 0.16), *((side * x, y, z) for x, y, z in ((0.05, -0.01, 0.16), (0.09, 0.06, 0.14), (0.12, 0.12, 0.08), (0.13, 0.14, 0.0)) for side in (1, -1))]
    tips = [(0, 0.78, 0.5), *((side * x, y, z) for x, y, z in ((0.12, 0.76, 0.4), (0.21, 0.68, 0.26), (0.27, 0.56, 0.08), (0.25, 0.44, -0.08)) for side in (1, -1))]
    tops = [(0, -0.5, 1), *((side * x, -0.3, z) for x, z in ((0.3, 1), (0.6, 0.8), (1, 0.4), (1, 0)) for side in (1, -1))]
    return quills(roots, tips, tops, (0.055, *(0.06,) * 8), (0, 0.0, 0.06), 0.35, 16, 7, 0.038)


def build():
    dice = np.random.default_rng(17)
    grey = lambda place, normal: np.full_like(place, 0.6)
    dark = lambda place, normal: np.full_like(place, 0.06)
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-0.65, -1.2, -0.02), (0.65, 1.6, 2.25), 0.0145), grey)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.32, -0.6, -0.3), (0.32, 0.38, 0.34), 0.0085)), grey)
    dragon.add('eyes', HEAD.moved(pair(voxels(lambda P: ball(P, (0.138, -0.13, 0.05), (0.043, 0.056, 0.024)), (0.05, -0.25, -0.03), (0.22, 0.0, 0.12), 0.005))), dark)
    horns = skin(Tube([(0.12, 0.03, 0.13, 0.055), (0.22, 0.15, 0.22, 0.053), (0.35, 0.32, 0.27, 0.043), (0.43, 0.5, 0.36, 0.028), (0.42, 0.63, 0.52, 0.007)], 36), 12)
    dragon.add('horns', HEAD.moved(pair(horns)), grey)
    dragon.add('crest', HEAD.moved(crest()), grey)
    dragon.add('arms', pair(skin(Tube([(*p, r) for p, r in zip(ARM, (0.15, 0.1, 0.08, 0.045))], 40), 16)), grey)
    dragon.add('wings', pair(wing(dice)), grey)
    dragon.add('thumbs', pair(locks([(0.73, -0.24, 2.17)], [(0.1, -1, 0.6)], 0.17, 0.034, 0.7, 0, 0.9)), grey)
    dragon.add('cloak', cloak(dice), grey)
    dragon.add('breeches', breeches(), grey)
    dragon.add('tail', tail(), grey)
    tips = np.array([tip for side, y in FORE + HIND for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.015, 0.006), np.tile((0, -1, 0.12), (12, 1)), 0.14, 0.03, 0.35, 0, 0.95), grey)
    return dragon
