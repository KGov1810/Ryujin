import { createBattle, forestEdge, starterRanks, step } from '@ryujin/sim';
import type { Battle, EnemyKind } from '@ryujin/sim';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Hud } from '../src/ui/hud.ts';
import { Part } from './parts.ts';

let page: Part;
const part = (id: string): Part => page.querySelector(id);

beforeEach(() => {
  vi.useFakeTimers();
  page = new Part();
  vi.stubGlobal('document', { getElementById: part, createElement: () => new Part() });
  vi.stubGlobal('window', { setTimeout: (action: () => void, delay: number) => setTimeout(action, delay), clearTimeout: (timer: number) => clearTimeout(timer) });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function battleWith(...kinds: EnemyKind[]): Battle {
  const battle = createBattle(forestEdge, 1, starterRanks);
  while (battle.enemies.length === 0) step(battle, []);
  const [enemy] = battle.enemies;
  battle.enemies = kinds.map((kind, i) => ({ ...enemy!, id: i + 1, kind }));
  return battle;
}

it('introduces each newcomer in turn, even when every picture brings a new copy of the battle', async () => {
  const hud = new Hud({ pause: () => {}, speed: () => {}, callWave: () => {}, unleash: () => {}, retreat: () => {} });
  const said = new Set<string>();
  hud.prepare(null, ['okibi', 'shizuku', 'hibana'], {});
  for (const crowd of [battleWith('bearer', 'healer'), battleWith('soldier'), battleWith('soldier')]) {
    hud.update(structuredClone(crowd));
    said.add(part('toast').textContent);
    await vi.advanceTimersByTimeAsync(4100);
  }
  expect(said.size).toBe(2);
});

it('forgets the newcomers of a battle that is over', async () => {
  const hud = new Hud({ pause: () => {}, speed: () => {}, callWave: () => {}, unleash: () => {}, retreat: () => {} });
  hud.prepare(null, ['okibi', 'shizuku', 'hibana'], {});
  hud.update(battleWith('bearer', 'healer'));
  const first = part('toast').textContent;
  hud.prepare(null, ['okibi', 'shizuku', 'hibana'], {});
  await vi.advanceTimersByTimeAsync(4100);
  hud.update(battleWith('soldier'));
  expect(part('toast').textContent).toBe(first);
});
