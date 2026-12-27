import { buildableCells, fromOffset, hexKey, isShoreOfLava, TERRAIN_COLUMNS, TERRAIN_ROWS } from '@ryujin/sim';
import type { Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { seeded, V } from '../models/parts.ts';
import type { Biome, Weather } from './biomes.ts';
import { Forge } from './forge.ts';
import type { Land } from './ground.ts';
import { smooth } from './ground.ts';
import { LavaFlow } from './lava-flow.ts';
import { paint } from './marsh.ts';
import { breeze, kept } from './materials.ts';
import { ball, fade, limb, Sculpt, tuft } from './props.ts';
import { hexToWorld, worldToHex } from './units.ts';

const EMBERS = 46;
const PUFFS = 4;
const SOFT = 0.13;
const BLUR = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * SOFT, Math.sin((i * Math.PI) / 3) * SOFT])] as [number, number][];
const FAR_CORNER = hexToWorld(fromOffset(TERRAIN_COLUMNS - 1, 1)).setZ((TERRAIN_ROWS - 1) * 1.5);
const BOARD = { x: FAR_CORNER.x / 2, z: FAR_CORNER.z / 2, width: FAR_CORNER.x / 2 + 0.866, depth: FAR_CORNER.z / 2 + 1 };
const CLEARING = { x: BOARD.width - 0.4, z: BOARD.depth - 0.4 };

const vec2 = (x: number, z: number): string => `vec2(${x.toFixed(3)}, ${z.toFixed(3)})`;

export function scorchOf(level: Level, land: Land): (x: number, z: number) => number {
  const burnt = new Set([...level.path, ...buildableCells(level), ...level.obstacles, ...(level.detour ?? [])].filter((hex) => isShoreOfLava(level, hex)).map(hexKey));
  const isBurnt = (x: number, z: number): number => (burnt.has(hexKey(worldToHex(x, z))) ? 1 : 0);
  return (x, z) => (land.edge(x, z) > SOFT ? 0 : BLUR.reduce((sum, [dx, dz]) => sum + isBurnt(x + dx, z + dz), 0) / BLUR.length);
}

const soil = `
  vec4 marks = texture2D(uMarks, vMarks);
  vec4 fine = texture2D(uDetail, vWorld.xz * uZoom);
  vec4 broad = texture2D(uDetail, vWorld.zx * 0.043 + 0.31);
  vec4 slab = texture2D(uDetail, vWorld.xz * 0.115 + broad.b * 0.05 + 0.17);
  float cloud = broad.b;
  float grit = fine.b - 0.5;
  float away = marks.r * 2.0 + grit * 0.16;
  float beyond = length(max(abs(vWorld.xz - ${vec2(BOARD.x, BOARD.z)}) - ${vec2(BOARD.width, BOARD.depth)}, 0.0)) + grit * 0.8;
  float wilds = smoothstep(0.1, 1.5, beyond);
  float burnt = smoothstep(0.34, 0.66, marks.b + grit * 0.5);
  float joint = smoothstep(0.34, 0.04, slab.g);
  float rope = 0.5 + 0.5 * sin(vWorld.x * 9.0 - vWorld.z * 7.0 + fine.b * 16.0 + slab.b * 14.0);

  vec3 ash = mix(uGround, uGroundLight, smoothstep(0.36, 0.66, cloud + grit * 0.25)) * (0.72 + 0.56 * fine.r);
  ash = mix(ash, ${paint('#a8552f')} * (0.5 + 0.9 * fine.r), 0.55 * smoothstep(0.5, 0.62, slab.b) * (1.0 - wilds));
  ash = mix(ash, uRock * (1.1 + 0.5 * fine.b) * mix(0.5, 1.0, smoothstep(0.04, 0.3, slab.g)) * (0.8 + 0.4 * slab.g), smoothstep(0.24, 0.32, vWorld.y) * (1.0 - wilds));
  vec3 char = mix(${paint('#1d1719')}, ${paint('#3b2d2c')}, smoothstep(0.3, 0.7, fine.b)) * (0.75 + 0.5 * slab.g);
  char = mix(char, ${paint('#6d2716')}, joint * 0.75);
  char = mix(char, ${paint('#8f857f')}, 0.28 * smoothstep(0.6, 0.74, fine.b));
  vec3 ground = mix(ash, char, burnt * 0.88 * (1.0 - smoothstep(0.24, 0.32, vWorld.y) * 0.75));
  ground = mix(ground, uRock * (0.5 + 0.7 * fine.b), smoothstep(0.06, 0.2, 1.0 - vUpright) * smoothstep(0.72, 0.8, away) * (1.0 - wilds));

  vec3 waste = uWild * (0.6 + 0.8 * fine.b) * (0.7 + 0.5 * slab.g);
  ground = mix(ground, waste, wilds);
  float vein = smoothstep(0.3, 0.04, slab.g) * smoothstep(0.44, 0.6, cloud + slab.b * 0.3 - 0.12) * smoothstep(0.5, 1.4, beyond);
  float ember = smoothstep(0.75, 0.0, slab.g) * smoothstep(0.44, 0.6, cloud + slab.b * 0.3 - 0.12) * smoothstep(0.5, 1.4, beyond);

  ground *= 1.0 - 0.6 * smoothstep(0.98, 0.7, away) * burnt - 0.36 * smoothstep(0.92, 0.66, away) * (1.0 - burnt);

  vec3 paving = uPath * mix(0.5, 1.0, smoothstep(0.0, 0.75, fine.g)) * (0.72 + 0.5 * fine.g) * (0.9 + 0.2 * cloud);
  vec3 lava = mix(${paint('#5d555b')}, ${paint('#92878a')}, smoothstep(0.25, 0.95, slab.g * 0.62 + rope * 0.26 + grit * 0.6)) * (1.0 - 0.72 * joint);
  lava = mix(lava, ${paint('#59281d')}, 0.55 * joint + 0.3 * smoothstep(0.42, 0.62, away));
  paving = mix(paving, lava, burnt);
  float blades = away + (fine.b - 0.5) * 0.14;
  diffuseColor.rgb = mix(paving, ground, smoothstep(0.6, 0.66, blades)) * (1.0 - 0.6 * marks.g);
  diffuseColor.rgb += (${paint('#ff5a14')} * 0.35 * ember * ember + ${paint('#ffb03a')} * 3.4 * vein) * (1.0 - 0.5 * marks.g);
`;

