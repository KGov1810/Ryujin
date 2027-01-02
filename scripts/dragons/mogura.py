import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, facesof, limb, linked, locks, mixed, pair, pointsof, rounded, shaped, sheet, shingles, skin, spline, strands, tint, together, twin, unit, voxels
from painting import hashed

NIGHT, DEEP, VELVET, FAWN, SHEEN = '#1a110e', '#291a15', '#563b2f', '#86654f', '#b89780'
RAW, FLESH, BLUSH = '#703f39', '#ad7264', '#d3a594'
SCUTE, PLATE, RIM = '#7a5547', '#a98070', '#cfac97'
SILT, SOIL, DUST, CLAY = '#33281f', '#75604c', '#9a856b', '#b8a68a'
PEBBLE, SLATE, FERN, MOSS = '#8c8273', '#5b5147', '#474a30', '#77784d'
PEAT, HORN, WORN, IVORY = '#34261d', '#7d654c', '#c7b38d', '#e9dec0'
HEAD = Frame((0, -1.04, 1.17), pitch=0.1, size=1.15)
BACK = -np.pi / 2
LINE = [
    (0, -1.0, 1.15, 0.2), (0, -0.82, 1.12, 0.27), (0, -0.58, 0.98, 0.45), (0, -0.28, 0.86, 0.59), (0, 0.1, 0.82, 0.63),
    (0, 0.48, 0.76, 0.57), (0, 0.8, 0.62, 0.41), (0, 1.02, 0.48, 0.27), (0.04, 1.28, 0.4, 0.2), (0.16, 1.5, 0.35, 0.13), (0.34, 1.62, 0.37, 0.07), (0.52, 1.64, 0.42, 0.028),
]
BODY = Tube(LINE, 220, flat=0.9)
TAIL = shingles(Tube(LINE[6:], 120, flat=0.9), 0.15, 0.62)
SPAN = np.append(0, np.cumsum(np.linalg.norm(np.diff(BODY.middle, axis=0), axis=1)))
PAWS = ((1, -0.82), (-1, -0.66))
HIND = ((1, 0.58), (-1, 0.74))
STEP = 0.125
CREASES = ((0.2, 0.05, 0.0, 1.0, 3.2, 0.8), (0.34, 0.1, 0.0, 1.0, 2.9, 0.9), (1.08, -0.1, 1.0, 0.85, 2.45, 0.8), (1.21, -0.13, 1.3, 1.0, 2.25, 0.6), (1.36, -0.17, 1.2, 0.85, 2.35, 0.7))


def arm(side, y):
    return Tube([(side * 0.22, -0.34, 1.05, 0.3), (side * 0.42, -0.42, 0.82, 0.28), (side * 0.84, y + 0.44, 0.5, 0.2), (side * 0.74, y + 0.15, 0.2, 0.165), (side * 0.82, y - 0.12, 0.1, 0.2)], 60)


def thigh(side, y):
    return Tube([(side * 0.2, y, 0.88, 0.25), (side * 0.44, y, 0.62, 0.24), (side * 0.64, y - 0.17, 0.42, 0.15), (side * 0.6, y + 0.15, 0.2, 0.1), (side * 0.62, y - 0.12, 0.07, 0.12)], 60)


LIMBS = [arm(*paw) for paw in PAWS] + [thigh(*foot) for foot in HIND]


def fingers(side, y):
    found = []
    for across, ahead in ((-0.18, 0.15), (-0.06, 0.2), (0.07, 0.19), (0.18, 0.11)):
        start = np.array((side * (0.82 + across), y - ahead, 0.12))
        found.append((start, unit(np.array((side * (0.25 + across * 0.9), -1.0, 0)))))
    return found


def paw(P, side, y):
    wrist, palm = np.array((side * 0.74, y + 0.15, 0.21)), np.array((side * 0.815, y + 0.01, 0.135))
    parts = [ball(P, palm, (0.235, 0.19, 0.11)), limb(P, wrist, palm, 0.155, 0.12), ball(P, (side * 0.62, y + 0.08, 0.09), (0.085, 0.13, 0.075))]
    digits = []
    for start, way in fingers(side, y):
        knob = start - way * 0.1 + (0, 0, 0.05)
        digits.append(blend(0.012, limb(P, palm * 0.6 + start * 0.4 + (0, 0, 0.06), knob, 0.05, 0.056), ball(P, knob, (0.065, 0.07, 0.062)), limb(P, knob, start + (0, 0, 0.005), 0.062, 0.072), ball(P, start + way * 0.01, (0.073, 0.06, 0.07))))
    webs = [limb(P, a[0] - a[1] * 0.03 - (0, 0, 0.045), b[0] - b[1] * 0.03 - (0, 0, 0.045), 0.04, 0.04) for a, b in zip(fingers(side, y)[:-1], fingers(side, y)[1:])]
    return blend(0.014, blend(0.03, *parts), *webs, *digits)


def toes(side, y):
    return [np.array((side * (0.62 + shift), y - reach, 0.06)) for shift, reach in ((-0.115, 0.17), (0.02, 0.22), (0.15, 0.16))]


