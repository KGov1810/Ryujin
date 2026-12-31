import { canCall, canPlace, canUnleash, createBattle, energyOf, MAX_TICKS, powerTargets, rechargeOf, sameRank, starterRanks, step } from './battle.ts';
import type { Battle, Command, Ranks } from './battle.ts';
import { starterIds } from './dragons.ts';
import { enemies, NET } from './enemies.ts';
import { dragonOf } from './fighters.ts';
import type { Fighter, Roster } from './fighters.ts';
import { fusedDamage, fusionsOf } from './fusions.ts';
import type { Fusions } from './gacha.ts';
import type { DragonId } from './dragons.ts';
import { hexDistance, hexKey, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex, Point } from './hex.ts';
import { isHalted, uptimeOf } from './hazards.ts';
import { buildableCells } from './levels.ts';
import type { Level, WaveGroup } from './levels.ts';
import { castingOf } from './mirrors.ts';
import { strengthen, teamSize } from './progression.ts';
import { createRandom } from './random.ts';
import { powerCostOf, rangeOf } from './reach.ts';
import type { Recording } from './replay.ts';
import { CELL_LENGTH, enemyPosition, footingOf, progressAt, roadCells, routeLength } from './routes.ts';
import type { Route } from './routes.ts';
import type { SoulId } from './souls.ts';
import { livingEnemies } from './targets.ts';
import { HEALTH_UNIT } from './wounds.ts';

export type Plan = { dragon: Fighter; hex: Hex }[];

export type Strategy = (level: Level, seed: number, team?: readonly Fighter[]) => Plan;

const WORTHWHILE_TARGETS = 5;
const WORTHWHILE_CROWD = 8;
const SPARE_ENERGY = 12;
const CLOSE = 1500;
const GOOD_CELLS = 6;
const CALM = 2;
const REACTION = 20;
const MOVE_EVERY = 400;
const LEAST_TIRED = 2;
const RICH = 40;
const CAREFUL_ORDER: readonly Fighter[] = ['hibana', 'okibi', 'shizuku'];
const RECRUITS: readonly DragonId[] = ['sango', 'inazuma', 'kurogane', 'ryusei', 'kazan', 'nichirin'];
const RANKS_PER_FUSION = 25;

export interface Company {
  team: DragonId[];
  ranks: Ranks;
  fusions: Fusions;
}

export function usualCompany(rank: number): Company {
  const recruits = RECRUITS.slice(0, teamSize(rank) - starterIds.length);
  const team = [...starterIds, ...recruits];
  return { team, ranks: { ...sameRank(starterIds, rank), ...sameRank(recruits, rank - 1) }, fusions: sameRank(team, Math.trunc(rank / RANKS_PER_FUSION)) };
}

export const idle: Strategy = () => [];

const groundOf = (level: Level, dragon: Fighter): Hex[] => (dragonOf(dragon).holds ? roadCells(level) : buildableCells(level));

export const scattered: Strategy = (level, seed, team = starterIds) => {
  const random = createRandom(seed ^ 0x5f3759df);
  const free = buildableCells(level);
  const road = roadCells(level);
  const order = [...team];
  return team.map(() => {
    const dragon = order.splice(random.below(order.length), 1)[0]!;
    const cells = dragonOf(dragon).holds ? road : free;
    return { dragon, hex: cells.splice(random.below(cells.length), 1)[0]! };
  });
};

interface Share {
  route: Route;
  weight: number;
  from: number;
}

function routeShares(level: Level): Share[] {
  const count = (suits: (group: WaveGroup) => boolean): number => level.waves.flatMap((wave) => wave.groups).filter(suits).reduce((sum, { count: size }) => sum + size, 0);
  const flies = ({ enemy }: WaveGroup): boolean => Boolean(enemies[enemy].flies);
  const [walkers, fliers, hidden] = [count((group) => !flies(group) && !group.ambush), count(flies), count((group) => Boolean(group.ambush))];
  const entrances = level.detour ? 2 : 1;
  const shares: Share[] = [
    { route: 'path', weight: walkers, from: 0 },
    ...(level.detour ? [{ route: 'detour' as const, weight: walkers, from: 0 }] : []),
    { route: 'air', weight: entrances * fliers, from: 0 },
    { route: 'path', weight: entrances * hidden, from: level.spring ? progressAt(level, 'path', level.spring)! : 0 },
  ];
  return shares.filter(({ weight }) => weight > 0);
}

