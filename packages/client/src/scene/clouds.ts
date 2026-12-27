import { fromOffset } from '@ryujin/sim';
import type { Level } from '@ryujin/sim';
import * as THREE from 'three';
import { seeded, V } from '../models/parts.ts';
import { SCENERY } from './backdrop.ts';
import { createGround, noise, plazaOf, smooth } from './ground.ts';
import type { Land } from './ground.ts';
import { paint } from './marsh.ts';
import { kept } from './materials.ts';
import { carved } from './props.ts';
import { stormProps } from './storm-props.ts';
import { mistOver } from './terrain.ts';
import { hexToWorld } from './units.ts';

type Spot = [x: number, z: number];

const BRINK = { cells: 1.12, frayed: 0.55, road: 0.92, gate: 1.7, plaza: 2.15, ledge: 0.62 };
const RIM = 0.5;
const CLIFF = { depth: 1.5, step: 0.25, share: 0.4 };
const INLAND = 0.7;
const OPEN_SKY = 3.2;
const ROAD_IN_SKY = 1.4;
const LEDGE = { left: -0.5, right: 1.36 };

const FIELD = { left: -11, right: 22, top: -11, bottom: 26 };
const STEP = 1.86;
const LOST = 0.72;
const SMALLEST = 0.55;
const GIRTH = 1.22;
const OVERHANG = 0.1;

export const VAPOUR = { deep: '#2c3650', middle: '#8794b0', light: '#eef3fb', gold: '#ffe9c8', heart: '#8fb4ff', mist: '#6d7a96' };

const nearest = (places: readonly Spot[], x: number, z: number): number => Math.sqrt(places.reduce((least, [px, pz]) => Math.min(least, (px - x) ** 2 + (pz - z) ** 2), Infinity));

function ledgesOf({ columns, rows }: Level): Spot[] {
  const right = hexToWorld(fromOffset(columns - 1, 0)).x + LEDGE.right;
  return Array.from({ length: rows }, (_, row): [number, Spot] => [row % 4, [row % 2 ? LEDGE.left : right, row * 1.5]]).flatMap(([turn, spot]) => (turn === 1 || turn === 2 ? [spot] : []));
}

function beyondBrink(level: Level, land: Land): (x: number, z: number) => number {
  const cells = Array.from({ length: level.rows * level.columns }, (_, i): Spot => {
    const { x, z } = hexToWorld(fromOffset(i % level.columns, Math.trunc(i / level.columns)));
    return [x, z];
  });
  const ledges = ledgesOf(level);
  const gates = [level.path[0]!, ...(level.detour ?? []).slice(0, 1)].map((hex): Spot => [hexToWorld(hex).x, hexToWorld(hex).z - 0.95]);
  const plaza = plazaOf(level);
  return (x, z) => {
    const fray = noise(x * 1.1 + 5, z * 1.1) * BRINK.frayed;
    return Math.min(
      land.edge(x, z) + INLAND,
      nearest(cells, x, z) - BRINK.cells - fray,
      nearest(ledges, x, z) - BRINK.ledge - fray * 0.4,
      nearest(gates, x, z) - BRINK.gate - fray,
      Math.hypot(x - plaza.x, z - plaza.z) - BRINK.plaza - fray,
      land.pathDistance(x, z) - BRINK.road - fray * 0.5,
    );
  };
}

export function skyOf(level: Level, land: Land): (x: number, z: number) => number {
  const beyond = beyondBrink(level, land);
  return (x, z) => {
    if (land.edge(x, z) < -1 - INLAND) return 0;
    if (land.edge(x, z) > OPEN_SKY && land.pathDistance(x, z) > ROAD_IN_SKY + CLIFF.depth) return 1;
    const out = beyond(x, z);
    if (out <= 0) return RIM + Math.max(out, -1) * RIM;
    if (out > CLIFF.depth + BRINK.frayed) return 1;
    for (let below = CLIFF.step; below <= CLIFF.depth; below += CLIFF.step) {
      if (beyond(x, z - below) <= 0) return Math.min(1, RIM + out * 2, RIM + (below * CLIFF.share) / CLIFF.depth);
    }
    return Math.min(1, RIM + out * 2);
  };
}

const cumulus = kept(() => carved(stormProps.cloud));