def legs(P):
    parts = []
    for side, y in PAWS:
        shoulder, elbow, wrist = (side * 0.42, -0.42, 0.82), (side * 0.84, y + 0.44, 0.5), (side * 0.74, y + 0.15, 0.2)
        parts.append(blend(0.022,
            blend(0.03, ball(P, (side * 0.46, -0.42, 0.78), (0.27, 0.32, 0.33)), limb(P, shoulder, elbow, 0.25, 0.16)),
            ball(P, (side * 0.68, y * 0.45 + 0.02, 0.74), (0.19, 0.22, 0.2)), ball(P, (side * 0.66, y + 0.56, 0.58), (0.15, 0.17, 0.16)),
            ball(P, (side * 0.86, y + 0.5, 0.5), (0.1, 0.11, 0.11)),
            limb(P, elbow, wrist, 0.165, 0.135), ball(P, (side * 0.91, y + 0.31, 0.42), (0.125, 0.18, 0.18)), ball(P, (side * 0.74, y + 0.3, 0.37), (0.13, 0.17, 0.16)),
            ball(P, (side * 0.87, y + 0.14, 0.235), (0.062, 0.07, 0.062)), paw(P, side, y)))
    for side, y in HIND:
        knee, hock, foot = (side * 0.64, y - 0.17, 0.42), (side * 0.6, y + 0.15, 0.2), (side * 0.62, y - 0.03, 0.095)
        digits = [blend(0.01, limb(P, foot, tip + (0, 0.07, 0.035), 0.07, 0.058), ball(P, tip + (0, 0.06, 0.035), (0.055, 0.06, 0.055)), limb(P, tip + (0, 0.06, 0.03), tip, 0.053, 0.048)) for tip in toes(side, y)]
        parts.append(blend(0.022,
            blend(0.03, ball(P, (side * 0.42, y, 0.64), (0.24, 0.31, 0.3)), limb(P, (side * 0.44, y, 0.62), knee, 0.21, 0.135)),
            ball(P, (side * 0.56, y - 0.06, 0.55), (0.15, 0.2, 0.17)), ball(P, (side * 0.65, y - 0.19, 0.43), (0.1, 0.095, 0.1)),
            limb(P, knee, hock, 0.13, 0.092), ball(P, (side * 0.62, y + 0.03, 0.34), (0.11, 0.14, 0.11)), ball(P, (side * 0.6, y + 0.2, 0.2), (0.072, 0.075, 0.075)),
            limb(P, hock, foot, 0.095, 0.09), ball(P, foot, (0.135, 0.14, 0.088)), *digits))
    return blend(0.025, *parts)


def trunk(P):
    Q = twin(P)
    return blend(0.05, BODY.field(P), ball(Q, (0.27, -0.36, 1.1), (0.24, 0.32, 0.25)), ball(Q, (0.31, 0.6, 0.86), (0.25, 0.32, 0.27)), ball(Q, (0.16, -0.72, 0.84), (0.17, 0.17, 0.2)), limb(P, (0, -1.1, 1.06), (0, -0.84, 1.0), 0.13, 0.2))


def flesh(P):
    return blend(0.035, trunk(P), legs(P))


def creased(run, front):
    roll, dark = np.zeros(len(run)), np.zeros(len(run))
    for at, lean, bow, low, high, power in CREASES:
        away = run - at - lean * (front - 1.6) - 0.05 * np.sin(front * 2.3 + at * 9) * bow
        on = ease(low, low + 0.25, front) * ease(high, high - 0.35, front) * power
        roll += on * (0.017 * np.exp(-(((np.abs(away) - 0.055) / 0.04) ** 2)) - 0.02 * np.exp(-((away / 0.018) ** 2)))
        dark = np.maximum(dark, on * ease(0.034, 0.004, np.abs(away)))
    return roll, dark


def scutes(place):
    found, gap, spare = np.zeros(len(place)), np.full(len(place), 9.0), np.full(len(place), 9.0)
    for side, y in PAWS:
        for k, (start, way) in enumerate(fingers(side, y)):
            offset = (place - start)[:, :2]
            ahead = offset @ way[:2]
            aside = np.abs(offset[:, 0] * way[1] - offset[:, 1] * way[0])
            held = ahead + 0.027 * k + 9 * aside**2
            aside = np.where(ahead < 0.14, aside, 9.0)
            nearer = aside < gap
            spare = np.where(nearer, gap, np.minimum(spare, aside))
            found, gap = np.where(nearer, held, found), np.where(nearer, aside, gap)
    return found, gap


def read(place):
    P = place.T.astype('f')
    apart = legs(P) - trunk(P)
    along, turn, away = BODY.where(place)
    run = np.interp(along, np.linspace(0, 1, BODY.count), SPAN)
    limbs = ease(0.01, -0.01, apart)
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(run, (0, 0.3, 0.6, 1.2, 1.9, 2.2, 3.2), (1.3, 1.1, 0.85, 0.72, 0.72, 0.8, 0.8))
    step = run / STEP + 0.55 * np.abs(place[:, 0]) * ease(2.4, 1.8, run)
    row, step = np.floor(step), step - np.floor(step)
    wide = wide * (1 - 0.06 * np.abs(2 * step - 1) ** 3)
    belly = ease(0.03, 0.05, run) * ease(wide + 0.015, wide - 0.015, front) * (1 - limbs)
    seam = np.maximum(ease(0.045, 0.0, np.abs(apart)), ease(0.07, 0.01, np.abs(front - wide)) * (1 - limbs))
    found = [leg.where(place) for leg in LIMBS]
    near = np.stack([far - leg._read(leg.radius, share) for leg, (share, _, far) in zip(LIMBS, found)]).argmin(0)
    share, spin = (np.stack([one[k] for one in found])[near, np.arange(len(place))] for k in (0, 1))
    return run, front, belly, limbs, row, step, seam, share, near, np.cos(turn), np.sin(turn), np.cos(spin), np.sin(spin)


def napped(run, limbs, share, c, s, cs, ss):
    trunkwise = np.stack([c * 52, s * 52, run * 17], 1)
    limbwise = np.stack([cs * 19, ss * 19, share * 24], 1)
    return fuzz(np.where(limbs[:, None] > 0.5, limbwise, trunkwise), 5)


def bare(near, share, limbs):
    return limbs * np.where(near < 2, ease(0.66, 0.8, share), ease(0.7, 0.84, share))


