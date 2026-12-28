import type { Battle, BattleEvent, Level, Recording } from '@ryujin/sim';
import type { Game } from '../game.ts';
import type { MapSight } from '../scene/map-sight.ts';
import type { Rises } from '../scene/stands.ts';
import type { Listener, Rates } from './play.ts';
import type { View } from './view.ts';

type Call<T> = { [K in keyof T]: T[K] extends (...args: infer A) => unknown ? readonly [K, ...A] : never }[keyof T];

export type GameCall = Call<Pick<Game, 'open' | 'restart' | 'resize' | 'showMap' | 'drag' | 'zoomBy' | 'aim' | 'inspect' | 'clearAim' | 'place' | 'retreat' | 'unleash' | 'freeDragon' | 'callWave' | 'follow' | 'promise' | 'skip'>>;
export type MapCall = Call<Pick<MapSight, 'explore' | 'welcome' | 'select' | 'glideTo' | 'resize' | 'drag' | 'zoomBy'>>;

export interface Opening {
  canvas: OffscreenCanvas;
  density: number;
  level: Level;
  isCalm: boolean;
}

export type Order =
  | { game: GameCall }
  | { map: MapCall }
  | { pace: { paused: boolean; speed: number } }
  | { view: View }
  | { isCalm: boolean }
  | { isAwake: boolean };

export interface News {
  round: number;
  battle: Omit<Battle, 'level'>;
  recorded: Recording;
  events: BattleEvent[];
}

export type Report =
  | { isAble: boolean }
  | { failure: string }
  | { news: News }
  | { mark: Parameters<NonNullable<Listener['mark']>> }
  | { sanctuary: Parameters<Listener['sanctuary']>[0] }
  | { isLost: boolean }
  | { rises: Rises }
  | { rates: Rates };
