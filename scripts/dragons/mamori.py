import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, sheet, skin, spline, strands, tint, together, unit, voxels

HOLLOW, TAN, IVORY, MILK = '#5a4630', '#a88f69', '#d6c6a5', '#efe4cc'
SEPIA, CLAY = '#7d654a', '#9c6a50'
PAPER, AGED, WORN = '#f5ecd8', '#d8c7a3', '#8f7350'
INK, DRIED = '#a52a1a', '#6e170e'
CORD, LIT, FOLD = '#a12517', '#c84a2f', '#520f0b'
BRASS, GOLD, SHINE, TARNISH = '#9c6c1a', '#dc9f22', '#f7c746', '#46300f'
BARK, HORN, TIP = '#3a2b20', '#8f7750', '#e3d6b6'
NIGHT = '#1c120d'

HEAD = Frame((0, -0.56, 2.15), pitch=0.26, size=0.96)
BELL = Frame((0, -0.79, 1.37), pitch=-0.5)
BACK, FRONT = -np.pi / 2, np.pi / 2
FORE = ((1, -0.52), (-1, -0.46))
HIND = ((1, -0.2), (-1, -0.14))
NEAR, FAR = 0.2, 0.46
BAND = 0.088


def even(points, count):
    line = spline(points, 3000)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    goal = np.linspace(0, far[-1], count)
    return Tube(np.stack([np.interp(goal, far, line[:, k]) for k in range(4)], 1), count)


BODY = even([
    (0, -0.52, 2.14, 0.1), (0, -0.36, 2.16, 0.122), (0, -0.21, 2.05, 0.13), (0, -0.14, 1.87, 0.143), (0, -0.19, 1.66, 0.185), (0, -0.34, 1.42, 0.288), (0, -0.29, 1.14, 0.312),
    (0, -0.07, 0.86, 0.275), (0, 0.16, 0.62, 0.28), (0, 0.38, 0.42, 0.262), (0.03, 0.66, 0.27, 0.19), (0.2, 0.92, 0.17, 0.145), (0.5, 1.0, 0.13, 0.12), (0.78, 0.82, 0.12, 0.108),
    (0.92, 0.48, 0.11, 0.1), (0.94, 0.08, 0.11, 0.094), (0.86, -0.34, 0.1, 0.088), (0.66, -0.72, 0.1, 0.08), (0.32, -0.95, 0.1, 0.07), (-0.06, -1.0, 0.11, 0.058), (-0.38, -0.92, 0.16, 0.046), (-0.55, -0.82, 0.28, 0.036), (-0.58, -0.84, 0.4, 0.028),
], 420)


def rowof(*place):
    return float(BODY.where(np.array([place]))[0][0])


NAPE, CHEST, WAIST, RUMP, ROOT = rowof(0, -0.15, 1.9), rowof(0, -0.34, 1.42), rowof(0, -0.07, 0.86), rowof(0, 0.38, 0.42), rowof(0.2, 0.92, 0.17)


def fore(side, y):
    return even([(side * 0.16, -0.36, 1.27, 0.16), (side * 0.24, -0.29, 1.04, 0.165), (side * 0.275, -0.23, 0.82, 0.128), (side * 0.255, -0.32, 0.6, 0.12), (side * 0.215, y + 0.1, 0.36, 0.09), (side * NEAR, y + 0.045, 0.2, 0.082), (side * NEAR, y, 0.1, 0.09)], 70)


def hind(side, y):
    return even([(side * 0.2, 0.42, 0.5, 0.2), (side * 0.3, 0.2, 0.5, 0.215), (side * 0.405, y + 0.12, 0.47, 0.145), (side * 0.45, y + 0.2, 0.28, 0.1), (side * FAR, y + 0.24, 0.14, 0.085), (side * FAR, y + 0.1, 0.09, 0.08), (side * FAR, y, 0.085, 0.085)], 70)


LIMBS = [fore(*foot) for foot in FORE] + [hind(*foot) for foot in HIND]


def scaled(tube, around, stretch):
    pace = tube.length / (tube.count - 1)
    rows = np.cumsum(pace / (np.maximum(tube.radius, 0.05) * TAU / around * stretch * 0.5))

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
            edge = 1 - (x**2.3 + np.clip((y - 0.35) / 0.95, 0, 9) ** 2.1) ** 0.45
            newer = (edge > 0) & (y > best)
            best = np.where(newer, y, best)
            seed = np.where(newer, (line * 7.13 + (cell % around) * 3.71) % 1, seed)
            rim = np.where(newer, edge, rim)
        return best / 1.35, seed, rim
    return read


SCALES = scaled(BODY, 18, 1.25)
GRAIN = [scaled(leg, 11, 1.15) for leg in LIMBS]


def toes(side, y, out):
    return [np.array((side * (out + shift), y - reach, 0.04)) for shift, reach in ((-0.09, 0.14), (0.0, 0.19), (0.09, 0.14))]


