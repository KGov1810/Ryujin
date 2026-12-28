import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'ryujin-welcome'))
import bpy, bmesh
import numpy as np
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
import kit
from kit import *

PARTS = {}
def coll(name):
    c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[name]
    PARTS[name] = c; return c

def matte(m, rough=.92, metal=0, spec=.12):
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = 0; b.inputs['Sheen Weight'].default_value = 0; b.inputs['Specular IOR Level'].default_value = spec
    return m
def wood(name, tone, size=.62, turn=0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = plain(name, '#ffffff', .95); t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Specular IOR Level'].default_value = .06; L = t.links.new
    def mix(kind, a, c, k=1):
        n = t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = kind; F = n.inputs[0]; A, B = [i for i in n.inputs if i.type == 'RGBA'][:2]
        if isinstance(k, (int, float)): F.default_value = k
        else: L(k, F)
        for x, y in ((a, A), (c, B)):
            if isinstance(x, tuple): y.default_value = x
            else: L(x, y)
        return [o for o in n.outputs if o.type == 'RGBA'][0]
    co = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (size, size, size); mp.inputs['Rotation'].default_value = (0, turn, 0); mp.inputs['Location'].default_value = (.37, .21, .13)
    im = t.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.normpath(os.path.join(HERE, '../../../packages/client/src/icons/cedar.webp')), check_existing=True); im.projection = 'BOX'; im.projection_blend = .15; L(co.outputs['Object'], mp.inputs[0]); L(mp.outputs[0], im.inputs[0])
    ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .26; ao.samples = 8; ar = t.nodes.new('ShaderNodeValToRGB'); ar.color_ramp.elements[0].color = (.09, .035, .02, 1); ar.color_ramp.elements[0].position = .2; ar.color_ramp.elements[1].position = .85; L(ao.outputs['AO'], ar.inputs[0])
    be = t.nodes.new('ShaderNodeBevel'); be.samples = 6; be.inputs['Radius'].default_value = .055; geo = t.nodes.new('ShaderNodeNewGeometry'); dot = t.nodes.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; L(be.outputs[0], dot.inputs[0]); L(geo.outputs['Normal'], dot.inputs[1])
    no = t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 5; no.inputs['Detail'].default_value = 3; L(co.outputs['Object'], no.inputs['Vector']); ad = t.nodes.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = .16; L(no.outputs[0], ad.inputs[0]); L(dot.outputs['Value'], ad.inputs[2])
    ed = t.nodes.new('ShaderNodeMapRange'); ed.inputs[1].default_value, ed.inputs[2].default_value, ed.inputs[3].default_value, ed.inputs[4].default_value = 1.0, 1.055, .85, 0; L(ad.outputs[0], ed.inputs[0])
    c = mix('MULTIPLY', im.outputs[0], (*lin(tone), 1)); c = mix('MULTIPLY', c, ar.outputs[0]); c = mix('MIX', c, (*lin('#2a140b'), 1), ed.outputs[0]); L(c, b.inputs['Base Color'])
    bw = t.nodes.new('ShaderNodeRGBToBW'); L(im.outputs[0], bw.inputs[0]); bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .5; bu.inputs['Distance'].default_value = .025; L(bw.outputs[0], bu.inputs['Height']); L(bu.outputs[0], b.inputs['Normal'])
    return m

