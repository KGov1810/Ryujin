import { biomeRules, buildableCells, createBattle, enemies, FORGE, forestEdge, groundOf, hexKey, isMolten, isScorched, isShoreOfLava, LAVA, neighbors, parseTerrain, sameHex, SHELL, TERRAIN_COLUMNS, TERRAIN_ROWS, TICKS_PER_SECOND, toPlane } from '@ryujin/sim';
import type { BattleEvent, Enemy, EnemyKind, Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnemyCrowd } from '../src/scene/enemies.ts';
import { openStage } from './casts.ts';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

const FRAME = 1 / 30;
const RISEN = 0.34;
const TWO_FLOWS = LAVA.first + 2 * LAVA.every;
const levels: Level[] = biomeRules.volcano.terrains.map(({ rows }, i) => ({ ...forestEdge, id: `volcano-${i}`, biome: 'volcano', columns: TERRAIN_COLUMNS, rows: TERRAIN_ROWS, ...groundOf('volcano', parseTerrain(rows), true) }));
const level = levels[11]!;
const camera = new THREE.PerspectiveCamera();
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

type Patch = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

const nobody = { originOf: () => undefined, heightOf: () => 0 } as unknown as EnemyCrowd;
const keysOf = (cells: readonly Hex[]): Set<string> => new Set(cells.map(hexKey));

