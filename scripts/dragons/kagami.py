import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, rounded, shaped, sheet, skin, spline, strands, tint, together, unit, voxels

MILK, PEARL, ASH, SLATE = '#e9ebeb', '#c3cad2', '#8a94a1', '#4a535f'
BRONZE, GOLD, STRAW = '#66532f', '#a48747', '#dac48b'
DEEP, STEEL, FROST = '#587389', '#a8bfcf', '#e4edf2'
BARK, HORN, IVORY = '#3a322a', '#8d7c62', '#cfc3aa'
HEAD = Frame((0, -0.83, 2.3), pitch=0.24, size=0.86)
MIRROR = Frame((0, 0.16, 1.86), pitch=-0.3)
DISC = 0.39

BODY = Tube([
    (0, -0.78, 2.29, 0.09), (0, -0.66, 2.29, 0.112), (0, -0.54, 2.18, 0.122), (0, -0.47, 1.97, 0.13), (0, -0.46, 1.73, 0.152), (0, -0.51, 1.49, 0.2), (0, -0.48, 1.26, 0.265),
    (0, -0.29, 1.11, 0.275), (0, 0.0, 1.09, 0.22), (0, 0.27, 1.08, 0.19), (0, 0.5, 1.01, 0.195), (0, 0.72, 0.88, 0.145), (0.03, 0.96, 0.7, 0.112),
    (0.13, 1.2, 0.54, 0.09), (0.34, 1.42, 0.42, 0.074), (0.62, 1.53, 0.38, 0.06), (0.88, 1.45, 0.45, 0.046), (1.02, 1.24, 0.6, 0.03),
], 260)
BAND = 0.1
BACK = -np.pi / 2
FORE = ((1, -0.62), (-1, -0.44))
HIND = ((1, 0.32), (-1, 0.5))
OUT = 0.275
ARM = [(0.12, -0.24, 1.3, 0.12), (0.42, 0.05, 1.5, 0.088), (0.76, -0.14, 1.9, 0.066), (0.95, 0.0, 2.1, 0.03)]


def toes(side, y):
    return [np.array((side * (OUT + 0.01 + shift), y - reach, 0.036)) for shift, reach in ((-0.105, 0.17), (0.0, 0.23), (0.105, 0.175))]


def paw(P, side, y):
    base = (side * OUT, y, 0.085)
    knuckles = [(side * (OUT + 0.005 + shift), y - reach, 0.07) for shift, reach in ((-0.068, 0.08), (0.0, 0.105), (0.068, 0.08))]
    return blend(0.022, ball(P, base, (0.086, 0.105, 0.07)), *(limb(P, base, knob, 0.048, 0.043) for knob in knuckles), *(limb(P, knob, tip, 0.043, 0.029) for knob, tip in zip(knuckles, toes(side, y))), limb(P, base, (side * OUT, y + 0.145, 0.04), 0.046, 0.024))


def joints(kind, side, y):
    if kind == 'fore':
        return [((side * 0.2, -0.38, 1.16), 0.17), ((side * 0.3, y + 0.31, 0.79), 0.112), ((side * OUT, y + 0.07, 0.22), 0.074), ((side * OUT, y, 0.09), 0.07)]
    return [((side * 0.19, 0.44, 0.98), 0.195), ((side * 0.295, y - 0.15, 0.66), 0.118), ((side * OUT, y + 0.18, 0.36), 0.072), ((side * OUT, y + 0.02, 0.09), 0.067)]


def legs(P):
    parts = []
    for kind, feet in (('fore', FORE), ('hind', HIND)):
        for side, y in feet:
            bones = joints(kind, side, y)
            mass = (ball(P, (side * 0.17, -0.4, 1.18), (0.155, 0.2, 0.27)), ball(P, (side * 0.295, y + 0.21, 0.65), (0.078, 0.085, 0.16))) if kind == 'fore' else (ball(P, (side * 0.165, 0.47, 0.99), (0.16, 0.26, 0.27)), ball(P, (side * 0.29, y - 0.01, 0.55), (0.074, 0.095, 0.13)))
            parts.append(blend(0.05, *mass, *(limb(P, a, b, start, end) for (a, start), (b, end) in zip(bones, bones[1:])), paw(P, side, y)))
    return blend(0.035, *parts)


def flesh(P):
    return blend(0.06, BODY.field(P), legs(P))


