import * as THREE from 'three';
import { tone } from './pool.ts';

/** Half the drawn square, in radii: wide enough for the band that joins two cells across a slanted stretch. */
export const SPILL = 1.5;
export const STATE = 'aState';
export const LINKS = 'aLinks';
export const CORNER = 'aCorner';
export const START = 0.42;
export const SPEED = 6;
const NUDGE = 0.16;

const vertexShader = `
  attribute vec4 ${STATE};
  attribute vec4 ${LINKS};
  attribute vec2 ${CORNER};
  varying vec2 vPlace;
  varying vec2 vOwn;
  varying vec4 vState;
  varying vec4 vLinks;
  varying vec2 vCorner;
  varying float vRadius;

  void main() {
    vec4 place = instanceMatrix * vec4(position, 1.0);
    vPlace = place.xz;
    vOwn = place.xz - instanceMatrix[3].xz;
    vRadius = instanceMatrix[0].x;
    vState = ${STATE};
    vLinks = ${LINKS};
    vCorner = ${CORNER};
    vec4 seen = modelViewMatrix * place;
    gl_Position = projectionMatrix * seen;
    vec4 near = projectionMatrix * (seen + vec4(0.0, 0.0, ${NUDGE.toFixed(2)}, 0.0));
    gl_Position.z = near.z / near.w * gl_Position.w;
  }
`;

const fragmentShader = `
  uniform float uTime;
  uniform vec3 uRim;
  uniform vec3 uDeep;
  uniform vec3 uWarm;
  uniform vec3 uBright;
  varying vec2 vPlace;
  varying vec2 vOwn;
  varying vec4 vState;
  varying vec4 vLinks;
  varying vec2 vCorner;
  varying float vRadius;

  const vec2 SUN = vec2(0.707, -0.707);

  float scatter(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(scatter(cell), scatter(cell + vec2(1.0, 0.0)), f.x), mix(scatter(cell + vec2(0.0, 1.0)), scatter(cell + 1.0), f.x), f.y);
  }

  // distance to the middle of the plate, to the next one, its luck, how much its side faces the sun
  vec4 plate(vec2 p) {
    vec4 best = vec4(9.0);
    for (int i = 0; i < 9; i++) {
      vec2 cell = floor(p) + vec2(mod(float(i), 3.0), floor(float(i) / 3.0)) - 1.0;
      float luck = scatter(cell);
      vec2 away = p - cell - 0.5 - (vec2(luck, scatter(cell + 17.0)) - 0.5) * 0.8;
      float far = length(away);
      best = far < best.x ? vec4(far, best.x, luck, dot(away, SUN) / max(0.01, far)) : vec4(best.x, min(best.y, far), best.zw);
    }
    return best;
  }

  float along(vec2 link) {
    return length(vOwn - link * clamp(dot(vOwn, link) / max(0.001, dot(link, link)), 0.0, 1.0));
  }

  bool isNeighbours(vec2 link) {
    return dot(link, link) > 0.001 && dot(vOwn, link) > 0.5 * dot(link, link) + 0.004;
  }

  void main() {
    if (isNeighbours(vLinks.xy) || isNeighbours(vLinks.zw) || isNeighbours(vCorner)) discard;
    float age = vState.x;
    float left = vState.y;
    float away = distance(vPlace, vState.zw);
    float lobes = noise(vPlace * 1.7) * 0.65 + noise(vPlace * 4.3 + 7.0) * 0.35;
    float front = (age - ${START.toFixed(2)}) * ${SPEED.toFixed(1)} - away - lobes * 1.3;
    float edge = min(vRadius * (0.8 + 0.34 * lobes) - min(along(vCorner), min(along(vLinks.xy), along(vLinks.zw))), front);
    float pixel = length(vec2(dFdx(vPlace.x), dFdy(vPlace.y))) + 0.002;
    float solid = smoothstep(0.0, pixel * 1.5, edge);
    float shade = smoothstep(-0.12, 0.02, edge) * 0.32;
    float since = max(0.0, front) / ${SPEED.toFixed(1)};
    float young = 1.0 - smoothstep(0.5, 1.9, since);
    float dying = smoothstep(1.9, 0.5, left);

    vec2 warp = vec2(noise(vPlace * 0.9 + uTime * 0.11), noise(vPlace * 0.9 + 31.0 - uTime * 0.09)) - 0.5;
    vec2 flow = vPlace + warp * 1.1 - vec2(0.12, 0.05) * uTime;
    float heat = noise(flow * 1.5) * 0.6 + noise(flow * 3.4 + 5.0) * 0.4;
    float beat = 0.94 + 0.06 * sin(uTime * 2.2 + vPlace.x * 1.3 + vPlace.y);
    heat = (smoothstep(0.2, 0.74, heat) * 0.7 + 0.2 + young * 0.1) * beat * (1.0 - 0.85 * dying) * smoothstep(-0.05, 0.22, edge);
    vec3 color = mix(uRim, uDeep, smoothstep(0.0, 0.26, heat));
    color = mix(color, uWarm, smoothstep(0.24, 0.55, heat));
    color = mix(color, uBright, smoothstep(0.6, 0.98, heat));

    vec4 tile = plate((vPlace + warp * 0.6 + (lobes - 0.5) * 0.3 - vec2(0.05, 0.02) * uTime) * 1.5);
    float gap = tile.y - tile.x;
    float opening = 0.05 + 0.17 * noise(vPlace * 1.1 + 40.0) + young * (0.12 + 0.55 * tile.z) - dying * 0.05;
    float crust = smoothstep(opening - 0.025, opening + 0.025, gap) * smoothstep(0.02, 0.07, edge);
    float bevel = smoothstep(opening + 0.2, opening, gap);
    float grit = noise(vPlace * 9.0) * 0.6 + noise(vPlace * 21.0) * 0.4;
    vec3 rock = mix(vec3(0.15, 0.115, 0.11), vec3(0.31, 0.26, 0.245), tile.z * 0.55 + grit * 0.4);
    rock *= 1.0 + tile.w * (0.16 + 0.5 * bevel);
    rock = mix(rock, vec3(0.5, 0.47, 0.45) * (0.72 + 0.4 * grit + 0.25 * tile.w * bevel), dying * 0.75);
    rock += uDeep * smoothstep(opening + 0.13, opening, gap) * 0.45 * heat;
    color = mix(color, rock, crust);
    color = mix(uRim * (0.6 + 0.6 * dying), color, smoothstep(0.0, 0.06, edge));

    float gone = smoothstep(0.0, 0.12, left - (0.06 + 0.5 * tile.z));
    float alpha = solid * gone;
    float cover = max(alpha, shade * (1.0 - solid) * smoothstep(0.1, 0.6, left));
    if (cover < 0.01) discard;
    gl_FragColor = vec4(color * alpha, cover);
  }
`;

