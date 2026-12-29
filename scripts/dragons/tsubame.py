import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, facesof, fibres, fuzz, limb, locks, mixed, pair, pointsof, shaped, sheet, shingles, skin, spline, strands, tint, together, twin, unit, voxels

NIGHT, BLUE, SHEEN, ICE = '#0a1130', '#192c68', '#3f7ff0', '#a9d6ff'
BRICK, EMBER = '#a5341c', '#e8703f'
CREAM, SAND, MIST = '#fff4dc', '#d8ae7e', '#8ea2d0'
BARK, HORN, IVORY = '#4a2411', '#d08a3a', '#ffe9b4'
HEAD = Frame((0, -0.86, 1.46), pitch=0.1, size=0.95)

BODY = Tube([
    (0, -0.8, 1.44, 0.1), (0, -0.65, 1.42, 0.115), (0, -0.55, 1.26, 0.122), (0, -0.53, 1.06, 0.145), (0, -0.46, 0.86, 0.2), (0, -0.24, 0.72, 0.22),
    (0, 0.02, 0.7, 0.18), (0, 0.26, 0.71, 0.185), (0, 0.47, 0.65, 0.13), (0, 0.7, 0.57, 0.092), (0, 0.92, 0.54, 0.07), (0, 1.1, 0.58, 0.045),
], 200)
SCALES = shingles(BODY, 0.125, 1.4)
PLATE = 0.125
ARM = [(0.09, -0.34, 0.92), (0.4, -0.16, 1.18), (0.74, -0.42, 1.5), (0.96, -0.24, 1.66)]
FRONT = ((1, -0.6), (-1, -0.48))
BACK = ((1, 0.18), (-1, 0.3))
BRIDGE, SNUB = -0.26, 0.64


def toes(side, y, out):
    return [np.array((side * (out + shift), y - reach, 0.046)) for shift, reach in ((-0.082, 0.13), (0.0, 0.17), (0.082, 0.13))]


def paw(P, side, y, out):
    base = (side * out, y, 0.07)
    return blend(0.02, ball(P, base, (0.105, 0.11, 0.07)), *(limb(P, base, tip, 0.052, 0.045) for tip in toes(side, y, out)))


def legs(P):
    parts = []
    for side, y in FRONT:
        x = side * 0.24
        parts.append(blend(0.04, ball(P, (side * 0.15, -0.4, 0.8), (0.135, 0.17, 0.19)), limb(P, (side * 0.18, -0.38, 0.76), (x, -0.24, 0.48), 0.135, 0.092), limb(P, (x, -0.24, 0.48), (x, y + 0.04, 0.2), 0.094, 0.07), limb(P, (x, y + 0.04, 0.2), (x, y, 0.08), 0.07, 0.076), paw(P, side, y, 0.24)))
    for side, y in BACK:
        x = side * 0.27
        parts.append(blend(0.04, ball(P, (side * 0.15, 0.27, 0.68), (0.135, 0.2, 0.19)), limb(P, (side * 0.18, 0.24, 0.66), (x, 0.06, 0.45), 0.165, 0.11), limb(P, (x, 0.06, 0.45), (x, y + 0.16, 0.25), 0.108, 0.07), limb(P, (x, y + 0.16, 0.25), (x, y, 0.08), 0.07, 0.076), paw(P, side, y, 0.27)))
    return blend(0.03, *parts)


def flesh(P):
    return blend(0.06, BODY.field(P), legs(P))


def bellyof(place):
    along, turn, away = BODY.where(place)
    limbs = ease(0.03, 0.09, away - BODY._read(BODY.radius, along))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = 1.02 + 0.45 * ease(0.38, 0.48, along)
    return along, front, ease(wide + 0.06, wide - 0.02, front) * (1 - limbs), limbs


def plates(along):
    row = along * BODY.length / PLATE
    return np.floor(row), row - np.floor(row)