function milestones(level: Level, { route, from }: Share): Point[] {
  return Array.from({ length: Math.trunc((routeLength(level, route) - from) / CELL_LENGTH) + 1 }, (_, i) => from + i * CELL_LENGTH).flatMap((at) => Array<Point>(100 / footingOf(level, at, route)).fill(enemyPosition(level, at, route)));
}

export function pathCoverage(level: Level, dragon: Fighter, hex: Hex): number {
  const origin = toPlane(hex);
  const reach = squaredReach(rangeOf({ level, souls: {} }, dragon, hex));
  const covered = routeShares(level).reduce((sum, share) => sum + share.weight * milestones(level, share).filter((point) => squaredDistance(origin, point) <= reach).length, 0);
  return Math.trunc((covered * uptimeOf(level, hex)) / 100);
}

function coverFrom(level: Level, friends: Plan, hex: Hex): number {
  const at = toPlane(hex);
  return friends.filter((friend) => squaredDistance(toPlane(friend.hex), at) <= squaredReach(rangeOf({ level, souls: {} }, friend.dragon, friend.hex))).length;
}

function rankCells(level: Level, dragon: Fighter, friends: Plan): Hex[] {
  const taken = new Set(friends.map(({ hex }) => hexKey(hex)));
  const worth = (hex: Hex): number => (dragonOf(dragon).holds ? coverFrom(level, friends, hex) : pathCoverage(level, dragon, hex));
  return groundOf(level, dragon)
    .filter((cell) => !taken.has(hexKey(cell)))
    .map((hex) => ({ hex, coverage: worth(hex) }))
    .sort((a, b) => b.coverage - a.coverage)
    .map(({ hex }) => hex);
}

function choosePlaces(level: Level, seed: number, team: readonly Fighter[], isGoodEnough: (cells: number) => number, suits: (plan: Plan, hex: Hex) => boolean = () => true): Plan {
  const random = createRandom(seed ^ 0x2545f491);
  const plan: Plan = [];
  const add = (dragon: Fighter): void => {
    const cells = rankCells(level, dragon, plan);
    const suitable = cells.filter((hex) => suits(plan, hex));
    const ranked = suitable.length > 0 ? suitable : cells;
    plan.push({ dragon, hex: ranked[random.below(isGoodEnough(ranked.length))]! });
  };
  const order = team.filter((id) => !dragonOf(id).holds);
  while (order.length > 0) add(order.splice(random.below(order.length), 1)[0]!);
  team.filter((id) => dragonOf(id).holds).forEach(add);
  return plan;
}

export const casual: Strategy = (level, seed, team = starterIds) => choosePlaces(level, seed, team, (cells) => Math.ceil(cells / 2));

const bestOf = (cells: number): number => Math.min(GOOD_CELLS, cells);

export const skilled: Strategy = (level, seed, team = starterIds) => choosePlaces(level, seed, team, bestOf);

export const spread: Strategy = (level, seed, team = starterIds) => choosePlaces(level, seed, team, bestOf, (plan, hex) => plan.every((friend) => hexDistance(friend.hex, hex) > 1));

export const careful: Strategy = (level, _seed, team = CAREFUL_ORDER) => {
  const plan: Plan = [];
  for (const dragon of [...team].sort((a, b) => Number(Boolean(dragonOf(a).holds)) - Number(Boolean(dragonOf(b).holds)))) plan.push({ dragon, hex: rankCells(level, dragon, plan)[0]! });
  return plan;
};

