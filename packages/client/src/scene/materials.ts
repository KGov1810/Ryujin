import * as THREE from 'three';
import { V, seeded } from '../models/parts.ts';
import type { Biome } from './biomes.ts';
import { FAR } from './ground.ts';
import type { Marks } from './ground.ts';

const LEAF = 128;
const TILES = 3;
const LEAVES = { width: LEAF * TILES, height: LEAF };
const DETAIL = 512;
const DETAIL_SPAN = 4;

export const SOLID = 0;
export const FOLIAGE = 1;
export const leafTile = (tile: number): [number, number] => [(LEAF * tile + 1) / LEAVES.width, (LEAF * (tile + 1) - 1) / LEAVES.width];

export const breeze = { value: 0 };

type Dot = (x: number, y: number, value: number) => void;

function stroke(dot: Dot, x: number, y: number, angle: number, length: number, width: number, tone: (along: number, across: number) => number): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const reach = length + width;
  const most = Math.trunc(2 * reach);
  for (let row = 0; row <= most; row++) {
    const j = row - reach;
    const [near, far] = Math.abs(cos) > Math.abs(sin) ? [(-j * sin) / cos, (length - j * sin) / cos] : [(j * cos - width) / sin, (j * cos + width) / sin];
    const last = Math.min(most, Math.ceil(Math.max(near, far) + reach));
    for (let column = Math.max(0, Math.floor(Math.min(near, far) + reach)); column <= last; column++) {
      const i = column - reach;
      const along = (i * cos + j * sin) / length;
      const across = (j * cos - i * sin) / width;
      if (along < 0 || along > 1 || Math.abs(across) > Math.sin(Math.PI * Math.sqrt(along))) continue;
      dot(Math.round(x + i), Math.round(y + j), tone(along, across));
    }
  }
}

function drawLeaves(): THREE.DataTexture {
  const { width, height } = LEAVES;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([150, 150, 150, 0], i * 4);
  const random = seeded(77);
  const inTile = (tile: number): Dot => (x, y, value) => {
    if (x < 1 || y < 0 || x >= LEAF - 1 || y >= LEAF) return;
    const light = Math.round(THREE.MathUtils.clamp(value, 0, 1) * 255);
    data.set([light, light, light, 255], (y * width + tile * LEAF + x) * 4);
  };
  const middle = LEAF / 2;
  for (let i = 0; i < 90; i++) {
    const out = Math.sqrt(1 - i / 90) * 42;
    const around = i * 2.399;
    const tone = 0.62 + (i / 90) * 0.26 + random() * 0.12;
    stroke(inTile(0), middle + Math.cos(around) * out, middle + Math.sin(around) * out, around + (random() - 0.5) * 1.6, 19, 6.5, (_, across) => tone + (across > 0 ? 0.05 : -0.06));
  }
  for (let i = 0; i < 80; i++) {
    const around = i * 2.399;
    const from = 6 + random() * 16;
    const tone = 0.6 + (i / 80) * 0.3;
    stroke(inTile(1), middle + Math.cos(around) * from, middle + Math.sin(around) * from, around + (random() - 0.5) * 0.5, 34 + random() * 10, 3.6, (along) => tone + along * 0.16);
  }
  for (let i = 0; i < 24; i++) stroke(inTile(2), 22 + random() * 84, 0, Math.PI / 2 + (random() - 0.5) * 1.1, 70 + random() * 48, 4.4, (along) => 0.55 + along * 0.45);
  const texture = new THREE.DataTexture(data, width, height);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function tiledNoise(random: () => number, cells: number): (u: number, v: number) => number {
  const values = Float32Array.from({ length: cells * cells }, random);
  const at = (i: number, j: number): number => values[(j % cells) * cells + (i % cells)]!;
  return (u, v) => {
    const i = Math.floor(u * cells);
    const j = Math.floor(v * cells);
    const x = THREE.MathUtils.smoothstep(u * cells - i, 0, 1);
    const y = THREE.MathUtils.smoothstep(v * cells - j, 0, 1);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(i, j), at(i + 1, j), x), THREE.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), x), y);
  };
}

