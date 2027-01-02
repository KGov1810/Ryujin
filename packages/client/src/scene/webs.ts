import { enemyPosition, sameHex, toPlane } from '@ryujin/sim';
import type { Battle, Enemy, Fighter, Hex, Level, Wisp } from '@ryujin/sim';
import * as THREE from 'three';
import { FLIGHT, SEAM, slantOf, STEP } from './casts/kumo.ts';
import type { Spot } from './casts/kumo.ts';
import { isCalm } from './motion.ts';
import { hexToWorld, toWorld } from './units.ts';

const ROOM = 80;
const HUB: Spot = [0.03, -0.05];
const ENDS: readonly Spot[] = [[0.42, 0.06], [0.52, 0.7], [0.04, 0.84], [-0.5, 0.74], [-0.4, -0.1], [-0.5, -0.7], [-0.04, -0.86], [0.46, -0.76]];
const TIES: readonly (readonly [end: number, anchor: Spot])[] = [[1, [0.66, 1.32]], [2, SEAM[0]], [3, [-0.7, 1.44]], [5, [-0.72, -1.3]], [6, SEAM[1]], [7, [0.62, -1.42]]];
const LAPS = [0.27, 0.5, 0.75, 1] as const;
const STRAY = 0.05;
const SAG = 0.13;
const BENDS = 3;
const SPOKE = 0.046;
const LAP = 0.038;
const BORDER = 0.058;
const KNOT = { radius: 0.13, toes: [1, 0.62, 0.9, 0.55, 1.05, 0.7] } as const;
const LOW = 0.07;
const HIGH = 0.16;
const SHADE = { rise: 0.01, shift: [-0.05, 0.05] } as const;
const silk = { heart: [0.96, 0.95, 0.99, 1], hem: [0.72, 0.7, 0.82, 1], veil: [0.95, 0.94, 0.98, 0.32], shade: [0.1, 0.12, 0.16, 0.28] } as const;

const SPREADING = 0.5;
const CAUGHT = 1.4;
const CLOSING = 0.3;
const TEARING = 0.45;
const SHUT = 0.42;
const SHARP = (Math.PI * 2) / 3;
const CORNER: Fold = [0.95, 0.4];
const BESIDE: Fold = [0.6, -0.3];
const up = new THREE.Vector3(0, 1, 0);

type Fold = readonly [pinch: number, reach: number];
type Root = readonly [x: number, z: number, give: number];
type Anchor = readonly [x: number, z: number, isTie: number];

const mixed = (a: Spot, b: Spot, share: number): Spot => [THREE.MathUtils.lerp(a[0], b[0], share), THREE.MathUtils.lerp(a[1], b[1], share)];
const stray = (seed: number): number => Math.sin(seed * 78.233) * STRAY;

