import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, sheet, shingles, skin, spline, strands, tint, together, twin, unit, voxels

SOOT, WINE, CRIMSON, CINNABAR, VERMILION = '#170809', '#3b0d0e', '#671912', '#952f1b', '#b54a2b'
OCHRE, SAFFRON, CREAM, BLAZE = '#854a1e', '#bd8136', '#c9a473', '#fb9f26'
HEAD = Frame((0, -0.98, 1.98), pitch=0.22, size=0.95)
BODY = Tube([
    (0, -0.94, 1.97, 0.11), (0, -0.78, 1.98, 0.14), (0, -0.66, 1.86, 0.155), (0, -0.6, 1.66, 0.18), (0, -0.61, 1.43, 0.24), (0, -0.54, 1.2, 0.3),
    (0, -0.32, 1.08, 0.31), (0, -0.02, 1.06, 0.26), (0, 0.26, 1.06, 0.245), (0, 0.5, 1.04, 0.24), (0, 0.74, 0.98, 0.19), (0, 0.97, 0.97, 0.145), (0, 1.17, 1.03, 0.105), (0, 1.33, 1.14, 0.06),
], 220)
SCALES = shingles(BODY, 0.135, 1.3)
PLATE = 0.11
BACK = -np.pi / 2
ARM = [(0.13, -0.3, 1.3), (0.42, -0.02, 1.62), (0.72, -0.22, 2.16), (1.0, -0.1, 2.5)]
FORE = ((1, -0.74), (-1, -0.54))
HIND = ((1, 0.34), (-1, 0.52))
OUT = 0.31


SLEEVE = shingles(Tube([(*p, r) for p, r in zip(ARM, (0.15, 0.1, 0.08, 0.045))], 40), 0.115, 1.35)
LIMBS = [(side, -1, shingles(Tube([(side * 0.2, -0.44, 1.2, 0.18), (side * 0.32, y + 0.33, 0.74, 0.15), (side * OUT, y + 0.08, 0.22, 0.1), (side * OUT, y - 0.2, 0.06, 0.09)], 50), 0.112, 1.35)) for side, y in FORE]
LIMBS += [(side, 1, shingles(Tube([(side * 0.19, 0.46, 1.05, 0.2), (side * 0.33, y - 0.14, 0.62, 0.15), (side * OUT, y + 0.19, 0.34, 0.1), (side * OUT, y - 0.14, 0.06, 0.09)], 50), 0.112, 1.35)) for side, y in HIND]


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
        parts.append(blend(0.045, ball(P, hip, (0.18, 0.23, 0.29)), limb(P, hip, elbow, 0.18, 0.125), limb(P, elbow, wrist, 0.135, 0.092), ball(P, (side * 0.33, y + 0.22, 0.6), (0.105, 0.115, 0.18)), ball(P, (side * 0.32, y + 0.36, 0.78), (0.075, 0.08, 0.085)), limb(P, wrist, (side * OUT, y, 0.1), 0.092, 0.092), paw(P, side, y)))
    for side, y in HIND:
        hip, knee, hock = (side * 0.19, 0.46, 0.94), (side * 0.33, y - 0.14, 0.62), (side * OUT, y + 0.19, 0.34)
        parts.append(blend(0.045, ball(P, hip, (0.19, 0.28, 0.28)), limb(P, hip, knee, 0.21, 0.13), limb(P, knee, hock, 0.135, 0.088), ball(P, (side * 0.33, y + 0.01, 0.52), (0.1, 0.12, 0.15)), ball(P, (side * OUT, y + 0.21, 0.35), (0.075, 0.08, 0.085)), limb(P, hock, (side * OUT, y + 0.02, 0.1), 0.088, 0.088), paw(P, side, y)))
    return blend(0.035, *parts)


def flesh(P):
    Q = twin(P)
    return blend(0.06, BODY.field(P), legs(P), ball(Q, (0.17, -0.27, 1.36), (0.15, 0.22, 0.19)), limb(Q, ARM[0], ARM[1], 0.18, 0.11))