def paw(P, side, y, out):
    base = (side * out, y, 0.085)
    fingers = []
    for tip, (shift, reach) in zip(toes(side, y, out), ((-0.064, 0.065), (0.0, 0.095), (0.064, 0.065))):
        knob = (side * (out + shift), y - reach, 0.088)
        fingers.append(blend(0.01, limb(P, base, knob, 0.056, 0.05), ball(P, knob, (0.048, 0.056, 0.052)), limb(P, knob, tip, 0.044, 0.035), ball(P, tip, (0.04, 0.048, 0.039))))
    return blend(0.007, ball(P, base, (0.098, 0.11, 0.085)), *fingers)


def legs(P):
    parts = []
    for leg, (side, y) in zip(LIMBS[:2], FORE):
        parts.append(blend(0.025, leg.field(P), ball(P, (side * 0.2, -0.32, 1.2), (0.165, 0.215, 0.27)), ball(P, (side * 0.275, -0.15, 0.8), (0.062, 0.07, 0.09)), ball(P, (side * 0.275, -0.35, 0.64), (0.088, 0.105, 0.16)), ball(P, (side * NEAR, y + 0.03, 0.2), (0.088, 0.085, 0.06)), paw(P, side, y, NEAR)))
    for leg, (side, y) in zip(LIMBS[2:], HIND):
        parts.append(blend(0.03, leg.field(P), ball(P, (side * 0.27, 0.3, 0.42), (0.2, 0.33, 0.33)), ball(P, (side * 0.41, y + 0.09, 0.49), (0.115, 0.115, 0.13)), ball(P, (side * FAR, y + 0.27, 0.13), (0.07, 0.08, 0.09)), paw(P, side, y, FAR)))
    return blend(0.02, *parts)


def trunk(P):
    return blend(0.03, BODY.field(P), ball(P, (0.125, -0.47, 1.27), (0.15, 0.16, 0.22)), ball(P, (-0.125, -0.47, 1.27), (0.15, 0.16, 0.22)))


def flesh(P):
    return blend(0.035, trunk(P), legs(P))


def read(place):
    P = place.T.astype('f')
    apart = legs(P) - trunk(P)
    along, turn, _ = BODY.where(place)
    limbs = ease(0.006, -0.006, apart)
    front = np.abs((turn - FRONT + np.pi) % TAU - np.pi)
    wide = np.interp(along, (0, NAPE, CHEST, WAIST, 1), (1.05, 1.0, 0.78, 0.8, 0.8))
    belly = ease(wide + 0.025, wide - 0.025, front) * (1 - limbs)
    height, seed, rim = SCALES(place)
    found = [leg.where(place) for leg in LIMBS]
    reach = np.stack([away - leg._read(leg.radius, share) for leg, (share, _, away) in zip(LIMBS, found)]).argmin(0)
    for k, grain in enumerate(GRAIN):
        mine = (reach == k) & (limbs > 0.5)
        if mine.any():
            height[mine], seed[mine], rim[mine] = grain(place[mine])
    row = along * BODY.length / BAND + 0.45 * front**2
    seam = np.maximum(ease(0.03, 0.006, np.abs(apart)), ease(0.05, 0.02, np.abs(front - wide)) * (1 - limbs))
    clear = np.where(belly > 0.5, 1, ease(0.008, 0.05, np.abs(apart)))
    return along, front, belly, limbs, height, seed, rim, seam, row - np.floor(row), clear


def relief(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, step, clear = read(place)
    foot = ease(0.12, 0.2, place[:, 2])
    fine = 0.005 * height + 0.003 * ease(0.0, 0.25, rim) - 0.008 * seam
    return fine * (1 - belly) * foot * clear + belly * ease(0.0, 0.3, np.interp(along, (0, NAPE, CHEST, WAIST, 1), (1.05, 1.0, 0.78, 0.8, 0.8)) - front) * 0.024 * ease(0, 0.8, step) * ease(1, 0.84, step)


def ivory(place, normal, spots):
    color = mixed(TAN, IVORY, 0.72 + 0.35 * normal[:, 2] + 0.9 * (spots - 0.5))
    return mixed(color, tint(MILK), ease(0.35, 0.8, spots + 0.3 * normal[:, 2]) * 0.75)


def hide(place, normal):
    along, front, belly, limbs, height, seed, rim, seam, step, clear = read(place)
    spots = clouded(place * 2.3, 3)
    color = ivory(place, normal, spots) * (1 + 0.1 * (seed - 0.5))[:, None]
    low = np.clip(ease(0.95, 0.1, place[:, 2] + 0.12 * (spots - 0.5)) * limbs, 0, 1)
    color = mixed(color, tint(SEPIA), low * 0.5)
    color = mixed(color, tint(CLAY), ease(0.34, 0.06, place[:, 2] + 0.08 * (spots - 0.5)) * limbs * 0.45)
    color = mixed(color, tint(TAN), ease(0.15, -0.75, normal[:, 2]) * 0.55)
    foot = ease(0.1, 0.19, place[:, 2]) * clear
    calm = 0.35 + 0.65 * ease(0.62, 0.42, clouded(place * 1.7, 41))
    color = mixed(color, color * 0.72, ease(0.62, 0.3, height) * calm * foot * 0.6)
    color = mixed(color, tint(MILK), ease(0.14, 0.24, rim) * ease(0.5, 0.28, rim) * ease(0.45, 0.9, height) * foot * 0.5)
    color = mixed(color, tint(HOLLOW), ease(0.12, 0.03, rim) * calm * foot * 0.62)
    color = mixed(color, tint(SEPIA), ease(0.05, 0.0, 0.05 * clear) * (1 - belly) * 0.3)
    under = mixed('#a98f68', '#ead9b6', 0.1 + 0.75 * step + 0.6 * (spots - 0.5))
    under = mixed(under, tint(MILK), ease(0.66, 0.88, step) * 0.7)
    under = mixed(under, tint(HOLLOW), ease(0.17, 0.02, step) * 0.85)
    under = mixed(under, tint(SEPIA), ease(WAIST - 0.1, WAIST, along) * 0.5)
    under = mixed(under, tint(HOLLOW), seam * 0.55)
    return mixed(color, under, belly)


def section(row):
    turns, steps = np.linspace(-2.1, 2.1, 121), np.linspace(0, 0.6, 121)
    ways = BODY.out(row, BACK + turns)
    spots = BODY._read(BODY.middle, np.array([row])) + ways[:, None] * steps[None, :, None]
    inside = flesh(spots.reshape(-1, 3).T.astype('f')).reshape(121, 121) < 0
    hits = spots[np.arange(121), np.argmin(inside, 1)]
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(hits, axis=0), axis=1))])
    return hits, far - far[60], turns


