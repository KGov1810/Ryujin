import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from '../models/parts.ts';

const SPAN = 0.94;
const SIZE = 0.78;
const COLUMNS = 24;
const ROWS = 7;

type Paint = (at: THREE.Vector3) => THREE.Color;

const color = (value: string): THREE.Color => new THREE.Color(value);

export function shaded(base: string, low: number, high: number): Paint {
  const [dark, light] = [color(base).multiplyScalar(0.55), color(base)];
  return ({ y }) => dark.clone().lerp(light, THREE.MathUtils.smoothstep(y, low, high));
}

export function painted(source: THREE.BufferGeometry, paint: Paint): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) paint(new THREE.Vector3().fromBufferAttribute(position, i)).toArray(colors, i * 3);
  return geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3)).deleteAttribute('uv');
}

function clothPoint(across: number, along: number): THREE.Vector3 {
  const side = Math.abs(across);
  const front = 0.6 - 0.72 * side ** 1.25;
  const back = -0.36 - 0.16 * side + 0.1 * Math.abs(Math.sin(side * Math.PI * 3));
  const billow = Math.sin(along * Math.PI) * 0.09 * Math.abs(Math.sin(side * Math.PI * 3));
  return V(across * SPAN, 1 - 0.2 * side ** 2 + billow, THREE.MathUtils.lerp(front, Math.min(back, front - 0.05), along));
}

function clothColor(across: number, along: number): THREE.Color {
  const side = Math.abs(across);
  if (along < 0.1) return color('#e0a63c');
  if (side > 0.2 && side < 0.34) return color('#c2302f').multiplyScalar(1 - along * 0.25);
  if (side > 0.8) return color('#2c5796').multiplyScalar(1.1 - along * 0.3);
  return color('#f2e6c8').lerp(color('#c7a878'), along * 0.75 * (0.6 + 0.4 * Math.abs(Math.cos(side * Math.PI * 3))));
}

function cloth(): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(2, 1, COLUMNS, ROWS);
  const position = plane.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const [across, along] = [position.getX(i), 0.5 - position.getY(i)];
    clothColor(across, along).toArray(colors, i * 3);
    position.setXYZ(i, ...clothPoint(across, along).toArray());
  }
  plane.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  plane.computeVertexNormals();
  return plane.toNonIndexed().deleteAttribute('uv');
}

export function strut(from: THREE.Vector3, to: THREE.Vector3, radius: number, tone: string): THREE.BufferGeometry {
  const reach = to.clone().sub(from);
  const turn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), reach.clone().normalize());
  const rod = new THREE.CylinderGeometry(radius, radius, reach.length(), 5, 1, true).applyQuaternion(turn).translate(...from.clone().lerp(to, 0.5).toArray());
  return painted(rod, () => color(tone));
}

export function glider(): THREE.BufferGeometry {
  const lying = 1.25;
  const limb = (x: number, z: number, y: number, tone: string): THREE.BufferGeometry => painted(new THREE.CapsuleGeometry(0.055, 0.24, 2, 7).rotateX(lying).translate(x, y, z), shaded(tone, y - 0.08, y + 0.06));
  return mergeGeometries([
    cloth(),
    painted(new THREE.CapsuleGeometry(0.15, 0.26, 3, 10).rotateX(lying).translate(0, 0.62, 0.22), shaded('#2f5fa6', 0.46, 0.76)),
    painted(new THREE.TorusGeometry(0.15, 0.03, 5, 10).rotateX(lying - Math.PI / 2).translate(0, 0.58, 0.1), () => color('#d9a441')),
    painted(new THREE.SphereGeometry(0.13, 10, 7).translate(0, 0.72, 0.62), shaded('#3a2f38', 0.6, 0.8)),
    painted(new THREE.ConeGeometry(0.25, 0.19, 14).rotateX(0.35).translate(0, 0.87, 0.66), () => color('#4a505e')),
    painted(new THREE.TorusGeometry(0.25, 0.022, 4, 14).rotateX(Math.PI / 2 + 0.35).translate(0, 0.78, 0.63), () => color('#d9a441')),
    limb(-0.08, -0.2, 0.52, '#33405a'),
    limb(0.08, -0.2, 0.52, '#33405a'),
    limb(-0.22, 0.42, 0.68, '#2f5fa6'),
    limb(0.22, 0.42, 0.68, '#2f5fa6'),
    strut(V(-0.42, 0.72, 0.5), V(0.42, 0.72, 0.5), 0.022, '#6b4a34'),
    strut(V(-0.42, 0.72, 0.5), V(-0.3, 1, 0.1), 0.016, '#6b4a34'),
    strut(V(0.42, 0.72, 0.5), V(0.3, 1, 0.1), 0.016, '#6b4a34'),
  ]).scale(SIZE, SIZE, SIZE).translate(0, 1 - SIZE, 0);
}
