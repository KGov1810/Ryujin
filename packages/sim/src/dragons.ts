export type DragonId = 'okibi' | 'shizuku' | 'hibana' | 'ishigaki' | 'wakaba' | 'hayate' | 'tsubame' | 'kinoko' | 'kiba' | 'tsurara' | 'dokunuma' | 'kurogane' | 'tsukikage' | 'sango' | 'sabi' | 'hotaru' | 'kumo' | 'renge' | 'kazan' | 'inazuma' | 'shikkoku' | 'kodama' | 'kitsunebi' | 'tatsuko' | 'ibuki' | 'mogura' | 'taiko' | 'mamori' | 'suigin' | 'ryusei' | 'gaikotsu' | 'kagami' | 'goshiki' | 'iai' | 'kogane' | 'nichirin' | 'kurayami' | 'enishi' | 'toki' | 'suzaku';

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

export interface Rust {
  armor: number;
  shell: number;
  ticks?: number;
}

export interface Mark {
  percent: number;
  ticks: number;
}

export interface Wisps {
  most: number;
  radius: number;
  every?: number;
  hold?: number;
}

export interface Spores {
  radius: number;
  damage: number;
  ticks: number;
}

export interface Halt {
  ticks: number;
  steady: number;
}

export interface Swallow {
  every: number;
  back: number;
}

export interface Rewind {
  every: number;
  ticks: number;
}

export interface Drum {
  every: number;
  radius: number;
  damage: number;
}

export interface Hoard {
  percent: number;
  limit: number;
}

export interface Refreshment {
  range: number;
  percent: number;
}

export interface Form {
  kills: number;
  range: number;
  damage: number;
}

export interface Molts {
  middle: Form;
  last: Form;
}

export interface Mends {
  kills: number;
  most: number;
}

export interface Binds {
  most: number;
  share: number;
  ticks: number;
}

export interface Touch {
  damage: number;
  aloft?: number;
  burn?: Burn;
  slow?: Slow;
  poison?: Poison;
  stun?: number;
  push?: number;
  pierces?: true;
  executes?: number;
  rust?: Rust;
  mark?: Mark;
  spores?: Spores;
  fresh?: number;
  halts?: Halt;
  prolongs?: true;
}

export interface Growth {
  kind?: 'thorns' | 'lava';
  radius: number;
  ticks: number;
  every: number;
  damage: number;
}

export interface Haunting {
  ticks: number;
  every: number;
  radius: number;
  damage: number;
}

export interface Rhythm extends Partial<Touch> {
  every: number;
  around?: true;
}

export type Breath = Pick<Touch, 'burn' | 'slow' | 'poison' | 'push'> & { bounce?: number; jumps?: number };

export interface Breaths {
  mixed: number;
  cycle: readonly Breath[];
}

export interface Rockfall {
  least: number;
  most: number;
  perEnemy: number;
  damage: number;
  delay: number;
}

export interface PowerDefinition extends Touch {
  name: string;
  cost: number;
  recharge: number;
  range?: number;
  strikes?: number;
  grounded?: true;
  wall?: number;
  thorns?: { cells: number; inReach?: true; growth: Growth };
  haste?: { percent: number; ticks: number };
  fury?: { percent: number; ticks: number };
  bloom?: number;
  bolts?: number;
  crush?: number;
  raises?: number;
  gathers?: true;
  rocks?: Rockfall;
  skyward?: number;
  wisps?: number;
  molt?: number;
  ward?: number;
  echoes?: number;
  binds?: Pick<Binds, 'share' | 'ticks'>;
  mightiest?: true;
  hastens?: number;
  rolls?: number;
  shelter?: number;
  heals?: number;
  coins?: true;
}