def relief(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, _ = SCALES(place)
    step = plates(along)[1]
    return 0.018 * height * (1 - belly) * (1 - limbs) + belly * 0.02 * ease(0, 0.8, step) * ease(1, 0.93, step)


def hide(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, seed = SCALES(place)
    spots = clouded(place * 2.6, 3)
    color = mixed(NIGHT, BLUE, ease(0.1, 0.8, 0.5 + 0.5 * normal[:, 2] + (spots - 0.5) * 0.5))
    color = mixed(color, tint(SHEEN), ease(1.9, 2.9, front + (spots - 0.5) * 1.2) * (1 - limbs) * 0.5 + limbs * ease(0.0, 0.8, 0.5 * normal[:, 2] - 0.7 * normal[:, 1] + spots - 0.5) * 0.4)
    color = mixed(color, tint('#3b3aa8'), ease(0.8, 0.95, seed) * 0.35 * (1 - limbs))
    scales = 1 - limbs
    color = color * (1 + 0.36 * (seed - 0.5) * scales)[:, None]
    color = mixed(color, color * 0.5, ease(0.68, 0.45, height) * scales * 0.7)
    color = mixed(color, tint(ICE), ease(0.9, 0.98, height) * scales * 0.28)
    near, rim = cracks(place * (15, 15, 18), 2)
    color = mixed(color, tint(ICE), ease(0.16, 0.24, rim) * ease(0.42, 0.3, rim) * limbs * 0.18)
    color = mixed(color, color * 0.6, ease(0.12, 0.03, rim) * limbs * 0.4)
    row, step = plates(along)
    middle = ease(1.05, 0.2, front)
    under = mixed(SAND, CREAM, middle * 0.6 + 0.45 * step + 0.4 * (spots - 0.5))
    red = mixed(BRICK, EMBER, middle * 0.45 + 0.4 * step + 0.4 * (spots - 0.5))
    band = mixed(NIGHT, '#2c55bc', middle * 0.4 + 0.5 * step)
    under = np.where((row < 6)[:, None], red, np.where((row < 7)[:, None], band, under))
    under = mixed(under, under * (0.5, 0.36, 0.34), ease(0.16, 0.03, step) * 0.85)
    under = mixed(under, 1 - (1 - under) * 0.55, ease(0.8, 0.9, step) * ease(1.0, 0.95, step) * 0.6)
    return mixed(color, under, belly)


def ribbon(line, top, widths, across, thick):
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, top))
    up = np.cross(side, way)
    return sheet(line[:, None] + side[:, None] * (widths[:, None] * across)[..., None] - up[:, None] * (across**2 * 0.3 * widths[:, None])[..., None], thick)


def plumes(dice, roots, tips, tops, widths, bow=(0, 0, 0), point=0.5, high=20, wide=9, thick=0.034):
    roots, tips = np.asarray(roots, float), np.asarray(tips, float)
    count = len(roots)
    tops, bow = (np.broadcast_to(np.asarray(v, float), (count, 3)) for v in (tops, bow))
    widths = np.broadcast_to(np.asarray(widths, float), (count,))
    t, x = np.linspace(0, 1, high), np.linspace(-1, 1, wide)
    outline = np.maximum((0.5 + 0.5 * ease(0, 0.3, t)) * (1 - np.clip((t - point) / (1 - point), 0, 1) ** 2.1), 0.04)
    made = [ribbon(root + (tip - root) * t[:, None] + arch * (4 * t * (1 - t))[:, None], top, outline * width, x, thick) for root, tip, top, width, arch in zip(roots, tips, tops, widths, bow)]
    one = high * wide
    which = np.arange(count).repeat(one * 2)
    long = np.linalg.norm(tips - roots, axis=1)
    return together(*made), (np.tile(t.repeat(wide), count * 2), np.tile(x, count * 2 * high), dice.random(count)[which], long[which], np.tile(np.arange(2.0).repeat(one), count))


