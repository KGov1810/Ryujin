import base64
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau


def smooth(low, high, value):
    share = min(1, max(0, (value - low) / (high - low)))
    return share * share * (3 - 2 * share)


def tone(value):
    parts = np.array([int(value[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(parts <= 0.04045, parts / 12.92, ((parts + 0.055) / 1.055) ** 2.4)


def mix(first, second, share):
    a, b = (tone(v) if isinstance(v, str) else np.asarray(v) for v in (first, second))
    return a + (b - a) * min(1, max(0, share))


def linked(mesh):
    thing = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.collection.objects.link(thing)
    return thing


def baked(thing):
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(thing.evaluated_get(graph))
    bpy.data.objects.remove(thing)
    return mesh


def solid(points):
    bm = bmesh.new()
    for point in points:
        bm.verts.new(point)
    result = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in set(result['geom_interior'] + result['geom_unused']) if isinstance(v, bmesh.types.BMVert)], context='VERTS')
    mesh = bpy.data.meshes.new('solid')
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def lump(center, size, seed, rough=0.22, count=70):
    dice = random.Random(seed)
    points = []
    for i in range(count):
        up = 1 - (i + 0.5) / count * 2
        around = i * 2.39996
        out = Vector((math.cos(around) * math.sqrt(1 - up * up), math.sin(around) * math.sqrt(1 - up * up), up))
        swell = 1 + rough * noise.noise(out * 1.3 + Vector((seed * 3.1, 0, seed))) + rough * 0.35 * (dice.random() - 0.5)
        points.append(Vector(center) + Vector(a * b for a, b in zip(out * swell, size)))
    return points


def worn(mesh, voxel, rounds, bumps=0.0, scale=5.0, seed=0.0):
    thing = linked(mesh)
    remesh = thing.modifiers.new('remesh', 'REMESH')
    remesh.mode, remesh.voxel_size = 'VOXEL', voxel
    if rounds:
        soft = thing.modifiers.new('soft', 'SMOOTH')
        soft.factor, soft.iterations = 0.5, rounds
    mesh = baked(thing)
    normals = [v.normal.copy() for v in mesh.vertices]
    for vertex, normal in zip(mesh.vertices, normals):
        at = vertex.co * scale + Vector((seed, seed * 1.7, 0))
        vertex.co += normal * bumps * (noise.noise(at) + 0.5 * noise.noise(at * 2.3))
    mesh.update()
    return mesh


def cells(points, seeds, gap):
    whole = solid(points)
    result = []
    for i, seed in enumerate(seeds):
        bm = bmesh.new()
        bm.from_mesh(whole)
        for j, other in enumerate(seeds):
            if i == j or not bm.verts:
                continue
            way = (other - seed).normalized()
            cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(seed + other) / 2 - way * gap / 2, plane_no=way, clear_outer=True)
            rim = [e for e in cut['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
            if rim:
                bmesh.ops.holes_fill(bm, edges=rim, sides=0)
        mesh = bpy.data.meshes.new('cell')
        bm.to_mesh(mesh)
        bm.free()
        if len(mesh.vertices) > 3:
            result.append(mesh)
    return result


def tube(points, sides=6):
    points = [(Vector(p[:3]), p[3]) for p in points]
    verts, faces = [], []
    for i, (at, radius) in enumerate(points):
        way = (points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]).normalized()
        across = way.cross(Vector((0.3, 0.9, 0.1))).normalized()
        up = way.cross(across)
        for k in range(sides):
            verts.append(at + (across * math.cos(k * TAU / sides) + up * math.sin(k * TAU / sides)) * radius)
            if i:
                a, b = (i - 1) * sides + k, (i - 1) * sides + (k + 1) % sides
                faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(len(verts) - sides, len(verts))))
    mesh = bpy.data.meshes.new('tube')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    return mesh


def grid(rows):
    verts = [p for row in rows for p in row]
    wide = len(rows[0])
    faces = [(r * wide + c, r * wide + c + 1, (r + 1) * wide + c + 1, (r + 1) * wide + c) for r in range(len(rows) - 1) for c in range(wide - 1)]
    mesh = bpy.data.meshes.new('grid')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    if sum(p.normal.z for p in mesh.polygons) < 0:
        mesh.flip_normals()
    return mesh


