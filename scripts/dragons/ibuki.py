import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, rounded, shaped, sheet, skin, spline, strands, tint, together, unit, voxels

SHADOW, STONE, PALE, WHITE = '#4f4636', '#8d816a', '#bfb294', '#d9cfb4'
SOIL, MOSS = '#4b4234', '#6f7a62'
DEEP, BRONZE, VERDIGRIS, BLOOM = '#131d19', '#2b4437', '#527462', '#90aa8e'
COPPER = '#6b5233'
LACQUER, RED, CHIP = '#340c0a', '#771d13', '#2e2420'
STRAW, HUSK = '#85724e', '#43361f'
BARK, HORN, IVORY = '#2b241d', '#6f604a', '#b9aa8a'
HEAD = Frame((0, -1.06, 2.03), pitch=0.3, size=0.93)

BODY = Tube([
    (0, -1.0, 2.01, 0.145), (0, -0.83, 2.11, 0.2), (0, -0.63, 2.05, 0.25), (0, -0.5, 1.87, 0.3), (0, -0.5, 1.67, 0.355), (0, -0.59, 1.45, 0.42), (0, -0.54, 1.22, 0.455),
    (0, -0.27, 1.12, 0.42), (0, 0.07, 1.09, 0.315), (0, 0.32, 1.05, 0.25), (0, 0.56, 0.99, 0.25), (0, 0.79, 0.87, 0.2), (0.03, 1.02, 0.74, 0.165), (0.08, 1.25, 0.63, 0.138),
    (0.14, 1.48, 0.58, 0.118), (0.18, 1.7, 0.63, 0.1), (0.18, 1.86, 0.79, 0.085), (0.15, 1.92, 0.99, 0.065),
], 260)
PLATE = 0.12
BACK = -np.pi / 2
FORE = ((1, -0.68), (-1, -0.46))
HIND = ((1, 0.44), (-1, 0.68))
OUT = 0.43


def carved(tube, size, stretch):
    def read(place):
        along, turn, _ = tube.where(place)
        around = np.round(tube.radius.max() * TAU / size)
        row, column = along * tube.length / (size * stretch * 0.5), turn / TAU * around
        best, seed, rim = np.full(len(place), -1.0), np.zeros(len(place)), np.zeros(len(place))
        for back in range(3):
            line = np.floor(row) - back
            shift = 0.5 * (line % 2)
            cell = np.floor(column + shift)
            x = np.abs(column + shift - cell - 0.5) * 2
            y = (row - line) / 2
            edge = 1 - np.clip((y - 0.5) / 0.85, 0, 2) ** 1.5 - x
            newer = (edge > 0) & (y > best)
            best = np.where(newer, y, best)
            seed = np.where(newer, (line * 7.13 + (cell % around) * 3.71) % 1, seed)
            rim = np.where(newer, edge, rim)
        return best / 1.35, seed, rim
    return read


def fore(side, y):
    return Tube([(side * 0.27, -0.32, 1.24, 0.24), (side * 0.38, (y - 0.2) / 2, 1.0, 0.235), (side * 0.445, y + 0.21, 0.76, 0.2), (side * 0.445, y + 0.13, 0.5, 0.18), (side * OUT, y + 0.05, 0.25, 0.14), (side * OUT, y - 0.01, 0.12, 0.14)], 60)


def hind(side, y):
    return Tube([(side * 0.2, 0.5, 1.0, 0.24), (side * 0.33, (y + 0.36) / 2, 0.84, 0.25), (side * 0.42, y - 0.14, 0.66, 0.195), (side * 0.425, y + 0.08, 0.5, 0.14), (side * OUT, y + 0.24, 0.39, 0.098), (side * OUT, y + 0.14, 0.24, 0.092), (side * OUT, y + 0.02, 0.12, 0.115)], 60)


LIMBS = [fore(*foot) for foot in FORE] + [hind(*foot) for foot in HIND]
SCALES = carved(BODY, 0.19, 1.05)
GRAIN = [carved(leg, 0.175, 0.78) for leg in LIMBS]


def toes(side, y):
    return [np.array((side * (OUT + shift), y - reach, 0.05)) for shift, reach in ((-0.18, 0.19), (-0.065, 0.265), (0.065, 0.265), (0.18, 0.18))]


