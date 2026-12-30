import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, sheet, shingles, skin, spline, strands, tint, together, unit, voxels

PEARL, MIST, MAUVE, DUSK = '#d0c7c6', '#978c9a', '#5f5367', '#352b3c'
BONE, STRAW = '#d8ccb6', '#9c8a76'
INK, PLUM, HAZE = '#1a0e1d', '#432641', '#846282'
WINE, CRIMSON, SHEEN = '#3d0a14', '#8a1a29', '#b8444c'
BARK, GOLD, IVORY = '#46331f', '#8d6f3e', '#d8ccae'
HEAD = Frame((0, -0.86, 2.42), pitch=0.2, size=0.84)
BACK = -np.pi / 2

SPINE = [
    (0, -0.82, 2.4, 0.098), (0, -0.67, 2.43, 0.116), (0, -0.45, 2.38, 0.126), (-0.01, -0.23, 2.2, 0.134), (-0.04, -0.12, 1.92, 0.148), (-0.09, -0.2, 1.61, 0.178), (-0.15, -0.41, 1.32, 0.222), (-0.15, -0.53, 1.0, 0.244), (-0.02, -0.46, 0.68, 0.236),
    (0.24, -0.46, 0.42, 0.224), (0.62, -0.58, 0.25, 0.214), (1.02, -0.44, 0.21, 0.206), (1.2, 0.0, 0.202, 0.198), (0.98, 0.42, 0.194, 0.19), (0.52, 0.45, 0.188, 0.184), (0.1, 0.12, 0.18, 0.177),
    (-0.34, -0.28, 0.172, 0.17), (-0.79, -0.5, 0.162, 0.16), (-1.18, -0.17, 0.152, 0.15), (-1.07, 0.34, 0.142, 0.14), (-0.61, 0.56, 0.17, 0.13), (-0.15, 0.55, 0.35, 0.12), (0.28, 0.51, 0.54, 0.111),
    (0.63, 0.66, 0.63, 0.102), (0.74, 0.96, 0.75, 0.092), (0.5, 1.2, 0.92, 0.082), (0.08, 1.24, 1.08, 0.07), (-0.24, 1.14, 1.28, 0.057), (-0.33, 1.1, 1.54, 0.042), (-0.2, 1.17, 1.77, 0.024),
]
UNDER = [
    (0, -0.3, -1), (0, -0.6, -1), (0, -1, -0.7), (0, -1, -0.2), (0, -1, 0), (0, -1, 0), (0, -1, 0), (0, -1, -0.1), (-0.1, -1, -0.4), (-0.1, -1, -0.8), (0.1, -0.8, -1), (0.6, -0.5, -1), (0.8, 0, -1), (0.5, 0.6, -1), (0, 0.6, -1), (0, 0, -1),
    (0, -0.3, -1), (-0.2, -0.7, -1), (-0.8, 0, -1), (-0.5, 0.6, -1), (0, 0.6, -1), (0, 0.4, -1), (0, 0.3, -1), (0.4, -0.2, -1), (0.8, 0.2, -1), (0.2, 0.9, -0.8), (-0.2, 0.7, -0.7), (-0.8, 0.5, -0.2), (-0.9, 0.4, 0.1), (-0.8, 0.4, 0),
]


class Body(Tube):
    def where(self, place):
        place = np.asarray(place, 'f')
        along, turn, away = (np.empty(len(place), 'f') for _ in range(3))
        middle, reach = self.middle.astype('f'), self.radius.astype('f')
        pace = self.length / (self.count - 1)
        for first in range(0, len(place), 200_000):
            part = place[first:first + 200_000]
            square = (part**2).sum(1)[:, None] - 2 * part @ middle.T + (middle**2).sum(1)[None]
            near = (np.sqrt(np.maximum(square, 0)) - reach[None]).argmin(1)
            u = np.clip(near + ((part - middle[near]) * self.way[near]).sum(1) / pace, 0, self.count - 1) / (self.count - 1)
            offset = part - self._read(self.middle, u)
            x, y = (offset * self._read(self.side, u)).sum(1), (offset * self._read(self.up, u)).sum(1)
            chosen = slice(first, first + len(part))
            along[chosen], turn[chosen], away[chosen] = u, np.arctan2(y, x), np.linalg.norm(offset, axis=1)
        return along, turn, away


