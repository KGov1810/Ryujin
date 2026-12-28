import type { Battle, BattleEvent, Fighter, Hex, Level, PowerCheck, PlacementCheck, Recording, Roster, Seat, SoulId } from '@ryujin/sim';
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
  restart(seed: number, ranks: Roster<number>, fusions?: Roster<number>, souls?: Roster<SoulId>, seat?: Seat): void;
  resize(width: number, height: number, insets: Insets): void;
  showMap(shown: boolean): void;
  drag(dx: number, dy: number): void;
  zoomBy(factor: number): void;
  hexAt(clientX: number, clientY: number): Hex | null;
  screenOf(hex: Hex): { x: number; y: number };
  dragonAt(hex: Hex): Fighter | null;
  heldNear(clientX: number, clientY: number, reach: number): Fighter | null;
  aim(dragon: Fighter, hex: Hex | null): void;
  inspect(dragon: Fighter | null): void;
  clearAim(): void;
  follow(orders: Recording, until: number, speed: number): void;
  promise(dragon: Fighter, hex: Hex): void;
  place(dragon: Fighter, hex: Hex): PlacementCheck;
  retreat(dragon: Fighter): void;
  unleash(dragon: Fighter): PowerCheck;
  freeDragon(dragon: Fighter): boolean;
  callWave(): boolean;
  skip(ticks: number): void;
}

export interface Listener {
  changed(battle: Battle): void;
  event(event: BattleEvent): void;
  mark?(tick: number, fingerprint: number): void;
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
