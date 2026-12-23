import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, sideOf, toss } from './ground.ts';
import type { Spell } from './spell.ts';

const CHROME = '#86aea8';
const BEADS = ['#9cc4be', '#7fa6a1', '#b9d9d3'];
const MINT = '#b5ffe6';

const FLIGHT = 0.18;
const HEAD_WAIT = 0.03;
const HEADS = [0, -0.7, 0.7];
const GATHER = 0.24;

const SIZE = 0.84;
const POOL = { wide: 6, deep: 2.7, back: -0.3, start: 0.08, end: 2.45 };
// bearings of the four fingers of metal that close over the dragon
const FINGERS = [0.25, 2.9, 3.75, 5.65];
const FINGER = { away: 0.82, tall: 1.9, wide: 0.42, lean: -0.62 };

const BRISTLING = 0.38;
const SETTLING = 1.9;
const LASTING = 0.72;
const TOP_PACE = 3.4;
const CROWNS = [{ count: 11, away: 0.62, tall: 0.34, wide: 0.21 }, { count: 15, away: 0.8, tall: 0.62, wide: 0.27 }, { count: 17, away: 0.97, tall: 0.95, wide: 0.31 }];
const PROFILE = [[1, 0], [0.68, 0.06], [0.42, 0.18], [0.23, 0.4], [0.1, 0.7], [0.015, 1]] as const;

export const SPIKES = CROWNS.reduce((sum, { count }) => sum + count, FINGERS.length);
const MIRROR = 64;

export interface Spike {
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  size: THREE.Vector3;
}

const { smoothstep } = THREE.MathUtils;
const up = new THREE.Vector3(0, 1, 0);

/** How many times the metal has beaten: faster and faster, then steady. */
function beatsAt(age: number): number {
  const time = Math.max(0, age - 0.5);
  const quick = Math.min(time, (TOP_PACE - 2) / 1.2);
  return 2 * quick + 0.6 * quick * quick + TOP_PACE * (time - quick);
}

function pulse(beats: number): number {
  const share = THREE.MathUtils.euclideanModulo(beats, 1);
  return Math.exp(-(((share - 0.12) / 0.07) ** 2)) + 0.65 * Math.exp(-(((share - 0.34) / 0.08) ** 2));
}

/** What the metal mirrors: dark ground, a bright horizon, a pale sky with a softbox. */
export function chromeMaterial(): THREE.MeshMatcapMaterial {
  const bands = [[0, '#16302f'], [0.24, '#35595a'], [0.33, '#a4c8c2'], [0.4, '#f4fffc'], [0.47, '#4d6d6e'], [0.56, '#8fb3ae'], [0.68, '#e6fbf6'], [1, '#ffffff']] as const;
  const colors = bands.map(([, color]) => new THREE.Color(color).convertLinearToSRGB());
  const pixels = Array.from({ length: MIRROR * MIRROR }, (_, i) => {
    const height = THREE.MathUtils.clamp(0.5 + ((Math.trunc(i / MIRROR) + 0.5) / MIRROR - 0.5) * 0.85 - ((i % MIRROR) / MIRROR - 0.5) * 0.45, 0, 0.999);
    const band = bands.findLastIndex(([start]) => start <= height);
    const [start, end] = [bands[band]![0], bands[band + 1]![0]];
    const { r, g, b } = colors[band]!.clone().lerp(colors[band + 1]!, (height - start) / (end - start));
    return [r, g, b, 1].map((part) => Math.round(part * 255));
  });
  const matcap = new THREE.DataTexture(new Uint8Array(pixels.flat()), MIRROR, MIRROR);
  Object.assign(matcap, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  return new THREE.MeshMatcapMaterial({ matcap });
}

export const spikeShape = (): THREE.BufferGeometry => new THREE.LatheGeometry(PROFILE.map(([away, high]) => new THREE.Vector2(away, high)), 9);

/** The metal that bristles around the dragon: tall for the power, then a low crown as long as his fury. */
export function spikesAt(age: number, left: number): Spike[] {
  const ending = smoothstep(left, 0, 0.5);
  const settled = smoothstep(age, SETTLING, SETTLING + 0.5);
  const reach = SIZE * THREE.MathUtils.lerp(1, LASTING, settled);
  const spike = (angle: number, away: number, height: number, width: number, lean: number): Spike => ({
    at: new THREE.Vector3(Math.cos(angle) * away * 2.3 * reach, 0, Math.sin(angle) * away * 1.62 * reach + POOL.back * (1 - settled)),
    turn: new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(Math.cos(angle) * lean, 1, Math.sin(angle) * lean).normalize()),
    size: new THREE.Vector3(width, height, width),
  });
  const fingers = FINGERS.flatMap((angle, i) => {
    const grown = smoothstep(age, 0.42 + i * 0.05, 0.74 + i * 0.05) * (1 - smoothstep(age, 0.92 + i * 0.05, 1.25 + i * 0.05));
    return grown > 0 ? [spike(angle, FINGER.away, FINGER.tall * grown, FINGER.wide * Math.sqrt(grown), FINGER.lean * grown)] : [];
  });
  const crowns = CROWNS.flatMap(({ count, away, tall, wide }, crown) => {
    const born = smoothstep(age, BRISTLING + crown * 0.07, BRISTLING + 0.16 + crown * 0.07) * ending * (crown === 0 ? 1 - settled : 1);
    if (born <= 0) return [];
    const beat = isCalm() ? 0.3 : pulse(beatsAt(age) - crown * 0.09);
    return Array.from({ length: count }, (_, i) => {
      const luck = Math.sin(i * 12.9 + crown * 4);
      const angle = ((i + 0.5 * (crown % 2) + luck * 0.12) / count) * FULL_TURN;
      const height = tall * (1 + 0.2 * luck) * (1 - 0.35 * Math.max(0, Math.sin(angle))) * (0.62 + 0.6 * beat) * born * reach;
      const width = wide * reach * Math.min(1, height * 4 + 0.2) * born;
      return spike(angle, away, height, width, 0.31 + crown * 0.13);
    });
  });
  return [...crowns, ...fingers];
}

