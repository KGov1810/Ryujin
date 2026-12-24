import type { Ranks } from './battle.ts';
import { recordPlan, scattered } from './bots.ts';
import { dragonIds, starterIds } from './dragons.ts';
import type { DragonId } from './dragons.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { MAX_FUSIONS } from './gacha.ts';
import type { Fusions } from './gacha.ts';
import { neighbors } from './hex.ts';
import type { Hex } from './hex.ts';
import { forestEdge } from './levels.ts';
import type { Level } from './levels.ts';
import { MAX_RANK } from './progression.ts';
import { soulIds } from './souls.ts';
import type { Souls } from './souls.ts';
import { describeCard, levelOf, SANCTUARY } from './world.ts';

const TRAINING_EVERY = 10;
const STRIDE = 3;
const TEAM_SIZES = 7;
const SOULS_EVERY = 4;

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

const isMixed = (game: number): boolean => game % 2 === 1;

function referenceTeam(game: number): readonly DragonId[] {
  if (!isMixed(game)) return starterIds;
  return Array.from({ length: starterIds.length + (game % TEAM_SIZES) }, (_, i) => dragonIds[(game + i * STRIDE) % dragonIds.length]!);
}

function referenceRanks(game: number, team: readonly DragonId[]): Ranks {
  return Object.fromEntries(team.map((id, i) => [id, 1 + ((game * (6 * i + 1)) % MAX_RANK)]));
}

function referenceFusions(game: number, team: readonly DragonId[]): Fusions {
  if (!isMixed(game)) return {};
  return Object.fromEntries(team.map((id, i) => [id, (Math.trunc(game / 2) + i) % (MAX_FUSIONS + 1)]));
}

function referenceSouls(game: number, team: readonly DragonId[]): Souls {
  if (game % SOULS_EVERY !== 1) return {};
  return Object.fromEntries(team.map((id, i) => [id, soulIds[(Math.trunc(game / SOULS_EVERY) + i) % soulIds.length]!]));
}

export function combineFingerprints(firstGame: number, count: number, start = EMPTY_FINGERPRINT): number {
  let combined = start;
  for (let game = firstGame; game < firstGame + count; game++) {
    const level = referenceLevel(game);
    const team = referenceTeam(game);
    const { battle } = recordPlan(level, game, scattered(level, game, team), { powers: true, calls: game % 4 < 2, ranks: referenceRanks(game, team), fusions: referenceFusions(game, team), souls: referenceSouls(game, team) });
    combined = mix(combined, battle.fingerprint);
  }
  return combined;
}