class Model:
    def __init__(self):
        self.parts = []

    def add(self, mesh, paint, share=1.0, keep=None, cage=None, open=False):
        self.parts.append((mesh, paint, share, keep, cage, open))

    def build(self, name, budget):
        verts, faces = [], []
        for mesh, *_ in self.parts:
            base = len(verts)
            verts += [v.co.copy() for v in mesh.vertices]
            faces += [tuple(base + i for i in p.vertices) for p in mesh.polygons]
        verts += [Vector(p) for p in ((-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0))]
        faces.append((len(verts) - 4, len(verts) - 3, len(verts) - 2, len(verts) - 1))
        around = BVHTree.FromPolygons(verts, faces)
        sizes = []
        kept = []
        for mesh, paint, share, keep, cage, _ in self.parts:
            bm = bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < -0.05 or (keep and not keep(f.calc_center_median(), f.normal))], context='FACES')
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
            small = bpy.data.meshes.new('small')
            bm.to_mesh(small)
            area = sum(f.calc_area() for f in bm.faces) * share
            bm.free()
            if cage:
                tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
                for vertex in cage.vertices:
                    vertex.co = tree.find_nearest(vertex.co)[0]
                small = cage
            sizes.append(0 if cage else area ** 0.75)
            kept.append(small)
        spare = budget
        low = [None] * len(kept)
        order = sorted(range(len(kept)), key=lambda i: (sizes[i] > 0, len(kept[i].polygons)))
        pending = sum(sizes)
        for i in order:
            small = kept[i]
            small.calc_loop_triangles()
            now = len(small.loop_triangles)
            goal = max(8, int(spare * sizes[i] / pending)) if sizes[i] else now
            pending -= sizes[i]
            if now > goal:
                thing = linked(small)
                thing.modifiers.new('tri', 'TRIANGULATE')
                less = thing.modifiers.new('less', 'DECIMATE')
                less.ratio, less.use_collapse_triangulate = goal / now, True
                small = baked(thing)
                small.calc_loop_triangles()
            spare -= len(small.loop_triangles)
            low[i] = small
        place, normal, color, index = [], [], [], []
        for small, (mesh, paint, *_, lit) in zip(low, self.parts):
            tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
            hollow = convexity(mesh)
            base = len(place)
            for vertex in small.vertices:
                near, _, face, _ = tree.find_nearest(vertex.co)
                poly = mesh.polygons[face]
                weights = [1 / (1e-5 + (mesh.vertices[i].co - near).length) for i in poly.vertices]
                way = sum((mesh.vertices[i].normal * w for i, w in zip(poly.vertices, weights)), Vector()).normalized()
                if lit:
                    way = Vector((0.1, -0.35, 0.93))
                edge = sum(hollow[i] * w for i, w in zip(poly.vertices, weights)) / sum(weights)
                tint, glow = paint(vertex.co, way, edge)
                tint = np.asarray(tint, float) * (1 if lit or glow > 0.3 else 0.14 + 0.86 * openness(around, vertex.co, way))
                place.append(tuple(vertex.co))
                normal.append(tuple(way))
                color.append((*np.clip(tint, 0, 1), glow))
            index += [tuple(base + i for i in t.vertices) for t in small.loop_triangles]
        return {'name': name, 'place': np.array(place), 'normal': np.array(normal), 'color': np.array(color), 'index': np.array(index)}


def convexity(mesh):
    total = [Vector() for _ in mesh.vertices]
    count = [0] * len(mesh.vertices)
    for edge in mesh.edges:
        a, b = edge.vertices
        total[a] += mesh.vertices[b].co
        total[b] += mesh.vertices[a].co
        count[a] += 1
        count[b] += 1
    length = sum((mesh.vertices[e.vertices[0]].co - mesh.vertices[e.vertices[1]].co).length for e in mesh.edges) / max(1, len(mesh.edges))
    raw = [(v.co - t / max(1, c)).dot(v.normal) / length for v, t, c in zip(mesh.vertices, total, count)]
    for _ in range(3):
        added = [0.0] * len(raw)
        for edge in mesh.edges:
            a, b = edge.vertices
            added[a] += raw[b]
            added[b] += raw[a]
        raw = [(r + s) / (1 + c) for r, s, c in zip(raw, added, count)]
    return raw


RAYS = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - u * u), math.sin(i * 2.39996) * math.sqrt(1 - u * u), u)) for i in range(40) for u in [1 - (i + 0.5) / 40]]


def openness(tree, at, way):
    turn = Vector((0, 0, 1)).rotation_difference(way)
    start = at + way * 0.02
    free = 0
    for ray in RAYS:
        hit = tree.ray_cast(start, turn @ ray, 0.7)
        free += 1 if hit[0] is None else smooth(0, 0.7, hit[3]) * 0.8
    return free / len(RAYS)


def stone(dark, light, dust, heat=None, dusted=0.55, seed=0.0, tall=0.9):
    def paint(at, way, edge):
        spots = 0.5 + 0.5 * noise.noise(at * 4.2 + Vector((seed, 0, 0)))
        tint = mix(dark, light, -0.1 + 0.42 * max(0, way.z) ** 1.5 + 0.34 * spots + 0.2 * smooth(0, tall, at.z) + 0.12 * max(0, -way.x) + 3 * max(0, edge))
        tint = mix(tint, dust, dusted * smooth(0.6, 0.95, way.z) * smooth(0.42, 0.62, 0.5 + 0.5 * noise.noise(at * 2.6 + Vector((9, seed, 2)))))
        warm = heat(at) if heat else 0
        return mix(tint, '#e8440f', warm * 0.85), 0.75 * warm if warm > 0.35 else 0
    return paint


