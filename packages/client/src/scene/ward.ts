import { TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from '../models/parts.ts';
import { isCalm } from './motion.ts';
import { limb } from './props.ts';
import { hexToWorld } from './units.ts';

type Spine = [number, number, number, number][];

const GATE = V(0, 1.02, -0.2);
const POST = 0.66;
const HALF = 0.74;
const SAG = 0.5;
const REACH = 1.2;
const THICK = 0.085;
const TURNS = 6.5;
const STEPS = 64;
const SIDES = 7;
const STRANDS = [0, 1, 2];
const GROOVE = new THREE.Color('#5a3f18');
const STRAW = new THREE.Color('#e0bb62');
const PAPER = '#f3eee0';
const PAPERS = [0.12, 0.27, 0.42, 0.58, 0.73, 0.88];
const PANEL = { width: 0.16, height: 0.17, fold: 0.03 };

const WAIT = 0.6;
const GROW = 0.65;
const LEAVE = 0.35;
const TIED = 0.62;
const HANG = 0.75;

const { smoothstep } = THREE.MathUtils;
const lineAt = (u: number): THREE.Vector3 => V(-Math.cos(Math.PI * u) * HALF, -SAG * Math.sin(Math.PI * u), REACH * Math.sin(Math.PI * u));

function straw(spine: Spine, axisAt: (u: number) => THREE.Vector3, reach: number): THREE.BufferGeometry {
  const rings = spine.length - 1;
  const strand = limb(spine, SIDES, rings);
  const position = strand.getAttribute('position');
  const colors = Array.from({ length: position.count }, (_, i) => {
    const out = new THREE.Vector3().fromBufferAttribute(position, i).distanceTo(axisAt(Math.trunc(i / SIDES) / rings));
    return GROOVE.clone().lerp(STRAW, smoothstep(out / reach, 0.6, 1)).multiplyScalar(i % 2 ? 0.86 : 1.04).toArray();
  });
  return strand.setAttribute('color', new THREE.Float32BufferAttribute(colors.flat(), 3));
}

function strandOf(k: number): THREE.BufferGeometry {
  const spine = Array.from({ length: STEPS + 1 }, (_, i): Spine[number] => {
    const u = i / STEPS;
    const thick = THICK * (0.62 + 0.38 * Math.sin(Math.PI * u) ** 0.7);
    const ahead = lineAt(u + 0.01).sub(lineAt(u - 0.01)).normalize();
    const side = ahead.clone().cross(V(0, 1, 0)).normalize();
    const angle = (u * TURNS + k / STRANDS.length) * Math.PI * 2;
    const at = lineAt(u).addScaledVector(side, Math.cos(angle) * thick * 0.88).addScaledVector(ahead.cross(side), Math.sin(angle) * thick * 0.88);
    return [at.x, at.y, at.z, thick];
  });
  return straw(spine, lineAt, THICK * 1.7);
}

function knot(hand: number): THREE.BufferGeometry[] {
  const x = hand * POST;
  const post = (u: number): THREE.Vector3 => V(x, 0.12 - 0.24 * u, 0);
  const coil = Array.from({ length: 29 }, (_, i): Spine[number] => {
    const angle = (i / 28) * Math.PI * 4.8;
    return [x + Math.cos(angle) * 0.14, 0.12 - (0.24 * i) / 28, Math.sin(angle) * 0.14, 0.05];
  });
  const heart = V(x, 0, 0.18);
  const loops = STRANDS.map((k) => Array.from({ length: 13 }, (_, i): Spine[number] => {
    const angle = (i / 12) * Math.PI * 1.8 + k * 2;
    return [heart.x + Math.cos(angle) * 0.12, heart.y + (k - 1) * 0.05 + Math.sin(angle * 2 + k * 2) * 0.05, heart.z + Math.sin(angle) * 0.1, 0.045];
  }));
  const tails = [-1, 1].map((side): Spine => [[heart.x, 0, heart.z, 0.055], [heart.x + side * 0.12, -0.08, heart.z + 0.12, 0.045], [heart.x + side * 0.18, -0.28, heart.z + 0.24, 0.012]]);
  return [straw(coil, post, 0.19), ...[...loops, ...tails].map((spine) => straw(spine, () => heart.clone().setY(-0.1), 0.2))];
}

function ropeShape(): THREE.BufferGeometry {
  const rope = mergeGeometries([...STRANDS.map(strandOf), ...knot(-1), ...knot(1)]);
  const position = rope.getAttribute('position');
  const corners = [...rope.getIndex()!.array];
  const faces = Array.from({ length: corners.length / 3 }, (_, i) => corners.slice(i * 3, i * 3 + 3));
  const along = new Map(faces.map((face) => [face, Math.atan2(Math.max(0, position.getZ(face[0]!)), -position.getX(face[0]!))]));
  return rope.setIndex(faces.sort((a, b) => along.get(a)! - along.get(b)!).flat());
}

function paperShape(): THREE.BufferGeometry {
  const { width, height, fold } = PANEL;
  const spots = [0, 1, 2, 3].flatMap((i) => {
    const [left, top, bend] = [((i % 2) * 0.45 - 0.72) * width, -i * height * 0.74, i % 2 ? fold : -fold];
    const [a, b, c, d] = [[left, top, 0], [left + width, top, 0], [left + width, top - height, bend], [left, top - height, bend]];
    return [a!, d!, c!, a!, c!, b!].flat();
  });
  const paper = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  paper.computeVertexNormals();
  return paper;
}

export class Ward {
  readonly object = new THREE.Group();
  private readonly rope = new THREE.Mesh(ropeShape(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  private readonly papers = new THREE.InstancedMesh(paperShape(), new THREE.MeshLambertMaterial({ color: PAPER, emissive: '#a39e92', side: THREE.DoubleSide }), PAPERS.length);
  private age = 0;
  private grown = 0;
  private stirred = 10;

  constructor() {
    this.object.visible = false;
    this.rope.position.copy(GATE);
    this.papers.position.copy(GATE);
    this.papers.frustumCulled = false;
    this.object.add(this.rope, this.papers);
  }

  stir(): void {
    this.stirred = 0;
  }

  update({ ward, level }: Battle, elapsed: number, time: number, rise: (hex: Hex) => number): void {
    this.age = ward > 0 ? this.age + elapsed : 0;
    this.stirred += elapsed;
    if (this.age < WAIT) this.grown = 0;
    else this.grown = isCalm() ? 1 : Math.min(1, this.grown + elapsed / GROW, ward / TICKS_PER_SECOND / LEAVE);
    this.object.visible = this.grown > 0;
    if (!this.object.visible) return;
    const shrine = level.path[level.path.length - 1]!;
    this.object.position.copy(hexToWorld(shrine, rise(shrine)));
    const { index } = this.rope.geometry;
    this.rope.geometry.setDrawRange(0, Math.ceil((smoothstep(this.grown, 0, TIED) * index!.count) / 3) * 3);
    const slack = isCalm() ? 1 : this.slack();
    this.rope.scale.set(1, slack, slack);
    PAPERS.forEach((u, i) => this.hang(i, lineAt(u).multiply(this.rope.scale), isCalm() ? HANG : this.swing(i, time)));
    this.papers.instanceMatrix.needsUpdate = true;
  }

  private slack(): number {
    const tied = Math.max(0, this.age - WAIT - GROW * TIED);
    const recoil = Math.min(1, this.stirred / 0.04) * Math.exp(-this.stirred * 7) * Math.cos(this.stirred * 20);
    return 1 + 0.2 * Math.cos(tied * 22) * Math.exp(-tied * 7) - 0.22 * recoil;
  }

  private swing(i: number, time: number): number {
    const loose = Math.max(0, this.age - WAIT - GROW * TIED - i * 0.045);
    const lift = Math.min(1, this.stirred / 0.1) * (1 - smoothstep(this.stirred, 0.25, 0.7));
    return HANG + 0.09 * Math.sin(time * 4.2 + i * 1.9) + 0.55 * Math.sin(loose * 11 + i) * Math.exp(-loose * 3) + (1.1 - (i % 2) * 0.12) * lift;
  }

  private hang(i: number, at: THREE.Vector3, swing: number): void {
    const size = smoothstep(this.grown, TIED + i * 0.04, TIED + 0.15 + i * 0.04);
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-swing, 0, 0));
    this.papers.setMatrixAt(i, new THREE.Matrix4().compose(at.add(V(0, -0.06, 0.14)), turn, V(size, size, size)));
  }
}
