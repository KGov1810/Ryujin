import os
import sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
OUT, SIZE, SAMPLES = sys.argv[-3], int(sys.argv[-2]), int(sys.argv[-1])
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
from kit import *

GOLD = mat('gold', '#ffb70f', .34, .35, coat=.5); RED = mat('silk', rough=.5, coat=.15, painted=True); LACQ = mat('lacquer', rough=.45, coat=.25, painted=True)
SKIN = mat('skin', rough=.45, sss=.12, painted=True); IVORY = mat('ivory', '#fff6df', .4, coat=.2); BLACK = mat('ink', '#0a0608', .15, coat=1); WHITE = mat('white', '#ffffff', .12, coat=1)
DARKRED = mat('lining', '#4a0a10', .8); JADE = mat('jade', '#1fa58e', .25, coat=.6); CLOTH = mat('cloth', '#7c1020', .7, sheen=.5); SASH = mat('sash', '#1c8f80', .55, sheen=.6)
WOODM = mat('pole', '#7a2a16', .35, coat=.6); GLOW = mat('glow', '#ffcf70', .15, coat=1, emit=.9); EYEGOLD = mat('iris', '#ffb21a', .2, coat=1, emit=.25)
REDS = ('#c9140f', '#ee2a18', '#ff7a1e'); CREAM, AMBER, FIRE = '#fff2d2', '#ffb01a', '#f2590c'

robe = Rows([(1.80, .15, .14), (1.70, .33, .23), (1.52, .41, .29), (1.30, .37, .28), (1.10, .35, .27), (.94, .43, .34), (.72, .55, .45)])
skin('robe', robe, CLOTH)
scales('robeS', robe, 8, .125, RED, GOLD, REDS, .08, .93)
band('hem', robe, .965, 1.0, 9000, .24, '#eba45a', '#fff3da', .9, .5)
skin('hemIn', robe, DARKRED, u0=.4, u1=.99, lift=-.02)

arms = {-1: [(-.30, .02, 1.63, .15), (-.60, .0, 1.47, .15), (-.82, -.14, 1.40, .14), (-.93, -.36, 1.60, .125), (-.95, -.44, 1.70, .10)], 1: [(.30, .02, 1.63, .15), (.60, .0, 1.45, .15), (.80, -.12, 1.33, .14), (1.0, -.36, 1.38, .125), (1.08, -.45, 1.42, .10)]}
for s, path in arms.items():
    a = Tube(path); skin(f'arm{s}', a, CLOTH, nt=30); scales(f'armS{s}', a, 7, .105, RED, GOLD, REDS, .06, .86)
    band(f'cuff{s}', a, .88, .97, 5200, .20, '#eba45a', '#fff3da', .5, .3); band(f'shoulder{s}', a, .10, .2, 3000, .20, FIRE, AMBER, .6, .5)

legs = {}
for s in (-1, 1):
    l = legs[s] = Tube([(s * .19, 0, .95, .19), (s * .25, -.02, .66, .2), (s * .27, -.03, .40, .175), (s * .28, .0, .16, .12)])
    skin(f'leg{s}', l, CLOTH, nt=30); scales(f'legS{s}', l, 6, .11, RED, GOLD, REDS, .25, .97)
    for u, c in ((.56, AMBER), (.80, FIRE)): band(f'legF{s}{u}', l, u, u + .06, 3600, .17, c, CREAM, .8, .5)
    foot = lambda P, s=s: join(.05, ell(P, (s * .32, -.12, .13), (.22, .32, .17)), *[ell(P, (s * .32 + q * .14, -.40, .115), (.092, .15, .115)) for q in (-1, 0, 1)], cap(P, (s * .28, 0, .1), (s * .28, 0, .22), .11))
    sculpt(f'foot{s}', foot, (s * .32 - .36, -.7, -.08), (s * .32 + .36, .34, .46), .013, LACQ, lambda v: lin('#c91f1a') * (1 - step(.10, .02, v[:, 2:3]) * .5))
    for q in (-1, 0, 1):
        c = Tube([(s * .32 + q * .14, -.47, .15, .062), (s * .32 + q * .145, -.60, .14, .054), (s * .32 + q * .147, -.70, .05, .008)], 16); skin(f'claw{s}{q}', c, GOLD, 16, 14)
    band(f'ankle{s}', l, .95, 1, 2600, .16, '#eba45a', '#fff3da', .7, .4)

