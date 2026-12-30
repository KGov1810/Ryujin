import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, sheet, shingles, skin, spline, strands, tint, together, unit, voxels

BONE, IVORY, FLAX, UMBER = '#e4d8c0', '#cbb996', '#a08a6c', '#54443a'
OXIDE, RUST = '#5a251c', '#8f4433'
SOOT, ASH = '#1d1a1c', '#4b4240'
BARK, HORN, PALE = '#2a211d', '#6d5a48', '#b8a68a'
CORE, FLAME, DEEP = '#a9dcff', '#58b0ff', '#2f86ff'
HEAD = Frame((0, -1.1, 2.0), pitch=0.38, size=0.88)
SPINE = -np.pi / 2

BODY = Tube([
    (0, -1.05, 2.02, 0.11), (0, -0.9, 2.12, 0.13), (0, -0.73, 2.11, 0.14), (0, -0.61, 1.96, 0.15), (0, -0.57, 1.75, 0.165), (0, -0.6, 1.52, 0.2), (0, -0.61, 1.29, 0.255),
    (0, -0.49, 1.08, 0.3), (0, -0.24, 0.98, 0.285), (0, 0.05, 0.99, 0.22), (0, 0.32, 1.02, 0.195), (0, 0.56, 1.0, 0.2), (0, 0.76, 0.94, 0.16), (0, 0.92, 0.88, 0.11),
], 280)
SCALES = shingles(BODY, 0.105, 1.4)
PLATE = 0.125
FRONT = ((1, -0.8), (-1, -0.55))
BACK = ((1, 0.32), (-1, 0.55))
OUT = 0.32
PATHS = [Tube([(*point, 0.01) for point in points], 160) for points in (
    [(0, 0.7, 0.96), (0.02, 0.96, 0.96), (0.07, 1.2, 1.13), (0.05, 1.36, 1.42), (-0.07, 1.47, 1.7), (-0.1, 1.67, 1.91), (0.0, 1.89, 2.01), (0.14, 2.1, 2.11), (0.22, 2.24, 2.32)],
    [(0.04, 0.7, 0.93), (0.24, 0.92, 0.84), (0.56, 1.02, 0.78), (0.88, 1.08, 0.86), (1.08, 1.28, 1.03), (1.12, 1.56, 1.16), (1.2, 1.79, 1.25), (1.38, 1.95, 1.38), (1.44, 2.06, 1.62)],
    [(-0.04, 0.7, 0.91), (-0.16, 0.96, 0.72), (-0.3, 1.26, 0.45), (-0.56, 1.5, 0.3), (-0.9, 1.54, 0.3), (-1.17, 1.38, 0.4), (-1.39, 1.25, 0.49), (-1.6, 1.24, 0.65), (-1.72, 1.32, 0.9)],
)]
BRUSHES = [Tube(np.column_stack([path.middle[:111:10], np.interp(np.linspace(0, 1, 12), (0, 0.15, 0.55, 0.8, 1), (0.09, 0.085, 0.155, 0.11, 0.012))]), 110) for path in PATHS]
LEGS = {(side, back): Tube(bones, 70) for back, feet in enumerate((FRONT, BACK)) for side, y in feet for bones in ([
    (side * 0.16, 0.5, 1.15, 0.2), (side * 0.2, 0.46, 0.92, 0.2), (side * 0.34, y - 0.18, 0.64, 0.14), (side * OUT, y + 0.22, 0.36, 0.085), (side * OUT, y + 0.02, 0.09, 0.08)] if back else [
    (side * 0.17, -0.46, 1.25, 0.17), (side * 0.22, -0.46, 1.04, 0.17), (side * 0.34, y + 0.3, 0.72, 0.135), (side * OUT, y + 0.07, 0.22, 0.09), (side * OUT, y, 0.09, 0.08)],)}
GREAVES = {key: shingles(tube, 0.1, 1.35) for key, tube in LEGS.items()}


def toes(side, y):
    return [np.array((side * (OUT + shift), y - reach, 0.04)) for shift, reach in ((-0.115, 0.18), (0.0, 0.25), (0.115, 0.19))]


def paw(P, side, y):
    base = (side * OUT, y, 0.085)
    knuckles = [(side * (OUT + shift), y - reach, 0.085) for shift, reach in ((-0.075, 0.09), (0.0, 0.125), (0.075, 0.095))]
    return blend(0.018, ball(P, base, (0.095, 0.115, 0.075)), *(limb(P, base, knob, 0.05, 0.05) for knob in knuckles), *(limb(P, knob, tip, 0.05, 0.034) for knob, tip in zip(knuckles, toes(side, y))), limb(P, base, (side * (OUT - 0.02), y + 0.15, 0.05), 0.045, 0.02))


