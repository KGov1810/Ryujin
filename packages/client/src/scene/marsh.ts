import { buildableCells, hexDistance } from '@ryujin/sim';
import type { Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { seeded } from '../models/parts.ts';
import type { Biome, Dressing } from './biomes.ts';
import { distanceToLine, noise, PATH_LEVEL, smooth } from './ground.ts';
import type { Land } from './ground.ts';
import { breeze, kept } from './materials.ts';
import { ball, crown, fade, limb, mossy, Sculpt } from './props.ts';
import { surge } from './surge.ts';
import { hexToWorld } from './units.ts';

const MELT = 0.8;
const VERGE = { from: 0.5, to: 0.85 };
const CAUSEWAY = 0.88;
const OPEN_WATER = 2;
const POND_EVERY = 3;
const SLOPE = 0.8;
const ISLAND = { radius: 0.92, waist: 0.78, wobble: 0.14 };
const MOUND = { radius: 0.56, crest: -0.13 };
const BANK = 0.2;
const REEDS = { out: 0.98, turns: 9, south: 0.3, least: 0.42, most: 0.78, share: 0.62 };
const RAFTS = { share: 0.42, drift: 0.5, depth: 0.95 };
const FIREFLIES = 32;
const GLADE = { x: 5.2, z: 7.5, width: 5.4, depth: 7.6 };
const BUBBLES = 3;
const BLADES = 2;

export const paint = (value: string): string => {
  const { r, g, b } = new THREE.Color(value);
  return `vec3(${[r, g, b].map((part) => part.toFixed(4)).join(', ')})`;
};

const nearest = (places: readonly THREE.Vector3[], x: number, z: number): number => Math.sqrt(places.reduce((least, at) => Math.min(least, (at.x - x) ** 2 + (at.z - z) ** 2), Infinity));

type Shore = [[number, number], [number, number]];

function isthmusesOf(cells: readonly Hex[]): Shore[] {
  const placeOf = (hex: Hex): [number, number] => [hexToWorld(hex).x, hexToWorld(hex).z];
  return cells.flatMap((hex, i) => cells.slice(i).filter((other) => hexDistance(hex, other) === 1).map((other): Shore => [placeOf(hex), placeOf(other)]));
}

export function wetnessOf(level: Level, land: Land): (x: number, z: number) => number {
  const muddy = new Set((level.mud ?? []).map(({ q, r }) => `${q},${r}`));
  const road = [...level.path, ...(level.detour ?? [])];
  const [wet, dry] = [true, false].map((wanted) => road.filter(({ q, r }) => muddy.has(`${q},${r}`) === wanted).map((hex) => hexToWorld(hex)));
  const cells = buildableCells(level);
  const islands = cells.map((hex) => hexToWorld(hex));
  const isthmuses = isthmusesOf(cells);
  const mounds = level.obstacles.filter((_, i) => i % POND_EVERY > 0).map((hex) => hexToWorld(hex));
  const depthAt = (x: number, z: number): number => {
    const wobble = (noise(x * 1.7, z * 1.7) - 0.5) * ISLAND.wobble;
    const isthmus = isthmuses.reduce((least, shore) => Math.min(least, distanceToLine(x, z, shore)), Infinity) - ISLAND.waist;
    const island = Math.min(isthmus, nearest(islands, x, z) - ISLAND.radius);
    const mound = Math.max(MOUND.crest, nearest(mounds, x, z) - MOUND.radius + wobble);
    return THREE.MathUtils.clamp(0.5 + Math.min(island + wobble, mound) / SLOPE, 0, 1);
  };
  return (x, z) => {
    const isFar = land.edge(x, z) > OPEN_WATER;
    if (isFar && z > 0) return 1;
    const away = land.pathDistance(x, z);
    const depth = isFar ? 1 : depthAt(x, z);
    if (away > VERGE.to) return depth;
    const mud = smooth(-MELT, MELT, nearest(dry!, x, z) - nearest(wet!, x, z));
    return THREE.MathUtils.lerp(mud, depth, smooth(VERGE.from, VERGE.to, away));
  };
}

const soil = `
  vec4 marks = texture2D(uMarks, vMarks);
  vec4 above = texture2D(uMarks, vMarks - vec2(0.0, ${BANK.toFixed(2)} / uArea.w));
  vec4 fine = texture2D(uDetail, vWorld.xz * uZoom);
  vec4 broad = texture2D(uDetail, vWorld.zx * 0.043 + 0.31);
  float cloud = broad.b;
  float grit = fine.b - 0.5;
  float road = marks.r * 2.0;
  float away = road + grit * 0.16;
  float verge = smoothstep(${VERGE.from.toFixed(2)}, ${VERGE.to.toFixed(2)}, road);
  float spread = clamp((marks.b - verge) / (1.001 - verge), 0.0, 1.0);
  float mud = smoothstep(0.36, 0.58, spread + spread * (1.0 - spread) * (grit * 9.0 + (0.6 - fine.g) * 1.2));
  float shore = min(road - ${CAUSEWAY.toFixed(2)}, (marks.b - 0.5) * ${SLOPE.toFixed(1)}) + grit * 0.1;
  float crest = min(above.r * 2.0 - ${CAUSEWAY.toFixed(2)}, (above.b - 0.5) * ${SLOPE.toFixed(1)}) + grit * 0.1;
  float open = min(shore, crest);
  float afloat = smoothstep(-0.015, 0.015, shore);
  float bank = afloat * smoothstep(0.015, -0.015, crest);
  float lit = smoothstep(0.38, 0.72, cloud);
  vec3 moss = mix(mix(uGround, uGroundLight, 0.45), uGroundLight * 1.08, lit) * (0.62 + 0.76 * fine.r);
  moss = mix(moss, uBloom, fine.a * smoothstep(0.46, 0.6, cloud));
  moss = mix(moss, (uGroundLight + vec3(0.12, 0.09, 0.0)) * (0.7 + 0.8 * fine.r), 0.75 * smoothstep(0.2, 0.32, vWorld.y));
  moss = mix(moss, uRock * (0.55 + 0.6 * fine.b), smoothstep(0.06, 0.2, 1.0 - vUpright) * smoothstep(0.72, 0.8, away));
  moss = mix(moss, ${paint('#d3cf86')} * (0.74 + 0.5 * fine.r), 0.8 * smoothstep(-0.2, -0.05, shore));
  moss *= 1.0 - 0.42 * smoothstep(0.92, 0.66, away);
  vec3 earth = mix(${paint('#2c2a22')}, ${paint('#7d6444')}, smoothstep(0.2, 0.0, shore)) * (0.7 + 0.6 * fine.b);
  float sheen = texture2D(uDetail, vec2(vWorld.x * 0.05, vWorld.z * 0.21) + 0.37).b;
  vec3 water = mix(${paint('#196470')}, ${paint('#104659')}, smoothstep(0.32, 0.66, cloud));
  water = mix(water, ${paint('#5fa9a2')}, 0.5 * smoothstep(0.56, 0.74, sheen) * smoothstep(0.1, 0.36, open));
  water = mix(${paint('#4a8f7f')}, water, smoothstep(0.0, 0.3, open));
  water = mix(water, ${paint('#dcebcf')}, 0.6 * smoothstep(0.035, 0.0, abs(open - 0.06 - grit * 0.06)));
  water *= 1.0 - 0.45 * smoothstep(0.05, 0.0, open);
  vec3 paving = uPath * mix(0.52, 1.0, smoothstep(0.0, 0.75, fine.g)) * (0.72 + 0.5 * fine.g) * (0.9 + 0.2 * cloud);
  paving = mix(paving, paving * vec3(0.66, 0.78, 0.52), smoothstep(0.36, 0.62, away));
  float swirl = sin(vWorld.x * 2.6 + vWorld.z * 4.4 + fine.b * 15.0);
  vec3 mire = mix(${paint('#412b20')}, ${paint('#735139')}, smoothstep(0.4, 0.66, fine.b)) * (0.88 + 0.2 * fine.g);
  mire = mix(mire, ${paint('#383129')} + ${paint('#a9b8a4')} * 0.35 * smoothstep(-0.2, 0.9, swirl), smoothstep(0.39, 0.35, fine.b));
  mire += ${paint('#e8e2c4')} * (0.2 * smoothstep(0.018, 0.0, abs(fine.b - 0.38)) + 0.12 * smoothstep(0.72, 1.0, swirl));
  paving = mix(paving, mire, mud);
  float blades = away + (fine.r - 0.5) * 0.12 - mud * (0.06 + grit * 1.1);
  vec3 land = mix(moss, mix(water, earth, bank), afloat);
  diffuseColor.rgb = mix(paving, land, smoothstep(0.6, 0.66, blades)) * (1.0 - 0.62 * marks.g);
`;

const hanging = (tree: Sculpt, [x, y, z]: [number, number, number], width: number, length: number, turn: number, [dark, light]: [string, string]): Sculpt =>
  tree.card(new THREE.PlaneGeometry(width, length).rotateZ(Math.PI).translate(0, -length / 2, 0).rotateY(turn).translate(x, y, z), BLADES, light, dark);

function roots(tree: Sculpt, count: number, height: number, reach: number, look: Parameters<Sculpt['add']>[1]): Sculpt {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.3;
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    tree.add(limb([[x * 0.04, height, z * 0.04, 0.055], [x * reach * 0.62, height * 0.72, z * reach * 0.62, 0.042], [x * reach, -0.06, z * reach, 0.03]], 3, 2), look);
  }
  return tree;
}