def bodied(count=420):
    line, up = spline(SPINE, 4000), spline(UNDER, 4000)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))])
    pick = np.interp(np.linspace(0, far[-1], count), far, np.arange(4000)).astype(int)
    tube = Body(line[pick], count)
    tube.up = unit(up[pick] - tube.way * (up[pick] * tube.way).sum(1)[:, None])
    tube.side = np.cross(tube.up, tube.way)
    return tube


BODY = bodied()
SCALES = shingles(BODY, 0.078, 1.45)
PLATE = 0.1


def near(point):
    return float(BODY.where(np.array([point], float))[0][0])


def bellyof(place):
    along, turn, _ = BODY.where(place)
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(along, (0, 0.1, 0.25, 0.4, 1), (0.95, 0.8, 0.8, 0.95, 0.95))
    return along, front, ease(wide + 0.05, wide - 0.02, front)


def plates(along, front):
    row = along * BODY.length / PLATE + 0.55 * front
    return row - np.floor(row)


def relief(place, normal):
    along, front, belly = bellyof(place)
    height, _ = SCALES(place)
    step = plates(along, front)
    size = BODY._read(BODY.radius, along) / 0.2
    ridge = 0.03 * ease(0.34, 0.0, np.pi - front) + 0.014 * np.exp(-((front - 1.75) / 0.4) ** 2) - 0.012 * np.exp(-((front - 2.6) / 0.2) ** 2)
    return size * ridge + 0.012 * height * (1 - belly) + belly * 0.015 * ease(0, 0.85, step) * ease(1, 0.95, step)


def hide(place, normal):
    along, front, belly = bellyof(place)
    height, seed = SCALES(place)
    spots = clouded(place * 2.2, 3)
    back = ease(0.95, 2.2, front + (spots - 0.5) * 0.9)
    color = mixed(MIST, PEARL, ease(0.15, 1.0, 0.36 + 0.25 * normal[:, 2] + (spots - 0.5) * 1.3))
    color = mixed(color, tint(MAUVE), back * 0.95)
    color = mixed(color, tint(DUSK), ease(2.5, 3.1, front + (spots - 0.5) * 0.5) * 0.6)
    color = mixed(color, tint(MAUVE), ease(0.1, -0.8, normal[:, 2]) * 0.5)
    color = color * (1 + 0.24 * (seed - 0.5))[:, None]
    color = mixed(color, mixed(color * 0.62, tint(DUSK), 0.35 + 0.5 * back), ease(0.8, 0.5, height))
    color = mixed(color, mixed('#f7f3ee', MIST, back), ease(0.84, 0.98, height) * 0.35)
    step = plates(along, front)
    under = mixed(STRAW, BONE, 0.45 + 0.45 * step + 0.6 * (spots - 0.5))
    under = mixed(under, tint(MAUVE), ease(0.55, 1.0, front) * 0.35)
    under = mixed(under, under * 0.45, ease(0.14, 0.02, step) * 0.8)
    return mixed(mixed(color, under, belly), tint(INK), ease(0.968, 0.976, along))


def ribbon(line, top, widths, across, thick):
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    return sheet(line[:, None] + side[:, None] * (widths[:, None] * across)[..., None] - up[:, None] * (across**2 * 0.3 * widths[:, None])[..., None], thick)


