import type { Rarity } from '@ryujin/sim';
import type { Point } from './hatch-pieces.ts';
import { lightsOf } from './summon-texts.ts';

export interface Hatch {
  colour: Rarity | null;
  before: Rarity | null;
  blend: number;
  cracks: readonly number[];
  tilt: number;
  swell: number;
  glow: number;
  strain: number;
  hush: number;
  lanterns: number;
  near: number;
  isSealed: boolean;
  seal: number;
  burst: number;
  head: number;
}

export interface Shard {
  at: Point;
  turn: number;
  fade: number;
}

export interface Joint {
  at: Point;
  up: Point;
  isOut: boolean;
}

interface Dance {
  size: number;
  turns: number;
  reach: number;
  height: number;
  ring: number;
  isClose: boolean;
}

interface Path {
  points: Point[];
  ups: Point[];
  lengths: number[];
}

export const waits: Readonly<Record<Rarity, number>> = { common: 4000, uncommon: 5000, rare: 6000, epic: 7500, legendary: 9000 };
export const flights: Readonly<Record<Rarity, number>> = { common: 1350, uncommon: 1350, rare: 1600, epic: 1900, legendary: 2250 };
export const gatherings: Readonly<Record<Rarity, number>> = { common: 950, uncommon: 950, rare: 500, epic: 500, legendary: 1050 };

export const CORE: Point = [0, 0, 1.15];
export const MEDAL: Point = [0, -0.6, 1.62];
export const EYE: Point = [0, -11, 2.05];
export const JOINTS = 72;

const CLIMAX = 2000;
const CRACKS = 5;
const ADVANCE = 0.08;
const SETTLE = 60;
const LEGENDARY_DIM = 1500;
const DRAGON_SHAPE = 480 / 2400;

const calm: Dance = { size: 4.4, turns: 1.2, reach: 1.05, height: 2.1, ring: 0.74, isClose: false };
const dances: Readonly<Record<Rarity, Dance>> = {
  common: calm,
  uncommon: calm,
  rare: { ...calm, turns: 2.2 },
  epic: { size: 5.2, turns: 2.2, reach: 1.15, height: 2.3, ring: 0.82, isClose: false },
  legendary: { size: 6, turns: 1.9, reach: 1.25, height: 2.7, ring: 0.92, isClose: true },
};

export const clamp = (value: number): number => Math.min(1, Math.max(0, value));
export const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
export const easeOut = (share: number): number => 1 - (1 - clamp(share)) ** 3;

export function smooth(from: number, to: number, value: number): number {
  const share = clamp((value - from) / (to - from));
  return share * share * (3 - 2 * share);
}

export function luckOf(seed: number): number {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
}

const blendPoints = (from: Point, to: Point, share: number): Point => [mix(from[0], to[0], share), mix(from[1], to[1], share), mix(from[2], to[2], share)];
const away = (to: Point, from: Point): Point => [to[0] - from[0], to[1] - from[1], to[2] - from[2]];

function unit(point: Point): Point {
  const length = Math.hypot(...point) || 1;
  return [point[0] / length, point[1] / length, point[2] / length];
}

export const knocksOf = (rarity: Rarity): number[] => lightsOf(rarity).map((colour) => waits[colour] - CLIMAX);

export function hatchAt(time: number, rarity: Rarity): Hatch {
  const colours = lightsOf(rarity);
  const knocks = knocksOf(rarity);
  const burst = time - waits[rarity];
  const seal = burst + gatherings[rarity];
  const last = gatherings[rarity] * 0.45;
  const isWaiting = burst < 0;
  const heard = knocks.filter((knock) => knock <= time);
  const since = heard.length > 0 ? time - heard.at(-1)! : 0;
  const strain = smooth(-gatherings[rarity], -last, burst);
  const hush = isWaiting ? smooth(-last, -last * 0.6, burst) : 0;
  const thump = heard.reduce((sum, knock) => sum + Math.exp((knock - time) / 200), 0);
  const lit = heard.reduce((sum, knock) => sum + smooth(0, 220, time - knock), 0);
  const knocked = heard.reduce((sum, knock, step) => sum + (3.4 + step) * Math.exp((knock - time) / 260) * Math.sin((time - knock) / 62), 0);
  const waiting = (clamp(lit) * (0.26 + 0.12 * lit) * (1 + 0.12 * Math.sin(time / 210)) + clamp(lit) * thump * 0.35 + strain * 0.5) * (1 - 0.82 * hush);
  const flight = clamp((burst - SETTLE) / (flights[rarity] - SETTLE));
  const isLegendary = rarity === 'legendary';
  const isDim = isLegendary || rarity === 'epic';
  const dimming = smooth(isLegendary ? -LEGENDARY_DIM : -gatherings[rarity], -last, burst);
  const depth = isLegendary ? 0.85 : 0.6;
  return {
    colour: colours[heard.length - 1] ?? null,
    before: colours[heard.length - 2] ?? null,
    blend: heard.length > 0 ? smooth(0, 260, since) : 0,
    cracks: Array.from({ length: CRACKS }, (_, step) => {
      const knock = knocks[step];
      return knock === undefined ? smooth(0, 170, seal - (step - knocks.length) * 100) : smooth(0, 190, time - knock);
    }),
    tilt: isWaiting ? knocked + strain * (1 - hush) * 1.3 * Math.sin(time / 17) : 0,
    swell: isWaiting ? 1 + 0.012 * Math.sin(time / 330) + 0.03 * thump + 0.06 * strain - 0.1 * hush : 1,
    glow: isWaiting ? waiting : (0.35 + 0.16 * colours.length) * (0.55 + 1.3 * Math.exp(-burst / 330)),
    strain,
    hush,
    lanterns: isDim ? 1 - depth * dimming * (1 - 0.7 * smooth(flights[rarity], flights[rarity] + 900, burst)) : 1 - 0.35 * hush,
    near: 1 + ADVANCE * smooth(0, gatherings[rarity] - SETTLE, seal),
    isSealed: seal < 0,
    seal,
    burst,
    head: 0.35 * flight + 0.65 * smooth(0, 1, flight),
  };
}