def legs(P):
    parts = []
    for side, y in FRONT:
        x = side * OUT
        elbow, wrist = (side * 0.34, y + 0.3, 0.72), (x, y + 0.07, 0.22)
        parts.append(blend(0.05, ball(P, (side * 0.18, -0.46, 1.06), (0.17, 0.22, 0.29)), limb(P, (side * 0.22, -0.46, 1.04), elbow, 0.175, 0.125), limb(P, elbow, wrist, 0.13, 0.086), ball(P, (side * 0.34, y + 0.2, 0.58), (0.09, 0.1, 0.16)), limb(P, wrist, (x, y, 0.09), 0.088, 0.082), paw(P, side, y)))
    for side, y in BACK:
        x = side * OUT
        knee, hock = (side * 0.34, y - 0.18, 0.64), (x, y + 0.22, 0.36)
        parts.append(blend(0.05, ball(P, (side * 0.17, 0.5, 0.93), (0.17, 0.27, 0.28)), limb(P, (side * 0.2, 0.46, 0.92), knee, 0.2, 0.135), limb(P, knee, hock, 0.13, 0.08), ball(P, (side * 0.335, y + 0.0, 0.54), (0.085, 0.11, 0.13)), limb(P, hock, (x, y + 0.02, 0.09), 0.082, 0.08), paw(P, side, y)))
    return blend(0.035, *parts)


def flesh(P):
    return blend(0.06, BODY.field(P), legs(P))


def bellyof(place):
    along, turn, away = BODY.where(place)
    limbs = ease(0.03, 0.1, away - BODY._read(BODY.radius, along))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(along, (0, 0.12, 0.4, 0.6, 1), (1.0, 0.85, 0.8, 0.85, 0.6))
    return along, front, ease(wide + 0.05, wide - 0.02, front) * (1 - limbs), limbs


def plates(along, front):
    row = along * BODY.length / PLATE + 0.55 * front
    return np.floor(row), row - np.floor(row)


def greaves(place):
    high, seed = np.zeros(len(place)), np.zeros(len(place))
    for (side, back), read in GREAVES.items():
        chosen = (place[:, 0] * side >= 0) & ((place[:, 1] > 0.06) == bool(back))
        if chosen.any():
            high[chosen], seed[chosen] = read(place[chosen])
    return high, seed


def scaled(place, limbs):
    (height, seed), (shin, name) = SCALES(place), greaves(place)
    low = limbs * ease(0.86, 0.78, place[:, 2])
    return height + (shin - height) * low, seed + (name - seed) * low


def relief(place, normal):
    along, front, belly, limbs = bellyof(place)
    step = plates(along, front)[1]
    under = ease(0.38, 0.43, along) * ease(0.6, 0.72, place[:, 2])
    return 0.024 * scaled(place, limbs)[0] * (1 - belly) * (1 - under) * ease(0.1, 0.24, place[:, 2]) + belly * 0.026 * ease(0, 0.85, step) * ease(1, 0.8, step)


