import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, sheet, shingles, skin, spline, strands, tint, together, unit, voxels

PITCH, PLUM, DUSK = '#21181d', '#47313a', '#74545c'
BRONZE, GILT = '#97704a', '#c4a272'
STRAW, HUSK = '#c0a97c', '#7d6a4b'
SMOKE, AMBER, HONEY = '#3f2b20', '#95683a', '#c79a5c'
BARK, HORN, IVORY = '#241a17', '#64503d', '#a8926f'
LIGHT, PALE = '#cdf23c', '#e6f77c'
HEAD = Frame((0, -0.98, 1.99), pitch=0.36, size=0.93)

BODY = Tube([
    (0, -0.94, 1.97, 0.085), (0, -0.81, 1.97, 0.112), (0, -0.68, 1.86, 0.122), (0, -0.59, 1.67, 0.138), (0, -0.55, 1.45, 0.18), (0, -0.48, 1.22, 0.265), (0, -0.27, 1.09, 0.285),
    (0, 0.02, 1.11, 0.205), (0, 0.28, 1.12, 0.17), (0, 0.52, 1.07, 0.185), (0.0, 0.78, 0.96, 0.17), (0.03, 1.04, 0.84, 0.152), (0.1, 1.31, 0.75, 0.128),
    (0.22, 1.57, 0.74, 0.104), (0.36, 1.79, 0.83, 0.084), (0.47, 1.92, 1.0, 0.068), (0.52, 1.96, 1.2, 0.056),
], 280)
LAMP = Tube([(0.51, 1.955, 1.14, 0.05), (0.525, 1.96, 1.26, 0.088), (0.52, 1.93, 1.4, 0.122), (0.5, 1.87, 1.56, 0.118), (0.465, 1.79, 1.72, 0.078), (0.43, 1.72, 1.86, 0.03), (0.41, 1.69, 1.93, 0.006)], 80)
SCALES = shingles(BODY, 0.075, 1.4)
BACK = -np.pi / 2
FORE = ((1, -0.7), (-1, -0.5))
HIND = ((1, 0.36), (-1, 0.55))
OUT = 0.27
RIBS = 0.09
WAIST = 0.565


def bands(first, last, pace, gap):
    made, u = [], first
    while u < last:
        r = BODY._read(BODY.radius, np.array([u]))[0]
        made.append((u, pace * r / BODY.length, r))
        u += made[-1][1] + gap / BODY.length
    return made


NECK = bands(0.035, WAIST - 0.03, 0.72, -0.018)
RINGS = bands(WAIST, 0.94, 1.12, 0.066)
SEAMS = np.array([u + span + 0.028 / BODY.length for u, span, _ in RINGS])


def toes(side, y):
    return [np.array((side * (OUT + shift), y - reach, 0.034)) for shift, reach in ((-0.1, 0.17), (0.0, 0.225), (0.1, 0.17))]


def paw(P, side, y):
    base = (side * OUT, y, 0.08)
    knuckles = [(side * (OUT + shift), y - reach, 0.066) for shift, reach in ((-0.066, 0.075), (0.0, 0.1), (0.066, 0.075))]
    return blend(0.022, ball(P, base, (0.082, 0.1, 0.066)), *(limb(P, base, knob, 0.046, 0.04) for knob in knuckles), *(limb(P, knob, tip, 0.04, 0.026) for knob, tip in zip(knuckles, toes(side, y))), limb(P, base, (side * OUT, y + 0.15, 0.04), 0.045, 0.022))


def joints(kind, side, y):
    if kind == 'fore':
        return (side * 0.19, -0.42, 1.14), (side * 0.29, y + 0.33, 0.78), (side * OUT, y + 0.08, 0.21)
    return (side * 0.18, 0.5, 1.0), (side * 0.29, y - 0.16, 0.7), (side * OUT, y + 0.2, 0.38)


