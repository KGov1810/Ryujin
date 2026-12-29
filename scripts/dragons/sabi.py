import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, ease, fuzz, limb, locks, mixed, pair, shaped, sheet, shingles, skin, spline, strands, tint, together, twin, unit, voxels
from painting import hashed

LAMP = unit(np.array((-0.3, -0.42, 0.85)))
HEAD = Frame((0, -0.7, 0.98), pitch=0.06, size=0.98)
EYE, GAZE = np.array((0.236, -0.21, 0.15)), unit(np.array((0.66, -0.74, 0.08)))
GREEN, PATINA = '#3f6765', '#80b3b1'
TONES = [('#6e2f16', '#b35d2b', '#dd9250'), ('#74441d', '#b57a36', '#dcab66'), ('#5e2619', '#9c4526', '#c97a4e'), ('#48423f', '#807770', '#b8afa3')]

BODY = Tube([
    (0, -0.66, 0.88, 0.26), (0, -0.4, 0.84, 0.37), (0, -0.05, 0.79, 0.475), (0, 0.3, 0.76, 0.485), (0, 0.62, 0.67, 0.41), (0.03, 0.93, 0.52, 0.31),
    (0.19, 1.14, 0.36, 0.24), (0.47, 1.25, 0.235, 0.185), (0.77, 1.17, 0.165, 0.145), (0.98, 0.94, 0.13, 0.1), (1.0, 0.7, 0.15, 0.05),
], 200, flat=0.84)
SPAN = 10
ROWS = shingles(BODY, 0.24, 1.1)
FEET = [(1, -0.62, 'front'), (-1, -0.42, 'front'), (1, 0.52, 'back'), (-1, 0.7, 'back')]


def leg(P, side, y, kind):
    Q = np.stack([P[0] * side, P[1], P[2]])
    if kind == 'front':
        knee = (0.72, y + 0.34, 0.5)
        shape = blend(0.07, ball(Q, (0.4, -0.2, 0.76), (0.22, 0.25, 0.27)), limb(Q, (0.44, -0.2, 0.74), knee, 0.2, 0.155), limb(Q, knee, (0.68, y + 0.08, 0.17), 0.15, 0.125), ball(Q, (0.69, y, 0.09), (0.15, 0.17, 0.1)))
    else:
        knee = (0.76, y - 0.14, 0.5)
        shape = blend(0.07, ball(Q, (0.38, 0.52, 0.66), (0.25, 0.3, 0.28)), limb(Q, (0.42, 0.5, 0.64), knee, 0.23, 0.17), limb(Q, knee, (0.68, y + 0.16, 0.2), 0.155, 0.11), limb(Q, (0.68, y + 0.16, 0.18), (0.72, y, 0.09), 0.115, 0.12))
    return blend(0.03, shape, *(limb(Q, (0.7, y, 0.08), end, 0.08, 0.062) for end in toes(y)))


def toes(y):
    return [(0.7 + 0.24 * np.sin(a), y - 0.24 * np.cos(a), 0.068) for a in (-0.62, -0.08, 0.42, 0.95)]


def flesh(P):
    Q = twin(P)
    trunk = blend(0.1, BODY.field(P), ball(Q, (0, -0.52, 0.66), (0.25, 0.2, 0.22)), limb(Q, (0.17, -0.62, 0.72), (0.12, -0.3, 0.5), 0.09, 0.12))
    return blend(0.08, trunk, *(leg(P, *foot) for foot in FEET))


def cells(spot, seed=0.0):
    base = np.floor(spot)
    first, second, name, lit = np.full(len(spot), 9.0), np.full(len(spot), 9.0), np.zeros(len(spot)), np.zeros(len(spot))
    for step in np.ndindex(3, 3, 3):
        cell = base + np.array(step) - 1
        offset = spot - cell - 0.15 - 0.7 * np.stack([hashed(cell, seed + k) for k in range(3)], 1)
        away = np.linalg.norm(offset, axis=1)
        nearer = away < first
        second = np.where(nearer, first, np.minimum(second, away))
        name[nearer] = hashed(cell[nearer], seed + 9)
        lit[nearer] = offset[nearer] @ LAMP / np.maximum(away[nearer], 1e-6)
        first = np.minimum(first, away)
    return second - first, name, lit