belt = Rows([(1.20, .375, .285), (1.12, .375, .295), (1.05, .385, .305)]); skin('belt', belt, SASH, lift=.045)
for z in (1.205, 1.045): r = Tube([(math.sin(t) * .425, -math.cos(t) * .34, z, .032) for t in np.linspace(0, TAU, 40)], 120); skin(f'cord{z}', r, GOLD, 120, 10)
orb('buckle', (0, -.36, 1.125), (.15, .07, .15), GOLD); orb('buckleJ', (0, -.42, 1.125), (.095, .05, .095), JADE)
for s in (-1, 1):
    e = Tube([(s * .05, -.37, 1.08, .06), (s * .12, -.45, .88, .09), (s * .14, -.52, .64, .10), (s * .17, -.50, .46, .095)], 30, flat=.16); skin(f'end{s}', e, SASH, 30, 16)
    t = rng.uniform(-1, 1, 900); fur(f'tassel{s}', np.stack([s * .17 + t * .09, -.50 + rng.normal(size=900) * .008, np.full(900, .47)], 1), np.tile([0, -.05, -1.], (900, 1)), .20, '#e88f10', '#ffd24a', .1, .05)

def back(name, path, rows, size, u1):
    t = Tube(path, 120, side=(0, 0, 1)); skin(name, t, CLOTH, 100, 36); scales(name + 'S', t, rows, size, RED, GOLD, REDS, .03, u1)
    u = rng.uniform(.04, u1, 11000); p = t.c[(u * 119).astype(int)] + 0; r = t.r[(u * 119).astype(int)][:, None]
    up = np.array([0, 0, 1.]); w = t.w[(u * 119).astype(int)]; side = np.cross(w, t.b[(u * 119).astype(int)]); top = unit(up - w * (w @ up)[:, None])
    out = unit(top + np.array([0, .25, 0])); fur(name + 'M', p + out * r * .95 + np.cross(w, out) * rng.normal(size=(11000, 1)) * .03, out + w * .75, .30, FIRE, '#ffcf3a', .15, .16)
    return t
tail = back('tail', [(0, .22, 1.02, .22), (.18, .62, .66, .23), (.62, .80, .30, .21), (1.10, .62, .22, .18), (1.42, .40, .34, .15), (1.62, .34, .58, .125), (1.56, .34, .84, .10), (1.36, .34, .92, .06)], 20, .13, .95)
a = np.linspace(0, TAU, 9)[:-1]; d = unit(np.concatenate([[[-.55, -.1, .7]], np.array([-.55, -.1, .7]) + np.stack([np.cos(a) * .55, np.sin(a) * .5, np.cos(a) * .45], 1)])); tufts('tuft', np.tile([1.37, .34, .92], (9, 1)), d, np.full(9, .30), np.full(9, .075), FIRE, AMBER, .05)

orb('hood', (0, .36, 2.14), (.62, .36, .62), DARKRED)

sk = lambda P: np.stack([np.abs(P[0]), P[1], P[2]])
def upper(P):
    P = sk(P); f = join(.10, ell(P, (0, .26, 2.62), (.68, .62, .52)), ell(P, (0, -.40, 2.80), (.43, .62, .20)), ell(P, (.0, -.92, 2.85), (.33, .22, .17)), ell(P, (.34, -.16, 3.02), (.25, .26, .22)))
    f = join(.05, f, ell(P, (.19, -1.08, 2.95), (.17, .15, .14)), cap(P, (.40, -.85, 2.76), (.52, -.05, 2.62), .075, .10), cap(P, (0, -.95, 3.0), (0, -.2, 3.10), .045, .07))
    f = cut(.04, f, ell(P, (0, -.55, 2.16), (.50, 1.0, .53))); f = cut(.03, f, ell(P, (.21, -1.24, 2.955), (.07, .08, .06))); return cut(.03, f, ell(P, (0, .0, 2.0), (.50, .50, .64)))
