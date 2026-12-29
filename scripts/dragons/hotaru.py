import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, sheet, shingles, skin, strands, tint, together, twin, unit, voxels

NIGHT, PLUM, MAUVE, SATIN = '#26102f', '#5d2c66', '#935a9b', '#ecc3e4'
COPPER, CORAL, EMBER = '#dd9358', '#c9506a', '#6f2440'
MOSS, LEAF, CREAM = '#77803a', '#c3cb78', '#f1f2c0'
GLEAM = '#c3f52c'
HORN, IVORY = '#d98a3c', '#ffe3b0'
HEAD = Frame((0, -0.8, 1.42), pitch=0.1, size=1.06)

BODY = Tube([
    (0, -0.74, 1.4, 0.17), (0, -0.62, 1.2, 0.2), (0, -0.45, 0.96, 0.28), (0, -0.14, 0.8, 0.38), (0, 0.2, 0.76, 0.43), (0, 0.55, 0.8, 0.47),
    (0, 0.92, 0.94, 0.45), (0, 1.17, 1.18, 0.36), (0, 1.21, 1.44, 0.27), (0, 1.14, 1.65, 0.2),
], 200)
LAMP = Tube([(0, 1.17, 1.55, 0.17), (0, 1.13, 1.65, 0.28), (0, 1.08, 1.78, 0.36), (0, 1.03, 1.92, 0.365), (0, 0.975, 2.07, 0.295), (0, 0.93, 2.2, 0.19), (0, 0.89, 2.3, 0.1)], 80)
SCALES = shingles(BODY, 0.1)
FIRST, LAST, RINGS = 0.44, 0.97, 6
EYE = np.array((0.175, -0.16, 0.06))
GAZE = unit(np.array((0.66, -0.74, 0.06)))


def ringed(along):
    row = (along - FIRST) / (LAST - FIRST) * RINGS
    return np.where(row > 0, row - np.floor(row), 0.5), ease(-0.15, 0.1, row) * ease(RINGS + 0.05, RINGS - 0.05, row), np.floor(row)


def swelling(along):
    part, live, _ = ringed(along)
    return live * (0.052 * ease(-0.1, 0.62, part) * ease(0.76, 0.69, part) + 0.012 * ease(0.74, 0.85, part) * ease(1.02, 0.92, part) - 0.012)


def torso(P):
    along, turn, away = BODY.where(P.T)
    return away - BODY._read(BODY.radius, along) - swelling(along)


def legs(P):
    Q = twin(P)
    front = blend(0.05, ball(Q, (0.29, -0.3, 0.76), (0.17, 0.2, 0.24)), limb(Q, (0.34, -0.32, 0.68), (0.47, -0.22, 0.42), 0.14, 0.095), limb(Q, (0.47, -0.22, 0.42), (0.44, -0.42, 0.16), 0.095, 0.075))
    back = blend(0.05, ball(Q, (0.36, 0.34, 0.6), (0.2, 0.28, 0.27)), limb(Q, (0.42, 0.26, 0.5), (0.56, 0.08, 0.36), 0.17, 0.11), limb(Q, (0.56, 0.08, 0.36), (0.56, 0.36, 0.19), 0.1, 0.075), limb(Q, (0.56, 0.36, 0.19), (0.57, 0.2, 0.07), 0.08, 0.075))
    toes = [limb(Q, (x, y, 0.09), (x + dx, y - 0.17, 0.055), 0.07, 0.055) for x, y, dx in ((0.44, -0.44, -0.1), (0.44, -0.46, 0.0), (0.45, -0.44, 0.11), (0.56, 0.18, -0.09), (0.57, 0.15, 0.01), (0.58, 0.18, 0.12))]
    return blend(0.035, front, back, *toes)


def flesh(P):
    return blend(0.07, torso(P), legs(P))


def regions(place):
    along, turn, away = BODY.where(place)
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    limbs = ease(0.05, 0.11, away - BODY._read(BODY.radius, along) - swelling(along)) * ease(1.02, 0.9, place[:, 2])
    return along, turn, ease(1.05, 0.9, front) * (1 - limbs), limbs


def relief(place, normal):
    along, turn, belly, limbs = regions(place)
    height, _ = SCALES(place)
    _, live, _ = ringed(along)
    near, edge = cracks(place * (13, 13, 11))
    row = along * BODY.length / 0.13
    scute = belly * (1 - live) * 0.02 * ease(0, 0.75, row % 1) * ease(1, 0.9, row % 1)
    return 0.008 * height * (1 - belly) * (1 - limbs) * (1 - live) + scute + limbs * 0.002 * ease(0.02, 0.25, edge) * ease(0.1, 0.2, place[:, 2])


def satin(color, place, normal, strength=1.0):
    broad, fine = clouded(place * 2.3, 4), clouded(place * 8, 7)
    color = mixed(color, tint(NIGHT), ease(0.55, 0.85, broad) * 0.5)
    color = mixed(color, tint('#8f2f6a'), ease(0.5, 0.2, broad) * 0.4)
    warm = ease(0.1, 0.8, np.abs(normal[:, 0]) - 0.6 * normal[:, 2]) * ease(0.35, 0.65, fine)
    color = mixed(color, tint('#c2604f'), warm * 0.38 * strength)
    shine = ease(0.55, 0.98, normal @ unit(np.array((0.0, -0.4, 0.92)))) * ease(0.25, 0.6, clouded(place * (5, 3, 5), 12))
    color = mixed(color, tint(SATIN), shine * 0.42 * strength)
    return color * (0.88 + 0.24 * fine)[:, None]


