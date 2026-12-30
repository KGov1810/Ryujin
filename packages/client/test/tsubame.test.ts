import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

const FLYING = 1.55;
const END = 2.5;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

async function watch() {
  const stage = await openStage();
  const { Pool } = await import('../src/scene/pool.ts');
  const pieces: { shape: string; at: THREE.Vector3; style: PieceStyle; time: number }[] = [];
  const furrows: THREE.Vector3[] = [];
  const ends: number[] = [];
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => {
    pieces.push({ shape, at, style, time });
    ends.push(time + style.span);
  });
  const mark = stage.effects.rings.mark.bind(stage.effects.rings);
  vi.spyOn(stage.effects.rings, 'mark').mockImplementation((kind, at, style) => {
    furrows.push(at);
    mark(kind, at, style);
  });
  const add = Pool.prototype.add;
  vi.spyOn(Pool.prototype, 'add').mockImplementation(function (this: InstanceType<typeof Pool>, span, values) {
    ends.push(time + span);
    add.call(this, span, values);
  });
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; time += 1 / 60) stage.effects.update(1 / 60);
  };
  const divers = () => pieces.filter(({ shape, at, style }) => shape === 'swallow' && (!style.from || style.from.y > at.y));
  return { ...stage, pieces, furrows, ends, wait, divers };
}

it.each([1, 5, 40])('sends one swallow onto each of %i enemies and is over in time', async (count) => {
  const { powers, effects, furrows, ends, wait, divers } = await watch();
  const crowd = crowdOf(count);
  powers.tsubame(effects, castAt(crowd));
  wait(3);
  expect(divers()).toHaveLength(count);
  for (const target of crowd) expect(divers().filter(({ at }) => Math.hypot(at.x - target.x, at.z - target.z) < 0.01)).toHaveLength(1);
  expect(furrows).toHaveLength(Math.min(count, 20) * 2);
  expect(Math.max(...ends)).toBeLessThanOrEqual(END);
});

it('lands where a walking enemy will be at the moment of the hit', async () => {
  const { powers, effects, wait, divers } = await watch();
  const crowd = crowdOf(5);
  powers.tsubame(effects, castAt(crowd, { walks: crowd.map((at) => (seconds) => at.clone().setX(at.x + seconds)) }));
  wait(3);
  const hits = divers().map(({ at, style, time }) => ({ x: at.x, hit: time + style.span * style.rise! }));
  for (const { x, hit } of hits) expect(Math.min(...crowd.map((at) => Math.abs(at.x + hit - x)))).toBeLessThan(0.05);
  const moments = hits.map(({ hit }) => hit);
  expect(Math.max(...moments) - Math.min(...moments)).toBeLessThanOrEqual(0.9);
});

it('strikes a glider at its height and furrows the ground below', async () => {
  const { powers, effects, furrows, wait, divers } = await watch();
  powers.tsubame(effects, castAt([new THREE.Vector3(3, FLYING, 2)]));
  wait(3);
  expect(divers()[0]!.at.y).toBeGreaterThanOrEqual(FLYING);
  expect(furrows).toHaveLength(2);
  for (const { y } of furrows) expect(y).toBeLessThanOrEqual(0);
});

it('keeps the furrows but no flight away with reduced motion', async () => {
  calm = true;
  const { powers, effects, pieces, furrows, wait } = await watch();
  powers.tsubame(effects, castAt(crowdOf(5)));
  wait(3);
  expect(pieces.filter(({ shape }) => shape === 'swallow')).toHaveLength(5);
  expect(furrows).toHaveLength(10);
});

it('crosses two indigo blades on the target within a quarter of a second', async () => {
  const { attacks, effects, pieces, wait } = await watch();
  const cut = vi.spyOn(effects.ribbons, 'cut');
  attacks.tsubame(effects, shotAt([new THREE.Vector3(3, FLYING, 2)]));
  wait(0.25);
  expect(cut.mock.calls.map(([element]) => element)).toEqual(['swallow', 'swallow']);
  expect(pieces.filter(({ shape }) => shape === 'feather')).toHaveLength(3);
});
