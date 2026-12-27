import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../models/parts.ts';
import type { Biome } from './biomes.ts';
import { evenings } from './evenings.ts';
import type { Evening } from './evenings.ts';
import type { Marks } from './ground.ts';
import { paint } from './marsh.ts';
import { breeze, declared, groundMaterial, mottled, placeInWorld, propMaterials } from './materials.ts';
import type { Mood, Shader } from './materials.ts';

export interface Veil {
  marks: Marks;
  past: Marks;
  blend: THREE.Texture;
  share: { value: number };
}

const PUFFS = 256;
const PUFF_SPAN = 14;
const GROUND_ZOOM = 1.9;
const SKIRT = { size: 160, depth: 0.05 };
export const LAST = { ground: 1, skirt: 2 };
const evening = { ground: ['#26452f', '#4d6638'], wild: '#1b3229', bloom: '#56694c', path: '#8f8983', rock: '#59627d' } satisfies Partial<Biome>;

const eased = (t: number): number => t * t * (3 - 2 * t);

function wovenNoise(random: () => number): (x: number, y: number, period: number, octaves: number) => number {
  const table = Float32Array.from({ length: 65536 }, random);
  const value = (x: number, y: number, period: number): number => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = eased(x - i);
    const v = eased(y - j);
    const near = i % period;
    const low = j % period;
    const left = ((near * 37 + period * 7) & 255) << 8;
    const right = (((near + 1 === period ? 0 : near + 1) * 37 + period * 7) & 255) << 8;
    const top = (low * 59 + period * 13) & 255;
    const bottom = ((low + 1 === period ? 0 : low + 1) * 59 + period * 13) & 255;
    return (table[left + top]! * (1 - u) + table[right + top]! * u) * (1 - v) + (table[left + bottom]! * (1 - u) + table[right + bottom]! * u) * v;
  };
  return (x, y, period, octaves) => {
    let sum = 0;
    let weight = 0;
    let share = 0.5;
    let scale = period;
    for (let n = 0; n < octaves; n++) {
      sum += share * value(x * scale, y * scale, scale);
      weight += share;
      share /= 2;
      scale *= 2;
    }
    return sum / weight;
  };
}

function cloudHeads(random: () => number): (x: number, y: number, period: number) => number {
  const cells = Float32Array.from({ length: 64 * 64 * 3 }, random);
  const wrap = (n: number, period: number): number => (n < 0 ? n + period : n >= period ? n - period : n);
  return (x, y, period) => {
    const px = x * period;
    const py = y * period;
    const i = Math.floor(px);
    const j = Math.floor(py);
    let best = 0;
    for (let a = i - 1; a <= i + 1; a++) {
      const line = wrap(a, period) * 64;
      for (let b = j - 1; b <= j + 1; b++) {
        const cell = (line + wrap(b, period)) * 3;
        const radius = 0.62 + 0.5 * cells[cell + 2]!;
        const dx = px - a - cells[cell]!;
        const dy = py - b - cells[cell + 1]!;
        const room = radius * radius - dx * dx - dy * dy;
        if (room > best) best = room;
      }
    }
    return Math.sqrt(best);
  };
}

