import type { Battle, BattleEvent } from './battle.ts';
import { definitionOf } from './fusions.ts';

export function relight(battle: Battle, events: BattleEvent[]): boolean {
  if (battle.isRelit || battle.isToppled) return false;
  const phoenix = battle.dragons.find(({ id }) => definitionOf(battle, id).revives);
  if (!phoenix) return false;
  battle.isRelit = true;
  battle.lives = Math.min(battle.level.lives, definitionOf(battle, phoenix.id).revives!);
  events.push({ type: 'revive', dragon: phoenix.id });
  return true;
}
