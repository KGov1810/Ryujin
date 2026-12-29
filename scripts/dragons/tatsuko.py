import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, ease, fibres, fin, fuzz, limb, locks, mirrored, mixed, pair, pointsof, shingles, skin, spline, strands, tint, together, twin, unit, voxels

DEEP, JADE, LIGHT = '#04505a', '#0a9672', '#5fe0a6'
PEARL, SHELL = '#fffbe6', '#f0cf96'
GOLD, SUN, AMBER = '#f5a31e', '#ffe89a', '#b8501a'
HEAD = Frame((0, -0.42, 2.06), pitch=0.2, size=0.88)

BODY = Tube([
    (0, -0.3, 2.08, 0.125), (0, -0.08, 2.09, 0.155), (0, 0.15, 1.92, 0.165), (0, 0.17, 1.62, 0.2), (0, -0.02, 1.28, 0.29), (0, -0.08, 0.92, 0.285),
    (0, 0.08, 0.56, 0.26), (0.12, 0.44, 0.31, 0.25), (0.52, 0.5, 0.24, 0.235), (0.78, 0.1, 0.3, 0.21), (0.56, -0.42, 0.24, 0.195), (0.0, -0.66, 0.18, 0.18),
    (-0.56, -0.42, 0.24, 0.16), (-0.8, 0.08, 0.36, 0.14), (-0.62, 0.62, 0.36, 0.12), (-0.1, 0.92, 0.46, 0.1), (0.42, 0.95, 0.82, 0.08), (0.62, 0.92, 1.2, 0.062), (0.56, 0.9, 1.55, 0.045),
], 220)
SCALES = shingles(BODY, 0.105)


def arm(P):
    Q = twin(P)
    return blend(0.05, limb(Q, (0.22, -0.12, 1.34), (0.44, -0.2, 1.08), 0.105, 0.075), limb(Q, (0.44, -0.2, 1.08), (0.33, -0.5, 1.1), 0.075, 0.05), ball(Q, (0.33, -0.55, 1.1), (0.07, 0.085, 0.05)))


def flesh(P):
    return blend(0.09, BODY.field(P), arm(P), ball(twin(P), (0.17, 0.0, 1.4), (0.15, 0.18, 0.2)))


def bellyof(place):
    along, turn, away = BODY.where(place)
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    limbs = ease(0.04, 0.1, away - BODY._read(BODY.radius, along))
    return along, turn, ease(1.02, 0.86, front) * (1 - limbs), limbs


def plates(along):
    row = along * BODY.length / 0.13
    return row - np.floor(row)


def relief(place, normal):
    along, turn, belly, limbs = bellyof(place)
    height, _ = SCALES(place)
    return 0.026 * height * (1 - belly) * (1 - limbs) + belly * 0.024 * ease(0, 0.75, plates(along)) * ease(1, 0.92, plates(along))


def hide(place, normal):
    along, turn, belly, limbs = bellyof(place)
    height, seed = SCALES(place)
    spots = clouded(place * 2.6, 3)
    back = np.clip(0.5 - 0.55 * np.sin(turn), 0, 1)
    color = mixed(LIGHT, JADE, ease(-0.15, 0.35, back + (spots - 0.5) * 0.7))
    bands = 0.5 + 0.5 * np.sin(along * BODY.length * 11 + 2.2 * np.cos(turn))
    color = mixed(color, tint(DEEP), ease(0.5, 0.95, back * (0.72 + 0.4 * bands) + (spots - 0.5) * 0.3) * 0.92)
    color = color * (0.76 + 0.38 * seed[:, None])
    sheen = clouded(place * 1.7 + 4, 12)
    color = mixed(color, tint('#1678b8'), ease(0.5, 0.68, sheen) * ease(0.15, 0.6, back) * 0.55)
    color = mixed(color, tint('#04333c'), ease(0.68, 0.38, height) * 0.9 * (1 - limbs))
    color = mixed(color, tint('#c4ffdc'), ease(0.9, 0.99, height) * (0.1 + 0.4 * seed) * (1 - limbs))
    color = mixed(color, tint(GOLD), ease(0.93, 0.985, seed) * ease(0.3, 0.6, height) * (1 - limbs) * 0.9)
    under = mixed(PEARL, SHELL, ease(0.35, 0.0, plates(along)) + 0.25 * (spots - 0.4))
    under = mixed(under, tint('#f6b8a8'), ease(0.5, 0.75, clouded(place * (5, 5, 11), 14)) * 0.4)
    under = mixed(under, tint('#b5763e'), ease(0.1, 0.02, plates(along)) * 0.7)
    under = mixed(under, tint('#9fdcc0'), ease(0.55, 1.0, np.abs(np.cos(turn)) * 1.25) * 0.5)
    color = mixed(color, under, belly)
    cells, rim = shellwork(place * 1.15)
    skinned = mixed(mixed(JADE, LIGHT, 0.35 + 0.6 * spots), tint(DEEP), rim * 0.6)
    color = mixed(color, skinned, limbs)
    claws = ease(-0.5, -0.56, place[:, 1]) * ease(0.95, 1.0, place[:, 2]) * limbs
    return mixed(color, tint(SUN), claws * 0.35)