def paint(v):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; c = np.tile(lin('#c8140f'), (len(v), 1)); mixc = lambda c, h, k: c + (lin(h) - c) * np.clip(k, 0, 1)[:, None]
    c = mixc(c, '#8f0c14', step(2.75, 2.4, z) * .7); lip = step(.035, .02, np.abs(z - (2.70 - .07 * (y + .85)))) * step(-.1, -.2, y); c = mixc(c, '#ffc23c', lip)
    c = mixc(c, '#ffc23c', step(.022, .012, np.abs(np.hypot(x - .34, (z - 2.98) * 1.0) - .275)) * step(-.0, -.1, y)); ridge = step(.055, .04, x) * step(-1.0, -.9, y) * step(2.9, 2.95, z); c = mixc(c, '#ffc23c', ridge)
    w = np.sin(y * 34 + np.sin(x * 20) * 1.2); c = mixc(c, '#1c9c8a', step(.2, .5, w) * step(.10, .15, x) * step(.34, .27, x) * step(-.80, -.72, y) * step(-.35, -.45, y) * step(2.88, 2.93, z)); return c
sculpt('upper', upper, (-.95, -1.35, 1.9), (.95, 1.0, 3.35), .014, LACQ, paint)
def lower(P):
    P = sk(P); f = join(.08, ell(P, (0, -.50, 1.70), (.43, .60, .16)), ell(P, (0, -.98, 1.76), (.27, .17, .12)), cap(P, (.44, -.55, 1.82), (.52, .0, 2.1), .07, .10)); return cut(.04, cut(.04, f, ell(P, (0, -.45, 1.90), (.37, .60, .17))), ell(P, (0, .05, 1.95), (.40, .40, .50)))
def paintl(v):
    c = np.tile(lin('#c0140f'), (len(v), 1)); k = np.clip(step(1.795, 1.82, v[:, 2]) * step(1.90, 1.87, v[:, 2]) * step(-.55, -.65, v[:, 1]), 0, 1)[:, None]; return c + (lin('#ffc23c') - c) * k