def paw(P, side, y):
    base = (side * OUT, y + 0.01, 0.1)
    fingers = []
    for tip, (shift, reach) in zip(toes(side, y), ((-0.12, 0.08), (-0.045, 0.14), (0.045, 0.14), (0.12, 0.08))):
        knob = (side * (OUT + shift), y - reach, 0.115)
        fingers.append(blend(0.012, limb(P, base, knob, 0.074, 0.06), ball(P, knob, (0.062, 0.072, 0.066)), limb(P, knob, tip, 0.056, 0.042), ball(P, tip, (0.05, 0.06, 0.048))))
    return blend(0.008, blend(0.02, ball(P, base, (0.15, 0.15, 0.1)), limb(P, base, (side * OUT, y + 0.12, 0.06), 0.09, 0.06)), *fingers)


def legs(P):
    parts = []
    for leg, (side, y) in zip(LIMBS[:2], FORE):
        parts.append(blend(0.022, leg.field(P), ball(P, (side * 0.3, -0.34, 1.21), (0.205, 0.27, 0.31)), ball(P, (side * 0.45, y + 0.33, 0.82), (0.13, 0.14, 0.2)), ball(P, (side * 0.475, y + 0.12, 0.58), (0.135, 0.15, 0.19)), paw(P, side, y)))
    for leg, (side, y) in zip(LIMBS[2:], HIND):
        parts.append(blend(0.022, leg.field(P), ball(P, (side * 0.27, 0.45, 0.88), (0.2, 0.31, 0.31)), ball(P, (side * 0.435, y + 0.04, 0.56), (0.115, 0.15, 0.14)), ball(P, (side * OUT, y + 0.27, 0.4), (0.075, 0.07, 0.085)), paw(P, side, y)))
    return blend(0.02, *parts)


def trunk(P):
    return blend(0.03, BODY.field(P), ball(P, (0.19, -0.8, 1.31), (0.21, 0.22, 0.28)), ball(P, (-0.19, -0.8, 1.31), (0.21, 0.22, 0.28)))


def flesh(P):
    return blend(0.025, trunk(P), legs(P))


def read(place):
    P = place.T.astype('f')
    apart = legs(P) - trunk(P)
    along, turn, _ = BODY.where(place)
    limbs = ease(0.004, -0.004, apart)
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(along, (0, 0.12, 0.3, 0.4, 0.5, 0.75, 1), (1.05, 1.0, 0.95, 0.85, 0.85, 0.95, 0.6))
    belly = ease(wide + 0.02, wide - 0.02, front) * (1 - limbs)
    height, seed, rim = SCALES(place)
    found = [leg.where(place) for leg in LIMBS]
    reach = np.stack([away - leg._read(leg.radius, share) for leg, (share, _, away) in zip(LIMBS, found)]).argmin(0)
    for k, grain in enumerate(GRAIN):
        mine = (reach == k) & (limbs > 0.5) & (found[k][0] > 0.14)
        if mine.any():
            height[mine], seed[mine], rim[mine] = grain(place[mine])
    seam = np.maximum(ease(0.045, 0.012, np.abs(apart)), ease(0.05, 0.02, np.abs(front - wide)) * (1 - limbs))
    calm = 1 - 0.8 * ease(0.42, 0.6, clouded(place * 1.6, 41))
    return along, front, belly, limbs, height, seed, rim, seam, calm


def bands(place):
    around = np.arctan2(1.85 - place[:, 2], 0.25 - place[:, 1])
    row = around * 1.15 / PLATE + 1.4 * np.abs(place[:, 0])
    return np.floor(row), row - np.floor(row)