def twice(traits):
    return tuple(np.tile(trait, 2) for trait in traits)


def combed(color, along, across, shade, long, edge, light, dark=0.8):
    side = np.abs(across)
    slant = along * long * 22 - side * 1.5 + shade * 9
    barb = np.abs(slant % 1 - 0.5) * 2
    torn = ((np.floor(slant) * 0.618 + shade * 7) % 1 > 0.85) * ease(0.5, 0.75, side) * ease(0.35, 0.5, along)
    color = color * (0.72 + 0.48 * shade)[:, None]
    color = mixed(color, color * 0.5, ease(0.55, 0.95, barb) * ease(0.1, 0.25, side) * 0.5)
    color = mixed(color, 1 - (1 - color) * 0.7, ease(0.35, 0.05, barb) * ease(0.15, 0.4, side) * ease(0.15, 0.4, along) * 0.4)
    color = mixed(color, color * 0.4, ease(0.38, 0.05, along) * 0.7)
    rim = np.maximum(ease(0.78, 0.9, side), ease(0.9, 0.96, along)) * ease(0.12, 0.4, along)
    color = mixed(color, tint(edge), rim * light * (0.6 + 0.4 * shade))
    color = mixed(color, color * 0.25, ease(0.6, 0.95, barb) * torn * 0.8)
    color = mixed(color, tint(edge), ease(0.09, 0.14, across) * ease(0.26, 0.17, across) * ease(0.1, 0.3, along) * 0.5)
    return mixed(color, color * 0.15, ease(0.12, 0.05, side) * ease(0.98, 0.85, along) * dark)


def vane(low, middle, high, edge=ICE, light=0.85, pale=0.0):
    def paint(place, normal, along, across, shade, long, above):
        spots = clouded(place * 4, 7)
        color = mixed(low, middle, ease(0.05, 0.55, along + (spots - 0.5) * 0.4))
        color = mixed(color, tint(high), ease(0.3, 0.7, along) * ease(1.05, 0.75, along) * ease(0.95, 0.3, np.abs(across)) * (0.35 + 0.65 * ease(0.3, 0.7, spots)))
        color = mixed(color, tint('#4b46b4'), ease(0.5, 0.75, clouded(place * 2.2, 11)) * 0.3)
        color = mixed(color, tint(MIST), (1 - above) * pale)
        return combed(color, along, across, shade, long, edge, light)
    return paint


def lining(place, normal, along, across, shade, long, above):
    spots = clouded(place * 4, 7)
    color = mixed(SAND, CREAM, ease(0.1, 0.7, along) * 0.8 + 0.4 * (spots - 0.4))
    color = mixed(color, tint(MIST), ease(0.45, 0.75, spots + 0.2 * (shade - 0.5)) * 0.7)
    return combed(color, along, across, 0.3 + 0.55 * shade, long, '#ffffff', 0.6, 0.6)


def rump(place, normal, along, across, shade, long, above):
    color = combed(mixed(NIGHT, BLUE, ease(0.1, 0.8, along)), along, across, shade, long, ICE, 0.85)
    return mixed(color, tint(CREAM), ease(1.0, 0.8, np.hypot((along - 0.7) / 0.14, across / 0.62)) * 0.95)


