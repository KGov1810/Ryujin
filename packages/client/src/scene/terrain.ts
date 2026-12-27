import { enemies, fromOffset } from '@ryujin/sim';
import type { Level } from '@ryujin/sim';
import * as THREE from 'three';
import { V, seeded } from '../models/parts.ts';
import { SCENERY } from './backdrop.ts';
import type { Biome, Prop } from './biomes.ts';
import { buildingOf, choose, EGG, hunterGate, lantern, LANTERN_LIGHT, sanctuary, scatter, stoneCircle, TORCHES } from './decor.ts';
import type { Spot } from './decor.ts';
import { createGround, Marks, noise, PATH_LEVEL, plazaOf, shapeGround, smooth } from './ground.ts';
import type { Area, Land } from './ground.ts';
import { breeze, drift, groundMaterial, halosOf, propMaterials, wispsOf } from './materials.ts';
import type { Halo } from './materials.ts';
import { hexToWorld } from './units.ts';

export { heightAt } from './ground.ts';

const AREA: Area = { x: -15, z: -15, width: 41.5, depth: 45 };
const FLIGHT_MARKS = 0.62;
const FLIGHT_HEIGHT = 0.1;
const TREE_STEP = 1.28;
const LOST_IN_MIST = 0.82;
const PETALS = 70;
const AFLOAT = 60;
const FLOODED = 0.5;
const WIDER = 0.8;
const SIDE = 3;

export interface Terrain {
  object: THREE.Group;
  update(time: number): void;
  height(x: number, z: number): number;
}

function flightLine(level: Level, land: Land): THREE.InstancedMesh | null {
  if (!level.waves.some((wave) => wave.groups.some(({ enemy }) => enemies[enemy].flies))) return null;
  const from = hexToWorld(level.path[0]!);
  const direction = hexToWorld(level.path[level.path.length - 1]!).sub(from);
  const count = Math.trunc(direction.length() / FLIGHT_MARKS) - 1;
  const arrow = (size: number, y: number): number[] => [[0, 0.24], [-0.24, -0.14], [0, -0.02], [0, 0.24], [0, -0.02], [0.24, -0.14]].flatMap(([x, z]) => [x! * size, y, z! * size - (size - 1) * 0.02]);
  const chevron = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute([...arrow(1.42, 0), ...arrow(1, 0.004)], 3))
    .setAttribute('color', new THREE.Float32BufferAttribute([...Array<number>(18).fill(0.02), ...Array<number>(18).fill(1)], 3));
  const marks = new THREE.InstancedMesh(chevron, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false }), count);
  const turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(direction.x, direction.z));
  for (let i = 0; i < count; i++) {
    const at = from.clone().addScaledVector(direction, (i + 1) / (count + 1));
    at.y = Math.max(0, land.height(at.x, at.z)) + FLIGHT_HEIGHT;
    marks.setMatrixAt(i, new THREE.Matrix4().compose(at, turn, V(1, 1, 1)));
  }
  marks.renderOrder = 2;
  return marks;
}

export function mistOver(level: Level, land: Land): (x: number, z: number) => number {
  const foggy = level.rule === 'fog';
  return (x, z) => {
    const wave = noise(x * 0.32 + 7, z * 0.32) * 3.4;
    const edge = land.edge(5.6 + (x - 5.6) * WIDER, z);
    const around = smooth(foggy ? 1.5 : 3.4, foggy ? 6 : 8.6, edge + wave);
    if (!foggy) return around;
    return Math.max(around, 0.12 + 0.3 * smooth(0.42, 0.8, noise(x * 0.55, z * 0.55 + 3)));
  };
}

