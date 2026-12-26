import { forest } from './forest.ts';
import type { Biome, WaveGroup } from './levels.ts';
import { marsh } from './marsh.ts';
import type { ChallengeId, RuleId } from './modifiers.ts';
import type { TerrainDefinition } from './terrains.ts';
import { group } from './threats.ts';
import type { Locals } from './threats.ts';

export interface BiomeRules {
  name: string;
  terrains: readonly TerrainDefinition[];
  relief: Readonly<Record<RuleId | 'none', number>>;
  strength: Readonly<Record<'den' | 'wanderer', number>>;
  locals: Locals;
  finale: readonly WaveGroup[];
  dare: ChallengeId;
}

export const biomeRules: Readonly<Record<Biome, BiomeRules>> = {
  forest: {
    name: 'La forêt',
    terrains: forest,
    relief: { none: 100, fog: 62, march: 88, pack: 98, twin: 97, famine: 100, fury: 97 },
    strength: { den: 135, wanderer: 128 },
    locals: {},
    finale: [group('huntsman', 1, 1), group('swarm', 30, 26), group('soldier', 6, 110)],
    dare: 'untangled',
  },
  marsh: {
    name: 'Le marais',
    terrains: marsh,
    relief: { none: 97, fog: 74, march: 89, pack: 90, twin: 96, famine: 96, fury: 91 },
    strength: { den: 123, wanderer: 121 },
    locals: { early: [group('cager', 1, 1)], middle: [group('cager', 2, 90)], late: [group('cager', 3, 80)], finale: [group('cager', 4, 70)] },
    finale: [group('apothecary', 1, 1), group('swarm', 16, 50), group('cager', 3, 220)],
    dare: 'apart',
  },
};