interface Mangrove {
  bark: string;
  dark: string;
  light: string;
  moss: [string, string];
}

function mangrove({ bark, dark, light, moss }: Mangrove): THREE.BufferGeometry {
  const look = { color: fade('#241c17', bark, -0.1, 0.7) };
  const tree = new Sculpt().add(limb([[0, 0.4, 0, 0.075], [0.04, 0.85, 0.02, 0.065], [-0.04, 1.3, 0, 0.04]], 5, 2), look);
  roots(tree, 6, 0.52, 0.58, look);
  crown(tree, [[0, 1.5, -0.04, 0.42], [0.4, 1.3, 0.12, 0.3], [-0.38, 1.34, 0.1, 0.31]], { dark, light }, 10, 0, 17);
  for (let i = 0; i < 12; i++) {
    const angle = i * 0.5236 + 0.3;
    hanging(tree, [Math.sin(angle) * 0.66, 1.34, Math.cos(angle) * 0.56], 0.34, 0.56 + (i % 3) * 0.16, angle, moss);
  }
  return tree.build();
}

function cypress({ bark, dark, light, moss }: Mangrove): THREE.BufferGeometry {
  const look = { color: fade('#241c17', bark, -0.1, 0.8) };
  const tree = new Sculpt().add(limb([[0, -0.1, 0, 0.24], [0, 0.22, 0, 0.12], [0.02, 0.9, 0, 0.07], [0, 1.5, 0, 0.03]], 5, 3), look);
  roots(tree, 3, 0.34, 0.4, look);
  crown(tree, [[0.02, 1.7, 0, 0.34], [0.2, 1.26, 0.12, 0.42], [-0.18, 1.04, 0.02, 0.44]], { dark, light }, 10, 1, 43);
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.57 + 0.5;
    hanging(tree, [Math.sin(angle) * 0.42, 1.05, Math.cos(angle) * 0.42], 0.28, 0.46, angle, moss);
  }
  return tree.build();
}

