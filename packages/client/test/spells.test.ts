import { dragonIds } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const from = new THREE.Vector3(0, 2, 0);
const points: [THREE.Vector3, ...THREE.Vector3[]] = [new THREE.Vector3(3, 0.4, 2), new THREE.Vector3(4, 0.4, 1)];
const road = Array.from({ length: 28 }, (_, order) => ({ at: new THREE.Vector3(order, -0.12, 0), order }));

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

async function createStage() {
  const { Effects } = await import('../src/scene/effects.ts');
  const spells = await import('../src/scene/spells.ts');
  const effects = new Effects();
  const drawn = (): number => effects.object.children.filter((child) => child.visible).length;
  const wait = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 30) effects.update(1 / 30);
  };
  wait(0.1);
  return { effects, spells, drawn, wait };
}

describe.each(dragonIds)('%s', (id) => {
  it('shows its attack, then leaves nothing to draw', async () => {
    const { effects, spells, drawn, wait } = await createStage();
    for (const special of [false, true]) {
      spells.attacks[id](effects, { from, center: new THREE.Vector3(), radius: 2.6, points, special, heat: 1 });
      wait(0.15);
      expect(drawn()).toBeGreaterThan(0);
      wait(2);
      expect(drawn()).toBe(0);
    }
  });

  it('shows its power for 2.5 seconds at most', async () => {
    const { effects, spells, drawn, wait } = await createStage();
    spells.powers[id](effects, { center: new THREE.Vector3(), radius: 6, points, rocks: points, strays: 2, place: points[0], dragons: points, road });
    wait(0.1);
    expect(drawn()).toBeGreaterThan(0);
    wait(2.5);
    expect(drawn()).toBe(0);
  });
});

it('sends the tide from the sanctuary to the far end of the road', async () => {
  const { effects, wait } = await createStage();
  const { Rings } = await import('../src/scene/rings.ts');
  const bursts: number[] = [];
  vi.spyOn(Rings.prototype, 'burst').mockImplementation((_element, center) => void bursts.push(center.x));
  effects.tide([...road].reverse());
  wait(2);
  expect(bursts).toEqual(road.map(({ order }) => order));
});