def relief(place, normal):
    run, front, belly, limbs, row, step, seam, share, near, *_ = read(place)
    hand = bare(near, share, limbs)
    roll = creased(run, front)[0] * (1 - limbs)
    spine = (np.pi - front) * np.interp(run, (0, 0.5, 1.2, 1.9, 2.6, 3.2), (0.2, 0.42, 0.55, 0.38, 0.2, 0.05))
    knuckle = (0.5 + 0.5 * np.cos(run * TAU / 0.15)) ** 1.5
    ridge = np.exp(-((spine / 0.06) ** 2)) * (0.014 + 0.03 * knuckle) * ease(0.15, 0.4, run) * ease(2.5, 2.1, run) * (1 - limbs)
    ribs = 0.011 * np.cos((run - 0.14 * front) * TAU / 0.16) * ease(1.05, 1.35, front) * ease(2.3, 1.9, front) * ease(0.95, 1.05, run) * ease(1.5, 1.42, run) * (1 - limbs)
    ahead, gap = scutes(place)
    tooth = (ahead / 0.066) % 1
    digit = 0.007 * ease(0, 0.7, tooth) * ease(1, 0.8, tooth) * ease(0.056, 0.042, gap) * ease(-0.13, -0.1, ahead) * ease(0.1, 0.5, normal[:, 2]) * hand * (near < 2)
    pebbles = 0.005 * ease(0.03, 0.25, cracks(place * 17, 6)[1]) * hand * ease(-0.1, 0.2, normal[:, 2])
    tail = ease(2.05, 2.35, run) * (1 - belly) * (1 - limbs)
    plates = belly * (0.006 + 0.022 * ease(0, 0.75, step) * ease(1, 0.8, step))
    return (roll + ridge + ribs) * (1 - belly) + digit + pebbles + plates + 0.014 * tail * TAIL(place)[0]


MASSES = [(0.3, -0.38, 1.36, 0.34), (0.32, 0.6, 1.1, 0.32), (0.58, 0.05, 1.08, 0.36)]
MASSES = [(side * x, y, z, wide) for side in (1, -1) for x, y, z, wide in MASSES] + [spot for side, y in PAWS for spot in (
    (side * 0.74, y * 0.45 + 0.0, 0.94, 0.3), (side * 1.0, y + 0.34, 0.5, 0.22))] + [spot for side, y in HIND for spot in ((side * 0.64, y - 0.02, 0.74, 0.26), (side * 0.72, y - 0.14, 0.48, 0.15))]


def shone(place):
    return np.max([ease(1, 0.1, np.linalg.norm(place - (x, y, z), axis=1) / wide) for x, y, z, wide in MASSES], axis=0)


def velvet(shade, sheen, nap, broad):
    color = mixed(FAWN, VELVET, ease(0.1, 0.5, shade))
    color = mixed(color, tint(DEEP), ease(0.5, 0.95, shade) * 0.85)
    color = mixed(color, tint(SHEEN), sheen**1.3 * (0.32 + 0.4 * (broad - 0.5)))
    color = mixed(color, color * 0.78, ease(0.46, 0.22, nap) * 0.5)
    return mixed(color, color**0.86, ease(0.56, 0.8, nap) * (0.35 + 0.5 * sheen))


def hide(place, normal):
    run, front, belly, limbs, row, step, seam, share, near, *round = read(place)
    hand = bare(near, share, limbs)
    nap, spots = napped(run, limbs, share, *round), clouded(place * 2, 3)
    shade = ease(0.9, 3.0, front) * (1 - limbs) + limbs * np.interp(share, (0, 0.3, 0.55, 0.75), (0.52, 0.34, 0.5, 1.0))
    color = velvet(shade + 0.1 * (spots - 0.5), shone(place), nap, spots)
    ridge = (np.pi - front) * np.interp(run, (0, 0.5, 1.2, 1.9, 2.6, 3.2), (0.2, 0.42, 0.55, 0.38, 0.2, 0.05))
    color = mixed(color, tint(NIGHT), ease(0.13, 0.02, ridge) * (1 - limbs) * 0.22)
    color = mixed(color, tint(SOIL), ease(-0.5, 0.05, covered(place)) * ease(0.5, 0.75, fuzz(place * 55, 64) + 0.3 * covered(place)) * 0.55)
    dark = creased(run, front)[1] * (1 - limbs)
    color = mixed(color, tint(NIGHT), dark * 0.5)
    color = mixed(color, tint(NIGHT), seam * 0.5)

    height, seed = TAIL(place)
    scaled = mixed(mixed(DEEP, VELVET, 0.3 + 0.8 * height + 0.4 * (seed - 0.5)), tint(FAWN), ease(0.7, 1.0, height) * 0.7)
    scaled = mixed(scaled, tint(NIGHT), ease(0.35, 0.1, height) * 0.7)
    color = mixed(color, scaled, ease(2.05, 2.35, run + 0.1 * (nap - 0.5)) * (1 - limbs))

    near_cell, rim = cracks(place * 17, 6)
    ahead, gap = scutes(place)
    gap = np.where(near < 2, gap, 0.0)
    tooth = (ahead / 0.066) % 1
    leather = mixed(mixed(DEEP, SCUTE, 0.45 + 0.6 * (spots - 0.3) + 0.5 * near_cell), tint(NIGHT), ease(0.16, 0.03, rim) * 0.55)
    leather = mixed(leather, tint(PLATE), ease(0.3, 0.55, rim) * 0.35)
    digit = mixed(mixed(SCUTE, PLATE, ease(0.2, 0.85, tooth) * 0.8), tint(NIGHT), np.maximum(ease(0.14, 0.03, tooth), ease(0.95, 1.0, tooth)) * 0.42)
    leather = mixed(leather, digit, ease(0.047, 0.04, gap) * ease(-0.13, -0.1, ahead) * (near < 2))
    pink = mixed(mixed(RAW, FLESH, ease(-0.16, 0.02, ahead)), tint(BLUSH), 0.5 * ease(0.45, 0.75, fuzz(place * 22, 8)))
    leather = mixed(leather, pink, np.maximum(ease(0.044, 0.053, gap) * ease(-0.15, -0.08, ahead) * (near < 2), ease(-0.15, -0.5, normal[:, 2])))
    color = mixed(color, leather, ease(0.35, 0.6, hand + 0.3 * (nap - 0.5)))

    under = mixed(mixed(SCUTE, PLATE, ease(0.05, 0.7, step)), tint(RIM), ease(0.45, 0.95, step) * 0.55 + 0.4 * (spots - 0.5))
    line = fuzz(np.stack([place[:, 0] * 45, step * 1.2, row], 1), 7)
    under = mixed(under, under * 0.8, ease(0.45, 0.25, line) * 0.5)
    under = mixed(under, tint(DEEP), np.maximum(ease(0.16, 0.02, step), ease(0.97, 1.0, step)) * 0.8)
    under = mixed(under, tint(DEEP), ease(2.3, 3.1, run) * 0.5 + ease(0.3, 0.08, run) * 0.6 + seam * 0.45)
    return mixed(color, under, belly)