def wing(dice):
    roots = spline([ARM[3], ARM[2], (0.42, -0.2, 1.2), (0.16, -0.24, 0.96)], 60)
    tips = spline([(1.46, 1.02, 1.98), (1.04, 0.56, 1.68), (0.64, 0.38, 1.26), (0.26, 0.34, 0.9)], 60)
    parts, rail = [], np.linspace(0, 1, 60)
    for name, count, first, share, lift, width, point, paint in (
        ('flight', 15, 0, 1, 0, (0.08, 0.09, 0.1), 0.45, vane(NIGHT, '#131f50', '#2f66d0', pale=0.45)),
        ('greater', 13, 0.05, 0.52, 0.036, (0.08, 0.088, 0.09), 0.55, vane(NIGHT, '#1c357e', '#4289f2')),
        ('median', 12, 0.05, 0.33, 0.064, (0.074, 0.082, 0.084), 0.5, vane(NIGHT, '#234aa8', '#62abff')),
        ('lesser', 11, 0.03, 0.19, 0.088, (0.068, 0.076, 0.078), 0.45, vane(NIGHT, '#1f3d90', '#4c90f6')),
        ('lining', 11, 0.05, 0.47, -0.042, (0.09, 0.1, 0.1), 0.55, lining),
    ):
        s = np.linspace(first, 1, count)
        pick, ends = (np.stack([np.interp(s, rail, line[:, k]) for k in range(3)], 1) for line in (roots, tips))
        way = ends - pick
        top = unit(np.cross(np.gradient(pick, axis=0), way))
        top *= np.sign(top[:, 2:])
        far = np.linalg.norm(way, axis=1)
        out = unit(np.cross(way, top))
        out *= np.sign(out[:, :1])
        arch = out * (far * 0.2 * share * np.interp(s, (0, 0.4, 1), (1, 0.5, 0.1)))[:, None] + top * (0.05 * far * share)[:, None]
        mesh, traits = plumes(dice, pick + top * lift, pick + way * share + top * lift * 0.8, top + out * 0.22, np.interp(s, (0, 0.4, 1), width), arch, point)
        parts.append((name, mesh, paint, traits))
    return parts


def snubbed(place, share):
    y = place[:, 1]
    return np.stack([place[:, 0], np.where(y < BRIDGE, BRIDGE + (y - BRIDGE) * share, y), place[:, 2]], 1)


def short(mesh):
    return HEAD.moved(shaped(mesh.name, snubbed(pointsof(mesh), SNUB), facesof(mesh)))


def skull(P):
    Q = twin(P)
    top = blend(0.06,
        ball(Q, (0, 0.06, 0.05), (0.185, 0.27, 0.17)),
        limb(Q, (0, -0.1, 0.03), (0, -0.52, -0.035), 0.142, 0.08),
        ball(Q, (0, -0.58, -0.03), (0.092, 0.095, 0.062)),
        ball(Q, (0.05, -0.6, 0.008), (0.036, 0.055, 0.036)),
        ball(Q, (0.115, 0.05, -0.06), (0.085, 0.17, 0.09)))
    top = blend(0.028, top, limb(Q, (0.05, -0.38, 0.06), (0.165, -0.13, 0.135), 0.024, 0.045), limb(Q, (0.165, -0.13, 0.135), (0.21, 0.13, 0.185), 0.045, 0.026), limb(Q, (0.07, -0.58, -0.065), (0.145, -0.04, -0.09), 0.024, 0.036))
    top = carve(0.02, top, ball(Q, (0.18, -0.175, 0.05), (0.062, 0.095, 0.055)))
    top = carve(0.01, top, ball(Q, (0.066, -0.665, 0.012), (0.02, 0.032, 0.016)))
    return carve(0.025, top, ball(Q, (0, -0.36, -0.175), (0.098, 0.34, 0.09)))


def chin(P):
    Q = twin(P)
    low = blend(0.04, limb(Q, (0.105, 0.07, -0.11), (0.04, -0.46, -0.205), 0.052, 0.034), ball(Q, (0, -0.52, -0.205), (0.062, 0.07, 0.038)), limb(Q, (0, 0.08, -0.13), (0, -0.4, -0.22), 0.08, 0.04))
    return carve(0.02, low, ball(Q, (0, -0.27, -0.11), (0.07, 0.29, 0.075)))