async function openVolcano(on: Level = level, crowd = nobody) {
  const { effects } = await openStage();
  const { biomes } = await import('../src/scene/biomes.ts');
  const { worldToHex } = await import('../src/scene/units.ts');
  const weather = biomes.volcano.weather!({ level: on, effects, crowd, rise: (hex) => (on.highlands!.some((cell) => sameHex(cell, hex)) ? RISEN : 0) });
  const [rims, flow] = weather.object.children[0]!.children as [Patch, Patch];
  const ring = weather.object.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  const emit = vi.spyOn(effects.sparks, 'emit');
  const battle = createBattle(on, 1);
  const show = (tick: number, elapsed = FRAME, alpha = 1): void => {
    battle.tick = tick;
    weather.update(battle, alpha, elapsed, tick / TICKS_PER_SECOND);
  };
  const placeOf = ({ geometry }: Patch, i: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(geometry.getAttribute('place') as THREE.BufferAttribute, i);
  const cellOf = (patch: Patch, i: number): Hex => {
    const { x, z } = placeOf(patch, i);
    return worldToHex(x, z);
  };
  const heatOf = (i: number, side: number): number => rims.geometry.getAttribute(`heat${Math.trunc(side / 3)}`).getComponent(i, side % 3);
  const hotCells = (): Hex[] => Array.from({ length: rims.geometry.instanceCount }, (_, i) => i).filter((i) => [0, 1, 2, 3, 4, 5].some((side) => heatOf(i, side) > 0)).map((i) => cellOf(rims, i));
  return { effects, weather, rims, flow, ring, emit, battle, show, placeOf, cellOf, heatOf, hotCells };
}

function enemyOf(id: number, kind: EnemyKind, change: Partial<Enemy> = {}): Enemy {
  return { id, kind, progress: 3000, health: 1000, maxHealth: 1000, burnTicks: 0, burnDamage: 0, burnedBy: null, slowTicks: 0, slowPercent: 0, poisonTicks: 0, poisonDamage: 0, poisonStacks: 0, poisonedBy: null, rust: 0, bareTicks: 0, markTicks: 0, markPercent: 0, spores: null, trail: [], stunTicks: 0, swayed: 0, barred: 0, wall: 0, shell: 0, dropped: 0, heldBy: null, born: 0, route: 'path', ...change };
}

describe.each(levels)('the lava of $id', (on) => {
  it('burns the ground of the cells that touch the lava, and of no other', async () => {
    const { scorchOf } = await import('../src/scene/volcano.ts');
    const { createGround } = await import('../src/scene/ground.ts');
    const { hexToWorld } = await import('../src/scene/units.ts');
    const scorch = scorchOf(on, createGround(on, 0));
    for (const hex of [...buildableCells(on), ...on.path, ...on.detour!]) {
      const { x, z } = hexToWorld(hex);
      for (const [dx, dz] of [[0, 0], [0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]] as const) expect(scorch(x + dx, z + dz)).toBe(isShoreOfLava(on, hex) ? 1 : 0);
    }
  });

  it('runs along the main road, cell after cell, bends included', async () => {
    const { flow, placeOf } = await openVolcano(on);
    const { hexToWorld } = await import('../src/scene/units.ts');
    const { place, links } = flow.geometry.attributes as Record<string, THREE.BufferAttribute>;
    expect(place!.count).toBe(on.path.length + 1);
    for (let i = 1; i < place!.count; i++) {
      const step = place!.getW(i);
      const at = hexToWorld(on.path[step]!);
      expect([placeOf(flow, i).x, placeOf(flow, i).z]).toEqual([expect.closeTo(at.x, 4), expect.closeTo(at.z, 4)]);
      const [before, after] = [step > 0 ? hexToWorld(on.path[step - 1]!) : null, hexToWorld(on.path[step + 1] ?? on.path[step]!)];
      if (before) expect([links!.getX(i), links!.getY(i)]).toEqual([expect.closeTo(before.x - at.x, 4), expect.closeTo(before.z - at.z, 4)]);
      expect([links!.getZ(i), links!.getW(i)]).toEqual([expect.closeTo(after.x - at.x, 4), expect.closeTo(after.z - at.z, 4)]);
    }
  });

  it('heats exactly the cells where a dragon stops, on the sides that touch the lava', async () => {
    calm = true;
    const { rims, show, hotCells, cellOf, heatOf } = await openVolcano(on);
    const cells = [...buildableCells(on), ...on.detour!.filter((hex) => !on.path.some((cell) => sameHex(cell, hex)))];
    for (let tick = LAVA.first - 5; tick < TWO_FLOWS; tick += 7) {
      show(tick);
      expect(keysOf(hotCells())).toEqual(keysOf(cells.filter((hex) => isScorched(on, hex, tick))));
      for (let i = 0; i < rims.geometry.instanceCount; i++) {
        neighbors(cellOf(rims, i)).forEach((hex, side) => {
          const step = on.path.findIndex((cell) => sameHex(cell, hex));
          expect(heatOf(i, side)).toBe(isMolten(on, step, tick) ? 1 : 0);
        });
      }
    }
  });

  it('stays within four draw calls and six thousand triangles', async () => {
    const { weather, show, battle } = await openVolcano(on);
    battle.enemies = [enemyOf(1, 'smith', { born: LAVA.first + 50 - FORGE.first + 1 })];
    show(LAVA.first + 50);
    const cost = { calls: 0, triangles: 0 };
    weather.object.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const { index, instanceCount = 1 } = node.geometry as THREE.InstancedBufferGeometry;
      cost.calls += 1;
      cost.triangles += (index!.count / 3) * instanceCount;
    });
    expect(cost.triangles).toBeGreaterThan(on.path.length);
    expect(cost.calls).toBeLessThanOrEqual(4);
    expect(cost.triangles).toBeLessThanOrEqual(6000);
  });
});

it('keeps the front of the lava on the cells that burn the walkers, at every moment', async () => {
  const { flow, show } = await openVolcano();
  const cycle = LAVA.every / LAVA.pace;
  for (let tick = 0; tick < TWO_FLOWS; tick++) {
    show(tick);
    const front = flow.material.uniforms['uFront']!.value as number;
    level.path.forEach((_, step) => {
      const since = front - step;
      const age = since < 0 ? since : since % cycle;
      expect(age >= 0 && age < LAVA.ticks / LAVA.pace, `cell ${step} at tick ${tick}`).toBe(isMolten(level, step, tick));
    });
    if (level.path.some((_, step) => isMolten(level, step, tick))) expect(flow.geometry.instanceCount).toBeGreaterThan(0);
  }
});