def trunkof(place):
    along, turn, away = BODY.where(place)
    limbs = ease(0.05, 0.13, away - BODY._read(BODY.radius, along) * np.sqrt(np.cos(turn) ** 2 + (np.sin(turn) * 0.84) ** 2))
    low = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    belly = ease(1.05, 0.85, low) * (1 - limbs)
    row = along * BODY.length / 0.125
    return along, belly, limbs, row - np.floor(row), hashed(np.floor(row)[:, None])


def hidden(place, normal):
    _, belly, limbs, row, _ = trunkof(place)
    height, _, share = armoured(place, limbs, belly)
    return 0.014 * height * share + 0.02 * ease(0, 0.6, row) * ease(1, 0.9, row) * belly


def hide(place, normal):
    along, belly, limbs, row, name = trunkof(place)
    height, own, share = armoured(place, limbs, belly)
    color = moulded(place, normal, tint('#1f191c'), tint('#3f312c'), tint('#66534a'))
    gap, one, _ = cells(place * 11, 3)
    color = color * (0.86 + 0.16 * one + 0.12 * ease(0.0, 0.25, gap))[:, None]
    plate = color * (0.85 + 0.4 * own)[:, None] * (0.5 + 0.64 * ease(0.38, 0.8, height))[:, None]
    plate = mixed(plate, tint('#94796a'), ease(0.82, 0.94, height) * 0.6)
    color = mixed(color, plate, share)
    folded = np.sin(place[:, 2] * 62 + 3 * fuzz(place * 6, 4)) * limbs * ease(0.12, 0.2, place[:, 2]) * ease(0.36, 0.26, place[:, 2])
    color = color * (1 - 0.16 * ease(0.3, 0.9, folded))[:, None]
    under = mixed('#a87c4c', '#dcbd88', ease(0.1, 0.8, row) * (0.7 + 0.3 * name))
    under = mixed(under, tint('#6e4327'), ease(0.16, 0.02, row) * 0.75)
    under = mixed(under, tint('#96582e'), ease(0.52, 0.7, clouded(place * (8, 8, 3), 41)) * 0.5)
    color = mixed(color, under, belly)
    return color * (0.68 + 0.32 * ease(0.0, 0.55, place[:, 2]))[:, None]


def bent(dice, wide, long, lift, tone, count=23):
    a = np.linspace(-1, 1, count)
    p, q = np.meshgrid(a, a, indexing='ij')
    far, turn = np.maximum(np.abs(p), np.abs(q)), np.arctan2(q, p)
    sides = np.arange(6) * TAU / 6 + dice.uniform(-0.14, 0.14, 6) + 0.52
    reach = np.full(p.shape, 9.0)
    for side, away in zip(sides, dice.uniform(0.86, 1.04, 6)):
        lean = np.cos(turn - side)
        reach = np.where(lean > 0.05, np.minimum(reach, away / np.maximum(lean, 0.05)), reach)
    for _ in range(dice.integers(1, 3)):
        at, broad, deep = dice.uniform(0.25, np.pi - 0.25), dice.uniform(0.16, 0.28), dice.uniform(0.2, 0.36)
        reach *= 1 - deep * np.clip(1 - np.abs((turn - at + np.pi) % TAU - np.pi) / broad, 0, 1)
    x, y = far * reach * np.cos(turn), far * reach * np.sin(turn)
    back = (y + 1) / 2
    fold = unit(np.array((dice.choice((-1, 1)) * dice.uniform(0.5, 1), dice.uniform(0.3, 1))))
    over = np.clip(x * fold[0] + y * fold[1] - dice.uniform(0.35, 0.6), 0, 1)
    high = -0.34 * wide * x**2 + dice.uniform(-0.1, 0.14) * long * back**2 + dice.uniform(-0.18, 0.18) * wide * x * back + dice.uniform(-0.9, 0.9) * wide * over
    mesh = sheet(np.stack([x * wide, (y + 1) * long / 2, high], -1), 0.045)
    same = np.ones(count * count * 2)
    return mesh, np.tile(far.ravel(), 2), np.tile(x.ravel(), 2), np.tile(y.ravel(), 2), wide * same, long * same, tone * same, np.repeat([1.0, 0.0], count * count), dice.random() * same