def bellyof(place):
    along, turn, away = BODY.where(place)
    limbs = ease(0.02, 0.08, away - BODY._read(BODY.radius, along))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(along, (0, 0.12, 0.3, 0.45, 0.75, 1), (0.9, 0.72, 0.72, 0.8, 0.9, 0.4))
    return along, front, ease(wide + 0.05, wide - 0.02, front) * (1 - limbs), limbs


def mailed(place):
    height, seed = np.zeros(len(place)), np.zeros(len(place))
    high = (place[:, 2] > 1.34) & (np.abs(place[:, 0]) > 0.12)
    groups = [(high, SLEEVE, (-1, 1, 1))] + [(~high & (place[:, 0] * side > 0) & ((place[:, 1] - 0.1) * half > 0), read, (1, 1, 1)) for side, half, read in LIMBS]
    for some, read, flip in groups:
        if some.any():
            spots = place[some] * np.where(place[some][:, :1] < 0, flip, 1)
            height[some], seed[some] = read(spots)
    return height, seed


def plates(along, front):
    row = along * BODY.length / PLATE + 0.95 * front
    return np.floor(row), row - np.floor(row)


def relief(place, normal):
    along, front, belly, limbs = bellyof(place)
    step = plates(along, front)[1]
    cover = ease(0.06, 0.16, place[:, 2])
    return 0.026 * SCALES(place)[0] * (1 - belly) * (1 - limbs) + belly * 0.024 * ease(0, 0.85, step) * ease(1, 0.95, step) + limbs * 0.019 * mailed(place)[0] * cover


def hide(place, normal):
    along, front, belly, limbs = bellyof(place)
    (trunk, grain), (mail, chip) = SCALES(place), mailed(place)
    height, seed = (a + (b - a) * (limbs > 0.5) for a, b in ((trunk, mail), (grain, chip)))
    spots = clouded(place * 2.4, 3)
    color = mixed(CINNABAR, CRIMSON, ease(0.3, 1.0, front / np.pi + (spots - 0.5) * 0.6) * (1 - limbs) * 0.9)
    color = mixed(color, tint(VERMILION), ease(0.45, 0.8, clouded(place * 2.1, 13)) * 0.18)
    color = mixed(color, tint(CRIMSON), ease(0.0, 0.85, normal[:, 2] + (spots - 0.5) * 0.5) * 0.6)
    low = ease(1.0, 0.2, place[:, 2] + 0.25 * (spots - 0.5))
    color = mixed(color, mixed(CRIMSON, WINE, ease(0.5, 1.0, low)), low * limbs * 0.95)
    color = color * (1 + 0.22 * (seed - 0.5))[:, None]
    bare = ease(0.03, 0.12, place[:, 2])
    color = mixed(color, color * 0.3, ease(0.8, 0.64, height) * bare * 0.75)
    color = mixed(color, tint(VERMILION), ease(0.8, 0.97, height) * bare * 0.34)
    color = mixed(color, tint(SAFFRON), ease(0.84, 0.99, height) * bare * (0.06 + 0.26 * low * limbs))
    step = plates(along, front)[1]
    under = mixed(OCHRE, SAFFRON, 0.2 + 0.55 * step + 0.6 * (spots - 0.5))
    under = mixed(under, tint(CREAM), ease(0.4, 0.9, step) * ease(0.6, 0.0, front) * 0.55)
    under = mixed(under, tint(CRIMSON), ease(0.24, 0.0, along) * 0.6)
    under = mixed(under, tint(CRIMSON), ease(0.36, 0.55, along) * 0.5)
    under = mixed(under, tint(WINE), ease(0.16, 0.02, step) * 0.85)
    return mixed(color, under, belly)


def drawn(y):
    return np.where(y < -0.2, -0.2 + (y + 0.2) / 0.84, y)