def prism(name, n, r, z0, z1, m, bevel=.04, turn=0, at=(0, 0)):
    a = turn + np.arange(n) * TAU / n; R = r / math.cos(math.pi / n) if n < 20 else r
    v = [(at[0] + math.cos(t) * R, at[1] + math.sin(t) * R, z) for z in (z0, z1) for t in a]
    f = [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    o = put(name, v, f, m, smooth=False)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'
    return o

GOLD = matte(mat('gold', '#eaa62e'), .62, .25, .3); GOLD2 = matte(mat('gold2', '#a8641c'), .7, .2, .2)
RED = matte(mat('lacquer', '#b8301f'))
CEDAR = wood('cedar', '#fff2e0')
DARK = wood('darkcedar', '#8f7a70')
BRONZE = matte(mat('bronze', '#8a5a2c'), .7, .3, .2); BURNT = matte(plain('burnt', '#2a140b'), 1, 0, 0)
H = 2.4
EGG = Rows([(H, .01, .01), (H - .06, .24, .24), (H - .26, .47, .47), (H - .62, .70, .70), (H - 1.05, .88, .88), (1.02, .955, .955), (.66, .92, .92), (.34, .74, .74), (.12, .47, .47), (.02, .2, .2), (0, .01, .01)])
CORE = np.array([0, 0, 1.15])

def eggshape():
    n = 17; i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = math.pi * (1 + 5 ** .5) * i + .55
    d = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1) + np.random.default_rng(11).normal(size=(n, 3)) * .11
    return unit(d) * np.array([.95, .95, 1.2]) + CORE
SEEDS = eggshape(); N = len(SEEDS)
def owner(p): return np.argmin(((p[:, None] - SEEDS[None]) ** 2).sum(-1), 1)

def pivot(o, c):
    me = o.data; v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); me.vertices.foreach_set('co', (v.reshape(-1, 3) - np.array(c, 'f')).ravel()); me.update(); o.location = c

def build_egg(detail=1):
    coll('egg')
    SC = matte(mat('scaleM', painted=True)); IN = matte(mat('inner', '#aebbf0')); EDGE = matte(mat('edge', '#12142a'))
    kit.rng = np.random.default_rng(5)
    scales('sc', EGG, 18, .195, SC, EDGE, ('#5a68b4', '#8f9cda', '#2b3474'), u0=.035, u1=.93, long=1.5, tip=.2, edge=1.09)
    layers = [bpy.data.objects[k] for k in ('sc0', 'sc1')]
    for o in layers:
        me = o.data; v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 42, 3); q = np.empty(len(me.polygons) * 4, 'i'); me.polygons.foreach_get('vertices', q); q = q.reshape(-1, 30, 4)[0]
        col = None
        if 'Col' in me.color_attributes: c = np.empty(v.shape[0] * 42 * 4, 'f'); me.color_attributes['Col'].data.foreach_get('color', c); col = c.reshape(-1, 42, 4)[..., :3]
        w = owner(v.mean(1))
        for k in range(N):
            s = w == k
            if s.any(): put(f'sh{k}_{o.name}', v[s].reshape(-1, 3), (q[None] + np.arange(s.sum())[:, None, None] * 42).reshape(-1, 4), me.materials[0], None if col is None else col[s].reshape(-1, 3))
        bpy.data.objects.remove(o)
    for k in range(N):
        bm = bmesh.new(); u, t = np.meshgrid(np.linspace(0.005, .995, 40), np.linspace(0, TAU, 49)[:-1], indexing='ij'); p = EGG.at(u, t).reshape(-1, 3)
        vs = [bm.verts.new(x) for x in p]
        for r in range(39):
            for c in range(48): bm.faces.new((vs[r * 48 + c], vs[(r + 1) * 48 + c], vs[(r + 1) * 48 + (c + 1) % 48], vs[r * 48 + (c + 1) % 48]))
        bm.normal_update()
        for j in range(N):
            if j != k:
                mid = (SEEDS[j] + SEEDS[k]) / 2; bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=mid, plane_no=SEEDS[j] - SEEDS[k], clear_outer=True)
        me = bpy.data.meshes.new(f'sh{k}_b'); bm.to_mesh(me); bm.free(); me.materials.append(IN); me.shade_smooth(); o = bpy.data.objects.new(f'sh{k}_b', me); bpy.context.collection.objects.link(o)
        s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .10; s.offset = 1 if (np.array(me.polygons[0].normal) @ (np.array(me.polygons[0].center) - CORE)) < 0 else -1
    zb = 1.04; arcs = 4
    for k in range(arcs):
        a0 = -math.pi / 2 + .42 + k * (TAU - .84) / arcs; a1 = a0 + (TAU - .84) / arcs
        for j, (dz, rad) in enumerate(((0, .075), (.12, .035), (-.12, .035))):
            pts = [(math.cos(a) * (1.075), math.sin(a) * (1.075), zb + dz, rad) for a in np.linspace(a0, a1, 9)]
            skin(f'band{k}_{j}', Tube(pts, 40, side=(0, 0, 1), flat=.55), GOLD2 if j else GOLD, 40, 12)
    seal(zb)