def legs(P):
    parts = []
    for side, y in FORE:
        hip, elbow, wrist = joints('fore', side, y)
        parts.append(blend(0.05, ball(P, hip, (0.14, 0.19, 0.25)), limb(P, hip, elbow, 0.15, 0.1), limb(P, elbow, wrist, 0.112, 0.076), ball(P, (side * 0.29, y + 0.22, 0.64), (0.074, 0.08, 0.15)), limb(P, wrist, (side * OUT, y, 0.09), 0.068, 0.066), paw(P, side, y)))
    for side, y in HIND:
        hip, knee, hock = joints('hind', side, y)
        parts.append(blend(0.05, ball(P, hip, (0.15, 0.24, 0.25)), limb(P, hip, knee, 0.175, 0.105), limb(P, knee, hock, 0.11, 0.064), ball(P, (side * 0.285, y - 0.02, 0.59), (0.07, 0.09, 0.13)), limb(P, hock, (side * OUT, y + 0.02, 0.09), 0.066, 0.063), paw(P, side, y)))
    return blend(0.035, *parts)


def flesh(P):
    return blend(0.055, BODY.field(P), legs(P))


def bellyof(place):
    along, turn, away = BODY.where(place)
    limbs = ease(0.03, 0.1, away - BODY._read(BODY.radius, along))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(along, (0, 0.12, 0.3, 0.45, 0.75, 1), (0.95, 0.85, 0.75, 0.85, 1.0, 1.0))
    return along, front, ease(wide + 0.05, wide - 0.02, front) * (1 - limbs), limbs


def ribs(along, front):
    row = along * BODY.length / RIBS + 0.4 * front
    return np.floor(row), row - np.floor(row)


def seamed(along, wide):
    away = np.abs(along[:, None] - SEAMS[None]).min(1) * BODY.length
    return ease(wide + 0.008, wide - 0.004, away)