def plots(spot, seed):
    base = np.floor(spot)
    first, second, name = np.full(len(spot), 9.0), np.full(len(spot), 9.0), np.zeros(len(spot))
    for corner in np.ndindex(3, 3, 3):
        cell = base + np.array(corner) - 1
        away = np.linalg.norm(cell + 0.1 + 0.8 * np.stack([hashed(cell, seed + k) for k in range(3)], 1) - spot, axis=1)
        closer = away < first
        second = np.where(closer, first, np.minimum(second, away))
        name = np.where(closer, hashed(cell, seed + 7), name)
        first = np.where(closer, away, first)
    return name, second - first


def settled(u, turn, lift=0.0):
    u, turn = np.broadcast_arrays(np.atleast_1d(np.asarray(u, float)), np.asarray(turn, float))
    out, spot = BODY.out(u, turn), BODY.at(u, turn)
    for _ in range(12):
        spot = spot - out * flesh(spot.T.astype('f'))[:, None] * 0.8
    return spot + out * lift, out


def patches():
    dice = np.random.default_rng(8)
    spots = []
    for u, swing, size in (
        (0.23, -0.6, 0.25), (0.25, 0.62, 0.24), (0.27, 0.0, 0.22), (0.33, -0.35, 0.2), (0.4, 0.12, 0.17), (0.43, 0.72, 0.12),
        (0.52, 0.12, 0.16), (0.55, -0.5, 0.13), (0.62, 0.05, 0.11),
    ):
        middle = settled(u, BACK + swing)[0][0]
        spots.append((middle, size))
        for _ in range(4):
            turn = dice.uniform(0, TAU)
            spots.append((middle + np.array((np.cos(turn), np.sin(turn) * 1.25, 0)) * size * dice.uniform(0.6, 0.9), size * dice.uniform(0.4, 0.6)))
    return spots


PATCHES = patches()


def covered(place):
    return np.max([1 - np.linalg.norm((place - at) * (1, 0.9, 0.7), axis=1) / size for at, size in PATCHES], axis=0)


def earth(place):
    bent = place + 0.05 * np.stack([fuzz(place * 6, seed) - 0.5 for seed in (51, 52, 53)], 1) * 2
    name, rim = plots(bent * (5.2, 4, 5.2), 12)
    return covered(place) + 0.22 * (name - 0.5) + 0.75 * (clouded(place * (8, 6, 8), 54) - 0.5) + 0.12 * (fuzz(place * 34, 56) - 0.5), name, rim


def broken(place):
    return ease(0.42, 0.56, clouded(place * 3.4, 57))


def crust(P):
    cover, name, rim = earth(P.T.astype(float))
    tall = -0.025 - 0.1 * ease(-0.15, -0.6, covered(P.T.astype(float))) + 0.05 * ease(-0.05, 0.12, cover) + 0.024 * ease(0.1, 0.6, cover) + 0.014 * (name - 0.5)
    split = 0.02 * ease(0.1, 0.02, rim) * broken(P.T)
    return flesh(P) - tall + split - 0.008 * (fuzz(P.T * 20, 55) - 0.5)


def largest(mesh):
    place, faces = pointsof(mesh), facesof(mesh)
    root = linked(len(place), np.concatenate([faces[:, k] for k in range(4)]), np.concatenate([faces[:, (k + 1) % 4] for k in range(4)]))
    names, sizes = np.unique(root, return_counts=True)
    kept = root == names[sizes.argmax()]
    return shaped(mesh.name, place[kept], (np.cumsum(kept) - 1)[faces[kept[faces[:, 0]]]])


def soil(place, normal):
    cover, name, rim = earth(place)
    spots, grain = clouded(place * 5, 61), fuzz(place * 60, 62)
    color = mixed(SOIL, DUST, 0.35 + 0.4 * (name - 0.5) + 1.2 * (spots - 0.4) + 0.3 * ease(0, 0.6, cover))
    color = mixed(color, tint(CLAY), ease(0.14, 0.24, rim) * ease(0.42, 0.28, rim) * broken(place) * 0.4)
    color = mixed(color, tint(SILT), ease(0.085, 0.03, rim) * broken(place) * 0.85)
    fine = cracks(place * 17, 63)[1]
    color = mixed(color, tint(SILT), ease(0.07, 0.02, fine) * ease(0.45, 0.6, spots) * 0.5)
    color = mixed(color, color * 0.72, ease(0.35, 0.2, grain) * 0.5)
    color = mixed(color, tint(CLAY), ease(0.72, 0.85, grain) * 0.4)
    return mixed(color, tint(SILT), ease(0.12, -0.02, cover) * 0.6)


STONES = ((0.225, -0.75, 0.058), (0.255, 0.35, 0.07), (0.27, 0.5, 0.042), (0.325, -0.5, 0.052), (0.4, 0.2, 0.055), (0.515, -0.05, 0.046))


