import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, rounded, shaped, skin, spline, strands, tint, together, unit, voxels

NIGHT, DEEP, INDIGO, SLATE, MIST = '#0c0e1e', '#191d40', '#303a72', '#5a6a9f', '#a9b4d0'
EMBER, RED, FLARE = '#3a0b0a', '#9a231a', '#b93e2e'
HIDE, AGED, WORN = '#f4e8cc', '#dcc598', '#a98a5e'
STRAW, HUSK, CHAFF = '#a5854c', '#4a3820', '#cfb276'
IRON, STEEL = '#1e1a1c', '#8f8272'
BARK, HORN, IVORY = '#241c1c', '#85705a', '#e6d8b8'

HEAD = Frame((0, -0.27, 2.0), pitch=0.2, size=1.02)
TILT = np.radians(50)
AXIS, RISE, SIDE = np.array((0, -np.cos(TILT), np.sin(TILT))), np.array((0, np.sin(TILT), np.cos(TILT))), np.array((1.0, 0, 0))
DRUM = np.array((0, -0.66, 0.93))
WIDE, DEEP_IN, BULGE = 0.465, 0.56, 0.105
GIRDLE = -0.45
STUDS = 20
BACK, FRONT = -np.pi / 2, np.pi / 2
OUT, FOOT = 0.66, -0.5
BAND = 0.115


def even(points, count):
    line = spline(points, 3000)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    goal = np.linspace(0, far[-1], count)
    return Tube(np.stack([np.interp(goal, far, line[:, k]) for k in range(4)], 1), count)


def on_drum(across, up, lift):
    return DRUM + SIDE * across + RISE * up + AXIS * lift


BODY = even([
    (0, -0.2, 2.0, 0.13), (0, -0.04, 2.05, 0.165), (0, 0.12, 1.99, 0.18), (0, 0.22, 1.84, 0.2), (0, 0.24, 1.64, 0.24), (0, 0.18, 1.39, 0.34), (0, 0.16, 1.1, 0.41),
    (0, 0.28, 0.82, 0.42), (0, 0.42, 0.54, 0.42), (0.02, 0.74, 0.35, 0.31), (0.08, 1.04, 0.235, 0.215), (0.22, 1.3, 0.185, 0.17), (0.43, 1.46, 0.18, 0.142), (0.62, 1.45, 0.25, 0.12), (0.7, 1.33, 0.42, 0.098), (0.66, 1.22, 0.62, 0.07),
], 420)

KEEL = even(np.column_stack([BODY.at(np.linspace(0, 1, 40), FRONT, -0.2 * BODY._read(BODY.radius, np.linspace(0, 1, 40))), np.full(40, 0.1)]), 420)


def rowof(*place):
    return float(BODY.where(np.array([place]))[0][0])


NAPE, SHOULDER, CHEST, WAIST, RUMP, ROOT = rowof(0, 0.12, 1.99), rowof(0, 0.24, 1.64), rowof(0, 0.16, 1.1), rowof(0, 0.42, 0.54), rowof(0.02, 0.74, 0.35), rowof(0.22, 1.3, 0.185)
WIDTHS = (0, NAPE, SHOULDER, CHEST, RUMP, 1), (1.05, 1.0, 0.95, 0.85, 0.8, 0.8)

PALM, WRIST = on_drum(0.35, 0.21, 0.07), on_drum(0.415, 0.34, 0.15)
HAND, SPREAD = np.radians(16), np.radians(30)


def fingers(side):
    made = []
    for k in (-1, 0, 1):
        turn = HAND + k * SPREAD
        way = -np.sin(turn) * SIDE * side - np.cos(turn) * RISE
        palm = PALM * (side, 1, 1)
        made.append((palm + way * 0.13 + AXIS * 0.008, palm + way * 0.245 - AXIS * 0.026, way))
    return made


def toes(side):
    return [np.array((side * (OUT + shift), FOOT - reach, 0.05)) for shift, reach in ((-0.14, 0.2), (0.0, 0.275), (0.145, 0.2))]


def fore(side):
    return even([(side * 0.22, 0.06, 1.42, 0.2), (side * 0.4, 0.05, 1.29, 0.225), (side * 0.545, 0.04, 1.14, 0.185), (side * 0.62, -0.03, 1.035, 0.15), (side * 0.585, -0.21, 1.075, 0.15), (side * 0.5, -0.38, 1.17, 0.12), (*(WRIST * (side, 1, 1)), 0.09), (*(PALM * (side, 1, 1)), 0.075)], 80)


def hind(side):
    return even([(side * 0.26, 0.34, 0.5, 0.28), (side * 0.47, 0.06, 0.56, 0.27), (side * 0.63, -0.25, 0.58, 0.175), (side * 0.685, -0.2, 0.36, 0.135), (side * 0.68, -0.13, 0.185, 0.105), (side * 0.67, -0.3, 0.115, 0.1), (side * OUT, FOOT, 0.1, 0.11)], 80)


LIMBS = [fore(1), fore(-1), hind(1), hind(-1)]


