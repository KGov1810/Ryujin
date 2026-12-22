import type { EnemyKind } from '@ryujin/sim';
import * as THREE from 'three';
import type { HunterModel } from './models.ts';

const walk = (step: string, lift: string, still = '0.0'): string => `
  float side = clamp(position.x * 12.0, -1.0, 1.0);
  float leg = smoothstep(0.45, 0.05, position.y) * (1.0 - ${still});
  transformed.z += sin(stride) * side * leg * ${step};
  transformed.y += max(0.0, cos(stride) * side) * leg * ${lift};
  transformed.x += sin(stride) * smoothstep(0.3, 1.0, position.y) * 0.05;
`;

const gaits: Record<EnemyKind, string> = {
  bearer: walk('0.1', '0.07', 'smoothstep(0.16, 0.24, position.z)'),
  healer: walk('0.05', '0.03'),
  colossus: walk('0.16', '0.1'),
  huntsman: walk('0.15', '0.08'),
  soldier: walk('0.12', '0.08'),
  runner: `
    ${walk('0.16', '0.1')}
    float cape = smoothstep(-0.05, -0.45, position.z) * smoothstep(0.45, 0.6, position.y);
    transformed.y += cape * sin(uTime * 11.0 + position.z * 9.0 + stride) * 0.07;
  `,
  swarm: `
    float front = clamp(position.z * 5.0, -1.0, 1.0);
    float leg = smoothstep(0.3, 0.05, position.y);
    transformed.z += sin(stride) * front * leg * 0.13;
    transformed.y += cos(stride) * position.z * 0.16;
    transformed.x += smoothstep(-0.25, -0.55, position.z) * sin(uTime * 8.0 + stride) * 0.07;
  `,
  glider: `
    float wing = smoothstep(0.2, 1.0, abs(position.x));
    transformed.y += wing * sin(uTime * 2.6 + stride) * 0.09 + sin(uTime * 9.0 + position.x * 6.0) * 0.012 * step(0.8, position.y);
  `,
};

const tinted = `
  float edge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
  outgoingLight += diffuseColor.rgb * uLift;
  outgoingLight += max(vTint - 1.0, 0.0) * (0.22 + edge * 0.5);
  outgoingLight += vec3(1.0, 0.92, 0.78) * edge * 0.12;
  #include <opaque_fragment>
`;

export const clock = { value: 0 };

export function hunterMaterial(kind: EnemyKind, model: HunterModel | null, flatShading = false): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading, ...(model ? { map: model.map } : { vertexColors: true }) });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: clock, uLift: { value: model ? 0.75 : 0.15 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float stride;\nuniform float uTime;\nvarying vec3 vTint;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTint = vec3(1.0);\n#ifdef USE_INSTANCING_COLOR\nvTint = instanceColor.rgb;\n#endif\n${gaits[kind]}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLift;\nvarying vec3 vTint;')
      .replace('#include <opaque_fragment>', tinted);
  };
  material.customProgramCacheKey = () => `hunter-${kind}`;
  return material;
}
