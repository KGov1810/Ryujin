import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';

const from = new THREE.Vector3(0, 2, 0);
const to = new THREE.Vector3(3, 0.4, 2);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

async function createEffects() {
  const { Effects } = await import('../src/scene/effects.ts');
  const effects = new Effects();
  const drawn = (): number => effects.object.children.filter((child) => child.visible).length;
  const wait = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 30) effects.update(1 / 30);
  };
  return { effects, drawn, wait };
}

it('costs nothing to draw at rest', async () => {
  const { effects, drawn, wait } = await createEffects();
  wait(0.1);
  expect(drawn()).toBe(0);
  effects.breathe(from, to);
  effects.lob('water', from, to);
  effects.strike('lightning', [from, to]);
  expect(drawn()).toBeGreaterThan(0);
  wait(2);
  expect(drawn()).toBe(0);
});

it('keeps a few draw calls however many attacks overlap', async () => {
  const { effects, drawn } = await createEffects();
  for (let i = 0; i < 40; i++) {
    effects.breathe(from, to);
    effects.lob('water', from, to);
    effects.strike('lightning', [from, to, from]);
    effects.blaze(from, 5, [to]);
    effects.surge('water', from, 5, [to]);
    effects.storm('lightning', [to]);
    effects.update(1 / 30);
  }
  expect(drawn()).toBeLessThanOrEqual(6);
});

it('ends every power within two seconds', async () => {
  const { effects, drawn, wait } = await createEffects();
  const targets = Array.from({ length: 12 }, () => to);
  effects.blaze(from, 5, targets);
  effects.surge('water', from, 5, targets);
  effects.storm('lightning', targets);
  wait(2);
  expect(drawn()).toBe(0);
});

it('reuses the oldest slot when a pool is full', async () => {
  const { Pool } = await import('../src/scene/pool.ts');
  const pool = new Pool(new THREE.PlaneGeometry(), 2, { aSize: 1 }, { vertexShader: '', fragmentShader: '' });
  for (const size of [1, 2, 3]) pool.add(1, { aSize: [size] });
  expect([...pool.object.geometry.getAttribute('aSize').array]).toEqual([3, 2]);
});

it('shows fewer sparks with reduced motion', async () => {
  const { Sparks } = await import('../src/scene/sparks.ts');
  const add = vi.spyOn(Sparks.prototype, 'add');
  const { effects } = await createEffects();
  effects.breathe(from, to);
  const usual = add.mock.calls.length;
  add.mockClear();
  calm = true;
  effects.breathe(from, to);
  expect(add.mock.calls.length).toBeGreaterThan(0);
  expect(add.mock.calls.length).toBeLessThan(usual / 2);
});

it('drops gold seals for the energy an enemy gives, and none when it gives nothing', async () => {
  const { Sparks } = await import('../src/scene/sparks.ts');
  const emit = vi.spyOn(Sparks.prototype, 'emit');
  const { effects } = await createEffects();
  const looks = () => emit.mock.calls.map(([spark]) => spark.look);
  effects.puff(to, 2);
  expect(looks().filter((look) => look === 'seal')).toHaveLength(6);
  expect(looks()).not.toContain('shard');
  emit.mockClear();
  effects.puff(to, 0);
  expect(looks()).not.toContain('seal');
});

it('gilds a doubled attack with a few golden sparks only', async () => {
  const { Sparks } = await import('../src/scene/sparks.ts');
  const emit = vi.spyOn(Sparks.prototype, 'emit');
  const { effects, drawn, wait } = await createEffects();
  wait(0.1);
  effects.rage(from, Array.from({ length: 12 }, () => to));
  expect(emit.mock.calls.length).toBeGreaterThan(0);
  wait(0.3);
  expect(drawn()).toBe(1);
  expect(emit.mock.calls.length).toBeLessThan(50);
  expect(new Set(emit.mock.calls.map(([{ look }]) => look))).toEqual(new Set(['sun', 'shard']));
  wait(0.7);
  expect(drawn()).toBe(0);
});

it('forgets the spells of a battle that was left', async () => {
  const { effects, drawn, wait } = await createEffects();
  wait(0.1);
  effects.storm('lightning', Array.from({ length: 12 }, () => to));
  wait(0.1);
  expect(drawn()).toBeGreaterThan(0);
  effects.clear();
  expect(drawn()).toBe(0);
  wait(0.5);
  expect(drawn()).toBe(0);
  effects.breathe(from, to);
  expect(drawn()).toBeGreaterThan(0);
});
