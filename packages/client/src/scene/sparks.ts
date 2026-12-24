import * as THREE from 'three';
import { Pool, noise, tone } from './pool.ts';

const CAPACITY = 800;
const looks = { flame: 0, drop: 1, shard: 2, smoke: 3, sun: 4, bubble: 5, seal: 6, rock: 7 };

export type SparkLook = keyof typeof looks;

export interface Spark {
  look: SparkLook;
  at: THREE.Vector3;
  velocity?: THREE.Vector3;
  color?: string;
  size: number;
  span: number;
  gravity?: number;
}

const vertexShader = `
  attribute vec3 aAt;
  attribute vec3 aVelocity;
  attribute vec3 aColor;
  attribute vec4 aShape;
  varying vec2 vSpot;
  varying vec3 vColor;
  varying vec3 vState;
  void main() {
    float t = age();
    vSpot = position.xy * 2.0;
    vColor = aColor;
    vState = vec3(t, aShape.z, aShape.w);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver()) return;
    float seconds = t * aLife.y;
    vec3 at = aAt + aVelocity * seconds - vec3(0.0, 0.5 * aShape.y * seconds * seconds, 0.0);
    vec4 seen = viewMatrix * vec4(at, 1.0);
    vec2 heading = (viewMatrix * vec4(aVelocity - vec3(0.0, aShape.y * seconds, 0.0), 0.0)).xy;
    float speed = length(heading);
    vec2 up = speed > 0.05 ? heading / speed : vec2(0.0, 1.0);
    float size = aShape.x;
    float stretch = 1.0;
    if (aShape.z < 0.5) { size *= 0.55 + 0.9 * t; stretch = 1.35; }
    else if (aShape.z < 1.5) { size *= 1.0 - t * 0.5; stretch = 1.0 + min(speed * 0.18, 1.4); }
    else if (aShape.z < 2.5) { size *= 1.0 - t * t; stretch = 2.2; }
    else if (aShape.z < 3.5) size *= 0.5 + 0.8 * t;
    else if (aShape.z > 6.5) { float turn = aShape.w * 6.28 + t * (aShape.w - 0.5) * 9.0; up = vec2(cos(turn), sin(turn)); }
    else { up = vec2(0.0, 1.0); if (aShape.z < 4.5) size *= 0.5 + 0.5 * sqrt(t); else if (aShape.z > 5.5) size *= 1.0 - t * t; }
    vec2 offset = vec2(up.y, -up.x) * position.x + up * position.y * stretch;
    seen.xy += offset * size * 2.0;
    gl_Position = projectionMatrix * seen;
  }
`;