def relief(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, calm = read(place)
    step = bands(place)[1]
    foot = ease(0.16, 0.26, place[:, 2])
    slab = 0.02 * height + 0.013 * ease(0.0, 0.22, rim) - 0.012 * seam
    return slab * (1 - belly) * foot * (0.45 + 0.55 * calm) + belly * 0.03 * ease(0, 0.8, step) * ease(1, 0.74, step)


def weathered(place, normal, spots):
    color = mixed(SHADOW, STONE, 0.55 + 0.4 * normal[:, 2] + 0.9 * (spots - 0.5))
    color = mixed(color, tint(PALE), ease(0.3, 0.75, spots + 0.3 * normal[:, 2]) * 0.8)
    rain = fuzz(place * (16, 16, 2.2), 31)
    color = mixed(color, tint(SOIL), ease(0.55, 0.85, rain) * ease(0.35, 0.7, clouded(place * 2.7, 17)) * 0.35)
    color = mixed(color, tint(MOSS), ease(0.58, 0.76, clouded(place * 3.3, 23)) * 0.4)
    return mixed(color, tint(SOIL), np.clip(ease(0.3, 1.8, place[:, 1]) + 0.5 * (spots - 0.5), 0, 1) * 0.3)


def hide(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, calm = read(place)
    spots = clouded(place * 2.4, 3)
    color = mixed(weathered(place, normal, spots), tint(PALE), 0.3 + 0.25 * normal[:, 2])
    color = color * (1 + 0.16 * (seed - 0.5))[:, None]
    foot = ease(0.14, 0.24, place[:, 2])
    line = ease(0.13, 0.03, rim + 0.05 * (fuzz(place * 22, 6) - 0.5)) * calm * foot
    color = mixed(color, color * 0.62, ease(0.62, 0.35, height) * calm * foot * 0.6)
    color = mixed(color, tint(WHITE), ease(0.12, 0.2, rim) * ease(0.42, 0.24, rim) * ease(0.5, 0.9, height) * calm * foot * 0.5)
    color = mixed(color, tint('#2c251b'), line * 0.62)
    color = mixed(color, tint(SOIL), ease(0.42, 0.06, place[:, 2]) * limbs * 0.4)
    color = mixed(color, tint('#2c251b'), seam * 0.7)
    color = mixed(color, tint(DEEP), ease(0.33, 0.27, along + 0.04 * (spots - 0.5)) * (1 - limbs) * 0.9)
    row, step = bands(place)
    under = mixed('#5d5140', '#a08f70', 0.1 + 0.6 * step + 0.7 * (spots - 0.5))
    under = mixed(under, tint(PALE), ease(0.75, 0.95, step) * 0.4)
    under = mixed(under, under * 0.38, ease(0.16, 0.02, step) * 0.85)
    under = mixed(under, tint('#2c251b'), seam * 0.6)
    return mixed(color, under, belly)


def ribbon(line, top, widths, across, thick):
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    return sheet(line[:, None] + side[:, None] * (widths[:, None] * across)[..., None] - up[:, None] * (across**2 * 0.35 * widths[:, None])[..., None], thick)


def scutes(dice, roots, ways, tops, lengths, widths, point=0.4, thick=0.036, high=9, wide=7):
    roots, ways, tops = np.asarray(roots, float), unit(np.asarray(ways, float)), np.asarray(tops, float)
    count = len(roots)
    lengths = np.broadcast_to(np.asarray(lengths, float), (count,)) * (1 + 0.1 * dice.uniform(-1, 1, count))
    widths = np.broadcast_to(np.asarray(widths, float), (count,))
    t, x = np.linspace(0, 1, high), np.linspace(-1, 1, wide)
    outline = np.maximum((0.8 + 0.2 * ease(0, 0.3, t)) * (1 - np.clip((t - point) / (1 - point), 0, 1) ** 1.45), 0.04)
    made = [ribbon(root + way * (t * long)[:, None] - unit(top) * (0.12 * long * t**2)[:, None], top, outline * width, x, thick) for root, way, top, long, width in zip(roots, ways, tops, lengths, widths)]
    one = high * wide
    which = np.arange(count).repeat(one * 2)
    return together(*made), (np.tile(t.repeat(wide), count * 2), np.tile(x, count * 2 * high), dice.random(count)[which], lengths[which])


def plate(place, normal, along, across, shade, long):
    side = np.abs(across)
    spots = clouded(place * 3.4, 7)
    color = weathered(place, normal, spots) * (0.93 + 0.14 * shade)[:, None]
    line = fuzz(np.stack([across * 5 + shade * 31, along * 1.5, shade * 40], 1), 8)
    color = mixed(color, color * 0.72, ease(0.5, 0.3, line) * 0.4)
    color = mixed(color, color * 0.52, ease(0.4, 0.05, along) * 0.7)
    rim = np.maximum(side, along)
    color = mixed(color, tint(WHITE), ease(0.8, 0.97, rim) * ease(0.2, 0.45, along) * 0.38)
    return mixed(color, tint(MOSS), ease(0.6, 0.74, clouded(place * 5, 33)) * ease(0.8, 0.3, along) * 0.4)


def curls(dice, roots, ways, tops, lengths, widths, hands, lift=0.4, hook=3.0, thick=0.55, high=20, sides=8, flare=0.45):
    roots, ways, tops = (np.asarray(v, float) for v in (roots, unit(np.asarray(ways, float)), tops))
    count = len(roots)
    lengths = np.broadcast_to(np.asarray(lengths, float), (count,)) * (1 + 0.16 * dice.uniform(-1, 1, count))
    widths, hands, lift = (np.broadcast_to(np.asarray(v, float), (count,)) for v in (widths, hands, lift))
    t = np.linspace(0, 1, high)
    outline = np.maximum((0.55 + 0.45 * ease(0, 0.3, t)) * (1 - np.clip((t - 0.28) / 0.72, 0, 1) ** 1.25), 0.025)
    turn = np.arange(sides) * TAU / sides
    verts, faces = [], []
    for k, (root, way, top, long, half, hand, rise) in enumerate(zip(roots, ways, tops, lengths, widths * dice.uniform(0.86, 1.2, count), hands, lift)):
        sway = hand * spline([[0.5], [0.35], [-0.3], [-0.5], [-0.1], [1.2], [hook * dice.uniform(0.9, 1.1)]], high)[:, 0]
        high_up = spline([[rise + 0.2], [rise], [0.05], [0.0], [flare]], high)[:, 0]
        top = unit(top - way * (top @ way))
        flank = np.cross(top, way)
        ahead = way * (np.cos(high_up) * np.cos(sway))[:, None] + flank * (np.cos(high_up) * np.sin(sway))[:, None] + top * np.sin(high_up)[:, None]
        line = root + np.cumsum(ahead, 0) * long / high
        up = unit(top - ahead * (ahead @ top)[:, None])
        side = np.cross(up, ahead)
        crest = np.where(np.sin(turn) > 0, np.sin(turn) ** 5, 0.5 * np.sin(turn))
        ring = line[:, None] + half * outline[:, None, None] * (side[:, None] * np.cos(turn)[None, :, None] + up[:, None] * (crest * thick * 1.5)[None, :, None])
        v, f = rounded(ring)
        verts.append(v)
        faces.append(f + k * len(v))
    one = high * sides + 2
    which = np.arange(count).repeat(one)
    share = np.tile(np.concatenate([t.repeat(sides), [0, 1]]), count)
    across = np.tile(np.concatenate([np.tile(np.cos(turn), high), [0, 0]]), count)
    above = np.tile(np.concatenate([np.tile(np.sin(turn), high), [0, 0]]), count)
    return shaped('curls', np.concatenate(verts), np.concatenate(faces)), (share, across, dice.random(count)[which], lengths[which], above)


def patina(place, normal, along, across, shade, long, above):
    side = np.abs(across)
    spots, fine = clouded(place * 4.5, 7), clouded(place * 15, 9)
    color = mixed(DEEP, BRONZE, ease(0.0, 0.7, along * 0.7 + 0.3 + (spots - 0.5) * 0.7 + (shade - 0.5) * 0.5))
    color = mixed(color, tint(VERDIGRIS), ease(0.4, 0.95, along * 0.55 + 0.75 * spots + 0.3 * (shade - 0.5)) * 0.75)
    groove = np.abs((across * 1.2 + 0.5 * shade + 0.2 * np.sin(along * 6 + shade * 20)) % 1 - 0.5) * 2
    color = mixed(color, color * 0.42, ease(0.32, 0.05, groove) * ease(0.98, 0.7, along) * 0.75)
    color = mixed(color, tint(COPPER), ease(0.55, 0.7, spots * 0.6 + fine * 0.4) * ease(0.1, 0.4, above) * 0.5)
    color = mixed(color, tint(BLOOM), ease(0.75, 1.0, above) * ease(0.2, 0.5, along) * ease(0.4, 0.6, fine) * 0.28)
    color = mixed(color, tint(BLOOM), ease(0.85, 1.0, side) * ease(0.25, 0.6, along) * 0.35)
    return mixed(color, color * 0.32, ease(0.5, 0.04, along) * 0.85)


def mane(dice):
    roots, ways, tops, longs, wides, hands, rise = [], [], [], [], [], [], []
    for k, (row, long, wide, last) in enumerate(((0.025, 0.48, 0.074, 2.3), (0.065, 0.57, 0.084, 2.3), (0.11, 0.65, 0.09, 2.2), (0.158, 0.72, 0.097, 2.1), (0.208, 0.78, 0.102, 2.0), (0.265, 0.78, 0.104, 1.85), (0.325, 0.64, 0.098, 1.5))):
        gap = 1.45 * wide / BODY._read(BODY.radius, np.array([row]))[0]
        for turn in (np.arange(-9, 10) + 0.5 * (k % 2)) * gap:
            if abs(turn) > last:
                continue
            side = 1 if turn > 0.01 else -1
            out, ahead = BODY.out(row, BACK + turn)[0], BODY.ahead(np.array([row]))[0]
            roots.append(BODY.at(row, BACK + turn, -0.03)[0])
            ways.append(ahead + out * 0.34 + np.array((0, 0.16, -0.2)))
            tops.append(out)
            longs.append(long * np.interp(abs(turn), (0, 1.2, 2.3), (0.9, 1.0, 0.8)))
            wides.append(wide)
            hands.append(side * dice.uniform(0.85, 1.05))
            rise.append(dice.uniform(0.42, 0.52))
    return curls(dice, roots, ways, tops, longs, wides, hands, rise)


def plume(dice):
    roots, ways, tops, longs, wides, hands = [], [], [], [], [], []
    for k, (row, long, wide, count) in enumerate(((0.905, 0.5, 0.075, 5), (0.94, 0.64, 0.085, 5), (0.97, 0.8, 0.09, 4), (0.999, 1.02, 0.095, 3))):
        for turn in (np.arange(count) + 0.5 * (k % 2)) * TAU / count:
            out, ahead = BODY.out(row, turn)[0], BODY.ahead(np.array([row]))[0]
            roots.append(BODY.at(row, turn, -0.02)[0])
            ways.append(ahead * 0.5 + np.array((0, 0.25, 0.75)) + out * (0.6 - 0.13 * k))
            tops.append(out)
            longs.append(long)
            wides.append(wide)
            hands.append((-1) ** len(roots) * dice.uniform(0.6, 0.85))
    return curls(dice, roots, ways, tops, longs, wides, hands, 0.05, 1.7, 0.6, flare=0.8)


def armour(dice):
    roots, ways, tops, longs, wides = [], [], [], [], []

    def lay(tube, row, angle, long, wide, rise):
        out = tube.out(row, angle)[0]
        spots = tube.at(row, angle, 0.0) + out * np.linspace(0, 0.34, 58)[:, None]
        inside = np.nonzero(flesh(spots.T.astype('f')) < 0)[0]
        spot = spots[inside[-1] if len(inside) else 0]
        around = flesh((spot[:, None] + np.concatenate([np.eye(3), -np.eye(3)], 1) * 0.03).astype('f'))
        out = unit(around[:3] - around[3:])
        ahead = tube.ahead(np.array([row]))[0]
        roots.append(spot - out * 0.01)
        ways.append(unit(ahead - out * (ahead @ out)) + out * rise)
        tops.append(out)
        longs.append(long)
        wides.append(wide)

    for leg, (side, y) in zip(LIMBS[:2], FORE):
        face = 0.0 if side > 0 else np.pi
        for row, turns, size in ((0.06, (-0.5, 0.5), 0.27), (0.17, (-0.75, 0.0, 0.75), 0.27), (0.28, (-0.4, 0.4), 0.24)):
            for turn in turns:
                lay(leg, row, face + turn, size, size * 0.42, 0.24)
    for row in np.linspace(0.37, 0.87, 13):
        size = np.interp(row, (0.37, 0.5, 0.87), (0.3, 0.27, 0.15))
        lay(BODY, row, BACK, size, size * 0.36, 0.62)
    return scutes(dice, roots, ways, tops, longs, wides, 0.3, 0.042)


def swept(rings):
    count, sides = rings.shape[:2]
    k = np.arange(sides)
    after = (k + 1) % sides
    return shaped('swept', rings.reshape(-1, 3), np.concatenate([np.stack([i * sides + k, i * sides + after, (i + 1) % count * sides + after, (i + 1) % count * sides + k], 1) for i in range(count)]))


def looped(angle, lift=0.045):
    return BODY.at(0.262 + 0.058 * np.sin(angle), angle, lift)


def rope():
    angle = np.linspace(0, TAU, 241)[:-1]
    middle, out = looped(angle), BODY.out(0.262 + 0.058 * np.sin(angle), angle)
    turn = np.arange(8) * TAU / 8
    fat = 1 + 0.22 * np.sin(angle)
    parts, traits = [], []
    ahead = unit(np.roll(middle, -1, 0) - np.roll(middle, 1, 0))
    flank = np.cross(ahead, out)
    for k in range(3):
        phase = angle * 10 + k * TAU / 3
        line = middle + ((out * np.cos(phase)[:, None] + flank * np.sin(phase)[:, None]) * 0.034 * fat[:, None])
        way = unit(np.roll(line, -1, 0) - np.roll(line, 1, 0))
        side = unit(out - way * (out * way).sum(1)[:, None])
        parts.append(swept(line[:, None] + 0.043 * fat[:, None, None] * (side[:, None] * np.cos(turn)[None, :, None] + np.cross(way, side)[:, None] * np.sin(turn)[None, :, None])))
        traits.append(np.stack([angle.repeat(8) * 20, np.tile(turn, 240) + k * 2], 1))
    return together(*parts), tuple(np.concatenate(traits).T)


def straw(place, normal, along, turn):
    line = fuzz(np.stack([along * 0.35, np.cos(turn) * 5, np.sin(turn) * 5], 1), 12)
    color = mixed(HUSK, STRAW, 0.15 + 1.1 * line + 0.5 * (clouded(place * 7, 5) - 0.5))
    return mixed(color, tint('#b5a37a'), ease(0.62, 0.8, line) * 0.5)


def papers(dice):
    made = []
    for angle, size in ((1.05, 0.95), (1.75, 1.05), (2.4, 0.9)):
        out = BODY.out(0.3, angle)[0]
        flat = unit(np.array((out[0], out[1], 0)))
        side = np.cross(flat, (0, 0, 1.0))
        spot = looped(angle, 0.095)[0]
        t = np.linspace(0, 1, 13)
        shift = np.interp(t, (0, 0.3, 0.34, 0.63, 0.67, 1), (0, 0, 0.6, 0.6, 1.2, 1.2)) - 0.4
        depth = np.interp(t, (0, 0.3, 0.34, 0.63, 0.67, 1), (0.0, 0.035, 0.012, 0.05, 0.03, 0.075))
        line = spot + np.array((0, 0, -0.3 * size)) * t[:, None] + side * (shift * 0.095 * size)[:, None] + flat * depth[:, None]
        made.append(sheet(line[:, None] + side * (np.linspace(-1, 1, 5) * 0.05 * size)[None, :, None], 0.042))
    return together(*made)


def paper(place, normal):
    spots, fine = clouded(place * 9, 5), clouded(place * 24, 6)
    color = mixed('#857859', '#b8ac8c', 0.2 + 0.9 * spots)
    return mixed(color, tint('#6d5d43'), ease(0.55, 0.75, fine * 0.5 + spots * 0.5) * 0.5)


def lips(y):
    return -0.062 + 0.012 * np.sin((y + 0.2) * 16) - 0.03 * ease(-0.2, 0.05, y)


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.04), (0.165, 0.24, 0.145)),
        limb(Q, (0, -0.08, 0.015), (0, -0.35, -0.016), 0.14, 0.1),
        ball(Q, (0, -0.41, 0.0), (0.096, 0.072, 0.066)),
        ball(Q, (0.12, 0.07, -0.06), (0.085, 0.16, 0.1)))
    jaw = blend(0.03, limb(Q, (0.11, 0.09, -0.135), (0.056, -0.34, -0.135), 0.068, 0.05), limb(Q, (0, 0.06, -0.14), (0, -0.36, -0.13), 0.08, 0.05), limb(Q, (0, -0.36, -0.15), (0, -0.33, -0.22), 0.036, 0.008))
    head = blend(0.012, head, jaw)
    head = blend(0.018, head,
        limb(Q, (0.035, -0.3, 0.075), (0.145, -0.13, 0.128), 0.03, 0.052), limb(Q, (0.145, -0.13, 0.128), (0.265, 0.2, 0.26), 0.052, 0.006),
        limb(Q, (0.082, -0.33, -0.03), (0.16, 0.0, -0.045), 0.02, 0.036), limb(Q, (0.16, 0.0, -0.045), (0.275, 0.27, -0.04), 0.044, 0.006),
        limb(Q, (0.13, 0.1, -0.14), (0.2, 0.34, -0.22), 0.046, 0.006), limb(Q, (0.075, -0.24, -0.16), (0.1, -0.13, -0.235), 0.026, 0.006), limb(Q, (0.105, -0.08, -0.165), (0.145, 0.06, -0.25), 0.032, 0.006),
        limb(Q, (0, -0.37, 0.05), (0, -0.05, 0.165), 0.022, 0.038),
        ball(Q, (0.05, -0.435, 0.02), (0.032, 0.045, 0.026)))
    head = carve(0.012, head, ball(Q, (0.163, -0.155, 0.05), (0.05, 0.07, 0.025)))
    head = carve(0.008, head, ball(Q, (0.064, -0.465, 0.014), (0.012, 0.032, 0.0085)))
    return carve(0.007, head, np.maximum(np.abs(Q[2] - lips(Q[1])) - 0.004, np.maximum(Q[1] + 0.02, 0.055 - np.hypot(Q[0], np.minimum(Q[1] + 0.4, 0)))))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 6, 9)
    near, rim = cracks(place * (26, 17, 26), 4)
    color = weathered(place, normal, spots) * 0.86
    color = mixed(color, tint(SHADOW), ease(-0.02, -0.16, z + 0.03 * (spots - 0.5)) * 0.5)
    color = mixed(color, color * 0.5, ease(0.12, 0.02, rim) * 0.7)
    color = mixed(color, tint(WHITE), ease(0.3, 0.55, rim) * 0.2)
    color = mixed(color, tint(SHADOW), ease(0.0, -0.1, z) * ease(-0.2, 0.05, y) * 0.35)
    socket = ease(1.8, 1.05, np.sqrt(((x - 0.163) / 0.06) ** 2 + ((y + 0.155) / 0.1) ** 2 + ((z - 0.05) / 0.042) ** 2))
    color = mixed(color, tint('#140f0c'), socket * 0.9)
    color = mixed(color, tint('#15100d'), ease(0.015, 0.006, np.abs(z - lips(y))) * ease(0.02, -0.03, y) * 0.92)
    return mixed(color, tint('#15100d'), ease(1.4, 0.9, np.sqrt(((x - 0.064) / 0.014) ** 2 + ((y + 0.465) / 0.034) ** 2 + ((z - 0.014) / 0.01) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.155) / 0.047, (place[:, 2] - 0.05) / 0.02
    color = mixed('#c98f33', '#6b3610', ease(0.25, 0.95, np.hypot(y, z)))
    return mixed(color, tint('#0a0806'), np.maximum(ease(1.0, 0.8, np.hypot(y * 4.2, z * 0.9)), ease(0.8, 1.0, np.hypot(y, z))))


def torii():
    post = Tube([(0.11, 0.07, 0.03, 0.105), (0.155, 0.17, 0.15, 0.09), (0.18, 0.3, 0.27, 0.078), (0.18, 0.42, 0.38, 0.073), (0.172, 0.53, 0.5, 0.071)], 40)
    beam = Tube([(-0.56, 0.63, 0.69, 0.006), (-0.43, 0.56, 0.565, 0.052), (-0.24, 0.525, 0.505, 0.072), (0, 0.515, 0.49, 0.075), (0.24, 0.525, 0.505, 0.072), (0.43, 0.56, 0.565, 0.052), (0.56, 0.63, 0.69, 0.006)], 60, (0, 1, 0), 1.45)
    return together(pair(skin(post, 16)), skin(beam, 16))


def lacquer(place, normal):
    x, z = np.abs(place[:, 0]), place[:, 2]
    spots, fine = clouded(place * 6, 11), clouded(place * 17, 12)
    line = fuzz(place * (12, 40, 8), 5)
    color = mixed(LACQUER, RED, 0.25 + 0.6 * spots + 0.35 * normal[:, 2] + 0.4 * (line - 0.5))
    color = mixed(color, tint('#b04a34'), ease(0.62, 0.8, fine) * 0.35)
    color = mixed(color, tint(CHIP), ease(0.55, 0.62, 0.55 * fine + 0.45 * spots) * 0.85)
    ring = np.abs((z * 16 + 0.5 * fuzz(place * 12, 2)) % 1 - 0.5) * 2
    color = mixed(color, color * 0.5, ease(0.65, 0.95, ring) * ease(0.5, 0.25, z) * 0.7)
    color = mixed(color, tint(CHIP), ease(0.24, 0.1, z + 0.08 * (spots - 0.5)) * 0.85)
    return mixed(color, tint('#1c1716'), ease(0.42, 0.49, x + 0.05 * (fine - 0.5)) * 0.9)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, HORN, ease(-0.35, 0.4, share + 0.3 * (line - 0.5))), tint(IVORY), ease(0.6, 1.0, share) * 0.4)