def slope(spot):
    near = flesh((spot[:, None] + np.concatenate([np.eye(3), -np.eye(3)], 1) * 0.045).astype('f'))
    return unit((near[:3] - near[3:]).astype(float))


KNOT = np.array((0, 0.055, 1.645))
LENGTHWISE = np.array([0, 0.06, 0.2, 0.36, 0.52, 0.66, 0.79, 0.91, 1.0])


def talisman(dice, root, way, top, long, half, sag, curl, thick=0.036):
    way = unit(way - top * (way @ top))
    side = np.cross(way, top)
    t, x = LENGTHWISE[:, None], np.linspace(-1, 1, 7)
    far = np.broadcast_to(t, (9, 7)).copy()
    far[-1] += dice.uniform(-0.03, 0.012, 7)
    if dice.random() < 0.4:
        far[-1, dice.choice((0, 6))] -= 0.07
    broad = np.broadcast_to(x, (9, 7)).copy()
    broad[:, 0] += dice.uniform(0, 0.07, 9)
    broad[:, 6] -= dice.uniform(0, 0.07, 9)
    rows = root + way * (far * long)[..., None] + side * (broad * half)[..., None] + top * (0.13 * long * far + curl * long * far**3 - sag * half * x**2)[..., None]
    clear = np.where(t < 0.03, -0.03, 0.042 + 0.085 * t)
    push = np.maximum(clear - flesh(rows.reshape(-1, 3).T.astype('f')).reshape(9, 7), 0).max(1)
    push[0] = -0.03
    push[2:-1] = np.maximum(push[2:-1], (push[1:-2] + push[3:]) / 2)
    return sheet(rows + top * push[:, None, None], thick)


def papers(dice):
    made, halves, longs = [], [], []
    row, k = NAPE - 0.045, 0
    while row < 0.945:
        half = np.interp(row, (NAPE - 0.05, CHEST, RUMP, ROOT, 0.95), (0.064, 0.102, 0.112, 0.134, 0.046))
        long = (3.5 if row < ROOT - 0.03 else 2.9) * half
        limit = np.interp(row, (NAPE, CHEST - 0.03, CHEST + 0.02, WAIST, RUMP, ROOT), (1.0, 1.05, 1.32, 1.55, 1.25, 0.5))
        hits, far, turns = section(row)
        ahead = BODY.ahead(np.array([row]))[0]
        fall = np.array((0, 0, -0.45)) * ease(RUMP, WAIST, np.array([row]))
        for spot in (np.arange(-6, 7) + 0.5 * (k % 2)) * 2.05 * half if row < ROOT - 0.03 else (0.0,):
            turn = np.interp(spot, far, turns)
            if abs(turn) > limit or not far[0] < spot < far[-1]:
                continue
            root = np.array([np.interp(spot, far, hits[:, n]) for n in range(3)])
            if np.linalg.norm(root + ahead * long * 0.6 - KNOT - (0, 0, 0.1)) < 0.17:
                continue
            top = unit(0.7 * slope(root) + 0.3 * BODY.out(row, BACK + turn)[0])
            girth = max(BODY._read(BODY.radius, np.array([row]))[0], 0.07)
            made.append(talisman(dice, root - top * 0.004, ahead + fall, top, long * dice.uniform(0.96, 1.05), half, min(0.45 * half / girth, 0.55), dice.uniform(0.02, 0.1)))
            halves.append(half)
            longs.append(long)
        row += (np.interp(row, (NAPE, CHEST - 0.05, CHEST + 0.03, WAIST), (1.72, 1.5, 1.5, 1.72)) if row < ROOT - 0.03 else 1.5) * half / BODY.length
        k += 1
    count, one = len(made), 63
    which = np.arange(count).repeat(one * 2)
    return together(*made), (np.tile(LENGTHWISE.repeat(7), count * 2), np.tile(np.linspace(-1, 1, 7), count * 18), dice.permutation(count)[which] / count, np.tile(np.repeat([0.0, 1.0], one), count))


