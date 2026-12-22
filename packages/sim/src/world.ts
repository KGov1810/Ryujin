import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { forest } from './forest.ts';
import { hexDistance, neighbors, sameHex } from './hex.ts';
import type { Hex } from './hex.ts';
import type { Biome, Level, Wave, WaveGroup } from './levels.ts';
import { ruleIds, ruleOf } from './modifiers.ts';
import type { ChallengeId, RuleId } from './modifiers.ts';
import { createRandom } from './random.ts';
import type { Random } from './random.ts';
import { parseTerrain, TERRAIN_COLUMNS, TERRAIN_ROWS } from './terrains.ts';

export interface Card {
  hex: Hex;
  difficulty: number;
  biome: Biome;
  terrain: number;
  rule: RuleId | null;
  challenge: ChallengeId;
}

export const SANCTUARY: Hex = { q: 0, r: 0 };

const WORLD_SEED = 20261222;
const LIVES = 20;
const START_ENERGY = 5;
const NEIGHBOR_COLORS = 3;
const FIRST_SPECIAL_CELLS = 2;
const FIRST_RULES = 3;
const FIRST_GLIDERS = 3;
const MIN_WAVES = 5;
const MAX_WAVES = 8;
const relief: Record<RuleId, number> = { fog: 48, march: 84, pack: 97, twin: 95, famine: 97, fury: 99 };
const HEALTH_BY_WAVE = [100, 122, 145, 171, 200, 248, 302, 364];

const parsed = forest.map(({ rows }) => parseTerrain(rows));

function randomOf(hex: Hex, purpose: number): Random {
  return createRandom(mix(mix(mix(mix(EMPTY_FINGERPRINT, WORLD_SEED), hex.q), hex.r), purpose));
}

function pick<T>(random: Random, items: readonly T[]): T {
  return items[random.below(items.length)]!;
}

function terrainOf(hex: Hex, random: Random): number {
  const color = (((hex.q - hex.r) % NEIGHBOR_COLORS) + NEIGHBOR_COLORS) % NEIGHBOR_COLORS;
  const choices = Math.trunc((forest.length - color + NEIGHBOR_COLORS - 1) / NEIGHBOR_COLORS);
  return color + NEIGHBOR_COLORS * random.below(choices);
}

export function isReachable(hex: Hex, isWon: (hex: Hex) => boolean): boolean {
  return !sameHex(hex, SANCTUARY) && !isWon(hex) && neighbors(hex).some((near) => sameHex(near, SANCTUARY) || isWon(near));
}

export function describeCard(hex: Hex): Card {
  const random = randomOf(hex, 1);
  const difficulty = hexDistance(hex, SANCTUARY);
  const terrain = terrainOf(hex, random);
  const rule = difficulty >= FIRST_RULES && random.below(2) === 0 ? pick(random, ruleIds) : null;
  const challenges: ChallengeId[] = ['untouched', 'steadfast', 'powerful', 'burst', 'duo', 'swift'];
  if (hasGliders(hex, difficulty)) challenges.push('grounded', 'grounded');
  return { hex, difficulty, biome: 'forest', terrain, rule, challenge: pick(random, challenges) };
}

const group = (enemy: WaveGroup['enemy'], count: number, every: number): WaveGroup => ({ enemy, count, every });

const opening = [[group('soldier', 6, 36)]];
const early = [[group('soldier', 10, 26)], [group('swarm', 18, 9)], [group('runner', 8, 28)]];
const middle = [
  [group('swarm', 24, 8)],
  [group('soldier', 10, 24), group('runner', 6, 34)],
  [group('runner', 14, 18)],
  [group('soldier', 14, 20)],
];
const late = [
  [group('soldier', 14, 20), group('swarm', 24, 8)],
  [group('soldier', 14, 18), group('runner', 12, 18)],
  [group('runner', 16, 14), group('swarm', 18, 8)],
];
const finale = [[group('swarm', 36, 5), group('soldier', 16, 16), group('runner', 12, 18)]];
const middleFlight = [[group('glider', 5, 40), group('soldier', 8, 26)], [group('glider', 6, 34)]];
const lateFlight = [[group('glider', 8, 30), group('swarm', 18, 8)], [group('glider', 6, 34), group('soldier', 14, 18)]];
const finaleFlight = [[group('glider', 8, 28), group('swarm', 30, 5), group('soldier', 14, 18)], [group('glider', 10, 24), group('soldier', 16, 16), group('runner', 10, 20)]];

function flightWaves(hex: Hex, difficulty: number): Set<number> {
  const random = randomOf(hex, 2);
  const last = waveCount(difficulty) - 1;
  if (difficulty < FIRST_GLIDERS || random.below(3) === 0) return new Set();
  const candidates = Array.from({ length: last - 1 }, (_, i) => i + 2);
  return new Set([pick(random, candidates), pick(random, candidates)]);
}

function hasGliders(hex: Hex, difficulty: number): boolean {
  return flightWaves(hex, difficulty).size > 0;
}

function waveCount(difficulty: number): number {
  return Math.min(MAX_WAVES, MIN_WAVES - 1 + difficulty);
}

function groupsOf(index: number, last: number, flies: boolean, random: Random): WaveGroup[] {
  if (index === 0) return pick(random, opening);
  if (index === last) return pick(random, flies ? finaleFlight : finale);
  if (index * 7 >= last * 4) return pick(random, flies ? lateFlight : late);
  if (index === 1) return pick(random, early);
  return pick(random, flies ? middleFlight : middle);
}

export function healthOf(difficulty: number): number {
  return 100 + Math.trunc((13 * (difficulty - 1)) / 10);
}

export function levelOf(card: Card): Level {
  const { hex, difficulty, rule } = card;
  const effects = ruleOf(rule ?? undefined);
  const { toughness, twinToughness } = forest[card.terrain]!;
  const { path, detour, obstacles, highlands, circles } = parsed[card.terrain]!;
  const random = randomOf(hex, 3);
  const flights = flightWaves(hex, difficulty);
  const last = waveCount(difficulty) - 1;
  const strength = (healthOf(difficulty) * (rule === 'twin' ? twinToughness : toughness) * effects.health * (rule ? relief[rule] : 100)) / 10_000;
  const waves: Wave[] = Array.from({ length: last + 1 }, (_, i) => ({
    delay: i === 0 ? 100 : 200,
    health: Math.trunc((HEALTH_BY_WAVE[Math.trunc((i * (MAX_WAVES - 1)) / last)]! * strength) / 10_000),
    groups: groupsOf(i, last, flights.has(i), random).map((g) => (g.enemy === 'swarm' ? { ...g, count: g.count * effects.swarm } : g)),
  }));
  return {
    id: `forest:${hex.q}:${hex.r}`,
    name: 'La forêt',
    biome: card.biome,
    lives: LIVES,
    startEnergy: START_ENERGY + effects.energy,
    columns: TERRAIN_COLUMNS,
    rows: TERRAIN_ROWS,
    path,
    ...(rule === 'twin' ? { detour } : {}),
    obstacles,
    ...(difficulty >= FIRST_SPECIAL_CELLS ? { highlands, circles } : {}),
    ...(rule ? { rule } : {}),
    waves,
  };
}