const cattails = kept(() => {
  const random = seeded(3);
  const clump = new Sculpt();
  for (let i = 0; i < 3; i++) {
    const [x, z] = [(random() - 0.5) * 0.5, (random() - 0.5) * 0.36];
    const [tall, lean] = [0.85 + i * 0.16, (random() - 0.5) * 0.24];
    const stalk = ([[0, 0.014], [-0.16, 0.016], [-0.1, 0.055], [0.08, 0.055], [0.16, 0.008]] as const).map(([up, radius], ring): [number, number, number, number] => [x + lean * (ring && tall + up), ring && tall + up, z, radius]);
    clump.add(limb(stalk, 3, 4), { color: ({ y }) => new THREE.Color(y > tall - 0.13 ? '#7d4a28' : '#7f8f45') });
  }
  for (let i = 0; i < 9; i++) {
    const [turn, lean, tall] = [i * 2.4, 0.18 + (i % 3) * 0.17, 0.95 - (i % 4) * 0.12];
    const blade = new THREE.ConeGeometry(0.06, tall, 3, 1, true).scale(1, 1, 0.5).translate(0, tall / 2, 0).rotateX(lean).rotateY(turn);
    clump.add(blade, { color: fade('#2f5a3c', '#bccb68', 0, 0.8) }, { at: [Math.sin(turn) * 0.1, -0.02, Math.cos(turn) * 0.1] });
  }
  return clump.build();
});

