import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, sheet, shingles, skin, spline, strands, tint, together, twin, unit, voxels

ABYSS, LAKE, JADE, MIST = '#0d2322', '#2b5247', '#5a8876', '#a9c3ae'
PEARL, SHELL, SILT = '#cfcab9', '#93988c', '#4b5652'
GOLD, STRAW, UMBER = '#8f7843', '#d0bf92', '#30291b'
BARK, HORN, BONE = '#2e231b', '#75614a', '#c2b394'
HEAD = Frame((0, -0.79, 2.28), pitch=0.32, size=0.84)


def even(points, count=90):
    line = spline(points, 900)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    rail = np.linspace(0, far[-1], count)
    return np.stack([np.interp(rail, far, line[:, k]) for k in range(4)], 1)


BODY = Tube(even([
    (0, -0.74, 2.27, 0.088), (0, -0.56, 2.34, 0.1), (0, -0.34, 2.32, 0.108), (0, -0.17, 2.16, 0.114), (0, -0.1, 1.92, 0.126), (0, -0.16, 1.67, 0.156), (0, -0.28, 1.42, 0.215),
    (0, -0.32, 1.17, 0.25), (0, -0.22, 0.92, 0.21), (0, -0.04, 0.7, 0.175), (0.02, 0.18, 0.5, 0.175), (0.13, 0.4, 0.33, 0.188), (0.36, 0.45, 0.22, 0.2), (0.53, 0.2, 0.21, 0.198), (0.5, -0.12, 0.22, 0.192),
    (0.32, -0.4, 0.22, 0.184), (0.0, -0.5, 0.2, 0.176), (-0.36, -0.42, 0.18, 0.168), (-0.6, -0.14, 0.18, 0.158), (-0.64, 0.22, 0.2, 0.149), (-0.48, 0.6, 0.19, 0.14), (-0.1, 0.87, 0.15, 0.13),
    (0.36, 0.94, 0.14, 0.12), (0.72, 0.78, 0.14, 0.108), (0.9, 0.44, 0.16, 0.095), (0.93, 0.06, 0.23, 0.08), (0.91, -0.28, 0.4, 0.062), (0.84, -0.5, 0.66, 0.04), (0.8, -0.5, 0.92, 0.012),
]), 300)
under = np.stack([np.interp(np.linspace(0, 1, 300), (0, 0.24, 0.36, 0.8, 1), line) for line in ((0, 0, 0, 0, 0.9), (-1, -1, 0, 0, 0), (-0.6, -0.6, -1, -1, -1))], 1)
BODY.up = unit(under - BODY.way * (under * BODY.way).sum(1)[:, None])
BODY.side = np.cross(BODY.up, BODY.way)
SCALES = shingles(BODY, 0.088, 1.5)
PLATE = 0.1
NECK = 2.15 / BODY.length
BACK = -np.pi / 2
ARMS = {
    -1: tuple(np.array(p) for p in ((-0.15, -0.38, 1.3), (-0.4, -0.14, 1.04), (-0.38, -0.55, 1.02), (-0.365, -0.66, 0.96))),
    1: tuple(np.array(p) for p in ((0.15, -0.38, 1.28), (0.42, -0.06, 0.9), (0.4, -0.34, 0.59), (0.39, -0.45, 0.48))),
}


def fingers(side):
    shoulder, elbow, wrist, palm = ARMS[side]
    ahead, down = unit(palm - wrist + (0, -0.05, 0)), np.array((0, 0, -1.0))
    found = []
    for shift, reach in ((-0.062, 0.085), (0.0, 0.11), (0.062, 0.085)):
        knuckle = palm + ahead * reach + (shift, 0, 0.012)
        found.append((knuckle, knuckle + ahead * 0.06 + down * 0.055 + (shift * 0.35, 0, 0), ahead * 0.55 + down))
    thumb = palm + (-side * 0.075, -0.02, -0.03)
    found.append((thumb, thumb + (-side * 0.02, -0.03, -0.045), ahead * 0.5 + down))
    return palm, found


