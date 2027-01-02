import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { HoldKind } from '../src/scene/holds.ts';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const AT = new THREE.Vector3(2, -0.12, 1);
const TICK = 0.05;

async function open(isDressed = true) {
  const { Holds } = await import('../src/scene/holds.ts');
  const holds = new Holds(200);
  if (isDressed) holds.dress(new Map(['net', 'clockhand', 'rubble'].map((name) => [name, new THREE.BoxGeometry()])));
  const show = (stunTicks: readonly number[], width = 1, alive = stunTicks.map((_, id) => id)): void => {
    stunTicks.forEach((ticks, id) => alive.includes(id) && holds.hold({ id, stunTicks: ticks }, AT, width, TICK));
    holds.commit(new Set(alive), TICK);
  };
  const counts = (): Record<string, number> => Object.fromEntries(holds.object.children.map((mesh) => [mesh.name, (mesh as THREE.InstancedMesh).count]));
  const placed = (name: string, index = 0): number[] => {
    const value = new THREE.Matrix4();
    (holds.object.children.find((mesh) => mesh.name === name) as THREE.InstancedMesh).getMatrixAt(index, value);
    return value.toArray();
  };
  const sizeOf = (name: string): THREE.Vector3 => new THREE.Vector3().setFromMatrixScale(new THREE.Matrix4().fromArray(placed(name)));
  return { holds, show, counts, placed, sizeOf };
}

it('shows nothing on an enemy that does not stop', async () => {
  const { holds, show, counts } = await open();
  holds.seize(0, 'net');
  show([0]);
  show([30]);
  expect(counts()).toEqual({ net: 0, clockhand: 0, rubble: 0 });
  expect(holds.has(0, 'net')).toBe(false);
});

it.each([['net', { net: 1, clockhand: 0, rubble: 0 }], ['clockhand', { net: 0, clockhand: 1, rubble: 1 }]] as const)('keeps the %s as long as the stop lasts, then lets it fall', async (kind, shown) => {
  const { holds, show, counts } = await open();
  holds.seize(0, kind);
  for (let ticks = 80; ticks > 0; ticks--) {
    show([ticks]);
    expect(counts()).toEqual(shown);
  }
  show([0]);
  expect(counts()).toEqual(shown);
  expect(holds.has(0, kind)).toBe(false);
  for (let i = 0; i < 10; i++) show([0]);
  expect(Object.values(counts())).toEqual([0, 0, 0]);
});

it('waits for the needle that is still in the air', async () => {
  const { holds, show, counts } = await open();
  holds.seize(0, 'clockhand', 0.4);
  show([80]);
  expect(counts()['clockhand']).toBe(0);
  expect([holds.has(0, 'clockhand'), holds.awaits(0)]).toEqual([false, true]);
  for (let i = 0; i < 8; i++) show([70]);
  expect(counts()['clockhand']).toBe(1);
  expect([holds.has(0, 'clockhand'), holds.awaits(0)]).toEqual([true, false]);
});

it('stays when the same hold is cast again', async () => {
  const { holds, show, counts } = await open();
  holds.seize(0, 'clockhand', 0.1);
  for (let i = 0; i < 4; i++) show([80]);
  holds.seize(0, 'clockhand', 0.4);
  show([80]);
  expect(counts()['clockhand']).toBe(1);
  expect(holds.has(0, 'clockhand')).toBe(true);
});

it('falls with the enemy that dies, and forgets everything when the battle starts again', async () => {
  const { holds, show, counts } = await open();
  for (const id of [0, 1]) holds.seize(id, 'net');
  show([30, 30]);
  show([30, 30], 1, [1]);
  expect(counts()['net']).toBe(2);
  for (let i = 0; i < 10; i++) show([30, 30], 1, [1]);
  expect(counts()['net']).toBe(1);
  holds.clear();
  show([30, 30]);
  expect(counts()['net']).toBe(0);
});

it('holds forty enemies still, each with its needle and its pebbles in the air', async () => {
  const { holds, show, counts, placed } = await open();
  const stops = Array.from({ length: 40 }, () => 80);
  stops.forEach((_, id) => holds.seize(id, 'clockhand'));
  for (let i = 0; i < 30; i++) show(stops);
  expect(counts()).toEqual({ net: 0, clockhand: 40, rubble: 40 });
  const before = placed('rubble', 7);
  show(stops);
  expect(placed('rubble', 7)).toEqual(before);
});

it('is larger on a giant', async () => {
  for (const kind of ['net', 'clockhand'] as HoldKind[]) {
    const [small, large] = [await open(), await open()];
    for (const { holds } of [small, large]) holds.seize(0, kind);
    for (let i = 0; i < 20; i++) {
      small.show([40]);
      large.show([40], 2.3);
    }
    expect(large.sizeOf(kind).y).toBeGreaterThan(small.sizeOf(kind).y * 1.4);
  }
});

it('closes at once with reduced motion', async () => {
  calm = true;
  const { holds, show, sizeOf } = await open();
  holds.seize(0, 'net');
  show([30]);
  const first = sizeOf('net').y;
  show([30]);
  expect(sizeOf('net').y).toBeCloseTo(first);
});

it('neither shows nor breaks before the pieces are there', async () => {
  const { holds, show } = await open(false);
  holds.seize(0, 'net');
  expect(() => show([30])).not.toThrow();
  expect(holds.object.children).toEqual([]);
});