def bellyof(place):
    along, turn, away = BODY.where(place)
    limbs = ease(0.03, 0.1, away - BODY._read(BODY.radius, along))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    return along, front, ease(0.98, 0.94, front) * (1 - limbs), limbs


def bands(along, front):
    row = along * BODY.length / BAND + 0.5 * front
    return np.floor(row), row - np.floor(row)


def shell(place):
    return cracks(place * (6.6, 6.6, 5.2), 2)[1]


def relief(place, normal):
    along, front, belly, limbs = bellyof(place)
    step = bands(along, front)[1]
    return 0.007 * ease(0.03, 0.12, shell(place)) * (1 - belly) + belly * 0.02 * ease(0, 0.8, step) * ease(1, 0.86, step)


def gilt(place):
    fine = fuzz(place * 30, 12)
    return mixed(mixed(BRONZE, GOLD, ease(0.1, 0.5, fine)), tint(STRAW), ease(0.55, 0.85, fine) * 0.7)


def mended(color, place, gap, broken):
    color = mixed(color, tint(SLATE), ease(0.017, 0.007, gap) * broken * 0.45)
    return mixed(color, gilt(place), ease(0.0085, 0.006, gap) * broken)


def seam(along, across, shade, long):
    lane = 0.9 * (fuzz(np.stack([along * 4 + shade * 97, shade * 53], 1), 5) - 0.5) + 1.1 * (shade * 13 % 1 - 0.5) * (1 - 0.8 * along)
    fork, hand = 0.3 + 0.3 * (shade * 29 % 1), np.where(shade * 17 % 1 > 0.5, 1, -1)
    branch = np.where(along > fork, np.abs(across - lane - hand * (along - fork) * 2.2), 9)
    return np.minimum(np.abs(across - lane) * 0.8, branch * 0.5) * long * 0.45


def hide(place, normal):
    along, front, belly, limbs = bellyof(place)
    spots = clouded(place * 2.4, 3)
    rim = shell(place)
    color = mixed(ASH, PEARL, 0.6 + 0.4 * normal[:, 2] + 0.8 * (spots - 0.5))
    color = mixed(color, tint(MILK), ease(0.12, 0.4, rim) * 0.6)
    color = mixed(color, tint(SLATE), ease(0.08, 0.02, rim) * 0.6)
    color = mended(color, place, rim * 0.12, ease(0.54, 0.57, clouded(place * 1.5, 61)) * (1 - belly))
    row, step = bands(along, front)
    under = mixed('#59636f', '#9aa4b0', 0.1 + 0.6 * step + 0.7 * (spots - 0.5))
    under = mixed(under, tint(PEARL), ease(0.72, 0.9, step) * 0.6)
    under = mixed(under, tint('#2c333c'), ease(0.16, 0.02, step) * 0.8)
    return mixed(color, under, belly)


def slabs(dice, roots, ways, tops, lengths, widths, sharp=0.4, bend=0.3, thick=0.04, high=9, wide=9, curl=0.0):
    roots, ways, tops = (np.asarray(v, float) for v in (roots, ways, tops))
    count = len(roots)
    lengths, widths, bend, sharp, curl = (np.broadcast_to(np.asarray(v, float), (count,)) for v in (lengths, widths, bend, sharp, curl))
    t, x = np.linspace(0, 1, high)[:, None], np.linspace(-1, 1, wide)
    made = []
    for root, way, top, long, half, arch, point, hook in zip(roots, unit(ways), tops, lengths, widths, bend, sharp, curl):
        side = unit(np.cross(way, top))
        up = np.cross(side, way)
        far = t * (1 - point * np.abs(x) ** 1.25)
        broad = (0.7 + 0.3 * ease(0, 0.4, t)) * (1 - 0.3 * point * ease(0.45, 1, t))
        girth = half / (2 * arch)
        lean = broad * x * half / girth
        rise = 0.05 * (1 - np.abs(x)) * half + (np.cos(lean) - 1) * girth + hook * long * t**2
        made.append(sheet(root + way * (far * long)[..., None] + side * (np.sin(lean) * girth)[..., None] + up * rise[..., None], thick))
    one = high * wide
    which = np.arange(count).repeat(one * 2)
    return together(*made), (np.tile(t.ravel().repeat(wide), count * 2), np.tile(x, count * 2 * high), dice.random(count)[which], lengths[which], np.tile(np.repeat([0.0, 1.0], one), count))


