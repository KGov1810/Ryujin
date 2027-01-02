import numpy as np

from kiba import blades, combed, crossed
from kit import TAU, Frame, Sculpt, Tube, ball, blend, carve, clouded, cracks, ease, fibres, fuzz, limb, locks, mixed, pair, sheet, skin, spline, strands, tint, together, twin, unit, voxels

PITCH, INK, INDIGO, VIOLET, SHEEN, FROST = '#07070f', '#100f24', '#1d1c40', '#37315f', '#6f68a6', '#b0a8d6'
SHADE, MAUVE, ASH = '#2e2738', '#73667f', '#b3a6b4'
BARK, HORN, IVORY = '#241d2b', '#75687a', '#d9cfcd'
GARNET, EMBER, CORAL, FLAME = '#a81e12', '#cf2815', '#f53a1e', '#ff5026'
SHADOW, SILK, SHINE = '#565070', '#958eac', '#c8c2d8'
BACK = -np.pi / 2
HEAD = Frame((0, -1.1, 1.47), pitch=0.3, size=1.1)
BODY = Tube([
    (0, -1.05, 1.48, 0.115), (0, -0.9, 1.55, 0.145), (0, -0.74, 1.53, 0.158), (0, -0.62, 1.4, 0.17), (0, -0.57, 1.21, 0.2), (0, -0.54, 1.0, 0.25), (0, -0.4, 0.81, 0.31), (0, -0.13, 0.74, 0.335),
    (0, 0.14, 0.78, 0.285), (0, 0.35, 0.86, 0.2), (0, 0.49, 0.92, 0.175), (0, 0.64, 0.99, 0.28), (0, 0.82, 1.05, 0.385), (0, 1.03, 1.08, 0.415), (0, 1.23, 1.06, 0.335), (0, 1.38, 1.02, 0.225), (0, 1.52, 0.97, 0.16),
    (0.05, 1.68, 0.97, 0.13), (0.16, 1.8, 1.08, 0.112), (0.23, 1.79, 1.28, 0.094), (0.17, 1.7, 1.47, 0.074), (0.04, 1.67, 1.62, 0.055), (-0.06, 1.72, 1.76, 0.03),
], 300)
PACES = np.append(0, np.cumsum(np.linalg.norm(np.diff(BODY.middle, axis=0), axis=1)))
LEGS = [[np.array(joint) for joint in joints] for joints in (
    ((0.2, -0.42, 0.84), (0.58, -0.67, 1.13), (0.73, -0.93, 0.44), (0.79, -1.05, 0.08)), ((0.24, -0.22, 0.82), (0.77, -0.29, 1.2), (1.07, -0.37, 0.44), (1.17, -0.4, 0.08)),
    ((0.24, 0.02, 0.82), (0.79, 0.17, 1.2), (1.09, 0.28, 0.44), (1.19, 0.32, 0.08)), ((0.2, 0.22, 0.84), (0.66, 0.63, 1.13), (0.9, 0.91, 0.44), (0.99, 1.01, 0.08)))]


def level(v):
    return unit(v * (1, 1, 0))


def thigh(hip, knee, ankle, sole):
    way = knee - hip
    return Tube([(*(hip + way * share + (0, 0, rise)), r) for share, rise, r in ((-0.1, -0.02, 0.15), (0.22, 0.025, 0.168), (0.5, 0.04, 0.152), (0.78, 0.015, 0.1), (1.0, 0, 0.084))], 50)


def shin(hip, knee, ankle, sole):
    way, out = ankle - knee, level(ankle)
    return Tube([(*(knee + way * share + out * push), r) for share, push, r in ((0, 0, 0.088), (0.16, 0.022, 0.1), (0.36, 0.03, 0.108), (0.66, 0.014, 0.082), (0.94, 0, 0.062))] + [(*((ankle + sole) / 2), 0.06), (*sole, 0.07)], 60)


THIGHS, SHINS = [thigh(*leg) for leg in LEGS], [shin(*leg) for leg in LEGS]
SCALES = combed(BODY, 0.13, 1.15)
KNEES = [Tube([(*(knee + (hip - knee) * 0.5 + (0, 0, 0.035)), 0.14), (*(knee + (hip - knee) * 0.22), 0.1), (*(knee + level(knee) * 0.015), 0.09), (*(knee + (ankle - knee) * 0.2 + level(ankle) * 0.022), 0.1), (*(knee + (ankle - knee) * 0.42 + level(ankle) * 0.03), 0.105)], 40) for hip, knee, ankle, _ in LEGS]
SKINS = [combed(tube, 0.105, 1.15) for tube in THIGHS + SHINS]
TERGITE, PLATE = 0.17, 0.115


