import { biomeRules } from './biomes.ts';
import type { EventId } from './events.ts';
import { hexDistance, hexKey, neighbors, SANCTUARY, sameHex } from './hex.ts';
import type { Hex } from './hex.ts';
import type { Biome, Level, Wave } from './levels.ts';
import { ruleIds, ruleOf } from './modifiers.ts';
import type { ChallengeId, RuleId } from './modifiers.ts';
import { growthOf, MAX_RANK, STARTING_TEAM, teamSize } from './progression.ts';
import type { Random } from './random.ts';
import { biomeAt, randomOf } from './regions.ts';
import { parseTerrain, TERRAIN_COLUMNS, TERRAIN_ROWS } from './terrains.ts';
import type { Terrain } from './terrains.ts';
import { arrivals, groupsOf, threatensFrom } from './threats.ts';
import type { Locals, ThreatId } from './threats.ts';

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

export const LIVES = 20;
const EARLY_HEALTH = [122, 146, 147, 142, 119, 120, 116];
const HEALTH = 113;
const EARLY_EFFORT = [86, 93, 96, 98];
const EFFORT = 100;
const BESIDE_BERSERKERS = 90;
const RINGS_PER_DRAGON = 10;
const HEALTH_PER_RING = 2;
const HEALTH_PER_DRAGON = 20;
const FIRST_CROWD = 73;
const STRENGTH_PER_DRAGON = 32;
export const START_ENERGY = 5;
const NEIGHBOR_COLORS = 3;
const FIRST_SPECIAL_CELLS = 2;
const FIRST_RULES = 3;
const DEN_BLOCK = { q: 5, r: 4 };
const DEN_DELAY = 260;
const MIN_WAVES = 5;
const MAX_WAVES = 8;
const HEALTH_BY_WAVE = [100, 122, 145, 171, 200, 248, 302, 364];

const parsed = Object.fromEntries(Object.entries(biomeRules).map(([biome, { terrains }]) => [biome, terrains.map(({ rows }) => parseTerrain(rows))])) as Record<Biome, Terrain[]>;

function pick<T>(random: Random, items: readonly T[]): T {
  return items[random.below(items.length)]!;
}

