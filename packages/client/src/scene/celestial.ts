import * as THREE from 'three';
import type { Model } from './models.ts';
import { addBends } from './strikes.ts';
import type { Bends } from './strikes.ts';

export interface Light {
  stars: THREE.ColorRepresentation;
  edge: THREE.ColorRepresentation;
}

export interface Celestial {
  material: THREE.MeshLambertMaterial;
  time: { value: number };
  fury: { value: number };
}

const sway = `
  vPlace = position;
  float wing = smoothstep(0.4, 1.6, abs(position.x)) * smoothstep(0.8, 1.4, position.y);
  float tail = smoothstep(0.55, 1.7, -position.z) * (1.0 - wing);
  float beat = sin(uTime * 1.7) + uFury * sin(uTime * 14.0) * 1.2;
  transformed.y += wing * beat * 0.09;
  transformed.z += wing * cos(uTime * 1.7) * 0.05;
  transformed.x += tail * sin(uTime * 1.3 - position.z * 1.5) * 0.1;
`;

const starlight = `
  vec4 marks = texture2D(uMask, vMapUv);
  float stars = starField(vPlace * 7.0 + vec3(0.0, -uTime * 0.12, uTime * 0.07)) + starField(vPlace * 13.0 + vec3(4.0, uTime * 0.1, 0.0)) * 0.7;
  float pulse = 0.9 + 0.1 * sin(uTime * 2.1 + vPlace.x * 3.0);
  float edge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
  outgoingLight += diffuseColor.rgb * (0.34 + marks.g * (0.75 + uFury * 0.8) * pulse);
  outgoingLight += uStars * stars * marks.r * (0.55 + uFury * 2.0);
  outgoingLight += uEdge * edge * (0.12 + uFury * 0.5);
  #include <opaque_fragment>
`;

const starField = `
  uniform sampler2D uMask;
  uniform float uTime;
  uniform float uFury;
  uniform vec3 uStars;
  uniform vec3 uEdge;
  varying vec3 vPlace;
  vec3 scatter(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
  float starField(vec3 p) {
    vec3 cell = floor(p);
    vec3 seed = scatter(cell);
    float reach = length(fract(p) - 0.25 - seed * 0.5);
    float twinkle = 0.6 + 0.4 * sin(uTime * (1.5 + seed.x * 2.0) + seed.y * 6.28);
    return step(0.45, seed.z) * smoothstep(0.24, 0.02, reach) * twinkle;
  }
`;

export function celestial({ map, mask }: Model, light: Light, bends: Bends): Celestial {
  const time = { value: 0 };
  const fury = { value: 0 };
  const material = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uMask: { value: mask }, uTime: time, uFury: fury, uStars: { value: new THREE.Color(light.stars) }, uEdge: { value: new THREE.Color(light.edge) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uFury;\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${sway}`);
    addBends(shader, bends);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${starField}`)
      .replace('#include <opaque_fragment>', starlight);
  };
  return { material, time, fury };
}
