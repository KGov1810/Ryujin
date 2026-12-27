import type { Level } from '@ryujin/sim';
import * as THREE from 'three';
import { seeded } from '../models/parts.ts';
import type { Biome } from './biomes.ts';
import { giantClam, pebble, scallop, seaFans, seaweed, shoalOfCorals, sponges, staghorn, strandedStar, tables, wetRocks } from './corals.ts';
import { noise, smooth } from './ground.ts';
import type { Land } from './ground.ts';
import { paint } from './marsh.ts';
import { breeze, kept } from './materials.ts';
import { shoalsOf } from './tide.ts';
import { createReefWeather } from './reef-weather.ts';

const SHOAL = 0.56;
const BRIM = 0.16;
const NEAR = 1.2;
const OPEN_SEA = 2;
const CAUSEWAY = { from: 0.75, to: 1.3 };
const SLOPE = [[0.2, 0], [0.45, 0.5], [0.72, 0.74], [3.4, 1]] as const;
const FISH = 12;
const GLINTS = 36;
const LAGOON = { x: 5.6, z: 7.5, width: 6.9, depth: 9.6 };

function slopeAt(edge: number): number {
  const next = SLOPE.findIndex(([at]) => at > edge);
  if (next < 0) return 1;
  if (next === 0) return 0;
  const [[from, low], [to, high]] = [SLOPE[next - 1]!, SLOPE[next]!];
  return low + ((edge - from) / (to - from)) * (high - low);
}

export function wetnessOf(level: Level, land: Land): (x: number, z: number) => number {
  const shoals = shoalsOf(level);
  return (x, z) => {
    const edge = land.edge(x, z);
    if (edge > OPEN_SEA && z > 0) return slopeAt(edge);
    const sea = slopeAt(edge + (noise(x * 0.7, z * 0.7) - 0.5) * 0.7) * smooth(CAUSEWAY.from, CAUSEWAY.to, land.pathDistance(x, z));
    return edge > NEAR ? sea : Math.max(sea, SHOAL * smooth(-BRIM, BRIM, shoals(x, z)));
  };
}