WRITING = [
    [[(0.14, 1.72, 0.05), (0.02, 2.05, 0.17), (-0.06, 2.55, 0.1), (0.06, 3.2, 0.03)], [(0.2, 2.02, 0.12), (0.62, 1.84, 0.04)], [(0.14, 2.5, 0.07), (0.6, 2.46, 0.14)], [(-0.1, 2.74, 0.05), (-0.34, 2.98, 0.13), (-0.62, 3.04, 0.04)]],
    [[(-0.44, 1.84, 0.13), (0.2, 1.8, 0.08), (0.26, 2.02, 0.15), (-0.2, 2.3, 0.05), (0.24, 2.42, 0.07), (0.1, 2.7, 0.16), (-0.42, 2.78, 0.06), (-0.16, 3.1, 0.11), (0.54, 3.1, 0.03)]],
    [[(-0.56, 1.88, 0.05), (-0.26, 2.04, 0.15)], [(-0.58, 2.34, 0.05), (-0.28, 2.46, 0.14)], [(-0.58, 3.08, 0.14), (-0.16, 2.72, 0.03)], [(0.3, 1.74, 0.13), (0.34, 2.26, 0.08), (0.14, 2.76, 0.07), (0.62, 3.14, 0.17)]],
    [[(0.56, 1.82, 0.14), (-0.1, 1.98, 0.06), (-0.5, 2.5, 0.15), (-0.28, 3.06, 0.1), (0.5, 3.1, 0.03)], [(0.06, 2.34, 0.05), (0.38, 2.44, 0.14)], [(-0.02, 2.74, 0.05), (0.26, 2.78, 0.11)]],
    [[(-0.5, 1.8, 0.14), (-0.3, 2.3, 0.07), (-0.42, 2.8, 0.13), (-0.64, 3.16, 0.03)], [(0.04, 1.86, 0.05), (0.56, 1.98, 0.16), (0.2, 2.4, 0.05), (0.1, 2.54, 0.05), (0.52, 2.74, 0.14), (-0.06, 3.14, 0.03)]],
    [[(-0.02, 1.7, 0.16), (0.08, 2.5, 0.07), (-0.02, 2.66, 0.05)], [(-0.58, 2.2, 0.14), (-0.2, 2.06, 0.03)], [(0.24, 2.3, 0.04), (0.58, 2.6, 0.13)], [(-0.48, 2.98, 0.16), (0.0, 2.84, 0.06), (0.5, 3.08, 0.12), (0.44, 3.2, 0.03)]],
]


def brushed(x, y, kind):
    depth = np.full(len(x), -9.0)
    for stroke in WRITING[kind]:
        line = spline(stroke, 26)
        for a, b in zip(line, line[1:]):
            way = b[:2] - a[:2]
            share = np.clip(((x - a[0]) * way[0] + (y - a[1]) * way[1]) / (way @ way), 0, 1)
            depth = np.maximum(depth, a[2] + (b[2] - a[2]) * share - np.hypot(x - a[0] - way[0] * share, y - a[1] - way[1] * share))
    return depth


def washi(place, normal, along, across, shade, above):
    side = np.abs(across)
    spots, fine = clouded(place * 5 + shade[:, None] * 9, 7), fuzz(place * 46, 9)
    color = mixed(AGED, PAPER, 0.35 + 0.5 * along + 0.9 * (spots - 0.5) + 0.3 * ((shade * 17) % 1 - 0.5))
    thread = fuzz(np.stack([across * 3 + shade * 50, along * 26, shade * 90], 1), 4)
    color = mixed(color, tint(AGED), ease(0.66, 0.85, thread) * 0.45)
    color = mixed(color, tint(SEPIA), ease(0.52, 0.28, along) * 0.55)
    rim = np.maximum(side + 0.05 * (fine - 0.5), 1 - (1 - along) * 3.5 + 0.05 * (fine - 0.5))
    color = mixed(color, tint('#c2a679'), ease(0.72, 0.95, rim + 0.25 * (spots - 0.5)) * 0.55)
    color = mixed(color, tint(WORN), ease(0.9, 0.99, rim) * (0.35 + 0.45 * ease(0.4, 0.6, spots)))
    ink = np.full(len(place), -9.0)
    kinds, hand = np.floor((shade * 83.37 + 0.013) % 1 * len(WRITING)), np.where((shade * 37.73 + 0.007) % 1 > 0.5, 1, -1)
    for kind in range(len(WRITING)):
        mine = kinds == kind
        if mine.any():
            ink[mine] = brushed(across[mine] * hand[mine], along[mine] * 3.5, kind)
    dry = fuzz(np.stack([across * 14, along * 9, shade * 70], 1), 5)
    stroke = ease(-0.012, 0.022, ink + 0.05 * (fine - 0.5)) * above
    color = mixed(color, mixed(DRIED, INK, 0.45 + 0.9 * (spots - 0.3)), stroke * (0.96 - 0.35 * ease(0.66, 0.85, dry)))
    return mixed(mixed(SEPIA, AGED, 0.3 + 0.6 * spots), color, np.maximum(above, ease(0.9, 0.97, side)))