def hide(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, seed = scaled(place, limbs)
    spots, shown = clouded(place * 2.4, 3), ease(0.12, 0.28, place[:, 2])
    color = mixed(FLAX, IVORY, ease(-0.5, 0.5, 0.35 * normal[:, 2] + (spots - 0.5) * 0.9))
    color = mixed(color, tint(BONE), ease(0.45, 0.8, clouded(place * 3.1, 13) + 0.12 * normal[:, 2]) * 0.6)
    red = mixed(OXIDE, RUST, 0.25 + 0.5 * height + 0.7 * (spots - 0.5))
    ridge = ease(2.3, 2.65, front + 0.5 * (spots - 0.5) + 0.25 * (seed - 0.5)) * (1 - limbs)
    color = mixed(color, red, ridge * 0.9)
    z = place[:, 2] + 0.2 * (spots - 0.5) + 0.05 * (seed - 0.5)
    color = mixed(color, red, ease(0.82, 0.5, z) * limbs * 0.7)
    color = mixed(color, mixed(SOOT, ASH, 0.15 + 0.6 * height + 0.4 * normal[:, 2]), ease(0.6, 0.32, z) * limbs)
    color = color * (1 + 0.24 * (seed - 0.5) * shown)[:, None]
    color = mixed(color, color * (0.42, 0.34, 0.3), ease(0.72, 0.42, height) * shown)
    color = mixed(color, color**0.7, ease(0.8, 0.98, height) * shown * 0.7)
    row, step = plates(along, front)
    under = mixed(IVORY, BONE, 0.35 + 0.5 * step + 0.6 * (spots - 0.5))
    under = mixed(under, under * (0.42, 0.33, 0.28), ease(0.2, 0.02, step) * 0.9)
    return mixed(color, under, belly)


def ribbon(line, top, widths, across, thick):
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    return sheet(line[:, None] + side[:, None] * (widths[:, None] * across)[..., None] - up[:, None] * (across**2 * 0.42 * widths[:, None])[..., None], thick)


def plumes(dice, roots, tips, tops, widths, bow=(0, 0, 0), sway=0.0, point=0.25, high=16, wide=7, thick=0.034, own=None):
    roots, tips = np.asarray(roots, float), np.asarray(tips, float)
    count = len(roots)
    tops, bow = (np.broadcast_to(np.asarray(v, float), (count, 3)) for v in (tops, bow))
    widths, sway = (np.broadcast_to(np.asarray(v, float), (count,)) for v in (widths, sway))
    t, x = np.linspace(0, 1, high), np.linspace(-1, 1, wide)
    outline = np.maximum((0.6 + 0.4 * ease(0, 0.25, t)) * (1 - np.clip((t - point) / (1 - point), 0, 1) ** 1.25), 0.03)
    sides = unit(np.cross(tips - roots, tops))
    long = np.linalg.norm(tips - roots, axis=1)
    made = [ribbon(root + (tip - root) * t[:, None] + arch * (4 * t * (1 - t))[:, None] + side * (far * wave * np.sin(t * TAU * 0.85) * t**0.5)[:, None], top, outline * width, x, thick) for root, tip, top, width, arch, side, far, wave in zip(roots, tips, tops, widths, bow, sides, long, sway)]
    one = high * wide
    which = np.arange(count).repeat(one * 2)
    own = np.zeros(count) if own is None else np.broadcast_to(np.asarray(own, float), (count,))
    return together(*made), (np.tile(t.repeat(wide), count * 2), np.tile(x, count * 2 * high), dice.random(count)[which], own[which])


def twice(traits):
    return tuple(np.tile(trait, 2) for trait in traits)


def tufts(dice, tube, u, turn, lengths, widths, lift=0.32, sink=-0.02, bow=0.03, sway=0.07, **more):
    u, turn = (v.ravel() for v in np.broadcast_arrays(np.asarray(u, float), np.asarray(turn, float)))
    out = tube.out(u, turn)
    roots = tube.at(u, turn, sink)
    lengths = np.broadcast_to(np.asarray(lengths, float), u.shape) * (1 + 0.2 * dice.uniform(-1, 1, len(u)))
    tips = roots + unit(out * np.broadcast_to(lift, u.shape)[:, None] + tube.ahead(u)) * lengths[:, None]
    tips[:, 2] = np.maximum(tips[:, 2], 0.05)
    return plumes(dice, roots, tips, out, widths, out * bow, sway * dice.choice((-1, 1), len(u)) * dice.uniform(0.6, 1.3, len(u)), own=u, **more)


def fur(low, high, edge=BONE, light=0.35, deep=0.6):
    def paint(place, normal, along, across, shade, own):
        side = np.abs(across)
        spots = clouded(place * 4, 7)
        line = fuzz(np.stack([across * 3.4 + shade * 40, along * 1.3, shade * 9], 1), 4)
        color = mixed(low, high, ease(0.0, 0.8, along * 0.85 + (spots - 0.5) * 0.4 + (shade - 0.5) * 0.4 + (line - 0.5) * 0.5))
        color = mixed(color, color * (0.66, 0.6, 0.56), ease(0.42, 0.22, line) * deep)
        color = mixed(color, color * (0.5, 0.44, 0.4), ease(0.32, 0.02, along) * deep)
        return mixed(color, tint(edge), ease(0.55, 0.8, line) * ease(0.15, 0.5, along) * light)
    return paint


LOCK, MAIL, SILK, RED = fur('#9b8264', '#dccfb4'), fur('#ae9776', '#ddd1b7', deep=0.5), fur('#b8a584', '#ddd0b5', deep=0.32), fur(OXIDE, '#97493a', '#b8826a', 0.25)


def mail(place, normal, along, across, shade, own):
    color = MAIL(place, normal, along, across, shade, own)
    return mixed(color, RED(place, normal, along, across, shade, own), np.maximum(ease(0.82, 0.5, place[:, 2] + 0.08 * (shade - 0.5)) * 0.75, own))


def brush(place, normal, along, across, shade, own):
    color = SILK(place, normal, along, across, shade, own)
    color = mixed(color, tint('#8d7259'), ease(0.36, 0.66, own + 0.1 * (shade - 0.5)) * 0.65)
    return mixed(color, tint('#3a3231'), ease(0.5, 0.84, own + 0.08 * (shade - 0.5)) * 0.95)


def fire(place, normal, along, across, shade, own):
    lick = fuzz(np.stack([across * 2 + shade * 30, along * 2.2, shade * 7], 1), 3)
    color = mixed(DEEP, FLAME, ease(0.05, 0.4, along + 0.3 * (lick - 0.5)))
    color = mixed(color, tint(CORE), ease(0.12, 0.35, along) * ease(0.85, 0.5, along) * ease(0.35, 0.7, across + 0.3 * (lick - 0.5)) * 0.9)
    return mixed(color, tint(DEEP), ease(0.7, 1.0, along) * 0.5)


def drawn(y):
    return np.where(y < -0.1, -0.1 + (y + 0.1) / 0.86, y)


def skull(P):
    Q = np.stack([np.abs(P[0]), drawn(P[1]), P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.05), (0.155, 0.23, 0.14)),
        limb(Q, (0, -0.08, 0.01), (0, -0.42, -0.03), 0.122, 0.078),
        ball(Q, (0, -0.46, -0.022), (0.082, 0.085, 0.062)),
        ball(Q, (0.1, 0.05, -0.05), (0.095, 0.15, 0.095)))
    jaw = blend(0.03, limb(Q, (0.095, 0.08, -0.125), (0.04, -0.4, -0.135), 0.056, 0.038), limb(Q, (0, 0.06, -0.125), (0, -0.42, -0.137), 0.075, 0.044))
    head = blend(0.01, head, jaw)
    head = blend(0.018, head,
        limb(Q, (0.045, -0.52, 0.002), (0.05, -0.42, 0.04), 0.03, 0.014), limb(Q, (0, -0.46, 0.03), (0, -0.14, 0.115), 0.022, 0.034),
        limb(Q, (0.045, -0.28, 0.055), (0.15, -0.08, 0.115), 0.022, 0.046), limb(Q, (0.15, -0.08, 0.115), (0.235, 0.14, 0.175), 0.044, 0.008),
        limb(Q, (0.075, -0.36, -0.045), (0.155, -0.03, -0.045), 0.018, 0.038), limb(Q, (0.155, -0.03, -0.045), (0.245, 0.22, -0.05), 0.04, 0.008))
    head = carve(0.012, head, ball(Q, (0.155, -0.16, 0.035), (0.05, 0.078, 0.027)))
    head = carve(0.008, head, ball(Q, (0.058, -0.525, -0.012), (0.014, 0.03, 0.011)))
    return carve(0.007, head, blend(0.01, limb(Q, (0.14, 0.0, -0.08), (0.088, -0.4, -0.092), 0.012, 0.011), limb(Q, (0.088, -0.4, -0.092), (0, -0.58, -0.08), 0.011, 0.011)))