it('advances between two ticks', async () => {
  const { flow, show } = await openVolcano();
  const fronts = [0, 0.5, 1].map((alpha) => (show(400, FRAME, alpha), flow.material.uniforms['uFront']!.value as number));
  expect(fronts[1]! - fronts[0]!).toBeCloseTo(0.5 / LAVA.pace);
  expect(fronts[2]! - fronts[1]!).toBeCloseTo(0.5 / LAVA.pace);
});

it('announces every flow two seconds ahead, with a glow and smoke at the gate', async () => {
  const { flow, show, emit, placeOf } = await openVolcano();
  const warning = (): number => flow.material.uniforms['uWarning']!.value as number;
  show(LAVA.first - 2 * TICKS_PER_SECOND - 10);
  expect([warning(), flow.geometry.instanceCount]).toEqual([0, 0]);
  for (const start of [LAVA.first, LAVA.first + LAVA.every]) {
    emit.mockClear();
    const glow = [38, 20, 1].map((left) => (show(start - left, 1), warning()));
    expect(glow[0]).toBeGreaterThan(0);
    expect(glow[1]).toBeGreaterThan(glow[0]!);
    expect(glow[2]).toBeGreaterThan(0.95);
    const smoke = emit.mock.calls.map(([spark]) => spark).filter(({ look }) => look === 'dust');
    expect(smoke.length).toBeGreaterThan(0);
    for (const { at } of smoke) expect(at.distanceTo(placeOf(flow, 1))).toBeLessThan(2.2);
    show(start);
    expect(warning()).toBe(0);
  }
});

it('licks with flames the dragons that the lava stops, and them only', async () => {
  const { battle, show, emit } = await openVolcano();
  const tick = LAVA.first + 60;
  const free = buildableCells(level);
  const [hot, safe] = [free.find((hex) => isScorched(level, hex, tick))!, free.find((hex) => !isShoreOfLava(level, hex))!];
  const flamesNear = (hex: Hex): number => {
    battle.dragons = [{ id: 'okibi', hex, cooldown: 0, held: 0, dulled: 0, attacks: 0, fury: 0, focus: 0, since: 0, lead: 0, arrived: 0, felled: 0, molting: 0, trick: 0, beats: 0, rolling: 0 }];
    emit.mockClear();
    show(tick, 1);
    const at = toPlane(hex);
    return emit.mock.calls.filter(([spark]) => spark.look === 'flame' && Math.hypot(spark.at.x - at.x / 1000, spark.at.z - at.z / 1000) < 1.2).length;
  };
  expect([flamesNear(hot), flamesNear(safe)]).toEqual([1, 0]);
});

it('lays the heat on the top of a high rock, and on the ground elsewhere', async () => {
  const on = levels.find(({ highlands }, i) => highlands!.some((hex) => isShoreOfLava(levels[i]!, hex)))!;
  const { rims, placeOf, cellOf } = await openVolcano(on);
  const heights = Array.from({ length: rims.geometry.getAttribute('place').count }, (_, i) => ({ y: placeOf(rims, i).y, isHigh: on.highlands!.some((hex) => sameHex(hex, cellOf(rims, i))) }));
  expect(heights.some(({ isHigh }) => isHigh)).toBe(true);
  for (const { y, isHigh } of heights) expect(y > RISEN).toBe(isHigh);
});

it('leaves nothing behind when the battle restarts', async () => {
  const { weather, flow, rims, ring, show, battle, emit, heatOf } = await openVolcano();
  battle.enemies = [enemyOf(1, 'smith', { born: LAVA.first })];
  show(LAVA.first + FORGE.first);
  weather.play!({ type: 'forge', enemies: [1], from: { x: 0, z: 0 } }, battle);
  weather.clear!();
  expect([flow.geometry.instanceCount, rims.geometry.instanceCount, ring.scale.x]).toEqual([0, 0, 0]);
  battle.enemies = [];
  emit.mockClear();
  show(1, 1);
  show(20, 1);
  expect(emit).not.toHaveBeenCalled();
  expect([flow.geometry.instanceCount, rims.geometry.instanceCount, ring.scale.x]).toEqual([0, 0, 0]);
  for (let i = 0; i < rims.geometry.getAttribute('place').count; i++) for (let side = 0; side < 6; side++) expect(heatOf(i, side)).toBe(0);
});

