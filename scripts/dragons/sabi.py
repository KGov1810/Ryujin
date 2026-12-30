import numpy as np

from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, shaped, sheet, shingles, skin, spline, strands, tint, together, unit, voxels

SOOT, HIDE, WORN = '#221f1e', '#4f463f', '#7d6f63'
IRON, STEEL, EDGE = '#343231', '#716d69', '#a19a92'
CRUST, RUST, OCHRE = '#3d2a23', '#6f4a38', '#b46c39'
PATINA = '#5f7a6d'
BARK, HORN, IVORY = '#2a211d', '#6a5847', '#b3a283'
HEAD = Frame((0, -1.4, 1.36), pitch=0.24, size=0.86)

BODY = Tube([
    (0, -1.35, 1.37, 0.12), (0, -1.2, 1.42, 0.145), (0, -1.02, 1.36, 0.155), (0, -0.86, 1.2, 0.175), (0, -0.7, 1.02, 0.225), (0, -0.48, 0.88, 0.29), (0, -0.22, 0.82, 0.325),
    (0, 0.08, 0.83, 0.285), (0, 0.36, 0.83, 0.265), (0, 0.62, 0.78, 0.275), (0.02, 0.88, 0.66, 0.22), (0.13, 1.13, 0.5, 0.17), (0.31, 1.33, 0.36, 0.138),
    (0.44, 1.55, 0.26, 0.11), (0.41, 1.8, 0.21, 0.086), (0.22, 1.98, 0.21, 0.062), (-0.04, 2.03, 0.25, 0.042), (-0.26, 1.95, 0.33, 0.02),
], 260)
RING = 0.125
BODY.radius *= 1 - 0.13 * np.exp(-(((np.linspace(0, 1, 260) - RING) / 0.011) ** 2))
SCALES = shingles(BODY, 0.1, 1.35)
BAND = 0.11
BACK = -np.pi / 2
FORE = ((1, -0.62), (-1, -0.36))
HIND = ((1, 0.56), (-1, 0.82))
OUT = 0.47


def toes(side, y):
    return [np.array((side * (OUT + 0.03 + shift), y - reach, 0.04)) for shift, reach in ((-0.12, 0.17), (-0.01, 0.235), (0.115, 0.19))]


def paw(P, side, y):
    base = (side * (OUT + 0.01), y, 0.09)
    knuckles = [(side * (OUT + 0.02 + shift), y - reach, 0.078) for shift, reach in ((-0.078, 0.08), (0.0, 0.11), (0.078, 0.085))]
    return blend(0.024, ball(P, base, (0.115, 0.13, 0.085)), *(limb(P, base, knob, 0.062, 0.054) for knob in knuckles), *(limb(P, knob, tip, 0.054, 0.036) for knob, tip in zip(knuckles, toes(side, y))), limb(P, base, (side * OUT, y + 0.16, 0.045), 0.05, 0.028))


def joints(kind, side, y):
    if kind == 'fore':
        return (side * 0.25, -0.34, 0.84), (side * 0.47, y + 0.36, 0.54), (side * OUT, y + 0.08, 0.2)
    return (side * 0.22, 0.6, 0.76), (side * 0.48, y - 0.18, 0.5), (side * OUT, y + 0.17, 0.26)


def legs(P):
    parts = []
    for side, y in FORE:
        hip, elbow, wrist = joints('fore', side, y)
        parts.append(blend(0.05, ball(P, hip, (0.17, 0.23, 0.26)), limb(P, hip, elbow, 0.18, 0.135), limb(P, elbow, wrist, 0.145, 0.1), ball(P, (side * 0.48, y + 0.25, 0.42), (0.1, 0.115, 0.14)), limb(P, wrist, (side * OUT, y, 0.1), 0.1, 0.1), paw(P, side, y)))
    for side, y in HIND:
        hip, knee, hock = joints('hind', side, y)
        parts.append(blend(0.05, ball(P, hip, (0.19, 0.27, 0.24)), limb(P, hip, knee, 0.2, 0.14), limb(P, knee, hock, 0.145, 0.095), limb(P, hock, (side * OUT, y + 0.02, 0.1), 0.095, 0.095), paw(P, side, y)))
    return blend(0.035, *parts)