export function shardAt(from: Point, index: number, burst: number, rarity: Rarity): Shard {
  const seconds = burst / 1000;
  const luck = (salt: number): number => luckOf(index * 9.3 + salt);
  const [x, y, z] = unit(away(from, CORE));
  const isNear = from[1] < -0.45 && index % 3 === 0;
  const speed = (rarity === 'legendary' ? 4.6 : 3.6) * (0.75 + 0.6 * luck(1));
  const gone = (1 - Math.exp(-seconds * 2.6)) / 2.6;
  const flown: Point = [from[0] + x * speed * gone, from[1] + y * speed * gone, from[2] + (z * speed * 0.9 + 2.1) * gone - 3.6 * seconds * seconds];
  const beside: Point = [EYE[0] + (x || 0.1) * 1.6, EYE[1] - 0.6, EYE[2] + (z + 0.2) * 1.4 - 0.3];
  return {
    at: isNear ? blendPoints(from, beside, 1 - Math.exp(-seconds * 2.1)) : flown,
    turn: (2.5 + 4 * luck(5)) * (luck(6) > 0.5 ? 1 : -1) * (seconds + 0.12 * (1 - Math.exp(-seconds * 9))),
    fade: 1 - (isNear ? smooth(520, 700, burst) : smooth(900, 1150, burst)),
  };
}

function drawPath({ turns, reach, height, ring, isClose }: Dance): Path {
  const points: Point[] = [];
  const ups: Point[] = [];
  const push = (point: Point, up: Point): void => {
    points.push(point);
    ups.push(unit(up));
  };
  const start = -0.6;
  const end = start + turns * 2 * Math.PI;
  for (let step = 0; step <= 160; step++) {
    const share = step / 160;
    const angle = mix(start, end, share);
    const radius = mix(0.1, reach, Math.sin((Math.min(1, share * 1.5) * Math.PI) / 2));
    push([Math.sin(angle) * radius, -Math.cos(angle) * radius * 1.1 - 0.2, 0.75 + height * share ** 0.9], [Math.sin(angle) * 0.35, 0, 1]);
  }
  const side = Math.cos(end) >= 0 ? 1 : -1;
  const around = (angle: number): Point => [MEDAL[0] + Math.sin(angle) * ring, MEDAL[1], MEDAL[2] + Math.cos(angle) * ring];
  const top = points.at(-1)!;
  const swoop: Point[] = isClose ? [[top[0] + side, -2.6, 3.1], [side * 0.7, -5.2, 2.5], [-side * 0.7, -4.6, 1.7]] : [[top[0] + side * 0.75, -1, 2.75]];
  const stops: Point[] = [points.at(-9)!, top, ...swoop, around(-side * 0.9), around(-side * 0.5)];
  for (let stop = 1; stop < stops.length - 2; stop++) {
    const [a, b, c, d] = stops.slice(stop - 1, stop + 3) as [Point, Point, Point, Point];
    for (let step = 1; step <= 40; step++) {
      const share = step / 40;
      const curve = (axis: 0 | 1 | 2): number => (2 * b[axis] + (c[axis] - a[axis]) * share + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * share ** 2 + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * share ** 3) / 2;
      push([curve(0), curve(1), curve(2)], [0, 0, 1]);
    }
  }
  for (let step = 1; step <= 150; step++) {
    const point = around(side * (-0.9 + (step / 150) * 2 * Math.PI * 1.35));
    push(point, [point[0] - MEDAL[0], 0, point[2] - MEDAL[2]]);
  }
  const lengths = [0];
  for (let index = 1; index < points.length; index++) lengths.push(lengths[index - 1]! + Math.hypot(...away(points[index]!, points[index - 1]!)));
  return { points, ups, lengths };
}

const paths = new Map<Dance, Path>();

function pathOf(dance: Dance): Path {
  const path = paths.get(dance) ?? drawPath(dance);
  paths.set(dance, path);
  return path;
}

export const girthOf = (rarity: Rarity): number => (dances[rarity].size * DRAGON_SHAPE) / 2;

export function dragonAt(time: number, head: number, rarity: Rarity): Joint[] {
  const { size } = dances[rarity];
  const { points, ups, lengths } = pathOf(dances[rarity]);
  const reached = head * lengths.at(-1)!;
  let index = 0;
  return Array.from({ length: JOINTS + 1 }, (_, joint) => {
    const behind = 1 - joint / JOINTS;
    const along = reached - behind * size;
    while (index < lengths.length - 2 && lengths[index + 1]! <= along) index++;
    const share = clamp((along - lengths[index]!) / (lengths[index + 1]! - lengths[index]! || 1));
    const up = blendPoints(ups[index]!, ups[index + 1]!, share);
    const at = blendPoints(points[index]!, points[index + 1]!, share);
    const wave = Math.sin(time / 130 - behind * 13) * 0.05 * behind;
    return { at: [at[0] + up[0] * wave, at[1] + up[1] * wave, at[2] + up[2] * wave], up, isOut: along > 0 };
  });
}