/** The matter of the lava that stays on the road: neighbouring patches read the same place of the world, so their seams do not show. */
export function lavaMaterial(): THREE.ShaderMaterial {
  const colors = { uRim: '#4a0d05', uDeep: '#d8330a', uWarm: '#ff8014', uBright: '#ffc83c' };
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, ...Object.fromEntries(Object.entries(colors).map(([name, color]) => [name, { value: new THREE.Vector3(...tone(color)) }])) },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

export function lavaShape(capacity: number): THREE.BufferGeometry {
  const patch = new THREE.PlaneGeometry(2 * SPILL, 2 * SPILL).rotateX(-Math.PI / 2);
  for (const [name, size] of [[STATE, 4], [LINKS, 4], [CORNER, 2]] as const) patch.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage));
  return patch;
}

const CUTS = 7;

/** A dark lump of hardened lava, flat enough to float. */
export function clinkerShape(): THREE.BufferGeometry {
  const lump = new THREE.IcosahedronGeometry(1, 1);
  const position = lump.getAttribute('position');
  const corner = new THREE.Vector3();
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    corner.fromBufferAttribute(position, i);
    for (let cut = 0; cut < CUTS; cut++) {
      const facing = new THREE.Vector3(Math.cos(cut * 2.4), 0.25 + 0.5 * (cut % 2), Math.sin(cut * 2.4)).normalize();
      corner.addScaledVector(facing, -Math.max(0, corner.dot(facing) - 0.62 - (cut % 3) * 0.1));
    }
    position.setXYZ(i, corner.x, corner.y * 0.6, corner.z);
  }
  lump.computeVertexNormals();
  const [dark, light] = [new THREE.Color('#2c2220'), new THREE.Color('#75645d')];
  for (let i = 0; i < position.count; i++) colors.push(...dark.clone().lerp(light, THREE.MathUtils.smoothstep(position.getY(i), -0.1, 0.5)).toArray());
  return lump.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
}
