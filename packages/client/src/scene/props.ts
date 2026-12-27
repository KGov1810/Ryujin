import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, seeded } from '../models/parts.ts';
import { FOLIAGE, leafTile, SOLID } from './materials.ts';

type Tint = (position: THREE.Vector3, normal: THREE.Vector3) => THREE.Color;

interface Look {
  color: string | Tint;
  glow?: number;
}

interface Placing {
  at?: [number, number, number];
  turn?: [number, number, number];
  scale?: [number, number, number];
}

const color = (value: THREE.ColorRepresentation): THREE.Color => new THREE.Color(value);
const shared = new Set<THREE.BufferGeometry>();

export const isShared = (geometry: THREE.BufferGeometry): boolean => shared.has(geometry);

export function markShared(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  shared.add(geometry);
  return geometry;
}

export class Sculpt {
  private readonly solids: THREE.BufferGeometry[] = [];
  private readonly foliage: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, look: Look, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1] }: Placing = {}): this {
    const part = source.index ? source : mergeVertices(source);
    part.applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), V(...scale)));
    const count = part.getAttribute('position').count;
    const position = part.getAttribute('position');
    const normal = part.getAttribute('normal');
    const colors = new Float32Array(count * 3);
    const flat = typeof look.color === 'string' ? color(look.color) : null;
    for (let i = 0; i < count; i++) {
      const paint = flat ?? (look.color as Tint)(new THREE.Vector3().fromBufferAttribute(position, i), new THREE.Vector3().fromBufferAttribute(normal, i));
      paint.toArray(colors, i * 3);
    }
    this.push(this.solids, part, colors, new Float32Array(count * 2), new Float32Array(count * 2).map((_, i) => (i % 2 ? 0 : (look.glow ?? 0))));
    return this;
  }

  leaves(center: THREE.Vector3, radius: THREE.Vector3, count: number, size: number, dark: string, light: string, tile: number, seed: number): this {
    const random = seeded(seed);
    const position: number[] = [];
    const normal: number[] = [];
    const colors: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const [left, right] = leafTile(tile);
    for (let i = 0; i < count; i++) {
      const up = 1 - ((i + 0.5) / count) * 1.35;
      const around = i * 2.399 + seed;
      const out = V(Math.cos(around) * Math.sqrt(1 - up * up), up, Math.sin(around) * Math.sqrt(1 - up * up));
      const facing = out.clone().add(V(random() - 0.5, random() * 0.5, random() - 0.5).multiplyScalar(0.7)).normalize();
      const across = V(0, 1, 0).cross(facing).normalize().applyAxisAngle(facing, random() * 6.28);
      const along = facing.clone().cross(across);
      const middle = center.clone().add(out.clone().multiply(radius));
      const width = size * (0.8 + random() * 0.45);
      const tone = 0.9 + random() * 0.2;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => {
        const point = middle.clone().addScaledVector(across, x! * width).addScaledVector(along, y! * width).addScaledVector(facing, x! * y! * width * 0.18);
        const outward = point.clone().sub(center).divide(radius).normalize();
        position.push(point.x, point.y, point.z);
        normal.push(outward.x, outward.y, outward.z);
        color(dark).lerp(color(light), THREE.MathUtils.smoothstep(outward.y, -0.5, 0.95)).multiplyScalar(tone).toArray(colors, colors.length);
        uv.push(x! < 0 ? left : right, y! < 0 ? 0.01 : 0.99);
      });
      const first = i * 4;
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    const part = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)).setIndex(index);
    this.push(this.foliage, part, new Float32Array(colors), new Float32Array(uv), new Float32Array(count * 8).map((_, i) => (i % 2 ? 1 : 0)));
    return this;
  }

  card(plane: THREE.PlaneGeometry, tile: number, dark: string, light: string): this {
    const [left, right] = leafTile(tile);
    const uv = plane.getAttribute('uv');
    const colors: number[] = [];
    for (let i = 0; i < uv.count; i++) {
      color(dark).lerp(color(light), uv.getY(i)).toArray(colors, i * 3);
      uv.setX(i, THREE.MathUtils.lerp(left, right, uv.getX(i)));
      plane.getAttribute('normal').setXYZ(i, 0, 1, 0);
    }
    this.push(this.foliage, plane, new Float32Array(colors), uv.array as Float32Array, new Float32Array(uv.count * 2));
    return this;
  }

  carve(carving: Carving): this {
    this.solids.push(carved(carving));
    return this;
  }

  build(): THREE.BufferGeometry {
    const parts = [...this.solids, ...this.foliage];
    const whole = mergeGeometries(parts);
    const cornersOf = (group: THREE.BufferGeometry[]): number => group.reduce((sum, part) => sum + part.getIndex()!.count, 0);
    const [solid, leafy] = [cornersOf(this.solids), cornersOf(this.foliage)];
    if (solid > 0) whole.addGroup(0, solid, SOLID);
    if (leafy > 0) whole.addGroup(solid, leafy, FOLIAGE);
    for (const part of parts) part.dispose();
    whole.computeBoundingSphere();
    shared.add(whole);
    return whole;
  }

  private push(group: THREE.BufferGeometry[], part: THREE.BufferGeometry, colors: Float32Array, uv: Float32Array, trait: Float32Array): void {
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    part.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    part.setAttribute('trait', new THREE.BufferAttribute(trait, 2));
    group.push(part);
  }
}