const vertexShader = `
  attribute vec2 air;
  attribute vec3 color;
  varying vec3 vWorld;
  varying vec3 vOut;
  varying vec2 vAir;
  varying vec3 vTint;
  void main() {
    vTint = color;
    vec4 world = instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vOut = mat3(instanceMatrix) * normalize(normal + 1.1 * normalize(position * vec3(1.0, 1.5, 1.0)));
    vAir = air;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = `
  varying vec3 vWorld;
  varying vec3 vOut;
  varying vec2 vAir;
  varying vec3 vTint;

  vec3 swell(vec3 p) {
    vec3 s = sin(p);
    vec3 c = cos(p);
    return vec3(c.x * s.y * s.z, s.x * c.y * s.z, s.x * s.y * c.z);
  }

  void main() {
    vec3 look = normalize(cameraPosition - vWorld);
    vec3 lumps = swell(vWorld * 3.4 + vec3(0.4, 1.3, 2.1) + 0.7 * sin(vWorld.zxy * 1.1));
    vec3 facing = normalize(normalize(vOut) + lumps * 0.4);
    float sun = dot(facing, vec3(0.5, 0.72, -0.48));
    float high = smoothstep(-0.1, 1.2, vWorld.y);
    float rim = 1.0 - max(0.0, dot(facing, look));
    float light = smoothstep(-0.45, 0.95, sun);
    vec3 color = mix(${paint(VAPOUR.deep)}, ${paint(VAPOUR.middle)}, smoothstep(0.0, 0.45, light));
    color = mix(color, ${paint(VAPOUR.light)}, smoothstep(0.35, 0.95, light) * (0.45 + 0.55 * high));
    color = mix(vTint, color, 0.7);
    color = mix(color, ${paint(VAPOUR.gold)}, 0.5 * smoothstep(0.3, 0.85, sun) * smoothstep(0.4, 0.8, rim) * high);
    color += ${paint(VAPOUR.heart)} * 0.55 * vAir.y * smoothstep(0.4, 0.02, vTint.b);
    float veil = clamp(vAir.x - vAir.x * (1.0 - vAir.x) * 0.9 * smoothstep(0.3, 2.2, vWorld.y), 0.0, 1.0);
    gl_FragColor = vec4(mix(color, ${paint(VAPOUR.mist)}, veil), 1.0);
    #include <colorspace_fragment>
  }
`;

export function cloudSea(level: Level): THREE.InstancedMesh {
  const land = createGround(level, 0);
  const [beyond, sky, mist] = [beyondBrink(level, land), skyOf(level, land), mistOver(level, land)];
  const random = seeded(level.path.length * 31 + level.path[0]!.q);
  const spots: THREE.Matrix4[] = [];
  const air: number[] = [];
  for (let z = FIELD.top; z < FIELD.bottom; z += STEP) {
    for (let x = FIELD.left; x < FIELD.right; x += STEP) {
      const [cx, cz] = [x + (random() - 0.5) * 0.9, z + (random() - 0.5) * 0.9];
      const [veil, plump, turn, tall] = [mist(cx, cz), 1.08 + random() * 0.62, random() * Math.PI * 2, random()];
      if (veil > LOST || sky(cx, cz) < 1) continue;
      const size = Math.min(plump, (beyond(cx, cz) + OVERHANG) / GIRTH);
      if (size < SMALLEST) continue;
      const rise = cz < 0 ? 0.85 + tall * 0.9 : 0.7 + tall * 0.35;
      spots.push(new THREE.Matrix4().compose(V(cx, 0, cz), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(size, size * rise, size)));
      air.push(veil, smooth(0.5, 0.75, noise(cx * 0.45 + 11, cz * 0.45 + 3)) * smooth(0.7, 1.1, size));
    }
  }
  const shape = new THREE.BufferGeometry().copy(cumulus());
  shape.setAttribute('air', new THREE.InstancedBufferAttribute(new Float32Array(air), 2));
  const clouds = new THREE.InstancedMesh(shape, new THREE.ShaderMaterial({ vertexShader, fragmentShader }), spots.length);
  spots.forEach((spot, i) => clouds.setMatrixAt(i, spot));
  clouds.layers.set(SCENERY);
  return Object.assign(clouds, { frustumCulled: false });
}