def seal(zb):
    y = -1.10; font = bpy.data.fonts.load(next(p for p in ('C:/Windows/Fonts/simkai.ttf', 'C:/Windows/Fonts/STXINGKA.TTF', 'C:/Windows/Fonts/YuGothB.ttc', 'C:/Windows/Fonts/msyhbd.ttc', 'C:/Windows/Fonts/simsun.ttc', 'C:/Windows/Fonts/msgothic.ttc') if os.path.exists(p)))
    zig = [(.05, .5), (-.05, .22), (.07, .06), (-.06, -.12), (.04, -.3), (-.03, -.5)]
    def hexa(r): return [(math.sin(a) * r, math.cos(a) * r) for a in (np.arange(6) * TAU / 6)]
    def half(r, side):
        h = hexa(r); mid = [(x * r / .42, z * r / .42) for x, z in ((-.05, .22), (.07, .06), (-.06, -.12), (.04, -.3))]
        v = [h[0]] + ([h[1], h[2]] if side > 0 else [h[5], h[4]]) + [h[3]] + mid[::-1]
        return v, [list(range(len(v)))]
    for side, nm in ((-1, 'sealL'), (1, 'sealR')):
        for r, d, m, tag in ((.42, 0, GOLD, 'g'), (.355, -.045, RED, 'r')):
            v, f = half(r, side); o = put(f'{nm}_{tag}', [(p[0], y + d, zb + p[1]) for p in v], [list(x) for x in f], m, smooth=False)
            s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .07; s.offset = 0; s.use_even_offset = True; b = o.modifiers.new('b', 'BEVEL'); b.width = .014; b.segments = 2; b.limit_method = 'ANGLE'
    cu = bpy.data.curves.new('glyph', 'FONT'); cu.body = '封'; cu.font = font; cu.size = .5; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = .015; cu.offset = .004
    o = bpy.data.objects.new('glyph', cu); bpy.context.collection.objects.link(o); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    c = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', c); c = c.reshape(-1, 3); c[:, :2] -= (c[:, :2].min(0) + c[:, :2].max(0)) / 2
    f = [tuple(p.vertices) for p in me.polygons]; w = np.stack([c[:, 0], y - .088 - c[:, 2], zb + c[:, 1]], 1); G = mat('glyph', '#ffe08a', .35, .6, emit=.35); zx = lambda z: np.interp(z - zb, [p[1] for p in zig[::-1]], [p[0] for p in zig[::-1]])
    for side, nm in ((-1, 'sealL'), (1, 'sealR')):
        k = [p for p in f if (np.mean(w[list(p), 0]) - zx(np.mean(w[list(p), 2]))) * side > 0]; put(f'{nm}_t', w, k, G, smooth=False)

def petals(name, n, r0, r1, z0, z1, width, turn, m, curl=.18, flip=1):
    for k in range(n):
        a = turn + k * TAU / n; c, s = math.cos(a), math.sin(a)
        for lay, (g, off, mt) in enumerate(((1, 0, m), (1.10, -.03, GOLD))):
            V = []; nu, nv = 13, 9
            for i in range(nu):
                u = i / (nu - 1) * (1 if lay == 0 else 1.045); w = width * g * (math.sin(math.pi * min(1, u * .82 + .16)) ** .75) * (1 - max(0, u - .72) * 1.9)
                w = max(w, .004)
                for j in range(nv):
                    x = (j / (nv - 1) * 2 - 1); rr = r0 + (r1 - r0) * math.sin(u * math.pi / 2) + curl * max(0, u - .7) * 1.6 + off - abs(x) ** 2 * w * .42; zz = z0 + (z1 - z0) * u ** 1.15 - off * .3
                    V.append((c * rr - s * x * w, s * rr + c * x * w, zz))
            F = [(i * nv + j, i * nv + j + 1, (i + 1) * nv + j + 1, (i + 1) * nv + j) for i in range(nu - 1) for j in range(nv - 1)]
            o = put(f'{name}_{"f" if math.sin(a) < -.05 else "b"}{k}_{lay}', V, F, mt); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .035; q.offset = -flip