def toes(leg):
    way = level(leg[3] - leg[2])
    side = np.array((-way[1], way[0], 0))
    knob = [(leg[3] * (1, 1, 0) + (0, 0, 0.075) + way * ahead + side * across) for ahead, across in ((0.035, -0.046), (0.065, 0.0), (0.035, 0.046))]
    tips = [(leg[3] * (1, 1, 0) + (0, 0, 0.034) + way * ahead + side * across) for ahead, across in ((0.1, -0.064), (0.14, 0.0), (0.1, 0.064))]
    return list(zip(knob, tips, [unit(way + side * across) for across in (-0.2, 0.0, 0.2)]))


def leg(P, joints, upper, lower):
    hip, knee, ankle, sole = joints
    way, fall, out = knee - hip, ankle - knee, level(ankle)
    return blend(0.014,
        blend(0.05, ball(P, hip + (0, 0, -0.02), (0.19, 0.17, 0.2)), upper.field(P)),
        limb(P, hip + way * 0.12 - (0, 0, 0.1), hip + way * 0.66 - (0, 0, 0.085), 0.115, 0.06),
        ball(P, knee, 0.1), lower.field(P),
        limb(P, knee + fall * 0.16 - out * 0.035, knee + fall * 0.5 - out * 0.03, 0.082, 0.05),
        ball(P, ankle, 0.076), ball(P, sole + (0, 0, 0.0), (0.07, 0.07, 0.068)),
        *(blend(0.01, limb(P, sole, knob, 0.045, 0.036), ball(P, knob, 0.036), limb(P, knob, tip, 0.034, 0.03)) for knob, tip, _ in toes(joints)))


def legs(P):
    Q = twin(P)
    return blend(0.03, *(leg(Q, *parts) for parts in zip(LEGS, THIGHS, SHINS)))


def flesh(P):
    return blend(0.045, BODY.field(P), legs(P))


def sink(place):
    return flesh(place.T.astype('f')).astype(float)


def motif(place):
    x, v = np.abs(place[:, 0]), place[:, 1] - 0.97
    outer = (1 - np.hypot(x / 0.31, v / 0.37)) * 0.31
    inner = (np.hypot(x / 0.2, (v + 0.125) / 0.285) - 1) * 0.2
    fangs = np.minimum.reduce([outer, inner, x - 0.022 - 0.35 * np.clip(v - 0.2, 0, 1)])
    return np.maximum(fangs, (0.098 * np.clip(1 - ((v + 0.085) / 0.185) ** 2, -1, 1) - x) * 0.85)


def read(place):
    P = place.T.astype('f')
    along, turn, _ = BODY.where(place)
    limbs = ease(0.006, -0.006, legs(P) - BODY.field(P))
    front = np.abs((turn - np.pi / 2 + np.pi) % TAU - np.pi)
    wide = np.interp(along, (0, 0.14, 0.26, 0.36, 0.45, 0.58, 0.72, 1), (1.05, 0.95, 0.85, 0.8, 0.85, 0.78, 0.9, 0.75))
    belly = ease(wide + 0.025, wide - 0.025, front) * (1 - limbs)
    arc = np.interp(along * 299, np.arange(300), PACES)
    high = np.pi - front
    step = (arc / TERGITE + 0.55 * high) % 1
    dome = np.minimum.reduce([(along - 0.478) * 9, (0.712 - along - 0.012 * np.cos(turn * 4)) * 9, 1.72 + 0.09 * np.abs(step - 0.5) - high]) * (place[:, 1] > 0.3)
    return along, high, belly, limbs, arc, step, dome


def grips(place):
    reach = np.stack([(lambda found, tube: found[2] - tube._read(tube.radius, found[0]))(tube.where(place), tube) for tube in THIGHS + SHINS]).argmin(0)
    coat = np.zeros((3, len(place)))
    for k, scales in enumerate(SKINS):
        mine = reach == k
        if mine.any():
            coat[:, mine] = scales(place[mine])[:3]
    return coat


