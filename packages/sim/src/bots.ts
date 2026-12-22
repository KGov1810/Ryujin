import { canCall, canPlace, canUnleash, CELL_LENGTH, createBattle, enemyPosition, HEALTH_UNIT, MAX_TICKS, powerCostOf, powerTargets, rangeOf, routeLength, step } from './battle.ts';
import type { Battle, Command, Ranks, Route } from './battle.ts';
import { dragonIds, dragons } from './dragons.ts';
import { enemies, NET } from './enemies.ts';
import type { DragonId } from './dragons.ts';
import { hexKey, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex, Point } from './hex.ts';
import { buildableCells } from './levels.ts';
import type { Level } from './levels.ts';
import { strengthen } from './progression.ts';
import { createRandom } from './random.ts';
import type { Recording } from './replay.ts';

export type Plan = { dragon: DragonId; hex: Hex }[];

export type Strategy = (level: Level, seed: number) => Plan;

const WORTHWHILE_TARGETS = 5;
const SPARE_ENERGY = 12;
const GOOD_CELLS = 6;
const CALM = 2;
const REACTION = 20;

export const idle: Strategy = () => [];

export const scattered: Strategy = (level, seed) => {
  const random = createRandom(seed ^ 0x5f3759df);
  const free = buildableCells(level);
  const order = [...dragonIds];
  return dragonIds.map(() => ({
    dragon: order.splice(random.below(order.length), 1)[0]!,
    hex: free.splice(random.below(free.length), 1)[0]!,
  }));
};

function routeShares(level: Level): [Route, number][] {
  const count = (flies: boolean): number => level.waves.flatMap((wave) => wave.groups).filter(({ enemy }) => Boolean(enemies[enemy].flies) === flies).reduce((sum, { count: size }) => sum + size, 0);
  const walkers = count(false);
  const shares: [Route, number][] = level.detour ? [['path', walkers], ['detour', walkers], ['air', 2 * count(true)]] : [['path', walkers], ['air', count(true)]];
  return shares.filter(([, share]) => share > 0);
}

function milestones(level: Level, route: Route): Point[] {
  return Array.from({ length: Math.trunc(routeLength(level, route) / CELL_LENGTH) + 1 }, (_, i) => enemyPosition(level, i * CELL_LENGTH, route));
}

export function pathCoverage(level: Level, dragon: DragonId, hex: Hex): number {
  const origin = toPlane(hex);
  const reach = squaredReach(rangeOf(level, dragon, hex));
  return routeShares(level).reduce((sum, [route, share]) => sum + share * milestones(level, route).filter((point) => squaredDistance(origin, point) <= reach).length, 0);
}

function rankCells(level: Level, dragon: DragonId, taken: ReadonlySet<string>): Hex[] {
  return buildableCells(level)
    .filter((cell) => !taken.has(hexKey(cell)))
    .map((hex) => ({ hex, coverage: pathCoverage(level, dragon, hex) }))
    .sort((a, b) => b.coverage - a.coverage)
    .map(({ hex }) => hex);
}

function choosePlaces(level: Level, seed: number, isGoodEnough: (cells: number) => number): Plan {
  const random = createRandom(seed ^ 0x2545f491);
  const order = [...dragonIds];
  const taken = new Set<string>();
  return dragonIds.map(() => {
    const dragon = order.splice(random.below(order.length), 1)[0]!;
    const ranked = rankCells(level, dragon, taken);
    const hex = ranked[random.below(isGoodEnough(ranked.length))]!;
    taken.add(hexKey(hex));
    return { dragon, hex };
  });
}

export const casual: Strategy = (level, seed) => choosePlaces(level, seed, (cells) => Math.ceil(cells / 2));

export const skilled: Strategy = (level, seed) => choosePlaces(level, seed, () => GOOD_CELLS);

export const careful: Strategy = (level) => {
  const taken = new Set<string>();
  const order: DragonId[] = ['hibana', 'okibi', 'shizuku'];
  return order.map((dragon) => {
    const hex = rankCells(level, dragon, taken)[0]!;
    taken.add(hexKey(hex));
    return { dragon, hex };
  });
};

function isWorthwhile(battle: Battle, dragon: DragonId): boolean {
  const targets = powerTargets(battle, dragon);
  const { damage } = dragons[dragon].power;
  const strength = strengthen(damage * HEALTH_UNIT, battle.ranks[dragon] ?? 1);
  const dealt = targets.reduce((sum, { enemy }) => sum + Math.min(enemy.health, strength), 0);
  return targets.length >= WORTHWHILE_TARGETS || dealt * 2 >= strength * WORTHWHILE_TARGETS || (targets.length > 1 && battle.energy >= powerCostOf(battle.level, dragon) + SPARE_ENERGY);
}

function choosePower(battle: Battle): Command[] {
  const ready = dragonIds.find((id) => canUnleash(battle, id) === 'ok' && isWorthwhile(battle, id));
  return ready ? [{ type: 'power', dragon: ready }] : [];
}

function freeHeld(battle: Battle): Command[] {
  const held = battle.dragons.find((d) => d.held > 0 && NET.hold - d.held >= REACTION);
  return held ? [{ type: 'free', dragon: held.id }] : [];
}

export interface Habits {
  powers: boolean;
  calls?: boolean;
  frees?: boolean;
  ranks?: Ranks;
}

export function recordPlan(level: Level, seed: number, plan: Plan, { powers, calls = false, frees = true, ranks = {} }: Habits): { battle: Battle; recording: Recording } {
  const battle = createBattle(level, seed, ranks);
  const recording: Recording = [];
  const waiting = [...plan];
  while (battle.status === 'running' && battle.tick < MAX_TICKS) {
    const next = waiting[0];
    let commands = frees ? freeHeld(battle) : [];
    if (commands.length === 0 && next && canPlace(battle, next.dragon, next.hex) === 'ok') commands = [{ type: 'place', ...waiting.shift()! }];
    else if (commands.length === 0 && powers && !next) commands = choosePower(battle);
    if (calls && commands.length === 0 && battle.enemies.length <= CALM && canCall(battle)) commands = [{ type: 'call' }];
    for (const command of commands) recording.push({ tick: battle.tick, command });
    step(battle, commands);
  }
  return { battle, recording };
}

export function playPlan(level: Level, seed: number, plan: Plan, powers: boolean, ranks: Ranks = {}): Battle {
  return recordPlan(level, seed, plan, { powers, ranks }).battle;
}