const fragmentShader = `
  varying vec2 vSpot;
  varying vec3 vColor;
  varying vec3 vState;
  ${noise}
  void main() {
    float t = vState.x;
    float look = vState.y;
    float far = length(vSpot);
    vec3 color = vColor;
    float alpha = 0.0;
    float cover = 1.0;
    if (look < 0.5) {
      vec2 p = vSpot;
      p.x += (noise(vec2(vSpot.y * 2.0 - t * 5.0, vState.z * 40.0)) - 0.5) * 0.7 * (1.0 - vSpot.y) * 0.6;
      float body = 1.0 - length(vec2(p.x * (1.25 - p.y * 0.35), p.y));
      float heat = body * 1.7 - noise(vSpot * 2.6 + vec2(vState.z * 50.0, -t * 4.0)) * (0.35 + t * 1.1) - t * 0.25;
      color = mix(vec3(0.78, 0.09, 0.05), vec3(1.0, 0.42, 0.06), smoothstep(0.0, 0.3, heat));
      color = mix(color, vec3(1.0, 0.78, 0.22), smoothstep(0.25, 0.6, heat));
      color = mix(color, vec3(1.0, 0.98, 0.82), smoothstep(0.6, 1.0, heat));
      alpha = smoothstep(0.0, 0.12, heat) * 0.95;
      cover = 0.85;
    } else if (look < 1.5) {
      float body = 1.0 - length(vec2(vSpot.x * (1.5 + max(0.0, -vSpot.y) * 1.6), vSpot.y));
      alpha = smoothstep(0.0, 0.2, body) * 0.92;
      color = mix(color * 0.62, color, smoothstep(0.05, 0.55, body));
      color = mix(color, vec3(1.0), smoothstep(0.42, 0.2, length(vSpot - vec2(-0.12, 0.35))));
    } else if (look < 2.5) {
      float body = 1.0 - abs(vSpot.x) * 1.9 - abs(vSpot.y);
      alpha = smoothstep(0.0, 0.08, body);
      color = mix(color * (vSpot.x > 0.0 ? 0.68 : 1.0), vec3(1.0), smoothstep(0.12, 0.0, abs(vSpot.x)) * 0.8);
    } else if (look < 3.5) {
      float body = 1.0 - far + (noise(vSpot * 2.0 + vState.z * 30.0) - 0.5) * 0.5;
      alpha = smoothstep(0.0, 0.6, body) * (1.0 - t) * 0.6;
    } else if (look < 4.5) {
      float angle = atan(vSpot.y, vSpot.x);
      float ray = pow(0.5 + 0.5 * cos(angle * 8.0 + vState.z * 6.0), 6.0) * 0.6 + pow(0.5 + 0.5 * cos(angle * 5.0 - vState.z * 9.0), 8.0) * 0.4;
      float shine = pow(max(0.0, 1.0 - far), 2.0) * 1.3 + max(0.0, 1.0 - far) * ray * 0.55;
      color = mix(color, vec3(1.0, 0.98, 0.88), smoothstep(0.35, 1.0, shine));
      alpha = min(1.0, shine) * (1.0 - t * t);
      cover = 0.35;
    } else if (look < 5.5) {
      float rim = smoothstep(0.5, 0.95, far) * smoothstep(1.0, 0.93, far);
      float shine = smoothstep(0.24, 0.1, length((vSpot - vec2(-0.36, 0.4)) * vec2(1.0, 1.4)));
      float swirl = noise(vSpot * 2.5 + vec2(t * 3.0, vState.z * 20.0));
      color = mix(color, vec3(0.93, 1.0, 1.0), clamp(rim * 0.9 + shine + smoothstep(0.62, 0.75, swirl) * 0.5, 0.0, 1.0));
      alpha = smoothstep(1.0, 0.94, far) * max(0.6, max(rim, shine));
    } else if (look < 6.5) {
      vec2 p = abs(vSpot);
      float edge = max(p.x, p.x * 0.5 + p.y * 0.866) / 0.86;
      alpha = smoothstep(1.0, 0.9, edge);
      color = mix(color * 0.72, mix(color, vec3(1.0), 0.45), smoothstep(-0.8, 0.8, vSpot.y));
      color = mix(vec3(0.62, 0.09, 0.05), color, smoothstep(0.3, 0.42, edge));
    } else {
      float edge = 0.0;
      float light = 0.0;
      for (int i = 0; i < 6; i++) {
        float side = float(i);
        float angle = side * 1.047 + sin(vState.z * 37.0 + side * 4.1) * 0.35;
        vec2 facet = vec2(cos(angle), sin(angle));
        float reach = dot(vSpot, facet) / (0.68 + 0.2 * sin(vState.z * 53.0 + side * 2.3));
        if (reach > edge) { edge = reach; light = facet.y; }
      }
      alpha = smoothstep(1.0, 0.93, edge);
      color *= edge < 0.5 ? 1.08 : 0.8 + 0.3 * light;
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color * alpha, alpha * cover);
  }
`;

export class Sparks extends Pool {
  constructor() {
    super(new THREE.PlaneGeometry(1, 1).deleteAttribute('normal').deleteAttribute('uv'), CAPACITY, { aAt: 3, aVelocity: 3, aColor: 3, aShape: 4 }, { vertexShader, fragmentShader });
    this.object.renderOrder = 4;
  }

  emit({ look, at, velocity, color = '#ffb347', size, span, gravity = 0 }: Spark): void {
    this.add(span, { aAt: at.toArray(), aVelocity: velocity?.toArray() ?? [0, 0, 0], aColor: tone(color), aShape: [size, gravity, looks[look], Math.random()] });
  }
}