def coated(place, limbs):
    coat = np.array(SCALES(place)[:3])
    on = limbs > 0.5
    if on.any():
        coat[:, on] = grips(twin(place[on].T).T)
    return coat


def rows(arc):
    return np.floor(arc / PLATE), arc / PLATE % 1


def ribbed(high, dome, step):
    return ease(0.0, 0.05, dome) * ease(0.85, 1.25, high) * ease(0, 0.85, step) * ease(1, 0.93, step)


def relief(place, normal):
    along, high, belly, limbs, arc, step, dome = read(place)
    height, _, rim = coated(place, limbs)
    step_under = rows(arc + 0.05 * np.abs(place[:, 0]))[1]
    shell = ease(-0.01, 0.03, dome) * (1 - limbs)
    fine = ease(0.1, 0.2, place[:, 2])
    mark = ease(-0.006, 0.004, motif(place)) * (normal[:, 2] > 0) * shell
    return (1 - belly) * (1 - shell) * (1 - 0.35 * limbs) * (0.01 * height + 0.006 * ease(0, 0.25, rim)) * fine + belly * 0.021 * ease(0, 0.8, step_under) * ease(1, 0.86, step_under) + shell * (0.024 + 0.014 * ribbed(high, dome, step)) + 0.014 * mark


def satin(share, spots):
    color = mixed(PITCH, INK, ease(0.0, 0.3, share))
    color = mixed(color, tint(INDIGO), ease(0.22, 0.62, share))
    return mixed(color, tint(VIOLET), ease(0.6, 1.0, share + 0.25 * (spots - 0.5)) * 0.85)


def ember(place, edge):
    color = mixed(GARNET, EMBER, ease(0.0, 0.024, edge))
    color = mixed(color, tint(CORAL), ease(0.014, 0.05, edge))
    return mixed(color, tint(FLAME), ease(0.04, 0.09, edge + 0.02 * (clouded(place * 7, 3) - 0.5)))


def hide(place, normal):
    along, high, belly, limbs, arc, step, dome = read(place)
    height, seed, rim = coated(place, limbs)
    spots = clouded(place * 2.2, 3)
    up = 0.5 + 0.5 * normal[:, 2]
    lean = np.interp(place[:, 2], (0.05, 0.3, 0.7, 1.15), (0.12, 0.2, 0.34, 0.6))
    share = (0.12 + 0.66 * ease(2.1, 0.3, high)) * (1 - limbs) + (0.6 * lean + 0.26 * up) * limbs + 0.16 * (spots - 0.5)
    color = satin(share, spots) * (1 + 0.2 * (seed - 0.5))[:, None]
    shown = ease(0.1, 0.2, place[:, 2])
    color = mixed(color, color * (0.62 + 0.55 * np.clip(height, 0, 1))[:, None], shown)
    color = mixed(color, tint(PITCH), ease(0.17, 0.05, rim) * shown * 0.8)
    color = mixed(color, tint(SHEEN), ease(0.16, 0.24, rim) * ease(0.5, 0.3, rim) * ease(0.3, 0.9, height) * shown * (0.22 + 0.3 * ease(0.1, 0.6, share)))
    shell = ease(-0.004, 0.012, dome) * (1 - limbs)
    gloss = satin(0.16 + 0.6 * ease(1.75, 0.15, high) + 0.25 * (spots - 0.5), spots)
    band = np.abs(high - 0.98 - 0.2 * (spots - 0.5))
    gloss = mixed(gloss, tint(SHEEN), ease(0.3, 0.0, band) * 0.55)
    rib = ease(0.85, 1.25, high)
    gloss = mixed(gloss, gloss * 0.4, np.maximum(ease(0.14, 0.02, step), ease(0.97, 1, step)) * rib * 0.85)
    gloss = mixed(gloss, tint(SHEEN), ease(0.66, 0.84, step) * ease(0.97, 0.9, step) * rib * 0.5)
    gloss = mixed(gloss, tint(FROST), ease(0.02, 0.05, dome) * ease(0.14, 0.08, dome) * 0.55)
    color = mixed(color, gloss, shell)
    mark = motif(place)
    on = shell * (normal[:, 2] > 0.05)
    color = mixed(color, tint(PITCH), ease(-0.03, -0.014, mark) * on * 0.92)
    color = mixed(color, ember(place, mark), ease(-0.002, 0.004, mark) * on)
    step_under = rows(arc + 0.05 * np.abs(place[:, 0]))[1]
    under = mixed(mixed(SHADE, MAUVE, ease(0.05, 0.75, step_under + 0.4 * (spots - 0.5))), tint(ASH), ease(0.7, 0.86, step_under) * ease(0.98, 0.9, step_under) * 0.55)
    under = mixed(under, tint(PITCH), np.maximum(ease(0.16, 0.03, step_under), ease(0.96, 1, step_under)) * 0.85)
    under = mixed(under, tint(INK), ease(0.14, 0.42, along) * 0.25)
    return mixed(color, under, belly)


