import type { Evening } from './evenings.ts';
import { paint } from './marsh.ts';

export const marshDusk: Evening = {
  air: [0.6, 0.92, 0.88],
  soil: { ground: '#16383a', light: '#3a5f4c', wild: '#0f2e33', bloom: '#6fb9a0', path: '#8d9186' },
  relief: `
    float hollow = 0.1 + 0.8 * textureLod(uDetail, vec2(vWorld.x * 0.16 + vWorld.z * 0.08, vWorld.z * 0.16 - vWorld.x * 0.08) + 0.17, 3.0).b;
    float depth = hollow - (1.0 - share) * 0.26 - marks.g * 0.3 - smoothstep(0.54, 0.42, marks.r) * 0.3;
    float water = smoothstep(0.405, 0.42, depth);
    float moss = smoothstep(0.3, 0.405, depth) * (1.0 - water);
    diffuseColor.rgb *= 1.0 + moss * 0.7;
    if (water > 0.0) {
      float glint = smoothstep(0.52, 0.6, textureLod(uDetail, vec2(vWorld.x * 0.13 + uTime * 0.003, vWorld.z * 0.9), 2.0).b);
      vec3 surface = mix(${paint('#1f5f66')}, ${paint('#0c2c36')}, smoothstep(0.41, 0.53, depth)) + ${paint('#9fe6d8')} * glint * 0.6;
      diffuseColor.rgb = mix(diffuseColor.rgb, surface, water);
    }
  `,
};