function webShape(): THREE.BufferGeometry {
  const fields = { position: [] as number[], color: [] as number[], aRoot: [] as number[], aAnchor: [] as number[] };
  const spotAt = (end: number, lap: number): Spot => mixed(HUB, ENDS[end % ENDS.length]!, LAPS[lap]! + (lap < LAPS.length - 1 ? stray((end % ENDS.length) * 4 + lap + 1) : 0));
  const heightAt = ([x, z]: Spot): number => THREE.MathUtils.lerp(LOW, HIGH, Math.min(1, Math.hypot(x / 0.45, z / 0.85)));
  const draw = (corners: readonly (readonly [Spot, readonly number[], Root])[], lift: number | null, anchor: Anchor = [0, 0, 0]): void => {
    for (const [[x, z], paint, root] of corners) {
      fields.position.push(x, lift ?? heightAt([x, z]), z);
      fields.color.push(...paint);
      fields.aRoot.push(...root);
      fields.aAnchor.push(...anchor);
    }
  };
  const band = (path: readonly Spot[], widths: readonly number[], isShade: boolean, rootOf: (i: number) => Root = (i) => [...path[i]!, 1], anchor?: Anchor): void => {
    const sides = path.map((_, i): Spot => {
      const [before, after] = [path[Math.max(0, i - 1)]!, path[Math.min(path.length - 1, i + 1)]!];
      const [x, z] = [after[0] - before[0], after[1] - before[1]];
      const half = widths[i]! / 2 / Math.hypot(x, z);
      return [-z * half, x * half];
    });
    const corner = (i: number, side: number): readonly [Spot, readonly number[], Root] => {
      const [x, z] = path[i]!;
      const [shiftX, shiftZ] = isShade ? SHADE.shift : [0, 0];
      return [[x + sides[i]![0] * side + shiftX, z + sides[i]![1] * side + shiftZ], isShade ? silk.shade : side === 0 ? silk.heart : silk.hem, rootOf(i)];
    };
    for (let i = 1; i < path.length; i++) for (const side of isShade ? [0] : [-1, 1]) {
      const [a, b, c, d] = isShade ? [corner(i - 1, -1), corner(i, -1), corner(i, 1), corner(i - 1, 1)] : [corner(i - 1, side), corner(i, side), corner(i, 0), corner(i - 1, 0)];
      draw([a, b, c, a, c, d], isShade ? SHADE.rise : null, anchor);
    }
  };
  for (const isShade of [true, false]) {
    if (!isShade) for (const [end, lap] of [[0, 1], [1, 2], [2, 0], [3, 1], [4, 2], [5, 0], [6, 1], [6, 2], [1, 0]] as const) {
      const corners = ([[end, lap], [end + 1, lap], [end + 1, lap + 1], [end, lap + 1]] as const).map(([at, on]) => mixed(HUB, spotAt(at, on), 0.94));
      draw([0, 1, 2, 0, 2, 3].map((i) => [corners[i]!, silk.veil, [...corners[i]!, 1]] as const), null);
    }
    ENDS.forEach((_, end) => band([HUB, spotAt(end, 1), spotAt(end, 3)], [SPOKE * 0.7, SPOKE, SPOKE * 1.2], isShade));
    LAPS.forEach((_, lap) => ENDS.forEach((__, end) => {
      const path = Array.from({ length: BENDS + 1 }, (___, bend) => mixed(HUB, mixed(spotAt(end, lap), spotAt(end + 1, lap), bend / BENDS), 1 - SAG * Math.sin((Math.PI * bend) / BENDS)));
      band(path, path.map(() => (lap === LAPS.length - 1 ? BORDER : LAP)), isShade);
    }));
    for (const [end, anchor] of TIES) {
      const node = ENDS[end]!;
      band([0, 0.5, 1].map((share) => mixed(node, anchor, share)), [BORDER, SPOKE, BORDER * 1.3], isShade, (i) => [...node, 1 - i / 2], [...anchor, 1]);
      const toes = KNOT.toes.flatMap((reach, toe) => [-0.34, 0, 0.34].map((aside): Spot => {
        const angle = ((toe + stray(toe + end * 7) * 6) / KNOT.toes.length) * Math.PI * 2 + aside;
        const far = KNOT.radius * (aside === 0 ? reach : 0.38);
        const shift = isShade ? SHADE.shift : [0, 0];
        return [anchor[0] + Math.cos(angle) * far + shift[0]!, anchor[1] + Math.sin(angle) * far + shift[1]!];
      }));
      toes.forEach((toe, i) => draw([[anchor, isShade ? silk.shade : silk.heart, [0, 0, 0]], [toe, isShade ? silk.shade : silk.hem, [0, 0, 0]], [toes[(i + 1) % toes.length]!, isShade ? silk.shade : silk.hem, [0, 0, 0]]], isShade ? SHADE.rise : HIGH, [...anchor, 1]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['color', 4], ['aRoot', 3], ['aAnchor', 3]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(fields[name], size));
  geometry.setAttribute('aFold', new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 2), 2).setUsage(THREE.DynamicDrawUsage));
  return geometry.setAttribute('aPull', new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4).setUsage(THREE.DynamicDrawUsage));
}