def relief(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, _ = SCALES(place)
    step = ribs(along, front)[1]
    near, rim = cracks(place * (17, 17, 11), 2)
    calm = 1 - seamed(along, 0.05)
    return calm * (0.014 * height * (1 - belly) * (1 - limbs) + belly * 0.02 * ease(0, 0.85, step) * ease(1, 0.95, step)) + limbs * 0.007 * ease(0.02, 0.2, rim) * ease(0.1, 0.25, place[:, 2])


def hide(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, seed = SCALES(place)
    spots = clouded(place * 2.4, 3)
    color = mixed(PITCH, PLUM, ease(0.0, 0.7, 0.5 + 0.35 * normal[:, 2] + (spots - 0.5) * 0.7))
    color = mixed(color, tint(DUSK), ease(0.45, 0.8, clouded(place * 3.1, 13)) * (0.35 + 0.2 * normal[:, 2]))
    color = color * (1 + 0.22 * (seed - 0.5) * (1 - limbs))[:, None]
    color = mixed(color, color * 0.45, ease(0.66, 0.42, height) * (1 - limbs) * 0.8)
    color = mixed(color, tint(BRONZE), ease(0.8, 0.98, height) * (1 - limbs) * 0.4)
    near, rim = cracks(place * (17, 17, 11), 2)
    color = mixed(color, color * 0.5, ease(0.12, 0.02, rim) * limbs * 0.5)
    color = mixed(color, tint(BRONZE), ease(0.22, 0.5, rim) * limbs * 0.2)
    color = mixed(color, tint(PITCH), ease(0.34, 0.08, place[:, 2]) * limbs * 0.5)
    row, step = ribs(along, front)
    under = mixed(HUSK, STRAW, 0.3 + 0.5 * step + 0.7 * (spots - 0.5))
    under = mixed(under, under * 0.42, ease(0.14, 0.02, step) * 0.85)
    under = mixed(under, tint(DUSK), ease(0.55, 1.0, front) * 0.45)
    color = mixed(mixed(color, under, belly), tint('#6f8420'), seamed(along, 0.022) * (1 - limbs) * 0.8)
    return mixed(color, lit(place, normal), seamed(along, 0.013) * (1 - limbs))


def traited(dice, count, rows, columns, lengths):
    one = rows * columns
    which = np.arange(count).repeat(one * 2)
    t, x = np.linspace(0, 1, rows), np.linspace(-1, 1, columns)
    return np.tile(t.repeat(columns), count * 2), np.tile(x, count * 2 * rows), dice.random(count)[which], np.asarray(lengths, float)[which], np.tile(np.repeat([1.0, 0.0], one), count)


def shells(dice, roots, ways, tops, lengths, widths, point=0.45, arch=0.35, sweep=0.0, bow=0.0, thick=0.042, high=11, wide=9):
    roots, ways, tops = (np.asarray(v, float) for v in (roots, ways, tops))
    count = len(roots)
    lengths, widths, point, arch, sweep, bow = (np.broadcast_to(np.asarray(v, float), (count,)) for v in (lengths, widths, point, arch, sweep, bow))
    t, x = np.linspace(0, 1, high)[:, None], np.linspace(-1, 1, wide)
    made = []
    for root, way, top, long, half, sharp, dome, hook, rise in zip(roots, unit(ways), tops, lengths, widths, point, arch, sweep, bow):
        side = unit(np.cross(way, top))
        up = np.cross(side, way)
        far = t * (1 - sharp * np.abs(x) ** 1.2)
        broad = (0.62 + 0.38 * ease(0, 0.4, t)) * (1 - 0.4 * sharp * ease(0.4, 1, t))
        lift = 0.1 * half * (1 - np.abs(x)) - dome * half * x**2 + rise * long * 4 * t * (1 - t)
        made.append(sheet(root + way * (far * long)[..., None] - side * (broad * x * half + hook * long * far**2)[..., None] + up * lift[..., None], thick))
    return together(*made), traited(dice, count, high, wide, lengths)


def tent(x, middle, half):
    return np.clip(1 - np.abs(x - middle) / half, 0, 1)


def girdles(dice, rows, spread, lift, thorn, high=9, wide=23):
    made = []
    t, s = np.linspace(0, 1, high)[:, None], np.linspace(-1, 1, wide)
    for u, span, r in rows:
        reach = 1 + 0.8 * tent(s, 0, 0.26) + 0.4 * tent(np.abs(s), 0.62, 0.26) - 0.1
        start = 0.45 * np.abs(s) ** 2.5
        along = u + span * (start + (reach - start) * t)
        turn = np.broadcast_to(BACK - s * spread, along.shape)
        ridge = thorn * tent(s, 0, 0.26) * t**1.6
        out = lift * r * t**0.8 * (1 - 0.6 * s**4) + ridge + 0.004
        made.append(sheet(BODY.at(along, turn, out.ravel()).reshape(high, wide, 3), 0.034))
    return together(*made), traited(dice, len(made), high, wide, [span * BODY.length for _, span, _ in rows])


def chitin(glow=0.0):
    def paint(place, normal, along, across, shade, long, above):
        side = np.abs(across)
        spots, fine = clouded(place * 3.6, 7), clouded(place * 13, 11)
        grain = fuzz(np.stack([across * 16 + shade * 31, along * 1.4, shade * 40], 1), 8)
        color = mixed(PITCH, PLUM, 0.15 + 0.75 * along + 0.8 * (spots - 0.5) + 0.35 * (shade - 0.5))
        color = mixed(color, tint(DUSK), ease(0.3, 0.9, along + 0.6 * (spots - 0.5)) * (0.35 + 0.3 * normal[:, 2]))
        sheen = ease(0.5, 0.05, np.abs(across - 0.28 + 0.2 * (spots - 0.5))) * ease(0.1, 0.45, along) * ease(1.05, 0.7, along)
        color = mixed(color, tint(BRONZE), np.clip(sheen * (0.6 + 0.35 * (spots - 0.5)) + glow, 0, 1) * 0.62)
        color = mixed(color, color * 0.6, ease(0.42, 0.3, grain) * 0.35)
        color = mixed(color, color * 0.4, ease(0.28, 0.02, along) * 0.75)
        rim = np.maximum(side, along * 0.96)
        color = mixed(color, tint(BRONZE), ease(0.72, 0.95, rim) * ease(0.15, 0.45, along) * 0.5)
        color = mixed(color, tint(GILT), ease(0.87, 0.97, rim) * ease(0.15, 0.4, along) * (0.55 + 0.45 * ease(0.4, 0.65, fine)))
        return mixed(mixed(PITCH, SMOKE, fine), color, above)
    return paint


def pane(line, top, width, high=34, wide=17, thick=0.034):
    line = spline(line, high)
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, np.asarray(top, float)))
    up = np.cross(side, way)
    t, x = np.linspace(0, 1, high)[:, None], np.linspace(-1, 1, wide)
    full = (0.2 + 0.8 * ease(0, 0.55, t)) * np.clip(1 - np.clip((t - 0.45) / 0.55, 0, 1) ** 1.35, 0.02, 1)
    lead, trail = 0.3 * full, full * (1 + 0.2 * (t * 7 % 1) ** 2 * ease(0.1, 0.3, t) * ease(1, 0.9, t))
    chord = np.where(x < 0, x * trail, x * lead) * width
    fold = 0.011 * np.cos(np.arange(wide) * np.pi / 2) * ease(1, 0.8, t) - 0.22 * width * full * np.clip(-x, 0, 1) ** 2
    edge = Tube(np.concatenate([line + side * (lead * width)[:, :1], np.interp(np.linspace(0, 1, high), (0, 0.3, 1), (0.042, 0.026, 0.008))[:, None]], 1), 44)
    return sheet(line[:, None] + side[:, None] * chord[..., None] + up[:, None] * fold[..., None], thick), skin(edge, 8)