def skull(P):
    Q = np.stack([np.abs(P[0]), drawn(P[1]), P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.045), (0.155, 0.25, 0.145)),
        limb(Q, (0, -0.1, 0.02), (0, -0.37, -0.02), 0.12, 0.078),
        ball(Q, (0, -0.43, -0.014), (0.08, 0.08, 0.058)),
        ball(Q, (0.108, 0.05, -0.055), (0.082, 0.16, 0.092)))
    jaw = blend(0.03, limb(Q, (0.105, 0.08, -0.12), (0.042, -0.36, -0.118), 0.058, 0.04), limb(Q, (0, 0.05, -0.12), (0, -0.385, -0.118), 0.075, 0.044))
    head = blend(0.01, head, jaw)
    head = blend(0.016, head,
        limb(Q, (0.0, -0.44, 0.035), (0, -0.26, 0.085), 0.016, 0.03), limb(Q, (0, -0.26, 0.085), (0, -0.02, 0.17), 0.03, 0.024),
        limb(Q, (0.045, -0.36, 0.045), (0.09, -0.21, 0.088), 0.014, 0.026), limb(Q, (0.09, -0.21, 0.088), (0.17, -0.05, 0.135), 0.032, 0.042), limb(Q, (0.17, -0.05, 0.135), (0.265, 0.2, 0.215), 0.038, 0.008),
        limb(Q, (0.075, -0.34, -0.045), (0.155, -0.01, -0.04), 0.016, 0.036), limb(Q, (0.155, -0.01, -0.04), (0.255, 0.25, -0.02), 0.038, 0.008),
        limb(Q, (0.11, 0.08, -0.13), (0.175, 0.3, -0.2), 0.042, 0.008),
        limb(Q, (0.03, -0.5, 0.0), (0.056, -0.43, 0.04), 0.03, 0.022),
        limb(Q, (0.026, -0.4, -0.13), (0.036, -0.32, -0.235), 0.028, 0.008), limb(Q, (0.062, -0.25, -0.15), (0.082, -0.14, -0.245), 0.028, 0.008))
    head = carve(0.012, head, ball(Q, (0.168, -0.135, 0.046), (0.052, 0.08, 0.031)))
    head = blend(0.008, head, limb(Q, (0.113, -0.215, 0.035), (0.158, -0.13, 0.016), 0.01, 0.013), limb(Q, (0.158, -0.13, 0.016), (0.172, -0.05, 0.03), 0.013, 0.01))
    head = carve(0.007, head, ball(Q, (0.055, -0.5, 0.012), (0.014, 0.028, 0.012)))
    return carve(0.007, head, blend(0.01, limb(Q, (0.155, 0.0, -0.088), (0.08, -0.37, -0.083), 0.012, 0.011), limb(Q, (0.08, -0.37, -0.083), (0, -0.54, -0.072), 0.011, 0.011)))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), drawn(place[:, 1]), place[:, 2]
    spots = clouded(place * 6, 9)
    near, rim = cracks(place * (24, 16, 24), 4)
    color = mixed(CRIMSON, CINNABAR, 0.55 + 0.35 * normal[:, 2] + 0.9 * (spots - 0.5))
    color = mixed(color, tint(VERMILION), ease(0.0, 0.1, z - 0.3 * np.abs(y + 0.2) + 0.05 * (spots - 0.5)) * 0.35)
    color = mixed(color, color * 0.55, ease(0.11, 0.02, rim) * 0.55)
    color = mixed(color, tint(VERMILION), ease(0.28, 0.45, rim) * 0.22)
    gold = mixed(OCHRE, SAFFRON, 0.55 + 0.9 * (spots - 0.5))
    color = mixed(color, gold, ease(-0.09, -0.112, z + 0.02 * (spots - 0.5)) * 0.9)
    brow = np.interp(y, (-0.36, -0.21, -0.05, 0.2), (0.052, 0.1, 0.15, 0.22))
    ridge = np.interp(y, (-0.36, -0.21, -0.05, 0.2), (0.045, 0.09, 0.17, 0.265))
    color = mixed(color, gold, ease(0.045, 0.02, np.hypot(z - brow, x - ridge) + 0.01 * (spots - 0.5)) * ease(-0.36, -0.24, y) * 0.95)
    tusk = np.interp(y, (-0.1, 0.25), (-0.04, -0.02))
    color = mixed(color, gold, ease(0.05, 0.03, np.abs(z - tusk)) * ease(0.06, 0.2, y) * ease(0.15, 0.19, x) * 0.85)
    color = mixed(color, tint(WINE), ease(0.03, 0.012, x + 0.02 * (spots - 0.5)) * ease(0.02, 0.05, z) * 0.6)
    color = mixed(color, tint(SOOT), ease(-0.42, -0.5, y) * ease(-0.02, 0.01, z) * 0.75)
    socket = ease(1.6, 1.02, np.sqrt(((x - 0.155) / 0.062) ** 2 + ((y + 0.135) / 0.105) ** 2 + ((z - 0.045) / 0.042) ** 2))
    color = mixed(color, tint('#120607'), socket * 0.92)
    line = np.interp(y, (-0.54, -0.37, 0.0), (-0.072, -0.083, -0.088))
    color = mixed(color, tint('#140708'), ease(0.017, 0.007, np.abs(z - line)) * ease(0.03, -0.02, y) * 0.92)
    return mixed(color, tint('#100506'), ease(1.4, 0.9, np.sqrt(((x - 0.055) / 0.016) ** 2 + ((y + 0.5) / 0.03) ** 2 + ((z - 0.012) / 0.014) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.13) / 0.058, (place[:, 2] - 0.048) / 0.026
    color = mixed('#cf8a30', '#7c3210', ease(0.15, 0.95, np.hypot(y, z)))
    color = mixed(color, tint('#0c0505'), np.maximum(ease(1.0, 0.8, np.hypot(y * 3.6, z * 0.9)), ease(0.82, 1.0, np.hypot(y, z))))
    return mixed(color, tint('#d9c6a4'), ease(0.24, 0.12, np.hypot(y + 0.34, (z - 0.38) * 0.5)))


def antler(place, normal):
    far = np.hypot(np.abs(place[:, 0]) * 0.5, place[:, 1])
    ring = np.abs((far * 15 + 0.35 * fuzz(place * 14, 2)) % 1 - 0.5) * 2
    line = fuzz(place * (70, 14, 70), 5)
    color = mixed(mixed(SOOT, '#3d1a14', ease(0.05, 0.25, far + 0.1 * (line - 0.5))), tint(SAFFRON), ease(0.32, 0.6, far + 0.1 * (line - 0.5)) * 0.9)
    color = mixed(color, color * 0.7, ease(0.45, 0.25, line) * 0.4)
    return mixed(color, color * 0.5, ease(0.68, 0.95, ring) * ease(0.6, 0.35, far) * 0.7)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed('#3a1c12', OCHRE, ease(0.05, 0.4, share + 0.3 * (line - 0.5))), tint(CREAM), ease(0.3, 0.8, share) * 0.85)


def sleeve(place, normal):
    height, seed = SLEEVE(place * np.where(place[:, :1] < 0, (-1, 1, 1), 1))
    color = mixed(CRIMSON, CINNABAR, 0.3 + 0.5 * seed + 0.6 * (clouded(place * 5, 2) - 0.5))
    color = mixed(color, color * 0.4, ease(0.66, 0.42, height) * 0.8)
    return mixed(color, tint(SAFFRON), ease(0.8, 0.98, height) * 0.3)


def ribbon(line, top, widths, across, thick, cup=0.3):
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    return sheet(line[:, None] + side[:, None] * (widths[:, None] * across)[..., None] - up[:, None] * (across**2 * cup * widths[:, None])[..., None], thick)


def quills(dice, roots, tips, tops, widths, bow=(0, 0, 0), point=0.35, high=14, wide=7, thick=0.036, cup=0.3):
    roots, tips = np.asarray(roots, float), np.asarray(tips, float)
    count = len(roots)
    tops, bow = (np.broadcast_to(np.asarray(v, float), (count, 3)) for v in (tops, bow))
    widths = np.broadcast_to(np.asarray(widths, float), (count,))
    t, x = np.linspace(0, 1, high), np.linspace(-1, 1, wide)
    outline = np.maximum((0.5 + 0.5 * ease(0, 0.35, t)) * (1 - np.clip((t - point) / (1 - point), 0, 1) ** 1.3), 0.04)
    made = [ribbon(root + (tip - root) * t[:, None] + arch * (4 * t * (1 - t))[:, None], top, outline * width, x, thick, cup) for root, tip, top, width, arch in zip(roots, tips, tops, widths, bow)]
    which = np.arange(count).repeat(high * wide * 2)
    return together(*made), (np.tile(t.repeat(wide), count * 2), np.tile(x, count * 2 * high), dice.random(count)[which], np.linalg.norm(tips - roots, axis=1)[which])


def twice(traits):
    return tuple(np.tile(trait, 2) for trait in traits)


def vane(low, high, end, start=0.72, full=0.95, strength=1.0):
    def paint(place, normal, along, across, shade, long):
        side = np.abs(across)
        spots = clouded(place * 4, 7)
        color = mixed(low, high, ease(0.05, 0.6, along + (spots - 0.5) * 0.35 + (shade - 0.5) * 0.25))
        slant = np.abs((along * long * 15 - side * 1.3 + shade * 9) % 1 - 0.5) * 2
        color = mixed(color, color * 0.72, ease(0.6, 0.95, slant) * ease(0.1, 0.3, side) * 0.5)
        color = mixed(color, tint(VERMILION), ease(0.75, 0.95, side) * ease(0.15, 0.5, along) * 0.35)
        color = mixed(color, color * 0.5, ease(0.28, 0.02, along) * 0.5)
        color = mixed(color, color * 0.5, ease(0.12, 0.04, side) * ease(1.0, 0.7, along) * 0.7)
        return mixed(color, tint(end), ease(start, full, along + 0.1 * side + (shade - 0.5) * 0.06 - 0.04 * slant) * strength)
    return paint


FLIGHT, SECOND, COVERT = vane('#4d1310', CINNABAR, BLAZE, 0.72, 0.92), vane(CRIMSON, CINNABAR, SAFFRON, 0.76, 0.97, 0.8), vane('#74200f', '#8a2a19', SAFFRON, 0.8, 1.0, 0.6)
HACKLE, MANTLE, PENNON = vane(CRIMSON, CINNABAR, SAFFRON, 0.6, 0.95, 0.85), vane(WINE, '#8a2a19', VERMILION, 0.55, 1.0, 0.9), vane(WINE, CINNABAR, SAFFRON, 0.5, 0.9, 0.95)


def wing(dice):
    roots = spline([ARM[3], ARM[2], (0.46, -0.06, 1.74), (0.18, -0.16, 1.34)], 60)
    tips = spline([(1.34, 0.2, 3.26), (1.72, 0.32, 2.62), (1.48, 0.42, 1.95), (0.74, 0.42, 1.4)], 60)
    rail, made = np.linspace(0, 1, 60), []
    for name, count, first, share, low, high, back, width, paint in (
        ('primaries', 15, 0, 1, 0, 0, 0.02, (0.1, 0.125, 0.125), FLIGHT),
        ('secondaries', 11, 0.08, 0.6, 0.045, 0.07, 0.03, (0.1, 0.13, 0.125), SECOND),
        ('coverts', 11, 0.14, 0.37, 0.055, 0.13, 0.03, (0.085, 0.115, 0.11), COVERT),
        ('lesser', 10, 0.2, 0.2, 0.06, 0.175, 0.06, (0.08, 0.1, 0.095), COVERT),
        ('lining', 11, 0.04, 0.46, -0.04, -0.075, 0.05, (0.1, 0.13, 0.12), SECOND),
    ):
        s = np.linspace(first, 1, count)
        pick, ends = (np.stack([np.interp(s, rail, line[:, k]) for k in range(3)], 1) for line in (roots, tips))
        way = (ends - pick) * (1 + 0.07 * dice.uniform(-1, 1, count))[:, None]
        along = unit(np.gradient(pick, axis=0))
        top = unit(np.cross(way, along))
        top *= -np.sign(top[:, 1:2])
        far = np.linalg.norm(way, axis=1)[:, None]
        thin = np.interp(s, (0, 0.3), (0.5, 1))[:, None]
        mesh, traits = quills(dice, pick - unit(way) * back + top * low * thin, pick + way * share + top * high * thin, top * (-1 if low < 0 else 1) + along * 0.4, np.interp(s, (0, 0.4, 1), width), np.array((0.35, 0, -0.45)) * far * share * 0.2, 0.3, 18, 7)
        made.append((name, mesh, paint, traits))
    return made


def shaft(place, normal, along):
    return mixed(mixed(WINE, CRIMSON, ease(0, 0.4, along)), tint(SAFFRON), ease(0.35, 0.75, along) * 0.9)


def iris(place, normal, ahead, aside):
    far = np.hypot(ahead, aside)
    slant = np.abs((ahead * 4.5 - np.abs(aside) * 3) % 1 - 0.5) * 2
    color = mixed(CINNABAR, CRIMSON, ease(0.5, 0.95, slant) * 0.8)
    color = mixed(color, tint(SAFFRON), ease(1.3, 1.7, far) * 0.9)
    flame = mixed('#ee7f1c', BLAZE, ease(0.95, 0.78, far) * (1 - 0.6 * ease(0.5, 0.95, slant)))
    edge = 1.02 + 0.07 * (slant - 0.5)
    color = color + (flame - color) * ease(edge + 0.05, edge - 0.05, far)[:, None]
    color = mixed(color, mixed(CRIMSON, CINNABAR, ease(0.5, 0.72, far)), ease(0.76, 0.69, far))
    color = mixed(color, tint(BLAZE), ease(0.07, 0.035, np.abs(far - 0.5)))
    return mixed(color, tint(SOOT), ease(0.46, 0.4, far))


def tail(dice):
    shafts, barbs, eyes, hearts = [], [], [], []
    for k in range(-2, 3):
        away, high = np.sign(k) * (0, 0.62, 1.1)[abs(k)], (1.1, 0.88, 0.5)[abs(k)]
        reach, lift = (0, 0.3, 0.63, 0.98, 1.28), ((0, 0.16, 0.55, 0.9, 1.1) if abs(k) == 1 else (0, 0.38, 0.76, 1.03, 1.1))
        aside = (1, 1.5, 1.28, 1.1, 1) if abs(k) == 1 else (1,) * 5
        sway = (0, 0.05, 0.03, -0.05, -0.02)
        lean = np.sign(k) or 1
        line = spline([(np.sin(away) * far * 1.12 * wider + lean * bend * np.cos(away), 1.08 + np.cos(away) * far - lean * bend * np.sin(away), 1.0 + high * up) for far, up, bend, wider in zip(reach, lift, sway, aside)], 70)
        t = np.linspace(0, 1, 70)
        way = unit(np.gradient(line, axis=0))
        top = unit(np.cross(np.cross(way, (0, -0.45, 0.9)), way))
        shafts.append((skin(Tube(np.column_stack([line, np.interp(t, (0, 0.5, 0.7), (0.05, 0.034, 0.016))])[:49:3], 50), 10), (np.append(np.linspace(0, 0.7, 50).repeat(10), (0, 1)),)))
        middle = 54
        step = np.linalg.norm(np.diff(line, axis=0), axis=1).mean()
        fine = np.linspace(46, 69, 40)
        spot, course, face_up = (np.stack([np.interp(fine, np.arange(70), line_of[:, n]) for n in range(3)], 1) for line_of in (line, way, top))
        wide = np.interp(fine / 69, (0.66, 0.69, 0.735, 0.785, 0.845, 0.9, 0.945, 1), (0.02, 0.085, 0.15, 0.172, 0.15, 0.085, 0.04, 0.005))
        x = np.linspace(-1, 1, 19)
        ahead, beside = ((fine - middle) * step / 0.18)[:, None] + 0 * x, wide[:, None] * x / 0.145
        flank = np.cross(way[middle], top[middle])
        rise = 0.026 * np.exp(-(((np.hypot(ahead, beside) - 0.86) / 0.17) ** 2))
        rows = spot[:, None] + unit(np.cross(course, face_up))[:, None] * (wide[:, None] * x)[..., None] + face_up[:, None] * rise[..., None]
        eyes.append((sheet(rows, 0.042), (np.tile(ahead.ravel(), 2), np.tile(beside.ravel(), 2))))
        drop = [(*(line[middle] + way[middle] * at + top[middle] * 0.022), size) for at, size in ((-0.065, 0.012), (-0.045, 0.036), (-0.01, 0.046), (0.03, 0.03), (0.08, 0.005))]
        hearts.append(skin(Tube(drop, 20, flank, 0.55), 12))
        for side in (1, -1):
            at = np.array([5, 11, 17, 23, 29, 35, 41, 46])
            across = np.cross(way[at], top[at]) * side
            long = np.interp(t[at], (0, 0.3, 0.67), (0.26, 0.33, 0.19))[:, None]
            under = top[at] * np.interp(t[at], (0.6, 0.68), (0, -0.03))[:, None]
            barbs.append(quills(dice, line[at] - across * 0.01 + under, line[at] + way[at] * long + across * long * 0.62 + under, top[at], 0.062, across * 0.02, 0.3, 9, 5))
    return [(together(*(mesh for mesh, _ in group)), tuple(np.concatenate(columns) for columns in zip(*(traits for _, traits in group)))) for group in (shafts, barbs, eyes)], together(*hearts)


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
    return quills(dice, roots, tips, tops, wide, np.array(tops) * 0.025, 0.25, 11, 7)


def breeches(dice):
    roots, tips, tops, wide = [], [], [], []
    for feet, column in ((FORE, ((1.0, 0.25, 0.32), (0.87, 0.31, 0.32), (0.74, 0.33, 0.3), (0.6, 0.27, 0.26))), (HIND, ((0.88, 0.04, 0.32), (0.75, 0.05, 0.32), (0.62, 0.09, 0.28), (0.5, 0.14, 0.22)))):
        for side, y in feet:
            for z, back, size in column:
                for turn in (-0.07, 0.07, 0.0):
                    near = OUT + 0.01 - 0.35 * max(0, z - 0.72)
                    roots.append((side * (near + turn), y + back - 0.04 - abs(turn) * 0.6, z))
                    tips.append((side * (near + 0.02 + turn * 1.5), y + back + size * 0.42, z - size * 0.92))
                    tops.append((side * (0.4 + turn * 6), 1, 0.35))
                    wide.append(0.08)
    return quills(dice, roots, tips, tops, wide, (0, 0.03, 0), 0.25, 10, 5)


def crest(dice):
    roots = [(0, -0.06, 0.16), *((side * x, y, z) for x, y, z in ((0.05, -0.01, 0.16), (0.09, 0.06, 0.14), (0.12, 0.12, 0.08)) for side in (1, -1))]
    tips = [(0, 0.78, 0.5), *((side * x, y, z) for x, y, z in ((0.12, 0.76, 0.4), (0.21, 0.68, 0.26), (0.27, 0.56, 0.08)) for side in (1, -1))]
    tops = [(0, -0.5, 1), *((side * x, -0.3, z) for x, z in ((0.3, 1), (0.6, 0.8), (1, 0.4)) for side in (1, -1))]
    return quills(dice, roots, tips, tops, (0.06, *(0.065,) * 6), (0, 0.0, 0.06), 0.35, 16, 7, 0.038)


def ears(dice):
    return quills(dice, [(0.13, 0.09, 0.0), (0.12, 0.13, -0.07)], [(0.37, 0.4, 0.06), (0.25, 0.42, -0.13)], [(0.6, -0.75, 0.35), (1, -0.2, 0.0)], (0.075, 0.06), (0.02, 0, 0.02), 0.3, 16, 9, 0.036, -0.7)


def build():
    dice = np.random.default_rng(17)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal: paint(HEAD.local(place), normal @ HEAD.turn)
    dragon.add('body', voxels(flesh, (-0.65, -1.2, -0.02), (0.65, 1.6, 2.25), 0.0125), hide, relief, wear=0.3)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.32, -0.6, -0.3), (0.32, 0.38, 0.34), 0.0085)), local(face), wear=0.45)
    dragon.add('eyes', HEAD.moved(pair(voxels(lambda P: ball(P, (0.136, -0.13, 0.048), (0.043, 0.056, 0.024)), (0.05, -0.25, -0.03), (0.22, 0.0, 0.12), 0.005))), local(gaze), wear=0)
    fangs = pair(locks([(0.068, -0.37, -0.065)], [(0.05, 0.05, -1)], 0.055, 0.014, 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(OCHRE, '#b9a684', ease(0.1, 0.6, share)), None, (strands(2)[1],), 0.3)
    horns = skin(Tube([(0.12, 0.03, 0.13, 0.058), (0.22, 0.15, 0.22, 0.055), (0.35, 0.32, 0.27, 0.044), (0.43, 0.5, 0.36, 0.029), (0.42, 0.63, 0.52, 0.007)], 44), 12)
    dragon.add('horns', HEAD.moved(pair(horns)), local(antler), wear=0.5)
    mesh, traits = crest(dice)
    dragon.add('crest', HEAD.moved(mesh), HACKLE, None, traits, 0.4)
    mesh, traits = ears(dice)
    dragon.add('ears', HEAD.moved(pair(mesh)), HACKLE, None, twice(traits), 0.4)
    dragon.add('arms', pair(skin(Tube([(*p, r) for p, r in zip(ARM, (0.15, 0.1, 0.08, 0.045))], 40), 16)), sleeve, wear=0.4)
    for name, mesh, paint, traits in wing(dice):
        dragon.add(name, pair(mesh), paint, None, twice(traits), 0.35)
    dragon.add('thumbs', pair(locks([(0.73, -0.25, 2.18)], [(0.1, -1, 0.6)], 0.24, 0.042, 0.6, 0, 0.9)), claw, None, (strands(2)[1], fibres(2)), 0.4)
    mesh, traits = cloak(dice)
    dragon.add('cloak', mesh, MANTLE, None, traits, 0.4)
    mesh, traits = breeches(dice)
    dragon.add('breeches', mesh, HACKLE, None, traits, 0.4)
    groups, hearts = tail(dice)
    for name, paint, (mesh, traits) in zip(('shafts', 'barbs', 'plume eyes'), (shaft, PENNON, iris), groups):
        dragon.add(name, mesh, paint, None, traits, 0.25)
    dragon.add('hearts', hearts, lambda place, normal: mixed(SOOT, WINE, 0.5 * clouded(place * 9, 6)), wear=0.3)
    tips = np.array([tip for side, y in FORE + HIND for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.015, 0.006), np.tile((0, -1, 0.12), (12, 1)), 0.14, 0.032, 0.35, 0, 0.95), claw, None, (strands(12)[1], fibres(12)), 0.4)
    return dragon
