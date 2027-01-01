import { describeCard, hexDistance, hexKey, neighbors, SANCTUARY, spiral } from '@ryujin/sim';
import type { Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { biomes } from '../src/scene/biomes.ts';
import { buildingOf, sanctuary } from '../src/scene/decor.ts';
import { plateSpot } from '../src/scene/map-sight.ts';
import { pagodaBoxes } from '../src/scene/pagoda.ts';
import { plateOf } from '../src/scene/plates.ts';
import { SIZE } from '../src/scene/stands.ts';
import { hexToWorld } from '../src/scene/units.ts';
import { WorldMap } from '../src/scene/worldmap.ts';

vi.mock('../src/scene/pictures.ts', () => ({
  isPage: false,
  loadPicture: () => new Promise(() => {}),
  createBoard: () => ({ getContext: () => new Proxy({}, { get: () => () => ({}), set: () => true }) }),
}));
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({ GLTFLoader: class { loadAsync = () => new Promise(() => {}); } }));

const pairs = (cells: readonly Hex[]) => cells.map(({ q, r }) => [q, r] as const);
const plate = (map: WorldMap, hex: Hex): boolean | undefined => map.object.getObjectByName(`plate ${hexKey(hex)}`)?.visible;

function opened(won: readonly Hex[], at: Hex = SANCTUARY): WorldMap {
  const map = new WorldMap(biomes.forest);
  map.resize(393, 852, 0);
  map.explore(pairs(won), 6, 3);
  map.glideTo(at, true);
  wait(map, 0.3);
  return map;
}

function wait(map: WorldMap, seconds: number): void {
  for (let spent = 0; spent < seconds; spent += 0.05) map.update(0.05, 0);
}

it('draws the mist back once for two victories that arrive together', () => {
  const map = opened([]);
  const [first, second] = [{ q: 0, r: 1 }, { q: 1, r: 0 }];
  map.explore(pairs([first]), 6, 3);
  wait(map, 0.2);
  map.explore(pairs([first, second]), 6, 3);
  expect(plate(map, { q: 0, r: 2 })).toBe(false);
  expect(plate(map, { q: 2, r: 0 })).toBe(false);
  wait(map, 1.4);
  expect(plate(map, { q: 0, r: 2 })).toBe(true);
  expect(plate(map, { q: 2, r: 0 })).toBe(true);
});

it('keeps the plate of a boss in sight when the way to it opens', () => {
  const den = Array.from({ length: 700 }, (_, index) => spiral(index)).find((hex) => describeCard(hex).den)!;
  const way: Hex[] = [];
  for (let at: Hex = SANCTUARY; hexDistance(at, den) > 1; ) {
    at = neighbors(at).sort((a, b) => hexDistance(a, den) - hexDistance(b, den))[0]!;
    way.push(at);
  }
  const map = opened(way.slice(0, -1), den);
  expect([map.placeAt(den), plate(map, den)]).toEqual(['far', true]);
  map.explore(pairs(way), 6, 3);
  expect([map.placeAt(den), plate(map, den)]).toEqual(['open', true]);
});

it('hangs a lantern on the plates of the open cards that move the quests of the day', () => {
  const map = opened([{ q: 1, r: 0 }, { q: 2, r: 0 }]);
  const lit = (): string[] => map.openPlaces().filter((hex) => map.object.getObjectByName(`plate ${hexKey(hex)}`)!.getObjectByName('lantern')).map(hexKey).sort();
  expect(lit()).toEqual([]);
  map.explore(pairs([{ q: 1, r: 0 }, { q: 2, r: 0 }]), 6, 3, [], [], 2);
  expect(lit()).toEqual(map.openPlaces().filter((hex) => hexDistance(hex, SANCTUARY) >= 2).map(hexKey).sort());
  expect(lit().length).toBeGreaterThan(2);
  map.explore(pairs([{ q: 1, r: 0 }, { q: 2, r: 0 }]), 6, 3, [], [], null);
  expect(lit()).toEqual([]);
});

it.each(['marsh', 'reef', 'volcano', 'storm'] as const)('plants the trees of the biome %s there, and nowhere else', (biome) => {
  const planted = (map: WorldMap): Set<THREE.BufferGeometry> => {
    const shapes = new Set<THREE.BufferGeometry>();
    map.object.traverse((node) => node instanceof THREE.Mesh && shapes.add(node.geometry));
    return shapes;
  };
  const tree = biomes[biome].plants()[1]!.geometry;
  expect(planted(opened([{ q: 1, r: 0 }])).has(tree)).toBe(tree === biomes.forest.plants()[1]!.geometry);
  const place = Array.from({ length: 900 }, (_, index) => spiral(index)).find((hex) => describeCard(hex).biome === biome)!;
  const shore = neighbors(place).find((hex) => describeCard(hex).biome !== biome)!;
  expect(planted(opened([shore], place)).has(tree)).toBe(true);
});

it('gives the bosses of two biomes two different plates', () => {
  const card = describeCard({ q: 1, r: 0 }, 'wanderer');
  expect(plateOf({ ...card, biome: 'marsh' }, 'fair', true)).not.toBe(plateOf({ ...card, biome: 'forest' }, 'fair', true));
  expect(plateOf({ ...card, biome: 'marsh', event: null }, 'fair', true)).toBe(plateOf({ ...card, biome: 'forest', event: null }, 'fair', true));
});

it('chooses the sanctuary under a finger on its gate or its dragons', () => {
  const map = opened([{ q: 0, r: -1 }, { q: 1, r: -1 }]);
  const points = buildingOf(sanctuary, biomes.forest).clone().scale(0.58, 0.58, 0.58).translate(0, 0.1, -0.15).scale(SIZE.sanctuary, SIZE.sanctuary, SIZE.sanctuary).getAttribute('position');
  const missed = Array.from({ length: points.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(points, i).project(map.camera)).filter(({ x, y }) => {
    const hex = map.hexAt(((x + 1) / 2) * 393, ((1 - y) / 2) * 852);
    return !hex || hexKey(hex) !== hexKey(SANCTUARY);
  });
  expect(missed.length / points.count).toBeLessThan(0.05);
});

const under = (map: WorldMap, point: THREE.Vector3): Hex | null => {
  const { x, y } = point.clone().project(map.camera);
  return map.hexAt(((x + 1) / 2) * 393, ((1 - y) / 2) * 852);
};

it('chooses the sanctuary under a finger on the pagoda', () => {
  const map = opened([{ q: 0, r: -1 }, { q: 1, r: -1 }]);
  for (const box of pagodaBoxes) expect(hexKey(under(map, box.getCenter(new THREE.Vector3()))!)).toBe(hexKey(SANCTUARY));
});

it('keeps the places around the pagoda under the finger', () => {
  const map = opened([{ q: 0, r: -1 }, { q: 1, r: -1 }]);
  expect(hexKey(under(map, plateSpot({ q: 1, r: -2 }))!)).toBe('1,-2');
  for (const hex of [{ q: 0, r: -1 }, { q: 1, r: -1 }]) expect(hexKey(under(map, hexToWorld(hex))!)).toBe(hexKey(hex));
});