def scaled(tube, around, stretch):
    pace = tube.length / (tube.count - 1)
    rows = np.cumsum(pace / (np.maximum(tube.radius, 0.06) * TAU / around * stretch * 0.5))

    def read(place):
        along, turn, _ = tube.where(place)
        row, column = tube._read(rows, along), turn / TAU * around
        best, seed, rim = np.full(len(place), -1.0), np.zeros(len(place)), np.zeros(len(place))
        for back in range(3):
            line = np.floor(row) - back
            shift = 0.5 * (line % 2)
            cell = np.floor(column + shift)
            x = np.abs(column + shift - cell - 0.5) * 2
            y = (row - line) / 2
            edge = 1 - (x**1.8 + np.clip((y - 0.3) / 1.0, 0, 9) ** 1.7) ** 0.58
            newer = (edge > 0) & (y > best)
            best = np.where(newer, y, best)
            seed = np.where(newer, (line * 7.13 + (cell % around) * 3.71) % 1, seed)
            rim = np.where(newer, edge, rim)
        return best / 1.35, seed, rim
    return read


SCALES = scaled(BODY, 20, 1.2)
GRAIN = [scaled(leg, 12, 1.1) for leg in LIMBS]


def paw(P, side):
    base = (side * OUT, FOOT, 0.1)
    made = []
    for tip, (shift, reach) in zip(toes(side), ((-0.1, 0.09), (0.0, 0.14), (0.1, 0.09))):
        knob = (side * (OUT + shift), FOOT - reach, 0.115)
        made.append(blend(0.012, limb(P, base, knob, 0.076, 0.064), ball(P, knob, (0.064, 0.075, 0.068)), limb(P, knob, tip, 0.058, 0.045), ball(P, tip, (0.052, 0.064, 0.05))))
    return blend(0.008, ball(P, base, (0.14, 0.15, 0.105)), *made)


def hand(P, side):
    palm, wrist = PALM * (side, 1, 1), WRIST * (side, 1, 1)
    made = [blend(0.01, limb(P, palm, knob, 0.055, 0.045), ball(P, knob, 0.048), limb(P, knob, tip, 0.042, 0.035)) for knob, tip, _ in fingers(side)]
    return blend(0.008, blend(0.03, ball(P, palm, (0.098, 0.09, 0.08)), limb(P, wrist, palm, 0.088, 0.08)), *made)


def legs(P):
    parts = []
    for k, side in enumerate((1, -1)):
        parts.append(blend(0.025, LIMBS[k].field(P), ball(P, (side * 0.4, 0.03, 1.29), (0.2, 0.235, 0.25)), ball(P, (side * 0.62, 0.0, 1.05), (0.11, 0.12, 0.12)), ball(P, (side * 0.6, -0.18, 1.09), (0.125, 0.17, 0.125)), hand(P, side)))
        parts.append(blend(0.03, LIMBS[k + 2].field(P), ball(P, (side * 0.4, 0.14, 0.5), (0.25, 0.38, 0.33)), ball(P, (side * 0.64, -0.25, 0.59), (0.13, 0.13, 0.13)), ball(P, (side * 0.7, -0.14, 0.38), (0.11, 0.12, 0.15)), ball(P, (side * 0.68, -0.08, 0.15), (0.08, 0.09, 0.1)), paw(P, side)))
    return blend(0.02, *parts)


