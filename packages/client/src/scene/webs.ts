import type { Battle, Fighter, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { FLIGHT, STEP } from './casts/kumo.ts';
import { hexToWorld } from './units.ts';

const ROOM = 80;
const SPOKES = 9;
const TURNS = [0.2, 0.4, 0.6, 0.8] as const;
const RADIUS = 0.92;
const BENDS = 3;
const SAG = 0.12;
const THREAD = 0.034;
const SHADE = 0.085;
const SHIFT = 0.03;
const HEIGHT = 0.05;
const LAYER = 0.012;
const SPINNING = 0.3;
const GOLDEN_ANGLE = 2.4;
const FULL_TURN = Math.PI * 2;
const up = new THREE.Vector3(0, 1, 0);

type Spot = readonly [x: number, z: number];

const spotAt = (angle: number, reach: number): Spot => [Math.cos(angle) * reach, Math.sin(angle) * reach];

function threads(): [Spot, Spot][] {
  const lines: [Spot, Spot][] = [];
  for (let spoke = 0; spoke < SPOKES; spoke++) {
    const angle = (spoke / SPOKES) * FULL_TURN;
    lines.push([[0, 0], spotAt(angle, RADIUS)]);
    for (const turn of TURNS) for (let bend = 0; bend < BENDS; bend++) {
      const [start, end] = [bend, bend + 1].map((step) => spotAt(angle + (step / BENDS / SPOKES) * FULL_TURN, turn * RADIUS * (1 - SAG * Math.sin((Math.PI * step) / BENDS))));
      lines.push([start!, end!]);
    }
  }
  return lines;
}

function webShape(): THREE.BufferGeometry {
  const position: number[] = [];
  const color: number[] = [];
  const draw = (width: number, height: number, shift: number, paint: readonly number[]): void => {
    for (const [[x, z], [toX, toZ]] of threads()) {
      const length = Math.hypot(toX - x, toZ - z);
      const [aside, ahead] = [(-(toZ - z) / length) * width * 0.5, ((toX - x) / length) * width * 0.5];
      const corners = [[x + aside, z + ahead], [x - aside, z - ahead], [toX - aside, toZ - ahead], [toX + aside, toZ + ahead]] as const;
      for (const corner of [0, 1, 2, 0, 2, 3] as const) {
        position.push(corners[corner][0] + shift, height, corners[corner][1] + shift);
        color.push(...paint);
      }
    }
  };
  draw(SHADE, 0, SHIFT, [0.12, 0.13, 0.2, 0.3]);
  draw(THREAD, LAYER, 0, [1, 1, 1, 0.95]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
}

export class Webs {
  readonly object = new THREE.InstancedMesh(webShape(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), ROOM);
  private readonly births = new Map<number, number>();
  onSpin: (spider: Fighter, at: THREE.Vector3) => void = () => undefined;

  constructor() {
    Object.assign(this.object, { count: 0, frustumCulled: false });
  }

  update({ wisps }: Battle, time: number, rise: (hex: Hex) => number): void {
    if (wisps.length === 0 && this.object.count === 0) return;
    const spun = wisps.filter(({ hold }) => hold !== undefined).slice(0, ROOM);
    const hung = new Set(spun.map(({ id }) => id));
    for (const id of this.births.keys()) if (!hung.has(id)) this.births.delete(id);
    const matrix = new THREE.Matrix4();
    const facing = new THREE.Quaternion();
    let thrown = 0;
    spun.forEach(({ id, dragon, hex, isStrewn }, i) => {
      const at = hexToWorld(hex, rise(hex) + HEIGHT);
      let born = this.births.get(id);
      if (born === undefined) {
        born = time + STEP * thrown++;
        this.births.set(id, born);
        if (!isStrewn) this.onSpin(dragon, at.clone());
      }
      const size = THREE.MathUtils.smoothstep(time - born, FLIGHT, FLIGHT + SPINNING);
      this.object.setMatrixAt(i, matrix.compose(at, facing.setFromAxisAngle(up, id * GOLDEN_ANGLE), new THREE.Vector3(size, 1, size)));
    });
    this.object.count = spun.length;
    this.object.instanceMatrix.needsUpdate = spun.length > 0;
  }
}
