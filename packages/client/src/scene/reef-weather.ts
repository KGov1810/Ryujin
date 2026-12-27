import * as THREE from 'three';
import type { Setting, Weather } from './biomes.ts';
import { Harpoons } from './harpoons.ts';
import { Tide } from './tide.ts';
import { Wakes } from './wakes.ts';

export function createReefWeather({ level, effects, crowd, rise }: Setting): Weather {
  const tide = new Tide(level, effects, rise);
  const wakes = new Wakes(effects, crowd);
  const harpoons = new Harpoons(effects, crowd, rise);
  const object = new THREE.Group();
  object.add(tide.object, wakes.object, harpoons.object);
  return {
    object,
    update(battle, alpha, elapsed, time) {
      tide.update(battle, alpha, elapsed, time);
      wakes.update(battle, alpha, time);
      harpoons.update(battle, alpha, elapsed, time);
    },
    play(event, battle) {
      if (event.type === 'harpoon') harpoons.cast(event, battle);
    },
    clear() {
      for (const part of [tide, wakes, harpoons]) part.clear();
    },
  };
}