it('draws nothing on a road without lava', async () => {
  const { lava: _, ...dry } = level;
  const { flow, rims, show, emit } = await openVolcano(dry);
  for (const tick of [LAVA.first - 5, LAVA.first + 60]) show(tick, 1);
  expect([flow.geometry.instanceCount, rims.geometry.instanceCount, emit.mock.calls.length]).toEqual([0, 0, 0]);
});

it('shows a still lava when animations are reduced', async () => {
  calm = true;
  const { flow, rims, show, emit, hotCells } = await openVolcano();
  for (const tick of [LAVA.first - 10, LAVA.first + 40, LAVA.first + 41]) show(tick, 1);
  expect(emit).not.toHaveBeenCalled();
  for (const { material } of [flow, rims]) expect(material.uniforms['uTime']!.value).toBe(0);
  expect(flow.geometry.instanceCount).toBeGreaterThan(0);
  expect(hotCells().length).toBeGreaterThan(0);
});

it('warms a cell little by little when animations play', async () => {
  const { show, rims, heatOf } = await openVolcano();
  const warmest = (): number => Math.max(...Array.from({ length: rims.geometry.getAttribute('place').count }, (_, i) => Math.max(...[0, 1, 2, 3, 4, 5].map((side) => heatOf(i, side)))));
  show(LAVA.first);
  expect(warmest()).toBeGreaterThan(0);
  expect(warmest()).toBeLessThan(0.5);
  for (let i = 0; i < 10; i++) show(LAVA.first);
  expect(warmest()).toBe(1);
});

async function openArmoury() {
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const crowd = new EnemyCrowd();
  const shells = crowd.object.children.find((mesh) => (mesh as THREE.Mesh).geometry.hasAttribute('fit0')) as THREE.InstancedMesh;
  const battle = createBattle(level, 1);
  const show = (seconds = FRAME): void => {
    for (let t = 0; t < seconds; t += FRAME) crowd.update(battle, 1, FRAME, t, camera);
  };
  const fitsOf = (slot = 0): number[] => [0, 1].flatMap((half) => [0, 1, 2].map((i) => shells.geometry.getAttribute(`fit${half}`).getComponent(slot, i)));
  const worn = (slot = 0): number => fitsOf(slot).filter((fit) => fit === 0).length;
  const flying = (slot = 0): number => fitsOf(slot).filter((fit) => fit > 0 && fit < 1).length;
  const sizeOf = (slot = 0): THREE.Vector3 => {
    const matrix = new THREE.Matrix4();
    shells.getMatrixAt(slot, matrix);
    return new THREE.Vector3().setFromMatrixScale(matrix);
  };
  return { crowd, shells, battle, show, worn, flying, fitsOf, sizeOf };
}