const facets = (geometry: THREE.BufferGeometry): THREE.BufferGeometry => {
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
};

const lerp = (dark: string, light: string, share: number): THREE.Color => new THREE.Color(dark).lerp(new THREE.Color(light), share);
const BARK = { color: fade('#1b1416', '#4a3a3a', 0, 1.5) };
const EMBER_LEAVES = ['#2c1417', '#d8451f'] as const;

function charredPine(): THREE.BufferGeometry {
  const tree = new Sculpt()
    .add(limb([[0, -0.1, 0, 0.15], [0.14, 0.36, 0, 0.1], [-0.08, 0.84, 0.04, 0.075], [0.12, 1.32, 0, 0.05], [0.02, 1.72, 0, 0.02]], 5, 6), BARK)
    .add(limb([[0.02, 0.6, 0, 0.055], [0.36, 0.86, 0.12, 0.036], [0.66, 0.9, 0.14, 0.014]], 4, 3), BARK)
    .add(limb([[-0.04, 0.9, 0, 0.05], [-0.38, 1.14, 0.06, 0.03], [-0.6, 1.16, 0.14, 0.012]], 4, 3), BARK)
    .add(limb([[0.08, 1.24, 0, 0.035], [0.3, 1.46, -0.1, 0.022], [0.44, 1.5, -0.16, 0.01]], 3, 2), BARK);
  const pads: [x: number, y: number, z: number, wide: number, cards: number][] = [[0.6, 0.98, 0.14, 0.3, 5], [-0.52, 1.26, 0.12, 0.32, 5], [0.38, 1.58, -0.12, 0.24, 4], [0, 1.8, 0, 0.26, 5]];
  pads.forEach(([x, y, z, wide, cards], i) => tree.leaves(V(x, y, z), V(wide, wide * 0.34, wide * 0.9), cards, wide * 0.72, ...EMBER_LEAVES, 1, 21 + i * 6));
  return tree.build();
}

function snag(): THREE.BufferGeometry {
  const tree = new Sculpt()
    .add(limb([[0, -0.1, 0, 0.2], [0.03, 0.3, 0, 0.13], [-0.05, 0.9, 0, 0.1], [0.06, 1.5, 0.02, 0.055], [0.16, 1.86, 0.02, 0.008]], 5, 5), BARK)
    .add(limb([[0, 0.94, 0, 0.055], [0.3, 1.2, 0.04, 0.034], [0.36, 1.56, 0.04, 0.008]], 4, 2), BARK)
    .add(limb([[-0.02, 0.62, 0, 0.055], [-0.3, 0.8, 0.08, 0.034], [-0.42, 1.12, 0.06, 0.008]], 4, 2), BARK);
  for (const [x, y, z, tall] of [[0.055, 0.34, 0.12, 0.3], [-0.05, 0.78, 0.1, 0.2], [0.02, 1.14, 0.08, 0.14]] as const) tree.add(new THREE.OctahedronGeometry(0.045), { color: '#ff7a24', glow: 1 }, { at: [x, y, z], scale: [0.6, tall / 0.09, 0.4] });
  return tree.build();
}