function pavingOf(random: () => number): (u: number, v: number) => number {
  const CELLS = 13;
  const stones = Array.from({ length: CELLS * CELLS }, () => ({ x: 0.5 + (random() - 0.5) * 0.62, y: 0.5 + (random() - 0.5) * 0.62, tone: random() }));
  return (u, v) => {
    const x = u * CELLS;
    const y = v * CELLS;
    let first = 9;
    let second = 9;
    let tone = 0;
    let lit = 0;
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
      for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
        const stone = stones[((j + CELLS) % CELLS) * CELLS + ((i + CELLS) % CELLS)]!;
        const dx = x - i - stone.x;
        const dy = y - j - stone.y;
        const away = Math.max(Math.abs(dx), Math.abs(dy)) * 0.55 + Math.hypot(dx, dy) * 0.55;
        if (away < first) {
          second = first;
          first = away;
          tone = stone.tone;
          lit = -dx - dy;
        } else second = Math.min(second, away);
      }
    }
    return THREE.MathUtils.smoothstep(second - first, 0.02, 0.16) * (0.66 + tone * 0.2 + lit * 0.12);
  };
}

function drawDetail(): THREE.DataTexture {
  const data = new Uint8Array(DETAIL * DETAIL * 4);
  const random = seeded(2026);
  const layers = [4, 8, 16, 32].map((cells) => tiledNoise(random, cells));
  const paving = pavingOf(random);
  for (let y = 0, i = 0; y < DETAIL; y++) {
    for (let x = 0; x < DETAIL; x++, i += 4) {
      const u = x / DETAIL;
      const v = y / DETAIL;
      const cloud = layers.reduce((sum, layer, n) => sum + layer(u, v) / 2 ** (n + 1), 0) / 0.9375;
      data[i] = 105;
      data[i + 1] = paving(u, v) * 255;
      data[i + 2] = cloud * 255;
    }
  }
  const into = (channel: number): Dot => (x, y, value) => {
    data[(((y + DETAIL) % DETAIL) * DETAIL + ((x + DETAIL) % DETAIL)) * 4 + channel] = Math.round(THREE.MathUtils.clamp(value, 0, 1) * 255);
  };
  for (let i = 0; i < 9000; i++) {
    const tone = 0.42 + random() * 0.34;
    stroke(into(0), random() * DETAIL, random() * DETAIL, -Math.PI / 2 + (random() - 0.5) * 1.5, 13 + random() * 9, 1.7, (along) => tone + (along - 0.5) * 0.3);
  }
  for (let i = 0; i < 46; i++) {
    const [x, y, turn] = [random() * DETAIL, random() * DETAIL, random() * 6];
    for (let petal = 0; petal < 5; petal++) stroke(into(3), x, y, turn + petal * 1.257, 6.5, 2.6, () => 1);
  }
  const texture = new THREE.DataTexture(data, DETAIL, DETAIL);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function drawGlow(ragged: boolean): THREE.DataTexture {
  const SIZE = 64;
  const data = new Uint8Array(SIZE * SIZE * 4);
  const cloud = tiledNoise(seeded(9), 6);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const u = (i % SIZE) / (SIZE - 1);
    const v = Math.floor(i / SIZE) / (SIZE - 1);
    const near = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2);
    const value = ragged ? THREE.MathUtils.smoothstep(near * (0.55 + cloud(u, v)), 0.08, 0.95) : near * near;
    data.set([255, 255, 255, Math.round(value * 255)], i * 4);
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function kept<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}

const leaves = kept(drawLeaves);
const detail = kept(drawDetail);
export const softLight = kept(() => drawGlow(false));
export const wisp = kept(() => drawGlow(true));

export const placeInWorld = `
  vec4 spot = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    spot = instanceMatrix * spot;
  #endif
  vWorld = (modelMatrix * spot).xyz;
  vMarks = (vWorld.xz - uArea.xy) / uArea.zw;
`;

const veilFrom = (mist: string): string => `
  #include <fog_fragment>
  #ifdef USE_FOG
    float veil = ${mist};
    veil += veil * (1.0 - veil) * (0.7 * sin(vWorld.x * 0.55 + uTime * 0.22) * sin(vWorld.z * 0.5 - uTime * 0.17) - 0.9 * smoothstep(0.3, 2.2, vWorld.y));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(veil, 0.0, 1.0));
  #endif
`;

