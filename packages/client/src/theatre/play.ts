import type { Battle, BattleEvent, DragonId, Fusions, Hex, Level, PowerCheck, PlacementCheck, Ranks, Recording, Souls } from '@ryujin/sim';
import type { Insets } from '../scene/camera.ts';
import type { MapSight } from '../scene/map-sight.ts';
import type { View } from './view.ts';

export interface Play {
  readonly map: MapSight;
  readonly battle: Battle;
  readonly recording: Recording;
  speed: number;
  paused: boolean;
  open(level: Level): void;
  restart(seed: number, ranks: Ranks, fusions?: Fusions, souls?: Souls): void;
  resize(width: number, height: number, insets: Insets): void;
  showMap(shown: boolean): void;
  drag(dx: number, dy: number): void;
  zoomBy(factor: number): void;
  hexAt(clientX: number, clientY: number): Hex | null;
  screenOf(hex: Hex): { x: number; y: number };
  dragonAt(hex: Hex): DragonId | null;
  heldNear(clientX: number, clientY: number, reach: number): DragonId | null;
  aim(dragon: DragonId, hex: Hex | null): void;
  inspect(dragon: DragonId | null): void;
  clearAim(): void;
  place(dragon: DragonId, hex: Hex): PlacementCheck;
  retreat(dragon: DragonId): void;
  unleash(dragon: DragonId): PowerCheck;
  freeDragon(dragon: DragonId): boolean;
  callWave(): boolean;
  skip(ticks: number): void;
}

export interface Listener {
  changed(battle: Battle): void;
  event(event: BattleEvent): void;
  lost(): void;
  sanctuary(state: { isLoaded: boolean; isShown: boolean }): void;
}

export interface Rates {
  framesPerSecond: number;
  sharpness: number;
  isStill: boolean;
}

export interface Show {
  readonly game: Play;
  readonly isLost: boolean;
  readonly isReady: boolean;
  readonly rates: Rates;
  update(now: number, view: View): void;
}