def arm(P, side):
    shoulder, elbow, wrist, palm = ARMS[side]
    middle = (elbow + wrist) / 2
    toes = [blend(0.015, limb(P, palm, knuckle, 0.042, 0.036), limb(P, knuckle, tip, 0.035, 0.024)) for knuckle, tip, _ in fingers(side)[1]]
    return blend(0.05,
        ball(P, shoulder + (side * 0.03, 0.02, 0.0), (0.13, 0.17, 0.2)), limb(P, shoulder + (side * 0.06, 0, 0), elbow, 0.125, 0.08),
        limb(P, elbow, wrist, 0.082, 0.05), ball(P, elbow * 0.7 + wrist * 0.3 + (0, 0, 0.0), (0.075, 0.1, 0.082)), blend(0.02, ball(P, palm, (0.075, 0.075, 0.048)), *toes))


def flesh(P):
    return blend(0.06, BODY.field(P), arm(P, 1), arm(P, -1))


def settled(roots, outs):
    roots = np.array(roots)
    for _ in range(40):
        roots += outs * 0.01 * (flesh(roots.T) < -0.025)[:, None]
    return roots


def bellyof(place):
    along, turn, away = BODY.where(place)
    limbs = ease(0.02, 0.09, away - BODY._read(BODY.radius, along))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(along / NECK, (0, 0.4, 0.75, 1.1, 1.5), (0.92, 0.8, 0.74, 0.8, 0.9))
    return along, front, ease(wide + 0.02, wide - 0.01, front) * (1 - limbs), limbs


def plates(along, front):
    row = along * BODY.length / PLATE + 0.55 * front
    return np.floor(row), row - np.floor(row)