export function drawPuffs(): { size: number; data: Uint8Array<ArrayBuffer> } {
  const random = seeded(48);
  const cloud = wovenNoise(random);
  const heads = cloudHeads(random);
  const heights = new Float32Array(PUFFS * PUFFS);
  for (let row = 0; row < PUFFS; row++) {
    for (let column = 0; column < PUFFS; column++) {
      const [u, v] = [column / PUFFS, row / PUFFS];
      const [x, y] = [u + (cloud(u, v, 16, 4) - 0.5) * 0.049, v + (cloud(v + 0.37, u + 0.11, 16, 4) - 0.5) * 0.049];
      heights[row * PUFFS + column] = 0.34 * cloud(u, v, 5, 3) + 0.34 * heads(x, y, 12) + 0.17 * heads(x, y, 28) + 0.1 * heads(x, y, 62) + 0.16 * cloud(u, v, 40, 3);
    }
  }
  const data = new Uint8Array(PUFFS * PUFFS * 4);
  const at = (row: number, column: number): number => heights[((row + PUFFS) % PUFFS) * PUFFS + ((column + PUFFS) % PUFFS)]!;
  for (let row = 0; row < PUFFS; row++) {
    for (let column = 0; column < PUFFS; column++) {
      const height = at(row, column);
      const slope = (at(row, column + 2) - height) * -0.7 + (at(row - 2, column) - height) * 0.75;
      const light = 0.44 + (height - 0.56) * 1.3 + slope * 2.1;
      data.set([height, light, 0, 1].map((value) => Math.round(THREE.MathUtils.clamp(value, 0, 1) * 255)), (row * PUFFS + column) * 4);
    }
  }
  return { size: PUFFS, data };
}

let puffs: THREE.DataTexture | undefined;

function puffsTexture(): THREE.DataTexture {
  if (puffs) return puffs;
  const { size, data } = drawPuffs();
  puffs = new THREE.DataTexture(data, size, size);
  puffs.wrapS = puffs.wrapT = THREE.RepeatWrapping;
  puffs.magFilter = puffs.minFilter = THREE.LinearFilter;
  puffs.needsUpdate = true;
  return puffs;
}

const mistDeclared = `
  uniform sampler2D uPuffs;
  vec3 underMist(vec3 color, vec3 at, vec2 above, float near, float far, vec3 air) {
    float cover = max(near * 0.85, far);
    if (cover < 0.004) return color;
    vec2 wide = textureLod(uPuffs, above / ${PUFF_SPAN.toFixed(1)} + uTime * vec2(0.0045, 0.0016), 0.0).rg;
    vec2 fine = textureLod(uPuffs, vec2(above.x * 0.8 + above.y * 0.6, above.y * 0.8 - above.x * 0.6) / 6.1 - uTime * vec2(0.0032, -0.0041), 0.0).rg;
    vec2 puff = wide * 0.72 + fine * 0.28;
    float height = 0.56 + (puff.x - 0.5) * 1.15;
    float light = clamp(0.5 + (puff.y - 0.7) * 2.3, 0.0, 1.0);
    float tall = smoothstep(0.08, 1.44, at.y);
    float veil = smoothstep(0.05, 1.12, cover + (height - 0.56) * 0.9 * smoothstep(0.02, 0.5, cover)) * 0.84;
    veil = clamp(veil - tall * (0.42 * (1.0 - smoothstep(0.8, 1.0, cover)) + 0.16), 0.0, 1.0) * (0.8 + 0.2 * smoothstep(0.35, 0.75, height));
    vec3 grey = vec3(dot(color, vec3(0.3, 0.59, 0.11))) * vec3(0.97, 1.0, 1.02);
    vec3 cloud = light < 0.5 ? mix(vec3(0.459, 0.482, 0.514), vec3(0.690, 0.710, 0.729), light * 2.0) : mix(vec3(0.690, 0.710, 0.729), vec3(0.933, 0.937, 0.937), light * 2.0 - 1.0);
    return mix(mix(color, grey, clamp(veil * 1.5, 0.0, 1.0) * 0.85), cloud * air, veil);
  }
`;

const seenAbove = `
  vec3 toEye = cameraPosition - vWorld;
  vec2 above = vWorld.xz + toEye.xz * max(0.0, 0.6 - vWorld.y) / max(toEye.y, 0.001);
`;

const laidMist = `
  #include <dithering_fragment>
  ${seenAbove}
  gl_FragColor.rgb = underMist(gl_FragColor.rgb, vWorld, above, mistHere, mistAt((above - uArea.xy) / uArea.zw), airOf(blend));
`;

