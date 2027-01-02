import { createBattle, dragonIds, enemies, forestEdge } from '@ryujin/sim';
import type { Battle, EnemyKind } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { reactions } from '../src/scene/reactions.ts';
import type { Reaction } from '../src/scene/reactions.ts';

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

const all: Reaction[] = ['freeze', 'sicken', 'char', 'toss', 'shake', 'pull', 'crystal', 'smoulder', 'soak', 'corrode', 'lacquer', 'gild'];

function battleWith(...kinds: EnemyKind[]): Battle {
  const battle = createBattle(forestEdge, 1);
  battle.enemies = kinds.map((kind, id) => ({ id, kind, progress: 3000, health: 50, maxHealth: 100, burnTicks: 0, burnDamage: 0, burnedBy: null, slowTicks: 0, slowPercent: 0, poisonTicks: 0, poisonDamage: 0, poisonStacks: 0, poisonedBy: null, rust: 0, bareTicks: 0, markTicks: 0, markPercent: 0, spores: null, trail: [], stunTicks: 0, swayed: 0, barred: 0, wall: 0, shell: 0, dropped: 0, heldBy: null, born: 0, route: enemies[kind].flies ? 'air' : 'path' }));
  return battle;
}

async function createCrowd(kind: EnemyKind = 'soldier') {
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const crowd = new EnemyCrowd();
  const battle = battleWith(kind);
  const camera = new THREE.PerspectiveCamera();
  const show = (advance = 0): void => {
    crowd.remember(battle);
    for (const enemy of battle.enemies) enemy.progress += advance;
    crowd.update(battle, 1, 0.05, 1, camera);
  };
  for (let i = 0; i < 6; i++) show();
  const body = crowd.object.children.find((mesh) => (mesh as THREE.InstancedMesh).count === 1) as THREE.InstancedMesh;
  const matrix = (): number[] => {
    const value = new THREE.Matrix4();
    body.getMatrixAt(0, value);
    return value.toArray();
  };
  const color = (): number[] => {
    const value = new THREE.Color();
    body.getColorAt(0, value);
    return value.toArray();
  };
  const stride = (): number => body.geometry.getAttribute('stride').getX(0);
  const toward = (): THREE.Vector3 => new THREE.Vector3(matrix()[12]! + 2, 0, matrix()[14]!);
  const react = (reaction: Reaction, id = 0): void => crowd.react(id, reaction, toward());
  return { crowd, battle, show, matrix, color, stride, react };
}

it('gives each dragon of the spec its reactions, and leaves the quake of Kurogane to the ground', () => {
  expect(reactions).toEqual({
    okibi: { attack: 'smoulder', power: 'smoulder' },
    hibana: { attack: 'crystal', power: 'crystal' },
    tsurara: { attack: 'freeze', power: 'freeze' },
    dokunuma: { attack: 'sicken', power: 'sicken' },
    nichirin: { attack: 'char', power: 'char' },
    kazan: { attack: 'char', power: 'toss' },
    ishigaki: { attack: 'toss', power: 'toss' },
    ryusei: { attack: 'toss', power: 'toss' },
    sango: { power: 'toss' },
    gaikotsu: { attack: 'shake', power: 'shake' },
    kodama: { attack: 'shake', power: 'shake' },
    wakaba: { attack: 'shake', power: 'shake' },
    kurayami: { attack: 'pull', power: 'pull' },
    tatsuko: { attack: 'soak', power: 'soak' },
    sabi: { attack: 'corrode', power: 'corrode' },
    tsubame: { power: 'toss' },
    ibuki: { attack: 'toss' },
    kagami: { attack: 'shake' },
    enishi: { attack: 'shake' },
    kiba: { attack: 'shake', power: 'shake' },
    iai: { attack: 'shake', power: 'shake' },
    taiko: { attack: 'lacquer' },
    kogane: { attack: 'gild' },
    mogura: { attack: 'shake' },
    suzaku: { attack: 'smoulder', power: 'smoulder' },
  });
  expect(Object.keys(reactions).every((id) => (dragonIds as string[]).includes(id))).toBe(true);
});

it.each(all)('shows %s, then puts the hunter back exactly within 0.9 s', async (reaction) => {
  const { show, matrix, color, react } = await createCrowd();
  const before = [matrix(), color()];
  react(reaction);
  const seen = Array.from({ length: 8 }, () => (show(), [matrix(), color()]));
  expect(seen.some((state) => JSON.stringify(state) !== JSON.stringify(before))).toBe(true);
  for (let i = 0; i < 11; i++) show();
  expect([matrix(), color()]).toEqual(before);
});

