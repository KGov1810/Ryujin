export type DragonId = 'okibi' | 'shizuku' | 'hibana';

export interface Burn {
  damage: number;
  ticks: number;
}

export interface Slow {
  percent: number;
  ticks: number;
}

export interface PowerDefinition {
  name: string;
  cost: number;
  recharge: number;
  damage: number;
  range?: number;
  strikes?: number;
  burn?: Burn;
  slow?: Slow;
}

export interface DragonDefinition {
  id: DragonId;
  name: string;
  cost: number;
  range: number;
  damage: number;
  cooldown: number;
  cone?: boolean;
  bounce?: number;
  burn?: Burn;
  slow?: Slow;
  power: PowerDefinition;
}

export const dragons: Readonly<Record<DragonId, DragonDefinition>> = {
  okibi: {
    id: 'okibi',
    name: 'Okibi',
    cost: 3,
    range: 2,
    damage: 22,
    cooldown: 24,
    cone: true,
    burn: { damage: 1, ticks: 60 },
    power: { name: 'Brasier', cost: 10, recharge: 300, damage: 90, range: 3, burn: { damage: 2, ticks: 80 } },
  },
  shizuku: {
    id: 'shizuku',
    name: 'Shizuku',
    cost: 3,
    range: 3,
    damage: 26,
    cooldown: 20,
    slow: { percent: 25, ticks: 40 },
    power: { name: 'Déluge', cost: 8, recharge: 300, damage: 40, range: 4, slow: { percent: 80, ticks: 80 } },
  },
  hibana: {
    id: 'hibana',
    name: 'Hibana',
    cost: 3,
    range: 3,
    damage: 30,
    cooldown: 22,
    bounce: 2,
    power: { name: 'Orage', cost: 12, recharge: 360, damage: 140, strikes: 8 },
  },
};

export const dragonIds = Object.keys(dragons) as DragonId[];
