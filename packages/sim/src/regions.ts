import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { hexDistance, neighbors, SANCTUARY } from './hex.ts';
import type { Hex } from './hex.ts';
import type { Biome } from './levels.ts';
import { createRandom } from './random.ts';
import type { Random } from './random.ts';

const HOME_FOREST = 5;

const WORLD_SEED = 20261222;
const EAST: Hex = { q: 6, r: 1 };
const SOUTH: Hex = { q: -1, r: 7 };
const SIZE = EAST.q * SOUTH.r - EAST.r * SOUTH.q;
const COLORS = 3;
const settlers: readonly (readonly [Biome, Biome])[] = [['forest', 'forest'], ['marsh', 'forest'], ['forest', 'forest']];

interface Region {
  block: Hex;
  heart: Hex;
  biome: Biome;
}

const known = new Map<string, Region>();

export function randomOf(hex: Hex, purpose: number): Random {
  return createRandom(mix(mix(mix(mix(EMPTY_FINGERPRINT, WORLD_SEED), hex.q), hex.r), purpose));
}

function found(block: Hex): Region {
  const random = randomOf(block, 5);
  const away = hexDistance(block, SANCTUARY);
  const shift = away === 0 ? SANCTUARY : { q: random.below(3) - 1, r: random.below(3) - 1 };
  const color = (((block.q - block.r) % COLORS) + COLORS) % COLORS;
  return {
    block,
    heart: { q: block.q * EAST.q + block.r * SOUTH.q + shift.q, r: block.q * EAST.r + block.r * SOUTH.r + shift.r },
    biome: settlers[color]![away <= 1 ? 0 : random.below(2)]!,
  };
}

function regionAt(block: Hex): Region {
  const key = `${block.q},${block.r}`;
  const region = known.get(key) ?? found(block);
  known.set(key, region);
  return region;
}

function squaredGap(a: Hex, b: Hex): number {
  const q = a.q - b.q;
  const r = a.r - b.r;
  return q * q + q * r + r * r;
}

export function regionOf(hex: Hex): Region {
  const near = { q: Math.round((hex.q * SOUTH.r - hex.r * SOUTH.q) / SIZE), r: Math.round((hex.r * EAST.q - hex.q * EAST.r) / SIZE) };
  return [near, ...neighbors(near)].map(regionAt).reduce((best, region) => (squaredGap(hex, region.heart) < squaredGap(hex, best.heart) ? region : best));
}

export function biomeAt(hex: Hex): Biome {
  return hexDistance(hex, SANCTUARY) <= HOME_FOREST ? 'forest' : regionOf(hex).biome;
}