def armour(dice):
    made = []
    rows = [(1.2, 0.56, 0.5), (1.8, 0.78, 0.66), (2.45, 0.94, 0.68), (3.15, 0.8, 0.6), (3.85, 0.74, 0.62), (4.55, 0.6, 0.55), (5.25, 0.5, 0.5), (6.0, 0.43, 0.45), (6.7, 0.37, 0.4), (7.35, 0.31, 0.4), (7.95, 0.26, 0.35), (8.5, 0.2, 0.35)]
    for index, (at, long, rise) in enumerate(rows):
        for angle in (-0.78, 0.78, 0) if index < 6 else (0,):
            turn = angle + dice.uniform(-0.06, 0.06) - np.pi / 2
            u = (at + (0.36 if angle else 0) + dice.uniform(-0.06, 0.06)) / SPAN
            out, way = BODY.out(u, turn)[0], BODY.ahead(u)[0]
            size = long * ((1.12 if index < 2 else 0.86) if angle else 1) * dice.uniform(0.92, 1.1)
            lift = (0.3 if angle else rise) * dice.uniform(0.85, 1.2)
            tone = (0, 1, 0, 2, 0, 1)[index % 6] if angle == 0 else (3, 0, 1, 3, 2, 1)[(index + (angle > 0) * 2) % 6]
            mesh, *rest = bent(dice, size * (0.44 if angle else 0.4), size, lift, tone)
            up = unit(out * np.cos(lift) - way * np.sin(lift))
            along = unit(way * np.cos(lift) + out * np.sin(lift))
            spin = np.stack([np.cross(along, up), along, up])
            yaw = dice.uniform(-0.12, 0.12)
            spin = np.array([(np.cos(yaw), np.sin(yaw), 0), (-np.sin(yaw), np.cos(yaw), 0), (0, 0, 1)]) @ spin
            frame = Frame(BODY.at(u, turn, -0.045)[0])
            frame.turn = spin.T
            made.append((frame.moved(mesh), *rest))
    meshes, *rest = zip(*made)
    print(len(meshes), 'plates', flush=True)
    return together(*meshes), *(np.concatenate(some) for some in rest)


def plates(dice):
    mesh, *traits = armour(dice)
    _, x, y, wide, long, _, top, _ = traits
    near = bolted(x, y, wide, long)[0]
    return mesh, iron, lambda place, normal: 0.014 * ease(0.036, 0.022, near) * top, traits, 0.2


def skull(P):
    Q = twin(P)
    F = Q * np.array([1, 1, 1.3], P.dtype)[:, None]
    top = blend(0.07,
        ball(Q, (0, 0.08, 0.03), (0.32, 0.32, 0.23)),
        limb(F, (0, -0.15, 0.03), (0, -0.82, -0.01), 0.24, 0.16),
        ball(Q, (0, -0.9, -0.005), (0.19, 0.13, 0.1)),
        ball(Q, (0.27, 0.08, -0.09), (0.13, 0.22, 0.17)))
    top = blend(0.04, top,
        ball(Q, (0.078, -0.92, 0.09), (0.068, 0.085, 0.066)),
        ball(Q, (0.155, -0.8, -0.065), (0.055, 0.12, 0.06)),
        ball(Q, (0.212, -0.42, -0.08), (0.055, 0.17, 0.065)),
        ball(Q, (0.19, -0.1, 0.15), (0.125, 0.17, 0.08)),
        limb(Q, (0.035, -0.32, 0.175), (0.045, -0.78, 0.105), 0.03, 0.022))
    top = carve(0.03, top, ball(Q, (0.27, -0.24, 0.15), (0.1, 0.13, 0.085)))
    top = blend(0.025, top, limb(Q, (0.09, -0.44, 0.155), (0.32, -0.09, 0.275), 0.045, 0.04), limb(Q, (0.32, -0.09, 0.275), (0.27, 0.12, 0.16), 0.04, 0.06), limb(Q, (0.17, -0.35, 0.06), (0.31, -0.1, 0.075), 0.03, 0.035))
    look = Q - EYE.astype(P.dtype)[:, None]
    lid = np.maximum(ball(look, (0, 0, 0), 0.091), np.minimum(0.046 - (look[2] - 0.35 * look[1]) / 1.06, 0.056 + look[2] + 0.15 * look[1]))
    top = blend(0.012, top, lid)
    top = carve(0.015, top, ball(Q, (0.115, -0.985, 0.095), (0.03, 0.045, 0.02)))
    return carve(0.03, top, ball(Q, (0, -0.52, -0.2), (0.14, 0.42, 0.13)))


