import { createBattle, enemies, enemyPosition, forestEdge, step } from '@ryujin/sim';
import type { Battle, BattleEvent, EnemyKind, RuleId } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  battle.enemies = kinds.map((kind, id) => ({ id, kind, progress: 2000 + id * 900, health: 50, maxHealth: 100, burnTicks: 0, burnDamage: 0, burnedBy: null, slowTicks: 0, slowPercent: 0, poisonTicks: 0, poisonDamage: 0, poisonStacks: 0, poisonedBy: null, rust: 0, bareTicks: 0, markTicks: 0, markPercent: 0, spores: null, trail: [], stunTicks: 0, swayed: 0, barred: 0, wall: 0, shell: 0, dropped: 0, heldBy: null, born: 0, route: enemies[kind].flies ? 'air' : 'path' }));
  return battle;
}

async function createCrowd() {
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const crowd = new EnemyCrowd();
  const meshes = crowd.object.children.filter((child) => child instanceof THREE.InstancedMesh);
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
  battle.ghosts = [{ id: 1, dragon: 'gaikotsu', kind: 'soldier', route: 'path', progress: 1500, single: true, left: 60, age: 3, every: 10, radius: 900, damage: 1 }];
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
  const ready = (): number => meshes.filter((mesh) => (mesh.material as THREE.MeshLambertMaterial).map === model.map).length;
  expect(heavy.map(() => (show(battle), ready()))).toEqual([1, 2, 3]);
  expect(meshes).toHaveLength(batches);
  const upgraded = meshes.filter((mesh) => (mesh.material as THREE.MeshLambertMaterial).map === model.map);
  expect(upgraded.map((mesh) => mesh.count)).toEqual([1, 1, 1]);
});

it('fetches the model of a boss as soon as its battle starts, without waiting for it to appear', async () => {
  const { show } = await createCrowd();
  const battle = battleWith('glider');
  battle.level = { ...forestEdge, waves: [{ delay: 1, groups: [{ enemy: 'soldier', count: 1, every: 1 }, { enemy: 'commodore', count: 1, every: 1 }] }] };
  for (let i = 0; i < 5; i++) show(battle);
  expect(models.modelOf.mock.calls).toEqual([['commodore']]);
});

it('replaces the commodore by its model, and keeps it in the air without joints', async () => {
  const { show, meshes } = await createCrowd();
  models.readyModel.mockImplementation((name) => (name === 'commodore' ? model : null));
  show(battleWith('commodore'));
  const body = meshes[Object.keys(enemies).indexOf('commodore')]!;
  expect((body.material as THREE.MeshLambertMaterial).map).toBe(model.map);
  expect(Object.keys(body.geometry.attributes).sort()).toEqual(['cleft', 'jolt', 'normal', 'position', 'stride', 'uv']);
});

it('stays under the sixteen attributes of a phone', async () => {
  const { meshes } = await createCrowd();
  const slots = { instanceMatrix: 4, instanceColor: 1 };
  for (const body of meshes.slice(0, Object.keys(enemies).length)) expect(Object.keys(body.geometry.attributes).length + slots.instanceMatrix + slots.instanceColor).toBeLessThanOrEqual(16);
});

describe('a body that is cleft', () => {
  const gapOf = (body: THREE.InstancedMesh, slot = 0): number => body.geometry.getAttribute('cleft').getW(slot);

  it('parts after the wait, then closes exactly', async () => {
    const { show, meshes, crowd } = await createCrowd();
    const battle = battleWith('soldier', 'soldier', 'glider');
    show(battle);
    crowd.cleave([0, 2], 0.32);
    const gaps = Array.from({ length: 80 }, () => {
      show(battle);
      return gapOf(meshes[0]!);
    });
    expect(gaps.slice(0, 19)).toEqual(Array.from({ length: 19 }, () => 0));
    expect(Math.max(...gaps)).toBeGreaterThan(0.1);
    expect(gaps.slice(55).every((gap) => gap === 0)).toBe(true);
    expect(gapOf(meshes[0]!, 1)).toBe(0);
  });

  it('opens a flying enemy too, and stays whole with reduced motion', async () => {
    for (const calm of [false, true]) {
      vi.resetModules();
      vi.stubGlobal('window', { matchMedia: () => ({ matches: calm }) });
      const { show, meshes, crowd } = await createCrowd();
      const battle = battleWith('glider');
      crowd.cleave([0], 0);
      for (let i = 0; i < 8; i++) show(battle);
      expect(gapOf(meshes[Object.keys(enemies).indexOf('glider')]!) > 0).toBe(!calm);
    }
  });
});

