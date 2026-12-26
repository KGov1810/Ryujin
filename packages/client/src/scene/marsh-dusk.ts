import { paint } from './marsh.ts';

export const marshAir = 'vec3(0.74, 0.94, 0.86)';

export const dampGround = `
  vec3 dampGround = uGround;
  vec3 dampLight = uGroundLight;
  vec3 dampWild = uWild;
  vec3 dampBloom = uBloom;
  vec3 dampPath = uPath;
  if (marshHere > 0.0) {
    dampGround = mix(uGround, ${paint('#1f4d49')}, marshHere);
    dampLight = mix(uGroundLight, ${paint('#4f7a4c')}, marshHere);
    dampWild = mix(uWild, ${paint('#1a4540')}, marshHere);
    dampBloom = mix(uBloom, ${paint('#8fb389')}, marshHere);
    dampPath = mix(uPath, ${paint('#8f8a72')}, marshHere);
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
    float water = smoothstep(0.465, 0.48, depth);
    float moss = smoothstep(0.36, 0.465, depth) * (1.0 - water);
    diffuseColor.rgb *= 1.0 + moss * 0.7;
    if (water > 0.0) {
      float glint = smoothstep(0.56, 0.64, textureLod(uDetail, vec2(vWorld.x * 0.13 + uTime * 0.003, vWorld.z * 0.9), 2.0).b);
      vec3 surface = mix(${paint('#4f8f92')}, ${paint('#1d5566')}, smoothstep(0.47, 0.57, depth)) + ${paint('#8fc9cc')} * glint * 0.55;
      diffuseColor.rgb = mix(diffuseColor.rgb, surface, water);
    }
  }
`;
