import type { Biome } from '@ryujin/sim';
import { marshDusk } from './marsh-dusk.ts';
import { reefDusk } from './reef-dusk.ts';
import { stormDusk } from './storm-dusk.ts';
import { volcanoDusk } from './volcano-dusk.ts';

type Stranger = Exclude<Biome, 'forest'>;

export interface Evening {
  air: [number, number, number];
  soil: { ground: string; light: string; wild: string; bloom: string; path: string };
  relief: string;
}

export const evenings: Record<Stranger, Evening> = { marsh: marshDusk, reef: reefDusk, volcano: volcanoDusk, storm: stormDusk };

export const strangers: readonly Biome[] = Object.keys(evenings) as Stranger[];
