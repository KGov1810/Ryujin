import type { Evening } from './evenings.ts';
import { paint } from './marsh.ts';

export const reefDusk: Evening = {
  air: [0.78, 0.97, 1],
  soil: { ground: '#8f8268', light: '#c4b08a', wild: '#6f7a70', bloom: '#ff8f86', path: '#8f8794' },
  relief: `
    float bed = sin(vWorld.x * 0.9 + 2.0 * sin(vWorld.z * 0.7));
    float depth = 0.16 + 0.62 * cloud + 0.03 * bed + marks.b * 0.2 - (1.0 - share) * 0.3 - marks.g * 0.2 - smoothstep(0.54, 0.42, marks.r) * 0.3 + (fine.b - 0.5) * 0.03;
    float ripple = smoothstep(0.1, 0.9, sin(vWorld.z * 17.0 + vWorld.x * 5.0 + fine.b * 9.0));
    vec3 sand = mix(${paint('#b59c74')}, ${paint('#f2dcab')}, smoothstep(0.3, 0.68, cloud + (fine.b - 0.5) * 0.5)) * (0.86 + 0.16 * ripple);
    sand = mix(sand, ${paint('#ff6f6a')}, fine.a * 0.85);
    sand *= (1.0 - 0.36 * smoothstep(0.41, 0.455, depth)) * (1.0 - 0.5 * smoothstep(0.8, 0.66, away));
    float water = smoothstep(0.462, 0.468, depth);
    if (water > 0.0) {
      float net = textureLod(uDetail, vWorld.xz * 0.3 + fine.b * 0.05 + uTime * vec2(0.006, 0.004), 2.0).g;
      float shallow = smoothstep(0.62, 0.47, depth);
      vec3 lagoon = mix(${paint('#146f96')}, ${paint('#4fd6cb')}, shallow * shallow);
      float garden = smoothstep(0.0, 0.12, 0.5 * bed - 0.2 + (fine.b - 0.5) * 2.6) * smoothstep(0.48, 0.49, depth);
      float folds = 0.5 + 0.5 * sin(fine.b * 110.0);
      lagoon = mix(lagoon, mix(${paint('#ee4f9e')}, ${paint('#ff94a0')}, smoothstep(0.42, 0.62, fine.b)) * (0.66 + 0.46 * folds), garden * 0.9);
      lagoon += ${paint('#a8f2e4')} * (0.3 * smoothstep(0.42, 0.2, net) * (0.25 + 0.75 * shallow) + 0.8 * smoothstep(0.476, 0.466, depth));
      sand = mix(sand, lagoon, water);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, sand * (1.0 - 0.62 * marks.g), ground * share);
  `,
};
