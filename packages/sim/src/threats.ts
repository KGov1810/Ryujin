import type { EnemyKind } from './enemies.ts';
import type { WaveGroup } from './levels.ts';
import type { Random } from './random.ts';

export type ThreatId = 'horde' | 'stampede' | 'raid' | 'siege';

type Stage = 'opening' | 'early' | 'middle' | 'late' | 'finale';

export const FIRST_RAID = 3;
export const arrivals = { bearer: 3, healer: 5, huntsman: 6, colossus: 7, berserker: 10 } as const satisfies Partial<Record<EnemyKind, number>>;

export type Locals = Readonly<Partial<Record<Stage, readonly WaveGroup[]>>>;

export const group = (enemy: EnemyKind, count: number, every: number): WaveGroup => ({ enemy, count, every });

export const ambush = (enemy: EnemyKind, count: number, every: number): WaveGroup => ({ enemy, count, every, ambush: true });

const templates: Readonly<Record<ThreatId, Record<Stage, WaveGroup[][]>>> = {
  horde: {
    opening: [[group('swarm', 15, 10)]],
    early: [[group('swarm', 24, 8)]],
    middle: [[group('swarm', 36, 6)], [group('swarm', 30, 6), group('soldier', 6, 30)]],
    late: [[group('swarm', 42, 5), group('runner', 6, 24)], [group('swarm', 45, 5)]],
    finale: [[group('swarm', 60, 4), group('soldier', 10, 20)]],
  },
  stampede: {
    opening: [[group('runner', 5, 34)]],
    early: [[group('runner', 9, 24)]],
    middle: [[group('runner', 14, 16)], [group('runner', 10, 18), group('swarm', 12, 8)]],
    late: [[group('runner', 20, 11)], [group('runner', 16, 12), group('soldier', 8, 24)]],
    finale: [[group('runner', 28, 8), group('soldier', 8, 24)]],
  },
  raid: {
    opening: [[group('glider', 4, 50)]],
    early: [[group('glider', 6, 36)]],
    middle: [[group('glider', 10, 24)], [group('glider', 8, 26), group('soldier', 6, 30)]],
    late: [[group('glider', 14, 18)], [group('glider', 12, 20), group('runner', 6, 24)]],
    finale: [[group('glider', 20, 13), group('swarm', 18, 8)]],
  },
  siege: {
    opening: [[group('soldier', 6, 40)]],
    early: [[group('soldier', 9, 30)]],
    middle: [[group('soldier', 12, 22)], [group('soldier', 10, 22), group('runner', 4, 40)]],
    late: [[group('soldier', 18, 16)], [group('soldier', 15, 18), group('swarm', 12, 8)]],
    finale: [[group('soldier', 24, 12), group('runner', 6, 24)]],
  },
};

function stageOf(index: number, last: number): Stage {
  if (index === 0) return 'opening';
  if (index === last) return 'finale';
  if (index * 7 >= last * 4) return 'late';
  return index === 1 ? 'early' : 'middle';
}

function reinforce(threat: ThreatId, stage: Stage, difficulty: number, random: Random): WaveGroup[] {
  const heavy = threat === 'siege';
  const groups: WaveGroup[] = [];
  if (difficulty >= arrivals.bearer && (stage === 'late' || stage === 'finale' || (heavy && stage === 'middle'))) groups.push(group('bearer', heavy ? 6 : 3, heavy ? 34 : 60));
  if (difficulty >= arrivals.healer && (stage === 'finale' || (stage === 'late' && (heavy || random.below(2) === 0)))) groups.push(group('healer', heavy ? 3 : 2, 70));
  if (difficulty >= arrivals.colossus && stage === 'finale') groups.push(group('colossus', heavy ? 3 : 1, 110));
  if (difficulty >= arrivals.berserker && stage !== 'opening' && stage !== 'early') groups.push(group('berserker', { middle: 1, late: 2, finale: 4 }[stage], 50));
  return groups;
}

export function threatensFrom(difficulty: number): ThreatId[] {
  return difficulty < FIRST_RAID ? ['horde', 'stampede', 'siege'] : ['horde', 'stampede', 'raid', 'siege'];
}

export function groupsOf(threat: ThreatId, index: number, last: number, difficulty: number, random: Random, locals: Locals = {}): WaveGroup[] {
  const stage = stageOf(index, last);
  const choices = templates[threat][stage];
  return [...choices[random.below(choices.length)]!, ...reinforce(threat, stage, difficulty, random), ...(locals[stage] ?? [])];
}
