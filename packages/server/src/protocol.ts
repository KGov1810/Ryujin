import type { DragonId, Fate, Fusions, Hex, Progress, Ranks, Rarity, Recording } from '@ryujin/sim';

export interface DragonProgress extends Progress {
  id: DragonId;
  fusions: number;
  spares: number;
}

export interface Player extends Progress {
  name: string;
  shards: number;
  dragons: DragonProgress[];
  team: DragonId[];
  won: [number, number][];
}

export interface Friend {
  name: string;
  rank: number;
  hex: Hex | null;
}

export interface Ticket {
  id: string;
  seed: number;
  ranks: Ranks;
  fusions: Fusions;
  hex: Hex;
}

export interface Draw {
  dragon: DragonId;
  fate: Fate;
  shards: number;
  at: number;
}

export interface Summoning {
  player: Player;
  draws: Draw[];
}

export interface Chronicle {
  total: number;
  byRarity: Record<Rarity, number>;
  last: Draw[];
}

export interface Outcome {
  won: boolean;
  challenge: boolean;
  experience: number;
  shards: number;
  player: Player;
}

export interface Welcome {
  player: Player;
  recovery: string;
}

export interface JoinRequest {
  invite: string;
  name: string;
}

export interface StartRequest {
  rules: string;
  hex: Hex;
  team: DragonId[];
}

export interface SummonRequest {
  id: string;
  count: number;
}

export interface FusionRequest {
  dragon: DragonId;
}

export interface FinishRequest {
  rules: string;
  recording: Recording;
}

export type ErrorCode =
  | 'battle'
  | 'closed'
  | 'code'
  | 'full'
  | 'fusion'
  | 'internal'
  | 'invite'
  | 'member'
  | 'name'
  | 'origin'
  | 'outdated'
  | 'request'
  | 'shards'
  | 'signed-out'
  | 'taken'
  | 'team'
  | 'unknown'
  | 'unreachable'
  | 'wait';