def glaze(gate=0.76, trim=0.92, frame=None):
    def paint(place, normal, along, across, shade, long, above):
        place = place if frame is None else frame.local(place) * 1.9
        side = np.abs(across)
        spots = clouded(place * 4, 7)
        color = mixed('#a4adb8', '#ccd2d8', ease(0.0, 0.5, along + 0.5 * (spots - 0.5) + 0.2 * (shade - 0.5)))
        color = mixed(color, tint(MILK), ease(0.15, 0.65, along + 0.7 * (spots - 0.5) + 0.2 * normal[:, 2]) * 0.9)
        color = mixed(color, tint(ASH), ease(-0.1, -0.8, normal[:, 2]) * 0.45)
        color = mixed(color, tint('#b9b3a4'), ease(0.55, 0.75, clouded(place * 3, 17)) * 0.35)
        craze = cracks(place * 13, 8)[1]
        color = mixed(color, tint(ASH), ease(0.05, 0.015, craze) * ease(0.4, 0.6, spots) * 0.4)
        color = mixed(color, tint(SLATE), ease(0.22, 0.02, along) * 0.45)
        rim = np.maximum(side, along)
        color = mixed(color, tint(ASH), ease(0.72, 0.84, rim) * ease(0.96, 0.88, rim) * 0.55)
        color = mixed(color, tint('#f6f6f3'), ease(0.88, 0.96, rim) * 0.8)
        color = mended(color, place, seam(along, across, shade, long), shade * 7 % 1 > gate)
        color = mixed(color, gilt(place), ease(0.86, 0.92, rim) * (shade > trim) * ease(0.1, 0.25, along))
        return mixed(mixed(ASH, PEARL, spots), color, np.maximum(above, ease(0.9, 0.97, rim)))
    return paint


def shards(dice, roots, tips, tops, widths, bow=(0, 0, 0), thick=0.032):
    roots, tips = np.asarray(roots, float), np.asarray(tips, float)
    count = len(roots)
    tops, bow = (np.broadcast_to(np.asarray(v, float), (count, 3)) for v in (tops, bow))
    widths = np.broadcast_to(np.asarray(widths, float), (count,))
    t = np.array((0, 0.08, 0.2, 0.32, 0.46, 0.6, 0.74, 0.87, 1))
    x = np.array((-1, -0.55, 0, 0.55, 1))
    made = []
    for root, tip, top, half, arch in zip(roots, tips, tops, widths, bow):
        way = tip - root
        side = unit(np.cross(way, top))
        up = unit(np.cross(side, way))
        left, right = dice.permutation((dice.uniform(0.18, 0.28), dice.uniform(0.36, 0.52)))
        ridge = dice.uniform(-0.3, 0.3)
        a, b = (np.interp(t, (0, peak, peak + (1 - peak) * 0.55, 1), (0.4, 1, dice.uniform(0.48, 0.66), 0.015)) for peak in (left, right))
        over = np.where(x < 0, x * a[:, None], x * b[:, None]) + ridge * (1 - np.abs(x)) * np.minimum(a, b)[:, None]
        rise = (1 - np.abs(x)) * 0.3 * np.minimum(a, b)[:, None]
        made.append(sheet(root + way * t[:, None, None] + side * (over * half)[..., None] + up * (rise * half)[..., None] + arch * (4 * t * (1 - t))[:, None, None], thick))
    one = len(t) * len(x)
    which = np.arange(count).repeat(one * 2)
    long = np.linalg.norm(tips - roots, axis=1)
    return together(*made), (np.tile(t.repeat(len(x)), count * 2), np.tile(x, count * 2 * len(t)), dice.random(count)[which], long[which], np.tile(np.repeat([0.0, 1.0], one), count))


def glass(place, normal, along, across, shade, long, above):
    side = np.abs(across)
    spots = clouded(place * 3.5, 7)
    color = mixed(DEEP, STEEL, 0.15 + 0.75 * along + 0.8 * (spots - 0.5) + 0.7 * (shade - 0.5))
    color = mixed(color, tint(FROST), ease(0.55, 1.0, along + 0.4 * (spots - 0.5)) * 0.4)
    color = mixed(color, color * 0.72, ease(-0.04, 0.04, across * np.sign(shade - 0.5)))
    beam = np.abs((along * long * 2.1 + across * 0.16 + shade * 9) % 1 - 0.5) * 2
    color = mixed(color, tint(FROST), ease(0.9, 0.96, beam) * 0.3)
    color = mixed(color, tint(FROST), ease(0.07, 0.02, side) * ease(0.1, 0.4, along) * 0.45)
    color = mixed(color, color * 0.5, ease(0.25, 0.02, along) * 0.7)
    return mixed(color, tint('#eef4f6'), ease(0.8, 0.94, side) * ease(0.08, 0.3, along) * 0.85)