def scute(tube, start, stop, spread, lift, toward, point=0.4, keel=0.02, high=10, wide=13, thorn=0):
    t, s = np.linspace(0, 1, high)[:, None], np.linspace(-1, 1, wide)
    side = np.abs(s)
    u = (start + (stop - start) * (0.3 * side**2 * (1 - t) + t * (1 - point * side**1.3))).ravel()
    middle = np.arctan2(tube._read(tube.up, u) @ toward, tube._read(tube.side, u) @ toward)
    turn = middle + (s * spread * (0.72 + 0.28 * ease(0, 0.5, t))).ravel()
    out, place = tube.out(u, turn), tube.at(u, turn)
    wanted = (-0.034 + 0.05 * ease(0, 0.3, t) + lift * ease(0, 0.9, t) * (1 - 0.45 * side**3) + keel * (1 - side) ** 1.5 * ease(0, 0.4, t)).ravel()
    for _ in range(6):
        place = place + out * np.clip(wanted - sink(place), -0.05, 0.05)[:, None]
    barb = (np.clip(1 - side / 0.36, 0, 1) * np.clip(1 - np.abs(t - 4 / 9) / 0.28, 0, 1)).ravel() ** 1.25 if thorn else np.zeros(high * wide)
    place = place + unit(toward) * thorn * barb[:, None]
    return sheet(place.reshape(high, wide, 3), 0.034), np.tile(barb, 2), np.tile(t.repeat(wide, 1).ravel(), 2), np.tile(s, high * 2)


def armour():
    made = []
    for joints, upper, middle, lower in zip(LEGS, THIGHS, KNEES, SHINS):
        out = level(joints[2])
        made += [scute(middle, 0.2, 0.86, 1.35, 0.045, unit(level(joints[1]) + (0, 0, 0.8)), 0.45, 0.03, 19, 25, 0.22)]
        made += [scute(upper, a, b, wide, lift, unit(out * 0.1 + (0, 0, 1)), 0.45, 0.018) for a, b, wide, lift in ((0.32, 0.74, 1.0, 0.034),)]
        made += [scute(lower, a, b, wide, lift, unit(out + (0, 0, 0.2)), 0.45, 0.024) for a, b, wide, lift in ((0.12, 0.5, 1.25, 0.032), (0.4, 0.66, 1.2, 0.03), (0.56, 0.8, 1.15, 0.028), (0.72, 0.95, 1.1, 0.024))]
    meshes, barb, share, across = zip(*made)
    sizes = [len(one) for one in share]
    traits = np.concatenate(barb), np.concatenate(share), np.concatenate(across), (np.arange(len(made)) * 0.618 % 1).repeat(sizes)
    return pair(together(*meshes)), tuple(np.tile(trait, 2) for trait in traits)


def carapace(place, normal, barb, share, across, shade):
    side = np.abs(across)
    spots = clouded(place * 3.4, 7)
    tall = np.interp(place[:, 2], (0.3, 0.7, 1.15), (0.0, 0.1, 0.22))
    color = satin(0.2 + 0.38 * share + tall + 0.35 * (spots - 0.5) + 0.1 * (shade - 0.5), spots)
    color = mixed(color, tint(SHEEN), ease(0.3, 0.02, np.abs(side - 0.34)) * ease(0.2, 0.6, share) * ease(1, 0.8, share) * 0.4)
    color = mixed(color, tint(SHEEN), ease(0.1, 0.02, side) * ease(0.1, 0.4, share) * 0.5)
    color = mixed(color, color * 0.35, ease(0.3, 0.05, share) * 0.8)
    rim = np.maximum(side, share)
    color = mixed(mixed(color, tint(INK), ease(0.0, 0.25, barb) * 0.5), tint(FROST), ease(0.45, 1.0, barb) * 0.65)
    return mixed(color, tint(FROST), ease(0.84, 0.96, rim) * ease(0.1, 0.35, share) * (0.4 + 0.4 * ease(0.4, 0.65, spots)))


