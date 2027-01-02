import { TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, Fighter } from '@ryujin/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DragonView } from './dragons.ts';
import { isCalm } from './motion.ts';
import { limb } from './props.ts';

const DRAGONS = 48;
const LENGTH = 0.62;
const WHOLE = 0.86;
const LEAN = 0.95;
const SHOULDER = new THREE.Vector3(0.58, 1.95, 0.12);
const HEADS = [[-0.33, -0.04, 0.2], [0, 0.05, -0.02], [0.33, -0.05, -0.22]] as const;
const SWAY = 0.09;
const PACE = 2.6;
const GROWING = 0.18;
const FALL = 0.5;
const NUDGE = 0.9;
const DEEP = new THREE.Color('#6e0f10');
const BRIGHT = new THREE.Color('#d8352a');
const STRANDS = 6;
const TWIST = 1.1;
const { smoothstep } = THREE.MathUtils;

export const ARRIVAL = 1.95;

const noise = `
  varying vec3 vPaper;
  uniform float uBurnt;
  float crumb(vec3 p) {
    vec3 q = fract(p * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float grain(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 low = vec4(crumb(i), crumb(i + vec3(1.0, 0.0, 0.0)), crumb(i + vec3(0.0, 1.0, 0.0)), crumb(i + vec3(1.0, 1.0, 0.0)));
    return mix(mix(low.x, low.y, f.x), mix(low.z, low.w, f.x), f.y);
  }
`;

const burning = `
  #include <color_fragment>
  float ink = smoothstep(0.25, 0.5, diffuseColor.r - diffuseColor.g);
  float front = uBurnt * 2.1 - grain(vPaper * 7.0) - 0.45 * (1.0 - ink);
  if (front > 0.62 + 0.4 * ink) discard;
  float char = smoothstep(0.0, 0.12, front);
  float ember = smoothstep(-0.14, 0.0, front) * smoothstep(0.2, 0.06, front);
  diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.017, 0.01, 0.008), char), vec3(0.75, 0.06, 0.01), ember);
`;