def tresses(dice, roots, ways, tops, lengths, widths, rise=0.1, sway=0.12, sag=0.12, point=0.18, high=18, wide=5, thick=0.036):
    roots, ways = np.asarray(roots, float), unit(np.asarray(ways, float))
    count = len(roots)
    tops = unit(np.broadcast_to(np.asarray(tops, float), (count, 3)))
    lengths, widths, rise, sway, sag = (np.broadcast_to(np.asarray(v, float), (count,)) for v in (lengths, widths, rise, sway, sag))
    lengths = lengths * (1 + 0.18 * dice.uniform(-1, 1, count))
    phase = dice.uniform(-0.6, 0.6, count)
    t, x = np.linspace(0, 1, high), np.linspace(-1, 1, wide)
    outline = np.maximum((0.15 + 0.85 * ease(0, 0.28, t)) * (1 - np.clip((t - point) / (1 - point), 0, 1)) ** 0.85, 0.05)
    made = []
    for k in range(count):
        side = unit(np.cross(ways[k], tops[k]))
        line = roots[k] + lengths[k] * (ways[k] * t[:, None] + tops[k] * (rise[k] * np.sin(t * np.pi * 1.35))[:, None] + side * (sway[k] * (np.sin(t * 5 + phase[k]) - np.sin(phase[k])) * t**0.6)[:, None] - np.array((0, 0, 1)) * (sag[k] * t**2)[:, None])
        made.append(ribbon(line, tops[k], widths[k] * outline, x, thick * (1 - 0.7 * t**2)[:, None, None]))
    one = high * wide
    which = np.arange(count).repeat(one * 2)
    return together(*made), (np.tile(t.repeat(wide), count * 2), np.tile(x, count * 2 * high), dice.random(count)[which], lengths[which])


def combed(dice, u, turn, lengths, widths, lift=0.4, sink=-0.035, **bend):
    u, turn = np.asarray(u, float), np.asarray(turn, float)
    out = BODY.out(u, turn)
    return tresses(dice, BODY.at(u, turn, sink), out * np.broadcast_to(lift, u.shape)[:, None] + BODY.ahead(u), out, lengths, widths, **bend)


def clinging(dice, u, turn, lengths, widths, free, lift=0.13, high=16, wide=5, thick=0.036):
    t, x = np.linspace(0, 1, high), np.linspace(-1, 1, wide)
    outline = np.maximum((0.15 + 0.85 * ease(0, 0.28, t)) * (1 - np.clip((t - 0.2) / 0.8, 0, 1)) ** 0.85, 0.05)
    lengths = lengths * (1 + 0.3 * dice.uniform(-1, 1, len(u)))
    made = []
    for start, around, long, width, phase, loose in zip(u, turn, lengths, widths, dice.uniform(-1, 1, len(u)), free):
        us, turns = start + long * t / BODY.length, around + loose * (0.32 * np.sin(t * 4 + phase * 2) - 0.32 * np.sin(phase * 2) + 0.5 * phase) * t
        made.append(ribbon(BODY.at(us, turns, -0.015 + lift * (0.42 + 0.58 * loose) * (0.8 * ease(0, 0.28, t) + 0.3 * t) * (0.9 + 0.2 * phase)), BODY.out(us, turns), width * outline, x, thick * (1 - 0.7 * t**2)[:, None, None]))
    one = high * wide
    which = np.arange(len(u)).repeat(one * 2)
    return together(*made), (np.tile(t.repeat(wide), len(u) * 2), np.tile(x, len(u) * 2 * high), dice.random(len(u))[which], lengths[which])


def twice(traits):
    return tuple(np.tile(trait, 2) for trait in traits)


