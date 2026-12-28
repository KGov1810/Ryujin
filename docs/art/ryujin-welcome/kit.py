import math
import bpy
import numpy as np
from mathutils import Vector

TAU = math.tau
rng = np.random.default_rng(7)


def lin(h):
    p = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(p <= .04045, p / 12.92, ((p + .055) / 1.055) ** 2.4)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def plain(name, color='#ffffff', rough=.5, metal=0, coat=0, emit=0, sheen=0, sss=0, painted=False):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    t = m.node_tree; b = t.nodes['Principled BSDF']
    rgb = (*lin(color), 1)
    b.inputs['Base Color'].default_value = rgb; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .15
    b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Subsurface Weight'].default_value = sss
    b.inputs['Subsurface Radius'].default_value = (.1, .04, .02)
    if emit: b.inputs['Emission Color'].default_value = rgb; b.inputs['Emission Strength'].default_value = emit
    if painted:
        a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; t.links.new(a.outputs[0], b.inputs['Base Color'])
        if emit: t.links.new(a.outputs[0], b.inputs['Emission Color'])
    return m


def put(name, verts, faces, m, color=None, smooth=True, sub=0):
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(verts, float).tolist(), [], faces.tolist() if isinstance(faces, np.ndarray) else faces)
    me.update()
    if smooth: me.shade_smooth()
    if color is not None:
        c = np.ones((len(verts), 4), 'f'); c[:, :3] = color
        me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
    me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    return o


def spline(points, n):
    p = np.asarray(points, float); u = np.linspace(0, len(p) - 1, n); i = np.minimum(u.astype(int), len(p) - 2); q = (u - i)[:, None]
    g = lambda k: p[np.clip(i + k, 0, len(p) - 1)]
    a, b, c, d = g(-1), g(0), g(1), g(2)
    return (2 * b + (c - a) * q + (2 * a - 5 * b + 4 * c - d) * q ** 2 + (3 * b - a - 3 * c + d) * q ** 3) / 2


class Tube:
    def __init__(self, points, n=80, side=(1, 0, 0), flat=1.0):
        s = spline(points, n); self.c, self.r, self.n, self.flat = s[:, :3], s[:, 3], n, flat
        self.w = unit(np.gradient(self.c, axis=0)); a = np.array(side, float); A = []
        for w in self.w: a = unit(a - w * (a @ w)); A.append(a)
        self.a = np.array(A); self.b = np.cross(self.w, self.a)

    def at(self, u, t, lift=0.0):
        u = np.asarray(u, float); t = np.asarray(t, float); x = np.clip(u, 0, 1) * (self.n - 1); i = np.minimum(x.astype(int), self.n - 2); q = (x - i)[..., None]
        m = lambda v: v[i] * (1 - q) + v[i + 1] * q
        r = (self.r[i] * (1 - q[..., 0]) + self.r[i + 1] * q[..., 0] + lift)[..., None]
        return m(self.c) + (m(self.a) * np.cos(t)[..., None] + m(self.b) * np.sin(t)[..., None] * self.flat) * r


class Rows:
    def __init__(self, rows, mid=(0, 0)):
        self.s = spline(rows, 100); self.mid = mid

    def at(self, u, t, lift=0.0):
        u = np.asarray(u, float); t = np.asarray(t, float); x = np.clip(u, 0, 1) * 99; i = np.minimum(x.astype(int), 98); q = x - i
        z, rx, ry = (self.s[i, k] * (1 - q) + self.s[i + 1, k] * q for k in range(3))
        return np.stack([self.mid[0] + np.sin(t) * (rx + lift), self.mid[1] - np.cos(t) * (ry + lift), z], -1)


def skin(name, shape, m, nu=60, nt=48, u0=0, u1=1, lift=0, color=None, t0=0, t1=TAU):
    u, t = np.meshgrid(np.linspace(u0, u1, nu), np.linspace(t0, t1, nt + 1), indexing='ij')
    p = shape.at(u, t, lift).reshape(-1, 3); w = nt + 1
    f = [(r * w + c, r * w + c + 1, (r + 1) * w + c + 1, (r + 1) * w + c) for r in range(nu - 1) for c in range(nt)]
    return put(name, p, f, m, color(p) if color else None)