it('colours the frozen, the sick and the charred apart', async () => {
  const colours = [];
  for (const reaction of ['freeze', 'sicken', 'char'] as const) {
    const { show, color, react } = await createCrowd();
    react(reaction);
    for (let i = 0; i < 4; i++) show();
    colours.push(color());
  }
  const [frozen, sick, charred] = colours;
  expect(frozen![2]!).toBeGreaterThan(2);
  expect(new Set(colours.map(String)).size).toBe(3);
  expect(sick).not.toEqual([1, 1, 1]);
  expect(Math.max(...charred!)).toBeLessThan(0.3);
});

it('holds the walk of a frozen hunter', async () => {
  const { show, stride, react } = await createCrowd();
  show(40);
  react('freeze');
  show(40);
  const held = stride();
  show(40);
  expect(stride()).toBe(held);
  for (let i = 0; i < 20; i++) show(40);
  expect(stride()).not.toBe(held);
});

it('keeps a hunter burnt by Okibi blackened and glowing until the fire dies', async () => {
  const { battle, show, color, react } = await createCrowd();
  const [enemy] = battle.enemies;
  enemy!.burnTicks = 80;
  react('smoulder');
  for (let i = 0; i < 40; i++) {
    show(40);
    const [red, green, blue] = color();
    if (i > 2) expect(Math.max(green!, blue!)).toBeLessThan(0.6);
    if (i > 24) expect(red!).toBeGreaterThan(0.6);
  }
  enemy!.burnTicks = 0;
  show(40);
  expect(color()).toEqual([1, 1, 1]);
  enemy!.burnTicks = 80;
  show(40);
  expect(color()[0]).toBeGreaterThan(2);
});

it('turns a hunter to turquoise crystal without stopping its walk', async () => {
  const { show, stride, color, react } = await createCrowd();
  show(40);
  react('crystal');
  for (let i = 0; i < 3; i++) show(40);
  const before = stride();
  show(40);
  expect(stride()).not.toBe(before);
  const [red, green, blue] = color();
  expect(Math.min(green!, blue!)).toBeGreaterThan(red! * 3);
});

it('stretches a hunter towards the point that pulls it, and sinks a sick one', async () => {
  const pulled = await createCrowd();
  const before = pulled.matrix();
  pulled.react('pull');
  for (let i = 0; i < 6; i++) pulled.show();
  expect(pulled.matrix()[12]!).toBeGreaterThan(before[12]! + 0.2);
  expect(Math.abs(pulled.matrix()[0]!)).toBeGreaterThan(Math.abs(before[0]!) * 1.2);
  const sick = await createCrowd();
  const height = sick.matrix()[13]!;
  sick.react('sicken');
  for (let i = 0; i < 6; i++) sick.show();
  expect(sick.matrix()[13]!).toBeLessThan(height);
});

it('never lifts a glider', async () => {
  const { show, matrix, react } = await createCrowd('glider');
  const height = matrix()[13];
  react('toss');
  for (let i = 0; i < 6; i++) {
    show();
    expect(matrix()[13]).toBe(height);
  }
});

it('leaves the real status tints above its own, except the frost of a stun', async () => {
  const { battle, show, color, react } = await createCrowd();
  battle.enemies[0]!.stunTicks = 100;
  show();
  const stunned = color();
  react('char');
  for (let i = 0; i < 4; i++) show();
  expect(color()).toEqual(stunned);
  battle.enemies[0]!.stunTicks = 0;
  battle.enemies[0]!.slowTicks = 100;
  for (let i = 0; i < 20; i++) show();
  const slowed = color();
  react('char');
  for (let i = 0; i < 20; i++) show();
  expect(color()).toEqual(slowed);
});

it.each(all)('only changes the colour for %s when animations are reduced', async (reaction) => {
  calm = true;
  const { show, matrix, stride, react } = await createCrowd();
  const before = [matrix(), stride()];
  react(reaction);
  for (let i = 0; i < 8; i++) {
    show();
    expect([matrix(), stride()]).toEqual(before);
  }
});

it('leaves nothing behind a hunter that dies while reacting, nor for an unknown one', async () => {
  const { battle, show, matrix, color, react } = await createCrowd();
  const [enemy] = battle.enemies;
  const stranger = [{ ...enemy!, id: 7 }];
  battle.enemies = stranger;
  show();
  const before = [matrix(), color()];
  battle.enemies = [];
  show();
  react('toss', 7);
  battle.enemies = stranger;
  show();
  expect([matrix(), color()]).toEqual(before);
  react('char', 7);
  show();
  battle.enemies = [];
  show();
  battle.enemies = stranger;
  show();
  expect([matrix(), color()]).toEqual(before);
});