def hair(low=INK, high=PLUM, edge=HAZE):
    def paint(place, normal, along, across, shade, long):
        line = fuzz(np.stack([across * 5 + shade * 40, along * long * 2.5, shade * 9], 1), 8)
        color = mixed(low, high, ease(0.0, 0.95, along * 0.7 + (line - 0.5) * 0.7 + (shade - 0.5) * 0.4 + 0.1))
        color = mixed(color, tint(low), ease(0.4, 0.2, line) * 0.5)
        color = mixed(color, tint(edge), ease(0.6, 0.85, line) * ease(0.1, 0.5, along) * 0.45)
        return mixed(color, tint(edge), ease(0.8, 0.95, np.abs(across)) * ease(0.2, 0.6, along) * 0.3)
    return paint


def silk(place, normal, along, across):
    line = fuzz(np.stack([across * 7, along * 1.6], 1), 4)
    wave = clouded(np.stack([along * 2.4, across * 0.4], 1), 6)
    color = mixed(WINE, CRIMSON, ease(0.1, 0.8, wave + 0.3 * (line - 0.5) + 0.2 * normal[:, 2] + 0.05))
    color = mixed(color, tint(SHEEN), ease(0.45, 0.1, np.abs(across - 0.35)) * ease(0.45, 0.7, wave) * 0.45)
    return mixed(color, tint(WINE), ease(0.35, 0.8, np.abs(across + 0.25)) * 0.35 + ease(0.85, 0.97, np.abs(across)) * 0.3)


def wrap(us, turns, width):
    path = spline([(u * BODY.length, t, 0) for u, t in zip(us, turns)], 1500)
    reach = BODY._read(BODY.radius, path[:, 0] / BODY.length)
    pace = np.gradient(np.stack([path[:, 0], path[:, 1]], 1), axis=0) * np.stack([np.ones(1500), reach], 1)
    length = np.cumsum(np.linalg.norm(pace, axis=1))
    high, wide = int(length[-1] / 0.032), 7
    far = np.linspace(0, length[-1], high)
    pick = np.interp(far, length, np.arange(1500)).astype(int)
    path, reach, pace = path[pick], reach[pick], unit(pace[pick])
    x = np.linspace(-1, 1, wide)
    taper = (0.45 + 0.55 * np.minimum(ease(0, 0.12, far), ease(length[-1], length[-1] - 0.12, far))) * (1 + 0.16 * np.sin(far * 4.1))
    off = x[None] * (width * taper)[:, None]
    u = (path[:, :1] - pace[:, 1:] * off) / BODY.length
    turn = path[:, 1:2] + pace[:, :1] * off / reach[:, None]
    rows = BODY.at(u, turn, np.broadcast_to(0.028 - 0.004 * x**4, u.shape).ravel()).reshape(high, wide, 3)
    return sheet(rows, 0.044), (np.tile(far.repeat(wide), 2), np.tile(x, high * 2))


def streamer(root, heading, long, rise, wave, phase, roll, width, thick=0.02, count=90):
    t, x = np.linspace(0, 1, count), np.linspace(-1, 1, 5)
    ahead = unit(np.array(heading, float))
    side = unit(np.cross(ahead, (0, 0, 1)))
    up = np.cross(side, ahead)
    swing = TAU * 1.1 * t + phase
    line = root + long * (ahead * t[:, None] + side * (wave * t**0.8 * np.sin(swing))[:, None] + up * (rise * np.sin(t * 2.4) + wave * 0.8 * t * np.cos(swing))[:, None])
    lean = roll + 0.5 * np.sin(swing * 0.9 + 0.6)
    top = up * np.cos(lean)[:, None] + side * np.sin(lean)[:, None]
    widths = width * np.interp(t, (0, 0.07, 0.25, 0.7, 1), (0.4, 0.8, 1, 0.8, 0.03))
    across = unit(np.cross(unit(np.gradient(line, axis=0)), top))
    return sheet(line[:, None] + across[:, None] * (widths[:, None] * x)[..., None], thick), (np.tile((t * long).repeat(5), 2), np.tile(x, count * 2))


