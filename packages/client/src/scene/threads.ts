import type { Battle } from '@ryujin/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TILT } from './camera.ts';
import { isCalm } from './motion.ts';
import { tone } from './pool.ts';
import { SILK } from './ribbons.ts';

const [DEEP, BRIGHT] = SILK;
const WIDTH = 0.055;
const TWIST = 2.4;
const STEPS = 16;
const CHEST = new THREE.Vector3(0, -0.4, 0.65);
const HANG = new THREE.Vector3(0, -0.6, 0.6);
const SLACK = 0.24;
const DEEPEST = 0.5;
const SHIVER = 60;
const JOLT = 2.2;
const QUAVER = 0.05;
const WIDEST = 0.12;
const SHOCK = 10;
const FADING = 6;
const TYING = 0.15;
const { smoothstep } = THREE.MathUtils;

export const NEEDLES = 6;
export const STITCH = 0.2;
export const SEWING = 0.8;
export const SEWN = 0.34;
export const HEAVE = 1.44;
const EASED = 1.7;
const EASING = 0.35;

export const sewnAt = (index: number, count: number): number => SEWING + SEWN * (((index * NEEDLES) / count) % 1);

const vertexShader = `
  varying vec2 vSpot;
  varying float vTurns;
  void main() {
    float u = position.y + 0.5;
    vec3 along = instanceMatrix[1].xyz;
    vec3 hung = instanceMatrix[2].xyz;
    vec3 at = instanceMatrix[3].xyz + along * position.y + hung * 4.0 * u * (1.0 - u);
    vec3 seen = (modelViewMatrix * vec4(at, 1.0)).xyz;
    vec3 ahead = (modelViewMatrix * vec4(along + hung * 4.0 * (1.0 - 2.0 * u), 0.0)).xyz;
    vSpot = vec2(position.x * 2.0, u);
    vTurns = length(along) / ${(WIDTH * TWIST).toFixed(3)};
    gl_Position = projectionMatrix * vec4(seen + normalize(cross(ahead, seen)) * vSpot.x * length(instanceMatrix[0].xyz), 1.0);
  }
`;

const fragmentShader = `
  varying vec2 vSpot;
  varying float vTurns;
  void main() {
    float edge = abs(vSpot.x);
    float strand = sin(3.1416 * fract(vSpot.y * vTurns - vSpot.x * 0.7));
    vec3 silk = mix(vec3(${tone(DEEP).join(', ')}), vec3(${tone(BRIGHT).join(', ')}), smoothstep(0.0, 0.7, strand) * (0.5 + 0.5 * sqrt(max(0.0, 1.0 - edge * edge))));
    float solid = smoothstep(1.0, 0.8, edge + 0.16 * (1.0 - strand));
    if (solid < 0.01) discard;
    gl_FragColor = vec4(silk * solid, solid);
  }
`;

const flat = (across: number, high: number): THREE.Vector3 => new THREE.Vector3(across, high, 0);

function rope(points: THREE.Vector3[], steps: number): THREE.BufferGeometry {
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), steps, 0.032, 4);
  const colors = Array.from({ length: (steps + 1) * 5 }, (_, i) => new THREE.Color((Math.trunc(i / 5) + (i % 5)) % 3 ? BRIGHT : DEEP).toArray());
  return tube.setAttribute('color', new THREE.Float32BufferAttribute(colors.flat(), 3)).toNonIndexed();
}

function loop(angle: number, size: number): THREE.BufferGeometry {
  const points = Array.from({ length: 9 }, (_, i) => {
    const turn = (i / 8) * Math.PI * 2;
    const far = (1 - Math.cos(turn)) / 2;
    return flat(far, 0.36 * Math.sin(turn) * Math.sqrt(far)).multiplyScalar(size);
  });
  return rope(points, 12).rotateZ(angle);
}

function bead(): THREE.BufferGeometry {
  const ball = new THREE.IcosahedronGeometry(0.07, 1);
  const { array } = ball.getAttribute('normal');
  const shades = Array.from({ length: array.length / 3 }, (_, i) => new THREE.Color('#a8781f').lerp(new THREE.Color('#f0cf72'), smoothstep(array[i * 3 + 1]! - array[i * 3]! * 0.5, -0.4, 1)).toArray());
  return ball.setAttribute('color', new THREE.Float32BufferAttribute(shades.flat(), 3)).translate(0, 0, 0.07);
}