def hide(place, normal):
    along, turn, belly, limbs = regions(place)
    height, seed = SCALES(place)
    part, live, which = ringed(along)
    broad, fine = clouded(place * 2.6, 3), clouded(place * 9, 5)
    back = np.clip(0.5 - 0.55 * np.sin(turn), 0, 1)
    scaled = mixed(mixed(MAUVE, PLUM, ease(0.1, 0.6, back)), tint(NIGHT), ease(0.5, 1.0, back + (broad - 0.5) * 0.6) * 0.6)
    scaled = scaled * (0.78 + 0.44 * seed[:, None])
    scaled = mixed(scaled, tint(NIGHT), (1 - height) * 0.85)
    scaled = mixed(scaled, tint(SATIN), ease(0.8, 1, height) * 0.45)
    scaled = mixed(scaled, tint(COPPER), ease(0.9, 0.97, seed) * ease(0.3, 0.7, height) * 0.5)

    hull = mixed(mixed(MAUVE, PLUM, ease(0.0, 0.5, back)), tint(NIGHT), ease(0.45, 1.0, back) * 0.55)
    hull = mixed(hull, tint(NIGHT), ease(0.35, 0.0, part) * 0.8)
    hull = satin(hull, place, normal)
    streak = fuzz(np.stack([turn * 16, part * 1.3 + which * 5, which], 1), 3)
    arc = turn + np.pi / 2 - 0.25 * part
    hull = mixed(hull, tint('#4a55a8'), np.exp(-((np.abs(arc) - 1.0) / 0.2) ** 2) * ease(0.1, 0.35, part) * 0.6)
    hull = mixed(hull, tint('#3f9a98'), np.exp(-((np.abs(arc) - 1.3) / 0.1) ** 2) * ease(0.15, 0.4, part) * 0.45)
    hull = mixed(hull, tint(SATIN), np.exp(-((np.abs(arc) - 0.6) / 0.2) ** 2) * ease(0.3, 0.65, streak) * ease(0.12, 0.35, part) * ease(0.68, 0.5, part) * 0.95)
    hull = mixed(hull, tint(COPPER), ease(0.56, 0.64, part + 0.05 * (fine - 0.5)) * ease(0.76, 0.7, part) * 0.85)
    spots = np.abs((turn / TAU * 9 + 0.5 * (which % 2)) % 1 - 0.5)
    hull = mixed(hull, tint(CORAL), ease(0.17, 0.08, np.hypot(spots * 1.6, (part - 0.42) * 0.7)) * 0.7)
    color = mixed(scaled, hull, live)

    row = along * BODY.length / 0.13
    ridge = np.where(live > 0.5, ease(0.0, 0.6, part), ease(0, 0.75, row % 1))
    under = mixed(LEAF, CREAM, ridge * 0.8 + 0.6 * (fine - 0.4))
    under = mixed(under, tint(MOSS), ease(0.3, 0.0, ridge) * 0.85 + ease(0.6, 1.0, np.abs(np.cos(turn)) * 1.2) * 0.5)
    under = mixed(under, tint('#c98a7a'), ease(0.5, 0.75, broad) * 0.4)
    wrinkle = fuzz(np.stack([np.cos(turn) * 22, along * 26], 1), 13)
    under = mixed(under, tint('#5d6630'), ease(0.36, 0.2, wrinkle) * 0.4 + ease(0.12, 0.02, ridge) * 0.6)
    under = mixed(under, tint('#fbfbe0'), ease(0.62, 0.8, wrinkle) * ease(0.3, 0.8, ridge) * 0.65)
    color = mixed(color, under, belly)

    lit = live * ease(0.72, 0.77, part) * ease(1.02, 0.97, part) * (1 - limbs)
    lamp = mixed(GLEAM, '#efff43', ease(0.8, 0.88, part) * ease(0.97, 0.9, part))
    lamp = mixed(lamp, tint('#fbffb0'), threads(place * 9, 12, 0.03) * 0.7)
    color = mixed(color, lamp, lit)

    color = mixed(color, tint('#b3b84a'), ease(0.87, 0.99, along) * (1 - lit) * 0.35)
    near, edge = cracks(place * (13, 13, 11))
    skinned = mixed(mixed(MAUVE, PLUM, 0.2 + 1.1 * broad), tint(NIGHT), ease(0.45, 0.8, broad) * 0.35 + ease(0.38, 0.05, place[:, 2]) * 0.4)
    skinned = mixed(skinned, tint(NIGHT), ease(0.2, 0.02, edge) * 0.7)
    skinned = mixed(skinned, tint(SATIN), ease(0.4, 0.05, near + 0.5 * normal[:, 2] * -0.4) * ease(-0.4, 0.7, normal[:, 2]) * 0.5)
    skinned = mixed(skinned, tint('#a8486a'), ease(0.55, 0.8, clouded(place * 5, 21)) * 0.5)
    inner = ease(0.3, 0.8, -normal[:, 0] * np.sign(place[:, 0])) * ease(0.2, 0.45, place[:, 2])
    skinned = mixed(skinned, tint(LEAF), inner * 0.55)
    return mixed(color, skinned, limbs)


