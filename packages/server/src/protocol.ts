import type { DailyEvent, DragonId, EventId, Fate, Fusions, Hex, Progress, Ranks, Rarity, Recording, SoulId, Souls } from '@ryujin/sim';

export interface DragonProgress extends Progress {
  id: DragonId;
  fusions: number;
  spares: number;
}

export interface OwnedSoul {
  id: number;
  soul: SoulId;
  dragon: DragonId | null;
}

export interface Player extends Progress {
  name: string;
  shards: number;
  dragons: DragonProgress[];
  team: DragonId[];
  sealed: number;
  souls: OwnedSoul[];
  won: [number, number][];
  events: DailyEvent[];
  eventsEndIn: number;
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
  souls: Souls;
  hex: Hex;
  event: EventId | null;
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

export interface Opening {
  player: Player;
  souls: OwnedSoul[];
}

export interface Chronicle {
  total: number;
  byRarity: Record<Rarity, number>;
  last: Draw[];
}

export interface Outcome {
  won: boolean;
  challenge: boolean;
  soul: boolean;
  event: EventId | null;
  experience: number;
  shards: number;
  player: Player;
}

export interface Welcome {
  player: Player;
  recovery: string;
}

export interface JoinRequest {
  id: string;
  invite: string;
  name: string;
}

export interface StartRequest {
  rules: string;
  hex: Hex;
  event: EventId | null;
  team: DragonId[];
}

export interface SummonRequest {
  id: string;
  count: number;
}

export interface FusionRequest {
  dragon: DragonId;
}

export interface OpenRequest {
  id: string;
  count: number;
}

export interface WearRequest {
  dragon: DragonId;
  soul: number | null;
}

export interface RecycleRequest {
  soul: number;
}

export interface FinishRequest {
  rules: string;
  recording: Recording;
}

export type ErrorCode =
  | 'battle'
  | 'closed'
  | 'code'
  | 'event'
  | 'full'
  | 'fusion'
  | 'internal'
  | 'invite'
  | 'member'
  | 'name'
  | 'origin'
  | 'outdated'
  | 'request'
  | 'sealed'
  | 'shards'
  | 'signed-out'
  | 'soul'
  | 'taken'
  | 'team'
  | 'unknown'
  | 'unreachable'
  | 'wait';
