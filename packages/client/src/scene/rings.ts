import * as THREE from 'three';
import { Pool, noise } from './pool.ts';
import { isCalm } from './motion.ts';

const CAPACITY = 48;
const HEIGHT = 0.14;
const WIDE = 1.6;
const elements = { fire: 0, water: 1, lightning: 2, dust: 3 };

const vertexShader = `
  attribute vec3 aAt;
  attribute vec4 aShape;
  varying vec2 vSpot;
  varying vec4 vState;
  void main() {
    float t = age();
    vSpot = position.xz * 2.0;
    vState = vec4(t, aShape.yzw);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver()) return;
    gl_Position = projectionMatrix * viewMatrix * vec4(aAt + position * 2.0 * aShape.x, 1.0);
  }
`;

const fragmentShader = `
  varying vec2 vSpot;
  varying vec4 vState;
  ${noise}
  void main() {
    float t = vState.x;
    float far = length(vSpot);
    if (far > 1.0) discard;
    float front = vState.w > 0.5 ? 0.92 : 0.92 * (1.0 - pow(1.0 - t, 3.0));
    float angle = atan(vSpot.y, vSpot.x);
    vec2 around = vec2(cos(angle), sin(angle));
    float behind = front - far;
    float fade = 1.0 - t * t;
    vec3 color;
    float alpha;
    float cover = 1.0;
    if (vState.y < 0.5) {
      vec2 lick = around * (9.0 + far * 4.0) + vState.z * 20.0;
      float tongue = noise(lick + t * 3.0) * 0.65 + noise(lick * 2.3 - t * 6.0) * 0.35;
      float heat = 1.0 - behind / (0.03 + tongue * tongue * 0.75);
      heat *= smoothstep(-0.03, 0.01, behind);
      color = mix(vec3(0.85, 0.14, 0.04), vec3(1.0, 0.55, 0.08), smoothstep(0.1, 0.5, heat));
      color = mix(color, vec3(1.0, 0.95, 0.7), smoothstep(0.65, 1.0, heat));
      alpha = smoothstep(0.0, 0.18, heat) * fade * 0.92;
      cover = 0.9;
    } else if (vState.y < 1.5) {
      float wobble = (noise(around * 5.0 + vState.z * 20.0 + t * 2.0) - 0.5) * 0.06;
      behind += wobble;
      float crest = smoothstep(0.035, 0.0, abs(behind - 0.02));
      float ripple = pow(0.5 + 0.5 * sin(behind * 52.0), 4.0) * smoothstep(0.42, 0.05, behind);
      float inside = smoothstep(-0.01, 0.02, behind) * smoothstep(0.45, 0.0, behind);
      color = mix(vec3(0.27, 0.72, 0.98), vec3(0.78, 0.96, 1.0), ripple);
      color = mix(color, vec3(1.0), crest);
      alpha = max(crest, inside * (0.5 + ripple * 0.4)) * fade * 0.9;
    } else if (vState.y < 2.5) {
      float sector = 6.2832 / 7.0;
      float turned = angle + vState.z * 6.0;
      float branch = abs(mod(turned, sector) - sector * 0.5) * far;
      float crack = smoothstep(0.045, 0.01, branch + (noise(vSpot * 9.0 + vState.z * 9.0) - 0.5) * 0.12) * step(far, front);
      float edge = smoothstep(0.05, 0.0, abs(behind));
      color = mix(vec3(0.3, 0.62, 1.0), vec3(0.92, 1.0, 1.0), max(crack, edge));
      alpha = max(crack * (1.0 - far * 0.6), edge * 0.8) * fade;
      cover = 0.6;
    } else {
      color = vec3(0.92, 0.87, 0.78);
      alpha = smoothstep(0.35, 0.0, behind) * smoothstep(-0.04, 0.05, behind) * (0.5 + noise(around * 6.0 + vState.z * 9.0) * 0.5) * fade * 0.7;
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color * alpha, alpha * cover);
  }
`;

export class Rings extends Pool {
  relief = 0;

  constructor() {
    super(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).deleteAttribute('normal').deleteAttribute('uv'), CAPACITY, { aAt: 3, aShape: 4 }, { vertexShader, fragmentShader });
    this.object.renderOrder = 1;
  }

  burst(element: keyof typeof elements, center: THREE.Vector3, radius: number, span = 0.55, ground = 0): void {
    const level = radius > WIDE ? Math.max(ground, this.relief) : ground;
    this.add(span, { aAt: [center.x, level + HEIGHT, center.z], aShape: [radius, elements[element], Math.random(), isCalm() ? 1 : 0] });
  }
}