def build_altar():
    coll('altar')
    petals('petA', 10, .52, 1.06, -.12, .44, .30, 0, RED); petals('petB', 10, .60, 1.26, -.16, .22, .33, math.pi / 10, matte(mat('lacquer2', '#8e1a1c')), .22)
    petals('petC', 12, .75, 1.22, -.20, -.52, .29, 0, matte(mat('lacquer3', '#7c1518')), .1, -1)
    prism('cup', 48, .72, -.32, -.02, DARK, .04)
    prism('top', 6, 1.0, -.42, -.24, CEDAR, .05)
    for k in range(36): a = k * TAU / 36; orb(f'bead{k}', (math.cos(a) * 1.0, math.sin(a) * 1.0, -.50), .05, GOLD, 14)
    prism('waist', 6, .84, -1.05, -.42, CEDAR, .03); prism('lip', 6, 1.04, -.66, -.54, DARK, .035)
    for k in range(6):
        a = (k + .5) * TAU / 6; c, s = math.cos(a), math.sin(a); R = .845
        for sd in (-1, 1):
            pts = []
            for q in np.linspace(0, 1, 16): th = q * 4.6; rad = .115 * (1 - q * .72); pts.append((sd * (.17 + math.cos(th) * rad), -.855 + math.sin(th) * rad, .022 + .008 * (1 - q)))
            skin(f'swirl{k}{sd}', Tube([(c * (R + .03) - s * x, s * (R + .03) + c * x, z, r) for x, z, r in pts], 60), BURNT, 60, 8)
        b = k * TAU / 6; skin(f'post{k}', Tube([(math.cos(b) * .95, math.sin(b) * .95, z, r) for z, r in ((-1.1, .06), (-.9, .05), (-.7, .06))], 12), RED, 12, 12)
    prism('plate', 6, 1.22, -1.20, -1.05, CEDAR, .05); prism('plate2', 6, 1.10, -1.30, -1.20, RED, .03)
    for k in range(6):
        b = k * TAU / 6; c, s = math.cos(b), math.sin(b)
        skin(f'leg{k}', Tube([(c * r, s * r, z, w) for r, z, w in ((1.18, -1.22, .13), (1.34, -1.36, .125), (1.28, -1.52, .09), (1.36, -1.60, .10), (1.44, -1.59, .06), (1.47, -1.58, .005))], 30), CEDAR, 30, 14); orb(f'knee{k}', (c * 1.40, s * 1.40, -1.34), .065, GOLD, 16)
    prism('step', 64, 2.05, -1.86, -1.66, CEDAR, .05); prism('step2', 64, 2.5, -2.1, -1.86, DARK, .05)
    skin('stepring', Tube([(math.cos(a) * 2.06, math.sin(a) * 2.06, -1.76, .028) for a in np.linspace(0, TAU, 60)], 200), GOLD, 200, 8)
    for sd in (-1, 1):
        x, y, z = sd * 1.36, -1.02, -1.66
        skin(f'pot{sd}', Rows([(z + .06, .02, .02), (z + .09, .13, .13), (z + .2, .2, .2), (z + .32, .19, .19), (z + .38, .16, .16), (z + .42, .21, .21), (z + .45, .21, .21), (z + .43, .15, .15), (z + .40, .02, .02)], (x, y)), BRONZE, 60, 32)
        for k in range(3): a = k * TAU / 3 + math.pi / 2; skin(f'foot{sd}{k}', Tube([(x + math.cos(a) * r, y + math.sin(a) * r, zz, w) for r, zz, w in ((.12, z + .14, .05), (.17, z + .06, .045), (.18, z, .035))], 12), BRONZE, 12, 10)
        orb(f'ash{sd}', (x, y, z + .40), (.16, .16, .03), mat('ash', '#8c8078', .9), 20)
        for k, (dx, h) in enumerate(((-.055, .36), (0, .44), (.055, .34))): skin(f'stick{sd}{k}', Tube([(x + dx * .6, y, z + .38, .011), (x + dx * 1.5, y, z + .4 + h, .011)], 6), mat('stick', '#7a3b1c', .8), 6, 8); orb(f'tip{sd}{k}', (x + dx * 1.5, y, z + .41 + h), .02, mat('ember', '#ff5a14', emit=1.6), 10)