def spines():
    ridge = [((0, y, z), (0, 0.75, 0.6), long, wide) for y, z, long, wide in ((-0.4, 0.045, 0.09, 0.024), (-0.32, 0.07, 0.115, 0.027), (-0.235, 0.1, 0.14, 0.03), (-0.14, 0.135, 0.165, 0.032), (-0.03, 0.17, 0.19, 0.032))]
    sides = [((0.1, -0.13, 0.13), (0.5, 0.8, 0.5), 0.13, 0.028), ((0.15, -0.05, 0.135), (0.7, 0.8, 0.4), 0.17, 0.032), ((0.175, 0.05, 0.13), (0.8, 0.9, 0.2), 0.17, 0.03),
        ((0.075, -0.24, -0.155), (0.4, 0.6, -0.55), 0.1, 0.022), ((0.1, -0.13, -0.16), (0.5, 0.7, -0.5), 0.13, 0.027), ((0.125, -0.01, -0.16), (0.6, 0.8, -0.42), 0.17, 0.031), ((0.14, 0.1, -0.13), (0.7, 0.9, -0.25), 0.21, 0.034)]
    made = [np.array(column) for column in zip(*ridge, *sides, *(((-a[0], *a[1:]), (-b[0], *b[1:]), c, d) for a, b, c, d in sides))]
    return locks(*made, 0.0, 0, 0.7), (strands(19)[1], fibres(19))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), drawn(place[:, 1]), place[:, 2]
    spots = clouded(place * 6, 9)
    near, rim = cracks(place * (26, 17, 26), 4)
    color = mixed(FLAX, IVORY, 0.6 + 0.4 * normal[:, 2] + 0.8 * (spots - 0.5))
    color = mixed(color, tint(BONE), ease(0.35, 0.7, spots + 0.2 * normal[:, 2]) * 0.6)
    color = mixed(color, color * (0.5, 0.42, 0.38), ease(0.14, 0.02, rim) * 0.5)
    color = mixed(color, tint(BONE), ease(0.25, 0.45, rim) * 0.35)
    red = mixed(OXIDE, RUST, 0.3 + 0.8 * (spots - 0.4))
    brow = np.interp(y, (-0.36, -0.24, -0.08, 0.14), (0.02, 0.055, 0.115, 0.17))
    color = mixed(color, red, ease(0.034, 0.018, np.abs(z - brow) + 0.02 * (spots - 0.5)) * ease(-0.38, -0.28, y) * ease(0.02, 0.05, x) * 0.92)
    color = mixed(color, red, ease(0.024, 0.01, x + 0.02 * (spots - 0.5)) * ease(0.03, 0.06, z) * ease(-0.2, -0.1, y) * 0.9)
    streak = np.interp(y, (-0.1, 0.18), (-0.02, -0.07))
    color = mixed(color, red, ease(0.02, 0.008, np.abs(z - streak)) * ease(-0.12, -0.05, y) * ease(0.1, 0.13, x) * 0.8)
    color = mixed(color, tint(UMBER), ease(-0.1, -0.17, z) * 0.35)
    socket = ease(1.5, 1.0, np.sqrt(((x - 0.15) / 0.06) ** 2 + ((y + 0.16) / 0.1) ** 2 + ((z - 0.035) / 0.038) ** 2))
    color = mixed(color, tint('#120d0d'), socket * 0.9)
    lip = np.interp(y, (-0.56, -0.4, 0.0), (-0.08, -0.092, -0.08))
    color = mixed(color, tint('#1a1110'), ease(0.016, 0.007, np.abs(z - lip)) * ease(0.04, -0.01, y) * 0.9)
    return mixed(color, tint('#0d0a0a'), ease(1.4, 0.9, np.sqrt(((x - 0.058) / 0.015) ** 2 + ((y + 0.525) / 0.03) ** 2 + ((z + 0.012) / 0.012) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.152) / 0.05, (place[:, 2] - 0.036) / 0.018
    color = mixed('#9ab4bd', '#33505e', ease(0.1, 0.9, np.hypot(y, z)))
    return mixed(color, tint('#0a0a0c'), np.maximum(ease(1.0, 0.8, np.hypot(y * 4.4, z * 0.9)), ease(0.8, 1.0, np.hypot(y, z))))


def horn(place, normal):
    y = place[:, 1]
    ring = np.abs((y * 15 + place[:, 2] * 7 + 0.5 * fuzz(place * 14, 2)) % 1 - 0.5) * 2
    line = fuzz(place * (70, 10, 70), 5)
    color = mixed(mixed(BARK, HORN, ease(0.1, 0.55, y + 0.1 * (line - 0.5))), tint(PALE), ease(0.6, 1.05, y + 0.1 * (line - 0.5)) * 0.8)
    color = mixed(color, color * 0.7, ease(0.45, 0.25, line) * 0.5)
    return mixed(color, color * 0.55, ease(0.7, 0.95, ring) * ease(0.85, 0.5, y) * 0.6)


def ear():
    t, x = np.linspace(0, 1, 26), np.linspace(-1, 1, 11)
    line = spline([(0.14, 0.12, 0.03), (0.23, 0.22, 0.05), (0.32, 0.36, 0.07), (0.38, 0.52, 0.13)], 26)
    wide = np.interp(t, (0, 0.12, 0.35, 0.6, 0.82, 1), (0.036, 0.05, 0.056, 0.042, 0.022, 0.005))
    way = unit(np.gradient(line, axis=0))
    out = unit(np.cross(way, unit(np.array((0.75, -0.62, 0.1)))))
    ahead = np.cross(out, way)
    rows = line[:, None] + out[:, None] * (wide[:, None] * x)[..., None] + ahead[:, None] * (wide[:, None] * (0.7 * x**2 - 0.3))[..., None]
    return sheet(rows, 0.036), (np.tile(t.repeat(11), 2), np.tile(x, 52), np.repeat([1.0, 0.0], 26 * 11))


def listening(place, normal, share, across, first):
    line = fuzz(np.stack([across * 7, share * 3, first], 1), 8)
    outer = mixed(FLAX, BONE, ease(0.0, 0.6, share + 0.6 * (line - 0.5)))
    inner = mixed(mixed(UMBER, OXIDE, line), tint(IVORY), ease(0.6, 0.85, np.abs(across) + 0.2 * (line - 0.5)))
    facing = ease(-0.1, 0.25, normal @ unit(np.array((0.75, -0.62, 0.1))) * np.where(place[:, 0] < 0, 0, 1) + (normal * (-1, 1, 1)) @ unit(np.array((0.75, -0.62, 0.1))) * np.where(place[:, 0] < 0, 1, 0))
    return mixed(mixed(outer, inner, facing), tint(SOOT), ease(0.68, 0.92, share + 0.15 * (line - 0.5)) * 0.9)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, HORN, ease(0.05, 0.5, share + 0.3 * (line - 0.5))), tint(PALE), ease(0.45, 0.95, share) * 0.7)