sculpt('lower', lower, (-.8, -1.3, 1.45), (.8, .5, 2.35), .013, LACQ, paintl)
def tooth(n, at, tip, r): skin(n, Tube([(*at, r * 1.4), (*((np.array(at) * .5 + np.array(tip) * .5) + np.array([0, -.012, 0])), r * 1.2), (*tip, r * .22)], 16), IVORY, 16, 14)
for s in (-1, 1):
    for i, (x, y, l, r) in enumerate([(.10, -1.03, .07, .035), (.22, -.97, .20, .05), (.33, -.80, .09, .036), (.38, -.62, .08, .034), (.41, -.44, .07, .032)]): tooth(f'tu{s}{i}', (s * x, y, 2.70 - .05 * (y + .85)), np.array([s * x * 1.02, y - .01, 2.70 - .05 * (y + .85) - l]), r)
    for i, (x, y, l, r) in enumerate([(.09, -1.02, .06, .03), (.19, -.96, .13, .04), (.30, -.82, .065, .032), (.36, -.64, .06, .03)]): tooth(f'tl{s}{i}', (s * x, y, 1.82), np.array([s * x * 1.03, y - .01, 1.82 + l]), r)
    e = np.array([s * .335, -.42, 3.11]); orb(f'ball{s}', e, .205, WHITE); d = unit(np.array([-s * .04, -1., -.10]));
    orb(f'gir{s}', e + d * .112, (.122, .105, .122), EYEGOLD); orb(f'gip{s}', e + d * .166, (.072, .065, .072), BLACK); orb(f'gig{s}', e + d * .205 + np.array([-.035, -.014, .05]), .025, mat('glint', '#ffffff', emit=2))
    sculpt(f'lid{s}', lambda P, e=e: np.maximum(np.maximum(ell(P, e, (.234,) * 3), -ell(P, e, (.21,) * 3)), .19 + .12 * (P[1] - e[1]) * -1 * -1 - (P[2] - e[2])), e - .26, e + .26, .010, LACQ, lambda v: np.tile(lin('#ffb52e'), (len(v), 1)))
    a = rng.uniform(0, 1, 5200); q = spline([(s * .08, -.36, 3.30), (s * .24, -.36, 3.40), (s * .44, -.26, 3.39), (s * .60, -.08, 3.22)], 200)[(a * 199).astype(int)]; fur(f'gbrow{s}', q + rng.normal(size=(5200, 3)) * .022, np.tile([s * .55, -.35, .8], (5200, 1)), .34, FIRE, '#ffd21f', .3, .2, fat=1.1)
    a = rng.uniform(0, 1, 7000); q = spline([(s * .44, -.92, 2.70), (s * .55, -.55, 2.66), (s * .62, -.15, 2.52), (s * .60, .02, 2.25), (s * .52, .0, 1.98)], 200)[(a * 199).astype(int)]; fur(f'cheek{s}', q + rng.normal(size=(7000, 3)) * .02, np.tile([s * .95, -.25, .05], (7000, 1)), .20 + .22 * a, '#eba45a', '#fff3da', .8, .3)
    h = Tube([(s * .28, .06, 3.14, .125), (s * .40, .10, 3.36, .115), (s * .66, .16, 3.56, .10), (s * .76, .14, 3.80, .08), (s * .68, .10, 3.96, .04)], 60); skin(f'horn{s}', h, GOLD, 60, 20)
    skin(f'tine{s}', Tube([(s * .50, .13, 3.46, .085), (s * .42, .09, 3.66, .066), (s * .43, .07, 3.80, .022)], 30), GOLD, 30, 16); skin(f'tina{s}', Tube([(s * .70, .15, 3.62, .075), (s * .92, .14, 3.72, .056), (s * 1.02, .12, 3.86, .02)], 30), GOLD, 30, 16)
    for u in (.18, .30, .42): c = h.at(np.full(40, u), np.linspace(0, TAU, 40), .004); skin(f'ringh{s}{u}', Tube([(*k, .026) for k in c], 60), mat('redl', '#c91f1a', .3, coat=.7), 60, 8)
    pompon(f'pomh{s}', (s * .68, .10, 4.00), .15, '#b80d08', '#f5331c')
    ear = Tube([(s * .60, .16, 2.95, .06), (s * .82, .12, 3.05, .13), (s * 1.02, .06, 3.02, .09), (s * 1.16, .02, 2.92, .006)], 40, side=(0, 0, 1), flat=.28); skin(f'ear{s}', ear, mat('redl', '#c91f1a', .3, coat=.7), 40, 24); band(f'earf{s}', ear, .1, .95, 2600, .20, '#eba45a', '#fff3da', .4, .6)
    w = Tube([(s * .22, -1.12, 2.84, .05), (s * .52, -1.24, 2.82, .047), (s * .80, -1.12, 2.62, .04), (s * .90, -1.0, 2.34, .032), (s * 1.06, -.97, 2.18, .012)], 70); skin(f'whisk{s}', w, GOLD, 70, 10)
    pompon(f'pomn{s}', (s * .64, -.46, 2.86), .12, '#0a6f64', '#2cc4ae')

n = 30000; a = rng.uniform(-2.35, 2.35, n); k = rng.uniform(0, 1, n); q = np.stack([np.sin(a) * (.60 + .06 * k), .22 + .20 * k, 2.60 + np.cos(a) * (.50 + .05 * k)], 1)
ruff = unit(np.stack([np.sin(a), .35 + .5 * k, np.cos(a) * .9], 1)); mask = k > .5
fur('ruffA', q[~mask], ruff[~mask], .46, '#eba45a', '#fff3da', .35, .2); fur('ruffB', q[mask], ruff[mask], .62, '#c2200f', '#ff6a14', .35, .2)
for s in (-1, 1):
    k = rng.uniform(0, 1, 4200); q = spline([(s * .40, -.74, 1.76), (s * .47, -.50, 1.84), (s * .55, -.05, 2.10)], 200)[(k * 199).astype(int)]; fur(f'jaw{s}', q + rng.normal(size=(4200, 3)) * .02, np.tile([s * 1., -.45, .1], (4200, 1)), .26, FIRE, '#ffd21f', .4, .22)
n = 9000; a = rng.uniform(-1.25, 1.25, n); q = np.stack([np.sin(a) * .40, -.50 - np.cos(a) * .55, 1.66 + 0 * a], 1) + rng.normal(size=(n, 3)) * .018; fur('beard2', q + np.array([0, .03, -.06]), np.stack([np.sin(a) * .5, -np.cos(a) * .4, -.8 + 0 * a], 1), .23 + .12 * np.cos(a) ** 2, '#c9701e', '#ffd9a0', .4, .5, gap=.62, fat=.62, bias=1.3); fur('beard', q + np.array([0, -.02, .02]), np.stack([np.sin(a) * .5, -np.cos(a) * .5, -.7 + 0 * a], 1), .17 + .11 * np.cos(a) ** 2, '#e8963a', '#fff2d6', .5, .5, gap=.62, fat=.62, bias=1.0)
orb('mirrorG', (0, -.44, 3.20), (.14, .07, .14), GOLD); orb('mirror', (0, -.505, 3.205), (.10, .045, .10), mat('mirror', '#35b8ff', .15, 0, coat=1)); pompon('pomT', (0, -.28, 3.46), .19, '#b80d08', '#f5331c')

