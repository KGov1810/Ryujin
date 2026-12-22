export type EnemyKind = 'soldier' | 'swarm' | 'runner';

export interface EnemyDefinition {
  kind: EnemyKind;
  health: number;
  speed: number;
  damage: number;
  energy: number;
  killsPerEnergy: number;
}

export const enemies: Readonly<Record<EnemyKind, EnemyDefinition>> = {
  soldier: { kind: 'soldier', health: 100, speed: 40, damage: 1, energy: 1, killsPerEnergy: 1 },
  swarm: { kind: 'swarm', health: 30, speed: 50, damage: 1, energy: 1, killsPerEnergy: 3 },
  runner: { kind: 'runner', health: 70, speed: 80, damage: 1, energy: 1, killsPerEnergy: 1 },
};
