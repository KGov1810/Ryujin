import * as THREE from 'three';
import { seeded, V } from '../models/parts.ts';
import { smooth } from './ground.ts';
import { ball, fade, limb, Sculpt } from './props.ts';

type Spot = [number, number, number];
type Shades = readonly [dark: string, light: string];
type Twig = [number, number, number, number];

const SPIKES = 1;
const ARMS = 5;
const RIBS = 8;
const SUN = V(0.66, 0.74, -0.12);

const between = (dark: string, light: string, share: number): THREE.Color => new THREE.Color(dark).lerp(new THREE.Color(light), THREE.MathUtils.clamp(share, 0, 1));

const wet = (stone: string, shine: string) => ({ y }: THREE.Vector3, normal: THREE.Vector3): THREE.Color =>
  between(stone, shine, 0.75 * smooth(0.62, 0.98, normal.dot(SUN)) + 0.1 * smooth(0, 0.4, y)).multiplyScalar(0.55 + 0.5 * smooth(-0.1, 0.26, y));

export function staghorn([dark, light]: Shades): THREE.BufferGeometry {
  const coral = new Sculpt();
  const look = { color: fade(dark, light, 0.1, 1.05), glow: 0.4 };
  const branches = 6;
  for (let i = 0; i < branches; i++) {
    const turn = (i / branches) * Math.PI * 2 + (i % 2) * 0.35;
    const [x, z] = [Math.sin(turn), Math.cos(turn)];
    const [out, tall] = [0.34 + (i % 3) * 0.1, 0.8 + ((i * 2) % 3) * 0.17];
    const fork: Twig = [x * out * 0.72, tall * 0.46, z * out * 0.72, 0.115];
    coral.add(limb([[x * 0.06, -0.08, z * 0.06, 0.13], fork, [x * out, tall * 0.86, z * out, 0.105], [x * out * 1.04, tall, z * out * 1.04, 0.015]], 4, 4), look);
    const aside = i % 2 ? 0.8 : -0.8;
    const [sx, sz] = [Math.sin(turn + aside), Math.cos(turn + aside)];
    coral.add(limb([fork, [fork[0] + sx * 0.26, tall * 0.7, fork[2] + sz * 0.26, 0.095], [fork[0] + sx * 0.3, tall * 0.86, fork[2] + sz * 0.3, 0.012]], 4, 2), look);
  }
  return coral.build();
}

const SIDES = 10;

function table(coral: Sculpt, [x, y, z]: Spot, radius: number, [dark, light]: Shades, rim: string, seed: number): void {
  const random = seeded(seed);
  const swell = Array.from({ length: SIDES }, () => 0.88 + random() * 0.24);
  const position: number[] = [0, 0, 0, 0, -radius * 0.42, 0];
  const index: number[] = [];
  for (const [reach, up] of [[0.7, 0.05], [1, 0.02]] as const) {
    for (let i = 0; i < SIDES; i++) {
      const turn = (i / SIDES) * Math.PI * 2;
      const out = radius * reach * swell[i]!;
      position.push(Math.sin(turn) * out, up * radius, Math.cos(turn) * out);
    }
  }
  for (let i = 0; i < SIDES; i++) {
    const next = (i + 1) % SIDES;
    const [a, b, c, d] = [2 + i, 2 + next, 2 + SIDES + i, 2 + SIDES + next];
    index.push(0, a, b, a, c, d, a, d, b, 1, d, c);
  }
  const plate = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setIndex(index);
  plate.computeVertexNormals();
  coral.add(plate, {
    glow: 0.25,
    color: (at) => {
      const away = Math.hypot(at.x - x, at.z - z) / radius;
      if (at.y < y - radius * 0.2) return new THREE.Color(dark).multiplyScalar(0.7);
      return away < 0.5 ? new THREE.Color(dark) : between(light, rim, smooth(0.72, 0.9, away));
    },
  }, { at: [x, y, z], turn: [0.09 * (seed % 2 ? 1 : -1), 0, 0.07] });
}

export function tables(shades: Shades, rim: string): THREE.BufferGeometry {
  const coral = new Sculpt().add(limb([[0, -0.08, 0, 0.15], [0.06, 0.4, 0, 0.08], [-0.04, 0.86, -0.04, 0.05]], 4, 2), { color: fade('#7c2f2a', shades[0], 0, 0.6) });
  table(coral, [0.12, 0.36, 0.1], 0.58, shades, rim, 3);
  table(coral, [-0.2, 0.66, -0.06], 0.44, shades, rim, 6);
  table(coral, [0.08, 0.95, -0.1], 0.31, shades, rim, 9);
  return coral.build();
}