function matter(burnt: { value: number }): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uBurnt'] = burnt;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaper;\nuniform float uBurnt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPaper = position + floor(instanceMatrix[3].xyz * 9.0);
        transformed.z += uBurnt * 0.5 * position.y * position.y;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 nearer = projectionMatrix * (mvPosition + vec4(0.0, 0.0, ${NUDGE.toFixed(2)}, 0.0));
        gl_Position.z = nearer.z / nearer.w * gl_Position.w;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${noise}`)
      .replace('#include <color_fragment>', burning)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, 0.45);\n#include <opaque_fragment>');
  };
  return material;
}

function rope(points: [number, number, number][], thick: number, rings: number): THREE.BufferGeometry {
  const tube = limb(points.map((point) => [...point, thick]), STRANDS, rings);
  const colors = Array.from({ length: (rings + 1) * STRANDS }, (_, i) => DEEP.clone().lerp(BRIGHT, 0.5 + 0.5 * Math.sin(Math.trunc(i / STRANDS) * TWIST + (i % STRANDS) * (Math.PI / 3))).toArray());
  return tube.setAttribute('color', new THREE.Float32BufferAttribute(colors.flat(), 3));
}

function loop(hand: number): THREE.BufferGeometry {
  const points = Array.from({ length: 9 }, (_, i): [number, number, number] => {
    const turn = (i / 8) * Math.PI * 2;
    const far = (1 - Math.cos(turn)) / 2;
    const rise = 0.42 * Math.sin(turn) * Math.sqrt(far);
    return [hand * (far * 0.27 - rise * 0.1), 0.1 + far * 0.12 + rise * 0.27, 0.08];
  });
  return rope(points, 0.03, 16);
}

function lace(): THREE.BufferGeometry {
  const line = HEADS.flatMap(([x, y]): [number, number, number][] => [[x - 0.09, y - 0.05, 0.05], [x + 0.09, y - 0.05, 0.05]]);
  const cord = rope([[-0.62, -0.3, -0.1], ...line, [0.56, -0.14, 0.04], [0.62, -0.38, 0.04]], 0.034, 40);
  const tails = [-1, 1].map((hand) => rope([[0, 0.1, 0.08], [hand * 0.08, -0.02, 0.1], [hand * 0.13, -0.2, 0.1]], 0.028, 5));
  return mergeGeometries([cord, loop(-1), loop(1), ...tails]);
}

const placed = new THREE.Matrix4();
const anchor = new THREE.Matrix4();
const leaned = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -LEAN);
const spot = new THREE.Vector3();
const extent = new THREE.Vector3();

function pin(at: THREE.Vector3, size: number, grown: number): THREE.Matrix4 {
  return anchor.compose(spot.copy(SHOULDER).multiplyScalar(size).add(at), leaned, extent.setScalar(size * WHOLE * grown));
}

function hang(index: number, sway: number): THREE.Matrix4 {
  const [x, y, roll] = HEADS[index]!;
  return placed.makeRotationZ(roll + sway).scale(extent.setScalar(LENGTH)).setPosition(x, y, 0.02 * index).premultiply(anchor);
}

export function perch(dragon: THREE.Vector3, index: number, size: number): { at: THREE.Vector3; way: THREE.Quaternion; size: number } {
  pin(dragon, size, 1);
  const at = new THREE.Vector3(0, -1, 0).applyMatrix4(hang(index % HEADS.length, 0));
  return { at, way: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(placed)), size: LENGTH * WHOLE * size };
}

export class Charms {
  readonly object = new THREE.Group();
  readonly burnt = { value: 0 };
  private readonly cards: THREE.InstancedMesh;
  private readonly laces: THREE.InstancedMesh;
  private readonly since = new Map<Fighter, number>();
  private age = 0;
  private isDressed = false;

  constructor() {
    const look = matter(this.burnt);
    this.cards = new THREE.InstancedMesh(new THREE.BufferGeometry(), look, DRAGONS * HEADS.length);
    this.laces = new THREE.InstancedMesh(lace(), look, DRAGONS);
    for (const mesh of [this.cards, this.laces]) Object.assign(mesh, { frustumCulled: false, count: 0 });
    this.object.visible = false;
    this.object.add(this.cards, this.laces);
  }

  dress(shape: THREE.BufferGeometry): void {
    this.cards.geometry.dispose();
    this.cards.geometry = shape.clone().translate(0, -1, 0);
    this.isDressed = true;
  }

  update({ shelter }: Battle, views: ReadonlyMap<Fighter, DragonView>, elapsed: number, time: number): void {
    if (shelter <= 0) {
      this.age = 0;
      this.since.clear();
    } else this.age += elapsed;
    this.burnt.value = shelter > 0 ? Math.max(0, 1 - shelter / TICKS_PER_SECOND) : 0;
    for (const id of this.since.keys()) if (!views.has(id)) this.since.delete(id);
    this.object.visible = this.isDressed && shelter > 0 && this.age > ARRIVAL;
    if (shelter <= 0) return;
    const now = isCalm() ? 0 : time;
    let shown = 0;
    for (const [id, { object }] of views) {
      if (shown === DRAGONS) break;
      const since = this.since.get(id) ?? this.age;
      this.since.set(id, since);
      const start = Math.max(since, ARRIVAL);
      pin(object.position, object.scale.x, isCalm() ? 1 : smoothstep(this.age, start, start + GROWING));
      anchor.elements[13]! -= FALL * Math.max(0, this.burnt.value - 0.5) ** 2;
      const phase = object.position.x * 2 + object.position.z;
      HEADS.forEach((_, i) => this.cards.setMatrixAt(shown * HEADS.length + i, hang(i, now && SWAY * Math.sin(now * PACE + i * 0.9 + phase))));
      this.laces.setMatrixAt(shown++, anchor);
    }
    this.cards.count = shown * HEADS.length;
    this.laces.count = shown;
    for (const { instanceMatrix } of [this.cards, this.laces]) instanceMatrix.needsUpdate = true;
  }
}