const reeds = kept(() => {
  const clump = new Sculpt();
  for (let i = 0; i < 7; i++) {
    const [turn, lean, tall] = [i * 2.4, 0.14 + (i % 3) * 0.13, 0.72 - (i % 4) * 0.1];
    clump.add(new THREE.ConeGeometry(0.045, tall, 3, 1, true).scale(1, 1, 0.5).translate(0, tall / 2, 0).rotateX(lean).rotateY(turn), { color: fade('#2f5a3c', '#c9d678', 0, 0.6) }, { at: [Math.sin(turn) * 0.12, -0.02, Math.cos(turn) * 0.09] });
  }
  for (const [x, tall] of [[-0.05, 0.86], [0.1, 0.7]] as const) {
    clump.add(new THREE.CylinderGeometry(0.012, 0.016, tall, 3, 1, true), { color: '#7f8f45' }, { at: [x, tall / 2, 0] });
    clump.add(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 5, 1), { color: '#7d4a28' }, { at: [x, tall, 0] });
  }
  return clump.build();
});

const orchids = (): THREE.BufferGeometry =>
  new Sculpt()
    .leaves(new THREE.Vector3(0, 0.18, 0), new THREE.Vector3(0.32, 0.28, 0.32), 20, 0.21, '#5b4a96', '#d0b8f4', 0, 8)
    .leaves(new THREE.Vector3(0.32, 0.12, 0.12), new THREE.Vector3(0.22, 0.2, 0.22), 12, 0.17, '#5b4a96', '#d0b8f4', 0, 15)
    .build();

function mushroom(g: Sculpt, x: number, y: number, z: number, size: number): Sculpt {
  return g
    .add(new THREE.CylinderGeometry(size * 0.22, size * 0.3, size * 1.1, 4, 1, true), { color: '#d9e6c4', glow: 0.3 }, { at: [x, y + size * 0.4, z] })
    .add(new THREE.SphereGeometry(size, 7, 2, 0, Math.PI * 2, 0, Math.PI / 2), { color: ({ y: at }) => new THREE.Color('#3fb7a0').lerp(new THREE.Color('#c9ffe2'), smooth(y + size * 0.8, y + size * 1.5, at)), glow: 0.8 }, { at: [x, y + size * 0.85, z], scale: [1, 0.7, 1] });
}

const STONE = '#8f9a90';
const MOSS = '#6f9a4e';

function mushroomRock(): THREE.BufferGeometry {
  const look = { color: mossy(STONE, MOSS, 0.5) };
  const g = new Sculpt()
    .add(ball(0.46, 1, 0.3, 4), look, { at: [0, 0.16, 0], scale: [1, 0.86, 0.9] })
    .add(ball(0.27, 1, 0.3, 9), look, { at: [0.42, 0.07, 0.2], scale: [1, 0.8, 1.1] });
  mushroom(g, -0.32, 0.1, 0.34, 0.1);
  mushroom(g, -0.16, 0.04, 0.46, 0.07);
  mushroom(g, 0.14, 0.12, 0.44, 0.085);
  return g.build();
}

function mossyStone(): THREE.BufferGeometry {
  return new Sculpt().add(ball(0.4, 1, 0.34, 21), { color: mossy(STONE, MOSS, 0.6) }, { at: [0, 0.05, 0], scale: [1.1, 0.55, 0.85] }).build();
}