function lace(coral: Sculpt, [x, y, z]: Spot, size: number, turn: number, lean: number, [dark, light]: Shades): void {
  for (const back of [0, Math.PI]) {
    const web = new THREE.PlaneGeometry(size * 2, size);
    const uv = web.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.5 + uv.getY(i) * 0.5);
    coral.card(web.translate(0, size / 2, 0.02).rotateY(back).rotateX(lean).rotateY(turn).translate(x, y, z), SPIKES, dark, light);
  }
}

export function seaFans([dark, light]: Shades, heart: string): THREE.BufferGeometry {
  const coral = new Sculpt().add(ball(0.2, 0, 0.2, 7), { color: wet('#8d7f9c', '#e9dcf4') }, { at: [0, 0.02, 0], scale: [1.3, 0.7, 1] });
  const fans: [Spot, number, number, number][] = [[[-0.06, 0.02, 0.02], 1.18, 0.2, -0.72], [[0.26, 0.02, 0.2], 0.74, -0.5, -0.95]];
  for (const [at, size, turn, lean] of fans) {
    lace(coral, at, size, turn, lean, [heart, light]);
    const web = valve(size * 0.72, 0.03);
    const veined = ({ x, y, z }: THREE.Vector3): THREE.Color => between(heart, light, smooth(0.2, 0.95, Math.hypot(x - at[0], y - at[1], z - at[2]) / size));
    web.rotateX(lean).rotateY(turn);
    coral.add(inside(web), { color: dark }, { at }).add(web, { color: veined, glow: 0.3 }, { at });
  }
  return coral.build();
}

export function sponges([dark, light]: Shades, mouth: string): THREE.BufferGeometry {
  const g = new Sculpt();
  const tubes: [number, number, number, number, number][] = [[0, 0, 0.72, 0.15, 0], [0.24, 0.12, 0.5, 0.13, -0.24], [-0.24, 0.1, 0.56, 0.13, 0.22], [0.04, 0.27, 0.34, 0.12, 0.04]];
  for (const [x, z, tall, radius, lean] of tubes) {
    g.add(new THREE.CylinderGeometry(radius, radius * 0.72, tall, 7, 1, true), { color: fade(dark, light, 0, tall) }, { at: [x - lean * tall * 0.4, tall / 2 - 0.04, z], turn: [0.1, 0, lean] });
    g.add(new THREE.CircleGeometry(radius * 0.98, 7), { color: ({ x: px, z: pz }) => between(mouth, light, smooth(0.3, 1.1, Math.hypot(px - x + lean * tall * 0.86, pz - z - 0.03) / radius)) }, { at: [x - lean * tall * 0.86, tall - 0.05, z + 0.03], turn: [-Math.PI / 2 + 0.1, 0, lean] });
  }
  return g.build();
}

