import type { Enemy } from '@ryujin/sim';
import * as THREE from 'three';
import { isCalm } from './motion.ts';

const EACH = 4;
const FULL_TURN = Math.PI * 2;
const SPEED = 2.6;
const ORBIT = 0.62;
const DROP = 0.72;
const WAVE = 0.16;
const BALL = 0.1;
const SIZE = 0.38;
const WINGS = 0.3 * SIZE;
const FOLDED = 0.45;
const BEAT = 46;
const PULSE = 4;
const LEAVING = 10;
const SEATS = [[0, -0.37, 0.24, 0.7], [0.24, -0.66, 0.5, -0.5]] as const;
const placed = new THREE.Matrix4();
const mood = new THREE.Color();
const scale = new THREE.Vector3();

const declarations = `
  #include <common>
  attribute float _glow;
  varying float vGlow;
`;

const lighting = `
  #include <color_vertex>
  vGlow = _glow;
  vColor.rgb = color.rgb * mix(1.0, instanceColor.r, _glow);
`;

const flapping = `
  #include <begin_vertex>
  float wing = step(${WINGS.toFixed(3)}, position.y);
  transformed.x *= mix(1.0, mix(${FOLDED.toFixed(2)}, 1.0, instanceColor.g), wing);
  transformed.y += wing * abs(position.x) * instanceColor.g * instanceColor.b;
`;

function matter(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', declarations).replace('#include <color_vertex>', lighting).replace('#include <begin_vertex>', flapping);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, vGlow);\n#include <opaque_fragment>');
  };
  return material;
}

function ball(): THREE.BufferGeometry {
  const shape = new THREE.IcosahedronGeometry(BALL, 1);
  const { count } = shape.getAttribute('position');
  const { r, g, b } = new THREE.Color('#f2e25a');
  shape.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b, 1]).flat(), 4));
  return shape.setAttribute('_glow', new THREE.Float32BufferAttribute(new Array<number>(count).fill(1), 1));
}

export class Fireflies {
  readonly object: THREE.InstancedMesh;
  private readonly room: number;
  private shown = 0;

  constructor(enemies: number) {
    this.room = enemies * EACH;
    this.object = new THREE.InstancedMesh(ball(), matter(), this.room);
    this.object.setColorAt(0, mood.setRGB(1, 1, 0));
  }

  dress(shape: THREE.BufferGeometry): void {
    this.object.geometry.dispose();
    this.object.geometry = shape.clone().scale(SIZE, SIZE, SIZE);
  }

  hold({ id, markTicks }: Pick<Enemy, 'id' | 'markTicks'>, above: THREE.Vector3, width: number, time: number): void {
    if (markTicks <= 0) return;
    const size = Math.min(1, markTicks / LEAVING);
    const now = isCalm() ? 0 : time;
    for (let i = 0; i < EACH && this.shown < this.room; i++) {
      const seat = SEATS[i];
      const glow = 0.5 + 0.5 * Math.sin(now * PULSE + id + i * 1.7);
      if (seat) {
        const [x, y, z, turn] = seat;
        placed.makeRotationY(turn).setPosition(above.x + x * width, above.y + y, above.z + z * width);
        mood.setRGB(0.62 + 0.38 * glow, 0, 0);
      } else {
        const angle = (i / 2) * FULL_TURN + id + now * SPEED;
        placed.makeRotationY(-angle).setPosition(above.x + Math.cos(angle) * ORBIT * width, above.y + Math.sin(angle * 2 + i) * WAVE - DROP, above.z + Math.sin(angle) * ORBIT * width);
        mood.setRGB(0.85 + 0.15 * glow, 1, Math.sin(now * BEAT + i));
      }
      this.object.setMatrixAt(this.shown, placed.scale(scale.setScalar(size)));
      this.object.setColorAt(this.shown++, mood);
    }
  }

  count(): number {
    const { shown } = this;
    this.shown = 0;
    return shown;
  }
}
