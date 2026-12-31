import { sameHex } from '@ryujin/sim';
import type { Battle, Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { V, curvedCone, mesh, solid } from '../models/parts.ts';
import { bake } from './bake.ts';
import { around } from './casts/chance.ts';
import { FLIGHT, HOVER, SIZE, STEP, TINT } from './casts/kitsunebi.ts';
import { ringed } from './highlight.ts';
import type { Ring } from './highlight.ts';
import { isCalm } from './motion.ts';
import { hexToWorld } from './units.ts';

const ROOM = 80;
const APART = 0.34;
const GOLDEN_ANGLE = 2.4;
const KINDLING = 0.2;
const GLOW_HEIGHT = 0.04;
const CROUCH = 0.13;
const TO_VIEWER = 1.7;
const STRAY = 0.22;
const up = new THREE.Vector3(0, 1, 0);
const TONGUES = [[0, 0, 0.5, 0.15], [0.085, 0.025, 0.34, 0.1], [-0.08, -0.03, 0.37, 0.1], [0.01, -0.085, 0.3, 0.09]] as const;
const rings: readonly Ring[] = [[0, 0.75], [0.35, 0.5], [0.75, 0]];

function fireShape(): THREE.BufferGeometry {
  const fire = new THREE.Group();
  const heart = mesh(new THREE.IcosahedronGeometry(0.15, 1), solid('#2f8cff'));
  fire.add(heart, ...TONGUES.map(([x, z, length, wide], i) => curvedCone(V(x, 0, z), V(x * 0.7, 1, z * 0.7), V(i % 2 ? 0.16 : -0.16, 0, -0.08), length, wide, '#2f8cff')));
  fire.add(curvedCone(V(0, -0.04, 0.1), V(0, 1, 0.12), V(-0.1, 0, 0), 0.34, 0.1, '#e6fbff'));
  return bake(fire).lit;
}

const flickering = `
  #include <begin_vertex>
  transformed.x += sin(uTime * 8.0 + position.z * 7.0 + instanceMatrix[3].x * 5.0) * 0.12 * max(0.0, -position.z);
`;

function flame(time: { value: number }): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', flickering);
  };
  return material;
}

function headingAt({ path, detour = [] }: Level, hex: Hex): number {
  const isHere = (cell: Hex): boolean => sameHex(cell, hex);
  const route = [path, detour].find((cells) => cells.some(isHere)) ?? path;
  const index = Math.max(1, route.findIndex(isHere));
  const coming = hexToWorld(route[index - 1]!).sub(hexToWorld(route[index]!));
  return Math.atan2(coming.x, coming.z + TO_VIEWER);
}

export class Foxfires {
  readonly object = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly fires = new THREE.InstancedMesh(fireShape(), flame(this.time), ROOM);
  private readonly lights = new THREE.InstancedMesh(ringed(rings, 20), new THREE.MeshBasicMaterial({ color: '#8fbbe0', vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false }), ROOM);
  private readonly births = new Map<number, { start: number; turn: number }>();

  constructor() {
    for (const part of [this.fires, this.lights]) Object.assign(part, { count: 0, frustumCulled: false });
    this.object.add(this.lights, this.fires);
  }

  dress(geometries: ReadonlyMap<string, THREE.BufferGeometry>): void {
    const fox = geometries.get('foxfire');
    if (!fox) return;
    this.fires.geometry.dispose();
    this.fires.geometry = fox.clone().scale(SIZE, SIZE, SIZE);
    this.fires.material.color.set(TINT);
  }

  update({ wisps: laid, level }: Battle, time: number, rise: (hex: Hex) => number): void {
    const wisps = laid.filter(({ hold }) => hold === undefined);
    const calm = isCalm();
    this.time.value = calm ? 0 : time;
    const lit = new Set(wisps.map(({ id }) => id));
    for (const id of this.births.keys()) if (!lit.has(id)) this.births.delete(id);
    const shown = wisps.slice(0, ROOM);
    const matrix = new THREE.Matrix4();
    const facing = new THREE.Quaternion();
    let thrown = 0;
    shown.forEach(({ id, hex }, i) => {
      const { start, turn } = this.births.get(id) ?? this.light(id, time + STEP * thrown++, headingAt(level, hex));
      const size = THREE.MathUtils.smoothstep(time - start, FLIGHT, FLIGHT + KINDLING);
      const at = hexToWorld(hex, rise(hex)).add(around(id * GOLDEN_ANGLE, APART * size, 0));
      const crouch = calm ? 0 : 0.5 - 0.5 * Math.cos(time * 2.2 + id);
      matrix.compose(at.clone().setY(at.y + HOVER * (1 - 0.4 * crouch)), facing.setFromAxisAngle(up, turn), new THREE.Vector3(size, size, size * (1 - CROUCH * crouch)));
      this.fires.setMatrixAt(i, matrix);
      this.lights.setMatrixAt(i, matrix.makeScale(size, 1, size).setPosition(at.x, at.y + GLOW_HEIGHT, at.z));
    });
    for (const part of [this.fires, this.lights]) {
      part.count = shown.length;
      part.instanceMatrix.needsUpdate = shown.length > 0;
    }
  }

  private light(id: number, start: number, heading: number): { start: number; turn: number } {
    const birth = { start, turn: heading + STRAY * Math.sin(id * GOLDEN_ANGLE) };
    this.births.set(id, birth);
    return birth;
  }
}