def hand(s, wrist, way, grip):
    w, y = np.array(wrist, float), unit(np.array(way, float))
    if grip:
        c = np.array([-.955, -.545, 1.80])
        f = lambda P: join(.03, cap(P, w - y * .08, c + np.array([.05, .10, -.03]), .085, .105), ell(P, c + np.array([.03, .07, 0]), (.13, .11, .15)), *[cap(P, c + np.array([.11, -.035, .115 - .078 * k]), c + np.array([-.075, -.085, .115 - .078 * k]), .049, .044) for k in range(4)], cap(P, c + np.array([-.06, .05, .13]), c + np.array([.0, -.10, .175]), .05))
    else:
        r = unit(np.cross(y, [0, 0, 1.])); c = w + y * .13; tip = lambda k: c + r * (.105 - .07 * k) + y * (.25 + .03 * math.sin(k * 1.2 + .4)) + np.array([0, 0, .09])
        f = lambda P: join(.035, cap(P, w - y * .08, w + y * .02, .085), ell(P, c, (.14, .14, .08)), *[cap(P, c + r * (.105 - .07 * k), tip(k), .050, .043) for k in range(4)], cap(P, c - r * .09, c - r * .19 + y * .08 + np.array([0, 0, .10]), .052, .044))
    sculpt(f'hand{s}', f, w - .45, w + .55, .011, SKIN, lambda v: np.tile(lin('#f7a873'), (len(v), 1)))
hand(-1, (-.95, -.46, 1.71), (-.05, -.3, .9), True); hand(1, (1.09, -.47, 1.43), (.35, -.85, .12), False)

px, py = -.955, -.545
skin('pole', Tube([(px - .03, py, .06, .05), (px, py, 1.8, .05), (px + .03, py, 3.18, .05)], 40), WOODM, 40, 16)
for z in (.08, 1.35, 2.2, 3.12): orb(f'knob{z}', (px + (z - 1.7) * .02, py, z), (.082, .082, .06), GOLD)
C = np.array([px + .035, py, 3.40]); orb('pearl', C, .21, GLOW)
for k in range(3):
    b = k * TAU / 3; r = Tube([(*(C + np.array([math.sin(t) * math.cos(b), math.sin(t) * math.sin(b), -math.cos(t)]) * .235), .026 + .014 * math.sin(t / 2)) for t in np.linspace(0, TAU, 24)], 80); skin(f'cage{k}', r, GOLD, 80, 8)
for k in range(8):
    a = k * TAU / 8; o = np.array([math.sin(a), 0, math.cos(a)]); w = np.array([o[2], 0, -o[0]]); skin(f'flame{k}', Tube([(*(C + o * .20), .085), (*(C + o * .32 + w * .02), .072), (*(C + o * .42 + w * .07), .042), (*(C + o * .50 + w * .05), .01)], 24, side=(0, 1, 0), flat=.6), mat('flameg', '#f03c00', .5, coat=.1, emit=.25), 24, 12)
for s in (-1, 1):
    r = Tube([(px + .03, py, 3.08, .05), (px + s * .15, py - .05, 2.94, .08), (px + s * .13, py, 2.72, .08), (px + s * .24, py - .02, 2.50, .07)], 50, flat=.22); skin(f'rib{s}', r, mat('redc', '#c4140f', .55, sheen=.1), 50, 14)