def twice(traits):
    return tuple(np.tile(trait, 2) for trait in traits)


def armour(dice):
    roots, ways, tops, longs, wides, bends = [], [], [], [], [], []
    u = 0.012
    while u < 0.97:
        r = BODY._read(BODY.radius, np.array([u]))[0]
        gap = np.clip(0.72 * r, 0.08, 0.17)
        for turn, half, shift, rise in ((0, 1.08, 0, 0.012), (1.62, 0.76, 0.5, -0.012), (-1.62, 0.76, 0.5, -0.012)):
            at = min(u + shift * gap / BODY.length, 1)
            out, ahead = BODY.out(at, BACK + turn)[0], BODY.ahead(np.array([at]))[0]
            root = BODY.at(at, BACK + turn, rise)[0]
            long = gap * (1.95 if turn else 2.05)
            if turn and legs((root + ahead * long * 0.6)[:, None])[0] < 0.03:
                continue
            roots.append(root)
            ways.append(ahead + out * 0.13)
            tops.append(out)
            longs.append(long)
            wides.append(r * half)
            bends.append(half / 2.1)
        u += gap / BODY.length
    return slabs(dice, roots, ways, tops, longs, wides, 0.62, bends, 0.034)


def greaves(dice):
    roots, ways, tops, longs, wides, bends = [], [], [], [], [], []

    def lay(root, way, top, long, half, bend):
        fall = -unit(np.asarray(way, float))[2]
        long = min(long, (root[2] - 0.02) / max(fall, 0.05))
        if long < 0.07:
            return
        for kept, value in zip((roots, ways, tops, longs, wides, bends), (root, way, top, long, half, bend)):
            kept.append(value)

    for kind, feet in (('fore', FORE), ('hind', HIND)):
        for side, y in feet:
            bones = joints(kind, side, y)
            for k, shares in enumerate(((-0.42, -0.02, 0.4), (-0.06, 0.24, 0.54), (-0.1,)) if kind == 'fore' else ((-0.42, 0.0, 0.42), (-0.05, 0.42), (-0.05, 0.42))):
                (a, start), (b, end) = bones[k], bones[k + 1]
                a, b = np.array(a), np.array(b)
                span = np.linalg.norm(b - a)
                way = (b - a) / span
                face = np.array((side * 0.35, -1, 0.1)) if k else np.array((side, -0.25, 0.3))
                face = unit(face - way * (face @ way))
                flank = np.cross(way, face)
                for share in shares:
                    girth = start + (end - start) * np.clip(share, 0, 1)
                    long = max(span * (0.62 if len(shares) > 2 else 0.8), 0.15)
                    lay(a + (b - a) * share + face * (girth - 0.004), way + face * 0.13, face, long, girth * (1.12 if k else 0.95), 0.52 if k else 0.46)
                    for turn in ((-1.75, 1.75) if k == 0 else (np.pi,)):
                        out = face * np.cos(turn) + flank * np.sin(turn)
                        lay(a + (b - a) * (share + 0.14) + out * (girth - 0.016), way + out * 0.13, out, long, girth * (0.7 if k == 0 else 0.95), 0.36 if k == 0 else 0.46)
            base = np.array((side * OUT, y, 0.085))
            lay(base + (0, 0.05, 0.062), (0, -1, -0.16), (0, -0.2, 1), 0.18, 0.082, 0.42)
            for tip in toes(side, y):
                lay(base + (tip - base) * 0.42 + (0, 0, 0.044), unit(tip - base) + (0, 0, 0.08), (0, -0.2, 1), 0.15, 0.043, 0.46)
    return slabs(dice, roots, ways, tops, longs, wides, 0.72, bends, 0.034)