describe('the plates of an armour', () => {
  it('cover a hunter born armoured from his first step, and nobody else', async () => {
    const { shells, battle, show, worn } = await openArmoury();
    battle.enemies = [enemyOf(1, 'soldier'), enemyOf(2, 'plated', { shell: SHELL.hits })];
    show();
    expect([shells.count, worn()]).toEqual([1, SHELL.hits]);
  });

  it('fly away one by one, one for each hit', async () => {
    const { battle, show, worn, flying } = await openArmoury();
    const plated = enemyOf(2, 'plated', { shell: SHELL.hits });
    battle.enemies = [plated];
    show();
    for (let hits = SHELL.hits - 1; hits > 0; hits--) {
      plated.shell = hits;
      show();
      expect([worn(), flying()]).toEqual([hits, 1]);
      show(1);
      expect([worn(), flying()]).toEqual([hits, 0]);
    }
  });

  it('burst all together when the armour breaks, then leave nothing to draw', async () => {
    const { shells, battle, show, worn, flying } = await openArmoury();
    const plated = enemyOf(2, 'plated', { shell: 1 });
    battle.enemies = [plated];
    show();
    plated.shell = 0;
    show();
    expect([worn(), flying()]).toEqual([0, 6]);
    show(1);
    expect(shells.count).toBe(0);
  });

  it.each(['soldier', 'glider', 'smith'] as const)('come from afar onto a %s that the boss arms', async (kind) => {
    const { shells, battle, show, worn, fitsOf } = await openArmoury();
    const armed = enemyOf(3, kind);
    battle.enemies = [armed];
    show();
    expect(shells.count).toBe(0);
    armed.shell = FORGE.hits;
    show();
    expect(fitsOf().filter((fit) => fit < 0)).toHaveLength(FORGE.hits);
    expect(worn()).toBe(0);
    show(1.5);
    expect(worn()).toBe(FORGE.hits);
  });

  it('fit the size of the one who wears them', async () => {
    const { battle, show, sizeOf } = await openArmoury();
    battle.enemies = [enemyOf(1, 'plated', { shell: SHELL.hits }), enemyOf(2, 'smith', { shell: FORGE.hits })];
    show();
    const [common, boss] = [sizeOf(0), sizeOf(1)];
    expect(boss.x / common.x).toBeGreaterThan(1.8);
    expect(boss.y / common.y).toBeGreaterThan(1.8);
  });

  it('leave with the hunter, and with the battle', async () => {
    const { crowd, shells, battle, show, worn } = await openArmoury();
    battle.enemies = [enemyOf(2, 'plated', { shell: 2 })];
    show();
    battle.enemies = [];
    show();
    expect(shells.count).toBe(0);
    battle.enemies = [enemyOf(2, 'plated', { shell: 2 })];
    show();
    crowd.clear();
    battle.enemies = [enemyOf(2, 'plated', { shell: SHELL.hits })];
    show();
    expect(worn()).toBe(SHELL.hits);
  });

  it('appear and disappear at once when animations are reduced', async () => {
    calm = true;
    const { shells, battle, show, worn, flying } = await openArmoury();
    const armed = enemyOf(3, 'soldier', { shell: FORGE.hits });
    battle.enemies = [armed];
    show();
    expect(worn()).toBe(FORGE.hits);
    armed.shell = 2;
    show();
    expect([worn(), flying()]).toEqual([2, 0]);
    armed.shell = 0;
    show();
    show();
    expect(shells.count).toBe(0);
  });
});