def knot(u, turn, size=1.0):
    out, at = BODY.out(u, turn)[0], BODY.at(u, turn, 0.045)[0]
    ahead = BODY.ahead([u])[0]
    side = np.cross(out, ahead)
    tie = voxels(lambda P: blend(0.012, limb(P, at - side * 0.055 * size + ahead * 0.03 * size, at + side * 0.055 * size - ahead * 0.03 * size, 0.03 * size, 0.03 * size), limb(P, at - ahead * 0.05 * size, at + ahead * 0.05 * size, 0.026 * size, 0.03 * size)), at - 0.14, at + 0.14, 0.009)
    heart = at + out * 0.046 * size
    return tie, voxels(lambda P: ball(P, heart, 0.036 * size), heart - 0.08, heart + 0.08, 0.007), at


def bead(place, normal):
    shine = normal @ unit(np.array((-0.4, -0.55, 0.75)))
    return mixed(mixed(BARK, GOLD, ease(-0.6, 0.4, shine)), tint(IVORY), ease(0.7, 0.95, shine) * 0.7)


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    head = blend(0.05,
        ball(Q, (0, 0.06, 0.05), (0.145, 0.24, 0.135)),
        limb(Q, (0, -0.08, 0.02), (0, -0.4, -0.04), 0.112, 0.066),
        ball(Q, (0, -0.45, -0.035), (0.066, 0.07, 0.046)),
        ball(Q, (0.098, 0.06, -0.055), (0.07, 0.15, 0.085)))
    jaw = blend(0.03, limb(Q, (0.09, 0.08, -0.12), (0.03, -0.37, -0.12), 0.048, 0.031), limb(Q, (0, 0.06, -0.12), (0, -0.39, -0.122), 0.068, 0.034))
    head = blend(0.012, head, jaw)
    head = blend(0.02, head,
        limb(Q, (0.04, -0.3, 0.05), (0.13, -0.11, 0.115), 0.016, 0.034), limb(Q, (0.13, -0.11, 0.115), (0.185, 0.1, 0.19), 0.034, 0.012),
        limb(Q, (0.055, -0.33, -0.05), (0.145, -0.02, -0.035), 0.014, 0.032), limb(Q, (0.145, -0.02, -0.035), (0.2, 0.22, 0.01), 0.032, 0.008),
        limb(Q, (0, -0.36, 0.04), (0, 0.02, 0.18), 0.014, 0.034),
        ball(Q, (0.042, -0.47, 0.006), (0.03, 0.05, 0.028)),
        limb(Q, (0.045, -0.44, 0.012), (0.06, -0.33, 0.055), 0.02, 0.006))
    head = carve(0.013, head, ball(Q, (0.146, -0.15, 0.042), (0.05, 0.084, 0.034)))
    head = carve(0.008, head, ball(Q, (0.05, -0.515, -0.002), (0.014, 0.028, 0.012)))
    return carve(0.008, head, blend(0.01, limb(Q, (0.135, -0.04, -0.074), (0.08, -0.36, -0.094), 0.005, 0.008), limb(Q, (0.08, -0.36, -0.094), (0, -0.54, -0.08), 0.008, 0.008)))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 6, 9)
    near, rim = cracks(place * (30, 21, 30), 4)
    color = mixed(MIST, PEARL, 0.55 + 0.35 * normal[:, 2] + 0.8 * (spots - 0.5))
    color = mixed(color, tint(MAUVE), ease(-0.02, 0.26, y + 0.12 * (spots - 0.5)) * 0.6)
    color = mixed(color, tint(MAUVE), ease(0.028, 0.012, x + 0.015 * (spots - 0.5)) * ease(0.0, 0.03, z) * 0.55)
    color = mixed(color, tint(MAUVE), ease(-0.08, -0.12, z) * 0.35)
    color = mixed(color, tint(MAUVE), ease(0.12, 0.02, rim) * ease(-0.4, -0.2, y) * 0.5)
    color = mixed(color, tint(DUSK), ease(-0.42, -0.5, y) * ease(0.05, 0.0, z) * 0.4)
    socket = ease(1.35, 0.95, np.sqrt(((x - 0.146) / 0.06) ** 2 + ((y + 0.15) / 0.1) ** 2 + ((z - 0.042) / 0.04) ** 2))
    color = mixed(color, tint('#2a1424'), socket * 0.7)
    tail = ease(1.2, 0.5, np.abs(z - 0.045 - 0.35 * (y + 0.09)) / 0.016) * ease(-0.1, -0.07, y) * ease(0.1, 0.0, y)
    color = mixed(color, tint('#4a1424'), tail * 0.8)
    line = np.interp(y, (-0.54, -0.36, -0.04), (-0.08, -0.094, -0.074))
    color = mixed(color, tint('#1c0d18'), ease(0.012, 0.005, np.abs(z - line)) * ease(-0.01, -0.06, y) * 0.85)
    return mixed(color, tint('#1c0d18'), ease(1.4, 0.9, np.sqrt(((x - 0.05) / 0.016) ** 2 + ((y + 0.515) / 0.03) ** 2 + ((z + 0.002) / 0.014) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.15) / 0.06, (place[:, 2] - 0.042) / 0.026
    color = mixed('#b3222f', '#4d0713', ease(0.1, 0.9, np.hypot(y, z)))
    return mixed(color, tint('#0c0407'), np.maximum(ease(1.0, 0.8, np.hypot(y * 4.4, z * 0.9)), ease(0.8, 1.0, np.hypot(y, z))))


def antler(place, normal):
    high = place[:, 2]
    line = fuzz(place * (50, 30, 9), 5)
    color = mixed(mixed(BARK, GOLD, ease(0.1, 0.34, high + 0.12 * (line - 0.5))), tint(IVORY), ease(0.32, 0.62, high + 0.14 * (line - 0.5)) * 0.95)
    return mixed(color, color * 0.72, ease(0.45, 0.25, line) * 0.5)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, GOLD, ease(0.1, 0.6, share + 0.3 * (line - 0.5))), tint(IVORY), ease(0.55, 1.0, share) * 0.6)