def jaw(P):
    Q = twin(P)
    low = blend(0.06,
        limb(Q, (0.2, 0.12, -0.2), (0.11, -0.74, -0.4), 0.12, 0.075),
        limb(Q, (0, 0.08, -0.27), (0, -0.74, -0.44), 0.14, 0.09),
        ball(Q, (0, -0.8, -0.41), (0.165, 0.13, 0.095)),
        ball(Q, (0.11, -0.8, -0.37), (0.06, 0.08, 0.06)),
        ball(Q, (0.25, 0.02, -0.22), (0.1, 0.18, 0.13)))
    return carve(0.03, low, ball(Q, (0, -0.42, -0.24), (0.115, 0.4, 0.12)))


def visor(place):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    rough = 0.014 * (fuzz(np.stack([place[:, 0] * 14, y * 14], 1), 7) - 0.5)
    cap = np.minimum.reduce([0.25 + 0.2 * (y + 0.1) - x, y + 0.44 - 0.5 * x, 0.36 - y, z - 0.05]) + rough
    band = np.minimum.reduce([0.1 - np.abs(y + 0.64 + 0.05 * np.sin(place[:, 0] * 9)), z + 0.05]) + rough
    near, lit = nearest(np.stack([x, y], 1), [(0.09, -0.27), (0.2, 0.16)])
    side, shine = nearest(np.stack([y, z], 1), [(-0.645, 0.03)])
    front = (y < -0.5) & (x > 0.06)
    return np.maximum(cap, band), np.where(front, side, near + (y < -0.5)), np.where(front, shine, lit)


def strap(place):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    rough = 0.012 * (fuzz(place * 16, 7) - 0.5)
    near, lit = nearest(np.stack([y, z], 1), [(-0.36, -0.3)])
    return np.minimum(0.085 - np.abs(y + 0.36), -0.2 - z) + rough, near + 9 * (x < 0.08), lit


def cranial(metal):
    def height(place, normal):
        place = HEAD.local(place)
        rim, bolt, _ = metal(place)
        on = ease(-0.004, 0.006, rim)
        scute, _, share = muzzle(place)
        return 0.01 * scute * share * (metal is visor) * (1 - on) + on * (0.022 + 0.014 * ease(0.034, 0.02, bolt))
    return height