def lips(y):
    return -0.083 + 0.012 * np.sin((y + 0.44) * 13) + 0.026 * ease(-0.12, 0.05, y)


def skull(P):
    Q = twin(P)
    x, y, z = Q
    wide = np.interp(y, (-0.47, -0.39, -0.27, -0.12, 0.06), (0.05, 0.08, 0.096, 0.148, 0.185))
    top = np.interp(y, (-0.47, -0.4, -0.29, -0.17, -0.04), (0.014, 0.04, 0.054, 0.1, 0.142))
    muzzle = crossed(0.02, 0.9 * (x - wide) + 0.44 * (z + 0.04), 0.93 * (z - top) + 0.37 * x, -(z + 0.095), -0.93 * (y + 0.475) + 0.36 * (z + 0.05), y - 0.06)
    under = np.interp(y, (-0.45, -0.36, -0.1, 0.08), (-0.132, -0.162, -0.192, -0.21))
    chin = np.interp(y, (-0.45, -0.36, -0.1, 0.1), (0.04, 0.056, 0.11, 0.15))
    jaw = crossed(0.02, 0.9 * (x - chin) - 0.42 * (z + 0.1), z + 0.08, 0.95 * (under - z), -(y + 0.445), y - 0.1)
    head = blend(0.03, muzzle, ball(Q, (0, 0.05, 0.04), (0.165, 0.2, 0.125)), ball(Q, (0.115, 0.04, -0.05), (0.085, 0.14, 0.105)))
    head = blend(0.008, head, jaw)
    head = blend(0.011, head,
        limb(Q, (0.042, -0.32, 0.046), (0.12, -0.185, 0.122), 0.014, 0.034), limb(Q, (0.12, -0.185, 0.122), (0.185, -0.05, 0.158), 0.034, 0.036), limb(Q, (0.185, -0.05, 0.158), (0.28, 0.14, 0.22), 0.036, 0.005),
        limb(Q, (0.09, -0.3, -0.03), (0.18, -0.07, -0.01), 0.016, 0.038), limb(Q, (0.18, -0.07, -0.01), (0.3, 0.16, -0.02), 0.038, 0.005),
        limb(Q, (0.13, 0.02, -0.165), (0.23, 0.2, -0.225), 0.042, 0.005),
        ball(Q, (0.064, -0.39, -0.03), (0.036, 0.062, 0.036)),
        limb(Q, (0, -0.465, 0.0), (0, -0.3, 0.066), 0.016, 0.02), limb(Q, (0, -0.3, 0.066), (0, -0.04, 0.166), 0.02, 0.034))
    head = blend(0.006, head, limb(Q, (0.098, -0.262, 0.014), (0.158, -0.11, 0.044), 0.01, 0.015))
    head = carve(0.008, head, limb(Q, (0.112, -0.25, 0.044), (0.152, -0.136, 0.078), 0.022, 0.022))
    head = carve(0.005, head, limb(Q, (0.046, -0.475, -0.012), (0.08, -0.42, 0.016), 0.01, 0.005))
    return carve(0.006, head, np.maximum(np.abs(z - lips(y)) - 0.006, np.maximum(y - 0.03, 0.05 - np.hypot(x, np.minimum(y + 0.39, 0)))))


