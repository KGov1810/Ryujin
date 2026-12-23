"""Models four pieces of broken ground in Blender and packs them into one grey picture for the game.

blender --background --factory-startup --python scripts/ground.py

Columns: rupture, crater, plates, gash (running along +x). Rows, from the top:
  1. slope across, 0.5 when flat
  2. slope towards the viewer, 0.5 when flat
  3. depth: 1 on untouched ground, above 0.5 in the shade of a slab, below 0.5 inside a crack
"""
import math
import os
import tempfile

import bpy
import numpy as np

OUTPUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'packages', 'client', 'public', 'effects', 'ground.webp')
TILE = 512
FINE = 1024
STEEPEST = 1.4
QUALITY = 82
CRACK_DEPTH = 0.22

axis = (np.arange(FINE) + 0.5) / FINE * 2 - 1
X, Z = np.meshgrid(axis, axis)
AWAY = np.hypot(X, Z)


def smooth(low, high, value):
    share = np.clip((value - low) / (high - low), 0, 1)
    return share * share * (3 - 2 * share)


def grain(rng):
    total = np.zeros_like(X)
    for pace in (4, 9, 19, 37):
        for _ in range(3):
            turn = rng.uniform(0, math.tau)
            total += np.sin((X * math.cos(turn) + Z * math.sin(turn)) * pace + rng.uniform(0, math.tau)) / pace
    return total


def walk(rng, cracks, at, heading, length, width, forks=2):
    steps = max(2, int(length / 0.055))
    for step in range(steps):
        turned = heading + rng.normal(0, 0.42)
        end = at + rng.uniform(0.7, 1.3) * length / steps * np.array([math.cos(turned), math.sin(turned)])
        left = 1 - (step + 1) / steps
        cracks.append((at, end, width * (1 - step / steps) + 0.003, width * left + 0.003))
        if forks and step and rng.random() < 0.26:
            walk(rng, cracks, end, turned + rng.choice([-1, 1]) * rng.uniform(0.5, 0.95), length * left * 0.55, width * left * 0.65, forks - 1)
        at = end


def inside(cracks):
    """How far each point lies inside the nearest crack; negative outside."""
    best = np.full_like(X, -1.0)
    for start, end, first, last in cracks:
        reach = 0.16
        low, high = np.minimum(start, end) - reach, np.maximum(start, end) + reach
        (left, right), (top, bottom) = np.searchsorted(axis, [low[0], high[0]]), np.searchsorted(axis, [low[1], high[1]])
        x, z = X[top:bottom, left:right] - start[0], Z[top:bottom, left:right] - start[1]
        along = end - start
        share = np.clip((x * along[0] + z * along[1]) / max(1e-9, along @ along), 0, 1)
        gap = first + (last - first) * share - np.hypot(x - share * along[0], z - share * along[1])
        best[top:bottom, left:right] = np.maximum(best[top:bottom, left:right], gap)
    return best


def slabs(rng, count):
    """Splits the ground into stones: the stone each point belongs to, its distance to the seam, and the stones' centres."""
    side = math.ceil(math.sqrt(count))
    grid = np.stack(np.meshgrid(np.arange(side), np.arange(side)), -1).reshape(-1, 2)
    centres = (grid + 0.5 + rng.uniform(-0.42, 0.42, grid.shape)) / side * 2 - 1
    first, second = np.full_like(X, 9.0), np.full_like(X, 9.0)
    owner, other = np.zeros(X.shape, int), np.zeros(X.shape, int)
    for index, (x, z) in enumerate(centres):
        away = np.hypot(X - x, Z - z)
        nearer = away < first
        other = np.where(nearer, owner, np.where(away < second, index, other))
        second = np.where(nearer, first, np.minimum(second, away))
        owner = np.where(nearer, index, owner)
        first = np.where(nearer, away, first)
    between = np.hypot(*(centres[owner] - centres[other]).transpose(2, 0, 1))
    return owner, (second**2 - first**2) / np.maximum(2 * between, 1e-6), centres


def tilted(rng, owner, seam, centres, lifted, lean, rise):
    count = len(centres)
    slope = rng.normal(0, lean, (count, 2))
    height = rng.uniform(0.2, 1, count) * rise
    top = height[owner] + slope[owner, 0] * (X - centres[owner, 0]) + slope[owner, 1] * (Z - centres[owner, 1])
    return lifted[owner] * (top - rise * 0.9 * (1 - smooth(0, 0.009, seam)))


def rupture(rng):
    cracks = []
    for index in range(8):
        heading = (index + rng.normal(0, 0.17)) / 8 * math.tau
        walk(rng, cracks, np.array([math.cos(heading), math.sin(heading)]) * 0.05, heading, rng.uniform(0.72, 0.9), 0.036)
    depth = inside(cracks)
    owner, seam, centres = slabs(rng, 330)
    spots = np.clip(((centres + 1) / 2 * FINE).astype(int), 0, FINE - 1)
    near = np.clip(1 + depth[spots[:, 1], spots[:, 0]] / 0.12, 0, 1) * (np.hypot(*centres.T) < 0.86)
    return tilted(rng, owner, seam, centres, near, 0.4, 0.05), depth


def crater(rng):
    rough = grain(rng)
    away = AWAY + rough * 0.05
    owner, seam, centres = slabs(rng, 240)
    far = np.hypot(*centres.T)
    crown = np.where((far > 0.42) & (far < 0.8), 1 - np.abs(far - 0.58) / 0.28, 0).clip(0, 1)
    height = 0.12 * np.exp(-(((away - 0.52) / 0.1) ** 2)) - 0.3 * (1 - smooth(0.05, 0.5, away)) + tilted(rng, owner, seam, centres, crown, 0.55, 0.06)
    cracks = []
    for index in range(9):
        heading = (index + rng.normal(0, 0.2)) / 9 * math.tau
        walk(rng, cracks, np.array([math.cos(heading), math.sin(heading)]) * 0.36, heading, rng.uniform(0.28, 0.55), 0.02, 1)
    return height, np.maximum(inside(cracks), (0.3 - AWAY - rough * 0.16) * 0.16)