def skull(P):
    Q = twin(P)
    top = blend(0.07,
        ball(Q, (0, 0.05, 0.06), (0.275, 0.31, 0.235)),
        limb(Q, (0, -0.12, 0.0), (0, -0.42, -0.05), 0.2, 0.135),
        ball(Q, (0, -0.5, -0.045), (0.14, 0.115, 0.085)),
        ball(Q, (0.075, -0.54, 0.0), (0.05, 0.07, 0.045)),
        ball(Q, (0.19, 0.02, -0.11), (0.115, 0.19, 0.12)))
    chin = blend(0.05, limb(Q, (0.09, 0.05, -0.2), (0.045, -0.38, -0.19), 0.09, 0.06), ball(Q, (0, -0.42, -0.185), (0.095, 0.09, 0.05)))
    top = blend(0.03, top, chin)
    top = blend(0.03, top,
        limb(Q, (0.08, -0.32, 0.17), (0.18, -0.17, 0.25), 0.03, 0.045), limb(Q, (0.18, -0.17, 0.25), (0.3, 0.07, 0.2), 0.045, 0.045),
        limb(Q, (0, -0.4, 0.07), (0, 0.0, 0.265), 0.03, 0.06), limb(Q, (0.26, 0.0, -0.12), (0.33, 0.2, -0.13), 0.06, 0.03))
    top = carve(0.02, top, ball(Q, EYE + (0.045, -0.02, 0), (0.12, 0.13, 0.12)))
    lids = np.sqrt(((Q - EYE[:, None]) ** 2).sum(0))
    y, z = Q[1] - EYE[1], Q[2] - EYE[2]
    opening = np.minimum(0.098 - 0.05 * y - z, z + 0.098 + 0.05 * y)
    top = blend(0.012, top, np.maximum(lids - 0.143, opening))
    top = carve(0.012, top, ball(Q, (0.088, -0.605, 0.0), (0.02, 0.035, 0.018)))
    lip = blend(0.01, limb(Q, (0, -0.6, -0.115), (0.115, -0.5, -0.125), 0.013, 0.013), limb(Q, (0.115, -0.5, -0.125), (0.19, -0.28, -0.15), 0.013, 0.016), limb(Q, (0.19, -0.28, -0.15), (0.265, -0.08, -0.095), 0.018, 0.01))
    return carve(0.012, top, lip)


def lipline(x):
    return np.interp(x, (0, 0.115, 0.19, 0.265), (-0.115, -0.125, -0.15, -0.095))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    broad, fine = clouded(place * 4, 9), clouded(place * 13, 2)
    near, edge = cracks(place * 12)
    color = mixed(MAUVE, PLUM, ease(-0.15, 0.12, z + (broad - 0.5) * 0.25))
    color = mixed(color, tint(NIGHT), ease(0.1, 0.32, z + 0.25 * y + (broad - 0.5) * 0.2) * 0.65)
    color = mixed(color, tint(NIGHT), ease(0.13, 0.03, edge) * (0.25 + 0.5 * ease(-0.42, -0.1, y)))
    color = mixed(color, tint(SATIN), ease(0.32, 0.08, near) * ease(-0.1, 0.7, normal[:, 2]) * 0.55)
    color = mixed(color, tint('#4a55a8'), ease(0.5, 0.7, clouded(place * 5, 12)) * ease(-0.05, 0.15, z) * 0.45)
    crown = ease(0.09, 0.055, x + 0.12 * (fine - 0.5) - 0.12 * ease(-0.4, 0.1, y)) * ease(0.02, 0.1, z)
    color = mixed(color, tint(CORAL), crown * 0.5)
    color = mixed(color, tint(NIGHT), ease(0.022, 0.01, x) * ease(0.02, 0.1, z) * 0.7)
    color = mixed(color, tint('#d98fc4'), ease(-0.3, -0.5, y) * ease(-0.12, 0.05, z) * 0.5)
    stroke = fuzz(np.stack([y * 7, z * 34, x * 20], 1), 14)
    color = mixed(color, tint('#3f1a4c'), ease(0.42, 0.25, stroke) * ease(-0.1, -0.3, y) * 0.6)
    color = mixed(color, tint('#f7cfe6'), ease(0.66, 0.82, stroke) * ease(-0.05, -0.3, y) * 0.6)
    freckle, _ = cracks(place * 17, 5)
    color = mixed(color, tint('#ffd9a8'), ease(0.2, 0.13, freckle) * ease(-0.42, -0.34, y) * ease(-0.16, -0.24, y) * ease(0.03, 0.0, z) * 0.75)
    below = lipline(x) - z
    under = mixed(mixed(LEAF, CREAM, 0.3 + 0.8 * broad), tint(MOSS), ease(0.6, 0.9, fine) * 0.5 + ease(0.12, 0.25, x) * 0.4)
    color = mixed(color, under, ease(-0.005, 0.02, below + 0.03 * (fine - 0.5)) * ease(0.32, 0.1, y))
    away = np.linalg.norm(np.stack([x, y, z], 1) - EYE, axis=1)
    rim = ease(0.195, 0.145, away)
    color = mixed(color, tint(NIGHT), rim * 0.75)
    stripe = ease(0.028, 0.012, np.abs(z + 0.1 - 0.25 * (y + 0.1))) * ease(-0.3, -0.18, y) * ease(0.2, 0.05, y) * ease(0.16, 0.2, x)
    color = mixed(color, tint(COPPER), stripe * 0.9)
    lid = ease(0.162, 0.15, away)
    color = mixed(color, mixed(PLUM, '#c47fb4', ease(0.4, 0.7, fuzz(np.stack([y * 40, z * 9], 1), 3))), lid * ease(0.1, 0.13, z) * 0.85)
    color = mixed(color, tint('#3a0d20'), ease(0.02, 0.008, np.abs(below)) * ease(0.29, 0.25, x) * ease(-0.02, -0.08, y))
    hollow = ease(0.036, 0.02, np.linalg.norm((np.stack([x, y, z], 1) - (0.088, -0.6, 0.0)) * (1, 0.6, 1.1), axis=1))
    color = mixed(color, tint('#2a0716'), hollow)
    return color * (0.86 + 0.28 * fine)[:, None]