def face(place, normal):
    x, y, z = np.abs(place[:, 0]), place[:, 1], place[:, 2]
    spots = clouded(place * 5, 9)
    near, rim = cracks(np.stack([x * 22, y * 13, z * 20], 1), 6)
    color = satin(0.5 + 0.3 * normal[:, 2] + 0.16 * ease(-0.1, -0.4, y) + 0.3 * (spots - 0.5), spots)
    brow = np.interp(y, (-0.32, -0.185, -0.05, 0.14), (0.064, 0.15, 0.188, 0.224))
    calm = 1 - ease(0.07, 0.045, np.abs(z - brow)) * ease(0.04, 0.06, x)
    color = mixed(color, color * 0.45, ease(0.12, 0.02, rim) * 0.6 * calm)
    color = mixed(color, tint(SHEEN), ease(0.2, 0.55, rim) * 0.16)
    keel = ease(0.03, 0.008, x) * ease(0.02, 0.06, z + 0.35 * np.clip(-0.2 - y, 0, 1))
    color = mixed(color, tint(SHEEN), keel * 0.6)
    color = mixed(color, tint(FROST), ease(0.02, 0.006, np.abs(z - brow)) * ease(-0.33, -0.26, y) * ease(0.05, 0.075, x) * 0.6)
    cheek = np.interp(y, (-0.3, -0.07, 0.16), (-0.022, 0.016, -0.018))
    color = mixed(color, tint(FROST), ease(0.02, 0.006, np.abs(z - cheek)) * ease(-0.28, -0.18, y) * ease(0.1, 0.13, x) * 0.5)
    color = mixed(color, mixed(SHADE, MAUVE, spots), ease(-0.095, -0.13, z) * ease(0.15, -0.5, normal[:, 2]) * 0.75)
    slant = z - 0.066 - 0.32 * (y + 0.186)
    socket = np.sqrt(((y + 0.186) / 0.084) ** 2 + (slant / 0.036) ** 2)
    color = mixed(color, tint('#06040c'), ease(1.35, 0.85, socket) * ease(0.07, 0.088, x) * 0.96)
    lip, ahead = lips(y), ease(0.05, 0.0, y)
    color = mixed(color, tint(SHEEN), ease(0.032, 0.022, np.abs(z - lip - 0.014)) * ease(0.008, 0.016, z - lip) * ahead * 0.5)
    color = mixed(color, tint('#06040c'), ease(0.014, 0.007, np.abs(z - lip)) * ahead)
    nose = np.clip((y + 0.48) / 0.07, 0, 1)
    slit = 0.35 * np.abs(x - 0.046 - 0.036 * nose) + np.abs(z + 0.014 - 0.034 * nose) + 0.6 * np.abs(y + 0.48 - 0.07 * nose)
    return mixed(color, tint('#06040c'), ease(0.02, 0.009, slit))


def gaze(place, normal):
    y = (place[:, 1] + 0.196) / 0.052
    z = (place[:, 2] - 0.063 - 0.32 * (place[:, 1] + 0.196)) / 0.024
    round = np.hypot(y, z)
    color = mixed(FLAME, EMBER, ease(0.2, 1.0, round))
    color = mixed(color, tint('#0a0306'), np.maximum(ease(1.0, 0.75, np.hypot(y * 5.6, z * 0.95)), ease(0.92, 1.18, round)))
    return mixed(color, tint('#fff2ec'), ease(1.2, 0.7, np.hypot((y + 0.3) * 4.6, (z - 0.4) * 3.6)))


def horn(place, normal):
    y = place[:, 1]
    line = fuzz(place * (60, 7, 60), 5)
    color = mixed(PITCH, BARK, ease(0.05, 0.2, y))
    color = mixed(color, tint(HORN), ease(0.2, 0.46, y + 0.12 * (line - 0.5)))
    color = mixed(color, tint(IVORY), ease(0.42, 0.66, y + 0.1 * (line - 0.5)) * 0.9)
    return mixed(color, color * 0.6, ease(0.45, 0.28, line) * 0.5)


def ivory(place, normal, share, turn):
    line = fuzz(np.stack([turn * 6, share * 3, share * 0], 1), 4)
    color = mixed(mixed(BARK, HORN, ease(0.0, 0.3, share + 0.15 * (line - 0.5))), tint(IVORY), ease(0.22, 0.62, share + 0.1 * (line - 0.5)))
    return mixed(color, color * 0.75, ease(0.45, 0.25, line) * 0.5)


def spine(place, normal, share, across, shade, rank):
    side = np.abs(across)
    line = fuzz(np.stack([across * 3 + shade * 40, share * 1.3, shade * 9], 1), 4)
    color = satin(0.12 + 0.72 * share + 0.25 * (line - 0.5), line)
    color = mixed(color, color * 0.55, ease(0.45, 0.25, line) * 0.5)
    color = mixed(color, tint(SHEEN), ease(0.16, 0.03, side) * ease(0.1, 0.4, share) * 0.5)
    color = mixed(color, tint(FROST), np.maximum(ease(0.72, 0.98, side) * ease(0.15, 0.4, share), ease(0.8, 0.97, share)) * 0.6)
    return mixed(color, tint(PITCH), ease(0.25, 0.03, share) * (0.8 - 0.65 * rank))