def mask(dice):
    rows = [((0, y, z), (0, 1, 0.62), (0, -0.4, 1), long, half) for y, z, long, half in ((-0.4, 0.05, 0.16, 0.05), (-0.3, 0.085, 0.18, 0.058), (-0.19, 0.125, 0.2, 0.066), (-0.07, 0.16, 0.22, 0.072))]
    for side in (1, -1):
        rows += [((side * x, y, z), (side * a, b, c), (side * d, e, f), long, half) for (x, y, z), (a, b, c), (d, e, f), long, half in (
            ((0.062, -0.32, 0.055), (0.28, 1, 0.42), (0.6, -0.3, 1), 0.16, 0.044),
            ((0.145, -0.05, -0.005), (0.4, 1, 0.1), (1, -0.2, 0.3), 0.2, 0.056), ((0.165, 0.05, 0.04), (0.42, 1, 0.14), (1, -0.2, 0.3), 0.23, 0.064), ((0.155, -0.02, -0.09), (0.42, 1, -0.12), (1, -0.2, -0.1), 0.22, 0.06), ((0.14, 0.03, -0.16), (0.38, 1, -0.32), (1, -0.2, -0.4), 0.22, 0.056))]
    return scutes(dice, *zip(*rows), 0.3, 0.036)


def crown(dice):
    rows = [((0, 0.06, 0.17), (0, 1, 0.35), (0, -0.2, 1), 0.4, 0.06, 1), ((0, 0.16, 0.13), (0, 1, 0.1), (0, 0, 1), 0.42, 0.066, -1)]
    for side in (1, -1):
        rows += [((side * x, y, z), (side * a, b, c), (side * d, e, f), long, half, side * hand) for (x, y, z), (a, b, c), (d, e, f), long, half, hand in (
            ((0.15, -0.06, 0.135), (0.45, 1, 0.45), (0.4, -0.2, 1), 0.36, 0.036, -0.8),
            ((0.16, 0.12, 0.06), (0.5, 1, 0.1), (1, 0, 0.4), 0.42, 0.058, 0.9), ((0.17, 0.15, -0.04), (0.5, 1, -0.2), (1, 0, 0), 0.42, 0.06, 0.9), ((0.14, 0.12, -0.13), (0.35, 0.9, -0.6), (1, 0, -0.3), 0.38, 0.056, 0.9),
            ((0.07, 0.02, -0.18), (0.15, 0.6, -0.9), (0.3, -0.8, -0.4), 0.3, 0.046, 0.8), ((0.04, -0.16, -0.17), (0.1, 0.55, -0.9), (0.2, -0.8, -0.4), 0.22, 0.036, -0.8))]
    return curls(dice, *zip(*rows))


