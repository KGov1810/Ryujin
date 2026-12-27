import type { Biome } from './biomes.ts';
import { kept } from './materials.ts';
import { boulder, broadleaf, conifer, flatRock, flowerTree, shrub, tuft } from './props.ts';

export const forest: Biome = {
  id: 'forest',
  ground: ['#4f8336', '#8db54b'],
  wild: '#294f30',
  bloom: '#fff3f6',
  path: '#d8cebc',
  rock: '#8b8f86',
  mist: '#bcd0cb',
  sky: '#bcd0cb',
  sun: { color: '#ffe6bd', intensity: 2.7 },
  shade: { sky: '#e4f1f5', ground: '#6d7d52', intensity: 1.45 },
  crafts: { stone: '#c9cbc4', moss: '#7d9a4c', timber: '#3b2c2a', lacquer: '#c9382a', roof: '#33303c', gold: '#ffcf5c', flame: '#ff9c38', magic: '#8fe9ff' },
  plants: kept(() => [
    { geometry: flowerTree({ bark: '#5b4038', dark: '#d85f97', light: '#ffc6de' }), share: 0.3 },
    { geometry: conifer({ bark: '#5d4334', dark: '#1f4a37', light: '#5f9a58' }), share: 0.42 },
    { geometry: broadleaf({ bark: '#5d4334', dark: '#28552f', light: '#6f9f47' }), share: 0.28 },
  ]),
  shrubs: kept(() => [
    { geometry: shrub({ dark: '#2b5a30', light: '#6fa045' }, 3), share: 0.7 },
    { geometry: shrub({ dark: '#d85f97', light: '#ffc2db' }, 8), share: 0.3 },
  ]),
  rocks: kept(() => [
    { geometry: boulder({ stone: '#b3b6b0', moss: '#8aa656' }), share: 0.3 },
    { geometry: flatRock({ stone: '#a9ada8', moss: '#8aa656' }), share: 0.7 },
  ]),
  tufts: kept(() => [{ geometry: tuft({ dark: '#5a8a34', light: '#b5d768' }), share: 1 }]),
  particle: { color: '#ffc4d8', size: 0.085, fall: 0.42 },
};