def cords(*lines):
    made, traits = [], []
    for points, count, sides, flat in lines:
        tube = even(points, count)
        tube.flat = flat
        made.append(skin(tube, sides))
        far, turn = np.linspace(0, tube.length, count).repeat(sides), np.tile(np.arange(sides) * TAU / sides, count)
        traits.append(np.stack([np.concatenate([far, [0, tube.length]]), np.concatenate([np.cos(turn), [1, 1]]), np.concatenate([np.sin(turn), [0, 0]])], 1))
    return together(*made), tuple(np.concatenate(traits).T)


def silk(place, normal, far, cos, sin):
    spots = clouded(place * 6, 5)
    color = mixed(CORD, LIT, 0.15 + 0.35 * normal[:, 2] + 0.9 * (spots - 0.5))
    twist = np.abs((np.arctan2(sin, cos) / TAU * 2 + far * 13) % 1 - 0.5) * 2
    color = mixed(color, tint(LIT), ease(0.35, 0.05, twist) * 0.45)
    return mixed(color, tint(FOLD), ease(0.72, 0.95, twist) * 0.7)


def knot():
    flat, tall, down = Frame(KNOT, pitch=0.72, yaw=np.pi), Frame(KNOT, pitch=1.32, yaw=np.pi), Frame(KNOT, pitch=1.16, yaw=np.pi)
    lines = []

    def lay(frame, points, radius=0.043, count=56):
        lines.append(([(*frame.world(point), radius) for point in points], count, 12, 0.8))

    for side in (1, -1):
        lay(flat, [(0, 0, 0.03), (side * 0.15, 0.12, 0.06), (side * 0.36, 0.215, 0.07), (side * 0.55, 0.15, 0.06), (side * 0.56, -0.02, 0.045), (side * 0.38, -0.11, 0.045), (side * 0.16, -0.07, 0.045), (0, 0, 0.03)])
        lay(down, [(0, 0, 0.03), (side * 0.07, -0.13, 0.085), (side * 0.13, -0.3, 0.1), (side * 0.15, -0.45, 0.115)], 0.04, 30)
    lay(tall, [(0, 0, 0.03), (-0.1, 0.12, 0.05), (-0.11, 0.27, 0.05), (0, 0.35, 0.045), (0.11, 0.27, 0.05), (0.1, 0.12, 0.05), (0, 0, 0.03)])
    lay(flat, [(-0.115, 0, 0.05), (-0.05, 0, 0.066), (0.05, 0, 0.066), (0.115, 0, 0.05)], 0.072, 16)
    lay(flat, [(0, 0.1, 0.04), (0, 0.06, 0.105), (0, -0.05, 0.112), (0, -0.1, 0.05)], 0.05, 20)
    return cords(*lines), [down.world((side * 0.15, -0.45, 0.115)) for side in (1, -1)], down


def tassels(ends, frame):
    made, traits = [], []
    shape = np.array([(0.03, 0.03), (0.0, 0.052), (-0.045, 0.056), (-0.065, 0.04), (-0.085, 0.046), (-0.16, 0.066), (-0.25, 0.072), (-0.29, 0.06)])
    for end in ends:
        fall = unit(frame.world((0, -1, 0.06)) - frame.world((0, 0, 0)))
        tube = Tube([(*(end - fall * far), wide) for far, wide in shape], 30)
        made.append(skin(tube, 14))
        share, turn = np.linspace(0, 1, 30).repeat(14), np.tile(np.arange(14) * TAU / 14, 30)
        traits.append(np.stack([np.concatenate([share, [0, 1]]), np.concatenate([np.cos(turn), [0, 0]]), np.concatenate([np.sin(turn), [0, 0]])], 1))
    return together(*made), tuple(np.concatenate(traits).T)


def threads(place, normal, share, cos, sin):
    line = fuzz(np.stack([cos * 7, sin * 7, share * 1.2], 1), 6)
    color = mixed(FOLD, CORD, 0.2 + 1.3 * line)
    color = mixed(color, tint(LIT), ease(0.6, 0.85, line) * 0.6)
    cap = ease(0.5, 0.46, share)
    wound = np.abs((share * 26) % 1 - 0.5) * 2
    return mixed(color, mixed(IVORY, TAN, ease(0.5, 0.95, wound)), cap * ease(0.12, 0.16, share))


def collar():
    turn = np.linspace(BACK, BACK + TAU, 41)
    away = np.abs(turn - FRONT)
    rows = np.interp(away, (0, 1.2, np.pi), (rowof(0, -0.28, 1.52), rowof(0, -0.22, 1.62), rowof(0, -0.17, 1.72)))
    line = BODY.at(rows, turn, np.interp(away, (0.9, 1.7), (0.024, 0.095)))
    pull = np.exp(-((away / 0.5) ** 2))[:, None]
    line = line * (1 - pull) + BELL.world((0, 0, 0.262)) * pull
    return cords(([(*spot, 0.038) for spot in line], 110, 12, 1.0))


