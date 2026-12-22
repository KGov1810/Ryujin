import type { Ranks } from './battle.ts';
import { recordPlan, scattered } from './bots.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { neighbors } from './hex.ts';
import type { Hex } from './hex.ts';
import { forestEdge } from './levels.ts';
import type { Level } from './levels.ts';
import { MAX_RANK } from './progression.ts';
import { describeCard, levelOf, SANCTUARY } from './world.ts';

const TRAINING_EVERY = 10;

export function spiral(index: number): Hex {
  let ring = 1;
  let left = index;
  while (left >= 6 * ring) {
    left -= 6 * ring;
    ring += 1;
  }
  const corners = neighbors(SANCTUARY);
  const from = corners[Math.trunc(left / ring)]!;
  const to = corners[(Math.trunc(left / ring) + 1) % corners.length]!;
  const along = left % ring;
  return { q: from.q * ring + (to.q - from.q) * along, r: from.r * ring + (to.r - from.r) * along };
}

function referenceLevel(game: number): Level {
  return game % TRAINING_EVERY === 0 ? forestEdge : levelOf(describeCard(spiral(game - 1)));
}

function referenceRanks(game: number): Ranks {
  return { okibi: 1 + (game % MAX_RANK), shizuku: 1 + ((game * 7) % MAX_RANK), hibana: 1 + ((game * 13) % MAX_RANK) };
}

export function combineFingerprints(firstGame: number, count: number, start = EMPTY_FINGERPRINT): number {
  let combined = start;
  for (let game = firstGame; game < firstGame + count; game++) {
    const level = referenceLevel(game);
    const { battle } = recordPlan(level, game, scattered(level, game), { powers: true, calls: game % 2 === 1, ranks: referenceRanks(game) });
    combined = mix(combined, battle.fingerprint);
  }
  return combined;
}