def gaze(place, normal):
    way = unit(np.stack([np.abs(place[:, 0]), place[:, 1], place[:, 2]], 1) - EYE)
    side = unit(np.cross(GAZE, (0, 0, 1.0)))
    up = np.cross(side, GAZE)
    a, b, ahead = way @ side, way @ up, way @ GAZE
    ring = np.where(ahead > 0, np.hypot(a, b), 1.5)
    turn = np.arctan2(b, a)
    rays = fuzz(np.stack([np.cos(turn) * 13, np.sin(turn) * 13, ring * 2], 1), 4)
    color = mixed('#ffb83a', '#e8641c', ease(0.25, 0.72, ring + 0.45 * (rays - 0.5)))
    color = mixed(color, tint('#ffe2a0'), ease(0.15, -0.5, b) * ease(0.72, 0.55, ring) * ease(0.35, 0.65, rays) * 0.75)
    color = mixed(color, tint('#8e1f3c'), ease(0.62, 0.78, ring + 0.15 * (rays - 0.5)))
    color = mixed(color, tint('#1d0618'), ease(0.78, 0.88, ring))
    color = mixed(color, tint('#7a2a4a'), ease(0.8, 0.55, ring) * ease(0.15, 0.6, b) * 0.45)
    color = mixed(color, tint('#1d0618'), ease(0.46, 0.41, np.hypot(a * 1.35, b * 0.85)))
    color = mixed(color, tint('#ffffff'), ease(0.21, 0.17, np.hypot(a - 0.22, b - 0.3)))
    return mixed(color, tint('#fff2d8'), ease(0.1, 0.07, np.hypot(a + 0.24, b + 0.28)) * 0.85)


def blade(root, way, out, length, front, rear, waist, blunt, dome, sweep, shape, thick):
    s, t = np.linspace(0, 1, shape[0])[:, None], np.linspace(-1, 1, shape[1])[None]
    way = unit(np.array(way, float))
    out = np.array(out, float)
    out = unit(out - way * (out @ way))
    side = np.cross(out, way)
    wide = (waist + (1 - waist) * ease(0, 0.6, s)) * np.sqrt(np.clip(1 - np.clip((s - blunt) / (1 - blunt), 0, 1) ** 2.2, 0.0025, 1))
    reach = wide * t * np.where(t < 0, front, rear)
    rise = dome * (1 - t**2) * wide + sweep * s**2
    rows = np.array(root, float) + way * (length * s)[..., None] + side * reach[..., None] + out * rise[..., None]
    s, t = (np.broadcast_to(v, shape).ravel() for v in (s, t))
    return rows, s, t, reach.ravel()


def sides(count, copies=2):
    return np.tile(np.repeat((1.0, 0.0), count), copies)


def lustre(color, s, t, fine):
    band = t + 0.4 - 0.42 * s
    color = mixed(color, tint('#4a55a8'), np.exp(-((band - 0.36) / 0.17) ** 2) * ease(0.05, 0.3, s) * 0.62)
    color = mixed(color, tint('#3f9a98'), np.exp(-((band - 0.62) / 0.1) ** 2) * ease(0.15, 0.4, s) * ease(1.0, 0.7, s) * 0.5)
    color = mixed(color, tint('#c2508c'), np.exp(-((band + 0.3) / 0.14) ** 2) * ease(0.05, 0.3, s) * 0.55)
    sweep = np.exp(-(band / 0.13) ** 2) * ease(0.04, 0.2, s) * ease(0.97, 0.7, s)
    color = mixed(color, tint(SATIN), sweep * ease(0.2, 0.62, fine) * 0.95)
    return mixed(color, tint('#fff3fb'), np.exp(-(band / 0.045) ** 2) * ease(0.1, 0.3, s) * ease(0.85, 0.6, s) * ease(0.35, 0.6, fine) * 0.8)