function isWorthwhile(battle: Battle, dragon: Fighter): boolean {
  const targets = powerTargets(battle, dragon);
  const { damage, haste, fury, bloom, raises, wisps, molt, ward, binds, hastens, rolls, shelter, coins } = castingOf(battle, dragon)!.power;
  if (raises) return battle.fallen.length >= WORTHWHILE_CROWD && battle.enemies.length >= WORTHWHILE_TARGETS;
  if (ward) return livingEnemies(battle).filter(({ remaining }) => remaining <= CLOSE).length > 0;
  if (hastens) return battle.dragons.filter(({ id }) => id !== dragon && rechargeOf(battle, id) >= hastens).length >= LEAST_TIRED;
  if (shelter) return battle.dragons.some(({ hex, held, dulled }) => held > 0 || dulled > 0 || isHalted(battle.level, hex, battle.tick));
  if (coins) return energyOf(battle, dragon) >= RICH && targets.length >= WORTHWHILE_TARGETS;
  if (haste || fury || bloom || wisps || molt || binds || rolls) return battle.enemies.length >= WORTHWHILE_CROWD;
  const strength = fusedDamage(strengthen(damage * HEALTH_UNIT, battle.ranks[dragon] ?? 1), fusionsOf(battle, dragon));
  const dealt = targets.reduce((sum, { enemy }) => sum + Math.min(enemy.health, strength), 0);
  return targets.length >= WORTHWHILE_TARGETS || (damage > 0 && dealt * 2 >= strength * WORTHWHILE_TARGETS) || (targets.length > 1 && energyOf(battle, dragon) >= powerCostOf(battle, dragon) + SPARE_ENERGY);
}

function choosePower(battle: Battle): Command[] {
  const ready = battle.fighters.find((id) => canUnleash(battle, id) === 'ok' && isWorthwhile(battle, id));
  return ready ? [{ type: 'power', dragon: ready }] : [];
}

function freeHeld(battle: Battle): Command[] {
  const held = battle.dragons.find((d) => d.held > 0 && NET.hold - d.held >= REACTION);
  return held ? [{ type: 'free', dragon: held.id }] : [];
}

function comeBack(battle: Battle, plan: Plan, waiting: Plan): void {
  for (const { dragon, since } of battle.returned) {
    const place = plan.find((planned) => planned.dragon === dragon);
    if (place && battle.tick - since === REACTION) waiting.unshift(place);
  }
}

function moveFirst(battle: Battle, waiting: Plan): Command[] {
  const [first] = battle.dragons;
  if (!first) return [];
  waiting.push({ dragon: first.id, hex: first.hex });
  return [{ type: 'retreat', dragon: first.id }];
}

export interface Habits {
  powers: boolean;
  calls?: boolean;
  moves?: boolean;
  frees?: boolean;
  ranks?: Roster<number>;
  fusions?: Roster<number>;
  souls?: Roster<SoulId>;
}

export function recordPlan(level: Level, seed: number, plan: Plan, { powers, calls = false, moves = false, frees = true, ranks = starterRanks, fusions = {}, souls = {} }: Habits): { battle: Battle; recording: Recording } {
  const battle = createBattle(level, seed, ranks, fusions, souls);
  const recording: Recording = [];
  const waiting = [...plan];
  while (battle.status === 'running' && battle.tick < MAX_TICKS) {
    comeBack(battle, plan, waiting);
    const next = waiting.findIndex(({ dragon, hex }) => canPlace(battle, dragon, hex) === 'ok');
    let commands = frees ? freeHeld(battle) : [];
    if (commands.length === 0 && next >= 0) commands = [{ type: 'place', ...waiting.splice(next, 1)[0]! }];
    else if (commands.length === 0 && moves && waiting.length === 0 && battle.tick % MOVE_EVERY === 0) commands = moveFirst(battle, waiting);
    else if (commands.length === 0 && powers && waiting.length === 0) commands = choosePower(battle);
    if (calls && commands.length === 0 && battle.enemies.length <= CALM && canCall(battle)) commands = [{ type: 'call' }];
    for (const command of commands) recording.push({ tick: battle.tick, command });
    step(battle, commands);
  }
  return { battle, recording };
}

export function playPlan(level: Level, seed: number, plan: Plan, powers: boolean, ranks: Roster<number> = starterRanks, fusions: Roster<number> = {}, souls: Roster<SoulId> = {}): Battle {
  return recordPlan(level, seed, plan, { powers, ranks, fusions, souls }).battle;
}