def frame(shape, u, t, lift=0.0):
    e = 1e-3
    along = unit(shape.at(np.minimum(u + e, 1), t, lift) - shape.at(np.maximum(u - e, 0), t, lift)); around = unit(shape.at(u, t + e, lift) - shape.at(u, t - e, lift))
    n = unit(np.cross(around, along)); c = shape.at(u, t * 0, lift) * .5 + shape.at(u, t * 0 + math.pi, lift) * .5; p = shape.at(u, t, lift)
    n *= np.where((n * (p - c)).sum(-1, keepdims=True) < 0, -1, 1)
    return p, along, around, n


COLS = np.linspace(-1, 1, 7); LINES = [(0, .8), (.3, 1), (.55, .95), (.75, .76), (.9, .48), (1, .12)]


def scales(name, shape, rows, size, red, gold, palette, u0=0, u1=1, long=1.35, tip=.16, keep=None, lift=.0, edge=1.16):
    U, T, S = [], [], []
    for r in range(rows):
        u = u0 + (u1 - u0) * r / rows; ring = shape.at(np.full(60, u), np.linspace(0, TAU, 60)); girth = np.linalg.norm(np.diff(ring, axis=0), axis=1).sum()
        n = max(5, int(round(girth / size / 1.55))); t = (np.arange(n) + .5 * (r % 2)) * TAU / n
        U += [u] * n; T += list(t); S += [girth / n / 1.62] * n
    U, T, S = map(np.array, (U, T, S)); p, along, around, n = frame(shape, U, T, lift)
    if keep is not None: k = keep(p); p, along, around, n, S = p[k], along[k], around[k], n[k], S[k]
    m = len(p); tone = rng.random(m)
    for layer, (grow, down, mt) in enumerate(((1.0, 0, red), (edge, -.012, gold))):
        local = np.array([(x * w * grow, (s * grow - .02) * long, .2 * (1 - x * x) * (1 - .4 * s) + tip * s + (down / size)) for s, w in LINES for x in COLS])
        v = p[:, None] + (around[:, None] * local[None, :, :1] + along[:, None] * local[None, :, 1:2] + n[:, None] * local[None, :, 2:]) * S[:, None, None]
        q = np.array([(r * 7 + c, r * 7 + c + 1, (r + 1) * 7 + c + 1, (r + 1) * 7 + c) for r in range(5) for c in range(6)])
        f = (q[None] + np.arange(m)[:, None, None] * 42).reshape(-1, 4)
        col = None
        if layer == 0:
            a, b, c = (lin(x) for x in palette); base = a + (b - a) * tone[:, None]; sh = np.array([s for s, _ in LINES for _ in COLS])[None, :, None]
            col = (base[:, None] * (1 - sh * .5) + c * sh * .5).reshape(-1, 3)
        put(f'{name}{layer}', v.reshape(-1, 3), f, mt, col)


def ell(P, c, r):
    x, y, z = (P[k] - c[k] for k in range(3)); k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2); k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cap(P, a, b, r, s=None):
    s = r if s is None else s; a, b = np.array(a, float), np.array(b, float); d = b - a
    h = np.clip(sum((P[k] - a[k]) * d[k] for k in range(3)) / (d @ d), 0, 1)
    return np.sqrt(sum((P[k] - a[k] - d[k] * h) ** 2 for k in range(3))) - (r + (s - r) * h)


def join(k, *f):
    out = f[0]
    for g in f[1:]: h = np.clip(.5 + .5 * (g - out) / k, 0, 1); out = g + (out - g) * h - k * h * (1 - h)
    return out


def cut(k, a, b):
    return -join(k, -a, b)