const BASALT = ['#332d35', '#6f6670'] as const;
const DUSTED = '#b3a49c';

function columns(pillars: readonly [x: number, z: number, tall: number, radius: number][], rubble = 0): THREE.BufferGeometry {
  const g = new Sculpt();
  pillars.forEach(([x, z, tall, radius], i) => {
    const turn: [number, number, number] = [z * 0.12, i * 0.2, -x * 0.12];
    g.add(facets(new THREE.CylinderGeometry(radius, radius * 1.05, tall + 0.1, 6, 1, true)), { color: ({ y }, { x: nx }) => lerp(...BASALT, 0.55 * smooth(-0.1, tall, y) + 0.35 * nx) }, { at: [x, tall / 2 - 0.05, z], turn });
    g.add(new THREE.CircleGeometry(radius, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6), { color: () => lerp(BASALT[1], DUSTED, i % 3 === 0 ? 0.85 : 0.5) }, { at: [x * (1 + 0.06 * tall), tall, z * (1 + 0.06 * tall)], turn });
  });
  for (let i = 0; i < rubble; i++) g.add(ball(0.13, 0, 0.3, i + 3), { color: BASALT[1] }, { at: [Math.sin(i * 2.2 + 0.6) * 0.62, 0.02, Math.cos(i * 2.2 + 0.6) * 0.52], turn: [i, i * 2, 0] });
  return g.build();
}

const causeway = (): THREE.BufferGeometry => columns([[0, -0.14, 1.1, 0.19], [0.32, -0.06, 0.82, 0.18], [-0.32, -0.08, 0.68, 0.19], [0.17, 0.22, 0.58, 0.18], [-0.16, 0.22, 0.42, 0.18], [0.48, 0.22, 0.3, 0.17], [-0.46, 0.24, 0.2, 0.16]], 3);
const organ = (): THREE.BufferGeometry => columns([[0, 0, 1.9, 0.2], [0.33, 0.08, 1.45, 0.19], [-0.33, 0.06, 1.6, 0.19], [0.16, 0.32, 0.95, 0.19], [-0.18, 0.34, 0.7, 0.18], [0.5, 0.36, 0.5, 0.17], [-0.52, 0.34, 0.34, 0.17]]);

function obsidian(g: Sculpt, shards: readonly [x: number, z: number, tall: number, lean: number, turn: number][]): Sculpt {
  for (const [x, z, tall, lean, turn] of shards) {
    const shard = facets(new THREE.ConeGeometry(tall * 0.23, tall, 4, 1, true).scale(1, 1, 0.6).translate(0, tall * 0.42, 0).rotateZ(-lean).rotateY(turn));
    g.add(shard, { color: ({ y }, { x: nx, z: nz }) => lerp('#1a1420', '#8a77a8', 0.12 + 0.62 * Math.max(0, nx * 0.7 + nz * 0.7) + 0.2 * smooth(0, tall, y)) }, { at: [x, 0, z] });
  }
  return g;
}

const shards = (): THREE.BufferGeometry => obsidian(new Sculpt(), [[0, 0, 0.9, 0.08, 0.3], [0.16, 0.1, 0.62, 0.5, 0.2], [-0.18, 0.06, 0.56, 0.5, 2.7], [0.05, 0.2, 0.42, 0.6, 4.9], [-0.05, -0.14, 0.5, 0.55, 1.6]]).build();

function emberGrass(): THREE.BufferGeometry {
  const g = new Sculpt();
  for (let i = 0; i < 7; i++) {
    const [turn, out, tall] = [i * 0.898 + 0.2, 0.06 + (i % 3) * 0.09, 0.56 + (i % 2) * 0.16];
    g.card(new THREE.PlaneGeometry(0.5, tall).translate(0, tall / 2 - 0.04, 0).rotateX(0.2 + (i % 3) * 0.16).rotateY(turn).translate(Math.sin(turn) * out, 0, Math.cos(turn) * out), 2, '#4a1518', i % 3 ? '#e2532a' : '#ffa04a');
  }
  return g.build();
}

