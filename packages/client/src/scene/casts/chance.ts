import * as THREE from 'three';

export const FULL_TURN = Math.PI * 2;

export const spread = (amount: number): number => (Math.random() - 0.5) * 2 * amount;
export const between = (low: number, high: number): number => low + Math.random() * (high - low);
export const pick = <T>(list: readonly T[]): T => list[Math.trunc(Math.random() * list.length)]!;
export const around = (angle: number, pace: number, rise: number): THREE.Vector3 => new THREE.Vector3(Math.cos(angle) * pace, rise, Math.sin(angle) * pace);

export const middleOf = (points: readonly THREE.Vector3[]): THREE.Vector3 => points.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(points.length).setY(0);
