import type { EventId } from './events.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { forest } from './forest.ts';
import { hexDistance, hexKey, neighbors, sameHex } from './hex.ts';
import type { Hex } from './hex.ts';
import type { Biome, Level, Wave } from './levels.ts';
import { ruleIds, ruleOf } from './modifiers.ts';
import type { ChallengeId, RuleId } from './modifiers.ts';
import { growthOf, MAX_RANK, STARTING_TEAM, teamSize } from './progression.ts';
import { createRandom } from './random.ts';
import type { Random } from './random.ts';
import { parseTerrain, TERRAIN_COLUMNS, TERRAIN_ROWS } from './terrains.ts';
import { arrivals, denFinale, groupsOf, threatensFrom } from './threats.ts';
import type { ThreatId } from './threats.ts';

export interface Card {
  hex: Hex;
  difficulty: number;
  biome: Biome;
  terrain: number;
  threat: ThreatId;
  rule: RuleId | null;
  challenge: ChallengeId;
  den: boolean;
  event: EventId | null;
}

export type Effort = 'easy' | 'fair' | 'hard' | 'brutal';

export const SANCTUARY: Hex = { q: 0, r: 0 };

const WORLD_SEED = 20261222;
const LIVES = 20;
const EARLY_HEALTH = [122, 146, 147, 142];
const HEALTH = 113;
const EARLY_EFFORT = [86, 93, 96, 98];
const EFFORT = 100;
const RINGS_PER_DRAGON = 10;
const HEALTH_PER_RING = 2;
const HEALTH_PER_DRAGON = 20;
const FIRST_CROWD = 73;
const STRENGTH_PER_DRAGON = 32;
const START_ENERGY = 5;
const NEIGHBOR_COLORS = 3;
const FIRST_SPECIAL_CELLS = 2;
const FIRST_RULES = 3;
const DEN_BLOCK = { q: 5, r: 4 };
const DEN_DELAY = 260;
const DEN_STRENGTH = 135;
const WANDERER_STRENGTH = 128;
const MIN_WAVES = 5;
const MAX_WAVES = 8;
const relief: Record<RuleId, number> = { fog: 62, march: 88, pack: 98, twin: 97, famine: 100, fury: 97 };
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

export function reachablePlaces(won: readonly Hex[]): Hex[] {
  const known = [SANCTUARY, ...won];
  const seen = new Set(known.map(hexKey));
  const isNew = (hex: Hex): boolean => seen.size < seen.add(hexKey(hex)).size;
  return known.flatMap((hex) => neighbors(hex).filter(isNew));
}

function isDen(hex: Hex, difficulty: number): boolean {
  if (difficulty < arrivals.huntsman) return false;
  const block = { q: Math.floor(hex.q / DEN_BLOCK.q), r: Math.floor(hex.r / DEN_BLOCK.r) };
  const random = randomOf(block, 4);
  const den = { q: block.q * DEN_BLOCK.q + random.below(DEN_BLOCK.q - 1), r: block.r * DEN_BLOCK.r + random.below(DEN_BLOCK.r - 1) };
  return sameHex(hex, den);
}

export function describeCard(hex: Hex, event: EventId | null = null): Card {
  const random = randomOf(hex, 1);
  const difficulty = hexDistance(hex, SANCTUARY);
  const terrain = terrainOf(hex, random);
  const threat = pick(random, threatensFrom(difficulty));
  const den = isDen(hex, difficulty);
  if (den || event === 'wanderer') return { hex, difficulty, biome: 'forest', terrain, threat, rule: null, challenge: 'untangled', den, event };
  const rule = difficulty >= FIRST_RULES && random.below(2) === 0 ? pick(random, ruleIds.filter((id) => id !== 'pack' || threat !== 'horde')) : null;
  const challenges: ChallengeId[] = ['untouched', 'steadfast', 'powerful', 'burst', 'duo', 'swift'];
  if (threat === 'raid') challenges.push('grounded', 'grounded');
  if (difficulty >= arrivals.colossus) challenges.push('toppled', 'toppled');
  return { hex, difficulty, biome: 'forest', terrain, threat, rule, challenge: pick(random, challenges), den, event };
}