def husk(place, normal, s, t, outer):
    line = (t * 4.5) % 1
    groove = np.abs(line - 0.5) * 2
    broad = clouded(np.stack([s * 4, t * 1.3], 1), 6)
    fine = fuzz(np.stack([s * 5, t * 26], 1), 8)
    dots = clouded(np.stack([s * 40, t * 14], 1), 31)
    shell = mixed(MAUVE, PLUM, ease(-0.1, 0.45, s + 0.5 * (broad - 0.5)))
    shell = mixed(shell, tint(NIGHT), ease(0.35, 1.0, s + 0.6 * (broad - 0.5)) * 0.8)
    shell = mixed(shell, tint(CORAL), ease(0.3, 0.02, s + 0.3 * (fine - 0.5)) * 0.6)
    shell = lustre(shell, s, t, fine)
    shell = mixed(shell, tint('#170819'), ease(0.24, 0.06, groove) * 0.8)
    shell = mixed(shell, tint(SATIN), ease(0.24, 0.32, groove) * ease(0.46, 0.34, groove) * (line > 0.5) * 0.45)
    pits = np.hypot((s * 26 + 0.5 * (np.floor(t * 4.5) % 2)) % 1 - 0.5, (groove - 0.62) * 0.9)
    shell = mixed(shell, tint('#1d0a20'), ease(0.27, 0.16, pits) * 0.65)
    shell = mixed(shell, tint('#ffd9e8'), ease(0.8, 0.88, dots) * 0.5)
    rim = np.maximum(ease(0.87, 0.92, np.abs(t)), ease(0.955, 0.975, s))
    shell = mixed(shell, mixed('#a65f3c', IVORY, ease(0.3, 0.75, fuzz(np.stack([s * 30, t * 4], 1), 5))), rim * 0.92)
    shell = mixed(shell, tint(NIGHT), ease(0.83, 0.86, np.abs(t)) * ease(0.89, 0.86, np.abs(t)) * 0.8)
    veins = np.abs((t * 2.5 + 0.12 * np.sin(s * 9) + 0.25) % 1 - 0.5)
    branch = np.abs((s * 9 + np.abs(t) * 3) % 1 - 0.5)
    lining = mixed('#dc9a72', EMBER, ease(0.0, 0.9, s + 0.7 * (broad - 0.5)))
    lining = mixed(lining, tint('#4a1a3a'), ease(0.07, 0.02, veins) * 0.8 + ease(0.05, 0.015, branch) * 0.4 + ease(0.78, 1, np.abs(t)) * 0.5)
    lining = mixed(lining, tint(IVORY), ease(0.62, 0.8, fine) * 0.4 + ease(0.07, 0.1, veins) * ease(0.16, 0.11, veins) * 0.35)
    return mixed(lining, shell, ease(0.4, 0.6, outer))


def case():
    shape = (90, 46)
    rows, s, t, _ = blade((0.17, -0.06, 1.1), (0.66, 0.24, 0.72), (-0.35, -0.72, 0.6), 1.02, 0.25, 0.27, 0.62, 0.45, 0.14, -0.12, shape, 0.05)
    return pair(sheet(rows, 0.05)), husk, None, (np.tile(s, 4), np.tile(t, 4), sides(len(s))), 0.4


def veined(seed, length, front):
    def paint(place, normal, s, t, reach):
        fan = np.clip(t * 0.5 + 0.5, 0, 1) ** 0.85 * 5
        gap = np.abs(fan - np.round(fan))
        wide = np.interp(s, (0, 0.6, 1), (0.6, 1, 0.75))
        stem = gap * wide
        bend = 0.05 * (clouded(np.stack([s * 7, t * 4], 1), seed + 5) - 0.5)
        near, edge = cracks(np.stack([(s * length + bend) * 11, (reach - bend) * 12.5], 1), seed)
        small, thin = cracks(np.stack([(s * length + bend) * 25, (reach - bend) * 27], 1), seed + 9)
        broad = clouded(np.stack([s * 4, t * 2], 1), seed)
        brush = fuzz(np.stack([s * 6, fan * 11], 1), seed + 2)
        pale = mixed('#fbeef0', '#c3cdee', ease(0.2, 0.9, s + 0.7 * (broad - 0.5)))
        pale = mixed(pale, tint('#efaccb'), ease(0.5, 0.72, broad) * 0.75)
        pale = mixed(pale, tint('#a5d8d4'), ease(0.47, 0.25, broad) * ease(0.25, 0.55, s) * 0.75)
        pale = mixed(pale, tint('#9d92d6'), np.exp(-((s + 0.25 * t - 0.82) / 0.09) ** 2) * 0.45)
        pale = mixed(pale, tint('#ffffff'), ease(0.42, 0.1, near) * ease(0.35, 0.65, brush) * 0.85)
        pale = mixed(pale, tint('#8b78b4'), ease(0.25, 0.1, edge) * 0.3)
        pale = mixed(pale, tint('#9a7fb8'), ease(0.09, 0.03, thin) * ease(0.45, 0.7, s) * 0.35)
        pale = mixed(pale, tint('#74427f'), ease(0.075, 0.03, edge) * 0.8)
        pale = mixed(pale, tint('#a8598f'), ease(0.42, 0.0, s + 0.25 * (brush - 0.5)) * 0.75)
        pale = mixed(pale, tint('#ffffff'), ease(0.11, 0.085, stem) * ease(0.04, 0.07, stem) * 0.6)
        pale = mixed(pale, tint('#4b1d55'), ease(0.062, 0.035, stem) * 0.92)
        lead = np.maximum(ease(-0.88, -0.93, t), np.maximum(ease(0.95, 0.975, t) * 0.8, ease(0.975, 0.988, s)))
        pale = mixed(pale, mixed('#4b1d55', '#8a4a86', brush), lead * 0.92)
        spot = np.hypot((s - 0.8) * length * 0.45, reach + front * 0.66)
        return mixed(pale, mixed('#8a3f58', COPPER, brush), ease(0.045, 0.036, spot) * 0.85)
    return paint


