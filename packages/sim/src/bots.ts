import { canCall, canPlace, canUnleash, CELL_LENGTH, countPowerTargets, createBattle, enemyPosition, MAX_TICKS, rangeOf, routeLength, step } from './battle.ts';
import type { Battle, Command, Ranks, Route } from './battle.ts';
import { dragonIds } from './dragons.ts';
import { enemies } from './enemies.ts';
import type { DragonId } from './dragons.ts';
import { hexKey, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex, Point } from './hex.ts';
import { buildableCells } from './levels.ts';
import type { Level } from './levels.ts';
import { createRandom } from './random.ts';
import type { Recording } from './replay.ts';

export type Plan = { dragon: DragonId; hex: Hex }[];

export type Strategy = (level: Level, seed: number) => Plan;

const WORTHWHILE_TARGETS = 5;
const CALM = 2;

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

function routesOf(level: Level): Route[] {
  const flies = level.waves.some((wave) => wave.groups.some(({ enemy }) => enemies[enemy].flies));
  return ['path', ...(level.detour ? (['detour'] as const) : []), ...(flies ? (['air'] as const) : [])];
}

function milestones(level: Level, route: Route): Point[] {
  return Array.from({ length: routeLength(level, route) / CELL_LENGTH + 1 }, (_, i) => enemyPosition(level, i * CELL_LENGTH, route));
}

export function pathCoverage(level: Level, dragon: DragonId, hex: Hex): number {
  const origin = toPlane(hex);
  const reach = squaredReach(rangeOf(level, dragon, hex));
  return routesOf(level).flatMap((route) => milestones(level, route)).filter((point) => squaredDistance(origin, point) <= reach).length;
}

export const casual: Strategy = (level, seed) => {
  const random = createRandom(seed ^ 0x2545f491);
  const order = [...dragonIds];
  const taken = new Set<string>();
  return dragonIds.map(() => {
    const dragon = order.splice(random.below(order.length), 1)[0]!;
    const ranked = buildableCells(level)
      .filter((cell) => !taken.has(hexKey(cell)))
      .map((hex) => ({ hex, coverage: pathCoverage(level, dragon, hex) }))
      .sort((a, b) => b.coverage - a.coverage);
    const { hex } = ranked[random.below(Math.ceil(ranked.length / 2))]!;
    taken.add(hexKey(hex));
    return { dragon, hex };
  });
};

export const careful: Strategy = (level) => {
  const taken = new Set<string>();
  const order: DragonId[] = ['hibana', 'okibi', 'shizuku'];
  return order.map((dragon) => {
    const hex = buildableCells(level)
      .filter((cell) => !taken.has(hexKey(cell)))
      .reduce((best, cell) => (pathCoverage(level, dragon, cell) > pathCoverage(level, dragon, best) ? cell : best));
    taken.add(hexKey(hex));
    return { dragon, hex };
  });
};

function choosePower(battle: Battle): Command[] {
  const ready = dragonIds.find((id) => canUnleash(battle, id) === 'ok' && countPowerTargets(battle, id) >= WORTHWHILE_TARGETS);
  return ready ? [{ type: 'power', dragon: ready }] : [];
}

export interface Habits {
  powers: boolean;
  calls?: boolean;
  ranks?: Ranks;
}

export function recordPlan(level: Level, seed: number, plan: Plan, { powers, calls = false, ranks = {} }: Habits): { battle: Battle; recording: Recording } {
  const battle = createBattle(level, seed, ranks);
  const recording: Recording = [];
  const waiting = [...plan];
  while (battle.status === 'running' && battle.tick < MAX_TICKS) {
    const next = waiting[0];
    let commands: Command[] = [];
    if (next && canPlace(battle, next.dragon, next.hex) === 'ok') commands = [{ type: 'place', ...waiting.shift()! }];
    else if (powers && !next) commands = choosePower(battle);
    if (calls && commands.length === 0 && battle.enemies.length <= CALM && canCall(battle)) commands = [{ type: 'call' }];
    for (const command of commands) recording.push({ tick: battle.tick, command });
    step(battle, commands);
  }
  return { battle, recording };
}

export function playPlan(level: Level, seed: number, plan: Plan, powers: boolean, ranks: Ranks = {}): Battle {
  return recordPlan(level, seed, plan, { powers, ranks }).battle;
}
