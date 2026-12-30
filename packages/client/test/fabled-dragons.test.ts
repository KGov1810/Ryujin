import { createBattle, dragons, forestEdge, sameRank, step } from '@ryujin/sim';
import type { Battle, DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DragonView } from '../src/scene/dragons.ts';
import { Effects } from '../src/scene/effects.ts';
import { Growths, sizeOf } from '../src/scene/growths.ts';
import { tellCalm } from '../src/scene/motion.ts';
import { shotsAhead } from '../src/scene/strikes.ts';
import { Threads } from '../src/scene/threads.ts';
import { Ward } from '../src/scene/ward.ts';
import { conditionOf } from '../src/ui/condition.ts';

const FRAME = 1 / 30;
const flat = (): number => 0;

afterEach(() => tellCalm(false));

function battleOf(...places: [DragonId, Hex][]): Battle {
  const battle = createBattle(forestEdge, 3, sameRank(places.map(([id]) => id), 1));
  battle.energy = [1000];
  step(battle, places.map(([dragon, hex]) => ({ type: 'place', dragon, hex })));
  return battle;
}

const besideRoad: Hex = { q: 1, r: 3 };
const nextTo: Hex = { q: 2, r: 3 };

describe('the threads of Enishi', () => {
  const lengthAt = (threads: Threads, index: number): number => {
    const placed = new THREE.Matrix4();
    threads.object.getMatrixAt(index, placed);
    return new THREE.Vector3().setFromMatrixScale(placed).y;
  };
  const webOf = (...enemies: number[]): Battle['webs'] => [{ dragon: 'enishi', enemies, share: 35, left: 40, rest: 0, isWide: false }];

  it('run from one enemy to the next, and skip the fallen', () => {
    const threads = new Threads(10);
    const show = (webs: Battle['webs']): number => {
      [0, 2, 5].forEach((x, id) => threads.hold(id, new THREE.Vector3(x, 2, 0)));
      threads.weave({ webs }, 0);
      return threads.count();
    };
    expect(show(webOf(0, 1, 2))).toBe(2);
    expect([lengthAt(threads, 0), lengthAt(threads, 1)].map(Math.round)).toEqual([2, 3]);
    expect(show(webOf(0, 9, 2))).toBe(1);
    expect(Math.round(lengthAt(threads, 0))).toBe(5);
    expect(show([])).toBe(0);
  });

  it('never draw more than their room, nor a thread without length', () => {
    const threads = new Threads(3);
    for (let id = 0; id < 8; id++) threads.hold(id, new THREE.Vector3(id, 2, 0));
    threads.hold(1, new THREE.Vector3(0, 2, 0));
    threads.weave({ webs: webOf(0, 1, 2, 3, 4, 5, 6, 7) }, 0);
    expect(threads.count()).toBe(3);
    expect(lengthAt(threads, 0)).toBeGreaterThan(0.5);
  });
});

describe('the size of Tatsuko', () => {
  function growing() {
    const battle = battleOf(['tatsuko', besideRoad]);
    const sizes: number[] = [];
    const views = new Map([['tatsuko' as const, { object: new THREE.Group(), grow: (size: number) => void sizes.push(size) } as unknown as DragonView]]);
    const growths = new Growths();
    const effects = new Effects();
    const sparks = vi.spyOn(effects.sparks, 'emit');
    return { battle, sizes, sparks, views, show: (elapsed = FRAME) => growths.update(battle, views, elapsed, effects) };
  }

  it('follows her form smoothly, with a burst when she grows', () => {
    const { battle, sizes, sparks, show } = growing();
    show();
    expect(sizes).toEqual([sizeOf(0)]);
    expect(sparks).not.toHaveBeenCalled();
    battle.dragons[0]!.felled = dragons.tatsuko.molts!.middle.kills;
    show();
    expect(sparks).toHaveBeenCalled();
    expect(sizes.at(-1)).toBeGreaterThan(sizeOf(0));
    expect(sizes.at(-1)).toBeLessThan(sizeOf(1));
    for (let i = 0; i < 20; i++) show();
    expect(sizes.at(-1)).toBeCloseTo(sizeOf(1));
  });

  it('leaves the shedding to her power when it brings her last form', () => {
    const { battle, sizes, sparks, show } = growing();
    show();
    battle.dragons[0]!.molting = 100;
    show();
    expect(sizes.at(-1)).toBeGreaterThan(sizeOf(0));
    expect(sparks).not.toHaveBeenCalled();
  });

  it('changes at once with reduced motion, and starts small again when she comes back', () => {
    const { battle, sizes, views, show } = growing();
    tellCalm(true);
    battle.dragons[0]!.molting = 100;
    show();
    expect(sizes.at(-1)).toBe(sizeOf(2));
    battle.dragons[0]!.molting = 0;
    const [entry] = [...views];
    views.clear();
    show();
    views.set(...entry!);
    show();
    expect(sizes.at(-1)).toBe(sizeOf(0));
  });
});