def headed(metal):
    def paint(place, normal):
        place, normal = HEAD.local(place), normal @ HEAD.turn
        x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
        color = moulded(place, normal, tint('#40291f'), tint('#79573a'), tint('#b08a5c'), 2)
        if metal is visor:
            scute, own, share = muzzle(place)
            pale = ease(-0.02, -0.12, z + 0.08 * (clouded(place * 6, 3) - 0.5))
        else:
            gap, own, _ = cells(place * 9, 5)
            scute, share = ease(0.0, 0.28, gap), np.full(len(place), 0.5)
            pale = ease(0.25, -0.5, normal[:, 2] + 0.4 * (clouded(place * 5, 3) - 0.5))
        color = mixed(color, mixed('#a47a48', '#dfc18c', clouded(place * 6, 6)), pale * 0.65)
        color = mixed(color, color * (0.56 + 0.26 * own + 0.4 * scute)[:, None], share)
        color = mixed(color, tint('#7a4022'), ease(0.54, 0.7, clouded(place * (7, 7, 4), 44)) * 0.45)
        rim, bolt, shine = metal(place)
        brushed = fuzz(place * (50, 9, 50), 45)
        plate = moulded(place, normal, tint('#5a5552'), tint('#8f8881'), tint('#c9c1b5'), 5) * (0.88 + 0.24 * brushed)[:, None]
        worn = 0.75 * clouded(place * 6, 71) + 0.25 * clouded(place * 17, 74)
        plate = mixed(plate, mixed('#7a3418', '#c0713a', brushed), ease(0.51, 0.55, worn + 0.05 * (y < -0.3)) * 0.85)
        plate = mixed(plate, tint('#e6ddcf'), ease(0.012, 0.006, rim) * 0.75)
        plate = mixed(plate, tint('#3a150c'), ease(0.045, 0.032, bolt) * 0.7)
        plate = mixed(plate, mixed('#54453d', '#d8ccbb', ease(-0.6, 0.8, shine)), ease(0.03, 0.025, bolt))
        color = mixed(color, tint('#22120e'), ease(-0.024, -0.004, rim) * 0.75)
        color = mixed(color, plate, ease(-0.002, 0.003, rim))
        if metal is visor:
            socket = np.sqrt((((np.stack([x, y, z], 1) - EYE) / (0.1, 0.13, 0.09)) ** 2).sum(1))
            color = mixed(color, tint('#1d0c0a'), ease(1.0, 0.84, socket) * 0.9)
            nostril = np.sqrt((((np.stack([x, y, z], 1) - (0.115, -0.975, 0.095)) / (0.032, 0.05, 0.022)) ** 2).sum(1))
            color = mixed(color, tint('#1d0c0a'), ease(1.25, 0.8, nostril) * 0.9)
            inside = ease(-0.3, -0.7, normal[:, 2]) * ease(0.17, 0.13, x) * ease(-0.06, -0.1, z)
        else:
            inside = ease(0.2, 0.6, normal[:, 2]) * ease(0.15, 0.115, x) * ease(-0.74, -0.68, y)
        return mixed(color, mixed('#5a1a16', '#a8483b', fuzz(place * (6, 20, 6), 5)), inside)
    return paint


def ring(middle, way, up, long=0.135, wide=0.085, wire=0.036):
    t = np.linspace(0, TAU, 29)[:-1]
    stretch = np.sign(np.cos(t)) * np.maximum(np.abs(np.cos(t)) - 0.0, 0) ** 0.75 * long
    line = np.asarray(middle) + way * stretch[:, None] + up * (np.sin(t) * wide)[:, None]
    line = np.concatenate([line, line[:2]])
    ahead = unit(np.gradient(line, axis=0))
    flank = np.cross(way, up)
    turn = np.arange(12) * TAU / 12
    rings = line[:, None] + wire * (flank * np.cos(turn)[None, :, None] + np.cross(ahead, flank)[:, None] * np.sin(turn)[None, :, None])
    count, sides = len(line) - 2, 12
    k = np.arange(sides)
    faces = np.concatenate([np.stack([r * sides + k, r * sides + (k + 1) % sides, (r + 1) % count * sides + (k + 1) % sides, (r + 1) % count * sides + k], 1) for r in range(count)])
    return shaped('ring', rings[:count].reshape(-1, 3), faces)


def chain():
    line = spline([(0.21, -1.13, 0.63), (0.3, -1.09, 0.42), (0.36, -0.92, 0.27), (0.35, -0.7, 0.3), (0.26, -0.52, 0.48)], 200)
    gone = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    links = []
    for i, at in enumerate(np.linspace(0.08, gone[-1] - 0.08, 5)):
        middle, ahead, before = (np.array([np.interp(at + d, gone, line[:, k]) for k in range(3)]) for d in (0, 0.05, -0.05))
        way = unit(ahead - before)
        across = unit(np.cross(way, (0.8, -0.5, 0.3)))
        links.append(ring(middle, way, across if i % 2 else np.cross(way, across)))
    print('chain', round(gone[-1], 2), flush=True)
    return together(*links)


def bolted(x, y, wide, long):
    near, lit, drip = np.full(len(x), 9.0), np.zeros(len(x)), np.zeros(len(x))
    for number, spot in enumerate(((0.5, 0.3), (-0.5, 0.36))):
        across, down = (x - spot[0]) * wide, (spot[1] - y) * long / 2
        away = np.hypot(across, down)
        lit = np.where(away < near, (-0.6 * across - 0.8 * down) / np.maximum(away, 1e-6), lit)
        near = np.minimum(near, away)
        slim = np.interp(down, (0, 0.24), (0.018, 0.006))
        drip = np.maximum(drip, ease(slim, slim * 0.3, np.abs(across + 0.008 * np.sin(down * 22 + number * 2))) * ease(0.0, 0.02, down) * ease(0.26, 0.08, down))
    return near, lit, drip