def membrane(place, normal, along, across, shade, long, above):
    side = np.abs(across)
    spots, fine = clouded(place * 2.6, 7), clouded(place * 9, 31)
    color = mixed(SMOKE, AMBER, 0.1 + 0.9 * along + 0.8 * (spots - 0.5))
    color = mixed(color, tint(HONEY), ease(0.35, 0.9, along - 0.3 * across + 0.7 * (spots - 0.5)) * 0.55)
    color = mixed(color, tint(SMOKE), ease(0.86, 1.0, along) * 0.6)
    near, rim = cracks(np.stack([along * long * 9 + shade * 7, across * 3.2 * ease(-0.2, 0.5, along), shade * 5], 1), 6)
    color = mixed(color, tint(PITCH), ease(0.11, 0.03, rim) * 0.75)
    color = mixed(color, tint(HONEY), ease(0.3, 0.6, rim) * 0.2 * fine)
    ray = np.abs(across * 4 - np.round(across * 4)) / 4
    color = mixed(color, tint(PITCH), ease(0.05, 0.02, ray) * ease(1.0, 0.7, along) * 0.8)
    return mixed(color, tint(SMOKE), ease(0.88, 0.97, side) * 0.7)


def vein(place, normal):
    return mixed(mixed(PITCH, PLUM, clouded(place * 6, 2)), tint(BRONZE), ease(0.45, 0.8, fuzz(place * (30, 6, 12), 5)) * 0.6)


def casing(line, top, width, high=40, wide=13):
    line = spline(line, high)
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, np.asarray(top, float)))
    up = np.cross(side, way)
    t, x = np.linspace(0, 1, high)[:, None], np.linspace(-1, 1, wide)
    full = (0.42 + 0.58 * ease(0, 0.3, t)) * np.maximum(1 - np.clip((t - 0.3) / 0.7, 0, 1) ** 1.05, 0.01)
    barb = 1 + 0.3 * (t * 6 % 1) ** 2.5 * ease(0.3, 0.45, t) * ease(1, 0.97, t) * (x < -0.95)
    lift = width * full * (0.3 - 0.75 * x**2) + 0.05 * width * full * np.cos(x * np.pi * 4)
    return sheet(line[:, None] - side[:, None] * (x * barb * full * width)[..., None] + up[:, None] * lift[..., None], 0.05)