def wing(dice):
    line = np.array(ARM)[:, :3]
    roots = spline([line[3], line[2], (line[1] + line[2]) / 2, line[1], (0.2, -0.12, 1.36)], 60)
    tips = spline([(1.42, 0.62, 2.78), (1.62, 1.0, 2.22), (1.3, 1.32, 1.66), (0.84, 1.22, 1.24), (0.4, 0.8, 1.14)], 60)
    parts, rail = [], np.linspace(0, 1, 60)
    for name, count, first, share, lift, width in (('blades', 11, 0, 1, 0, (0.1, 0.13, 0.1)), ('median', 8, 0.12, 0.56, 0.1, (0.08, 0.095, 0.08)), ('lining', 7, 0.14, 0.5, -0.095, (0.08, 0.095, 0.08))):
        s = np.linspace(first, 1, count)
        pick, ends = (np.stack([np.interp(s, rail, path[:, k]) for k in range(3)], 1) for path in (roots, tips))
        way = (ends - pick) * (np.where(np.arange(count) % 2, 0.76, 1.0) + dice.uniform(-0.08, 0.08, count))[:, None] * share
        top = unit(np.cross(np.gradient(pick, axis=0), way))
        top *= np.sign(top[:, 2:])
        jag = np.where(np.arange(count) % 2, 0.026, -0.026)[:, None] if share == 1 else 0
        mesh, traits = shards(dice, pick + top * (lift + jag), pick + way + top * (lift * 0.75 + jag), (top if lift >= 0 else -top) + 0.25 * unit(np.cross(way, top)), np.interp(s, (0, 0.4, 1), width) * (0.8 + 0.2 * dice.random(count)))
        parts.append((name, mesh, glass, traits))
    tube = Tube(ARM, 60)
    roots, ways, tops, longs, wides = [], [], [], [], []
    for u in np.linspace(0.05, 0.78, 8):
        r = tube._read(tube.radius, np.array([u]))[0]
        ahead = tube.ahead(np.array([u]))[0]
        dorsal = np.cross(ahead, (0, -1, 0))
        dorsal = unit(dorsal * np.sign(dorsal[2]) + (0, -0.5, 0))
        for out, rise in ((dorsal, 0.004), (-dorsal, -0.01)):
            roots.append(tube._read(tube.middle, np.array([u]))[0] + out * (r + rise))
            ways.append(ahead + out * 0.14)
            tops.append(out)
            longs.append(0.25 - 0.06 * u)
            wides.append(max(r * 1.2, 0.05))
    mesh, traits = slabs(dice, roots, ways, tops, longs, wides, 0.5, 0.5, 0.034)
    parts.append(('sleeves', mesh, glaze(0.76), traits))
    return parts, tube


def spines(dice):
    roots, tips, tops, wide = [], [], [], []
    for u, size, half in [(u, np.interp(u, (0.05, 0.2, 0.28), (0.17, 0.24, 0.16)), 0.042) for u in np.linspace(0.05, 0.28, 8)] + [(u, np.interp(u, (0.5, 0.62, 0.9), (0.2, 0.27, 0.13)), 0.045) for u in np.linspace(0.5, 0.9, 11)]:
        out, ahead = BODY.out(u, BACK)[0], BODY.ahead(np.array([u]))[0]
        root = BODY.at(u, BACK, -0.02)[0]
        roots.append(root)
        tips.append(root + unit(out * 0.75 + ahead) * size * dice.uniform(0.88, 1.12))
        tops.append(np.cross(ahead, out))
        wide.append(half)
    end = BODY.middle[-1]
    ahead = BODY.ahead(np.array([1.0]))[0]
    side = unit(np.cross(ahead, (0, 0, 1)))
    up = np.cross(side, ahead)
    for a, b, size in ((0, 0.12, 0.62), (0.42, 0.25, 0.44), (-0.4, 0.2, 0.5), (0.12, 0.62, 0.36), (-0.14, -0.42, 0.33)):
        way = unit(ahead + side * a + up * b)
        roots.append(end - ahead * 0.07 + (side * a + up * b) * 0.03)
        tips.append(end + way * size)
        tops.append(up - side * a)
        wide.append(0.058)
    return shards(dice, roots, tips, tops, wide)


def lathe():
    turn = np.arange(64) * TAU / 64
    profile = [(0.05, 0.062), (0.09, 0.05), (0.13, 0.036), (0.17, 0.035), (0.21, 0.035), (0.25, 0.035), (0.3, 0.034), (0.335, 0.044), (0.372, 0.042), (DISC, 0.018), (DISC, -0.018), (0.382, -0.042), (0.37, -0.038), (0.366, -0.012), (0.345, -0.013), *((r, -0.014) for r in np.arange(0.325, 0.02, -0.03))]
    petal = (1 - np.abs(np.sin(4 * turn))) ** 1.4
    rings = np.stack([np.stack([r * np.cos(turn), turn * 0 + y, r * np.sin(turn)], 1) * (1 + 0.055 * petal * ease(0.36, DISC, r))[:, None] for r, y in profile])
    return shaped('mirror', *rounded(rings))