def wing(root, way, out, length, front, rear, sweep, seed):
    shape = (110, 64)
    rows, s, t, reach = blade(root, way, out, length, front, rear, 0.3, 0.52, 0.05, sweep, shape, 0.036)
    fan = (t * 0.5 + 0.5) ** 0.85 * 5
    lift = (0.012 * np.cos(fan * np.pi) * ease(0.1, 0.5, s)).reshape(*shape, 1)
    rows = rows + unit(np.cross(np.gradient(rows, axis=0), np.gradient(rows, axis=1))) * lift
    return pair(sheet(rows, 0.036)), veined(seed, length, front), None, tuple(np.tile(v, 4) for v in (s, t, reach)), 0.35


def crossed(place, normal, s, t):
    broad, fine = clouded(place * 4, 5), clouded(place * 16, 6)
    brush = fuzz(np.stack([t * 24, s * 3], 1), 9)
    color = mixed(CORAL, '#d9825f', ease(0.4, 0.75, broad) * 0.75)
    color = mixed(color, tint(EMBER), ease(0.55, 0.25, broad) * 0.6 + ease(0.55, 0.0, s) * 0.45)
    color = mixed(color, tint('#ffd3bd'), ease(0.55, 0.8, brush) * ease(0.1, 0.35, s) * ease(0.95, 0.6, s) * 0.7)
    cross = np.maximum(ease(0.2, 0.16, np.abs(t) + 0.1 * (fine - 0.5) + 0.1 * np.cos(s * 6)), ease(0.1, 0.07, np.abs(s - 0.52) + 0.08 * (fine - 0.5)) * ease(0.62, 0.52, np.abs(t)))
    color = mixed(color, mixed(NIGHT, PLUM, ease(0.4, 0.8, brush)), cross * 0.95)
    rim = np.maximum(ease(0.88, 0.92, np.abs(t)), np.maximum(ease(0.9, 0.94, s), ease(0.06, 0.03, s)))
    color = mixed(color, mixed(PLUM, NIGHT, fine), rim * 0.95)
    return mixed(color, tint(SATIN), ease(0.93, 0.96, s) * ease(0.4, 0.7, brush) * 0.7)


def shield():
    shape = (44, 60)
    u, turn = np.meshgrid(np.linspace(0.13, 0.4, shape[0]), np.linspace(-1.35, 1.35, shape[1]), indexing='ij')
    s, t = (u - 0.13) / 0.27, turn / 1.35
    u = 0.265 + (u - 0.265) * np.sqrt(np.clip(1 - 0.75 * np.abs(t) ** 3, 0.05, 1))
    lift = 0.035 + 0.035 * np.sin(np.pi * np.clip(s, 0, 1)) * (1 - t**2) + 0.05 * ease(0.8, 1.0, s) + 0.02 * ease(0.85, 1, np.abs(t))
    rows = BODY.at(u, -np.pi / 2 + turn, 0.0) + BODY.out(u, -np.pi / 2 + turn) * lift.ravel()[:, None]
    return sheet(rows.reshape(*shape, 3), 0.05), crossed, None, (np.tile(s.ravel(), 2), np.tile(t.ravel(), 2)), 0.6


def threads(spot, seed, thin):
    return ease(thin, thin * 0.3, np.abs(clouded(spot, seed) - 0.5))


def radiance(heart):
    steps = (0, 0.12, 0.3, 0.66, 0.86, 1)
    colors = np.array([tint(c) for c in ('#76681a', '#9db81c', '#b9ee20', '#d6fa32', '#f0ff66', '#faffa4')])
    return np.stack([np.interp(heart, steps, colors[:, k]) for k in range(3)], 1)


def paper(place, normal):
    along, turn, _ = LAMP.where(place)
    around = np.stack([np.cos(turn), np.sin(turn), along * 2], 1)
    cloud = clouded(around * 1.3, 3)
    heart = ease(0.04, 0.48, along + 0.05 * (cloud - 0.5)) * ease(1.0, 0.56, along + 0.05 * (cloud - 0.5))
    line = np.abs((turn / TAU * 6 + 0.16 * np.sin(along * 9 + 2 * np.cos(turn)) + 0.3 * (cloud - 0.5)) % 1 - 0.5)
    inner = np.exp(-(line / 0.055) ** 2) * ease(0.05, 0.25, along) * ease(0.95, 0.7, along)
    return mixed(radiance(heart * 0.92 + 0.08 * cloud), tint('#fbffb8'), inner * 0.6)


