import type { Evening } from './evenings.ts';
import { paint } from './marsh.ts';

export const stormDusk: Evening = {
  air: [0.62, 0.57, 0.84],
  soil: { ground: '#443f69', light: '#6c6799', wild: '#38325f', bloom: '#b9b8f4', path: '#9d9ab8' },
  relief: `
    float depth = 0.2 + 0.54 * cloud + 0.05 * sin(vWorld.x * 0.8 + 1.8 * sin(vWorld.z * 0.6)) + marks.b * 0.14 - (1.0 - share) * 0.3 - marks.g * 0.26 - smoothstep(0.54, 0.42, marks.r) * 0.3 + (fine.b - 0.5) * 0.06;
    float gulf = smoothstep(0.468, 0.476, depth);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${paint('#8a86ba')} * (0.5 + 0.8 * fine.b), smoothstep(0.446, 0.458, depth) * ground * share);
    if (gulf > 0.0) {
      vec2 swell = textureLod(uPuffs, vWorld.xz / 8.5 + uTime * vec2(0.008, 0.003), 0.0).rg;
      vec3 clouds = mix(${paint('#1d1440')}, ${paint('#a08fe0')}, smoothstep(0.38, 0.95, swell.y) * smoothstep(0.32, 0.62, swell.x));
      vec2 field = vWorld.xz / 2.6;
      vec2 spot = floor(field);
      float seed = fract(sin(dot(spot, vec2(12.99, 78.23))) * 43758.5);
      float beat = uTime * 0.31 + seed;
      float struck = step(0.55, fract(seed * 57.0 + floor(beat) * 0.618));
      float flash = struck * exp(-4.0 * fract(beat)) * smoothstep(0.5, 0.0, length(field - spot - 0.5));
      float bolt = smoothstep(0.022, 0.0, abs(fine.b - 0.5));
      clouds += ${paint('#d9d2ff')} * flash * (0.3 + 1.8 * swell.x + 5.0 * bolt);
      diffuseColor.rgb = mix(diffuseColor.rgb, clouds * (0.35 + 0.65 * smoothstep(0.47, 0.53, depth)), gulf);
    }
  `,
};
