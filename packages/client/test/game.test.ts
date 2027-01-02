import { buildableCells, enlist, forestEdge, HARPOON, hexDistance, hexKey, sameRank } from '@ryujin/sim';
import type { BattleEvent, DragonId, EnemyKind, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { Game } from '../src/game.ts';
import { worldToHex } from '../src/scene/units.ts';

vi.mock('../src/scene/stage.ts', () => ({
  Stage: class {
    scene = new THREE.Scene();
    renderer = { compile: () => undefined };
    applyBiome = (): void => undefined;
    refreshShadows = (): void => undefined;
    settle = (): void => undefined;
    render = (): void => undefined;
    dim = (): void => undefined;
  },
}));
vi.mock('../src/scene/worldmap.ts', () => ({ WorldMap: class { object = Object.assign(new THREE.Group(), { visible: false }); } }));
vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null, releaseDragonModels: () => undefined }));
vi.mock('../src/scene/pictures.ts', () => ({ loadPicture: () => new Promise(() => {}) }));
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({ GLTFLoader: class { loadAsync = () => new Promise(() => {}); } }));

const besideGate = buildableCells(forestEdge).find((hex) => hexDistance(hex, forestEdge.path[1]!) === 1)!;

function openAgainst(boss: EnemyKind, team: DragonId[], biome: Level['biome'] = 'forest') {
  const level: Level = { ...forestEdge, id: boss, biome, waves: [{ delay: 1, groups: [{ enemy: boss, count: 1, every: 1 }] }] };
  const crew = enlist([0, 1].map(() => ({ ranks: sameRank(team, 1), fusions: {}, souls: {} })));
  const events: BattleEvent[] = [];
  const game = new Game({} as HTMLCanvasElement, 1, level, { changed: () => undefined, event: (event) => events.push(event) });
  game.restart(1, crew.ranks);
  game.battle.energy.fill(100);
  return { game, events };
}

it.each([['taiko', 'drum', { rolling: 1 }], ['toki', 'rewind', { trick: 0 }]] as const)('shows the whole tick when the harpoon takes %s just after its %s', (dragon, act, ready) => {
  const { game, events } = openAgainst('harpooner', [dragon], 'reef');
  expect(game.place(dragon, besideGate)).toBe('ok');
  game.skip(10);
  game.skip(game.battle.enemies[0]!.born + HARPOON.first - 1 - game.battle.tick);
  Object.assign(game.battle.dragons[0]!, ready);
  game.battle.enemies[0]!.trail = [0];
  events.length = 0;
  game.skip(1);
  expect(events.map(({ type }) => type)).toEqual(expect.arrayContaining([act, 'harpoon']));
  expect(game.battle.dragons).toEqual([]);
});

it('shows a dragon that was moved while the page was away on its new cell, with its net and its reach', () => {
  const { game } = openAgainst('huntsman', ['okibi']);
  const cells = buildableCells(forestEdge);
  const [from, to] = [cells[0]!, cells.at(-1)!];
  const cellOf = ({ x, z }: THREE.Vector3): string => hexKey(worldToHex(x, z));
  const shown = (): string[] => [game['views'].get('okibi-1')!.object, ...game['nets'].object.children].map(({ position }) => cellOf(position));
  game.follow([{ tick: 1, command: { type: 'place', dragon: 'okibi-1', hex: from } }], 250, 1);
  game.frame(16);
  expect(shown()).toEqual([hexKey(from), hexKey(from)]);
  game.inspect('okibi-1');
  game.follow([{ tick: 260, command: { type: 'retreat', dragon: 'okibi-1' } }, { tick: 270, command: { type: 'place', dragon: 'okibi-1', hex: to } }], 500, 1);
  game.frame(32);
  expect(game.battle.dragons[0]).toMatchObject({ hex: to, held: expect.any(Number) });
  expect(game.battle.dragons[0]!.held).toBeGreaterThan(0);
  expect(shown()).toEqual([hexKey(to), hexKey(to)]);
  const { object } = game['reach'];
  const reached = Array.from({ length: object.count }, (_, i) => new THREE.Vector3().fromArray(object.instanceMatrix.array, i * 16 + 12)).map(cellOf);
  expect(reached).toContain(hexKey(to));
});

function openPeaceful(dragon: DragonId) {
  const { game } = openAgainst('soldier', [dragon]);
  game.place(dragon, besideGate);
  while (game.battle.enemies.length === 0) game.skip(1);
  game.battle.enemies[0]!.progress = 1000;
  Object.assign(game.battle.enemies[0]!, { health: 1e6, maxHealth: 1e6 });
  return game;
}

it('tells Taiko how long each beat of its roll has to stay, so that all the commas leave together', () => {
  const game = openPeaceful('taiko');
  const run = vi.spyOn(game['effects'].streams, 'run');
  expect(game.unleash('taiko')).toBe('ok');
  const ends: number[] = [];
  for (let tick = 1; tick <= 70; tick++) {
    run.mockClear();
    Object.assign(game.battle.dragons[0]!, { cooldown: 99, trick: 99 });
    game.skip(1);
    game['effects'].update(1 / 20);
    for (const [look, , { span }] of run.mock.calls) if (look === 'lacquer' && span > 0.4) ends.push(tick / 20 + span);
  }
  expect(ends.length).toBeGreaterThanOrEqual(4);
  for (const end of ends) expect(Math.abs(end - ends[0]!)).toBeLessThan(0.2);
});

it('plants a needle on every enemy Toki stops, and holds still during a pause', () => {
  const game = openPeaceful('toki');
  const seize = vi.spyOn(game['crowd'], 'seize');
  const update = vi.spyOn(game['crowd'], 'update');
  const { id } = game.battle.enemies[0]!;
  expect(game.unleash('toki')).toBe('ok');
  game.skip(1);
  game.paused = false;
  expect(seize).toHaveBeenCalledWith(id, 'clockhand', expect.any(Number));
  game.frame(16);
  game.paused = true;
  game.frame(32);
  expect(update.mock.calls.map(([, , elapsed]) => elapsed > 0)).toEqual([true, false]);
});
