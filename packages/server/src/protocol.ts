import type { DragonId, Progress, Ranks, Recording } from '@ryujin/sim';

export interface DragonProgress extends Progress {
  id: DragonId;
}

export interface Player extends Progress {
  name: string;
  shards: number;
  dragons: DragonProgress[];
}

export interface Ticket {
  id: string;
  seed: number;
  ranks: Ranks;
}

export interface Outcome {
  won: boolean;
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

export interface FinishRequest {
  rules: string;
  recording: Recording;
}

export type ErrorCode =
  | 'battle'
  | 'closed'
  | 'code'
  | 'full'
  | 'internal'
  | 'invite'
  | 'member'
  | 'name'
  | 'origin'
  | 'outdated'
  | 'request'
  | 'signed-out'
  | 'taken'
  | 'unknown'
  | 'wait';