function lilies(pads: [x: number, z: number, radius: number, turn: number][], flowers: [x: number, z: number, size: number][]): THREE.BufferGeometry {
  const g = new Sculpt();
  pads.forEach(([x, z, radius, turn], i) => g.add(new THREE.CircleGeometry(radius, 9, turn, 5.6), { color: ({ x: px, z: pz }) => new THREE.Color('#4d8a4a').lerp(new THREE.Color('#a3c662'), smooth(0, radius, Math.hypot(px - x, pz - z))) }, { at: [x, 0.02 + i * 0.004, z], turn: [-Math.PI / 2, 0, 0] }));
  for (const [x, z, size] of flowers) {
    for (const [ring, petals] of [[1, 6], [0.62, 5]] as const) {
      for (let i = 0; i < petals; i++) {
        const angle = (i / petals) * Math.PI * 2 + ring;
        g.add(new THREE.ConeGeometry(size * 0.3, size * ring * 1.1, 3, 1, true), { color: ({ y }) => new THREE.Color('#e58fb4').lerp(new THREE.Color('#fff1f4'), smooth(0.03, 0.05 + size, y)) }, { at: [x + Math.sin(angle) * size * 0.5 * ring, 0.05 + (1 - ring) * size * 0.9, z + Math.cos(angle) * size * 0.5 * ring], turn: [Math.cos(angle) * 0.9 * ring, 0, -Math.sin(angle) * 0.9 * ring] });
      }
    }
    g.add(new THREE.OctahedronGeometry(size * 0.24), { color: '#ffd35c' }, { at: [x, 0.06 + size * 0.45, z] });
  }
  return g.build();
}

const raft = kept(() => lilies([[-0.22, 0.12, 0.21, 0.4], [0.2, 0.24, 0.17, 2.2], [0.16, -0.16, 0.2, 4], [-0.2, -0.24, 0.14, 5.2], [0.02, 0.42, 0.11, 1]], [[-0.16, 0.08, 0.14], [0.22, -0.12, 0.11]]));

function dress(level: Level, land: Land): Dressing[] {
  const random = seeded(1207);
  const wetness = wetnessOf(level, land);
  const standing: Dressing[] = [];
  for (const hex of level.water ? buildableCells(level) : []) {
    const { x, z } = hexToWorld(hex);
    for (let i = 0; i < REEDS.turns; i++) {
      const angle = ((i + random() * 0.6) / REEDS.turns) * Math.PI * 2;
      const [rx, rz] = [x + Math.sin(angle) * REEDS.out, z + Math.cos(angle) * REEDS.out];
      const depth = wetness(rx, rz);
      if (Math.cos(angle) < REEDS.south && depth > REEDS.least && depth < REEDS.most && land.pathDistance(rx, rz) > 1 && random() < REEDS.share) standing.push({ geometry: reeds(), x: rx, z: rz, scale: 0.7 + random() * 0.35, shade: 0.2 });
    }
  }
  const blocked = new Set(level.obstacles.map(({ q, r }) => `${q},${r}`));
  for (const hex of level.water ?? []) {
    const at = hexToWorld(hex);
    const [x, z] = [at.x + (random() - 0.5) * RAFTS.drift, at.z + (random() - 0.5) * RAFTS.drift];
    if (random() < RAFTS.share && !blocked.has(`${hex.q},${hex.r}`) && wetness(x, z) >= RAFTS.depth && land.pathDistance(x, z) > 1.3) standing.push({ geometry: raft(), x, z, scale: 0.62 + random() * 0.3, shade: 0.25 });
  }
  return standing;
}

