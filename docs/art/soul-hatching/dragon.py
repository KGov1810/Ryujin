import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import *
coll('dragon')
def ghost(name, base, rim, power=2.2, tex=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); lw = t.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5; p = t.nodes.new('ShaderNodeMath'); p.operation = 'POWER'; p.inputs[1].default_value = power; r = t.nodes.new('ShaderNodeMapRange'); r.inputs[3].default_value, r.inputs[4].default_value = base, rim
    t.links.new(lw.outputs['Facing'], p.inputs[0]); t.links.new(p.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], o.inputs[0]); return m
BODY = ghost('gbody', .20, .75, 1.6); SCALE = ghost('gscale', .16, .62, 1.4); LINE = ghost('gline', .75, 1); HEAD = ghost('ghead', .26, 1, 1.5); FIN = ghost('gfin', .55, 1, .8); EYE = ghost('geye', 1, 1); DARK2 = ghost('gdark', .02, .1)
rad = [(-9.6, .02), (-9.0, .07), (-8, .13), (-6.5, .20), (-4.5, .27), (-2.5, .31), (-1, .31), (-.2, .27), (.35, .25)]
body = Tube([(x, 0, 0, r) for x, r in rad][::-1], 200, side=(0, 0, 1)); skin('body', body, BODY, 200, 32)
kit.rng = np.random.default_rng(2); scales('bs', body, 92, .13, SCALE, LINE, ('#ffffff', '#ffffff', '#808080'), u0=.05, u1=.93, long=1.3, tip=.3)
rg = np.random.default_rng(4); n = 74
x = np.linspace(-.1, -9.2, n); top = np.interp(x, [a for a, _ in rad], [b for _, b in rad]); size = np.interp(x, [-9.2, -7, -2, -.1], [.12, .3, .42, .5])
kit.rng = rg; tufts('mane', np.stack([x, x * 0, top * .85], 1), unit(np.stack([x * 0 - 1.0, rg.normal(size=n) * .15, x * 0 + .85], 1)), size, size * .2, '#ffffff', '#ffffff', .1, .5, .3)
tufts('tail', np.array([[-9.2, 0, 0]] * 9), unit(np.stack([-np.ones(9), rg.normal(size=9) * .1, np.linspace(-.7, .7, 9)], 1)), rg.uniform(.45, .8, 9), np.full(9, .1), '#ffffff', '#ffffff', 0, .5, .4)
for px, sd in ((-1.6, 1), (-1.9, -1), (-5.6, 1), (-5.9, -1)):
    r0 = float(np.interp(px, [a for a, _ in rad], [b for _, b in rad])); y = -.18 * sd
    skin(f'leg{px}', Tube([(px, y, -r0 * .5, .15), (px - .18, y * 1.5, -r0 - .16, .12), (px + .06, y * 1.6, -r0 - .36, .075), (px + .16, y * 1.6, -r0 - .42, .06)], 24), HEAD, 24, 14)
    for q in (-.5, 0, .5): skin(f'claw{px}{q}', Tube([(px + .14, y * 1.6 + q * .1, -r0 - .42, .045), (px + .3, y * 1.6 + q * .2, -r0 - .42 + q * .12, .035), (px + .40, y * 1.6 + q * .25, -r0 - .52 + q * .12, .006)], 12), LINE, 12, 8)
def sym(P): return np.stack([P[0], np.abs(P[1]), P[2]])
def skull(P):
    Q = sym(P)
    f = join(.12, ell(Q, (.55, 0, .06), (.42, .31, .30)), cap(Q, (.7, 0, .06), (1.35, 0, .02), .22, .15), ell(Q, (1.40, .07, .09), (.13, .11, .10)), cap(Q, (.62, .17, .26), (.95, .14, .24), .09, .05))
    return cut(.03, f, ell(Q, (.86, .24, .16), (.11, .10, .075)))
sculpt('skull', skull, (0, -.5, -.4), (1.7, .5, .6), .012, HEAD)
sculpt('jaw', lambda P: join(.08, cap(sym(P), (.55, .08, -.16), (1.2, .03, -.34), .12, .075), ell(sym(P), (1.24, 0, -.33), (.11, .09, .06))), (.2, -.4, -.6), (1.6, .4, .1), .012, HEAD)
for s in (-1, 1):
    orb(f'eye{s}', (.87, s * .22, .165), (.065, .05, .05), EYE, 20)
    skin(f'horn{s}', Tube([(.42, s * .17, .26, .075), (.12, s * .24, .52, .062), (-.28, s * .27, .66, .045), (-.62, s * .24, .86, .008)], 40), LINE, 40, 14); skin(f'tine{s}', Tube([(.0, s * .26, .58, .045), (-.16, s * .30, .84, .03), (-.12, s * .32, 1.0, .006)], 20), LINE, 20, 10)
    skin(f'whisk{s}', Tube([(1.38, s * .15, .0, .034), (1.62, s * .3, -.16, .03), (1.42, s * .4, -.52, .026), (.9, s * .42, -.62, .02), (.45, s * .4, -.82, .006)], 60), LINE, 60, 8)
    for k, (z, l) in enumerate(((.22, .62), (.08, .74), (-.08, .66), (-.22, .5))): tufts(f'ruff{s}{k}', np.array([[.36, s * .24, z]]), unit(np.array([[-1, s * .3, .35 - k * .28]])), np.array([l]), np.array([.13]), '#ffffff', '#ffffff', .1, .5, .3)
for k, a in enumerate((-.4, 0, .4)): tufts(f'beard{k}', np.array([[1.05 - k * .16, 0, -.31 + k * .035]]), unit(np.array([[-.7, a * .3, -.8]])), np.array([.42 - k * .05]), np.array([.08]), '#ffffff', '#ffffff', 0, .6, .4)
for k in range(5): skin(f'tooth{k}', Tube([(1.42 - k * .13, -.12, -.06, .028), (1.43 - k * .13, -.125, -.17 + k * .012, .003)], 8), EYE, 8, 8)
for o in bpy.data.objects:
    if o.name.startswith(('mane', 'tail', 'ruff', 'beard')): o.data.materials.clear(); o.data.materials.append(FIN)
sc = studio(48, 2400, 480); cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'HORIZONTAL'; W = 12.0; cam.data.ortho_scale = W; cam.location = (-4.15, -20, 0.08); cam.rotation_euler = (math.pi / 2, 0, 0); sc.view_settings.exposure = 0; shoot('dragon')