function waveCount(difficulty: number): number {
  return Math.min(MAX_WAVES, MIN_WAVES - 1 + difficulty);
}

function crowdFactor(difficulty: number): number {
  const ring = Math.min(difficulty, MAX_RANK);
  return Math.max(100, FIRST_CROWD + HEALTH_PER_RING * ring + HEALTH_PER_DRAGON * Math.trunc(ring / RINGS_PER_DRAGON));
}

export function healthOf(difficulty: number): number {
  return Math.trunc((growthOf(difficulty) * (EARLY_HEALTH[difficulty - 1] ?? HEALTH) * crowdFactor(difficulty)) / 1_000_000);
}

export function effortOf(difficulty: number, rank: number, team = teamSize(rank)): Effort {
  const strength = growthOf(rank) * (100 + STRENGTH_PER_DRAGON * (team - STARTING_TEAM));
  const ratio = Math.trunc((growthOf(difficulty) * (EARLY_EFFORT[difficulty - 1] ?? EFFORT) * crowdFactor(difficulty)) / strength);
  if (ratio <= 90) return 'easy';
  if (ratio <= 107) return 'fair';
  return ratio <= 125 ? 'hard' : 'brutal';
}

export function wavesOf(threat: ThreatId, difficulty: number, strength: number, swarm: number, random: Random): Wave[] {
  const last = waveCount(difficulty) - 1;
  return Array.from({ length: last + 1 }, (_, i) => ({
    delay: i === 0 ? 100 : 200,
    health: Math.trunc((HEALTH_BY_WAVE[Math.trunc((i * (MAX_WAVES - 1)) / last)]! * strength) / 100),
    groups: groupsOf(threat, i, last, difficulty, random).map((g) => (g.enemy === 'swarm' ? { ...g, count: g.count * swarm } : g)),
  }));
}

export function hasBoss({ den, event }: Card): boolean {
  return den || event === 'wanderer';
}

function strengthOf({ den, event }: Card): number {
  if (den) return DEN_STRENGTH;
  return event === 'wanderer' ? WANDERER_STRENGTH : 100;
}

export function levelOf(card: Card): Level {
  const { hex, difficulty, rule, threat, event } = card;
  const effects = ruleOf(rule ?? undefined);
  const { toughness, twinToughness } = forest[card.terrain]!;
  const { path, detour, obstacles, highlands, circles } = parsed[card.terrain]!;
  const tough = (rule === 'twin' ? twinToughness : toughness)[threat];
  const health = Math.trunc((healthOf(difficulty) * strengthOf(card)) / 100);
  const strength = Math.trunc((health * tough * effects.health * (rule ? relief[rule] : 100)) / 1_000_000);
  const waves = wavesOf(threat, difficulty, strength, effects.swarm, randomOf(hex, 3));
  const finale: Wave = { delay: DEN_DELAY, health: Math.trunc((HEALTH_BY_WAVE[MAX_WAVES - 1]! * health * toughness.siege) / 10_000), groups: [...denFinale] };
  return {
    id: `forest:${hex.q}:${hex.r}${event === 'wanderer' ? ':wanderer' : ''}`,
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
    waves: hasBoss(card) ? [...waves.slice(0, -1), finale] : waves,
  };
}

export function trainingLevel(threat: ThreatId, difficulty: number, place: number): Level {
  const card: Card = { hex: { q: place, r: 0 }, difficulty, biome: 'forest', terrain: place % forest.length, threat, rule: null, challenge: 'untouched', den: false, event: null };
  return { ...levelOf(card), id: `training:${threat}:${difficulty}:${place}` };
}