export interface FullyFused {
  cooldown?: number;
  holds?: number;
  aura?: number;
  harvest?: number;
  executes?: number;
  aloft?: number;
  slow?: Partial<Slow>;
  rust?: Partial<Rust>;
  mark?: Partial<Mark>;
  wisps?: Partial<Wisps>;
  spores?: Partial<Spores>;
  fresh?: number;
  refreshes?: Partial<Refreshment>;
  swallows?: Partial<Swallow>;
  drums?: Partial<Drum>;
  shelters?: number;
  breaths?: Partial<Pick<Breaths, 'mixed'>>;
  hoards?: Partial<Hoard>;
  rewinds?: Partial<Rewind>;
  revives?: number;
  molts?: { middle: Partial<Form>; last: Partial<Form> };
  mends?: Partial<Mends>;
  mirrors?: number;
  binds?: Partial<Binds>;
  rhythm?: Partial<Pick<Rhythm, 'push' | 'stun'>>;
  haunting?: Partial<Haunting>;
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
  jumps?: number;
  fade?: number;
  heads?: number;
  barrage?: { radius: number; strikes: number };
  beam?: { step: number; limit: number };
  harvest?: number;
  haunting?: Haunting;
  around?: true;
  splash?: number;
  line?: number;
  grounded?: true;
  holds?: number;
  aura?: number;
  thorns?: Growth;
  wisps?: Wisps;
  molts?: Molts;
  mends?: Mends;
  mirrors?: number;
  least?: number;
  binds?: Binds;
  mightiest?: true;
  refreshes?: Refreshment;
  swallows?: Swallow;
  drums?: Drum;
  shelters?: number;
  breaths?: Breaths;
  hoards?: Hoard;
  rewinds?: Rewind;
  revives?: number;
  rhythm?: Rhythm;
  fullyFused?: FullyFused;
  power: PowerDefinition;
}

