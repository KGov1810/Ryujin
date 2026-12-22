import { canPlace, canUnleash, countPowerTargets, createBattle, MAX_TICKS, step } from './battle.ts';
import type { Battle, Command, Ranks } from './battle.ts';
import { dragonIds, dragons } from './dragons.ts';
import type { DragonId } from './dragons.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { hexKey, squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex } from './hex.ts';
import { buildableCells } from './levels.ts';
import type { Level } from './levels.ts';
import { MAX_RANK } from './progression.ts';
import { createRandom } from './random.ts';

export type Plan = { dragon: DragonId; hex: Hex }[];

export type Strategy = (level: Level, seed: number) => Plan;

const WORTHWHILE_TARGETS = 5;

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

export function pathCoverage(level: Level, dragon: DragonId, hex: Hex): number {
  const origin = toPlane(hex);
  const reach = squaredReach(dragons[dragon].range);
  return level.path.filter((cell) => squaredDistance(origin, toPlane(cell)) <= reach).length;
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

export function playPlan(level: Level, seed: number, plan: Plan, usePowers: boolean, ranks: Ranks = {}): Battle {
  const battle = createBattle(level, seed, ranks);
  const waiting = [...plan];
  while (battle.status === 'running' && battle.tick < MAX_TICKS) {
    const next = waiting[0];
    if (next && canPlace(battle, next.dragon, next.hex) === 'ok') {
      waiting.shift();
      step(battle, [{ type: 'place', ...next }]);
    } else {
      step(battle, usePowers && !next ? choosePower(battle) : []);
    }
  }
  return battle;
}

function referenceRanks(seed: number): Ranks {
  return { okibi: 1 + (seed % MAX_RANK), shizuku: 1 + ((seed * 7) % MAX_RANK), hibana: 1 + ((seed * 13) % MAX_RANK) };
}

export function combineFingerprints(level: Level, firstSeed: number, count: number, start = EMPTY_FINGERPRINT): number {
  let combined = start;
  for (let seed = firstSeed; seed < firstSeed + count; seed++) {
    combined = mix(combined, playPlan(level, seed, scattered(level, seed), true, referenceRanks(seed)).fingerprint);
  }
  return combined;
}