def scute(place, normal, share, turn):
    line = fuzz(np.stack([turn * 5, share * 3, share * 0], 1), 4)
    return mixed(mixed(UMBER, '#8d765c', ease(0.0, 0.5, share + 0.4 * (line - 0.5))), tint(BONE), ease(0.4, 0.95, share + 0.2 * (line - 0.5)) * 0.85)


def slope(spots):
    steps = np.eye(3) * 0.02
    return unit(np.stack([flesh((spots + step).T) - flesh((spots - step).T) for step in steps], 1))


def settled(roots, outs):
    spots = roots + outs * 0.45
    for _ in range(45):
        spots = spots - outs * (flesh(spots.T) * 0.8)[:, None]
    return spots, slope(spots)


def coat(dice):
    grown = []
    for row, turn in enumerate(np.arange(0.44, 2.25, 0.34)):
        for u in np.arange(0.03, 0.985, 0.041) + 0.0205 * (row % 2):
            if u < 0.42 and turn < (1.6 if u > 0.1 else 1.2):
                continue
            near = max(np.exp(-(((u - 0.55) / 0.055) ** 2)), np.exp(-(((u - 0.83) / 0.06) ** 2)))
            grown.append((u, SPINE + turn, 0.17 + 0.018 * row * (u > 0.42) + near * 0.03 * row, 0.076 if u > 0.3 else 0.06, 0.45 - 0.04 * row, 0.35 + 0.1 * row))
    u, turn, sizes, widths, point, fall = np.array(grown).T
    outs = BODY.out(u, turn)
    first = settled(BODY.at(u, turn), outs), BODY.ahead(u) + fall[:, None] * (0, 0, -1), sizes, widths, point
    hung = []
    aside, square = np.array((0.7, -0.714, 0)), np.array((0.714, 0.7, 0))
    for row in range(5):
        hung += [(np.array((0.2, 0.4, 1.02 - 0.105 * row)) + square * (k - 0.5 - 0.5 * (row % 2)) * 0.11, aside, 0.24 + 0.012 * row) for k in range(2 + row % 2)]
    for y, z, rows in ((-0.48, 0.95, ((4, 0.27), (3, 0.3), (3, 0.3))), (0.36, 0.95, ((5, 0.27), (5, 0.28), (4, 0.3), (3, 0.3)))):
        for row, (count, size) in enumerate(rows):
            hung += [((0.25, y + (k - (count - 1) / 2) * 0.115 + 0.02 * row, z - 0.11 * row - 0.02 * abs(k - (count - 1) / 2)), (1.0, 0, 0), size) for k in range(count)]
    roots, outs, sizes = (np.array(column) for column in zip(*hung))
    second = settled(roots, outs), np.tile((0, 0.6, -1.0), (len(roots), 1)), sizes, np.full(len(roots), 0.07), np.full(len(roots), 0.22)
    made = []
    for (spots, normal), fall, sizes, widths, points in (first, second):
        way = unit(fall - normal * (normal * fall).sum(1)[:, None])
        far = sizes * (1 + 0.12 * dice.uniform(-1, 1, len(sizes)))
        lift = np.interp(sizes, (0.18, 0.3), (0.2, 0.26))
        tips = spots + unit(way + normal * lift[:, None]) * far[:, None]
        for _ in range(6):
            tips = tips + slope(tips) * np.maximum(lift * far - flesh(tips.T), 0)[:, None]
        middle = (spots + tips) / 2
        bow = normal * 0.015 + slope(middle) * np.maximum(0.03 - flesh(middle.T), 0)[:, None]
        for sharp in np.unique(np.round(points, 2)):
            some = np.abs(points - sharp) < 0.006
            made.append(plumes(dice, spots[some] - normal[some] * 0.016, tips[some], normal[some], widths[some], bow[some], 0.0, sharp, 8, 5, 0.04))
    return pair(together(*(mesh for mesh, _ in made))), mail, None, twice(tuple(np.concatenate(columns) for columns in zip(*(traits for _, traits in made))))


