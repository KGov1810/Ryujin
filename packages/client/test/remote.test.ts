import { buildableCells, forestEdge, hexDistance, levelOf, describeCard, replay, roadCells, sameRank } from '@ryujin/sim';
import type { BattleEvent, DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order, Report } from '../src/theatre/orders.ts';

vi.mock('../src/scene/stage.ts', () => ({
  Stage: class {
    scene = new THREE.Scene();
    renderer = { compile: () => undefined, initTexture: () => undefined };
    isLost = false;
    isCapped = false;
    applyBiome = (): void => undefined;
    refreshShadows = (): void => undefined;
    settle = (): void => undefined;
    setFog = (): void => undefined;
    resize = (): void => undefined;
    render = (): void => undefined;
    dim = (): void => undefined;
  },
}));
vi.mock('../src/scene/pictures.ts', () => ({
  isPage: false,
  loadPicture: () => new Promise(() => {}),
  createBoard: () => ({ getContext: () => new Proxy({}, { get: () => () => ({}), set: () => true }) }),
}));
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({ GLTFLoader: class { loadAsync = () => new Promise(() => {}); } }));

const INSETS = { top: 90, bottom: 140, right: 0 };
const team: DragonId[] = ['okibi', 'shizuku', 'hibana'];
const ranks = sameRank(team, 5);
let now = 0;
let next: ((now: number) => void) | undefined;

