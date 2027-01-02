import type { DragonId } from '@ryujin/sim';

export type Reaction = 'freeze' | 'sicken' | 'char' | 'toss' | 'shake' | 'pull' | 'crystal' | 'smoulder' | 'soak' | 'corrode' | 'lacquer' | 'gild';

export interface Burrow {
  sinks: number;
  sunk: number;
  out: number;
}

export const GULF: Burrow = { sinks: 0.3, sunk: 0.7, out: 1.25 };
export const MAW: Burrow = { sinks: 0.12, sunk: 0.5, out: 0.95 };

const both = (reaction: Reaction): { attack: Reaction; power: Reaction } => ({ attack: reaction, power: reaction });

export const reactions: Readonly<Partial<Record<DragonId, { attack?: Reaction; power?: Reaction }>>> = {
  okibi: both('smoulder'),
  hibana: both('crystal'),
  tsurara: both('freeze'),
  dokunuma: both('sicken'),
  nichirin: both('char'),
  kazan: { attack: 'char', power: 'toss' },
  ishigaki: both('toss'),
  ryusei: both('toss'),
  sango: { power: 'toss' },
  gaikotsu: both('shake'),
  kodama: both('shake'),
  wakaba: both('shake'),
  kurayami: both('pull'),
  tatsuko: both('soak'),
  sabi: both('corrode'),
  tsubame: { power: 'toss' },
  ibuki: { attack: 'toss' },
  kagami: { attack: 'shake' },
  enishi: { attack: 'shake' },
  kiba: both('shake'),
  iai: both('shake'),
  taiko: { attack: 'lacquer' },
  kogane: { attack: 'gild' },
  mogura: { attack: 'shake' },
  suzaku: both('smoulder'),
};