def sculpt(name, f, lo, hi, voxel, m, color=None):
    import openvdb as vdb
    lo = np.array(lo, float); n = np.ceil((np.array(hi) - lo) / voxel).astype(int); P = np.stack(np.meshgrid(*(lo[k] + np.arange(n[k]) * voxel for k in range(3)), indexing='ij'))
    g = vdb.FloatGrid(voxel * 3); g.gridClass = vdb.GridClass.LEVEL_SET; g.copyFromArray(np.clip(f(P), -voxel * 3, voxel * 3).astype('f'))
    v, q = g.convertToQuads(0.0); v = v * voxel + lo
    return put(name, v, q[:, ::-1].astype(int), m, color(v) if color else None)


def orb(name, at, r, m, sides=40):
    r = (r,) * 3 if np.isscalar(r) else r
    class E:
        def at(s, u, t, lift=0): a = np.asarray(u) * math.pi; return np.stack([at[0] + r[0] * np.sin(a) * np.sin(t), at[1] - r[1] * np.sin(a) * np.cos(t), at[2] + r[2] * np.cos(a)], -1)
    return skin(name, E(), m, sides // 2 + 1, sides)


def mat(name, *a, **k):
    old = bpy.data.materials.get(name)
    if old: return old
    m = plain(name, *a, **k); t = m.node_tree; b = t.nodes['Principled BSDF']
    if k.get('emit', 0) > 1: return m
    s = b.inputs['Base Color']; src = s.links[0].from_socket if s.links else None
    ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .32; ao.samples = 8
    sh = t.nodes.new('ShaderNodeMix'); sh.data_type = 'RGBA'; sh.blend_type = 'MULTIPLY'; sh.inputs['Factor'].default_value = 1
    ra = t.nodes.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].color = ((.30, .10, .16, 1) if name not in ('skin', 'white', 'iris', 'teethw') else (.86, .50, .42, 1)); ra.color_ramp.elements[0].position = .12; ra.color_ramp.elements[1].color = (1, 1, 1, 1); ra.color_ramp.elements[1].position = .78
    t.links.new(ao.outputs['AO'], ra.inputs[0])
    A, B = [i for i in sh.inputs if i.type == 'RGBA'][:2]
    if src: t.links.new(src, A)
    else: A.default_value = s.default_value
    t.links.new(ra.outputs[0], B)
    b.inputs['Roughness'].default_value = max(b.inputs['Roughness'].default_value, .62 if name not in ('gold', 'white', 'iris', 'ink', 'mirror', 'shard') else .4); b.inputs['Coat Weight'].default_value *= .35
    out = [o for o in sh.outputs if o.type == 'RGBA'][0]
    if name not in ('white', 'iris', 'ink', 'teethw', 'mirror', 'glint'):
        co = t.nodes.new('ShaderNodeTexCoord'); no = t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 7; no.inputs['Detail'].default_value = 2; no.inputs['Distortion'].default_value = 1.6
        pr = t.nodes.new('ShaderNodeValToRGB'); e = pr.color_ramp.elements; d = {'skin': .22, 'tuft': .45, 'lacquer': .7, 'gold': .6}.get(name, .8)
        for pos, v in ((.40, 1 - .20 * d), (.46, 1.0), (.57, 1.0), (.62, 1 + .16 * d)):
            x = e.new(pos); x.color = (v, v, v * (1 - (v > 1) * .06), 1)
        e.remove(e[0]); e.remove(e[-1])
        mu = t.nodes.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs['Factor'].default_value = 1; mu.clamp_result = False; X, Y = [i for i in mu.inputs if i.type == 'RGBA'][:2]
        t.links.new(co.outputs['Object'], no.inputs['Vector']); t.links.new(no.outputs[0], pr.inputs[0]); t.links.new(out, X); t.links.new(pr.outputs[0], Y); out = [o for o in mu.outputs if o.type == 'RGBA'][0]
        bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .35 * d; bu.inputs['Distance'].default_value = .03; t.links.new(no.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], b.inputs['Normal'])
    geo = t.nodes.new('ShaderNodeNewGeometry'); edge = t.nodes.new('ShaderNodeMapRange'); edge.inputs[1].default_value, edge.inputs[2].default_value, edge.inputs[3].default_value, edge.inputs[4].default_value = .52, .62, 0, (.05 if name in ('hair', 'shard', 'skin', 'flameg', 'redc') else .26)
    t.links.new(geo.outputs['Pointiness'], edge.inputs[0])
    li = t.nodes.new('ShaderNodeMix'); li.data_type = 'RGBA'; A2, B2 = [i for i in li.inputs if i.type == 'RGBA'][:2]; B2.default_value = (1, .93, .75, 1)
    t.links.new(edge.outputs[0], li.inputs[0]); t.links.new(out, A2); t.links.new([o for o in li.outputs if o.type == 'RGBA'][0], s)
    return m