def build_hall():
    coll('hall')
    f = put('floor', [(-9, -9, -2.1), (9, -9, -2.1), (9, 9, -2.1), (-9, 9, -2.1)], [(0, 1, 2, 3)], wood('floorw', '#6e5a56', .4))
    for k in range(-9, 10): put(f'gap{k}', [(k * .62 - .012, -9, -2.095), (k * .62 + .012, -9, -2.095), (k * .62 + .012, 9, -2.095), (k * .62 - .012, 9, -2.095)], [(0, 1, 2, 3)], mat('ink', '#050305', .9))
    cz, R, y = .92, 2.12, 6.0
    n = 96; a = np.linspace(0, TAU, n, endpoint=False); inner = np.stack([np.cos(a) * R, np.full(n, y), cz + np.sin(a) * R], 1); sq = np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a))); outer = np.stack([np.cos(a) / sq * 8, np.full(n, y), cz + np.sin(a) / sq * 8], 1)
    put('wall', np.vstack([inner, outer]), [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], wood('wallw', '#7a5f55', .34), smooth=False)
    for rr, w, m, d in ((R, .15, RED, 0), (R + .19, .055, GOLD, -.08), (R - .13, .04, GOLD, -.05)): skin(f'ring{rr}', Tube([(math.cos(t) * rr, y - .05 + d, cz + math.sin(t) * rr, w) for t in np.linspace(0, TAU, 60)], 200), m, 200, 14)
    lat = mat('lattice', '#241014', .7)
    def bar(i, p, q, w=.03): skin(f'bar{i}', Tube([(p[0], y + .05, cz + p[1], w), (q[0], y + .05, cz + q[1], w)], 4), lat, 4, 8)
    for k in range(6):
        t = k * TAU / 6 + TAU / 12; u = t + TAU / 6; p = (math.cos(t) * 1.52, math.sin(t) * 1.52); q = (math.cos(u) * 1.52, math.sin(u) * 1.52); bar(f'h{k}', p, q, .038); bar(f'r{k}', p, (math.cos(t) * R, math.sin(t) * R)); m = t + TAU / 12; bar(f'm{k}', (math.cos(m) * 1.32, math.sin(m) * 1.32), (math.cos(m) * R, math.sin(m) * R))
    s = bpy.data.materials.new('sky'); s.use_nodes = True; t = s.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); co = t.nodes.new('ShaderNodeTexCoord'); g = t.nodes.new('ShaderNodeTexGradient'); g.gradient_type = 'SPHERICAL'; mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (0, 0, -cz * .34); mp.inputs['Scale'].default_value = (.34, 0, .34); r = t.nodes.new('ShaderNodeValToRGB'); el = r.color_ramp.elements
    el[0].color = (*lin('#0d1330'), 1); el[1].color = (*lin('#8fa6e8'), 1); x = el.new(.42); x.color = (*lin('#2a3a78'), 1)
    for p, q in ((co.outputs['Object'], mp.inputs[0]), (mp.outputs[0], g.inputs[0]), (g.outputs[0], r.inputs[0]), (r.outputs[0], e.inputs[0]), (e.outputs[0], o.inputs[0])): t.links.new(p, q)
    e.inputs[1].default_value = 1.35; put('sky', [(-3, 7, -2.5), (3, 7, -2.5), (3, 7, 4.5), (-3, 7, 4.5)], [(0, 1, 2, 3)], s)
    for sd in (-1, 1):
        skin(f'col{sd}', Rows([(-2.1, .3, .3), (-2, .3, .3), (6.5, .27, .27)], (sd * 2.2, 3.6)), matte(mat('column', '#8e241c')), 30, 32)
        for z, w in ((-1.95, .36), (-1.7, .33), (3.55, .33), (3.75, .33)): skin(f'cr{sd}{z}', Tube([(sd * 2.2 + math.cos(t) * w, 3.6 + math.sin(t) * w, z, .05) for t in np.linspace(0, TAU, 20)], 60), GOLD, 60, 8)
        x, y0, z = sd * 1.28, 1.7, 3.55
        L = mat('paper', '#ff6a1e', .8, emit=.95); skin(f'lan{sd}', Rows([(z + .36, .16, .16), (z + .3, .26, .26), (z + .1, .36, .36), (z - .1, .36, .36), (z - .3, .26, .26), (z - .36, .16, .16)], (x, y0)), L, 40, 32)
        for q in np.linspace(-.28, .28, 7): rr = float(np.interp(abs(q), [0, .1, .3], [.375, .37, .27])); skin(f'rib{sd}{q:.2f}', Tube([(x + math.cos(t) * rr, y0 + math.sin(t) * rr, z + q, .012) for t in np.linspace(0, TAU, 20)], 50), mat('ribs', '#7a2a12', .7), 50, 6)
        for q in (.39, -.39): prism(f'lc{sd}{q}', 24, .17, z + q - .04, z + q + .04, GOLD, .015, at=(x, y0))
        skin(f'cord{sd}', Tube([(x, y0, z + .4, .015), (x, y0, z + 4, .015)], 6), DARK, 6, 8); skin(f'tas{sd}', Tube([(x, y0, z - .42, .03), (x, y0, z - .55, .06), (x, y0, z - .85, .045)], 12), RED, 12, 12)
        l = bpy.data.lights.new(f'lanl{sd}', 'POINT'); l.energy = 42; l.color = lin('#ff9a4a'); l.shadow_soft_size = .3; q = bpy.data.objects.new(f'lanl{sd}', l); q.location = (x * .95, y0 - .5, z - .5); bpy.context.collection.objects.link(q)
    skin('beam2', Tube([(-6, 3.6, 4.35, .26), (6, 3.6, 4.35, .26)], 6), DARK, 6, 4)