export interface Carving {
  span: number;
  place: string;
  normal: string;
  color: string;
  index: string;
}

const bytesOf = (text: string): ArrayBuffer => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)).buffer;

export function carved({ span, place, normal, color: tints, index }: Carving): THREE.BufferGeometry {
  const paint = new Uint8Array(bytesOf(tints));
  const count = paint.length / 4;
  const colors = new Float32Array(count * 3);
  const trait = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const [red, green, blue, glow] = paint.subarray(i * 4, i * 4 + 4);
    new THREE.Color().setRGB(red! / 255, green! / 255, blue! / 255, THREE.SRGBColorSpace).toArray(colors, i * 3);
    trait[i * 2] = glow! / 255;
  }
  const corners = new Uint16Array(bytesOf(index));
  const whole = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(bytesOf(place)), (value) => (value / 32767) * span), 3))
    .setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(bytesOf(normal)), (value) => value / 127), 3))
    .setAttribute('color', new THREE.BufferAttribute(colors, 3))
    .setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
    .setAttribute('trait', new THREE.BufferAttribute(trait, 2))
    .setIndex(new THREE.BufferAttribute(corners, 1));
  whole.addGroup(0, corners.length, SOLID);
  whole.computeBoundingSphere();
  return markShared(whole);
}

export function limb(points: [number, number, number, number][], sides = 7, rings = points.length * 2): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => V(x, y, z)));
  const { normals, binormals } = curve.computeFrenetFrames(rings);
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  for (let ring = 0; ring <= rings; ring++) {
    const along = (ring / rings) * (points.length - 1);
    const from = Math.min(Math.floor(along), points.length - 2);
    const radius = THREE.MathUtils.lerp(points[from]![3], points[from + 1]![3], along - from);
    const center = curve.getPoint(ring / rings);
    for (let side = 0; side < sides; side++) {
      const angle = (side / sides) * Math.PI * 2;
      const out = normals[ring]!.clone().multiplyScalar(Math.cos(angle)).addScaledVector(binormals[ring]!, Math.sin(angle));
      center.clone().addScaledVector(out, radius).toArray(position, position.length);
      out.toArray(normal, normal.length);
      if (ring === rings) continue;
      const a = ring * sides + side;
      const b = ring * sides + ((side + 1) % sides);
      index.push(a, b, b + sides, a, b + sides, a + sides);
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)).setIndex(index);
}

export function ball(radius: number, detail: number, rough = 0, seed = 1): THREE.BufferGeometry {
  const source = new THREE.IcosahedronGeometry(radius, detail);
  source.deleteAttribute('uv');
  source.deleteAttribute('normal');
  const whole = mergeVertices(source, 1e-4);
  const random = seeded(seed);
  const position = whole.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const swell = 1 + (random() - 0.5) * rough;
    position.setXYZ(i, position.getX(i) * swell, position.getY(i) * swell, position.getZ(i) * swell);
  }
  whole.computeVertexNormals();
  return whole;
}

export const fade = (dark: string, light: string, from: number, to: number): Tint => ({ y }) => color(dark).lerp(color(light), THREE.MathUtils.smoothstep(y, from, to));

export const mossy = (stone: string, moss: string, reach = 0.68): Tint => ({ x, y, z }, normal) =>
  color(stone)
    .multiplyScalar(0.62 + 0.4 * THREE.MathUtils.smoothstep(y, -0.1, 0.4))
    .lerp(color(moss), THREE.MathUtils.smoothstep(normal.y + Math.sin(x * 9 + z * 7) * 0.16, reach, reach + 0.25));

interface TreeColors {
  bark: string;
  dark: string;
  light: string;
}

type Clump = [x: number, y: number, z: number, radius: number];

