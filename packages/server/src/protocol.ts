import type { Command, Crew, DailyEvent, DailyQuest, DragonId, EventId, Fate, Feats, Fusions, Hex, LessonStep, PrizeId, Progress, Ranks, Rarity, Recording, Seat, SoulId, Souls, TipId } from '@ryujin/sim';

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

export interface DailyProgress extends DailyQuest {
  progress: number;
}

export interface QuestLog {
  daily: DailyProgress[];
  feats: Feats;
  done: string[];
  news: { count: number; shards: number };
}

export interface QuestStep {
  id: string;
  progress: number;
  goal: number;
  shards: number;
  souls: number;
}

export interface Spin {
  prize: PrizeId;
  shards: number;
  experience: number;
  draws: Draw[];
  isSoulGifted: boolean;
}

export interface Wheel {
  day: number;
  spins: number;
  spin: Spin | null;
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
  quests: QuestLog;
  lesson: LessonStep | null;
  tips: TipId[];
  eventsEndIn: number;
  wheel?: Wheel;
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
  quests: QuestStep[];
  player: Player;
}

export interface FloorOutcome {
  floor: number;
  isFirst: boolean;
  experience: number;
  shards: number;
  quests: QuestStep[];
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

export interface LessonRequest {
  step: LessonStep;
}

export interface RenameRequest {
  name: string;
}

export interface TipRequest {
  tip: TipId;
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

export interface RoomRequest {
  rules: string;
  floor: number;
}

export interface RoomListing {
  code: string;
  floor: number;
  mates: Pick<Mate, 'name' | 'isHere'>[];
  isFighting: boolean;
}

export interface Mate {
  name: string;
  rank: number;
  team: DragonId[];
  isReady: boolean;
  isHere: boolean;
  best: number;
}

export interface RoomState {
  code: string;
  floor: number;
  mates: Mate[];
  you: number;
  isFighting: boolean;
}

export type WishKind = 'wave' | 'pace';

export type LiveOrder = Recording[number] & { seat: Seat };

export interface LiveBattle {
  id: string;
  floor: number;
  seed: number;
  crew: Crew;
  names: string[];
  seat: Seat;
  orders: LiveOrder[];
  until: number;
  speed: number;
}

export type RoomNews =
  | { type: 'room'; room: RoomState }
  | { type: 'battle'; battle: LiveBattle }
  | { type: 'beat'; orders: LiveOrder[]; until: number; speed: number }
  | { type: 'end'; battle: string; status: 'won' | 'lost' }
  | { type: 'gains'; battle: string; outcome: FloorOutcome }
  | { type: 'wish'; kind: WishKind; seat: Seat; yes: Seat[]; left: number }
  | { type: 'wished'; kind: WishKind; seat: Seat; ending: 'granted' | 'refused' | 'late' | 'gone' }
  | { type: 'refused'; error: ErrorCode };

export type RoomOrder =
  | { type: 'floor'; floor: number }
  | { type: 'team'; team: DragonId[]; isReady: boolean }
  | { type: 'start'; team: DragonId[] }
  | { type: 'leave' }
  | { type: 'heard'; battle: string }
  | { type: 'act'; command: Command }
  | { type: 'ask'; kind: WishKind }
  | { type: 'answer'; kind: WishKind; isYes: boolean }
  | { type: 'slow' }
  | { type: 'mark'; tick: number; fingerprint: number };

export type ErrorCode =
  | 'battle'
  | 'busy'
  | 'closed'
  | 'code'
  | 'crowded'
  | 'elsewhere'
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
  | 'room'
  | 'sealed'
  | 'shards'
  | 'signed-out'
  | 'soul'
  | 'taken'
  | 'team'
  | 'unknown'
  | 'unreachable'
  | 'wait';