def build():
    dice = np.random.default_rng(11)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal, *traits: paint(HEAD.local(place), normal @ HEAD.turn, *traits)
    dragon.add('body', voxels(flesh, (-0.8, -1.2, -0.02), (0.8, 2.08, 2.45), 0.0125), hide, relief, wear=0.45)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.3, -0.56, -0.28), (0.3, 0.4, 0.3), 0.0085)), local(face), wear=0.5)
    eye = pair(voxels(lambda P: ball(P, (0.13, -0.155, 0.05), (0.044, 0.052, 0.02)), (0.06, -0.26, -0.03), (0.22, -0.04, 0.12), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    fangs = pair(locks([(0.092, -0.345, -0.035)], [(0.16, 0.06, -1)], 0.14, 0.031, 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(HORN, '#c2b596', ease(0.1, 0.5, share)), None, (strands(2)[1],), 0.3)
    dragon.add('torii', HEAD.moved(torii()), local(lacquer), wear=0.45)
    mesh, traits = mask(dice)
    dragon.add('mask', HEAD.moved(mesh), plate, None, traits, 0.45)
    mesh, traits = crown(dice)
    dragon.add('crown', HEAD.moved(mesh), patina, None, traits, 0.45)
    mesh, traits = mane(dice)
    dragon.add('mane', mesh, patina, None, traits, 0.45)
    mesh, traits = plume(dice)
    dragon.add('plume', mesh, patina, None, traits, 0.45)
    mesh, traits = armour(dice)
    dragon.add('armour', mesh, plate, None, traits, 0.45)
    mesh, traits = rope()
    dragon.add('rope', mesh, straw, None, traits, 0.4)
    dragon.add('papers', papers(dice), paper, wear=0.4)
    tips = np.array([tip for side, y in FORE + HIND for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.015, 0.008), np.tile((0, -1, 0.1), (16, 1)), 0.15, 0.034, 0.35, 0, 0.95), claw, None, (strands(16)[1], fibres(16)), 0.4)
    return dragon