const columnsOf = (part: (evening: Evening) => string): string => `mat4x3(${Object.values(evenings).map(part).join(', ')})`;
const numbers = (values: readonly number[]): string => `vec3(${values.map((value) => value.toFixed(4)).join(', ')})`;

const marksDeclared = `
  uniform sampler2D uPast;
  uniform sampler2D uBlend;
  uniform float uShare;
  float mistOver(vec2 at, float now) {
    return uShare < 1.0 ? mix(textureLod(uPast, at, 0.0).a, now, uShare) : now;
  }
  float mistAt(vec2 at) {
    return mistOver(at, textureLod(uMarks, at, 0.0).a);
  }
  vec4 blendUnder(vec2 at, float mist) {
    return textureLod(uBlend, at, 0.0) * clamp(5.0 - 5.0 * mist, 0.0, 1.0);
  }
  vec3 airOf(vec4 blend) {
    return vec3(1.0) + ${columnsOf(({ air }) => numbers(air.map((value) => value - 1)))} * blend;
  }
`;

const mistOnCorners = `
  ${placeInWorld}
  ${seenAbove}
  vMist = vec2(mistAt(vMarks), mistAt((above - uArea.xy) / uArea.zw));
  vAir = airOf(blendUnder(vMarks, vMist.x));
`;

const laidMistOnCorners = `
  #include <dithering_fragment>
  ${seenAbove}
  gl_FragColor.rgb = underMist(gl_FragColor.rgb, vWorld, above, vMist.x, vMist.y, vAir);
`;

const cornersDeclared = 'varying vec2 vMist;\nvarying vec3 vAir;';

const readMarks = 'vec4 marks = texture2D(uMarks, vMarks);';
const soils = { uGround: 'ground', uGroundLight: 'light', uWild: 'wild', uBloom: 'bloom', uPath: 'path' } as const satisfies Record<string, keyof Evening['soil']>;
const localName = (uniform: string): string => `local${uniform.slice(1)}`;

const localSoil = `
  ${readMarks}
  float mistHere = mistOver(vMarks, marks.a);
  vec4 blend = blendUnder(vMarks, mistHere);
  float strange = dot(blend, vec4(1.0));
  ${Object.keys(soils).map((uniform) => `vec3 ${localName(uniform)} = ${uniform};`).join('\n')}
  if (strange > 0.0) {
    float home = max(0.0, 1.0 - strange);
    ${Object.entries(soils).map(([uniform, part]) => `${localName(uniform)} = ${uniform} * home + ${columnsOf(({ soil }) => paint(soil[part]))} * blend;`).join('\n')}
  }
  ${Object.keys(soils).map((uniform) => `#define ${uniform} ${localName(uniform)}`).join('\n')}
`;

const reliefs = `
  if (strange > 0.0) {
    float ground = smoothstep(0.6, 0.66, blades);
    ${Object.values(evenings).map(({ relief }, i) => `if (blend[${i}] > 0.0) {\nfloat share = blend[${i}];\n${relief}\n}`).join('\n')}
  }
`;

const moonlight = `
  vec3 facing = inverseTransformDirection(normal, viewMatrix);
  float moon = max(0.0, dot(facing, vec3(-0.578, 0.671, 0.466)));
  float ember = max(0.0, dot(facing, vec3(0.810, 0.456, 0.354)));
  reflectedLight.directDiffuse = diffuseColor.rgb * (vec3(0.17, 0.21, 0.36) * (0.62 + 0.38 * facing.y) + vec3(0.50, 0.57, 0.74) * moon + vec3(0.34, 0.20, 0.11) * ember);