def build():
    dice = np.random.default_rng(11)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal: paint(HEAD.local(place), normal @ HEAD.turn)
    dragon.add('body', voxels(BODY.field, (-1.4, -1.0, -0.06), (1.45, 1.4, 2.62), 0.0135), hide, relief, wear=0.4)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.3, -0.62, -0.28), (0.3, 0.4, 0.32), 0.0085)), local(face), wear=0.4)
    eye = pair(voxels(lambda P: ball(P, (0.114, -0.15, 0.042), (0.047, 0.066, 0.028)), (0.04, -0.26, -0.03), (0.2, -0.04, 0.11), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    fangs = pair(locks([(0.062, -0.39, -0.07)], [(0.06, 0.05, -1)], 0.075, 0.013, 0, flat=1))
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(STRAW, PEARL, ease(0.1, 0.5, share)), None, (strands(2)[1],), 0.3)
    horns = pair(together(
        skin(Tube([(0.085, 0.04, 0.13, 0.03), (0.125, 0.17, 0.25, 0.026), (0.2, 0.32, 0.38, 0.022), (0.265, 0.41, 0.56, 0.016), (0.26, 0.42, 0.78, 0.004)], 40), 12),
        skin(Tube([(0.12, 0.15, 0.235, 0.021), (0.165, 0.07, 0.36, 0.016), (0.2, 0.02, 0.5, 0.004)], 20), 10),
        skin(Tube([(0.195, 0.31, 0.37, 0.019), (0.31, 0.37, 0.45, 0.015), (0.4, 0.4, 0.6, 0.004)], 20), 10),
        skin(Tube([(0.262, 0.4, 0.54, 0.015), (0.32, 0.52, 0.64, 0.012), (0.35, 0.58, 0.77, 0.004)], 18), 10)))
    dragon.add('horns', HEAD.moved(horns), local(antler), wear=0.6)
    whiskers = pair(skin(Tube([(0.05, -0.4, -0.03, 0.017), (0.13, -0.41, -0.05, 0.017), (0.23, -0.33, -0.14, 0.016), (0.31, -0.15, -0.28, 0.015), (0.38, 0.1, -0.37, 0.014), (0.5, 0.36, -0.36, 0.012), (0.68, 0.54, -0.24, 0.01), (0.9, 0.62, -0.18, 0.005)], 48), 8))
    dragon.add('whiskers', HEAD.moved(whiskers), lambda place, normal: mixed(GOLD, IVORY, ease(0.1, 0.5, np.abs(HEAD.local(place)[:, 0]))), wear=0.3)
    barbs = pair(locks([(0.115, 0.1, -0.12), (0.075, 0.02, -0.14)], [(0.45, 0.9, -0.35), (0.25, 0.75, -0.7)], (0.2, 0.14), (0.03, 0.025), 0, -0.1, 0.8))
    dragon.add('barbs', HEAD.moved(barbs), claw, None, (strands(4)[1], fibres(4)), 0.4)

    rows = [(u, BACK + side * turn, long, wide) for u, turns, long, wide in (
        (0.018, (0.35, 0.95, 1.45), 0.56, 0.062), (0.033, (0.0, 0.65, 1.2), 0.64, 0.068), (0.05, (0.35, 0.95), 0.7, 0.07), (0.068, (0.0, 0.6, 1.0), 0.72, 0.07)) for turn in turns for side in ((1, -1) if turn else (1,))]
    mane, traits = combed(dice, *(np.array(column) for column in zip(*rows)), lift=0.42)
    dragon.add('mane', mane, hair(), None, traits, 0.4)
    u = 0.08 + 0.84 * np.linspace(0, 1, 62) ** 1.1
    u = u[(u < 0.405) | (u > 0.545)]
    thin = np.interp(u, (0.08, 0.18, 0.28, 0.92), (1, 0.8, 0.3, 0.1))
    crest, traits = clinging(dice, u, BACK + 0.5 * thin * np.sin(np.arange(len(u)) * 2.4), 0.4 + 0.32 * thin, 0.046 + 0.039 * thin, thin)
    dragon.add('crest', crest, hair(), None, traits, 0.4)
    top = [((x, 0.02 + 0.06 * abs(k), z), (x * 2.2, 1, up), (x * 3, -0.2, 1)) for k, x, z, up in ((0, 0.0, 0.17, 0.25), (1, 0.05, 0.16, 0.1), (-1, -0.05, 0.16, 0.1), (2, 0.1, 0.12, -0.12), (-2, -0.1, 0.12, -0.12))]
    mesh, traits = tresses(dice, *zip(*top), 0.6, 0.066)
    dragon.add('crown', HEAD.moved(mesh), hair(), None, traits, 0.4)
    mesh, traits = tresses(dice, [(0.12, 0.13, 0.07), (0.14, 0.13, -0.03), (0.12, 0.12, -0.1)], [(0.85, 1, 0.45), (0.95, 1, -0.05), (0.7, 1, -0.6)], (1, -0.5, 0.2), (0.38, 0.34, 0.24), 0.05, sway=0.05, sag=0.05, high=12)
    dragon.add('cheeks', HEAD.moved(pair(mesh)), hair(DUSK, '#9a8c9e', PEARL), None, twice(traits), 0.4)
    mesh, traits = tresses(dice, [(0, -0.36, -0.135), (0.03, -0.31, -0.135), (-0.03, -0.31, -0.135)], [(0, 0.35, -1), (0.1, 0.5, -1), (-0.1, 0.5, -1)], (0, -1, -0.2), (0.24, 0.2, 0.2), 0.026, high=12)
    dragon.add('beard', HEAD.moved(mesh), hair(), None, traits, 0.4)

    core, way = BODY._read(BODY.middle, np.array([0.972, 0.985, 0.998])), BODY.ahead([0.99])[0]
    rail = spline([*core, core[2] + way * 0.17 + (0.01, 0.0, 0.01), core[2] + way * 0.36 + (-0.06, 0.02, 0.06)], 60)
    first = unit(np.cross(way, (1, 0, 0)))
    second = np.cross(way, first)
    t, x, made = np.linspace(0, 1, 24), np.linspace(-1, 1, 5), []
    reach = np.where(np.arange(18) % 3 == 0, dice.uniform(0.92, 1.0, 18), dice.uniform(0.66, 0.9, 18))
    for k, share in enumerate(reach):
        turn = k * 2.4 + 0.9 * t * dice.uniform(0.4, 1.3)
        out = first * np.cos(turn)[:, None] + second * np.sin(turn)[:, None]
        line = np.stack([np.interp(t * share, np.linspace(0, 1, 60), rail[:, axis]) for axis in range(3)], 1) - way * 0.09 * (k % 3) * (1 - t)[:, None]
        bulge = (0.032 + 0.012 * (k % 3)) * (1 - t) + (0.01 if k % 4 == 1 else 0.03 + 0.02 * dice.random()) * np.sin(np.pi * t**0.7 * 0.96) + 0.08 * (1.02 - share) * t**2 + 0.012 * np.sin(t * 8 + k) * t
        made.append(ribbon(line + out * bulge[:, None], out, np.maximum(0.044 * (0.15 + 0.85 * ease(0, 0.25, t)) * (1 - t) ** 0.7, 0.003), x, 0.034 * (1 - 0.7 * t**2)[:, None, None]))
    which = np.arange(18).repeat(24 * 5 * 2)
    mesh, traits = together(*made), (np.tile(t.repeat(5), 36), np.tile(x, 36 * 24), dice.random(18)[which], reach[which] * 0.8)
    dragon.add('tuft', mesh, hair(), None, traits, 0.4)

    throat, withers, cross = near((-0.03, -0.17, 2.05)), near((-0.13, -0.33, 1.44)), near((0.26, 0.51, 0.53))
    first = BACK - 0.5
    bands = [
        wrap(np.linspace(throat, withers, 6), first - np.linspace(TAU * 2, 0, 6), 0.046),
        wrap(np.linspace(0.27, 0.4, 9), BACK + np.linspace(-TAU * 1.2, TAU * 0.8, 9), 0.044),
        wrap(np.linspace(0.57, cross, 14), BACK - np.linspace(TAU * 4, 0, 14), 0.042),
    ]
    knots = [knot(withers, first, 0.9), knot(cross, BACK, 1.5)]
    bands += [
        streamer(knots[0][2], (-0.7, 0.6, -0.1), 1.5, 0.16, 0.15, 0.4, 0.7, 0.068),
        streamer(knots[0][2], (0.8, 0.5, -0.05), 1.35, 0.14, 0.15, 2.6, 0.8, 0.068),
        streamer(knots[1][2], (0.9, 0.1, 0.12), 1.2, 0.12, 0.15, 1.2, 0.7, 0.068),
        streamer(knots[1][2], (-1, 0.2, 0.1), 1.5, 0.14, 0.15, 3.4, 0.9, 0.068),
    ]
    dragon.add('ribbons', together(*(mesh for mesh, _ in bands)), silk, None, tuple(np.concatenate(one) for one in zip(*(traits for _, traits in bands))), 0.35)
    dragon.add('knots', together(*(tie for tie, _, _ in knots)), lambda place, normal: mixed(WINE, CRIMSON, ease(-0.5, 0.8, normal[:, 2] - normal[:, 1] * 0.5)), wear=0.4)
    dragon.add('beads', together(*(pearl for _, pearl, _ in knots)), bead, wear=0.2)

    return dragon