def iron(place, normal, far, x, y, wide, long, tone, top, own):
    dark, middle, light = (np.array([tint(some[k]) for some in TONES])[np.round(tone).astype(int)] for k in range(3))
    slope = ease(-0.8, 0.95, y + 0.5 * (clouded(place * 3, 39) - 0.5))
    color = mixed(mixed(dark, middle, ease(0, 0.5, slope)), light, ease(0.5, 1, slope))
    run = fuzz(np.stack([x * wide * 34, y * long * 2.6, own * 40], 1), 8)
    color = color * (0.9 + 0.12 * own + 0.34 * (run - 0.5) + 0.25 * (clouded(place * 13, 9) - 0.5))[:, None]
    share, crisp = patch(place, x, y, own, 1)
    pitted = ease(0.3, 0.2, fuzz(place * 40, 6))
    color = mixed(color, mixed(mixed('#57210f', '#8a3b1b', ease(0, 0.6, share)), tint('#35130c'), pitted * 0.7), share * 0.85)
    color = mixed(color, tint('#f3b06a'), ease(0.0, 0.03, crisp) * ease(0.11, 0.05, crisp) * 0.6)
    share, crisp = patch(place, x, y, own, 5)
    color = mixed(color, mixed('#6b6562', '#aaa299', ease(0.2, 0.9, 0.5 * slope + 0.5 * run)), share * 0.85 * (own > 0.3))
    near, lit, drip = bolted(x, y, wide, long)
    color = mixed(color, tint('#5f2310'), drip * 0.75)
    color = tarnish(color, place, (own > 0.62) * ease(-0.05, -0.7, y) * 0.75)
    ragged = far + 0.09 * (clouded(place * 15, 23) - 0.5)
    color = mixed(color, tint('#45190e'), ease(0.7, 0.88, ragged) * ease(0.955, 0.91, ragged) * 0.6)
    color = mixed(color, mixed('#a59b90', '#ddd3c4', fuzz(place * 20, 28)), ease(0.93, 0.95, ragged) * ease(-0.7, 0.0, y) * (0.3 + 0.7 * ease(0.32, 0.48, fuzz(place * 8, 29))) * 0.9)
    color = mixed(color, tint('#3a150c'), ease(0.05, 0.034, near) * 0.65)
    color = mixed(color, mixed('#54453d', '#cbbfae', ease(-0.6, 0.8, lit)), ease(0.032, 0.027, near))
    below = mixed('#58321f', '#9c6440', ease(-0.7, 0.7, y) * 0.8 + 0.8 * (clouded(place * 6, 2) - 0.4))
    below = mixed(below, tint('#b9a58c'), ease(0.95, 0.97, far) * 0.6)
    return mixed(below, color, top)


def nearest(flat, spots):
    near, lit = np.full(len(flat), 9.0), np.zeros(len(flat))
    for spot in spots:
        offset = flat - np.array(spot)
        away = np.linalg.norm(offset, axis=1)
        lit = np.where(away < near, (offset @ np.array((-0.4, 0.9))) / np.maximum(away, 1e-6), lit)
        near = np.minimum(near, away)
    return near, lit


def look(place, normal):
    place = HEAD.local(place) * np.array((1, 1, 1))
    q = unit(np.stack([np.abs(place[:, 0]), place[:, 1], place[:, 2]], 1) - EYE)
    side = unit(np.cross((0, 0, 1), GAZE))
    u, v, front = q @ side, q @ np.cross(GAZE, side), q @ GAZE
    ring = np.where(front > 0, np.hypot(u, v), 2)
    rays = fuzz(np.stack([np.arctan2(v, u) * 7, ring * 1.5], 1), 3)
    color = mixed('#c2ffdd', '#a6ffce', ease(0.25, 0.75, ring) * (0.4 + 0.6 * rays))
    color = mixed(color, tint('#17483a'), ease(0.84, 0.92, ring))
    color = mixed(color, tint('#071511'), ease(1.08, 0.92, np.sqrt((u * 7.5) ** 2 + (v * 1.45) ** 2)) * (front > 0))
    return mixed(color, tint('#ffffff'), ease(0.17, 0.14, np.hypot(np.abs(u) - 0.3, v - 0.36)) * (front > 0) * (u * place[:, 0] < 0))