def lantern():
    return voxels(lambda P: LAMP.field(P), (-0.48, 0.45, 1.36), (0.48, 1.6, 2.5), 0.013), paper, None, (), 0


def petal(place, normal, s, t):
    cloud, brush = clouded(place * 7, 4), fuzz(np.stack([t * 9, s * 4], 1), 7)
    color = mixed(mixed(MAUVE, PLUM, ease(0.0, 0.4, s)), tint(NIGHT), ease(0.3, 0.7, cloud) * 0.75)
    color = mixed(color, tint('#4a55a8'), np.exp(-((t - 0.3) / 0.16) ** 2) * 0.5)
    color = mixed(color, tint(SATIN), np.exp(-((t + 0.2) / 0.16) ** 2) * ease(0.05, 0.3, s) * ease(0.35, 0.65, brush) * 0.85)
    color = mixed(color, tint(NIGHT), ease(0.05, 0.02, np.abs(t)) * 0.7)
    color = mixed(color, mixed('#a65f3c', IVORY, ease(0.3, 0.8, brush)), np.maximum(ease(0.78, 0.86, np.abs(t)) * 0.85, ease(0.72, 1.0, s)))
    along, turn, _ = LAMP.where(place)
    inward = ease(0.2, -0.5, (normal * LAMP.out(along, turn)).sum(1))
    color = mixed(color, tint('#b3b84a'), inward * (0.2 + 0.3 * ease(0.1, 0.7, s)))
    return mixed(color, tint('#c2b44e'), ease(0.8, 0.98, np.abs(t)) * 0.2 * (1 - inward))


def sepals():
    parts = []
    for k in range(6):
        middle, reach = k / 6 * TAU + 0.26, 0.6 if k % 2 else 0.5
        s, t = np.meshgrid(np.linspace(0, 1, 30), np.linspace(-1, 1, 11), indexing='ij')
        spread = 0.5 * np.clip(1 - s, 0, 1) ** 0.7 + 0.03
        rows = LAMP.at(0.02 + s * reach, middle + t * spread, (0.03 + 0.05 * s**6).ravel())
        parts.append(sheet(rows.reshape(30, 11, 3), 0.045))
    return together(*parts), petal, None, (np.tile(s.ravel(), 12), np.tile(t.ravel(), 12)), 0.5


def bead(drop, place):
    along, turn, _ = drop.where(np.stack([np.abs(place[:, 0]), place[:, 1], place[:, 2]], 1))
    color = radiance(ease(0.08, 0.45, along) * ease(1.1, 0.5, along))
    return mixed(color, mixed(NIGHT, PLUM, ease(0.0, 0.15, along)), ease(0.2, 0.12, along))


def jointed(place, normal, share):
    beat = np.abs(np.sin(share * np.pi * 8))
    brush = fuzz(place * (50, 50, 14), 6)
    color = mixed(mixed(MAUVE, PLUM, ease(0, 0.4, share)), tint(NIGHT), ease(0.3, 1, share) * 0.6 + ease(0.6, 0.3, brush) * 0.35)
    color = mixed(color, tint(SATIN), ease(0.5, 0.95, normal[:, 2]) * ease(0.45, 0.75, beat) * ease(0.3, 0.6, brush) * 0.75)
    color = mixed(color, mixed('#a65f3c', IVORY, brush), ease(0.3, 0.2, beat) * 0.9)
    return mixed(color, tint(NIGHT), ease(0.28, 0.34, beat) * ease(0.44, 0.36, beat) * 0.8)


def keen(root, middle, end):
    def paint(place, normal, share, turn):
        line = fuzz(np.stack([turn * 9, share * 3, place[:, 0] * 8], 1), 5)
        color = mixed(mixed(root, middle, ease(0, 0.4, share)), tint(end), ease(0.35, 0.85, share + 0.3 * (line - 0.5)))
        return mixed(color, tint(root), ease(0.35, 0.2, line) * ease(0.9, 0.3, share) * 0.45)
    return paint


def horned(place, normal):
    spot = HEAD.local(place)
    reach = spot[:, 1] + 0.5 * spot[:, 2]
    rings = 0.5 + 0.5 * np.sin(spot[:, 1] * 75 + 8 * spot[:, 2] + 2 * (fuzz(spot * 9, 2) - 0.5))
    line = fuzz(spot * (60, 9, 60), 5)
    color = mixed(EMBER, HORN, ease(0.14, 0.34, reach - 0.05 + 0.15 * (line - 0.5)))
    color = mixed(color, tint(IVORY), ease(0.45, 0.85, reach + 0.2 * (line - 0.5)))
    color = mixed(color, tint('#4a1a2a'), ease(0.22, 0.05, rings) * 0.75)
    color = mixed(color, tint('#fff3d6'), ease(0.25, 0.4, rings) * ease(0.6, 0.45, rings) * ease(0.4, 0.7, line) * 0.6)
    return mixed(color, tint('#7a3428'), ease(0.35, 0.2, line) * 0.4)