function bead(effects: Effects, at: THREE.Vector3, velocity: THREE.Vector3, size: number, span: number): void {
  effects.sparks.emit({ look: 'drop', at, velocity, color: pick(BEADS), size, span, gravity: 9 });
}

function shatter(effects: Effects, target: THREE.Vector3, turn: number): void {
  const foot = footOf(target);
  for (let i = 0; i < 7; i++) {
    const angle = turn + (i / 7) * FULL_TURN;
    effects.crystals.sprout('iron', foot.clone().add(around(angle, 0.08, 0.25)), foot.clone().add(around(angle, i % 2 ? 0.62 : 0.46, i % 2 ? 0.7 : 0.56)), 0.08, 0.2);
  }
  effects.several(7, (share) => bead(effects, target, around(turn + share * FULL_TURN + spread(0.2), between(1.3, 2.6), between(0.8, 2.4)), between(0.12, 0.2), 0.5));
  const home = foot.clone().add(new THREE.Vector3(0.2, 0, 0.5));
  effects.later(GATHER, () => {
    effects.several(3, (share) => bead(effects, home.clone().add(around(turn + share * FULL_TURN, 0.8, 0.1)), around(turn + share * FULL_TURN, -3, 0.9), 0.13, 0.24));
    effects.streams.run('mercury', [home], { width: 0.6, span: 0.62, grow: 0.12, fade: 0.2, ragged: 0.15 });
  });
}

/** Each beat throws drops of metal off the pool and a mint breath off the dragon. */
function heave(effects: Effects, center: THREE.Vector3): void {
  effects.several(9, (share) => {
    const angle = (share + spread(0.05)) * FULL_TURN;
    bead(effects, center.clone().add(around(angle, 1.5, 0.3)), around(angle, between(0.7, 1.5), between(1.8, 3.2)), between(0.08, 0.14), 0.5);
  });
  effects.several(6, (share) => effects.sparks.emit({ look: 'smoke', at: center.clone().add(around(share * FULL_TURN, 0.6, between(0.9, 1.9))), velocity: around(share * FULL_TURN, 1, 0.7), color: MINT, size: between(0.35, 0.5), span: 0.4 }));
}

export const suigin: Spell = {
  attack: (effects, { from, points }) => {
    const side = sideOf(from, points[0]);
    points.forEach((point, i) => effects.later(i * HEAD_WAIT, () => {
      const mouth = from.clone().addScaledVector(side, HEADS[i % HEADS.length]!);
      for (const [size, lag] of [[0.27, 0], [0.13, 0.22], [0.09, 0.36]] as const) toss(effects, CHROME, size, mouth.clone().lerp(point, 0.15 - lag), point, FLIGHT);
      effects.ribbons.trail('mercury', mouth, point, 0.05, i * 2, FLIGHT * 1.5);
      effects.later(FLIGHT, () => shatter(effects, point, i * 0.4));
    }));
  },
  power: (effects, { center }) => {
    const home = footOf(center).add(new THREE.Vector3(0, 0, POOL.back));
    const half = new THREE.Vector3((POOL.wide * SIZE) / 2, 0, 0);
    effects.later(POOL.start, () => effects.streams.run('mercury', [home.clone().sub(half), home.clone().add(half)], { width: POOL.deep * 1.2 * SIZE, span: POOL.end - POOL.start, grow: 0.01, fade: 0.02, ragged: 0.4 }));
    effects.several(12, (share) => bead(effects, home.clone().setY(0.2), around(share * FULL_TURN, between(2, 3.4), between(1.4, 2.6)), between(0.1, 0.17), 0.5));
    for (const beat of [0.98, 1.36, 1.67, 1.95]) effects.later(beat, () => heave(effects, footOf(center)));
  },
};