export const declared = `
  uniform sampler2D uMarks;
  uniform sampler2D uDetail;
  uniform vec4 uArea;
  uniform float uTime;
  varying vec3 vWorld;
  varying vec2 vMarks;
`;

export type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

export interface Mood {
  name: string;
  adapt(shader: Shader): void;
}

const keyOf = (name: string, mood?: Mood): string => (mood ? `${name}-${mood.name}` : name);

function placeUnderMist(shader: Shader, marks: Marks, mist = 'texture2D(uMarks, vMarks).a'): void {
  const { x, z, width, depth } = marks.area;
  Object.assign(shader.uniforms, { uMarks: { value: marks.texture }, uDetail: { value: detail() }, uArea: { value: new THREE.Vector4(x, z, width, depth) }, uTime: breeze });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${declared}`).replace('#include <project_vertex>', `#include <project_vertex>\n${placeInWorld}`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${declared}`).replace('#include <fog_fragment>', veilFrom(mist));
}

const groundColor = `
  vec4 marks = texture2D(uMarks, vMarks);
  vec4 fine = texture2D(uDetail, vWorld.xz * uZoom);
  vec4 broad = texture2D(uDetail, vWorld.zx * 0.043 + 0.31);
  float cloud = broad.b;
  float away = marks.r * ${FAR.toFixed(1)} + (fine.b - 0.5) * 0.16;
  vec3 grass = mix(uGround, uGroundLight, smoothstep(0.34, 0.66, cloud));
  grass = mix(grass, uWild, marks.b * (0.75 + 0.25 * fine.b)) * (0.62 + 0.76 * fine.r);
  grass = mix(grass, uBloom, fine.a * smoothstep(0.46, 0.6, cloud) * (1.0 - marks.b));
  grass = mix(grass, (uGroundLight + vec3(0.12, 0.08, 0.0)) * (0.7 + 0.8 * fine.r), 0.75 * smoothstep(0.2, 0.32, vWorld.y) * (1.0 - marks.b));
  vec3 cliff = uRock * (0.55 + 0.6 * fine.b);
  grass = mix(grass, cliff, smoothstep(0.06, 0.2, 1.0 - vUpright) * (1.0 - marks.b) * smoothstep(0.72, 0.8, away));
  grass *= 1.0 - 0.42 * smoothstep(0.92, 0.66, away);
  vec3 paving = uPath * mix(0.52, 1.0, smoothstep(0.0, 0.75, fine.g)) * (0.72 + 0.5 * fine.g) * (0.9 + 0.2 * cloud);
  paving = mix(paving, paving * vec3(0.72, 0.76, 0.6), smoothstep(0.4, 0.62, away));
  float blades = away + (fine.r - 0.5) * 0.12;
  diffuseColor.rgb = mix(paving, grass, smoothstep(0.6, 0.66, blades)) * (1.0 - 0.62 * marks.g);
`;

const freeWith = (material: THREE.Material, marks: Marks): void => material.addEventListener('dispose', () => marks.texture.dispose());