def prism(sections):
    sides = len(sections[0])
    verts = [p for ring in sections for p in ring]
    faces = [((r - 1) * sides + k, (r - 1) * sides + (k + 1) % sides, r * sides + (k + 1) % sides, r * sides + k) for r in range(1, len(sections)) for k in range(sides)]
    faces.append(tuple(range(len(verts) - sides, len(verts))))
    mesh = bpy.data.meshes.new('prism')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    return mesh


def shown(data, at, scale=1.0):
    mesh = bpy.data.meshes.new(data['name'])
    mesh.from_pydata([Vector(p) for p in data['place']], [], [tuple(int(i) for i in t) for t in data['index']])
    paint = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    paint.data.foreach_set('color', data['color'].astype('f').ravel())
    mesh.shade_smooth()
    mesh.normals_split_custom_set_from_vertices([Vector(n) for n in data['normal']])
    look = bpy.data.materials.get('prop')
    if not look:
        look = bpy.data.materials.new('prop')
        look.use_nodes = True
        tree = look.node_tree
        tree.nodes.clear()
        tint = tree.nodes.new('ShaderNodeVertexColor')
        tint.layer_name = 'Col'
        flat, bright, blend, out = (tree.nodes.new(kind) for kind in ('ShaderNodeBsdfDiffuse', 'ShaderNodeEmission', 'ShaderNodeMixShader', 'ShaderNodeOutputMaterial'))
        bright.inputs['Strength'].default_value = 1.15
        for node in (flat, bright):
            tree.links.new(tint.outputs['Color'], node.inputs['Color'])
        tree.links.new(tint.outputs['Alpha'], blend.inputs[0])
        tree.links.new(flat.outputs[0], blend.inputs[1])
        tree.links.new(bright.outputs[0], blend.inputs[2])
        tree.links.new(blend.outputs[0], out.inputs[0])
    mesh.materials.append(look)
    thing = linked(mesh)
    thing.location, thing.scale = at, (scale,) * 3
    return thing


def stage(wide, high, span, floor):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising = 48, True
    scene.render.resolution_x, scene.render.resolution_y = wide, high
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.6, 0.7, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.5
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.color, sun.data.angle = 3.4, (1, 0.92, 0.84), 0.05
    sun.rotation_euler = (0.75, 0.25, -0.6)
    scene.collection.objects.link(sun)
    ground = bpy.data.meshes.new('ground')
    ground.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
    earth = bpy.data.materials.new('earth')
    earth.use_nodes = True
    earth.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*tone(floor), 1)
    earth.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
    ground.materials.append(earth)
    linked(ground)
    eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    eye.data.type, eye.data.ortho_scale = 'ORTHO', span
    slope = 1.0
    eye.location = Vector((0, -math.cos(slope), math.sin(slope))) * 20
    eye.rotation_euler = (math.pi / 2 - slope, 0, 0)
    scene.collection.objects.link(eye)
    scene.camera = eye


def packed(data):
    span = float(np.abs(data['place']).max())
    flip = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    text = lambda a, kind: base64.b64encode(a.astype(kind).tobytes()).decode()
    linear = data['color'][:, :3]
    shade = np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)
    return {
        'span': round(span, 4),
        'place': text(np.round(flip(data['place']) / span * 32767), '<i2'),
        'normal': text(np.round(flip(data['normal']) * 127), 'i1'),
        'color': text(np.round(np.concatenate([shade, data['color'][:, 3:]], 1) * 255), 'u1'),
        'index': text(data['index'], '<u2'),
    }


def carve(models, biome, earth='#24262f', columns=4, span=8.4, size=(1600, 900)):
    output = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'packages', 'client', 'src', 'scene', f'{biome}-props.ts')
    picture = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else None
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = {}
    for build in models:
        data = build()
        made[data['name']] = data
        print(data['name'], len(data['index']), 'triangles', flush=True)
    for thing in list(bpy.data.objects):
        bpy.data.objects.remove(thing)
    with open(output, 'w', encoding='utf-8', newline='\n') as file:
        file.write(f"import type {{ Carving }} from './props.ts';\n\nexport const {biome}Props = {{\n")
        for name, data in made.items():
            file.write(f'  {name}: {{\n')
            for key, value in packed(data).items():
                file.write(f'    {key}: {value!r},\n')
            file.write('  },\n')
        file.write('} satisfies Record<string, Carving>;\n')
    if picture:
        stage(*size, span, earth)
        rows = math.ceil(len(made) / columns)
        wide = span / columns
        high = span * size[1] / size[0] / rows / 0.84
        for i, data in enumerate(made.values()):
            shown(data, ((i % columns - (columns - 1) / 2) * wide, ((rows - 1) / 2 - i // columns) * high - 0.35, 0))
        bpy.context.scene.render.filepath = os.path.abspath(picture)
        bpy.ops.render.render(write_still=True)