function stir(level: Level): THREE.Mesh {
  const random = seeded(808);
  const places: number[] = [];
  const seeds: number[] = [];
  for (let i = 0; i < FIREFLIES; i++) {
    const [angle, out] = [random() * Math.PI * 2, 0.95 + random() * 0.35];
    places.push(GLADE.x + Math.sin(angle) * GLADE.width * out, 0.4 + random() * 1.4, GLADE.z + Math.cos(angle) * GLADE.depth * out);
    seeds.push(random(), random(), random(), 0);
  }
  for (const hex of level.mud ?? []) {
    const at = hexToWorld(hex, PATH_LEVEL + 0.015);
    for (let i = 0; i < BUBBLES; i++) {
      const angle = ((i + random() * 0.6) / BUBBLES) * Math.PI * 2;
      places.push(at.x + Math.sin(angle) * 0.36, at.y, at.z + Math.cos(angle) * 0.36);
      seeds.push(random(), random(), random(), 1);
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
      varying vec2 vLife;
      void main() {
        vAt = position.xy;
        float life = fract(uTime * (0.16 + seed.x * 0.14) + seed.y);
        vLife = vec2(life, seed.w);
        if (seed.w > 0.5) {
          float size = life < 0.7 ? 0.09 * smoothstep(0.0, 0.6, life) * (0.7 + seed.z * 0.6) : 0.09 + 0.16 * (life - 0.7) / 0.3;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(place + vec3(position.x, 0.0, -position.y) * size, 1.0);
          return;
        }
        vec3 at = place + vec3(sin(uTime * 0.31 + seed.x * 40.0), 0.35 * sin(uTime * 0.43 + seed.y * 40.0), cos(uTime * 0.27 + seed.z * 40.0)) * 0.9;
        gl_Position = projectionMatrix * (modelViewMatrix * vec4(at, 1.0) + vec4(position.xy * 0.13, 0.0, 0.0));
      }`,
    fragmentShader: `
      varying vec2 vAt;
      varying vec2 vLife;
      void main() {
        float away = length(vAt);
        if (away > 1.0) discard;
        if (vLife.y > 0.5) {
          float isWhole = step(vLife.x, 0.7);
          float rim = smoothstep(0.55, 0.85, away) * smoothstep(1.0, 0.9, away);
          float shine = smoothstep(0.34, 0.16, length(vAt - vec2(-0.3, 0.36)));
          float body = isWhole * smoothstep(1.0, 0.9, away) * 0.55;
          float light = mix(rim * (1.0 - vLife.x) * 2.4, max(rim * 0.7, shine), isWhole);
          gl_FragColor = vec4(mix(${paint('#4a3322')}, ${paint('#e6ecd2')}, light) * max(body, light), max(body, light));
        } else {
          float glow = pow(1.0 - away, 2.2) * 0.75 + smoothstep(0.22, 0.1, away);
          gl_FragColor = vec4(${paint('#ffe27a')} * glow * smoothstep(0.05, 0.5, sin(vLife.x * 3.1416)), 0.0);
        }
        #include <colorspace_fragment>
      }`,
  });
  return Object.assign(new THREE.Mesh(shape, material), { frustumCulled: false, renderOrder: 4 });
}

export const marsh: Biome = {
  id: 'marsh',
  ground: ['#3a7050', '#86a856'],
  wild: '#1f5150',
  bloom: '#fff2b8',
  path: '#cdbfa2',
  rock: '#77807a',
  mist: '#d4d6b3',
  sky: '#d4d6b3',
  sun: { color: '#ffdca0', intensity: 2.7 },
  shade: { sky: '#dcebe0', ground: '#5d7054', intensity: 1.4 },
  crafts: { stone: '#b9bfb0', moss: '#6f9550', timber: '#33291f', lacquer: '#bf3f2c', roof: '#2b3a3b', gold: '#f3c559', flame: '#ffb04a', magic: '#8fe9ff' },
  plants: kept(() => [
    { geometry: mangrove({ bark: '#7a6350', dark: '#3f7d45', light: '#c6df78', moss: ['#7a55c4', '#dcb4ff'] }), share: 0.34 },
    { geometry: cypress({ bark: '#6b5a4a', dark: '#1d4b41', light: '#5c9268', moss: ['#1d4b41', '#8fae86'] }), share: 0.36 },
    { geometry: cattails(), share: 0.3 },
  ]),
  shrubs: kept(() => [
    { geometry: cattails(), share: 0.6 },
    { geometry: orchids(), share: 0.4 },
  ]),
  rocks: kept(() => [
    { geometry: mushroomRock(), share: 0.3 },
    { geometry: mossyStone(), share: 0.7 },
  ]),
  tufts: kept(() => [
    { geometry: new Sculpt().card(new THREE.PlaneGeometry(0.46, 0.46).translate(0, 0.19, 0).rotateX(-0.45).rotateY(-0.4), BLADES, '#3f7044', '#b8cc74').card(new THREE.PlaneGeometry(0.4, 0.36).translate(0, 0.14, 0).rotateX(-0.45).rotateY(0.5), BLADES, '#3f7044', '#b8cc74').build(), share: 1 },
  ]),
  particle: null,
  soil: {
    name: 'marsh',
    color: soil,
    relief: 0,
    wild: wetnessOf,
    pond: raft,
    dress,
    stir,
  },
  weather: surge,
};
