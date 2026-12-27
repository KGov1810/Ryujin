export type RuleId = 'fog' | 'march' | 'pack' | 'twin' | 'famine' | 'fury';

export type ChallengeId = 'untouched' | 'steadfast' | 'powerful' | 'burst' | 'duo' | 'swift' | 'grounded' | 'toppled' | 'untangled' | 'apart' | 'ashore' | 'unforged' | 'cloudless';

export interface RuleDefinition {
  range: number;
  speed: number;
  health: number;
  powerCost: number;
  energy: number;
  swarm: number;
  experience: number;
  shards: number;
}

const neutral: RuleDefinition = { range: 0, speed: 100, health: 100, powerCost: 100, energy: 0, swarm: 1, experience: 0, shards: 0 };

export const rules: Readonly<Record<RuleId, RuleDefinition>> = {
  fog: { ...neutral, range: -1, experience: 30 },
  march: { ...neutral, speed: 120, shards: 30 },
  pack: { ...neutral, swarm: 2, experience: 30 },
  twin: { ...neutral, experience: 30 },
  famine: { ...neutral, energy: -2, shards: 30 },
  fury: { ...neutral, powerCost: 70, health: 120 },
};

export const ruleIds = Object.keys(rules) as RuleId[];

export function ruleOf(rule: RuleId | undefined): RuleDefinition {
  return rule ? rules[rule] : neutral;
}

export const CHALLENGE_EXPERIENCE = 25;
export const POWERS_FOR_CHALLENGE = 5;
export const TARGETS_FOR_CHALLENGE = 8;
export const DRAGONS_FOR_CHALLENGE = 2;
export const CALLS_FOR_CHALLENGE = 3;
export const HOLD_FOR_CHALLENGE = 40;
export const SPLASHED_FOR_CHALLENGE = 2;
export const AWAY_FOR_CHALLENGE = 80;
export const FORGED_FOR_CHALLENGE = 3;