def flesh(P):
    return blend(0.06, BODY.field(P), legs(P))


def bellyof(place):
    along, turn, away = BODY.where(place)
    limbs = ease(0.03, 0.1, away - BODY._read(BODY.radius, along))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    return along, front, ease(0.98, 0.93, front) * (1 - limbs), limbs


def bands(along, front):
    row = along * BODY.length / BAND + 0.45 * front
    return np.floor(row), row - np.floor(row)


def relief(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, _ = SCALES(place)
    step = bands(along, front)[1]
    near, rim = cracks(place * (13, 13, 9), 2)
    return 0.018 * height * (1 - belly) * (1 - limbs) + belly * 0.024 * ease(0, 0.85, step) * ease(1, 0.95, step) + limbs * 0.01 * ease(0.02, 0.2, rim) * ease(0.1, 0.25, place[:, 2])


def hide(place, normal):
    along, front, belly, limbs = bellyof(place)
    height, seed = SCALES(place)
    spots = clouded(place * 2.4, 3)
    color = mixed(SOOT, HIDE, ease(0.0, 0.8, 0.45 + 0.35 * normal[:, 2] + (spots - 0.5) * 0.8))
    color = mixed(color, tint(CRUST), ease(0.5, 0.75, clouded(place * 3.1, 13)) * 0.5)
    color = color * (1 + 0.25 * (seed - 0.5) * (1 - limbs))[:, None]
    color = mixed(color, color * 0.5, ease(0.66, 0.42, height) * (1 - limbs) * 0.8)
    color = mixed(color, tint(WORN), ease(0.8, 0.98, height) * (1 - limbs) * 0.4)
    near, rim = cracks(place * (13, 13, 9), 2)
    color = mixed(color, color * 0.55, ease(0.12, 0.02, rim) * limbs * 0.7)
    color = mixed(color, tint(WORN), ease(0.25, 0.5, rim) * limbs * 0.3)
    color = mixed(color, tint(SOOT), ease(0.34, 0.08, place[:, 2]) * limbs * 0.5)
    row, step = bands(along, front)
    under = mixed('#53382b', '#946a4e', 0.2 + 0.5 * step + 0.7 * (spots - 0.5))
    under = mixed(under, under * 0.4, ease(0.14, 0.02, step) * 0.85)
    return mixed(color, under, belly)


def slabs(dice, roots, ways, tops, lengths, widths, point=0.45, bend=0.0, sweep=0.0, chips=2, thick=0.045, high=9, wide=9):
    roots, ways, tops = (np.asarray(v, float) for v in (roots, ways, tops))
    count = len(roots)
    lengths, widths, bend, sweep, point = (np.broadcast_to(np.asarray(v, float), (count,)) for v in (lengths, widths, bend, sweep, point))
    t, x = np.linspace(0, 1, high)[:, None], np.linspace(-1, 1, wide)
    made = []
    for root, way, top, long, half, arch, hook, sharp in zip(roots, unit(ways), tops, lengths, widths, bend, sweep, point):
        side = unit(np.cross(way, top))
        up = np.cross(side, way)
        reach = 1 - sharp * np.abs(x) ** 1.15
        for _ in range(chips):
            reach = reach - dice.uniform(0.05, 0.16) * np.clip(1 - np.abs(x - dice.uniform(-0.95, 0.95)) / 0.24, 0, 1)
        broad = (0.72 + 0.28 * ease(0, 0.35, t)) * (1 - 0.35 * sharp * ease(0.4, 1, t)) * (1 + 0.05 * dice.uniform(-1, 1, (high, 1)) * (t > 0.2))
        far = t * reach
        ridge = 0.12 * half * (1 - np.abs(x)) * (1 - 0.5 * t) - arch * half * x**2
        made.append(sheet(root + way * (far * long)[..., None] + side * (broad * x * half + hook * long * far**2)[..., None] + up * ridge[..., None], thick))
    one = high * wide
    which = np.arange(count).repeat(one * 2)
    return together(*made), (np.tile(t.ravel().repeat(wide), count * 2), np.tile(x, count * 2 * high), dice.random(count)[which], lengths[which], np.tile(np.repeat([0.0, 1.0], one), count))


def iron(bright=0.0, rusty=0.0):
    def paint(place, normal, along, across, shade, long, above):
        side = np.abs(across)
        spots, fine = clouded(place * 4.2, 3), clouded(place * 15, 9)
        grain = fuzz(np.stack([across * 7 + shade * 31, along * 1.6, shade * 40], 1), 8)
        color = mixed(IRON, STEEL, bright + 0.1 + 0.5 * along + 0.7 * (spots - 0.5) + 0.4 * (shade - 0.5) + 0.35 * (grain - 0.5))
        hollow = 0.62 * (1 - along) + 0.75 * (spots - 0.5) + 0.3 * (fine - 0.5) + 0.35 * (shade - 0.5) + rusty
        color = mixed(color, mixed(CRUST, RUST, 0.2 + 0.9 * fine), ease(0.22, 0.42, hollow) * 0.9)
        flake = 0.55 * (1 - along) + 0.3 * side + 0.5 * (clouded(place * 6, 21) - 0.5) + 0.5 * (grain - 0.5) + 0.7 * (shade - 0.5) + rusty
        color = mixed(color, mixed(RUST, OCHRE, 0.2 + 1.0 * fine), ease(0.46, 0.88, flake) * 0.9)
        scratch = np.abs(clouded(np.stack([across * 3 + shade * 31, along * 1.3 + shade * 17, shade * 40], 1), 14) - 0.5)
        color = mixed(color, tint(EDGE), ease(0.014, 0.004, scratch) * ease(0.25, 0.45, along) * 0.45)
        color = mixed(color, tint(PATINA), ease(0.64, 0.74, clouded(place * 5, 33)) * ease(0.75, 0.4, along) * 0.45)
        color = mixed(color, color * 0.45, ease(0.32, 0.04, along) * 0.75)
        rim = np.maximum(side, along * 0.94)
        color = mixed(color, tint(EDGE), ease(0.86, 0.97, rim) * ease(0.15, 0.4, along) * (0.4 + 0.55 * ease(0.4, 0.6, fuzz(place * 9, 29))))
        below = mixed(CRUST, RUST, 0.6 * fine)
        return mixed(below, color, above)
    return paint


def armour(dice):
    roots, ways, tops, longs, wides, bends = [], [], [], [], [], []
    u, row = 0.018, 0
    while u < 0.95:
        r = BODY._read(BODY.radius, np.array([u]))[0]
        gap = max(0.62 * r, 0.062)
        if u < 0.09 or u > RING + 0.012:
            turns = (0,) if r < 0.07 and row % 2 else (-0.5, 0.5) if r < 0.09 else (-1.12, -0.36, 0.36, 1.12) if row % 2 else (-0.75, 0, 0.75)
            for turn in turns:
                at = u + dice.uniform(-0.08, 0.08) * gap / BODY.length
                angle = BACK + turn + dice.uniform(-0.05, 0.05)
                out = BODY.out(at, angle)[0]
                roots.append(BODY.at(at, angle, 0.0)[0] + out * (0.0 if row % 2 else 0.012))
                ways.append(BODY.ahead(np.array([at]))[0] + out * dice.uniform(0.24, 0.36))
                tops.append(out)
                longs.append(gap * 1.95 * dice.uniform(0.92, 1.12))
                wides.append(r * (0.47 if len(turns) > 2 else 0.6))
                bends.append(0.3)
        u += gap / BODY.length
        row += 1
    return slabs(dice, roots, ways, tops, longs, wides, 0.38, bends)


def crest(dice):
    roots, ways, tops, longs, wides, hooks = [], [], [], [], [], []
    for side, first in ((1, 0.15), (-1, 0.172)):
        u = first
        while u < 0.93:
            size = np.interp(u, (0.15, 0.24, 0.33, 0.45, 0.6, 0.8, 0.93), (0.28, 0.52, 0.72, 0.62, 0.42, 0.26, 0.15)) * dice.uniform(0.85, 1.12)
            angle = BACK + side * 0.42
            out, ahead = BODY.out(u, BACK + side * 0.78)[0], BODY.ahead(np.array([u]))[0]
            way = unit(out * 0.85 + ahead * 0.62)
            roots.append(BODY.at(u, angle, -0.04)[0])
            ways.append(way)
            tops.append(np.cross(ahead, out) * -1)
            longs.append(size)
            wides.append(size * 0.34)
            hooks.append(0.2)
            u += 0.5 * size / BODY.length + 0.009
    for u, turn, size in ((0.93, 0.9, 0.27), (0.93, -0.9, 0.24), (0.955, 0.0, 0.42), (0.95, 2.1, 0.22), (0.95, -2.1, 0.25)):
        out, ahead = BODY.out(u, BACK + turn)[0], BODY.ahead(np.array([u]))[0]
        roots.append(BODY.at(u, BACK + turn, -0.02)[0])
        ways.append(ahead + out * 0.42)
        tops.append(out)
        longs.append(size)
        wides.append(0.06)
        hooks.append(0.05)
    return slabs(dice, roots, ways, tops, longs, wides, 0.68, 0.0, hooks, 3, 0.055, 11, 9)


def greaves(dice):
    roots, ways, tops, longs, wides = [], [], [], [], []
    for kind, feet in (('fore', FORE), ('hind', HIND)):
        for side, y in feet:
            hip, elbow, wrist = (np.array(v) for v in joints(kind, side, y))
            face = unit(np.array((side, -0.45 if kind == 'fore' else -0.2, 0.25)))
            for a, b, shares, thick, half in ((hip + (0, 0.02, 0.1), elbow, (-0.1, 0.28, 0.62), (0.17, 0.165), 0.15), (elbow, wrist, (0.05, 0.42), (0.145, 0.12), 0.11)):
                way = unit(b - a)
                out = unit(face - way * (face @ way))
                for share in shares:
                    roots.append(a + (b - a) * share + out * np.interp(share, (0, 1), thick))
                    ways.append(way + out * (0.08 if share < 0 else 0.22))
                    tops.append(out)
                    longs.append(np.linalg.norm(b - a) * (0.62 if half > 0.1 else 0.66))
                    wides.append(half * (1.12 - 0.3 * share))
    return slabs(dice, roots, ways, tops, longs, wides, 0.42, 0.42)


def mask(dice):
    rows = [((0, -0.555, 0.008), (0, 1, 0.52), (0, -0.4, 1), 0.15, 0.046), ((0, -0.42, 0.032), (0, 1, 0.3), (0, -0.2, 1), 0.13, 0.046), ((0, -0.32, 0.05), (0, 1, 0.42), (0, -0.2, 1), 0.15, 0.056), ((0, -0.21, 0.078), (0, 1, 0.42), (0, -0.2, 1), 0.17, 0.068), ((0, -0.08, 0.105), (0, 1, 0.34), (0, -0.2, 1), 0.2, 0.085), ((0, 0.07, 0.115), (0, 1, 0.24), (0, 0, 1), 0.22, 0.09)]
    for side in (1, -1):
        rows += [((side * x, y, z), (side * a, b, c), (side * d, e, f), long, half) for (x, y, z), (a, b, c), (d, e, f), long, half in (
            ((0.115, -0.13, 0.125), (0.4, 1, 0.5), (0.4, -0.3, 1), 0.2, 0.052), ((0.14, -0.02, -0.02), (0.5, 1, 0.05), (1, -0.2, 0.3), 0.19, 0.06), ((0.155, 0.08, -0.085), (0.42, 1, -0.25), (1, -0.2, -0.1), 0.2, 0.06), ((0.09, 0.03, 0.105), (0.3, 1, 0.25), (0.5, 0, 1), 0.2, 0.065))]
    return slabs(dice, *zip(*rows), 0.5, 0.35, 0.0, 1, 0.032)


def lips(y):
    return -0.05 + 0.01 * np.sin((y + 0.16) * 17) - 0.05 * ease(-0.3, 0.05, y)


def skull(P):
    Q = np.stack([np.abs(P[0]), P[1], P[2]])
    F = Q * np.array([1, 1, 1.45], P.dtype)[:, None]
    head = blend(0.05,
        ball(Q, (0, 0.06, 0.02), (0.165, 0.25, 0.115)),
        limb(F, (0, -0.06, 0.0), (0, -0.48, -0.03), 0.135, 0.082),
        ball(Q, (0, -0.52, -0.016), (0.084, 0.085, 0.046)),
        ball(Q, (0.115, 0.08, -0.06), (0.078, 0.17, 0.085)))
    jaw = blend(0.03, limb(Q, (0.115, 0.1, -0.12), (0.05, -0.45, -0.112), 0.062, 0.04), limb(Q, (0, 0.06, -0.13), (0, -0.47, -0.112), 0.08, 0.044))
    head = blend(0.012, head, jaw)
    head = blend(0.02, head,
        limb(Q, (0.045, -0.42, 0.03), (0.075, -0.27, 0.06), 0.016, 0.022), limb(Q, (0.075, -0.27, 0.06), (0.17, -0.09, 0.115), 0.028, 0.044), limb(Q, (0.165, -0.08, 0.115), (0.215, 0.13, 0.15), 0.036, 0.008),
        limb(Q, (0.075, -0.38, -0.035), (0.165, 0.0, -0.035), 0.018, 0.034), limb(Q, (0.165, 0.0, -0.035), (0.235, 0.22, -0.02), 0.036, 0.008),
        limb(Q, (0.12, 0.12, -0.12), (0.17, 0.3, -0.16), 0.042, 0.008),
        ball(Q, (0.046, -0.545, 0.018), (0.028, 0.05, 0.022)),
        limb(Q, (0.03, -0.45, -0.13), (0.045, -0.36, -0.215), 0.024, 0.006), limb(Q, (0.065, -0.27, -0.145), (0.09, -0.16, -0.225), 0.026, 0.006), limb(Q, (0.1, -0.08, -0.15), (0.135, 0.06, -0.235), 0.03, 0.006))
    head = carve(0.014, head, ball(Q, (0.165, -0.165, 0.045), (0.05, 0.08, 0.03)))
    head = carve(0.008, head, ball(Q, (0.066, -0.575, 0.012), (0.012, 0.03, 0.008)))
    return carve(0.007, head, np.maximum(np.abs(Q[2] - lips(Q[1])) - 0.004, np.maximum(Q[1] - 0.0, 0.052 - np.hypot(Q[0], np.minimum(Q[1] + 0.5, 0)))))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots, fine = clouded(place * 6, 9), clouded(place * 18, 5)
    near, rim = cracks(place * (17, 12, 17), 4)
    color = mixed(SOOT, HIDE, 0.45 + 0.4 * normal[:, 2] + 0.8 * (spots - 0.5))
    metal = mixed(IRON, STEEL, 0.35 + 0.9 * (spots - 0.4) + 0.3 * normal[:, 2])
    color = mixed(color, metal, ease(-0.045, 0.02, z + 0.05 * (spots - 0.5)))
    color = mixed(color, mixed(CRUST, RUST, 0.2 + 0.9 * fine), ease(0.52, 0.66, clouded(place * 5, 41)) * 0.7)
    color = mixed(color, mixed(RUST, OCHRE, fine), ease(0.58, 0.72, clouded(place * 4, 47) + 0.2 * (fine - 0.5)) * 0.55)
    color = mixed(color, tint('#8a674e'), ease(-0.1, -0.15, z + 0.03 * (spots - 0.5)) * 0.6)
    color = mixed(color, color * 0.55, ease(0.1, 0.02, rim) * 0.6)
    color = mixed(color, tint(WORN), ease(0.3, 0.55, rim) * 0.25)
    socket = ease(1.8, 1.05, np.sqrt(((x - 0.165) / 0.06) ** 2 + ((y + 0.165) / 0.1) ** 2 + ((z - 0.045) / 0.04) ** 2))
    color = mixed(color, tint('#0b0808'), socket * 0.88)
    color = mixed(color, tint('#0d0908'), ease(0.014, 0.006, np.abs(z - lips(y))) * ease(0.04, -0.02, y) * 0.9)
    return mixed(color, tint('#0b0808'), ease(1.4, 0.9, np.sqrt(((x - 0.066) / 0.012) ** 2 + ((y + 0.575) / 0.03) ** 2 + ((z - 0.012) / 0.008) ** 2)))


def gaze(place, normal):
    y, z = (place[:, 1] + 0.165) / 0.055, (place[:, 2] - 0.045) / 0.024
    color = mixed('#c99a4e', '#6b3f1f', ease(0.2, 0.95, np.hypot(y, z)))
    return mixed(color, tint('#0a0706'), np.maximum(ease(1.0, 0.8, np.hypot(y * 4.4, z * 0.9)), ease(0.8, 1.0, np.hypot(y, z))))


def prong(place, normal):
    y = place[:, 1]
    ring = np.abs((y * 19 + 0.6 * fuzz(place * 14, 2)) % 1 - 0.5) * 2
    line = fuzz(place * (60, 9, 60), 5)
    color = mixed(mixed(BARK, HORN, ease(0.1, 0.42, y + 0.1 * (line - 0.5))), tint(IVORY), ease(0.45, 0.85, y + 0.1 * (line - 0.5)) * 0.7)
    color = mixed(color, color * 0.65, ease(0.45, 0.25, line) * 0.5)
    return mixed(color, color * 0.5, ease(0.65, 0.95, ring) * ease(0.7, 0.4, y) * 0.7)


def claw(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    return mixed(mixed(BARK, HORN, ease(0.1, 0.7, share + 0.3 * (line - 0.5))), tint(IVORY), ease(0.6, 1.0, share) * 0.4)


def forged(place, normal):
    spots, fine = clouded(place * 6, 72), clouded(place * 20, 75)
    color = mixed(IRON, STEEL, 0.5 + 0.35 * normal[:, 2] + 0.7 * (spots - 0.5))
    color = mixed(color, mixed(RUST, OCHRE, fine), ease(0.48, 0.58, 0.8 * spots + 0.2 * fine) * 0.85)
    return mixed(color, tint(PATINA), ease(0.62, 0.72, clouded(place * 7, 33)) * 0.5)


def swept(rings, closed):
    count, sides = rings.shape[:2]
    k, r = np.arange(sides), np.arange(count if closed else count - 1)
    after = (k + 1) % sides
    faces = np.concatenate([np.stack([i * sides + k, i * sides + after, (i + 1) % count * sides + after, (i + 1) % count * sides + k], 1) for i in r])
    if not closed:
        low, high = np.arange(1, sides - 1), (count - 1) * sides
        faces = np.concatenate([faces, np.stack([low * 0, low + 1, low, low], 1), np.stack([low * 0, low, low + 1, low + 1], 1) + high])
    return shaped('swept', rings.reshape(-1, 3), faces)


def link(middle, way, up, long=0.08, wide=0.05, wire=0.0195, open=0.0):
    t = np.linspace(open, TAU - open, 25)[:-1] if not open else np.linspace(open, TAU - open, 24)
    line = np.asarray(middle) + way * (np.sign(np.cos(t)) * np.abs(np.cos(t)) ** 0.8 * long)[:, None] + up * (np.sin(t) * wide)[:, None]
    ahead = unit(np.roll(line, -1, 0) - np.roll(line, 1, 0)) if not open else unit(np.gradient(line, axis=0))
    flank = np.cross(way, up)
    turn = np.arange(10) * TAU / 10
    return swept(line[:, None] + wire * (flank * np.cos(turn)[None, :, None] + np.cross(ahead, flank)[:, None] * np.sin(turn)[None, :, None]), not open)


def shackle():
    turn = np.linspace(0, TAU, 49)[:-1]
    section = [(-0.0095, -0.03), (-0.011, 0.03), (-0.008, 0.045), (0.008, 0.045), (0.011, 0.03), (0.0095, -0.03)]
    rings = np.stack([BODY.at(np.full(48, RING + 0.0014 * np.sin(turn * 3) + du), turn, lift + 0.02) for du, lift in section], 1)
    parts = [swept(rings, True)]
    at, out = BODY.at(RING, np.pi / 2 + 0.3, 0.075)[0], BODY.out(RING, np.pi / 2 + 0.3)[0]
    across = unit(np.cross(out, BODY.ahead(np.array([RING]))[0]))
    spot, way = at.copy(), unit(out * 0.6 + np.array((0, 0, -0.6)))
    for k in range(5):
        lean = unit(way + np.array((0.05 * (-1) ** k, 0.04 * k, 0)))
        flat = unit(np.cross(lean, across))
        parts.append(link(spot, lean, across if k % 2 else flat, open=0.55 if k == 4 else 0.0))
        way = unit(way * 0.4 + np.array((0, 0, -1)))
        spot = spot + way * 0.119
    return together(*parts)


def build():
    dice = np.random.default_rng(23)
    dragon = Sculpt()
    local = lambda paint: lambda place, normal: paint(HEAD.local(place), normal @ HEAD.turn)
    dragon.add('body', voxels(flesh, (-0.75, -1.45, -0.02), (0.75, 2.25, 1.55), 0.0125), hide, relief, wear=0.45)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.3, -0.68, -0.26), (0.3, 0.4, 0.26), 0.0085)), local(face), wear=0.5)
    eye = pair(voxels(lambda P: ball(P, (0.136, -0.165, 0.045), (0.044, 0.06, 0.024)), (0.06, -0.27, -0.03), (0.22, -0.05, 0.11), 0.005))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)

    spots = [(0.064, -0.49, -0.04, -1, 0.078), (0.056, -0.42, -0.085, 1, 0.055), (0.08, -0.33, -0.045, -1, 0.045)]
    roots = [(side * x, y, z) for side in (1, -1) for x, y, z, _, _ in spots]
    ways = [(side * 0.12, 0.05, up) for side in (1, -1) for *_, up, _ in spots]
    fangs = locks(roots, ways, [s[4] for s in spots] * 2, 0.0135, 0, flat=1)
    dragon.add('fangs', HEAD.moved(fangs), lambda place, normal, share: mixed(HORN, '#ad9d80', ease(0.1, 0.6, share)), None, (strands(6)[1],), 0.3)

    whole = [(0.1, 0.1, 0.085, 0.05), (0.165, 0.28, 0.15, 0.047), (0.225, 0.47, 0.155, 0.036), (0.25, 0.67, 0.165, 0.022), (0.235, 0.84, 0.215, 0.005)]
    low = [(0.15, 0.12, 0.0, 0.034), (0.225, 0.28, 0.0, 0.028), (0.275, 0.42, 0.03, 0.017), (0.29, 0.53, 0.085, 0.004)]
    snapped = [(-0.1, 0.1, 0.085, 0.05), (-0.165, 0.28, 0.15, 0.047), (-0.205, 0.41, 0.163, 0.041), (-0.212, 0.43, 0.17, 0.02)]
    dragon.add('horns', HEAD.moved(together(skin(Tube(whole, 40), 12), skin(Tube(snapped, 30), 12), pair(skin(Tube(low, 30), 10)))), local(prong))

    mesh, traits = mask(dice)
    dragon.add('mask', HEAD.moved(mesh), iron(0.15, 0.04), None, traits, 0.45)
    mesh, traits = armour(dice)
    dragon.add('armour', mesh, iron(), None, traits, 0.45)
    mesh, traits = crest(dice)
    traits = (*traits[:4], np.ones_like(traits[4]))
    dragon.add('crest', mesh, iron(0.05, 0.08), None, traits, 0.45)
    mesh, traits = greaves(dice)
    dragon.add('greaves', mesh, iron(-0.05), None, traits, 0.45)
    dragon.add('chain', shackle(), forged, wear=0.4)

    tips = np.array([tip for side, y in FORE + HIND for tip in toes(side, y)])
    dragon.add('claws', locks(tips + (0, 0.015, 0.008), np.tile((0, -1, 0.12), (12, 1)), 0.155, 0.031, 0.35, 0, 0.95), claw, None, (strands(12)[1], fibres(12)), 0.4)
    return dragon