def core(tube):
    def paint(place, normal):
        still = np.full(len(place), 0.5)
        return brush(place, normal, still, still, still, tube.where(place)[0])
    return paint


def tail(dice, tube, way):
    t, x = np.linspace(0, 1, 26), np.linspace(-1, 1, 7)
    outline = np.maximum((0.45 + 0.55 * ease(0, 0.3, t)) * (1 - np.clip((t - 0.35) / 0.65, 0, 1) ** 1.5), 0.03)
    made, traits = [], []
    for u, count, long, width in ((0.02, 4, 0.5, 0.076), (0.25, 6, 0.5, 0.092), (0.48, 6, 0.46, 0.09)):
        for k in range(count):
            reach = long * dice.uniform(0.85, 1.12)
            along = u + 0.05 * (k % 2) + reach * t
            turn = (k + 2.3 * u) * TAU / count + way * 1.1 * t**1.3
            line = tube.at(np.minimum(along, 1), turn, 0) + tube.out(np.minimum(along, 1), turn) * ((-0.02 + 0.055 * ease(0, 0.5, t) + 0.05 * t**4 + 0.034 * (k % 2) * ease(0, 0.3, t)) * ease(1.08, 0.8, along))[:, None] + tube.way[-1] * (np.maximum(along - 1, 0) * tube.length)[:, None]
            made.append(ribbon(line, tube.out(np.minimum(along, 1), turn), outline * width, x, 0.036))
            traits.append((np.tile(t.repeat(7), 2), np.tile(x, 52), np.full(364, dice.random()), np.tile(along.repeat(7), 2)))
    return together(*made), tuple(np.concatenate(column) for column in zip(*traits))