beforeEach(() => {
  now = 1000;
  vi.stubGlobal('requestAnimationFrame', (play: (now: number) => void) => (next = play));
  vi.spyOn(performance, 'now').mockImplementation(() => now);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openBoth() {
  const { Theatre } = await import('../src/theatre/theatre.ts');
  const watched = vi.spyOn(Theatre.prototype, 'frame');
  const { perform } = await import('../src/theatre/crew.ts');
  const { RemoteShow } = await import('../src/theatre/remote.ts');
  const events: BattleEvent[] = [];
  const reports: Report[] = [];
  const orders: Order[] = [];
  const show = new RemoteShow(forestEdge, { changed: () => undefined, event: (event) => events.push(event), lost: () => undefined, sanctuary: () => undefined }, (order) => orders.push(structuredClone(order)));
  const canvas = new EventTarget() as unknown as OffscreenCanvas;
  const obey = perform({ canvas, density: 2, level: forestEdge, isCalm: false }, (report) => reports.push(structuredClone(report)));
  const frames = (count: number): number => {
    let drawn = 0;
    for (let frame = 0; frame < count; frame++) {
      const draw = next;
      next = undefined;
      const before = reports.length;
      now += 251;
      draw?.(now);
      if (reports.length > before) drawn += 1;
    }
    return drawn;
  };
  const post = (): void => {
    for (const order of orders.splice(0)) obey(order);
  };
  const receive = (): void => {
    for (const report of reports.splice(0)) show.hear(report);
  };
  const play = (frames: number, seconds = 1 / 60): void => {
    for (let frame = 0; frame < frames; frame++) {
      now += seconds * 1000;
      post();
      next!(now);
      receive();
      show.update(now, { hero: null, summon: null, isHidden: false });
    }
  };
  return { show, game: show.game, events, post, receive, play, canvas, obey, frames, stageOf: () => (watched.mock.contexts.at(-1) as InstanceType<typeof Theatre>).game.stage };
}

const besideRoad = (order: number): Hex => {
  const road = roadCells(forestEdge);
  return buildableCells(forestEdge).filter((cell) => road.some((hex) => hexDistance(hex, cell) === 1))[order]!;
};

describe('a battle drawn apart', () => {
  it('is the same as the one the server plays again', async () => {
    const { game, events, play } = await openBoth();
    game.resize(393, 852, INSETS);
    game.restart(7, ranks);
    expect(game.place('okibi', besideRoad(4))).toBe('ok');
    game.paused = false;
    game.speed = 2;
    play(20, 0.25);
    expect(game.battle.dragons).toHaveLength(1);
    for (let turn = 0; turn < 60 && game.battle.status === 'running'; turn++) {
      if (!game.battle.dragons.some(({ id }) => id === 'shizuku')) game.place('shizuku', besideRoad(9));
      game.unleash('okibi');
      play(10, 0.25);
    }
    expect(game.battle.status).not.toBe('running');
    expect(events.at(-1)).toEqual({ type: 'end', status: game.battle.status });
    const again = replay(forestEdge, 7, ranks, game.recording);
    expect([again.status, again.tick, again.fingerprint]).toEqual([game.battle.status, game.battle.tick, game.battle.fingerprint]);
    expect(game.recording.some(({ command }) => command.type === 'power')).toBe(true);
  }, 60_000);

  it('shows a placed dragon as soon as the next picture', async () => {
    const { game, play } = await openBoth();
    game.restart(7, ranks);
    game.place('okibi', besideRoad(4));
    play(1);
    expect(game.battle.dragons.map(({ id }) => id)).toEqual(['okibi']);
  });

  it('refuses at once what the rules refuse, and never places a dragon twice', async () => {
    const { game, play } = await openBoth();
    game.restart(7, ranks);
    expect(game.place('okibi', roadCells(forestEdge)[0]!)).toBe('blocked');
    expect(game.unleash('okibi')).toBe('absent');
    expect([game.place('okibi', besideRoad(4)), game.place('okibi', besideRoad(9))]).toEqual(['ok', 'ok']);
    play(2);
    expect(game.battle.dragons).toHaveLength(1);
    expect(game.recording).toHaveLength(1);
  });

  it('ignores the last news of the battle before', async () => {
    const { game, events, post, receive, play } = await openBoth();
    game.restart(7, ranks);
    game.place('okibi', besideRoad(4));
    post();
    game.restart(8, ranks);
    receive();
    expect([game.battle.dragons, game.recording, events]).toEqual([[], [], []]);
    play(1);
    expect(game.battle.dragons).toEqual([]);
  });

  it('records the next battle from its first order', async () => {
    const { game, play } = await openBoth();
    game.restart(7, ranks);
    game.place('okibi', besideRoad(4));
    play(2);
    game.restart(8, ranks);
    game.place('okibi', besideRoad(9));
    play(2);
    expect(game.recording).toEqual([{ tick: 0, command: { type: 'place', dragon: 'okibi', hex: besideRoad(9) } }]);
  });

  it('stays still while the game is paused', async () => {
    const { game, play } = await openBoth();
    game.restart(7, ranks);
    play(30);
    expect(game.battle.tick).toBe(0);
    game.paused = false;
    play(30);
    expect(game.battle.tick).toBeGreaterThanOrEqual(9);
  });
});

it('finds the same cell under the finger as the drawing', async () => {
  const { Game } = await import('../src/game.ts');
  const drawn = vi.spyOn(Game.prototype, 'resize');
  const { game, play } = await openBoth();
  game.resize(393, 852, INSETS);
  play(1);
  const apart = drawn.mock.contexts[0] as InstanceType<typeof Game>;
  const same = (): void => {
    for (const [x, y] of [[60, 200], [200, 420], [330, 610]] as const) {
      const [here, there] = [game.rig.groundPoint(x, y)!, apart.rig.groundPoint(x, y)!];
      expect(here.distanceTo(there)).toBeLessThan(1e-6);
      expect(game.hexAt(x, y)).toEqual(apart.hexAt(x, y));
    }
  };
  same();
  game.zoomBy(1.6);
  game.drag(-80, 45);
  play(1);
  same();
  game.open(levelOf(describeCard({ q: 2, r: 1 })));
  game.resize(393, 852, INSETS);
  play(1);
  same();
});

it('keeps the map of the page and the drawn map together', async () => {
  const { Game } = await import('../src/game.ts');
  const drawn = vi.spyOn(Game.prototype, 'showMap');
  const { game, play } = await openBoth();
  game.resize(393, 852, INSETS);
  game.showMap(true);
  game.map.explore([[1, 0], [2, -1]], 4, 3, [{ hex: { q: 3, r: -1 }, event: 'rain' }]);
  game.map.glideTo({ q: 2, r: -1 });
  play(5);
  const { map } = drawn.mock.contexts[0] as InstanceType<typeof Game>;
  const same = (): void => {
    const [here, there] = [game.map.screenOf({ q: 1, r: 0 }), map.screenOf({ q: 1, r: 0 })];
    expect(Math.hypot(here.x - there.x, here.y - there.y)).toBeLessThan(2);
    expect(game.map.openPlaces()).toEqual(map.openPlaces());
    expect(map.openPlaces().map((hex) => map.cardAt(hex))).toEqual(game.map.openPlaces().map((hex) => game.map.cardAt(hex)));
    expect(map.cardAt({ q: 3, r: -1 }).event).toBe('rain');
  };
  same();
  game.map.drag(40, -25);
  game.map.zoomBy(1.2);
  play(40);
  same();
});

it('chooses the same place under the finger on the page as on the drawn map', async () => {
  const { Game } = await import('../src/game.ts');
  const drawn = vi.spyOn(Game.prototype, 'showMap');
  const { game, play } = await openBoth();
  game.resize(393, 852, INSETS);
  game.showMap(true);
  const visited = { q: 5, r: 0 };
  game.map.explore([[1, 0], [2, 0], [3, 0], [4, 0]], 6, 3, [{ hex: visited, event: 'training' }]);
  game.map.glideTo(visited, true);
  play(5);
  const { map } = drawn.mock.contexts.at(-1) as InstanceType<typeof Game>;
  const fingers = Array.from({ length: 13 * 20 }, (_, i) => [8 + (i % 13) * 31, 100 + Math.floor(i / 13) * 30] as const);
  const chosen = (sight: Pick<typeof map, 'hexAt'>): string[] => fingers.map(([x, y]) => JSON.stringify(sight.hexAt(x, y)));
  const unlike = (one: readonly string[], other: readonly string[]): number => one.filter((hex, i) => hex !== other[i]).length;
  const bare = chosen(game.map);
  expect(unlike(bare, chosen(map))).toBe(0);
  map.rises = new Map((['horde', 'stampede', 'raid', 'siege'] as const).flatMap((tower) => [[`${tower}-foot`, 0.45], [`${tower}-storey`, 0.4], [`${tower}-crown`, 0.5]] as const));
  play(20);
  const raised = chosen(game.map);
  expect(unlike(raised, chosen(map))).toBe(0);
  expect(unlike(raised, bare)).toBeGreaterThan(8);
  const { x, y } = map.object.getObjectByName('medal 5,0')!.getWorldPosition(new THREE.Vector3()).project(map.camera);
  const badge = [((x + 1) / 2) * 393, ((1 - y) / 2) * 852 - 24] as const;
  expect([game.map.hexAt(...badge), map.hexAt(...badge)]).toEqual([visited, visited]);
});

it('tells the page when the graphics are lost and back', async () => {
  const { show, receive, canvas } = await openBoth();
  canvas.dispatchEvent(new Event('webglcontextlost'));
  receive();
  expect(show.isLost).toBe(true);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  receive();
  expect(show.isLost).toBe(false);
});

it('rests while the page is hidden, then draws again', async () => {
  const { obey, frames } = await openBoth();
  frames(3);
  obey({ isAwake: false });
  expect(frames(3)).toBe(0);
  obey({ isAwake: true });
  expect(frames(3)).toBe(3);
});

it('leaves the pace of a worker that the phone slows down too', async () => {
  const { obey, frames, stageOf } = await openBoth();
  const clock = vi.spyOn(globalThis, 'setTimeout').mockReturnValue(0 as never);
  frames(3);
  expect(clock).not.toHaveBeenCalled();
  Object.assign(stageOf(), { isCapped: true });
  frames(2);
  expect(clock).toHaveBeenCalled();
  obey({ isAwake: false });
});

it('follows the wish for less motion', async () => {
  const { isCalm } = await import('../src/scene/motion.ts');
  const { obey } = await openBoth();
  expect(isCalm()).toBe(false);
  obey({ isCalm: true });
  expect(isCalm()).toBe(true);
  obey({ isCalm: false });
});

it('dates the moment of a summon so that both sides see the same one', async () => {
  const { dated, undated } = await import('../src/theatre/view.ts');
  const moment = { phase: 'climb', time: 250, rarity: 'epic', isFirst: true } as const;
  const sent = dated(moment, 4000);
  expect(undated(sent, 4000)).toMatchObject({ phase: 'climb', rarity: 'epic', isFirst: true });
  expect(undated(sent, 4000).time).toBeCloseTo(250, -0.5);
  expect(undated(sent, 4300).time - undated(sent, 4000).time).toBeCloseTo(300, 5);
  expect(undated(sent, 0).time).toBe(0);
});
