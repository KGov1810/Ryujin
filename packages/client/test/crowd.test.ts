import { createBattle, forestEdge } from '@ryujin/sim';
import type { Battle, EnemyKind } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';

const models = vi.hoisted(() => ({ modelOf: vi.fn(), readyModel: vi.fn() }));
vi.mock('../src/scene/models.ts', () => models);

const camera = new THREE.PerspectiveCamera();
const model = { geometry: new THREE.BoxGeometry(), map: new THREE.Texture() };

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
  models.modelOf.mockReset().mockReturnValue(null);
  models.readyModel.mockReset().mockReturnValue(null);
});

function battleWith(...kinds: EnemyKind[]): Battle {
  const battle = createBattle(forestEdge, 1);
  battle.enemies = kinds.map((kind, id) => ({ id, kind, progress: 2000 + id * 900, health: 50, maxHealth: 100, burnTicks: 0, burnDamage: 0, slowTicks: 0, slowPercent: 0, poisonTicks: 0, poisonDamage: 0, poisonStacks: 0, stunTicks: 0, heldBy: null, born: 0, route: kind === 'glider' ? 'air' : 'path' }));
  return battle;
}

async function createCrowd() {
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const crowd = new EnemyCrowd();
  const meshes = crowd.object.children as THREE.InstancedMesh[];
  return { show: (battle: Battle) => crowd.update(battle, 1, 0.016, 1, camera), meshes, crowd };
}

it('replaces the built-in hunter by its model during a battle, in the same batch', async () => {
  const { show, meshes } = await createCrowd();
  const battle = battleWith('soldier', 'soldier', 'glider');
  show(battle);
  const [batches, soldier] = [meshes.length, meshes[0]!];
  expect(soldier.count).toBe(2);
  const builtIn = soldier.geometry;
  models.readyModel.mockImplementation((name) => (name === 'soldier' ? model : null));
  show(battle);
  expect(meshes).toHaveLength(batches);
  expect(soldier.geometry).not.toBe(builtIn);
  expect(soldier.geometry.getAttribute('position')).toBe(model.geometry.getAttribute('position'));
  expect((soldier.material as THREE.MeshLambertMaterial).map).toBe(model.map);
  expect(soldier.count).toBe(2);
  const upgraded = soldier.geometry;
  show(battle);
  expect(soldier.geometry).toBe(upgraded);
});

it('asks for a missing model when its hunters appear, not on every frame', async () => {
  const { show } = await createCrowd();
  const battle = battleWith('runner', 'glider');
  for (let i = 0; i < 5; i++) show(battle);
  expect(models.modelOf.mock.calls).toEqual([['runner']]);
  show(battleWith());
  show(battle);
  expect(models.modelOf).toHaveBeenCalledTimes(2);
});

it('draws a health bar only for wounded hunters', async () => {
  const { show, meshes } = await createCrowd();
  const battle = battleWith('soldier', 'swarm');
  battle.enemies[0]!.health = 100;
  show(battle);
  expect(meshes.at(-1)!.count).toBe(1);
});

it('tells frozen, stunned and poisoned hunters apart', async () => {
  const { show, meshes, crowd } = await createCrowd();
  const battle = battleWith('soldier', 'soldier', 'soldier', 'soldier');
  const [frozen, stunned, poisoned] = battle.enemies;
  crowd.ice(frozen!.id);
  frozen!.stunTicks = stunned!.stunTicks = poisoned!.poisonTicks = 20;
  show(battle);
  const body = meshes.find((mesh) => mesh.geometry.hasAttribute('stride') && mesh.count === 4)!;
  const colorOf = (slot: number): string => {
    const color = new THREE.Color();
    body.getColorAt(slot, color);
    return color.toArray().join();
  };
  expect(new Set([0, 1, 2, 3].map(colorOf)).size).toBe(4);
  frozen!.stunTicks = 0;
  show(battle);
  frozen!.stunTicks = 20;
  show(battle);
  expect(colorOf(0)).toBe(colorOf(1));
});

it('draws the raised hunters with the others, without a shadow nor a health bar', async () => {
  const { show, meshes } = await createCrowd();
  const battle = battleWith('soldier');
  battle.ghosts = [{ id: 1, dragon: 'gaikotsu', kind: 'soldier', route: 'path', progress: 1500, single: true, left: 60, age: 3, damage: 1 }];
  show(battle);
  const body = meshes.find((mesh) => mesh.geometry.hasAttribute('stride') && mesh.count > 0)!;
  const shadows = meshes[meshes.length - 4]!;
  expect([body.count, shadows.count]).toEqual([2, 1]);
  battle.ghosts = [];
  show(battle);
  expect(body.count).toBe(1);
});

it('slides an enemy that is dragged back instead of moving it at once', async () => {
  const { show, meshes, crowd } = await createCrowd();
  const battle = battleWith('soldier');
  const placeOf = (): THREE.Vector3 => {
    const matrix = new THREE.Matrix4();
    meshes.find((mesh) => mesh.geometry.hasAttribute('stride') && mesh.count === 1)!.getMatrixAt(0, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix).setY(0);
  };
  battle.enemies[0]!.progress = 6000;
  crowd.remember(battle);
  show(battle);
  const before = placeOf();
  battle.enemies[0]!.progress = 3000;
  crowd.follow(battle);
  show(battle);
  expect(placeOf().distanceTo(before)).toBeLessThan(0.7);
  for (let i = 0; i < 30; i++) show(battle);
  expect(placeOf().distanceTo(before)).toBeGreaterThan(2);
});

const heavy: EnemyKind[] = ['bearer', 'healer', 'colossus'];

it('asks for the models of the bearer, healer and colossus, and draws the built-in ones meanwhile', async () => {
  const { show, meshes } = await createCrowd();
  show(battleWith(...heavy));
  expect(models.modelOf.mock.calls).toEqual(heavy.map((kind) => [kind]));
  expect(meshes.filter((mesh) => mesh.geometry.hasAttribute('stride') && mesh.count === 1)).toHaveLength(3);
});

it('replaces the bearer, healer and colossus by their models during a battle', async () => {
  const { show, meshes } = await createCrowd();
  const battle = battleWith(...heavy);
  show(battle);
  const batches = meshes.length;
  models.readyModel.mockImplementation((name) => (heavy.includes(name) ? model : null));
  show(battle);
  expect(meshes).toHaveLength(batches);
  const upgraded = meshes.filter((mesh) => (mesh.material as THREE.MeshLambertMaterial).map === model.map);
  expect(upgraded.map((mesh) => mesh.count)).toEqual([1, 1, 1]);
});

it('remembers the height of a glider that dies, and lays its shadow on the land', async () => {
  const { show, meshes, crowd } = await createCrowd();
  const battle = battleWith('soldier', 'glider');
  crowd.land = () => 0.34;
  crowd.remember(battle);
  show(battle);
  const shadow = new THREE.Matrix4();
  const shadows = meshes.find((mesh) => !mesh.geometry.hasAttribute('stride') && mesh.count === 2)!;
  shadows.getMatrixAt(1, shadow);
  expect(shadow.elements[13]).toBeCloseTo(0.36);
  battle.enemies = [];
  expect(crowd.heightOf(0)).toBe(0);
  expect(crowd.heightOf(1)).toBeGreaterThan(1);
});
