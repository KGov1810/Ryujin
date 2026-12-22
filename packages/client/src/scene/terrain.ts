import { buildableCells, fromOffset, hexKey } from '@ryujin/sim';
import type { Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { V, curvedCone, glow, mesh, rock, seeded, solid } from '../models/parts.ts';
import { bake, glowMaterial, litMaterial } from './bake.ts';
import type { BakedModel } from './bake.ts';
import { hexToWorld } from './units.ts';

const PATH_DROP = 0.12;
const SIDE_MARGIN = 5;
const DEPTH_MARGIN = 10;
const colors = {
  grass: ['#8fbf5f', '#86b657', '#97c768'],
  path: ['#e3c493', '#dcbb88'],
  wild: ['#5d8f52', '#568649', '#649758'],
};

function pine(shade: string, tip: string): BakedModel {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.5, 5), solid('#6b4a34'));
  trunk.position.y = 0.25;
  g.add(trunk);
  [[0.62, 0.8, 0.62, shade], [0.48, 0.7, 1.06, shade], [0.32, 0.6, 1.5, tip]].forEach(([radius, height, y, color]) => {
    const cone = mesh(new THREE.ConeGeometry(radius as number, height as number, 7), solid(color as string));
    cone.position.y = y as number;
    cone.rotation.y = (y as number) * 2;
    g.add(cone);
  });
  return bake(g);
}

function blossom(): BakedModel {
  const g = new THREE.Group();
  g.add(curvedCone(V(0, 0, 0), V(0.15, 1, 0), V(-0.1, 0, 0.1), 1.15, 0.12, '#5a3f38'));
  [[0, 1.15, 0, 0.5], [0.38, 0.95, 0.15, 0.36], [-0.34, 1.0, -0.12, 0.38], [0.05, 1.45, 0.1, 0.34]].forEach(([x, y, z, r], i) => g.add(rock(V(x!, y!, z!), r!, solid(i % 2 ? '#f7b9cb' : '#f3a3ba'), i + 3)));
  return bake(g);
}

function boulder(): BakedModel {
  return bake(new THREE.Group().add(rock(V(0, 0.18, 0), 0.46, solid('#8d8f93'), 4), rock(V(0.36, 0.1, 0.24), 0.26, solid('#7d7f86'), 8), rock(V(-0.12, 0.52, 0), 0.2, solid('#7f9a55'), 12)));
}

function sanctuary(): BakedModel {
  const g = new THREE.Group();
  const red = '#c8402f';
  const slab = mesh(new THREE.CylinderGeometry(0.86, 0.92, 0.16, 6), solid('#cfc9bd'));
  slab.position.y = 0.02;
  g.add(slab);
  [-0.52, 0.52].forEach((x) => {
    const post = mesh(new THREE.CylinderGeometry(0.075, 0.09, 1.7, 7), solid(red));
    post.position.set(x, 0.9, -0.3);
    const foot = mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.16, 7), solid('#3a2f38'));
    foot.position.set(x, 0.16, -0.3);
    g.add(post, foot);
  });
  const beam = mesh(new THREE.BoxGeometry(1.3, 0.1, 0.12), solid(red));
  beam.position.set(0, 1.38, -0.3);
  const roof = mesh(new THREE.BoxGeometry(1.66, 0.11, 0.24), solid('#3a2f38'));
  roof.position.set(0, 1.78, -0.3);
  const lintel = mesh(new THREE.BoxGeometry(1.5, 0.1, 0.18), solid(red));
  lintel.position.set(0, 1.68, -0.3);
  g.add(beam, roof, lintel);
  const altar = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.34, 6), solid('#a9a397'));
  altar.position.set(0, 0.26, 0.28);
  const egg = mesh(new THREE.IcosahedronGeometry(0.25, 1), glow('#ffd36a'));
  egg.scale.y = 1.3;
  egg.position.set(0, 0.74, 0.28);
  g.add(altar, egg);
  return bake(g);
}

function hunterGate(): BakedModel {
  const g = new THREE.Group();
  [-0.72, 0.72].forEach((x) => {
    const post = curvedCone(V(x, 0, 0), V(0, 1, 0), V(0, 0, 0), 1.9, 0.15, '#5b4636', { rings: 3 });
    const banner = mesh(new THREE.BoxGeometry(0.36, 0.7, 0.04), solid('#7a2436'));
    banner.position.set(x, 1.05, 0.14);
    g.add(post, banner);
  });
  const bar = mesh(new THREE.BoxGeometry(1.7, 0.12, 0.12), solid('#5b4636'));
  bar.position.y = 1.5;
  g.add(bar);
  return bake(g);
}

