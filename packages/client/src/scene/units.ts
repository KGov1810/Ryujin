import { toPlane } from '@ryujin/sim';
import type { Hex, Point } from '@ryujin/sim';
import * as THREE from 'three';

const UNIT = 1000;

export function toWorld(point: Point, height = 0): THREE.Vector3 {
  return new THREE.Vector3(point.x / UNIT, height, point.z / UNIT);
}

export function hexToWorld(hex: Hex, height = 0): THREE.Vector3 {
  return toWorld(toPlane(hex), height);
}

export function worldToHex(x: number, z: number): Hex {
  const r = z / 1.5;
  const q = x / 1.732 - r / 2;
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
}