def elytron(place, normal, along, across, shade, long, above):
    side = np.abs(across)
    spots, fine = clouded(place * 3, 7), clouded(place * 13, 11)
    groove = np.abs((across * 3.5 + 0.5) % 1 - 0.5) * 2
    color = mixed(PITCH, PLUM, 0.35 + 0.5 * along + 0.9 * (spots - 0.5))
    color = mixed(color, tint(DUSK), ease(0.35, 0.8, spots + 0.2 * normal[:, 2]) * 0.5)
    sheen = ease(0.55, 0.05, np.abs(across - 0.15 + 0.3 * (spots - 0.5))) * ease(0.05, 0.4, along)
    color = mixed(color, tint(BRONZE), sheen * (0.25 + 0.3 * fine))
    color = mixed(color, tint(GILT), ease(0.7, 1.0, along + 0.3 * (fine - 0.5)) * 0.35)
    color = mixed(color, color * 0.4, ease(0.75, 0.97, groove) * ease(1, 0.85, along) * 0.75)
    color = mixed(color, tint(GILT), ease(0.88, 0.97, side) * (0.35 + 0.5 * ease(0.4, 0.65, fine)))
    below = mixed(SMOKE, AMBER, 0.2 + 0.5 * along + 0.7 * (spots - 0.5))
    return mixed(below, color, above)


def lit(place, normal):
    return mixed(LIGHT, PALE, clouded(place * 8, 5))