def skull(P):
    Q = twin(P)
    top = blend(0.07,
        ball(Q, (0, 0.06, 0.06), (0.25, 0.34, 0.23)),
        limb(Q, (0, -0.16, 0.03), (0, -0.6, -0.03), 0.17, 0.115),
        ball(Q, (0, -0.66, 0.0), (0.135, 0.12, 0.085)),
        ball(Q, (0.075, -0.68, 0.055), (0.055, 0.075, 0.05)),
        ball(Q, (0.19, 0.06, -0.07), (0.1, 0.2, 0.13)))
    top = blend(0.035, top, limb(Q, (0.09, -0.4, 0.13), (0.215, -0.02, 0.235), 0.035, 0.065), limb(Q, (0.1, -0.68, -0.055), (0.2, -0.06, -0.12), 0.035, 0.05), limb(Q, (0, -0.55, 0.075), (0, 0.1, 0.27), 0.03, 0.045))
    top = carve(0.03, top, ball(Q, (0.215, -0.19, 0.1), (0.075, 0.115, 0.07)))
    top = carve(0.015, top, ball(Q, (0.085, -0.775, 0.06), (0.022, 0.04, 0.02)))
    return carve(0.03, top, ball(Q, (0, -0.4, -0.2), (0.12, 0.36, 0.1)))


def jaw(P):
    Q = twin(P)
    low = blend(0.05, limb(Q, (0.12, 0.08, -0.16), (0.05, -0.5, -0.3), 0.075, 0.055), ball(Q, (0, -0.52, -0.3), (0.095, 0.1, 0.055)), limb(Q, (0, 0.05, -0.2), (0, -0.45, -0.32), 0.09, 0.05))
    return carve(0.03, low, ball(Q, (0, -0.32, -0.16), (0.085, 0.3, 0.09)))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    near, rim = shellwork(place)
    color = mixed(JADE, DEEP, ease(0.1, 0.32, z + 0.35 * y + (spots - 0.5) * 0.2))
    color = mixed(color, tint(LIGHT), ease(0.02, -0.12, z + 0.1 * (spots - 0.5)) * 0.85)
    color = mixed(color, tint('#04333c'), rim * 0.8 * ease(-0.5, -0.1, y))
    color = mixed(color, tint('#1678b8'), ease(0.5, 0.7, clouded(place * 4, 12)) * ease(0.0, 0.2, z) * 0.45)
    color = mixed(color, tint('#c4ffdc'), ease(0.14, 0.2, near) * ease(0.34, 0.24, near) * 0.45)
    color = mixed(color, tint(PEARL), ease(-0.08, -0.16, z + 0.18 * (y + 0.6)) * 0.8)
    color = mixed(color, tint(GOLD), ease(0.055, 0.02, np.abs(z - 0.17 - 0.24 * (y + 0.28))) * ease(0.07, 0.12, x) * ease(-0.48, -0.36, y) * ease(0.12, 0.0, y) * 0.95)
    color = mixed(color, tint('#083b38'), ease(1.35, 1.05, np.sqrt(((x - 0.2) / 0.085) ** 2 + ((y + 0.19) / 0.125) ** 2 + ((z - 0.1) / 0.075) ** 2)) * 0.85)
    inside = ease(-0.2, -0.6, normal[:, 2]) * ease(0.15, 0.11, x) * ease(-0.05, -0.12, z) * ease(0.02, -0.06, y)
    return mixed(color, tint('#8f2f3f'), inside)