def blaze(dice, path, tube, way):
    made, traits = [], []
    t = np.linspace(0, 1, 40)
    for k, (first, last, wide) in enumerate(((0.58, 1.0, 0.08), (0.49, 0.92, 0.056), (0.52, 0.84, 0.052), (0.55, 0.97, 0.056), (0.5, 0.79, 0.048), (0.57, 0.88, 0.05), (0.52, 0.94, 0.048))):
        along = first + (last - first) * t
        turn = k * TAU / 6 + way * (1.2 + 2.6 * t)
        away = (tube._read(tube.radius, along * 159 / 110) * (along < 110 / 159) + np.interp(t, (0, 0.2, 0.6, 1), (0.03, 0.1, 0.075, 0.1))) * (0.25 if k == 0 else 1)
        thick = np.interp(t, (0, 0.12, 0.3, 0.6, 0.85, 1), (0.08, 0.5, 1, 0.68, 0.28, 0.05)) * wide
        made.append(skin(Tube(np.column_stack([path.at(along, turn, 0) + path.out(along, turn) * away[:, None], thick]), 40, flat=0.6), 10))
        around = np.abs(np.sin(np.arange(10) * TAU / 10))
        traits.append((np.append(t.repeat(10), (0, 1)), np.append(np.tile(around, 40), (0.5, 0.5)), np.full(402, dice.random()), np.zeros(402)))
    return together(*made), tuple(np.concatenate(column) for column in zip(*traits))


