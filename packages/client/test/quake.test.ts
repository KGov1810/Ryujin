import { createBattle, enemies, forestEdge } from '@ryujin/sim';
import type { Battle, EnemyKind } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';

const models = vi.hoisted(() => ({ modelOf: vi.fn(), readyModel: vi.fn() }));
vi.mock('../src/scene/models.ts', () => models);

let calm = false;

beforeEach(() => {
  calm = false;
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
  models.modelOf.mockReturnValue(null);
  models.readyModel.mockReturnValue(null);
});

async function createRig() {
  const { CameraRig } = await import('../src/scene/camera.ts');
  const rig = new CameraRig(forestEdge);
  rig.fit(390, 844, { top: 0, bottom: 0 });
  const sway = (seconds: number): number => {
    let most = 0;
    for (let i = 0; i < Math.round(seconds / 0.01); i++) {
      rig.update(0.01);
      const { view } = rig.camera;
      if (view?.enabled) most = Math.max(most, Math.hypot(view.offsetX, view.offsetY));
    }
    return most;
  };
  return { rig, sway };
}

it('shakes the camera longer and harder for a heavier blow, and dies away', async () => {
  const light = await createRig();
  light.rig.jolt();
  const small = light.sway(0.1);
  expect(light.sway(0.3)).toBeLessThan(small);
  expect(light.sway(0.1)).toBe(0);
  const heavy = await createRig();
  heavy.rig.jolt(0.8);
  expect(heavy.sway(0.1)).toBeGreaterThan(small * 1.5);
});

it('never lets a new jolt shorten or add to one in progress', async () => {
  const alone = await createRig();
  const joined = await createRig();
  alone.rig.jolt(0.8);
  joined.rig.jolt(0.8);
  joined.rig.jolt(0.3);
  joined.rig.jolt(0.8);
  expect(joined.sway(0.5)).toBeCloseTo(alone.sway(0.5));
  expect(joined.sway(0.2)).toBeGreaterThan(0);
});

async function createLight() {
  const { Dimmer } = await import('../src/scene/dimmer.ts');
  const lights = [new THREE.HemisphereLight(), new THREE.DirectionalLight()] as const;
  lights[0].intensity = 1.3;
  lights[1].intensity = 2.1;
  const dimmer = new Dimmer(lights);
  dimmer.keep();
  const run = (seconds: number): number[] => Array.from({ length: Math.round(seconds / 0.01) }, () => (dimmer.update(0.01), lights[1].intensity));
  return { dimmer, lights, run };
}

it('darkens both lights by a third at most, fading in and out, then gives them back exactly', async () => {
  const { dimmer, lights, run } = await createLight();
  dimmer.dim(0.9, 1);
  const seen = run(1.02);
  expect(Math.min(...seen)).toBeCloseTo(2.1 * 0.67);
  expect(seen[0]!).toBeGreaterThan(2.1 * 0.9);
  expect(seen[90]!).toBeGreaterThan(seen[50]!);
  expect([lights[0].intensity, lights[1].intensity]).toEqual([1.3, 2.1]);
});

it('gives the light back at once when the battle restarts', async () => {
  const { dimmer, lights, run } = await createLight();
  dimmer.dim(0.3, 2);
  run(0.5);
  dimmer.clear();
  expect([lights[0].intensity, lights[1].intensity, dimmer.light]).toEqual([1.3, 2.1, 1]);
});

it('keeps the darkest of two dims that cross, without adding them', async () => {
  const { dimmer, run } = await createLight();
  dimmer.dim(0.3, 1);
  dimmer.dim(0.2, 2);
  expect(Math.min(...run(0.5))).toBeCloseTo(2.1 * 0.7);
  expect(run(0.7).at(-1)!).toBeCloseTo(2.1 * 0.8);
  expect(run(1).at(-1)).toBe(2.1);
});

it('keeps the lights of a new biome applied in the middle of a dim', async () => {
  const { dimmer, lights, run } = await createLight();
  dimmer.dim(0.3, 1);
  run(0.5);
  lights[0].intensity = 0.8;
  lights[1].intensity = 1;
  dimmer.keep();
  expect(lights[1].intensity).toBeCloseTo(0.7);
  run(0.6);
  expect([lights[0].intensity, lights[1].intensity]).toEqual([0.8, 1]);
});

function battleWith(...kinds: EnemyKind[]): Battle {
  const battle = createBattle(forestEdge, 1);
  battle.enemies = kinds.map((kind, id) => ({ id, kind, progress: 3000, health: 50, maxHealth: 100, burnTicks: 0, burnDamage: 0, burnedBy: null, slowTicks: 0, slowPercent: 0, poisonTicks: 0, poisonDamage: 0, poisonStacks: 0, poisonedBy: null, rust: 0, bareTicks: 0, markTicks: 0, markPercent: 0, spores: null, trail: [], stunTicks: 0, swayed: 0, barred: 0, wall: 0, shell: 0, dropped: 0, heldBy: null, born: 0, route: enemies[kind].flies ? 'air' : 'path' }));
  return battle;
}

async function createCrowd(...kinds: EnemyKind[]) {
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const crowd = new EnemyCrowd();
  const battle = battleWith(...kinds);
  const camera = new THREE.PerspectiveCamera();
  const show = (): void => crowd.update(battle, 1, 0.01, 1, camera);
  show();
  const placeOf = (kind: EnemyKind): THREE.Vector3 => {
    const body = crowd.object.children[Object.keys(enemies).indexOf(kind)] as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    body.getMatrixAt(0, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  };
  const highest = (kind: EnemyKind, frames: number): number => Math.max(...Array.from({ length: frames }, () => (show(), placeOf(kind).y)));
  return { crowd, battle, show, placeOf, highest };
}

it('makes a walker hop once and land exactly back, a colossus half as high, never a glider', async () => {
  const kinds = ['soldier', 'colossus', 'glider'] as const;
  const { crowd, show, placeOf } = await createCrowd(...kinds);
  const before = kinds.map(placeOf);
  crowd.quake(before[0]!, 50);
  const top = kinds.map(() => 0);
  for (let i = 0; i < 80; i++) {
    show();
    kinds.forEach((kind, k) => (top[k] = Math.max(top[k]!, placeOf(kind).y - before[k]!.y)));
  }
  expect(top[0]!).toBeGreaterThan(0.25);
  expect(top[1]! / top[0]!).toBeCloseTo(0.5, 1);
  expect(top[2]).toBe(0);
  expect(kinds.map(placeOf)).toEqual(before);
});

it('forgets hops and reactions when the battle restarts', async () => {
  const { crowd, placeOf, highest } = await createCrowd('soldier');
  const before = placeOf('soldier');
  crowd.quake(before, 2);
  crowd.react(0, 'toss', before);
  crowd.clear();
  expect(highest('soldier', 60)).toBe(before.y);
});

it('leaves a walker out of reach on the ground, and all of them when animations are reduced', async () => {
  const { crowd, placeOf, highest } = await createCrowd('soldier');
  const before = placeOf('soldier');
  crowd.quake(before.clone().setX(before.x + 3), 2);
  expect(highest('soldier', 60)).toBe(before.y);
  calm = true;
  crowd.quake(before, 2);
  expect(highest('soldier', 60)).toBe(before.y);
});