def stones():
    dice = np.random.default_rng(15)
    parts = []
    for u, swing, size in STONES:
        at = settled(u, BACK + swing, 0.022)[0][0]
        ways = unit(dice.normal(size=(13, 3)))
        parts.append((at, ways, size * dice.uniform(0.75, 1.05, 13), size))
    field = lambda P: np.minimum.reduce([-blend(0.008, *(size - way @ (P - at[:, None].astype('f')) for way, size in zip(ways, sizes))) for at, ways, sizes, _ in parts])
    return voxels(field, (-0.85, -0.75, 0.6), (0.85, 1.05, 1.75), 0.008)


def stony(place, normal):
    spots, grain = clouded(place * 12, 71), fuzz(place * 70, 72)
    color = mixed(SLATE, PEBBLE, 0.3 + 1.1 * (spots - 0.3) + 0.35 * normal[:, 2])
    color = mixed(color, color * 0.75, ease(0.35, 0.2, grain) * 0.6)
    return mixed(color, tint('#b8b1a2'), ease(0.7, 0.85, grain) * 0.5)


def cushions():
    dice = np.random.default_rng(6)
    spots = []
    for u, swing, size in ((0.235, 0.98, 0.075), (0.3, -0.72, 0.08), (0.37, 0.38, 0.065), (0.5, 0.3, 0.06)):
        middle = settled(u, BACK + swing, 0.025)[0][0]
        spots.append((middle, size))
        spots += [(settled(u + dice.uniform(-0.022, 0.022), BACK + swing + dice.uniform(-0.15, 0.15), 0.02)[0][0], size * dice.uniform(0.4, 0.7)) for _ in range(4)]
    field = lambda P: blend(0.012, *(ball(P, at, (size, size, size * 0.45)) for at, size in spots)) - 0.02 * (fuzz(P.T * 46, 81) - 0.35)
    return voxels(field, (-0.85, -0.75, 0.6), (0.85, 1.05, 1.75), 0.008)


def mossy(place, normal):
    tip = fuzz(place * 46, 81)
    color = mixed(FERN, MOSS, ease(0.25, 0.75, tip) + 0.5 * (clouded(place * 8, 82) - 0.5))
    return mixed(color, tint('#33351f'), ease(0.35, 0.15, tip) * 0.6)


def roots():
    made = []
    for path, wide in (
        (((0.21, 0.1), (0.24, 0.3), (0.26, 0.62), (0.3, 0.9), (0.31, 1.25), (0.335, 1.42)), 0.025), (((0.255, 0.55), (0.285, 0.5), (0.32, 0.62), (0.35, 0.9)), 0.019),
        (((0.29, 0.1), (0.3, -0.25), (0.28, -0.6), (0.31, -0.95), (0.3, -1.3)), 0.023), (((0.295, -0.5), (0.34, -0.62), (0.37, -0.9)), 0.018),
        (((0.48, -0.15), (0.53, 0.05), (0.56, 0.35), (0.6, 0.5)), 0.019),
    ):
        u, swing = np.array(path).T
        line = settled(u, BACK + swing, np.full((len(u), 1), 0.035))[0]
        line[-1] = settled(u[-1], BACK + swing[-1], 0.008)[0]
        made.append(skin(Tube(np.column_stack([line, np.linspace(wide, 0.016, len(u))]), 40), 8))
    return together(*made)


def rooty(place, normal):
    line = fuzz(place * (40, 40, 40), 91)
    return mixed(mixed('#4d3828', '#a5875f', 0.2 + 0.9 * line), tint('#c9ae82'), ease(0.65, 0.85, line) * 0.5)


def lips(y):
    return -0.088 + 0.012 * np.sin((y + 0.3) * 15) + 0.05 * ease(-0.1, 0.08, y)


def skull(P):
    Q = twin(P)
    x, y, z = Q
    head = blend(0.035,
        ball(Q, (0, 0.05, 0.03), (0.205, 0.22, 0.155)),
        limb(Q, (0, -0.05, 0.0), (0, -0.34, -0.012), 0.148, 0.094),
        ball(Q, (0.135, 0.04, -0.05), (0.1, 0.15, 0.1)))
    jaw = blend(0.03, limb(Q, (0.135, 0.08, -0.135), (0.052, -0.3, -0.135), 0.068, 0.046), limb(Q, (0, 0.05, -0.15), (0, -0.31, -0.138), 0.092, 0.054))
    head = blend(0.01, head, jaw)
    head = blend(0.014, head,
        limb(Q, (0.042, -0.29, 0.066), (0.108, -0.18, 0.118), 0.018, 0.034), limb(Q, (0.108, -0.18, 0.118), (0.19, -0.03, 0.15), 0.036, 0.042), limb(Q, (0.19, -0.03, 0.15), (0.29, 0.15, 0.175), 0.04, 0.008),
        limb(Q, (0.082, -0.3, -0.035), (0.18, -0.06, -0.01), 0.02, 0.04), limb(Q, (0.18, -0.06, -0.01), (0.3, 0.15, -0.02), 0.04, 0.008),
        limb(Q, (0.135, 0.03, -0.155), (0.225, 0.19, -0.205), 0.044, 0.008), limb(Q, (0.06, -0.24, -0.17), (0.085, -0.13, -0.235), 0.026, 0.007),
        limb(Q, (0, -0.33, 0.07), (0, -0.06, 0.165), 0.022, 0.04), ball(Q, (0.1, 0.06, 0.15), (0.08, 0.1, 0.06)))
    head = blend(0.008, head, limb(Q, (0.086, -0.235, 0.022), (0.15, -0.1, 0.04), 0.012, 0.018))
    head = carve(0.008, head, limb(Q, (0.1, -0.235, 0.052), (0.146, -0.125, 0.082), 0.02, 0.025))
    return carve(0.006, head, np.maximum(np.abs(z - lips(y)) - 0.006, np.maximum(y - 0.02, 0.05 - np.hypot(x, np.minimum(y + 0.3, 0)))))