function silkMatter(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRoot;\nattribute vec3 aAnchor;\nattribute vec4 aPull;\nattribute vec2 aFold;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.a *= 1.0 - smoothstep(0.55, 1.0, aPull.w);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float give = aRoot.z * aPull.z;
        vec2 bent = aFold.x * aAnchor.y > 0.0 ? aAnchor.xy * vec2(-abs(aFold.x), aFold.y) : vec2(0.0);
        transformed.xz += bent * aAnchor.z * (1.0 - aRoot.z);
        transformed.xz += (aPull.xy - aRoot.xy * ${(1 - SHUT).toFixed(2)}) * give;
        transformed.y += sin(3.1416 * give) * 0.2;
        transformed.xz = mix(transformed.xz, mix(aPull.xy, aAnchor.xy + bent, aAnchor.z), aPull.w * aRoot.z * 0.8);`);
  };
  return material;
}

interface Hung {
  wisp: Wisp;
  born: number;
  fold: Fold;
  turn: number;
  prey?: { id: number; at: THREE.Vector3; since: number; freed?: number };
}

function foldAt({ path, detour = [] }: Level, hex: Hex): Fold {
  const route = [path, detour].find((cells) => cells.some((cell) => sameHex(cell, hex))) ?? [];
  const index = route.findIndex((cell) => sameHex(cell, hex));
  const turnOf = (at: number): number => {
    const [before, here, after] = [at - 1, at, at + 1].map((near) => route[near] && toPlane(route[near]));
    if (!before || !here || !after) return 0;
    const turn = Math.atan2(after.z - here.z, after.x - here.x) - Math.atan2(here.z - before.z, here.x - before.x);
    return Math.atan2(Math.sin(turn), Math.cos(turn)) / SHARP;
  };
  const own = turnOf(index);
  if (own !== 0) return [own * CORNER[0], Math.abs(own) * CORNER[1]];
  const beside = [turnOf(index - 1), turnOf(index + 1)].find((turn) => Math.abs(turn) > 0.9) ?? 0;
  return [beside * BESIDE[0], Math.abs(beside) * BESIDE[1]];
}

function spread(since: number): number {
  if (since <= 0) return 0;
  if (isCalm() || since >= SPREADING) return 1;
  return 1 - Math.exp(-9 * since) * Math.cos(since * 22) * (1 - since / SPREADING);
}

export class Webs {
  readonly object = new THREE.InstancedMesh(webShape(), silkMatter(), ROOM);
  private readonly hung = new Map<number, Hung>();
  onSpin: (spider: Fighter, at: THREE.Vector3) => void = () => undefined;

  constructor() {
    Object.assign(this.object, { count: 0, frustumCulled: false });
  }

  update(battle: Battle, time: number, rise: (hex: Hex) => number, way: (hex: Hex) => number): void {
    if (battle.wisps.length === 0 && this.hung.size === 0) return;
    const placeOf = ({ hex }: Wisp): THREE.Vector3 => hexToWorld(hex, rise(hex));
    const spun = new Set<number>();
    let thrown = 0;
    for (const wisp of battle.wisps) {
      if (wisp.hold === undefined) continue;
      spun.add(wisp.id);
      if (this.hung.has(wisp.id)) continue;
      this.hung.set(wisp.id, { wisp, born: time + STEP * thrown++, fold: foldAt(battle.level, wisp.hex), turn: way(wisp.hex) });
      if (!wisp.isStrewn) this.onSpin(wisp.dragon, placeOf(wisp));
    }
    const matrix = new THREE.Matrix4();
    const [pulls, folds] = ['aPull', 'aFold'].map((name) => this.object.geometry.getAttribute(name) as THREE.InstancedBufferAttribute) as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    let count = 0;
    for (const [id, web] of this.hung) {
      const at = placeOf(web.wisp);
      if (!spun.has(id) && !this.close(web, battle, at, time)) this.hung.delete(id);
      else if (count < ROOM) {
        const { born, fold, prey } = web;
        const slant = slantOf(at);
        const open = prey ? 1 : spread(time - born - FLIGHT);
        matrix.compose(at, new THREE.Quaternion().setFromAxisAngle(up, -web.turn - slant), new THREE.Vector3(open, 1, open && 1));
        this.object.setMatrixAt(count, matrix);
        folds.setXY(count, fold[0] * Math.sign(Math.cos(slant)), fold[1]);
        const pull = prey ? prey.at.clone().applyMatrix4(matrix.clone().invert()) : at.set(0, 0, 0);
        const shut = !prey ? 0 : isCalm() ? 1 : THREE.MathUtils.smoothstep(time - prey.since, 0, CLOSING);
        pulls.setXYZW(count++, pull.x, pull.z, shut, prey?.freed === undefined ? 0 : (time - prey.freed) / TEARING);
      }
    }
    this.object.count = count;
    this.object.instanceMatrix.needsUpdate = pulls.needsUpdate = folds.needsUpdate = count > 0;
  }

  clear(): void {
    this.hung.clear();
    this.object.count = 0;
  }

  private close(web: Hung, { enemies, level, dragons }: Battle, at: THREE.Vector3, time: number): boolean {
    const spotOf = ({ progress, route }: Enemy): THREE.Vector3 => toWorld(enemyPosition(level, progress, route));
    const held = enemies.filter(({ id, stunTicks }) => stunTicks > 0 && (!web.prey || web.prey.id === id));
    if (!web.prey) {
      if (!dragons.some(({ id }) => id === web.wisp.dragon)) return false;
      const caught = held.find((enemy) => spotOf(enemy).distanceTo(at.clone().setY(0)) < CAUGHT);
      if (!caught) return false;
      web.prey = { id: caught.id, at: spotOf(caught), since: time };
    }
    if (held.length === 0) web.prey.freed ??= time;
    return web.prey.freed === undefined || time - web.prey.freed < TEARING;
  }
}