RING = [(0, .7), (.14, .92), (.3, 1), (.5, 1), (.68, .88), (.82, .66), (.92, .42), (.98, .2), (1, .04)]


def tufts(name, p, d, L, W, root, tip, droop=.3, flat=.8, curl=0, bias=1.1):
    n = len(p); curl = np.broadcast_to(curl, (n,)); g = np.array([0, 0, -1.]); side = unit(np.cross(d, g + rng.normal(size=(n, 3)) * .05)); up = np.cross(side, d); K = 12
    a, b = lin(root), lin(tip); vary = rng.uniform(.93, 1.05, (n, 1)); V, C = [], []
    for t, w in RING:
        c = p + d * (L * t)[:, None] + g * (droop * L * t * t)[:, None] + side * (curl * L * (t * t - .35 * t))[:, None]; e = t ** bias
        for k in range(K): V.append(c + (side * math.cos(k * TAU / K) + up * math.sin(k * TAU / K) * flat) * (W * w)[:, None]); C.append((a + (b - a) * e) * vary)
    v = np.stack(V, 1).reshape(-1, 3); c = np.stack(C, 1).reshape(-1, 3); R = len(RING)
    q = np.array([(l * K + k, l * K + (k + 1) % K, l * K + K + (k + 1) % K, l * K + K + k) for l in range(R - 1) for k in range(K)])
    return put(name, v, (q[None] + np.arange(n)[:, None, None] * K * R).reshape(-1, 4), mat('tuft', rough=.55, sheen=.15, painted=True), c)


def spread(p, gap):
    order = rng.permutation(len(p))[:5000]; kept = []
    left = p[order]; ids = order
    while len(left): kept.append(ids[0]); far = np.linalg.norm(left - left[0], axis=1) > gap; left, ids = left[far], ids[far]
    return np.array(kept)


def fur(name, p, way, length, root, tip, droop=.5, wild=.25, width=None, m=None, kink=0, fat=1.0, gap=1.0, bias=1.1):
    p, way = np.asarray(p, float), np.asarray(way, float); L = np.broadcast_to(np.asarray(length, float), (len(p),)); s = float(L.mean())
    k = spread(p, s * .33 * gap); L = L[k] * rng.uniform(.92, 1.12, len(k)) * 1.12; d = unit(unit(way[k]) + wild * .3 * rng.normal(size=(len(k), 3)))
    return tufts(name, p[k] - d * L[:, None] * .12, d, L, np.full(len(k), s * .27 * fat) * rng.uniform(.85, 1.15, len(k)), root, tip, droop * .8, curl=rng.choice([-1, 1], len(k)) * rng.uniform(.12, .34, len(k)), bias=bias)


def band(name, shape, u0, u1, n, length, root, tip, droop=.6, lean=.4, **k):
    u, t = rng.uniform(u0, u1, n), rng.uniform(0, TAU, n); p, along, _, nn = frame(shape, u, t)
    return fur(name, p, nn + along * lean, length, root, tip, droop, **k)


def pompon(name, at, r, root, tip, n=46):
    i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = math.pi * (1 + 5 ** .5) * i; d = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
    return tufts(name, np.array(at) + d * r * .3, d, np.full(n, r * .82), np.full(n, r * .36), root, tip, .05, 1)


def warp(f, names=('',)):
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.name.startswith(names): continue
        me = o.data; v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); v = f(v.reshape(-1, 3).astype(float)); me.vertices.foreach_set('co', v.astype('f').ravel()); me.update()