it('turns an enemy to brass when the needle lands, and leaves the others to the ice', async () => {
  const { show, meshes, crowd } = await createCrowd();
  const battle = battleWith('soldier', 'soldier');
  show(battle);
  for (const enemy of battle.enemies) Object.assign(enemy, { stunTicks: 80 });
  for (const id of [0, 1]) crowd.ice(id);
  crowd.seize(0, 'clockhand', 0.1);
  const tintOf = (slot: number): number[] => {
    const tint = new THREE.Color();
    meshes[0]!.getColorAt(slot, tint);
    return tint.toArray().map((value) => Number(value.toFixed(2)));
  };
  show(battle);
  const [flying, iced] = [tintOf(0), tintOf(1)];
  expect(flying).toEqual([1, 1, 1]);
  for (let i = 0; i < 10; i++) show(battle);
  expect(tintOf(1)).toEqual(iced);
  expect(tintOf(0)[0]).toBeGreaterThan(tintOf(0)[2]! * 2);
});

it('keeps a net on a stopped enemy, then lets it go', async () => {
  const { show, crowd } = await createCrowd();
  crowd.dress(new Map([['net', new THREE.BoxGeometry()]]));
  const battle = battleWith('soldier', 'soldier');
  const netsOf = (): number => {
    let count = 0;
    crowd.object.traverse((node) => { if (node.name === 'net') count = (node as THREE.InstancedMesh).count; });
    return count;
  };
  battle.enemies[0]!.stunTicks = 30;
  crowd.seize(0, 'net');
  crowd.seize(1, 'net');
  show(battle);
  expect(netsOf()).toBe(1);
  battle.enemies[0]!.stunTicks = 0;
  for (let i = 0; i < 40; i++) show(battle);
  expect(netsOf()).toBe(0);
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

it.each(['huntsman', 'apothecary'] as const)('leaves the health of the %s to the bar at the top of the screen', async (boss) => {
  const { show, meshes } = await createCrowd();
  show(battleWith(boss, 'soldier'));
  expect(meshes.at(-1)!.count).toBe(1);
});

const CAGES = [3000, 9000];

async function breakCages(rule?: RuleId) {
  const { crowd, meshes } = await createCrowd();
  const { toWorld } = await import('../src/scene/units.ts');
  const battle = createBattle({ ...forestEdge, ...(rule ? { rule } : {}), waves: [{ delay: 1, groups: [{ enemy: 'cager', count: 2, every: 1 }] }] }, 1);
  const advance = (elapsed: number): BattleEvent[] => {
    crowd.remember(battle);
    const events = step(battle, []);
    crowd.follow(battle, events);
    crowd.update(battle, 1, elapsed, 1, camera);
    return events;
  };
  while (battle.enemies.length < 2) advance(0);
  battle.enemies.forEach((enemy, i) => (enemy.progress = CAGES[i]!));
  advance(0);
  const cages = battle.enemies.map(({ id }) => crowd.originOf(id)!);
  for (const enemy of battle.enemies) enemy.health = 0;
  advance(0);
  const kind = Object.keys(enemies).indexOf('swarm');
  const matrix = new THREE.Matrix4();
  const hounds = (): THREE.Vector3[] => Array.from({ length: meshes[kind]!.count }, (_, slot) => (meshes[kind]!.getMatrixAt(slot, matrix), new THREE.Vector3().setFromMatrixPosition(matrix)));
  const road = (): THREE.Vector3[] => battle.enemies.map(({ progress, route }) => toWorld(enemyPosition(battle.level, progress, route), -0.12));
  return { battle, cages, hounds, road, advance };
}

it('lets the hounds out of the very cage that breaks, then drops them on the road', async () => {
  const { battle, cages, hounds, road, advance } = await breakCages();
  expect(cages[0]!.distanceTo(cages[1]!)).toBeGreaterThan(3);
  expect(battle.enemies.map(({ kind }) => kind)).toEqual(Array(8).fill('swarm'));
  for (const [i, hound] of hounds().entries()) expect(hound.distanceTo(cages[Math.trunc(i / 4)]!)).toBeLessThan(0.01);
  const heights: number[] = [];
  for (let i = 0; i < 14; i++) {
    advance(TICK);
    heights.push(hounds()[0]!.y);
  }
  expect(Math.max(...heights)).toBeGreaterThan(cages[0]!.y);
  hounds().forEach((hound, i) => expect(hound.distanceTo(road()[i]!)).toBeLessThan(0.3));
});

it('lets out twice as many hounds on a map of packs', async () => {
  const { cages, hounds } = await breakCages('pack');
  expect(hounds()).toHaveLength(16);
  for (const [i, hound] of hounds().entries()) expect(hound.distanceTo(cages[Math.trunc(i / 8)]!)).toBeLessThan(0.01);
});

it('puts the hounds on the road at once when animations are reduced', async () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  const { hounds, road } = await breakCages();
  hounds().forEach((hound, i) => expect(hound.distanceTo(road()[i]!)).toBeLessThan(0.3));
});

it('raises the hand of the apothecary just before he throws, as soon as there is a dragon to hit', async () => {
  const { crowd, meshes } = await createCrowd();
  const battle = battleWith('apothecary');
  const body = meshes[Object.keys(enemies).indexOf('apothecary')]!;
  const handAt = (tick: number): number => {
    battle.tick = tick;
    crowd.update(battle, 0, 0.016, 1, camera);
    return -body.geometry.getAttribute('jolt').getX(0);
  };
  const { first, every } = enemies.apothecary.vial!;
  expect(handAt(first - 1)).toBeCloseTo(0);
  const placed = { id: 'okibi', hex: { q: 0, r: 0 }, cooldown: 0, held: 0, dulled: 0, attacks: 0, fury: 0, focus: 0, since: 0, lead: 0, arrived: 0, felled: 0, molting: 0, trick: 0, beats: 0, rolling: 0 } as const;
  battle.dragons = [placed];
  const next = first + every;
  expect(handAt(first)).toBe(1);
  const hand = [0, first + 40, next - 12, next - 6, next - 1, next, next + 2, next + 4, next + 100].map(handAt);
  expect(hand[3]).toBeCloseTo(0.5);
  expect(hand[4]).toBeGreaterThan(0.9);
  expect(hand[5]).toBe(1);
  expect(hand[6]).toBeCloseTo(0.5);
  for (const rest of [0, 1, 2, 7, 8]) expect(hand[rest]).toBeCloseTo(0);
});

it('keeps the hand of the apothecary still when animations are reduced', async () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  const { crowd, meshes } = await createCrowd();
  const battle = battleWith('apothecary');
  const placed = { id: 'okibi', hex: { q: 0, r: 0 }, cooldown: 0, held: 0, dulled: 0, attacks: 0, fury: 0, focus: 0, since: 0, lead: 0, arrived: 0, felled: 0, molting: 0, trick: 0, beats: 0, rolling: 0 } as const;
  battle.dragons = [placed, { ...placed, id: 'shizuku', hex: { q: 1, r: 0 } }];
  battle.tick = enemies.apothecary.vial!.first - 1;
  crowd.update(battle, 0, 0.016, 1, camera);
  expect(meshes[Object.keys(enemies).indexOf('apothecary')]!.geometry.getAttribute('jolt').getX(0)).toBeCloseTo(0);
});