function knot(): THREE.BufferGeometry {
  const tails = [rope([flat(0, 0), flat(-0.1, -0.14), flat(-0.12, -0.3)], 5), rope([flat(0, 0), flat(0.05, -0.13), flat(0.13, -0.26)], 5)];
  const parts = [loop(2.72, 0.33), loop(0.4, 0.29), ...tails, bead()];
  for (const part of parts) part.deleteAttribute('normal').deleteAttribute('uv');
  return mergeGeometries(parts).rotateX(-TILT);
}

const placed = new THREE.Matrix4();
const breadth = new THREE.Vector3();
const along = new THREE.Vector3();
const bow = new THREE.Vector3();

export class Threads {
  readonly object: THREE.InstancedMesh;
  readonly knots: THREE.InstancedMesh;
  private readonly room: number;
  private readonly spare: THREE.Vector3[] = [];
  private readonly hearts = new Map<number, THREE.Vector3>();
  private readonly grips = new Map<number, number>();
  private born = new Map<number, number>();
  private kept = new Map<number, number>();
  private shown = 0;
  private bound = 0;

  constructor(room: number) {
    this.room = room;
    const silk = new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.object = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 1, STEPS), silk, room);
    this.knots = new THREE.InstancedMesh(knot(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), room);
    this.object.renderOrder = 3;
  }

  hold(id: number, above: THREE.Vector3): void {
    const heart = this.hearts.get(id) ?? this.spare.pop() ?? new THREE.Vector3();
    this.hearts.set(id, heart.copy(above).add(CHEST));
  }

  weave({ webs }: Pick<Battle, 'webs'>, time: number): void {
    this.grips.clear();
    for (const { enemies, left, rest, isWide } of webs) {
      let last: THREE.Vector3 | undefined;
      let before = 0;
      for (let i = 0; i < enemies.length; i++) {
        const id = enemies[i]!;
        const heart = this.hearts.get(id);
        if (!heart) continue;
        const key = isWide ? -id : id;
        const born = this.born.get(key) ?? time;
        this.kept.set(key, born);
        const age = time - born;
        const sewn = isWide ? sewnAt(i, enemies.length) : STITCH;
        const grip = smoothstep(age, sewn, sewn + TYING) * Math.min(1, left / FADING);
        const heave = isWide ? smoothstep(age, HEAVE - 0.05, HEAVE + 0.02) * (1 - smoothstep(age, EASED, EASED + EASING)) : 0;
        if (last) this.stretch(last, heart, Math.min(before, grip), Math.max(heave, Math.min(1, (rest / SHOCK) * 1.6)), rest ? rest * JOLT : time * SHIVER);
        this.grips.set(id, Math.max(grip, this.grips.get(id) ?? 0));
        last = heart;
        before = grip;
      }
    }
    this.bound = 0;
    for (const [id, grip] of this.grips) if (this.bound < this.room) this.knots.setMatrixAt(this.bound++, placed.makeScale(grip, grip, grip).setPosition(this.hearts.get(id)!));
    [this.born, this.kept] = [this.kept, this.born];
    this.kept.clear();
    for (const heart of this.hearts.values()) this.spare.push(heart);
    this.hearts.clear();
  }

  private stretch(from: THREE.Vector3, to: THREE.Vector3, grip: number, pull: number, phase: number): void {
    const length = along.subVectors(to, from).length();
    if (length < 0.01 || this.shown >= this.room) return;
    const shiver = isCalm() ? 0 : Math.sin(phase) * pull * Math.min(WIDEST, length * QUAVER);
    bow.copy(HANG).multiplyScalar(Math.min(DEEPEST, length * SLACK) * (1 - 0.92 * pull) + shiver);
    placed.makeBasis(breadth.set(WIDTH * grip, 0, 0), along, bow).setPosition(from.x + along.x / 2, from.y + along.y / 2, from.z + along.z / 2);
    this.object.setMatrixAt(this.shown++, placed);
  }

  count(): number {
    const { shown } = this;
    this.shown = 0;
    return shown;
  }

  tied(): number {
    return this.bound;
  }
}