def ivory(place, normal, share, own):
    color = mixed(mixed('#9a6a3e', '#e3cfa8', ease(0.02, 0.3, share)), '#fff6e2', ease(0.3, 0.7, share))
    color = mixed(color, tint('#8a5a32'), ease(0.6, 0.8, fuzz(place * (45, 45, 8), 7)) * ease(0.9, 0.3, share) * 0.5)
    return color * (0.84 + 0.14 * own)[:, None]


def hooked(place, normal, share, own):
    color = mixed(mixed('#4b4745', '#837b75', ease(0.0, 0.45, share)), '#d5cdc2', ease(0.5, 0.95, share))
    return color * (0.9 + 0.12 * normal[:, 2])[:, None]


def prong(place, normal):
    spot = HEAD.local(place)
    ring = np.sin(spot[:, 1] * 50 + 1.5 * fuzz(spot * 6, 3))
    color = mixed(mixed('#8a6f58', '#c9b08c', ease(0.1, 0.4, spot[:, 1])), '#f0e4cb', ease(0.4, 0.75, spot[:, 1]))
    color = color * (0.86 + 0.14 * normal[:, 2])[:, None]
    return mixed(color, tint('#6a4c3a'), ease(0.75, 0.98, ring) * ease(0.65, 0.4, spot[:, 1]) * 0.45)


def moulded(place, normal, dark, middle, light, seed=0):
    up = 0.5 + 0.5 * normal[:, 2] + 0.3 * (clouded(place * 2.2, 60 + seed) - 0.5)
    color = mixed(mixed(dark, middle, ease(0.05, 0.5, up)), light, ease(0.55, 1.05, up))
    grain = clouded(place * (15, 15, 9), 63 + seed) - 0.5
    return color * (1 + 0.22 * grain)[:, None]


def tarnish(color, place, where):
    share = ease(0.42, 0.6, where + 0.5 * (clouded(place * 7, 35) - 0.5))
    return mixed(color, mixed(GREEN, PATINA, ease(0.3, 0.7, clouded(place * 12, 5))), share * 0.75)


def armoured(place, limbs, belly):
    height, name = ROWS(place)
    share = (1 - belly) * (1 - 0.35 * limbs) * ease(0.36, 0.56, place[:, 2] + 0.35 * ease(0.6, 1.2, place[:, 1]))
    return height, name, share


def patch(place, x, y, own, seed):
    at = np.stack([own * 91.7 + seed, own * 47.3 + seed], 1)
    middle = np.stack([1.3 * hashed(at, 1) - 0.65, 1.1 * hashed(at, 2) - 0.4], 1)
    size = 0.5 + 0.35 * hashed(at, 3)
    offset = np.stack([x, y], 1) - middle
    rough = 1.5 * (clouded(place * 9, 70 + seed) - 0.5)
    inner = 1 - np.linalg.norm(offset, axis=1) / size + rough
    hard = ease(-0.25, 0.25, offset @ np.array((-0.5, 0.85)))
    return np.clip(inner / (0.06 + 0.45 * (1 - hard)), 0, 1), inner * hard


def muzzle(place):
    gap, name, _ = cells(place * (7, 6, 7.5), 5)
    return ease(0.0, 0.28, gap), name, ease(-0.2, -0.08, place[:, 2]) * (0.55 + 0.45 * ease(-0.02, 0.1, place[:, 2]))


def linkage(place, normal):
    color = moulded(place, normal, tint('#3d3b3d'), tint('#77736f'), tint('#b5afa6'), 7)
    color = mixed(color, tint('#b0602c'), ease(0.5, 0.56, 0.75 * clouded(place * 7, 72) + 0.25 * clouded(place * 20, 75)) * 0.8)
    return tarnish(color, place, ease(0.5, 0.75, clouded(place * 4, 73)) * 0.7)