def build():
    dice = np.random.default_rng(5)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal, *traits: paint(HEAD.local(place), normal @ HEAD.turn, *traits)
    dragon.add('body', voxels(flesh, (-0.6, -1.3, -0.02), (0.6, 1.1, 2.35), 0.0125), hide, relief, wear=0.4)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.3, -0.64, -0.28), (0.3, 0.4, 0.32), 0.0085)), local(face), wear=0.45)
    eye = pair(voxels(lambda P: ball(P, (0.118, -0.152, 0.036), (0.044, 0.054, 0.02)), (0.03, -0.25, -0.03), (0.19, -0.03, 0.1), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    fangs = pair(locks([(0.07, -0.4, -0.07)], [(0.05, 0.05, -1)], 0.095, 0.024, 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(HORN, BONE, ease(0.1, 0.5, share)), None, (strands(2)[1],), 0.3)
    horns = pair(skin(Tube([(0.075, 0.0, 0.1, 0.07), (0.135, 0.18, 0.205, 0.07), (0.25, 0.42, 0.21, 0.058), (0.35, 0.68, 0.1, 0.043), (0.4, 0.92, 0.04, 0.026), (0.37, 1.13, 0.13, 0.005)], 44), 12))
    dragon.add('horns', HEAD.moved(horns), local(horn))
    mesh, traits = spines()
    dragon.add('spines', HEAD.moved(mesh), scute, None, traits, 0.4)
    mesh, traits = ear()
    dragon.add('ears', HEAD.moved(pair(mesh)), local(listening), None, twice(traits), 0.35)

    u = np.linspace(0.04, 0.93, 21)
    crest, traits = tufts(dice, BODY, u, SPINE + 0.22 * (-1) ** np.arange(21), np.interp(u, (0, 0.12, 0.3, 0.45, 0.93), (0.3, 0.42, 0.42, 0.3, 0.26)), 0.068, np.interp(u, (0, 0.15, 0.35, 0.5), (0.2, 0.3, 0.6, 0.42)), -0.01, 0.02)
    dragon.add('crest', crest, RED, None, traits, 0.4)
    rows = [(row, SPINE + side * turn, size) for row, turns, size in ((0.06, (1.0, 1.5), 0.3), (0.11, (0.5, 1.05), 0.36), (0.17, (0.62, 1.2), 0.38), (0.23, (0.5, 1.0), 0.38)) for turn in turns for side in (1, -1)]
    mane, traits = tufts(dice, BODY, *np.array(rows).T, 0.062, 0.3)
    dragon.add('mane', mane, LOCK, None, traits, 0.4)
    rows = [(row, SPINE + side * turn, size, width) for row, turns, size, width in ((0.285, (0.55, 1.0, 1.45, 1.9, 2.25), 0.52, 0.084), (0.345, (0.75, 1.2, 1.65, 2.1), 0.46, 0.078)) for turn in turns for side in (1, -1)]
    ruff, traits = tufts(dice, BODY, *np.array(rows).T, 0.36, -0.01, 0.045)
    dragon.add('ruff', ruff, SILK, None, traits, 0.4)
    crown, traits = plumes(dice, [(0, -0.02, 0.17), (0.035, 0.06, 0.165), (-0.035, 0.06, 0.165)], [(0, 0.34, 0.31), (0.05, 0.46, 0.22), (-0.05, 0.46, 0.22)], [(0, 0, 1), (0.4, 0, 1), (-0.4, 0, 1)], 0.045, (0, 0, 0.04))
    dragon.add('crown', HEAD.moved(crown), RED, None, traits, 0.4)
    cheek, traits = plumes(dice, [(0.14, 0.12, 0.03), (0.145, 0.1, -0.045), (0.12, 0.1, -0.1), (0.07, 0.08, -0.14)], [(0.26, 0.5, 0.0), (0.26, 0.46, -0.16), (0.18, 0.4, -0.3), (0.08, 0.32, -0.36)], (1, 0, 0.1), 0.045, (0.03, 0, 0), 0.06)
    dragon.add('cheeks', HEAD.moved(pair(cheek)), LOCK, None, twice(traits), 0.4)

    spurs = []
    for feet, out, column in ((FRONT, 0.34, ((0.8, 0.38, 0.38), (0.68, 0.36, 0.32))), (BACK, 0.33, ((0.54, 0.12, 0.26),))):
        for side, y in feet:
            for z, behind, size in column:
                for turn in (-0.05, 0.0, 0.05):
                    spurs.append(((side * (out + turn), y + behind - 0.6 * abs(turn), z), (side * (out + turn * 1.5), y + behind + size * (0.55 if turn else 0.68), z - size * 0.85), (side * turn * 12, 1.0, 0.35)))
    roots, ends, tops = (np.array(column) for column in zip(*spurs))
    spur, traits = plumes(dice, roots, ends, tops, 0.05, (0, 0.03, 0), 0.05, 0.25, 12, 5)
    dragon.add('spurs', spur, mail, None, traits, 0.4)

    dragon.add('mail', *coat(dice), 0.4)

    for name, path, tube, way in zip(('high', 'middle', 'low'), PATHS, BRUSHES, (1, -1, 1)):
        hair, traits = tail(dice, tube, way)
        dragon.add(f'{name} core', skin(tube, 16), core(tube), wear=0.2)
        dragon.add(f'{name} tail', hair, brush, None, traits, 0.3)
        flames, sparks = blaze(dice, path, tube, way)
        dragon.add(f'{name} fire', flames, fire, None, sparks, 0)

    tips = np.array([tip for feet in (FRONT, BACK) for side, y in feet for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.03, 0.016), np.tile((0, -1, 0.2), (12, 1)), 0.2, 0.036, 0.42, 0, 0.95), claw, None, (strands(12)[1], fibres(12)), 0.4)
    return dragon
