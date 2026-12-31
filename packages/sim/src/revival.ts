import type { Battle, BattleEvent, PlacedDragon } from './battle.ts';
import { definitionOf } from './fusions.ts';

export function relight(battle: Battle, events: BattleEvent[]): boolean {
  if (battle.isRelit || battle.isToppled) return false;
  const livesOf = ({ id }: PlacedDragon): number => definitionOf(battle, id).revives ?? 0;
  const [phoenix] = battle.dragons.toSorted((a, b) => livesOf(b) - livesOf(a));
  if (!phoenix || livesOf(phoenix) === 0) return false;
  battle.isRelit = true;
  battle.lives = Math.min(battle.level.lives, livesOf(phoenix));
  events.push({ type: 'revive', dragon: phoenix.id });
  return true;
}