export function crown(tree: Sculpt, clumps: Clump[], { dark, light }: { dark: string; light: string }, cards: number, tile: number, seed: number): Sculpt {
  const core = color(dark).lerp(color(light), 0.25);
  clumps.forEach(([x, y, z, radius], i) => {
    tree.add(ball(radius * 0.86, 0), { color: () => core.clone() }, { at: [x, y, z], scale: [1, 0.8, 1] });
    tree.leaves(V(x, y, z), V(radius, radius * 0.82, radius), cards, radius * 0.66, dark, light, tile, seed + i * 7);
  });
  return tree;
}

export function flowerTree(colors: TreeColors): THREE.BufferGeometry {
  const bark = { color: fade('#2b1d1b', colors.bark, 0, 0.6) };
  const tree = new Sculpt()
    .add(limb([[0, -0.1, 0, 0.13], [0.05, 0.3, 0, 0.085], [-0.03, 0.65, 0.03, 0.07], [-0.2, 1, 0, 0.04]], 5, 3), bark)
    .add(limb([[0, 0.5, 0, 0.06], [0.2, 0.75, 0.05, 0.045], [0.4, 0.95, 0, 0.03]], 4, 2), bark);
  return crown(tree, [[-0.02, 1.3, -0.06, 0.4], [0.4, 1.05, 0.08, 0.32], [-0.4, 1.08, 0.02, 0.33], [0.05, 0.98, 0.36, 0.3], [0.08, 1.05, -0.38, 0.28]], colors, 12, 0, 5).build();
}

export function broadleaf(colors: TreeColors): THREE.BufferGeometry {
  const tree = new Sculpt().add(limb([[0, -0.1, 0, 0.13], [0.02, 0.4, 0, 0.09], [0, 0.9, 0, 0.06]], 6, 3), { color: fade('#2b1d1b', colors.bark, 0, 0.6) });
  return crown(tree, [[0, 1.3, 0, 0.46], [0.36, 0.95, 0.14, 0.36], [-0.34, 1, 0.14, 0.36], [0, 0.95, -0.36, 0.34]], colors, 12, 0, 31).build();
}

export function conifer({ bark, dark, light }: TreeColors): THREE.BufferGeometry {
  const tree = new Sculpt().add(limb([[0, -0.1, 0, 0.11], [0, 0.5, 0, 0.08], [0, 1.2, 0, 0.04]], 6, 2), { color: bark });
  const tiers: [number, number][] = [[0.42, 0.62], [0.82, 0.5], [1.2, 0.37], [1.55, 0.24]];
  tiers.forEach(([y, radius], tier) => {
    tree.add(new THREE.ConeGeometry(radius * 0.86, radius * 1.05, 8, 1, true), { color: fade(dark, light, y, y + radius * 1.6) }, { at: [0, y + radius * 0.4, 0], turn: [0, tier, 0] });
    tree.leaves(V(0, y, 0), V(radius * 0.72, radius * 0.5, radius * 0.72), 13 - tier * 2, radius * 0.52, dark, light, 1, 11 + tier * 5);
  });
  return tree.build();
}

export function shrub({ dark, light }: { dark: string; light: string }, seed: number): THREE.BufferGeometry {
  return crown(new Sculpt(), [[0, 0.2, 0, 0.34], [0.32, 0.14, 0.1, 0.24], [-0.26, 0.13, 0.16, 0.25]], { dark, light }, 10, 0, seed).build();
}

export function tuft({ dark, light }: { dark: string; light: string }): THREE.BufferGeometry {
  const blades = new Sculpt();
  for (const turn of [-0.4, 0.45]) {
    const card = new THREE.PlaneGeometry(0.44, 0.34);
    card.translate(0, 0.13, 0).rotateX(-0.45).rotateY(turn);
    blades.card(card, 2, dark, light);
  }
  return blades.build();
}

interface RockColors {
  stone: string;
  moss: string;
}

export function boulder({ stone, moss }: RockColors): THREE.BufferGeometry {
  const look = { color: mossy(stone, moss) };
  return new Sculpt()
    .add(ball(0.46, 2, 0.32, 4), look, { at: [0, 0.16, 0], scale: [1, 0.86, 0.9] })
    .add(ball(0.27, 1, 0.3, 9), look, { at: [0.42, 0.07, 0.2], scale: [1, 0.8, 1.1] })
    .add(ball(0.18, 1, 0.24, 12), look, { at: [-0.38, 0.04, 0.26] })
    .build();
}

export function flatRock({ stone, moss }: RockColors): THREE.BufferGeometry {
  return new Sculpt().add(ball(0.4, 1, 0.34, 21), { color: mossy(stone, moss, 0.7) }, { at: [0, 0.05, 0], scale: [1.1, 0.55, 0.85] }).build();
}