def rooted(u, turn, lift=-0.03):
    out = BODY.out(u, turn)[0]
    spot = BODY.at(u, turn)[0]
    for _ in range(8):
        spot = spot - out * sink(spot[None])[0] * 0.8
    return spot + out * lift, out


def crest():
    made = []
    for u in np.concatenate([np.linspace(0.035, 0.405, 10), np.linspace(0.765, 0.96, 7)]):
        long = np.interp(u, (0.03, 0.15, 0.3, 0.41, 0.76, 0.97), (0.34, 0.5, 0.5, 0.3, 0.24, 0.17))
        spot, out = rooted(u, BACK)
        made.append((spot, out + BODY.ahead(u)[0] * 0.9, out, long, long * 0.19, 0))
    for turn, us, size in ((0.62, (0.03, 0.075, 0.12, 0.165, 0.21), 0.32), (1.15, (0.05, 0.095, 0.14, 0.185), 0.27)):
        for u in us:
            for side in (1, -1):
                spot, out = rooted(u, BACK + side * turn)
                made.append((spot, out * 0.5 + BODY.ahead(u)[0], out, size, size * 0.2, 0))
    return blades(*zip(*made), fall=0.12)


def plume():
    made = []
    for u, swings, long, wide in ((0.955, (1.05, 3.14, 5.24), 0.24, 0.056), (0.975, (0.0,), 0.44, 0.095)):
        for swing in swings:
            out, ahead = BODY.out(u, BACK + swing)[0], BODY.ahead(u)[0]
            made.append((BODY.at(u, BACK + swing, -0.02)[0], ahead + out * (0.4 if u < 0.97 else 0), out, long, wide, 0))
    return blades(*zip(*made), fall=0.0)


def ruff():
    made = [((side * x, y, z), (side * a, 1, c), (side * d, -0.2, e), long, 0.05, 0) for side in (1, -1) for (x, y, z), (a, c), (d, e), long in (
        ((0.15, 0.1, 0.05), (0.75, 0.1), (1, 0.6), 0.34), ((0.16, 0.08, -0.05), (0.7, -0.12), (1, 0), 0.32), ((0.13, 0.07, -0.13), (0.5, -0.4), (1, -0.4), 0.28))]
    mesh, traits = blades(*zip(*made), fall=0.05)
    return HEAD.moved(mesh), traits


def spurs():
    made = []
    for hip, knee, ankle, sole in LEGS:
        made.append((ankle - level(ankle) * 0.03, (0, 0, 0.55) - level(ankle), (0, 0, 1), 0.16, 0.036, 1))
    mesh, traits = blades(*zip(*made), fall=0.0)
    return pair(mesh), tuple(np.tile(trait, 2) for trait in traits)


def thread(us, turns, radius=0.03, count=60):
    share, knots = np.linspace(0, 1, count), np.column_stack([us, turns])
    u, turn = spline(knots, count).T
    turn = BACK + turn
    out = BODY.out(u, turn)
    spots = BODY.at(u, turn)[:, None] + out[:, None] * np.linspace(0.13, -0.15, 160)[:, None]
    lift = 0.026 + 0.03 * ease(0.47, 0.5, u) * ease(0.72, 0.69, u)
    first = (sink(spots.reshape(-1, 3)).reshape(count, 160) < lift[:, None]).argmax(1)
    line = spots[np.arange(count), first]
    for _ in range(2):
        line[1:-1] = line[1:-1] * 0.5 + (line[:-2] + line[2:]) * 0.25
    thin = radius * (0.45 + 0.55 * ease(0, 0.06, share) * ease(1, 0.94, share))
    return skin(Tube(np.column_stack([line, thin]), count), 8), share.repeat(8), np.tile(np.arange(8) * TAU / 8, count), np.linalg.norm(np.diff(line, axis=0), axis=1).sum()


