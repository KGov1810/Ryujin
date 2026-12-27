export type EnemyKind = 'soldier' | 'swarm' | 'runner' | 'glider' | 'bearer' | 'healer' | 'colossus' | 'huntsman' | 'cager' | 'apothecary' | 'diver' | 'harpooner' | 'plated' | 'smith' | 'balloon' | 'commodore' | 'berserker';

export interface Beat {
  first: number;
  every: number;
}

export interface Net extends Beat {
  hold: number;
}

export const NET: Net = { first: 240, every: 240, hold: 100 };

export interface Vial extends Beat {
  range: number;
  ticks: number;
  most: number;
  percent: number;
}

export const VIAL: Vial = { first: 80, every: 140, range: 1, ticks: 80, most: 240, percent: 75 };

export const HARPOON: Beat = { first: 100, every: 240 };

export interface Shell {
  hits: number;
  percent: number;
}

export const SHELL: Shell = { hits: 6, percent: 85 };

export interface Forge extends Beat {
  range: number;
  hits: number;
}

export const FORGE: Forge = { first: 60, every: 200, range: 2, hits: 4 };

export interface Dive {
  every: number;
  ticks: number;
}

export interface Drops {
  enemy: EnemyKind;
  every: number;
  most: number;
}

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
  harpoon?: Beat;
  forge?: Forge;
  dive?: Dive;
  shell?: Shell;
  drops?: Drops;
  brood?: { enemy: EnemyKind; count: number };
  heavy?: true;
  steady?: true;
  dauntless?: true;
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
  diver: { kind: 'diver', health: 110, speed: 40, damage: 1, energy: 1, killsPerEnergy: 1, dive: { every: 120, ticks: 50 } },
  harpooner: { kind: 'harpooner', health: 1100, speed: 17, damage: 20, energy: 15, killsPerEnergy: 1, harpoon: HARPOON, steady: true },
  plated: { kind: 'plated', health: 130, speed: 34, damage: 2, energy: 2, killsPerEnergy: 1, shell: SHELL },
  smith: { kind: 'smith', health: 1200, speed: 17, damage: 20, energy: 15, killsPerEnergy: 1, forge: FORGE, steady: true },
  balloon: { kind: 'balloon', health: 200, speed: 20, damage: 2, energy: 2, killsPerEnergy: 1, flies: true, drops: { enemy: 'soldier', every: 110, most: 4 } },
  commodore: { kind: 'commodore', health: 1000, speed: 9, damage: 20, energy: 15, killsPerEnergy: 1, flies: true, steady: true },
  berserker: { kind: 'berserker', health: 140, speed: 36, damage: 2, energy: 2, killsPerEnergy: 1, dauntless: true },
};