def rolled(place):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    row = (y + 0.45 - 0.35 * x + 0.25 * np.maximum(z, 0)) / 0.046
    return row - np.floor(row), ease(-0.19, -0.23, y + 0.3 * x) * ease(lips(y) + 0.005, lips(y) + 0.03, z)


def wrinkles(place, normal):
    step, on = rolled(place)
    rim = cracks(place * (22, 16, 22), 4)[1]
    return 0.011 * on * np.sin(np.pi * step) ** 0.6 + 0.005 * ease(0.02, 0.2, rim) * (1 - on) * ease(0.1, -0.02, place[:, 1])


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    nap = fuzz(place * (52, 8, 52), 5)
    fur = velvet(0.62 + 0.3 * normal[:, 2] * ease(-0.2, 0.1, y) + 0.3 * (spots - 0.5) - 0.3 * ease(0.0, -0.16, z), 0.5 * ease(0.05, 0.16, x) * ease(-0.12, -0.02, z), nap, spots)
    near, rim = cracks(place * (22, 16, 22), 4)
    scaled = mixed(mixed(DEEP, VELVET, 0.55 + 0.9 * (spots - 0.5) + 0.3 * near), tint(SCUTE), ease(-0.05, -0.35, y) * 0.6)
    scaled = mixed(scaled, tint(NIGHT), ease(0.12, 0.02, rim) * 0.6)
    scaled = mixed(scaled, tint(SHEEN), ease(0.25, 0.5, rim) * 0.35)
    color = mixed(fur, scaled, ease(0.1, -0.04, y + 0.06 * (nap - 0.5)))
    step, on = rolled(place)
    rolls = mixed(mixed(VELVET, SCUTE, ease(-0.2, -0.36, y)), tint(FLESH), ease(-0.3, -0.42, y + 0.05 * (spots - 0.5)) * 0.8)
    rolls = mixed(rolls, tint(SHEEN), ease(0.3, 0.5, step) * ease(0.75, 0.55, step) * 0.35)
    rolls = mixed(rolls, tint(NIGHT), np.maximum(ease(0.16, 0.02, step), ease(0.9, 1.0, step)) * 0.6)
    color = mixed(color, rolls, on)
    color = mixed(color, mixed(SCUTE, PLATE, 0.3 + spots), ease(-0.1, -0.14, z) * ease(0.02, -0.06, y) * 0.8)
    brow = np.interp(y, (-0.29, -0.18, -0.03, 0.15), (0.085, 0.15, 0.188, 0.185))
    color = mixed(color, tint(SHEEN), ease(0.02, 0.006, np.abs(z - brow)) * ease(-0.29, -0.22, y) * ease(0.05, 0.075, x) * 0.6)
    cheek = np.interp(y, (-0.3, -0.06, 0.15), (-0.018, 0.025, -0.01))
    color = mixed(color, tint(SHEEN), ease(0.02, 0.006, np.abs(z - cheek)) * ease(-0.28, -0.18, y) * ease(0.1, 0.13, x) * 0.45)
    slant = z - 0.064 - 0.2 * (y + 0.175)
    socket = np.sqrt(((y + 0.175) / 0.076) ** 2 + (slant / 0.036) ** 2)
    color = mixed(color, tint('#100806'), ease(1.35, 0.85, socket) * ease(0.07, 0.085, x) * 0.95)
    lip, ahead = lips(y), ease(0.05, 0.0, y)
    color = mixed(color, tint(RIM), ease(0.034, 0.022, np.abs(z - lip + 0.016)) * ease(0.006, 0.014, lip - z) * ahead * 0.45)
    return mixed(color, tint('#100806'), ease(0.014, 0.007, np.abs(z - lip)) * ahead)


def gaze(place, normal):
    y = (place[:, 1] + 0.178) / 0.042
    z = (place[:, 2] - 0.062 - 0.2 * (place[:, 1] + 0.178)) / 0.022
    round = np.hypot(y, z)
    color = mixed('#e0a552', '#7c4420', ease(0.2, 0.95, round))
    color = mixed(color, tint('#0c0605'), np.maximum(ease(0.62, 0.48, np.hypot(y * 1.5, z * 0.9)), ease(0.85, 1.1, round)))
    return mixed(color, tint('#fff6e0'), ease(1.2, 0.7, np.hypot((y + 0.3) * 3.6, (z - 0.4) * 3)))


RAYS = (0.13, 0.1, 0.14, 0.115, 0.095, 0.12, 0.09, 0.11, 0.1, 0.125, 0.105, 0.14, 0.12, 0.145, 0.105)
SNOUT = np.array((0, -0.415, 0.022))


def tentacles():
    found = []
    for k, long in enumerate(RAYS):
        turn = (k + 0.5 + 0.16 * np.sin(k * 2.4)) * TAU / len(RAYS) - np.pi / 2
        out = np.array((np.cos(turn), 0, np.sin(turn)))
        wide = 0.5 + 0.4 * abs(out[0]) + 0.25 * min(out[2], 0) + 0.12 * max(out[2], 0)
        way = unit(out * (wide, 0, wide) + np.array((0, -0.62 - 0.12 * np.sin(k * 3.7), 0)))
        t = np.linspace(0, 1, 5)
        root = SNOUT + out * (0.074, 0, 0.05) + np.array((0, -0.018, 0))
        found.append((root + way * (long * t)[:, None] + np.array((0, -0.012, 0)) * t[:, None] ** 2, np.interp(t, (0, 0.5, 1), (0.02, 0.0155, 0.005))))
    return found


TENTACLES = tentacles()


def star(P):
    pad = blend(0.02, ball(P, SNOUT, (0.084, 0.05, 0.062)), ball(twin(P), SNOUT + (0.033, -0.03, 0.004), (0.036, 0.034, 0.034)))
    rays = [blend(0.004, *(limb(P, line[k], line[k + 1], wide[k], wide[k + 1]) for k in range(len(line) - 1))) for line, wide in TENTACLES]
    return carve(0.006, blend(0.004, pad, *rays), ball(twin(P), SNOUT + (0.036, -0.066, 0.004), (0.014, 0.024, 0.017)))