def looking(place, normal):
    r, a = np.hypot(place[:, 0], place[:, 2]), np.arctan2(place[:, 2], place[:, 0])
    spots, fine = clouded(place * 5, 5), clouded(place * 16, 9)
    slant = place[:, 0] * 1.2 + place[:, 2] * 2.0
    silver = mixed('#3a4551', '#8f9ca6', ease(-0.75, 0.75, slant + 1.1 * (spots - 0.5)))
    silver = mixed(silver, tint('#c3ccd1'), ease(0.3, 0.0, np.abs(slant - 0.22 + 0.5 * (spots - 0.5))) * 0.6)
    silver = mixed(silver, tint('#2a3038'), ease(0.24, 0.35, r + 0.12 * (fine - 0.5)) * 0.6)
    split = np.abs(place[:, 0] * 0.8 + place[:, 2] * 0.45 + 0.09 + 0.06 * np.abs((place[:, 2] * 4.3) % 1 - 0.5) + 0.03 * np.abs((place[:, 2] * 11.7) % 1 - 0.5))
    fork = np.where(place[:, 0] < -0.06, np.abs(place[:, 2] - 0.05 + 0.5 * (place[:, 0] + 0.09) + 0.05 * np.abs((place[:, 0] * 6.1) % 1 - 0.5)), 9)
    silver = mended(silver, place, np.minimum(split, fork), 1)
    metal = mixed(mixed(BRONZE, GOLD, ease(0.2, 0.7, spots + 0.3 * normal[:, 2])), tint(STRAW), ease(0.55, 0.75, fine) * 0.5)
    metal = mixed(metal, tint('#5c6b5c'), ease(0.56, 0.68, clouded(place * 7, 33)) * 0.45)
    notch = np.abs((a / TAU * 36) % 1 - 0.5) * 2
    engraved = np.maximum(ease(0.75, 0.92, notch) * ease(0.2, 0.22, r) * ease(0.3, 0.28, r), ease(0.012, 0.004, np.abs(r - 0.19)))
    metal = mixed(metal, metal * 0.4, np.where(place[:, 1] > 0.02, engraved, 0) * 0.8)
    return mixed(metal, silver, ease(0.371, 0.366, r) * (place[:, 1] < 0))


def holders():
    hook = [MIRROR.world((np.cos(a) * r, 0.012, np.sin(a) * r)) for a, r in ((-1.0, 0.44), (-0.6, 0.445), (-0.1, 0.44), (0.4, 0.455), (0.75, 0.53))]
    arm = Tube([(0.07, 0.14, 1.2, 0.055), *((*spot, r) for spot, r in zip(hook, (0.062, 0.058, 0.046, 0.03, 0.006)))], 50, flat=0.75)
    stem = Tube([(0, 0.36, 1.2, 0.06), (0, 0.42, 1.42, 0.06), (*MIRROR.world((0, 0.075, -0.1)), 0.045), (*MIRROR.world((0, 0.1, 0.2)), 0.034), (*MIRROR.world((0, 0.07, 0.6)), 0.005)], 50)
    return together(pair(skin(arm, 12)), skin(stem, 12))


def bone(place, normal):
    spots = clouded(place * 5, 3)
    color = mixed(PEARL, MILK, 0.4 + 0.5 * normal[:, 2] + 0.8 * (spots - 0.5))
    color = mixed(color, tint(SLATE), ease(1.42, 1.2, place[:, 2]) * 0.6)
    return mended(color, place, np.abs((place[:, 2] + 0.03 * np.sin(place[:, 0] * 60) + 0.04) % 0.3 - 0.15), 1)