def shellwork(place):
    base = np.floor(place * 13)
    first = np.full(len(place), 9.0)
    second = np.full(len(place), 9.0)
    for step in np.ndindex(3, 3, 3):
        cell = base + np.array(step) - 1
        shift = np.stack([np.modf(np.abs(np.sin(cell @ np.array(k)) * 43758.5))[0] for k in ((12.9, 78.2, 37.7), (39.3, 11.1, 83.2), (73.1, 52.2, 9.7))], 1)
        away = np.linalg.norm(cell + 0.2 + 0.6 * shift - place * 13, axis=1)
        second = np.where(away < first, first, np.minimum(second, away))
        first = np.minimum(first, away)
    return second - first, ease(0.16, 0.02, second - first)


def chin(place, normal):
    x, z, y = np.abs(place[:, 0]), place[:, 2], place[:, 1]
    color = mixed(PEARL, '#a9e6c6', ease(0.08, 0.17, x) + 0.4 * (clouded(place * 6) - 0.5))
    return mixed(color, tint('#8f2f3f'), ease(0.1, 0.5, normal[:, 2]) * ease(0.1, 0.075, x) * ease(-0.52, -0.46, y))


def eyes():
    eye = pair(voxels(lambda P: ball(P, (0.172, -0.185, 0.098), (0.062, 0.088, 0.062)), (0.05, -0.32, 0), (0.28, -0.05, 0.2), 0.006))
    place = pointsof(eye)
    y, z = (place[:, 1] + 0.2) / 0.088, (place[:, 2] - 0.095) / 0.062
    ring = np.sqrt(y**2 + z**2)
    color = mixed('#ffe27a', '#f08a1c', ease(0.1, 0.85, ring))
    color = mixed(color, tint('#2a1206'), ease(1.02, 0.9, np.sqrt((y * 3.2) ** 2 + (z * 1.15) ** 2)))
    color = mixed(color, tint('#2a1206'), ease(0.85, 1.05, ring))
    return eye, mixed(color, tint('#ffffff'), ease(0.27, 0.18, np.hypot(y + 0.3, z - 0.4)))


def gilded(place, normal, share, rib, first=JADE):
    veins = np.abs((share * 17 + (1 - rib) * 2.6) % 1 - 0.5) * 2
    vein = ease(0.62, 0.95, veins) * ease(0.12, 0.3, share) * ease(1, 0.8, share)
    streak = fuzz(np.stack([rib * 16, share * 3, place[:, 2] * 0.5], 1), 4)
    glow = clouded(place * 4, 6)
    color = mixed(AMBER, GOLD, ease(0.1, 0.6, share + 0.5 * (streak - 0.5) + 0.35 * (glow - 0.5)))
    color = mixed(color, tint('#ff7a2a'), ease(0.75, 0.2, rib) * ease(0.15, 0.4, share) * ease(0.9, 0.5, share) * 0.6)
    color = mixed(color, tint(SUN), ease(0.6, 0.98, share + 0.2 * (streak - 0.5)) * 0.92)
    color = mixed(color, tint('#ffd873'), vein * 0.65)
    color = mixed(color, tint(first), ease(0.34, 0.04, share + 0.22 * (streak - 0.5)))
    color = mixed(color, tint(DEEP), ease(0.16, 0.0, share) * 0.6)
    color = mixed(color, tint('#8a3a12'), ease(0.7, 0.8, rib) * ease(0.9, 0.82, rib) * ease(0.1, 0.25, share) * 0.6)
    return mixed(color, tint('#fff6cf'), ease(0.85, 0.94, rib) * ease(0.04, 0.2, share) * 0.9)


def weed(place, normal, share, turn, shade):
    line = fuzz(np.stack([turn * 9 + shade * 40, share * 2.2, shade * 9], 1), 8)
    color = mixed(mixed('#043f3c', '#1f9a62', shade), tint('#0b2f3a'), ease(0.55, 0.25, line) * 0.7)
    color = mixed(color, mixed('#d89a24', SUN, shade), ease(0.45, 1.0, share + 0.4 * (line - 0.5)))
    return mixed(color, tint('#c8ffd0'), ease(0.72, 0.85, line) * ease(0.1, 0.3, share) * 0.5)