def trunk(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    return blend(0.08, BODY.field(P), ball(Q, (0.16, -0.05, 1.22), (0.25, 0.27, 0.27)), ball(P, (0, 0.02, 0.72), (0.41, 0.42, 0.42)), limb(P, DRUM - AXIS * 0.66, DRUM - AXIS * 0.52, 0.34, 0.45))


def flesh(P):
    return blend(0.07, trunk(P), legs(P))


def slope(spot):
    near = flesh((spot[:, :, None] + np.concatenate([np.eye(3), -np.eye(3)], 1)[None] * 0.03).transpose(1, 0, 2).reshape(3, -1).astype('f')).reshape(len(spot), 6)
    return unit((near[:, :3] - near[:, 3:]).astype(float))


def knuckled(place, bare, reach):
    away = place - DRUM
    step = np.where(reach < 2, -(away @ RISE) - 0.25 * np.abs(np.abs(place[:, 0]) - 0.3), -place[:, 1] - 0.3 * np.abs(np.abs(place[:, 0]) - OUT)) / 0.047 % 1
    return step, bare * np.where(reach < 2, ease(0.05, 0.085, away @ AXIS), ease(0.07, 0.12, place[:, 2]))


def read(place):
    P = place.T.astype('f')
    apart = legs(P) - trunk(P)
    along, turn, _ = BODY.where(place)
    limbs = ease(0.006, -0.006, apart)
    front = np.abs((turn - FRONT + np.pi) % TAU - np.pi)
    wide = np.interp(along, *WIDTHS)
    belly = ease(wide + 0.02, wide - 0.02, front) * (1 - limbs)
    height, seed, rim = SCALES(place)
    found = [leg.where(place) for leg in LIMBS]
    reach = np.stack([away - leg._read(leg.radius, share) for leg, (share, _, away) in zip(LIMBS, found)]).argmin(0)
    share = np.choose(reach, [f[0] for f in found])
    for k, grain in enumerate(GRAIN):
        mine = (reach == k) & (limbs > 0.5)
        if mine.any():
            height[mine], seed[mine], rim[mine] = grain(place[mine])
    bare = limbs * np.where(reach < 2, ease(0.84, 0.9, share), ease(0.8, 0.87, share))
    row = KEEL.where(place)[0] * KEEL.length / BAND + 0.45 * front**2
    seam = np.maximum(ease(0.03, 0.006, np.abs(apart)), ease(0.05, 0.02, np.abs(front - wide)) * (1 - limbs))
    clear = np.where(belly > 0.5, 1, ease(0.008, 0.05, np.abs(apart))) * (1 - bare)
    return along, front, belly, limbs, height, seed, rim, seam, row - np.floor(row), clear, share, *knuckled(place, bare, reach)


def relief(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, step, clear, share, joint, top = read(place)
    fine = 0.008 * height + 0.005 * ease(0.0, 0.25, rim) - 0.003 * seam
    edge = ease(0.0, 0.3, np.interp(along, *WIDTHS) - front)
    return 0.009 * top * ease(0, 0.75, joint) * ease(1, 0.84, joint) + fine * (1 - belly) * clear + belly * edge * 0.028 * ease(0, 0.8, step) * ease(1, 0.84, step)


def indigo(place, normal, spots):
    color = mixed(DEEP, INDIGO, 0.72 + 0.3 * normal[:, 2] + 0.9 * (spots - 0.5))
    return mixed(color, tint(SLATE), ease(0.35, 0.85, spots + 0.15 * normal[:, 2]) * 0.4)


def hide(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, step, clear, share, joint, top = read(place)
    spots = clouded(place * 2.1, 3)
    color = indigo(place, normal, spots)
    flank = ease(2.5, 1.0, front) * (1 - limbs)
    color = mixed(color, tint(SLATE), flank * 0.55)
    color = mixed(color, tint(DEEP), ease(1.9, 2.9, front) * (1 - limbs) * 0.75)
    color = mixed(color, tint(SLATE), limbs * ease(0.55, 0.15, share) * 0.4)
    color = mixed(color, tint(DEEP), limbs * ease(0.5, 0.95, share + 0.15 * (spots - 0.5)) * 0.45)
    color = mixed(color, tint(DEEP), ease(0.5, 0.05, place[:, 2] + 0.2 * (spots - 0.5)) * 0.45)
    color = color * (1 + 0.16 * (seed - 0.5))[:, None]
    color = mixed(color, color * 0.62, ease(0.66, 0.3, height) * clear * 0.6)
    color = mixed(color, tint(MIST), ease(0.12, 0.2, rim) * ease(0.44, 0.26, rim) * ease(0.5, 0.95, height) * clear * 0.5)
    color = mixed(color, tint(NIGHT), ease(0.11, 0.02, rim) * clear * 0.72)
    color = mixed(color, tint(SLATE), top * ease(0.45, 0.85, joint) * 0.4)
    color = mixed(color, tint(NIGHT), top * ease(0.2, 0.03, joint) * 0.7)
    color = mixed(color, tint(NIGHT), seam * 0.25)
    under = mixed('#56618a', '#a0a8c0', 0.1 + 0.75 * step + 0.6 * (spots - 0.5))
    under = mixed(under, tint('#ccd3e2'), ease(0.66, 0.9, step) * 0.6)
    under = mixed(under, tint(NIGHT), ease(0.17, 0.02, step) * 0.8)
    under = mixed(under, tint(DEEP), ease(WAIST, ROOT, along) * 0.4)
    under = mixed(under, tint(NIGHT), seam * 0.5)
    return mixed(color, under, belly)


def flames(dice, roots, ways, tops, lengths, widths, hands, lift=0.3, flare=0.3, thick=0.5, high=18, sides=8):
    roots, ways, tops = np.asarray(roots, float), unit(np.asarray(ways, float)), np.asarray(tops, float)
    count = len(roots)
    lengths, widths, hands, lift = (np.broadcast_to(np.asarray(v, float), (count,)) for v in (lengths, widths, hands, lift))
    t, turn = np.linspace(0, 1, high), np.arange(sides) * TAU / sides
    outline = np.maximum(np.interp(t, (0, 0.12, 0.3, 0.5, 0.72, 0.88, 1), (0.6, 0.85, 1, 0.88, 0.5, 0.24, 0.02)), 0.02)
    crest = np.where(np.sin(turn) > 0, np.sin(turn) ** 3, 0.5 * np.sin(turn))
    verts, faces = [], []
    for k, (root, way, top, long, half, side_way, rise) in enumerate(zip(roots, ways, tops, lengths, widths, hands, lift)):
        sway = side_way * spline([[0.1], [0.55], [0.15], [-0.65], [-0.55], [0.5]], high)[:, 0]
        high_up = spline([[rise + 0.25], [rise], [rise * 0.5], [rise * 0.6], [flare]], high)[:, 0]
        top = unit(top - way * (top @ way))
        flank = np.cross(top, way)
        ahead = way * (np.cos(high_up) * np.cos(sway))[:, None] + flank * (np.cos(high_up) * np.sin(sway))[:, None] + top * np.sin(high_up)[:, None]
        line = root + np.cumsum(ahead, 0) * long / high
        up = unit(top - ahead * (ahead @ top)[:, None])
        ring = line[:, None] + half * outline[:, None, None] * (np.cross(up, ahead)[:, None] * np.cos(turn)[None, :, None] + up[:, None] * (crest * thick * 1.3)[None, :, None])
        v, f = rounded(ring)
        verts.append(v)
        faces.append(f + k * len(v))
    one = high * sides + 2
    share = np.tile(np.concatenate([t.repeat(sides), [0, 1]]), count)
    across = np.tile(np.concatenate([np.tile(np.cos(turn), high), [0, 0]]), count)
    above = np.tile(np.concatenate([np.tile(np.sin(turn), high), [0, 0]]), count)
    return shaped('flames', np.concatenate(verts), np.concatenate(faces)), (share, across, above, dice.random(count).repeat(one))


def blaze(place, normal, share, across, above, shade):
    spots, side = clouded(place * 5, 7), np.abs(across)
    line = fuzz(np.stack([across * 4 + shade * 31, share * 1.6, shade * 40], 1), 8)
    color = mixed(DEEP, INDIGO, 0.1 + 1.1 * share + 0.7 * (spots - 0.5) + 0.3 * (shade - 0.5))
    hot = ease(0.47, 0.65, share + 0.26 * (line - 0.5) + 0.1 * (1 - side) - 0.05)
    color = mixed(color, mixed(RED, FLARE, ease(0.7, 1.0, share) * 0.8 + 0.3 * (spots - 0.5)), hot)
    color = mixed(color, color * 0.5, ease(0.45, 0.25, line) * ease(0.95, 0.7, share) * 0.55)
    color = mixed(color, mixed(SLATE, '#d27257', hot), np.maximum(ease(0.82, 0.98, side), ease(0.85, 1.0, above) * 0.6) * ease(0.15, 0.4, share) * 0.5)
    return mixed(color, tint(NIGHT), ease(0.35, 0.02, share) * 0.8)


def mane(dice):
    rows = []
    u, k = 0.035 / BODY.length, 0
    while u < SHOULDER + 0.2 / BODY.length:
        far = u / (SHOULDER + 0.2 / BODY.length)
        half, long = np.interp(far, (0, 0.6, 1), (0.076, 0.094, 0.1)), np.interp(far, (0, 0.5, 1), (0.44, 0.56, 0.54))
        gap, last = 1.5 * half / BODY._read(BODY.radius, np.array([u]))[0], np.interp(far, (0, 0.5, 1), (1.75, 1.7, 1.25))
        for turn in (np.arange(-9, 10) + 0.5 * (k % 2)) * gap:
            if abs(turn) < last:
                out, ahead = BODY.out(u, BACK + turn)[0], BODY.ahead(np.array([u]))[0]
                hand = (1 if turn > 0.01 else -1) * dice.uniform(0.8, 1.1)
                rows.append((BODY.at(u, BACK + turn, -0.025)[0], ahead + out * 0.6 + np.array((0, 0.25, 0.1)), out, long * dice.uniform(0.88, 1.1), half, hand))
        u += 0.13 / BODY.length
        k += 1
    return flames(dice, *zip(*rows), 0.32, 0.75)


def crest(dice):
    rows = []
    for k, u in enumerate(np.linspace(SHOULDER + 0.25 / BODY.length, 0.93, 21)):
        spot = BODY.at(u, BACK)[0]
        if 0.98 < spot[2] < 1.4:
            continue
        long = np.interp(u, (SHOULDER, WAIST, ROOT, 1), (0.4, 0.4, 0.3, 0.24))
        out, ahead = BODY.out(u, BACK)[0], BODY.ahead(np.array([u]))[0]
        rows.append((spot - out * 0.03, ahead + out * 0.75, out, long, long * 0.235, (-1) ** k * 0.55))
    return flames(dice, *zip(*rows), 0.3, 0.5, 0.75)


def plume(dice):
    rows = []
    for k, (u, long, half, count) in enumerate(((0.925, 0.46, 0.08, 4), (0.96, 0.58, 0.092, 4), (0.995, 0.74, 0.1, 3))):
        for turn in (np.arange(count) + 0.5 * (k % 2)) * TAU / count:
            out, ahead = BODY.out(u, turn)[0], BODY.ahead(np.array([u]))[0]
            rows.append((BODY.at(u, turn, -0.025)[0], ahead + out * (0.62 - 0.18 * k), out, long, half, (-1) ** len(rows)))
    return flames(dice, *zip(*rows), 0.2, 0.55, 0.6)


def spurs(dice):
    rows = []
    for side in (1, -1):
        for place, way, top, long, half in (((0.66, 0.06, 1.1), (0.45, 1, 0.45), (1, -0.3, 0.3), 0.3, 0.062), ((0.68, 0.05, 1.01), (0.4, 1, -0.05), (1, -0.3, -0.2), 0.24, 0.054), ((0.72, -0.02, 0.24), (0.25, 1, 0.75), (1, -0.3, 0), 0.24, 0.052)):
            rows.append(((side * place[0], *place[1:]), (side * way[0], *way[1:]), (side * top[0], *top[1:]), long, half, side * 0.8))
    return flames(dice, *zip(*rows), 0.15, 0.3, 0.6)


def drummed(place):
    away = place - DRUM
    deep, up = away @ AXIS, away @ RISE
    return deep, np.hypot(away[:, 0], up), np.arctan2(up, away[:, 0])


def girth(deep):
    return WIDE + BULGE * (1 - ((deep + DEEP_IN / 2) / (DEEP_IN / 2)) ** 2)


BANDS = ((-0.365, 0.02), (-0.53, 0.02))


def barrel(P):
    deep, far, _ = drummed(P.T)
    shell = -blend(0.03, girth(deep) - far, DEEP_IN / 2 - np.abs(deep + DEEP_IN / 2))
    bands = [np.maximum(np.abs(deep - at) - half, np.abs(far - girth(deep)) - 0.016) for at, half in BANDS]
    return blend(0.008, shell, *bands).astype('f')


def lacquer(place, normal):
    deep, far, angle = drummed(place)
    spots, fine = clouded(place * 5, 11), clouded(place * 17, 12)
    ring = np.stack([np.cos(angle), np.sin(angle)], 1)
    grain = fuzz(np.column_stack([ring * (17 + 2 * fuzz(place * 3, 4))[:, None], deep * 2.6]), 5)
    thin = fuzz(np.column_stack([ring * 46, deep * 4]), 6)
    color = mixed(EMBER, RED, 0.55 + 0.75 * spots + 0.5 * (grain - 0.5))
    color = mixed(color, tint(FLARE), ease(0.55, 0.85, grain) * 0.5)
    color = mixed(color, tint(EMBER), np.maximum(ease(0.36, 0.2, grain), ease(0.3, 0.16, thin) * 0.7) * 0.75)
    color = mixed(color, tint(EMBER), ease(0.05, 0.0, np.abs(deep - GIRDLE) - 0.05) * 0.5)
    for at, half in BANDS:
        gap = np.abs(deep - at) - half
        color = mixed(color, tint(EMBER), ease(0.03, 0.004, gap) * 0.7)
        color = mixed(color, mixed(IRON, '#4a403e', 0.2 + 0.9 * fine), ease(0.004, 0.0, gap))
    hem = -0.078 - 0.012 * np.cos(angle * STUDS)
    color = mixed(color, tint(EMBER), ease(hem - 0.022, hem - 0.004, deep) * 0.55)
    leather = mixed(AGED, HIDE, 0.75 + 0.9 * (spots - 0.5) + 0.5 * (fine - 0.5))
    pull = fuzz(np.column_stack([ring * 15, far * 2]), 9)
    leather = mixed(leather, tint(AGED), ease(0.5, 0.75, pull) * ease(0.24, 0.42, far) * 0.6)
    leather = mixed(leather, tint(AGED), ease(0.34, 0.45, far) * 0.55)
    leather = mixed(leather, tint(WORN), ease(0.25, 0.04, far + 0.14 * (spots - 0.5)) * (0.3 + 0.35 * ease(0.4, 0.65, fine)))
    leather = mixed(leather, tint(WORN), ease(0.008, 0.002, np.abs(far - 0.385)) * 0.45)
    near = np.hypot((((angle / TAU * STUDS + 0.5) % 1) - 0.5) * TAU / STUDS * 0.45, far - 0.442 + np.minimum(deep + 0.02, 0))
    leather = mixed(leather, tint('#7c6142'), ease(0.065, 0.035, near) * ease(0.36, 0.41, far) * 0.75)
    return mixed(color, leather, ease(hem - 0.003, hem + 0.003, deep))


def nails():
    made = [on_drum(np.cos(a) * 0.443, np.sin(a) * 0.443, -0.004) for a in np.arange(STUDS) * TAU / STUDS]
    return voxels(lambda P: np.min([ball(P, spot, 0.034) for spot in made], 0), DRUM - 0.62, DRUM + 0.62, 0.0095)


def metal(place, normal):
    face = normal @ AXIS
    return mixed(mixed(IRON, '#51443c', 0.3 + 0.9 * clouded(place * 19, 5)), tint(STEEL), ease(0.72, 0.98, face) * 0.75)


def twisted(points, radius, plies=2):
    tube = even([(*p, 0.01) for p in points], max(24, int(len(points) * 7)))
    count = int(tube.length / 0.022)
    share = np.linspace(0, 1, count)
    turns = max(1, round(tube.length / 0.34))
    made, traits = [], []
    for k in range(plies):
        line = tube.at(share, share * turns * TAU + k * TAU / plies, radius * 0.5 * (plies > 1) - 0.01)
        made.append(skin(Tube(np.column_stack([line, np.full(count, radius * (0.7 if plies > 1 else 1))]), count), 8))
        traits.append(np.stack([np.concatenate([(share * tube.length).repeat(8), [0, tube.length]]) * 9 + k * 31, np.concatenate([np.tile(np.arange(8) * TAU / 8, count), [0, 0]])], 1))
    return together(*made), np.concatenate(traits)


def pressed(points, lift):
    line = even([(*p, 0.01) for p in points], 46).middle
    for k in range(14):
        line = line + slope(line) * np.clip(lift - flesh(line.T.astype('f')), 0, 0.06)[:, None]
        if k < 11:
            line[1:-1] = 0.5 * line[1:-1] + 0.25 * (line[:-2] + line[2:])
    return line


def rope():
    made = []
    for side in (1, -1):
        tall, low = np.radians(54), np.radians(188)
        start = on_drum(np.cos(tall) * 0.55, np.sin(tall) * 0.55, GIRDLE + 0.02)
        end = on_drum(np.cos(low) * 0.57, np.sin(low) * 0.57, GIRDLE)
        path = [start, (0.33, -0.27, 1.27), (0.31, -0.2, 1.46), (0.29, 0.0, 1.62), (0.27, 0.24, 1.6), (0.14, 0.5, 1.38), (-0.02, 0.6, 1.2), (-0.22, 0.6, 1.02), (-0.44, 0.47, 0.88), (-0.56, 0.24, 0.84), (-0.6, 0.0, 0.84), (-0.6, -0.22, 0.74), end]
        made.append(twisted(pressed(np.array(path) * (side, 1, 1), 0.045 if side > 0 else 0.07), 0.062))
        for angle in (tall, np.pi - low):
            middle, out = on_drum(side * np.cos(angle) * 0.56, np.sin(angle) * 0.56, GIRDLE), side * np.cos(angle) * SIDE + np.sin(angle) * RISE
            spin = np.linspace(0, TAU * 1.9, 40)
            along = np.cross(AXIS, out)
            made.append(twisted([middle + 0.085 * (out * np.cos(a) + AXIS * np.sin(a)) + along * (a / TAU - 0.95) * 0.085 for a in spin], 0.042, 1))
    ring = np.linspace(0, TAU, 50)
    made.append(twisted([on_drum(np.cos(a) * (girth(GIRDLE) + 0.02), np.sin(a) * (girth(GIRDLE) + 0.02), GIRDLE) for a in ring], 0.05))
    knot = np.array((0, 0.62, 1.2))
    spin = np.linspace(0, TAU * 1.9, 40)
    made.append(twisted([knot + np.array((0.045 * (a / TAU - 0.95), 0.095 * np.cos(a) - 0.01, 0.125 * np.sin(a))) for a in spin], 0.046, 1))
    return together(*(mesh for mesh, _ in made)), tuple(np.concatenate([traits for _, traits in made]).T)


def straw(place, normal, along, turn):
    line = fuzz(np.stack([along * 0.3, np.cos(turn) * 4, np.sin(turn) * 4], 1), 12)
    color = mixed(HUSK, STRAW, 0.3 + 1.0 * line + 0.5 * (clouded(place * 6, 5) - 0.5))
    return mixed(color, tint(CHAFF), ease(0.58, 0.8, line) * 0.55)


EYE = (0.163, -0.15, 0.05)


def lips(y):
    return np.interp(y, (-0.5, -0.42, -0.3, -0.14, 0.02), (-0.06, -0.078, -0.064, -0.088, -0.062))


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.045), (0.178, 0.24, 0.15)),
        limb(Q, (0, -0.08, 0.018), (0, -0.33, -0.012), 0.135, 0.094),
        ball(Q, (0, -0.4, -0.006), (0.088, 0.075, 0.06)),
        ball(Q, (0.12, 0.05, -0.055), (0.085, 0.155, 0.095)))
    jaw = blend(0.028, limb(Q, (0.112, 0.08, -0.13), (0.048, -0.33, -0.132), 0.06, 0.046), limb(Q, (0, 0.06, -0.135), (0, -0.36, -0.13), 0.078, 0.046))
    head = blend(0.01, head, jaw)
    head = blend(0.016, head,
        limb(Q, (0.04, -0.33, 0.058), (0.115, -0.2, 0.105), 0.016, 0.036), limb(Q, (0.115, -0.2, 0.105), (0.185, -0.04, 0.15), 0.034, 0.038), limb(Q, (0.19, -0.04, 0.15), (0.27, 0.16, 0.245), 0.04, 0.007),
        limb(Q, (0.08, -0.31, -0.035), (0.165, -0.04, -0.03), 0.016, 0.034), limb(Q, (0.165, -0.04, -0.03), (0.255, 0.2, -0.05), 0.038, 0.007),
        limb(Q, (0.115, 0.07, -0.14), (0.175, 0.27, -0.22), 0.045, 0.007), limb(Q, (0.07, -0.2, -0.155), (0.1, -0.08, -0.225), 0.028, 0.007),
        limb(Q, (0, -0.38, 0.045), (0, -0.04, 0.17), 0.018, 0.034),
        limb(Q, (0.03, -0.43, 0.028), (0.08, -0.36, 0.036), 0.019, 0.022),
        limb(Q, (0, -0.37, -0.15), (0, -0.31, -0.235), 0.034, 0.008))
    head = carve(0.01, head, ball(Q, (0.19, -0.155, 0.048), (0.048, 0.072, 0.03)))
    head = blend(0.006, head, limb(Q, (0.13, -0.225, 0.058), (0.17, -0.15, 0.086), 0.012, 0.016), limb(Q, (0.17, -0.15, 0.086), (0.192, -0.075, 0.056), 0.016, 0.011), limb(Q, (0.135, -0.22, 0.03), (0.182, -0.095, 0.02), 0.011, 0.013))
    head = carve(0.006, head, limb(Q, (0.046, -0.466, 0.002), (0.088, -0.4, 0.03), 0.0075, 0.006))
    return carve(0.006, head, np.maximum(np.abs(Q[2] - lips(Q[1])) - 0.0045, np.maximum(Q[1] + 0.01, 0.05 - np.hypot(Q[0], np.minimum(Q[1] + 0.39, 0)))))


