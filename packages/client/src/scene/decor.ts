import * as THREE from 'three';
import { V } from '../models/parts.ts';
import type { Biome, Crafts, Prop } from './biomes.ts';
import { ball, isShared, limb, mossy, Sculpt } from './props.ts';

const DARK_WOOD = 0.7;
const BIG = 1.35;

function archedBeam(width: number, height: number, depth: number, rise: number, taper = 1): THREE.BufferGeometry {
  const beam = new THREE.BoxGeometry(width, height, depth, 12, 1, 1);
  const position = beam.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const out = (position.getX(i) / width) * 2;
    position.setY(i, position.getY(i) + rise * out * out);
    if (position.getY(i) < rise * out * out) position.setZ(i, position.getZ(i) * taper);
  }
  beam.computeVertexNormals();
  return beam;
}

const round = (radius: number, height: number, foot = radius, sides = 20): THREE.BufferGeometry => new THREE.CylinderGeometry(radius, foot, height, sides);

function stoneDragon(g: Sculpt, side: number, { stone, moss }: Crafts): void {
  const [x, z] = [side * 1.12, 1];
  const look = { color: mossy(stone, moss, 0.86) };
  const at = (points: [number, number, number, number][]): [number, number, number, number][] => points.map(([px, y, pz, r]) => [x + px * side * BIG, y * BIG, z + pz * BIG, r * BIG]);
  g.add(round(0.42, 0.26, 0.48, 16), look, { at: [x, 0.02, z] });
  g.add(limb(at([[0.24, 0.17, -0.12, 0.05], [0.02, 0.22, -0.25, 0.1], [-0.22, 0.24, -0.02, 0.13], [0, 0.28, 0.2, 0.15], [0.2, 0.4, 0, 0.16], [0.04, 0.6, -0.1, 0.14], [-0.08, 0.82, 0.02, 0.11], [-0.04, 0.98, 0.12, 0.09]]), 8, 22), look);
  g.add(ball(0.13 * BIG, 1), look, { at: [x - 0.05 * side * BIG, BIG, z + 0.17 * BIG], scale: [0.85, 0.8, 1.15] });
  g.add(ball(0.08 * BIG, 1), look, { at: [x - 0.06 * side * BIG, 0.95 * BIG, z + 0.32 * BIG], scale: [0.85, 0.7, 1.2] });
  for (const ear of [-1, 1]) g.add(limb(at([[-0.05 + ear * 0.06, 1.07, 0.12, 0.035], [-0.05 + ear * 0.13, 1.2, 0.02, 0.024], [-0.05 + ear * 0.12, 1.32, -0.08, 0.006]]), 5, 4), look);
  for (let i = 0; i < 5; i++) g.add(new THREE.ConeGeometry(0.06, 0.19, 5), look, { at: [x + (0.27 - i * 0.075) * side * BIG, (0.52 + i * 0.12) * BIG, z - 0.1 * BIG - Math.sin(i) * 0.05], turn: [-0.5, 0, -0.7 * side] });
}

export const EGG = V(0, 0.62, 0.56);

export function sanctuary({ crafts }: Biome): THREE.BufferGeometry {
  const g = new Sculpt();
  const { stone, moss, lacquer, roof, gold, flame } = crafts;
  const paving = { color: mossy(stone, moss, 1.3) };
  for (const [radius, y] of [[0.52, 0.03], [0.4, 0.1], [0.27, 0.17]] as const) g.add(round(radius, 0.08, radius * 1.05, 24), paving, { at: [0, y, EGG.z] });
  g.add(round(0.2, 0.12, 0.13, 16), { color: gold }, { at: [0, 0.27, EGG.z] });
  const shell = new THREE.SphereGeometry(0.25, 16, 12);
  g.add(shell, { color: (_, { y, z }) => new THREE.Color(flame).lerp(new THREE.Color(gold), THREE.MathUtils.smoothstep(y * 0.75 + z * 0.66, 0.1, 0.8)).lerp(new THREE.Color('#ffffff'), 0.6 * THREE.MathUtils.smoothstep(y * 0.9 + z * 0.4, 0.88, 1)), glow: 1 }, { at: [0, EGG.y - 0.04, EGG.z], scale: [1, 1.32, 1] });
  for (const x of [-0.66, 0.66]) {
    g.add(round(0.075, 1.6, 0.095, 12), { color: lacquer }, { at: [x, 0.76, -0.2], turn: [0, 0, x > 0 ? 0.045 : -0.045] });
    g.add(round(0.13, 0.2, 0.15, 12), { color: roof }, { at: [x * 1.05, 0.02, -0.2] });
  }
  g.add(new THREE.BoxGeometry(1.62, 0.1, 0.1), { color: lacquer }, { at: [0, 1.22, -0.2] });
  g.add(new THREE.BoxGeometry(0.14, 0.24, 0.12), { color: gold }, { at: [0, 1.4, -0.19] });
  g.add(archedBeam(1.86, 0.12, 0.2, 0.09), { color: lacquer }, { at: [0, 1.54, -0.2] });
  g.add(archedBeam(2.16, 0.12, 0.36, 0.13, 0.7), { color: roof }, { at: [0, 1.65, -0.2] });
  stoneDragon(g, -1, crafts);
  stoneDragon(g, 1, crafts);
  return g.build();
}

