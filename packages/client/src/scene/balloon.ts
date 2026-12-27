import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from '../models/parts.ts';
import { painted, shaded, strut } from './glider.ts';

const GORES = 12;
const PROFILE = [[0.12, 0.84], [0.2, 0.91], [0.36, 1.05], [0.48, 1.21], [0.53, 1.39], [0.49, 1.57], [0.37, 1.71], [0.19, 1.8], [0.001, 1.83]] as const;
const WARM = ['#d8452e', '#f4ad3d', '#f7e4bc', '#e8752f'] as const;
const WICKER = ['#b98149', '#8f5c33'] as const;
const STITCH = '#fbf3dd';
const SKIN = '#e8b48d';
const FLAME = 1.7;

type Tone = string | THREE.Color;

export function sheet(columns: number, rows: number, place: (u: number, v: number) => THREE.Vector3, tone: (u: number, v: number) => Tone): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(1, 1, columns, rows);
  const position = plane.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...place(position.getX(i) + 0.5, 0.5 - position.getY(i)).toArray());
  plane.computeVertexNormals();
  const cut = plane.toNonIndexed();
  const uv = cut.getAttribute('uv');
  const colors: number[] = [];
  const mean = (read: (corner: number) => number, first: number): number => (read(first) + read(first + 1) + read(first + 2)) / 3;
  for (let i = 0; i < uv.count; i += 3) {
    const [u, v] = [mean((corner) => uv.getX(corner), i), 1 - mean((corner) => uv.getY(corner), i)];
    const paint = new THREE.Color(tone(u, v));
    for (let corner = 0; corner < 3; corner++) paint.toArray(colors, colors.length);
  }
  return cut.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)).deleteAttribute('uv');
}

export const plain = (geometry: THREE.BufferGeometry, tone: Tone): THREE.BufferGeometry => painted(geometry, () => new THREE.Color(tone));

function girthAt(height: number): number {
  const above = PROFILE.findIndex(([, y]) => y >= height);
  const [[low, from], [high, to]] = [PROFILE[above - 1]!, PROFILE[above]!];
  return THREE.MathUtils.lerp(low, high, (height - from) / (to - from));
}

function envelope(): THREE.BufferGeometry {
  const steps = PROFILE.length - 1;
  const gather = (u: number): number => 1 - 0.05 * Math.abs(Math.cos(u * GORES * Math.PI));
  const place = (u: number, v: number): THREE.Vector3 => {
    const [radius, height] = PROFILE[Math.round((1 - v) * steps)]!;
    const angle = u * Math.PI * 2;
    return V(Math.sin(angle) * radius * gather(u), height, Math.cos(angle) * radius * gather(u));
  };
  return sheet(GORES * 2, steps, place, (u, v) => new THREE.Color(v > 0.86 ? '#9c3524' : WARM[Math.floor(u * GORES) % WARM.length]).multiplyScalar(1.04 - v * 0.3));
}

function patch(turn: number, height: number, size: number, tone: string, tilt: number): THREE.BufferGeometry[] {
  const slope = Math.atan2(girthAt(height + 0.06) - girthAt(height - 0.06), 0.12);
  const laid = (width: number, lift: number, color: string): THREE.BufferGeometry =>
    plain(new THREE.PlaneGeometry(width, width).rotateZ(tilt).rotateX(slope).translate(0, height, girthAt(height) + lift).rotateY(turn), color);
  return [laid(size * 1.25, 0.012, STITCH), laid(size, 0.022, tone)];
}

function basket(): THREE.BufferGeometry[] {
  const around = (u: number, radius: number, y: number): THREE.Vector3 => V(Math.sin(u * Math.PI * 2) * radius, y, Math.cos(u * Math.PI * 2) * radius);
  const corners = [0.125, 0.375, 0.625, 0.875];
  return [
    sheet(12, 4, (u, v) => around(u, 0.21 - v * 0.05, 0.4 - v * 0.27), (u, v) => WICKER[(Math.floor(u * 12) + Math.floor(v * 4)) % 2]!),
    plain(new THREE.CircleGeometry(0.17, 10).rotateX(Math.PI / 2).translate(0, 0.14, 0), '#6b4326'),
    plain(new THREE.TorusGeometry(0.21, 0.028, 5, 14).rotateX(Math.PI / 2).translate(0, 0.41, 0), '#d9a35a'),
    ...corners.map((u) => strut(around(u, 0.2, 0.4), around(u, 0.15, 0.87), 0.012, '#5a3d2b')),
    ...[0.02, 0.3, 0.7].map((u) => painted(new THREE.SphereGeometry(0.062, 6, 5).scale(1, 1.3, 1).translate(...around(u, 0.23, 0.27).toArray()), shaded('#d6bb86', 0.2, 0.34))),
    plain(new THREE.ConeGeometry(0.055, 0.2, 6).translate(0, 0.86, 0), new THREE.Color('#ffc83a').multiplyScalar(FLAME)),
    plain(new THREE.CylinderGeometry(0.045, 0.06, 0.07, 7).translate(0, 0.74, 0), '#5a616e'),
  ];
}

function lookout(): THREE.BufferGeometry[] {
  return [
    painted(new THREE.CylinderGeometry(0.09, 0.12, 0.2, 8).translate(0, 0.44, 0.03), shaded('#2f5fa6', 0.34, 0.54)),
    plain(new THREE.SphereGeometry(0.085, 9, 6).translate(0, 0.6, 0.05), SKIN),
    plain(new THREE.CylinderGeometry(0.07, 0.115, 0.07, 9).translate(0, 0.66, 0.045), '#4a505e'),
    plain(new THREE.TorusGeometry(0.105, 0.018, 4, 10).rotateX(Math.PI / 2).translate(0, 0.632, 0.045), '#d9a441'),
    strut(V(0.09, 0.5, 0.05), V(0.1, 0.57, 0.17), 0.03, '#2f5fa6'),
    strut(V(0.045, 0.6, 0.12), V(0.075, 0.61, 0.33), 0.026, '#d9a441'),
  ];
}

export function balloon(): THREE.BufferGeometry {
  return mergeGeometries([
    envelope(),
    ...patch(0.3, 1.27, 0.19, '#3f8f86', 0.15),
    ...patch(-0.75, 1.5, 0.17, '#8a4fa0', -0.2),
    ...patch(1.35, 1.44, 0.18, '#f7e4bc', 0.3),
    ...patch(2.7, 1.3, 0.2, '#3f8f86', -0.1),
    ...patch(-2.2, 1.2, 0.17, '#c8402f', 0.2),
    ...basket(),
    ...lookout(),
    plain(new THREE.SphereGeometry(0.045, 6, 4).translate(0, 1.85, 0), '#e0a63c'),
  ]);
}