def lips(y):
    return -0.085 + 0.012 * np.sin((y + 0.1) * 15) - 0.03 * ease(-0.36, -0.46, y)


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.035), (0.142, 0.23, 0.125)),
        limb(Q, (0, -0.08, 0.02), (0, -0.36, -0.04), 0.112, 0.066),
        ball(Q, (0, -0.4, -0.045), (0.056, 0.085, 0.052)),
        ball(Q, (0.1, 0.06, -0.05), (0.07, 0.15, 0.085)))
    jaw = blend(0.03, limb(Q, (0.09, 0.08, -0.125), (0.028, -0.35, -0.128), 0.05, 0.03), limb(Q, (0, 0.06, -0.125), (0, -0.37, -0.128), 0.068, 0.032))
    head = blend(0.012, head, jaw)
    head = blend(0.02, head,
        limb(Q, (0.035, -0.34, 0.02), (0.13, -0.11, 0.105), 0.02, 0.04), limb(Q, (0.13, -0.11, 0.105), (0.215, 0.16, 0.17), 0.04, 0.008),
        limb(Q, (0.06, -0.28, -0.06), (0.14, 0.0, -0.05), 0.016, 0.034), limb(Q, (0.14, 0.02, -0.055), (0.235, 0.27, -0.02), 0.04, 0.008),
        limb(Q, (0.09, 0.1, -0.13), (0.145, 0.27, -0.19), 0.036, 0.008))
    head = carve(0.014, head, ball(Q, (0.147, -0.145, 0.032), (0.05, 0.075, 0.03)))
    head = carve(0.008, head, ball(Q, (0.045, -0.445, -0.022), (0.012, 0.028, 0.011)))
    return carve(0.007, head, np.maximum(np.abs(Q[2] - lips(Q[1])) - 0.004, np.maximum(Q[1] + 0.02, 0.05 - np.hypot(Q[0], np.minimum(Q[1] + 0.36, 0)))))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 6, 9)
    near, rim = cracks(place * (20, 14, 20), 4)
    color = mixed(PITCH, PLUM, 0.5 + 0.4 * normal[:, 2] + 0.8 * (spots - 0.5))
    color = mixed(color, tint(DUSK), ease(0.0, 0.14, z + 0.08 * (spots - 0.5)) * 0.45)
    color = mixed(color, tint(BRONZE), ease(-0.2, -0.42, y + 0.1 * (spots - 0.5)) * 0.45)
    color = mixed(color, mixed(HUSK, STRAW, spots), ease(-0.105, -0.14, z + 0.03 * (spots - 0.5)) * 0.85)
    color = mixed(color, color * 0.58, ease(0.1, 0.02, rim) * 0.55)
    color = mixed(color, tint(BRONZE), ease(0.3, 0.55, rim) * 0.25)
    socket = ease(1.7, 1.05, np.sqrt(((x - 0.147) / 0.06) ** 2 + ((y + 0.145) / 0.1) ** 2 + ((z - 0.032) / 0.041) ** 2))
    color = mixed(color, tint('#0a0709'), socket * 0.88)
    color = mixed(color, tint('#0d0809'), ease(0.014, 0.006, np.abs(z - lips(y))) * ease(0.02, -0.04, y) * 0.9)
    return mixed(color, tint('#0a0709'), ease(1.4, 0.9, np.sqrt(((x - 0.045) / 0.014) ** 2 + ((y + 0.445) / 0.03) ** 2 + ((z + 0.022) / 0.013) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.145) / 0.054, (place[:, 2] - 0.032) / 0.023
    color = mixed('#c3d455', '#5d6a1c', ease(0.15, 0.95, np.hypot(y, z)))
    return mixed(color, tint('#090806'), np.maximum(ease(1.0, 0.8, np.hypot(y * 4.4, z * 0.9)), ease(0.8, 1.0, np.hypot(y, z))))


def mask(dice):
    rows = [((0, -0.4, 0.012), (0, 1, 0.42), (0, -0.4, 1), 0.17, 0.05), ((0, -0.28, 0.055), (0, 1, 0.42), (0, -0.4, 1), 0.2, 0.066), ((0, -0.14, 0.11), (0, 1, 0.36), (0, -0.3, 1), 0.27, 0.085), ((0, 0.03, 0.14), (0, 1, 0.28), (0, 0, 1), 0.36, 0.095)]
    for side in (1, -1):
        rows += [((side * x, y, z), (side * a, b, c), (side * d, e, f), long, half) for (x, y, z), (a, b, c), (d, e, f), long, half in (
            ((0.12, -0.02, 0.1), (0.42, 1, 0.22), (0.6, 0, 1), 0.33, 0.066), ((0.135, 0.05, -0.01), (0.36, 1, -0.02), (1, -0.2, 0.25), 0.27, 0.066), ((0.12, 0.08, -0.085), (0.25, 1, -0.3), (1, -0.2, -0.2), 0.22, 0.056))]
    return shells(dice, *zip(*rows), 0.55, 0.35, thick=0.03)


def beaded(points, count, beads):
    tube = Tube(points, count)
    tube.radius = tube.radius * (1 + 0.16 * np.abs(np.sin(np.linspace(0, beads * np.pi, count))))
    return tube


def feeler(place, normal):
    y = place[:, 1]
    color = mixed(mixed(PITCH, PLUM, ease(0.0, 0.4, y)), tint(BRONZE), ease(0.2, 1.0, y) * 0.85)
    ring = np.abs((y * 11) % 1 - 0.5) * 2
    color = mixed(color, tint(PITCH), ease(0.6, 0.95, ring) * 0.6)
    return mixed(color, color * 0.7, ease(0.5, 0.25, fuzz(place * (60, 9, 60), 5)) * 0.5)


def prong(place, normal):
    y = place[:, 1]
    line = fuzz(place * (60, 9, 60), 5)
    color = mixed(mixed(BARK, HORN, ease(0.05, 0.35, y + 0.1 * (line - 0.5))), tint(IVORY), ease(0.3, 0.6, y + 0.1 * (line - 0.5)) * 0.7)
    return mixed(color, color * 0.65, ease(0.45, 0.25, line) * 0.5)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, HORN, ease(0.1, 0.6, share + 0.3 * (line - 0.5))), tint(IVORY), ease(0.6, 1.0, share) * 0.5)