def scaled(color, place):
    near, rim = cracks(place * (15, 11, 15), 4)
    color = mixed(color, 1 - (1 - color) * 0.55, ease(0.1, 0.2, rim) * ease(0.4, 0.28, rim) * 0.45)
    return mixed(color, color * 0.5, ease(0.1, 0.02, rim) * ease(-0.62, -0.15, place[:, 1]) * 0.6)


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 6, 9)
    wave = (spots - 0.5) * 0.08
    color = mixed(NIGHT, BLUE, ease(-0.08, 0.1, z + wave))
    color = mixed(color, tint(SHEEN), ease(0.35, 0.75, spots) * ease(-0.03, 0.12, z) * 0.7)
    red = mixed(BRICK, EMBER, ease(0.3, 0.75, spots))
    color = mixed(color, red, ease(0.08, 0.03, y + wave) * ease(0.085, 0.065, x + 0.1 * np.maximum(y + 0.15, 0) + wave * 0.3) * ease(0.02, 0.045, z - 0.18 * (y + 0.35)))
    color = mixed(color, red, ease(-0.06, -0.08, z - 0.07 * (y + 0.3) + wave * 0.3) * ease(0.18, 0.08, y))
    color = scaled(color, place)
    color = mixed(color, mixed(HORN, BARK, ease(0.6, 0.3, fuzz(place * (50, 12, 50), 3)) * 0.6), ease(-0.625, -0.655, y + wave * 0.4 + 0.5 * x) * ease(0.02, -0.01, z) * 0.95)
    brow = np.where(y < -0.13, 0.135 + 0.3 * (y + 0.13), 0.135 + 0.19 * (y + 0.13))
    ridge = ease(0.042, 0.026, np.abs(z - brow - 0.024)) * ease(0.05, 0.09, x) * ease(0.2, 0.05, y) * ease(-0.42, -0.3, y)
    stroke = fuzz(np.stack([x * 30, y * 7, (z - brow) * 75], 1), 6)
    color = mixed(color, mixed(mixed('#1c3b9a', SHEEN, ease(0.2, 0.55, stroke)), tint(ICE), ease(0.6, 0.75, stroke) * 0.8), ridge * 0.9)
    mask = ease(1.35, 1.05, np.sqrt(((x - 0.165) / 0.07) ** 2 + ((y + 0.19) / 0.135) ** 2 + ((z - 0.045) / 0.055) ** 2))
    color = mixed(color, tint('#070a1c'), mask * 0.9)
    color = mixed(color, tint('#1a0d10'), ease(1.3, 0.9, np.sqrt(((x - 0.068) / 0.02) ** 2 + ((y + 0.665) / 0.034) ** 2 + ((z - 0.012) / 0.017) ** 2)))
    inside = ease(-0.2, -0.6, normal[:, 2]) * ease(0.115, 0.08, x) * ease(-0.05, -0.09, z) * ease(0.0, -0.06, y)
    return mixed(color, tint('#7a1d22'), inside)


def lower(place, normal):
    x, y = np.abs(place[:, 0]), place[:, 1]
    spots = clouded(place * 9, 5)
    color = scaled(mixed(BRICK, EMBER, spots), place)
    color = mixed(color, mixed(SAND, CREAM, spots), ease(-0.1, 0.4, normal[:, 2]) * ease(0.0, -0.1, y) * 0.8)
    color = mixed(color, tint(HORN), ease(-0.54, -0.58, y) * 0.7)
    return mixed(color, tint('#8a2026'), ease(0.1, 0.5, normal[:, 2]) * ease(0.075, 0.05, x) * ease(-0.5, -0.44, y))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.2) / 0.08, (place[:, 2] - 0.044) / 0.054
    ring, turn = np.hypot(y, z), np.arctan2(z, y)
    color = mixed('#fff08a', '#ee7410', ease(0.15, 0.8, ring + 0.25 * (fuzz(np.stack([turn * 5, ring * 2], 1), 3) - 0.5)))
    color = mixed(color, tint('#1a0a05'), ease(1.0, 0.9, np.hypot(y * 3.4, z * 1.15)))
    color = mixed(color, tint('#1a0a05'), ease(0.84, 0.95, ring))
    return mixed(color, tint('#ffffff'), ease(0.28, 0.22, np.hypot(y + 0.3, z - 0.38)))


