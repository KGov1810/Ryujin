import { canPlace, createBattle, forestEdge, sameRank, step } from '@ryujin/sim';
import type { Battle, DragonId, Hex } from '@ryujin/sim';
import type * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

async function createZones() {
  const { Zones } = await import('../src/scene/zones.ts');
  const zones = new Zones();
  zones.update(battleOf('okibi'), 0, 1);
  const [patches, crusts, lavas, spikes, stones, songs] = zones.object.children as [THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh];
  return { show: (battle: Battle) => zones.update(battle, 0, 1), patches, crusts, lavas, spikes, stones, songs };
}

function battleOf(...team: DragonId[]): Battle {
  const battle = createBattle(forestEdge, 1, sameRank(team, 1));
  battle.energy = 100;
  return battle;
}

function firstPlace(battle: Battle, dragon: DragonId): Hex {
  const cells = Array.from({ length: 400 }, (_, i) => ({ q: (i % 20) - 6, r: Math.trunc(i / 20) }));
  return cells.find((hex) => canPlace(battle, dragon, hex) === 'ok')!;
}

const zone = { id: 1, dragon: 'wakaba' as const, at: { x: 1000, z: 1000 }, radius: 1000, left: 40, age: 20, every: 10, damage: 100 };

it('costs nothing to draw without zones or songs', async () => {
  const { show, ...batches } = await createZones();
  show(battleOf('okibi'));
  expect(Object.values(batches).every(({ visible }) => !visible)).toBe(true);
});

it('grows thorns as long as the engine keeps them', async () => {
  const { show, patches, spikes, stones } = await createZones();
  const battle = battleOf('wakaba');
  battle.zones = [{ ...zone, kind: 'thorns' }, { ...zone, id: 2, kind: 'thorns' }];
  show(battle);
  expect([patches.count, stones.count]).toEqual([2, 0]);
  expect(spikes.count).toBeGreaterThan(10);
  battle.zones = [];
  show(battle);
  expect(spikes.visible).toBe(false);
});

it('pours lava instead of thorns when the engine says so', async () => {
  const { show, crusts, lavas, patches, spikes } = await createZones();
  const battle = battleOf('kazan');
  battle.zones = [{ ...zone, kind: 'lava' }, { ...zone, id: 2, kind: 'lava' }];
  show(battle);
  expect([crusts.count, lavas.count, patches.count, spikes.count]).toEqual([2, 2, 0, 0]);
});

it('rings Suigin during his fury and Kodama during her bloom, each in one colour', async () => {
  const { show, songs } = await createZones();
  const battle = battleOf('suigin', 'kodama');
  step(battle, [{ type: 'place', dragon: 'suigin', hex: firstPlace(battle, 'suigin') }]);
  step(battle, [{ type: 'place', dragon: 'kodama', hex: firstPlace(battle, 'kodama') }]);
  show(battle);
  expect(songs.count).toBe(0);
  battle.dragons[0]!.fury = 20;
  battle.bloom = 20;
  show(battle);
  expect(songs.count).toBe(3);
  const colors = Array.from(songs.instanceColor!.array.slice(0, 9)).map((value) => value.toFixed(3));
  expect(colors.slice(0, 3)).toEqual(colors.slice(3, 6));
  expect(colors.slice(0, 3)).not.toEqual(colors.slice(6, 9));
});

it('raises a ring of stones for a wall', async () => {
  const { show, stones, spikes } = await createZones();
  const battle = battleOf('ishigaki');
  battle.zones = [{ ...zone, kind: 'wall', radius: 4000 }];
  show(battle);
  expect(stones.count).toBeGreaterThan(20);
  expect(spikes.count).toBe(0);
});

it('rings the dragons that attack faster', async () => {
  const { show, songs } = await createZones();
  const battle = battleOf('okibi', 'tsukikage');
  step(battle, [{ type: 'place', dragon: 'tsukikage', hex: firstPlace(battle, 'tsukikage') }]);
  show(battle);
  expect(songs.count).toBe(0);
  step(battle, [{ type: 'place', dragon: 'okibi', hex: firstPlace(battle, 'okibi') }]);
  show(battle);
  expect(songs.count).toBe(1);
  battle.haste = { percent: 100, ticks: 20 };
  show(battle);
  expect(songs.count).toBe(4);
});

it('never draws more instances than it has room for', async () => {
  const { show, patches } = await createZones();
  const battle = battleOf('wakaba');
  battle.zones = Array.from({ length: 60 }, (_, id) => ({ ...zone, id, kind: 'thorns' as const }));
  show(battle);
  expect(patches.count).toBeLessThanOrEqual(patches.instanceMatrix.count);
});
