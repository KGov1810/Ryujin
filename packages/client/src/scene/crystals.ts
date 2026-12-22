import * as THREE from 'three';
import { Pool } from './pool.ts';

const CAPACITY = 260;
const SIDES = 5;

function cut(): THREE.BufferGeometry {
  const lower = new THREE.ConeGeometry(1, 0.3, SIDES, 1, true).rotateX(Math.PI).translate(0, 0.15, 0);
  const upper = new THREE.ConeGeometry(1, 0.7, SIDES, 1, true).translate(0, 0.65, 0);
  const points = [lower, upper].flatMap((part) => [...part.toNonIndexed().getAttribute('position').array]);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const vertexShader = `
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec3 aShape;
  varying vec3 vFacet;
  varying float vAlong;
  varying float vSeed;
  void main() {
    float t = age();
    vAlong = position.y;
    vSeed = aShape.z;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver()) return;
    vec3 reach = aTo - aFrom;
    vec3 up = normalize(reach + vec3(0.0001));
    vec3 side = normalize(cross(up, abs(up.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
    vec3 other = cross(side, up);
    float turn = aShape.z * 6.28;
    vec2 around = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xz;
    float grown = aShape.y > 0.5 ? smoothstep(0.0, 0.16, t) : 1.0;
    float width = aShape.x * (1.0 - smoothstep(0.55, 1.0, t)) * grown;
    vec3 at = aFrom + reach * position.y * grown + (side * around.x + other * around.y) * width;
    vFacet = normalize(side * normal.x + up * normal.y + other * normal.z);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`;

const fragmentShader = `
  varying vec3 vFacet;
  varying float vAlong;
  varying float vSeed;
  void main() {
    float light = dot(normalize(vFacet), normalize(vec3(-0.4, 0.7, 0.6)));
    vec3 color = mix(vec3(0.24, 0.42, 1.0), vec3(0.42, 0.9, 1.0), smoothstep(-0.6, 0.3, light));
    color = mix(color, vec3(0.95, 1.0, 1.0), smoothstep(0.15, 0.7, light + vAlong * 0.25));
    color = mix(color, vec3(0.74, 0.6, 1.0), step(0.8, vSeed) * 0.35);
    gl_FragColor = vec4(color, 1.0);
  }
`;

export class Crystals extends Pool {
  constructor() {
    super(cut(), CAPACITY, { aFrom: 3, aTo: 3, aShape: 3 }, { vertexShader, fragmentShader, blended: false });
  }

  link(from: THREE.Vector3, to: THREE.Vector3, width: number, span: number): void {
    this.add(span, { aFrom: from.toArray(), aTo: to.toArray(), aShape: [width, 0, Math.random()] });
  }

  sprout(from: THREE.Vector3, to: THREE.Vector3, width: number, span: number): void {
    this.add(span, { aFrom: from.toArray(), aTo: to.toArray(), aShape: [width, 1, Math.random()] });
  }
}