def suzu(P):
    Q = P
    whole = np.sqrt((Q**2).sum(0)) - 0.216
    wide = np.hypot(Q[0], Q[1])
    for z, size in ((0.0, 0.03), (0.055, 0.013), (-0.055, 0.013)):
        whole = blend(0.006, whole, np.sqrt((wide - np.sqrt(0.216**2 - z * z)) ** 2 + (Q[2] - z) ** 2) - size)
    whole = np.minimum(whole, np.maximum(wide - 0.07, np.abs(Q[2] - 0.208) - 0.022))
    whole = np.minimum(whole, np.sqrt((np.hypot(Q[0], Q[2] - 0.262) - 0.05) ** 2 + Q[1] ** 2) - 0.023)
    slit = np.maximum(np.abs(Q[0]) - 0.024, Q[2] + 0.085)
    hole = np.sqrt(Q[0] ** 2 + (np.abs(Q[1]) - 0.19) ** 2 + (Q[2] + 0.1) ** 2) - 0.05
    return np.maximum(whole, -np.maximum(np.minimum(slit, hole), 0.15 - np.sqrt((Q**2).sum(0))))


def brass(place, normal):
    x, y, z = place.T
    spots, fine = clouded(place * 8, 5), clouded(place * 24, 9)
    away, turn = np.linalg.norm(place, axis=1), np.arctan2(y, x)
    color = mixed(BRASS, GOLD, 0.5 + 0.75 * normal[:, 2] + 1.1 * (spots - 0.5))
    color = mixed(color, tint(TARNISH), ease(-0.1, -1.0, normal[:, 2]) * 0.5)
    color = mixed(color, tint(SHINE), ease(0.4, 0.95, normal[:, 2] + 0.5 * (fine - 0.5)) * 0.65)
    color = mixed(color, tint(SHINE), ease(0.022, 0.034, np.hypot(x, y) - np.sqrt(np.maximum(0.216**2 - z * z, 0))) * ease(0.04, 0.02, np.abs(z)) * 0.8)
    for line in (0.036, -0.036, 0.075, -0.075):
        color = mixed(color, tint(TARNISH), ease(0.009, 0.003, np.abs(z - line)) * 0.75)
    petal = 0.088 + 0.055 * np.sqrt(1 - ((turn / TAU * 8) % 1 * 2 - 1) ** 2)
    color = mixed(color, tint(TARNISH), ease(0.008, 0.003, np.abs(z - petal - 0.02)) * (z > 0.08) * (z < 0.19) * 0.7)
    color = mixed(color, tint(TARNISH), ease(0.58, 0.75, fine * 0.5 + spots * 0.5) * 0.45)
    gap = np.minimum(np.maximum(np.abs(x) - 0.024, z + 0.085), np.sqrt(x**2 + (np.abs(y) - 0.19) ** 2 + (z + 0.1) ** 2) - 0.05)
    color = mixed(color, tint(TARNISH), ease(0.016, 0.004, gap) * 0.7)
    color = mixed(color, tint(TARNISH), ease(0.05, 0.0, np.abs(np.hypot(x, y) - 0.075)) * (z > 0.17) * 0.5)
    return mixed(color, tint(NIGHT), ease(0.207, 0.195, away) * 0.95)


def lips(y):
    return np.interp(y, (-0.5, -0.4, -0.26, -0.1, 0.02), (-0.058, -0.072, -0.066, -0.084, -0.07))