function valve(length: number, bulge: number): THREE.BufferGeometry {
  const position: number[] = [0, 0, 0];
  const index: number[] = [];
  for (const [ring, reach] of [0.55, 1].entries()) {
    for (let i = 0; i <= RIBS; i++) {
      const turn = (i / RIBS - 0.5) * 2.5;
      const ridge = i % 2 ? 1 : -1;
      const out = reach * length * (1 + (ring === 1 ? ridge * 0.05 : 0));
      position.push(Math.sin(turn) * out, Math.cos(turn) * out + length * 0.12, (ring === 0 ? bulge : bulge * 0.35) + ridge * length * 0.05 * reach);
      if (i === RIBS) continue;
      const at = 1 + ring * (RIBS + 1) + i;
      if (ring === 0) index.push(0, at + 1, at);
      else index.push(at - RIBS - 1, at - RIBS, at + 1, at - RIBS - 1, at + 1, at);
    }
  }
  const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

function inside(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const turned = shape.clone();
  const index = [...turned.getIndex()!.array];
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
  turned.setIndex(index).computeVertexNormals();
  return turned;
}

function shell(g: Sculpt, at: Spot, turn: Spot, length: number, bulge: number, [dark, light]: Shades, lining: string): Sculpt {
  const banded = ({ x, y, z }: THREE.Vector3): THREE.Color => {
    const away = Math.hypot(x - at[0], y - at[1], z - at[2]) / length;
    return between(dark, light, smooth(0, 0.5, away) - 0.45 * smooth(0.5, 0.62, away) + 0.45 * smooth(0.7, 1.05, away));
  };
  const outer = valve(length, bulge);
  return g.add(inside(outer), { color: lining }, { at, turn }).add(outer, { color: banded }, { at, turn });
}

export function giantClam(outside: Shades, mantle: string, pearl: string): THREE.BufferGeometry {
  const g = new Sculpt();
  shell(g, [0, 0.02, -0.2], [0.42, Math.PI, 0], 0.62, 0.16, outside, mantle);
  shell(g, [0, 0.06, -0.22], [Math.PI / 2 - 0.12, 0, 0], 0.6, -0.12, outside, mantle);
  return g.add(new THREE.IcosahedronGeometry(0.15, 0), { color: ({ y }) => between(pearl, '#ffffff', smooth(0.14, 0.32, y)), glow: 0.35 }, { at: [0, 0.2, 0.06] }).build();
}

export function starfish(g: Sculpt, [x, y, z]: Spot, size: number, turn: number, [dark, light]: Shades): Sculpt {
  const position: number[] = [0, size * 0.24, 0];
  const index: number[] = [];
  for (let i = 0; i < ARMS * 2; i++) {
    const angle = (i / (ARMS * 2)) * Math.PI * 2;
    const reach = i % 2 ? size * 0.4 : size;
    position.push(Math.sin(angle) * reach, i % 2 ? size * 0.06 : 0, Math.cos(angle) * reach);
    index.push(0, i + 1, ((i + 1) % (ARMS * 2)) + 1);
  }
  const star = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setIndex(index);
  star.computeVertexNormals();
  return g.add(star, { color: (at) => between(light, dark, smooth(0.1, 0.9, Math.hypot(at.x - x, at.z - z) / size)) }, { at: [x, y, z], turn: [0, turn, 0] });
}

export function wetRocks(stone: string, shine: string, stars: readonly Shades[]): THREE.BufferGeometry {
  const look = { color: wet(stone, shine) };
  const g = new Sculpt()
    .add(ball(0.46, 1, 0.12, 4), look, { at: [0, 0.14, 0], scale: [1.05, 0.8, 0.92] })
    .add(ball(0.28, 1, 0.12, 9), look, { at: [0.42, 0.06, 0.2], scale: [1.05, 0.74, 1.1] });
  starfish(g, [-0.12, 0.42, 0.26], 0.17, 0.5, stars[0]!);
  starfish(g, [0.46, 0.23, 0.34], 0.12, 1.2, stars[1]!);
  return g.build();
}

export function pebble(stone: string, shine: string): THREE.BufferGeometry {
  return new Sculpt().add(ball(0.4, 1, 0.12, 21), { color: wet(stone, shine) }, { at: [0, 0.05, 0], scale: [1.1, 0.6, 0.88] }).build();
}

export function scallop(outside: Shades, lining: string): THREE.BufferGeometry {
  return shell(new Sculpt(), [0, -0.04, 0], [-0.62, 0, 0.12], 0.72, 0.22, outside, lining).build();
}

export function strandedStar(shades: Shades): THREE.BufferGeometry {
  return starfish(new Sculpt(), [0, 0.02, 0], 0.2, 0.3, shades).build();
}

export function seaweed(dark: string, light: string): THREE.BufferGeometry {
  return new Sculpt()
    .card(new THREE.PlaneGeometry(0.44, 0.42).translate(0, 0.17, 0).rotateX(-0.45).rotateY(-0.4), 2, dark, light)
    .card(new THREE.PlaneGeometry(0.36, 0.34).translate(0.05, 0.13, 0).rotateX(-0.45).rotateY(0.5), 2, dark, light)
    .build();
}

export function shoalOfCorals(heads: readonly Shades[], foam: string): THREE.BufferGeometry {
  const g = new Sculpt();
  const domes: [number, number, number][] = [[-0.16, 0.06, 0.24], [0.2, 0.16, 0.17], [0.1, -0.2, 0.14]];
  domes.forEach(([x, z, radius], i) => {
    const [dark, light] = heads[i % heads.length]!;
    g.add(new THREE.RingGeometry(radius * 0.92, radius * 1.34, 10), { color: foam }, { at: [x, 0.02, z], turn: [-Math.PI / 2, 0, i] });
    g.add(new THREE.SphereGeometry(radius, 7, 2, 0, Math.PI * 2, 0, Math.PI / 2), { color: ({ y }) => between(dark, light, y / (radius * 0.7)) }, { at: [x, -0.01, z], scale: [1, 0.7, 1] });
  });
  return g.build();
}
