import * as THREE from 'three';
import { V, curvedCone, glow, mesh, rock, solid } from '../models/parts.ts';
import { bake, glowMaterial, litMaterial } from './bake.ts';
import type { BakedModel } from './bake.ts';

export function pine(shade: string, tip: string): BakedModel {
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

export function blossom(): BakedModel {
  const g = new THREE.Group();
  g.add(curvedCone(V(0, 0, 0), V(0.15, 1, 0), V(-0.1, 0, 0.1), 1.15, 0.12, '#5a3f38'));
  [[0, 1.15, 0, 0.5], [0.38, 0.95, 0.15, 0.36], [-0.34, 1.0, -0.12, 0.38], [0.05, 1.45, 0.1, 0.34]].forEach(([x, y, z, r], i) => g.add(rock(V(x!, y!, z!), r!, solid(i % 2 ? '#f7b9cb' : '#f3a3ba'), i + 3)));
  return bake(g);
}

export function boulder(): BakedModel {
  return bake(new THREE.Group().add(rock(V(0, 0.18, 0), 0.46, solid('#8d8f93'), 4), rock(V(0.36, 0.1, 0.24), 0.26, solid('#7d7f86'), 8), rock(V(-0.12, 0.52, 0), 0.2, solid('#7f9a55'), 12)));
}

export function sanctuary(): BakedModel {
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

export function hunterGate(): BakedModel {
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

export function crag(): BakedModel {
  const g = new THREE.Group();
  const cliff = mesh(new THREE.CylinderGeometry(0.9, 0.99, 0.5, 6), solid('#8d9188'));
  cliff.position.y = 0.05;
  const top = mesh(new THREE.CylinderGeometry(0.86, 0.9, 0.08, 6), solid('#a8b48c'));
  top.position.y = 0.3;
  g.add(cliff, top);
  [0.4, 1.9, 3.3, 5.1].forEach((angle, i) => g.add(rock(V(Math.sin(angle) * 0.82, 0.1, Math.cos(angle) * 0.82), 0.17 + (i % 2) * 0.07, solid(i % 2 ? '#7c8079' : '#989c93'), i + 21)));
  return bake(g);
}

export function stoneCircle(): BakedModel {
  const g = new THREE.Group();
  const ring = mesh(new THREE.RingGeometry(0.5, 0.6, 24).rotateX(-Math.PI / 2), glow('#ffd36a'));
  ring.position.y = 0.03;
  g.add(ring);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const stone = mesh(new THREE.BoxGeometry(0.2, 0.42 + (i % 3) * 0.1, 0.13), solid(i % 2 ? '#8f939c' : '#a4a7ae'));
    stone.position.set(Math.sin(angle) * 0.8, 0.2, Math.cos(angle) * 0.8);
    stone.rotation.set(0.06 * (i % 2 ? 1 : -1), angle, 0.05);
    g.add(stone);
  }
  return bake(g);
}

export function banner(): BakedModel {
  const g = new THREE.Group();
  const pole = mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.1, 5), solid('#4a3324'));
  pole.position.y = 0.55;
  const flag = mesh(new THREE.BoxGeometry(0.42, 0.3, 0.03), solid('#c8402f'));
  flag.position.set(0.22, 0.92, 0);
  const seal = mesh(new THREE.CircleGeometry(0.08, 8), solid('#ffd36a'));
  seal.position.set(0.22, 0.92, 0.02);
  g.add(pole, flag, seal);
  return bake(g);
}

export function cairn(): BakedModel {
  return bake(new THREE.Group().add(rock(V(0, 0.14, 0), 0.34, solid('#8d8f93'), 4), rock(V(0.02, 0.42, 0), 0.2, solid('#7d7f86'), 9)));
}

const cache = new Map<() => BakedModel, BakedModel>();
const shared = new Set<THREE.BufferGeometry>();

export function modelOf(build: () => BakedModel): BakedModel {
  const known = cache.get(build);
  if (known) return known;
  const model = build();
  cache.set(build, model);
  shared.add(model.lit);
  if (model.glow) shared.add(model.glow);
  return model;
}

export const darkPine = (): BakedModel => pine('#3f7a4b', '#5a9a5a');
export const lightPine = (): BakedModel => pine('#4a8450', '#6aa862');

export interface Spot {
  at: THREE.Vector3;
  scale: number;
  turn: number;
}

export function scatter(model: BakedModel, spots: readonly Spot[]): THREE.InstancedMesh {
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

export function place(model: BakedModel, at: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  const lit = new THREE.Mesh(model.lit, litMaterial());
  lit.castShadow = true;
  g.add(lit);
  if (model.glow) g.add(new THREE.Mesh(model.glow, glowMaterial()));
  g.position.copy(at);
  return g;
}

export function discard(root: THREE.Object3D): void {
  root.removeFromParent();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const material of [node.material].flat() as THREE.Material[]) material.dispose();
    if (!shared.has(node.geometry)) node.geometry.dispose();
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
}