def build():
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-0.85, -1.0, -0.02), (0.85, 1.75, 1.85), 0.0145), hide, relief, wear=0.7)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.42, -0.75, -0.4), (0.42, 0.45, 0.42), 0.0105)), lambda place, normal: face(HEAD.local(place), normal @ HEAD.turn))
    eye = pair(voxels(lambda P: ball(P, EYE, 0.131), EYE - 0.16, EYE + 0.16, 0.0065))
    dragon.add('eyes', HEAD.moved(eye), lambda place, normal: gaze(HEAD.local(place), normal), wear=0)

    for name, made in (('cases', case()), ('shield', shield()), ('lantern', lantern()), ('sepals', sepals()),
        ('upper wings', wing((0.16, 0.14, 1.08), (0.92, 0.22, 0.34), (-0.2, -0.45, 0.88), 1.42, 0.24, 0.46, 0.1, 3)),
        ('lower wings', wing((0.18, 0.32, 1.02), (0.8, 0.6, -0.04), (-0.1, -0.5, 0.85), 1.15, 0.24, 0.4, 0.0, 11))):
        dragon.add(name, *made)

    horns = pair(together(
        skin(Tube([(0.13, 0.08, 0.2, 0.075), (0.2, 0.26, 0.31, 0.065), (0.27, 0.44, 0.38, 0.048), (0.29, 0.6, 0.5, 0.03), (0.27, 0.68, 0.62, 0.012)], 40), 16),
        skin(Tube([(0.27, 0.12, -0.12, 0.05), (0.35, 0.24, -0.14, 0.036), (0.41, 0.36, -0.1, 0.013)], 16), 10),
        skin(Tube([(0.27, 0.06, 0.18, 0.045), (0.34, 0.18, 0.21, 0.034), (0.38, 0.3, 0.27, 0.012)], 16), 10)))
    dragon.add('horns', HEAD.moved(horns), horned)

    stalk = Tube([(0.09, -0.06, 0.2, 0.085), (0.13, -0.09, 0.32, 0.062), (0.21, -0.12, 0.5, 0.048), (0.33, -0.17, 0.67, 0.042), (0.49, -0.27, 0.77, 0.04), (0.6, -0.355, 0.76, 0.045)], 90)
    knots = skin(stalk, 14)
    share = np.concatenate([np.linspace(0, 1, 90).repeat(14), [0, 1]])
    dragon.add('antennae', HEAD.moved(pair(knots)), jointed, None, (np.tile(share, 2),), 0.6)
    drop = Tube([(0.585, -0.345, 0.75, 0.045), (0.635, -0.385, 0.765, 0.078), (0.67, -0.41, 0.81, 0.088), (0.69, -0.425, 0.87, 0.055), (0.7, -0.43, 0.935, 0.014)], 40)
    dragon.add('bulbs', HEAD.moved(pair(voxels(lambda P: drop.field(P), (0.48, -0.56, 0.6), (0.82, -0.22, 1.0), 0.008))), lambda place, normal: bead(drop, HEAD.local(place)), wear=0)

    fangs = pair(locks([(0.085, -0.535, -0.1), (0.135, -0.43, -0.115), (0.165, -0.34, -0.125)], [(0.05, -0.12, -1), (0.1, -0.05, -1), (0.1, 0, -1)], (0.1, 0.05, 0.045), (0.024, 0.018, 0.016), 0, 0, 1))
    which, share = strands(6)
    dragon.add('fangs', HEAD.moved(fangs), keen('#c99a72', '#fff3df', '#ffffff'), None, (share, fibres(6)), 0.4)

    u = np.linspace(0.03, 0.14, 4)
    crest = locks(BODY.at(u, -np.pi / 2, -0.04), BODY.out(u, -np.pi / 2) + BODY.ahead(u) * 0.9, (0.2, 0.22, 0.22, 0.18), 0.055, 0.1, 0, 0.6)
    which, share = strands(4)
    dragon.add('crest', crest, keen(EMBER, HORN, IVORY), None, (share, fibres(4)))

    tip = skin(Tube([(0, 0.925, 2.2, 0.15), (0, 0.89, 2.28, 0.1), (0, 0.85, 2.35, 0.06), (0, 0.79, 2.41, 0.015)], 24), 16)
    dragon.add('tip', tip, lambda place, normal: mixed(mixed(NIGHT, PLUM, clouded(place * 9)), tint(COPPER), ease(2.3, 2.38, place[:, 2])))

    feet = [((0.44 + x, -0.6, 0.065), (dx, -1, -0.32)) for x, dx in ((-0.1, -0.35), (0.0, 0), (0.12, 0.35))] + [((0.57 + x, 0.0, 0.065), (dx, -1, -0.32)) for x, dx in ((-0.1, -0.35), (0.01, 0), (0.13, 0.35))]
    roots, ways = (np.array(v) for v in zip(*feet))
    claws = pair(locks(roots, ways, 0.15, 0.038, 0.0, 0, 0.9))
    which, share = strands(12)
    dragon.add('claws', claws, keen('#5a1f2a', HORN, IVORY), None, (share, fibres(12)))
    return dragon
