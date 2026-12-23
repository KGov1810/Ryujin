import type { Ranks } from './battle.ts';
import { recordPlan, scattered } from './bots.ts';
import { dragonIds, starterIds } from './dragons.ts';
import type { DragonId } from './dragons.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { neighbors } from './hex.ts';
import type { Hex } from './hex.ts';
import { forestEdge } from './levels.ts';
import type { Level } from './levels.ts';
import { MAX_RANK } from './progression.ts';
import { describeCard, levelOf, SANCTUARY } from './world.ts';

const TRAINING_EVERY = 10;
const STRIDE = 3;
const TEAM_SIZES = 7;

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

function referenceTeam(game: number): readonly DragonId[] {
  if (game % 2 === 0) return starterIds;
  return Array.from({ length: starterIds.length + (game % TEAM_SIZES) }, (_, i) => dragonIds[(game + i * STRIDE) % dragonIds.length]!);
}

function referenceRanks(game: number, team: readonly DragonId[]): Ranks {
  return Object.fromEntries(team.map((id, i) => [id, 1 + ((game * (6 * i + 1)) % MAX_RANK)]));
}

export function combineFingerprints(firstGame: number, count: number, start = EMPTY_FINGERPRINT): number {
  let combined = start;
  for (let game = firstGame; game < firstGame + count; game++) {
    const level = referenceLevel(game);
    const team = referenceTeam(game);
    const { battle } = recordPlan(level, game, scattered(level, game, team), { powers: true, calls: game % 4 < 2, ranks: referenceRanks(game, team) });
    combined = mix(combined, battle.fingerprint);
  }
  return combined;
}
