import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, sheet, shingles, skin, spline, strands, tint, together, twin, unit, voxels

NIGHT, SLATE, STEEL, FROST = '#1b2540', '#3a4b75', '#6f8abb', '#a9bfe0'
BRICK, EMBER = '#6a2a1c', '#ab5638'
CREAM, SAND = '#ded4c2', '#a3978a'
BARK, HORN, IVORY = '#2b211c', '#6f5d4a', '#b9a888'
HEAD = Frame((0, -0.78, 2.07), pitch=0.3, size=0.84)

BODY = Tube([
    (0, -0.74, 2.05, 0.1), (0, -0.62, 2.03, 0.125), (0, -0.51, 1.9, 0.14), (0, -0.46, 1.69, 0.16), (0, -0.48, 1.46, 0.205), (0, -0.46, 1.22, 0.265),
    (0, -0.29, 1.06, 0.28), (0, 0.0, 1.03, 0.225), (0, 0.27, 1.03, 0.2), (0, 0.5, 0.97, 0.195), (0, 0.72, 0.87, 0.14), (0, 0.96, 0.75, 0.1), (0, 1.2, 0.68, 0.075), (0, 1.42, 0.67, 0.045),
], 240)
SCALES = shingles(BODY, 0.085, 1.5)
PLATE = 0.095
ARM = [(0.12, -0.3, 1.32), (0.4, 0.06, 1.66), (0.68, -0.3, 2.14), (0.86, -0.16, 2.4)]
FRONT = ((1, -0.62), (-1, -0.46))
BACK = ((1, 0.3), (-1, 0.46))


def toes(side, y, out):
    return [np.array((side * (out + shift), y - reach, 0.034)) for shift, reach in ((-0.1, 0.17), (0.0, 0.225), (0.1, 0.17))]


def paw(P, side, y, out):
    base = (side * out, y, 0.08)
    knuckles = [(side * (out + shift), y - reach, 0.066) for shift, reach in ((-0.066, 0.075), (0.0, 0.1), (0.066, 0.075))]
    return blend(0.022, ball(P, base, (0.082, 0.1, 0.066)), *(limb(P, base, knob, 0.046, 0.04) for knob in knuckles), *(limb(P, knob, tip, 0.04, 0.028) for knob, tip in zip(knuckles, toes(side, y, out))), limb(P, base, (side * out, y + 0.14, 0.04), 0.045, 0.024))


def legs(P):
    parts = []
    for side, y in FRONT:
        x = side * 0.27
        elbow, wrist = (side * 0.29, y + 0.3, 0.74), (x, y + 0.07, 0.2)
        parts.append(blend(0.05, ball(P, (side * 0.18, -0.38, 1.1), (0.155, 0.2, 0.27)), limb(P, (side * 0.22, -0.38, 1.06), elbow, 0.16, 0.11), limb(P, elbow, wrist, 0.115, 0.076), ball(P, (side * 0.29, y + 0.2, 0.62), (0.08, 0.085, 0.15)), limb(P, wrist, (x, y, 0.09), 0.076, 0.07), paw(P, side, y, 0.27)))
    for side, y in BACK:
        x = side * 0.28
        knee, hock = (side * 0.29, y - 0.14, 0.62), (x, y + 0.17, 0.33)
        parts.append(blend(0.05, ball(P, (side * 0.17, 0.46, 0.93), (0.16, 0.26, 0.27)), limb(P, (side * 0.2, 0.42, 0.9), knee, 0.19, 0.115), limb(P, knee, hock, 0.12, 0.072), ball(P, (side * 0.285, y + 0.0, 0.52), (0.075, 0.095, 0.13)), limb(P, hock, (x, y + 0.02, 0.09), 0.072, 0.066), paw(P, side, y, 0.28)))
    return blend(0.035, *parts)


def flesh(P):
    return blend(0.06, BODY.field(P), legs(P))


def bellyof(place):
    along, turn, away = BODY.where(place)
    limbs = ease(0.03, 0.1, away - BODY._read(BODY.radius, along))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(along, (0, 0.12, 0.3, 0.45, 0.75, 1), (0.95, 0.78, 0.72, 0.78, 0.9, 0.5))
    return along, front, ease(wide + 0.05, wide - 0.02, front) * (1 - limbs), limbs