export const TORCHES = [V(-1.12, 0.78, 0.2), V(1.12, 0.78, 0.2)];

export function hunterGate({ crafts }: Biome): THREE.BufferGeometry {
  const g = new Sculpt();
  const { timber, lacquer, roof, gold, flame, stone, moss } = crafts;
  const wood = { color: ({ y }: THREE.Vector3) => new THREE.Color(timber).multiplyScalar(DARK_WOOD + y * 0.2) };
  for (const x of [-0.8, 0.8]) {
    g.add(new THREE.BoxGeometry(0.2, 1.8, 0.2), wood, { at: [x, 0.85, 0] });
    g.add(new THREE.BoxGeometry(0.34, 0.22, 0.34), { color: mossy(stone, moss, 1.3) }, { at: [x, 0.02, 0] });
    g.add(new THREE.BoxGeometry(0.34, 0.86, 0.03), { color: ({ y }) => new THREE.Color(lacquer).multiplyScalar(0.62 + y * 0.28) }, { at: [x, 1.05, 0.14] });
    g.add(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14), { color: gold, glow: 0.35 }, { at: [x, 1.15, 0.165], turn: [Math.PI / 2, 0, 0] });
  }
  g.add(new THREE.BoxGeometry(2, 0.13, 0.15), wood, { at: [0, 1.36, 0] });
  g.add(archedBeam(2.2, 0.12, 0.2, 0.05), wood, { at: [0, 1.66, 0] });
  g.add(archedBeam(2.5, 0.12, 0.62, 0.14, 1.25), { color: roof }, { at: [0, 1.79, 0] });
  g.add(archedBeam(2.6, 0.08, 0.14, 0.17), { color: lacquer }, { at: [0, 1.88, 0] });
  for (const { x, y, z } of TORCHES) {
    g.add(round(0.035, 0.8, 0.045, 7), wood, { at: [x, 0.34, z] });
    g.add(new THREE.ConeGeometry(0.075, 0.24, 8), { color: flame, glow: 1 }, { at: [x, y + 0.08, z] });
  }
  return g.build();
}

export const LANTERN_LIGHT = 0.52;

export function lantern({ crafts: { stone, moss, roof, flame } }: Biome): THREE.BufferGeometry {
  const look = { color: mossy(stone, moss, 0.8) };
  return new Sculpt()
    .add(round(0.17, 0.12, 0.2, 10), look, { at: [0, 0.03, 0] })
    .add(round(0.06, 0.3, 0.085, 8), look, { at: [0, 0.22, 0] })
    .add(round(0.17, 0.06, 0.1, 10), look, { at: [0, 0.39, 0] })
    .add(round(0.1, 0.18, 0.1, 8), { color: flame, glow: 1 }, { at: [0, LANTERN_LIGHT, 0] })
    .add(new THREE.ConeGeometry(0.28, 0.18, 10), { color: roof }, { at: [0, 0.69, 0] })
    .add(ball(0.05, 1), { color: roof }, { at: [0, 0.8, 0] })
    .build();
}