function vent(): THREE.BufferGeometry {
  const g = new Sculpt()
    .add(facets(new THREE.CylinderGeometry(0.19, 0.58, 0.36, 8, 1, true)), { color: ({ y }) => lerp('#2a2023', '#8d5a43', smooth(0.05, 0.34, y)) }, { at: [0, 0.14, 0] })
    .add(new THREE.CylinderGeometry(0.19, 0.1, 0.12, 8, 1, true), { color: '#ff5a1c', glow: 1 }, { at: [0, 0.265, 0] })
    .add(new THREE.CircleGeometry(0.14, 8).rotateX(-Math.PI / 2), { color: '#ffd060', glow: 1 }, { at: [0, 0.22, 0] });
  for (const [turn, reach] of [[0.6, 0.55], [2.9, 0.5], [4.7, 0.56]] as const) g.add(new THREE.PlaneGeometry(0.05, reach * 0.62).rotateX(-Math.PI / 2 + 0.66).translate(0, 0.175, 0.37), { color: '#ff7a24', glow: 1 }, { turn: [0, turn, 0] });
  return obsidian(g, [[0.5, 0.2, 0.42, 0.4, 0.2], [-0.5, 0.12, 0.5, 0.35, 2.9], [-0.36, 0.42, 0.28, 0.6, 3.6]]).build();
}

function spring(): THREE.BufferGeometry {
  const g = new Sculpt()
    .add(new THREE.CircleGeometry(0.6, 14).rotateX(-Math.PI / 2), { color: ({ x, z }) => lerp('#d6fff4', '#1f9fa6', smooth(0.05, 0.6, Math.hypot(x - 0.1, z - 0.1))), glow: 0.55 }, { at: [0, 0.09, 0] });
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2 + 0.2;
    const size = 0.19 + ((i * 5) % 4) * 0.025;
    g.add(ball(size, 0, 0.24, i + 2), { color: (_, { y }) => lerp('#4a4148', '#b5a59b', 0.15 + 0.7 * Math.max(0, y)) }, { at: [Math.sin(angle) * 0.68, 0.06, Math.cos(angle) * 0.68], turn: [i, i * 1.7, 0], scale: [1.15, 0.85, 1.15] });
  }
  const bamboo = { color: '#c9b25e' };
  return g
    .add(limb([[-0.62, 0, -0.5, 0.05], [-0.6, 0.62, -0.48, 0.05]], 5, 1), bamboo)
    .add(limb([[-0.7, 0.6, -0.56, 0.045], [-0.2, 0.42, -0.14, 0.045]], 5, 1), bamboo)
    .add(limb([[-0.2, 0.42, -0.14, 0.03], [-0.15, 0.09, -0.1, 0.045]], 4, 1), { color: '#c6fff4', glow: 0.8 })
    .build();
}

const flagstone = (): THREE.BufferGeometry => new Sculpt().add(facets(ball(0.4, 0, 0.36, 21)), { color: (_, { y }) => lerp('#3d353b', '#94877f', 0.2 + 0.7 * Math.max(0, y)) }, { at: [0, 0.05, 0], scale: [1.15, 0.6, 0.9] }).build();

function springsOf(level: Level, wild: (x: number, z: number) => number): { vents: Hex[]; springs: Hex[] } {
  const isMasked = (hex: Hex): boolean => wild(hexToWorld(hex).x, hexToWorld(hex).z) > 0.5;
  return { vents: level.obstacles.filter(isMasked), springs: level.obstacles.filter((hex, i) => i % 3 === 2 && !isMasked(hex)) };
}