it('shows the barrier of Ibuki on the sanctuary only while it lasts', () => {
  const battle = battleOf(['ibuki', besideRoad]);
  const ward = new Ward();
  ward.update(battle, FRAME, 0, flat);
  expect(ward.object.visible).toBe(false);
  battle.ward = 60;
  for (let i = 0; i < 20; i++) ward.update(battle, FRAME, i * FRAME, flat);
  expect(ward.object.visible).toBe(true);
  expect(ward.object.scale.x).toBeCloseTo(1);
  const { opacity } = ward.object.material;
  battle.ward = 2;
  ward.update(battle, FRAME, 1, flat);
  expect(ward.object.material.opacity).toBeLessThan(opacity / 2);
  battle.ward = 0;
  ward.update(battle, FRAME, 1, flat);
  expect(ward.object.visible).toBe(false);
});

it('foresees the shots of Kagami, even when he copies a dragon with a short reach', () => {
  const toughen = (battle: Battle): Battle => {
    for (const spawn of battle.spawns) spawn.health *= 100;
    return battle;
  };
  const alone = toughen(battleOf(['kagami', besideRoad]));
  const beside = toughen(battleOf(['kagami', besideRoad], ['ishigaki', { q: 1, r: 2 }]));
  const shootingTicks = (battle: Battle): number[] => {
    const foreseen: number[] = [];
    const played: number[] = [];
    while (played.length < 8) {
      for (const enemy of battle.enemies) enemy.health = enemy.maxHealth;
      const shot = shotsAhead(battle, 1).get('kagami');
      if (shot) foreseen.push(shot.tick);
      if (step(battle, []).some((event) => event.type === 'attack' && event.dragon === 'kagami')) played.push(battle.tick);
    }
    expect(foreseen.length).toBeGreaterThan(3);
    expect(played).toEqual(expect.arrayContaining(foreseen));
    return played;
  };
  expect(shootingTicks(beside)[0]).toBe(shootingTicks(alone)[0]);
});

it('tells how far each of them is', () => {
  const battle = battleOf(['tatsuko', { q: 0, r: 5 }], ['ibuki', { q: 3, r: 5 }], ['kagami', besideRoad], ['okibi', nextTo]);
  const textOf = (id: DragonId): string => conditionOf(battle, battle.dragons.find((placed) => placed.id === id)!);
  expect(battle.dragons).toHaveLength(4);
  expect([textOf('tatsuko'), textOf('ibuki'), textOf('kagami'), textOf('okibi')]).toEqual(['Prochaine forme : 0 sur 10 ennemis.', '0 vie rendue sur 5.', 'Il copie Okibi.', '']);
  battle.dragons.find(({ id }) => id === 'tatsuko')!.felled = 12;
  battle.mended = { ibuki: 2 };
  step(battle, [{ type: 'retreat', dragon: 'okibi' }]);
  expect([textOf('tatsuko'), textOf('ibuki'), textOf('kagami')]).toEqual(['Prochaine forme : 12 sur 30 ennemis.', '2 vies rendues sur 5.', 'Il ne copie personne.']);
  battle.dragons.find(({ id }) => id === 'tatsuko')!.felled = 30;
  expect(textOf('tatsuko')).toBe('Dernière forme atteinte.');
});
