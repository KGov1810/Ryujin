export type DragonId = 'okibi' | 'shizuku' | 'hibana' | 'ishigaki' | 'wakaba' | 'hayate' | 'tsurara' | 'dokunuma' | 'kurogane' | 'tsukikage' | 'sango';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface Burn {
  damage: number;
  ticks: number;
}

export interface Slow {
  percent: number;
  ticks: number;
}

export interface Poison {
  damage: number;
  ticks: number;
  stacks: number;
}

export interface Touch {
  damage: number;
  burn?: Burn;
  slow?: Slow;
  poison?: Poison;
  stun?: number;
  push?: number;
  pierces?: true;
}

export interface Growth {
  radius: number;
  ticks: number;
  every: number;
  damage: number;
}

export interface PowerDefinition extends Touch {
  name: string;
  cost: number;
  recharge: number;
  range?: number;
  strikes?: number;
  grounded?: true;
  wall?: number;
  thorns?: { cells: number; growth: Growth };
  haste?: { percent: number; ticks: number };
}

export interface DragonDefinition extends Touch {
  id: DragonId;
  name: string;
  rarity: Rarity;
  cost: number;
  range: number;
  cooldown: number;
  cone?: true;
  bounce?: number;
  around?: true;
  splash?: number;
  line?: number;
  grounded?: true;
  holds?: number;
  aura?: number;
  thorns?: Growth;
  rhythm?: { every: number; stun?: number; push?: number };
  power: PowerDefinition;
}

export const dragons: Readonly<Record<DragonId, DragonDefinition>> = {
  okibi: {
    id: 'okibi',
    name: 'Okibi',
    rarity: 'common',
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
    rarity: 'common',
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
    rarity: 'common',
    cost: 3,
    range: 3,
    damage: 30,
    cooldown: 22,
    bounce: 2,
    power: { name: 'Orage', cost: 12, recharge: 360, damage: 140, strikes: 8 },
  },
  ishigaki: {
    id: 'ishigaki',
    name: 'Ishigaki',
    rarity: 'common',
    cost: 2,
    range: 1,
    damage: 34,
    cooldown: 24,
    around: true,
    holds: 2,
    power: { name: 'Rempart', cost: 8, recharge: 300, damage: 0, range: 2, grounded: true, wall: 80 },
  },
  wakaba: {
    id: 'wakaba',
    name: 'Wakaba',
    rarity: 'common',
    cost: 3,
    range: 3,
    damage: 0,
    cooldown: 30,
    grounded: true,
    thorns: { radius: 1000, ticks: 60, every: 10, damage: 13 },
    power: { name: 'Jungle', cost: 10, recharge: 300, damage: 0, range: 3, grounded: true, thorns: { cells: 8, growth: { radius: 1000, ticks: 120, every: 10, damage: 20 } } },
  },
  hayate: {
    id: 'hayate',
    name: 'Hayate',
    rarity: 'common',
    cost: 4,
    range: 5,
    damage: 96,
    cooldown: 20,
    rhythm: { every: 5, push: 1000 },
    power: { name: 'Cyclone', cost: 10, recharge: 300, damage: 30, range: 5, push: 3000 },
  },
  tsurara: {
    id: 'tsurara',
    name: 'Tsurara',
    rarity: 'uncommon',
    cost: 5,
    range: 3,
    damage: 105,
    cooldown: 16,
    rhythm: { every: 4, stun: 20 },
    power: { name: 'Blizzard', cost: 14, recharge: 360, damage: 60, range: 4, stun: 60 },
  },
  dokunuma: {
    id: 'dokunuma',
    name: 'Dokunuma',
    rarity: 'uncommon',
    cost: 5,
    range: 2,
    damage: 10,
    cooldown: 60,
    splash: 1300,
    poison: { damage: 1, ticks: 80, stacks: 1 },
    power: { name: 'Peste', cost: 12, recharge: 360, damage: 20, range: 4, poison: { damage: 1, ticks: 160, stacks: 5 } },
  },
  kurogane: {
    id: 'kurogane',
    name: 'Kurogane',
    rarity: 'uncommon',
    cost: 5,
    range: 1,
    damage: 44,
    cooldown: 34,
    around: true,
    pierces: true,
    stun: 10,
    power: { name: 'Séisme', cost: 12, recharge: 360, damage: 110, range: 3, stun: 30, pierces: true },
  },
  tsukikage: {
    id: 'tsukikage',
    name: 'Tsukikage',
    rarity: 'uncommon',
    cost: 5,
    range: 3,
    damage: 135,
    cooldown: 22,
    aura: 15,
    power: { name: 'Éclipse', cost: 14, recharge: 480, damage: 0, haste: { percent: 100, ticks: 120 } },
  },
  sango: {
    id: 'sango',
    name: 'Sango',
    rarity: 'uncommon',
    cost: 6,
    range: 4,
    damage: 113,
    cooldown: 32,
    line: 900,
    power: { name: 'Tsunami', cost: 14, recharge: 420, damage: 110, grounded: true },
  },
};

export const dragonIds = Object.keys(dragons) as DragonId[];

export const starterIds: readonly DragonId[] = ['okibi', 'shizuku', 'hibana'];

export const POISON_LIMIT = 5;