EYE = (0.132, -0.125, 0.046)


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.05), (0.15, 0.23, 0.14)),
        limb(Q, (0, -0.1, 0.022), (0, -0.35, -0.022), 0.112, 0.07),
        ball(Q, (0, -0.395, -0.016), (0.068, 0.072, 0.052)),
        ball(Q, (0.1, 0.05, -0.05), (0.074, 0.15, 0.085)))
    jaw = blend(0.025, limb(Q, (0.095, 0.08, -0.115), (0.03, -0.33, -0.112), 0.05, 0.034), limb(Q, (0, 0.05, -0.115), (0, -0.355, -0.112), 0.068, 0.038))
    head = blend(0.009, head, jaw)
    head = blend(0.016, head,
        limb(Q, (0.032, -0.33, 0.034), (0.1, -0.19, 0.092), 0.012, 0.028), limb(Q, (0.1, -0.19, 0.092), (0.17, -0.02, 0.13), 0.029, 0.034), limb(Q, (0.17, -0.02, 0.13), (0.225, 0.17, 0.215), 0.032, 0.007),
        limb(Q, (0.06, -0.31, -0.04), (0.148, -0.03, -0.03), 0.014, 0.03), limb(Q, (0.148, -0.03, -0.03), (0.225, 0.22, -0.045), 0.033, 0.007),
        limb(Q, (0.1, 0.08, -0.125), (0.15, 0.26, -0.19), 0.038, 0.007),
        limb(Q, (0, -0.38, 0.026), (0, -0.05, 0.175), 0.014, 0.03),
        ball(Q, (0.036, -0.432, 0.008), (0.026, 0.04, 0.023)),
        limb(Q, (0.0, -0.335, -0.125), (0.0, -0.25, -0.215), 0.032, 0.008))
    head = carve(0.01, head, ball(Q, (0.16, -0.13, 0.046), (0.048, 0.07, 0.028)))
    head = blend(0.006, head, limb(Q, (0.108, -0.19, 0.056), (0.142, -0.125, 0.08), 0.011, 0.014), limb(Q, (0.142, -0.125, 0.08), (0.158, -0.055, 0.052), 0.014, 0.01), limb(Q, (0.112, -0.185, 0.03), (0.15, -0.075, 0.018), 0.01, 0.012))
    head = carve(0.006, head, ball(Q, (0.05, -0.462, 0.004), (0.012, 0.026, 0.01)))
    return carve(0.006, head, np.maximum(np.abs(Q[2] - lips(Q[1])) - 0.004, np.maximum(Q[1] + 0.01, 0.038 - np.hypot(Q[0], np.minimum(Q[1] + 0.38, 0)))))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    rim = cracks(place * (17, 12, 17), 4)[1]
    color = ivory(place, normal, spots)
    color = mixed(color, tint(MILK), ease(-0.1, -0.35, y) * ease(-0.05, 0.03, z) * 0.5)
    color = mixed(color, tint(TAN), ease(-0.05, -0.13, z + 0.03 * (spots - 0.5)) * 0.65)
    color = mixed(color, tint(SEPIA), ease(0.1, 0.02, rim) * ease(-0.3, -0.12, y) * 0.5)
    color = mixed(color, tint(SEPIA), ease(-0.4, -0.47, y) * ease(0.04, 0.0, z) * 0.4)
    brow = np.abs(z - np.interp(y, (-0.24, -0.16, -0.02, 0.16), (0.074, 0.104, 0.138, 0.205)))
    color = mixed(color, tint(INK), ease(0.021, 0.012, brow + 0.012 * ease(-0.12, -0.25, y)) * ease(0.055, 0.075, x) * ease(-0.24, -0.2, y) * ease(0.19, 0.12, y) * 0.88)
    drop = np.hypot(x / 0.026, (y + 0.12) / np.where(y > -0.12, 0.11, 0.055)) + 0.25 * ease(-0.12, 0.0, y)
    color = mixed(color, tint(INK), ease(1.06, 0.9, drop) * (z > 0.03) * 0.88)
    streak = np.abs(z - np.interp(y, (-0.08, 0.06, 0.2), (0.022, -0.004, -0.02)))
    color = mixed(color, tint(INK), ease(0.0, 0.004, np.interp(y, (-0.08, 0.0, 0.16), (0.006, 0.02, 0.003)) - streak) * ease(-0.085, -0.06, y) * (x > 0.1) * 0.85)
    socket = ease(1.55, 1.0, np.sqrt(((x - 0.145) / 0.055) ** 2 + ((y - EYE[1]) / 0.076) ** 2 + ((z - EYE[2]) / 0.034) ** 2))
    color = mixed(color, tint(NIGHT), socket * 0.9)
    color = mixed(color, tint(NIGHT), ease(0.014, 0.006, np.abs(z - lips(y))) * ease(0.02, -0.03, y) * 0.9)
    return mixed(color, tint(NIGHT), ease(1.4, 0.9, np.sqrt(((x - 0.05) / 0.013) ** 2 + ((y + 0.462) / 0.027) ** 2 + ((z - 0.004) / 0.011) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] - EYE[1]) / 0.048, (place[:, 2] - EYE[2]) / 0.021
    color = mixed('#a8542a', '#4a1c0e', ease(0.2, 0.9, np.hypot(y, z)))
    color = mixed(color, tint('#0a0605'), np.maximum(ease(1.0, 0.8, np.hypot(y * 3.6, z * 0.9)), ease(0.78, 1.0, np.hypot(y, z))))
    return mixed(color, tint('#fff6e6'), ease(1.15, 0.8, np.hypot((y + 0.22) / 0.16, (z - 0.38) / 0.3)))


def creased(rows, half, bend=0.5, thick=0.036, wide=7):
    line = spline(rows, 12)
    x, t = np.linspace(-1, 1, wide), np.linspace(0, 1, 12)
    way, top = unit(np.gradient(line, axis=0)), np.array((0.35, -0.25, 1.0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    broad = half * np.interp(t, (0, 0.38, 1), (0.6, 1, 0.1))
    mesh = sheet(line[:, None] + side[:, None] * (broad[:, None] * x)[..., None] + up[:, None] * ((1 - np.abs(x)) * broad[:, None] * bend)[..., None], thick)
    return mesh, np.stack([np.tile(t.repeat(wide), 2), np.tile(x, 24), np.repeat([0.0, 1.0], 12 * wide)], 1)


def frills():
    made = [creased(rows, half) for rows, half in (
        ([(0.12, 0.05, 0.02), (0.22, 0.16, 0.02), (0.31, 0.31, -0.01), (0.36, 0.48, -0.06)], 0.062),
        ([(0.13, 0.03, 0.07), (0.2, 0.14, 0.105), (0.255, 0.27, 0.125), (0.29, 0.4, 0.17)], 0.046),
        ([(0.12, 0.05, -0.05), (0.19, 0.17, -0.07), (0.25, 0.29, -0.11), (0.28, 0.39, -0.17)], 0.05),
        ([(0.04, 0.02, 0.165), (0.07, 0.14, 0.215), (0.09, 0.26, 0.235), (0.1, 0.36, 0.28)], 0.04))]
    traits = np.concatenate([trait for _, trait in made])
    return pair(together(*(mesh for mesh, _ in made))), tuple(np.concatenate([traits, traits]).T)


def pleated(place, normal, along, across, above):
    side, spots = np.abs(across), clouded(place * 6, 7)
    color = ivory(place, normal, spots)
    color = mixed(color, tint(SEPIA), ease(0.4, 0.02, along) * 0.6)
    color = mixed(color, color * 0.72, ease(-0.05, 0.05, across) * 0.55)
    color = mixed(color, tint(HOLLOW), ease(0.1, 0.03, side) * ease(0.1, 0.3, along) * (1 - above) * 0.4)
    color = mixed(color, tint(MILK), np.maximum(ease(0.74, 0.92, side), ease(0.12, 0.04, side) * above) * 0.7)
    return mixed(color, tint(INK), ease(0.62, 0.98, along + 0.16 * (spots - 0.5)) * 0.75)


def antler(place, normal):
    y = place[:, 1]
    line = fuzz(place * (60, 9, 60), 5)
    ring = np.abs((y * 19 + 0.5 * fuzz(place * 13, 2)) % 1 - 0.5) * 2
    color = mixed(mixed(BARK, HORN, ease(0.04, 0.26, y + 0.1 * (line - 0.5))), tint(TIP), ease(0.24, 0.56, y + 0.1 * (line - 0.5)) * 0.95)
    return mixed(color, color * 0.5, ease(0.62, 0.95, ring) * ease(0.62, 0.3, y) * 0.75)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(NIGHT, '#5c4430', ease(0.0, 0.6, share + 0.3 * (line - 0.5))), tint(HORN), ease(0.6, 1.0, share) * 0.6)


def brush(dice):
    end, ahead = BODY.middle[-1], BODY.ahead(np.array([1.0]))[0]
    roots, ways, longs, wides = [end - ahead * 0.05], [ahead], [0.34], [0.05]
    for turn in np.arange(7) * TAU / 7:
        out = BODY.out(1.0, turn)[0]
        roots.append(end - ahead * 0.06 + out * 0.014)
        ways.append(ahead + out * 0.1)
        longs.append(0.24 + 0.05 * dice.random())
        wides.append(0.032)
    return locks(roots, ways, longs, wides, -0.06, 0.1, 0.85), (strands(8)[1], fibres(8))


def dipped(place, normal, share, turn):
    line = fuzz(np.stack([turn * 9, share * 1.5, place[:, 0] * 20], 1), 4)
    color = mixed(TAN, MILK, 0.2 + 1.1 * line)
    return mixed(color, mixed(DRIED, INK, 0.2 + 1.2 * line), ease(0.34, 0.5, share + 0.25 * (line - 0.5)))


def build():
    dice = np.random.default_rng(5)
    dragon = Sculpt()
    local = lambda paint, frame=HEAD: lambda place, normal: paint(frame.local(place), normal @ frame.turn)
    dragon.add('body', voxels(flesh, (-0.8, -1.2, -0.02), (1.15, 1.25, 2.35), 0.0125), hide, relief, wear=0.35)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.32, -0.55, -0.3), (0.32, 0.38, 0.34), 0.0085)), local(face), wear=0.3)
    eye = pair(voxels(lambda P: ball(P, EYE, (0.042, 0.052, 0.024)), (0.05, -0.25, -0.03), (0.22, 0.0, 0.12), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    horns = skin(Tube([(0.085, 0.03, 0.12, 0.05), (0.18, 0.18, 0.215, 0.05), (0.275, 0.35, 0.265, 0.042), (0.335, 0.5, 0.33, 0.032), (0.353, 0.61, 0.42, 0.02), (0.335, 0.68, 0.53, 0.003)], 60), 12)
    spine = skin(Tube([(0, 0.0, 0.16, 0.042), (0, 0.13, 0.25, 0.034), (0, 0.27, 0.29, 0.02), (0, 0.38, 0.35, 0.006)], 24), 10)
    dragon.add('horns', HEAD.moved(together(spine, pair(horns))), local(antler), wear=0.5)
    mesh, traits = frills()
    dragon.add('frills', HEAD.moved(mesh), pleated, None, traits, 0.3)
    mesh, traits = papers(dice)
    dragon.add('papers', mesh, washi, None, traits, 0.25)
    (mesh, traits), ends, frame = knot()
    dragon.add('knot', mesh, silk, None, traits, 0.3)
    mesh, traits = tassels(ends, frame)
    dragon.add('tassels', mesh, threads, None, traits, 0.3)
    mesh, traits = collar()
    dragon.add('collar', mesh, silk, None, traits, 0.3)
    dragon.add('bell', BELL.moved(voxels(suzu, (-0.28, -0.28, -0.28), (0.28, 0.28, 0.36), 0.0085)), local(brass, BELL), wear=0.35)
    tips = np.array([tip for feet, out in ((FORE, NEAR), (HIND, FAR)) for side, y in feet for tip in toes(side, y, out)])
    dragon.add('claws', locks(tips + (0, 0.014, 0.008), np.tile((0, -1, 0.1), (12, 1)), 0.115, 0.03, 0.35, 0, 0.95), claw, None, (strands(12)[1], fibres(12)), 0.4)
    mesh, traits = brush(dice)
    dragon.add('brush', mesh, dipped, None, traits, 0.3)
    return dragon