def plates(place):
    x, y = np.abs(place[:, 0]), place[:, 1]
    step = (y * 15 - 5 * x) % 1
    return step, ease(0.062, 0.045, x - 0.12 * (y + 0.38)) * ease(0.05, 0.08, place[:, 2] - 0.3 * (y + 0.38) * 0.9 + 0.02) * ease(-0.4, -0.36, y) * ease(0.05, 0.0, y)


def brow(place, normal):
    step, mask = plates(HEAD.local(place))
    return mask * 0.011 * ease(0.0, 0.75, step) * ease(1, 0.86, step)


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    rim = cracks(place * (17, 12, 17), 4)[1]
    color = indigo(place, normal, spots)
    color = mixed(color, tint(SLATE), ease(-0.05, -0.35, y) * 0.35)
    color = mixed(color, tint('#8c9ac4'), ease(-0.04, -0.13, z + 0.03 * (spots - 0.5)) * 0.75)
    step, mask = plates(place)
    color = mixed(color, tint(NIGHT), ease(0.14, 0.03, rim) * (1 - mask) * ease(-0.47, -0.3, y) * 0.6)
    color = mixed(color, tint(MIST), ease(0.16, 0.26, rim) * ease(0.5, 0.3, rim) * (1 - mask) * ease(-0.3, -0.1, y) * 0.2)
    color = mixed(color, tint(NIGHT), mask * ease(0.2, 0.03, step) * 0.7)
    color = mixed(color, tint(MIST), mask * ease(0.6, 0.85, step) * 0.35)
    ridge = np.abs(z - np.interp(y, (-0.33, -0.2, -0.04, 0.16), (0.07, 0.13, 0.178, 0.25)))
    color = mixed(color, tint(MIST), ease(0.03, 0.008, ridge) * ease(0.05, 0.08, x) * 0.5)
    color = mixed(color, tint(MIST), ease(0.03, 0.014, np.abs(z - lips(y) - 0.022)) * ease(0.0, -0.1, y) * 0.35)
    socket = ease(1.6, 1.0, np.sqrt(((x - 0.18) / 0.06) ** 2 + ((y - EYE[1]) / 0.082) ** 2 + ((z - EYE[2]) / 0.036) ** 2))
    color = mixed(color, tint('#080a16'), socket * 0.92)
    color = mixed(color, tint('#080a16'), ease(0.015, 0.006, np.abs(z - lips(y))) * ease(0.02, -0.03, y) * 0.92)
    hole = limb(np.stack([x, y, z]), (0.046, -0.466, 0.002), (0.088, -0.4, 0.03), 0.0085, 0.006)
    color = mixed(color, tint(MIST), ease(0.026, 0.01, hole) * 0.4)
    return mixed(color, tint('#080a16'), ease(0.005, 0.0, hole) * 0.95)


