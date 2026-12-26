export type EnemyKind = 'soldier' | 'swarm' | 'runner' | 'glider' | 'bearer' | 'healer' | 'colossus' | 'huntsman' | 'cager' | 'apothecary';

export interface Net {
  every: number;
  hold: number;
}

export const NET: Net = { every: 240, hold: 100 };

export interface Vial {
  every: number;
  range: number;
  least: number;
  ticks: number;
  percent: number;
}

export const VIAL: Vial = { every: 200, range: 1, least: 2, ticks: 160, percent: 75 };

export interface EnemyDefinition {
  kind: EnemyKind;
  health: number;
  speed: number;
  damage: number;
  energy: number;
  killsPerEnergy: number;
  flies?: boolean;
  armor?: number;
  heal?: { every: number; range: number; percent: number };
  net?: Net;
  vial?: Vial;
  brood?: { enemy: EnemyKind; count: number };
  heavy?: true;
  steady?: true;
}

export const enemies: Readonly<Record<EnemyKind, EnemyDefinition>> = {
  soldier: { kind: 'soldier', health: 100, speed: 40, damage: 1, energy: 1, killsPerEnergy: 1 },
  swarm: { kind: 'swarm', health: 30, speed: 50, damage: 1, energy: 1, killsPerEnergy: 3 },
  runner: { kind: 'runner', health: 70, speed: 80, damage: 1, energy: 1, killsPerEnergy: 1 },
  glider: { kind: 'glider', health: 80, speed: 30, damage: 1, energy: 2, killsPerEnergy: 1, flies: true },
  bearer: { kind: 'bearer', health: 150, speed: 36, damage: 2, energy: 2, killsPerEnergy: 1, armor: 50 },
  healer: { kind: 'healer', health: 120, speed: 40, damage: 1, energy: 3, killsPerEnergy: 1, heal: { every: 40, range: 2, percent: 8 } },
  colossus: { kind: 'colossus', health: 600, speed: 24, damage: 5, energy: 5, killsPerEnergy: 1, heavy: true },
  huntsman: { kind: 'huntsman', health: 1400, speed: 17, damage: 20, energy: 15, killsPerEnergy: 1, net: NET, steady: true },
  cager: { kind: 'cager', health: 160, speed: 34, damage: 4, energy: 1, killsPerEnergy: 1, brood: { enemy: 'swarm', count: 4 } },
  apothecary: { kind: 'apothecary', health: 1000, speed: 17, damage: 20, energy: 15, killsPerEnergy: 1, vial: VIAL, steady: true },
};