const TICK = 0.05;

async function createWalk(...kinds: EnemyKind[]) {
  const { crowd, meshes } = await createCrowd();
  const battle = battleWith(...kinds);
  let time = 1;
  const next = (elapsed = 0.016, advance = 0): void => {
    crowd.remember(battle);
    for (const enemy of battle.enemies) enemy.progress += advance;
    crowd.update(battle, 1, elapsed, (time += elapsed), camera);
  };
  next();
  const body = meshes.find((mesh) => mesh.geometry.hasAttribute('stride') && mesh.count > 0)!;
  const read = (name: string, slot: number): number[] => {
    const values = body.geometry.getAttribute(name);
    return Array.from({ length: values.itemSize }, (_, i) => values.getComponent(slot, i));
  };
  const placeOf = (slot: number): THREE.Matrix4 => {
    const matrix = new THREE.Matrix4();
    body.getMatrixAt(slot, matrix);
    return matrix;
  };
  const stateOf = (slot: number): number[] => [...placeOf(slot).elements, ...read('stride', slot), ...read('jolt', slot)];
  return { crowd, battle, next, read, placeOf, stateOf };
}

it('jerks a hunter that is hit, then lets it settle within a quarter of a second', async () => {
  const { crowd, next, read } = await createWalk('soldier', 'soldier');
  expect(read('jolt', 0)[0]).toBe(0);
  crowd.hurt(0);
  const jerk = Array.from({ length: 6 }, () => (next(TICK), read('jolt', 0)[0]!));
  expect(Math.max(...jerk)).toBeGreaterThan(0.8);
  expect(jerk.at(-1)).toBe(0);
  expect(read('jolt', 1)[0]).toBe(0);
});