def gaze(place, normal):
    y, z = (place[:, 1] - EYE[1]) / 0.05, (place[:, 2] - EYE[2]) / 0.022
    color = mixed('#e0a53a', '#7a3c10', ease(0.25, 0.95, np.hypot(y, z)))
    color = mixed(color, tint('#0a0605'), np.maximum(ease(1.0, 0.8, np.hypot(y * 3.8, z * 0.9)), ease(0.82, 1.0, np.hypot(y, z))))
    return mixed(color, tint('#fff6e6'), ease(1.15, 0.8, np.hypot((y + 0.22) / 0.16, (z - 0.38) / 0.3)))


def frill(dice):
    rows = [((0, -0.02, 0.165), (0, 1, 0.75), (0, -0.5, 1), 0.3, 0.052, 1), ((0, 0.1, 0.16), (0, 1, 0.55), (0, -0.3, 1), 0.36, 0.06, -1)]
    for side in (1, -1):
        rows += [((side * x, y, z), (side * a, b, c), (side * d, e, f), long, half, side * bend) for (x, y, z), (a, b, c), (d, e, f), long, half, bend in (
            ((0.055, 0.04, 0.16), (0.25, 1, 0.65), (0.3, -0.4, 1), 0.33, 0.052, 0.9),
            ((0.165, 0.1, 0.04), (0.75, 1, 0.25), (0.7, -0.6, 0.5), 0.36, 0.062, 0.9), ((0.165, 0.12, -0.05), (0.75, 1, -0.15), (0.8, -0.6, 0), 0.34, 0.06, 0.9), ((0.13, 0.1, -0.13), (0.55, 1, -0.6), (0.7, -0.5, -0.5), 0.28, 0.054, 0.9))]
    return flames(dice, *zip(*rows), 0.12, 0.35)