def greaves(dice):
    roots, ways, tops, longs, wides, points = [], [], [], [], [], []
    for kind, feet in (('fore', FORE), ('hind', HIND)):
        for side, y in feet:
            hip, elbow, wrist = (np.array(v) for v in joints(kind, side, y))
            face = unit(np.array((side, -0.35 if kind == 'fore' else -0.1, 0.3)))
            upper = ((-0.38, 0.27, 0.17, 0.17), (-0.05, 0.27, 0.165, 0.16), (0.3, 0.27, 0.14, 0.145), (0.64, 0.24, 0.115, 0.125))
            lower = ((0.02, 0.3, 0.09, 0.1), (0.4, 0.28, 0.076, 0.085))
            for a, b, plates in ((hip, elbow, upper), (elbow, wrist, lower)):
                way = unit(b - a)
                out = unit(face - way * (face @ way))
                for share, long, half, off in plates:
                    roots.append(a + (b - a) * share + out * (off - 0.01))
                    ways.append(way + out * 0.2)
                    tops.append(out)
                    longs.append(long)
                    wides.append(half)
                    points.append(0.5)
            rear = np.array((side * 0.12, 1, 0.12))
            for share, long in ((0.0, 0.24), (0.2, 0.19), (0.4, 0.14)):
                spot = elbow + (wrist - elbow) * share if kind == 'fore' else wrist + (elbow - wrist) * share * 0.6
                roots.append(spot + (0, 0.02, 0))
                ways.append(rear * (1, 1, 1) + (0, 0, 0.35 - share))
                tops.append((side, -0.1, 0.2))
                longs.append(long)
                wides.append(0.045)
                points.append(0.75)
    return shells(dice, roots, ways, tops, longs, wides, points, 0.4)


def lantern(dice):
    roots, ways, tops, longs, wides = [], [], [], [], []
    for row, (u, count, long) in enumerate(((0.06, 5, 0.27), (0.2, 6, 0.32), (0.38, 6, 0.34), (0.56, 4, 0.31), (0.72, 3, 0.25))):
        r = LAMP._read(LAMP.radius, np.array([u + 0.1]))[0]
        for k in range(count):
            turn = (k + 0.5 * (row % 2)) * TAU / count + 0.1 * dice.uniform(-1, 1)
            out = LAMP.out(u, turn)[0]
            roots.append(LAMP.at(u, turn, 0.004)[0])
            aim = LAMP.at(min(u + long / LAMP.length, 1), turn, 0.05 - 0.05 * u)[0]
            ways.append(aim - roots[-1])
            tops.append(out)
            longs.append(long * dice.uniform(0.92, 1.08))
            wides.append(max(TAU * r / count * 0.32, 0.034))
    return shells(dice, roots, ways, tops, longs, wides, 0.6, 0.35, 0.0, 0.1, 0.03)