def relief(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, _ = SCALES(place)
    step = plates(along, front)[1]
    near, rim = cracks(place * (19, 19, 15), 2)
    return 0.018 * height * (1 - belly) * (1 - limbs) + belly * 0.024 * ease(0, 0.85, step) * ease(1, 0.95, step) + limbs * 0.006 * ease(0.02, 0.2, rim)


def hide(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, seed = SCALES(place)
    spots = clouded(place * 2.4, 3)
    back = ease(0.9, 2.7, front)
    color = mixed(JADE, LAKE, ease(0.0, 0.55, back + (spots - 0.5) * 0.7))
    color = mixed(color, tint(ABYSS), ease(0.6, 1.1, back + (spots - 0.5) * 0.6) * np.interp(along / NECK, (0.9, 1.6), (0.65, 0.2)))
    color = color * (1 + 0.3 * (seed - 0.5) * (1 - limbs))[:, None]
    color = mixed(color, color * 0.4, ease(0.66, 0.42, height) * (1 - limbs) * 0.85)
    color = mixed(color, tint(MIST), ease(0.8, 0.98, height) * (1 - limbs) * (0.3 + 0.45 * seed))
    near, rim = cracks(place * (19, 19, 15), 2)
    color = mixed(color, mixed(LAKE, JADE, 0.3 + 0.5 * normal[:, 2] + (spots - 0.5)), limbs * 0.8)
    color = mixed(color, color * 0.5, ease(0.12, 0.02, rim) * limbs * 0.7)
    color = mixed(color, tint(MIST), ease(0.25, 0.5, rim) * limbs * 0.2)
    row, step = plates(along, front)
    under = mixed(SHELL, PEARL, 0.25 + 0.6 * step + 0.7 * (spots - 0.5))
    under = mixed(under, tint('#b79d9a'), ease(0.5, 0.75, clouded(place * (4, 4, 7), 14)) * 0.35)
    under = mixed(under, tint('#7f9c98'), ease(0.45, 0.9, front) * 0.55)
    under = mixed(under, tint(SILT), ease(0.14, 0.02, step) * 0.85)
    under = mixed(under, tint(SILT), ease(1.0, 1.35, along / NECK) * 0.5)
    return mixed(color, under, belly)


def ribbon(line, top, widths, across, thick):
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    return sheet(line[:, None] + side[:, None] * (widths[:, None] * across)[..., None] - up[:, None] * (across**2 * 0.3 * widths[:, None])[..., None], thick)


def strips(dice, lines, tops, widths, point=0.3, wide=5, thick=0.034):
    lines = np.asarray(lines, float)
    count, high = lines.shape[:2]
    tops, widths = np.broadcast_to(np.asarray(tops, float), (count, 3)), np.broadcast_to(np.asarray(widths, float), (count,))
    t, x = np.linspace(0, 1, high), np.linspace(-1, 1, wide)
    outline = np.maximum((0.5 + 0.5 * ease(0, 0.3, t)) * (1 - np.clip((t - point) / (1 - point), 0, 1) ** 0.95), 0.04)
    made = [ribbon(line, top, outline * width, x, (thick * (1 - 0.75 * ease(0.35, 1, t)))[:, None, None]) for line, top, width in zip(lines, tops, widths)]
    which = np.arange(count).repeat(high * wide * 2)
    return together(*made), (np.tile(t.repeat(wide), count * 2), np.tile(x, count * 2 * high), dice.random(count)[which])


def weeds(dice, roots, outs, flows, lengths, widths, lift=0.3, drop=0.25, wave=0.07, high=16):
    count, t = len(roots), np.linspace(0, 1, high)[None, :, None]
    lengths = np.broadcast_to(np.asarray(lengths, float), (count,)) * (1 + 0.22 * dice.uniform(-1, 1, count))
    outs, flows, long = np.asarray(outs, float), unit(np.asarray(flows, float)), lengths[:, None, None]
    side = np.cross(flows, outs)
    phase = dice.uniform(0, TAU, count)[:, None, None]
    line = roots[:, None] + long * (outs[:, None] * lift * (1.9 * t - 1.35 * t * t) + flows[:, None] * t + np.array((0, 0, -1.0)) * drop * t * t + side[:, None] * wave * t * (np.sin(phase + t * 5) + dice.uniform(-1.4, 1.4, count)[:, None, None]))
    return strips(dice, line, outs, widths)


def weed(place, normal, along, across, shade):
    line = fuzz(np.stack([across * 4 + shade * 40, along * 2, shade * 9], 1), 8)
    color = mixed('#0d2420', mixed('#2a5244', '#47604a', ease(0.55, 0.95, shade)), ease(0.0, 0.9, along * 0.75 + 0.5 * (line - 0.5) + 0.4 * (shade - 0.5)))
    color = mixed(color, color * 0.45, ease(0.12, 0.04, np.abs(across)) * ease(0.95, 0.7, along) * 0.7)
    color = mixed(color, tint('#9db391'), ease(0.75, 0.95, np.abs(across)) * ease(0.2, 0.6, along) * 0.35)
    return mixed(color, color * 0.5, ease(0.3, 0.0, along) * 0.6)


def silk(dice, roots, tips, bow=(0, 0, 0), sag=(0, 0, 0), depth=0.5, thick=0.042, steps=18, fill=8):
    roots, tips = np.asarray(roots, float), np.asarray(tips, float)
    count = (len(roots) - 1) * fill + 1
    base, ends = spline(roots, count), spline(tips, count)
    across = np.arange(count) / fill
    near = np.abs(across - np.round(across)) * 2
    cell = np.minimum(across.astype(int), len(roots) - 2)
    deep = (depth * dice.uniform(0.75, 1.25, len(roots) - 1))[cell]
    reach = 1 - deep * (1 - (1 - near) ** 2.2) - dice.uniform(0, 0.13, count) * (near > 0.3)
    t = np.linspace(0, 1, steps)[:, None, None]
    far = t * reach[None, :, None]
    way = ends - base
    rows = base + way * far + np.asarray(bow, float) * np.sin(far * np.pi) + np.asarray(sag, float) * far**2 + 0.008 * (near[None, :, None] - 0.5) * unit(np.cross(way, np.gradient(base, axis=0)))
    share = np.broadcast_to(far[..., 0], (steps, count)).ravel()
    edge = np.broadcast_to(t[..., 0], (steps, count)).ravel()
    rib = np.broadcast_to(1 - near, (steps, count)).ravel()
    return sheet(rows, thick), tuple(np.tile(trait, 2) for trait in (share, edge, rib))


def twice(traits):
    return tuple(np.tile(trait, 2) for trait in traits)


def torn(place, normal, share, edge, rib):
    spots = clouded(place * 6, 6)
    line = fuzz(np.stack([rib * 9, share * 2.5, place[:, 2]], 1), 4)
    film = mixed(UMBER, '#6a5a38', ease(0.1, 0.9, share + 0.7 * (spots - 0.5) + 0.3 * (line - 0.5)))
    film = mixed(film, tint(LAKE), ease(0.65, 0.1, share + 0.3 * (spots - 0.5)) * 0.8)
    film = mixed(film, tint(UMBER), ease(0.6, 0.72, clouded(place * 13, 16)) * 0.45)
    film = mixed(film, tint(STRAW), ease(0.86, 1.0, edge) * 0.4)
    ray = mixed(GOLD, STRAW, ease(0.3, 1.0, share + 0.3 * (line - 0.5)))
    ray = mixed(ray, tint(LAKE), ease(0.22, 0.0, share) * 0.7)
    return mixed(film, ray, ease(0.62, 0.95, rib))


def skull(P):
    Q = twin(P)
    head = blend(0.045,
        ball(Q, (0, 0.05, 0.03), (0.125, 0.2, 0.108)),
        limb(Q, (0, -0.08, 0.012), (0, -0.36, -0.024), 0.096, 0.054),
        ball(Q, (0, -0.42, -0.022), (0.06, 0.06, 0.04)),
        ball(Q, (0.082, 0.05, -0.05), (0.064, 0.14, 0.074)))
    jaw = blend(0.03, limb(Q, (0.074, 0.07, -0.1), (0.024, -0.33, -0.092), 0.042, 0.026), limb(Q, (0, 0.05, -0.1), (0, -0.35, -0.092), 0.056, 0.028))
    head = blend(0.01, head, jaw)
    head = blend(0.02, head,
        ball(Q, (0.036, -0.42, 0.014), (0.026, 0.04, 0.02)),
        limb(Q, (0.026, -0.3, 0.036), (0.108, -0.07, 0.094), 0.013, 0.03), limb(Q, (0.108, -0.07, 0.094), (0.175, 0.17, 0.15), 0.03, 0.006),
        limb(Q, (0.05, -0.27, -0.045), (0.118, 0.0, -0.036), 0.012, 0.03), limb(Q, (0.118, 0.0, -0.036), (0.19, 0.24, -0.04), 0.032, 0.006),
        limb(Q, (0.08, 0.08, -0.11), (0.125, 0.25, -0.165), 0.03, 0.006),
        limb(Q, (0, -0.33, 0.028), (0, 0.0, 0.132), 0.01, 0.022))
    head = carve(0.012, head, ball(Q, (0.118, -0.115, 0.036), (0.038, 0.062, 0.024)))
    head = carve(0.007, head, ball(Q, (0.044, -0.462, 0.006), (0.013, 0.022, 0.01)))
    return carve(0.007, head, blend(0.01, limb(Q, (0.112, 0.0, -0.068), (0.07, -0.2, -0.082), 0.01, 0.009), limb(Q, (0.07, -0.2, -0.082), (0.052, -0.36, -0.066), 0.009, 0.009), limb(Q, (0.052, -0.36, -0.066), (0, -0.5, -0.07), 0.009, 0.01)))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 7, 9)
    near, rim = cracks(place * (38, 26, 38), 4)
    color = mixed(LAKE, JADE, 0.35 + 0.35 * normal[:, 2] + 0.9 * (spots - 0.5))
    color = mixed(color, tint(ABYSS), ease(0.0, 0.05, z) * ease(-0.05, 0.12, y + 0.05 * (spots - 0.5)) * 0.6)
    ridge = np.interp(y, (-0.33, -0.2, -0.07, 0.17), (0.026, 0.06, 0.108, 0.175))
    color = mixed(color, tint(MIST), ease(0.035, 0.012, np.abs(x - ridge)) * ease(0.02, 0.05, z) * ease(-0.36, -0.28, y) * 0.4)
    color = mixed(color, tint(MIST), ease(-0.2, -0.42, y) * ease(-0.02, 0.02, z) * 0.45)
    line = np.interp(y, (-0.5, -0.36, -0.2, 0.0), (-0.07, -0.066, -0.082, -0.068))
    color = mixed(color, mixed(SHELL, PEARL, spots), ease(0.0, -0.02, z - line + 0.01 * (spots - 0.5)) * 0.85)
    color = mixed(color, color * 0.55, ease(0.1, 0.02, rim) * 0.6)
    color = mixed(color, tint(MIST), ease(0.3, 0.55, rim) * 0.18)
    socket = ease(1.7, 1.05, np.sqrt(((x - 0.118) / 0.046) ** 2 + ((y + 0.115) / 0.082) ** 2 + ((z - 0.036) / 0.034) ** 2))
    color = mixed(color, tint('#070f10'), socket * 0.9)
    color = mixed(color, tint('#0a0f0f'), ease(0.013, 0.006, np.abs(z - line)) * ease(0.03, -0.02, y) * 0.9)
    return mixed(color, tint('#0a0f0f'), ease(1.4, 0.9, np.sqrt(((x - 0.044) / 0.015) ** 2 + ((y + 0.462) / 0.024) ** 2 + ((z - 0.006) / 0.012) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.115) / 0.046, (place[:, 2] - 0.036) / 0.019
    color = mixed('#dcc474', '#8a6a26', ease(0.2, 1.0, np.hypot(y, z)))
    return mixed(color, tint('#080a08'), np.maximum(ease(1.0, 0.8, np.hypot(y * 3.2, z * 0.6)), ease(0.85, 1.0, np.hypot(y, z))))


def antler(place, normal):
    far = place[:, 1] * 0.6 + place[:, 2]
    line = fuzz(place * (60, 60, 9), 5)
    color = mixed(mixed(BARK, HORN, ease(0.12, 0.45, far + 0.12 * (line - 0.5))), tint(BONE), ease(0.45, 0.95, far + 0.12 * (line - 0.5)) * 0.9)
    return mixed(color, color * 0.6, ease(0.45, 0.25, line) * 0.6)


def scute(place, normal, along, across, shade):
    spots = clouded(place * 5, 7)
    color = mixed(LAKE, JADE, ease(0.0, 0.9, along * 0.7 + 0.5 * (spots - 0.5) + 0.7 * (shade - 0.3)))
    color = mixed(color, tint(MIST), ease(0.7, 0.95, np.abs(across)) * ease(0.15, 0.5, along) * 0.45)
    color = mixed(color, color * 0.6, ease(0.14, 0.04, np.abs(across)) * 0.5)
    return mixed(color, color * 0.45, ease(0.3, 0.02, along) * 0.5)


def claw(place, normal, share, turn):
    return mixed(mixed(BARK, HORN, ease(0.1, 0.6, share)), tint(BONE), ease(0.6, 1.0, share) * 0.6)


def build():
    dice = np.random.default_rng(11)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal: paint(HEAD.local(place), normal @ HEAD.turn)
    dragon.add('body', voxels(flesh, (-1.05, -1.0, -0.05), (1.5, 1.2, 2.55), 0.0125), hide, relief, wear=0.45)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.26, -0.54, -0.24), (0.26, 0.34, 0.24), 0.0075)), local(face), wear=0.5)
    eye = pair(voxels(lambda P: ball(P, (0.09, -0.115, 0.036), (0.036, 0.05, 0.02)), (0.03, -0.2, -0.03), (0.16, -0.03, 0.1), 0.0045))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    fangs = pair(locks([(0.05, -0.355, -0.05)], [(0.08, 0.06, -1)], 0.06, 0.011, 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(HORN, PEARL, ease(0.1, 0.5, share)), None, (strands(2)[1],), 0.3)
    horns = pair(together(
        skin(Tube([(0.066, 0.05, 0.09, 0.03), (0.1, 0.18, 0.2, 0.03), (0.16, 0.36, 0.3, 0.026), (0.2, 0.52, 0.42, 0.02), (0.19, 0.64, 0.6, 0.005)], 40), 10),
        skin(Tube([(0.1, 0.18, 0.2, 0.024), (0.135, 0.2, 0.33, 0.019), (0.18, 0.18, 0.45, 0.005)], 18), 8),
        skin(Tube([(0.16, 0.36, 0.3, 0.022), (0.25, 0.42, 0.37, 0.018), (0.32, 0.44, 0.5, 0.005)], 18), 8),
        skin(Tube([(0.195, 0.5, 0.4, 0.019), (0.16, 0.66, 0.43, 0.015), (0.13, 0.8, 0.5, 0.005)], 18), 8)))
    dragon.add('horns', HEAD.moved(horns), local(antler))
    whiskers = pair(skin(Tube([(0.045, -0.41, -0.02, 0.019), (0.12, -0.44, -0.03, 0.018), (0.2, -0.37, -0.12, 0.017), (0.25, -0.22, -0.26, 0.016), (0.31, -0.02, -0.38, 0.015), (0.4, 0.2, -0.4, 0.014), (0.52, 0.4, -0.38, 0.013), (0.63, 0.6, -0.46, 0.011), (0.68, 0.78, -0.66, 0.006)], 60), 8))
    dragon.add('whiskers', HEAD.moved(whiskers), local(lambda place, normal: mixed(GOLD, STRAW, ease(0.1, 0.6, np.abs(place[:, 0])))))

    nape, traits = silk(dice, [(0.1, 0.08, 0.06), (0.115, 0.11, 0.01), (0.112, 0.12, -0.04), (0.09, 0.12, -0.09)], [(0.27, 0.66, 0.2), (0.34, 0.92, 0.04), (0.31, 0.76, -0.14), (0.2, 0.52, -0.26)], (0.05, 0, 0.02), (0.02, 0, -0.1), 0.42)
    dragon.add('nape', HEAD.moved(pair(nape)), torn, None, twice(traits), 0.4)
    for side, (shoulder, elbow, wrist, palm) in ARMS.items():
        rail = np.linspace(-0.15, 0.62, 4)
        roots = elbow + (wrist - elbow) * rail[:, None] + (side * 0.02, 0.03, -0.01)
        tips = roots + np.array([(side * 0.1, 0.44, 0.02), (side * 0.14, 0.62, -0.12), (side * 0.11, 0.5, -0.24), (side * 0.06, 0.32, -0.3)])
        fin, traits = silk(dice, roots, tips, (side * 0.04, 0, 0.03), (0, 0, -0.06), 0.38, steps=14, fill=7)
        dragon.add(f'elbow{side}', fin, torn, None, traits, 0.4)
    u = np.array([0.91, 0.94, 0.965, 0.985, 0.985, 0.965, 0.94, 0.91])
    turn = np.array([BACK] * 4 + [-BACK] * 4)
    lengths = np.array([0.4, 0.66, 0.84, 1.06, 0.8, 0.72, 0.46, 0.34])
    spread = np.array([0.55, 0.42, 0.28, 0.1, 0.1, 0.26, 0.42, 0.55])
    roots = BODY.at(u, turn, -0.012)
    tail, traits = silk(dice, roots, roots + (BODY.ahead(u) + BODY.out(u, turn) * spread[:, None]) * lengths[:, None], (0, 0.05, 0), (0.06, 0.24, -0.06), 0.34, steps=20)
    dragon.add('tail', tail, torn, None, traits, 0.4)

    rows = [(NECK * share, BACK + side * swing + dice.uniform(-0.1, 0.1), size) for k, share in enumerate(np.linspace(0.05, 0.98, 15)) for swing, size in (((0.3, 0.46 + 0.012 * k), (1.0, 0.36)) if k % 2 else ((0.0, 0.5 + 0.01 * k), (0.68, 0.42))) for side in ((1, -1) if swing else (1,))]
    rows += [(NECK * share, BACK + side * swing, 0.42) for share in (0.58, 0.68, 0.78, 0.88, 0.98) for swing in (0.55, 1.15, 1.55) for side in (1, -1)]
    u, turn, size = (np.array(v) for v in zip(*rows))
    mane, traits = weeds(dice, settled(BODY.at(u, turn, -0.025), BODY.out(u, turn)), BODY.out(u, turn), BODY.ahead(u), size, 0.05, 0.36, 0.16)
    dragon.add('mane', mane, weed, None, traits, 0.4)
    across = np.array([-0.25, -0.17, -0.09, 0.0, 0.09, 0.17, 0.25, -0.13, -0.04, 0.05, 0.13])
    outs = unit(np.stack([across * 1.2, np.full(11, 1.0), np.full(11, 0.1)], 1))
    roots = np.stack([across * 0.7, np.full(11, -0.2), np.array([1.27] * 7 + [1.36] * 4)], 1)
    cape, traits = weeds(dice, settled(roots, outs), outs, np.stack([across * 0.8, np.full(11, 0.12), np.full(11, -1.0)], 1), 0.42, 0.05, 0.16, 0.0)
    dragon.add('cape', cape, weed, None, traits, 0.4)
    share = np.linspace(0.93 * NECK, 0.9, 40)
    turn = BACK + np.tile((0.24, -0.24), 20)
    ridge, traits = weeds(dice, settled(BODY.at(share, turn, -0.025), BODY.out(share, turn)), BODY.out(share, turn), BODY.ahead(share), np.interp(share, (0.25, 0.5, 0.9), (0.44, 0.36, 0.24)), np.interp(share, (0.25, 0.9), (0.04, 0.027)), 0.36, 0.06, 0.06, 12)
    dragon.add('ridge', ridge, weed, None, traits, 0.4)
    spots = np.array([(0, 0.0, 0.12), (0.045, 0.06, 0.115), (-0.045, 0.06, 0.115), (0.02, 0.12, 0.11), (-0.02, 0.12, 0.11), (0.09, 0.14, 0.06), (-0.09, 0.14, 0.06)])
    lock, traits = weeds(dice, HEAD.world(spots), np.tile((0, 0.2, 1.0), (7, 1)), np.stack([spots[:, 0] * 1.6, np.ones(7), np.full(7, 0.1)], 1), 0.42, 0.045, 0.3, 0.3)
    dragon.add('forelock', lock, weed, None, traits, 0.4)
    spots = np.array([(0.012, -0.3, -0.11), (-0.012, -0.24, -0.115), (0.04, -0.15, -0.125), (-0.04, -0.13, -0.125), (0.055, -0.03, -0.13), (-0.055, -0.01, -0.13)])
    beard, traits = weeds(dice, HEAD.world(spots), np.tile((0, -1.0, 0), (6, 1)), np.stack([spots[:, 0] * 2, np.full(6, 0.9), np.full(6, -0.8)], 1), 0.24, 0.026, 0.1, 0.0, 0.05, 12)
    dragon.add('beard', beard, weed, None, traits, 0.4)

    spots, outs, flows, sizes = [], [], [], []
    for side, (shoulder, elbow, wrist, palm) in ARMS.items():
        top, way = shoulder + (side * 0.06, 0, 0), unit(elbow - shoulder)
        for k, share in enumerate((0.02, 0.24, 0.46, 0.68)):
            for swing in ((-0.55, 0.15, 0.85) if k % 2 else (-0.2, 0.5)):
                out = unit(np.array((side * np.cos(swing), np.sin(swing), 0.25)))
                spots.append(top + (elbow - top) * share + out * (0.13 - 0.04 * share))
                outs.append(out)
                flows.append(way + (0, 0.1, 0))
                sizes.append(0.22 - 0.05 * share)
    guard, traits = weeds(dice, np.array(spots), outs, flows, sizes, 0.06, 0.16, 0.0, 0.01, 10)
    dragon.add('shoulders', guard, scute, None, traits, 0.45)
    share = np.linspace(0.72, 1.28, 9) * NECK
    for side in (1, -1):
        turn = BACK + side * (np.pi - np.interp(share / NECK, (0, 0.4, 0.75, 1.1, 1.5), (0.92, 0.8, 0.74, 0.8, 0.9)) - 0.12)
        girth = np.interp(share / NECK, (0.1, 0.5, 0.75, 1.25), (0.15, 0.2, 0.24, 0.17))
        rim, traits = weeds(dice, BODY.at(share, turn, 0.008), BODY.out(share, turn), BODY.ahead(share), girth, girth * 0.27, 0.34, 0.0, 0.01, 10)
        dragon.add(f'rim{side}', rim, scute, None, traits, 0.45)
    cheek, traits = weeds(dice, np.array([(0.115, 0.03, 0.02), (0.13, 0.05, -0.04), (0.105, 0.04, -0.1), (0.1, 0.1, 0.08)]), [(1, 0, 0.2), (1, 0, 0), (1, 0, -0.3), (0.8, 0, 0.6)], [(0.25, 1, 0.1), (0.28, 1, -0.08), (0.2, 1, -0.4), (0.2, 1, 0.25)], (0.24, 0.27, 0.22, 0.24), 0.036, 0.08, 0, 0.02, 10)
    dragon.add('cheeks', HEAD.moved(pair(cheek)), scute, None, twice(traits), 0.45)

    ends = [(tip, way) for side in ARMS for _, tip, way in fingers(side)[1]]
    dragon.add('claws', locks([tip - unit(way) * 0.015 for tip, way in ends], [way for _, way in ends], 0.12, 0.022, -0.1, 0, 0.95), claw, None, (strands(8)[1], fibres(8)), 0.4)
    return dragon