def lips(y):
    return np.interp(y, (-0.5, -0.36, -0.2, 0.02), (-0.062, -0.076, -0.07, -0.09))


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.06, 0.035), (0.132, 0.23, 0.125)),
        limb(Q, (0, -0.06, 0.025), (0, -0.38, -0.025), 0.104, 0.054),
        ball(Q, (0, -0.415, -0.02), (0.052, 0.06, 0.042)),
        ball(Q, (0.082, 0.07, -0.055), (0.06, 0.15, 0.08)))
    jaw = blend(0.025, limb(Q, (0.078, 0.09, -0.115), (0.024, -0.35, -0.108), 0.042, 0.027), limb(Q, (0, 0.06, -0.12), (0, -0.37, -0.108), 0.058, 0.03))
    head = blend(0.01, head, jaw)
    head = blend(0.018, head,
        limb(Q, (0.024, -0.34, 0.025), (0.112, -0.1, 0.1), 0.014, 0.034), limb(Q, (0.112, -0.1, 0.1), (0.16, 0.16, 0.16), 0.033, 0.006),
        limb(Q, (0.045, -0.3, -0.045), (0.12, 0.0, -0.045), 0.014, 0.03), limb(Q, (0.12, 0.0, -0.045), (0.17, 0.22, -0.03), 0.03, 0.006),
        limb(Q, (0, -0.4, 0.03), (0, -0.05, 0.135), 0.012, 0.024),
        ball(Q, (0.03, -0.43, 0.008), (0.02, 0.042, 0.018)),
        limb(Q, (0, -0.35, -0.125), (0, -0.27, -0.2), 0.02, 0.005))
    head = carve(0.012, head, ball(Q, (0.126, -0.135, 0.036), (0.044, 0.072, 0.027)))
    head = carve(0.006, head, ball(Q, (0.044, -0.462, 0.004), (0.011, 0.024, 0.008)))
    return carve(0.006, head, np.maximum(np.abs(Q[2] - lips(Q[1])) - 0.004, np.maximum(Q[1] - 0.0, 0.034 - np.hypot(Q[0], np.minimum(Q[1] + 0.4, 0)))))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 6, 9)
    rim = cracks(place * (15, 11, 15), 4)[1]
    color = mixed(PEARL, MILK, 0.35 + 0.45 * normal[:, 2] + 0.9 * (spots - 0.5))
    color = mixed(color, tint(ASH), ease(-0.06, -0.12, z) * 0.55)
    color = mixed(color, tint(SLATE), ease(0.09, 0.02, rim) * ease(-0.36, -0.2, y) * 0.5)
    scar = np.abs(place[:, 0] - 0.075 - 0.03 * np.sin(y * 31) - 0.25 * (y + 0.2))
    color = mixed(color, gilt(place), ease(0.0095, 0.005, scar) * ease(-0.36, -0.33, y) * (z > -0.06))
    color = mixed(color, tint(SLATE), ease(-0.41, -0.46, y) * ease(0.03, 0.0, z) * 0.5)
    socket = ease(1.45, 1.0, np.sqrt(((x - 0.126) / 0.055) ** 2 + ((y + 0.135) / 0.09) ** 2 + ((z - 0.036) / 0.037) ** 2))
    color = mixed(color, tint('#20262e'), socket * 0.72)
    color = mixed(color, tint('#14171c'), ease(0.013, 0.006, np.abs(z - lips(y))) * ease(0.03, -0.02, y) * 0.9)
    return mixed(color, tint('#14171c'), ease(1.4, 0.9, np.sqrt(((x - 0.044) / 0.012) ** 2 + ((y + 0.462) / 0.026) ** 2 + ((z - 0.004) / 0.009) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.135) / 0.05, (place[:, 2] - 0.036) / 0.021
    color = mixed('#a3bccb', '#4a6377', ease(0.15, 0.95, np.hypot(y, z)))
    return mixed(color, tint('#080a0d'), np.maximum(ease(1.0, 0.8, np.hypot(y * 4.4, z * 0.9)), ease(0.8, 1.0, np.hypot(y, z))))


def mask(dice):
    rows = [((0, -0.36, 0.03), (0, 1, 0.36), (0, -0.4, 1), 0.17, 0.034), ((0, -0.24, 0.07), (0, 1, 0.42), (0, -0.4, 1), 0.19, 0.046), ((0, -0.1, 0.12), (0, 1, 0.36), (0, -0.2, 1), 0.24, 0.056), ((0, 0.06, 0.14), (0, 1, 0.16), (0, 0, 1), 0.27, 0.062)]
    for side in (1, -1):
        rows += [((side * x, y, z), (side * a, b, c), (side * d, e, f), long, half) for (x, y, z), (a, b, c), (d, e, f), long, half in (
            ((0.09, -0.13, 0.112), (0.26, 1, 0.42), (0.5, -0.3, 1), 0.32, 0.036), ((0.075, 0.03, 0.12), (0.22, 1, 0.12), (0.6, 0, 1), 0.31, 0.046),
            ((0.115, -0.04, -0.012), (0.36, 1, 0.16), (1, -0.3, 0.25), 0.33, 0.045), ((0.12, 0.02, -0.06), (0.32, 1, -0.1), (1, -0.3, 0), 0.32, 0.045), ((0.1, 0.04, -0.115), (0.22, 1, -0.32), (1, -0.2, -0.3), 0.26, 0.04))]
    return slabs(dice, *zip(*rows), 0.85, 0.3, 0.03, 10, 7)


def antler(place, normal):
    y = place[:, 1]
    ring = np.abs((y * 21 + 0.5 * fuzz(place * 14, 2)) % 1 - 0.5) * 2
    line = fuzz(place * (60, 9, 60), 5)
    color = mixed(mixed(BARK, HORN, ease(0.08, 0.3, y + 0.1 * (line - 0.5))), tint(IVORY), ease(0.3, 0.75, y + 0.1 * (line - 0.5)) * 0.85)
    color = mixed(color, color * 0.6, ease(0.7, 0.95, ring) * ease(0.7, 0.35, y) * 0.6)
    joint = np.abs(y - 0.43 - 0.03 * np.sign(place[:, 0]) - 0.02 * np.sin(place[:, 2] * 90))
    return mixed(color, gilt(place), ease(0.018, 0.012, joint) * (place[:, 0] > 0))


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, HORN, ease(0.0, 0.5, share + 0.3 * (line - 0.5))), tint(IVORY), ease(0.45, 1.0, share) * 0.6)


