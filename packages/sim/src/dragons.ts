export type DragonId = 'okibi' | 'shizuku' | 'hibana';

export interface DragonDefinition {
  id: DragonId;
  name: string;
  cost: number;
  range: number;
  damage: number;
  cooldown: number;
  cone?: boolean;
  bounce?: number;
  burn?: { damage: number; ticks: number };
  slow?: { percent: number; ticks: number };
}

export const dragons: Readonly<Record<DragonId, DragonDefinition>> = {
  okibi: { id: 'okibi', name: 'Okibi', cost: 3, range: 2, damage: 22, cooldown: 24, cone: true, burn: { damage: 1, ticks: 60 } },
  shizuku: { id: 'shizuku', name: 'Shizuku', cost: 3, range: 3, damage: 26, cooldown: 20, slow: { percent: 25, ticks: 40 } },
  hibana: { id: 'hibana', name: 'Hibana', cost: 3, range: 3, damage: 30, cooldown: 22, bounce: 2 },
};

export const dragonIds = Object.keys(dragons) as DragonId[];
