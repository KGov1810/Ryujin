import { describeCard, gainExperience, isSoulFound, levelOf, lowestRank, replay, rewardOf } from '@ryujin/sim';
import type { Battle, Below, EventId, Fusions, Hex, Progress, Ranks, Recording, Reward, Souls } from '@ryujin/sim';

export interface Expedition {
  hex: Hex;
  seed: number;
  ranks: Ranks;
  fusions: Fusions;
  souls: Souls;
  event: EventId | null;
}

export function replayExpedition({ hex, seed, ranks, fusions, souls, event }: Expedition, recording: Recording): Battle {
  return replay(levelOf(describeCard(hex, event)), seed, ranks, recording, fusions, souls);
}

export interface Gains extends Reward {
  soul: boolean;
  event: EventId | null;
}

export function gainsOf({ hex, event }: Expedition, battle: Battle, below: Below): Gains {
  return { soul: isSoulFound(below, event), event, ...rewardOf(describeCard(hex, event), battle) };
}

export function growDragon(dragon: Progress, experience: number, playerRank: number): Progress {
  const lowest = lowestRank(playerRank);
  const grown = gainExperience(dragon, experience, playerRank);
  return grown.rank < lowest ? { rank: lowest, experience: 0 } : grown;
}