def silk():
    made = []
    for turn, first, last in ((0.4, 0.436, 0.476), (2.4, 0.704, 0.734)):
        rounds = 3 if first < 0.5 else 2
        made.append(thread(np.linspace(first, last, 24), turn + np.linspace(0, rounds * TAU, 24), 0.03, 130))
    for us, turns, wide in (
        ((0.565, 0.535, 0.505, 0.485, 0.472, 0.462), (-2.1, -1.4, -0.75, -0.15, 0.45, 1.1), 0.034), ((0.462, 0.5, 0.55, 0.6), (1.15, 1.6, 1.95, 2.15), 0.03),
        ((0.716, 0.675, 0.62, 0.575), (1.6, 1.95, 2.1, 2.35), 0.034), ((0.716, 0.67, 0.625), (-1.6, -2.0, -2.3), 0.03),
        ((0.452, 0.42, 0.385, 0.35), (-0.65, -0.4, 0.0, 0.45), 0.034), ((0.452, 0.415, 0.375), (0.6, 0.66, 0.5), 0.028),
    ):
        made.append(thread(us, turns, wide))
    meshes, shares, turns, longs = zip(*made)
    traits = [(np.append(share, (0, 1)) * long, np.append(turn, (0, 0))) for share, turn, long in zip(shares, turns, longs)]
    return together(*meshes), tuple(np.concatenate(column) for column in zip(*traits))


def spun(place, normal, far, turn):
    strand = turn + far * 5
    fibre = fuzz(np.stack([np.cos(strand) * 3.2, np.sin(strand) * 3.2, far * 1.5], 1), 3)
    gloss = ease(0.5, 0.85, fuzz(np.stack([far * 5, far * 0, far * 0], 1), 8)) * ease(-0.1, 0.7, normal[:, 2])
    color = mixed(SHADOW, SILK, ease(0.2, 0.55, fibre + 0.2 * normal[:, 2]))
    return mixed(color, tint(SHINE), np.maximum(ease(0.55, 0.8, fibre) * 0.6, gloss * 0.8))


def build():
    dragon = Sculpt()
    local = lambda paint: lambda place, normal, *traits: paint(HEAD.local(place), normal @ HEAD.turn, *traits)
    dragon.add('body', voxels(flesh, (-1.38, -1.4, -0.02), (1.38, 1.95, 2.05), 0.012), hide, relief, wear=0.3)
    dragon.add('head', HEAD.moved(voxels(skull, (-0.34, -0.54, -0.32), (0.34, 0.32, 0.3), 0.007)), local(face), wear=0.35)
    eye = pair(voxels(lambda P: ball(P, (0.104, -0.19, 0.064), (0.04, 0.058, 0.033)), (0.04, -0.27, 0.02), (0.17, -0.11, 0.13), 0.004))
    dragon.add('eyes', HEAD.moved(eye), local(gaze), wear=0)
    horns = pair(together(
        skin(Tube([(0.1, 0.03, 0.1, 0.066), (0.17, 0.2, 0.16, 0.062), (0.25, 0.42, 0.165, 0.048), (0.31, 0.61, 0.21, 0.032), (0.315, 0.75, 0.32, 0.004)], 40, flat=0.88), 12),
        skin(Tube([(0.16, 0.1, 0.13, 0.04), (0.27, 0.25, 0.11, 0.032), (0.37, 0.42, 0.12, 0.02), (0.42, 0.54, 0.17, 0.004)], 24), 9)))
    dragon.add('horns', HEAD.moved(horns), local(horn), wear=0.25)
    line = np.array([(0.11, -0.13, -0.13, 0.04), (0.145, -0.215, -0.205, 0.038), (0.122, -0.295, -0.285, 0.028), (0.068, -0.335, -0.345, 0.004)])
    tusk = skin(Tube(line, 30), 10)
    dragon.add('tusks', HEAD.moved(pair(tusk)), ivory, None, (np.tile(np.append(np.linspace(0, 1, 30).repeat(10), (0, 1)), 2), np.tile(np.append(np.tile(np.arange(10) / 10, 30), (0, 0)), 2)), 0.2)
    for name, (mesh, traits) in (('crest', crest()), ('plume', plume()), ('ruff', ruff()), ('spurs', spurs())):
        dragon.add(name, mesh, spine, None, traits, 0.25)
    mesh, traits = armour()
    dragon.add('armour', mesh, carapace, None, traits, 0.2)
    mesh, traits = silk()
    dragon.add('silk', mesh, spun, None, traits, 0.15)
    _, tips, ways = (np.array(column) for column in zip(*(toe for leg in LEGS for toe in toes(leg))))
    claws = locks(tips - ways * 0.015 + (0, 0, 0.012), ways + (0, 0, 0.12), 0.1, 0.031, 0.35, 0, 0.95)
    dragon.add('claws', pair(claws), ivory, None, (np.tile(strands(12)[1], 2), np.tile(fibres(12), 2)), 0.2)
    return dragon