const soil = `
  vec4 marks = texture2D(uMarks, vMarks);
  vec4 fine = texture2D(uDetail, vWorld.xz * uZoom);
  vec4 broad = texture2D(uDetail, vWorld.zx * 0.043 + 0.31);
  float cloud = broad.b;
  float grit = fine.b - 0.5;
  float away = marks.r * 2.0 + grit * 0.12;
  float soaked = marks.b + grit * 0.12;
  float damp = smoothstep(0.2, 0.32, soaked);
  float sea = smoothstep(0.622, 0.64, soaked);
  float deep = smoothstep(0.64, 0.98, marks.b + grit * 0.16);
  vec3 sand = mix(uGround, uGroundLight, smoothstep(0.32, 0.64, cloud)) * (0.9 + 0.2 * fine.b);
  sand *= 1.0 + 0.05 * sin(vWorld.z * 7.0 + vWorld.x * 1.6 + cloud * 26.0 + grit * 3.0);
  sand = mix(sand, uBloom, fine.a * smoothstep(0.5, 0.62, cloud));
  sand = mix(sand, uGroundLight * 1.1, 0.75 * smoothstep(0.2, 0.32, vWorld.y));
  sand = mix(sand, uRock * (0.62 + 0.6 * fine.b), smoothstep(0.06, 0.2, 1.0 - vUpright) * smoothstep(0.72, 0.8, away));
  float furrow = sin(vWorld.z * 13.0 + sin(vWorld.x * 2.3 + cloud * 9.0) * 1.5 + grit * 5.0);
  vec3 mud = mix(${paint('#bb976c')}, ${paint('#d2b086')}, smoothstep(0.36, 0.66, cloud + grit * 0.3)) * (1.0 + 0.11 * furrow);
  float hollow = texture2D(uDetail, vWorld.xz * 0.49 + 0.17).b;
  float pool = smoothstep(0.38, 0.363, hollow) * smoothstep(0.42, 0.52, soaked);
  float brink = smoothstep(0.035, 0.0, abs(hollow - 0.382));
  vec3 puddle = mix(${paint('#8fc9d6')}, ${paint('#eefcff')}, smoothstep(0.25, 0.85, sin(vWorld.x * 2.2 + vWorld.z * 8.0 + hollow * 6.0)) * 0.75);
  mud = mix(mud * (1.0 - 0.24 * brink), puddle, pool);
  sand = mix(sand * (1.0 - 0.2 * smoothstep(0.1, 0.24, soaked)), mud, damp);
  vec3 water = mix(${paint('#a5f0e2')}, uWild, smoothstep(0.0, 0.42, deep));
  water = mix(water, ${paint('#1a93b4')}, smoothstep(0.45, 1.0, deep) * 0.8);
  water = mix(water, ${paint('#f08fae')}, 0.42 * smoothstep(0.55, 0.64, cloud + grit * 0.35) * smoothstep(0.05, 0.3, deep));
  float net = 1.0 - texture2D(uDetail, vWorld.xz * 0.31 + grit * 0.05).g;
  water += vec3(0.5, 0.56, 0.5) * smoothstep(0.72, 1.0, net) * (0.5 - 0.36 * deep);
  vec2 tile = vWorld.xz / 0.68;
  float scale = -1.0;
  for (int i = 2; i >= 0; i--) {
    float row = floor(tile.y * 2.0) + float(i);
    float side = mod(row, 2.0);
    float reach = length(tile - vec2(floor((tile.x - side) * 0.5 + 0.5) * 2.0 + side, row * 0.5));
    if (scale < 0.0 && reach < 1.0) scale = reach;
  }
  float crest = smoothstep(0.17, 0.07, abs(scale * 3.0 - floor(scale * 3.0 + 0.5)));
  water += vec3(0.16, 0.24, 0.24) * crest * smoothstep(0.3, 0.6, deep) * smoothstep(0.36, 0.56, broad.r + broad.b * 0.4 - grit * 0.4);
  water = mix(water, ${paint('#f6fffb')}, 0.85 * smoothstep(0.03, 0.012, abs(soaked - 0.642 - 0.012 * sin(vWorld.x * 5.0 + vWorld.z * 4.0))));
  vec3 land = mix(sand, water, sea);
  land *= 1.0 - 0.3 * smoothstep(0.9, 0.66, away) * (1.0 - sea);
  vec3 paving = mix(${paint('#d39a8b')}, mix(${paint('#ffe0d6')}, uPath, smoothstep(0.62, 0.86, fine.g)) * (0.76 + 0.32 * fine.g), smoothstep(0.02, 0.5, fine.g)) * (0.92 + 0.14 * cloud);
  vec3 curb = mix(${paint('#c9604f')}, ${paint('#ff9f8a')}, smoothstep(0.1, 0.8, fine.g));
  paving = mix(paving, curb, smoothstep(0.47, 0.52, away));
  diffuseColor.rgb = mix(paving, land, smoothstep(0.62, 0.66, away)) * (1.0 - 0.5 * marks.g);
`;

function stir(level: Level): THREE.Mesh {
  const random = seeded(level.path.length * 97 + 11);
  const places: number[] = [];
  const seeds: number[] = [];
  for (let i = 0; i < FISH + GLINTS; i++) {
    const isFish = i < FISH;
    const [turn, out] = [((i + random() * 0.7) / (isFish ? FISH : GLINTS)) * Math.PI * 2, 1.04 + random() * 0.24];
    const [x, z] = [Math.sin(turn), Math.cos(turn)].map((side) => Math.sign(side) * Math.abs(side) ** 0.55);
    places.push(LAGOON.x + x! * LAGOON.width * out, 0.06, LAGOON.z + z! * LAGOON.depth * out);
    seeds.push(random(), random(), random(), isFish ? 1 : 0);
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
    vertexShader: `
      attribute vec3 place;
      attribute vec4 seed;
      uniform float uTime;
      varying vec2 vAt;
      varying vec3 vSeed;
      varying float vWag;
      void main() {
        vAt = position.xy;
        vSeed = seed.yzw;
        vWag = uTime * (7.0 + seed.y * 4.0) + seed.x * 20.0;
        if (seed.w > 0.5) {
          float way = seed.y > 0.5 ? 1.0 : -1.0;
          float turn = uTime * (0.45 + 0.35 * seed.z) * way + seed.x * 6.2832;
          vec2 along = vec2(-sin(turn), cos(turn)) * way;
          vec2 at = place.xz + vec2(cos(turn), sin(turn)) * (0.4 + 0.35 * seed.z);
          at += along * position.x * 0.24 + vec2(-along.y, along.x) * position.y * 0.13;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x, place.y, at.y, 1.0);
        } else {
          float life = fract(uTime * (0.18 + 0.16 * seed.x) + seed.y);
          vWag = sin(3.1416 * life);
          vec2 leap = vec2(sin(seed.z * 40.0 + floor(uTime * (0.18 + 0.16 * seed.x) + seed.y) * 9.0), 0.0);
          gl_Position = projectionMatrix * (modelViewMatrix * vec4(place + vec3(leap.x, 0.02, leap.x * 0.6), 1.0) + vec4(position.xy * 0.2 * vWag, 0.0, 0.0));
        }
      }`,
    fragmentShader: `
      varying vec2 vAt;
      varying vec3 vSeed;
      varying float vWag;
      void main() {
        if (vSeed.z > 0.5) {
          vec2 p = vAt;
          p.y += 0.28 * sin(vWag + p.x * 2.6) * smoothstep(0.5, -1.0, p.x);
          float body = 1.0 - length(vec2((p.x - 0.28) / 0.7, p.y / 0.62));
          float tail = min(0.05 - abs(p.y) + max(0.0, -0.25 - p.x) * 0.95, min(p.x + 1.0, -0.2 - p.x));
          float shape = max(smoothstep(0.0, 0.12, body), smoothstep(0.0, 0.06, tail));
          vec3 scales = vSeed.x < 0.34 ? ${paint('#ff7a2e')} : vSeed.x < 0.67 ? ${paint('#ffd23f')} : ${paint('#ff6fa0')};
          float band = smoothstep(0.09, 0.05, abs(p.x - 0.42)) + smoothstep(0.08, 0.04, abs(p.x + 0.08));
          gl_FragColor = vec4(mix(scales, ${paint('#fff8ec')}, min(1.0, band)), shape * 0.92);
        } else {
          vec2 p = abs(vAt);
          float star = max(0.0, 1.0 - (p.x + p.y) - 7.0 * p.x * p.y);
          gl_FragColor = vec4(vec3(1.0), smoothstep(0.05, 0.6, star) * vWag * 0.9);
        }
        if (gl_FragColor.a < 0.01) discard;
        #include <colorspace_fragment>
      }`,
  });
  return Object.assign(new THREE.Mesh(shape, material), { frustumCulled: false, renderOrder: 2 });
}

