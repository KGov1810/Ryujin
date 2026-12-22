import { buildableCells, enemies, fromOffset, hexKey, isHighland } from '@ryujin/sim';
import type { Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { V, seeded } from '../models/parts.ts';
import { blossom, boulder, crag, darkPine, hunterGate, lightPine, modelOf, place, sanctuary, scatter, stoneCircle } from './decor.ts';
import { hexToWorld } from './units.ts';

const PATH_DROP = 0.12;
const HIGHLAND_RISE = 0.34;
const SIDE_MARGIN = 5;
const DEPTH_MARGIN = 10;
const FLIGHT_MARKS = 0.55;
const colors = {
  grass: ['#8fbf5f', '#86b657', '#97c768'],
  path: ['#e3c493', '#dcbb88'],
  wild: ['#5d8f52', '#568649', '#649758'],
};

export function heightAt(level: Level, hex: Hex): number {
  return isHighland(level, hex) ? HIGHLAND_RISE : 0;
}

function flightLine(level: Level): THREE.InstancedMesh | null {
  if (!level.waves.some((wave) => wave.groups.some(({ enemy }) => enemies[enemy].flies))) return null;
  const from = hexToWorld(level.path[0]!, 0.06);
  const to = hexToWorld(level.path[level.path.length - 1]!, 0.06);
  const direction = to.clone().sub(from);
  const count = Math.trunc(direction.length() / FLIGHT_MARKS) - 1;
  const chevron = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.2, -0.19, 0, -0.13, 0, 0, -0.03, 0, 0, 0.2, 0, 0, -0.03, 0.19, 0, -0.13], 3));
  const marks = new THREE.InstancedMesh(chevron, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }), count);
  const turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(direction.x, direction.z));
  for (let i = 0; i < count; i++) marks.setMatrixAt(i, new THREE.Matrix4().compose(from.clone().addScaledVector(direction, (i + 1) / (count + 1)), turn, V(1, 1, 1)));
  marks.renderOrder = 2;
  return marks;
}

export function createTerrain(level: Level): THREE.Group {
  const terrain = new THREE.Group();
  const random = seeded(17);
  const detour = level.detour ?? [];
  const path = new Set([...level.path, ...detour].map(hexKey));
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
  const starts = [level.path[0]!, ...detour.slice(0, 1)];
  const goal = level.path[level.path.length - 1]!;
  const clear = new Set(starts.flatMap(({ q, r }) => [hexKey({ q, r: r - 1 }), hexKey({ q: q + 1, r: r - 1 }), hexKey({ q: q + 1, r: r - 2 }), hexKey({ q, r: r - 2 })]));
  const trees = wild.filter((hex) => !clear.has(hexKey(hex)) && random() < 0.72).map((hex) => spot(hex, 0.75 + random() * 0.45));
  const rocks = level.obstacles.filter((_, i) => i % 3 === 0).map((hex) => spot(hex, 1));
  const bushes = level.obstacles.filter((_, i) => i % 3 === 1).map((hex) => spot(hex, 0.95));
  const pines = level.obstacles.filter((_, i) => i % 3 === 2).map((hex) => spot(hex, 0.95));
  terrain.add(
    scatter(modelOf(darkPine), [...trees.filter((_, i) => i % 5 !== 0 && i % 2 === 0), ...pines]),
    scatter(modelOf(lightPine), trees.filter((_, i) => i % 5 !== 0 && i % 2 === 1)),
    scatter(modelOf(blossom), [...trees.filter((_, i) => i % 5 === 0), ...bushes]),
    scatter(modelOf(boulder), rocks),
    scatter(modelOf(crag), (level.highlands ?? []).map((hex) => ({ at: hexToWorld(hex), scale: 1, turn: 0 }))),
    place(modelOf(sanctuary), hexToWorld(goal, -PATH_DROP)),
    ...(level.circles ?? []).map((hex) => place(modelOf(stoneCircle), hexToWorld(hex))),
    ...starts.map((hex) => place(modelOf(hunterGate), hexToWorld(hex, -PATH_DROP).add(V(0, 0, -0.8)))),
  );
  const flight = flightLine(level);
  if (flight) terrain.add(flight);
  return terrain;
}