def build():
    dice = np.random.default_rng(31)
    dragon = Sculpt()
    local = lambda paint, frame=HEAD: lambda place, normal: paint(frame.local(place), normal @ frame.turn)
    dragon.add('body', voxels(flesh, (-0.6, -1.0, -0.02), (1.15, 1.7, 2.5), 0.0125), hide, relief, wear=0.25)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.26, -0.55, -0.26), (0.26, 0.4, 0.28), 0.0085)), local(face), wear=0.25)
    eye = pair(voxels(lambda P: ball(P, (0.1, -0.135, 0.036), (0.04, 0.054, 0.022)), (0.03, -0.25, -0.03), (0.18, -0.03, 0.11), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    fangs = pair(locks([(0.043, -0.37, -0.05)], [(0.06, 0.08, -1)], 0.07, 0.0115, 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(HORN, IVORY, ease(0.1, 0.5, share)), None, (strands(2)[1],), 0.3)
    horns = pair(together(
        skin(Tube([(0.07, 0.07, 0.11, 0.036), (0.1, 0.22, 0.215, 0.034), (0.13, 0.42, 0.27, 0.028), (0.16, 0.62, 0.36, 0.019), (0.15, 0.76, 0.52, 0.004)], 44), 12),
        skin(Tube([(0.1, 0.12, 0.05, 0.024), (0.17, 0.27, 0.07, 0.021), (0.215, 0.42, 0.06, 0.013), (0.23, 0.53, 0.09, 0.003)], 30), 10)))
    dragon.add('horns', HEAD.moved(horns), local(antler), wear=0.6)
    mesh, traits = mask(dice)
    dragon.add('mask', HEAD.moved(mesh), glaze(0.75, 2, HEAD), None, traits, 0.25)

    mesh, traits = armour(dice)
    dragon.add('armour', mesh, glaze(), None, traits, 0.25)
    mesh, traits = greaves(dice)
    dragon.add('greaves', mesh, glaze(0.72), None, traits, 0.25)
    mesh, traits = spines(dice)
    dragon.add('spines', mesh, glass, None, traits, 0.25)

    parts, tube = wing(dice)
    dragon.add('arms', pair(skin(tube, 16)), hide, wear=0.4)
    for name, mesh, paint, traits in parts:
        dragon.add(name, pair(mesh), paint, None, twice(traits), 0.25)
    thumb = pair(locks([(0.78, -0.16, 1.92)], [(0.2, -1, 0.5)], 0.2, 0.026, 0.7, 0, 0.9))
    dragon.add('thumbs', thumb, claw, None, (strands(2)[1], fibres(2)))

    dragon.add('mirror', MIRROR.moved(lathe()), local(looking, MIRROR), wear=0.4)
    dragon.add('holders', holders(), bone, wear=0.4)

    tips = np.array([tip for side, y in FORE + HIND for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.015, 0.006), np.tile((0, -1, 0.12), (12, 1)), 0.145, 0.026, 0.35, 0, 0.95), claw, None, (strands(12)[1], fibres(12)), 0.4)
    return dragon
