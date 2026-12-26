import { paint } from './marsh.ts';

export const marshAir = 'vec3(0.6, 0.92, 0.88)';

export const dampGround = `
  vec3 dampGround = uGround;
  vec3 dampLight = uGroundLight;
  vec3 dampWild = uWild;
  vec3 dampBloom = uBloom;
  vec3 dampPath = uPath;
  if (marshHere > 0.0) {
    dampGround = mix(uGround, ${paint('#16383a')}, marshHere);
    dampLight = mix(uGroundLight, ${paint('#3a5f4c')}, marshHere);
    dampWild = mix(uWild, ${paint('#0f2e33')}, marshHere);
    dampBloom = mix(uBloom, ${paint('#6fb9a0')}, marshHere);
    dampPath = mix(uPath, ${paint('#8d9186')}, marshHere);
  }
  #define uGround dampGround
  #define uGroundLight dampLight
  #define uWild dampWild
  #define uBloom dampBloom
  #define uPath dampPath
`;

export const stillWater = `
  if (marshHere > 0.0) {
    float hollow = 0.1 + 0.8 * textureLod(uDetail, vec2(vWorld.x * 0.16 + vWorld.z * 0.08, vWorld.z * 0.16 - vWorld.x * 0.08) + 0.17, 3.0).b;
    float depth = hollow - (1.0 - marshHere) * 0.26 - marks.g * 0.3 - smoothstep(0.54, 0.42, marks.r) * 0.3;
    float water = smoothstep(0.405, 0.42, depth);
    float moss = smoothstep(0.3, 0.405, depth) * (1.0 - water);
    diffuseColor.rgb *= 1.0 + moss * 0.7;
    if (water > 0.0) {
      float glint = smoothstep(0.52, 0.6, textureLod(uDetail, vec2(vWorld.x * 0.13 + uTime * 0.003, vWorld.z * 0.9), 2.0).b);
      vec3 surface = mix(${paint('#1f5f66')}, ${paint('#0c2c36')}, smoothstep(0.41, 0.53, depth)) + ${paint('#9fe6d8')} * glint * 0.6;
      diffuseColor.rgb = mix(diffuseColor.rgb, surface, water);
    }
  }
`;