def antler(place, normal):
    spot = HEAD.local(place)
    ring = fuzz(spot * (6, 6, 46), 3)
    line = fuzz(spot * (60, 60, 7), 5)
    color = mixed(mixed('#7a3410', GOLD, ease(0.16, 0.5, spot[:, 2] + 0.12 * (line - 0.5))), tint(SUN), ease(0.45, 0.8, spot[:, 2]))
    color = mixed(color, tint('#8a4212'), ease(0.4, 0.22, ring) * ease(0.75, 0.4, spot[:, 2]) * 0.7)
    return mixed(color, tint('#fff3c4'), ease(0.68, 0.85, line) * 0.45)


def build():
    dice = np.random.default_rng(5)
    dragon = Sculpt()
    dragon.add('body', voxels(flesh, (-1.25, -1.05, -0.05), (1.2, 1.2, 2.35), 0.0145), hide, relief)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.4, -0.85, -0.35), (0.4, 0.5, 0.42), 0.0125)), lambda place, normal: face(HEAD.local(place), normal @ HEAD.turn))
    dragon.add('jaw', HEAD.moved(voxels(jaw, (-0.3, -0.7, -0.45), (0.3, 0.3, 0.0), 0.0125)), lambda place, normal: chin(HEAD.local(place), normal @ HEAD.turn))
    eye, look = eyes()
    dragon.add('eyes', HEAD.moved(eye), look, wear=0)

    horns = pair(together(
        skin(Tube([(0.12, 0.1, 0.2, 0.06), (0.19, 0.28, 0.42, 0.055), (0.31, 0.46, 0.58, 0.043), (0.36, 0.52, 0.8, 0.02)], 30), 14),
        skin(Tube([(0.22, 0.34, 0.46, 0.04), (0.17, 0.52, 0.6, 0.03), (0.17, 0.66, 0.78, 0.015)], 16), 10),
        skin(Tube([(0.29, 0.44, 0.56, 0.036), (0.45, 0.46, 0.63, 0.027), (0.56, 0.42, 0.74, 0.014)], 16), 10)))
    dragon.add('horns', HEAD.moved(horns), antler)

    lip = spline([(0.055, -0.735, -0.07), (0.115, -0.66, -0.085), (0.15, -0.45, -0.105), (0.18, -0.25, -0.125)], 7)
    sizes = np.array([0.06, 0.13, 0.06, 0.055, 0.07, 0.05, 0.05])
    low = spline([(0.05, -0.59, -0.27), (0.085, -0.45, -0.24), (0.11, -0.25, -0.2)], 4)
    teeth = pair(together(locks(lip, np.tile((0.05, -0.1, -1), (7, 1)), sizes, sizes * 0.28 + 0.008, 0, flat=1), locks(low, np.tile((0.1, -0.05, 1), (4, 1)), (0.1, 0.055, 0.05, 0.05), 0.022, 0, flat=1)))
    dragon.add('teeth', HEAD.moved(teeth), lambda place, normal: np.tile(tint('#fff8e4'), (len(place), 1)))
    tongue = skin(Tube([(0, 0.0, -0.2, 0.05), (0, -0.25, -0.215, 0.055), (0, -0.46, -0.205, 0.04), (0, -0.58, -0.23, 0.015)], 20, flat=0.45), 12)
    dragon.add('tongue', HEAD.moved(tongue), lambda place, normal: np.tile(tint('#e0607a'), (len(place), 1)))

    whiskers = pair(skin(Tube([(0.1, -0.69, -0.01, 0.03), (0.24, -0.84, 0.0, 0.026), (0.42, -0.84, -0.16, 0.024), (0.54, -0.66, -0.4, 0.022), (0.68, -0.44, -0.56, 0.02), (0.88, -0.28, -0.58, 0.018), (1.08, -0.2, -0.44, 0.015)], 40), 8))
    dragon.add('whiskers', HEAD.moved(whiskers), lambda place, normal: mixed(GOLD, SUN, ease(0.2, 0.7, np.abs(HEAD.local(place)[:, 0]))))

    for name, roots, tips, bow in (
        ('ears', [(0.2, 0.14, 0.13), (0.235, 0.12, 0.04), (0.235, 0.1, -0.06), (0.2, 0.1, -0.15)], [(0.5, 0.62, 0.3), (0.66, 0.5, 0.08), (0.6, 0.42, -0.18), (0.4, 0.3, -0.36)], (0.05, 0, 0.03)),
    ):
        mesh, share, rib = fin(roots, tips, bow, 0.2)
        dragon.add(name, HEAD.moved(pair(mesh)), gilded, traits=(np.tile(share, 2), np.tile(rib, 2)))

    wing, share, rib = fin(
        [(0.15, 0.17, 1.58), (0.2, 0.15, 1.48), (0.24, 0.13, 1.36), (0.25, 0.12, 1.24), (0.23, 0.12, 1.12)],
        [(0.72, 0.78, 2.34), (1.24, 0.66, 2.0), (1.48, 0.5, 1.54), (1.32, 0.4, 1.08), (0.9, 0.36, 0.8)], (0.05, 0.14, 0.05), 0.24, 0.04, 20, 8)
    dragon.add('wings', pair(wing), gilded, traits=(np.tile(share, 2), np.tile(rib, 2)))

    tail, share, rib = fin([(0.59, 0.9, 1.32), (0.56, 0.89, 1.42), (0.55, 0.89, 1.52), (0.56, 0.9, 1.57), (0.58, 0.91, 1.52), (0.61, 0.92, 1.42), (0.63, 0.92, 1.32)],
        [(0.1, 0.8, 1.42), (0.0, 0.74, 1.78), (0.2, 0.76, 2.14), (0.56, 0.84, 2.3), (0.92, 0.92, 2.14), (1.14, 0.98, 1.78), (1.04, 1.0, 1.42)], (0, -0.06, 0), 0.24, 0.04, 16, 7)
    dragon.add('tail', tail, gilded, traits=(share, rib))

    crest = []
    for u in np.linspace(0.3, 0.92, 34):
        crest.append((BODY.at(u, -np.pi / 2, -0.03)[0], BODY.out(u, -np.pi / 2)[0] * 0.8 + BODY.ahead(u)[0]))
    roots, ways = (np.array(v) for v in zip(*crest))
    length = 0.24 * np.interp(np.linspace(0, 1, 34), (0, 0.3, 1), (1, 1, 0.55))
    which, share = strands(34)
    dragon.add('crest', locks(roots, ways, length, length * 0.42, 0.1, 0, 0.28), gilded, traits=(share, fibres(34) * 0.8))

    count = 74
    u = np.sort(dice.uniform(0.0, 0.27, count))
    turn = -np.pi / 2 + dice.uniform(-1.15, 1.15, count)
    roots, out, way = BODY.at(u, turn, -0.03), BODY.out(u, turn), BODY.ahead(u)
    length = 0.34 + 0.16 * dice.random(count) - 0.35 * np.clip(u - 0.16, 0, 1)
    mane = locks(roots, out * 0.75 + way * 0.8 + dice.normal(size=(count, 3)) * 0.12, length, length * 0.19, 0.35, dice.uniform(-0.5, 0.5, count), 0.42)
    which, share = strands(count)
    dragon.add('mane', mane, weed, traits=(share, fibres(count), dice.random(count)[which]))

    count = 16
    spots = np.stack([dice.uniform(-0.16, 0.16, count), dice.uniform(0.12, 0.34, count), dice.uniform(0.16, 0.27, count)], 1)
    spots[:, 2] -= 0.5 * np.abs(spots[:, 0])
    top = locks(spots, np.stack([spots[:, 0] * 2.2, np.full(count, 1.0), dice.uniform(0.25, 0.7, count)], 1), dice.uniform(0.36, 0.52, count), 0.085, 0.3, dice.uniform(-0.4, 0.4, count), 0.45)
    which, share = strands(count)
    dragon.add('forelock', HEAD.moved(top), weed, traits=(share, fibres(count), dice.random(count)[which]))
    beard = pair(locks([(0.03, -0.5, -0.33), (0.07, -0.38, -0.31), (0.1, -0.22, -0.27)], [(0.05, -0.1, -1), (0.2, 0.2, -1), (0.3, 0.45, -1)], (0.26, 0.24, 0.22), 0.045, 0, 0.3, 0.6))
    which, share = strands(6)
    dragon.add('beard', HEAD.moved(beard), mixed('#c98a26', SUN, share))

    claws = pair(locks([(0.28, -0.59, 1.1), (0.33, -0.61, 1.1), (0.38, -0.59, 1.1)], [(-0.25, -1, -0.5), (0, -1, -0.55), (0.25, -1, -0.5)], 0.14, 0.032, 0.5, 0, 0.9))
    dragon.add('claws', claws, lambda place, normal: mixed(GOLD, SUN, ease(-0.62, -0.72, place[:, 1])))
    return dragon
