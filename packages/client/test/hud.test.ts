import { canUnleash, createBattle, forestEdge, sameRank, starterRanks, step } from '@ryujin/sim';
import type { Battle, DragonId, EnemyKind } from '@ryujin/sim';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { beside, put, road, wait } from '../../sim/test/field.ts';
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

it.each<[DragonId, string]>([
  ['shikkoku', 'Aucun ennemi n’a moins de 30\u00a0% de sa vie.'],
  ['gaikotsu', 'Aucun ennemi vaincu à relever.'],
])('tells the true reason when the power of %s has nothing to do', (dragon, reason) => {
  const battle = createBattle(road([['soldier', 8]]), 3, sameRank([dragon], 1));
  wait(battle, 60, put(dragon, beside(3)));
  for (const enemy of battle.enemies) enemy.health = enemy.maxHealth;
  const hud = new Hud({ pause: () => {}, speed: () => {}, callWave: () => {}, unleash: () => {}, retreat: () => {} });
  hud.prepare(null, [dragon], {});
  hud.update(battle);
  const check = canUnleash(battle, dragon);
  expect(check).toBe('empty');
  if (check !== 'ok') hud.refuse(check, dragon);
  expect(part('toast').textContent).toBe(reason);
});