def antler(place, normal):
    far = np.linalg.norm(place - (0, 0.05, 0.12), axis=1)
    line = fuzz(place * (34, 7, 7), 5)
    color = mixed(mixed(BARK, HORN, ease(0.1, 0.34, far + 0.08 * (line - 0.5))), tint(IVORY), ease(0.3, 0.56, far + 0.08 * (line - 0.5)))
    color = mixed(color, color * 0.72, ease(0.4, 0.2, line) * 0.4)
    ring = np.abs((far * 17 + 0.4 * fuzz(place * 13, 2)) % 1 - 0.5) * 2
    return mixed(color, color * 0.5, ease(0.7, 0.95, ring) * ease(0.36, 0.2, far) * 0.7)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, HORN, ease(-0.1, 0.35, share + 0.3 * (line - 0.5))), tint(IVORY), ease(0.3, 0.75, share) * 0.9)


def talon(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(BARK, HORN, ease(0.1, 0.9, share + 0.3 * (line - 0.5)) * 0.75)


def build():
    dice = np.random.default_rng(7)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal: paint(HEAD.local(place), normal @ HEAD.turn)
    dragon.add('body', voxels(flesh, (-1.0, -0.95, -0.02), (1.05, 1.72, 2.35), 0.0125), hide, relief, wear=0.35)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.32, -0.55, -0.3), (0.32, 0.38, 0.34), 0.0085)), local(face), brow, wear=0.35)
    eye = pair(voxels(lambda P: ball(P, EYE, (0.045, 0.055, 0.025)), (0.08, -0.25, -0.02), (0.25, -0.04, 0.12), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    horn = skin(Tube([(0.1, 0.04, 0.12, 0.064), (0.19, 0.18, 0.215, 0.066), (0.3, 0.31, 0.29, 0.056), (0.39, 0.38, 0.38, 0.043), (0.425, 0.375, 0.485, 0.026), (0.415, 0.325, 0.59, 0.005)], 50), 12)
    spike = skin(Tube([(0.15, 0.06, 0.08, 0.042), (0.25, 0.18, 0.13, 0.036), (0.33, 0.3, 0.17, 0.022), (0.37, 0.38, 0.24, 0.005)], 30), 10)
    dragon.add('horns', HEAD.moved(pair(together(horn, spike))), local(antler), wear=0.25)
    fangs = pair(locks([(0.092, -0.345, -0.115)], [(0.2, -0.12, 1)], 0.125, 0.027, 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(HORN, IVORY, ease(0.1, 0.45, share)), None, (strands(2)[1],), 0.3)
    mesh, traits = frill(dice)
    dragon.add('frill', HEAD.moved(mesh), blaze, None, traits, 0.35)
    for name, made in (('mane', mane), ('crest', crest), ('plume', plume), ('spurs', spurs)):
        mesh, traits = made(dice)
        dragon.add(name, mesh, blaze, None, traits, 0.35)
    dragon.add('drum', voxels(barrel, DRUM - (0.66, 0.66, 0.95), DRUM + (0.66, 0.95, 0.66), 0.0105), lacquer, wear=0.25)
    dragon.add('studs', nails(), metal, wear=0.3)
    mesh, traits = rope()
    dragon.add('rope', mesh, straw, None, traits, 0.35)
    tips = np.array([tip for side in (1, -1) for tip in toes(side)])
    dragon.add('claws', locks(tips + (0, 0.02, 0.012), np.tile((0, -1, 0.1), (6, 1)), 0.165, 0.041, 0.35, 0, 0.95), claw, None, (strands(6)[1], fibres(6)), 0.4)
    nails_at = [(tip - way * 0.012, way - AXIS * 0.02) for side in (1, -1) for _, tip, way in fingers(side)]
    dragon.add('talons', locks(*zip(*nails_at), 0.125, 0.035, 0, 0, 0.95), talon, None, (strands(6)[1], fibres(6)), 0.4)
    return dragon
