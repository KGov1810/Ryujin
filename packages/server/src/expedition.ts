import { describeCard, gainExperience, levelOf, lowestRank, replay } from '@ryujin/sim';
import type { Battle, Fusions, Hex, Progress, Ranks, Recording, Souls } from '@ryujin/sim';

export interface Expedition {
  hex: Hex;
  seed: number;
  ranks: Ranks;
  fusions: Fusions;
  souls: Souls;
}

export function replayExpedition({ hex, seed, ranks, fusions, souls }: Expedition, recording: Recording): Battle {
  return replay(levelOf(describeCard(hex)), seed, ranks, recording, fusions, souls);
}

export function growDragon(dragon: Progress, experience: number, playerRank: number): Progress {
  const lowest = lowestRank(playerRank);
  const grown = gainExperience(dragon, experience, playerRank);
  return grown.rank < lowest ? { rank: lowest, experience: 0 } : grown;
}