const ROSE = ['#e8417f', '#ffb7cf'] as const;
const APRICOT = ['#ee5a22', '#ff8f3f'] as const;
const VIOLET = ['#8a45cf', '#e3b2ff'] as const;
const SUNNY = ['#d9822b', '#ffd85a'] as const;
const CREAM = ['#e58a7a', '#fff0dc'] as const;
const STONE = '#6d7196';
const SHINE = '#eef7ff';

export const reef: Biome = {
  id: 'reef',
  ground: ['#ecd6a2', '#fbedc6'],
  wild: '#2fbccb',
  bloom: '#ff9b86',
  path: '#fff0ea',
  rock: '#c4a98d',
  mist: '#c4f1f2',
  sky: '#c4f1f2',
  sun: { color: '#fff1d2', intensity: 2.7 },
  shade: { sky: '#e6faff', ground: '#c9a98a', intensity: 1.5 },
  crafts: { stone: '#dcd3cc', moss: '#f2a394', timber: '#5b3430', lacquer: '#dd3f2c', roof: '#1f7f8c', gold: '#ffcf5c', flame: '#ffa63d', magic: '#5fe3f2' },
  plants: kept(() => [
    { geometry: staghorn(ROSE), share: 0.36 },
    { geometry: tables(APRICOT, '#ffd79a'), share: 0.34 },
    { geometry: seaFans(VIOLET, '#7a2fc4'), share: 0.3 },
  ]),
  shrubs: kept(() => [
    { geometry: sponges(SUNNY, '#8f3d1c'), share: 0.55 },
    { geometry: giantClam(CREAM, '#7d5bd0', '#fbeefc'), share: 0.45 },
  ]),
  rocks: kept(() => [
    { geometry: wetRocks(STONE, SHINE, [['#d9442b', '#ff9a5c'], ['#c42f6e', '#ff9dc0']]), share: 0.3 },
    { geometry: pebble(STONE, SHINE), share: 0.42 },
    { geometry: scallop(['#d95f7a', '#ffd9cf'], '#fff1ec'), share: 0.28 },
  ]),
  tufts: kept(() => [
    { geometry: strandedStar(['#e0603f', '#ffb27a']), share: 0.2 },
    { geometry: seaweed('#3ba594', '#c4f0c4'), share: 0.8 },
  ]),
  particle: null,
  soil: {
    name: 'reef',
    color: soil,
    relief: 0,
    wild: wetnessOf,
    pond: kept(() => shoalOfCorals([['#d1457e', '#ffa7c6'], ['#e0702f', '#ffc078'], ['#7d46c2', '#d7a8ff']], '#e9fffb')),
    stir,
  },
  weather: createReefWeather,
};