it('does not start a new jerk at every hit of a burst', async () => {
  const { crowd, next, read } = await createWalk('soldier');
  const jerks = Array.from({ length: 40 }, () => (crowd.hurt(0), next(TICK), read('jolt', 0)[0]!));
  const starts = jerks.filter((value, i) => value > 0 && (jerks[i - 1] ?? 0) === 0);
  expect(starts.length).toBeGreaterThan(1);
  expect(starts.length).toBeLessThanOrEqual(5);
});

it('keeps a frozen hunter perfectly still, and makes a stunned one stagger', async () => {
  const { crowd, battle, next, read, stateOf } = await createWalk('runner', 'runner');
  next(TICK, 80);
  crowd.hurt(0);
  crowd.ice(0);
  battle.enemies.forEach((enemy) => (enemy.stunTicks = 20));
  next(TICK);
  const [frozen, stunned] = [stateOf(0), stateOf(1)];
  for (let i = 0; i < 8; i++) next(TICK);
  expect(stateOf(0)).toEqual(frozen);
  expect(stateOf(1)).not.toEqual(stunned);
  expect(read('jolt', 0)[1]).toBe(0);
  expect(read('jolt', 1)[1]).toBe(1);
  battle.enemies[0]!.stunTicks = 0;
  for (let i = 0; i < 6; i++) {
    next(TICK, 80);
    expect(read('jolt', 0)[0]).toBe(0);
  }
  battle.enemies[1]!.stunTicks = 0;
  for (let i = 0; i < 12; i++) next(TICK, 80);
  expect(read('jolt', 1)[1]).toBe(0);
});

it('puts both feet down when a hunter is stopped', async () => {
  const { next, read } = await createWalk('soldier');
  for (let i = 0; i < 12; i++) next(TICK, 40);
  expect(read('jolt', 0)[2]).toBe(0);
  for (let i = 0; i < 12; i++) next(TICK);
  expect(read('jolt', 0)[2]).toBe(1);
});

it('stops every motion when animations are reduced', async () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  const { crowd, battle, next, read } = await createWalk('soldier');
  const before = [read('stride', 0), read('jolt', 0)];
  crowd.hurt(0);
  battle.enemies[0]!.stunTicks = 20;
  for (let i = 0; i < 5; i++) next(TICK, 40);
  expect([read('stride', 0), read('jolt', 0)]).toEqual(before);
});

const walkers = ['soldier', 'runner', 'swarm', 'bearer', 'healer', 'colossus', 'huntsman', 'cager', 'apothecary'] as const;

