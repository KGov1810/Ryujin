import { buildableCells, canPlace, createBattle, enemyPosition, enlist, floorLevel, forest, forestEdge, MOST_PLAYERS, parseTerrain, routeLength, sameRank, seats, step, toPlane } from '@ryujin/sim';
import type { Battle, DragonId, Hex, Level, Zone } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

type Batch = THREE.InstancedMesh;
type Batches = [Batch, Batch, Batch, Batch, Batch, Batch, Batch, Batch, Batch, Batch, Batch, Batch, Batch];

async function createZones() {
  const { Zones } = await import('../src/scene/zones.ts');
  const zones = new Zones();
  zones.update(battleOf('okibi'), 0, 1);
  const [lavas, clinkers, stems, coils, leaves, blossoms, blocks, tiles, towers, earth, songs, spikes, moons] = zones.object.children as Batches;
  return { zones, show: (battle: Battle, time = 1) => zones.update(battle, 0, time), lavas, clinkers, stems, coils, leaves, blossoms, blocks, tiles, towers, earth, songs, spikes, moons };
}

function battleOf(...team: DragonId[]): Battle {
  const battle = createBattle(forestEdge, 1, sameRank(team, 1));
  battle.energy[0] = 100;
  return battle;
}

function firstPlace(battle: Battle, dragon: DragonId): Hex {
  const cells = Array.from({ length: 400 }, (_, i) => ({ q: (i % 20) - 6, r: Math.trunc(i / 20) }));
  return cells.find((hex) => canPlace(battle, dragon, hex) === 'ok')!;
}

const zone = { id: 1, dragon: 'wakaba' as const, at: { x: 1000, z: 1000 }, radius: 1000, left: 40, age: 20, every: 10, damage: 100 };

it('costs nothing to draw without zones or songs', async () => {
  const { show, zones, ...batches } = await createZones();
  show(battleOf('okibi'));
  expect(Object.values(batches).every(({ visible }) => !visible)).toBe(true);
});

const JUNGLE = 120;
const thorns = { ...zone, kind: 'thorns' as const };

it('grows thorns as long as the engine keeps them', async () => {
  const { show, stems, blocks } = await createZones();
  const battle = battleOf('wakaba');
  battle.zones = [thorns, { ...thorns, id: 2 }];
  show(battle);
  expect(stems.count).toBeGreaterThanOrEqual(4);
  expect(blocks.count).toBe(0);
  battle.zones = [{ ...thorns, age: 59, left: 1 }];
  show(battle);
  expect(stems.count).toBeGreaterThan(0);
  battle.zones = [];
  show(battle);
  expect(stems.visible).toBe(false);
});

it('winds a coil around the target of an attack, then lets it wither before the thorns', async () => {
  const { show, coils, stems } = await createZones();
  const battle = battleOf('wakaba');
  const countAt = (age: number): number => {
    battle.zones = [{ ...thorns, age, left: 60 - age }];
    show(battle);
    return coils.count;
  };
  expect([0, 8, 16, 40].map(countAt)).toEqual([0, 1, 1, 0]);
  expect(stems.count).toBeGreaterThan(0);
});

it('lines both sides of the road with leaves and flowers during the jungle', async () => {
  const { show, stems, coils, leaves, blossoms } = await createZones();
  const battle = battleOf('wakaba');
  const at = toPlane(forestEdge.path[8]!);
  battle.zones = [{ ...thorns, at, age: 40, left: JUNGLE - 40 }];
  show(battle);
  expect(coils.count).toBe(0);
  expect(stems.count).toBeGreaterThanOrEqual(3);
  expect(leaves.count).toBeGreaterThanOrEqual(16);
  expect(blossoms.count).toBe(2);
  const [before, after] = [forestEdge.path[7]!, forestEdge.path[9]!].map(toPlane);
  const across = new THREE.Vector3(before!.z - after!.z, 0, after!.x - before!.x).normalize();
  const sides = placesOf(blossoms).map((place) => Math.sign(place.sub(new THREE.Vector3(at.x / 1000, 0, at.z / 1000)).dot(across)));
  expect(new Set(sides).size).toBe(2);
});