export const dragons: Readonly<Record<DragonId, DragonDefinition>> = {
  okibi: {
    id: 'okibi',
    name: 'Okibi',
    rarity: 'common',
    cost: 3,
    range: 2,
    damage: 20,
    cooldown: 34,
    cone: true,
    burn: { damage: 0.3, ticks: 60 },
    power: { name: 'Brasier', cost: 10, recharge: 300, damage: 80, range: 3, burn: { damage: 1, ticks: 80 } },
  },
  shizuku: {
    id: 'shizuku',
    name: 'Shizuku',
    rarity: 'common',
    cost: 3,
    range: 3,
    damage: 25,
    cooldown: 8,
    slow: { percent: 25, ticks: 40 },
    fullyFused: { slow: { percent: 40 } },
    power: { name: 'Déluge', cost: 8, recharge: 300, damage: 70, range: 4, slow: { percent: 80, ticks: 80 } },
  },
  hibana: {
    id: 'hibana',
    name: 'Hibana',
    rarity: 'common',
    cost: 3,
    range: 3,
    damage: 32,
    cooldown: 13,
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
    fullyFused: { holds: 4 },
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
    thorns: { radius: 1000, ticks: 60, every: 10, damage: 6 },
    power: { name: 'Jungle', cost: 10, recharge: 300, damage: 0, range: 3, grounded: true, thorns: { cells: 8, growth: { radius: 1000, ticks: 120, every: 10, damage: 20 } } },
  },
  hayate: {
    id: 'hayate',
    name: 'Hayate',
    rarity: 'common',
    cost: 4,
    range: 5,
    damage: 110,
    cooldown: 20,
    rhythm: { every: 5, push: 1000 },
    fullyFused: { rhythm: { push: 2000 } },
    power: { name: 'Cyclone', cost: 10, recharge: 300, damage: 30, range: 5, push: 3000 },
  },
  tsubame: {
    id: 'tsubame',
    name: 'Tsubame',
    rarity: 'common',
    cost: 4,
    range: 4,
    damage: 122,
    cooldown: 18,
    aloft: 60,
    fullyFused: { aloft: 120 },
    power: { name: 'Piqué', cost: 10, recharge: 300, damage: 120, stun: 40, skyward: 3 },
  },
  kinoko: {
    id: 'kinoko',
    name: 'Kinoko',
    rarity: 'common',
    cost: 3,
    range: 2,
    damage: 45,
    cooldown: 16,
    spores: { radius: 1000, damage: 30, ticks: 60 },
    fullyFused: { spores: { damage: 45 } },
    power: { name: 'Sporée', cost: 10, recharge: 300, damage: 30, range: 4, spores: { radius: 1000, damage: 64, ticks: 120 } },
  },
  kiba: {
    id: 'kiba',
    name: 'Kiba',
    rarity: 'common',
    cost: 4,
    range: 2,
    damage: 224,
    cooldown: 20,
    mightiest: true,
    fresh: 40,
    fullyFused: { fresh: 80 },
    power: { name: 'Morsure', cost: 10, recharge: 300, damage: 600, range: 2, strikes: 1, mightiest: true },
  },
  tsurara: {
    id: 'tsurara',
    name: 'Tsurara',
    rarity: 'uncommon',
    cost: 5,
    range: 3,
    damage: 110,
    cooldown: 16,
    rhythm: { every: 4, stun: 20 },
    fullyFused: { rhythm: { stun: 30 } },
    power: { name: 'Blizzard', cost: 14, recharge: 360, damage: 60, range: 4, stun: 60 },
  },
  dokunuma: {
    id: 'dokunuma',
    name: 'Dokunuma',
    rarity: 'uncommon',
    cost: 5,
    range: 2,
    damage: 10,
    cooldown: 78,
    splash: 1300,
    poison: { damage: 0.6, ticks: 80, stacks: 1 },
    power: { name: 'Peste', cost: 12, recharge: 360, damage: 20, range: 4, poison: { damage: 0.8, ticks: 100, stacks: 3 } },
  },
  kurogane: {
    id: 'kurogane',
    name: 'Kurogane',
    rarity: 'uncommon',
    cost: 5,
    range: 1,
    damage: 36,
    cooldown: 34,
    around: true,
    pierces: true,
    stun: 10,
    power: { name: 'Séisme', cost: 12, recharge: 360, damage: 60, range: 3, stun: 30, pierces: true, rocks: { least: 4, most: 10, perEnemy: 2, damage: 40, delay: 20 } },
  },
  tsukikage: {
    id: 'tsukikage',
    name: 'Tsukikage',
    rarity: 'uncommon',
    cost: 5,
    range: 3,
    damage: 112,
    cooldown: 22,
    aura: 15,
    fullyFused: { aura: 25 },
    power: { name: 'Éclipse', cost: 14, recharge: 480, damage: 0, haste: { percent: 100, ticks: 120 } },
  },
  sango: {
    id: 'sango',
    name: 'Sango',
    rarity: 'uncommon',
    cost: 6,
    range: 4,
    damage: 43,
    cooldown: 32,
    line: 900,
    power: { name: 'Tsunami', cost: 14, recharge: 420, damage: 110, grounded: true },
  },
  sabi: {
    id: 'sabi',
    name: 'Sabi',
    rarity: 'uncommon',
    cost: 5,
    range: 3,
    damage: 78,
    cooldown: 18,
    rust: { armor: 10, shell: 3 },
    fullyFused: { rust: { armor: 20, shell: 6 } },
    power: { name: 'Rouille', cost: 12, recharge: 360, damage: 90, range: 4, rust: { armor: 100, shell: 100, ticks: 160 } },
  },
  hotaru: {
    id: 'hotaru',
    name: 'Hotaru',
    rarity: 'uncommon',
    cost: 5,
    range: 3,
    damage: 155,
    cooldown: 18,
    mark: { percent: 10, ticks: 60 },
    fullyFused: { mark: { percent: 25 } },
    power: { name: 'Lucioles', cost: 14, recharge: 420, damage: 0, mark: { percent: 30, ticks: 120 } },
  },
  kumo: {
    id: 'kumo',
    name: 'Kumo',
    rarity: 'uncommon',
    cost: 5,
    range: 3,
    damage: 220,
    cooldown: 20,
    wisps: { most: 3, radius: 800, every: 100, hold: 30 },
    fullyFused: { wisps: { most: 5 } },
    power: { name: 'Nid', cost: 14, recharge: 420, damage: 0, wisps: 6 },
  },
  renge: {
    id: 'renge',
    name: 'Renge',
    rarity: 'uncommon',
    cost: 5,
    range: 2,
    damage: 238,
    cooldown: 20,
    refreshes: { range: 2, percent: 30 },
    fullyFused: { refreshes: { percent: 50 } },
    power: { name: 'Éveil', cost: 12, recharge: 480, damage: 0, hastens: 120 },
  },
  kazan: {
    id: 'kazan',
    name: 'Kazan',
    rarity: 'rare',
    cost: 8,
    range: 2,
    damage: 22,
    cooldown: 39,
    splash: 1000,
    burn: { damage: 0.9, ticks: 60 },
    rhythm: { every: 6, damage: 66, around: true },
    power: { name: 'Magma', cost: 18, recharge: 480, damage: 0, range: 2, grounded: true, thorns: { cells: 20, inReach: true, growth: { kind: 'lava', radius: 1000, ticks: 160, every: 10, damage: 16 } } },
  },
  inazuma: {
    id: 'inazuma',
    name: 'Inazuma',
    rarity: 'rare',
    cost: 9,
    range: 5,
    damage: 42,
    cooldown: 26,
    bounce: 2,
    jumps: 4,
    fade: 15,
    power: { name: 'Foudre', cost: 18, recharge: 420, damage: 80, bolts: 20 },
  },
  shikkoku: {
    id: 'shikkoku',
    name: 'Shikkoku',
    rarity: 'rare',
    cost: 8,
    range: 3,
    damage: 140,
    cooldown: 18,
    executes: 12,
    fullyFused: { executes: 18 },
    power: { name: 'Fauche', cost: 18, recharge: 420, damage: 0, executes: 30 },
  },
  kodama: {
    id: 'kodama',
    name: 'Kodama',
    rarity: 'rare',
    cost: 7,
    range: 3,
    damage: 125,
    cooldown: 18,
    harvest: 1,
    fullyFused: { harvest: 2 },
    power: { name: 'Floraison', cost: 12, recharge: 480, damage: 0, bloom: 120 },
  },
  kitsunebi: {
    id: 'kitsunebi',
    name: 'Kitsunebi',
    rarity: 'rare',
    cost: 7,
    range: 3,
    damage: 86,
    cooldown: 80,
    wisps: { most: 5, radius: 1800 },
    fullyFused: { wisps: { most: 8 } },
    power: { name: 'Procession', cost: 16, recharge: 480, damage: 0, wisps: 10 },
  },
  tatsuko: {
    id: 'tatsuko',
    name: 'Tatsuko',
    rarity: 'rare',
    cost: 6,
    range: 2,
    damage: 66,
    cooldown: 18,
    molts: { middle: { kills: 10, range: 3, damage: 116 }, last: { kills: 30, range: 4, damage: 184 } },
    fullyFused: { molts: { middle: { kills: 6 }, last: { kills: 18 } } },
    power: { name: 'Mue', cost: 14, recharge: 480, damage: 0, molt: 200 },
  },
  ibuki: {
    id: 'ibuki',
    name: 'Ibuki',
    rarity: 'rare',
    cost: 8,
    range: 3,
    damage: 148,
    cooldown: 20,
    mends: { kills: 20, most: 5 },
    fullyFused: { mends: { kills: 12 } },
    power: { name: 'Barrière', cost: 16, recharge: 480, damage: 0, ward: 100 },
  },
  mogura: {
    id: 'mogura',
    name: 'Mogura',
    rarity: 'rare',
    cost: 7,
    range: 3,
    damage: 195,
    cooldown: 20,
    swallows: { every: 200, back: 4000 },
    fullyFused: { swallows: { every: 140 } },
    power: { name: 'Gouffre', cost: 18, recharge: 480, damage: 60, range: 3, grounded: true, push: 3000 },
  },
  taiko: {
    id: 'taiko',
    name: 'Taiko',
    rarity: 'rare',
    cost: 7,
    range: 3,
    damage: 52,
    cooldown: 20,
    drums: { every: 10, radius: 2, damage: 27 },
    fullyFused: { drums: { every: 7 } },
    power: { name: 'Roulement', cost: 16, recharge: 420, damage: 0, rolls: 60 },
  },
  mamori: {
    id: 'mamori',
    name: 'Mamori',
    rarity: 'rare',
    cost: 7,
    range: 3,
    damage: 195,
    cooldown: 20,
    shelters: 1,
    fullyFused: { shelters: 2 },
    power: { name: 'Protection', cost: 12, recharge: 480, damage: 0, shelter: 160 },
  },
  suigin: {
    id: 'suigin',
    name: 'Suigin',
    rarity: 'epic',
    cost: 12,
    range: 4,
    damage: 43,
    cooldown: 19,
    heads: 3,
    power: { name: 'Fureur', cost: 22, recharge: 480, damage: 0, fury: { percent: 200, ticks: 120 } },
  },
  ryusei: {
    id: 'ryusei',
    name: 'Ryūsei',
    rarity: 'epic',
    cost: 13,
    range: 6,
    damage: 52,
    cooldown: 39,
    barrage: { radius: 1500, strikes: 5 },
    power: { name: 'Comète', cost: 24, recharge: 480, damage: 200, crush: 2600 },
  },
  gaikotsu: {
    id: 'gaikotsu',
    name: 'Gaikotsu',
    rarity: 'epic',
    cost: 12,
    range: 2,
    damage: 72,
    cooldown: 18,
    haunting: { ticks: 120, every: 10, radius: 900, damage: 20 },
    fullyFused: { haunting: { ticks: 200 } },
    power: { name: 'Légion', cost: 22, recharge: 480, damage: 0, raises: 200 },
  },
  kagami: {
    id: 'kagami',
    name: 'Kagami',
    rarity: 'epic',
    cost: 12,
    range: 4,
    damage: 145,
    cooldown: 20,
    mirrors: 70,
    fullyFused: { mirrors: 90 },
    power: { name: 'Écho', cost: 22, recharge: 480, damage: 0, echoes: 60 },
  },
  goshiki: {
    id: 'goshiki',
    name: 'Goshiki',
    rarity: 'epic',
    cost: 12,
    range: 4,
    damage: 66,
    cooldown: 18,
    breaths: { mixed: 1, cycle: [{ burn: { damage: 0.6, ticks: 60 } }, { slow: { percent: 30, ticks: 40 } }, { bounce: 2, jumps: 2 }, { poison: { damage: 0.4, ticks: 80, stacks: 1 } }, { push: 500 }] },
    fullyFused: { breaths: { mixed: 2 } },
    power: { name: 'Arc-en-ciel', cost: 22, recharge: 480, damage: 60, range: 4, burn: { damage: 0.6, ticks: 80 }, slow: { percent: 60, ticks: 80 }, poison: { damage: 0.4, ticks: 100, stacks: 2 }, push: 1000 },
  },
  iai: {
    id: 'iai',
    name: 'Iai',
    rarity: 'epic',
    cost: 12,
    range: 3,
    damage: 1700,
    cooldown: 119,
    mightiest: true,
    pierces: true,
    fullyFused: { cooldown: 89 },
    power: { name: 'Dégainé', cost: 24, recharge: 480, damage: 260, range: 3, pierces: true },
  },
  kogane: {
    id: 'kogane',
    name: 'Kogane',
    rarity: 'epic',
    cost: 11,
    range: 4,
    damage: 112,
    cooldown: 18,
    hoards: { percent: 2, limit: 80 },
    fullyFused: { hoards: { limit: 120 } },
    power: { name: 'Pluie d’or', cost: 10, recharge: 480, damage: 50, coins: true },
  },
  nichirin: {
    id: 'nichirin',
    name: 'Nichirin',
    rarity: 'legendary',
    cost: 18,
    range: 5,
    damage: 21,
    cooldown: 4,
    beam: { step: 10, limit: 100 },
    power: { name: 'Aurore', cost: 30, recharge: 600, damage: 160 },
  },
  kurayami: {
    id: 'kurayami',
    name: 'Kurayami',
    rarity: 'legendary',
    cost: 20,
    range: Infinity,
    damage: 104,
    cooldown: 24,
    rhythm: { every: 20, damage: 18, push: 3000, around: true },
    fullyFused: { rhythm: { push: 5000 } },
    power: { name: 'Néant', cost: 30, recharge: 600, damage: 140, gathers: true },
  },
  enishi: {
    id: 'enishi',
    name: 'Enishi',
    rarity: 'legendary',
    cost: 18,
    range: 5,
    damage: 104,
    cooldown: 18,
    binds: { most: 4, share: 35, ticks: 40 },
    fullyFused: { binds: { most: 6 } },
    power: { name: 'Destins', cost: 30, recharge: 600, damage: 0, binds: { share: 35, ticks: 120 } },
  },
  toki: {
    id: 'toki',
    name: 'Toki',
    rarity: 'legendary',
    cost: 18,
    range: 4,
    damage: 138,
    cooldown: 18,
    rewinds: { every: 300, ticks: 60 },
    fullyFused: { rewinds: { ticks: 100 } },
    power: { name: 'Temps figé', cost: 30, recharge: 600, damage: 0, halts: { ticks: 80, steady: 40 } },
  },
  suzaku: {
    id: 'suzaku',
    name: 'Suzaku',
    rarity: 'legendary',
    cost: 18,
    range: 5,
    damage: 90,
    cooldown: 18,
    burn: { damage: 0.9, ticks: 60 },
    revives: 5,
    fullyFused: { revives: 10 },
    power: { name: 'Flambée', cost: 30, recharge: 600, damage: 40, burn: { damage: 1.2, ticks: 100 }, heals: 2 },
  },
};

export const dragonIds = Object.keys(dragons) as DragonId[];

export const starterIds: readonly DragonId[] = ['okibi', 'shizuku', 'hibana'];

export const POISON_LIMIT = 5;