export function stoneCircle({ crafts: { stone, moss, magic } }: Biome): THREE.BufferGeometry {
  const g = new Sculpt();
  const light = { color: magic, glow: 1 };
  const flat = (shape: THREE.BufferGeometry, turn = 0, x = 0, z = 0): Sculpt => g.add(shape, light, { at: [x, 0.022, z], turn: [-Math.PI / 2, 0, turn] });
  flat(new THREE.RingGeometry(0.61, 0.655, 40));
  flat(new THREE.RingGeometry(0.4, 0.425, 32));
  for (const turn of [Math.PI / 2, -Math.PI / 2]) flat(new THREE.RingGeometry(0.375, 0.41, 3), turn);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    flat(new THREE.CircleGeometry(0.045, 4), 0, x * 0.51, z * 0.51);
    const tall = 0.42 + (i % 3) * 0.09;
    g.add(ball(0.13, 2, 0.12, i + 40), { color: mossy(stone, moss, 0.8) }, { at: [x * 0.8, tall * 0.4, z * 0.8], turn: [z * 0.1, angle, -x * 0.1], scale: [0.9, tall / 0.26, 0.62] });
    g.add(new THREE.BoxGeometry(0.035, 0.16, 0.02), light, { at: [x * 0.8 - x * 0.09, tall * 0.55, z * 0.8 - z * 0.09], turn: [0, angle, 0] });
  }
  return g.build();
}

export function banner({ crafts: { timber, lacquer, gold } }: Biome): THREE.BufferGeometry {
  const cloth = new THREE.PlaneGeometry(0.52, 0.36, 8, 1);
  const position = cloth.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setZ(i, Math.sin((position.getX(i) + 0.26) * 9) * 0.045);
  cloth.computeVertexNormals();
  const back = cloth.clone();
  back.setIndex([...back.index!.array].reverse());
  return new Sculpt()
    .add(round(0.03, 1.2, 0.045, 7), { color: timber }, { at: [0, 0.56, 0] })
    .add(ball(0.06, 1), { color: gold, glow: 0.5 }, { at: [0, 1.18, 0] })
    .add(cloth, { color: lacquer, glow: 0.25 }, { at: [0.28, 0.95, 0] })
    .add(back, { color: lacquer }, { at: [0.28, 0.95, 0] })
    .add(new THREE.CircleGeometry(0.09, 14), { color: gold, glow: 0.6 }, { at: [0.27, 0.95, 0.055] })
    .build();
}

type Build = (biome: Biome) => THREE.BufferGeometry;
const built = new Map<Build, Map<Biome['id'], THREE.BufferGeometry>>();

export function buildingOf(build: Build, biome: Biome): THREE.BufferGeometry {
  const known = built.get(build) ?? new Map<Biome['id'], THREE.BufferGeometry>();
  built.set(build, known);
  const geometry = known.get(biome.id) ?? build(biome);
  known.set(biome.id, geometry);
  return geometry;
}

export interface Spot {
  at: THREE.Vector3;
  scale: number;
  turn: number;
  tint?: THREE.Color;
}

export function choose(props: readonly Prop[], draw: number): Prop {
  let left = draw * props.reduce((sum, { share }) => sum + share, 0);
  return props.find(({ share }) => (left -= share) < 0) ?? props[props.length - 1]!;
}

export function scatter(geometry: THREE.BufferGeometry, materials: THREE.Material[], spots: readonly Spot[]): THREE.InstancedMesh {
  const instances = new THREE.InstancedMesh(geometry, materials, Math.max(spots.length, 1));
  instances.count = spots.length;
  const matrix = new THREE.Matrix4();
  const up = V(0, 1, 0);
  spots.forEach(({ at, scale, turn, tint }, i) => {
    instances.setMatrixAt(i, matrix.compose(at, new THREE.Quaternion().setFromAxisAngle(up, turn), V(scale, scale, scale)));
    if (tint) instances.setColorAt(i, tint);
  });
  instances.castShadow = true;
  instances.receiveShadow = true;
  return instances;
}

export function discard(root: THREE.Object3D): void {
  root.removeFromParent();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const material of [node.material].flat() as THREE.Material[]) material.dispose();
    if (!isShared(node.geometry)) node.geometry.dispose();
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
}