CAM = ((0, -11, 2.05), (0, 0, .22))
def studio(samples, W=1000, Hh=1704, transparent=True):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; bpy.ops.preferences.addon_enable(module='cycles'); pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.film_transparent = transparent; sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = .12; sc.render.use_persistent_data = True
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (*lin('#4a5590'), 1); w.node_tree.nodes['Background'].inputs[1].default_value = .28
    c = coll('lamps')
    def lamp(n, at, to, size, power, color):
        l = bpy.data.lights.new(n, 'AREA'); l.size, l.energy, l.color = size, power, lin(color); o = bpy.data.objects.new(n, l); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); c.objects.link(o)
    lamp('key', (-3.2, -5.6, 5.6), (0, 0, .8), 3.6, 470, '#ffe9cf'); lamp('fill', (4.4, -5.0, 1.0), (0, 0, .6), 4.5, 170, '#cdb6ff'); lamp('rimB', (2.9, 2.7, 3.6), (0, 0, 1.2), 2.2, 210, '#8fb4ff'); lamp('rimW', (-2.9, 2.6, 3.0), (0, 0, 1.0), 2.2, 170, '#8fb4ff'); lamp('back', (0, 5.5, 1.4), (0, 0, 1.0), 2.8, 160, '#9db8ff')
    at, to = CAM; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 24; cam.data.lens = 12 / math.tan(math.radians(38) / 2); cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); c.objects.link(cam); sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = W, Hh; sc.render.resolution_percentage = 100
    return sc
def shoot(name): bpy.context.scene.render.filepath = os.path.join(sys.argv[-1], name + '.png'); bpy.ops.render.render(write_still=True)
