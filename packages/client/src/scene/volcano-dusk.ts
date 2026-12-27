import type { Evening } from './evenings.ts';
import { paint } from './marsh.ts';

export const volcanoDusk: Evening = {
  air: [0.82, 0.63, 0.58],
  soil: { ground: '#3d3133', light: '#5a4442', wild: '#33292c', bloom: '#8a4a38', path: '#8d7b76' },
  relief: `
    float grit = fine.b - 0.5;
    float plate = textureLod(uDetail, vWorld.xz * 0.078 + grit * 0.016, 1.0).g;
    float rust = max(smoothstep(0.44, 0.58, cloud + grit * 0.6), smoothstep(0.76, 0.84, plate + grit * 0.2) * 0.6);
    vec3 basalt = mix(${paint('#443b42')}, ${paint('#94402b')}, rust * (0.3 + 0.7 * smoothstep(0.35, 0.65, fine.b))) * (0.5 + 0.66 * plate) * (0.6 + 0.5 * fine.b + 0.5 * fine.r);
    basalt *= (1.0 - 0.5 * smoothstep(0.92, 0.66, away)) * (1.0 - 0.62 * marks.g);
    float heat = smoothstep(0.55, 0.38, cloud + grit * 0.5) * (0.4 + 0.6 * marks.b) * (1.0 - marks.g) * smoothstep(0.7, 1.0, share);
    heat *= 0.85 + 0.15 * sin(uTime * 0.8 + vWorld.x * 0.7 + vWorld.z * 0.5);
    heat *= 0.25 + 1.1 * smoothstep(0.36, 0.62, fine.b);
    basalt += ${paint('#ff3c0c')} * heat * (0.3 * smoothstep(0.7, 0.2, plate) + 1.3 * smoothstep(0.24, 0.04, plate));
    basalt += ${paint('#ffc060')} * heat * 1.4 * smoothstep(0.12, 0.0, plate);
    diffuseColor.rgb = mix(diffuseColor.rgb, basalt, ground * share);
  `,
};