def build():
    dice = np.random.default_rng(31)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal: paint(HEAD.local(place), normal @ HEAD.turn)
    dragon.add('body', voxels(flesh, (-0.55, -1.15, -0.02), (0.7, 2.1, 2.2), 0.0125), hide, relief, wear=0.45)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.3, -0.6, -0.28), (0.3, 0.4, 0.3), 0.0085)), local(face), wear=0.5)
    eye = pair(voxels(lambda P: ball(P, (0.117, -0.145, 0.032), (0.043, 0.058, 0.024)), (0.04, -0.25, -0.04), (0.2, -0.03, 0.1), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    mesh, traits = mask(dice)
    dragon.add('mask', HEAD.moved(mesh), chitin(0.1), None, traits, 0.45)
    feelers = pair(skin(beaded([(0.065, -0.1, 0.1, 0.042), (0.13, 0.08, 0.21, 0.042), (0.24, 0.36, 0.26, 0.037), (0.37, 0.74, 0.2, 0.03), (0.48, 1.12, 0.09, 0.021), (0.52, 1.46, 0.09, 0.007)], 90, 15), 10))
    dragon.add('feelers', HEAD.moved(feelers), local(feeler), wear=0.4)
    fangs = pair(locks([(0.046, -0.375, -0.085)], [(0.12, -0.05, -1)], 0.075, 0.0135, 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(HORN, '#c9b890', ease(0.1, 0.5, share)), None, (strands(2)[1],), 0.3)
    horns = pair(skin(Tube([(0.09, 0.1, 0.09, 0.04), (0.16, 0.27, 0.16, 0.036), (0.21, 0.44, 0.18, 0.025), (0.225, 0.6, 0.23, 0.005)], 34), 10))
    tusks = pair(skin(Tube([(0.11, 0.0, -0.115, 0.03), (0.15, -0.12, -0.14, 0.03), (0.135, -0.26, -0.15, 0.021), (0.08, -0.37, -0.125, 0.005)], 30), 9))
    dragon.add('horns', HEAD.moved(horns), local(prong), wear=0.4)
    dragon.add('tusks', HEAD.moved(tusks), local(lambda place, normal: mixed(BARK, IVORY, ease(-0.08, -0.36, place[:, 1]))), wear=0.4)

    mesh, traits = girdles(dice, NECK, 1.75, 0.28, 0.075)
    dragon.add('armour', mesh, chitin(), None, traits, 0.45)
    mesh, traits = girdles(dice, RINGS, 2.1, 0.34, 0.05)
    dragon.add('abdomen', mesh, chitin(0.06), None, traits, 0.45)
    mesh, traits = greaves(dice)
    dragon.add('greaves', mesh, chitin(), None, traits, 0.45)

    for name, line, top, width in (
        ('fore', [(0.08, -0.12, 1.29), (0.5, 0.3, 1.52), (0.98, 0.85, 1.8), (1.36, 1.44, 1.98)], (-0.6, 0.5, 1), 0.34),
        ('hind', [(0.08, 0.02, 1.25), (0.42, 0.44, 1.32), (0.8, 0.98, 1.36), (1.06, 1.5, 1.3)], (-0.45, 0.4, 1), 0.31),
    ):
        sail, edge = pane(line, top, width)
        long = np.linalg.norm(np.diff(np.asarray(line), axis=0), axis=1).sum()
        traits = traited(dice, 1, 34, 17, [long])
        dragon.add(f'{name} wings', pair(sail), membrane, None, tuple(np.tile(v, 2) for v in traits), 0.35)
        dragon.add(f'{name} veins', pair(edge), vein, wear=0.4)
    line = [(0.1, -0.26, 1.33), (0.27, 0.06, 1.62), (0.47, 0.44, 1.87), (0.64, 0.9, 2.06), (0.74, 1.3, 2.16)]
    cover = casing(line, (0.35, -0.75, 1), 0.185)
    roots = [(side * x, y, z) for side in (1, -1) for x, y, z in ((0.1, -0.36, 1.36), (0.16, -0.2, 1.42), (0.2, -0.1, 1.55))]
    ways = [(side * 0.42, 0.8, 0.62) for side in (1, -1) for _ in range(3)]
    mesh, traits = shells(dice, roots, ways, [(side * 0.5, -0.7, 1) for side in (1, -1) for _ in range(3)], [0.34, 0.34, 0.25] * 2, [0.15, 0.16, 0.15] * 2, 0.5, 0.5)
    dragon.add('hinges', mesh, chitin(), None, traits, 0.45)
    dragon.add('cases', pair(cover), elytron, None, tuple(np.tile(v, 2) for v in traited(dice, 1, 40, 13, [1.6])), 0.45)

    dragon.add('light', skin(LAMP, 24), lit, wear=0)
    mesh, traits = lantern(dice)
    dragon.add('lantern', mesh, chitin(0.12), None, traits, 0.45)

    tips = np.array([tip for side, y in FORE + HIND for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.015, 0.006), np.tile((0, -1, 0.12), (12, 1)), 0.14, 0.026, 0.35, 0, 0.95), claw, None, (strands(12)[1], fibres(12)), 0.4)
    return dragon