function scatter(model: BakedModel, spots: { at: THREE.Vector3; scale: number; turn: number }[]): THREE.InstancedMesh {
  const instances = new THREE.InstancedMesh(model.lit, litMaterial(), Math.max(spots.length, 1));
  instances.count = spots.length;
  const matrix = new THREE.Matrix4();
  spots.forEach(({ at, scale, turn }, i) => {
    matrix.compose(at, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(scale, scale, scale));
    instances.setMatrixAt(i, matrix);
  });
  instances.castShadow = true;
  return instances;
}

function place(model: BakedModel, at: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  const lit = new THREE.Mesh(model.lit, litMaterial());
  lit.castShadow = true;
  g.add(lit);
  if (model.glow) g.add(new THREE.Mesh(model.glow, glowMaterial()));
  g.position.copy(at);
  return g;
}

export function createTerrain(level: Level): THREE.Group {
  const terrain = new THREE.Group();
  const random = seeded(17);
  const path = new Set(level.path.map(hexKey));
  const inside = new Set([...buildableCells(level), ...level.obstacles].map(hexKey));
  const cells: { hex: Hex; kind: keyof typeof colors }[] = [];
  for (let row = -DEPTH_MARGIN; row < level.rows + DEPTH_MARGIN; row++) {
    for (let column = -SIDE_MARGIN; column < level.columns + SIDE_MARGIN; column++) {
      const hex = fromOffset(column, row);
      const key = hexKey(hex);
      cells.push({ hex, kind: path.has(key) ? 'path' : inside.has(key) ? 'grass' : 'wild' });
    }
  }
  const tile = new THREE.CylinderGeometry(0.985, 0.985, 0.6, 6).toNonIndexed();
  const tiles = new THREE.InstancedMesh(tile, new THREE.MeshLambertMaterial({ flatShading: true }), cells.length);
  const matrix = new THREE.Matrix4();
  cells.forEach(({ hex, kind }, i) => {
    const at = hexToWorld(hex, -0.3 - (kind === 'path' ? PATH_DROP : 0) + (kind === 'wild' ? random() * 0.1 : 0));
    tiles.setMatrixAt(i, matrix.makeTranslation(at));
    const shades = colors[kind];
    tiles.setColorAt(i, new THREE.Color(shades[Math.trunc(random() * shades.length)]));
  });
  tiles.receiveShadow = true;
  const soil = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#547a41' }));
  soil.position.y = -0.5;
  terrain.add(tiles, soil);

  const spot = (hex: Hex, scale: number) => ({ at: hexToWorld(hex), scale, turn: random() * 6.28 });
  const wild = cells.filter((c) => c.kind === 'wild').map((c) => c.hex);
  const start = level.path[0]!;
  const goal = level.path[level.path.length - 1]!;
  const gate = { q: start.q, r: start.r - 1 };
  const clear = new Set([hexKey(gate), hexKey({ q: start.q + 1, r: start.r - 1 }), hexKey({ q: start.q + 1, r: start.r - 2 }), hexKey({ q: start.q, r: start.r - 2 })]);
  const trees = wild.filter((hex) => !clear.has(hexKey(hex)) && random() < 0.72).map((hex) => spot(hex, 0.75 + random() * 0.45));
  const rocks = level.obstacles.filter((_, i) => i % 3 === 0).map((hex) => spot(hex, 1));
  const bushes = level.obstacles.filter((_, i) => i % 3 === 1).map((hex) => spot(hex, 0.95));
  const pines = level.obstacles.filter((_, i) => i % 3 === 2).map((hex) => spot(hex, 0.95));
  terrain.add(
    scatter(pine('#3f7a4b', '#5a9a5a'), [...trees.filter((_, i) => i % 5 !== 0 && i % 2 === 0), ...pines]),
    scatter(pine('#4a8450', '#6aa862'), trees.filter((_, i) => i % 5 !== 0 && i % 2 === 1)),
    scatter(blossom(), [...trees.filter((_, i) => i % 5 === 0), ...bushes]),
    scatter(boulder(), rocks),
    place(sanctuary(), hexToWorld(goal, -PATH_DROP)),
    place(hunterGate(), hexToWorld(start, -PATH_DROP).add(V(0, 0, -0.8))),
  );
  return terrain;
}