def plates(rng):
    owner, seam, centres = slabs(rng, 95)
    edge = 0.84 + grain(rng) * 0.25
    kept = smooth(0.0, 0.12, edge - AWAY)
    stays = (np.hypot(*centres.T) < 0.8).astype(float)
    width = 0.034 * (0.45 + 0.55 * rng.random(len(centres))[owner]) * kept
    return tilted(rng, owner, seam, centres, stays, 0.22, 0.05) * kept, np.where(kept > 0, width - seam, -1)


def gash(rng):
    cracks, at = [], np.array([-0.88, 0.0])
    steps = 26
    for step in range(steps):
        middle = math.sin(math.pi * (step + 0.5) / steps)
        end = np.array([-0.88 + 1.76 * (step + 1) / steps, rng.normal(0, 0.022) * middle])
        cracks.append((at, end, 0.075 * math.sin(math.pi * step / steps) ** 0.7 + 0.003, 0.075 * abs(math.sin(math.pi * (step + 1) / steps)) ** 0.7 + 0.003))
        if 2 < step < steps - 3 and rng.random() < 0.5:
            walk(rng, cracks, end, rng.choice([-1, 1]) * rng.uniform(0.5, 1.1), rng.uniform(0.12, 0.26), 0.016, 1)
        at = end
    depth = inside(cracks)
    owner, seam, centres = slabs(rng, 420)
    spots = np.clip(((centres + 1) / 2 * FINE).astype(int), 0, FINE - 1)
    near = np.clip(1 + depth[spots[:, 1], spots[:, 0]] / 0.11, 0, 1)
    lips = 0.07 * np.exp(-((depth / 0.05) ** 2)) * (depth > -0.15)
    return lips + tilted(rng, owner, seam, centres, near, 0.5, 0.045), depth


def shade(height):
    """Light left on each point under an even sky, rendered by Cycles from straight above."""
    scene = bpy.context.scene
    points = np.stack([X, -Z, height], -1).astype(np.float32)
    index = np.arange(FINE * FINE).reshape(FINE, FINE)
    faces = np.stack([index[1:, :-1], index[1:, 1:], index[:-1, 1:], index[:-1, :-1]], -1).reshape(-1)
    mesh = bpy.data.meshes.new('ground')
    mesh.vertices.add(FINE * FINE)
    mesh.vertices.foreach_set('co', points.ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index', faces)
    mesh.polygons.add(faces.size // 4)
    mesh.polygons.foreach_set('loop_start', np.arange(0, faces.size, 4))
    mesh.update()
    clay = bpy.data.materials.new('clay')
    clay.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1)
    clay.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
    mesh.materials.append(clay)
    ground = bpy.data.objects.new('ground', mesh)
    scene.collection.objects.link(ground)
    path = os.path.join(tempfile.gettempdir(), 'ryujin-ground.exr')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(ground)
    picture = bpy.data.images.load(path)
    values = np.array(picture.pixels[:], np.float32).reshape(TILE, TILE, 4)[::-1, :, 0].repeat(2, 0).repeat(2, 1)
    bpy.data.images.remove(picture)
    os.remove(path)
    return np.clip(values / np.percentile(values, 98), 0, 1)


def prepare():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    camera = bpy.data.cameras.new('camera')
    camera.type, camera.ortho_scale = 'ORTHO', 2
    scene.camera = bpy.data.objects.new('camera', camera)
    scene.camera.location = (0, 0, 4)
    scene.collection.objects.link(scene.camera)
    scene.world = bpy.data.worlds.new('sky')
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = TILE
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.view_settings.view_transform = 'Raw'


def halve(values):
    return values.reshape(TILE, 2, TILE, 2).mean((1, 3))


def tile(make, seed):
    rng = np.random.default_rng(seed)
    height, depth = make(rng)
    frame = smooth(0.97, 0.92, np.maximum(np.abs(X), np.abs(Z)))
    height = height * frame
    crack = np.clip(depth / 0.036, 0, 1) * frame
    height = height + grain(rng) * 0.012 * smooth(0.95, 0.6, AWAY)
    light = shade(height - CRACK_DEPTH * smooth(0, 0.5, crack))
    towards, across = np.gradient(height, axis[1] - axis[0])
    broken = crack > 0
    value = np.where(broken, 0.46 * (1 - crack), 0.54 + 0.46 * light)
    slopes = [np.where(broken, 0.5, 0.5 + 0.5 * np.clip(slope / STEEPEST, -1, 1)) for slope in (across, towards)]
    rows = [slopes[0], slopes[1], 1 - (1 - value) * frame]
    return np.concatenate([halve(row) for row in rows], 0)


prepare()
sheet = np.concatenate([tile(make, seed) for make, seed in ((rupture, 11), (crater, 5), (plates, 8), (gash, 3))], 1)
high, wide = sheet.shape
picture = bpy.data.images.new('sheet', wide, high, alpha=False)
picture.colorspace_settings.name = 'Non-Color'
picture.pixels.foreach_set(np.stack([sheet, sheet, sheet, np.ones_like(sheet)], -1)[::-1].astype(np.float32).ravel())
settings = bpy.context.scene.render.image_settings
settings.file_format, settings.color_mode, settings.quality = 'WEBP', 'RGB', QUALITY
os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
picture.save_render(OUTPUT, scene=bpy.context.scene)
print('GROUND', wide, high, os.path.getsize(OUTPUT))