function stir(level: Level): THREE.Mesh {
  const random = seeded(909);
  const places: number[] = [];
  const seeds: number[] = [];
  for (let i = 0; i < EMBERS; i++) {
    const [angle, out] = [random() * Math.PI * 2, 0.98 + random() * 0.45];
    places.push(BOARD.x + Math.sin(angle) * CLEARING.x * out, 0.1, BOARD.z + Math.cos(angle) * CLEARING.z * out);
    seeds.push(random(), random(), random(), 0);
  }
  const { vents, springs } = springsOf(level, (x, z) => (isShoreOfLava(level, worldToHex(x, z)) ? 1 : 0));
  for (const [cells, height] of [[vents, 0.36], [springs, 0.12]] as const) {
    for (const hex of cells) {
      const { x, z } = hexToWorld(hex);
      for (let i = 0; i < PUFFS; i++) {
        places.push(x, height, z);
        seeds.push(random(), i / PUFFS, random(), 1);
      }
    }
  }
  const quad = new THREE.PlaneGeometry(2, 2);
  const shape = new THREE.InstancedBufferGeometry().setIndex(quad.index).setAttribute('position', quad.getAttribute('position'));
  shape.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(places), 3));
  shape.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  shape.instanceCount = seeds.length / 4;
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: breeze },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec3 place;
      attribute vec4 seed;
      uniform float uTime;
      varying vec2 vAt;
      varying vec3 vLife;
      void main() {
        vAt = position.xy;
        float life = fract(uTime * (seed.w > 0.5 ? 0.24 : 0.09 + seed.x * 0.08) + seed.y);
        vLife = vec3(life, seed.w, seed.z);
        float sway = sin(uTime * 0.7 + seed.x * 40.0 + life * 5.0);
        vec3 at = seed.w > 0.5
          ? place + vec3(0.12 * sway - 0.25 * life, 0.18 + life * 1.25, 0.1 * (seed.x - 0.5))
          : place + vec3(sway * 0.4 - life * 0.9, life * (1.8 + seed.z * 1.6), 0.3 * cos(uTime * 0.6 + seed.z * 40.0));
        float size = seed.w > 0.5 ? 0.2 + 0.34 * life : 0.045 + 0.035 * seed.z;
        gl_Position = projectionMatrix * (modelViewMatrix * vec4(at, 1.0) + vec4(position.xy * size, 0.0, 0.0));
      }`,
    fragmentShader: `
      varying vec2 vAt;
      varying vec3 vLife;
      void main() {
        float away = length(vAt);
        if (away > 1.0) discard;
        float alive = smoothstep(0.0, 0.18, vLife.x) * smoothstep(1.0, 0.45, vLife.x);
        if (vLife.y > 0.5) {
          float puff = (1.0 - away) * (0.8 + 0.2 * sin(vAt.x * 5.0 + vLife.z * 30.0) * sin(vAt.y * 4.0 + vLife.x * 6.0));
          float body = smoothstep(0.0, 0.7, puff) * alive * 0.1;
          gl_FragColor = vec4(${paint('#f3e4dc')} * body, body);
        } else {
          float glow = pow(1.0 - away, 1.6);
          gl_FragColor = vec4(mix(${paint('#ff5a18')}, ${paint('#ffd27a')}, glow) * glow * alive * 1.2, 0.0);
        }
        #include <colorspace_fragment>
      }`,
  });
  return Object.assign(new THREE.Mesh(shape, material), { frustumCulled: false, renderOrder: 4 });
}

export const volcano: Biome = {
  id: 'volcano',
  ground: ['#5b4744', '#8a6b5c'],
  wild: '#2c2126',
  bloom: '#ff7a3c',
  path: '#ab9a92',
  rock: '#6c6068',
  mist: '#7f4c50',
  sky: '#7f4c50',
  sun: { color: '#ffd2a6', intensity: 3 },
  shade: { sky: '#dccfe6', ground: '#7a5248', intensity: 1.5 },
  crafts: { stone: '#9b9092', moss: '#b98a62', timber: '#3a2826', lacquer: '#d23c26', roof: '#2b2630', gold: '#ffc456', flame: '#ff9330', magic: '#8fe9ff' },
  plants: kept(() => [
    { geometry: charredPine(), share: 0.46 },
    { geometry: spring(), share: 0.05 },
    { geometry: snag(), share: 0.26 },
    { geometry: organ(), share: 0.23 },
  ]),
  shrubs: kept(() => [
    { geometry: emberGrass(), share: 0.55 },
    { geometry: shards(), share: 0.45 },
  ]),
  rocks: kept(() => [
    { geometry: causeway(), share: 0.3 },
    { geometry: flagstone(), share: 0.7 },
  ]),
  tufts: kept(() => [{ geometry: tuft({ dark: '#7a4a2c', light: '#e0a860' }), share: 1 }]),
  particle: null,
  soil: { name: 'volcano', color: soil, relief: 0.75, wild: scorchOf, pond: kept(vent), stir },
  weather({ level, effects, crowd, rise }): Weather {
    const [flow, forge] = [new LavaFlow(level, effects, rise), new Forge(effects, crowd)];
    return {
      object: new THREE.Group().add(flow.object, forge.object),
      update(battle, alpha, elapsed, time) {
        flow.update(battle, alpha, elapsed, time);
        forge.update(battle, alpha, elapsed);
      },
      play(event, battle) {
        if (event.type === 'forge') forge.play(event, battle);
      },
      clear() {
        flow.clear();
        forge.clear();
      },
    };
  },
};