function terrainOf(hex: Hex, { length }: { length: number }, random: Random): number {
  const color = (((hex.q - hex.r) % NEIGHBOR_COLORS) + NEIGHBOR_COLORS) % NEIGHBOR_COLORS;
  const choices = Math.trunc((length - color + NEIGHBOR_COLORS - 1) / NEIGHBOR_COLORS);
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
  const biome = biomeAt(hex);
  const terrain = terrainOf(hex, biomeRules[biome].terrains, random);
  const threat = pick(random, threatensFrom(difficulty));
  const den = isDen(hex, difficulty);
  if (den || event === 'wanderer') return { hex, difficulty, biome, terrain, threat, rule: null, challenge: biomeRules[biome].dare, den, event };
  const rule = difficulty >= FIRST_RULES && random.below(2) === 0 ? pick(random, ruleIds.filter((id) => id !== 'pack' || threat !== 'horde')) : null;
  const challenges: ChallengeId[] = ['untouched', 'steadfast', 'powerful', 'burst', 'duo', 'swift'];
  if (threat === 'raid') challenges.push('grounded', 'grounded');
  if (difficulty >= arrivals.colossus) challenges.push('toppled', 'toppled');
  return { hex, difficulty, biome, terrain, threat, rule, challenge: pick(random, challenges), den, event };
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

export function wavesOf(threat: ThreatId, difficulty: number, strength: number, swarm: number, random: Random, locals?: Locals): Wave[] {
  const last = waveCount(difficulty) - 1;
  return Array.from({ length: last + 1 }, (_, i) => {
    const groups = groupsOf(threat, i, last, difficulty, random, locals).map((g) => (g.enemy === 'swarm' ? { ...g, count: g.count * swarm } : g));
    const share = groups.some(({ enemy }) => enemy === 'berserker') ? BESIDE_BERSERKERS : 100;
    return { delay: i === 0 ? 100 : 200, health: Math.trunc((HEALTH_BY_WAVE[Math.trunc((i * (MAX_WAVES - 1)) / last)]! * strength * share) / 10_000), groups };
  });
}

export function hasBoss({ den, event }: Card): boolean {
  return den || event === 'wanderer';
}

function strengthOf({ biome, den, event }: Card): number {
  const { strength } = biomeRules[biome];
  if (den) return strength.den;
  return event === 'wanderer' ? strength.wanderer : 100;
}

export function groundOf(biome: Biome, { path, detour, branch, mud, water, spring, shoals, rods, obstacles, highlands, circles }: Terrain, twin: boolean): Pick<Level, 'path' | 'detour' | 'mud' | 'water' | 'spring' | 'shoals' | 'lava' | 'rods' | 'obstacles' | 'highlands' | 'circles'> {
  const road = new Set((twin ? [...path, ...branch] : path).map(hexKey));
  const wet = mud.filter((cell) => road.has(hexKey(cell)));
  return {
    path,
    ...(twin ? { detour } : {}),
    ...(wet.length > 0 ? { mud: wet } : {}),
    ...(water.length > 0 ? { water: twin ? water : [...water, ...branch] } : {}),
    ...(spring ? { spring } : {}),
    ...(shoals.length > 0 ? { shoals } : {}),
    ...(biomeRules[biome].lava ? { lava: true } : {}),
    ...(rods.length > 0 ? { rods } : {}),
    obstacles,
    highlands,
    circles,
  };
}

export function lastStand(biome: Biome, strength: number): Wave {
  return { delay: DEN_DELAY, health: Math.trunc((HEALTH_BY_WAVE[MAX_WAVES - 1]! * strength) / 1_000_000), groups: [...biomeRules[biome].finale] };
}

export function levelOf(card: Card): Level {
  const { hex, difficulty, biome, rule, threat, event } = card;
  const effects = ruleOf(rule ?? undefined);
  const { name, terrains, relief, locals } = biomeRules[biome];
  const { toughness, twinToughness } = terrains[card.terrain]!;
  const { highlands, circles, ...ground } = groundOf(biome, parsed[biome][card.terrain]!, rule === 'twin');
  const tough = (rule === 'twin' ? twinToughness : toughness)[threat];
  const health = Math.trunc((healthOf(difficulty) * strengthOf(card)) / 100);
  const strength = Math.trunc((health * tough * effects.health * relief[rule ?? 'none']) / 1_000_000);
  const waves = wavesOf(threat, difficulty, strength, effects.swarm, randomOf(hex, 3), locals);
  const last = lastStand(biome, health * toughness.siege * relief.none);
  return {
    id: `${biome}:${hex.q}:${hex.r}${event === 'wanderer' ? ':wanderer' : ''}`,
    name,
    biome,
    lives: LIVES,
    startEnergy: START_ENERGY + effects.energy,
    columns: TERRAIN_COLUMNS,
    rows: TERRAIN_ROWS,
    ...ground,
    ...(difficulty >= FIRST_SPECIAL_CELLS ? { highlands: highlands!, circles: circles! } : {}),
    ...(rule ? { rule } : {}),
    waves: hasBoss(card) ? [...waves.slice(0, -1), last] : waves,
  };
}

export type Trial = ThreatId | 'boss';

export function trainingLevel(trial: Trial, difficulty: number, place: number, biome: Biome = 'forest'): Level {
  const den = trial === 'boss';
  const card: Card = { hex: { q: place, r: 0 }, difficulty, biome, terrain: place % biomeRules[biome].terrains.length, threat: den ? 'siege' : trial, rule: null, challenge: 'untouched', den, event: null };
  return { ...levelOf(card), id: `training:${biome}:${trial}:${difficulty}:${place}` };
}
