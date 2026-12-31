import type { Battle, BattleEvent, Enemy, PlacedDragon } from './battle.ts';
import { isSheltered, workersOf } from './company.ts';
import type { DragonDefinition, Rewind, Swallow } from './dragons.ts';
import { enemies } from './enemies.ts';
import { definitionOf } from './fusions.ts';
import { isHalted } from './hazards.ts';
import { squaredDistance, squaredReach, toPlane } from './hex.ts';
import { rangeOf } from './reach.ts';
import { enemyPosition } from './routes.ts';
import { isWalking, livingEnemies } from './targets.ts';
import type { Candidate } from './targets.ts';
import { fireOf, layWisp } from './wisps.ts';

const FOOTPRINT = 4;
const LONGEST_TRAIL = 36;
const DAZE = 10;
const WORTHWHILE_RETURN = 500;

export function leaveTrail(battle: Battle): void {
  if (!battle.remembers || battle.tick % FOOTPRINT !== 0) return;
  for (const { trail, progress } of battle.enemies) {
    trail.push(progress);
    if (trail.length > LONGEST_TRAIL) trail.shift();
  }
}

function pastOf({ trail, progress, kind }: Enemy, ticks: number): number {
  const { steady, dauntless } = enemies[kind];
  if (dauntless || trail.length === 0) return progress;
  const past = Math.min(progress, trail[Math.max(0, trail.length - 1 - Math.trunc(ticks / FOOTPRINT))]!);
  return steady ? progress - Math.trunc((progress - past) / 2) : past;
}

const inReachOf = (battle: Battle, { id, hex }: PlacedDragon, crowd: readonly Candidate[]): Candidate[] => {
  const at = toPlane(hex);
  const reach = squaredReach(rangeOf(battle, id, hex));
  return crowd.filter((near) => squaredDistance(at, near.at) <= reach);
};

function sendBack(battle: Battle, { enemy }: Candidate, progress: number): void {
  enemy.progress = progress;
  enemy.heldBy = null;
  if (!battle.remembers) return;
  enemy.trail = [progress];
}

function swallow(battle: Battle, placed: PlacedDragon, { back }: Swallow, events: BattleEvent[]): boolean {
  const edible = inReachOf(battle, placed, livingEnemies(battle)).filter((prey) => {
    const { heavy, steady, dauntless } = enemies[prey.enemy.kind];
    return isWalking(prey) && !heavy && !steady && !dauntless && prey.enemy.progress >= back;
  });
  const [prey] = edible.sort((a, b) => a.remaining - b.remaining || a.enemy.id - b.enemy.id);
  if (!prey) return false;
  const { enemy } = prey;
  sendBack(battle, prey, enemy.progress - back);
  enemy.stunTicks = Math.max(enemy.stunTicks, DAZE);
  events.push({ type: 'swallow', dragon: placed.id, enemy: enemy.id, from: prey.at, at: enemyPosition(battle.level, enemy.progress, enemy.route) });
  return true;
}

function rewind(battle: Battle, placed: PlacedDragon, { ticks }: Rewind, events: BattleEvent[]): boolean {
  const crowd = inReachOf(battle, placed, livingEnemies(battle));
  const at = toPlane(placed.hex);
  const reach = squaredReach(rangeOf(battle, placed.id, placed.hex));
  const returns = crowd.map((late) => ({ late, past: pastOf(late.enemy, ticks) })).filter(({ late: { enemy }, past }) => enemy.progress - past >= WORTHWHILE_RETURN / (enemies[enemy.kind].steady ? 2 : 1));
  if (!returns.some(({ late, past }) => squaredDistance(at, enemyPosition(battle.level, past, late.enemy.route)) <= reach)) return false;
  for (const { late, past } of returns) sendBack(battle, late, past);
  events.push({ type: 'rewind', dragon: placed.id, targets: returns.map(({ late }) => late.enemy.id), from: returns.map(({ late }) => late.at), at: returns.map(({ late }) => enemyPosition(battle.level, late.enemy.progress, late.enemy.route)) });
  return true;
}

const beatOf = ({ wisps, swallows, rewinds }: DragonDefinition): number | undefined => wisps?.every ?? swallows?.every ?? rewinds?.every;

export const isTrickster = (dragon: DragonDefinition): boolean => beatOf(dragon) !== undefined;

export function tendTricks(battle: Battle, events: BattleEvent[]): void {
  if (battle.tricksters.length === 0) return;
  for (const placed of workersOf(battle, battle.tricksters)) {
    const own = definitionOf(battle, placed.id);
    const { wisps, swallows, rewinds } = own;
    if (placed.trick > 0) {
      placed.trick -= 1;
      continue;
    }
    if (isHalted(battle.level, placed.hex, battle.tick) && !isSheltered(battle, placed)) continue;
    const isDone = wisps ? layWisp(battle, placed, fireOf(own)) : swallows ? swallow(battle, placed, swallows, events) : rewind(battle, placed, rewinds!, events);
    if (isDone) placed.trick = beatOf(own)! - 1;
  }
}