describe('the hammer of the smith', () => {
  const blowOf = (...armed: number[]): Extract<BattleEvent, { type: 'forge' }> => ({ type: 'forge', enemies: armed, from: { x: 0, z: 0 } });
  const born = 10;

  async function openForge(...escort: Enemy[]) {
    const { EnemyCrowd } = await import('../src/scene/enemies.ts');
    const { lava: _, ...dry } = level;
    const crowd = new EnemyCrowd();
    const stage = await openVolcano(dry, crowd);
    const { battle, weather, effects, ring } = stage;
    battle.enemies = [enemyOf(1, 'smith', { born }), ...escort];
    const quake = vi.fn();
    effects.onQuake = quake;
    const advance = (age: number, event?: BattleEvent): void => {
      battle.tick = born + age;
      crowd.update(battle, 1, 0.05, 1, camera);
      if (event) weather.play!(event, battle);
      weather.update(battle, 1, 0.05, 1);
    };
    const radius = (): number => (ring.scale.x === 0 ? 0 : (ring.material.uniforms['uRadius']!.value as number));
    const light = (): number => ring.material.uniforms['uLight']!.value as number;
    return { ...stage, crowd, quake, advance, radius, light };
  }

  it('gathers its fire before every blow, and at no other time', async () => {
    const { advance, radius, light } = await openForge();
    for (const blow of [FORGE.first, FORGE.first + FORGE.every]) {
      advance(blow - 40);
      expect(radius()).toBe(0);
      const gathered = [20, 10, 2].map((left) => (advance(blow - left), { radius: radius(), light: light() }));
      expect(gathered.every((ring) => ring.radius > 0)).toBe(true);
      expect(gathered[2]!.radius).toBeLessThan(gathered[0]!.radius);
      expect(gathered[2]!.light).toBeGreaterThan(gathered[0]!.light);
      advance(blow + 40);
      expect(radius()).toBe(0);
    }
  });

  it('strikes once the hammer is down: the ground shakes, sparks fly, and a ring runs to the reach of the armour', async () => {
    const { advance, quake, emit, radius, ring, crowd } = await openForge(enemyOf(2, 'soldier', { progress: 3600 }));
    advance(FORGE.first, blowOf(2));
    expect(quake).not.toHaveBeenCalled();
    const widest = Array.from({ length: 30 }, (_, i) => (advance(FORGE.first + i + 1), radius()));
    expect(quake).toHaveBeenCalledOnce();
    const hammer = crowd.originOf(1)!;
    expect(Math.hypot(ring.position.x - hammer.x, ring.position.z - hammer.z)).toBeLessThan(0.6);
    expect(emit.mock.calls.filter(([{ look }]) => look === 'shard').length).toBeGreaterThan(30);
    expect(Math.max(...widest)).toBeCloseTo((FORGE.range + 0.5) * 1.732, 1);
    expect(radius()).toBe(0);
  });

  it('sends its fire to each of those it arms, the smith included', async () => {
    const { advance, effects, crowd } = await openForge(enemyOf(2, 'soldier', { progress: 3600 }), enemyOf(3, 'glider', { route: 'air' }), enemyOf(4, 'soldier', { progress: 9000 }));
    const trail = vi.spyOn(effects.ribbons, 'trail');
    advance(FORGE.first, blowOf(2, 3));
    for (let i = 1; i < 8; i++) advance(FORGE.first + i);
    expect(trail).toHaveBeenCalledTimes(2);
    const [, [, , above]] = trail.mock.calls as unknown as [unknown[], [unknown, unknown, THREE.Vector3]];
    expect(above.y).toBeGreaterThan(crowd.heightOf(3));
    advance(FORGE.first + FORGE.every, blowOf(1));
    for (let i = 1; i < 8; i++) advance(FORGE.first + FORGE.every + i);
    expect(trail).toHaveBeenCalledTimes(3);
  });

  it('strikes even if the smith falls during his blow', async () => {
    const { advance, battle, quake } = await openForge(enemyOf(2, 'soldier'));
    advance(FORGE.first, blowOf(2));
    battle.enemies.splice(0, 1);
    for (let i = 1; i < 8; i++) advance(FORGE.first + i);
    expect(quake).toHaveBeenCalledOnce();
  });

  it('is raised before the blow and comes down after it', async () => {
    const { crowd, battle, advance } = await openForge();
    battle.dragons = [{ id: 'okibi', hex: buildableCells(level)[0]!, cooldown: 0, held: 0, dulled: 0, attacks: 0, fury: 0, focus: 0, since: 0, lead: 0, arrived: 0, felled: 0, molting: 0, trick: 0, beats: 0, rolling: 0 }];
    const body = crowd.object.children[Object.keys(enemies).indexOf('smith')] as THREE.InstancedMesh;
    const raised = [FORGE.first - 20, FORGE.first - 1, FORGE.first + 6].map((age) => (advance(age), -body.geometry.getAttribute('jolt').getX(0)));
    expect(raised[1]).toBeGreaterThan(0.9);
    expect(Math.max(raised[0]!, raised[2]!)).toBeCloseTo(0);
    const { gaits } = await import('../src/scene/hunters.ts');
    expect(gaits.smith.hurl).toBeGreaterThan(1.5);
  });

  it('shows the reach of the blow at once, with fewer sparks, when animations are reduced', async () => {
    const usual = await openForge();
    usual.advance(FORGE.first, blowOf(1));
    for (let i = 1; i < 5; i++) usual.advance(FORGE.first + i);
    calm = true;
    const quiet = await openForge();
    quiet.advance(FORGE.first, blowOf(1));
    expect(quiet.radius()).toBeCloseTo((FORGE.range + 0.5) * 1.732, 1);
    expect(quiet.quake).not.toHaveBeenCalled();
    expect(quiet.emit.mock.calls.length).toBeLessThan(usual.emit.mock.calls.length / 2);
  });
});