O = np.array([1.24, -.82, 1.90])
def crystal(name, at, h, r, lean):
    v = [(0, 0, h)] + [(math.cos(k * TAU / 6) * r, math.sin(k * TAU / 6) * r, h * .45) for k in range(6)] + [(math.cos(k * TAU / 6) * r * .8, math.sin(k * TAU / 6) * r * .8, -h * .45) for k in range(6)] + [(0, 0, -h * .75)]
    v = np.array(v); v[:, 0] += v[:, 2] * lean; f = [(0, 1 + k, 1 + (k + 1) % 6) for k in range(6)] + [(1 + k, 7 + k, 7 + (k + 1) % 6, 1 + (k + 1) % 6) for k in range(6)] + [(13, 7 + (k + 1) % 6, 7 + k) for k in range(6)]
    put(name, v + at, f, mat('shard', '#00b89e', .3, coat=.4, emit=.38), smooth=False)
crystal('shardA', O, .30, .125, 0); crystal('shardB', O + np.array([.15, .02, -.07]), .21, .09, .35); crystal('shardC', O + np.array([-.15, .02, -.08]), .20, .085, -.35)

HEAD = ('upper', 'tu-', 'tu1', 'ball', 'gir', 'gip', 'gig', 'lid', 'gbrow', 'cheek', 'horn', 'tin', 'ringh', 'pom', 'ear', 'whisk', 'ruff', 'mirror')
STAFF = ('pole', 'pearl', 'knob', 'cage', 'flame', 'rib')
def lower_head(v): v[:, 2] -= .40; return v
def part_staff(v): v[:, 0] -= .24; v[:, 2] -= .22 * step(1.95, 2.45, v[:, 2]); return v
def follow_staff(v): v[:, 0] -= .24 * step(-.50, -.90, v[:, 0]); return v
def tuck(v): v[:, 0] *= 1 - .20 * step(.35, .95, np.abs(v[:, 0])); return v
warp(lower_head, HEAD); warp(part_staff, STAFF); warp(follow_staff, ('arm-1', 'armS-1', 'cuff-1', 'hand-1')); warp(tuck, ('whisk',))
sculpt('throat', lambda P: ell(P, (0, .12, 1.92), (.56, .52, .46)), (-.7, -.6, 1.3), (.7, .8, 2.5), .02, mat('throat', '#5a0c14', .9))
sculpt('tongue', lambda P: join(.06, ell(P, (0, -.55, 1.86), (.25, .40, .085)), ell(P, (0, -.92, 1.89), (.19, .15, .07))), (-.4, -1.2, 1.65), (.4, 0, 2.1), .012, mat('tongue', '#e85a6a', .3, coat=.5))
def squash(v):
    z = v[:, 2].copy(); v[:, 2] = np.interp(z, [-1, 0, 1.0, 1.62, 6], [-1, 0, .70, 1.17, 5.55]); return v
warp(squash)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
sc.cycles.device = 'GPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = -.28
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']; gr = t.nodes.new('ShaderNodeTexGradient'); co = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, math.pi / 2, 0); ra = t.nodes.new('ShaderNodeValToRGB')
ra.color_ramp.elements[0].color = (*lin('#2a2350'), 1); ra.color_ramp.elements[1].color = (*lin('#a9c4ff'), 1); mp.inputs['Location'].default_value = (.5, 0, 0)
t.links.new(co.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], gr.inputs[0]); t.links.new(gr.outputs[0], ra.inputs[0]); t.links.new(ra.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .85
def lamp(n, at, to, size, power, color):
    l = bpy.data.lights.new(n, 'AREA'); l.size, l.energy, l.color = size, power, lin(color); o = bpy.data.objects.new(n, l); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
lamp('key', (-3.4, -6.2, 6.2), (0, 0, 1.8), 2.6, 560, '#fff2dc'); lamp('fill', (5.0, -5.4, 1.6), (0, 0, 1.4), 4, 190, '#d9a8ff'); lamp('faceL', (-.5, -4.2, 1.7), (0, 0, 1.72), .8, 150, '#fff0dc'); lamp('rimB', (3.4, 3.4, 4.2), (0, 0, 1.8), 1.6, 520, '#8fc0ff'); lamp('rimW', (-3.6, 3.0, 3.6), (0, 0, 1.8), 1.6, 420, '#ffb060')
at, to, lens = (-1.9, -13.2, 3.1), (.17, 0, 1.70), 92; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.lens = lens; cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(cam); sc.camera = cam
sc.render.resolution_x, sc.render.resolution_y = int(SIZE * .80), SIZE
sc.render.filepath = os.path.abspath(OUT); bpy.ops.render.render(write_still=True)