def fleshy(place, normal):
    best, share = np.full(len(place), 9.0), np.zeros(len(place))
    for line, wide in TENTACLES:
        for k in range(len(line) - 1):
            way = line[k + 1] - line[k]
            q = np.clip((place - line[k]) @ way / (way @ way), 0, 1)
            away = np.linalg.norm(place - line[k] - way * q[:, None], axis=1)
            share = np.where(away < best, (k + q) / (len(line) - 1), share)
            best = np.minimum(best, away)
    color = mixed(RAW, FLESH, 0.25 + 0.3 * (clouded(place * 14, 5) - 0.5) + 0.75 * ease(0.08, 0.45, share))
    color = mixed(color, tint(BLUSH), ease(0.5, 1.0, share) * 0.75)
    hole = np.sqrt(((np.abs(place[:, 0]) - 0.036) / 0.015) ** 2 + ((place[:, 1] - SNOUT[1] + 0.066) / 0.03) ** 2 + ((place[:, 2] - SNOUT[2] - 0.004) / 0.018) ** 2)
    return mixed(color, tint('#2a0e0c'), ease(1.4, 0.9, hole) * 0.95)


def horn(place, normal, share, turn):
    line = fuzz(np.stack([np.cos(turn) * 4, np.sin(turn) * 4, share * 2.5], 1), 5)
    color = mixed(PEAT, HORN, ease(0.05, 0.5, share + 0.16 * (line - 0.5)))
    color = mixed(color, tint(WORN), ease(0.4, 0.85, share + 0.16 * (line - 0.5)))
    color = mixed(color, tint(IVORY), ease(0.8, 1.0, share) * 0.6)
    color = mixed(color, color * 0.6, ease(0.45, 0.28, line) * 0.55)
    return mixed(color, tint(SOIL), ease(0.3, 0.1, share + 0.3 * (clouded(place * 9, 6) - 0.5)) * 0.35)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([np.cos(turn) * 5, np.sin(turn) * 5, share * 1.5], 1), 4)
    color = mixed(HORN, WORN, ease(0.02, 0.3, share + 0.15 * (line - 0.5)))
    color = mixed(color, tint(IVORY), ease(0.3, 0.8, share + 0.1 * (line - 0.5)) * 0.85)
    color = mixed(color, color * (0.72, 0.64, 0.54), ease(0.45, 0.28, line) * 0.6)
    color = mixed(color, tint(SOIL), ease(0.3, 0.08, share + 0.3 * (clouded(place * 14, 6) - 0.5)) * 0.6)
    return mixed(color, tint(PEAT), ease(0.18, 0.04, share) * 0.7)


def blades(rows, high=12, sides=8):
    roots, ways, tops, lengths, widths = (np.asarray(v, float) for v in zip(*rows))
    ways, count, t = unit(ways), len(rows), np.linspace(0, 1, high)
    ahead = unit(ways[:, None] + np.array((0, 0, -0.35)) * t[None, :, None])
    line = roots[:, None] + np.cumsum(ahead, 1) * (lengths / high)[:, None, None]
    way = unit(np.gradient(line, axis=1))
    up = unit(tops[:, None] - way * (way * tops[:, None]).sum(2)[..., None])
    side = np.cross(up, way)
    outline = np.maximum((0.55 + 0.45 * ease(0, 0.28, t)) * (1 - np.clip((t - 0.28) / 0.72, 0, 1) ** 1.6), 0.12)
    turn = np.arange(sides) * TAU / sides
    crest = np.where(np.sin(turn) > 0, np.abs(np.sin(turn)) ** 2, np.sin(turn) * 0.5) * 0.55
    rings = line[:, :, None] + (widths[:, None] * outline)[..., None, None] * (side[:, :, None] * np.cos(turn)[:, None] + up[:, :, None] * crest[:, None])
    made = [rounded(ring) for ring in rings]
    one = len(made[0][0])
    share = np.tile(np.concatenate([t.repeat(sides), (0, 1)]), count)
    across = np.tile(np.concatenate([np.tile(np.cos(turn), high), (0, 0)]), count)
    return shaped('blades', np.concatenate([v for v, _ in made]), np.concatenate([f + k * one for k, (_, f) in enumerate(made)])), (share, across, (np.arange(count) * 0.618 % 1).repeat(one))


def ruff():
    rows = []
    for side in (1, -1):
        rows += [(HEAD.world((side * x, y, z)), (side * a, b, c), (side * d, e, f), long, wide) for (x, y, z), (a, b, c), (d, e, f), long, wide in (
            ((0.1, 0.12, 0.13), (0.3, 1, 0.2), (0.3, 0, 1), 0.27, 0.06), ((0.17, 0.09, 0.07), (0.55, 1, 0.1), (1, -0.3, 0.6), 0.27, 0.062), ((0.19, 0.07, -0.01), (0.65, 1, -0.02), (1, -0.4, 0.1), 0.28, 0.064),
            ((0.185, 0.06, -0.08), (0.6, 1, -0.25), (1, -0.4, -0.2), 0.28, 0.062), ((0.14, 0.04, -0.15), (0.45, 1, -0.5), (0.7, -0.4, -0.7), 0.26, 0.06))]
    return blades(rows)


def tuft(place, normal, share, across, shade):
    line = fuzz(np.stack([across * 3.2 + shade * 40, share * 1.4, shade * 9], 1), 4)
    color = mixed(DEEP, VELVET, ease(0.05, 0.55, share + 0.25 * (shade - 0.5)))
    color = mixed(color, tint(SHEEN), ease(0.5, 1.0, share + 0.3 * (line - 0.5)) * 0.6)
    color = mixed(color, color * 0.66, ease(0.45, 0.25, line) * 0.6)
    return mixed(color, tint(SHEEN), ease(0.75, 0.98, np.abs(across)) * ease(0.2, 0.5, share) * 0.4)


