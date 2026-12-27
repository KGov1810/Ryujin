import { forest } from './forest.ts';
import type { Biome, WaveGroup } from './levels.ts';
import { marsh } from './marsh.ts';
import type { ChallengeId, RuleId } from './modifiers.ts';
import { reef } from './reef.ts';
import { storm } from './storm.ts';
import type { TerrainDefinition } from './terrains.ts';
import { ambush, group } from './threats.ts';
import type { Locals } from './threats.ts';
import { volcano } from './volcano.ts';

export interface BiomeRules {
  name: string;
  terrains: readonly TerrainDefinition[];
  relief: Readonly<Record<RuleId | 'none', number>>;
  strength: Readonly<Record<'den' | 'wanderer', number>>;
  locals: Locals;
  finale: readonly WaveGroup[];
  dare: ChallengeId;
  lava?: true;
}

export const biomeRules: Readonly<Record<Biome, BiomeRules>> = {
  forest: {
    name: 'La forêt',
    terrains: forest,
    relief: { none: 100, fog: 60, march: 87, pack: 101, twin: 97, famine: 99, fury: 91 },
    strength: { den: 132, wanderer: 124 },
    locals: {},
    finale: [group('huntsman', 1, 1), group('swarm', 30, 26), group('soldier', 6, 110)],
    dare: 'untangled',
  },
  marsh: {
    name: 'Le marais',
    terrains: marsh,
    relief: { none: 100, fog: 61, march: 88, pack: 99, twin: 96, famine: 101, fury: 87 },
    strength: { den: 122, wanderer: 119 },
    locals: {
      early: [group('cager', 1, 1), ambush('swarm', 8, 9)],
      middle: [group('cager', 2, 90), ambush('soldier', 6, 24)],
      late: [group('cager', 2, 90), ambush('soldier', 9, 20)],
      finale: [group('cager', 3, 80), ambush('soldier', 14, 16)],
    },
    finale: [group('apothecary', 1, 1), group('swarm', 16, 50), group('cager', 2, 260), ambush('soldier', 8, 110)],
    dare: 'apart',
  },
  reef: {
    name: 'Le récif',
    terrains: reef,
    relief: { none: 99, fog: 58, march: 87, pack: 97, twin: 95, famine: 101, fury: 89 },
    strength: { den: 135, wanderer: 130 },
    locals: { early: [group('diver', 3, 40)], middle: [group('diver', 5, 34)], late: [group('diver', 7, 28)], finale: [group('diver', 10, 24)] },
    finale: [group('harpooner', 1, 1), group('swarm', 16, 50), group('diver', 8, 90)],
    dare: 'ashore',
  },
  volcano: {
    name: 'Le volcan',
    terrains: volcano,
    relief: { none: 100, fog: 56, march: 86, pack: 97, twin: 99, famine: 99, fury: 98 },
    strength: { den: 130, wanderer: 123 },
    locals: { early: [group('plated', 2, 60)], middle: [group('plated', 4, 44)], late: [group('plated', 6, 36)], finale: [group('plated', 8, 32)] },
    finale: [group('smith', 1, 1), group('swarm', 20, 40), group('soldier', 8, 90)],
    dare: 'unforged',
    lava: true,
  },
  storm: {
    name: 'Le ciel d’orage',
    terrains: storm,
    relief: { none: 100, fog: 61, march: 90, pack: 99, twin: 94, famine: 99, fury: 93 },
    strength: { den: 135, wanderer: 130 },
    locals: { early: [group('balloon', 1, 1)], middle: [group('balloon', 2, 120)], late: [group('balloon', 3, 90)], finale: [group('balloon', 5, 80)] },
    finale: [group('commodore', 1, 1), group('swarm', 16, 50), group('balloon', 3, 260)],
    dare: 'cloudless',
  },
};