it.each(walkers)('moves the planted foot of a %s back exactly as fast as it walks', async (kind) => {
  const { gaits } = await import('../src/scene/hunters.ts');
  const { next, read, placeOf } = await createWalk(kind, kind);
  const { reach, duty } = gaits[kind];
  for (const slot of [0, 1]) {
    const [phase, length] = read('stride', slot);
    const from = new THREE.Vector3().setFromMatrixPosition(placeOf(slot));
    next(TICK, 60);
    const [later] = read('stride', slot);
    const walked = new THREE.Vector3().setFromMatrixPosition(placeOf(slot)).distanceTo(from);
    const turned = (later! - phase! + 1) % 1;
    const size = new THREE.Vector3().setFromMatrixScale(placeOf(slot)).x;
    expect((turned / duty) * 2 * reach * length! * size).toBeCloseTo(walked, 2);
  }
});

it('gives each hunter its own step, and keeps the step within one cycle on a long road', async () => {
  const { battle, next, read } = await createWalk('soldier', 'soldier', 'soldier');
  battle.enemies.forEach((enemy) => (enemy.progress = 9000));
  next();
  const strides = [0, 1, 2].map((slot) => read('stride', slot));
  expect(new Set(strides.map(([phase]) => phase!.toFixed(3))).size).toBe(3);
  expect(new Set(strides.map(([, length]) => length!.toFixed(3))).size).toBe(3);
  for (const [phase] of strides) {
    expect(phase).toBeGreaterThanOrEqual(0);
    expect(phase).toBeLessThan(1);
  }
});

const FRAME = 1 / 60;

it.each([
  ['toss', 'char'],
  ['char', 'toss'],
  ['toss', 'shake'],
  ['toss', 'pull'],
] as const)('keeps a hunter rising and falling smoothly when a %s is followed by a %s', async (first, second) => {
  const { crowd, next, placeOf } = await createWalk('soldier');
  const height = (): number => placeOf(0).elements[13]!;
  const ground = height();
  const toward = new THREE.Vector3(3, 0, 3);
  crowd.react(0, first, toward);
  const heights = [ground];
  for (let i = 0; i < 40; i++) {
    if (i === 13) crowd.react(0, second, toward);
    next(FRAME);
    heights.push(height());
  }
  expect(Math.max(...heights) - ground).toBeGreaterThan(0.4);
  heights.slice(1).forEach((value, i) => expect(Math.abs(value - heights[i]!)).toBeLessThan(0.15));
  expect(heights.at(-1)).toBeCloseTo(ground);
});

it('colours a tossed hunter without stopping the toss', async () => {
  const { crowd, meshes } = await createCrowd();
  const battle = battleWith('soldier');
  crowd.remember(battle);
  const show = (): void => crowd.update(battle, 1, 0.15, 1, camera);
  show();
  const [body, color, matrix] = [meshes[0]!, new THREE.Color(), new THREE.Matrix4()];
  body.getMatrixAt(0, matrix);
  const ground = matrix.elements[13]!;
  crowd.react(0, 'toss', new THREE.Vector3());
  crowd.react(0, 'char', new THREE.Vector3());
  show();
  body.getColorAt(0, color);
  body.getMatrixAt(0, matrix);
  expect(color.r).toBeLessThan(0.5);
  expect(matrix.elements[13]! - ground).toBeGreaterThan(0.4);
});

it('sends to the graphics card only the hunters in play', async () => {
  const { show, meshes } = await createCrowd();
  const battle = battleWith('soldier', 'soldier', 'soldier');
  const buffersOf = (mesh: THREE.InstancedMesh): THREE.BufferAttribute[] => [mesh.instanceMatrix, mesh.instanceColor!, mesh.geometry.getAttribute('stride') as THREE.BufferAttribute, mesh.geometry.getAttribute('jolt') as THREE.BufferAttribute];
  const [soldiers, others] = [meshes[0]!, meshes.slice(1, Object.keys(enemies).length)];
  const versions = (): number[] => others.flatMap(buffersOf).map(({ version }) => version);
  const before = versions();
  const sent = (): void => {
    for (const buffer of buffersOf(soldiers)) expect(buffer.updateRanges).toEqual([{ start: 0, count: soldiers.count * buffer.itemSize }]);
  };
  show(battle);
  sent();
  battle.enemies.push({ ...battle.enemies[0]!, id: 9 });
  show(battle);
  expect(soldiers.count).toBe(4);
  sent();
  expect(versions()).toEqual(before);
  battle.enemies = [];
  show(battle);
  expect(soldiers.count).toBe(0);
});