it.each([['plated', 1400, 1.1, 2], ['smith', 3500, 2.4, 3.4]] as const)('draws the %s within its budget, at its size', async (kind, most, low, high) => {
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const { geometry } = new EnemyCrowd().object.children[Object.keys(enemies).indexOf(kind)] as THREE.InstancedMesh;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  expect(geometry.getAttribute('position').count / 3).toBeLessThanOrEqual(most);
  expect(min.y).toBeGreaterThan(-0.05);
  expect(max.y).toBeGreaterThan(low);
  expect(max.y).toBeLessThan(high);
});

it.each([
  ['smith', 'hammer', ([x, , z]: number[]) => x! < -0.4 && z! > 0.92, [255, 0, 255, 255]],
  ['plated', 'mace', ([x, y]: number[]) => x! > 0.36 && y! > 0.75, [0, 255, 255, 255]],
] as const)('moves the %s and the %s as one rigid piece with the hand that holds it', async (kind, _, isHeld, arms) => {
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const { geometry } = new EnemyCrowd().object.children[Object.keys(enemies).indexOf(kind)] as THREE.InstancedMesh;
  const [position, weights] = [geometry.getAttribute('position'), geometry.getAttribute('arms') as THREE.BufferAttribute];
  const held = Array.from({ length: position.count }, (_, i) => i).filter((i) => isHeld([position.getX(i), position.getY(i), position.getZ(i)]));
  expect(held.length).toBeGreaterThan(60);
  for (const i of held) expect([...weights.array.slice(i * 4, i * 4 + 4)]).toEqual(arms);
});

it('steams over the hot springs and the vents that the ground shows', async () => {
  const { biomes } = await import('../src/scene/biomes.ts');
  const { createTerrain } = await import('../src/scene/terrain.ts');
  const { worldToHex } = await import('../src/scene/units.ts');
  const { discard } = await import('../src/scene/decor.ts');
  const { soil, plants } = biomes.volcano;
  for (const on of levels.slice(0, 6)) {
    const { object } = createTerrain(on, biomes.volcano);
    const wet = new Set<string>();
    const matrix = new THREE.Matrix4();
    object.traverse((node) => {
      if (!(node instanceof THREE.InstancedMesh) || (node.geometry !== soil!.pond() && node.geometry !== plants()[1]!.geometry)) return;
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, matrix);
        const { x, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
        const hex = worldToHex(x, z);
        if (on.obstacles.some((cell) => sameHex(cell, hex))) wet.add(hexKey(hex));
      }
    });
    const { geometry } = soil!.stir(on) as THREE.Mesh;
    const [place, seed] = [geometry.getAttribute('place'), geometry.getAttribute('seed')];
    const steaming = new Set<string>();
    for (let i = 0; i < place.count; i++) if (seed.getW(i) === 1) steaming.add(hexKey(worldToHex(place.getX(i), place.getZ(i))));
    expect(steaming).toEqual(wet);
    expect(wet.size).toBeGreaterThan(0);
    discard(object);
  }
});

it('carves whole props whose faces look the way their light falls', async () => {
  const { carved } = await import('../src/scene/props.ts');
  const { volcanoProps } = await import('../src/scene/volcano-props.ts');
  for (const [name, carving] of Object.entries(volcanoProps)) {
    const geometry = carved(carving);
    const [position, normal, index] = [geometry.getAttribute('position'), geometry.getAttribute('normal'), geometry.index!];
    expect(Math.max(...index.array), name).toBeLessThan(position.count);
    let [agree, area] = [0, 0];
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => index.getX(i + k));
      const [a, b, c] = corners.map((corner) => new THREE.Vector3().fromBufferAttribute(position, corner)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const face = b.sub(a).cross(c.sub(a));
      const light = corners.reduce((sum, corner) => sum.add(new THREE.Vector3().fromBufferAttribute(normal, corner)), new THREE.Vector3());
      area += face.length();
      if (face.dot(light) > 0) agree += face.length();
    }
    expect(agree / area, name).toBeGreaterThan(0.95);
    expect(geometry.boundingSphere!.radius, name).toBeLessThan(1.6);
  }
});