it('dries the hedge before it goes', async () => {
  const { show, leaves } = await createZones();
  const battle = battleOf('wakaba');
  const redness = (left: number): number => {
    battle.zones = [{ ...thorns, age: JUNGLE - left, left }];
    show(battle);
    const [red, green] = leaves.instanceColor!.array;
    return red! / green!;
  };
  expect(redness(4)).toBeGreaterThan(redness(60) * 1.5);
});

function placesOf(instances: Batch): THREE.Vector3[] {
  return Array.from({ length: instances.count }, (_, i) => {
    const matrix = new THREE.Matrix4();
    instances.getMatrixAt(i, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  });
}

const lava = { ...zone, kind: 'lava' as const, dragon: 'kazan' as const, left: 100, age: 60 };

it('pours lava with lumps of clinker instead of thorns when the engine says so', async () => {
  const { show, clinkers, lavas, leaves, stems } = await createZones();
  const battle = battleOf('kazan');
  battle.zones = [lava, { ...lava, id: 2, at: { x: 2732, z: 1000 } }];
  show(battle);
  expect([lavas.count, leaves.count, stems.count]).toEqual([2, 0, 0]);
  expect(clinkers.count).toBeGreaterThanOrEqual(6);
  for (const place of placesOf(clinkers)) expect(Math.min(...[1, 2.732].map((x) => Math.hypot(place.x - x, place.z - 1)))).toBeLessThan(1);
});

it('joins the lava of neighbouring cells only, and tells the shader its age', async () => {
  const { show, lavas } = await createZones();
  const battle = battleOf('kazan');
  battle.zones = [lava, { ...lava, id: 2, at: { x: 2732, z: 1000 } }, { ...lava, id: 3, at: { x: 9000, z: 1000 } }];
  show(battle);
  const read = (name: string, index: number): number[] => Array.from(lavas.geometry.getAttribute(name).array.slice(index * 4, index * 4 + 4)).map((value) => Number(value.toFixed(3)));
  expect([0, 1, 2].map((index) => read('aLinks', index))).toEqual([[1.732, 0, 0, 0], [-1.732, 0, 0, 0], [0, 0, 0, 0]]);
  expect(read('aState', 0).slice(0, 2)).toEqual([3, 5]);
  battle.zones = [{ ...lava, id: 7 }, { ...lava, id: 4, at: { x: 2732, z: 1000 } }, { ...lava, id: 5, at: { x: 1866, z: 2500 } }, { ...lava, id: 6, at: { x: -732, z: 1000 } }];
  show(battle);
  expect(Array.from(lavas.geometry.getAttribute('aCorner').array.slice(0, 2)).some((value) => value !== 0)).toBe(true);
});

it('hardens lumps of clinker after the lava comes and melts them before it goes', async () => {
  const { show, clinkers } = await createZones();
  const battle = battleOf('kazan');
  const countAt = (age: number): number => {
    battle.zones = [{ ...lava, age, left: 160 - age }];
    show(battle);
    return clinkers.count;
  };
  expect(countAt(4)).toBe(0);
  expect(countAt(60)).toBe(5);
  expect(countAt(159)).toBeLessThan(5);
});

it('bristles Suigin with metal during his fury and rings Kodama during her bloom', async () => {
  const { show, songs, spikes } = await createZones();
  const battle = battleOf('suigin', 'kodama');
  step(battle, [{ type: 'place', dragon: 'suigin', hex: firstPlace(battle, 'suigin') }]);
  step(battle, [{ type: 'place', dragon: 'kodama', hex: firstPlace(battle, 'kodama') }]);
  show(battle);
  expect([songs.count, spikes.count]).toEqual([0, 0]);
  battle.dragons[0]!.fury = 20;
  battle.bloom = [20];
  show(battle);
  expect(songs.count).toBe(1);
  expect(spikes.count).toBeGreaterThan(20);
  battle.dragons[0]!.fury = 0;
  show(battle);
  expect(spikes.count).toBe(0);
});

function boxOf(instances: THREE.InstancedMesh, index = 0): THREE.Box3 {
  const matrix = new THREE.Matrix4();
  instances.getMatrixAt(index, matrix);
  return new THREE.Box3().setFromBufferAttribute(instances.geometry.clone().applyMatrix4(matrix).getAttribute('position') as THREE.BufferAttribute);
}

it('shows thorns as wide as they hurt and gives lava room for its bends', async () => {
  const { show, stems, leaves, lavas } = await createZones();
  const battle = battleOf('wakaba', 'kazan');
  battle.zones = [{ ...thorns, age: 40, left: JUNGLE - 40 }, { ...lava, id: 2 }];
  show(battle);
  const away = [...placesOf(leaves), ...placesOf(stems)].map((place) => Math.hypot(place.x - 1, place.z - 1));
  expect(Math.max(...away)).toBeGreaterThan(0.8);
  expect(Math.max(...away)).toBeLessThan(1.2);
  expect(boxOf(lavas).max.x).toBeGreaterThanOrEqual(2);
  expect(boxOf(lavas).max.x).toBeLessThanOrEqual(2.5);
});

const REACH = 4330;

function besieged(level: Level, hex: Hex, change: Partial<Zone> = {}): Battle {
  const battle = createBattle(level, 1, sameRank(['ishigaki'], 1));
  battle.zones = [{ ...zone, kind: 'wall', dragon: 'ishigaki', at: toPlane(hex), radius: REACH, left: 40, age: 40, ...change }];
  return battle;
}

function stopsOf(level: Level, hex: Hex, reach = REACH): THREE.Vector3[][] {
  const [center, stride] = [toPlane(hex), 20];
  return (level.detour ? (['path', 'detour'] as const) : (['path'] as const)).flatMap((route) => {
    const walk = Array.from({ length: routeLength(level, route) / stride }, (_, i) => enemyPosition(level, i * stride, route));
    const isIn = walk.map(({ x, z }) => Math.hypot(x - center.x, z - center.z) <= reach);
    const near = (from: number): THREE.Vector3[] => walk.slice(Math.max(0, from - 20), from + 20).map(({ x, z }) => new THREE.Vector3(x / 1000, 0, z / 1000));
    return isIn.flatMap((inside, i) => (inside && i > 0 && !isIn[i - 1] ? [[new THREE.Vector3(walk[i]!.x / 1000, 0, walk[i]!.z / 1000), ...near(i)]] : []));
  });
}

function blocksRoad(walls: [Batch, number][], [stop, ...road]: THREE.Vector3[]): boolean {
  const reached = road.filter((at) => at.distanceTo(stop!) <= 0.3);
  const matrix = new THREE.Matrix4();
  return walls.some(([wall, reach]) => Array.from({ length: wall.count }, (_, i) => i).some((i) => {
    wall.getMatrixAt(i, matrix);
    const inside = matrix.clone().invert();
    return reached.some((at) => {
      const place = at.clone().setY(new THREE.Vector3().setFromMatrixPosition(matrix).y).applyMatrix4(inside);
      return Math.abs(place.x) <= reach && Math.abs(place.z) <= reach;
    });
  }));
}

const twins: Level[] = forest.slice(0, 4).map(({ rows }, i) => {
  const { path, detour, obstacles } = parseTerrain(rows);
  return { ...forestEdge, id: `twin-${i}`, path, detour, obstacles };
});

it.each([forestEdge, ...twins])('cuts every road where the walkers really stop ($id)', async (level) => {
  const { zones, show, blocks, towers } = await createZones();
  zones.land = () => 0;
  for (const hex of [...level.path, ...(level.detour ?? [])].slice(1, -1)) {
    show(besieged(level, hex));
    for (const stop of stopsOf(level, hex)) expect(blocksRoad([[blocks, 0.5], [towers, 0.25]], stop), `${hex.q},${hex.r}`).toBe(true);
  }
});

it('builds a fortress with four towers and roofed walls in at most four drawings', async () => {
  const { show, zones, blocks, tiles, towers } = await createZones();
  show(besieged(forestEdge, forestEdge.path[8]!));
  expect(towers.count).toBe(4);
  expect(blocks.count).toBeGreaterThan(40);
  expect(tiles.count).toBeGreaterThan(12);
  expect(zones.object.children.filter(({ visible }) => visible).length).toBeLessThanOrEqual(4);
  expect(blocks.count).toBeLessThan(blocks.instanceMatrix.count);
});

it('raises the fortress stone by stone in about half a second', async () => {
  const { show, blocks, towers } = await createZones();
  const battle = besieged(forestEdge, forestEdge.path[8]!, { age: 1, left: 79 });
  show(battle);
  const first = blocks.count;
  battle.zones[0]!.age = 6;
  show(battle);
  expect(blocks.count).toBeGreaterThan(first);
  expect(towers.count).toBe(0);
  const placesAt = (age: number): number[] => {
    battle.zones[0]!.age = age;
    show(battle);
    return [...blocks.instanceMatrix.array.slice(0, blocks.count * 16), ...towers.instanceMatrix.array.slice(0, towers.count * 16)];
  };
  expect(placesAt(14)).toEqual(placesAt(60));
  expect(towers.count).toBe(4);
});

it('keeps the fortress whole until the zone ends, then lets it crumble', async () => {
  const { show, blocks, towers, earth } = await createZones();
  const battle = besieged(forestEdge, forestEdge.path[8]!, { left: 1, age: 79 });
  show(battle, 1);
  const top = boxOf(towers).max.y;
  const whole = blocks.count;
  battle.zones = [];
  show(battle, 1.05);
  show(battle, 1.45);
  expect(blocks.count).toBe(whole);
  expect(boxOf(towers).max.y).toBeLessThan(top);
  show(battle, 2.5);
  expect([blocks, towers, earth].some(({ visible }) => visible)).toBe(false);
});

it('raises dust once along the walls when the fortress crumbles', async () => {
  const { zones, show } = await createZones();
  const spots: THREE.Vector3[] = [];
  zones.onCrumble = (at) => void spots.push(at);
  const battle = besieged(forestEdge, forestEdge.path[8]!, { left: 1, age: 79 });
  show(battle, 1);
  expect(spots).toHaveLength(0);
  battle.zones = [];
  for (const time of [1.05, 1.2, 1.4]) show(battle, time);
  expect(spots.length).toBeGreaterThanOrEqual(6);
  expect(spots.length).toBeLessThanOrEqual(16);
});

it('leaves no ruins in the next battle', async () => {
  const { show, blocks } = await createZones();
  show(besieged(forestEdge, forestEdge.path[8]!));
  show(battleOf('ishigaki'));
  expect(blocks.visible).toBe(false);
});

it('stands on uneven ground without holes under the walls', async () => {
  const { show, zones, blocks } = await createZones();
  const land = (x: number, z: number): number => Math.sin(x) * 0.2 + z * 0.02;
  zones.land = land;
  show(besieged(forestEdge, forestEdge.path[8]!));
  const boxes = Array.from({ length: blocks.count }, (_, i) => boxOf(blocks, i));
  const lowest = boxes.filter(({ min, max }) => min.y < land((min.x + max.x) / 2, (min.z + max.z) / 2));
  expect(lowest.length).toBeGreaterThan(12);
  for (const box of boxes) {
    const { x, z } = box.getCenter(new THREE.Vector3());
    expect(Math.abs(box.min.y - land(x, z))).toBeLessThan(0.75);
  }
});

it('takes the sculpted stones once they are loaded and keeps plain ones otherwise', async () => {
  const { zones, blocks, tiles } = await createZones();
  const plain = tiles.geometry;
  const sculpted = new THREE.BoxGeometry();
  zones.fill(new Map([['block', sculpted]]));
  expect(blocks.geometry).toBe(sculpted);
  expect(tiles.geometry).toBe(plain);
});

it('rings the dragons near a singer and hangs a moon over all of them during the eclipse', async () => {
  const { show, songs, moons } = await createZones();
  const battle = battleOf('okibi', 'tsukikage');
  step(battle, [{ type: 'place', dragon: 'tsukikage', hex: firstPlace(battle, 'tsukikage') }]);
  show(battle);
  expect(songs.count).toBe(0);
  step(battle, [{ type: 'place', dragon: 'okibi', hex: firstPlace(battle, 'okibi') }]);
  show(battle);
  expect([songs.count, moons.count]).toEqual([1, 0]);
  battle.haste = { percent: 100, ticks: 20 };
  show(battle);
  expect([songs.count, moons.count]).toEqual([0, 2]);
});

it('draws no song under a dragon slowed by a vial', async () => {
  const { show, songs } = await createZones();
  const battle = battleOf('okibi');
  step(battle, [{ type: 'place', dragon: 'okibi', hex: firstPlace(battle, 'okibi') }]);
  battle.dragons[0]!.dulled = 40;
  show(battle);
  expect(songs.count).toBe(0);
});

it('never draws more instances than it has room for', async () => {
  const { show, leaves } = await createZones();
  const battle = battleOf('wakaba');
  battle.zones = Array.from({ length: 60 }, (_, id) => ({ ...zone, id, kind: 'thorns' as const }));
  show(battle);
  expect(leaves.count).toBeLessThanOrEqual(leaves.instanceMatrix.count);
});

describe('a full team in Tenkaku', () => {
  it('gives each of four furious Suigin all his spikes', async () => {
    const { show, spikes } = await createZones();
    const battle = createBattle(forestEdge, 1, enlist(seats.map(() => ({ ranks: sameRank(['suigin'], 1), fusions: {}, souls: {} }))).ranks);
    battle.energy.fill(100);
    const cells = buildableCells(forestEdge);
    step(battle, battle.fighters.map((dragon, i) => ({ type: 'place', dragon, hex: cells[i]! })));
    battle.dragons[0]!.fury = 80;
    show(battle);
    const alone = spikes.count;
    for (const placed of battle.dragons) placed.fury = 80;
    show(battle);
    expect([battle.dragons.length, spikes.count]).toEqual([MOST_PLAYERS, MOST_PLAYERS * alone]);
  });

  it.each([6, 8])('builds four whole ramparts where they take the most stones (floor %i)', async (floor) => {
    const { show, blocks, tiles, towers, earth } = await createZones();
    const battle = besieged(floorLevel(floor, MOST_PLAYERS), { q: -1, r: 7 });
    const counts = (): number[] => [blocks, tiles, towers, earth].map(({ count }) => count);
    show(battle);
    const alone = counts();
    battle.zones = seats.map((seat) => ({ ...battle.zones[0]!, id: seat + 1 }));
    show(battle);
    expect(counts()).toEqual(alone.map((count) => MOST_PLAYERS * count));
  });

  const JUNGLES = 8;
  const HEDGES = 4;

  it.each([thorns, lava])('draws every patch of $kind of four dragons', async (patch) => {
    const { show, lavas, clinkers, stems, coils, leaves, blossoms } = await createZones();
    const battle = battleOf('wakaba', 'kazan');
    const countOf = (zones: Zone[]): number => {
      battle.zones = zones;
      show(battle);
      return [lavas, clinkers, stems, coils, leaves, blossoms].reduce((sum, { count }) => sum + count, 0);
    };
    const patches = Array.from({ length: MOST_PLAYERS * (JUNGLES + HEDGES) }, (_, i) => ({ ...patch, id: i + 1, at: { x: i * 3000, z: 0 }, age: 20, left: i % 3 ? JUNGLE - 20 : 40 }));
    expect(countOf(patches)).toBe(patches.reduce((sum, one) => sum + countOf([one]), 0));
  });
});