def antler(place, normal):
    y = place[:, 1]
    ring = np.abs((y * 13 + place[:, 2] * 4 + 0.5 * fuzz(place * 14, 2)) % 1 - 0.5) * 2
    line = fuzz(place * (70, 10, 70), 5)
    color = mixed(mixed(BARK, HORN, ease(0.1, 0.36, y + 0.1 * (line - 0.5))), tint(IVORY), ease(0.42, 0.82, y + 0.1 * (line - 0.5)))
    color = mixed(color, color * 0.6, ease(0.45, 0.25, line) * 0.6)
    return mixed(color, color * 0.4, ease(0.75, 0.95, ring) * ease(0.7, 0.4, y) * 0.75)


def sleeve(place, normal):
    near, rim = cracks(place * 20, 6)
    color = mixed(BLUE, SHEEN, ease(0.3, 0.8, clouded(place * 6, 2)) * 0.8)
    color = mixed(color, tint(ICE), ease(0.3, 0.05, near) * 0.4)
    return mixed(color, tint('#050818'), ease(0.14, 0.04, rim) * 0.75)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, HORN, ease(0.05, 0.4, share + 0.3 * (line - 0.5))), tint(IVORY), ease(0.4, 0.95, share) * 0.9)


def build():
    dice = np.random.default_rng(8)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal: paint(snubbed(HEAD.local(place), 1 / SNUB), normal @ HEAD.turn)
    dragon.add('body', voxels(flesh, (-0.5, -1.0, -0.02), (0.5, 1.25, 1.65), 0.0125), hide, relief, wear=0.6)
    dragon.add('head', short(voxels(skull, (-0.35, -0.75, -0.3), (0.35, 0.45, 0.35), 0.0105)), local(face), wear=0.8)
    dragon.add('chin', short(voxels(chin, (-0.3, -0.65, -0.35), (0.3, 0.3, 0.0), 0.0105)), local(lower), wear=0.8)
    eye = pair(voxels(lambda P: ball(P, (0.137, -0.175, 0.048), (0.058, 0.08, 0.054)), (0.05, -0.32, -0.05), (0.25, -0.05, 0.2), 0.0075))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    tongue = skin(Tube([(0, 0.0, -0.13, 0.038), (0, -0.2, -0.145, 0.04), (0, -0.36, -0.16, 0.032), (0, -0.46, -0.155, 0.012)], 20, flat=0.5), 12)
    dragon.add('tongue', short(tongue), local(lambda place, normal: mixed('#b02c3c', '#f08a86', ease(-0.1, -0.45, place[:, 1]))))
    fangs = pair(together(
        locks([(0.056, -0.585, -0.065), (0.088, -0.45, -0.075), (0.108, -0.31, -0.08)], [(0.05, -0.05, -1)] * 3, (0.095, 0.055, 0.065), (0.022, 0.018, 0.019), 0, flat=1),
        locks([(0.05, -0.53, -0.185), (0.062, -0.4, -0.175)], [(0.08, -0.08, 1)] * 2, (0.08, 0.055), (0.019, 0.017), 0, flat=1)))
    dragon.add('fangs', short(fangs), lambda place, normal, share: mixed('#c99a62', '#fff6e2', ease(0.1, 0.45, share)), None, (strands(10)[1],), 0.3)
    horns = pair(skin(Tube([(0.1, 0.1, 0.14, 0.046), (0.15, 0.3, 0.235, 0.046), (0.205, 0.54, 0.27, 0.036), (0.215, 0.78, 0.36, 0.023), (0.19, 0.94, 0.5, 0.01)], 44), 14))
    dragon.add('horns', HEAD.moved(horns), local(antler))

    dragon.add('arms', pair(skin(Tube([(*p, r) for p, r in zip(ARM, (0.1, 0.072, 0.056, 0.036))], 40), 18)), sleeve, wear=0.7)
    for name, mesh, paint, traits in wing(dice):
        dragon.add(name, pair(mesh), paint, None, twice(traits), 0.7)
    thumb = pair(locks([(0.75, -0.44, 1.51)], [(0.25, -1, 0.35)], 0.18, 0.034, 0.7, 0, 0.9))
    dragon.add('thumbs', thumb, claw, None, (strands(2)[1], fibres(2)))

    u = np.array((0.0, 0.05, 0.1, 0.155, 0.21, 0.265, 0.32))
    back = -np.pi / 2
    size = np.array((0.3, 0.3, 0.29, 0.27, 0.25, 0.22, 0.19))[:, None]
    roots = BODY.at(u, back, -0.02) + np.array([(0, 0.06, 0.02)] + [(0, 0, 0)] * 6)
    crest, traits = plumes(dice, roots, roots + unit(BODY.out(u, back) * 0.62 + BODY.ahead(u)) * size, (1, 0, 0.001), 0.085, BODY.out(u, back) * 0.03, 0.35, 16, 7, 0.045)
    dragon.add('crest', crest, vane(NIGHT, '#234aa8', '#62abff'), None, traits)
    crown, traits = plumes(dice, [(0, -0.02, 0.19), (0.05, 0.05, 0.18), (-0.05, 0.05, 0.18)], [(0, 0.44, 0.38), (0.09, 0.48, 0.27), (-0.09, 0.48, 0.27)], [(0, 0, 1), (0.5, 0, 1), (-0.5, 0, 1)], 0.085, (0, 0, 0.05), 0.35, 16, 7)
    dragon.add('crown', HEAD.moved(crown), vane(BRICK, BLUE, '#4a90ff'), None, traits)
    cheek, traits = plumes(dice, [(0.15, 0.08, 0.06), (0.16, 0.06, -0.03), (0.13, 0.05, -0.1)], [(0.34, 0.54, 0.1), (0.31, 0.46, -0.1), (0.21, 0.36, -0.24)], (1, 0, 0.2), 0.085, (0.04, 0, 0), 0.3, 16, 7)
    dragon.add('cheeks', HEAD.moved(pair(cheek)), vane(NIGHT, BLUE, '#4a90ff'), None, twice(traits))

    line = spline([(0.015, 0.92, 0.55), (0.09, 1.12, 0.58), (0.25, 1.34, 0.68), (0.46, 1.5, 0.92), (0.62, 1.52, 1.22), (0.72, 1.44, 1.5)], 50)
    streamer = ribbon(line, (0, -0.35, 1), np.interp(np.linspace(0, 1, 50), (0, 0.2, 0.45, 0.75, 1), (0.05, 0.095, 0.08, 0.055, 0.014)), np.linspace(-1, 1, 7), 0.05)
    flat = np.ones(50 * 7 * 2)
    dragon.add('streamers', pair(streamer), vane(NIGHT, BLUE, SHEEN), None, twice((np.tile(np.linspace(0.15, 0.92, 50).repeat(7), 2), np.tile(np.linspace(-1, 1, 7), 100), flat * 0.6, flat * 1.8, flat)))
    fan, traits = plumes(dice, [(0.03, 0.9, 0.56), (0.015, 0.92, 0.55)], [(0.36, 1.32, 0.56), (0.15, 1.38, 0.55)], (0, 0.05, 1), 0.085, 0, 0.55, 16, 7)
    dragon.add('tail', pair(fan), rump, None, twice(traits))

    tips = np.array([tip for feet, out in ((FRONT, 0.24), (BACK, 0.27)) for side, y in feet for tip in toes(side, y, out)])
    dragon.add('claws', locks(tips + (0, 0, 0.012), np.tile((0, -1, 0.22), (12, 1)), 0.14, 0.036, 0.4, 0, 0.95), claw, None, (strands(12)[1], fibres(12)), 0.5)
    return dragon
