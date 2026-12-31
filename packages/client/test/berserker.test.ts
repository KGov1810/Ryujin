import { createBattle, enemies, forestEdge, sameRank, step, SWAYS } from '@ryujin/sim';
import type { Battle, DragonId, Enemy, EnemyKind } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const camera = new THREE.PerspectiveCamera();

function enemyOf(id: number, kind: EnemyKind, change: Partial<Enemy> = {}): Enemy {
  return { id, kind, progress: 2500 + id * 60, health: 90000, maxHealth: 100000, burnTicks: 0, burnDamage: 0, burnedBy: null, slowTicks: 0, slowPercent: 0, poisonTicks: 0, poisonDamage: 0, poisonStacks: 0, poisonedBy: null, rust: 0, bareTicks: 0, markTicks: 0, markPercent: 0, spores: null, trail: [], stunTicks: 0, swayed: 0, barred: 0, wall: 0, shell: 0, dropped: 0, heldBy: null, born: 0, route: 'path', ...change };
}

function battleOf(dragon: DragonId, crowd: Enemy[]): Battle {
  const battle = createBattle(forestEdge, 1, sameRank([dragon], 1));
  battle.enemies = crowd;
  return battle;
}

async function openCrowd() {
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const crowd = new EnemyCrowd();
  const cues = (crowd.object.children as THREE.InstancedMesh[]).find(({ renderOrder }) => renderOrder === 7)!;
  const show = (battle: Battle, elapsed = 0.016): number => {
    crowd.update(battle, 1, elapsed, 1, camera);
    return cues.count;
  };
  const cast = (battle: Battle, dragon: DragonId): number => {
    crowd.remember(battle);
    crowd.follow(battle, [{ type: 'power', dragon, source: dragon, targets: battle.enemies.map(({ id }) => id), at: [], rocks: [], strays: 0 }]);
    return show(battle);
  };
  return { crowd, show, cast };
}

describe('the cue of an enemy that resists a power', () => {
  it('shows over berserkers, not over the enemies that suffer it', async () => {
    const { cast } = await openCrowd();
    expect(cast(battleOf('shizuku', [enemyOf(1, 'soldier'), enemyOf(2, 'berserker'), enemyOf(3, 'runner')]), 'shizuku')).toBe(1);
  });

  it('shows over an enemy hit again while it still resists', async () => {
    const { cast } = await openCrowd();
    expect(cast(battleOf('shizuku', [enemyOf(1, 'soldier'), enemyOf(2, 'soldier', { swayed: SWAYS.length })]), 'shizuku')).toBe(1);
  });

  it('stays away from powers that only wound', async () => {
    const { cast } = await openCrowd();
    expect(cast(battleOf('okibi', [enemyOf(1, 'berserker'), enemyOf(2, 'soldier', { swayed: SWAYS.length })]), 'okibi')).toBe(0);
  });

  it('leaves after a moment and never comes back in the next battle', async () => {
    const { crowd, show, cast } = await openCrowd();
    const battle = battleOf('shizuku', [enemyOf(1, 'berserker')]);
    expect(cast(battle, 'shizuku')).toBe(1);
    expect(show(battle, 0.5)).toBe(1);
    expect(show(battle, 0.5)).toBe(0);
    cast(battle, 'shizuku');
    crowd.clear();
    expect(show(battle)).toBe(0);
  });

  it('stays readable when animations are reduced', async () => {
    calm = true;
    const { cast } = await openCrowd();
    expect(cast(battleOf('shizuku', [enemyOf(1, 'berserker')]), 'shizuku')).toBe(1);
  });
});

it('shows a berserker walking through a wall that stops the others', async () => {
  const { crowd, show } = await openCrowd();
  const battle = battleOf('ishigaki', [enemyOf(1, 'soldier'), enemyOf(2, 'berserker')]);
  const { enemyPosition } = await import('@ryujin/sim');
  battle.zones = [{ id: 1, kind: 'wall', dragon: 'ishigaki', at: enemyPosition(battle.level, battle.enemies[0]!.progress, 'path'), radius: 3000, left: 100, age: 0, every: 0, damage: 0 }];
  crowd.remember(battle);
  crowd.follow(battle, step(battle, []) ?? []);
  expect(battle.enemies.map(({ barred }) => barred > 0)).toEqual([true, false]);
  expect(show(battle)).toBe(1);
});

it('gives berserkers a warm shadow, so that they stand out in a crowd', async () => {
  const { crowd } = await openCrowd();
  const battle = battleOf('okibi', [enemyOf(1, 'soldier'), enemyOf(2, 'berserker')]);
  crowd.update(battle, 1, 0.016, 1, camera);
  const shadows = (crowd.object.children as THREE.InstancedMesh[]).find(({ count, instanceColor, material }) => count === 2 && instanceColor && (material as THREE.Material).opacity === 0.28)!;
  const [usual, warm] = [0, 1].map((i) => {
    const color = new THREE.Color();
    shadows.getColorAt(i, color);
    return color;
  });
  expect(warm!.r).toBeGreaterThan(usual!.r * 2);
  expect(warm!.r).toBeGreaterThan(warm!.b * 3);
});

it('draws a berserker with as few triangles as the other hunters', async () => {
  const { berserker } = await import('../src/scene/berserker.ts');
  const { bake } = await import('../src/scene/bake.ts');
  const { lit } = bake(berserker());
  const triangles = (lit.index?.count ?? lit.getAttribute('position').count) / 3;
  expect(triangles).toBeGreaterThan(200);
  expect(triangles).toBeLessThan(1600);
  lit.computeBoundingBox();
  expect(lit.boundingBox!.min.y).toBeGreaterThan(-0.05);
  expect(lit.boundingBox!.max.y).toBeLessThan(1.7);
  expect(enemies.berserker.dauntless).toBe(true);
});