def build():
    dice = np.random.default_rng(11)
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-1.15, -1.0, -0.06), (1.2, 1.65, 1.35), 0.0155), hide, hidden, wear=0.3)
    mesh, paint, relief, traits, wear = plates(dice)
    dragon.add('plates', mesh, paint, relief, traits, wear)
    for name, shape, low, high, metal in (('head', skull, (-0.45, -1.1, -0.35), (0.45, 0.5, 0.42), visor), ('jaw', jaw, (-0.42, -1.0, -0.62), (0.42, 0.4, 0.02), strap)):
        dragon.add(name, HEAD.moved(voxels(shape, low, high, 0.0115)), headed(metal), cranial(metal), wear=0.3)
    dragon.add('eyes', HEAD.moved(pair(voxels(lambda P: ball(P, EYE, 0.078), EYE - 0.1, EYE + 0.1, 0.007))), look, wear=0)

    horns = together(
        skin(Tube([(0.15, 0.05, 0.12, 0.085), (0.3, 0.25, 0.27, 0.07), (0.4, 0.52, 0.38, 0.05), (0.44, 0.8, 0.6, 0.012)], 60), 24),
        skin(Tube([(-0.15, 0.05, 0.12, 0.085), (-0.3, 0.25, 0.27, 0.07), (-0.38, 0.45, 0.35, 0.057), (-0.383, 0.462, 0.355, 0.03)], 45), 24))
    dragon.add('horns', HEAD.moved(horns), prong, lambda place, normal: 0.004 * np.sin(HEAD.local(place)[:, 1] * 50), wear=0.2)

    upper = spline([(0.05, -1.0, -0.06), (0.12, -0.95, -0.075), (0.175, -0.8, -0.1), (0.185, -0.64, -0.07), (0.225, -0.46, -0.115), (0.235, -0.26, -0.1)], 8)
    lower = spline([(0.05, -0.9, -0.34), (0.115, -0.84, -0.33), (0.135, -0.66, -0.31), (0.155, -0.46, -0.27), (0.18, -0.26, -0.22)], 6)
    longs, shorts = np.array([0.08, 0.1, 0.17, 0.08, 0.07, 0.15, 0.11, 0.07]), np.array([0.08, 0.17, 0.08, 0.13, 0.07, 0.1])
    teeth = []
    for side in (1, -1):
        for line, sizes, up in ((upper, longs, -1), (lower, shorts, 1)):
            sizes = sizes * dice.uniform(0.8, 1.2, len(sizes))
            if side > 0 and up < 0:
                sizes[4] = 0.045
            ways = np.stack([dice.uniform(-0.12, 0.3, len(line)), dice.uniform(-0.3, 0.12, len(line)), np.full(len(line), up)], 1)
            teeth.append(locks(line * (side, 1, 1), ways * (side, 1, 1), sizes + 0.02, sizes * 0.18 + 0.014, 0, 0, 0.9, 12))
    which, share = strands(28, 12)
    dragon.add('teeth', HEAD.moved(together(*teeth)), ivory, traits=(share, dice.random(28)[which]), wear=0.2)
    dragon.add('tongue', HEAD.moved(skin(Tube([(0, 0.0, -0.24, 0.09), (0, -0.3, -0.27, 0.1), (0, -0.56, -0.33, 0.08), (0, -0.7, -0.35, 0.03)], 24, flat=0.4), 16)), lambda place, normal: mixed('#7c2a26', '#c0604f', clouded(place * 8, 2)), wear=0.2)
    dragon.add('chain', chain(), linkage, wear=0.3)

    roots, ways, sizes = [], [], []
    for side, y, _ in FEET:
        for a, end in zip((-0.62, -0.08, 0.42, 0.95), toes(y)):
            way = np.array((np.sin(a), -np.cos(a), 0))
            roots.append((np.array(end) + way * 0.015 + (0, 0, 0.015)) * (side, 1, 1))
            ways.append((way + (0, 0, 0.12)) * (side, 1, 1))
            sizes.append(dice.uniform(0.19, 0.25))
    which, share = strands(len(roots), 14)
    dragon.add('claws', locks(roots, ways, np.array(sizes), 0.052, 0.45, 0, 1.15, 14), hooked, traits=(share, dice.random(len(roots))[which]), wear=0.2)
    return dragon