def plates(along, front):
    row = along * BODY.length / PLATE + 0.55 * front
    return np.floor(row), row - np.floor(row)


def relief(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, _ = SCALES(place)
    step = plates(along, front)[1]
    near, rim = cracks(place * (17, 17, 12), 2)
    return 0.017 * height * (1 - belly) * (1 - limbs) + belly * 0.022 * ease(0, 0.85, step) * ease(1, 0.95, step) + limbs * 0.007 * ease(0.02, 0.2, rim) * ease(0.1, 0.25, place[:, 2])


def hide(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, seed = SCALES(place)
    spots = clouded(place * 2.4, 3)
    color = mixed(NIGHT, SLATE, ease(0.0, 0.7, 0.5 + 0.35 * normal[:, 2] + (spots - 0.5) * 0.7))
    color = mixed(color, tint(STEEL), ease(0.45, 0.8, clouded(place * 3.1, 13)) * (0.25 + 0.2 * normal[:, 2]))
    color = color * (1 + 0.2 * (seed - 0.5) * (1 - limbs))[:, None]
    color = mixed(color, color * 0.45, ease(0.66, 0.42, height) * (1 - limbs) * 0.8)
    color = mixed(color, tint(STEEL), ease(0.8, 0.98, height) * (1 - limbs) * 0.4)
    near, rim = cracks(place * (17, 17, 12), 2)
    color = mixed(color, color * 0.55, ease(0.12, 0.02, rim) * limbs * 0.7)
    color = mixed(color, tint(STEEL), ease(0.25, 0.5, rim) * limbs * 0.22)
    color = mixed(color, tint(NIGHT), ease(0.34, 0.08, place[:, 2]) * limbs * 0.5)
    row, step = plates(along, front)
    under = mixed(SAND, CREAM, 0.35 + 0.4 * step + 0.5 * (spots - 0.5))
    red = mixed(BRICK, EMBER, 0.25 + 0.5 * step + 0.6 * (spots - 0.5))
    under = under + (red - under) * ease(0.3, 0.22, along + 0.05 * (spots - 0.5))[:, None]
    under = mixed(under, under * 0.45, ease(0.14, 0.02, step) * 0.8)
    return mixed(color, under, belly)


def ribbon(line, top, widths, across, thick):
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    return sheet(line[:, None] + side[:, None] * (widths[:, None] * across)[..., None] - up[:, None] * (across**2 * 0.3 * widths[:, None])[..., None], thick)


def plumes(dice, roots, tips, tops, widths, bow=(0, 0, 0), point=0.5, high=20, wide=9, thick=0.034):
    roots, tips = np.asarray(roots, float), np.asarray(tips, float)
    count = len(roots)
    tops, bow = (np.broadcast_to(np.asarray(v, float), (count, 3)) for v in (tops, bow))
    widths = np.broadcast_to(np.asarray(widths, float), (count,))
    t, x = np.linspace(0, 1, high), np.linspace(-1, 1, wide)
    outline = np.maximum((0.55 + 0.45 * ease(0, 0.3, t)) * (1 - np.clip((t - point) / (1 - point), 0, 1) ** 1.35), 0.03)
    made = [ribbon(root + (tip - root) * t[:, None] + arch * (4 * t * (1 - t))[:, None], top, outline * width, x, thick) for root, tip, top, width, arch in zip(roots, tips, tops, widths, bow)]
    one = high * wide
    which = np.arange(count).repeat(one * 2)
    long = np.linalg.norm(tips - roots, axis=1)
    return together(*made), (np.tile(t.repeat(wide), count * 2), np.tile(x, count * 2 * high), dice.random(count)[which], long[which], np.tile(np.arange(2.0).repeat(one), count))


def twice(traits):
    return tuple(np.tile(trait, 2) for trait in traits)


def vane(low, high, edge=FROST, light=0.35):
    def paint(place, normal, along, across, shade, long, above):
        side = np.abs(across)
        spots = clouded(place * 4, 7)
        color = mixed(low, high, ease(0.0, 0.9, along * 0.8 + (spots - 0.5) * 0.5 + (shade - 0.5) * 0.45))
        slant = np.abs((along * long * 16 - side * 1.3 + shade * 9) % 1 - 0.5) * 2
        color = mixed(color, color * 0.8, ease(0.6, 0.95, slant) * ease(0.1, 0.3, side) * 0.5)
        color = mixed(color, color * 0.5, ease(0.3, 0.02, along) * 0.6)
        color = mixed(color, tint(edge), ease(0.8, 0.95, side) * ease(0.15, 0.5, along) * light)
        return mixed(color, color * 0.55, ease(0.1, 0.03, side) * ease(1.0, 0.8, along) * 0.6)
    return paint


COVERT, QUILL, UNDER = vane(NIGHT, '#465c8d'), vane('#2a3859', '#7892c4', '#bccde8', 0.4), vane('#857a6a', '#d2c6b2', '#e8dfcc', 0.3)


def wing(dice):
    roots = spline([ARM[3], ARM[2], (0.42, 0.0, 1.7), (0.17, -0.2, 1.36)], 60)
    tips = spline([(1.42, 1.3, 2.62), (1.22, 1.16, 2.02), (0.86, 0.9, 1.44), (0.34, 0.62, 1.12)], 60)
    parts, rail = [], np.linspace(0, 1, 60)
    for name, count, first, share, lift, width, point, paint in (
        ('flight', 16, 0, 1, 0, (0.085, 0.105, 0.115), 0.35, QUILL),
        ('median', 13, 0.03, 0.47, 0.062, (0.085, 0.1, 0.105), 0.28, vane('#25324f', '#50689a')),
        ('lesser', 12, 0.02, 0.24, 0.115, (0.076, 0.088, 0.09), 0.25, vane(NIGHT, '#40547f')),
        ('lining', 11, 0.05, 0.42, -0.062, (0.09, 0.11, 0.11), 0.3, UNDER),
    ):
        s = np.linspace(first, 1, count)
        pick, ends = (np.stack([np.interp(s, rail, line[:, k]) for k in range(3)], 1) for line in (roots, tips))
        way = (ends - pick) * (1 + 0.07 * dice.uniform(-1, 1, count))[:, None]
        top = unit(np.cross(np.gradient(pick, axis=0), way))
        top *= np.sign(top[:, :1]) * -1
        far = np.linalg.norm(way, axis=1)
        out = unit(np.cross(way, top))
        out *= np.sign(out[:, 2:])
        arch = out * (far * 0.13 * share * np.interp(s, (0, 0.4, 1), (1, 0.6, 0.2)))[:, None] - top * (0.05 * far * share)[:, None]
        mesh, traits = plumes(dice, pick - top * lift, pick + way * share - top * lift * 0.7, -top + out * 0.42, np.interp(s, (0, 0.4, 1), width), arch, point)
        parts.append((name, mesh, paint, traits))
    return parts


def drawn(y):
    return np.where(y < -0.1, -0.1 + (y + 0.1) / 0.82, y)


def skull(P):
    Q = np.stack([np.abs(P[0]), drawn(P[1]), P[2]])
    head = blend(0.05,
        ball(Q, (0, 0.05, 0.045), (0.155, 0.25, 0.145)),
        limb(Q, (0, -0.1, 0.02), (0, -0.42, -0.03), 0.12, 0.066),
        ball(Q, (0, -0.46, -0.028), (0.06, 0.075, 0.046)),
        ball(Q, (0.1, 0.06, -0.06), (0.075, 0.16, 0.085)))
    jaw = blend(0.03, limb(Q, (0.09, 0.08, -0.12), (0.03, -0.38, -0.115), 0.05, 0.032), limb(Q, (0, 0.06, -0.12), (0, -0.4, -0.115), 0.07, 0.034))
    head = blend(0.012, head, jaw)
    head = blend(0.022, head,
        limb(Q, (0.03, -0.36, 0.035), (0.135, -0.1, 0.115), 0.018, 0.036), limb(Q, (0.135, -0.1, 0.115), (0.2, 0.17, 0.2), 0.036, 0.008),
        limb(Q, (0.06, -0.3, -0.055), (0.14, 0.0, -0.05), 0.016, 0.034), limb(Q, (0.14, 0.02, -0.06), (0.215, 0.3, -0.03), 0.038, 0.008),
        limb(Q, (0.09, 0.1, -0.13), (0.14, 0.3, -0.18), 0.036, 0.008),
        limb(Q, (0, -0.42, 0.035), (0, -0.05, 0.17), 0.012, 0.03),
        limb(Q, (0.02, -0.46, 0.0), (0.02, -0.4, 0.05), 0.024, 0.012),
        limb(Q, (0.12, -0.02, 0.13), (0.15, 0.2, 0.26), 0.026, 0.005))
    head = carve(0.014, head, ball(Q, (0.15, -0.14, 0.04), (0.05, 0.075, 0.029)))
    head = carve(0.008, head, ball(Q, (0.046, -0.51, -0.008), (0.014, 0.026, 0.012)))
    return carve(0.008, head, blend(0.01, limb(Q, (0.13, -0.02, -0.092), (0.075, -0.4, -0.082), 0.011, 0.01), limb(Q, (0.075, -0.4, -0.082), (0, -0.55, -0.07), 0.01, 0.01)))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), drawn(place[:, 1]), place[:, 2]
    spots = clouded(place * 6, 9)
    near, rim = cracks(place * (22, 15, 22), 4)
    color = mixed(NIGHT, SLATE, 0.4 + 0.35 * normal[:, 2] + 0.7 * (spots - 0.5))
    color = mixed(color, tint(STEEL), ease(0.05, 0.16, z + 0.05 * (spots - 0.5)) * 0.35)
    red = mixed(BRICK, EMBER, 0.3 + 0.8 * (spots - 0.4))
    color = mixed(color, red, ease(-0.082, -0.1, z + 0.02 * (spots - 0.5)) * 0.95)
    color = mixed(color, red, ease(0.03, 0.015, x + 0.02 * (spots - 0.5)) * ease(0.0, 0.03, z) * ease(0.05, -0.02, y) * ease(-0.4, -0.34, y) * 0.8)
    color = mixed(color, color * 0.62, ease(0.1, 0.02, rim) * 0.55)
    color = mixed(color, tint(BARK), ease(-0.44, -0.5, y) * ease(0.03, 0.0, z) * 0.7)
    socket = ease(1.7, 1.05, np.sqrt(((x - 0.15) / 0.06) ** 2 + ((y + 0.14) / 0.1) ** 2 + ((z - 0.04) / 0.04) ** 2))
    color = mixed(color, tint('#080a12'), socket * 0.85)
    line = np.interp(y, (-0.55, -0.4, -0.02), (-0.07, -0.082, -0.092))
    color = mixed(color, tint('#0b0a0e'), ease(0.016, 0.007, np.abs(z - line)) * ease(0.02, -0.03, y) * 0.9)
    return mixed(color, tint('#0b0a0e'), ease(1.4, 0.9, np.sqrt(((x - 0.046) / 0.016) ** 2 + ((y + 0.51) / 0.028) ** 2 + ((z + 0.008) / 0.014) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.14) / 0.053, (place[:, 2] - 0.04) / 0.022
    color = mixed('#c98a34', '#6b2d0c', ease(0.1, 0.9, np.hypot(y, z)))
    return mixed(color, tint('#0a0806'), np.maximum(ease(1.0, 0.8, np.hypot(y * 4.2, z * 0.9)), ease(0.8, 1.0, np.hypot(y, z))))


def antler(place, normal):
    y = place[:, 1]
    ring = np.abs((y * 17 + place[:, 2] * 6 + 0.5 * fuzz(place * 14, 2)) % 1 - 0.5) * 2
    line = fuzz(place * (70, 10, 70), 5)
    color = mixed(mixed(BARK, HORN, ease(0.08, 0.4, y + 0.1 * (line - 0.5))), tint(IVORY), ease(0.45, 0.95, y + 0.1 * (line - 0.5)) * 0.8)
    color = mixed(color, color * 0.7, ease(0.45, 0.25, line) * 0.5)
    return mixed(color, color * 0.55, ease(0.7, 0.95, ring) * ease(0.75, 0.4, y) * 0.6)


def sleeve(place, normal):
    near, rim = cracks(place * 20, 6)
    return mixed(mixed(NIGHT, SLATE, clouded(place * 6, 2)), tint('#0a0e1a'), ease(0.1, 0.02, rim) * 0.4)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, HORN, ease(0.1, 0.6, share + 0.3 * (line - 0.5))), tint(IVORY), ease(0.6, 1.0, share) * 0.5)


def tufts(dice, tube, u, turn, lengths, widths, lift=0.32, sink=-0.02, bow=0.03, point=0.25):
    u, turn = (v.ravel() for v in np.broadcast_arrays(np.asarray(u, float), np.asarray(turn, float)))
    out = tube.out(u, turn)
    roots = tube.at(u, turn, sink)
    lengths = np.broadcast_to(np.asarray(lengths, float), u.shape) * (1 + 0.14 * dice.uniform(-1, 1, len(u)))
    return plumes(dice, roots, roots + unit(out * lift + tube.ahead(u)) * lengths[:, None], out, widths, out * bow, point, 14, 7, 0.036)


def build():
    dice = np.random.default_rng(8)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal: paint(HEAD.local(place), normal @ HEAD.turn)
    dragon.add('body', voxels(flesh, (-0.55, -1.0, -0.02), (0.55, 1.5, 2.25), 0.0125), hide, relief, wear=0.45)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.3, -0.62, -0.28), (0.3, 0.4, 0.32), 0.0085)), local(face), wear=0.5)
    eye = pair(voxels(lambda P: ball(P, (0.118, -0.14, 0.04), (0.044, 0.058, 0.024)), (0.04, -0.25, -0.03), (0.2, -0.03, 0.11), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    fangs = pair(locks([(0.055, -0.385, -0.06)], [(0.05, 0.05, -1)], 0.06, 0.012, 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(HORN, CREAM, ease(0.1, 0.5, share)), None, (strands(2)[1],), 0.3)
    horns = pair(skin(Tube([(0.085, 0.08, 0.12, 0.038), (0.13, 0.27, 0.225, 0.036), (0.18, 0.5, 0.28, 0.028), (0.2, 0.74, 0.37, 0.017), (0.175, 0.92, 0.5, 0.005)], 44), 12))
    dragon.add('horns', HEAD.moved(horns), local(antler))

    dragon.add('arms', pair(skin(Tube([(*p, r) for p, r in zip(ARM, (0.12, 0.085, 0.066, 0.036))], 40), 16)), sleeve, wear=0.5)
    for name, mesh, paint, traits in wing(dice):
        dragon.add(name, pair(mesh), paint, None, twice(traits), 0.45)
    thumb = pair(locks([(0.69, -0.32, 2.15)], [(0.2, -1, 0.5)], 0.16, 0.028, 0.7, 0, 0.9))
    dragon.add('thumbs', thumb, claw, None, (strands(2)[1], fibres(2)))

    back = -np.pi / 2
    u = np.linspace(0.04, 0.66, 15)
    crest, traits = tufts(dice, BODY, u, back, np.interp(u, (0, 0.15, 0.4, 0.66), (0.3, 0.32, 0.24, 0.17)), 0.062, 0.6, -0.02)
    dragon.add('crest', crest, vane(NIGHT, '#50679b'), None, traits, 0.45)
    rows = [(row, back + side * turn, size) for row, turns, size in ((0.07, (0.7, 1.25), 0.27), (0.13, (0.5, 1.0, 1.5), 0.29), (0.195, (0.7, 1.25), 0.28), (0.26, (0.5, 1.0), 0.26)) for turn in turns for side in (1, -1)]
    mane, traits = tufts(dice, BODY, [r[0] for r in rows], [r[1] for r in rows], [r[2] for r in rows], 0.07, 0.34)
    dragon.add('mane', mane, vane(NIGHT, '#4a6093'), None, traits, 0.45)
    crown, traits = plumes(dice, [(0, 0.0, 0.16), (0.06, 0.08, 0.15), (-0.06, 0.08, 0.15)], [(0, 0.4, 0.3), (0.1, 0.46, 0.19), (-0.1, 0.46, 0.19)], [(0, 0, 1), (0.5, 0, 1), (-0.5, 0, 1)], 0.06, (0, 0, 0.04), 0.25, 14, 7)
    dragon.add('crown', HEAD.moved(crown), vane(BRICK, '#50679b'), None, traits, 0.45)
    cheek, traits = plumes(dice, [(0.13, 0.12, 0.05), (0.14, 0.12, -0.03), (0.1, 0.12, -0.1)], [(0.25, 0.5, 0.1), (0.24, 0.46, -0.08), (0.15, 0.36, -0.22)], (1, 0, 0.2), 0.055, (0.03, 0, 0), 0.25, 14, 7)
    dragon.add('cheeks', HEAD.moved(pair(cheek)), vane(NIGHT, '#4a6093'), None, twice(traits), 0.45)

    spurs, ends, tops, wide = [], [], [], []
    for feet, out, column in ((FRONT, 0.29, ((1.02, 0.17, 0.3), (0.9, 0.24, 0.3), (0.78, 0.31, 0.28), (0.64, 0.27, 0.25), (0.52, 0.22, 0.21))), (BACK, 0.28, ((0.78, 0.02, 0.26), (0.66, 0.06, 0.25), (0.54, 0.1, 0.23), (0.44, 0.14, 0.18)))):
        for side, y in feet:
            for k, (z, back_y, size) in enumerate(column):
                for turn in (-0.055, 0.0, 0.055):
                    spurs.append((side * (out + turn), y + back_y - 0.03 * abs(turn) / 0.055, z))
                    ends.append((side * (out + turn * 1.5), y + back_y + size * (0.52 if turn else 0.62), z - size * 0.95))
                    tops.append((side * turn * 12, 1.0, 0.35))
                    wide.append(0.056)
    spur, traits = plumes(dice, spurs, ends, tops, wide, (0, 0.03, 0.0), 0.25, 12, 5)
    dragon.add('spurs', spur, vane(NIGHT, '#4a6093'), None, traits, 0.45)
    flank = [(row, back + side * turn, size) for row, turns, size in ((0.33, (0.45, 0.9, 1.35), 0.27), (0.4, (0.95, 1.4), 0.29), (0.56, (0.55, 1.0), 0.26), (0.62, (0.4, 0.85, 1.3), 0.27)) for turn in turns for side in (1, -1)]
    scapular, traits = tufts(dice, BODY, [r[0] for r in flank], [r[1] for r in flank], [r[2] for r in flank], 0.08, 0.2, -0.03)
    dragon.add('flank', scapular, vane(NIGHT, '#4a6093'), None, traits, 0.45)

    rows = [(row, back + turn, size) for row, turns, size in ((0.72, (-0.8, 0, 0.8), 0.32), (0.79, (-1.2, -0.42, 0.42, 1.2), 0.34), (0.86, (-0.9, 0, 0.9), 0.36), (0.92, (-1.3, -0.45, 0.45, 1.3), 0.38)) for turn in turns]
    fan, traits = tufts(dice, BODY, [r[0] for r in rows], [r[1] for r in rows], [r[2] for r in rows], 0.075, 0.22)
    dragon.add('tail', fan, COVERT, None, traits, 0.45)
    line = spline([(0.015, 1.24, 0.68), (0.1, 1.46, 0.67), (0.27, 1.68, 0.72), (0.48, 1.86, 0.88), (0.66, 1.96, 1.14), (0.76, 1.96, 1.44)], 40)
    streamer = ribbon(line, (0, -0.25, 1), np.interp(np.linspace(0, 1, 40), (0, 0.25, 0.6, 1), (0.07, 0.115, 0.075, 0.006)), np.linspace(-1, 1, 7), 0.042)
    flat = np.ones(40 * 7 * 2)
    dragon.add('streamers', pair(streamer), QUILL, None, twice((np.tile(np.linspace(0.05, 1, 40).repeat(7), 2), np.tile(np.linspace(-1, 1, 7), 80), flat * 0.5, flat * 1.6, flat)), 0.45)

    tips = np.array([tip for feet, out in ((FRONT, 0.27), (BACK, 0.28)) for side, y in feet for tip in toes(side, y, out)])
    dragon.add('claws', locks(tips + (0, 0.015, 0.006), np.tile((0, -1, 0.12), (12, 1)), 0.13, 0.025, 0.35, 0, 0.95), claw, None, (strands(12)[1], fibres(12)), 0.4)
    return dragon