export function createTerrain(level: Level, biome: Biome): Terrain {
  const object = new THREE.Group();
  const random = seeded(level.path.reduce((sum, { q, r }) => Math.imul(sum, 31) + q * 7 + r, 17));
  const { soil } = biome;
  const land = createGround(level, soil?.relief);
  const plaza = plazaOf(level);
  const gates = [level.path[0]!, ...(level.detour ?? []).slice(0, 1)].map((hex) => hexToWorld(hex, PATH_LEVEL).add(V(0, 0, -0.95)));
  const mist = mistOver(level, land);
  const wild = soil?.wild(level, land) ?? ((x: number, z: number): number => smooth(-0.1, 1.3, land.edge(x, z) + noise(x, z) * 0.7));
  const marks = new Marks(AREA, 4, (x, z) => ({
    path: land.edge(x, z) > 2 && z > 0 ? Infinity : land.pathDistance(x, z),
    shade: 0,
    wild: wild(x, z),
    mist: mist(x, z),
  }));
  const props = propMaterials(marks);
  const spots = new Map<THREE.BufferGeometry, Spot[]>();
  const halos: Halo[] = [];
  const { flame, magic } = biome.crafts;

  const put = (geometry: THREE.BufferGeometry, x: number, z: number, scale = 1, turn = random() * 6.28, shade = 0.5): void => {
    const tone = 0.88 + random() * 0.24;
    const spot = { at: V(x, land.height(x, z), z), scale, turn, tint: new THREE.Color(tone, tone, tone) };
    spots.set(geometry, [...(spots.get(geometry) ?? []), spot]);
    if (shade > 0) marks.shadow(x, z, scale * 0.95, shade);
  };
  const some = (props: Prop[]): THREE.BufferGeometry => choose(props, random()).geometry;
  const isClear = (x: number, z: number, room: number): boolean =>
    land.pathDistance(x, z) > room && Math.hypot(x - plaza.x, z - plaza.z - 0.4) > room + 0.8 && gates.every((gate) => Math.hypot(x - gate.x, z - gate.z) > room + 0.75);
  const light = (x: number, z: number): void => {
    put(buildingOf(lantern, biome), x, z, 1, 0);
    halos.push({ at: V(x, land.height(x, z) + 0.05, z), radius: 1.15, color: flame }, { at: V(x, land.height(x, z) + LANTERN_LIGHT, z + 0.24), radius: 0.4, color: flame });
  };

  level.obstacles.forEach((hex, i) => {
    const { x, z } = hexToWorld(hex);
    if (soil && wild(x, z) > FLOODED) put(soil.pond(), x, z, 1.12);
    else if (i % 3 === 0) put(biome.rocks()[0]!.geometry, x, z, 1.12);
    else put(biome.plants()[i % 3 === 1 ? 0 : 1]!.geometry, x, z, 0.92);
    put(some(biome.shrubs()), x + 0.5, z + 0.3, 0.5);
    put(some(biome.rocks()), x - 0.5, z + 0.25, 0.4);
  });

  for (let row = 0; row < level.rows; row++) {
    const x = row % 2 ? -0.5 : hexToWorld(fromOffset(level.columns - 1, 0)).x + 1.36;
    const z = row * 1.5;
    if (!isClear(x, z, 1)) continue;
    if (row % 4 === 1 || row % 4 === 2) light(x, z);
    else put(some(random() < 0.6 ? biome.shrubs() : biome.rocks()), x, z, 0.7);
  }

  for (let x = AREA.x + 1; x < AREA.x + AREA.width - 1; x += TREE_STEP) {
    for (let z = AREA.z + 1; z < AREA.z + AREA.depth - 1; z += TREE_STEP) {
      const [tx, tz] = [x + (random() - 0.5) * 0.9, z + (random() - 0.5) * 0.9];
      const edge = land.edge(tx, tz);
      const south = tz > level.rows * 1.5 - 1;
      if (edge < (south ? 1.9 : 0.75) || mist(tx, tz) > LOST_IN_MIST || !isClear(tx, tz, 1.15) || random() < (soil?.gaps ?? 0.12)) continue;
      put(some(biome.plants()), tx, tz, 0.82 + random() * 0.4 + smooth(1, 5, edge) * 0.25);
    }
  }
  for (let i = 0; i < 110; i++) {
    const along = random() * 4;
    const out = 0.35 + random() * 1.5;
    const [width, depth] = [12.1, 17];
    const [x, z] = along < 1 ? [-0.87 - out, along * depth - 1] : along < 2 ? [width + out, (along - 1) * depth - 1] : along < 2.7 ? [((along - 2) / 0.7) * width, -1 - out] : [((along - 2.7) / 1.3) * width, 16 + out];
    if (isClear(x!, z!, 0.85)) put(some(random() < 0.68 ? biome.shrubs() : biome.rocks()), x!, z!, 0.5 + random() * 0.5);
  }

  for (let i = 0; i < 420; i++) {
    const [x, z] = [random() * 13.6 - 1.2, random() * 18 - 1.4];
    const away = land.pathDistance(x, z);
    if (soil && wild(x, z) > FLOODED) continue;
    if (away > 0.7 && away < 0.86) put(random() < 0.86 || Math.hypot(x - plaza.x, z - plaza.z) < 1.7 ? some(biome.tufts()) : biome.rocks()[1]!.geometry, x, z, 0.5 + random() * 0.3, random() * 0.6 - 0.3, 0);
    else if (away > 0.9 && noise(x * 0.8, z * 0.8) > 0.55 && !(level.circles ?? []).some((hex) => hexToWorld(hex).distanceTo(V(x, 0, z)) < 0.9)) put(some(biome.tufts()), x, z, 0.6 + random() * 0.4, random() * 0.6 - 0.3, 0);
  }

  if (soil) {
    for (let i = 0; i < AFLOAT; i++) {
      const [x, z] = [random() * 17 - 2.9, random() * 24 - 4.5];
      if (land.edge(x, z) > 1.1 && isClear(x, z, 1.5)) put(soil.pond(), x, z, 0.7 + random() * 0.5, undefined, 0);
    }
    for (const { geometry, x, z, scale, shade } of soil.dress?.(level, land) ?? []) put(geometry, x, z, scale, undefined, shade);
  }

  for (const hex of level.highlands ?? []) {
    const { x, z } = hexToWorld(hex);
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * 6.28 + random() * 0.4;
      const [rx, rz] = [x + Math.sin(angle) * 0.9, z + Math.cos(angle) * 0.9];
      if (land.pathDistance(rx, rz) > 0.75) put(biome.rocks()[i % 3 ? 1 : 0]!.geometry, rx, rz, 0.4 + random() * 0.22);
    }
    marks.shadow(x, z + 0.1, 1.35, 0.35);
  }
  for (const hex of level.circles ?? []) {
    const at = hexToWorld(hex);
    put(buildingOf(stoneCircle, biome), at.x, at.z, 1, 0, 0.35);
    halos.push({ at: at.clone().setY(0.04), radius: 1.7, color: magic });
  }

  const goal = plaza.clone().setY(PATH_LEVEL).add(V(0, 0, -0.5));
  spots.set(buildingOf(sanctuary, biome), [{ at: goal, scale: 1, turn: 0 }]);
  halos.push({ at: goal.clone().add(V(0, 0.16, EGG.z)), radius: 1.5, color: flame }, { at: goal.clone().add(EGG).add(V(0, 0.4, 0.2)), radius: 0.55, color: flame });
  spots.set(buildingOf(hunterGate, biome), gates.map((at) => ({ at, scale: 1, turn: 0 })));
  for (const gate of gates) for (const torch of TORCHES) halos.push({ at: gate.clone().add(torch).add(V(0, 0.3, 0.1)), radius: 0.5, color: flame });

  const ground = new THREE.Mesh(shapeGround(land, AREA), groundMaterial(biome, marks));
  ground.receiveShadow = true;
  object.add(ground);
  const width = hexToWorld(fromOffset(level.columns - 1, 1)).x;
  for (const [geometry, all] of spots) {
    const groups = new Map<string, Spot[]>();
    for (const spot of all) {
      const { x, z } = spot.at;
      const key = x < -SIDE ? `left ${Math.floor(z / 9)}` : x > width + SIDE ? `right ${Math.floor(z / 9)}` : 'middle';
      groups.set(key, [...(groups.get(key) ?? []), spot]);
    }
    for (const group of groups.values()) object.add(scatter(geometry, props, group));
  }
  for (const tuft of biome.tufts()) object.traverse((node) => node instanceof THREE.Mesh && node.geometry === tuft.geometry && (node.castShadow = false));
  object.traverse((node) => node.layers.set(SCENERY));

  const glow = halosOf(halos);
  const wisps = wispsOf(wispSpots(level, biome, land, random), level.rule === 'fog' ? 0.62 : 0.5);
  object.add(glow, wisps);
  if (biome.particle) object.add(drift(biome.particle, V(-3, 0, -5), V(18, 6, 26), PETALS));
  if (soil) object.add(soil.stir(level));
  const flight = flightLine(level, land);
  if (flight) object.add(flight);

  return {
    object,
    height: land.height,
    update(time) {
      breeze.value = time;
      (glow.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.sin(time * 1.7) * 0.08;
      wisps.position.set(Math.sin(time * 0.11) * 0.9, 0, Math.cos(time * 0.08) * 0.6);
    },
  };
}

function wispSpots(level: Level, biome: Biome, land: Land, random: () => number): Halo[] {
  const wisps: Halo[] = [];
  const foggy = level.rule === 'fog';
  for (let i = 0; i < 200 && wisps.length < (foggy ? 30 : 22); i++) {
    const [x, z] = [random() * 24 - 6, random() * 30 - 7];
    const edge = land.edge(x, z);
    if (edge < (foggy && wisps.length % 3 === 0 ? -6 : 2.4) || edge > 6.5) continue;
    if (wisps.some(({ at }) => Math.hypot(at.x - x, at.z - z) < 2)) continue;
    wisps.push({ at: V(x, edge < 1 ? 0.5 : 1.3 + random() * 0.6, z), radius: edge < 1 ? 1.5 : 2 + random() * 1.4, color: biome.mist });
  }
  return wisps;
}