`;

function moodOf(veil: Veil, isOnCorners = false): Mood {
  return {
    name: 'dusk',
    adapt: (shader) => {
      Object.assign(shader.uniforms, { uPast: { value: veil.past.texture }, uBlend: { value: veil.blend }, uShare: veil.share, uPuffs: { value: puffsTexture() } });
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${marksDeclared}${mistDeclared}\nvoid main() {`)
        .replace('#include <lights_fragment_begin>', moonlight)
        .replace('#include <lights_fragment_maps>', '')
        .replace('#include <lights_fragment_end>', '')
        .replace('#include <dithering_fragment>', isOnCorners ? laidMistOnCorners : laidMist);
      if (!isOnCorners) {
        shader.fragmentShader = shader.fragmentShader.replace(readMarks, localSoil).replace('#include <alphamap_fragment>', reliefs);
        return;
      }
      shader.vertexShader = shader.vertexShader.replace('void main() {', `${cornersDeclared}\n${marksDeclared}\nvoid main() {`).replace(placeInWorld, mistOnCorners);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${cornersDeclared}\nvoid main() {`).replace(mottled, '');
    },
  };
}

export function duskGround(biome: Biome, veil: Veil): THREE.Material {
  const material = groundMaterial({ ...biome, ...evening, ground: [...evening.ground] as [string, string] }, veil.marks, GROUND_ZOOM, moodOf(veil));
  material.addEventListener('dispose', () => {
    veil.past.texture.dispose();
    veil.blend.dispose();
  });
  return material;
}

export const duskProps = (veil: Veil): THREE.Material[] => propMaterials(veil.marks, moodOf(veil, true));

const towerColor = `
  vec3 lamp = texture2D(uLight, vMapUv).rgb;
  float lit = step(0.004, max(vColor.r, max(vColor.g, vColor.b)));
  vec3 asleep = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.34, 0.37, 0.47) * (1.0 - 0.8 * max(lamp.r, lamp.g));
  vec3 awake = mix(diffuseColor.rgb * (1.15 + 0.5 * lamp.r), vColor.rgb * 1.1 + 0.06, smoothstep(0.3, 0.7, lamp.g)) + vColor.rgb * lamp.b * lamp.b * 0.8;
  diffuseColor.rgb = mix(asleep, awake, lit);
`;

export function duskTowers(veil: Veil, color: THREE.Texture, light: THREE.Texture): THREE.Material {
  const material = new THREE.MeshBasicMaterial({ map: color, fog: false });
  const { x, z, width, depth } = veil.marks.area;
  const mood = moodOf(veil, true);
  material.onBeforeCompile = (shader: Shader) => {
    Object.assign(shader.uniforms, { uMarks: { value: veil.marks.texture }, uArea: { value: new THREE.Vector4(x, z, width, depth) }, uTime: breeze, uLight: { value: light } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${declared}`).replace('#include <project_vertex>', `#include <project_vertex>\n${placeInWorld}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${declared}\nuniform sampler2D uLight;`).replace('#include <color_fragment>', towerColor);
    mood.adapt(shader);
  };
  material.customProgramCacheKey = () => `towers-${mood.name}`;
  return material;
}

export function duskSkirt(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: breeze, uPuffs: { value: puffsTexture() } },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vWorld;
      ${mistDeclared}
      void main() {
        ${seenAbove}
        gl_FragColor = vec4(underMist(vec3(0.07, 0.15, 0.12), vWorld, above, 1.0, 1.0, vec3(1.0)), 1.0);
      }`,
  });
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(SKIRT.size, SKIRT.size).rotateX(-Math.PI / 2), material);
  skirt.position.y = -SKIRT.depth;
  skirt.frustumCulled = false;
  skirt.renderOrder = LAST.skirt;
  return skirt;
}

export function choiceRing(): THREE.Mesh {
  const rings = [[0.575, 0.612], [0.642, 0.664]].map(([inner, outer]) => new THREE.RingGeometry(inner, outer, 72, 1));
  const ring = new THREE.Mesh(mergeGeometries(rings).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, depthWrite: false, fog: false }));
  for (const flat of rings) flat.dispose();
  ring.visible = false;
  ring.renderOrder = 2;
  return ring;
}
