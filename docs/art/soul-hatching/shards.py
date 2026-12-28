import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cracks import *
build_egg()
order = sorted(range(N), key=lambda k: SEEDS[k][1])[:10]; json.dump([{'at': [round(x, 3) for x in p], 'row': order.index(k) if k in order else k % 10} for k, p in enumerate(SEEDS.tolist())], open(os.path.join(sys.argv[-1], 'shell.json'), 'w')); groups = [[o for o in PARTS['egg'].objects if o.name.startswith(f'sh{k}_')] for k in order] + [[o for o in PARTS['egg'].objects if o.name.startswith(n)] for n in ('sealL', 'sealR')]
from mathutils import Matrix
rg = np.random.default_rng(8); F = 8; G = 1.5; keep = coll('grid')
for r, g in enumerate(groups):
    c = Vector(SEEDS[order[r]] if r < 10 else ((-.2 if r == 10 else .2), -1.1, 1.04)); ax = Vector(unit(rg.normal(size=3) * [1, .35, 1]))
    if r < 10: q = Vector((c - Vector(CORE))); face = q.to_track_quat('-Y', 'Z').inverted().to_matrix().to_4x4()
    else: face = Matrix()
    for f in range(F):
        M = Matrix.Translation((f * G, 0, -r * G)) @ Matrix.Rotation(f * TAU / F, 4, ax) @ face @ Matrix.Scale(1 if r < 10 else 1.25, 4) @ Matrix.Translation(-c)
        for o in g: d = o.copy(); keep.objects.link(d); d.matrix_world = M @ o.matrix_world
for o in PARTS['egg'].objects: o.hide_render = True
sc = studio(96, F * 160, len(groups) * 160); cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = F * G; cx, cz = (F - 1) / 2 * G, -(len(groups) - 1) / 2 * G; cam.location = (cx, -30, cz); cam.rotation_euler = (math.pi / 2, 0, 0)
for l in list(bpy.data.objects):
    if l.type == 'LIGHT': bpy.data.objects.remove(l)
for n, rot, e, col in (('k', (.75, 0, -.6), 3.2, '#ffe6c4'), ('r', (-2.2, 0, .8), 2.6, '#8fb4ff'), ('f', (1.5, 0, .9), .9, '#b99cff')):
    l = bpy.data.lights.new(n, 'SUN'); l.energy = e; l.color = lin(col); o = bpy.data.objects.new(n, l); o.rotation_euler = rot; sc.collection.objects.link(o)
sc.world.node_tree.nodes['Background'].inputs[1].default_value = .5; shoot('shards')