def spines():
    rows = [((BODY.at(u, BACK + swing, -0.03)[0]), BODY.ahead(u)[0] + BODY.out(u, BACK + swing)[0] * 0.55, BODY.out(u, BACK + swing)[0], long, wide) for u, swing, long, wide in (
        (0.56, 0, 0.17, 0.05), (0.62, 0, 0.2, 0.054), (0.68, 0, 0.22, 0.056), (0.74, 0, 0.24, 0.056), (0.8, 0, 0.24, 0.054), (0.86, 0, 0.22, 0.05), (0.93, 0.5, 0.23, 0.05), (0.93, -0.5, 0.23, 0.05), (0.97, 0, 0.27, 0.05))]
    return blades(rows)


def spike(place, normal, share, across, shade):
    line = fuzz(np.stack([across * 3 + shade * 40, share * 1.5, shade * 9], 1), 4)
    color = mixed(mixed(DEEP, HORN, ease(0.1, 0.6, share + 0.2 * (line - 0.5))), tint(WORN), ease(0.55, 0.95, share) * 0.85)
    return mixed(color, color * 0.68, ease(0.45, 0.25, line) * 0.5)


def ear():
    t, x = np.linspace(0, 1, 14), np.linspace(-1, 1, 9)
    line = spline([(0.19, 0.07, 0.07), (0.285, 0.14, 0.1), (0.36, 0.24, 0.125)], 14)
    wide = np.interp(t, (0, 0.3, 0.7, 1), (0.045, 0.062, 0.042, 0.008))
    way = unit(np.gradient(line, axis=0))
    out = unit(np.cross(way, unit(np.array((0.5, -0.8, 0.3)))))
    ahead = np.cross(out, way)
    mesh = sheet(line[:, None] + out[:, None] * (wide[:, None] * x)[..., None] + ahead[:, None] * (wide[:, None] * (0.6 * x**2 - 0.3))[..., None], 0.04)
    return mesh, (np.tile(t.repeat(9), 2), np.tile(x, 28))


def listening(place, normal, share, across):
    line = fuzz(np.stack([across * 8, share * 2, share * 0], 1), 3)
    color = mixed(mixed(DEEP, VELVET, 0.3 + 0.8 * share + 0.4 * (line - 0.5)), tint(SHEEN), ease(0.75, 1, np.abs(across)) * 0.5)
    return mixed(color, mixed(RAW, SCUTE, 0.4 + share), ease(0.1, 0.5, -normal[:, 1]) * ease(0.8, 0.5, np.abs(across)) * 0.6)


def lengths(count, sides):
    return np.append(np.linspace(0, 1, count).repeat(sides), (0, 1)), np.append(np.tile(np.arange(sides) * TAU / sides, count), (0, 0))


def build():
    dragon = Sculpt()
    local = lambda paint: lambda place, normal, *traits: paint(HEAD.local(place), normal @ HEAD.turn, *traits)
    dragon.add('body', voxels(flesh, (-1.2, -1.2, -0.02), (1.2, 1.75, 1.65), 0.0125), hide, relief, wear=0.25)
    dragon.add('crust', largest(voxels(crust, (-0.85, -0.75, 0.6), (0.85, 1.05, 1.75), 0.01)), soil, wear=0.3)
    dragon.add('stones', stones(), stony, wear=0.3)
    dragon.add('moss', cushions(), mossy, wear=0.2)
    dragon.add('roots', roots(), rooty, wear=0.3)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.36, -0.46, -0.32), (0.36, 0.32, 0.3), 0.007)), local(face), local(wrinkles), wear=0.3)
    eye = pair(voxels(lambda P: ball(P, (0.1, -0.178, 0.062), (0.037, 0.05, 0.031)), (0.04, -0.25, 0.01), (0.16, -0.11, 0.11), 0.004))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    dragon.add('star', HEAD.moved(voxels(star, (-0.3, -0.64, -0.26), (0.3, -0.32, 0.26), 0.005)), local(fleshy), wear=0.15)
    share, turn = lengths(36, 12)
    horns = pair(skin(Tube([(0.11, 0.0, 0.14, 0.072), (0.18, 0.1, 0.23, 0.06), (0.245, 0.23, 0.295, 0.04), (0.272, 0.37, 0.415, 0.006)], 36), 12))
    dragon.add('horns', HEAD.moved(horns), local(horn), None, (np.tile(share, 2), np.tile(turn, 2)), 0.2)
    mesh, traits = ear()
    dragon.add('ears', HEAD.moved(pair(mesh)), local(listening), None, tuple(np.tile(v, 2) for v in traits), 0.3)
    mesh, traits = ruff()
    dragon.add('ruff', mesh, tuft, None, traits, 0.25)
    mesh, traits = spines()
    dragon.add('spines', mesh, spike, None, traits, 0.25)
    claws = []
    for side, y in PAWS:
        for start, way in fingers(side, y):
            line = [(*(start - way * 0.02), 0.06), (*(start + way * 0.11 + (0, 0, 0.035)), 0.061), (*(start + way * 0.24 + (0, 0, 0.0)), 0.046), (*(start + way * 0.35 + (0, 0, -0.085)), 0.017)]
            claws.append(skin(Tube(line, 30, flat=0.95), 12))
    share, turn = lengths(30, 12)
    dragon.add('claws', together(*claws), claw, None, (np.tile(share, 8), np.tile(turn, 8)), 0.25)
    small = np.array([tip for side, y in HIND for tip in toes(side, y)])
    dragon.add('nails', locks(small + (0, 0.02, 0.012), np.tile((0, -1, 0.05), (6, 1)), 0.15, 0.042, 0.35, 0, 0.9), claw, None, (strands(6)[1], fibres(6) * np.pi), 0.25)
    return dragon
