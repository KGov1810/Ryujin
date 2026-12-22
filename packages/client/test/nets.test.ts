import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';

const boss = new THREE.Vector3(0, 0, 0);
const dragon = new THREE.Vector3(4, 0.4, 2);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

async function createNets() {
  const { Nets } = await import('../src/scene/nets.ts');
  const nets = new Nets();
  const wait = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 30) nets.update(1 / 30, t);
  };
  return { nets, wait };
}

it('flies from the boss and lands on the dragon', async () => {
  const { nets, wait } = await createNets();
  nets.cast('okibi', boss, dragon);
  expect(nets.object.children[0]!.position.distanceTo(boss)).toBeLessThan(0.01);
  wait(0.5);
  expect(nets.object.children[0]!.position.distanceTo(dragon)).toBeLessThan(0.01);
  expect(nets.has('okibi')).toBe(true);
});

it('calls for a tap only once the net has landed', async () => {
  const { nets, wait } = await createNets();
  nets.cast('okibi', boss, dragon);
  const call = nets.object.children[0]!.children[1]!;
  expect(call.visible).toBe(false);
  wait(0.5);
  expect(call.visible).toBe(true);
});

it('leaves nothing behind once removed', async () => {
  const { nets } = await createNets();
  nets.cast('okibi', boss, dragon);
  nets.cast('okibi', boss, dragon);
  nets.cast('shizuku', boss, dragon);
  expect(nets.object.children).toHaveLength(2);
  expect(nets.remove('okibi')).toBe(true);
  expect(nets.remove('okibi')).toBe(false);
  nets.clear();
  expect(nets.object.children).toHaveLength(0);
});

it('lands at once and stays still with reduced motion', async () => {
  calm = true;
  const { nets, wait } = await createNets();
  nets.cast('okibi', boss, dragon);
  const net = nets.object.children[0]!;
  expect(net.position.distanceTo(dragon)).toBeLessThan(0.01);
  const before = net.children.map(({ scale, rotation }) => [scale.x, rotation.y]);
  wait(0.4);
  expect(net.children.map(({ scale, rotation }) => [scale.x, rotation.y])).toEqual(before);
});
