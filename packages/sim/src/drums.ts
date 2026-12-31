import type { Battle, BattleEvent, PlacedDragon } from './battle.ts';
import { doubled, ensouled, isLucky } from './blows.ts';
import { isNear, workersOf } from './company.ts';
import { definitionOf } from './fusions.ts';
import { squaredDistance, squaredReach, toPlane } from './hex.ts';
import { rangeOf } from './reach.ts';
import { soulOf } from './souls.ts';
import type { Candidate } from './targets.ts';
import { wound } from './wounds.ts';

export const ROLL = 12;

function strike(battle: Battle, placed: PlacedDragon, damage: number, crowd: readonly Candidate[], events: BattleEvent[]): void {
  const at = toPlane(placed.hex);
  const reach = squaredReach(rangeOf(battle, placed.id, placed.hex));
  const targets = crowd.filter((near) => near.enemy.health > 0 && squaredDistance(at, near.at) <= reach);
  if (targets.length === 0) return;
  const beat = ensouled(battle, placed.id, { damage });
  const blow = isLucky(battle, soulOf(battle, placed.id).doubling) ? doubled(beat) : beat;
  for (const { enemy } of targets) wound(battle, placed, enemy, blow);
  events.push({ type: 'drum', dragon: placed.id, targets: targets.map(({ enemy }) => enemy.id), at: targets.map((target) => target.at) });
}

export function keepBeat(battle: Battle, { hex }: PlacedDragon, crowd: readonly Candidate[], events: BattleEvent[]): void {
  if (battle.drummers.length === 0) return;
  for (const drummer of workersOf(battle, battle.drummers)) {
    const drums = definitionOf(battle, drummer.id).drums!;
    if (!isNear(drummer.hex, hex, drums.radius)) continue;
    drummer.beats += 1;
    if (drummer.beats < drums.every) continue;
    drummer.beats = 0;
    strike(battle, drummer, drums.damage, crowd, events);
  }
}

export function roll(battle: Battle, placed: PlacedDragon, crowd: readonly Candidate[], events: BattleEvent[]): void {
  placed.rolling -= 1;
  if (placed.rolling % ROLL === 0) strike(battle, placed, definitionOf(battle, placed.id).drums!.damage, crowd, events);
}
