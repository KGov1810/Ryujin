import type { DragonId, Hex, Progress, Ranks, Recording } from '@ryujin/sim';

export interface DragonProgress extends Progress {
  id: DragonId;
}

export interface Player extends Progress {
  name: string;
  shards: number;
  dragons: DragonProgress[];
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
  hex: Hex;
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
  | 'unreachable'
  | 'wait';