export function groundMaterial(biome: Biome, marks: Marks, zoom = 1, mood?: Mood): THREE.MeshLambertMaterial {
  const soil = mood ? undefined : biome.soil;
  const material = new THREE.MeshLambertMaterial({ fog: !mood });
  const tint = (value: string): { value: THREE.Color } => ({ value: new THREE.Color(value) });
  material.onBeforeCompile = (shader) => {
    placeUnderMist(shader, marks, 'marks.a');
    Object.assign(shader.uniforms, { uGround: tint(biome.ground[0]), uGroundLight: tint(biome.ground[1]), uWild: tint(biome.wild), uBloom: tint(biome.bloom), uPath: tint(biome.path), uRock: tint(biome.rock), uZoom: { value: zoom / DETAIL_SPAN } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUpright;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvUpright = objectNormal.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vUpright;\nuniform float uZoom;\nuniform vec3 uGround, uGroundLight, uWild, uBloom, uPath, uRock;')
      .replace('#include <color_fragment>', soil?.color ?? groundColor);
    mood?.adapt(shader);
  };
  material.customProgramCacheKey = () => (soil ? `ground-${soil.name}` : keyOf('ground', mood));
  freeWith(material, marks);
  return material;
}

export const mottled = 'diffuseColor.rgb *= 0.84 + 0.32 * texture2D(uDetail, (vWorld.xz + vWorld.y * 0.7) * 0.6).b;';

const swaying = `
  #include <begin_vertex>
  #ifdef USE_INSTANCING
    transformed.xz += trait.y * 0.035 * vec2(sin(uTime * 1.1 + instanceMatrix[3].x + position.y * 2.0), sin(uTime * 0.9 + instanceMatrix[3].z + position.x * 3.0));
  #endif
`;

function propMaterial(marks: Marks, name: string, parameters: THREE.MeshLambertMaterialParameters, mood: Mood | undefined, adapt: (shader: Shader) => void): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, fog: !mood, ...parameters });
  material.onBeforeCompile = (shader) => {
    placeUnderMist(shader, marks);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 trait;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${mottled}`);
    adapt(shader);
    mood?.adapt(shader);
  };
  material.customProgramCacheKey = () => keyOf(name, mood);
  freeWith(material, marks);
  return material;
}

export function propMaterials(marks: Marks, mood?: Mood): THREE.MeshLambertMaterial[] {
  const materials: THREE.MeshLambertMaterial[] = [];
  materials[SOLID] = propMaterial(marks, 'solid', {}, mood, (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = trait.x;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.15, vGlow);\n#include <opaque_fragment>');
  });
  const opaque = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor } as const;
  materials[FOLIAGE] = propMaterial(marks, 'foliage', { map: leaves(), alphaTest: 0.5, alphaToCoverage: true, ...opaque }, mood, (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', swaying);
  });
  return materials;
}

export function drift({ color, size, fall }: NonNullable<Biome['particle']>, from: THREE.Vector3, room: THREE.Vector3, count: number): THREE.Mesh {
  const random = seeded(404);
  const petal = new THREE.CircleGeometry(size, 6).scale(1, 0.62, 1);
  const shape = new THREE.InstancedBufferGeometry().setIndex(petal.index).setAttribute('position', petal.getAttribute('position'));
  shape.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, random), 4));
  shape.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: breeze, uFrom: { value: from }, uRoom: { value: room }, uFall: { value: fall }, uColor: { value: new THREE.Color(color) } },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 seed;
      uniform float uTime, uFall;
      uniform vec3 uFrom, uRoom;
      varying float vAlpha;
      void main() {
        float speed = uFall * (0.7 + seed.w * 0.6);
        vec3 at = mod(seed.xyz * uRoom + uTime * speed * vec3(-0.55, -1.0, 0.3), uRoom);
        vAlpha = smoothstep(0.0, 0.5, at.y) * smoothstep(uRoom.y, uRoom.y - 1.0, at.y);
        at.x += sin(uTime * 0.9 + seed.w * 40.0) * 0.35;
        vec2 turn = uTime * vec2(1.3, 0.9) * (0.5 + seed.wx) + seed.yz * 6.28;
        vec3 p = position;
        p.yz = mat2(cos(turn.x), sin(turn.x), -sin(turn.x), cos(turn.x)) * p.yz;
        p.xz = mat2(cos(turn.y), sin(turn.y), -sin(turn.y), cos(turn.y)) * p.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(uFrom + at + p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(uColor, vAlpha * 0.9);
        #include <colorspace_fragment>
      }`,
  });
  const petals = new THREE.Mesh(shape, material);
  petals.frustumCulled = false;
  petals.renderOrder = 4;
  return petals;
}

export interface Halo {
  at: THREE.Vector3;
  radius: number;
  color: string;
}

function layFlat(halos: readonly Halo[], material: THREE.MeshBasicMaterial, order: number): THREE.InstancedMesh {
  const quads = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material, Math.max(1, halos.length));
  quads.count = halos.length;
  halos.forEach(({ at, radius, color }, i) => {
    quads.setMatrixAt(i, new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i * 1.7), V(radius, 1, radius)));
    quads.setColorAt(i, new THREE.Color(color));
  });
  quads.renderOrder = order;
  return quads;
}

export const halosOf = (halos: readonly Halo[]): THREE.InstancedMesh => layFlat(halos, new THREE.MeshBasicMaterial({ map: softLight(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 1);

export const wispsOf = (halos: readonly Halo[], opacity: number): THREE.InstancedMesh => layFlat(halos, new THREE.MeshBasicMaterial({ map: wisp(), transparent: true, opacity, depthWrite: false, fog: false }), 3);
